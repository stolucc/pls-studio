// PLS results that need a warning or a label: Mode B weights of (nearly)
// collinear indicators, very small samples, and the definitions of d_G and f²
// where seminr and cSEM differ (references: cSEM 0.7.1's calculateDG on mobi,
// csem_plsc_mixed.json from scripts/make-csem-fixtures.R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootstrapPls } from './bootstrap';
import { estimateCb } from './cbsem';
import { parseCsv } from './dataset';
import {
  compileModel,
  estimatePls,
  htmtChecked,
  plsCore,
  plscProblems,
  standardizeColumns,
} from './pls';
import { mulberry32 } from './stats';
import { DEFAULT_OPTIONS, PLS_DEFINITION_NOTES, type Dataset, type ModelSpec } from './types';

const hs = parseCsv(
  readFileSync(
    join(__dirname, '__fixtures__', 'validation', 'data', 'holzinger_swineford.csv'),
    'utf8',
  ),
).dataset;
const col = (name: string) => hs.cols[hs.names.indexOf(name)];
const factor = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
});
const formative = (name: string, indicators: string[]) => ({
  name,
  mode: 'B' as const,
  type: 'composite' as const,
  indicators,
});

describe('Mode B weights of collinear indicators', () => {
  const x1 = col('x1');
  const rnd = mulberry32(5);
  const withCopy = (noise: number): Dataset => ({
    names: [...hs.names, 'x1b'],
    cols: [...hs.cols, Float64Array.from(x1, (v) => v + noise * (rnd() - 0.5))],
  });
  const spec: ModelSpec = {
    constructs: [formative('visual', ['x1', 'x1b', 'x2']), factor('textual', ['x4', 'x5', 'x6'])],
    paths: [{ from: 'visual', to: 'textual' }],
  };

  it('a duplicated item: refused with the items named, instead of absurd weights', () => {
    expect(() => estimatePls(withCopy(1e-9), spec)).toThrow(
      /Mode B weights of visual cannot be estimated: its indicators x1, x1b are \(nearly\) linearly dependent/,
    );
  });

  it('a near copy: estimated, with a warning that the weights are unstable', () => {
    const r = estimatePls(withCopy(0.02), spec);
    expect(r.warnings?.join(' ')).toMatch(/Mode B weights of visual are unstable: x1, x1b/);
    // Mode A on the same block is unaffected (its weights are correlations).
    const modeA = estimatePls(withCopy(0.02), {
      ...spec,
      constructs: [factor('visual', ['x1', 'x1b', 'x2']), spec.constructs[1]],
    });
    expect(modeA.warnings).toBeUndefined();
  });

  it('a copy within numerical noise is refused even where a Cholesky factor still exists', () => {
    expect(() => estimatePls(withCopy(1e-6), spec)).toThrow(
      /Mode B weights of visual cannot be estimated: its indicators x1, x1b are/,
    );
  });

  it('a two-item Mode B block is checked too', () => {
    const two: ModelSpec = {
      ...spec,
      constructs: [formative('visual', ['x1', 'x1b']), spec.constructs[1]],
    };
    expect(estimatePls(withCopy(0.02), two).warnings?.join(' ')).toMatch(
      /Mode B weights of visual are unstable: x1, x1b/,
    );
  });

  it('a Mode A block with an exact copy is estimated, with the VIFs lm() gives (infinite for the copies)', () => {
    const exact = estimatePls(withCopy(0), {
      ...spec,
      constructs: [factor('visual', ['x1', 'x1b', 'x2']), spec.constructs[1]],
    });
    expect(Number.isFinite(exact.pathCoef[0][1])).toBe(true);
    const vif = (name: string) =>
      exact.vifOuter[exact.indicators.findIndex((x) => x.name === name)];
    expect(vif('x1')).toBe(Infinity);
    expect(vif('x1b')).toBe(Infinity);
    // R: 1 / (1 - summary(lm(x2 ~ x1 + x1b))$r.squared), x1b aliased
    expect(vif('x2')).toBeCloseTo(1.0969896281327, 10);
  });

  it('well-conditioned Mode B blocks raise nothing', () => {
    const r = estimatePls(hs, {
      constructs: [formative('visual', ['x1', 'x2', 'x3']), factor('textual', ['x4', 'x5', 'x6'])],
      paths: [{ from: 'visual', to: 'textual' }],
    });
    expect(r.warnings).toBeUndefined();
  });
});

