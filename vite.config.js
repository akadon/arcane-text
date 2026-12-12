import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Local Qwen traffic goes through the dev/preview server so the browser never
// hits CORS: `/llm/v1/...` -> `http://127.0.0.1:8080/v1/...`.
const llmProxy = {
  '/llm': {
    target: 'http://127.0.0.1:8080',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/llm/, ''),
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: llmProxy },
  preview: { proxy: llmProxy },
})
