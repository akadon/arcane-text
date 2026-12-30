import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';

import { hostedText } from './gateway/text-gateway.mjs';

const resolveDir = (rel) => fileURLToPath(new URL(rel, import.meta.url));

const comfyProxy = {
  '/comfy': {
    target: 'http://127.0.0.1:8188',
    changeOrigin: true,
    ws: true,
    rewrite: (path) => path.replace(/^\/comfy/, ''),
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('Origin', 'http://127.0.0.1:8188');
      });
      proxy.on('error', (_err, _req, res) => {
        if (res && typeof res.writeHead === 'function' && !res.headersSent) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ offline: true }));
        }
      });
    },
  },
};

export default defineConfig({
  plugins: [react(), hostedText()],
  resolve: {
    alias: {
      '@app': resolveDir('./app'),
      '@engine': resolveDir('./engine'),
      '@ai': resolveDir('./ai'),
      '@media': resolveDir('./media'),
      '@gateway': resolveDir('./gateway'),
    },
  },
  server: { proxy: comfyProxy },
  preview: { proxy: comfyProxy },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor-react';
          if (id.includes('/engine/catalog/content/')) return 'world-content';
          if (id.includes('/engine/catalog/')) return 'core-catalogs';
        },
      },
    },
  },
});
