import { pseudoLocalize } from '@inventory/i18n';
import { act, render, renderHook, screen } from '@testing-library/react';
import i18next from 'i18next';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { uiMessages } from './locales/en';
import { PresetText, usePresetText, userTextProps } from './preset-text';

describe('preset text', () => {
  beforeEach(async () => {
    await act(() => i18next.changeLanguage('en-XA'));
  });

  afterEach(async () => {
    await act(() => i18next.changeLanguage('en'));
  });

  it('shows catalog text for a preset in the active language', () => {
    const { result } = renderHook(() => usePresetText());

    expect(result.current('preset:location.fridge')).toBe(
      pseudoLocalize(uiMessages.presets.location.fridge, 'en-XA')
    );
    expect(result.current('preset:recipeCategory.sideDish')).toBe(
      pseudoLocalize(uiMessages.presets.recipeCategory.sideDish, 'en-XA')
    );
  });

  it('shows text the user typed as it is, including unknown keys', () => {
    const { result } = renderHook(() => usePresetText());

    for (const value of [
      'Fridge',
      'Garage shelf',
      'preset:location.cellar',
      'preset:shelf.fridge',
    ]) {
      expect(result.current(value)).toBe(value);
    }
  });

  it('marks only text the user typed as not to be translated', () => {
    const { container } = render(
      <p>
        <PresetText value="preset:room.garage" />
        <PresetText value="Wine cellar" />
      </p>
    );

    const paragraph = container.querySelector('p');
    expect(paragraph?.firstChild?.textContent).toBe(
      pseudoLocalize(uiMessages.presets.room.garage, 'en-XA')
    );
    expect(paragraph?.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    const typed = screen.getByText('Wine cellar');
    expect(typed.getAttribute('translate')).toBe('no');
    expect(typed.getAttribute('dir')).toBe('auto');
    expect(userTextProps('preset:room.garage')).toEqual({});
    expect(userTextProps('Wine cellar')).toEqual({
      dir: 'auto',
      translate: 'no',
    });
  });
});
