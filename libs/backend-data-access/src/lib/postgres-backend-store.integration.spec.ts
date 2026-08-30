import pg, { type Pool as PgPool } from 'pg';

import type { RemoteRecord } from '@inventory/sync-contracts';

import { createEmptySyncEntityCounts } from './backend-data-access.js';
import { PostgreSQLBackendStore } from './postgres-backend-store.js';
import { runPostgresMigrations } from './postgres-migrations.js';

const databaseUrl = process.env['INVENTORY_TEST_DATABASE_URL'] ?? '';
const describePostgres = databaseUrl ? describe : describe.skip;
let nextAccount = 1;

function createSchemaName(): string {
  return `inventory_test_${crypto.randomUUID().replaceAll('-', '_')}`;
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function createAccountIdFactory(): () => string {
  return () =>
    `00000000-0000-4000-8000-${(nextAccount++).toString().padStart(12, '0')}`;
}

function createIngredientRecord(serverVersion: string): RemoteRecord {
  const updatedAt = '2026-08-29T00:00:00.000Z';
  return {
    entityType: 'ingredient',
    entityId: 'ingredient-flour',
    payload: {
      id: 'ingredient-flour',
      name: 'Flour',
      normalizedName: 'flour',
      category: 'Baking',
      location: 'Pantry',
      imageUrl: null,
      tags: ['baking'],
      measurementSystem: 'imperial',
      quantityUnit: 'cup',
      quantity: 4,
      remainingQuantity: 4,
      defrostTimeMinutes: null,
      notes: '',
      inKitchen: true,
      present: true,
      source: 'custom',
      updatedAt,
    },
    deleted: false,
    serverVersion,
    serverUpdatedAt: updatedAt,
    schemaVersion: 1,
  };
}

describePostgres('PostgreSQLBackendStore integration', () => {
  let adminPool: PgPool;
  let pool: PgPool;
  let schemaName: string;

  beforeAll(async () => {
    schemaName = createSchemaName();
    adminPool = new pg.Pool({ connectionString: databaseUrl });
    await adminPool.query(`CREATE SCHEMA ${quoteIdentifier(schemaName)}`);
    pool = new pg.Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schemaName}`,
    });
    await runPostgresMigrations(pool);
  });

  afterAll(async () => {
    await pool?.end();
    await adminPool?.query(
      `DROP SCHEMA IF EXISTS ${quoteIdentifier(schemaName)} CASCADE`
    );
    await adminPool?.end();
  });

  it('applies migrations to the isolated schema', async () => {
    await expect(
      pool.query('SELECT version FROM schema_migrations ORDER BY version')
    ).resolves.toMatchObject({
      rows: [{ version: '0001_initial' }],
    });
  });

  it('persists account state through real PostgreSQL transactions', async () => {
    const store = new PostgreSQLBackendStore({
      pool,
      createAccountId: createAccountIdFactory(),
    });
    const accountId = await store.resolveAccount({
      issuer: 'https://issuer.example',
      subject: 'subject-one',
    });

    await store.transact(accountId, (transaction) => {
      transaction.putDevice({
        deviceId: 'device-one',
        displayName: 'Kitchen tablet',
        lastAcceptedClientSequence: 1,
        lastPulledVersion: '0',
        lastSeenAt: '2026-08-29T00:00:00.000Z',
        retiredAt: null,
      });
      const serverVersion = transaction.allocateServerVersion();
      const record = createIngredientRecord(serverVersion);
      transaction.putRecord(record);
      transaction.putMutationReceipt({
        mutationId: 'mutation-one',
        deviceId: 'device-one',
        entityType: record.entityType,
        entityId: record.entityId,
        clientSequence: 1,
        mutationFingerprint: 'fingerprint-one',
        serverVersion,
        acceptedAt: '2026-08-29T00:00:00.000Z',
      });
      transaction.putImport({
        importId: 'import-one',
        deviceId: 'device-one',
        status: 'pending-confirmation',
        localCounts: createEmptySyncEntityCounts(),
        createdAt: '2026-08-29T00:00:00.000Z',
        confirmedAt: null,
        completedAt: null,
      });
    });

    await expect(
      store.transact(accountId, (transaction) => ({
        device: transaction.getDevice('device-one'),
        latestServerVersion: transaction.getLatestServerVersion(),
        record: transaction.getRecord('ingredient', 'ingredient-flour'),
        recordsAfterZero: transaction.listRecordsAfter('0'),
        receipt: transaction.getMutationReceipt('mutation-one'),
        accountImport: transaction.getImport('import-one'),
      }))
    ).resolves.toMatchObject({
      device: { deviceId: 'device-one', lastAcceptedClientSequence: 1 },
      latestServerVersion: '1',
      record: { entityType: 'ingredient', entityId: 'ingredient-flour' },
      recordsAfterZero: [
        { entityType: 'ingredient', entityId: 'ingredient-flour' },
      ],
      receipt: { mutationId: 'mutation-one', serverVersion: '1' },
      accountImport: { importId: 'import-one', status: 'pending-confirmation' },
    });
  });

  it('rolls back failed transactions and isolates identities', async () => {
    const store = new PostgreSQLBackendStore({
      pool,
      createAccountId: createAccountIdFactory(),
    });
    const accountOne = await store.resolveAccount({
      issuer: 'https://issuer.example',
      subject: 'subject-two',
    });
    const accountOneAgain = await store.resolveAccount({
      issuer: 'https://issuer.example',
      subject: 'subject-two',
    });
    const accountTwo = await store.resolveAccount({
      issuer: 'https://issuer.example',
      subject: 'subject-three',
    });

    expect(accountOneAgain).toBe(accountOne);
    expect(accountTwo).not.toBe(accountOne);

    await expect(
      store.transact(accountOne, (transaction) => {
        transaction.putDevice({
          deviceId: 'device-rollback',
          displayName: null,
          lastAcceptedClientSequence: 0,
          lastPulledVersion: '0',
          lastSeenAt: '2026-08-29T00:00:00.000Z',
          retiredAt: null,
        });
        throw new Error('rollback');
      })
    ).rejects.toThrow('rollback');

    await expect(
      store.transact(accountOne, (transaction) =>
        transaction.getDevice('device-rollback')
      )
    ).resolves.toBeUndefined();
  });
});
