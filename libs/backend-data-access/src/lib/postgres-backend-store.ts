import pg, { type Pool as PgPool, type PoolClient } from 'pg';

import type {
  RemoteRecord,
  SyncEntityCounts,
  SyncEntityType,
} from '@inventory/sync-contracts';

import type {
  AccountImport,
  BackendDevice,
  BackendStore,
  BackendTransaction,
  MutationReceipt,
  VerifiedIdentity,
} from './backend-data-access.js';

/**
 * Settings for a {@link PostgreSQLBackendStore}. Give either `pool` or
 * `databaseUrl`.
 */
interface PostgreSQLBackendStoreOptions {
  /**
   * The PostgreSQL connection string used to open a pool the store owns.
   * Ignored when `pool` is given.
   */
  databaseUrl?: string;
  /**
   * An existing pool to use. The store doesn't close it. When left out, the
   * store opens its own pool from `databaseUrl`.
   */
  pool?: PgPool;
  /**
   * Returns the ID for a new account, which must be a UUID because the
   * column is `uuid`. Defaults to a random UUID.
   */
  createAccountId?: () => string;
}

/** The columns of the `accounts` table that the store reads. */
interface AccountRow {
  /** The server version the next write will receive, as a decimal string. */
  next_server_version: string;
  /** When deletion was requested, or `null` if it wasn't. */
  deletion_requested_at: Date | string | null;
}

/** A row of the `account_identities` table, as selected by the store. */
interface AccountIdentityRow {
  /** The ID of the account linked to the identity. */
  account_id: string;
}

/** A row of the `devices` table. See {@link BackendDevice}. */
interface DeviceRow {
  /** The client-generated ID of the device. */
  device_id: string;
  /** The user-facing name of the device, or `null`. */
  display_name: string | null;
  /** The highest accepted client sequence, as a decimal string. */
  last_accepted_client_sequence: string;
  /** The server version the device last pulled to, as a decimal string. */
  last_pulled_version: string;
  /** When the device was last seen. */
  last_seen_at: Date | string;
  /** When the device was retired, or `null` while it is active. */
  retired_at: Date | string | null;
}

/** A row of the `account_records` table. See {@link RemoteRecord}. */
interface RecordRow {
  /** The type of the synced entity. */
  entity_type: SyncEntityType;
  /** The stable ID of the entity. */
  entity_id: string;
  /** The entity's data, or `null` for a deletion tombstone. */
  payload: unknown;
  /** Whether the row is a deletion tombstone. */
  deleted: boolean;
  /** The server version of the latest change, as a decimal string. */
  server_version: string;
  /** When the server accepted the latest change. */
  server_updated_at: Date | string;
  /** The sync schema version the record was written with. */
  schema_version: number;
}

/** A row of the `mutation_receipts` table. See {@link MutationReceipt}. */
interface MutationReceiptRow {
  /** The client-generated ID of the mutation. */
  mutation_id: string;
  /** The ID of the device that pushed the mutation. */
  device_id: string;
  /** The type of the entity the mutation changed. */
  entity_type: SyncEntityType;
  /** The stable ID of the entity the mutation changed. */
  entity_id: string;
  /** The device's sequence number for the mutation, as a decimal string. */
  client_sequence: string;
  /** The fingerprint of the mutation's content. */
  mutation_fingerprint: string;
  /** The server version given to the change, as a decimal string. */
  server_version: string;
  /** When the server accepted the mutation. */
  accepted_at: Date | string;
}

/** A row of the `account_imports` table. See {@link AccountImport}. */
interface AccountImportRow {
  /** The server-generated ID of the import. */
  import_id: string;
  /** The ID of the device that started the import. */
  device_id: string;
  /** The stage the import is in. */
  status: AccountImport['status'];
  /** The number of current records of each type on the device. */
  local_counts: SyncEntityCounts;
  /** When the import was created. */
  created_at: Date | string;
  /** When the import was confirmed, or `null` before. */
  confirmed_at: Date | string | null;
  /** When the import was applied, or `null` before. */
  completed_at: Date | string | null;
}

/** An account's data loaded into memory for the length of a transaction. */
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

/** Returns the issuer and subject of an identity as query parameters. */
function identityKey(identity: VerifiedIdentity): [string, string] {
  return [identity.issuer, identity.subject];
}

/** Returns a deep copy of a structured-cloneable value. */
function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

/**
 * Converts a timestamp column value to an ISO 8601 string. Strings are
 * returned unchanged and `null` stays `null`.
 */
function toIsoString(value: Date | string | null): string | null {
  if (value === null) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : value;
}

