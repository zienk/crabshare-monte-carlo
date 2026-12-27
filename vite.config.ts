import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  test: {
    // Enough to be quick on 16 cores without filling the 8 GB of memory of the machine it is built on.
    maxWorkers: 5,
    // Tests that sample many batches need seconds, and longer when the machine is busy.
    testTimeout: 30_000,
    exclude: [...configDefaults.exclude, 'e2e/**', '**/.worktrees/**', '**/.superpowers/**'],
  },
});
