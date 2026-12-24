// The example-data pass-through (routes/exampleData.ts): only the Mplus User's Guide's example files, from
// statmodel.com only, never following a redirect, capped in size and time, rate limited, not stored or cached.
// statmodel.com is replaced by a fake fetch that records what the server asks for.

import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OSF_FILES, osfUrlAllowed, PINNED_FILES, statmodelUrl } from '../src/routes/exampleData.ts';
import { startEnv, type TestEnv } from './helpers.ts';

type Reply =
  | {
      status?: number;
      body?: string | ReadableStream<Uint8Array> | null;
      headers?: Record<string, string>;
    }
  | 'hang'
  | 'fail';
let calls: { url: string; init: RequestInit }[] = [];
let reply: Reply = {};
/** Redirects by URL, answered before `reply` (status, Location). */
let redirects: Record<string, [number, string | null]> = {};
const fakeFetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
  calls.push({ url: String(input), init });
  const hop = redirects[String(input)];
  if (hop)
    return new Response(null, {
      status: hop[0],
      headers: hop[1] === null ? {} : { location: hop[1] },
    });
  if (reply === 'fail') throw new TypeError('fetch failed');
  if (reply === 'hang') {
    return new Promise<Response>((_, reject) =>
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason)),
    );
  }
  return new Response(reply.body === null ? null : (reply.body ?? 'y1 y2\n1 2\n'), {
    status: reply.status ?? 200,
    headers: reply.headers,
  });
}) as typeof fetch;

const OSF_BODY = 'the pinned bytes';
let env: TestEnv;
beforeAll(async () => {
  env = await startEnv(undefined, {
    exampleData: {
      fetch: fakeFetch,
      maxBytes: 1000,
      timeoutMs: 200,
      perMinute: 1000,
      maxConcurrent: 2,
      osfFiles: {
        pinned: {
          url: 'https://osf.io/download/abcde/?version=1',
          bytes: OSF_BODY.length,
          sha256: createHash('sha256').update(OSF_BODY).digest('hex'),
        },
      },
      pinnedFiles: {
        tables: {
          url: 'https://data.example.org/~x/tables.zip',
          bytes: OSF_BODY.length,
          sha256: createHash('sha256').update(OSF_BODY).digest('hex'),
        },
      },
    },
  });
});
afterAll(async () => {
  await env.close();
});
beforeEach(() => {
  calls = [];
  reply = {};
  redirects = {};
});

const get = (path: string) => request(env.app).get(`/api/example-data/statmodel/${path}`);

