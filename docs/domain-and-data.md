---
title: 'Domain and Data Architecture'
description: 'The domain model, stable relationships, recipe rules, and IndexedDB persistence design.'
---

# Domain and data architecture

## Overview

The domain layer exists to answer cooking questions independently of React and IndexedDB. It defines the records the application understands and pure functions that derive recipe readiness, partial matches, shopping needs, costs, scaling, tags, and validation ([domain.ts:1](../libs/domain/src/lib/domain.ts#L1), [domain.ts:282](../libs/domain/src/lib/domain.ts#L282)).

The data-access layer exists to make those records durable in a browser. It translates domain contracts into IndexedDB object stores, performs schema upgrades and starter-catalog maintenance, validates writes, and returns a complete sorted `InventorySnapshot` to the application ([data-access.ts:27](../libs/data-access/src/lib/data-access.ts#L27), [data-access.ts:1056](../libs/data-access/src/lib/data-access.ts#L1056), [data-access.ts:1758](../libs/data-access/src/lib/data-access.ts#L1758)).

## Architecture

### Domain relationships

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
erDiagram
    INGREDIENT {
        string id PK
        string name
        boolean inKitchen
        boolean present
        string location
    }
    COOKING_TOOL {
        string id PK
        string name
        boolean owned
        string location
    }
    RECIPE {
        string id PK
        string title
        boolean inCollection
        string requiredIngredientIds
        string optionalIngredientIds
        string requiredToolIds
        string bookIds
    }
    RECIPE_BOOK {
        string id PK
        string title
        boolean inCollection
    }
    RECIPE_BOOK_CHAPTER {
        string id PK
        string recipeIds
    }
    LEFTOVER {
        string id PK
        string containerToolId FK
        number quantity
    }
    MEAL_PLAN_ENTRY {
        string id PK
        string itemType
        string itemId
        string date
    }
    MEAL_PLAN_CANDIDATE {
        string id PK
        string itemType
        string itemId
    }
    KITCHEN_LOCATION {
        string id PK
        string name
        string room
    }

    RECIPE }o--o{ INGREDIENT : requires_or_allows
    RECIPE }o--o{ COOKING_TOOL : requires
    RECIPE_BOOK ||--o{ RECIPE_BOOK_CHAPTER : contains
    RECIPE_BOOK_CHAPTER }o--o{ RECIPE : orders
    LEFTOVER }o--o| COOKING_TOOL : stored_in
    MEAL_PLAN_ENTRY }o--o| RECIPE : can_reference
    MEAL_PLAN_ENTRY }o--o| LEFTOVER : can_reference
    MEAL_PLAN_ENTRY }o--o| INGREDIENT : can_reference
    MEAL_PLAN_CANDIDATE }o--o| RECIPE : can_reference
    MEAL_PLAN_CANDIDATE }o--o| LEFTOVER : can_reference
```

Recipe relationships use `IngredientId`, `ToolId`, and `RecipeBookId`; recipe-book chapters use `RecipeId`; leftovers optionally use a container `ToolId`; and meal-plan entries use a discriminated `itemType` plus an `itemId` ([domain.ts:70](../libs/domain/src/lib/domain.ts#L70), [domain.ts:115](../libs/domain/src/lib/domain.ts#L115), [domain.ts:143](../libs/domain/src/lib/domain.ts#L143), [domain.ts:172](../libs/domain/src/lib/domain.ts#L172)).

The current location association is different: `Ingredient.location` and `CookingTool.location` are strings, while `KitchenLocation` also has an ID ([domain.ts:11](../libs/domain/src/lib/domain.ts#L11), [domain.ts:31](../libs/domain/src/lib/domain.ts#L31), [domain.ts:214](../libs/domain/src/lib/domain.ts#L214)). The diagram therefore does not claim an ID foreign key between inventory records and `KITCHEN_LOCATION`. A preset location, room or category is stored as a key, such as `preset:location.fridge` or `preset:room.kitchen`, and the UI shows its catalog text; anything else is stored as the user typed it ([ADR 0010](./adr/0010-store-preset-values-as-keys.md)).

### Persistence boundary

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart LR
    Features[Feature forms and actions]
    App[App callbacks]
    API[Data-access API]
    Validation[Domain validation and normalization]

    subgraph IndexedDB[IndexedDB wintermuted-inventory]
        Ingredients[(ingredients)]
        Tools[(tools)]
        Recipes[(recipes)]
        Books[(recipeBooks)]
        Leftovers[(leftovers)]
        Locations[(locations)]
        Entries[(mealPlanEntries)]
        Candidates[(mealPlanCandidates)]
        Metadata[(metadata)]
        Outbox[(syncOutbox)]
        SyncMetadata[(syncMetadata)]
        Tombstones[(syncTombstones)]
    end

    Features --> App
    App --> API
    API --> Validation
    API --> Ingredients
    API --> Tools
    API --> Recipes
    API --> Books
    API --> Leftovers
    API --> Locations
    API --> Entries
    API --> Candidates
    API --> Metadata
    API --> Outbox
    API --> SyncMetadata
    API --> Tombstones

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Features,App,API,Validation,Ingredients,Tools,Recipes,Books,Leftovers,Locations,Entries,Candidates,Metadata,Outbox,SyncMetadata,Tombstones architecture
    style IndexedDB fill:#161b22,stroke:#30363d,color:#e6edf3
```

