import { test, type Page } from '@playwright/test';
import { expectPseudoLocalized, type PseudoLocale } from './pseudo-locale-page';
import { appRoutes, resolveRoutePath } from './routes';

// Both pseudo-locales, which non-production builds generate from the English
// catalog. Each page must show only pseudo-localized text outside
// translate="no" user data, set <html lang> and dir, and not scroll sideways.
const locales: PseudoLocale[] = ['en-XA', 'en-Arab'];

/** Escapes a string for use inside a regular expression. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Dates and times as `Intl` writes them, such as "Friday, Dec 25",
 * "December 21, 2026" and "8 AM". The pseudo-locales are English to `Intl`,
 * so it formats their dates exactly as in English (corpo i18n STANDARD.md,
 * "Pseudo-locales"); a real language gets its own names. Only date-shaped
 * text matches: a month name must be followed by a day, a weekday by a date,
 * and AM or PM must follow an hour, so a bare word such as "May" in UI text is
 * still reported.
 */
const intlDates = (() => {
  const months = new Set<string>();
  const weekdays = new Set<string>();
  for (const style of ['long', 'short'] as const) {
    const monthFormat = new Intl.DateTimeFormat('en', {
      month: style,
      timeZone: 'UTC',
    });
    const weekdayFormat = new Intl.DateTimeFormat('en', {
      weekday: style,
      timeZone: 'UTC',
    });
    for (let index = 0; index < 12; index += 1) {
      months.add(monthFormat.format(Date.UTC(2026, index, 1, 12)));
      weekdays.add(
        weekdayFormat.format(Date.UTC(2026, 0, 4 + (index % 7), 12))
      );
    }
  }
  // Intl may put a no-break or narrow no-break space before AM and PM, and
  // en-Arab adds bidi controls (U+202A to U+202E) around interpolated values.
  const space = '[\\s\\u00a0\\u202f\\u202a-\\u202e]+';
  const monthDay = `(?:${[...months].join('|')})${space}\\d{1,2}(?:,${space}\\d{4})?`;
  const date = `(?:(?:${[...weekdays].join('|')}),${space})?${monthDay}`;
  const time = `\\d{1,2}(?::\\d{2})?${space}(?:AM|PM)`;
  return new RegExp(`\\b(?:${date}|${time})\\b`, 'g');
})();

/**
 * Returns patterns for the user data the page marks `translate="no"`,
 * longest first. Attributes such as `aria-label` and `alt` interpolate names
 * but can't mark them, so the corpo standard ("Pseudo-locale page checks")
 * says to allow them. Each pattern matches the exact value only as a whole
 * word inside a pseudo-localized message, which the pseudo-locales wrap in
 * brackets, so the same word as unlocalized UI text is still reported.
 */
async function userDataPatterns(page: Page): Promise<RegExp[]> {
  const values = await page
    .locator('[translate="no"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.textContent?.trim() ?? '')
    );
  return [...new Set(values.filter(Boolean))]
    .sort((left, right) => right.length - left.length)
    .map(
      (value) =>
        new RegExp(
          `(?<=\\[.*)(?<![A-Za-z])${escapeRegExp(value)}(?![A-Za-z])(?=.*\\])`,
          'gs'
        )
    );
}

for (const route of appRoutes) {
  for (const locale of locales) {
    test(`${route.name} page is fully localized and fits in ${locale}`, async ({
      page,
    }) => {
      const path = await resolveRoutePath(page, route);
      // Filled in by `ready`, which runs before the page is checked.
      const allow: (string | RegExp)[] = [intlDates];
      await expectPseudoLocalized(page, path, {
        locale,
        allow,
        ready: async (readyPage) => {
          await readyPage.getByRole('heading', { level: 1 }).first().waitFor();
          await readyPage.waitForLoadState('networkidle');
          allow.unshift(...(await userDataPatterns(readyPage)));
        },
      });
    });
  }
}

for (const locale of locales) {
  test(`a refused change shows catalog text in ${locale}`, async ({ page }) => {
    const allow: (string | RegExp)[] = [intlDates];
    await expectPseudoLocalized(page, '/locations', {
      locale,
      allow,
      ready: async (readyPage) => {
        await readyPage.getByRole('heading', { level: 1 }).first().waitFor();
        const pantry = readyPage.getByRole('article').filter({
          has: readyPage.getByRole('heading', { name: 'Pantry', exact: true }),
        });
        readyPage.once('dialog', (confirmation) => confirmation.accept());
        // The tile's buttons are Edit and then Delete, both named for it.
        await pantry
          .getByRole('button', { name: /Pantry/ })
          .last()
          .click();
        // Pantry still has items, so deleting it is refused with an error.
        await readyPage.getByRole('alert').waitFor();
        allow.unshift(...(await userDataPatterns(readyPage)));
      },
    });
  });
}
