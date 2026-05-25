import pg from 'pg';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config';

// `pg` ships as CommonJS. The ESM loader (tsx, ts-node-esm) can't statically
// pick named exports off it, so we go through the default and destructure.
const { Pool, types } = pg;

// Override DATE so it round-trips as a YYYY-MM-DD string instead of a JS Date.
// node-postgres builds the Date from server-local midnight, which then JSON-
// serialises to a full ISO timestamp, which broke the time-entry edit modal
// (input type="date" only accepts YYYY-MM-DD).
//   1082 = DATE
types.setTypeParser(1082, (v: string) => v);

// NUMERIC arrives as a string by default. That bit us once: a zero
// budget_hours was rendering as a 100% red bar because "0.00" is truthy.
// parseFloat is fine for our magnitudes (hours, budgets); revisit if we ever
// store amounts where precision matters.
//   1700 = NUMERIC
types.setTypeParser(1700, (v: string) => parseFloat(v));

export const pool = new Pool({
  connectionString: config.databaseUrl,
  // Single small VM in production, limited connections to spare. 10 has
  // handled the load comfortably.
  max: 10,
  idleTimeoutMillis: 30_000,
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: ReadonlyArray<unknown>,
): Promise<QueryResult<T>> {
  // pg's typings expect any[] (mutable), so we copy at the boundary.
  return pool.query<T>(text, params ? [...params] : undefined);
}

/**
 * Convenience for one-shot transactions. Returns whatever the callback returns; the
 * client is released regardless of outcome.
 */
export async function transaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
