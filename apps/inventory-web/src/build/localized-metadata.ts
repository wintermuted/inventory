import { createInstance } from 'i18next';
import { runnerImport, type HtmlTagDescriptor, type Plugin } from 'vite';
import type { ManifestOptions } from 'vite-plugin-pwa';
import { appMessages } from '../i18n/locales/app';
import {
  META_TAGS,
  manifestFileName,
  pageMetadata,
  type PageMetadata,
} from '../i18n/page-metadata';
import { webManifest } from './web-manifest';

/**
 * Catalogs keyed by language and then namespace, in the shape i18next loads
 * them.
 */
export type Catalogs = Readonly<
  Record<string, Readonly<Record<string, unknown>>>
>;

/** The catalogs a build loads, and the language the app is written in. */
export interface BuildCatalogs {
  /** The language the app is written in, such as `en`. */
  sourceLanguage: string;
  /** The catalogs, keyed by language. */
  catalogs: Catalogs;
}

/** One language's metadata and installed-app manifest. */
export interface LocalizedPage {
  /** The language's BCP 47 tag, such as `en-XA`. */
  language: string;
  /** The app's metadata in the language. */
  metadata: PageMetadata;
  /** The web manifest in the language. */
  manifest: Partial<ManifestOptions>;
}

/** Every language's metadata and manifest for one build. */
export interface LocalizedPages {
  /**
   * The language the app is written in. `index.html` carries its metadata, and
   * its manifest is vite-plugin-pwa's `manifest.webmanifest`.
   */
  sourceLanguage: string;
  /** One page for each language the build loads. */
  pages: LocalizedPage[];
}

/**
 * Returns the catalogs a build loads for a Vite mode. Like `config.ts`, every
 * mode except `production` adds the `en-XA` and `en-Arab` pseudo-locales. Only
 * the app's own `app` messages are included: they hold all of the metadata,
 * and the UI libraries' messages can't load outside a browser bundle.
 *
 * The Vite config can't import a workspace library's TypeScript source, so
 * this loads `@inventory/i18n` through Vite's module runner.
 *
 * @param mode - The Vite mode, such as `production`, `development`, `test` or
 *   `e2e`.
 * @param root - The app's root folder, which the module runner resolves
 *   `@inventory/i18n` from.
 */
export async function loadCatalogs(
  mode: string,
  root: string
): Promise<BuildCatalogs> {
  const { module: i18n } = await runnerImport<typeof import('@inventory/i18n')>(
    '@inventory/i18n',
    { configFile: false, root, logLevel: 'error' }
  );
  const sourceLanguage = i18n.SOURCE_LANGUAGE;
  const resources = {
    [sourceLanguage]: { translation: { app: appMessages } },
  };
  return {
    sourceLanguage,
    catalogs:
      mode === 'production'
        ? resources
        : i18n.addPseudoLocales(resources, sourceLanguage),
  };
}

/** Returns the value at a dotted key, such as `app.shortcuts.home`, or `undefined`. */
function lookup(catalog: unknown, key: string): unknown {
  let value = catalog;
  for (const part of key.split('.')) {
    value =
      value && typeof value === 'object'
        ? (value as Record<string, unknown>)[part]
        : undefined;
  }
  return value;
}

/**
 * Returns each language's metadata and web manifest, read from that
 * language's own catalog, so no language falls back to another's text.
 *
 * @param build - The catalogs to read, and the source language.
 * @param base - The build's base path, ending in `/`.
 * @throws `Error` if a catalog has no text for one of the metadata keys, or
 *   there's no catalog for the source language.
 */
export function localizedPages(
  { sourceLanguage, catalogs }: BuildCatalogs,
  base: string
): LocalizedPages {
  if (!catalogs[sourceLanguage]) {
    throw new Error(`There's no catalog for '${sourceLanguage}'.`);
  }
  const directions = createInstance();
  const pages = Object.entries(catalogs).map(([language, namespaces]) => {
    const metadata = pageMetadata((key) => {
      const text = lookup(namespaces['translation'], key);
      if (typeof text !== 'string' || !text.trim()) {
        throw new Error(
          `The '${language}' catalog has no text for '${key}', which the page metadata needs.`
        );
      }
      return text;
    });
    const manifest = webManifest(metadata, {
      language,
      dir: directions.dir(language),
      base,
    });
    return { language, metadata, manifest };
  });
  return { sourceLanguage, pages };
}

/**
 * Returns the source language's metadata and web manifest, which every build
 * ships.
 *
 * @param localized - The build's pages.
 */
export function sourcePage(localized: LocalizedPages): LocalizedPage {
  const page = localized.pages.find(
    ({ language }) => language === localized.sourceLanguage
  );
  if (!page) {
    throw new Error(`There's no page for '${localized.sourceLanguage}'.`);
  }
  return page;
}

/** Returns text with the characters that are special in HTML escaped. */
function escapeHtml(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, (character) => entities[character]);
}

/**
 * Returns the `<title>` and the description and link-preview `<meta>` tags
 * for the app's metadata, for Vite to add to `index.html`.
 *
 * @param metadata - The app's metadata in the source language.
 */
export function headTags(metadata: PageMetadata): HtmlTagDescriptor[] {
  return [
    { tag: 'title', children: escapeHtml(metadata.title), injectTo: 'head' },
    ...META_TAGS.map(({ attribute, key, text }): HtmlTagDescriptor => ({
      tag: 'meta',
      attrs: { [attribute]: key, content: metadata[text] },
      injectTo: 'head',
    })),
  ];
}

/**
 * Returns a Vite plugin that writes the page's title, description and
 * link-preview tags into the app's `index.html` in the source language, and a
 * web manifest for every other language the build loads, named by
 * {@link manifestFileName}. vite-plugin-pwa writes the source language's
 * manifest from {@link sourcePage}. The app switches the tags and the manifest
 * link to the language it shows. Other pages, such as the accessibility
 * statement, keep their own tags.
 *
 * @param localized - The build's pages, from {@link localizedPages}.
 */
export function localizedMetadata(localized: LocalizedPages): Plugin {
  return {
    name: 'inventory-localized-metadata',
    transformIndexHtml(_html, { path }) {
      if (path !== '/index.html') {
        return undefined;
      }
      return headTags(sourcePage(localized).metadata);
    },
    generateBundle() {
      for (const { language, manifest } of localized.pages) {
        if (language !== localized.sourceLanguage) {
          this.emitFile({
            type: 'asset',
            fileName: manifestFileName(language),
            source: JSON.stringify(manifest),
          });
        }
      }
    },
  };
}
