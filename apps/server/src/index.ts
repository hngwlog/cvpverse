import { createApp } from './app.js';
import { readAuthOptions, readCloudOptions, readConfig, readSupabaseAuthOptions } from './config.js';

try {
  const { host, port } = readConfig();
  const authOptions = readAuthOptions();
  const cloudOptions = readCloudOptions();
  const supabaseAuth = readSupabaseAuthOptions();
  const server = createApp({ ...authOptions, ...cloudOptions, supabaseAuth }).listen(port, host, () => {
    console.info(`CVPverse API listening on ${host}:${port}`);
  });

  server.on('error', (error: Error) => {
    console.error('Failed to start CVPverse API:', error.message);
    process.exitCode = 1;
  });

  const shutdown = () => {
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
} catch (error) {
  console.error('Invalid server configuration:', error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
}
