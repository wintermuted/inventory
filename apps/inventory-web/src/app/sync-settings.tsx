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
const DEVICE_ID_STORAGE_KEY = 'inventory-sync-device-id';

export function getConfiguredSyncApiBaseUrl(): string | null {
  const configured = import.meta.env.VITE_INVENTORY_API_URL;
  return typeof configured === 'string' && configured.trim()
    ? configured.trim().replace(/\/+$/, '')
    : null;
}

function getOrCreateSyncDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing) {
    return existing;
  }
  const deviceId = `device-${crypto.randomUUID()}`;
  localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  return deviceId;
}

function syncSummary(result: InventorySyncResult): string {
  return `Synced inventory: pushed ${result.pushed.toString()} local change${
    result.pushed === 1 ? '' : 's'
  } and pulled ${result.pulled.toString()} remote change${
    result.pulled === 1 ? '' : 's'
  }.`;
}

function countSummary(counts: Record<string, number>): string {
  return (
    Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => `${count.toString()} ${type}`)
      .join(', ') || 'none'
  );
}

export function SyncSettings({
  onSyncComplete,
}: {
  onSyncComplete: () => Promise<void>;
}) {
  const apiBaseUrl = useMemo(getConfiguredSyncApiBaseUrl, []);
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
    if (!apiBaseUrl) {
      throw new Error('Cloud sync is not configured for this build.');
    }
    if (!accessToken.trim()) {
      throw new Error('Enter an access token before syncing.');
    }
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    return new InventorySyncClient({
      baseUrl: apiBaseUrl,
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
      {apiBaseUrl ? (
        <>
          <p>
            Connect this browser to the configured Inventory API at{' '}
            <code>{apiBaseUrl}</code>. The app remains local-first: edits are
            saved locally first, then pushed when you sync.
          </p>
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
        </>
      ) : (
        <p>
          Cloud sync is not configured for this build. Set{' '}
          <code>VITE_INVENTORY_API_URL</code> when building the web app to
          enable account-backed sync.
        </p>
      )}
      {status ? <p role="status">{status}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
