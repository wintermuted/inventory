# 0003: Derive account scope from OIDC identity

- Status: Accepted
- Date: 2026-08-26
- Supersedes: None
- Superseded by: None

## Context

Every future API operation must isolate one user's records. Email addresses are mutable and client
supplied account identifiers would allow authorization mistakes at the persistence boundary.

## Decision

The API validates an OIDC access token and maps its issuer and subject to an internal opaque account
ID. Account scope is derived on the server and is never accepted from mutation or pull payloads.
Device IDs are registered within that authenticated account.

## Consequences

- Provider adapters implement a narrow identity-verification port.
- Repository keys and queries include the internal account ID.
- Cross-account device and entity operations are rejected and covered by integration tests.
- Access and refresh credentials are not persisted in IndexedDB or `localStorage`.
