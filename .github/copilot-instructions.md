# Inventory repository instructions

- Keep this repository an npm-based Nx TypeScript monorepo.
- Keep domain logic framework-independent in `libs/domain`.
- Access IndexedDB only through `libs/data-access`.
- Use stable IDs for ingredient, tool, and recipe relationships.
- Preserve strict matching: every required ingredient and tool must be present;
  optional ingredients do not block a recipe.
- Consume `@wintermuted/ui-theme`; do not copy or fork theme styles locally.
- Keep application-specific composition styles in the consuming project.
- Add Playwright coverage for user-visible behavior changes.
- Use conventional commits.
- After any `npm install` or dependency change, run `npm run lockfile:normalize`
  before committing; CI rejects lockfiles that resolve packages from a private
  registry mirror instead of the public npm registry.
- Doc comments: see the Doc comments section in `AGENTS.md`.
- Accessibility: see the Accessibility section in `AGENTS.md`.
- Internationalization: see the Internationalization section in `AGENTS.md`.

## Architecture Decision Records

This repository records significant architecture decisions as ADRs in `docs/adr/`, following the [wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md).

- Before making an architectural change, read `docs/adr/README.md` and the relevant ADRs. Follow decisions with status `Accepted`. If a change would contradict an accepted ADR, say so and propose a superseding ADR instead of silently diverging.
- Propose a new ADR, in the same pull request as the change, when the change:
  - introduces a new runtime, infrastructure or hosting choice;
  - changes the data ownership or persistence model;
  - changes authentication, authorization or trust boundaries;
  - changes package or module boundaries;
  - adopts or removes a significant dependency or framework;
  - is otherwise expensive to reverse.
- Routine refactors, bug fixes, dependency version bumps and per-feature plans do not need an ADR.
- To write an ADR, copy the [ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md) to `docs/adr/NNNN-kebab-case-title.md` using the next unused four-digit number, set `Status: Proposed`, and add it to the index in `docs/adr/README.md`.
- Do not rewrite accepted ADRs. To change direction, add a new ADR that supersedes the old one, and update the old ADR's `Status`, `Date` and `Superseded by` metadata and the index.
