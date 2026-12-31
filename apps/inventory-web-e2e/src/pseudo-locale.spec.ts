import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectPseudoLocalized, type PseudoLocale } from './pseudo-locale-page';
import { appRoutes, resolveRoutePath } from './routes';
import { movedBaseUrl } from './test-builds';

// Both pseudo-locales, which non-production builds generate from the English
// catalog. Each page must show only pseudo-localized text outside
// translate="no" user data, set <html lang> and dir, keep each value in its
// own order in en-Arab, and not scroll sideways, in a desktop window and at 320
// CSS pixels wide (WCAG 1.4.10), where longer text has the least room.
const locales: PseudoLocale[] = ['en-XA', 'en-Arab'];

/** The narrowest supported viewport: WCAG 1.4.10 reflow at 320 CSS pixels. */
const NARROW_VIEWPORT = { width: 320, height: 568 };

for (const locale of locales) {
  test(`the app switcher uses a localized label in ${locale}`, async ({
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
    await page.goto(`?lng=${locale}`);
    await expect(
      page.getByRole('heading', { name: /./, level: 1 }).first()
    ).toBeVisible();
    const element = page.locator('wm-app-switcher');
    const label = await element.getAttribute('label');
    expect(label).toBeTruthy();
    expect(label).not.toBe('Apps');
    const button = element.getByRole('button');
    await expect(button).toHaveAccessibleName(label!);
    await button.click();
    await expect(element.getByRole('navigation')).toHaveAccessibleName(label!);
    await expect(
      element.getByRole('link', { name: 'Example app' })
    ).toBeVisible();
  });
}

for (const route of appRoutes) {
  for (const locale of locales) {
    for (const narrow of [false, true]) {
      test(`${route.name} page is fully localized and fits in ${locale}${narrow ? ' at 320px wide' : ''}`, async ({
        page,
      }) => {
        if (narrow) await page.setViewportSize(NARROW_VIEWPORT);
        const path = await resolveRoutePath(page, route);
        await expectPseudoLocalized(page, path, {
          locale,
          ready: async (readyPage) => {
            await readyPage
              .getByRole('heading', { level: 1 })
              .first()
              .waitFor();
            await readyPage.waitForLoadState('networkidle');
          },
        });
        expect(await generatedWords(page)).toEqual([]);
        // A stored preset, such as `preset:location.fridge`, shows as its
        // catalog text, never as the key.
        await expect(page.locator('body')).not.toContainText('preset:');
      });
    }
  }
}

// The accessibility statement is a page of its own, outside the app's routes.
// Its title, link back and <html lang> follow the reader's language like the
// app's, while the statement is an English document, marked lang="en" and
// translate="no".
for (const locale of locales) {
  for (const narrow of [false, true]) {
    test(`accessibility statement page is localized around its English text and fits in ${locale}${narrow ? ' at 320px wide' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize(NARROW_VIEWPORT);
      await page.route('https://img.shields.io/**', (route) =>
        route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="20"/>',
        })
      );
      await expectPseudoLocalized(page, 'accessibility/', {
        locale,
        ready: async (readyPage) => {
          await readyPage
            .getByRole('heading', {
              level: 1,
              name: 'Accessibility statement for Inventory',
            })
            .waitFor();
          await readyPage.waitForLoadState('networkidle');
        },
      });
      const statement = page.getByRole('main');
      await expect(statement).toHaveAttribute('lang', 'en');
      await expect(statement).toHaveAttribute('dir', 'ltr');
      await expect(statement).toHaveAttribute('translate', 'no');
      expect(await generatedWords(page)).toEqual([]);
    });
  }
}

// The old GitHub Pages address's last release shows a notice above every page
// that Inventory has moved. Its new address stays left to right, and its
// stop date is formatted for the reader's language.
for (const locale of locales) {
  for (const narrow of [false, true]) {
    test(`the moved notice is localized and fits in ${locale}${narrow ? ' at 320px wide' : ''}`, async ({
      page,
    }) => {
      test.skip(
        !movedBaseUrl,
        "BASE_URL's deployment isn't the old address's last release."
      );
      if (narrow) await page.setViewportSize(NARROW_VIEWPORT);
      await expectPseudoLocalized(page, `${movedBaseUrl}settings`, {
        locale,
        ready: async (readyPage) => {
          await readyPage
            .getByRole('link', { name: 'inventory.jnyeholt.io' })
            .waitFor();
          await readyPage.getByRole('heading', { level: 1 }).first().waitFor();
          await readyPage.waitForLoadState('networkidle');
        },
      });
      const address = page.getByRole('link', {
        name: 'inventory.jnyeholt.io',
      });
      await expect(address).toHaveAttribute('translate', 'no');
      expect(await generatedWords(page)).toEqual([]);
    });
  }
}

/**
 * Returns each `::before` and `::after` content string on the page that holds
 * a letter. The page check reads only the document's text, so words that CSS
 * adds would stay English unnoticed.
 */
async function generatedWords(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    for (const element of document.querySelectorAll('body *')) {
      for (const pseudo of ['::before', '::after']) {
        const { content } = getComputedStyle(element, pseudo);
        for (const [, text] of content.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
          if (/\p{L}/u.test(text)) {
            found.add(`${element.localName}${pseudo} "${text}"`);
          }
        }
      }
    }
    return [...found];
  });
}

// A card's location label is catalog text, translated with the rest of the
// page, and so is a preset location such as Fridge, which is stored as a key
// rather than as English text.
test('an ingredient card shows its label and preset location in catalog text in en-XA', async ({
  page,
}) => {
  await page.goto('ingredients?lng=en-XA');
  const butter = page.getByRole('article').filter({
    has: page.getByRole('link', { name: 'Butter', exact: true }),
  });
  // The pseudo-locale marks the value with invisible tag characters, so the
  // name isn't exactly "[Ƒřīḓɠḗŀǿ]", the en-XA text for Fridge.
  const location = butter.getByRole('link', { name: '[Ƒřīḓɠḗŀǿ]' });
  await expect(location).not.toHaveAttribute('translate', 'no');
  const line = location.locator('xpath=ancestor::small[1]');
  await expect(line).not.toHaveAttribute('translate', 'no');
  await expect(line.locator('strong')).toHaveText('Ŀǿƈȧŧīǿƞ:');
  await expect(line).not.toContainText('Location');
  await expect(line).not.toContainText('Fridge');
});

// A tool's capacity on the Tools list is a number in the reader's format.
for (const locale of ['en', ...locales]) {
  test(`a tool's capacity on the Tools list is formatted in ${locale}`, async ({
    page,
  }) => {
    const capacity: Record<string, string> = {
      en: '1,500',
      'en-XA': '1’500',
      // en-Arab groups digits with a narrow no-break space (U+202F).
      'en-Arab': '1\u202F500',
    };
    await page.goto('tools?lng=en');
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    await page
      .getByRole('button', { name: 'Edit capacity for Food storage container' })
      .click();
    const capacityDialog = page.getByRole('dialog', {
      name: 'Edit Food storage container capacity',
    });
    await capacityDialog
      .getByRole('combobox', { name: 'Capacity unit' })
      .selectOption('mL');
    await capacityDialog
      .getByRole('spinbutton', { name: 'Capacity', exact: true })
      .fill('1500');
    await capacityDialog.getByRole('button', { name: 'Save capacity' }).click();
    // The dialog closes once the capacity is saved.
    await expect(capacityDialog).toBeHidden();

    await page.goto(`tools?lng=${locale}`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    const tool = page.getByRole('article').filter({
      has: page.getByRole('checkbox', {
        name: 'Food storage container',
        exact: true,
      }),
    });
    await expect(tool).toContainText(capacity[locale]);
    if (locale === 'en') {
      await expect(tool).toContainText('Capacity: 1,500 mL');
    }
  });
}

// Preset rooms and locations are catalog text, translated with the page,
// while a room and location the user named stay as typed and aren't marked
// for translation.
test("preset rooms and locations show catalog text, and the user's own as typed, in en-XA", async ({
  page,
}) => {
  await page.goto('locations');
  await page.getByRole('button', { name: 'Add location' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add location' });
  await dialog.getByLabel('Location name').fill('Garage shelf');
  await dialog
    .getByRole('combobox', { name: 'Room', exact: true })
    .selectOption({ label: 'Add a custom room...' });
  await dialog
    .getByRole('textbox', { name: 'Custom room', exact: true })
    .fill('Shed');
  await dialog.getByRole('button', { name: 'Save location' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('locations?lng=en-XA');
  // [Ķīŧƈħḗƞŀǿř] and [Ƥȧƞŧřẏŀǿ] are the en-XA text for Kitchen and Pantry.
  const kitchen = page.getByRole('heading', {
    level: 2,
    name: '[Ķīŧƈħḗƞŀǿř]',
    exact: true,
  });
  await expect(kitchen).toBeVisible();
  await expect(kitchen).not.toHaveAttribute('translate', 'no');
  const pantry = page.getByRole('link', { name: '[Ƥȧƞŧřẏŀǿ]', exact: true });
  await expect(pantry).toBeVisible();
  await expect(pantry.locator('[translate="no"]')).toHaveCount(0);

  const shed = page.getByRole('heading', {
    level: 2,
    name: 'Shed',
    exact: true,
  });
  await expect(shed).toHaveAttribute('translate', 'no');
  const shelf = page.getByRole('link', { name: 'Garage shelf', exact: true });
  await expect(shelf.locator('[translate="no"]')).toHaveText('Garage shelf');
});

// Leftover search matches the storage area's name as the reader sees it, not
// the key it's stored as.
test('leftover search matches the storage label shown in en-XA', async ({
  page,
}) => {
  await page.goto('leftovers?lng=en-XA');
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  // Ƒřḗḗẑḗř is the en-XA text for Freezer.
  await page.getByRole('main').getByRole('searchbox').fill('Ƒřḗḗẑḗř');
  await expect(
    page.getByRole('heading', { name: 'Vegetable Soup', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Easy Butter Cookies', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Garlic Butter Rice', exact: true })
  ).toHaveCount(0);
});

// A container's capacity is a number in the reader's format, in the leftovers
// list and in the Add and Edit leftovers dialog, as on a leftover's own page.
const fifteenHundred: Record<string, string> = {
  en: '1,500',
  'en-XA': '1’500',
  // en-Arab groups digits with a narrow no-break space (U+202F).
  'en-Arab': '1\u202F500',
};
for (const locale of ['en', ...locales]) {
  test(`a leftover's container capacity is formatted in ${locale}`, async ({
    page,
  }) => {
    await page.goto('tools?lng=en');
    await page.getByRole('heading', { level: 1 }).first().waitFor();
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
      .getByRole('combobox', { name: 'Capacity unit' })
      .selectOption('mL');
    await capacityDialog
      .getByRole('spinbutton', { name: 'Capacity', exact: true })
      .fill('1500');
    await capacityDialog.getByRole('button', { name: 'Save capacity' }).click();
    // The dialog closes once the capacity is saved, after the ownership change
    // the app started first, so the next page loads both.
    await expect(capacityDialog).toBeHidden();

    const capacity = fifteenHundred[locale];
    await page.goto(`leftovers?lng=${locale}`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    const rice = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: 'Garlic Butter Rice' }),
    });
    // A leftover's buttons are Edit and then Delete.
    await rice.getByRole('button').first().click();
    const editor = page.getByRole('dialog');
    const option = editor.getByRole('option', {
      name: /Food storage container/,
    });
    await expect(option).toContainText(capacity);
    await editor
      .getByRole('combobox')
      .filter({ has: page.getByRole('option', { name: /Food storage/ }) })
      .selectOption((await option.getAttribute('value')) ?? '');
    await editor.getByRole('button', { name: /Update|Ŭƥḓȧŧḗ/ }).click();
    await expect(editor).toBeHidden();
    await expect(rice).toContainText(capacity);
    if (locale === 'en') {
      await expect(rice).toContainText(
        'Container: Food storage container (1,500 mL)'
      );
    }
  });
}

for (const locale of locales) {
  test(`a refused change shows catalog text in ${locale}`, async ({ page }) => {
    await expectPseudoLocalized(page, '/locations', {
      locale,
      ready: async (readyPage) => {
        await readyPage.getByRole('heading', { level: 1 }).first().waitFor();
        // Pantry is a preset location, so its name is pseudo-localized too.
        const pantry = readyPage.getByRole('article').filter({
          has: readyPage.getByRole('heading', { name: /Ƥȧƞŧřẏ/ }),
        });
        readyPage.once('dialog', (confirmation) => confirmation.accept());
        // The tile's buttons are Edit and then Delete, both named for it.
        await pantry
          .getByRole('button', { name: /Ƥȧƞŧřẏ/ })
          .last()
          .click();
        // Pantry still has items, so deleting it is refused with an error.
        await readyPage.getByRole('alert').waitFor();
      },
    });
  });
}

// Settings' backup section shows its messages and its review only after the
// reader backs up or chooses a file. The backup's file name and the app that
// made a refused file are isolated, so neither moves in en-Arab.
const backupStates: {
  name: string;
  reach: (page: Page, backup: Locator, restore: Locator) => Promise<void>;
}[] = [
  {
    name: 'a downloading backup',
    reach: async (page, backup) => {
      await backup.click();
      await page
        .getByRole('status')
        .filter({ hasText: /\.json/ })
        .waitFor();
    },
  },
  {
    name: "a backup's review",
    reach: async (page, backup, restore) => {
      const download = page.waitForEvent('download');
      await backup.click();
      const file = await (await download).path();
      const chooser = page.waitForEvent('filechooser');
      await restore.click();
      await (await chooser).setFiles(file);
      await page.getByRole('group').getByRole('heading').waitFor();
    },
  },
  {
    name: "another app's backup",
    reach: async (page, _backup, restore) => {
      const chooser = page.waitForEvent('filechooser');
      await restore.click();
      await (
        await chooser
      ).setFiles({
        name: 'backup.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
          JSON.stringify({
            app: '#2 sub-killer',
            schemaVersion: 1,
            exportedAt: '2027-01-04T09:30:00.000Z',
            data: {},
          })
        ),
      });
      await page.getByRole('alert').filter({ hasText: 'sub-killer' }).waitFor();
    },
  },
];

for (const state of backupStates) {
  for (const locale of locales) {
    test(`Settings shows ${state.name} in catalog text in ${locale}`, async ({
      page,
    }) => {
      await expectPseudoLocalized(page, '/settings', {
        locale,
        ready: async (readyPage) => {
          await readyPage.getByRole('heading', { level: 1 }).first().waitFor();
          const section = readyPage.locator('section', {
            has: readyPage.locator('input[type="file"]'),
          });
          const buttons = section.getByRole('button');
          await state.reach(readyPage, buttons.nth(0), buttons.nth(1));
        },
      });
    });
  }
}

// The browser draws the tab title, a confirmation and a select's options as
// plain text, with no <bdi> to hold a name. Each name in them sits between
// U+2068 and U+2069 instead, so in right to left a name such as `#2 Pantry`
// reads as typed rather than as `Pantry #2`.
for (const locale of ['en', ...locales]) {
  test(`names in the tab title, confirmations and container choices are isolated in ${locale}`, async ({
    page,
  }) => {
    const isolated = (name: string) => `\u2068${name}\u2069`;
    const confirmation = async (button: Locator) => {
      const message = new Promise<string>((resolve) => {
        page.once('dialog', (dialog) => {
          resolve(dialog.message());
          void dialog.dismiss();
        });
      });
      await button.click();
      return message;
    };
    const open = async (path: string) => {
      await page.goto(`${path}?lng=${locale}`);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
    };

    await open('recipes/recipe-starter-vegetable-fried-rice');
    await expect
      .poll(() => page.title())
      .toContain(isolated('Chinese Vegetable Fried Rice'));
    await open(
      'recipe-books/recipe-book-library-chinese/chapters/chapter-chinese-rice'
    );
    await expect
      .poll(() => page.title())
      .toContain(isolated('Rice and noodles'));
    await expect
      .poll(() => page.title())
      .toContain(isolated('Chinese Favorites'));
    await open('recipes/recipe-starter-vegetable-fried-rice/edit');
    await expect
      .poll(() => page.title())
      .toContain(isolated('Chinese Vegetable Fried Rice'));

    await open('recipes/my-recipes');
    expect(
      await confirmation(
        page.getByRole('main').getByRole('button', { name: /Roasted Garlic/ })
      )
    ).toContain(isolated('Roasted Garlic'));

    await open('recipe-books/recipe-book-library-chinese');
    expect(
      await confirmation(
        page.getByRole('main').getByRole('button', { name: /Remove|Řḗḿǿṽḗ/ })
      )
    ).toContain(isolated('Chinese Favorites'));

    await open('leftovers');
    const rice = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: 'Garlic Butter Rice' }),
    });
    // A leftover's buttons are Edit and then Delete.
    expect(await confirmation(rice.getByRole('button').last())).toContain(
      isolated('Garlic Butter Rice')
    );

    await open('locations');
    // Pantry is a preset location, so its name is the catalog's text.
    const pantry = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: /Pantry|Ƥȧƞŧřẏ/ }),
    });
    expect(await confirmation(pantry.getByRole('button').last())).toMatch(
      /\u2068[^\u2069]*(Pantry|Ƥȧƞŧřẏ)[^\u2069]*\u2069/
    );

    // Only an owned container is offered for leftovers. The app saves the
    // change after the box shows it, so the test moves on within the app,
    // not by loading a page, which could cut the save off.
    await open('tools');
    await page
      .getByRole('checkbox', { name: 'Food storage container', exact: true })
      .check();
    const navigation = page.getByRole('navigation', {
      name: /Primary|Ƥřīḿȧřẏ/,
    });
    const kitchen = navigation.getByRole('button', { name: /Kitchen|Ķīŧƈħḗƞ/ });
    await kitchen.hover();
    if ((await kitchen.getAttribute('aria-expanded')) !== 'true') {
      await kitchen.press('Enter');
    }
    await navigation
      .getByRole('link', { name: /Leftovers|Ŀḗƒŧǿṽḗřş/ })
      .first()
      .click();
    await page
      .getByRole('main')
      .getByRole('button', { name: /Add|Ȧḓḓ/ })
      .first()
      .click();
    const addDialog = page.getByRole('dialog');
    await expect(
      addDialog.getByRole('option', { name: /Food storage container/ })
    ).toContainText(isolated('Food storage container'));
    await page.keyboard.press('Escape');
    await expect(addDialog).toHaveCount(0);
    await page
      .getByRole('main')
      .getByRole('link', { name: 'Garlic Butter Rice' })
      .first()
      .click();
    await page
      .getByRole('main')
      .getByRole('button', { name: /Edit|Ḗḓīŧ/ })
      .first()
      .click();
    await expect(
      page
        .getByRole('main')
        .getByRole('option', { name: /Food storage container/ })
    ).toContainText(isolated('Food storage container'));
  });
}

