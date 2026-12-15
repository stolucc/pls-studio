// How the built-in CB-SEM engine reads a model spec: what it refuses (by message), and that a
// value the user fixes lands on the parameter they meant, whichever parameter and whichever way
// round a pair is given. Cases the core mutation run (stryker.engine-core) showed no test would notice.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { covForEstimator, estimateCb, fitEstimator, prepareCb } from './cbsem';
import { parseCsv } from './dataset';
import type { ModelSpec } from './types';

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
/** visual → textual, visual → speed: two endogenous constructs whose disturbances may covary. */
const twoEndo: ModelSpec = {
  ...base,
  paths: [
    { from: 'visual', to: 'textual' },
    { from: 'visual', to: 'speed' },
  ],
};
const refuses = (spec: ModelSpec, message: string) =>
  expect(() => estimateCb(data, spec)).toThrow(message);

describe('the CB-SEM engine refuses', () => {
  it('a higher-order construct with indicators of its own, an unknown component, or a component with predictors', () => {
    const hoc = (h: object, paths = base.paths) => ({
      constructs: [...base.constructs, f('g', [], { components: ['visual', 'textual'], ...h })],
      paths,
    });
    refuses(hoc({ indicators: ['x1'] }), '"g" has both indicators and component constructs.');
    refuses(hoc({ components: ['visual', 'nope'] }), '"g" refers to unknown component "nope".');
    refuses(
      hoc({ components: ['visual', 'speed'] }),
      '"speed" is a component of "g" and cannot have structural predictors.',
    );
  });
  it('a construct without indicators', () => {
    refuses(
      { ...base, constructs: [...base.constructs, f('empty', [])] },
      '"empty" has no indicators.',
    );
  });
  it('a covariate that is not one observed variable without predictors', () => {
    const message = (c: string) =>
      `Covariate "${c}" must be a single observed variable without predictors.`;
    refuses(
      {
        ...base,
        constructs: [...base.constructs, f('age', ['ageyr', 'agemo'], { covariate: true })],
      },
      message('age'),
    );
    refuses(
      {
        constructs: [...base.constructs, f('age', ['ageyr'], { covariate: true })],
        paths: [...base.paths, { from: 'visual', to: 'age' }],
      },
      message('age'),
    );
    refuses(
      {
        constructs: [
          ...base.constructs,
          f('age', ['ageyr'], { covariate: true }),
          f('g', [], { components: ['age', 'visual'] }),
        ],
        paths: base.paths,
      },
      message('age'),
    );
  });
  it('a fixed loading of an indicator the construct does not have', () => {
    refuses(
      {
        ...base,
        constructs: [
          f('visual', ['x1', 'x2', 'x3'], { fixedLoadings: { x4: 0.5 } }),
          ...base.constructs.slice(1),
        ],
      },
      '"x4" is not an indicator of visual; its loading cannot be fixed.',
    );
  });
  it('a fixed covariance that is not a parameter of the model', () => {
    refuses(
      { ...base, covariances: [{ a: 'visual', b: 'speed', kind: 'construct', fixed: 0.1 }] },
      'Correlation visual ↔ speed joins an exogenous construct with the disturbance of an endogenous one; correlate disturbances of endogenous constructs only.',
    );
  });
  it('correlations naming unknown or identical constructs or indicators, or single-indicator ones', () => {
    for (const [a, b, message] of [
      ['visual', 'nope', 'Correlation visual ↔ nope refers to an unknown construct.'],
      ['nope', 'visual', 'Correlation nope ↔ visual refers to an unknown construct.'],
      ['visual', 'visual', 'Correlation visual ↔ visual connects a construct with itself.'],
    ]) {
      refuses({ ...base, covariances: [{ a, b, kind: 'construct' }] }, message);
    }
    for (const [a, b, message] of [
      [
        'x1',
        'nope',
        'Error correlation x1 ↔ nope refers to an indicator that is not in the model.',
      ],
      [
        'nope',
        'x1',
        'Error correlation nope ↔ x1 refers to an indicator that is not in the model.',
      ],
      ['x1', 'x1', 'Error correlation x1 ↔ x1 connects an indicator with itself.'],
    ]) {
      refuses({ ...base, covariances: [{ a, b, kind: 'indicator' }] }, message);
    }
    refuses(
      {
        constructs: [...base.constructs, f('single', ['ageyr'])],
        paths: [...base.paths, { from: 'single', to: 'speed' }],
        covariances: [{ a: 'x1', b: 'ageyr', kind: 'indicator' }],
      },
      'Error correlation x1 ↔ ageyr: single-indicator constructs have no measurement error to correlate.',
    );
  });
});

