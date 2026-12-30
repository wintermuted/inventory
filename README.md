# Inventory

<img src="apps/inventory-web/public/icon.svg" width="96" height="96" alt="" />

[![WCAG 2.2 AA checks](https://img.shields.io/endpoint?url=https%3A%2F%2Finventory.jnyeholt.io%2Fbadges%2Faccessibility.json)](docs/accessibility.md)
[![Manual accessibility check: not yet](https://img.shields.io/badge/manual_check-not_yet-6e7781)](docs/accessibility.md#manual-checks)

A local-first cooking inventory that tracks ingredients and kitchen tools, then
shows which manually authored recipes are ready to cook. It's at
<https://inventory.jnyeholt.io/>.

## MVP behavior

- An ingredient with a recorded quantity is available while its remaining
  quantity is above zero, and is marked low at 25% or less of its total.
  Ingredients without a recorded quantity use an in-stock toggle. Tool
  ownership is boolean.
- A recipe is ready only when every required ingredient is available and every
  required tool is owned. Readiness does not compare remaining amounts with the
  quantities a recipe calls for.
- Optional ingredients never block a recipe.
- Recipes record ingredient quantities and units and an estimated cost per
  serving. The weekly meal plan schedules recipes and leftovers, and its
  shopping list collects the missing required ingredients of planned recipes
  plus ingredients you add. Leftovers record whether they are in the fridge or
  freezer, when they were cooked, and an eat-by date.
- The shipped PWA stores data in IndexedDB. The public build has no account or
  synchronization: only builds that set `VITE_INVENTORY_API_URL` show the
  opt-in **Cloud sync** panel in Settings, for account-backed sync with that
  Inventory API using an access token.
- The responsive application is installable as a PWA and uses
  `@wintermuted/ui-theme`.

## Install Inventory

Inventory remains available as a normal website and can also be installed as a
Progressive Web App. Use the **Install app** link in the application footer for
instructions tailored to your device.

- **Windows:** Open Inventory in Microsoft Edge or Google Chrome and choose
  **Install Inventory**. The installed app can be pinned to the taskbar.
- **macOS:** In Safari, choose **File > Add to Dock**. Chrome and Edge also offer
  **Install Inventory** from their browser menus.
- **iPhone and iPad:** Open Inventory in Safari, tap **Share**, then tap
  **Add to Home Screen**.

Installed and browser sessions use the same local-first web application. Without
account sync, inventory data belongs to that browser or installed app and can be
removed by clearing its site data.

## Back up and restore

Inventory keeps its data in the browser, for one web address. To keep a copy,
or to move your inventory to another browser, device or web address, use
**Settings > Back up and restore**:

1. Choose **Back up all data**. Inventory downloads a file named like
   `inventory-backup-2026-12-28.json`.
2. Open Inventory where you want the data, and choose **Restore from backup**
   with that file.
3. Check the backup's date and what it holds, then choose **Replace
   inventory**.

Restoring replaces everything in that browser's inventory, and can't be
undone, so back up there first if you might want its current inventory again.
Restoring never merges: a backup's records can share IDs or names with
different records. Inventory refuses a file that isn't an Inventory backup, was
made by another app, is damaged, or was made by a newer version of Inventory,
and leaves the inventory unchanged.

A backup holds every ingredient, tool, recipe, recipe book, leftover, location,
meal plan entry and meal plan candidate as they are, so starter records you
changed or deleted stay that way when the same version of Inventory restores
it. It leaves out your theme, and
cloud sync's device, access token and pending changes. Backups cover the inventory the browser keeps without an
account: an account's inventory is kept by the Inventory API, so sync before
you move, and sync again from the new address. While an account's inventory is
showing, the section says so, and that backing up and restoring use the
browser's own inventory and switch to it. The format is in
[Domain and data architecture](docs/domain-and-data.md#backup-files).

## Accessibility

Inventory aims to meet WCAG 2.2 Level AA. The
[accessibility statement](docs/accessibility.md) says what's checked, what
doesn't work yet and how to report a barrier. The app's footer links to it, and
the site also publishes it at <https://inventory.jnyeholt.io/accessibility/>.

## Workspace

This repository is an npm-based Nx TypeScript monorepo.

Use Node.js 26, the line in `.nvmrc`, then install the locked dependencies with
`npm ci`. The repository follows the wintermuted
[Node version policy](https://github.com/wintermuted/corpo/blob/main/docs/adr/0002-node-version-policy.md):
`.nvmrc` holds the major line and is the only pin, CI reads it, the root engine
range starts at it (`>=26`), and the API container uses `node:26-alpine`.

See the [architecture documentation](docs/README.md) for the system boundaries,
domain and persistence model, runtime flows, and delivery pipeline.

| Project                    | Purpose                                                  |
| -------------------------- | -------------------------------------------------------- |
| `apps/inventory-web`       | React and Vite PWA                                       |
| `apps/inventory-web-e2e`   | Playwright critical user flows                           |
| `apps/inventory-storybook` | Product component catalog and isolated browser examples  |
| `apps/inventory-api`       | Provider-neutral backend application core                |
| `libs/backend-data-access` | Backend transaction contracts and in-memory adapter      |
| `libs/domain`              | Framework-independent entities, validation, and matching |
| `libs/data-access`         | IndexedDB schema, starter data, and repositories         |
| `libs/sync-contracts`      | Provider-neutral sync types and runtime validation       |
| `libs/feature-inventory`   | Ingredient, tool, location, and leftover screens         |
| `libs/feature-recipes`     | Recipes, discovery, books, tags, and meal planning       |
| `libs/ui`                  | Wintermuted-composed application shell                   |

## Commands

```powershell
npm start
npm run dev
npm run db:up
npm run db:migrate
npm run db:test
npm run db:down
npm test
npm run typecheck
npm run lint
npm run format:check
npm run format
npm run build
npm run e2e
npm run graph
npm run storybook
npm run storybook:build
npm run storybook:test
```

`npm start` runs only the PWA on `http://localhost:4200`. `npm run dev` runs
the PWA and the development API together; the API listens on
`http://localhost:3333` and accepts development-only bearer tokens in the form
`dev:<subject>`. To try Cloud sync from the browser, follow the
[local Cloud sync instructions](apps/inventory-api/README.md#try-cloud-sync-locally).
`npm run db:migrate` applies the PostgreSQL backend schema to
`INVENTORY_API_DATABASE_URL`; the production server validates OIDC/JWKS bearer
access tokens and composes the PostgreSQL backend store when production
environment variables are provided. Use `npm run db:up` and `npm run db:down`
to manage the local Docker PostgreSQL instance, and set
`INVENTORY_TEST_DATABASE_URL=postgres://inventory:inventory@localhost:55432/inventory`
before `npm run db:test` to run the opt-in PostgreSQL integration suite.

CI runs the validation targets for pull requests.

## Product component library

`npm run storybook` opens the component catalog at `http://localhost:6006`.
It documents the existing product shell, page headers, breadcrumbs, image
fallbacks, loading/error states, and interactive search, alongside the private
headless staging primitives. Controls, generated API documentation, and the
accessibility panel support component maintenance; theme/flavor toolbar controls
reuse the product's existing theme.

`npm run storybook:build` produces an independent static catalog in
`apps/inventory-storybook/dist`. `npm run storybook:test` exercises the catalog
with Playwright on desktop and mobile. Same-repository PR previews also publish
the catalog under their `storybook/` subdirectory.
See the [Storybook authoring guide](apps/inventory-storybook/README.md) for
component ownership, story conventions, and fixture boundaries.

Lint targets use Oxlint, including native TypeScript, React hooks, and
accessibility rules. A local ESLint-free plugin enforces Nx project tags,
import boundaries, and cycles. Run lint through Nx
(`npm run lint` or `npx nx lint <project>`) so the boundary rule has the project
graph it requires; a missing graph is an error rather than a skipped check.
ESLint and its compatibility plugins are not installed. Playwright-specific
lint rules and React's `no-typos` have been retired; the browser suites and
CI's focused-test prohibition remain.

Oxfmt handles formatting with the existing single quotes, 80-column width, and
ES5 trailing commas. Pass paths to `npm run format -- <paths>` to avoid
unrelated formatting changes. The infrastructure workflow uses the same
Oxfmt configuration to check its existing infrastructure/documentation file
selection.

The GitHub Copilot app installs locked npm dependencies when a session is
created. Its **Run PWA** script starts the web app and opens the detected local
URL in the integrated browser. Review and accept the repository configuration
in the app before using these scripts.

## Cloudflare Worker

Merges to `main` deploy the app to its own Cloudflare Worker at
<https://inventory.jnyeholt.io/>, following corpo's
[ADR 0008](https://github.com/wintermuted/corpo/blob/main/docs/adr/0008-host-each-app-on-cloudflare-workers-with-one-shared-deploy-token.md)
and [hosting runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md)
([#260](https://github.com/wintermuted/inventory/issues/260), [ADR 0012](docs/adr/0012-host-the-web-app-on-a-cloudflare-worker.md)).
CI builds the app and the component catalog for that address on every run,
pull requests included, and its `site` job adds the catalog at `/storybook/`
and the run's WCAG checks badge at `/badges/accessibility.json`. On a push to
`main`, the `cloudflare` job deploys that site with Wrangler and nothing else,
and `cloudflare-health` checks the live address.

Pull requests from branches in this repository get a preview of the site their
CI run built, at `pr-<number>-inventory.wintermuted.workers.dev`, and a comment
that links to it. Closing the pull request deletes the preview
([`cloudflare-preview.yml`](.github/workflows/cloudflare-preview.yml),
[`cloudflare-preview-cleanup.yml`](.github/workflows/cloudflare-preview-cleanup.yml)).

- [`wrangler.jsonc`](wrangler.jsonc) is the Worker's configuration. The Worker
  serves `apps/inventory-web/dist` as static assets, with no Worker script. It
  answers an unknown path with `index.html` and a 200, so a deep link such as
  `/recipes` opens its page.
- [`apps/inventory-web/public/_headers`](apps/inventory-web/public/_headers)
  sets the security headers on every response, and `X-Robots-Tag: noindex` on
  every `workers.dev` address, which keeps previews out of search results, and
  on the catalog under `/storybook/`.

To check a build the way the Worker serves it, build it for the address and
run Wrangler, which serves it at <http://localhost:8787> with those headers and
needs no Cloudflare account:

```bash
SITE_URL=https://inventory.jnyeholt.io/ npx nx build @inventory/inventory-web
npx wrangler dev
```

## Search engines

The site follows corpo's
[search standard](https://github.com/wintermuted/corpo/blob/main/search/STANDARD.md)
([#265](https://github.com/wintermuted/inventory/issues/265)). A build with
`SITE_URL` writes two files at the site's root, from
[`apps/inventory-web/src/build/search.ts`](apps/inventory-web/src/build/search.ts).
Builds without it, such as local and Playwright builds, have neither.

- **`robots.txt`** lets every crawler read every page, for search results and
  AI answers, and names the sitemap. A preview's names the production sitemap.
- **`sitemap.xml`** lists the pages search engines may index: Home at `/`, the
  cooking actions and cooking tools wikis, `/download` and the accessibility
  statement, `/accessibility/`. Every other route shows the reader's own
  kitchen, recipes, plans or settings, or a form, so it's left out.

The server sends every route the same `index.html`, which can't say
`noindex` itself, because Home uses it too. So on every route the sitemap
doesn't list, unknown paths included, the app adds
`<meta name="robots" content="noindex">`, and it removes the tag on one the
sitemap does list
([`src/app/search-indexing.ts`](apps/inventory-web/src/app/search-indexing.ts)).

`SITE_PAGES` in `search.ts` has every page, each with the files its content
comes from or the reason it's left out. Add each new route there:
`search.spec.ts` fails on a route in `app.tsx` that it doesn't have, and the
build fails on an HTML page that it doesn't have. A listed route also goes in
`INDEXABLE_ROUTES` in `search-indexing.ts`, and `search.spec.ts` checks that
the two agree.

Each page's `lastmod` is the date of the last commit to its files. A shallow
clone can't tell, so a build in one leaves `lastmod` out, and CI's `build` job
checks out the full history. Nx's cache doesn't track commits, so a cached local
build can have older dates; CI always builds afresh.

The app's service worker leaves both files to the site, so opening one in a
browser with the app installed shows the file, not the app.

## GitHub Pages

The old address, <https://wintermuted.github.io/inventory/>, serves the last
GitHub Pages release, which tells readers that Inventory has moved to
<https://inventory.jnyeholt.io/> and that the old address stops serving the app
on March 30, 2027
([#260](https://github.com/wintermuted/inventory/issues/260)). Nothing in this
repository publishes to Pages any more; see
[The old GitHub Pages address](docs/runtime-and-delivery.md#the-old-github-pages-address).

## Data model

Ingredient, tool, and recipe relationships use stable IDs. Display names are
normalized only for duplicate detection, so renaming an item does not break a
recipe. IndexedDB uses schema version 11, keeps the existing database as the guest
partition, and uses a separate local database for each account partition. Account
writes atomically update the record and its ordered synchronization outbox.

## Deferred

Ingredient substitutions, ingredient expiration dates, user sign-in, household
sharing, and automatic synchronization are not built yet.

Account-backed sync is partly built but is not part of the public app. Shared
sync contracts, sync-capable local persistence, a provider-neutral backend
application core, a local development HTTP host, and a production API server
that validates OIDC/JWKS access tokens and stores data in PostgreSQL are
implemented. The browser syncs only when someone uses the **Cloud sync** panel
in Settings with an access token, and only builds that set
`VITE_INVENTORY_API_URL` show that panel. There is no sign-in flow, background
synchronization, sync panel or backend in the public app.
