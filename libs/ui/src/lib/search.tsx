import { useFormatters } from '@inventory/i18n';
import { Search, type LucideIcon } from 'lucide-react';
import {
  FormEvent,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import styles from './ui.module.css';

/** A record that can be found by search, such as an ingredient or recipe. */
export interface SearchItem {
  /** The record's stable ID, unique within its `type`. */
  id: string;
  /** The record's display name, searched first. */
  title: string;
  /**
   * The record's kind as a stable ID, such as `recipe`. Suggestions are
   * grouped by it.
   */
  type: string;
  /** The translated name of one record of this kind, such as "Recipe". */
  typeLabel: string;
  /**
   * The translated heading for a group of records of this kind, such as
   * "Recipes".
   */
  typeHeading: string;
  /** The icon shown next to the record in search suggestions. */
  icon: LucideIcon;
  /** A short description shown under the title, searched after it. */
  detail: string;
  /** The app path the record's suggestion links to. */
  to: string;
  /**
   * Extra terms that find the record, searched after `detail`. When omitted,
   * only the title and detail are searched.
   */
  keywords?: readonly string[];
}

/** A {@link SearchItem} that matches a query, with what matched. */
export interface SearchMatch extends SearchItem {
  /** The 0-based character indexes in `title` that matched the query. */
  titleMatches: number[];
  /** The text shown under the title: `detail`, or the keyword that matched. */
  context: string;
  /** The 0-based character indexes in `context` that matched the query. */
  contextMatches: number[];
  /**
   * How well the item matches; lower is better. Title matches rank before
   * detail matches, which rank before keyword matches.
   */
  score: number;
}

/** The search matches of one record type, for showing under a heading. */
export interface SearchMatchGroup {
  /** The record type shared by the group's matches. */
  type: string;
  /** The group's heading: the matches' `typeHeading`. */
  heading: string;
  /** The group's matches, in ranking order. */
  matches: SearchMatch[];
}

/** Where a query matched within a piece of text, and how well. */
interface TextMatch {
  /** The 0-based character indexes that matched, in order. */
  indices: number[];
  /** How well the text matches; lower is better and `0` is a prefix match. */
  score: number;
}

/** Props for {@link SearchTypeahead}. */
interface SearchTypeaheadProps {
  /** The records to suggest from. */
  items: readonly SearchItem[];
  /** The current query. */
  value: string;
  /** Called when the user edits the query, with the new text. */
  onValueChange: (value: string) => void;
  /**
   * Called when the user submits the form without a highlighted suggestion,
   * with the trimmed query.
   */
  onSubmit: (value: string) => void;
  /** Whether to focus the input when it mounts. Defaults to `false`. */
  autoFocus?: boolean;
  /** The accessible name of the search form. */
  formLabel: string;
  /** The accessible name of the search input. */
  inputLabel: string;
  /** The input's placeholder. Defaults to the translated "Search inventory". */
  placeholder?: string;
  /**
   * The layout:
   *
   * - `compact`: a small field, such as in the app header.
   * - `page`: a large field with a Search button, for the search page.
   *
   * Defaults to `compact`.
   */
  variant?: 'compact' | 'page';
}

/** Returns the lowercase letters and digits of a string, in order. */
function significantCharacters(value: string): string[] {
  return Array.from(value.toLocaleLowerCase()).filter((character) =>
    /[\p{L}\p{N}]/u.test(character)
  );
}

/**
 * Matches the letters and digits of a query, in order, against a piece of
 * text, ignoring case.
 *
 * Contiguous matches score best, starting with a match at the start of the
 * text; scattered matches score worse the later they start and the more gaps
 * they have.
 *
 * @returns The matched character indexes and score, or `null` when the query
 *   has no letters or digits or the text doesn't contain them all in order.
 */
function matchText(value: string, query: string): TextMatch | null {
  const queryCharacters = significantCharacters(query);
  if (queryCharacters.length === 0) {
    return null;
  }

  const valueCharacters = Array.from(value);
  const matchedIndices: number[] = [];
  let queryIndex = 0;

  for (
    let valueIndex = 0;
    valueIndex < valueCharacters.length && queryIndex < queryCharacters.length;
    valueIndex += 1
  ) {
    if (
      valueCharacters[valueIndex].toLocaleLowerCase() ===
      queryCharacters[queryIndex]
    ) {
      matchedIndices.push(valueIndex);
      queryIndex += 1;
    }
  }

  if (queryIndex !== queryCharacters.length) {
    return null;
  }

  const firstIndex = matchedIndices[0];
  const lastIndex = matchedIndices.at(-1) ?? firstIndex;
  const gapCount = lastIndex - firstIndex + 1 - matchedIndices.length;
  const normalizedValue = value.toLocaleLowerCase();
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const contiguousIndex = normalizedValue.indexOf(normalizedQuery);
  const startsAtWordBoundary =
    firstIndex === 0 || !/[\p{L}\p{N}]/u.test(valueCharacters[firstIndex - 1]);

  return {
    indices: matchedIndices,
    score:
      contiguousIndex === 0
        ? 0
        : contiguousIndex > 0
          ? 20 + contiguousIndex
          : 100 + firstIndex + gapCount * 3 + (startsAtWordBoundary ? 0 : 15),
  };
}

/**
 * Finds the items whose title, detail or keywords contain a query's letters
 * and digits in order, best matches first.
 *
 * @param items - The items to search.
 * @param query - The text to search for. Only letters and digits count.
 * @param compare - Compares two titles for ties, such as the active locale's
 *   collator from `useFormatters().compare`.
 * @param limit - The most matches to return. Defaults to no limit.
 * @returns The matches sorted by score, then title. Empty when the query has
 *   no letters or digits.
 */
export function fuzzySearchItems(
  items: readonly SearchItem[],
  query: string,
  compare: (left: string, right: string) => number,
  limit = Number.POSITIVE_INFINITY
): SearchMatch[] {
  if (significantCharacters(query).length === 0) {
    return [];
  }

  return items
    .flatMap((item): SearchMatch[] => {
      const titleMatch = matchText(item.title, query);
      if (titleMatch) {
        return [
          {
            ...item,
            titleMatches: titleMatch.indices,
            context: item.detail,
            contextMatches: [],
            score: titleMatch.score,
          },
        ];
      }

      const detailMatch = matchText(item.detail, query);
      if (detailMatch) {
        return [
          {
            ...item,
            titleMatches: [],
            context: item.detail,
            contextMatches: detailMatch.indices,
            score: 300 + detailMatch.score,
          },
        ];
      }

      const keywordMatches = (item.keywords ?? [])
        .map((keyword) => ({ keyword, match: matchText(keyword, query) }))
        .filter(
          (candidate): candidate is { keyword: string; match: TextMatch } =>
            candidate.match !== null
        )
        .sort((left, right) => left.match.score - right.match.score);
      const keywordMatch = keywordMatches[0];
      if (!keywordMatch) {
        return [];
      }

      return [
        {
          ...item,
          titleMatches: [],
          context: keywordMatch.keyword,
          contextMatches: keywordMatch.match.indices,
          score: 600 + keywordMatch.match.score,
        },
      ];
    })
    .sort(
      (left, right) =>
        left.score - right.score || compare(left.title, right.title)
    )
    .slice(0, limit);
}

/**
 * Groups search matches by type, keeping the order in which each type and
 * match first appears.
 */
export function groupSearchMatches(
  matches: readonly SearchMatch[]
): SearchMatchGroup[] {
  const groups = new Map<string, SearchMatchGroup>();

  matches.forEach((match) => {
    const existingGroup = groups.get(match.type);
    if (existingGroup) {
      existingGroup.matches.push(match);
      return;
    }

    groups.set(match.type, {
      type: match.type,
      heading: match.typeHeading,
      matches: [match],
    });
  });

  return Array.from(groups.values());
}

/**
 * Shows text with the characters at the given 0-based indexes highlighted,
 * while screen readers read the plain text.
 */
export function HighlightedSearchText({
  text,
  matches,
}: {
  text: string;
  matches: readonly number[];
}) {
  const matchedIndices = new Set(matches);
  const segments: Array<{ highlighted: boolean; value: string }> = [];

  Array.from(text).forEach((character, index) => {
    const highlighted = matchedIndices.has(index);
    const previous = segments.at(-1);
    if (previous?.highlighted === highlighted) {
      previous.value += character;
    } else {
      segments.push({ highlighted, value: character });
    }
  });

  return (
    <span aria-label={text}>
      <span aria-hidden="true">
        {segments.map((segment, index) =>
          segment.highlighted ? (
            <mark className={styles.searchMatch} key={index}>
              {segment.value}
            </mark>
          ) : (
            <span key={index}>{segment.value}</span>
          )
        )}
      </span>
    </span>
  );
}

/**
 * Lets the user type a search query, shows up to six matching items grouped
 * by type as linked suggestions, and lets them submit the query.
 *
 * No suggestion is highlighted until the user presses an arrow key. The arrow
 * keys move through the suggestions in the order shown, and Enter opens the
 * highlighted one, or submits the query when none is highlighted.
 */
export function SearchTypeahead({
  items,
  value,
  onValueChange,
  onSubmit,
  autoFocus = false,
  formLabel,
  inputLabel,
  placeholder,
  variant = 'compact',
}: SearchTypeaheadProps) {
  const { t } = useTranslation();
  const { compare } = useFormatters();
  const navigate = useNavigate();
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  // The highlighted suggestion's index in `options`, or -1 for none.
  const [activeIndex, setActiveIndex] = useState(-1);
  const matches = useMemo(
    () => fuzzySearchItems(items, value, compare, 6),
    [compare, items, value]
  );
  const matchGroups = useMemo(() => groupSearchMatches(matches), [matches]);
  // The suggestions in the order shown, which the arrow keys follow.
  const options = useMemo(
    () => matchGroups.flatMap((group) => group.matches),
    [matchGroups]
  );
  const hasQuery = significantCharacters(value).length > 0;
  const showDropdown = isOpen && hasQuery;
  const showListbox = showDropdown && options.length > 0;
  const activeOption = showListbox ? options[activeIndex] : undefined;

  useEffect(() => {
    setActiveIndex(-1);
  }, [value]);

  const activeOptionId = activeOption
    ? `${listboxId}-${activeIndex}`
    : undefined;
  useEffect(() => {
    // Focus stays in the input, so the browser doesn't scroll the dropdown to
    // the highlighted option by itself.
    if (activeOptionId) {
      document
        .getElementById(activeOptionId)
        ?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeOptionId]);

  const close = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    close();
    onSubmit(value.trim());
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const { key } = event;
    if (key === 'Escape') {
      close();
      return;
    }
    if (key === 'Enter') {
      // Without a highlighted suggestion, Enter submits the form.
      if (activeOption && !event.nativeEvent.isComposing) {
        event.preventDefault();
        close();
        navigate(activeOption.to);
      }
      return;
    }
    if (key !== 'ArrowDown' && key !== 'ArrowUp') {
      return;
    }

    event.preventDefault();
    setIsOpen(true);
    if (options.length === 0) {
      return;
    }
    setActiveIndex((current) =>
      key === 'ArrowDown'
        ? (current + 1) % options.length
        : (current <= 0 ? options.length : current) - 1
    );
  };

  let dropdown: ReactNode = null;
  if (showDropdown) {
    dropdown =
      matches.length > 0 ? (
        <div
          aria-label={t('ui.search.suggestions')}
          className={`${styles.searchDropdown} ${
            variant === 'page' ? styles.pageSearchDropdown : ''
          }`}
          id={listboxId}
          role="listbox"
        >
          {matchGroups.map((group, groupIndex) => {
            const headingId = `${listboxId}-group-${groupIndex}`;
            return (
              <div
                aria-labelledby={headingId}
                className={styles.searchSuggestionGroup}
                key={group.type}
                role="group"
              >
                <div className={styles.searchSuggestionHeading} id={headingId}>
                  {group.heading}
                </div>
                {group.matches.map((match) => {
                  const index = options.indexOf(match);
                  const Icon = match.icon;
                  return (
                    <Link
                      aria-selected={index === activeIndex}
                      className={`${styles.searchSuggestion} ${
                        index === activeIndex
                          ? styles.searchSuggestionActive
                          : ''
                      }`}
                      id={`${listboxId}-${index}`}
                      key={`${match.type}-${match.id}`}
                      role="option"
                      to={match.to}
                      onFocus={() => setActiveIndex(index)}
                      onClick={close}
                    >
                      <span className={styles.searchSuggestionType}>
                        <Icon aria-hidden="true" size={18} />
                        <span className="sr-only">{match.typeLabel}</span>
                      </span>
                      <span className={styles.searchSuggestionContent}>
                        <strong dir="auto" translate="no">
                          <HighlightedSearchText
                            matches={match.titleMatches}
                            text={match.title}
                          />
                        </strong>
                        <span dir="auto" translate="no">
                          <HighlightedSearchText
                            matches={match.contextMatches}
                            text={match.context}
                          />
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          aria-live="polite"
          className={`${styles.searchDropdown} ${styles.searchEmpty} ${
            variant === 'page' ? styles.pageSearchDropdown : ''
          }`}
        >
          {t('ui.search.noMatches')}
        </div>
      );
  }

  return (
    <form
      aria-label={formLabel}
      className={`${styles.searchForm} ${
        variant === 'page' ? styles.pageSearchForm : styles.compactSearchForm
      }`}
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          close();
        }
      }}
      onSubmit={submit}
    >
      <Search aria-hidden="true" size={variant === 'page' ? 20 : 16} />
      <input
        dir="auto"
        aria-activedescendant={activeOptionId}
        aria-autocomplete="list"
        aria-controls={showListbox ? listboxId : undefined}
        aria-expanded={showListbox}
        aria-label={inputLabel}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder ?? t('ui.search.placeholder')}
        role="combobox"
        type="search"
        value={value}
        onChange={(event) => {
          onValueChange(event.currentTarget.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {variant === 'page' ? (
        <button className="btn btn-primary-neutral" type="submit">
          {t('ui.search.submit')}
        </button>
      ) : null}
      {dropdown}
    </form>
  );
}