// The top bar's brand, navigation, search and settings share one row when
// they fit and wrap when they don't, so in any language none of them runs past
// the window or lies under another, at any width (WCAG 1.4.10). Kept on one
// row, the search covers the end of the navigation between the menu's
// breakpoint and about 1,130 pixels, and en-XA's longer text runs past the
// window.
for (const locale of ['en', ...locales]) {
  test(`the top bar fits the window at every width in ${locale}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto(`?lng=${locale}`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    const problems: string[] = [];
    for (let width = 320; width <= 1280; width += 1) {
      await page.setViewportSize({ width, height: 720 });
      const found = await page.getByRole('banner').evaluate((header) => {
        const bar = header.firstElementChild;
        const navigation = header.querySelector('nav');
        if (!bar || !navigation) {
          throw new Error('The top bar has no row or navigation');
        }
        const name = (element: Element) =>
          element.getAttribute('aria-label') ||
          element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 30) ||
          element.querySelector('[aria-label]')?.getAttribute('aria-label') ||
          element.localName;
        // The navigation's items, and the search and settings in their group,
        // are checked one by one.
        const parts = [...bar.children]
          .flatMap((element) =>
            element === navigation || element.localName === 'div'
              ? [...element.children]
              : [element]
          )
          .filter(
            (element) =>
              element.checkVisibility() &&
              element.getBoundingClientRect().width > 0
          );
        const windowWidth = document.documentElement.clientWidth;
        const issues: string[] = [];
        if (document.documentElement.scrollWidth > windowWidth) {
          issues.push('the page scrolls sideways');
        }
        parts.forEach((part, index) => {
          const box = part.getBoundingClientRect();
          if (box.left < -0.5 || box.right > windowWidth + 0.5) {
            issues.push(`"${name(part)}" runs past the window`);
          }
          for (const other of parts.slice(index + 1)) {
            const otherBox = other.getBoundingClientRect();
            const across =
              Math.min(box.right, otherBox.right) -
              Math.max(box.left, otherBox.left);
            const down =
              Math.min(box.bottom, otherBox.bottom) -
              Math.max(box.top, otherBox.top);
            if (across > 1 && down > 1) {
              issues.push(`"${name(part)}" and "${name(other)}" overlap`);
            }
          }
        });
        return issues;
      });
      problems.push(...found.map((problem) => `${width}px: ${problem}`));
    }
    expect(problems).toEqual([]);
  });
}

// The layout mirrors in right to left. A CSS target that rewrites logical
// properties, such as inset-inline-end, as physical ones keyed on a list of
// right-to-left languages leaves en-Arab, which isn't in the list, unmirrored.
for (const locale of locales) {
  for (const narrow of [false, true]) {
    test(`an ingredient card's actions sit at its inline end in ${locale}${narrow ? ' at 320px wide' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize(NARROW_VIEWPORT);
      await page.goto(`ingredients?lng=${locale}`);
      const rightToLeft = locale === 'en-Arab';
      await expect(page.locator('html')).toHaveAttribute(
        'dir',
        rightToLeft ? 'rtl' : 'ltr'
      );
      const card = page
        .getByRole('main')
        .getByRole('article')
        .filter({
          has: page.getByRole('link', { name: 'Butter', exact: true }),
        });
      await expect(card).toBeVisible();
      const cardBox = await card.boundingBox();
      if (!cardBox) {
        throw new Error('The Butter card has no box');
      }
      const middle = cardBox.x + cardBox.width / 2;
      // Its buttons are named for it, such as "Edit image for Butter", or its
      // quantity badge at 320px.
      const actions = card.getByRole('button', { name: /Butter/ });
      let shown = 0;
      for (const action of await actions.all()) {
        const box = await action.boundingBox();
        if (!box || !(await action.isVisible())) continue;
        shown += 1;
        if (rightToLeft) {
          expect(
            box.x + box.width,
            'action ends left of the middle'
          ).toBeLessThan(middle);
        } else {
          expect(box.x, 'action starts right of the middle').toBeGreaterThan(
            middle
          );
        }
      }
      expect(shown, 'visible actions').toBeGreaterThan(0);
    });
  }
}

