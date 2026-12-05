import { createServer } from 'node:http';
import { Client, type Room } from 'colyseus.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import {
  ACCOUNT_PROFILE_PATH, AUTH_CALLBACK_PATH, AUTH_GOOGLE_PATH, AUTH_LOGOUT_PATH,
  MULTIPLAYER_JOIN_PATH, MULTIPLAYER_SESSION_PATH,
  isMultiplayerRecord, isMultiplayerSeatReservation, isMultiplayerSnapshot, isMultiplayerToken,
  type MultiplayerSnapshot,
} from '@cvpverse/shared';
import { createApp } from '../src/app.js';
import { createMultiplayer } from '../src/multiplayer.js';
import type { SafetyState, SafetyStore } from '../src/safety.js';

const player = '11111111-1111-4111-8111-111111111111';
const moderator = '22222222-2222-4222-8222-222222222222';
const reportId = '33333333-3333-4333-8333-333333333333';
const origin = 'http://127.0.0.1:5173';
const provider = 'https://supabase.invalid';
const appearance = { hairStyle: 'short', clothing: 'casual', pants: 'navy', accessory: 'none',
  skinColor: '#f9cda8', hairColor: '#24364e', accentColor: '#665b94' };
const call = vi.fn<SafetyStore['call']>();
const multiplayer = createMultiplayer();
const server = createServer(createApp({
  supabaseAuth: { url: provider, publishableKey: 'sb_publishable_fixture', webOrigin: origin },
}, multiplayer.router, { call }, multiplayer));
const realtime = multiplayer.attach(server);
let baseUrl: string;

const state: SafetyState = {
  revision: 0, banned: false, moderator: false, blocks: [], ownBlocks: [], mutes: [],
  membership: 'unverified', ageEligibility: 'unknown',
};
const accounts = new Map([[player, { ...state }], [moderator, { ...state, moderator: true }]]);
const queue: Record<string, unknown>[] = [];
const sockets: Room[] = [];

beforeAll(async () => {
  const actualFetch = fetch;
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (!(input instanceof URL) || input.origin !== provider) return actualFetch(input, init);
    const headers = new Headers(init?.headers);
    if (input.pathname === '/auth/v1/token' && typeof init?.body === 'string') {
      const body: unknown = JSON.parse(init.body);
      const user = isMultiplayerRecord(body) && body.auth_code === 'staff' ? moderator : player;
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

afterAll(async () => {
  await Promise.all(sockets.filter(room => room.connection.isOpen).map(room => room.leave()));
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

async function signIn(code: 'staff' | 'player') {
  const request = await fetch(baseUrl + AUTH_GOOGLE_PATH, { redirect: 'manual' });
  const callback = await fetch(`${baseUrl}${AUTH_CALLBACK_PATH}?code=${code}`, {
    redirect: 'manual', headers: { Cookie: cookie(request, 'cvp_oauth_verifier=') },
  });
  return { callback, headers: callback.headers.get('location')?.includes('success') ? {
    Cookie: cookie(callback, 'cvp_account='), 'X-CVP-Account': code === 'staff' ? moderator : player,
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
  const room = await new Client(baseUrl).consumeSeatReservation(admission.reservation);
  sockets.push(room);
  let latest: MultiplayerSnapshot | undefined;
  room.onMessage('snapshot', (snapshot: unknown) => {
    if (isMultiplayerSnapshot(snapshot)) latest = snapshot;
  });
  return { room, token: admission.token, latest: () => latest };
}

async function snapshot(peer: Awaited<ReturnType<typeof join>>, count: number) {
  return vi.waitFor(() => {
    const value = peer.latest();
    if (!value || value.players.length !== count) throw new Error('Waiting for snapshot');
    return value;
  });
}

it('defaults social flags off, including for ordinary signed-in accounts', async () => {
  expect(await (await fetch(baseUrl + '/api/safety/features')).json()).toEqual({
    available: true, chat: false, friends: false, publicUgc: false, matching: false, rewards: false,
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
