// CB-SEM details the core mutation hand-check (scripts/mutation/staticMutants.mjs) showed no test would
// notice: values the user fixes (each on its own parameter, kept beside covariates, refused where there is
// nothing to fix), composite reliability, residual correlations, R² of exogenous constructs, the Heywood
// warning, fixed estimates without a p-value, covariates under ML and least squares, and latent interactions
// (unknown constructs, main effects, blocks of unequal size).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb, type CbResult } from './cbsem';
import { parseCsv } from './dataset';
import { mulberry32 } from './stats';
import type { Dataset, ModelSpec } from './types';

const mobi = parseCsv(readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8')).dataset;
const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const factor = (name: string, indicators: string[], extra: object = {}) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
  ...extra,
});
const paths = (...p: [string, string][]) => p.map(([from, to]) => ({ from, to }));
const row = (r: CbResult, lhs: string, op: string, rhs: string) =>
  r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;

const three: ModelSpec = {
  constructs: [
    factor('IMAG', items('IMAG', 3)),
    factor('EXPE', items('CUEX', 3)),
    factor('SAT', items('CUSA', 3)),
  ],
  paths: paths(['IMAG', 'SAT'], ['EXPE', 'SAT']),
};

describe('values the user fixes', () => {
  it('a fixed path is that path, not the other one into the same construct', () => {
    const r = estimateCb(mobi, {
      ...three,
      paths: [
        { from: 'IMAG', to: 'SAT' },
        { from: 'EXPE', to: 'SAT', fixed: 0.2 },
      ],
    });
    expect(row(r, 'SAT', '~', 'EXPE')).toMatchObject({ kind: 'fixed', est: 0.2, se: null });
    expect(row(r, 'SAT', '~', 'IMAG')).toMatchObject({ kind: 'regression' });
  });

  it('a fixed error covariance is that pair, not another sharing an indicator', () => {
    const r = estimateCb(mobi, {
      ...three,
      covariances: [
        { a: 'CUSA1', b: 'CUSA3', kind: 'indicator' },
        { a: 'CUSA2', b: 'CUSA3', kind: 'indicator', fixed: 0.05 },
      ],
    });
    expect(row(r, 'CUSA2', '~~', 'CUSA3')).toMatchObject({ kind: 'fixed', est: 0.05 });
    expect(row(r, 'CUSA1', '~~', 'CUSA3')).toMatchObject({ kind: 'rescov' });
  });

  it('a fixed latent covariance stays fixed beside an observed covariate, under ML and least squares', () => {
    const spec: ModelSpec = {
      constructs: [...three.constructs, factor('VAL', ['PERV1'], { covariate: true })],
      paths: paths(['IMAG', 'SAT'], ['EXPE', 'SAT'], ['VAL', 'SAT']),
      covariances: [{ a: 'IMAG', b: 'EXPE', kind: 'construct', fixed: 0.3 }],
    };
    for (const estimator of ['ML', 'GLS'] as const) {
      const r = estimateCb(mobi, spec, 'casewise', estimator);
      const cov = r.estimates.find(
        (e) =>
          e.op === '~~' &&
          ((e.lhs === 'IMAG' && e.rhs === 'EXPE') || (e.lhs === 'EXPE' && e.rhs === 'IMAG')),
      )!;
      expect(cov.est, estimator).toBe(0.3);
      expect(cov.se, estimator).toBeNull();
    }
  });

  it('a fixed component loading of a higher-order factor is held, and reported as fixed', () => {
    const r = estimateCb(mobi, {
      constructs: [
        factor('IMAG', items('IMAG', 3)),
        factor('EXPE', items('CUEX', 3)),
        factor('SAT', items('CUSA', 3)),
        {
          name: 'G',
          mode: 'A',
          type: 'factor',
          indicators: [],
          components: ['IMAG', 'EXPE', 'SAT'],
          componentLoadings: { SAT: 0.8 },
        },
      ],
      paths: [],
    });
    expect(row(r, 'G', '=~', 'SAT')).toMatchObject({ kind: 'fixed-loading', est: 0.8, se: null });
    // (no free loading beside it, and in the model: SAT's standardised loading on G is not 0)
    expect(
      r.estimates.filter((e) => e.lhs === 'G' && e.op === '=~' && e.rhs === 'SAT'),
    ).toHaveLength(1);
    expect(row(r, 'G', '=~', 'SAT').std).toBeGreaterThan(0.3);
    expect(row(r, 'G', '=~', 'EXPE')).toMatchObject({ kind: 'hoLoading' });
  });

  it('what is fixed twice is refused, saying which', () => {
    expect(() =>
      estimateCb(mobi, {
        ...three,
        paths: [
          ...three.paths,
          { from: 'EXPE', to: 'SAT', fixed: 0.2 },
          { from: 'EXPE', to: 'SAT', fixed: 0.3 },
        ],
      }),
    ).toThrow('The path EXPE → SAT cannot be fixed.');
    expect(() =>
      estimateCb(mobi, {
        ...three,
        covariances: [
          { a: 'IMAG', b: 'EXPE', kind: 'construct', fixed: 0.3 },
          { a: 'IMAG', b: 'EXPE', kind: 'construct', fixed: 0.4 },
        ],
      }),
    ).toThrow('The covariance IMAG ↔ EXPE cannot be fixed.');
    expect(() =>
      estimateCb(mobi, {
        ...three,
        covariances: [
          { a: 'CUSA1', b: 'CUSA2', kind: 'indicator', fixed: 0.05 },
          { a: 'CUSA1', b: 'CUSA2', kind: 'indicator', fixed: 0.06 },
        ],
      }),
    ).toThrow('The error covariance CUSA1 ↔ CUSA2 cannot be fixed.');
  });
});

