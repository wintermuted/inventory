import {
  acknowledgeSyncMutations,
  applyRemoteRecords,
  confirmGuestInventoryImport,
  getSyncMetadata,
  loadInventory,
  readSyncOutbox,
  setSyncImportState,
  useAccountInventoryPartition as activateAccountInventoryPartition,
  useGuestInventoryPartition as activateGuestInventoryPartition,
} from '@inventory/data-access';
import {
  planGuestImport,
  type GuestImportConflict,
  type InventorySnapshot,
} from '@inventory/domain';
import {
  MAXIMUM_PUSH_BATCH_SIZE,
  type ImportPreview,
  type PullRequest,
  type PullResponse,
  type PushRequest,
  type PushResponse,
  type RegisterDeviceRequest,
  type RegisterDeviceResponse,
  type SyncEntityCounts,
} from '@inventory/sync-contracts';
import { InventorySyncError } from './sync-client';

/**
 * The Inventory API operations that the sync runtime needs, implemented by
 * `InventorySyncClient`.
 */
export interface InventorySyncRuntimeClient {
  /** Registers a device with the signed-in account. */
  registerDevice(
    request: RegisterDeviceRequest
  ): Promise<RegisterDeviceResponse>;
  /** Sends local changes to the account. */
  push(request: PushRequest): Promise<PushResponse>;
  /** Returns a page of the account's changes after a cursor. */
  pull(request: PullRequest): Promise<PullResponse>;
  /** Starts a guest data import and returns its preview. */
  createImport(request: {
    deviceId: string;
    localCounts: SyncEntityCounts;
  }): Promise<ImportPreview>;
  /** Confirms a previewed import and pushes its records to the account. */
  confirmImport(
    importId: string,
    request: { deviceId: string; mutations: PushRequest['mutations'] }
  ): Promise<{ push: PushResponse }>;
  /** Cancels a previewed import. */
  cancelImport(importId: string, deviceId: string): Promise<{ status: string }>;
}

/** A device registered with an account. */
export interface AccountDeviceSession {
  /** The account's ID. */
  accountId: string;
  /** The device's ID. */
  deviceId: string;
  /**
   * The device's pull cursor that the API returned at registration, or
   * `null` if there is none.
   */
  cursor: string | null;
}

/** The outcome of {@link synchronizeInventory}. */
export interface InventorySyncResult {
  /** The number of local changes pushed. */
  pushed: number;
  /** The number of remote records pulled and applied. */
  pulled: number;
  /** The pull cursor after the last page, or `null` if none was returned. */
  cursor: string | null;
  /** Whether the API reported more changes to pull. */
  hasMore: boolean;
}

/** The outcome of {@link previewGuestInventoryImport}. */
export interface GuestImportPreviewResult {
  /** The device registration used for the import. */
  session: AccountDeviceSession;
  /**
   * The import's ID, the counts of the guest records it copies, and the
   * counts of records already in the account. `null` when the account already
   * has every guest record, or when there are conflicts, in which case no
   * import is started.
   */
  preview: ImportPreview | null;
  /**
   * The counts of the guest records the account already has and the import
   * leaves unchanged.
   */
  existingCounts: SyncEntityCounts;
  /**
   * The counts of the account's records that the import changes: recipes it
   * adds to the recipe books it copies.
   */
  updateCounts: SyncEntityCounts;
  /**
   * The guest records with the name of a different account record, which
   * have to be renamed before anything can be imported.
   */
  conflicts: GuestImportConflict[];
}

