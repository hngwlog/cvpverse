import { createServer } from 'node:http';
import { Client, type Room } from 'colyseus.js';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import {
  ACCOUNT_PROFILE_PATH, AUTH_CALLBACK_PATH, AUTH_GOOGLE_PATH, AUTH_LOGOUT_PATH, COMMUNITY_CHAT_PATH,
  MULTIPLAYER_JOIN_PATH, MULTIPLAYER_SESSION_PATH,
  isMultiplayerRecord, isMultiplayerSeatReservation, isMultiplayerSnapshot, isMultiplayerToken,
  type MultiplayerSeatReservation, type MultiplayerSnapshot,
} from '@cvpverse/shared';
import { createApp } from '../src/app.js';
import { createMultiplayer } from '../src/multiplayer.js';
import type { SafetyState, SafetyStore } from '../src/safety.js';

const player = '11111111-1111-4111-8111-111111111111';
const moderator = '22222222-2222-4222-8222-222222222222';
const reportId = '33333333-3333-4333-8333-333333333333';
const reviewer = '44444444-4444-4444-8444-444444444444';
const origin = 'http://127.0.0.1:5173';
const provider = 'https://supabase.invalid';
const appearance = { hairStyle: 'short', clothing: 'casual', pants: 'navy', accessory: 'none',
  skinColor: '#f9cda8', hairColor: '#24364e', accentColor: '#665b94' };
const call = vi.fn<SafetyStore['call']>();
const chat = vi.fn<NonNullable<SafetyStore['chat']>>();
const multiplayer = createMultiplayer();
const server = createServer(createApp({
  supabaseAuth: { url: provider, publishableKey: 'sb_publishable_fixture', webOrigin: origin },
  communityChat: { enabled: true, guestRead: true },
}, multiplayer.router, { call, chat }, multiplayer));
const realtime = multiplayer.attach(server);
let baseUrl: string;

const state: SafetyState = {
  revision: 0, banned: false, moderator: false, blocks: [], ownBlocks: [], mutes: [],
  membership: 'unverified', ageEligibility: 'unknown',
};
const accounts = new Map([[player, { ...state }], [moderator, { ...state, moderator: true }],
  [reviewer, { ...state, moderator: true }]]);
const queue: Record<string, unknown>[] = [];
const sockets: Room[] = [];

beforeAll(async () => {
  const actualFetch = fetch;
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (!(input instanceof URL) || input.origin !== provider) return actualFetch(input, init);
    const headers = new Headers(init?.headers);
    if (input.pathname === '/auth/v1/token' && typeof init?.body === 'string') {
      const body: unknown = JSON.parse(init.body);
      const code = isMultiplayerRecord(body) && body.auth_code;
      const user = code === 'reviewer' ? reviewer : code === 'staff' ? moderator : player;
      return Promise.resolve(Response.json({ access_token: user, refresh_token: user, expires_in: 3600 }));
    }
    if (input.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: headers.get('Authorization')?.slice(7), email: 'private@example.invalid' }));
    }
    if (input.pathname === '/auth/v1/logout') return Promise.resolve(new Response(null, { status: 204 }));
    throw new Error('Unexpected provider request');
  });
  call.mockImplementation(async (action, actor, data) => {
    const current = actor && accounts.get(actor);
    if (action === 'state') return current ?? { error: 'forbidden' };
    if (action === 'relationship' && current && isMultiplayerRecord(data) && data.subject === `account:${moderator}`) {
      if (data.action === 'block') {
        current.blocks = current.ownBlocks = [`account:${moderator}`];
        const other = accounts.get(moderator);
        if (!other) throw new Error('Missing moderator');
        other.blocks = [`account:${player}`];
      } else if (data.action === 'unblock') {
        current.blocks = current.ownBlocks = [];
        const other = accounts.get(moderator);
        if (other) other.blocks = [];
      }
      return { ok: true };
    }
    if (action === 'report' && isMultiplayerRecord(data)) {
      queue.push({ id: reportId, reason: data.reason, createdAt: 'fixture', mapId: data.mapId,
        targetAlias: data.targetAlias, subject: data.subject, reporter: data.reporter, email: 'private@example.invalid' });
      return { ok: true };
    }
    if (action === 'queue' && current && current.moderator) return { reports: queue, deletions: [] };
    if (action === 'decision' && current && current.moderator && isMultiplayerRecord(data)) {
      if (data.action === 'dismiss') {
        const index = queue.findIndex(report => report.id === data.id);
        if (index < 0) return { error: 'not_found' };
        queue.splice(index, 1);
        return { ok: true };
      }
      const target = accounts.get(player);
      if (!target) throw new Error('Missing fixture player');
      target.revision++;
      target.banned = data.action === 'ban';
      return { subject: `account:${player}`, revision: target.revision, action: data.action };
    }
    throw new Error('Unexpected safety request');
  });
  await realtime.listen(0, '127.0.0.1');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP address');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await Promise.all(sockets.splice(0).filter(room => room.connection.isOpen).map(room => room.leave()));
});

