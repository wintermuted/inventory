import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { INDEXABLE_ROUTES } from '../app/search-indexing';
import {
  filePath,
  isListed,
  lastChange,
  pageUrl,
  robotsTxt,
  searchFiles,
  SITE_PAGES,
  sitemapPages,
  sitemapXml,
} from './search';

const APP = resolve(import.meta.dirname, '../..');
const SITE = 'https://example.com/inventory/';
const PAGES = ['index.html', 'accessibility/index.html'];
const LISTED = [
  '/',
  '/cooking-actions',
  '/cooking-tools',
  '/download',
  '/accessibility/',
];

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** Returns a new empty folder, which the test removes afterwards. */
function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'inventory-search-'));
  folders.push(folder);
  return folder;
}

describe('robots.txt', () => {
  it('lets every crawler in for search and AI answers, and names the sitemap', () => {
    expect(robotsTxt(SITE)).toBe(
      [
        'User-agent: *',
        'Content-Signal: search=yes, ai-input=yes',
        'Allow: /',
        '',
        'Sitemap: https://example.com/inventory/sitemap.xml',
        '',
      ].join('\n')
    );
  });
});

describe("the site's pages", () => {
  it("are every path of app.tsx's router, the statement and the catalog", () => {
    const app = readFileSync(join(APP, 'src', 'app', 'app.tsx'), 'utf8');
    const routes = [...app.matchAll(/<Route\b[^>]*?\bpath="([^"]+)"/g)].map(
      ([, path]) => path
    );

    // A route whose path the pattern misses would be left out unnoticed.
    expect(routes).toHaveLength([...app.matchAll(/<Route\b/g)].length);
    expect(routes.length).toBeGreaterThan(0);
    expect(SITE_PAGES.map(({ path }) => path).toSorted()).toEqual(
      [...routes, '/accessibility/', '/storybook/'].toSorted()
    );
  });

  it("are listed when they're public, and left out with a reason otherwise", () => {
    expect(SITE_PAGES.filter(isListed).map(({ path }) => path)).toEqual(LISTED);
    for (const page of SITE_PAGES.filter((candidate) => !isListed(candidate))) {
      expect(page).toHaveProperty('leftOut', expect.stringMatching(/\.$/));
    }
  });

  it('are the routes the app lets search engines index, and the statement', () => {
    expect(
      SITE_PAGES.filter(isListed)
        .map(({ path }) => path)
        .filter((path) => path !== '/accessibility/')
    ).toEqual(INDEXABLE_ROUTES);
  });

  it('are dated from files that exist', () => {
    for (const { path, sources } of SITE_PAGES.filter(isListed)) {
      for (const source of sources) {
        expect(existsSync(join(APP, source)), `${path}: ${source}`).toBe(true);
      }
    }
  });
});

