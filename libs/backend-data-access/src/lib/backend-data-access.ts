import type {
  ContractValidationError,
  LocalMutation,
  MutationAcknowledgement,
  RemoteRecord,
  SyncEntityCounts,
  SyncEntityType,
} from '@inventory/sync-contracts';
import { SYNC_ENTITY_TYPES } from '@inventory/sync-contracts';

/** An authenticated external identity, as verified from a sign-in token. */
export interface VerifiedIdentity {
  /** The identity provider that issued the token. */
  issuer: string;
  /** The user's stable ID within the issuer. */
  subject: string;
}

/** A browser installation registered to sync with an account. */
export interface BackendDevice {
  /** The client-generated ID of the device. */
  deviceId: string;
  /** The user-facing name of the device, or `null` when none was given. */
  displayName: string | null;
  /**
   * The highest client sequence number accepted from the device, or `0`
   * before any mutation is accepted.
   */
  lastAcceptedClientSequence: number;
  /**
   * The server version, as a decimal string, up to which the device has
   * pulled changes. `'0'` means the device has never pulled.
   */
  lastPulledVersion: string;
  /** When the device last registered, pushed or pulled, as an ISO 8601 time. */
  lastSeenAt: string;
  /**
   * When the device was retired, as an ISO 8601 time, or `null` while it is
   * active. Retired devices can't push or pull.
   */
  retiredAt: string | null;
}

/**
 * A record of an accepted mutation, kept so a retried push with the same
 * mutation ID gets the same acknowledgement instead of being applied twice.
 */
export interface MutationReceipt extends MutationAcknowledgement {
  /** The ID of the device that pushed the mutation. */
  deviceId: string;
  /** The per-device sequence number the client gave the mutation. */
  clientSequence: number;
  /**
   * The {@link mutationFingerprint} of the mutation, used to reject a
   * mutation ID that is reused with different content.
   */
  mutationFingerprint: string;
  /** When the server accepted the mutation, as an ISO 8601 time. */
  acceptedAt: string;
}

/**
 * A first-time upload of a device's local data into an account.
 *
 * `status` is one of:
 * - `pending-confirmation`: created with a preview of the counts, waiting for
 *   the user to confirm.
 * - `complete`: confirmed and its mutations applied.
 * - `cancelled`: abandoned before confirmation.
 */
export interface AccountImport {
  /** The server-generated ID of the import. */
  importId: string;
  /** The ID of the device that started the import. */
  deviceId: string;
  /** The stage the import is in. */
  status: 'pending-confirmation' | 'complete' | 'cancelled';
  /** The number of current records of each type on the device. */
  localCounts: SyncEntityCounts;
  /** When the import was created, as an ISO 8601 time. */
  createdAt: string;
  /** When the import was confirmed, as an ISO 8601 time, or `null` before. */
  confirmedAt: string | null;
  /** When the import was applied, as an ISO 8601 time, or `null` before. */
  completedAt: string | null;
}

/**
 * The reads and writes available on one account inside
 * {@link BackendStore.transact}.
 *
 * Methods are synchronous and work on a snapshot of the account. Writes are
 * saved only if the whole operation succeeds. Returned objects are copies, so
 * changing them has no effect until they are written back.
 */
export interface BackendTransaction {
  /**
   * Returns when the account's deletion was requested, as an ISO 8601 time,
   * or `null` if it wasn't.
   */
  getDeletionRequestedAt(): string | null;
  /** Marks the account as pending deletion from an ISO 8601 time. */
  setDeletionRequestedAt(requestedAt: string): void;
  /** Returns a device, or `undefined` if the account has none with that ID. */
  getDevice(deviceId: string): BackendDevice | undefined;
  /** Creates or replaces a device, keyed by its `deviceId`. */
  putDevice(device: BackendDevice): void;
  /** Returns the receipt for a mutation ID, or `undefined` if there is none. */
  getMutationReceipt(mutationId: string): MutationReceipt | undefined;
  /** Creates or replaces a receipt, keyed by its `mutationId`. */
  putMutationReceipt(receipt: MutationReceipt): void;
  /**
   * Reserves the next server version for the account.
   *
   * @returns The version as a decimal string. Versions start at `'1'` and
   * increase by one with each call.
   */
  allocateServerVersion(): string;
  /**
   * Returns the most recently allocated server version as a decimal string,
   * or `'0'` if none has been allocated.
   */
  getLatestServerVersion(): string;
  /**
   * Returns the record for an entity, including a deletion tombstone, or
   * `undefined` if the account has never stored it.
   */
  getRecord(
    entityType: SyncEntityType,
    entityId: string
  ): RemoteRecord | undefined;
  /** Creates or replaces the record for its entity type and ID. */
  putRecord(record: RemoteRecord): void;
  /**
   * Returns the records, including tombstones, changed after a server
   * version, in ascending server version order.
   *
   * @param serverVersion - An exclusive lower bound, as a decimal string.
   * Pass `'0'` to get every record.
   */
  listRecordsAfter(serverVersion: string): RemoteRecord[];
  /** Returns every record in the account, including tombstones, unordered. */
  listCurrentRecords(): RemoteRecord[];
  /** Returns an import, or `undefined` if the account has none with that ID. */
  getImport(importId: string): AccountImport | undefined;
  /** Creates or replaces an import, keyed by its `importId`. */
  putImport(accountImport: AccountImport): void;
}

