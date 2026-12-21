import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { createFormatters, type Formatters } from './formatters';

/**
 * Returns formatters for the language the app shows. They change when the
 * language changes. Use them for every number, date, list and sorted list a
 * reader sees.
 *
 * @returns The formatters for i18next's resolved language.
 */
export function useFormatters(): Formatters {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => createFormatters(language), [language]);
}
