// Efron & Tibshirani (1993), An Introduction to the Bootstrap: the mouse data of Table 2.1 on the t-test card's
// bootstrap. The book's bootstrap numbers come from its own random resamples (B = 1400 and 1000), so the card's,
// with 20,000 resamples, are compared within the Monte Carlo error of both; the ideal bootstrap standard error of a
// mean (the plug-in standard deviation over √n, the limit as B grows) is known exactly and checked more tightly.
//   WEBR_TESTS=1 npx vitest run src/rengine/efronTibshirani.webr.test.ts

import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import type { ResamplingOptions } from './resampling';
import { ttestR, type TTestInput } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const TREATMENT = [94, 197, 16, 38, 99, 141, 23];
const CONTROL = [52, 104, 146, 10, 51, 30, 40, 27, 46];
const B = 20_000;

const mice: Dataset = {
  names: ['days', 'group'],
  cols: [
    Float64Array.from([...TREATMENT, ...CONTROL]),
    Float64Array.from([...TREATMENT.map(() => 1), ...CONTROL.map(() => 2)]),
  ],
  categories: { group: ['Treatment', 'Control'] },
};

const RESAMPLING: ResamplingOptions = {
  trimmed: false,
  trim: 0.2,
  bootstrap: true,
  permutation: false,
  resamples: B,
};
const T: Omit<TTestInput, 'type' | 'vars'> = {
  pairs: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: false,
  alternative: 'two.sided',
  confidence: 0.95,
  resampling: RESAMPLING,
  seed: 1993,
};

/** The ideal bootstrap SE of a mean: the plug-in SD (divisor n) over √n. */
function idealSe(x: number[]): number {
  const m = x.reduce((a, b) => a + b, 0) / x.length;
  const v = x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length;
  return Math.sqrt(v / x.length);
}

describe('Efron & Tibshirani (1993): bootstrap of the mouse data (Table 2.1)', () => {
  beforeEach(() =>
    cite({
      label:
        'Efron, B., & Tibshirani, R. J. (1993). An Introduction to the Bootstrap. Chapman & Hall/CRC: Table 2.1, eq. 8.11 and Table 13.1 (mouse data)',
      url: 'https://doi.org/10.1201/9780429246593',
    }),
  );

  it('difference of the means: 30.63 with bootstrap SE 26.85 (eq. 8.11, B = 1400; groups resampled separately)', async () => {
    const r = await ttestR(mice, { ...T, type: 'independent', vars: ['days'], group: 'group' });
    const b = r.rows[0].resampling!.bootstrap!;
    near('difference of the means', b.estimate, 30.63, 0.005);
    // Ideal SE √(23.37² + 13.33²) = 26.90; the card's 20,000 resamples are within ~0.13 of it (3 SE: 0.4).
    const ideal = Math.hypot(idealSe(TREATMENT), idealSe(CONTROL));
    near('bootstrap SE vs the ideal bootstrap SE', b.se, ideal, 0.4, { monteCarlo: true });
    // The book's 26.85 has Monte Carlo SD ≈ 26.85/√(2·1399) = 0.51; with the card's 0.13, 3 SD of both ≈ 1.6.
    near('bootstrap SE vs the book (B = 1400)', b.se, 26.85, 1.6, { monteCarlo: true });
  }, 600_000);

  it('mean of the treated mice: the 2.5, 5, 95 and 97.5% bootstrap percentiles of Table 13.1 (B = 1000)', async () => {
    for (const [confidence, low, high] of [
      [0.95, 45.9, 135.4],
      [0.9, 49.7, 126.7],
    ] as const) {
      const r = await ttestR(
        { names: ['days'], cols: [Float64Array.from(TREATMENT)] },
        { ...T, type: 'one', vars: ['days'], confidence },
      );
      const b = r.rows[0].resampling!.bootstrap!;
      near('mean of the treated mice', b.estimate, 86.86, 0.005);
      near('ideal bootstrap SE (23.37)', b.se, idealSe(TREATMENT), 0.4, { monteCarlo: true });
      // A tail percentile of 1000 resamples has Monte Carlo SD ≈ √(p(1−p)/B)/f ≈ 1.6–2.3 here (f: the density of
      // the bootstrap distribution, ≈ normal with SD 23.4, at that percentile); 3 SD: 5 at 5/95%, 7 at 2.5/97.5%.
      const tol = confidence === 0.95 ? 7 : 5;
      near(`${(100 * (1 - confidence)) / 2}% percentile`, b.percLow, low, tol, {
        monteCarlo: true,
      });
      near(`${(100 * (1 + confidence)) / 2}% percentile`, b.percHigh, high, tol, {
        monteCarlo: true,
      });
    }
  }, 600_000);
});