describe('example data from statmodel.com', () => {
  it('passes a guide example file through as plain text, uncached, without a session', async () => {
    reply = { body: '  0.5  1.25\n*  2\n', headers: { 'content-type': 'chemical/x-gamess-input' } };
    const res = await get('chap6/ex6.23.dat');
    expect(res.status).toBe(200);
    expect(res.text).toBe('  0.5  1.25\n*  2\n');
    expect(res.headers['content-type']).toBe('text/plain; charset=iso-8859-1');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://www.statmodel.com/usersguide/chap6/ex6.23.dat');
    expect(calls[0].init.redirect).toBe('manual');
    for (const p of ['chap3/ex3.8part1.inp', 'chap12/ex12.7real.dat', 'chap5/ex5.27b.inp'])
      expect((await get(p)).status, p).toBe(200);
  });

  it('asks for nothing but the guide’s example files (no other path, host, chapter, query or encoding trick)', async () => {
    for (const p of [
      'chap6/ex6.23.html',
      'chap6/ex6.23.DAT',
      'chap6/ex6.23.dat.html',
      'chap6/ex6.23',
      'chap7/ex6.23.dat',
      'chap6/ex6.23.dat%00',
      'chap6/..%2F..%2Fetc%2Fpasswd',
      'chap6/%2e%2e%2fex6.1.dat',
      'chap6%2Fex6.23.dat',
      'chap6/ex6.23.dat%3Fx=1',
      'chap6/ex6.23.dat%23x',
      'chap6/x%40evil.example%2Fex6.1.dat',
      'chap6/ex6.1.dat/extra',
      'chap6/ex6.1-2.dat',
      'chap123/ex123.1.dat',
      'ex6.1.dat',
      'chap6/ex6.1.dat%0d%0aHost:%20evil',
      '..%2F..%2Fchap6/ex6.1.dat',
    ]) {
      const res = await get(p);
      expect([400, 404], p).toContain(res.status);
    }
    expect(calls).toEqual([]);
    expect(statmodelUrl('chap6', 'ex6.1.dat')?.href).toBe(
      'https://www.statmodel.com/usersguide/chap6/ex6.1.dat',
    );
    expect(statmodelUrl('chap6/../chap6', 'ex6.1.dat')).toBeNull();
  });

  it('does not pass the query string or the caller’s headers on', async () => {
    const res = await get('chap6/ex6.1.dat?url=https://evil.example/&x=1')
      .set('Cookie', 'pls.sid=secret')
      .set('Authorization', 'Bearer t');
    expect(res.status).toBe(200);
    expect(calls[0].url).toBe('https://www.statmodel.com/usersguide/chap6/ex6.1.dat');
    const sent = new Headers(calls[0].init.headers);
    expect(sent.get('cookie')).toBeNull();
    expect(sent.get('authorization')).toBeNull();
  });

  it('does not follow redirects, and reports a missing file as 404 (statmodel.com answers 300, or 301 to a similar name)', async () => {
    reply = {
      status: 302,
      headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      body: 'secret',
    };
    const redirected = await get('chap6/ex6.1.dat');
    expect(redirected.status).toBe(404);
    expect(redirected.text).not.toContain('secret');
    expect(redirected.headers.location).toBeUndefined();
    expect(calls).toHaveLength(1);
    reply = { status: 300, body: '<html>Multiple Choices</html>' };
    const missing = await get('chap6/ex6.99.dat');
    expect(missing.status).toBe(404);
    expect(missing.text).not.toContain('Multiple Choices');
    reply = { status: 500, body: 'secret upstream error page' };
    const err = await get('chap6/ex6.1.dat');
    expect(err.status).toBe(502);
    expect(err.text).not.toContain('secret');
  });

  it('caps the size, whether declared or streamed', async () => {
    reply = { body: 'x'.repeat(1001) };
    expect((await get('chap6/ex6.1.dat')).status).toBe(502);
    reply = { body: 'x', headers: { 'content-length': '5000000' } };
    expect((await get('chap6/ex6.1.dat')).status).toBe(502);
    const chunk = new TextEncoder().encode('0123456789'.repeat(40));
    reply = {
      body: new ReadableStream({
        start(c) {
          for (let i = 0; i < 5; i++) c.enqueue(chunk);
          c.close();
        },
      }),
    };
    expect((await get('chap6/ex6.1.dat')).status).toBe(502);
    reply = { body: 'x'.repeat(1000) };
    expect((await get('chap6/ex6.1.dat')).status).toBe(200);
  });

  it('gives up after its timeout, and says so when statmodel.com cannot be reached', async () => {
    reply = 'hang';
    expect((await get('chap6/ex6.1.dat')).status).toBe(504);
    reply = 'fail';
    expect((await get('chap6/ex6.1.dat')).status).toBe(502);
  });

  it('caps the downloads in progress', async () => {
    reply = 'hang';
    const [a, b, c] = await Promise.all([
      get('chap6/ex6.1.dat'),
      get('chap6/ex6.2.dat'),
      new Promise((r) => setTimeout(r, 50)).then(() => get('chap6/ex6.3.dat')),
    ]);
    expect([a.status, b.status]).toEqual([504, 504]);
    expect(c.status).toBe(503);
  });
});

describe('rate limit', () => {
  it('answers 429 past the per-minute limit', async () => {
    const limited = await startEnv(undefined, { exampleData: { fetch: fakeFetch, perMinute: 3 } });
    try {
      const statuses = [];
      for (let i = 0; i < 4; i++)
        statuses.push(
          (await request(limited.app).get('/api/example-data/statmodel/chap6/ex6.1.dat')).status,
        );
      expect(statuses).toEqual([200, 200, 200, 429]);
    } finally {
      await limited.close();
    }
  });
});

