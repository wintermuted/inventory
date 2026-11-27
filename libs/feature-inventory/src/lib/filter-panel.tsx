import { SlidersHorizontal, X } from 'lucide-react';
import { FilterPanel as SharedFilterPanel } from '@wintermuted/ui-react';
import type { ReactNode } from 'react';
import styles from './filter-panel.module.css';

interface FilterPanelProps {
  children: ReactNode;
  search: ReactNode;
  summary?: ReactNode;
}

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
