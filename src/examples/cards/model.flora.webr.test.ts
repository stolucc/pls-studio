// Monte Carlo cards of cards/model.ts: Flora & Curran (2004), Models 3 and 4 (two factors of five or ten ordinal
// indicators, normal latent responses). Each card's design run in R (modelHarness.ts) and compared with the paper's
// mean loading, mean factor correlation and χ² rejection rates of full WLS. Slow: run with WEBR_TESTS=1 WEBR_SLOW=1.
// 500 samples per cell: about ±.01 for a mean estimate at N = 100 and ±.02 to ±.04 for a rejection rate.

import { afterAll, beforeAll, expect } from 'vitest';
import { slowIt } from '../../rengine/webrSlow';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near, same } from '../../validation/record';
import { mcCardRun, type McCardRun } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const SOURCE = {
  label:
    'Flora & Curran (2004): full WLS, mean loading and factor correlation, and χ² rejection of the true model, Models 3 and 4, normal y*',
  level: 'published',
  url: 'https://doi.org/10.1037/1082-989X.9.4.466',
} as const;

/** The mean estimate of every loading (all are .7), and the factor correlation. */
const loading = (run: McCardRun, estimator: string, p: number, n: number) => {
  const keys = Array.from({ length: p }, (_, i) => [
    `loading:F1:x${i + 1}`,
    `loading:F2:y${i + 1}`,
  ]).flat();
  return keys.reduce((t, k) => t + run.row(estimator, k, n).mean, 0) / keys.length;
};
const phi = (run: McCardRun, estimator: string, n: number) =>
  run.row(estimator, 'cov:F1:F2', n).mean;
const reject = (run: McCardRun, estimator: string, n: number) =>
  run.row(estimator, 'fit:chisq', n).rejection!;

slowIt(
  'flora-curran-ten: full WLS overestimates and over-rejects in small samples, robust WLS does not',
  async () => {
    const run = await mcCardRun('flora-curran-ten');
    against(SOURCE);
    const paper = [
      [100, 0.744, 0.363, 0.7429],
      [200, 0.727, 0.339, 0.378],
      [500, 0.712, 0.316, 0.156],
      [1000, 0.706, 0.308, 0.096],
    ];
    for (const [n, l, f, r] of paper) {
      near(`full WLS mean loading, N = ${n}`, loading(run, 'Full WLS', 5, n), l, 0.01);
      near(`full WLS factor correlation, N = ${n}`, phi(run, 'Full WLS', n), f, 0.02);
      near(`full WLS χ² rejection, N = ${n}`, reject(run, 'Full WLS', n), r, 0.04);
      near(`robust WLS mean loading, N = ${n}`, loading(run, 'CB-WLSMV', 5, n), 0.7, 0.01);
    }
  },
  7_200_000,
);

slowIt(
  'flora-curran-twenty: full WLS fails at N = 200 and still over-rejects at 500',
  async () => {
    const run = await mcCardRun('flora-curran-twenty');
    against(SOURCE);
    const full200 = run.row('Full WLS', 'loading:F1:x1', 200);
    same('full WLS failing at N = 200', full200.failed, 500);
    same('full WLS replications kept at N = 200', full200.reps, 0);
    const paper = [
      [500, 0.745, 0.359, 0.978],
      [1000, 0.723, 0.328, 0.638],
    ];
    for (const [n, l, f, r] of paper) {
      near(`full WLS mean loading, N = ${n}`, loading(run, 'Full WLS', 10, n), l, 0.01);
      near(`full WLS factor correlation, N = ${n}`, phi(run, 'Full WLS', n), f, 0.02);
      near(`full WLS χ² rejection, N = ${n}`, reject(run, 'Full WLS', n), r, 0.045);
    }
    for (const n of [200, 500, 1000])
      expect(Math.abs(loading(run, 'CB-WLSMV', 10, n) - 0.7), `robust WLS at ${n}`).toBeLessThan(
        0.01,
      );
  },
  7_200_000,
);
