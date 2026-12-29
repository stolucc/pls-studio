// Edwards, D. (2000). Introduction to Graphical Modelling (2nd ed.). Springer. Section 3.1.6, "Example:
// Mathematics Marks": the examination marks of 88 students in five subjects (Mardia, Kent & Bibby 1979),
// mechanics (V), vectors (W), algebra (X), analysis (Y) and statistics (Z). MIM prints the empirical
// covariances (divisor N), the correlations and the partial correlations (pp. 46–47). The covariance matrix is
// the network card's matrix input here; its correlation and partial-correlation networks must give the
// printed matrices (three decimals; the covariances' own rounding moves the partial correlations by at most
// .0004).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { networkR } from './network';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const NAMES = ['mechanics', 'vectors', 'algebra', 'analysis', 'statistics'];

// "MIM->print s": empirical counts, means and covariances (lower triangle, p. 46).
const COV_LOWER = [
  [302.293],
  [125.777, 170.878],
  [100.425, 84.19, 111.603],
  [105.065, 93.597, 110.839, 217.876],
  [116.071, 97.887, 120.486, 153.768, 294.372],
];

// "MIM->print uv": the correlations, then the partial correlations (lower triangles, p. 47).
const COR_LOWER = [
  [1],
  [0.553, 1],
  [0.547, 0.61, 1],
  [0.409, 0.485, 0.711, 1],
  [0.389, 0.436, 0.665, 0.607, 1],
];
const PCOR_LOWER = [
  [1],
  [0.329, 1],
  [0.23, 0.281, 1],
  [-0.002, 0.078, 0.432, 1],
  [0.025, 0.02, 0.357, 0.253, 1],
];

function full(lower: number[][]): number[][] {
  const p = lower.length;
  const m: number[][] = [];
  for (let i = 0; i < p; i += 1) {
    m.push([]);
    for (let j = 0; j < p; j += 1) {
      m[i].push(i >= j ? lower[i][j] : lower[j][i]);
    }
  }
  return m;
}

const DATA: Dataset = {
  names: NAMES,
  cols: [],
  moments: { S: full(COV_LOWER), n: 88 },
};

function expectNetwork(weights: number[][], printed: number[][]): void {
  const want = full(printed);
  for (let a = 0; a < NAMES.length; a += 1) {
    for (let b = a + 1; b < NAMES.length; b += 1) {
      near(`edge ${NAMES[a]}–${NAMES[b]}`, weights[a][b], want[a][b], 0.0006);
    }
  }
}

describe('Edwards (2000), section 3.1.6: the mathematics marks networks', () => {
  it('the partial-correlation network equals MIM’s partial correlations', async () => {
    const r = await networkR(DATA, {
      vars: NAMES,
      estimator: 'pcor',
      corMethod: 'cor',
      missing: 'pairwise',
      gamma: 0.5,
      boot: { samples: 0, seed: 1 },
    });
    expect(r.matrix).toBe(true);
    expect(r.n).toBe(88);
    expectNetwork(r.weights, PCOR_LOWER);
    // The block Edwards points out: (analysis, statistics) against (mechanics, vectors) is close to zero.
    for (const [a, b] of [
      [0, 3],
      [0, 4],
      [1, 3],
      [1, 4],
    ]) {
      expect(Math.abs(r.weights[a][b])).toBeLessThan(0.08);
    }
  }, 600_000);

  it('the correlation network equals MIM’s correlations', async () => {
    const r = await networkR(DATA, {
      vars: NAMES,
      estimator: 'cor',
      corMethod: 'cor',
      missing: 'pairwise',
      gamma: 0.5,
      boot: { samples: 0, seed: 1 },
    });
    expect(r.n).toBe(88);
    expectNetwork(r.weights, COR_LOWER);
  }, 600_000);
});
