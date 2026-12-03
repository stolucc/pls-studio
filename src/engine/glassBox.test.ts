// The glass box (glassBox.ts) shows the numbers the CB-SEM results report, step by step: each step is recomputed here
// from the steps before it, and the end points are the engine's own results (which cbsem.test.ts compares with
// lavaan). The model is the mobi satisfaction model with a correlated error.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './dataset';
import { explainEntry, glassBox, glassBoxBlocked } from './glassBox';
import { cholesky, invert, logDetPD, type Mat } from './linalg';
import type { ModelSpec } from './types';

const data = parseCsv(readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8')).dataset;
const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const factor = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
});
const spec: ModelSpec = {
  constructs: [
    factor('Image', items('IMAG', 4)),
    factor('Quality', items('PERQ', 3)),
    factor('Satisfaction', items('CUSA', 3)),
  ],
  paths: [
    { from: 'Image', to: 'Satisfaction' },
    { from: 'Quality', to: 'Satisfaction' },
  ],
  covariances: [{ kind: 'indicator', a: 'IMAG1', b: 'IMAG2' }],
};

const mul = (a: Mat, b: Mat): Mat =>
  a.map((r) => b[0].map((_, j) => r.reduce((s, v, q) => s + v * b[q][j], 0)));
const tp = (a: Mat): Mat => a[0].map((_, j) => a.map((r) => r[j]));
const values = (m: { cells: { value: number }[][] }) => m.cells.map((r) => r.map((c) => c.value));

