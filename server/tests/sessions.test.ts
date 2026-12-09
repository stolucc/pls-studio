// Anonymous requests write no session rows (the CSRF token of a visitor
// without a session is signed, not stored), and the CSRF check holds for both
// kinds of token.

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonymousCsrfTokens } from '../src/app.ts';
import { agent, ORIGIN, signedUp, startEnv, type TestEnv } from './helpers.ts';

let env: TestEnv;

const sessionRows = async () =>
  (await env.db.query('SELECT count(*)::int AS n FROM session')).rows[0].n as number;

/** The csrf-token cookie a response sets. */
const csrfCookie = (res: request.Response) => {
  const set = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const m = /(?:^|;\s*)csrf-token=([^;]+)/.exec(set.find((c) => c.startsWith('csrf-token=')) ?? '');
  return m ? decodeURIComponent(m[1]) : null;
};

beforeAll(async () => {
  env = await startEnv();
});
afterAll(async () => {
  await env.close();
});

describe('anonymous visitors', () => {
  it('create no session rows with GET requests', async () => {
    const before = await sessionRows();
    for (let i = 0; i < 5; i++) {
      const r = await request(env.app).get('/api/auth/session');
      expect(r.status).toBe(200);
      expect(r.body.csrfToken).toBeTruthy();
      expect(csrfCookie(r)).toBe(r.body.csrfToken);
    }
    for (let i = 0; i < 5; i++) await request(env.app).get('/api/does-not-exist');
    await request(env.app).get('/api/projects');
    await request(env.app).get('/api/auth/invitations/nope');
    expect(await sessionRows()).toBe(before);
  });

  it('keep the token they were given across requests', async () => {
    const a = await agent(env);
    const first = (await a.get('/api/auth/session')).body.csrfToken;
    expect((await a.get('/api/auth/session')).body.csrfToken).toBe(first);
  });

  it('can register and sign in with it, and get a session token on sign-in', async () => {
    const before = await sessionRows();
    const a = await signedUp(env, 'anon@example.org');
    expect(await sessionRows()).toBe(before + 1);
    const anonymous = (await request(env.app).get('/api/auth/session')).body.csrfToken;
    const mine = (await a.get('/api/auth/session')).body.csrfToken;
    expect(mine).not.toBe(anonymous);
    expect(mine).not.toContain('.');
  });
});

describe('the CSRF check', () => {
  it('refuses a missing token, one that does not match the cookie, and a forged one', async () => {
    const a = await agent(env);
    const token = (await a.get('/api/auth/session')).body.csrfToken as string;
    const login = { email: 'nobody@example.org', password: 'x' };
    const post = () => a.raw.post('/api/auth/login').set('Origin', ORIGIN).send(login);
    expect((await post()).status).toBe(403);
    // (another valid anonymous token, not the one in this browser's cookie)
    const other = anonymousCsrfTokens(env.deps.config.SESSION_SECRET).issue();
    expect((await post().set('X-CSRF-Token', other)).status).toBe(403);
    // (cookie and header agree, but the server never issued the token)
    const forged = `${'a'.repeat(32)}.${'b'.repeat(64)}`;
    const r = await request(env.app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .set('Cookie', `csrf-token=${forged}`)
      .set('X-CSRF-Token', forged)
      .send(login);
    expect(r.status).toBe(403);
    // the real one gets through the check (and fails the login)
    expect((await post().set('X-CSRF-Token', token)).status).toBe(400);
  });

  it('does not take an anonymous token for a signed-in session', async () => {
    const a = await signedUp(env, 'signed@example.org');
    const anonymous = anonymousCsrfTokens(env.deps.config.SESSION_SECRET).issue();
    const sid = a.cookie().find((c) => c.name === 'pls.sid')!;
    const r = await request(env.app)
      .post('/api/projects')
      .set('Origin', ORIGIN)
      .set('Cookie', `pls.sid=${sid.value}; csrf-token=${anonymous}`)
      .set('X-CSRF-Token', anonymous)
      .send({ name: 'x' });
    expect(r.status).toBe(403);
    expect((await a.post('/api/projects', { name: 'x' })).status).toBe(201);
  });
});

describe('ending sessions', () => {
  it('finds a user’s sessions through an index', async () => {
    const c = await env.db.connect();
    try {
      await c.query('SET enable_seqscan = off');
      const plan = (
        await c.query(
          "EXPLAIN DELETE FROM session WHERE sess->>'userId' = $1 AND ($2::text IS NULL OR sid <> $2)",
          ['u', null],
        )
      ).rows
        .map((r) => r['QUERY PLAN'])
        .join('\n');
      expect(plan).toContain('session_user_idx');
    } finally {
      c.release();
    }
  });
});
