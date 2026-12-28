// Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.), chapter 7, the longitudinal
// measurement model of Job Satisfaction: four measures (A–D) before and after an intervention, N = 250, the residuals
// of each measure correlated over time (Figure 7.2, Mplus and LISREL). Table 7.7:
//   equal form                χ²(15) =  2.09                       RMSEA .000  SRMR .010  CFI 1.00
//   equal factor loadings     χ²(18) =  3.88, Δχ²(3) =  1.79       RMSEA .000  SRMR .014  CFI 1.00
//   equal indicator intercepts χ²(21) = 7.25, Δχ²(3) =  3.37       RMSEA .000  SRMR .026  CFI 1.00
//   equal error variances     χ²(25) = 90.73, Δχ²(4) = 83.48      RMSEA .103  SRMR .037  CFI 0.96
// The book prints the correlations, means and SDs (Figure 7.2), not the data: ML depends on the data through their
// moments alone, so the card runs on 250 rows with exactly those means and that covariance matrix.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/brown2015longitudinal (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, expect, it } from 'vitest';
import { longInvarianceAnalysis } from '../analyses/invariance';
import type { AnalysisCtx } from '../analyses/types';
import { exactData } from '../engine/exactData';
import type { Dataset } from '../engine/types';
import { DEFAULT_SETTINGS } from '../model/project';
import { near, same } from '../validation/record';
import type { LongInvarianceResult } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const NAMES = ['A1', 'B1', 'C1', 'D1', 'A2', 'B2', 'C2', 'D2'];
// Figure 7.2
const LOWER = [
  [1],
  [0.736, 1],
  [0.731, 0.648, 1],
  [0.771, 0.694, 0.7, 1],
  [0.685, 0.512, 0.496, 0.508, 1],
  [0.481, 0.638, 0.431, 0.449, 0.726, 1],
  [0.485, 0.442, 0.635, 0.456, 0.743, 0.672, 1],
  [0.508, 0.469, 0.453, 0.627, 0.759, 0.689, 0.695, 1],
];
const MEANS = [1.5, 1.32, 1.45, 1.41, 6.6, 6.42, 6.56, 6.31];
const SD = [1.94, 2.03, 2.05, 1.99, 2.61, 2.66, 2.59, 2.55];
const cov = NAMES.map((_, a) =>
  NAMES.map((_, b) => (a >= b ? LOWER[a][b] : LOWER[b][a]) * SD[a] * SD[b]),
);

it('Brown (2015), Table 7.7: longitudinal invariance of Job Satisfaction over two occasions, form to error variances', async () => {
  const rows = exactData(cov, 250, 2015);
  const data: Dataset = {
    names: NAMES,
    cols: NAMES.map((_, j) => Float64Array.from(rows, (r) => r[j] + MEANS[j])),
  };
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: { ...DEFAULT_SETTINGS, method: 'cbsem', estimator: 'ML', missing: 'casewise' },
    pls: null,
    projectName: 'p',
  };
  const o = {
    ...longInvarianceAnalysis.defaults(ctx),
    factor: 'JobSatisfaction',
    occasions: [NAMES.slice(0, 4), NAMES.slice(4)],
    lag: 'all' as const,
  };
  expect(longInvarianceAnalysis.blocked(o, ctx)).toBeNull();
  const r = (await longInvarianceAnalysis.run(o, ctx, () => {})) as LongInvarianceResult;
  expect(r.warnings).toEqual([]);
  same('N', r.n, 250);
  const printed: [string, number, number, number | null, number, number, number][] = [
    // level, χ², df, Δχ², RMSEA, SRMR, CFI
    ['configural', 2.09, 15, null, 0, 0.01, 1],
    ['metric', 3.88, 18, 1.79, 0, 0.014, 1],
    ['scalar', 7.25, 21, 3.37, 0, 0.026, 1],
    ['strict', 90.73, 25, 83.48, 0.103, 0.037, 0.96],
  ];
  same('levels', r.levels.map((l) => l.level).join(' '), 'configural metric scalar strict');
  printed.forEach(([level, chisq, df, diff, rmsea, srmr, cfi], k) => {
    const l = r.levels[k];
    near(`${level}: χ²`, l.chisq, chisq, 5e-3);
    same(`${level}: df`, l.df, df);
    // Brown's Δχ² is the difference of the rounded χ² values (90.73 − 7.25 = 83.48; unrounded 83.472)
    if (diff !== null) near(`${level}: Δχ²`, l.chisqDiff!, diff, 1e-2);
    near(`${level}: RMSEA`, l.rmsea, rmsea, 5e-4);
    near(`${level}: SRMR`, l.srmr, srmr, 5e-4);
    near(`${level}: CFI`, l.cfi, cfi, 5e-3);
  });
}, 600_000);
