import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  fakeInventoryApiUrl,
  localOnlyBaseUrl,
  servesTestBuilds,
  skipWithoutCloudSync,
} from './test-builds';

test('preserves preview fallback and breadcrumb navigation through canonical UI', async ({
  page,
}) => {
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'image'
      ? route.abort()
      : route.continue()
  );
  await page.goto('/ingredients');
  await expect(
    page.getByRole('heading', { name: 'Ingredients', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Butter image placeholder' })
  ).toHaveCSS('height', '160px');
  await page.getByRole('link', { name: 'Butter', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Butter', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Butter image placeholder' })
  ).toBeVisible();
  await expect(
    page.getByText('No preview image', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Ingredients', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Ingredients', level: 1 })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/ingredients$/);
});

async function openNavigationMenu(page: Page, name: 'Recipes' | 'My Kitchen') {
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  });
  const toggle = navigation.getByRole('button', {
    name: `Toggle ${name} menu`,
  });
  // Keep the pointer inside the group so it cannot dismiss the menu on the way to a link.
  await toggle.hover();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.press('Enter');
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  return navigation;
}

async function navigateToMyRecipes(page: Page) {
  const navigation = await openNavigationMenu(page, 'Recipes');
  await navigation.getByRole('link', { name: 'My Recipes' }).click();
  await expect(
    page.getByRole('heading', { name: 'My Recipes', exact: true, level: 1 })
  ).toBeVisible();
}

async function navigateToCookbooks(page: Page) {
  const navigation = await openNavigationMenu(page, 'Recipes');
  await navigation.getByRole('link', { name: 'Cookbooks' }).click();
  await expect(
    page.getByRole('heading', { name: 'Cookbooks', exact: true, level: 1 })
  ).toBeVisible();
}

async function navigateToKitchenPage(
  page: Page,
  destination: 'Ingredients' | 'Leftovers' | 'Locations' | 'Tools'
) {
  const destinationPath = {
    Ingredients: '/ingredients',
    Leftovers: '/leftovers',
    Locations: '/locations',
    Tools: '/tools',
  }[destination];
  const navigation = await openNavigationMenu(page, 'My Kitchen');
  await navigation.locator(`a[href="${destinationPath}"]`).click();
  await expect(
    page.getByRole('heading', {
      name: destination === 'Tools' ? 'Cooking tools' : destination,
      exact: true,
      level: 1,
    })
  ).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Let's eat!" })).toBeVisible();
});

test('opens the footer app switcher with the current app list and closes with Escape', async ({
  page,
}) => {
  await page.route('https://jnyeholt.io/apps.json', (route) =>
    route.fulfill({
      json: [
        {
          id: 'example',
          name: 'Example app',
          url: 'https://example.jnyeholt.io/',
        },
      ],
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  );
  const switcher = page
    .getByRole('contentinfo')
    .getByRole('button', { name: 'Apps' });
  await switcher.focus();
  await switcher.press('Enter');
  await expect(switcher).toHaveAttribute('aria-expanded', 'true');
  const list = page.getByRole('navigation', { name: 'Apps' });
  await expect(list.getByRole('link', { name: 'Example app' })).toHaveAttribute(
    'href',
    'https://example.jnyeholt.io/'
  );
  await switcher.press('Escape');
  await expect(switcher).toHaveAttribute('aria-expanded', 'false');
  await expect(switcher).toBeFocused();
});

test('uses global search from the desktop top bar and preserves browser history', async ({
  page,
}) => {
  const globalSearch = page.getByRole('search', { name: 'Global search' });
  await expect(globalSearch).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Search inventory' })
  ).toBeHidden();
  const settings = page.getByRole('link', { name: 'Settings' });
  await expect(settings.locator('.lucide-settings')).toBeVisible();
  await expect(settings).toHaveText('');
  const [initialSearchBox, settingsBox] = await Promise.all([
    globalSearch.boundingBox(),
    settings.boundingBox(),
  ]);
  expect(settingsBox?.x).toBeGreaterThanOrEqual(
    (initialSearchBox?.x ?? 0) + (initialSearchBox?.width ?? 0)
  );

  const input = globalSearch.getByRole('combobox', { name: 'Global search' });
  await input.fill('Butter');
  const suggestions = globalSearch.getByRole('listbox', {
    name: 'Search suggestions',
  });
  await expect(
    suggestions.getByRole('group', { name: 'Ingredients' })
  ).toBeVisible();
  await expect(
    suggestions.getByRole('group', { name: 'Recipes' })
  ).toBeVisible();
  const suggestion = suggestions.getByRole('option', {
    name: /Butter-Fried Eggs/,
  });
  await expect(suggestion).toBeVisible();
  expect((await suggestion.locator('mark').allTextContents()).join('')).toBe(
    'Butter'
  );
  const highlightUsesThemeColor = await suggestion
    .locator('mark')
    .first()
    .evaluate((highlight) => {
      const themeColor = document.createElement('span');
      themeColor.style.backgroundColor = 'var(--wm-color-accent-soft)';
      highlight.parentElement?.append(themeColor);
      const expectedColor = getComputedStyle(themeColor).backgroundColor;
      themeColor.remove();
      return getComputedStyle(highlight).backgroundColor === expectedColor;
    });
  expect(highlightUsesThemeColor).toBe(true);
  await expect(suggestion.locator('.lucide-chef-hat')).toBeVisible();
  const [searchBox, suggestionsBox] = await Promise.all([
    globalSearch.boundingBox(),
    suggestions.boundingBox(),
  ]);
  expect(suggestionsBox?.y).toBeGreaterThanOrEqual(
    (searchBox?.y ?? 0) + (searchBox?.height ?? 0)
  );
  await input.press('Enter');

  await expect(page).toHaveURL(/\/search\?q=Butter$/);
  const recipeResults = page.getByRole('region', { name: 'Recipe results' });
  const ingredientResults = page.getByRole('region', {
    name: 'Ingredient results',
  });
  await expect(
    recipeResults.getByRole('heading', { name: 'Recipes' })
  ).toBeVisible();
  await expect(
    ingredientResults.getByRole('heading', { name: 'Ingredients' })
  ).toBeVisible();
  await expect(
    recipeResults.getByRole('link', { name: /Butter-Fried Eggs/ })
  ).toBeVisible();
  await expect(
    recipeResults
      .getByRole('link', { name: /Butter-Fried Eggs/ })
      .locator('.lucide-chef-hat')
  ).toBeVisible();

  await recipeResults.getByRole('link', { name: /Butter-Fried Eggs/ }).click();
  const recipeHeading = page.getByRole('heading', {
    name: 'Butter-Fried Eggs',
    exact: true,
    level: 1,
  });
  await expect(recipeHeading).toBeVisible();
  await expect(page).toHaveURL(/\/recipes\/[^/?]+$/);
  const recipeUrl = page.url();

  await page.goBack();
  await expect(page).toHaveURL(/\/search\?q=Butter$/);
  await expect(input).toHaveValue('Butter');
  await expect(
    recipeResults.getByRole('link', { name: /Butter-Fried Eggs/ })
  ).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(recipeUrl);
  await expect(recipeHeading).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(recipeUrl);
  await expect(recipeHeading).toBeVisible();
});

test('moves through global search suggestions with the keyboard in the order shown', async ({
  page,
}) => {
  const input = page
    .getByRole('search', { name: 'Global search' })
    .getByRole('combobox', { name: 'Global search' });
  await input.focus();
  await page.keyboard.type('Butter');
  const suggestions = page.getByRole('listbox', {
    name: 'Search suggestions',
  });
  const options = suggestions.getByRole('option');
  await expect(options.nth(1)).toBeVisible();
  await expect(input).not.toHaveAttribute('aria-activedescendant');
  await expect(suggestions.locator('[aria-selected="true"]')).toHaveCount(0);

  // The suggestions are grouped by type; the arrow keys follow that order,
  // not the ranking within all matches.
  const ids = await options.evaluateAll((elements) =>
    elements.map((element) => element.id)
  );
  for (const id of [...ids, ids[0]]) {
    await input.press('ArrowDown');
    await expect(input).toHaveAttribute('aria-activedescendant', id);
    await expect(suggestions.locator('[aria-selected="true"]')).toHaveAttribute(
      'id',
      id
    );
  }
  await input.press('ArrowUp');
  const last = options.last();
  await expect(input).toHaveAttribute(
    'aria-activedescendant',
    (await last.getAttribute('id')) ?? ''
  );
  // The dropdown scrolls to the highlighted option and outlines it in the
  // accent color, so a keyboard user can see which one Enter opens.
  await expect(last).toBeInViewport();
  const outlinedInAccent = await last.evaluate((option) => {
    const accent = document.createElement('span');
    accent.style.color = 'var(--wm-color-accent)';
    option.append(accent);
    const expectedColor = getComputedStyle(accent).color;
    accent.remove();
    const style = getComputedStyle(option);
    return (
      style.outlineStyle === 'solid' &&
      parseFloat(style.outlineWidth) >= 2 &&
      style.outlineColor === expectedColor
    );
  });
  expect(outlinedInAccent).toBe(true);

  // Enter opens the highlighted suggestion rather than the search page.
  const title = (await last.locator('strong').textContent()) ?? '';
  const href = (await last.getAttribute('href')) ?? '';
  await input.press('Enter');
  await page.waitForURL((url) => url.pathname === href);
  await expect(
    page.getByRole('heading', { name: title, exact: true, level: 1 })
  ).toBeVisible();
  await expect(suggestions).toBeHidden();
});

test('links the Home summary cards to their full views', async ({ page }) => {
  await expect(page.getByText('Ready when you are')).toHaveCount(0);
  await expect(page.getByText(/Recipes appear ready only when/)).toHaveCount(0);
  const cookingOverview = page.getByRole('region', {
    name: 'Cooking overview',
  });
  const readyRecipes = cookingOverview.getByRole('link', {
    name: /\d+ ready to cook/,
  });
  await expect(readyRecipes).toHaveText(/^\d+ ready to cook$/);
  await expect(cookingOverview.getByRole('link')).toHaveCount(2);
  await expect(cookingOverview.getByRole('link').first()).toContainText(
    'leftovers stored'
  );
  const mealPlan = page.getByRole('region', { name: 'Meal plan' });
  await expect(mealPlan.getByRole('link')).toHaveCount(2);
  await expect(mealPlan.getByRole('link').first()).toContainText(
    'meals planned this week'
  );
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Meal plan',
    'My kitchen',
  ]);
  await expect(
    cookingOverview.getByRole('link', { name: /\d+ ready to cook/ })
  ).toHaveAttribute('href', '/recipes');
  await expect(
    cookingOverview.getByRole('link', { name: /\d+ leftovers stored/ })
  ).toHaveAttribute('href', '/leftovers');
  await expect(
    mealPlan.getByRole('link', { name: /\d+ shopping list items/ })
  ).toHaveAttribute('href', '/meal-plan/shopping-list');
  await expect(
    mealPlan.getByRole('link', { name: /\d+ meals planned this week/ })
  ).toHaveAttribute('href', '/meal-plan');
  const kitchen = page.getByRole('region', { name: 'My kitchen' });
  await expect(
    kitchen.getByRole('heading', { name: 'My kitchen' }).locator('svg')
  ).toHaveClass(/lucide-house/);
  await expect(
    kitchen.getByRole('link', { name: /\d+ ingredients out of stock/ })
  ).toHaveAttribute('href', '/ingredients');
  await expect(
    kitchen.getByRole('link', { name: /\d+ ingredients running low/ })
  ).toHaveAttribute('href', '/ingredients');

  await readyRecipes.click();
  await expect(
    page.getByRole('heading', { name: 'Recipes', exact: true, level: 1 })
  ).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: /\d+ shopping list items/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Shopping list', exact: true, level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumb' })
  ).toContainText('Meal planShopping list');
  await expect(page.getByRole('tablist')).toHaveCount(0);
});

test('adds out-of-stock ingredient suggestions to the shopping list', async ({
  page,
}) => {
  await page.goto('/meal-plan/shopping-list');

  const suggestions = page.getByRole('region', {
    name: 'Out-of-stock suggestions',
  });
  const addEggs = suggestions.getByRole('button', {
    name: 'Add Eggs to shopping list',
  });
  await expect(addEggs).toBeVisible();
  await addEggs.click();

  await expect(addEggs).toHaveCount(0);
  const shoppingList = page.getByRole('region', { name: 'Shopping list' });
  await expect(shoppingList).toContainText('Added ingredient');
  await expect(
    shoppingList.getByRole('link', { name: 'Eggs', exact: true })
  ).toBeVisible();
  const quantityButton = shoppingList.getByRole('button', {
    name: 'Set purchase quantity for Eggs',
  });
  await expect(quantityButton).toContainText('Quantity needed');
  await quantityButton.click();
  const quantityDialog = page.getByRole('dialog', {
    name: 'How much Eggs?',
  });
  await quantityDialog
    .getByRole('spinbutton', { name: 'Quantity', exact: true })
    .fill('2');
  await quantityDialog.getByRole('radio', { name: 'Imperial' }).click();
  await expect(
    quantityDialog.getByRole('combobox', { name: 'Unit' })
  ).toHaveValue('oz');
  await quantityDialog
    .getByRole('combobox', { name: 'Unit' })
    .selectOption('lb');
  await quantityDialog.getByRole('button', { name: 'Save quantity' }).click();
  await expect(quantityDialog).toBeHidden();
  await expect(quantityButton).toContainText('2 lb');

  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Shopping list' })
      .getByRole('button', { name: 'Set purchase quantity for Eggs' })
  ).toContainText('2 lb');
});

test('moves the shopping list on to the next seven days at midnight', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2027, 0, 7, 23, 58) });
  await page.goto('/meal-plan/shopping-list');
  const suggestions = page.getByRole('region', {
    name: 'Out-of-stock suggestions',
  });
  const addEggs = suggestions.getByRole('button', {
    name: 'Add Eggs to shopping list',
  });
  await addEggs.click();
  const eggs = page
    .getByRole('region', { name: 'Shopping list' })
    .getByRole('link', { name: 'Eggs', exact: true });
  await expect(eggs).toBeVisible();

  // The eggs are planned for January 7, which the list stops covering at
  // midnight, as it would after a reload.
  await page.clock.runFor('03:00');

  await expect(eggs).toHaveCount(0);
  await expect(addEggs).toBeVisible();
});

