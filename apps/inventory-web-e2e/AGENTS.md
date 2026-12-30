# Inventory Web E2E — Agent Instructions

## Run Tests

Run commands from the repository root:

```powershell
npx nx e2e @inventory/inventory-web-e2e
npm run e2e
npm run pseudo-locale   # Every page in the en-XA and en-Arab pseudo-locales
```

The root `AGENTS.md` still applies. This file adds rules for
`apps/inventory-web-e2e/`.

By default, Playwright builds the app with `vite build --mode e2e`, which keeps
the pseudo-locales, and serves it with the Vite preview server at
`http://localhost:4300`. That build sets `VITE_INVENTORY_API_URL` to the fake
API in `src/test-builds.ts`, so Settings shows Cloud sync and the sync tests
answer its requests with `page.route`. Playwright also serves a production build
without `VITE_INVENTORY_API_URL`, like the public site, at
`http://localhost:4302`, for the test that Settings leaves Cloud sync out. A
third build is the old GitHub Pages address's last release: it's built for
`https://wintermuted.github.io/inventory/` with the moved notice turned on, as
CI's manual run on `main` builds it, and served at
`http://localhost:4304/inventory/` for `src/moved-notice.spec.ts` and the
notice's pseudo-locale checks. Set `BASE_URL` to test an already deployed
application; that skips the tests that need Playwright's own builds: the one
that Settings leaves Cloud sync out, the one that it shows the fake API's URL
and the moved notice's. The sync tests type the fake API's URL into Settings,
so they run against a deployment with any Inventory API URL, and
`skipWithoutCloudSync` skips them against one without. The pseudo-locale
project needs a non-production build.

Three browser projects are configured: `chromium` (desktop) runs every spec
except `mobile-ux.spec.ts` and `pseudo-locale.spec.ts`, `mobile-chromium`
(Pixel 5) runs only `mobile-ux.spec.ts`, and `pseudo-locale` runs only
`pseudo-locale.spec.ts`.

## Structure

```text
playwright.config.ts       Base URL, preview servers, tracing, and browser projects
src/accessibility.spec.ts  axe WCAG 2.2 AA scans of every page in every theme
src/backup.spec.ts         Backing up, restoring and refusing a backup in Settings
src/dialogs.spec.ts        Keyboard paths through the cookbook and meal plan dialogs
src/routes.ts              Every page reachable without signing in, shared by page checks
src/search-indexing.spec.ts Which pages search engines may index, and the noindex on the rest
src/service-worker.spec.ts What the app's service worker leaves to the site, such as the badge
src/test-builds.ts         The fake Inventory API URL and the builds without one
src/pseudo-locale.spec.ts  Every page in both pseudo-locales
src/pseudo-locale-page.ts  Corpo's pseudo-locale page and order checks; copy, don't edit
src/inventory.spec.ts      Critical inventory, recipe, meal-plan, and layout flows
src/mobile-ux.spec.ts      Mobile navigation, layout, dialog, and touch-target flows
src/moved-notice.spec.ts   The old address's notice that Inventory has moved
src/tabs.spec.ts           Tab list arrow, Home, and End keys and roving tabindex
```

## Test Conventions

- Start each independent scenario from a known route and wait for a stable,
  user-visible heading before interacting.
- Prefer accessible locators such as `getByRole`, `getByLabel`, and
  `getByText`. Use CSS locators only for structure or state with no semantic
  equivalent.
- Scope repeated controls to their navigation, dialog, tabpanel, or other
  landmark before selecting them.
- Assert behavior and accessibility-visible state, not implementation details.
- Keep tests deterministic against the seeded starter catalog. When starter data
  intentionally changes, update exact counts and named-record assertions
  together.
- Cover desktop and mobile behavior when layout or navigation changes.
- Allow the configured web server to manage preview startup; do not add sleeps or
  external server scripts.
- Keep scenarios isolated. Do not make one test depend on mutations from another.

## Change Checklist

| Product change               | E2E expectation                                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| New or changed route         | Navigate through the user-visible entry point and assert the destination; add the page to `src/accessibility.spec.ts` |
| Inventory or recipe mutation | Assert the persisted result after the app refreshes                                                                   |
| Navigation badge or summary  | Assert both the source data change and visible aggregate                                                              |
| Responsive layout            | Exercise relevant desktop and mobile viewport sizes                                                                   |
| PWA base-path behavior       | Test through `BASE_URL` or the deployment preview as appropriate                                                      |

## Boundaries

- ✅ **Always do:** Use semantic selectors, wait on observable state, and add
  coverage for user-visible behavior.
- ⚠️ **Ask first:** Change shared seed assumptions, browser projects, preview
  server configuration, or deployed test targets.
- 🚫 **Never do:** Use arbitrary timeouts, depend on test execution order,
  hard-code machine-specific paths, or bypass the application through direct
  IndexedDB writes.
