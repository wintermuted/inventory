import type { i18n } from 'i18next';

/** The `localStorage` key that holds the language the reader picked. */
export const LANGUAGE_STORAGE_KEY = 'language';

/**
 * Switches to the language the reader picked and saves it, so later visits use
 * it ahead of the browser's language. A `?lng=` link still takes priority. If
 * storage is unavailable, the choice lasts only for this visit.
 *
 * @param instance - The started i18next instance.
 * @param language - The language code the reader picked, such as `en`.
 */
export async function chooseLanguage(
  instance: i18n,
  language: string
): Promise<void> {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage can be disabled or full; the language still changes for this visit.
  }
  await instance.changeLanguage(language);
}
