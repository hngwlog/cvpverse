import {
  ACCOUNT_CONTEXT_HEADER, SAFETY_REVOKED_CLOSE_CODE,
  isMultiplayerRecord, MULTIPLAYER_ROOMS,
  type MultiplayerMapId, type MultiplayerFloor,
  isMultiplayerSeatReservation,
  isMultiplayerSnapshot,
  isMultiplayerToken,
  MULTIPLAYER_JOIN_PATH,
  MULTIPLAYER_SESSION_PATH,
  MULTIPLAYER_VERSION,
  type MultiplayerSeatReservation,
  type MultiplayerSnapshot,
} from '@cvpverse/shared';
import { Client, type Room } from 'colyseus.js';
import { normalizeAppearance, type PlayerAppearance } from '../playerProfile';
import { postRoomSafety, type RoomSafetyAction } from '../safetyApi';
import type { Vector } from './movement';

export interface MultiplayerStatus {
  message: string;
  peers: number;
}

export interface RoomSafetyRoster {
  session: symbol;
  targets: { id: string; alias: string }[];
}

export interface MultiplayerConnection {
  readonly snapshot: MultiplayerSnapshot | null;
  sendInput: (input: Vector) => void;
  stop: () => void;
  interact: (request?: { portal: string; floor?: MultiplayerFloor } | { seat: string } | { stand: true }) => void;
  submitSafety: (target: string, input: RoomSafetyAction) => Promise<void>;
  getGuestChatToken: () => string | undefined;
  getAccountChatRoomToken: () => string | undefined;
  close: () => void;
}

const STOP: Vector = { x: 0, y: 0 };
const CONNECT_TIMEOUT_MS = 6_000;
const SNAPSHOT_TIMEOUT_MS = 6_000;
const FULL = 'Phòng đã đầy. Bạn có thể quay lại chơi một mình.';
const UNAVAILABLE = 'Không thể kết nối chơi cùng. Bạn có thể quay lại chơi một mình.';
const RECONNECTING = 'Mất kết nối. Đang thử kết nối lại…';
const RESTRICTED = 'Phiên chơi cùng không còn quyền truy cập. Bạn có thể quay lại chơi một mình.';

// The SDK creates the socket before its join promise resolves. Keep that room so
// stopping or timing out a join also closes a socket that is still connecting.
class GuestClient extends Client {
  pendingRoom?: Pick<Room<unknown>, 'connection'>;

  protected override createRoom<T>(name: string, schema?: new () => T): Room<T> {
    const room = super.createRoom(name, schema);
    this.pendingRoom = room;
    return room;
  }
}

async function dial(
  client: GuestClient,
  reservation: MultiplayerSeatReservation,
  signal: AbortSignal,
): Promise<Room<unknown>> {
  signal.throwIfAborted();
  // Only the short-lived seat is admitted; ignore the SDK's optional auth store.
  client.auth.token = '';
  const join = client.consumeSeatReservation<unknown>(reservation);
  const pending = client.pendingRoom;
  const abort = () => pending?.connection?.close();
  signal.addEventListener('abort', abort, { once: true });
  try {
    return await join;
  } catch (error) {
    abort();
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
    client.pendingRoom = undefined;
  }
}

