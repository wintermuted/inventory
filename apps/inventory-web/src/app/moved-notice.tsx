import { useFormatters } from '@inventory/i18n';
import { useId } from 'react';
import { Trans } from 'react-i18next';
import { Link } from 'react-router-dom';
import styles from './moved-notice.module.css';

/** Props for {@link MovedNotice}. */
export interface MovedNoticeProps {
  /** The app's new address, with a trailing slash. */
  to: string;
  /** The last day the old address serves the app, as `YYYY-MM-DD`. */
  stopDate: string;
}

/**
 * Tells readers at the old address that Inventory has moved: it links to the
 * new address, which they open when they choose, asks them to back up their
 * inventory here and restore it there, and says the day this address stops
 * serving the app.
 *
 * Its "back it up here" link opens Settings' Back up and restore section.
 * Nothing redirects or counts down.
 */
export function MovedNotice({ to, stopDate }: MovedNoticeProps) {
  const { formatDate } = useFormatters();
  const headlineId = useId();
  const address = new URL(to).host;
  // The day is the same everywhere, so it's formatted in UTC, where it starts.
  const date = formatDate(new Date(`${stopDate}T00:00:00Z`), {
    dateStyle: 'long',
    timeZone: 'UTC',
  });

  return (
    <aside className={styles.notice} aria-labelledby={headlineId}>
      <div className="wm-alert wm-alert-info">
        <p id={headlineId} className={styles.headline}>
          <Trans
            i18nKey="app.moved.headline"
            values={{ address }}
            components={{
              site: (
                <a href={to} dir="ltr" translate="no">
                  {address}
                </a>
              ),
            }}
          />
        </p>
        <p className={styles.details}>
          <Trans
            i18nKey="app.moved.details"
            values={{ date }}
            components={{
              backup: <Link to="/settings#backup" />,
              date: <bdi />,
            }}
          />
        </p>
      </div>
    </aside>
  );
}
