# Inventory

A local-first cooking inventory that tracks ingredients and kitchen tools, then
shows which manually authored recipes are ready to cook.

## MVP behavior

- Ingredient availability and tool ownership are boolean.
- A recipe is ready only when every required ingredient is available and every
  required tool is owned.
- Optional ingredients never block a recipe.
- The shipped PWA stores data in IndexedDB and does not yet connect to an
  account or synchronization service.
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

## Workspace

This repository is an npm-based Nx TypeScript monorepo.

Use Node.js 24 (at least 24.15.0). CI and the API container use 24.22.3;
install the locked dependencies with `npm ci` under a supported Node version.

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
| `libs/feature-inventory`   | Ingredient and tool inventory screens                    |
| `libs/feature-recipes`     | Recipe authoring and discovery                           |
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
`dev:<subject>`. `npm run db:migrate` applies the PostgreSQL backend schema to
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

## GitHub Pages

Merges to `main` publish the application to GitHub Pages. Pull requests from
branches in this repository publish previews under
`/inventory/pr-preview/pr-<number>/`, with the component catalog at
`/inventory/pr-preview/pr-<number>/storybook/`. Both are removed when the pull
request closes, and the PR comment links to both previews.

Configure **Settings > Pages > Build and deployment** to use **GitHub Actions**.
PR jobs stage preview files in `gh-pages`. The main-only Pages publisher runs
after successful preview jobs and on pushes to `main`, combining the production
app with all staged previews in one Pages artifact. This keeps the production
URL unchanged, preserves previews across production releases, and respects the
`github-pages` environment's main-only deployment policy. The workflow changes
must be merged into `main` before automatic preview publication becomes active.

## Data model

Ingredient, tool, and recipe relationships use stable IDs. Display names are
normalized only for duplicate detection, so renaming an item does not break a
recipe. IndexedDB uses schema version 9, keeps the existing database as the guest
partition, and uses a separate local database for each account partition. Account
writes atomically update the record and its ordered synchronization outbox.

## Deferred

Quantities and units, substitutions, expiration dates, shopping lists, user
accounts, household sharing, and synchronization are outside the initial
release. Shared sync contracts, sync-capable local persistence, and a
provider-neutral backend application core and a local development HTTP host are
implemented. There is still no production identity-provider adapter, durable
cloud database, deployed backend, or browser synchronization coordinator.
