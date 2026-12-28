---
title: 'Inventory HTTP API'
description: 'Endpoint reference and local development guide for the Inventory backend HTTP adapter.'
---

# Inventory HTTP API

## Overview

The Inventory API exists to keep account synchronization rules behind a provider-neutral use-case boundary while still giving local development a runnable HTTP surface. `InventoryApi` implements device registration, ordered mutation push, cursor-based pull, import preview/confirmation/cancellation, export, and deletion; `createInventoryHttpServer` maps JSON HTTP requests to those use cases ([inventory-api.ts:154](../src/lib/inventory-api.ts#L154), [http-host.ts:180](../src/lib/http-host.ts#L180), [http-host.ts:260](../src/lib/http-host.ts#L260)).

`src/server.dev.ts` composes the in-memory backend store and development identity verifier for local development. `src/server.ts` composes the production runtime with an OIDC/JWKS identity verifier and `PostgreSQLBackendStore` after production configuration has been validated. Production readiness is dependency-aware and checks the database pool before returning success ([server.dev.ts:19](../src/server.dev.ts#L19), [server.ts:3](../src/server.ts#L3), [oidc-identity-verifier.ts:24](../src/lib/oidc-identity-verifier.ts#L24), [production-runtime.ts:38](../src/lib/production-runtime.ts#L38)).

## Architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    Client[Local PWA or API client]
    Host[Node HTTP adapter]
    Verifier[IdentityVerifier]
    Core[InventoryApi]
    Store[BackendStore]
    Contracts[Sync contract validators]

    Client --> Host
    Host --> Verifier
    Host --> Core
    Core --> Contracts
    Core --> Store

    classDef api fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Client,Host,Verifier,Core,Store,Contracts api
```

The HTTP adapter is deliberately thin: it parses request bodies, checks bearer credentials, dispatches by method/path, sets security headers, handles CORS preflight, and translates `BackendApplicationError` into `SyncApiError` JSON ([http-host.ts:78](../src/lib/http-host.ts#L78), [http-host.ts:96](../src/lib/http-host.ts#L96), [http-host.ts:128](../src/lib/http-host.ts#L128), [http-host.ts:299](../src/lib/http-host.ts#L299), [http-host.ts:323](../src/lib/http-host.ts#L323)).

## Core components

| Component                     | Responsibility                                                                                  | Source                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `InventoryApi`                | Account-scoped synchronization use cases and account lifecycle operations.                      | [inventory-api.ts:154](../src/lib/inventory-api.ts#L154)                                                  |
| `createInventoryHttpServer`   | Node HTTP route adapter, CORS, request IDs, JSON responses, and error translation.              | [http-host.ts:260](../src/lib/http-host.ts#L260)                                                          |
| `DevelopmentIdentityVerifier` | Local-only bearer-token verifier for `dev:<subject>` subjects.                                  | [http-host.ts:65](../src/lib/http-host.ts#L65)                                                            |
| `OidcIdentityVerifier`        | Production bearer access-token verifier for configured OIDC issuer, audience, JWKS, and scopes. | [oidc-identity-verifier.ts:24](../src/lib/oidc-identity-verifier.ts#L24)                                  |
| `parseInventoryServerConfig`  | Environment parsing, development defaults, and production fail-fast validation.                 | [server-config.ts:129](../src/lib/server-config.ts#L129)                                                  |
| `startInventoryHttpServer`    | Binds the Node server and returns a stoppable runtime handle.                                   | [server-runtime.ts:11](../src/lib/server-runtime.ts#L11)                                                  |
| `InMemoryBackendStore`        | Serialized, rollback-safe development storage behind the backend transaction port.              | [backend-data-access.ts:202](../../../libs/backend-data-access/src/lib/backend-data-access.ts#L202)       |
| `PostgreSQLBackendStore`      | Durable production storage behind the same backend transaction port.                            | [postgres-backend-store.ts:190](../../../libs/backend-data-access/src/lib/postgres-backend-store.ts#L190) |
| Sync contracts                | JSON-safe request/response types and runtime validators shared with browser sync work.          | [sync-contracts.ts:84](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L84)                        |

## Endpoint reference

All `/v1` routes require `Authorization: Bearer dev:<subject>` in local development. `/health` and `/ready` are unauthenticated and return `{ "status": "ok" }` when the process is live and accepting requests ([http-host.ts:312](../src/lib/http-host.ts#L312), [http-host.ts:323](../src/lib/http-host.ts#L323)).

Production `/v1` routes validate OIDC/JWKS access tokens configured by environment variables, including issuer, audience, signature, token time claims, stable subject, and optional required scopes. The OpenAPI `bearerAuth` scheme uses JWT bearer terminology for production while retaining the local `dev:<subject>` convention for the development server.

In production, `/ready` runs the configured readiness check and returns `503 service_unavailable` when PostgreSQL is unavailable. `/health` intentionally remains process-only so load balancers and release systems can distinguish a live process from one that is ready to accept traffic.

| Endpoint                   | Method   | Request                    | Response                    | Behavior                                                                                                                                                                                                                   |
| -------------------------- | -------- | -------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/health`                  | `GET`    | None                       | `{ "status": "ok" }`        | Liveness check handled before authentication.                                                                                                                                                                              |
| `/ready`                   | `GET`    | None                       | `{ "status": "ok" }`        | Readiness check handled before authentication.                                                                                                                                                                             |
| `/v1/devices/register`     | `POST`   | `RegisterDeviceRequest`    | `RegisterDeviceResponse`    | Creates or resumes an account device and returns the initial cursor/schema version ([inventory-api.ts:171](../src/lib/inventory-api.ts#L171)).                                                                             |
| `/v1/sync/push`            | `POST`   | `PushRequest`              | `PushResponse`              | Validates mutation order, enforces batch size, assigns server versions, and returns acknowledgements ([inventory-api.ts:206](../src/lib/inventory-api.ts#L206), [inventory-api.ts:486](../src/lib/inventory-api.ts#L486)). |
| `/v1/sync/pull`            | `POST`   | `PullRequest`              | `PullResponse`              | Decodes the cursor, enforces page size, returns records after that cursor, and advances device pull progress ([inventory-api.ts:227](../src/lib/inventory-api.ts#L227)).                                                   |
| `/v1/sync/status`          | `GET`    | `deviceId` query parameter | `SyncStatusResponse`        | Returns account/device cursor status and supported schema-version bounds ([inventory-api.ts:279](../src/lib/inventory-api.ts#L279)).                                                                                       |
| `/v1/imports`              | `POST`   | `CreateImportRequest`      | `ImportPreview`             | Creates a pending import and returns local/cloud entity counts ([inventory-api.ts:302](../src/lib/inventory-api.ts#L302)).                                                                                                 |
| `/v1/imports/{id}/confirm` | `POST`   | `ConfirmImportRequest`     | `ConfirmImportResponse`     | Applies the confirmed import through the same idempotent push path ([inventory-api.ts:334](../src/lib/inventory-api.ts#L334)).                                                                                             |
| `/v1/imports/{id}/cancel`  | `POST`   | `{ "deviceId": "..." }`    | `{ "status": "cancelled" }` | Cancels a pending import for the authenticated account and device ([http-host.ts:219](../src/lib/http-host.ts#L219), [inventory-api.ts:415](../src/lib/inventory-api.ts#L415)).                                            |
| `/v1/account/export`       | `GET`    | None                       | `AccountExportResponse`     | Returns latest non-deleted records sorted by server version ([inventory-api.ts:442](../src/lib/inventory-api.ts#L442)).                                                                                                    |
| `/v1/account`              | `DELETE` | `DeleteAccountRequest`     | `DeleteAccountResponse`     | Marks the account for deletion after the explicit confirmation token is supplied ([inventory-api.ts:462](../src/lib/inventory-api.ts#L462)).                                                                               |

## Data flow

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","actorBkg":"#2d333b","actorBorderColor":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
    autonumber
    participant Client as API client
    participant Host as createInventoryHttpServer
    participant Auth as DevelopmentIdentityVerifier
    participant Core as InventoryApi
    participant Store as BackendStore

    Client->>Host: POST /v1/sync/push
    Host->>Auth: verify bearer credential
    Auth-->>Host: verified issuer and subject
    Host->>Core: push(identity, body)
    Core->>Store: resolveAccount(identity)
    Core->>Store: transact(accountId, applyPush)
    Store-->>Core: committed acknowledgements and cursor
    Core-->>Host: PushResponse
    Host-->>Client: 200 JSON + x-request-id
```

For push and confirmed import requests, `InventoryApi.applyPush` requires the device to be registered, enforces the next client sequence, deduplicates repeated mutation IDs by fingerprint, allocates monotonic server versions, validates final account references, and advances the device's accepted client sequence only after successful validation ([inventory-api.ts:486](../src/lib/inventory-api.ts#L486), [inventory-api.ts:496](../src/lib/inventory-api.ts#L496), [inventory-api.ts:514](../src/lib/inventory-api.ts#L514), [inventory-api.ts:520](../src/lib/inventory-api.ts#L520), [inventory-api.ts:541](../src/lib/inventory-api.ts#L541)).

## Request and response contracts

The OpenAPI file in [openapi.yaml](./openapi.yaml) mirrors the shared sync contracts. The canonical TypeScript shapes live in `libs/sync-contracts`: device registration uses `RegisterDeviceRequest`/`RegisterDeviceResponse`, push uses `PushRequest`/`PushResponse`, pull uses `PullRequest`/`PullResponse`, imports use `CreateImportRequest`, `ImportPreview`, `ConfirmImportRequest`, and `ConfirmImportResponse`, and account deletion uses `DeleteAccountRequest`/`DeleteAccountResponse` ([sync-contracts.ts:84](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L84), [sync-contracts.ts:96](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L96), [sync-contracts.ts:113](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L113), [sync-contracts.ts:144](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L144), [sync-contracts.ts:156](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L156), [sync-contracts.ts:175](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L175)).

```ts
// Simplified push request shape.
{
  deviceId: string;
  mutations: Array<{
    mutationId: string;
    deviceId: string;
    entityType:
      | 'ingredient'
      | 'tool'
      | 'recipe'
      | 'recipeBook'
      | 'leftover'
      | 'location'
      | 'mealPlanEntry'
      | 'mealPlanCandidate';
    entityId: string;
    clientSequence: number;
    schemaVersion: number;
    operation: 'put' | 'delete';
    payload: object | null;
  }>;
}
```

## Errors, routing, and limits

The HTTP host returns `SyncApiError` for application errors. Authentication failures map to `401`, forbidden access maps to `403`, validation and unsupported schema inputs map to `400`, oversized bodies and over-large batches map to `413`, rate limiting maps to `429`, service unavailability maps to `503`, and unexpected failures map to `500` ([http-host.ts:96](../src/lib/http-host.ts#L96), [sync-contracts.ts:184](../../../libs/sync-contracts/src/lib/sync-contracts.ts#L184)). A valid access token without a required scope gets `403 forbidden`, and when the identity provider's signing keys can't be loaded the request gets `503 service_unavailable` rather than being treated as a bad token.

The host checks the bearer token before it looks at the route, so a request without a valid token gets `401` whatever its path; only `/health` and `/ready` skip the check. With a valid token, unknown paths return `404`, and known paths with unsupported methods return `405` with an `Allow` header. Both use the `validation_failed` code, because the request is malformed and repeating it won't succeed; the status and `Allow` header say what is wrong. Those route checks are implemented centrally so new endpoints need to be added to both the route map and the dispatcher ([http-host.ts:53](../src/lib/http-host.ts#L53), [http-host.ts:170](../src/lib/http-host.ts#L170), [http-host.ts:249](../src/lib/http-host.ts#L249)).

## Local development tools

Use the Bruno collection in [../bruno/bruno.json](../bruno/bruno.json) to exercise the local API. The collection includes a local environment with `baseUrl`, `token`, `deviceId`, and sample IDs; run `npx nx serve @inventory/inventory-api` before sending authenticated requests ([package.json:22](../package.json#L22), [server.dev.ts:31](../src/server.dev.ts#L31)).

Use `npm run docs:api` or the VS Code `Start API Swagger docs` task to serve the Swagger UI at `http://localhost:3334`. The docs server reads [openapi.yaml](./openapi.yaml), serves the raw document from `/openapi.yaml`, and uses local `swagger-ui-dist` assets rather than a CDN ([serve-openapi-docs.mjs:10](../scripts/serve-openapi-docs.mjs#L10), [serve-openapi-docs.mjs:75](../scripts/serve-openapi-docs.mjs#L75), [serve-openapi-docs.mjs:87](../scripts/serve-openapi-docs.mjs#L87)).

## Production status

Production mode requires non-localhost binding, allowed origins, OIDC issuer/audience/JWKS configuration, and a database URL. Optional production identity controls include comma-separated required scopes and a bounded clock-skew tolerance. The production entry point composes `OidcIdentityVerifier` and `PostgreSQLBackendStore`; run `npm run db:migrate` before deploying a new database schema ([server-config.ts:176](../src/lib/server-config.ts#L176), [production-runtime.ts:38](../src/lib/production-runtime.ts#L38)).

## References

- [README.md](../README.md) — package overview and command guide.
- [openapi.yaml](./openapi.yaml) — Swagger/OpenAPI endpoint contract.
- [bruno.json](../bruno/bruno.json) — Bruno request collection.
- [http-host.ts](../src/lib/http-host.ts) — implemented route map and request handling.
- [inventory-api.ts](../src/lib/inventory-api.ts) — backend use-case implementation.
