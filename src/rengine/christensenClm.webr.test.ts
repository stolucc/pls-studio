// Christensen, R. H. B. (2019), "Cumulative link models for ordinal regression with the R package ordinal" (the
// package's article, section 4.4, p. 27): the soup data's sureness ratings (1–6, n = 1,847) on the product (PRODID,
// six levels) with a complementary log-log link, fitted by ordinal::clm, 10 parameters, log-likelihood −2677.4,
// AIC 5374.8. The regression card fits it by MASS::polr (method = "cloglog"), an independent implementation; the
// data as the 6 × 6 table of sureness by product with the counts as frequency weights (the same likelihood as the
// 1,847 rows), since ordinal is not one of the app's packages.

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { regressionR, type RegressionInput } from './regression';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const SOURCE = {
  label:
    'Christensen, R. H. B. (2019). Cumulative link models for ordinal regression with the R package ordinal (the package’s article), section 4.4',
  url: 'https://cran.r-project.org/package=ordinal/vignettes/clm_article.pdf',
};

// table(SURENESS, PRODID) of ordinal's soup, column by column (PRODID 1–6, SURENESS 1–6 within each)
const FREQ = [
  132, 161, 65, 41, 121, 219, 36, 42, 22, 19, 58, 192, 12, 13, 4, 15, 19, 121, 19, 23, 10, 14, 24,
  95, 18, 10, 10, 5, 26, 116, 11, 11, 4, 4, 29, 126,
];
const soup: Dataset = {
  names: ['SURENESS', 'PRODID', 'n'],
  cols: [
    Float64Array.from(FREQ, (_, i) => (i % 6) + 1),
    Float64Array.from(FREQ, (_, i) => Math.floor(i / 6) + 1),
    Float64Array.from(FREQ),
  ],
};

const input: RegressionInput = {
  outcome: 'SURENESS',
  predictors: ['PRODID'],
  categorical: ['PRODID'],
  interactions: [],
  family: 'ordinal',
  link: 'cloglog',
  trials: '',
  weights: 'n',
  se: 'model',
  cluster: '',
  confidence: 0.95,
};

describe('Christensen (2019): a cumulative link model with a complementary log-log link (soup)', () => {
  it('reproduces the log-likelihood and AIC of clm(SURENESS ~ PRODID, link = "cloglog")', async () => {
    cite(SOURCE);
    const r = await regressionR(soup, input);
    same(
      'parameters (5 thresholds, 5 product effects)',
      r.thresholds.length + r.coefficients.length,
      10,
    );
    near('log-likelihood', r.fit.logLik, -2677.4, 0.05);
    near('AIC', r.fit.aic, 5374.8, 0.05);
    // (clm's estimates on the same data, ordinal 2026.7-26: polr's agree to the optimisers' tolerance)
    const clm = [0.64598, 1.08594, 0.6121, 0.97718, 1.19218];
    clm.forEach((v, i) => near(`PRODID ${i + 2}`, r.coefficients[i].est, v, 1e-3));
  }, 600_000);
});
