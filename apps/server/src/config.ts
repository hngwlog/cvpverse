export interface ServerConfig {
  host: string;
  port: number;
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
