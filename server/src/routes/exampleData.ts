// Example data passed through from their source, for the browser app: the Mplus User's Guide examples at
// statmodel.com, which sends no CORS header (so the browser cannot fetch them itself) and states no licence (so PLS
// Studio does not distribute them), and pinned files of OSF projects that state no licence (OSF's download redirects
// send no CORS header either). Each request downloads the one file it names; nothing is stored or logged.
//
// GET /api/example-data/statmodel/:chap/:file
// GET /api/example-data/osf/:key
// GET /api/example-data/pinned/:key
//
// OSF: the key must be one of OSF_FILES, whose download URL is a constant; OSF answers it with a redirect to its
// storage, which is followed by hand, each hop checked (https, an OSF host of OSF_HOSTS or its storage, the default port, no
// credentials; at most OSF_MAX_REDIRECTS), so the server never requests anything outside OSF; and the file is passed
// on only when its size and SHA-256 are the pinned ones, so nothing but that exact file is ever sent.
//
// Pinned: the key must be one of PINNED_FILES, whose URL is a constant (https, no redirect followed: a 3xx is an error);
// the file is passed on only when its size and SHA-256 are the pinned ones.
//
// Against server-side request forgery: the upstream origin is a constant; the path must be one of the guide's
// example files (chapN/exN.M….inp|.dat, the chapter its own, nothing else: no "..", no encoded slashes, no query);
// the request is built from the validated path alone (no query, headers or cookies of the caller are passed on);
// redirects are not followed (a 3xx answer is an error); the answer must be 200 and is capped in size and time;
// a limiter and a cap on concurrent downloads keep the server from being used to flood statmodel.com.

import { createHash } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { h } from '../app.ts';

export const STATMODEL_ORIGIN = 'https://www.statmodel.com';
/** The guide's example files, the only paths passed through (the same pattern as the client and the helper). */
export const STATMODEL_PATH = /^chap(\d{1,2})\/ex(\d{1,2})\.\d{1,2}[a-z0-9]*\.(dat|inp)$/;

/** The OSF files passed through: one version of one file each, pinned (the same as src/examples/remote/source.ts). */
export const OSF_FILES: Record<string, { url: string; bytes: number; sha256: string }> = {
  // Burgoyne, Hambrick & Altmann (2019), OSF project ndquz, version 1 of its one file
  burgoyne2019: {
    url: 'https://osf.io/download/65gw9/?version=1',
    bytes: 39296,
    sha256: '1bdc4caead73c5f13d854365aed17ecd41c1cbb9ae60677b889a83b7481bd541',
  },
  // Evans, Leckie, Subramanian, Bell & Merlo (2024), MAIHDA tutorial, OSF project dtvc3, version 1 of TutorialData.dta
  'evans2024-maihda': {
    url: 'https://osf.io/download/rc7yu/?version=1',
    bytes: 336645,
    sha256: '6f91597fed946f36e9ccfe732e30d5040110b1d8f7aa02830b068612e47378b8',
  },
};

/**
 * Other files passed through, each at a constant https URL whose host sends no CORS header: one file each, pinned
 * (the same as src/examples/remote/source.ts PINNED_SOURCES). No redirect is followed.
 */
