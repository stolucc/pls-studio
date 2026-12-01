// The validity cards (common method bias, common method variance, content validity index): options survive a project file, bad values are
// replaced, each card says what it still needs, the inputs a run reads, and the views. (Their results against native R
// and the published table: src/examples/cards/validity.webr.test.ts.)

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PlsResult } from '../engine/types';
import { DEFAULT_SETTINGS } from '../model/project';
import type { ModelState } from '../model/project';
import type { CmbResult, CviResult, MethodVarianceResult } from '../rengine/validity';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';
import {
  cmbAnalysis,
  cmbData,
  cviAnalysis,
  kappaBand,
  KOCK_VIF,
  methodVarianceAnalysis as mv,
  mvInput,
} from './validity';

const cols = ['a1', 'a2', 'a3', 'b1', 'b2', 'e1', 'e2', 'e3', 'item'];
const data = {
  names: cols,
  cols: cols.map((_, k) => new Float64Array([1, 2, 3, 4].map((v) => ((v * (k + 1)) % 4) + 1))),
};
const model = {
  constructs: [
    {
      id: 'A',
      name: 'A',
      type: 'composite',
      mode: 'A',
      indicators: ['a1', 'a2', 'a3'],
      x: 0,
      y: 0,
      side: 'left',
    },
    {
      id: 'B',
      name: 'B',
      type: 'composite',
      mode: 'A',
      indicators: ['b1', 'b2'],
      x: 0,
      y: 0,
      side: 'left',
    },
  ],
  paths: [{ from: 'A', to: 'B' }],
  moderations: [],
} as unknown as ModelState;
const pls = {
  constructs: ['A', 'B'],
  scores: [new Float64Array([1, 2, 3, 4]), new Float64Array([2, 1, 4, 3])],
} as unknown as PlsResult;
const bare = {
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
} as unknown as AnalysisCtx;
const withModel: AnalysisCtx = { ...bare, model };
const withPls: AnalysisCtx = { ...withModel, pls };
const ENGINE = { package: 'stats', version: '4.6.2' };

