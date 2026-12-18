# 0008: Record architecture decisions

- Status: Accepted
- Date: 2026-12-18
- Supersedes: None
- Superseded by: None

## Context

Inventory already records architecture decisions: ADRs 0001 to 0007 cover
offline data authority, conflict ordering, identity scoping, provider-neutral
sync boundaries, the production API server boundary, Azure infrastructure, and
deployment lifecycles. They lived in `docs/decisions/` and used a local format
with only `Status` and `Date` metadata.

The wintermuted projects now share an ADR standard so that decisions are
stored, formatted, and indexed the same way in every repository, and so that
coding agents know when to read or propose an ADR. Because `0001` is already
taken, adoption is recorded as the next free number instead of renumbering
existing ADRs.

## Decision

We will record significant architecture decisions as ADRs that follow the
[wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md):

- ADRs live in `docs/adr/` and are named `NNNN-kebab-case-title.md`.
- Each ADR starts from the
  [shared template](https://github.com/wintermuted/corpo/blob/main/adr/template.md)
  and includes `Status`, `Date`, `Supersedes`, and `Superseded by` metadata.
- [`docs/adr/README.md`](./README.md) indexes every ADR with its title and
  status.
- Accepted ADRs are not rewritten; a change of direction is recorded in a new
  ADR that supersedes the old one.
- The repository's Copilot and agent instructions tell contributors to read
  the relevant ADRs before architectural changes and to propose an ADR when a
  change meets the standard's criteria.

## Consequences

- ADRs 0001 to 0007 moved from `docs/decisions/` to `docs/adr/` and gained
  `Supersedes` and `Superseded by` metadata. Their recorded decisions are
  unchanged.
- Links into `docs/decisions/` were updated to `docs/adr/`, including line
  anchors that shifted because of the added metadata.
- Changes that introduce runtime, hosting, persistence, trust-boundary, module
  boundary, or significant dependency choices need an ADR in the same pull
  request.
- Changes to the shared standard are made in `wintermuted/corpo`, not in this
  repository.
