// @vitest-environment happy-dom
// The discriminant analysis card: options from files, what blocks a run, and the view (numbers from Tabachnick &
// Fidell's small-sample example, Table 9.3; the computation itself is checked in rengine/multivariate.webr.test.ts).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { DiscrimResult } from '../rengine/multivariate';
import { discrimAnalysis as t } from './discrim';
import type { AnalysisCtx } from './types';

const data = {
  names: ['g', 'x', 'y'],
  cols: [0, 1, 2].map((k) =>
    Float64Array.from({ length: 9 }, (_, i) => (k === 0 ? 1 + (i % 3) : i * k)),
  ),
};
const ctx = { data, info: null, settings: DEFAULT_SETTINGS, pls: null } as unknown as AnalysisCtx;
const base = t.defaults(ctx);

const result: DiscrimResult = {
  group: 'GROUP',
  predictors: ['PERF', 'INFO'],
  priors: 'equal',
  rule: 'linear',
  n: 9,
  groups: ['Memory', 'Perception', 'Communication'],
  groupN: [3, 3, 3],
  prior: [1 / 3, 1 / 3, 1 / 3],
  means: [
    [98.67, 7],
    [87.67, 11.67],
    [101.33, 9.67],
  ],
  functions: [
    { eigen: 13.486, canr: 0.965, adjusted: 0.945, se: 0.024 },
    { eigen: 5.589, canr: 0.921, se: 0.054 },
  ],
  tests: [
    { lambda: 0.0105, chisq: 20.514, df: 8, p: 0.0086, f: 6.58, df1: 8, df2: 6, pf: 0.017 },
    { lambda: 0.152, chisq: 8.484, df: 3, p: 0.037, f: 7.45, df1: 3, df2: 4, pf: 0.041 },
  ],
  univariate: [
    { lambda: 0.803, f: 0.735, df1: 2, df2: 6, p: 0.518 },
    { lambda: 0.58, f: 2.177, df1: 2, df2: 6, p: 0.195 },
  ],
  raw: [
    [-0.2, -0.1],
    [1.1, -0.1],
    [3, 1],
  ],
  standardized: [
    [-2.504, -1.474],
    [3.49, -0.284],
  ],
  structure: [
    [-0.075, -0.173],
    [0.228, 0.066],
  ],
  centroids: [
    [-4.102, 0.691],
    [2.981, 1.942],
    [1.122, -2.633],
  ],
  classification: [
    [1.924, 0.587, 1.366],
    [-17.562, -8.699, -10.587],
    [-137.812, -71.286, -71.242],
  ],
  resubstitution: [
    [3, 0, 0],
    [0, 3, 0],
    [0, 0, 3],
  ],
  crossValidated: [
    [3, 0, 0],
    [0, 3, 0],
    [0, 1, 2],
  ],
  warnings: [],
  engine: { package: 'stats', version: '4.5.1' },
};

describe('discriminant analysis card', () => {
  it('parses options from untrusted files', () => {
    expect(t.parseOptions(null)).toBeNull();
    expect(
      t.parseOptions({
        group: 'g',
        predictors: ['x', 3],
        priors: 'evil',
        rule: 'quadratic',
        crossValidate: 0,
      }),
    ).toEqual({
      group: 'g',
      predictors: ['x'],
      priors: 'equal',
      rule: 'quadratic',
      crossValidate: true,
    });
    expect(t.parseOptions({ crossValidate: false })?.crossValidate).toBe(false);
  });

  it('needs a grouping variable and predictors that exist and differ from it', () => {
    expect(t.blocked(base, ctx)).toMatch(/grouping variable/);
    expect(t.blocked({ ...base, group: 'g' }, ctx)).toMatch(/predictor/);
    expect(t.blocked({ ...base, group: 'g', predictors: ['g'] }, ctx)).toMatch(
      /cannot be a predictor/,
    );
    expect(t.blocked({ ...base, group: 'g', predictors: ['nope'] }, ctx)).toMatch(/nope/);
    expect(t.blocked({ ...base, group: 'g', predictors: ['x', 'y'] }, ctx)).toBeNull();
  });

  it('changes its fingerprint with every option that changes the result', () => {
    const o = { ...base, group: 'g', predictors: ['x', 'y'] };
    const fp = t.fingerprint(o, ctx);
    expect(t.fingerprint({ ...o, priors: 'proportional' }, ctx)).not.toBe(fp);
    expect(t.fingerprint({ ...o, rule: 'quadratic' }, ctx)).not.toBe(fp);
    expect(t.fingerprint({ ...o, crossValidate: false }, ctx)).not.toBe(fp);
  });

  it('shows the functions, tests, coefficients, classification tables and the missing Box test', () => {
    const html = renderToStaticMarkup(<t.View result={result} options={base} current />);
    for (const title of [
      'Canonical discriminant functions',
      'Tests of the functions (peel-off)',
      'Standardized canonical discriminant function coefficients',
      'Structure matrix',
      'Functions at group centroids',
      'Classification function coefficients',
      'Classification of the cases (resubstitution)',
      'Classification of the cases (leave-one-out)',
    ])
      expect(html).toContain(title);
    expect(html).toContain('1 through 2');
    expect(html).toContain('70.7%');
    // (8 of 9 left out correctly; error rate weighted by equal priors: (0 + 0 + 1/3) / 3)
    expect(html).toContain('88.9% of the cases classified correctly');
    expect(html).toContain('0.1111');
    expect(html).toContain('Box’s test is not computed');
  });
});
