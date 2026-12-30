# 0012: Host the web app on a Cloudflare Worker

- Status: Accepted
- Date: 2026-12-29
- Supersedes: None
- Superseded by: None
- Status note: CI deploys `main` to the Worker, and pull requests get Worker Previews. The old address serves its last Pages release, with the moved notice, published on December 30, 2026 ([run 52646798546](https://github.com/wintermuted/inventory/actions/runs/52646798546)), until March 30, 2027, and nothing in the repository publishes to Pages any more ([#260](https://github.com/wintermuted/inventory/issues/260)).

## Context

Google Safe Browsing flags the whole `wintermuted.github.io` host, where
GitHub Pages serves Inventory at `/inventory/`
([wintermuted/corpo#403](https://github.com/wintermuted/corpo/issues/403)).
One flag blocks every app on that host, and all of them share one browser
origin, so their storage isn't separated either. Corpo's accepted
[ADR 0008](https://github.com/wintermuted/corpo/blob/main/docs/adr/0008-host-each-app-on-cloudflare-workers-with-one-shared-deploy-token.md)
moves each wintermuted app to its own Cloudflare Worker at
`https://<repo>.jnyeholt.io/`, deployed by GitHub Actions, and its
[hosting runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md)
gives the steps. The owner made Inventory's move,
[#260](https://github.com/wintermuted/inventory/issues/260), a top priority.

[ADR 0011](0011-retire-azure-deployment.md) named Cloudflare as the intended
web host but left the move as separate work, and no ADR here records it.
Inventory is local-first: readers' data lives in IndexedDB at the app's
origin ([ADR 0001](0001-indexeddb-working-authority.md)), and an installed
copy keeps serving its cached build through an auto-updating service worker.
The readiness Tasks are done: the build works at any address from
`SITE_URL` ([#252](https://github.com/wintermuted/inventory/issues/252)), and
readers can back up all their data and restore it at another address
([#253](https://github.com/wintermuted/inventory/issues/253)).

## Decision

We will serve the web app from a Cloudflare Worker named `inventory` at
`https://inventory.jnyeholt.io/`, following corpo's ADR 0008 and its hosting
runbook.

- The Worker serves static assets only. [`wrangler.jsonc`](../../wrangler.jsonc)
  has no `main` or `build`, serves `apps/inventory-web/dist`, and answers
  unknown paths with `index.html` (`single-page-application`).
  [`_headers`](../../apps/inventory-web/public/_headers) sets the security
  headers, with HSTS for this host only.
- GitHub Actions deploys the site that CI assembled, with the app, the
  Storybook catalog and the WCAG checks badge, from `main` only. The jobs that
  hold the Cloudflare token run only Wrangler: they never install
  dependencies, run the repository's scripts or check out pull request code.
- Pull request previews move to Cloudflare Worker Previews at
  `pr-<number>-inventory.wintermuted.workers.dev`.
- The old address keeps serving its last Pages build, with a notice that the
  app has moved, for 90 days, and is then retired.

## Alternatives considered

- Stay on GitHub Pages: the Safe Browsing flag on `wintermuted.github.io`
  blocks the app there, and its storage would keep sharing one origin with
  every other wintermuted app.
- Corpo's ADR 0008 records the alternatives for every app, such as other
  hosts and per-repository tokens.

## Consequences

- Readers' data doesn't follow them: IndexedDB belongs to the old origin.
  They back up at the old address and restore at the new one, and the old
  address's notice tells them to.
- Installed copies at the old address get the notice through their
  auto-updating service worker. When the old address is retired, a script at
  its old service worker URL clears their caches and unregisters it.
- The deploy token can replace any Worker in the Cloudflare account. Workflow
  changes that use the `cloudflare` environment must keep the runbook's token
  rules: only `main` can read it, and it never runs on `pull_request`.
- The Pages preview staging on `gh-pages` and the `pr-preview/` paths go away
  once previews move to Workers.
- The Inventory API must allow the new origin before Cloud sync can run
  there.
- Wrangler is a root dev dependency, so the lockfile pins the version the
  deploy and preview jobs run, and `npx wrangler dev` serves a local build
  the way the Worker will.
