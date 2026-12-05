import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { ClientState, ErrorCode, Room, Server, ServerError, matchMaker, type Client, type IRoomCache } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import type { RoomAccount } from './accountRoutes.js';
import type { SafetyState } from './safety.js';
import { Router, type Request } from 'express';
import {
  ACCOUNT_CONTEXT_HEADER, SAFETY_REVOKED_CLOSE_CODE, type SafetyRelationshipAction,
  MULTIPLAYER_CAPACITY, MULTIPLAYER_SPEED, MULTIPLAYER_JOIN_PATH, MULTIPLAYER_ROOMS, MULTIPLAYER_SESSION_PATH, MULTIPLAYER_VERSION,
  isMovementIntent, isMultiplayerAppearance, isMultiplayerRecord, isMultiplayerToken,
  type MultiplayerAppearance, type MultiplayerLocation, type MultiplayerPlayer, type MultiplayerSeatReservation,
  type MultiplayerSnapshot,
} from '@cvpverse/shared';
import { moveWithCollision, normalize, type Vector } from '@cvpverse/shared/movement';
import { isNearMultiplayerPortal, loadMultiplayerMaps, resolveMultiplayerArrival, type MultiplayerMaps } from './multiplayerMaps.js';

const TICK_MS = 50;
const INPUT_LEASE_MS = 300;
const SEAT_SECONDS = 5;
const GUEST_IDLE_MS = 10 * 60_000;
const MAX_GUESTS = 512;
const CONNECTION_LIMIT_MS = 60_000;
const MAX_CONNECTIONS_PER_MINUTE = 120;
const MAX_MESSAGES_PER_SECOND = 45;
const MAX_BUFFERED_BYTES = 128 * 1024;

type Placement = { location: MultiplayerLocation; position: Vector };
type Pending = { placement: Placement; expiresAt: number; reservation?: MultiplayerSeatReservation; joining?: boolean };
type Guest = {
  token: string;
  subject: string;
  account?: RoomAccount;
  safety?: SafetyState;
  checkedAt: number;
  safetyCheck?: Promise<void>;
  blocks: Set<string>;
  mutes: Set<string>;
  knownTargets: Map<string, { subject: string; alias: string }>;
  id: string;
  alias: string;
  appearance: MultiplayerAppearance;
  placement: Placement;
  chatBubble?: { text: string; expiresAt: number };
  disconnectedAt: number;
  pending?: Pending;
  detach?: (code?: number) => void;
};
type Occupant = {
  guest: Guest;
  direction: MultiplayerPlayer['direction'];
  moving: boolean;
  seat?: { name: string; standingPosition: Vector };
  input: Vector;
  lastSeq: number;
  inputAt: number;
  rateWindow: number;
  messageCount: number;
};
type Admission = { reservation: MultiplayerSeatReservation } | { code: 'full' | 'unavailable' };
type RoomOptions = {
  maps: MultiplayerMaps;
  guests: Map<string, Guest>;
  valid: (guest: Guest) => boolean;
  canSee: (viewer: Guest, peer: Guest) => boolean;
  canSeeBubble: (viewer: Guest, peer: Guest) => boolean;
  reserve: (guest: Guest, placement: Placement) => Promise<Admission>;
};

function canUseChat(guest: Guest) {
  return Boolean(guest.account?.active() && guest.safety?.membership === 'verified'
    && guest.safety.ageEligibility === 'adult' && !guest.safety.banned);
}

class PlaytestRoom extends Room<object, never, never, never> {
  private readonly occupants = new Map<string, Occupant>();
  private readonly handshakes = new Map<string, { client: Client; guest: Guest; pending: Pending }>();
  private location!: MultiplayerLocation;
  private context!: RoomOptions;
  private tickCount = 0;

