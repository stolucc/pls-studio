// What the built-in CB-SEM engine leaves to lavaan or cannot estimate, said in full: the user reads
// these messages to know what to change (the engine, the model or the data). Cases the core
// mutation run (stryker.engine-core) showed no test would notice.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb, meanReplacementNote, notPositiveDefinite } from './cbsem';
import { parseCsv } from './dataset';
import type { Dataset, ModelSpec } from './types';

const data = parseCsv(
  readFileSync(
    join(__dirname, '__fixtures__', 'validation', 'data', 'holzinger_swineford.csv'),
    'utf8',
  ),
).dataset;
const f = (name: string, indicators: string[], extra: object = {}) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  ...extra,
});
const base: ModelSpec = {
  constructs: [
    f('visual', ['x1', 'x2', 'x3']),
    f('textual', ['x4', 'x5', 'x6']),
    f('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [
    { from: 'visual', to: 'speed' },
    { from: 'textual', to: 'speed' },
  ],
};
const R = ': choose the R engine.';
const refuses = (spec: ModelSpec, message: string, d: Dataset = data, ...rest: unknown[]) =>
  expect(() => estimateCb(d, spec, ...(rest as []))).toThrow(message);

describe('the built-in CB-SEM engine leaves to lavaan', () => {
  it('ordinal indicators, WLSMV and the lavaan missing-data options', () => {
    const msg = `Ordinal indicators, WLSMV, FIML, pairwise deletion and the two-stage approach are estimated by lavaan${R}`;
    refuses({ ...base, ordered: ['x1'] }, msg);
    expect(() => estimateCb(data, base, 'casewise', 'WLSMV')).toThrow(msg);
    expect(() => estimateCb(data, base, 'fiml')).toThrow(msg);
    expect(() => estimateCb(data, base, 'casewise', 'WLS')).toThrow(
      `Distribution-free estimation (ADF / WLS) is done by lavaan${R}`,
    );
  });
  it('several groups, two levels, ESEM, composites and special single indicators', () => {
    refuses(
      { ...base, multigroup: { variable: 'g' } } as unknown as ModelSpec,
      `Multiple-group analysis is estimated by lavaan${R}`,
    );
    refuses(
      { ...base, multilevel: { cluster: 'c' } } as unknown as ModelSpec,
      `Two-level models are estimated by lavaan${R}`,
    );
    refuses(
      {
        ...base,
        esem: { blocks: [{ factors: ['visual'], indicators: ['x1'] }] },
      } as unknown as ModelSpec,
      `Exploratory SEM (ESEM) is estimated by lavaan${R}`,
    );
    refuses(
      {
        ...base,
        constructs: [
          f('visual', ['x1', 'x2', 'x3'], { type: 'composite' }),
          ...base.constructs.slice(1),
        ],
      },
      `Composites in CB-SEM are estimated by lavaan${R}`,
    );
    refuses(
      { ...base, constructs: [...base.constructs, f('one', ['x1'], { reliability: 0.8 })] },
      `Single indicators with a known reliability are estimated by lavaan${R}`,
    );
    refuses(
      { ...base, constructs: [...base.constructs, f('one', ['x1'], { freeError: true })] },
      `Single indicators with an estimated error variance are estimated by lavaan${R}`,
    );
  });
  it('labels, defined parameters and Wald tests, wherever they appear', () => {
    const msg = `Parameter labels, equality constraints, defined parameters and Wald tests are estimated by lavaan${R}`;
    refuses({ ...base, paths: [{ ...base.paths[0], label: 'a' }, base.paths[1]] }, msg);
    refuses(
      {
        ...base,
        constructs: [
          f('visual', ['x1', 'x2', 'x3'], { loadingLabels: { x2: 'l' } }),
          ...base.constructs.slice(1),
        ],
      },
      msg,
    );
    refuses({ ...base, covariances: [{ a: 'x1', b: 'x4', kind: 'indicator', label: 'c' }] }, msg);
    refuses({ ...base, defined: [{ name: 'ab', expression: 'a*b' }] } as unknown as ModelSpec, msg);
    refuses(
      { ...base, waldTests: [{ name: 'w', constraints: ['a == 0'] }] } as unknown as ModelSpec,
      msg,
    );
    // empty label maps are no labels
    const empty = estimateCb(data, {
      ...base,
      constructs: [
        f('visual', ['x1', 'x2', 'x3'], { loadingLabels: {} }),
        ...base.constructs.slice(1),
      ],
    });
    expect(empty.converged).toBe(true);
  });
});

describe('the built-in CB-SEM engine cannot estimate', () => {
  it('a model from fewer than three cases', () => {
    refuses(base, 'Not enough complete observations to estimate the model.', {
      ...data,
      cols: data.cols.map((c) => c.slice(0, 2)),
    });
  });
  it('a model with more parameters than covariances', () => {
    const two = { constructs: [f('a', ['x1', 'x2'])], paths: [] };
    refuses(
      { ...two, covariances: [{ a: 'x1', b: 'x2', kind: 'indicator' }] },
      'The model has more parameters (5) than covariances; it is not identified.',
    );
  });
  it('counting the moments of fixed.x covariates out (lavaan: they are not modelled)', () => {
    // x1, x2 and the covariate x9: 6 moments, 1 of them the covariate's variance, held at the
    // sample value. Six parameters (loading, 2 residuals, the error covariance, the disturbance and
    // the path from x9) leave df −1, refused; counting the covariate's variance would give df 0.
    const withX9 = {
      constructs: [f('a', ['x1', 'x2']), f('x9', ['x9'], { covariate: true })],
      paths: [{ from: 'x9', to: 'a' }],
    };
    refuses(
      { ...withX9, covariances: [{ a: 'x1', b: 'x2', kind: 'indicator' }] },
      'The model has more parameters (6) than covariances; it is not identified.',
    );
    // GLS frees the covariate's variance (fixed.x = FALSE): one parameter more, one moment more
    refuses(
      { ...withX9, covariances: [{ a: 'x1', b: 'x2', kind: 'indicator' }] },
      'The model has more parameters (7) than covariances; it is not identified.',
      data,
      'casewise',
      'GLS',
    );
    expect(estimateCb(data, withX9).fit.df).toBe(0);
  });
  it('standard errors of a model whose parameters the data cannot separate, saying why', () => {
    // a two-indicator factor held uncorrelated with the only other factor: df 5, but its loading
    // and variance cannot be told apart (lavaan: "Could not compute standard errors!")
    const r = estimateCb(data, {
      constructs: [f('a', ['x1', 'x2']), f('b', ['x4', 'x5', 'x6'])],
      paths: [],
      covariances: [{ a: 'a', b: 'b', kind: 'construct', zero: true }],
    });
    expect(r.estimates.every((e) => e.se === null)).toBe(true);
    expect(r.warnings).toContain(
      'Standard errors are unavailable: the information matrix is singular, which usually means the model is not ' +
        'identified (some parameter can change without changing the fit).',
    );
  });
  it('a latent interaction without exogenous predictor and moderator, or without its main effects', () => {
    const mod = { from: 'visual', moderator: 'textual', to: 'speed' };
    refuses(
      { ...base, moderations: [{ ...mod, moderator: 'nope' }] },
      'Moderation nope on visual → speed references an unknown construct.',
    );
    refuses(
      { ...base, paths: [{ from: 'visual', to: 'speed' }], moderations: [mod] },
      'Moderation needs the main effect textual → speed.',
    );
    refuses(
      {
        ...base,
        paths: [...base.paths, { from: 'visual', to: 'textual' }],
        moderations: [mod],
      },
      'Latent interactions need an exogenous predictor and moderator; textual has incoming paths.',
    );
  });
});

describe('a covariance matrix that is not positive definite', () => {
  it('names the variables whose variance overflows, instead of an empty list of dependent ones', () => {
    // x1 × 1e153: its variance is Infinity, the correlations NaN (×1e150 still estimates)
    const big = (k: number) => ({
      ...data,
      cols: data.cols.map((c, i) => (i === 0 ? c.map((v) => v * k) : c)),
    });
    const two = { constructs: [f('v', ['x1', 'x2', 'x3']), f('t', ['x4', 'x5', 'x6'])], paths: [] };
    refuses(
      two,
      'The indicator covariance matrix cannot be computed: the values of x1 are too large (their variance exceeds the largest number a computer represents). Rescale it, for example divide by a power of ten.',
      big(1e153),
    );
    expect(estimateCb(big(1e150), two).stdLoadings).toHaveLength(6);
    expect(
      notPositiveDefinite(
        [
          [Infinity, 1],
          [1, Infinity],
        ],
        ['a', 'b'],
      ),
    ).toMatch(
      /^The indicator covariance matrix cannot be computed: the values of a, b are too large .* Rescale them,/,
    );
  });
  it('names the variables without variance, in the singular or the plural', () => {
    const S = [
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 2],
    ];
    expect(notPositiveDefinite(S, ['a', 'b', 'c'])).toBe(
      'The indicator covariance matrix is not positive definite: b has no variance.',
    );
    expect(
      notPositiveDefinite(
        [
          [0, 0],
          [0, 0],
        ],
        ['a', 'b'],
      ),
    ).toBe('The indicator covariance matrix is not positive definite: a, b have no variance.');
  });
  it('names the (nearly) dependent variables and only those', () => {
    const S = [
      [1, 0.2, 1.2, 0],
      [0.2, 1, 1.2, 0],
      [1.2, 1.2, 2.4, 0],
      [0, 0, 0, 1],
    ];
    expect(notPositiveDefinite(S, ['a', 'b', 'sum', 'd'])).toBe(
      'The indicator covariance matrix is not positive definite: a, b, sum are (nearly) linearly dependent — for instance a sum or mean score next to its own items, or duplicated variables. Remove one of them.',
    );
    expect(
      notPositiveDefinite(
        [
          [1, 0.3],
          [0.3, 1],
        ],
        ['a', 'b'],
      ),
    ).toBeNull();
  });
});

