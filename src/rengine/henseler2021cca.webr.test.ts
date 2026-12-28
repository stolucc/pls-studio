// Henseler, J. (2021), Composite-Based Structural Equation Modeling (Guilford), ch. 8 tutorial (pp. 192-201):
// confirmatory composite analysis of Benitez, Ray & Henseler's (2018) IT infrastructure flexibility data (100 firms,
// 16 items; the data ship with cSEM as ITFlex). Four emergent variables, all freely correlated.
//
// - Table 8.5 prints the weights ADANCO 2.3.1 gives (PLS, Mode A for every composite).
// - Section 8.6.2 prints cSEM's MAXVAR estimates (Kettenring 1971; dominant indicators ITCOMP1, ITCONN1, MOD1,
//   ITPSF1): the weights and loadings, the degrees of freedom (78) and the test statistics of testOMF()
//   (dG 0.2762 in base-10 logarithms, SRMR 0.0651, dL 0.5763). Its bootstrap critical values depend on an unprinted
//   seed and are not compared.
//
// The app's confirmatory composite analysis card reproduces both. Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec, PlsOptions } from '../engine/types';
import { near } from '../validation/record';
import { rCall } from './bridge';
import { ccaR } from './plsx';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

async function itflex(): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'cSEM', name: 'ITFlex', na: [] },
    'cSEM',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

const items = (p: string) => [1, 2, 3, 4].map((i) => `${p}${i}`);
const BLOCKS: [string, string][] = [
  ['ITComp', 'ITCOMP'],
  ['Modul', 'MOD'],
  ['ITConn', 'ITCONN'],
  ['ITPers', 'ITPSF'],
];
const model = (mode: 'A' | 'B', dominant: boolean): ModelSpec => ({
  constructs: BLOCKS.map(([name, p]) => ({
    name,
    type: 'composite' as const,
    mode,
    indicators: items(p),
    ...(dominant ? { dominant: `${p}1` } : {}),
  })),
  // CCA ignores the structural model in the weights (saturated); the card needs some paths to draw a model.
  paths: [
    { from: 'ITComp', to: 'ITPers' },
    { from: 'Modul', to: 'ITPers' },
    { from: 'ITConn', to: 'ITPers' },
  ],
});
const OPTIONS: PlsOptions = {
  scheme: 'factor',
  consistent: false,
  missing: 'casewise',
  tolerance: 1e-6,
  maxIter: 300,
  dG: 'log10',
};
const CFG = { samples: 40, seed: 1234, alpha: 0.05 };

/** Printed to four decimals. */
const TOL = 5e-5;

describe('Henseler (2021), ch. 8: confirmatory composite analysis of IT infrastructure flexibility', () => {
  let data: Dataset;
  beforeAll(async () => {
    data = await itflex();
  }, 600_000);

  it('Table 8.5: ADANCO’s weights (PLS, Mode A)', async () => {
    const r = await ccaR(data, model('A', false), OPTIONS, CFG);
    const book: Record<string, number> = {
      ITCOMP1: 0.2705,
      ITCOMP2: 0.2869,
      ITCOMP3: 0.4056,
      ITCOMP4: 0.323,
      ITCONN1: 0.2236,
      ITCONN2: 0.3548,
      ITCONN3: 0.4227,
      ITCONN4: 0.3475,
      MOD1: 0.2991,
      MOD2: 0.3551,
      MOD3: 0.3444,
      MOD4: 0.3435,
      ITPSF1: 0.3487,
      ITPSF2: 0.2974,
      ITPSF3: 0.3631,
      ITPSF4: 0.3317,
    };
    expect(r.weights).toHaveLength(16);
    for (const w of r.weights) near(`ADANCO weight ${w.indicator}`, w.est, book[w.indicator], TOL);
  }, 900_000);

  it('section 8.6.2: cSEM’s MAXVAR weights, loadings and test statistics', async () => {
    const r = await ccaR(data, model('B', true), { ...OPTIONS, approach: 'MAXVAR' }, CFG);
    const weights: Record<string, number> = {
      ITCOMP1: 0.2798,
      ITCOMP2: -0.1123,
      ITCOMP3: 0.7449,
      ITCOMP4: 0.2891,
      MOD1: 0.1739,
      MOD2: 0.4265,
      MOD3: 0.2181,
      MOD4: 0.522,
      ITCONN1: 0.1321,
      ITCONN2: 0.1986,
      ITCONN3: 0.6056,
      ITCONN4: 0.3486,
      ITPSF1: 0.4565,
      ITPSF2: 0.1953,
      ITPSF3: 0.5127,
      ITPSF4: 0.1527,
    };
    const loadings: Record<string, number> = {
      ITCOMP1: 0.6048,
      ITCOMP2: 0.5964,
      ITCOMP3: 0.9272,
      ITCOMP4: 0.7164,
      MOD1: 0.6137,
      MOD2: 0.7714,
      MOD3: 0.7599,
      MOD4: 0.7636,
      ITCONN1: 0.4205,
      ITCONN2: 0.6899,
      ITCONN3: 0.91,
      ITCONN4: 0.7354,
      ITPSF1: 0.7956,
      ITPSF2: 0.6493,
      ITPSF3: 0.7974,
      ITPSF4: 0.6628,
    };
    expect(r.weights).toHaveLength(16);
    for (const w of r.weights)
      near(`MAXVAR weight ${w.indicator}`, w.est, weights[w.indicator], TOL);
    expect(r.loadings).toHaveLength(16);
    for (const l of r.loadings)
      near(`MAXVAR loading ${l.indicator}`, l.est, loadings[l.indicator], TOL);
    const fit = Object.fromEntries(r.fit.map((f) => [f.measure, f.statistic]));
    near('dG (base 10)', fit.dG, 0.2762, TOL);
    near('SRMR', fit.SRMR, 0.0651, TOL);
    near('dL', fit.dL, 0.5763, TOL);
  }, 900_000);
});
