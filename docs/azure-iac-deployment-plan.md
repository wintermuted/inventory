---
title: 'Azure Infrastructure as Code Deployment Plan'
description: 'Plan for provisioning the Inventory full stack on Azure with Bicep.'
---

# Azure infrastructure as code deployment plan

## Problem

Inventory currently runs the web app on GitHub Pages and has a
provider-neutral API/PostgreSQL runtime with no automated Azure deployment
target. The [deployment options](./deployment-options.md) page already
recommends an Azure production reference path with Azure Static Web Apps, Azure
Container Apps, Azure Database for PostgreSQL Flexible Server, and Microsoft
Entra identity. The repository now needs Infrastructure as Code (IaC) to stand
up and repeatably redeploy that Azure stack.

## Decisions

- **IaC tool:** Bicep. It is Azure-native, avoids an external state backend, and
  integrates directly with `az deployment` and GitHub Actions OIDC.
- **Scope:** Full stack. Provision both the frontend with Azure Static Web Apps
  and the backend with Azure Container Apps, Azure Database for PostgreSQL
  Flexible Server, and identity configuration.
- **Identity provider:** Microsoft Entra External ID. The API production runtime
  validates standard OIDC issuer, audience, JWKS URL, and optional scopes through
  the existing production configuration contract in
  [`server-config.ts`](../apps/inventory-api/src/lib/server-config.ts).
- **Environments:** Dev and prod from the start. Use parameterized Bicep with
  one resource group per environment and environment-specific parameter files.

## Repository structure

```text
infra/
  main.bicep                 # subscription-scope entry: creates RG and invokes resources.bicep
  resources.bicep            # resource-group scope module: SWA, Container Apps,
                              # PostgreSQL, Log Analytics, and Container Registry
  modules/
    static-web-app.bicep
    container-apps-environment.bicep
    container-app-api.bicep
    container-app-migration-job.bicep
    postgres-flexible-server.bicep
    log-analytics.bicep
  parameters/
    dev.bicepparam
    prod.bicepparam
  README.md                  # deploy commands, prerequisites, and parameter reference
```

## Resources per environment

| Resource                                | Purpose                                                                                                                                                                                                                                                  |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource group                          | `rg-inventory-<env>` container for all environment resources.                                                                                                                                                                                            |
| Log Analytics workspace                 | Diagnostics sink for Container Apps and platform logs.                                                                                                                                                                                                   |
| Azure Container Registry                | Stores the API image built from [`apps/inventory-api/Dockerfile`](../apps/inventory-api/Dockerfile).                                                                                                                                                     |
| Container Apps environment              | Hosts the API container app.                                                                                                                                                                                                                             |
| Container App API                       | Runs `inventory-api`; dev can scale to zero, while prod should keep at least one warm replica. Environment variables and secrets map to the `INVENTORY_API_*` settings required by [`server-config.ts`](../apps/inventory-api/src/lib/server-config.ts). |
| Container Apps migration job            | Runs `npm run db:migrate` inside Azure with the same database secret and image as the API.                                                                                                                                                               |
| PostgreSQL Flexible Server and database | Durable backend store for account-backed sync. Start with burstable SKUs and tune after observed usage.                                                                                                                                                  |
| Azure Static Web App                    | Hosts the Vite build of `inventory-web` and exposes `VITE_INVENTORY_API_URL` pointing at the Container App endpoint.                                                                                                                                     |
| Entra External ID app registrations     | Manual or scripted prerequisite for issuer, audience, JWKS URL, scopes, and user flow configuration.                                                                                                                                                     |

## Secrets and configuration

- Split Bicep inputs into non-secret parameters for naming, location, SKU, and
  scale settings, and `@secure()` parameters for database credentials and
  sensitive identity values.
- Prefer Container Apps secrets or Key Vault references for
  `INVENTORY_API_DATABASE_URL`; Key Vault is recommended for prod and can be
  added after the first Bicep version if needed.
- Authenticate GitHub Actions to Azure through OIDC with federated credentials,
  not long-lived service principal secrets.
- Configure the API container with the required production variables:
  - `INVENTORY_API_MODE=production`
  - `INVENTORY_API_HOST=0.0.0.0`
  - `INVENTORY_API_PORT=3333`
  - `INVENTORY_API_ALLOWED_ORIGINS`
  - `INVENTORY_API_DATABASE_URL`
  - `INVENTORY_API_IDENTITY_ISSUER`
  - `INVENTORY_API_IDENTITY_AUDIENCE`
  - `INVENTORY_API_IDENTITY_JWKS_URL`
  - `INVENTORY_API_IDENTITY_REQUIRED_SCOPES`
  - `INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS`

## Implementation checklist

1. Scaffold the `infra/` Bicep modules for Log Analytics, Azure Container
   Registry, the Container Apps environment, the API Container App, PostgreSQL
   Flexible Server, Azure Static Web Apps, and the database migration job.
2. Add `infra/parameters/dev.bicepparam` and
   `infra/parameters/prod.bicepparam` with environment-specific naming, region,
   scale, and SKU choices.
3. Wire Container App environment variables and secrets to the API production
   configuration contract.
4. Author `infra/README.md` with prerequisites, resource provider registration,
   manual Entra External ID setup, and `az deployment sub create` commands for
   dev and prod.
5. Add `infra/deploy-azure.workflow.yml` as the GitHub Actions workflow template
   to log in with Azure OIDC, build and push the API image, run Bicep what-if and
   deploy, run `npm run db:migrate`, deploy the Static Web App, and verify
   `/ready`. Copy it to `.github/workflows/deploy-azure.yml` with a credential
   that has `workflow` scope when the workflow is ready to activate.
6. Update the deployment docs to reference the new `infra/` runbook and workflow
   template once the IaC files exist.
7. Validate with `az bicep build` or Bicep lint for all templates and a `what-if`
   dry run against a scratch subscription or resource group before merging.

## Open considerations

- Entra External ID tenant creation, app registration, and user flow setup are
  not fully declarative in Bicep today. Treat them as documented manual or
  script-assisted prerequisites rather than blocking the first IaC version.
- Key Vault is optional for the first dev environment but recommended before
  production rollout.
- This plan does not change domain, data-access, or feature code. It is limited
  to deployment infrastructure, workflow automation, and documentation.
