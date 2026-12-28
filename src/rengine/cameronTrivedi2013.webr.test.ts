// Cameron, A. C., & Trivedi, P. K. (2013), Regression Analysis of Count Data (2nd ed.), Cambridge University Press,
// Table 3.4: doctor visits in the 1977-78 Australian Health Survey (5,190 adults), fitted by the NB1 and NB2
// negative binomial models with robust sandwich standard errors. The data ship with the AER package as
// DoctorVisits; the test reads them from .cache/cameronTrivedi2013/doctorvisits.csv (written from AER with the
// book's variable names, agesq = age²), and is skipped without it.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DATA_CACHE } from '../examples/testData';
import { type RegressionInput, regressionR, regressionScriptR } from './regression';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'cameronTrivedi2013', 'doctorvisits.csv');

const PREDICTORS = [
  'sex',
  'age',
  'agesq',
  'income',
  'levyplus',
  'freepoor',
  'freerepa',
  'illness',
  'actdays',
  'hscore',
  'chcond1',
  'chcond2',
];

const input = (p: Partial<RegressionInput>): RegressionInput => ({
  outcome: 'visits',
  predictors: PREDICTORS,
  categorical: [],
  interactions: [],
  family: 'negbin',
  link: 'log',
  trials: '',
  weights: '',
  se: 'HC0',
  cluster: '',
  confidence: 0.95,
  ...p,
});

// Table 3.4, in the order intercept, SEX, AGE, AGESQ, INCOME, LEVYPLUS, FREEPOOR, FREEREPA, ILLNESS, ACTDAYS,
// HSCORE, CHCOND1, CHCOND2. The NB1 and NB2 columns are the maximum likelihood fits, robust standard errors.
const NB1 = {
  est: [
    -2.202, 0.164, 0.279, 0.021, -0.135, 0.212, -0.538, 0.208, 0.196, 0.112, 0.036, 0.133, 0.174,
  ],
  se: [0.228, 0.071, 1.208, 1.315, 0.11, 0.084, 0.254, 0.113, 0.022, 0.007, 0.013, 0.08, 0.107],
  alpha: 0.455,
  alphaSe: 0.057,
  negLogLik: 3226.8,
};
const NB2 = {
  est: [
    -2.19, 0.217, -0.216, 0.609, -0.142, 0.118, -0.497, 0.145, 0.214, 0.144, 0.038, 0.099, 0.19,
  ],
  se: [0.249, 0.074, 1.367, 1.473, 0.122, 0.091, 0.254, 0.121, 0.024, 0.009, 0.014, 0.083, 0.117],
  alpha: 1.077,
  alphaSe: 0.117,
  negLogLik: 3198.7,
};

function load() {
  return parseCsv(readFileSync(FILE, 'utf8')).dataset;
}

describe.skipIf(!existsSync(FILE))(
  'Cameron & Trivedi (2013), Table 3.4: NB1 and NB2 for doctor visits',
  () => {
    it('NB1 by maximum likelihood reproduces the estimates, robust SEs, alpha and log-likelihood', async () => {
      const r = await regressionR(load(), input({ nbVariance: 'nb1' }));
      expect(r.coefficients.map((c) => c.term)[0]).toMatch(/Intercept/);
      r.coefficients.forEach((c, i) => {
        expect(c.est, c.term).toBeCloseTo(NB1.est[i], 2);
        expect(Math.abs(c.se - NB1.se[i]), c.term).toBeLessThan(6e-4);
      });
      expect(r.fit.nbAlpha!).toBeCloseTo(NB1.alpha, 3);
      expect(Math.abs(r.fit.nbAlphaSe! - NB1.alphaSe)).toBeLessThan(6e-4);
      expect(Math.abs(-r.fit.logLik - NB1.negLogLik)).toBeLessThan(0.1);
      expect(r.nbVariance).toBe('nb1');
    }, 600_000);

    it('NB2 (glm.nb) gives the NB2 column: alpha = 1/theta, robust SEs', async () => {
      const r = await regressionR(load(), input({}));
      r.coefficients.forEach((c, i) => {
        expect(c.est, c.term).toBeCloseTo(NB2.est[i], 2);
        expect(Math.abs(c.se - NB2.se[i]), c.term).toBeLessThan(6e-4);
      });
      expect(1 / r.fit.theta!).toBeCloseTo(NB2.alpha, 3);
      expect(Math.abs(-r.fit.logLik - NB2.negLogLik)).toBeLessThan(0.1);
    }, 600_000);

    it('the exported script writes the NB1 likelihood out', async () => {
      const s = await regressionScriptR(load(), input({ nbVariance: 'nb1' }));
      expect(s).toContain('dnbinom(y, size = mu / a, mu = mu, log = TRUE)');
      expect(s).not.toContain('glm.nb(');
    }, 300_000);
  },
);
