# 0005: Keep the production API server behind adapter ports

- Status: Accepted
- Date: 2026-08-29
- Supersedes: None
- Superseded by: None

## Context

The backend application core now implements account-scoped synchronization use cases and a
localhost-only development HTTP host. The remaining production choices are provider-specific:
identity verification, durable storage, deployment target, observability, secret management, and
operational controls. Committing those choices directly into the use-case layer would make the core
harder to test and would blur the boundary established by the provider-neutral sync contracts.

## Decision

The production API server will remain a composition adapter around the existing ports:

- `InventoryApi` stays the use-case boundary for devices, push/pull, imports, export, and deletion.
- `IdentityVerifier` stays the authentication/authorization port. The development verifier accepts
  only explicit local tokens; the production verifier must validate OIDC/JWT issuer, audience,
  signature, expiry, and required scopes.
- `BackendStore` stays the persistence port. The development server uses the in-memory adapter; the
  production server must provide a durable transactional adapter that preserves idempotency,
  sequence checks, tenant isolation, and monotonic per-account server versions.
- The current Node HTTP host remains acceptable for the production foundation because it keeps the
  dependency surface small and already centralizes request IDs, typed errors, CORS, request limits,
  route handling, and lifecycle hooks. A framework can still be introduced later if routing,
  middleware, or observability needs outgrow this adapter.

Production configuration must fail fast when required identity, origin, or database settings are
missing. Until real OIDC and durable database adapters exist, a production-mode entry point must not
silently fall back to development identity or in-memory storage.

## Consequences

- Local full-stack development can run through `npm run dev` without selecting cloud providers.
- Production deployment work can proceed adapter-by-adapter without rewriting synchronization
  rules.
- The API server may expose HTTP routes, but provider-specific SDKs and database clients remain out
  of shared contracts, domain logic, and browser data access.
- Future production work must add real adapter tests before enabling the production composition
  root.
