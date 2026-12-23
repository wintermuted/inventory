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
  for (const language of ['en-XA', 'en-Arab']) {
    const { formatNumber, formatDate } = createFormatters(language);
    expect(formatNumber(1234.5)).toBe('1’234.5');
    expect(formatDate(date, numeric)).toBe('20.12.2026');
  }
  const english = createFormatters('en');
  expect(english.formatNumber(1234.5)).toBe('1,234.5');
  expect(english.formatDate(date, numeric)).toBe('12/20/2026');
});
