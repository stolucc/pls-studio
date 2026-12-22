import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './dataset';
import { compileModel, estimatePls, plsCore, standardizeColumns } from './pls';
import { DEFAULT_OPTIONS, type ModelSpec, type PlsResult } from './types';

const fx = (f: string) => join(__dirname, '__fixtures__', f);
const data = parseCsv(readFileSync(fx('mobi.csv'), 'utf8')).dataset;
const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);

function mobiModel(qualityMode: 'A' | 'B'): ModelSpec {
  return {
    constructs: [
      { name: 'Image', mode: 'A', indicators: items('IMAG', 5) },
      { name: 'Expectation', mode: 'A', indicators: items('CUEX', 3) },
      { name: 'Quality', mode: qualityMode, indicators: items('PERQ', 7) },
      { name: 'Value', mode: 'A', indicators: items('PERV', 2) },
      { name: 'Satisfaction', mode: 'A', indicators: items('CUSA', 3) },
      { name: 'Complaints', mode: 'A', indicators: ['CUSCO'] },
      { name: 'Loyalty', mode: 'A', indicators: items('CUSL', 3) },
    ],
    paths: [
      ['Image', 'Expectation'],
      ['Image', 'Satisfaction'],
      ['Image', 'Loyalty'],
      ['Expectation', 'Quality'],
      ['Expectation', 'Value'],
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Value'],
      ['Quality', 'Satisfaction'],
      ['Value', 'Satisfaction'],
      ['Satisfaction', 'Complaints'],
      ['Satisfaction', 'Loyalty'],
      ['Complaints', 'Loyalty'],
    ].map(([from, to]) => ({ from, to })),
  };
}

type Ref = Record<string, Record<string, number | string | null>>;
const TOL = 5;

function compare(res: PlsResult, ref: Record<string, Ref | number>) {
  const C = res.constructs;
  const ci = (n: string) => C.indexOf(n);
  const pc = ref.pathCoef as Ref;
  for (const f of C)
    for (const t of C) expect(res.pathCoef[ci(f)][ci(t)]).toBeCloseTo(pc[f][t] as number, TOL);

  res.indicators.forEach((ind, k) => {
    const c = C[ind.construct];
    expect(res.loadings[k], `loading ${ind.name}`).toBeCloseTo(
      (ref.loadings as Ref)[ind.name][c] as number,
      TOL,
    );
    expect(res.weights[k], `weight ${ind.name}`).toBeCloseTo(
      (ref.weights as Ref)[ind.name][c] as number,
      TOL,
    );
    expect(res.vifOuter[k], `vif ${ind.name}`).toBeCloseTo(
      (ref.vifItems as Ref)[c][ind.name] as number,
      TOL,
    );
  });

  const r2 = ref.rSquared as Ref;
  for (const [c, v] of Object.entries(r2.Rsq))
    expect(res.rSquared[ci(c)]).toBeCloseTo(v as number, TOL);
  for (const [c, v] of Object.entries(r2.AdjRsq))
    expect(res.adjRSquared[ci(c)]).toBeCloseTo(v as number, TOL);

  const rel = ref.reliability as Ref;
  C.forEach((c, j) => {
    const q = res.quality[j];
    expect(q.alpha, `alpha ${c}`).toBeCloseTo(rel[c].alpha as number, TOL);
    expect(q.rhoC, `rhoC ${c}`).toBeCloseTo(rel[c].rhoC as number, TOL);
    expect(q.ave, `AVE ${c}`).toBeCloseTo(rel[c].AVE as number, TOL);
    expect(q.rhoA, `rhoA ${c}`).toBeCloseTo(rel[c].rhoA as number, TOL);
  });

  // seminr stores HTMT in the upper triangle (row = earlier construct).
  const htmt = ref.htmt as Ref;
  for (let i = 0; i < C.length; i++)
    for (let j = 0; j < i; j++) {
      const v = htmt[C[i]][C[j]] !== 'NA' ? htmt[C[i]][C[j]] : htmt[C[j]][C[i]];
      expect(res.htmt[i][j], `htmt ${C[i]}-${C[j]}`).toBeCloseTo(v as number, TOL);
    }

  const fsq = ref.fSquare as Ref;
  const te = ref.totalEffects as Ref;
  const vifA = ref.vifAntecedents as Ref;
  for (const f of C)
    for (const t of C) {
      expect(res.totalEffects[ci(f)][ci(t)], `total ${f}->${t}`).toBeCloseTo(
        te[f][t] as number,
        TOL,
      );
      if (res.hasPath[ci(f)][ci(t)]) {
        expect(res.fSquare[ci(f)][ci(t)], `f2 ${f}->${t}`).toBeCloseTo(fsq[f][t] as number, TOL);
        const v = vifA[t]?.[f];
        expect(res.vifInner[ci(f)][ci(t)], `vif ${f}->${t}`).toBeCloseTo(
          typeof v === 'number' ? v : 1,
          TOL,
        );
      } else {
        expect(res.fSquare[ci(f)][ci(t)]).toBeNull();
      }
    }
}