describe('a covariance drawn twice', () => {
  it('is one parameter, whichever way round', () => {
    const once = estimateCb(data, {
      ...twoEndo,
      covariances: [{ a: 'textual', b: 'speed', kind: 'construct' }],
    });
    const twice = estimateCb(data, {
      ...twoEndo,
      covariances: [
        { a: 'textual', b: 'speed', kind: 'construct' },
        { a: 'speed', b: 'textual', kind: 'construct' },
        { a: 'x1', b: 'x4', kind: 'indicator' },
        { a: 'x4', b: 'x1', kind: 'indicator' },
      ],
    });
    expect(twice.fit.df).toBe(once.fit.df - 1);
  });
});

describe('a value fixed by the user', () => {
  const covariances: ModelSpec['covariances'] = [
    { a: 'textual', b: 'speed', kind: 'construct' },
    { a: 'x4', b: 'x7', kind: 'indicator' },
  ];
  const free = estimateCb(data, { ...twoEndo, covariances });
  const at = (lhs: string, op: string, rhs: string) =>
    free.estimates.find(
      (e) => e.op === op && ((e.lhs === lhs && e.rhs === rhs) || (e.lhs === rhs && e.rhs === lhs)),
    )!.est;
  /** Fixing a parameter at its free estimate leaves the fit as it was, with one degree of freedom more. */
  const same = (spec: ModelSpec) => {
    const r = estimateCb(data, spec);
    expect(r.fit.chisq).toBeCloseTo(free.fit.chisq, 4);
    expect(r.fit.df).toBe(free.fit.df + 1);
  };
  it('lands on the path it names (not the first path of the model)', () => {
    const paths = twoEndo.paths.map((p) =>
      p.to === 'speed' ? { ...p, fixed: at('speed', '~', 'visual') } : p,
    );
    same({ ...twoEndo, paths, covariances });
  });
  it('lands on the loading it names, the marker’s too', () => {
    const fix = (c: number, loadings: Record<string, number>) => ({
      ...twoEndo,
      covariances,
      constructs: twoEndo.constructs.map((k, j) =>
        j === c ? { ...k, fixedLoadings: loadings } : k,
      ),
    });
    same(fix(1, { x5: at('textual', '=~', 'x5') }));
    const r = estimateCb(data, fix(0, { x1: 1 }));
    expect(r.fit.chisq).toBeCloseTo(free.fit.chisq, 4);
    expect(r.fit.df).toBe(free.fit.df);
  });
  it('lands on the covariance it names, given either way round', () => {
    same({
      ...twoEndo,
      covariances: [
        { a: 'speed', b: 'textual', kind: 'construct', fixed: at('textual', '~~', 'speed') },
        { a: 'x4', b: 'x7', kind: 'indicator' },
      ],
    });
    same({
      ...twoEndo,
      covariances: [
        { a: 'textual', b: 'speed', kind: 'construct' },
        { a: 'x7', b: 'x4', kind: 'indicator', fixed: at('x4', '~~', 'x7') },
      ],
    });
  });
});

describe('the iteration count', () => {
  const input = prepareCb(data, base, 'casewise');
  it.each(['ML', 'GLS', 'ULS'] as const)(
    '%s: a fit stopped at the limit reports the limit, not one more',
    (estimator) => {
      const S = covForEstimator(input.SN, input.n, estimator);
      for (const maxIter of [1, 2, 3]) {
        const c = fitEstimator(input.cm, S, estimator, undefined, maxIter);
        expect(c.converged).toBe(false);
        expect(c.iterations).toBe(maxIter);
      }
      const done = fitEstimator(input.cm, S, estimator);
      expect(done.converged).toBe(true);
      expect(done.iterations).toBeLessThan(500);
      // the same count when the limit is exactly what it needed
      const exact = fitEstimator(input.cm, S, estimator, undefined, done.iterations);
      expect(exact.converged).toBe(true);
      expect(exact.iterations).toBe(done.iterations);
    },
  );
});
