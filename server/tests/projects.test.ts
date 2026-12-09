import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { request as httpRequest } from 'node:http';
import { DATASET_UPLOADS_PER_MINUTE, INVITES_PER_HOUR } from '../src/routes/projects.ts';
import { agent, ORIGIN, signedUp, startEnv, type Agent, type TestEnv } from './helpers.ts';

let env: TestEnv;
let owner: Agent, editor: Agent, viewer: Agent, stranger: Agent;
let projectId: string;
const userId = async (email: string) =>
  (await env.db.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id as string;

/**
 * Start a dataset upload that declares `bytes` but sends no body, and resolve with the status
 * of the answer: one that comes without the body proves the server never waited to read it.
 */
async function declaredUpload(a: Agent, project: string, bytes: number): Promise<number> {
  const csrf = (await a.get('/api/auth/session')).body.csrfToken as string;
  const cookie = a
    .cookie()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1',
      port: env.port,
      method: 'PUT',
      path: `/api/projects/${project}/dataset`,
      headers: {
        cookie,
        origin: ORIGIN,
        'x-csrf-token': csrf,
        'content-type': 'application/json',
        'content-length': String(bytes),
      },
    });
    req.on('response', (res) => {
      resolve(res.statusCode ?? 0);
      res.resume();
      req.destroy();
    });
    req.on('error', (err) => reject(err));
    req.flushHeaders();
  });
}

/** Invite by email and accept with the matching account; returns the token. */
async function invite(by: Agent, who: Agent, email: string, role: 'editor' | 'viewer') {
  const r = await by.post(`/api/projects/${projectId}/invitations`, { email, role });
  expect(r.status).toBe(201);
  const mail = env.deps.mailer.outbox.at(-1)!;
  const token = decodeURIComponent(/invite=([^\s]+)/.exec(mail.text)![1]);
  expect((await who.post(`/api/auth/invitations/${token}/accept`)).status).toBe(200);
  return token;
}

beforeAll(async () => {
  env = await startEnv();
  owner = await signedUp(env, 'owner@example.org', 'Olivia Owner');
  editor = await signedUp(env, 'editor@example.org');
  viewer = await signedUp(env, 'viewer@example.org');
  stranger = await signedUp(env, 'stranger@example.org');
  projectId = (await owner.post('/api/projects', { name: 'Shared model' })).body.id;
  await invite(owner, editor, 'editor@example.org', 'editor');
  await invite(owner, viewer, 'viewer@example.org', 'viewer');
});
afterAll(async () => {
  await env.close();
});

describe('projects and roles', () => {
  it('lists projects with roles for each member', async () => {
    const list = (await editor.get('/api/projects')).body.projects;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      name: 'Shared model',
      role: 'editor',
      owner_name: 'Olivia Owner',
      members: 3,
    });
    expect((await stranger.get('/api/projects')).body.projects).toEqual([]);
  });

  it('hides projects from non-members (404, no existence leak) and rejects bad ids', async () => {
    for (const url of ['', '/members', '/dataset'])
      expect((await stranger.get(`/api/projects/${projectId}${url}`)).status).toBe(404);
    expect((await stranger.patch(`/api/projects/${projectId}`, { name: 'x' })).status).toBe(404);
    expect((await owner.get('/api/projects/not-a-uuid')).status).toBe(404);
  });

  it('enforces the role matrix', async () => {
    // Viewer: read only.
    expect((await viewer.get(`/api/projects/${projectId}/members`)).status).toBe(200);
    expect((await viewer.patch(`/api/projects/${projectId}`, { name: 'Renamed' })).status).toBe(
      403,
    );
    expect(
      (await viewer.put(`/api/projects/${projectId}/dataset`, JSON.stringify({ names: [] })))
        .status,
    ).toBe(403);
    // Editor: content, but not membership.
    expect((await editor.patch(`/api/projects/${projectId}`, { name: 'Renamed' })).status).toBe(
      200,
    );
    expect(
      (
        await editor.post(`/api/projects/${projectId}/invitations`, {
          email: 'x@example.org',
          role: 'viewer',
        })
      ).status,
    ).toBe(403);
    expect((await editor.get(`/api/projects/${projectId}/invitations`)).status).toBe(403);
    expect((await editor.del(`/api/projects/${projectId}`)).status).toBe(403);
    const viewerId = await userId('viewer@example.org');
    expect(
      (await editor.patch(`/api/projects/${projectId}/members/${viewerId}`, { role: 'editor' }))
        .status,
    ).toBe(403);
    // Owner: everything.
    expect(
      (await owner.patch(`/api/projects/${projectId}/members/${viewerId}`, { role: 'editor' }))
        .status,
    ).toBe(200);
    expect(
      (await owner.patch(`/api/projects/${projectId}/members/${viewerId}`, { role: 'viewer' }))
        .status,
    ).toBe(200);
  });

  it('writes an audit trail', async () => {
    const actions = (
      await env.db.query('SELECT action FROM audit_log WHERE project_id = $1 ORDER BY id', [
        projectId,
      ])
    ).rows.map((r) => r.action);
    expect(actions).toEqual(
      expect.arrayContaining(['project.create', 'invite.create', 'invite.accept', 'member.role']),
    );
  });

  it('creates an empty project, ignoring a document state sent with it', async () => {
    // (unchecked, a malformed state made the project impossible to open: every load threw)
    const r = await owner.post('/api/projects', {
      name: 'Seeded',
      yjsState: Buffer.from('not a Y.js update').toString('base64'),
    });
    expect(r.status).toBe(201);
    const row = (await env.db.query('SELECT yjs_state FROM projects WHERE id = $1', [r.body.id]))
      .rows[0];
    expect(row.yjs_state).toBeNull();
  });
});

