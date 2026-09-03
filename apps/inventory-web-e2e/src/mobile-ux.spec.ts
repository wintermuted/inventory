import { expect, test, type Locator } from '@playwright/test';

const NARROW_VIEWPORT = { width: 320, height: 568 };

async function boundingBoxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, 'expected the element to be laid out').not.toBeNull();
  return box as NonNullable<typeof box>;
}

async function navigateViaMenu(
  page: import('@playwright/test').Page,
  name: string | RegExp
) {
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page
    .getByRole('navigation', { name: 'Menu' })
    .getByRole('link', { name })
    .click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'What can I cook?' })
  ).toBeVisible();
});

test.describe('mobile page chrome', () => {
  test('resets scroll position when navigating between routes', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const scrolledOffset = await page.evaluate(() => window.scrollY);
    expect(
      scrolledOffset,
      'expected discover to be tall enough to scroll'
    ).toBeGreaterThan(200);

    await navigateViaMenu(page, /Ingredients/);
    await expect(
      page.getByRole('region', { name: 'Ingredients' })
    ).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await navigateViaMenu(page, /Settings/);
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);
  });

  test('footer never overlaps main content', async ({ page }) => {
    for (const size of [NARROW_VIEWPORT, { width: 375, height: 667 }]) {
      await page.setViewportSize(size);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

      const overlap = await page.evaluate(() => {
        const main = document.querySelector('main');
        const footer = document.querySelector('footer');
        if (!main || !footer) {
          return null;
        }
        const mainBox = main.getBoundingClientRect();
        const footerBox = footer.getBoundingClientRect();
        return {
          mainBottom: mainBox.bottom,
          footerTop: footerBox.top,
          footerHeight: footerBox.height,
        };
      });

      expect(overlap, 'expected main and footer to be present').not.toBeNull();
      const { mainBottom, footerTop, footerHeight } = overlap!;
      expect(
        footerTop,
        `footer overlapped main content at ${size.width}x${size.height}`
      ).toBeGreaterThanOrEqual(mainBottom - 1);
      expect(
        footerHeight,
        `footer consumed too much of the ${size.height}px viewport`
      ).toBeLessThan(size.height * 0.25);
    }
  });
});

test.describe('mobile primary navigation', () => {
  test('reveals every destination through the hamburger menu', async ({
    page,
  }) => {
    const toggle = page.getByRole('button', { name: 'Open menu' });
    await expect(toggle).toBeVisible();

    // The inline bar collapses on mobile so nothing is truncated off-screen.
    await expect(
      page.getByRole('navigation', { name: 'Primary navigation' })
    ).toBeHidden();

    await toggle.click();
    const menu = page.getByRole('navigation', { name: 'Menu' });
    await expect(menu).toBeVisible();

    const viewportWidth = page.viewportSize()?.width ?? 0;
    for (const label of [
      'Discover',
      'Leftovers',
      'Recipes',
      'Meal plan',
      'Ingredients',
      'Tools',
      'Locations',
      'Settings',
    ]) {
      const link = menu.getByRole('link', { name: new RegExp(label) });
      await expect(link).toBeVisible();
      const box = await boundingBoxOf(link);
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 1);
    }
  });

  test('navigates and closes the menu at 320 CSS pixels', async ({ page }) => {
    await page.setViewportSize(NARROW_VIEWPORT);

    await navigateViaMenu(page, /Settings/);

    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Menu' })).toBeHidden();
  });

  test('closes the menu with Escape and restores focus', async ({ page }) => {
    const toggle = page.getByRole('button', { name: 'Open menu' });
    await toggle.click();
    await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Menu' })).toBeHidden();
    await expect(toggle).toBeFocused();
  });
});
