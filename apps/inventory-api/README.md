---
title: 'Inventory API'
description: 'Package-local guide for the Inventory development API and backend application core.'
---

# Inventory API

`@inventory/inventory-api` is the backend application package for account-scoped synchronization. It owns the provider-neutral `InventoryApi` use-case boundary, the Node HTTP adapter, server configuration parsing, and server lifecycle helpers ([inventory-api.ts:154](./src/lib/inventory-api.ts#L154), [http-host.ts:260](./src/lib/http-host.ts#L260), [server-config.ts:103](./src/lib/server-config.ts#L103), [server-runtime.ts:11](./src/lib/server-runtime.ts#L11)).

The package currently supports local development only. `src/server.dev.ts` composes `InventoryApi`, `InMemoryBackendStore`, and `DevelopmentIdentityVerifier`; `src/server.ts` validates production configuration but refuses to boot until real OIDC verification and durable storage adapters exist ([server.dev.ts:19](./src/server.dev.ts#L19), [server.ts:3](./src/server.ts#L3), [server.ts:9](./src/server.ts#L9)).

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

The default development server listens on `http://localhost:3333`, allows the local PWA origin `http://localhost:4200`, and limits JSON request bodies to 1 MiB unless environment variables override those defaults ([server-config.ts:32](./src/lib/server-config.ts#L32), [server-config.ts:103](./src/lib/server-config.ts#L103)).

The Swagger UI defaults to `http://localhost:3334` and serves the raw OpenAPI document at `http://localhost:3334/openapi.yaml`. Override its bind address with `INVENTORY_SWAGGER_HOST` and `INVENTORY_SWAGGER_PORT` ([serve-openapi-docs.mjs:14](./scripts/serve-openapi-docs.mjs#L14), [serve-openapi-docs.mjs:104](./scripts/serve-openapi-docs.mjs#L104)).

## Durable database implementation

The backend data-access library now includes the first PostgreSQL durable-store foundation: an initial migration schema, migration runner, and `PostgreSQLBackendStore` implementation behind the same `BackendStore` port used by the local in-memory adapter. Production API composition still remains disabled until the production identity verifier is implemented and the database adapter has integration coverage ([postgres-backend-store.ts:185](../../libs/backend-data-access/src/lib/postgres-backend-store.ts#L185), [postgres-migrations.ts:46](../../libs/backend-data-access/src/lib/postgres-migrations.ts#L46), [server.ts:9](./src/server.ts#L9)).

Run migrations against a configured database with:

```powershell
$env:INVENTORY_API_DATABASE_URL = 'postgres://user:password@localhost:5432/inventory'
npm run db:migrate
```

## Documentation

| Document                               | Purpose                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| [HTTP API](./docs/http-api.md)         | Endpoint behavior, authentication, error handling, and local development flows.            |
| [OpenAPI spec](./docs/openapi.yaml)    | Swagger/OpenAPI 3.1 description of the implemented health/readiness and `/v1` JSON routes. |
| [Bruno collection](./bruno/bruno.json) | Local request collection for exercising the development API.                               |

## Development authentication

The local HTTP adapter requires `Authorization: Bearer dev:<subject>` for `/v1` routes. The development verifier turns that subject into a stable local identity with issuer `inventory-development`; it is not production authentication ([http-host.ts:65](./src/lib/http-host.ts#L65), [http-host.ts:158](./src/lib/http-host.ts#L158)).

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
npx prettier --check apps\inventory-api\README.md apps\inventory-api\docs\http-api.md apps\inventory-api\docs\openapi.yaml
git --no-pager diff --check
```
