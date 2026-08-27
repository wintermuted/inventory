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

The current location association is different: `Ingredient.location` and `CookingTool.location` are strings, while `KitchenLocation` also has an ID ([domain.ts:11](../libs/domain/src/lib/domain.ts#L11), [domain.ts:31](../libs/domain/src/lib/domain.ts#L31), [domain.ts:214](../libs/domain/src/lib/domain.ts#L214)). The diagram therefore does not claim an ID foreign key between inventory records and `KITCHEN_LOCATION`.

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

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Features,App,API,Validation,Ingredients,Tools,Recipes,Books,Leftovers,Locations,Entries,Candidates,Metadata architecture
    style IndexedDB fill:#161b22,stroke:#30363d,color:#e6edf3
```

The database schema defines nine stores. Name-based indexes support ingredient, tool, location, and recipe-book duplicate checks; timestamp/date indexes support recipes, leftovers, and meal-plan entries ([data-access.ts:27](../libs/data-access/src/lib/data-access.ts#L27)). The database is currently named `wintermuted-inventory`, uses schema version 8, and tracks starter-catalog version 34 separately in metadata ([data-access.ts:73](../libs/data-access/src/lib/data-access.ts#L73), [data-access.ts:1751](../libs/data-access/src/lib/data-access.ts#L1751)).

## Core components

| Domain concept  | Key shape or behavior                                                                                                                   | Evidence                                                                                                                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inventory item  | Ingredients track kitchen membership, presence, quantity, tags, and defrost time; tools track ownership and optional capacity.          | [`domain.ts:11`](../libs/domain/src/lib/domain.ts#L11), [`domain.ts:31`](../libs/domain/src/lib/domain.ts#L31)                                                                                                                                 |
| Recipe          | Stores required and optional ingredient IDs, required tool IDs, quantities, instructions, books, tags, timing, and cost.                | [`domain.ts:70`](../libs/domain/src/lib/domain.ts#L70)                                                                                                                                                                                         |
| Recipe book     | Contains chapters that order recipe IDs and optionally map them to page numbers.                                                        | [`domain.ts:99`](../libs/domain/src/lib/domain.ts#L99), [`domain.ts:115`](../libs/domain/src/lib/domain.ts#L115)                                                                                                                               |
| Leftover        | Tracks storage, quantity, dates, optional container tool, and optional defrost time.                                                    | [`domain.ts:143`](../libs/domain/src/lib/domain.ts#L143)                                                                                                                                                                                       |
| Meal plan       | Uses discriminated unions for scheduled recipes, leftovers, or shopping ingredients and for unscheduled candidates.                     | [`domain.ts:170`](../libs/domain/src/lib/domain.ts#L170)                                                                                                                                                                                       |
| Snapshot        | Aggregates all persisted collections into the read model consumed by `App`.                                                             | [`domain.ts:243`](../libs/domain/src/lib/domain.ts#L243), [`app.tsx:113`](../apps/inventory-web/src/app/app.tsx#L113)                                                                                                                          |
| Persistence API | Exposes operation-oriented functions such as `loadInventory`, `addIngredient`, `saveRecipe`, `saveLeftover`, and `saveLocation`.        | [`data-access.ts:1758`](../libs/data-access/src/lib/data-access.ts#L1758), [`data-access.ts:2168`](../libs/data-access/src/lib/data-access.ts#L2168), [`data-access.ts:2523`](../libs/data-access/src/lib/data-access.ts#L2523)                |
| Sync envelope   | Associates a stable entity ID and discriminator with a versioned payload or tombstone without adding account fields to domain entities. | [`sync-contracts.ts:29`](../libs/sync-contracts/src/lib/sync-contracts.ts#L29), [`sync-contracts.ts:51`](../libs/sync-contracts/src/lib/sync-contracts.ts#L51), [`sync-contracts.ts:71`](../libs/sync-contracts/src/lib/sync-contracts.ts#L71) |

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
    Repo->>DB: Put records in transaction
    DB-->>Repo: Transaction complete
    Repo-->>App: Mutation complete
    App->>Repo: loadInventory
    Repo->>DB: getAll from stores
    DB-->>Repo: Records
    Repo-->>App: Sorted InventorySnapshot
    App-->>Page: Render new props
```

Recipe and recipe-book drafts are validated by domain functions imported into data access before records are written ([data-access.ts:1](../libs/data-access/src/lib/data-access.ts#L1), [domain.ts:515](../libs/domain/src/lib/domain.ts#L515), [domain.ts:622](../libs/domain/src/lib/domain.ts#L622)). Other persistence functions add constraints specific to storage operations, including date-only validation, portion allocation, image URL validation, quantity validation, capacity validation, and leftover validation ([data-access.ts:1804](../libs/data-access/src/lib/data-access.ts#L1804), [data-access.ts:2146](../libs/data-access/src/lib/data-access.ts#L2146), [data-access.ts:2223](../libs/data-access/src/lib/data-access.ts#L2223)).

### Sync contract boundary

`libs/sync-contracts` maps every persisted `InventorySnapshot` collection to a transport discriminator. Put mutations carry a structurally validated domain payload; delete mutations and remote tombstones carry `null`. Runtime validation also enforces stable ID consistency, supported schema versions, positive client sequences, positive server-version strings, and request-device ownership ([sync-contracts.ts:29](../libs/sync-contracts/src/lib/sync-contracts.ts#L29), [validation.ts:320](../libs/sync-contracts/src/lib/validation.ts#L320), [validation.ts:375](../libs/sync-contracts/src/lib/validation.ts#L375), [validation.ts:428](../libs/sync-contracts/src/lib/validation.ts#L428)).

The contract layer does not persist, transmit, or merge data. IndexedDB remains unchanged and authoritative for the current application. This separation allows a future browser sync coordinator and API to share a wire format without introducing HTTP or account concepts into `libs/domain`.

## Implementation details

### IDs and duplicate detection

`createId` combines a domain-specific prefix with `crypto.randomUUID`, so references survive display-name changes ([domain.ts:318](../libs/domain/src/lib/domain.ts#L318)). `normalizeName` trims, lowercases, and collapses whitespace; normalized names support duplicate detection rather than relationships ([domain.ts:419](../libs/domain/src/lib/domain.ts#L419), [data-access.ts:31](../libs/data-access/src/lib/data-access.ts#L31)).

### Schema evolution and seed data

`getDatabase` memoizes the `openDB` promise and supplies an `upgrade` callback keyed by the previous schema version ([data-access.ts:1056](../libs/data-access/src/lib/data-access.ts#L1056)). Starter records are maintained separately from schema versioning: after catalog updates, data access writes `starter-catalog-version` to the metadata store ([data-access.ts:1751](../libs/data-access/src/lib/data-access.ts#L1751)).

### Snapshot semantics

`loadInventory` reads all eight domain stores concurrently with `Promise.all`; metadata is not part of the returned snapshot. It sorts named collections alphabetically, meal-plan entries by date then creation time, and candidates by creation time ([data-access.ts:1758](../libs/data-access/src/lib/data-access.ts#L1758), [domain.ts:243](../libs/domain/src/lib/domain.ts#L243)).

### Derived data rather than persisted projections

Recipe readiness, partial match ranking, shopping lists, costs, scaled quantities, tag summaries, and quantity status are computed by domain functions rather than stored as separate records ([domain.ts:282](../libs/domain/src/lib/domain.ts#L282), [domain.ts:338](../libs/domain/src/lib/domain.ts#L338), [domain.ts:423](../libs/domain/src/lib/domain.ts#L423), [domain.ts:436](../libs/domain/src/lib/domain.ts#L436), [domain.ts:482](../libs/domain/src/lib/domain.ts#L482)).

## References

- [`README.md`](../README.md) — stable-ID and local-first product constraints.
- [`apps/inventory-web/src/app/app.tsx`](../apps/inventory-web/src/app/app.tsx) — snapshot ownership and mutation wiring.
- [`libs/domain/src/lib/domain.ts`](../libs/domain/src/lib/domain.ts) — entities, drafts, results, and pure rules.
- [`libs/domain/src/lib/domain.spec.ts`](../libs/domain/src/lib/domain.spec.ts) — domain behavior tests.
- [`libs/data-access/src/lib/data-access.ts`](../libs/data-access/src/lib/data-access.ts) — stores, migrations, starter data, and operations.
- [`libs/data-access/src/lib/data-access.spec.ts`](../libs/data-access/src/lib/data-access.spec.ts) — persistence behavior tests.
- [`libs/feature-recipes/src/lib/feature-recipes.tsx`](../libs/feature-recipes/src/lib/feature-recipes.tsx) — recipe presentation.
- [`libs/feature-recipes/src/lib/meal-plan.tsx`](../libs/feature-recipes/src/lib/meal-plan.tsx) — meal-plan presentation and derived timing.
