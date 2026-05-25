/**
 * Hand-rolled migration runner. Picked over a library when the schema was
 * four tables; it's stayed simple enough that node-pg-migrate / Prisma have
 * never won out.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pool } from './pool';
import { log } from '../logger';

const MIGRATIONS_DIR = join(__dirname, 'migrations');

async function ensureMigrationTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function appliedMigrations(): Promise<Set<string>> {
  const result = await pool.query<{ filename: string }>('SELECT filename FROM schema_migrations');
  return new Set(result.rows.map(r => r.filename));
}

async function run(): Promise<void> {
  await ensureMigrationTable();
  const applied = await appliedMigrations();
  const files = readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      log.debug(`skip ${file} (already applied)`);
      continue;
    }
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    log.info(`applying ${file}`);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      log.error(`migration failed: ${file}`, { err: (err as Error).message });
      throw err;
    } finally {
      client.release();
    }
  }
  log.info('migrations complete');
}

run()
  .then(() => pool.end())
  .catch(async err => {
    log.error('migration runner failed', { err: (err as Error).message });
    await pool.end().catch(() => undefined);
    process.exit(1);
  });
