import type { ManifestOptions } from 'vite-plugin-pwa';
import type { PageMetadata } from '../i18n/page-metadata';

/** The language a web manifest is in, and where the app is served. */
export interface ManifestLocale {
  /** The language's BCP 47 tag, such as `en`. */
  language: string;
  /** The language's text direction. */
  dir: 'ltr' | 'rtl';
  /** The build's base path, such as `/` or `/inventory/`, ending in `/`. */
  base: string;
}

/**
 * Returns the installed app's manifest in one language. The name, description
 * and shortcut names come from the catalog, the same text as the page's
 * link-preview tags; the app's ID, scope, icons and shortcut URLs follow the
 * build's base path.
 *
 * @param metadata - The app's metadata in that language.
 * @param locale - The language and the build's base path.
 */
export function webManifest(
  metadata: PageMetadata,
  { language, dir, base }: ManifestLocale
): Partial<ManifestOptions> {
  const shortcutIcons = [{ src: `${base}icon-192.png`, sizes: '192x192' }];
  const shortcut = (name: string, path: string) => ({
    name,
    short_name: name,
    url: `${base}${path}`,
    icons: shortcutIcons,
  });
  return {
    id: base,
    name: metadata.name,
    short_name: metadata.shortName,
    description: metadata.description,
    lang: language,
    dir,
    theme_color: '#171b22',
    background_color: '#171b22',
    display: 'standalone',
    start_url: base,
    scope: base,
    categories: ['food', 'lifestyle'],
    icons: [
      {
        src: `${base}icon.svg`,
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: `${base}icon-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${base}icon-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${base}icon-maskable-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      shortcut(metadata.homeShortcut, ''),
      shortcut(metadata.ingredientsShortcut, 'ingredients'),
      shortcut(metadata.recipesShortcut, 'recipes'),
      shortcut(metadata.mealPlanShortcut, 'meal-plan'),
    ],
  };
}
