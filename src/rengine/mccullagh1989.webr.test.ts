// McCullagh & Nelder (1989), Generalized Linear Models (2nd ed.), Chapter 8, "Models with constant coefficient of
// variation": gamma regression in the book's three worked examples.
// - Section 8.4.1, car insurance claims (Baxter, Coutts & Ross 1980; Table 8.1): average claim by policyholder's age
//   (PA, 8 levels), car group (CG, 4) and vehicle age (VA, 4), weighted by the number of claims, reciprocal link.
//   Table 8.2's deviances of seven models and Table 8.3's main-effect estimates and standard errors (x 10^6), with the
//   Pearson dispersion (8.3), 1.21.
// - Section 8.4.2, clotting times of blood (Hurn et al. 1945; Table 8.4), inverse link on log u, two lots: the
//   deviances of four models and both lots' lines with standard errors. Those standard errors use the dispersion from
//   the deviance (the mean deviance, 0.0294 / 14), not the Pearson one.
// - Section 8.4.4, embryonic period of Drosophila melanogaster (Powsner 1935; Table 8.8), weighted by batch size:
//   the deviances of the rational model b0 + b1 T + b-1 / T under the reciprocal, log and identity links, and the
//   log-rational model at the book's delta = 58.644.
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { regressionR, type RegressionInput, type RegressionResult } from './regression';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const BOOK = {
  label:
    'McCullagh & Nelder (1989), Generalized Linear Models (2nd ed.), Chapman & Hall, Chapter 8',
  url: 'https://doi.org/10.1007/978-1-4899-3242-6',
};

const base: RegressionInput = {
  outcome: 'y',
  predictors: [],
  categorical: [],
  interactions: [],
  family: 'gamma',
  link: 'inverse',
  trials: '',
  weights: '',
  se: 'model',
  cluster: '',
  confidence: 0.95,
};

const dataset = (cols: Record<string, number[]>): Dataset => ({
  names: Object.keys(cols),
  cols: Object.values(cols).map((c) => Float64Array.from(c)),
});

const coef = (r: RegressionResult, term: string) => {
  const c = r.coefficients.find((e) => e.term === term);
  expect(c, `${term} (have ${r.coefficients.map((e) => e.term).join(', ')})`).toBeTruthy();
  return c!;
};

// Table 8.1: for each policyholder age (8) and car group (A-D), the average claim (£) and the number of claims at
// vehicle ages 0-3, 4-7, 8-9 and 10+ (cells without claims omitted: weight 0 in the book).
const CLAIMS: number[][] = [
  [289, 8, 282, 8, 133, 4, 160, 1],
  [372, 10, 249, 28, 288, 1, 11, 1],
  [189, 9, 288, 13, 179, 1, 0, 0],
  [763, 3, 850, 2, 0, 0, 0, 0],
  [302, 18, 194, 31, 135, 10, 166, 4],
  [420, 59, 243, 96, 196, 13, 135, 3],
  [268, 44, 343, 39, 293, 7, 104, 2],
  [407, 24, 320, 18, 205, 2, 0, 0],
  [268, 56, 285, 55, 181, 17, 110, 12],
  [275, 125, 243, 172, 179, 36, 264, 10],
  [334, 163, 274, 129, 208, 18, 150, 8],
  [383, 72, 305, 50, 116, 6, 636, 1],
  [236, 43, 270, 53, 160, 15, 110, 12],
  [259, 179, 226, 211, 161, 39, 107, 19],
  [340, 197, 260, 125, 189, 30, 104, 9],
  [400, 104, 349, 55, 147, 8, 65, 2],
  [207, 43, 129, 73, 157, 21, 113, 14],
  [208, 191, 214, 219, 149, 46, 137, 23],
  [251, 210, 232, 131, 204, 32, 141, 8],
  [233, 119, 325, 43, 207, 4, 0, 0],
  [254, 90, 213, 98, 149, 35, 98, 22],
  [218, 380, 209, 434, 172, 97, 110, 59],
  [239, 401, 250, 253, 174, 50, 129, 15],
  [387, 199, 299, 88, 325, 8, 137, 9],
  [251, 69, 227, 120, 172, 42, 98, 35],
  [196, 366, 229, 353, 164, 95, 132, 45],
  [268, 310, 250, 148, 175, 33, 152, 13],
  [391, 105, 228, 46, 346, 10, 167, 1],
  [264, 64, 198, 100, 167, 43, 114, 53],
  [224, 228, 193, 233, 178, 73, 101, 44],
  [269, 183, 258, 103, 227, 20, 119, 6],
  [385, 62, 324, 22, 192, 6, 123, 6],
];
const claims = (() => {
  const c: Record<string, number[]> = { PA: [], CG: [], VA: [], y: [], n: [] };
  CLAIMS.forEach((row, r) => {
    for (let v = 0; v < 4; v++) {
      if (row[2 * v + 1] === 0) continue;
      c.PA.push(Math.floor(r / 4) + 1);
      c.CG.push((r % 4) + 1);
      c.VA.push(v + 1);
      c.y.push(row[2 * v]);
      c.n.push(row[2 * v + 1]);
    }
  });
  return dataset(c);
})();
const CLAIMS_INPUT: RegressionInput = {
  ...base,
  predictors: ['PA', 'CG', 'VA'],
  categorical: ['PA', 'CG', 'VA'],
  weights: 'n',
};

