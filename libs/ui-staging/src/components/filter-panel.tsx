import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface FilterPanelProps {
  children: ReactNode;
  search: ReactNode;
  summary?: ReactNode;
  labels: {
    toggle: string;
    panel: string;
    title: string;
    dismiss: string;
    close: string;
  };
  toggleIcon?: ReactNode;
  closeIcon?: ReactNode;
  classNames?: Partial<
    Record<
      | 'toolbar'
      | 'search'
      | 'toggle'
      | 'toggleLabel'
      | 'scrim'
      | 'controls'
      | 'controlsOpen'
      | 'panelHeader'
      | 'close'
      | 'summary',
      string
    >
  >;
}

export function FilterPanel({
  children,
  search,
  summary,
  labels,
  toggleIcon,
  closeIcon,
  classNames = {},
}: FilterPanelProps) {
  const controlsId = useId();
  const [expanded, setExpanded] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closePanel = useCallback(() => {
    setExpanded(false);
    toggleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [closePanel, expanded]);

  return (
    <div className={classNames.toolbar}>
      <div className={classNames.search}>{search}</div>
      <button
        ref={toggleRef}
        aria-label={labels.toggle}
        aria-controls={controlsId}
        aria-expanded={expanded}
        className={classNames.toggle}
        type="button"
        onClick={() => setExpanded((current) => !current)}
      >
        {toggleIcon}
        <span className={classNames.toggleLabel}>{labels.toggle}</span>
      </button>
      {expanded ? (
        <button
          aria-label={labels.dismiss}
          className={classNames.scrim}
          type="button"
          onClick={closePanel}
        />
      ) : null}
      <aside
        aria-label={labels.panel}
        className={[
          classNames.controls,
          expanded ? classNames.controlsOpen : '',
        ]
          .filter(Boolean)
          .join(' ')}
        id={controlsId}
      >
        <div className={classNames.panelHeader}>
          <strong>{labels.title}</strong>
          <button
            aria-label={labels.close}
            className={classNames.close}
            type="button"
            onClick={closePanel}
          >
            {closeIcon ?? labels.close}
          </button>
        </div>
        {children}
      </aside>
      {summary ? <div className={classNames.summary}>{summary}</div> : null}
    </div>
  );
}
