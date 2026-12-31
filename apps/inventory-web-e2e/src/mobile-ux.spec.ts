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
  const accessibleName =
    typeof name === 'string' ? new RegExp(`^${name}\\b`) : name;
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Menu' });
  await menu.getByRole('link', { name: accessibleName }).click();
  await expect(menu).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Let's eat!" })).toBeVisible();
});

test('opens the app switcher at 320px', async ({ page }) => {
  await page.setViewportSize(NARROW_VIEWPORT);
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
  await page
    .getByRole('contentinfo')
    .getByRole('button', { name: 'Apps' })
    .click();
  await expect(
    page
      .getByRole('navigation', { name: 'Apps' })
      .getByRole('link', { name: 'Example app' })
  ).toBeVisible();
});

test('opens global search from the top bar', async ({ page }) => {
  await page.setViewportSize(NARROW_VIEWPORT);

  const searchButton = page.getByRole('link', { name: 'Search inventory' });
  const menuButton = page.getByRole('button', { name: 'Open menu' });
  await expect(searchButton).toBeVisible();
  const [searchButtonBox, menuButtonBox] = await Promise.all([
    boundingBoxOf(searchButton),
    boundingBoxOf(menuButton),
  ]);
  expect(searchButtonBox.x).toBeLessThan(menuButtonBox.x);
  expect(
    menuButtonBox.x - (searchButtonBox.x + searchButtonBox.width)
  ).toBeLessThanOrEqual(12);
  await expect(
    page.getByRole('search', { name: 'Global search' })
  ).toBeHidden();
  await searchButton.click();

  await expect(
    page.getByRole('heading', { name: 'Search', exact: true })
  ).toBeVisible();
  const search = page.getByRole('search').getByLabel('Search inventory');
  await expect(search).toBeFocused();
  await search.fill('Bter Fried Egs');
  const searchForm = page.getByRole('search', { name: 'Inventory search' });
  const suggestions = searchForm.getByRole('listbox', {
    name: 'Search suggestions',
  });
  const suggestion = suggestions.getByRole('option', {
    name: /Butter-Fried Eggs/,
  });
  await expect(suggestion).toBeVisible();
  expect((await suggestion.locator('mark').allTextContents()).join('')).toBe(
    'BterFriedEgs'
  );
  await expect(suggestion.locator('.lucide-chef-hat')).toBeVisible();
  const [searchFormBox, suggestionsBox] = await Promise.all([
    boundingBoxOf(searchForm),
    boundingBoxOf(suggestions),
  ]);
  expect(suggestionsBox.y).toBeGreaterThanOrEqual(
    searchFormBox.y + searchFormBox.height
  );
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=Bter%20Fried%20Egs$/);
  await expect(
    page.getByRole('link', { name: /Butter-Fried Eggs/ })
  ).toBeVisible();
});

test('lists the cooking wikis beneath their mobile navigation sections', async ({
  page,
}) => {
  await page.setViewportSize(NARROW_VIEWPORT);
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Menu' });

  await expect(
    menu.getByRole('link', { name: 'Cooking wiki', exact: true })
  ).toHaveAttribute('href', '/cooking-actions');
  await expect(
    menu.getByRole('link', { name: 'Cooking tools wiki', exact: true })
  ).toHaveAttribute('href', '/cooking-tools');
});

