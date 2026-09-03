---
title: 'Architecture Decision Records'
description: 'Accepted architecture decisions for Inventory persistence, runtime, and delivery.'
---

# Architecture decision records

These records capture accepted constraints for Inventory persistence, runtime,
cloud infrastructure, and delivery.

| Decision                                                                                                                   | Status   |
| -------------------------------------------------------------------------------------------------------------------------- | -------- |
| [0001: Keep IndexedDB as the working data authority](./0001-indexeddb-working-authority.md)                                | Accepted |
| [0002: Order conflicts with server versions](./0002-server-ordered-conflicts.md)                                           | Accepted |
| [0003: Derive account scope from OIDC identity](./0003-oidc-account-scope.md)                                              | Accepted |
| [0004: Keep sync contracts provider-neutral](./0004-provider-neutral-sync-boundaries.md)                                   | Accepted |
| [0005: Keep the production API server behind adapter ports](./0005-production-api-server-boundary.md)                      | Accepted |
| [0006: Provision the Azure reference stack with Bicep](./0006-provision-azure-reference-stack-with-bicep.md)               | Accepted |
| [0007: Separate infrastructure and application deployments](./0007-separate-infrastructure-and-application-deployments.md) | Accepted |
