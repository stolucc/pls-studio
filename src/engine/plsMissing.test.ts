// PLS with missing values against seminr 2.6.0's mean replacement
// (scripts/validation/pls_checks.R): mobi with 15 values deleted in each of
// IMAG1, CUEX2, PERQ3, CUSA1 and CUSL2; Mode A composites, path weighting.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './dataset';
import { estimatePls } from './pls';
import type { ModelSpec } from './types';

const DIR = join(__dirname, '__fixtures__', 'plsChecks');
const data = parseCsv(readFileSync(join(DIR, 'mobi_na.csv'), 'utf8')).dataset;
const ref = JSON.parse(readFileSync(join(DIR, 'seminr_mean_replacement.json'), 'utf8'));

const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const composite = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'composite' as const,
  indicators,
});
const spec: ModelSpec = {
  constructs: [
    composite('Image', items('IMAG', 5)),
    composite('Expectation', items('CUEX', 3)),
    composite('Quality', items('PERQ', 7)),
    composite('Satisfaction', items('CUSA', 3)),
    composite('Loyalty', items('CUSL', 3)),
  ],
  paths: [
    ['Image', 'Expectation'],
    ['Image', 'Satisfaction'],
    ['Image', 'Loyalty'],
    ['Expectation', 'Quality'],
    ['Expectation', 'Satisfaction'],
    ['Quality', 'Satisfaction'],
    ['Satisfaction', 'Loyalty'],
  ].map(([from, to]) => ({ from, to })),
};

describe('PLS with missing values vs seminr (mean replacement)', () => {
  const res = estimatePls(data, spec, { missing: 'mean' });
  const ci = (n: string) => res.constructs.indexOf(n);

  it('keeps every case', () => {
    expect(res.n).toBe(ref.n);
    expect(res.droppedRows).toBe(0);
  });

  it('matches paths, R², adjusted R², weights, loadings and reliabilities', () => {
    for (const [from, row] of Object.entries(ref.paths as Record<string, Record<string, number>>))
      for (const [to, v] of Object.entries(row))
        if (v !== 0) expect(res.pathCoef[ci(from)][ci(to)], `${from} → ${to}`).toBeCloseTo(v, 6);
    for (const [k, v] of Object.entries(ref.rSquared.Rsq as Record<string, number>))
      expect(res.rSquared[ci(k)], `R² ${k}`).toBeCloseTo(v, 6);
    for (const [k, v] of Object.entries(ref.rSquared.AdjRsq as Record<string, number>))
      expect(res.adjRSquared[ci(k)], `adj. R² ${k}`).toBeCloseTo(v, 6);
    res.indicators.forEach((ind, i) => {
      expect(res.weights[i], `weight ${ind.name}`).toBeCloseTo(ref.weights[ind.name], 6);
      expect(res.loadings[i], `loading ${ind.name}`).toBeCloseTo(ref.loadings[ind.name], 6);
    });
    for (const [k, q] of Object.entries(
      ref.reliability as Record<string, { alpha: number; rhoA: number; rhoC: number; AVE: number }>,
    )) {
      const mine = res.quality[ci(k)];
      expect(mine.alpha, `α ${k}`).toBeCloseTo(q.alpha, 6);
      expect(mine.rhoA, `ρA ${k}`).toBeCloseTo(q.rhoA, 6);
      expect(mine.rhoC, `ρC ${k}`).toBeCloseTo(q.rhoC, 6);
      expect(mine.ave, `AVE ${k}`).toBeCloseTo(q.AVE, 6);
    }
  });
});
