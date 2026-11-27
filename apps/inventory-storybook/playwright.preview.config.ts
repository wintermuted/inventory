import { defineConfig, devices } from '@playwright/test';

const baseURL =
  process.env.PAGES_PRODUCTION_URL ?? process.env.PAGES_PREVIEW_URL;
if (!baseURL) {
  throw new Error(
    'PAGES_PRODUCTION_URL or PAGES_PREVIEW_URL is required for published Pages checks.'
  );
}

export default defineConfig({
  testDir: './tests',
  testMatch: /pages-preview\.spec\.ts/,
  outputDir: './test-output/pages-preview',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    trace: 'retain-on-failure',
  },
});
