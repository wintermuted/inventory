import { SlidersHorizontal, X } from 'lucide-react';
import {
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import styles from './filter-panel.module.css';

interface FilterPanelProps {
  children: ReactNode;
  search: ReactNode;
  summary?: ReactNode;
}

export function FilterPanel({ children, search, summary }: FilterPanelProps) {
  const controlsId = useId();
  const [expanded, setExpanded] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const closePanel = useCallback(() => {
    setExpanded(false);
    toggleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!expanded) {
      return;
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePanel();
      }
    };

    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [closePanel, expanded]);

  return (
    <div className={styles.toolbar}>
      <div className={styles.search}>{search}</div>
      <button
        ref={toggleRef}
        aria-label="Filters"
        aria-controls={controlsId}
        aria-expanded={expanded}
        className={`btn btn-sm btn-secondary-neutral ${styles.toggle}`}
        type="button"
        onClick={() => setExpanded((current) => !current)}
      >
        <SlidersHorizontal aria-hidden="true" size={18} />
        <span className={styles.toggleLabel}>Filters</span>
      </button>
      {expanded ? (
        <button
          aria-label="Dismiss filters"
          className={styles.scrim}
          type="button"
          onClick={closePanel}
        />
      ) : null}
      <aside
        aria-label="Filter controls"
        className={`${styles.controls} ${expanded ? styles.controlsOpen : ''}`}
        id={controlsId}
      >
        <div className={styles.panelHeader}>
          <strong>Filters</strong>
          <button
            aria-label="Close filters"
            className={styles.close}
            type="button"
            onClick={closePanel}
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        {children}
      </aside>
      {summary ? <div className={styles.summary}>{summary}</div> : null}
    </div>
  );
}