describe('invitations', () => {
  it('sends a plain-text email with a link, never storing the token', async () => {
    await owner.post(`/api/projects/${projectId}/invitations`, {
      email: 'new@example.org',
      role: 'viewer',
    });
    const mail = env.deps.mailer.outbox.at(-1)!;
    expect(mail.to).toBe('new@example.org');
    expect(mail.subject).toContain('Olivia Owner invited you');
    const token = decodeURIComponent(/invite=([^\s]+)/.exec(mail.text)![1]);
    const stored = (
      await env.db.query('SELECT token_hash FROM invitations WHERE email = $1', ['new@example.org'])
    ).rows[0].token_hash as Buffer;
    expect(stored.toString('latin1')).not.toContain(token);
    const preview = await stranger.get(`/api/auth/invitations/${encodeURIComponent(token)}`);
    expect(preview.body).toMatchObject({
      projectName: 'Renamed',
      inviterName: 'Olivia Owner',
      role: 'viewer',
      email: 'new@example.org',
    });
  });

  it('gives the owner the link and says whether it was emailed', async () => {
    const r = await owner.post(`/api/projects/${projectId}/invitations`, {
      email: 'erin@example.org',
      role: 'viewer',
    });
    expect(r.status).toBe(201);
    expect(r.body.emailed).toBe(false); // no SMTP_URL in tests: mail only goes to the log
    expect(r.body.link).toBe(/(\S*invite=\S+)/.exec(env.deps.mailer.outbox.at(-1)!.text)![1]);
    // the link is no shortcut: a different account still cannot accept it
    // (the token is in the fragment, which browsers never send to the server)
    const token = new URLSearchParams(new URL(r.body.link).hash.slice(1)).get('invite')!;
    expect(
      (await stranger.post(`/api/auth/invitations/${encodeURIComponent(token)}/accept`)).status,
    ).toBe(403);
  });

  it('still creates the invitation when sending the email fails', async () => {
    const mailer = env.deps.mailer;
    const { send, configured } = mailer;
    mailer.configured = true;
    mailer.send = async () => {
      throw new Error('SMTP down');
    };
    try {
      const r = await owner.post(`/api/projects/${projectId}/invitations`, {
        email: 'frank@example.org',
        role: 'editor',
      });
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ emailed: false, link: expect.stringContaining('invite=') });
    } finally {
      mailer.send = send;
      mailer.configured = configured;
    }
  });

  it('only the invited address can accept, and only once', async () => {
    await owner.post(`/api/projects/${projectId}/invitations`, {
      email: 'carol@example.org',
      role: 'editor',
    });
    const token = decodeURIComponent(
      /invite=([^\s]+)/.exec(env.deps.mailer.outbox.at(-1)!.text)![1],
    );
    expect((await stranger.post(`/api/auth/invitations/${token}/accept`)).status).toBe(403);
    const carol = await signedUp(env, 'carol@example.org');
    expect((await carol.post(`/api/auth/invitations/${token}/accept`)).status).toBe(200);
    expect((await carol.post(`/api/auth/invitations/${token}/accept`)).status).toBe(410);
  });

  it('refuses revoked and expired invitations, and members cannot be re-invited', async () => {
    const r = await owner.post(`/api/projects/${projectId}/invitations`, {
      email: 'dave@example.org',
      role: 'viewer',
    });
    const token = decodeURIComponent(
      /invite=([^\s]+)/.exec(env.deps.mailer.outbox.at(-1)!.text)![1],
    );
    expect((await owner.del(`/api/projects/${projectId}/invitations/${r.body.id}`)).status).toBe(
      200,
    );
    const dave = await signedUp(env, 'dave@example.org');
    expect((await dave.post(`/api/auth/invitations/${token}/accept`)).status).toBe(410);

    await owner.post(`/api/projects/${projectId}/invitations`, {
      email: 'dave@example.org',
      role: 'viewer',
    });
    const t2 = decodeURIComponent(/invite=([^\s]+)/.exec(env.deps.mailer.outbox.at(-1)!.text)![1]);
    await env.db.query(
      "UPDATE invitations SET expires_at = now() - interval '1 minute' WHERE email = 'dave@example.org' AND revoked_at IS NULL",
    );
    expect((await dave.post(`/api/auth/invitations/${t2}/accept`)).status).toBe(410);

    expect(
      (
        await owner.post(`/api/projects/${projectId}/invitations`, {
          email: 'editor@example.org',
          role: 'viewer',
        })
      ).status,
    ).toBe(409);
  });

  it('handles leaving and removal', async () => {
    const carolId = await userId('carol@example.org');
    expect((await editor.del(`/api/projects/${projectId}/members/${carolId}`)).status).toBe(403);
    expect((await owner.del(`/api/projects/${projectId}/members/${carolId}`)).status).toBe(200);
    const ownerId = await userId('owner@example.org');
    expect((await owner.del(`/api/projects/${projectId}/members/${ownerId}`)).status).toBe(400);
    const v = await signedUp(env, 'leaver@example.org');
    await invite(owner, v, 'leaver@example.org', 'viewer');
    expect(
      (await v.del(`/api/projects/${projectId}/members/${await userId('leaver@example.org')}`))
        .status,
    ).toBe(200);
    expect((await v.get(`/api/projects/${projectId}`)).status).toBe(404);
  });
});

