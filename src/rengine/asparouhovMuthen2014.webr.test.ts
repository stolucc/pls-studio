// Asparouhov, T., & Muthén, B. (2014), "Multiple-group factor analysis alignment", Structural Equation Modeling 21(4),
// 495–508: the alignment card's Mplus method (R ps_alignment, align_mplus) on the authors' data for 26 ESS countries
// (tradition–conformity, 4 items; Mplus web note 18, downloaded to .cache by npm run data:fetch, not kept here)
// against the authors' Mplus output in the same archive ("7.11 schmidt 26 ml fixed-22 reordered.out" and
// "… free reordered.out"): the aligned factor means and variances (printed to 3 decimals), the best loss and each
// item's contribution to it. The configural model is fitted by lavaan with FIML, as Mplus's TYPE = MIXTURE with
// KNOWNCLASS fits it; the reference group of FIXED(22) is the 22nd class, country 25.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALIGNMENT_ESS } from '../examples/remote/source';
import { remoteTestData } from '../examples/testData';
import { cite, near, same } from '../validation/record';
import { alignmentR, type AlignmentInput, type AlignmentResult } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const SOURCE = {
  label:
    'Asparouhov, T., & Muthén, B. (2014). Multiple-group factor analysis alignment. Structural Equation Modeling, 21(4), 495–508; the authors’ Mplus output of web note 18',
  url: 'https://doi.org/10.1080/10705511.2014.919210',
};

// Mplus's KNOWNCLASS order (country codes) and its printed results
const COUNTRIES = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 30,
];
const VARIANCES = [
  0.879, 1.032, 1.191, 0.859, 1.038, 1.052, 1.307, 0.827, 0.884, 1.037, 1.395, 1.306, 0.866, 0.942,
  0.959, 1.628, 1.044, 0.924, 0.83, 0.816, 0.716, 0.975, 1.288, 0.735, 0.714, 1.391,
];
const FIXED = {
  means: [
    0.113, -0.284, 0.326, -0.472, 0.159, 0.352, 0.197, 0.12, -0.231, 0.338, 0.306, 0.099, -0.31,
    -0.112, -0.187, 0.128, -0.211, 0.386, 0.007, -0.143, 0.605, 0.0, 0.916, -0.323, -0.183, 0.243,
  ],
  loss: 1115.7328,
  lambda: [158.121, 134.042, 113.305, 33.941],
  nu: [229.849, 199.831, 213.806, 32.836],
};
const FREE = {
  means: [
    0.166, -0.229, 0.379, -0.419, 0.212, 0.405, 0.251, 0.173, -0.178, 0.391, 0.359, 0.152, -0.256,
    -0.058, -0.134, 0.182, -0.157, 0.439, 0.061, -0.09, 0.657, 0.054, 0.969, -0.27, -0.129, 0.297,
  ],
  loss: 1115.502,
  lambda: [158.121, 134.042, 113.305, 33.941],
  nu: [228.49, 200.586, 214.145, 32.871],
};

const input = (reference?: string): AlignmentInput => ({
  factors: [{ name: 'traco', indicators: ['ipmodst', 'imptrad', 'ipfrule', 'ipbhprp'] }],
  group: 'country',
  power: { lambda: 0.5, nu: 0.5 },
  scale: { lambda: 1, nu: 1 },
  tolerance: { lambda: 0.4, nu: 0.2 },
  weights: 'sqrtN',
  estimator: 'ML',
  missing: 'fiml',
  method: 'mplus',
  ...(reference ? { reference } : {}),
});

function check(r: AlignmentResult, want: typeof FIXED) {
  const f = r.factors[0];
  same('groups', r.groups.length, 26);
  same(
    'N',
    r.n.reduce((a, b) => a + b, 0),
    49894,
  );
  COUNTRIES.forEach((code, k) => {
    const g = r.groups.indexOf(String(code));
    expect(g, `country ${code}`).toBeGreaterThanOrEqual(0);
    // (Mplus prints 3 decimals)
    near(`country ${code}: factor mean`, f.mean[g], want.means[k], 6e-4);
    near(`country ${code}: factor variance`, f.sd[g] ** 2, VARIANCES[k], 6e-4);
  });
  near('loss at its minimum', f.fopt, want.loss, 2e-3);
  want.lambda.forEach((v, j) =>
    near(`${f.items[j]}: contribution of the loadings`, f.contribution!.lambda[j], v, 5e-3),
  );
  want.nu.forEach((v, j) =>
    near(`${f.items[j]}: contribution of the intercepts`, f.contribution!.nu[j], v, 5e-3),
  );
  expect(f.converged).toBe(true);
  // (how many of the 30 starts reach it differs between webR and desktop R: the same minimum, other paths)
  expect(f.startsAtBest).toBeGreaterThanOrEqual(1);
  expect(r.method).toBe('mplus');
}

describe('Asparouhov & Muthén (2014): alignment of tradition–conformity in 26 ESS countries', () => {
  it('ALIGNMENT = FIXED(22): Mplus’s aligned means, variances, loss and item contributions', async () => {
    cite(SOURCE);
    const r = await alignmentR(remoteTestData(ALIGNMENT_ESS), input('25'));
    same('reference group', r.reference ?? '', '25');
    check(r, FIXED);
    // the reference group's mean is 0, the variances multiply to 1
    same('reference mean', r.factors[0].mean[r.groups.indexOf('25')], 0);
    near(
      'product of the variances',
      r.factors[0].sd.reduce((p, s) => p * s * s, 1),
      1,
      1e-8,
    );
  }, 1_800_000);

  it('ALIGNMENT = FREE: every mean estimated, as Mplus gives them', async () => {
    cite(SOURCE);
    const r = await alignmentR(remoteTestData(ALIGNMENT_ESS), input());
    expect(r.reference).toBeNull();
    check(r, FREE);
  }, 1_800_000);

  it('refuses a reference group that is not one of the groups', async () => {
    await expect(alignmentR(remoteTestData(ALIGNMENT_ESS), input('99'))).rejects.toThrow(
      /reference group is not one of the groups/,
    );
  }, 1_800_000);
});
