import { expect, test } from '@playwright/test';

test('catalog lists product components', async ({ page, isMobile }) => {
  await page.goto('/?path=/story/components-page-header--default', {
    waitUntil: 'domcontentloaded',
  });
  const preview = page.frameLocator('#storybook-preview-iframe');
  await expect(
    preview.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
  if (isMobile) {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
  }
  await expect(
    page
      .getByRole('navigation', { name: 'Stories' })
      .getByRole('button', { name: 'Page header', exact: true })
  ).toBeVisible();
});

test('search stories remain interactive and show empty results', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=patterns-search--page&viewMode=story', {
    waitUntil: 'domcontentloaded',
  });
  const search = page.getByRole('combobox');
  await search.fill('chick');
  await expect(page.getByRole('option')).toHaveCount(2);
  await search.fill('zzzzzz');
  await expect(page.getByText('No matching items')).toBeVisible();
});

test('failed image displays the product fallback', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-preview-image--failed&viewMode=story',
    { waitUntil: 'domcontentloaded' }
  );
  await expect(
    page.getByRole('img', { name: 'Chickpea salad image placeholder' })
  ).toBeVisible();
  await expect(page.getByText('No preview image')).toBeVisible();
});

test('toolbar globals apply the product theme', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-page-header--default&viewMode=story&globals=theme:dark;flavor:herb',
    { waitUntil: 'domcontentloaded' }
  );
  await expect(
    page.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
});

test('shell controls update theme and flavor without persistence', async ({
  page,
  isMobile,
}) => {
  await page.goto('/iframe.html?id=product-app-shell--default&viewMode=story', {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  if (isMobile) {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Menu', exact: true })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close menu' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Menu', exact: true })
    ).toBeHidden();
  } else {
    await page.getByRole('button', { name: 'Herb', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  }
});

test('dark herb shell initializes without locking appearance controls', async ({
  page,
  isMobile,
}) => {
  await page.goto(
    '/iframe.html?id=product-app-shell--dark-herb&viewMode=story',
    { waitUntil: 'domcontentloaded' }
  );
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await page.getByRole('button', { name: 'Use light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(
    page.getByRole('button', { name: 'Use dark theme' })
  ).toBeVisible();
  if (!isMobile) {
    await page.getByRole('button', { name: 'Citrus', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-flavor', 'citrus');
    await expect(
      page.getByRole('button', { name: 'Citrus', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
  }
});