  onCreate(options: RoomOptions) {
    const location = MULTIPLAYER_ROOMS.get(this.roomName);
    if (!location) throw new Error('Invalid multiplayer room');
    this.context = options;
    this.location = location;
    this.maxClients = MULTIPLAYER_CAPACITY;
    // Fixed, bounded rooms; empty rooms hold no occupant state.
    this.autoDispose = false;
    this.setSeatReservationTime(SEAT_SECONDS);
    this.setPatchRate(null);
    this.onMessage<unknown>('*', (client, type, payload) => this.receive(client, type, payload));
    this.setSimulationInterval(() => this.tick(), TICK_MS);
  }

  onJoin(client: Client, options: unknown) {
    const token = isMultiplayerRecord(options) ? options.token : undefined;
    const guest = typeof token === 'string' ? this.context.guests.get(token) : undefined;
    const pending = guest?.pending;
    if (!guest || !this.context.valid(guest) || !pending || pending.joining || pending.expiresAt <= performance.now()
      || pending.placement.location.id !== this.location.id || pending.reservation?.sessionId !== client.sessionId) {
      throw new ServerError(ErrorCode.AUTH_FAILED, 'Phiên khách không hợp lệ.');
    }
    pending.joining = true;
    pending.expiresAt = performance.now() + SEAT_SECONDS * 1000;
    this.handshakes.set(client.sessionId, { client, guest, pending });
  }

  private completeJoin(client: Client, guest: Guest, pending: Pending) {
    this.handshakes.delete(client.sessionId);
    // Commit the transfer only once the destination completed its handshake.
    // Delete the old occupant before publishing the new one.
    guest.detach?.();
    guest.pending = undefined;
    guest.placement = pending.placement;
    guest.detach = (code = 4001) => {
      this.onLeave(client);
      client.leave(code);
    };
    this.occupants.set(client.sessionId, {
      guest, direction: this.location.id === 'campus-cvp' ? 'down' : 'up', moving: false,
      input: { x: 0, y: 0 }, lastSeq: -1, inputAt: 0,
      rateWindow: performance.now(), messageCount: 0,
    });
  }

  onLeave(client: Client) {
    const handshake = this.handshakes.get(client.sessionId);
    if (handshake) {
      this.handshakes.delete(client.sessionId);
      if (handshake.guest.pending === handshake.pending) handshake.guest.pending = undefined;
    }
    const occupant = this.occupants.get(client.sessionId);
    if (!occupant) return;
    this.occupants.delete(client.sessionId);
    if (occupant.seat) occupant.guest.placement.position = occupant.seat.standingPosition;
    occupant.guest.pending = undefined;
    occupant.guest.detach = undefined;
    occupant.guest.chatBubble = undefined;
    occupant.guest.disconnectedAt = performance.now();
  }

  private receive(client: Client, type: string | number, payload: unknown) {
    if (client.state !== ClientState.JOINED) return;
    const occupant = this.occupants.get(client.sessionId);
    if (!occupant || !this.context.valid(occupant.guest)) return;
    const now = performance.now();
    if (now >= occupant.rateWindow + 1000) {
      occupant.rateWindow = now;
      occupant.messageCount = 0;
    }
    if (++occupant.messageCount > MAX_MESSAGES_PER_SECOND) {
      this.onLeave(client);
      client.leave(1008);
      return;
    }
    const pending = occupant.guest.pending;
    if (type === 'cancel-transfer' && typeof payload === 'string' && pending?.reservation?.sessionId === payload) {
      occupant.guest.pending = undefined;
      return;
    }
    if (pending && pending.expiresAt > now) return;

    if (type === 'intent' && !occupant.seat && isMovementIntent(payload) && payload.seq > occupant.lastSeq) {
      occupant.input = normalize({ x: payload.x, y: payload.y });
      occupant.lastSeq = payload.seq;
      occupant.inputAt = now;
    } else if (type === 'interact' && (payload === undefined || isMultiplayerRecord(payload))) {
      void this.interact(client, occupant, payload);
    }
  }