describe('estimatePls vs seminr 2.6.0 (mobi data)', () => {
  it('matches all Mode A results', () => {
    const ref = JSON.parse(readFileSync(fx('mobi_modeA.json'), 'utf8'));
    const res = estimatePls(data, mobiModel('A'));
    expect(res.converged).toBe(true);
    expect(res.n).toBe(250);
    compare(res, ref);
  });

  // seminr's reference specifies the constructs with composite() in Mode A and reports ρA for
  // them: drawn as Mode A composites, the built-in engine reports the same ρA (not 1).
  it('matches all Mode A results with the constructs drawn as Mode A composites, ρA too', () => {
    const ref = JSON.parse(readFileSync(fx('mobi_modeA.json'), 'utf8'));
    const spec = mobiModel('A');
    const composites: ModelSpec = {
      ...spec,
      constructs: spec.constructs.map((k) => ({ ...k, type: 'composite' as const })),
    };
    const res = estimatePls(data, composites);
    compare(res, ref);
    const image = res.quality[res.constructs.indexOf('Image')];
    expect(image.rhoA).toBeLessThan(1);
  });

  it('matches results with a Mode B (formative) construct', () => {
    const ref = JSON.parse(readFileSync(fx('mobi_modeB.json'), 'utf8'));
    compare(estimatePls(data, mobiModel('B')), ref);
  });

  it('is invariant to construct order', () => {
    const spec = mobiModel('A');
    const a = estimatePls(data, spec);
    const b = estimatePls(data, { ...spec, constructs: [...spec.constructs].reverse() });
    const ia = a.constructs.indexOf('Quality'),
      ja = a.constructs.indexOf('Satisfaction');
    const ib = b.constructs.indexOf('Quality'),
      jb = b.constructs.indexOf('Satisfaction');
    expect(b.pathCoef[ib][jb]).toBeCloseTo(a.pathCoef[ia][ja], 8);
  });

  it('indirect effects equal total minus direct', () => {
    const r = estimatePls(data, mobiModel('A'));
    const i = r.constructs.indexOf('Image'),
      j = r.constructs.indexOf('Loyalty');
    expect(r.indirectEffects[i][j]).toBeCloseTo(r.totalEffects[i][j] - r.pathCoef[i][j], 12);
    expect(r.indirectEffects[i][j]).toBeGreaterThan(0);
  });
});

