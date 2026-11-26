# Inventory product component catalog

Storybook is a development-only Nx application, not another implementation of
the product or a published UI package. Maintain product components in `libs/ui`
and their existing feature libraries. Keep reusable headless primitives in the
private `libs/ui-staging` library until a separately authorized transfer.

## Commands

From the repository root, using the supported Node.js 24 version:

```powershell
npm run storybook
npm run storybook:build
npm run storybook:test
```

The development catalog listens at `http://localhost:6006`. The static build
lands in this project's ignored `dist` directory. Nx also exposes `lint` and
`typecheck` targets. The `build` and `test` targets participate in existing
affected validation. The CI validation job installs Chromium before running
affected browser tests; Pages deployment configuration remains unchanged.

## Authoring

Stories live in `src/*.stories.tsx`. The catalog also discovers
`libs/**/*.stories.tsx` so library-owned examples can grow beside their
components. Import cross-project components through their package's public
entry point; do not reach into another library's implementation or expand its
exports solely for a story. Declare an npm workspace dependency and TypeScript
project reference when introducing another library into the catalog.

Use typed `Meta` and `StoryObj`, meaningful product fixtures with stable IDs,
and named variants for normal, empty, loading, error, long-content, and disabled
states where supported. `autodocs` generates API documentation. Use `fn()` from
`storybook/test` for callbacks, and controlled args when the component expects
the consumer to update its value. Add a `play` interaction when useful.

The `Components` group shows Inventory adapters; `Patterns` shows interactive
composition; `Product` holds the shell; `Staging` shows unstyled headless
primitives. The accessibility addon is an inspection aid, not a claim that
every state has passed an accessibility audit.

## Runtime boundaries

The preview imports the PWA's existing `src/styles.css` by CSS reference. That
stylesheet already consumes `@wintermuted/ui-theme`; no styles or tokens are
copied. This is a deliberate development-catalog composition dependency, tracked
by Nx through `implicitDependencies`, not a TypeScript application import.

Storybook explicitly loads `.storybook/storybook-vite.config.ts` rather than
discovering the PWA configuration, so
it does not install a service worker or inherit production base paths. Examples
use `MemoryRouter`, inline fixtures, and in-memory theme globals. They do not
mount `App`, open IndexedDB, call the API, or persist theme preferences. The shell
controls and toolbar share the same globals. Route links demonstrate navigation
state; they do not load product route pages.
The DarkHerb shell initializes its appearance once on story entry; it does not
pin globals, so its appearance controls and the toolbar remain interactive.

Docs examples render in separate iframes so root-level theme attributes and
router state cannot leak between variants.

Do not add external image hosts or real user data to stories. Browser scenarios
in `tests/catalog.spec.ts` cover catalog rendering, search, failed media, and
theme controls at desktop and mobile sizes. Extend those scenarios for new
catalog behavior; retain product workflow coverage in `inventory-web-e2e`.