The version 12 database schema defines twelve stores. The eight synchronized entity stores retain their stable-ID keys and existing indexes. Version 10 adds nullable purchase quantity and unit fields to manually added shopping-list ingredients; older entries migrate with both fields unset. Version 11 adds per-recipe collection membership so a user can add one discovered recipe without collecting every recipe in its source cookbook. Existing recipes migrate as collected when they are standalone or belong to a collected cookbook. Version 12 rewrites stored preset categories, rooms and location names as keys: a category or room that is exactly a preset's English name, and a location name or the Containers tool category whose normalized name matches, become that preset's key, while any other text stays as typed. The step keeps each record's `updatedAt` and queues no sync change, and remote records pass through the same mapping when a page is applied. `syncOutbox` orders pending mutations by monotonic client sequence, `syncMetadata` tracks device, cursor, import, sequence, and compatibility state, and `syncTombstones` retains deletes until acknowledgement. Starter-catalog version 37 remains separate in the original metadata store and backfills missing preview images on starter ingredients and discoverable recipes without replacing user-selected images ([data-access.ts:56](../libs/data-access/src/lib/data-access.ts#L56), [data-access.ts:130](../libs/data-access/src/lib/data-access.ts#L130), [data-access.ts:1232](../libs/data-access/src/lib/data-access.ts#L1232)).

