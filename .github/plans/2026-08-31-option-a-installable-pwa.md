# Option A implementation plan: installable Inventory PWA

## Problem and approach

Inventory is already a Vite PWA, but installation is not consistently discoverable
or polished across Windows, macOS, iPhone, and iPad. Complete the existing PWA
rather than introducing a desktop or native wrapper.

The app will remain available at the same web URL. Users will discover installation
through:

- a stable **Install app** link in the application footer;
- a dedicated install card on **Settings**; and
- a new `/download` page with platform-specific instructions.

Chromium browsers will use `beforeinstallprompt`. Safari will show manual guidance.
Installed standalone sessions will show installed status rather than prompting again.

## Confirmed product decisions

- Scope is Option A only; no Tauri, Electron, App Store, `.msi`, or `.dmg` work.
- Windows, macOS, iPhone, and iPad are first-class documented platforms.
- Keep the browser version and current GitHub Pages deployment unchanged.
- Do not add a global banner or another primary-navigation item.
- Do not add dependencies or change IndexedDB.
- Keep PWA runtime logic in `apps/inventory-web`; keep `libs/ui` presentational.
- Defer device-specific iOS launch splash images. The manifest background color and
  touch icon provide an acceptable first release without maintaining a large,
  brittle matrix of launch images.

## Runtime design

### Install-state controller

Add `apps/inventory-web/src/app/install-app.ts` with a typed
`useInstallApp()` hook. Mount it once in `App` so it can capture
`beforeinstallprompt` before the user visits Settings or `/download`.

Expose a small view model:

- `status`: `installed`, `installing`, `prompt-available`, `ios-manual`,
  `mac-safari-manual`, or `browser-manual`;
- `promptInstall()`: invokes the captured prompt once and records the
  `userChoice` result;
- a platform discriminator for rendering guidance.

State rules:

1. Treat `(display-mode: standalone)` or iOS `navigator.standalone` as installed.
2. Capture and retain `beforeinstallprompt`; prevent the browser's default mini
   infobar so Inventory controls when the prompt appears.
3. On `appinstalled`, clear the captured prompt and switch to installed.
4. Clear the deferred prompt after invoking it, whether accepted or dismissed,
   because the event cannot be reused. Prompt acceptance enters `installing`;
   only `appinstalled` or standalone detection confirms installation.
5. Detect iPhone/iPad Safari, including iPadOS desktop user agents
   (`MacIntel` plus touch points), and show Share > Add to Home Screen guidance.
6. Detect desktop Safari and show File > Add to Dock guidance.
7. For other browsers without a captured event, show generic browser-menu guidance.

No install dismissal is persisted because there is no banner. The footer link and
Settings card remain discoverable without interrupting normal use.

### Presentation surfaces

- `AppShell` adds an **Install app** footer link to `/download`. It must remain
  visible at desktop and mobile widths alongside existing theme controls.
- `SettingsPage` receives the install view model and renders an **Install Inventory**
  card before destructive reset controls.
- Add `InstallPage` in `apps/inventory-web/src/app/install-page.tsx`, routed at
  `/download`. It uses the same controller and shows:
  - current install status/action;
  - Windows Chrome/Edge instructions;
  - macOS Safari and Chromium instructions;
  - iPhone/iPad Safari Add to Home Screen steps;
  - a note that local data belongs to that browser/app installation.
- Chromium surfaces render a real **Install Inventory** button only while a
  deferred prompt is available.
- Installed sessions render a non-actionable **Inventory is installed** status.

### Manifest, icons, and iOS shell

Update `apps/inventory-web/vite.config.ts`:

- retain base-path-aware `start_url` and `scope`;
- add a base-path-aware manifest `id`;
- add 192x192 and 512x512 `any` PNG icons;
- add a separate 512x512 `maskable` PNG entry;
- keep the SVG as a scalable fallback;
- add `categories`;
- add base-path-aware shortcuts for Discover, Ingredients, Recipes, and Meal plan;
- keep `display: standalone`; do not add window-controls overlay in this phase.

Add static assets under `apps/inventory-web/public/`:

- `icon-192.png`;
- `icon-512.png`;
- `icon-maskable-512.png`; and
- `apple-touch-icon.png` (180x180).

The maskable artwork must keep the chef mark inside the maskable safe zone. Generate
the PNGs from the existing source SVG without adding a runtime dependency, then
check in only the final small assets.

Update `apps/inventory-web/index.html`:

- link the Apple touch icon;
- add `mobile-web-app-capable` and Apple mobile web app metadata;
- include `viewport-fit=cover`;
- keep the theme color consistent with the manifest.

Update application composition styles for `env(safe-area-inset-*)`, especially the
fixed footer's bottom padding and the main content clearance, so installed iPhone
and iPad sessions do not overlap the home indicator.

## File-level change map

