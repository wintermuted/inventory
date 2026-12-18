# 0001: Keep IndexedDB as the working data authority

- Status: Accepted
- Date: 2026-08-26
- Supersedes: None
- Superseded by: None

## Context

Inventory is useful offline and currently commits every user change to IndexedDB before refreshing
the application snapshot. Replacing local persistence with request/response storage would regress
offline behavior and make network availability part of every cooking workflow.

## Decision

IndexedDB remains the browser's immediate read/write authority. Future synchronized mutations must
commit the local record and an outbox entry atomically. Remote synchronization happens after the
local commit and never rolls back a successful local edit because the network is unavailable.

## Consequences

- Existing feature libraries continue to consume `InventorySnapshot`.
- Sync status can report pending or blocked remote work without blocking local editing.
- IndexedDB schema evolution must preserve existing stable IDs and local-only data.
- A future account switch requires explicit local partitioning behavior.