test('uses Recipes as a dashboard for recipe and cookbook pages', async ({
  page,
}) => {
  await page.getByRole('link', { name: /Recipes/ }).click();

  await expect(
    page.getByRole('heading', { name: 'Recipes', exact: true, level: 1 })
  ).toBeVisible();
  const overview = page.getByRole('region', { name: 'Recipes overview' });
  await expect(
    overview.getByRole('link', { name: /My Recipes/ })
  ).toHaveAttribute('href', '/recipes/my-recipes');
  const myRecipesCard = overview.getByRole('link', { name: /My Recipes/ });
  await expect(myRecipesCard).toContainText('18 total recipes');
  await expect(myRecipesCard).toContainText(/\d+ready to cook/);
  await expect(myRecipesCard).toContainText(/\d+almost ready/);
  await expect(myRecipesCard).toContainText('0favorites');
  await expect(
    myRecipesCard.getByRole('img', {
      name: /Almost ready means at least 70%/,
    })
  ).toHaveAttribute(
    'title',
    'At least 70% of required ingredients are in stock.'
  );
  await expect(
    overview.getByRole('link', { name: /Cookbooks/ })
  ).toHaveAttribute('href', '/recipes/cookbooks');

  await overview.getByRole('link', { name: /My Recipes/ }).click();
  await expect(
    page.getByRole('heading', { name: 'My Recipes', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('tablist', { name: 'Recipe sections' }).getByRole('tab')
  ).toHaveCount(3);

  await page.goto('/recipes/cookbooks');
  await expect(
    page.getByRole('heading', { name: 'Cookbooks', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('tablist', { name: 'Recipe sections' }).getByRole('tab')
  ).toHaveCount(2);
});

test('shows live leftover and ready recipe counts in navigation', async ({
  page,
}) => {
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  });
  await openNavigationMenu(page, 'My Kitchen');
  const leftoversLink = navigation.getByRole('link', { name: /Leftovers/ });
  const recipesLink = navigation.getByRole('link', { name: /Recipes/ });

  expect(
    await navigation
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  ).toEqual([
    '/',
    '/discovery',
    '/recipes',
    '/meal-plan',
    '/kitchen',
    '/leftovers',
    '/ingredients',
    '/tools',
    '/cooking-tools',
    '/locations',
  ]);
  await expect(leftoversLink.getByLabel('3 leftovers')).toHaveText('3');

  await navigateToMyRecipes(page);
  const readyTab = page.getByRole('tab', { name: /Ready to cook/ });
  const readyCount = (await readyTab.textContent())?.match(/\d+/)?.[0];
  expect(readyCount).toBeTruthy();
  await expect(
    recipesLink.getByLabel(`${readyCount} ready recipes`)
  ).toHaveText(readyCount ?? '');

  await openNavigationMenu(page, 'My Kitchen');
  await leftoversLink.click();
  await page.getByRole('button', { name: 'Add leftovers' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add leftovers' });
  await dialog.getByLabel('Dish name').fill('Badge test leftovers');
  await dialog.getByRole('button', { name: 'Add leftovers' }).click();

  await openNavigationMenu(page, 'My Kitchen');
  await expect(
    navigation
      .getByRole('link', { name: /Leftovers/ })
      .getByLabel('4 leftovers')
  ).toHaveText('4');
});

test('uses My Kitchen as the inventory dashboard', async ({ page }) => {
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  });
  await navigation.getByRole('link', { name: 'My Kitchen' }).click();

  await expect(
    page.getByRole('heading', { name: 'My Kitchen', level: 1 })
  ).toBeVisible();
  const summary = page.getByRole('region', { name: 'Kitchen summary' });
  await expect(summary.getByRole('link')).toHaveCount(4);
  await expect(summary.getByRole('link').first()).toHaveText(
    /^\d+ leftovers stored$/
  );
  await expect(
    summary.getByRole('link', { name: /\d+ leftovers stored/ })
  ).toHaveAttribute('href', '/leftovers');
  await expect(
    summary.getByRole('link', { name: /\d+ ingredients available/ })
  ).toHaveAttribute('href', '/ingredients');
  await expect(
    summary.getByRole('link', { name: /\d+ tools owned/ })
  ).toHaveAttribute('href', '/tools');
  await expect(
    summary.getByRole('link', { name: /\d+ storage locations/ })
  ).toHaveAttribute('href', '/locations');
  await expect(page.getByRole('heading', { name: 'Use soon' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Needs attention' })
  ).toBeVisible();
});

test('uses the shared compact app navigation at desktop and mobile widths', async ({
  page,
}) => {
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  });
  const header = page.getByRole('banner');
  const footer = page.getByRole('contentinfo');
  await expect(navigation).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Inventory home' })
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: /Use (dark|light) theme/i })
  ).toHaveCount(0);
  await expect(
    footer.getByRole('button', { name: /Use (dark|light) theme/i })
  ).toHaveCount(1);
  const flavorGroup = footer.getByRole('group', { name: 'Theme flavor' });
  await expect(flavorGroup.getByRole('button')).toHaveCount(5);
  await expect(
    flavorGroup.getByRole('button', { name: 'Neutral' })
  ).toHaveAttribute('aria-pressed', 'true');
  await flavorGroup.getByRole('button', { name: 'Herb' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await expect(
    flavorGroup.getByRole('button', { name: 'Herb' })
  ).toHaveAttribute('aria-pressed', 'true');
  await footer.getByRole('button', { name: /Use (dark|light) theme/i }).click();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await expect(navigation.getByRole('link', { name: 'Home' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  const navigationUnderlinePositions = await navigation
    .locator('a')
    .evaluateAll((links) =>
      links.map((link) => link.getBoundingClientRect().bottom)
    );
  expect(
    Math.max(...navigationUnderlinePositions) -
      Math.min(...navigationUnderlinePositions)
  ).toBeLessThanOrEqual(1);
  const recipesMenuToggle = navigation.getByRole('button', {
    name: 'Toggle Recipes menu',
  });
  await expect(
    navigation.getByRole('group', { name: 'Recipes pages' })
  ).toHaveCount(0);
  const recipesParentLink = navigation.getByRole('link', { name: 'Recipes' });
  await recipesParentLink.hover();
  await expect(recipesMenuToggle).toHaveAttribute('aria-expanded', 'true');
  const desktopRecipesPages = navigation.getByRole('group', {
    name: 'Recipes pages',
  });
  await expect(desktopRecipesPages.getByRole('link')).toHaveCount(3);
  const parentLabelBox = await recipesParentLink
    .locator('span')
    .first()
    .boundingBox();
  const myRecipesLabelBox = await desktopRecipesPages
    .getByRole('link', { name: 'My Recipes' })
    .locator('span')
    .first()
    .boundingBox();
  const cookbooksLabelBox = await desktopRecipesPages
    .getByRole('link', { name: 'Cookbooks' })
    .locator('span')
    .first()
    .boundingBox();
  expect(parentLabelBox).not.toBeNull();
  expect(myRecipesLabelBox).not.toBeNull();
  expect(cookbooksLabelBox).not.toBeNull();
  expect(
    Math.abs((myRecipesLabelBox?.x ?? 0) - (parentLabelBox?.x ?? 0))
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs((cookbooksLabelBox?.x ?? 0) - (myRecipesLabelBox?.x ?? 0))
  ).toBeLessThanOrEqual(1);
  await expect(
    desktopRecipesPages.getByRole('link', { name: 'Cookbooks' })
  ).toHaveAttribute('href', '/recipes/cookbooks');
  await expect(
    desktopRecipesPages.getByRole('link', {
      name: 'Cooking wiki',
      exact: true,
    })
  ).toHaveAttribute('href', '/cooking-actions');
  const mealPlanMenuToggle = navigation.getByRole('button', {
    name: 'Toggle Meal plan menu',
  });
  await navigation.getByRole('link', { name: 'Meal plan' }).hover();
  await expect(recipesMenuToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(mealPlanMenuToggle).toHaveAttribute('aria-expanded', 'true');
  const desktopShoppingListLink = navigation.getByRole('link', {
    name: 'Shopping list',
  });
  await expect(desktopShoppingListLink).toBeVisible();
  await expect(desktopShoppingListLink).toHaveAttribute(
    'href',
    '/meal-plan/shopping-list'
  );
  await navigation.getByRole('link', { name: 'My Kitchen' }).hover();
  await expect(mealPlanMenuToggle).toHaveAttribute('aria-expanded', 'false');
  const desktopKitchenPages = navigation.getByRole('group', {
    name: 'My Kitchen pages',
  });
  await expect(desktopKitchenPages.getByRole('link')).toHaveCount(5);
  await expect(
    desktopKitchenPages.getByRole('link', { name: 'Locations' })
  ).toHaveAttribute('href', '/locations');
  await expect(
    desktopKitchenPages.getByRole('link', {
      name: 'Cooking tools wiki',
      exact: true,
    })
  ).toHaveAttribute('href', '/cooking-tools');
  const desktopViewport = page.viewportSize();
  const desktopFooterBox = await footer.boundingBox();
  expect(desktopViewport).not.toBeNull();
  expect(desktopFooterBox).not.toBeNull();
  expect(
    Math.abs(
      (desktopFooterBox?.y ?? 0) +
        (desktopFooterBox?.height ?? 0) -
        (desktopViewport?.height ?? 0)
    )
  ).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 375, height: 667 });
  // Mobile no longer pins the footer: it flows after the content so it cannot
  // cover the last rows of the page (see .github/plans mobile UX review).
  const mobileFooterPosition = await footer.evaluate(
    (element) => getComputedStyle(element).position
  );
  expect(mobileFooterPosition).toBe('static');
  const mobileFooterBox = await footer.boundingBox();
  expect(mobileFooterBox).not.toBeNull();
  const mobileMainBox = await page.getByRole('main').boundingBox();
  expect(mobileMainBox).not.toBeNull();
  expect(mobileFooterBox?.y ?? 0).toBeGreaterThanOrEqual(
    (mobileMainBox?.y ?? 0) + (mobileMainBox?.height ?? 0) - 1
  );
  // Below 760px the inline bar collapses into the hamburger menu.
  const menuToggle = page.getByRole('button', { name: 'Open menu' });
  const menu = page.getByRole('navigation', { name: 'Menu' });
  await expect(navigation).toBeHidden();
  await menuToggle.click();
  const mobileRecipesLink = menu.locator('a[href="/recipes"]');
  const mobileMyRecipesLink = menu.getByRole('link', {
    name: 'My Recipes',
  });
  await expect(mobileMyRecipesLink).toBeVisible();
  expect((await mobileMyRecipesLink.boundingBox())?.x ?? 0).toBeGreaterThan(
    (await mobileRecipesLink.boundingBox())?.x ?? 0
  );
  const mobileMealPlanLink = menu.getByRole('link', {
    name: 'Meal plan',
    exact: true,
  });
  const mobileShoppingListLink = menu.getByRole('link', {
    name: 'Shopping list',
  });
  await expect(mobileMealPlanLink).toBeVisible();
  await expect(mobileShoppingListLink).toBeVisible();
  expect((await mobileShoppingListLink.boundingBox())?.x ?? 0).toBeGreaterThan(
    (await mobileMealPlanLink.boundingBox())?.x ?? 0
  );
  const mobileKitchenLink = menu.getByRole('link', {
    name: 'My Kitchen',
    exact: true,
  });
  const mobileIngredientsLink = menu.getByRole('link', {
    name: 'Ingredients',
  });
  await expect(mobileKitchenLink).toBeVisible();
  await expect(mobileIngredientsLink).toBeVisible();
  expect((await mobileIngredientsLink.boundingBox())?.x ?? 0).toBeGreaterThan(
    (await mobileKitchenLink.boundingBox())?.x ?? 0
  );
  await expect(mobileIngredientsLink).toHaveCSS('display', 'flex');
  await expect(mobileIngredientsLink).toHaveCSS('align-items', 'center');
  await expect(mobileIngredientsLink).toHaveCSS('text-decoration-line', 'none');
  await mobileIngredientsLink.click();
  await menuToggle.click();
  await expect(
    menu.getByRole('link', { name: 'My Kitchen', exact: true })
  ).toHaveCSS('border-bottom-width', '0px');
  await expect(menu.getByRole('link', { name: 'Settings' })).toBeVisible();
  await menu.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Reset inventory' })
  ).toHaveClass(/btn-secondary-neutral/);

  await menuToggle.click();
  await menu.getByRole('link', { name: 'My Recipes' }).click();
  const recipesTitle = page.getByRole('heading', {
    level: 1,
    name: 'My Recipes',
  });
  const newRecipe = page.getByRole('link', { name: 'New recipe' });
  const recipeSearch = page.getByLabel('Search recipes');
  const recipeFilters = page.getByRole('button', {
    name: 'Filters',
    exact: true,
  });
  const [recipesTitleBox, newRecipeBox, recipeSearchBox, recipeFiltersBox] =
    await Promise.all([
      recipesTitle.boundingBox(),
      newRecipe.boundingBox(),
      recipeSearch.boundingBox(),
      recipeFilters.boundingBox(),
    ]);
  expect(recipesTitleBox).not.toBeNull();
  expect(newRecipeBox).not.toBeNull();
  expect(recipeSearchBox).not.toBeNull();
  expect(recipeFiltersBox).not.toBeNull();
  expect(
    Math.abs(
      (recipesTitleBox?.y ?? 0) +
        (recipesTitleBox?.height ?? 0) / 2 -
        ((newRecipeBox?.y ?? 0) + (newRecipeBox?.height ?? 0) / 2)
    )
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs((recipeSearchBox?.y ?? 0) - (recipeFiltersBox?.y ?? 0))
  ).toBeLessThan(8);
  expect(recipeFiltersBox?.x ?? 0).toBeGreaterThan(recipeSearchBox?.x ?? 0);
  await recipeFilters.click();
  await expect(
    page.getByRole('complementary', { name: 'Recipe filters' })
  ).toHaveCSS('position', 'fixed');
  await expect(page.getByText('Your cookbook', { exact: true })).toHaveCount(0);
  await expect(newRecipe).toHaveClass(/btn-primary-neutral/);
});

/** The requests a fake Inventory API received during a scenario. */
interface FakeInventoryApiCalls {
  /** The ID of the import in each confirmation. */
  confirmedImportIds: string[];
  /** The number of mutations in each import confirmation. */
  confirmed: number[];
  /** The entity type of each mutation, for each import confirmation. */
  confirmedEntityTypes: string[][];
  /** The number of mutations in each push, including failed ones. */
  pushed: number[];
}

/**
 * Routes {@link fakeInventoryApiUrl} to a fake Inventory API for an account
 * that starts empty. Like the real API, it gives every import its own ID,
 * counts the records it has accepted as the account's cloud records, and
 * accepts a repeated confirmation only if it carries mutations that were
 * already confirmed. The first `failedPushes` pushes fail as unavailable; the
 * rest are acknowledged.
 */
async function routeFakeInventoryApi(
  page: Page,
  { failedPushes = 0 } = {}
): Promise<FakeInventoryApiCalls> {
  const calls: FakeInventoryApiCalls = {
    confirmedImportIds: [],
    confirmed: [],
    confirmedEntityTypes: [],
    pushed: [],
  };
  const accepted = new Set<string>();
  const accountRecords = new Map<string, string>();
  const completedImportIds = new Set<string>();
  let importCount = 0;
  let remainingFailures = failedPushes;
  let serverVersion = 0;
  await page.route(`${fakeInventoryApiUrl}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-headers': 'authorization,content-type',
          'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
          'access-control-allow-origin': '*',
        },
      });
      return;
    }

    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'content-type': 'application/json',
    };
    const fulfillError = (status: number, code: string) =>
      route.fulfill({
        status,
        headers,
        body: JSON.stringify({ code, message: code }),
      });
    const acknowledge = (
      mutations: Array<{
        mutationId: string;
        entityType: string;
        entityId: string;
      }>
    ) => ({
      acknowledgements: mutations.map((mutation) => {
        serverVersion += 1;
        accountRecords.set(
          `${mutation.entityType}:${mutation.entityId}`,
          mutation.entityType
        );
        return {
          mutationId: mutation.mutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          serverVersion: serverVersion.toString(),
        };
      }),
      cursor: `v1:${serverVersion.toString()}`,
    });

    if (url.pathname === '/v1/devices/register') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          deviceId: 'device-e2e',
          accountId: 'account-e2e',
          cursor: null,
          schemaVersion: 1,
        }),
      });
      return;
    }
    if (url.pathname === '/v1/imports') {
      const body = request.postDataJSON() as {
        localCounts: Record<string, number>;
      };
      importCount += 1;
      const cloudCounts: Record<string, number> = {
        ingredient: 0,
        tool: 0,
        recipe: 0,
        recipeBook: 0,
        leftover: 0,
        location: 0,
        mealPlanEntry: 0,
        mealPlanCandidate: 0,
      };
      for (const entityType of accountRecords.values()) {
        cloudCounts[entityType] += 1;
      }
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          importId: `import-e2e-${importCount.toString()}`,
          status: 'pending-confirmation',
          localCounts: body.localCounts,
          cloudCounts,
        }),
      });
      return;
    }
    const importId = /^\/v1\/imports\/([^/]+)\/confirm$/.exec(
      url.pathname
    )?.[1];
    if (importId) {
      const { mutations } = request.postDataJSON() as {
        mutations: Parameters<typeof acknowledge>[0];
      };
      calls.confirmedImportIds.push(importId);
      calls.confirmed.push(mutations.length);
      calls.confirmedEntityTypes.push(
        mutations.map(({ entityType }) => entityType)
      );
      if (
        completedImportIds.has(importId) &&
        mutations.some(({ mutationId }) => !accepted.has(mutationId))
      ) {
        await fulfillError(400, 'validation_failed');
        return;
      }
      completedImportIds.add(importId);
      mutations.forEach(({ mutationId }) => accepted.add(mutationId));
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          importId,
          status: 'complete',
          push: acknowledge(mutations),
        }),
      });
      return;
    }
    if (url.pathname === '/v1/sync/push') {
      const { mutations } = request.postDataJSON() as {
        mutations: Parameters<typeof acknowledge>[0];
      };
      calls.pushed.push(mutations.length);
      if (remainingFailures > 0) {
        remainingFailures -= 1;
        await fulfillError(503, 'service_unavailable');
        return;
      }
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify(acknowledge(mutations)),
      });
      return;
    }
    if (url.pathname === '/v1/sync/pull') {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({
          records: [],
          nextCursor: `v1:${serverVersion.toString()}`,
          hasMore: false,
        }),
      });
      return;
    }

    await route.fulfill({ status: 404, headers, body: '{}' });
  });
  return calls;
}

/**
 * Types the fake API's URL into Settings, which {@link routeFakeInventoryApi}
 * answers. Each time Settings opens, the field shows the app's own Inventory
 * API URL, which in a deployed app isn't the fake API's.
 */
async function chooseFakeApi(page: Page) {
  await page.getByLabel('API base URL').fill(fakeInventoryApiUrl);
}
/**
 * Opens Settings and previews importing the guest inventory, through the fake
 * API that {@link routeFakeInventoryApi} answers. Skipped where Settings has
 * no Cloud sync; see {@link skipWithoutCloudSync}.
 */
async function previewGuestImport(page: Page) {
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Settings', level: 1 })
  ).toBeVisible();
  await skipWithoutCloudSync(page);
  await chooseFakeApi(page);
  await page.getByLabel('Access token').fill('dev:e2e-user');
  await page.getByRole('button', { name: 'Preview guest import' }).click();

  await expect(page.getByText(/Local records ready to import:/)).toBeVisible();
  await expect(
    page.getByText('Cloud records already present: none.')
  ).toBeVisible();
}

test('shows Cloud sync with the configured Inventory API on Settings', async ({
  page,
}) => {
  test.skip(
    !servesTestBuilds,
    "BASE_URL's app has its own Inventory API URL, or none."
  );
  await page.getByRole('link', { name: 'Settings', exact: true }).click();

  const cloudSync = page.getByRole('region', { name: 'Cloud sync' });
  await expect(cloudSync).toContainText(
    `Connect this browser to the configured Inventory API at ${fakeInventoryApiUrl}.`
  );
  await expect(cloudSync.getByLabel('API base URL')).toHaveValue(
    fakeInventoryApiUrl
  );
  await expect(cloudSync.getByLabel('Access token')).toBeEditable();
});

test('leaves Cloud sync out of Settings in a build without an Inventory API', async ({
  page,
}) => {
  test.skip(!localOnlyBaseUrl, 'BASE_URL leaves out the local-only build.');
  await page.goto(`${localOnlyBaseUrl ?? ''}settings`);
  await expect(
    page.getByRole('heading', { name: 'Settings', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Install Inventory', level: 2 })
  ).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Cloud sync' })).toHaveCount(
    0
  );
  await expect(page.getByLabel('API base URL')).toHaveCount(0);
  await expect(page.getByLabel('Access token')).toHaveCount(0);
});

test('previews and confirms guest inventory import from settings', async ({
  page,
}) => {
  const api = await routeFakeInventoryApi(page);
  await previewGuestImport(page);

  await page.getByRole('button', { name: 'Confirm import' }).click();

  await expect(page.getByText(/Import complete/)).toBeVisible();
  expect(api.confirmed).toHaveLength(1);
  expect(api.confirmed[0]).toBeGreaterThan(0);
});

test('keeps the sync access token out of local storage', async ({ page }) => {
  const savedValues = () =>
    page.evaluate(() =>
      Object.keys(localStorage).map((key) => localStorage.getItem(key))
    );
  await page.evaluate(() =>
    localStorage.setItem('inventory-api-access-token', 'dev:older-version')
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: "Let's eat!" })).toBeVisible();
  expect(await savedValues()).not.toContain('dev:older-version');

  await routeFakeInventoryApi(page);
  await previewGuestImport(page);
  expect(await savedValues()).not.toContain('dev:e2e-user');

  const accessToken = page.getByLabel('Access token');
  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(accessToken).toHaveValue('dev:e2e-user');

  await page.reload();
  await expect(accessToken).toHaveValue('');
  await expect(accessToken).toHaveAccessibleDescription(
    "This browser doesn't save the token. Enter it again after the page reloads."
  );
});

test('finishes a large guest import when confirming again after a failure', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Locations');
  for (let index = 1; index <= 30; index += 1) {
    await page.getByRole('button', { name: 'Add location' }).click();
    const addDialog = page.getByRole('dialog', { name: 'Add location' });
    await addDialog
      .getByLabel('Location name')
      .fill(`Spare shelf ${index.toString()}`);
    await addDialog.getByRole('button', { name: 'Save location' }).click();
    await expect(addDialog).toBeHidden();
  }
  const api = await routeFakeInventoryApi(page, { failedPushes: 1 });
  await previewGuestImport(page);

  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(
    page.getByText(
      'The Inventory API is unavailable right now. Try again later.'
    )
  ).toBeVisible();

  await page.getByRole('button', { name: 'Confirm import' }).click();

  await expect(page.getByText(/Import complete/)).toBeVisible();
  expect(api.confirmed).toEqual([100]);
  expect(api.pushed).toHaveLength(2);
  expect(api.pushed[1]).toBe(api.pushed[0]);
});

test('imports only the guest records added since an earlier import', async ({
  page,
}) => {
  const api = await routeFakeInventoryApi(page);
  await previewGuestImport(page);
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.getByText(/Import complete/)).toBeVisible();
  const settings = page.getByRole('link', { name: 'Settings', exact: true });
  const previewImport = page.getByRole('button', {
    name: 'Preview guest import',
  });

  await page.reload();
  await chooseFakeApi(page);
  await page.getByLabel('Access token').fill('dev:e2e-user');
  await previewImport.click();

  await expect(
    page.getByText(
      'Your account already has every local record, so there is nothing to import.'
    )
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Confirm import' })
  ).toHaveCount(0);

  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('button', { name: 'Add location' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add location' });
  await addDialog.getByLabel('Location name').fill('Spare shelf');
  await addDialog.getByRole('button', { name: 'Save location' }).click();
  await expect(addDialog).toBeHidden();
  await settings.click();
  await chooseFakeApi(page);
  await previewImport.click();

  await expect(
    page.getByText('Local records ready to import: 1 location.')
  ).toBeVisible();
  await expect(
    page.getByText(
      /^Local records already in your account, which the import leaves unchanged: .*\d+ locations/
    )
  ).toBeVisible();
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.getByText(/Import complete/)).toBeVisible();
  expect(api.confirmedImportIds).toEqual(['import-e2e-1', 'import-e2e-2']);
  expect(api.confirmedEntityTypes[1]).toEqual(['location']);
});

test('shows a name conflict instead of merging two different records', async ({
  page,
}) => {
  const api = await routeFakeInventoryApi(page);
  await previewGuestImport(page);
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.getByText(/Import complete/)).toBeVisible();

  // The account partition stays active until the page reloads, so this
  // renames the account's copy of the guest location.
  await navigateToKitchenPage(page, 'Locations');
  await page
    .getByRole('article')
    .filter({ hasText: 'Drawer' })
    .getByRole('button', { name: 'Edit Drawer' })
    .click();
  const editDialog = page.getByRole('dialog', { name: 'Edit location' });
  await editDialog.getByLabel('Location name').fill('Utensil drawer');
  await editDialog.getByRole('button', { name: 'Save location' }).click();
  await expect(editDialog).toBeHidden();

  await page.reload();
  await page.getByRole('button', { name: 'Add location' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add location' });
  await addDialog.getByLabel('Location name').fill('Utensil drawer');
  await addDialog.getByRole('button', { name: 'Save location' }).click();
  await expect(addDialog).toBeHidden();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await chooseFakeApi(page);
  await page.getByLabel('Access token').fill('dev:e2e-user');
  await page.getByRole('button', { name: 'Preview guest import' }).click();

  await expect(
    page.getByText(
      "Your account has a different record named Utensil drawer, so the import can't tell them apart. Rename the local one or the one in your account, then preview the import again."
    )
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Confirm import' })
  ).toHaveCount(0);
  expect(api.confirmedImportIds).toEqual(['import-e2e-1']);
});

test('adds a recipe the account has to a new local cookbook that lists it', async ({
  page,
}) => {
  const api = await routeFakeInventoryApi(page);
  await previewGuestImport(page);
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.getByText(/Import complete/)).toBeVisible();

  // Back in the guest inventory, the imported Kung Pao Chicken goes into a
  // new cookbook and one of its chapters.
  await page.reload();
  await navigateToCookbooks(page);
  await page
    .getByRole('button', { name: 'Create cookbook', exact: true })
    .click();
  const create = page.getByRole('dialog', { name: 'Create cookbook' });
  await create.getByLabel('Title').fill('Weeknight Wins');
  await create
    .getByLabel('Description')
    .fill('Favorite recipes for busy weeknights.');
  await create
    .getByLabel('Cover image URL')
    .fill('https://example.com/weeknight-wins.png');
  await create.getByLabel('Category').fill('Dinner');
  await create.getByRole('button', { name: 'Create recipe book' }).click();
  await expect(create).toBeHidden();
  await page.goto('/recipes/recipe-starter-kung-pao-chicken');
  await page.getByRole('link', { name: 'Edit recipe' }).click();
  await page
    .getByRole('group', { name: 'Recipe books' })
    .getByLabel('Weeknight Wins')
    .check();
  await page.getByRole('button', { name: 'Update recipe' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'My Recipes' })
  ).toBeVisible();
  await navigateToCookbooks(page);
  await page.getByRole('link', { name: 'Weeknight Wins' }).first().click();
  await page.getByRole('button', { name: 'Edit cookbook' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit cookbook' });
  await edit.getByRole('button', { name: 'Add chapter' }).click();
  await edit.getByLabel('Chapter title').fill('Fast favorites');
  await edit.getByLabel('Kung Pao Chicken').check();
  await edit.getByRole('button', { name: 'Save cookbook' }).click();
  await expect(edit).toBeHidden();

  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await chooseFakeApi(page);
  await page.getByLabel('Access token').fill('dev:e2e-user');
  await page.getByRole('button', { name: 'Preview guest import' }).click();

  await expect(
    page.getByText('Local records ready to import: 1 recipe book.')
  ).toBeVisible();
  await expect(
    page.getByText(
      'Local records already in your account that the import adds to the recipe books it copies: 1 recipe.'
    )
  ).toBeVisible();
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.getByText(/Import complete/)).toBeVisible();
  expect(api.confirmedEntityTypes[1]).toEqual([
    'recipeBook',
    'recipe',
    'recipeBook',
  ]);

  // The account partition stays active until the page reloads.
  await navigateToCookbooks(page);
  await page.getByRole('link', { name: 'Weeknight Wins' }).first().click();
  await expect(
    page.getByRole('heading', { name: 'Fast favorites' })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Kung Pao Chicken' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Edit cookbook' }).click();
  await edit.getByRole('button', { name: 'Save cookbook' }).click();
  await expect(edit).toBeHidden();
});

test('includes baseline recipes by default', async ({ page }) => {
  await navigateToMyRecipes(page);

  await expect(
    page.getByRole('heading', { name: 'Garlic Butter Rice' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Butter-Fried Eggs' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Easy Butter Cookies' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Pantry Pancakes' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Fluffy Milk Pancakes' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Golden Onion Rice' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Roasted Garlic' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Chinese Vegetable Fried Rice' })
  ).toBeVisible();
  const recipeCards = page
    .getByRole('tabpanel', { name: /All recipes/ })
    .locator('article');
  await expect(recipeCards).toHaveCount(18);
  await expect(
    recipeCards.getByLabel(/required ingredients available/)
  ).toHaveCount(18);
  await expect(recipeCards.getByLabel(/required tools owned/)).toHaveCount(18);
  await expect(
    page.getByRole('heading', { name: 'Kung Pao Chicken' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Mexican Black Bean Tacos' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Mexican Chicken Fajitas' })
  ).toBeVisible();
  const tabs = page.getByRole('tablist', { name: 'Recipe sections' });

  await expect(tabs.getByRole('tab', { name: 'Ready to cook' })).toContainText(
    /\d+/
  );
  await expect(tabs.getByRole('tab', { name: 'All recipes' })).toContainText(
    '18'
  );
  await expect(tabs.getByRole('tab', { name: 'Favorites' })).toContainText('0');
  await expect(tabs.getByRole('tab', { name: 'All recipes' })).toHaveAttribute(
    'aria-selected',
    'true'
  );

  await navigateToCookbooks(page);
  const cookbookTabs = page.getByRole('tablist', { name: 'Recipe sections' });
  await expect(
    cookbookTabs.getByRole('tab', { name: 'Cookbooks' })
  ).toContainText('2');
  await expect(
    cookbookTabs.getByRole('tab', { name: 'Cookbook library' })
  ).toContainText('2');
  await expect(
    page.getByRole('img', { name: 'Chinese Favorites cover preview' })
  ).toBeVisible();
  const chineseBook = page
    .getByRole('article')
    .filter({ hasText: 'Chinese Favorites' });
  await expect(chineseBook).toContainText('Chinese');
  await expect(chineseBook).toContainText('Inventory Test Kitchen');
  await expect(chineseBook).toContainText('2025');
  await expect(
    page.getByRole('img', { name: 'Mexican Favorites cover preview' })
  ).toBeVisible();
});

// WCAG 2.4.6: each recipe's Edit and Delete name the recipe, and their visible
// text stays at the start of that name (WCAG 2.5.3).
test('names the recipe in each My Recipes Edit link and Delete button', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  const panel = page.getByRole('tabpanel', { name: /All recipes/ });
  const recipeCards = panel.locator('article');
  await expect(recipeCards).toHaveCount(18);
  const titles = await recipeCards
    .getByRole('heading', { level: 3 })
    .allTextContents();
  expect(titles).toHaveLength(18);
  const visibleText = (control: Locator) =>
    control.evaluate((element) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let text = '';
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        let hidden = false;
        for (
          let parent = node.parentElement;
          parent && parent !== element.parentElement;
          parent = parent.parentElement
        ) {
          if (
            parent.getBoundingClientRect().width <= 1 &&
            getComputedStyle(parent).overflow === 'hidden'
          ) {
            hidden = true;
          }
        }
        text += hidden ? '' : (node.textContent ?? '');
      }
      return text.trim();
    });
  for (const [index, title] of titles.entries()) {
    const card = recipeCards.nth(index);
    const edit = card.getByRole('link', { name: `Edit ${title}`, exact: true });
    const remove = card.getByRole('button', {
      name: `Delete ${title}`,
      exact: true,
    });
    await expect(edit).toBeVisible();
    await expect(remove).toBeVisible();
    expect(await visibleText(edit)).toBe('Edit');
    expect(await visibleText(remove)).toBe('Delete');
  }
  await expect(
    panel.getByRole('link', { name: 'Edit', exact: true })
  ).toHaveCount(0);
  await expect(
    panel.getByRole('button', { name: 'Delete', exact: true })
  ).toHaveCount(0);

  page.once('dialog', (confirmation) => confirmation.accept());
  await panel
    .getByRole('button', { name: 'Delete Roasted Garlic', exact: true })
    .click();
  await expect(
    panel.getByRole('heading', { name: 'Roasted Garlic' })
  ).toHaveCount(0);
  await expect(recipeCards).toHaveCount(17);

  await panel
    .getByRole('link', { name: 'Edit Garlic Butter Rice', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Edit recipe', level: 1 })
  ).toBeVisible();
  await expect(page).toHaveTitle(
    '\u2068Edit \u2068Garlic Butter Rice\u2069\u2069 | \u2068Recipes\u2069 | Inventory'
  );
});

/** Makes every write to the browser database fail, as a full disk would. */
async function failDatabaseWrites(page: Page) {
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      this: IDBDatabase,
      ...args: Parameters<IDBDatabase['transaction']>
    ) {
      if (args[1] === 'readwrite') {
        throw new DOMException('The disk is full.', 'QuotaExceededError');
      }
      return Reflect.apply(transaction, this, args);
    };
  });
}

test('shows an error when a recipe or cookbook change cannot be saved', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  await failDatabaseWrites(page);

  page.once('dialog', (confirmation) => confirmation.accept());
  await page
    .getByRole('button', { name: 'Delete Roasted Garlic', exact: true })
    .click();
  await expect(page.getByRole('alert')).toHaveText('Unable to delete recipe.');
  await expect(
    page.getByRole('heading', { name: 'Roasted Garlic' })
  ).toBeVisible();

  await navigateToCookbooks(page);
  await expect(page.getByRole('alert')).toHaveCount(0);
  const tabs = page.getByRole('tablist', { name: 'Recipe sections' });
  await tabs.getByRole('tab', { name: 'Cookbook library' }).click();
  await page
    .getByRole('article')
    .filter({ hasText: 'Breakfast & Brunch' })
    .getByRole('button', { name: 'Add to collection' })
    .click();
  await expect(page.getByRole('alert')).toHaveText(
    'Unable to add the cookbook to your collection.'
  );

  await tabs.getByRole('tab', { name: 'Cookbooks' }).click();
  await page.getByRole('link', { name: 'Chinese Favorites' }).click();
  page.once('dialog', (confirmation) => confirmation.accept());
  await page.getByRole('button', { name: 'Remove from collection' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Unable to remove the cookbook from your collection.'
  );
  await expect(
    page.getByRole('heading', { level: 1, name: 'Chinese Favorites' })
  ).toBeVisible();

  await page
    .getByRole('link', { name: 'Chinese Vegetable Fried Rice' })
    .first()
    .click();
  await page.getByRole('button', { name: 'Favorite' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Unable to update favorites.'
  );
  await expect(page.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
});

test('says no recipes match when a time limit hides them all', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  await page.getByLabel('Maximum minutes').fill('1');

  await expect(
    page
      .getByRole('tabpanel', { name: /All recipes/ })
      .getByRole('heading', { level: 2, name: 'No matching recipes' })
  ).toBeVisible();
});

test('says there are no recipes once every recipe is deleted', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  const panel = page.getByRole('tabpanel', { name: /All recipes/ });
  page.on('dialog', (confirmation) => confirmation.accept());
  const deleteButtons = panel.getByRole('button', { name: /^Delete / });
  for (let count = await deleteButtons.count(); count > 0; count -= 1) {
    await deleteButtons.first().click();
    await expect(deleteButtons).toHaveCount(count - 1);
  }

  await expect(
    panel.getByRole('heading', { level: 2, name: 'No recipes yet' })
  ).toBeVisible();
  await page.reload();
  await expect(
    panel.getByRole('heading', { level: 2, name: 'No recipes yet' })
  ).toBeVisible();
});

test('organizes cooking actions into a grouped list with a sidebar index', async ({
  page,
}) => {
  await page.goto('/');
  await openNavigationMenu(page, 'Recipes');
  await expect(
    page.getByRole('link', { name: 'Cooking wiki', exact: true })
  ).toHaveAttribute('href', '/cooking-actions');
  await page.getByRole('link', { name: 'Cooking wiki', exact: true }).click();
  const pageHeading = page.getByRole('heading', {
    name: 'Cooking action wiki',
    exact: true,
  });
  await expect(pageHeading).toBeVisible();
  const caption = page.getByText(
    'A quick reference for the techniques linked from recipe instructions.'
  );

  const index = page.getByRole('navigation', {
    name: 'Cooking action index',
  });
  await expect(index).toBeVisible();
  const indexSidebar = index.locator('xpath=ancestor::aside[1]');
  await expect(indexSidebar).toHaveCSS('position', 'static');
  await expect(indexSidebar).toHaveCSS('overflow-y', 'visible');
  await expect(
    index.getByRole('heading', { name: 'Preparation', level: 3 })
  ).toBeVisible();
  await expect(index.getByRole('link', { name: 'Mince' })).toHaveAttribute(
    'href',
    '/cooking-actions#mince'
  );

  const ovenSection = page
    .getByRole('heading', { name: 'Oven cooking', level: 2 })
    .locator('xpath=ancestor::section[1]');
  const ovenDescription = ovenSection.getByText(
    'Methods and setup steps for cooking with enclosed, indirect heat.'
  );
  const ovenImage = ovenSection.getByRole('img');
  await expect(
    ovenSection.locator('#bake').locator('xpath=ancestor::section[1]')
  ).toContainText('Cook food with dry, enclosed heat');
  await expect(ovenSection.locator('.wm-card')).toHaveCount(0);
  const sectionImages = page.locator('main figure img');
  await expect(sectionImages).toHaveCount(5);
  for (const sectionImage of await sectionImages.all()) {
    await sectionImage.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        sectionImage.evaluate(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0
        )
      )
      .toBe(true);
  }
  await expect(
    page.getByRole('link', { name: 'CC BY-SA 3.0' })
  ).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/3.0');
  const [ovenHeadingBox, ovenDescriptionBox, ovenImageBox] = await Promise.all([
    ovenSection
      .getByRole('heading', { name: 'Oven cooking', level: 2 })
      .boundingBox(),
    ovenDescription.boundingBox(),
    ovenImage.boundingBox(),
  ]);
  expect(ovenHeadingBox).not.toBeNull();
  expect(ovenDescriptionBox).not.toBeNull();
  expect(ovenImageBox).not.toBeNull();
  expect(ovenDescriptionBox?.y ?? 0).toBeGreaterThan(ovenHeadingBox?.y ?? 0);
  expect(ovenImageBox?.y ?? 0).toBeGreaterThan(ovenDescriptionBox?.y ?? 0);

  const [headingBox, captionBox, indexBox, sectionBox] = await Promise.all([
    pageHeading.boundingBox(),
    caption.boundingBox(),
    index.boundingBox(),
    ovenSection.boundingBox(),
  ]);
  expect(headingBox).not.toBeNull();
  expect(captionBox).not.toBeNull();
  expect(indexBox).not.toBeNull();
  expect(sectionBox).not.toBeNull();
  const captionTopGap =
    (captionBox?.y ?? 0) - ((headingBox?.y ?? 0) + (headingBox?.height ?? 0));
  const captionBottomGap =
    (indexBox?.y ?? 0) - ((captionBox?.y ?? 0) + (captionBox?.height ?? 0));
  expect(Math.abs(captionTopGap - captionBottomGap)).toBeLessThan(2);
  expect((indexBox?.x ?? 0) + (indexBox?.width ?? 0)).toBeLessThan(
    sectionBox?.x ?? 0
  );
});

test('organizes cooking tools into a linked reference wiki', async ({
  page,
}) => {
  await page.goto('/cooking-tools');
  await expect(
    page.getByRole('heading', { name: 'Cooking tools wiki', exact: true })
  ).toBeVisible();
  const index = page.getByRole('navigation', {
    name: 'Cooking tools index',
  });
  await expect(
    index.getByRole('heading', { name: 'Cookware', level: 3 })
  ).toBeVisible();
  const saucepanIndexLink = index.getByRole('link', {
    name: 'Saucepan',
    exact: true,
  });
  await expect(saucepanIndexLink).toHaveAttribute(
    'href',
    /^\/cooking-tools#tool-tool-/
  );
  await saucepanIndexLink.click();
  const saucepanHeading = page.getByRole('heading', {
    name: 'Saucepan',
    level: 3,
  });
  await expect(saucepanHeading).toBeFocused();
  await expect(
    saucepanHeading.locator('xpath=ancestor::section[1]')
  ).toContainText('A deep, handled pan for boiling');
  await expect(page.locator('.wm-card')).toHaveCount(0);
});

test('shows recipe ingredients and required tools as separate cards', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  for (const ingredientName of ['Butter', 'Eggs', 'Pepper']) {
    await page
      .getByRole('checkbox', { name: ingredientName, exact: true })
      .check();
  }
  await navigateToKitchenPage(page, 'Tools');
  for (const toolName of ['Frying pan', 'Spatula']) {
    await page.getByRole('checkbox', { name: toolName, exact: true }).check();
  }
  await navigateToMyRecipes(page);
  await page
    .getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
    .click();

  const preview = page.getByRole('img', {
    name: 'Butter-Fried Eggs preview',
  });
  const detailsCard = page
    .getByRole('heading', { level: 2, name: 'Recipe details' })
    .locator('..');
  await expect(detailsCard).toBeVisible();
  await expect(preview).toBeVisible();
  const [previewBox, detailsBox] = await Promise.all([
    preview.boundingBox(),
    detailsCard.boundingBox(),
  ]);
  if (!previewBox || !detailsBox) {
    throw new Error('Recipe hero layout was not rendered.');
  }
  expect(Math.abs(previewBox.y - detailsBox.y)).toBeLessThan(2);
  expect(detailsBox.x).toBeGreaterThan(previewBox.x);
  await expect(page.getByRole('status')).toContainText('Ready to cook');

  const ingredients = page.getByRole('region', { name: 'Ingredients' });
  await expect(
    ingredients.getByRole('listitem', { name: 'Butter (required)' })
  ).toContainText('RequiredAvailableQuantity unknownQuantity1 tbsp');
  await expect(
    ingredients.getByRole('listitem', { name: 'Eggs (required)' })
  ).toContainText('RequiredAvailableQuantity unknownQuantity2 items');
  await expect(
    ingredients.getByRole('listitem', { name: 'Pepper (optional)' })
  ).toContainText('OptionalAvailableQuantity unknownQuantity0.25 tsp');

  const requiredTools = page.getByRole('region', { name: 'Required tools' });
  await expect(
    requiredTools.getByRole('listitem', { name: 'Frying pan' })
  ).toContainText('Frying panOwned');
  await expect(
    requiredTools.getByRole('listitem', { name: 'Spatula' })
  ).toContainText('SpatulaOwned');

  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('checkbox', { name: 'Eggs', exact: true }).uncheck();

  await navigateToMyRecipes(page);
  await page
    .getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
    .click();

  await expect(page.getByRole('status')).toContainText('Not ready to cook');
  await expect(
    page
      .getByRole('region', { name: 'Ingredients' })
      .getByRole('listitem', { name: 'Eggs (required)' })
  ).toContainText('Not available');
});

test('favorites recipes and adds recipes or ingredients to the meal plan', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  const butterCard = page
    .getByRole('article')
    .filter({ has: page.getByRole('link', { name: 'Butter', exact: true }) });
  await expect(butterCard).toContainText('Quantity unknown');

  await navigateToMyRecipes(page);
  await page
    .getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
    .click();

  const editRecipe = page.getByRole('link', { name: 'Edit recipe' });
  const readyStatus = page.getByRole('status');
  const [editBox, statusBox] = await Promise.all([
    editRecipe.boundingBox(),
    readyStatus.boundingBox(),
  ]);
  expect(editBox).not.toBeNull();
  expect(statusBox).not.toBeNull();
  expect(statusBox?.x).toBeGreaterThan(editBox?.x ?? 0);

  await page.getByRole('button', { name: 'Favorite' }).click();
  await expect(page.getByRole('button', { name: 'Favorited' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Favorited' })).toBeVisible();

  const ingredients = page.getByRole('region', { name: 'Ingredients' });
  await expect(
    ingredients.getByRole('listitem', { name: 'Butter (required)' })
  ).toContainText('Quantity unknown');

  await page.getByRole('link', { name: 'Add to meal plan' }).click();
  let mealDialog = page.getByRole('dialog', { name: 'Add to Dinner' });
  await expect(
    mealDialog.getByPlaceholder('Search leftovers and recipes')
  ).toHaveValue('Butter-Fried Eggs');
  await mealDialog
    .getByRole('button', { name: 'Add Butter-Fried Eggs' })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Seven day meal calendar' })
      .getByRole('link', {
        name: 'Butter-Fried Eggs',
      })
  ).toBeVisible();

  await navigateToMyRecipes(page);
  await page
    .getByRole('tablist', { name: 'Recipe sections' })
    .getByRole('tab', { name: 'Favorites' })
    .click();
  await page
    .getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
    .click();
  await ingredients
    .getByRole('link', { name: 'Add to shopping list: Butter' })
    .click();
  mealDialog = page.getByRole('dialog', { name: 'Add to Dinner' });
  await expect(
    mealDialog.getByPlaceholder('Search leftovers and recipes')
  ).toHaveValue('Butter');
  await mealDialog
    .getByRole('button', { name: 'Add Butter', exact: true })
    .click();
  await page.getByRole('tab', { name: /Shopping list/ }).click();
  await expect(page.getByRole('complementary')).toContainText(
    'Added ingredientNeeded by'
  );
  await expect(page.getByRole('complementary')).toContainText(
    'ButterQuantity needed'
  );
});

test('omits the kitchen leftovers summary from discovery', async ({ page }) => {
  await page.goto('/discovery');
  await expect(
    page.getByRole('heading', { name: 'Discovery', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /\d+ leftovers stored/ })
  ).toHaveCount(0);
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 1280, height: 720 },
]) {
  test(`shows each discovery card whole as Tab reaches it at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/discovery');
    const recipeCards = page
      .getByRole('region', { name: 'Recipes outside your library' })
      .getByRole('article');
    const ingredientCards = page
      .getByRole('region', { name: 'Ingredients outside your kitchen' })
      .getByRole('article');
    await expect(recipeCards.first()).toBeVisible();
    // Allows a pixel of rounding at each edge of the row and the window.
    const cutOffEdges = (card: Locator) =>
      card.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const row = element.closest('[role="region"]')?.getBoundingClientRect();
        return [
          bounds.left < Math.max(0, row?.left ?? 0) - 1 && 'start',
          bounds.right > Math.min(innerWidth, row?.right ?? innerWidth) + 1 &&
            'end',
          bounds.top < -1 && 'top',
          bounds.bottom > innerHeight + 1 && 'bottom',
        ].filter(Boolean);
      });

    // Reach the first card from the keyboard, then Tab through both rows.
    await recipeCards.first().getByRole('link').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    for (const cards of [recipeCards, ingredientCards]) {
      const cardCount = await cards.count();
      expect(cardCount).toBeGreaterThan(4);
      for (let index = 0; index < cardCount; index += 1) {
        const card = cards.nth(index);
        for (const control of [
          card.getByRole('link'),
          card.getByRole('button', { name: 'Add' }),
        ]) {
          await expect(control).toBeFocused();
          expect(await cutOffEdges(card), `card ${index + 1}`).toEqual([]);
          await page.keyboard.press('Tab');
        }
      }
    }
  });
}

