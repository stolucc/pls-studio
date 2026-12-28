// Wang, T., Merkle, E. C., & Zeileis, A. (2014). Score-based tests of measurement invariance: use in practice.
// Frontiers in Psychology, 5, 438: the youth gratitude questionnaire (GQ-6, five items; psychotools::YouthGratitude,
// the 1327 complete cases), one factor with its loadings equal over six age groups, the four shared loadings tested
// along age group with strucchange::sctest (vcov = "info"), set.seed(1090) before each call. Printed (section 3):
//   LMuo f(efp) = 31.4, p = 0.05018
//   DM p = 0.03804, CvM p = 0.11557, maxLM p = 0.00414
//   WDMo p = 0.059, maxLMo p = 0.097
// Merkle, Fan & Zeileis (2014, Psychometrika 79(4), 569–584) print the ordinal statistics of the same model:
// WDMo = 2.91, maxLMo = 11.16 (their p, .060 and .096, from another random seed).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/wang2014 (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { near, same } from '../validation/record';
import { rCall } from './bridge';
import { scoreTestR, type ScoreFn, type ScoreScale } from './scoretest';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// The rows of the 1327 complete cases (1-based), as the reference script lists them
const ROWS: number[] = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'scoretest', 'reference.json'),
    'utf8',
  ),
).published.rows;

const GQ6: ModelSpec = {
  constructs: [
    {
      name: 'f1',
      type: 'factor',
      mode: 'A',
      indicators: ['gq6_1', 'gq6_2', 'gq6_3', 'gq6_4', 'gq6_5'],
    },
  ],
  paths: [],
  multigroup: { column: 'agegroup', invariance: 'metric', free: [] },
};

it('Wang, Merkle & Zeileis (2014): the score-based tests of the GQ-6 loadings along age group, as printed', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'psychotools', name: 'YouthGratitude', na: [] },
    'psychotools',
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) =>
      Float64Array.from(ROWS, (i) => (typeof c[i - 1] === 'number' ? (c[i - 1] as number) : NaN)),
    ),
  };
  const printed: [ScoreFn, ScoreScale, number, number | null][] = [
    // test, scale of the covariate, printed p (its decimals set the tolerance), printed statistic
    ['LMuo', 'categorical', 0.05018, 31.4],
    ['DM', 'continuous', 0.03804, null],
    ['CvM', 'continuous', 0.11557, null],
    ['maxLM', 'continuous', 0.00414, null],
    ['WDMo', 'ordinal', 0.059, 2.91],
    ['maxLMo', 'ordinal', 0.097, 11.16],
  ];
  for (const [fn, scale, p, statistic] of printed) {
    const r = await scoreTestR(
      { data, spec: GQ6, missing: 'casewise', estimator: 'ML', interaction: 'product' },
      { covariate: 'agegroup', scale, fn, sets: ['loadings'], seed: 1090, nrep: 50000 },
    );
    same(`${fn}: N`, r.n, 1327);
    same(`${fn}: parameters tested`, r.params.length, 4);
    const decimals = String(p).split('.')[1].length;
    // (to one unit of the last printed decimal: CvM's p, interpolated in strucchange's table of critical values, is
    // 0.115580 with strucchange 1.6-0 against the printed 0.11557)
    near(`${fn}: p`, r.p, p, 10 ** -decimals);
    if (statistic !== null)
      near(`${fn}: statistic`, r.statistic, statistic, statistic < 10 ? 0.005 : 0.05);
  }
}, 1_800_000);
