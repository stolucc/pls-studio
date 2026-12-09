// The collaboration server against a database that misbehaves: a failed
// save must not end the process or lose changes, a client resetting its
// connection mid-handshake must not end the process, and one editor's burst
// of changes must not queue a query per message. A fake database stands in
// for PostgreSQL, so failures can be injected at will.

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import net from 'node:net';
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';
import { WebSocket } from 'ws';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { Db } from '../src/db.ts';
import { attachCollab, type Collab, type CollabOptions } from '../src/ws.ts';

const PID = '11111111-1111-4111-8111-111111111111';
const APP = 'http://app.example';

const until = async (cond: () => boolean, ms = 5000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 10));
  }
};

interface FakeDb {
  db: Db;
  /** Updates written to project_updates, and the snapshots written by compaction. */
  inserts: Buffer[];
  states: Buffer[];
  /** Most INSERTs in flight at once. */
  maxInFlight: number;
  /** Make the next n INSERTs fail; connect() fails while connectFails > 0 (decremented per call). */
  insertFails: number;
  connectFails: number;
  /** ROLLBACK fails too (the connection broke). */
  rollbackFails: boolean;
  /** Each INSERT takes this long. */
  insertMs: number;
  released: unknown[];
}

function fakeDb(): FakeDb {
  let inFlight = 0;
  const f: FakeDb = {
    inserts: [],
    states: [],
    maxInFlight: 0,
    insertFails: 0,
    connectFails: 0,
    rollbackFails: false,
    insertMs: 0,
    released: [],
    db: null as unknown as Db,
  };
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('project_members')) return { rows: [{ role: 'editor' }], rowCount: 1 };
    if (sql.includes('display_name')) return { rows: [{ display_name: 'U' }], rowCount: 1 };
    if (sql.startsWith('INSERT INTO project_updates')) {
      inFlight += 1;
      f.maxInFlight = Math.max(f.maxInFlight, inFlight);
      try {
        if (f.insertMs) await new Promise((r) => setTimeout(r, f.insertMs));
        if (f.insertFails > 0) {
          f.insertFails -= 1;
          throw new Error('INSERT failed (injected)');
        }
        f.inserts.push(params[1] as Buffer);
      } finally {
        inFlight -= 1;
      }
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith('SELECT max(id)')) return { rows: [{ m: null }], rowCount: 1 };
    if (sql.startsWith('UPDATE projects SET yjs_state')) {
      f.states.push(params[1] as Buffer);
      return { rows: [], rowCount: 1 };
    }
    if (sql === 'ROLLBACK' && f.rollbackFails) throw new Error('ROLLBACK failed (injected)');
    return { rows: [], rowCount: 0 };
  };
  f.db = {
    query,
    connect: async () => {
      if (f.connectFails > 0) {
        f.connectFails -= 1;
        throw new Error('ECONNREFUSED (injected)');
      }
      return {
        query: async (sql: string, params?: unknown[]) => {
          // (a compaction whose transaction fails part-way: the snapshot UPDATE)
          if (sql.startsWith('UPDATE projects SET yjs_state') && f.rollbackFails)
            throw new Error('connection lost (injected)');
          return query(sql, params);
        },
        release: (err?: unknown) => {
          f.released.push(err);
        },
      };
    },
  } as unknown as Db;
  return f;
}

let server: Server | null = null;
let collab: Collab | null = null;

afterEach(async () => {
  await collab?.close();
  collab = null;
  await new Promise((r) => (server ? server.close(r) : r(null)));
  server = null;
});

/** A collaboration server on the fake database; every connection is user u1, an editor. */
async function start(f: FakeDb, opts: CollabOptions = {}) {
  server = createServer();
  const sessionMw = (req: unknown, _res: unknown, next: () => void) => {
    Object.assign(req as object, { session: { userId: 'u1' }, sessionID: 's1' });
    next();
  };
  collab = attachCollab(server, f.db, sessionMw, APP, opts);
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  return (server.address() as AddressInfo).port;
}