describe("the sitemap's pages", () => {
  it('are the listed ones, at the addresses Cloudflare serves them at', () => {
    const listed = sitemapPages([
      ...PAGES,
      'assets/main.js',
      'manifest.webmanifest',
    ]);

    expect(listed.map(({ path }) => pageUrl(path, SITE))).toEqual([
      'https://example.com/inventory/',
      'https://example.com/inventory/cooking-actions',
      'https://example.com/inventory/cooking-tools',
      'https://example.com/inventory/download',
      'https://example.com/inventory/accessibility/',
    ]);
    expect(
      ['index.html', 'download.html', 'accessibility/index.html'].map(filePath)
    ).toEqual(['/', '/download', '/accessibility/']);
  });

  it('fail the build when it writes a page nobody decided on, but not a left-out one', () => {
    expect(() => sitemapPages([...PAGES, 'help.html'])).toThrow(/help\.html/);
    expect(() => sitemapPages([...PAGES, 'settings.html'])).not.toThrow();
  });

  it('fail the build when a listed page is missing, or none is listed', () => {
    expect(() => sitemapPages(['index.html'])).toThrow(/\/accessibility\//);
    expect(() =>
      sitemapPages(['index.html'], [{ path: '/', leftOut: 'A test.' }])
    ).toThrow(/no page/);
  });
});

describe('sitemap.xml', () => {
  it('lists each page with its lastmod when known, escaped for XML', () => {
    expect(
      sitemapXml([
        { url: 'https://example.com/', lastmod: '2026-12-29T11:01:03-08:00' },
        { url: 'https://example.com/?a=1&b=2' },
      ])
    ).toBe(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://example.com/</loc>
    <lastmod>2026-12-29T11:01:03-08:00</lastmod>
  </url>
  <url>
    <loc>https://example.com/?a=1&amp;b=2</loc>
  </url>
</urlset>
`);
  });
});

describe("a page's lastmod", { timeout: 30_000 }, () => {
  /**
   * Returns a commit for `git fast-import` that writes `text` to one file,
   * made at `date`.
   */
  function commit(
    ref: string,
    date: string,
    file: string,
    text: string,
    parents = ''
  ): string {
    const time = `${Date.parse(date) / 1000} ${date.slice(-6).replace(':', '')}`;
    return [
      `commit refs/heads/${ref}`,
      `committer Test <test@example.com> ${time}`,
      'data 0',
      `${parents}M 100644 inline ${file}`,
      `data ${text.length}`,
      `${text}\n`,
    ].join('\n');
  }
  // page.txt changed twice in 2026, then other.txt, then merged.txt on a
  // branch merged a month later. One import makes them all, since each Git
  // process is slow to start on Windows.
  let repository = '';
  beforeAll(() => {
    repository = mkdtempSync(join(tmpdir(), 'inventory-search-git-'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repository });
    execFileSync('git', ['fast-import', '--quiet'], {
      cwd: repository,
      input: [
        commit('main', '2026-01-02T03:04:05+00:00', 'page.txt', 'one'),
        commit('main', '2026-06-07T08:09:10-07:00', 'page.txt', 'two'),
        commit('main', '2027-01-01T00:00:00+01:00', 'other.txt', 'other'),
        commit(
          'feature',
          '2027-02-01T00:00:00-08:00',
          'merged.txt',
          'new',
          'from refs/heads/main\n'
        ),
        commit(
          'main',
          '2027-03-01T00:00:00-08:00',
          'merged.txt',
          'new',
          'merge refs/heads/feature\n'
        ),
      ].join(''),
    });
  }, 30_000);
  afterAll(() => rmSync(repository, { recursive: true, force: true }));

  it("is the newest commit to its sources, not another file's or the build's", () => {
    expect(lastChange(['page.txt'], repository)).toBe(
      '2026-06-07T08:09:10-07:00'
    );
    expect(lastChange(['page.txt', 'other.txt'], repository)).toBe(
      '2027-01-01T00:00:00+01:00'
    );
  });

  it("is a merged change's merge, not its earlier commit on the branch", () => {
    expect(lastChange(['merged.txt'], repository)).toBe(
      '2027-03-01T00:00:00-08:00'
    );
  });

  it('is unknown without a commit to its sources, outside Git and in a shallow clone', () => {
    expect(lastChange([], repository)).toBeUndefined();
    expect(lastChange(['missing.txt'], repository)).toBeUndefined();
    expect(lastChange(['page.txt'], tempFolder())).toBeUndefined();

    const folder = tempFolder();
    const source = `file:///${repository.replaceAll('\\', '/').replace(/^\//, '')}`;
    execFileSync('git', ['clone', '-q', '--depth', '1', source, 'shallow'], {
      cwd: folder,
    });
    expect(lastChange(['merged.txt'], join(folder, 'shallow'))).toBeUndefined();
  });
});

describe('a build', { timeout: 30_000 }, () => {
  /** Builds a small site with the app's two HTML pages and returns its folder. */
  async function buildSite(site: string | undefined): Promise<string> {
    const root = tempFolder();
    for (const page of PAGES) {
      mkdirSync(dirname(join(root, page)), { recursive: true });
      writeFileSync(join(root, page), '<!doctype html><title>Page</title>\n');
    }
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [searchFiles(site)],
      build: {
        rolldownOptions: { input: PAGES.map((page) => join(root, page)) },
      },
    });
    return join(root, 'dist');
  }

  it("writes both files for the site's address", async () => {
    const dist = await buildSite(SITE);

    expect(readFileSync(join(dist, 'robots.txt'), 'utf8')).toBe(
      robotsTxt(SITE)
    );
    // The folder isn't in Git, so the pages have no dates.
    expect(readFileSync(join(dist, 'sitemap.xml'), 'utf8')).toBe(
      sitemapXml(LISTED.map((path) => ({ url: pageUrl(path, SITE) })))
    );
  });

  it("writes neither when the address isn't known, as in a local build", async () => {
    const dist = await buildSite(undefined);

    expect(existsSync(join(dist, 'index.html'))).toBe(true);
    expect(existsSync(join(dist, 'robots.txt'))).toBe(false);
    expect(existsSync(join(dist, 'sitemap.xml'))).toBe(false);
  });
});

describe('_headers', () => {
  const headers = readFileSync(join(APP, 'public', '_headers'), 'utf8');

  it('keeps every workers.dev address, such as a preview, out of search results', () => {
    expect(headers.replaceAll('\r', '')).toContain(
      '\nhttps://:version.:subdomain.workers.dev/*\n  X-Robots-Tag: noindex\n'
    );
  });

  it('keeps the component catalog out of search results', () => {
    expect(headers.replaceAll('\r', '')).toContain(
      '\n/storybook/*\n  X-Robots-Tag: noindex\n'
    );
  });
});
