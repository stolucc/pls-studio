import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkAdmissibility,
  EIGEN_TOLERANCE,
  parseAdmissibility,
  STATUS_LABEL,
  vcovSpectrum,
  waldInterval,
  type AdmissibilityInfo,
} from './admissibility';
import type { CbEstimate, CbResult } from './cbsem';
import { cbResult } from '../reporting/fixtures';

/** qnorm(0.975) */
const Z95 = 1.959963984540054;

const est = (
  lhs: string,
  op: CbEstimate['op'],
  rhs: string,
  value: number,
  se: number | null = 0.1,
  std = NaN,
): CbEstimate => ({
  kind: op === '=~' ? 'loading' : 'residual',
  lhs,
  op,
  rhs,
  est: value,
  se,
  z: null,
  p: null,
  std,
});

/** The reporting fixture (two factors, Anxiety → Depression) with some estimates added or replaced. */
const withEstimates = (extra: CbEstimate[], over: Partial<CbResult> = {}): CbResult => {
  const base = cbResult();
  const key = (e: CbEstimate) => `${e.lhs}${e.op}${e.rhs}`;
  const replaced = new Set(extra.map(key));
  return {
    ...base,
    estimates: [...base.estimates.filter((e) => !replaced.has(key(e))), ...extra],
    ...over,
  };
};

const info = (over: Partial<AdmissibilityInfo> = {}): AdmissibilityInfo => ({
  blocks: [{ label: null, matrices: [] }],
  vcovNames: [],
  equalityConstraints: 0,
  ...over,
});

describe('checkAdmissibility: parameters (every engine)', () => {
  it('finds nothing in the reporting fixture', () => {
    const a = checkAdmissibility(cbResult());
    expect(a.status).toBe('admissible');
    expect(a.findings).toEqual([]);
    expect(a.causes).toEqual([]);
  });

  it('grades a negative variance by its Wald 95% interval (Kolenikov & Bollen 2012)', () => {
    const [low, high] = waldInterval(-0.05, 0.02);
    expect(low).toBeCloseTo(-0.05 - 1.959964 * 0.02, 6);
    expect(high).toBeCloseTo(-0.0108007, 6);
    const clear = checkAdmissibility(withEstimates([est('x3', '~~', 'x3', -0.05, 0.02)]));
    expect(clear.status).toBe('serious');
    expect(clear.findings[0]).toMatchObject({
      kind: 'negative-variance',
      severity: 'serious',
      params: ['x3'],
    });
    expect(clear.findings[0].detail).toContain('lies below zero');
    expect(clear.causes[0].id).toBe('misspecification');
    const small = checkAdmissibility(withEstimates([est('x3', '~~', 'x3', -0.05, 0.1)]));
    expect(small.status).toBe('check');
    expect(small.findings[0].detail).toContain('includes zero');
    expect(small.causes[0].id).toBe('sampling');
    // A latent (disturbance) variance is named as such.
    const lv = checkAdmissibility(
      withEstimates([est('Depression', '~~', 'Depression', -0.2, 0.05)]),
    );
    expect(lv.findings[0].title).toContain('latent (or disturbance) variance of Depression');
    // Without a standard error it cannot be judged against sampling error: serious.
    const noSe = checkAdmissibility(withEstimates([est('x3', '~~', 'x3', -0.05, null)]));
    expect(noSe.findings[0].severity).toBe('serious');
  });

  it('flags latent and residual correlations beyond ±1, from the parameters and the implied correlations', () => {
    const resid = checkAdmissibility(
      withEstimates([
        est('x1', '~~', 'x1', 0.4),
        est('x2', '~~', 'x2', 0.25),
        est('x1', '~~', 'x2', 0.35),
      ]),
    );
    const f = resid.findings.find((x) => x.kind === 'correlation')!;
    expect(f.title).toBe('Residual correlation of x1 and x2 beyond ±1');
    expect(f.detail).toContain('r = 1.107');
    expect(resid.causes[0].id).toBe('misspecification');
    const latent = checkAdmissibility(
      withEstimates([], {
        lvCor: [
          [1, 1.02],
          [1.02, 1],
        ],
      }),
    );
    const g = latent.findings.find((x) => x.kind === 'correlation')!;
    expect(g.title).toBe('Implied correlation of Anxiety and Depression beyond ±1');
    expect(latent.status).toBe('serious');
    expect(latent.causes[0].id).toBe('overfactoring');
  });

  it('a standardised loading above 1 alone is to check (Jöreskog 1999); with a negative residual variance it follows that variance', () => {
    const alone = checkAdmissibility(withEstimates([est('Anxiety', '=~', 'x2', 0.9, 0.1, 1.04)]));
    expect(alone.findings[0]).toMatchObject({ kind: 'std-loading', severity: 'check' });
    expect(alone.causes.map((c) => c.id)).toEqual(['loading']);
    const heywood = checkAdmissibility(
      withEstimates([
        est('Anxiety', '=~', 'x2', 0.9, 0.1, 1.04),
        est('x2', '~~', 'x2', -0.05, 0.1),
      ]),
    );
    const loading = heywood.findings.find((x) => x.kind === 'std-loading')!;
    expect(loading.severity).toBe('check');
    expect(loading.detail).toContain('consequence of the negative residual variance');
    expect(heywood.causes.map((c) => c.id)).not.toContain('loading');
  });

  it('non-convergence is serious and comes first', () => {
    const a = checkAdmissibility(withEstimates([], { converged: false }));
    expect(a.status).toBe('serious');
    expect(a.causes[0].id).toBe('nonconvergence');
  });

  it('checks every group, labelled', () => {
    const g1 = withEstimates([est('x3', '~~', 'x3', -0.05, 0.02)]);
    const g2 = cbResult();
    const cb: CbResult = {
      ...g1,
      groups: { labels: ['Girls', 'Boys'], results: [g1, g2], score: [] },
    };
    const a = checkAdmissibility(cb);
    expect(a.findings).toHaveLength(1);
    expect(a.findings[0].block).toBe('Girls');
  });
});

