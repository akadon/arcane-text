import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Local Qwen traffic goes through the dev/preview server so the browser never
// hits CORS: `/llm/v1/...` -> `http://127.0.0.1:8080/v1/...`.
// The server's control routes (/unload, /load) require a same-origin JSON
// POST. The browser talks to Vite, so make the proxied request look like it
// came from the model server itself. Chat requests are unaffected.
const rewriteOrigin = (proxy) => {
  proxy.on('proxyReq', (proxyReq) => {
    proxyReq.setHeader('Host', '127.0.0.1:8080');
    proxyReq.setHeader('Origin', 'http://127.0.0.1:8080');
    proxyReq.setHeader('Referer', 'http://127.0.0.1:8080/');
  });
};

const llmProxy = {
  '/llm': {
    target: 'http://127.0.0.1:8080',
    changeOrigin: false,
    rewrite: (path) => path.replace(/^\/llm/, ''),
    configure: rewriteOrigin,
  },
};

const comfyProxy = {
  '/comfy': {
    target: 'http://127.0.0.1:8188',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/comfy/, ''),
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('Origin', 'http://127.0.0.1:8188');
      });
    },
  },
};

// Pollinations rejects some cross-origin browser GETs (403). Images therefore
// go through this local proxy as same-origin `/img/...` requests.
const imageProxy = {
  '/img': {
    target: 'https://image.pollinations.ai',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/img/, ''),
    headers: { Referer: 'https://pollinations.ai/' },
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { ...llmProxy, ...comfyProxy, ...imageProxy },
    // To enable encrypted mobile/tablet couch play over Tailscale Serve (`tailscale serve 5173`),
    // add your exact MagicDNS hostname below, e.g. allowedHosts: ['my-pc.tailnet.ts.net'].
  },
  preview: { proxy: { ...llmProxy, ...comfyProxy, ...imageProxy } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor-react';
          if (id.includes('/src/services/content/')) return 'world-content';
          if (id.includes('/src/data/')) return 'core-catalogs';
          if (id.includes('/src/engine/') || id.includes('/src/services/')) return 'arcane-engine';
        },
      },
    },
  },
})