describe('McCullagh & Nelder (1989), Section 8.4.1: car insurance claims (gamma, reciprocal link)', () => {
  it('Table 8.2: the deviances of the model sequence', async () => {
    cite({ ...BOOK, label: `${BOOK.label}: Table 8.2 (car insurance claims)` });
    same('cells with claims', claims.cols[0].length, 123);
    const fits: [string, RegressionInput, number, number][] = [
      ['PA', { ...CLAIMS_INPUT, predictors: ['PA'], categorical: ['PA'] }, 567.7, 115],
      [
        'PA + CG',
        { ...CLAIMS_INPUT, predictors: ['PA', 'CG'], categorical: ['PA', 'CG'] },
        339.4,
        112,
      ],
      ['PA + CG + VA', CLAIMS_INPUT, 124.8, 109],
      ['+ PA.CG', { ...CLAIMS_INPUT, interactions: [['PA', 'CG']] }, 90.7, 88],
      [
        '+ PA.VA',
        {
          ...CLAIMS_INPUT,
          interactions: [
            ['PA', 'CG'],
            ['PA', 'VA'],
          ],
        },
        71.0,
        67,
      ],
      [
        '+ CG.VA',
        {
          ...CLAIMS_INPUT,
          interactions: [
            ['PA', 'CG'],
            ['PA', 'VA'],
            ['CG', 'VA'],
          ],
        },
        65.6,
        58,
      ],
    ];
    for (const [label, input, dev, df] of fits) {
      const r = await regressionR(claims, input);
      near(`deviance of ${label}`, r.fit.deviance!, dev, 0.05);
      if (label === 'PA') near('deviance of the null model', r.fit.nullDeviance!, 649.9, 0.05);
      // (the book's df: 123 cells less the parameters; PA + CG + VA leaves 109, "effectively 109")
      if (label === 'PA + CG + VA') same('residual df', r.fit.n - 14, df);
    }
  }, 600_000);

  it('Table 8.3: the main effects (x 10^6) and their standard errors with the Pearson dispersion, 1.21', async () => {
    cite({ ...BOOK, label: `${BOOK.label}: Table 8.3 (car insurance claims, main effects)` });
    const r = await regressionR(claims, CLAIMS_INPUT);
    same('dispersion from', r.fit.gammaDispersionFrom ?? '', 'pearson');
    near('Pearson dispersion (sigma^2)', r.fit.gammaDispersion!, 1.21, 5e-3);
    // Book's Table 8.3, x 10^6 (the intercept, 3410, from the text). It prints 336 for vehicle age 4-7, where the
    // data that reproduce all seven deviances of Table 8.2 give 366 (digits transposed): checked against 366.
    const want: [string, number, number | null][] = [
      ['(Intercept)', 3410, null],
      ['PA2', 101, 436],
      ['PA3', 350, 412],
      ['PA4', 462, 410],
      ['PA5', 1370, 419],
      ['PA6', 970, 405],
      ['PA7', 916, 408],
      ['PA8', 920, 416],
      ['CG2', 38, 169],
      ['CG3', -614, 170],
      ['CG4', -1421, 181],
      ['VA2', 366, 101],
      ['VA3', 1651, 227],
      ['VA4', 4154, 442],
    ];
    for (const [term, est, se] of want) {
      const c = coef(r, term);
      near(`${term} (x 10^6)`, c.est * 1e6, est, 1);
      if (se !== null) near(`SE of ${term} (x 10^6)`, c.se * 1e6, se, 1);
    }
  }, 600_000);
});

