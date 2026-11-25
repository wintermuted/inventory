# @inventory/ui

Inventory-specific application shell, routing adapters, theme controls, search,
and presentation composition.

Page headers, breadcrumbs, preview-image fallback, and loading/error states
delegate to the private [`@inventory/ui-staging`](../ui-staging/README.md)
library. Their public Inventory APIs, route behavior, icons, copy, and CSS
remain here. The staging library does not depend on this one.

## Running unit tests

Run `nx test @inventory/ui` to execute the unit tests via [Vitest](https://vitest.dev/).