test('plans recipes and leftovers for the week and builds a shopping list', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-04-02T15:30:00'));
  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Meal plan' })
    .click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Meal plan' })
  ).toBeVisible();
  const fullWidthLayout = await page.evaluate(() => ({
    footerWidth:
      document.querySelector('footer > div')?.getBoundingClientRect().width ??
      0,
    headerWidth:
      document.querySelector('header > div')?.getBoundingClientRect().width ??
      0,
    mainWidth:
      document.querySelector('main')?.getBoundingClientRect().width ?? 0,
    viewportWidth: window.innerWidth,
  }));
  expect(fullWidthLayout.headerWidth).toBe(fullWidthLayout.viewportWidth);
  expect(fullWidthLayout.footerWidth).toBe(fullWidthLayout.viewportWidth);
  expect(fullWidthLayout.mainWidth).toBe(fullWidthLayout.viewportWidth);
  await expect(page.getByText('Plan ahead', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText(
      'Schedule recipes and leftovers for the week, then use the shopping list to fill the gaps.',
      { exact: true }
    )
  ).toHaveCount(0);
  const sidebar = page.getByRole('complementary');
  const sidebarTabs = sidebar.getByRole('tablist', {
    name: 'Meal plan sidebar',
  });
  const sidebarTabButtons = sidebarTabs.getByRole('tab');
  await expect(sidebarTabButtons.first()).toContainText('Meal ideas');
  await expect(
    sidebarTabs.getByRole('tab', { name: 'Meal ideas' })
  ).toHaveAttribute('aria-selected', 'true');
  const defaultIdeasPanel = sidebar.getByRole('tabpanel', {
    name: 'Meal ideas',
  });
  const longMealIdeaTitle = defaultIdeasPanel.getByRole('link', {
    name: 'Chinese Vegetable Fried Rice',
    exact: true,
  });
  await expect(longMealIdeaTitle).toHaveCSS('white-space', 'normal');
  await expect(longMealIdeaTitle).toHaveCSS('overflow-x', 'visible');
  const sidebarScrollState = await defaultIdeasPanel.evaluate((panel) => ({
    clientHeight: panel.clientHeight,
    overflowY: getComputedStyle(panel).overflowY,
    scrollHeight: panel.scrollHeight,
  }));
  expect(sidebarScrollState.overflowY).toBe('auto');
  expect(sidebarScrollState.scrollHeight).toBeGreaterThan(
    sidebarScrollState.clientHeight
  );
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).overflow
    )
  ).toBe('hidden');
  const tabsTopBeforeScroll = (await sidebarTabs.boundingBox())?.y;
  await defaultIdeasPanel.evaluate((panel) => {
    panel.scrollTop = 120;
  });
  expect((await sidebarTabs.boundingBox())?.y).toBe(tabsTopBeforeScroll);

  const candidateArea = page.getByRole('region', {
    name: 'Meal plan candidates',
  });
  const initialCandidateBounds = await candidateArea.boundingBox();
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  expect(
    (initialCandidateBounds?.y ?? 0) + (initialCandidateBounds?.height ?? 0)
  ).toBeLessThanOrEqual(viewportHeight - 75);

  const calendar = page.getByRole('region', {
    name: 'Seven day meal calendar',
  });
  const calendarScrollState = await calendar.evaluate((element) => ({
    clientHeight: element.clientHeight,
    overflowY: getComputedStyle(element).overflowY,
    scrollHeight: element.scrollHeight,
  }));
  expect(calendarScrollState.overflowY).toBe('auto');
  expect(calendarScrollState.scrollHeight).toBeGreaterThan(
    calendarScrollState.clientHeight
  );
  const candidateTopBeforeCalendarScroll = (await candidateArea.boundingBox())
    ?.y;
  await calendar.evaluate((element) => {
    element.scrollTop = 120;
  });
  expect(
    await calendar.evaluate((element) => element.scrollTop)
  ).toBeGreaterThan(0);
  expect((await candidateArea.boundingBox())?.y).toBe(
    candidateTopBeforeCalendarScroll
  );

  await expect(calendar.getByRole('article')).toHaveCount(7);
  const firstDay = calendar.getByRole('article').first();
  const todayDate = await page.evaluate(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(today.getDate()).padStart(2, '0')}`;
  });
  await expect(firstDay.locator('time')).toHaveAttribute('datetime', todayDate);
  // The day's date shows once, formatted for the reader, with the storage key
  // only in the heading's machine-readable dateTime.
  await expect(
    firstDay.getByRole('heading', { level: 2 }).locator('time')
  ).toHaveAttribute('datetime', todayDate);
  await expect(firstDay).not.toContainText(todayDate);
  const breakfastLane = firstDay.getByRole('region', { name: 'Breakfast' });
  const lunchLane = firstDay.getByRole('region', { name: 'Lunch' });
  const dinnerLane = firstDay.getByRole('region', { name: 'Dinner' });
  const breakfastLaneToggle = calendar.getByRole('button', {
    name: /^Collapse Breakfast .+ swim lane$/,
  });
  await expect(breakfastLaneToggle).toBeVisible();
  await expect(
    calendar.getByRole('button', { name: /^Collapse Lunch .+ swim lane$/ })
  ).toBeVisible();
  await expect(
    calendar.getByRole('button', { name: /^Collapse Dinner .+ swim lane$/ })
  ).toBeVisible();
  await expect(
    firstDay.getByRole('button', { name: /Breakfast .*swim lane/ })
  ).toHaveCount(0);
  await breakfastLaneToggle.click();
  await expect(
    calendar.getByRole('button', { name: /^Expand Breakfast .+ swim lane$/ })
  ).toBeVisible();
  await expect(
    calendar.getByRole('region', { name: 'Breakfast' }).getByRole('button', {
      name: 'Add',
    })
  ).toHaveCount(0);
  await calendar
    .getByRole('button', { name: /^Expand Breakfast .+ swim lane$/ })
    .click();
  const firstDayBounds = await firstDay.boundingBox();
  const secondDay = calendar.getByRole('article').nth(1);
  const secondDayBounds = await secondDay.boundingBox();
  const breakfastBounds = await breakfastLane.boundingBox();
  const lunchBounds = await lunchLane.boundingBox();
  const dinnerBounds = await dinnerLane.boundingBox();
  const secondDayBreakfastBounds = await secondDay
    .getByRole('region', { name: 'Breakfast' })
    .boundingBox();
  const secondDayLunchBounds = await secondDay
    .getByRole('region', { name: 'Lunch' })
    .boundingBox();
  const secondDayDinnerBounds = await secondDay
    .getByRole('region', { name: 'Dinner' })
    .boundingBox();
  const breakfastLabelBounds = await calendar
    .getByRole('button', { name: /^Collapse Breakfast .+ swim lane$/ })
    .boundingBox();
  expect(secondDayBounds?.x).toBeGreaterThan(firstDayBounds?.x ?? 0);
  expect(lunchBounds?.y).toBeGreaterThan(breakfastBounds?.y ?? 0);
  expect(dinnerBounds?.y).toBeGreaterThan(lunchBounds?.y ?? 0);
  expect(secondDayBreakfastBounds?.y).toBe(breakfastBounds?.y);
  expect(secondDayLunchBounds?.y).toBe(lunchBounds?.y);
  expect(secondDayDinnerBounds?.y).toBe(dinnerBounds?.y);
  expect(
    Math.abs((breakfastLabelBounds?.y ?? 0) - (breakfastBounds?.y ?? 0))
  ).toBeLessThanOrEqual(16);
  const laneSurfaceColors = await firstDay.evaluate((day) => ({
    day: getComputedStyle(day).backgroundColor,
    lane: getComputedStyle(day.querySelector('section') as HTMLElement)
      .backgroundColor,
  }));
  expect(laneSurfaceColors.day).toBe('rgba(0, 0, 0, 0)');
  expect(laneSurfaceColors.lane).not.toBe(laneSurfaceColors.day);

  await breakfastLane.getByRole('button', { name: 'Add' }).click();
  let addDialog = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await expect(addDialog.getByText('Leftovers', { exact: true })).toBeVisible();
  await expect(
    addDialog.getByText('Ready recipes', { exact: true })
  ).toBeVisible();
  await expect(
    addDialog.getByText('Recipe library', { exact: true })
  ).toBeVisible();
  const chooserSoup = addDialog
    .locator('article')
    .filter({ hasText: 'Vegetable Soup' });
  await expect(chooserSoup).toContainText(/Eat by/);
  await expect(chooserSoup).toContainText(/Start defrosting by/);
  await expect(chooserSoup).toContainText('8 hr');
  const recipeLibrary = addDialog
    .locator('details')
    .filter({ hasText: 'Recipe library' });
  await recipeLibrary.locator('summary').click();
  await expect(recipeLibrary).not.toHaveAttribute('open', '');
  await recipeLibrary.locator('summary').click();
  const mealSearch = addDialog.getByPlaceholder('Search leftovers and recipes');
  await mealSearch.fill('Fluffy Milk Pancakes');
  await expect(
    addDialog.getByRole('button', { name: 'Add Chinese Vegetable Fried Rice' })
  ).toHaveCount(0);
  await addDialog
    .getByRole('button', { name: 'Add Fluffy Milk Pancakes' })
    .click();
  const pancakes = firstDay
    .getByRole('listitem')
    .filter({ hasText: 'Fluffy Milk Pancakes' });
  const suppliesWarning = pancakes.getByRole('button', {
    name: 'Needs supplies',
  });
  await expect(suppliesWarning).toBeVisible();
  await expect(pancakes.getByText(/Missing ingredients:/)).toHaveCount(0);
  await expect(pancakes.getByText(/Missing tools:/)).toHaveCount(0);
  await suppliesWarning.click();
  const suppliesPopover = page.getByRole('dialog', {
    name: 'Missing supplies for Fluffy Milk Pancakes',
  });
  await expect(suppliesPopover).toContainText(
    'Missing ingredients: Flour, Milk, Eggs, Sugar, Salt'
  );
  await expect(suppliesPopover).toContainText(
    'Missing tools: Mixing bowl, Whisk, Frying pan, Spatula'
  );
  await page.keyboard.press('Escape');
  await expect(suppliesPopover).toHaveCount(0);

  await sidebar.getByRole('tab', { name: 'Shopping list' }).click();
  const shoppingList = page
    .getByRole('heading', { name: 'Shopping list' })
    .locator('../../..');
  await expect(shoppingList).toContainText('Flour');
  await expect(shoppingList).toContainText('Milk');
  await expect(shoppingList).toContainText('Eggs');
  await expect(shoppingList).toContainText('Sugar');
  await expect(shoppingList).toContainText('Salt');
  const secondDayBreakfast = secondDay.getByRole('region', {
    name: 'Breakfast',
  });
  const secondDayDinner = secondDay.getByRole('region', { name: 'Dinner' });
  await secondDayDinner.getByRole('button', { name: 'Add' }).click();
  addDialog = page.getByRole('dialog', { name: 'Add to Dinner' });
  await addDialog
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Chinese Vegetable Fried Rice');
  await addDialog
    .getByRole('button', { name: 'Add Chinese Vegetable Fried Rice' })
    .click();

  await secondDayDinner.getByRole('button', { name: 'Add' }).click();
  addDialog = page.getByRole('dialog', { name: 'Add to Dinner' });
  await addDialog
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Slow Cooker Pulled Pork');
  await addDialog
    .getByRole('button', { name: 'Add Slow Cooker Pulled Pork' })
    .click();
  await expect(
    secondDayBreakfast
      .getByRole('list', { name: 'Breakfast preparation reminders' })
      .getByText('Start Slow Cooker Pulled Pork for Dinner')
  ).toBeVisible();
  await expect(
    secondDayBreakfast.getByRole('list', {
      name: 'Breakfast preparation reminders',
    })
  ).toContainText('30 min prep · 8 hr cook');

  const sharedIngredients = shoppingList.getByRole('region', {
    name: 'Shared ingredients',
  });
  const sharedEggs = sharedIngredients
    .getByRole('listitem')
    .filter({ hasText: 'Eggs' })
    .first();
  await expect(sharedEggs).toContainText('4 items');
  const eggUses = sharedEggs.getByRole('list', { name: 'Eggs needed by' });
  await expect(eggUses.getByRole('listitem')).toHaveCount(2);
  await expect(eggUses).toContainText('Fluffy Milk Pancakes');
  await expect(eggUses).toContainText('Chinese Vegetable Fried Rice');
  await expect(eggUses).toContainText('Needed by');

  const pancakeShopping = shoppingList.getByRole('region', {
    name: 'Fluffy Milk Pancakes',
  });
  await expect(pancakeShopping).toContainText('Needed by');
  await expect(pancakeShopping).toContainText('Milk');

  const shoppingCount = sidebar.getByLabel(/shopping list items$/);
  const mealIdeaCount = sidebar.getByLabel(/meal ideas$/);
  await expect(shoppingCount).toHaveText(/^\d+$/);
  await expect(mealIdeaCount).toHaveText(/^\d+$/);
  expect(Number(await shoppingCount.textContent())).toBeGreaterThan(0);
  expect(Number(await mealIdeaCount.textContent())).toBeGreaterThan(0);
  await sidebar.getByRole('tab', { name: 'Meal ideas' }).click();
  const ideasPanel = sidebar.getByRole('tabpanel', { name: 'Meal ideas' });
  await expect(
    ideasPanel.getByText('Available leftovers', { exact: true })
  ).toBeVisible();
  await expect(
    ideasPanel.getByText('Ready recipes', { exact: true })
  ).toBeVisible();
  await expect(
    ideasPanel.getByText('Recipe library', { exact: true })
  ).toBeVisible();
  await ideasPanel
    .getByRole('link', { name: 'Vegetable Soup', exact: true })
    .click();
  let previewDialog = page.getByRole('dialog', { name: 'Vegetable Soup' });
  await expect(previewDialog.getByText('Leftover preview')).toBeVisible();
  await expect(
    previewDialog.getByRole('link', { name: 'View full leftover' })
  ).toHaveAttribute('href', /\/leftovers\/leftover-starter-vegetable-soup$/);
  await previewDialog.getByRole('button', { name: 'Close preview' }).click();

  await ideasPanel
    .getByRole('link', { name: 'Fluffy Milk Pancakes', exact: true })
    .click();
  previewDialog = page.getByRole('dialog', { name: 'Fluffy Milk Pancakes' });
  await expect(previewDialog.getByText('Recipe preview')).toBeVisible();
  await expect(
    previewDialog.getByRole('link', { name: 'View full recipe' })
  ).toHaveAttribute('href', /\/recipes\/recipe-/);
  await previewDialog.getByRole('button', { name: 'Close preview' }).click();

  await page.setViewportSize({
    width: page.viewportSize()?.width ?? 1280,
    height: 1400,
  });
  const availableLeftovers = ideasPanel
    .locator('details')
    .filter({ hasText: 'Available leftovers' });
  const cookieIdea = availableLeftovers
    .locator('[draggable="true"]')
    .filter({ hasText: 'Easy Butter Cookies' });
  await cookieIdea.dragTo(candidateArea);
  await expect(
    candidateArea.getByRole('link', {
      name: 'Easy Butter Cookies',
      exact: true,
    })
  ).toBeVisible();

  await candidateArea
    .getByRole('listitem')
    .filter({ hasText: 'Easy Butter Cookies' })
    .dragTo(lunchLane);
  let portionDialog = page.getByRole('dialog', {
    name: 'Easy Butter Cookies',
  });
  const portionDialogPadding = await portionDialog.evaluate((dialog) =>
    Number.parseFloat(getComputedStyle(dialog).paddingLeft)
  );
  expect(portionDialogPadding).toBeGreaterThanOrEqual(16);
  await expect(
    portionDialog.getByLabel('Portion allocation slider')
  ).toBeVisible();
  await expect(
    portionDialog.getByText(
      'Container measurement unavailable. Assign a container with capacity to use percentage allocation.'
    )
  ).toBeVisible();
  await portionDialog.getByLabel('portions to use').fill('6');
  await portionDialog.getByRole('button', { name: 'Add to meal plan' }).click();
  await expect(
    lunchLane.getByRole('link', {
      name: 'Easy Butter Cookies',
      exact: true,
    })
  ).toBeVisible();
  await lunchLane
    .getByRole('listitem')
    .filter({ hasText: 'Easy Butter Cookies' })
    .dragTo(candidateArea);
  await expect(
    candidateArea.getByRole('link', {
      name: 'Easy Butter Cookies',
      exact: true,
    })
  ).toBeVisible();
  await expect(
    candidateArea
      .getByRole('listitem')
      .filter({ hasText: 'Easy Butter Cookies' })
  ).toContainText('6 portions');
  const allocatedCookieCandidate = candidateArea
    .getByRole('listitem')
    .filter({ hasText: 'Easy Butter Cookies' });
  await expect(allocatedCookieCandidate).toContainText('Fully allocated');
  const editCandidateAllocations = allocatedCookieCandidate.getByRole(
    'button',
    { name: 'Edit allocations for Easy Butter Cookies' }
  );
  await expect(editCandidateAllocations.locator('svg')).toHaveCount(1);
  await expect(editCandidateAllocations).not.toContainText('Edit allocations');
  await editCandidateAllocations.click();
  const allocationDialog = page.getByRole('dialog', {
    name: 'Edit allocations for Easy Butter Cookies',
  });
  await expect(allocationDialog).toContainText('6 of 6 portions allocated');
  await allocationDialog
    .getByRole('button', { name: 'Reset allocations' })
    .click();
  await expect(allocatedCookieCandidate).not.toContainText('Fully allocated');
  await expect(allocatedCookieCandidate).not.toContainText('6 portions');
  await candidateArea
    .getByRole('button', {
      name: 'Remove Easy Butter Cookies from meal plan candidates',
    })
    .click();
  await expect(
    candidateArea.getByRole('link', {
      name: 'Easy Butter Cookies',
      exact: true,
    })
  ).toHaveCount(0);

  const soupCard = ideasPanel
    .locator('[draggable="true"]')
    .filter({ hasText: 'Vegetable Soup' });
  await expect(soupCard).toContainText(/Eat by/);
  await expect(soupCard).toContainText('8 hr defrost required');
  await breakfastLane.getByRole('button', { name: 'Add' }).click();
  addDialog = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await addDialog
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Vegetable Soup');
  await addDialog.getByRole('button', { name: 'Add Vegetable Soup' }).click();
  portionDialog = page.getByRole('dialog', { name: 'Vegetable Soup' });
  await portionDialog.getByLabel('servings to use').fill('1');
  await portionDialog.getByRole('button', { name: 'Add to meal plan' }).click();
  await expect(
    firstDay.getByRole('link', { name: 'Vegetable Soup', exact: true })
  ).toBeVisible();
  const plannedSoup = breakfastLane
    .locator('[draggable="true"]')
    .filter({ hasText: 'Vegetable Soup' });
  await expect(plannedSoup).toContainText(/Eat by/);
  await expect(plannedSoup).toContainText(/Start defrosting by/);
  await expect(plannedSoup).toContainText('1 servings');
  await expect(
    breakfastLane
      .getByRole('list', { name: 'Breakfast defrost reminders' })
      .getByText('Defrost Vegetable Soup for Breakfast')
  ).toBeVisible();

  await dinnerLane.getByRole('button', { name: 'Add' }).click();
  addDialog = page.getByRole('dialog', { name: 'Add to Dinner' });
  await addDialog
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Vegetable Soup');
  await addDialog.getByRole('button', { name: 'Add Vegetable Soup' }).click();
  portionDialog = page.getByRole('dialog', { name: 'Vegetable Soup' });
  await expect(portionDialog).toContainText('2 servings available to allocate');
  await portionDialog.getByLabel('servings to use').fill('2');
  await portionDialog.getByRole('button', { name: 'Add to meal plan' }).click();
  await expect(
    dinnerLane.getByRole('listitem').filter({ hasText: 'Vegetable Soup' })
  ).toContainText('2 servings');
  await expect(
    lunchLane
      .getByRole('list', { name: 'Lunch defrost reminders' })
      .getByText('Defrost Vegetable Soup for Dinner')
  ).toBeVisible();
  const availableLeftoverSection = ideasPanel
    .locator('details')
    .filter({ hasText: 'Available leftovers' });
  await expect(
    availableLeftoverSection.getByRole('link', {
      name: 'Vegetable Soup',
      exact: true,
    })
  ).toHaveCount(0);
  const plannedForUseSection = ideasPanel
    .locator('details')
    .filter({ hasText: 'Planned for use' });
  await expect(plannedForUseSection).not.toHaveAttribute('open', '');
  await plannedForUseSection.locator('summary').click();
  await expect(
    plannedForUseSection.getByRole('link', {
      name: 'Vegetable Soup',
      exact: true,
    })
  ).toBeVisible();
  await expect(
    plannedForUseSection
      .getByRole('article')
      .filter({ hasText: 'Vegetable Soup' })
  ).toContainText('3 servings planned for use');
  await expect(
    secondDay.getByRole('link', {
      name: 'Chinese Vegetable Fried Rice',
      exact: true,
    })
  ).toBeVisible();
  await expect(firstDay.getByText('leftover', { exact: true })).toHaveCount(2);

  const pancakeCard = breakfastLane
    .locator('[draggable="true"]')
    .filter({ hasText: 'Fluffy Milk Pancakes' });
  const pancakeCardSizing = await pancakeCard.evaluate((card) => ({
    cardHeight: card.getBoundingClientRect().height,
    laneHeight: card.closest('section')?.getBoundingClientRect().height ?? 0,
    listFlexGrow: getComputedStyle(card.parentElement as HTMLElement).flexGrow,
  }));
  expect(pancakeCardSizing.listFlexGrow).toBe('0');
  expect(pancakeCardSizing.cardHeight).toBeLessThan(
    pancakeCardSizing.laneHeight - 60
  );
  const dragData = await page.evaluateHandle(() => new DataTransfer());
  await pancakeCard.dispatchEvent('dragstart', { dataTransfer: dragData });
  await lunchLane.dispatchEvent('dragenter', { dataTransfer: dragData });
  await lunchLane.dispatchEvent('dragover', { dataTransfer: dragData });
  await lunchLane.dispatchEvent('drop', { dataTransfer: dragData });
  await expect(
    lunchLane.getByRole('link', { name: 'Fluffy Milk Pancakes', exact: true })
  ).toBeVisible();
  await expect(
    breakfastLane.getByRole('link', {
      name: 'Fluffy Milk Pancakes',
      exact: true,
    })
  ).toHaveCount(0);

  await page.reload();
  await expect(
    calendar.getByRole('button', { name: /^Collapse Breakfast .+ swim lane$/ })
  ).toBeVisible();
  await expect(
    calendar.getByRole('button', { name: /^Collapse Lunch .+ swim lane$/ })
  ).toBeVisible();
  await expect(
    calendar.getByRole('button', { name: /^Collapse Dinner .+ swim lane$/ })
  ).toBeVisible();
  await expect(
    lunchLane.getByRole('link', { name: 'Fluffy Milk Pancakes', exact: true })
  ).toBeVisible();
  await expect(
    firstDay.getByRole('link', { name: 'Vegetable Soup', exact: true })
  ).toHaveCount(2);

  const removeSoupButtons = firstDay.getByRole('button', {
    name: /Remove Vegetable Soup/,
  });
  await removeSoupButtons.first().click();
  await expect(removeSoupButtons).toHaveCount(1);
  await removeSoupButtons.first().click();
  await expect(
    firstDay.getByRole('link', { name: 'Vegetable Soup', exact: true })
  ).toHaveCount(0);
  await expect(
    firstDay.getByRole('link', { name: 'Fluffy Milk Pancakes', exact: true })
  ).toBeVisible();
});

test('plans, moves and unplans meals with the keyboard instead of dragging', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-04-02T15:30:00'));
  await page.goto('meal-plan');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Meal plan' })
  ).toBeVisible();
  const candidates = page.getByRole('region', {
    name: 'Meal plan candidates',
  });
  const calendar = page.getByRole('region', {
    name: 'Seven day meal calendar',
  });
  const firstDayDinner = calendar
    .getByRole('article')
    .first()
    .getByRole('region', { name: 'Dinner' });
  const secondDayLunch = calendar
    .getByRole('article')
    .nth(1)
    .getByRole('region', { name: 'Lunch' });
  const ideas = page
    .getByRole('complementary')
    .getByRole('tabpanel', { name: 'Meal ideas' });
  const pancakes = { name: 'Fluffy Milk Pancakes', exact: true };

  await ideas
    .getByRole('button', {
      name: 'Add Fluffy Milk Pancakes recipe to meal plan candidates',
    })
    .press('Enter');
  const pancakeCandidate = candidates
    .getByRole('listitem')
    .filter({ hasText: 'Fluffy Milk Pancakes' });
  await expect(pancakeCandidate).toBeVisible();

  await pancakeCandidate
    .getByRole('button', {
      name: 'Plan Fluffy Milk Pancakes recipe for a day and meal time',
    })
    .press('Enter');
  const plan = page.getByRole('dialog', { name: 'Plan Fluffy Milk Pancakes' });
  await expect(plan.getByLabel('Day')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(plan.getByLabel('Day')).toHaveValue('2026-04-03');
  await page.keyboard.press('Tab');
  await expect(plan.getByLabel('Meal time')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(plan.getByLabel('Meal time')).toHaveValue('lunch');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(plan.getByRole('button', { name: 'Plan meal' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(plan).toBeHidden();
  await expect(secondDayLunch.getByRole('link', pancakes)).toBeVisible();
  await expect(pancakeCandidate).toHaveCount(0);
  await expect(
    secondDayLunch.getByRole('button', { name: 'Add', exact: true })
  ).toBeFocused();

  const moveFromLunch = secondDayLunch.getByRole('button', {
    name: /^Move Fluffy Milk Pancakes from Lunch/,
  });
  await moveFromLunch.press('Enter');
  const move = page.getByRole('dialog', { name: 'Move Fluffy Milk Pancakes' });
  await expect(move.getByLabel('Day')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(move).toBeHidden();
  await expect(moveFromLunch).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(move.getByLabel('Day')).toHaveValue('2026-04-03');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await expect(move.getByLabel('Meal time')).toHaveValue('dinner');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(move.getByRole('button', { name: 'Move meal' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(move).toBeHidden();
  await expect(firstDayDinner.getByRole('link', pancakes)).toBeVisible();
  await expect(secondDayLunch.getByRole('link', pancakes)).toHaveCount(0);
  const moveFromDinner = firstDayDinner.getByRole('button', {
    name: /^Move Fluffy Milk Pancakes from Dinner/,
  });
  await expect(moveFromDinner).toBeFocused();

  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(
    move.getByRole('button', { name: 'Move to candidates' })
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(move).toBeHidden();
  await expect(pancakeCandidate).toBeVisible();
  await expect(firstDayDinner.getByRole('link', pancakes)).toHaveCount(0);
  await expect(
    candidates.getByRole('heading', { name: 'Meal plan candidates' })
  ).toBeFocused();

  await ideas
    .getByRole('button', {
      name: 'Add Easy Butter Cookies leftover to meal plan candidates',
    })
    .press('Enter');
  await candidates
    .getByRole('button', {
      name: 'Plan Easy Butter Cookies leftover for a day and meal time',
    })
    .press('Enter');
  const planCookies = page.getByRole('dialog', {
    name: 'Plan Easy Butter Cookies',
  });
  await expect(planCookies.getByLabel('Day')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(planCookies).toBeHidden();
  const portions = page.getByRole('dialog', { name: 'Easy Butter Cookies' });
  await expect(portions).toContainText('for Lunch on Thursday, Apr 2');
  await portions.getByLabel('portions to use').fill('2');
  await portions.getByRole('button', { name: 'Add to meal plan' }).click();
  await expect(
    calendar
      .getByRole('article')
      .first()
      .getByRole('region', { name: 'Lunch' })
      .getByRole('link', { name: 'Easy Butter Cookies', exact: true })
  ).toBeVisible();

  await page.reload();
  await expect(pancakeCandidate).toBeVisible();
  await expect(
    candidates.getByRole('link', { name: 'Easy Butter Cookies', exact: true })
  ).toHaveCount(0);
});

for (const lng of ['en', 'en-XA', 'en-Arab']) {
  for (const width of [1280, 320]) {
    test(`shows the meal plan sidebar's tabs, headings and titles in full at ${width}px in ${lng}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      // Plan three dishes so the shopping list has shared ingredients and
      // long recipe titles, then reload in the language under test.
      await page.goto('meal-plan');
      for (const recipe of [
        'Kung Pao Chicken',
        'Chinese Vegetable Fried Rice',
        'Slow Cooker Pulled Pork',
      ]) {
        await page
          .getByRole('complementary')
          .getByRole('button', {
            name: `Add ${recipe} recipe to meal plan candidates`,
          })
          .click();
        await page
          .getByRole('region', { name: 'Meal plan candidates' })
          .getByRole('button', {
            name: `Plan ${recipe} recipe for a day and meal time`,
          })
          .click();
        const plan = page.getByRole('dialog', { name: `Plan ${recipe}` });
        await plan.getByRole('button', { name: 'Plan meal' }).click();
        await expect(plan).toBeHidden();
      }
      await page.goto(`meal-plan?lng=${lng}`);
      const sidebar = page
        .getByRole('complementary')
        .filter({ has: page.getByRole('tablist') });
      const tabs = sidebar.getByRole('tab');
      await expect(tabs).toHaveCount(2);
      const cutOffText = () =>
        sidebar.evaluate((root) => {
          const problems: string[] = [];
          for (const element of root.querySelectorAll<HTMLElement>('*')) {
            const hasText = [...element.childNodes].some(
              (node) =>
                node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
            );
            if (!hasText) {
              continue;
            }
            element.scrollIntoView({ block: 'nearest' });
            const box = element.getBoundingClientRect();
            if (box.width <= 1 || box.height <= 1) {
              continue;
            }
            const text = `"${element.textContent?.trim() ?? ''}"`;
            if (
              getComputedStyle(element).overflowX !== 'visible' &&
              element.scrollWidth > element.clientWidth + 1
            ) {
              problems.push(`${text} is cut off inside its own box`);
            }
            for (
              let ancestor = element.parentElement;
              ancestor && ancestor !== root.parentElement;
              ancestor = ancestor.parentElement
            ) {
              const clip = ancestor.getBoundingClientRect();
              if (
                getComputedStyle(ancestor).overflowX !== 'visible' &&
                (box.left < clip.left - 1 || box.right > clip.right + 1)
              ) {
                problems.push(`${text} runs past its ${ancestor.localName}`);
                break;
              }
            }
            const count = element.nextElementSibling?.matches('.wm-badge')
              ? element.nextElementSibling.getBoundingClientRect()
              : undefined;
            if (
              count &&
              box.left < count.right &&
              count.left < box.right &&
              box.top < count.bottom &&
              count.top < box.bottom
            ) {
              problems.push(`${text} overlaps its count`);
            }
          }
          return problems;
        });

      await expect(
        sidebar.getByRole('link', {
          name: 'Chinese Vegetable Fried Rice',
          exact: true,
        })
      ).toBeAttached();
      expect(await cutOffText()).toEqual([]);

      await tabs.nth(1).click();
      await expect(sidebar.getByRole('heading', { level: 3 })).toHaveCount(4);
      await expect(
        sidebar.getByRole('link', {
          name: 'Chinese Vegetable Fried Rice',
          exact: true,
        })
      ).not.toHaveCount(0);
      expect(await cutOffText()).toEqual([]);
    });
  }
}

