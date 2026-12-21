# Account-backed persistence plan

## Problem and approach

Inventory currently treats IndexedDB as the only data authority and reloads a complete
`InventorySnapshot` after each operation. The next architecture must persist a user's
data to an account without sacrificing offline behavior, stable IDs, framework-independent
domain rules, or the existing strict recipe-matching semantics.

The proposed approach is an offline-first synchronization layer:

- IndexedDB remains the browser's immediate read/write store.
- Every local mutation atomically updates the domain record and an outbox entry.
- A provider-neutral sync client pushes pending mutations and pulls account changes.
- A provider-neutral HTTP API authenticates an OIDC user, enforces account isolation,
  validates records, assigns monotonic server versions, and persists the latest record
  envelope plus tombstones.
- Server-assigned version order is authoritative. The first release uses per-record
  last-write-wins; client clocks never decide conflicts.
- Existing local-only users receive an explicit one-time merge preview and confirmation.
  Stable local IDs are preserved.

This keeps the current domain model in `libs/domain/src/lib/domain.ts:1`, evolves the
IndexedDB boundary in `libs/data-access/src/lib/data-access.ts:27`, and replaces direct
app-to-persistence composition in `apps/inventory-web/src/app/app.tsx:1` with a small
application service without moving storage concerns into feature libraries.

## Confirmed decisions

| Decision               | Choice                                                     |
| ---------------------- | ---------------------------------------------------------- |
| Backend platform       | Provider-neutral architecture and contracts                |
| Runtime data authority | IndexedDB remains the offline working store                |
| Cloud role             | Durable account backup and multi-device synchronization    |
| Conflict policy        | Per-record last-write-wins by server-assigned version/time |
| Existing local data    | Explicit one-time merge, preserving stable IDs             |
| Domain behavior        | Unchanged; cloud persistence does not alter matching rules |

## Target system context

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    User[Cook]
    StaticHost[Static PWA host]
    Identity[OIDC identity provider]

    subgraph Device[User device]
        Web[Inventory React PWA]
        Sync[Sync coordinator]
        Local[(IndexedDB records)]
        Outbox[(IndexedDB outbox and sync metadata)]
        Cache[Service worker cache]
    end

    subgraph Backend[Provider-neutral backend]
        API[Inventory sync API]
        Auth[Identity verifier]
        Service[Account sync service]
        Store[(Durable account store)]
    end

    StaticHost -->|Application assets| Web
    User --> Web
    Web --> Local
    Web --> Sync
    Web --> Cache
    Web -->|Authorization Code + PKCE| Identity
    Sync -->|OIDC access token over HTTPS| API
    API --> Auth
    Auth -->|Issuer and subject| Identity
    API --> Service
    Service --> Store
    Service -->|Versioned changes| Sync
    Sync --> Local
    Sync --> Outbox

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class User,StaticHost,Identity,Web,Sync,Local,Outbox,Cache,API,Auth,Service,Store architecture
    style Device fill:#161b22,stroke:#30363d,color:#e6edf3
    style Backend fill:#161b22,stroke:#30363d,color:#e6edf3
```

## Monorepo boundaries

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart LR
    Web[apps/inventory-web]
    API[apps/inventory-api]
    Features[feature libraries]
    UI[libs/ui]
    AppServices[libs/application]
    Sync[libs/sync]
    Contracts[libs/sync-contracts]
    LocalData[libs/data-access]
    Domain[libs/domain]
    BackendData[libs/backend-data-access]
    IdentityPort[Identity verifier port]
    IDB[(IndexedDB)]
    Cloud[(Durable store)]

    Web --> Features
    Web --> UI
    Web --> AppServices
    AppServices --> LocalData
    AppServices --> Sync
    Sync --> Contracts
    Sync --> LocalData
    LocalData --> Domain
    LocalData --> IDB
    Contracts --> Domain
    API --> Contracts
    API --> BackendData
    API --> IdentityPort
    BackendData --> Cloud
    BackendData --> Domain
    Features --> Domain

    classDef project fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Web,API,Features,UI,AppServices,Sync,Contracts,LocalData,Domain,BackendData,IdentityPort,IDB,Cloud project
```

### Responsibilities

