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

## Todos

1. Prepare mobile audit workspace and confirm the deployed app target.
2. Map production navigation and reachable mobile routes.
3. Execute mobile navigation and usage flow passes.
4. Capture screenshots and write defect report entries.
5. File GitHub issues for confirmed defects.
6. Add filed issues to the selected GitHub Project or document project-add blockers.
7. Record final artifacts and summarize findings.

## Decisions

- Use <https://wintermuted.github.io/inventory/> as the deployed production app target.
- File repository issues first, then document project-add follow-up steps because GitHub Project discovery is blocked by the current token scope.
