import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `VITE_ASSET_BASE` is injected at packaging time so that static resources are
// served from a versioned mount (e.g. `/_assets/<version>/`). It only changes
// resource URLs, never page navigation.
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_ASSET_BASE || '/',
  build: {
    outDir: 'build/web',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
});
