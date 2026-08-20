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