for (const lng of ['en', 'en-XA', 'en-Arab']) {
  test(`lists the meal plan's week within a 320px window in ${lng}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`meal-plan?lng=${lng}`);
    const days = page.locator('main article:has(> div > h2 > time)');
    await expect(days).toHaveCount(7);

    // The calendar used to keep the page still and scroll sideways itself,
    // so check every scroll container on the page as well as the page.
    const sidewaysScrollers = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('main *')]
        .filter(
          (element) =>
            element === document.documentElement ||
            ['auto', 'scroll'].includes(getComputedStyle(element).overflowX)
        )
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map(
          (element) =>
            `${element.localName}.${element.className}: ${element.scrollWidth}px in ${element.clientWidth}px`
        )
    );
    expect(sidewaysScrollers).toEqual([]);
    for (const day of await days.all()) {
      const dayBounds = await day.boundingBox();
      expect(dayBounds?.x).toBeGreaterThanOrEqual(0);
      expect(
        (dayBounds?.x ?? 0) + (dayBounds?.width ?? Infinity)
      ).toBeLessThanOrEqual(320);
      await expect(day.getByRole('region')).toHaveCount(3);
    }
  });
}

for (const lng of ['en', 'en-Arab']) {
  test(`shows the meal plan's labels column whole and clear of the first day in ${lng}`, async ({
    page,
  }) => {
    await page.goto(`meal-plan?lng=${lng}`);
    const days = page.locator('main article:has(> div > h2 > time)');
    await expect(days).toHaveCount(7);
    const calendar = days.first().locator('xpath=..');
    // The calendar's first child is the sticky column of meal labels. A
    // reserved scrollbar gutter used to start a right-to-left calendar 15px
    // along, so the column was cut off or covered the first day.
    const labels = calendar.locator(':scope > div').first();
    const calendarBox = await calendar.boundingBox();
    const labelsBox = await labels.boundingBox();
    const firstDayBox = await days.first().boundingBox();
    if (!calendarBox || !labelsBox || !firstDayBox) {
      throw new Error('The meal plan calendar has no layout box.');
    }
    const right = (box: { x: number; width: number }) => box.x + box.width;

    expect(labelsBox.x).toBeGreaterThanOrEqual(calendarBox.x - 0.5);
    expect(right(labelsBox)).toBeLessThanOrEqual(right(calendarBox) + 0.5);
    if (lng === 'en-Arab') {
      expect(right(firstDayBox)).toBeLessThanOrEqual(labelsBox.x);
    } else {
      expect(firstDayBox.x).toBeGreaterThanOrEqual(right(labelsBox));
    }
  });
}