afterAll(async () => {
  await realtime.shutdown();
  vi.unstubAllGlobals();
});

function post(path: string, body: object, headers: Record<string, string> = {}) {
  return fetch(baseUrl + path, { method: 'POST', body: JSON.stringify(body), headers: {
    'Content-Type': 'application/json', Origin: origin, ...headers,
  } });
}

function cookie(response: Response, prefix: string) {
  const candidate = response.headers.getSetCookie().find(value => value.startsWith(prefix));
  if (!candidate) throw new Error('Missing fixture cookie');
  return candidate.split(';')[0];
}

async function signIn(code: 'staff' | 'player' | 'reviewer') {
  const request = await fetch(baseUrl + AUTH_GOOGLE_PATH, { redirect: 'manual' });
  const callback = await fetch(`${baseUrl}${AUTH_CALLBACK_PATH}?code=${code}`, {
    redirect: 'manual', headers: { Cookie: cookie(request, 'cvp_oauth_verifier=') },
  });
  return { callback, headers: callback.headers.get('location')?.includes('success') ? {
    Cookie: cookie(callback, 'cvp_account='), 'X-CVP-Account': code === 'reviewer' ? reviewer : code === 'staff' ? moderator : player,
  } : undefined };
}

async function join(headers: Record<string, string> = {}) {
  const response = await post(MULTIPLAYER_SESSION_PATH, { version: 1, appearance }, {
    ...headers, Origin: baseUrl,
  });
  expect(response.status).toBe(200);
  const admission: unknown = await response.json();
  if (!isMultiplayerRecord(admission) || !isMultiplayerToken(admission.token)
    || !isMultiplayerSeatReservation(admission.reservation)) throw new Error('Missing seat');
  return { token: admission.token, ...await connect(admission.reservation) };
}

async function connect(reservation: MultiplayerSeatReservation) {
  const room = await new Client(baseUrl).consumeSeatReservation(reservation);
  sockets.push(room);
  let latest: MultiplayerSnapshot | undefined;
  room.onMessage('snapshot', (snapshot: unknown) => {
    if (isMultiplayerSnapshot(snapshot)) latest = snapshot;
  });
  return { room, latest: () => latest };
}

async function snapshot(peer: Awaited<ReturnType<typeof connect>>, count: number) {
  return vi.waitFor(() => {
    const value = peer.latest();
    if (!value || value.players.length !== count) throw new Error('Waiting for snapshot');
    return value;
  });
}

it('advertises only the explicitly enabled chat fixture, not other social features', async () => {
  expect(await (await fetch(baseUrl + '/api/safety/features')).json()).toEqual({
    available: true, chat: true, friends: false, publicUgc: false, matching: false, rewards: false,
  });
  expect((await fetch(baseUrl + '/api/safety/queue')).status).toBe(401);
  const { headers } = await signIn('player');
  expect(headers).toBeDefined();
  expect((await fetch(baseUrl + '/api/safety/queue', { headers })).status).toBe(403);
  expect((await post('/api/safety/decision', { id: reportId, action: 'ban', reason: 'confirmed' }, headers)).status).toBe(403);
  expect((await post('/api/safety/roles', { userId: player, role: 'moderator' }, headers)).status).toBe(404);
  expect(call.mock.calls.some(([action]) => action === 'queue' || action === 'decision')).toBe(false);
});

