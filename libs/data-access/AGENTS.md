# Data Access Library — Agent Instructions

## Build & Test

Run commands from the repository root:

```powershell
npx nx test @inventory/data-access
npx nx typecheck @inventory/data-access
npx nx lint @inventory/data-access
```

The root `AGENTS.md` still applies. This file adds rules for
`libs/data-access/`.

## Purpose

This library is the only application layer that opens IndexedDB. It owns the
`wintermuted-inventory` schema, upgrades, starter catalog maintenance,
persistence validation, transactions, and the operation-oriented API consumed by
the web application.

```text
src/index.ts                Public package surface
src/lib/data-access.ts      Schema, migrations, seed data, reads, and writes
src/lib/data-access.spec.ts Public persistence API contract tests
```

## Persistence Rules

- Keep all `idb`, `openDB`, `DBSchema`, object-store, index, and transaction
  access in this library.
- Reuse domain types, ID creation, normalization, and intrinsic validation from
  `@inventory/domain`.
- Treat `DATABASE_VERSION` and `STARTER_CATALOG_VERSION` as separate concerns:
  schema upgrades preserve stored records; catalog updates maintain starter
  content.
- Add schema changes as monotonic `oldVersion` upgrade steps. Never rewrite or
  remove an earlier upgrade path needed by existing browsers.
- Complete multi-store writes in one transaction and await `transaction.done`.
- Validate references and storage-specific constraints before committing data.
- Keep `loadInventory` sorting and snapshot shape aligned with
  `InventorySnapshot`.
- Export persistence operations through `src/index.ts`; do not expose the
  database handle.

## Change Checklist

| Change                           | Required follow-through                                                         |
| -------------------------------- | ------------------------------------------------------------------------------- |
| Store, index, or persisted shape | Bump schema version, add an upgrade, preserve old data, update domain/data docs |
| Starter catalog content          | Consider catalog version and existing user customizations                       |
| Public operation                 | Update the API contract test and app composition call sites                     |
| Cross-record deletion            | Check every stable-ID reference and define cleanup behavior                     |
| Validation                       | Test accepted and rejected values without silent fallback                       |

## Boundaries

- ✅ **Always do:** Keep transactions explicit, preserve user data, use stable
  IDs, and test the public persistence contract.
- ⚠️ **Ask first:** Bump database/catalog versions, add or remove stores or
  indexes, change deletion semantics, or reset existing data.
- 🚫 **Never do:** Access IndexedDB from apps or feature libraries, swallow
  transaction failures, use names as foreign keys, or delete migrations required
  by an older database version.
