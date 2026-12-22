import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { uiMessages } from './locales/en';

/** A code that has catalog text under `ui.errors`. */
export type ErrorMessageCode = keyof typeof uiMessages.errors extends infer Key
  ? Key extends `${infer Base}_${'one' | 'other'}`
    ? Base
    : Key
  : never;

/**
 * Returns whether `code` has catalog text under `ui.errors`, including codes
 * whose text has plural forms.
 */
function isErrorMessageCode(code: unknown): code is ErrorMessageCode {
  return (
    typeof code === 'string' &&
    (Object.hasOwn(uiMessages.errors, code) ||
      Object.hasOwn(uiMessages.errors, `${code}_other`))
  );
}

/**
 * Turns a caught error into the text to show the reader.
 *
 * @param caught - What the failed operation threw or rejected with.
 * @param fallback - The catalog text to show when the error has no known
 *   code, such as "Could not save the recipe."
 * @returns Catalog text, never the error's own `message`.
 */
export type ErrorMessage = (caught: unknown, fallback: string) => string;

/**
 * Returns a function that turns a caught error into catalog text in the
 * active language.
 *
 * An `InventoryError` from `@inventory/domain` shows the text for its `code`
 * under `ui.errors`, with its `values`. Any other error shows the fallback the
 * caller passes, so an `Error`'s own English `message` never reaches the UI.
 */
export function useErrorMessage(): ErrorMessage {
  const { t } = useTranslation();
  return useCallback(
    (caught, fallback) => {
      if (
        caught instanceof Error &&
        caught.name === 'InventoryError' &&
        'code' in caught &&
        isErrorMessageCode(caught.code)
      ) {
        const values: Record<string, unknown> =
          'values' in caught &&
          typeof caught.values === 'object' &&
          caught.values !== null
            ? { ...caught.values }
            : {};
        // Codes with plural forms have no bare key, so the typed overloads of
        // `t` reject the key; i18next resolves `_one` and `_other` from `count`.
        const translate = t as unknown as (
          key: string,
          options: Record<string, unknown>
        ) => string;
        return translate(`ui.errors.${caught.code}`, values);
      }
      return fallback;
    },
    [t]
  );
}