describe('validity cards', () => {
  it('are in the Add menu under Measurement', () => {
    for (const id of ['cmb', 'cvi'])
      expect(ANALYSIS_TYPES.find((t) => t.id === id)?.group, id).toBe('Measurement');
    expect(cmbAnalysis.entries!.map((e) => e.options(cmbAnalysis.defaults(bare)).type)).toEqual([
      'harman',
      'vif',
    ]);
  });
  it('parse their options from a file, replacing invalid values', () => {
    expect(
      cmbAnalysis.parseOptions({
        type: 'marker',
        source: 'scores',
        vars: ['a1', 7, 'a1'],
        extraction: 'pca',
      }),
    ).toEqual({ type: 'harman', source: 'model', vars: ['a1'], extraction: 'pca' });
    expect(
      cmbAnalysis.parseOptions({ type: 'vif', source: 'columns', vars: [], extraction: 'ml' }),
    ).toEqual({ type: 'vif', source: 'columns', vars: [], extraction: 'pca' });
    expect(cviAnalysis.parseOptions({ raters: ['e1', 'e2'], item: 3, threshold: 'high' })).toEqual({
      raters: ['e1', 'e2'],
      item: '',
      threshold: 3,
    });
    for (const a of [cmbAnalysis, cviAnalysis]) {
      expect(a.parseOptions(null), a.id).toBeNull();
      expect(a.parseOptions(a.defaults(withModel)), a.id).toEqual(a.defaults(withModel));
    }
    // (a diagram on the canvas: the model is the default source; none: data columns)
    expect(cmbAnalysis.defaults(withModel).source).toBe('model');
    expect(cmbAnalysis.defaults(bare).source).toBe('columns');
  });
  it('say what they still need, and run when complete', () => {
    const o = cmbAnalysis.defaults(bare);
    expect(cmbAnalysis.blocked({ ...o, source: 'columns', vars: ['a1', 'a2'] }, bare)).toMatch(
      /at least 3/,
    );
    expect(
      cmbAnalysis.blocked({ ...o, type: 'vif', source: 'columns', vars: ['a1', 'a2'] }, bare),
    ).toBeNull();
    expect(
      cmbAnalysis.blocked({ ...o, source: 'columns', vars: ['a1', 'a2', 'gone'] }, bare),
    ).toMatch(/gone/);
    expect(cmbAnalysis.blocked({ ...o, source: 'model' }, bare)).toMatch(/Draw a model/);
    expect(cmbAnalysis.blocked({ ...o, source: 'model' }, withModel)).toBeNull();
    expect(cmbAnalysis.blocked({ ...o, type: 'vif', source: 'model' }, withModel)).toMatch(
      /Calculate the PLS-SEM model/,
    );
    expect(cmbAnalysis.blocked({ ...o, type: 'vif', source: 'model' }, withPls)).toBeNull();
    expect(
      cmbAnalysis.blocked(
        { ...o, type: 'harman', source: 'model' },
        { ...bare, data: null, model },
      ),
    ).toMatch(/raw data/);
    const v = cviAnalysis.defaults(bare);
    expect(cviAnalysis.blocked(v, bare)).toMatch(/two experts/);
    expect(cviAnalysis.blocked({ ...v, raters: ['e1', 'e2'], item: 'e1' }, bare)).toMatch(
      /cannot be an expert/,
    );
    expect(
      cviAnalysis.blocked({ ...v, raters: ['e1', 'e2', 'e3'], item: 'item' }, bare),
    ).toBeNull();
    expect(cviAnalysis.blocked({ ...v, raters: ['e1', 'gone'] }, bare)).toMatch(/gone/);
  });
  it('read the model’s indicators for Harman’s test and the construct scores for the VIFs', () => {
    const o = cmbAnalysis.defaults(withPls);
    expect(cmbData({ ...o, type: 'harman' }, withPls)).toMatchObject({
      vars: ['a1', 'a2', 'a3', 'b1', 'b2'],
    });
    expect(cmbData({ ...o, type: 'harman' }, withPls).data).toBe(data);
    const scores = cmbData({ ...o, type: 'vif' }, withPls);
    expect(scores.vars).toEqual(['A', 'B']);
    expect(scores.data?.names).toEqual(['A', 'B']);
    expect(cmbData({ ...o, source: 'columns', vars: ['b2', 'a1'] }, withPls)).toMatchObject({
      vars: ['b2', 'a1'],
    });
  });
  it('change their fingerprint with the inputs that change the result', () => {
    const o = { ...cmbAnalysis.defaults(withPls), type: 'harman' as const };
    const f = cmbAnalysis.fingerprint(o, withPls)!;
    expect(f).toBeTruthy();
    expect(cmbAnalysis.fingerprint({ ...o, extraction: 'fa' }, withPls)).not.toBe(f);
    expect(cmbAnalysis.fingerprint({ ...o, type: 'vif' }, withPls)).not.toBe(f);
    expect(cmbAnalysis.fingerprint({ ...o, type: 'vif' }, withModel)).toBeNull();
    const other = { ...pls, scores: [new Float64Array([1, 2, 3, 5]), pls.scores[1]] } as PlsResult;
    expect(cmbAnalysis.fingerprint({ ...o, type: 'vif' }, { ...withPls, pls: other })).not.toBe(
      cmbAnalysis.fingerprint({ ...o, type: 'vif' }, withPls),
    );
    const v = { raters: ['e1', 'e2'], item: '', threshold: 3 };
    expect(cviAnalysis.fingerprint(v, bare)).not.toBe(
      cviAnalysis.fingerprint({ ...v, threshold: 4 }, bare),
    );
    expect(cviAnalysis.fingerprint(v, bare)).not.toBe(
      cviAnalysis.fingerprint({ ...v, raters: ['e1', 'e3'] }, bare),
    );
  });
  it('band the modified kappa as Polit, Beck & Owen (2007) do', () => {
    expect([1, 0.75, 0.74, 0.6, 0.59, 0.4, 0.39].map(kappaBand)).toEqual([
      'excellent',
      'excellent',
      'good',
      'good',
      'fair',
      'fair',
      'poor',
    ]);
    expect(KOCK_VIF).toBe(3.3);
  });
  it('show the share of variance, the VIFs against 3.3, and the CVI tables', () => {
    const harman: CmbResult = {
      type: 'harman',
      vars: ['a1', 'a2', 'a3'],
      n: 100,
      extraction: 'pca',
      share: 0.62,
      ssLoadings: 1.86,
      eigenvalues: [1.86, 0.8, 0.34],
      proportions: [0.62, 0.2667, 0.1133],
      kaiser: 1,
      loadings: [
        { variable: 'a1', loading: 0.8 },
        { variable: 'a2', loading: 0.7 },
        { variable: 'a3', loading: 0.9 },
      ],
      warnings: [],
      engine: { package: 'psych', version: '2.6.9' },
    };
    const h = renderToStaticMarkup(
      <cmbAnalysis.View
        result={harman}
        options={{ type: 'harman', source: 'columns', vars: [], extraction: 'pca' }}
        current
      />,
    );
    expect(h).toContain('62.0');
    expect(h).toContain('more than half of the variance');
    expect(h).toContain('Podsakoff');
    const vif: CmbResult = {
      type: 'vif',
      vars: ['A', 'B', 'C'],
      n: 344,
      rows: [
        { variable: 'A', vif: 4.3, r2: 0.767 },
        { variable: 'B', vif: 2.1, r2: 0.52 },
        { variable: 'C', vif: 3.1, r2: 0.677 },
      ],
      maxVif: 4.3,
      warnings: [],
      engine: ENGINE,
    };
    const v = renderToStaticMarkup(
      <cmbAnalysis.View
        result={vif}
        options={{ type: 'vif', source: 'model', vars: [], extraction: 'pca' }}
        current
      />,
    );
    expect(v).toContain('construct scores');
    expect(v).toContain('A exceeds 3.3');
    expect(v).toContain('class="num bad"');
    expect(v).toContain('class="num warn"');
    const cvi: CviResult = {
      experts: ['e1', 'e2', 'e3'],
      threshold: 3,
      nItems: 2,
      items: [
        { item: 'Item 1', n: 3, agree: 3, icvi: 1, pc: 0.125, kappa: 1 },
        { item: 'Item 2', n: 3, agree: 2, icvi: 0.6667, pc: 0.375, kappa: 0.4667 },
      ],
      scviAve: 0.8333,
      scviUA: 0.5,
      expertProportions: [
        { expert: 'e1', proportion: 1, rated: 2 },
        { expert: 'e2', proportion: 1, rated: 2 },
        { expert: 'e3', proportion: 0.5, rated: 2 },
      ],
      warnings: [],
      engine: ENGINE,
    };
    const c = renderToStaticMarkup(
      <cviAnalysis.View
        result={cvi}
        options={{ raters: ['e1', 'e2', 'e3'], item: '', threshold: 3 }}
        current
      />,
    );
    expect(c).toContain('S-CVI/Ave');
    expect(c).toContain('excellent');
    expect(c).toContain('fair');
    expect(c).toContain('amber: Item 2');
    expect(
      cmbAnalysis.summary({ type: 'vif', source: 'model', vars: [], extraction: 'pca' }),
    ).toContain('construct scores');
    expect(cviAnalysis.summary({ raters: ['e1', 'e2'], item: '', threshold: 3 })).toBe(
      '2 experts: e1, e2 · relevant from 3',
    );
  });
});

