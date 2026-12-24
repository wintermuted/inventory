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
 * checks that Tab leaves the tab list, into `panel` when it's given, and
 * Shift+Tab returns to the selected tab.
 */
async function expectTabKeys(
  page: Page,
  tablist: Locator,
  initial: number,
  steps: TabStep[],
  panel?: Locator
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
  if (panel) {
    await expect(panel.locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Shift+Tab');
  await expect(tablist.getByRole('tab').nth(selected)).toBeFocused();
}

/**
 * Groups the page's recipes or ingredients by `groupBy` and shows the groups
 * as tabs. It picks the view options by value and position rather than by
 * label, so it works in any language.
 *
 * @returns The group tab list and the panel its tabs control.
 */
async function showGroupTabs(
  page: Page,
  groupBy: string
): Promise<{ tablist: Locator; panel: Locator }> {
  const select = page.locator(
    `select:has(option[value="none"]):has(option[value="${groupBy}"])`
  );
  await select.selectOption(groupBy);
  const tabsButton = select
    .locator('xpath=ancestor::*[@role="group"][1]')
    .getByRole('button')
    .last();
  await tabsButton.click();
  await expect(tabsButton).toHaveAttribute('aria-pressed', 'true');
  const tablist = page
    .getByRole('tablist')
    .filter({ has: page.locator('[aria-controls$="group-panel"]') });
  await expect(tablist).toBeVisible();
  return {
    tablist,
    panel: page.locator('[role="tabpanel"][id$="group-panel"]'),
  };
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

test('moves between recipe group tabs with the arrow keys', async ({
  page,
}) => {
  await page.goto('recipes/my-recipes');
  await expectHeading(page, 'My Recipes');
  const { tablist, panel } = await showGroupTabs(page, 'category');
  await expect(tablist).toHaveAccessibleName('Recipe category groups');
  await expect(tablist.getByRole('tab')).toHaveCount(10);
  await expect(tablist.getByRole('tab').first()).toHaveText(/^All/);

  await expectTabKeys(
    page,
    tablist,
    0,
    [
      ['ArrowRight', 1],
      ['ArrowLeft', 0],
      ['ArrowLeft', 9],
      ['ArrowRight', 0],
      ['End', 9],
      ['Home', 0],
      ['ArrowRight', 1],
    ],
    panel
  );
});

test('moves between ingredient group tabs with the arrow keys', async ({
  page,
}) => {
  await page.goto('ingredients');
  await expectHeading(page, 'Ingredients');
  const { tablist, panel } = await showGroupTabs(page, 'category');
  await expect(tablist).toHaveAccessibleName('Ingredient category groups');
  await expect(tablist.getByRole('tab')).toHaveCount(6);
  await expect(tablist.getByRole('tab').first()).toHaveText(/^All/);

  await expectTabKeys(
    page,
    tablist,
    0,
    [
      ['ArrowRight', 1],
      ['ArrowLeft', 0],
      ['ArrowLeft', 5],
      ['Home', 0],
      ['End', 5],
      ['ArrowLeft', 4],
    ],
    panel
  );
});

test('keeps each group tab list one Tab stop in a right-to-left language', async ({
  page,
}) => {
  await page.goto('recipes/my-recipes?lng=en-Arab');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const recipes = await showGroupTabs(page, 'category');
  await expectTabKeys(
    page,
    recipes.tablist,
    0,
    [
      ['ArrowLeft', 1],
      ['ArrowRight', 0],
      ['ArrowRight', 9],
      ['Home', 0],
      ['ArrowLeft', 1],
    ],
    recipes.panel
  );

  await page.goto('ingredients?lng=en-Arab');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const ingredients = await showGroupTabs(page, 'location');
  await expectTabKeys(
    page,
    ingredients.tablist,
    0,
    [
      ['ArrowLeft', 1],
      ['ArrowRight', 0],
      ['End', 2],
      ['ArrowLeft', 0],
      ['ArrowLeft', 1],
    ],
    ingredients.panel
  );
});

// ArrowLeft from the first recipe category tab wraps to the last one, which
// starts partly outside the strip. Focusing alone doesn't scroll a tab that's
// partly in view.
for (const [lng, previous] of [
  ['en', 'ArrowLeft'],
  ['en-Arab', 'ArrowRight'],
] as const) {
  test(`scrolls the group tab the arrow keys move to into view in ${lng}`, async ({
    page,
  }) => {
    await page.goto(`recipes/my-recipes?lng=${lng}`);
    const { tablist } = await showGroupTabs(page, 'category');
    expect(
      await tablist.evaluate((list) => list.scrollWidth > list.clientWidth)
    ).toBe(true);
    const tabs = tablist.getByRole('tab');
    await tabs.first().focus();
    await page.keyboard.press(previous);
    await expect(tabs.last()).toBeFocused();
    await expect
      .poll(() =>
        tabs.last().evaluate((tab) => {
          const strip = tab.closest('[role="tablist"]');
          if (!strip) {
            throw new Error('The tab is outside its tab list');
          }
          const tabBox = tab.getBoundingClientRect();
          const stripBox = strip.getBoundingClientRect();
          return Math.round(
            Math.max(
              0,
              stripBox.left - tabBox.left,
              tabBox.right - stripBox.right
            )
          );
        })
      )
      .toBe(0);
  });
}