// Table 8.4: clotting time (s) at nine concentrations u of normal plasma, lots 1 and 2.
const U = [5, 10, 15, 20, 30, 40, 60, 80, 100];
const LOT1 = [118, 58, 42, 35, 27, 25, 21, 19, 18];
const LOT2 = [69, 35, 26, 21, 18, 16, 13, 12, 12];
/** The two lots, `first` coded 1 (the reference level), the other 2. */
const clotting = (first: 1 | 2) =>
  dataset({
    x: [...U, ...U].map(Math.log),
    lot: [...U.map(() => (first === 1 ? 1 : 2)), ...U.map(() => (first === 1 ? 2 : 1))],
    y: [...LOT1, ...LOT2],
  });
const CLOT: RegressionInput = {
  ...base,
  predictors: ['lot', 'x'],
  categorical: ['lot'],
  interactions: [['lot', 'x']],
};

describe('McCullagh & Nelder (1989), Section 8.4.2: clotting times of blood (gamma, inverse link)', () => {
  it('the deviances of the model sequence', async () => {
    cite({ ...BOOK, label: `${BOOK.label}: Section 8.4.2 (clotting times, deviances)` });
    const d = clotting(1);
    const x = await regressionR(d, {
      ...CLOT,
      predictors: ['x'],
      categorical: [],
      interactions: [],
    });
    near('deviance of 1', x.fit.nullDeviance!, 7.709, 5e-4);
    near('deviance of x', x.fit.deviance!, 1.018, 5e-4);
    const lx = await regressionR(d, { ...CLOT, interactions: [] });
    near('deviance of L + x', lx.fit.deviance!, 0.3, 5e-4);
    const full = await regressionR(d, CLOT);
    near('deviance of L + L.x', full.fit.deviance!, 0.0294, 5e-5);
  }, 600_000);

  it('both lots’ lines and their standard errors with the dispersion from the deviance', async () => {
    cite({ ...BOOK, label: `${BOOK.label}: Section 8.4.2 (clotting times, the two fitted lines)` });
    const dev = { ...CLOT, dispersion: 'deviance' as const };
    const r1 = await regressionR(clotting(1), dev);
    same('dispersion from', r1.fit.gammaDispersionFrom ?? '', 'deviance');
    // "a mean deviance whose square root is 0.0458"
    near('square root of the mean deviance', Math.sqrt(r1.fit.gammaDispersion!), 0.0458, 5e-5);
    // Each lot's own intercept and slope: lot 1 as the reference, then lot 2 (the lots' codes swapped).
    const r2 = await regressionR(clotting(2), dev);
    const lot1 = [coef(r1, '(Intercept)'), coef(r1, 'x')];
    const lot2 = [coef(r2, '(Intercept)'), coef(r2, 'x')];
    near('lot 1 intercept', lot1[0].est, -0.01655, 5e-6);
    near('lot 1 slope', lot1[1].est, 0.01534, 5e-6);
    near('lot 2 intercept', lot2[0].est, -0.02391, 5e-6);
    near('lot 2 slope', lot2[1].est, 0.0236, 5e-6);
    // The book prints lot 1: −0.01655 (±0.00086) + 0.01534 (±0.00143) x and lot 2: −0.02391 (±0.00038) + 0.02360
    // (±0.00062) x: the middle two are exchanged (0.00143 is lot 2's intercept's, 0.00038 lot 1's slope's).
    near('SE of lot 1 intercept', lot1[0].se, 0.00086, 5e-6);
    near('SE of lot 1 slope', lot1[1].se, 0.00038, 5e-6);
    near('SE of lot 2 intercept', lot2[0].se, 0.00143, 5e-6);
    near('SE of lot 2 slope', lot2[1].se, 0.00062, 5e-6);
    // glm's Pearson dispersion rounds differently (0.00087, 0.00039, 0.00144, 0.00063): the deviance is the book's.
    const p1 = await regressionR(clotting(1), CLOT);
    same('Pearson dispersion by default', p1.fit.gammaDispersionFrom ?? '', 'pearson');
    expect(Math.abs(coef(p1, '(Intercept)').se - 0.00086)).toBeGreaterThan(5e-6);
    near('the same coefficients', coef(p1, 'x').est, lot1[1].est, 1e-12);
  }, 600_000);
});

