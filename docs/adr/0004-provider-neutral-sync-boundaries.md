# 0004: Keep sync contracts provider-neutral

- Status: Accepted
- Date: 2026-08-26
- Supersedes: None
- Superseded by: None

## Context

The production identity provider, HTTP host, relational database, migration tool, and cloud
platform have not been selected. Encoding vendor SDK types in shared code would make those choices
hard to change and would leak infrastructure concerns into the browser and domain model.

## Decision

Shared contracts describe domain payloads, mutations, acknowledgements, cursors, records,
tombstones, status, and typed errors using JSON-safe TypeScript values. Provider SDKs remain behind
identity, transport, and durable-storage adapters at composition boundaries.

## Consequences

- `libs/sync-contracts` may depend on `libs/domain`, but not on browser storage or provider SDKs.
- Runtime validators reject unsupported discriminators and schema versions explicitly.
- The first production adapter can use provider-specific transaction and indexing capabilities
  behind the shared ports.
- Provider selection remains an explicit implementation prerequisite.
