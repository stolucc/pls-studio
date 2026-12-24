// Opening an example whose data PLS Studio does not distribute (source.ts): the data are downloaded from their source
// every time, converted in the browser (convert.ts) and reshaped where the example says so (reshape.ts). Nothing is
// stored. statmodel.com sends no CORS header, so the browser cannot read it: the desktop helper fetches the Mplus
// files when it is connected, otherwise the PLS Studio server passes them through (server/src/routes/exampleData.ts).
// OSF sends no CORS header on its download redirects either: the server passes its pinned files through, and the
// browser checks each file's SHA-256 before reading it as an opened SPSS file is read (R's haven, ps_read_data).

import { toDataset as toDatasetRaw, type RawDataFile } from '../../data/readFile';
import { parseCsv } from '../../engine/dataset';
import type { Dataset } from '../../engine/types';
import { fixedFormatCsv, freeFormatCsv, latin1, mplusInput, stackGroupsCsv } from './convert';
import { reshape } from './reshape';
import { mergeTablesCsv } from './tables';
import {
  mplusChapter,
  mplusInputPath,
  osfFormat,
  remoteHost,
  remotePage,
  statmodelPath,
  type RemoteData,
} from './source';

/** Why the data could not be downloaded, with the page where a person can get them. */
function unreachable(r: RemoteData, how: string): Error {
  return new Error(
    `This example’s data are not distributed with PLS Studio: they are downloaded from ${remoteHost(r)} each time the example is opened, ${how}. You can get them from ${remotePage(r)}.`,
  );
}

/** A file of the Mplus User's Guide from statmodel.com: through the desktop helper when it is connected, else the server. */
export async function fetchStatmodel(
  path: string,
  r: RemoteData,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!statmodelPath(path))
    throw new Error(`${path} is not a file of the Mplus User’s Guide examples.`);
  const { helperConnected, helperExampleData } = await import('../../rengine/helper');
  if (helperConnected()) {
    try {
      return await helperExampleData(path);
    } catch {
      /* (an older helper, or it stopped: the server) */
    }
  }
  let res: Response;
  try {
    res = await fetch(`/api/example-data/statmodel/${path}`, {
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw unreachable(
      r,
      'through the PLS Studio server or the desktop helper, and neither could be reached',
    );
  }
  const type = res.headers.get('content-type') ?? '';
  if (res.ok && type.startsWith('text/plain')) return new Uint8Array(await res.arrayBuffer());
  if (type.startsWith('application/json')) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    if (error && res.status !== 404)
      throw unreachable(r, `but the server could not download ${path} (${error})`);
    if (error) throw unreachable(r, `but ${remoteHost(r)} does not have ${path}`);
  }
  // (a deployment without the server: its static host answers with the app's page, or not at all)
  throw unreachable(
    r,
    'through the PLS Studio server or the desktop helper, and neither could be reached',
  );
}

