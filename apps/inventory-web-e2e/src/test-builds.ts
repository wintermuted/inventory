import { test, type Page } from '@playwright/test';

/**
 * The Inventory API URL built into the app that most tests use, as
 * `VITE_INVENTORY_API_URL`. Nothing runs there: tests that sync answer its
 * requests with `page.route`.
 */
export const fakeInventoryApiUrl = 'https://inventory-api.test';

/**
 * Whether Playwright serves its own builds, which it doesn't when `BASE_URL`
 * points the tests at a deployed app.
 */
export const servesTestBuilds = !process.env['BASE_URL'];

/**
 * The port of a production build without `VITE_INVENTORY_API_URL`, like the
 * public GitHub Pages site.
 */
export const localOnlyPort = 4302;

/**
 * The address of the build on {@link localOnlyPort}, or `undefined` when
 * `BASE_URL` points the tests at a deployed app and Playwright serves no
 * builds of its own.
 */
export const localOnlyBaseUrl = servesTestBuilds
  ? `http://localhost:${localOnlyPort.toString()}/`
  : undefined;

/**
 * Skips the running test when the deployed app `BASE_URL` points at leaves
 * Cloud sync out of Settings, as a build without an Inventory API URL does.
 * Playwright's own build always shows it, so there the test runs, and fails
 * if Cloud sync is missing. Call it with Settings open.
 */
export async function skipWithoutCloudSync(page: Page): Promise<void> {
  if (servesTestBuilds) {
    return;
  }
  const cloudSync = page.getByRole('heading', { name: 'Cloud sync', level: 2 });
  test.skip(
    (await cloudSync.count()) === 0,
    "BASE_URL's app has no Inventory API URL, so Settings leaves Cloud sync out."
  );
}