describe('example data from OSF', () => {
  const osf = (key: string) => request(env.app).get(`/api/example-data/osf/${key}`);

  it('passes the pinned file through when its size and SHA-256 are the pinned ones, following OSF’s redirects', async () => {
    reply = { body: OSF_BODY, headers: { 'content-type': 'text/html' } };
    const res = await osf('pinned').buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/octet-stream');
    expect(res.headers['content-disposition']).toBe('attachment');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(res.body).toString()).toBe(OSF_BODY);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://osf.io/download/abcde/?version=1');
    expect(calls[0].init.redirect).toBe('manual');
    expect(calls[0].init.credentials).toBeUndefined();

    // OSF's redirect to its storage, followed by hand (a relative Location too)
    calls = [];
    redirects = {
      'https://osf.io/download/abcde/?version=1': [
        302,
        'https://files.osf.io/v1/resources/x?version=1',
      ],
      'https://files.osf.io/v1/resources/x?version=1': [307, '/v1/resources/y?version=1'],
    };
    const followed = await osf('pinned').buffer(true);
    expect(followed.status).toBe(200);
    expect(Buffer.from(followed.body).toString()).toBe(OSF_BODY);
    expect(calls.map((c) => c.url)).toEqual([
      'https://osf.io/download/abcde/?version=1',
      'https://files.osf.io/v1/resources/x?version=1',
      'https://files.osf.io/v1/resources/y?version=1',
    ]);
    expect(calls.every((c) => c.init.redirect === 'manual')).toBe(true);
  });

  it('never requests anything outside OSF: a redirect elsewhere, to http, a port or credentials is refused before it is followed', async () => {
    reply = { body: OSF_BODY };
    for (const target of [
      'http://files.osf.io/v1/x',
      'https://169.254.169.254/latest/meta-data/',
      'https://localhost/x',
      'https://osf.io.evil.example/x',
      'https://files.osf.io:8443/x',
      'https://user:pw@files.osf.io/x',
      'file:///etc/passwd',
    ]) {
      calls = [];
      redirects = { 'https://osf.io/download/abcde/?version=1': [302, target] };
      const res = await osf('pinned');
      expect(res.status, target).toBe(502);
      expect(res.body.error, target).toMatch(/outside OSF/);
      expect(calls.map((c) => c.url)).toEqual(['https://osf.io/download/abcde/?version=1']);
    }
  });

  it('gives up on a redirect loop, and on a redirect without a Location', async () => {
    reply = { body: OSF_BODY };
    redirects = {
      'https://osf.io/download/abcde/?version=1': [302, 'https://files.osf.io/a'],
      'https://files.osf.io/a': [302, 'https://osf.io/download/abcde/?version=1'],
    };
    const loop = await osf('pinned');
    expect(loop.status).toBe(502);
    expect(loop.body.error).toMatch(/without a usable redirect/);
    // (the first request and five redirects, no more)
    expect(calls).toHaveLength(6);
    calls = [];
    redirects = { 'https://osf.io/download/abcde/?version=1': [302, null] };
    const empty = await osf('pinned');
    expect(empty.status).toBe(502);
    expect(calls).toHaveLength(1);
  });

  it('names the request (User-Agent), and says why it refuses or gives up', async () => {
    reply = { body: OSF_BODY };
    await osf('pinned');
    expect(new Headers(calls[0].init.headers).get('user-agent')).toBe(
      'PLS Studio example data (no storage)',
    );
    expect((await osf('nothing')).body.error).toBe('Not one of the example files on OSF.');
    // (a 4xx is an answer, not a redirect)
    reply = { status: 400, body: OSF_BODY };
    expect((await osf('pinned')).body.error).toBe('osf.io answered 400.');
    // (300 is a redirect, 299 an answer)
    redirects = { 'https://osf.io/download/abcde/?version=1': [300, null] };
    expect((await osf('pinned')).body.error).toBe('osf.io answered 300 without a usable redirect.');
    redirects = {};
    reply = { status: 299, body: OSF_BODY };
    expect((await osf('pinned')).body.error).toBe('osf.io answered 299.');
    // (no body at all: an error answer, or an empty file, which is not the pinned one)
    reply = { status: 404, body: null };
    expect((await osf('pinned')).body.error).toBe('osf.io answered 404.');
    reply = { body: null };
    expect((await osf('pinned')).body.error).toMatch(/not the pinned one/);
    reply = 'hang';
    expect((await osf('pinned')).body.error).toBe('osf.io did not answer in time.');
  });

  it('stops reading a file larger than the pinned one at once, without waiting for the rest', async () => {
    // (more bytes than pinned, then a stream that never ends: only the early stop answers before the timeout)
    reply = {
      body: new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(new TextEncoder().encode(OSF_BODY + 'x'));
        },
      }),
    };
    const res = await osf('pinned');
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/not the pinned one/);
  });

  it('caps the downloads in progress, shared with statmodel.com, and frees a slot when one ends', async () => {
    reply = 'hang';
    const [a, b, c] = await Promise.all([
      osf('pinned'),
      osf('pinned'),
      new Promise((r) => setTimeout(r, 50)).then(() => osf('pinned')),
    ]);
    expect([a.status, b.status]).toEqual([504, 504]);
    expect(c.status).toBe(503);
    expect(c.headers['retry-after']).toBe('5');
    expect(c.body.error).toMatch(/Busy/);
    reply = { body: OSF_BODY };
    expect((await osf('pinned')).status).toBe(200);
    expect((await osf('pinned')).status).toBe(200);
  });

  it('pins the Burgoyne et al. file: OSF’s download URL, its size and SHA-256', () => {
    const f = OSF_FILES.burgoyne2019;
    expect(f.url).toBe('https://osf.io/download/65gw9/?version=1');
    expect(osfUrlAllowed(new URL(f.url))).toBe(true);
    expect(f.bytes).toBe(39296);
    expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.keys(OSF_FILES)).toEqual(['burgoyne2019', 'evans2024-maihda']);
  });

  it('pins the Evans et al. MAIHDA tutorial file: OSF’s download URL, its size and SHA-256', () => {
    const f = OSF_FILES['evans2024-maihda'];
    expect(f.url).toBe('https://osf.io/download/rc7yu/?version=1');
    expect(osfUrlAllowed(new URL(f.url))).toBe(true);
    expect(f.bytes).toBe(336645);
    expect(f.sha256).toBe('6f91597fed946f36e9ccfe732e30d5040110b1d8f7aa02830b068612e47378b8');
  });

  it('allows https URLs on OSF’s hosts only', () => {
    expect(osfUrlAllowed(new URL('https://user@files.osf.io/x'))).toBe(false);
    expect(osfUrlAllowed(new URL('https://:pw@files.osf.io/x'))).toBe(false);
    expect(osfUrlAllowed(new URL('https://osf.io/download/65gw9/?version=1'))).toBe(true);
    expect(osfUrlAllowed(new URL('https://files.osf.io/v1/resources/ndquz'))).toBe(true);
    expect(osfUrlAllowed(new URL('https://files.osf.io:443/v1'))).toBe(true);
    expect(
      osfUrlAllowed(
        new URL(
          'https://idvyorynw6xy.compat.objectstorage.us-ashburn-1.oraclecloud.com/cos-prod/1bdc?X-Amz-Expires=60',
        ),
      ),
    ).toBe(true);
    expect(
      osfUrlAllowed(
        new URL('https://evil.example/x.compat.objectstorage.us-ashburn-1.oraclecloud.com'),
      ),
    ).toBe(false);
    expect(
      osfUrlAllowed(
        new URL('https://a.compat.objectstorage.us-ashburn-1.oraclecloud.com.evil.example/'),
      ),
    ).toBe(false);
    expect(osfUrlAllowed(new URL('https://objectstorage.us-ashburn-1.oraclecloud.com/'))).toBe(
      false,
    );
    expect(osfUrlAllowed(new URL('https://api.osf.io/v2'))).toBe(false);
    expect(osfUrlAllowed(new URL('http://osf.io/x'))).toBe(false);
  });

  it('sends nothing but the pinned file: another file of the same or another size is refused', async () => {
    for (const body of ['the pinned byteZ', 'other', OSF_BODY + OSF_BODY]) {
      reply = { body };
      const res = await osf('pinned');
      expect(res.status, body).toBe(502);
      expect(res.body.error).toMatch(/not the pinned one/);
    }
  });

  it('only the pinned keys: anything else is 404 without a request upstream', async () => {
    for (const key of ['burgoyne2019x', '__proto__', 'constructor', 'pinned..', '..%2Fpinned']) {
      const res = await osf(key);
      expect(res.status, key).toBe(404);
    }
    expect(calls).toHaveLength(0);
  });

  it('an upstream error or timeout is an error, not a file', async () => {
    reply = { status: 404, body: OSF_BODY };
    expect((await osf('pinned')).status).toBe(502);
    reply = 'fail';
    expect((await osf('pinned')).body.error).toMatch(/Could not reach osf.io/);
    reply = 'hang';
    expect((await osf('pinned')).status).toBe(504);
  });
});

