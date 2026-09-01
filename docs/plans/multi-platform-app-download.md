# Downloadable app for Inventory (Windows, macOS, iPad + iPhone), web still available

## Problem

Users should be able to "download Inventory as an app" and pin/launch it from the
Windows taskbar, macOS Dock, or an iPhone/iPad home screen, while the browser
version at the Pages URL keeps working exactly as it does today.

## Current state (what we can reuse)

- `apps/inventory-web` is already a Vite + React 19 PWA via `vite-plugin-pwa`
  (`registerType: 'autoUpdate'`, `display: 'standalone'`, manifest + service worker).
- The product is local-first: all state lives in IndexedDB via `libs/data-access`,
  with optional sync to `inventory-api`. So a desktop shell needs **no** backend.
- `deploy-pages.yml` already builds the exact web bundle a desktop shell would load.

Gaps today:

- Only one SVG icon (`public/icon.svg`); no PNG sizes, so Windows/macOS install
  surfaces and taskbar/Dock icons look inconsistent.
- No in-app install affordance — users must discover the browser's install button.
- No download page or installer artifacts.
- `main.tsx` uses `BrowserRouter basename={import.meta.env.BASE_URL}`, which matters
  for any shell that loads from `file://` (Electron) — Tauri's custom protocol and the
  PWA path are both fine.

## Approach evaluation

### Option A — PWA install (reuse existing code, no new runtime)

Ship an install prompt + proper icons; users "Install app" from Chrome/Edge on
Windows and macOS and get a real taskbar/Dock entry, own window, offline support.

- Cost: smallest. Manifest/icon polish + one install-prompt component.
- CI: unchanged.
- Coverage: Windows (Chrome/Edge) and macOS (Chrome/Edge). Safari on macOS supports
  Dock installs from Sonoma onward, but the experience is weaker.
- Limits: no signed `.msi`/`.dmg` to hand someone; discoverability depends on the prompt.

### Option B — Tauri v2 wrapper

Rust-based shell that loads the same built web assets, producing `.msi`/`.exe` and
`.dmg`/`.app`.

- Cost: new `apps/inventory-desktop` project, Rust toolchain, `tauri.conf.json`.
- CI: new matrix job (`windows-latest`, `macos-latest`) with Rust caching.
- Bundle: ~5-10 MB; uses the OS webview (WebView2 / WKWebView).
- Limits: Rust in CI; macOS notarization + Windows signing needed to avoid scary
  warnings (unsigned builds are usable but show a Gatekeeper/SmartScreen prompt).

### Option C — Electron wrapper

Most mature, JS-only tooling (`electron-builder`).

- Cost: new project + main/preload process; needs `HashRouter` or a custom protocol
  because it loads from `file://`.
- CI: matrix job, no Rust.
- Bundle: ~120-180 MB per platform; bundles its own Chromium (a second rendering
  engine to keep patched).
- Limits: same signing/notarization story, much larger artifacts.

### iPhone/iPad

Neither Tauri nor Electron ship to iOS/iPadOS through normal CI without an Apple
Developer Program enrollment, Xcode, and App Store review — out of scope unless
explicitly requested. The only realistic path today is the **same PWA from Option
A**: Safari's "Add to Home Screen" installs it with its own icon, launches full-screen
(no browser chrome), and runs the same IndexedDB-backed code. Two iOS-specific gaps
to close:

- iOS Safari does not fire `beforeinstallprompt`, so the install-prompt component
  needs an iOS branch that shows manual "Tap Share → Add to Home Screen" instructions
  instead of a native prompt.
- iOS wants `apple-mobile-web-app-capable`/`apple-mobile-web-app-status-bar-style`
  meta tags and touch icons in `index.html` (beyond what `vite-plugin-pwa` injects
  automatically for other platforms) plus splash-screen images for a polished
  full-screen launch.

### Recommendation

Do **Option A first** as its own shippable increment — it covers Windows, macOS,
iPad, and iPhone from one codebase, reuses 100% of existing code, and is a
prerequisite for looking good in either desktop wrapper. Then, if real downloadable
desktop installers are still wanted, add **Option B (Tauri)** as a thin shell over
the same build for Windows/macOS only. Option C is only preferable if a Node-only CI
toolchain is a hard requirement. Native iOS/iPadOS app-store distribution is not
planned unless separately requested.

The detailed implementation design and acceptance criteria for Option A are in the
[installable PWA plan](../../.github/plans/2026-08-31-option-a-installable-pwa.md).

## Todos

Phase 1 — installable PWA (Option A):

1. `pwa-icons` — Add maskable PNG icons (192, 512) plus an Apple touch icon to
   `apps/inventory-web/public/`, and reference them from the `VitePWA` manifest
   alongside the existing SVG.
2. `pwa-manifest` — Round out the manifest: `id`, `display_override`
   (`window-controls-overlay`/`standalone`), `categories`, and `shortcuts` for the
   main routes so the taskbar/Dock jump list is useful.
3. `install-prompt` — Add an install affordance in `libs/ui` (shell header or a
   dismissible banner): capture `beforeinstallprompt`, show an "Install app" action,
   hide it when already running standalone, and detect iOS Safari (no
   `beforeinstallprompt` support) to show "Tap Share → Add to Home Screen"
   instructions instead. Unit-test the hook that wraps the event and the iOS
   detection branch.
4. `ios-meta` — Add `apple-mobile-web-app-capable`,
   `apple-mobile-web-app-status-bar-style`, and additional apple-touch-icon sizes to
   `apps/inventory-web/index.html` so Add to Home Screen looks correct on iPhone/iPad
   (`vite-plugin-pwa` covers Android/desktop but not all iOS-specific tags).
5. `download-page` — Add a `/download` route in `apps/inventory-web` with separate
   instructions for Windows, macOS, iPad, and iPhone, wired to the same prompt/hook.
6. `e2e-install` — Playwright coverage in `apps/inventory-web-e2e` for the install
   affordance rendering (default + simulated iOS user agent) and dismissal (the
   native prompt itself can't be driven, so assert on our UI state).
7. `docs-pwa` — Update `docs/runtime-and-delivery.md` and the README with install
   instructions for all four platforms.

Phase 2 — native desktop installers, Windows/macOS only (only if we choose Option
B/C after review; no App Store distribution planned for iOS/iPadOS):

8. `desktop-shell` — Add `apps/inventory-desktop` (Tauri v2) that loads the built
   `inventory-web` assets, with an Nx `build` target.
9. `desktop-ci` — Add a release workflow with a `windows-latest` + `macos-latest`
   matrix that uploads `.msi` and `.dmg` artifacts to a GitHub Release.
10. `download-links` — Point the `/download` page's Windows/macOS sections at the
    latest release assets.
11. `docs-desktop` — Document the desktop build, and the signing/notarization gap.

## Notes and open questions

- **Signing**: without an Apple Developer ID and a Windows code-signing cert, native
  installers trigger Gatekeeper/SmartScreen warnings. The PWA path has no such issue.
  Decide whether certs are in scope before starting Phase 2.
- **Update story**: the PWA auto-updates via the existing service worker. A Tauri
  build needs either the updater plugin or manual re-download.
- **Invariants preserved**: no IndexedDB access outside `libs/data-access`, no React or
  browser APIs in `libs/domain`, still local-first and browser-capable.
- **Validation**: `npx nx test @inventory/ui`, `npx nx test @inventory/inventory-web`,
  `npx nx build @inventory/inventory-web`, `npx nx e2e @inventory/inventory-web-e2e`,
  plus typecheck/lint on affected projects.