/** Returns the number of records of each sync entity type in a snapshot. */
function countSnapshotRecords(snapshot: InventorySnapshot): SyncEntityCounts {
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

/**
 * Registers a device with the signed-in account and switches local storage
 * to that account's inventory partition.
 *
 * @param client - The API client.
 * @param deviceId - This browser's sync device ID.
 * @param displayName - The device name shown in the account. Omitted from
 *   the registration when left out.
 * @returns The account and device IDs and the device's pull cursor.
 */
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

/**
 * Pushes queued local changes in batches of `MAXIMUM_PUSH_BATCH_SIZE`, then
 * pulls and applies remote changes until the API has no more, in the active
 * account partition.
 *
 * Pushing stops when the outbox is empty or after `maxPushBatches` batches,
 * which defaults to `1`; changes still queued wait for the next sync.
 * `pullLimit`, the page size for each pull, defaults to `500`.
 *
 * @throws `InventorySyncError` if no account partition is active, or if it
 *   is closed during the sync.
 */
export async function synchronizeInventory(
  client: InventorySyncRuntimeClient,
  options: { maxPushBatches?: number; pullLimit?: number } = {}
): Promise<InventorySyncResult> {
  const metadata = await getSyncMetadata();
  if (!metadata) {
    throw new InventorySyncError(
      'account-not-connected',
      'Connect an account before syncing inventory.'
    );
  }

  const maxPushBatches = options.maxPushBatches ?? 1;
  const pullLimit = options.pullLimit ?? 500;
  let pushed = 0;
  for (let batch = 0; batch < maxPushBatches; batch += 1) {
    const pending = await readSyncOutbox(MAXIMUM_PUSH_BATCH_SIZE);
    if (pending.length === 0) {
      break;
    }
    const push = await client.push({
      deviceId: metadata.deviceId,
      mutations: pending,
    });
    await acknowledgeSyncMutations(push.acknowledgements, push.cursor);
    pushed += pending.length;
    if (pending.length < MAXIMUM_PUSH_BATCH_SIZE) {
      break;
    }
  }

  const latestMetadata = await getSyncMetadata();
  if (!latestMetadata) {
    throw new InventorySyncError(
      'partition-closed',
      'The account partition was closed during sync.'
    );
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
    pushed,
    pulled,
    cursor,
    hasMore,
  };
}

/**
 * Registers the device, syncs the account, and asks the API to preview
 * copying the guest records the account doesn't have yet. Switches back to
 * the guest partition afterwards, even if the preview fails.
 *
 * {@link planGuestImport} decides which guest records the import copies.
 * When the account already has all of them, or a guest record has the name
 * of a different account record, no import is started.
 *
 * @param client - The API client.
 * @param deviceId - This browser's sync device ID.
 * @param displayName - The device name shown in the account. Omitted from
 *   the registration when left out.
 */
export async function previewGuestInventoryImport(
  client: InventorySyncRuntimeClient,
  deviceId: string,
  displayName?: string
): Promise<GuestImportPreviewResult> {
  await activateGuestInventoryPartition();
  const guestSnapshot = await loadInventory();
  const session = await registerAccountDevice(client, deviceId, displayName);
  try {
    await synchronizeInventory(client);
    const { copy, existing, update, conflicts } = planGuestImport(
      guestSnapshot,
      await loadInventory()
    );
    const existingCounts = countSnapshotRecords(existing);
    const updateCounts = countSnapshotRecords(update);
    const localCounts = countSnapshotRecords(copy);
    if (
      conflicts.length > 0 ||
      Object.values(localCounts).every((count) => count === 0)
    ) {
      return {
        session,
        preview: null,
        existingCounts,
        updateCounts,
        conflicts,
      };
    }
    const preview = await client.createImport({
      deviceId: session.deviceId,
      localCounts,
    });
    return { session, preview, existingCounts, updateCounts, conflicts };
  } finally {
    await activateGuestInventoryPartition();
  }
}

/**
 * Copies the guest records the account doesn't have yet into the account
 * partition, confirms the import with the API, and then syncs. Leaves the
 * account partition active.
 *
 * The confirmation carries the first `MAXIMUM_PUSH_BATCH_SIZE` queued
 * changes. Once the API accepts it, `importId` is stored as the accepted
 * import, and the sync pushes every change queued up to then before it
 * resolves, in a bounded number of batches. Changes queued later, such as
 * edits made during the import, wait for the next sync.
 *
 * Calling it again with the same `importId` after a failure is safe. If that
 * import was already accepted, it isn't confirmed again; the remaining changes
 * go as ordinary pushes. An import with a different ID is always confirmed.
 *
 * @throws `InventorySyncError` if the account partition is closed during the
 *   import.
 */
export async function confirmGuestInventoryImportToAccount(
  client: InventorySyncRuntimeClient,
  session: AccountDeviceSession,
  importId: string
): Promise<InventorySyncResult> {
  await activateGuestInventoryPartition();
  await confirmGuestInventoryImport(session.accountId, session.deviceId);
  const metadata = await getSyncMetadata();
  if (!metadata) {
    throw new InventorySyncError(
      'partition-closed',
      'The account partition was closed during the import.'
    );
  }
  if (metadata.acceptedImportId !== importId) {
    const mutations = await readSyncOutbox(MAXIMUM_PUSH_BATCH_SIZE);
    const confirmation = await client.confirmImport(importId, {
      deviceId: session.deviceId,
      mutations,
    });
    // Recorded before the acknowledgement so a retry never reconfirms with a
    // later batch; the API acknowledges an already-accepted batch again.
    await setSyncImportState('complete', importId);
    await acknowledgeSyncMutations(
      confirmation.push.acknowledgements,
      confirmation.push.cursor
    );
  }
  const [next] = await readSyncOutbox(1);
  const queued = next ? metadata.nextClientSequence - next.clientSequence : 0;
  return synchronizeInventory(client, {
    maxPushBatches: Math.max(Math.ceil(queued / MAXIMUM_PUSH_BATCH_SIZE), 1),
  });
}

/**
 * Cancels a previewed guest import with the API and switches to the guest
 * partition. Local guest data is not changed.
 */
export async function cancelGuestInventoryImport(
  client: InventorySyncRuntimeClient,
  session: AccountDeviceSession,
  importId: string
): Promise<void> {
  await client.cancelImport(importId, session.deviceId);
  await activateGuestInventoryPartition();
}
