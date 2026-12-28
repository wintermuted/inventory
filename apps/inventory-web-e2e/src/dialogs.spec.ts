import { expect, test, type Locator, type Page } from '@playwright/test';

/** Where focus is, relative to an open dialog. */
type FocusPlace = 'dialog' | 'browser' | string;

/**
 * Returns `dialog` when focus is inside the dialog and `browser` when no
 * element on the page has it, as when the browser's own controls do;
 * otherwise a short description of the element behind the dialog that has it.
 */
function focusPlace(dialog: Locator): Promise<FocusPlace> {
  return dialog.evaluate((element) => {
    const active = document.activeElement;
    if (element.contains(active)) {
      return 'dialog';
    }
    if (!active || active === document.body) {
      return 'browser';
    }
    const name =
      active.getAttribute('aria-label') ?? active.textContent?.trim() ?? '';
    return `${active.tagName.toLowerCase()} "${name.slice(0, 40)}"`;
  });
}

/**
 * Presses Tab, then Shift+Tab, once more than the dialog has controls, and
 * expects focus never to reach the page behind the dialog. A modal dialog
 * lets focus pass to the browser's own controls on the way round.
 */
async function expectTabStaysInside(page: Page, dialog: Locator) {
  const controls = await dialog.evaluate(
    (element) =>
      element.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
      ).length
  );
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let press = 1; press <= controls + 1; press += 1) {
      await page.keyboard.press(key);
      expect(await focusPlace(dialog), `${key} press ${press}`).toMatch(
        /^(dialog|browser)$/
      );
    }
  }
}

/**
 * Opens a dialog with Enter on its opener, then checks the keyboard path
 * through it: focus starts on `firstFocus`, Tab stays inside, Escape closes
 * it and focus returns to `returnFocus`, which defaults to the opener.
 */
async function expectDialogKeyboardPath(
  page: Page,
  {
    opener,
    dialog,
    firstFocus,
    returnFocus = opener,
  }: {
    opener: Locator;
    dialog: Locator;
    firstFocus: Locator;
    returnFocus?: Locator;
  }
) {
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(firstFocus).toBeFocused();

  await expectTabStaysInside(page, dialog);

  await firstFocus.focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(returnFocus).toBeFocused();
}

/** Opens a page and waits for its main heading. */
async function openPage(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(
    page.getByRole('heading', { level: 1, name: heading })
  ).toBeVisible();
}

/** Returns the Add button of the first day's lane for a meal time. */
function firstDayAddButton(page: Page, mealTime: string) {
  return page
    .getByRole('region', { name: 'Seven day meal calendar' })
    .getByRole('article')
    .first()
    .getByRole('region', { name: mealTime })
    .getByRole('button', { name: 'Add', exact: true });
}

test('creating a cookbook keeps the keyboard in its dialog', async ({
  page,
}) => {
  await openPage(page, 'recipes/cookbooks', 'Cookbooks');
  const dialog = page.getByRole('dialog', { name: 'Create cookbook' });

  await expectDialogKeyboardPath(page, {
    opener: page.getByRole('button', { name: 'Create cookbook', exact: true }),
    dialog,
    firstFocus: dialog.getByLabel('Title'),
  });
});

test('editing a cookbook keeps the keyboard in its dialog', async ({
  page,
}) => {
  await openPage(page, 'recipes/cookbooks', 'Cookbooks');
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
  await page.getByRole('link', { name: 'Weeknight Wins' }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Weeknight Wins' })
  ).toBeVisible();
  const dialog = page.getByRole('dialog', { name: 'Edit cookbook' });

  await expectDialogKeyboardPath(page, {
    opener: page.getByRole('button', { name: 'Edit cookbook' }),
    dialog,
    firstFocus: dialog.getByLabel('Title'),
  });
});