describe('very small samples', () => {
  const spec: ModelSpec = {
    constructs: [
      factor('visual', ['x1', 'x2', 'x3']),
      factor('textual', ['x4', 'x5', 'x6']),
      factor('speed', ['x7', 'x8', 'x9']),
    ],
    paths: [
      { from: 'visual', to: 'textual' },
      { from: 'visual', to: 'speed' },
      { from: 'textual', to: 'speed' },
    ],
  };
  const first = (n: number): Dataset => ({
    names: hs.names,
    cols: hs.cols.map((c) => c.slice(0, n)),
  });

  it('no more cases than indicators: a warning', () => {
    for (const n of [4, 9])
      expect(estimatePls(first(n), spec).warnings).toContain(
        `Only ${n} cases for 9 indicators: the indicator correlation matrix is singular, ` +
          'so the estimates, R² and fit measures are not interpretable. Collect more data.',
      );
    expect(estimatePls(first(10), spec).warnings).toBeUndefined();
  });

  it('no residual degrees of freedom: adjusted R² undefined (NaN), not a number from a zero divisor', () => {
    // Three predictors of d with four cases: n − k − 1 = 0.
    const wide: ModelSpec = {
      constructs: [
        factor('a', ['x1', 'x2']),
        factor('b', ['x3', 'x4']),
        factor('c', ['x5', 'x6']),
        factor('d', ['x7', 'x8', 'x9']),
      ],
      paths: ['a', 'b', 'c'].map((from) => ({ from, to: 'd' })),
    };
    const r = estimatePls(first(4), wide);
    expect(r.adjRSquared[3]).toBeNaN();
    expect(r.warnings).toContain(
      'd: no residual degrees of freedom (n ≤ predictors + 1), so R² is not informative and adjusted R² is undefined.',
    );
    // (with five cases it is defined again)
    expect(estimatePls(first(5), wide).adjRSquared[3]).not.toBeNaN();
  });
});