| File or area                                                        | Planned change                                                  |
| ------------------------------------------------------------------- | --------------------------------------------------------------- |
| `apps/inventory-web/public/`                                        | Add raster and maskable app icons                               |
| `apps/inventory-web/vite.config.ts`                                 | Complete the base-path-aware manifest                           |
| `apps/inventory-web/index.html`                                     | Add iOS install metadata and touch icon                         |
| `apps/inventory-web/src/app/install-app.ts`                         | Install-state hook and browser capability detection             |
| `apps/inventory-web/src/app/install-app.spec.ts`                    | Unit tests for state transitions and platform branches          |
| `apps/inventory-web/src/app/install-page.tsx`                       | Platform guidance and install action                            |
| `apps/inventory-web/src/app/app.tsx`                                | Mount controller, route `/download`, add Settings card          |
| `apps/inventory-web/src/app/app.spec.tsx`                           | Settings/download integration coverage                          |
| `apps/inventory-web/src/app/app.module.css` or consuming app styles | Install surfaces and safe-area composition                      |
| `libs/ui/src/lib/ui.tsx`                                            | Stable footer link                                              |
| `libs/ui/src/lib/ui.module.css`                                     | Responsive footer-link layout only                              |
| `libs/ui/src/lib/ui.spec.tsx`                                       | Footer link and route assertion                                 |
| `apps/inventory-web-e2e/src/install.spec.ts`                        | Desktop prompt, installed state, and iOS guidance flows         |
| `README.md`                                                         | User-facing install instructions                                |
| `docs/runtime-and-delivery.md`                                      | Runtime state model, manifest, base-path, and platform behavior |

## Test plan

### Unit and component tests

- Initial standalone display mode produces `installed`.
- iOS `navigator.standalone` also produces `installed`.
- A synthetic `beforeinstallprompt` event produces `prompt-available`.
- Calling the action invokes `prompt()` exactly once and consumes the event.
- `appinstalled` moves state to `installed`.
- iPhone and touch-capable iPadOS user agents select `ios-manual`.
- desktop Safari selects `mac-safari-manual`.
- fallback browsers select `browser-manual`.
- Settings renders the correct card for each supplied status.
- `/download` renders all four platform sections.
- Footer contains `/download` and existing navigation/theme behavior remains intact.

### Playwright behavior

Add a focused `install.spec.ts`:

- dispatch a controlled `beforeinstallprompt`-shaped event, navigate through the
  footer, and verify the Install Inventory action uses it;
- navigate to Settings and verify the same install state is reused;
- emulate an iPhone user agent/viewport and verify Share > Add to Home Screen
  guidance without an install button;
- emulate standalone media state and verify installed status;
- verify the footer link remains usable at desktop and mobile widths.

Playwright cannot validate the native browser prompt itself. It will validate the
application-owned behavior before and after the mocked browser boundary.

### Build artifact checks

After the production build:

- inspect the generated manifest for the configured base path, icon purposes, and
  shortcut URLs;
- confirm the service worker and all icon assets are emitted;
- build once with the default `/` base and once with a repository-style
  `/inventory/` base to catch absolute-path regressions;
- run `git diff --check`.

## Validation commands

Run the smallest relevant existing targets:

```powershell
npx nx test @inventory/ui
npx nx test @inventory/inventory-web
npx nx typecheck @inventory/ui
npx nx typecheck @inventory/inventory-web
npx nx lint @inventory/ui
npx nx lint @inventory/inventory-web
npx nx build @inventory/inventory-web
$env:BASE_PATH='/inventory/'; npx nx build @inventory/inventory-web
npx nx e2e @inventory/inventory-web-e2e
git diff --check
```

No data-access or domain tests are required because this work does not touch
persistence or domain behavior.

## Acceptance criteria

1. The existing web URL still works, including GitHub Pages subpath routing.
2. Windows Chrome/Edge users can initiate installation from Settings or `/download`
   when the browser exposes the install prompt.
3. macOS Safari users see Add to Dock guidance; supported Chromium browsers can use
   their native prompt.
4. iPhone/iPad users see accurate Share > Add to Home Screen guidance.
5. Installed sessions do not offer another install action.
6. Installed apps have crisp, non-cropped taskbar, Dock, and home-screen icons.
7. The fixed footer and content respect iOS safe areas.
8. No new runtime dependency, backend, persistence change, or native wrapper is
   introduced.
9. Unit, build, lint, typecheck, and Playwright validation pass.

## Execution order

1. Add and validate icon assets.
2. Complete manifest and iOS metadata.
3. Implement and unit-test the install-state controller.
4. Add the footer link, Settings card, and `/download` page.
5. Add safe-area and responsive styling.
6. Add Playwright coverage.
7. Update user and architecture documentation.
8. Run the full validation matrix and inspect generated PWA artifacts.
