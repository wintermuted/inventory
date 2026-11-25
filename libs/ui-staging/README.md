# @inventory/ui-staging

Private, source-only staging area for components destined for
`wintermuted/wintermuted-ui`. Nothing here is published or transferred yet.
This is an npm workspace and Nx library, not a second design system.

## Boundary

Production code depends only on React and local modules. Do not import
Inventory domain records, persistence, routing, icon libraries, application
copy, theme preferences, or application styles. Keep those in consumer adapters.
The boundary regression checks implementation imports.

The components are headless: semantic markup and behavior live here; classes,
icons, labels, links, and recovery content come from the consumer. Inventory
continues to consume `@wintermuted/ui-theme` and retains its existing composition
CSS. No shared-theme styles or tokens have been copied.

## Staged components

| Component      | Consumer-owned inputs                                     | Inventory adapter                                                                 |
| -------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `PageHeader`   | Title, description, optional icon/action, class slots     | `libs/ui/src/lib/ui.tsx` resolves navigation icons                                |
| `Breadcrumbs`  | Stable item IDs, labels, hrefs, optional link renderer    | `libs/ui/src/lib/ui.tsx` maps existing trails to React Router links               |
| `PreviewImage` | URL, alternative text, labeled fallback content/classes   | `libs/ui/src/lib/ui.tsx` supplies kitchen icons and card/detail sizing            |
| `LoadingState` | Message, optional icon and class                          | `libs/ui/src/lib/ui.tsx` supplies kitchen loading copy                            |
| `ErrorState`   | Title, message, recovery content and class                | `libs/ui/src/lib/ui.tsx` supplies storage-specific recovery copy                  |
| `FilterPanel`  | Search/controls/summary slots, labels, icons, class slots | `libs/feature-inventory/src/lib/filter-panel.tsx` supplies responsive composition |

`PreviewImage` renders a labeled fallback when its URL is missing or loading
fails. Changing the URL resets failure state and attempts the new image.
`Breadcrumbs` uses native anchors by default; a `renderLink` callback adapts it
to any router. Icons supplied by consumers should be decorative
(`aria-hidden="true"`) unless they convey additional information.

`FilterPanel` is a **responsive disclosure, not a modal dialog**. Its controls
remain mounted so input state survives dismissal. Consumer CSS must show the
controls inline and hide the toggle/scrim/close header on desktop, then hide
`controls` and show `controlsOpen` plus the toggle on mobile. Closing by button,
scrim, or Escape restores toggle focus. It does not trap focus or lock scrolling.
Do not use it as a modal without a separate accessibility design.

```tsx
import { Breadcrumbs, PreviewImage } from '@inventory/ui-staging';

<Breadcrumbs
  label="Navigation trail"
  items={[
    { id: 'documents', label: 'Documents', href: '/documents' },
    { id: 'current-document', label: 'Notes' },
  ]}
/>;

<PreviewImage
  src={document.coverUrl}
  alt="Document cover"
  fallbackLabel="Cover unavailable"
  fallback={<span>No cover available</span>}
/>;
```

## Validation and transfer

Run `npx nx test @inventory/ui-staging` for component and boundary regressions.
The UI and feature tests exercise the adapters; Playwright covers breadcrumb
navigation, failed-image fallback, and responsive filter dismissal.

Before a separate transfer action, compare the destination's current
`@wintermuted/ui-react` exports. Reuse existing equivalents rather than adding
duplicates. Integrate necessary shared presentation into the canonical theme
package there; do not move Inventory composition CSS. Confirm destination
React compatibility, add destination tests/examples, and then replace local
adapters with published imports after release. Keep public Inventory APIs
unchanged during that migration.

The app shell, route configuration, theme-flavor controls, fuzzy search/typeahead,
recipe-specific filters, quantity fields, and domain workflows remain local.
They are not claimed to be transferable.
