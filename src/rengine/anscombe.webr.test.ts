// Anscombe (1973), "Graphs in statistical analysis", The American Statistician 27(1), 17–21: four datasets of 11
// points (printed in the paper, and R's `anscombe`) that share every usual summary, as the paper tables it for all
// four: mean of x 9.0, mean of y 7.5, the regression y = 3 + 0.5x, residual SS 13.75 on 9 df, estimated SE of the
// slope 0.118, r = 0.816 and R² = 0.667 (the table as reproduced by Dallal, Duke STA 290 notes). Anscombe built the
// data to share these to about 3 significant digits (dataset 2: R² 0.6662, residual SS 13.776), so every
// comparison is to 0.25%.

import { afterAll, beforeAll, describe, it } from 'vitest';
import { olsLine } from '../analyses/chartStats';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { regressionR } from './regression';
import { correlationR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const X = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
const QUARTET: [number[], number[]][] = [
  [X, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]],
  [X, [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74]],
  [X, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]],
  [
    [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8],
    [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89],
  ],
];

/** 3 significant digits: 0.25% of the printed value. */
const digits3 = (v: number) => Math.abs(v) * 0.0025;

describe.each(QUARTET.map((q, i) => [i + 1, q] as const))(
  'Anscombe (1973), dataset %i',
  (_, [x, y]) => {
    const data: Dataset = { names: ['x', 'y'], cols: [Float64Array.from(x), Float64Array.from(y)] };

    it('Pearson correlation: r = 0.816 on 11 cases', async () => {
      const r = await correlationR(data, {
        vars: ['x', 'y'],
        method: 'pearson',
        alternative: 'two.sided',
        deletion: 'pairwise',
        confidence: 0.95,
      });
      const p = r.pairs[0];
      same('n', p.n, 11);
      near('r', p.r, 0.816, digits3(0.816));
    }, 300_000);

    it('simple regression: y = 3 + 0.5x, SE of the slope 0.118, R² 0.667, residual SD √(13.75/9)', async () => {
      const r = await regressionR(data, {
        outcome: 'y',
        predictors: ['x'],
        categorical: [],
        interactions: [],
        family: 'gaussian',
        link: 'identity',
        trials: '',
        weights: '',
        se: 'model',
        cluster: '',
        confidence: 0.95,
      });
      const b = (term: string) => r.coefficients.find((c) => c.term === term)!;
      near('intercept', b('(Intercept)').est, 3, digits3(3));
      near('slope', b('x').est, 0.5, digits3(0.5));
      near('SE of the slope', b('x').se, 0.118, digits3(0.118));
      near('R²', r.fit.r2!, 0.667, digits3(0.667));
      // (residual SS on 9 df, from the residual SD)
      near('residual SS', r.fit.sigma! ** 2 * 9, 13.75, digits3(13.75));
    }, 300_000);

    // (the paper's point: four scatterplots with the same least-squares line; the chart card draws it)
    it('the scatterplot’s least-squares line: y = 3 + 0.5x, r = 0.816', () => {
      const l = olsLine(Float64Array.from(x), Float64Array.from(y))!;
      same('n', l.n, 11);
      near('line: intercept', l.intercept, 3, digits3(3));
      near('line: slope', l.slope, 0.5, digits3(0.5));
      near('line: r', l.r, 0.816, digits3(0.816));
    });
  },
);
