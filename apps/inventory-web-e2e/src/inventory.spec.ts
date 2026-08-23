import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'What can I cook?' })).toBeVisible();
});

test('uses the shared compact app navigation at desktop and mobile widths', async ({
  page,
}) => {
  const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
  const header = page.getByRole('banner');
  const footer = page.getByRole('contentinfo');
  await expect(navigation).toBeVisible();
  await expect(page.getByRole('link', { name: 'Inventory home' })).toBeVisible();
  await expect(header.getByRole('button', { name: /Use (dark|light) theme/ })).toHaveCount(
    0
  );
  await expect(
    footer.getByRole('button', { name: /Use (dark|light) theme/ })
  ).toHaveCount(1);
  const flavorGroup = footer.getByRole('group', { name: 'Theme flavor' });
  await expect(flavorGroup.getByRole('button')).toHaveCount(5);
  await expect(flavorGroup.getByRole('button', { name: 'Neutral' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await flavorGroup.getByRole('button', { name: 'Herb' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await expect(flavorGroup.getByRole('button', { name: 'Herb' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await footer.getByRole('button', { name: /Use (dark|light) theme/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', 'herb');
  await expect(
    navigation.getByRole('link', { name: 'Discover' })
  ).toHaveAttribute('aria-current', 'page');

  await page.setViewportSize({ width: 375, height: 667 });
  await expect(navigation.getByRole('link', { name: 'Settings' })).toBeVisible();
  await navigation.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset inventory' })).toHaveClass(
    /btn-secondary-neutral/
  );

  await navigation.getByRole('link', { name: 'Recipes' }).click();
  await expect(page.getByRole('link', { name: 'New recipe' })).toHaveClass(
    /btn-primary-neutral/
  );
});

test('includes baseline recipes by default', async ({ page }) => {
  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Recipes' })
    .click();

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
  await expect(page.getByRole('heading', { name: 'Roasted Garlic' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Chinese Vegetable Fried Rice' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Kung Pao Chicken' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Mexican Black Bean Tacos' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Mexican Chicken Fajitas' })
  ).toBeVisible();
});

test('shows recipe ingredients and required tools as separate cards', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  for (const ingredientName of ['Butter', 'Eggs', 'Pepper']) {
    await page
      .getByRole('checkbox', { name: ingredientName, exact: true })
      .check();
  }
  await page.getByRole('link', { name: 'Tools' }).click();
  for (const toolName of ['Frying pan', 'Spatula']) {
    await page.getByRole('checkbox', { name: toolName, exact: true }).check();
  }
  await page.getByRole('link', { name: 'Recipes' }).click();
  await page.getByRole('link', { name: 'Butter-Fried Eggs', exact: true }).click();

  const preview = page.getByRole('img', {
    name: 'Butter-Fried Eggs image placeholder',
  });
  const detailsCard = page
    .getByRole('heading', { level: 2, name: 'Recipe details' })
    .locator('..');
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

  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('checkbox', { name: 'Eggs', exact: true }).uncheck();
  await page.getByRole('link', { name: 'Recipes' }).click();
  await page.getByRole('link', { name: 'Butter-Fried Eggs', exact: true }).click();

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
  await page.getByRole('link', { name: 'Ingredients' }).click();
  const butterCard = page
    .getByRole('article')
    .filter({ has: page.getByRole('link', { name: 'Butter', exact: true }) });
  await expect(butterCard).toContainText('Quantity unknown');

  await page.getByRole('link', { name: 'Recipes' }).click();
  await page.getByRole('link', { name: 'Butter-Fried Eggs', exact: true }).click();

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
  const selectedRecipe = page.locator('select').filter({
    has: page.locator('option:checked', { hasText: 'Butter-Fried Eggs' }),
  });
  await expect(selectedRecipe).toHaveCount(1);
  await selectedRecipe.locator('xpath=ancestor::form').getByRole('button', {
    name: 'Add',
  }).click();
  await expect(
    page.getByRole('region', { name: 'Seven day meal calendar' }).getByRole('link', {
      name: 'Butter-Fried Eggs',
    })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Recipes' }).click();
  await page.getByRole('link', { name: 'Butter-Fried Eggs', exact: true }).click();
  await ingredients
    .getByRole('link', { name: 'Add Butter to shopping list' })
    .click();
  const selectedIngredient = page.locator('select').filter({
    has: page.locator('option:checked', { hasText: 'Butter' }),
  });
  await expect(selectedIngredient).toHaveCount(1);
  await selectedIngredient.locator('xpath=ancestor::form').getByRole('button', {
    name: 'Add',
  }).click();
  await expect(page.getByRole('complementary')).toContainText(
    'Added ingredientNeeded by'
  );
  await expect(page.getByRole('complementary')).toContainText('ButterNeeded');
});

test('includes leftovers on discover', async ({ page }) => {
  const leftovers = page.getByRole('region', { name: 'Leftovers' });
  const sectionHeadings = page.getByRole('heading', { level: 2 });

  await expect(
    leftovers.getByRole('link', { name: 'Garlic Butter Rice', exact: true })
  ).toBeVisible();
  await expect(leftovers.getByText('2 servings in the fridge')).toBeVisible();
  await expect(sectionHeadings.nth(0)).toHaveText('Leftovers');
  await expect(sectionHeadings.nth(1)).toHaveText('Ready to cook');
});

test('plans recipes and leftovers for the week and builds a shopping list', async ({
  page,
}) => {
  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Meal plan' })
    .click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Meal plan' })
  ).toBeVisible();
  const calendar = page.getByRole('region', {
    name: 'Seven day meal calendar',
  });
  await expect(calendar.getByRole('article')).toHaveCount(7);
  const firstDay = calendar.getByRole('article').first();
  const mealChoice = firstDay.getByLabel('Add a meal');

  await mealChoice.selectOption({ label: 'Fluffy Milk Pancakes' });
  await firstDay.getByRole('button', { name: 'Add', exact: true }).click();
  const pancakes = firstDay
    .getByRole('listitem')
    .filter({ hasText: 'Fluffy Milk Pancakes' });
  await expect(pancakes).toContainText('Needs supplies');
  await expect(pancakes).toContainText(
    'Missing ingredients: Flour, Milk, Eggs, Sugar, Salt'
  );
  await expect(pancakes).toContainText(
    'Missing tools: Mixing bowl, Whisk, Frying pan, Spatula'
  );

  const shoppingList = page
    .getByRole('heading', { name: 'Shopping list' })
    .locator('../../..');
  await expect(shoppingList).toContainText('Flour');
  await expect(shoppingList).toContainText('Milk');
  await expect(shoppingList).toContainText('Eggs');
  await expect(shoppingList).toContainText('Sugar');
  await expect(shoppingList).toContainText('Salt');
  const secondDay = calendar.getByRole('article').nth(1);
  await secondDay
    .getByLabel('Add a meal')
    .selectOption({ label: 'Chinese Vegetable Fried Rice' });
  await secondDay.getByRole('button', { name: 'Add', exact: true }).click();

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

  await mealChoice.selectOption({ label: 'Vegetable Soup' });
  await firstDay.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(
    firstDay.getByRole('link', { name: 'Vegetable Soup', exact: true })
  ).toBeVisible();
  await expect(
    secondDay.getByRole('link', {
      name: 'Chinese Vegetable Fried Rice',
      exact: true,
    })
  ).toBeVisible();
  await expect(firstDay.getByText('leftover', { exact: true })).toBeVisible();

  await page.reload();
  await expect(
    firstDay.getByRole('link', { name: 'Fluffy Milk Pancakes', exact: true })
  ).toBeVisible();
  await expect(
    firstDay.getByRole('link', { name: 'Vegetable Soup', exact: true })
  ).toBeVisible();

  await firstDay
    .getByRole('button', { name: /Remove Vegetable Soup/ })
    .click();
  await expect(
    firstDay.getByRole('link', { name: 'Vegetable Soup', exact: true })
  ).toHaveCount(0);
  await expect(
    firstDay.getByRole('link', { name: 'Fluffy Milk Pancakes', exact: true })
  ).toBeVisible();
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
  await page.getByRole('link', { name: 'Ingredients' }).click();

  const ingredientNames = [
    'Butter',
    'Eggs',
    'Flour',
    'Garlic',
    'Milk',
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
    ).toBeVisible();
  }
});

test('links ingredient locations to location details', async ({ page }) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();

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
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await expect(page.getByRole('img', { name: 'Butter preview' })).toHaveAttribute(
    'src',
    'https://example.com/custom-butter.jpg'
  );
  await expect(page.getByRole('img', { name: 'Eggs preview' })).toHaveAttribute(
    'src',
    /Special:FilePath\/Egg-3506222_1920\.jpg\?width=800$/
  );
});

test('includes baseline leftovers by default', async ({ page }) => {
  await page.getByRole('link', { name: 'Leftovers' }).click();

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
  await page.getByRole('link', { name: 'Leftovers' }).click();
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

test('switches all leftovers between image grid and list layouts', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Leftovers' }).click();
  const options = page.getByRole('group', { name: 'Leftover view options' });
  const riceCard = page.getByRole('article').filter({ hasText: 'Garlic Butter Rice' });
  const cookieCard = page
    .getByRole('article')
    .filter({ hasText: 'Easy Butter Cookies' });

  await expect(options.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
    riceCard.getByRole('img').evaluate((image) => image.getBoundingClientRect().height)
  ).resolves.toBe(144);

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(options.getByRole('button', { name: 'List view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(
    riceCard.getByRole('img').evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
  await expect(
    cookieCard.getByRole('img').evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
});

test('links leftover storage sections to location details', async ({ page }) => {
  await page.getByRole('link', { name: 'Leftovers' }).click();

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
  const rice = page
    .getByRole('listitem')
    .filter({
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
    butter.getByRole('img').evaluate((image) => image.getBoundingClientRect().width)
  ).resolves.toBe(112);
  await expect(
    rice.getByRole('img').evaluate((image) => image.getBoundingClientRect().width)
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

  await page.getByRole('link', { name: 'Leftovers' }).click();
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

test('adds and edits leftover preview images with a fallback', async ({ page }) => {
  await page.getByRole('link', { name: 'Leftovers' }).click();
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
  await expect(editDialog.getByLabel('Preview image URL')).toHaveValue(imageUrl);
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

test('navigates detail breadcrumbs and edits items at stable deep links', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('link', { name: 'Butter', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'IngredientsButter'
  );
  await page.getByRole('link', { name: 'Edit ingredient' }).click();
  const ingredientId = new URL(page.url()).pathname.split('/')[2];
  await page.getByLabel('Tags').fill('dairy, favorite');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/ingredients/${ingredientId}$`));
  await expect(page.getByText('dairy, favorite')).toBeVisible();

  await page.getByRole('link', { name: 'Tools' }).click();
  await page
    .getByRole('link', { name: 'Food storage container', exact: true })
    .click();
  const toolBreadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(toolBreadcrumb).toContainText('ToolsCabinetFood storage container');
  await expect(
    toolBreadcrumb.getByRole('link', { name: 'Cabinet', exact: true })
  ).toHaveAttribute('href', /\/locations\/location-/);
  await page.getByRole('link', { name: 'Edit tool' }).click();
  await expect(toolBreadcrumb).toContainText(
    'ToolsCabinetFood storage containerEdit'
  );
  const toolId = new URL(page.url()).pathname.split('/')[2];
  await page.getByRole('spinbutton', { name: 'Capacity', exact: true }).fill('2.5');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/tools/${toolId}$`));
  await expect(page.getByText('2.5 L')).toBeVisible();

  await page.getByRole('link', { name: 'Locations' }).click();
  await page.getByRole('link', { name: 'Counter', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'LocationsCounter'
  );
  await page.getByRole('link', { name: 'Edit location' }).click();
  const locationId = new URL(page.url()).pathname.split('/')[2];
  await page.getByLabel('Room', { exact: true }).fill('Main kitchen');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/locations/${locationId}$`));
  await expect(page.getByText('Main kitchen')).toBeVisible();

  await page.getByRole('link', { name: 'Recipes' }).click();
  await page.getByRole('link', { name: 'Butter-Fried Eggs', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'RecipesButter-Fried Eggs'
  );
  await page.getByRole('link', { name: 'Edit recipe' }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'RecipesButter-Fried EggsEdit'
  );
  const recipeEditUrl = page.url();
  await page.reload();
  await expect(page).toHaveURL(recipeEditUrl);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Edit recipe' })
  ).toBeVisible();
});

test('adds custom catalog items from a modal', async ({ page }) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await expect(page.getByLabel('Name')).toBeHidden();

  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a custom ingredient' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Name')).toBeFocused();
  await dialog.getByLabel('Name').fill('Tomato');
  await expect(
    dialog.getByLabel('Category').getByRole('option', { name: 'Produce' })
  ).toHaveCount(1);
  await dialog
    .getByLabel('Category')
    .selectOption({ label: 'Add a custom category...' });
  await dialog.getByLabel('Custom category', { exact: true }).fill('Nightshades');
  await expect(
    dialog.getByLabel('Location').getByRole('option', { name: 'Fridge' })
  ).toHaveCount(1);
  await dialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await dialog.getByLabel('Custom location', { exact: true }).fill('Root cellar');
  await expect(dialog.getByLabel('Unit system')).toHaveValue('metric');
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

test('switches ingredient layouts and groups either view by category', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  const options = page.getByRole('group', { name: 'Ingredient view options' });

  await expect(options.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
  await expect(options.getByRole('button', { name: 'List view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
  await expect(tabs.getByRole('tab', { name: 'All' })).toContainText('23');
  await expect(tabs.getByRole('tab', { name: 'Produce' })).toContainText('5');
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
  await expect(tabs.getByRole('tab', { name: 'Protein' })).toHaveAttribute(
    'aria-selected',
    'true'
  );

  await options.getByLabel('Group by').selectOption('location');
  const locationTabs = page.getByRole('tablist', {
    name: 'Ingredient location groups',
  });
  await expect(locationTabs.getByRole('tab', { name: 'Fridge' })).toContainText(
    '9'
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
  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Tools' })
    .click();
  const options = page.getByRole('group', { name: 'Tool view options' });

  await expect(options.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
  ).toContainText('2');

  await options.getByRole('button', { name: 'List view' }).click();
  await expect(options.getByRole('button', { name: 'List view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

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
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const ingredientDialog = page.getByRole('dialog', {
    name: 'Add a custom ingredient',
  });
  await ingredientDialog.getByLabel('Name').fill('Cocoa powder');
  await ingredientDialog.getByLabel('Category').selectOption('Baking');
  await ingredientDialog
    .getByLabel('Location')
    .selectOption({ label: 'Add a custom location...' });
  await ingredientDialog
    .getByLabel('Custom location', { exact: true })
    .fill('Baking cabinet');
  await ingredientDialog.getByRole('button', { name: 'Add ingredient' }).click();

  await page.getByRole('link', { name: 'Locations' }).click();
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

test('keeps long inventory names inside location tiles', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  const longName =
    'ExtraLongIngredientNameWithoutNaturalBreaksABCDEFGHIJKLMNOPQRSTUVWXYZ';
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Add a custom ingredient',
  });
  await dialog.getByLabel('Name').fill(longName);
  await dialog.getByLabel('Category').selectOption('Pantry');
  await dialog.getByLabel('Location').selectOption('Pantry');
  await dialog.getByRole('button', { name: 'Add ingredient' }).click();

  await page.getByRole('link', { name: 'Locations' }).click();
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
  await page.getByRole('link', { name: 'Locations' }).click();
  const options = page.getByRole('group', { name: 'Location view options' });
  await expect(options.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
  await expect(options.getByRole('button', { name: 'List view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
  await page.getByRole('link', { name: 'Locations' }).click();
  const fridge = page.getByRole('article').filter({ hasText: 'Fridge' });
  await fridge.getByRole('link', { name: 'Butter', exact: true }).click();
  await expect(page).toHaveURL(/\/ingredients\/ingredient-/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Butter' })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Locations' }).click();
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
  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Tools' })
    .click();
  const knife = page.getByRole('article').filter({ hasText: "Chef's knife" });
  await knife.getByRole('link', { name: "Chef's knife", exact: true }).click();
  await page.getByRole('link', { name: 'Edit tool' }).click();
  await page.getByLabel('Location').selectOption('Fridge');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Tools' })
    .click();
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
  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Locations' })
    .click();
  await page.getByRole('link', { name: 'Fridge', exact: true }).click();

  const ingredientTabs = page.getByRole('tablist', {
    name: 'Ingredient categories',
  });
  await expect(
    ingredientTabs.getByRole('tab', { name: 'All 9' })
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

  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Locations' })
    .click();
  await page.getByRole('link', { name: 'Cabinet', exact: true }).click();
  const toolTabs = page.getByRole('tablist', { name: 'Tool categories' });
  await expect(toolTabs.getByRole('tab', { name: 'All 7' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await toolTabs.getByRole('tab', { name: 'Cookware 3' }).click();
  await expect(page.getByRole('heading', { name: 'Tools (3)' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Frying pan', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: "Chef's knife", exact: true })
  ).toHaveCount(0);
  await toolTabs.getByRole('tab', { name: 'Cookware 3' }).press('Home');
  await expect(toolTabs.getByRole('tab', { name: 'All 7' })).toBeFocused();
  await expect(toolTabs.getByRole('tab', { name: 'All 7' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
});

test('searches locations across names, rooms, and stored items', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Locations' }).click();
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
  await page.getByRole('link', { name: 'Ingredients' }).click();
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

  await page.getByRole('link', { name: 'Fridge', exact: true }).click();
  await expect(page).toHaveURL(/\/locations\/location-/);
  await expect(
    page.getByRole('heading', { name: 'Fridge', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Butter', exact: true })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Ingredients' }).click();
  await expect(page.getByRole('checkbox', { name: 'Butter' })).not.toBeChecked();
  await page.getByRole('link', { name: 'Tools' }).click();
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

  await page.getByRole('link', { name: 'Locations' }).click();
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
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('button', { name: 'Edit quantity for Butter' }).click();

  const dialog = page.getByRole('dialog', { name: 'Edit Butter quantity' });
  await dialog.getByLabel('Unit system').selectOption('imperial');
  await dialog
    .getByRole('combobox', { name: 'Unit', exact: true })
    .selectOption('lb');
  await dialog.getByLabel('Total quantity').fill('2');
  await dialog.getByLabel('Quantity remaining').fill('0.5');
  await dialog.getByRole('button', { name: 'Save quantity' }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole('checkbox', { name: /^Butter/ })
      .locator('..')
  ).toContainText('0.5 of 2 lb remaining');
});

test('shows editable ingredient previews and tool placeholders', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await expect(
    page.getByRole('img', { name: 'Butter preview' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Add a custom ingredient' })
      .getByLabel('Preview image URL')
  ).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Add a custom ingredient' })
    .getByRole('button', { name: 'Cancel' })
    .click();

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
  await expect(
    butterImage.evaluate(
      (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
    )
  ).resolves.toBe(true);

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

  await page.getByRole('link', { name: 'Tools' }).click();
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
  await page.getByRole('link', { name: 'Tools' }).click();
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

  await page.getByRole('link', { name: 'Leftovers' }).click();
  await expect(
    page.getByRole('heading', { name: 'Leftovers', exact: true })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add leftovers' }).click();
  const addDialog = page.getByRole('dialog', { name: 'Add leftovers' });
  await addDialog.getByLabel('Dish name').fill('Vegetable curry');
  await addDialog.getByLabel('Stored in').selectOption('fridge');
  await addDialog.getByLabel('Quantity').fill('3');
  await addDialog.getByLabel('Unit').selectOption('servings');
  await addDialog
    .getByRole('combobox', { name: 'Container', exact: true })
    .selectOption({ label: 'Food storage container - 1.5 L' });
  await addDialog.getByRole('button', { name: 'Add leftovers' }).click();

  const fridge = page.getByRole('region', { name: 'In the fridge' });
  await expect(
    fridge.getByRole('heading', { name: 'Vegetable curry' })
  ).toBeVisible();
  await expect(fridge.getByText('3 servings')).toBeVisible();
  await expect(
    fridge.getByText('Container: Food storage container (1.5 L)')
  ).toBeVisible();

  await fridge.getByRole('button', { name: 'Edit Vegetable curry' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit leftovers' });
  await editDialog.getByLabel('Stored in').selectOption('freezer');
  await editDialog.getByLabel('Quantity').fill('2');
  await editDialog.getByLabel('Unit').selectOption('containers');
  await editDialog.getByRole('button', { name: 'Update' }).click();

  const freezer = page.getByRole('region', { name: 'In the freezer' });
  await expect(
    freezer.getByRole('heading', { name: 'Vegetable curry' })
  ).toBeVisible();
  await expect(freezer.getByText('2 containers')).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'In the freezer' })
      .getByText('2 containers')
  ).toBeVisible();
});

test('ranks partial recipe matches by available ingredients', async ({ page }) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('checkbox', { name: 'Butter', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Garlic', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Rice', exact: true }).check();

  const recipeHeadings = page
    .getByRole('region', { name: 'Recipes from your ingredients' })
    .getByRole('heading', { level: 3 });
  await expect(recipeHeadings.first()).toHaveText('Garlic Butter Rice');
  await expect(
    page.getByText('3 of 4 available', { exact: true })
  ).toBeVisible();
});

test('opens a ready recipe from the ingredients page', async ({ page }) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('checkbox', { name: 'Butter', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Eggs', exact: true }).check();

  await page.getByRole('link', { name: 'Tools' }).click();
  await page.getByRole('checkbox', { name: 'Frying pan', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Spatula', exact: true }).check();

  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page
    .getByRole('article')
    .filter({ hasText: 'Butter-Fried Eggs' })
    .getByRole('link', { name: 'Ready to cook' })
    .click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Butter-Fried Eggs' })
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Instructions' })).toBeVisible();
  await expect(page).toHaveURL(/\/recipes\/recipe-starter-fried-eggs$/);
});

test('classifies recipes and saves servings, tags, and ingredient amounts', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Recipes' }).click();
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
  await page.getByRole('link', { name: 'Recipes' }).click();
  const options = page.getByRole('group', { name: 'Recipe view options' });
  await expect(options.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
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
  await expect(page.getByText('5 of 11 recipes')).toBeVisible();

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
  await expect(options.getByRole('button', { name: 'List view' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await options.getByRole('button', { name: 'Tabs' }).click();
  const categoryTabs = page.getByRole('tablist', {
    name: 'Recipe category groups',
  });
  await expect(categoryTabs.getByRole('tab', { name: 'All' })).toContainText('11');
  await categoryTabs.getByRole('tab', { name: 'Breakfast' }).click();
  await categoryTabs.getByRole('tab', { name: 'Breakfast' }).press('ArrowRight');
  await expect(categoryTabs.getByRole('tab', { name: 'Brunch' })).toHaveAttribute(
    'aria-selected',
    'true'
  );

  await options.getByLabel('Group by').selectOption('tag');
  const tagTabs = page.getByRole('tablist', { name: 'Recipe tag groups' });
  await expect(tagTabs.getByRole('tab', { name: 'quick' })).toContainText('2');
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

test('shows recipe preview images with placeholders and broken-image fallback', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Recipes' }).click();
  await expect(
    page.getByRole('img', {
      name: 'Butter-Fried Eggs image placeholder',
    })
  ).toBeVisible();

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
    .poll(() => cardImage.evaluate((image) => image.getBoundingClientRect().width))
    .toBe(144);
  await card
    .getByRole('link', { name: 'Illustrated soup', exact: true })
    .click();
  await expect(
    page.getByRole('img', { name: 'Illustrated soup preview' })
  ).toBeVisible();

  await page
    .getByLabel('Primary navigation')
    .getByRole('link', { name: 'Recipes' })
    .click();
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

  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('checkbox', { name: 'Butter', exact: true }).check();
  await expect(
    page
      .getByRole('article')
      .filter({ hasText: 'Butter-Fried Eggs' })
      .getByRole('img', {
        name: 'Butter-Fried Eggs image placeholder',
      })
  ).toBeVisible();
});

test('tracks inventory and makes a recipe cookable', async ({ page }) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByRole('checkbox', { name: 'Flour', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Eggs', exact: true }).check();

  await page.getByRole('link', { name: 'Tools' }).click();
  await page.getByRole('checkbox', { name: 'Frying pan', exact: true }).check();

  await page.getByRole('link', { name: 'Recipes' }).click();
  await expect(page.getByLabel('Recipe title')).toHaveCount(0);
  await page.getByRole('link', { name: 'New recipe' }).click();
  await expect(page).toHaveURL(/\/recipes\/new$/);
  await page.getByLabel('Recipe title').fill('Simple pancakes');
  await page.getByLabel('Cook time (minutes)').fill('20');
  await page.getByLabel('Instructions').fill('Mix ingredients\nCook in the pan');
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

  await page.getByRole('link', { name: 'Discover' }).click();
  const pancakeCard = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Simple pancakes' }),
  });
  await expect(pancakeCard.getByText('Dinner', { exact: true })).toBeVisible();
  await expect(pancakeCard.getByText('2 people', { exact: true })).toBeVisible();
  await expect(pancakeCard.getByText('20 min', { exact: true })).toBeVisible();
  await expect(pancakeCard.getByRole('term', { name: 'Ingredients' })).toHaveCount(
    0
  );
  await expect(pancakeCard.getByRole('term', { name: 'Tools' })).toHaveCount(0);
  await expect(pancakeCard.getByText('Ready', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Simple pancakes' })).toBeVisible();
});
