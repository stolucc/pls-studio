// For tests only: the validation evidence of the examples (src/validation/types.ts). A test names the example it
// checks and the source it compares with; every toBeCloseTo that follows is recorded under them
// (setup.ts), with the label given to expect, so the assertions themselves stay as they are.
//
//   example(ex.id, { title: ex.title, method: 'CB-SEM', packages: ['lavaan'], definition: ex });
//   against({ label: 'Mplus User’s Guide, example 5.25 (output)', level: 'published' });
//   expect(r.fit.chisq, 'χ²').toBeCloseTo(51.353, 3);          // recorded
//   same('df', r.fit.df, 46);                                    // an exact comparison, recorded
//
// With PS_VALIDATION_DIR set (npm run validate:evidence) each test file's checks are written when it ends;
// scripts/validation/evidence.mjs merges them.

import { createHash } from 'node:crypto';
import { expect } from 'vitest';
import { cardsOfCheck } from './cards';
import { checks, current, fileName, runtime } from './collector';
import { FEATURES } from './features';
import { ESTIMATE_LEVELS, isEstimateComparison, type Check, type Comparison } from './types';
import type { EvidenceLevel, EvidenceSource } from './types';

/**
 * Fields of an example that describe it or the test suite's allowances, not what is estimated: left out of its
 * definition hash, so that rewording what an example shows (or why a message is expected) leaves its evidence current.
 */
export const UNHASHED_FIELDS = ['shows', 'expectedMessages'] as const;

/** A stable hash of an example's definition (key order normalised; UNHASHED_FIELDS of the top level left out). */
export function definitionHash(def: unknown): string {
  if (def && typeof def === 'object' && !Array.isArray(def)) {
    const rest = { ...(def as Record<string, unknown>) };
    for (const k of UNHASHED_FIELDS) delete rest[k];
    def = rest;
  }
  // (objects with their keys sorted, all the way down, so equal records compare equal)
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (!v || typeof v !== 'object') return v;
    const keys = Object.keys(v as object).sort();
    return Object.fromEntries(keys.map((k) => [k, norm((v as Record<string, unknown>)[k])]));
  };
  return createHash('sha256')
    .update(JSON.stringify(norm(def) ?? null))
    .digest('hex')
    .slice(0, 16);
}

/** The cards an example opens (its panels) and the manifest entries that name it. */
function exampleCards(id: string, def: unknown): string[] {
  const d = (def && typeof def === 'object' ? def : {}) as {
    panel?: { kind?: unknown };
    morePanels?: { kind?: unknown }[];
  };
  const kinds = d.panel
    ? [d.panel, ...(d.morePanels ?? [])]
        .map((p) => p.kind)
        .filter((k): k is string => typeof k === 'string')
    : [];
  return [...new Set([...kinds, ...cardsOfCheck('example', id)])];
}

/**
 * The current test's check, when its file is a validated feature (features.ts) and evidence is being recorded: every
 * comparison a test makes outside an example is recorded under it, and a test with none still leaves whether it passed.
 */
export function featureCheck(
  testName = expect.getState().currentTestName ?? '',
  create = true,
): Check | null {
  const feature = FEATURES[fileName()];
  if (!process.env.PS_VALIDATION_DIR || !feature || typeof feature === 'string') return null;
  const id = `${fileName()}::${testName}`;
  const key = `feature:${id}`;
  let check = checks.get(key);
  if (!check && create) {
    const cards = cardsOfCheck('feature', id),
      where = runtime();
    check = {
      id,
      subject: 'feature',
      title: `${feature.title}: ${testName}`,
      method: feature.method,
      level: feature.level,
      sources: feature.sources,
      comparisons: [],
      packages: feature.packages,
      passed: true,
      test: `${fileName()}: ${testName}`,
      ...(cards.length ? { cards } : {}),
      ...(where ? { runtime: where } : {}),
    };
    checks.set(key, check);
  }
  return check ?? null;
}

/** Start (or continue) the check of an example; until against(), comparisons count as "runs". */
export function example(
  id: string,
  meta: { title: string; method: string; packages: string[]; definition?: unknown },
): Check {
  const key = `example:${id}`;
  const test = `${fileName()}: ${expect.getState().currentTestName ?? ''}`;
  let check = checks.get(key);
  if (!check) {
    const cards = exampleCards(id, meta.definition),
      where = runtime();
    check = {
      id,
      subject: 'example',
      title: meta.title,
      method: meta.method,
      level: 'runs',
      sources: [],
      comparisons: [],
      packages: [...meta.packages],
      passed: true,
      test,
      ...(meta.definition !== undefined ? { definition: definitionHash(meta.definition) } : {}),
      ...(cards.length ? { cards } : {}),
      ...(where ? { runtime: where } : {}),
    };
    checks.set(key, check);
  } else {
    for (const p of meta.packages) if (!check.packages.includes(p)) check.packages.push(p);
    if (!check.test.includes(test)) check.test += `; ${test}`;
  }
  current.example = check;
  current.source = null;
  current.touched.add(check);
  return check;
}