describe('sum scores per construct (unit weights) vs cSEM', () => {
  const ref = JSON.parse(readFileSync(fx('mobi_unit.json'), 'utf8')) as {
    weights: Record<string, number>;
    pathCoef: Record<string, Record<string, number>>;
    r2: Record<string, number>;
    plsc: { pathCoef: Record<string, Record<string, number>>; reliability: Record<string, number> };
  };
  const spec = mobiModel('A');
  spec.constructs = spec.constructs.map((k) =>
    k.name === 'Quality' || k.name === 'Loyalty' ? { ...k, mode: 'unit' as const } : k,
  );
  const res = estimatePls(data, spec, { ...DEFAULT_OPTIONS, tolerance: 1e-10 });
  it('gives sum-score constructs equal weights and matches cSEM’s weights, paths and R²', () => {
    res.indicators.forEach((ind, k) =>
      expect(res.weights[k], ind.name).toBeCloseTo(ref.weights[ind.name], 5),
    );
    const q = res.indicators.flatMap((ind, k) =>
      res.constructs[ind.construct] === 'Quality' ? [res.weights[k]] : [],
    );
    expect(new Set(q.map((w) => w.toFixed(12))).size).toBe(1);
    for (const [to, row] of Object.entries(ref.pathCoef))
      for (const [from, b] of Object.entries(row))
        expect(
          res.pathCoef[res.constructs.indexOf(from)][res.constructs.indexOf(to)],
          `${from} → ${to}`,
        ).toBeCloseTo(b, 5);
    for (const [k, r2] of Object.entries(ref.r2))
      expect(res.rSquared[res.constructs.indexOf(k)], k).toBeCloseTo(r2, 5);
  });
  it('PLSc corrects the Mode A common factors and leaves sum scores as they are, as cSEM', () => {
    const plsc = estimatePls(data, spec, {
      ...DEFAULT_OPTIONS,
      consistent: true,
      tolerance: 1e-10,
    });
    for (const [to, row] of Object.entries(ref.plsc.pathCoef))
      for (const [from, b] of Object.entries(row))
        expect(
          plsc.pathCoef[plsc.constructs.indexOf(from)][plsc.constructs.indexOf(to)],
          `${from} → ${to}`,
        ).toBeCloseTo(b, 4);
    expect(ref.plsc.reliability.Quality).toBe(1);
    expect(ref.plsc.reliability.Image).toBeLessThan(1);
  });
});

describe('dominant indicators (sign of a construct) vs cSEM', () => {
  const ref = JSON.parse(readFileSync(fx('dominant.json'), 'utf8')) as Record<
    'plain' | 'dominant',
    { weights: Record<string, number>; expToQual: number; qualToSat: number }
  >;
  // mobi with PERQ1 reversed: Quality (Mode B) then comes out with PERQ1 negative unless PERQ1 is dominant.
  const k = data.names.indexOf('PERQ1');
  const rev = {
    ...data,
    cols: data.cols.map((c, i) => (i === k ? Float64Array.from(c, (v) => 11 - v) : c)),
  };
  const spec = (dominant?: string) => {
    const s = mobiModel('B');
    s.constructs = s.constructs.map((c) =>
      c.name === 'Quality'
        ? { ...c, type: 'composite' as const, ...(dominant ? { dominant } : {}) }
        : c,
    );
    return s;
  };
  const check = (r: PlsResult, want: (typeof ref)['plain']) => {
    r.indicators.forEach((ind, j) => {
      if (ind.name.startsWith('PERQ'))
        expect(r.weights[j], ind.name).toBeCloseTo(want.weights[ind.name], 5);
    });
    const at = (n: string) => r.constructs.indexOf(n);
    expect(r.pathCoef[at('Expectation')][at('Quality')]).toBeCloseTo(want.expToQual, 5);
    expect(r.pathCoef[at('Quality')][at('Satisfaction')]).toBeCloseTo(want.qualToSat, 5);
  };
  it('without one the sign is as estimated; with PERQ1 dominant the block flips so PERQ1 loads positively', () => {
    check(estimatePls(rev, spec(), { ...DEFAULT_OPTIONS, tolerance: 1e-10 }), ref.plain);
    const r = estimatePls(rev, spec('PERQ1'), { ...DEFAULT_OPTIONS, tolerance: 1e-10 });
    check(r, ref.dominant);
    expect(r.loadings[r.indicators.findIndex((x) => x.name === 'PERQ1')]).toBeGreaterThan(0);
  });
});

