---
title: 'Deployment Options'
description: 'Deployment architecture choices and cost estimates for the Inventory web app, API, PostgreSQL store, and OIDC runtime.'
---

# Deployment options

## Overview

Inventory now has a split deployment shape: the browser application can remain a
static Vite/React site, while account-backed synchronization requires a
production Node API, PostgreSQL, and an OIDC/JWKS identity provider. The
production API entry point fails fast unless production mode, non-localhost
binding, explicit CORS origins, identity settings, and a PostgreSQL URL are
configured ([server-config.ts:132](../apps/inventory-api/src/lib/server-config.ts#L132)).
The production composition root validates OIDC identities, creates the
PostgreSQL-backed store, and wires `/ready` to the database readiness check
([production-runtime.ts:40](../apps/inventory-api/src/lib/production-runtime.ts#L40),
[postgres-backend-store.ts:217](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L217)).

That means the right host is not a pure static host or a pure serverless
function host. The deployment target needs to host static assets, run a
long-lived container or Node service, provide managed PostgreSQL, expose
HTTPS/custom domains, and store OIDC + database secrets outside the repository.

## Architecture fit

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    User[Cook browser]

    subgraph StaticHost[Static web host]
        Web[Vite React PWA]
    end

    subgraph ApiHost[Container or Node web service]
        Api[Inventory API]
        Ready[GET /ready]
    end

    subgraph DataPlane[Managed dependencies]
        Identity[OIDC issuer and JWKS]
        Postgres[(PostgreSQL)]
    end

    User --> Web
    Web -->|Bearer token and sync requests| Api
    Api -->|Validate issuer, audience, signature, scopes| Identity
    Api -->|Transactions and readiness SELECT 1| Postgres
    Ready --> Postgres

    classDef component fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class User,Web,Api,Ready,Identity,Postgres component
    style StaticHost fill:#161b22,stroke:#30363d,color:#e6edf3
    style ApiHost fill:#161b22,stroke:#30363d,color:#e6edf3
    style DataPlane fill:#161b22,stroke:#30363d,color:#e6edf3
```

The API already has a production container path: the checked-in Dockerfile runs
the API typecheck during build and starts `vite-node apps/inventory-api/src/server.ts`
in the runtime image ([Dockerfile:10](../apps/inventory-api/Dockerfile#L10),
[Dockerfile:24](../apps/inventory-api/Dockerfile#L24)). Runtime releases still
need an explicit migration step before traffic shifts to the new version
([production-deployment.md:47](../apps/inventory-api/docs/production-deployment.md#L47)).

## Cost-estimation assumptions

These estimates are directional planning numbers, not billing quotes. Pricing
changes by region, plan, traffic, storage, support tier, tax, credits, and
provider discounts. Re-check each provider calculator before purchasing.

The estimates assume:

- one production frontend;
- one production API instance or scale-to-zero container;
- one small PostgreSQL database with 1-10 GB of provisioned storage;
- low hobby/solo traffic;
- one custom domain for the frontend and one API hostname;
- no paid observability, enterprise support, WAF, private endpoints, HA replicas,
  or high-egress workload;
- authentication through an external OIDC provider with a free or low-cost tier.

## Option comparison

| Option                    | Suggested stack                                                                                                        | Estimated monthly floor      | Estimated practical small-prod range | Best fit                                            | Key cost drivers                                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Azure reference           | Azure Static Web Apps + Azure Container Apps + Azure Database for PostgreSQL Flexible Server + Entra ID or External ID | ~$15-$30                     | ~$30-$80+                            | Durable production baseline with Microsoft identity | PostgreSQL compute/storage, always-on API minimum replicas, Front Door/WAF/private networking if added |
| Render simple production  | Render Static Site + Render Docker Web Service + Render Postgres + Auth0/Clerk/Entra External ID                       | ~$13-$20                     | ~$20-$60+                            | Fastest cohesive production-ish deployment          | Web service instance size, Postgres plan/storage, bandwidth                                            |
| Railway fast iteration    | Railway service + Railway PostgreSQL + Railway or Vercel/Netlify frontend                                              | ~$5-$15                      | ~$15-$50+                            | Quick demo, staging, and low-friction experiments   | Memory/CPU seconds, volume size, egress, whether serverless sleep is effective                         |
| Fly.io container control  | Fly Machines + Fly Managed Postgres or external managed Postgres + static frontend host                                | ~$40-$50                     | ~$45-$90+                            | Container/global placement control                  | Managed Postgres baseline, machine RAM/CPU, volumes, support                                           |
| Raspberry Pi self-hosting | Raspberry Pi 5-class hardware + Docker Compose + local PostgreSQL + reverse proxy/tunnel + external OIDC               | ~$1-$5 after hardware        | ~$150-$350 setup, then ~$2-$15/month | Home lab, learning, personal/private deployment     | Hardware, SSD/endurance, power, backups, domain/tunnel, residential network reliability                |
| Split Jamstack            | Vercel or Netlify frontend + Render/Railway/Fly/Azure API + managed Postgres                                           | frontend $0-$20 plus backend | backend dependent                    | Best frontend preview workflow                      | Cross-provider backend, Postgres, API uptime, egress                                                   |

## Recommended paths

### Path A: Azure production reference

Use Azure when the goal is a long-lived production architecture with a clear
upgrade path for managed identity, Key Vault, Application Insights, private
networking, and controlled rollouts.

| Layer    | Service                                       | Why it fits                                                                                                                                                                                                                  |
| -------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | Azure Static Web Apps                         | The web app builds to static Vite assets and only needs the API base URL at build or runtime ([sync-settings.tsx:25](../apps/inventory-web/src/app/sync-settings.tsx#L25)).                                                  |
| API      | Azure Container Apps                          | The API already has a container entry point and can use `/ready` as the release/readiness gate ([Dockerfile:23](../apps/inventory-api/Dockerfile#L23), [http-host.ts:320](../apps/inventory-api/src/lib/http-host.ts#L320)). |
| Database | Azure Database for PostgreSQL Flexible Server | The backend store accepts a PostgreSQL connection string and owns a pool for runtime operations ([postgres-backend-store.ts:201](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L201)).                       |
| Identity | Entra ID or Entra External ID                 | The verifier expects standard OIDC issuer, audience, JWKS URL, and optional scopes ([server-config.ts:172](../apps/inventory-api/src/lib/server-config.ts#L172)).                                                            |

The checked-in [Azure IaC deployment plan](./azure-iac-deployment-plan.md) and
[infra runbook](../infra/README.md) define the first Bicep implementation for
this path, including dev/prod parameters and a GitHub Actions deployment flow.

Approximate low-traffic cost:

- Static Web Apps Free can host early non-critical deployments; Standard is
  roughly a single-digit monthly cost when production features are needed.
- Container Apps consumption can be close to zero during idle periods if scaled
  to zero; keeping at least one warm replica raises the monthly floor.
- PostgreSQL Flexible Server is the durable cost floor. A small burstable server
  plus storage is typically the largest required always-on component.

Expected result: **about $15-$30/month for a minimal always-on database and
scale-to-zero API**, or **$30-$80+/month** once you keep capacity warm, add
more storage, improve monitoring, or use production networking controls.

### Path B: Render simple production

Use Render when the goal is to get a production-like deployment online quickly
with one dashboard for static hosting, Docker web services, Postgres, managed
TLS, and environment variables.

| Layer    | Service                            | Why it fits                                                                                                             |
| -------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Frontend | Render Static Site                 | Static sites do not need server-side compute and can serve the Vite output.                                             |
| API      | Render Web Service                 | The checked-in Dockerfile can be deployed as a web service ([Dockerfile:1](../apps/inventory-api/Dockerfile#L1)).       |
| Database | Render Postgres                    | Render exposes internal and external PostgreSQL URLs; the API only needs `INVENTORY_API_DATABASE_URL`.                  |
| Identity | Auth0, Clerk, or Entra External ID | Auth0 and Clerk both support JWKS-based token verification; Entra remains an option if Microsoft identity is preferred. |

Approximate low-traffic cost:

- Static site: commonly free at low traffic.
- Small paid web service: roughly **$7/month** class.
- Small Postgres: roughly **$6/month** class plus storage/overages.

Expected result: **about $13-$20/month** for a small always-on Render deployment,
or **$20-$60+/month** when increasing API/database size, storage, or bandwidth.

### Path C: Railway staging and demos

Railway is attractive for fast setup because a project can contain the API
service and PostgreSQL service together. It is a strong staging/demo target, but
serverless sleep needs validation for this API because the PostgreSQL pool keeps
database connections open ([postgres-backend-store.ts:201](../libs/backend-data-access/src/lib/postgres-backend-store.ts#L201)).

Expected result: **about $5-$15/month** for a very small low-traffic deployment
that stays within included credits or light usage, and **$15-$50+/month** once
the API and database are awake consistently.

### Path D: Fly.io for container and region control

Fly.io is a good API container host, especially if regional placement matters.
The database choice is the main trade-off. Fly Managed Postgres has a higher
baseline than Render/Railway starter databases, while unmanaged Fly Postgres
adds operational responsibility.

Expected result: **about $40-$50/month minimum** when using Fly Managed
Postgres, plus the API machine and storage. Use this path when global placement
or container control matters more than the lowest possible monthly bill.

### Path E: Raspberry Pi self-hosting

Use Raspberry Pi-class hardware when the goal is a home-lab deployment,
private/family use, or learning the operational shape before paying for managed
cloud. The application is technically compatible with a small ARM64 Linux host:
the API is a Node container based on `node:26-alpine`, the local database harness
already uses `postgres:16-alpine`, and the production runtime only needs
environment variables, a reachable PostgreSQL URL, and OIDC/JWKS settings
([Dockerfile:1](../apps/inventory-api/Dockerfile#L1),
[docker-compose.postgres.yml:1](../docker-compose.postgres.yml#L1),
[server-config.ts:132](../apps/inventory-api/src/lib/server-config.ts#L132)).

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    Internet[Internet or home LAN]

    subgraph HomeNetwork[Home network]
        Router[Router, port forward, or tunnel]
        Proxy[Reverse proxy with TLS]
        Pi[Raspberry Pi 5 class host]
        Api[Inventory API container]
        Db[(PostgreSQL on NVMe SSD)]
        Backup[(External backup target)]
    end

    subgraph ExternalServices[External services]
        Dns[DNS or dynamic DNS]
        Oidc[OIDC provider and JWKS]
    end

    Internet --> Router
    Router --> Proxy
    Proxy --> Api
    Api --> Db
    Api --> Oidc
    Db --> Backup
    Dns --> Router

    classDef component fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Internet,Router,Proxy,Pi,Api,Db,Backup,Dns,Oidc component
    style HomeNetwork fill:#161b22,stroke:#30363d,color:#e6edf3
    style ExternalServices fill:#161b22,stroke:#30363d,color:#e6edf3
```

| Layer       | Recommendation                                                          | Reason                                                                                                                                                                                                                                                                         |
| ----------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hardware    | Raspberry Pi 5 with 8 GB or 16 GB RAM                                   | The API and PostgreSQL are light for personal traffic, but extra memory leaves room for Docker, reverse proxy, backups, and OS cache.                                                                                                                                          |
| Storage     | NVMe SSD through an M.2 HAT, not microSD for PostgreSQL                 | PostgreSQL durability depends on reliable writes; use microSD only for boot or throwaway testing.                                                                                                                                                                              |
| Runtime     | Docker Compose with API, PostgreSQL, and a reverse proxy                | The repo already has container-oriented API and PostgreSQL pieces, but the checked-in Compose file is a local development harness with development credentials and should not be reused as production-is ([docker-compose.postgres.yml:4](../docker-compose.postgres.yml#L4)). |
| TLS/network | Cloudflare Tunnel, Tailscale Funnel, Caddy, or Nginx with a real domain | Browser sync uses HTTPS APIs in production-like deployments, and CORS must match the public frontend origin ([server-config.ts:144](../apps/inventory-api/src/lib/server-config.ts#L144)).                                                                                     |
| Identity    | External OIDC provider, not self-signed local tokens                    | Production mode requires issuer, audience, JWKS URL, and optional scopes; development `dev:<subject>` tokens are not production authentication ([server-config.ts:172](../apps/inventory-api/src/lib/server-config.ts#L172)).                                                  |
| Backups     | Automated PostgreSQL dumps or base backups copied off-device            | The local volume in the development Compose file demonstrates persistence, but a single attached SSD is not a backup ([docker-compose.postgres.yml:15](../docker-compose.postgres.yml#L15)).                                                                                   |

Approximate hardware setup cost:

| Item                                     | Estimated cost                                           |
| ---------------------------------------- | -------------------------------------------------------- |
| Raspberry Pi 5 board, 8 GB or 16 GB      | ~$80-$205 depending on RAM, supply, and reseller pricing |
| Official-quality 27 W USB-C power supply | ~$12-$20                                                 |
| Active cooling case or case + fan        | ~$10-$40                                                 |
| NVMe HAT or HAT+                         | ~$12-$35                                                 |
| 256 GB-1 TB NVMe SSD                     | ~$25-$90                                                 |
| Optional UPS or battery-backed power     | ~$50-$150                                                |
| Optional external backup drive           | ~$40-$100                                                |

Expected result: **about $150-$350 one-time** for a reliable Pi 5 + NVMe setup,
then **about $1-$5/month in electricity** for a low-power always-on host at many
residential electricity rates. A domain, dynamic DNS, tunnel provider, offsite
backup storage, replacement SSDs, or UPS battery replacement can move the
practical operating cost closer to **$2-$15/month**.

The trade-off is responsibility. A managed platform charges more because it owns
power, hardware replacement, disk health, network edge, backups, managed
PostgreSQL, and incident response. On Raspberry Pi hardware, those become
operator tasks:

- monitor disk SMART/NVMe health and free space;
- patch the OS, Docker, Node base image, PostgreSQL image, and reverse proxy;
- test database restore, not just backup creation;
- handle residential IP changes, ISP port blocking, and router replacement;
- decide whether the service is LAN-only, VPN-only, tunnel-exposed, or directly
  public;
- keep secrets in environment files or a local secret manager that is not
  committed to the repo;
- rebuild for `linux/arm64` or build directly on the Pi, noting that direct
  `npm ci` and Nx typecheck during Docker builds can be slower than CI-built
  images.

Use this path for **personal/family sync, home-lab learning, or a private LAN/VPN
deployment**. Do not choose it as the first public production target unless you
are comfortable being the database administrator, network operator, and hardware
support path.

### Path F: Vercel or Netlify frontend with a separate API host

Vercel and Netlify are excellent for static Vite frontend previews and custom
domains. Use them when frontend workflow matters more than a single-provider
stack, then place the API and database on Azure, Render, Railway, or Fly.

Expected result: **$0/month for hobby static hosting** or **about $20/month for
team/pro frontend hosting**, plus the separate backend and database costs.

## Release flow

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    actor Maintainer
    participant CI as CI pipeline
    participant Web as Static host
    participant Api as API host
    participant DB as PostgreSQL
    participant IdP as OIDC provider

    Maintainer->>CI: Merge release branch
    CI->>CI: npm run build, typecheck, test
    CI->>Web: Publish Vite assets with API URL
    CI->>Api: Build and publish API container
    CI->>DB: npm run db:migrate
    CI->>Api: Start new revision
    Api->>DB: /ready dependency query
    DB-->>Api: ready
    Api->>IdP: Fetch JWKS during token verification
    CI->>Api: Shift traffic after /ready returns 200
```

The migration step is intentionally outside request handling: `npm run db:migrate`
applies database changes, and the production API starts only after the host has
the required configuration ([package.json:13](../package.json#L13),
[production-deployment.md:47](../apps/inventory-api/docs/production-deployment.md#L47)).
The `/v1` routes then accept bearer-token-authenticated sync requests through
the HTTP adapter ([http-host.ts:344](../apps/inventory-api/src/lib/http-host.ts#L344)).

## Decision guidance

| If you value...                                        | Choose                              | Reason                                                                                                 |
| ------------------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Production controls and Microsoft identity             | Azure                               | Best match for Entra, managed PostgreSQL, container readiness, and later enterprise controls.          |
| Quickest production-like launch                        | Render                              | One provider covers static site, Docker API, Postgres, domains, TLS, and environment variables.        |
| Lowest-friction experiments                            | Railway                             | Fast service + database setup; best treated as staging until cost/sleep behavior is verified.          |
| Regional container control                             | Fly.io                              | Strong container placement story; database cost/ops are the trade-off.                                 |
| Home-lab ownership and minimal recurring platform fees | Raspberry Pi self-hosting           | Low monthly cost after hardware purchase, but you own uptime, backups, patching, and network exposure. |
| Best frontend preview UX                               | Vercel or Netlify plus separate API | Great static hosting, but backend and database still need another platform.                            |

## Implementation checklist

1. Pick the first deployment target. Prefer **Azure** for the reference
   production architecture or **Render** for a faster first live deployment.
2. Provision PostgreSQL and record only the provider secret name, not the raw
   connection string, in documentation.
3. Configure an OIDC provider and set:
   - `INVENTORY_API_IDENTITY_ISSUER`
   - `INVENTORY_API_IDENTITY_AUDIENCE`
   - `INVENTORY_API_IDENTITY_JWKS_URL`
   - `INVENTORY_API_IDENTITY_REQUIRED_SCOPES`, if authorization scopes are
     required
4. Configure the API host:
   - `INVENTORY_API_MODE=production`
   - `INVENTORY_API_HOST=0.0.0.0`
   - `INVENTORY_API_PORT` to the platform-required port
   - `INVENTORY_API_ALLOWED_ORIGINS` to the frontend origin
   - `INVENTORY_API_DATABASE_URL` from the managed PostgreSQL secret
5. Run `npm run db:migrate` before shifting traffic.
6. Verify `GET /health`, `GET /ready`, and at least one authenticated `/v1`
   route before enabling the frontend sync panel.
7. Build the frontend with `VITE_INVENTORY_API_URL`. Builds without it show no
   sync panel. While validating another environment, the panel's API base URL
   field can point a sync from a configured build at it until the reader leaves
   Settings ([sync-settings.tsx:284](../apps/inventory-web/src/app/sync-settings.tsx#L284)).

## Pricing references to verify before purchase

- [Azure Static Web Apps pricing](https://azure.microsoft.com/en-us/pricing/details/app-service/static/)
- [Azure Container Apps pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/)
- [Azure Database for PostgreSQL Flexible Server pricing](https://azure.microsoft.com/en-us/pricing/details/postgresql/flexible-server/)
- [Render pricing](https://render.com/pricing)
- [Railway pricing](https://railway.com/pricing)
- [Fly.io pricing](https://fly.io/docs/about/pricing/)
- [Fly.io Managed Postgres pricing](https://fly.io/docs/mpg/#pricing)
- [Raspberry Pi 5 product information](https://www.raspberrypi.com/products/raspberry-pi-5/)
- [Raspberry Pi 27 W USB-C power supply](https://www.raspberrypi.com/products/27w-power-supply/)
- [Vercel pricing](https://vercel.com/pricing)
- [Netlify pricing](https://www.netlify.com/pricing/)
