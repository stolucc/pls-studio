// The GLMM card's negative binomial with linear variance (nbinom1, glmmTMB) against an implementation independent
// of glmmTMB (scripts/validation/glmmNb1Exact.R): the same random-intercept NB1 model fitted by maximum likelihood
// with its marginal likelihood integrated by adaptive Gauss-Hermite quadrature (60 points), on Thall & Vail's
// epilepsy counts (MASS::epil; 59 patients, 4 visits) with the predictors of Breslow & Clayton's model II.
// glmmTMB maximises the Laplace approximation of that likelihood, so its estimates sit within the approximation's
// error of the exact maximum (here at most .006); its log-likelihood is the approximate one (-634.589 against the
// exact maximum -634.427). No published example of a random-intercept NB1 model with its output was found (Hilbe
// 2011, Rabe-Hesketh & Skrondal 2022 and Stata's menbreg manual print only the NB2 fit or code), and gamlss.mx's
// NBII, the other implementation, stops short of the maximum on these data (see the script).
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { near } from '../validation/record';
import { glmmR } from './glmm';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const dir = join(__dirname, '..', 'engine', '__fixtures__', 'glmm');
const ref = JSON.parse(readFileSync(join(dir, 'nb1Exact.json'), 'utf8'));

describe('nbinom1 against the exact random-intercept NB1 likelihood (epilepsy counts)', () => {
  it('coefficients, α and the random-intercept SD within the Laplace approximation’s error', async () => {
    const data = parseCsv(readFileSync(join(dir, 'epil.csv'), 'utf8')).dataset;
    const r = await glmmR(data, {
      layout: 'long',
      outcome: 'y',
      cluster: 'subject',
      occasions: [],
      times: [],
      predictors: ['lbase', 'treat', 'lbase_treat', 'lage', 'V4'],
      categorical: [],
      slopes: [],
      family: 'nbinom1',
      ziPredictors: [],
      ziRandom: false,
      quadrature: 11,
      robust: false,
      engine: 'glmmTMB',
    });
    expect(r.tmb).toBe(true);
    expect(r.fixed.map((c) => c.term)).toHaveLength(ref.beta.length);
    r.fixed.forEach((c, i) => near(`β ${c.term}`, c.est, ref.beta[i], 0.003));
    near('α (variance μ(1 + α))', Math.exp(r.logPhi!.est), ref.alpha, 0.006);
    const intercept = r.random.find((x) => !x.b && !x.zeroA)!;
    near('random-intercept SD', Math.sqrt(intercept.est), ref.sd, 0.006);
    // The Laplace log-likelihood: below the exact maximum, by .16 here.
    near('log-likelihood (Laplace)', r.logLik, ref.glmmTMB.logLik, 1e-4);
    expect(r.logLik).toBeLessThan(ref.logLik);
  }, 900_000);
});
