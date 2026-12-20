// The built-in CB-SEM engine's identification and sample-size options against lavaan
// (__fixtures__/cbConventions/reference.json, scripts/validation/cb_conventions.R), on the covariance matrix of
// Bollen's political democracy data: factors scaled by their variance (lavaan's NA* and F ~~ 1*F, an endogenous
// factor's residual variance), the Wishart likelihood (N − 1) and a matrix fitted as given with N.

import { describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from './types';
import { estimateCb, type CbResult } from './cbsem';
import ref from './__fixtures__/cbConventions/reference.json';

const data: Dataset = { names: ref.names, cols: [], moments: { S: ref.S, n: ref.n } };
const model = (scaling?: 'variance' | 'effects'): ModelSpec => ({
  constructs: [
    {
      name: 'ind60',
      type: 'factor',
      mode: 'A',
      indicators: ['x1', 'x2', 'x3'],
      ...(scaling ? { scaling } : {}),
    },
    {
      name: 'dem60',
      type: 'factor',
      mode: 'A',
      indicators: ['y1', 'y2', 'y3', 'y4'],
      ...(scaling ? { scaling } : {}),
    },
  ],
  paths: [{ from: 'ind60', to: 'dem60' }],
});

type Ref = (typeof ref)['unitVariance'];
const KEYS = [
  'chisq',
  'df',
  'pvalue',
  'cfi',
  'tli',
  'rmsea',
  'rmseaLow',
  'rmseaHigh',
  'srmr',
  'rmr',
  'logl',
  'aic',
  'bic',
] as const;
const LAVAAN_KEY: Record<(typeof KEYS)[number], keyof Ref['fit']> = {
  chisq: 'chisq',
  df: 'df',
  pvalue: 'pvalue',
  cfi: 'cfi',
  tli: 'tli',
  rmsea: 'rmsea',
  rmseaLow: 'rmsea.ci.lower',
  rmseaHigh: 'rmsea.ci.upper',
  srmr: 'srmr',
  rmr: 'rmr',
  logl: 'logl',
  aic: 'aic',
  bic: 'bic',
};
const matches = (r: CbResult, l: Ref) => {
  expect(r.converged).toBe(true);
  expect(r.n).toBe(ref.n);
  expect(r.fit.baselineChisq).toBeCloseTo(l.fit['baseline.chisq'], 4);
  for (const k of KEYS) expect(r.fit[k]!, k).toBeCloseTo(l.fit[LAVAAN_KEY[k]], 4);
  for (const e of l.estimates) {
    const mine = r.estimates.find(
      (x) =>
        x.op === e.op &&
        ((x.lhs === e.lhs && x.rhs === e.rhs) ||
          (x.op === '~~' && x.lhs === e.rhs && x.rhs === e.lhs)),
    );
    const what = `${e.lhs} ${e.op} ${e.rhs}`;
    expect(mine, what).toBeDefined();
    expect(mine!.est, what).toBeCloseTo(e.est, 4);
    expect(mine!.se!, what).toBeCloseTo(e.se, 4);
    expect(mine!.std, what).toBeCloseTo(e.std, 4);
  }
};

describe('the built-in engine’s identification and sample-size options, as lavaan', () => {
  it('scales factors by their variance: every loading free, (residual) variances at 1', () => {
    const r = estimateCb(data, model('variance'));
    matches(r, ref.unitVariance);
    const fixed = r.estimates
      .filter((e) => e.se === null)
      .map((e) => `${e.lhs} ${e.op} ${e.rhs} = ${e.est}`);
    expect(fixed).toEqual(['ind60 ~~ ind60 = 1', 'dem60 ~~ dem60 = 1']);
  });

  it('applies the Wishart likelihood (N − 1)', () => {
    matches(estimateCb(data, { ...model('variance'), likelihood: 'wishart' }), ref.wishart);
  });

  it('fits a covariance matrix as given with N', () => {
    matches(estimateCb(data, { ...model(), sampleCovRescale: false }), ref.asGiven);
  });

  it('estimates a first loading with the scale from another loading held at 1 (markerFree)', () => {
    const spec = model();
    spec.constructs[0] = { ...spec.constructs[0], markerFree: true, fixedLoadings: { x2: 1 } };
    spec.constructs[1] = { ...spec.constructs[1], markerFree: true, fixedLoadings: { y2: 1 } };
    const r = estimateCb(data, spec);
    matches(r, ref.markerFree);
    const fixed = r.estimates.filter((e) => e.se === null).map((e) => `${e.lhs} ${e.op} ${e.rhs}`);
    expect(fixed).toEqual(['ind60 =~ x2', 'dem60 =~ y2']);
    // (without a held loading the factor has no scale)
    const bare = model();
    bare.constructs[0] = { ...bare.constructs[0], markerFree: true };
    expect(() => estimateCb(data, bare)).toThrow(/hold another loading at a value/);
  });

  it('gives robust ML’s fit as Mplus prints it (MLR): RMSEA interval from the scaled χ², Mplus’s SRMR', () => {
    const raw: Dataset = { names: ref.names, cols: ref.raw.map((c) => Float64Array.from(c)) };
    const plain = estimateCb(raw, model(), 'casewise', 'MLR');
    const mplus = estimateCb(raw, { ...model(), mimic: 'Mplus' }, 'casewise', 'MLR');
    const l = ref.mlrMplus;
    expect(mplus.fit.chisqScaled!).toBeCloseTo(l['chisq.scaled'], 3);
    expect(mplus.fit.rmseaScaled!).toBeCloseTo(l['rmsea.scaled'], 4);
    expect(mplus.fit.rmseaScaledLow!).toBeCloseTo(l['rmsea.ci.lower.scaled'], 4);
    expect(mplus.fit.rmseaScaledHigh!).toBeCloseTo(l['rmsea.ci.upper.scaled'], 4);
    expect(mplus.fit.rmseaScaledP!).toBeCloseTo(l['rmsea.pvalue.scaled'], 4);
    // Mplus's SRMR (correlation residuals; the saturated means' zero residuals counted), not Bentler's
    expect(mplus.fit.srmr).toBeCloseTo(l.srmr, 5);
    expect(plain.fit.srmr).toBeCloseTo(ref.mlr.srmr_bentler, 5);
    expect(Math.abs(plain.fit.srmr - mplus.fit.srmr)).toBeGreaterThan(0.004);
    // without the option the engine gives no scaled interval (lavaan's own robust one is not computed here)
    expect(plain.fit.rmseaScaledLow).toBeUndefined();
  });

  it('refuses what it does not estimate: effects coding, the conventions with other estimators or raw data', () => {
    expect(() => estimateCb(data, model('effects'))).toThrow(
      /Effects coding is estimated by lavaan/,
    );
    expect(() =>
      estimateCb(data, { ...model(), likelihood: 'wishart' }, 'casewise', 'GLS'),
    ).toThrow(/Wishart likelihood and an unrescaled covariance matrix with ML/);
    const raw: Dataset = {
      names: ['a', 'b', 'c'],
      cols: [
        Float64Array.from([1, 2, 3, 4, 5, 6]),
        Float64Array.from([2, 1, 4, 3, 6, 5]),
        Float64Array.from([1, 3, 2, 5, 4, 7]),
      ],
    };
    const one: ModelSpec = {
      constructs: [{ name: 'f', type: 'factor', mode: 'A', indicators: ['a', 'b', 'c'] }],
      paths: [],
      sampleCovRescale: false,
    };
    expect(() => estimateCb(raw, one)).toThrow(/applies to covariance-matrix input/);
  });
});
