import {
  PSEUDO_LOCALES,
  pseudoLocalize,
  type PseudoLocale,
} from '@inventory/i18n';
import i18next from 'i18next';
import { isValidElement } from 'react';
import { useTranslation } from 'react-i18next';

// Arg placeholders start with a word joiner, which no real text starts with.
const CATALOG_PREFIX = '\u2060catalog:';
const SAMPLE_PREFIX = '\u2060sample:';

/** The values a catalog message interpolates, such as a count. */
type MessageValues = Record<string, string | number>;

/**
 * Returns the catalog message for a key built at runtime, which i18next's
 * typed keys can't check.
 *
 * @param key - The catalog key, such as `ui.navigation.kitchen`.
 * @param values - The values the message interpolates.
 * @param language - The language to show it in.
 */
function translate(
  key: string,
  values: MessageValues | undefined,
  language: string
): string {
  return (i18next.t as (key: string, options: object) => string)(key, {
    ...values,
    lng: language,
  });
}

/**
 * Returns whether `language` is one of the pseudo-locales.
 *
 * @param language - A language code, such as `en` or `en-XA`.
 */
function isPseudoLocale(language: string): language is PseudoLocale {
  return (Object.values(PSEUDO_LOCALES) as string[]).includes(language);
}

/**
 * Returns sample text the catalog doesn't have, such as a long title, in the
 * given language: pseudo-localized in a pseudo-locale and English otherwise.
 *
 * @param english - The English sample text.
 * @param language - The language the story shows.
 */
export function localizeSample(english: string, language: string): string {
  return isPseudoLocale(language) ? pseudoLocalize(english, language) : english;
}

/**
 * Returns an arg placeholder that the preview replaces with the catalog
 * message for `key` in the language the story shows, so the arg follows the
 * locale toolbar.
 *
 * @param key - The catalog key, such as `ui.navigation.kitchen`.
 * @param values - The values the message interpolates. Defaults to none.
 */
export function catalogText(key: string, values?: MessageValues): string {
  return `${CATALOG_PREFIX}${JSON.stringify([key, values ?? {}])}`;
}

/**
 * Returns an arg placeholder for sample text the catalog doesn't have, which
 * the preview pseudo-localizes in the pseudo-locales.
 *
 * @param english - The English sample text.
 */
export function sampleText(english: string): string {
  return `${SAMPLE_PREFIX}${english}`;
}

/**
 * Returns a copy of story args with every {@link catalogText} and
 * {@link sampleText} placeholder replaced by text in `language`. Arrays and
 * plain objects are copied deeply; React elements and other values are kept.
 *
 * @param value - The args, or one arg.
 * @param language - The language the story shows.
 */
export function localizeArgs<T>(value: T, language: string): T {
  if (typeof value === 'string') {
    if (value.startsWith(CATALOG_PREFIX)) {
      const [key, values] = JSON.parse(value.slice(CATALOG_PREFIX.length)) as [
        string,
        MessageValues,
      ];
      return translate(key, values, language) as T;
    }
    if (value.startsWith(SAMPLE_PREFIX)) {
      return localizeSample(value.slice(SAMPLE_PREFIX.length), language) as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => localizeArgs(item, language)) as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    !isValidElement(value) &&
    !('$$typeof' in value) &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        name,
        localizeArgs(item, language),
      ])
    ) as T;
  }
  return value;
}

/**
 * Returns functions for the text a story renders itself: `t` for catalog
 * messages and `sample` for sample text the catalog doesn't have. Both follow
 * the locale toolbar.
 */
export function useStoryText(): {
  t: (key: string, values?: MessageValues) => string;
  sample: (english: string) => string;
} {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return {
    t: (key, values) => translate(key, values, language),
    sample: (english) => localizeSample(english, language),
  };
}

/** Shows the catalog message for a key, in the language the story shows. */
export function CatalogText({
  messageKey,
  values,
}: {
  /** The catalog key, such as `recipes.card.editRecipe`. */
  messageKey: string;
  /** The values the message interpolates. */
  values?: MessageValues;
}) {
  return useStoryText().t(messageKey, values);
}

/** Shows sample text the catalog doesn't have, in the story's language. */
export function SampleText({
  english,
}: {
  /** The English sample text. */
  english: string;
}) {
  return useStoryText().sample(english);
}

/**
 * Returns the catalog message for a key in the language the story shows now,
 * for play functions that find elements by their text.
 *
 * @param key - The catalog key, such as `recipes.discovery.add`.
 * @param values - The values the message interpolates. Defaults to none.
 */
export function currentText(key: string, values?: MessageValues): string {
  return translate(key, values, i18next.language);
}

/**
 * Returns sample text in the language the story shows now, for play functions
 * that find elements by their text.
 *
 * @param english - The English sample text.
 */
export function currentSample(english: string): string {
  return localizeSample(english, i18next.language);
}