test('plans, moves and removes a meal with the keyboard in a 320px window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.clock.setFixedTime(new Date('2026-04-02T15:30:00'));
  await page.goto('meal-plan');
  const calendar = page.getByRole('region', {
    name: 'Seven day meal calendar',
  });
  const firstDayDinner = calendar
    .getByRole('article')
    .first()
    .getByRole('region', { name: 'Dinner' });
  const secondDayLunch = calendar
    .getByRole('article')
    .nth(1)
    .getByRole('region', { name: 'Lunch' });
  const pancakes = { name: 'Fluffy Milk Pancakes', exact: true };
  const expectInsideWindow = async (locator: Locator) => {
    const bounds = await locator.boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? Infinity)).toBeLessThanOrEqual(
      320
    );
  };

  await page
    .getByRole('complementary')
    .getByRole('tabpanel', { name: 'Meal ideas' })
    .getByRole('button', {
      name: 'Add Fluffy Milk Pancakes recipe to meal plan candidates',
    })
    .press('Enter');
  await page
    .getByRole('region', { name: 'Meal plan candidates' })
    .getByRole('button', {
      name: 'Plan Fluffy Milk Pancakes recipe for a day and meal time',
    })
    .press('Enter');
  const plan = page.getByRole('dialog', { name: 'Plan Fluffy Milk Pancakes' });
  await expect(plan.getByLabel('Day')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(plan.getByRole('button', { name: 'Plan meal' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(plan).toBeHidden();
  const lunchAdd = secondDayLunch.getByRole('button', {
    name: 'Add',
    exact: true,
  });
  await expect(lunchAdd).toBeFocused();
  await expectInsideWindow(lunchAdd);
  await expectInsideWindow(secondDayLunch.getByRole('link', pancakes));

  await secondDayLunch
    .getByRole('button', { name: /^Move Fluffy Milk Pancakes from Lunch/ })
    .press('Enter');
  const move = page.getByRole('dialog', { name: 'Move Fluffy Milk Pancakes' });
  await expect(move.getByLabel('Day')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(move.getByRole('button', { name: 'Move meal' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(move).toBeHidden();
  await expect(secondDayLunch.getByRole('link', pancakes)).toHaveCount(0);
  const removeFromDinner = firstDayDinner.getByRole('button', {
    name: /^Remove Fluffy Milk Pancakes from Dinner/,
  });
  await expect(
    firstDayDinner.getByRole('button', {
      name: /^Move Fluffy Milk Pancakes from Dinner/,
    })
  ).toBeFocused();
  await expectInsideWindow(firstDayDinner.getByRole('link', pancakes));
  await expectInsideWindow(removeFromDinner);

  await page.keyboard.press('Tab');
  await expect(removeFromDinner).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(firstDayDinner.getByRole('link', pancakes)).toHaveCount(0);
});

test('shows a focused default preview for every starter ingredient', async ({
  page,
}) => {
  await page.route('https://commons.wikimedia.org/**', async (route) => {
    await route.fulfill({
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>',
      contentType: 'image/svg+xml',
    });
  });
  await page.reload();
  await navigateToKitchenPage(page, 'Ingredients');

  const ingredientNames = [
    'Butter',
    'Eggs',
    'Flour',
    'Garlic',
    'Olive oil',
    'Onion',
    'Pepper',
    'Rice',
    'Salt',
    'Sugar',
  ];
  for (const name of ingredientNames) {
    const preview = page.getByRole('img', { name: `${name} preview` });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute(
      'src',
      /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//
    );
  }
  for (const name of [
    'Bell pepper',
    'Black beans',
    'Chicken breast',
    'Cilantro',
    'Corn tortillas',
    'Dried chiles',
    'Frozen peas',
    'Lime',
    'Peanuts',
    'Rice vinegar',
    'Sesame oil',
    'Soy sauce',
  ]) {
    await expect(
      page.getByRole('img', { name: `${name} image placeholder` })
    ).toHaveCount(0);
  }
});

test('starts an ingredient page afresh when search opens another ingredient', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('link', { name: 'Butter', exact: true }).click();
  await page.getByRole('button', { name: 'Add to shopping list' }).click();
  await expect(
    page.getByRole('button', { name: 'Added to shopping list' })
  ).toBeDisabled();

  await page
    .getByRole('search', { name: 'Global search' })
    .getByRole('combobox', { name: 'Global search' })
    .fill('Eggs');
  await page
    .getByRole('listbox', { name: 'Search suggestions' })
    .locator('a[href*="/ingredients/"]')
    .filter({ hasText: 'Eggs' })
    .first()
    .click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Eggs' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Add to shopping list' })
  ).toBeEnabled();
});

test('links ingredient locations to location details', async ({ page }) => {
  await navigateToKitchenPage(page, 'Ingredients');

  const flour = page.getByRole('article').filter({
    has: page.getByRole('link', { name: 'Flour', exact: true }),
  });
  await flour.getByRole('link', { name: 'Pantry', exact: true }).click();

  await expect(page).toHaveURL(/\/locations\/location-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Pantry' })
  ).toBeVisible();
});

test('adds starter previews without replacing a customized ingredient image', async ({
  page,
}) => {
  await page.route(
    /https:\/\/(commons\.wikimedia\.org|example\.com)\/.*/,
    async (route) => {
      await route.fulfill({
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>',
        contentType: 'image/svg+xml',
      });
    }
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('wintermuted-inventory');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(
            ['ingredients', 'metadata'],
            'readwrite'
          );
          const ingredients = transaction.objectStore('ingredients');
          const allIngredientsRequest = ingredients.getAll();
          allIngredientsRequest.onerror = () =>
            reject(allIngredientsRequest.error);
          allIngredientsRequest.onsuccess = () => {
            const butter = allIngredientsRequest.result.find(
              (ingredient) => ingredient.normalizedName === 'butter'
            );
            const eggs = allIngredientsRequest.result.find(
              (ingredient) => ingredient.normalizedName === 'eggs'
            );
            if (!butter || !eggs) {
              reject(new Error('Starter ingredients were not found.'));
              return;
            }
            ingredients.put({
              ...butter,
              imageUrl: 'https://example.com/custom-butter.jpg',
            });
            ingredients.put({ ...eggs, imageUrl: null });
            transaction
              .objectStore('metadata')
              .put({ key: 'starter-catalog-version', value: '13' });
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        };
      })
  );

  await page.reload();
  await navigateToKitchenPage(page, 'Ingredients');
  await expect(
    page.getByRole('img', { name: 'Butter preview' })
  ).toHaveAttribute('src', 'https://example.com/custom-butter.jpg');
  await expect(page.getByRole('img', { name: 'Eggs preview' })).toHaveAttribute(
    'src',
    /Special:FilePath\/Egg-3506222_1920\.jpg\?width=800$/
  );
});

test('includes baseline leftovers by default', async ({ page }) => {
  await navigateToKitchenPage(page, 'Leftovers');

  const fridge = page.getByRole('region', { name: 'In the fridge' });
  await expect(
    fridge.getByRole('heading', { name: 'Garlic Butter Rice' })
  ).toBeVisible();
  await expect(fridge.getByText('2 servings')).toBeVisible();
  await expect(
    fridge.getByRole('img', {
      name: 'Garlic Butter Rice image placeholder',
    })
  ).toBeVisible();

  const freezer = page.getByRole('region', { name: 'In the freezer' });
  await expect(
    freezer.getByRole('heading', { name: 'Vegetable Soup' })
  ).toBeVisible();
  await expect(freezer.getByText('3 servings')).toBeVisible();
  await expect(
    freezer.getByRole('heading', { name: 'Easy Butter Cookies' })
  ).toBeVisible();
  await expect(freezer.getByText('6 portions')).toBeVisible();
});

