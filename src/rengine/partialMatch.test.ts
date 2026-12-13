// R's `$` matches a list's names partially: when a request lacks an optional field, `req$time` returns the
// request's `times` instead of NULL (NCA's r$p returned r$peers: e5056d7). Over the recorded request of every
// bridge call (scripts/security/corpus.jsonl), each `$` read of the request, or of a variable taken from it
// (o <- req$options), must name a field that is present or one that no present field begins with; otherwise the
// read is to use [[ ]], which matches exactly.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(__dirname, '..', '..');
const rDir = join(__dirname, 'R');

/** Each top-level R function's source, by name. */
function functionBodies(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of readdirSync(rDir).filter((f) => f.endsWith('.R'))) {
    const s = readFileSync(join(rDir, f), 'utf8');
    const starts = [...s.matchAll(/^([\w.]+)\s*<-\s*function/gm)];
    starts.forEach((m, i) => {
      out.set(m[1], s.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : s.length));
    });
  }
  return out;
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** The object at a path of names (a list of objects: its first). */
function objectAt(o: Json, path: string[]): Record<string, Json> | null {
  let x: Json = o;
  for (const p of path) {
    if (Array.isArray(x)) x = x[0] ?? null;
    if (!x || typeof x !== 'object' || Array.isArray(x) || !(p in x)) return null;
    x = x[p];
  }
  if (Array.isArray(x)) x = x[0] ?? null;
  return x && typeof x === 'object' && !Array.isArray(x) ? x : null;
}

/** `$` reads of the request (or of variables taken from it) that R would match partially. */
export function partialReads(body: string, req: Json): string[] {
  const alias = new Map<string, string[]>([['req', []]]);
  for (const m of body.matchAll(/\b(\w+)\s*<-\s*req((?:\$[\w.]+)+)/g)) {
    alias.set(m[1], m[2].split('$').slice(1));
  }
  const found = new Set<string>();
  for (const [name, path] of alias) {
    const reads = new RegExp(`\\b${name}((?:\\$[A-Za-z.][\\w.]*)+)`, 'g');
    for (const m of body.matchAll(reads)) {
      const chain = [...path, ...m[1].split('$').slice(1)];
      for (let i = 0; i < chain.length; i++) {
        const obj = objectAt(req, chain.slice(0, i));
        if (!obj) break;
        if (chain[i] in obj) continue;
        const longer = Object.keys(obj).filter((k) => k.startsWith(chain[i]));
        // (two or more candidates: R returns NULL, as for an absent field)
        if (longer.length === 1) found.add(`${name}${m[1]} → ${longer[0]}`);
        break;
      }
    }
  }
  return [...found];
}

it('finds a read that would match a longer field', () => {
  const body =
    'ps_x <- function(req_json) {\n  req <- ps_parse(req_json)\n  o <- req$opts\n  o$time\n}';
  expect(partialReads(body, { opts: { times: [1, 2] } })).toEqual(['o$time → times']);
  expect(partialReads(body, { opts: { time: 't', times: [1, 2] } })).toEqual([]);
  expect(partialReads(body, { opts: { timeA: 1, timeB: 2 } })).toEqual([]);
});

it('no bridge function reads a recorded request by a partial name', () => {
  const bodies = functionBodies();
  const corpus = readFileSync(join(root, 'scripts/security/corpus.jsonl'), 'utf8');
  const found = new Set<string>();
  for (const line of corpus.split('\n')) {
    if (!line.trim()) continue;
    const { call, req } = JSON.parse(line) as { call: string; req: string };
    const fn = /^(\w+)\(/.exec(call)?.[1];
    const body = fn && bodies.get(fn);
    if (!body) continue;
    let parsed: Json;
    try {
      parsed = JSON.parse(req) as Json;
    } catch {
      continue; // (malformed requests are recorded on purpose: the bridge must refuse them)
    }
    for (const r of partialReads(body, parsed)) found.add(`${fn}: ${r}`);
  }
  expect([...found].sort()).toEqual([]);
});
