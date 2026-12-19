// A single-group model on several groups' covariance matrices: the built-in engine fits the pooled within-group
// matrix with N − G degrees of freedom (Muthén 1994), as lavaan does with likelihood = "wishart" and
// sample.nobs = N − G + 1 (the reference in __fixtures__/pooledWithin, scripts/validation/pooled_within.R), and reports the real N with a note.

import { describe, expect, it } from 'vitest';
import { pooledGroups } from '../data/moments';
import { estimateCb } from './cbsem';
import { data, LAVAAN, LAVAAN_FIT, NOTE, spec } from './__fixtures__/pooledWithin/fixture';

describe('a pooled within-group matrix (N − G, Wishart likelihood)', () => {
  const r = estimateCb(data, spec);

  it('counts the groups', () => {
    expect(pooledGroups(data.moments)).toBe(4);
    expect(pooledGroups({ S: [[1]], n: 10 })).toBe(0);
  });

  it('reports the real N and says how the degrees of freedom were used', () => {
    expect(r.n).toBe(180);
    expect(r.notes).toContain(NOTE);
  });

  it('gives lavaan’s χ² and fit indices', () => {
    expect(r.fit.chisq).toBeCloseTo(LAVAAN_FIT.chisq, 4);
    expect(r.fit.df).toBe(LAVAAN_FIT.df);
    expect(r.fit.cfi).toBeCloseTo(LAVAAN_FIT.cfi, 5);
    expect(r.fit.tli).toBeCloseTo(LAVAAN_FIT.tli, 5);
    expect(r.fit.rmsea).toBeCloseTo(LAVAAN_FIT.rmsea, 5);
    expect(r.fit.srmr).toBeCloseTo(LAVAAN_FIT.srmr, 5);
    // (log-likelihood, AIC and BIC with lavaan's sample.nobs, N − G + 1)
    expect(r.fit.logl).toBeCloseTo(LAVAAN_FIT.logl, 3);
    expect(r.fit.aic).toBeCloseTo(LAVAAN_FIT.aic, 3);
    expect(r.fit.bic).toBeCloseTo(LAVAAN_FIT.bic, 3);
  });

  it('gives lavaan’s estimates and standard errors', () => {
    for (const [lhs, op, rhs, est, se] of LAVAAN) {
      const e = r.estimates.find((x) => x.lhs === lhs && x.op === op && x.rhs === rhs)!;
      expect(e.est, `${lhs} ${op} ${rhs}`).toBeCloseTo(est, 4);
      expect(e.se!, `${lhs} ${op} ${rhs}`).toBeCloseTo(se, 4);
    }
  });
});