describe('checkAdmissibility: vcov', () => {
  it('a negative eigenvalue beyond rounding is serious, a rounding-level one numerical, and names the parameters', () => {
    const named = (vcov: number[][]) =>
      withEstimates(
        [
          { ...est('Anxiety', '=~', 'x2', 0.9), index: 0 },
          { ...est('Anxiety', '=~', 'x3', 0.5), index: 1 },
        ],
        { vcov },
      );
    // Eigenvalues 0.02 and ~0 (1e-18): rounding-level.
    const almost = checkAdmissibility(
      named([
        [0.01, 0.01],
        [0.01, 0.01 + 1e-18],
      ]),
    );
    expect(almost.status).toBe('numerical');
    expect(almost.findings[0].kind).toBe('vcov');
    expect(almost.findings[0].params.sort()).toEqual(['Anxiety =~ x2', 'Anxiety =~ x3']);
    expect(almost.causes.map((c) => c.id)).toEqual(['numerical']);
    // Eigenvalues 0.03 and −0.01: not positive definite.
    const bad = checkAdmissibility(
      named([
        [0.01, 0.02],
        [0.02, 0.01],
      ]),
    );
    expect(bad.status).toBe('serious');
    expect(bad.causes.map((c) => c.id)).toContain('identification');
    // Positive definite.
    expect(
      checkAdmissibility(
        named([
          [0.01, 0.001],
          [0.001, 0.02],
        ]),
      ).status,
    ).toBe('admissible');
  });

  it('drops one eigenvalue per equality constraint, as lavaan does, and uses R’s parameter names', () => {
    // Two identical parameters (an equality constraint) and a third: eigenvalues 0, 0.02, 0.03.
    const vcov = [
      [0.01, 0.01, 0],
      [0.01, 0.01, 0],
      [0, 0, 0.03],
    ];
    const sp = vcovSpectrum({
      ...cbResult(),
      vcov,
      admissibility: info({ equalityConstraints: 1 }),
    })!;
    expect(sp.dropped).toHaveLength(1);
    expect(Math.abs(sp.dropped[0])).toBeLessThan(1e-15);
    expect(sp.min).toBeCloseTo(0.02, 12);
    expect(sp.max).toBeCloseTo(0.03, 12);
    const a = checkAdmissibility({
      ...cbResult(),
      vcov,
      admissibility: info({ equalityConstraints: 1, vcovNames: ['a', 'b', 'c'] }),
    });
    expect(a.status).toBe('admissible');
    // Without the constraint count the zero eigenvalue is flagged (rounding-level), naming R's parameters.
    const b = checkAdmissibility({
      ...cbResult(),
      vcov,
      admissibility: info({ vcovNames: ['F =~ x2 (1)', 'F =~ x2 (2)', 'c'] }),
    });
    expect(b.findings[0].params.sort()).toEqual(['F =~ x2 (1)', 'F =~ x2 (2)']);
  });
});

describe('checkAdmissibility: model matrices (lavaan)', () => {
  const spectrum = (matrix: string, min: number, max: number, extra = {}) => ({
    matrix,
    size: 3,
    finite: true,
    min,
    max,
    involved: ['A', 'B'],
    negativeDiagonal: [],
    ...extra,
  });

  it('grades eigenvalues against √ε times the largest, per matrix', () => {
    expect(EIGEN_TOLERANCE).toBeCloseTo(1.4901161193847656e-8, 20);
    const a = checkAdmissibility({
      ...cbResult(),
      admissibility: parseAdmissibility({
        blocks: [
          {
            label: 'x',
            matrices: [
              spectrum('sample', 0.3, 4),
              spectrum('implied', 0.3, 4),
              spectrum('latent', -0.05, 1.5),
              // (ψ repeats cov.lv's problem: reported once)
              spectrum('psi', -0.05, 1.5),
              // (θ singular by design: single indicators with error variance 0)
              spectrum('theta', 0, 1.2),
            ],
          },
        ],
        vcovNames: [],
        equalityConstraints: 0,
      }),
    });
    const m = a.findings.filter((f) => f.kind === 'matrix');
    expect(m).toHaveLength(1);
    expect(m[0].title).toContain('latent variables');
    expect(m[0].params).toEqual(['A', 'B']);
    expect(m[0].block).toBeNull(); // one group: no label
    expect(a.causes[0].id).toBe('overfactoring');
  });

  it('a sample matrix that is not positive definite is a data problem; a negative diagonal alone is not reported twice', () => {
    const a = checkAdmissibility({
      ...cbResult(),
      admissibility: info({
        blocks: [
          {
            label: null,
            matrices: [
              spectrum('sample', -1e-3, 4) as never,
              spectrum('theta', -0.04, 1, { involved: ['x3'], negativeDiagonal: ['x3'] }) as never,
              spectrum('implied', 1e-12, 4) as never,
            ],
          },
        ],
      }),
    });
    const m = a.findings.filter((f) => f.kind === 'matrix');
    expect(m.map((f) => f.title)).toEqual([
      'The sample covariance (or polychoric correlation) matrix is not positive definite',
      'The model-implied covariance matrix of the observed variables (Σ̂) is singular (an eigenvalue of zero)',
    ]);
    expect(m.map((f) => f.severity)).toEqual(['serious', 'check']);
    expect(a.causes[0].id).toBe('data');
  });

  it('labels each block with the result’s group names, also in vcov names', () => {
    const g = cbResult();
    const cb: CbResult = {
      ...g,
      vcov: [
        [0.01, 0.01],
        [0.01, 0.01],
      ],
      groups: { labels: ['Girls', 'Boys'], results: [g, g], score: [] },
      admissibility: info({
        blocks: [
          { label: '1', matrices: [spectrum('latent', -0.1, 1) as never] },
          { label: '2', matrices: [] },
        ],
        vcovNames: ['F =~ x2 (1)', 'F =~ x2 (2)'],
      }),
    };
    const a = checkAdmissibility(cb);
    expect(a.findings.find((f) => f.kind === 'matrix')!.block).toBe('Girls');
    expect(a.findings.find((f) => f.kind === 'vcov')!.params.sort()).toEqual([
      'F =~ x2 (Boys)',
      'F =~ x2 (Girls)',
    ]);
  });

  it('reports ordinal pairs with empty cells', () => {
    const a = checkAdmissibility({
      ...cbResult(),
      admissibility: info({
        sparse: [
          {
            pairs: [{ a: 'x1', b: 'x2', cells: 4, empty: 1, sparse: 2, r: 1 }],
            total: 1,
          },
        ],
      }),
    });
    const f = a.findings.find((x) => x.kind === 'sparse')!;
    expect(f.severity).toBe('check');
    expect(f.detail).toContain('x1 × x2 (1 of 4 empty, r = 1.000)');
    expect(f.detail).toContain('Polychoric correlation at ±1: x1 × x2');
    expect(a.causes[0].id).toBe('sparse');
  });
});