export const PINNED_FILES: Record<string, { url: string; bytes: number; sha256: string }> = {
  // Snijders & Bosker (2012), Multilevel Analysis, the religious attendance data of Sections 17.2-3
  'snijders-religion': {
    url: 'https://www.stats.ox.ac.uk/~snijders/rel_level12.zip',
    bytes: 718522,
    sha256: '27612fe55dae21849b3b4253b038098a0974d492eee2237a80811f095dab4051',
  },
  // Byrne (2012), Structural Equation Modeling with Mplus: the publisher's companion archive of the book's data files
  'byrne-mplus': {
    url: 'https://asset.routledge.com/rt-media/pp/resources/mplus/9781848728394.zip',
    bytes: 203196,
    sha256: 'f3b994fcf1540f3fa4f3f8a382d7956829458ee2ce0cb96609b167105db4c176',
  },
  // Tabachnick & Fidell, Using Multivariate Statistics: the book's SPSS data sets (Dropbox's content host: no redirect)
  'tabachnick-spss': {
    url: 'https://dl.dropboxusercontent.com/scl/fi/z7uuls87uhowpa8uqzp7v/SPSS7.zip?rlkey=rbxuq7t2if4o7tct0krv0exj8&dl=1',
    bytes: 105681,
    sha256: '9d3c2904bcbfb8784ffb99a1d58eb1b17bbba7a41dd73982dbbd703b8fbd15e0',
  },
  // Asparouhov & Muthen (2014): the alignment data and Mplus files of web note 18 (26 ESS countries)
  'mplus-webnote18': {
    url: 'https://www.statmodel.com/examples/webnote18data.zip',
    bytes: 243825,
    sha256: 'bd1b0ffad320839110599560f067eb1d9f448b24e071ae28a1e8dcd3ab5b01a7',
  },
  // Keith, Multiple Regression and Beyond (3rd ed.): the author's archive of the data for the appendices
  'keith-appendices': {
    url: 'https://tzkeith.com/wp-content/uploads/2019/01/Data-for-appendices.zip',
    bytes: 1642544,
    sha256: 'e62fc93a7f98c5572f65c84370607909a449ca9bb6dbd55010926593223f760b',
  },
};

/** The hosts the OSF downloads and their redirects may lead to (osf.io redirects to files.osf.io). */
export const OSF_HOSTS: ReadonlySet<string> = new Set(['osf.io', 'files.osf.io']);
/**
 * OSF's file storage, where files.osf.io redirects with a signed URL: Oracle Cloud object storage (2026-11). Should OSF
 * move its storage, the route fails closed (502) until this is updated; the example can still be opened from the file
 * downloaded by hand.
 */
export const OSF_STORAGE_HOST = /^[a-z0-9-]+\.compat\.objectstorage\.[a-z0-9-]+\.oraclecloud\.com$/;
/** Redirects followed for an OSF download (OSF answers with one). */
export const OSF_MAX_REDIRECTS = 5;

/** Whether an OSF download (or a redirect of it) may be requested: https, an OSF or OSF storage host, the default port, no credentials. */
export function osfUrlAllowed(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    (OSF_HOSTS.has(url.hostname) || OSF_STORAGE_HOST.test(url.hostname)) &&
    url.port === '' &&
    url.username === '' &&
    url.password === ''
  );
}

export interface ExampleDataOptions {
  /** (tests) the fetch to use */
  fetch?: typeof fetch;
  /** Largest file passed through, bytes (the guide's largest is 2.6 MB). */
  maxBytes?: number;
  /** Time allowed for the whole download. */
  timeoutMs?: number;
  /** Requests per client IP per minute. */
  perMinute?: number;
  /** Downloads in progress at once, across clients. */
  maxConcurrent?: number;
  /** (tests) the pinned OSF files */
  osfFiles?: typeof OSF_FILES;
  /** (tests) the other pinned files */
  pinnedFiles?: typeof PINNED_FILES;
}

/** The upstream URL of a requested file, or null when the path is not one of the guide's example files. */
export function statmodelUrl(chap: string, file: string): URL | null {
  const path = `${chap}/${file}`;
  const m = STATMODEL_PATH.exec(path);
  if (!m || m[1] !== m[2]) return null;
  const url = new URL(`/usersguide/${path}`, STATMODEL_ORIGIN);
  // (the pattern leaves the URL parser nothing to reinterpret; checked anyway)
  if (
    url.origin !== STATMODEL_ORIGIN ||
    url.pathname !== `/usersguide/${path}` ||
    url.search ||
    url.hash
  )
    return null;
  return url;
}

