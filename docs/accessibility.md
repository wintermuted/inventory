---
title: 'Accessibility statement'
description: 'How accessible Inventory is, what it checks, what does not work yet and how to report a barrier.'
---

# Accessibility statement for Inventory

[![WCAG 2.2 AA checks](https://img.shields.io/endpoint?url=https%3A%2F%2Finventory.jnyeholt.io%2Fbadges%2Faccessibility.json)](https://github.com/wintermuted/inventory/actions/workflows/ci.yml?query=branch%3Amain)
[![Manual accessibility check: not yet](https://img.shields.io/badge/manual_check-not_yet-6e7781)](#manual-checks)

Inventory should be usable by everyone, including people who use a keyboard, a
screen reader, zoom or reduced motion. This statement says what we check, what
we know doesn't work yet and how to tell us about a barrier.

Last updated: January 1, 2027.

## Target

Inventory aims to meet the
[Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)
at Level AA, following the wintermuted accessibility standard. That means every
Level A and Level AA success criterion, on every page and in every state you
can reach, in every theme: light and dark, each with the Neutral, Herb, Citrus,
Tomato and Oat flavors.

## Conformance status

Inventory hasn't been evaluated against every WCAG 2.2 Level A and AA success
criterion, so we don't claim that it conforms. Its checks are below. Passing
them doesn't mean it conforms.

## Automated checks

These checks run on every pull request and every push to `main`, and any
violation fails the run. The checks badge at the top shows whether the page
scans passed for the build that's live at `https://inventory.jnyeholt.io/`, and
links to
[the latest results](https://github.com/wintermuted/inventory/actions/workflows/ci.yml?query=branch%3Amain),
which list each check.

| Check       | What it covers                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static lint | The standard's 27 jsx-a11y rules, on every `.tsx` file.                                                                                                                                                                                                                                                                                                                                                                   |
| Components  | Every Storybook story, checked with axe's default rules, which include the WCAG 2.2 Level A and AA rules, in all 10 themes on desktop and in the `en-XA` and `en-Arab` pseudo-locales.                                                                                                                                                                                                                                    |
| Pages       | All 31 routes, none of which needs sign-in, checked with axe against the WCAG 2.0, 2.1 and 2.2 Level A and AA rules in all 10 themes, and at 320 CSS pixels wide, where a page also fails if it scrolls sideways. The open mobile menu, every dialog and popover, the search suggestions, validation errors and saved edits are checked in all 10 themes, and this statement in all 10 themes at 1280 and 320 CSS pixels. |

The page scans also check what axe can't measure:

- the contrast of form field borders (WCAG 1.4.11) and of text on the "No
  preview image" gradient (WCAG 1.4.3), in every theme;
- the focus indicator of five controls (WCAG 2.4.7 and 1.4.11), and the text
  on three hovered controls (WCAG 1.4.3);
- that the discovery page's recipe card titles keep 4.5:1 against their cards
  on every frame of a theme switch, not only once it ends (WCAG 1.4.3);
- that the checked option in the ingredient and shopping list quantity dialogs
  stands out by 3:1 (WCAG 1.4.11), and the selected theme flavor by more than
  its color (WCAG 1.4.1);
- that the sticky header, the fixed footer and the dialogs' Cancel and Add bars
  never cover a focused element (WCAG 2.4.11), at several window sizes;
- that a save error in the ingredient, tool and leftovers dialogs shows in full
  above their Cancel and Add bar (WCAG 3.3.1), at several window sizes;
- that every page names itself in the browser tab (WCAG 2.4.2);
- that pages, the top bar, the meal plan and the dialogs reflow without
  scrolling sideways at 320 CSS pixels wide and in short windows (WCAG 1.4.10);
- the keyboard paths through the tabs, the search suggestions, the footer app
  switcher and the dialogs.

Automated checks find only some barriers. They don't check:

- keyboard-only use beyond the paths above: focus order, no keyboard traps, and
  that every action works without a pointer;
- what a screen reader announces: that names, roles, states and live
  announcements make sense in context;
- 200% zoom, text spacing and reduced motion, and reflow at sizes other than
  those above;
- whether link and button text, headings, error messages and instructions make
  sense, only that they exist;
- the contrast of other hover states, of pressed and disabled states, and of
  focus on controls other than the five checked;
- messages the browser shows itself, such as for a missing required field or a
  number below its minimum: the scans reach only the errors the app renders;
- the interactive states at 320 CSS pixels wide: they're scanned at desktop
  width only, and the Storybook theme check runs at desktop size only;
- axe's best-practice rules, such as `region` and `heading-order`: the page
  scans run only the WCAG rules, and the Storybook checks turn `region` off,
  because stories render outside the app's landmarks;
- props passed through wrapper components, which the static lint can't see
  unless the wrappers are mapped in `settings.jsx-a11y`.

## Manual checks

In December 2026, a session went through the manual checklist on all 31 pages
and their states, in Chromium, at desktop width, at the sizes of 200% and 400%
zoom and with a phone emulated. It checked contrast in all 10 themes, and
everything else in light and dark with the Neutral flavor. It's recorded in
[wintermuted/corpo#264](https://github.com/wintermuted/corpo/issues/264#issuecomment-8006161271),
with the 14 issues it opened, all fixed since. That repository is private, so
the link opens only for people with access to it. The session reviewed the
browser's accessibility tree instead of using a screen reader, so it isn't a
whole pass yet: someone still needs to try the main tasks with NVDA and
VoiceOver and on a real phone. It didn't cover operating-system settings such
as forced colors, the confirmation prompts the browser draws, or sync with a
server either.

## Known limitations

None known.

## Tested with

- **Browsers:** Chromium in the automated checks and the session pass.
- **Themes and modes:** light and dark, each with the Neutral, Herb, Citrus,
  Tomato and Oat flavors, and forced colors for the checked options in the
  ingredient and shopping list quantity dialogs.
- **Viewports:** 1280 by 720 CSS pixels and 320 CSS pixels wide; 375 by 667,
  800 by 600, 640 by 450, 915 by 412 and 320 by 256 for the checks that keep
  focus clear of the header, the footer and the dialogs' buttons; and a Pixel 5
  phone for reflow, touch targets and the menu. The session pass used 1280 by
  900, 640 by 450, 320 by 256 and an emulated Pixel 7, upright and sideways.
- **Assistive technology:** none yet. The manual checks will use NVDA with
  Firefox and VoiceOver with Safari.

Inventory relies on HTML, CSS, JavaScript, WAI-ARIA and SVG to work with your
browser and assistive technology.

## Report a barrier

If something in Inventory stops you from using it, please
[open an issue](https://github.com/wintermuted/inventory/issues/new?labels=a11y&title=Accessibility%20barrier%3A%20).
Say what you were trying to do, on which page, and which browser and assistive
technology you use.

We'll add it to Known limitations and track the fix there.

## For contributors

Inventory follows the wintermuted accessibility standard,
`accessibility/STANDARD.md` in
[wintermuted/corpo](https://github.com/wintermuted/corpo), a private repository
whose links open only for people with access to it, and the agent rules that go
with it are in the Accessibility section of [`AGENTS.md`](../AGENTS.md).

### Where the checks are

- **Static lint:** [`.oxlintrc.a11y.json`](../.oxlintrc.a11y.json), extended by
  [`.oxlintrc.json`](../.oxlintrc.json). It turns 27 `jsx-a11y` rules on at
  `error` in every linted project, such as missing labels, alt text, invalid
  ARIA and click handlers without keyboard support.
- **Components:** the Storybook a11y addon runs axe after every story renders,
  with `parameters.a11y.test` set to `error` in
  [`preview.tsx`](../apps/inventory-storybook/.storybook/preview.tsx).
  [`tests/accessibility.spec.ts`](../apps/inventory-storybook/tests/accessibility.spec.ts)
  opens every story and fails if the addon reports a violation or the story
  fails to render, and then switches each story through all 10 themes on
  desktop.
  [`tests/pseudo-locale.spec.ts`](../apps/inventory-storybook/tests/pseudo-locale.spec.ts)
  fails on the addon's violations in `en-XA` and `en-Arab` too.
- **Pages:** [`accessibility.spec.ts`](../apps/inventory-web-e2e/src/accessibility.spec.ts)
  scans every route in [`routes.ts`](../apps/inventory-web-e2e/src/routes.ts)
  with `@axe-core/playwright`, and the states and statement described below.
- **This statement:** the app's build renders this file into
  [`accessibility/index.html`](../apps/inventory-web/accessibility/index.html)
  with
  [`accessibility-statement.ts`](../apps/inventory-web/src/build/accessibility-statement.ts),
  so it's also published at <https://inventory.jnyeholt.io/accessibility/>. The
  app's footer links to this file on GitHub. Update it, and its `Last updated`
  date, in the pull request that changes what the checks cover or fixes or
  finds a barrier.
- **The checks badge:** CI's `e2e` job writes it from the page scans in
  Playwright's JSON report with
  [`scripts/a11y-badge.mjs`](../scripts/a11y-badge.mjs), a copy of the
  standard's badge script that stays unchanged, and fails when it says failing.
  CI's `site` job puts it in the site that run built and scanned, at
  `badges/accessibility.json`, and the `cloudflare` job deploys that site from
  pushes to `main`, at
  <https://inventory.jnyeholt.io/badges/accessibility.json>, so the badge always
  describes the site that's live. The old address,
  <https://wintermuted.github.io/inventory/badges/accessibility.json>, keeps the
  badge of its last GitHub Pages release, which nothing replaces.

### What the checks cover

The page scans run axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules. Each page
is scanned in all 10 themes and at 320 CSS pixels wide, where it also fails if
the page scrolls sideways (WCAG 1.4.10). The open mobile menu and the
interactive states below are scanned in all 10 themes, and this statement's page
in all 10 themes at 1280 and 320 CSS pixels.

The interactive states are every dialog and popover once it's open, the
global search typeahead opened with the keyboard and a suggestion highlighted
with the arrow keys, validation errors from the ingredient quantity, location
and recipe forms, pages after a saved quantity or ingredient edit, and the
review of a backup before it replaces the inventory in Settings. Each
state opens from a fresh browser with the color scheme saved, then switches
flavor on `<html>`, because an open modal makes the footer's flavor buttons
inert.

The old GitHub Pages address's last release shows a notice above every page
that Inventory has moved
([moved-notice.spec.ts](../apps/inventory-web-e2e/src/moved-notice.spec.ts)).
The notice is a complementary landmark outside `main`, scanned in all 10
themes, and fails if it makes the page scroll sideways at 320 CSS pixels. Its
link to Settings moves focus to the Back up and restore section and keeps it in
view, so a keyboard or screen reader user lands where the link says.

Switching theme fades text colors for 0.2 seconds, so before each scan the
test jumps every fade to its end, and repeats until none is left. A link that
takes its color from its parent also fades it itself, and when the parent's
fade is jumped to its end, the link starts a new fade from wherever it had got
to. The scans see only the final colors, so on the discovery page a separate
check switches to dark and back and records, on every frame until the fades
end, the contrast of each recipe card's title against its card. It fails below
4.5:1 (WCAG 1.4.3). A card's fill switches at once, and the titles used to
inherit their color through that second fade, which left them dark on a dark
card for about a fifth of a second. They now switch with the card.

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

On Discovery, the recipe and ingredient cards wrap into as many columns as fit
the window, so they never scroll sideways, at any width or zoom (WCAG 1.4.10
Reflow). Chromium doesn't scroll a newly focused element that already partly
shows, so when a card takes keyboard focus while part of it is outside the
window, the page scrolls the whole card into view. Tests in
[`mobile-ux.spec.ts`](../apps/inventory-web-e2e/src/mobile-ux.spec.ts)
and [`inventory.spec.ts`](../apps/inventory-web-e2e/src/inventory.spec.ts)
check the wrapping at 320 CSS pixels in English and both pseudo-locales, and
Tab through every card at 320 and 1280 CSS pixels. The pseudo-locale page
check fails any container that holds the page's main content and scrolls
sideways.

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

A save error appears at the end of the dialog's form, under the bar. When it
appears, `revealDialogError` scrolls the form to its end, so the error shows
just above the bar, or scrolls it into view where the whole dialog scrolls
(WCAG 3.3.1 Error Identification). The error stays outside the bar, so the bar
keeps the height that the form's `scroll-padding-block-end` allows for. Tests in
`dialogs.spec.ts` make a save fail in each add and edit dialog with a preview
image URL that isn't HTTP or HTTPS, at 1280 × 800, 393 × 851, 640 × 450 and
320 × 256, and fail if anything covers part of the error.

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

The meal plan's ideas don't use `content-visibility: auto`. With it, Chromium
laid out an idea it hadn't drawn yet at a placeholder height, so when focus
moved to an idea, the ideas around it grew a frame later and could push the
focused one under the footer or out of the sidebar's view. Another test there
moves focus to the last idea and fails if any idea changes height or the
focused one doesn't show in full.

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

The footer app switcher's button and navigation use the same translated
accessible label. A flow test in
[`inventory.spec.ts`](../apps/inventory-web-e2e/src/inventory.spec.ts) opens it
with Enter from the footer button, checks the current app list, dismisses it
with Escape and verifies that focus returns to the button.
[`mobile-ux.spec.ts`](../apps/inventory-web-e2e/src/mobile-ux.spec.ts) opens the
switcher and its app list at 320 CSS pixels, and
[`pseudo-locale.spec.ts`](../apps/inventory-web-e2e/src/pseudo-locale.spec.ts)
checks the translated label, accessible names and app list in `en-XA` and
`en-Arab`.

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

### Run the checks locally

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
