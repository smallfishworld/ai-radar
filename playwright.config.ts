import { defineConfig } from '@playwright/test';

const port = process.env.PREVIEW_PORT || '4174';
const basePath = (process.env.VITE_BASE || '/').replace(/^\/?/, '/').replace(/\/?$/, '/');
const previewUrl = `http://127.0.0.1:${port}${basePath}`;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: previewUrl,
    headless: true,
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: previewUrl,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
