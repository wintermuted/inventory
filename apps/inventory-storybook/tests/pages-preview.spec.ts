import { expect, test, type Page } from '@playwright/test';

const previewURL = process.env.PAGES_PREVIEW_URL;
if (!previewURL) {
  throw new Error(
    'PAGES_PREVIEW_URL is required for published-preview checks.'
  );
}
const storybookURL = new URL('storybook/', previewURL).href;
const removed = process.env.PAGES_PREVIEW_ACTION === 'closed';

async function activateAppWorker(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect
    .poll(() =>
      page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)
    )
    .toBe(new URL('sw.js', url).href);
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
  await activateAppWorker(page, new URL('../../', previewURL).href);
  await activateAppWorker(page, previewURL);
  await page.goto(
    `${storybookURL.replace(/\/$/, '')}?path=/story/components-page-header--default`,
    { waitUntil: 'domcontentloaded' }
  );
  const canvas = page.frameLocator('#storybook-preview-iframe');
  await expect(
    canvas.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(
    canvas.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
});

test('removes both app and catalog when the preview closes', async ({
  request,
}) => {
  test.skip(!removed, 'Open previews are checked for publication instead.');
  for (const url of [previewURL, storybookURL]) {
    await expect.poll(async () => (await request.get(url)).status()).toBe(404);
  }
});
