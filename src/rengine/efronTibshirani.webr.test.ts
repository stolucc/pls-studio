// Efron & Tibshirani (1993), An Introduction to the Bootstrap: the mouse data of Table 2.1 on the t-test card's
// bootstrap. The book's bootstrap numbers come from its own random resamples (B = 1400 and 1000), so the card's,
// with 20,000 resamples, are compared within the Monte Carlo error of both; the ideal bootstrap standard error of a
// mean (the plug-in standard deviation over √n, the limit as B grows) is known exactly and checked more tightly.
//   WEBR_TESTS=1 npx vitest run src/rengine/efronTibshirani.webr.test.ts

import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import type { ResamplingOptions } from './resampling';
import { regressionR } from './regression';
import { correlationR, ttestR, type TTestInput } from './tests';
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

describe('Efron & Tibshirani (1993): bootstrap of the law school correlation (Tables 3.1 and 6.1)', () => {
  beforeEach(() =>
    cite({
      label:
        'Efron, B., & Tibshirani, R. J. (1993). An Introduction to the Bootstrap. Chapman & Hall/CRC: Table 3.1 and Table 6.1 (law school data)',
      url: 'https://doi.org/10.1201/9780429246593',
    }),
  );
  const LSAT = [576, 635, 558, 578, 666, 580, 555, 661, 651, 605, 653, 575, 545, 572, 594];
  const GPA = [
    3.39, 3.3, 2.81, 3.03, 3.44, 3.07, 3.0, 3.43, 3.36, 3.13, 3.12, 2.74, 2.76, 2.88, 2.96,
  ];

  it('r = .776 with bootstrap SE .132 (Table 6.1, B = 3200; cases resampled as pairs)', async () => {
    const r = await correlationR(
      { names: ['LSAT', 'GPA'], cols: [Float64Array.from(LSAT), Float64Array.from(GPA)] },
      {
        vars: ['LSAT', 'GPA'],
        method: 'pearson',
        alternative: 'two.sided',
        deletion: 'pairwise',
        confidence: 0.95,
        resampling: { ...RESAMPLING, permutation: false },
        seed: 1993,
      },
    );
    const b = r.pairs[0].bootstrap!;
    near('correlation', b.estimate, 0.776, 0.0005);
    // Table 6.1's estimates settle between .131 and .133 from B = 800 on; the card's 20,000 resamples have a Monte
    // Carlo SD of about .001 for the SE, the book's 3200 about .002: 3 SD of both ≈ .007.
    near('bootstrap SE (Table 6.1, B = 3200)', b.se, 0.132, 0.007, { monteCarlo: true });
  }, 600_000);
});

// Chapter 9: the hormone data (Table 9.1), amount of hormone left in 27 devices after hrs of wear, three lots.
// Tables 9.2 and 9.3 print the least-squares fits with both standard errors (divisor n and n − p); bootstrapping
// pairs (the cases) with B = 800 gave 0.77 and 0.0045 (eq. 9.33). Resampling the residuals has the ideal standard
// error se-hat with divisor n (eq. 9.30: 0.83 and 0.0043), which 20,000 resamples reach within their Monte Carlo
// error; the book's pairs values are its own 800 draws, so they are matched within theirs (about 3%).
const HRS = [
  99, 152, 293, 155, 196, 53, 184, 171, 52, 376, 385, 402, 29, 76, 296, 151, 177, 209, 119, 188,
  115, 88, 58, 49, 150, 107, 125,
];
const AMOUNT = [
  25.8, 20.5, 14.3, 23.2, 20.6, 31.1, 20.9, 20.9, 30.4, 16.3, 11.6, 11.8, 32.5, 32.0, 18.0, 24.1,
  26.5, 25.8, 28.8, 22.0, 29.7, 28.9, 32.8, 32.5, 25.4, 31.7, 28.5,
];
const hormone: Dataset = {
  names: ['hrs', 'amount', 'lot'],
  cols: [
    Float64Array.from(HRS),
    Float64Array.from(AMOUNT),
    Float64Array.from(HRS, (_, i) => Math.floor(i / 9) + 1),
  ],
  categories: { lot: ['A', 'B', 'C'] },
};
const hormoneFit = (predictors: string[], resampling?: ResamplingOptions) =>
  regressionR(hormone, {
    outcome: 'amount',
    predictors,
    categorical: predictors.includes('lot') ? ['lot'] : [],
    interactions: [],
    family: 'gaussian',
    link: 'logit',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
    ...(resampling ? { resampling, seed: 1993 } : {}),
  });

describe('Efron & Tibshirani (1993), chapter 9: bootstrapping the hormone regression', () => {
  beforeEach(() =>
    cite({
      label:
        'Efron, B., & Tibshirani, R. J. (1993). An Introduction to the Bootstrap, chapter 9 (the hormone data, Tables 9.1–9.3, eqs. 9.30 and 9.33)',
      url: 'https://doi.org/10.1201/9780429246593',
    }),
  );

  it('Tables 9.2 and 9.3: the least-squares fits', async () => {
    const r = await hormoneFit(['hrs']);
    const [b0, b1] = r.coefficients;
    near('β0', b0.est, 34.17, 0.005);
    near('β1', b1.est, -0.0574, 0.00005);
    near('se β0 (n − p)', b0.se, 0.87, 0.005);
    near('se β1 (n − p)', b1.se, 0.0045, 0.00005);
    const lots = await hormoneFit(['hrs', 'lot']);
    const at = (t: string) => lots.coefficients.find((c) => c.term === t)!;
    const a = at('(Intercept)').est;
    near('β_A', a, 32.13, 0.005);
    near('β_B', a + lots.coefficients.find((c) => /lot.*B/.test(c.term))!.est, 36.11, 0.005);
    near('β_C', a + lots.coefficients.find((c) => /lot.*C/.test(c.term))!.est, 35.6, 0.005);
    near('β1 with lots', at('hrs').est, -0.0601, 0.00005);
    near('se β1 with lots (n − p)', at('hrs').se, 0.0035, 0.00005);
  }, 600_000);

  it('bootstrapping pairs (eq. 9.33) and residuals (eq. 9.30)', async () => {
    const pairs = await hormoneFit(['hrs'], RESAMPLING);
    near('pairs: se β0', pairs.bootstrap!.rows[0].se, 0.77, 0.04);
    near('pairs: se β1', pairs.bootstrap!.rows[1].se, 0.0045, 0.0003);
    const res = await hormoneFit(['hrs'], { ...RESAMPLING, residuals: true });
    // eq. 9.30: the ideal bootstrap SE is se-hat with the divisor n, sqrt((n − p)/n) times the usual one
    const shrink = Math.sqrt(25 / 27);
    const usual = (await hormoneFit(['hrs'])).coefficients;
    near('residuals: se β0', res.bootstrap!.rows[0].se, usual[0].se * shrink, 0.012);
    near('residuals: se β1', res.bootstrap!.rows[1].se, usual[1].se * shrink, 0.00007);
    near('residuals: se β0 as printed', res.bootstrap!.rows[0].se, 0.83, 0.015);
    // (the pairs and residual SEs differ here by more than either's Monte Carlo error)
    near(
      'residuals vs pairs differ',
      res.bootstrap!.rows[0].se - pairs.bootstrap!.rows[0].se,
      0.09,
      0.03,
    );
  }, 600_000);
});
