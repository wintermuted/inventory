import { test, type Page } from '@playwright/test';
import { expectPseudoLocalized, type PseudoLocale } from './pseudo-locale-page';
import { appRoutes, resolveRoutePath } from './routes';

// Both pseudo-locales, which non-production builds generate from the English
// catalog. Each page must show only pseudo-localized text outside
// translate="no" user data, set <html lang> and dir, and not scroll sideways.
const locales: PseudoLocale[] = ['en-XA', 'en-Arab'];

/**
 * The month, weekday and day-period names `Intl` writes in dates and times.
 * Pseudo-locales have no `Intl` data of their own, so dates fall back to
 * English; a real language gets its own names from `Intl`.
 */
const intlDateNames = (() => {
  const names = new Set(['AM', 'PM']);
  for (const style of ['long', 'short'] as const) {
    const months = new Intl.DateTimeFormat('en', {
      month: style,
      timeZone: 'UTC',
    });
    const weekdays = new Intl.DateTimeFormat('en', {
      weekday: style,
      timeZone: 'UTC',
    });
    for (let index = 0; index < 12; index += 1) {
      names.add(months.format(Date.UTC(2026, index, 1, 12)));
      names.add(weekdays.format(Date.UTC(2026, 0, 4 + (index % 7), 12)));
    }
  }
  return new RegExp(`\\b(?:${[...names].join('|')})\\b`, 'g');
})();

/**
 * Returns the user data the page marks with `translate="no"`, longest first.
 * Attributes such as `aria-label` and `alt` can't mark the names they
 * interpolate, so the check allows those exact values instead.
 */
async function readUserData(page: Page): Promise<string[]> {
  const values = await page
    .locator('[translate="no"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.textContent?.trim() ?? '')
    );
  return [...new Set(values.filter(Boolean))].sort(
    (left, right) => right.length - left.length
  );
}

for (const route of appRoutes) {
  for (const locale of locales) {
    test(`${route.name} page is fully localized and fits in ${locale}`, async ({
      page,
    }) => {
      const path = await resolveRoutePath(page, route);
      // Filled in by `ready`, which runs before the page is checked.
      const allow: (string | RegExp)[] = [intlDateNames];
      await expectPseudoLocalized(page, path, {
        locale,
        allow,
        ready: async (readyPage) => {
          await readyPage.getByRole('heading', { level: 1 }).first().waitFor();
          await readyPage.waitForLoadState('networkidle');
          allow.unshift(...(await readUserData(readyPage)));
        },
      });
    });
  }
}
