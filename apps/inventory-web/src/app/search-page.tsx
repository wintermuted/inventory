import { useFormatters } from '@inventory/i18n';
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
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { searchKindLabels, type SearchKind } from './search-items';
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
  const { t } = useTranslation();
  const { compare } = useFormatters();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const query = searchParams.get('q')?.trim() ?? '';
  const [input, setInput] = useState(query);

  useEffect(() => {
    setInput(query);
  }, [query]);

  const results = useMemo(
    () => fuzzySearchItems(items, query, compare),
    [compare, items, query]
  );
  const resultGroups = useMemo(() => groupSearchMatches(results), [results]);

  const submit = (nextQuery: string) => {
    navigate(
      nextQuery ? `/search?q=${encodeURIComponent(nextQuery)}` : '/search'
    );
  };

  return (
    <>
      <PageHeader
        title={t('app.search.title')}
        description={t('app.search.description')}
      />
      <SearchTypeahead
        autoFocus={!query}
        formLabel={t('app.search.formLabel')}
        inputLabel={t('app.search.inputLabel')}
        items={items}
        value={input}
        variant="page"
        onSubmit={submit}
        onValueChange={setInput}
      />
      {query ? (
        <section aria-live="polite" aria-label={t('app.search.results')}>
          <p className={styles.summary}>
            <Trans
              i18nKey="app.search.summary"
              count={results.length}
              values={{ query }}
              components={{ strong: <strong dir="auto" translate="no" /> }}
            />
          </p>
          {results.length > 0 ? (
            <div className={styles.results}>
              {resultGroups.map((group) => (
                <section
                  aria-label={
                    searchKindLabels(t, group.type as SearchKind).results
                  }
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
                            <span className="sr-only">{result.typeLabel}</span>
                          </span>
                          <strong dir="auto" translate="no">
                            <HighlightedSearchText
                              matches={result.titleMatches}
                              text={result.title}
                            />
                          </strong>
                          <span dir="auto" translate="no">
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
              <h2>{t('app.search.noMatchesTitle')}</h2>
              <p>{t('app.search.noMatchesHint')}</p>
            </div>
          )}
        </section>
      ) : (
        <div className="wm-empty-state">
          <Search aria-hidden="true" size={32} />
          <h2>{t('app.search.emptyTitle')}</h2>
          <p>{t('app.search.emptyHint')}</p>
        </div>
      )}
    </>
  );
}
