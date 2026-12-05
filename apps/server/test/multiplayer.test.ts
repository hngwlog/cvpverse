import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { Client, type Room } from 'colyseus.js';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  HEALTH_PATH, MULTIPLAYER_CAPACITY, MULTIPLAYER_JOIN_PATH, MULTIPLAYER_SESSION_PATH, MULTIPLAYER_VERSION,
  isMultiplayerRecord, isMultiplayerSeatReservation, isMultiplayerSnapshot, isMultiplayerToken,
  type MultiplayerSeatReservation, type MultiplayerSnapshot,
} from '@cvpverse/shared';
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
