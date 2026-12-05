import { randomBytes } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { ClientState, ErrorCode, Room, Server, ServerError, matchMaker, type Client, type IRoomCache } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Router } from 'express';
import {
  MULTIPLAYER_CAPACITY, MULTIPLAYER_JOIN_PATH, MULTIPLAYER_MAPS, MULTIPLAYER_SESSION_PATH, MULTIPLAYER_VERSION,
  isMovementIntent, isMultiplayerAppearance, isMultiplayerMapId, isMultiplayerRecord, isMultiplayerToken,
  type MultiplayerAppearance, type MultiplayerMapId, type MultiplayerPlayer, type MultiplayerSeatReservation,
  type MultiplayerSnapshot,
} from '@cvpverse/shared';
import { moveWithCollision, normalize, type Vector } from '@cvpverse/shared/movement';
import { isNearMultiplayerPortal, loadMultiplayerMaps, type MultiplayerMaps } from './multiplayerMaps.js';

const TICK_MS = 50;
const SPEED = 125;
const INPUT_LEASE_MS = 300;
const SEAT_SECONDS = 5;
const GUEST_IDLE_MS = 10 * 60_000;
const MAX_GUESTS = 512;
const CONNECTION_LIMIT_MS = 60_000;
const MAX_CONNECTIONS_PER_MINUTE = 120;
const MAX_MESSAGES_PER_SECOND = 45;
const MAX_BUFFERED_BYTES = 128 * 1024;

type Placement = { mapId: MultiplayerMapId; position: Vector };
type Pending = { placement: Placement; expiresAt: number; reservation?: MultiplayerSeatReservation; joining?: boolean };
type Guest = {
  token: string;
  id: string;
  alias: string;
  appearance: MultiplayerAppearance;
  placement: Placement;
  disconnectedAt: number;
  pending?: Pending;
  detach?: () => void;
};
type Occupant = {
  guest: Guest;
  direction: MultiplayerPlayer['direction'];
  moving: boolean;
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
  reserve: (guest: Guest, placement: Placement) => Promise<Admission>;
};

class PlaytestRoom extends Room<object, never, never, never> {
  private readonly occupants = new Map<string, Occupant>();
  private readonly handshakes = new Map<string, { client: Client; guest: Guest; pending: Pending }>();
  private mapId!: MultiplayerMapId;
  private context!: RoomOptions;
  private tickCount = 0;