/** The SHA-256 of bytes, as hex. */
export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A pinned OSF file through the PLS Studio server (OSF's download redirects send no CORS header). */
export async function fetchOsf(
  r: Extract<RemoteData, { kind: 'osf' }>,
): Promise<Uint8Array<ArrayBuffer>> {
  let res: Response;
  try {
    res = await fetch(`/api/example-data/osf/${encodeURIComponent(r.key)}`, {
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw unreachable(r, 'through the PLS Studio server, which could not be reached');
  }
  const type = res.headers.get('content-type') ?? '';
  if (res.ok && type.startsWith('application/octet-stream'))
    return new Uint8Array(await res.arrayBuffer());
  if (type.startsWith('application/json')) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    if (error) throw unreachable(r, `but the server could not download it (${error})`);
  }
  throw unreachable(r, 'through the PLS Studio server, which could not be reached');
}

/** The pinned OSF file's bytes as the example's dataset: checked against its SHA-256, read by R as an opened .sav or .dta is. */
export async function osfDataset(
  bytes: Uint8Array<ArrayBuffer>,
  r: Extract<RemoteData, { kind: 'osf' }>,
): Promise<Dataset> {
  if ((await sha256Hex(bytes)) !== r.sha256)
    throw new Error(
      `${r.fileName} is not the file this example was made with (its SHA-256 differs): download version 1 from ${r.page}.`,
    );
  return remoteFromRaw(await readByR(bytes, osfFormat(r)), r);
}

/** A .sav or .dta file's bytes read by R, as opening the file in the app reads it (ps_read_data). */
async function readByR(bytes: Uint8Array, format: 'sav' | 'dta'): Promise<RawDataFile> {
  const { rCall } = await import('../../rengine/bridge');
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return rCall<RawDataFile>('ps_read_data', { format, data: btoa(b64) }, 'readData');
}

type PinnedZip = Extract<RemoteData, { kind: 'pinnedZip' }>;
type PinnedFile = Extract<RemoteData, { kind: 'pinnedFile' }>;

/** A pinned zip archive through the PLS Studio server (its host sends no CORS header). */
export async function fetchPinned(r: PinnedZip | PinnedFile): Promise<Uint8Array<ArrayBuffer>> {
  let res: Response;
  try {
    res = await fetch(`/api/example-data/pinned/${encodeURIComponent(r.key)}`, {
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw unreachable(r, 'through the PLS Studio server, which could not be reached');
  }
  const type = res.headers.get('content-type') ?? '';
  if (res.ok && type.startsWith('application/octet-stream'))
    return new Uint8Array(await res.arrayBuffer());
  if (type.startsWith('application/json')) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    if (error) throw unreachable(r, `but the server could not download it (${error})`);
  }
  throw unreachable(r, 'through the PLS Studio server, which could not be reached');
}

/** The archive's name, as its URL ends. */
export const pinnedName = (r: PinnedZip | PinnedFile) => r.url.split('/').pop()!;

/** The pinned archive's two tables as the example's dataset: checked against its SHA-256, merged, reshaped. */
export async function pinnedDataset(
  bytes: Uint8Array<ArrayBuffer>,
  r: PinnedZip,
): Promise<Dataset> {
  if ((await sha256Hex(bytes)) !== r.sha256)
    throw new Error(
      `${pinnedName(r)} is not the file this example was made with (its SHA-256 differs): download it from ${r.page}.`,
    );
  const { zipEntries, zipEntry } = await import('./unzip');
  const entries = zipEntries(bytes);
  const text = async (name: string) => {
    const e = entries.get(name);
    if (!e) throw new Error(`${pinnedName(r)} has no ${name}.`);
    return latin1(await zipEntry(bytes, e));
  };
  return pinnedFromTables(await text(r.level1), await text(r.level2), r);
}

/** The pinned archive's one data file as the example's dataset: the archive checked against its SHA-256, the file read as Mplus reads it. */
export async function pinnedFileDataset(
  bytes: Uint8Array<ArrayBuffer>,
  r: PinnedFile,
): Promise<Dataset> {
  if ((await sha256Hex(bytes)) !== r.sha256)
    throw new Error(
      `${pinnedName(r)} is not the file this example was made with (its SHA-256 differs): download it from ${r.page}.`,
    );
  const { zipEntries, zipEntry } = await import('./unzip');
  const entries = [...zipEntries(bytes)];
  const memberBytes = async (member: string) => {
    const want = member.toLowerCase();
    const entry = entries.find(([n]) => n.split('/').pop()!.toLowerCase() === want);
    if (!entry) throw new Error(`${pinnedName(r)} has no ${member}.`);
    return zipEntry(bytes, entry[1]);
  };
  if (r.groups) {
    const texts = new Map<string, string>();
    for (const g of r.groups.members) texts.set(g.member, latin1(await memberBytes(g.member)));
    return remoteFromCsv(pinnedGroupsCsv((m) => texts.get(m)!, r).csv, r);
  }
  return pinnedFileFromBytes(await memberBytes(r.member), r);
}

/** A pinned archive's group files (PinnedFile.groups) as one CSV with the group column, each read as Mplus reads it. */
export function pinnedGroupsCsv(
  textOf: (member: string) => string,
  r: PinnedFile,
): { csv: string; rows: number } {
  const g = r.groups!;
  if (r.spss) throw new Error('Group files are read as Mplus reads them, not as SPSS files.');
  return stackGroupsCsv(
    g.members.map((m) => ({
      csv: pinnedFileCsv(textOf(m.member), { ...r, member: m.member }).csv,
      value: m.value,
    })),
    g.column,
  );
}

/** A pinned data file's own bytes as the example's dataset: an SPSS file read by R, a text file as Mplus reads it. */
export async function pinnedFileFromBytes(
  bytes: Uint8Array<ArrayBuffer>,
  r: PinnedFile,
): Promise<Dataset> {
  return r.spss
    ? remoteFromRaw(await readByR(bytes, 'sav'), r)
    : pinnedFileFromText(latin1(bytes), r);
}

/** A pinned data file's text as CSV, as the cache script converts it: with the FORMAT (fixed format) or as free format. */
export function pinnedFileCsv(text: string, r: PinnedFile): { csv: string; rows: number } {
  return r.format
    ? fixedFormatCsv(text, r.format, r.names, r.missing ?? [], r.member)
    : freeFormatCsv(text, r.names, r.missing ?? [], r.member, r.missingIn);
}

/** A pinned data file's text as the example's dataset, reshaped. */
export function pinnedFileFromText(text: string, r: PinnedFile): Dataset {
  return remoteFromCsv(pinnedFileCsv(text, r).csv, r);
}

/** The two tables (as text) as the example's dataset: merged as the cache script merges them, then reshaped. */
export function pinnedFromTables(level1: string, level2: string, r: PinnedZip): Dataset {
  const { csv } = mergeTablesCsv(level1, level2, r.by, r.drop, [r.level1, r.level2]);
  return remoteFromCsv(csv, r);
}

const toDatasetSync = (raw: RawDataFile, name: string) => toDatasetRaw(raw, name).data;

/** What R's reader returned for an OSF file (ps_read_data) as the example's dataset, reshaped. */
export function remoteFromRaw(raw: RawDataFile, r: RemoteData): Dataset {
  const data = toDatasetSync(
    raw,
    r.kind === 'osf' ? r.fileName : r.kind === 'pinnedFile' ? r.member : 'data',
  );
  return r.reshape ? reshape(data, r.reshape) : data;
}

/** The converted CSV of a downloaded file as the example's dataset: parsed as a shipped CSV is, then reshaped. */
export function remoteFromCsv(csv: string, r: RemoteData): Dataset {
  const data = parseCsv(csv).dataset;
  return r.reshape ? reshape(data, r.reshape) : data;
}

/** Download, convert and reshape an example's data; `fileName` is the downloaded data file's name. */
export async function remoteDataset(r: RemoteData): Promise<{ data: Dataset; fileName: string }> {
  if (r.kind === 'mplus') {
    const info = mplusInput(latin1(await fetchStatmodel(mplusInputPath(r.example), r)));
    if (!info) throw new Error(`Mplus example ${r.example} reads no data file.`);
    const path = statmodelPath(`chap${mplusChapter(r.example)}/${info.file}`);
    if (!path)
      throw new Error(
        `Mplus example ${r.example} reads ${info.file}, which is not one of the guide’s data files.`,
      );
    const { csv } = freeFormatCsv(
      latin1(await fetchStatmodel(path, r)),
      info.names,
      info.missing,
      `Mplus example ${r.example}`,
    );
    return { data: remoteFromCsv(csv, r), fileName: info.file };
  }
  if (r.kind === 'osf')
    return { data: await osfDataset(await fetchOsf(r), r), fileName: r.fileName };
  if (r.kind === 'pinnedZip')
    return { data: await pinnedDataset(await fetchPinned(r), r), fileName: pinnedName(r) };
  if (r.kind === 'pinnedFile')
    return { data: await pinnedFileDataset(await fetchPinned(r), r), fileName: r.member };
  const fileName = r.url.split('/').pop()!;
  let res: Response;
  try {
    res = await fetch(r.url, {
      mode: 'cors',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    });
  } catch {
    throw unreachable(r, 'and it could not be reached');
  }
  if (!res.ok) throw unreachable(r, `but it answered ${res.status}`);
  const { csv } = freeFormatCsv(
    latin1(new Uint8Array(await res.arrayBuffer())),
    r.names,
    [],
    fileName,
  );
  return { data: remoteFromCsv(csv, r), fileName };
}

/** A file a person downloaded from the source themselves and chose in the app. */
export interface ChosenFile {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
}

/** Where a person can download an example's files themselves: its page and, for Mplus, its chapter's zip archive. */
export function downloadLinks(r: RemoteData): { label: string; url: string }[] {
  if (r.kind === 'osf')
    return [
      { label: `${r.fileName} (version 1)`, url: r.download },
      { label: 'Its OSF project', url: r.page },
    ];
  if (r.kind === 'url' || r.kind === 'pinnedZip' || r.kind === 'pinnedFile')
    return [
      { label: r.url.split('/').pop()!, url: r.url },
      { label: 'Its source', url: r.page },
    ];
  const ch = mplusChapter(r.example);
  return [
    { label: `ex${r.example}.inp and the .dat it reads (the example’s page)`, url: remotePage(r) },
    {
      label: `All of chapter ${ch} (chapter${ch}.zip)`,
      url: `https://www.statmodel.com/usersguide/chap${ch}/chapter${ch}.zip`,
    },
  ];
}

/**
 * The example's data from files the person downloaded themselves (chosen or dropped in the app): for Mplus the
 * example's input (for the variable names) and the data file it reads, given as files or inside the chapter's zip
 * archive; otherwise the source's data file. Converted and reshaped exactly as a download is.
 */
export async function importedDataset(
  r: RemoteData,
  files: ChosenFile[],
): Promise<{ data: Dataset; fileName: string }> {
  const base = (n: string) => n.split(/[\\/]/).pop()!.toLowerCase();
  const { zipEntries, zipEntry } = await import('./unzip');
  /** The chosen file named `name` (any folder, any case), loose or inside a chosen zip archive. */
  const find = async (name: string): Promise<Uint8Array<ArrayBuffer> | null> => {
    const want = name.toLowerCase();
    const loose = files.find((f) => base(f.name) === want);
    if (loose) return loose.bytes;
    for (const f of files.filter((x) => base(x.name).endsWith('.zip'))) {
      const entries = zipEntries(f.bytes);
      for (const [n, e] of entries) if (base(n) === want) return zipEntry(f.bytes, e);
    }
    return null;
  };
  if (r.kind === 'osf') {
    // (a browser may rename a download, "… (1).sav": then the one .sav chosen; its SHA-256 is checked either way)
    const ext = r.fileName.slice(r.fileName.lastIndexOf('.')).toLowerCase();
    const same = files.filter((f) => base(f.name).endsWith(ext));
    const bytes = (await find(r.fileName)) ?? (same.length === 1 ? same[0].bytes : null);
    if (!bytes) throw new Error(`Choose ${r.fileName}, the file downloaded from ${remoteHost(r)}.`);
    return { data: await osfDataset(bytes, r), fileName: r.fileName };
  }
  if (r.kind === 'pinnedZip') {
    // (the archive as downloaded, its SHA-256 checked; or its two tables, unzipped by the person)
    const name = pinnedName(r);
    const zip =
      files.find((f) => base(f.name) === name.toLowerCase()) ??
      (files.filter((f) => base(f.name).endsWith('.zip')).length === 1
        ? files.find((f) => base(f.name).endsWith('.zip'))
        : undefined);
    if (zip) return { data: await pinnedDataset(zip.bytes, r), fileName: name };
    const one = await find(r.level1);
    const two = await find(r.level2);
    if (!one || !two)
      throw new Error(
        `Choose ${name} (or the ${r.level1} and ${r.level2} in it), downloaded from ${remoteHost(r)}.`,
      );
    return { data: pinnedFromTables(latin1(one), latin1(two), r), fileName: name };
  }
  if (r.kind === 'pinnedFile') {
    // (the archive as downloaded, its SHA-256 checked; or the one data file, unzipped by the person)
    const name = pinnedName(r);
    const zips = files.filter((f) => base(f.name).endsWith('.zip'));
    const zip =
      files.find((f) => base(f.name) === name.toLowerCase()) ??
      (zips.length === 1 ? zips[0] : undefined);
    if (zip) return { data: await pinnedFileDataset(zip.bytes, r), fileName: r.member };
    if (r.groups) {
      // (each group's file, unzipped by the person)
      const texts = new Map<string, string>();
      for (const g of r.groups.members) {
        const b = await find(g.member);
        if (!b) {
          const all = r.groups.members.map((m) => m.member).join(', ');
          throw new Error(
            `Choose ${name} (or the ${all} in it), downloaded from ${remoteHost(r)}.`,
          );
        }
        texts.set(g.member, latin1(b));
      }
      return {
        data: remoteFromCsv(pinnedGroupsCsv((m) => texts.get(m)!, r).csv, r),
        fileName: r.member,
      };
    }
    const one = await find(r.member);
    if (!one)
      throw new Error(
        `Choose ${name} (or the ${r.member} in it), downloaded from ${remoteHost(r)}.`,
      );
    return { data: await pinnedFileFromBytes(one, r), fileName: r.member };
  }
  if (r.kind === 'url') {
    const fileName = r.url.split('/').pop()!;
    const bytes = await find(fileName);
    if (!bytes) throw new Error(`Choose ${fileName}, the file downloaded from ${remoteHost(r)}.`);
    const { csv } = freeFormatCsv(latin1(bytes), r.names, [], fileName);
    return { data: remoteFromCsv(csv, r), fileName };
  }
  const inpName = `ex${r.example}.inp`;
  const inp = await find(inpName);
  if (!inp)
    throw new Error(
      `Choose ${inpName} too (it holds the variable names), or the chapter’s zip archive.`,
    );
  const info = mplusInput(latin1(inp));
  if (!info) throw new Error(`${inpName} reads no data file.`);
  const dat = await find(info.file);
  if (!dat) throw new Error(`Choose ${info.file} too: ${inpName} reads its data from it.`);
  const { csv } = freeFormatCsv(
    latin1(dat),
    info.names,
    info.missing,
    `Mplus example ${r.example}`,
  );
  return { data: remoteFromCsv(csv, r), fileName: info.file };
}
