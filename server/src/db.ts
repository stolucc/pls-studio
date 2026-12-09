import pg from 'pg';

export type Db = pg.Pool;

export function createPool(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  // An idle connection that fails (the database restarts, an administrator ends
  // the backend) is emitted here; without a listener that would end the process.
  // The pool drops the client and opens a fresh one when next needed.
  pool.on('error', (err) => {
    console.error('database: idle connection failed', err.message);
  });
  return pool;
}

/**
 * Run `fn` in a transaction; rolls back on error. The error thrown is the one
 * that made it fail: a ROLLBACK that fails too (the connection broke) only
 * gets the connection discarded instead of returned to the pool.
 */
export async function tx<T>(db: Db, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect();
  let broken: Error | undefined;
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (err) {
    await c.query('ROLLBACK').catch((e: Error) => {
      broken = e;
    });
    throw err;
  } finally {
    c.release(broken);
  }
}
