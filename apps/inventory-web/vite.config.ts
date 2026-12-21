import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const configuredBase = process.env.BASE_PATH ?? '/';
  const base =
    configuredBase === '/'
      ? '/'
      : `/${configuredBase.replace(/^\/|\/$/g, '')}/`;

  return {
    root: import.meta.dirname,
    base,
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
          navigateFallbackDenylist:
            process.env.STORYBOOK_PREVIEW === 'true'
              ? [/\/storybook(?:[/?]|$)/]
              : [/\/pr-preview(?:[/?]|$)/, /\/storybook(?:[/?]|$)/],
        },
        includeAssets: [
          'icon.svg',
          'icon-192.png',
          'icon-512.png',
          'icon-maskable-512.png',
          'apple-touch-icon.png',
        ],
        manifest: {
          id: base,
          name: 'Inventory',
          short_name: 'Inventory',
          description:
            'Mark the ingredients and tools in your kitchen to see which recipes are ready. No account needed; data stays in this browser.',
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
            {
              name: 'Home',
              short_name: 'Home',
              url: base,
              icons: [
                {
                  src: `${base}icon-192.png`,
                  sizes: '192x192',
                },
              ],
            },
            {
              name: 'Ingredients',
              short_name: 'Ingredients',
              url: `${base}ingredients`,
              icons: [
                {
                  src: `${base}icon-192.png`,
                  sizes: '192x192',
                },
              ],
            },
            {
              name: 'Recipes',
              short_name: 'Recipes',
              url: `${base}recipes`,
              icons: [
                {
                  src: `${base}icon-192.png`,
                  sizes: '192x192',
                },
              ],
            },
            {
              name: 'Meal plan',
              short_name: 'Meal plan',
              url: `${base}meal-plan`,
              icons: [
                {
                  src: `${base}icon-192.png`,
                  sizes: '192x192',
                },
              ],
            },
          ],
        },
      }),
    ],
    // Uncomment this if you are using workers.
    // worker: {
    //  plugins: [ nxViteTsPaths() ],
    // },
    build: {
      // Preserve Vite 6's browser support instead of adopting Vite 8's baseline.
      target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
      outDir: './dist',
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
