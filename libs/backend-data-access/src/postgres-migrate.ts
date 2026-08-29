import pg from 'pg';

import { runPostgresMigrations } from './lib/postgres-migrations.js';

const databaseUrl = process.env['INVENTORY_API_DATABASE_URL']?.trim();

if (!databaseUrl) {
  throw new Error('INVENTORY_API_DATABASE_URL is required to run migrations.');
}

const pool = new pg.Pool({ connectionString: databaseUrl });

try {
  await runPostgresMigrations(pool);
  console.log('PostgreSQL migrations applied.');
} finally {
  await pool.end();
}