/**
 * Go back to an example this file already started, so a test that runs several examples before comparing them
 * records each comparison under the example it measures; its sources are given again with against().
 */
export function resume(id: string): Check {
  const check = checks.get(`example:${id}`);
  if (!check) throw new Error(`resume(${id}) before example()`);
  current.example = check;
  current.source = null;
  current.touched.add(check);
  return check;
}

const RANK: Record<EvidenceLevel, number> = {
  published: 0,
  native: 1,
  'same-r': 2,
  recovery: 3,
  runs: 4,
};

/** The source the next comparisons are made against. */
export function against(source: EvidenceSource & { level: EvidenceLevel }) {
  const check = current.example;
  if (!check) throw new Error('against() before example()');
  if (!check.sources.some((s) => s.label === source.label)) check.sources.push(source);
  current.source = source.label;
}

/** Record one comparison under the current example, or else the current test's feature check (setup.ts calls this for toBeCloseTo). */
export function recordComparison(
  quantity: string,
  value: number | string,
  reference: number | string,
  tolerance: number,
  passed: boolean,
  monteCarlo = false,
) {
  const flag = monteCarlo ? { monteCarlo: true as const } : {};
  const check = current.example;
  if (!check) {
    const f = featureCheck();
    if (f) {
      f.comparisons.push({ quantity, value, reference, tolerance, ...flag });
      if (!passed) f.passed = false;
    }
    return;
  }
  const label = current.source;
  const comparison: Comparison = {
    quantity,
    value,
    reference,
    tolerance,
    ...(label ? { source: label } : {}),
    ...flag,
  };
  check.comparisons.push(comparison);
  if (!passed) check.passed = false;
  const src = label ? check.sources.find((s) => s.label === label) : undefined;
  // (a published or native source raises the level only with an estimated quantity: one count or df does not)
  const grades =
    !!src?.level && (!ESTIMATE_LEVELS.includes(src.level) || isEstimateComparison(comparison));
  if (src?.level && grades && RANK[src.level] < RANK[check.level]) check.level = src.level;
}

/**
 * A test of a validated feature file that compares with a printed source (a book's table, a paper's output) names
 * it: the test's check lists the source and counts as published evidence, whatever the file's own level (a native
 * file compares with desktop R; one of its tests may also reproduce a book). Call it in the test, before or after
 * its comparisons; it records nothing outside an evidence run.
 */
export function cite(source: EvidenceSource) {
  const refused = citeRefusal(fileName(), current.example !== null);
  if (refused) throw new Error(refused);
  citeCheck(featureCheck(), source);
}

/**
 * Why cite() would drop a citation in this test file, or null. cite() writes to the test's feature check: an
 * example's test records an example check instead, a file with no entry in features.ts records none, and neither does
 * a file whose entry only says its examples are checked ('examples'). In each the citation was dropped without a word.
 */
export function citeRefusal(file: string, inExample: boolean): string | null {
  if (inExample)
    return 'cite() in an example’s test: give the published source with against({ label, level: "published", url })';
  const feature = FEATURES[file];
  if (!feature)
    return `cite(): ${file} has no entry in src/validation/features.ts to record the citation under`;
  if (typeof feature === 'string')
    return `cite(): ${file} records only its examples (features.ts: '${feature}'), so the citation has no check to go on: put the test in a file with a feature entry`;
  return null;
}

/** cite() on a given check (exported for its unit test). */
export function citeCheck(check: Check | null, source: EvidenceSource) {
  if (!check) return;
  if (!check.sources.some((s) => s.label === source.label))
    check.sources = [...check.sources, { ...source, level: 'published' }];
  check.level = 'published';
}

/** An exact comparison (counts, df, labels), asserted and recorded. */
export function same(quantity: string, got: number | string, want: number | string) {
  recordComparison(quantity, got, want, 0, got === want);
  expect(got, quantity).toBe(want);
}

/** The browser self-check's digest of the current example's result (digest.ts). */
export function recordDigest(d: Record<string, number>) {
  if (current.example) current.example.digest = d;
}

/**
 * |got − want| ≤ tolerance, asserted and recorded. `monteCarlo`: the tolerance is the Monte Carlo error of random
 * draws on both sides (Comparison.monteCarlo), shown as such.
 */
export function near(
  quantity: string,
  got: number,
  want: number,
  tolerance: number,
  options: { monteCarlo?: boolean } = {},
) {
  // A difference exactly at the tolerance passes even where floating point puts it a hair above
  // (.83 − .88 is 0.05000000000000004).
  const bound = tolerance + 1e-12 * Math.max(1, Math.abs(want));
  recordComparison(
    quantity,
    got,
    want,
    tolerance,
    Math.abs(got - want) <= bound,
    !!options.monteCarlo,
  );
  expect(Math.abs(got - want), `${quantity}: |${got} − ${want}|`).toBeLessThanOrEqual(bound);
}

/** The run's own check: no unexpected R warnings or notes (the "runs" evidence every example has). */
export function cleanRun(unexpected: number) {
  const source = current.source;
  current.source = null;
  same('unexpected R warnings and notes', unexpected, 0);
  current.source = source;
}
