import {
  acknowledgeSyncMutations,
  applyRemoteRecords,
  confirmGuestInventoryImport,
  getSyncMetadata,
  loadInventory,
  readSyncOutbox,
  useAccountInventoryPartition as activateAccountInventoryPartition,
  useGuestInventoryPartition as activateGuestInventoryPartition,
} from '@inventory/data-access';
import type {
  ImportPreview,
  PullRequest,
  PullResponse,
  PushRequest,
  PushResponse,
  RegisterDeviceRequest,
  RegisterDeviceResponse,
  SyncEntityCounts,
} from '@inventory/sync-contracts';

export interface InventorySyncRuntimeClient {
  registerDevice(
    request: RegisterDeviceRequest
  ): Promise<RegisterDeviceResponse>;
  push(request: PushRequest): Promise<PushResponse>;
  pull(request: PullRequest): Promise<PullResponse>;
  createImport(request: {
    deviceId: string;
    localCounts: SyncEntityCounts;
  }): Promise<ImportPreview>;
  confirmImport(
    importId: string,
    request: { deviceId: string; mutations: PushRequest['mutations'] }
  ): Promise<{ push: PushResponse }>;
  cancelImport(importId: string, deviceId: string): Promise<{ status: string }>;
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

export interface GuestImportPreviewResult {
  session: AccountDeviceSession;
  preview: ImportPreview;
}

function countSnapshotRecords(
  snapshot: Awaited<ReturnType<typeof loadInventory>>
): SyncEntityCounts {
  return {
    ingredient: snapshot.ingredients.length,
    tool: snapshot.tools.length,
    recipe: snapshot.recipes.length,
    recipeBook: snapshot.recipeBooks.length,
    leftover: snapshot.leftovers.length,
    location: snapshot.locations.length,
    mealPlanEntry: snapshot.mealPlanEntries.length,
    mealPlanCandidate: snapshot.mealPlanCandidates.length,
  };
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

export async function previewGuestInventoryImport(
  client: InventorySyncRuntimeClient,
  deviceId: string,
  displayName?: string
): Promise<GuestImportPreviewResult> {
  const guestSnapshot = await loadInventory();
  const session = await registerAccountDevice(client, deviceId, displayName);
  try {
    const preview = await client.createImport({
      deviceId: session.deviceId,
      localCounts: countSnapshotRecords(guestSnapshot),
    });
    return { session, preview };
  } finally {
    await activateGuestInventoryPartition();
  }
}

export async function confirmGuestInventoryImportToAccount(
  client: InventorySyncRuntimeClient,
  session: AccountDeviceSession,
  importId: string
): Promise<InventorySyncResult> {
  await activateGuestInventoryPartition();
  await confirmGuestInventoryImport(session.accountId, session.deviceId);
  const mutations = await readSyncOutbox(1_000);
  const confirmation = await client.confirmImport(importId, {
    deviceId: session.deviceId,
    mutations,
  });
  await acknowledgeSyncMutations(
    confirmation.push.acknowledgements,
    confirmation.push.cursor
  );
  return synchronizeInventory(client, { pushLimit: 1_000 });
}

export async function cancelGuestInventoryImport(
  client: InventorySyncRuntimeClient,
  session: AccountDeviceSession,
  importId: string
): Promise<void> {
  await client.cancelImport(importId, session.deviceId);
  await activateGuestInventoryPartition();
}
