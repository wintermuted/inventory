# @inventory/i18n

Shared internationalization setup for the Inventory web app and its UI
libraries. It wraps i18next, react-i18next and the browser language detector so
every catalog, test and app starts translation the same way.

- `setupI18n` starts i18next with the shared detection order (`?lng=`, the
  saved choice, then the browser) and `caches: []`, so only `chooseLanguage`
  saves a language.
- `syncDocumentLanguage` keeps `<html lang>` and `dir` in step with the
  language the app shows.
- `useFormatters` and `createFormatters` format numbers, currency, dates and
  lists, and compare text, for the active locale.
- `inlineArrowStep` turns ArrowLeft and ArrowRight into next or previous in
  reading order, so arrow-key navigation follows right-to-left layout.
- `Translation<T>` types a catalog translated from the English one.
- `addPseudoLocales` adds the `en-XA` and `en-Arab` pseudo-locales. It is a
  byte-identical copy of `i18n/tools/pseudo-locale.ts` in wintermuted/corpo;
  don't edit it.

Each UI library owns its English messages under one top-level key of the
`translation` namespace (`ui`, `inventory`, `recipes`); the app owns `app` and
composes them. See [docs/internationalization.md](../../docs/internationalization.md).

## Running unit tests

Run `nx test @inventory/i18n` to execute the unit tests via
[Vitest](https://vitest.dev/).
