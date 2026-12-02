import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 4 * 60 * 1000,
  reporter: 'list',
});
