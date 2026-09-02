import { expect, test, type Locator } from '@playwright/test';

const NARROW_VIEWPORT = { width: 320, height: 568 };

async function boundingBoxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, 'expected the element to be laid out').not.toBeNull();
  return box as NonNullable<typeof box>;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'What can I cook?' })
  ).toBeVisible();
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

    await page.getByRole('button', { name: 'Open menu' }).click();
    const menu = page.getByRole('navigation', { name: 'Menu' });
    await menu.getByRole('link', { name: /Settings/ }).click();

    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(menu).toBeHidden();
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