test('searches leftovers across dish and storage details', async ({ page }) => {
  await navigateToKitchenPage(page, 'Leftovers');
  const search = page.getByRole('searchbox', { name: 'Search leftovers' });

  await search.fill('cookies');
  await expect(
    page.getByRole('heading', { name: 'Easy Butter Cookies' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Garlic Butter Rice' })
  ).toHaveCount(0);
  await expect(
    page
      .getByRole('region', { name: 'In the freezer' })
      .getByText('1', { exact: true })
  ).toBeVisible();

  await search.fill('fridge');
  await expect(
    page.getByRole('heading', { name: 'Garlic Butter Rice' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Vegetable Soup' })
  ).toHaveCount(0);

  await search.fill('not stored here');
  await expect(page.getByText('No matching leftovers')).toHaveCount(2);
});

test('shows an error when a leftover cannot be deleted', async ({ page }) => {
  await navigateToKitchenPage(page, 'Leftovers');
  // Stands in for a full disk: every write to the browser database fails.
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      this: IDBDatabase,
      ...args: Parameters<IDBDatabase['transaction']>
    ) {
      if (args[1] === 'readwrite') {
        throw new DOMException('The disk is full.', 'QuotaExceededError');
      }
      return Reflect.apply(transaction, this, args);
    };
  });

  page.once('dialog', (confirmation) => confirmation.accept());
  await page.getByRole('button', { name: 'Delete Garlic Butter Rice' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Unable to delete leftovers.'
  );
  await expect(
    page.getByRole('heading', { name: 'Garlic Butter Rice' })
  ).toBeVisible();
});

test('switches all leftovers between image grid and list layouts', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Leftovers');
  const options = page.getByRole('group', { name: 'Leftover view options' });
  const riceCard = page
    .getByRole('article')
    .filter({ hasText: 'Garlic Butter Rice' });
  const cookieCard = page
    .getByRole('article')
    .filter({ hasText: 'Easy Butter Cookies' });

  await expect(
    options.getByRole('button', { name: 'Grid view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    riceCard.getByRole('img', {
      name: 'Garlic Butter Rice image placeholder',
    })
  ).toBeVisible();
  await expect(
    cookieCard.getByRole('img', {
      name: 'Easy Butter Cookies image placeholder',
    })
  ).toBeVisible();
  await expect(
    riceCard
      .getByRole('img')
      .evaluate((image) => image.getBoundingClientRect().height)
  ).resolves.toBe(144);

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(
    options.getByRole('button', { name: 'List view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    riceCard
      .getByRole('img')
      .evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
  await expect(
    cookieCard
      .getByRole('img')
      .evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
});

test('links leftover storage sections to location details', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Leftovers');

  await page.getByRole('link', { name: 'In the fridge' }).click();
  await expect(page).toHaveURL(/\/locations\/location-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Fridge' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Ingredients \(\d+\)/ })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Tools \(\d+\)/ })
  ).toBeVisible();
  const locationOptions = page.getByRole('group', {
    name: 'Location inventory view options',
  });
  const butter = page.getByRole('listitem').filter({
    has: page.getByRole('link', { name: 'Butter', exact: true }),
  });
  const rice = page.getByRole('listitem').filter({
    has: page.getByRole('link', { name: 'Garlic Butter Rice', exact: true }),
  });
  await expect(
    locationOptions.getByRole('button', { name: 'Grid view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    butter.getByRole('img', { name: 'Butter preview' })
  ).toBeVisible();
  await expect(
    rice.getByRole('img', {
      name: 'Garlic Butter Rice image placeholder',
    })
  ).toBeVisible();
  await locationOptions.getByRole('button', { name: 'List view' }).click();
  await expect(
    locationOptions.getByRole('button', { name: 'List view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    butter
      .getByRole('img')
      .evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
  await expect(
    rice
      .getByRole('img')
      .evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
  await page
    .getByRole('link', { name: 'Garlic Butter Rice', exact: true })
    .click();
  await expect(page).toHaveURL(/\/leftovers\/leftover-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Garlic Butter Rice' })
  ).toBeVisible();
  await page
    .getByRole('definition')
    .getByRole('link', { name: 'Fridge', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Fridge' })
  ).toBeVisible();

  await navigateToKitchenPage(page, 'Leftovers');
  await page.getByRole('link', { name: 'In the freezer' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Freezer' })
  ).toBeVisible();
  const leftovers = page.getByRole('heading', { name: 'Leftovers (2)' });
  await expect(leftovers).toBeVisible();
  const leftoversSection = leftovers.locator('..');
  await expect(leftoversSection).toContainText('Easy Butter Cookies');
  await expect(leftoversSection).toContainText('6 portions');
  await expect(leftoversSection).toContainText('Vegetable Soup');
  await expect(leftoversSection).toContainText('3 servings');
  await leftoversSection
    .getByRole('link', { name: 'Vegetable Soup', exact: true })
    .click();
  await expect(page).toHaveURL(/\/leftovers\/leftover-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vegetable Soup' })
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumb' })
  ).toContainText('LeftoversFreezerVegetable Soup');
  await expect(page.getByText('3 servings', { exact: true })).toBeVisible();
  await page
    .getByRole('definition')
    .getByRole('link', { name: 'Freezer', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Freezer' })
  ).toBeVisible();
});

test('adds and edits leftover preview images with a fallback', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Leftovers');
  await page.getByRole('button', { name: 'Add leftovers' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add leftovers' });
  const imageUrl = new URL('/icon.svg', page.url()).href;
  await dialog.getByLabel('Dish name').fill('Illustrated curry');
  await dialog.getByLabel('Preview image URL').fill(imageUrl);
  await dialog.getByRole('button', { name: 'Add leftovers' }).click();

  await expect(
    page.getByRole('img', { name: 'Illustrated curry preview' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Edit Illustrated curry' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit leftovers' });
  await expect(editDialog.getByLabel('Preview image URL')).toHaveValue(
    imageUrl
  );
  await editDialog
    .getByLabel('Preview image URL')
    .fill(new URL('/missing-leftover-image.jpg', page.url()).href);
  await editDialog.getByRole('button', { name: 'Update' }).click();
  await expect(
    page.getByRole('img', {
      name: 'Illustrated curry image placeholder',
    })
  ).toBeVisible();
});

// Each tab keeps the records it loaded, so another tab can delete the recipe or
// leftover that one is editing.
test('refuses to save a recipe or leftover deleted in another tab', async ({
  page,
  context,
}) => {
  await page.goto('/recipes/recipe-starter-vegetable-fried-rice/edit');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Edit recipe' })
  ).toBeVisible();
  const otherTab = await context.newPage();
  await otherTab.goto('/');
  await navigateToMyRecipes(otherTab);
  const recipes = otherTab.getByRole('tabpanel', { name: /All recipes/ });
  const deletedRecipe = recipes.getByRole('heading', {
    name: 'Chinese Vegetable Fried Rice',
  });
  otherTab.once('dialog', (confirmation) => confirmation.accept());
  await recipes
    .getByRole('button', {
      name: 'Delete Chinese Vegetable Fried Rice',
      exact: true,
    })
    .click();
  await expect(deletedRecipe).toHaveCount(0);

  await page.getByRole('button', { name: 'Update recipe' }).click();
  await expect(page.getByRole('alert')).toHaveText('Recipe not found.');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Edit recipe' })
  ).toBeVisible();
  await otherTab.reload();
  await expect(
    otherTab.getByRole('heading', { name: 'My Recipes', level: 1 })
  ).toBeVisible();
  await expect(deletedRecipe).toHaveCount(0);

  await navigateToKitchenPage(page, 'Leftovers');
  await page.getByRole('button', { name: 'Edit Garlic Butter Rice' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit leftovers' });
  await navigateToKitchenPage(otherTab, 'Leftovers');
  const deletedLeftover = otherTab.getByRole('heading', {
    name: 'Garlic Butter Rice',
  });
  otherTab.once('dialog', (confirmation) => confirmation.accept());
  await otherTab
    .getByRole('button', { name: 'Delete Garlic Butter Rice' })
    .click();
  await expect(deletedLeftover).toHaveCount(0);

  await editDialog.getByRole('button', { name: 'Update' }).click();
  await expect(editDialog.getByRole('alert')).toHaveText('Leftover not found.');
  await otherTab.reload();
  await expect(
    otherTab.getByRole('heading', { name: 'Leftovers', level: 1 })
  ).toBeVisible();
  await expect(deletedLeftover).toHaveCount(0);
});

test('edits every leftover field inline from its detail page', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Leftovers');
  await page.getByRole('link', { name: 'Vegetable Soup', exact: true }).click();
  await page.getByRole('button', { name: 'Edit leftover' }).click();

  const details = page.getByRole('region', { name: 'Leftover details' });
  await expect(
    details.getByRole('heading', { name: 'Leftover details' })
  ).toHaveCount(0);
  await expect(details.getByLabel('Dish name')).toHaveValue('Vegetable Soup');
  await expect(details.getByLabel('Preview image URL')).toBeEditable();
  await expect(details.getByLabel('Stored in')).toHaveValue('freezer');
  await expect(details.getByLabel('Quantity', { exact: true })).toHaveValue(
    '3'
  );
  await expect(details.getByLabel('Unit', { exact: true })).toHaveValue(
    'servings'
  );
  await expect(details.getByLabel('Cooked on')).toBeEditable();
  await expect(details.getByLabel('Eat by')).toBeEditable();
  await expect(
    details.getByLabel('Defrost time required (minutes)')
  ).toBeEditable();
  await expect(details.getByLabel('Container')).toBeEditable();
  const summaryFieldBoxes = await Promise.all(
    ['Stored in', 'Container', 'Quantity'].map((label) =>
      details.getByLabel(label, { exact: true }).boundingBox()
    )
  );
  expect(summaryFieldBoxes.every((box) => box !== null)).toBe(true);
  const summaryFieldYPositions = summaryFieldBoxes.map((box) => box?.y ?? 0);
  expect(
    Math.max(...summaryFieldYPositions) - Math.min(...summaryFieldYPositions)
  ).toBeLessThanOrEqual(4);
  const [cookedOnBox, eatByBox] = await Promise.all([
    details.getByLabel('Cooked on').boundingBox(),
    details.getByLabel('Eat by').boundingBox(),
  ]);
  expect(cookedOnBox).not.toBeNull();
  expect(eatByBox).not.toBeNull();
  expect(
    Math.abs((cookedOnBox?.y ?? 0) - (eatByBox?.y ?? 0))
  ).toBeLessThanOrEqual(4);

  const imageUrl = new URL('/icon.svg', page.url()).href;
  await details.getByLabel('Dish name').fill('Vegetable Soup Deluxe');
  await details.getByLabel('Preview image URL').fill(imageUrl);
  await details.getByLabel('Quantity', { exact: true }).fill('4');
  await details.getByLabel('Unit', { exact: true }).fill('bowls');
  await details.getByLabel('Cooked on').fill('2026-08-20');
  await details.getByLabel('Eat by').fill('2026-10-20');
  await details.getByLabel('Defrost time required (minutes)').fill('300');
  await details.getByRole('button', { name: 'Save changes' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Vegetable Soup Deluxe' })
  ).toBeVisible();
  await expect(page.getByText('4 bowls', { exact: true })).toBeVisible();
  await expect(page.getByText('5 hr', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Vegetable Soup Deluxe preview' })
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vegetable Soup Deluxe' })
  ).toBeVisible();
  await expect(
    page.getByText('October 20, 2026', { exact: true })
  ).toBeVisible();
  await expect(page.getByText(imageUrl, { exact: true })).toBeVisible();
});

test('navigates detail breadcrumbs and edits items at stable deep links', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('link', { name: 'Butter', exact: true }).click();
  const ingredientBreadcrumb = page.getByRole('navigation', {
    name: 'Breadcrumb',
  });
  await expect(ingredientBreadcrumb).toContainText('IngredientsFridgeButter');
  await expect(
    ingredientBreadcrumb.getByRole('link', { name: 'Fridge', exact: true })
  ).toHaveAttribute('href', /\/locations\/location-/);
  const [ingredientImageBox, ingredientDetailsBox] = await Promise.all([
    page.getByRole('img', { name: 'Butter preview' }).boundingBox(),
    page.getByRole('heading', { name: 'Inventory details' }).boundingBox(),
  ]);
  expect(ingredientImageBox).not.toBeNull();
  expect(ingredientDetailsBox).not.toBeNull();
  const ingredientDetailGutter =
    (ingredientDetailsBox?.x ?? 0) -
    ((ingredientImageBox?.x ?? 0) + (ingredientImageBox?.width ?? 0));
  expect(ingredientDetailGutter).toBeGreaterThanOrEqual(24);
  await expect(page.getByText('Available ingredient')).toHaveCount(0);
  await expect(page.getByText('Stored in Fridge.')).toHaveCount(0);
  const [ingredientTitleBox, updateQuantityBox] = await Promise.all([
    page.getByRole('heading', { level: 1, name: 'Butter' }).boundingBox(),
    page.getByRole('button', { name: 'Update quantity' }).boundingBox(),
  ]);
  expect(ingredientTitleBox).not.toBeNull();
  expect(updateQuantityBox).not.toBeNull();
  expect(
    Math.abs((ingredientTitleBox?.y ?? 0) - (updateQuantityBox?.y ?? 0))
  ).toBeLessThanOrEqual(8);
  await page.getByRole('button', { name: 'Add to shopping list' }).click();
  await expect(
    page.getByRole('button', { name: 'Added to shopping list' })
  ).toBeDisabled();
  await page.getByRole('link', { name: 'Meal plan' }).click();
  await page.getByRole('tab', { name: /Shopping list/ }).click();
  const shoppingList = page
    .getByRole('heading', { name: 'Shopping list' })
    .locator('../../..');
  await expect(shoppingList).toContainText('Butter');
  await page.goBack();
  await page.getByRole('button', { name: 'Update quantity' }).click();
  const quantityDialog = page.getByRole('dialog', {
    name: 'Update Butter quantity',
  });
  await expect(quantityDialog).toBeVisible();
  await expect(quantityDialog.getByLabel('Name')).toHaveCount(0);
  await quantityDialog.getByLabel('Total quantity').fill('4');
  await quantityDialog.getByLabel('Quantity remaining').fill('3');
  await quantityDialog.getByRole('button', { name: 'Save quantity' }).click();
  await expect(quantityDialog).toBeHidden();
  await expect(page.getByText('3 of 4 g remaining')).toBeVisible();
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  const ingredientId = new URL(page.url()).pathname.split('/')[2];
  await page.getByLabel('Tags').fill('dairy, favorite');
  await page.getByLabel('Location').selectOption({ label: 'Freezer' });
  await page.getByLabel('Defrost time required (minutes)').fill('20');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/ingredients/${ingredientId}$`));
  await expect(page.getByText('dairy, favorite')).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: '20 min' })
  ).toBeVisible();

  await navigateToKitchenPage(page, 'Tools');
  await page
    .getByRole('link', { name: 'Food storage container', exact: true })
    .click();
  const toolBreadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(toolBreadcrumb).toContainText(
    'ToolsCabinetFood storage container'
  );
  await expect(
    toolBreadcrumb.getByRole('link', { name: 'Cabinet', exact: true })
  ).toHaveAttribute('href', /\/locations\/location-/);
  await page.getByRole('link', { name: 'Edit tool' }).click();
  await expect(toolBreadcrumb).toContainText(
    'ToolsCabinetFood storage containerEdit'
  );
  const toolId = new URL(page.url()).pathname.split('/')[2];
  await page
    .getByRole('spinbutton', { name: 'Capacity', exact: true })
    .fill('2.5');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/tools/${toolId}$`));
  await expect(page.getByText('2.5 L')).toBeVisible();

  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('link', { name: 'Counter', exact: true }).click();
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumb' })
  ).toContainText('LocationsCounter');
  await page.getByRole('link', { name: 'Edit location' }).click();
  const locationId = new URL(page.url()).pathname.split('/')[2];
  await page.getByLabel('Room', { exact: true }).fill('Main kitchen');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/locations/${locationId}$`));
  await expect(page.getByText('Main kitchen')).toBeVisible();

  await navigateToMyRecipes(page);
  await page
    .getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
    .click();
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumb' })
  ).toContainText('RecipesButter-Fried Eggs');
  await page.getByRole('link', { name: 'Edit recipe' }).click();
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumb' })
  ).toContainText('RecipesButter-Fried EggsEdit');
  const recipeEditUrl = page.url();
  await page.reload();
  await expect(page).toHaveURL(recipeEditUrl);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Edit recipe' })
  ).toBeVisible();
});

test('adds custom catalog items from a modal', async ({ page }) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await expect(page.getByLabel('Name')).toBeHidden();
  await expect(
    page.getByRole('checkbox', { name: 'Milk', exact: true })
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add ingredient' });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('tab', { name: 'Ingredient catalog' })
  ).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByLabel('Name')).toBeHidden();
  await dialog.getByRole('link', { name: 'Milk', exact: true }).click();
  await expect(page).toHaveURL(/\/ingredients\/ingredient-/);
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumb' })
  ).toContainText('IngredientsDairyMilk');
  await expect(
    page.getByRole('button', { name: 'Add to kitchen' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Add to shopping list' })
  ).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Ingredients', exact: true })
    .click();
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Add Milk to kitchen' }).click();
  await expect(dialog.getByText('Milk', { exact: true })).toBeHidden();
  await expect(
    page.getByRole('checkbox', { name: 'Milk', exact: true })
  ).toBeChecked();

  await dialog.getByRole('tab', { name: 'Custom ingredient' }).click();
  await expect(
    dialog.getByRole('tab', { name: 'Custom ingredient' })
  ).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByLabel('Name')).toBeFocused();
  await dialog.getByLabel('Name').fill('Tomato');
  await expect(
    dialog.getByLabel('Category').getByRole('option', { name: 'Produce' })
  ).toHaveCount(1);
  await dialog
    .getByLabel('Category')
    .selectOption({ label: 'Add a custom category...' });
  await dialog
    .getByLabel('Custom category', { exact: true })
    .fill('Nightshades');
  await expect(
    dialog.getByLabel('Location').getByRole('option', { name: 'Fridge' })
  ).toHaveCount(1);
  await dialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await dialog
    .getByLabel('Custom location', { exact: true })
    .fill('Root cellar');
  await expect(dialog.getByRole('radio', { name: 'Metric' })).toBeChecked();
  await dialog
    .getByRole('combobox', { name: 'Unit', exact: true })
    .selectOption('kg');
  await dialog.getByLabel('Total quantity').fill('5');
  await dialog.getByLabel('Quantity remaining').fill('4');
  await dialog.getByLabel('Tags').fill('fresh');
  await dialog.getByLabel('Tags').press('Enter');
  await expect(dialog.getByText('fresh', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Add ingredient' }).click();

  await expect(dialog).toBeHidden();
  const tomato = page.getByRole('checkbox', { name: 'Tomato', exact: true });
  await expect(tomato).toBeVisible();
  await expect(tomato.locator('..')).toContainText('Nightshades');
  await expect(tomato.locator('..')).toContainText('Root cellar');
  await expect(tomato.locator('..')).toContainText('fresh');
  await expect(tomato.locator('..')).toContainText('4 of 5 kg remaining');
});

test('creates a new location only when the tool stored there is added', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Tools');
  await page.getByRole('button', { name: 'Add tool' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a custom tool' });
  await dialog.getByLabel('Name').fill('Pasta roller');
  await dialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await dialog
    .getByLabel('Custom location', { exact: true })
    .fill('Hanging rack');
  await dialog
    .getByLabel('Preview image URL')
    .fill('ftp://example.com/pasta-roller.png');
  await dialog.getByRole('button', { name: 'Add tool' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Preview image URL must use HTTP or HTTPS.'
  );

  await page.reload();
  await navigateToKitchenPage(page, 'Locations');
  const deleteHangingRack = page.getByRole('button', {
    name: 'Delete Hanging rack',
  });
  await expect(deleteHangingRack).toHaveCount(0);

  await navigateToKitchenPage(page, 'Tools');
  await page.getByRole('button', { name: 'Add tool' }).click();
  await dialog.getByLabel('Name').fill('Pasta roller');
  await dialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await dialog
    .getByLabel('Custom location', { exact: true })
    .fill('Hanging rack');
  await dialog.getByRole('button', { name: 'Add tool' }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await navigateToKitchenPage(page, 'Locations');
  await expect(deleteHangingRack).toBeVisible();
});

test('switches ingredient layouts and groups either view by category', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  const options = page.getByRole('group', { name: 'Ingredient view options' });

  await expect(
    options.getByRole('button', { name: 'Grid view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(options.getByLabel('Group by')).toHaveValue('none');
  await expect(
    options.getByRole('button', { name: 'Grouped sections' })
  ).toHaveCount(0);
  await options.getByLabel('Group by').selectOption('category');
  await expect(
    options.getByRole('button', { name: 'Grouped sections' })
  ).toBeVisible();
  const bakingGroup = page.getByRole('region', { name: 'Baking' });
  await expect(bakingGroup).toBeVisible();
  await expect(
    bakingGroup.getByRole('checkbox', { name: 'Flour', exact: true })
  ).toBeVisible();
  await expect(
    bakingGroup.getByRole('heading', { name: 'Baking' }).locator('..')
  ).toContainText('2');

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(
    options.getByRole('button', { name: 'List view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Produce' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Produce' })
      .getByRole('checkbox', { name: 'Garlic', exact: true })
  ).toBeVisible();

  await options.getByRole('button', { name: 'Tabs' }).click();
  const tabs = page.getByRole('tablist', {
    name: 'Ingredient category groups',
  });
  await expect(tabs.getByRole('tab', { name: 'All' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(tabs.getByRole('tab', { name: 'All' })).toContainText('10');
  await expect(tabs.getByRole('tab', { name: 'Produce' })).toContainText('2');
  await tabs.getByRole('tab', { name: 'Produce' }).click();
  await expect(tabs.getByRole('tab', { name: 'Produce' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  const panel = page.getByRole('tabpanel', { name: 'Produce' });
  await expect(
    panel.getByRole('checkbox', { name: 'Garlic', exact: true })
  ).toBeVisible();
  await expect(
    panel.getByRole('checkbox', { name: 'Flour', exact: true })
  ).toHaveCount(0);

  await tabs.getByRole('tab', { name: 'Produce' }).press('ArrowRight');
  await expect(tabs.getByRole('tab', { name: 'Spices' })).toHaveAttribute(
    'aria-selected',
    'true'
  );

  await options.getByLabel('Group by').selectOption('location');
  const locationTabs = page.getByRole('tablist', {
    name: 'Ingredient location groups',
  });
  await expect(locationTabs.getByRole('tab', { name: 'Fridge' })).toContainText(
    '4'
  );
  await locationTabs.getByRole('tab', { name: 'Pantry' }).click();
  await expect(
    page
      .getByRole('tabpanel', { name: 'Pantry' })
      .getByRole('checkbox', { name: 'Flour', exact: true })
  ).toBeVisible();

  await options.getByRole('button', { name: 'Grouped sections' }).click();
  await expect(page.getByRole('region', { name: 'Fridge' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Fridge' })
      .getByRole('checkbox', { name: 'Eggs', exact: true })
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Pantry' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Pantry' })
      .getByRole('checkbox', { name: 'Flour', exact: true })
  ).toBeVisible();
});

test('assigns tool locations and organizes tools by category or location', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Tools');
  const options = page.getByRole('group', { name: 'Tool view options' });

  await expect(
    options.getByRole('button', { name: 'Grid view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(options.getByLabel('Group by')).toHaveValue('none');

  await page.getByRole('button', { name: 'Add tool' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a custom tool' });
  await dialog.getByLabel('Name').fill('Immersion blender');
  await dialog.getByLabel('Category').selectOption('Appliances');
  await expect(
    dialog.getByLabel('Location').getByRole('option', { name: 'Cabinet' })
  ).toHaveCount(1);
  await dialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await dialog
    .getByLabel('Custom location', { exact: true })
    .fill('Tall cabinet');
  await dialog.getByRole('button', { name: 'Add tool' }).click();

  const blender = page.getByRole('checkbox', {
    name: 'Immersion blender',
    exact: true,
  });
  await expect(blender.locator('..')).toContainText('Tall cabinet');

  await options.getByLabel('Group by').selectOption('category');
  const applianceGroup = page.getByRole('region', { name: 'Appliances' });
  await expect(
    applianceGroup.getByRole('checkbox', {
      name: 'Immersion blender',
      exact: true,
    })
  ).toBeVisible();
  await expect(
    applianceGroup.getByRole('heading', { name: 'Appliances' }).locator('..')
  ).toContainText('3');

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(
    options.getByRole('button', { name: 'List view' })
  ).toHaveAttribute('aria-pressed', 'true');

  await options.getByLabel('Group by').selectOption('location');
  await options.getByRole('button', { name: 'Tabs' }).click();
  const locationTabs = page.getByRole('tablist', {
    name: 'Tool location groups',
  });
  await expect(
    locationTabs.getByRole('tab', { name: 'Tall cabinet' })
  ).toContainText('1');
  await locationTabs.getByRole('tab', { name: 'Tall cabinet' }).click();
  await expect(
    page
      .getByRole('tabpanel', { name: 'Tall cabinet' })
      .getByRole('checkbox', { name: 'Immersion blender', exact: true })
  ).toBeVisible();

  await page.reload();
  await expect(
    page
      .getByRole('checkbox', { name: 'Immersion blender', exact: true })
      .locator('..')
  ).toContainText('Tall cabinet');
});

test('manages locations, rooms, and assigned inventory', async ({ page }) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const ingredientDialog = page.getByRole('dialog', {
    name: 'Add ingredient',
  });
  await ingredientDialog
    .getByRole('tab', { name: 'Custom ingredient' })
    .click();
  await ingredientDialog.getByLabel('Name').fill('Cocoa powder');
  await ingredientDialog.getByLabel('Category').selectOption('Baking');
  await ingredientDialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await ingredientDialog
    .getByLabel('Custom location', { exact: true })
    .fill('Baking cabinet');
  await ingredientDialog
    .getByRole('button', { name: 'Add ingredient' })
    .click();

  await navigateToKitchenPage(page, 'Locations');
  await expect(
    page
      .getByRole('article')
      .filter({ hasText: 'Cabinet' })
      .getByText("Chef's knife", { exact: true })
  ).toBeVisible();
  const bakingCabinet = page
    .getByRole('article')
    .filter({ hasText: 'Baking cabinet' });
  await expect(
    bakingCabinet.getByText('Cocoa powder', { exact: true })
  ).toBeVisible();

  await bakingCabinet
    .getByRole('button', { name: 'Edit Baking cabinet' })
    .click();
  const editDialog = page.getByRole('dialog', { name: 'Edit location' });
  await editDialog.getByLabel('Location name').fill('Baking station');
  await editDialog
    .getByRole('combobox', { name: 'Room', exact: true })
    .selectOption('Kitchen');
  await editDialog.getByRole('button', { name: 'Save location' }).click();
  const bakingStation = page
    .getByRole('article')
    .filter({ hasText: 'Baking station' });
  await expect(
    bakingStation.getByText('Cocoa powder', { exact: true })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add location' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add location' });
  await addDialog.getByLabel('Location name').fill('Garage freezer');
  await addDialog
    .getByRole('combobox', { name: 'Room', exact: true })
    .selectOption('Garage');
  await addDialog.getByRole('button', { name: 'Save location' }).click();
  const garageFreezer = page
    .getByRole('article')
    .filter({ hasText: 'Garage freezer' });
  await expect(garageFreezer).toBeVisible();

  page.once('dialog', (confirmation) => confirmation.accept());
  await garageFreezer
    .getByRole('button', { name: 'Delete Garage freezer' })
    .click();
  await expect(garageFreezer).toHaveCount(0);

  page.once('dialog', (confirmation) => confirmation.accept());
  await bakingStation
    .getByRole('button', { name: 'Delete Baking station' })
    .click();
  await expect(page.getByRole('alert')).toHaveText(
    'Move 1 assigned item before deleting this location.'
  );

  await page.reload();
  await expect(
    page
      .getByRole('article')
      .filter({ hasText: 'Baking station' })
      .getByText('Cocoa powder', { exact: true })
  ).toBeVisible();
});

test('keeps an ingredient in a location renamed by case only', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const ingredientDialog = page.getByRole('dialog', {
    name: 'Add ingredient',
  });
  await ingredientDialog
    .getByRole('tab', { name: 'Custom ingredient' })
    .click();
  await ingredientDialog.getByLabel('Name').fill('Cocoa powder');
  await ingredientDialog.getByLabel('Category').selectOption('Baking');
  await ingredientDialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await ingredientDialog
    .getByLabel('Custom location', { exact: true })
    .fill('Spice rack');
  await ingredientDialog
    .getByRole('button', { name: 'Add ingredient' })
    .click();

  // A rename that changes only the case leaves the ingredient's stored
  // location as it was typed.
  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('button', { name: 'Edit Spice rack' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit location' });
  await editDialog.getByLabel('Location name').fill('Spice Rack');
  await editDialog.getByRole('button', { name: 'Save location' }).click();
  await expect(editDialog).toBeHidden();

  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('link', { name: 'Cocoa powder', exact: true }).click();
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Location')).toHaveValue('Spice Rack');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await navigateToKitchenPage(page, 'Locations');
  await expect(
    page
      .getByRole('article')
      .filter({ hasText: 'Spice Rack' })
      .getByText('Cocoa powder', { exact: true })
  ).toBeVisible();
});

test('keeps long inventory names inside location tiles', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  const longName =
    'ExtraLongIngredientNameWithoutNaturalBreaksABCDEFGHIJKLMNOPQRSTUVWXYZ';
  // 760px is within the mobile breakpoint, so navigate via the hamburger menu.
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page
    .getByRole('navigation', { name: 'Menu' })
    .getByRole('link', { name: 'Ingredients' })
    .click();
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Add ingredient',
  });
  await dialog.getByRole('tab', { name: 'Custom ingredient' }).click();
  await dialog.getByLabel('Name').fill(longName);
  await dialog.getByLabel('Category').selectOption('Pantry');
  await dialog.getByLabel('Location').selectOption('Pantry');
  await dialog.getByRole('button', { name: 'Add ingredient' }).click();

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page
    .getByRole('navigation', { name: 'Menu' })
    .getByRole('link', { name: 'Locations' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Locations', exact: true, level: 1 })
  ).toBeVisible();
  const pantryCard = page.getByRole('article').filter({ hasText: 'Pantry' });
  await expect(pantryCard.getByText(longName, { exact: true })).toBeVisible();
  await expect(
    pantryCard.evaluate((card) => {
      const cardRight = card.getBoundingClientRect().right;
      return (
        card.scrollWidth <= card.clientWidth &&
        [...card.querySelectorAll('li')].every(
          (item) => item.getBoundingClientRect().right <= cardRight
        )
      );
    })
  ).resolves.toBe(true);
});

test('spaces location tiles and switches to full-width list rows', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Locations');
  const options = page.getByRole('group', { name: 'Location view options' });
  await expect(
    options.getByRole('button', { name: 'Grid view' })
  ).toHaveAttribute('aria-pressed', 'true');
  const kitchen = page.getByRole('region', { name: 'Kitchen' });
  await expect(
    kitchen.evaluate((region) => {
      const grid = region.querySelector('[class*="locationGrid"]');
      if (!grid) {
        throw new Error('Location grid was not rendered.');
      }
      const cards = [...grid.querySelectorAll('article')];
      const first = cards[0].getBoundingClientRect();
      const second = cards[1].getBoundingClientRect();
      return {
        gap: getComputedStyle(grid).gap,
        horizontalGutter: second.left - first.right,
      };
    })
  ).resolves.toEqual({ gap: '16px', horizontalGutter: 16 });

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(
    options.getByRole('button', { name: 'List view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    kitchen.evaluate((region) => {
      const grid = region.querySelector('[class*="locationGrid"]');
      if (!grid) {
        throw new Error('Location grid was not rendered.');
      }
      const gridWidth = grid.getBoundingClientRect().width;
      return [...grid.querySelectorAll('article')].every(
        (card) => Math.abs(card.getBoundingClientRect().width - gridWidth) < 1
      );
    })
  ).resolves.toBe(true);
});

test('links location card ingredients and tools to their details', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Locations');
  const fridge = page.getByRole('article').filter({ hasText: 'Fridge' });
  await fridge.getByRole('link', { name: 'Butter', exact: true }).click();
  await expect(page).toHaveURL(/\/ingredients\/ingredient-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Butter' })
  ).toBeVisible();

  await navigateToKitchenPage(page, 'Locations');
  await page
    .getByRole('group', { name: 'Location view options' })
    .getByRole('button', { name: 'List view' })
    .click();
  const cabinet = page.getByRole('article').filter({ hasText: 'Cabinet' });
  await cabinet
    .getByRole('link', { name: "Chef's knife", exact: true })
    .click();
  await expect(page).toHaveURL(/\/tools\/tool-/);
  await expect(
    page.getByRole('heading', { level: 1, name: "Chef's knife" })
  ).toBeVisible();
});

test('links cooking tool locations to combined location details', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Tools');
  const knife = page.getByRole('article').filter({ hasText: "Chef's knife" });
  await knife.getByRole('link', { name: "Chef's knife", exact: true }).click();
  await page.getByRole('link', { name: 'Edit tool' }).click();
  await page.getByLabel('Location').selectOption('Fridge');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(/\/tools\/[^/]+$/);

  await navigateToKitchenPage(page, 'Tools');
  await page
    .getByRole('article')
    .filter({ hasText: "Chef's knife" })
    .getByRole('link', { name: 'Fridge', exact: true })
    .click();

  await expect(page).toHaveURL(/\/locations\/location-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Fridge' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Ingredients \(\d+\)/ })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Butter', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Tools \(\d+\)/ })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: "Chef's knife", exact: true })
  ).toBeVisible();
});

test('filters location ingredients and tools by category', async ({ page }) => {
  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('link', { name: 'Fridge', exact: true }).click();

  const ingredientTabs = page.getByRole('tablist', {
    name: 'Ingredient categories',
  });
  await expect(
    ingredientTabs.getByRole('tab', { name: 'All 12' })
  ).toHaveAttribute('aria-selected', 'true');
  await ingredientTabs.getByRole('tab', { name: 'Dairy 3' }).click();
  await expect(
    page.getByRole('heading', { name: 'Ingredients (3)' })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Butter', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Garlic', exact: true })
  ).toHaveCount(0);

  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('link', { name: 'Cabinet', exact: true }).click();
  const toolTabs = page.getByRole('tablist', { name: 'Tool categories' });
  await expect(toolTabs.getByRole('tab', { name: 'All 8' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await toolTabs.getByRole('tab', { name: 'Cookware 4' }).click();
  await expect(page.getByRole('heading', { name: 'Tools (4)' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Frying pan', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: "Chef's knife", exact: true })
  ).toHaveCount(0);
  await toolTabs.getByRole('tab', { name: 'Cookware 4' }).press('Home');
  await expect(toolTabs.getByRole('tab', { name: 'All 8' })).toBeFocused();
  await expect(toolTabs.getByRole('tab', { name: 'All 8' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
});

test('searches locations across names, rooms, and stored items', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Locations');
  const search = page.getByRole('searchbox', { name: 'Search locations' });

  await search.fill('Butter');
  await expect(
    page.getByRole('link', { name: 'Fridge', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Cabinet', exact: true })
  ).toHaveCount(0);

  await search.fill("Chef's knife");
  await expect(
    page.getByRole('link', { name: 'Cabinet', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Fridge', exact: true })
  ).toHaveCount(0);

  await search.fill('not a location');
  await expect(
    page.getByRole('heading', { name: 'No matching locations' })
  ).toBeVisible();
});

test('opens stable ingredient, tool, and location detail links', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  const butterCheckbox = page.getByRole('checkbox', { name: 'Butter' });
  await expect(butterCheckbox).not.toBeChecked();
  await page.getByRole('link', { name: 'Butter', exact: true }).click();
  await expect(page).toHaveURL(/\/ingredients\/ingredient-/);
  await expect(
    page.getByRole('heading', { name: 'Butter', exact: true })
  ).toBeVisible();
  await expect(page.getByText('Dairy', { exact: true })).toBeVisible();
  const ingredientUrl = page.url();
  await page.reload();
  await expect(page).toHaveURL(ingredientUrl);
  await expect(
    page.getByRole('heading', { name: 'Butter', exact: true })
  ).toBeVisible();

  await page
    .locator('dl')
    .getByRole('link', { name: 'Fridge', exact: true })
    .click();
  await expect(page).toHaveURL(/\/locations\/location-/);
  await expect(
    page.getByRole('heading', { name: 'Fridge', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Butter', exact: true })
  ).toBeVisible();

  await navigateToKitchenPage(page, 'Ingredients');
  await expect(
    page.getByRole('checkbox', { name: 'Butter' })
  ).not.toBeChecked();
  await navigateToKitchenPage(page, 'Tools');
  await page
    .getByRole('link', { name: 'Food storage container', exact: true })
    .click();
  await expect(page).toHaveURL(/\/tools\/tool-/);
  await expect(
    page.getByRole('heading', {
      name: 'Food storage container',
      exact: true,
    })
  ).toBeVisible();
  await expect(page.getByText('1 L', { exact: true })).toBeVisible();

  await navigateToKitchenPage(page, 'Locations');
  await page.getByRole('link', { name: 'Cabinet', exact: true }).click();
  await expect(page).toHaveURL(/\/locations\/location-/);
  await expect(
    page.getByRole('heading', { name: 'Cabinet', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: "Chef's knife", exact: true })
  ).toBeVisible();

  await page.goto('/ingredients/not-a-real-ingredient');
  await expect(
    page.getByRole('heading', { name: 'Ingredient not found' })
  ).toBeVisible();
  await page.goto('/tools/not-a-real-tool');
  await expect(
    page.getByRole('heading', { name: 'Tool not found' })
  ).toBeVisible();
  await page.goto('/locations/not-a-real-location');
  await expect(
    page.getByRole('heading', { name: 'Location not found' })
  ).toBeVisible();
});

test('tracks total and remaining ingredient quantities', async ({ page }) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('button', { name: 'Edit quantity for Butter' }).click();

  const dialog = page.getByRole('dialog', { name: 'Edit Butter quantity' });
  await dialog.getByText('Imperial', { exact: true }).click();
  await expect(dialog.getByRole('radio', { name: 'Imperial' })).toBeChecked();
  await dialog
    .getByRole('combobox', { name: 'Unit', exact: true })
    .selectOption('lb');
  await dialog.getByLabel('Total quantity').fill('2');
  await dialog.getByLabel('Quantity remaining').fill('0.5');
  await dialog.getByRole('button', { name: 'Save quantity' }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('checkbox', { name: /^Butter/ }).locator('..')
  ).toContainText('0.5 of 2 lb remaining');

  await page.getByRole('button', { name: 'Edit quantity for Eggs' }).click();
  const eggsDialog = page.getByRole('dialog', {
    name: 'Edit Eggs quantity',
  });
  await expect(eggsDialog).toBeVisible();
  await eggsDialog.getByText('Count', { exact: true }).click();
  await expect(eggsDialog.getByRole('radio', { name: 'Count' })).toBeChecked();
  await expect(
    eggsDialog.getByRole('combobox', { name: 'Unit', exact: true })
  ).toHaveCount(0);
  await eggsDialog.getByLabel('Total quantity').fill('12');
  await eggsDialog.getByLabel('Quantity remaining').fill('6');
  await eggsDialog.getByText('Percentage', { exact: true }).click();
  await expect(
    eggsDialog.getByRole('radio', { name: 'Percentage' })
  ).toBeChecked();
  await expect(
    eggsDialog.getByRole('slider', { name: 'Percentage remaining' })
  ).toHaveValue('50');
  await expect(eggsDialog.getByText('Estimated: 6 units')).toBeVisible();
  await eggsDialog.getByRole('button', { name: 'Save quantity' }).click();

  await expect(eggsDialog).toBeHidden();
  await expect(
    page.getByRole('checkbox', { name: /^Eggs/ }).locator('..')
  ).toContainText('6 of 12 units remaining');
});

// The quantity dialog's segmented choices must show every label whole inside
// its own segment in the longer pseudo-locale text, at desktop and phone
// widths down to 320px, instead of running into the next segment.
for (const lng of ['en', 'en-XA', 'en-Arab']) {
  for (const width of [1280, 360, 320]) {
    test(`shows each quantity choice whole and apart in ${lng} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(`./ingredients?lng=${lng}`);
      const card = page.getByRole('article').filter({
        has: page.getByRole('link', { name: 'Butter', exact: true }),
      });
      // The card's buttons edit Butter's image and then its quantity.
      await card.getByRole('button').last().click();
      const dialog = page.getByRole('dialog');
      const groups = dialog
        .getByRole('group')
        .filter({ has: page.getByRole('radio') });
      await expect(groups).toHaveCount(2);

      for (const group of await groups.all()) {
        const problems = await group.evaluate((fieldset) => {
          const found: string[] = [];
          const segments = [...fieldset.querySelectorAll('label > span')];
          const options = segments[0]?.parentElement?.parentElement;
          if (!options || segments.length < 2) return ['no segments'];
          const area = options.getBoundingClientRect();
          const boxes = segments.map((segment) =>
            segment.getBoundingClientRect()
          );
          segments.forEach((segment, index) => {
            const name = segment.textContent ?? '';
            const box = boxes[index];
            if (
              box.left < area.left - 0.5 ||
              box.right > area.right + 0.5 ||
              box.top < area.top - 0.5 ||
              box.bottom > area.bottom + 0.5
            ) {
              found.push(`"${name}" runs outside its group`);
            }
            const text = document.createRange();
            text.selectNodeContents(segment);
            for (const rect of text.getClientRects()) {
              if (
                rect.width > 0 &&
                (rect.left < box.left - 0.5 || rect.right > box.right + 0.5)
              ) {
                found.push(`"${name}" runs outside its segment`);
                break;
              }
            }
            const node = segment.firstChild;
            for (const word of name.matchAll(/\S+/g)) {
              if (!node || word.index === undefined) break;
              const range = document.createRange();
              range.setStart(node, word.index);
              range.setEnd(node, word.index + word[0].length);
              const lines = new Set(
                [...range.getClientRects()]
                  .filter((rect) => rect.width > 0)
                  .map((rect) => Math.round(rect.top))
              );
              if (lines.size > 1) found.push(`"${name}" breaks inside a word`);
            }
            boxes.slice(index + 1).forEach((other, offset) => {
              if (
                Math.min(box.right, other.right) -
                  Math.max(box.left, other.left) >
                  0.5 &&
                Math.min(box.bottom, other.bottom) -
                  Math.max(box.top, other.top) >
                  0.5
              ) {
                found.push(
                  `"${name}" overlaps "${segments[index + offset + 1].textContent}"`
                );
              }
            });
          });
          return found;
        });
        expect(problems).toEqual([]);
      }
    });
  }
}

test('shows editable ingredient previews and tool placeholders', async ({
  page,
}) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await expect(page.getByRole('img', { name: 'Butter preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const addIngredientDialog = page.getByRole('dialog', {
    name: 'Add ingredient',
  });
  await addIngredientDialog
    .getByRole('tab', { name: 'Custom ingredient' })
    .click();
  await expect(
    addIngredientDialog.getByLabel('Preview image URL')
  ).toBeVisible();
  await addIngredientDialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Edit image for Butter' }).click();
  const ingredientDialog = page.getByRole('dialog', {
    name: 'Edit Butter preview image',
  });
  await ingredientDialog
    .getByLabel('Preview image URL')
    .fill(new URL('/icon.svg', page.url()).href);
  await ingredientDialog.getByRole('button', { name: 'Save image' }).click();
  const butterImage = page.getByRole('img', { name: 'Butter preview' });
  await expect(butterImage).toBeVisible();
  await expect
    .poll(() =>
      butterImage.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
      )
    )
    .toBe(true);

  await page
    .getByRole('group', { name: 'Ingredient view options' })
    .getByRole('button', { name: 'List view' })
    .click();
  await expect(
    butterImage.evaluate((image) => ({
      width: image.getBoundingClientRect().width,
      height: image.getBoundingClientRect().height,
    }))
  ).resolves.toEqual({ width: 144, height: 112 });
  await page.getByRole('link', { name: 'Butter', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Butter preview' })).toBeVisible();

  await navigateToKitchenPage(page, 'Tools');
  await expect(
    page.getByRole('img', { name: "Chef's knife image placeholder" })
  ).toBeVisible();
  await page
    .getByRole('button', { name: "Edit image for Chef's knife" })
    .click();
  const toolDialog = page.getByRole('dialog', {
    name: "Edit Chef's knife preview image",
  });
  await toolDialog
    .getByLabel('Preview image URL')
    .fill(new URL('/missing-tool-image.jpg', page.url()).href);
  await toolDialog.getByRole('button', { name: 'Save image' }).click();
  await expect(
    page.getByRole('img', { name: "Chef's knife image placeholder" })
  ).toBeVisible();
  await page.getByRole('link', { name: "Chef's knife", exact: true }).click();
  await expect(
    page.getByRole('img', { name: "Chef's knife image placeholder" })
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole('img', { name: "Chef's knife image placeholder" })
  ).toBeVisible();
});

test('tracks prepared dishes in the fridge and freezer', async ({ page }) => {
  await navigateToKitchenPage(page, 'Tools');
  await page
    .getByRole('checkbox', { name: 'Food storage container', exact: true })
    .check();
  await page
    .getByRole('button', { name: 'Edit capacity for Food storage container' })
    .click();
  const capacityDialog = page.getByRole('dialog', {
    name: 'Edit Food storage container capacity',
  });
  await capacityDialog
    .getByRole('spinbutton', { name: 'Capacity', exact: true })
    .fill('1.5');
  await capacityDialog.getByRole('button', { name: 'Save capacity' }).click();

  await navigateToKitchenPage(page, 'Leftovers');
  await expect(
    page.getByRole('heading', { name: 'Leftovers', exact: true })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add leftovers' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add leftovers' });
  await addDialog.getByLabel('Dish name').fill('Vegetable curry');
  await addDialog.getByLabel('Stored in').selectOption('fridge');
  await addDialog.getByLabel('Quantity').fill('3');
  await addDialog.getByLabel('Unit').selectOption('servings');
  await addDialog.getByLabel('Cooked on').fill('2026-08-20');
  await addDialog.getByLabel('Eat by').fill('2026-08-24');
  await addDialog
    .getByRole('combobox', { name: 'Container', exact: true })
    .selectOption({ label: '\u2068Food storage container\u2069 - 1.5 L' });
  await addDialog.getByRole('button', { name: 'Add leftovers' }).click();

  const fridge = page.getByRole('region', { name: 'In the fridge' });
  await expect(
    fridge.getByRole('heading', { name: 'Vegetable curry' })
  ).toBeVisible();
  await expect(fridge.getByText('3 servings')).toBeVisible();
  await expect(
    fridge.getByText('Cooked Aug 20, 2026 · Eat by Aug 24, 2026')
  ).toBeVisible();
  await expect(
    fridge.getByText('Container: Food storage container (1.5 L)')
  ).toBeVisible();

  await fridge.getByRole('button', { name: 'Edit Vegetable curry' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit leftovers' });
  await editDialog.getByLabel('Stored in').selectOption('freezer');
  await editDialog.getByLabel('Quantity').fill('2');
  await editDialog.getByLabel('Unit').selectOption('containers');
  await editDialog.getByLabel('Defrost time required (minutes)').fill('360');
  await expect(editDialog.getByLabel('Cooked on')).toHaveValue('2026-08-20');
  await editDialog.getByLabel('Eat by').fill('2026-08-25');
  await editDialog.getByRole('button', { name: 'Update' }).click();

  const freezer = page.getByRole('region', { name: 'In the freezer' });
  await expect(
    freezer.getByRole('heading', { name: 'Vegetable curry' })
  ).toBeVisible();
  await expect(freezer.getByText('2 containers')).toBeVisible();
  await expect(
    freezer.getByText('Cooked Aug 20, 2026 · Eat by Aug 25, 2026')
  ).toBeVisible();
  await expect(freezer.getByText('Defrost time: 6 hr')).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'In the freezer' })
      .getByText('2 containers')
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'In the freezer' })
      .getByText('Cooked Aug 20, 2026 · Eat by Aug 25, 2026')
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'In the freezer' })
      .getByText('Defrost time: 6 hr')
  ).toBeVisible();

  await page.getByRole('link', { name: 'Meal plan' }).click();
  const firstDinner = page
    .getByRole('region', { name: 'Seven day meal calendar' })
    .getByRole('article')
    .first()
    .getByRole('region', { name: 'Dinner' });
  await firstDinner.getByRole('button', { name: 'Add' }).click();
  const mealDialog = page.getByRole('dialog', { name: 'Add to Dinner' });
  await mealDialog
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Vegetable curry');
  await mealDialog.getByRole('button', { name: 'Add Vegetable curry' }).click();
  const allocationDialog = page.getByRole('dialog', {
    name: 'Vegetable curry',
  });
  await expect(
    allocationDialog.getByRole('button', { name: 'Container %' })
  ).toHaveAttribute('aria-pressed', 'true');
  const percentageSlider = allocationDialog.getByRole('slider', {
    name: 'Container percentage',
  });
  await percentageSlider.evaluate((slider) => {
    const input = slider as HTMLInputElement;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set;
    valueSetter?.call(input, '25');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(allocationDialog).toContainText('0.5 containers');
  await expect(allocationDialog).toContainText(
    '25% of Food storage container = 0.38 L of 1.5 L'
  );
  await allocationDialog.getByRole('button', { name: 'Portions' }).click();
  await allocationDialog.getByLabel('containers to use').fill('1');
  await expect(allocationDialog).toContainText(
    '50% of Food storage container = 0.75 L of 1.5 L'
  );
});

test('keeps recipe suggestions off the ingredients page', async ({ page }) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('checkbox', { name: 'Butter', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Garlic', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Rice', exact: true }).check();

  await expect(
    page.getByRole('region', { name: 'Recipes from your ingredients' })
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Ready to cook' })).toHaveCount(
    0
  );
});

test('classifies recipes and saves servings, tags, and ingredient amounts', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  await page.getByRole('link', { name: 'New recipe' }).click();
  await page.getByLabel('Recipe title').fill('Family omelet');
  await page
    .getByLabel('Category')
    .selectOption({ label: 'Add a custom category...' });
  await page.getByLabel('Custom category', { exact: true }).fill('Brunch');
  await page.getByLabel('Serves').fill('3');
  await page.getByLabel('Estimated cost per serving (USD)').fill('2.25');
  await expect(page.getByRole('status')).toContainText(
    'Estimated total for 3 servings: $6.75'
  );
  await page.getByLabel('Tags').fill('quick');
  await page.getByLabel('Tags').press('Enter');
  await page.getByLabel('Tags').fill('family');
  await page.getByLabel('Tags').press(',');
  await expect(page.getByText('quick', { exact: true })).toBeVisible();
  await expect(page.getByText('family', { exact: true })).toBeVisible();
  await page.getByLabel('Instructions').fill('Whisk the eggs\nCook and serve');

  const required = page.getByRole('group', {
    name: 'Required ingredients',
  });
  await required.getByLabel('Eggs', { exact: true }).check();
  await required.getByLabel('Eggs quantity').fill('6');
  await required.getByLabel('Eggs unit').fill('items');
  await required.getByLabel('Eggs estimated cost').fill('3');
  const optional = page.getByRole('group', {
    name: 'Optional ingredients',
  });
  await optional.getByLabel('Salt', { exact: true }).check();
  await optional.getByLabel('Salt quantity').fill('0.5');
  await optional.getByLabel('Salt unit').fill('tsp');
  await optional.getByLabel('Salt estimated cost').fill('0.25');
  await page.getByRole('button', { name: 'Save recipe' }).click();

  const recipeCard = page
    .getByRole('article')
    .filter({ hasText: 'Family omelet' });
  await expect(recipeCard).toContainText('Brunch · Serves 3');
  await expect(recipeCard).toContainText('quick · family');
  await recipeCard
    .getByRole('link', { name: 'Family omelet', exact: true })
    .click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Family omelet' })
  ).toBeVisible();
  await expect(page.getByText('Brunch', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Servings to make')).toHaveValue('3');
  await expect(page.getByText('$6.75 ($2.25 per serving)')).toBeVisible();
  const ingredients = page.getByRole('region', { name: 'Ingredients' });
  await expect(
    ingredients.getByRole('listitem', { name: 'Eggs (required)' })
  ).toContainText('Quantity6 itemsEstimated cost$3.00');
  await expect(
    ingredients.getByRole('listitem', { name: 'Salt (optional)' })
  ).toContainText('Quantity0.5 tspEstimated cost$0.25');
  await page.getByLabel('Servings to make').fill('6');
  await expect(page.getByText('$13.50 ($2.25 per serving)')).toBeVisible();
  await expect(
    ingredients.getByRole('listitem', { name: 'Eggs (required)' })
  ).toContainText('Quantity12 itemsEstimated cost$6.00');
  await expect(
    ingredients.getByRole('listitem', { name: 'Salt (optional)' })
  ).toContainText('Quantity1 tspEstimated cost$0.50');
  await expect(page.getByText('quick, family', { exact: true })).toBeVisible();

  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Ingredients' })
      .getByRole('listitem', { name: 'Eggs (required)' })
  ).toContainText('Quantity6 itemsEstimated cost$3.00');
  await expect(page.getByLabel('Servings to make')).toHaveValue('3');
});

test('searches recipes and groups tile or list views by category or tag', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  const options = page.getByRole('group', { name: 'Recipe view options' });
  await expect(
    options.getByRole('button', { name: 'Grid view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(options.getByLabel('Group by')).toHaveValue('none');
  await expect(
    options.getByRole('button', { name: 'Grouped sections' })
  ).toHaveCount(0);

  await page.getByLabel('Search recipes').fill('frying pan');
  await expect(
    page.getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Garlic Butter Rice', exact: true })
  ).toHaveCount(0);
  await expect(page.getByText('5 of 18 recipes')).toBeVisible();

  await page.getByLabel('Search recipes').fill('');
  await options.getByLabel('Group by').selectOption('category');
  const breakfast = page.getByRole('region', { name: 'Breakfast' });
  await expect(
    breakfast.getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
  ).toBeVisible();
  await expect(
    breakfast.getByRole('heading', { name: 'Breakfast' }).locator('..')
  ).toContainText('1');

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(
    options.getByRole('button', { name: 'List view' })
  ).toHaveAttribute('aria-pressed', 'true');
  await options.getByRole('button', { name: 'Tabs' }).click();
  const categoryTabs = page.getByRole('tablist', {
    name: 'Recipe category groups',
  });
  await expect(categoryTabs.getByRole('tab', { name: 'All' })).toContainText(
    '18'
  );
  await categoryTabs.getByRole('tab', { name: 'Breakfast' }).click();
  await categoryTabs
    .getByRole('tab', { name: 'Breakfast' })
    .press('ArrowRight');
  await expect(
    categoryTabs.getByRole('tab', { name: 'Brunch' })
  ).toHaveAttribute('aria-selected', 'true');

  await options.getByLabel('Group by').selectOption('tag');
  const tagTabs = page.getByRole('tablist', { name: 'Recipe tag groups' });
  await expect(tagTabs.getByRole('tab', { name: 'quick' })).toContainText('3');
  await tagTabs.getByRole('tab', { name: 'quick' }).click();
  const quickPanel = page.getByRole('tabpanel', { name: 'quick' });
  await expect(
    quickPanel.getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
  ).toBeVisible();
  await expect(
    quickPanel.getByRole('link', { name: 'Garlic Butter Rice', exact: true })
  ).toBeVisible();

  await page.getByLabel('Search recipes').fill('rice');
  await expect(
    quickPanel.getByRole('link', { name: 'Garlic Butter Rice', exact: true })
  ).toBeVisible();
  await expect(
    quickPanel.getByRole('link', { name: 'Butter-Fried Eggs', exact: true })
  ).toHaveCount(0);
});

test('shows starter preview images with broken-image fallback', async ({
  page,
}) => {
  await navigateToMyRecipes(page);
  const starterPreview = page.getByRole('img', {
    name: 'Butter-Fried Eggs preview',
  });
  await expect(starterPreview).toBeVisible();
  await expect
    .poll(() =>
      starterPreview.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth
      )
    )
    .toBeGreaterThan(0);

  await page.getByRole('link', { name: 'New recipe' }).click();
  const imageUrl = new URL('/icon.svg', page.url()).href;
  await page.getByLabel('Recipe title').fill('Illustrated soup');
  await page.getByLabel('Preview image URL').fill(imageUrl);
  await page.getByLabel('Instructions').fill('Serve warm');
  await page.getByRole('button', { name: 'Save recipe' }).click();

  const card = page
    .getByRole('article')
    .filter({ hasText: 'Illustrated soup' });
  const cardImage = card.getByRole('img', {
    name: 'Illustrated soup preview',
  });
  await expect(cardImage).toBeVisible();
  await expect
    .poll(() =>
      cardImage.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth
      )
    )
    .toBeGreaterThan(0);

  const listViewButton = page
    .getByRole('group', { name: 'Recipe view options' })
    .getByRole('button', { name: 'List view' });
  await listViewButton.click();
  await expect(listViewButton).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() =>
      cardImage.evaluate((image) => image.getBoundingClientRect().width)
    )
    .toBe(144);
  await card
    .getByRole('link', { name: 'Illustrated soup', exact: true })
    .click();
  await expect(
    page.getByRole('img', { name: 'Illustrated soup preview' })
  ).toBeVisible();

  await navigateToMyRecipes(page);
  await page
    .getByRole('article')
    .filter({ hasText: 'Illustrated soup' })
    .getByRole('link', { name: 'Edit' })
    .click();
  await page
    .getByLabel('Preview image URL')
    .fill(new URL('/missing-recipe-image.jpg', page.url()).href);
  await page.getByRole('button', { name: 'Update recipe' }).click();
  await expect(
    page.getByRole('img', {
      name: 'Illustrated soup image placeholder',
    })
  ).toBeVisible();
});

test('tracks inventory and makes a recipe cookable', async ({ page }) => {
  await navigateToKitchenPage(page, 'Ingredients');
  await page.getByRole('checkbox', { name: 'Flour', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Eggs', exact: true }).check();

  await navigateToKitchenPage(page, 'Tools');
  await page.getByRole('checkbox', { name: 'Frying pan', exact: true }).check();

  await navigateToMyRecipes(page);
  await expect(page.getByLabel('Recipe title')).toHaveCount(0);
  await page.getByRole('link', { name: 'New recipe' }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
  await page.getByLabel('Recipe title').fill('Simple pancakes');
  await page.getByLabel('Prep time (minutes)').fill('15');
  await page.getByLabel('Cook time (minutes)').fill('20');
  await page
    .getByLabel('Instructions')
    .fill('Mix ingredients\nCook in the pan');
  await page
    .getByRole('group', { name: 'Required ingredients' })
    .getByLabel('Flour')
    .check();
  await page
    .getByRole('group', { name: 'Required ingredients' })
    .getByLabel('Eggs')
    .check();
  await page
    .getByRole('group', { name: 'Required tools' })
    .getByLabel('Frying pan')
    .check();
  await page.getByRole('button', { name: 'Save recipe' }).click();

  const pancakeCard = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Simple pancakes' }),
  });
  await expect(
    pancakeCard.getByText(
      /Dinner · Serves 2 · 15 min prep · 20 min cook · 35 min total/
    )
  ).toBeVisible();
  await expect(
    pancakeCard.getByLabel('2 of 2 required ingredients available')
  ).toBeVisible();
  await expect(
    pancakeCard.getByLabel('1 of 1 required tools owned')
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Simple pancakes' })
  ).toBeVisible();
  await navigateToMyRecipes(page);
  await page
    .getByRole('tablist', { name: 'Recipe sections' })
    .getByRole('tab', { name: 'Ready to cook' })
    .click();
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toBeVisible();
  const timeType = page.getByLabel('Recipe time type');
  const maximumMinutes = page.getByLabel('Maximum minutes');
  await timeType.selectOption('prep');
  await maximumMinutes.fill('14');
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toHaveCount(0);
  await maximumMinutes.fill('15');
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toBeVisible();
  await timeType.selectOption('cook');
  await maximumMinutes.fill('19');
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toHaveCount(0);
  await maximumMinutes.fill('20');
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toBeVisible();
  await timeType.selectOption('total');
  await maximumMinutes.fill('34');
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toHaveCount(0);
  await maximumMinutes.fill('35');
  await expect(
    page.getByRole('link', { name: 'Simple pancakes', exact: true })
  ).toBeVisible();
});

test('organizes recipes into library, custom, and standalone books', async ({
  page,
}) => {
  await navigateToCookbooks(page);
  const tabs = page.getByRole('tablist', { name: 'Recipe sections' });
  await tabs.getByRole('tab', { name: 'Cookbook library' }).click();
  await page
    .getByRole('article')
    .filter({ hasText: 'Breakfast & Brunch' })
    .getByRole('button', { name: 'Add to collection' })
    .click();

  await tabs.getByRole('tab', { name: 'Cookbooks' }).click();
  await expect(
    page.getByRole('link', { name: 'Breakfast & Brunch' })
  ).toBeVisible();
  const chineseBook = page
    .getByRole('article')
    .filter({ hasText: 'Chinese Favorites' });
  await expect(chineseBook).toContainText('6 recipes');
  await expect(chineseBook).toContainText(/\d+ ready to cook/);
  const cookbookCards = page
    .getByRole('tabpanel')
    .filter({ has: page.getByRole('heading', { name: 'Cookbooks' }) })
    .getByRole('article');
  const firstCardBounds = await cookbookCards.nth(0).boundingBox();
  const secondCardBounds = await cookbookCards.nth(1).boundingBox();
  expect(firstCardBounds).not.toBeNull();
  expect(secondCardBounds).not.toBeNull();
  if (firstCardBounds && secondCardBounds) {
    const cardsShareRow = Math.abs(secondCardBounds.y - firstCardBounds.y) < 1;
    const cardGap = cardsShareRow
      ? secondCardBounds.x - (firstCardBounds.x + firstCardBounds.width)
      : secondCardBounds.y - (firstCardBounds.y + firstCardBounds.height);
    expect(cardGap).toBeGreaterThanOrEqual(20);
  }
  await expect(
    page.getByRole('link', { name: 'Kung Pao Chicken' })
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Create cookbook' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create cookbook' });
  await dialog.getByLabel('Title').fill('Weeknight Wins');
  await dialog
    .getByLabel('Description')
    .fill('Favorite recipes for busy weeknights.');
  await dialog.getByLabel('Category').fill('Dinner');
  await dialog.getByLabel('Tags').fill('weeknight, favorites');
  await dialog.getByLabel('Digital edition of a published cookbook').check();
  await dialog.getByLabel('Author').fill('Alex Cook');
  await dialog.getByLabel('Publisher').fill('Kitchen Press');
  await dialog.getByLabel('Publication year').fill('2024');
  await dialog
    .getByLabel('Cover image URL')
    .fill(
      'https://commons.wikimedia.org/wiki/Special:FilePath/Rice_In_A_Bowl.jpg?width=800'
    );
  await dialog.getByRole('button', { name: 'Create recipe book' }).click();
  await expect(
    page.getByRole('link', { name: 'Weeknight Wins' })
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Weeknight Wins cover preview' })
  ).toBeVisible();

  await chineseBook.getByRole('link', { name: 'Chinese Favorites' }).click();
  await expect(
    page.getByRole('heading', { name: 'Chicken favorites' })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Vegetable dishes' }).click();
  await expect(page).toHaveURL(
    /\/recipe-books\/recipe-book-library-chinese\/chapters\/chapter-chinese-vegetables$/
  );
  await expect(
    page.getByRole('heading', { name: 'Vegetable dishes', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('img', {
      name: 'Sweet and Sour Peppers image placeholder',
    })
  ).toBeVisible();
  await expect(page.getByText('Page 82', { exact: true })).toBeVisible();
  await page.goBack();
  const chineseChapter = page.locator('#chapter-chapter-chinese-chicken');
  const chapterRecipes = chineseChapter.getByRole('article');
  await expect(chapterRecipes.nth(0)).toContainText('Soy Garlic Chicken');
  await expect(chapterRecipes.nth(0)).toContainText('Page 50');
  await expect(chapterRecipes.nth(1)).toContainText('Kung Pao Chicken');
  await expect(chapterRecipes.nth(1)).toContainText('Page 58');
  await expect(chapterRecipes.nth(2)).toContainText('Peanut Chicken Stir-Fry');
  await expect(chapterRecipes.nth(2)).toContainText('Page 64');
  await expect(
    page.getByText('Inventory Test Kitchen', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText('Wintermuted Digital', { exact: true })
  ).toBeVisible();
  await expect(page.getByText('2025', { exact: true })).toBeVisible();
  const coverBounds = await page
    .getByRole('img', { name: 'Chinese Favorites cover preview' })
    .boundingBox();
  const metadataBounds = await page.getByText('Category').boundingBox();
  expect(coverBounds).not.toBeNull();
  expect(metadataBounds).not.toBeNull();
  if (coverBounds && metadataBounds) {
    expect(metadataBounds.x).toBeGreaterThan(coverBounds.x + coverBounds.width);
  }
  await page.getByRole('link', { name: 'chinese', exact: true }).click();
  await expect(page).toHaveURL(/\/tags\/chinese$/);
  await expect(
    page.getByRole('heading', { name: 'chinese', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Chinese Favorites' })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Chinese Vegetable Fried Rice' })
  ).toBeVisible();
  const chineseTag = page.getByRole('link', { name: 'chinese, 7 items' });
  const familyTag = page.getByRole('link', {
    name: 'family-style, 1 item',
  });
  await expect(chineseTag).toBeVisible();
  await expect(familyTag).toBeVisible();
  const chineseFontSize = await chineseTag.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize)
  );
  const familyFontSize = await familyTag.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize)
  );
  expect(chineseFontSize).toBeGreaterThan(familyFontSize);
  await page.goBack();
  await page.getByRole('link', { name: 'Kung Pao Chicken' }).click();
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(
    breadcrumb.getByRole('link', { name: 'Chinese Favorites' })
  ).toBeVisible();
  await expect(
    breadcrumb.getByRole('link', { name: 'Chicken favorites' })
  ).toBeVisible();
  const cookbookNavigation = page.getByRole('complementary');
  await expect(
    cookbookNavigation.getByRole('link', {
      name: 'Soy Garlic Chicken (p. 50)',
    })
  ).toBeVisible();
  await expect(
    cookbookNavigation.getByRole('link', {
      name: 'Kung Pao Chicken (p. 58)',
    })
  ).toHaveAttribute('aria-current', 'page');
  const expandedSidebarBounds = await cookbookNavigation.boundingBox();
  await cookbookNavigation
    .getByRole('button', { name: 'Collapse cookbook navigation' })
    .click();
  const collapsedSidebarBounds = await cookbookNavigation.boundingBox();
  expect(expandedSidebarBounds).not.toBeNull();
  expect(collapsedSidebarBounds).not.toBeNull();
  if (expandedSidebarBounds && collapsedSidebarBounds) {
    expect(collapsedSidebarBounds.width).toBeLessThan(
      expandedSidebarBounds.width
    );
  }
  await cookbookNavigation
    .getByRole('button', { name: 'Expand cookbook navigation' })
    .click();
  await cookbookNavigation
    .getByRole('link', { name: 'Chicken favorites' })
    .click();
  await expect(page).toHaveURL(
    /\/recipe-books\/recipe-book-library-chinese\/chapters\/chapter-chinese-chicken$/
  );
  await expect(
    page.getByRole('heading', { name: 'Chicken favorites', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('img', {
      name: 'Soy Garlic Chicken image placeholder',
    })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Kung Pao Chicken' }).click();
  await page.getByRole('link', { name: 'Edit recipe' }).click();
  const books = page.getByRole('group', { name: 'Recipe books' });
  await expect(books.getByLabel('Chinese Favorites')).toBeChecked();
  await books.getByLabel('Weeknight Wins').check();
  await page.getByRole('button', { name: 'Update recipe' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'My Recipes' })
  ).toBeVisible();

  await navigateToCookbooks(page);
  await page
    .getByRole('tablist', { name: 'Recipe sections' })
    .getByRole('tab', { name: 'Cookbooks' })
    .click();
  await page.getByRole('link', { name: 'Weeknight Wins' }).click();
  await expect(
    page.getByRole('link', { name: 'Kung Pao Chicken' })
  ).toBeVisible();
  await expect(page.getByText('Dinner', { exact: true })).toBeVisible();
  await expect(page.getByText('Alex Cook', { exact: true })).toBeVisible();
  await expect(page.getByText('Kitchen Press', { exact: true })).toBeVisible();
  await expect(page.getByText('2024', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Edit cookbook' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit cookbook' });
  await editDialog.getByRole('button', { name: 'Add chapter' }).click();
  await editDialog.getByLabel('Chapter title').fill('Fast favorites');
  await editDialog.getByLabel('Kung Pao Chicken').check();
  await editDialog.getByLabel('Kung Pao Chicken page number').fill('77');
  await editDialog.getByRole('button', { name: 'Save cookbook' }).click();
  await expect(
    page.getByRole('heading', { name: 'Fast favorites' })
  ).toBeVisible();
  await expect(page.getByText('Page 77', { exact: true })).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Fast favorites' })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Kung Pao Chicken' })
  ).toBeVisible();
});

test("keeps a cookbook's recipe inside the window at every width", async ({
  page,
}) => {
  await page.goto('/recipes/recipe-starter-vegetable-fried-rice');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Chinese Vegetable Fried Rice',
    })
  ).toBeVisible();
  await expect(
    page
      .getByRole('complementary')
      .getByRole('button', { name: 'Collapse cookbook navigation' })
  ).toBeVisible();

  // Above 900px the recipe shares the window with the cookbook navigation, so
  // the instructions have the least room just above that breakpoint, as in a
  // 1920px screen at 200% zoom (960px).
  const tooWide: string[] = [];
  for (let width = 320; width <= 1600; width += 16) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    if (overflow > 0) {
      tooWide.push(`${width}px window: ${overflow}px too wide`);
    }
  }
  expect(tooWide).toEqual([]);
});