describe('what a CB-SEM result reports', () => {
  const r = estimateCb(mobi, three);
  const loadingsOf = (j: number) =>
    r.indicators.flatMap((x, i) => (x.construct === j ? [r.stdLoadings[i]] : []));

  it('composite reliability from the standardised loadings', () => {
    r.constructs.forEach((_, j) => {
      const l = loadingsOf(j);
      const sum = l.reduce((s, v) => s + v, 0);
      const err = l.reduce((s, v) => s + 1 - v * v, 0);
      expect(r.reliability[j].cr).toBeCloseTo((sum * sum) / (sum * sum + err), 12);
    });
  });

  it('residual correlations: sample minus model-implied, which within a factor is the product of the loadings', () => {
    const col = (name: string) => mobi.cols[mobi.names.indexOf(name)];
    const corr = (a: Float64Array, b: Float64Array) => {
      const n = a.length;
      const ma = a.reduce((s, v) => s + v, 0) / n;
      const mb = b.reduce((s, v) => s + v, 0) / n;
      let ab = 0,
        aa = 0,
        bb = 0;
      for (let i = 0; i < n; i++) {
        ab += (a[i] - ma) * (b[i] - mb);
        aa += (a[i] - ma) ** 2;
        bb += (b[i] - mb) ** 2;
      }
      return ab / Math.sqrt(aa * bb);
    };
    const [i, k] = [0, 1]; // IMAG1, IMAG2
    expect(r.residualCor[i][k]).toBeCloseTo(
      corr(col('IMAG1'), col('IMAG2')) - r.stdLoadings[i] * r.stdLoadings[k],
      10,
    );
    expect(r.residualCor[k][i]).toBeCloseTo(r.residualCor[i][k], 14);
    r.residualCor.forEach((rw, a) => expect(rw[a]).toBeCloseTo(0, 12));
  });

  it('no R² for an exogenous construct; a fixed estimate has no p-value', () => {
    expect(r.r2Constructs).toEqual([null, null, expect.any(Number)]);
    const marker = row(r, 'IMAG', '=~', 'IMAG1');
    expect(marker).toMatchObject({ kind: 'fixed-loading', se: null, z: null, p: null });
  });

  it('a negative variance is named as a Heywood case', () => {
    // one factor, three items: λ₁² = r₁₂·r₁₃ / r₂₃ = 1.28, so θ₁ < 0
    const heywood: Dataset = {
      names: ['a', 'b', 'c'],
      cols: [],
      moments: {
        S: [
          [1, 0.8, 0.8],
          [0.8, 1, 0.5],
          [0.8, 0.5, 1],
        ],
        n: 300,
      },
    };
    const h = estimateCb(heywood, { constructs: [factor('F', ['a', 'b', 'c'])], paths: [] });
    expect(h.warnings).toContain('Negative variance for a (Heywood case).');
  });

  it('a covariate: the same degrees of freedom under ML (held at the sample) and GLS (estimated), which says so', () => {
    const spec: ModelSpec = {
      constructs: [...three.constructs, factor('VAL', ['PERV1'], { covariate: true })],
      paths: paths(['IMAG', 'SAT'], ['EXPE', 'SAT'], ['VAL', 'SAT']),
    };
    const ml = estimateCb(mobi, spec, 'casewise', 'ML');
    const gls = estimateCb(mobi, spec, 'casewise', 'GLS');
    // 10 observed: 55 moments; the covariate's variance is not modelled under ML; 6 loadings, 3 paths,
    // 3 latent variances, 1 latent covariance, 9 residuals
    expect(ml.fit.df).toBe(55 - 1 - 22);
    expect(gls.fit.df).toBe(ml.fit.df);
    expect(gls.notes).toContainEqual(
      expect.stringMatching(
        /^GLS treats the covariates as random \(lavaan.s fixed\.x = FALSE for least squares\): their variances and covariances are estimated\.$/,
      ),
    );
    expect(ml.notes ?? []).not.toContainEqual(expect.stringMatching(/treats the covariates/));
  });

  it('casewise deletion chosen: no note about mean replacement', () => {
    const holes: Dataset = {
      ...mobi,
      cols: mobi.cols.map((c, j) =>
        mobi.names[j] === 'IMAG1' ? c.map((v, i) => (i < 5 ? NaN : v)) : c,
      ),
    };
    const warned = (missing: 'casewise' | 'mean') =>
      (estimateCb(holes, three, missing).warnings ?? []).some((w) =>
        w.startsWith('Mean replacement'),
      );
    expect(warned('mean')).toBe(true);
    expect(warned('casewise')).toBe(false);
  });
});

