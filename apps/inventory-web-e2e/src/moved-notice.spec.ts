import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { appRoutes, expectHeading, resolveRoutePath } from './routes';
import { movedBaseUrl, movedBuild } from './test-builds';

// The old GitHub Pages address's last release tells readers on every page
// that Inventory has moved, with a link they choose to follow, and asks them
// to back up here and restore there (corpo's hosting runbook, step 4).
test.skip(
  !movedBaseUrl,
  "BASE_URL's deployment isn't the old address's last release."
);
test.use({ baseURL: movedBaseUrl });

/** The axe rule tags for WCAG 2.2 Level AA, the accessibility standard's target. */
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The theme flavors offered in the footer, by stored ID and button label. */
const flavors = ['Neutral', 'Herb', 'Citrus', 'Tomato', 'Oat'] as const;

/** Returns the moved notice. */
function movedNotice(page: Page) {
  return page.getByRole('complementary', {
    name: 'Inventory has moved to inventory.jnyeholt.io.',
  });
}

for (const route of appRoutes) {
  test(`the ${route.name} page says Inventory has moved`, async ({ page }) => {
    const path = await resolveRoutePath(page, route);
    await page.goto(path);
    await expectHeading(page, route.heading);
    const notice = movedNotice(page);
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      'Your inventory stays in this browser, at this address. To keep it, back it up here and restore it at the new address. This address stops serving the app on March 29, 2027.'
    );
    await expect(
      notice.getByRole('link', { name: 'inventory.jnyeholt.io' })
    ).toHaveAttribute('href', movedBuild.MOVED_TO);
    // It's beside the page, not part of it.
    await expect(
      page.getByRole('main').getByRole('complementary', {
        name: 'Inventory has moved to inventory.jnyeholt.io.',
      })
    ).toHaveCount(0);
    // Nothing takes the reader away.
    await expect(page.locator('meta[http-equiv="refresh" i]')).toHaveCount(0);
    expect(new URL(page.url()).host).toBe(new URL(path, movedBaseUrl).host);
  });
}

test('the page names the new address as its canonical URL and og:url', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    movedBuild.MOVED_TO
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    movedBuild.MOVED_TO
  );
});

test("the notice's backup link opens Back up and restore, which backs up the inventory", async ({
  page,
}) => {
  await page.goto('recipes');
  await expectHeading(page, 'Recipes');
  await movedNotice(page)
    .getByRole('link', { name: 'back it up here' })
    .click();
  await expectHeading(page, 'Settings');
  expect(new URL(page.url()).pathname).toBe('/inventory/settings');
  expect(new URL(page.url()).hash).toBe('#backup');
  const section = page.getByRole('region', { name: 'Back up and restore' });
  await expect(section).toBeFocused();
  await expect(section).toBeInViewport();

  const download = page.waitForEvent('download');
  await section.getByRole('button', { name: 'Back up all data' }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^inventory-backup-\d{4}-\d{2}-\d{2}\.json$/
  );

  // Following the link again from Settings focuses the section again.
  await page.getByRole('main').getByRole('button').first().focus();
  await movedNotice(page)
    .getByRole('link', { name: 'back it up here' })
    .click();
  await expect(section).toBeFocused();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the notice passes axe's WCAG 2.2 AA rules in every ${scheme} flavor`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    await expectHeading(page, "Let's eat!");
    const html = page.locator('html');
    if ((await html.getAttribute('data-theme')) !== scheme) {
      await page
        .getByRole('contentinfo')
        .getByRole('button', { name: `Use ${scheme} theme` })
        .click();
    }
    await expect(html).toHaveAttribute('data-theme', scheme);
    for (const flavor of flavors) {
      await page
        .getByRole('group', { name: 'Theme flavor' })
        .getByRole('button', { name: flavor, exact: true })
        .click();
      // Finishing a fade can start a link's own fade, so finish them until
      // none is left, as accessibility.spec.ts does.
      await page.evaluate(() => {
        for (let round = 0; round < 5; round++) {
          const finite = document
            .getAnimations()
            .filter(
              (animation) =>
                animation.effect?.getComputedTiming().endTime !== Infinity
            );
          if (finite.length === 0) {
            return;
          }
          for (const animation of finite) {
            animation.finish();
          }
        }
      });
      const { violations } = await new AxeBuilder({ page })
        .include('aside[aria-labelledby]')
        .withTags(wcagTags)
        .analyze();
      expect(
        violations.map(({ id, nodes }) => ({
          flavor,
          rule: id,
          nodes: nodes.map(({ target }) => target.join(' ')),
        }))
      ).toEqual([]);
    }
  });
}

test('the notice wraps at 320 CSS pixels without scrolling sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('settings');
  await expectHeading(page, 'Settings');
  await expect(movedNotice(page)).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(0);
});
