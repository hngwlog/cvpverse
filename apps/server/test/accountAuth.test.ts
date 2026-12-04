import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  ACCOUNT_CONTEXT_HEADER,
  ACCOUNT_PROFILE_IMPORT_PATH,
  ACCOUNT_PROFILE_PATH,
  AUTH_CALLBACK_PATH,
  AUTH_CONFIG_PATH,
  AUTH_GMAIL_PATH,
  AUTH_GOOGLE_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_SESSION_PATH,
  type AccountProfile,
} from '@cvpverse/shared';
import { createApp } from '../src/app.js';

const origin = 'https://cvpverse.example.test';
const supabaseUrl = 'https://supabase.example.test';
const publishableKey = 'sb_publishable_fake-for-http-tests';
const accountIds = {
  may: '11111111-1111-4111-8111-111111111111',
  song: '22222222-2222-4222-8222-222222222222',
};
type Account = keyof typeof accountIds;
const profile: AccountProfile = {
  displayName: 'Mây',
  cohort: 'K30',
  className: 'Chuyên Tin',
  appearance: {
    hairStyle: 'short', clothing: 'uniform', pants: 'navy', accessory: 'none',
    skinColor: '#f9cda8', hairColor: '#24364e', accentColor: '#4b8ea8',
  },
};
const httpFetch = fetch;
let server: Server;
let appUrl: string;
let expirySeconds: number;
let rejectRefresh: boolean;
let rejectAccess: boolean;
let unexpectedOwner: boolean;
let refreshCount: number;
let grants: Map<string, { account: Account; challenge: string }>;
let profiles: Map<string, unknown>;
const revoke = vi.fn();

function isAccount(value: string): value is Account {
  return value === 'may' || value === 'song';
}

function issueTokens(account: Account, renewed = false): Response {
  return Response.json({
    access_token: `access-${account}${renewed ? '-renewed' : ''}`,
    refresh_token: `refresh-${account}`,
    expires_in: renewed ? 3_600 : expirySeconds,
  });
}

function mockSupabase(input: Parameters<typeof fetch>[0], init?: RequestInit): Response {
  if (!(input instanceof URL)) throw new Error('Expected absolute URL');
  expect(input.origin).toBe(supabaseUrl);
  const headers = new Headers(init?.headers);
  expect(headers.get('apikey')).toBe(publishableKey);
  expect(init?.redirect).toBe('error');
  if (input.pathname === '/auth/v1/token') {
    if (typeof init?.body !== 'string') throw new Error('Missing JSON');
    const body: Record<string, unknown> = JSON.parse(init.body);
    if (input.searchParams.get('grant_type') === 'pkce') {
      const code = String(body.auth_code);
      const grant = grants.get(code);
      const challenge = createHash('sha256').update(String(body.code_verifier)).digest('base64url');
      if (!grant || grant.challenge !== challenge) return new Response(null, { status: 400 });
      grants.delete(code);
      return issueTokens(grant.account);
    }
    expect(input.searchParams.get('grant_type')).toBe('refresh_token');
    refreshCount++;
    const account = String(body.refresh_token).replace('refresh-', '');
    return rejectRefresh || !isAccount(account)
      ? new Response(null, { status: 400 }) : issueTokens(account, true);
  }

  const token = headers.get('Authorization') ?? '';
  const account = token.replace(/^Bearer access-/, '').replace(/-renewed$/, '');
  if (!isAccount(account) || (rejectAccess && !token.endsWith('-renewed'))) {
    return new Response(null, { status: 401 });
  }
  const id = accountIds[account];
  if (input.pathname === '/auth/v1/user') {
    return Response.json({ id, email: 'never-return-this@example.test' });
  }
  if (input.pathname === '/auth/v1/logout') {
    expect(input.searchParams.get('scope')).toBe('local');
    revoke(id);
    return new Response(null, { status: 204 });
  }
  if (input.pathname === '/rest/v1/cvp_memberships') {
    expect(input.searchParams.get('user_id')).toBe(`eq.${id}`);
    return Response.json(account === 'may' ? [{ user_id: id, status: 'verified' }] : []);
  }
  if (input.pathname === '/rest/v1/cvp_age_eligibility') {
    expect(input.searchParams.get('user_id')).toBe(`eq.${id}`);
    return Response.json(account === 'song' ? [{ user_id: id, status: 'adult' }] : []);
  }
  expect(input.pathname).toBe('/rest/v1/cvp_profiles');
  if (init?.method === 'POST') {
    if (typeof init.body !== 'string') throw new Error('Missing profile');
    const row: Record<string, unknown> = JSON.parse(init.body);
    expect(row.user_id).toBe(id);
    if (profiles.has(id) && !headers.get('Prefer')?.includes('resolution=merge-duplicates')) {
      return new Response(null, { status: 409 });
    }
    profiles.set(id, row);
  } else {
    expect(input.searchParams.get('user_id')).toBe(`eq.${id}`);
  }
  const owner = unexpectedOwner ? accountIds.song : id;
  return Response.json(profiles.has(owner) ? [profiles.get(owner)] : []);
}

