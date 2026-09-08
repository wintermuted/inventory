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
import { Link } from 'react-router-dom';
import styles from './ui.module.css';

export interface SearchItem {
  id: string;
  title: string;
  type: string;
  icon: LucideIcon;
  detail: string;
  to: string;
  keywords?: readonly string[];
}

export interface SearchMatch extends SearchItem {
  titleMatches: number[];
  context: string;
  contextMatches: number[];
  score: number;
}

export interface SearchMatchGroup {
  type: string;
  heading: string;
  matches: SearchMatch[];
}

interface TextMatch {
  indices: number[];
  score: number;
}

interface SearchTypeaheadProps {
  items: readonly SearchItem[];
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  autoFocus?: boolean;
  formLabel: string;
  inputLabel: string;
  placeholder?: string;
  variant?: 'compact' | 'page';
}

function significantCharacters(value: string): string[] {
  return Array.from(value.toLocaleLowerCase()).filter((character) =>
    /[\p{L}\p{N}]/u.test(character)
  );
}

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

export function fuzzySearchItems(
  items: readonly SearchItem[],
  query: string,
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
        left.score - right.score || left.title.localeCompare(right.title)
    )
    .slice(0, limit);
}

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
      heading: `${match.type}s`,
      matches: [match],
    });
  });

  return Array.from(groups.values());
}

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

export function SearchTypeahead({
  items,
  value,
  onValueChange,
  onSubmit,
  autoFocus = false,
  formLabel,
  inputLabel,
  placeholder = 'Search inventory',
  variant = 'compact',
}: SearchTypeaheadProps) {
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const matches = useMemo(
    () => fuzzySearchItems(items, value, 6),
    [items, value]
  );
  const matchGroups = useMemo(() => groupSearchMatches(matches), [matches]);
  const hasQuery = significantCharacters(value).length > 0;
  const showDropdown = isOpen && hasQuery;

  useEffect(() => {
    setActiveIndex(0);
  }, [value]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsOpen(false);
    onSubmit(value.trim());
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }

    event.preventDefault();
    setIsOpen(true);
    setActiveIndex((current) => {
      if (matches.length === 0) {
        return 0;
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      return (current + direction + matches.length) % matches.length;
    });
  };

  let dropdown: ReactNode = null;
  if (showDropdown) {
    dropdown =
      matches.length > 0 ? (
        <div
          aria-label="Search suggestions"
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
                  const index = matches.indexOf(match);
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
                      onClick={() => setIsOpen(false)}
                    >
                      <span className={styles.searchSuggestionType}>
                        <Icon aria-hidden="true" size={18} />
                        <span className="sr-only">{match.type}</span>
                      </span>
                      <span className={styles.searchSuggestionContent}>
                        <strong>
                          <HighlightedSearchText
                            matches={match.titleMatches}
                            text={match.title}
                          />
                        </strong>
                        <span>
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
          No matching items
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
          setIsOpen(false);
        }
      }}
      onSubmit={submit}
    >
      <Search aria-hidden="true" size={variant === 'page' ? 20 : 16} />
      <input
        aria-activedescendant={
          showDropdown && matches.length > 0
            ? `${listboxId}-${activeIndex}`
            : undefined
        }
        aria-autocomplete="list"
        aria-controls={showDropdown ? listboxId : undefined}
        aria-expanded={showDropdown}
        aria-label={inputLabel}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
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
        <button className="wm-button wm-button-primary" type="submit">
          Search
        </button>
      ) : null}
      {dropdown}
    </form>
  );
}