  onCreate(options: RoomOptions) {
    if (!isMultiplayerMapId(this.roomName) || !options.maps.has(this.roomName)) throw new Error('Invalid M10 room');
    this.context = options;
    this.mapId = this.roomName;
    this.maxClients = MULTIPLAYER_CAPACITY;
    // Only two fixed map rooms; empty rooms hold no guest state or reservations.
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
    if (!guest || !pending || pending.joining || pending.expiresAt <= performance.now()
      || pending.placement.mapId !== this.mapId || pending.reservation?.sessionId !== client.sessionId) {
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
    guest.detach = () => {
      this.onLeave(client);
      client.leave(4001);
    };
    this.occupants.set(client.sessionId, {
      guest, direction: this.mapId === 'campus-cvp' ? 'down' : 'up', moving: false,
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
    occupant.guest.detach = undefined;
    occupant.guest.disconnectedAt = performance.now();
  }

  private receive(client: Client, type: string | number, payload: unknown) {
    if (client.state !== ClientState.JOINED) return;
    const occupant = this.occupants.get(client.sessionId);
    if (!occupant) return;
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
    if (occupant.guest.pending && occupant.guest.pending.expiresAt > now) return;

    if (type === 'intent' && isMovementIntent(payload) && payload.seq > occupant.lastSeq) {
      occupant.input = normalize({ x: payload.x, y: payload.y });
      occupant.lastSeq = payload.seq;
      occupant.inputAt = now;
    } else if (type === 'interact' && payload === undefined) {
      void this.transfer(client, occupant);
    }
  }

  private async transfer(client: Client, occupant: Occupant) {
    const map = this.context.maps.get(this.mapId);
    if (!map || !isNearMultiplayerPortal(occupant.guest.placement.position, map.portal)) return;
    const { destinationMap, destinationSpawn } = map.portal;
    const position = this.context.maps.get(destinationMap)?.spawns.get(destinationSpawn);
    if (!position) return;

    occupant.input = { x: 0, y: 0 };
    const result = await this.context.reserve(occupant.guest, { mapId: destinationMap, position });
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
      if (guest.pending !== pending || pending.expiresAt <= now) {
        this.onLeave(client);
        client.leave(1008);
      } else if (client.state === ClientState.JOINED) {
        this.completeJoin(client, guest, pending);
      }
    }
    const map = this.context.maps.get(this.mapId);
    if (!map || this.occupants.size === 0) return;

    for (const occupant of this.occupants.values()) {
      occupant.moving = false;
      if (now > occupant.inputAt + INPUT_LEASE_MS) continue;
      const { x, y } = occupant.input;
      if (!x && !y) continue;

      occupant.direction = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
      const position = occupant.guest.placement.position;
      const next = moveWithCollision(position, { x: x * SPEED, y: y * SPEED }, TICK_MS / 1000, map.grid);
      occupant.guest.placement.position = next;
      occupant.moving = position.x !== next.x || position.y !== next.y;
    }

    if (++this.tickCount % 2 !== 0) return;
    const players: MultiplayerPlayer[] = [];
    for (const { guest, direction, moving } of this.occupants.values()) {
      const { x, y } = guest.placement.position;
      players.push({ id: guest.id, alias: guest.alias, appearance: guest.appearance, x, y, direction, moving });
    }
    for (const client of this.clients) {
      const occupant = this.occupants.get(client.sessionId);
      if (!occupant || !this.canSend(client)) continue;
      const snapshot: MultiplayerSnapshot = {
        version: MULTIPLAYER_VERSION, mapId: this.mapId, selfId: occupant.guest.id, players,
      };
      client.send('snapshot', snapshot);
    }
  }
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

export function createMultiplayer() {
  const maps = loadMultiplayerMaps();
  const initialPosition = maps.get('campus-cvp')?.spawns.get('default');
  if (!initialPosition) throw new Error('Missing campus spawn');
  const guests = new Map<string, Guest>();
  const rooms = new Map<MultiplayerMapId, IRoomCache>();
  const attemptCounts = new Map<string, number>();
  let resetAt = performance.now() + CONNECTION_LIMIT_MS;

  function pruneGuests() {
    const now = performance.now();
    for (const [token, guest] of guests) {
      if (!guest.detach && now - guest.disconnectedAt > GUEST_IDLE_MS) guests.delete(token);
      else if (guest.pending && guest.pending.expiresAt <= now) guest.pending = undefined;
    }
  }

  async function reserve(guest: Guest, placement: Placement): Promise<Admission> {
    const room = rooms.get(placement.mapId);
    if (!room) return { code: 'unavailable' };
    if (room.clients >= MULTIPLAYER_CAPACITY) return { code: 'full' };

    const pending: Pending = { placement, expiresAt: performance.now() + SEAT_SECONDS * 1000 };
    guest.pending = pending;
    try {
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
      return { code: room.clients >= MULTIPLAYER_CAPACITY ? 'full' : 'unavailable' };
    }
  }

  const router = Router();
  router.use('/api/multiplayer', (request, response, next) => {
    if (!sameOriginHost(request.get('origin'), request.get('host'))) {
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

    const token = randomBytes(32).toString('hex');
    const id = randomBytes(8).toString('hex');
    const guest: Guest = {
      token, id, alias: `Khách ${id.slice(0, 8).toUpperCase()}`, appearance: body.appearance,
      placement: { mapId: 'campus-cvp', position: initialPosition }, disconnectedAt: performance.now(),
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
    if (!guest) {
      response.status(401).json({ code: 'unavailable' });
      return;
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
        verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) => sameOriginHost(origin, req.headers.host),
      }),
    });
    for (const mapId of MULTIPLAYER_MAPS) gameServer.define(mapId, PlaytestRoom, { maps, guests, reserve });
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
        for (const mapId of MULTIPLAYER_MAPS) rooms.set(mapId, await matchMaker.createRoom(mapId, {}));
      },
      shutdown: () => gameServer.gracefullyShutdown(false),
    };
  }

  return { router, attach };
}
