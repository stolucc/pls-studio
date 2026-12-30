// Lefcheck, J. S., Structural Equation Modeling in R for Ecology and Evolution (online book,
// https://jslefche.github.io/sem_book/), chapter 3, "Local Estimation", section 3.7, "A Special Case: Where Graph
// Theory Fails": a piecewise SEM with two Poisson outcomes. The book simulates its data in R (set.seed(87);
// x1 = runif(50), y1 = rpois(50, 10), y2 = rpois(50, 50), y3 = runif(50)); __fixtures__/lefcheck2026/glmdat.csv holds
// those 50 cases, written by R 4.6 from the same code. y1 and y2 are Poisson regressions on x1, y3 a linear
// regression on y1 and y2, and the two count outcomes have a correlated error (y1 %~~% y2), the book's second
// remedy for the asymmetric test of y1 and y2. The book prints summary() of that model: the basis set's claim, Fisher's
// C, the log-likelihood chi-squared, the AIC, the coefficients with their latent-linear standardisation, and the
// R² (Nagelkerke for the counts).
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { cite, near } from '../validation/record';
import { psemR, type PsemResult, type PsemStructure } from './psem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const data = parseCsv(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'lefcheck2026', 'glmdat.csv'),
    'utf8',
  ),
).dataset;

const MODEL: PsemStructure = {
  equations: [
    { y: 'y1', x: ['x1'] },
    { y: 'y2', x: ['x1'] },
    { y: 'y3', x: ['y1', 'y2'] },
  ],
  isolated: [],
  correlations: [['y1', 'y2']],
};

const run = () =>
  psemR(data, MODEL, {
    families: { y1: 'poisson', y2: 'poisson' },
    standardize: 'latent.linear',
  });

const coef = (r: PsemResult, y: string, x: string) =>
  r.coefs.find((k) => !k.correlation && k.response === y && k.predictor === x)!;

// The printed coefficients: response, predictor, estimate, SE, DF, critical value, P, standardised estimate.
const COEFS: [string, string, number, number, number, number, number, number][] = [
  ['y1', 'x1', -0.1007, 0.1573, 48, -0.6402, 0.5221, -0.0895],
  ['y2', 'x1', 0.0252, 0.0737, 48, 0.3423, 0.7322, 0.0607],
  ['y3', 'y1', -0.016, 0.0128, 47, -1.2511, 0.2171, -0.183],
  ['y3', 'y2', 0.0144, 0.0074, 47, 1.9416, 0.0582, 0.2839],
];

// Printed to four decimals (three for C, the chi-squared and the AIC; two for R²): half a unit of the last digit.
const D4 = 0.00005;
const D3 = 0.0005;
const D2 = 0.005;

describe('Lefcheck (online book), section 3.7: Poisson outcomes with a correlated error', () => {
  beforeEach(() =>
    cite({
      label:
        'Lefcheck, J. S. Structural Equation Modeling in R for Ecology and Evolution (online book), chapter 3 "Local Estimation", section 3.7: summary(update(glmsem, y1 %~~% y2)) on data simulated with set.seed(87)',
      url: 'https://jslefche.github.io/sem_book/local-estimation.html',
    }),
  );

  it('the claim, Fisher’s C, the log-likelihood chi-squared and the AIC as printed', async () => {
    const r = await run();
    expect(r.n).toBe(50);
    expect(r.warnings).toEqual([]);
    expect(r.claims).toHaveLength(1);
    const [claim] = r.claims;
    expect([claim.y, claim.x]).toEqual(['y3', 'x1']);
    expect(claim.df).toBe(46);
    near('claim y3 ⫫ x1: critical value', claim.stat!, -0.7187, D4);
    near('claim y3 ⫫ x1: P', claim.p!, 0.476, D3);
    near('Fisher’s C', r.fisherC, 1.485, D3);
    expect(r.df).toBe(2);
    near('Fisher’s C: P', r.p!, 0.476, D3);
    expect(r.chisq!.reml).toBe(false);
    near('log-likelihood chi-squared', r.chisq!.stat!, 0.558, D3);
    expect(r.chisq!.df).toBe(1);
    near('log-likelihood chi-squared: P', r.chisq!.p!, 0.455, D3);
    near('AIC', r.aic, 609.236, D3);
  }, 600_000);

  it('the coefficients, their standardised values and the correlated error as printed', async () => {
    const r = await run();
    for (const [y, x, est, se, df, stat, p, std] of COEFS) {
      const k = coef(r, y, x);
      near(`${y} ← ${x}: estimate`, k.est!, est, D4);
      near(`${y} ← ${x}: SE`, k.se!, se, D4);
      expect(k.df, `${y} ← ${x}: DF`).toBe(df);
      near(`${y} ← ${x}: critical value`, k.stat!, stat, D4);
      near(`${y} ← ${x}: P`, k.p!, p, D4);
      near(`${y} ← ${x}: standardised`, k.std!, std, D4);
    }
    const e = r.coefs.find((k) => k.correlation)!;
    expect([e.response, e.predictor]).toEqual(['y1', 'y2']);
    near('y1 ~~ y2: correlation', e.est!, 0.3155, D4);
    expect(e.df).toBe(50);
    near('y1 ~~ y2: critical value', e.stat!, 2.2792, D4);
    near('y1 ~~ y2: P', e.p!, 0.0136, D4);
  }, 600_000);

  it('the R² as printed: Nagelkerke for the counts', async () => {
    const r = await run();
    const r2 = (y: string) => r.r2.find((x) => x.response === y)!;
    expect(r2('y1').method).toBe('nagelkerke');
    expect(r2('y2').method).toBe('nagelkerke');
    near('y1 R²', r2('y1').r2!, 0.01, D2);
    near('y2 R²', r2('y2').r2!, 0.0, D2);
    near('y3 R²', r2('y3').r2!, 0.08, D2);
  }, 600_000);
});