| Project                    | Responsibility                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `libs/domain`              | Existing entities, stable IDs, validation, and cooking rules. It remains free of React, browser storage, HTTP, and identity-provider code.                                                           |
| `libs/data-access`         | The only IndexedDB owner. Add sync metadata, tombstones, outbox transactions, merge application, and local snapshot reads.                                                                           |
| `libs/sync-contracts`      | Transport-safe entity envelopes, mutation batches, pull cursors, API errors, schema/version discriminators, and runtime validation shared by browser and API.                                        |
| `libs/sync`                | Browser sync state machine, trigger policy, retry/backoff, push-then-pull orchestration, and status events. It calls public data-access operations and never opens IndexedDB itself.                 |
| `libs/application`         | A small facade used by `inventory-web`: local mutation, snapshot refresh, auth state, sync status, and first-sign-in import coordination. This prevents `App` from accumulating sync infrastructure. |
| `apps/inventory-api`       | Provider-neutral HTTP composition root. Resolve authenticated identities to internal accounts and invoke sync use cases.                                                                             |
| `libs/backend-data-access` | Durable account repository, transactions, monotonic version allocation, idempotency receipts, tombstone retention, and an in-memory adapter for contract tests.                                      |
| Identity adapter           | Implement a narrow `IdentityVerifier` port using standard OIDC issuer/JWKS semantics. Provider-specific SDKs remain at the API composition boundary.                                                 |

The backend deployment provider, OIDC vendor, database product, and infrastructure-as-code
tool remain explicit follow-up decisions. The contracts above must not depend on those choices.

## Shared sync model

Each synchronized record is represented by an envelope rather than adding account fields to
the framework-independent domain entities:

```ts
type SyncEntityType =
  | 'ingredient'
  | 'tool'
  | 'recipe'
  | 'recipeBook'
  | 'leftover'
  | 'location'
  | 'mealPlanEntry'
  | 'mealPlanCandidate';

interface LocalMutation {
  mutationId: string;
  deviceId: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'put' | 'delete';
  payload: unknown | null;
  clientSequence: number;
  schemaVersion: number;
}

interface RemoteRecord {
  entityType: SyncEntityType;
  entityId: string;
  payload: unknown | null;
  deleted: boolean;
  serverVersion: string;
  serverUpdatedAt: string;
  schemaVersion: number;
}
```

Important rules:

- `entityId` is always the existing stable domain ID. Names are never relationship keys.
- `accountId` comes from the authenticated server context, never from client input.
- The server validates the discriminator, payload shape, ID consistency, record size,
  and intrinsic domain rules before persistence.
- A mutation ID is globally unique and makes retries idempotent.
- A per-device client sequence preserves local write order.
- A per-account monotonic `serverVersion` is allocated transactionally. A newly accepted
  mutation becomes the latest value for that record, regardless of client clock.
- Deletes create tombstones so offline devices can observe deletion.
- Transport and persisted schema versions are explicit. Unsupported versions return a
  typed upgrade-required error rather than silently dropping fields.
- Cross-record references may temporarily point at a record arriving later in the same
  batch. Validate the final batch state transactionally.