it('enforces persistent account blocks on both sockets and uses a private undo handle', async () => {
  const { headers } = await signIn('player');
  const staff = (await signIn('staff')).headers;
  if (!headers || !staff) throw new Error('Expected both account sessions');
  const account = await join(headers);
  const other = await join(staff);
  const target = (await snapshot(other, 2)).selfId;
  expect((await post('/api/safety/room', { token: account.token, target, action: 'block' }, staff)).status).toBe(403);
  expect((await post('/api/safety/room', { token: account.token, target, action: 'block' }, headers)).status).toBe(200);
  await snapshot(account, 1);
  await snapshot(other, 1);
  await account.room.leave();

  const next = await join(headers);
  await snapshot(next, 1);
  await snapshot(other, 1);
  expect((await fetch(baseUrl + '/api/safety/queue', { headers: { ...staff, 'X-CVP-Account': player } })).status).toBe(409);
  const res = await fetch(baseUrl + '/api/safety/relationships', { headers });
  const list: unknown = await res.json();
  if (!isMultiplayerRecord(list) || !Array.isArray(list.relationships)) throw new Error('Expected private list');
  const first: unknown = list.relationships[0];
  if (!isMultiplayerRecord(first) || typeof first.id !== 'string') throw new Error('Missing undo handle');
  expect(first).toEqual({ id: expect.stringMatching(/^[\w-]{43}$/), kind: 'block' });
  expect((await post('/api/safety/relationships', { id: first.id }, staff)).status).toBe(404);
  expect((await post('/api/safety/relationships', { id: first.id }, headers)).status).toBe(200);
  await snapshot(next, 2);
  await snapshot(other, 2);
  await Promise.all([next.room.leave(), other.room.leave()]);
});

