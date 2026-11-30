// Opening an example whose data are downloaded (load.ts): the desktop helper first when it is connected, then the
// server's pass-through; the input read for the file name; a clear message with the source's page when neither
// answers. fetch and the helper are stand-ins.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadLinks, fetchOsf, importedDataset, remoteDataset, sha256Hex } from './load';
import {
  BURGOYNE_DATA,
  OSF_SOURCES,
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
    expect(OSF_SOURCES).toEqual([BURGOYNE_DATA]);
  });
});