test.describe('mobile dialogs', () => {
  for (const size of [NARROW_VIEWPORT, { width: 375, height: 667 }]) {
    test(`keeps add leftovers actions reachable at ${size.width}x${size.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await navigateViaMenu(page, /Leftovers/);
      await page.getByRole('button', { name: 'Add leftovers' }).first().click();

      const dialog = page.getByRole('dialog', { name: 'Add leftovers' });
      await expect(dialog).toBeVisible();

      const dialogBox = await boundingBoxOf(dialog);
      expect(
        dialogBox.height,
        'dialog must fit inside the viewport'
      ).toBeLessThanOrEqual(size.height);

      // Both completion actions must be on screen before any scrolling.
      for (const name of ['Cancel', 'Add leftovers']) {
        const action = dialog.getByRole('button', { name, exact: true });
        await expect(action).toBeVisible();
        const box = await boundingBoxOf(action);
        expect(
          box.y + box.height,
          `${name} was below the fold`
        ).toBeLessThanOrEqual(size.height + 1);
        expect(box.y).toBeGreaterThanOrEqual(-1);
      }

      // Actions stay pinned once the fields are scrolled.
      await dialog
        .locator('form')
        .evaluate((form) => form.scrollTo(0, form.scrollHeight));
      const cancel = dialog.getByRole('button', {
        name: 'Cancel',
        exact: true,
      });
      const cancelBox = await boundingBoxOf(cancel);
      expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(
        size.height + 1
      );

      await cancel.click();
      await expect(dialog).toBeHidden();
    });
  }
});

test.describe('mobile recipe sections', () => {
  test('links instruction terms to inventory details and the cooking wiki', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await page.goto('/recipes/recipe-starter-garlic-butter-rice');
    await expect(
      page.getByRole('heading', { name: 'Garlic Butter Rice', exact: true })
    ).toBeVisible();

    const instructions = page
      .getByRole('heading', { name: 'Instructions' })
      .locator('xpath=ancestor::section[1]');
    await expect(
      instructions.getByRole('link', { name: 'butter' }).first()
    ).toHaveAttribute('href', /^\/ingredients\/ingredient-/);
    await expect(
      instructions.getByRole('link', { name: 'saucepan' })
    ).toHaveAttribute('href', /^\/cooking-tools#tool-tool-/);
    await expect(
      instructions.getByRole('link', { name: 'minced' })
    ).toHaveAttribute('href', '/cooking-actions#mince');

    await instructions.getByRole('link', { name: 'saucepan' }).click();
    await expect(page).toHaveURL(/\/cooking-tools#tool-tool-/);
    const saucepanDefinition = page.getByRole('heading', {
      name: 'Saucepan',
      level: 3,
    });
    await expect(saucepanDefinition).toBeInViewport();
    await expect(saucepanDefinition).toBeFocused();

    await page.goBack();
    await expect(
      page.getByRole('heading', { name: 'Garlic Butter Rice', exact: true })
    ).toBeVisible();
    const restoredInstructions = page
      .getByRole('heading', { name: 'Instructions' })
      .locator('xpath=ancestor::section[1]');
    await restoredInstructions.getByRole('link', { name: 'minced' }).click();
    await expect(page).toHaveURL(/\/cooking-actions#mince$/);
    await expect(
      page.getByRole('heading', { name: 'Cooking action wiki', exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Cooking action index', { exact: true })
    ).toBeVisible();
    const minceDefinition = page.locator('#mince');
    await expect(
      minceDefinition.locator('xpath=ancestor::section[1]')
    ).toContainText('Cut an ingredient into very fine pieces');
    await expect(minceDefinition).toBeInViewport();
    await expect(minceDefinition).toBeFocused();
  });

  for (const lng of ['en', 'en-XA', 'en-Arab']) {
    test(`wraps recipes and ingredients outside user collections at 320px in ${lng}`, async ({
      page,
    }) => {
      await page.setViewportSize(NARROW_VIEWPORT);
      await page.goto(`discovery?lng=${lng}`);

      const rows = page.locator('main [role="region"]');
      await expect(rows).toHaveCount(2);
      await expect(
        rows.first().getByRole('heading', { name: 'Butter-Fried Eggs' })
      ).toHaveCount(1);
      await expect(
        rows.first().getByRole('heading', { name: 'Chicken Fajitas' })
      ).toHaveCount(0);
      await expect(
        rows.last().getByRole('heading', { name: 'Beef broth' })
      ).toHaveCount(1);

      for (const row of await rows.all()) {
        const preview = row.locator('img').first();
        await expect(preview).toBeVisible();
        await expect
          .poll(() =>
            preview.evaluate(
              (image: HTMLImageElement) => image.complete && image.naturalWidth
            )
          )
          .toBeGreaterThan(0);

        const layout = await row.evaluate((element) => ({
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
        }));
        expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
        for (const card of await row.getByRole('article').all()) {
          const bounds = await boundingBoxOf(card);
          expect(bounds.x).toBeGreaterThanOrEqual(0);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(
            NARROW_VIEWPORT.width
          );
        }
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth
        )
      ).toBeLessThanOrEqual(0);
    });
  }

  test('adds individual discovery items and confirms persisted changes', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await navigateViaMenu(page, 'Discovery');

    const recipeScroller = page.getByRole('region', {
      name: 'Recipes outside your library',
    });
    const recipeCard = recipeScroller
      .getByRole('heading', { name: 'Butter-Fried Eggs' })
      .locator('xpath=ancestor::article[1]');
    await recipeCard.getByRole('button', { name: 'Add' }).click();

    await expect(
      page.getByRole('status', {
        name: /Butter-Fried Eggs was added to your recipes/,
      })
    ).toBeVisible();
    await expect(
      recipeScroller.getByRole('heading', { name: 'Butter-Fried Eggs' })
    ).toHaveCount(0);
    await expect(
      recipeScroller.getByRole('heading', { name: 'Pantry Pancakes' })
    ).toHaveCount(1);

    const ingredientScroller = page.getByRole('region', {
      name: 'Ingredients outside your kitchen',
    });
    const ingredientCard = ingredientScroller
      .getByRole('heading', { name: 'Beef broth' })
      .locator('xpath=ancestor::article[1]');
    await ingredientCard.getByRole('button', { name: 'Add' }).click();

    await expect(
      page.getByRole('status', {
        name: /Beef broth was added to your kitchen/,
      })
    ).toBeVisible();
    await expect(
      ingredientScroller.getByRole('heading', { name: 'Beef broth' })
    ).toHaveCount(0);

    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Discovery', exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Butter-Fried Eggs' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Pantry Pancakes' })
    ).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Beef broth' })).toHaveCount(
      0
    );
  });

  test('expands filters only when they are needed', async ({ page }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await navigateViaMenu(page, 'My Recipes');

    const filters = page.getByRole('button', {
      name: 'Filters',
      exact: true,
    });
    const search = page.getByLabel('Search recipes');
    const filterLabel = filters.getByText('Filters');
    const filterPanel = page.getByRole('complementary', {
      name: 'Recipe filters',
    });
    const sections = page.getByRole('tablist', { name: 'Recipe sections' });
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await expect(filterLabel).toBeHidden();
    await expect(filterPanel).toBeHidden();
    await expect(sections).toBeHidden();
    await expect(search).toBeVisible();
    await expect(page.getByText('18 of 18 recipes')).toBeVisible();

    await filters.click();
    await expect(filters).toHaveAttribute('aria-expanded', 'true');
    await expect(filterPanel).toBeVisible();
    await expect(filterPanel).toHaveCSS('position', 'fixed');
    await expect(sections).toBeVisible();
    await expect(search).toBeVisible();
    await search.fill('Braised Beef and Carrots');
    await expect(page.getByText('1 of 18 recipes')).toBeVisible();
    await expect(
      page.getByRole('link', {
        name: 'Braised Beef and Carrots',
        exact: true,
      })
    ).toBeVisible();

    await filterPanel.getByRole('button', { name: 'Close filters' }).click();
    await expect(filterPanel).toBeHidden();
    await expect(search).toBeVisible();
    await expect(page.getByText('1 of 18 recipes')).toBeVisible();
  });

  test('shows every section tab without hidden horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await navigateViaMenu(page, 'My Recipes');

    const filters = page.getByRole('button', {
      name: 'Filters',
      exact: true,
    });
    const tablist = page.getByRole('tablist', { name: 'Recipe sections' });
    await filters.click();
    await expect(tablist).toBeVisible();

    const overflow = await tablist.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    const tabs = tablist.getByRole('tab');
    const count = await tabs.count();
    expect(count).toBeGreaterThan(2);

    const viewportWidth = NARROW_VIEWPORT.width;
    for (let index = 0; index < count; index += 1) {
      const tab = tabs.nth(index);
      await expect(tab).toBeVisible();
      const box = await boundingBoxOf(tab);
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 1);
      // Each tab must also be operable, not merely laid out on screen.
      await tab.click();
      await expect(tablist).toBeHidden();
      await expect(filters).toHaveAttribute('aria-expanded', 'false');
      await expect(filters).toBeVisible();
      await filters.click();
      await expect(tablist).toBeVisible();
      await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
    }
  });

  // WCAG 1.4.10: a card clips what runs past its edge, so a button that
  // doesn't fit is cut off rather than making the page scroll sideways. The
  // pseudo-locales' labels are longer, and right to left the button runs past
  // the left edge, so the controls are found by their IDs.
  for (const language of ['en', 'en-XA', 'en-Arab']) {
    test(`shows each cookbook library card's whole button in ${language}`, async ({
      page,
    }) => {
      await page.setViewportSize(NARROW_VIEWPORT);
      await page.goto(`/recipes/cookbooks?lng=${language}`);
      await page.locator('[aria-controls="recipe-filter-controls"]').click();
      await page.locator('#recipes-library-tab').click();

      const cards = page.locator('#recipes-library-panel article');
      await expect(cards.first()).toBeVisible();
      const count = await cards.count();
      expect(count).toBeGreaterThan(0);
      for (let index = 0; index < count; index += 1) {
        const card = cards.nth(index);
        const [cardBox, buttonBox] = await Promise.all([
          boundingBoxOf(card),
          boundingBoxOf(card.getByRole('button')),
        ]);
        const title = await card.getByRole('heading').textContent();
        expect(buttonBox.x, `${title}: button's start`).toBeGreaterThanOrEqual(
          cardBox.x - 1
        );
        expect(
          buttonBox.x + buttonBox.width,
          `${title}: button's end`
        ).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
      }
    });
  }
});