// At 320 CSS pixels (400% zoom), the cookbook form and its chapter editor fit
// the dialog instead of scrolling it sideways (WCAG 1.4.10).
for (const locale of ['en', 'en-XA', 'en-Arab']) {
  test(`the edit cookbook dialog fits a 320 pixel window in ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(`recipe-books/recipe-book-library-chinese?lng=${locale}`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    // The pseudo-locales accent each letter, as in "Ḗḓīŧ ƈǿǿķƀǿǿķ", and en-Arab
    // puts each word between Arabic letter marks, in a right-to-left override.
    await page
      .getByRole('button', {
        name: /^\[?[\u061c\u202e]*(Edit|Ḗḓīŧ)[\u202c\u061c]* [\u061c\u202e]*(cookbook|ƈǿǿķƀǿǿķ)/,
      })
      .click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();

    const layout = await dialog.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const controls = [
        ...element.querySelectorAll('input, textarea, select, button'),
      ].filter((control) => control.getBoundingClientRect().width > 0);
      const name = (control: Element) =>
        control.getAttribute('aria-label') ??
        (control as HTMLInputElement).labels?.[0]?.textContent?.trim() ??
        control.textContent?.trim() ??
        '';
      return {
        scrollsSideways: [element, ...element.querySelectorAll('*')]
          .filter(
            (node) =>
              !['input', 'textarea'].includes(node.localName) &&
              getComputedStyle(node).overflowX !== 'visible' &&
              node.scrollWidth > node.clientWidth + 1
          )
          .map(
            (node) =>
              `${node.localName} by ${node.scrollWidth - node.clientWidth}px`
          ),
        pastTheEdge: controls
          .filter((control) => {
            const { left, right } = control.getBoundingClientRect();
            return left < box.left - 0.5 || right > box.right + 0.5;
          })
          .map(name),
        overlapping: controls.flatMap((control, index) =>
          controls.slice(index + 1).flatMap((other) => {
            const a = control.getBoundingClientRect();
            const b = other.getBoundingClientRect();
            return a.left < b.right - 0.5 &&
              b.left < a.right - 0.5 &&
              a.top < b.bottom - 0.5 &&
              b.top < a.bottom - 0.5
              ? [`${name(control)} and ${name(other)}`]
              : [];
          })
        ),
      };
    });
    expect(layout).toEqual({
      scrollsSideways: [],
      pastTheEdge: [],
      overlapping: [],
    });

    // The chapter editor's checkboxes and page fields still work. Recipe
    // titles are data, so they stay as entered in every language.
    await dialog
      .getByRole('checkbox', { name: 'Kung Pao Chicken' })
      .first()
      .check();
    const pageField = dialog
      .getByRole('spinbutton', { name: /Kung Pao Chicken/ })
      .first();
    await pageField.fill('7');
    await expect(pageField).toHaveValue('7');
  });
}

test('the meal chooser keeps the keyboard in its dialog', async ({ page }) => {
  await openPage(page, 'meal-plan', 'Meal plan');
  const dialog = page.getByRole('dialog', { name: 'Add to Breakfast' });

  await expectDialogKeyboardPath(page, {
    opener: firstDayAddButton(page, 'Breakfast'),
    dialog,
    firstFocus: dialog.getByPlaceholder('Search leftovers and recipes'),
  });
});

test('the leftover portions dialog keeps the keyboard in it', async ({
  page,
}) => {
  await openPage(page, 'meal-plan', 'Meal plan');
  const addBreakfast = firstDayAddButton(page, 'Breakfast');
  await addBreakfast.click();
  const chooser = page.getByRole('dialog', { name: 'Add to Breakfast' });
  await chooser
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Vegetable Soup');
  const dialog = page.getByRole('dialog', { name: 'Vegetable Soup' });

  // The chooser closes as the portions dialog opens, so focus goes back to
  // the lane's Add button that opened the chooser.
  await expectDialogKeyboardPath(page, {
    opener: chooser.getByRole('button', { name: 'Add Vegetable Soup' }),
    dialog,
    firstFocus: dialog.getByRole('spinbutton', { name: 'servings to use' }),
    returnFocus: addBreakfast,
  });
  await expect(chooser).toBeHidden();
});

test('the leftover allocation dialog keeps the keyboard in it', async ({
  page,
}) => {
  await openPage(page, 'meal-plan', 'Meal plan');
  await firstDayAddButton(page, 'Lunch').click();
  const chooser = page.getByRole('dialog', { name: 'Add to Lunch' });
  await chooser
    .getByPlaceholder('Search leftovers and recipes')
    .fill('Vegetable Soup');
  await chooser.getByRole('button', { name: 'Add Vegetable Soup' }).click();
  const portions = page.getByRole('dialog', { name: 'Vegetable Soup' });
  const amount = portions.getByRole('spinbutton', {
    name: 'servings to use',
  });
  await amount.fill((await amount.getAttribute('max')) ?? '3');
  await portions.getByRole('button', { name: 'Add to meal plan' }).click();
  await expect(portions).toBeHidden();
  const ideas = page
    .getByRole('complementary')
    .getByRole('tabpanel', { name: 'Meal ideas' });
  await ideas.getByText('Planned for use', { exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Edit allocations for Vegetable Soup',
  });

  await expectDialogKeyboardPath(page, {
    opener: ideas.getByRole('button', { name: 'Edit allocations' }),
    dialog,
    firstFocus: dialog.getByRole('button', { name: 'Close allocation editor' }),
  });
});

test('the meal idea preview keeps the keyboard in its dialog', async ({
  page,
}) => {
  await openPage(page, 'meal-plan', 'Meal plan');
  const dialog = page.getByRole('dialog', { name: 'Vegetable Soup' });

  await expectDialogKeyboardPath(page, {
    opener: page
      .getByRole('complementary')
      .getByRole('tabpanel', { name: 'Meal ideas' })
      .getByRole('link', { name: 'Vegetable Soup', exact: true }),
    dialog,
    firstFocus: dialog.getByRole('button', { name: 'Close preview' }),
  });
});

/**
 * Returns the focused element's name and how many of its centre and four
 * corners, inset 3 pixels, something else covers or the window cuts off. For
 * a transparent radio button, the points are on its label, which shows it.
 * 0 means it shows in full.
 */
function focusedCoverage(page: Page): Promise<{
  name: string;
  covered: number;
  inDialog: boolean;
  isContainer: boolean;
}> {
  return page.evaluate(() => {
    const focused = document.activeElement as HTMLElement;
    const label = (focused as HTMLInputElement).labels?.[0];
    const ownBox = focused.getBoundingClientRect();
    const target =
      label &&
      (ownBox.width < 8 ||
        ownBox.height < 8 ||
        getComputedStyle(focused).opacity === '0')
        ? label
        : focused;
    const box = target.getBoundingClientRect();
    const points = [
      [box.left + box.width / 2, box.top + box.height / 2],
      [box.left + 3, box.top + 3],
      [box.right - 3, box.top + 3],
      [box.left + 3, box.bottom - 3],
      [box.right - 3, box.bottom - 3],
    ];
    const name =
      focused.getAttribute('aria-label') ??
      (label ?? focused).textContent
        ?.trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40) ??
      '';
    return {
      name,
      inDialog: focused.closest('dialog[open]') !== null,
      // Opening a dialog can focus the dialog or its scrolling form.
      isContainer: ['dialog', 'form'].includes(focused.localName),
      covered: points.filter(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        return !hit || !(target.contains(hit) || focused.contains(hit));
      }).length,
    };
  });
}

/**
 * Presses Tab through an open dialog until focus reaches the button named
 * `last`, and returns each stop on the way, that button included, that
 * doesn't show in full.
 */
async function stopsNotShown(page: Page, last: RegExp): Promise<string[]> {
  const notShown: string[] = [];
  for (let press = 0; press < 120; press += 1) {
    const stop = await focusedCoverage(page);
    expect(stop.inDialog, `focus left the dialog at ${stop.name}`).toBe(true);
    if (!stop.isContainer && stop.covered > 0) {
      notShown.push(`${stop.name}: ${stop.covered} of 5 points hidden`);
    }
    if (!stop.isContainer && last.test(stop.name)) {
      return notShown;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`focus didn't reach ${last} within 120 Tab presses`);
}

/**
 * The window sizes where the add dialogs' sticky actions bar used to cover a
 * focused field: 200% zoom, a phone held sideways, 400% zoom, a phone, and a
 * small window.
 */
const ACTION_BAR_VIEWPORTS = [
  { width: 640, height: 450 },
  { width: 915, height: 412 },
  { width: 320, height: 256 },
  { width: 375, height: 667 },
  { width: 800, height: 600 },
];

/**
 * The add and edit dialogs whose form has a sticky actions bar, with the page
 * that has them, the button that opens each, and the tab to pick if any.
 */
const ACTION_BAR_DIALOGS: {
  name: string;
  path: string;
  button: RegExp;
  tab?: string;
}[] = [
  {
    name: 'custom ingredient',
    path: 'ingredients',
    button: /^Add ingredient$/,
    tab: 'Custom ingredient',
  },
  {
    name: 'ingredient quantity',
    path: 'ingredients',
    // Narrow cards name the button "Set Butter quantity, currently …".
    button: /^(Edit quantity for |Set .+ quantity, currently)/,
  },
  { name: 'add tool', path: 'tools', button: /^Add tool$/ },
  // Ingredients share this image editor.
  { name: 'tool image', path: 'tools', button: /^Edit image for / },
  { name: 'container capacity', path: 'tools', button: /^Edit capacity for / },
  { name: 'add leftovers', path: 'leftovers', button: /^Add leftovers$/ },
  { name: 'edit leftovers', path: 'leftovers', button: /^Edit / },
];

// Tab scrolls each field into view above the dialog's Cancel and Add bar, and
// in a short window the bar follows the fields (WCAG 2.4.11).
for (const dialog of ACTION_BAR_DIALOGS) {
  test(`the ${dialog.name} dialog keeps each focused field clear of its actions`, async ({
    page,
  }) => {
    for (const viewport of ACTION_BAR_VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(dialog.path);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      await page.getByRole('button', { name: dialog.button }).first().click();
      await expect(page.locator('dialog[open]')).toBeVisible();
      if (dialog.tab) {
        const tab = page
          .locator('dialog[open]')
          .getByRole('tab', { name: dialog.tab });
        await tab.click();
        // A click on the tab moves focus into its panel on the next frame, so
        // the first stop is the panel's field, not the tab.
        await expect(tab).not.toBeFocused();
      }
      expect
        .soft(
          await stopsNotShown(page, /^Cancel$/),
          `${viewport.width}×${viewport.height}`
        )
        .toEqual([]);
    }
  });
}

/**
 * Returns how many of five points across an element, its center and four
 * corners, something else covers or the window cuts off.
 */
function hiddenPoints(element: Locator): Promise<number> {
  return element.evaluate((target) => {
    const box = target.getBoundingClientRect();
    const points = [
      [box.left + box.width / 2, box.top + box.height / 2],
      [box.left + 3, box.top + 3],
      [box.right - 3, box.top + 3],
      [box.left + 3, box.bottom - 3],
      [box.right - 3, box.bottom - 3],
    ];
    return points.filter(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return !hit || !target.contains(hit);
    }).length;
  });
}

