import { expect, test } from '@playwright/test';

test('required badges reflect missing supplies without counting optional ingredients', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-required-item-badges--ready&viewMode=story'
  );
  await expect(
    page.getByLabel('2 of 2 required ingredients available')
  ).toHaveText('Ingredients 2/2');
  await expect(page.getByLabel('1 of 1 required tools owned')).toHaveText(
    'Tools 1/1'
  );
  await page.goto(
    '/iframe.html?id=components-required-item-badges--missing-ingredients&viewMode=story'
  );
  await expect(
    page.getByLabel('1 of 2 required ingredients available')
  ).toHaveText('Ingredients 1/2');
  await page.screenshot({
    path: testInfo.outputPath('requirements.png'),
    fullPage: true,
  });
  await page.goto(
    '/iframe.html?id=components-required-item-badges--missing-tools&viewMode=story'
  );
  await expect(page.getByLabel('0 of 1 required tools owned')).toHaveText(
    'Tools 0/1'
  );
  await page.goto(
    '/iframe.html?id=components-required-item-badges--no-requirements&viewMode=story'
  );
  await expect(
    page.getByLabel('0 of 0 required ingredients available')
  ).toHaveText('Ingredients 0/0');
  await expect(page.getByLabel('0 of 0 required tools owned')).toHaveText(
    'Tools 0/0'
  );
});

test('ingredient picker stories retain edits by stable ingredient ID', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-ingredient-requirement-picker--unselected&viewMode=story'
  );
  const chickpeas = page.getByRole('checkbox', {
    name: 'Chickpeas',
    exact: true,
  });
  await chickpeas.click();
  await expect(chickpeas).toBeChecked();
  const quantity = page.getByRole('spinbutton', { name: 'Chickpeas quantity' });
  await expect(quantity).toHaveValue('1');
  await quantity.fill('250');
  await page.getByRole('textbox', { name: 'Chickpeas unit' }).fill('g');
  await page
    .getByRole('spinbutton', { name: 'Chickpeas estimated cost' })
    .fill('1.75');
  const tomatoes = page.getByRole('checkbox', {
    name: 'Tomatoes',
    exact: true,
  });
  await tomatoes.click();
  await expect(tomatoes).toBeChecked();
  await expect(quantity).toHaveValue('250');
  await expect(
    page.getByRole('textbox', { name: 'Chickpeas unit' })
  ).toHaveValue('g');
  await expect(
    page.getByRole('spinbutton', { name: 'Chickpeas estimated cost' })
  ).toHaveValue('1.75');
  await expect(
    page.getByRole('spinbutton', { name: 'Tomatoes quantity' })
  ).toHaveValue('1');
  await page.screenshot({
    path: testInfo.outputPath('ingredient-picker.png'),
    fullPage: true,
  });
  await chickpeas.click();
  await expect(chickpeas).not.toBeChecked();
  await expect(quantity).toHaveCount(0);
  await expect(
    page.getByRole('spinbutton', { name: 'Tomatoes quantity' })
  ).toHaveValue('1');
  await page.goto(
    '/iframe.html?id=components-ingredient-requirement-picker--empty&viewMode=story'
  );
  await expect(
    page.getByRole('group', { name: 'Required ingredients' })
  ).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test('category stories keep keyboard focus and associated panels in sync', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-category-tabs--default&viewMode=story'
  );
  const all = page.getByRole('tab', { name: 'All 3', exact: true });
  await all.focus();
  await all.press('ArrowRight');
  const pantry = page.getByRole('tab', { name: 'Pantry 2', exact: true });
  await expect(pantry).toBeFocused();
  await expect(pantry).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Pantry 2' })).toHaveText(
    'Showing Pantry'
  );
  await pantry.press('End');
  const produce = page.getByRole('tab', { name: 'Produce 1', exact: true });
  await expect(produce).toBeFocused();
  await produce.press('ArrowRight');
  await expect(all).toBeFocused();
  await expect(all).toHaveAttribute('aria-selected', 'true');
  await page.goto(
    '/iframe.html?id=components-category-tabs--many-categories&viewMode=story'
  );
  await expect(page.getByRole('tab')).toHaveCount(5);
  await page.getByRole('tab', { name: 'All 20', exact: true }).press('End');
  await expect(
    page.getByRole('tab', { name: 'Seasonings and spices 2', exact: true })
  ).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath('categories.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
  ).toBe(true);
});

