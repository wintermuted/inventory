import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';

/**
 * The router paths search engines may index, which the sitemap lists. Every
 * other route shows the reader's own data, a form, or nothing, as an unknown
 * path does, so it's marked `noindex`. `SITE_PAGES` in `src/build/search.ts`
 * lists exactly these, as its spec checks.
 */
export const INDEXABLE_ROUTES: readonly string[] = [
  '/',
  '/cooking-actions',
  '/cooking-tools',
  '/download',
];

/**
 * Returns whether search engines may index the page at a router path.
 *
 * @param pathname - The path below the app's base, as `useLocation` gives it.
 */
export function isIndexable(pathname: string): boolean {
  return INDEXABLE_ROUTES.some(
    (path) => matchPath({ path, end: true }, pathname) !== null
  );
}

/**
 * Adds `<meta name="robots" content="noindex">` to the document's head while
 * the current route isn't one the sitemap lists, and removes it on one that
 * is. Every route gets the same `index.html`, which can't carry `noindex`
 * itself because the home page uses it too, so this follows corpo's search
 * standard for single-page apps.
 */
export function useSearchIndexing(): void {
  const indexable = isIndexable(useLocation().pathname);
  useEffect(() => {
    if (indexable) {
      return undefined;
    }
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.append(meta);
    return () => meta.remove();
  }, [indexable]);
}
