import { expect, test } from '@playwright/test';
import { expectHeading } from './routes';

// The app's service worker answers navigations with the app's page, so a path
// the app doesn't own would open the app instead. The README and the
// statement's checks badges read badges/accessibility.json from the site, and
// opening that file in a browser with the app installed must show the file.
test("the service worker leaves the checks badge's file to the site", async ({
  page,
}) => {
  await page.goto('./');
  await expectHeading(page, "Let's eat!");
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (
    !(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
  ) {
    await page.reload();
    await expectHeading(page, "Let's eat!");
  }
  expect(
    await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
  ).toBe(true);

  // CI's site job adds the badge, so Playwright's build doesn't have one. A
  // request that reaches the network gets this one; one the worker answers
  // gets the app.
  const badge = {
    schemaVersion: 1,
    label: 'WCAG 2.2 AA checks',
    message: 'passing',
    color: '#1a7f37',
  };
  await page
    .context()
    .route('**/badges/accessibility.json', (route) =>
      route.fulfill({ json: badge })
    );
  await page.goto('badges/accessibility.json');
  expect(JSON.parse(await page.locator('body').innerText())).toEqual(badge);
});
