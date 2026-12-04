import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import {
  ADMIN_VERIFICATIONS_PATH,
  AUTH_CONFIG_PATH,
  AUTH_GMAIL_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_SESSION_PATH,
  HEALTH_PATH,
  VERIFICATION_REQUEST_PATH,
} from '@cvpverse/shared';
import { createApp } from '../src/app.js';

const TEST_ADMIN_TOKEN = 'test-only-admin-review-token';

it('does not expose account or verification operations by default', async () => {
  const server = createApp().listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Server did not bind');
    const url = `http://127.0.0.1:${address.port}`;
    const config = await fetch(url + AUTH_CONFIG_PATH);
    expect(await config.json()).toMatchObject({ devGmailLoginEnabled: false, messengerConfigured: false });
    const session = await fetch(url + AUTH_SESSION_PATH);
    expect(await session.json()).toEqual({ user: null });
    for (const [path, method] of [
      [AUTH_GMAIL_PATH, 'POST'],
      [VERIFICATION_REQUEST_PATH, 'POST'],
      [ADMIN_VERIFICATIONS_PATH, 'GET'],
      [`${ADMIN_VERIFICATIONS_PATH}/fixture/decision`, 'POST'],
    ]) {
      const result = await fetch(url + path, { method });
      expect(result.status).toBe(404);
      expect(result.headers.has('set-cookie')).toBe(false);
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

describe('HTTP API', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApp({
      devGmailLoginEnabled: true,
      adminReviewToken: TEST_ADMIN_TOKEN,
      messengerAdminUrl: 'https://m.me/cvpverse-test',
    }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Server did not bind to a TCP port');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  it('returns the shared health response', async () => {
    const response = await fetch(`${baseUrl}${HEALTH_PATH}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(response.headers.get('x-powered-by')).toBeNull();
  });

  it('returns a JSON 404 for unknown routes and methods', async () => {
    for (const [path, method] of [['/missing', 'GET'], [HEALTH_PATH, 'POST']]) {
      const response = await fetch(`${baseUrl}${path}`, { method });
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'Not found' });
    }
  });

  it('exposes public auth config without exposing secrets', async () => {
    const response = await fetch(`${baseUrl}${AUTH_CONFIG_PATH}`);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toEqual({
      googleClientId: null,
      devGmailLoginEnabled: true,
      messengerAdminUrl: 'https://m.me/cvpverse-test',
      messengerConfigured: true,
    });
    expect(JSON.stringify(data)).not.toContain(TEST_ADMIN_TOKEN);
  });

  it('completes Gmail sign-in, Messenger verification request, and audited admin approval without leaking email', async () => {
    // Reject non-Gmail addresses
    const badLogin = await fetch(`${baseUrl}${AUTH_GMAIL_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'user@yahoo.com', displayName: 'Mây' }),
    });
    expect(badLogin.status).toBe(400);

    // Sign in with Gmail
    const login = await fetch(`${baseUrl}${AUTH_GMAIL_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'hocsinh.cvp@gmail.com', displayName: 'Mây', classCohort: 'K32 · Tin' }),
    });
    expect(login.status).toBe(200);
    const cookieHeader = login.headers.get('set-cookie') ?? '';
    expect(cookieHeader).toContain('cvp_session=');
    expect(cookieHeader).toContain('HttpOnly');
    const cookie = cookieHeader.split(';')[0] ?? '';

    const loginBody = (await login.json()) as { user: Record<string, unknown> };
    expect(loginBody.user.displayName).toBe('Mây');
    expect(loginBody.user.classCohort).toBe('K32 · Tin');
    expect(loginBody.user.verificationStatus).toBe('unverified');
    expect(String(loginBody.user.verificationCode)).toMatch(/^CVP-[A-Z0-9]{6}$/);
    expect(loginBody.user.email).toBeUndefined();

    // Unauthenticated verification submission fails
    const unauthVerify = await fetch(`${baseUrl}${VERIFICATION_REQUEST_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messengerHandle: 'fb.com/may.cvp' }),
    });
    expect(unauthVerify.status).toBe(401);

    // Authenticated user submits Messenger verification request
    const verifyRes = await fetch(`${baseUrl}${VERIFICATION_REQUEST_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ messengerHandle: 'fb.com/may.cvp', note: 'Đã gửi ảnh thẻ qua Messenger' }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as { user: { verificationStatus: string }; request: { id: string; status: string } };
    expect(verifyBody.user.verificationStatus).toBe('pending');
    expect(verifyBody.request.status).toBe('pending');

    // Admin endpoint rejects unauthorized callers
    const unauthAdmin = await fetch(`${baseUrl}${ADMIN_VERIFICATIONS_PATH}`);
    expect(unauthAdmin.status).toBe(401);
    const wrongAdmin = await fetch(`${baseUrl}${ADMIN_VERIFICATIONS_PATH}`, {
      headers: { authorization: 'Bearer wrong-token' },
    });
    expect(wrongAdmin.status).toBe(401);

    // Authorized admin lists queue & approves badge
    const queueRes = await fetch(`${baseUrl}${ADMIN_VERIFICATIONS_PATH}`, {
      headers: { authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
    });
    expect(queueRes.status).toBe(200);
    const queue = (await queueRes.json()) as { requests: Array<{ id: string }>; auditLog: unknown[] };
    expect(queue.requests.some(item => item.id === verifyBody.request.id)).toBe(true);

    const approveRes = await fetch(`${baseUrl}${ADMIN_VERIFICATIONS_PATH}/${verifyBody.request.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
      body: JSON.stringify({ decision: 'verified', reviewNote: 'Đã xác nhận qua Messenger' }),
    });
    expect(approveRes.status).toBe(200);

    // Session now reflects verified CVP badge + audit log has entry
    const sessionRes = await fetch(`${baseUrl}${AUTH_SESSION_PATH}`, { headers: { cookie } });
    const sessionBody = (await sessionRes.json()) as { user: { verificationStatus: string; badgeLabel?: string; email?: string } };
    expect(sessionBody.user.verificationStatus).toBe('verified');
    expect(sessionBody.user.badgeLabel).toBe('CVP đã xác thực');
    expect(sessionBody.user.email).toBeUndefined();

    const queueAfter = (await (await fetch(`${baseUrl}${ADMIN_VERIFICATIONS_PATH}`, {
      headers: { authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
    })).json()) as { auditLog: Array<{ requestId: string; nextStatus: string }> };
    expect(queueAfter.auditLog[0]?.requestId).toBe(verifyBody.request.id);
    expect(queueAfter.auditLog[0]?.nextStatus).toBe('verified');

    // Logout clears session cleanly
    const logoutRes = await fetch(`${baseUrl}${AUTH_LOGOUT_PATH}`, { method: 'POST', headers: { cookie } });
    expect(logoutRes.status).toBe(200);
    const afterLogout = (await (await fetch(`${baseUrl}${AUTH_SESSION_PATH}`, { headers: { cookie } })).json()) as { user: null };
    expect(afterLogout.user).toBeNull();
  });

  it('exposes readiness check and security headers', async () => {
    const readyRes = await fetch(`${baseUrl}/ready`);
    expect(readyRes.status).toBe(200);
    expect(await readyRes.json()).toEqual({ status: 'ready' });
    expect(readyRes.headers.get('x-content-type-options')).toBe('nosniff');

    const configRes = await fetch(`${baseUrl}${AUTH_CONFIG_PATH}`);
    expect(configRes.headers.get('cache-control')).toBe('no-store');
  });
});