describe('notes and warnings', () => {
  it('mean replacement chosen: one case or several deleted, said so', () => {
    expect(meanReplacementNote(1)).toContain(': 1 incomplete case was deleted');
    expect(meanReplacementNote(2)).toContain(': 2 incomplete cases were deleted');
  });
  it('GLS and ULS with covariates say they treat them as random', () => {
    const withCov: ModelSpec = {
      constructs: [...base.constructs, f('x1c', ['x1'], { covariate: true })],
      paths: [...base.paths, { from: 'x1c', to: 'textual' }],
    };
    const d: Dataset = { ...data, cols: data.cols.map((c) => c.slice()) };
    const r = estimateCb(
      { names: [...d.names.slice(1), 'x1'], cols: [...d.cols.slice(1), d.cols[0]] },
      { ...withCov, constructs: [f('visual', ['x2', 'x3']), ...withCov.constructs.slice(1)] },
      'casewise',
      'GLS',
    );
    expect(r.notes).toContain(
      "GLS treats the covariates as random (lavaan's fixed.x = FALSE for least squares): their variances and covariances are estimated.",
    );
  });
});

describe('a latent interaction moderating paths to two outcomes', () => {
  it('is one interaction factor with a path to each (its product indicators built twice were singular)', () => {
    const mobi = parseCsv(
      readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8'),
    ).dataset;
    const r = estimateCb(mobi, {
      constructs: [
        f('EXPE', ['CUEX1', 'CUEX2', 'CUEX3']),
        f('QUAL', ['PERQ1', 'PERQ2', 'PERQ3']),
        f('SAT', ['CUSA1', 'CUSA2', 'CUSA3']),
        f('LOY', ['CUSL1', 'CUSL2', 'CUSL3']),
      ],
      paths: [
        ['EXPE', 'SAT'],
        ['QUAL', 'SAT'],
        ['EXPE', 'LOY'],
        ['QUAL', 'LOY'],
        ['SAT', 'LOY'],
      ].map(([from, to]) => ({ from, to })),
      moderations: [
        { from: 'EXPE', moderator: 'QUAL', to: 'SAT' },
        { from: 'EXPE', moderator: 'QUAL', to: 'LOY' },
      ],
    });
    const term = r.constructs.indexOf('EXPE × QUAL');
    expect(r.constructs.filter((c) => c === 'EXPE × QUAL')).toHaveLength(1);
    expect(r.hasPath[term][r.constructs.indexOf('SAT')]).toBe(true);
    expect(r.hasPath[term][r.constructs.indexOf('LOY')]).toBe(true);
    expect(r.converged).toBe(true);
  });
});