describe('pinned example files', () => {
  const pinned = (key: string) => request(env.app).get(`/api/example-data/pinned/${key}`);

  it('passes the pinned file through when its size and SHA-256 are the pinned ones, uncached, as an attachment', async () => {
    reply = { body: OSF_BODY, headers: { 'content-type': 'text/html' } };
    const res = await pinned('tables').buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/octet-stream');
    expect(res.headers['content-disposition']).toBe('attachment');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(res.body).toString()).toBe(OSF_BODY);
    expect(calls.map((c) => c.url)).toEqual(['https://data.example.org/~x/tables.zip']);
    expect(calls[0].init.redirect).toBe('manual');
    expect(calls[0].init.credentials).toBeUndefined();
    expect(new Headers(calls[0].init.headers).get('user-agent')).toBe(
      'PLS Studio example data (no storage)',
    );
  });

  it('requests nothing for a key that is not pinned, and follows no redirect', async () => {
    for (const key of ['nothing', '..%2Fx', 'constructor', '__proto__']) {
      calls = [];
      const res = await pinned(key);
      expect(res.status, key).toBe(404);
      expect(calls, key).toEqual([]);
    }
    redirects = { 'https://data.example.org/~x/tables.zip': [302, 'https://169.254.169.254/'] };
    const res = await pinned('tables');
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('data.example.org answered 302.');
    expect(calls).toHaveLength(1);
  });

  it('refuses a file that is not the pinned one, and says when the host fails', async () => {
    reply = { body: OSF_BODY.replace('p', 'q') };
    expect((await pinned('tables')).body.error).toMatch(/not the pinned one/);
    reply = { body: OSF_BODY + 'x' };
    expect((await pinned('tables')).body.error).toMatch(/not the pinned one/);
    reply = { status: 404, body: null };
    expect((await pinned('tables')).body.error).toBe('data.example.org answered 404.');
    reply = 'hang';
    expect((await pinned('tables')).status).toBe(504);
    reply = 'fail';
    expect((await pinned('tables')).body.error).toBe('Could not reach data.example.org.');
  });

  it('pins Snijders & Bosker’s religion data: the book site’s URL, its size and SHA-256', () => {
    const f = PINNED_FILES['snijders-religion'];
    expect(f.url).toBe('https://www.stats.ox.ac.uk/~snijders/rel_level12.zip');
    expect(f.bytes).toBe(718522);
    expect(f.sha256).toBe('27612fe55dae21849b3b4253b038098a0974d492eee2237a80811f095dab4051');
  });

  it('pins the book archives at their hosts: Byrne’s at Routledge, Tabachnick & Fidell’s at Dropbox’s content host, Keith’s at his site, web note 18 at statmodel.com', () => {
    expect(Object.keys(PINNED_FILES).sort()).toEqual([
      'byrne-mplus',
      'keith-appendices',
      'mplus-webnote18',
      'snijders-religion',
      'tabachnick-spss',
    ]);
    for (const f of Object.values(PINNED_FILES)) {
      const url = new URL(f.url);
      expect(url.protocol).toBe('https:');
      expect(url.username + url.password).toBe('');
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(new URL(PINNED_FILES['byrne-mplus'].url).host).toBe('asset.routledge.com');
    // (www.dropbox.com answers with a redirect, which the route does not follow: the content host answers 200)
    expect(new URL(PINNED_FILES['tabachnick-spss'].url).host).toBe('dl.dropboxusercontent.com');
    expect(PINNED_FILES['tabachnick-spss'].bytes).toBe(105681);
    // (the file itself: tzkeith.com's attachment pages redirect to it, the route asks for the file directly)
    expect(PINNED_FILES['keith-appendices'].url).toBe(
      'https://tzkeith.com/wp-content/uploads/2019/01/Data-for-appendices.zip',
    );
    // (Asparouhov & Muthén's web note 18 data: statmodel.com's examples folder, the file itself, no redirect)
    expect(PINNED_FILES['mplus-webnote18'].url).toBe(
      'https://www.statmodel.com/examples/webnote18data.zip',
    );
    expect(PINNED_FILES['mplus-webnote18'].bytes).toBe(243825);
  });
});
