// The example data that PLS Studio does not distribute (no licence that allows it), downloaded from its source and
// converted as the app converts it, into the git-ignored cache the tests read (.cache/):
//
//   .cache/mplus/exN.M.csv       each Mplus User's Guide example the app has (mplusData('N.M') in src/examples),
//                                from statmodel.com: its input exN.M.inp and the .dat it names
//   .cache/mplus/src/            the downloaded .inp and .dat files (convert.test.ts compares the converter with
//                                scripts/validation/mplus_data.py on them)
//   .cache/riclpm/RICLPM.csv     and every other source in src/examples/remote/source.ts (URL_SOURCES), its download in
//                                .cache/<dir>/src/
//   .cache/osf/<key>.json        each pinned OSF file (OSF_SOURCES), checked against its SHA-256 and read by the app's
//                                own R reader (src/rengine/R/common.R ps_read_data) in desktop R; the download in
//                                .cache/osf/src/. R needs haven: R_LIBS defaults to the helper's library.
//   .cache/snijders/religion.csv each pinned zip archive of two tables (PINNED_SOURCES), checked against its SHA-256
//                                and merged as the app merges them (src/examples/remote/tables.ts); the archive in
//                                .cache/<dir>/src/.
//   .cache/byrne/<file>.csv      each data file of a pinned book archive (PINNED_SOURCES, pinnedFile: Byrne 2012),
//                                read with its FORMAT as the app reads it; the archive in .cache/byrne/src/.
//   .cache/tabachnick/<f>.json   each SPSS file of a pinned book archive (pinnedFile with spss: Tabachnick & Fidell),
//                                read by the app's R reader as an OSF file is; the archive in .cache/tabachnick/src/.
//
// The conversion is the app's own (src/examples/remote/convert.ts), so this script is the single source of the cache.
// Reshapes (ex6.19's person-period data, ex9.16's DATA WIDETOLONG) are applied in code after loading, by the app and
// by the tests alike: they are not cached.
//
//   node scripts/validation/fetch_example_data.mjs              download what is missing; convert everything again
//   node scripts/validation/fetch_example_data.mjs --force      download everything again too
//   node scripts/validation/fetch_example_data.mjs 6.19 ex9.16  these Mplus examples too (or only, with --only)

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fixedFormatCsv,
  freeFormatCsv,
  latin1,
  mplusInput,
  stackGroupsCsv,
} from '../../src/examples/remote/convert.ts';
import { mergeTablesCsv } from '../../src/examples/remote/tables.ts';
import { zipEntries, zipEntry } from '../../src/examples/remote/unzip.ts';
import {
  mplusInputPath,
  OSF_SOURCES,
  osfFormat,
  PINNED_SOURCES,
  STATMODEL_BASE,
  statmodelPath,
  URL_SOURCES,
} from '../../src/examples/remote/source.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = join(ROOT, '.cache');
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.includes('--only');
const named = args.filter((a) => !a.startsWith('--')).map((a) => a.replace(/^ex/, ''));

/** Every Mplus example key the app's examples use: mplusData('6.19', ...) in src/examples. */
function mplusKeys() {
  const keys = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
        for (const m of readFileSync(p, 'utf8').matchAll(
          /mplusData\(\s*'(\d{1,2}\.\d{1,2}[a-z0-9]*)'/g,
        ))
          keys.add(m[1]);
    }
  };
  walk(join(ROOT, 'src', 'examples'));
  return keys;
}

