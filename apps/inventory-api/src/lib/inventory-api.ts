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
  MAXIMUM_PUSH_BATCH_SIZE,
  MAXIMUM_SYNC_SCHEMA_VERSION,
  MINIMUM_SYNC_SCHEMA_VERSION,
  type AccountExportResponse,
  type ConfirmImportRequest,
  type ContractValidationError,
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
  type SyncApiError,
  type SyncErrorCode,
  type SyncStatusResponse,
  validateConfirmImportRequest,
  validateCreateImportRequest,
  validateDeleteAccountRequest,
  validatePullRequest,
  validatePushRequest,
  validateRegisterDeviceRequest,
} from '@inventory/sync-contracts';

/** Verifies the bearer credential sent with an API request. */
export interface IdentityVerifier {
  /**
   * Returns the identity a credential belongs to. Rejects with a
   * {@link BackendApplicationError} if the credential is not valid.
   */
  verify(credential: string): Promise<VerifiedIdentity>;
}

/** Settings for {@link InventoryApi}. */
export interface InventoryApiOptions {
  /**
   * Returns the current time as an ISO 8601 string. Defaults to the system
   * clock.
   */
  clock?: () => string;
  /** Returns the ID for a new import. Defaults to `import-` and a UUID. */
  createImportId?: () => string;
  /**
   * The most mutations accepted in one push or import confirmation.
   * Defaults to `MAXIMUM_PUSH_BATCH_SIZE` (100), the size clients send.
   */
  maximumPushBatchSize?: number;
  /** The most records returned in one pull. Defaults to `500`. */
  maximumPullPageSize?: number;
}

/**
 * An expected API failure, such as invalid input or a missing permission,
 * that the HTTP host sends to the client with a matching status code.
 */
export class BackendApplicationError extends Error {
  /**
   * Creates an error.
   *
   * @param code - The error code sent to the client.
   * @param message - The message sent to the client.
   * @param details - Extra information sent to the client, such as the list
   *   of validation errors. Omitted when left out.
   */
  constructor(
    readonly code: SyncErrorCode,
    message: string,
    readonly details?: SyncApiError['details']
  ) {
    super(message);
    this.name = 'BackendApplicationError';
  }
}

/**
 * Checks that an identity has an issuer and a subject.
 *
 * @throws `BackendApplicationError` with code `authentication_required` if
 *   either is blank.
 */
function validateIdentity(identity: VerifiedIdentity): void {
  if (!identity.issuer.trim() || !identity.subject.trim()) {
    throw new BackendApplicationError(
      'authentication_required',
      'A verified issuer and subject are required.'
    );
  }
}

/**
 * Checks that the account is not pending deletion.
 *
 * @throws `BackendApplicationError` with code `forbidden` if it is.
 */
function assertAccountActive(transaction: BackendTransaction): void {
  if (transaction.getDeletionRequestedAt()) {
    throw new BackendApplicationError(
      'forbidden',
      'The account is pending deletion.'
    );
  }
}

/**
 * Returns a device registered with the account.
 *
 * @throws `BackendApplicationError` with code `forbidden` if the device is
 *   not registered or has been retired.
 */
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

/**
 * Throws a `validation_failed` error with the validation errors in its
 * details.
 */
function throwValidation(errors: ContractValidationError[]): never {
  throw new BackendApplicationError(
    'validation_failed',
    'The request is invalid.',
    { errors }
  );
}

/**
 * Checks that a device ID is not empty, as the request validators do.
 *
 * @throws `BackendApplicationError` with code `validation_failed` if it is.
 */
function assertDeviceId(deviceId: string): void {
  if (deviceId.length === 0) {
    throwValidation([{ code: 'non_empty_string_required', path: 'deviceId' }]);
  }
}

/**
 * Returns the pull cursor for a server version: `v1:` followed by the
 * version in base 36.
 *
 * @param serverVersion - A server version as a decimal integer string.
 */
function encodeCursor(serverVersion: string): string {
  return `v1:${BigInt(serverVersion).toString(36)}`;
}

