---
title: 'Accessibility'
description: 'What Inventory checks for accessibility, how to run the checks, and what they miss.'
---

# Accessibility

Inventory follows the wintermuted accessibility standard: WCAG 2.2 Level AA,
described in `accessibility/STANDARD.md` in
[wintermuted/corpo](https://github.com/wintermuted/corpo). The agent rules that
go with it are in the Accessibility section of [`AGENTS.md`](../AGENTS.md).

## What's checked

Three automated checks run in CI. Each one fails the build on any finding.

| Check             | What it covers                                                                                                                                                                                                                                                                                                                                                                                 | Where                                                                                                                                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static lint       | 27 `jsx-a11y` rules at `error` in every linted project, such as missing labels, alt text, invalid ARIA and click handlers without keyboard support.                                                                                                                                                                                                                                            | [`.oxlintrc.a11y.json`](../.oxlintrc.a11y.json), extended by [`.oxlintrc.json`](../.oxlintrc.json)                                                                                                                                                      |
| Storybook stories | The Storybook a11y addon runs axe after every story renders. `parameters.a11y.test` is `error`, and a Playwright test opens every story and fails if the addon reports a violation or the story fails to render. A second test switches each story through all 10 themes on desktop and checks every one. The pseudo-locale test fails on the addon's violations in `en-XA` and `en-Arab` too. | [`preview.tsx`](../apps/inventory-storybook/.storybook/preview.tsx), [`tests/accessibility.spec.ts`](../apps/inventory-storybook/tests/accessibility.spec.ts), [`tests/pseudo-locale.spec.ts`](../apps/inventory-storybook/tests/pseudo-locale.spec.ts) |
| Page scans        | `@axe-core/playwright` scans every route with the WCAG 2.0, 2.1 and 2.2 A and AA rules. Each page is scanned in all 10 themes (light and dark, each with the Neutral, Herb, Citrus, Tomato and Oat flavors) and at 320 CSS pixels wide, where it also fails if the page scrolls sideways (WCAG 1.4.10). The open mobile menu, and the interactive states below, are scanned in all 10 themes.  | [`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)                                                                                                                                                                          |

The interactive states are every dialog and popover once it's open, the
global search typeahead opened with the keyboard and a suggestion highlighted
with the arrow keys, validation errors from the ingredient quantity, location
and recipe forms, and pages after a saved quantity or ingredient edit. Each
state opens from a fresh browser with the color scheme saved, then switches
flavor on `<html>`, because an open modal makes the footer's flavor buttons
inert.

axe doesn't measure non-text contrast, so in every theme the page scans and
the interactive states also check each visible, enabled field: text inputs,
selects and text areas. A field's boundary, its border or its fill, whichever
contrasts more with the color around it, must reach 3:1 (WCAG 1.4.11). A
borderless input inside a small styled wrapper, such as the header search form
or a tag input, is measured by the wrapper's border. The failure lists each
field with its color, the color around it and the ratio. ui-theme 1.0.4's
control border, `--wm-color-border-strong`, is about 1.4:1, so the app's
`styles.css` sets a 3:1 value for each theme, and the fields the app styles
itself use that token.

axe can't measure text over a gradient either, and only lists it for review.
The "No preview image" placeholder, shown for an item without a picture, puts
its text on a gradient, so in every theme the page scans also hide that text,
screenshot the window and fail if the text color is below 4.5:1 against any
pixel behind it (WCAG 1.4.3). When no placeholder is in the window, the check
scrolls to the first one. The placeholder uses `--wm-color-text-secondary`, as
ui-theme's own `.wm-preview-image-fallback` does, because the muted text color
fell below 4.5:1 on the gradient's darker end.

Five interactive states check the focus indicator: an ingredient checkbox, the
Sort by select, the header search, the selected page tab and the Primary
Neutral Add ingredient button. Each control gets focus from Tab and Shift+Tab.
In every theme, the test screenshots it and the 8 pixels around it with and
without focus, and fails unless at least a 1-pixel ring's worth of pixels
changes by 3:1 (WCAG 2.4.7 and 1.4.11). It also fails when an ancestor that
scrolls or hides its overflow cuts off an edge of the outline. ui-theme 1.0.4
removes the browser's outline from bare inputs
([wintermuted/wintermuted-ui#238](https://github.com/wintermuted/wintermuted-ui/issues/238))
and gives `.btn` none outside forced colors
([wintermuted/wintermuted-ui#220](https://github.com/wintermuted/wintermuted-ui/issues/220)),
so the app's `styles.css` gives checkboxes, radio buttons, selects and `.btn`
a 2-pixel accent outline on `:focus-visible`. The tab strips that scroll
sideways pad their edges so they don't clip it.

Three interactive states hover a control and keep the pointer on it while
every theme is scanned, so axe checks the text on its hover fill (WCAG 1.4.3):
a shopping suggestion's Add button, a meal time's label on the meal plan, and
the Primary Connect and sync button in Settings. ui-theme 1.0.4 lightens a
hovered Primary button by mixing its fill with white, which leaves the accent
text below 4.5:1 in every dark theme, so the app's `styles.css` mixes it with
the page background instead, as wintermuted-ui main does.

The page tabs on My Recipes and Cookbooks, the meal plan sidebar tabs, the
add ingredient tabs and the recipe and ingredient group tabs follow the
WAI-ARIA tabs pattern with automatic activation. Only the selected tab is in
the Tab order, and Tab moves on into its panel. Left and Right move to
the previous and next tab, swapped in right-to-left languages, Home and End
move to the first and last, and `aria-controls` names only panels on the page.
The meal plan sidebar's two tabs stack when the sidebar is too narrow for both
labels, so Up and Down move between them too.
[`tabs.spec.ts`](../apps/inventory-web-e2e/src/tabs.spec.ts) presses those keys
in each of the six tab lists, and in `en-Arab` on the My Recipes page tabs and
both group tab lists. When the arrow keys move to a group tab that's partly
outside its scrolling strip, the strip scrolls it into view. The spec checks
that too, and that Tab from a group tab lands in its panel.

The search typeahead follows the WAI-ARIA combobox pattern with a listbox
popup. No suggestion is highlighted until an arrow key is pressed. The arrow
keys move through the suggestions in the order shown and scroll to the
highlighted one, Enter opens it, and Enter with nothing highlighted submits
the search. A Playwright flow test in
[`inventory.spec.ts`](../apps/inventory-web-e2e/src/inventory.spec.ts) checks
that order, the highlight's outline and Enter.

On Discovery, the rows of recipes and ingredients scroll sideways, with a
scrollbar, only in windows wider than 44rem. In narrower windows the cards wrap
(WCAG 1.4.10 Reflow). Chromium doesn't scroll a newly focused element that
already partly shows, so when a card takes keyboard focus while part of it is
outside its row or the window, the page scrolls the whole card into view.
Tests in [`mobile-ux.spec.ts`](../apps/inventory-web-e2e/src/mobile-ux.spec.ts)
and [`inventory.spec.ts`](../apps/inventory-web-e2e/src/inventory.spec.ts)
check the wrapping at 320 CSS pixels in English and both pseudo-locales, and
Tab through every card at 320 and 1280 CSS pixels.

Every page names itself in the browser tab (WCAG 2.4.2 Page Titled): the
page's name and then the app's, such as "Meal plan | Inventory", or, on a page
that shows one item, the item's name, its section and the app's, such as
"Chinese Vegetable Fried Rice | Recipes | Inventory". `PageHeader` sets the
title from its heading, or from its `documentTitle` and `documentSection` when
the heading is markup, and not-found pages set it with `DocumentTitle`. Each
route's title is in [`routes.ts`](../apps/inventory-web-e2e/src/routes.ts), and
[`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
checks it on every route and as the reader moves from a list page to a detail
page and back.

Every modal is a native `<dialog>` opened with `showModal()`. Focus moves into
it when it opens, Tab can't reach the page behind it, Escape closes it, and
focus goes back to the control that opened it. The cookbook and meal plan
dialogs share a `ModalDialog` component that does this, and
[`dialogs.spec.ts`](../apps/inventory-web-e2e/src/dialogs.spec.ts) checks each
one's keyboard path.

The ingredient, tool and leftovers dialogs scroll their form under a bar of
Cancel and Add or Save buttons that sticks to the dialog's bottom. Each form's
`scroll-padding-block-end` is as tall as the bar, one row or two stacked, so a
focused field scrolls clear of it (WCAG 2.4.11 Focus Not Obscured). The hidden
radio buttons in the quantity type and remaining-as choices are as tall as their
option, so focusing one scrolls the whole option into view. In windows 480 CSS
pixels tall or shorter, such as 400% zoom or a phone held sideways, the whole
dialog scrolls instead, and the bar follows the fields, so the ingredient
catalog isn't cut off (WCAG 1.4.10 Reflow). Tests in
[`dialogs.spec.ts`](../apps/inventory-web-e2e/src/dialogs.spec.ts) press Tab
through each add and edit dialog at 640 × 450, 915 × 412, 320 × 256, 375 × 667
and 800 × 600 and fail if anything covers a focused field, and check that the
catalog isn't cut off at 320 × 256 in English and both pseudo-locales.

In windows wider than 760 CSS pixels, the footer is fixed to the bottom of the
window. It wraps to more lines in narrow windows, long languages and large
text, so `AppShell` measures it. The page's `scroll-padding-block-end` and the
main region's bottom padding follow its height, so a focused element scrolls
clear of it (WCAG 2.4.11 Focus Not Obscured). The desktop meal plan, which
locks the page's scroll and fills the window, stops at that padding too.
Chromium doesn't scroll a newly
focused element that already shows 32 pixels, so `AppShell` also scrolls a
tall field, such as a recipe's instructions, out from under the footer. A test in
[`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
presses Tab through every page at 1280 × 720, where the footer is one line,
and at 800 × 600, where it wraps. It fails if the footer overlaps any focused
element.

The header sticks to the top of the window at every width, and it wraps to
more rows in narrow windows and long languages. `AppShell` measures it the
same way, and the page's `scroll-padding-block-start` follows its height, so
an element that Shift+Tab or a link scrolls to stops below the header. For the
same Chromium reason, `AppShell` also scrolls a newly focused element that the
header still overlaps out from under it, except in dialogs and the menu
panel, which sit above the header. A test in
[`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
presses Shift+Tab from the footer to the header on every page at 375 × 667 and
800 × 600, and fails if the header overlaps any focused element.

The footer's flavor buttons mark the selected flavor with a check mark and a
bold label, not only with color (WCAG 1.4.1 Use of Color). The check stays in
narrow windows, where the labels are hidden. A test in
[`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
checks, in all 10 themes at 1280 and 320 CSS pixels, that only the selected
flavor shows the check and that the check contrasts 3:1 with its button.

The quantity type and "enter remaining as" options in an ingredient's quantity
dialog, and the quantity type options in the shopping list's purchase quantity
dialog, mark the checked option with a 2 pixel ring in the flavor's accent, not
only with a fill and hue close to the group's own (WCAG 1.4.11 Non-text
Contrast). In forced colors the ring is drawn in the system highlight color and
the other options lose their borders. Tests in
[`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
check, in all 10 themes and in forced colors, that the ring contrasts 3:1 with
the group, with the option's own fill and with an unchecked option's border.

In windows wider than 760 CSS pixels, the top bar shows the brand, the
navigation, the search and the settings button on one row when they fit. When
they don't, in a narrower window or a longer language, the search and settings
move to the next row together, at their full size, as the navigation does if
it doesn't fit beside the brand, so nothing runs past the window, lies under
another item or is cut off (WCAG 1.4.10 Reflow). In narrower windows the
navigation moves into the menu. A test in
[`pseudo-locale.spec.ts`](../apps/inventory-web-e2e/src/pseudo-locale.spec.ts)
checks every width from 320 to 1280 CSS pixels in English and both
pseudo-locales.

In windows 480 CSS pixels tall or shorter, such as a phone in landscape or a
desktop at 200% zoom, the top bar and footer scroll with the page instead of
staying on screen, where together they took up to half the view (WCAG 1.4.10
Reflow). The page's scroll padding goes back to the browser's default there,
and the meal plan scrolls with the page, with its sidebar under the calendar,
as it does in narrow windows. A test in
[`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
loads every page at 915 × 412 and 640 × 450 and fails if the top bar or footer
stays over the content once the main region is scrolled to the top of the
window. Another checks that the meal plan's calendar gets at least half of a
915 × 412 and a 1280 × 450 window.

In windows 760 CSS pixels wide or narrower, the meal plan shows the week as a
list of days, each with its breakfast, lunch and dinner stacked and named,
instead of seven columns that scroll sideways (WCAG 1.4.10 Reflow). Tests in
[`inventory.spec.ts`](../apps/inventory-web-e2e/src/inventory.spec.ts) check at
320 CSS pixels, in English and both pseudo-locales, that neither the page nor
anything in it scrolls sideways, and plan, move and remove a meal there with
the keyboard.

The meal plan sidebar's tab labels, section headings and meal idea titles wrap
instead of ending in an ellipsis, and its two tabs stack when the sidebar is
too narrow for both labels. A test in
[`inventory.spec.ts`](../apps/inventory-web-e2e/src/inventory.spec.ts) checks,
in English and both pseudo-locales at 1280 and 320 CSS pixels, that none of
them is cut off.

The Edit cookbook dialog's fields share one column that can shrink to the
dialog's width, and a chapter's recipe moves its page field and move buttons
under its title when they don't fit beside it, so the dialog doesn't scroll
sideways at 320 CSS pixels (WCAG 1.4.10 Reflow). A test in
[`dialogs.spec.ts`](../apps/inventory-web-e2e/src/dialogs.spec.ts) checks, in
English and both pseudo-locales, that nothing in the dialog scrolls sideways
and no control runs past its edge or overlaps another, and then picks a recipe
and fills in its page.

Inventory has no sign-in, so every page is reachable without one. Pages for
records with generated IDs, such as an ingredient or a location, are reached by
following links from the seeded starter catalog.

The shared lint config is a byte-identical copy of the corpo copy. Keep it that
way: put repo-specific `settings.jsx-a11y` and rule options in `.oxlintrc.json`.
`.oxlintrc.json` doesn't override any of the shared rules, and Nx includes the
shared file in the lint cache inputs.

CI runs the lint and Storybook checks through `nx affected -t lint test` in the
`validate` job, and the page scans through `nx e2e @inventory/inventory-web-e2e`
in the `e2e` job ([`ci.yml`](../.github/workflows/ci.yml)).

## Run the checks locally

From the repository root:

```powershell
npm run lint                            # Static lint, every project
npm run storybook:test                  # Storybook tests, including every story's a11y check
npx nx e2e @inventory/inventory-web-e2e # Page scans and the other end-to-end tests
```

To run only the a11y tests, pass a file filter to Playwright:

```powershell
npx playwright test --config apps/inventory-storybook/playwright.config.ts accessibility --project chromium
npx playwright test --config apps/inventory-web-e2e/playwright.config.ts accessibility
```

The page scans start the Vite preview server, which needs a build. To reuse a
server you already started, set `BASE_URL`, for example
`$env:BASE_URL = 'http://localhost:4300'`. Add `--grep "settings page"` to scan
one page.

A failing page scan lists each axe rule with its impact, the element's selector
and the reason, for each theme. In Storybook, the Accessibility panel shows the
same axe results for the story and theme you're looking at.

## What isn't covered

Automated checks find only part of what WCAG 2.2 AA asks for. These still need
a person:

- Keyboard-only use: focus order, visible focus, no keyboard traps, and that
  every action works without a pointer.
- Screen readers: that names, roles, states and live announcements make sense
  in context.
- 200% zoom and text spacing, and reflow beyond the 320 px scan.
- Reduced motion, and animations or timeouts.
- Content: link and button text, headings, error messages and instructions that
  make sense.
- Contrast of states the scans don't reach, such as hover, pressed, disabled
  and error states, and focus on controls other than the five checked.

## Known gaps

- Validation the browser handles itself, such as a missing required field or
  a number below its `min`, shows a native message the scans can't see. The
  scans reach only the errors the app renders.
- The interactive states are scanned at desktop width only, not at 320 CSS
  pixels.
- The page scans run only the WCAG rules, not axe's best-practice rules such as
  `region` and `heading-order`.
- The Storybook theme check runs at desktop size only, and both Storybook
  checks use the addon's defaults, which turn off the `region` rule because
  stories render outside the app's landmarks.
- The static lint checks only JSX. It can't see props passed through wrapper
  components unless the wrappers are mapped in `settings.jsx-a11y`.
- No manual audit of the checks above has been done yet.
