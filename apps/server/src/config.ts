export interface ServerConfig {
  host: string;
  port: number;
}

export interface AuthServerOptions {
  devGmailLoginEnabled: boolean;
  adminReviewToken: string | null;
  messengerAdminUrl: string | null;
  dataFile: string | null;
}

export interface SupabaseAuthOptions {
  url: string;
  publishableKey: string;
  webOrigin: string;
}

export interface CloudServerOptions {
  allowedOrigins: string[];
  trustProxy: boolean;
  cookieSecure: boolean;
}

export type ServerAppOptions = AuthServerOptions & CloudServerOptions & {
  supabaseAuth: SupabaseAuthOptions | null;
  safetyHelpUrl?: string;
  communityChat?: CommunityChatOptions;
  edgeKey?: string;
};

export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const host = env.HOST ?? '127.0.0.1';
  const rawPort = env.PORT ?? '3001';

  if (!host || /[\s/\\]/.test(host)) {
    throw new Error('HOST must be a non-empty hostname or IP address');
  }
  if (!/^\d+$/.test(rawPort)) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  const port = Number(rawPort);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return { host, port };
}

function readOptionalUrl(raw: string | undefined, name: string): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${name} must be a valid https URL`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`${name} must use https://`);
  }
  return parsed.toString();
}

function readBooleanFlag(raw: string | undefined, name: string, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  throw new Error(`${name} must be true or false`);
}

function readAllowedOrigins(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  const origins: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed === '*') {
      throw new Error('CORS_ALLOWED_ORIGINS must list exact origins and cannot use wildcard "*"');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(`CORS_ALLOWED_ORIGINS contains invalid origin: ${trimmed}`);
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`CORS_ALLOWED_ORIGINS origin must use http:// or https://: ${trimmed}`);
    }
    if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw new Error(`CORS_ALLOWED_ORIGINS entry must be an origin without path/query/hash: ${trimmed}`);
    }
    if (!origins.includes(parsed.origin)) {
      origins.push(parsed.origin);
    }
  }
  return origins;
}

export function readAuthOptions(env: NodeJS.ProcessEnv = process.env): AuthServerOptions {
  const devGmailLoginEnabled = (env.NODE_ENV === 'development' || env.NODE_ENV === 'test')
    && readBooleanFlag(env.CVP_DEV_GMAIL_LOGIN, 'CVP_DEV_GMAIL_LOGIN', false);
  const adminReviewToken = env.ADMIN_REVIEW_TOKEN?.trim() || null;
  const messengerAdminUrl = readOptionalUrl(env.MESSENGER_ADMIN_URL, 'MESSENGER_ADMIN_URL');
  const dataFile = env.CVP_DATA_FILE?.trim() || null;
  return { devGmailLoginEnabled, adminReviewToken, messengerAdminUrl, dataFile };
}

function readAuthOrigin(raw: string, name: string, requireHttps: boolean): string {
  const url = new URL(raw);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback && !requireHttps))) {
    throw new Error(`${name} must be an HTTPS origin (loopback HTTP is allowed locally)`);
  }
  return url.origin;
}

export function readSupabaseAuthOptions(env: NodeJS.ProcessEnv = process.env): SupabaseAuthOptions | null {
  const endpoint = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const origin = env.CVP_WEB_ORIGIN?.trim();
  if (!endpoint && !publishableKey && !origin) return null;
  if (!endpoint || !publishableKey || !origin) {
    throw new Error('SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and CVP_WEB_ORIGIN must be configured together');
  }
  // Local Supabase supplies a legacy anon JWT instead of an sb_publishable_* key.
  // Reject service/secret keys even if accidentally supplied under the public key variable.
  if (!/^sb_publishable_[\w-]+$/.test(publishableKey)) {
    let payload: unknown;
    try {
      const parts = publishableKey.split('.');
      if (parts.length !== 3 || !parts[1]) throw new Error();
      payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch {
      throw new Error('SUPABASE_PUBLISHABLE_KEY must be a publishable key or a legacy anon key');
    }
    if (typeof payload !== 'object' || payload === null || !('role' in payload) || payload.role !== 'anon') {
      throw new Error('SUPABASE_PUBLISHABLE_KEY cannot be a privileged key');
    }
  }
  const production = env.NODE_ENV === 'production';
  return {
    url: readAuthOrigin(endpoint, 'SUPABASE_URL', production),
    publishableKey,
    webOrigin: readAuthOrigin(origin, 'CVP_WEB_ORIGIN', production),
  };
}

export function readCloudOptions(env: NodeJS.ProcessEnv = process.env): CloudServerOptions {
  const isProd = env.NODE_ENV === 'production';
  const allowedOrigins = readAllowedOrigins(env.CORS_ALLOWED_ORIGINS);
  const trustProxy = readBooleanFlag(env.TRUST_PROXY, 'TRUST_PROXY', false);
  const cookieSecure = readBooleanFlag(env.COOKIE_SECURE, 'COOKIE_SECURE', isProd);
  return { allowedOrigins, trustProxy, cookieSecure };
}

export function readSafetyOptions(env: NodeJS.ProcessEnv = process.env) {
  const key = env.CVP_SAFETY_SERVICE_KEY?.trim();
  if (key && !/^sb_secret_[\w-]+$/.test(key)) {
    let payload: unknown;
    try {
      const [, encoded] = key.split('.');
      if (!encoded || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) throw new Error();
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    } catch {
      throw new Error('CVP_SAFETY_SERVICE_KEY must be a server-only Supabase key');
    }
    if (typeof payload !== 'object' || payload === null || !('role' in payload) || payload.role !== 'service_role') {
      throw new Error('CVP_SAFETY_SERVICE_KEY must be a server-only Supabase key');
    }
  }
  const help = readOptionalUrl(env.CVP_SAFETY_HELP_URL, 'CVP_SAFETY_HELP_URL');
  if (help) {
    const url = new URL(help);
    if (url.username || url.password) throw new Error('CVP_SAFETY_HELP_URL must not include credentials');
  }
  return { key, help: help ?? undefined };
}

export interface CommunityChatOptions {
  enabled: boolean;
  guestRead: boolean;
}

export function readMultiplayerOptions(env: NodeJS.ProcessEnv = process.env) {
  const local = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
  const enabled = readBooleanFlag(env.CVP_MULTIPLAYER, 'CVP_MULTIPLAYER', local);
  const edgeKey = env.CVP_EDGE_KEY?.trim() || undefined;
  if (edgeKey && !/^[a-f\d]{64}$/.test(edgeKey)) throw new Error('CVP_EDGE_KEY must be 64 lowercase hex characters');
  const allowedOrigins = enabled && !local ? readAllowedOrigins(env.CORS_ALLOWED_ORIGINS) : undefined;
  if (allowedOrigins && (!edgeKey || !allowedOrigins.length || allowedOrigins.some(origin => !origin.startsWith('https://')))) {
    throw new Error('Hosted multiplayer requires CVP_EDGE_KEY and exact HTTPS CORS_ALLOWED_ORIGINS');
  }
  return { enabled, edgeKey, allowedOrigins };
}

export function readCommunityChatOptions(env: NodeJS.ProcessEnv = process.env): CommunityChatOptions {
  const enabled = ['development', 'test'].includes(env.NODE_ENV ?? '')
    && readBooleanFlag(env.CVP_COMMUNITY_CHAT, 'CVP_COMMUNITY_CHAT', false);
  return { enabled, guestRead: enabled && readBooleanFlag(env.CVP_COMMUNITY_CHAT_GUEST_READ, 'CVP_COMMUNITY_CHAT_GUEST_READ', false) };
}