async function download(url, redirect = 'error') {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        redirect,
        signal: AbortSignal.timeout(60_000),
        headers: {
          'User-Agent': 'PLS Studio test-data cache (scripts/validation/fetch_example_data.mjs)',
        },
      });
      if (res.status !== 200) throw new Error(`${url}: HTTP ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      if (attempt >= 3 || /HTTP (3|4)\d\d/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

/** A downloaded file, kept in dir (downloaded once unless --force). */
async function raw(dir, name, url, redirect) {
  const file = join(dir, name);
  if (!force && existsSync(file)) return readFileSync(file);
  const bytes = await download(url, redirect);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, bytes);
  return bytes;
}

/** Write the converted file when it changed (the downloads are kept, so every run converts them again: the cache follows the converter). */
function write(out, csv, msg) {
  if (existsSync(out) && readFileSync(out, 'utf8') === csv) return null;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, csv);
  return msg;
}

async function mplusExample(key) {
  const dir = join(CACHE, 'mplus');
  const out = join(dir, `ex${key}.csv`);
  const inpPath = statmodelPath(mplusInputPath(key));
  if (!inpPath) throw new Error(`ex${key}: not an Mplus User's Guide example name`);
  const src = join(dir, 'src');
  const inp = latin1(await raw(src, `ex${key}.inp`, STATMODEL_BASE + inpPath));
  const info = mplusInput(inp);
  if (!info) return `ex${key}: the input reads no data`;
  const datPath = statmodelPath(`chap${key.split('.')[0]}/${info.file}`);
  if (!datPath)
    throw new Error(`ex${key}: the input names ${info.file}, not one of the guide's data files`);
  const dat = latin1(await raw(src, info.file, STATMODEL_BASE + datPath));
  const { csv, rows } = freeFormatCsv(dat, info.names, info.missing, `ex${key}`);
  return write(out, csv, `ex${key}: ${rows} rows, ${info.names.length} columns (${info.file})`);
}

async function urlSource(r) {
  const out = join(CACHE, r.file);
  const name = r.url.split('/').pop();
  const text = latin1(await raw(join(dirname(out), 'src'), name, r.url));
  const { csv, rows } = freeFormatCsv(text, r.names, [], name);
  return write(out, csv, `${r.file}: ${rows} rows, ${r.names.length} columns (${r.url})`);
}

/** A pinned OSF file: OSF redirects its downloads to its storage; the file must be the pinned one (SHA-256). */
async function osfSource(r) {
  const out = join(CACHE, r.file);
  const src = join(dirname(out), 'src');
  const bytes = await raw(src, r.fileName, r.download, 'follow');
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== r.sha256)
    throw new Error(`${r.fileName}: SHA-256 ${hash}, not the pinned ${r.sha256}`);
  return write(
    out,
    readByR(join(src, r.fileName), osfFormat(r)),
    `${r.file}: ${r.fileName} (${r.download})`,
  );
}

/** A .sav or .dta file read by the app's own R reader (ps_read_data), as JSON; R needs haven (the helper's library). */
function readByR(file, format) {
  const lib = join(homedir(), '.pls-studio-helper', 'library');
  return execFileSync(
    'Rscript',
    [
      '-e',
      [
        'source(file.path("src", "rengine", "R", "common.R"))',
        'bytes <- readBin(commandArgs(TRUE)[1], "raw", file.size(commandArgs(TRUE)[1]))',
        'req <- jsonlite::toJSON(list(format = commandArgs(TRUE)[2], data = jsonlite::base64_enc(bytes)), auto_unbox = TRUE)',
        'cat(ps_read_data(req))',
      ].join('; '),
      file,
      format,
    ],
    {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, R_LIBS: process.env.R_LIBS ?? (existsSync(lib) ? lib : '') },
    },
  );
}

/** A pinned zip archive: two tables (pinnedZip) or one data file read as Mplus reads it (pinnedFile); the archive must be the pinned one (SHA-256); no redirect is followed. */
async function pinnedSource(r) {
  if (r.kind === 'pinnedFile') return pinnedFileSource(r);
  const out = join(CACHE, r.file);
  const name = r.url.split('/').pop();
  const bytes = new Uint8Array(await raw(join(dirname(out), 'src'), name, r.url));
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== r.sha256) throw new Error(`${name}: SHA-256 ${hash}, not the pinned ${r.sha256}`);
  const entries = zipEntries(bytes);
  const table = async (entry) => {
    const e = entries.get(entry);
    if (!e) throw new Error(`${name} has no ${entry}`);
    return latin1(await zipEntry(bytes, e));
  };
  const { csv, rows } = mergeTablesCsv(await table(r.level1), await table(r.level2), r.by, r.drop, [
    r.level1,
    r.level2,
  ]);
  return write(out, csv, `${r.file}: ${rows} rows (${r.url})`);
}

