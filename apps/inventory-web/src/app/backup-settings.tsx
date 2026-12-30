import {
  exportInventoryBackup,
  getActiveInventoryPartition,
  InventoryBackupError,
  readInventoryBackup,
  restoreInventoryBackup,
  type InventoryBackup,
  type InventoryBackupProblem,
} from '@inventory/data-access';
import { useFormatters, type Formatters } from '@inventory/i18n';
import type { TFunction } from 'i18next';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

/**
 * How long a backup file's object URL is kept after its download starts, in
 * milliseconds. Some browsers read the file after `click()` returns.
 */
const DOWNLOAD_URL_LIFETIME_MS = 40_000;

/** A message about the last backup or restore that went as planned. */
type BackupNotice =
  | { kind: 'saved'; fileName: string }
  | { kind: 'restored'; exportedAt: string }
  | { kind: 'cancelled' };

/**
 * Why the last backup or restore didn't happen: a problem with the chosen
 * file, or a failure to read it, make a backup or restore one.
 */
interface BackupFailure {
  /** What went wrong. */
  problem:
    | InventoryBackupProblem
    | 'readFailed'
    | 'backupFailed'
    | 'restoreFailed';
  /** The app that made the file, for `otherApp`. */
  app?: string | null;
}

/** Props for {@link BackupSettings}. */
export interface BackupSettingsProps {
  /**
   * Called after a backup or restore, so the app shows the guest inventory
   * that both use.
   */
  onInventoryChange: () => Promise<void>;
}

/**
 * Returns the name of a backup file made at a time, with its local date, such
 * as `inventory-backup-2026-12-28.json`.
 */
function backupFileName(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `inventory-backup-${year}-${month}-${day}.json`;
}