/**
 * The window sizes at which a dialog's save error must show in full: a
 * desktop window, a phone, 200% zoom and 400% zoom.
 */
const SAVE_ERROR_VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 393, height: 851 },
  { width: 640, height: 450 },
  { width: 320, height: 256 },
];

/**
 * The dialogs with a sticky actions bar in which a reader can make a save
 * fail, with a preview image URL that isn't HTTP or HTTPS. Each has the page
 * that has it, the button that opens it, the tab to pick and the name field to
 * fill if any, and its save button.
 */
const SAVE_ERROR_DIALOGS: {
  name: string;
  path: string;
  button: RegExp;
  tab?: string;
  nameField?: string;
  save: string;
}[] = [
  {
    name: 'custom ingredient',
    path: 'ingredients',
    button: /^Add ingredient$/,
    tab: 'Custom ingredient',
    nameField: 'Name',
    save: 'Add ingredient',
  },
  {
    name: 'add tool',
    path: 'tools',
    button: /^Add tool$/,
    nameField: 'Name',
    save: 'Add tool',
  },
  // Ingredients share this image editor.
  {
    name: 'tool image',
    path: 'tools',
    button: /^Edit image for /,
    save: 'Save image',
  },
  {
    name: 'add leftovers',
    path: 'leftovers',
    button: /^Add leftovers$/,
    nameField: 'Dish name',
    save: 'Add leftovers',
  },
  {
    name: 'edit leftovers',
    path: 'leftovers',
    button: /^Edit /,
    save: 'Update',
  },
];