/** Creates an account's in-memory state from its row, with no child data. */
function createAccountState(row: AccountRow): AccountState {
  return {
    nextServerVersion: BigInt(row.next_server_version),
    deletionRequestedAt: toIsoString(row.deletion_requested_at),
    devices: new Map(),
    records: new Map(),
    receipts: new Map(),
    imports: new Map(),
  };
}

/**
 * A {@link BackendTransaction} that works on an account's state loaded from
 * PostgreSQL. Changes are written back by the store when the operation ends.
 */
class PostgreSQLBackendTransaction implements BackendTransaction {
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
 * A {@link BackendStore} that keeps accounts in PostgreSQL, using the schema
 * from `migrations/postgres`.
 *
 * Each transaction locks the account's row, so operations on the same account
 * run one at a time.
 */
export class PostgreSQLBackendStore implements BackendStore {
  private readonly pool: PgPool;
  private readonly ownsPool: boolean;
  private readonly createAccountId: () => string;

  /**
   * Creates a store that uses a given pool or opens its own.
   *
   * @throws `Error` if neither `pool` nor `databaseUrl` is given.
   */
  constructor(options: PostgreSQLBackendStoreOptions) {
    if (!options.pool && !options.databaseUrl) {
      throw new Error(
        'PostgreSQLBackendStore requires either a pool or databaseUrl.'
      );
    }
    this.pool =
      options.pool ??
      new pg.Pool({
        connectionString: options.databaseUrl,
      });
    this.ownsPool = !options.pool;
    this.createAccountId =
      options.createAccountId ?? (() => crypto.randomUUID());
  }

  /**
   * Closes the store's connection pool if the store opened it. A pool passed
   * in options is left open.
   */
  async close(): Promise<void> {
    if (this.ownsPool) {
      await this.pool.end();
    }
  }

