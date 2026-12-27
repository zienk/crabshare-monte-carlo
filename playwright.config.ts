import { defineConfig } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

// Worktrees that test at the same time each need a port of their own: PORT=5181 npm run e2e
const port = process.env.PORT ?? '5180';
const url = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  // Several worktrees may test at the same time, so each takes few browsers and gives them time.
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: url,
    channel: 'msedge',
    viewport: { width: 1366, height: 768 },
    locale: 'vi-VN',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    // A server that is already there may belong to another worktree.
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
