import { normalizeName } from '@inventory/domain';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import styles from './feature-recipes.module.css';

/**
 * Shows tags as badge links to each tag's page, or "None" when there are no
 * tags.
 *
 * Links use the normalized tag name. `separator` is shown between tags and
 * defaults to the reader's list separator, `', '` in English.
 */
export function TagLinks({
  tags,
  separator,
}: {
  tags: string[];
  separator?: string;
}) {
  const { t } = useTranslation();
  if (tags.length === 0) {
    return <>{t('recipes.tagLinks.none')}</>;
  }
  const shownSeparator = separator ?? t('recipes.tagLinks.separator');
  return (
    <span className={styles.tagLinks}>
      {tags.map((tag, index) => (
        <span key={tag}>
          {index > 0 ? shownSeparator : null}
          <Link
            className="wm-badge"
            dir="auto"
            translate="no"
            to={`/tags/${encodeURIComponent(normalizeName(tag))}`}
          >
            {tag}
          </Link>
        </span>
      ))}
    </span>
  );
}