beforeAll(async () => {
  vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => mockSupabase(...args));
  server = createApp({
    devGmailLoginEnabled: true,
    supabaseAuth: { url: supabaseUrl, publishableKey, webOrigin: origin },
  }).listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test API failed to bind');
  appUrl = `http://127.0.0.1:${address.port}`;
});

beforeEach(() => {
  expirySeconds = 3_600;
  rejectRefresh = false;
  rejectAccess = false;
  unexpectedOwner = false;
  refreshCount = 0;
  grants = new Map();
  profiles = new Map();
  revoke.mockClear();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

function request(path: string, options: RequestInit = {}) {
  return httpFetch(appUrl + path, { redirect: 'manual', ...options });
}

async function startLogin(account: Account) {
  const response = await request(AUTH_GOOGLE_PATH);
  expect(response.status).toBe(302);
  const authorize = new URL(response.headers.get('Location') ?? '');
  expect(authorize.origin).toBe(supabaseUrl);
  expect(authorize.pathname).toBe('/auth/v1/authorize');
  expect(authorize.searchParams.get('provider')).toBe('google');
  expect(authorize.searchParams.get('code_challenge_method')).toBe('s256');
  expect(authorize.searchParams.get('redirect_to')).toBe(origin + AUTH_CALLBACK_PATH);
  const challenge = authorize.searchParams.get('code_challenge');
  expect(challenge).toBeTruthy();
  const code = `google-code-${account}`;
  grants.set(code, { account, challenge: challenge ?? '' });
  const cookie = response.headers.getSetCookie()[0] ?? '';
  expect(cookie).toContain('__Host-cvp_oauth_verifier=');
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('Secure');
  expect(cookie).toContain('SameSite=Lax');
  return { code, verifierCookie: cookie.split(';')[0] };
}

async function login(account: Account, previousCookie?: string) {
  const { code, verifierCookie } = await startLogin(account);
  const response = await request(`${AUTH_CALLBACK_PATH}?code=${code}`, {
    headers: { cookie: [verifierCookie, previousCookie].filter(Boolean).join('; ') },
  });
  expect(response.status).toBe(303);
  expect(response.headers.get('Location')).toBe(`${origin}/?auth=success`);
  expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
  const cookies = response.headers.getSetCookie();
  expect(cookies.some(cookie => /__Host-cvp_oauth_verifier=.*Expires=Thu, 01 Jan 1970/i.test(cookie))).toBe(true);
  const session = cookies.find(cookie => cookie.startsWith('__Host-cvp_account='));
  expect(session).toContain('HttpOnly');
  expect(session).toContain('Secure');
  expect(session).not.toContain('access-');
  expect(session).not.toContain('refresh-');
  return session?.split(';')[0] ?? '';
}

function write(path: string, body: object, cookie?: string, account?: Account, source = origin) {
  return request(path, {
    method: path === ACCOUNT_PROFILE_PATH ? 'PUT' : 'POST',
    headers: {
      origin: source,
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...(account ? { [ACCOUNT_CONTEXT_HEADER]: accountIds[account] } : {}),
    },
    body: JSON.stringify(body),
  });
}

it('supports guest browsing and uses Google instead of legacy Gmail when configured', async () => {
  expect(await (await request(AUTH_SESSION_PATH)).json()).toEqual({ user: null });
  expect(await (await request(AUTH_CONFIG_PATH)).json()).toMatchObject({
    googleOAuthEnabled: true,
    devGmailLoginEnabled: false,
  });
  expect((await request(AUTH_GMAIL_PATH, { method: 'POST' })).status).toBe(404);
  const missingVerifier = await request(`${AUTH_CALLBACK_PATH}?code=not-from-this-browser`);
  expect(missingVerifier.headers.get('Location')).toBe(`${origin}/?auth=error`);
  const { verifierCookie } = await startLogin('may');
  const mismatched = await request(`${AUTH_CALLBACK_PATH}?code=wrong-code`, { headers: { cookie: verifierCookie ?? '' } });
  expect(mismatched.headers.get('Location')).toBe(`${origin}/?auth=error`);
  expect(mismatched.headers.get('Set-Cookie')).not.toContain('__Host-cvp_account');
  expect((await write(ACCOUNT_PROFILE_PATH, profile)).status).toBe(401);
  expect((await request(ACCOUNT_PROFILE_PATH)).status).toBe(401);
  const forged = await request(AUTH_SESSION_PATH, { headers: { Authorization: 'Bearer access-may' } });
  expect(await forged.json()).toEqual({ user: null });
});

it('returns membership and age independently, and saves strictly private profiles across sessions', async () => {
  const may = await login('may');
  expect(await (await request(AUTH_SESSION_PATH, { headers: { cookie: may } })).json()).toEqual({
    user: null, account: { id: accountIds.may, membership: 'verified', ageEligibility: 'unknown' },
  });
  expect((await write(ACCOUNT_PROFILE_PATH, profile, may)).status).toBe(409);
  expect((await write(ACCOUNT_PROFILE_PATH, profile, may, 'may', 'https://other.example.test')).status).toBe(403);
  expect((await write(ACCOUNT_PROFILE_PATH, { ...profile, userId: accountIds.song }, may, 'may')).status).toBe(400);
  expect((await write(ACCOUNT_PROFILE_PATH, { ...profile, displayName: 'may@example.test' }, may, 'may')).status).toBe(400);
  const written = await write(ACCOUNT_PROFILE_PATH, profile, may, 'may');
  expect(await written.json()).toEqual({ profile });

  const song = await login('song');
  expect(await (await request(AUTH_SESSION_PATH, { headers: { cookie: song } })).json()).toEqual({
    user: null, account: { id: accountIds.song, membership: 'unverified', ageEligibility: 'adult' },
  });
  const own = await request(`${ACCOUNT_PROFILE_PATH}?userId=${accountIds.may}`, { headers: { cookie: song } });
  expect(await own.json()).toEqual({ profile: null });
  expect((await request(`${ACCOUNT_PROFILE_PATH}/${accountIds.may}`, { headers: { cookie: song } })).status).toBe(404);
  expect((await request(ACCOUNT_PROFILE_PATH, {
    headers: { cookie: song, [ACCOUNT_CONTEXT_HEADER]: accountIds.may },
  })).status).toBe(409);
  expect((await write(ACCOUNT_PROFILE_PATH, profile, song, 'may')).status).toBe(409);
  const songProfile = { ...profile, displayName: 'Sông' };
  expect((await write(ACCOUNT_PROFILE_PATH, songProfile, song, 'song')).status).toBe(200);

  const secondBrowser = await login('may');
  expect(await (await request(ACCOUNT_PROFILE_PATH, { headers: { cookie: secondBrowser } })).json()).toEqual({ profile });
  // Even an unexpected response from the database must not be forwarded cross-account.
  unexpectedOwner = true;
  expect((await request(ACCOUNT_PROFILE_PATH, { headers: { cookie: may } })).status).toBe(503);
});

it('imports only with consent, into the current account, and never replaces a saved profile', async () => {
  const may = await login('may');
  expect((await write(ACCOUNT_PROFILE_IMPORT_PATH, { consent: false, profile }, may, 'may')).status).toBe(400);
  expect((await write(ACCOUNT_PROFILE_IMPORT_PATH, { consent: true, profile }, may, 'song')).status).toBe(409);
  const imported = await write(ACCOUNT_PROFILE_IMPORT_PATH, { consent: true, profile }, may, 'may');
  expect(await imported.json()).toEqual({ profile });
  const changed = { ...profile, displayName: 'Không Ghi Đè' };
  expect((await write(ACCOUNT_PROFILE_IMPORT_PATH, { consent: true, profile: changed }, may, 'may')).status).toBe(409);
  expect(await (await request(ACCOUNT_PROFILE_PATH, { headers: { cookie: may } })).json()).toEqual({ profile });
});

it('refreshes a short-lived provider token once across concurrent requests', async () => {
  expirySeconds = 4;
  const cookie = await login('may');
  rejectAccess = true;
  const [identity, playerProfile] = await Promise.all([
    request(AUTH_SESSION_PATH, { headers: { cookie } }),
    request(ACCOUNT_PROFILE_PATH, { headers: { cookie } }),
  ]);
  expect([identity.status, playerProfile.status]).toEqual([200, 200]);
  expect(await identity.json()).toMatchObject({ account: { id: accountIds.may } });
  expect(refreshCount).toBe(1);
});

it('rejects expired and provider-invalid tokens rather than trusting a prior identity', async () => {
  expirySeconds = 5;
  const cookie = await login('may');
  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + 6_000);
  try {
    rejectRefresh = true;
    expect((await request(ACCOUNT_PROFILE_PATH, { headers: { cookie } })).status).toBe(401);
    expect(await (await request(AUTH_SESSION_PATH, { headers: { cookie } })).json()).toEqual({ user: null });
    expect(refreshCount).toBe(1);
  } finally {
    vi.restoreAllMocks();
  }

  expirySeconds = 3_600;
  const invalidatedAtProvider = await login('song');
  rejectAccess = true;
  expect((await request(ACCOUNT_PROFILE_PATH, { headers: { cookie: invalidatedAtProvider } })).status).toBe(401);
});

it('rotates the browser session on account switch and blocks replay immediately after logout', async () => {
  const may = await login('may');
  const song = await login('song', may);
  const old = await request(AUTH_SESSION_PATH, { headers: { cookie: may } });
  expect(await old.json()).toEqual({ user: null });
  expect(old.headers.has('Set-Cookie')).toBe(false);
  expect((await write(AUTH_LOGOUT_PATH, {}, song, undefined, 'https://other.example.test')).status).toBe(403);
  expect((await request(ACCOUNT_PROFILE_PATH, { headers: { cookie: song } })).status).toBe(200);
  const loggedOut = await write(AUTH_LOGOUT_PATH, {}, song);
  expect(await loggedOut.json()).toEqual({ user: null });
  expect(loggedOut.headers.get('Set-Cookie')).toContain('__Host-cvp_account=;');
  expect((await request(ACCOUNT_PROFILE_PATH, { headers: { cookie: song } })).status).toBe(401);
  await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith(accountIds.song));
});
