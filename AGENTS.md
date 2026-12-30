# Inventory — Agent Instructions

## Build & Run

Use npm from the repository root. This is an Nx TypeScript monorepo; do not
replace npm, Nx, Vite, Vitest, or Playwright with alternate tooling.

```powershell
npm ci                 # Install the locked dependency graph
npm start              # Start inventory-web on http://localhost:4200
npm run dev            # Start inventory-web and the local API together
npm run build          # Build all projects
npm run typecheck      # Type-check all projects
npm run lint           # Lint all projects
npm run format:check   # Check formatting with Oxfmt
npm run format         # Format with Oxfmt; pass paths to limit changes
npm test               # Run all Vitest suites
npm run e2e            # Run Playwright critical flows in Chromium
npm run pseudo-locale  # Check every page in the en-XA and en-Arab pseudo-locales
npm run graph          # Open the Nx project graph
```

Prefer the smallest Nx target that covers a change:

```powershell
npx nx test @inventory/domain
npx nx test @inventory/data-access
npx nx test @inventory/feature-inventory
npx nx test @inventory/feature-recipes
npx nx test @inventory/inventory-web
npx nx test @inventory/i18n
npx nx e2e @inventory/inventory-web-e2e
npx nx run @inventory/inventory-web-e2e:pseudo-locale
```

## Task Routing

Start with the narrowest relevant files and follow any nearer `AGENTS.md`.

| Change                                                     | Read first                                                        | Minimum validation                        |
| ---------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------- |
| Domain type, validation, matching, shopping, or cost logic | `libs/domain/AGENTS.md`, `docs/domain-and-data.md`                | `npx nx test @inventory/domain`           |
| IndexedDB store, migration, seed, or repository operation  | `libs/data-access/AGENTS.md`, `docs/domain-and-data.md`           | Domain and data-access tests              |
| Ingredient, tool, location, or leftover UI                 | `libs/feature-inventory/`, app route wiring                       | Feature test, app typecheck, relevant E2E |
| Recipe, discovery, book, tag, or meal-plan UI              | `libs/feature-recipes/`, app route wiring                         | Feature test, app typecheck, relevant E2E |
| Route, shell, PWA, or application composition              | `apps/inventory-web/`, `libs/ui/`, `docs/runtime-and-delivery.md` | App/UI tests, build, relevant E2E         |
| Playwright scenario or visible workflow                    | `apps/inventory-web-e2e/AGENTS.md`                                | Targeted or full E2E project              |
| CI, Pages, or preview behavior                             | `.github/workflows/`, `docs/runtime-and-delivery.md`              | YAML review and relevant local build      |
| Architecture or agent guidance                             | `docs/README.md`, `docs/adr/README.md`, `AGENTS.md`               | Oxfmt, links, Mermaid, `git diff --check` |

## Testing

- Vitest and Testing Library cover domain, data-access, feature, UI, and app
  behavior next to their implementations in `*.spec.ts` and `*.spec.tsx`.
- Playwright tests live in `apps/inventory-web-e2e/src/`.
- Add or update Playwright coverage for user-visible behavior changes.
- Before committing, run the targeted tests plus typecheck and lint for affected
  projects. Run the full relevant suite when shared domain or persistence
  behavior changes.
- CI runs on every pull request and on pushes to `main`. Its `validate` job runs
  `npm run format:check` and `nx affected -t lint typecheck test build`, and
  separate jobs run the full Playwright project and the pseudo-locale pages.
- Jobs that start a browser run in the `mcr.microsoft.com/playwright` image for
  the lockfile's `@playwright/test`, with a `timeout-minutes`, and never
  install browsers through apt. Update the image tag in `ci.yml` in the same
  pull request that updates Playwright; each job's image check fails until
  they match.