// Icons that point along the reading direction mirror with it. The cookbook
// sidebar's collapse and expand icons show a panel on the sidebar's side, with
// an arrow toward it, so they flip where the sidebar moves to the right.
for (const locale of locales) {
  for (const narrow of [false, true]) {
    test(`the cookbook sidebar's collapse and expand icons face it in ${locale}${narrow ? ' at 320px wide' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize(NARROW_VIEWPORT);
      await page.goto(
        `recipes/recipe-starter-vegetable-fried-rice?lng=${locale}`
      );
      const rightToLeft = locale === 'en-Arab';
      const mirrored = rightToLeft ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none';
      const heading = page.getByRole('heading', { level: 1 }).first();
      const sidebar = page.getByRole('main').locator('aside');
      await expect(heading).toBeVisible();
      await expect(sidebar).toBeVisible();
      if (!narrow) {
        // Beside the recipe, the sidebar is at its inline start.
        const headingBox = await heading.boundingBox();
        const sidebarBox = await sidebar.boundingBox();
        if (!headingBox || !sidebarBox) {
          throw new Error('The recipe heading or the sidebar has no box');
        }
        if (rightToLeft) {
          expect(sidebarBox.x).toBeGreaterThan(headingBox.x + headingBox.width);
        } else {
          expect(sidebarBox.x + sidebarBox.width).toBeLessThan(headingBox.x);
        }
      }

      const collapse = sidebar.getByRole('button');
      await expect(collapse).toHaveCount(1);
      await expect(collapse.locator('svg')).toHaveCSS('transform', mirrored);
      await collapse.click();
      const expand = sidebar.getByRole('button');
      await expect(sidebar.getByRole('navigation')).toHaveCount(0);
      await expect(expand.locator('svg')).toHaveCSS('transform', mirrored);
    });
  }
}

/** The page's metadata and the web manifest it links, as a browser reads them. */
interface Metadata {
  /** The document title. */
  title: string;
  /** Each metadata `<meta>` tag's content, by its name or property. */
  tags: Record<string, string | null>;
  /** The manifest the page links. */
  manifest: {
    id: string;
    name: string;
    short_name: string;
    description: string;
    lang: string;
    dir: string;
    start_url: string;
    icons: unknown[];
    shortcuts: { name: string; short_name: string; url: string }[];
  };
}

/** Reads the metadata of the page that's open, and fetches its manifest. */
async function readMetadata(page: Page): Promise<Metadata> {
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  const tags: Metadata['tags'] = {};
  for (const [attribute, key] of [
    ['name', 'description'],
    ['property', 'og:site_name'],
    ['property', 'og:title'],
    ['property', 'og:description'],
    ['name', 'twitter:title'],
    ['name', 'twitter:description'],
    ['name', 'apple-mobile-web-app-title'],
  ]) {
    tags[key] = await page
      .locator(`head meta[${attribute}="${key}"]`)
      .getAttribute('content');
  }
  const href = await page
    .locator('head link[rel="manifest"]')
    .getAttribute('href');
  const response = await page.request.get(new URL(href ?? '', page.url()).href);
  expect(response.ok(), `${href} loads`).toBe(true);
  return {
    title: await page.title(),
    tags,
    manifest: (await response.json()) as Metadata['manifest'],
  };
}

// The build writes English metadata into index.html, and a manifest for each
// pseudo-locale; the app switches them to the language it shows. Every text
// must be pseudo-localized, and the manifest the build wrote must match the
// catalog text the app put in the page.
for (const locale of locales) {
  test(`the page metadata and installed-app manifest are in ${locale}`, async ({
    page,
  }) => {
    await page.goto('./');
    const english = await readMetadata(page);
    await page.goto(`./?lng=${locale}`);
    const localized = await readMetadata(page);

    // en-Arab writes each word right to left between Arabic letter marks.
    const pseudoLocalized =
      locale === 'en-Arab' ? /^\[\u061c\u202e[^]+\]$/ : /^\[[^]+\]$/;
    const texts: [string, string | null, string | null][] = [
      ...Object.keys(english.tags).map(
        (key): [string, string | null, string | null] => [
          key,
          localized.tags[key],
          english.tags[key],
        ]
      ),
      ['name', localized.manifest.name, english.manifest.name],
      [
        'short_name',
        localized.manifest.short_name,
        english.manifest.short_name,
      ],
      [
        'description',
        localized.manifest.description,
        english.manifest.description,
      ],
      ...english.manifest.shortcuts.map(
        (shortcut, index): [string, string | null, string | null] => [
          `shortcut ${shortcut.url}`,
          localized.manifest.shortcuts[index]?.name ?? null,
          shortcut.name,
        ]
      ),
    ];
    for (const [field, text, englishText] of texts) {
      expect(text, field).toMatch(pseudoLocalized);
      expect(text, field).not.toBe(englishText);
    }

    // The tab names the page, such as "Home | Inventory", while the link
    // previews describe the app. The title's message starts with a value,
    // which the right-to-left marks don't wrap, so only its brackets show
    // it's pseudo-localized; the page check above covers its text.
    expect(localized.title, 'title').toMatch(/^\[[^]+\]$/);
    expect(localized.title, 'title').not.toBe(english.title);
    expect(localized.title, 'title').not.toBe(localized.tags['og:title']);
    expect(localized.tags['twitter:title']).toBe(localized.tags['og:title']);
    expect(localized.manifest).toMatchObject({
      name: localized.tags['og:site_name'],
      short_name: localized.tags['apple-mobile-web-app-title'],
      description: localized.tags['description'],
      lang: locale,
      dir: locale === 'en-Arab' ? 'rtl' : 'ltr',
      id: english.manifest.id,
      start_url: english.manifest.start_url,
      icons: english.manifest.icons,
    });
    expect(
      localized.manifest.shortcuts.map(({ url }) => url),
      'shortcut URLs'
    ).toEqual(english.manifest.shortcuts.map(({ url }) => url));
  });
}

// Text a person typed shows in its own direction, whatever the page's. On a
// right-to-left page, the English sample data inside translate="no" must read
// left to right, so its punctuation stays at its end, and every text field
// must take its direction from what's typed in it, keeping the page's while
// its placeholder shows. A field can also hold catalog text, such as a
// preset category, which en-Arab writes right to left like an Arabic word.
for (const route of appRoutes) {
  test(`${route.name} page shows user data in its own direction in en-Arab`, async ({
    page,
  }) => {
    const path = await resolveRoutePath(page, route);
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}lng=en-Arab`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    const problems = await page.evaluate(() => {
      const found: string[] = [];
      // Text whose first strong character is a Latin letter. en-Arab starts
      // each catalog word with an Arabic letter mark (U+061C), which is
      // strong and right to left.
      const latin = /^[^\p{L}\u061c]*\p{Script=Latin}/u;
      for (const root of document.querySelectorAll('[translate="no"]')) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? '';
          const parent = node.parentElement;
          if (!parent || !latin.test(text) || !parent.checkVisibility()) {
            continue;
          }
          if (getComputedStyle(parent).direction !== 'ltr') {
            found.push(
              `"${text.trim()}" in <${parent.localName}> reads right to left`
            );
          }
        }
      }
      for (const field of document.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement
      >('input, textarea')) {
        if (
          !['text', 'search', 'url', 'textarea'].includes(field.type) ||
          !field.checkVisibility()
        ) {
          continue;
        }
        const name =
          field.labels?.[0]?.textContent?.trim() ||
          field.getAttribute('aria-label') ||
          field.id;
        if (field.getAttribute('dir') !== 'auto') {
          found.push(`field "${name}" has no dir="auto"`);
          continue;
        }
        const direction = getComputedStyle(field).direction;
        if (latin.test(field.value) && direction !== 'ltr') {
          found.push(
            `field "${name}" holding "${field.value}" reads right to left`
          );
        }
        if (field.matches(':placeholder-shown') && direction !== 'rtl') {
          found.push(`empty field "${name}" isn't right to left`);
        }
      }
      return found;
    });
    expect(problems).toEqual([]);
  });
}