  private async interact(client: Client, occupant: Occupant, request?: Record<string, unknown>) {
    const map = this.context.maps.get(this.location.mapId);
    if (!map) return;
    const current = occupant.guest.placement.position;
    if (occupant.seat) {
      if (request?.stand !== true) return;
      occupant.guest.placement.position = occupant.seat.standingPosition;
      occupant.seat = undefined;
      return;
    }
    if (typeof request?.seat === 'string') {
      const seat = map.seats.get(request.seat);
      if (!seat || Math.hypot(current.x - seat.x, current.y - seat.y) > 30
        || [...this.occupants.values()].some(peer => peer.seat?.name === request.seat)) return;
      occupant.seat = { name: request.seat, standingPosition: current };
      occupant.guest.placement.position = seat;
      occupant.input = { x: 0, y: 0 };
      return;
    }
    const portal = map.portals.find(candidate => (!request || candidate.name === request.portal)
      && isNearMultiplayerPortal(current, candidate));
    if (!portal) return;
    const arrival = resolveMultiplayerArrival(this.context.maps, this.location, portal, request?.floor);
    if (!arrival || arrival.location.id === this.location.id) return;

    occupant.input = { x: 0, y: 0 };
    const result = await this.context.reserve(occupant.guest, arrival);
    if (this.occupants.get(client.sessionId) !== occupant || !this.canSend(client)) return;
    if ('reservation' in result) client.send('transfer', { reservation: result.reservation });
    else client.send('notice', { code: result.code });
  }

  private canSend(client: Client): boolean {
    if (client.state !== ClientState.JOINED) return false;
    const socket = client.ref;
    if ('bufferedAmount' in socket && typeof socket.bufferedAmount === 'number' && socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.onLeave(client);
      if ('terminate' in socket && typeof socket.terminate === 'function') socket.terminate();
      else client.leave(1008);
      return false;
    }
    return true;
  }

  private tick() {
    const now = performance.now();
    for (const { client, guest, pending } of this.handshakes.values()) {
      const authorized = this.context.valid(guest);
      if (!authorized || guest.pending !== pending || pending.expiresAt <= now) {
        this.onLeave(client);
        client.leave(authorized ? 1008 : SAFETY_REVOKED_CLOSE_CODE);
      } else if (client.state === ClientState.JOINED) {
        this.completeJoin(client, guest, pending);
      }
    }
    const map = this.context.maps.get(this.location.mapId);
    if (!map || this.occupants.size === 0) return;

    for (const occupant of this.occupants.values()) {
      if (!this.context.valid(occupant.guest)) continue;
      occupant.moving = false;
      if (now > occupant.inputAt + INPUT_LEASE_MS) continue;
      const { x, y } = occupant.input;
      if (!x && !y) continue;

      occupant.direction = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
      const position = occupant.guest.placement.position;
      const next = moveWithCollision(position, { x: x * MULTIPLAYER_SPEED, y: y * MULTIPLAYER_SPEED }, TICK_MS / 1000, map.grid);
      occupant.guest.placement.position = next;
      occupant.moving = position.x !== next.x || position.y !== next.y;
    }

    if (++this.tickCount % 2 !== 0) return;
    const players: { guest: Guest; player: MultiplayerPlayer }[] = [];
    for (const { guest, direction, moving, seat } of this.occupants.values()) {
      const { x, y } = guest.placement.position;
      players.push({ guest, player: { id: guest.id, alias: guest.alias, appearance: guest.appearance, x, y, direction, moving, ...(seat ? { seated: true } : {}) } });
    }
    for (const client of this.clients) {
      const occupant = this.occupants.get(client.sessionId);
      if (!occupant || !this.canSend(client)) continue;
      const snapshot: MultiplayerSnapshot = {
        version: MULTIPLAYER_VERSION, mapId: this.location.mapId, floor: this.location.floor,
        ...(this.location.doorId ? { doorId: this.location.doorId } : {}), selfId: occupant.guest.id,
        players: players.filter(({ guest }) => this.context.canSee(occupant.guest, guest)).map(({ guest, player }) => {
          const bubble = guest.chatBubble;
          return bubble && bubble.expiresAt > now && this.context.canSeeBubble(occupant.guest, guest)
            ? { ...player, chatBubble: bubble.text } : player;
        }),
      };
      client.send('snapshot', snapshot);
    }
  }
}