test.describe('mobile ingredient details', () => {
  test('aligns header actions and inventory detail rows', async ({ page }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await navigateViaMenu(page, 'Ingredients');
    await page.getByRole('link', { name: 'Butter', exact: true }).click();
    await expect(
      page.getByRole('link', { name: 'Back to ingredients' })
    ).toHaveCount(0);

    const updateQuantity = page.getByRole('button', {
      name: 'Update quantity',
    });
    const addToShoppingList = page.getByRole('button', {
      name: 'Add to shopping list',
    });
    const edit = page.getByRole('link', { name: 'Edit' });
    const actionBoxes = await Promise.all([
      updateQuantity.boundingBox(),
      addToShoppingList.boundingBox(),
      edit.boundingBox(),
    ]);

    for (const actionBox of actionBoxes) {
      expect(actionBox?.width).toBe(44);
      expect(actionBox?.height).toBe(44);
      expect(actionBox?.y).toBe(actionBoxes[0]?.y);
    }
    await expect(updateQuantity.getByText('Update quantity')).toBeHidden();
    await expect(
      addToShoppingList.getByText('Add to shopping list')
    ).toBeHidden();
    await expect(edit.getByText('Edit')).toBeHidden();

    const details = page
      .getByRole('heading', { name: 'Inventory details' })
      .locator('..');
    const [statusLabel, statusValue, categoryLabel] = await Promise.all([
      details.getByText('Status', { exact: true }).boundingBox(),
      details.getByText('Not available', { exact: true }).boundingBox(),
      details.getByText('Category', { exact: true }).boundingBox(),
    ]);
    expect(statusValue?.x).toBeGreaterThan(statusLabel?.x ?? 0);
    expect((categoryLabel?.y ?? 0) - (statusLabel?.y ?? 0)).toBeGreaterThan(24);

    await updateQuantity.click();
    const quantityDialog = page.getByRole('dialog', {
      name: 'Update Butter quantity',
    });
    const [dialogBox, headingBox, quantityTypeBox] = await Promise.all([
      boundingBoxOf(quantityDialog),
      boundingBoxOf(
        quantityDialog.getByRole('heading', {
          name: 'Update Butter quantity',
        })
      ),
      boundingBoxOf(
        quantityDialog.getByRole('group', { name: 'Quantity type' })
      ),
    ]);
    expect(headingBox.x - dialogBox.x).toBeGreaterThanOrEqual(16);
    expect(headingBox.y - dialogBox.y).toBeGreaterThanOrEqual(16);
    expect(quantityTypeBox.x - dialogBox.x).toBeGreaterThanOrEqual(16);
    expect(
      dialogBox.x +
        dialogBox.width -
        (quantityTypeBox.x + quantityTypeBox.width)
    ).toBeGreaterThanOrEqual(16);
    await quantityDialog.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const saveButtonBox = await boundingBoxOf(
      quantityDialog.getByRole('button', { name: 'Save quantity' })
    );
    expect(
      dialogBox.x + dialogBox.width - (saveButtonBox.x + saveButtonBox.width)
    ).toBeGreaterThanOrEqual(16);
    expect(
      dialogBox.y + dialogBox.height - (saveButtonBox.y + saveButtonBox.height)
    ).toBeGreaterThanOrEqual(16);
  });
});

