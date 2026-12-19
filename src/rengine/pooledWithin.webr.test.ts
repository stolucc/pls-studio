// A single-group model on several groups' covariance matrices, through the app's R code (lavaan): the pooled
// within-group matrix with likelihood = "wishart" and sample.nobs = N - G + 1, so that χ² and standard errors use
// N − G (Muthén 1994); the result reports the real N, with the same note and values as the built-in engine
// (src/engine/cbPooledWithin.test.ts, the reference in src/engine/__fixtures__/pooledWithin, written by scripts/validation/pooled_within.R).
// Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import { data, LAVAAN, LAVAAN_FIT, NOTE, spec } from '../engine/__fixtures__/pooledWithin/fixture';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

describe('a pooled within-group matrix in lavaan', () => {
  it('fits on N − G and reports the real N, as the built-in engine', async () => {
    const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
    expect(r.n).toBe(180);
    expect(r.notes).toContain(NOTE);
    expect(r.fit.chisq).toBeCloseTo(LAVAAN_FIT.chisq, 6);
    expect(r.fit.df).toBe(LAVAAN_FIT.df);
    for (const k of ['cfi', 'tli', 'rmsea', 'srmr', 'logl', 'aic', 'bic'] as const)
      expect(r.fit[k], k).toBeCloseTo(LAVAAN_FIT[k], 5);
    for (const [lhs, op, rhs, est, se] of LAVAAN) {
      const e = r.estimates.find((x) => x.lhs === lhs && x.op === op && x.rhs === rhs)!;
      expect(e.est, `${lhs} ${op} ${rhs}`).toBeCloseTo(est, 6);
      expect(e.se!, `${lhs} ${op} ${rhs}`).toBeCloseTo(se, 6);
    }
    // the two engines agree
    const b = estimateCb(data, spec);
    expect(b.n).toBe(r.n);
    expect(b.fit.chisq).toBeCloseTo(r.fit.chisq, 4);
  }, 300_000);

  it('says so in the script', async () => {
    const s = await cbScriptLavaan(data, spec, 'casewise', 'ML');
    expect(s).toContain('sample.nobs = N - G + 1');
    expect(s).toContain('likelihood = "wishart"');
    expect(s).toContain("# S pools the G groups' matrices within groups (divisor N - G)");
    expect(s).toContain('N <- 180L\nG <- 4L');
  }, 300_000);

  it('refuses other estimators and the matrix as given', async () => {
    await expect(estimateCbLavaan(data, spec, 'casewise', 'GLS')).rejects.toThrow(
      'A pooled within-group matrix is fitted by ML (N - G degrees of freedom)',
    );
    await expect(
      estimateCbLavaan(data, { ...spec, sampleCovRescale: false }, 'casewise', 'ML'),
    ).rejects.toThrow('not as given with N');
  }, 300_000);
});
