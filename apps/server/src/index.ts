import { createServer } from 'node:http';
import { createApp } from './app.js';
import { readAuthOptions, readCloudOptions, readCommunityChatOptions, readConfig, readMultiplayerOptions, readSafetyOptions, readSupabaseAuthOptions } from './config.js';
import { createSafetyStore } from './safety.js';
import { createMultiplayer } from './multiplayer.js';

try {
  const { host, port } = readConfig();
  const authOptions = readAuthOptions();
  const cloudOptions = readCloudOptions();
  const supabaseAuth = readSupabaseAuthOptions();
  const { enabled, edgeKey, allowedOrigins } = readMultiplayerOptions();
  const multiplayer = enabled ? createMultiplayer({ edgeKey, allowedOrigins }) : undefined;
  const { key: safetyKey, help: safetyHelpUrl } = readSafetyOptions();
  if (safetyKey && !supabaseAuth) throw new Error('CVP_SAFETY_SERVICE_KEY requires M09 Supabase configuration');
  const safety = safetyKey && supabaseAuth ? createSafetyStore(supabaseAuth.url, safetyKey) : undefined;
  const server = createServer(createApp({ ...authOptions, ...cloudOptions, edgeKey, supabaseAuth, safetyHelpUrl, communityChat: readCommunityChatOptions() }, multiplayer?.router, safety, multiplayer));
  const realtime = multiplayer?.attach(server);

  server.on('error', (error: Error) => {
    console.error('Failed to start CVPverse API:', error.message);
    process.exitCode = 1;
  });

  const shutdown = () => {
    if (realtime) {
      void realtime.shutdown();
      return;
    }
    server.close((error) => {
      if (error) {
        console.error('Failed to shut down CVPverse API:', error.message);
        process.exitCode = 1;
      }
    });
    server.closeIdleConnections();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  if (realtime) {
    try {
      await realtime.listen(port, host);
      console.info(`CVPverse API and multiplayer listening on ${host}:${port}`);
    } catch (error) {
      await realtime.shutdown();
      throw error;
    }
  } else {
    server.listen(port, host, () => console.info(`CVPverse API listening on ${host}:${port}`));
  }
} catch (error) {
  console.error('Failed to initialize CVPverse API:', error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
}