// A block hides both directions. A mute only hides the target from its author.
function isBlocked(viewer: Guest, peer: Guest): boolean {
  return viewer.blocks.has(peer.subject) || peer.blocks.has(viewer.subject)
    || Boolean(viewer.safety?.blocks.includes(peer.subject) || peer.safety?.blocks.includes(viewer.subject));
}

// Admission uses only the two scoped Express endpoints, not Colyseus's public
// matchmaking controller (which can create arbitrary room instances).
class PlaytestServer extends Server {
  protected override attachMatchMakingRoutes() {}
}

function sameOriginHost(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true; // Non-browser test clients.
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.host === host;
  } catch {
    return false;
  }
}

export function createMultiplayer(options: { allowedOrigins?: string[]; edgeKey?: string } = {}) {
  const allowedOrigins = options.allowedOrigins && new Set(options.allowedOrigins);
  const edgeKey = options.edgeKey && Buffer.from(options.edgeKey);
  function allowsOrigin(origin: string | undefined, host: string | undefined) {
    return allowedOrigins ? Boolean(origin && allowedOrigins.has(origin)) : sameOriginHost(origin, host);
  }

  function allowsSocket({ origin, req }: { origin?: string; req: IncomingMessage }) {
    if (!allowsOrigin(origin, req.headers.host)) return false;
    if (!edgeKey) return true;
    const supplied = req.headers['x-cvp-edge-key'];
    if (typeof supplied !== 'string') return false;
    const candidate = Buffer.from(supplied);
    return candidate.length === edgeKey.length && timingSafeEqual(edgeKey, candidate);
  }
  const maps = loadMultiplayerMaps();
  const initialPosition = maps.get('campus-cvp')?.spawns.get('default');
  const initialLocation = MULTIPLAYER_ROOMS.get('campus-cvp');
  if (!initialPosition || !initialLocation) throw new Error('Missing campus spawn');
  const guests = new Map<string, Guest>();
  const rooms = new Map<string, Promise<IRoomCache>>();
  const attemptCounts = new Map<string, number>();
  const suspendedBubbleViewers = new Map<string, number>();
  const pendingBlocks = new Map<string, number>();
  let readAccount: ((request: Request) => Promise<RoomAccount | null>) | undefined;
  let resetAt = performance.now() + CONNECTION_LIMIT_MS;

  function pruneGuests() {
    const now = performance.now();
    for (const guest of guests.values()) {
      if (!guest.detach && now - guest.disconnectedAt > GUEST_IDLE_MS) remove(guest);
      else if (guest.pending && guest.pending.expiresAt <= now) guest.pending = undefined;
    }
  }

  function remove(guest: Guest) {
    if (guests.get(guest.token) !== guest) return;
    guests.delete(guest.token);
    guest.pending = undefined;
    guest.detach?.(SAFETY_REVOKED_CLOSE_CODE);
    // Guest identifiers expire with the session; don't retain stale temporary relationships.
    if (!guest.account) {
      for (const peer of guests.values()) {
        peer.blocks.delete(guest.subject);
        peer.mutes.delete(guest.subject);
        peer.knownTargets.delete(guest.id);
      }
    }
  }

  function valid(guest: Guest): boolean {
    if (guests.get(guest.token) !== guest) return false;
    if (guest.account && (!guest.account.active() || performance.now() - guest.checkedAt > 15_000)) {
      remove(guest);
      return false;
    }
    if (guest.account && performance.now() - guest.checkedAt > 8_000) void refresh(guest);
    return true;
  }

  function refresh(guest: Guest): Promise<void> {
    if (!guest.account) return Promise.resolve();
    const account = guest.account;
    guest.safetyCheck ??= account.revalidate().then(state => {
      if (!state) {
        remove(guest);
        return;
      }
      guest.safety = state;
      guest.checkedAt = performance.now();
    }).catch(() => {
      remove(guest);
    }).finally(() => {
      guest.safetyCheck = undefined;
    });
    return guest.safetyCheck;
  }

  async function reserve(guest: Guest, placement: Placement): Promise<Admission> {
    if (!valid(guest)) return { code: 'unavailable' };
    const pending: Pending = { placement, expiresAt: performance.now() + SEAT_SECONDS * 1000 };
    guest.pending = pending;
    let room: IRoomCache | undefined;
    try {
      const id = placement.location.id;
      let instance = rooms.get(id);
      if (!instance) {
        instance = matchMaker.createRoom(id, {}).catch((error: unknown) => {
          rooms.delete(id);
          throw error;
        });
        rooms.set(id, instance);
      }
      room = await instance;
      if (guest.pending !== pending || !valid(guest)) throw new Error('Admission cancelled');
      if (room.clients >= MULTIPLAYER_CAPACITY) {
        guest.pending = undefined;
        return { code: 'full' };
      }
      pending.expiresAt = performance.now() + SEAT_SECONDS * 1000;
      const { sessionId } = await matchMaker.reserveSeatFor(room, { token: guest.token });
      const reservation: MultiplayerSeatReservation = {
        sessionId,
        room: {
          roomId: room.roomId, processId: room.processId, name: room.name,
          clients: room.clients, maxClients: MULTIPLAYER_CAPACITY,
        },
      };
      pending.reservation = reservation;
      return { reservation };
    } catch {
      if (guest.pending === pending) guest.pending = undefined;
      return { code: room && room.clients >= MULTIPLAYER_CAPACITY ? 'full' : 'unavailable' };
    }
  }

  const router = Router();
  router.use('/api/multiplayer', (request, response, next) => {
    response.set('Cache-Control', 'no-store');
    if (!allowsOrigin(request.get('origin'), request.get('host'))) {
      response.status(403).json({ code: 'unavailable' });
      return;
    }
    const now = performance.now();
    if (now >= resetAt) {
      attemptCounts.clear();
      resetAt = now + CONNECTION_LIMIT_MS;
    }
    const key = request.ip ?? 'local';
    const count = attemptCounts.get(key) ?? 0;
    if (count >= MAX_CONNECTIONS_PER_MINUTE || (count === 0 && attemptCounts.size >= MAX_GUESTS)) {
      response.status(429).json({ code: 'unavailable' });
      return;
    }
    attemptCounts.set(key, count + 1);
    next();
  });

  router.post(MULTIPLAYER_SESSION_PATH, async (request, response) => {
    const body: unknown = request.body;
    if (!isMultiplayerRecord(body) || Object.keys(body).length !== 2
      || body.version !== MULTIPLAYER_VERSION || !isMultiplayerAppearance(body.appearance)) {
      response.status(400).json({ code: 'unavailable' });
      return;
    }

    pruneGuests();
    if (guests.size >= MAX_GUESTS) {
      response.status(429).json({ code: 'unavailable' });
      return;
    }

    const account = readAccount && request.get(ACCOUNT_CONTEXT_HEADER) ? await readAccount(request) : null;
    if (request.get(ACCOUNT_CONTEXT_HEADER) && !account) {
      response.status(401).json({ code: 'unavailable' });
      return;
    }

    const token = randomBytes(32).toString('hex');
    const id = randomBytes(8).toString('hex');
    const guest: Guest = {
      token, id, subject: account ? `account:${account.userId}` : `guest:${id}`,
      ...(account ? { account, safety: account.state } : {}),
      checkedAt: performance.now(), blocks: new Set(), mutes: new Set(), knownTargets: new Map(),
      alias: `Khách ${id.slice(0, 8).toUpperCase()}`, appearance: body.appearance,
      placement: { location: initialLocation, position: initialPosition }, disconnectedAt: performance.now(),
    };
    guests.set(token, guest);
    const result = await reserve(guest, guest.placement);
    if ('code' in result) {
      guests.delete(token);
      response.status(result.code === 'full' ? 409 : 503).json(result);
      return;
    }
    response.json({ token, reservation: result.reservation });
  });

  router.post(MULTIPLAYER_JOIN_PATH, async (request, response) => {
    const body: unknown = request.body;
    if (!isMultiplayerRecord(body) || Object.keys(body).length !== 2
      || body.version !== MULTIPLAYER_VERSION || !isMultiplayerToken(body.token)) {
      response.status(401).json({ code: 'unavailable' });
      return;
    }

    pruneGuests();
    const guest = guests.get(body.token);
    if (!guest || (guest.account && !guest.account.active())) {
      response.status(401).json({ code: 'unavailable' });
      return;
    }
    if (guest.account) {
      const account = await readAccount?.(request);
      if (!account || account.userId !== guest.account.userId || account.revision !== guest.account.revision
        || guests.get(guest.token) !== guest || !guest.account.active()) {
        response.status(401).json({ code: 'unavailable' });
        return;
      }
      guest.safety = account.state;
      guest.checkedAt = performance.now();
    }
    if (guest.pending?.reservation && !guest.pending.joining) {
      response.json({ reservation: guest.pending.reservation });
      return;
    }
    if (guest.pending || guest.detach) {
      response.status(425).json({ code: 'unavailable' });
      return;
    }

    const result = await reserve(guest, guest.placement);
    response.status('code' in result ? (result.code === 'full' ? 409 : 503) : 200).json(result);
  });

  function attach(server: HttpServer) {
    const gameServer = new PlaytestServer({
      greet: false, gracefullyShutdown: false,
      transport: new WebSocketTransport({
        server, maxPayload: 1024, pingInterval: 2000, pingMaxRetries: 2,
        verifyClient: allowsSocket,
      }),
    });
    for (const roomId of MULTIPLAYER_ROOMS.keys()) {
      gameServer.define(roomId, PlaytestRoom, { maps, guests, reserve, valid, canSee, canSeeBubble });
    }
    const cleanupTimer = setInterval(pruneGuests, 30_000).unref();
    gameServer.onShutdown(() => {
      clearInterval(cleanupTimer);
      guests.clear();
      rooms.clear();
      attemptCounts.clear();
    });
    return {
      async listen(port: number, host: string) {
        await gameServer.listen(port, host);
      },
      shutdown: () => gameServer.gracefullyShutdown(false),
    };
  }

  function pairKey(a: string, b: string) {
    return [a, b].sort().join('/');
  }

  function canSee(viewer: Guest, peer: Guest) {
    return viewer === peer || (canTarget(viewer, peer) && !viewer.mutes.has(peer.subject)
      && !viewer.safety?.mutes.includes(peer.subject));
  }

  function canTarget(viewer: Guest, peer: Guest) {
    return !pendingBlocks.has(pairKey(viewer.subject, peer.subject)) && !isBlocked(viewer, peer);
  }

  function beginBlock(a: string, b: string) {
    const key = pairKey(a, b);
    pendingBlocks.set(key, (pendingBlocks.get(key) ?? 0) + 1);
    return () => {
      const count = pendingBlocks.get(key) ?? 0;
      if (count > 1) pendingBlocks.set(key, count - 1);
      else pendingBlocks.delete(key);
    };
  }

  function safetyPeer(token: string) {
    const peer = guests.get(token);
    return peer?.detach && valid(peer) ? peer : undefined;
  }

  function chatGuestVisibility(token: string) {
    const viewer = safetyPeer(token);
    if (!viewer || viewer.account) return null;
    const hidden = new Set([...viewer.blocks, ...viewer.mutes]);
    for (const peer of guests.values()) {
      if (peer.account && !canSee(viewer, peer)) hidden.add(peer.subject);
    }
    return { subject: viewer.subject, hidden: [...hidden].filter(id => id.startsWith('account:'))
      .map(id => id.slice(8)).sort() };
  }

  function safetyTarget(peer: Guest, id: string, undo: boolean) {
    if (!peer.detach || !valid(peer)) return undefined;
    if (undo) return peer.knownTargets.get(id);
    for (const target of guests.values()) {
      if (target.id === id && target.subject !== peer.subject && target.detach && valid(target)
        && target.placement.location.id === peer.placement.location.id && canTarget(peer, target)) {
        return target;
      }
    }
    return undefined;
  }

  function setRelationship(peer: Guest, id: string, target: { subject: string; alias: string }, action: SafetyRelationshipAction) {
    const set = action === 'block' || action === 'unblock' ? peer.blocks : peer.mutes;
    if (action === 'block' || action === 'mute') {
      if (!rememberTarget(peer, id, target)) return false;
      set.add(target.subject);
    } else {
      set.delete(target.subject);
    }
    return true;
  }

  function rememberTarget(peer: Guest, id: string, target: { subject: string; alias: string }) {
    if (!peer.knownTargets.has(id) && peer.knownTargets.size >= 128) return false;
    peer.knownTargets.set(id, { subject: target.subject, alias: target.alias });
    return true;
  }

  async function refreshRelationships(...subjects: string[]) {
    const matching = [...guests.values()].filter(guest => subjects.includes(guest.subject));
    await Promise.all(matching.map(async guest => {
      // Do not reuse a read that started before the write committed.
      await guest.safetyCheck;
      await refresh(guest);
    }));
  }

  function canSeeBubble(viewer: Guest, peer: Guest) {
    return !suspendedBubbleViewers.has(viewer.subject) && !suspendedBubbleViewers.has(peer.subject)
      && canUseChat(viewer) && canUseChat(peer);
  }

  function suspendChatBubbles(userId: string) {
    const subject = 'account:' + userId;
    suspendedBubbleViewers.set(subject, (suspendedBubbleViewers.get(subject) ?? 0) + 1);
    return () => {
      const count = suspendedBubbleViewers.get(subject) ?? 0;
      if (count > 1) suspendedBubbleViewers.set(subject, count - 1);
      else suspendedBubbleViewers.delete(subject);
    };
  }

  function prepareChatBubble(token: string, userId: string, revision: number) {
    const guest = safetyPeer(token);
    if (!guest || guest.account?.userId !== userId || guest.account.revision !== revision || !canUseChat(guest)) return;
    const connection = guest.detach;
    return (text: string) => {
      if (guest.detach === connection && safetyPeer(token) === guest && canUseChat(guest)) {
        const characters = [...text];
        const preview = characters.length > 72 ? characters.slice(0, 72).join('') + '…' : text;
        guest.chatBubble = { text: preview, expiresAt: performance.now() + 4500 };
      }
    };
  }

  function revokeSubject(subject: string, revision?: number) {
    for (const guest of guests.values()) {
      if (guest.subject === subject && (!guest.account || revision === undefined || guest.account.revision < revision)) remove(guest);
    }
  }

  return {
    router, attach, beginBlock, prepareChatBubble, suspendChatBubbles, safetyPeer, chatGuestVisibility, safetyTarget, rememberTarget, setRelationship, refreshRelationships, revokeSubject,
    bindAccounts: (reader: typeof readAccount) => { readAccount = reader; },
  };
}

export type ReturnTypeOfMultiplayer = ReturnType<typeof createMultiplayer>;
