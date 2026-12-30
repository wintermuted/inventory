import { execFileSync } from 'node:child_process';
import type { Plugin } from 'vite';
import { STATEMENT_PAGE } from './accessibility-statement';

// What search engines read at the site's root, robots.txt and sitemap.xml,
// following the search standard in wintermuted/corpo (search/STANDARD.md).
//
// SITE_PAGES has every page of the site: the paths of app.tsx's router, the
// accessibility statement, which is a page of its own, and the component
// catalog under storybook/. Each is either listed in the sitemap or left out
// with the reason. search.spec.ts fails when app.tsx has a path that isn't
// there, and the build fails when it writes an HTML page that isn't, so no page
// is listed or left out by accident. The app marks every route it doesn't list
// noindex (INDEXABLE_ROUTES in src/app/search-indexing.ts), and the spec checks
// the two lists agree.

/** A page search engines may index, so the sitemap lists it. */
export interface ListedPage {
  /** The page's path on the site, such as `/download`. */
  path: string;
  /**
   * The files the page's content comes from, relative to the app's root,
   * `apps/inventory-web`, which date its `lastmod`.
   */
  sources: readonly string[];
}

/** A page the sitemap leaves out. */
export interface LeftOutPage {
  /** The page's path on the site, such as `/settings`. */
  path: string;
  /** Why search engines shouldn't index it. */
  leftOut: string;
}

/** A page of the site, and whether the sitemap lists it. */
export type SitePage = ListedPage | LeftOutPage;

/** An address the sitemap lists. */
export interface SitemapEntry {
  /** The page's canonical URL. */
  url: string;
  /**
   * When the page's content last changed, as an ISO 8601 date and time such as
   * `2026-12-29T11:01:03-08:00`, or `undefined` when the build can't tell.
   */
  lastmod?: string;
}

/**
 * The sources every page of the router shares: the HTML the server sends, and
 * the text of the app and its shell.
 */
const APP_PAGE = [
  'index.html',
  'src/i18n/locales/app.ts',
  '../../libs/ui/src/lib/locales/en.ts',
];

/** The sources of the pages `@inventory/feature-recipes` shows. */
const RECIPES_PAGE = [
  ...APP_PAGE,
  '../../libs/feature-recipes/src/lib/feature-recipes.tsx',
  '../../libs/feature-recipes/src/lib/locales/recipes.en.ts',
];

/** Every page of the site, and whether the sitemap lists it. */
export const SITE_PAGES: readonly SitePage[] = [
  { path: '/', sources: RECIPES_PAGE },
  { path: '/cooking-actions', sources: RECIPES_PAGE },
  // A first visit, and so every crawler, sees the starter catalog's tools.
  {
    path: '/cooking-tools',
    sources: [...RECIPES_PAGE, '../../libs/data-access/src/lib/data-access.ts'],
  },
  { path: '/download', sources: [...APP_PAGE, 'src/app/install-page.tsx'] },
  {
    path: '/accessibility/',
    sources: [STATEMENT_PAGE, '../../docs/accessibility.md'],
  },
  {
    path: '/discovery',
    leftOut:
      "It suggests the recipes and ingredients the reader's kitchen doesn't have yet.",
  },
  {
    path: '/search',
    leftOut: "It shows the results of a search of the reader's own data.",
  },
  { path: '/kitchen', leftOut: "A view of the reader's own kitchen." },
  { path: '/ingredients', leftOut: "A view of the reader's own ingredients." },
  {
    path: '/ingredients/:ingredientId/edit',
    leftOut: "A form that edits one of the reader's ingredients.",
  },
  {
    path: '/ingredients/:ingredientId',
    leftOut: "One of the reader's ingredients.",
  },
  { path: '/tools', leftOut: "A view of the reader's own tools." },
  {
    path: '/tools/:toolId/edit',
    leftOut: "A form that edits one of the reader's tools.",
  },
  { path: '/tools/:toolId', leftOut: "One of the reader's tools." },
  { path: '/locations', leftOut: "A view of the reader's own locations." },
  {
    path: '/locations/:locationId/edit',
    leftOut: "A form that edits one of the reader's locations.",
  },
  {
    path: '/locations/:locationId',
    leftOut: "One of the reader's locations.",
  },
  { path: '/leftovers', leftOut: "A view of the reader's own leftovers." },
  {
    path: '/leftovers/:leftoverId',
    leftOut: "One of the reader's leftovers.",
  },
  {
    path: '/recipes',
    leftOut: "A view of the reader's own recipes and which they can cook.",
  },
  { path: '/recipes/my-recipes', leftOut: 'The recipes the reader wrote.' },
  { path: '/recipes/cookbooks', leftOut: "The reader's own cookbooks." },
  { path: '/recipes/new', leftOut: 'A form for a new recipe.' },
  {
    path: '/recipes/:recipeId/edit',
    leftOut: "A form that edits one of the reader's recipes.",
  },
  {
    path: '/recipe-books/:recipeBookId/chapters/:chapterId',
    leftOut: "A chapter of one of the reader's cookbooks.",
  },
  {
    path: '/recipe-books/:recipeBookId',
    leftOut: "One of the reader's cookbooks.",
  },
  { path: '/recipes/:recipeId', leftOut: "One of the reader's recipes." },
  {
    path: '/meal-plan/shopping-list',
    leftOut: "The reader's own shopping list.",
  },
  { path: '/meal-plan', leftOut: "The reader's own meal plan." },
  { path: '/tags', leftOut: "The tags on the reader's recipes." },
  { path: '/tags/:tag', leftOut: "The reader's recipes with one tag." },
  {
    path: '/settings',
    leftOut: "The reader's settings, backups and sync.",
  },
  {
    path: '/storybook/',
    leftOut:
      'The component catalog, for contributors, which _headers marks noindex.',
  },
];

