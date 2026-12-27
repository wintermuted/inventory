export { SOURCE_LANGUAGE, setupI18n, type I18nSetup } from './lib/setup-i18n';
export { LANGUAGE_STORAGE_KEY, chooseLanguage } from './lib/language-choice';
export { syncDocumentLanguage } from './lib/document-language';
export { createFormatters, type Formatters } from './lib/formatters';
export { useFormatters } from './lib/use-formatters';
export { inlineArrowStep } from './lib/inline-arrow-step';
export { isolate } from './lib/isolate';
export type { Translation } from './lib/translation';
export {
  PSEUDO_LOCALES,
  addPseudoLocales,
  installPseudoFormats,
  pseudoLocalize,
  pseudoLocalizeCatalog,
  type Catalog,
  type PseudoLocale,
} from './lib/pseudo-locale';
