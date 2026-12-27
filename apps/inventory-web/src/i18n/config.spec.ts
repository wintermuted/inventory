import { createFormatters } from '@inventory/i18n';
import { expect, test } from 'vitest';
import './config';

test('the pseudo-locales format dates and numbers unlike en-US', () => {
  const date = Date.UTC(2026, 11, 20, 15, 4);
  const numeric = {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  } as const;
  // en-Arab groups with a narrow no-break space (U+202F), which keeps a
  // number together in right-to-left text, where `’` would split it.
  for (const [language, number] of [
    ['en-XA', '1’234.5'],
    ['en-Arab', '1\u202F234.5'],
  ]) {
    const { formatNumber, formatDate } = createFormatters(language);
    expect(formatNumber(1234.5)).toBe(number);
    expect(formatDate(date, numeric)).toBe('20.12.2026');
  }
  const english = createFormatters('en');
  expect(english.formatNumber(1234.5)).toBe('1,234.5');
  expect(english.formatDate(date, numeric)).toBe('12/20/2026');
});

test('en-Arab starts a price with a right-to-left mark', () => {
  const usd = { style: 'currency', currency: 'USD' } as const;
  // U+200F keeps the number European and the symbol before it in
  // right-to-left text, as Arabic and Hebrew prices do.
  const arab = createFormatters('en-Arab').formatNumber(1234.5, usd);
  expect(arab).toMatch(/^\u200F/);
  expect(arab).toMatch(/\$\s1\u202F234\.50$/);
  expect(createFormatters('en-XA').formatNumber(1234.5, usd)).not.toMatch(
    /^\u200F/
  );
});
