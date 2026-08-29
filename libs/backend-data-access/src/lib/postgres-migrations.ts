import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Pool, PoolClient } from 'pg';

export interface PostgresMigration {
  version: string;
  checksum: string;
  sql: string;
}

interface MigrationRow {
  version: string;
  checksum: string;
}

const migrationsPath = fileURLToPath(
  new URL('../../migrations/postgres', import.meta.url)
);

function migrationVersion(fileName: string): string {
  return fileName.replace(/\.sql$/u, '');
}

function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export async function readPostgresMigrations(): Promise<PostgresMigration[]> {
  const fileNames = (await readdir(migrationsPath))
    .filter((fileName) => fileName.endsWith('.sql'))
    .sort((left, right) => left.localeCompare(right));

  return Promise.all(
    fileNames.map(async (fileName) => {
      const sql = await readFile(join(migrationsPath, fileName), 'utf8');
      return {
        version: migrationVersion(fileName),
        checksum: checksum(sql),
        sql,
      };
    })
  );
}

export async function runPostgresMigrations(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await runPostgresMigrationsWithClient(client);
  } finally {
    client.release();
  }
}

export async function runPostgresMigrationsWithClient(
  client: PoolClient
): Promise<void> {
  const migrations = await readPostgresMigrations();
  await client.query('BEGIN');
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await client.query('LOCK TABLE schema_migrations IN EXCLUSIVE MODE');

    for (const migration of migrations) {
      const existing = await client.query<MigrationRow>(
        'SELECT version, checksum FROM schema_migrations WHERE version = $1',
        [migration.version]
      );
      if (
        existing.rowCount &&
        existing.rows[0].checksum !== migration.checksum
      ) {
        throw new Error(
          `PostgreSQL migration ${migration.version} checksum changed.`
        );
      }
      if (existing.rowCount) {
        continue;
      }

      await client.query(migration.sql);
      await client.query(
        'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)',
        [migration.version, migration.checksum]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