/** Storage for synced accounts, used by the inventory API. */
export interface BackendStore {
  /**
   * Returns the ID of the account linked to an identity, creating a new
   * empty account the first time the identity is seen.
   */
  resolveAccount(identity: VerifiedIdentity): Promise<string>;
  /**
   * Runs an operation against one account as a single atomic transaction.
   *
   * The operation's writes are saved only if it resolves; if it throws, none
   * are. Operations on the same account don't interleave.
   *
   * @param accountId - The ID returned by {@link BackendStore.resolveAccount}.
   * @param operation - The work to run. It may be asynchronous.
   * @returns A copy of the operation's result.
   */
  transact<T>(
    accountId: string,
    operation: (transaction: BackendTransaction) => T | Promise<T>
  ): Promise<T>;
}

/** Settings for an {@link InMemoryBackendStore}. */
export interface InMemoryBackendStoreOptions {
  /**
   * Returns the ID for a new account. Defaults to `account-` followed by a
   * random UUID.
   */
  createAccountId?: () => string;
}

/** The full stored state of one account in the in-memory store. */
interface AccountState {
  /** The server version the next write will receive. */
  nextServerVersion: bigint;
  /**
   * When deletion was requested, as an ISO 8601 time, or `null` if it wasn't.
   */
  deletionRequestedAt: string | null;
  /** The account's devices, keyed by device ID. */
  devices: Map<string, BackendDevice>;
  /** The account's records, keyed by {@link recordKey}. */
  records: Map<string, RemoteRecord>;
  /** The account's mutation receipts, keyed by mutation ID. */
  receipts: Map<string, MutationReceipt>;
  /** The account's imports, keyed by import ID. */
  imports: Map<string, AccountImport>;
}