/** Returns whether a page is one the sitemap lists. */
export function isListed(page: SitePage): page is ListedPage {
  return 'sources' in page;
}

/**
 * Returns `robots.txt`: every crawler may read every page, for search results
 * and for AI answers. It says nothing about AI training, which neither grants
 * nor refuses permission, and blocks no crawler (corpo ADR 0010).
 *
 * @param site - The site's address from `siteUrl()` in `site.ts`, which the
 *   `Sitemap` line names.
 */
export function robotsTxt(site: string): string {
  return [
    'User-agent: *',
    'Content-Signal: search=yes, ai-input=yes',
    'Allow: /',
    '',
    `Sitemap: ${new URL('sitemap.xml', site).href}`,
    '',
  ].join('\n');
}

/**
 * Returns a page's address on the site.
 *
 * @param path - The page's path, such as `/download`.
 * @param site - The site's address from `siteUrl()` in `site.ts`.
 */
export function pageUrl(path: string, site: string): string {
  return new URL(path.replace(/^\//, ''), site).href;
}

/**
 * Returns the path Cloudflare serves a built page at, with the default
 * `html_handling`, `auto-trailing-slash`: `index.html` at its folder, and any
 * other page without `.html`, so `help.html` is `/help`.
 *
 * @param file - The page's path in the build, with `/` between folders.
 */
export function filePath(file: string): string {
  return `/${file.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')}`;
}

/**
 * Returns the pages the sitemap lists, after checking them against the pages
 * the build writes.
 *
 * @param files - Every file the build writes, relative to its folder.
 * @param pages - The site's pages. Defaults to {@link SITE_PAGES}.
 * @throws `Error` if the build writes an HTML page that `pages` doesn't have,
 *   if a listed page whose path ends in `/` has no HTML page in the build, or
 *   if no page is listed.
 */
export function sitemapPages(
  files: readonly string[],
  pages: readonly SitePage[] = SITE_PAGES
): ListedPage[] {
  const built = new Map(
    files
      .filter((file) => file.endsWith('.html'))
      .map((file) => [filePath(file), file])
  );
  for (const [path, file] of built) {
    if (!pages.some((page) => page.path === path)) {
      throw new Error(
        `The build writes ${file}, which the sitemap neither lists nor leaves out. Add ${path} to SITE_PAGES in apps/inventory-web/src/build/search.ts.`
      );
    }
  }
  const listed = pages.filter(isListed);
  if (listed.length === 0) {
    throw new Error('The sitemap has no page to list.');
  }
  for (const { path } of listed) {
    if (path.endsWith('/') && !built.has(path)) {
      throw new Error(
        `The sitemap lists ${path}, but the build writes no page for it.`
      );
    }
  }
  return listed;
}

/** Returns text with the characters that are special in XML escaped. */
function escapeXml(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  };
  return text.replace(/[&<>"']/g, (character) => entities[character]);
}

/**
 * Returns `sitemap.xml` listing the pages. A page whose `lastmod` isn't known
 * has none, since search engines stop trusting dates that are wrong. It has no
 * `priority` or `changefreq`, which Google ignores, and no `hreflang`
 * alternates, since no language has its own addresses.
 */
export function sitemapXml(entries: readonly SitemapEntry[]): string {
  const urls = entries.flatMap(({ url, lastmod }) => [
    '  <url>',
    `    <loc>${escapeXml(url)}</loc>`,
    ...(lastmod === undefined
      ? []
      : [`    <lastmod>${escapeXml(lastmod)}</lastmod>`]),
    '  </url>',
  ]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Returns when any of the files last changed: the date of the newest Git
 * commit to them, which is never the build's own date. It follows first parents
 * only, so a change merged from a branch dates to its merge, when it reached the
 * site, not to the branch's commit.
 *
 * @param paths - The files, relative to `cwd`.
 * @param cwd - The folder to run Git in, inside the repository.
 * @returns The commit's date as an ISO 8601 date and time, or `undefined` when
 *   Git can't say: no paths, no commit to them, no Git, or a shallow clone, such
 *   as `actions/checkout`'s default, which would date every file to the newest
 *   commit.
 */
export function lastChange(
  paths: readonly string[],
  cwd: string
): string | undefined {
  if (paths.length === 0) {
    return undefined;
  }
  const git = (...args: string[]): string =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  try {
    if (git('rev-parse', '--is-shallow-repository') !== 'false') {
      return undefined;
    }
    return (
      git('log', '-1', '--first-parent', '--format=%cI', '--', ...paths) ||
      undefined
    );
  } catch {
    // Outside a Git repository, or without Git, the date isn't known.
    return undefined;
  }
}

/**
 * Returns a Vite plugin that adds `robots.txt` and `sitemap.xml` to the build,
 * once every page is in it. Both need the site's address for absolute URLs, so
 * a build without one, such as a local build, has neither.
 *
 * @param site - The site's address from `siteUrl()` in `site.ts`, or
 *   `undefined` when the build shouldn't have the files.
 * @throws `Error` from the build as {@link sitemapPages} does.
 */
export function searchFiles(site: string | undefined): Plugin {
  let root = '';
  return {
    name: 'inventory:search-files',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root;
    },
    generateBundle: {
      // After Vite adds the HTML pages.
      order: 'post',
      handler(_options, bundle) {
        if (site === undefined) {
          return;
        }
        const entries = sitemapPages(Object.keys(bundle)).map(
          ({ path, sources }) => ({
            url: pageUrl(path, site),
            lastmod: lastChange(sources, root),
          })
        );
        this.emitFile({
          type: 'asset',
          fileName: 'robots.txt',
          source: robotsTxt(site),
        });
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: sitemapXml(entries),
        });
      },
    },
  };
}
