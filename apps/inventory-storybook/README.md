# Inventory product component catalog

Storybook is a component-catalog Nx application, not another implementation of
the product or a published UI package. Maintain product components in `libs/ui`
and their existing feature libraries. Product adapters consume the published
`@wintermuted/ui-react` primitives and `@wintermuted/ui-theme` styles. Generic
primitive implementations and API documentation belong to
[Wintermuted UI](https://github.com/wintermuted/wintermuted-ui/tree/main/packages/ui-react),
not a private staging library.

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
affected browser tests. Same-repository Pages previews publish the catalog
alongside the app. Production Pages publishes the standalone catalog at
`https://wintermuted.github.io/inventory/storybook/`, without replacing the
Inventory app at `/inventory/`. This hosting becomes available after the
production-publishing workflow is merged into `main` and deployed successfully.

## Production Pages

The main-only Pages publisher builds both the app and catalog from `main`.
`.github/scripts/stage-pages.cjs` keeps the app at the artifact root, adds its
`404.html` fallback and `.nojekyll`, and copies the catalog into `storybook/`
with its relative manager, iframe, index, and asset URLs intact. Missing catalog
entry points or symbolic links fail assembly. Only `pr-preview/` is copied from
the staging branch, so a stale staged catalog cannot replace the production one.
An absent staging branch or removal of every preview still publishes both
production surfaces.

Every Pages publication runs a deployed Playwright smoke check against the
production catalog, including navigation after activating the app service
worker, slashless manager links, iframe rendering, asset responses, and reload.
Run these checks manually with `PAGES_PRODUCTION_URL` set to
`https://wintermuted.github.io/inventory/` using
`npx playwright test --config apps/inventory-storybook/playwright.preview.config.ts`.
These checks do not start a local server. The app service worker excludes both
`/storybook/` and `/pr-preview/` from navigation fallback; offline product routes
remain supported.

## Pages previews

The catalog lives at `/inventory/pr-preview/pr-<number>/storybook/`, using
Storybook's relative static asset base. The preview workflow builds both
applications and stages the catalog inside the app preview directory in
`gh-pages`. Closing the PR removes that entire directory.

Because Pages uses Actions deployments, a branch push alone is not publication.
The main-branch Pages workflow reacts to successful preview runs and combines
the production app with all staged previews before deploying. It checks out
only `main` for executable build/test code; the PR run provides static preview
files and claimed PR/action metadata. The publisher binds that claim to trusted
workflow-run PR metadata or unique GitHub commit associations, excluding PRs
created after the run when branches are reused. Live PR state and head checks
prevent stale or false lifecycle claims from authorizing checks or comments.
It never executes PR artifacts.
The main-only Pages environment policy remains unchanged.

The PR comment links both sites and changes from staged to published after
the Pages smoke check passes. Those checks activate the production and preview
service workers before navigating to Storybook, exercise its nested manager
and iframe URLs, and verify cleanup on PR closure. The smoke check selects a
story from the deployed `index.json`, rather than requiring a story or fixture
from `main`. App navigation fallbacks
exclude separately hosted previews/catalogs without disabling offline app
routes.

The publisher retains up to 100 pending runs with `queue: max`. Superseded
heads/lifecycle events log a notice and skip outdated verification and comments.
If `gh-pages` does not yet exist, production still publishes; other ref or
checkout failures remain errors.

The publisher workflow must first be merged into `main`. To run its deployed
checks manually, set `PAGES_PREVIEW_URL` to the app preview root and run
`npx playwright test --config apps/inventory-storybook/playwright.preview.config.ts`.
Set `PAGES_PREVIEW_ACTION=closed` to check removal instead. These checks are
separate from the local catalog suite and never start a local server.

## Authoring

Stories live in `src/*.stories.tsx`. The catalog also discovers
`libs/**/*.stories.tsx` so library-owned examples can grow beside their
components. Import cross-project components through their package's public
entry point; do not reach into another library's implementation. Public API
expansion must be an explicit product-component decision, not a workaround for
a story import. Declare an npm workspace dependency and TypeScript project
reference when introducing another library into the catalog.

The feature-owned catalog includes `FilterPanel` and `QuantityFields` from
`@inventory/feature-inventory`, and `RecipeCard` and `TagLinks` from
`@inventory/feature-recipes`. Filter stories keep search and availability in
controlled args; quantity stories cover metric, imperial, count, and percentage
entry. Recipe cards preserve discovery, catalog, cookbook, and chapter layouts,
with consumer-owned metadata, tag/page content, and action slots. Route targets
use stable recipe/book IDs; tag links retain their normalized tag routes.

The remaining feature-owned examples cover `RequiredItemBadges`,
`IngredientRequirementPicker`, `ShoppingListContents`, and
`RecipeBookMetadataFields` from the recipe library, plus `CategoryTabs` and
`DefrostTimeField` from the inventory library. Their existing implementations
remain shared with production consumers. Fixtures demonstrate missing versus
available requirements (including absent optional ingredients), editable
ingredient amounts, keyboard category navigation, shared shopping quantities,
publication metadata, and required defrost input.
Book metadata keeps compound draft edits synchronous in local React state;
changing its draft control resets that in-memory form.

Use typed `Meta` and `StoryObj`, meaningful product fixtures with stable IDs,
and named variants for normal, empty, loading, error, long-content, and disabled
states where supported. `autodocs` generates API documentation. Use `fn()` from
`storybook/test` for callbacks, and controlled story state when the component expects
the consumer to update its value. Add a `play` interaction when useful.

### Locales

The Locale toolbar menu shows every story in English, `en-XA` or `en-Arab`,
and `?lng=` in the URL picks the starting language, as it does in the app.
Text a story passes in or renders itself follows the menu through
[`src/story-text.tsx`](./src/story-text.tsx):

- `catalogText(key, values)` in args, and `useStoryText().t` or `CatalogText`
  in render functions, for text the app takes from its catalog.
- `sampleText(english)`, `useStoryText().sample` or `SampleText` for fixture
  data the catalog doesn't have, such as an ingredient name.
- `currentText` and `currentSample` in `play` functions, to find elements by
  the text the story shows now.

The Controls panel shows a localized arg as its placeholder, such as
`catalog:["ui.navigation.kitchen",{}]`. Text typed over it is shown as typed.

Don't write English straight into args or render functions:
`tests/pseudo-locale.spec.ts` opens every story in both pseudo-locales and
fails on text that isn't pseudo-localized, on sideways scrolling, and on a
story that fails to render or play.

The `Components` group shows Inventory adapters; `Patterns` shows interactive
composition; `Product` holds the shell. The former generic
`Staging/Headless page header` story was removed after canonical adoption;
use `Components/Page header` for the retained Inventory composition.
The accessibility addon is an inspection aid, not a claim that
every state has passed an accessibility audit.

The Inventory filter adapter preserves its 760px breakpoint and side drawer,
not the central theme's 48rem default disclosure layout. Product media stories
retain kitchen fallback content and card/detail sizing. Keep these adapter
stories and their workflow checks even though the generic primitives are central.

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
in `tests/catalog.spec.ts` and `tests/product-components.spec.ts` cover catalog
rendering, search, failed media, theme
controls, filter disclosure, quantity updates, recipe cards, tag navigation,
requirement selection/counts, category keyboard controls, shopping groups,
publication fields, and defrost entry
at desktop and mobile sizes. Extend those scenarios for new
catalog behavior; retain product workflow coverage in `inventory-web-e2e`.