/** Returns the map key that identifies a record within an account. */
function recordKey(entityType: SyncEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

/** Returns the map key that identifies an issuer and subject pair. */
function identityKey(identity: VerifiedIdentity): string {
  return `${identity.issuer}\u0000${identity.subject}`;
}

/** Returns a deep copy of a structured-cloneable value. */
function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

/** Creates the state for a new account with no data. */
function createAccountState(): AccountState {
  return {
    nextServerVersion: 1n,
    deletionRequestedAt: null,
    devices: new Map(),
    records: new Map(),
    receipts: new Map(),
    imports: new Map(),
  };
}

/** Returns a deep copy of an account's state that can be changed safely. */
function cloneAccountState(state: AccountState): AccountState {
  return {
    nextServerVersion: state.nextServerVersion,
    deletionRequestedAt: state.deletionRequestedAt,
    devices: new Map(
      [...state.devices].map(([key, value]) => [key, cloneValue(value)])
    ),
    records: new Map(
      [...state.records].map(([key, value]) => [key, cloneValue(value)])
    ),
    receipts: new Map(
      [...state.receipts].map(([key, value]) => [key, cloneValue(value)])
    ),
    imports: new Map(
      [...state.imports].map(([key, value]) => [key, cloneValue(value)])
    ),
  };
}

/**
 * A {@link BackendTransaction} that reads and writes a working copy of an
 * account's in-memory state.
 */
class InMemoryBackendTransaction implements BackendTransaction {
  /** Creates a transaction that reads and changes `state` in place. */
  constructor(private readonly state: AccountState) {}

  /** Returns when the account's deletion was requested, or `null`. */
  getDeletionRequestedAt(): string | null {
    return this.state.deletionRequestedAt;
  }

  /** Records when the account's deletion was requested. */
  setDeletionRequestedAt(requestedAt: string): void {
    this.state.deletionRequestedAt = requestedAt;
  }

  /** Returns a copy of a device, or `undefined` if there is none. */
  getDevice(deviceId: string): BackendDevice | undefined {
    const device = this.state.devices.get(deviceId);
    return device ? cloneValue(device) : undefined;
  }

  /** Stores a copy of a device. */
  putDevice(device: BackendDevice): void {
    this.state.devices.set(device.deviceId, cloneValue(device));
  }

  /** Returns a copy of a mutation receipt, or `undefined` if there is none. */
  getMutationReceipt(mutationId: string): MutationReceipt | undefined {
    const receipt = this.state.receipts.get(mutationId);
    return receipt ? cloneValue(receipt) : undefined;
  }

  /** Stores a copy of a mutation receipt. */
  putMutationReceipt(receipt: MutationReceipt): void {
    this.state.receipts.set(receipt.mutationId, cloneValue(receipt));
  }

  /** Returns the next server version and advances the counter. */
  allocateServerVersion(): string {
    const version = this.state.nextServerVersion;
    this.state.nextServerVersion += 1n;
    return version.toString();
  }

  /** Returns the last allocated server version, or `'0'` if none. */
  getLatestServerVersion(): string {
    return (this.state.nextServerVersion - 1n).toString();
  }

  /** Returns a copy of a record, or `undefined` if there is none. */
  getRecord(
    entityType: SyncEntityType,
    entityId: string
  ): RemoteRecord | undefined {
    const record = this.state.records.get(recordKey(entityType, entityId));
    return record ? cloneValue(record) : undefined;
  }

  /** Stores a copy of a record. */
  putRecord(record: RemoteRecord): void {
    this.state.records.set(
      recordKey(record.entityType, record.entityId),
      cloneValue(record)
    );
  }

  /** Returns copies of the records changed after a version, oldest first. */
  listRecordsAfter(serverVersion: string): RemoteRecord[] {
    const version = BigInt(serverVersion);
    return [...this.state.records.values()]
      .filter((record) => BigInt(record.serverVersion) > version)
      .sort((left, right) =>
        BigInt(left.serverVersion) < BigInt(right.serverVersion) ? -1 : 1
      )
      .map(cloneValue);
  }

  /** Returns copies of every record, including tombstones. */
  listCurrentRecords(): RemoteRecord[] {
    return [...this.state.records.values()].map(cloneValue);
  }

  /** Returns a copy of an import, or `undefined` if there is none. */
  getImport(importId: string): AccountImport | undefined {
    const accountImport = this.state.imports.get(importId);
    return accountImport ? cloneValue(accountImport) : undefined;
  }

  /** Stores a copy of an import. */
  putImport(accountImport: AccountImport): void {
    this.state.imports.set(accountImport.importId, cloneValue(accountImport));
  }
}

/**
 * A {@link BackendStore} that keeps accounts in memory, for tests and local
 * development. Data is lost when the process exits.
 *
 * Operations run one at a time across all accounts. Each transaction works on
 * a copy of the account that replaces it only if the operation succeeds.
 */
export class InMemoryBackendStore implements BackendStore {
  private readonly identities = new Map<string, string>();
  private readonly accounts = new Map<string, AccountState>();
  private readonly createAccountId: () => string;
  private operationQueue: Promise<void> = Promise.resolve();

  /** Creates an empty store. */
  constructor(options: InMemoryBackendStoreOptions = {}) {
    this.createAccountId =
      options.createAccountId ?? (() => `account-${crypto.randomUUID()}`);
  }

  /** Returns the identity's account ID, creating an empty account if needed. */
  resolveAccount(identity: VerifiedIdentity): Promise<string> {
    return this.runExclusive(() => {
      const key = identityKey(identity);
      const existing = this.identities.get(key);
      if (existing) {
        return existing;
      }
      const accountId = this.createAccountId();
      this.identities.set(key, accountId);
      this.accounts.set(accountId, createAccountState());
      return accountId;
    });
  }

  /**
   * Runs an operation on a copy of an account and saves the copy if the
   * operation succeeds.
   *
   * @returns A copy of the operation's result.
   * @throws `Error` if the account doesn't exist.
   */
  transact<T>(
    accountId: string,
    operation: (transaction: BackendTransaction) => T | Promise<T>
  ): Promise<T> {
    return this.runExclusive(async () => {
      const current = this.accounts.get(accountId);
      if (!current) {
        throw new Error('Account not found.');
      }
      const pending = cloneAccountState(current);
      const result = await operation(new InMemoryBackendTransaction(pending));
      this.accounts.set(accountId, pending);
      return cloneValue(result);
    });
  }

  private runExclusive<T>(operation: () => T | Promise<T>): Promise<T> {
    const result = this.operationQueue.then(operation, operation);
    this.operationQueue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }
}

/** Returns entity counts with every sync entity type set to `0`. */
export function createEmptySyncEntityCounts(): SyncEntityCounts {
  return Object.fromEntries(
    SYNC_ENTITY_TYPES.map((entityType) => [entityType, 0])
  ) as unknown as SyncEntityCounts;
}

/** Counts the records of each entity type, ignoring deletion tombstones. */
export function countCurrentRecords(records: RemoteRecord[]): SyncEntityCounts {
  const counts = createEmptySyncEntityCounts();
  for (const record of records) {
    if (!record.deleted) {
      counts[record.entityType] += 1;
    }
  }
  return counts;
}

/**
 * Returns a stable string that identifies a mutation's content, so a retried
 * mutation ID can be checked against the one first accepted.
 *
 * Covers every field except `mutationId`. Object keys are sorted, so key order
 * in the payload doesn't change the result.
 */
export function mutationFingerprint(mutation: LocalMutation): string {
  return canonicalStringify({
    deviceId: mutation.deviceId,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    operation: mutation.operation,
    payload: mutation.payload,
    clientSequence: mutation.clientSequence,
    schemaVersion: mutation.schemaVersion,
  });
}

/** Serializes a JSON value with object keys sorted, for stable comparison. */
function canonicalStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) =>
      left.localeCompare(right)
    );
    return `{${entries
      .map(
        ([key, child]) => `${JSON.stringify(key)}:${canonicalStringify(child)}`
      )
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Checks that every ID referenced by a non-deleted record points to another
 * non-deleted record, such as a recipe's ingredients, tools and books.
 *
 * @returns A `missing_reference` problem for each missing reference, without
 * duplicates, or an empty array if all references resolve.
 */
export function validateAccountRecordReferences(
  records: RemoteRecord[]
): ContractValidationError[] {
  const current = new Map(
    records
      .filter((record) => !record.deleted)
      .map((record) => [recordKey(record.entityType, record.entityId), record])
  );
  const has = (entityType: SyncEntityType, entityId: string): boolean =>
    current.has(recordKey(entityType, entityId));
  const errors = new Map<string, ContractValidationError>();
  const requireReference = (
    owner: RemoteRecord,
    entityType: SyncEntityType,
    entityId: string,
    field: string
  ): void => {
    if (!has(entityType, entityId)) {
      const error: ContractValidationError = {
        code: 'missing_reference',
        path: `${owner.entityType}:${owner.entityId}.${field}`,
        expected: `${entityType}:${entityId}`,
      };
      errors.set(`${error.path} ${String(error.expected)}`, error);
    }
  };

  for (const record of current.values()) {
    if (record.deleted) {
      continue;
    }
    switch (record.entityType) {
      case 'ingredient':
      case 'tool':
      case 'location':
        break;
      case 'recipe':
        for (const ingredientId of [
          ...record.payload.requiredIngredientIds,
          ...record.payload.optionalIngredientIds,
          ...record.payload.ingredientQuantities.map(
            ({ ingredientId }) => ingredientId
          ),
        ]) {
          requireReference(
            record,
            'ingredient',
            ingredientId,
            'ingredient relationship'
          );
        }
        for (const toolId of record.payload.requiredToolIds) {
          requireReference(record, 'tool', toolId, 'requiredToolIds');
        }
        for (const bookId of record.payload.bookIds) {
          requireReference(record, 'recipeBook', bookId, 'bookIds');
        }
        break;
      case 'recipeBook':
        for (const chapter of record.payload.chapters) {
          for (const recipeId of chapter.recipeIds) {
            requireReference(
              record,
              'recipe',
              recipeId,
              `chapter ${chapter.id}`
            );
          }
        }
        break;
      case 'leftover':
        if (record.payload.containerToolId) {
          requireReference(
            record,
            'tool',
            record.payload.containerToolId,
            'containerToolId'
          );
        }
        break;
      case 'mealPlanEntry':
        requireReference(
          record,
          record.payload.itemType,
          record.payload.itemId,
          'itemId'
        );
        break;
      case 'mealPlanCandidate':
        requireReference(
          record,
          record.payload.itemType,
          record.payload.itemId,
          'itemId'
        );
        break;
    }
  }
  return [...errors.values()];
}