class Upstream extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function exampleDataRoutes(opts: ExampleDataOptions = {}) {
  const doFetch = opts.fetch ?? fetch;
  const maxBytes = opts.maxBytes ?? 10 * 1024 * 1024;
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const maxConcurrent = opts.maxConcurrent ?? 8;
  const osfFiles = opts.osfFiles ?? OSF_FILES;
  const pinnedFiles = opts.pinnedFiles ?? PINNED_FILES;
  let inFlight = 0;
  const router = Router();
  // On top of the /api limiter: opening an example takes two files.
  router.use(
    rateLimit({
      windowMs: 60_000,
      limit: opts.perMinute ?? 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many example downloads; try again in a minute.' },
    }),
  );

  router.get(
    '/statmodel/:chap/:file',
    h(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const url = statmodelUrl(String(req.params.chap), String(req.params.file));
      if (!url)
        return res.status(404).json({ error: 'Not one of the Mplus User’s Guide example files.' });
      if (inFlight >= maxConcurrent)
        return res
          .status(503)
          .set('Retry-After', '5')
          .json({ error: 'Busy; try again in a few seconds.' });
      inFlight++;
      const signal = AbortSignal.timeout(timeoutMs);
      try {
        const up = await doFetch(url, {
          redirect: 'manual',
          signal,
          headers: {
            Accept: 'text/plain, */*',
            'User-Agent': 'PLS Studio example data (no storage)',
          },
        });
        if (up.status !== 200) {
          await up.body?.cancel().catch(() => {});
          // (statmodel.com answers a missing file with 300 Multiple Choices, or a 301 to a similarly named file: a
          // redirect is never followed, whatever its target, and means the file asked for is not there)
          throw up.status === 404 || up.status === 410 || (up.status >= 300 && up.status < 400)
            ? new Upstream(404, 'statmodel.com does not have this file.')
            : new Upstream(502, `statmodel.com answered ${up.status}.`);
        }
        const declared = Number(up.headers.get('content-length'));
        if (declared > maxBytes) {
          await up.body?.cancel().catch(() => {});
          throw new Upstream(502, 'The file is larger than allowed.');
        }
        const chunks: Buffer[] = [];
        let size = 0;
        if (up.body) {
          for await (const chunk of up.body as unknown as AsyncIterable<Uint8Array>) {
            size += chunk.byteLength;
            if (size > maxBytes) throw new Upstream(502, 'The file is larger than allowed.');
            chunks.push(Buffer.from(chunk));
          }
        }
        // The bytes as they are (the client decodes them as ISO-8859-1, as Mplus files are); never rendered as HTML.
        res
          .status(200)
          .set({
            'Content-Type': 'text/plain; charset=iso-8859-1',
            'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': 'inline',
          })
          .send(Buffer.concat(chunks, size));
      } catch (e) {
        if (e instanceof Upstream) return res.status(e.status).json({ error: e.message });
        if (signal.aborted)
          return res.status(504).json({ error: 'statmodel.com did not answer in time.' });
        return res.status(502).json({ error: 'Could not reach statmodel.com.' });
      } finally {
        inFlight--;
      }
    }),
  );
  router.get(
    '/osf/:key',
    h(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const key = String(req.params.key);
      const pinned = Object.hasOwn(osfFiles, key) ? osfFiles[key] : undefined;
      if (!pinned) return res.status(404).json({ error: 'Not one of the example files on OSF.' });
      if (inFlight >= maxConcurrent)
        return res
          .status(503)
          .set('Retry-After', '5')
          .json({ error: 'Busy; try again in a few seconds.' });
      inFlight++;
      const signal = AbortSignal.timeout(timeoutMs);
      try {
        // (the redirects followed by hand: every URL requested is checked first, so none leaves OSF)
        let url = new URL(pinned.url);
        let up: Response;
        for (let hop = 0; ; hop++) {
          if (!osfUrlAllowed(url)) throw new Upstream(502, 'osf.io redirected outside OSF.');
          up = await doFetch(url, {
            redirect: 'manual',
            signal,
            headers: { 'User-Agent': 'PLS Studio example data (no storage)' },
          });
          if (up.status < 300 || up.status >= 400) break;
          await up.body?.cancel().catch(() => {});
          const location = up.headers.get('location');
          if (!location || hop >= OSF_MAX_REDIRECTS)
            throw new Upstream(502, `osf.io answered ${up.status} without a usable redirect.`);
          url = new URL(location, url);
        }
        if (up.status !== 200) {
          await up.body?.cancel().catch(() => {});
          throw new Upstream(502, `osf.io answered ${up.status}.`);
        }
        const chunks: Buffer[] = [];
        let size = 0;
        if (up.body) {
          for await (const chunk of up.body as unknown as AsyncIterable<Uint8Array>) {
            size += chunk.byteLength;
            if (size > pinned.bytes) throw new Upstream(502, 'The file is not the pinned one.');
            chunks.push(Buffer.from(chunk));
          }
        }
        const body = Buffer.concat(chunks, size);
        if (
          size !== pinned.bytes ||
          createHash('sha256').update(body).digest('hex') !== pinned.sha256
        )
          throw new Upstream(502, 'The file is not the pinned one.');
        res
          .status(200)
          .set({
            'Content-Type': 'application/octet-stream',
            'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': 'attachment',
          })
          .send(body);
      } catch (e) {
        if (e instanceof Upstream) return res.status(e.status).json({ error: e.message });
        if (signal.aborted)
          return res.status(504).json({ error: 'osf.io did not answer in time.' });
        return res.status(502).json({ error: 'Could not reach osf.io.' });
      } finally {
        inFlight--;
      }
    }),
  );
  router.get(
    '/pinned/:key',
    h(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const key = String(req.params.key);
      const pinned = Object.hasOwn(pinnedFiles, key) ? pinnedFiles[key] : undefined;
      if (!pinned) return res.status(404).json({ error: 'Not one of the pinned example files.' });
      const url = new URL(pinned.url);
      const host = url.hostname;
      if (url.protocol !== 'https:' || url.username || url.password)
        return res.status(500).json({ error: 'The pinned URL is not allowed.' });
      if (inFlight >= maxConcurrent)
        return res
          .status(503)
          .set('Retry-After', '5')
          .json({ error: 'Busy; try again in a few seconds.' });
      inFlight++;
      const signal = AbortSignal.timeout(timeoutMs);
      try {
        const up = await doFetch(url, {
          redirect: 'manual',
          signal,
          headers: { 'User-Agent': 'PLS Studio example data (no storage)' },
        });
        if (up.status !== 200) {
          await up.body?.cancel().catch(() => {});
          throw new Upstream(502, `${host} answered ${up.status}.`);
        }
        const chunks: Buffer[] = [];
        let size = 0;
        if (up.body) {
          for await (const chunk of up.body as unknown as AsyncIterable<Uint8Array>) {
            size += chunk.byteLength;
            if (size > pinned.bytes) throw new Upstream(502, 'The file is not the pinned one.');
            chunks.push(Buffer.from(chunk));
          }
        }
        const body = Buffer.concat(chunks, size);
        if (
          size !== pinned.bytes ||
          createHash('sha256').update(body).digest('hex') !== pinned.sha256
        )
          throw new Upstream(502, 'The file is not the pinned one.');
        res
          .status(200)
          .set({
            'Content-Type': 'application/octet-stream',
            'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': 'attachment',
          })
          .send(body);
      } catch (e) {
        if (e instanceof Upstream) return res.status(e.status).json({ error: e.message });
        if (signal.aborted)
          return res.status(504).json({ error: `${host} did not answer in time.` });
        return res.status(502).json({ error: `Could not reach ${host}.` });
      } finally {
        inFlight--;
      }
    }),
  );
  return router;
}
