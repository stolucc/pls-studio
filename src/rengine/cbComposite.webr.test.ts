// Composites (emergent variables) in CB-SEM (lavaan <~) in webR equal lavaan in
// desktop R (scripts/validation/cb_composite.R): weights, composite loadings,
// paths and fit, with ML and with FIML. Run with npm run test:webr.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { toSpec, type ModelState } from '../model/project';
import { bootstrapR } from './analyses';
import { rCall } from './bridge';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'cb_composite.json'), 'utf8'),
);
const C = (id: string, inds: string[], type: 'factor' | 'composite' = 'factor') => ({
  id,
  name: id,
  type,
  mode: type === 'composite' ? ('B' as const) : ('A' as const),
  indicators: inds,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [
    C('visual', ['x1', 'x2', 'x3'], 'composite'),
    C('textual', ['x4', 'x5', 'x6']),
    C('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [
    { id: 'p1', from: 'visual', to: 'speed' },
    { id: 'p2', from: 'textual', to: 'speed' },
  ],
  moderations: [],
  correlations: [{ id: 'k', kind: 'construct', a: 'visual', b: 'textual' }],
};

type R = Awaited<ReturnType<typeof estimateCbLavaan>>;
const check = (r: R, want: typeof ref.ml) => {
  for (const x of ['x1', 'x2', 'x3']) {
    const w = r.estimates.find((e) => e.op === '<~' && e.lhs === 'visual' && e.rhs === x)!;
    expect(w.kind).toBe(x === 'x1' ? 'fixed-weight' : 'weight');
    expect(w.est).toBeCloseTo(want.weights[x], 6);
    expect(w.std).toBeCloseTo(want.weightStd[x], 6);
    if (x !== 'x1') expect(w.se!).toBeCloseTo(want.weightSe[x], 6);
    expect(r.stdLoadings[r.indicators.findIndex((i) => i.name === x)]).toBeCloseTo(
      want.loadings[x],
      6,
    );
    expect(r.r2Indicators[r.indicators.findIndex((i) => i.name === x)]).toBeNaN();
  }
  for (const x of ['visual', 'textual']) {
    const e = r.estimates.find((q) => q.op === '~' && q.lhs === 'speed' && q.rhs === x)!;
    expect(e.est).toBeCloseTo(want.paths[x], 6);
    expect(e.se!).toBeCloseTo(want.pathSe[x], 6);
  }
  expect(r.fit.chisq).toBeCloseTo(want.chisq, 4);
  expect(r.fit.df).toBe(want.df);
  // Not for composites: CR/AVE, ω (compRelSEM misreads models with composites) and HTMT.
  expect(r.reliability[0].cr).toBeFalsy();
  expect(r.reliability[1].cr).toBeGreaterThan(0);
  expect(r.reliability[1].omega).toBeFalsy();
  expect(r.htmt[0][1] ?? NaN).toBeNaN();
  expect(r.htmt[1][2]).toBeGreaterThan(0);
};

describe('composites in CB-SEM (lavaan)', () => {
  it('HolzingerSwineford1939: visual a composite of x1-x3; ML, and FIML with missing values', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
      'lavaan',
    );
    const data: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const ml = await estimateCbLavaan(data, toSpec(model), 'casewise', 'ML');
    check(ml, ref.ml);
    // lavaan computes no modification indices with composites: the reason is passed on, not shown as "none reach 3.84".
    expect(ml.modindices).toEqual([]);
    expect(ml.modindicesError).toMatch(/not available for models with composites/);

    const cols = data.cols.map((c) => Float64Array.from(c));
    for (const [x, rows] of Object.entries(ref.missing as Record<string, number[]>))
      for (const r of rows) cols[data.names.indexOf(x)][r - 1] = NaN;
    check(
      await estimateCbLavaan({ names: data.names, cols }, toSpec(model), 'fiml', 'ML'),
      ref.fiml,
    );

    // The bootstrap resamples the composite weights too (standardised, as the other statistics).
    const boot = await bootstrapR(
      data,
      toSpec(model),
      {
        kind: 'cbBoot',
        estimator: 'ML',
        missing: 'casewise',
        boot: { samples: 30, seed: 7, confidence: 0.95 },
        interaction: 'product',
      },
      () => 'x',
    );
    for (const x of ['x1', 'x2', 'x3']) {
      const s = boot.stats.find((q) => q.key === `weight:${x}`)!;
      expect(s.label).toBe(`${x} → visual`);
      expect(s.original).toBeCloseTo(ref.ml.weightStd[x], 6);
      expect(s.sd).toBeGreaterThan(0);
    }
    expect(boot.failed).toBe(0);

    const script = await cbScriptLavaan(data, toSpec(model), 'casewise', 'ML');
    expect(script).toContain('visual <~ 1*x1 + x2 + x3');
  }, 600_000);

  it('a composite of common factors (one-step approach): equals the direct lavaan call', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
      'lavaan',
    );
    const data: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const hoc: ModelState = {
      constructs: [
        C('visual', ['x1', 'x2', 'x3']),
        C('textual', ['x4', 'x5', 'x6']),
        C('speed', ['x7', 'x8', 'x9']),
        { ...C('ability', [], 'composite'), components: ['visual', 'textual'] },
      ],
      paths: [{ id: 'p1', from: 'ability', to: 'speed' }],
      moderations: [],
      correlations: [],
    };
    const r = await estimateCbLavaan(data, toSpec(hoc), 'casewise', 'ML');
    const want = ref.hoc;
    for (const x of ['visual', 'textual']) {
      // its weights, reported as a composite's (<~), the first fixed at 1 for its scale
      const w = r.estimates.find((e) => e.op === '<~' && e.lhs === 'ability' && e.rhs === x)!;
      expect(w.kind).toBe(x === 'visual' ? 'fixed-weight' : 'weight');
      expect(w.est).toBeCloseTo(want.weights[x], 6);
      expect(w.std).toBeCloseTo(want.weightStd[x], 6);
      if (x !== 'visual') expect(w.se!).toBeCloseTo(want.weightSe[x], 6);
    }
    // the weights are not structural paths
    expect(r.estimates.some((e) => e.op === '~' && e.lhs === 'ability')).toBe(false);
    const p = r.estimates.find((e) => e.op === '~' && e.lhs === 'speed' && e.rhs === 'ability')!;
    expect(p.est).toBeCloseTo(want.path, 6);
    expect(p.se!).toBeCloseTo(want.pathSe, 6);
    expect(p.std).toBeCloseTo(want.pathStd, 6);
    expect(r.fit.chisq).toBeCloseTo(want.chisq, 4);
    expect(r.fit.df).toBe(want.df);
    expect(r.fit.cfi).toBeCloseTo(want.cfi, 6);
    const script = await cbScriptLavaan(data, toSpec(hoc), 'casewise', 'ML');
    expect(script).toContain('ability ~ 1*visual + textual');
    expect(script).toContain('ability ~~ 0*ability');
  }, 600_000);

  // Yu, Schuberth & Henseler (2023), Statistical Analysis and Data Mining 16(4), Table 2: service quality, a composite
  // of five common factors (22 items), predicting satisfaction (one item), 411 customers. The data: SQ.xlsx of
  // compositebasedsem.com/chapter12 (the items recoded 0 to 100), no licence, so kept in .cache. Table 2's χ² 1035.049
  // is not the minimum for these data: the one-step approach and the paper's own refined H-O code (Data S1) both reach
  // 963.359 on the 6-point scale, standardised, or with the items divided by any of 2 to 100. On the 0-100 scale lavaan
  // stops early (967.635, reported as converged), which the Troubleshoot tab's large-scale check points out.
  const SQ = join(DATA_CACHE, 'yu2023', 'sq.csv');
  it.skipIf(!existsSync(SQ))(
    'Yu et al. (2023) service quality: 216 df as Table 2; on the 0-100 scale lavaan stops early, divided by 10 it reaches the minimum',
    async () => {
      const lines = readFileSync(SQ, 'utf8').trim().split('\n');
      const names = lines[0].split(',').map((x) => x.replace(/"/g, ''));
      const rows = lines.slice(1).map((l) => l.split(',').map(Number));
      const data = (k: number): Dataset => ({
        names,
        cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j] / k)),
      });
      const dims: [string, string[]][] = [
        ['TANG', ['a01', 'a02', 'a03', 'a04']],
        ['RELI', ['a05', 'a06', 'a07', 'a08', 'a09']],
        ['RESP', ['a10', 'a11', 'a12', 'a13']],
        ['ASSU', ['a14', 'a15', 'a16', 'a17']],
        ['EMPA', ['a18', 'a19', 'a20', 'a21', 'a22']],
      ];
      const sq: ModelState = {
        constructs: [
          ...dims.map(([id, items]) => C(id, items)),
          // (RESP first: its weight fixed at 1, as in the paper)
          { ...C('SQ', [], 'composite'), components: ['RESP', 'TANG', 'RELI', 'ASSU', 'EMPA'] },
          C('SAT', ['sat']),
        ],
        paths: [{ id: 'p', from: 'SQ', to: 'SAT' }],
        moderations: [],
        correlations: [],
      };
      const raw = await estimateCbLavaan(data(1), toSpec(sq), 'casewise', 'ML');
      expect(raw.fit.df).toBe(216);
      expect(raw.fit.chisq).toBeCloseTo(967.635, 2);
      const scaled = await estimateCbLavaan(data(10), toSpec(sq), 'casewise', 'ML');
      expect(scaled.fit.df).toBe(216);
      expect(scaled.fit.chisq).toBeCloseTo(963.359, 2);
      expect(scaled.fit.cfi).toBeCloseTo(0.907, 3);
      expect(scaled.fit.srmr).toBeCloseTo(0.059, 3);
      const p = scaled.estimates.find((e) => e.op === '~' && e.lhs === 'SAT' && e.rhs === 'SQ')!;
      expect(p.std).toBeCloseTo(0.911, 3);
    },
    600_000,
  );

  // Confirmatory composite analysis, the University of Twente's lavaan tutorial for the Henseler-Ogasawara
  // specification (Schuberth, 2023, Psychological Methods 28(4); https://www.utwente.nl/en/et/dpm/chair/pmr/CCA/
  // tutorialfiles/ccatutoriallavaan.html, printed with lavaan 0.6-20): four emergent variables of four items each
  // (IT-Flex.xlsx, N = 100). The app's composites (lavaan <~) are another specification of the same model, so the fit
  // and every scale-free number must equal the tutorial's: χ²(78) = 130.326, the correlations between the composites
  // (Std.all of their covariances) and ITCOMP's standardised weights (w1std ... w4std). The data have no licence
  // stated, so they are kept in .cache.
  const ITFLEX = join(DATA_CACHE, 'twente2026', 'it_flex.csv');
  it.skipIf(!existsSync(ITFLEX))(
    'Twente CCA tutorial (IT flexibility): χ²(78) 130.326, composite correlations and weights as printed',
    async () => {
      const lines = readFileSync(ITFLEX, 'utf8').trim().split('\n');
      const names = lines[0].split(',').map((x) => x.replace(/"/g, ''));
      const rows = lines.slice(1).map((l) => l.split(',').map(Number));
      const data: Dataset = {
        names,
        cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])),
      };
      const blocks = ['ITCOMP', 'ITCONN', 'MOD', 'ITPSF'];
      const cca: ModelState = {
        constructs: blocks.map((b) =>
          C(
            b,
            [1, 2, 3, 4].map((i) => `${b}${i}`),
            'composite',
          ),
        ),
        paths: [],
        moderations: [],
        // (every pair of composites covaries, as in the tutorial's model)
        correlations: blocks.flatMap((a, i) =>
          blocks.slice(i + 1).map((b) => ({ id: `${a}-${b}`, kind: 'construct' as const, a, b })),
        ),
      };
      const r = await estimateCbLavaan(data, toSpec(cca), 'casewise', 'ML');
      expect(r.fit.chisq).toBeCloseTo(130.326, 3);
      expect(r.fit.df).toBe(78);
      const corr = (a: string, b: string) =>
        r.estimates.find(
          (e) => e.op === '~~' && ((e.lhs === a && e.rhs === b) || (e.lhs === b && e.rhs === a)),
        )!.std!;
      const printed: [string, string, number][] = [
        ['ITCOMP', 'ITCONN', 0.635],
        ['ITCOMP', 'MOD', 0.591],
        ['ITCOMP', 'ITPSF', 0.39],
        ['ITCONN', 'MOD', 0.592],
        ['ITCONN', 'ITPSF', 0.496],
        ['MOD', 'ITPSF', 0.593],
      ];
      for (const [a, b, v] of printed) expect(Math.abs(corr(a, b) - v)).toBeLessThan(0.0006);
      // The standardised weights (w1std ... w4std; printed to three decimals).
      const weights: [string, number][] = [
        ['ITCOMP1', 0.241],
        ['ITCOMP2', 0.019],
        ['ITCOMP3', 0.752],
        ['ITCOMP4', 0.193],
      ];
      for (const [x, v] of weights) {
        const w = r.estimates.find((e) => e.op === '<~' && e.lhs === 'ITCOMP' && e.rhs === x)!;
        expect(Math.abs(w.std! - v)).toBeLessThan(0.0011);
      }
    },
    600_000,
  );

  it('refuses composites in multiple-group models (R-side guard)', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
      'lavaan',
    );
    const data: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    await expect(
      estimateCbLavaan(
        data,
        toSpec({ ...model, multigroup: { column: 'school', invariance: 'configural', free: [] } }),
        'casewise',
        'ML',
      ),
    ).rejects.toThrow(/multiple-group/);
  }, 600_000);
});
