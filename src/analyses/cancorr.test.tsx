// @vitest-environment happy-dom
// The canonical correlation card: options from files, what blocks a run, and the view (numbers from Tabachnick &
// Fidell's small-sample example, Table 12.5; the computation itself is checked in rengine/multivariate.webr.test.ts).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { CancorrResult } from '../rengine/multivariate';
import { cancorrAnalysis as t } from './cancorr';
import type { AnalysisCtx } from './types';

const data = {
  names: ['a', 'b', 'c', 'd'],
  cols: [0, 1, 2, 3].map((k) => Float64Array.from({ length: 8 }, (_, i) => (i * (k + 1)) % 7)),
};
const ctx = { data, info: null, settings: DEFAULT_SETTINGS, pls: null } as unknown as AnalysisCtx;
const base = t.defaults(ctx);

const test = (lambda: number, chisq: number, df: number, p: number) => ({
  lambda,
  chisq,
  df,
  p,
  f: 1,
  df1: df,
  df2: 10,
  pf: p,
});
const result: CancorrResult = {
  set1: ['TS', 'TC'],
  set2: ['BS', 'BC'],
  n: 8,
  correlations: [
    { r: 0.914, adjusted: 0.89, se: 0.06 },
    { r: 0.762, se: 0.15 },
  ],
  tests: [test(0.069, 12.045, 4, 0.017), test(0.419, 3.918, 1, 0.048)],
  between: [
    [0.758, -0.341],
    [0.11, 0.857],
  ],
  standardized1: [
    [-0.625, 0.797],
    [0.686, 0.746],
  ],
  standardized2: [
    [-0.482, 0.878],
    [0.901, 0.437],
  ],
  raw1: [
    [-0.23, 0.293],
    [0.249, 0.27],
  ],
  raw2: [
    [-0.17, 0.309],
    [0.372, 0.18],
  ],
  loadings1: [
    [-0.736, 0.677],
    [0.787, 0.617],
  ],
  loadings2: [
    [-0.436, 0.9],
    [0.876, 0.482],
  ],
  cross1: [
    [-0.673, 0.516],
    [0.719, 0.471],
  ],
  cross2: [
    [-0.399, 0.686],
    [0.801, 0.367],
  ],
  own1: [0.58, 0.42],
  opposite1: [0.485, 0.244],
  own2: [0.479, 0.521],
  opposite2: [0.4, 0.303],
  warnings: [],
  engine: { package: 'stats', version: '4.5.1' },
};

describe('canonical correlation card', () => {
  it('parses options from untrusted files', () => {
    expect(t.parseOptions(null)).toBeNull();
    expect(t.parseOptions({ set1: ['a', 2], set2: 'b' })).toEqual({ set1: ['a'], set2: [] });
  });

  it('needs two sets of existing columns with no column in both', () => {
    expect(t.blocked(base, ctx)).toMatch(/both sets/);
    expect(t.blocked({ set1: ['a'], set2: ['a', 'b'] }, ctx)).toMatch(/cannot be in both/);
    expect(t.blocked({ set1: ['a'], set2: ['nope'] }, ctx)).toMatch(/nope/);
    expect(t.blocked({ set1: ['a', 'b'], set2: ['c', 'd'] }, ctx)).toBeNull();
  });

  it('changes its fingerprint when a variable moves to the other set', () => {
    const fp = t.fingerprint({ set1: ['a', 'b'], set2: ['c', 'd'] }, ctx);
    expect(t.fingerprint({ set1: ['a'], set2: ['b', 'c', 'd'] }, ctx)).not.toBe(fp);
  });

  it('shows the correlations, tests, coefficients, loadings and redundancy, with the cumulative proportions', () => {
    const html = renderToStaticMarkup(<t.View result={result} options={base} current />);
    for (const title of [
      'Canonical correlations',
      'Tests of the canonical correlations (peel-off)',
      'Standardized canonical coefficients: first set',
      'Raw canonical coefficients: second set',
      'Cross loadings: first set',
      'Redundancy: variance of the second set',
    ])
      expect(html).toContain(title);
    expect(html).toContain('1 through 2');
    // (own variance of the first set: .580, then cumulative 1.000)
    expect(html).toContain('1.000');
  });
});
