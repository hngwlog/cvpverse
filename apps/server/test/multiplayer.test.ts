import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { Client, type Room } from 'colyseus.js';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  HEALTH_PATH, MULTIPLAYER_CAPACITY, MULTIPLAYER_JOIN_PATH, MULTIPLAYER_SESSION_PATH, MULTIPLAYER_VERSION,
  isMultiplayerRecord, isMultiplayerSeatReservation, isMultiplayerSnapshot, isMultiplayerToken,
  type MultiplayerSeatReservation, type MultiplayerSnapshot,
} from '@cvpverse/shared';
import { findPath, type Vector } from '@cvpverse/shared/movement';
import { loadMultiplayerMaps } from '../src/multiplayerMaps.js';
import { createApp } from '../src/app.js';
import { createMultiplayer } from '../src/multiplayer.js';

const appearance = {
  hairStyle: 'short', clothing: 'casual', pants: 'navy', accessory: 'glasses',
  skinColor: '#f9cda8', hairColor: '#24364e', accentColor: '#665b94',
};

type TestRoom = { room: Room; read: () => MultiplayerSnapshot | undefined };

describe('M10 guest rooms over HTTP and WebSocket', () => {
  const multiplayer = createMultiplayer();
  const http = createServer(createApp({}, multiplayer.router));
  const realtime = multiplayer.attach(http);
  const openRooms: Room[] = [];
  let baseUrl: string;

  beforeAll(async () => {
    await realtime.listen(0, '127.0.0.1');
    const address = http.address();
    if (!address || typeof address === 'string') throw new Error('Server did not bind');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await Promise.all(openRooms.splice(0).filter(room => room.connection.isOpen).map(room => room.leave()));
  });

  afterAll(() => realtime.shutdown());

  function post(path: string, fields: unknown, headers: Record<string, string> = {}) {
    return fetch(baseUrl + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(fields),
    });
  }

  function newGuest() {
    return post(MULTIPLAYER_SESSION_PATH, { version: MULTIPLAYER_VERSION, appearance });
  }

  async function admission() {
    const response = await newGuest();
    expect(response.status).toBe(200);
    const result: unknown = await response.json();
    if (!isMultiplayerRecord(result) || !isMultiplayerToken(result.token) || !isMultiplayerSeatReservation(result.reservation)) {
      throw new Error('Expected valid temporary guest and seat');
    }
    return { token: result.token, seat: result.reservation };
  }

  async function connect(seat: MultiplayerSeatReservation): Promise<TestRoom> {
    const room = await new Client(baseUrl).consumeSeatReservation(seat);
    openRooms.push(room);
    let latest: MultiplayerSnapshot | undefined;
    room.onMessage('snapshot', (value: unknown) => {
      if (isMultiplayerSnapshot(value)) latest = value;
    });
    return { room, read: () => latest };
  }

  async function readSnapshot(client: TestRoom, count: number) {
    return vi.waitFor(() => {
      const snapshot = client.read();
      if (snapshot?.players.length !== count) throw new Error(`Waiting for ${count} occupants`);
      return snapshot;
    });
  }

  function self(snapshot: MultiplayerSnapshot | undefined) {
    return snapshot?.players.find(player => player.id === snapshot.selfId);
  }

  function nextTransfer(room: Room) {
    return new Promise<MultiplayerSeatReservation>((resolve) => {
      const unsubscribe = room.onMessage('transfer', (value: unknown) => {
        if (!isMultiplayerRecord(value) || !isMultiplayerSeatReservation(value.reservation)) return;
        unsubscribe();
        resolve(value.reservation);
      });
    });
  }

  it('requires the matching protocol, safe appearance and server-issued credentials', async () => {
    expect((await post(MULTIPLAYER_SESSION_PATH, { version: 0, appearance })).status).toBe(400);
    expect((await post(MULTIPLAYER_SESSION_PATH, { version: 1, appearance: { ...appearance, hairColor: 'not-a-color' } })).status).toBe(400);
    expect((await post(MULTIPLAYER_SESSION_PATH, { version: 1, appearance, alias: 'Private Name' })).status).toBe(400);
    expect((await post(MULTIPLAYER_SESSION_PATH, { version: 1, appearance }, { Origin: 'https://example.invalid' })).status).toBe(403);
    expect((await post(MULTIPLAYER_JOIN_PATH, { version: 1, token: '0'.repeat(64) })).status).toBe(401);
    expect((await post('/matchmake/create/campus-cvp', {})).status).toBe(404);
  });

  it('rejects injected positions, invalid intents, replayed input and portal use from afar', async () => {
    const { token, seat } = await admission();
    const first = await connect(seat);
    const second = await connect((await admission()).seat);
    const initial = await readSnapshot(second, 2);
    const guest = initial.players.find(player => player.id !== initial.selfId);
    expect(guest).toMatchObject({ alias: /^Khách [A-F0-9]{8}$/, appearance, x: 1092, y: 2048 });
    expect(Object.keys(guest ?? {}).sort()).toEqual(['alias', 'appearance', 'direction', 'id', 'moving', 'x', 'y']);
    expect(JSON.stringify(initial)).not.toContain(token);
    expect(JSON.stringify(initial)).not.toContain(seat.sessionId);

    first.room.send('intent', { seq: 99, x: 1, y: 0, position: { x: 1110, y: 1680 } });
    first.room.send('intent', { seq: 100, x: 500, y: 1680 });
    first.room.send('intent', { seq: 101, x: NaN, y: 0 });
    first.room.send('intent', { seq: -1, x: 1, y: 0 });
    first.room.send('interact', { destinationMap: 'room-lobby' });
    first.room.send('interact');
    await wait(250);
    expect(second.read()).toEqual(initial);

    first.room.send('intent', { seq: 2, x: 0, y: -1 });
    await vi.waitFor(() => expect(self(first.read())?.y).toBeLessThan(2048));
    first.room.send('intent', { seq: 1, x: 1, y: 0 });
    await wait(450);
    expect(self(first.read())?.x).toBe(1092);
    expect(self(first.read())?.moving).toBe(false);
    expect(second.read()?.players.find(player => player.id === guest?.id)?.y).toBeLessThan(2048);
    expect(self(first.read())?.y).toBeGreaterThanOrEqual(2048 - 125 * 0.35);
  });

  it('moves both guests through the canonical doors, prevents wall crossing and restores one avatar after a dropped connection', async () => {
    const { token, seat } = await admission();
    const outdoorA = await connect(seat);
    const outdoorB = await connect((await admission()).seat);
    const aId = (await readSnapshot(outdoorA, 2)).selfId;
    let seq = 0;
    const walking = setInterval(() => {
      seq += 1;
      for (const client of [outdoorA, outdoorB]) client.room.send('intent', { seq, x: 0, y: -1 });
    }, 90);
    try {
      await vi.waitFor(() => {
        expect(self(outdoorA.read())?.y).toBeLessThanOrEqual(1704);
        expect(self(outdoorB.read())?.y).toBeLessThanOrEqual(1704);
      }, { timeout: 5000 });
    } finally {
      clearInterval(walking);
    }

    const toLobbyA = nextTransfer(outdoorA.room);
    outdoorA.room.send('interact');
    const indoorA = await connect(await toLobbyA);
    expect(await readSnapshot(indoorA, 1)).toMatchObject({ selfId: aId, mapId: 'room-lobby' });
    expect((await readSnapshot(outdoorB, 1)).players.some(player => player.id === aId)).toBe(false);

    const toLobbyB = nextTransfer(outdoorB.room);
    outdoorB.room.send('interact');
    const indoorB = await connect(await toLobbyB);
    const lobby = await readSnapshot(indoorB, 2);
    expect(lobby.mapId).toBe('room-lobby');
    expect(self(lobby)).toMatchObject({ x: 512, y: 428 });

    // Continuous southward intent should hit the canonical padded bottom wall.
    const down = setInterval(() => {
      indoorA.room.send('intent', { seq: ++seq, x: 0, y: 1 });
    }, 90);
    try {
      await vi.waitFor(() => {
        expect(self(indoorA.read())?.y).toBeGreaterThan(428);
        expect(self(indoorA.read())?.moving).toBe(false);
      }, { timeout: 2000 });
      expect(self(indoorA.read())?.y).toBeLessThanOrEqual(512);
    } finally {
      clearInterval(down);
    }

    indoorA.room.connection.close(1000); // No SDK leave message.
    expect((await readSnapshot(indoorB, 1)).players.some(player => player.id === aId)).toBe(false);
    const resume = await post(MULTIPLAYER_JOIN_PATH, { version: 1, token });
    expect(resume.status).toBe(200);
    const rejoin: unknown = await resume.json();
    if (!isMultiplayerRecord(rejoin) || !isMultiplayerSeatReservation(rejoin.reservation)) throw new Error('Missing resume seat');
    const recovered = await connect(rejoin.reservation);
    expect((await readSnapshot(recovered, 2)).selfId).toBe(aId);

    const exits = [nextTransfer(recovered.room), nextTransfer(indoorB.room)];
    recovered.room.send('interact');
    indoorB.room.send('interact');
    const [first, second] = await Promise.all(exits.map(async exit => connect(await exit)));
    for (const client of [first, second]) {
      if (!client) throw new Error('Missing returning guest');
      const campus = await readSnapshot(client, 2);
      expect(campus.mapId).toBe('campus-cvp');
      expect(self(campus)).toMatchObject({ x: 1120, y: 1712 });
    }
  }, 15_000);

  const stagedMaps = loadMultiplayerMaps();
  let seq = 0;
  async function walk(client: TestRoom, goal: Vector) {
    const snapshot = client.read();
    const start = self(snapshot);
    const map = snapshot && stagedMaps.get(snapshot.mapId);
    if (!start || !map) throw new Error('Missing starting snapshot or map');
    const path = findPath(start, goal, map.grid);
    if (!path.length) throw new Error('Missing path to ' + JSON.stringify(goal));
    for (const point of path) {
      await vi.waitFor(() => {
        const current = self(client.read());
        if (!current) throw new Error('Snapshot unavailable');
        const x = point.x - current.x;
        const y = point.y - current.y;
        const distance = Math.hypot(x, y);
        if (distance <= 8) return;
        client.room.send('intent', { seq: ++seq, x: x / distance, y: y / distance });
        throw new Error('Walking to ' + JSON.stringify(point));
      }, { timeout: 7000, interval: 50 });
    }
    client.room.send('intent', { seq: ++seq, x: 0, y: 0 });
  }

  async function transfer(client: TestRoom, portal: string, floor?: 1 | 2 | 3) {
    const reservation = nextTransfer(client.room);
    client.room.send('interact', floor ? { portal, floor } : { portal });
    return reservation;
  }

  it('isolates corridor floors, arbitrates a seat, and lets the source continue after a cancelled transfer', async () => {
    const a = await connect((await admission()).seat);
    const b = await connect((await admission()).seat);
    await Promise.all([readSnapshot(a, 2), readSnapshot(b, 2)]);
    await Promise.all([walk(a, { x: 1092, y: 1696 }), walk(b, { x: 1092, y: 1696 })]);

    const failedSeat = await transfer(a, 'portal-lobby');
    a.room.send('cancel-transfer', failedSeat.sessionId);
    const aId = (await readSnapshot(a, 2)).selfId;
    expect(a.read()?.mapId).toBe('campus-cvp');
    const lobbyA = await connect(await transfer(a, 'portal-lobby'));
    const lobbyB = await connect(await transfer(b, 'portal-lobby'));
    await Promise.all([readSnapshot(lobbyA, 2), readSnapshot(lobbyB, 2)]);
    await Promise.all([walk(lobbyA, { x: 448, y: 320 }), walk(lobbyB, { x: 448, y: 320 })]);

    lobbyA.room.send('interact', { seat: 'seat-lobby-2' });
    await vi.waitFor(() => expect(self(lobbyA.read())).toMatchObject({ seated: true, x: 448, y: 304 }));
    lobbyB.room.send('interact', { seat: 'seat-lobby-2' });
    await wait(200);
    expect(self(lobbyB.read())?.seated).toBeUndefined();
    lobbyA.room.send('interact', { stand: true });
    await vi.waitFor(() => expect(self(lobbyA.read())?.seated).toBeUndefined());

    await Promise.all([walk(lobbyA, { x: 128, y: 224 }), walk(lobbyB, { x: 128, y: 224 })]);
    const invalid = vi.fn();
    const off = lobbyA.room.onMessage('transfer', invalid);
    lobbyA.room.send('interact', { portal: 'lobby-stairs-west', floor: 4 });
    await wait(150);
    expect(invalid).not.toHaveBeenCalled();
    off();

    const floorA = await connect(await transfer(lobbyA, 'lobby-stairs-west', 2));
    const floorB = await connect(await transfer(lobbyB, 'lobby-stairs-west', 3));
    expect(await readSnapshot(floorA, 1)).toMatchObject({ selfId: aId, mapId: 'room-corridor', floor: 2 });
    expect(await readSnapshot(floorB, 1)).toMatchObject({ mapId: 'room-corridor', floor: 3 });
    await walk(floorB, { x: 132, y: 652 });
    const sameFloor = await connect(await transfer(floorB, 'corridor-stairs-west', 2));
    expect(await readSnapshot(sameFloor, 2)).toMatchObject({ mapId: 'room-corridor', floor: 2 });
    expect((await readSnapshot(floorA, 2)).players.some(player => player.id !== aId)).toBe(true);

    const libraryGuest = await connect((await admission()).seat);
    await readSnapshot(libraryGuest, 1);
    await walk(libraryGuest, { x: 1092, y: 1696 });
    const lobbyVisitor = await connect(await transfer(libraryGuest, 'portal-lobby'));
    await readSnapshot(lobbyVisitor, 1);
    await walk(lobbyVisitor, { x: 512, y: 140 });
    const library = await connect(await transfer(lobbyVisitor, 'lobby-to-library'));
    expect(await readSnapshot(library, 1)).toMatchObject({ mapId: 'room-library', floor: 2 });
    await walk(library, { x: 104, y: 282 });
    const corridorAgain = await connect(await transfer(library, 'exit-corridor'));
    expect(await readSnapshot(corridorAgain, 3)).toMatchObject({ mapId: 'room-corridor', floor: 2 });
    const roundTrip = await connect(await transfer(corridorAgain, 'corridor-to-library'));
    expect(await readSnapshot(roundTrip, 1)).toMatchObject({ mapId: 'room-library', floor: 2 });
  }, 40_000);

  it('isolates identical classroom maps by door, rejoins the same room and exits to the original door', async () => {
    async function toCorridor(seat: MultiplayerSeatReservation) {
      const campus = await connect(seat);
      await vi.waitFor(() => expect(campus.read()?.mapId).toBe('campus-cvp'));
      await walk(campus, { x: 1092, y: 1696 });
      const lobby = await connect(await transfer(campus, 'portal-lobby'));
      await vi.waitFor(() => expect(lobby.read()?.mapId).toBe('room-lobby'));
      await walk(lobby, { x: 512, y: 140 });
      const library = await connect(await transfer(lobby, 'lobby-to-library'));
      await vi.waitFor(() => expect(library.read()?.mapId).toBe('room-library'));
      await walk(library, { x: 104, y: 282 });
      return connect(await transfer(library, 'exit-corridor'));
    }

    const a = await admission();
    const b = await admission();
    const [corridorA, corridorB] = await Promise.all([toCorridor(a.seat), toCorridor(b.seat)]);
    await Promise.all([readSnapshot(corridorA, 2), readSnapshot(corridorB, 2)]);
    for (const point of [{ x: 1004, y: 652 }, { x: 1128, y: 652 }, { x: 1128, y: 492 }]) {
      await Promise.all([walk(corridorA, point), walk(corridorB, point)]);
    }
    const aId = corridorA.read()?.selfId;
    const roomA = await connect(await transfer(corridorA, 'door-a1'));
    const aSnapshot = await readSnapshot(roomA, 1);
    expect(aSnapshot).toMatchObject({ selfId: aId, mapId: 'room-classroom', floor: 2, doorId: 'door-a1' });
    await walk(corridorB, { x: 1128, y: 332 });
    const roomB = await connect(await transfer(corridorB, 'door-a2'));
    expect(await readSnapshot(roomB, 1)).toMatchObject({ mapId: 'room-classroom', floor: 2, doorId: 'door-a2' });
    expect((await readSnapshot(roomA, 1)).players.map(player => player.id)).toEqual([aId]);

    const returned = await connect(await transfer(roomB, 'exit-corridor-front'));
    expect(self(await readSnapshot(returned, 1))).toMatchObject({ x: 1128, y: 332 });
    await walk(returned, { x: 1128, y: 492 });
    const both = await connect(await transfer(returned, 'door-a1'));
    await readSnapshot(both, 2);

    roomA.room.connection.close(1000);
    await readSnapshot(both, 1);
    const resume = await post(MULTIPLAYER_JOIN_PATH, { version: MULTIPLAYER_VERSION, token: a.token });
    const body: unknown = await resume.json();
    if (!isMultiplayerRecord(body) || !isMultiplayerSeatReservation(body.reservation)) throw new Error('Missing resume seat');
    const recovered = await connect(body.reservation);
    expect(await readSnapshot(recovered, 2)).toMatchObject({ selfId: aId, floor: 2, doorId: 'door-a1' });
    await walk(recovered, { x: 108, y: 400 });
    const rearExit = await connect(await transfer(recovered, 'exit-corridor-rear'));
    const hall = await readSnapshot(rearExit, 1);
    expect(hall).toMatchObject({ mapId: 'room-corridor', floor: 2 });
    expect(hall.doorId).toBeUndefined();
    expect(self(hall)).toMatchObject({ x: 1128, y: 492 });
  }, 40_000);

  it('isolates the sports hall from the pool and reunites two guests on the return route', async () => {
    const a = await connect((await admission()).seat);
    const b = await connect((await admission()).seat);
    const { selfId } = await readSnapshot(a, 2);
    await readSnapshot(b, 2);
    await Promise.all([walk(a, { x: 1988, y: 1578 }), walk(b, { x: 1988, y: 1578 })]);
    const [hallA, hallB] = await Promise.all([a, b].map(async guest => connect(await transfer(guest, 'portal-sports'))));
    if (!hallA || !hallB) throw new Error('Missing guests in the hall');
    expect(await readSnapshot(hallA, 2)).toMatchObject({ mapId: 'room-sports-hall', floor: 2 });
    await walk(hallA, { x: 160, y: 136 });
    const pool = await connect(await transfer(hallA, 'sports-to-pool'));
    expect(await readSnapshot(pool, 1)).toMatchObject({ mapId: 'room-pool', floor: 1, selfId });
    expect((await readSnapshot(hallB, 1)).players.some(player => player.id === selfId)).toBe(false);

    await walk(pool, { x: 160, y: 564 });
    const hallReturn = await connect(await transfer(pool, 'pool-to-sports'));
    expect(await readSnapshot(hallReturn, 2)).toMatchObject({ mapId: 'room-sports-hall', floor: 2, selfId });
    await walk(hallReturn, { x: 108, y: 396 });
    const campus = await connect(await transfer(hallReturn, 'exit-campus'));
    expect(self(await readSnapshot(campus, 1))).toMatchObject({ x: 1952, y: 1556 });
  }, 35_000);

  it('caps concurrent seats, keeps HTTP healthy, releases disconnected slots and drops message floods', async () => {
    const admissions = await Promise.all(Array.from({ length: MULTIPLAYER_CAPACITY }, admission));
    const participants = await Promise.all(admissions.map(({ seat }) => connect(seat)));
    const [first, second] = participants;
    if (!first || !second) throw new Error('Expected at least two clients');
    await readSnapshot(second, MULTIPLAYER_CAPACITY);
    const overflow = await newGuest();
    expect(overflow.status).toBe(409);
    expect(await overflow.json()).toEqual({ code: 'full' });
    expect((await fetch(baseUrl + HEALTH_PATH)).status).toBe(200);

    const removedId = (await readSnapshot(first, MULTIPLAYER_CAPACITY)).selfId;
    for (let seq = 0; seq < 60; seq += 1) first.room.send('intent', { seq, x: 0, y: 0 });
    expect((await readSnapshot(second, MULTIPLAYER_CAPACITY - 1)).players.some(player => player.id === removedId)).toBe(false);
    const replacement = await connect((await admission()).seat);
    await readSnapshot(replacement, MULTIPLAYER_CAPACITY);
  });

  it('keeps the guest in the source when the destination is full', async () => {
    const admitted = await Promise.all(Array.from({ length: MULTIPLAYER_CAPACITY }, admission));
    const clients = await Promise.all(admitted.map(({ seat }) => connect(seat)));
    async function approachLobby(group: TestRoom[]) {
      let seq = 0;
      const walking = setInterval(() => {
        seq += 1;
        for (const client of group) client.room.send('intent', { seq, x: 0, y: -1 });
      }, 80);
      try {
        await vi.waitFor(() => {
          for (const client of group) expect(self(client.read())?.y).toBeLessThanOrEqual(1704);
        }, { timeout: 5000 });
      } finally {
        clearInterval(walking);
        for (const client of group) client.room.send('intent', { seq: seq + 1, x: 0, y: 0 });
      }
    }
    await approachLobby(clients);
    const lobby = await Promise.all(clients.map(async ({ room }) => {
      const seat = nextTransfer(room);
      room.send('interact', { portal: 'portal-lobby' });
      return connect(await seat);
    }));
    const witness = lobby[0];
    if (!witness) throw new Error('Expected a full destination');
    await readSnapshot(witness, MULTIPLAYER_CAPACITY);
    const traveler = await connect((await admission()).seat);
    const { selfId } = await readSnapshot(traveler, 1);
    await approachLobby([traveler]);
    const notice = vi.fn();
    traveler.room.onMessage('notice', notice);
    traveler.room.send('interact', { portal: 'portal-lobby' });
    await vi.waitFor(() => expect(notice).toHaveBeenCalledWith({ code: 'full' }));
    expect(await readSnapshot(traveler, 1)).toMatchObject({ mapId: 'campus-cvp', selfId });
    expect(traveler.room.connection.isOpen).toBe(true);
    expect(witness.read()?.players.some(player => player.id === selfId)).toBe(false);
  }, 15_000);

  it('never publishes an unacknowledged handshake and releases the failed seat', async () => {
    const { seat, token } = await admission();
    const { processId, roomId } = seat.room;
    // A socket can receive the server's join packet without completing the SDK handshake.
    const url = new URL(`/${processId}/${roomId}?sessionId=${seat.sessionId}`, baseUrl);
    url.protocol = 'ws:';
    const socket = new WebSocket(url);
    let serverFrames = 0;
    socket.addEventListener('message', () => { serverFrames += 1; });
    const disconnected = new Promise<number>(resolve => {
      socket.addEventListener('close', event => resolve(event.code), { once: true });
    });

    try {
      await vi.waitFor(() => expect(serverFrames).toBe(1));
      const witness = await connect((await admission()).seat);
      await readSnapshot(witness, 1);
      await expect(disconnected).resolves.toBe(1008);
      expect(serverFrames).toBe(1);
      expect(witness.read()?.players).toHaveLength(1);
      expect((await post(MULTIPLAYER_JOIN_PATH, { version: 1, token })).status).toBe(200);
    } finally {
      if (socket.readyState === WebSocket.OPEN) socket.close();
    }
  }, 10_000);
});