test.describe('mobile inventory filters', () => {
  for (const destination of [
    { navigation: 'Leftovers', search: 'Search leftovers' },
    { navigation: 'Ingredients', search: 'Search ingredients' },
    { navigation: 'Tools', search: 'Search cooking tools' },
    { navigation: 'Locations', search: 'Search locations' },
  ]) {
    test(`expands ${destination.navigation.toLowerCase()} filters on demand`, async ({
      page,
    }) => {
      await page.setViewportSize(NARROW_VIEWPORT);
      await navigateViaMenu(page, destination.navigation);

      const filters = page.getByRole('button', {
        name: 'Filters',
        exact: true,
      });
      const search = page.getByLabel(destination.search);
      const filterPanel = page.getByRole('complementary', {
        name: 'Filter controls',
      });
      await expect(filters).toHaveAttribute('aria-expanded', 'false');
      await expect(filters.getByText('Filters')).toBeHidden();
      await expect(filterPanel).toBeHidden();
      await expect(search).toBeVisible();

      await filters.click();
      await expect(filters).toHaveAttribute('aria-expanded', 'true');
      await expect(filterPanel).toBeVisible();
      await expect(filterPanel).toHaveCSS('position', 'fixed');
      await expect(search).toBeVisible();

      await filterPanel.getByRole('button', { name: 'Close filters' }).click();
      await expect(filterPanel).toBeHidden();
      await expect(search).toBeVisible();
      await expect(filters).toBeFocused();

      await filters.click();
      await expect(filterPanel).toBeVisible();
      await filterPanel.getByRole('button', { name: 'Close filters' }).focus();
      await page.keyboard.press('Escape');
      await expect(filterPanel).toBeHidden();
      await expect(filters).toHaveAttribute('aria-expanded', 'false');
      await expect(filters).toBeFocused();
    });
  }

  test('switches ingredients between two-column grid and list views', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await navigateViaMenu(page, 'Ingredients');

    const butterCard = page.getByRole('article').filter({
      has: page.getByRole('link', { name: 'Butter', exact: true }),
    });
    const eggsCard = page.getByRole('article').filter({
      has: page.getByRole('link', { name: 'Eggs', exact: true }),
    });
    const filters = page.getByRole('button', {
      name: 'Filters',
      exact: true,
    });
    await filters.click();
    const filterPanel = page.getByRole('complementary', {
      name: 'Filter controls',
    });
    await expect(filterPanel.getByLabel('Sort by')).toBeVisible();
    await filterPanel.getByLabel('Sort direction').selectOption('descending');
    await filterPanel.getByRole('button', { name: 'Close filters' }).click();
    await expect(
      page.getByRole('article').first().getByRole('link', {
        name: 'Sugar',
        exact: true,
      })
    ).toBeVisible();
    await filters.click();
    await filterPanel.getByLabel('Sort direction').selectOption('ascending');
    await filterPanel.getByRole('button', { name: 'Close filters' }).click();

    const expectColumns = async (columns: 1 | 2) => {
      const butter = await boundingBoxOf(butterCard);
      const eggs = await boundingBoxOf(eggsCard);

      if (columns === 2) {
        expect(Math.abs(butter.y - eggs.y)).toBeLessThanOrEqual(1);
        expect(eggs.x).toBeGreaterThan(butter.x + butter.width - 1);
      } else {
        expect(eggs.y).toBeGreaterThan(butter.y + butter.height - 1);
        expect(Math.abs(butter.x - eggs.x)).toBeLessThanOrEqual(1);
      }
    };

    await expectColumns(2);
    const butterImage = butterCard.getByRole('img', {
      name: 'Butter preview',
    });
    await expect(butterImage).toHaveCSS('filter', 'grayscale(1)');
    await expect(
      butterCard.getByRole('checkbox', { name: 'Butter', exact: true })
    ).toBeHidden();
    await expect(butterCard.getByText('Dairy', { exact: true })).toBeVisible();
    await expect(
      butterCard.getByRole('button', { name: 'Edit image for Butter' })
    ).toBeHidden();
    const quantityButton = butterCard.getByRole('button', {
      name: 'Set Butter quantity, currently out of stock',
    });
    await expect(quantityButton).toBeVisible();
    await expect(quantityButton).not.toHaveText('Out of stock');
    const quantityButtonBox = await boundingBoxOf(quantityButton);
    expect(quantityButtonBox.width).toBe(44);
    expect(quantityButtonBox.height).toBe(44);
    await quantityButton.click();
    const quantityDialog = page.getByRole('dialog', {
      name: 'Edit Butter quantity',
    });
    await expect(
      quantityDialog.getByText('Track the total amount and how much remains.')
    ).toHaveCount(0);
    await quantityDialog.getByRole('radio', { name: 'Imperial' }).check();
    await quantityDialog
      .getByRole('combobox', { name: 'Unit', exact: true })
      .selectOption('lb');
    await quantityDialog.getByLabel('Total quantity').fill('2');
    await expect(
      quantityDialog.getByRole('radio', { name: 'Amount' })
    ).toBeChecked();
    await quantityDialog.getByRole('radio', { name: 'Percentage' }).check();
    const percentageSlider = quantityDialog.getByRole('slider', {
      name: 'Percentage remaining',
    });
    await percentageSlider.press('ArrowRight');
    await expect(percentageSlider).toHaveValue('12.5');
    await expect(quantityDialog.getByText('Estimated: 0.25 lb')).toBeVisible();
    await percentageSlider.press('ArrowRight');
    await expect(percentageSlider).toHaveValue('25');
    await expect(quantityDialog.getByText('Estimated: 0.5 lb')).toBeVisible();
    await quantityDialog.getByRole('button', { name: 'Save quantity' }).click();
    await expect(
      butterCard.getByRole('button', {
        name: 'Set Butter quantity, currently 0.5 lb',
      })
    ).toHaveText('0.5 lb');
    await expect(butterImage).toHaveCSS('filter', 'none');
    const gridImage = await boundingBoxOf(butterImage);
    const gridName = await boundingBoxOf(
      butterCard.getByRole('link', { name: 'Butter', exact: true })
    );
    expect(gridName.y).toBeGreaterThanOrEqual(gridImage.y);
    expect(gridName.y + gridName.height).toBeLessThanOrEqual(
      gridImage.y + gridImage.height + 1
    );

    await filters.click();
    const options = page.getByRole('group', {
      name: 'Ingredient view options',
    });
    await options.getByRole('button', { name: 'List view' }).click();
    await page.getByRole('button', { name: 'Close filters' }).click();
    await expectColumns(1);
    const butterAvailability = butterCard.getByRole('checkbox', {
      name: 'Butter',
      exact: true,
      includeHidden: true,
    });
    await expect(butterAvailability).toBeHidden();
    await expect(butterAvailability).toBeChecked();
    const listCategory = butterCard.getByText('Dairy', { exact: true });
    await expect(listCategory).toBeVisible();
    await expect(
      butterCard.getByRole('button', { name: 'Edit image for Butter' })
    ).toBeHidden();
    await expect(quantityButton).toBeHidden();
    const listImage = await boundingBoxOf(butterImage);
    const listName = await boundingBoxOf(
      butterCard.getByRole('link', { name: 'Butter', exact: true })
    );
    const listCategoryBox = await boundingBoxOf(listCategory);
    expect(listImage.width).toBe(56);
    expect(listImage.height).toBe(56);
    expect(listName.x).toBeGreaterThan(listImage.x + listImage.width);
    expect(listCategoryBox.x).toBe(listName.x);
    expect(listCategoryBox.y).toBeGreaterThan(listName.y);
    await expect(
      butterCard.getByText('Location:', { exact: true })
    ).toBeHidden();
    await expect(
      butterCard.getByText('0.5 of 2 lb remaining', { exact: true })
    ).toBeHidden();

    await filters.click();
    await options.getByRole('button', { name: 'Grid view' }).click();
    await page.getByRole('button', { name: 'Close filters' }).click();
    await expectColumns(2);
    await expect(
      butterCard.getByRole('button', {
        name: 'Set Butter quantity, currently 0.5 lb',
      })
    ).toHaveText('0.5 lb');
    await expect(butterCard.getByText('Out of stock')).toHaveCount(0);
    await expect(butterImage).toHaveCSS('filter', 'none');
  });
});

