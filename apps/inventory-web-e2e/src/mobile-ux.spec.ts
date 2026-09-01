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
  test('shows every destination without horizontal overflow', async ({
    page,
  }) => {
    const navigation = page.getByRole('navigation', {
      name: 'Primary navigation',
    });

    const overflow = await navigation.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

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
      const link = navigation.getByRole('link', { name: new RegExp(label) });
      await expect(link).toBeVisible();
      const box = await boundingBoxOf(link);
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 1);
    }
  });

  test('keeps destinations reachable at 320 CSS pixels', async ({ page }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    const navigation = page.getByRole('navigation', {
      name: 'Primary navigation',
    });

    const overflow = await navigation.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    await navigation.getByRole('link', { name: /Settings/ }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  });
});
