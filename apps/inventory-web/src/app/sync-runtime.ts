import {
  acknowledgeSyncMutations,
  applyRemoteRecords,
  getSyncMetadata,
  readSyncOutbox,
  useAccountInventoryPartition as activateAccountInventoryPartition,
} from '@inventory/data-access';
import type {
  PullRequest,
  PullResponse,
  PushRequest,
  PushResponse,
  RegisterDeviceRequest,
  RegisterDeviceResponse,
} from '@inventory/sync-contracts';

export interface InventorySyncRuntimeClient {
  registerDevice(
    request: RegisterDeviceRequest
  ): Promise<RegisterDeviceResponse>;
  push(request: PushRequest): Promise<PushResponse>;
  pull(request: PullRequest): Promise<PullResponse>;
}

export interface AccountDeviceSession {
  accountId: string;
  deviceId: string;
  cursor: string | null;
}

export interface InventorySyncResult {
  pushed: number;
  pulled: number;
  cursor: string | null;
  hasMore: boolean;
}

export async function registerAccountDevice(
  client: InventorySyncRuntimeClient,
  deviceId: string,
  displayName?: string
): Promise<AccountDeviceSession> {
  const registration = await client.registerDevice({ deviceId, displayName });
  await activateAccountInventoryPartition(
    registration.accountId,
    registration.deviceId
  );
  return {
    accountId: registration.accountId,
    deviceId: registration.deviceId,
    cursor: registration.cursor,
  };
}

export async function synchronizeInventory(
  client: InventorySyncRuntimeClient,
  options: { pushLimit?: number; pullLimit?: number } = {}
): Promise<InventorySyncResult> {
  const metadata = await getSyncMetadata();
  if (!metadata) {
    throw new Error('Connect an account before syncing inventory.');
  }

  const pushLimit = options.pushLimit ?? 100;
  const pullLimit = options.pullLimit ?? 500;
  const pending = await readSyncOutbox(pushLimit);
  if (pending.length > 0) {
    const push = await client.push({
      deviceId: metadata.deviceId,
      mutations: pending,
    });
    await acknowledgeSyncMutations(push.acknowledgements, push.cursor);
  }

  const latestMetadata = await getSyncMetadata();
  if (!latestMetadata) {
    throw new Error('The account partition was closed during sync.');
  }

  let cursor = latestMetadata.pullCursor;
  let pulled = 0;
  let hasMore = false;
  do {
    const pull = await client.pull({
      deviceId: latestMetadata.deviceId,
      cursor,
      limit: pullLimit,
    });
    await applyRemoteRecords(pull.records, pull.nextCursor);
    cursor = pull.nextCursor;
    pulled += pull.records.length;
    hasMore = pull.hasMore;
  } while (hasMore);

  return {
    pushed: pending.length,
    pulled,
    cursor,
    hasMore,
  };
}
