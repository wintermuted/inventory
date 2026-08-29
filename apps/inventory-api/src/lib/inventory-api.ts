import type {
  AccountImport,
  BackendDevice,
  BackendStore,
  BackendTransaction,
  VerifiedIdentity,
} from '@inventory/backend-data-access';
import {
  countCurrentRecords,
  mutationFingerprint,
  validateAccountRecordReferences,
} from '@inventory/backend-data-access';
import {
  ACCOUNT_DELETION_CONFIRMATION,
  CURRENT_SYNC_SCHEMA_VERSION,
  MAXIMUM_SYNC_SCHEMA_VERSION,
  MINIMUM_SYNC_SCHEMA_VERSION,
  type AccountExportResponse,
  type ConfirmImportRequest,
  type ConfirmImportResponse,
  type DeleteAccountResponse,
  type ImportPreview,
  type LocalMutation,
  type MutationAcknowledgement,
  type PullResponse,
  type PushRequest,
  type PushResponse,
  type RegisterDeviceResponse,
  type RemoteRecord,
  type SyncErrorCode,
  type SyncStatusResponse,
  validateConfirmImportRequest,
  validateCreateImportRequest,
  validateDeleteAccountRequest,
  validatePullRequest,
  validatePushRequest,
  validateRegisterDeviceRequest,
} from '@inventory/sync-contracts';

export interface IdentityVerifier {
  verify(credential: string): Promise<VerifiedIdentity>;
}

export interface InventoryApiOptions {
  clock?: () => string;
  createImportId?: () => string;
  maximumPushBatchSize?: number;
  maximumPullPageSize?: number;
}

export class BackendApplicationError extends Error {
  constructor(
    readonly code: SyncErrorCode,
    message: string,
    readonly details?: Record<
      string,
      string | number | boolean | null | string[] | number[]
    >
  ) {
    super(message);
    this.name = 'BackendApplicationError';
  }
}

function validateIdentity(identity: VerifiedIdentity): void {
  if (!identity.issuer.trim() || !identity.subject.trim()) {
    throw new BackendApplicationError(
      'authentication_required',
      'A verified issuer and subject are required.'
    );
  }
}

function assertAccountActive(transaction: BackendTransaction): void {
  if (transaction.getDeletionRequestedAt()) {
    throw new BackendApplicationError(
      'forbidden',
      'The account is pending deletion.'
    );
  }
}

function requireDevice(
  transaction: BackendTransaction,
  deviceId: string
): BackendDevice {
  const device = transaction.getDevice(deviceId);
  if (!device || device.retiredAt) {
    throw new BackendApplicationError(
      'forbidden',
      'The device is not registered for this account.'
    );
  }
  return device;
}

function throwValidation(errors: string[]): never {
  throw new BackendApplicationError(
    'validation_failed',
    'The request is invalid.',
    { errors }
  );
}

function encodeCursor(serverVersion: string): string {
  return `v1:${BigInt(serverVersion).toString(36)}`;
}

function decodeCursor(cursor: string | null): string {
  if (cursor === null) {
    return '0';
  }
  if (!/^v1:[0-9a-z]+$/.test(cursor)) {
    throw new BackendApplicationError(
      'validation_failed',
      'The pull cursor is invalid.'
    );
  }
  let version = 0n;
  for (const character of cursor.slice(3)) {
    const digit = BigInt(parseInt(character, 36));
    version = version * 36n + digit;
  }
  return version.toString();
}

function createRemoteRecord(
  mutation: LocalMutation,
  serverVersion: string,
  serverUpdatedAt: string
): RemoteRecord {
  if (mutation.operation === 'delete') {
    return {
      entityType: mutation.entityType,
      entityId: mutation.entityId,
      payload: null,
      deleted: true,
      serverVersion,
      serverUpdatedAt,
      schemaVersion: mutation.schemaVersion,
    };
  }
  return {
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    payload: mutation.payload,
    deleted: false,
    serverVersion,
    serverUpdatedAt,
    schemaVersion: mutation.schemaVersion,
  } as RemoteRecord;
}

