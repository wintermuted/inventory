import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Pool, PoolClient } from 'pg';

/** A PostgreSQL schema migration read from `migrations/postgres`. */
export interface PostgresMigration {
  /** The migration's file name without `.sql`, such as `0001_initial`. */
  version: string;
  /** The SHA-256 hash of the SQL, as lowercase hexadecimal. */
  checksum: string;
  /** The SQL statements the migration runs. */
  sql: string;
}

/** A row of the `schema_migrations` table, as selected by the runner. */
interface MigrationRow {
  /** The version of an applied migration. */
  version: string;
  /** The checksum the migration had when it was applied. */
  checksum: string;
}

const migrationsPath = fileURLToPath(
  new URL('../../migrations/postgres', import.meta.url)
);

/** Returns the version of a migration file, its name without `.sql`. */
function migrationVersion(fileName: string): string {
  return fileName.replace(/\.sql$/u, '');
}

/** Returns the SHA-256 hash of some SQL, as lowercase hexadecimal. */
function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

/** Reads the `.sql` files in `migrations/postgres`, sorted by file name. */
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

/**
 * Applies every PostgreSQL migration that hasn't been applied yet, using a
 * connection from the pool. See {@link runPostgresMigrationsWithClient}.
 */
export async function runPostgresMigrations(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await runPostgresMigrationsWithClient(client);
  } finally {
    client.release();
  }
}

/**
 * Applies every PostgreSQL migration that hasn't been applied yet, in version
 * order, in one transaction on a client.
 *
 * Creates the `schema_migrations` table if needed and locks it, so concurrent
 * runs wait for each other. Safe to run repeatedly. Rolls back everything if
 * any migration fails.
 *
 * @throws `Error` if an applied migration's SQL has changed since it ran.
 */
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
