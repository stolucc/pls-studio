// Agresti, Categorical Data Analysis (2nd ed., 2002), the 1991 General Social Survey's party identification by
// gender (females 279 Democrat, 73 Independent, 225 Republican; males 165, 47, 191), as Agresti's own companion page
// for the book prints its analysis (S-PLUS/R output, 2001-12-28): Pearson X² = 7.0095 on 2 df (p = 0.0301), the
// likelihood-ratio G² = 7.002594 (the independence model's residual deviance) and the expected frequencies.
// https://web.archive.org/web/2016/http://users.stat.ufl.edu/~aa/cda2/Splus/partyaffil/partyaffil.html

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { contingencyR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** Half a unit in the last printed place. */
const printed = (decimals: number) => 0.5 * 10 ** -decimals;

describe('Agresti (2002): party identification by gender, test of independence', () => {
  it('reproduces X², G², their df and p, and the expected frequencies', async () => {
    // (one row per cell with its count; codes 1, 2, ... of the text columns)
    const cells: [number, number, number][] = [
      [1, 1, 279],
      [1, 2, 73],
      [1, 3, 225],
      [2, 1, 165],
      [2, 2, 47],
      [2, 3, 191],
    ];
    const data: Dataset = {
      names: ['gender', 'party', 'count'],
      cols: [0, 1, 2].map((j) => Float64Array.from(cells, (c) => c[j])),
      categories: {
        gender: ['female', 'male'],
        party: ['Democrat', 'Independent', 'Republican'],
      },
    };
    const r = await contingencyR(data, {
      rows: 'gender',
      columns: 'party',
      counts: 'count',
      confidence: 0.95,
    });
    same('N', r.n, 980);
    near('X²', r.chisq.stat, 7.0095, printed(4));
    same('df', r.chisq.df as number, 2);
    near('p', r.chisq.p, 0.0301, printed(4));
    near('G²', r.likelihoodRatio.stat, 7.002594, printed(6));
    same('G² df', r.likelihoodRatio.df, 2);
    const expected = [
      [261.41633, 70.65306, 244.93061],
      [182.58367, 49.34694, 171.06939],
    ];
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 3; j++)
        near(
          `expected ${r.rowLevels[i]}, ${r.colLevels[j]}`,
          r.expected[i][j],
          expected[i][j],
          printed(5),
        );
  }, 300_000);
});
