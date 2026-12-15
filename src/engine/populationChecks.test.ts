// What a Monte Carlo population refuses (said in full, since the user reads it to fix the
// design), its defaults, when it counts as misspecified, and the product covariances of two
// different latent interactions. Cases the core mutation run (stryker.engine-core) showed no test
// would notice.

import { describe, expect, it } from 'vitest';
import {
  buildPopulation,
  estimatedCrossLoadings,
  specFromPopulation,
  type PopConstruct,
  type PopulationSpec,
} from './population';

const factor = (name: string, extra: Partial<PopConstruct> = {}): PopConstruct => ({
  name,
  type: 'factor',
  indicators: [1, 2, 3].map((i) => `${name.toLowerCase()}${i}`),
  loadings: [0.7, 0.7, 0.7],
  ...extra,
});
const base: PopulationSpec = {
  constructs: [factor('X'), factor('Z'), factor('Y')],
  paths: [
    { from: 'X', to: 'Y', value: 0.3 },
    { from: 'Z', to: 'Y', value: 0.2 },
  ],
  exoCor: [{ a: 'X', b: 'Z', value: 0.3 }],
};
const refuses = (pop: PopulationSpec, message: string) =>
  expect(() => buildPopulation(pop)).toThrow(message);

describe('a population refuses', () => {
  it('a population-only construct with indicators or that is not a common factor', () => {
    const message = (c: string) =>
      `"${c}", in the population only, must be a common factor without indicators.`;
    refuses(
      { ...base, constructs: [...base.constructs, factor('S', { omitted: true })] },
      message('S'),
    );
    refuses(
      {
        ...base,
        constructs: [
          ...base.constructs,
          { name: 'S', type: 'composite', indicators: [], omitted: true },
        ],
      },
      message('S'),
    );
  });

  it('a path to or from an unknown construct', () => {
    refuses(
      { ...base, paths: [...base.paths, { from: 'X', to: 'Q', value: 0.1 }] },
      'Population path X → Q references an unknown construct.',
    );
    refuses(
      { ...base, paths: [...base.paths, { from: 'Q', to: 'Y', value: 0.1 }] },
      'Population path Q → Y references an unknown construct.',
    );
  });

  it('an interaction on an exogenous construct, without a value, or next to error correlations or skewed constructs', () => {
    const xz = { a: 'X', b: 'Z', to: 'Y', value: 0.2 };
    refuses(
      {
        ...base,
        constructs: [...base.constructs, factor('W')],
        interactions: [{ ...xz, to: 'W' }],
      },
      'Interaction X × Z: "W" needs a path from another construct.',
    );
    refuses({ ...base, interactions: [{ ...xz, value: NaN }] }, 'Interaction X × Z needs a value.');
    refuses(
      { ...base, interactions: [xz], errorCors: [{ a: 'y1', b: 'y2', value: 0.2 }] },
      'Latent interactions cannot be combined with error correlations.',
    );
    for (const extra of [{ skew: 1 }, { kurtosis: 2 }]) {
      refuses(
        {
          ...base,
          constructs: [factor('X', extra), factor('Z'), factor('Y')],
          interactions: [xz],
        },
        'Latent interactions are drawn with normal data only.',
      );
    }
    // an error correlation of 0 is none
    expect(
      buildPopulation({
        ...base,
        interactions: [xz],
        errorCors: [{ a: 'y1', b: 'y2', value: 0 }],
      }).interactions,
    ).toHaveLength(1);
  });

  it('loadings, weights and indicator correlation matrices that do not fit their block', () => {
    refuses(
      { ...base, constructs: [factor('X', { loadings: [0.7, 0.7] }), ...base.constructs.slice(1)] },
      '"X" needs one loading per indicator.',
    );
    refuses(
      {
        ...base,
        constructs: [factor('X', { loadings: [0.7, 1, 0.7] }), ...base.constructs.slice(1)],
      },
      'Loadings of "X" must lie strictly between −1 and 1.',
    );
    const composite = (extra: Partial<PopConstruct>): PopulationSpec => ({
      ...base,
      constructs: [
        { name: 'X', type: 'composite', indicators: ['x1', 'x2', 'x3'], ...extra },
        ...base.constructs.slice(1),
      ],
    });
    refuses(composite({ weights: [1, 1] }), '"X" needs one weight per indicator.');
    refuses(
      composite({ weights: [0, 0, 0] }),
      'Weights of "X" give a composite with zero variance.',
    );
    const notMatrix =
      'The indicator correlation matrix of "X" must be symmetric with 1 on the diagonal.';
    refuses(
      composite({
        withinMatrix: [
          [1, 0.2, 0.2],
          [0.2, 1],
          [0.2, 0.2, 1],
        ],
      }),
      '"X" needs a 3 × 3 indicator correlation matrix.',
    );
    // too few rows, each of the right length
    refuses(
      composite({
        withinMatrix: [
          [1, 0.2, 0.2],
          [0.2, 1, 0.2],
        ],
      }),
      '"X" needs a 3 × 3 indicator correlation matrix.',
    );
    refuses(
      composite({
        withinMatrix: [
          [1, 0.2, 0.3],
          [0.2, 1, 0.2],
          [0.2, 0.2, 1],
        ],
      }),
      notMatrix,
    );
    refuses(
      composite({
        withinMatrix: [
          [1, 1, 0.2],
          [1, 1, 0.2],
          [0.2, 0.2, 1],
        ],
      }),
      notMatrix,
    );
    refuses(
      composite({
        withinMatrix: [
          [1, 0.9, -0.9],
          [0.9, 1, 0.9],
          [-0.9, 0.9, 1],
        ],
      }),
      'The population covariance matrix is not positive definite; check loadings, weights and paths.',
    );
  });

  it('cross-loadings and error correlations naming what is not there', () => {
    refuses(
      { ...base, crossLoadings: [{ indicator: 'q1', construct: 'Z', value: 0.1 }] },
      'A cross-loading names an unknown indicator "q1".',
    );
    refuses(
      { ...base, crossLoadings: [{ indicator: 'x1', construct: 'Q', value: 0.1 }] },
      'A cross-loading names an unknown construct "Q".',
    );
    refuses(
      { ...base, errorCors: [{ a: 'x1', b: 'q1', value: 0.1 }] },
      'An error correlation names an unknown indicator "q1".',
    );
    refuses(
      { ...base, errorCors: [{ a: 'q2', b: 'x1', value: 0.1 }] },
      'An error correlation names an unknown indicator "q2".',
    );
    refuses(
      { ...base, errorCors: [{ a: 'x1', b: 'x1', value: 0.1 }] },
      'An error correlation needs two different indicators ("x1").',
    );
  });

  it('an exogenous correlation naming an unknown or endogenous construct, or one construct twice', () => {
    const cor = (a: string, b: string) => ({ ...base, exoCor: [{ a, b, value: 0.4 }] });
    refuses(cor('X', 'Q'), 'An exogenous correlation names an unknown construct "Q".');
    refuses(cor('Q', 'Z'), 'An exogenous correlation names an unknown construct "Q".');
    refuses(cor('X', 'X'), 'An exogenous correlation needs two different constructs ("X").');
    refuses(
      cor('X', 'Y'),
      'The correlation of X and Y: Y is not exogenous (it has paths into it).',
    );
    refuses(
      cor('Y', 'Z'),
      'The correlation of Y and Z: Y is not exogenous (it has paths into it).',
    );
  });
});

