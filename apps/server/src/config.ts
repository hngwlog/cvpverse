export interface ServerConfig {
  host: string;
  port: number;
}

export interface AuthServerOptions {
  googleClientId: string | null;
  adminReviewToken: string | null;
  messengerAdminUrl: string | null;
  dataFile: string | null;
}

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

export function readAuthOptions(env: NodeJS.ProcessEnv = process.env): AuthServerOptions {
  const googleClientId = env.GOOGLE_CLIENT_ID?.trim() || null;
  const adminReviewToken = env.ADMIN_REVIEW_TOKEN?.trim() || null;
  const messengerAdminUrl = readOptionalUrl(env.MESSENGER_ADMIN_URL, 'MESSENGER_ADMIN_URL');
  const dataFile = env.CVP_DATA_FILE?.trim() || null;
  return { googleClientId, adminReviewToken, messengerAdminUrl, dataFile };
}
