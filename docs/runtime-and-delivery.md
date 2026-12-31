---
title: 'Runtime and Delivery Architecture'
description: 'How Inventory starts, routes, persists, validates, and deploys as a PWA on a Cloudflare Worker.'
---

# Runtime and delivery architecture

## Overview

Inventory ships as static browser assets. Vite builds the React application,
`vite-plugin-pwa` adds installable PWA behavior, React Router handles
client-side routes, and a Cloudflare Worker serves production at
`https://inventory.jnyeholt.io/` and each pull request's preview at the root of
its own host. Builds take their base path from the site's address. The old
GitHub Pages address, `/inventory/`, keeps the last release built for it, which
says the app has moved (see
[The old GitHub Pages address](#the-old-github-pages-address))
([vite.config.ts:1](../apps/inventory-web/vite.config.ts#L1),
[main.tsx:1](../apps/inventory-web/src/main.tsx#L1),
[ci.yml](../.github/workflows/ci.yml),
[ADR 0012](./adr/0012-host-the-web-app-on-a-cloudflare-worker.md)).

Runtime state has two local persistence channels by default: IndexedDB holds
inventory domain records and `localStorage` holds theme preferences
([data-access.ts:27](../libs/data-access/src/lib/data-access.ts#L27),
[app.tsx:81](../apps/inventory-web/src/app/app.tsx#L81)). Account-backed sync is
opt-in: only builds that set `VITE_INVENTORY_API_URL` show it on Settings, and
it contacts the backend only when the reader enters an access token and starts a
sync or import ([sync-settings.tsx:25](../apps/inventory-web/src/app/sync-settings.tsx#L25)).

The footer's shared app switcher requests `https://jnyeholt.io/apps.json` on
first interaction to show the current app list. If the request fails, it keeps
its bundled list and retries on a later interaction.

The workspace includes provider-neutral sync contracts, runtime validators,
sync-capable IndexedDB partitions with an ordered outbox, a provider-neutral
backend application core, a development HTTP adapter, and a production runtime
that composes OIDC verification with PostgreSQL persistence. Backend deployment
is now a platform-selection problem rather than a missing runtime boundary
([inventory-api.ts:154](../apps/inventory-api/src/lib/inventory-api.ts#L154),
[http-host.ts:1](../apps/inventory-api/src/lib/http-host.ts#L1),
[production-runtime.ts:40](../apps/inventory-api/src/lib/production-runtime.ts#L40),
[postgres-backend-store.ts:201](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L201)).

### Local full-stack development

For component development, `npm run storybook` serves a separate catalog at
`http://localhost:6006`. Its React/Vite preview loads product styles and library
components with memory-only fixtures, routing, and theme controls.
`npm run storybook:build` emits a standalone static site to
`apps/inventory-storybook/dist`; `npm run storybook:test` runs its isolated
desktop/mobile Playwright scenarios. The catalog has its own Vite configuration
without PWA plugins. The deployed site serves the standalone catalog at
`https://inventory.jnyeholt.io/storybook/`, and each pull request's preview has
its own under `storybook/`.
See the [authoring guide](../apps/inventory-storybook/README.md).
The CI validation job installs Chromium and its system dependencies before
running affected targets, including the catalog's browser tests.

`npm run dev` uses Nx to run the web and API `serve` targets concurrently. Vite serves the PWA at `http://localhost:4200`; `vite-node` watches the API TypeScript sources and serves health, readiness, and `/v1` JSON routes at `http://localhost:3333`. The local adapter uses `Bearer dev:<subject>` to create a stable development identity and permits the local PWA origin. This identity format and the in-memory store are development conveniences, not production authentication or persistence ([package.json:9](../package.json#L9), [server.dev.ts:1](../apps/inventory-api/src/server.dev.ts#L1), [http-host.ts:29](../apps/inventory-api/src/lib/http-host.ts#L29)).

Production server configuration is parsed separately and fails fast when required identity, origin, or database settings are missing. The production composition root validates OIDC/JWKS bearer access tokens, composes `InventoryApi` with `PostgreSQLBackendStore`, registers lifecycle cleanup for the HTTP server and owned database pool, and checks the database from `/ready`. Migrations still run through the explicit `npm run db:migrate` command before deployment rather than as a request-time side effect. The package-local production deployment runbook captures the provider-neutral rollout, verification, and rollback checklist ([server-config.ts:133](../apps/inventory-api/src/lib/server-config.ts#L133), [oidc-identity-verifier.ts:24](../apps/inventory-api/src/lib/oidc-identity-verifier.ts#L24), [production-runtime.ts:38](../apps/inventory-api/src/lib/production-runtime.ts#L38), [postgres-backend-store.ts:185](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L185), [postgres-migrations.ts:46](../libs/backend-data-access/src/lib/postgres-migrations.ts#L46), [server.ts:1](../apps/inventory-api/src/server.ts#L1), [production-deployment.md](../apps/inventory-api/docs/production-deployment.md), [0005-production-api-server-boundary.md](./adr/0005-production-api-server-boundary.md)).

### Local API endpoint reference

The development HTTP adapter exposes the backend application core through a small JSON API. `/health` and `/ready` are unauthenticated operational checks; all `/v1` routes require a bearer token and return typed JSON errors with a request ID when validation, authentication, routing, or request-size checks fail ([http-host.ts:53](../apps/inventory-api/src/lib/http-host.ts#L53), [http-host.ts:189](../apps/inventory-api/src/lib/http-host.ts#L189)).

| Endpoint                        | Purpose                                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                   | Report process liveness without reading account data.                                                                      |
| `GET /ready`                    | Report whether the local API host is ready to accept requests.                                                             |
| `POST /v1/devices/register`     | Register or resume a device for the authenticated account.                                                                 |
| `POST /v1/sync/push`            | Accept a bounded ordered mutation batch, validate it transactionally, assign server versions, and return acknowledgements. |
| `POST /v1/sync/pull`            | Return current records and tombstones after an opaque cursor, ordered by server version with bounded pagination.           |
| `GET /v1/sync/status`           | Return account and device cursor status for diagnostics; the device ID is supplied with the `deviceId` query parameter.    |
| `POST /v1/imports`              | Create an import intent and return local/cloud counts for the confirmation view.                                           |
| `POST /v1/imports/{id}/confirm` | Apply a confirmed local dataset through the same idempotent mutation path used by sync push.                               |
| `POST /v1/imports/{id}/cancel`  | Cancel a pending import intent for the authenticated account and device.                                                   |
| `GET /v1/account/export`        | Export the authenticated account's latest non-deleted records.                                                             |
| `DELETE /v1/account`            | Mark the authenticated account for deletion using the explicit account-deletion request contract.                          |

The API package also owns package-local documentation, a Swagger/OpenAPI spec,
and a Bruno collection for exercising the local endpoints
([README.md](../apps/inventory-api/README.md),
[openapi.yaml](../apps/inventory-api/docs/openapi.yaml),
[bruno.json](../apps/inventory-api/bruno/bruno.json)).
Run `npm run docs:api` or the VS Code `Start API Swagger docs` task to serve
the Swagger UI locally.

The public web app at `https://inventory.jnyeholt.io/` has no sync backend. The
repository does not deploy the API. For hosted sync, see the provider-neutral
[production API runbook](../apps/inventory-api/docs/production-deployment.md)
and [deployment options](./deployment-options.md).

The web app includes an opt-in cloud sync panel on Settings when
`VITE_INVENTORY_API_URL` is configured. The panel accepts an access token from
the configured identity provider and keeps it in memory only, as
[ADR 0003](./adr/0003-oidc-account-scope.md) requires, so the reader enters it
again after the page reloads; at startup the app removes a token that an
earlier version saved in `localStorage`. The panel registers a stable browser
device, switches the local data-access layer into the returned account
partition, pushes queued local mutations, and pulls remote records back into
IndexedDB. Builds without
`VITE_INVENTORY_API_URL` keep the Settings page local-only and do not call the
backend ([sync-settings.tsx](../apps/inventory-web/src/app/sync-settings.tsx),
[sync-runtime.ts](../apps/inventory-web/src/app/sync-runtime.ts),
[sync-client.ts](../apps/inventory-web/src/app/sync-client.ts)).

Those builds, including the public site, show no Cloud sync
section at all, so Settings never asks for an API URL or an access token.
Playwright checks both kinds of build: its main build sets
`VITE_INVENTORY_API_URL` to a fake API that the sync tests answer with
`page.route`, and a second production build without it checks that Settings
leaves the section out
([test-builds.ts](../apps/inventory-web-e2e/src/test-builds.ts),
[playwright.config.ts](../apps/inventory-web-e2e/playwright.config.ts)).

## Architecture

### Browser runtime

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    actor Cook
    participant Browser
    participant Router as BrowserRouter
    participant App
    participant Data as Data access
    participant DB as IndexedDB
    participant Feature as Route feature

    Cook->>Browser: Open installed PWA or Pages URL
    Browser->>Router: Bootstrap with Vite base URL
    Router->>App: Render matching route
    App->>Data: loadInventory
    Data->>DB: Open, upgrade, seed, and read
    DB-->>Data: Stored records
    Data-->>App: InventorySnapshot
    App->>Feature: Render snapshot and callbacks
    Feature-->>Cook: Interactive page
```

React starts in `StrictMode`, wraps the app in `BrowserRouter`, and uses `import.meta.env.BASE_URL` as the router basename ([main.tsx:6](../apps/inventory-web/src/main.tsx#L6)). `App` renders loading until `loadInventory` resolves, an error state if loading fails, and routes only when a snapshot exists ([app.tsx:113](../apps/inventory-web/src/app/app.tsx#L113), [app.tsx:167](../apps/inventory-web/src/app/app.tsx#L167)).

### Runtime containers

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    Host[Cloudflare Worker static assets]

    subgraph PWA[Inventory PWA]
        Worker[Generated service worker]
        Router[React Router]
        Shell[AppShell]
        Routes[Feature routes]
        Rules[Domain functions]
        Repo[Data-access functions]
    end

    subgraph BrowserStorage[Browser storage]
        IDB[(IndexedDB)]
        Local[(localStorage)]
    end

    Host --> Worker
    Worker --> Router
    Router --> Shell
    Shell --> Routes
    Routes --> Rules
    Routes --> Repo
    Repo --> IDB
    Shell --> Local

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Host,Worker,Router,Shell,Routes,Rules,Repo,IDB,Local architecture
    style PWA fill:#161b22,stroke:#30363d,color:#e6edf3
    style BrowserStorage fill:#161b22,stroke:#30363d,color:#e6edf3
```

The shell owns global navigation and theme controls; the meal-plan route receives a full-width layout, while all other route content uses the standard main width ([ui.tsx:18](../libs/ui/src/lib/ui.tsx#L18), [ui.tsx:54](../libs/ui/src/lib/ui.tsx#L54)). Theme and flavor values are restored from `localStorage`, validated against known values, and written back when state changes ([app.tsx:81](../apps/inventory-web/src/app/app.tsx#L81), [app.tsx:136](../apps/inventory-web/src/app/app.tsx#L136)).

## Core components

| Runtime component    | Responsibility                                                                                                                                      | Evidence                                                                                                                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vite                 | Serves on port 4200, previews on 4300, emits `apps/inventory-web/dist`, and serves the build under its base path.                                   | [`vite.config.ts:6`](../apps/inventory-web/vite.config.ts#L6)                                                                                          |
| Site address         | Takes the base path from `BASE_PATH` or `SITE_URL`, and gives the app's page the site's address as `og:url`.                                        | [`site.ts`](../apps/inventory-web/src/build/site.ts)                                                                                                   |
| Search files         | Writes `robots.txt` and a sitemap of the indexable pages for `SITE_URL`, each dated by the last commit to its sources.                              | [`search.ts`](../apps/inventory-web/src/build/search.ts)                                                                                               |
| PWA plugin           | Generates auto-updating service-worker integration, install icons, shortcuts, and a standalone manifest scoped to the build base.                   | [`vite.config.ts:21`](../apps/inventory-web/vite.config.ts#L21)                                                                                        |
| Localized metadata   | Writes the page title, description and link-preview tags into `index.html`, and a web manifest for each language the build loads, from the catalog. | [`localized-metadata.ts`](../apps/inventory-web/src/build/localized-metadata.ts), [`web-manifest.ts`](../apps/inventory-web/src/build/web-manifest.ts) |
| Install controller   | Captures Chromium install prompts, detects standalone sessions, and selects manual Safari guidance for Apple platforms.                             | [`install-app.ts`](../apps/inventory-web/src/app/install-app.ts)                                                                                       |
| React Router         | Uses the Vite base URL and selects collection, detail, edit, meal-plan, tag, settings, and installation routes.                                     | [`main.tsx:10`](../apps/inventory-web/src/main.tsx#L10), [`app.tsx`](../apps/inventory-web/src/app/app.tsx)                                            |
| App shell            | Provides primary navigation, badges, layout, install discovery, footer, theme selection, and light/dark switching.                                  | [`ui.tsx:18`](../libs/ui/src/lib/ui.tsx#L18), [`ui.tsx:54`](../libs/ui/src/lib/ui.tsx#L54)                                                             |
| IndexedDB repository | Opens and upgrades the database, maintains starter records, and exposes operation-oriented reads and writes.                                        | [`data-access.ts:1056`](../libs/data-access/src/lib/data-access.ts#L1056), [`data-access.ts:1758`](../libs/data-access/src/lib/data-access.ts#L1758)   |
| Nx task graph        | Infers build, test, and typecheck targets; declares Playwright and per-project Oxlint targets and caches lint/build/test work.                      | [`nx.json`](../nx.json), [`E2E package`](../apps/inventory-web-e2e/package.json)                                                                       |

## Data flow

### Route-to-storage lifecycle

Feature pages are controlled by props from `App`. A route reads slices of the current snapshot and emits typed callbacks; `App` invokes a data-access function and reloads the complete snapshot after the write finishes ([app.tsx:146](../apps/inventory-web/src/app/app.tsx#L146), [app.tsx:182](../apps/inventory-web/src/app/app.tsx#L182), [app.tsx:465](../apps/inventory-web/src/app/app.tsx#L465)).

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    actor Cook
    participant Route
    participant App
    participant Data
    participant DB as IndexedDB

    Cook->>Route: Edit inventory or plan
    Route->>App: Callback with ID or draft
    App->>Data: Persistence operation
    Data->>DB: Transaction
    DB-->>Data: Commit complete
    Data-->>App: Promise resolved
    App->>Data: Reload all collections
    Data->>DB: Parallel getAll reads
    DB-->>Data: Records
    Data-->>App: Sorted snapshot
    App-->>Route: Updated props
```

### Validation and delivery

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TD
    Change[Push or pull request]
    CI[CI workflow]
    Format[Format check]
    Affected[Nx affected lint typecheck test build]
    E2E[Playwright Chromium]
    Badge[WCAG checks badge]
    Build[Build app and Storybook for inventory.jnyeholt.io]
    Site[Site job: app, catalog and badge]
    Gate[CI gate job]
    Main{Push to main}
    Deploy[cloudflare job: Wrangler only, queued in order]
    Health[cloudflare-health job]
    Worker[Cloudflare Worker at inventory.jnyeholt.io]
    PR{Open same-repository pull request}
    Preview[Cloudflare preview workflow]
    PreviewWorker[Worker preview for the pull request]

    Change --> CI
    CI --> Format --> Gate
    CI --> Affected --> Gate
    CI --> E2E --> Badge --> Site
    CI --> Build --> Site --> Gate
    Site --> Main --> Deploy --> Worker
    Deploy --> Health --> Gate
    Site -->|CI workflow_run| PR --> Preview --> PreviewWorker

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Change,CI,Format,Affected,E2E,Badge,Build,Site,Gate,Main,Deploy,Health,Worker,PR,Preview,PreviewWorker architecture
```

The workspace runs the current Active LTS line, Node.js 26, under the wintermuted
[Node version policy](https://github.com/wintermuted/corpo/blob/main/docs/adr/0002-node-version-policy.md).
`.nvmrc` holds the major line and is the only pin: CI and the deploy and
preview workflows read it with `actions/setup-node`'s
`node-version-file: .nvmrc`, the root package's engine range starts at it
(`>=26`), and the API Docker stages use `node:26-alpine`. Don't add Volta pins,
`.node-version` files, or hard-coded `node-version` values. Each year, move to
the new LTS line between its LTS date in late October and January 31 by
changing `.nvmrc`, the engine range, the image, and the `@types/node` major
(`^26`) together, following corpo's
[Node 26 upgrade notes](https://github.com/wintermuted/corpo/blob/main/docs/engineering/build-engineering.md#node-26-upgrade-notes).

Dependency install scripts are reviewed in `allowScripts` in the root
`package.json`, and `.npmrc` sets `strict-allow-scripts=true`, so `npm ci`
fails when a new dependency brings an unreviewed script. The build tools
`esbuild`, `nx`, and `@swc/core` are approved by name, so updates stay
approved; `@scarf/scarf`, which only reports install analytics, is denied.
Review a new script with `npm install-scripts ls`, then
`npm install-scripts approve --no-allow-scripts-pin <name>` or
`npm install-scripts deny <name>`.

Dependency updates use npm to regenerate `package-lock.json`, followed by
`npm ci` to reproduce the locked install. A successful install is not a
substitute for framework migration steps or CI validation. All direct Nx
packages are aligned at 24.1.1. Vite 8.3, the React plugin 6.3, PWA plugin 2.0,
and Vitest/UI/V8 coverage 5.1 form the coordinated bundling/test toolchain;
the API and PostgreSQL migration commands use vite-node 6.0. TypeScript uses
the dual-compiler setup below. React Router DOM 7.18 retains the existing
declarative `BrowserRouter`/`Routes` APIs, imports, and Vite-base basename; no data-router
or framework-mode migration is required. Routes have no splats, and the app
does not create lazy components inside renders, so v7's relative-splat and
transition changes require no application rewrites. Nx 24 discovers tests
through the separate `@nx/vitest` plugin; Vite owns build/serve targets and
`@nx/js/typescript` owns TypeScript checks. `affected.legacy` preserves whole-project affected
selection rather than adopting Nx 24's new individual-task selection.
SWC core/register/helpers remain aligned with their peer ranges. Do not
disable provenance or TLS verification when updating dependencies.

Run `npm run lockfile:normalize` after regenerating the lockfile. An install
through a private registry mirror records the mirror's tarball URLs, and
[`lockfile-registry.mjs`](../scripts/lockfile-registry.mjs) rewrites them to
the public npm registry without changing integrity hashes. npm's default
`replace-registry-host=npmjs` setting still lets a mirror-configured machine
install the normalized lockfile.

When a security fix is blocked because a parent package pins a vulnerable
transitive dependency, upgrade the parent if a release allows the fix.
Otherwise add an `overrides` entry scoped to that parent in the root
`package.json`. JSON has no comments, so add a line to the `"//"` array that
names the parent and the advisory and says when to remove the override. The
current entries move minimatch under `nx`, `@nx/devkit` and `@swc/cli`, and
glob under `@joshwooding/vite-plugin-react-docgen-typescript` and
`workbox-build`.

Following [Nx's dual-compiler guidance](https://nx.dev/docs/kb/typescript-7),
`typescript` aliases `@typescript/typescript6` for the JavaScript compiler API
used by Nx, SWC, and configuration tooling. `@typescript/native` aliases
TypeScript 7 for the `tsc` executable; existing inferred Nx typecheck tasks
therefore use the native compiler without changing their command names.
`tsc6` remains available for TypeScript 6 compatibility diagnostics. Keep
both aliases: installing TypeScript 7 alone removes the API those tools need.
The shared lockfile is already a global Nx cache input, so either compiler's
locked version invalidates cached tasks.

Compiler configurations remove the deprecated, unused `baseUrl` options and
explicitly include Node globals for Playwright. Existing strictness, ES2022
targets, source roots, declaration output locations, and project references
remain; no `ignoreDeprecations` escape hatch is used. TypeScript 6/7's
side-effect-import checks and ESM interop defaults are retained. Sync
transactions share a literal store-name tuple to preserve IndexedDB's
precise store types under native compiler inference.

Vite 8 uses Rolldown and Oxc for bundling and JavaScript transforms, and
Lightning CSS for CSS minification. React's plugin uses the native Oxc
transform without introducing a Babel/React-compiler plugin. The web build
explicitly retains Vite 6's ES2020/Chrome 87/Edge 88/Firefox 78/Safari 14
targets rather than silently raising the browser baseline. Its CSS target
starts at Safari 14.1 and iOS 14.5 instead, the first versions with the
`inset-inline` properties. For Safari 14.0, Lightning CSS rewrites every
logical property as physical ones keyed on a fixed list of right-to-left
languages, so the pseudo-locale `en-Arab`, and any right-to-left language
outside the list, didn't mirror. Safari 14.0 now ignores those offsets
instead. The removed
`build.commonjsOptions` setting is a no-op in Vite 8; Rolldown now owns
CommonJS interop. Unused direct Babel core/React-preset dependencies and the
three obsolete `@nx/react/babel` configurations are removed. Nx's JavaScript
tooling and Workbox still require Babel 7 transitively; its compatible core
patch is updated without forcing Babel 8 into those consumers.

Vite/Vitest configurations use `vitest/config` for typed test options and
`import.meta.dirname` for ESM-safe roots. The root `vitest.config.ts` uses
`test.projects` instead of the removed `vitest.workspace.ts` mechanism and
only aggregates app/library configurations, avoiding self-discovery.
Per-project settings explicitly preserve the previous `clearMocks: false`
behavior and include all source files in V8 coverage, including uncovered
ones. Existing test environments, file selections, report paths, PWA
registration/update options, serve ports, and deployment base paths remain.

DOM-based unit suites use jsdom 31, which supports Node 26.
Its canvas backend is optional and is not installed directly by this workspace;
browser layout and rendering coverage remains in Playwright.

Oxlint 1.94 runs through explicit Nx lint targets with the shared
`.oxlintrc.json` in their cache inputs. Native rules replace the previous
TypeScript, import, React hooks, and accessibility presets. The local
[`inventory/enforce-module-boundaries` plugin](../tools/oxlint-boundaries-plugin.cjs)
uses Nx's cached project graph to enforce the existing eight tag constraints,
project cycles, package-based cross-project imports, and relative imports
within a project. Imports, exports, dynamic imports, and CommonJS imports are
covered. Missing graph data fails rather than silently skipping enforcement.
The plugin has no ESLint dependency.

The main `.oxlintrc.json` extends `.oxlintrc.jsdoc.json` as well as the
[accessibility rules](./accessibility.md), so every Nx lint target also
requires the doc comments described in the
[wintermuted JSDoc standard](https://github.com/wintermuted/corpo/blob/main/jsdoc/STANDARD.md).
That configuration loads `require-jsdoc` from `eslint-plugin-jsdoc` and the
local [`jsdoc-scope` plugin](../tools/jsdoc-scope-plugin.mjs). Because
oxlint's JavaScript plugins are alpha, CI also runs
[`jsdoc-lint.test.mjs`](../tools/jsdoc-lint.test.mjs) with
`node --test tools/*.test.mjs`; it fails unless the rules report exactly the
fixture lines marked `// flagged`.

ESLint, TypeScript-ESLint, and the Nx/React/Playwright ESLint plugins are no
longer installed. The 24 Playwright-specific lint rules and React's `no-typos`
have no retained native equivalent and were retired, not silently mapped to
unrelated Jest rules. Native React/hooks/accessibility rules, TypeScript
checking, all browser scenarios, and Playwright's CI `forbidOnly` remain.
This intentionally reduces lint-only coverage; browser tests do not replace
those static checks. Deprecated presentation-only rules are left to formatting;
ES modules already enforce strict mode, and `no-with` covers the old
`WithStatement` restriction.

The ESLint-dependent `@nx/react` and `@nx/playwright` wrappers are removed.
Vite's client declarations cover the application's CSS-module and asset types.
The explicit Nx `e2e` command depends on application builds and invokes
Playwright directly; its configuration owns preview startup and retains the
existing desktop/mobile projects, CI workers/retries, tracing, and report
paths. Nx's generated per-file `e2e-ci` targets are no longer provided.
The npm lockfile was freshly resolved to remove stale optional ESLint peers,
retaining direct dependency versions while refreshing compatible transitives.

Oxfmt 0.79 provides `format` and `format:check` with the previous single-quote,
80-column, ES5-comma style and without package-property sorting. CI checks the
whole repository with `npm run format:check`. Oxfmt ignores files copied from
the wintermuted standards, such as the JSDoc scope plugin and the i18n helpers,
and the JSDoc lint fixtures, whose `// flagged` markers must stay on their
lines. The infrastructure workflow invokes the
locked formatter through `npm run format:check`, retaining its existing
checked file list, triggers, and build/deployment behavior. The direct Prettier
dependency and configuration files have been removed.

CI runs on every pull request, with no `paths` filter, and on pushes to `main`. It first runs `npm run lockfile:check`, which fails when a lockfile `resolved` URL uses a source other than the public npm registry or a `wintermuted` GitHub release download. It then installs with `npm ci`, checks formatting with `npm run format:check`, computes Nx comparison SHAs, runs affected lint/typecheck/test/build targets in parallel, and runs Playwright separately against Chromium ([ci.yml](../.github/workflows/ci.yml)). A `pseudo-locale` job loads every page in the `en-XA` and `en-Arab` pseudo-locales; see [Internationalization](./internationalization.md). The local Playwright configuration builds the app with `vite build --mode e2e`, which keeps the pseudo-locales that production builds leave out, and starts the Vite preview server unless `BASE_URL` points at an already deployed application ([playwright.config.ts:7](../apps/inventory-web-e2e/playwright.config.ts#L7), [playwright.config.ts:61](../apps/inventory-web-e2e/playwright.config.ts#L61)).

The jobs that start a browser, CI's `validate`, `e2e` and `pseudo-locale`, run
in the `mcr.microsoft.com/playwright` image
whose tag matches the lockfile's `@playwright/test`, such as `v1.65.1-noble`.
The image already has Chromium and its system libraries, so CI installs nothing
through apt, whose mirrors have stalled `playwright install --with-deps` until
the job limit in other repositories. The jobs run as the runner's user
(`--user 1001`) so the workspace and tool cache stay writable, and with
`--ipc=host` so Chromium has enough shared memory. Each job has a
`timeout-minutes`, and each first runs
[`playwright-image.cjs`](../.github/scripts/playwright-image.cjs), which fails
and names the tag to use when the image's Playwright version isn't the
lockfile's. Update the tag in `ci.yml` in the pull request that updates
Playwright.

CI follows the wintermuted
[green builds standard](https://github.com/wintermuted/corpo/blob/main/docs/adr/0003-keep-pull-requests-and-default-branches-green.md).
Its last job, `CI`, needs every other job in the workflow, runs even when they
fail, and fails unless each one succeeded or was skipped, so `CI` is the one
check the default branch's "Green builds" ruleset requires. When you add a job
to `ci.yml`, add it to `CI`'s `needs`.
Workflows that run on both push and pull request put the event in their
concurrency group and cancel in progress only for pull requests, so a new commit
cancels its pull request's superseded run while runs on `main` aren't cancelled.

CI's `build` job builds the app and Storybook on every run, pull
requests included, with `SITE_URL` set to `https://inventory.jnyeholt.io/`, so
CI checks the build production gets and a pull request's preview is that build
(see [Site address](#site-address)). It checks out the full history, which
dates the sitemap's pages (see [Search engines](#search-engines)). It keeps them
as the `app-and-catalog` artifact, and the `e2e` job keeps the WCAG checks badge from the page scans as
`wcag-checks-badge`. The `site` job then assembles the site with the
[assembly helper](../.github/scripts/stage-site.cjs), which keeps the app at
the root, requires the catalog's manager, iframe and index entry points,
rejects symbolic links and copies the catalog into `storybook/`. The job puts
the badge at `badges/accessibility.json`; if the badge is missing because the
scans stopped before writing it, the job writes `failing · no scans ran`
instead, so the site never ships without one. It fails if `robots.txt` doesn't
name the sitemap, or if `sitemap.xml` misses a listed page or a page's date,
and keeps the result as the `site` artifact
([ci.yml](../.github/workflows/ci.yml)).

On a push to `main`, the `cloudflare` job deploys that artifact with
`wrangler deploy`, as corpo's
[hosting runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md)
sets out. It's the only job in CI that can read the `cloudflare` environment,
which only `main` can use and which holds the deploy token. It checks out only
`wrangler.jsonc`, `package-lock.json` and `.nvmrc`, runs the Wrangler version
the lockfile pins with `npx`, and runs nothing else: no install and none of the
repository's scripts. Its first step skips the deploy when the run's commit is
no longer `main`'s head or the run has a later attempt, so a slower, older run
never replaces a newer site. Deploys share the `cloudflare` concurrency group
with `queue: max`, so each waits its turn instead of replacing the one already
waiting. To deploy again, re-run the latest run on `main`. The
`cloudflare-health` job, which has no token, then checks that the address
serves the home page, a deep link, the manifest, the statement, the catalog,
the badge, `robots.txt` and `sitemap.xml`. The Worker answers a missing file with `index.html` and a 200, so
each check looks for text only that file has, and it tries again after a
connection error, such as one before the custom domain's certificate is ready.
[`cloudflare-workflows.spec.cjs`](../.github/scripts/cloudflare-workflows.spec.cjs)
checks these rules in the workflows and runs the health check's script against
a stubbed `curl`.

Pull requests from branches in this repository get a
[Cloudflare preview](../.github/workflows/cloudflare-preview.yml) once their CI
run finishes. It runs from `main`'s copy of the workflow and uploads that run's
`site` artifact as the Worker preview `pr-<number>`, at
`pr-<number>-inventory.wintermuted.workers.dev`, only while the pull request is
open and at that commit, then posts or updates one comment with the link. It
never checks out or runs the pull request's code. When the pull request closes,
[`cloudflare-preview-cleanup.yml`](../.github/workflows/cloudflare-preview-cleanup.yml)
deletes the preview. It runs on `pull_request_target`, which GitHub blocks in
public repositories unless an Actions policy allows it, so the repository's
policy allows that event for this workflow only. A pull request's previews and
its cleanup share the `cloudflare-preview-<number>` concurrency group with
`queue: max`, so they run one at a time, in order.

#### The old GitHub Pages address

`https://wintermuted.github.io/inventory/` serves the last release built for
it, which tells readers that the app has moved (corpo's hosting runbook, step 4;
[#260](https://github.com/wintermuted/inventory/issues/260)). A manual run of
CI on `main` built it for that address, with `MOVED_TO` set to
`https://inventory.jnyeholt.io/` and `MOVED_STOP_DATE` to 90 days after the
run, 2027-03-30, and the Pages publisher deployed it on December 30, 2026
([CI run 52646798546](https://github.com/wintermuted/inventory/actions/runs/52646798546),
[Deploy Pages run 52649080195](https://github.com/wintermuted/inventory/actions/runs/52649080195),
Pages deployment 8946442017). Nothing in the repository publishes to Pages any
more: the publisher and the cleanup of the old Pages previews are gone, and
[`cloudflare-workflows.spec.cjs`](../.github/scripts/cloudflare-workflows.spec.cjs)
fails if a workflow can deploy to Pages or push to the `gh-pages` branch. To
publish there again, as the runbook's step 6 and its rollback do, restore
`deploy-pages.yml` and CI's manual-run build from
[961add8](https://github.com/wintermuted/inventory/tree/961add8edbbaaa2c282991eb6c5411ea44b4bea7/.github/workflows).

With both settings, the build ([site.ts](../apps/inventory-web/src/build/site.ts))
shows a notice above every page that the app has moved, with a link to the new
address that the reader chooses to follow, a link to Settings' backup section
and the date the old address stops serving the app
([moved-notice.tsx](../apps/inventory-web/src/app/moved-notice.tsx)). It
doesn't redirect, and its pages name the new address as their canonical URL and
og:url, as corpo's search standard asks of an old copy. The build refuses one
setting without the other, an address that isn't `https` or has a query or
fragment, and a date that isn't `YYYY-MM-DD`. Installed copies get the release
through their auto-updating service worker, which checks for an update every
hour and reloads into it.

Service-worker navigation fallback excludes `/storybook/`, the accessibility
statement's `/accessibility/`, the checks badge's `/badges/` paths,
`/robots.txt` and `/sitemap.xml`, so the app's worker never serves its shell in
place of the catalog, the statement, the badge's JSON or the search files
([service-worker.spec.ts](../apps/inventory-web-e2e/src/service-worker.spec.ts)).
The statement is a page of its own that the app's build renders from
[`docs/accessibility.md`](./accessibility.md). The app build's Nx inputs
include `SITE_URL` and `BASE_PATH`, as well as `MOVED_TO` and
`MOVED_STOP_DATE`, so cached output for one address or release can't be used
for another.

## Implementation details

### Installation lifecycle

The app mounts one install controller at the application composition root so it
can capture Chromium's `beforeinstallprompt` event before the user visits
Settings or `/download`. The captured event can be invoked once from either
surface. An `appinstalled` event, standalone display mode, or iOS standalone flag
moves the controller to installed state and removes the install action
([install-app.ts](../apps/inventory-web/src/app/install-app.ts),
[app.tsx](../apps/inventory-web/src/app/app.tsx)).

Safari does not expose `beforeinstallprompt`. iPhone and iPad users instead see
Share > Add to Home Screen guidance, including detection for iPadOS browsers that
report a desktop Mac user agent. Desktop Safari users see File > Add to Dock
guidance. Other browsers without a captured prompt receive browser-menu
instructions ([install-page.tsx](../apps/inventory-web/src/app/install-page.tsx)).

The manifest supplies scalable, raster, and maskable icons plus shortcuts for
common routes. Its name, description and shortcut names come from the catalog,
with one manifest for each language the build loads (see
[Internationalization](./internationalization.md)). Apple-specific metadata and a 180-pixel touch icon support iOS home
screen installation. The [fridge SVG](../apps/inventory-web/public/icon.svg) is
the source for the browser, shell, Storybook shell and install artwork. The
maskable PNG uses an opaque green background and keeps the fridge inside the
central maskable safe zone.

The fixed shell footer and main-content clearance include
safe-area insets so installed iPhone and iPad sessions do not overlap the home
indicator ([web-manifest.ts](../apps/inventory-web/src/build/web-manifest.ts),
[index.html](../apps/inventory-web/index.html),
[ui.module.css](../libs/ui/src/lib/ui.module.css)).

### Site address

Two deploy settings, read at Vite configuration time, say where a build is
served ([site.ts](../apps/inventory-web/src/build/site.ts)):

- `SITE_URL` is the site's address, such as
  `https://inventory.jnyeholt.io/`. The build takes its base path
  from it and gives the app's page the address as `og:url`, for link previews.
  The build also writes `robots.txt` and `sitemap.xml` for it (see
  [Search engines](#search-engines)). It's the one setting for absolute URLs:
  the app has no canonical link, `og:image` or `twitter:image`, and any it
  adds should come from `SITE_URL` too.
- `BASE_PATH` sets only the path, such as `/inventory/`, for a build whose
  address isn't known, or one served below it, as the old Pages previews were.
  With `SITE_URL` set, it has to be at or under that address's path.

With neither, the build works at a domain's root, `/`, and has no `og:url`,
as local and Playwright builds do. `index.html` names no host. The base path
controls Vite's `base`, the manifest ID, `start_url`, `scope`, icon URLs, shortcut URLs and the
paths the service worker leaves to the server
([vite.config.ts](../apps/inventory-web/vite.config.ts),
[web-manifest.ts](../apps/inventory-web/src/build/web-manifest.ts)). Vite exposes it
as `import.meta.env.BASE_URL`, which `BrowserRouter` consumes
([main.tsx:12](../apps/inventory-web/src/main.tsx#L12)).
[`site.spec.ts`](../apps/inventory-web/src/build/site.spec.ts) checks the
config at a domain's root, under a path and as a preview.

| Environment input | Consumer                                               | Default or producer                                                                                                                              |
| ----------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SITE_URL`        | Vite base, PWA manifest, `og:url` and the search files | Unset locally; CI sets `https://inventory.jnyeholt.io/` ([ci.yml](../.github/workflows/ci.yml))                                                  |
| `BASE_PATH`       | Vite base and PWA manifest                             | Unset, which means `/` or the path of `SITE_URL`; no workflow sets it                                                                            |
| `BASE_URL`        | Playwright test navigation and server selection        | `http://localhost:4300`; callers may target an existing deployment ([playwright.config.ts:7](../apps/inventory-web-e2e/playwright.config.ts#L7)) |

#### Allowing a new web origin

The Inventory API answers browsers only from the origins it allows, and
compares the `Origin` header exactly
([http-host.ts:400](../apps/inventory-api/src/lib/http-host.ts#L400)). To
enable sync for a self-hosted web app, follow the
[web deployment instructions](../apps/inventory-api/docs/production-deployment.md#enable-cloud-sync-on-a-web-deployment).

### Test layers

- Domain tests validate pure business behavior in `libs/domain` ([domain.spec.ts:1](../libs/domain/src/lib/domain.spec.ts#L1)).
- Data-access tests validate IndexedDB-facing behavior in `libs/data-access` ([data-access.spec.ts:1](../libs/data-access/src/lib/data-access.spec.ts#L1)).
- Sync-contract tests validate every entity discriminator, put and delete mutations, schema compatibility, stable ID consistency, tombstones, and pull/push batches without a browser or server ([sync-contracts.spec.ts:1](../libs/sync-contracts/src/lib/sync-contracts.spec.ts#L1)).
- React component tests run with Vitest and jsdom according to each Vite project configuration ([vite.config.ts:59](../apps/inventory-web/vite.config.ts#L59), [feature-recipes.spec.tsx:1](../libs/feature-recipes/src/lib/feature-recipes.spec.tsx#L1)).
- Playwright covers critical user flows in a real Chromium browser ([inventory.spec.ts:1](../apps/inventory-web-e2e/src/inventory.spec.ts#L1), [playwright.config.ts:35](../apps/inventory-web-e2e/playwright.config.ts#L35)).

### Static-host route fallback

The Worker answers a path it has no file for with `index.html` and a 200
(`not_found_handling` is `single-page-application`), so React Router resolves a
deep link such as `/recipes` after startup ([wrangler.jsonc](../wrangler.jsonc)).
The old address's last Pages release has a `404.html` copy of `index.html`,
which gives GitHub Pages the same fallback there.

### Cloudflare Worker configuration

The app is served by a Cloudflare Worker at `https://inventory.jnyeholt.io/`,
following corpo's
[ADR 0008](https://github.com/wintermuted/corpo/blob/main/docs/adr/0008-host-each-app-on-cloudflare-workers-with-one-shared-deploy-token.md)
and [hosting runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md)
([#260](https://github.com/wintermuted/inventory/issues/260)), as
[ADR 0012](./adr/0012-host-the-web-app-on-a-cloudflare-worker.md) records. CI
deploys it from pushes to `main`; see [Validation and delivery](#validation-and-delivery).

- [`wrangler.jsonc`](../wrangler.jsonc) names the Worker `inventory` and
  attaches `inventory.jnyeholt.io` as its only custom domain, with
  `workers_dev` off. It serves `apps/inventory-web/dist` as static assets, with
  no Worker script and no `main` or `build`, so Wrangler runs nothing from the
  repository. `preview_urls` is on for pull request previews at
  `pr-<number>-inventory.wintermuted.workers.dev`.
- `not_found_handling` is `single-page-application`: an unknown path gets
  `index.html` with a 200, and React Router resolves the route. The app has no
  catch-all route, so a path that matches none shows the shell with an empty
  page.
- [`_headers`](../apps/inventory-web/public/_headers), which Vite copies to the
  build's root, sets HSTS (`max-age=31536000`, without `includeSubDomains` or
  `preload`), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, a
  CSP limited to `frame-ancestors`, `base-uri`, `object-src` and `form-action`,
  and a `Permissions-Policy` that turns off camera, microphone, geolocation,
  payment and USB, none of which the app uses. It also sends
  `X-Robots-Tag: noindex` on every `workers.dev` address, which keeps previews
  out of search results, and on the catalog under `/storybook/`. The old address's last Pages
  release serves it as a plain file.
- Wrangler is a root dev dependency, so the lockfile pins the version the
  deploy and preview jobs run. `allowScripts` denies `workerd`'s install
  script, which only checks for the platform binary npm already installs.

`npx wrangler dev` serves a local build from the same folder at
`http://localhost:8787` with the headers applied, without a Cloudflare account.
It doesn't apply the `workers.dev` rule, so check that one on a preview.

### Search engines

A build with `SITE_URL` writes `robots.txt` and `sitemap.xml` at the site's
root, following corpo's
[search standard](https://github.com/wintermuted/corpo/blob/main/search/STANDARD.md)
([search.ts](../apps/inventory-web/src/build/search.ts)). The Worker serves them
as files; without them, its single-page-application fallback would answer both
with `index.html`.

- `robots.txt` lets every crawler read every page, with
  `Content-Signal: search=yes, ai-input=yes`, and names the sitemap. It has no
  `Disallow`.
- `SITE_PAGES` has every path of the router, the statement and `/storybook/`.
  The sitemap lists `/`, `/cooking-actions`, `/cooking-tools`, `/download`
  and `/accessibility/`, and leaves out each view of the reader's own data and
  each form, with the reason. A first visit, and so a crawler, sees the starter
  catalog on `/cooking-tools`.
- Every route gets the same `index.html`, which can't carry `noindex`, since
  the home page uses it too. The app adds `<meta name="robots" content="noindex">`
  to the head on every route outside `INDEXABLE_ROUTES`, unknown paths included,
  and removes it on a listed one, as the standard asks of a single-page app
  ([search-indexing.ts](../apps/inventory-web/src/app/search-indexing.ts),
  [search-indexing.spec.ts](../apps/inventory-web-e2e/src/search-indexing.spec.ts)).
  `search.spec.ts` checks that `INDEXABLE_ROUTES` matches the sitemap.
- Each `lastmod` is the newest first-parent commit to the page's sources, never
  the build's date. A shallow clone has none, so CI's `build` job checks out
  the full history and the `site` job fails a sitemap without them.
- The build fails on an HTML page that `SITE_PAGES` doesn't have, and
  [search.spec.ts](../apps/inventory-web/src/build/search.spec.ts) fails on a
  route in `app.tsx` that it doesn't have. The old address's notice release has
  neither file.

## References

- [`README.md`](../README.md) — runtime scope and developer commands.
- [`package.json`](../package.json) — npm scripts and tool versions.
- [`nx.json`](../nx.json) — inferred targets and cache settings.
- [`libs/sync-contracts/vite.config.ts`](../libs/sync-contracts/vite.config.ts) — contract-test runtime.
- [`apps/inventory-web/src/main.tsx`](../apps/inventory-web/src/main.tsx) — React bootstrap and router base.
- [`apps/inventory-web/src/app/app.tsx`](../apps/inventory-web/src/app/app.tsx) — route and state lifecycle.
- [`apps/inventory-web/vite.config.ts`](../apps/inventory-web/vite.config.ts) — Vite/PWA behavior.
- [`apps/inventory-web-e2e/playwright.config.ts`](../apps/inventory-web-e2e/playwright.config.ts) — browser-test runtime.
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — validation, site assembly and the Cloudflare deploy.
- [`.github/workflows/cloudflare-preview.yml`](../.github/workflows/cloudflare-preview.yml) — pull-request previews.
- [`.github/workflows/cloudflare-preview-cleanup.yml`](../.github/workflows/cloudflare-preview-cleanup.yml) — pull-request preview removal.
