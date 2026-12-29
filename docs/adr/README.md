---
title: 'Architecture Decision Records'
description: 'Architecture decisions for Inventory persistence, runtime, and delivery.'
---

# Architecture decision records

These records capture significant architecture decisions for Inventory
persistence, runtime, cloud infrastructure, and delivery. They follow the
[wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md).
To add a decision, copy the
[ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md)
to `docs/adr/NNNN-kebab-case-title.md` with the next unused number and add it
to this index.

| ADR                                                                   | Title                                                       | Status     |
| --------------------------------------------------------------------- | ----------------------------------------------------------- | ---------- |
| [0001](./0001-indexeddb-working-authority.md)                         | Keep IndexedDB as the working data authority                | Accepted   |
| [0002](./0002-server-ordered-conflicts.md)                            | Order conflicts with server versions                        | Accepted   |
| [0003](./0003-oidc-account-scope.md)                                  | Derive account scope from OIDC identity                     | Accepted   |
| [0004](./0004-provider-neutral-sync-boundaries.md)                    | Keep sync contracts provider-neutral                        | Accepted   |
| [0005](./0005-production-api-server-boundary.md)                      | Keep the production API server behind adapter ports         | Accepted   |
| [0006](./0006-provision-azure-reference-stack-with-bicep.md)          | Provision the Azure reference stack with Bicep              | Superseded |
| [0007](./0007-separate-infrastructure-and-application-deployments.md) | Separate infrastructure and application deployments         | Superseded |
| [0008](./0008-record-architecture-decisions.md)                       | Record architecture decisions                               | Accepted   |
| [0009](./0009-share-one-i18next-setup.md)                             | Share one i18next setup across the web app and UI libraries | Proposed   |
| [0010](./0010-store-preset-values-as-keys.md)                         | Store preset values as keys, not English text               | Proposed   |
| [0011](./0011-retire-azure-deployment.md)                             | Retire the Azure deployment                                 | Accepted   |
| [0012](./0012-host-the-web-app-on-a-cloudflare-worker.md)             | Host the web app on a Cloudflare Worker                     | Accepted   |
