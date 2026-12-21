import i18next from 'i18next';
import { afterEach, describe, expect, it } from 'vitest';
import {
  addPseudoLocales,
  chooseLanguage,
  createFormatters,
  inlineArrowStep,
  LANGUAGE_STORAGE_KEY,
  setupI18n,
  syncDocumentLanguage,
} from '../index';

const i18n = setupI18n(
  {
    resources: addPseudoLocales({
      en: { translation: { greeting: 'Hello, {{name}}' } },
    }),
  },
  i18next.createInstance()
);
syncDocumentLanguage(i18n);

afterEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('setupI18n', () => {
  it("detects ?lng= first, then the saved choice, then the browser's languages", () => {
    window.history.replaceState(null, '', '/?lng=fr');
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'de');
    const detected = i18n.services.languageDetector.detect() as string[];
    expect(detected.slice(0, 2)).toEqual(['fr', 'de']);
    expect(detected.slice(2)).toContain(navigator.language);
  });

  it("doesn't save a language it only detected", async () => {
    window.history.replaceState(null, '', '/?lng=en-XA');
    await i18n.changeLanguage();
    expect(i18n.resolvedLanguage).toBe('en-XA');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('saves the language the reader chooses', async () => {
    await chooseLanguage(i18n, 'en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(i18n.resolvedLanguage).toBe('en');
  });
});

describe('syncDocumentLanguage', () => {
  it('keeps <html lang> and dir in step with the active language', async () => {
    await i18n.changeLanguage('en-Arab');
    expect(document.documentElement.lang).toBe('en-Arab');
    expect(document.documentElement.dir).toBe('rtl');
    await i18n.changeLanguage('en-GB');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
  });
});

describe('createFormatters', () => {
  it('formats with the given language instead of the browser default', () => {
    const german = createFormatters('de');
    expect(german.formatNumber(1234.5)).toBe('1.234,5');
    expect(
      german.formatDate(new Date(2027, 0, 5), { month: 'long', day: 'numeric' })
    ).toBe('5. Januar');
    expect(german.formatList(['a', 'b', 'c'])).toBe('a, b und c');
  });

  it("sorts with the language's collation", () => {
    const swedish = createFormatters('sv');
    const english = createFormatters('en');
    expect(['ö', 'z'].sort(swedish.compare)).toEqual(['z', 'ö']);
    expect(['ö', 'z'].sort(english.compare)).toEqual(['ö', 'z']);
  });
});

describe('inlineArrowStep', () => {
  it('moves forward with ArrowLeft in right-to-left text', () => {
    const row = document.createElement('div');
    const tab = document.createElement('button');
    row.append(tab);
    row.dir = 'ltr';
    expect(inlineArrowStep('ArrowRight', tab)).toBe(1);
    expect(inlineArrowStep('ArrowLeft', tab)).toBe(-1);
    row.dir = 'rtl';
    expect(inlineArrowStep('ArrowLeft', tab)).toBe(1);
    expect(inlineArrowStep('ArrowRight', tab)).toBe(-1);
    expect(inlineArrowStep('Home', tab)).toBe(0);
  });
});
