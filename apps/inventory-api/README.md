---
title: 'Inventory API'
description: 'Package-local guide for the Inventory development API and backend application core.'
---

# Inventory API

`@inventory/inventory-api` is the backend application package for account-scoped synchronization. It owns the provider-neutral `InventoryApi` use-case boundary, the Node HTTP adapter, server configuration parsing, and server lifecycle helpers ([inventory-api.ts:154](./src/lib/inventory-api.ts#L154), [http-host.ts:260](./src/lib/http-host.ts#L260), [server-config.ts:129](./src/lib/server-config.ts#L129), [server-runtime.ts:11](./src/lib/server-runtime.ts#L11)).

`src/server.dev.ts` composes `InventoryApi`, `InMemoryBackendStore`, and `DevelopmentIdentityVerifier` for local development. `src/server.ts` is the production composition root: it parses production configuration, validates OIDC/JWKS bearer access tokens, composes `PostgreSQLBackendStore`, starts the Node HTTP host, runs dependency-aware readiness, and closes owned resources during shutdown ([server.dev.ts:19](./src/server.dev.ts#L19), [server.ts:3](./src/server.ts#L3), [oidc-identity-verifier.ts:24](./src/lib/oidc-identity-verifier.ts#L24), [production-runtime.ts:38](./src/lib/production-runtime.ts#L38)).

## Start the local API

From the repository root:

```powershell
npx nx serve @inventory/inventory-api
```

To run the web app and API together:

```powershell
npm run dev
```

To run the local Swagger UI for the API:

```powershell
npm run docs:api
```

The default development server listens on `http://localhost:3333`, allows the local PWA origin `http://localhost:4200`, and limits JSON request bodies to 1 MiB unless environment variables override those defaults ([server-config.ts:34](./src/lib/server-config.ts#L34), [server-config.ts:129](./src/lib/server-config.ts#L129)).

The Swagger UI defaults to `http://localhost:3334` and serves the raw OpenAPI document at `http://localhost:3334/openapi.yaml`. Override its bind address with `INVENTORY_SWAGGER_HOST` and `INVENTORY_SWAGGER_PORT` ([serve-openapi-docs.mjs:14](./scripts/serve-openapi-docs.mjs#L14), [serve-openapi-docs.mjs:104](./scripts/serve-openapi-docs.mjs#L104)).

### Try Cloud sync locally

Start the web app and development API together from the repository root:

```powershell
$env:VITE_INVENTORY_API_URL = 'http://localhost:3333'
npm run dev
```

Open `http://localhost:4200` and go to **Cloud sync** in **Settings**. Enter a
development-only access token such as `dev:local-cook`, then select
**Connect and sync**. The development API stores account data in memory, so
restarting it clears the server's data. If `VITE_INVENTORY_API_URL` is unset
when the web app starts, Settings hides Cloud sync.

## Durable database implementation

The backend data-access library includes the first PostgreSQL durable-store foundation: an initial migration schema, migration runner, and `PostgreSQLBackendStore` implementation behind the same `BackendStore` port used by the local in-memory adapter. Production API composition now uses that store when production environment variables are provided ([postgres-backend-store.ts:185](../../libs/backend-data-access/src/lib/postgres-backend-store.ts#L185), [postgres-migrations.ts:46](../../libs/backend-data-access/src/lib/postgres-migrations.ts#L46), [production-runtime.ts:38](./src/lib/production-runtime.ts#L38)).

Run migrations against a configured database with:

```powershell
$env:INVENTORY_API_DATABASE_URL = 'postgres://user:password@localhost:5432/inventory'
npm run db:migrate
```

For local PostgreSQL development:

```powershell
npm run db:up
$env:INVENTORY_TEST_DATABASE_URL = '******localhost:55432/inventory'
npm run db:test
npm run db:down
```

The integration test target creates an isolated PostgreSQL schema, applies migrations, exercises the
real `PostgreSQLBackendStore`, and drops the schema after the run.

## Production runtime

Production mode requires the API to bind outside localhost, restrict CORS to explicit origins, validate OIDC access tokens, and connect to PostgreSQL. Required configuration:

| Variable                          | Purpose                                             |
| --------------------------------- | --------------------------------------------------- |
| `INVENTORY_API_MODE`              | Set to `production` for the production entry point. |
| `INVENTORY_API_HOST`              | Non-localhost bind address.                         |
| `INVENTORY_API_ALLOWED_ORIGINS`   | Comma-separated allowed browser origins.            |
| `INVENTORY_API_IDENTITY_ISSUER`   | Exact accepted token issuer.                        |
| `INVENTORY_API_IDENTITY_AUDIENCE` | Accepted API audience.                              |
| `INVENTORY_API_IDENTITY_JWKS_URL` | JWKS URL used for signature verification.           |
| `INVENTORY_API_DATABASE_URL`      | PostgreSQL connection string.                       |

Optional identity controls:

| Variable                                      | Default | Purpose                                             |
| --------------------------------------------- | ------- | --------------------------------------------------- |
| `INVENTORY_API_IDENTITY_REQUIRED_SCOPES`      | None    | Comma-separated scopes required in `scope`/`scp`.   |
| `INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS` | `60`    | Token clock-skew tolerance, bounded from 0 to 300s. |

Run migrations before starting a production deployment, then start the production entry point with the required settings:

```powershell
npm run db:migrate
npx vite-node apps/inventory-api/src/server.ts
```

Build the production API container from the repository root:

```powershell
docker build -f apps\inventory-api\Dockerfile -t inventory-api:local .
```

Run it with production configuration supplied by the hosting environment:

```powershell
docker run --rm -p 3333:3333 --env-file .env.production inventory-api:local
```

## Documentation

| Document                                                 | Purpose                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [HTTP API](./docs/http-api.md)                           | Endpoint behavior, authentication, error handling, and local development flows.            |
| [OpenAPI spec](./docs/openapi.yaml)                      | Swagger/OpenAPI 3.1 description of the implemented health/readiness and `/v1` JSON routes. |
| [Production deployment](./docs/production-deployment.md) | Provider-neutral production runtime, rollout, and rollback runbook.                        |
| [Bruno collection](./bruno/bruno.json)                   | Local request collection for exercising the development API.                               |

## Authentication

The local HTTP adapter requires `Authorization: Bearer dev:<subject>` for `/v1` routes. The development verifier turns that subject into a stable local identity with issuer `inventory-development`; it is not production authentication ([http-host.ts:65](./src/lib/http-host.ts#L65), [http-host.ts:158](./src/lib/http-host.ts#L158)).

Production `/v1` routes require a bearer OIDC access token. The production verifier validates the configured issuer, audience, JWKS signature, expiry/not-before claims, stable subject, and optional required scopes, then passes only `{ issuer, subject }` to `InventoryApi` ([oidc-identity-verifier.ts:40](./src/lib/oidc-identity-verifier.ts#L40)).

`/health` remains a process liveness check. `/ready` runs the configured production readiness check and returns `503 service_unavailable` when PostgreSQL is unavailable.

## Implemented endpoints

| Endpoint                   | Method   | Auth   | Backing use case                                                                                                      |
| -------------------------- | -------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| `/health`                  | `GET`    | None   | Local liveness response from the HTTP host ([http-host.ts:312](./src/lib/http-host.ts#L312)).                         |
| `/ready`                   | `GET`    | None   | Local readiness response from the HTTP host ([http-host.ts:312](./src/lib/http-host.ts#L312)).                        |
| `/v1/devices/register`     | `POST`   | Bearer | `InventoryApi.registerDevice` ([inventory-api.ts:171](./src/lib/inventory-api.ts#L171)).                              |
| `/v1/sync/push`            | `POST`   | Bearer | `InventoryApi.push` ([inventory-api.ts:206](./src/lib/inventory-api.ts#L206)).                                        |
| `/v1/sync/pull`            | `POST`   | Bearer | `InventoryApi.pull` ([inventory-api.ts:227](./src/lib/inventory-api.ts#L227)).                                        |
| `/v1/sync/status`          | `GET`    | Bearer | `InventoryApi.getStatus` with a `deviceId` query parameter ([inventory-api.ts:279](./src/lib/inventory-api.ts#L279)). |
| `/v1/imports`              | `POST`   | Bearer | `InventoryApi.createImport` ([inventory-api.ts:302](./src/lib/inventory-api.ts#L302)).                                |
| `/v1/imports/{id}/confirm` | `POST`   | Bearer | `InventoryApi.confirmImport` ([inventory-api.ts:334](./src/lib/inventory-api.ts#L334)).                               |
| `/v1/imports/{id}/cancel`  | `POST`   | Bearer | `InventoryApi.cancelImport` ([inventory-api.ts:415](./src/lib/inventory-api.ts#L415)).                                |
| `/v1/account/export`       | `GET`    | Bearer | `InventoryApi.exportAccount` ([inventory-api.ts:442](./src/lib/inventory-api.ts#L442)).                               |
| `/v1/account`              | `DELETE` | Bearer | `InventoryApi.deleteAccount` ([inventory-api.ts:462](./src/lib/inventory-api.ts#L462)).                               |

## Validation

Use the package test target when changing API behavior:

```powershell
npx nx test @inventory/inventory-api
```

Use source/docs formatting checks for documentation-only changes:

```powershell
npm run format:check -- apps\inventory-api\README.md apps\inventory-api\docs\http-api.md apps\inventory-api\docs\openapi.yaml
git --no-pager diff --check
```