it('shares chat between campus and lobby, rechecks eligibility, and routes chat reports to M11', async () => {
  const messageId = '55555555-5555-4555-8555-555555555555';
  const nonce = '66666666-6666-4666-8666-666666666666';
  const text = '<b>Chào Đại sảnh</b>';
  const message = { id: messageId, alias: 'Người chơi AABBCCDD', text,
    createdAt: '2026-12-05T10:00:00Z' };
  const a = accounts.get(player);
  const b = accounts.get(moderator);
  const aHeaders = (await signIn('player')).headers;
  const bHeaders = (await signIn('staff')).headers;
  const staff = (await signIn('reviewer')).headers;
  if (!a || !b || !aHeaders || !bHeaders || !staff) throw new Error('Missing QA sessions');
  const send = { action: 'send', id: nonce, text };
  const read = { action: 'read' };
  const request = (body: object, headers?: Record<string, string>) => post(COMMUNITY_CHAT_PATH, body, headers);
  expect((await request(read, aHeaders)).status).toBe(403);
  a.membership = 'verified';
  a.ageEligibility = 'minor';
  expect((await request(send, aHeaders)).status).toBe(403);
  expect(chat).not.toHaveBeenCalled();
  a.ageEligibility = 'adult';
  b.membership = 'verified';
  b.ageEligibility = 'adult';
  let hasMessage = false;
  chat.mockImplementation(async (action, actor, data) => {
    if (action === 'send' && actor === player) {
      expect(data).toEqual({ id: nonce, text, revision: 0 });
      const inserted = !hasMessage;
      hasMessage = true;
      return { ok: true, inserted };
    }
    if (action === 'read') {
      const visible = hasMessage && !(actor === moderator && b.blocks.includes(`account:${player}`))
        && !(isMultiplayerRecord(data) && Array.isArray(data.hidden) && data.hidden.includes(player));
      return { canSend: Boolean(actor), messages: visible ? [{ ...message, own: actor === player, accountId: player }] : [] };
    }
    if (action === 'report' && actor === moderator) {
      expect(data).toEqual({ id: messageId, reason: 'spam', revision: 0 });
      queue.push({ id: reportId, reason: 'spam', createdAt: message.createdAt,
        mapId: 'community-chat', targetAlias: message.alias });
      return { ok: true };
    }
    if (action === 'evidence' && actor === reviewer) {
      expect(data).toEqual({ revision: 0, ids: [reportId] });
      return { reports: [{ id: reportId, chatText: text }] };
    }
    if (action === 'block' && actor === moderator) {
      b.blocks = [`account:${player}`];
      return { ok: true, subject: `account:${player}` };
    }
    throw new Error('Unexpected chat fixture call');
  });

  const sender = await join(aHeaders);
  const outdoor = await join(bHeaders);
  let seq = 0;
  const walking = setInterval(() => outdoor.room.send('intent', { seq: ++seq, x: 0, y: -1 }), 90);
  try {
    await vi.waitFor(() => {
      const current = outdoor.latest();
      const self = current?.players.find(peer => peer.id === current.selfId);
      expect(self?.y).toBeLessThanOrEqual(1704);
    }, { timeout: 5000 });
  } finally {
    clearInterval(walking);
  }
  const transfer = new Promise<MultiplayerSeatReservation>(resolve => {
    outdoor.room.onMessage('transfer', (value: unknown) => {
      if (isMultiplayerRecord(value) && isMultiplayerSeatReservation(value.reservation)) resolve(value.reservation);
    });
  });
  outdoor.room.send('interact');
  const receiver = await connect(await transfer);
  expect((await snapshot(receiver, 1)).mapId).toBe('room-lobby');
  expect((await snapshot(sender, 1)).mapId).toBe('campus-cvp');
  expect((await request({ ...send, mapId: 'room-lobby' }, aHeaders)).status).toBe(400);
  expect((await request(send, { ...aHeaders, Origin: 'https://outside.invalid' })).status).toBe(403);
  const witnessState = accounts.get(reviewer);
  if (!witnessState) throw new Error('Missing bubble witness');
  const witnessOriginal = { ...witnessState };
  witnessState.membership = 'verified';
  witnessState.ageEligibility = 'adult';
  const witness = await join(staff);
  await snapshot(witness, 2);
  expect((await request({ ...send, roomToken: sender.token }, aHeaders)).status).toBe(200);
  await vi.waitFor(() => expect(sender.latest()?.players.find(peer => peer.id === sender.latest()?.selfId)?.chatBubble).toBe(text));
  await vi.waitFor(() => expect(witness.latest()?.players.some(peer => peer.chatBubble === text)).toBe(true));
  expect(receiver.latest()?.players.every(peer => peer.chatBubble === undefined)).toBe(true);
  await witness.room.leave();
  expect((await request({ ...send, roomToken: sender.token }, aHeaders)).status).toBe(200);
  expect(await (await request(read, bHeaders)).json()).toEqual({ canSend: true, messages: [{ ...message, own: false }] });
  const guest = await join();
  await snapshot(guest, 2);
  expect(guest.latest()?.players.every(peer => peer.chatBubble === undefined)).toBe(true);
  const guestSnapshot = await request({ ...read, token: guest.token });
  expect(guestSnapshot.status).toBe(200);
  expect(await guestSnapshot.json()).toEqual({ canSend: false, messages: [{ ...message, own: false }] });
  expect((await request(send)).status).toBe(401);
  expect((await request({ ...send, token: guest.token })).status).toBe(400);
  expect((await request({ ...read, token: sender.token })).status).toBe(403);
  const target = (await snapshot(sender, 2)).selfId;
  expect((await post('/api/safety/room', { action: 'mute', token: guest.token, target })).status).toBe(200);
  expect(await (await request({ ...read, token: guest.token })).json()).toEqual({ canSend: false, messages: [] });
  expect((await request({ action: 'report', id: messageId, reason: 'spam' }, bHeaders)).status).toBe(200);
  const queueResponse = await fetch(baseUrl + '/api/safety/queue', { headers: staff });
  expect(await queueResponse.json()).toEqual({ reports: [{ id: reportId, mapId: 'community-chat',
    reason: 'spam', createdAt: message.createdAt, targetAlias: message.alias, chatText: text }], deletions: [] });
  expect((await post('/api/safety/decision', { id: reportId, action: 'dismiss', reason: 'confirmed' }, staff)).status).toBe(200);
  expect(await (await request({ action: 'block', id: messageId }, bHeaders)).json()).toEqual({ ok: true });
  expect(await (await request(read, bHeaders)).json()).toEqual({ canSend: true, messages: [] });
  b.ageEligibility = 'unknown';
  expect((await request(read, bHeaders)).status).toBe(403);
  for (let i = 0; i < 30; i++) await request(read, bHeaders);
  expect((await request(read, bHeaders)).status).toBe(429);
  expect((await fetch(baseUrl + '/api/safety/access', { headers: bHeaders })).status).toBe(200);
  await vi.waitFor(() => expect(sender.latest()?.players.every(peer => peer.chatBubble === undefined)).toBe(true),
    { timeout: 5000 });
  expect((await request({ ...send, roomToken: sender.token }, aHeaders)).status).toBe(200);
  await new Promise(resolve => setTimeout(resolve, 250));
  expect(sender.latest()?.players.every(peer => peer.chatBubble === undefined)).toBe(true);
  await Promise.all([sender.room.leave(), receiver.room.leave(), guest.room.leave()]);
  await vi.waitFor(async () => expect((await request({ ...read, token: guest.token })).status).toBe(403));
  Object.assign(a, state);
  Object.assign(b, state, { moderator: true });
  Object.assign(witnessState, witnessOriginal);
}, 15_000);