test('shopping stories aggregate shared quantities and expose purchase callbacks', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-shopping-list-contents--shared-ingredients&viewMode=story'
  );
  await expect(
    page.getByRole('heading', { name: 'Shared ingredients' })
  ).toBeVisible();
  await expect(page.getByText('300 g', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Chickpea salad' })
  ).toHaveAttribute('href', '/recipes/recipe-chickpea-salad');
  await expect(
    page.getByRole('link', { name: 'Tomato toast' })
  ).toHaveAttribute('href', '/recipes/recipe-tomato-toast');
  await page.screenshot({
    path: testInfo.outputPath('shopping-list.png'),
    fullPage: true,
  });
  await page.goto(
    '/iframe.html?id=components-shopping-list-contents--added-ingredient&viewMode=story'
  );
  await expect(
    page.getByRole('button', { name: 'Set purchase quantity for Chickpeas' })
  ).toHaveText('Quantity needed');
  await expect(page.getByRole('link', { name: 'Chickpeas' })).toHaveAttribute(
    'href',
    '/ingredients/ingredient-chickpeas'
  );
  await page.goto(
    '/iframe.html?id=components-shopping-list-contents--empty&viewMode=story'
  );
  await expect(
    page.getByText('Nothing to buy for the meals in this week.')
  ).toBeVisible();
});

test('book metadata stories update draft fields and publication disclosure', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-recipe-book-metadata-fields--personal&viewMode=story'
  );
  const publication = page.getByRole('checkbox', {
    name: 'Digital edition of a published cookbook',
  });
  await expect(
    page.getByRole('textbox', { name: 'Author', exact: true })
  ).toHaveCount(0);
  await page
    .getByRole('textbox', { name: 'Category', exact: true })
    .fill('Family meals');
  await publication.click();
  await expect(publication).toBeChecked();
  await page
    .getByRole('textbox', { name: 'Author', exact: true })
    .fill('Alex Cook');
  await page
    .getByRole('textbox', { name: 'Publisher', exact: true })
    .fill('Kitchen Press');
  await page.getByRole('spinbutton', { name: 'Publication year' }).fill('2024');
  await expect(
    page.getByRole('textbox', { name: 'Category', exact: true })
  ).toHaveValue('Family meals');
  await expect(
    page.getByRole('textbox', { name: 'Author', exact: true })
  ).toHaveValue('Alex Cook');
  await expect(
    page.getByRole('spinbutton', { name: 'Publication year' })
  ).toHaveValue('2024');
  await page.screenshot({
    path: testInfo.outputPath('book-metadata.png'),
    fullPage: true,
  });
  await publication.click();
  await expect(publication).not.toBeChecked();
  await expect(
    page.getByRole('textbox', { name: 'Author', exact: true })
  ).toHaveCount(0);
  await publication.click();
  await expect(publication).toBeChecked();
  await expect(
    page.getByRole('textbox', { name: 'Author', exact: true })
  ).toHaveValue('');
  await expect(
    page.getByRole('textbox', { name: 'Category', exact: true })
  ).toHaveValue('Family meals');
  await page.goto(
    '/iframe.html?id=components-recipe-book-metadata-fields--published&viewMode=story'
  );
  await expect(
    page.getByRole('textbox', { name: 'Publisher', exact: true })
  ).toHaveValue('Kitchen Press');
  await expect(
    page.getByRole('spinbutton', { name: 'Publication year' })
  ).toHaveValue('2025');
});

test('defrost stories retain controlled values and required minute limits', async ({
  page,
}, testInfo) => {
  await page.goto(
    '/iframe.html?id=components-defrost-time-field--empty&viewMode=story'
  );
  const minutes = page.getByRole('spinbutton', {
    name: 'Defrost time required (minutes)',
  });
  await expect(minutes).toHaveValue('');
  await minutes.fill('0');
  await expect(minutes).toHaveValue('0');
  expect(
    await minutes.evaluate(
      (element) =>
        element instanceof HTMLInputElement && element.validity.rangeUnderflow
    )
  ).toBe(true);
  await minutes.fill('90');
  await expect(minutes).toHaveValue('90');
  expect(
    await minutes.evaluate(
      (element) =>
        element instanceof HTMLInputElement && element.checkValidity()
    )
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('defrost.png'),
    fullPage: true,
  });
});
