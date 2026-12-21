/** Formats numbers, dates and lists, and compares text, for one language. */
export interface Formatters {
  /** The language code every formatter uses, such as `en` or `en-XA`. */
  language: string;
  /**
   * Formats a number with the language's separators.
   *
   * @param value - The number to format.
   * @param options - Any `Intl.NumberFormat` options, such as a currency style.
   */
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
  /**
   * Formats a date or time. Without options, shows the date in the medium
   * style.
   *
   * @param value - The date, or milliseconds since the Unix epoch.
   * @param options - Any `Intl.DateTimeFormat` options.
   */
  formatDate(
    value: Date | number,
    options?: Intl.DateTimeFormatOptions
  ): string;
  /**
   * Formats the span between two dates, such as "Jan 5 – 11, 2027".
   *
   * @param start - The first date.
   * @param end - The last date.
   * @param options - Any `Intl.DateTimeFormat` options.
   */
  formatDateRange(
    start: Date | number,
    end: Date | number,
    options?: Intl.DateTimeFormatOptions
  ): string;
  /**
   * Joins items into a list with the language's conjunction, such as
   * "A, B, and C".
   *
   * @param items - The items to join.
   * @param options - Any `Intl.ListFormat` options. Defaults to a conjunction.
   */
  formatList(
    items: readonly string[],
    options?: Intl.ListFormatOptions
  ): string;
  /**
   * Compares two strings in the language's sort order, for `Array.sort`.
   *
   * @param left - The first string.
   * @param right - The second string.
   * @returns A negative number, zero or a positive number.
   */
  compare(left: string, right: string): number;
}

/**
 * Returns a cached `Intl` object, creating it on first use.
 *
 * @param cache - The cache to read and fill.
 * @param options - The options the object is created with, used as the key.
 * @param create - Creates the object when the cache has none.
 * @returns The cached or new object.
 */
function cached<T>(
  cache: Map<string, T>,
  options: object | undefined,
  create: () => T
): T {
  const key = JSON.stringify(options ?? null);
  const found = cache.get(key);
  if (found) return found;
  const created = create();
  cache.set(key, created);
  return created;
}

/**
 * Creates formatters that use one language through `Intl`. They never read
 * the browser's default locale, so output matches the language the app shows.
 * The `Intl` objects are cached, because creating them is slow.
 *
 * @param language - The language code to format for, such as `en` or `en-XA`.
 * @returns The formatters.
 */
export function createFormatters(language: string): Formatters {
  const numbers = new Map<string, Intl.NumberFormat>();
  const dates = new Map<string, Intl.DateTimeFormat>();
  const lists = new Map<string, Intl.ListFormat>();
  const collator = new Intl.Collator(language);
  const dateFormat = (options?: Intl.DateTimeFormatOptions) =>
    cached(
      dates,
      options,
      () =>
        new Intl.DateTimeFormat(language, options ?? { dateStyle: 'medium' })
    );
  return {
    language,
    formatNumber: (value, options) =>
      cached(
        numbers,
        options,
        () => new Intl.NumberFormat(language, options)
      ).format(value),
    formatDate: (value, options) => dateFormat(options).format(value),
    formatDateRange: (start, end, options) =>
      dateFormat(options).formatRange(start, end),
    formatList: (items, options) =>
      cached(
        lists,
        options,
        () => new Intl.ListFormat(language, options ?? { type: 'conjunction' })
      ).format(items),
    compare: (left, right) => collator.compare(left, right),
  };
}
