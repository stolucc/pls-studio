// Cattaneo, M. D. (2010). Efficient semiparametric estimation of multi-valued treatment effects under
// ignorability. Journal of Econometrics, 155(2), 138–154: the effect of a mother's smoking (mbsmoke) on
// birthweight (bweight, grams) in 4,642 births. Stata's [CAUSAL] teffects ipw manual fits inverse-probability
// weights from a probit propensity score on mmarried, mage, mage², fbaby and medu:
//   teffects ipw (bweight) (mbsmoke mmarried c.mage##c.mage fbaby medu, probit)
//     ATE  −230.6886, robust std. err. 25.81524
//   ..., atet
//     ATET −225.1773, robust std. err. 23.66458
// Stata's standard errors account for the estimated propensity score (M-estimation), as WeightIt's
// lm_weightit does. The data are Stata's cattaneo2.dta (an excerpt of Almond, Chay & Lee 2005), without a
// licence: they are read from .cache/cattaneo2010/cattaneo2.csv (mage2 = mage²), and the test is skipped
// without it.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DATA_CACHE } from '../examples/testData';
import { near } from '../validation/record';
import { matchR, matchScriptR, type MatchInput } from './match';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'cattaneo2010', 'cattaneo2.csv');

const input = (p: Partial<MatchInput>): MatchInput => ({
  treatment: 'mbsmoke',
  covariates: ['mmarried', 'mage', 'mage2', 'fbaby', 'medu'],
  outcome: 'bweight',
  method: 'weighting',
  distance: 'glm',
  estimand: 'ATE',
  ratio: 1,
  caliper: null,
  replace: false,
  seed: 1,
  confidence: 0.95,
  effectModel: 'ipw',
  link: 'probit',
  ...p,
});

describe.skipIf(!existsSync(FILE))('Cattaneo (2010), Stata’s teffects ipw: probit weights', () => {
  const data = () => parseCsv(readFileSync(FILE, 'utf8')).dataset;

  it('reproduces the ATE and the ATET with their standard errors', async () => {
    const d = data();
    expect(d.cols[0].length).toBe(4642);
    for (const [estimand, est, se] of [
      ['ATE', -230.6886, 25.81524],
      ['ATT', -225.1773, 23.66458],
    ] as const) {
      const r = await matchR(d, input({ estimand }));
      expect(r.link).toBe('probit');
      near(`${estimand}: effect`, r.effect!.est, est, 5e-4);
      near(`${estimand}: SE`, r.effect!.se, se, 5e-5);
    }
  }, 600_000);

  it('the logit propensity score gives a different effect', async () => {
    const r = await matchR(data(), input({ link: undefined }));
    expect(r.link ?? 'logit').toBe('logit');
    expect(Math.abs(r.effect!.est - -230.6886)).toBeGreaterThan(0.01);
  }, 600_000);

  it('the exported script fits the probit propensity score', async () => {
    const s = await matchScriptR(data(), input({}));
    expect(s).toContain('link = "probit"');
    expect(s).toContain('probit regression');
  }, 600_000);
});
