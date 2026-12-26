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
    // starts each run with a right-to-left override.
    await page
      .getByRole('button', { name: /^\[?\u202e?(Edit cookbook|Ḗḓīŧ ƈǿǿķƀǿǿķ)/ })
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