/** Starts downloading a backup as a JSON file. */
function downloadBackup(backup: InventoryBackup, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([`${JSON.stringify(backup, null, 2)}\n`], {
      type: 'application/json',
    })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

/**
 * Returns the nonzero record counts in a backup, such as
 * `180 ingredients, 2 recipe books`, or `no records`.
 */
function backupSummary(
  t: TFunction,
  formatList: Formatters['formatList'],
  { data }: InventoryBackup
): string {
  const counts: [number, string][] = [
    [
      data.ingredients.length,
      t('app.backup.records.ingredient', { count: data.ingredients.length }),
    ],
    [
      data.tools.length,
      t('app.backup.records.tool', { count: data.tools.length }),
    ],
    [
      data.recipes.length,
      t('app.backup.records.recipe', { count: data.recipes.length }),
    ],
    [
      data.recipeBooks.length,
      t('app.backup.records.recipeBook', { count: data.recipeBooks.length }),
    ],
    [
      data.leftovers.length,
      t('app.backup.records.leftover', { count: data.leftovers.length }),
    ],
    [
      data.locations.length,
      t('app.backup.records.location', { count: data.locations.length }),
    ],
    [
      data.mealPlanEntries.length,
      t('app.backup.records.mealPlanEntry', {
        count: data.mealPlanEntries.length,
      }),
    ],
    [
      data.mealPlanCandidates.length,
      t('app.backup.records.mealPlanCandidate', {
        count: data.mealPlanCandidates.length,
      }),
    ],
  ];
  const items = counts.filter(([count]) => count > 0).map(([, text]) => text);
  return items.length > 0
    ? formatList(items, { type: 'unit', style: 'short' })
    : t('app.backup.noRecords');
}

/**
 * Lets the user download a backup of the guest inventory and replace the
 * guest inventory with a backup file, after reviewing what the file holds.
 *
 * Both work on the inventory this browser keeps without an account, and
 * switch to it if an account's inventory is showing. While one is, the
 * section says so, and that the account's changes are kept by syncing them,
 * not in a backup. Restoring a file another app made, or a newer version of
 * Inventory, is refused with a message saying why, and nothing changes.
 *
 * A link to `#backup`, such as the moved notice's, scrolls the section into
 * view and moves focus to it.
 */
export function BackupSettings({ onInventoryChange }: BackupSettingsProps) {
  const { t } = useTranslation();
  const { formatDate, formatList } = useFormatters();
  const { hash, key } = useLocation();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<InventoryBackup>();
  const [notice, setNotice] = useState<BackupNotice>();
  const [failure, setFailure] = useState<BackupFailure>();
  const section = useRef<HTMLElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  // Set when a restore ends, so focus returns to its button once enabled.
  const returnFocus = useRef(false);

  // Each link to #backup is a new location, so following one again, from
  // Settings itself too, focuses the section again. Focus waits a frame for
  // the shell, which scrolls to the top of a newly opened page after this.
  useEffect(() => {
    if (hash !== '#backup') {
      return;
    }
    const frame = requestAnimationFrame(() => section.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);

  useEffect(() => {
    if (pending) {
      reviewHeading.current?.focus();
    }
  }, [pending]);

  useEffect(() => {
    if (!busy && returnFocus.current) {
      returnFocus.current = false;
      restoreButton.current?.focus();
    }
  }, [busy]);

  const formatExportTime = (exportedAt: string) =>
    formatDate(new Date(exportedAt), {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  async function handleBackup(): Promise<void> {
    setBusy(true);
    setPending(undefined);
    setNotice(undefined);
    setFailure(undefined);
    try {
      const backup = await exportInventoryBackup();
      const fileName = backupFileName(new Date());
      downloadBackup(backup, fileName);
      setNotice({ kind: 'saved', fileName });
    } catch {
      setFailure({ problem: 'backupFailed' });
    } finally {
      setBusy(false);
      await onInventoryChange();
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clearing the choice lets the same file be chosen again.
    event.target.value = '';
    if (!file) {
      return;
    }
    setPending(undefined);
    setNotice(undefined);
    setFailure(undefined);
    let text: string;
    try {
      text = await file.text();
    } catch {
      setFailure({ problem: 'readFailed' });
      return;
    }
    try {
      setPending(readInventoryBackup(text));
    } catch (caught) {
      if (!(caught instanceof InventoryBackupError)) {
        throw caught;
      }
      setFailure({ problem: caught.problem, app: caught.app });
    }
  }

  async function handleReplace(backup: InventoryBackup): Promise<void> {
    setBusy(true);
    setFailure(undefined);
    try {
      await restoreInventoryBackup(backup);
      setNotice({ kind: 'restored', exportedAt: backup.exportedAt });
    } catch {
      setFailure({ problem: 'restoreFailed' });
    } finally {
      setPending(undefined);
      returnFocus.current = true;
      setBusy(false);
      await onInventoryChange();
    }
  }

  function handleCancel(): void {
    setPending(undefined);
    setNotice({ kind: 'cancelled' });
    restoreButton.current?.focus();
  }

  function noticeMessage(shown: BackupNotice): ReactNode {
    switch (shown.kind) {
      case 'saved':
        return (
          <Trans
            i18nKey="app.backup.saved"
            values={{ fileName: shown.fileName }}
            components={{ file: <bdi translate="no" /> }}
          />
        );
      case 'restored':
        return t('app.backup.restored', {
          date: formatExportTime(shown.exportedAt),
        });
      case 'cancelled':
        return t('app.backup.cancelled');
    }
  }

  function failureMessage(shown: BackupFailure): ReactNode {
    switch (shown.problem) {
      case 'malformed':
        return t('app.backup.errors.malformed');
      case 'otherApp':
        return (
          <Trans
            i18nKey="app.backup.errors.otherApp"
            values={{ app: shown.app }}
            components={{ app: <bdi translate="no" /> }}
          />
        );
      case 'newerSchema':
        return t('app.backup.errors.newerSchema');
      case 'invalidRecords':
        return t('app.backup.errors.invalidRecords');
      case 'readFailed':
        return t('app.backup.errors.readFailed');
      case 'backupFailed':
        return t('app.backup.errors.backupFailed');
      case 'restoreFailed':
        return t('app.backup.errors.restoreFailed');
    }
  }

  return (
    <section
      ref={section}
      id="backup"
      tabIndex={-1}
      className="wm-card settings-card"
      aria-labelledby="backup-inventory"
    >
      <h2 id="backup-inventory">{t('app.backup.heading')}</h2>
      <p>{t('app.backup.description')}</p>
      <p>{t('app.backup.excluded')}</p>
      {getActiveInventoryPartition().kind === 'account' ? (
        <p>{t('app.backup.accountInventory')}</p>
      ) : null}
      <button
        className="btn btn-sm btn-primary"
        type="button"
        disabled={busy}
        onClick={() => void handleBackup()}
      >
        {t('app.backup.backupButton')}
      </button>
      <button
        ref={restoreButton}
        className="btn btn-sm btn-secondary-neutral"
        type="button"
        disabled={busy}
        onClick={() => fileInput.current?.click()}
      >
        {t('app.backup.restoreButton')}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => void handleFile(event)}
      />
      {pending ? (
        <div
          className="backup-review"
          role="group"
          aria-labelledby="backup-review"
        >
          <h3 id="backup-review" ref={reviewHeading} tabIndex={-1}>
            {t('app.backup.reviewHeading')}
          </h3>
          <p>
            {t('app.backup.review', {
              date: formatExportTime(pending.exportedAt),
              summary: backupSummary(t, formatList, pending),
            })}
          </p>
          <p>{t('app.backup.replaceWarning')}</p>
          <button
            className="btn btn-sm btn-primary"
            type="button"
            disabled={busy}
            onClick={() => void handleReplace(pending)}
          >
            {t('app.backup.replaceButton')}
          </button>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            disabled={busy}
            onClick={handleCancel}
          >
            {t('app.backup.cancelButton')}
          </button>
        </div>
      ) : null}
      {notice ? <p role="status">{noticeMessage(notice)}</p> : null}
      {failure ? <p role="alert">{failureMessage(failure)}</p> : null}
    </section>
  );
}
