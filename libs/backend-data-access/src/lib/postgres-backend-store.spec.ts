import { PostgreSQLBackendStore } from './postgres-backend-store.js';
import { readPostgresMigrations } from './postgres-migrations.js';

describe('PostgreSQL backend store foundation', () => {
  it('requires either a pool or database URL', () => {
    expect(() => new PostgreSQLBackendStore({})).toThrow(
      'PostgreSQLBackendStore requires either a pool or databaseUrl.'
    );
  });

  it('loads ordered PostgreSQL migrations with checksums', async () => {
    await expect(readPostgresMigrations()).resolves.toEqual([
      expect.objectContaining({
        version: '0001_initial',
        checksum: expect.stringMatching(/^[a-f0-9]{64}$/),
        sql: expect.stringContaining('CREATE TABLE accounts'),
      }),
    ]);
  });
});
