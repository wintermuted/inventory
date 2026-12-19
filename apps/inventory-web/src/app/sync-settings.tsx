import { useMemo, useState } from 'react';

import { InventorySyncClient } from './sync-client';
import {
  cancelGuestInventoryImport,
  confirmGuestInventoryImportToAccount,
  previewGuestInventoryImport,
  registerAccountDevice,
  synchronizeInventory,
  type AccountDeviceSession,
  type InventorySyncResult,
} from './sync-runtime';

const ACCESS_TOKEN_STORAGE_KEY = 'inventory-api-access-token';
const API_URL_STORAGE_KEY = 'inventory-api-base-url';
const DEVICE_ID_STORAGE_KEY = 'inventory-sync-device-id';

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

/** Returns a status message with the number of changes pushed and pulled. */
function syncSummary(result: InventorySyncResult): string {
  return `Synced inventory: pushed ${result.pushed.toString()} local change${
    result.pushed === 1 ? '' : 's'
  } and pulled ${result.pulled.toString()} remote change${
    result.pulled === 1 ? '' : 's'
  }.`;
}

/**
 * Returns a comma-separated list of the nonzero record counts by type, such
 * as `2 recipes, 5 ingredients`, or `none` if every count is zero.
 */
function countSummary(counts: Record<string, number>): string {
  return (
    Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => `${count.toString()} ${type}`)
      .join(', ') || 'none'
  );
}

/**
 * Lets the user connect this browser to the Inventory API, sync inventory
 * changes, and preview, confirm or cancel copying local guest data into
 * their account.
 *
 * Saves the API URL and access token in local storage when a sync or import
 * starts, and calls `onSyncComplete` after a sync or import changes local
 * data.
 */
export function SyncSettings({
  onSyncComplete,
}: {
  onSyncComplete: () => Promise<void>;
}) {
  const configuredApiBaseUrl = useMemo(getConfiguredSyncApiBaseUrl, []);
  const [apiBaseUrl, setApiBaseUrl] = useState(
    () =>
      configuredApiBaseUrl ?? localStorage.getItem(API_URL_STORAGE_KEY) ?? ''
  );
  const [accessToken, setAccessToken] = useState(
    () => localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) ?? ''
  );
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    importId: string;
    session: AccountDeviceSession;
    localCounts: Record<string, number>;
    cloudCounts: Record<string, number>;
  }>();

  function createClient(): InventorySyncClient {
    const trimmedApiBaseUrl = apiBaseUrl.trim().replace(/\/+$/, '');
    if (!trimmedApiBaseUrl) {
      throw new Error('Enter the Inventory API URL before syncing.');
    }
    if (!accessToken.trim()) {
      throw new Error('Enter an access token before syncing.');
    }
    localStorage.setItem(API_URL_STORAGE_KEY, trimmedApiBaseUrl);
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    return new InventorySyncClient({
      baseUrl: trimmedApiBaseUrl,
      accessToken,
    });
  }

  async function handleSync(): Promise<void> {
    setSyncing(true);
    setError('');
    setStatus('Connecting to the Inventory API...');
    try {
      const client = createClient();
      await registerAccountDevice(
        client,
        getOrCreateSyncDeviceId(),
        'Inventory web'
      );
      setStatus('Syncing local changes and pulling remote updates...');
      const result = await synchronizeInventory(client);
      await onSyncComplete();
      setStatus(syncSummary(result));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Inventory sync failed.'
      );
      setStatus('');
    } finally {
      setSyncing(false);
    }
  }

  async function handlePreviewImport(): Promise<void> {
    setSyncing(true);
    setError('');
    setStatus('Preparing local inventory import preview...');
    try {
      const result = await previewGuestInventoryImport(
        createClient(),
        getOrCreateSyncDeviceId(),
        'Inventory web'
      );
      setPendingImport({
        importId: result.preview.importId,
        session: result.session,
        localCounts: result.preview.localCounts,
        cloudCounts: result.preview.cloudCounts,
      });
      setStatus('Review the import preview before copying local data.');
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Inventory import failed.'
      );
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
    setStatus('Copying local inventory into your account...');
    try {
      const result = await confirmGuestInventoryImportToAccount(
        createClient(),
        pendingImport.session,
        pendingImport.importId
      );
      setPendingImport(undefined);
      await onSyncComplete();
      setStatus(`Import complete. ${syncSummary(result)}`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Inventory import failed.'
      );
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
      setStatus('Import cancelled. Your local guest inventory is unchanged.');
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Inventory import failed.'
      );
      setStatus('');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="wm-card settings-card" aria-labelledby="cloud-sync">
      <h2 id="cloud-sync">Cloud sync</h2>
      {configuredApiBaseUrl ? (
        <p>
          Connect this browser to the configured Inventory API at{' '}
          <code>{configuredApiBaseUrl}</code>. The app remains local-first:
          edits are saved locally first, then pushed when you sync.
        </p>
      ) : (
        <p>
          Enter an Inventory API URL to test account-backed sync. Production
          builds can preconfigure this with <code>VITE_INVENTORY_API_URL</code>.
        </p>
      )}
      <label className="field-label" htmlFor="inventory-api-url">
        API base URL
      </label>
      <input
        id="inventory-api-url"
        className="input"
        type="url"
        value={apiBaseUrl}
        onChange={(event) => setApiBaseUrl(event.target.value)}
      />
      <label className="field-label" htmlFor="inventory-access-token">
        Access token
      </label>
      <input
        id="inventory-access-token"
        className="input"
        type="password"
        autoComplete="off"
        value={accessToken}
        onChange={(event) => setAccessToken(event.target.value)}
      />
      <button
        className="btn btn-sm btn-primary"
        type="button"
        disabled={syncing}
        onClick={() => void handleSync()}
      >
        {syncing ? 'Syncing...' : 'Connect and sync'}
      </button>
      <button
        className="btn btn-sm btn-secondary-neutral"
        type="button"
        disabled={syncing}
        onClick={() => void handlePreviewImport()}
      >
        Preview guest import
      </button>
      {pendingImport ? (
        <div role="status">
          <p>
            Local records ready to import:{' '}
            {countSummary(pendingImport.localCounts)}.
          </p>
          <p>
            Cloud records already present:{' '}
            {countSummary(pendingImport.cloudCounts)}.
          </p>
          <button
            className="btn btn-sm btn-primary"
            type="button"
            disabled={syncing}
            onClick={() => void handleConfirmImport()}
          >
            Confirm import
          </button>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            disabled={syncing}
            onClick={() => void handleCancelImport()}
          >
            Cancel import
          </button>
        </div>
      ) : null}
      {status ? <p role="status">{status}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