// The case the manual pass found: the recipe's description ends with a full
// stop, which must stay at the end of the text on a right-to-left page rather
// than move to the start of its line.
test("a recipe description's full stop stays at its end in en-Arab", async ({
  page,
}) => {
  await page.goto('recipes/recipe-starter-vegetable-fried-rice?lng=en-Arab');
  const description = page
    .getByText('A weeknight fried rice recipe', { exact: false })
    .first();
  await expect(description).toBeVisible();
  const placement = await description.evaluate((element) => {
    const text = element.textContent ?? '';
    const range = document.createRange();
    const node = element.firstChild;
    if (!node || !text.endsWith('.')) return null;
    range.setStart(node, text.length - 1);
    range.setEnd(node, text.length);
    const stop = range.getBoundingClientRect();
    range.setStart(node, 0);
    const lines = [...range.getClientRects()].filter(
      (rect) => Math.abs(rect.top - stop.top) < 1 && rect.width > 0
    );
    return {
      stopRight: stop.right,
      lineLeft: Math.min(...lines.map((rect) => rect.left)),
      lineRight: Math.max(...lines.map((rect) => rect.right)),
    };
  });
  if (!placement) {
    throw new Error("The recipe's description doesn't end with a full stop");
  }
  // Left to right, the full stop ends the last line, at its right.
  expect(placement.stopRight).toBeCloseTo(placement.lineRight, 0);
  expect(placement.stopRight).toBeGreaterThan(placement.lineLeft + 1);
});
