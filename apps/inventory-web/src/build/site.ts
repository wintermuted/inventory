import type { Plugin } from 'vite';

/** The deploy settings that say where the web build is served. */
export interface SiteEnv {
  /**
   * The path the build is served under, such as `/inventory/`. Needed only
   * when the site's address isn't known, or for a build served below it, such
   * as a pull request's preview; otherwise the path comes from `SITE_URL`.
   */
  BASE_PATH?: string;
  /**
   * The site's address, such as `https://example.com/inventory/`. The build
   * takes its base path from it and gives it to link previews as `og:url`.
   */
  SITE_URL?: string;
}

/**
 * Returns the site's address with a trailing slash, so page URLs resolve
 * inside it.
 *
 * @param value - The `SITE_URL` setting. Empty or missing means the address
 *   isn't known.
 * @returns The address, or `undefined` when the setting is empty or missing.
 * @throws `Error` if the setting isn't an absolute `http` or `https` URL, or
 *   has a query or fragment.
 */
export function siteUrl(value: string | undefined): string | undefined {
  const setting = value?.trim();
  if (!setting) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(setting);
  } catch {
    throw new Error(
      `SITE_URL must be an absolute URL, such as https://example.com/inventory/: "${value}"`
    );
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`SITE_URL must be an http or https URL: "${value}"`);
  }
  if (url.search || url.hash) {
    throw new Error(`SITE_URL can't have a query or fragment: "${value}"`);
  }
  if (!url.pathname.endsWith('/')) {
    url.pathname += '/';
  }
  return url.href;
}

/**
 * Returns the path the web build is served under, with a leading and trailing
 * slash.
 *
 * It's `BASE_PATH` when that's set, otherwise the path of `SITE_URL`,
 * otherwise `/`, so a build without deploy settings works at a domain's root.
 * A `BASE_PATH` below the path of `SITE_URL` is a build served inside the
 * site, such as a pull request's preview at `/inventory/pr-preview/pr-1/`.
 *
 * @throws `Error` if `BASE_PATH` doesn't start with `/` or is outside the path
 *   of `SITE_URL`, or if `SITE_URL` isn't valid (see {@link siteUrl}).
 */
export function basePath(env: SiteEnv): string {
  const url = siteUrl(env.SITE_URL);
  const urlPath = url === undefined ? undefined : new URL(url).pathname;
  const setting = env.BASE_PATH?.trim();
  if (!setting) {
    return urlPath ?? '/';
  }
  if (!setting.startsWith('/')) {
    throw new Error(
      `BASE_PATH must start with "/", such as /inventory/: "${env.BASE_PATH}"`
    );
  }
  const path = setting.endsWith('/') ? setting : `${setting}/`;
  if (urlPath !== undefined && !path.startsWith(urlPath)) {
    throw new Error(
      `BASE_PATH "${path}" isn't inside the path of SITE_URL, "${urlPath}"`
    );
  }
  return path;
}

/**
 * Returns a Vite plugin that gives the app's page the site's address as
 * `og:url`, for link previews.
 *
 * It adds nothing when the address isn't known, as in development, and leaves
 * the build's other pages, such as the accessibility statement, as they are.
 *
 * @param url - The site's address from {@link siteUrl}, or `undefined` when it
 *   isn't known.
 */
export function siteUrlTag(url: string | undefined): Plugin {
  return {
    name: 'inventory-site-url',
    transformIndexHtml(_html, { path }) {
      if (url === undefined || path !== '/index.html') {
        return undefined;
      }
      return [
        {
          tag: 'meta',
          attrs: { property: 'og:url', content: url },
          injectTo: 'head',
        },
      ];
    },
  };
}
