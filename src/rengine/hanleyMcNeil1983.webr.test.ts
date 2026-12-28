// Hanley, J. A., & McNeil, B. J. (1983). A method of comparing the areas under receiver operating characteristic
// curves derived from the same cases. Radiology, 148(3), 839–843: the CT ratings (1 = definitely normal ... 5 or
// 6 = definitely abnormal) of 58 normal and 54 abnormal phantoms under two reconstruction modalities. Stata's
// [R] roccomp manual, example 2 ("Independent data", data ct3), treats the two modalities as two independent
// samples and prints the table of counts and the comparison:
//   mod 1: Obs 112, ROC area 0.8828, Std. err. 0.0317, 95% CI 0.82067 to 0.94498
//   mod 2: Obs 112, ROC area 0.9302, Std. err. 0.0256, 95% CI 0.88005 to 0.98042
//   H0: area(1) = area(2), chi2(1) = 1.35, Prob > chi2 = 0.2447
// The chi-square is the square of DeLong's unpaired statistic against the normal distribution: the card's default.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { rocR, type RocInput } from './roc';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// The table of counts by modality, status and rating (Stata's table command in the manual).
const COUNTS: Record<1 | 2, { normal: number[]; abnormal: number[] }> = {
  1: { normal: [12, 28, 8, 6, 4, 0], abnormal: [1, 3, 6, 13, 22, 9] },
  2: { normal: [31, 19, 5, 3, 0, 0], abnormal: [3, 2, 5, 19, 15, 10] },
};

function ctData(): Dataset {
  const status: number[] = [];
  const rating: number[] = [];
  const mod: number[] = [];
  for (const m of [1, 2] as const) {
    for (const [s, counts] of [
      [0, COUNTS[m].normal],
      [1, COUNTS[m].abnormal],
    ] as const) {
      counts.forEach((n, r) => {
        for (let i = 0; i < n; i++) {
          status.push(s);
          rating.push(r + 1);
          mod.push(m);
        }
      });
    }
  }
  return {
    names: ['status', 'rating', 'mod'],
    cols: [status, rating, mod].map((x) => Float64Array.from(x)),
  };
}

const INPUT: RocInput = {
  response: 'status',
  positive: null,
  source: 'column',
  predictor: 'rating',
  predictors: [],
  direction: '<',
  ciMethod: 'delong',
  bootN: 2000,
  cutpoint: 'youden',
  compare: 'groups',
  compareMethod: 'delong',
  predictor2: '',
  group: 'mod',
  pauc: null,
  seed: 1,
  confidence: 0.95,
};

describe('Hanley & McNeil (1983) CT data, Stata’s roccomp example 2: two independent ROC curves', () => {
  it('reproduces the areas, their standard errors and the chi-square test of equal areas', async () => {
    const d = ctData();
    expect(d.cols[0].length).toBe(224);
    const k = (await rocR(d, INPUT)).comparison!;
    same('reference', k.reference ?? '', 'normal');
    expect(k.groups).toEqual([1, 2]);
    near('area, mod 1', k.aucs[0], 0.8828, 5e-5);
    near('area, mod 2', k.aucs[1], 0.9302, 5e-5);
    near('chi2(1)', k.statistic ** 2, 1.35, 5e-3);
    near('Prob > chi2', k.p, 0.2447, 5e-5);
    expect(k.df).toBeNull();

    // each modality's own curve: the area, DeLong's standard error and the asymptotic normal interval
    for (const [m, area, se, lo, hi] of [
      [1, 0.8828, 0.0317, 0.82067, 0.94498],
      [2, 0.9302, 0.0256, 0.88005, 0.98042],
    ] as const) {
      const one: Dataset = {
        names: ['status', 'rating'],
        cols: [0, 1].map((j) => d.cols[j].filter((_, i) => d.cols[2][i] === m)),
      };
      const r = await rocR(one, { ...INPUT, compare: 'none', group: '' });
      near(`mod ${m}: area`, r.auc, area, 5e-5);
      near(`mod ${m}: std. err.`, r.aucSe, se, 5e-5);
      near(`mod ${m}: lower`, r.aucCi.low, lo, 5e-6);
      near(`mod ${m}: upper`, r.aucCi.high, hi, 5e-6);
    }
  }, 600_000);
});
