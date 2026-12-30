import { expect, test, type Page } from '@playwright/test';
import { expectHeading } from './routes';

// The app's service worker answers navigations with the app's page, so a path
// the app doesn't own would open the app instead.

/** Opens the app and waits until its service worker controls the page. */
async function openInstalledApp(page: Page) {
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
}

// The README and the statement's checks badges read badges/accessibility.json
// from the site, and opening that file in a browser with the app installed
// must show the file.
test("the service worker leaves the checks badge's file to the site", async ({
  page,
}) => {
  await openInstalledApp(page);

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

// Search engines don't run the service worker, but a reader with the app
// installed who opens robots.txt or sitemap.xml must see the file too.
test('the service worker leaves robots.txt and the sitemap to the site', async ({
  page,
}) => {
  await openInstalledApp(page);

  // Only a build with SITE_URL has the files, and Playwright's builds don't. A
  // request that reaches the network gets these; one the worker answers gets
  // the app.
  const files = {
    'robots.txt': {
      contentType: 'text/plain',
      body: 'User-agent: *\nAllow: /\n',
    },
    'sitemap.xml': {
      contentType: 'application/xml',
      body: '<?xml version="1.0" encoding="UTF-8"?><urlset/>',
    },
  };
  for (const [name, file] of Object.entries(files)) {
    await page.context().route(`**/${name}`, (route) => route.fulfill(file));
    const response = await page.goto(name);
    expect(response?.fromServiceWorker(), name).toBe(false);
    expect(await response?.text(), name).toBe(file.body);
  }
});
