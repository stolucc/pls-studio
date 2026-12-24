// Opening an example whose data are downloaded (load.ts): the desktop helper first when it is connected, then the
// server's pass-through; the input read for the file name; a clear message with the source's page when neither
// answers. fetch and the helper are stand-ins.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadLinks, fetchOsf, importedDataset, remoteDataset, sha256Hex } from './load';
import { stackGroupsCsv } from './convert';
import { mergeTablesCsv } from './tables';
import {
  BURGOYNE_DATA,
  BYRNE_ASC7,
  BYRNE_ELEMM1,
  BYRNE_MBI_GROUPS,
  BYRNE_SOURCES,
  BYRNE_ZIP,
  TABACHNICK_SOURCES,
  KEITH_SOURCES,
  ALIGNMENT_ESS,
  KEITH_OPTIMISM,
  TABACHNICK_WISC,
  TABACHNICK_ZIP,
  EVANS_MAIHDA_DATA,
  OSF_SOURCES,
  osfFormat,
  PINNED_SOURCES,
  RELIGION_DATA,
  RICLPM_DATA,
  remoteCacheFile,
  remoteHost,
  type RemoteData,
} from './source';

const helper = vi.hoisted(() => ({
  connected: false,
  files: {} as Record<string, string>,
  asked: [] as string[],
}));
const bridge = vi.hoisted(() => ({
  calls: [] as { fn: string; req: Record<string, unknown>; label: string }[],
}));
vi.mock('../../rengine/bridge', () => ({
  rCall: async (fn: string, req: Record<string, unknown>, label: string) => {
    bridge.calls.push({ fn, req, label });
    return {
      names: ['a', 'b'],
      cols: [
        { kind: 'number', values: [1, 2], labels: null, missing: null },
        { kind: 'number', values: [3, null], labels: null, missing: null },
      ],
      n: 2,
      sheets: [],
      excluded: [],
    };
  },
}));
vi.mock('../../rengine/helper', () => ({
  helperConnected: () => helper.connected,
  helperExampleData: async (path: string) => {
    helper.asked.push(path);
    if (!(path in helper.files)) throw new Error('helper: 404');
    return new TextEncoder().encode(helper.files[path]);
  },
}));

const INP =
  'TITLE: survival\nDATA: FILE IS ex6.19.dat;\nVARIABLE: NAMES ARE u1-u2 x;\n MISSING = ALL (999);\n';
