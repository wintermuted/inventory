# 0002: Order conflicts with server versions

- Status: Accepted
- Date: 2026-08-26
- Supersedes: None
- Superseded by: None

## Context

Multiple offline devices can edit the same stable record. Client timestamps cannot provide a
reliable total order because device clocks can be incorrect or manipulated.

## Decision

The first synchronized release uses per-record last-write-wins ordered by a monotonic server
version allocated transactionally within an account. Client timestamps do not resolve conflicts.
Accepted deletes receive versions and remain observable as tombstones.

## Consequences

- Push retries require globally unique mutation IDs and idempotent receipts.
- Pull results are ordered by server version behind an opaque cursor.
- A later accepted offline edit can overwrite a meaningful earlier edit.
- Field-level merging and user-visible conflict history remain deferred.