describe('parseAdmissibility', () => {
  it('reads R’s output, unboxed single values and missing parts included, and drops unknown matrices', () => {
    const p = parseAdmissibility({
      blocks: {
        label: 'G',
        matrices: [
          {
            matrix: 'latent',
            size: 2,
            finite: true,
            min: -1,
            max: 2,
            involved: 'f1',
            negativeDiagonal: [],
          },
          { matrix: 'bogus', size: 1 },
          { matrix: 'theta', size: 2, finite: false, involved: [], negativeDiagonal: [] },
        ],
      },
      vcovNames: ['a'],
      equalityConstraints: 2,
      sparse: null,
    })!;
    expect(p.blocks).toHaveLength(1);
    expect(p.blocks[0].matrices.map((m) => m.matrix)).toEqual(['latent', 'theta']);
    expect(p.blocks[0].matrices[0].involved).toEqual(['f1']);
    expect(p.blocks[0].matrices[1]).toMatchObject({ finite: false });
    expect(p.equalityConstraints).toBe(2);
    expect(p.sparse).toBeUndefined();
    expect(parseAdmissibility(null)).toBeUndefined();
    // A matrix with missing values is serious.
    const a = checkAdmissibility({ ...cbResult(), admissibility: p });
    expect(a.findings.some((f) => f.title.includes('missing or infinite'))).toBe(true);
  });
});

// Whole results, every field: the two files were written from these inputs on 2026-12-15 and each
// finding and cause checked by hand (Kolenikov & Bollen's intervals, r = cov / √(va·vb), the dedup
// of a pair found twice, the Heywood link, the eigenvalue grading, the group labels, the order).
describe('checkAdmissibility, whole results', () => {
  const golden = (name: string) =>
    JSON.parse(
      readFileSync(
        join(__dirname, '__fixtures__', 'admissibility', `reviewed-${name}.json`),
        'utf8',
      ),
    );
  it('parameters: negative variances, correlations beyond ±1 (found once), standardised loadings', () => {
    const a = checkAdmissibility(
      withEstimates(
        [
          est('x3', '~~', 'x3', -0.05, 0.02),
          est('x2', '~~', 'x2', -0.01, 0.1),
          est('Anxiety', '=~', 'x2', 0.9, 0.1, 1.04),
          est('Anxiety', '=~', 'x1', 1, null, 1.2),
          est('y1', '~~', 'y1', 0.4),
          est('y2', '~~', 'y2', 0.25),
          est('y1', '~~', 'y2', 0.35),
          est('Anxiety', '~~', 'Anxiety', 0.5),
          est('Depression', '~~', 'Depression', 0.2),
          est('Anxiety', '~~', 'Depression', 0.4),
        ],
        {
          lvCor: [
            [1, 1.02],
            [1.02, 1],
          ],
        },
      ),
    );
    expect(a).toEqual(golden('parameters'));
  });
  it('matrices per group, vcov with group names, sparse cells', () => {
    const spectrum = (matrix: string, min: number, max: number, extra = {}) => ({
      matrix,
      size: 3,
      finite: true,
      min,
      max,
      involved: ['A', 'B'],
      negativeDiagonal: [],
      ...extra,
    });
    const g = cbResult();
    const a = checkAdmissibility({
      ...g,
      vcov: [
        [0.01, 0.02, 0],
        [0.02, 0.01, 0],
        [0, 0, 0.03],
      ],
      groups: { labels: ['Girls', 'Boys'], results: [g, g], score: [] },
      admissibility: info({
        blocks: [
          {
            label: '1',
            matrices: [
              spectrum('sample', 0.3, 4),
              spectrum('latent', -0.1, 1),
              spectrum('theta', 0, 1.2),
              spectrum('implied', 1e-12, 4, { involved: [] }),
            ] as never,
          },
          {
            label: '2',
            matrices: [
              spectrum('psi', 0.2, 1),
              { matrix: 'implied', size: 3, finite: false, involved: [], negativeDiagonal: [] },
            ] as never,
          },
        ],
        vcovNames: ['F =~ x2 (1)', 'F =~ x2 (2)', 'c'],
        sparse: [
          {
            pairs: [
              { a: 'x1', b: 'x2', cells: 4, empty: 1, sparse: 2, r: 1 },
              { a: 'x1', b: 'x3', cells: 4, empty: 2, sparse: 2, r: 0.5 },
            ],
            total: 3,
          },
          { pairs: [], total: 0 },
        ],
      }),
    });
    expect(a).toEqual(golden('matrices'));
  });
});

