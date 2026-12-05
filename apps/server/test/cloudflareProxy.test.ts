import { describe, expect, it, vi } from 'vitest';
import { proxyToBackend } from '../../../infra/cloudflare/proxy.js';

describe('Cloudflare Pages reverse proxy', () => {
  it('returns 503 when BACKEND_ORIGIN is missing or insecure', async () => {
    for (const origin of [undefined, '', 'http://api.chuyenvinhphuc.homes', 'https://api.chuyenvinhphuc.homes/v1']) {
      const response = await proxyToBackend({
        request: new Request('https://chuyenvinhphuc.homes/health'),
        env: { BACKEND_ORIGIN: origin },
      });
      expect(response.status).toBe(503);
    }
  });

  it('forwards /api/* requests to BACKEND_ORIGIN and preserves cookies and forwarded headers', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      expect(url).toBe('https://api.chuyenvinhphuc.homes/api/auth/gmail?step=1');
      expect(init?.method).toBe('POST');
      expect(init?.redirect).toBe('manual');
      const forwardedHeaders = new Headers(init?.headers);
      expect(forwardedHeaders.get('cookie')).toBe('cvp_session=abc');
      expect(forwardedHeaders.get('x-forwarded-host')).toBe('chuyenvinhphuc.homes');
      expect(forwardedHeaders.get('x-forwarded-proto')).toBe('https');
      expect(forwardedHeaders.get('x-forwarded-for')).toBe('203.0.113.10');

      return new Response(JSON.stringify({ user: { id: 'u1' } }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-cookie': 'cvp_session=xyz; Path=/; HttpOnly; SameSite=Lax; Secure',
          'cache-control': 'no-store',
        },
      });
    });

    const response = await proxyToBackend(
      {
        request: new Request('https://chuyenvinhphuc.homes/api/auth/gmail?step=1', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: 'cvp_session=abc; CF_Authorization=never-forward',
            'cf-connecting-ip': '203.0.113.10',
          },
          body: JSON.stringify({ email: 'demo@gmail.com', displayName: 'An' }),
        }),
        env: { BACKEND_ORIGIN: 'https://api.chuyenvinhphuc.homes' },
      },
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('cvp_session=xyz');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ user: { id: 'u1' } });
  });

  it('rejects paths outside /health and /api/ and handles upstream failures cleanly', async () => {
    const blocked = await proxyToBackend({
      request: new Request('https://chuyenvinhphuc.homes/secret'),
      env: { BACKEND_ORIGIN: 'https://api.chuyenvinhphuc.homes' },
    });
    expect(blocked.status).toBe(404);

    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('network down');
    });
    const failed = await proxyToBackend(
      {
        request: new Request('https://chuyenvinhphuc.homes/health'),
        env: { BACKEND_ORIGIN: 'https://api.chuyenvinhphuc.homes' },
      },
      failingFetch,
    );
    expect(failed.status).toBe(502);
  });

  it('preserves OAuth redirects, separate session cookies, and the account intent header', async () => {
    const response = await proxyToBackend({
      request: new Request('https://app.example.test/api/auth/callback?code=fixture', {
        headers: { 'x-cvp-account': 'fixture-id' },
      }),
      env: { BACKEND_ORIGIN: 'https://api.example.test' },
    }, async (_url, options) => {
      expect(options?.redirect).toBe('manual');
      expect(new Headers(options?.headers).get('x-cvp-account')).toBe('fixture-id');
      const headers = new Headers({
        location: 'https://app.example.test/?auth=success',
        'cache-control': 'no-store',
      });
      headers.append('Set-Cookie', '__Host-cvp_account=fixture; Path=/; HttpOnly; Secure');
      headers.append('Set-Cookie', '__Host-cvp_oauth_verifier=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure');
      return new Response(null, { headers, status: 303 });
    });
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('https://app.example.test/?auth=success');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.getSetCookie()).toEqual([
      '__Host-cvp_account=fixture; Path=/; HttpOnly; Secure',
      '__Host-cvp_oauth_verifier=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure',
    ]);
  });

  it('rewrites only the multiplayer socket route and returns the upgraded response unchanged', async () => {
    const upgraded = new Response();
    Object.defineProperty(upgraded, 'status', { value: 101 });
    const upstream = vi.fn<typeof fetch>(async (url, options) => {
      expect(url).toBe('https://fly-origin.example.test/process-1/room_1?sessionId=test-seat');
      const headers = new Headers(options?.headers);
      expect(headers.get('upgrade')).toBe('websocket');
      expect(headers.get('origin')).toBe('https://preview.example.test');
      expect(headers.get('x-cvp-edge-key')).toBe('trusted-fixture');
      expect(headers.has('cookie')).toBe(false);
      expect(options?.redirect).toBe('manual');
      return upgraded;
    });
    const env = {
      BACKEND_ORIGIN: 'https://fly-origin.example.test', CVP_EDGE_KEY: 'trusted-fixture',
      CVP_EDGE_WEB_ORIGIN: 'https://preview.example.test',
    };
    const url = 'https://preview.example.test/multiplayer/process-1/room_1?sessionId=test-seat';
    const request = new Request(url, {
      headers: { origin: 'https://preview.example.test', upgrade: 'websocket', cookie: 'private=fixture', 'x-cvp-edge-key': 'spoofed' },
    });
    expect(await proxyToBackend({ request, env }, upstream)).toBe(upgraded);
    expect((await proxyToBackend({ request: new Request(url), env }, upstream)).status).toBe(426);
    expect((await proxyToBackend({
      request: new Request(url, { headers: { origin: 'https://wrong.example.test', upgrade: 'websocket' } }), env,
    }, upstream)).status).toBe(403);
    expect((await proxyToBackend({
      request: new Request('https://preview.example.test/api/multiplayer/session', { headers: { upgrade: 'websocket' } }), env,
    }, upstream)).status).toBe(404);
    expect((await proxyToBackend({
      request: new Request('https://unprotected.pages.dev/api/multiplayer/session', { headers: { origin: 'https://preview.example.test' } }), env,
    }, upstream)).status).toBe(403);
    expect(upstream).toHaveBeenCalledOnce();
  });
});
