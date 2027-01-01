// Zhou, X.-H., Obuchowski, N. A., & McClish, D. K. (2011). Statistical methods in diagnostic medicine (2nd ed.).
// Wiley, section 4.2.6.1 (Case Study 3): magnetic resonance angiography (MRA) ratings on a 5-point scale by
// radiologist 4 for significant carotid stenosis, Table 4.6 (62 patients with and 101 without stenosis).
// The book prints the nonparametric ROC area 0.913 (variance 0.000514, DeLong et al. 1988, SAS PROC LOGISTIC) and
// the nonparametric partial area up to the false-positive rate of the rating 4 cutoff (FPR 23/101, about 0.23),
// summed trapezoids by its equation (4.83): [19 × (14 × 0.5 + 42) + 4 × (42 × 0.5)] / (101 × 62) = 0.162.
// The counts are the book's Table 4.6.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { rocR, type RocInput } from './roc';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** Table 4.6: the number of patients at each MRA rating (1–5), with and without significant stenosis. */
const STENOSIS = [1, 2, 3, 14, 42];
const NO_STENOSIS = [38, 25, 15, 19, 4];

function mra(): Dataset {
  const d: number[] = [];
  const rating: number[] = [];
  for (const [status, counts] of [
    [0, NO_STENOSIS],
    [1, STENOSIS],
  ] as const) {
    counts.forEach((n, k) => {
      for (let i = 0; i < n; i++) {
        d.push(status);
        rating.push(k + 1);
      }
    });
  }
  return { names: ['d', 'mra'], cols: [Float64Array.from(d), Float64Array.from(rating)] };
}

const input = (p: Partial<RocInput>): RocInput => ({
  response: 'd',
  positive: null,
  source: 'column',
  predictor: 'mra',
  predictors: [],
  direction: '<',
  ciMethod: 'delong',
  bootN: 1000,
  cutpoint: 'youden',
  compare: 'none',
  compareMethod: 'delong',
  predictor2: '',
  group: '',
  pauc: null,
  seed: 1,
  confidence: 0.95,
  ...p,
});

describe('Zhou, Obuchowski & McClish (2011), Case Study 3: MRA for carotid stenosis', () => {
  const source = () =>
    cite({
      label:
        'Zhou, X.-H., Obuchowski, N. A., & McClish, D. K. (2011). Statistical methods in diagnostic medicine (2nd ed.). Wiley, section 4.2.6.1 (Case Study 3, Table 4.6): nonparametric ROC area and partial area of radiologist 4’s MRA ratings',
      url: 'https://dx.doi.org/10.1002/9780470906514',
    });

  it('the nonparametric area and its DeLong variance, as printed', async () => {
    source();
    const d = mra();
    expect(d.cols[0].length).toBe(163);
    const r = await rocR(d, input({}));
    expect(r.cases).toBe(62);
    near('AUC', r.auc, 0.913, 5e-4);
    near('its variance (DeLong)', r.aucSe ** 2, 0.000514, 5e-7);
  }, 600_000);

  it('the trapezoid partial area up to the false-positive rate of rating 4 (23/101), as printed', async () => {
    source();
    const r = await rocR(
      mra(),
      input({ pauc: { focus: 'specificity', from: 78 / 101, to: 1, correct: false } }),
    );
    expect(r.partial!.method ?? 'trapezoid').not.toBe('empirical');
    // The book's equation (4.83) in exact arithmetic, and its printed 0.162.
    near('partial AUC, FPR 0 to 23/101 (exact)', r.partial!.value, 1015 / 6262, 1e-10);
    near('partial AUC, FPR 0 to 23/101 (printed)', r.partial!.value, 0.162, 5e-4);
  }, 600_000);
});