describe('checkAdmissibility, at the boundaries', () => {
  const kinds = (cb: CbResult) => checkAdmissibility(cb).findings.map((f) => f.kind);
  it('a variance of exactly 0 is not negative; an interval reaching exactly 0 includes it', () => {
    expect(kinds(withEstimates([est('x3', '~~', 'x3', 0, 0.02)]))).toEqual([]);
    const se = 0.02;
    const edge = checkAdmissibility(withEstimates([est('x3', '~~', 'x3', -Z95 * se, se)]));
    expect(waldInterval(-Z95 * se, se)[1]).toBe(0);
    expect(edge.findings[0].severity).toBe('check');
  });
  it('a negative variance without a (finite) standard error is serious, and said to be ungraded', () => {
    for (const se of [null, NaN, Infinity]) {
      const [f] = checkAdmissibility(withEstimates([est('x3', '~~', 'x3', -0.05, se)])).findings;
      expect(f).toEqual({
        severity: 'serious',
        kind: 'negative-variance',
        block: null,
        params: ['x3'],
        title: 'Negative residual variance of x3',
        detail:
          'Estimate -0.050; no standard error, so it cannot be judged against sampling error.',
      });
    }
  });
  it('a correlation of exactly ±1 is within bounds; one with a variance that is not positive is not judged', () => {
    const pair = (cov: number, va: number, vb: number) =>
      kinds(
        withEstimates([
          est('y1', '~~', 'y1', va),
          est('y2', '~~', 'y2', vb),
          est('y1', '~~', 'y2', cov),
        ]),
      ).filter((k) => k === 'correlation');
    expect(pair(0.2, 0.2, 0.2)).toEqual([]);
    expect(pair(-0.2, 0.2, 0.2)).toEqual([]);
    expect(pair(-0.21, 0.2, 0.2)).toEqual(['correlation']);
    expect(pair(0.5, 0, 0.2)).toEqual([]);
    expect(pair(0.5, -0.1, 0.2)).toEqual([]);
    // (either variance: a zero one would give an infinite correlation)
    expect(pair(0.5, 0.2, 0)).toEqual([]);
    expect(pair(0.5, 0.2, -0.1)).toEqual([]);
    const implied = (v: number) =>
      kinds(
        withEstimates([], {
          lvCor: [
            [1, v],
            [v, 1],
          ],
        }),
      );
    expect(implied(1)).toEqual([]);
    expect(implied(NaN)).toEqual([]);
    expect(implied(-1.01)).toEqual(['correlation']);
  });
  it('a standardised loading of exactly ±1, or not a number, is within bounds', () => {
    for (const std of [1, -1, NaN])
      expect(kinds(withEstimates([est('Anxiety', '=~', 'x2', 0.9, 0.1, std)]))).toEqual([]);
    expect(kinds(withEstimates([est('Anxiety', '=~', 'x2', 0.9, 0.1, -1.01)]))).toEqual([
      'std-loading',
    ]);
  });
  it('two exogenous factors correlated beyond ±1: a latent correlation, too many factors', () => {
    const cb = withEstimates(
      [
        est('Anxiety', '~~', 'Anxiety', 0.5),
        est('Stress', '~~', 'Stress', 0.2),
        est('Anxiety', '~~', 'Stress', 0.4),
      ],
      { constructs: ['Anxiety', 'Depression', 'Stress'], r2Constructs: [null, 0.3, null] },
    );
    const a = checkAdmissibility(cb);
    expect(a.findings.map((f) => f.title)).toEqual([
      'Latent correlation of Anxiety and Stress beyond ±1',
    ]);
    expect(a.causes.map((c) => c.id)).toEqual(['overfactoring']);
  });
  it('a factor with two indicators adds “too few indicators” to a negative variance or a latent correlation', () => {
    const two = {
      indicators: ['x1', 'x2', 'y1', 'y2', 'y3'].map((name, i) => ({
        name,
        construct: i < 2 ? 0 : 1,
      })),
    };
    const neg = checkAdmissibility(withEstimates([est('x2', '~~', 'x2', -0.05, 0.02)], two));
    expect(neg.causes.map((c) => c.id)).toEqual(['misspecification', 'few-indicators']);
    const small = checkAdmissibility(withEstimates([est('x2', '~~', 'x2', -0.01, 0.1)], two));
    expect(small.causes.map((c) => c.id)).toEqual(['sampling', 'few-indicators']);
    // three indicators each: not added
    const three = checkAdmissibility(withEstimates([est('x2', '~~', 'x2', -0.01, 0.1)]));
    expect(three.causes.map((c) => c.id)).toEqual(['sampling']);
  });
  it('only non-significant negative variances: sampling error is the first suspect, before a lone loading', () => {
    const a = checkAdmissibility(
      withEstimates([est('Anxiety', '=~', 'x1', 1, null, 1.2), est('x2', '~~', 'x2', -0.01, 0.1)]),
    );
    expect(a.causes.map((c) => c.id)).toEqual(['sampling', 'loading']);
  });
  it('eigenvalues: exactly −√ε times the largest is zero, beyond it negative; a zero matrix is singular', () => {
    const grade = (min: number, max: number, matrix = 'implied') =>
      checkAdmissibility({
        ...cbResult(),
        admissibility: info({
          blocks: [
            {
              label: null,
              matrices: [
                {
                  matrix,
                  size: 3,
                  finite: true,
                  min,
                  max,
                  involved: [],
                  negativeDiagonal: [],
                } as never,
              ],
            },
          ],
        }),
      }).findings.map((f) => f.title);
    const singular =
      'The model-implied covariance matrix of the observed variables (Σ̂) is singular (an eigenvalue of zero)';
    const notPD =
      'The model-implied covariance matrix of the observed variables (Σ̂) is not positive definite';
    expect(grade(-EIGEN_TOLERANCE * 4, 4)).toEqual([singular]);
    expect(grade(-EIGEN_TOLERANCE * 4 * 1.5, 4)).toEqual([notPD]);
    expect(grade(EIGEN_TOLERANCE * 4 * 1.5, 4)).toEqual([]);
    expect(grade(0, 0)).toEqual([singular]);
    // θ and the latent matrices are singular by design (error variances or disturbances of 0): not reported
    expect(grade(0, 1, 'theta')).toEqual([]);
    expect(grade(0, 1, 'latent')).toEqual([]);
    expect(grade(0, 1, 'psi')).toEqual([]);
  });
  it('the findings come most serious first, and the status is the worst', () => {
    const a = checkAdmissibility(
      withEstimates(
        [est('Anxiety', '=~', 'x1', 1, null, 1.2), est('x3', '~~', 'x3', -0.05, 0.02)],
        {
          vcov: [
            [0.01, 0.01],
            [0.01, 0.01 + 1e-18],
          ],
        },
      ),
    );
    expect(a.findings.map((f) => f.severity)).toEqual(['serious', 'check', 'numerical']);
    expect(a.status).toBe('serious');
  });
});

