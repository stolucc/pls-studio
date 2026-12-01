// Monte Carlo cards of cards/model.ts: Marsh, Hau & Wen (2004), Hu & Bentler's simple model with one (M1) or two
// (M2) factor correlations fixed at 0, against Table 1A (means and rejection rates by N). Run through the card's
// design in R (modelHarness.ts). Slow: run with WEBR_TESTS=1 WEBR_SLOW=1. Their population values:
// populations.test.ts.

import { afterAll, beforeAll } from 'vitest';
import { slowIt } from '../../rengine/webrSlow';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near } from '../../validation/record';
import { mcCardRun } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const N = [150, 250, 500, 1000, 2500, 5000];

/** Table 1A per index: the mean at each N and the % rejected by the cutoff (χ²: the mean χ²/df and the α = .05 test). */
interface Rows {
  mean: number[];
  reject: number[];
}
const TABLE_1A: Record<'m1' | 'm2', Record<'tli' | 'cfi' | 'srmr' | 'chisq', Rows>> = {
  m1: {
    tli: { mean: [0.96, 0.962, 0.963, 0.963, 0.963, 0.963], reject: [28, 15.5, 4.5, 0, 0, 0] },
    cfi: { mean: [0.966, 0.968, 0.969, 0.969, 0.969, 0.969], reject: [18, 5, 0, 0, 0, 0] },
    srmr: {
      mean: [0.144, 0.14, 0.137, 0.136, 0.136, 0.136],
      reject: [100, 100, 100, 100, 100, 100],
    },
    chisq: {
      mean: [1.395, 1.623, 2.219, 3.393, 6.973, 12.942],
      reject: [73.5, 96, 100, 100, 100, 100],
    },
  },
  m2: {
    tli: {
      mean: [0.947, 0.949, 0.95, 0.951, 0.951, 0.951],
      reject: [50, 52.5, 48.5, 47.5, 40, 33.5],
    },
    cfi: { mean: [0.955, 0.957, 0.958, 0.958, 0.958, 0.958], reject: [36, 23.5, 15, 2, 0, 0] },
    srmr: {
      mean: [0.173, 0.168, 0.166, 0.165, 0.165, 0.165],
      reject: [100, 100, 100, 100, 100, 100],
    },
    chisq: {
      mean: [1.518, 1.829, 2.624, 4.206, 9.019, 17.017],
      reject: [92, 100, 100, 100, 100, 100],
    },
  },
};

slowIt(
  'marsh-golden cards: acceptable misspecified models pass the cutoffs more often as N grows; χ² rejects them (Table 1A)',
  async () => {
    const source = {
      label:
        'Marsh, Hau & Wen (2004), Structural Equation Modeling 11(3), Table 1A: simple structure, normal data, ML, 200 replications at each N; M1 φ21 = 0, M2 φ21 = φ31 = 0 (CFI for RNI)',
      level: 'published',
      url: 'https://doi.org/10.1207/s15328007sem1103_2',
    } as const;
    for (const [id, model, df] of [
      ['marsh-golden-m1', 'm1', 88],
      ['marsh-golden-m2', 'm2', 89],
    ] as const) {
      const run = await mcCardRun(id);
      against(source);
      const table = TABLE_1A[model];
      N.forEach((n, i) => {
        for (const index of ['tli', 'cfi', 'srmr'] as const) {
          const row = run.row('CB-ML', `fit:${index}`, n);
          // means: within about three Monte Carlo SEs (SD / √200); SRMR also carries the paper's EQS rounding
          near(
            `${model.toUpperCase()} mean ${index.toUpperCase()} at N = ${n}`,
            row.mean,
            table[index].mean[i],
            index === 'srmr' ? 0.004 : 0.005,
          );
          // rejection rates: binomial SE at most .035
          near(
            `${model.toUpperCase()} % rejected by ${index.toUpperCase()} at N = ${n}`,
            100 * row.rejection!,
            table[index].reject[i],
            11,
          );
        }
        const chi = run.row('CB-ML', 'fit:chisq', n);
        const ratio = table.chisq.mean[i];
        near(
          `${model.toUpperCase()} mean χ²/df at N = ${n}`,
          chi.mean / df,
          ratio,
          0.04 + 0.02 * ratio,
        );
        near(
          `${model.toUpperCase()} % rejected by the χ² test at N = ${n}`,
          100 * chi.rejection!,
          table.chisq.reject[i],
          11,
        );
      });
    }
  },
  7_200_000,
);
