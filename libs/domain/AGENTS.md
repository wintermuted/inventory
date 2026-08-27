# Domain Library — Agent Instructions

## Build & Test

Run commands from the repository root:

```powershell
npx nx test @inventory/domain
npx nx typecheck @inventory/domain
npx nx lint @inventory/domain
```

The root `AGENTS.md` still applies. This file adds rules for `libs/domain/`.

## Purpose

This library is the framework-independent source of truth for inventory records,
drafts, validation, recipe readiness, partial matching, shopping-list
derivation, quantities, costs, tags, and stable ID creation.

```text
src/index.ts           Public package surface
src/lib/domain.ts      Domain contracts and pure functions
src/lib/domain.spec.ts Domain behavior and regression tests
```

## Working Rules

- Keep this package free of React, IndexedDB, routing, DOM, and other browser
  integration.
- Prefer deterministic functions whose inputs and outputs are domain values.
- Use stable IDs for relationships. Normalized names support duplicate detection
  only.
- Preserve strict readiness: every required ingredient must be present and every
  required tool owned; optional ingredients never block a recipe.
- Add draft validation here when the rule is intrinsic to the domain. Keep
  storage-transaction constraints in `libs/data-access`.
- Export public types and functions through `src/index.ts`.
- Add focused tests beside every changed rule, including failure and edge cases.

## Change Checklist

| Change                | Also inspect                                                                            |
| --------------------- | --------------------------------------------------------------------------------------- |
| Entity or draft shape | `libs/data-access/src/lib/data-access.ts`, feature consumers, `docs/domain-and-data.md` |
| Relationship IDs      | Seed data, persistence migrations, matching tests, route consumers                      |
| Recipe readiness      | `evaluateRecipe` callers and Playwright recipe-discovery flows                          |
| Meal-plan derivation  | `libs/feature-recipes/src/lib/meal-plan.tsx` and shopping-list tests                    |
| Public export         | All `@inventory/domain` imports and package typecheck                                   |

## Boundaries

- ✅ **Always do:** Preserve pure behavior, add regression tests, and update
  domain/data documentation when contracts change.
- ⚠️ **Ask first:** Change persisted entity shapes, ID semantics, readiness
  rules, or public exports.
- 🚫 **Never do:** Import React or `idb`, read browser globals, perform
  persistence, or replace stable relationships with display names.
