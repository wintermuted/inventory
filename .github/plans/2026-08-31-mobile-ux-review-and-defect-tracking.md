# Mobile UX review and defect filing plan

## Problem

Review the currently deployed Inventory app on mobile web browsers, focusing on navigation and day-to-day usage flows. Produce a defect report with screenshots for each reproducible UX issue, then file corresponding GitHub tickets and add them to the appropriate GitHub Project for `wintermuted/inventory`.

## Proposed approach

Use the deployed production app at <https://wintermuted.github.io/inventory/> as the test target. Capture screenshots into the session workspace so they are not committed to the repository, then reference those screenshots from the defect report. File one GitHub issue per actionable defect, with reproduction steps, expected and actual behavior, affected viewport/browser, severity, and screenshot evidence.

## Audit scope

- Mobile navigation and route discovery:
  - App shell/header behavior at narrow widths.
  - Bottom/top navigation discoverability and tap target sizing.
  - Route transitions, back behavior, deep links, and reload behavior on GitHub Pages.
- Core mobile usage flows:
  - Inventory ingredient management.
  - Tool management.
  - Recipe discovery and cookability review.
  - Recipe/detail interactions, books/tags if exposed in the deployed app.
  - Meal planning and leftover workflows if reachable from production navigation.
- Mobile UX quality checks:
  - Horizontal overflow and clipped content.
  - Forms, modals, drawers, and action buttons on small screens.
  - Keyboard interaction and focus visibility.
  - Empty/loading/error states.
  - PWA install/offline affordances only where visible to users during normal mobile usage.

## Device/browser coverage

Primary coverage will use browser automation with mobile viewports:

- iPhone-sized small viewport, including a narrow Safari-like profile.
- Modern Android phone viewport with Chrome-like behavior.
- Extra-small width stress pass to catch wrapping and overflow defects.
- Landscape spot-check for navigation and modal/form usability.

If local browser tooling cannot accurately emulate a specific mobile browser behavior, note that limitation in the report and keep the filed ticket scoped to reproducible viewport/browser evidence.

## Defect report format

Create a session artifact report alongside the screenshots, for example:

- `files/mobile-ux-review/report.md`
- `files/mobile-ux-review/screenshots/<defect-id>.png`

Each defect entry will include:

- Stable defect ID and short title.
- Affected route/flow.
- Browser profile and viewport.
- Severity and user impact.
- Reproduction steps.
- Expected behavior.
- Actual behavior.
- Screenshot links.
- Suggested acceptance criteria for the corresponding GitHub issue.
- GitHub issue URL after filing.

## GitHub issue/project filing

- File one GitHub issue per confirmed, actionable defect in `wintermuted/inventory`.
- Use concise defect titles, for example `fix(mobile): prevent navigation overflow on recipe detail`.
- Include screenshots by attaching or linking the session artifacts where supported.
- Add consistent labels if available, such as `bug`, `ux`, `mobile`, or closest existing equivalents.
- File repository issues first.
- Because the current GitHub token is missing `read:project`, document the exact project-add steps or commands needed after the token is refreshed or a project URL/number is supplied.

## Validation and completeness checks

- Confirm the deployed URL loads and is the production GitHub Pages URL.
- Traverse every reachable mobile navigation destination at least once.
- Exercise create/edit/delete style interactions only when they operate against local IndexedDB and do not affect shared production data.
- Clear or isolate browser storage between scenarios when needed so defects are reproducible.
- Revisit each defect after capture to confirm it is still reproducible and not a transient loading state.
- Ensure the final report has screenshot evidence for every filed issue.
- Record the report as a session artifact and the deployed app as a reference.

## Audit findings

The production audit was run on August 31, 2026 against
<https://wintermuted.github.io/inventory/> using Chromium with touch enabled at
375 x 667 and 320 x 568 CSS-pixel viewports. All eight primary destinations were
visited. The following defects were reproduced.

### MUX-001: Primary navigation hides destinations without an affordance

**Severity:** High

