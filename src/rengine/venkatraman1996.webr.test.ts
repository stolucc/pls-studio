// Venkatraman & Begg (1996), Biometrika 83(4): 835–848, https://dx.doi.org/10.1093/biomet/83.4.835,
// Example 4.1 (Table 4): 72 pigmented skin lesions scored clinically (test X) and with a dermoscope (test Y), with
// melanoma on biopsy. The paper compares the two ROC curves with its permutation test on ranks: statistic E = 64
// (the sum over classification points of the difference in total errors), two-sided P = 0.88 from 1000 permutations.
// The table below is Table 4 joined on the patient identifier; its errors reproduce the paper's e_k column exactly.
// Tolerance: E is exact. P is Monte Carlo: the paper's 1000 permutations and the card's 2000 each carry an SE of
// about 0.01, so the card's P must lie within 0.035 (three SEs of the difference) of 0.88. The paper's 0.88 matches
// counting only permuted statistics above E (0.884 in 20,000 permutations); pROC, and so the card, also counts those
// equal to E (0.903), the usual convention.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { rocR, type RocInput } from './roc';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// patient identifier, clinical score (X), dermoscopic score (Y), melanoma (1 = yes)
const TABLE_4: [number, number, number, number][] = [
  [1, -1.571, -1.941, 1],
  [2, -3.412, -4.933, 0],
  [3, 2.398, 0.916, 1],
  [4, -1.622, -2.857, 0],
  [5, -4.363, -6.524, 0],
  [6, -4.788, -6.568, 0],
  [7, -2.254, -1.443, 0],
  [8, -2.763, 0.032, 1],
  [9, -4.576, -4.131, 0],
  [10, -2.716, -5.297, 0],
  [11, -4.764, -3.476, 0],
  [12, -0.055, 2.146, 1],
  [13, -1.677, 1.279, 0],
  [14, 1.183, -0.805, 0],
  [15, -2.293, -0.939, 0],
  [16, 0.183, -0.314, 0],
  [17, -3.503, -1.121, 0],
  [18, -2.245, -3.641, 0],
  [19, -4.06, -4.399, 0],
  [20, -0.091, 0.483, 0],
  [21, -2.089, -2.73, 0],
  [23, -4.952, -3.808, 0],
  [24, -0.079, -0.656, 0],
  [25, -2.389, -1.118, 0],
  [26, -4.023, -3.493, 0],
  [27, -1.43, 1.548, 0],
  [28, -3.221, -5.783, 0],
  [29, -4.376, -3.799, 0],
  [30, 0.406, -0.435, 1],
  [31, 0.786, 2.111, 1],
  [32, 0.314, 0.887, 1],
  [33, -2.871, -3.244, 0],
  [34, -5.881, -7.103, 0],
  [35, 3.032, 3.258, 1],
  [36, -1.112, -0.395, 0],
  [37, 0.298, -0.323, 0],
  [38, -1.738, -3.24, 0],
  [39, 0.359, 0.258, 1],
  [40, -3.221, -5.418, 0],
  [41, 1.407, -0.476, 1],
  [43, -3.471, -3.502, 0],
  [44, -1.057, -2.609, 0],
  [45, -2.408, -3.831, 0],
  [46, -3.06, -4.621, 0],
  [47, 1.631, 1.695, 1],
  [48, -2.102, -3.545, 0],
  [49, -0.052, -0.119, 1],
  [50, 1.751, 1.262, 0],
  [51, -1.623, -1.932, 0],
  [52, -1.714, -2.22, 0],
  [53, 1.939, 2.407, 1],
  [54, -1.597, -1.728, 0],
  [55, -4.717, -4.315, 0],
  [56, 1.491, 0.247, 1],
  [57, -2.457, -2.808, 0],
  [58, 1.007, 0.593, 0],
  [59, -3.776, -4.108, 0],
  [60, -1.924, -0.676, 0],
  [62, -3.835, -4.782, 0],
  [63, -0.441, -1.847, 0],
  [64, -1.174, -0.744, 1],
  [65, -5.164, -6.344, 0],
  [66, 1.195, -0.77, 1],
  [67, -1.75, -4.206, 0],
  [68, -0.973, 0.241, 1],
  [69, -1.726, -2.085, 0],
  [70, -0.961, -1.472, 1],
  [72, -4.412, -4.986, 0],
  [73, 2.762, 1.563, 1],
  [74, -1.193, -0.998, 0],
  [76, -0.421, 1.873, 1],
  [77, 1.939, 0.399, 1],
];

const data: Dataset = {
  names: ['clinical', 'dermoscope', 'melanoma'],
  cols: [1, 2, 3].map((j) => Float64Array.from(TABLE_4, (row) => row[j])),
};

const INPUT: RocInput = {
  response: 'melanoma',
  positive: null,
  source: 'column',
  predictor: 'clinical',
  predictors: [],
  direction: 'auto',
  ciMethod: 'delong',
  bootN: 2000,
  cutpoint: 'youden',
  compare: 'paired',
  compareMethod: 'venkatraman',
  predictor2: 'dermoscope',
  group: '',
  pauc: null,
  seed: 1,
  confidence: 0.95,
};

describe('Venkatraman & Begg (1996), Example 4.1', () => {
  it('compares the clinical and dermoscopic ROC curves as the paper does', async () => {
    same('Table 4: lesions', TABLE_4.length, 72);
    same('Table 4: melanomas', TABLE_4.filter((row) => row[3] === 1).length, 21);
    const r = await rocR(data, INPUT);
    const c = r.comparison;
    expect(c).toBeDefined();
    same('test', c!.method, 'venkatraman');
    same('E', c!.statistic, 64);
    near('two-sided P (1000 permutations in the paper)', c!.p, 0.88, 0.035);
  }, 600_000);
});