describe('the glass box of an ML fit', () => {
  const g = glassBox(data, spec, 'casewise');

  it('counts the moments, parameters and degrees of freedom as the results do', () => {
    expect(g.p).toBe(10);
    expect(g.moments).toBe(55);
    // 7 free loadings, 2 paths, 1 exogenous covariance, 2 factor variances and 1 disturbance, 10 error variances, 1 error covariance
    expect(g.t).toBe(24);
    expect(g.df).toBe(31);
    expect(g.df).toBe(g.result.fit.df);
  });

  it('marks each matrix entry free or fixed: markers at 1, the free ones numbered as the parameter list', () => {
    const L = g.matrices.Lambda;
    expect(L.cells[0][0]).toEqual({ value: 1, free: null });
    expect(L.cells[1][0].free).not.toBeNull();
    expect(L.cells[0][1]).toEqual({ value: 0, free: null });
    g.params.forEach((q, a) => {
      const where = Object.values(g.matrices).some((m) =>
        m.cells.some((r) => r.some((c) => c.free === a && c.value === q.est)),
      );
      expect(where, q.symbol).toBe(true);
    });
    expect(g.params.map((q) => q.symbol)).toContain('θ₁₂');
    expect(g.params.find((q) => q.symbol === 'β₃₁')?.label).toBe('Satisfaction ← Image');
  });

  it('builds Σ(θ) = Λ(I − B)⁻¹Ψ(I − B)⁻ᵀΛᵀ + Θ from the matrices it shows, and S − Σ as the residuals', () => {
    const L = values(g.matrices.Lambda);
    const B = values(g.matrices.B);
    const IBinv = invert(B.map((r, i) => r.map((v, j) => (i === j ? 1 : 0) - v)));
    const inner = mul(mul(IBinv, values(g.matrices.Psi)), tp(IBinv));
    const Sigma = mul(mul(L, inner), tp(L)).map((r, i) =>
      r.map((v, j) => v + values(g.matrices.Theta)[i][j]),
    );
    Sigma.forEach((r, i) => r.forEach((v, j) => expect(v).toBeCloseTo(g.Sigma[i][j], 10)));
    g.residual.forEach((r, i) =>
      r.forEach((v, j) => expect(v).toBeCloseTo(g.S[i][j] - g.Sigma[i][j], 12)),
    );
  });

  it('gives the factors’ implied covariances, (I − B)⁻¹Ψ(I − B)⁻ᵀ, and builds every Σ̂ entry from them term by term', () => {
    const B = values(g.matrices.B);
    const IBinv = invert(B.map((r, i) => r.map((v, j) => (i === j ? 1 : 0) - v)));
    const C = mul(mul(IBinv, values(g.matrices.Psi)), tp(IBinv));
    C.forEach((r, i) => r.forEach((v, j) => expect(g.factorCov[i][j]).toBeCloseTo(v, 12)));
    // Image and Quality are exogenous: their covariances are Ψ's own
    expect(g.factorCov[0][1]).toBeCloseTo(values(g.matrices.Psi)[0][1], 12);
    for (let i = 0; i < g.p; i++)
      for (let j = 0; j < g.p; j++) {
        const e = explainEntry(g, i, j);
        const sum = e.terms.reduce((a, t) => a + t.value, 0) + e.error;
        expect(sum).toBeCloseTo(g.Sigma[i][j], 10);
        expect(e.residual).toBeCloseTo(e.sample - e.implied, 12);
      }
    // IMAG1 and CUSA1 (both markers) load on one factor each: one term, Cov(Image, Satisfaction)
    const e = explainEntry(g, 0, 7);
    expect(e.terms).toHaveLength(1);
    expect(e.terms[0].value).toBeCloseTo(g.factorCov[0][2], 12);
    // IMAG1 with IMAG2: the same factor, and their errors covary
    expect(explainEntry(g, 0, 1).error).not.toBe(0);
  });

  it('adds up F_ML term by term, and N·F_ML, RMSEA, CFI and TLI are the results’ own', () => {
    const f = g.fml;
    expect(f.logDetSigma).toBeCloseTo(logDetPD(cholesky(g.Sigma)!), 10);
    expect(f.logDetSigma + f.trace - f.logDetS - f.p).toBeCloseTo(f.F, 12);
    expect(g.chisq).toBeCloseTo(g.n * f.F, 10);
    expect(g.chisq).toBeCloseTo(g.result.fit.chisq, 8);
    expect(g.pValue).toBeCloseTo(g.result.fit.pvalue, 8);
    expect(g.rmsea).toBeCloseTo(g.result.fit.rmsea, 10);
    expect(g.cfi).toBeCloseTo(g.result.fit.cfi, 10);
    expect(g.tli).toBeCloseTo(g.result.fit.tli, 10);
  });

  it('records the Fisher-scoring iterations from the starting values down to the minimum', () => {
    expect(g.converged).toBe(true);
    expect(g.trace.length).toBeGreaterThan(2);
    expect(g.trace[0].theta).toEqual(g.params.map((q) => q.start));
    for (let i = 1; i < g.trace.length; i++)
      expect(g.trace[i].F).toBeLessThanOrEqual(g.trace[i - 1].F + 1e-12);
    expect(g.trace[g.trace.length - 1].F).toBeCloseTo(g.fml.F, 12);
    expect(g.trace[g.trace.length - 1].step).toBeNull();
  });

  it('takes the standard errors from the inverse information matrix over N, as the results report them', () => {
    const se = g.result.estimates.filter((e) => e.se !== null).map((e) => e.se!);
    for (const q of g.params) {
      expect(q.se).not.toBeNull();
      // (every free parameter's SE is among the results' SEs, to 8 decimals)
      expect(
        se.some((s) => Math.abs(s - q.se!) < 1e-8),
        q.symbol,
      ).toBe(true);
    }
    expect(g.cov![0][0]).toBeCloseTo(invert(g.information)[0][0] / g.n, 12);
  });

  it('says when it cannot be shown', () => {
    expect(glassBoxBlocked('MLR', spec)).toMatch(/maximum likelihood/);
    expect(
      glassBoxBlocked('ML', {
        ...spec,
        moderations: [{ id: 'm', from: 'Image', moderator: 'Quality', to: 'Satisfaction' }],
      } as never),
    ).toMatch(/latent interactions/);
    expect(glassBoxBlocked('ML', spec)).toBeNull();
  });
});
