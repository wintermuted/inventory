import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import {
  accessibilityStatement,
  STATEMENT_PAGE,
} from './src/build/accessibility-statement';
import {
  loadCatalogs,
  localizedMetadata,
  localizedPages,
  sourcePage,
} from './src/build/localized-metadata';
import { searchFiles } from './src/build/search';
import { basePath, movedSettings, siteUrl, siteUrlTag } from './src/build/site';

export default defineConfig(async ({ mode }) => {
  // Deploy settings say where the build is served; without them it works at a
  // domain's root.
  const site = siteUrl(process.env.SITE_URL);
  const base = basePath(process.env);
  // Only the old address's last release sets these, to tell its readers the
  // app has moved (corpo's hosting runbook, step 4).
  const moved = movedSettings(process.env);
  // The accessibility statement is a page of its own, badges/ holds the checks
  // badge's JSON, and robots.txt and sitemap.xml are for search engines, all
  // outside the app's routes, so the service worker mustn't answer any of them
  // with the app.
  const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const statementPath = new RegExp(`^${escapedBase}accessibility(?:[/?]|$)`);
  const badgesPath = new RegExp(`^${escapedBase}badges(?:[/?]|$)`);
  const searchFilesPath = new RegExp(
    `^${escapedBase}(?:robots\\.txt|sitemap\\.xml)(?:\\?|$)`
  );
  // The page metadata and web manifests come from the catalog. A catalog
  // without text for one of them fails here, before anything is built.
  const localized = localizedPages(
    await loadCatalogs(mode, import.meta.dirname),
    base
  );

  return {
    root: import.meta.dirname,
    base,
    define: {
      __INVENTORY_MOVED__: JSON.stringify(moved ?? null),
    },
    cacheDir: '../../node_modules/.vite/apps/inventory-web',
    server: {
      port: 4200,
      host: 'localhost',
    },
    preview: {
      port: 4300,
      host: 'localhost',
    },
    plugins: [
      react(),
      localizedMetadata(localized),
      siteUrlTag(site, moved),
      accessibilityStatement({
        source: `${import.meta.dirname}/../../docs/accessibility.md`,
        documentUrl:
          'https://github.com/wintermuted/inventory/blob/main/docs/accessibility.md',
      }),
      // The old address's notice release lists no pages there, since its
      // canonical address is the new one.
      searchFiles(moved ? undefined : site),
      VitePWA({
        registerType: 'autoUpdate',
        // Registration is handled explicitly via the `virtual:pwa-register/react`
        // hook (see src/app/pwa-update-manager.tsx) so we can poll for updates
        // and force a reload once a new service worker takes control. Disable
        // the plugin's own injected script to avoid double-registering.
        injectRegister: false,
        // `injectRegister: false` also disables vite-plugin-pwa's implicit
        // `skipWaiting`/`clientsClaim` defaults (normally applied only for the
        // built-in "auto" registration script), so set them explicitly. Without
        // this, the new worker would sit in the "waiting" state indefinitely
        // and PwaUpdateManager's forced reload would never fire.
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          navigateFallbackDenylist: [
            /\/storybook(?:[/?]|$)/,
            statementPath,
            badgesPath,
            searchFilesPath,
          ],
        },
        includeAssets: [
          'icon.svg',
          'icon-192.png',
          'icon-512.png',
          'icon-maskable-512.png',
          'apple-touch-icon.png',
        ],
        manifest: sourcePage(localized).manifest,
      }),
    ],
    // Uncomment this if you are using workers.
    // worker: {
    //  plugins: [ nxViteTsPaths() ],
    // },
    build: {
      // Preserve Vite 6's browser support instead of adopting Vite 8's baseline.
      target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
      // For Safari 14.0, Lightning CSS rewrites logical properties, such as
      // inset-inline-end, as physical ones keyed on a list of right-to-left
      // languages, so en-Arab and any language outside the list don't mirror.
      // Safari 14.1 supports them, so CSS keeps them from there. iOS is listed
      // so -webkit-text-size-adjust stays.
      cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14.1', 'ios14.5'],
      outDir: './dist',
      rolldownOptions: {
        input: {
          main: `${import.meta.dirname}/index.html`,
          accessibility: `${import.meta.dirname}/${STATEMENT_PAGE}`,
        },
      },
      emptyOutDir: true,
      reportCompressedSize: true,
    },
    test: {
      name: '@inventory/inventory-web',
      watch: false,
      globals: true,
      clearMocks: false,
      environment: 'jsdom',
      setupFiles: ['./src/test-setup.ts'],
      include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
      reporters: ['default'],
      coverage: {
        include: ['src/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
        reportsDirectory: './test-output/vitest/coverage',
        provider: 'v8' as const,
      },
    },
  };
});
