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
npm run graph          # Open the Nx project graph
```

Prefer the smallest Nx target that covers a change:

```powershell
npx nx test @inventory/domain
npx nx test @inventory/data-access
npx nx test @inventory/feature-inventory
npx nx test @inventory/feature-recipes
npx nx test @inventory/inventory-web
npx nx e2e @inventory/inventory-web-e2e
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
- CI runs `nx affected -t lint typecheck test build` and the full Playwright
  project.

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
  Oxfmt handles formatting locally and in the infrastructure workflow.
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
- To write an ADR, copy the [ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md) to `docs/adr/NNNN-kebab-case-title.md` using the next unused four-digit number, set `Status: Proposed`, and add it to the index in `docs/adr/README.md`.
- Do not rewrite accepted ADRs. To change direction, add a new ADR that supersedes the old one, and update the old ADR's `Status`, `Date` and `Superseded by` metadata and the index.

## Git Workflow

- Use conventional commits such as `feat(inventory): ...`,
  `fix(pages): ...`, `test(e2e): ...`, and `docs(architecture): ...`.
- Keep commits focused and do not include generated output or dependency folders.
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