The existing `wintermuted-inventory` database is the guest partition, so upgrading a version 8 browser does not rewrite keys or entity IDs. Each account uses a separate database named from its internal account ID. This per-account database design prevents account datasets from being combined while allowing entity changes, outbox entries, tombstones, and sequence updates to commit in one IndexedDB transaction ([data-access.ts:1290](../libs/data-access/src/lib/data-access.ts#L1290), [data-access.ts:1352](../libs/data-access/src/lib/data-access.ts#L1352), [data-access.spec.ts:87](../libs/data-access/src/lib/data-access.spec.ts#L87)).

## Core components

| Domain concept  | Key shape or behavior                                                                                                                                                                   | Evidence                                                                                                                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inventory item  | Ingredients track kitchen membership, presence, quantity, tags, and defrost time; tools track ownership and optional capacity.                                                          | [`domain.ts:11`](../libs/domain/src/lib/domain.ts#L11), [`domain.ts:31`](../libs/domain/src/lib/domain.ts#L31)                                                                                                                                 |
| Recipe          | Stores individual collection membership, required and optional ingredient IDs, required tool IDs, quantities, instructions, books, tags, timing, and cost.                              | [`domain.ts:70`](../libs/domain/src/lib/domain.ts#L70)                                                                                                                                                                                         |
| Recipe book     | Contains chapters that order recipe IDs and optionally map them to page numbers.                                                                                                        | [`domain.ts:99`](../libs/domain/src/lib/domain.ts#L99), [`domain.ts:115`](../libs/domain/src/lib/domain.ts#L115)                                                                                                                               |
| Leftover        | Tracks storage, quantity, dates, optional container tool, and optional defrost time.                                                                                                    | [`domain.ts:143`](../libs/domain/src/lib/domain.ts#L143)                                                                                                                                                                                       |
| Meal plan       | Uses discriminated unions for scheduled recipes, leftovers, or shopping ingredients and for unscheduled candidates; manual shopping ingredients can store a purchase quantity and unit. | [`domain.ts:170`](../libs/domain/src/lib/domain.ts#L170)                                                                                                                                                                                       |
| Snapshot        | Aggregates all persisted collections into the read model consumed by `App`.                                                                                                             | [`domain.ts:243`](../libs/domain/src/lib/domain.ts#L243), [`app.tsx:113`](../apps/inventory-web/src/app/app.tsx#L113)                                                                                                                          |
| Persistence API | Exposes operation-oriented functions such as `loadInventory`, `addIngredient`, `saveRecipe`, `saveLeftover`, and `saveLocation`.                                                        | [`data-access.ts:1758`](../libs/data-access/src/lib/data-access.ts#L1758), [`data-access.ts:2174`](../libs/data-access/src/lib/data-access.ts#L2174), [`data-access.ts:2529`](../libs/data-access/src/lib/data-access.ts#L2529)                |
| Sync envelope   | Associates a stable entity ID and discriminator with a versioned payload or tombstone without adding account fields to domain entities.                                                 | [`sync-contracts.ts:29`](../libs/sync-contracts/src/lib/sync-contracts.ts#L29), [`sync-contracts.ts:51`](../libs/sync-contracts/src/lib/sync-contracts.ts#L51), [`sync-contracts.ts:71`](../libs/sync-contracts/src/lib/sync-contracts.ts#L71) |

## Data flow

### Recipe readiness

Strict matching is implemented in `evaluateRecipe`. It builds sets of present ingredient IDs and owned tool IDs, subtracts those from the required ID lists, and marks the recipe cookable only when both missing lists are empty. Optional ingredient IDs are not consulted by this function ([domain.ts:456](../libs/domain/src/lib/domain.ts#L456)).

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TD
    Recipe[Recipe]
    Ingredients[Ingredient records]
    Tools[Tool records]
    Present[Set of present ingredient IDs]
    Owned[Set of owned tool IDs]
    MissingI[Missing required ingredients]
    MissingT[Missing required tools]
    Ready{Both missing lists empty}
    Cookable[Cookable]
    Blocked[Not cookable]

    Recipe --> MissingI
    Recipe --> MissingT
    Ingredients --> Present --> MissingI
    Tools --> Owned --> MissingT
    MissingI --> Ready
    MissingT --> Ready
    Ready -->|Yes| Cookable
    Ready -->|No| Blocked

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Recipe,Ingredients,Tools,Present,Owned,MissingI,MissingT,Ready,Cookable,Blocked architecture
```

Equivalent pseudocode:

```python
present = {item.id for item in ingredients if item.present}
owned = {tool.id for tool in tools if tool.owned}

missing_ingredients = required_ingredient_ids - present
missing_tools = required_tool_ids - owned
cookable = not missing_ingredients and not missing_tools
```

The discovery experience receives recipes, ingredients, tools, and leftovers from the app, while the shell independently counts ready recipes with the same domain function ([app.tsx:156](../apps/inventory-web/src/app/app.tsx#L156), [app.tsx:171](../apps/inventory-web/src/app/app.tsx#L171), [feature-recipes.tsx:328](../libs/feature-recipes/src/lib/feature-recipes.tsx#L328)).

### Mutation and reload

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    actor Cook
    participant Page as Feature page
    participant App
    participant Repo as Data access
    participant Rules as Domain
    participant DB as IndexedDB

    Cook->>Page: Save a draft
    Page->>App: onSave draft
    App->>Repo: save operation
    Repo->>Rules: Validate and normalize
    Rules-->>Repo: Validation result
    Repo->>DB: Put records and account outbox mutations
    DB-->>Repo: Transaction complete
    Repo-->>App: Mutation complete
    App->>Repo: loadInventory
    Repo->>DB: getAll from stores
    DB-->>Repo: Records
    Repo-->>App: Sorted InventorySnapshot
    App-->>Page: Render new props
```

Recipe and recipe-book drafts are validated by domain functions imported into data access before records are written ([data-access.ts:1](../libs/data-access/src/lib/data-access.ts#L1), [domain.ts:515](../libs/domain/src/lib/domain.ts#L515), [domain.ts:622](../libs/domain/src/lib/domain.ts#L622)). Other persistence functions add constraints specific to storage operations, including date-only validation, portion allocation, image URL validation, quantity validation, capacity validation, and leftover validation ([data-access.ts:1804](../libs/data-access/src/lib/data-access.ts#L1804), [data-access.ts:2152](../libs/data-access/src/lib/data-access.ts#L2152), [data-access.ts:2229](../libs/data-access/src/lib/data-access.ts#L2229)). An update to a record that no longer exists, such as a recipe or leftover another tab deleted, fails with a not-found error rather than creating a new record. An ingredient or tool saved at a location that doesn't exist yet creates that location in the same transaction, so a save that fails its checks leaves no location behind.

### Sync-capable local persistence

`libs/sync-contracts` maps every persisted `InventorySnapshot` collection to a transport discriminator. Data access uses those contracts to enqueue account-bound puts and deletes with a device ID, mutation ID, schema version, and monotonic client sequence. Guest writes remain local-only. Ordered outbox reads, acknowledgement cleanup, durable delete tombstones, atomic remote-page application, and cursor advancement are exposed without changing the `InventorySnapshot` read model ([sync-contracts.ts:29](../libs/sync-contracts/src/lib/sync-contracts.ts#L29), [data-access.ts:1352](../libs/data-access/src/lib/data-access.ts#L1352), [data-access.ts:1506](../libs/data-access/src/lib/data-access.ts#L1506), [data-access.ts:1528](../libs/data-access/src/lib/data-access.ts#L1528)).

Confirmed guest imports copy records with unchanged IDs into an account partition and enqueue them atomically, and guest records remain untouched. `planGuestImport` copies only the guest records the account doesn't have: a guest record is already there when the account has its ID, or, for ingredients, tools, locations and recipe books, its normalized name or title, and copied references to a record matched by name point at the account's record. A guest record with the name of an account record that another guest record has the ID of, such as one renamed in the account after an earlier import, is a conflict rather than a match, so two different guest records never become one: the preview lists the conflicts and starts no import, and confirming refuses them. Account records are never overwritten, so retries are idempotent and a later import copies only the guest records added since. The one change is to a recipe the account has that a copied recipe book lists in its book IDs or a chapter: the import adds that book to the recipe's book IDs, so the book shows the recipe and its chapters list only recipes in it, and the preview counts those recipes separately from the ones it leaves unchanged. The preview syncs the account first, shows how many guest records the import copies and how many it leaves unchanged, and starts no import when there is nothing to copy. `syncMetadata` stores the ID of the last import the API accepted, so retrying that import resumes with ordinary pushes while an import with another ID is still confirmed. Remote records are structurally validated before a page is applied. IndexedDB remains the working authority, and no transport or automatic synchronization loop exists yet ([domain.ts:1334](../libs/domain/src/lib/domain.ts#L1334), [data-access.ts:1877](../libs/data-access/src/lib/data-access.ts#L1877), [sync-runtime.ts:239](../apps/inventory-web/src/app/sync-runtime.ts#L239), [data-access.ts:1503](../libs/data-access/src/lib/data-access.ts#L1503), [data-access.ts:1594](../libs/data-access/src/lib/data-access.ts#L1594)).

### Backend application state

`libs/backend-data-access` defines account-scoped devices, mutation receipts, imports, current records, tombstones, and monotonic server versions behind a transaction interface. Its in-memory adapter clones account state before each serialized operation and commits only after the operation succeeds, so failed batch validation rolls back records, receipts, client-sequence advancement, and allocated versions ([backend-data-access.ts:41](../libs/backend-data-access/src/lib/backend-data-access.ts#L41), [backend-data-access.ts:205](../libs/backend-data-access/src/lib/backend-data-access.ts#L205)). The library also has the first PostgreSQL durable-store foundation: an initial migration schema, migration runner, and `PostgreSQLBackendStore` that preserves the same port shape while loading account state inside a locked SQL transaction ([postgres-backend-store.ts:185](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L185), [postgres-migrations.ts:46](../libs/backend-data-access/src/lib/postgres-migrations.ts#L46)).

`apps/inventory-api` applies pushes atomically, deduplicates mutation IDs by a canonical content fingerprint, orders conflicts by server version, validates the final relationship graph, and exposes pull pages containing live records and tombstones. Push response cursors are account high-water marks; only cursors returned from pull or device status represent that device's persisted pull progress. Account ownership is derived from a verified issuer/subject identity rather than from client-provided account IDs. This is an application boundary, not a deployed service: durable storage, credential verification, HTTP routing, and browser coordination remain future adapters ([inventory-api.ts:207](../apps/inventory-api/src/lib/inventory-api.ts#L207), [backend-data-access.ts:287](../libs/backend-data-access/src/lib/backend-data-access.ts#L287)).

## Implementation details

### IDs and duplicate detection

`createId` combines a domain-specific prefix with `crypto.randomUUID`, so references survive display-name changes ([domain.ts:318](../libs/domain/src/lib/domain.ts#L318)). `normalizeName` trims, lowercases, and collapses whitespace; normalized names support duplicate detection rather than relationships ([domain.ts:419](../libs/domain/src/lib/domain.ts#L419), [data-access.ts:31](../libs/data-access/src/lib/data-access.ts#L31)).

### Schema evolution and seed data

`getDatabase` memoizes the active partition's `openDB` promise and supplies an `upgrade` callback keyed by the previous schema version. The version 9 step only adds sync stores, preserving all earlier upgrade paths and existing records. The version 12 step rewrites preset values as keys in place, without changing any other field. Starter records remain guest-only and are maintained separately from schema versioning through `starter-catalog-version` ([data-access.ts:1114](../libs/data-access/src/lib/data-access.ts#L1114), [data-access.ts:1232](../libs/data-access/src/lib/data-access.ts#L1232), [data-access.ts:1636](../libs/data-access/src/lib/data-access.ts#L1636)). A separate `leftover-repair-version` key runs the leftover field repair once on guest databases already at the current starter catalog version, without the catalog reseed restoring starter records the user deleted.

### Snapshot semantics

`loadInventory` reads all eight domain stores concurrently with `Promise.all`; metadata is not part of the returned snapshot. It sorts named collections by code point, which doesn't depend on a language, meal-plan entries by date then creation time, and candidates by creation time ([data-access.ts:1758](../libs/data-access/src/lib/data-access.ts#L1758), [domain.ts:243](../libs/domain/src/lib/domain.ts#L243)). The app re-sorts names and titles with the active language's collator before rendering ([sort-snapshot.ts](../apps/inventory-web/src/app/sort-snapshot.ts)).

### Backup files

Settings' **Back up and restore** section saves the guest partition to a JSON file and replaces it with one, so a reader can keep a copy or move to another browser or web address. The file uses the backup format every wintermuted app shares, `{app, schemaVersion, exportedAt, data}`: `app` is `inventory`, `schemaVersion` is the backup format's version, `exportedAt` is an ISO 8601 timestamp, and `data` holds each of the eight synchronized stores' records as stored, plus the `metadata` store's settings as `{key, value}` pairs ([data-access.ts:5186](../libs/data-access/src/lib/data-access.ts#L5186), [data-access.ts:5613](../libs/data-access/src/lib/data-access.ts#L5613)). `syncOutbox`, `syncTombstones` and `syncMetadata`, the sync device ID and access token in local storage, and the theme aren't in it.

Schema version 1 holds records as database version 12 stores them. A database upgrade that changes what records hold must raise it and convert older backups when they're restored; a backup with a newer schema version than the app knows is refused. Reading a file checks, before anything changes, that it's JSON from `inventory` with a known schema version, that every record passes the sync contracts' payload validation ([validation.ts:401](../libs/sync-contracts/src/lib/validation.ts#L401)) and has real `YYYY-MM-DD` dates where the pages that show it format one (a leftover's cooked and eat-by dates and a meal plan entry's date), that no two records in a store share an ID or a unique normalized name or title, that every ID a record refers to belongs to a record in the backup, as the Inventory API requires of an account's records, and that the starter catalog version is at least 1 and both version settings are whole numbers small enough to read exactly, and returns presets an older version saved as English names as keys ([data-access.ts:5535](../libs/data-access/src/lib/data-access.ts#L5535), [data-access.ts:5665](../libs/data-access/src/lib/data-access.ts#L5665)). The app keeps references whole, because deleting a recipe, cookbook or leftover removes the references to it and ingredients and tools can't be deleted, so a backup with a missing record has been edited or damaged. Each refusal has a reason, `malformed`, `otherApp`, `newerSchema` or `invalidRecords`, that the UI shows as catalog text.

Restoring clears the nine stores and writes the backup's records and settings in one transaction, so a failure leaves the inventory as it was, then brings the starter catalog up to date from the backup's `starter-catalog-version`, as opening the database does: a backup at the current catalog version keeps starter records the reader deleted deleted, and an older backup gets the update an older browser's database gets, which adds missing starter records ([data-access.ts:5691](../libs/data-access/src/lib/data-access.ts#L5691)). Restoring never merges, because a backup's records can share IDs or names with different records in the inventory it replaces. Backing up and restoring both switch to the guest partition first. While an account's partition is active, the section says that its inventory isn't in backups and that syncing keeps its changes ([backup-settings.tsx](../apps/inventory-web/src/app/backup-settings.tsx)). Account databases (`wintermuted-inventory-account-<id>`) aren't backed up: their records are kept by the Inventory API, and the only data in them the API lacks is changes waiting in the outbox, so a reader moving with an account syncs first.

### Derived data rather than persisted projections

Recipe readiness, partial match ranking, shopping lists, costs, scaled quantities, tag summaries, and quantity status are computed by domain functions rather than stored as separate records. Ingredient stock is derived from a tracked remaining quantity when available (`remainingQuantity > 0`); ingredients without tracked quantities fall back to the manual `present` flag ([domain.ts:282](../libs/domain/src/lib/domain.ts#L282), [domain.ts:338](../libs/domain/src/lib/domain.ts#L338), [domain.ts:425](../libs/domain/src/lib/domain.ts#L425), [domain.ts:436](../libs/domain/src/lib/domain.ts#L436), [domain.ts:482](../libs/domain/src/lib/domain.ts#L482)).

## References

- [`README.md`](../README.md) — stable-ID and local-first product constraints.
- [`apps/inventory-web/src/app/app.tsx`](../apps/inventory-web/src/app/app.tsx) — snapshot ownership and mutation wiring.
- [`libs/domain/src/lib/domain.ts`](../libs/domain/src/lib/domain.ts) — entities, drafts, results, and pure rules.
- [`libs/domain/src/lib/domain.spec.ts`](../libs/domain/src/lib/domain.spec.ts) — domain behavior tests.
- [`libs/data-access/src/lib/data-access.ts`](../libs/data-access/src/lib/data-access.ts) — stores, migrations, starter data, and operations.
- [`libs/data-access/src/lib/data-access.spec.ts`](../libs/data-access/src/lib/data-access.spec.ts) — persistence behavior tests.
- [`libs/backend-data-access/src/lib/backend-data-access.ts`](../libs/backend-data-access/src/lib/backend-data-access.ts) — backend transaction ports and in-memory adapter.
- [`apps/inventory-api/src/lib/inventory-api.ts`](../apps/inventory-api/src/lib/inventory-api.ts) — provider-neutral backend use cases.
- [`libs/feature-recipes/src/lib/feature-recipes.tsx`](../libs/feature-recipes/src/lib/feature-recipes.tsx) — recipe presentation.
- [`libs/feature-recipes/src/lib/meal-plan.tsx`](../libs/feature-recipes/src/lib/meal-plan.tsx) — meal-plan presentation and derived timing.
