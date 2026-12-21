import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  appRoutes,
  expectHeading,
  resolveRoutePath,
  type AppRoute,
} from './routes';

/** The axe rule tags for WCAG 2.2 Level AA, the accessibility standard's target. */
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The narrowest supported viewport: WCAG 1.4.10 reflow at 320 CSS pixels. */
const NARROW_VIEWPORT = { width: 320, height: 568 };

/** The color schemes the footer theme toggle switches between. */
const colorSchemes = ['light', 'dark'] as const;

/** The theme flavors offered in the footer, by stored ID and button label. */
const flavors = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'herb', label: 'Herb' },
  { id: 'citrus', label: 'Citrus' },
  { id: 'tomato', label: 'Tomato' },
  { id: 'oat', label: 'Oat' },
] as const;

/** Opens a route from a fresh browser and waits for its heading. */
async function openRoute(page: Page, route: AppRoute): Promise<void> {
  await page.goto(await resolveRoutePath(page, route));
  await expectHeading(page, route.heading);
}

/** Switches the app to `scheme` with the footer theme toggle. */
async function useColorScheme(
  page: Page,
  scheme: (typeof colorSchemes)[number]
): Promise<void> {
  const html = page.locator('html');
  if ((await html.getAttribute('data-theme')) !== scheme) {
    await page
      .getByRole('contentinfo')
      .getByRole('button', { name: `Use ${scheme} theme` })
      .click();
  }
  await expect(html).toHaveAttribute('data-theme', scheme);
}

/** Switches the app to `flavor` with the footer flavor buttons. */
async function useFlavor(
  page: Page,
  flavor: (typeof flavors)[number]
): Promise<void> {
  await page
    .getByRole('group', { name: 'Theme flavor' })
    .getByRole('button', { name: flavor.label, exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-flavor', flavor.id);
}

/** Waits for finite animations and transitions, such as theme color fades. */
async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().endTime !== Infinity
        )
        .map((animation) => animation.finished.catch(() => undefined))
    )
  );
}

/**
 * Runs axe against the WCAG 2.2 AA rules and returns the violations,
 * summarized so a failure names each rule, element and reason.
 */
async function scan(page: Page) {
  await settleAnimations(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  return violations.map(({ id, impact, help, nodes }) => ({
    rule: id,
    impact,
    help,
    nodes: nodes.map(({ target, failureSummary }) =>
      `${target.join(' ')}: ${failureSummary ?? ''}`.replace(/\s+/g, ' ')
    ),
  }));
}

/** Scans the current page once per flavor of `scheme`. */
async function scanFlavors(
  page: Page,
  scheme: (typeof colorSchemes)[number]
): Promise<void> {
  await useColorScheme(page, scheme);
  for (const flavor of flavors) {
    await useFlavor(page, flavor);
    expect.soft(await scan(page), `${scheme} ${flavor.id} theme`).toEqual([]);
  }
}

for (const route of appRoutes) {
  for (const scheme of colorSchemes) {
    test(`${route.name} page has no WCAG 2.2 AA violations in ${scheme} themes`, async ({
      page,
    }) => {
      // One full axe scan per flavor.
      test.slow();
      await openRoute(page, route);
      await scanFlavors(page, scheme);
    });
  }

  test(`${route.name} page has no WCAG 2.2 AA violations at 320px wide`, async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    await openRoute(page, route);
    expect(await scan(page)).toEqual([]);
  });
}

for (const scheme of colorSchemes) {
  test(`open mobile menu has no WCAG 2.2 AA violations in ${scheme} themes`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize(NARROW_VIEWPORT);
    await page.goto('/');
    await expectHeading(page, "Let's eat!");
    await useColorScheme(page, scheme);
    for (const flavor of flavors) {
      await page.evaluate(
        (id) => localStorage.setItem('inventory-theme-flavor', id),
        flavor.id
      );
      await page.reload();
      await expectHeading(page, "Let's eat!");
      await page.getByRole('button', { name: 'Open menu' }).click();
      await expect(
        page.getByRole('navigation', { name: 'Menu' })
      ).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute(
        'data-flavor',
        flavor.id
      );
      expect.soft(await scan(page), `${scheme} ${flavor.id} theme`).toEqual([]);
    }
  });
}
