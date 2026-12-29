---
title: 'Runtime and Delivery Architecture'
description: 'How Inventory starts, routes, persists, validates, and deploys as a GitHub Pages PWA.'
---

# Runtime and delivery architecture

## Overview

Inventory ships as static browser assets. Vite builds the React application,
`vite-plugin-pwa` adds installable PWA behavior, React Router handles
client-side routes, and GitHub Pages hosts production and pull-request builds
under configurable base paths ([vite.config.ts:1](../apps/inventory-web/vite.config.ts#L1),
[main.tsx:1](../apps/inventory-web/src/main.tsx#L1),
[ci.yml:110](../.github/workflows/ci.yml#L110)).

Runtime state has two local persistence channels by default: IndexedDB holds
inventory domain records and `localStorage` holds theme preferences
([data-access.ts:27](../libs/data-access/src/lib/data-access.ts#L27),
[app.tsx:81](../apps/inventory-web/src/app/app.tsx#L81)). Account-backed sync is
opt-in: only builds that set `VITE_INVENTORY_API_URL` show it on Settings, and
it contacts the backend only when the reader enters an access token and starts a
sync or import ([sync-settings.tsx:25](../apps/inventory-web/src/app/sync-settings.tsx#L25)).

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
without PWA plugins. Production Pages hosts the standalone catalog at
`https://wintermuted.github.io/inventory/storybook/`. PR previews stage it under the app preview's
`storybook/` directory; the main-only Pages publisher deploys the combined site.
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

GitHub Pages publishes the public web app without a sync backend. The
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

Those builds, including the public GitHub Pages site, show no Cloud sync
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
    Host[GitHub Pages static host]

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
    Prod[Build app and Storybook for the Pages site's address]
    Gate[CI gate job]
    Combined[Site job: build and badge of the CI run]
    Main{CI run for a push to main}
    PR{Same-repository pull request}
    Preview[Build app preview and Storybook]
    Pages[GitHub Pages]
    PreviewBranch[gh-pages preview directory]
    Deploy[Deploy job, queued in order: adds open PRs' staged previews]

    Change --> CI
    CI --> Format --> Gate
    CI --> Affected --> Gate
    CI --> E2E --> Gate
    CI --> Prod --> Gate
    E2E --> Badge --> Combined
    Prod -->|CI workflow_run| Combined
    Combined --> Main --> Deploy --> Pages
    Change --> PR
    PR --> Preview --> PreviewBranch
    PreviewBranch -->|Successful preview workflow_run, with the newest CI run on main| Combined
    PreviewBranch -.->|Read when the deploy runs| Deploy

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Change,CI,Format,Affected,E2E,Badge,Gate,Main,PR,Prod,Preview,Pages,PreviewBranch,Combined,Deploy architecture
```

The workspace runs the current Active LTS line, Node.js 26, under the wintermuted
[Node version policy](https://github.com/wintermuted/corpo/blob/main/docs/adr/0002-node-version-policy.md).
`.nvmrc` holds the major line and is the only pin: CI and Pages/preview
workflows read it with `actions/setup-node`'s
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
packages are aligned at 24.0.6. Vite 8.3, the React plugin 6.3, PWA plugin 2.0,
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

The jobs that start a browser, CI's `validate`, `e2e` and `pseudo-locale` and
the Pages publisher's `deploy`, run in the `mcr.microsoft.com/playwright` image
whose tag matches the lockfile's `@playwright/test`, such as `v1.65.1-noble`.
The image already has Chromium and its system libraries, so CI installs nothing
through apt, whose mirrors have stalled `playwright install --with-deps` until
the job limit in other repositories. The jobs run as the runner's user
(`--user 1001`) so the workspace and tool cache stay writable, and with
`--ipc=host` so Chromium has enough shared memory. Each job has a
`timeout-minutes`, and each first runs
[`playwright-image.cjs`](../.github/scripts/playwright-image.cjs), which fails
and names the tag to use when the image's Playwright version isn't the
lockfile's. Update the tag in `ci.yml` and `deploy-pages.yml` in the same pull
request that updates Playwright.

CI follows the wintermuted
[green builds standard](https://github.com/wintermuted/corpo/blob/main/docs/adr/0003-keep-pull-requests-and-default-branches-green.md).
Its last job, `CI`, needs every other job in the workflow, runs even when they
fail, and fails unless each one succeeded or was skipped, so `CI` is the one
check the default branch's "Green builds" ruleset requires. When you add a job
to `ci.yml`, add it to `CI`'s `needs`.
Workflows that run on both push and pull request put the event in their
concurrency group and cancel in progress only for pull requests, so a new commit
cancels its pull request's superseded run while runs on `main` aren't cancelled.

CI's `pages-build` job builds the app and Storybook on every run with
`SITE_URL` set to the address in the repository's Pages settings, which
`actions/configure-pages` reads, so the build follows a custom domain or a new
address without a code change (see [Site address](#site-address)). It keeps
them as the `pages-site`
artifact, and its `e2e` job keeps the WCAG checks badge from the page scans as
`wcag-checks-badge` ([ci.yml](../.github/workflows/ci.yml)). The Pages publisher
runs after every CI run that wasn't cancelled. Its `site` job downloads that
run's two artifacts, puts the badge at `badges/accessibility.json` and keeps
the result as the `pages-main` artifact. The `deploy` job then adds the staged
previews of open pull requests, copies `index.html` to `404.html` for client-side route fallback, and
uploads the combined directory as the Pages artifact
([deploy-pages.yml](../.github/workflows/deploy-pages.yml)). If the badge is
missing because the scans stopped before writing it, the job writes
`failing · no scans ran` instead, so the site never ships without one. If the
run kept no `pages-site` artifact, because it ran before CI built the site or
its build failed, the job skips with a notice and nothing deploys. The `site` job
only reads artifacts and never runs the run's code, so a pull request can't
reach the default branch's caches through it. It runs after pull requests' CI
runs too, so their `pages-main` artifact shows the badge they'd publish, but
only a push to `main` deploys. The `deploy` job skips a run whose commit is no
longer `main`'s head or whose run has a later attempt, so a slower, older run
never replaces a newer site, and a re-run with another result publishes its
own badge.
The app remains at `/inventory/`; the stable catalog lives at
`https://wintermuted.github.io/inventory/storybook/` after the updated publisher
is merged and successfully deployed. The catalog keeps its independent
relative-base Vite configuration.
The [assembly helper](../.github/scripts/stage-pages.cjs) requires the catalog's
manager, iframe, and index entry points, rejects symbolic links, and copies only
the `pr-preview/pr-<number>/` folders of open pull requests from staging, never
a stale production catalog or a closed pull request's preview. The `deploy` job
lists the open pull requests just before it assembles, and the helper fails
rather than guess when previews are staged without that list. Missing or emptied
staging branches do not prevent production catalog publication.
Pull-request previews are built under the Pages site's path plus
`pr-preview/pr-<number>/`, such as `/inventory/pr-preview/pr-1/`, with the
site's `SITE_URL`, so their link previews name the site, and stage files
in the `gh-pages` branch only for branches in the same repository
([preview-pages.yml](../.github/workflows/preview-pages.yml)).

The preview directory includes a relative-base Storybook site under `storybook/`.
The preview workflow stages static files and a small PR-number/action context
artifact. A successful preview run triggers the Pages publisher on `main`;
that publisher republishes the site and badge of CI's newest finished push run
on `main` that kept a `pages-site` artifact, never a pull request's build,
copies the staged preview directories of open pull requests, and deploys one complete Pages
artifact. If no such run exists, it skips with a notice. It skips the deploy
if a newer `main` run with a site finishes first, whose own deploy includes the
preview. Main's deploys use
the same assembly, so production releases do not discard previews. Preview
staging retains its per-PR concurrency; all Pages deployments share the
`deploy` job's `pages` concurrency group with `queue: max`, retaining up to
100 pending deploys rather than replacing the previous pending one. The
`deploy` job reads `gh-pages` inside that group, just before it deploys, so two
overlapping publications can't deploy their snapshots in the wrong order: every
`gh-pages` change starts another publication, which queues behind the current
one and reads the newer commit.
The publisher binds the context artifact to trusted workflow-run PR metadata
or unique GitHub commit associations. PRs created after the run are excluded
when a branch is reused; ambiguous associations fail rather than accepting the
artifact's claimed number. Live PR state determines the lifecycle action, and
superseded head/lifecycle claims skip checks and comment updates with a notice.
The publisher verifies the deployed app and
catalog with Playwright, and updates the PR's combined preview links. Closure
removes, in one commit to `gh-pages`, every staged preview whose pull request
isn't open, the closing one included, so the next closure makes up for a
removal that didn't run
([prune-previews.cjs](../.github/scripts/prune-previews.cjs)). It doesn't use
the preview action's own removal, whose rsync excludes `.nojekyll` from
deletion and so kept every closed preview's folder. The push is retried from
the branch's new head when another preview job pushes first. Closure then
triggers another complete publication plus removal checks. The `github-pages` environment still permits only `main`;
a `workflow_run` workflow runs from `main`'s copy, so changes to it take effect
only after they're merged.
An absent `gh-pages` ref permits production-only publication. Other API/ref or
checkout failures still stop deployment.
Staged previews containing symbolic links fail publication rather than allowing
the artifact uploader to follow links into the publisher's checkout.

Production service-worker navigation fallback excludes `/pr-preview/`,
`/storybook/` and the accessibility statement's `/accessibility/` paths. The
statement is a page of its own that the app's build renders from
[`docs/accessibility.md`](./accessibility.md). Every deployment verifies the stable catalog with the
production app worker active, including slashless manager links, iframe/asset
responses, and rendered story readiness after reload. The published checks
accept `PAGES_PRODUCTION_URL` for the app root or `PAGES_PREVIEW_URL` for a PR root.
Preview builds set `STORYBOOK_PREVIEW=true`, allowing their own app routes while
excluding `/storybook/` paths. The deployed smoke check exercises both workers
before opening the nested catalog, preventing either PWA from serving its
app shell in place of Storybook. It selects an actual story from the deployed
catalog index and checks renderer/content readiness before and after reload,
without depending on main-branch story IDs or fixture text.
The app build's Nx inputs include `SITE_URL`, `BASE_PATH` and
`STORYBOOK_PREVIEW`, so cached production and preview output cannot be
interchanged.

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
screen installation. The fixed shell footer and main-content clearance include
safe-area insets so installed iPhone and iPad sessions do not overlap the home
indicator ([web-manifest.ts](../apps/inventory-web/src/build/web-manifest.ts),
[index.html](../apps/inventory-web/index.html),
[ui.module.css](../libs/ui/src/lib/ui.module.css)).

### Site address

Two deploy settings, read at Vite configuration time, say where a build is
served ([site.ts](../apps/inventory-web/src/build/site.ts)):

- `SITE_URL` is the site's address, such as
  `https://wintermuted.github.io/inventory/`. The build takes its base path
  from it and gives the app's page the address as `og:url`, for link previews.
  It's the one setting for absolute URLs: the app has no canonical link,
  `og:image`, `twitter:image` or sitemap, and any it adds should come from
  `SITE_URL` too.
- `BASE_PATH` sets only the path, such as `/inventory/`, for a build whose
  address isn't known, or one served below it, such as a pull request's
  preview. With `SITE_URL` set, it has to be at or under that address's path.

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

| Environment input | Consumer                                        | Default or producer                                                                                                                                                                        |
| ----------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SITE_URL`        | Vite base, PWA manifest and `og:url`            | Unset locally; the Pages workflows set the address in the repository's Pages settings ([ci.yml](../.github/workflows/ci.yml), [preview-pages.yml](../.github/workflows/preview-pages.yml)) |
| `BASE_PATH`       | Vite base and PWA manifest                      | Unset locally, which means `/`; previews set the site's path plus `pr-preview/pr-<number>/` ([preview-pages.yml](../.github/workflows/preview-pages.yml))                                  |
| `BASE_URL`        | Playwright test navigation and server selection | `http://localhost:4300`; callers may target an existing deployment ([playwright.config.ts:7](../apps/inventory-web-e2e/playwright.config.ts#L7))                                           |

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

Both deployment workflows duplicate `index.html` as `404.html`. On GitHub Pages, that gives an unknown static path the SPA document so React Router can resolve the client-side route after startup ([stage-pages.cjs:71](../.github/scripts/stage-pages.cjs#L71), [preview-pages.yml:40](../.github/workflows/preview-pages.yml#L40)).

### Cloudflare Worker configuration

The app is moving from GitHub Pages to a Cloudflare Worker at
`https://inventory.jnyeholt.io/`, following corpo's
[ADR 0008](https://github.com/wintermuted/corpo/blob/main/docs/adr/0008-host-each-app-on-cloudflare-workers-with-one-shared-deploy-token.md)
and [hosting runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md)
([#260](https://github.com/wintermuted/inventory/issues/260)), as
[ADR 0012](./adr/0012-host-the-web-app-on-a-cloudflare-worker.md) records. The
configuration is in place, but no workflow deploys it yet, so Pages still
serves production and previews.

- [`wrangler.jsonc`](../wrangler.jsonc) names the Worker `inventory` and
  attaches `inventory.jnyeholt.io` as its only custom domain, with
  `workers_dev` off. It serves `apps/inventory-web/dist` as static assets, with
  no Worker script and no `main` or `build`, so Wrangler runs nothing from the
  repository. `preview_urls` is on for pull request previews at
  `pr-<number>-inventory.wintermuted.workers.dev`.
- `not_found_handling` is `single-page-application`: an unknown path gets
  `index.html` with a 200, and React Router resolves the route, as Pages'
  `404.html` copy does today. The app has no catch-all route, so a path that
  matches none shows the shell with an empty page. `404.html` is a plain copy
  of `index.html`, not a redirect script, so the Worker may serve it at `/404`.
- [`_headers`](../apps/inventory-web/public/_headers), which Vite copies to the
  build's root, sets HSTS (`max-age=31536000`, without `includeSubDomains` or
  `preload`), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, a
  CSP limited to `frame-ancestors`, `base-uri`, `object-src` and `form-action`,
  and a `Permissions-Policy` that turns off camera, microphone, geolocation,
  payment and USB, none of which the app uses. Pages serves it as a plain file
  until the old address is frozen.
- Wrangler is a root dev dependency, so the lockfile pins the version the
  deploy and preview jobs will run. `allowScripts` denies `workerd`'s install
  script, which only checks for the platform binary npm already installs.

`npx wrangler dev` serves a local build from the same folder at
`http://localhost:8787` with the headers applied, without a Cloudflare account.

## References

- [`README.md`](../README.md) — runtime scope and developer commands.
- [`package.json`](../package.json) — npm scripts and tool versions.
- [`nx.json`](../nx.json) — inferred targets and cache settings.
- [`libs/sync-contracts/vite.config.ts`](../libs/sync-contracts/vite.config.ts) — contract-test runtime.
- [`apps/inventory-web/src/main.tsx`](../apps/inventory-web/src/main.tsx) — React bootstrap and router base.
- [`apps/inventory-web/src/app/app.tsx`](../apps/inventory-web/src/app/app.tsx) — route and state lifecycle.
- [`apps/inventory-web/vite.config.ts`](../apps/inventory-web/vite.config.ts) — Vite/PWA behavior.
- [`apps/inventory-web-e2e/playwright.config.ts`](../apps/inventory-web-e2e/playwright.config.ts) — browser-test runtime.
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — validation workflow.
- [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) — production Pages deployment.
- [`.github/workflows/preview-pages.yml`](../.github/workflows/preview-pages.yml) — pull-request previews.