**Issue:** [#51](https://github.com/wintermuted/inventory/issues/51)

At 375 CSS pixels wide, the primary navigation is 351 pixels wide but its
contents are 697 pixels wide. The row is horizontally scrollable, but it has no
visible scrollbar, fade, overflow indicator, or menu control. The initial view
cuts off Meal plan and completely hides Ingredients, Tools, Locations, and
Settings. Users must discover an unsignaled horizontal swipe to reach most
destinations.

![Primary navigation cuts off Meal plan and hides later destinations](./assets/2026-08-31-mobile-ux/navigation-hidden-destinations.png)

_After ([#54](https://github.com/wintermuted/inventory/pull/54)):_

![All eight destinations listed in a right-side hamburger menu](./assets/2026-08-31-mobile-ux/after/navigation-hidden-destinations.png)

**Acceptance criteria:**

- Every primary destination is discoverable without relying on an unsignaled
  horizontal gesture.
- The current destination remains visible.
- Navigation works at widths down to 320 CSS pixels without clipped labels.
- Playwright covers the navigation at 320 and 375 CSS pixels.

**Resolution:** Below 760 CSS pixels the inline navigation bar is replaced by a
hamburger toggle on the right of the header. Opening it reveals a full-height
slide-in panel that lists every destination as a vertical list with icons and
count badges. The menu closes on navigation, on Escape, and on scrim click, and
focus returns to the toggle.

### MUX-002: Fixed theme footer obscures page content

**Severity:** Critical

**Issue:** [#46](https://github.com/wintermuted/inventory/issues/46)

The fixed footer is 182 CSS pixels tall on both tested mobile viewports. At
320 x 568 it consumes 32% of the screen and overlays the Discover metrics. The
main element reserves only 144 pixels of bottom padding, so content can remain
covered even at the end of the page. The same overlap was reproduced on
Ingredients, recipe detail, and Meal plan.

![Fixed theme footer covers the lower Discover metric](./assets/2026-08-31-mobile-ux/fixed-footer-obscures-content.png)

_After ([#55](https://github.com/wintermuted/inventory/pull/55)):_

![Theme footer sits below page content in the static flow](./assets/2026-08-31-mobile-ux/after/fixed-footer-obscures-content.png)

**Acceptance criteria:**

- The footer does not cover main content at any scroll position.
- Mobile users retain enough vertical space to complete the primary task.
- The final main-content element can scroll fully above the footer.
- Playwright asserts non-overlap at 320 x 568 and 375 x 667.

### MUX-003: Route changes preserve the previous scroll offset

**Severity:** High

**Issue:** [#47](https://github.com/wintermuted/inventory/issues/47)

Opening the first recipe requires scrolling the recipe list. After selecting
Butter-Fried Eggs, the detail route retains that list offset and lands in the
middle of Recipe details. The recipe title, status, image, and page actions are
above the viewport. Navigating from that detail to Meal plan similarly lands in
the middle of the calendar rather than at the page heading.

![Recipe detail opens at Cook time instead of the page heading](./assets/2026-08-31-mobile-ux/route-scroll-position-preserved.png)

_After ([#56](https://github.com/wintermuted/inventory/pull/56)):_

![Navigating from a scrolled page lands at the top of the new route](./assets/2026-08-31-mobile-ux/after/route-scroll-position-preserved.png)

**Acceptance criteria:**

- Navigating to a new primary route or detail page starts at its intended top
  position.
- Browser Back restores the prior route's scroll position where appropriate.
- Playwright covers list-to-detail and primary-navigation transitions from a
  scrolled page.

### MUX-004: Recipe section tabs are clipped on mobile

**Severity:** Medium

**Issue:** [#49](https://github.com/wintermuted/inventory/issues/49)

The Recipes tab row extends beyond the viewport. Only Ready to cook and All
recipes are fully visible at 375 CSS pixels; Favorites is clipped and Cookbooks
and Cookbook library are hidden. Like the primary navigation, the row provides
no visible indication that more sections are available by horizontal swipe.

![Recipe tabs clip Favorites and hide cookbook sections](./assets/2026-08-31-mobile-ux/recipe-tabs-clipped.png)

_After ([#57](https://github.com/wintermuted/inventory/pull/57)):_

![Every recipe section tab wraps and stays fully visible at 320 CSS pixels](./assets/2026-08-31-mobile-ux/after/recipe-tabs-clipped.png)

**Acceptance criteria:**

- All recipe sections are discoverable at 320 CSS pixels.
- If horizontal scrolling remains, the UI visibly communicates overflow and
  keeps the selected tab in view.
- Tab labels and counts are not clipped.
- Playwright covers keyboard and touch navigation through every tab.

### MUX-005: Add leftovers dialog hides all completion actions below the fold

**Severity:** High

**Issue:** [#48](https://github.com/wintermuted/inventory/issues/48)

The Add leftovers dialog exceeds a 375 x 667 viewport. Its initial state shows
fields only through Cooked on and part of Eat by; no submit, cancel, close, or
other completion action is visible. A mobile user must infer that the dialog
itself scrolls before they can complete or dismiss the workflow.

![Add leftovers dialog has no visible completion or dismissal action](./assets/2026-08-31-mobile-ux/leftovers-dialog-actions-below-fold.png)

_After ([#58](https://github.com/wintermuted/inventory/pull/58)):_

![Cancel and Add leftovers stay pinned to an opaque sticky bar](./assets/2026-08-31-mobile-ux/after/leftovers-dialog-actions-below-fold.png)

**Acceptance criteria:**

- The dialog exposes an immediately visible close or cancel action.
- Primary and secondary actions remain reachable and visible while the form
  scrolls.
- Focus and background scroll are contained within the dialog.
- Playwright covers opening, completing, and dismissing the dialog at
  320 x 568 and 375 x 667.

### MUX-006: Frequently used mobile controls have undersized touch targets

**Severity:** Medium

**Issue:** [#50](https://github.com/wintermuted/inventory/issues/50)

The production measurement found primary navigation links at 32-39 CSS pixels
tall, view toggles at 42 x 30, and ingredient image/quantity edit actions at
32 x 32. These controls are used repeatedly and are difficult to target
reliably on a touch screen, especially when placed adjacent to one another.

![Ingredient card edit actions provide only 32 x 32 CSS-pixel targets](./assets/2026-08-31-mobile-ux/undersized-touch-actions.png)

_After ([#59](https://github.com/wintermuted/inventory/pull/59)):_

![Ingredient card actions meet the 44 CSS-pixel minimum target size](./assets/2026-08-31-mobile-ux/after/undersized-touch-actions.png)

**Acceptance criteria:**

- Frequently used touch controls provide at least a 44 x 44 CSS-pixel hit area
  without enlarging icons unnecessarily.
- Adjacent actions have enough separation to prevent accidental activation.
- Playwright verifies computed hit areas for primary navigation, view toggles,
  and card actions at a mobile viewport.

## GitHub Project follow-up

All six issues are tracked in
<https://github.com/users/wintermuted/projects/4>. Adding them required
authorizing project scopes on the GitHub CLI token first:

```powershell
gh auth refresh -h github.com -s read:project,project
$issues = 46, 47, 48, 49, 50, 51
foreach ($issue in $issues) {
  gh project item-add 4 --owner wintermuted `
    --url "https://github.com/wintermuted/inventory/issues/$issue"
}
```

## Remediation status

All six defects were fixed on stacked branches, each verified by new
Playwright coverage in
[`apps/inventory-web-e2e/src/mobile-ux.spec.ts`](../../apps/inventory-web-e2e/src/mobile-ux.spec.ts)
running under a new `mobile-chromium` (Pixel 5) project. Each fix was confirmed
load-bearing by stashing the change and observing its test fail.

| Defect  | Issue                                                     | Pull request                                            | Branch                        |
| ------- | --------------------------------------------------------- | ------------------------------------------------------- | ----------------------------- |
| MUX-001 | [#51](https://github.com/wintermuted/inventory/issues/51) | [#54](https://github.com/wintermuted/inventory/pull/54) | `fix/mobile-nav-destinations` |
| MUX-002 | [#46](https://github.com/wintermuted/inventory/issues/46) | [#55](https://github.com/wintermuted/inventory/pull/55) | `fix/mobile-footer-overlap`   |
| MUX-003 | [#47](https://github.com/wintermuted/inventory/issues/47) | [#56](https://github.com/wintermuted/inventory/pull/56) | `fix/mobile-scroll-reset`     |
| MUX-004 | [#49](https://github.com/wintermuted/inventory/issues/49) | [#57](https://github.com/wintermuted/inventory/pull/57) | `fix/mobile-tab-overflow`     |
| MUX-005 | [#48](https://github.com/wintermuted/inventory/issues/48) | [#58](https://github.com/wintermuted/inventory/pull/58) | `fix/mobile-dialog-actions`   |
| MUX-006 | [#50](https://github.com/wintermuted/inventory/issues/50) | [#59](https://github.com/wintermuted/inventory/pull/59) | `fix/mobile-touch-targets`    |

The branches are stacked in that order so the shared Playwright scaffold is not
duplicated; merge them from the top of the table downwards. The full suite
passes at 48 tests, and every project item is set to **In review**.

## Todos

1. [x] Prepare mobile audit workspace and confirm the deployed app target.
2. [x] Map production navigation and reachable mobile routes.
3. [x] Execute mobile navigation and usage flow passes.
4. [x] Capture screenshots and write defect report entries.
5. [x] File GitHub issues for confirmed defects.
6. [x] Add the filed issues to the GitHub project.
7. [x] Record final artifacts and summarize findings.
8. [x] Implement and test a fix for each defect, then raise a pull request.
9. [x] Move each project item to **In review**.

## Decisions

- Use <https://wintermuted.github.io/inventory/> as the deployed production app target.
- File repository issues first, then add them to
  <https://github.com/users/wintermuted/projects/4> once project scopes are authorized.
- Stack the remediation branches rather than branching each from `main`, so the
  shared mobile Playwright project and spec are introduced exactly once.
- Keep inline ingredient name and location links out of the touch-target
  assertion, because WCAG 2.5.8 exempts controls in running text.