it('uses room handles, hides blocked targets both ways, and revokes open sockets and old HTTP sessions', async () => {
  const { headers } = await signIn('player');
  if (!headers) throw new Error('Expected account session');
  const staff = (await signIn('staff')).headers;
  const guest = await join();
  const account = await join(headers);
  const target = (await snapshot(account, 2)).selfId;
  const guestId = (await snapshot(guest, 2)).selfId;
  const safety = (action: string, reason?: string) => post('/api/safety/room', {
    token: guest.token, target, action, ...(reason ? { reason } : {}),
  });
  expect(JSON.stringify(account.latest())).not.toContain(player);
  expect((await post('/api/safety/room', { token: guest.token, target: player, action: 'report', reason: 'spam' })).status).toBe(400);
  expect((await safety('report', 'spam')).status).toBe(200);
  expect((await safety('mute')).status).toBe(200);
  await snapshot(guest, 1);
  await snapshot(account, 2);
  expect((await safety('unmute')).status).toBe(200);
  expect((await safety('block')).status).toBe(200);
  await snapshot(guest, 1);
  await snapshot(account, 1);
  expect((await post('/api/safety/room', { token: account.token, target: guestId, action: 'report', reason: 'spam' }, headers)).status).toBe(404);
  expect((await safety('unblock')).status).toBe(200);
  await snapshot(guest, 2);
  await snapshot(account, 2);
  const result = await (await fetch(baseUrl + '/api/safety/queue', { headers: staff })).json();
  expect(result).toEqual({ reports: [{ id: reportId, reason: 'spam', createdAt: 'fixture',
    mapId: 'campus-cvp', targetAlias: expect.stringMatching(/^Khách /) }], deletions: [] });

  const left = new Promise<number>(resolve => account.room.onLeave(resolve));
  expect((await post('/api/safety/decision', { id: reportId, action: 'revoke', reason: 'confirmed' }, staff)).status).toBe(200);
  expect(await left).toBe(4003);
  expect((await fetch(baseUrl + ACCOUNT_PROFILE_PATH, { headers })).status).toBe(401);
  expect((await post(MULTIPLAYER_JOIN_PATH, { version: 1, token: account.token }, { ...headers, Origin: baseUrl })).status).toBe(401);

  const fresh = await signIn('player');
  const freshRoom = await join(fresh.headers);
  await snapshot(freshRoom, 2);
  const signedOut = new Promise<number>(resolve => freshRoom.room.onLeave(resolve));
  expect((await post(AUTH_LOGOUT_PATH, {}, fresh.headers)).status).toBe(200);
  expect(await signedOut).toBe(4003);
  expect((await post('/api/safety/decision', { id: reportId, action: 'ban', reason: 'safety_risk' }, staff)).status).toBe(200);
  expect((await signIn('player')).headers).toBeUndefined();
});