describe('estimatePls edge cases', () => {
  it('reports a missing indicator by name', () => {
    const spec = mobiModel('A');
    spec.constructs[0].indicators.push('NOPE');
    expect(() => estimatePls(data, spec)).toThrow(/NOPE/);
  });

  it('reports a zero-variance indicator', () => {
    const d = {
      names: [...data.names, 'CONST'],
      cols: [...data.cols, new Float64Array(250).fill(3)],
    };
    const spec = mobiModel('A');
    spec.constructs[0].indicators.push('CONST');
    expect(() => estimatePls(d, spec)).toThrow(/CONST.*zero variance/);
  });

  it('mean replacement and casewise deletion handle NaN', () => {
    const cols = data.cols.map((c) => c.slice());
    cols[data.names.indexOf('IMAG1')][0] = NaN;
    cols[data.names.indexOf('CUSL2')][5] = NaN;
    const d = { names: data.names, cols };
    const mean = estimatePls(d, mobiModel('A'), { missing: 'mean' });
    expect(mean.n).toBe(250);
    const cw = estimatePls(d, mobiModel('A'), { missing: 'casewise' });
    expect(cw.n).toBe(248);
    expect(cw.droppedRows).toBe(2);
    expect(Number.isFinite(cw.pathCoef[0][1])).toBe(true);
  });

  it('factor and centroid schemes give close but valid results', () => {
    const p = estimatePls(data, mobiModel('A'), { scheme: 'path' });
    for (const scheme of ['factor', 'centroid'] as const) {
      const r = estimatePls(data, mobiModel('A'), { scheme });
      expect(r.converged).toBe(true);
      expect(Math.abs(r.pathCoef[0][1] - p.pathCoef[0][1])).toBeLessThan(0.05);
    }
  });
});

describe('a model without paths', () => {
  it('weights every construct by its correlations with the others (factorial), as one path between two would', async () => {
    const { buildPopulation, generateData } = await import('./population');
    const block = (name: string, p: string) => ({
      name,
      type: 'factor' as const,
      indicators: [1, 2, 3].map((i) => `${p}${i}`),
      loadings: [0.8, 0.7, 0.6],
    });
    const pop = buildPopulation({
      constructs: [block('A', 'a'), block('B', 'b')],
      paths: [],
      exoCor: [{ a: 'A', b: 'B', value: 0.5 }],
    });
    const data = generateData(pop, 300, 11);
    const constructs = [
      { name: 'A', indicators: ['a1', 'a2', 'a3'], mode: 'A' as const },
      { name: 'B', indicators: ['b1', 'b2', 'b3'], mode: 'A' as const },
    ];
    const free = estimatePls(data, { constructs, paths: [] }, DEFAULT_OPTIONS);
    const onePath = estimatePls(
      data,
      { constructs, paths: [{ from: 'A', to: 'B' }] },
      DEFAULT_OPTIONS,
    );
    for (let k = 0; k < 6; k++) expect(free.weights[k]).toBeCloseTo(onePath.weights[k], 10);
    expect(free.constructCor[0][1]).toBeCloseTo(onePath.constructCor[0][1], 10);
  });
  it('with three constructs, uses the scheme asked for: centroid (signs) or factorial (correlations)', () => {
    const constructs = [
      { name: 'E', indicators: ['CUEX1', 'CUEX2', 'CUEX3'], mode: 'A' as const },
      { name: 'Q', indicators: ['PERQ1', 'PERQ2', 'PERQ3', 'PERQ4'], mode: 'A' as const },
      { name: 'S', indicators: ['CUSA1', 'CUSA2', 'CUSA3'], mode: 'A' as const },
    ];
    // every pair adjacent: the same inner weights as a model without paths
    const triangle = [
      { from: 'E', to: 'Q' },
      { from: 'E', to: 'S' },
      { from: 'Q', to: 'S' },
    ];
    const opts = { ...DEFAULT_OPTIONS, tolerance: 1e-12 };
    const by = (scheme: 'factor' | 'centroid', paths: typeof triangle) =>
      estimatePls(data, { constructs, paths }, { ...opts, scheme }).weights;
    const close = (a: number[], b: number[], digits: number) =>
      a.forEach((v, k) => expect(v).toBeCloseTo(b[k], digits));
    close(by('centroid', []), by('centroid', triangle), 10);
    close(by('factor', []), by('factor', triangle), 10);
    // path weighting needs directions: without paths it is factorial
    close(estimatePls(data, { constructs, paths: [] }, opts).weights, by('factor', []), 10);
    const differ = by('centroid', []).some((v, k) => Math.abs(v - by('factor', [])[k]) > 1e-6);
    expect(differ).toBe(true);
  });
});

