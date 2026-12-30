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
 * The build settings for the old address's last release, which tells readers
 * the app has moved (corpo's hosting runbook, step 4).
 */
export interface MovedEnv {
  /** The app's new address, such as `https://inventory.jnyeholt.io/`. */
  MOVED_TO?: string;
  /** The last day the old address serves the app, as `YYYY-MM-DD`. */
  MOVED_STOP_DATE?: string;
}

/** Where the app has moved, which the old address's last release shows. */
export interface MovedSettings {
  /** The app's new address, with a trailing slash. */
  to: string;
  /** The last day the old address serves the app, as `YYYY-MM-DD`. */
  stopDate: string;
}

/**
 * Returns where the app has moved, for the release that tells readers at the
 * old address.
 *
 * @returns The settings, or `undefined` when neither is set, as in every
 *   build except that release.
 * @throws `Error` if only one setting is set, if `MOVED_TO` isn't an absolute
 *   `https` URL without a query or fragment, or if `MOVED_STOP_DATE` isn't a
 *   real day written as `YYYY-MM-DD`.
 */
export function movedSettings(env: MovedEnv): MovedSettings | undefined {
  const to = env.MOVED_TO?.trim();
  const stopDate = env.MOVED_STOP_DATE?.trim();
  if (!to && !stopDate) {
    return undefined;
  }
  if (!to || !stopDate) {
    throw new Error('Set MOVED_TO and MOVED_STOP_DATE together, or neither.');
  }
  let url: URL;
  try {
    url = new URL(to);
  } catch {
    throw new Error(
      `MOVED_TO must be an absolute URL, such as https://inventory.jnyeholt.io/: "${env.MOVED_TO}"`
    );
  }
  if (url.protocol !== 'https:' || url.search || url.hash) {
    throw new Error(
      `MOVED_TO must be an https URL without a query or fragment: "${env.MOVED_TO}"`
    );
  }
  if (!url.pathname.endsWith('/')) {
    url.pathname += '/';
  }
  const day = /^\d{4}-\d{2}-\d{2}$/.test(stopDate)
    ? new Date(`${stopDate}T00:00:00Z`)
    : undefined;
  if (
    !day ||
    Number.isNaN(day.getTime()) ||
    !day.toISOString().startsWith(stopDate)
  ) {
    throw new Error(
      `MOVED_STOP_DATE must be a real day written as YYYY-MM-DD: "${env.MOVED_STOP_DATE}"`
    );
  }
  return { to: url.href, stopDate };
}

/**
 * Returns a Vite plugin that gives the app's page the site's address as
 * `og:url`, for link previews.
 *
 * In the old address's last release, the page names the new address instead,
 * as both `og:url` and its canonical URL, so search engines prefer it (corpo's
 * search standard). It adds nothing when the address isn't known, as in
 * development, and leaves the build's other pages, such as the accessibility
 * statement, as they are.
 *
 * @param url - The site's address from {@link siteUrl}, or `undefined` when it
 *   isn't known.
 * @param moved - Where the app has moved, from {@link movedSettings}, in the
 *   old address's last release only.
 */
export function siteUrlTag(
  url: string | undefined,
  moved?: MovedSettings
): Plugin {
  return {
    name: 'inventory-site-url',
    transformIndexHtml(_html, { path }) {
      const address = moved?.to ?? url;
      if (address === undefined || path !== '/index.html') {
        return undefined;
      }
      return [
        {
          tag: 'meta',
          attrs: { property: 'og:url', content: address },
          injectTo: 'head',
        },
        ...(moved
          ? [
              {
                tag: 'link',
                attrs: { rel: 'canonical', href: moved.to },
                injectTo: 'head' as const,
              },
            ]
          : []),
      ];
    },
  };
}
