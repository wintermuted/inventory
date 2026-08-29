---
title: 'Backend Auth Runtime Plan'
description: 'Implementation plan for enabling the production API composition root with OIDC identity verification, PostgreSQL storage, runtime lifecycle, and operational checks.'
---

# Backend auth runtime plan

## Overview

The backend API now has three production-facing seams in place:

- `InventoryApi` owns account-scoped synchronization use cases and depends on a narrow
  `IdentityVerifier` port plus a `BackendStore` port
  ([inventory-api.ts:40](../../apps/inventory-api/src/lib/inventory-api.ts#L40),
  [inventory-api.ts:154](../../apps/inventory-api/src/lib/inventory-api.ts#L154)).
- The Node HTTP host already centralizes bearer extraction, request IDs, CORS, request-size
  limits, route dispatch, and typed JSON errors
  ([http-host.ts:158](../../apps/inventory-api/src/lib/http-host.ts#L158),
  [http-host.ts:260](../../apps/inventory-api/src/lib/http-host.ts#L260)).
- The backend data-access package now has a PostgreSQL migration runner and
  `PostgreSQLBackendStore` foundation, but production still does not compose it
  ([postgres-backend-store.ts:185](../../libs/backend-data-access/src/lib/postgres-backend-store.ts#L185),
  [postgres-migrations.ts:46](../../libs/backend-data-access/src/lib/postgres-migrations.ts#L46)).

`apps/inventory-api/src/server.ts` intentionally validates production configuration and then refuses
to boot because the production OIDC verifier and durable runtime composition are not implemented
([server.ts:1](../../apps/inventory-api/src/server.ts#L1),
[server.ts:9](../../apps/inventory-api/src/server.ts#L9)). This plan describes the implementation
slice that removes that guard by adding a real OIDC/JWT verifier, composing PostgreSQL storage, and
making production startup observable and safely shut down.

## Goals

- Implement a production `IdentityVerifier` that validates bearer JWT access tokens using OIDC/JWKS
  metadata and returns only the accepted `(issuer, subject)` identity used for account scope
  ([0003-oidc-account-scope.md:13](../../docs/decisions/0003-oidc-account-scope.md#L13)).
- Enforce issuer, audience, signature, expiry, and required scope/claim checks at the identity
  boundary before any `/v1` use case executes
  ([0005-production-api-server-boundary.md:19](../../docs/decisions/0005-production-api-server-boundary.md#L19)).
- Compose the production server with `InventoryApi`, `PostgreSQLBackendStore`, and the production
  identity verifier from validated environment configuration
  ([server-config.ts:146](../../apps/inventory-api/src/lib/server-config.ts#L146)).
- Keep `server.dev.ts` on `DevelopmentIdentityVerifier` and `InMemoryBackendStore` so `npm run dev`
  remains database- and cloud-provider-free
  ([server.dev.ts:19](../../apps/inventory-api/src/server.dev.ts#L19)).
- Run database migrations during explicit deployment/startup tasks, not as an implicit side effect of
  request handling, so schema failures are visible before the API accepts traffic.
- Add unit and integration coverage for authentication failures, accepted identities, production
  composition, lifecycle cleanup, and configuration validation.

## Non-goals

- Do not implement browser sign-in UI, token acquisition, refresh handling, or the sync coordinator
  in this slice. The shipped PWA remains local-first until the browser auth/sync work is planned and
  implemented separately.
- Do not persist access tokens, refresh tokens, ID tokens, or identity-provider profile data in
  IndexedDB, `localStorage`, PostgreSQL, or logs
  ([0003-oidc-account-scope.md:22](../../docs/decisions/0003-oidc-account-scope.md#L22)).
- Do not introduce user-supplied account IDs. `InventoryApi` continues to resolve account scope from
  the verified identity only
  ([inventory-api.ts:65](../../apps/inventory-api/src/lib/inventory-api.ts#L65)).
- Do not replace the existing Node HTTP host unless a later observability or middleware requirement
  exceeds it. The accepted production boundary keeps the current adapter for the foundation
  ([0005-production-api-server-boundary.md:25](../../docs/decisions/0005-production-api-server-boundary.md#L25)).
- Do not make local full-stack development require a live identity provider or PostgreSQL instance.

## Proposed architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#161b22","primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#2d333b"}}}%%
flowchart TB
    Client[Browser sync coordinator or API client]
    Host[Node HTTP host]
    Auth[OIDCIdentityVerifier]
    JWKS[JWKS cache]
    Core[InventoryApi]
    Store[PostgreSQLBackendStore]
    DB[(PostgreSQL)]
    Config[Production env config]

    Client -->|Bearer access token| Host
    Host --> Auth
    Auth --> JWKS
    Host --> Core
    Core --> Store
    Store --> DB
    Config --> Auth
    Config --> Store
    Config --> Host

    classDef runtime fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    class Client,Host,Auth,JWKS,Core,Store,DB,Config runtime
```

The HTTP host should remain unaware of OIDC details. It extracts the bearer credential and invokes
`IdentityVerifier.verify()`. The production verifier should perform JWT validation and return a
minimal `VerifiedIdentity` value:

```ts
interface VerifiedIdentity {
  issuer: string;
  subject: string;
}
```

`InventoryApi` should continue to reject empty issuer or subject values and should continue resolving
opaque internal account IDs through `BackendStore.resolveAccount()`
([inventory-api.ts:65](../../apps/inventory-api/src/lib/inventory-api.ts#L65)).

## Identity verifier design

### Package placement

Add the production verifier to `apps/inventory-api/src/lib/` first because it is runtime composition
code, not shared domain, sync-contract, or browser data-access logic. The verifier should implement
the existing `IdentityVerifier` port and expose a small factory such as:

```ts
export interface OidcIdentityVerifierOptions {
  issuer: string;
  audience: string;
  jwksUrl: string;
  requiredScopes?: string[];
  clockToleranceSeconds?: number;
}

export class OidcIdentityVerifier implements IdentityVerifier {
  verify(credential: string): Promise<VerifiedIdentity>;
}
```

If a JWT/OIDC dependency is added, prefer a focused standards-based library with maintained JWKS
support rather than a provider SDK. The first candidate should be `jose` because it supports JWT
claim verification and remote JWKS without binding the API to a specific identity provider. Adding
that dependency should happen in the implementation PR, not in this planning branch.

### Verification requirements

The verifier must:

1. Treat the incoming credential as an access token, not an ID token.
2. Validate JOSE header and signature against the configured JWKS URL.
3. Validate `iss` exactly against `INVENTORY_API_IDENTITY_ISSUER`.
4. Validate `aud` contains `INVENTORY_API_IDENTITY_AUDIENCE`.
5. Validate `exp`, `nbf`, and `iat` with a small explicit clock tolerance.
6. Require a stable `sub` claim and reject blank/non-string subjects.
7. Optionally require scopes/claims such as `inventory.sync` when
   `INVENTORY_API_IDENTITY_REQUIRED_SCOPES` is configured.
8. Return only `{ issuer, subject }`; do not expose email, name, tenant, token, or raw claims to
   `InventoryApi`.
9. Map verifier failures to `BackendApplicationError('authentication_required', ...)` without
   leaking raw token contents or cryptographic error details.
10. Cache JWKS according to library defaults and HTTP cache metadata where available; do not
    implement an unbounded custom in-memory cache.

### Claim and scope decisions

The existing production config requires issuer, audience, and JWKS URL
([server-config.ts:20](../../apps/inventory-api/src/lib/server-config.ts#L20)). The implementation
should extend config only if the first provider decision needs it:

| Environment variable                          | Purpose                                                            | Required initially |
| --------------------------------------------- | ------------------------------------------------------------------ | ------------------ |
| `INVENTORY_API_IDENTITY_ISSUER`               | Exact token issuer.                                                | Yes                |
| `INVENTORY_API_IDENTITY_AUDIENCE`             | API audience accepted by `/v1` routes.                             | Yes                |
| `INVENTORY_API_IDENTITY_JWKS_URL`             | JWKS endpoint used for signature verification.                     | Yes                |
| `INVENTORY_API_IDENTITY_REQUIRED_SCOPES`      | Optional comma-separated scopes required in `scope` or `scp`.      | No                 |
| `INVENTORY_API_IDENTITY_CLOCK_TOLERANCE_SECS` | Optional bounded clock skew tolerance for token time claims.       | No                 |
| `INVENTORY_API_IDENTITY_JWKS_TIMEOUT_MS`      | Optional outbound JWKS request timeout if the library exposes one. | No                 |

Keep the implementation provider-neutral. Provider-specific tenant, policy, or authority-shape
validation should be added only after the OIDC provider is selected.

## Production composition plan

`apps/inventory-api/src/server.ts` should become the production composition root:

1. Parse `parseInventoryServerConfig(process.env)`.
2. Assert `config.mode === 'production'`.
3. Construct the production identity verifier from `config.identity`.
4. Construct `PostgreSQLBackendStore` from `config.databaseUrl`.
5. Run the HTTP server through `createInventoryHttpServer()`.
6. Register shutdown handlers that close both the HTTP server and owned PostgreSQL pool.
7. Log only startup URL, structured request events, and sanitized shutdown errors.

The runtime should not call `runPostgresMigrations()` automatically on every startup unless a later
deployment decision explicitly chooses startup migrations. The safer first path is:

- `npm run db:migrate` is run as a release/deploy step.
- `/ready` remains healthy only after the process has constructed its verifier and store.
- A follow-up readiness enhancement may perform a bounded database `SELECT 1` or migration-version
  check if deployment needs stronger readiness semantics.

## Implementation stages

### Stage 1: OIDC verifier

- Add `OidcIdentityVerifier` and focused tests with generated test keys.
- Cover valid token, invalid signature, issuer mismatch, audience mismatch, expired token, not-yet
  valid token, missing subject, malformed bearer token content, and missing required scope.
- Keep `DevelopmentIdentityVerifier` behavior unchanged.
- Add config parsing tests for optional scope and clock-tolerance settings if those settings are
  introduced.

### Stage 2: production server composition

- Replace the production guard in `server.ts` with real composition.
- Ensure `server.ts` rejects development mode and cannot silently fall back to
  `DevelopmentIdentityVerifier` or `InMemoryBackendStore`.
- Add a composition test that injects fake verifier/store factories where possible, or extracts a
  testable `createProductionInventoryServerRuntime(config)` helper.
- Ensure owned PostgreSQL pools are closed on shutdown and on startup failures after partial
  construction.

### Stage 3: runtime operations

- Decide whether `/ready` should remain process-readiness-only or check database/JWKS availability.
  If readiness becomes dependency-aware, add bounded timeouts and deterministic tests.
- Add structured startup and request logging documentation. Logs must include request ID, method,
  path, status, duration, and sync error code, but not bearer tokens or request bodies
  ([http-host.ts:33](../../apps/inventory-api/src/lib/http-host.ts#L33)).
- Document production environment variables in the API README and runtime architecture docs.
- Update OpenAPI security scheme descriptions only if production auth changes the documented bearer
  semantics.

### Stage 4: deployment handoff

- Document the deploy sequence:
  1. Provision PostgreSQL.
  2. Configure OIDC application/API audience.
  3. Set API environment variables and secrets.
  4. Run `npm run db:migrate`.
  5. Start `apps/inventory-api/src/server.ts` in production mode.
  6. Verify `/health`, `/ready`, CORS preflight, and an authenticated `/v1/sync/status` request.
- Defer provider-specific hosting, secret store, ingress, TLS, and infrastructure-as-code to the
  deployment plan unless the implementation branch chooses a concrete host.

## Test matrix

| Area                   | Minimum coverage                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OIDC verifier          | Accepts valid RS256 access token; rejects invalid signature, wrong issuer, wrong audience, expired token, missing subject, and missing required scope. |
| HTTP auth boundary     | `/health` and `/ready` remain unauthenticated; `/v1` routes still return `401 authentication_required` before route execution when verification fails. |
| Account isolation      | Two tokens with different `(issuer, subject)` values resolve to separate accounts through `BackendStore.resolveAccount()`.                             |
| Production config      | Production mode requires host/origins/issuer/audience/JWKS/database and validates optional numeric/boolean auth settings.                              |
| Production composition | Uses `OidcIdentityVerifier` and `PostgreSQLBackendStore`, starts the HTTP host, and closes owned resources during shutdown or startup failure.         |
| Regression             | Existing `server.dev.ts`, `DevelopmentIdentityVerifier`, and in-memory HTTP tests continue to pass without a database or identity-provider dependency. |

Run the smallest checks that cover the slice:

```powershell
npx nx test @inventory/inventory-api
npx nx typecheck @inventory/inventory-api
npx nx lint @inventory/inventory-api
npx nx test @inventory/backend-data-access
```

Add PostgreSQL integration tests only when the branch introduces a real database test harness.

## Security and privacy requirements

- Never log bearer tokens, raw JWTs, raw claims, authorization headers, request bodies, database URLs,
  or secrets.
- Do not persist identity-provider claims beyond the stable `(issuer, subject)` mapping needed for
  account resolution.
- Return stable `SyncApiError` codes to clients; keep detailed verifier diagnostics in tests rather
  than production responses.
- Enforce allowed origins in production. Production config should continue to fail fast when
  `INVENTORY_API_ALLOWED_ORIGINS` is empty
  ([server-config.ts:140](../../apps/inventory-api/src/lib/server-config.ts#L140)).
- Keep account deletion, export, import, push, and pull authorization scoped only by verified
  identity.

## Rollout and operational checks

1. Land the OIDC verifier behind tests while keeping production boot disabled.
2. Land production composition and resource cleanup after PostgreSQL adapter coverage is sufficient.
3. Run migrations against a non-production database.
4. Start production mode in a staging environment with a configured issuer/audience/JWKS URL.
5. Verify unauthenticated operational checks and authenticated `/v1` route behavior.
6. Confirm logs are sanitized and include request IDs for failed auth and validation paths.
7. Only then wire a browser auth/sync coordinator to the production API.

## Open decisions

- Which OIDC provider and app model will be used for the first production environment?
- Should access tokens require a dedicated `inventory.sync` scope from day one, or is audience-only
  sufficient until provider setup is finalized?
- Should `/ready` include database and JWKS reachability, or should dependency health be exposed
  through a separate internal-only check?
- Where will production secrets and database URLs be stored for the first deployment target?
- Will migrations run as a deployment step, a one-shot job, or a guarded startup phase?

## Definition of done for the implementation PR

- Production server no longer throws the placeholder "Production API adapters are not implemented
  yet" error when all required production settings are valid.
- Production `/v1` routes require a real OIDC access token and reject invalid tokens before use-case
  execution.
- Production composition uses `PostgreSQLBackendStore`, closes owned resources, and preserves local
  development behavior.
- API README, runtime docs, and API docs describe production auth/runtime setup and validation.
- Targeted lint, typecheck, and tests pass for `@inventory/inventory-api` and affected backend
  libraries.
