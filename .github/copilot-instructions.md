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
- Search engines: see the Search engines section in `AGENTS.md`.
- Architecture decisions: see the Architecture Decision Records section in `AGENTS.md`.
