import {
  fuzzySearchItems,
  groupSearchMatches,
  HighlightedSearchText,
  PageHeader,
  SearchItem,
  SearchTypeahead,
} from '@inventory/ui';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import styles from './search-page.module.css';

/** Props for {@link SearchPage}. */
interface SearchPageProps {
  /** The entries to search. */
  items: readonly SearchItem[];
}

/**
 * Lets the user search the inventory, and shows the matches for the `q`
 * URL parameter grouped by type. Submitting a search updates the URL.
 */
export function SearchPage({ items }: SearchPageProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const query = searchParams.get('q')?.trim() ?? '';
  const [input, setInput] = useState(query);

  useEffect(() => {
    setInput(query);
  }, [query]);

  const results = useMemo(() => fuzzySearchItems(items, query), [items, query]);
  const resultGroups = useMemo(() => groupSearchMatches(results), [results]);

  const submit = (nextQuery: string) => {
    navigate(
      nextQuery ? `/search?q=${encodeURIComponent(nextQuery)}` : '/search'
    );
  };

  return (
    <>
      <PageHeader
        title="Search"
        description="Find recipes, ingredients, tools, leftovers, locations, and cookbooks."
      />
      <SearchTypeahead
        autoFocus={!query}
        formLabel="Inventory search"
        inputLabel="Search inventory"
        items={items}
        value={input}
        variant="page"
        onSubmit={submit}
        onValueChange={setInput}
      />
      {query ? (
        <section aria-live="polite" aria-label="Search results">
          <p className={styles.summary}>
            {results.length} {results.length === 1 ? 'result' : 'results'} for{' '}
            <strong>{query}</strong>
          </p>
          {results.length > 0 ? (
            <div className={styles.results}>
              {resultGroups.map((group) => (
                <section
                  aria-label={`${group.type} results`}
                  className={styles.resultGroup}
                  key={group.type}
                >
                  <h2>{group.heading}</h2>
                  <div className={styles.resultGrid}>
                    {group.matches.map((result) => {
                      const Icon = result.icon;
                      return (
                        <Link
                          className={`${styles.result} wm-card`}
                          key={`${result.type}-${result.id}`}
                          to={result.to}
                        >
                          <span className={styles.resultType}>
                            <Icon aria-hidden="true" size={20} />
                            <span className="sr-only">{result.type}</span>
                          </span>
                          <strong>
                            <HighlightedSearchText
                              matches={result.titleMatches}
                              text={result.title}
                            />
                          </strong>
                          <span>
                            <HighlightedSearchText
                              matches={result.contextMatches}
                              text={result.context}
                            />
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="wm-empty-state">
              <h2>No matches found</h2>
              <p>Try a name, category, tag, room, or storage location.</p>
            </div>
          )}
        </section>
      ) : (
        <div className="wm-empty-state">
          <Search aria-hidden="true" size={32} />
          <h2>Search everything</h2>
          <p>Enter a term to search your inventory and recipe catalog.</p>
        </div>
      )}
    </>
  );
}