describe('checkAdmissibility, what it says it checked', () => {
  it('one group: the matrices without “in every group and level”; every sparse pair shown: no “more”', () => {
    const a = checkAdmissibility({
      ...cbResult(),
      admissibility: info({
        sparse: [
          {
            pairs: [{ a: 'x1', b: 'x2', cells: 4, empty: 1, sparse: 2, r: 0.4 }],
            total: 1,
          },
        ],
      }),
    });
    expect(a.checked).toContain(
      'the eigenvalues of the sample, model-implied, latent, disturbance and residual covariance matrices',
    );
    const sparse = a.findings.find((f) => f.kind === 'sparse')!;
    expect(sparse.title).toBe(
      '1 pair of ordinal indicators with empty cells in their two-way table',
    );
    expect(sparse.detail).toBe(
      'x1 × x2 (1 of 4 empty, r = 0.400). Empty cells make the polychoric correlations unstable and can push them to ±1.',
    );
  });
});

describe('parseAdmissibility, field by field', () => {
  it('reads every part of R’s output, and falls back where R left a part out or boxed it differently', () => {
    const p = parseAdmissibility({
      blocks: [
        null,
        'junk',
        {
          label: 3,
          matrices: [
            { matrix: 'sample', involved: 'x1', negativeDiagonal: 7 },
            { matrix: 'implied', size: 4, finite: true, min: -1, max: 2, involved: ['a', 'b'] },
          ],
        },
      ],
      vcovNames: 'only',
      sparse: {
        pairs: [
          { a: 1, b: 'y', cells: 9, empty: 2, sparse: 3, r: 0.97 },
          { a: 'p', b: 'q' },
        ],
        total: 5,
      },
    });
    expect(p).toStrictEqual({
      blocks: [
        {
          label: null,
          matrices: [
            {
              matrix: 'sample',
              size: 0,
              finite: true,
              involved: ['x1'],
              negativeDiagonal: [],
            },
            {
              matrix: 'implied',
              size: 4,
              finite: true,
              min: -1,
              max: 2,
              involved: ['a', 'b'],
              negativeDiagonal: [],
            },
          ],
        },
      ],
      vcovNames: ['only'],
      equalityConstraints: 0,
      sparse: [
        {
          pairs: [
            { a: '1', b: 'y', cells: 9, empty: 2, sparse: 3, r: 0.97 },
            { a: 'p', b: 'q', cells: 0, empty: 0, sparse: 0, r: NaN },
          ],
          total: 5,
        },
      ],
    });
    // an empty object is no block; no sparse part, no field
    expect(parseAdmissibility({ blocks: {}, sparse: [] })).toStrictEqual({
      blocks: [],
      vcovNames: [],
      equalityConstraints: 0,
    });
    expect(parseAdmissibility('text')).toBeUndefined();
  });
});

describe('the parameters vcov names', () => {
  const vcov = [
    [0.01, 0.01, 0],
    [0.01, 0.01, 0],
    [0, 0, 0.03],
  ];
  const finding = (cb: CbResult) => checkAdmissibility(cb).findings.find((f) => f.kind === 'vcov')!;
  it('from the estimates’ indices when R gave none: out-of-range indices ignored, the first claim kept, the rest numbered', () => {
    const f = finding(
      withEstimates(
        [
          { ...est('Anxiety', '=~', 'x2', 0.9), index: 1 },
          { ...est('Anxiety', '=~', 'x3', 0.5), index: 1 },
          { ...est('x1', '~~', 'x1', 0.4), index: 3 },
          { ...est('y3', '~~', 'y3', 0.3), index: -1 },
        ],
        { vcov },
      ),
    );
    expect(f.params).toEqual(['parameter 1', 'Anxiety =~ x2']);
  });
  it('R’s names with group codes become the group names shown, and only where they end in the code', () => {
    const g = cbResult();
    const f = finding({
      ...g,
      vcov,
      groups: { labels: ['Girls', 'Girls2'], results: [g, g], score: [] },
      admissibility: info({
        blocks: [
          { label: '1', matrices: [] },
          { label: 'Girls2', matrices: [] },
        ],
        vcovNames: ['F =~ x2 (1)', 'F =~ x2 (1) x', 'c (Girls2)'],
      }),
    });
    expect(f.params).toEqual(['F =~ x2 (Girls)', 'F =~ x2 (1) x']);
  });
});

