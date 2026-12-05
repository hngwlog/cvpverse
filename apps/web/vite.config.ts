import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const apiOrigin = `http://127.0.0.1:${process.env.PORT ?? '3001'}`;

export default defineConfig(({ command }) => ({
  plugins: [
    react(), tailwindcss(),
    {
      name: 'cvp-public-maps',
      apply: 'build',
      enforce: 'pre',
      transform(source, id) {
        if (command !== 'build' || !/\/game\/maps\/(campus-cvp|room-community)\.json$/.test(id)) return;
        // Strip private connectors from the shipped JSON, not merely from the HUD.
        const map: { layers: { name: string; objects?: { name: string }[] }[] } = JSON.parse(source);
        const restricted = new Set(['portal-dorm', 'portal-garage', 'dining-to-dorm', 'from-dorm', 'return-dorm', 'return-garage']);
        for (const layer of map.layers) {
          if (layer.name === 'Portals' || layer.name === 'Spawns') {
            layer.objects = layer.objects?.filter(object => !restricted.has(object.name));
          }
        }
        return JSON.stringify(map);
      },
      generateBundle(_options, bundle) {
        const privateMap = /\/game\/maps\/(room-dorm-[^/]+|room-garage|fixture|demo|campus-asset-test)\.json$/;
        for (const output of Object.values(bundle)) {
          if (output.type === 'chunk' && Object.entries(output.modules).some(([id, module]) => privateMap.test(id) && module.renderedLength > 0)) {
            this.error('Restricted map data in the public bundle');
          }
          if (output.type === 'asset' && output.fileName.includes('garage-cvp')) {
            this.error('Restricted garage tileset in the public bundle');
          }
        }
      },
    },
  ],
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
}));