## Backend logical data model

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
erDiagram
    ACCOUNT {
        uuid id PK
        bigint next_server_version
        timestamp created_at
        timestamp deletion_requested_at
    }
    EXTERNAL_IDENTITY {
        uuid account_id FK
        string issuer
        string subject
        timestamp linked_at
    }
    DEVICE {
        uuid id PK
        uuid account_id FK
        bigint last_pulled_version
        timestamp last_seen_at
        timestamp retired_at
    }
    ACCOUNT_RECORD {
        uuid account_id PK,FK
        string entity_type PK
        string entity_id PK
        json payload
        boolean deleted
        bigint server_version
        timestamp server_updated_at
        int schema_version
    }
    MUTATION_RECEIPT {
        uuid account_id PK,FK
        uuid mutation_id PK
        uuid device_id FK
        bigint server_version
        timestamp accepted_at
    }
    ACCOUNT_IMPORT {
        uuid id PK
        uuid account_id FK
        uuid device_id FK
        string status
        timestamp confirmed_at
        timestamp completed_at
    }

    ACCOUNT ||--o{ EXTERNAL_IDENTITY : authenticates_as
    ACCOUNT ||--o{ DEVICE : synchronizes_from
    ACCOUNT ||--o{ ACCOUNT_RECORD : owns
    ACCOUNT ||--o{ MUTATION_RECEIPT : deduplicates
    ACCOUNT ||--o{ ACCOUNT_IMPORT : receives
    DEVICE ||--o{ MUTATION_RECEIPT : sends
    DEVICE ||--o{ ACCOUNT_IMPORT : starts
```

The diagram is logical rather than vendor-specific. A relational adapter is preferred because
tenant constraints, uniqueness, transactions, version allocation, and cleanup are core
correctness requirements. `json` means a provider's supported structured-document column or
an equivalently validated serialized value.

Recommended constraints and indexes:

- Unique external identity on `(issuer, subject)`.
- Primary account-record key on `(account_id, entity_type, entity_id)`.
- Unique account/version index on `(account_id, server_version)`.
- Pull index on `(account_id, server_version)` including tombstones.
- Unique mutation receipt on `(account_id, mutation_id)`.
- Every repository query requires `account_id`; integration tests prove cross-account IDs
  cannot read, mutate, or delete another account's data.

## Provider-neutral API contract

All endpoints are versioned under `/v1`, use JSON over HTTPS, require an OIDC access token
except health/readiness endpoints, and return a request ID plus typed error code.

| Endpoint                        | Purpose                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `POST /v1/devices/register`     | Register or resume a generated device ID for the authenticated account.                                                        |
| `POST /v1/sync/push`            | Accept a bounded ordered mutation batch, validate it transactionally, assign versions, and return idempotent acknowledgements. |
| `POST /v1/sync/pull`            | Return records and tombstones after an opaque cursor, ordered by server version with bounded pagination.                       |
| `POST /v1/imports`              | Create an import intent and return cloud/local counts needed for the confirmation view.                                        |
| `POST /v1/imports/{id}/confirm` | Apply the confirmed local dataset through the same idempotent mutation path.                                                   |
| `POST /v1/imports/{id}/cancel`  | Cancel a pending import intent for the authenticated account and device.                                                       |
| `GET /v1/sync/status`           | Return account/device cursor and server compatibility information for diagnostics.                                             |
| `GET /v1/account/export`        | Export the authenticated account's latest non-deleted data.                                                                    |
| `DELETE /v1/account`            | Start an auditable account deletion workflow with an explicit confirmation token.                                              |
| `GET /health` and `GET /ready`  | Process and dependency health without exposing user data.                                                                      |

Batch and pagination limits belong in configuration and are advertised by sync status.
Oversized or invalid requests fail explicitly; the client splits batches but does not treat
rejection as success.

## Authentication and authorization

- Use OAuth 2.1/OIDC Authorization Code flow with PKCE for the static PWA.
- Validate signature, issuer, audience, expiry, and required scopes through the
  `IdentityVerifier` port. Cache JWKS only according to HTTP cache metadata.
- Map `(issuer, subject)` to an internal opaque `accountId`; never use email as ownership.
- Derive account scope on the server. Reject account/device mismatches even when record IDs
  are valid.
- Keep access tokens in memory and rely on the identity provider's supported browser session
  renewal. Do not put credentials or refresh tokens in IndexedDB or `localStorage`.
- Permit only configured production and preview origins. Do not use wildcard credentialed
  CORS.
- Apply request-size limits, bounded batches, per-account/device rate limits, structured
  audit events, encryption in transit, encrypted backups, and secret-manager configuration.
- Account export and deletion are first-class requirements, not post-launch maintenance.

## Local mutation and synchronization flow

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    actor User
    participant Feature
    participant App as Application facade
    participant Data as IndexedDB data access
    participant Sync as Sync coordinator
    participant API as Sync API
    participant Store as Account store

    User->>Feature: Edit a record
    Feature->>App: Typed mutation
    App->>Data: Commit record and outbox entry
    Data-->>App: Local commit complete
    App->>Data: Load InventorySnapshot
    Data-->>Feature: Updated offline-first UI
    App-)Sync: Request background sync
    Sync->>Data: Read ordered outbox batch
    Data-->>Sync: Pending mutations
    Sync->>API: Push mutation batch
    API->>Store: Validate, deduplicate, assign versions, commit
    Store-->>API: Acknowledgements
    API-->>Sync: Accepted server versions
    Sync->>Data: Atomically acknowledge outbox
    Sync->>API: Pull after local cursor
    API->>Store: Read versioned records and tombstones
    Store-->>API: Change page and next cursor
    API-->>Sync: Remote changes
    Sync->>Data: Apply page and advance cursor atomically
    Sync-->>App: Sync status changed
    App->>Data: Reload snapshot when remote data changed
```

Trigger sync on sign-in, app startup with a valid session, browser `online`, local mutation
debounce, foreground return, and a bounded periodic interval while the app is active. Do not
depend on service-worker background sync for correctness because browser support and execution
are not guaranteed.

The sync state machine is `signedOut`, `idle`, `pushing`, `pulling`, `offline`, `backoff`,
`blocked`, or `error`. Authentication/compatibility errors block until user action or upgrade;
network and retryable server failures use capped exponential backoff with jitter. The UI must
show pending/error state without blocking local edits.

Only one synchronization run may update a local account at a time. Each run pushes all pending
local changes before pulling. A mutation created during a run remains in the next outbox batch.
Applying a remote page and advancing its cursor is one IndexedDB transaction.

## Last-write-wins behavior

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    participant A as Device A
    participant API
    participant DB as Account store
    participant B as Device B

    A->>A: Edit recipe offline
    B->>B: Edit same recipe offline
    A->>API: Push mutation A
    API->>DB: Commit recipe at version 41
    API-->>A: Acknowledged version 41
    B->>API: Push mutation B later
    API->>DB: Commit recipe at version 42
    API-->>B: Acknowledged version 42
    A->>API: Pull after version 41
    API-->>A: Recipe at version 42
    A->>A: Apply Device B value
```

This is server-order last-write-wins, not client-timestamp last-write-wins. It avoids clock-skew
ambiguity but can overwrite a meaningful offline edit. The API should emit non-sensitive
overwrite metrics and keep enough mutation audit metadata for diagnosis. Field-level merging
and user-visible conflict recovery are intentionally deferred until product evidence warrants
their complexity.

## First-sign-in merge

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    actor User
    participant App
    participant Local as IndexedDB
    participant API
    participant Cloud as Account store

    User->>App: Sign in for the first time
    App->>Local: Count local records by entity type
    App->>API: Create import intent with local summary
    API->>Cloud: Read account summary and prior imports
    Cloud-->>API: Cloud counts and import status
    API-->>App: Merge preview
    App-->>User: Explain local/cloud counts and overwrite rule
    User->>App: Confirm merge
    App->>Local: Snapshot records with stable IDs
    App->>API: Upload idempotent import batches
    API->>Cloud: Apply as versioned mutations
    Cloud-->>API: Import complete
    API-->>App: Final cursor
    App->>Local: Mark import complete, then pull account state
    App-->>User: Account data synchronized
```

Merge requirements:

- Never upload before confirmation.
- Detect an already completed import and make retries/resume idempotent.
- Preserve all stable IDs. Starter records with the same stable ID merge as one record;
  custom UUID collisions use the same explicit last-write rule.
- Show that a confirmed local upload becomes the latest version of matching cloud records.
- Keep local data untouched until the import is durably complete.
- On cancellation or sign-out, preserve the local-only dataset.
- After completion, bind the local sync metadata to the internal account ID and perform a
  full paginated pull.
- Do not silently combine two different signed-in accounts in one local database. On account
  switch, require an explicit choice to retain a separate local partition or clear the prior
  account's local data.

## IndexedDB evolution

Evolve `InventoryDatabase` monotonically rather than replacing the existing stores:

- Add `syncOutbox`, keyed by mutation ID and indexed by client sequence.
- Add `syncMetadata`, keyed by local account partition, with device ID, opaque pull cursor,
  next client sequence, import state, and compatibility version.
- Add tombstone-aware local operations or a dedicated local tombstone store so a delete is
  durable until acknowledged.
- Add account partitioning to synchronized records before allowing account switching. A
  migration maps all current data into a `guest` partition without changing entity IDs.
- Refactor each public write so the domain-record change and outbox mutation occur in one
  transaction. Signed-out guest writes remain local and do not create a cloud-bound outbox
  until the user confirms import.
- Keep `loadInventory` returning the current sorted `InventorySnapshot` so feature libraries
  do not need a sync-aware data model.
- Preserve starter-catalog migration behavior separately from sync schema evolution.

Before implementation, choose whether account partitioning is represented by compound keys in
the existing stores or separate per-account database names. Compound keys are the recommended
default because they support atomic metadata/outbox transactions in one database, but this
choice requires a detailed IndexedDB migration spike and explicit schema-version approval.

## Failure handling and observability

- Local persistence failure rejects the user action and does not enqueue a success-shaped
  mutation.
- Remote failure never rolls back a committed local edit; it remains pending and visible.
- Validation rejection marks the exact outbox item blocked and surfaces a recoverable error.
- Authentication expiry pauses sync and requests sign-in without deleting pending changes.
- Schema incompatibility blocks sync and requests an application update.
- Partial batch transport failure is retried using mutation IDs; acknowledgement processing
  is idempotent.
- Corrupt local or remote payloads are quarantined with a typed diagnostic rather than
  silently omitted from `InventorySnapshot`.
- Log request ID, account pseudonymous ID, device ID, batch counts, latency, versions, retry
  class, and error code. Never log tokens, full payloads, recipe text, or inventory names.
- Track pending-outbox age, sync success/failure, pull lag, rejected mutations, import
  completion, tombstone count, and account deletion completion.

## Delivery stages and todos

### 1. Establish contracts and decision records

Define the shared sync types, entity discriminators, runtime payload validators, error model,
API specification, identity port, storage port, compatibility policy, batch limits, and
architecture decision records. Update `docs/system-architecture.md:1`,
`docs/domain-and-data.md:1`, and `docs/runtime-and-delivery.md:1`.

Exit gate: browser and API contract tests serialize and validate every current
`InventorySnapshot` entity type, including deletes and unsupported schema versions.

### 2. Make local persistence sync-capable

Add guest/account partitions, sync metadata, outbox, tombstones, and monotonic client
sequences to `libs/data-access/src/lib/data-access.ts:27`. Refactor all current public write
operations into atomic record-plus-outbox transactions while retaining the public snapshot
shape from `libs/data-access/src/lib/data-access.ts:1758`.

Exit gate: existing data migrates without ID changes; interrupted writes cannot produce a
record without its outbox entry or an outbox entry without its record.

### 3. Implement the backend application core

Create `apps/inventory-api` and `libs/backend-data-access` with provider-neutral use cases and
ports. Implement register-device, push, pull, import, export, and deletion logic against an
in-memory transactional adapter first.

Exit gate: deterministic integration tests prove idempotency, version ordering, tombstones,
pagination, final-state reference validation, and tenant isolation.

### 4. Implement browser authentication and synchronization

Create `libs/sync`, `libs/application`, and an OIDC client adapter. Wire the sync state machine
into `apps/inventory-web/src/app/app.tsx:113` while keeping feature callbacks and
`InventorySnapshot` rendering stable.

Exit gate: the application remains fully usable offline; reconnect pushes pending mutations,
pulls remote changes, updates status, and never stores credentials in IndexedDB/localStorage.

### 5. Add the first-sign-in merge experience

Add account UI, merge preview, explicit confirmation, resumable import progress, cancellation,
and account-switch handling. Keep application-specific composition styles in the consuming
project and continue using `@wintermuted/ui-theme`.

Exit gate: Playwright covers local guest data, sign-in, preview, cancel, confirm, interrupted
resume, stable-ID preservation, cloud-data overwrite disclosure, and sign-out.

### 6. Select and implement infrastructure adapters

Choose an OIDC provider, durable relational store, TypeScript HTTP runtime/host, secret
manager, migration mechanism, observability stack, and infrastructure deployment model.
Implement only the provider-specific adapters and composition configuration; shared contracts
and use cases remain unchanged.

Exit gate: adapter contract tests pass against the real database, identity validation is
verified with test issuer keys, migrations support rollback/forward recovery, and no wildcard
tenant query is possible.

### 7. Harden and roll out safely

Add CORS allowlists, rate and size limits, encrypted backups, restore drills, retention,
tombstone compaction, inactive-device retirement, account export/deletion operations, alerts,
runbooks, and feature flags.

Roll out in order: internal accounts, opt-in backup on one device, opt-in multi-device sync,
then general availability. Preserve local-only mode throughout the rollout.

Exit gate: recovery, deletion, cross-account isolation, offline convergence, compatibility,
and rollback drills pass before general availability.

## Test strategy

| Layer            | Required coverage                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain           | Existing matching and validation tests remain unchanged; add transport conversion tests only if conversion belongs here.                                                                       |
| Sync contracts   | Every entity payload, discriminator, schema version, error, mutation, acknowledgement, cursor, and tombstone.                                                                                  |
| Data access      | Schema migration from current version, guest partition, atomic record/outbox writes, ordered batches, acknowledgements, cursor transactions, tombstones, import state, and account switching.  |
| Sync coordinator | Trigger coalescing, single-flight behavior, push-before-pull, pagination, online/offline transitions, retry classes, blocked states, and mutation-during-sync races with fake ports.           |
| API application  | Identity mapping, account scoping, input limits, idempotency, monotonic versions, last-write-wins, batch validation, pagination, export, and deletion.                                         |
| Backend adapter  | Real transactional behavior, constraints, indexes, concurrent version allocation, migration, backup/restore, and tenant isolation.                                                             |
| Playwright       | Offline local edits, reconnect, two browser contexts editing the same record, deletion propagation, explicit first-sign-in merge, interrupted import, status UX, sign-out, and account switch. |

Run the smallest affected Nx targets during each stage, then the root lint, typecheck, test,
build, and Playwright suites before enabling the feature.

## Deferred decisions and non-goals

- Specific cloud, database, identity, and HTTP hosting providers.
- Household sharing, roles, invitations, and collaborative editing.
- Field-level conflict merging or user-facing conflict history.
- Server-side recipe matching, search, recommendation, or analytics over user content.
- Real-time sockets; bounded foreground polling and lifecycle triggers are sufficient first.
- Media/blob upload. Existing image URLs remain strings until a separate media threat model
  and storage design exists.
- Synchronizing theme/flavor preferences; they remain device-local unless product requirements
  change.

## Risks and mitigations

| Risk                                                         | Mitigation                                                                                                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Offline write overwrites a newer remote edit                 | Disclose server-order last-write-wins, measure overwrites, retain minimal audit metadata, and defer richer conflicts behind evidence.                              |
| IndexedDB migration loses existing data                      | Monotonic migration, guest partition, fixture databases from every supported version, and no destructive cleanup until sync/import completion.                     |
| Duplicate or reordered retries                               | Unique mutation IDs, device sequences, transactional receipts, and idempotent acknowledgement.                                                                     |
| Cross-account data exposure                                  | Server-derived account scope, composite account keys, repository-level account predicates, isolation tests, and no client-supplied account ID.                     |
| Token theft in a static PWA                                  | Authorization Code + PKCE, in-memory tokens, strict CSP/CORS, short token lifetime, provider session renewal, and no credential persistence in application stores. |
| Tombstones grow indefinitely                                 | Retain until all active device cursors pass them plus a safety window; retire inactive devices only under a documented retention policy.                           |
| Provider neutrality becomes lowest-common-denominator design | Keep neutrality at ports/contracts; choose one production adapter and exploit its transactions/indexes behind the port.                                            |
| Current `App` becomes orchestration-heavy                    | Introduce `libs/application` and expose a narrow snapshot/mutation/auth/sync facade.                                                                               |

## Implementation prerequisites

Before repository implementation starts, record explicit product/engineering decisions for:

1. Production OIDC provider and allowed sign-in methods.
2. Backend TypeScript HTTP runtime and hosting model.
3. Relational database product and migration tooling.
4. Account-switch local retention behavior.
5. IndexedDB compound-key versus per-account-database partitioning after a migration spike.
6. Batch/request limits, inactive-device window, tombstone retention, and data-deletion SLA.
7. Preview-environment identity redirect URLs and API CORS origins.
