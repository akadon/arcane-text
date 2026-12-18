import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import { hostedText } from './server/text-gateway.mjs'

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
    },
  },
};

export default defineConfig({
  plugins: [react(), hostedText()],
  server: { proxy: comfyProxy },
  preview: { proxy: comfyProxy },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor-react';
          if (id.includes('/src/services/content/')) return 'world-content';
          if (id.includes('/src/data/')) return 'core-catalogs';
          // Let Vite follow dynamic imports. Grouping all services together
          // made the cover download every encounter, spell and GM adapter.
        },
      },
    },
  },
})
