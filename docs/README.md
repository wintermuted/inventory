---
title: 'Inventory Architecture'
description: 'A guide to the current local-first architecture of the Inventory application.'
---

# Inventory architecture

## Overview

Inventory ships as a local-first cooking inventory and recipe application. Its
default runtime keeps cooking decisions useful without requiring an account,
server, or network connection: React renders the experience,
framework-independent domain functions make decisions, and IndexedDB persists
the user's data in the browser ([README.md:3](../README.md#L3),
[README.md:12](../README.md#L12)).

This documentation describes the code that exists today. Provider-neutral sync
contracts, sync-capable browser persistence, an independently tested backend
application core, a production OIDC/JWKS runtime, PostgreSQL persistence, and an
opt-in browser sync panel now exist. The application remains local-first: builds
without a configured API URL keep using the guest browser partition and show no
sync panel, while configured deployments show the Settings sync panel, which
connects to the backend
([sync-contracts.ts:1](../libs/sync-contracts/src/lib/sync-contracts.ts#L1),
[production-runtime.ts:40](../apps/inventory-api/src/lib/production-runtime.ts#L40),
[postgres-backend-store.ts:201](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L201),
[sync-settings.tsx:25](../apps/inventory-web/src/app/sync-settings.tsx#L25)).

## Documentation map

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart LR
    Start[Start here] --> Agents[Coding agent guide]
    Start --> System[System architecture]
    System --> Domain[Domain and data]
    Domain --> Runtime[Runtime and delivery]
    Runtime --> Deployment[Deployment options]
    Deployment --> AzurePlan[Azure IaC plan]
    Start --> Decisions[Decision records]
    Start --> Accessibility[Accessibility]
    Start --> I18n[Internationalization]

    classDef doc fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Start,Agents,System,Domain,Runtime,Deployment,AzurePlan,Decisions,Accessibility,I18n doc
```

| Page                                                        | Question it answers                                                                | Primary evidence                                                                                                                                                                                                                                            |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Coding agent guide](../AGENTS.md)                          | What commands, conventions, invariants, and boundaries should an agent follow?     | Root scripts in [`package.json`](../package.json), CI checks in [`ci.yml`](../.github/workflows/ci.yml), and the architecture documented in this folder                                                                                                     |
| [System architecture](./system-architecture.md)             | Where are responsibilities placed, and which dependencies are allowed?             | Application composition in [`app.tsx`](../apps/inventory-web/src/app/app.tsx), package boundaries in [`package.json`](../package.json), and the shared shell in [`ui.tsx`](../libs/ui/src/lib/ui.tsx)                                                       |
| [Domain and data](./domain-and-data.md)                     | What does the application store, and where do its business rules run?              | Domain contracts in [`domain.ts`](../libs/domain/src/lib/domain.ts) and IndexedDB access in [`data-access.ts`](../libs/data-access/src/lib/data-access.ts)                                                                                                  |
| [Runtime and delivery](./runtime-and-delivery.md)           | How does the app start, refresh, test, and reach GitHub Pages?                     | Bootstrap in [`main.tsx`](../apps/inventory-web/src/main.tsx), PWA configuration in [`vite.config.ts`](../apps/inventory-web/vite.config.ts), and GitHub Actions in [`ci.yml`](../.github/workflows/ci.yml)                                                 |
| [Deployment options](./deployment-options.md)               | Where can the backend architecture be hosted, and what should it cost?             | Production API configuration in [`server-config.ts`](../apps/inventory-api/src/lib/server-config.ts), the API [`Dockerfile`](../apps/inventory-api/Dockerfile), and the deployment runbook                                                                  |
| [Azure IaC deployment plan](./azure-iac-deployment-plan.md) | How should the Azure reference stack be provisioned with Bicep?                    | The Azure path in [Deployment options](./deployment-options.md), the API [`Dockerfile`](../apps/inventory-api/Dockerfile), and production API configuration in [`server-config.ts`](../apps/inventory-api/src/lib/server-config.ts)                         |
| [Architecture decisions](./adr/README.md)                   | Which persistence, runtime, infrastructure, and delivery constraints are accepted? | Accepted records for offline authority, conflict ordering, identity scoping, provider-neutral boundaries, Azure IaC, and deployment lifecycles                                                                                                              |
| [Internationalization](./internationalization.md)           | How is the app ready to translate, what is checked, and what isn't?                | The shared setup in [`libs/i18n`](../libs/i18n/src/index.ts), the app [`config.ts`](../apps/inventory-web/src/i18n/config.ts), and the page checks in [`pseudo-locale.spec.ts`](../apps/inventory-web-e2e/src/pseudo-locale.spec.ts)                        |
| [Accessibility statement](./accessibility.md)               | What is checked against WCAG 2.2 AA, what doesn't work yet, and how do I run it?   | The shared lint config [`.oxlintrc.a11y.json`](../.oxlintrc.a11y.json), Storybook [`preview.tsx`](../apps/inventory-storybook/.storybook/preview.tsx), and the page scans in [`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts) |

## Architecture at a glance

The workspace is an npm-based Nx TypeScript monorepo. The web application is the
shipped runtime composition root: it imports persistence operations, domain
functions, feature pages, and UI primitives, then wires them to routes
([app.tsx:1](../apps/inventory-web/src/app/app.tsx#L1),
[app.tsx:170](../apps/inventory-web/src/app/app.tsx#L170)). The backend
application core is a separate runtime boundary for account-backed
synchronization, with an in-memory adapter for tests/development and a
PostgreSQL adapter for production deployments.

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    User[Cook using Inventory]

    subgraph Browser[Browser and installed PWA]
        App[React application]
        Domain[Domain decisions]
        Store[(IndexedDB)]
        Preferences[(localStorage theme preferences)]
    end

    User --> App
    App --> Domain
    App --> Store
    App --> Preferences

    classDef architecture fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class User,App,Domain,Store,Preferences architecture
    style Browser fill:#161b22,stroke:#30363d,color:#e6edf3
```

The browser boundary is deliberate. The PWA manifest uses the configured base path for `start_url` and `scope`, while all inventory records remain in IndexedDB ([vite.config.ts:23](../apps/inventory-web/vite.config.ts#L23), [data-access.ts:27](../libs/data-access/src/lib/data-access.ts#L27)). Only theme and theme-flavor preferences use `localStorage` ([app.tsx:81](../apps/inventory-web/src/app/app.tsx#L81), [app.tsx:136](../apps/inventory-web/src/app/app.tsx#L136)).

## Architectural rules

1. **Keep decisions in the domain library.** Recipe readiness, shopping-list derivation, validation, scaling, and name normalization are exported as framework-independent functions ([domain.ts:282](../libs/domain/src/lib/domain.ts#L282), [domain.ts:338](../libs/domain/src/lib/domain.ts#L338), [domain.ts:456](../libs/domain/src/lib/domain.ts#L456)).
2. **Keep browser database access in data access.** The application calls exported persistence functions rather than opening IndexedDB itself ([data-access.ts:25](../libs/data-access/src/lib/data-access.ts#L25), [data-access.ts:1758](../libs/data-access/src/lib/data-access.ts#L1758)).
3. **Use stable IDs for cross-record relationships.** Recipes reference ingredient and tool IDs, meal-plan entries reference item IDs, and recipe books contain recipe IDs ([domain.ts:70](../libs/domain/src/lib/domain.ts#L70), [domain.ts:115](../libs/domain/src/lib/domain.ts#L115), [domain.ts:172](../libs/domain/src/lib/domain.ts#L172)).
4. **Compose features in the app.** Feature libraries receive data and callbacks; `App` translates callbacks into mutations and reloads the snapshot ([app.tsx:146](../apps/inventory-web/src/app/app.tsx#L146), [app.tsx:182](../apps/inventory-web/src/app/app.tsx#L182)).
5. **Consume the shared theme package in the app.** The web application imports `@wintermuted/ui-theme` before its application-specific styles, while `libs/ui` supplies shared navigation and presentation components ([styles.css:1](../apps/inventory-web/src/styles.css#L1), [ui.tsx:18](../libs/ui/src/lib/ui.tsx#L18)).

## How to use these docs

- Read the [Coding agent guide](../AGENTS.md) before making repository changes.
- Follow the nearest scoped guide when working in
  [`libs/domain`](../libs/domain/AGENTS.md),
  [`libs/data-access`](../libs/data-access/AGENTS.md), or
  [`apps/inventory-web-e2e`](../apps/inventory-web-e2e/AGENTS.md).
- Read [System architecture](./system-architecture.md) before changing project boundaries or adding a library dependency.
- Read [Domain and data](./domain-and-data.md) before changing entities, matching, validation, IndexedDB stores, or migrations.
- Read [Runtime and delivery](./runtime-and-delivery.md) before changing routing, PWA behavior, test execution, base paths, or GitHub Pages workflows.
- Read [Architecture decisions](./adr/README.md) before implementing account persistence or synchronization.
- Read the [accessibility statement](./accessibility.md) before adding a page, a component or a theme.
- Read [Internationalization](./internationalization.md) before adding user-facing text, a page, or a date, number or sorted list.
- Use the root [README](../README.md) for installation commands and current product scope.

## References

- [`README.md`](../README.md) — product constraints, workspace map, commands, and deferred scope.
- [`package.json`](../package.json) — workspace packages, scripts, and runtime dependencies.
- [`apps/inventory-web/src/app/app.tsx`](../apps/inventory-web/src/app/app.tsx) — application composition root.
- [`apps/inventory-web/vite.config.ts`](../apps/inventory-web/vite.config.ts) — Vite and PWA configuration.
- [`libs/domain/src/lib/domain.ts`](../libs/domain/src/lib/domain.ts) — domain types and pure rules.
- [`libs/data-access/src/lib/data-access.ts`](../libs/data-access/src/lib/data-access.ts) — IndexedDB schema and persistence API.
- [`libs/sync-contracts/src/lib/sync-contracts.ts`](../libs/sync-contracts/src/lib/sync-contracts.ts) — shared transport contracts.
- [`libs/ui/src/lib/ui.tsx`](../libs/ui/src/lib/ui.tsx) — shared shell and navigation.
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — continuous validation.