/** One data file of a pinned archive (a book's companion zip), converted as the app converts it (load.ts pinnedFileCsv). */
async function pinnedFileSource(r) {
  const out = join(CACHE, r.file);
  const name = r.url.split('/').pop();
  const bytes = new Uint8Array(await raw(join(dirname(out), 'src'), name, r.url));
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== r.sha256) throw new Error(`${name}: SHA-256 ${hash}, not the pinned ${r.sha256}`);
  const entryOf = (member) => {
    const want = member.toLowerCase();
    const e = [...zipEntries(bytes)].find(([n]) => n.split('/').pop().toLowerCase() === want);
    if (!e) throw new Error(`${name} has no ${member}`);
    return e;
  };
  // (one file per group, stacked with the group column: as the app's pinnedGroupsCsv)
  if (r.groups) {
    const parts = [];
    for (const g of r.groups.members) {
      const text = latin1(await zipEntry(bytes, entryOf(g.member)[1]));
      const one = r.format
        ? fixedFormatCsv(text, r.format, r.names, r.missing ?? [], g.member)
        : freeFormatCsv(text, r.names, r.missing ?? [], g.member);
      parts.push({ csv: one.csv, value: g.value });
    }
    const { csv, rows } = stackGroupsCsv(parts, r.groups.column);
    const files = r.groups.members.map((g) => g.member).join(' + ');
    return write(out, csv, `${r.file}: ${rows} rows (${files} in ${r.url})`);
  }
  const entry = entryOf(r.member);
  if (r.spss) {
    // (an SPSS file: unzipped next to the archive, read by the app's R reader)
    const file = join(dirname(out), 'src', r.member);
    writeFileSync(file, await zipEntry(bytes, entry[1]));
    return write(out, readByR(file, 'sav'), `${r.file}: ${r.member} in ${r.url}`);
  }
  const text = latin1(await zipEntry(bytes, entry[1]));
  const { csv, rows } = r.format
    ? fixedFormatCsv(text, r.format, r.names, r.missing ?? [], r.member)
    : freeFormatCsv(text, r.names, r.missing ?? [], r.member, r.missingIn);
  return write(
    out,
    csv,
    `${r.file}: ${rows} rows, ${r.names.length} columns (${r.member} in ${r.url})`,
  );
}

const keys = [...new Set([...(only ? [] : mplusKeys()), ...named])].sort((a, b) =>
  a.localeCompare(b, 'en', { numeric: true }),
);
const jobs = [
  ...keys.map((k) => () => mplusExample(k)),
  ...(only ? [] : URL_SOURCES.map((r) => () => urlSource(r))),
  ...(only ? [] : OSF_SOURCES.map((r) => () => osfSource(r))),
  ...(only ? [] : PINNED_SOURCES.map((r) => () => pinnedSource(r))),
];
let failed = 0;
// A few at a time: statmodel.com is one small server.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      try {
        const msg = await job();
        if (msg) console.log(msg);
      } catch (e) {
        failed++;
        console.error(`FAILED ${e instanceof Error ? e.message : e}`);
      }
    }
  }),
);
console.log(
  `Example data: ${keys.length} Mplus examples and ${only ? 0 : URL_SOURCES.length + OSF_SOURCES.length + PINNED_SOURCES.length} other sources in ${CACHE}${failed ? `; ${failed} failed` : ''}.`,
);
if (failed) process.exit(1);
