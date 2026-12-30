import { expect, test } from '@playwright/test';

test('shares the fridge mark between the header, browser, and install icons', async ({
  page,
}) => {
  await page.goto('./');

  const home = page.getByRole('link', { name: 'Inventory home' });
  const mark = home.locator('img');
  await expect(mark).toBeVisible();
  await expect(mark).toHaveAttribute('alt', '');

  const favicon = await page
    .locator('link[rel="icon"]')
    .evaluate((link) => (link as HTMLLinkElement).href);
  await expect(mark).toHaveJSProperty('src', favicon);
  await expect(mark).toHaveJSProperty('naturalWidth', 128);

  const manifestUrl = await page
    .locator('link[rel="manifest"]')
    .evaluate((link) => (link as HTMLLinkElement).href);
  const manifestResponse = await page.request.get(manifestUrl);
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  expect(manifest.icons).toContainEqual(
    expect.objectContaining({ src: new URL(favicon).pathname, sizes: 'any' })
  );
  const touchIcon = await page
    .locator('link[rel="apple-touch-icon"]')
    .evaluate((link) => (link as HTMLLinkElement).href);
  const icons: { src: string; sizes: string; purpose?: string }[] =
    manifest.icons;
  const rasters = [
    ...icons.filter(({ sizes }) => sizes !== 'any'),
    { src: touchIcon, sizes: '180x180', purpose: undefined },
  ];
  expect(rasters.map(({ sizes, purpose }) => [sizes, purpose])).toEqual([
    ['192x192', 'any'],
    ['512x512', 'any'],
    ['512x512', 'maskable'],
    ['180x180', undefined],
  ]);
  for (const { src, sizes } of rasters) {
    const dimensions = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, new URL(src, manifestUrl).href);
    expect(dimensions, src).toBe(sizes);
  }
});