const DAT = '0 1 0.5\n1 999 -1.25\n';
let served: Record<string, Response | (() => Response)> = {};
let asked: string[] = [];
let inits: (RequestInit | undefined)[] = [];
beforeEach(() => {
  helper.connected = false;
  helper.files = {};
  helper.asked = [];
  served = {};
  asked = [];
  inits = [];
  bridge.calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      asked.push(url);
      inits.push(init);
      const r = served[url];
      if (!r) throw new TypeError('Failed to fetch');
      return typeof r === 'function' ? r() : r;
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const text =
  (body: string, status = 200, type = 'text/plain; charset=iso-8859-1') =>
  () =>
    new Response(body, { status, headers: { 'content-type': type } });
const api = (p: string) => `/api/example-data/statmodel/${p}`;

describe('downloaded example data', () => {
  it('reads the input, then the data file it names, through the server; converts and reshapes them', async () => {
    served = { [api('chap6/ex6.19.inp')]: text(INP), [api('chap6/ex6.19.dat')]: text(DAT) };
    const { data, fileName } = await remoteDataset({
      kind: 'mplus',
      example: '6.19',
      reshape: {
        kind: 'personPeriod',
        events: ['u1', 'u2'],
        id: 'id',
        period: 'period',
        event: 'u',
      },
    });
    expect(fileName).toBe('ex6.19.dat');
    expect(data.names).toEqual(['id', 'period', 'u', 'x']);
    expect(data.cols.map((c) => Array.from(c))).toEqual([
      [1, 1, 2],
      [1, 2, 1],
      [0, 1, 1],
      [0.5, 0.5, -1.25],
    ]);
    expect(asked).toEqual([api('chap6/ex6.19.inp'), api('chap6/ex6.19.dat')]);
  });

  it('asks the connected helper first, and the server for what the helper cannot give', async () => {
    helper.connected = true;
    helper.files = { 'chap6/ex6.19.inp': INP };
    served = { [api('chap6/ex6.19.dat')]: text(DAT) };
    const { data } = await remoteDataset({ kind: 'mplus', example: '6.19' });
    expect(data.cols[0].length).toBe(2);
    expect(helper.asked).toEqual(['chap6/ex6.19.inp', 'chap6/ex6.19.dat']);
    expect(asked).toEqual([api('chap6/ex6.19.dat')]);
  });

  it('says where to get the data when neither the server nor the helper answers (also a static host’s page)', async () => {
    await expect(remoteDataset({ kind: 'mplus', example: '6.19' })).rejects.toThrow(
      /downloaded from statmodel\.com.*neither could be reached.*https:\/\/www\.statmodel\.com\/usersguide\/chap6\/ex6\.19\.html/,
    );
    served = {
      [api('chap6/ex6.19.inp')]: text('<!doctype html><title>PLS Studio</title>', 200, 'text/html'),
    };
    await expect(remoteDataset({ kind: 'mplus', example: '6.19' })).rejects.toThrow(
      /neither could be reached/,
    );
    served = {
      [api('chap6/ex6.19.inp')]: text(
        JSON.stringify({ error: 'statmodel.com does not have this file.' }),
        404,
        'application/json',
      ),
    };
    await expect(remoteDataset({ kind: 'mplus', example: '6.19' })).rejects.toThrow(
      /does not have chap6\/ex6\.19\.inp/,
    );
  });

  it('refuses a data file that is not one of the guide’s', async () => {
    served = {
      [api('chap6/ex6.19.inp')]: text('DATA: FILE IS ../../etc/passwd;\nVARIABLE: NAMES = a;\n'),
    };
    await expect(remoteDataset({ kind: 'mplus', example: '6.19' })).rejects.toThrow(
      /not one of the guide’s data files/,
    );
    expect(asked).toEqual([api('chap6/ex6.19.inp')]);
  });

  it('reads a pinned URL directly (RI-CLPM), with the tutorial’s column names', async () => {
    served = {
      [RICLPM_DATA.kind === 'url' ? RICLPM_DATA.url : '']: text(
        '  0.1 0.2 0.3 0.4 0.5 -0.1 -0.2 -0.3 -0.4 -0.5\n'.repeat(3),
      ),
    };
    const { data, fileName } = await remoteDataset(RICLPM_DATA);
    expect(fileName).toBe('RICLPM.dat');
    expect(data.names).toEqual(['x1', 'x2', 'x3', 'x4', 'x5', 'y1', 'y2', 'y3', 'y4', 'y5']);
    expect(Array.from(data.cols[9])).toEqual([-0.5, -0.5, -0.5]);
    expect(asked[0]).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/JeroenDMulder\/RI-CLPM\/[0-9a-f]{40}\/data\/RICLPM\.dat$/,
    );
    served = {};
    await expect(remoteDataset(RICLPM_DATA)).rejects.toThrow(
      /raw\.githubusercontent\.com.*https:\/\/github\.com\/JeroenDMulder\/RI-CLPM/,
    );
  });

  it('reads an OSF file through the server, checks its SHA-256, and has R read it as an opened .sav is', async () => {
    const bytes = new TextEncoder().encode('a pinned file');
    const osf: RemoteData = { ...BURGOYNE_DATA, sha256: await sha256Hex(bytes) } as RemoteData;
    const url = '/api/example-data/osf/burgoyne2019';
    served = {
      [url]: () => new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    const { data, fileName } = await remoteDataset(osf);
    expect(fileName).toBe(BURGOYNE_DATA.kind === 'osf' ? BURGOYNE_DATA.fileName : '');
    expect(data.names).toEqual(['a', 'b']);
    expect(Number.isNaN(data.cols[1][1])).toBe(true);
    expect(asked).toEqual([url]);
    expect(bridge.calls).toHaveLength(1);
    expect(bridge.calls[0].fn).toBe('ps_read_data');
    expect(bridge.calls[0].req).toEqual({ format: 'sav', data: btoa('a pinned file') });
    expect(bridge.calls[0].label).toBe('readData');
    // (fresh each time, and without the person's cookies: the server only passes a public file through)
    expect(inits[0]).toEqual({ cache: 'no-store', credentials: 'omit' });

    // another file under the same key: refused before R reads it
    bridge.calls = [];
    served = {
      [url]: () =>
        new Response(new TextEncoder().encode('another file'), {
          headers: { 'content-type': 'application/octet-stream' },
        }),
    };
    await expect(remoteDataset(osf)).rejects.toThrow(/SHA-256 differs.*https:\/\/osf\.io\/ndquz\//);
    expect(bridge.calls).toEqual([]);

    // the server's own error, and no server at all: where to download the file instead
    served = {
      [url]: text(JSON.stringify({ error: 'upstream 404' }), 502, 'application/json'),
    };
    await expect(remoteDataset(osf)).rejects.toThrow(/could not download it \(upstream 404\)/);
    served = {};
    await expect(remoteDataset(osf)).rejects.toThrow(/osf\.io.*https:\/\/osf\.io\/ndquz\//);
    expect(downloadLinks(osf).map((l) => l.url)).toEqual([
      'https://osf.io/download/65gw9/?version=1',
      'https://osf.io/ndquz/',
    ]);
  });

  it('opens an OSF file the person downloaded, renamed or not, and only the pinned one', async () => {
    const bytes = new TextEncoder().encode('a pinned file');
    const osf = { ...BURGOYNE_DATA, sha256: await sha256Hex(bytes) } as RemoteData;
    const name = BURGOYNE_DATA.kind === 'osf' ? BURGOYNE_DATA.fileName : '';
    expect((await importedDataset(osf, [{ name, bytes }])).fileName).toBe(name);
    expect(
      (await importedDataset(osf, [{ name: 'Downloads/data (1).SAV', bytes }])).data.names,
    ).toEqual(['a', 'b']);
    // (two candidates and no exact name: which one is meant is not guessed)
    await expect(
      importedDataset(osf, [
        { name: 'a.sav', bytes },
        { name: 'b.sav', bytes },
      ]),
    ).rejects.toThrow(/Choose .*osf\.io/);
    await expect(importedDataset(osf, [{ name: 'notes.txt', bytes }])).rejects.toThrow(/Choose/);
    await expect(
      importedDataset(osf, [{ name: 'x.sav', bytes: new TextEncoder().encode('other') }]),
    ).rejects.toThrow(/SHA-256 differs/);
  });

  it('pins the same OSF file in the app and in the server’s allowlist', () => {
    if (BURGOYNE_DATA.kind !== 'osf') throw new Error('BURGOYNE_DATA is an OSF file');
    const server = readFileSync(
      join(__dirname, '..', '..', '..', 'server', 'src', 'routes', 'exampleData.ts'),
      'utf8',
    );
    const entry = server.slice(server.indexOf(`${BURGOYNE_DATA.key}:`));
    expect(entry).toContain(`'${BURGOYNE_DATA.download}'`);
    expect(entry.slice(0, 400)).toContain(`'${BURGOYNE_DATA.sha256}'`);
  });

  it('hashes bytes as lower-case hex, two digits a byte', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('takes the OSF pass-through’s bytes only from a successful binary answer, and its error only from JSON', async () => {
    if (BURGOYNE_DATA.kind !== 'osf') throw new Error('BURGOYNE_DATA is an OSF file');
    const url = '/api/example-data/osf/burgoyne2019';
    const bin = (status: number, type: string) => () =>
      new Response(new Uint8Array([1, 2, 3]), { status, headers: { 'content-type': type } });
    // (a content type with parameters is still binary)
    served = { [url]: bin(200, 'application/octet-stream; charset=binary') };
    expect(Array.from(await fetchOsf(BURGOYNE_DATA))).toEqual([1, 2, 3]);
    // a failed binary answer, or a successful page (a static host's), is not the file
    served = { [url]: bin(500, 'application/octet-stream') };
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(/which could not be reached/);
    served = { [url]: text('<!doctype html>', 200, 'text/html') };
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(/which could not be reached/);
    // the server's error read from JSON (with parameters too), and not from a body that only looks like it
    served = {
      [url]: text(JSON.stringify({ error: 'gone' }), 502, 'application/json; charset=utf-8'),
    };
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(/could not download it \(gone\)/);
    served = { [url]: text(JSON.stringify({ error: 'gone' }), 502, 'text/plain') };
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(
      /^(?!.*could not download).*through the PLS Studio server, which could not be reached/,
    );
    // JSON without an error, or not JSON at all
    served = { [url]: text('{}', 502, 'application/json') };
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(
      /^(?!.*could not download).*which could not be reached/,
    );
    served = { [url]: text('not json', 502, 'application/json') };
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(/which could not be reached/);
    // no server at all
    served = {};
    await expect(fetchOsf(BURGOYNE_DATA)).rejects.toThrow(
      /through the PLS Studio server, which could not be reached/,
    );
  });

  it('links a pinned URL’s file and its source page for downloading by hand', () => {
    expect(downloadLinks(RICLPM_DATA)).toEqual([
      { label: 'RICLPM.dat', url: RICLPM_DATA.kind === 'url' ? RICLPM_DATA.url : '' },
      { label: 'Its source', url: 'https://github.com/JeroenDMulder/RI-CLPM' },
    ]);
    expect(downloadLinks(BURGOYNE_DATA)).toEqual([
      {
        label: 'Data for Placekeeping Ability as a Component of Fluid Intelligence.sav (version 1)',
        url: 'https://osf.io/download/65gw9/?version=1',
      },
      { label: 'Its OSF project', url: 'https://osf.io/ndquz/' },
    ]);
  });

  it('names each source’s host and test-cache file, and passes the OSF file through the server', () => {
    expect(remoteHost(BURGOYNE_DATA)).toBe('osf.io');
    expect(remoteHost(RICLPM_DATA)).toBe('raw.githubusercontent.com');
    expect(remoteHost({ kind: 'mplus', example: '6.19' })).toBe('statmodel.com');
    expect(remoteCacheFile(BURGOYNE_DATA)).toBe('osf/burgoyne2019.json');
    expect(remoteCacheFile(RICLPM_DATA)).toBe('riclpm/RICLPM.csv');
    expect(remoteCacheFile({ kind: 'mplus', example: '6.19' })).toBe('mplus/ex6.19.csv');
    expect(OSF_SOURCES).toEqual([BURGOYNE_DATA, EVANS_MAIHDA_DATA]);
    expect(remoteCacheFile(EVANS_MAIHDA_DATA)).toBe('osf/evans2024-maihda.json');
  });

  it('has R read an OSF Stata file as an opened .dta is', async () => {
    if (EVANS_MAIHDA_DATA.kind !== 'osf') throw new Error('not an OSF source');
    expect(osfFormat(EVANS_MAIHDA_DATA)).toBe('dta');
    if (BURGOYNE_DATA.kind === 'osf') expect(osfFormat(BURGOYNE_DATA)).toBe('sav');
    const bytes = new TextEncoder().encode('a pinned stata file');
    const osf: RemoteData = { ...EVANS_MAIHDA_DATA, sha256: await sha256Hex(bytes) };
    served = {
      '/api/example-data/osf/evans2024-maihda': () =>
        new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    bridge.calls = [];
    expect((await remoteDataset(osf)).fileName).toBe('TutorialData.dta');
    expect(bridge.calls[0].req).toEqual({ format: 'dta', data: btoa('a pinned stata file') });
  });
});

/** A zip archive of stored (uncompressed) files, as unzip.ts reads it. */
function storedZip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const parts: number[] = [];
  const central: number[] = [];
  const u16 = (a: number[], v: number) => a.push(v & 0xff, (v >> 8) & 0xff);
  const u32 = (a: number[], v: number) =>
    a.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  let count = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = enc.encode(name);
    const b = enc.encode(body);
    const offset = parts.length;
    u32(parts, 0x04034b50);
    [20, 0, 0, 0, 0].forEach((v) => u16(parts, v));
    u32(parts, 0); // (CRC: not checked)
    u32(parts, b.length);
    u32(parts, b.length);
    u16(parts, n.length);
    u16(parts, 0);
    parts.push(...n, ...b);
    u32(central, 0x02014b50);
    [20, 20, 0, 0, 0, 0].forEach((v) => u16(central, v));
    u32(central, 0);
    u32(central, b.length);
    u32(central, b.length);
    [n.length, 0, 0, 0, 0].forEach((v) => u16(central, v));
    u32(central, 0);
    u32(central, offset);
    central.push(...n);
    count++;
  }
  const at = parts.length;
  const end: number[] = [];
  u32(end, 0x06054b50);
  [0, 0, count, count].forEach((v) => u16(end, v));
  u32(end, central.length);
  u32(end, at);
  u16(end, 0);
  return Uint8Array.from([...parts, ...central, ...end]);
}

describe('a pinned zip archive of two tables', () => {
  const L1 = 'COUNTRY y x\nA 1 2\nB 0 4\nT 1 9\nA 0 6\n';
  const L2 = 'COUNTRY gini\nA 30\nB 40\nT 50\n';
  const zip = storedZip({ 'rel_level1.txt': L1, 'rel_level2.txt': L2 });
  const pinned = async () =>
    ({
      ...RELIGION_DATA,
      sha256: await sha256Hex(zip),
      reshape: { kind: 'centre', columns: ['x', 'gini'], suffix: '_c' },
    }) as RemoteData;

  it('reads the archive through the server, checks its SHA-256, merges the tables by country, drops Turkey and centres', async () => {
    const r = await pinned();
    const url = '/api/example-data/pinned/snijders-religion';
    served = {
      [url]: () => new Response(zip, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    const { data, fileName } = await remoteDataset(r);
    expect(fileName).toBe('rel_level12.zip');
    expect(asked).toEqual([url]);
    expect(inits[0]).toEqual({ cache: 'no-store', credentials: 'omit' });
    expect(data.names).toEqual(['COUNTRY', 'y', 'x', 'gini', 'x_c', 'gini_c']);
    // (T is not Turkey: nothing dropped; the person-level mean of gini is (30 + 40 + 50 + 30) / 4)
    expect(Array.from(data.cols[3])).toEqual([30, 40, 50, 30]);
    expect(Array.from(data.cols[4])).toEqual([-3.25, -1.25, 3.75, 0.75]);
    expect(Array.from(data.cols[5])).toEqual([-7.5, 2.5, 12.5, -7.5]);
    expect(data.categories?.COUNTRY).toEqual(['A', 'B', 'T']);

    const other = storedZip({
      'rel_level1.txt': L1,
      'rel_level2.txt': 'COUNTRY gini\nA 1\nB 2\nT 3\n',
    });
    served = {
      [url]: () => new Response(other, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    await expect(remoteDataset(r)).rejects.toThrow(/SHA-256 differs.*mlbook\.htm/);
    served = {};
    await expect(remoteDataset(r)).rejects.toThrow(/www\.stats\.ox\.ac\.uk/);
    expect(downloadLinks(r).map((l) => l.url)).toEqual([
      'https://www.stats.ox.ac.uk/~snijders/rel_level12.zip',
      'https://www.stats.ox.ac.uk/~snijders/mlbook.htm',
    ]);
  });

  it('opens the archive the person downloaded, or its two tables unzipped', async () => {
    const r = await pinned();
    expect(
      (await importedDataset(r, [{ name: 'Downloads/rel_level12.zip', bytes: zip }])).data.names,
    ).toContain('gini_c');
    const enc = new TextEncoder();
    const loose = await importedDataset(r, [
      { name: 'rel_level2.txt', bytes: enc.encode(L2) },
      { name: 'rel_level1.txt', bytes: enc.encode(L1) },
    ]);
    expect(loose.data.cols[0].length).toBe(4);
    await expect(
      importedDataset(r, [{ name: 'rel_level1.txt', bytes: enc.encode(L1) }]),
    ).rejects.toThrow(/Choose rel_level12\.zip/);
  });

  it('merges as the paper’s sample: every person given their country’s values, the dropped countries left out', () => {
    expect(mergeTablesCsv(L1, L2, 'COUNTRY', ['T'])).toEqual({
      csv: 'COUNTRY,y,x,gini\nA,1,2,30\nB,0,4,40\nA,0,6,30\n',
      rows: 3,
    });
    expect(() => mergeTablesCsv(L1, 'COUNTRY gini\nA 30\n', 'COUNTRY')).toThrow(
      /no row for COUNTRY B/,
    );
    expect(() => mergeTablesCsv(L1, 'COUNTRY gini\nA 30\nA 31\n', 'COUNTRY')).toThrow(/A twice/);
    expect(() => mergeTablesCsv('COUNTRY y\nA 1 2\n', L2, 'COUNTRY')).toThrow(/line 2: 3 values/);
    expect(() => mergeTablesCsv(L1, 'C gini\nA 30\n', 'COUNTRY')).toThrow(/Both tables need/);
    expect(() => mergeTablesCsv(L1, 'COUNTRY x\nA 30\n', 'COUNTRY')).toThrow(
      /Both tables have the column x/,
    );
    expect(mergeTablesCsv('id name\n1 a,b\n', 'id g\n1 2\n', 'id').csv).toBe(
      'id,name,g\n1,"a,b",2\n',
    );
  });

  it('pins the same archive in the app and in the server’s allowlist; McNeish et al.’s sample leaves out Turkey', () => {
    if (RELIGION_DATA.kind !== 'pinnedZip') throw new Error('RELIGION_DATA is a pinned zip');
    expect(PINNED_SOURCES).toEqual([
      RELIGION_DATA,
      ...BYRNE_SOURCES,
      ...TABACHNICK_SOURCES,
      ...KEITH_SOURCES,
      ALIGNMENT_ESS,
    ]);
    // (the web note's missing codes 7-9 are the items' only: 7, 8 and 9 are also country codes)
    expect(ALIGNMENT_ESS.missingIn).not.toContain('country');
    const server = readFileSync(
      join(__dirname, '..', '..', '..', 'server', 'src', 'routes', 'exampleData.ts'),
      'utf8',
    );
    // (every pinned source, the two-table archive and each book file, is one of the server's PINNED_FILES)
    for (const r of PINNED_SOURCES) {
      if (r.kind !== 'pinnedZip' && r.kind !== 'pinnedFile')
        throw new Error(`${r.kind} is not pinned`);
      expect(server).toContain(`'${r.key}':`);
      const entry = server.slice(server.indexOf(`'${r.key}':`));
      expect(entry.slice(0, 300)).toContain(`'${r.url}'`);
      expect(entry.slice(0, 300)).toContain(`bytes: ${r.bytes},`);
      expect(entry.slice(0, 300)).toContain(`'${r.sha256}'`);
    }
    expect(RELIGION_DATA.drop).toEqual(['Turkey']);
    expect(remoteCacheFile(RELIGION_DATA)).toBe('snijders/religion.csv');
    expect(remoteHost(RELIGION_DATA)).toBe('www.stats.ox.ac.uk');
  });
});

describe('one data file of a pinned book archive (Byrne 2012)', () => {
  // Two lines of elemm1.dat's 22 one-column items and the first case of asc7indm.dat (46 columns, a skipped one)
  const ELEMM1 = '4454427272263411766262\n2217217271142211746161\n';
  const ASC7 = '3433333413342233233333336546344626156666 3313 4 4 6 9\n';
  const zip = storedZip({ 'ELEMM1.DAT': ELEMM1, 'asc7indm.dat': ASC7, 'other.dat': '1 2\n' });
  const pinned = async (r: RemoteData) => ({ ...r, sha256: await sha256Hex(zip) }) as RemoteData;
  const url = '/api/example-data/pinned/byrne-mplus';

  it('reads the archive through the server, checks its SHA-256 and reads the member with the book’s FORMAT', async () => {
    const r = await pinned(BYRNE_ELEMM1);
    served = {
      [url]: () => new Response(zip, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    const { data, fileName } = await remoteDataset(r);
    expect(fileName).toBe('ELEMM1.DAT');
    expect(asked).toEqual([url]);
    expect(data.names).toEqual(Array.from({ length: 22 }, (_, i) => `ITEM${i + 1}`));
    expect(Array.from(data.cols[0])).toEqual([4, 2]);
    expect(Array.from(data.cols[21])).toEqual([2, 1]);

    const asc = await remoteDataset(await pinned(BYRNE_ASC7));
    expect(asc.data.names.length).toBe(46);
    expect(Array.from(asc.data.cols[asc.data.names.indexOf('SDQ2N01')])).toEqual([6]);
    expect(Array.from(asc.data.cols[asc.data.names.indexOf('MASTENG1')])).toEqual([33]);
    expect(Array.from(asc.data.cols[45])).toEqual([9]);

    const other = storedZip({ 'ELEMM1.DAT': '1'.repeat(22) + '\n' });
    served = {
      [url]: () => new Response(other, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    await expect(remoteDataset(r)).rejects.toThrow(/SHA-256 differs.*routledge\.com/);
    served = {};
    await expect(remoteDataset(r)).rejects.toThrow(/asset\.routledge\.com/);
    expect(downloadLinks(r).map((l) => l.url)).toEqual([BYRNE_ZIP.url, BYRNE_ZIP.page]);
  });

  it('opens the archive the person downloaded (renamed by the browser too), or the data file unzipped', async () => {
    const r = await pinned(BYRNE_ELEMM1);
    const renamed = await importedDataset(r, [
      { name: 'Downloads/9781848728394 (1).zip', bytes: zip },
    ]);
    expect(renamed.fileName).toBe('ELEMM1.DAT');
    expect(renamed.data.cols[0].length).toBe(2);
    const enc = new TextEncoder();
    const loose = await importedDataset(r, [{ name: 'elemm1.dat', bytes: enc.encode(ELEMM1) }]);
    expect(Array.from(loose.data.cols[1])).toEqual([4, 2]);
    await expect(importedDataset(r, [{ name: 'x.dat', bytes: enc.encode('1') }])).rejects.toThrow(
      /Choose 9781848728394\.zip \(or the ELEMM1\.DAT in it\)/,
    );
    const noMember = storedZip({ 'other.dat': '1\n' });
    await expect(
      importedDataset({ ...r, sha256: await sha256Hex(noMember) } as RemoteData, [
        { name: '9781848728394.zip', bytes: noMember },
      ]),
    ).rejects.toThrow(/has no ELEMM1\.DAT/);
  });

  it('caches each file under byrne/, all from the one pinned archive at the publisher', () => {
    expect(BYRNE_SOURCES.map(remoteCacheFile)).toEqual([
      'byrne/asc7indm.csv',
      'byrne/elemm1.csv',
      'byrne/bdihk2c2.csv',
      'byrne/allsecondary.csv',
      'byrne/hkcancer_red2.csv',
      'byrne/mbi-elem-sec.csv',
      'byrne/sdq-austr-niger.csv',
      'byrne/elemind-calib-valid.csv',
      'byrne/ind7mt.csv',
      'byrne/fvscale.csv',
    ]);
    for (const r of BYRNE_SOURCES) {
      if (r.kind !== 'pinnedFile')
        throw new Error('a Byrne source is one file of the pinned archive');
      expect(r.key).toBe('byrne-mplus');
      expect(remoteHost(r)).toBe('asset.routledge.com');
    }
  });
});

describe('one file per group in a pinned book archive (Byrne 2012, ch. 7)', () => {
  // (free format, tab-separated as the book's files; two elementary teachers and one secondary)
  const row = (v: number) => Array.from({ length: 22 }, (_, i) => (v + i) % 7).join('\t');
  const ELEM = `${row(1)}\n${row(2)}\n`;
  const SEC = `${row(5)}\n`;
  const zip = storedZip({ 'mbielm1.DAT': ELEM, 'MBISEC1.DAT': SEC, 'other.dat': '1\n' });
  const pinned = async () => ({ ...BYRNE_MBI_GROUPS, sha256: await sha256Hex(zip) }) as RemoteData;

  it('stacks the groups’ files with the group column, the first file’s rows first', async () => {
    const r = await pinned();
    served = {
      '/api/example-data/pinned/byrne-mplus': () =>
        new Response(zip, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    const { data } = await remoteDataset(r);
    expect(data.names).toEqual([...Array.from({ length: 22 }, (_, i) => `ITEM${i + 1}`), 'school']);
    expect(Array.from(data.cols[22])).toEqual([1, 1, 2]);
    expect(Array.from(data.cols[0])).toEqual([1, 2, 5]);
    expect(Array.from(data.cols[21])).toEqual([(1 + 21) % 7, (2 + 21) % 7, (5 + 21) % 7]);
  });

  it('opens the unzipped files too, and asks for all of them', async () => {
    const r = await pinned();
    const enc = new TextEncoder();
    const loose = await importedDataset(r, [
      { name: 'mbisec1.dat', bytes: enc.encode(SEC) },
      { name: 'mbielm1.dat', bytes: enc.encode(ELEM) },
    ]);
    expect(Array.from(loose.data.cols[22])).toEqual([1, 1, 2]);
    await expect(
      importedDataset(r, [{ name: 'mbielm1.dat', bytes: enc.encode(ELEM) }]),
    ).rejects.toThrow(/or the mbielm1\.DAT, mbisec1\.DAT in it/);
  });

  it('refuses groups whose files differ in columns, or a group column the data already have', () => {
    expect(() =>
      stackGroupsCsv(
        [
          { csv: 'a,b\n1,2\n', value: 1 },
          { csv: 'a\n1\n', value: 2 },
        ],
        'g',
      ),
    ).toThrow('same columns');
    expect(() => stackGroupsCsv([{ csv: 'a,g\n1,2\n', value: 1 }], 'g')).toThrow(
      'already a column',
    );
  });
});

describe('an SPSS file of a pinned book archive (Tabachnick & Fidell)', () => {
  const sav = new TextEncoder().encode('$FL2 stand-in bytes');
  const zip = storedZip({ 'wiscsem.sav': '$FL2 stand-in bytes', 'other.sav': 'x' });
  const pinned = async () => ({ ...TABACHNICK_WISC, sha256: await sha256Hex(zip) }) as RemoteData;

  it('reads the member through the app’s R reader (ps_read_data, as an opened .sav), named by the member', async () => {
    const r = await pinned();
    const url = '/api/example-data/pinned/tabachnick-spss';
    served = {
      [url]: () => new Response(zip, { headers: { 'content-type': 'application/octet-stream' } }),
    };
    bridge.calls = [];
    const { data, fileName } = await remoteDataset(r);
    expect(fileName).toBe('wiscsem.sav');
    expect(asked).toEqual([url]);
    expect(bridge.calls.map((c) => [c.fn, c.req.format])).toEqual([['ps_read_data', 'sav']]);
    expect(atob(bridge.calls[0].req.data as string)).toBe('$FL2 stand-in bytes');
    expect(data.names).toEqual(['a', 'b']);
    expect(downloadLinks(r).map((l) => l.url)).toEqual([TABACHNICK_ZIP.url, TABACHNICK_ZIP.page]);
  });

  it('opens the archive the person downloaded, or the .sav unzipped', async () => {
    const r = await pinned();
    bridge.calls = [];
    expect((await importedDataset(r, [{ name: 'SPSS7.zip', bytes: zip }])).fileName).toBe(
      'wiscsem.sav',
    );
    expect((await importedDataset(r, [{ name: 'WISCSEM.SAV', bytes: sav }])).data.names).toEqual([
      'a',
      'b',
    ]);
    expect(bridge.calls.length).toBe(2);
  });

  it('caches the files as R’s reader output under tabachnick/, from Dropbox’s content host', () => {
    expect(TABACHNICK_SOURCES.map(remoteCacheFile)).toEqual([
      'tabachnick/wiscsem.json',
      'tabachnick/discrim.json',
      'tabachnick/canon.json',
      'tabachnick/mfa.json',
      'tabachnick/regress.json',
      'tabachnick/mlm.json',
      'tabachnick/factorlev.json',
      'tabachnick/screen.json',
    ]);
    expect(remoteHost(TABACHNICK_WISC)).toBe('dl.dropboxusercontent.com');
  });

  it('caches Keith’s appendix files under keith/, file names made safe, from the author’s site', () => {
    expect(KEITH_SOURCES.map(remoteCacheFile)).toEqual([
      'keith/nels-optimism-partial-11-item.json',
    ]);
    expect(remoteHost(KEITH_OPTIMISM)).toBe('tzkeith.com');
  });
});
