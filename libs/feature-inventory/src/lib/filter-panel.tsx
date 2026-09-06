import { SlidersHorizontal } from 'lucide-react';
import { ReactNode, useId, useState } from 'react';
import styles from './filter-panel.module.css';

interface FilterPanelProps {
  children: ReactNode;
  summary?: ReactNode;
}

export function FilterPanel({ children, summary }: FilterPanelProps) {
  const controlsId = useId();
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={styles.toolbar}>
      <button
        aria-controls={controlsId}
        aria-expanded={expanded}
        className={`btn btn-sm btn-secondary-neutral ${styles.toggle}`}
        type="button"
        onClick={() => setExpanded((current) => !current)}
      >
        <SlidersHorizontal aria-hidden="true" size={18} />
        Filters
      </button>
      <div
        className={`${styles.controls} ${expanded ? styles.controlsOpen : ''}`}
        id={controlsId}
      >
        {children}
      </div>
      {summary ? <div className={styles.summary}>{summary}</div> : null}
    </div>
  );
}
