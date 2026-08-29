import { useMemo, useState } from 'react';

import { InventorySyncClient } from './sync-client';
import {
  registerAccountDevice,
  synchronizeInventory,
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

  async function handleSync(): Promise<void> {
    if (!apiBaseUrl) {
      setError('Cloud sync is not configured for this build.');
      return;
    }
    if (!accessToken.trim()) {
      setError('Enter an access token before syncing.');
      return;
    }
    setSyncing(true);
    setError('');
    setStatus('Connecting to the Inventory API...');
    try {
      localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
      const client = new InventorySyncClient({
        baseUrl: apiBaseUrl,
        accessToken,
      });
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
