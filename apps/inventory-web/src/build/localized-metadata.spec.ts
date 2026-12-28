import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addPseudoLocales, SOURCE_LANGUAGE } from '@inventory/i18n';
import type { HtmlTagDescriptor } from 'vite';
import { appMessages } from '../i18n/locales/app';
import { METADATA_KEYS, manifestFileName } from '../i18n/page-metadata';
import {
  headTags,
  loadCatalogs,
  localizedMetadata,
  localizedPages,
  sourcePage,
  type BuildCatalogs,
} from './localized-metadata';

const appRoot = join(import.meta.dirname, '../..');
const english = { translation: { app: appMessages } };
const sourceOnly: BuildCatalogs = {
  sourceLanguage: SOURCE_LANGUAGE,
  catalogs: { [SOURCE_LANGUAGE]: english },
};
const withPseudoLocales: BuildCatalogs = {
  sourceLanguage: SOURCE_LANGUAGE,
  catalogs: addPseudoLocales({ en: english }, SOURCE_LANGUAGE),
};

/** Returns a pseudo-locale's `app` messages, which have English's keys. */
const pseudoApp = (language: 'en-XA' | 'en-Arab') =>
  (withPseudoLocales.catalogs[language] as typeof english).translation.app;

/** Returns `index.html` as the build writes it, with the plugin's head tags. */
function builtEntryPage(tags: HtmlTagDescriptor[]): Document {
  const page = new DOMParser().parseFromString(
    readFileSync(join(appRoot, 'index.html'), 'utf8'),
    'text/html'
  );
  for (const { tag, attrs, children } of tags) {
    const element = page.createElement(tag);
    for (const [name, value] of Object.entries(attrs ?? {})) {
      element.setAttribute(name, `${value}`);
    }
    element.innerHTML = typeof children === 'string' ? children : '';
    page.head.append(element);
  }
  return page;
}

describe('the entry page', () => {
  const localized = localizedPages(sourceOnly, '/');
  const page = builtEntryPage(headTags(sourcePage(localized).metadata));
  const meta = (key: string) =>
    page
      .querySelector(`meta[name="${key}"], meta[property="${key}"]`)
      ?.getAttribute('content');

  it('takes its title, description and names from the English catalog', () => {
    expect(page.title).toBe(appMessages.documentTitle);
    expect(meta('description')).toBe(appMessages.description);
    expect(meta('og:site_name')).toBe(appMessages.name);
    expect(meta('apple-mobile-web-app-title')).toBe(appMessages.shortName);
  });

  it('repeats the page title and description in link previews', () => {
    expect([meta('og:title'), meta('twitter:title')]).toEqual([
      page.title,
      page.title,
    ]);
    expect([meta('og:description'), meta('twitter:description')]).toEqual([
      meta('description'),
      meta('description'),
    ]);
    expect(meta('twitter:card')).toBe('summary');
  });

  it("names no host, so the build can give it any site's address", () => {
    expect(readFileSync(join(appRoot, 'index.html'), 'utf8')).not.toMatch(
      /\bhttps?:\/\//
    );
    expect(meta('og:url')).toBeUndefined();
  });

  it('has one of each tag, so the plugin is their only source', () => {
    expect(page.querySelectorAll('title')).toHaveLength(1);
    for (const key of [
      'description',
      'og:site_name',
      'og:title',
      'apple-mobile-web-app-title',
    ]) {
      expect(
        page.querySelectorAll(`meta[name="${key}"], meta[property="${key}"]`),
        key
      ).toHaveLength(1);
    }
  });

  it('gives the installed app the same names and description', () => {
    expect(sourcePage(localized).manifest).toMatchObject({
      name: meta('og:site_name'),
      short_name: meta('apple-mobile-web-app-title'),
      description: meta('description'),
      lang: 'en',
      dir: 'ltr',
    });
  });
});

describe('loadCatalogs', () => {
  it('loads only the source language for production', async () => {
    expect(await loadCatalogs('production', appRoot)).toEqual(sourceOnly);
  }, 30_000);

  it('adds the pseudo-locales as the app does in every other mode', async () => {
    expect(await loadCatalogs('e2e', appRoot)).toEqual(withPseudoLocales);
  }, 30_000);
});

