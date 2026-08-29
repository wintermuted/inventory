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

interface PostgreSQLBackendStoreOptions {
  databaseUrl?: string;
  pool?: PgPool;
  createAccountId?: () => string;
}

interface AccountRow {
  next_server_version: string;
  deletion_requested_at: Date | string | null;
}

interface AccountIdentityRow {
  account_id: string;
}

interface DeviceRow {
  device_id: string;
  display_name: string | null;
  last_accepted_client_sequence: string;
  last_pulled_version: string;
  last_seen_at: Date | string;
  retired_at: Date | string | null;
}

interface RecordRow {
  entity_type: SyncEntityType;
  entity_id: string;
  payload: unknown;
  deleted: boolean;
  server_version: string;
  server_updated_at: Date | string;
  schema_version: number;
}

interface MutationReceiptRow {
  mutation_id: string;
  device_id: string;
  entity_type: SyncEntityType;
  entity_id: string;
  client_sequence: string;
  mutation_fingerprint: string;
  server_version: string;
  accepted_at: Date | string;
}

interface AccountImportRow {
  import_id: string;
  device_id: string;
  status: AccountImport['status'];
  local_counts: SyncEntityCounts;
  created_at: Date | string;
  confirmed_at: Date | string | null;
  completed_at: Date | string | null;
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

function identityKey(identity: VerifiedIdentity): [string, string] {
  return [identity.issuer, identity.subject];
}

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

function toIsoString(value: Date | string | null): string | null {
  if (value === null) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : value;
}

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

class PostgreSQLBackendTransaction implements BackendTransaction {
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

export class PostgreSQLBackendStore implements BackendStore {
  private readonly pool: PgPool;
  private readonly ownsPool: boolean;
  private readonly createAccountId: () => string;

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

  async close(): Promise<void> {
    if (this.ownsPool) {
      await this.pool.end();
    }
  }

  async checkReady(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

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

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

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
