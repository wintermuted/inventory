---
title: 'Backend Durable Database Plan'
description: 'Implementation plan for replacing the development in-memory backend store with a production-ready durable database adapter.'
---

# Backend durable database plan

## Overview

The backend API already has the right seam for durable persistence: `InventoryApi` accepts a
`BackendStore` port and runs every account operation through `resolveAccount()` and
`transact()` ([inventory-api.ts:160](../../apps/inventory-api/src/lib/inventory-api.ts#L160),
[backend-data-access.ts:61](../../libs/backend-data-access/src/lib/backend-data-access.ts#L61)).
What is missing is the production adapter behind that port. The local server currently composes
`InventoryApi` with `InMemoryBackendStore`, and the production entry point deliberately refuses to
boot because durable storage composition remains future work
([server.dev.ts:19](../../apps/inventory-api/src/server.dev.ts#L19),
[server.ts:9](../../apps/inventory-api/src/server.ts#L9)).

This plan implements a PostgreSQL-backed `BackendStore` as the first durable backend database.
PostgreSQL is the recommended first adapter because the existing plan already requires relational
correctness properties: unique external identities, account-scoped records, unique mutation
receipts, account/version indexes, transactional writes, and pull queries over ordered tombstones
([2026-08-26-account-backed-persistence.md:245](./2026-08-26-account-backed-persistence.md#L245),
[2026-08-26-account-backed-persistence.md:250](./2026-08-26-account-backed-persistence.md#L250)).

## Goals

- Add a durable backend database adapter without moving business rules out of `InventoryApi`
  ([inventory-api.ts:154](../../apps/inventory-api/src/lib/inventory-api.ts#L154)).
- Preserve the `BackendStore` and `BackendTransaction` port contracts so the in-memory adapter
  remains useful for tests and local development
  ([backend-data-access.ts:41](../../libs/backend-data-access/src/lib/backend-data-access.ts#L41)).
- Make the production server able to compose a real database adapter from
  `INVENTORY_API_DATABASE_URL`, while still failing fast when configuration is incomplete
  ([server-config.ts:17](../../apps/inventory-api/src/lib/server-config.ts#L17),
  [server-config.ts:146](../../apps/inventory-api/src/lib/server-config.ts#L146)).
- Guarantee account isolation by resolving ownership from verified `(issuer, subject)` identities,
  not client-provided account IDs
  ([backend-data-access.ts:86](../../libs/backend-data-access/src/lib/backend-data-access.ts#L86),
  [inventory-api.ts:180](../../apps/inventory-api/src/lib/inventory-api.ts#L180)).
- Preserve ordered mutation semantics: idempotent mutation receipts, strict client sequence checks,
  monotonic server versions, durable tombstones, and rollback on validation failure
  ([inventory-api.ts:486](../../apps/inventory-api/src/lib/inventory-api.ts#L486),
  [inventory-api.ts:514](../../apps/inventory-api/src/lib/inventory-api.ts#L514),
  [inventory-api.ts:520](../../apps/inventory-api/src/lib/inventory-api.ts#L520),
  [inventory-api.ts:541](../../apps/inventory-api/src/lib/inventory-api.ts#L541)).

## Non-goals

- Do not replace the Node HTTP host or route surface; the accepted API boundary keeps the HTTP
  adapter separate from provider-specific storage choices
  ([0005-production-api-server-boundary.md:25](../../docs/decisions/0005-production-api-server-boundary.md#L25)).
- Do not introduce browser database access outside `libs/data-access`; browser IndexedDB remains
  separate from backend persistence
  ([domain-and-data.md:228](../../docs/domain-and-data.md#L228)).
- Do not enable production mode until the OIDC verifier is also implemented; the database adapter
  is necessary but not sufficient for a production server
  ([0005-production-api-server-boundary.md:19](../../docs/decisions/0005-production-api-server-boundary.md#L19),
  [server.ts:9](../../apps/inventory-api/src/server.ts#L9)).
- Do not add multi-user household sharing, field-level conflict merging, or recovery UX in this
  stage; server-order last-write-wins remains the accepted synchronization rule
  ([2026-08-26-account-backed-persistence.md:349](./2026-08-26-account-backed-persistence.md#L349)).

## Architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    Client[Browser sync coordinator or API client]
    Host[Node HTTP adapter]
    Auth[IdentityVerifier]
    Core[InventoryApi]
    Port[BackendStore port]
    Memory[InMemoryBackendStore]
    Postgres[PostgreSQLBackendStore]
    DB[(PostgreSQL)]

    Client --> Host
    Host --> Auth
    Host --> Core
    Core --> Port
    Port --> Memory
    Port --> Postgres
    Postgres --> DB

    classDef durable fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Client,Host,Auth,Core,Port,Memory,Postgres,DB durable
```

`InventoryApi` should continue to be unaware of SQL. The production composition root should create
the PostgreSQL connection pool, build `PostgreSQLBackendStore`, pass it to `InventoryApi`, and
register lifecycle cleanup with the existing server runtime helpers
([server-runtime.ts:11](../../apps/inventory-api/src/lib/server-runtime.ts#L11),
[server-runtime.ts:44](../../apps/inventory-api/src/lib/server-runtime.ts#L44)).

## Proposed package and dependency layout

| Area                   | Plan                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Database adapter code  | Add PostgreSQL implementation in `libs/backend-data-access`, next to the existing in-memory adapter, because that library already owns `BackendStore`, `BackendTransaction`, account devices, mutation receipts, imports, and record state ([backend-data-access.ts:1](../../libs/backend-data-access/src/lib/backend-data-access.ts#L1)). |
| SQL migrations         | Add a migration folder under `libs/backend-data-access`, for example `libs/backend-data-access/migrations/postgres`, so schema changes live with the adapter that uses them.                                                                                                                                                               |
| Production composition | Update `apps/inventory-api/src/server.ts` to construct the PostgreSQL store from `config.databaseUrl` after the adapter and OIDC verifier exist ([server-config.ts:151](../../apps/inventory-api/src/lib/server-config.ts#L151)).                                                                                                          |
| Local development      | Keep `apps/inventory-api/src/server.dev.ts` on `InMemoryBackendStore` by default to avoid making local UI/API startup depend on a database ([server.dev.ts:19](../../apps/inventory-api/src/server.dev.ts#L19)). Add an opt-in local database task only after migrations and bootstrap commands exist.                                     |
| Tests                  | Keep existing in-memory tests, then add adapter parity tests that run against PostgreSQL and assert the same port-level behavior.                                                                                                                                                                                                          |

## Logical schema

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
erDiagram
    ACCOUNTS ||--o{ ACCOUNT_IDENTITIES : owns
    ACCOUNTS ||--o{ DEVICES : has
    ACCOUNTS ||--o{ ACCOUNT_RECORDS : stores
    ACCOUNTS ||--o{ MUTATION_RECEIPTS : deduplicates
    ACCOUNTS ||--o{ ACCOUNT_IMPORTS : receives
    DEVICES ||--o{ MUTATION_RECEIPTS : sends
    DEVICES ||--o{ ACCOUNT_IMPORTS : starts

    ACCOUNTS {
        uuid account_id PK
        bigint next_server_version
        timestamptz deletion_requested_at
        timestamptz created_at
        timestamptz updated_at
    }
    ACCOUNT_IDENTITIES {
        uuid account_id FK
        text issuer
        text subject
        timestamptz created_at
    }
    DEVICES {
        uuid account_id FK
        text device_id
        text display_name
        bigint last_accepted_client_sequence
        bigint last_pulled_version
        timestamptz last_seen_at
        timestamptz retired_at
    }
    ACCOUNT_RECORDS {
        uuid account_id FK
        text entity_type
        text entity_id
        jsonb payload
        boolean deleted
        bigint server_version
        timestamptz server_updated_at
        integer schema_version
    }
    MUTATION_RECEIPTS {
        uuid account_id FK
        text mutation_id
        text device_id
        text entity_type
        text entity_id
        bigint client_sequence
        text mutation_fingerprint
        bigint server_version
        timestamptz accepted_at
    }
    ACCOUNT_IMPORTS {
        uuid account_id FK
        text import_id
        text device_id
        text status
        jsonb local_counts
        timestamptz created_at
        timestamptz confirmed_at
        timestamptz completed_at
    }
```

### Tables and constraints

| Table                | Purpose                                                                   | Required constraints and indexes                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `accounts`           | Opaque account state and per-account version allocator.                   | Primary key `account_id`; `next_server_version >= 1`; nullable `deletion_requested_at`.                                                                      |
| `account_identities` | Maps verified external identities to accounts.                            | Unique `(issuer, subject)`; foreign key to `accounts`; no email/display-name ownership key.                                                                  |
| `devices`            | Stores account-scoped device registration and sync progress.              | Primary key `(account_id, device_id)`; indexes for active devices; nullable `retired_at`.                                                                    |
| `account_records`    | Stores the latest live record or tombstone for every account/entity pair. | Primary key `(account_id, entity_type, entity_id)`; unique `(account_id, server_version)`; index `(account_id, server_version)` for pull pages.              |
| `mutation_receipts`  | Provides idempotency and mutation fingerprint checks.                     | Unique `(account_id, mutation_id)`; foreign key `(account_id, device_id)` to `devices`; index `(account_id, server_version)`.                                |
| `account_imports`    | Tracks import preview, completion, and cancellation state.                | Primary key `(account_id, import_id)`; foreign key `(account_id, device_id)` to `devices`; status check for `pending-confirmation`, `complete`, `cancelled`. |
| `schema_migrations`  | Records applied migration versions and checksums.                         | Primary key `version`; checksum and applied timestamp required.                                                                                              |

Store `payload` as `jsonb` and keep `entity_type`, `entity_id`, `deleted`, `server_version`,
`server_updated_at`, and `schema_version` as first-class columns. Pull, export, tombstone, and
diagnostic queries should not need to inspect JSON payloads because those fields are already
separate in `RemoteRecord`
([sync-contracts.ts:64](../../libs/sync-contracts/src/lib/sync-contracts.ts#L64),
[sync-contracts.ts:71](../../libs/sync-contracts/src/lib/sync-contracts.ts#L71)).

## Transaction model

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    participant API as InventoryApi
    participant Store as PostgreSQLBackendStore
    participant Tx as SQL transaction
    participant DB as PostgreSQL

    API->>Store: resolveAccount(identity)
    Store->>DB: INSERT account and identity or SELECT existing
    DB-->>Store: account_id
    API->>Store: transact(account_id, operation)
    Store->>Tx: BEGIN
    Store->>Tx: SELECT account FOR UPDATE
    API->>Tx: BackendTransaction reads and writes
    Tx->>DB: allocate server versions from locked account row
    Tx->>DB: upsert records, devices, receipts, imports
    API->>Tx: validateAccountRecordReferences(listCurrentRecords())
    Store->>Tx: COMMIT
    Tx-->>API: cloned result
```

The in-memory adapter serializes operations through a queue, clones account state, and commits only
after the operation succeeds ([backend-data-access.ts:227](../../libs/backend-data-access/src/lib/backend-data-access.ts#L227),
[backend-data-access.ts:243](../../libs/backend-data-access/src/lib/backend-data-access.ts#L243)).
The PostgreSQL adapter must provide the same externally visible semantics with database
transactions:

1. `resolveAccount(identity)` inserts or selects the account identity atomically under the unique
   `(issuer, subject)` constraint.
2. `transact(accountId, operation)` opens a SQL transaction and locks the account row with
   `SELECT ... FOR UPDATE`.
3. `allocateServerVersion()` reads and increments `accounts.next_server_version` inside the same
   transaction, then returns the allocated value.
4. `putRecord()`, `putMutationReceipt()`, `putDevice()`, `putImport()`, and
   `setDeletionRequestedAt()` buffer or execute SQL writes inside the transaction.
5. If `InventoryApi` throws during validation, sequence checking, fingerprint comparison, or final
   relationship validation, the SQL transaction rolls back every allocated version and every write
   ([inventory-api.ts:211](../../apps/inventory-api/src/lib/inventory-api.ts#L211),
   [inventory-api.ts:499](../../apps/inventory-api/src/lib/inventory-api.ts#L499),
   [inventory-api.ts:541](../../apps/inventory-api/src/lib/inventory-api.ts#L541)).

## Implementation stages

### Stage 1: Database choice and migration foundation

- Add a PostgreSQL driver dependency and a small migration runner dependency or script.
- Add `schema_migrations` and the initial SQL migration for the schema above.
- Add npm/Nx tasks for applying and checking migrations against `INVENTORY_API_DATABASE_URL`.
- Add README documentation for local PostgreSQL setup and required environment variables.
- Validation gate: migration tests apply the schema to an empty database and verify all expected
  tables, constraints, and indexes.

### Stage 2: PostgreSQL port adapter

- Implement `PostgreSQLBackendStore` in `libs/backend-data-access`.
- Reuse the existing `BackendStore` and `BackendTransaction` interfaces rather than changing
  `InventoryApi` ([backend-data-access.ts:41](../../libs/backend-data-access/src/lib/backend-data-access.ts#L41)).
- Convert between PostgreSQL rows and the existing `BackendDevice`, `MutationReceipt`,
  `AccountImport`, and `RemoteRecord` shapes
  ([backend-data-access.ts:15](../../libs/backend-data-access/src/lib/backend-data-access.ts#L15),
  [backend-data-access.ts:24](../../libs/backend-data-access/src/lib/backend-data-access.ts#L24),
  [backend-data-access.ts:31](../../libs/backend-data-access/src/lib/backend-data-access.ts#L31)).
- Keep JSON payloads structurally validated by the existing sync validators at API boundaries;
  the database adapter should preserve values, not reinterpret domain rules
  ([sync-contracts.ts:29](../../libs/sync-contracts/src/lib/sync-contracts.ts#L29)).
- Validation gate: port parity tests pass against both `InMemoryBackendStore` and
  `PostgreSQLBackendStore`.

### Stage 3: Transaction and concurrency hardening

- Add concurrent push tests proving exactly one sequence path wins when two requests race on the
  same device.
- Add idempotency tests proving repeated mutation IDs with identical fingerprints return the
  original server version and repeated IDs with different content roll back
  ([inventory-api.ts:496](../../apps/inventory-api/src/lib/inventory-api.ts#L496),
  [inventory-api.ts:499](../../apps/inventory-api/src/lib/inventory-api.ts#L499)).
- Add pull pagination tests proving `(account_id, server_version)` ordering includes tombstones and
  never returns another account's records.
- Add account deletion tests proving `deletion_requested_at` blocks future push, pull, import,
  export, and status operations through `assertAccountActive`
  ([inventory-api.ts:74](../../apps/inventory-api/src/lib/inventory-api.ts#L74)).
- Validation gate: database integration tests run repeatably from a clean schema and from a migrated
  schema.

### Stage 4: Production composition behind feature-complete adapters

- Update production composition to create a PostgreSQL connection pool from
  `config.databaseUrl` only after the OIDC verifier stage also exists
  ([server-config.ts:151](../../apps/inventory-api/src/lib/server-config.ts#L151)).
- Add graceful shutdown for the database pool alongside server shutdown
  ([server-runtime.ts:44](../../apps/inventory-api/src/lib/server-runtime.ts#L44)).
- Add production readiness checks that verify database connectivity without exposing account data.
- Keep development mode on `InMemoryBackendStore`; add an explicit local database mode only if the
  team wants integration testing outside CI.
- Validation gate: production mode no longer throws the durable-storage placeholder error after both
  production identity and database composition are present.

### Stage 5: Operational controls

- Add migration rollback guidance for safe backward-compatible schema changes.
- Add connection-pool settings, statement timeouts, idle timeouts, and health telemetry.
- Add backup/restore runbooks and account-delete retention behavior.
- Add non-sensitive audit events for account deletion, import confirmation, and repeated
  idempotency conflicts.
- Add load and soak tests for push, pull, export, and import confirmation with realistic account
  record counts.

## Test matrix

| Behavior           | Required tests                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Identity isolation | Two identities with the same `deviceId` and `entityId` cannot read or overwrite each other's records.                        |
| Version allocation | Concurrent writes on one account allocate unique, gap-free server versions or roll back failed allocations completely.       |
| Idempotency        | Replayed mutation IDs with identical content return the same acknowledgement; different content is rejected and rolled back. |
| Client sequence    | Push rejects out-of-order client sequences and does not advance device state.                                                |
| Pull pagination    | Pull returns records after the decoded cursor in server-version order and advances `lastPulledVersion` only after success.   |
| Tombstones         | Deletes remain visible to pull as `deleted: true` records and are omitted from account export.                               |
| Import lifecycle   | Import preview, confirm, repeated confirm, cancel, and cancel-after-complete match current `InventoryApi` behavior.          |
| Account deletion   | Deletion is idempotent, records the first `requestedAt`, and blocks active account operations.                               |
| Migration safety   | Migrations apply from empty state, reject checksum drift, and are safe to run during deployment.                             |

## Rollout checklist

1. Choose hosted PostgreSQL target for development/staging/production.
2. Add driver and migration tooling through npm while preserving the Nx TypeScript monorepo.
3. Land schema migration and migration validation.
4. Land `PostgreSQLBackendStore` with parity tests.
5. Add CI service database or test container setup for adapter integration tests.
6. Add production database secrets and deployment configuration.
7. Enable production composition only when OIDC and database adapters are both present.
8. Keep the browser app in guest mode until the browser sync coordinator and account UI are ready.

## Open decisions

| Decision                    | Default recommendation                                 | Why it matters                                                                                                      |
| --------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL hosting provider | Use the same cloud as the eventual API host.           | Network, secret, backup, and observability integration should be operationally simple.                              |
| Migration tool              | Prefer a small SQL-first migration runner over an ORM. | The existing port is small and already owns domain behavior; an ORM would add little value for JSON record storage. |
| Local database task         | Add after migration runner exists.                     | The current `npm run dev` path should stay lightweight and not require PostgreSQL just to run the UI/API.           |
| Payload indexing            | Start with account/version indexes only.               | Current API reads by account/entity/version; JSON-field indexes should wait for query requirements.                 |
| Deletion retention          | Define before production launch.                       | Account deletion is already an API concept, but physical purge timing affects backups and compliance.               |

## References

- [Backend storage port and in-memory adapter](../../libs/backend-data-access/src/lib/backend-data-access.ts)
- [Backend API use cases](../../apps/inventory-api/src/lib/inventory-api.ts)
- [Production server configuration](../../apps/inventory-api/src/lib/server-config.ts)
- [Production server boundary ADR](../../docs/decisions/0005-production-api-server-boundary.md)
- [Account-backed persistence roadmap](./2026-08-26-account-backed-persistence.md)
- [Domain and data architecture](../../docs/domain-and-data.md)