describe('convergence', () => {
  const spec: ModelSpec = {
    constructs: [factor('visual', ['x1', 'x2', 'x3']), factor('textual', ['x4', 'x5', 'x6'])],
    paths: [{ from: 'visual', to: 'textual' }],
  };

  it('a run that stops at the iteration limit says so, beside converged = false', () => {
    const r = estimatePls(hs, spec, { maxIter: 1 });
    expect(r.converged).toBe(false);
    expect(r.warnings).toEqual([
      'The PLS algorithm did not converge in 1 iteration (tolerance 1e-7): the weights, and everything ' +
        'computed from them, are not a solution. Raise the iteration limit or check the model.',
    ]);
    expect(estimatePls(hs, spec, { maxIter: 2 }).warnings?.[0]).toMatch(
      /^The PLS algorithm did not converge in 2 iterations \(/,
    );
  });

  it('refuses what PLS cannot estimate: lavaan missing-data options, fewer than three cases, a covariance matrix', () => {
    expect(() => estimatePls(hs, spec, { missing: 'fiml' })).toThrow(
      'FIML, pairwise deletion and the two-stage approach are CB-SEM (lavaan) options; PLS uses mean replacement or casewise deletion.',
    );
    expect(() => estimatePls({ ...hs, cols: hs.cols.map((c) => c.slice(0, 2)) }, spec)).toThrow(
      'Not enough complete observations to estimate the model.',
    );
    const moments = { names: hs.names, cols: [], moments: {} } as unknown as Dataset;
    expect(() => estimatePls(moments, spec)).toThrow(
      'This dataset is a covariance matrix: PLS, bootstrapping and moderation need raw data. Use CB-SEM (ML, MLM, MLMV, GLS or ULS).',
    );
  });

  it('a converged run raises nothing', () => {
    const r = estimatePls(hs, spec);
    expect(r.converged).toBe(true);
    expect(r.warnings).toBeUndefined();
  });
});

describe('HTMT sign checks, as the R bridge makes them', () => {
  const spec: ModelSpec = {
    constructs: [factor('visual', ['x1', 'x2', 'x3']), factor('textual', ['x4', 'x5', 'x6'])],
    paths: [{ from: 'visual', to: 'textual' }],
  };
  const reversed: Dataset = {
    names: hs.names,
    cols: hs.cols.map((c, i) => (hs.names[i] === 'x2' ? c.map((v) => -v) : c)),
  };

  it('a reverse-coded item: no HTMT or HTMT2 for its pairs, and notes that name the construct', () => {
    // cSEM 0.7.1 returns NaN here with an unnamed warning; absolute values gave 0.833 silently.
    const r = estimatePls(reversed, spec);
    expect(r.htmt[1][0]).toBeNull();
    expect(r.htmt2[1][0]).toBeNull();
    const notes = r.notes?.join(' ') ?? '';
    expect(r.notes).toEqual([
      'Some items of visual correlate negatively with the others: is an item reverse-coded? Recode it ' +
        '(Data tab) before interpreting loadings, reliability and HTMT.',
      'The HTMT of visual – textual is not reported: it assumes same-sign item correlations, which a ' +
        'reverse-coded item breaks.',
    ]);
    expect(notes).toMatch(/Some items of visual/);
  });

  it('the same check for CB-SEM results', () => {
    const r = estimateCb(reversed, spec);
    expect(r.htmt[1][0]).toBeNull();
    expect(r.notes?.join(' ')).toMatch(/Some items of visual correlate negatively/);
  });

  it('consistently coded items: HTMT as before and no notes', () => {
    const r = estimatePls(hs, spec);
    expect(r.htmt[1][0]).toBeGreaterThan(0);
    expect(r.notes).toBeUndefined();
  });

  it('mixed cross signs between two clean blocks: HTMT kept (near zero), HTMT2 not defined', () => {
    const m = compileModel({
      constructs: [factor('a', ['a1', 'a2']), factor('b', ['b1', 'b2'])],
      paths: [],
    });
    const R = [
      [1, 0.6, 0.05, -0.04],
      [0.6, 1, -0.03, 0.02],
      [0.05, -0.03, 1, 0.5],
      [-0.04, 0.02, 0.5, 1],
    ];
    const h = htmtChecked(m, R);
    // mean |r| across = 0.035, over sqrt(0.6 · 0.5)
    expect(h.htmt[1][0]).toBeCloseTo(0.035 / Math.sqrt(0.3), 12);
    expect(h.htmt2[1][0]).toBeNull();
    expect(h.notes).toEqual([
      expect.stringMatching(/^The items of a and b correlate with mixed signs/),
    ]);
  });

  it('composite blocks are not checked, as cSEM covers common factors only', () => {
    const m = compileModel({
      constructs: [formative('a', ['a1', 'a2']), factor('b', ['b1', 'b2'])],
      paths: [],
    });
    const R = [
      [1, -0.2, 0.3, 0.3],
      [-0.2, 1, -0.3, 0.2],
      [0.3, -0.3, 1, 0.5],
      [0.3, 0.2, 0.5, 1],
    ];
    expect(htmtChecked(m, R).notes).toEqual([]);
  });
});

describe('definitions where seminr and cSEM differ', () => {
  const mobi = parseCsv(readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8')).dataset;
  const ref = JSON.parse(
    readFileSync(join(__dirname, '__fixtures__', 'csem_plsc_mixed.json'), 'utf8'),
  );
  const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
  const spec: ModelSpec = {
    constructs: [
      factor('Image', items('IMAG', 5)),
      factor('Expectation', items('CUEX', 3)),
      formative('Quality', items('PERQ', 7)),
      factor('Value', items('PERV', 2)),
      factor('Satisfaction', items('CUSA', 3)),
      factor('Loyalty', items('CUSL', 3)),
    ],
    paths: [
      ['Image', 'Expectation'],
      ['Expectation', 'Quality'],
      ['Expectation', 'Value'],
      ['Quality', 'Value'],
      ['Image', 'Satisfaction'],
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
      ['Value', 'Satisfaction'],
      ['Image', 'Loyalty'],
      ['Satisfaction', 'Loyalty'],
    ].map(([from, to]) => ({ from, to })),
  };

  it('d_G with the natural log: (ln 10)² times cSEM’s log10 value, and labelled so', () => {
    const r = estimatePls(mobi, spec, { consistent: true, tolerance: 1e-12, maxIter: 1000 });
    expect(r.definitions).toEqual({ dG: 'ln', fSquare: 'reestimate' });
    expect(r.fit.estimated.dG).toBeCloseTo(ref.fit.dG_log10 * Math.LN10 ** 2, 6);
    expect(r.fit.saturated.dG).toBeCloseTo(ref.fit.dG_log10_sat * Math.LN10 ** 2, 6);
    expect(PLS_DEFINITION_NOTES.dG[r.definitions!.dG]).toMatch(/ADANCO and cSEM use log10/);
    expect(PLS_DEFINITION_NOTES.fSquare[r.definitions!.fSquare]).toMatch(/seminr/);
  });
});

// Cases the core mutation hand-check (scripts/mutation/staticMutants.mjs) showed no test would notice.
describe('the PLS core: what the mutation hand-check showed untested', () => {
  const two: ModelSpec = {
    constructs: [factor('visual', ['x1', 'x2', 'x3']), factor('textual', ['x4', 'x5', 'x6'])],
    paths: [{ from: 'visual', to: 'textual' }],
  };
  // (x1 reverse-coded)
  const reversed: Dataset = {
    names: [...hs.names, 'x1r'],
    cols: [...hs.cols, Float64Array.from(col('x1'), (v) => -v)],
  };
  const core = (data: Dataset, spec: ModelSpec, options = {}) => {
    const m = compileModel(spec);
    const X = standardizeColumns(
      m.indicatorNames.map((name) => data.cols[data.names.indexOf(name)]),
      m.indicatorNames,
    );
    return { m, X, core: plsCore(X, m, { ...DEFAULT_OPTIONS, ...options }) };
  };

  it('a path to an unknown construct is refused; a repeated path counts once', () => {
    expect(() =>
      compileModel({ ...two, paths: [...two.paths, { from: 'visual', to: 'Q' }] }),
    ).toThrow('Path visual → Q references an unknown construct.');
    const m = compileModel({ ...two, paths: [...two.paths, ...two.paths] });
    expect(m.preds).toEqual([[], [0]]);
    expect(m.succs).toEqual([[1], []]);
  });

  it('Mode B refusals and warnings say why, in full', () => {
    const rnd = mulberry32(5);
    const copy = (noise: number): Dataset => ({
      names: [...hs.names, 'x1b'],
      cols: [...hs.cols, Float64Array.from(col('x1'), (v) => v + noise * (rnd() - 0.5))],
    });
    const spec: ModelSpec = {
      constructs: [formative('visual', ['x1', 'x1b', 'x2']), two.constructs[1]],
      paths: two.paths,
    };
    expect(() => estimatePls(copy(1e-9), spec)).toThrow(
      /^Mode B weights of visual cannot be estimated: its indicators x1, x1b are \(nearly\) linearly dependent \(smallest eigenvalue of their correlation matrix -?\d\.\de[-+]\d+\), for instance duplicated items or a sum score next to its own items\. Remove one of them, or use Mode A\.$/,
    );
    expect(estimatePls(copy(0.02), spec).warnings).toContainEqual(
      expect.stringMatching(
        /^The Mode B weights of visual are unstable: x1, x1b are nearly collinear \(smallest eigenvalue of their correlation matrix \d\.\de-\d+\)\. Check the outer VIFs\.$/,
      ),
    );
  });

  it('a composite of an item and its reverse has no variance', () => {
    const spec: ModelSpec = {
      constructs: [factor('visual', ['x1', 'x1r']), two.constructs[1]],
      paths: two.paths,
    };
    expect(() => core(reversed, spec)).toThrow('Construct "visual" has zero variance.');
  });

  it('runs up to the iteration limit, that one included', () => {
    expect(core(hs, two, { maxIter: 1 }).core.iterations).toBe(1);
    expect(core(hs, two, { maxIter: 3 }).core.iterations).toBe(3);
  });

  it('the dominant indicator fixes the sign, the model’s first indicator too', () => {
    // (x2 reverse-coded and first: without a dominant indicator its weight is negative)
    const data: Dataset = {
      names: [...hs.names, 'x2r'],
      cols: [...hs.cols, Float64Array.from(col('x2'), (v) => -v)],
    };
    const items = factor('visual', ['x2r', 'x1', 'x3']);
    const spec: ModelSpec = {
      constructs: [{ ...items, dominant: 'x2r' }, two.constructs[1]],
      paths: two.paths,
    };
    expect(core(data, { ...spec, constructs: [items, two.constructs[1]] }).core.w[0]).toBeLessThan(
      0,
    );
    const { m, X, core: c } = core(data, spec);
    expect(m.dominant[0]).toBe(0);
    expect(c.w[0]).toBeGreaterThan(0);
    // (the scores follow the weights)
    const y = new Float64Array(X[0].length);
    m.blocks[0].forEach((k) => X[k].forEach((v, r) => (y[r] += c.w[k] * v)));
    c.scores[0].forEach((v, r) => expect(v).toBeCloseTo(y[r], 10));
  });

  it('PLSc admissibility: a singular but PSD construct correlation matrix, ρA of exactly 0, composites', () => {
    const m = compileModel(two);
    const I = [
      [1, 0.5],
      [0.5, 1],
    ];
    expect(
      plscProblems(m, {
        rhoA: [0.8, 0.8],
        C: [
          [1, 1],
          [1, 1],
        ],
      }).problems,
    ).toEqual([]);
    expect(plscProblems(m, { rhoA: [0, 0.8], C: I }).problems).toEqual([
      'ρA of visual is 0.000, not positive: its items do not measure one common factor (check for reverse-coded items).',
    ]);
    const composite = compileModel({
      ...two,
      constructs: [{ ...two.constructs[0], type: 'composite' as const }, two.constructs[1]],
    });
    expect(plscProblems(composite, { rhoA: [-1, 0.8], C: I }).problems).toEqual([]);
  });

  it('PLSc: a single-item factor (loading 1 up to rounding) is admissible, in the estimate and every bootstrap draw', () => {
    const spec = { ...two, constructs: [factor('visual', ['x1']), two.constructs[1]] };
    expect(estimatePls(hs, spec, { consistent: true }).warnings ?? []).toEqual([]);
    const b = bootstrapPls(
      hs,
      spec,
      { consistent: true },
      { samples: 20, seed: 3, confidence: 0.95 },
    );
    // (the three failed draws fail for other reasons; x1's own loading of 1 + 2⁻⁵² used to fail about half of the draws)
    expect([b.samples, b.failed]).toEqual([17, 3]);
  });

  it('PLSc admissibility: a loading beyond ±1 by rounding only is not flagged', () => {
    const m = compileModel(two);
    const st = (l: number) => ({
      rhoA: [0.8, 0.8],
      C: [
        [1, 0.5],
        [0.5, 1],
      ],
      loadings: [l, 0.7, 0.7, 0.7, 0.7, 0.7],
    });
    expect(plscProblems(m, st(1 + 2 ** -52)).problems).toEqual([]);
    expect(plscProblems(m, st(-1 - 1e-13)).problems).toEqual([]);
    expect(plscProblems(m, st(1 + 1e-9)).problems).toEqual([
      'The loading of x1 on visual is 1.000, beyond ±1.',
    ]);
  });
});

describe('notes and warnings in full: what the mutation hand-check showed untested', () => {
  const block = (name: string, items: string[]) => factor(name, items);
  const m3 = compileModel({
    constructs: [block('a', ['a1', 'a2']), block('b', ['b1', 'b2']), block('c', ['c1', 'c2'])],
    paths: [],
  });
  const cor = (within: [number, number, number], cross: (i: number, j: number) => number) =>
    Array.from({ length: 6 }, (_, i) =>
      Array.from({ length: 6 }, (__, j) => {
        if (i === j) return 1;
        const [bi, bj] = [Math.floor(i / 2), Math.floor(j / 2)];
        return bi === bj ? within[bi] : cross(Math.min(i, j), Math.max(i, j));
      }),
    );

  it('HTMT notes list every pair', () => {
    // a reverse-coded item in a: no HTMT for a's two pairs
    const rev = htmtChecked(
      m3,
      cor([-0.6, 0.5, 0.4], (i) => (i === 1 ? -0.3 : 0.3)),
    );
    expect(rev.notes[1]).toBe(
      'The HTMT of a – b; a – c is not reported: it assumes same-sign item correlations, which a ' +
        'reverse-coded item breaks.',
    );
    // clean blocks, every pair with mixed cross signs
    const mixed = htmtChecked(
      m3,
      cor([0.6, 0.5, 0.4], (i, j) => ((i + j) % 2 ? 0.05 : -0.04)),
    );
    expect(mixed.notes).toEqual([
      'The items of a and b; of a and c; of b and c correlate with mixed signs: these constructs are nearly ' +
        'uncorrelated, so their HTMT is close to zero and their HTMT2, a geometric mean, is not defined ' +
        '(Roemer, Schuberth & Henseler, 2021).',
    ]);
  });

  const first = (n: number): Dataset => ({
    names: hs.names,
    cols: hs.cols.map((c) => c.slice(0, n)),
  });

  it('three cases are enough to estimate; an exogenous construct has no adjusted R²', () => {
    const spec: ModelSpec = {
      constructs: [factor('a', ['x1', 'x2']), factor('b', ['x4', 'x5'])],
      paths: [{ from: 'a', to: 'b' }],
    };
    expect(() => estimatePls(first(3), spec)).not.toThrow('Not enough complete observations');
    expect(() => estimatePls(first(2), spec)).toThrow(
      'Not enough complete observations to estimate the model.',
    );
    const r = estimatePls(hs, spec);
    expect(r.adjRSquared[0]).toBeNull();
    expect(r.adjRSquared[1]).toBeCloseTo(
      1 - ((1 - r.rSquared[1]!) * (hs.cols[0].length - 1)) / (hs.cols[0].length - 2),
      12,
    );
  });

  it('every construct without residual degrees of freedom is named', () => {
    const wide: ModelSpec = {
      constructs: [
        factor('a', ['x1']),
        factor('b', ['x2']),
        factor('c', ['x3']),
        factor('d', ['x4']),
        factor('e', ['x5']),
      ],
      paths: [
        ...['a', 'b', 'c'].map((from) => ({ from, to: 'd' })),
        ...['a', 'b', 'c'].map((from) => ({ from, to: 'e' })),
      ],
    };
    expect(estimatePls(first(4), wide).warnings).toContain(
      'd, e: no residual degrees of freedom (n ≤ predictors + 1), so R² is not informative and adjusted R² is undefined.',
    );
  });
});
