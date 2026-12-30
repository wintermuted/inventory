import type { HtmlTagDescriptor, Plugin, UserConfig } from 'vite';
import viteConfig from '../../vite.config';
import { basePath, movedSettings, siteUrl } from './site';

/** Deploy settings that `vite.config.ts` reads. */
type Settings = Partial<
  Record<'BASE_PATH' | 'SITE_URL' | 'MOVED_TO' | 'MOVED_STOP_DATE', string>
>;

/** Returns the plugins in a config's nested `plugins` option. */
function flatten(option: unknown): Plugin[] {
  if (Array.isArray(option)) {
    return option.flatMap(flatten);
  }
  return option ? [option as Plugin] : [];
}

/** Returns the config's plugin with the given name. */
function plugin(config: UserConfig, name: string): Plugin {
  const found = flatten(config.plugins).find(
    (candidate) => candidate.name === name
  );
  if (!found) {
    throw new Error(`vite.config.ts has no ${name} plugin`);
  }
  return found;
}

/** Calls a plugin hook as Vite would, with `this` set to `context`. */
function call(hook: unknown, context: object, ...args: unknown[]): unknown {
  return (hook as (this: object, ...args: unknown[]) => unknown).call(
    context,
    ...args
  );
}

/**
 * Returns what an `e2e` build of `vite.config.ts` makes with only the given
 * deploy settings: its base, the `og:url` the app's page and the
 * accessibility statement get, the app page's canonical URL, the moved notice
 * the app is given, and the en-XA web manifest.
 */
