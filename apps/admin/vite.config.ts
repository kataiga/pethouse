import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The back-office is served by the same host as the API (`/` here, `/api` to the API), so it
// calls relative URLs and needs no CORS. In development, Vite forwards `/api` to a local API.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: { '/api': process.env.PETHOUSE_API_URL ?? 'http://localhost:3000' },
  },
  build: {
    sourcemap: true,
    // One bundle (~340 kB gzipped) for a handful of administrators: not worth code splitting.
    chunkSizeWarningLimit: 1500,
  },
});