- Keep the `CI` job in `.github/workflows/ci.yml` running on every pull request:
  no workflow-level `paths` filter, and every other job in that workflow listed
  in its `needs`. It's the default branch's one required check, following the
  wintermuted
  [green builds standard](https://github.com/wintermuted/corpo/blob/main/docs/adr/0003-keep-pull-requests-and-default-branches-green.md).
- Pin Node only in `.nvmrc`, as a major line such as `26`. Workflows read it
  with `node-version-file: .nvmrc`; keep `engines.node`, the API image and the
  `@types/node` major on the same line.
- `.npmrc` sets `strict-allow-scripts=true`. Review a new dependency's install
  script in `allowScripts` (approve build tools by name with
  `npm install-scripts approve --no-allow-scripts-pin <name>`) instead of
  turning the setting off.
- When Dependabot can't fix an alert because a parent pins the vulnerable
  transitive package, upgrade the parent, or add an `overrides` entry scoped to
  that parent in the root `package.json` with a line in its `"//"` array that
  names the parent and advisory and says when to remove it.

## Definition of Done

- The change satisfies the requested behavior rather than only a proxy symptom.
- Targeted tests pass; shared behavior has appropriately broad regression
  coverage.
- Affected projects pass typecheck and lint, and build when runtime output can
  change.
- User-visible behavior changes include Playwright coverage.
- Stable-ID, strict-matching, local-first, and library-boundary invariants remain
  intact.
- Architecture docs are updated when project dependencies, domain/persistence,
  runtime, or delivery behavior changes.
- `git diff --check` is clean and the diff contains no unrelated generated files.

## Project Structure

```text
apps/inventory-web/       React 19 and Vite PWA; routing and composition root
apps/inventory-web-e2e/   Playwright critical user flows
apps/inventory-api/       Provider-neutral backend application core
libs/domain/              Framework-independent records, validation, and rules
libs/data-access/         IndexedDB schema, migrations, seed data, repositories
libs/backend-data-access/ Backend transaction ports and in-memory test adapter
libs/feature-inventory/   Ingredient, tool, location, and leftover experiences
libs/feature-recipes/     Discovery, recipes, books, tags, and meal planning
libs/ui/                  Shared application shell and presentation primitives
libs/i18n/                Shared i18next setup, formatters, and pseudo-locales
docs/                     Architecture and delivery documentation
```

Read `docs/README.md` before changing project boundaries. The app owns
composition: feature libraries receive domain data and callbacks, while
`apps/inventory-web/src/app/app.tsx` binds callbacks to data-access operations.
Scoped instructions exist in `libs/domain/`, `libs/data-access/`, and
`apps/inventory-web-e2e/`.

## Code Style

- Keep TypeScript strict and follow the Oxlint and Oxfmt configuration.
- Run lint through Nx so module boundaries have a cached project graph.
  The local boundary plugin uses Nx graph data without installing ESLint.
  Oxfmt handles formatting locally and in CI.
- Use PascalCase for React components and domain interfaces, camelCase for
  functions and values, and stable prefixed IDs for persisted relationships.
- Keep domain functions deterministic and framework-independent.
- Keep browser database access inside `libs/data-access`.
- Export public library surfaces through each library's `src/index.ts`.
- Reuse `@wintermuted/ui-theme`; place application-specific composition styles
  in the consuming project instead of copying theme styles.
- Avoid broad catches and silent fallbacks. Surface failures through the
  established UI or let rejected persistence operations propagate.
- Add comments only where the reason for non-obvious logic is not evident.

```ts
export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}
```

## Domain Invariants

- A recipe is cookable only when every required ingredient is present and every
  required tool is owned.
- Optional ingredients never block recipe readiness.
- Ingredient, tool, recipe, book, leftover, and meal-plan relationships use
  stable IDs; normalized names are for duplicate detection.
- IndexedDB schema changes require an explicit versioned upgrade that preserves
  existing browser data.
- The product is local-first and browser-only. Do not introduce accounts,
  backend storage, or synchronization without an explicit product decision.

<!-- Begin JSDoc instruction snippet -->

## Doc comments

This repository documents its TypeScript code with JSDoc comments, following the [wintermuted JSDoc standard](https://github.com/wintermuted/corpo/blob/main/jsdoc/STANDARD.md). When you add or change TypeScript code, write or update the doc comments for the declarations you add or change, in the same change.

- Document every module-level function, class, interface, type alias and enum, exported or not; every exported constant; and every non-private member of those classes, interfaces and object types. Functions include arrow functions assigned to constants.
- Comments are not required for tests, stories, config files, `.d.ts` files, generated code, private class members, nested functions, inline callbacks and inline object types. JavaScript files are out of scope.
- Use `/** */` comments with no `{type}` annotations. TypeScript already has the types.
- Start with a one-sentence summary that ends with a period. Use a verb phrase for functions, methods, hooks and components ("Returns ...", "Creates ...", "Shows ..."), and a noun phrase for classes, types, constants and properties ("The ..."). Start booleans with "Whether" and callbacks with "Called when". Don't start with the name, "This function" or "Helper".
- Say what the declaration is for and what the signature doesn't show: units, valid ranges, special values such as `undefined`, side effects and errors. Don't repeat the name or the type, describe the implementation, or mention tickets or history. When the summary says everything, stop there.
- Tags, in this order:
  - `@param name - Description.` when a parameter has something its name and type don't show. If you write one, write one for every parameter, in order. Don't write one for a destructured parameter.
  - `@returns Description.` when the summary doesn't say what is returned or misses cases. Never for `void` or React components.
  - ``@throws `ErrorClass` if condition.`` for each error the function throws itself.
  - `@default value` only on a React component prop whose default the repository's documentation tooling reads, in addition to "Defaults to ..." in the description.
  - `@example` only when the way to call it isn't obvious.
  - `@deprecated Use {@link Replacement} instead.` on anything callers should stop using.
  - Don't use `@type`, `@typedef`, `@property`, `@template` or other tags that repeat what TypeScript knows. Write defaults as "Defaults to ..." in the description.
- Overloads: comment each overload signature, not the implementation.
- React: comment the component with what the user sees or can do, and document every prop on its props type. Don't write `@param props` or `@returns` on a component.
- Existing comments: keep accurate ones, fix wrong or out-of-date ones, and remove `{type}` annotations.
- When the task is to add doc comments to existing code, change comments only: no code changes, renames or formatting changes. Mention any bugs you find in the pull request description instead of fixing them.
- Check the files you changed with `npx oxlint -c .oxlintrc.jsdoc.json -A all <path>`, or `npx eslint -c eslint.jsdoc.config.js <path>` in repositories that lint with ESLint, and add any missing comments it reports.

<!-- End JSDoc instruction snippet -->

<!-- Begin accessibility instruction snippet -->

## Accessibility

This repo follows the wintermuted accessibility standard: WCAG 2.2 Level AA, described in `accessibility/STANDARD.md` in wintermuted/corpo.

- Keep the shared accessibility lint config (`.oxlintrc.a11y.json`, or `eslint.a11y.config.js` in ESLint repos) identical to the corpo copy. Put repo-specific component mappings and rule options in this repo's own lint config.
- Don't turn off a jsx-a11y rule, a Storybook a11y test or an axe rule to make CI pass. Fix the barrier, or scope the exclusion as narrowly as possible with a reason and a link to an issue labeled `a11y`.
- Give every new page a Playwright axe check. Where this repo has Storybook, give every new component a story so the a11y addon tests it.
- Passing the automated checks doesn't prove a page is accessible. Before a public release, still check keyboard-only use, a screen reader, 200% zoom and 320px reflow, reduced motion, and contrast in every theme.
- Keep the accessibility statement, `docs/accessibility.md`, current: update it in the pull request that changes what the checks cover, fixes a known limitation or records a manual check, and list each open barrier issue, an `a11y` issue that describes something that doesn't work for someone, under Known limitations. Other `a11y` issues, such as badge, statement or check-coverage Tasks, don't go there. Don't call this app "WCAG compliant" or "conformant", and don't add a conformance claim or the W3C conformance logo, unless the owner asks and the standard's rule for conformance claims is met.

<!-- End accessibility instruction snippet -->

[docs/accessibility.md](docs/accessibility.md) is the accessibility statement: what this repo checks, its known limitations, how to report a barrier and, under For contributors, how to run the checks. Update it, and its `Last updated` date, in the pull request that changes what the checks cover or fixes or finds a barrier.

<!-- Begin internationalization instruction snippet -->

## Internationalization

This repo follows the wintermuted internationalization standard, described in `i18n/STANDARD.md` in wintermuted/corpo. Its Adoption notes list problems other repos ran into, each with its fix. The app is ready to translate: English is the source locale, and every language is a catalog.

- Put all user-facing text in the i18next catalog and render it with `t()` or `<Trans>`. That includes text in JSX, the `alt`, `aria-*`, `label`, `placeholder` and `title` attributes, the page title, toasts and error messages. Use interpolation (`"Signed in as {{name}}"`), never concatenation, and plural keys (`_one`, `_other`) with `count`.
- Add every new key to the English catalog. Give every other language the same keys and the plural forms `Intl.PluralRules` lists for it.
- Format dates, times, numbers, currency, units, lists and relative times with `Intl` and the active locale. Never call `toLocale*String()` without a locale or hard-code `en-US`, and label a place's time with its time zone. The pseudo-locales show `20.12.2026`, and `en-XA` shows `1’234.5`, so `12/20/2026` or `1,234.5` there means the active locale wasn't used. Use locale-independent formats, such as `toISOString()`, for CSV, URLs, APIs and logs.
- Use CSS logical properties (`margin-inline-start`, `inset-inline-end`) instead of `left` and `right`, and mirror icons that point in a direction with a `[dir="rtl"]` selector, not `:dir()`, which CSS minifiers can rewrite so it misses `en-Arab`. Don't give text containers fixed widths.
- Isolate an interpolated value whose direction can differ from the message's, such as a name, a code like `#C084FC`, a file name or a number with a unit: put it in `<bdi>`, with `translate="no"` for user data, or wrap it with `isolate()`, which puts it between U+2068 and U+2069, in a plain string such as a native `title`. Don't isolate values with an i18next hook. A value that moves with `?lng=en-Arab`, such as `C084FC#`, isn't isolated, and the pseudo-locale page check fails it.
- APIs return error codes, and the UI turns each one into a message.
- Keep the copied files unchanged: `.oxlintrc.i18n.json` (or `eslint.i18n.config.js`), `tools/i18n-plugin.mjs`, `.stylelintrc.i18n.json`, `pseudo-locale.ts`, `catalog-check.ts` and `pseudo-locale-page.ts`. Don't turn off a lint or Stylelint rule, skip a pseudo-locale page check, or add text to the helper's `allow` list to make CI pass. Fix the code, or add the narrowest exception, with a reason and a link to an issue labeled `i18n`. Mark text that's never translated, such as a product name or user input, with `translate="no"`.
- Detect the language from `?lng=`, then the reader's saved pick, then the browser's language. Save a language only from the app's language picker; keep the detector's `caches: []`. Keep `<html lang>` and `dir` in step with the language the app shows.
- Give every new page a Playwright check in both pseudo-locales, `en-XA` and `en-Arab`. Look at new UI with `?lng=en-XA` and `?lng=en-Arab` for clipped text and layouts that don't mirror. Make sure each checked route reaches the real page, not an error page or a fallback: give the test server what the page needs, and wait in `ready` for something only that page shows.
- For a name or other user data inside an accessible label, use visually hidden `<Trans>` text with the name in a `translate="no"` span. Where the label has to be an attribute, such as `alt` or `title`, interpolate the name with `t()`, which the page check skips. Don't add the name to `allow`.

<!-- End internationalization instruction snippet -->

[docs/internationalization.md](docs/internationalization.md) lists what this repo checks, how to run the checks and the known gaps.

<!-- Begin search instruction snippet -->

## Search engines

This repo's site follows the wintermuted search standard, described in `search/STANDARD.md` in wintermuted/corpo.

- When you add, rename or remove a page, decide whether search engines may index it. Landing, feature and help pages and the accessibility statement are indexable. Views of a person's own data, share links that carry state, the not-found view and Storybook aren't.
- Give every indexable page, in the HTML the server sends, its own title (15–60 characters) and description (70–160), a `rel=canonical` equal to its sitemap URL, Open Graph and X card tags with an absolute 1200×630 image and alt text, and `<html lang>`. Don't leave any of these to a script.
- Mark every other page `<meta name="robots" content="noindex">`, or give it the canonical URL of the clean page. Don't use `Disallow` in `robots.txt` to keep a page out of search results.
- The build generates `sitemap.xml` from the site's pages. Don't edit it by hand, and don't use the build date as `lastmod`.
- Take the site's title and description from the messaging kit, `docs/product/messaging.md` in wintermuted/corpo. If you change one here, change the kit too. Don't add ratings, reviews, user counts or download counts to the structured data.
- Keep `robots.txt`'s `Content-Signal` line as the standard gives it, and don't block a crawler, unless the owner changes the policy.
- Keep the `workers.dev` rule in `_headers`, which keeps previews out of search results.

<!-- End search instruction snippet -->

In this repository the build writes `robots.txt` and `sitemap.xml` from `apps/inventory-web/src/build/search.ts`. Its `SITE_PAGES` has every page, each listed or left out with a reason, so add each new route there. The app marks every route outside `INDEXABLE_ROUTES` in `apps/inventory-web/src/app/search-indexing.ts` `noindex`, so add a listed route there too.

<!-- Begin ADR instruction snippet -->

## Architecture Decision Records

This repository records significant architecture decisions as ADRs in `docs/adr/`, following the [wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md).

- Before making an architectural change, read `docs/adr/README.md` and the relevant ADRs. Follow decisions with status `Accepted`. If a change would contradict an accepted ADR, say so and propose a superseding ADR instead of silently diverging.
- Propose a new ADR, in the same pull request as the change, when the change:
  - introduces a new runtime, infrastructure or hosting choice;
  - changes the data ownership or persistence model;
  - changes authentication, authorization or trust boundaries;
  - changes package or module boundaries;
  - adopts or removes a significant dependency or framework;
  - is otherwise expensive to reverse.
- Routine refactors, bug fixes, dependency version bumps and per-feature plans do not need an ADR.
- To write an ADR, copy `docs/adr/template.md` if this repository has one, otherwise the [corpo ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md), to `docs/adr/NNNN-kebab-case-title.md` using the next unused four-digit number, and add it to the index in `docs/adr/README.md`. Set `Status: Proposed` unless the repository owner has already made the decision, in which case use `Accepted`. Proposed ADRs are not in force.
- Use the four statuses only (`Proposed`, `Accepted`, `Superseded`, `Deprecated`); put extra detail such as partial implementation in an optional `Status note:` bullet. `Status note` and repository-specific metadata bullets may be updated on accepted ADRs without changing `Date`.
- Link to ADR files or headings, not line anchors such as `#L13`.
- Do not rewrite accepted ADRs. To change direction, add a new ADR that supersedes the old one, and update the old ADR's `Status`, `Date` and `Superseded by` metadata and the index.
- Exception: when conforming existing ADRs to the standard during adoption, you may change their location, file name, title format, metadata and section order, but never the decision text, and keep their original `Date`. See [Conforming existing ADRs](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md#conforming-existing-adrs).

<!-- End ADR instruction snippet -->

## Git Workflow

- Use conventional commits such as `feat(inventory): ...`,
  `fix(pages): ...`, `test(e2e): ...`, and `docs(architecture): ...`.
- Keep commits focused and do not include generated output or dependency folders.
- After any `npm install` or dependency change, run `npm run lockfile:normalize`
  before committing; CI rejects lockfiles that resolve packages from a private
  registry mirror instead of the public npm registry.
- Do not bypass hooks, force-push, or push directly to `main`.
- Pull request titles should use the same conventional style.

## Boundaries

- ✅ **Always do:** Search for existing helpers before adding logic; preserve
  strict matching; validate with targeted Nx tasks; update architecture docs
  when boundaries, persistence, runtime, or delivery behavior changes.
- ⚠️ **Ask first:** Add or replace dependencies; change IndexedDB stores or
  schema versions; alter public library exports; change GitHub Actions or Pages
  deployment behavior; introduce a backend or synchronization.
- 🚫 **Never do:** Access IndexedDB outside `libs/data-access`; put React or
  browser APIs in `libs/domain`; use display names as relationship keys; copy
  `@wintermuted/ui-theme` styles locally; commit secrets, `node_modules/`, or
  build output.