const open = (port: number) =>
  new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/projects/${PID}`, {
      headers: { origin: APP },
    });
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });

/** A sync message carrying an update that sets key `k` of map 'm'. */
function updateMessage(k: string) {
  const doc = new Y.Doc();
  doc.getMap('m').set(k, k);
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 0);
  syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(doc));
  return encoding.toUint8Array(enc);
}

/** The keys of map 'm' in a document made of these updates. */
function keysOf(updates: Uint8Array[]) {
  const doc = new Y.Doc();
  for (const u of updates) Y.applyUpdate(doc, u);
  return [...doc.getMap('m').keys()].sort();
}

/** Errors that would have ended the process (unhandled rejections, uncaught exceptions) while `fn` ran. */
async function fatalErrorsDuring(fn: () => Promise<void>) {
  const seen: unknown[] = [];
  const onError = (err: unknown) => seen.push(err);
  process.on('unhandledRejection', onError);
  process.on('uncaughtException', onError);
  try {
    await fn();
    await new Promise((r) => setTimeout(r, 100));
  } finally {
    process.off('unhandledRejection', onError);
    process.off('uncaughtException', onError);
  }
  return seen;
}

describe('saving rooms when the database fails', () => {
  it('survives a compaction that cannot get a connection', async () => {
    const f = fakeDb();
    f.connectFails = Infinity;
    const port = await start(f, { closeAfterMs: 20, saveRetryMs: 10 });
    const errors = await fatalErrorsDuring(async () => {
      const ws = await open(port);
      ws.close();
      await until(() => collab!.rooms.size === 0);
    });
    expect(errors).toEqual([]);
  });

  it('survives a ROLLBACK that fails and discards that connection', async () => {
    const f = fakeDb();
    f.rollbackFails = true;
    const port = await start(f, { closeAfterMs: 20, saveRetryMs: 10 });
    const errors = await fatalErrorsDuring(async () => {
      const ws = await open(port);
      ws.close();
      await until(() => f.released.length > 0);
    });
    expect(errors).toEqual([]);
    expect(f.released[0]).toBeInstanceOf(Error);
  });

  it('retries the save of a room whose changes could not be written, until it succeeds', async () => {
    const f = fakeDb();
    const port = await start(f, { closeAfterMs: 20, saveRetryMs: 10 });
    const ws = await open(port);
    f.insertFails = 1;
    f.connectFails = 3; // (the first three compactions fail too)
    ws.send(updateMessage('kept'));
    await until(() => f.insertFails === 0);
    ws.close();
    await until(() => f.states.length > 0);
    expect(f.inserts).toEqual([]);
    expect(keysOf([f.states[0]])).toEqual(['kept']);
  });

  it('does not retry when every change is already in the database', async () => {
    const f = fakeDb();
    const port = await start(f, { closeAfterMs: 20, saveRetryMs: 10 });
    const ws = await open(port);
    ws.send(updateMessage('a'));
    await until(() => f.inserts.length === 1);
    f.connectFails = 1;
    ws.close();
    await until(() => f.connectFails === 0);
    await new Promise((r) => setTimeout(r, 100));
    // (one failed attempt, no retry: the update is in project_updates and a fresh room replays it)
    expect(f.states).toEqual([]);
  });
});

describe('write batching', () => {
  it('keeps at most one write per room in flight and loses no change', async () => {
    const f = fakeDb();
    f.insertMs = 30;
    const port = await start(f);
    const ws = await open(port);
    const N = 100;
    for (let i = 0; i < N; i++) ws.send(updateMessage(`k${i}`));
    const expected = Array.from({ length: N }, (_, i) => `k${i}`).sort();
    await until(() => keysOf(f.inserts).length === N);
    expect(keysOf(f.inserts)).toEqual(expected);
    expect(f.maxInFlight).toBe(1);
    expect(f.inserts.length).toBeLessThan(N / 4);
    ws.close();
  });
});

describe('upgrade handshake', () => {
  it('survives a client that resets the connection while the server checks its access', async () => {
    const f = fakeDb();
    const slow = f.db.query.bind(f.db);
    (f.db as unknown as { query: typeof slow }).query = (async (
      ...args: Parameters<typeof slow>
    ) => {
      await new Promise((r) => setTimeout(r, 150));
      return slow(...args);
    }) as typeof slow;
    const port = await start(f);
    const errors = await fatalErrorsDuring(async () => {
      await new Promise<void>((resolve) => {
        const c = net.connect(port, '127.0.0.1', () => {
          c.write(
            `GET /ws/projects/${PID} HTTP/1.1\r\nHost: a\r\nOrigin: ${APP}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`,
          );
          setTimeout(() => {
            c.resetAndDestroy();
            resolve();
          }, 30);
        });
        c.on('error', () => {});
      });
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(errors).toEqual([]);
  });
});
