# 0006: Provision the Azure reference stack with Bicep

- Status: Superseded
- Date: 2026-12-28
- Supersedes: None
- Superseded by: [0011](0011-retire-azure-deployment.md)

## Context

Inventory has a provider-neutral production API, PostgreSQL persistence, and a
Vite web application, but it needs a repeatable Azure deployment target. The
reference environment includes resources with different lifecycles: durable
PostgreSQL data, shared Container Apps and observability infrastructure, an API
container image, a database migration job, and a static web artifact.

The repository needs dev and prod environments without introducing a separate
Infrastructure as Code state service or embedding Azure SDKs in application
libraries.

## Decision

Use Bicep as the declarative source of truth for the Azure reference stack:

- Deploy one resource group per environment from a subscription-scope entry
  point.
- Provision Azure Static Web Apps, Azure Container Apps, Azure Database for
  PostgreSQL Flexible Server, Azure Container Registry, Log Analytics, managed
  identity, and role assignments as resource-group modules.
- Parameterize environment-specific regions, SKUs, scale limits, identity
  configuration, and secrets through dev and prod parameter files plus
  deployment-time values.
- Authenticate GitHub Actions to Azure with OpenID Connect instead of stored
  client secrets.
- Keep Microsoft Entra External ID tenant and app-registration setup as an
  explicit prerequisite because those tenant resources are not part of this
  Bicep stack.
- Run database migrations as a manually triggered Container Apps job rather
  than as an API startup or request-time side effect.

## Consequences

- The complete Azure environment can be reviewed with `what-if` and reconciled
  without an external state backend.
- Resource naming and topology remain consistent between dev and prod.
- Application code stays provider-neutral; Azure composition is isolated to
  Bicep, deployment workflows, and operational documentation.
- Secure deployment parameters and GitHub environment configuration remain
  operational prerequisites.
- Infrastructure reconciliation must account for deployed application
  versions so a routine apply does not replace a running image with a bootstrap
  placeholder.