  /** Runs a trivial query, rejecting if the database can't be reached. */
  async checkReady(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  /**
   * Returns the identity's account ID, creating an empty account if needed.
   * If a concurrent request creates the account first, returns that one.
   */
  async resolveAccount(identity: VerifiedIdentity): Promise<string> {
    const [issuer, subject] = identityKey(identity);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<AccountIdentityRow>(
        `SELECT account_id
         FROM account_identities
         WHERE issuer = $1 AND subject = $2`,
        [issuer, subject]
      );
      if (existing.rowCount) {
        await client.query('COMMIT');
        return existing.rows[0].account_id;
      }

      const accountId = this.createAccountId();
      await client.query('INSERT INTO accounts (account_id) VALUES ($1)', [
        accountId,
      ]);
      await client.query(
        `INSERT INTO account_identities (account_id, issuer, subject)
         VALUES ($1, $2, $3)`,
        [accountId, issuer, subject]
      );
      await client.query('COMMIT');
      return accountId;
    } catch (error) {
      await client.query('ROLLBACK');
      if (isUniqueViolation(error)) {
        const existing = await client.query<AccountIdentityRow>(
          `SELECT account_id
           FROM account_identities
           WHERE issuer = $1 AND subject = $2`,
          [issuer, subject]
        );
        if (existing.rowCount) {
          return existing.rows[0].account_id;
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Loads and locks an account, runs an operation on it and writes the
   * result back in one database transaction, rolling back if anything fails.
   *
   * @returns A copy of the operation's result.
   */
  async transact<T>(
    accountId: string,
    operation: (transaction: BackendTransaction) => T | Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const state = await loadAccountState(client, accountId);
      const result = await operation(new PostgreSQLBackendTransaction(state));
      await persistAccountState(client, accountId, state);
      await client.query('COMMIT');
      return cloneValue(result);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

/** Returns whether an error is a PostgreSQL unique constraint violation. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

/**
 * Loads all of an account's data and locks its `accounts` row until the
 * transaction ends.
 *
 * @throws `Error` if the account doesn't exist.
 */
async function loadAccountState(
  client: PoolClient,
  accountId: string
): Promise<AccountState> {
  const account = await client.query<AccountRow>(
    `SELECT next_server_version, deletion_requested_at
     FROM accounts
     WHERE account_id = $1
     FOR UPDATE`,
    [accountId]
  );
  if (!account.rowCount) {
    throw new Error('Account not found.');
  }

  const state = createAccountState(account.rows[0]);
  const [devices, records, receipts, imports] = await Promise.all([
    client.query<DeviceRow>(
      `SELECT device_id, display_name, last_accepted_client_sequence,
              last_pulled_version, last_seen_at, retired_at
       FROM devices
       WHERE account_id = $1`,
      [accountId]
    ),
    client.query<RecordRow>(
      `SELECT entity_type, entity_id, payload, deleted, server_version,
              server_updated_at, schema_version
       FROM account_records
       WHERE account_id = $1`,
      [accountId]
    ),
    client.query<MutationReceiptRow>(
      `SELECT mutation_id, device_id, entity_type, entity_id, client_sequence,
              mutation_fingerprint, server_version, accepted_at
       FROM mutation_receipts
       WHERE account_id = $1`,
      [accountId]
    ),
    client.query<AccountImportRow>(
      `SELECT import_id, device_id, status, local_counts, created_at,
              confirmed_at, completed_at
       FROM account_imports
       WHERE account_id = $1`,
      [accountId]
    ),
  ]);

  for (const row of devices.rows) {
    state.devices.set(row.device_id, {
      deviceId: row.device_id,
      displayName: row.display_name,
      lastAcceptedClientSequence: Number(row.last_accepted_client_sequence),
      lastPulledVersion: row.last_pulled_version,
      lastSeenAt: toIsoString(row.last_seen_at) ?? '',
      retiredAt: toIsoString(row.retired_at),
    });
  }

  for (const row of records.rows) {
    const record = {
      entityType: row.entity_type,
      entityId: row.entity_id,
      payload: row.payload,
      deleted: row.deleted,
      serverVersion: row.server_version,
      serverUpdatedAt: toIsoString(row.server_updated_at) ?? '',
      schemaVersion: row.schema_version,
    } as RemoteRecord;
    state.records.set(recordKey(record.entityType, record.entityId), record);
  }

  for (const row of receipts.rows) {
    state.receipts.set(row.mutation_id, {
      mutationId: row.mutation_id,
      deviceId: row.device_id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      clientSequence: Number(row.client_sequence),
      mutationFingerprint: row.mutation_fingerprint,
      serverVersion: row.server_version,
      acceptedAt: toIsoString(row.accepted_at) ?? '',
    });
  }

  for (const row of imports.rows) {
    state.imports.set(row.import_id, {
      importId: row.import_id,
      deviceId: row.device_id,
      status: row.status,
      localCounts: row.local_counts,
      createdAt: toIsoString(row.created_at) ?? '',
      confirmedAt: toIsoString(row.confirmed_at),
      completedAt: toIsoString(row.completed_at),
    });
  }

  return state;
}

/**
 * Writes an account's state back to the database, replacing all of its
 * devices, records, receipts and imports.
 */
async function persistAccountState(
  client: PoolClient,
  accountId: string,
  state: AccountState
): Promise<void> {
  await client.query(
    `UPDATE accounts
     SET next_server_version = $2,
         deletion_requested_at = $3,
         updated_at = now()
     WHERE account_id = $1`,
    [accountId, state.nextServerVersion.toString(), state.deletionRequestedAt]
  );

  await client.query('DELETE FROM account_imports WHERE account_id = $1', [
    accountId,
  ]);
  await client.query('DELETE FROM mutation_receipts WHERE account_id = $1', [
    accountId,
  ]);
  await client.query('DELETE FROM account_records WHERE account_id = $1', [
    accountId,
  ]);
  await client.query('DELETE FROM devices WHERE account_id = $1', [accountId]);

  for (const device of state.devices.values()) {
    await client.query(
      `INSERT INTO devices (
         account_id, device_id, display_name, last_accepted_client_sequence,
         last_pulled_version, last_seen_at, retired_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        accountId,
        device.deviceId,
        device.displayName,
        device.lastAcceptedClientSequence,
        device.lastPulledVersion,
        device.lastSeenAt,
        device.retiredAt,
      ]
    );
  }

  for (const record of state.records.values()) {
    await client.query(
      `INSERT INTO account_records (
         account_id, entity_type, entity_id, payload, deleted, server_version,
         server_updated_at, schema_version
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        accountId,
        record.entityType,
        record.entityId,
        record.payload,
        record.deleted,
        record.serverVersion,
        record.serverUpdatedAt,
        record.schemaVersion,
      ]
    );
  }

  for (const receipt of state.receipts.values()) {
    await client.query(
      `INSERT INTO mutation_receipts (
         account_id, mutation_id, device_id, entity_type, entity_id,
         client_sequence, mutation_fingerprint, server_version, accepted_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        accountId,
        receipt.mutationId,
        receipt.deviceId,
        receipt.entityType,
        receipt.entityId,
        receipt.clientSequence,
        receipt.mutationFingerprint,
        receipt.serverVersion,
        receipt.acceptedAt,
      ]
    );
  }

  for (const accountImport of state.imports.values()) {
    await client.query(
      `INSERT INTO account_imports (
         account_id, import_id, device_id, status, local_counts, created_at,
         confirmed_at, completed_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        accountId,
        accountImport.importId,
        accountImport.deviceId,
        accountImport.status,
        accountImport.localCounts,
        accountImport.createdAt,
        accountImport.confirmedAt,
        accountImport.completedAt,
      ]
    );
  }
}