// Table 8.8: temperature (°C), mean duration of the embryonic period (hours) and batch size, 23 batches.
const DROS = {
  temp: [
    14.95, 16.16, 16.19, 17.15, 18.2, 19.08, 20.07, 22.14, 23.27, 24.09, 24.81, 24.84, 25.06, 25.06,
    25.8, 26.92, 27.68, 28.89, 28.96, 29.0, 30.05, 30.8, 32.0,
  ],
  y: [
    67.5, 57.1, 56.0, 48.4, 41.2, 37.8, 33.33, 26.5, 24.24, 22.44, 21.13, 21.05, 20.39, 20.41,
    19.45, 18.77, 17.79, 17.38, 17.26, 17.18, 16.81, 16.97, 18.2,
  ],
  n: [
    54, 182, 153, 129, 64, 94, 82, 57, 135, 188, 217, 141, 37, 84, 196, 104, 148, 83, 95, 232, 148,
    195, 58,
  ],
};
/** The rational model's columns, 1 / (T − delta). */
const drosophila = (delta: number) =>
  dataset({ ...DROS, z: DROS.temp.map((t) => 1 / (t - delta)) });
const DROS_INPUT: RegressionInput = { ...base, predictors: ['temp', 'z'], weights: 'n' };

describe('McCullagh & Nelder (1989), Section 8.4.4: development of Drosophila (gamma, weighted by batch size)', () => {
  it('the rational model with delta = 0 under the three links: the identity is preferred', async () => {
    cite({ ...BOOK, label: `${BOOK.label}: Section 8.4.4 (Drosophila, three links)` });
    const d = drosophila(0);
    const dev = async (link: string) =>
      (await regressionR(d, { ...DROS_INPUT, link })).fit.deviance!;
    // (5.9649 here, printed 5.97; the delta-free reciprocal model's 1.4044, printed 1.41: the book's reciprocal fits
    // sit slightly higher, its log and identity ones agree to the digits printed)
    near('deviance, reciprocal link', await dev('inverse'), 5.97, 6e-3);
    near('deviance, log link', await dev('log'), 2.77, 5e-3);
    near('deviance, identity link', await dev('identity'), 0.473, 5e-4);
  }, 600_000);

  it('the log-rational model at delta = 58.644: estimates, deviance and the minimum duration', async () => {
    cite({ ...BOOK, label: `${BOOK.label}: Section 8.4.4 (Drosophila, log-rational model)` });
    const r = await regressionR(drosophila(58.644), { ...DROS_INPUT, link: 'log' });
    const [b0, b1, bm1] = ['(Intercept)', 'temp', 'z'].map((t) => coef(r, t).est);
    near('b0', b0, 3.201, 5e-4);
    near('b1', b1, -0.265, 5e-4);
    near('b-1', bm1, -217.08, 5e-3);
    near('deviance', r.fit.deviance!, 0.32, 5e-3);
    // (the book's standard errors treat delta as estimated, so they are not the fixed-delta glm's)
    near('temperature of the minimum duration', 58.644 - Math.sqrt(bm1 / b1), 30.01, 5e-3);
  }, 600_000);
});