describe('vcovSpectrum', () => {
  const sp = (vcov: number[][] | null, equalityConstraints = 0) =>
    vcovSpectrum({ ...cbResult(), vcov, admissibility: info({ equalityConstraints }) });
  it('none for a missing, one-parameter, non-finite or all-zero matrix', () => {
    expect(sp(null)).toBeNull();
    expect(sp([[0.01]])).toBeNull();
    expect(
      sp([
        [0.01, NaN],
        [NaN, 0.01],
      ]),
    ).toBeNull();
    expect(
      sp([
        [0, 0],
        [0, 0],
      ]),
    ).toBeNull();
  });
  it('the smallest and largest eigenvalues and the smallest one’s vector; no more dropped than leaves one', () => {
    const s = sp(
      [
        [0.04, 0, 0],
        [0, 0.01, 0],
        [0, 0, 0.02],
      ],
      5,
    )!;
    expect(s.dropped.map((x) => +x.toFixed(12))).toEqual([0.01, 0.02]);
    expect(s.min).toBeCloseTo(0.04, 12);
    expect(s.max).toBeCloseTo(0.04, 12);
    expect(s.vector.map((x) => Math.abs(x))).toEqual([1, 0, 0]);
    const t = sp([
      [0.04, 0, 0],
      [0, 0.01, 0],
      [0, 0, 0.02],
    ])!;
    expect([t.min, t.max]).toEqual([0.01, 0.04].map((x) => expect.closeTo(x, 12)));
    expect(t.vector.map((x) => Math.abs(x))).toEqual([0, 1, 0]);
  });
  it('the finding names at most four parameters, the most involved first, and says how many it left out', () => {
    // the zero eigenvalue's eigenvector loads on all five, each at least half the largest: four named
    const u = [0.6, 0.55, 0.5, 0.45, 0.4];
    const n = Math.hypot(...u);
    const e = u.map((x) => x / n);
    // vcov = I − e eᵀ: eigenvalue 0 along e, 1 elsewhere
    const vcov = e.map((a, i) => e.map((b, j) => (i === j ? 1 : 0) - a * b));
    const f = checkAdmissibility({
      ...cbResult(),
      vcov,
      admissibility: info({ vcovNames: ['a', 'b', 'c', 'd', 'e'], equalityConstraints: 0 }),
    }).findings[0];
    expect(f.params).toEqual(['a', 'b', 'c', 'd']);
    const g = checkAdmissibility({
      ...cbResult(),
      vcov: [
        [0.01, 0.01, 0, 0],
        [0.01, 0.01, 0, 0],
        [0, 0, 0.02, 0.02],
        [0, 0, 0.02, 0.02],
      ],
      admissibility: info({ vcovNames: ['a', 'b', 'c', 'd'], equalityConstraints: 1 }),
    }).findings[0];
    expect(g.detail).toContain('(1 more, zero by the equality constraints, left out)');
  });
});