describe('plsCore starting weights', () => {
  it('are copied, not overwritten (the bootstrap reuses the original solution for every draw)', () => {
    const spec = mobiModel('A');
    const m = compileModel(spec);
    const X = standardizeColumns(
      m.indicatorNames.map((name) => data.cols[data.names.indexOf(name)]),
      m.indicatorNames,
    );
    const init = new Float64Array(X.length).fill(0.5);
    const core = plsCore(X, m, DEFAULT_OPTIONS, init);
    expect(Array.from(init)).toEqual(new Array(X.length).fill(0.5));
    expect(core.w).not.toBe(init);
  });
});

describe('compiling a model', () => {
  it('reads a Mode A construct without a type as a common factor, a Mode B one as a composite', () => {
    const m = compileModel({
      constructs: [
        { name: 'A', mode: 'A', indicators: ['CUEX1', 'CUEX2'] },
        { name: 'B', mode: 'B', indicators: ['PERQ1', 'PERQ2'] },
        { name: 'C', mode: 'A', type: 'composite', indicators: ['CUSA1', 'CUSA2'] },
      ],
      paths: [],
    });
    expect(m.types).toEqual(['factor', 'composite', 'composite']);
  });
  it('ignores a dominant indicator that is not in the block', () => {
    const spec = mobiModel('A');
    const named = {
      ...spec,
      constructs: spec.constructs.map((c, i) => (i === 0 ? { ...c, dominant: 'NOPE' } : c)),
    };
    expect(compileModel(named).dominant[0]).toBe(-1);
    expect(estimatePls(data, named).weights).toEqual(estimatePls(data, spec).weights);
  });
});

describe('constructs the built-in PLS engine leaves to others', () => {
  it('refuses a higher-order construct', () => {
    const spec = mobiModel('A');
    const hoc = {
      ...spec,
      constructs: [
        ...spec.constructs,
        { name: 'H', mode: 'A' as const, indicators: [], components: [spec.constructs[0].name] },
      ],
    };
    expect(() => estimatePls(data, hoc)).toThrow(
      'Higher-order constructs are supported in CB-SEM only.',
    );
  });
});

describe('f² definitions', () => {
  // R² of y on the given predictors, from the construct correlations: r'R⁻¹r
  function r2On(R: number[][], preds: number[], y: number): number {
    const n = preds.length;
    const A = preds.map((p) => [...preds.map((q) => R[p][q]), R[p][y]]);
    for (let c = 0; c < n; c++) {
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
      }
    }
    const beta = new Array<number>(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = A[r][n];
      for (let k = r + 1; k < n; k++) s -= A[r][k] * beta[k];
      beta[r] = s / A[r][r];
    }
    return preds.reduce((s, p, i) => s + beta[i] * R[p][y], 0);
  }

  it('by regression: (R² − R² without the path) / (1 − R²) on the full model’s scores (cSEM, ADANCO)', () => {
    const res = estimatePls(data, mobiModel('A'), { ...DEFAULT_OPTIONS, fSquare: 'regression' });
    expect(res.definitions?.fSquare).toBe('regression');
    const C = res.constructs;
    const y = C.indexOf('Satisfaction');
    const preds = ['Image', 'Expectation', 'Quality', 'Value'].map((n) => C.indexOf(n));
    const r2 = res.rSquared[y]!;
    for (const p of preds) {
      const without = r2On(
        res.constructCor,
        preds.filter((q) => q !== p),
        y,
      );
      expect(res.fSquare[p][y], C[p]).toBeCloseTo((r2 - without) / (1 - r2), 10);
    }
  });

  it('by default re-estimates the model without the path, which gives other values (seminr, Hair et al.)', () => {
    const reg = estimatePls(data, mobiModel('A'), { ...DEFAULT_OPTIONS, fSquare: 'regression' });
    const own = estimatePls(data, mobiModel('A'), DEFAULT_OPTIONS);
    expect(own.definitions?.fSquare).toBe('reestimate');
    const C = own.constructs;
    const y = C.indexOf('Satisfaction');
    const gaps = ['Image', 'Expectation', 'Quality', 'Value'].map((n) =>
      Math.abs(own.fSquare[C.indexOf(n)][y]! - reg.fSquare[C.indexOf(n)][y]!),
    );
    expect(Math.max(...gaps)).toBeGreaterThan(1e-6);
    // everything else is the same estimate
    expect(own.pathCoef).toEqual(reg.pathCoef);
  });
});
