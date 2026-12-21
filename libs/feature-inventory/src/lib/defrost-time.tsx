import { normalizeName } from '@inventory/domain';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

/** Props for {@link DefrostTimeField}. */
interface DefrostTimeFieldProps {
  /** The defrost time in minutes, as typed into the input. */
  value: string;
  /** Called when the user edits the defrost time, with the raw input text. */
  onChange: (value: string) => void;
}

/**
 * Returns whether an item kept in a storage location needs a defrost time,
 * which is only the case for the freezer (matched case-insensitively).
 */
export function requiresDefrost(storageLocation: string): boolean {
  return normalizeName(storageLocation) === 'freezer';
}

/**
 * Formats a defrost time for display in the active language, such as
 * `45 min`, `2 hr` or `1 hr 30 min` in English.
 *
 * @param minutes - The defrost time in minutes, or `null` when none is set.
 * @param t - The translate function from `useTranslation()`, without a key
 * prefix.
 * @returns The formatted time, or `Not set` when `minutes` is `null`.
 */
export function formatDefrostTime(
  minutes: number | null,
  t: TFunction
): string {
  if (minutes === null) {
    return t('inventory.defrost.notSet');
  }
  if (minutes < 60) {
    return t('inventory.defrost.minutes', { minutes });
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes === 0
    ? t('inventory.defrost.hours', { hours })
    : t('inventory.defrost.hoursAndMinutes', {
        hours,
        minutes: remainingMinutes,
      });
}

/** Lets the user enter the required defrost time in whole minutes. */
export function DefrostTimeField({ value, onChange }: DefrostTimeFieldProps) {
  const { t } = useTranslation();
  return (
    <label>
      {t('inventory.defrost.field')}
      <input
        min="1"
        required
        step="1"
        type="number"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </label>
  );
}
