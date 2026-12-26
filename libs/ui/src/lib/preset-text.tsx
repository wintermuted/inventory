import type { TFunction } from 'i18next';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { uiMessages } from './locales/en';

/**
 * Returns the catalog key of a stored preset value, such as
 * `ui.presets.location.fridge` for `preset:location.fridge`, or `undefined`
 * for text the user typed.
 */
function presetKey(value: string): string | undefined {
  const match = /^preset:(\w+)\.(\w+)$/.exec(value);
  if (!match) {
    return undefined;
  }
  const [, field, id] = match;
  const presets: Record<string, Record<string, string>> = uiMessages.presets;
  return Object.hasOwn(presets, field) && Object.hasOwn(presets[field], id)
    ? `ui.presets.${field}.${id}`
    : undefined;
}

/**
 * Returns whether a stored value is a preset with catalog text, rather than
 * text the user typed.
 */
export function isPresetText(value: string): boolean {
  return presetKey(value) !== undefined;
}

/**
 * Returns the text the reader sees for a stored value: the catalog text of a
 * preset in the active language, or text the user typed as it is.
 *
 * @param t - The translate function from `useTranslation()`, without a key
 *   prefix.
 * @param value - A category, room or location name as stored, such as
 *   `preset:location.fridge` or `Garage shelf`.
 */
export function presetText(t: TFunction, value: string): string {
  const key = presetKey(value);
  // The key is built from the value, so the typed overloads of `t` can't
  // check it; `presetKey` only returns keys that are in the catalog.
  return key ? (t as unknown as (key: string) => string)(key) : value;
}

/**
 * Returns a function that gives the text the reader sees for a stored value,
 * in the active language. See {@link presetText}.
 */
export function usePresetText(): (value: string) => string {
  const { t } = useTranslation();
  return useCallback((value: string) => presetText(t, value), [t]);
}

/**
 * Returns the attributes for an element that shows only a stored value: none
 * for a preset, whose catalog text is translated with the page, and
 * `dir="auto"` and `translate="no"` for text the user typed, which keeps its
 * own direction and isn't translated.
 */
export function userTextProps(value: string): {
  dir?: 'auto';
  translate?: 'no';
} {
  return isPresetText(value) ? {} : { dir: 'auto', translate: 'no' };
}

/** Props for {@link PresetText}. */
interface PresetTextProps {
  /** A category, room or location name as stored. */
  value: string;
}

/**
 * Shows a stored value: a preset's catalog text in the active language, or
 * text the user typed as it is, marked not to be translated.
 */
export function PresetText({ value }: PresetTextProps) {
  const text = usePresetText();
  return isPresetText(value) ? (
    <>{text(value)}</>
  ) : (
    <span dir="auto" translate="no">
      {value}
    </span>
  );
}
