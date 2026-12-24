import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectHeading } from './routes';

/** A key to press on the focused tab and the index of the tab it selects. */
type TabStep = [key: string, index: number];

/**
 * Checks that the tab at `index` is selected and focused, that it alone is in
 * the Tab order, and that every `aria-controls` names a panel that exists.
 */
async function expectSelectedTab(
  page: Page,
  tablist: Locator,
  index: number
): Promise<void> {
  const tabs = tablist.getByRole('tab');
  await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(index)).toBeFocused();
  const count = await tabs.count();
  for (let tabIndex = 0; tabIndex < count; tabIndex += 1) {
    const tab = tabs.nth(tabIndex);
    const selected = tabIndex === index;
    await expect(tab).toHaveAttribute('aria-selected', String(selected));
    await expect(tab).toHaveAttribute('tabindex', selected ? '0' : '-1');
    const controls = await tab.getAttribute('aria-controls');
    if (selected) {
      expect(controls).not.toBeNull();
      await expect(page.locator(`[id="${controls}"]`)).toBeVisible();
    } else if (controls !== null) {
      await expect(page.locator(`[id="${controls}"]`)).toHaveCount(1);
    }
  }
}

/**
 * Presses each key on the focused tab and checks the tab it selects, then
 * checks that Tab leaves the tab list and Shift+Tab returns to the selected
 * tab.
 */
async function expectTabKeys(
  page: Page,
  tablist: Locator,
  initial: number,
  steps: TabStep[]
): Promise<void> {
  await tablist.getByRole('tab').nth(initial).focus();
  await expectSelectedTab(page, tablist, initial);
  let selected = initial;
  for (const [key, index] of steps) {
    await page.keyboard.press(key);
    await expectSelectedTab(page, tablist, index);
    selected = index;
  }
  await page.keyboard.press('Tab');
  await expect(tablist.locator(':focus')).toHaveCount(0);
  await page.keyboard.press('Shift+Tab');
  await expect(tablist.getByRole('tab').nth(selected)).toBeFocused();
}

test('moves between My Recipes tabs with the arrow keys', async ({ page }) => {
  await page.goto('recipes/my-recipes');
  await expectHeading(page, 'My Recipes');
  const tablist = page.getByRole('tablist', { name: 'Recipe sections' });
  await expect(tablist.getByRole('tab')).toHaveText([
    /Ready to cook/,
    /All recipes/,
    /Favorites/,
  ]);

  await expectTabKeys(page, tablist, 1, [
    ['ArrowRight', 2],
    ['ArrowRight', 0],
    ['ArrowLeft', 2],
    ['Home', 0],
    ['End', 2],
    ['ArrowLeft', 1],
  ]);
});

test('moves between Cookbooks tabs with the arrow keys', async ({ page }) => {
  await page.goto('recipes/cookbooks');
  await expectHeading(page, 'Cookbooks');
  const tablist = page.getByRole('tablist', { name: 'Recipe sections' });
  await expect(tablist.getByRole('tab')).toHaveText([
    /Cookbooks/,
    /Cookbook library/,
  ]);

  await expectTabKeys(page, tablist, 0, [
    ['ArrowRight', 1],
    ['ArrowRight', 0],
    ['ArrowLeft', 1],
    ['Home', 0],
    ['End', 1],
  ]);
});

test('moves between meal plan sidebar tabs with the arrow keys', async ({
  page,
}) => {
  await page.goto('meal-plan');
  await expectHeading(page, 'Meal plan');
  const tablist = page
    .getByRole('complementary')
    .getByRole('tablist', { name: 'Meal plan sidebar' });
  await expect(tablist.getByRole('tab')).toHaveText([
    /Meal ideas/,
    /Shopping list/,
  ]);

  await expectTabKeys(page, tablist, 0, [
    ['ArrowRight', 1],
    ['ArrowRight', 0],
    ['ArrowLeft', 1],
    ['Home', 0],
    ['End', 1],
    ['ArrowUp', 0],
    ['ArrowDown', 1],
  ]);
});

test('moves between add ingredient tabs with the arrow keys', async ({
  page,
}) => {
  await page.goto('ingredients');
  await expectHeading(page, 'Ingredients');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add ingredient' });
  const tablist = dialog.getByRole('tablist');
  await expect(tablist.getByRole('tab')).toHaveText([
    'Ingredient catalog',
    'Custom ingredient',
  ]);

  await expectTabKeys(page, tablist, 0, [
    ['ArrowRight', 1],
    ['ArrowRight', 0],
    ['ArrowLeft', 1],
    ['Home', 0],
    ['End', 1],
  ]);
});

test('swaps the tab arrow keys in a right-to-left language', async ({
  page,
}) => {
  await page.goto('recipes/my-recipes?lng=en-Arab');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const tablist = page.getByRole('tablist').first();
  await expect(tablist.getByRole('tab')).toHaveCount(3);

  await expectTabKeys(page, tablist, 1, [
    ['ArrowLeft', 2],
    ['ArrowLeft', 0],
    ['ArrowRight', 2],
    ['Home', 0],
    ['End', 2],
  ]);
});
