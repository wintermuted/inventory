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
affected browser tests. CI assembles the catalog into the site under
`storybook/`, so the deployed site serves it at
`https://inventory.jnyeholt.io/storybook/`, beside the app, and each pull
request's preview has its own.

## Deployed catalog

CI's `site` job assembles the site from the app and the catalog that CI run
built. `.github/scripts/stage-pages.cjs` keeps the app at the artifact root,
adds its `404.html` fallback and `.nojekyll`, and copies the catalog into
`storybook/` with its relative manager, iframe, index, and asset URLs intact.
Missing catalog entry points or symbolic links fail assembly. The `cloudflare`
job deploys that site from pushes to `main`, and `cloudflare-health` checks that
the address serves `storybook/index.json`. Pull requests' Cloudflare previews
publish the same site, so a preview's catalog is at `storybook/` on its host.
The app service worker excludes `/storybook/` from navigation fallback, so it
never serves the app in place of the catalog; offline product routes remain
supported.

## The old Pages address

`https://wintermuted.github.io/inventory/storybook/` keeps its last deploy until
the app's move to the new address is complete. The Pages publisher, which
publishes only after a manual run of CI on `main`, copies only `pr-preview/`
from the staging branch, so a stale staged catalog cannot replace the
production one. Each Pages publication runs a deployed Playwright smoke check
against the catalog, including navigation after activating the app service
worker, slashless manager links, iframe rendering, asset responses, and reload.
To run these checks manually, set `PAGES_PRODUCTION_URL` to a deployed app root
and run
`npx playwright test --config apps/inventory-storybook/playwright.preview.config.ts`.
They don't start a local server, and they're separate from the local catalog
suite. The config also accepts `PAGES_PREVIEW_URL` for an old Pages preview's
root, with `PAGES_PREVIEW_ACTION=closed` to check its removal.

Pull requests no longer stage Pages previews under
`/inventory/pr-preview/pr-<number>/`. Closing one still removes its old preview
from `gh-pages`, and the next Pages publication leaves it out.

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