export function connectMultiplayer(
  appearance: PlayerAppearance | undefined,
  onStatus: (status: MultiplayerStatus) => void,
  options: { accountId?: string; prepareMap?: (map: MultiplayerMapId) => void; onRoster?: (roster: RoomSafetyRoster | null) => void } = {},
): MultiplayerConnection {
  const endpoint = new URL('/multiplayer', window.location.href);
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
  const client = new GuestClient(endpoint.href);
  const lifetime = new AbortController();
  const look = normalizeAppearance(appearance);
  let room: Room<unknown> | undefined;
  let token: string | undefined;
  let session = Symbol();
  let rosterKey: string | undefined;
  let snapshot: MultiplayerSnapshot | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let snapshotTimer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  let restricted = false;
  let retryCount = 0;
  let sequence = 0;
  let lastSent: Vector = STOP;
  let lastSentAt = -Infinity;
  let lastInteractionAt = -Infinity;
  let status: MultiplayerStatus | undefined;
  let notice: { message: string; until: number } | undefined;

  function report(message: string, peers = 0) {
    if (lifetime.signal.aborted || (status?.message === message && status.peers === peers)) return;
    status = { message, peers };
    onStatus(status);
  }

  function clearSnapshot() {
    snapshot = null;
    clearTimeout(snapshotTimer);
    if (rosterKey !== undefined) {
      rosterKey = undefined;
      options.onRoster?.(null);
    }
  }

  function retry(message = RECONNECTING) {
    if (lifetime.signal.aborted || restricted) return;
    report(message);
    clearTimeout(retryTimer);
    const delay = Math.min(8_000, 650 * 2 ** Math.min(retryCount++, 4));
    retryTimer = setTimeout(() => void join(), delay);
  }

  function restrict() {
    restricted = true;
    token = undefined;
    clearTimeout(retryTimer);
    report(RESTRICTED);
  }

  function drop(activeRoom: Room<unknown>, code?: number) {
    if (room !== activeRoom) return;
    room = undefined;
    notice = undefined;
    clearSnapshot();
    if (activeRoom.connection.isOpen) activeRoom.connection.close();
    if (code === SAFETY_REVOKED_CLOSE_CODE) restrict();
    else if (!pending) retry();
  }

  function listen(next: Room<unknown>, arrival?: MultiplayerSnapshot) {
    room = next;
    sequence = 0;
    lastSent = STOP;
    lastSentAt = -Infinity;
    const watchSnapshots = () => {
      clearTimeout(snapshotTimer);
      snapshotTimer = setTimeout(() => drop(next), SNAPSHOT_TIMEOUT_MS);
    };
    watchSnapshots();
    next.onLeave(code => drop(next, code));
    function receiveSnapshot(data: unknown) {
      if (room !== next || !isMultiplayerSnapshot(data)) return;
      const self = data.players.find(player => player.id === data.selfId);
      if (!self) return;
      watchSnapshots();
      if (pending) return;
      snapshot = data;
      if (options.onRoster) {
        // Avoid a React update on every movement snapshot.
        const targets = data.players.filter(({ id }) => id !== data.selfId);
        const key = targets.map(({ id }) => id).join(',');
        if (key !== rosterKey) {
          rosterKey = key;
          options.onRoster({ session, targets: targets.map(({ id, alias }) => ({ id, alias })) });
        }
      }
      retryCount = 0;
      report(notice && performance.now() < notice.until ? notice.message : `Đã kết nối · ${self.alias}`, data.players.length - 1);
    }
    next.onMessage<unknown>('snapshot', receiveSnapshot);
    if (arrival) receiveSnapshot(arrival);
    next.onMessage<unknown>('transfer', data => {
      if (room !== next || pending || !isMultiplayerRecord(data) || !isMultiplayerSeatReservation(data.reservation)) return;
      void transfer(next, data.reservation);
    });
    next.onMessage<unknown>('notice', data => {
      if (room !== next || !isMultiplayerRecord(data)) return;
      const message = data.code === 'full' ? 'Phòng đích đã đầy. Bạn vẫn ở phòng hiện tại.'
        : data.code === 'unavailable' ? 'Không thể đổi phòng lúc này.' : null;
      if (message) {
        // Keep portal feedback visible through subsequent periodic snapshots.
        notice = { message, until: performance.now() + 4_000 };
        report(message, Math.max(0, (snapshot?.players.length ?? 1) - 1));
      }
    });
  }

  function signalForAttempt() {
    const attempt = new AbortController();
    const abort = () => attempt.abort();
    const timer = setTimeout(abort, CONNECT_TIMEOUT_MS);
    lifetime.signal.addEventListener('abort', abort, { once: true });
    return {
      signal: attempt.signal,
      dispose() {
        clearTimeout(timer);
        lifetime.signal.removeEventListener('abort', abort);
      },
    };
  }

  async function join() {
    if (pending || lifetime.signal.aborted || restricted) return;
    pending = true;
    const { signal, dispose } = signalForAttempt();
    try {
      const response = await fetch(token ? MULTIPLAYER_JOIN_PATH : MULTIPLAYER_SESSION_PATH, {
        method: 'POST',
        // The staging edge may require its own same-origin Access cookie.
        // Only the explicit account context header binds the game account.
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(options.accountId ? { [ACCOUNT_CONTEXT_HEADER]: options.accountId } : {}),
        },
        body: JSON.stringify(token
          ? { version: MULTIPLAYER_VERSION, token }
          : { version: MULTIPLAYER_VERSION, appearance: look }),
        signal,
      });
      if (response.status === 403 || (response.status === 401 && options.accountId)) {
        restrict();
        return;
      }
      if (response.status === 401 && token) {
        token = undefined;
        retry();
        return;
      }
      if (response.status === 409) {
        if (token) retry(FULL);
        else report(FULL);
        return;
      }
      if ([400, 401, 404, 405, 426].includes(response.status)) {
        report(UNAVAILABLE);
        return;
      }
      if (!response.ok) throw new Error('Guest reservation unavailable');
      const data: unknown = await response.json();
      if (!isMultiplayerRecord(data) || !isMultiplayerSeatReservation(data.reservation)) throw new Error('Invalid seat reservation');
      if (!token) {
        if (!isMultiplayerToken(data.token)) throw new Error('Invalid guest session');
        token = data.token;
        session = Symbol();
      }
      const next = await dial(client, data.reservation, signal);
      if (signal.aborted) {
        next.connection.close();
        if (!lifetime.signal.aborted) retry();
      } else listen(next);
    } catch {
      retry();
    } finally {
      dispose();
      pending = false;
    }
  }

  async function transfer(source: Room<unknown>, reservation: MultiplayerSeatReservation) {
    pending = true;
    notice = undefined;
    report('Đang chuyển phòng…');
    const { signal, dispose } = signalForAttempt();
    let destination: Room<unknown> | undefined;
    try {
      const location = MULTIPLAYER_ROOMS.get(reservation.room.name);
      if (!location) throw new Error('Unknown destination');
      options.prepareMap?.(location.mapId);
      const next = destination = await dial(client, reservation, signal);
      signal.throwIfAborted();
      const arrival = await new Promise<MultiplayerSnapshot>((resolve, reject) => {
        function cleanup() {
          unsubscribe();
          signal.removeEventListener('abort', abort);
          next.onLeave.remove(left);
        }
        function abort() { cleanup(); reject(signal.reason); }
        function left(code: number) {
          if (code === SAFETY_REVOKED_CLOSE_CODE) restrict();
          cleanup();
          reject(new Error('Destination disconnected'));
        }
        const unsubscribe: () => void = next.onMessage<unknown>('snapshot', data => {
          if (!isMultiplayerSnapshot(data) || data.mapId !== location.mapId
            || (data.floor ?? location.floor) !== location.floor || data.doorId !== location.doorId) return;
          cleanup();
          resolve(data);
        });
        signal.addEventListener('abort', abort, { once: true });
        next.onLeave(left);
      });
      if (restricted) throw new Error('Transfer cancelled');
      signal.throwIfAborted();
      clearSnapshot();
      pending = false;
      listen(next, arrival);
      if (source.connection.isOpen) source.connection.close();
    } catch {
      destination?.connection.close();
      if (!lifetime.signal.aborted && !restricted && room === source && source.connection.isOpen) {
        source.send('cancel-transfer', reservation.sessionId);
        const message = 'Không thể đổi phòng. Bạn vẫn ở phòng hiện tại.';
        notice = { message, until: performance.now() + 4_000 };
        report(message, Math.max(0, (snapshot?.players.length ?? 1) - 1));
      } else retry();
    } finally {
      dispose();
      pending = false;
    }
  }

  function sendInput(input: Vector) {
    if (!room?.connection.isOpen || !snapshot || pending) return;
    const moving = Boolean(input.x || input.y);
    const now = performance.now();
    if (moving ? now - lastSentAt < 50 : !lastSent.x && !lastSent.y) return;
    room.send('intent', { seq: ++sequence, x: input.x, y: input.y });
    lastSent = input;
    lastSentAt = now;
  }

  report('Đang kết nối chơi cùng…');
  void join();
  return {
    get snapshot() { return snapshot; },
    sendInput,
    stop: () => sendInput(STOP),
    interact(request) {
      const now = performance.now();
      if (!room?.connection.isOpen || !snapshot || pending || now - lastInteractionAt < 500) return;
      lastInteractionAt = now;
      if (request) room.send('interact', request);
      else room.send('interact');
    },
    async submitSafety(target, input) {
      if (!token || !room?.connection.isOpen || !snapshot || pending) {
        throw new Error('Không còn kết nối với phòng.');
      }
      await postRoomSafety(token, target, input, options.accountId, lifetime.signal);
    },
    getAccountChatRoomToken() {
      if (options.accountId && room?.connection.isOpen && snapshot && !pending) return token;
    },
    getGuestChatToken() {
      if (!options.accountId && room?.connection.isOpen && snapshot && !pending) return token;
    },
    close() {
      lifetime.abort();
      clearTimeout(retryTimer);
      clearSnapshot();
      const current = room;
      room = undefined;
      current?.connection.close();
    },
  };
}
