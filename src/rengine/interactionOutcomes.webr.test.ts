// One interaction moderating paths to two outcomes (EXPE × QUAL on → SAT and → LOY): one term with a path to each,
// in seminr, cSEM and lavaan as in the built-in engines. Each package built one term per moderation, which seminr
// and cSEM refused or mislabelled and lavaan fitted with its product indicators twice (a singular matrix).
// seminr's two-stage term and lavaan's product indicators equal the built-in PLS and CB-SEM engines; cSEM's
// products of construct scores are checked for their structure, and its bootstrap for the term's two paths. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb, type CbResult } from '../engine/cbsem';
import { parseCsv } from '../engine/dataset';
import { estimatePls } from '../engine/pls';
import { DEFAULT_OPTIONS, type ModelSpec } from '../engine/types';
import { bootstrapR } from './analyses';
import { estimateCbLavaan } from './lavaan';
import { estimatePlsR } from './pls';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const mobi = parseCsv(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'mobi.csv'), 'utf8'),
).dataset;
const K = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
});
const spec: ModelSpec = {
  constructs: [
    K('EXPE', ['CUEX1', 'CUEX2', 'CUEX3']),
    K('QUAL', ['PERQ1', 'PERQ2', 'PERQ3']),
    K('SAT', ['CUSA1', 'CUSA2', 'CUSA3']),
    K('LOY', ['CUSL1', 'CUSL2', 'CUSL3']),
  ],
  paths: [
    ['EXPE', 'SAT'],
    ['QUAL', 'SAT'],
    ['EXPE', 'LOY'],
    ['QUAL', 'LOY'],
    ['SAT', 'LOY'],
  ].map(([from, to]) => ({ from, to })),
  moderations: [
    { from: 'EXPE', moderator: 'QUAL', to: 'SAT' },
    { from: 'EXPE', moderator: 'QUAL', to: 'LOY' },
  ],
};
const TERM = 'EXPE × QUAL';
const at = (r: { constructs: string[] }, name: string) => r.constructs.indexOf(name);
const coef = (r: { constructs: string[]; pathCoef: number[][] }, from: string, to: string) =>
  r.pathCoef[at(r, from)][at(r, to)];

/** One term construct, with a path to each outcome, and each moderation pointing at it. */
function oneTerm(r: {
  constructs: string[];
  hasPath: boolean[][];
  moderations?: { to: string; construct: number }[];
}) {
  expect(r.constructs.filter((c) => c === TERM)).toHaveLength(1);
  expect(r.hasPath[at(r, TERM)][at(r, 'SAT')]).toBe(true);
  expect(r.hasPath[at(r, TERM)][at(r, 'LOY')]).toBe(true);
  expect(r.moderations?.map((m) => [m.to, m.construct])).toEqual([
    ['SAT', at(r, TERM)],
    ['LOY', at(r, TERM)],
  ]);
}

describe('one interaction on paths to two outcomes', () => {
  it('seminr: one interaction_term, equal to the built-in engine', async () => {
    const r = await estimatePlsR(mobi, spec, DEFAULT_OPTIONS, 'seminr');
    oneTerm(r);
    const own = estimatePls(mobi, spec);
    for (const [from, to] of [
      [TERM, 'SAT'],
      [TERM, 'LOY'],
      ['EXPE', 'SAT'],
      ['SAT', 'LOY'],
    ])
      expect(coef(r, from, to), `${from} → ${to}`).toBeCloseTo(coef(own, from, to), 5);
  }, 600_000);

  it('cSEM bootstrap: the term’s path to each outcome under its own key', async () => {
    const r = await bootstrapR(
      mobi,
      spec,
      {
        kind: 'plsBoot',
        pkg: 'cSEM',
        options: DEFAULT_OPTIONS,
        boot: { samples: 20, seed: 3, confidence: 0.95 },
      },
      () => 'x',
    );
    const keys = r.stats.map((x) => x.key);
    expect(keys).toContain(`path:${TERM}:SAT`);
    expect(keys).toContain(`path:${TERM}:LOY`);
  }, 600_000);

  it('cSEM: the term in both equations', async () => {
    const r = await estimatePlsR(mobi, spec, DEFAULT_OPTIONS, 'cSEM');
    oneTerm(r);
    expect(Number.isFinite(coef(r, TERM, 'SAT'))).toBe(true);
    expect(Number.isFinite(coef(r, TERM, 'LOY'))).toBe(true);
  }, 600_000);

  it('lavaan: one interaction factor, equal to the built-in engine', async () => {
    const r = await estimateCbLavaan(mobi, spec, 'casewise', 'ML');
    oneTerm(r);
    const own = estimateCb(mobi, spec, 'casewise', 'ML');
    for (const to of ['SAT', 'LOY']) {
      const e = (x: CbResult) =>
        x.estimates.find((q) => q.op === '~' && q.lhs === to && q.rhs === TERM)!;
      expect(e(r).est, to).toBeCloseTo(e(own).est, 3);
    }
    expect(r.fit.df).toBe(own.fit.df);
  }, 600_000);
});
