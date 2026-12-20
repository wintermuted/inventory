import { SlidersHorizontal, X } from 'lucide-react';
import { FilterPanel as SharedFilterPanel } from '@wintermuted/ui-react';
import type { ReactNode } from 'react';
import styles from './filter-panel.module.css';

/** Props for {@link FilterPanel}. */
interface FilterPanelProps {
  /** The filter controls shown inside the collapsible panel. */
  children: ReactNode;
  /** The search field shown next to the filters toggle. */
  search: ReactNode;
  /** A summary of the active filters. Nothing is shown when omitted. */
  summary?: ReactNode;
}

/**
 * Shows a search field with a toggle that opens a panel of filter controls,
 * using the shared filter panel with inventory labels, icons and styles.
 */
export function FilterPanel({ children, search, summary }: FilterPanelProps) {
  return (
    <SharedFilterPanel
      search={search}
      summary={summary}
      labels={{
        toggle: 'Filters',
        panel: 'Filter controls',
        title: 'Filters',
        dismiss: 'Dismiss filters',
        close: 'Close filters',
      }}
      toggleIcon={<SlidersHorizontal aria-hidden="true" size={18} />}
      closeIcon={<X aria-hidden="true" size={20} />}
      classNames={{
        ...styles,
        toggle: `btn btn-sm btn-secondary-neutral ${styles.toggle}`,
      }}
    >
      {children}
    </SharedFilterPanel>
  );
}
