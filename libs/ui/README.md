# @inventory/ui

Inventory-specific application shell, routing adapters, theme controls, search,
and presentation composition.

Page headers, breadcrumbs, and preview-image fallback consume the canonical
`@wintermuted/ui-react` exports. Loading and storage-error states compose its
`Alert`, preserving the kitchen loading icon instead of introducing a second
spinner. Their public Inventory APIs, router links, icons, copy, and composition
CSS remain here. The former private staging library has been removed.

The central primitives are styled, not headless. Local composition overrides
preserve header typography, a single breadcrumb separator, preview card/detail
dimensions, and the existing feedback presentation. Theme CSS remains owned by
`@wintermuted/ui-theme`; do not copy it into this library.

## Running unit tests

Run `nx test @inventory/ui` to execute the unit tests via [Vitest](https://vitest.dev/).
