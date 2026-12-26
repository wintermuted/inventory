import { expect, test, type Page } from '@playwright/test';

const production = Boolean(process.env.PAGES_PRODUCTION_URL);
const previewURL =
  process.env.PAGES_PRODUCTION_URL ?? process.env.PAGES_PREVIEW_URL;
if (!previewURL) {
  throw new Error(
    'PAGES_PRODUCTION_URL or PAGES_PREVIEW_URL is required for published Pages checks.'
  );
}
const storybookURL = new URL('storybook/', previewURL).href;
const removed = !production && process.env.PAGES_PREVIEW_ACTION === 'closed';

function findStoryId(index: unknown): string {
  if (
    typeof index !== 'object' ||
    index === null ||
    !('entries' in index) ||
    typeof index.entries !== 'object' ||
    index.entries === null ||
    Array.isArray(index.entries)
  ) {
    throw new Error('Published catalog has an invalid story index.');
  }
  const entries: unknown[] = Object.values(index.entries);
  for (const entry of entries) {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      'type' in entry &&
      entry.type === 'story' &&
      'id' in entry &&
      typeof entry.id === 'string' &&
      entry.id.length > 0
    ) {
      return entry.id;
    }
  }
  throw new Error('Published catalog contains no renderable stories.');
}

const recordingPages = new WeakSet<Page>();

/**
 * Records, in each document, the service worker that controlled it as it
 * loaded, before the app could register its own.
 */
function recordLoadingWorker() {
  Object.assign(window, {
    loadingWorker: navigator.serviceWorker.controller?.scriptURL ?? null,
  });
}

/**
 * Opens the app at `url` and waits until its own service worker controls the
 * page, failing after 30 seconds.
 *
 * The worker claims the page as it activates. If another app's worker
 * controlled the page when it loaded, as the root app's worker does a
 * preview's, the app then reloads itself, so this waits for the reloaded page
 * instead of navigating while that reload starts.
 */
async function activateAppWorker(page: Page, url: string) {
  if (!recordingPages.has(page)) {
    recordingPages.add(page);
    await page.addInitScript(recordLoadingWorker);
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    (scriptURL) => {
      const { loadingWorker } = window as Window & {
        loadingWorker?: string | null;
      };
      return (
        navigator.serviceWorker.controller?.scriptURL === scriptURL &&
        (loadingWorker === null || loadingWorker === scriptURL)
      );
    },
    new URL('sw.js', url).href,
    { timeout: 30_000 }
  );
}

test('publishes the catalog beside the app without service-worker navigation fallback', async ({
  page,
  request,
}) => {
  test.skip(removed, 'Closed previews are checked for removal instead.');
  await expect
    .poll(async () => (await request.get(previewURL)).status())
    .toBe(200);
  await expect
    .poll(async () => (await request.get(storybookURL)).status())
    .toBe(200);
  const indexResponse = await request.get(
    new URL('index.json', storybookURL).href
  );
  expect(indexResponse.ok()).toBe(true);
  const index: unknown = await indexResponse.json();
  const storyId = findStoryId(index);
  const iframeResponse = await request.get(
    new URL('iframe.html', storybookURL).href
  );
  expect(iframeResponse.ok()).toBe(true);
  expect(await iframeResponse.text()).toContain('storybook-root');
  const failedAssets: string[] = [];
  page.on('response', (response) => {
    if (
      response.url().startsWith(storybookURL) &&
      ['script', 'stylesheet'].includes(response.request().resourceType()) &&
      !response.ok()
    ) {
      failedAssets.push(response.url());
    }
  });
  if (!production) {
    await activateAppWorker(page, new URL('../../', previewURL).href);
  }
  await activateAppWorker(page, previewURL);
  const storyURL = new URL(storybookURL.replace(/\/$/, ''));
  storyURL.searchParams.set('path', `/story/${storyId}`);
  await page.goto(storyURL.href, { waitUntil: 'domcontentloaded' });
  const canvas = page.frameLocator('#storybook-preview-iframe');
  await expect(canvas.locator('body')).toHaveClass(/sb-show-main/);
  await expect(canvas.locator('#storybook-root')).not.toBeEmpty();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(canvas.locator('body')).toHaveClass(/sb-show-main/);
  await expect(canvas.locator('#storybook-root')).not.toBeEmpty();
  expect(failedAssets).toEqual([]);
});

test('selects a deployed story without relying on main-branch fixtures', () => {
  expect(
    findStoryId({
      entries: {
        docs: { type: 'docs', id: 'documentation-only' },
        renamed: { type: 'story', id: 'future-component--renamed' },
      },
    })
  ).toBe('future-component--renamed');
});

test('rejects missing or malformed deployed stories', () => {
  expect(() => findStoryId({ entries: [] })).toThrow(/invalid story index/);
  expect(() =>
    findStoryId({
      entries: { docs: { type: 'docs', id: 'documentation-only' } },
    })
  ).toThrow(/no renderable stories/);
});

test('removes both app and catalog when the preview closes', async ({
  request,
}) => {
  test.skip(!removed, 'Open previews are checked for publication instead.');
  for (const url of [previewURL, storybookURL]) {
    await expect.poll(async () => (await request.get(url)).status()).toBe(404);
  }
});