describe('datasets are encrypted at rest', () => {
  const dataset = JSON.stringify({
    names: ['SECRET_ITEM_1', 'q2'],
    columns: [
      [1, 2, 3],
      [4, 5, 6],
    ],
  });

  it('round-trips for members and bumps the data revision', async () => {
    const put = await editor.put(`/api/projects/${projectId}/dataset`, dataset);
    expect(put.status).toBe(200);
    expect(put.body.revision).toBeGreaterThan(0);
    const got = await viewer.get(`/api/projects/${projectId}/dataset`);
    expect(got.status).toBe(200);
    expect(got.headers['cache-control']).toBe('no-store');
    expect(JSON.parse(got.text)).toEqual(JSON.parse(dataset));
  });

  it('stores no plaintext and binds ciphertexts to their project', async () => {
    const row = (
      await env.db.query('SELECT ciphertext, wrapped_key FROM datasets WHERE project_id = $1', [
        projectId,
      ])
    ).rows[0];
    expect(row.ciphertext.toString('latin1')).not.toContain('SECRET_ITEM_1');
    // Replaying the ciphertext into another project fails authentication.
    const other = (await owner.post('/api/projects', { name: 'Other' })).body.id;
    await env.db.query(
      'INSERT INTO datasets (project_id, ciphertext, wrapped_key, byte_size) VALUES ($1, $2, $3, 1)',
      [other, row.ciphertext, row.wrapped_key],
    );
    expect((await owner.get(`/api/projects/${other}/dataset`)).status).toBe(500);
    // Tampering is detected too.
    const tampered = Buffer.from(row.ciphertext);
    tampered[tampered.length - 1] ^= 1;
    await env.db.query('UPDATE datasets SET ciphertext = $2 WHERE project_id = $1', [
      other,
      tampered,
    ]);
    expect((await owner.get(`/api/projects/${other}/dataset`)).status).toBe(500);
  });

  it('deletes the dataset for editors only, bumping the data revision', async () => {
    const revision = async () =>
      (await env.db.query('SELECT data_revision FROM projects WHERE id = $1', [projectId])).rows[0]
        .data_revision as number;
    const rows = async () =>
      (
        await env.db.query('SELECT count(*)::int AS n FROM datasets WHERE project_id = $1', [
          projectId,
        ])
      ).rows[0].n as number;
    expect((await editor.put(`/api/projects/${projectId}/dataset`, dataset)).status).toBe(200);
    const before = await revision();
    // A viewer, and anyone who is not a member, may not remove it.
    expect((await viewer.del(`/api/projects/${projectId}/dataset`)).status).toBe(403);
    expect((await stranger.del(`/api/projects/${projectId}/dataset`)).status).toBe(404);
    expect(await rows()).toBe(1);
    expect(await revision()).toBe(before);
    // An editor may: the data are gone, the revision moves, and the deletion is audited.
    const del = await editor.del(`/api/projects/${projectId}/dataset`);
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ ok: true });
    expect(await rows()).toBe(0);
    expect(await revision()).toBe(before + 1);
    expect((await viewer.get(`/api/projects/${projectId}/dataset`)).status).toBe(404);
    const audited = await env.db.query(
      "SELECT count(*)::int AS n FROM audit_log WHERE project_id = $1 AND action = 'dataset.delete'",
      [projectId],
    );
    expect(audited.rows[0].n).toBe(1);
    // (put back for the tests that follow)
    expect((await editor.put(`/api/projects/${projectId}/dataset`, dataset)).status).toBe(200);
  });

  it('answers non-editors from the headers, before reading a dataset upload', async () => {
    // The body is declared (past the limit, even) but never sent: these answers come without
    // it. (An editor's upload goes on to the body parser, which reads, or for a 413 drains,
    // the whole body before it answers.)
    const tooBig = env.deps.config.MAX_DATASET_BYTES + 1;
    const anonymous = await agent(env);
    expect(await declaredUpload(anonymous, projectId, tooBig)).toBe(401);
    expect(await declaredUpload(stranger, projectId, tooBig)).toBe(404);
    expect(await declaredUpload(viewer, projectId, tooBig)).toBe(403);
  });

  it('limits dataset uploads per user and minute', async () => {
    const someone = await signedUp(env, 'uploads@example.org');
    const url = `/api/projects/${projectId}/dataset`;
    for (let i = 0; i < DATASET_UPLOADS_PER_MINUTE; i++) {
      expect((await someone.put(url, '{"names":[]}')).status).toBe(404);
    }
    expect((await someone.put(url, '{"names":[]}')).status).toBe(429);
    // (per user: the editor's own uploads are unaffected)
    expect((await editor.put(url, 'not json')).status).toBe(400);
  });

  it('validates uploads', async () => {
    expect((await editor.put(`/api/projects/${projectId}/dataset`, 'not json')).status).toBe(400);
    expect(
      (await editor.put(`/api/projects/${projectId}/dataset`, JSON.stringify({ no: 'names' })))
        .status,
    ).toBe(400);
  });

  it('stores an upload with If-Match only when it was made from the current revision', async () => {
    const url = `/api/projects/${projectId}/dataset`;
    const base = (await viewer.get(`/api/projects/${projectId}`)).body.data_revision as number;
    const mine = await editor.put(url, dataset).set('If-Match', `"${base}"`);
    expect(mine.status).toBe(200);
    expect(mine.body.revision).toBe(base + 1);
    // A collaborator's upload from the old revision is refused, and nothing changes.
    const stale = await owner
      .put(url, JSON.stringify({ names: ['other'] }))
      .set('If-Match', `"${base}"`);
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('dataset-changed');
    expect((await viewer.get(`/api/projects/${projectId}`)).body.data_revision).toBe(base + 1);
    expect(JSON.parse((await viewer.get(url)).text)).toEqual(JSON.parse(dataset));
    expect((await editor.put(url, dataset).set('If-Match', 'W/"x"')).status).toBe(400);
    // Without If-Match an upload is unconditional, as before.
    expect((await editor.put(url, dataset)).status).toBe(200);
  });

  it('lets only the owner delete the project, removing its data', async () => {
    expect((await viewer.del(`/api/projects/${projectId}`)).status).toBe(403);
    expect((await owner.del(`/api/projects/${projectId}`)).status).toBe(200);
    expect(
      (
        await env.db.query('SELECT count(*)::int AS n FROM datasets WHERE project_id = $1', [
          projectId,
        ])
      ).rows[0].n,
    ).toBe(0);
  });
});

describe('invitation rate limit', () => {
  it(`caps invitation emails at ${INVITES_PER_HOUR} per user and hour`, async () => {
    const sender = await signedUp(env, 'sender@example.org');
    const pid = (await sender.post('/api/projects', { name: 'Mailer' })).body.id;
    const before = env.deps.mailer.outbox.length;
    const statuses: number[] = [];
    for (let i = 0; i <= INVITES_PER_HOUR; i++)
      statuses.push(
        (
          await sender.post(`/api/projects/${pid}/invitations`, {
            email: `x${i}@example.org`,
            role: 'viewer',
          })
        ).status,
      );
    expect(statuses.slice(0, INVITES_PER_HOUR).every((s) => s === 201)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    expect(env.deps.mailer.outbox.length - before).toBe(INVITES_PER_HOUR);
    // Other users are not affected.
    const other = await signedUp(env, 'other-sender@example.org');
    const pid2 = (await other.post('/api/projects', { name: 'Other' })).body.id;
    expect(
      (
        await other.post(`/api/projects/${pid2}/invitations`, {
          email: 'y@example.org',
          role: 'viewer',
        })
      ).status,
    ).toBe(201);
  });
});
