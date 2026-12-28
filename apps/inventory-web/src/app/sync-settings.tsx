import { useFormatters, type Formatters } from '@inventory/i18n';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { InventorySyncClient, InventorySyncError } from './sync-client';
import { syncErrorMessage } from './sync-error-message';
import {
  cancelGuestInventoryImport,
  confirmGuestInventoryImportToAccount,
  previewGuestInventoryImport,
  registerAccountDevice,
  synchronizeInventory,
  type AccountDeviceSession,
} from './sync-runtime';

/**
 * The local storage key where earlier versions saved the access token. Only
 * {@link forgetSavedAccessToken} uses it now.
 */
const ACCESS_TOKEN_STORAGE_KEY = 'inventory-api-access-token';
const API_URL_STORAGE_KEY = 'inventory-api-base-url';
const DEVICE_ID_STORAGE_KEY = 'inventory-sync-device-id';

/**
 * Removes an access token that an earlier version saved in local storage.
 * Access tokens now stay in memory, as ADR 0003 requires.
 */
export function forgetSavedAccessToken(): void {
  localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
}

/**
 * The access token the reader entered. It lasts while the page is open, so
 * moving between pages keeps it, but it is never written to storage.
 */
let accessTokenInMemory = '';

/**
 * Returns the Inventory API URL set at build time through
 * `VITE_INVENTORY_API_URL`, without trailing slashes, or `null` if it is not
 * set.
 */
export function getConfiguredSyncApiBaseUrl(): string | null {
  const configured = import.meta.env.VITE_INVENTORY_API_URL;
  return typeof configured === 'string' && configured.trim()
    ? configured.trim().replace(/\/+$/, '')
    : null;
}

/**
 * Returns this browser's sync device ID from local storage, creating and
 * saving a new one on first use.
 */
function getOrCreateSyncDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing) {
    return existing;
  }
  const deviceId = `device-${crypto.randomUUID()}`;
  localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  return deviceId;
}

/**
 * Returns a record count with its type name, such as `2 recipe books`.
 *
 * @param t - The translation function to use.
 * @param type - A sync entity type, such as `recipeBook`. Unknown types are
 *   counted as other records.
 * @param count - The number of records.
 */
function recordCount(t: TFunction, type: string, count: number): string {
  switch (type) {
    case 'ingredient':
      return t('app.sync.records.ingredient', { count });
    case 'tool':
      return t('app.sync.records.tool', { count });
    case 'recipe':
      return t('app.sync.records.recipe', { count });
    case 'recipeBook':
      return t('app.sync.records.recipeBook', { count });
    case 'leftover':
      return t('app.sync.records.leftover', { count });
    case 'location':
      return t('app.sync.records.location', { count });
    case 'mealPlanEntry':
      return t('app.sync.records.mealPlanEntry', { count });
    case 'mealPlanCandidate':
      return t('app.sync.records.mealPlanCandidate', { count });
    default:
      return t('app.sync.records.other', { count });
  }
}

/**
 * Returns a list of the nonzero record counts by type, such as
 * `2 recipes, 5 ingredients`, or `none` if every count is zero.
 */
function countSummary(
  t: TFunction,
  formatList: Formatters['formatList'],
  counts: Record<string, number>
): string {
  const items = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([type, count]) => recordCount(t, type, count));
  return items.length > 0
    ? formatList(items, { type: 'unit', style: 'short' })
    : t('app.sync.noRecords');
}

/**
 * Lets the user connect this browser to the Inventory API, sync inventory
 * changes, and preview, confirm or cancel copying local guest data into
 * their account.
 *
 * Saves the API URL in local storage when a sync or import starts, and keeps
 * the access token in memory only, so the reader enters it again after the
 * page reloads. Calls `onSyncComplete` after a sync or import changes local
 * data.
 */
