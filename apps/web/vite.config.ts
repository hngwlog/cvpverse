import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const apiOrigin = `http://127.0.0.1:${process.env.PORT ?? '3001'}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.CVP_DEV_WEB_PORT ?? 5173),
    strictPort: true,
    proxy: {
      '/health': apiOrigin,
      '/api/multiplayer': { target: apiOrigin, changeOrigin: false },
      '/api': apiOrigin,
      '/multiplayer': {
        target: apiOrigin,
        changeOrigin: false,
        ws: true,
        rewrite: path => path.replace(/^\/multiplayer/, ''),
      },
    },
  },
  test: { environment: 'jsdom' },
});
