import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'What can I cook?' })).toBeVisible();
});

test('tracks inventory and makes a recipe cookable', async ({ page }) => {
  await page.getByRole('link', { name: 'Ingredients' }).click();
  await page.getByLabel('Flour').check();
  await page.getByLabel('Eggs').check();

  await page.getByRole('link', { name: 'Tools' }).click();
  await page.getByLabel('Frying pan').check();

  await page.getByRole('link', { name: 'Recipes' }).click();
  await page.getByLabel('Recipe title').fill('Simple pancakes');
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
  await expect(page.getByRole('heading', { name: 'Simple pancakes' })).toBeVisible();
  await expect(page.getByText('Ready', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Simple pancakes' })).toBeVisible();
});
