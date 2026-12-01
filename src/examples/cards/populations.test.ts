// Card populations whose builders rescale paths: the R² they promise; the Marsh, Hau & Wen (2004) misspecified
// models: their population fit (Table 1A, estimated population values).

import { describe, expect, it } from 'vitest';
import { rotateToImplied } from '../../engine/bootstrap';
import { estimateCb } from '../../engine/cbsem';
import {
  buildPopulation,
  generateData,
  specFromPopulation,
  type PopulationSpec,
} from '../../engine/population';
import { cholesky, invertPD } from '../../engine/linalg';
import { corStd, standardize } from '../../engine/stats';
import { aguirre2018Population, huBentlerPopulation } from './model';

describe('Aguirre-Urreta & Rönkkö (2018) population', () => {
  it('keeps R² at 3 · .48² whatever the exogenous correlation (.3795 at .3, as in the paper)', () => {
    for (const r of [0, 0.3, 0.5]) {
      const pop = buildPopulation(aguirre2018Population(r) as PopulationSpec);
      const e1 = pop.constructs.indexOf('E1');
      expect(pop.r2[e1]!, `r = ${r}`).toBeCloseTo(0.6912, 3);
    }
    expect(aguirre2018Population(0.3).paths[0].value).toBe(0.3795);
    expect(aguirre2018Population(0).paths[0].value).toBeCloseTo(0.48, 12);
  });
});

describe('Marsh, Hau & Wen (2004) misspecified simple models', () => {
  /** The model's fit to the population covariance matrix itself (a sample of n with exactly that matrix). */
  const populationFit = (fixed: string[], n = 500_000) => {
    const spec = huBentlerPopulation(false, fixed) as PopulationSpec;
    const pop = buildPopulation(spec);
    const d = generateData(pop, n, 7);
    const Z = d.cols.map((c) => standardize(c));
    const R = Z.map((a) => Z.map((b) => corStd(a, b)));
    return estimateCb(
      { names: d.names, cols: rotateToImplied(Z, R, pop.Sigma) },
      specFromPopulation(spec),
    ).fit;
  };

  it('the true model fits exactly; M1 and M2 have the population fit of Table 1A', () => {
    expect(populationFit([]).chisq).toBeLessThan(1e-6);
    const n = 500_000;
    // Table 1A, estimated population values: RNI, TLI, SRMR, Mc and Gamma hat
    const TABLE: [string[], number, number, number, number, number][] = [
      [['F1–F2'], 0.969, 0.963, 0.135, 0.9, 0.973],
      [['F1–F2', 'F1–F3'], 0.958, 0.951, 0.165, 0.867, 0.963],
    ];
    for (const [fixed, rni, tli, srmr, mc, gammaHat] of TABLE) {
      const fit = populationFit(fixed, n);
      const label = fixed.join(', ');
      expect(fit.df, label).toBe(87 + fixed.length);
      expect(Math.abs(fit.cfi - rni), `RNI ${label}`).toBeLessThan(0.0006);
      expect(Math.abs(fit.tli - tli), `TLI ${label}`).toBeLessThan(0.0006);
      expect(Math.abs(fit.srmr - srmr), `SRMR ${label}`).toBeLessThan(0.0006);
      // Mc = exp(−(χ² − df) / 2N) and Gamma hat = p / (p + 2 (χ² − df) / N), p = 15 indicators
      const d = (fit.chisq - fit.df) / n;
      expect(Math.abs(Math.exp(-d / 2) - mc), `Mc ${label}`).toBeLessThan(0.0006);
      expect(Math.abs(15 / (15 + 2 * d) - gammaHat), `Gamma hat ${label}`).toBeLessThan(0.0006);
    }
  });

  it('the printed RMSEA is the one of the reweighted least-squares χ², not of the ML χ²', () => {
    // The ML χ² gives .049 / .057, as the paper's own mean ML χ²/df at N = 5,000 does (12.942, 17.017); the RLS
    // (normal-theory WLS, LISREL's C2) χ² at the ML estimates, N/2 · tr[((S − Σ̂) Σ̂⁻¹)²], gives the printed .046 / .053.
    const n = 500_000;
    for (const [fixed, ratio, printed] of [
      [['F1–F2'], 12.942, 0.046],
      [['F1–F2', 'F1–F3'], 17.017, 0.053],
    ] as const) {
      const spec = huBentlerPopulation(false, [...fixed]) as PopulationSpec;
      const pop = buildPopulation(spec);
      const d = generateData(pop, n, 7);
      const Z = d.cols.map((c) => standardize(c));
      const R = Z.map((a) => Z.map((b) => corStd(a, b)));
      const r = estimateCb(
        { names: d.names, cols: rotateToImplied(Z, R, pop.Sigma) },
        specFromPopulation(spec),
      );
      const ml = r.fit.rmsea;
      expect(ml).toBeCloseTo(Math.sqrt((ratio - 1) / 4999), 3);
      // (a CFA on a correlation matrix reproduces the variances: the implied matrix is S minus the residuals)
      const S = pop.Sigma;
      const implied = S.map((row, a) => row.map((v, b) => v - r.residualCor[a][b]));
      const inv = invertPD(cholesky(implied)!);
      const E = S.map((row, a) => row.map((v, b) => v - implied[a][b]));
      const EW = E.map((row) =>
        inv[0].map((_, b) => row.reduce((t, v, k) => t + v * inv[k][b], 0)),
      );
      const trace = EW.reduce((t, row, a) => t + row.reduce((u, v, b) => u + v * EW[b][a], 0), 0);
      const rls = Math.sqrt(Math.max(trace / 2 - r.fit.df / n, 0) / r.fit.df);
      expect(Math.abs(rls - printed), `RLS RMSEA ${fixed.join(', ')}`).toBeLessThan(0.0006);
      expect(ml - printed).toBeGreaterThan(0.002);
    }
  });
});
