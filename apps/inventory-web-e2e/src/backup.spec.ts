import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

/** Adds a location, in a room the starter catalog lacks. */
async function addLocation(
  page: Page,
  name: string,
  room: string
): Promise<void> {
  await page.goto('locations');
  await page.getByRole('button', { name: 'Add location' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add location' });
  await dialog.getByLabel('Location name').fill(name);
  await dialog
    .getByRole('combobox', { name: 'Room', exact: true })
    .selectOption({ label: 'Add a custom room...' });
  await dialog
    .getByRole('textbox', { name: 'Custom room', exact: true })
    .fill(room);
  await dialog.getByRole('button', { name: 'Save location' }).click();
  await expect(dialog).toBeHidden();
}

/** Opens the locations page and returns the link to a location. */
async function locationLink(page: Page, name: string): Promise<Locator> {
  await page.goto('locations');
  await expect(
    page.getByRole('heading', { name: 'Locations', level: 1 })
  ).toBeVisible();
  return page.getByRole('link', { name, exact: true });
}

/** Opens Settings and returns its Back up and restore section. */
async function openBackupSection(page: Page): Promise<Locator> {
  await page.goto('settings');
  await expect(
    page.getByRole('heading', { name: 'Settings', level: 1 })
  ).toBeVisible();
  return page.getByRole('region', { name: 'Back up and restore' });
}

/** Chooses a file through the section's Restore from backup button. */
async function chooseBackup(
  page: Page,
  section: Locator,
  file: string | { name: string; mimeType: string; buffer: Buffer }
): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await section.getByRole('button', { name: 'Restore from backup' }).click();
  await (await chooser).setFiles(file);
}

test('backs up every record and restores them in place of later changes', async ({
  page,
}) => {
  await addLocation(page, 'Garage shelf', 'Shed');
  const section = await openBackupSection(page);

  const download = page.waitForEvent('download');
  await section.getByRole('button', { name: 'Back up all data' }).click();
  const backup = await download;
  expect(backup.suggestedFilename()).toMatch(
    /^inventory-backup-\d{4}-\d{2}-\d{2}\.json$/
  );
  await expect(section.getByRole('status')).toHaveText(
    `Your backup is downloading as ${backup.suggestedFilename()}.`
  );
  const backupPath = await backup.path();
  const contents = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(Object.keys(contents)).toEqual([
    'app',
    'schemaVersion',
    'exportedAt',
    'data',
  ]);
  expect(contents).toMatchObject({ app: 'inventory', schemaVersion: 1 });
  expect(Object.keys(contents.data).sort()).toEqual([
    'ingredients',
    'leftovers',
    'locations',
    'mealPlanCandidates',
    'mealPlanEntries',
    'metadata',
    'recipeBooks',
    'recipes',
    'tools',
  ]);
  expect(contents.data.locations).toContainEqual(
    expect.objectContaining({ name: 'Garage shelf', room: 'Shed' })
  );

  await addLocation(page, 'Attic shelf', 'Attic');
  await expect(await locationLink(page, 'Attic shelf')).toBeVisible();

  const restoreSection = await openBackupSection(page);
  await chooseBackup(page, restoreSection, backupPath);
  const review = restoreSection.getByRole('group', {
    name: 'Replace your inventory?',
  });
  await expect(review).toBeVisible();
  await expect(
    review.getByRole('heading', { name: 'Replace your inventory?' })
  ).toBeFocused();
  await expect(review).toContainText(/ingredients/);
  await expect(review).toContainText("can't be undone");

  await review.getByRole('button', { name: 'Replace inventory' }).click();
  await expect(restoreSection.getByRole('status')).toHaveText(
    /^Restored the backup made on .+\.$/
  );
  await expect(review).toBeHidden();
  await expect(
    restoreSection.getByRole('button', { name: 'Restore from backup' })
  ).toBeFocused();
  await expect(await locationLink(page, 'Garage shelf')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Attic shelf' })).toHaveCount(0);
});

test('refuses a file Inventory cannot restore and keeps the inventory', async ({
  page,
}) => {
  await addLocation(page, 'Garage shelf', 'Shed');
  const section = await openBackupSection(page);
  const alert = section.getByRole('alert');
  const file = (contents: unknown) => ({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(contents)),
  });

  await chooseBackup(
    page,
    section,
    file({
      app: 'sub-killer',
      schemaVersion: 1,
      exportedAt: '2027-01-04T09:30:00.000Z',
      data: {},
    })
  );
  await expect(alert).toHaveText(
    "This backup was made by sub-killer, not Inventory, so it can't be restored here. Your inventory is unchanged."
  );
  await chooseBackup(
    page,
    section,
    file({
      app: 'inventory',
      schemaVersion: 2,
      exportedAt: '2027-01-04T09:30:00.000Z',
      data: {},
    })
  );
  await expect(alert).toHaveText(
    'This backup was made by a newer version of Inventory. Update the app, then restore it. Your inventory is unchanged.'
  );
  await chooseBackup(page, section, {
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from('Not a backup'),
  });
  await expect(alert).toHaveText(
    "This file isn't an Inventory backup. Your inventory is unchanged."
  );
  await expect(section.getByRole('group')).toHaveCount(0);

  await expect(await locationLink(page, 'Garage shelf')).toBeVisible();
});