async function build(settings: Settings) {
  vi.stubEnv('BASE_PATH', settings.BASE_PATH);
  vi.stubEnv('SITE_URL', settings.SITE_URL);
  vi.stubEnv('MOVED_TO', settings.MOVED_TO);
  vi.stubEnv('MOVED_STOP_DATE', settings.MOVED_STOP_DATE);
  const config = await viteConfig({ mode: 'e2e', command: 'build' });
  const site = plugin(config, 'inventory-site-url');
  const tags = (path: string) =>
    call(site.transformIndexHtml, {}, '', { path }) as
      | HtmlTagDescriptor[]
      | undefined;
  const ogUrl = (path: string) =>
    tags(path)?.find(({ attrs }) => attrs?.['property'] === 'og:url')?.attrs?.[
      'content'
    ];
  const manifests = new Map<string, Record<string, unknown>>();
  call(plugin(config, 'inventory-localized-metadata').generateBundle, {
    emitFile: ({ fileName, source }: { fileName: string; source: string }) =>
      manifests.set(fileName, JSON.parse(source)),
  });
  return {
    base: config.base,
    appUrl: ogUrl('/index.html'),
    statementUrl: ogUrl('/accessibility/index.html'),
    canonical: tags('/index.html')?.find(
      ({ attrs }) => attrs?.['rel'] === 'canonical'
    )?.attrs?.['href'],
    moved: JSON.parse(String(config.define?.['__INVENTORY_MOVED__'])),
    manifest: manifests.get('manifest.en-XA.webmanifest'),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('vite.config.ts', () => {
  it("builds for a domain's root without deploy settings", async () => {
    const built = await build({});
    expect(built.base).toBe('/');
    expect(built.appUrl).toBeUndefined();
    expect(built.canonical).toBeUndefined();
    expect(built.moved).toBeNull();
    expect(built.manifest).toMatchObject({
      id: '/',
      start_url: '/',
      scope: '/',
      shortcuts: expect.arrayContaining([
        expect.objectContaining({ url: '/ingredients' }),
      ]),
    });
  }, 30_000);

  it('builds under the path of SITE_URL and gives the app that address', async () => {
    const built = await build({
      SITE_URL: 'https://wintermuted.github.io/inventory',
    });
    expect(built.base).toBe('/inventory/');
    expect(built.appUrl).toBe('https://wintermuted.github.io/inventory/');
    expect(built.statementUrl).toBeUndefined();
    expect(built.manifest).toMatchObject({
      id: '/inventory/',
      start_url: '/inventory/',
      scope: '/inventory/',
      shortcuts: expect.arrayContaining([
        expect.objectContaining({ url: '/inventory/ingredients' }),
      ]),
    });
  }, 30_000);

  it("builds for a domain's root when SITE_URL is one", async () => {
    const built = await build({ SITE_URL: 'https://inventory.example' });
    expect(built.base).toBe('/');
    expect(built.appUrl).toBe('https://inventory.example/');
  }, 30_000);

  it("builds a preview under BASE_PATH that names the site's address", async () => {
    const built = await build({
      SITE_URL: 'https://inventory.example/app/',
      BASE_PATH: '/app/pr-preview/pr-7/',
    });
    expect(built.base).toBe('/app/pr-preview/pr-7/');
    expect(built.appUrl).toBe('https://inventory.example/app/');
    expect(built.manifest).toMatchObject({
      start_url: '/app/pr-preview/pr-7/',
    });
  }, 30_000);

  it("builds the old address's last release with the moved notice and the new address", async () => {
    const built = await build({
      SITE_URL: 'https://wintermuted.github.io/inventory/',
      MOVED_TO: 'https://inventory.jnyeholt.io',
      MOVED_STOP_DATE: '2027-03-29',
    });
    expect(built.base).toBe('/inventory/');
    expect(built.moved).toEqual({
      to: 'https://inventory.jnyeholt.io/',
      stopDate: '2027-03-29',
    });
    expect(built.appUrl).toBe('https://inventory.jnyeholt.io/');
    expect(built.canonical).toBe('https://inventory.jnyeholt.io/');
    expect(built.statementUrl).toBeUndefined();
    expect(built.manifest).toMatchObject({ start_url: '/inventory/' });
  }, 30_000);
});

describe('moved notice settings', () => {
  it('are unset in every build without them', () => {
    expect(movedSettings({})).toBeUndefined();
    expect(movedSettings({ MOVED_TO: ' ', MOVED_STOP_DATE: '' })).toBe(
      undefined
    );
  });

  const to = 'https://inventory.jnyeholt.io/';
  const stopDate = '2027-03-29';
  it.each([
    ['only MOVED_TO', { MOVED_TO: to }],
    ['only MOVED_STOP_DATE', { MOVED_STOP_DATE: stopDate }],
    [
      'a relative address',
      { MOVED_TO: 'inventory.jnyeholt.io/', MOVED_STOP_DATE: stopDate },
    ],
    [
      'an http address',
      { MOVED_TO: 'http://inventory.jnyeholt.io/', MOVED_STOP_DATE: stopDate },
    ],
    [
      'an address with a query',
      { MOVED_TO: `${to}?ref=1`, MOVED_STOP_DATE: stopDate },
    ],
    [
      "a day that doesn't exist",
      { MOVED_TO: to, MOVED_STOP_DATE: '2027-02-29' },
    ],
    ['a day in another format', { MOVED_TO: to, MOVED_STOP_DATE: '3/29/2027' }],
  ])('refuse %s', (_case, env) => {
    expect(() => movedSettings(env)).toThrow(Error);
  });
});

describe('deploy settings', () => {
  it('take the path from BASE_PATH when the address is unknown', () => {
    expect(basePath({ BASE_PATH: '/app' })).toBe('/app/');
    expect(basePath({ BASE_PATH: ' ' })).toBe('/');
  });

  it.each([
    ['a relative BASE_PATH', { BASE_PATH: 'app/' }],
    [
      'a BASE_PATH outside the path of SITE_URL',
      { BASE_PATH: '/other/', SITE_URL: 'https://example.com/app/' },
    ],
    [
      'a BASE_PATH that only starts with the same letters',
      { BASE_PATH: '/app-old/', SITE_URL: 'https://example.com/app/' },
    ],
    ['a SITE_URL without a scheme', { SITE_URL: 'example.com/app/' }],
    [
      "a SITE_URL that isn't a web address",
      { SITE_URL: 'ftp://example.com/app/' },
    ],
    ['a SITE_URL with a query', { SITE_URL: 'https://example.com/app/?ref=1' }],
  ])('refuse %s', (_case, env) => {
    expect(() => basePath(env)).toThrow(Error);
  });

  it('treat an empty SITE_URL as unknown', () => {
    expect(siteUrl('  ')).toBeUndefined();
  });
});
