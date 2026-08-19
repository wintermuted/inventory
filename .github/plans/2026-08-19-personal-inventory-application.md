# Personal Inventory Application

## Overview

Build a private, local-first cooking inventory as an npm-based Nx TypeScript
monorepo. The React/Vite PWA tracks ingredient availability and cooking-tool
ownership, supports manual recipe authoring, and discovers recipes for which all
required items are present.

## Phases

- [x] Initialize `wintermuted/inventory` and create the Nx workspace.
- [x] Add domain, data-access, inventory, recipe, and UI libraries.
- [x] Implement strict recipe matching and validation.
- [x] Implement versioned IndexedDB persistence and starter catalogs.
- [x] Integrate `@wintermuted/ui-theme` and responsive navigation.
- [x] Implement ingredient and tool inventory flows.
- [x] Implement recipe authoring and recipe discovery.
- [x] Add PWA metadata and offline application-shell caching.
- [x] Add unit, component, and Playwright test coverage.
- [x] Add GitHub pull-request CI and repository documentation.

## Relevant Files

- `apps/inventory-web`
- `apps/inventory-web-e2e`
- `libs/domain`
- `libs/data-access`
- `libs/feature-inventory`
- `libs/feature-recipes`
- `libs/ui`
- `.github/workflows/ci.yml`

## Verification

GitHub Actions runs Nx affected lint, type-check, test, and build targets. The
Playwright project covers inventory changes, recipe authoring, strict matching,
and persistence after reload.

## Decisions

- Data stays in IndexedDB with no account or synchronization.
- Inventory presence is boolean; quantities are deferred.
- Required tools participate in matching exactly like required ingredients.
- Optional ingredients never block a recipe.
- Hosting is deferred; CI is included.
