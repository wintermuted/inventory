---
title: 'Internationalization'
description: 'How Inventory is ready to translate, what the checks cover, and what they miss.'
---

# Internationalization

Inventory follows the wintermuted internationalization standard, described in
`i18n/STANDARD.md` in [wintermuted/corpo](https://github.com/wintermuted/corpo).
The agent rules that go with it are in the Internationalization section of
[`AGENTS.md`](../AGENTS.md). The design is recorded in
[ADR 0009](./adr/0009-share-one-i18next-setup.md).

The app is ready to translate, but it ships only English. Adding a language
means adding a catalog; choosing which languages to ship is a product decision.

## How it works

- **Library.** [`libs/i18n`](../libs/i18n/src/index.ts) wraps i18next,
  react-i18next and i18next-browser-languagedetector. The app starts it once in
  [`apps/inventory-web/src/i18n/config.ts`](../apps/inventory-web/src/i18n/config.ts),
  which `main.tsx` imports first.
- **Catalogs.** There's one namespace, `translation`. Each UI library owns the
  English messages under one key, as a TypeScript module it exports:
  `ui` in [`libs/ui`](../libs/ui/src/lib/locales/en.ts), `inventory` in
  [`libs/feature-inventory`](../libs/feature-inventory/src/lib/locales/en.ts)
  and `recipes` in
  [`libs/feature-recipes`](../libs/feature-recipes/src/lib/locales/en.ts). The
  app owns `app` and composes them in
  [`locales/en.ts`](../apps/inventory-web/src/i18n/locales/en.ts). To add a
  language, add its catalog to `resources` in `config.ts`, typed with
  `Translation<typeof en>`.
- **Typed keys.** Each project's `src/i18next.d.ts` declares
  `CustomTypeOptions` for the keys it uses, and the app's declares the whole
  catalog, so `t()` with a missing key fails typecheck.
- **Messages.** Plurals use `_one` and `_other` keys with `count`. Values are
  interpolated (`"Delete {{name}}"`), never concatenated. Sentences with markup
  use `<Trans>`.
- **Language.** The detector reads `?lng=`, then the language saved under the
  `language` key in `localStorage`, then the browser's languages, with
  `caches: []`, so it never saves what it detects. Only `chooseLanguage` saves
  a language; there's no language picker yet, because there's only one
  language. `<html lang>` and `dir` follow i18next's `resolvedLanguage`, and the
  document title follows the catalog.
- **Formatting.** Dates, numbers, money and lists use `useFormatters()`, which
  formats with `Intl` for the active language. Lists the reader sees are sorted
  with an `Intl.Collator` for the active language. `loadInventory` returns
  names and titles in code-point order, which doesn't depend on a language,
  and the app re-sorts the snapshot with the active language's collator before
  any page sees it
  ([`sort-snapshot.ts`](../apps/inventory-web/src/app/sort-snapshot.ts)).
  Wherever the pseudo-locales are added (the app's `config.ts`, Storybook's
  preview and the UI libraries' test setups), `installPseudoFormats()` makes
  them format dates and numbers like Swiss English with accented letters, such
  as `20.12.2026` and `20 Ḓḗƈ 2026`, so a value formatted for the active
  language can't be mistaken for one hard-coded to `en-US`. `en-XA` groups
  digits as `1’234.5`. `en-Arab` groups them with a narrow no-break space
  (U+202F), as `1 234.5`, puts left-to-right marks around signs and writes
  month and day names right to left, as Arabic with Latin digits does.
- **Layout.** CSS uses logical properties, such as `margin-inline-start` and
  `inset-inline-end`, so the layout mirrors right to left. The build's CSS
  target starts at Safari 14.1 so that Lightning CSS keeps them; for older
  targets it rewrites them as physical properties keyed on a fixed list of
  right-to-left languages, which leaves out `en-Arab`
  ([`vite.config.ts`](../apps/inventory-web/vite.config.ts)). Icons that point
  along the reading direction, the chevrons and the cookbook sidebar's collapse
  and expand icons, mirror with
  `[dir='rtl']` in [`styles.css`](../apps/inventory-web/src/styles.css). Arrow keys in tab lists move in
  reading order with `inlineArrowStep`, so ArrowLeft moves forward right to
  left. `libs/domain` sorts with a `TextComparer` the caller passes in; it has
  no default language. A value whose direction can differ from the message's,
  such as a name, is isolated so a right-to-left message doesn't reorder it:
  user data sits in an element with `dir="auto"`, which isolates it. Text the
  browser draws itself has no element to hold a name, so the tab title, the
  delete and remove confirmations and the leftover container choices put
  each name between U+2068 and U+2069 with `isolate()` from
  `@inventory/i18n`. Any other value that moves with `?lng=en-Arab` goes in
  `<bdi>`.
- **Codes, not English.** Recipe and recipe-book validation in `libs/domain`
  and the sync contract validators in `libs/sync-contracts` return codes with
  their values as data. The sync API sends them in `details.errors`, and the
  UI turns each code into a catalog message. `libs/data-access` refuses a
  change by throwing an `InventoryError` from `libs/domain`, with a `code` and
  its `values`. `useErrorMessage()` in `libs/ui` shows the `ui.errors` text for
  the code, and any other error gets the caller's generic catalog message, so
  no `Error.message` reaches the UI. A failed local database load shows
  `app.errors.databaseUnavailable`.
- **Presets.** The preset categories, rooms and locations, such as Dairy,
  Kitchen and Fridge, and the defaults Other, Unclassified and Unassigned, are
  stored as keys such as `preset:location.fridge`, not as English
  ([ADR 0010](./adr/0010-store-preset-values-as-keys.md)). `libs/domain` owns
  the ids in `presetIds`, and the `ui.presets` catalog in `libs/ui` owns their
  text. `PresetText`, `presetText()` and `userTextProps()` show a preset's
  catalog text, translated with the page, and anything else as typed, inside
  `translate="no"`. Search and sorting use the text the reader sees, and the
  editors turn a preset's text back into its key when it's saved. IndexedDB
  version 12 turns stored English preset names into keys, and keeps any other
  spelling as the user typed it.
- **User data.** Names, notes, descriptions, instructions and the seeded
  starter catalog, apart from its presets, are user data, not UI text. They're shown inside
  `translate="no"` elements, which translation tools and the page check skip.
  Those elements also have `dir="auto"`, so each value takes the direction of
  its first strong letter: English on a right-to-left page reads left to
  right, with its full stop at the end, and a block of it aligns to its own
  start. A recipe step puts `dir="auto"` on an element inside the list item,
  so the step's number stays on the list's side. Text, search and URL fields
  and textareas have `dir="auto"` too, and a rule in
  [`styles.css`](../apps/inventory-web/src/styles.css) keeps an empty field,
  with its placeholder, in the page's direction.
- **Page metadata.** The page title, description, link-preview tags and the
  installed app's name, short name, description and shortcut names come from
  the `app` catalog keys listed in `METADATA_KEYS`
  ([`page-metadata.ts`](../apps/inventory-web/src/i18n/page-metadata.ts)).
  `index.html` and `vite.config.ts` don't hard-code any of this text. At build
  time, `localizedMetadata()`
  ([`localized-metadata.ts`](../apps/inventory-web/src/build/localized-metadata.ts))
  writes the source language's tags into `index.html`, and vite-plugin-pwa
  writes its `manifest.webmanifest`. Every other language the build loads gets
  its own `manifest.<language>.webmanifest`, with that language's `lang` and
  `dir`. A catalog without text for one of the keys fails the build and the
  development server. The Vite config can't import a workspace library's
  TypeScript, so the build reads the app's own `app` messages directly and
  loads `@inventory/i18n`, for the source language and the pseudo-locales,
  through Vite's `runnerImport`. In the browser, `config.ts` switches the tags
  and the `<link rel="manifest">` to the language the app shows whenever it
  changes.
- **Page titles.** `index.html` and the link-preview tags keep the app's own
  title, `app.documentTitle`, which the tab shows while the inventory loads.
  Each page then names itself in the tab with the `ui.documentTitle` messages,
  `{{page}} | {{app}}` or `{{item}} | {{section}} | {{app}}`, so a translator
  can reorder the parts. The page's or item's name is the interpolated value,
  and the title is rebuilt whenever the language changes. An item and its
  section are each isolated with `isolate()`, since a name such as `#2 Pantry`
  would otherwise reorder with the separators in a right-to-left title.

## What's checked

Five automated checks run in CI. Each fails the build on any finding.

| Check          | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Where                                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static lint    | `react/jsx-no-literals` at `error`: text written directly in JSX, and string literals in `alt`, `aria-*`, `label`, `placeholder` and `title`. `wintermuted-i18n/active-locale` at `error`: `toLocaleString()`, `toLocaleDateString()` and `toLocaleTimeString()`, and the `Intl` formatters, such as `Intl.Collator` and `Intl.NumberFormat`, called with no locale, `undefined` or `[]`, or with `en` or `en-US`. Tests, stories and files under `e2e/`, `tests/` and `__tests__/` are exempt.                     | [`.oxlintrc.i18n.json`](../.oxlintrc.i18n.json) and [`tools/i18n-plugin.mjs`](../tools/i18n-plugin.mjs), extended by [`.oxlintrc.json`](../.oxlintrc.json)                                                             |
| Stylelint      | Physical CSS in every `.css` file, which doesn't mirror right to left: `left` and `right` and the left and right forms of `margin`, `padding`, `scroll-margin`, `scroll-padding` and `border`; `left` and `right` as values of properties such as `float`, `text-align` and `background-position`; four-value shorthands such as `padding: 0 1rem 0 0` whose left and right differ; and `border-radius` corners that differ from their mirror images.                                                               | [`.stylelintrc.i18n.json`](../.stylelintrc.i18n.json), extended by [`.stylelintrc.json`](../.stylelintrc.json)                                                                                                         |
| Catalog check  | Every key the app and the UI libraries use with a literal is in English, and every other language has English's keys, plural forms and variables.                                                                                                                                                                                                                                                                                                                                                                   | [`catalogs.spec.ts`](../apps/inventory-web/src/i18n/catalogs.spec.ts), [`catalog-check.ts`](../apps/inventory-web/src/i18n/catalog-check.ts)                                                                           |
| Pseudo-locales | Every page reachable without signing in (the app has no sign-in) is loaded in `en-XA` and `en-Arab`, in a desktop window and at 320 CSS pixels wide, and fails on visible text, titles or user-facing attributes that aren't pseudo-localized or that have a date or number formatted for `en-US`, a wrong `<html lang>` or `dir`, sideways scrolling of the page or of a container that holds its main content, content such a container cuts off, and, in `en-Arab`, a value drawn out of the order it's written. | [`pseudo-locale.spec.ts`](../apps/inventory-web-e2e/src/pseudo-locale.spec.ts), [`pseudo-locale-page.ts`](../apps/inventory-web-e2e/src/pseudo-locale-page.ts), [`routes.ts`](../apps/inventory-web-e2e/src/routes.ts) |
| Stories        | Every Storybook story is rendered in `en-XA` and `en-Arab`, at desktop and mobile sizes, and fails on the same findings as the pages, including values out of order in `en-Arab`, or if the story, its `play` function or its a11y addon check fails.                                                                                                                                                                                                                                                               | [`tests/pseudo-locale.spec.ts`](../apps/inventory-storybook/tests/pseudo-locale.spec.ts), [`story-text.tsx`](../apps/inventory-storybook/src/story-text.tsx)                                                           |

`.oxlintrc.i18n.json`, `tools/i18n-plugin.mjs`, `.stylelintrc.i18n.json`,
[`pseudo-locale.ts`](../libs/i18n/src/lib/pseudo-locale.ts),
[`isolate.ts`](../libs/i18n/src/lib/isolate.ts), `catalog-check.ts` and both
copies of `pseudo-locale-page.ts` (in `apps/inventory-web-e2e/src` and
`apps/inventory-storybook/tests`) are byte-identical copies of the corpo files.
Don't edit them; they're in the Oxfmt ignore list, so don't pass them to the
formatter by path either.

Each project's Nx `lint` target runs oxlint and then Stylelint on the
project's `.css` files, including dot folders such as
`apps/inventory-storybook/.storybook`
([`nx.json`](../nx.json)). Nx includes the lint and Stylelint configurations
and the plugin in the lint cache inputs.

The page check skips text inside `translate="no"`. An attribute such as
`aria-label="Add Butter to shopping list"` can't mark the name inside it, so
the generator marks every interpolated value with invisible tag characters
(U+E007B before it and U+E007D after it), and the check skips a value inside
an attribute or the title unless all of it is a date or number formatted for
`en-US`. The marks don't change layout, so a value the app doesn't isolate
moves in `en-Arab` as it would in Arabic. English around the value
still fails. Neither the page nor the story spec has `allow` entries.
Storybook titles each preview frame with the story ID, so
[`preview-head.html`](../apps/inventory-storybook/.storybook/preview-head.html)
marks that `<title>` `translate="no"`, which the check skips.

The page check reads only the document's text, so the spec also fails a page
whose `::before` or `::after` content holds a letter: words must come from the
catalog, in the markup, and a page that shows a preset's key, such as
`preset:location.fridge`, instead of its text. Other tests check, in `en-XA`,
that an ingredient card's "Location:" label and its preset location, Fridge,
are pseudo-localized; that preset rooms and locations are pseudo-localized on
the Locations page while a room and location the user added stay as typed,
inside `translate="no"`; and that leftover search finds the freezer's
leftovers by the storage area's pseudo-localized name.

The backup checks run the page check on Settings in both pseudo-locales in
each state its Back up and restore section reaches only by interaction: a
backup downloading, with its file name in `<bdi translate="no">`; a backup's
review before it replaces the inventory; and the refusal of a file another app
made, whose name, `#2 sub-killer`, sits in `<bdi translate="no">` too.

In `en-Arab`, every page check, the refused-change and backup checks and every
story also fail if a value isn't drawn in the order it's written, such as `#C084FC` drawn
as `C084FC#`: a value a message interpolates, or text the app writes without a
message, such as a name. The page check runs corpo's `findReorderedValues()`,
which compares where each of the value's characters is drawn, a line at a
time, with where they're drawn isolated. It skips a value that holds
translated text, such as a preset's catalog text, which has right-to-left
words of its own. `en-Arab` also starts a price with a right-to-left mark
(U+200F), as Arabic and Hebrew do, so the currency symbol stays before the
number ([`config.spec.ts`](../apps/inventory-web/src/i18n/config.spec.ts)).

The page check also fails a container that holds the main content, by
containing `<main>` or by being at least 90% as wide as the window, when it
scrolls sideways or cuts content off. The discovery page's recipe and
ingredient cards wrap into as many columns as fit for that reason, rather than
scrolling sideways in a row.

The spec also loads every page in `en-Arab` and checks that user data keeps
its own direction: visible `translate="no"` text whose first strong letter is
Latin must lay out left to right, and every text field must have
`dir="auto"`, reading left to right when it holds a Latin value and right to
left while it shows its placeholder. A field that holds catalog text, such as
a preset category, reads right to left, because `en-Arab` starts each word
with an Arabic letter mark (U+061C). Another test checks that a recipe
description's full stop stays at the end of its line.

The same spec also checks the page metadata in both pseudo-locales: the title,
the description and link-preview tags, and every text in the manifest the page
links must be pseudo-localized, and the manifest the build wrote must match the
catalog text the app put in the page, with the locale's `lang` and `dir`. Unit
tests ([`localized-metadata.spec.ts`](../apps/inventory-web/src/build/localized-metadata.spec.ts),
[`page-metadata.spec.ts`](../apps/inventory-web/src/i18n/page-metadata.spec.ts))
check that the build reads each language's own catalog and fails on a missing
key, and that the app switches the tags and the manifest link.

It also checks the top bar in English and both pseudo-locales, at every width
from 320 to 1280 CSS pixels: nothing in it may run past the window or lie
under another item, and the page mustn't scroll sideways.

Another test, in English and both pseudo-locales, reads the text the browser
draws without the page: the tab title on a recipe, a chapter and the recipe
editor, the confirmation for deleting a recipe, leftover or location and for
removing a cookbook, and the container choices for a leftover. Each name in
them must sit between U+2068 and U+2069.

The page check can't tell a number passed to a message unformatted, which
reads the same in every language, from one the locale formats the same way.
So a test sets a container's capacity to 1,500 mL and checks that the Tools
list shows it in the reader's format, in English and both pseudo-locales.

The accessibility statement at `/accessibility/` is a page of its own, outside
the app's routes, so the spec loads it separately, in both pseudo-locales, in a
desktop window and at 320 CSS pixels wide. Its title, description, link back to
the app and `<html lang>` and `dir` come from the app's catalog through
[`statement.ts`](../apps/inventory-web/src/statement.ts), which detects the
language as the app does. The statement itself is an English document, so its
`<main>` is `lang="en"`, `dir="ltr"` and `translate="no"`, and the spec checks
those attributes. `translate="no"` also stops browser translation of the
statement.

The spec also checks that the layout mirrors: in both pseudo-locales, in a
desktop window and at 320 CSS pixels wide, an ingredient card's buttons must
sit on its inline-end half, the right in `en-XA` and the left in `en-Arab`, and
the cookbook sidebar's collapse and expand icons, which point toward the
sidebar, must be flipped in `en-Arab` and not in `en-XA`.

The pseudo-locales exist only when `import.meta.env.MODE` isn't `production`:
in `npm start`, in Vitest, and in the `vite build --mode e2e` build that
Playwright serves. Production builds don't contain them.

CI runs the static lint, Stylelint, the catalog check and the story check
through `nx affected -t lint test` in the `validate` job, and the pseudo-locale pages
in the `pseudo-locale` job
([`ci.yml`](../.github/workflows/ci.yml)). The other end-to-end tests stay in
English.

## Run the checks locally

From the repository root:

```powershell
npm run lint                     # Static lint and Stylelint, every project
npx nx test @inventory/inventory-web # Catalog check and the app's unit tests
npm run pseudo-locale            # Every page in en-XA and en-Arab
npx playwright test --config apps/inventory-storybook/playwright.config.ts pseudo-locale # Every story
```

To look at a page yourself, run `npm start` and open it with `?lng=en-XA` or
`?lng=en-Arab`. The language isn't saved, so the next page without `?lng=` is
English again. In Storybook (`npm run storybook`), pick the language from the
Locale toolbar menu.

## Exceptions

There are none. An exception covers one line, says why in a comment next to
it, and links an open issue labeled `i18n`, unless there's nothing to fix, such
as layout that mustn't mirror. Use the forms in the standard's Exceptions
section, such as:

```css
.overlay {
  /* stylelint-disable-next-line property-disallowed-list -- The canvas doesn't mirror, so its overlay doesn't either. */
  left: 0;
}
```

```ts
// oxlint-disable-next-line wintermuted-i18n/active-locale -- <reason> <i18n issue link>
```

## What isn't covered

- **Languages.** Only English ships. There's no language picker until there's
  a second language.
- **User data.** Names, notes and the starter catalog, apart from its presets,
  stay as entered. The starter catalog is English, including categories with
  no preset, such as Protein, Main dish and every book category.
- **Plain strings the browser draws.** The order check draws the tab title,
  and each visible `title` and `placeholder`, as the browser would, but not a
  `window.confirm()` message or a closed `<select>`'s options. Those isolate
  each name, and a test checks the isolates are there, but nothing checks how
  the browser draws them.
- **Text outside the checks.** Lint can't see text in constants, ternaries or
  props other than the listed attributes; the page check sees only what the
  route shows on load. States behind interaction, such as dialogs, validation
  errors and toasts, rely on review and on the catalog check, apart from the
  refused location delete and Settings' backup messages and review, which the
  page check sees. One dialog's
  layout is checked: an end-to-end test opens Edit quantity in English and
  both pseudo-locales, at desktop and phone widths down to 320 CSS pixels,
  and fails if a Quantity type or Enter remaining as choice runs out of its
  segment or into another, or breaks inside a word.
- **Formatting the lint can't see.** `active-locale` doesn't check a locale
  held in a variable, other hard-coded locales such as `en-GB`,
  `Intl.Locale`, `localeCompare()` or `toLocaleUpperCase()`. The page and
  story checks catch a date or number formatted for `en-US` that reaches a
  checked page or story, but not one formatted for another hard-coded locale.
  Nor do they catch a number passed to a message unformatted, which reads
  the same in every language: `1500` isn't `en-US`'s `1,500`. One end-to-end
  test checks a leftover container's capacity of 1,500 in the leftovers list
  and the Edit leftovers dialog, in English and both pseudo-locales.
- **CSS Stylelint can't see.** Stylelint doesn't check `style` props, styles
  set from script, `translateX()`, or a four-value or `border-radius`
  shorthand with nested functions.
- **Keys built at runtime.** The catalog check can't see keys assembled from
  data, such as a code mapped to a message; typed keys cover them instead.
- **Link previews and search engines.** Anything that reads the page without
  running it, such as a link preview or a search engine, sees the source
  language's metadata. The site has one URL for every language, and the reader
  picks the language in the browser.
- **wintermuted-ui built-in text.** No built-in English from
  `@wintermuted/ui-react` showed up on any page; Inventory passes the labels
  that `PageHeader`, `Breadcrumbs` and `FilterPanel` show.
- **Story sample data.** Stories mark the names and other user data in their
  fixtures with `sampleText`, so the pseudo-locales show it pseudo-localized
  rather than as it would appear.
- **API messages.** The sync API's top-level `message` is developer-facing
  English; the UI shows a catalog message for each error `code` instead.
- **Manual checks.** Before a public release, work through the standard's
  manual checklist in both pseudo-locales.

## Known gaps

Tracked in issues labeled `i18n`.

None known.
