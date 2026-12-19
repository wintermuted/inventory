import { normalizeName } from '@inventory/domain';
import { Link } from 'react-router-dom';
import styles from './feature-recipes.module.css';

/**
 * Shows tags as badge links to each tag's page, or "None" when there are no
 * tags.
 *
 * Links use the normalized tag name. `separator` is shown between tags and
 * defaults to `', '`.
 */
export function TagLinks({
  tags,
  separator = ', ',
}: {
  tags: string[];
  separator?: string;
}) {
  if (tags.length === 0) {
    return <>None</>;
  }
  return (
    <span className={styles.tagLinks}>
      {tags.map((tag, index) => (
        <span key={tag}>
          {index > 0 ? separator : null}
          <Link
            className="wm-badge"
            to={`/tags/${encodeURIComponent(normalizeName(tag))}`}
          >
            {tag}
          </Link>
        </span>
      ))}
    </span>
  );
}