describe('a population', () => {
  it('with a construct in the population only: misspecified, and the construct and its paths not estimated', () => {
    const hidden: PopulationSpec = {
      ...base,
      constructs: [
        ...base.constructs,
        { name: 'S', type: 'factor', indicators: [], loadings: [], omitted: true },
      ],
      paths: [...base.paths, { from: 'S', to: 'Y', value: 0.3 }],
    };
    expect(buildPopulation(hidden).misspecified).toBe(true);
    const spec = specFromPopulation(hidden);
    expect(spec.constructs.map((c) => c.name)).toEqual(['X', 'Z', 'Y']);
    expect(spec.paths).toEqual([
      { from: 'X', to: 'Y' },
      { from: 'Z', to: 'Y' },
    ]);
  });

  it('flags its common factors', () => {
    const mixed: PopulationSpec = {
      ...base,
      constructs: [
        factor('X'),
        { name: 'Z', type: 'composite', indicators: ['z1', 'z2'], weights: [1, 1] },
        factor('Y'),
      ],
    };
    expect(buildPopulation(mixed).factor).toEqual([true, false, true]);
  });

  it('is non-normal with skew alone or kurtosis alone, population-wide or on one construct', () => {
    expect(buildPopulation(base).vm).toBeNull();
    expect(buildPopulation({ ...base, nonnormal: 'fleishman' }).vm).toBeNull();
    expect(buildPopulation({ ...base, skew: 0.5 }).vm).not.toBeNull();
    expect(buildPopulation({ ...base, kurtosis: 2 }).vm).not.toBeNull();
    const one = (extra: Partial<PopConstruct>) => ({
      ...base,
      constructs: [factor('X', extra), factor('Z'), factor('Y')],
    });
    expect(buildPopulation(one({ skew: 0.5 })).vm).not.toBeNull();
    expect(buildPopulation(one({ kurtosis: 2 })).vm).not.toBeNull();
    expect(buildPopulation({ ...base, skew: 0.5, nonnormal: 'fleishman' }).vm).not.toBeNull();
    expect(buildPopulation({ ...base, kurtosis: 2, nonnormal: 'fleishman' }).vm).not.toBeNull();
  });

  it('gives a factor without loadings .8 and a composite without weights unit weights', () => {
    const pop = buildPopulation({
      ...base,
      constructs: [
        factor('X', { loadings: undefined }),
        { name: 'Z', type: 'composite', indicators: ['z1', 'z2'], withinCor: 0.5 },
        factor('Y'),
      ],
    });
    expect(pop.loadings.slice(0, 3)).toEqual([0.8, 0.8, 0.8]);
    // unit weights over two indicators correlated .5: corr(z, Z) = (1 + .5) / √3
    expect(pop.loadings[3]).toBeCloseTo(1.5 / Math.sqrt(3), 14);
    expect(pop.loadings[4]).toBeCloseTo(1.5 / Math.sqrt(3), 14);
  });

  it('is misspecified by what the model leaves out, not by zeros or what it estimates', () => {
    expect(buildPopulation(base).misspecified).toBe(false);
    const zeroCross = { ...base, crossLoadings: [{ indicator: 'y1', construct: 'X', value: 0 }] };
    expect(buildPopulation(zeroCross).misspecified).toBe(false);
    const freed = {
      ...base,
      crossLoadings: [{ indicator: 'y1', construct: 'X', value: 0.2, estimated: true }],
    };
    expect(buildPopulation(freed).misspecified).toBe(false);
    expect(
      buildPopulation({ ...base, errorCors: [{ a: 'y1', b: 'y2', value: 0 }] }).misspecified,
    ).toBe(false);
    expect(
      buildPopulation({ ...base, errorCors: [{ a: 'y1', b: 'y2', value: 0.2 }] }).misspecified,
    ).toBe(true);
    // a construct's correlation with itself is no correlation the model could fix at 0 (and the
    // population refuses it)
    const self = {
      ...base,
      exoCor: [...base.exoCor, { a: 'X', b: 'X', value: 0.5, omitted: true }],
    };
    expect(() => buildPopulation(self)).toThrow('two different constructs');
    expect(specFromPopulation(self).covariances).toBeUndefined();
    expect(estimatedCrossLoadings(base)).toEqual([]);
  });

  it('two interactions on one construct: distinct products, and their covariance in R²', () => {
    // X × W, Z × W and X × Z on Y: no two are the same product
    const [rXZ, rXW, rZW] = [0.3, 0.2, 0.4];
    const b = { X: 0.2, Z: 0.15, W: 0.1 };
    const v = { XW: 0.2, ZW: 0.15, XZ: 0.1 };
    const pop = buildPopulation({
      constructs: [factor('X'), factor('Z'), factor('W'), factor('Y')],
      paths: (['X', 'Z', 'W'] as const).map((from) => ({ from, to: 'Y', value: b[from] })),
      exoCor: [
        { a: 'X', b: 'Z', value: rXZ },
        { a: 'X', b: 'W', value: rXW },
        { a: 'Z', b: 'W', value: rZW },
      ],
      interactions: [
        { a: 'X', b: 'W', to: 'Y', value: v.XW },
        { a: 'Z', b: 'W', to: 'Y', value: v.ZW },
        { a: 'X', b: 'Z', to: 'Y', value: v.XZ },
      ],
    });
    const r = { XX: 1, ZZ: 1, WW: 1, XZ: rXZ, ZX: rXZ, XW: rXW, WX: rXW, ZW: rZW, WZ: rZW };
    type K = keyof typeof r;
    // cov(η_a η_b, η_c η_d) = φ_ac φ_bd + φ_ad φ_bc
    const pc = (a: string, bb: string, c: string, d: string) =>
      r[(a + c) as K] * r[(bb + d) as K] + r[(a + d) as K] * r[(bb + c) as K];
    const terms: [number, string, string][] = [
      [v.XW, 'X', 'W'],
      [v.ZW, 'Z', 'W'],
      [v.XZ, 'X', 'Z'],
    ];
    let products = 0;
    for (const [vi, a, bb] of terms)
      for (const [vj, c, d] of terms) products += vi * vj * pc(a, bb, c, d);
    const linear =
      b.X ** 2 + b.Z ** 2 + b.W ** 2 + 2 * (b.X * b.Z * rXZ + b.X * b.W * rXW + b.Z * b.W * rZW);
    expect(pop.r2[3]).toBeCloseTo(linear + products, 14);
  });
});
