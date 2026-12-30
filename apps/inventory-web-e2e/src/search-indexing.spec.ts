import { expect, test } from '@playwright/test';
import { appRoutes, expectHeading, resolveRoutePath } from './routes';

// The sitemap lists these pages (apps/inventory-web/src/build/search.ts). Every
// other page shows the reader's own data or a form, so the app marks it
// noindex. The server sends every route the same index.html, which can't carry
// noindex itself, so a script adds the tag.
const listed = new Set(['./', 'cooking-actions', 'cooking-tools', 'download']);

for (const route of appRoutes) {
  const indexable = listed.has(route.path) && !route.link;
  test(`the ${route.name} page is ${indexable ? 'indexable' : 'noindex'}`, async ({
    page,
  }) => {
    await page.goto(await resolveRoutePath(page, route));
    await expectHeading(page, route.heading);
    const robots = page.locator('meta[name="robots"]');
    if (indexable) {
      await expect(robots).toHaveCount(0);
    } else {
      await expect(robots).toHaveAttribute('content', 'noindex');
      await expect(robots).toHaveCount(1);
    }
  });
}

test('moving between pages adds and removes noindex', async ({ page }) => {
  const robots = page.locator('meta[name="robots"]');
  await page.goto('settings');
  await expectHeading(page, 'Settings');
  await expect(robots).toHaveAttribute('content', 'noindex');

  await page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await expectHeading(page, "Let's eat!");
  await expect(robots).toHaveCount(0);
});
