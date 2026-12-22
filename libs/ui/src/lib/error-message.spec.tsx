import { pseudoLocalize } from '@inventory/i18n';
import { act, renderHook } from '@testing-library/react';
import i18next from 'i18next';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useErrorMessage } from './error-message';
import { uiMessages } from './locales/en';

/** Creates an error shaped like `InventoryError` from `@inventory/domain`. */
function inventoryError(
  code: string,
  values: Record<string, string | number> = {}
): Error {
  return Object.assign(new Error(`English message for ${code}`), {
    name: 'InventoryError',
    code,
    values,
  });
}

describe('useErrorMessage', () => {
  beforeEach(async () => {
    await act(() => i18next.changeLanguage('en-XA'));
  });

  afterEach(async () => {
    await act(() => i18next.changeLanguage('en'));
  });

  it('shows catalog text for an inventory error code', () => {
    const { result } = renderHook(() => useErrorMessage());

    expect(result.current(inventoryError('recipeInvalid'), 'Fallback')).toBe(
      pseudoLocalize(uiMessages.errors.recipeInvalid, 'en-XA')
    );
    expect(
      result.current(inventoryError('recipeBookInvalid'), 'Fallback')
    ).toBe(pseudoLocalize(uiMessages.errors.recipeBookInvalid, 'en-XA'));
  });

  it('interpolates the values and picks the plural form', () => {
    const { result } = renderHook(() => useErrorMessage());

    expect(
      result.current(inventoryError('locationInUse', { count: 3 }), 'Fallback')
    ).toBe(
      pseudoLocalize(uiMessages.errors.locationInUse_other, 'en-XA').replace(
        '{{count}}',
        '3'
      )
    );
  });

  it("shows the fallback, never an error's own message, for unknown errors", () => {
    const { result } = renderHook(() => useErrorMessage());

    for (const caught of [
      new Error('Database exploded.'),
      inventoryError('notACode'),
      new DOMException('Quota exceeded', 'QuotaExceededError'),
      'Database exploded.',
    ]) {
      expect(result.current(caught, 'Fallback')).toBe('Fallback');
    }
  });
});