// A save error appears at the end of the form, where the dialog's Cancel and
// Add bar would cover it, so the form scrolls it into view above the bar
// (WCAG 3.3.1).
for (const dialog of SAVE_ERROR_DIALOGS) {
  test(`the ${dialog.name} dialog shows a save error clear of its actions`, async ({
    page,
  }) => {
    for (const viewport of SAVE_ERROR_VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(dialog.path);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      await page.getByRole('button', { name: dialog.button }).first().click();
      const open = page.locator('dialog[open]');
      await expect(open).toBeVisible();
      if (dialog.tab) {
        await open.getByRole('tab', { name: dialog.tab }).click();
      }
      if (dialog.nameField) {
        await open
          .getByLabel(dialog.nameField, { exact: true })
          .fill('Error check');
      }
      await open
        .getByLabel('Preview image URL')
        .fill('ftp://example.com/image.png');
      await open
        .getByRole('button', { name: dialog.save, exact: true })
        .click();
      const error = open.getByRole('alert');
      await expect(error).toHaveText(
        'Preview image URL must use HTTP or HTTPS.'
      );
      expect
        .soft(
          await hiddenPoints(error),
          `${viewport.width}×${viewport.height}: points of the error hidden`
        )
        .toBe(0);
    }
  });
}

// At 400% zoom the dialog is 224 pixels tall. Its heading and tabs fill most
// of it, so the catalog and the Done button must scroll into view inside it
// rather than lie under the Done bar or past the dialog's edge (WCAG 1.4.10).
for (const locale of ['en', 'en-XA', 'en-Arab']) {
  test(`the ingredient catalog can be reached at 320 × 256 in ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await page.goto(`ingredients?lng=${locale}`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    // The pseudo-locales accent each letter, as in "Ȧḓḓ īƞɠřḗḓīḗƞŧ", and en-Arab
    // puts each word between Arabic letter marks, in a right-to-left override.
    await page
      .getByRole('button', {
        name: /^\[?[\u061c\u202e]*(Add|Ȧḓḓ)[\u202c\u061c]* [\u061c\u202e]*(ingredient|īƞɠřḗḓīḗƞŧ)/,
      })
      .first()
      .click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();

    const hiddenContent = await dialog.evaluate((element) =>
      getComputedStyle(element).overflowY === 'hidden'
        ? element.scrollHeight - element.clientHeight
        : 0
    );
    expect(hiddenContent, 'pixels cut off at the dialog edge').toBeLessThan(1);

    await dialog.getByRole('tab').first().focus();
    await page.keyboard.press('Tab');
    expect(await stopsNotShown(page, /^\[?[\u061c\u202e]*(Done|Ḓǿƞḗ)/)).toEqual(
      []
    );
  });
}
