---
title: 'Architecture Decision Records'
description: 'Accepted architecture decisions for account-backed persistence and synchronization.'
---

# Architecture decision records

These records capture constraints accepted before the account-persistence runtime is implemented.
They guide the shared contracts and future adapters without claiming that authentication, an API,
or synchronization is already available.

| Decision                                                                                              | Status   |
| ----------------------------------------------------------------------------------------------------- | -------- |
| [0001: Keep IndexedDB as the working data authority](./0001-indexeddb-working-authority.md)           | Accepted |
| [0002: Order conflicts with server versions](./0002-server-ordered-conflicts.md)                      | Accepted |
| [0003: Derive account scope from OIDC identity](./0003-oidc-account-scope.md)                         | Accepted |
| [0004: Keep sync contracts provider-neutral](./0004-provider-neutral-sync-boundaries.md)              | Accepted |
| [0005: Keep the production API server behind adapter ports](./0005-production-api-server-boundary.md) | Accepted |
