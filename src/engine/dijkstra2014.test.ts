// Dijkstra, T. K., & Schermelleh-Engel, K. (2014). Consistent partial least
// squares for nonlinear structural equation models. Psychometrika, 79(4),
// 585–604. https://doi.org/10.1007/s11336-013-9370-0
//
// Table 1 reruns the paper's simulation: two correlated exogenous factors
// (ρ = −.3), an outcome with an interaction and two quadratic terms, three
// indicators per factor with loadings .8, n = 400, 10,000 replications. The
// PLSc column is the paper's own estimator, which takes the latent variables
// to be jointly normal for the moments of the explanatory terms (the card's
// "normal latent moments" option, cSEM's .normality = TRUE). Our rerun draws
// its own samples, so we compare the printed means and standard deviations
// with the Monte Carlo error of 10,000 replications in mind (SD/√10,000 ≈
// .001 for the means).
import { describe, it } from 'vitest';
import { estimatePls } from './pls';
import { normalRng } from './population';
import { interactionName, type Dataset, type ModelSpec } from './types';
import { near } from '../validation/record';

const TRUE = { g1: 0.5, g2: -0.3, g12: -0.2, g11: 0.1, g22: -0.15, rho: -0.3 };
// residual variance making Var(η3) = 1
const RESIDUAL = 0.4788;

// Table 1, PLSc: mean and standard deviation over the replications
const PRINTED = {
  g1: [0.5, 0.05],
  g2: [-0.3, 0.055],
  g12: [-0.198, 0.086],
  g11: [0.099, 0.061],
  g22: [-0.148, 0.058],
  rho: [-0.3, 0.054],
  r2: [0.541, 0.073],
} as const;

const spec: ModelSpec = {
  constructs: ['e1', 'e2', 'e3'].map((name) => ({
    name,
    mode: 'A' as const,
    type: 'factor' as const,
    indicators: [1, 2, 3].map((k) => `${name}_${k}`),
  })),
  paths: [
    { from: 'e1', to: 'e3' },
    { from: 'e2', to: 'e3' },
  ],
  moderations: [
    { from: 'e1', moderator: 'e2', to: 'e3' },
    { from: 'e1', moderator: 'e1', to: 'e3' },
    { from: 'e2', moderator: 'e2', to: 'e3' },
  ],
};
const names = spec.constructs.flatMap((c) => c.indicators);

function sample(z: () => number, n: number): Dataset {
  const cols = names.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    const a = z();
    const b = z();
    const e1 = a;
    const e2 = TRUE.rho * a + Math.sqrt(1 - TRUE.rho ** 2) * b;
    const e3 =
      TRUE.g1 * e1 +
      TRUE.g2 * e2 +
      TRUE.g12 * (e1 * e2 - TRUE.rho) +
      TRUE.g11 * (e1 * e1 - 1) +
      TRUE.g22 * (e2 * e2 - 1) +
      Math.sqrt(RESIDUAL) * z();
    [e1, e2, e3].forEach((eta, j) => {
      for (let k = 0; k < 3; k++) cols[j * 3 + k][i] = 0.8 * eta + 0.6 * z();
    });
  }
  return { names, cols };
}

function meanSd(v: number[]): [number, number] {
  const m = v.reduce((s, x) => s + x, 0) / v.length;
  const ss = v.reduce((s, x) => s + (x - m) ** 2, 0);
  return [m, Math.sqrt(ss / (v.length - 1))];
}

describe('Dijkstra & Schermelleh-Engel (2014), Table 1 (PLSc, n = 400)', () => {
  it('reproduces the means and standard deviations over 10,000 replications', () => {
    const z = normalRng(2014);
    const keys = Object.keys(PRINTED) as (keyof typeof PRINTED)[];
    const acc = Object.fromEntries(keys.map((k) => [k, [] as number[]])) as Record<
      keyof typeof PRINTED,
      number[]
    >;
    for (let rep = 0; rep < 10_000; rep++) {
      const r = estimatePls(sample(z, 400), spec, { consistent: true, plscMoments: 'normal' });
      const c = (x: string) => r.constructs.indexOf(x);
      const y = c('e3');
      acc.g1.push(r.pathCoef[c('e1')][y]);
      acc.g2.push(r.pathCoef[c('e2')][y]);
      acc.g12.push(r.pathCoef[c(interactionName('e1', 'e2'))][y]);
      acc.g11.push(r.pathCoef[c(interactionName('e1', 'e1'))][y]);
      acc.g22.push(r.pathCoef[c(interactionName('e2', 'e2'))][y]);
      acc.rho.push(r.constructCor[c('e1')][c('e2')]);
      acc.r2.push(r.rSquared[y] ?? Number.NaN);
    }
    for (const k of keys) {
      const [m, sd] = meanSd(acc[k]);
      const [pm, psd] = PRINTED[k];
      near(`${k}: mean over the replications`, m, pm, 0.004, { monteCarlo: true });
      near(`${k}: standard deviation over the replications`, sd, psd, 0.004, { monteCarlo: true });
    }
  }, 120_000);
});
