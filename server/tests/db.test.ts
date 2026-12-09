// The connection pool and transactions when connections fail.

import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPool, tx, type Db } from '../src/db.ts';
import { assertTestDatabase, TEST_DB } from './helpers.ts';

let admin: Db;

beforeAll(() => {
  assertTestDatabase(TEST_DB);
  admin = createPool(TEST_DB);
});
afterAll(async () => {
  await admin.end();
});

describe('database pool', () => {
  it('logs an idle connection that the server ends instead of crashing, and recovers', async () => {
    const pool = createPool(TEST_DB);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const thrown: unknown[] = [];
    const onError = (err: unknown) => thrown.push(err);
    process.on('uncaughtException', onError);
    try {
      const client = await pool.connect();
      const pid = (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      client.release(); // (idle in the pool now)
      await admin.query('SELECT pg_terminate_backend($1)', [pid]);
      await vi.waitFor(() => expect(logged).toHaveBeenCalled());
      expect(String(logged.mock.calls[0][0])).toContain('idle connection failed');
      expect(thrown).toEqual([]);
      expect((await pool.query('SELECT 1 AS one')).rows[0].one).toBe(1);
    } finally {
      process.off('uncaughtException', onError);
      logged.mockRestore();
      await pool.end();
    }
  });

  it('throws the error that failed a transaction, and discards a connection whose ROLLBACK failed', async () => {
    let released: unknown = 'not released';
    const client = {
      query: async (sql: string) => {
        if (sql === 'ROLLBACK') throw new Error('connection lost');
        return { rows: [] };
      },
      release: (err?: unknown) => {
        released = err;
      },
    } as unknown as pg.PoolClient;
    const db = { connect: async () => client } as unknown as Db;
    await expect(
      tx(db, async () => {
        throw new Error('the real failure');
      }),
    ).rejects.toThrow('the real failure');
    expect(released).toBeInstanceOf(Error);
  });
});
