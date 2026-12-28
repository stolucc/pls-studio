// Gottfredson, N. C., Cole, V. T., Giordano, M. L., Bauer, D. J., Hussong, A. M., & Ennett, S. T. (2019).
// Simplifying the implementation of modern scale scoring methods with an automated R package: Automated moderated
// nonlinear factor analysis (aMNLFA). Addictive Behaviors, 94, 65–73. https://dx.doi.org/10.1016/j.addbeh.2018.10.031
//
// The paper's own example uses restricted study data; its R package aMNLFA (1.1.2, GPL-2) ships a simulated example
// (calibration.dat, N = 500) with the Mplus 8.3 output of every step. The final calibration model
// (inst/extdata/round3calibration.out): twelve binary items under the 2PL (logit), the factor mean on AGE and STUDY,
// its variance fixed at 1, intercept DIF of BIN_2, BIN_3 and BIN_5 on GENDER and STUDY and of BIN_8 on STUDY, and
// loading DIF of BIN_8 on STUDY. The card gives each item its own moderators ("Per item").
//
// Parameterisations: Mplus has logit = λ η − τ + β x; mnlfa P(x = 1) = invlogit(a θ − b) with b = b0 + b1 x, so a = λ,
// b0 = τ and b1 = −β. Mplus integrated by Monte Carlo (1000 random points), which moves its estimates by up to ~.01:
// at 61 quadrature points mnlfa's solution has the higher log-likelihood under 201-point Gauss–Hermite quadrature
// (−2740.717 against −2740.719 at Mplus's printed estimates; Mplus prints its Monte Carlo value −2740.955). So the
// test asks for every estimate within .01. At mnlfa's default 15 points the largest gap is .021 (BIN_12's b).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/gottfredson2019 (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { mnlfaR, type MnlfaInput } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const NAMES = [
  'ID',
  ...Array.from({ length: 12 }, (_, k) => `BIN_${k + 1}`),
  'AGE',
  'GENDER',
  'STUDY',
];
const rows = readFileSync(join(__dirname, '../engine/__fixtures__/amnlfa/calibration.dat'), 'utf8')
  .trim()
  .split('\n')
  .map((l) => l.trim().split(/\s+/).map(Number));
const data: Dataset = {
  names: NAMES,
  cols: NAMES.map((_, k) => Float64Array.from(rows, (r) => r[k])),
};
const ITEMS = NAMES.slice(1, 13);

// round3calibration.out, MODEL RESULTS (as mnlfa's a, b: thresholds as b, minus the direct effects as b's slopes)
const MPLUS = {
  a: [0.832, 1.412, 1.172, 1.938, 1.914, 1.99, 0.733, 1.256, 1.248, 1.483, 1.991, 2.189],
  b: [0.541, 0.973, 1.208, 1.592, 1.947, 2.35, 0.306, 0.814, 0.999, 1.282, 1.809, 2.271],
  dif: {
    BIN_2_b_GENDER: 1.04,
    BIN_2_b_STUDY: -0.891,
    BIN_3_b_GENDER: -1.012,
    BIN_3_b_STUDY: -1.502,
    BIN_5_b_GENDER: 1.286,
    BIN_5_b_STUDY: -1.482,
    BIN_8_b_STUDY: -0.09,
    BIN_8_a_STUDY: -0.558,
  } as Record<string, number>,
  mean: { AGE: 0.502, STUDY: 0.623 } as Record<string, number>,
  npar: 34,
};

const input = (quadPoints: number): MnlfaInput => ({
  items: ITEMS,
  itemType: '2PL',
  covariates: ['AGE', 'GENDER', 'STUDY'],
  categorical: [],
  intercept: [],
  slope: [],
  mean: ['AGE', 'STUDY'],
  sd: [],
  moderated: [],
  moderation: 'perItem',
  perItem: {
    BIN_2: { intercept: ['GENDER', 'STUDY'], slope: [] },
    BIN_3: { intercept: ['GENDER', 'STUDY'], slope: [] },
    BIN_5: { intercept: ['GENDER', 'STUDY'], slope: [] },
    BIN_8: { intercept: ['STUDY'], slope: ['STUDY'] },
  },
  quadPoints,
});

it('the card with item-specific moderators reproduces the aMNLFA example’s Mplus calibration', async () => {
  const r = await mnlfaR(data, input(61));
  same('converged', String(r.converged), 'true');
  same('N', r.n, 500);
  same('the factor SD fixed at 1 (no SD moderators)', String(r.sdFixed), 'true');
  // Mplus's 34 free parameters: 12 a + 12 b + 7 intercept DIF + 1 loading DIF + 2 mean effects
  same('free parameters', r.fit.npar, MPLUS.npar);
  near('AIC = deviance + 2 × 34', r.fit.aic, r.fit.deviance + 2 * MPLUS.npar, 1e-6);
  expect(r.trait.some((t) => t.kind === 'sigma')).toBe(false);
  const get = (item: string, kind: 'a' | 'b', term: string) => {
    const p = r.items.find((x) => x.item === item && x.kind === kind && x.term === term);
    if (!p) throw new Error(`${item} ${kind} ${term} missing`);
    return p.est;
  };
  ITEMS.forEach((it, k) => {
    near(`${it}: a`, get(it, 'a', '(Intercept)'), MPLUS.a[k], 0.01);
    near(`${it}: b`, get(it, 'b', '(Intercept)'), MPLUS.b[k], 0.01);
  });
  for (const [k, v] of Object.entries(MPLUS.dif)) {
    const [, n, kind, term] = k.match(/^(BIN_\d+)_([ab])_(\w+)$/)!;
    near(k, get(n, kind as 'a' | 'b', term), v, 0.01);
  }
  for (const [t, v] of Object.entries(MPLUS.mean))
    near(`mean on ${t}`, r.trait.find((x) => x.kind === 'mu' && x.term === t)!.est, v, 0.01);
  // exactly the moderated parameters: 12 a, 12 b and the 8 DIF terms
  same('item parameters', r.items.length, 32);
  // Mplus's Monte Carlo log-likelihood −2740.955; the accurate value at this solution −2740.717
  near('log-likelihood', r.fit.logLik, -2740.717, 0.01);
}, 900_000);

it('at mnlfa’s default 15 points the estimates are within .025 of Mplus’s', async () => {
  const r = await mnlfaR(data, input(15));
  same('quadrature points', r.quadPoints, 15);
  const b12 = r.items.find(
    (x) => x.item === 'BIN_12' && x.kind === 'b' && x.term === '(Intercept)',
  )!;
  near('BIN_12: b (the largest gap)', b12.est, 2.271, 0.025);
  expect(Math.abs(b12.est - 2.271)).toBeGreaterThan(0.01);
}, 900_000);
