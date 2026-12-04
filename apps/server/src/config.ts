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

export interface CloudServerOptions {
  allowedOrigins: string[];
  trustProxy: boolean;
  cookieSecure: boolean;
}

export type ServerAppOptions = AuthServerOptions & CloudServerOptions;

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
    if (parsed.pathname !== '/' || parsed.search || parsed.hash) {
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

export function readCloudOptions(env: NodeJS.ProcessEnv = process.env): CloudServerOptions {
  const isProd = env.NODE_ENV === 'production';
  const allowedOrigins = readAllowedOrigins(env.CORS_ALLOWED_ORIGINS);
  const trustProxy = readBooleanFlag(env.TRUST_PROXY, 'TRUST_PROXY', false);
  const cookieSecure = readBooleanFlag(env.COOKIE_SECURE, 'COOKIE_SECURE', isProd);
  return { allowedOrigins, trustProxy, cookieSecure };
}
