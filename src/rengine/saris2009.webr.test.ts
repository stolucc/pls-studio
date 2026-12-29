// Saris, W. E., Satorra, A., & van der Veld, W. M. (2009). Testing structural equation models or detection of
// misspecifications? Structural Equation Modeling 16(4), 561–582. The population example of a substantively
// relevant misspecification (Figures 1 and 2): y1 = γ11 x1 + ζ1, y2 = β21 y1 + γ22 x2 + ζ2 with standardized
// variables, γ11 = .4, β21 = 0 and a disturbance correlation ψ21 = .2 that the fitted model M0 leaves out. Table 1
// prints the implied correlation matrix for γ22 = .1; Table 4 the MI and EPC of ψ21 (LISREL 8.80, N = 400) for
// γ22 = .1, …, .9, with the EPC's standard error σ = EPC / √MI (equation 7), ncp = (δ / σ)² for δ = .1
// (equation 10) and the power of the MI test (α = .05, 1 df). The EPC card (semTools::epcEquivFit) gives the same
// MI, EPC and σ; its power matches once its SESOI (a residual correlation) is set to δ = .1 on the covariance scale.
//
// LISREL's MI is lavaan's times (N − 1) / N (399/400; 20.32 → 20.27), so the printed MIs are compared on that
// scale. The γ22 = .5 row is a slip: it prints MI 4.20, and its σ .098, ncp 1.05 and power .176 follow from 4.20,
// but the model gives 4.29 (4.28 on LISREL's scale; σ .097, ncp 1.07, power .179). The test checks the
// computed values for that row and the printed ones for the other eight.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { near } from '../validation/record';
import { epcR } from './cbDiag';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const NAMES = ['y1', 'y2', 'x1', 'x2'];

/** The implied correlations of the population model M1 (Table 1 for γ22 = .1). */
function population(g22: number): number[][] {
  return [
    [1, 0.2, 0.4, 0],
    [0.2, 1, 0, g22],
    [0.4, 0, 1, 0],
    [0, g22, 0, 1],
  ];
}

const single = (v: string, covariate = false) => ({
  name: `f${v}`,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: [v],
  fixedLoadings: { [v]: 1 },
  ...(covariate ? { covariate: true } : {}),
});

/** M0 (Figure 2): the disturbances of y1 and y2 uncorrelated. */
const M0: ModelSpec = {
  constructs: [single('y1'), single('y2'), single('x1', true), single('x2', true)],
  paths: [
    { from: 'fx1', to: 'fy1' },
    { from: 'fy1', to: 'fy2' },
    { from: 'fx2', to: 'fy2' },
  ],
};

const SETTINGS = {
  stdLoad: 0.4,
  cor: 0.1,
  stdBeta: 0.1,
  stdIntcept: 0.2,
  cilevel: 0.95,
  mialpha: 0.05,
  mipower: 0.8,
  adjust: 'none' as const,
};

// Table 4: γ22, MI, σ, ncp, power (the EPC is .2 in every row).
const TABLE_4: [number, number, number, number, number][] = [
  [0.1, 3.2, 0.112, 0.8, 0.146],
  [0.2, 3.3, 0.11, 0.83, 0.149],
  [0.3, 3.49, 0.107, 0.87, 0.155],
  [0.4, 3.8, 0.103, 0.95, 0.164],
  [0.5, 4.28, 0.097, 1.07, 0.179], // printed 4.20, .098, 1.05, .176 (see the header)
  [0.6, 5.07, 0.089, 1.27, 0.202],
  [0.7, 6.47, 0.079, 1.62, 0.245],
  [0.8, 9.5, 0.065, 2.38, 0.336],
  [0.9, 20.27, 0.044, 5.07, 0.615],
];

describe('Saris, Satorra & van der Veld (2009), Table 4: the omitted disturbance correlation', () => {
  it.each(TABLE_4)(
    'γ22 = %s: MI, EPC, its standard error, ncp and power as printed',
    async (g22, mi, sigma, ncp, power) => {
      const data: Dataset = { names: NAMES, cols: [], moments: { S: population(g22), n: 400 } };
      const r = await epcR(
        { data, spec: M0, missing: 'casewise', estimator: 'ML', interaction: 'product' },
        SETTINGS,
      );
      expect(r.warnings).toEqual([]);
      // (single error-free indicators: the disturbance covariance is the indicators' residual covariance)
      const row = r.rows.find(
        (x) =>
          x.op === '~~' &&
          ((x.lhs === 'y1' && x.rhs === 'y2') || (x.lhs === 'y2' && x.rhs === 'y1')),
      );
      expect(row, 'the ψ21 row').toBeDefined();
      if (!row) return;
      near('MI on LISREL’s scale', (row.mi ?? NaN) * (399 / 400), mi, 0.012);
      near('EPC', row.epc ?? NaN, 0.2, 0.0015);
      const s = (row.epc ?? NaN) / Math.sqrt(row.mi ?? NaN);
      near('σ (equation 7)', s, sigma, 0.0015);
      // (on LISREL's MI scale; the paper takes the EPC as the printed .2, which moves the largest ncp by .4%)
      near('ncp (equation 10)', (0.1 / s) ** 2 * (399 / 400), ncp, Math.max(0.012, 0.006 * ncp));
      // The card's SESOI for a covariance is a correlation of the residuals (semTools: .1 × √(ψ11 ψ22)); Saris et al.'s
      // δ = .1 is on the covariance of the standardized variables. Re-run with the SESOI that is δ on that scale.
      const perUnit = (row.stdSesoi ?? NaN) / (row.sesoi ?? NaN);
      const r2 = await epcR(
        { data, spec: M0, missing: 'casewise', estimator: 'ML', interaction: 'product' },
        { ...SETTINGS, cor: 0.1 * perUnit },
      );
      const row2 = r2.rows.find((x) => x.op === '~~' && x.lhs === row.lhs && x.rhs === row.rhs);
      near('SESOI on the covariance scale', row2?.sesoi ?? NaN, 0.1, 1e-6);
      // (the paper's power is at LISREL's slightly smaller ncp: up to .004 lower)
      near('power', row2?.power ?? NaN, power, 0.0045);
    },
    600_000,
  );
});
