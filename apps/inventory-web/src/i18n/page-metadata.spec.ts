import { addPseudoLocales } from '@inventory/i18n';
import i18n, { resources } from './config';
import {
  manifestFileName,
  pageMetadata,
  showPageMetadata,
} from './page-metadata';

const pseudo = addPseudoLocales(resources, 'en');
const english = resources.en.translation.app;

beforeEach(() => {
  document.head.innerHTML = `
    <meta name="description" content="English description" />
    <meta property="og:site_name" content="English name" />
    <meta property="og:title" content="English title" />
    <meta property="og:description" content="English description" />
    <meta name="twitter:title" content="English title" />
    <meta name="twitter:description" content="English description" />
    <meta name="apple-mobile-web-app-title" content="English short name" />
    <link rel="manifest" href="/inventory/manifest.webmanifest" />`;
});

afterAll(() => i18n.changeLanguage('en'));

const meta = (selector: string) =>
  document.head.querySelector(`meta[${selector}]`)?.getAttribute('content');
const manifestHref = () =>
  document.head.querySelector('link[rel="manifest"]')?.getAttribute('href');

test('shows the metadata and switches the manifest, then switches back to the source one', () => {
  const metadata = pageMetadata((key) => key);
  showPageMetadata(document, metadata, manifestFileName('en-XA'));
  expect([
    meta('name="description"'),
    meta('property="og:site_name"'),
    meta('name="apple-mobile-web-app-title"'),
  ]).toEqual(['app.description', 'app.name', 'app.shortName']);
  expect([meta('property="og:title"'), meta('name="twitter:title"')]).toEqual([
    'app.documentTitle',
    'app.documentTitle',
  ]);
  expect(manifestHref()).toBe('/inventory/manifest.en-XA.webmanifest');
  showPageMetadata(document, metadata, manifestFileName('en-Arab'));
  expect(manifestHref()).toBe('/inventory/manifest.en-Arab.webmanifest');
  showPageMetadata(document, metadata, undefined);
  expect(manifestHref()).toBe('/inventory/manifest.webmanifest');
});

test('leaves a page without a manifest link alone', () => {
  document.head.querySelector('link')?.remove();
  showPageMetadata(
    document,
    pageMetadata(() => 'text'),
    manifestFileName('en-XA')
  );
  expect(document.head.querySelector('link')).toBeNull();
});

test('keeps the page metadata and manifest in the language the app shows', async () => {
  await i18n.changeLanguage('en-Arab');
  const app = (pseudo['en-Arab'] as typeof resources.en).translation.app;
  expect(meta('name="description"')).toBe(app.description);
  expect(meta('property="og:site_name"')).toBe(app.name);
  expect(meta('name="twitter:title"')).toBe(app.documentTitle);
  expect(meta('name="apple-mobile-web-app-title"')).toBe(app.shortName);
  expect(manifestHref()).toBe('/inventory/manifest.en-Arab.webmanifest');
  await i18n.changeLanguage('en-GB');
  expect(meta('name="description"')).toBe(english.description);
  expect(meta('name="apple-mobile-web-app-title"')).toBe(english.shortName);
  expect(manifestHref()).toBe('/inventory/manifest.webmanifest');
});
