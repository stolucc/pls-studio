// The dominance analysis bridge (R ps_dominance) against Azen & Budescu (2003), Psychological Methods 8, pp. 134–136:
// their hypothetical example with four predictors, given as a population correlation matrix (Table 1). Data built
// with that sample correlation matrix give every subset R² exactly, so Tables 2 and 3 must reproduce to their three
// printed decimals. Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { near } from '../validation/record';
import { dominanceR } from './dominance';
import { asDataset, exactCorrelation } from './exactCorrelation';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

describe('Azen & Budescu (2003): dominance analysis of the hypothetical example', () => {
  // Table 1: Y, X1, X2, X3, X4
  const C = [
    [1, 0.6, 0.3, 0.4, 0.5],
    [0.6, 1, 0.8, 0.1, 0.3],
    [0.3, 0.8, 1, 0.1, 0.1],
    [0.4, 0.1, 0.1, 1, 0.5],
    [0.5, 0.3, 0.1, 0.5, 1],
  ];
  const names = ['Y', 'X1', 'X2', 'X3', 'X4'];

  it('Tables 2 and 3: R², general and conditional dominance, β; complete dominance as the text says', async () => {
    const r = await dominanceR(asDataset(names, exactCorrelation(C, 200)), {
      outcome: 'Y',
      predictors: ['X1', 'X2', 'X3', 'X4'],
      loss: 0.01,
    });
    const D = 0.0005; // three printed decimals
    near('R² of the full model', r.r2, 0.584, D);
    [0.292, 0.076, 0.095, 0.121].forEach((g, i) => near(`general X${i + 1}`, r.general[i], g, D));
    const conditional = [
      [0.36, 0.3, 0.263, 0.246],
      [0.09, 0.074, 0.069, 0.071],
      [0.16, 0.095, 0.063, 0.061],
      [0.25, 0.152, 0.073, 0.01],
    ];
    conditional.forEach((row, i) =>
      row.forEach((v, k) => near(`conditional X${i + 1}, k = ${k}`, r.conditional[i][k], v, D)),
    );
    [0.905, -0.466, 0.291].forEach((b, i) => near(`β X${i + 1}`, r.beta[i], b, D));
    // β4 is 0.12950 (0.1294964): Table 2 prints 0.130, rounding the rounded 0.1295
    near('β X4 (printed 0.130)', r.beta[3], 0.1295, 0.00005);
    // "X1 completely dominates X2 as well as X3 and X4; complete dominance cannot be established between X2 and X3,
    // X2 and X4, or X3 and X4"
    for (const j of [1, 2, 3]) expect(r.complete[0][j], `X1 over X${j + 1}`).toBe(1);
    for (const [i, j] of [
      [1, 2],
      [1, 3],
      [2, 3],
    ]) {
      const share = r.complete[i][j]!;
      expect(share > 0 && share < 1, `X${i + 1} and X${j + 1}: undetermined (${share})`).toBe(true);
    }
  }, 600_000);
});