describe('Cloud HTTP hardening (CORS allowlist and Secure cookies)', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApp({
      devGmailLoginEnabled: true,
      allowedOrigins: ['https://chuyenvinhphuc.homes'],
      trustProxy: true,
      cookieSecure: true,
    }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Server did not bind to a TCP port');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  it('allows exact configured origin and rejects unlisted preflight origins', async () => {
    const allowedPreflight = await fetch(`${baseUrl}${AUTH_CONFIG_PATH}`, {
      method: 'OPTIONS',
      headers: { origin: 'https://chuyenvinhphuc.homes' },
    });
    expect(allowedPreflight.status).toBe(204);
    expect(allowedPreflight.headers.get('access-control-allow-origin')).toBe('https://chuyenvinhphuc.homes');
    expect(allowedPreflight.headers.get('access-control-allow-credentials')).toBe('true');

    const deniedPreflight = await fetch(`${baseUrl}${AUTH_CONFIG_PATH}`, {
      method: 'OPTIONS',
      headers: { origin: 'https://evil.example' },
    });
    expect(deniedPreflight.status).toBe(403);
    expect(deniedPreflight.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('marks session cookies as Secure when cookieSecure is enabled', async () => {
    const login = await fetch(`${baseUrl}${AUTH_GMAIL_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://chuyenvinhphuc.homes' },
      body: JSON.stringify({ email: 'cloud.cvp@gmail.com', displayName: 'Vân' }),
    });
    expect(login.status).toBe(200);
    expect(login.headers.get('access-control-allow-origin')).toBe('https://chuyenvinhphuc.homes');
    const setCookie = login.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Secure');

    const logout = await fetch(`${baseUrl}${AUTH_LOGOUT_PATH}`, { method: 'POST' });
    expect(logout.headers.get('set-cookie') ?? '').toContain('Secure');
  });
});