describe('an optimizer that does not converge', () => {
  it('says so, with the iterations it used, under every estimator', () => {
    // 30 cases: three items of one factor plus noise, three unrelated items, one with almost no
    // variance; no estimator reaches its convergence criterion in 500 iterations
    const r = mulberry32(1);
    const n = 30;
    const cols = Array.from({ length: 6 }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      const z = r() - 0.5;
      cols.forEach((c, k) => {
        c[i] = (k < 3 ? z * (k + 1) * 0.3 : 0) + (r() - 0.5) * (k === 5 ? 0.01 : 1);
      });
    }
    const data: Dataset = { names: ['a', 'b', 'c', 'd', 'e', 'h'], cols };
    const spec: ModelSpec = {
      constructs: [factor('F', ['a', 'b', 'c']), factor('G', ['d', 'e', 'h'])],
      paths: paths(['F', 'G']),
    };
    for (const estimator of ['ML', 'GLS', 'ULS'] as const) {
      const res = estimateCb(data, spec, 'casewise', estimator);
      expect(res.warnings, estimator).toContain(
        'The optimizer did not converge after 500 iterations.',
      );
    }
    // the same model on data it fits converges without the warning
    expect(estimateCb(mobi, three).warnings.some((w) => /converge/.test(w))).toBe(false);
  });
});

describe('latent interactions', () => {
  const mod: ModelSpec = {
    constructs: [
      factor('IMAG', items('IMAG', 3)),
      factor('VAL', items('PERV', 2)),
      factor('EXPE', items('CUEX', 3)),
      factor('SAT', items('CUSA', 3)),
    ],
    paths: paths(['IMAG', 'SAT'], ['VAL', 'SAT'], ['VAL', 'EXPE'], ['IMAG', 'EXPE']),
    moderations: [{ from: 'IMAG', moderator: 'VAL', to: 'SAT' }],
  };

  it('refuse an unknown predictor or outcome', () => {
    for (const mo of [
      { from: 'NOPE', moderator: 'VAL', to: 'SAT' },
      { from: 'IMAG', moderator: 'VAL', to: 'NOPE' },
    ])
      expect(() => estimateCb(mobi, { ...mod, moderations: [mo] })).toThrow(
        `Moderation VAL on ${mo.from} → ${mo.to} references an unknown construct.`,
      );
  });

  it('need the main effect on that outcome, not on another', () => {
    // (VAL → EXPE is there, VAL → SAT is not)
    expect(() =>
      estimateCb(mobi, {
        ...mod,
        paths: paths(['IMAG', 'SAT'], ['VAL', 'EXPE'], ['IMAG', 'EXPE']),
      }),
    ).toThrow('Moderation needs the main effect VAL → SAT.');
  });

  it('pair the items of blocks of unequal size up to the smaller one', () => {
    const r = estimateCb(mobi, mod);
    const term = r.constructs.indexOf('IMAG × VAL');
    expect(r.indicators.filter((x) => x.construct === term).map((x) => x.name)).toEqual([
      'IMAG1×PERV1',
      'IMAG2×PERV2',
    ]);
  });
});