// Cases the core mutation hand-check (scripts/mutation/staticMutants.mjs) showed no test would notice.
describe('checkAdmissibility: what the mutation hand-check showed untested', () => {
  const titles = (cb: CbResult, kind: string) =>
    checkAdmissibility(cb)
      .findings.filter((f) => f.kind === kind)
      .map((f) => f.title);
  const matrix = (spectra: Record<string, unknown>[]) =>
    checkAdmissibility({
      ...cbResult(),
      admissibility: parseAdmissibility({
        blocks: [{ label: null, matrices: spectra }],
        vcovNames: [],
        equalityConstraints: 0,
      }),
    }).findings.filter((f) => f.kind === 'matrix');
  const spectrum = (m: string, min: number | undefined, max: number | undefined, extra = {}) => ({
    matrix: m,
    size: 3,
    finite: true,
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
    involved: ['x3', 'x4'],
    negativeDiagonal: [],
    ...extra,
  });

  it('parses a psi matrix, a block label only when it is text, and no block from a string', () => {
    const p = parseAdmissibility({
      blocks: [
        { label: 'G1', matrices: [spectrum('psi', 0.1, 1)] },
        { label: 3, matrices: [] },
      ],
    })!;
    expect(p.blocks.map((b) => b.label)).toEqual(['G1', null]);
    expect(p.blocks[0].matrices.map((m) => m.matrix)).toEqual(['psi']);
    expect(parseAdmissibility({ blocks: 'ab' })!.blocks).toEqual([]);
  });

  it('an infinitely negative variance without a standard error is shown as —', () => {
    const [f] = checkAdmissibility(
      withEstimates([est('x3', '~~', 'x3', -Infinity, null)]),
    ).findings;
    expect(f.detail).toBe(
      'Estimate —; no standard error, so it cannot be judged against sampling error.',
    );
  });

  it('a latent covariance beyond ±1 is residual only next to an endogenous construct, R² missing or not', () => {
    const pair = (over: Partial<CbResult>) =>
      titles(
        withEstimates(
          [
            est('Anxiety', '~~', 'Anxiety', 1),
            est('Depression', '~~', 'Depression', 1),
            est('Anxiety', '~~', 'Depression', 1.2),
          ],
          over,
        ),
        'correlation',
      );
    expect(pair({})).toEqual(['Residual correlation of Anxiety and Depression beyond ±1']);
    expect(pair({ r2Constructs: undefined, lvCor: undefined })).toEqual([
      'Latent correlation of Anxiety and Depression beyond ±1',
    ]);
    // (a factor and an observed covariate: not two latent variables)
    const covariate = withEstimates(
      [
        est('Anxiety', '~~', 'Anxiety', 1),
        est('age', '~~', 'age', 1),
        est('Anxiety', '~~', 'age', 1.2),
      ],
      { r2Constructs: [null, null] },
    );
    expect(titles(covariate, 'correlation')).toEqual([
      'Residual correlation of Anxiety and age beyond ±1',
    ]);
  });

  it('an implied latent correlation beyond ±1 is reported once per pair, whichever way round the covariance is', () => {
    const cb = withEstimates(
      [
        est('Anxiety', '~~', 'Anxiety', 1),
        est('Stress', '~~', 'Stress', 1),
        est('Stress', '~~', 'Anxiety', 1.2),
      ],
      {
        constructs: ['Anxiety', 'Depression', 'Stress'],
        r2Constructs: [null, 0.3, null],
        lvCor: [
          [1, 1.1, 1.2],
          [1.1, 1, 0.3],
          [1.2, 0.3, 1],
        ],
      },
    );
    const f = checkAdmissibility(cb).findings.filter((x) => x.kind === 'correlation');
    expect(f.map((x) => x.title)).toEqual([
      'Latent correlation of Stress and Anxiety beyond ±1',
      'Implied correlation of Anxiety and Depression beyond ±1',
    ]);
    expect(f[1]).toEqual({
      severity: 'serious',
      kind: 'correlation',
      block: null,
      params: ['Anxiety', 'Depression'],
      title: 'Implied correlation of Anxiety and Depression beyond ±1',
      detail:
        'r = 1.100 in the model-implied correlations of the latent variables. A correlation cannot exceed 1 in size.',
    });
  });

  it('a standardised loading takes the negative variance of its own group only; a path above 1 is no loading', () => {
    const g1 = withEstimates([est('x3', '~~', 'x3', -0.05, 0.02)]);
    const g2 = withEstimates([est('Anxiety', '=~', 'x3', 0.9, 0.1, 1.2)]);
    const a = checkAdmissibility({
      ...g1,
      groups: { labels: ['Girls', 'Boys'], results: [g1, g2], score: [] },
    });
    expect(a.findings.find((f) => f.kind === 'std-loading')!.severity).toBe('check');
    expect(
      titles(withEstimates([est('Depression', '~', 'Anxiety', 0.9, 0.1, 1.3)]), 'std-loading'),
    ).toEqual([]);
  });

  it('an eigenvalue that is missing grades as unknown; an all-zero θ is singular by design', () => {
    const unknown = 'holds missing or infinite values';
    expect(matrix([spectrum('implied', undefined, 4)])[0].title).toContain(unknown);
    expect(matrix([spectrum('implied', 0.1, undefined)])[0].title).toContain(unknown);
    expect(matrix([spectrum('implied', 0.1, 4, { finite: false })])[0].title).toContain(unknown);
    expect(matrix([spectrum('theta', 0, 0)])).toEqual([]);
  });

  it('ψ and θ are reported on their own; a sample matrix of rank below full is serious', () => {
    expect(matrix([spectrum('psi', -0.05, 1.5)]).map((f) => f.title)).toEqual([
      'The covariance matrix of the structural disturbances (ψ) is not positive definite',
    ]);
    // (a negative diagonal with other variables involved: more than the negative variance)
    expect(
      matrix([spectrum('theta', -0.04, 1, { negativeDiagonal: ['x3'] })]).map((f) => f.title),
    ).toEqual(['The residual covariance matrix of the indicators (θ) is not positive definite']);
    const sample = matrix([spectrum('sample', 1e-12, 4)]);
    expect(sample.map((f) => [f.severity, f.title])).toEqual([
      [
        'serious',
        'The sample covariance (or polychoric correlation) matrix is singular (an eigenvalue of zero)',
      ],
    ]);
  });

  it('vcov: no spectrum with a value missing; a zero variance on the diagonal is still scaled by the largest', () => {
    expect(
      vcovSpectrum(
        withEstimates([], {
          vcov: [
            [1, NaN],
            [0, 1],
          ],
        }),
      ),
    ).toBeNull();
    const sp = vcovSpectrum(
      withEstimates([], {
        vcov: [
          [0, 0],
          [0, 1],
        ],
      }),
    )!;
    expect([sp.min, sp.max]).toEqual([0, 1]);
  });

  it('vcov: graded relative to the largest eigenvalue, the parameters most involved first, the small ones left out', () => {
    const grade = (lmin: number) =>
      checkAdmissibility(
        withEstimates([], {
          vcov: [
            [100, 0],
            [0, lmin],
          ],
        }),
      ).findings.map((f) => f.severity);
    // (√ε·100 ≈ 1.5e-6: −1e-6 is rounding, −1e-5 is not)
    expect(grade(-1e-6)).toEqual(['numerical']);
    expect(grade(-1e-5)).toEqual(['serious']);
    // a projection with null vector (2, 3, 1): b and a involved, in that order; c (1 < 3/2) not
    const n = [2, 3, 1];
    const vcov = n.map((x, i) => n.map((y, j) => (i === j ? 1 : 0) - (x * y) / 14));
    const a = checkAdmissibility({
      ...withEstimates([], { vcov }),
      admissibility: info({ vcovNames: ['a', 'b', 'c'] }),
    });
    const [f] = a.findings;
    expect(f.params).toEqual(['b', 'a']);
    expect(f.title).toBe(
      'The covariance matrix of the estimates (vcov) has an eigenvalue of about zero',
    );
  });

  it('vcov names from the estimates carry the group label', () => {
    const g = withEstimates([
      { ...est('Anxiety', '=~', 'x2', 0.9), index: 0 },
      { ...est('Anxiety', '=~', 'x3', 0.5), index: 1 },
    ]);
    const a = checkAdmissibility({
      ...g,
      vcov: [
        [1, 1],
        [1, 1],
      ],
      groups: { labels: ['Girls', 'Boys'], results: [g, g], score: [] },
    });
    expect(a.findings.find((f) => f.kind === 'vcov')!.params.sort()).toEqual([
      'Anxiety =~ x2 (Girls)',
      'Anxiety =~ x3 (Girls)',
    ]);
  });

  it('sparse tables: six pairs shown and the rest counted, polychorics at ±1 listed, an empty group skipped', () => {
    const pairs = [0.2, 1, 0.999, -1, 0.3, 0.4, 0.5].map((r, i) => ({
      a: `u${i}`,
      b: `v${i}`,
      cells: 4,
      empty: 1,
      sparse: 1,
      r,
    }));
    const f = checkAdmissibility({
      ...cbResult(),
      admissibility: info({
        sparse: [
          { pairs, total: 7 },
          { pairs: [], total: 0 },
        ],
      }),
    }).findings.filter((x) => x.kind === 'sparse');
    expect(f).toHaveLength(1);
    expect(f[0].params).toHaveLength(12);
    expect(f[0].detail).toContain('u5 × v5 (1 of 4 empty, r = 0.400), and 1 more.');
    expect(f[0].detail).toContain('Polychoric correlation at ±1: u1 × v1, u3 × v3.');
  });

  it('non-convergence, said in full', () => {
    const a = checkAdmissibility(withEstimates([], { converged: false, iterations: 1000 }));
    expect(a.findings[0]).toEqual({
      severity: 'serious',
      kind: 'nonconvergence',
      block: null,
      params: [],
      title: 'The estimation did not converge',
      detail: 'Stopped after 1000 iterations without reaching a solution.',
    });
  });

  it('causes: a negative latent variance is no latent matrix; a sample matrix alone is the data', () => {
    const latentVariance = checkAdmissibility(
      withEstimates([est('Anxiety', '~~', 'Anxiety', -0.5, 0.1)]),
    );
    expect(latentVariance.causes.map((c) => c.id)).toEqual(['misspecification']);
    const data = checkAdmissibility({
      ...cbResult(),
      admissibility: info({
        blocks: [{ label: null, matrices: [spectrum('sample', -1e-3, 4) as never] }],
      }),
    });
    expect(data.causes.map((c) => c.id)).toEqual(['data']);
  });

  it('causes: “too few indicators” counts each factor’s own indicators, and only next to a negative variance or latent correlation', () => {
    const single = {
      constructs: ['A', 'B', 'C'],
      r2Constructs: [null, null, null],
      indicators: ['a1', 'b1', 'c1', 'c2', 'c3'].map((name, i) => ({
        name,
        construct: Math.min(i, 2),
      })),
    };
    expect(
      checkAdmissibility(withEstimates([est('c2', '~~', 'c2', -0.05, 0.02)], single)).causes.map(
        (c) => c.id,
      ),
    ).toEqual(['misspecification']);
    const two = {
      indicators: ['x1', 'x2', 'y1', 'y2', 'y3'].map((name, i) => ({
        name,
        construct: i < 2 ? 0 : 1,
      })),
    };
    const vcovOnly = checkAdmissibility(
      withEstimates([], {
        ...two,
        vcov: [
          [100, 0],
          [0, -1e-6],
        ],
      }),
    );
    expect(vcovOnly.causes.map((c) => c.id)).toEqual(['numerical']);
  });

  it('causes: a loading above 1 is alone unless its own indicator’s variance is negative; small negatives put sampling first', () => {
    const a = checkAdmissibility(
      withEstimates([
        est('x3', '~~', 'x3', 0.1),
        est('y1', '~~', 'y1', 0.1),
        est('x3', '~~', 'y1', 0.5),
        est('Anxiety', '=~', 'x3', 0.9, 0.1, 1.2),
      ]),
    );
    expect(a.causes.map((c) => c.id)).toEqual(['misspecification', 'loading']);
    const b = checkAdmissibility(
      withEstimates(
        [
          est('x2', '~~', 'x2', -0.01, 0.1),
          est('Anxiety', '~~', 'Anxiety', 1),
          est('Stress', '~~', 'Stress', 1),
          est('Anxiety', '~~', 'Stress', 1.2),
        ],
        { constructs: ['Anxiety', 'Depression', 'Stress'], r2Constructs: [null, 0.3, null] },
      ),
    );
    expect(b.causes.map((c) => c.id)).toEqual(['sampling', 'overfactoring']);
  });

  it('the causes and badges, said in full', () => {
    const cause = (cb: CbResult, id: string) =>
      checkAdmissibility(cb).causes.find((c) => c.id === id);
    expect(cause(withEstimates([], { converged: false }), 'nonconvergence')).toEqual({
      id: 'nonconvergence',
      title: 'The estimation did not converge',
      advice:
        'The estimates are not a solution and should not be interpreted. Check the model for errors first (a misplaced arrow, a factor without a scale), then simplify it or give better starting values.',
      source: 'Chen et al. (2001)',
    });
    const two = {
      indicators: ['x1', 'x2', 'y1', 'y2', 'y3'].map((name, i) => ({
        name,
        construct: i < 2 ? 0 : 1,
      })),
    };
    expect(
      cause(withEstimates([est('x2', '~~', 'x2', -0.05, 0.02)], two), 'few-indicators'),
    ).toEqual({
      id: 'few-indicators',
      title: 'Too few indicators per factor',
      advice:
        'Factors with only two indicators are identified only through their relations with other factors, and improper solutions are much more common with two (or three) indicators, more so in small samples. Add indicators where you can.',
      source: 'Anderson & Gerbing (1984); Bollen (1989)',
    });
    expect(
      cause(
        {
          ...cbResult(),
          admissibility: info({
            blocks: [{ label: null, matrices: [spectrum('sample', -1e-3, 4) as never] }],
          }),
        },
        'data',
      ),
    ).toEqual({
      id: 'data',
      title: 'A problem in the data',
      advice:
        'A sample matrix that is not positive definite comes from the data, not the model: a variable that is a sum or copy of others, more variables than cases, pairwise deletion, or polychoric correlations estimated pair by pair. Check the data before the model.',
      source: 'Wothke (1993)',
    });
    expect(
      cause(
        withEstimates([], {
          vcov: [
            [100, 0],
            [0, -1e-6],
          ],
        }),
        'numerical',
      ),
    ).toEqual({
      id: 'numerical',
      title: 'Rounding error only',
      advice:
        'An eigenvalue of about zero relative to the largest is numerical noise. When nothing else is flagged it can be ignored.',
      source: 'Venables & Ripley (2002)',
    });
    expect(STATUS_LABEL).toEqual({
      admissible: 'Admissible',
      numerical: 'Admissible (numerical notes only)',
      check: 'Check the flagged values',
      serious: 'Not admissible',
    });
  });
});
