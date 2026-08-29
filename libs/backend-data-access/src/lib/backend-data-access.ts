import type {
  LocalMutation,
  MutationAcknowledgement,
  RemoteRecord,
  SyncEntityCounts,
  SyncEntityType,
} from '@inventory/sync-contracts';
import { SYNC_ENTITY_TYPES } from '@inventory/sync-contracts';

export interface VerifiedIdentity {
  issuer: string;
  subject: string;
}

export interface BackendDevice {
  deviceId: string;
  displayName: string | null;
  lastAcceptedClientSequence: number;
  lastPulledVersion: string;
  lastSeenAt: string;
  retiredAt: string | null;
}

export interface MutationReceipt extends MutationAcknowledgement {
  deviceId: string;
  clientSequence: number;
  mutationFingerprint: string;
  acceptedAt: string;
}

export interface AccountImport {
  importId: string;
  deviceId: string;
  status: 'pending-confirmation' | 'complete' | 'cancelled';
  localCounts: SyncEntityCounts;
  createdAt: string;
  confirmedAt: string | null;
  completedAt: string | null;
}

export interface BackendTransaction {
  getDeletionRequestedAt(): string | null;
  setDeletionRequestedAt(requestedAt: string): void;
  getDevice(deviceId: string): BackendDevice | undefined;
  putDevice(device: BackendDevice): void;
  getMutationReceipt(mutationId: string): MutationReceipt | undefined;
  putMutationReceipt(receipt: MutationReceipt): void;
  allocateServerVersion(): string;
  getLatestServerVersion(): string;
  getRecord(
    entityType: SyncEntityType,
    entityId: string
  ): RemoteRecord | undefined;
  putRecord(record: RemoteRecord): void;
  listRecordsAfter(serverVersion: string): RemoteRecord[];
  listCurrentRecords(): RemoteRecord[];
  getImport(importId: string): AccountImport | undefined;
  putImport(accountImport: AccountImport): void;
}

export interface BackendStore {
  resolveAccount(identity: VerifiedIdentity): Promise<string>;
  transact<T>(
    accountId: string,
    operation: (transaction: BackendTransaction) => T | Promise<T>
  ): Promise<T>;
}

export interface InMemoryBackendStoreOptions {
  createAccountId?: () => string;
}

interface AccountState {
  nextServerVersion: bigint;
  deletionRequestedAt: string | null;
  devices: Map<string, BackendDevice>;
  records: Map<string, RemoteRecord>;
  receipts: Map<string, MutationReceipt>;
  imports: Map<string, AccountImport>;
}

function recordKey(entityType: SyncEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function identityKey(identity: VerifiedIdentity): string {
  return `${identity.issuer}\u0000${identity.subject}`;
}

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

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

class InMemoryBackendTransaction implements BackendTransaction {
  constructor(private readonly state: AccountState) {}

  getDeletionRequestedAt(): string | null {
    return this.state.deletionRequestedAt;
  }

  setDeletionRequestedAt(requestedAt: string): void {
    this.state.deletionRequestedAt = requestedAt;
  }

  getDevice(deviceId: string): BackendDevice | undefined {
    const device = this.state.devices.get(deviceId);
    return device ? cloneValue(device) : undefined;
  }

  putDevice(device: BackendDevice): void {
    this.state.devices.set(device.deviceId, cloneValue(device));
  }

  getMutationReceipt(mutationId: string): MutationReceipt | undefined {
    const receipt = this.state.receipts.get(mutationId);
    return receipt ? cloneValue(receipt) : undefined;
  }

  putMutationReceipt(receipt: MutationReceipt): void {
    this.state.receipts.set(receipt.mutationId, cloneValue(receipt));
  }

  allocateServerVersion(): string {
    const version = this.state.nextServerVersion;
    this.state.nextServerVersion += 1n;
    return version.toString();
  }

  getLatestServerVersion(): string {
    return (this.state.nextServerVersion - 1n).toString();
  }

  getRecord(
    entityType: SyncEntityType,
    entityId: string
  ): RemoteRecord | undefined {
    const record = this.state.records.get(recordKey(entityType, entityId));
    return record ? cloneValue(record) : undefined;
  }

  putRecord(record: RemoteRecord): void {
    this.state.records.set(
      recordKey(record.entityType, record.entityId),
      cloneValue(record)
    );
  }

  listRecordsAfter(serverVersion: string): RemoteRecord[] {
    const version = BigInt(serverVersion);
    return [...this.state.records.values()]
      .filter((record) => BigInt(record.serverVersion) > version)
      .sort((left, right) =>
        BigInt(left.serverVersion) < BigInt(right.serverVersion) ? -1 : 1
      )
      .map(cloneValue);
  }

  listCurrentRecords(): RemoteRecord[] {
    return [...this.state.records.values()].map(cloneValue);
  }

  getImport(importId: string): AccountImport | undefined {
    const accountImport = this.state.imports.get(importId);
    return accountImport ? cloneValue(accountImport) : undefined;
  }

  putImport(accountImport: AccountImport): void {
    this.state.imports.set(accountImport.importId, cloneValue(accountImport));
  }
}

export class InMemoryBackendStore implements BackendStore {
  private readonly identities = new Map<string, string>();
  private readonly accounts = new Map<string, AccountState>();
  private readonly createAccountId: () => string;
  private operationQueue: Promise<void> = Promise.resolve();

  constructor(options: InMemoryBackendStoreOptions = {}) {
    this.createAccountId =
      options.createAccountId ?? (() => `account-${crypto.randomUUID()}`);
  }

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

export function createEmptySyncEntityCounts(): SyncEntityCounts {
  return Object.fromEntries(
    SYNC_ENTITY_TYPES.map((entityType) => [entityType, 0])
  ) as unknown as SyncEntityCounts;
}

export function countCurrentRecords(records: RemoteRecord[]): SyncEntityCounts {
  const counts = createEmptySyncEntityCounts();
  for (const record of records) {
    if (!record.deleted) {
      counts[record.entityType] += 1;
    }
  }
  return counts;
}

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

export function validateAccountRecordReferences(
  records: RemoteRecord[]
): string[] {
  const current = new Map(
    records
      .filter((record) => !record.deleted)
      .map((record) => [recordKey(record.entityType, record.entityId), record])
  );
  const has = (entityType: SyncEntityType, entityId: string): boolean =>
    current.has(recordKey(entityType, entityId));
  const errors: string[] = [];
  const requireReference = (
    owner: RemoteRecord,
    entityType: SyncEntityType,
    entityId: string,
    field: string
  ): void => {
    if (!has(entityType, entityId)) {
      errors.push(
        `${owner.entityType} ${owner.entityId} ${field} references missing ${entityType} ${entityId}`
      );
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
  return [...new Set(errors)];
}