test('describes the app for search results, link previews and installs', async ({
  page,
}) => {
  const title = 'Inventory | Cook with what you have';
  const description =
    'Mark the ingredients and tools in your kitchen to see which recipes are ready. No account needed; data stays in this browser.';

  // The link previews describe the app; the tab names the page.
  await expect(page).toHaveTitle('Home | Inventory');
  const expectedTags: Array<[string, string]> = [
    ['meta[name="description"]', description],
    ['meta[property="og:type"]', 'website'],
    ['meta[property="og:site_name"]', 'Inventory'],
    ['meta[property="og:title"]', title],
    ['meta[property="og:description"]', description],
    ['meta[name="twitter:card"]', 'summary'],
    ['meta[name="twitter:title"]', title],
    ['meta[name="twitter:description"]', description],
  ];
  for (const [selector, content] of expectedTags) {
    await expect(page.locator(selector)).toHaveAttribute('content', content);
  }
  // og:url is the address a deployment's build is given in SITE_URL
  // (site.spec.ts), so the test build, which has none, names no host.
  if (servesTestBuilds) {
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
  }

  const manifestLink = page.locator('link[rel="manifest"]');
  await expect(manifestLink).toHaveAttribute('href', /manifest\.webmanifest$/);
  const manifestHref = (await manifestLink.getAttribute('href')) ?? '';
  const manifestResponse = await page.request.get(
    new URL(manifestHref, page.url()).href
  );
  expect(manifestResponse.ok()).toBe(true);
  const manifest = (await manifestResponse.json()) as { description?: string };
  expect(manifest.description).toBe(description);
});
