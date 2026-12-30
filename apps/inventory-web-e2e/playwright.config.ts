import { defineConfig, devices } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';

import {
  fakeInventoryApiUrl,
  localOnlyPort,
  movedBuild,
  movedPort,
} from './src/test-builds';

// For CI, you may want to set BASE_URL to the deployed application. The
// pseudo-locale checks need a non-production build, so they can't run against
// a production deployment.
const configuredBaseUrl = process.env['BASE_URL'] || 'http://localhost:4300/';
// A trailing slash keeps the base path when a test opens a relative route.
const baseURL = configuredBaseUrl.endsWith('/')
  ? configuredBaseUrl
  : `${configuredBaseUrl}/`;
const useExistingBaseUrl = Boolean(process.env['BASE_URL']);
// Production builds leave out the pseudo-locales, so the tests run against an
// `e2e` mode build. It goes under node_modules so it never replaces the
// production build in apps/inventory-web/dist.
const e2eOutDir = '../../node_modules/.cache/inventory-web-e2e';
const localOnlyOutDir = '../../node_modules/.cache/inventory-web-local-only';
const movedOutDir = '../../node_modules/.cache/inventory-web-moved';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// require('dotenv').config();

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './src',
  outputDir: './test-output/playwright/output',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : undefined,
  reporter: process.env['CI']
    ? [
        [
          'html',
          {
            outputFolder: './test-output/playwright/report',
            open: 'on-failure',
          },
        ],
        ['blob', { outputDir: './test-output/playwright/blob-report' }],
        // CI writes the WCAG checks badge from the page scans in this report.
        ['json', { outputFile: './test-output/playwright/report.json' }],
      ]
    : [
        [
          'html',
          {
            outputFolder: './test-output/playwright/report',
            open: 'on-failure',
          },
        ],
      ],
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    baseURL,
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },
  /* Run your local dev server before starting the tests */
  webServer: useExistingBaseUrl
    ? undefined
    : [
        {
          command: `npx vite build --mode e2e --outDir ${e2eOutDir} --emptyOutDir && npx vite preview --outDir ${e2eOutDir} --port 4300 --strictPort`,
          url: 'http://localhost:4300',
          reuseExistingServer: !process.env['CI'],
          cwd: `${workspaceRoot}/apps/inventory-web`,
          env: { VITE_INVENTORY_API_URL: fakeInventoryApiUrl },
          timeout: 240_000,
        },
        // Builds without an Inventory API URL, such as the public site, leave
        // Cloud sync out of Settings. This build lets a test check that.
        {
          command: `npx vite build --outDir ${localOnlyOutDir} --emptyOutDir && npx vite preview --outDir ${localOnlyOutDir} --port ${localOnlyPort.toString()} --strictPort`,
          url: `http://localhost:${localOnlyPort.toString()}`,
          reuseExistingServer: !process.env['CI'],
          cwd: `${workspaceRoot}/apps/inventory-web`,
          env: { VITE_INVENTORY_API_URL: '' },
          timeout: 240_000,
        },
        // The old GitHub Pages address's last release, which says the app has
        // moved, built as CI builds it, without an Inventory API URL. The
        // `e2e` mode keeps the pseudo-locales, so they check the notice too.
        {
          command: `npx vite build --mode e2e --outDir ${movedOutDir} --emptyOutDir && npx vite preview --outDir ${movedOutDir} --port ${movedPort.toString()} --strictPort`,
          url: `http://localhost:${movedPort.toString()}/inventory/`,
          reuseExistingServer: !process.env['CI'],
          cwd: `${workspaceRoot}/apps/inventory-web`,
          env: { ...movedBuild, VITE_INVENTORY_API_URL: '' },
          timeout: 240_000,
        },
      ],
  projects: [
    {
      name: 'chromium',
      testIgnore: /(mobile-ux|pseudo-locale)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      testMatch: /mobile-ux\.spec\.ts/,
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'pseudo-locale',
      testMatch: /pseudo-locale\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
