// Finney & DiStefano (2013), "Nonnormal and categorical data in structural equation modeling", in Hancock &
// Mueller (eds.), Structural Equation Modeling: A Second Course, 2nd ed., ch. 11: the 4 x 4 table of two
// self-esteem items (Table 11.3, N = 120) and what the chapter computes from it: each item's skewness and kurtosis
// (Table 11.1), the Pearson correlation .551 and the polychoric correlation .649 (p. 458).

import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { exploreR } from './explore';
import { correlationR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** Table 11.3: SATISFIED (rows) by QUALITIES (columns), categories 1 (strongly disagree) to 4 (strongly agree). */
const TABLE = [
  [2, 1, 1, 0],
  [0, 8, 6, 2],
  [1, 15, 26, 8],
  [1, 3, 9, 37],
];
function cases(): Dataset {
  const sat: number[] = [];
  const qual: number[] = [];
  TABLE.forEach((row, i) =>
    row.forEach((count, j) => {
      for (let k = 0; k < count; k++) {
        sat.push(i + 1);
        qual.push(j + 1);
      }
    }),
  );
  return {
    names: ['SATISFIED', 'QUALITIES'],
    cols: [Float64Array.from(sat), Float64Array.from(qual)],
  };
}

it('Table 11.1: skewness and kurtosis of each item (SPSS’s G1 and G2)', async () => {
  const r = await exploreR(cases(), {
    vars: ['SATISFIED', 'QUALITIES'],
    frequencies: [],
    group: '',
    percentiles: [],
    quantileType: 7,
    normality: false,
    confidence: 0.95,
  });
  const [sat, qual] = r.stats;
  same('n', sat.n, 120);
  near('SATISFIED skewness', sat.skewness!, -0.812, 0.0005);
  near('SATISFIED kurtosis', sat.kurtosis!, 0.154, 0.0005);
  near('QUALITIES skewness', qual.skewness!, -0.514, 0.0005);
  near('QUALITIES kurtosis', qual.kurtosis!, -0.726, 0.0005);
}, 300_000);

it('p. 458: the Pearson correlation .551 and the polychoric correlation .649', async () => {
  const run = (method: 'pearson' | 'polychoric') =>
    correlationR(cases(), {
      vars: ['SATISFIED', 'QUALITIES'],
      method,
      alternative: 'two.sided',
      deletion: 'pairwise',
      confidence: 0.95,
    });
  const pearson = await run('pearson');
  near('Pearson r', pearson.pairs[0].r, 0.551, 0.0005);
  const poly = await run('polychoric');
  expect(poly.ordinal).toEqual(['SATISFIED', 'QUALITIES']);
  near('polychoric r', poly.pairs[0].r, 0.649, 0.0005);
}, 300_000);