export class InventoryApi {
  private readonly clock: () => string;
  private readonly createImportId: () => string;
  private readonly maximumPushBatchSize: number;
  private readonly maximumPullPageSize: number;

  constructor(
    private readonly store: BackendStore,
    options: InventoryApiOptions = {}
  ) {
    this.clock = options.clock ?? (() => new Date().toISOString());
    this.createImportId =
      options.createImportId ?? (() => `import-${crypto.randomUUID()}`);
    this.maximumPushBatchSize = options.maximumPushBatchSize ?? 100;
    this.maximumPullPageSize = options.maximumPullPageSize ?? 500;
  }

  async registerDevice(
    identity: VerifiedIdentity,
    request: unknown
  ): Promise<RegisterDeviceResponse> {
    validateIdentity(identity);
    const validation = validateRegisterDeviceRequest(request);
    if (!validation.valid) {
      throwValidation(validation.errors);
    }
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      const timestamp = this.clock();
      const existing = transaction.getDevice(validation.value.deviceId);
      transaction.putDevice({
        deviceId: validation.value.deviceId,
        displayName:
          validation.value.displayName ?? existing?.displayName ?? null,
        lastAcceptedClientSequence: existing?.lastAcceptedClientSequence ?? 0,
        lastPulledVersion: existing?.lastPulledVersion ?? '0',
        lastSeenAt: timestamp,
        retiredAt: null,
      });
      return {
        deviceId: validation.value.deviceId,
        accountId,
        cursor:
          existing && existing.lastPulledVersion !== '0'
            ? encodeCursor(existing.lastPulledVersion)
            : null,
        schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
      };
    });
  }

  async push(
    identity: VerifiedIdentity,
    request: unknown
  ): Promise<PushResponse> {
    validateIdentity(identity);
    const validation = validatePushRequest(request);
    if (!validation.valid) {
      throwValidation(validation.errors);
    }
    if (validation.value.mutations.length > this.maximumPushBatchSize) {
      throw new BackendApplicationError(
        'batch_too_large',
        `Push batches may contain at most ${this.maximumPushBatchSize.toString()} mutations.`
      );
    }
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) =>
      this.applyPush(transaction, validation.value)
    );
  }

  async pull(
    identity: VerifiedIdentity,
    request: unknown
  ): Promise<PullResponse> {
    validateIdentity(identity);
    const validation = validatePullRequest(request);
    if (!validation.valid) {
      throwValidation(validation.errors);
    }
    const requestedLimit = validation.value.limit ?? this.maximumPullPageSize;
    if (requestedLimit > this.maximumPullPageSize) {
      throw new BackendApplicationError(
        'batch_too_large',
        `Pull pages may contain at most ${this.maximumPullPageSize.toString()} records.`
      );
    }
    const afterVersion = decodeCursor(validation.value.cursor);
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      const device = requireDevice(transaction, validation.value.deviceId);
      if (BigInt(afterVersion) > BigInt(transaction.getLatestServerVersion())) {
        throw new BackendApplicationError(
          'validation_failed',
          'The pull cursor is ahead of the account version.'
        );
      }
      const matchingRecords = transaction.listRecordsAfter(afterVersion);
      const records = matchingRecords.slice(0, requestedLimit);
      const nextVersion = [
        afterVersion,
        device.lastPulledVersion,
        records.at(-1)?.serverVersion ?? '0',
      ].reduce((latest, candidate) =>
        BigInt(candidate) > BigInt(latest) ? candidate : latest
      );
      transaction.putDevice({
        ...device,
        lastPulledVersion: nextVersion,
        lastSeenAt: this.clock(),
      });
      return {
        records,
        nextCursor:
          nextVersion === '0'
            ? validation.value.cursor
            : encodeCursor(nextVersion),
        hasMore: matchingRecords.length > records.length,
      };
    });
  }

  async getStatus(
    identity: VerifiedIdentity,
    deviceId: string
  ): Promise<SyncStatusResponse> {
    validateIdentity(identity);
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      const device = requireDevice(transaction, deviceId);
      return {
        accountId,
        deviceId,
        cursor:
          device.lastPulledVersion === '0'
            ? null
            : encodeCursor(device.lastPulledVersion),
        latestServerVersion: transaction.getLatestServerVersion(),
        minimumSchemaVersion: MINIMUM_SYNC_SCHEMA_VERSION,
        maximumSchemaVersion: MAXIMUM_SYNC_SCHEMA_VERSION,
      };
    });
  }

  async createImport(
    identity: VerifiedIdentity,
    request: unknown
  ): Promise<ImportPreview> {
    validateIdentity(identity);
    const validation = validateCreateImportRequest(request);
    if (!validation.valid) {
      throwValidation(validation.errors);
    }
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      requireDevice(transaction, validation.value.deviceId);
      const accountImport: AccountImport = {
        importId: this.createImportId(),
        deviceId: validation.value.deviceId,
        status: 'pending-confirmation',
        localCounts: validation.value.localCounts,
        createdAt: this.clock(),
        confirmedAt: null,
        completedAt: null,
      };
      transaction.putImport(accountImport);
      return {
        importId: accountImport.importId,
        status: accountImport.status,
        localCounts: accountImport.localCounts,
        cloudCounts: countCurrentRecords(transaction.listCurrentRecords()),
      };
    });
  }

  async confirmImport(
    identity: VerifiedIdentity,
    importId: string,
    request: unknown
  ): Promise<ConfirmImportResponse> {
    validateIdentity(identity);
    const validation = validateConfirmImportRequest(request);
    if (!validation.valid) {
      throwValidation(validation.errors);
    }
    if (validation.value.mutations.length > this.maximumPushBatchSize) {
      throw new BackendApplicationError(
        'batch_too_large',
        `Import batches may contain at most ${this.maximumPushBatchSize.toString()} mutations.`
      );
    }
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      const accountImport = transaction.getImport(importId);
      if (
        !accountImport ||
        accountImport.deviceId !== validation.value.deviceId
      ) {
        throw new BackendApplicationError(
          'validation_failed',
          'The import was not found for this device.'
        );
      }
      if (accountImport.status === 'cancelled') {
        throw new BackendApplicationError(
          'validation_failed',
          'The import has been cancelled.'
        );
      }
      if (accountImport.status === 'complete') {
        return {
          importId,
          status: 'complete',
          push: {
            acknowledgements: validation.value.mutations.map((mutation) => {
              const receipt = transaction.getMutationReceipt(
                mutation.mutationId
              );
              if (!receipt) {
                throw new BackendApplicationError(
                  'validation_failed',
                  'The completed import does not contain the supplied mutation.'
                );
              }
              if (
                receipt.mutationFingerprint !== mutationFingerprint(mutation)
              ) {
                throw new BackendApplicationError(
                  'validation_failed',
                  'A mutation ID was reused with different content.'
                );
              }
              return {
                mutationId: receipt.mutationId,
                entityType: receipt.entityType,
                entityId: receipt.entityId,
                serverVersion: receipt.serverVersion,
              };
            }),
            cursor: encodeCursor(transaction.getLatestServerVersion()),
          },
        };
      }
      const confirmedAt = this.clock();
      const push = this.applyPush(transaction, validation.value);
      transaction.putImport({
        ...accountImport,
        status: 'complete',
        confirmedAt,
        completedAt: this.clock(),
      });
      return { importId, status: 'complete', push };
    });
  }

  async cancelImport(
    identity: VerifiedIdentity,
    importId: string,
    deviceId: string
  ): Promise<void> {
    validateIdentity(identity);
    const accountId = await this.store.resolveAccount(identity);
    await this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      requireDevice(transaction, deviceId);
      const accountImport = transaction.getImport(importId);
      if (!accountImport || accountImport.deviceId !== deviceId) {
        throw new BackendApplicationError(
          'validation_failed',
          'The import was not found for this device.'
        );
      }
      if (accountImport.status === 'complete') {
        throw new BackendApplicationError(
          'validation_failed',
          'A completed import cannot be cancelled.'
        );
      }
      transaction.putImport({ ...accountImport, status: 'cancelled' });
    });
  }

  async exportAccount(
    identity: VerifiedIdentity
  ): Promise<AccountExportResponse> {
    validateIdentity(identity);
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      assertAccountActive(transaction);
      return {
        schemaVersion: CURRENT_SYNC_SCHEMA_VERSION,
        exportedAt: this.clock(),
        records: transaction
          .listCurrentRecords()
          .filter((record) => !record.deleted)
          .sort((left, right) =>
            BigInt(left.serverVersion) < BigInt(right.serverVersion) ? -1 : 1
          ),
      };
    });
  }

  async deleteAccount(
    identity: VerifiedIdentity,
    request: unknown
  ): Promise<DeleteAccountResponse> {
    validateIdentity(identity);
    const validation = validateDeleteAccountRequest(request);
    if (!validation.valid) {
      throwValidation(validation.errors);
    }
    if (validation.value.confirmationToken !== ACCOUNT_DELETION_CONFIRMATION) {
      throw new BackendApplicationError(
        'validation_failed',
        'The account deletion confirmation is incorrect.'
      );
    }
    const accountId = await this.store.resolveAccount(identity);
    return this.store.transact(accountId, (transaction) => {
      const existing = transaction.getDeletionRequestedAt();
      const requestedAt = existing ?? this.clock();
      transaction.setDeletionRequestedAt(requestedAt);
      return { status: 'deletion-requested', requestedAt };
    });
  }

  private applyPush(
    transaction: BackendTransaction,
    request: PushRequest | ConfirmImportRequest
  ): PushResponse {
    assertAccountActive(transaction);
    const device = requireDevice(transaction, request.deviceId);
    let nextClientSequence = device.lastAcceptedClientSequence + 1;
    const timestamp = this.clock();
    const acknowledgements: MutationAcknowledgement[] = [];

    for (const mutation of request.mutations) {
      const fingerprint = mutationFingerprint(mutation);
      const receipt = transaction.getMutationReceipt(mutation.mutationId);
      if (receipt) {
        if (receipt.mutationFingerprint !== fingerprint) {
          throw new BackendApplicationError(
            'validation_failed',
            'A mutation ID was reused with different content.'
          );
        }
        acknowledgements.push({
          mutationId: receipt.mutationId,
          entityType: receipt.entityType,
          entityId: receipt.entityId,
          serverVersion: receipt.serverVersion,
        });
        continue;
      }
      if (mutation.clientSequence !== nextClientSequence) {
        throw new BackendApplicationError(
          'validation_failed',
          `Expected client sequence ${nextClientSequence.toString()}.`
        );
      }
      const serverVersion = transaction.allocateServerVersion();
      transaction.putRecord(
        createRemoteRecord(mutation, serverVersion, timestamp)
      );
      const acknowledgement: MutationAcknowledgement = {
        mutationId: mutation.mutationId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        serverVersion,
      };
      transaction.putMutationReceipt({
        ...acknowledgement,
        deviceId: mutation.deviceId,
        clientSequence: mutation.clientSequence,
        mutationFingerprint: fingerprint,
        acceptedAt: timestamp,
      });
      acknowledgements.push(acknowledgement);
      nextClientSequence += 1;
    }

    const referenceErrors = validateAccountRecordReferences(
      transaction.listCurrentRecords()
    );
    if (referenceErrors.length > 0) {
      throwValidation(referenceErrors);
    }
    transaction.putDevice({
      ...device,
      lastAcceptedClientSequence: nextClientSequence - 1,
      lastSeenAt: timestamp,
    });
    return {
      acknowledgements,
      cursor: encodeCursor(transaction.getLatestServerVersion()),
    };
  }
}