describe('localizedPages', () => {
  it.each(['en-XA', 'en-Arab'] as const)(
    "gives %s its own metadata and manifest, from that language's catalog",
    (language) => {
      const localized = localizedPages(withPseudoLocales, '/kitchen/');
      const page = localized.pages.find(
        (candidate) => candidate.language === language
      );
      const app = pseudoApp(language);
      expect(page?.metadata).toEqual({
        title: app.documentTitle,
        description: app.description,
        name: app.name,
        shortName: app.shortName,
        homeShortcut: app.shortcuts.home,
        ingredientsShortcut: app.shortcuts.ingredients,
        recipesShortcut: app.shortcuts.recipes,
        mealPlanShortcut: app.shortcuts.mealPlan,
      });
      const source = sourcePage(localized).metadata;
      for (const field of Object.keys(
        METADATA_KEYS
      ) as (keyof typeof METADATA_KEYS)[]) {
        expect(page?.metadata[field], field).not.toBe(source[field]);
      }
      expect(page?.manifest).toMatchObject({
        id: '/kitchen/',
        name: app.name,
        short_name: app.shortName,
        description: app.description,
        lang: language,
        dir: language === 'en-Arab' ? 'rtl' : 'ltr',
        start_url: '/kitchen/',
        shortcuts: [
          { name: app.shortcuts.home, url: '/kitchen/' },
          { name: app.shortcuts.ingredients, url: '/kitchen/ingredients' },
          { name: app.shortcuts.recipes, url: '/kitchen/recipes' },
          { name: app.shortcuts.mealPlan, url: '/kitchen/meal-plan' },
        ],
      });
    }
  );

  it('fails when a catalog has no text for a metadata key', () => {
    const { description: _description, ...app } = appMessages;
    expect(() =>
      localizedPages(
        {
          sourceLanguage: 'en',
          catalogs: { en: english, fr: { translation: { app } } },
        },
        '/'
      )
    ).toThrow(
      "The 'fr' catalog has no text for 'app.description', which the page metadata needs."
    );
    expect(() =>
      localizedPages(
        {
          sourceLanguage: 'en',
          catalogs: {
            en: {
              translation: {
                app: {
                  ...appMessages,
                  shortcuts: { ...appMessages.shortcuts, mealPlan: ' ' },
                },
              },
            },
          },
        },
        '/'
      )
    ).toThrow("no text for 'app.shortcuts.mealPlan'");
  });
});

describe('headTags', () => {
  it('escapes the title, which Vite writes as raw HTML', () => {
    const [title] = headTags({
      ...sourcePage(localizedPages(sourceOnly, '/')).metadata,
      title: 'Pots & <Pans>',
    });
    expect(title).toMatchObject({
      tag: 'title',
      children: 'Pots &amp; &lt;Pans&gt;',
    });
  });
});

describe('localizedMetadata', () => {
  /**
   * Runs the plugin's hooks and returns the head tags for the page at path
   * and the emitted files.
   */
  function runPlugin(build: BuildCatalogs, path = '/index.html') {
    const localized = localizedPages(build, '/');
    const plugin = localizedMetadata(localized);
    const call = (hook: unknown, context: object, ...args: unknown[]) =>
      (hook as (this: object, ...args: unknown[]) => unknown).call(
        context,
        ...args
      );
    const tags = call(plugin.transformIndexHtml, {}, '', { path }) as
      | HtmlTagDescriptor[]
      | undefined;
    const files = new Map<string, unknown>();
    call(plugin.generateBundle, {
      emitFile: ({ fileName, source }: { fileName: string; source: string }) =>
        files.set(fileName, JSON.parse(source)),
    });
    return { localized, tags, files };
  }

  it('adds English head tags and no extra manifest to production builds', () => {
    const { localized, tags, files } = runPlugin(sourceOnly);
    expect(tags).toEqual(headTags(sourcePage(localized).metadata));
    expect([...files.keys()]).toEqual([]);
  });

  it('writes a manifest for each pseudo-locale outside production', () => {
    const { localized, tags, files } = runPlugin(withPseudoLocales);
    expect(tags).toEqual(headTags(sourcePage(localized).metadata));
    expect([...files.keys()]).toEqual([
      manifestFileName('en-XA'),
      manifestFileName('en-Arab'),
    ]);
    expect(files.get(manifestFileName('en-Arab'))).toMatchObject({
      name: pseudoApp('en-Arab').name,
      lang: 'en-Arab',
      dir: 'rtl',
    });
  });

  it("leaves another page's own title and description alone", () => {
    expect(runPlugin(sourceOnly, '/accessibility/index.html').tags).toBe(
      undefined
    );
  });
});
