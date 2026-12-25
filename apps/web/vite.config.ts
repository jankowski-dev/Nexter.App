import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      // Local flag comes from the API when the dev server proxies it; public/ui-config.js is a safe fallback.
      '/ui-config.js': 'http://localhost:3000',
      // Proxy the API health probe, but let browser navigations to the app route /health* fall through to the SPA.
      '/health': {
        target: 'http://localhost:3000',
        bypass(req) {
          if ((req.headers.accept ?? '').includes('text/html')) return '/index.html';
        },
      },
      '/ready': 'http://localhost:3000',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