test.describe('mobile page chrome', () => {
  test('shows page add actions as accessible icon buttons', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);

    const destinations = [
      { navigation: 'Leftovers', action: 'Add leftovers' },
      { navigation: 'My Recipes', action: 'New recipe' },
      { navigation: 'Ingredients', action: 'Add ingredient' },
      { navigation: 'Tools', action: 'Add tool' },
      { navigation: 'Locations', action: 'Add location' },
    ];

    for (const destination of destinations) {
      await navigateViaMenu(page, destination.navigation);
      const button = page.getByRole('main').getByRole('button', {
        name: destination.action,
      });
      const link = page.getByRole('main').getByRole('link', {
        name: destination.action,
      });
      const control = (await button.count()) > 0 ? button : link;

      await expect(control).toBeVisible();
      await expect(
        control.getByText(destination.action, { exact: true })
      ).toBeHidden();
      const box = await boundingBoxOf(control);
      expect(box.width).toBe(44);
      expect(box.height).toBe(44);
    }
  });

  test('uses the compact recipes header across primary pages', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);

    const destinations = [
      { navigation: 'Leftovers', heading: 'Leftovers' },
      { navigation: /^Recipes/, heading: 'Recipes' },
      { navigation: 'Meal plan', heading: 'Meal plan' },
      { navigation: 'Ingredients', heading: 'Ingredients' },
      { navigation: 'Tools', heading: 'Cooking tools' },
      { navigation: 'Locations', heading: 'Locations' },
      { navigation: 'Settings', heading: 'Settings' },
      { navigation: 'Home', heading: "Let's eat!" },
      { navigation: 'Discovery', heading: 'Discovery' },
    ];

    for (const destination of destinations) {
      await navigateViaMenu(page, destination.navigation);
      const heading = page.getByRole('heading', {
        name: destination.heading,
        exact: true,
      });
      await expect(heading).toBeVisible();

      const header = heading.locator('xpath=ancestor::header[1]');
      await expect(header).toBeVisible();
      const presentation = await header.evaluate((element) => {
        const title = element.querySelector('h1');
        const box = element.getBoundingClientRect();
        return {
          alignItems: getComputedStyle(element).alignItems,
          fontSize: title ? getComputedStyle(title).fontSize : null,
          iconSize: element.querySelector('svg')?.getBoundingClientRect().width,
          supportingCopyHidden: Array.from(element.querySelectorAll('p')).every(
            (paragraph) => getComputedStyle(paragraph).display === 'none'
          ),
          left: box.left,
          right: box.right,
        };
      });

      expect(presentation.alignItems).toBe('center');
      expect(presentation.fontSize).toBe('21.6px');
      expect(presentation.iconSize).toBe(24);
      expect(presentation.supportingCopyHidden).toBe(true);
      expect(presentation.left).toBeGreaterThanOrEqual(-1);
      expect(presentation.right).toBeLessThanOrEqual(NARROW_VIEWPORT.width + 1);
    }
  });

  test('resets scroll position when navigating between routes', async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await navigateViaMenu(page, 'My Recipes');
    await expect(
      page.getByRole('heading', { name: 'My Recipes', level: 1 })
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const scrolledOffset = await page.evaluate(() => window.scrollY);
    expect(
      scrolledOffset,
      'expected My Recipes to be tall enough to scroll'
    ).toBeGreaterThan(200);

    await navigateViaMenu(page, /Ingredients/);
    await expect(
      page.getByRole('heading', { name: 'Ingredients', level: 1 })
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
      'Home',
      'Discovery',
      'Leftovers',
      'Recipes',
      'Meal plan',
      'Ingredients',
      'Tools',
      'Locations',
      'Settings',
    ]) {
      const link = menu.getByRole('link', {
        name: new RegExp(`^${label}\\b`),
      });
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

test.describe('mobile touch targets', () => {
  const MIN_TOUCH_TARGET = 44;

  async function undersizedTargets(scope: Locator) {
    return scope.evaluate((root, minimum) => {
      const controls = Array.from(
        root.querySelectorAll<HTMLElement>('a[href], button')
      );
      return controls
        .map((control) => {
          const box = control.getBoundingClientRect();
          return {
            label: (
              control.getAttribute('aria-label') ||
              control.textContent ||
              ''
            )
              .trim()
              .slice(0, 40),
            width: Math.round(box.width),
            height: Math.round(box.height),
          };
        })
        .filter((entry) => entry.width > 0 && entry.height > 0)
        .filter(
          (entry) => entry.width < minimum - 0.5 || entry.height < minimum - 0.5
        );
    }, MIN_TOUCH_TARGET);
  }

  test('primary navigation links meet the minimum hit area', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByRole('button', { name: 'Open menu' }).click();
    const undersized = await undersizedTargets(
      page.getByRole('navigation', { name: 'Menu' })
    );
    expect(
      undersized,
      `undersized navigation targets: ${JSON.stringify(undersized)}`
    ).toEqual([]);
  });

  test('ingredient card and toolbar controls meet the minimum hit area', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await navigateViaMenu(page, /Ingredients/);
    await expect(
      page.getByRole('heading', { name: 'Ingredients', level: 1 })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page
      .getByRole('group', { name: 'Ingredient view options' })
      .getByRole('button', { name: 'List view' })
      .click();
    await page.getByRole('button', { name: 'Close filters' }).click();

    // Inline name/location links sit in running text, which WCAG 2.5.8 exempts,
    // so only the discrete control clusters are measured here.
    for (const selector of [
      '[class*="itemCardActions"]',
      '[class*="toolbar"]',
    ]) {
      const group = page.getByRole('main').locator(selector).first();
      await expect(group).toBeVisible();
      const undersized = await undersizedTargets(group);
      expect(
        undersized,
        `undersized targets in ${selector}: ${JSON.stringify(undersized)}`
      ).toEqual([]);
    }
  });
});
