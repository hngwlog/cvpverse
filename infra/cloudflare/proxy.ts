export interface PagesProxyEnv {
  BACKEND_ORIGIN?: string;
  CVP_EDGE_KEY?: string;
  CVP_EDGE_WEB_ORIGIN?: string;
}

export interface PagesProxyContext {
  request: Request;
  env: PagesProxyEnv;
}

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'authorization',
  'content-type',
  'cookie',
  'origin',
  'user-agent',
  'x-cvp-account',
] as const;

const FORWARDED_RESPONSE_HEADERS = [
  'cache-control',
  'content-type',
  'etag',
  'location',
  'referrer-policy',
  'retry-after',
  'vary',
  'x-content-type-options',
] as const;
const CVP_COOKIES = new Set(['cvp_session', 'cvp_account', 'cvp_oauth_verifier', '__Host-cvp_account', '__Host-cvp_oauth_verifier']);

function parseBackendOrigin(raw: string | undefined): URL | null {
  if (!raw || !raw.trim()) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  const isLocalDev =
    parsed.protocol === 'http:' &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (parsed.protocol !== 'https:' && !isLocalDev) {
    return null;
  }
  if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    return null;
  }
  return parsed;
}

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export async function proxyToBackend(
  context: PagesProxyContext,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const backendOrigin = parseBackendOrigin(context.env.BACKEND_ORIGIN);
  if (!backendOrigin) {
    return jsonError(503, 'BACKEND_ORIGIN is not configured with a valid https origin.');
  }

  const incomingUrl = new URL(context.request.url);
  const edgeKey = context.env.CVP_EDGE_KEY;
  if (edgeKey) {
    const webOrigin = parseBackendOrigin(context.env.CVP_EDGE_WEB_ORIGIN);
    if (webOrigin?.protocol !== 'https:' || backendOrigin.protocol !== 'https:') {
      return jsonError(503, 'Protected proxy requires exact HTTPS origins.');
    }
    if (incomingUrl.origin !== webOrigin.origin) return jsonError(403, 'Origin not allowed.');
  }
  const socketPath = /^\/multiplayer(\/[\w-]{1,32}\/[\w-]{1,32})$/.exec(incomingUrl.pathname)?.[1];
  const upgrade = context.request.headers.get('upgrade')?.toLowerCase() === 'websocket';
  if (!socketPath && (upgrade || (incomingUrl.pathname !== '/health' && incomingUrl.pathname !== '/ready' && !incomingUrl.pathname.startsWith('/api/')))) {
    return jsonError(404, 'Not found');
  }
  if (socketPath && (!upgrade || context.request.method !== 'GET')) return jsonError(426, 'WebSocket upgrade required.');
  if (socketPath && context.request.headers.get('origin') !== incomingUrl.origin) return jsonError(403, 'Origin not allowed.');

  const upstreamUrl = new URL(backendOrigin);
  upstreamUrl.pathname = socketPath ?? incomingUrl.pathname;
  upstreamUrl.search = incomingUrl.search;
  const upstreamHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    if (socketPath && name !== 'origin') continue;
    const value = context.request.headers.get(name);
    if (value !== null) {
      if (name === 'cookie') {
        const cookies = value.split(';').map(cookie => cookie.trim()).filter(cookie => CVP_COOKIES.has(cookie.split('=', 1)[0] ?? ''));
        if (cookies.length) upstreamHeaders.set(name, cookies.join('; '));
      } else upstreamHeaders.set(name, value);
    }
  }
  if (edgeKey) upstreamHeaders.set('x-cvp-edge-key', edgeKey);
  if (socketPath) upstreamHeaders.set('upgrade', 'websocket');
  upstreamHeaders.set('x-forwarded-host', incomingUrl.host);
  upstreamHeaders.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));
  const clientIp = context.request.headers.get('cf-connecting-ip');
  if (clientIp) {
    upstreamHeaders.set('x-forwarded-for', clientIp);
  }

  const method = context.request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  try {
    const upstreamResponse = await fetchImpl(upstreamUrl.toString(), {
      method,
      headers: upstreamHeaders,
      body: hasBody ? context.request.body : undefined,
      redirect: 'manual',
    });
    // The Workers response carries the upgraded socket; rebuilding it would discard it.
    if (socketPath && upstreamResponse.status === 101) return upstreamResponse;

    const responseHeaders = new Headers();
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstreamResponse.headers.get(name);
      if (value !== null) {
        responseHeaders.set(name, value);
      }
    }

    const headersWithCookies = upstreamResponse.headers as Headers & {
      getSetCookie?: () => string[];
      getAll?: (name: string) => string[];
    };
    // Workers can expose getAll for Set-Cookie instead of getSetCookie.
    const combinedCookie = headersWithCookies.get('set-cookie');
    const setCookies = headersWithCookies.getSetCookie?.() ?? headersWithCookies.getAll?.('Set-Cookie') ??
      (combinedCookie ? [combinedCookie] : []);
    for (const cookie of setCookies) {
      responseHeaders.append('set-cookie', cookie);
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  } catch {
    return jsonError(502, 'Backend service is temporarily unavailable.');
  }
}
