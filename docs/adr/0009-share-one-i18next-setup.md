# 0009: Share one i18next setup across the web app and UI libraries

- Status: Proposed
- Date: 2026-12-21
- Supersedes: None
- Superseded by: None

## Context

Inventory's web app had no internationalization: every message was written
in English in JSX, dates and amounts used the browser's default locale, sorting
used bare `localeCompare`, and validation returned English sentences. The
wintermuted internationalization standard (`i18n/STANDARD.md` in
wintermuted/corpo) asks every app to be ready to translate: i18next with
react-i18next and the browser language detector, typed keys, plural keys,
`Intl` formatting with the active locale, logical CSS, error codes from APIs,
and checks that fail CI on hard-coded text, missing keys and pages that break
in a pseudo-locale.

The text lives in four Nx projects: the app and the `ui`,
`feature-inventory` and `feature-recipes` libraries. Libraries can't import
the app, and each project is type-checked on its own through TypeScript
project references.

## Decision

- Add i18next, react-i18next and i18next-browser-languagedetector as runtime
  dependencies.
- Add a `libs/i18n` library (`@inventory/i18n`, tag `type:i18n`) that owns
  the shared setup: `setupI18n`, `chooseLanguage`, `syncDocumentLanguage`,
  `useFormatters` and `createFormatters`, `Translation<T>`, and the corpo
  pseudo-locale generator. It depends on no other workspace library. UI,
  feature and app projects may depend on it.
- Use one i18next namespace, `translation`. Each UI library owns the English
  messages under one top-level key (`ui`, `inventory`, `recipes`) as a
  TypeScript module it exports; the app owns `app` and composes the catalog in
  `apps/inventory-web/src/i18n/`. Each project declares `CustomTypeOptions` for
  its own keys, and the app declares the full catalog.
- Initialize i18next once, in `apps/inventory-web/src/i18n/config.ts`. Unit
  tests and Storybook initialize it with the English messages of the
  libraries they render.
- Validators return codes with their values as data, not English. The sync
  API sends them in `details.errors`, and the UI turns codes into catalog
  messages.

## Consequences

- Adding a language means adding a catalog to `resources` in the app config.
  Production builds ship only real catalogs; development, test and `e2e`
  builds add the `en-XA` and `en-Arab` pseudo-locales.
- A feature library's keys are type-checked against its own messages, and the
  app's catalog check covers every key the app and the libraries use.
- Library messages are namespaced by key prefix, not by i18next namespace, so
  a library never depends on the app's default namespace.
- `@inventory/i18n` is a new module boundary in `.oxlintrc.json`.
- Sync API clients get codes instead of English sentences in
  `details.errors`; the API's top-level `message` stays developer-facing.
