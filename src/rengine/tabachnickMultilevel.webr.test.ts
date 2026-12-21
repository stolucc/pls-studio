// Tabachnick & Fidell (2013), section 15.7: the three-level intercept-only model of annoyance by aircraft noise
// (nights in people in houses), against the SPSS MIXED output of Table 15.25. The book's data file is downloaded at
// use (examples/remote); the home-screen example's card options are the ones tested.
//
// Tables 15.26 and 15.27 (the models with predictors) are not checked: the book's descriptives show two missing
// LATENCY values, but the MIXED degrees of freedom imply all 747 nights, and no completion of the two values
// reproduces the printed estimates (NIGHTLEQ .0437).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TABACHNICK_MLM } from '../examples/remote/source';
import { exampleTestData } from '../examples/testData';
import { PACKAGE_EXAMPLES, panelPreset } from '../examples/packages';
import { against, example as exampleCheck, near, same } from '../validation/record';
import { lmmR, lmmScriptR, type LmmInput } from './mixed';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** Within half a unit of the last printed digit. */
const tol = (digits: number) => 0.5 * 10 ** -digits;

describe('Tabachnick & Fidell (2013), section 15.7: three-level intercept-only model (SPSS MIXED, Table 15.25)', () => {
  it('−2LL, AIC, BIC, the three variances with their Wald tests and intervals', async () => {
    const id = 'tabachnick-ch15-multilevel';
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
    exampleCheck(id, {
      title: ex.title,
      method: 'Longitudinal',
      packages: ['lme4'],
      definition: ex,
    });
    against({
      label:
        'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 15.7, Table 15.25: the SPSS MIXED output printed in the book',
      url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
      level: 'published',
    });
    expect(ex.data.remote).toBe(TABACHNICK_MLM);
    const input = panelPreset(ex.panel!) as unknown as LmmInput;
    const data = exampleTestData(ex)!;
    const r = await lmmR(data, input);
    same('nights', r.n, 747);
    same('people', r.levels![0].units, 50);
    same('houses', r.levels![1].units, 24);
    same('free parameters', r.npar!, 4);
    near('−2 log-likelihood', -2 * r.logLik, 2307.764, tol(3));
    near('AIC', r.aic, 2315.764, tol(3));
    near('BIC', r.bic, 2334.228, tol(3));
    // Estimates of covariance parameters: estimate, std. error, Wald z, p, 95% interval (7 and 3 decimals).
    const BOOK: [string, number, number, number, number, number, number][] = [
      ['Residual', 1.120963, 0.0599997, 18.683, 0.0, 1.0093239, 1.2449502],
      ['SUBNO', 0.2860726, 0.1044476, 2.739, 0.006, 0.1398605, 0.5851367],
      ['HOUSE', 0.4114774, 0.1789685, 2.299, 0.021, 0.1754378, 0.9650918],
    ];
    for (const [group, est, se, z, p, lo, hi] of BOOK) {
      const x = r.random.find((v) => v.group === group)!;
      near(`${group} variance`, x.variance, est, 2e-6);
      near(`${group} SE`, x.se!, se, 2e-6);
      near(`${group} Wald z`, x.z!, z, tol(3));
      near(`${group} p`, x.p!, p, tol(3));
      near(`${group} CI low`, x.ciLow!, lo, 2e-6);
      near(`${group} CI high`, x.ciHigh!, hi, 2e-6);
    }
    // The script reproduces the same fit.
    const script = await lmmScriptR(data, input);
    expect(script).toContain('mlr_fit(');
    expect(script).toContain('steps = 20');
  }, 600_000);

  it('refuses the Wald tests with REML', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'tabachnick-ch15-multilevel')!;
    const input = {
      ...(panelPreset(ex.panel!) as unknown as LmmInput),
      estimation: 'REML',
    } as LmmInput;
    await expect(lmmR(exampleTestData(ex)!, input)).rejects.toThrow(
      'Wald tests of the variances go with ML estimation.',
    );
  }, 300_000);
});