/**
 * Returns the server version, as a decimal integer string, that a pull
 * cursor points to, or `0` for a `null` cursor.
 *
 * @throws `BackendApplicationError` with code `validation_failed` if the
 *   cursor is not in the form {@link encodeCursor} produces.
 */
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

/**
 * Returns the stored record for an accepted mutation. A delete becomes a
 * record with `deleted: true` and no payload.
 */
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

/**
 * The provider-neutral Inventory API: device registration, sync, guest
 * imports and account export and deletion.
 *
 * Each method validates the caller's identity and request, resolves the
 * caller's account, and runs in a single store transaction. Methods reject
 * with {@link BackendApplicationError} for invalid requests, and every
 * method except {@link InventoryApi.deleteAccount} rejects with code
 * `forbidden` while the account is pending deletion.
 */
export class InventoryApi {
  private readonly clock: () => string;
  private readonly createImportId: () => string;
  private readonly maximumPushBatchSize: number;
  private readonly maximumPullPageSize: number;

  /**
   * Creates an API backed by a store.
   *
   * @param store - The store that holds accounts, devices and records.
   * @param options - Overrides for the clock, import IDs and batch sizes.
   *   Defaults to no overrides.
   */
  constructor(
    private readonly store: BackendStore,
    options: InventoryApiOptions = {}
  ) {
    this.clock = options.clock ?? (() => new Date().toISOString());
    this.createImportId =
      options.createImportId ?? (() => `import-${crypto.randomUUID()}`);
    this.maximumPushBatchSize =
      options.maximumPushBatchSize ?? MAXIMUM_PUSH_BATCH_SIZE;
    this.maximumPullPageSize = options.maximumPullPageSize ?? 500;
  }

  /**
   * Registers a device with the caller's account, or updates its display
   * name and last-seen time if it is already registered. Reactivates a
   * retired device.
   *
   * @returns The account and device IDs, and the device's pull cursor or
   *   `null` if it has never pulled anything.
   */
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

  /**
   * Applies a batch of a device's local mutations to the account.
   *
   * Mutations already accepted are acknowledged again without being
   * reapplied. New mutations must continue the device's client sequence.
   *
   * @returns An acknowledgement for each mutation, and a cursor at the
   *   account's latest server version.
   */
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

  /**
   * Returns a page of the account's records changed after a cursor, and
   * records how far the device has pulled.
   *
   * @returns The records, the cursor for the next page, and whether more
   *   records are waiting.
   */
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

  /**
   * Returns a device's pull cursor, the account's latest server version and
   * the supported sync schema versions.
   *
   * @throws `BackendApplicationError` with code `validation_failed` if
   *   `deviceId` is empty.
   */
  async getStatus(
    identity: VerifiedIdentity,
    deviceId: string
  ): Promise<SyncStatusResponse> {
    validateIdentity(identity);
    assertDeviceId(deviceId);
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

  /**
   * Starts a guest data import that waits for confirmation.
   *
   * @returns The import's ID, the local record counts the device sent, and
   *   the counts of records already in the account.
   */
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

  /**
   * Confirms an import by applying its mutations like a push and marking it
   * complete.
   *
   * Confirming a completed import again returns the original
   * acknowledgements without applying anything.
   *
   * @param identity - The caller.
   * @param importId - The import to confirm.
   * @param request - The device ID and the mutations to apply.
   */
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

  /**
   * Cancels an import that has not completed. Cancelling it again has no
   * further effect.
   *
   * @throws `BackendApplicationError` with code `validation_failed` if
   *   `deviceId` is empty.
   */
  async cancelImport(
    identity: VerifiedIdentity,
    importId: string,
    deviceId: string
  ): Promise<void> {
    validateIdentity(identity);
    assertDeviceId(deviceId);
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

  /**
   * Returns every record in the account that is not deleted, in server
   * version order.
   */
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

  /**
   * Marks the account for deletion, which blocks every other operation on
   * it. Requesting deletion again keeps the original request time.
   *
   * @param identity - The caller.
   * @param request - Must contain the account deletion confirmation token.
   * @returns The deletion status and the time deletion was first requested.
   */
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
