import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { pool } from './pool.js';

const migrationsDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../../../database/migrations');
const migrationLockKey = 73493218;

export async function migrate(db: Pool = pool, log: (message: string) => void = console.log): Promise<void> {
  const client = await db.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [migrationLockKey]);
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          filename TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      const applied = await client.query<{ filename: string }>('SELECT filename FROM schema_migrations');
      const appliedNames = new Set(applied.rows.map((row) => row.filename));
      const files = (await readdir(migrationsDirectory))
        .filter((name) => name.endsWith('.sql'))
        .sort();

      for (const filename of files) {
        if (appliedNames.has(filename)) continue;

        const sql = await readFile(join(migrationsDirectory, filename), 'utf8');
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
          await client.query('COMMIT');
          log(`Applied ${filename}`);
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [migrationLockKey]);
    }
  } finally {
    client.release();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  migrate()
    .then(() => pool.end())
    .catch(async (error: unknown) => {
      console.error('Migration failed:', error instanceof Error ? error.message : 'Unknown error');
      await pool.end();
      process.exitCode = 1;
    });
}