export function SyncSettings({
  onSyncComplete,
}: {
  onSyncComplete: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { formatList } = useFormatters();
  const configuredApiBaseUrl = useMemo(getConfiguredSyncApiBaseUrl, []);
  const [apiBaseUrl, setApiBaseUrl] = useState(
    () =>
      configuredApiBaseUrl ?? localStorage.getItem(API_URL_STORAGE_KEY) ?? ''
  );
  const [accessToken, setAccessToken] = useState(() => accessTokenInMemory);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    importId: string;
    session: AccountDeviceSession;
    localCounts: Record<string, number>;
    existingCounts: Record<string, number>;
    updateCounts: Record<string, number>;
    cloudCounts: Record<string, number>;
  }>();

  function createClient(): InventorySyncClient {
    const trimmedApiBaseUrl = apiBaseUrl.trim().replace(/\/+$/, '');
    if (!trimmedApiBaseUrl) {
      throw new InventorySyncError(
        'missing-api-url',
        'Enter the Inventory API URL before syncing.'
      );
    }
    if (!accessToken.trim()) {
      throw new InventorySyncError(
        'missing-access-token',
        'Enter an access token before syncing.'
      );
    }
    localStorage.setItem(API_URL_STORAGE_KEY, trimmedApiBaseUrl);
    return new InventorySyncClient({
      baseUrl: trimmedApiBaseUrl,
      accessToken,
    });
  }

  async function handleSync(): Promise<void> {
    setSyncing(true);
    setError('');
    setStatus(t('app.sync.status.connecting'));
    try {
      const client = createClient();
      await registerAccountDevice(
        client,
        getOrCreateSyncDeviceId(),
        'Inventory web'
      );
      setStatus(t('app.sync.status.syncing'));
      const result = await synchronizeInventory(client);
      await onSyncComplete();
      setStatus(
        t('app.sync.summary', { pushed: result.pushed, pulled: result.pulled })
      );
    } catch (caught) {
      setError(syncErrorMessage(t, caught, 'sync'));
      setStatus('');
    } finally {
      setSyncing(false);
    }
  }

  async function handlePreviewImport(): Promise<void> {
    setSyncing(true);
    setError('');
    setStatus(t('app.sync.status.preparingImport'));
    try {
      const result = await previewGuestInventoryImport(
        createClient(),
        getOrCreateSyncDeviceId(),
        'Inventory web'
      );
      if (result.conflicts.length > 0) {
        setPendingImport(undefined);
        setError(
          t('app.sync.importConflicts', {
            count: result.conflicts.length,
            names: formatList(
              result.conflicts.map(({ name }) => name),
              { type: 'conjunction' }
            ),
          })
        );
        setStatus('');
        return;
      }
      if (!result.preview) {
        setPendingImport(undefined);
        setStatus(t('app.sync.status.nothingToImport'));
        return;
      }
      setPendingImport({
        importId: result.preview.importId,
        session: result.session,
        localCounts: result.preview.localCounts,
        existingCounts: result.existingCounts,
        updateCounts: result.updateCounts,
        cloudCounts: result.preview.cloudCounts,
      });
      setStatus(t('app.sync.status.reviewImport'));
    } catch (caught) {
      setError(syncErrorMessage(t, caught, 'import'));
      setStatus('');
    } finally {
      setSyncing(false);
    }
  }

  async function handleConfirmImport(): Promise<void> {
    if (!pendingImport) {
      return;
    }
    setSyncing(true);
    setError('');
    setStatus(t('app.sync.status.importing'));
    try {
      const result = await confirmGuestInventoryImportToAccount(
        createClient(),
        pendingImport.session,
        pendingImport.importId
      );
      setPendingImport(undefined);
      await onSyncComplete();
      setStatus(
        t('app.sync.importSummary', {
          pushed: result.pushed,
          pulled: result.pulled,
        })
      );
    } catch (caught) {
      setError(syncErrorMessage(t, caught, 'import'));
      setStatus('');
    } finally {
      setSyncing(false);
    }
  }

  async function handleCancelImport(): Promise<void> {
    if (!pendingImport) {
      return;
    }
    setSyncing(true);
    setError('');
    try {
      await cancelGuestInventoryImport(
        createClient(),
        pendingImport.session,
        pendingImport.importId
      );
      setPendingImport(undefined);
      setStatus(t('app.sync.status.importCancelled'));
    } catch (caught) {
      setError(syncErrorMessage(t, caught, 'import'));
      setStatus('');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="wm-card settings-card" aria-labelledby="cloud-sync">
      <h2 id="cloud-sync">{t('app.sync.heading')}</h2>
      {configuredApiBaseUrl ? (
        <p>
          <Trans
            i18nKey="app.sync.configuredDescription"
            values={{ url: configuredApiBaseUrl }}
            components={{ code: <code dir="auto" translate="no" /> }}
          />
        </p>
      ) : (
        <p>
          <Trans
            i18nKey="app.sync.unconfiguredDescription"
            values={{ variable: 'VITE_INVENTORY_API_URL' }}
            components={{ code: <code dir="auto" translate="no" /> }}
          />
        </p>
      )}
      <label className="field-label" htmlFor="inventory-api-url">
        {t('app.sync.apiUrlLabel')}
      </label>
      <input
        dir="auto"
        id="inventory-api-url"
        className="input"
        type="url"
        value={apiBaseUrl}
        onChange={(event) => setApiBaseUrl(event.target.value)}
      />
      <label className="field-label" htmlFor="inventory-access-token">
        {t('app.sync.accessTokenLabel')}
      </label>
      <input
        id="inventory-access-token"
        className="input"
        type="password"
        autoComplete="off"
        aria-describedby="inventory-access-token-hint"
        value={accessToken}
        onChange={(event) => {
          accessTokenInMemory = event.target.value;
          setAccessToken(event.target.value);
        }}
      />
      <p id="inventory-access-token-hint" className="wm-field-hint">
        {t('app.sync.accessTokenHint')}
      </p>
      <button
        className="btn btn-sm btn-primary"
        type="button"
        disabled={syncing}
        onClick={() => void handleSync()}
      >
        {syncing ? t('app.sync.syncingButton') : t('app.sync.syncButton')}
      </button>
      <button
        className="btn btn-sm btn-secondary-neutral"
        type="button"
        disabled={syncing}
        onClick={() => void handlePreviewImport()}
      >
        {t('app.sync.previewImportButton')}
      </button>
      {pendingImport ? (
        <div role="status">
          <p>
            {t('app.sync.localRecords', {
              summary: countSummary(t, formatList, pendingImport.localCounts),
            })}
          </p>
          <p>
            {t('app.sync.existingRecords', {
              summary: countSummary(
                t,
                formatList,
                pendingImport.existingCounts
              ),
            })}
          </p>
          {Object.values(pendingImport.updateCounts).some(
            (count) => count > 0
          ) ? (
            <p>
              {t('app.sync.joinedRecords', {
                summary: countSummary(
                  t,
                  formatList,
                  pendingImport.updateCounts
                ),
              })}
            </p>
          ) : null}
          <p>
            {t('app.sync.cloudRecords', {
              summary: countSummary(t, formatList, pendingImport.cloudCounts),
            })}
          </p>
          <button
            className="btn btn-sm btn-primary"
            type="button"
            disabled={syncing}
            onClick={() => void handleConfirmImport()}
          >
            {t('app.sync.confirmImportButton')}
          </button>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            disabled={syncing}
            onClick={() => void handleCancelImport()}
          >
            {t('app.sync.cancelImportButton')}
          </button>
        </div>
      ) : null}
      {status ? <p role="status">{status}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