describe('common method variance card', () => {
  const factor = (name: string, indicators: string[]) => ({
    id: name,
    name,
    type: 'factor',
    mode: 'A',
    indicators,
    x: 0,
    y: 0,
    side: 'left',
  });
  const three = {
    constructs: [
      factor('A', ['a1', 'a2', 'a3']),
      factor('B', ['b1', 'b2']),
      factor('E', ['e1', 'e2', 'e3']),
    ],
    paths: [],
    moderations: [],
  } as unknown as ModelState;
  const ctx: AnalysisCtx = { ...bare, model: three };
  const o = mv.defaults(ctx);

  it('is in the Add menu under Measurement with one entry per technique, and parses its options', () => {
    expect(ANALYSIS_TYPES.find((t) => t.id === 'methodvariance')?.group).toBe('Measurement');
    expect(mv.entries!.map((e) => e.options(o).technique)).toEqual([
      'marker',
      'cfamarker',
      'measured',
      'ulmc',
    ]);
    expect(mv.parseOptions(null)).toBeNull();
    expect(mv.parseOptions(o)).toEqual(o);
    expect(
      mv.parseOptions({
        technique: 'harman',
        constructs: ['A', 3],
        marker: 7,
        methodLoadings: 'some',
        methods: ['M', 4],
      }),
    ).toEqual({
      technique: 'cfamarker',
      constructs: ['A'],
      marker: '',
      methodLoadings: 'free',
      methods: ['M'],
    });
  });
  it('measured method factors: the substantive factors, then the method constructs, and the paths among the substantive ones', () => {
    const withPaths = {
      ...three,
      paths: [
        { id: 'p1', from: 'A', to: 'B' },
        { id: 'p2', from: 'E', to: 'B' },
      ],
    } as unknown as ModelState;
    const cp: AnalysisCtx = { ...bare, model: withPaths };
    const m = { ...o, technique: 'measured' as const, methods: ['E'] };
    const i = mvInput(m, cp);
    expect(i.constructs.map((k) => k.name)).toEqual(['A', 'B', 'E']);
    expect(i.methods).toEqual(['E']);
    expect(i.marker).toBe('');
    // a path from or to a method construct is not part of the substantive model
    expect(i.paths).toEqual([{ from: 'A', to: 'B' }]);
    // only the paths among the chosen substantive factors
    expect(mvInput({ ...m, constructs: ['A'] }, cp).paths).toEqual([]);
    expect(mv.blocked(m, cp)).toBeNull();
    expect(mv.blocked({ ...m, methods: [] }, cp)).toMatch(/method constructs/);
    expect(mv.blocked({ ...m, methods: ['E', 'Z'] }, cp)).toMatch(/Not a factor.*Z/);
    expect(mv.blocked({ ...m, constructs: ['A'] }, cp)).toMatch(/two substantive/);
    expect(mv.summary(m)).toContain('measured method factors · E');
  });
  it('says what it still needs: a model, a marker, two substantive constructs', () => {
    expect(mv.blocked(o, bare)).toMatch(/Draw a measurement model/);
    expect(mv.blocked(o, ctx)).toMatch(/marker construct/);
    expect(mv.blocked({ ...o, marker: 'Z' }, ctx)).toMatch(/Not a factor.*Z/);
    expect(mv.blocked({ ...o, marker: 'E' }, ctx)).toBeNull();
    // two constructs of which one is the marker leave one substantive construct
    expect(mv.blocked({ ...o, marker: 'E', constructs: ['A'] }, ctx)).toMatch(/two substantive/);
    // the ULMC needs no marker, but two constructs
    expect(mv.blocked({ ...o, technique: 'ulmc' }, ctx)).toBeNull();
    expect(mv.blocked({ ...o, technique: 'ulmc', constructs: ['A'] }, ctx)).toMatch(
      /two substantive/,
    );
    expect(mv.blocked(o, { ...bare, data: null, model: three })).toMatch(/raw data/);
  });
  it('sends the chosen factors with the marker, and no marker for the ULMC', () => {
    const marker = mvInput({ ...o, marker: 'E', constructs: ['A', 'B'] }, ctx);
    expect(marker.constructs.map((k) => k.name)).toEqual(['A', 'B', 'E']);
    expect(marker.constructs[2].indicators).toEqual(['e1', 'e2', 'e3']);
    expect(marker.marker).toBe('E');
    const ulmc = mvInput({ ...o, technique: 'ulmc', marker: 'E', methodLoadings: 'equal' }, ctx);
    expect(ulmc.marker).toBe('');
    expect(ulmc.constructs.map((k) => k.name)).toEqual(['A', 'B', 'E']);
    expect(ulmc.methodLoadings).toBe('equal');
  });
  it('changes its fingerprint with the technique, the marker, the loadings and the data', () => {
    const p = { ...o, marker: 'E' };
    const f = mv.fingerprint(p, ctx)!;
    expect(f).toBeTruthy();
    expect(mv.fingerprint({ ...p, technique: 'marker' }, ctx)).not.toBe(f);
    expect(mv.fingerprint({ ...p, marker: 'B' }, ctx)).not.toBe(f);
    const u = { ...p, technique: 'ulmc' as const };
    expect(mv.fingerprint({ ...u, methodLoadings: 'equal' }, ctx)).not.toBe(mv.fingerprint(u, ctx));
    const changed = { ...data, cols: [new Float64Array([4, 3, 2, 1]), ...data.cols.slice(1)] };
    expect(mv.fingerprint(p, { ...ctx, data: changed })).not.toBe(f);
  });
  it('shows the corrected correlations, the model tests and an unidentified ULMC', () => {
    const base = { n: 300, warnings: [], engine: { package: 'lavaan', version: '0.7.3' } };
    const marker: MethodVarianceResult = {
      ...base,
      technique: 'marker',
      marker: 'E',
      rS: 0.19,
      markerCorrelations: [
        { construct: 'A', r: 0.19 },
        { construct: 'B', r: 0.25 },
      ],
      pairs: [
        {
          a: 'A',
          b: 'B',
          r: 0.49,
          p: 1e-19,
          corrected: 0.37,
          t: 6.86,
          pCorrected: 4e-11,
          disattenuated: 0.456,
        },
      ],
      reliability: [
        { construct: 'A', alpha: 0.83 },
        { construct: 'B', alpha: 0.82 },
        { construct: 'E', alpha: 0.84 },
      ],
      rSConstruct: 'A',
      rSDisattenuated: 0.096,
      sensitivity: [
        { level: 0.25, z: 1.15, rS: 0.2, corrected: [0.36], p: [1e-10] },
        { level: 0.01, z: 2.58, rS: 0.6, corrected: [-0.02], p: [0.7] },
      ],
    };
    const m = renderToStaticMarkup(<mv.View result={marker} options={o} current />);
    expect(m).toContain('Correlational marker: E');
    expect(m).toContain('0.370');
    expect(m).toContain('Lindell &amp; Whitney');
    expect(m).toContain('0.456');
    expect(m).toContain('Sensitivity: rS at upper points');
    expect(m).toContain('<th>A–B</th>');
    expect(m).toContain('marker’s and A’s (r̂S = 0.096)');
    const cfa: MethodVarianceResult = {
      ...base,
      technique: 'cfamarker',
      marker: 'E',
      unequal: false,
      fits: ['CFA', 'Baseline', 'Method-C', 'Method-U', 'Method-R'].map((model) => ({
        model,
        chisq: 100,
        df: 98,
        p: 0.4,
        cfi: 1,
        rmsea: 0,
        converged: true,
      })),
      tests: [
        { test: 'cmv', chisq: 27.2, df: 1, p: 1.8e-7 },
        { test: 'unequal', chisq: 6.5, df: 11, p: 0.84 },
        { test: 'bias', chisq: 1.06, df: 3, p: 0.79 },
      ],
      pairs: [{ a: 'A', b: 'B', uncorrected: 0.52, corrected: 0.49 }],
      methodLoadings: [{ item: 'a1', loading: 0.3 }],
      cfaReliability: [
        { construct: 'A', total: 0.957, substantive: 0.84, method: 0.119, percent: 12.43 },
        { construct: 'E', total: 0.874 },
      ],
      methodS: [
        {
          level: 0.05,
          z: 1.96,
          fit: {
            model: 'Method-S(.05)',
            chisq: 14.6,
            df: 232,
            p: 1,
            cfi: 1,
            rmsea: 0,
            converged: true,
          },
          corrected: [0.649],
          p: [0.001],
        },
        {
          level: 0.01,
          z: 2.576,
          fit: {
            model: 'Method-S(.01)',
            converged: false,
            chisq: null,
            df: null,
            p: null,
            cfi: null,
            rmsea: null,
          },
          corrected: [null],
          p: [null],
        },
      ],
    };
    const c = renderToStaticMarkup(<mv.View result={cfa} options={o} current />);
    expect(c).toContain('Baseline − Method-C');
    expect(c).toContain('Method-R − Method-C');
    expect(c).toContain('corrected correlations come from Method-C');
    expect(c).toContain('0.090'); // the method share .3²
    // Phase II: the decomposition, % to one decimal, the marker total only; Phase III: the Method-S rows
    expect(c).toContain('Reliability decomposition (Phase II)');
    expect(c).toContain('0.840');
    expect(c).toContain('12.4');
    expect(c).toContain('in Method-C (Equations 2 and 3)');
    expect(c).toContain('Sensitivity: Method-S models (Phase III)');
    expect(c).toContain('Method-S(.05)');
    expect(c).toContain('0.649');
    expect(c).toContain('Method-S(.01)');
    const ulmc: MethodVarianceResult = {
      ...base,
      technique: 'ulmc',
      equal: false,
      identified: false,
      unique: true,
      improper: true,
      fits: [],
      tests: [
        { test: 'cmv', chisq: null, df: null, p: null },
        { test: 'bias', chisq: null, df: null, p: null },
      ],
      pairs: [{ a: 'A', b: 'B', uncorrected: 0.52, corrected: null }],
      methodLoadings: [{ item: 'a1', loading: null }],
    };
    const u = renderToStaticMarkup(<mv.View result={ulmc} options={o} current />);
    expect(u).toContain('improper');
    expect(u).toContain('Trait only − Trait/method');
    expect(u).not.toContain('Method loadings');
    const flat = renderToStaticMarkup(
      <mv.View result={{ ...ulmc, unique: false, improper: false }} options={o} current />,
    );
    expect(flat).toContain('no unique solution');
  });
  it('measured method factors: each step against the model it starts from, the loadings kept, a method column', () => {
    const fit = (model: string, chisq: number, df: number) => ({
      model,
      chisq,
      df,
      p: 0.01,
      cfi: 0.99,
      rmsea: 0.03,
      converged: true,
    });
    const r: MethodVarianceResult = {
      n: 232,
      warnings: [],
      engine: { package: 'lavaan', version: '0.7.3' },
      technique: 'measured',
      fits: [fit('No method effects', 157.1, 97), fit('Method effects free', 96.4, 73)],
      tests: [
        { test: 'cmv', chisq: 60.7, df: 24, p: 0.0001 },
        { test: 'within', chisq: 7.1, df: 8, p: 0.53, method: 'POS' },
        { test: 'within', chisq: 21.1, df: 8, p: 0.007, method: 'NEG' },
        { test: 'across', chisq: 0.66, df: 3, p: 0.88, method: 'POS' },
        { test: 'bias', chisq: 1.73, df: 8, p: 0.99 },
        { test: 'relations', chisq: 126.6, df: 6, p: 0 },
      ],
      methods: ['POS', 'NEG'],
      accepted: [
        { method: 'POS', loadings: 'across' },
        { method: 'NEG', loadings: 'free' },
      ],
      improper: false,
      pairs: [{ a: 'A', b: 'B', uncorrected: 0.52, corrected: 0.48 }],
      methodLoadings: [{ method: 'NEG', item: 'a1', loading: -0.2 }],
    };
    const html = renderToStaticMarkup(<mv.View result={r} options={o} current />);
    expect(html).toContain('Measured method factors: models, n = 232');
    expect(html).toContain('Equal within constructs: POS');
    expect(html).toContain('POS equal within constructs − Method effects free');
    // NEG's step starts from the accepted POS step; it is rejected, so the across step starts there too
    expect(html).toContain('NEG equal within constructs − POS equal within constructs');
    expect(html).toContain('POS equal across constructs − POS equal within constructs');
    expect(html).toContain('Restricted − POS equal across constructs');
    expect(html).toContain('Relative null, method effects − POS equal across constructs');
    expect(html).toContain('POS equal across the constructs; NEG one per item');
    expect(html).toContain('Method construct');
    expect(html).toContain('With the method factors');
    expect(html).not.toContain('improper');
    expect(
      renderToStaticMarkup(<mv.View result={{ ...r, improper: true }} options={o} current />),
    ).toContain('improper');
  });
});
