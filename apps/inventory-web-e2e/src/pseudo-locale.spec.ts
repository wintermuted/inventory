import { expect, test, type Page } from '@playwright/test';
import { expectPseudoLocalized, type PseudoLocale } from './pseudo-locale-page';
import { appRoutes, resolveRoutePath } from './routes';

// Both pseudo-locales, which non-production builds generate from the English
// catalog. Each page must show only pseudo-localized text outside
// translate="no" user data, set <html lang> and dir, and not scroll sideways,
// in a desktop window and at 320 CSS pixels wide (WCAG 1.4.10), where longer
// text has the least room.
const locales: PseudoLocale[] = ['en-XA', 'en-Arab'];

/** The narrowest supported viewport: WCAG 1.4.10 reflow at 320 CSS pixels. */
const NARROW_VIEWPORT = { width: 320, height: 568 };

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
      });
    }
  }
}

for (const locale of locales) {
  test(`a refused change shows catalog text in ${locale}`, async ({ page }) => {
    await expectPseudoLocalized(page, '/locations', {
      locale,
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
      },
    });
  });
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

    const pseudoLocalized =
      locale === 'en-Arab' ? /^\[\u202e[^]+\u202c\]$/ : /^\[[^]+\]$/;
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
