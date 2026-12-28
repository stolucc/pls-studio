import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import {
  bollenStineAnalysis as bs,
  cbFingerprint,
  cbModelBlocked,
  compareParamsAnalysis as cmp,
  compositesAnalysis as comp,
  ivAnalysis as iv,
  samAnalysis as sam,
  scoreWeightsAnalysis as sw,
} from './cbModel';
import { quantileOf } from '../engine/stats';
import type { AnalysisCtx, OptionsProps } from './types';
import type { CompositesResult } from '../rengine/cbExtras';

// (the R calls of the cards: stand-ins that echo what they were given)
const extras = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('../rengine/cbExtras', () => {
  const echo =
    (fn: string) =>
    async (...args: unknown[]) => {
      extras.calls.push([fn, ...args]);
      return fn;
    };
  return {
    compositesR: echo('compositesR'),
    compositesScriptR: echo('compositesScriptR'),
    ivR: echo('ivR'),
    ivScriptR: echo('ivScriptR'),
    samR: echo('samR'),
    samScriptR: echo('samScriptR'),
  };
});

/** The tables of rendered markup: header cells, body rows' cells and the note, as text. */
const tablesOf = (html: string) =>
  [
    ...html.matchAll(
      /<table[^>]*>([\s\S]*?)<\/table>(?:<div class="table-note">([\s\S]*?)<\/div>)?/g,
    ),
  ].map(([, body, note]) => {
    const cells = (row: string, tag: string) =>
      [...row.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(([, t]) =>
        t
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .trim(),
      );
    const rows = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, r]) => r);
    return {
      head: cells(rows[0], 'th'),
      rows: rows.slice(1).map((r) => cells(r, 'td')),
      note: (note ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'),
    };
  });

const col = (...v: number[]) => Float64Array.from(v);
const K = (id: string, inds: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [K('A', ['a1', 'a2', 'a3']), K('B', ['b1', 'b2', 'b3'])],
  paths: [{ id: 'p', from: 'A', to: 'B' }],
  moderations: [],
};
const data = {
  names: ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'other'],
  cols: Array.from({ length: 7 }, (_, i) => col(i, i + 1, i + 3, i + 2)),
};
const settings = { ...DEFAULT_SETTINGS, method: 'cbsem' as const, engine: 'r' as const };
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings,
  pls: null,
  projectName: 'p',
  model,
  ...over,
});

const IVO = { divisor: 'ml' as const, sarganAdjust: 'none' as const };

describe('CB-SEM model cards', () => {
  it('need a valid CB-SEM model; Bollen–Stine needs raw data, the others not', () => {
    expect(cbModelBlocked(ctx(), 'X')).toBeNull();
    expect(cbModelBlocked(ctx({ settings: { ...settings, method: 'pls' } }), 'X')).toContain(
      'switch the model to CB-SEM',
    );
    expect(cbModelBlocked(ctx({ settings: { ...settings, engine: 'builtin' } }), 'X')).toContain(
      'R engine',
    );
    const matrix = { names: ['a1'], cols: [], moments: { S: [[1]], n: 10 } };
    expect(bs.blocked({}, ctx({ data: matrix }))).toContain('raw data');
    expect(cmp.blocked({ kinds: ['paths'] }, ctx({ data: matrix }))).not.toContain('raw data');
    expect(cmp.blocked({ kinds: [] }, ctx())).toBe('Choose which parameters to compare.');
    expect(
      sw.blocked(
        { method: 'regression' },
        ctx({
          model: { ...model, multigroup: { column: 'other', invariance: 'configural', free: [] } },
        }),
      ),
    ).toContain('one group');
  });

  it('are stale when the model, the estimator or its columns change; Bollen–Stine also with the bootstrap settings', () => {
    const f = cbFingerprint(ctx());
    expect(f).toBeTruthy();
    expect(
      cbFingerprint(ctx({ data: { ...data, cols: [...data.cols.slice(0, 6), col(9, 9, 9, 9)] } })),
    ).toBe(f);
    expect(cbFingerprint(ctx({ settings: { ...settings, estimator: 'MLR' } }))).not.toBe(f);
    expect(cbFingerprint(ctx({ model: { ...model, paths: [] } }))).not.toBe(f);
    expect(bs.fingerprint({}, ctx({ settings: { ...settings, seed: 99 } }))).not.toBe(
      bs.fingerprint({}, ctx()),
    );
    expect(
      cmp.fingerprint({ kinds: ['paths'] }, ctx({ settings: { ...settings, seed: 99 } })),
    ).toBe(cmp.fingerprint({ kinds: ['paths'] }, ctx()));
  });

  it('parameter comparisons say when there are too few structural paths, instead of failing in R', () => {
    // The test model has one path.
    expect(cmp.blocked({ kinds: ['paths'] }, ctx())).toMatch(
      /one free structural path: a comparison needs at least two/,
    );
    expect(cmp.blocked({ kinds: ['paths'] }, ctx({ model: { ...model, paths: [] } }))).toMatch(
      /no free structural paths/,
    );
    expect(cmp.blocked({ kinds: ['paths', 'loadings'] }, ctx())).toBeNull();
    const two = {
      ...model,
      constructs: [...model.constructs, K('C', ['a1', 'b1', 'other'])],
      paths: [...model.paths, { id: 'q', from: 'C', to: 'B' }],
    };
    expect(cmp.blocked({ kinds: ['paths'] }, ctx({ model: two }))).toBeNull();
    // Held equal by one label, or one fixed: one free parameter.
    expect(
      cmp.blocked(
        { kinds: ['paths'] },
        ctx({ model: { ...two, paths: two.paths.map((p) => ({ ...p, label: 'b' })) } }),
      ),
    ).toMatch(/one free/);
    expect(
      cmp.blocked(
        { kinds: ['paths'] },
        ctx({ model: { ...two, paths: [two.paths[0], { ...two.paths[1], fixed: 0.5 }] } }),
      ),
    ).toMatch(/one free/);
  });

  it('structural after measurement: a path between two factors, one group and level, raw data; the six methods in one table', () => {
    expect(sam.blocked({}, ctx())).toBeNull();
    expect(sam.blocked({}, ctx({ model: { ...model, paths: [] } }))).toMatch(
      /path between two factors/,
    );
    expect(
      sam.blocked(
        {},
        ctx({
          model: { ...model, multigroup: { column: 'other', invariance: 'configural', free: [] } },
        }),
      ),
    ).toMatch(/without groups/);
    expect(
      sam.blocked(
        {},
        ctx({ model: { ...model, multilevel: { column: 'other', between: 'same' } } }),
      ),
    ).toMatch(/two-level/);
    expect(sam.blocked({}, ctx({ settings: { ...settings, missing: 'mi' } }))).toMatch(
      /multiple imputation|Fix the model first/,
    );
    const r = {
      n: 75,
      paths: [
        {
          from: 'A',
          to: 'B',
          sem: { est: 0.5, se: 0.1 },
          local: { est: 0.49, se: 0.11 },
          global: { est: 0.51, se: 0.1 },
          regression: { est: 0.45, se: 0.05 },
          bartlett: { est: 0.4, se: 0.06 },
          skrondalLaake: { est: 0.5, se: null },
          cfsr: { est: 0.48, se: 0.12 },
        },
      ],
      warnings: [],
      engine: null as never,
    };
    const text = renderToStaticMarkup(<sam.View result={r} options={{}} current />).replace(
      /<[^>]+>/g,
      ' ',
    );
    for (const h of [
      'Full SEM',
      'SAM, local',
      'SAM, global',
      'FSR, regression scores',
      'FSR, Bartlett scores',
      'FSR, Skrondal–Laake',
      'Consistent FSR',
    ])
      expect(text).toContain(h);
    expect(text).toContain('A → B');
    expect(text).toContain('0.490 (0.110)');
    expect(text).toContain('0.480 (0.120)');
    expect(text).toContain('Bogaert, Loh &amp; Rosseel 2026');
    // (no standard error: the estimate alone)
    expect(text).toMatch(/0\.500 (?!\()/);
    const [t] = tablesOf(renderToStaticMarkup(<sam.View result={r} options={{}} current />));
    expect(t.head).toEqual([
      'Path',
      'Full SEM',
      'SAM, local',
      'SAM, global',
      'FSR, regression scores',
      'FSR, Bartlett scores',
      'FSR, Skrondal–Laake',
      'Consistent FSR',
    ]);
    expect(t.rows).toEqual([
      [
        'A → B',
        '0.500 (0.100)',
        '0.490 (0.110)',
        '0.510 (0.100)',
        '0.450 (0.050)',
        '0.400 (0.060)',
        '0.500',
        '0.480 (0.120)',
      ],
    ]);
  });

  it('structural after measurement with a latent interaction: not blocked; local SAM, LMS and QML side by side', () => {
    const moderated: ModelState = {
      ...model,
      constructs: [...model.constructs, K('C', ['c1', 'c2', 'c3'])],
      paths: [...model.paths, { id: 'q', from: 'C', to: 'B' }],
      moderations: [{ id: 'm', moderator: 'C', path: 'p' }],
    };
    const cols = {
      names: [...data.names, 'c1', 'c2', 'c3'],
      cols: [...data.cols, ...data.cols.slice(0, 3)],
    };
    expect(sam.blocked({}, ctx({ model: moderated, data: cols as never }))).toBeNull();
    const r = {
      n: 2000,
      interaction: true,
      paths: [
        {
          from: 'X × Z',
          to: 'Y',
          local: { est: 0.715, se: 0.029 },
          lms: { est: 0.718, se: 0.028 },
          qml: { est: 0.719, se: 0.028 },
        },
      ],
      warnings: [],
      engine: null as never,
    };
    const text = renderToStaticMarkup(
      <sam.View result={r as never} options={{}} current />,
    ).replace(/<[^>]+>/g, ' ');
    for (const h of ['SAM, local', 'LMS (modsem)', 'QML (modsem)']) expect(text).toContain(h);
    expect(text).not.toContain('Full SEM');
    expect(text).toContain('X × Z → Y');
    expect(text).toContain('0.715 (0.029)');
    expect(text).toContain('0.719 (0.028)');
    expect(text).toContain('Rosseel, Burghgraeve, Loh &amp; Schermelleh-Engel 2025');
  });

  it('equation-by-equation estimators: one group and level; ML, 2SLS, LIML, Fuller, JS and JSA, the equations’ instruments and Sargan tests', () => {
    expect(iv.blocked(IVO, ctx())).toBeNull();
    expect(
      iv.blocked(
        IVO,
        ctx({
          model: { ...model, multigroup: { column: 'other', invariance: 'configural', free: [] } },
        }),
      ),
    ).toMatch(/without groups/);
    expect(iv.blocked(IVO, ctx({ settings: { ...settings, missing: 'mi' } }))).toMatch(
      /multiple imputation|Fix the model first/,
    );
    // (what ps_cb_iv refuses: ordinal indicators, composites)
    expect(
      iv.blocked(
        IVO,
        ctx({
          model: { ...model, ordered: ['a1'] },
          settings: { ...settings, estimator: 'WLSMV', missing: 'casewise' },
        }),
      ),
    ).toMatch(/shown for continuous indicators/);
    expect(
      iv.blocked(
        IVO,
        ctx({
          model: {
            ...model,
            constructs: [
              { ...model.constructs[0], type: 'composite', mode: 'B' },
              model.constructs[1],
            ],
          },
        }),
      ),
    ).toMatch(/common-factor models/);
    const e = (est: number, se: number) => ({ est, se });
    const r = {
      n: 75,
      parameters: [
        {
          lhs: 'B',
          op: '~' as const,
          rhs: 'A',
          ml: e(0.837, 0.098),
          tsls: e(0.724, 0.104),
          liml: e(0.727, 0.104),
          fuller: e(0.724, 0.103),
          js: e(0.81, 0.11),
          jsa: e(0.79, 0.1),
        },
        {
          lhs: 'A',
          op: '=~' as const,
          rhs: 'a2',
          ml: e(2.18, 0.14),
          tsls: e(2.2, 0.15),
          liml: e(2.21, 0.15),
          fuller: e(2.2, 0.15),
          js: e(2.3, 0.2),
          jsa: e(2.25, 0.19),
        },
      ],
      divisor: 'ml' as const,
      sarganAdjust: 'none' as const,
      equations: [
        {
          lhs: 'a2',
          rhs: ['A'],
          dv: 'a2',
          regressors: ['a1'],
          instruments: ['a3', 'b1'],
          sargan: 8.08,
          sarganDf: 1,
          sarganP: 0.0045,
          sarganPAdj: null,
        },
        {
          lhs: 'B',
          rhs: ['A'],
          dv: 'b1',
          regressors: ['a1'],
          instruments: ['a2'],
          sargan: null,
          sarganDf: null,
          sarganP: null,
          sarganPAdj: null,
        },
      ],
      tests: {
        tsls: { chisq: 35.46, df: 35, p: 0.446 },
        liml: { chisq: 35.53, df: 35, p: 0.443 },
        fuller: { chisq: 35.54, df: 35, p: 0.443 },
        js: { chisq: 36.1, df: 35, p: 0.42 },
        jsa: { chisq: 36.2, df: 35, p: 0.41 },
      },
      warnings: [],
      engine: null as never,
    };
    const text = renderToStaticMarkup(<iv.View result={r} options={IVO} current />).replace(
      /<[^>]+>/g,
      ' ',
    );
    for (const h of [
      'ML',
      '2SLS',
      'LIML',
      'Fuller',
      'JS',
      'JSA',
      'Sargan χ²',
      'Browne’s residual-based test',
    ])
      expect(text).toContain(h);
    expect(text).toContain('A → B');
    expect(text).toContain('A → a2');
    expect(text).toContain('0.727 (0.104)');
    expect(text).toContain('B ← A');
    expect(text).toContain('b1 ← a1');
    expect(text).toContain('a3, b1');
    expect(text).toContain('Bollen 1996');
    expect(text).toContain('N R² of the 2SLS residuals');
    // lavaan's divisors and Holm-adjusted p-values: an extra column and the note says so
    const holm = renderToStaticMarkup(
      <iv.View
        result={{
          ...r,
          divisor: 'unbiased',
          sarganAdjust: 'holm',
          equations: r.equations.map((e) => ({
            ...e,
            sarganPAdj: e.sarganP === null ? null : 0.009,
          })),
        }}
        options={IVO}
        current
      />,
    ).replace(/<[^>]+>/g, ' ');
    expect(holm).toContain('p, Holm');
    expect(holm).toContain('0.009');
    expect(holm).toContain('(N − P) / N');
    // options: defaults, old projects ({}), invalid values
    expect(iv.defaults(ctx())).toEqual(IVO);
    expect(iv.parseOptions({})).toEqual(IVO);
    expect(iv.parseOptions({ divisor: 'unbiased', sarganAdjust: 'holm' })).toEqual({
      divisor: 'unbiased',
      sarganAdjust: 'holm',
    });
    expect(iv.parseOptions({ divisor: 'x', sarganAdjust: 'evil' })).toEqual(IVO);
    expect(iv.summary({ divisor: 'unbiased', sarganAdjust: 'holm' })).toContain('Sargan p Holm');
    expect(text).toContain('0.790 (0.100)');
    expect(text).toContain('Burghgraeve, De Neve &amp; Rosseel 2021');
  });

  it('composite specifications: every construct a composite on a path; the equal- and free-weight tables', () => {
    const C = (id: string, inds: string[]) => ({
      ...K(id, inds),
      type: 'composite' as const,
      mode: 'B' as const,
    });
    const composites: ModelState = {
      constructs: [C('X', ['a1', 'a2']), C('Y', ['a3', 'b1']), C('Z', ['b2', 'b3'])],
      paths: [
        { id: 'p', from: 'X', to: 'Z' },
        { id: 'q', from: 'Y', to: 'Z' },
      ],
      moderations: [],
    };
    const o = comp.defaults(ctx());
    expect(o).toEqual({ standardize: true });
    expect(comp.blocked(o, ctx({ model: composites }))).toBeNull();
    expect(comp.blocked(o, ctx())).toMatch(/every construct to be a composite/);
    expect(
      comp.blocked(o, ctx({ model: { ...composites, paths: composites.paths.slice(0, 1) } })),
    ).toMatch(/must be on a path/);
    expect(comp.blocked(o, ctx({ model: { ...composites, paths: [] } }))).toMatch(
      /at least one path/,
    );
    expect(
      comp.blocked(
        o,
        ctx({
          model: {
            ...composites,
            multigroup: { column: 'other', invariance: 'configural', free: [] },
          },
        }),
      ),
    ).toMatch(/not available in multiple-group/);
    expect(
      comp.blocked(
        o,
        ctx({
          model: {
            ...composites,
            constructs: [...composites.constructs.slice(0, 2), C('Z', ['b2'])],
          },
        }),
      ),
    ).toMatch(/at least two components|Fix the model first/);
    // (anything drawn besides composites and paths would be left out of the specifications: blocked)
    const extra = (over: Partial<ModelState>) =>
      comp.blocked(o, ctx({ model: { ...composites, ...over } }));
    expect(extra({ correlations: [{ id: 'c', kind: 'construct', a: 'X', b: 'Y' }] })).toBeNull();
    for (const [over, what] of [
      [
        { correlations: [{ id: 'c', kind: 'construct', a: 'X', b: 'Y', zero: true }] },
        'covariances',
      ],
      [
        { paths: [{ ...composites.paths[0], label: 'g1' }, composites.paths[1]] },
        'fixed or labelled paths',
      ],
      [
        { paths: [{ ...composites.paths[0], fixed: 0 }, composites.paths[1]] },
        'fixed or labelled paths',
      ],
      [
        {
          paths: [{ ...composites.paths[0], label: 'g1' }, composites.paths[1]],
          inequalities: 'g1 > 0',
        },
        'defined parameters or constraints',
      ],
      [{ cluster: 'other' }, 'sampling weights or clusters'],
      [{ weights: 'other' }, 'sampling weights or clusters'],
    ] as [Partial<ModelState>, string][])
      expect(extra(over), what).toMatch(new RegExp(`remove the .*${what}`));
    expect(extra({ inequalities: '  ' })).toBeNull();
    // (two outcomes: their disturbances' covariance is not in the specifications)
    const twoOut = {
      ...composites,
      paths: [
        { id: 'p', from: 'X', to: 'Y' },
        { id: 'q', from: 'X', to: 'Z' },
      ],
    };
    expect(comp.blocked(o, ctx({ model: twoOut }))).toBeNull();
    expect(
      comp.blocked(
        o,
        ctx({
          model: { ...twoOut, correlations: [{ id: 'c', kind: 'construct', a: 'Y', b: 'Z' }] },
        }),
      ),
    ).toMatch(/remove the covariances/);
    // (the option is part of the fingerprint: changing it makes a result stale)
    expect(comp.fingerprint(o, ctx({ model: composites }))).not.toBe(
      comp.fingerprint({ standardize: false }, ctx({ model: composites })),
    );
    expect(comp.parseOptions({ standardize: false })).toEqual({ standardize: false });
    expect(comp.parseOptions({})).toEqual({ standardize: true });
    expect(comp.parseOptions(3)).toBeNull();

    const spec = (b: number) => ({
      paths: [
        { est: b, se: 0.06 },
        { est: -0.2, se: 0.05 },
      ],
      covariances: [{ est: -0.22, se: 0.04 }],
      fit: { chisq: 0, df: 0, rmsea: 0, srmr: 0, aic: 5367.72, bic: 5493.618 },
      r2: { Z: 0.193 },
    });
    const weights = [
      { composite: 'X', component: 'a1', est: 1.084, se: 0.336 },
      { composite: 'X', component: 'a2', est: 1, se: null },
    ];
    const r = {
      n: 244,
      paths: [
        { from: 'X', to: 'Z' },
        { from: 'Y', to: 'Z' },
      ],
      covariances: [{ a: 'X', b: 'Y' }],
      outcomes: ['Z'],
      standardized: true,
      onestep: null,
      equal: {
        twostep: spec(0.157),
        onestep: { ...spec(0.157), covariances: [{ est: null, se: null }], r2: null },
        pseudo: spec(0.157),
        refined: spec(0.157),
        phantom: spec(0.157),
        blended: spec(0.157),
      },
      free: {
        refined: { ...spec(0.236), weights },
        phantom: { ...spec(0.236), weights },
        blended: { ...spec(0.236), weights },
      },
      warnings: [],
      engine: null as never,
    };
    const text = renderToStaticMarkup(<comp.View result={r} options={o} current />).replace(
      /<[^>]+>/g,
      ' ',
    );
    for (const h of [
      'Equal weights',
      'Free weights',
      'Two-step',
      'Modified one-step',
      'Pseudo-indicator',
      'Refined H–O',
      'Phantom-variable H–O',
      'Blended H–O',
    ])
      expect(text).toContain(h);
    expect(text).toContain('X → Z');
    expect(text).toContain('X ↔ Y');
    expect(text).toContain('0.157 (0.060)');
    expect(text).toContain('w a1 (X)');
    expect(text).toContain('1.084 (0.336)');
    expect(text).toContain('5367.720');
    expect(text).toContain('R² Z');
    expect(text).toContain('N = 244');
    expect(text).toContain('Rose, Wagner, Mayer &amp; Nagengast 2019');
    expect(text).toContain('Grace &amp; Bollen 2008');
    // (a fixed weight: the estimate alone)
    expect(text).toMatch(/1\.000 (?!\()/);
    // (a mediating composite: the one-step approach says why it is missing)
    const mediated = renderToStaticMarkup(
      <comp.View
        result={{
          ...r,
          onestep: 'A composite is both predicted and predicting.',
          equal: { ...r.equal, onestep: undefined },
        }}
        options={o}
        current
      />,
    );
    expect(mediated).toContain('A composite is both predicted and predicting.');
    // (an equivalent specification lavaan did not solve: empty cells, and why)
    const failed = renderToStaticMarkup(
      <comp.View
        result={{
          ...r,
          free: { ...r.free, phantom: { ...r.free.phantom, failed: 'lavaan did not reach it.' } },
        }}
        options={o}
        current
      />,
    );
    expect(failed).toContain('Phantom-variable H–O: lavaan did not reach it.');
    expect(text).not.toContain('did not reach');
  });

  it('validate options from files', () => {
    expect(cmp.parseOptions({ kinds: ['paths', 'nonsense', 'paths', 'loadings'] })).toEqual({
      kinds: ['paths', 'loadings'],
    });
    expect(sw.parseOptions({ method: 'ten Berge' })).toEqual({ method: 'regression' });
  });

  it('quantiles as R’s type 7', () => {
    expect(quantileOf([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantileOf([3, 1, 2], 0.95)).toBeCloseTo(2.9, 12);
  });
});

describe('the CB extras fingerprint', () => {
  it('changes when the sampling-cluster column changes', async () => {
    const { cbFingerprint } = await import('./cbModel');
    const { DEFAULT_SETTINGS } = await import('../model/project');
    const model = {
      constructs: [
        {
          id: 'F',
          name: 'F',
          type: 'factor' as const,
          mode: 'A' as const,
          indicators: ['a1', 'a2', 'a3'],
          x: 0,
          y: 0,
          side: 'left' as const,
        },
      ],
      paths: [],
      moderations: [],
      cluster: 'k',
    };
    const col = (f: (i: number) => number) => Float64Array.from({ length: 30 }, (_, i) => f(i));
    const d1 = {
      names: ['a1', 'a2', 'a3', 'k'],
      cols: [col((i) => i % 5), col((i) => i % 7), col((i) => i % 3), col((i) => i % 3)],
    };
    const d2 = { ...d1, cols: [...d1.cols.slice(0, 3), col((i) => i % 4)] };
    const ctx = (data: typeof d1) => ({
      data,
      info: null,
      settings: { ...DEFAULT_SETTINGS, method: 'cbsem' as const },
      pls: null,
      projectName: 'p',
      model,
    });
    expect(cbFingerprint(ctx(d1))).not.toBe(cbFingerprint(ctx(d2)));
    expect(cbFingerprint(ctx(d1))).toBe(cbFingerprint(ctx({ ...d1 })));
  });
});

describe('the composite specifications, SAM and equation-by-equation cards in detail', () => {
  const C = (id: string, inds: string[]) => ({
    ...K(id, inds),
    type: 'composite' as const,
    mode: 'B' as const,
  });
  const composites: ModelState = {
    constructs: [C('X', ['a1', 'a2']), C('Y', ['a3', 'b1']), C('Z', ['b2', 'b3'])],
    paths: [
      { id: 'p', from: 'X', to: 'Z' },
      { id: 'q', from: 'Y', to: 'Z' },
    ],
    moderations: [],
  };
  const o = { standardize: true };
  const blocked = (over: Partial<ModelState>, s: Partial<AnalysisCtx['settings']> = {}) =>
    comp.blocked(o, ctx({ model: { ...composites, ...over }, settings: { ...settings, ...s } }));
  const remove = (what: string) =>
    `Composite specifications are built from the composites and the paths among them only: remove the ${what} to compare them.`;

  it('composite specifications: what is blocked, named after the card', () => {
    expect(blocked({}, { method: 'pls' })).toBe(
      'Composite specifications is for CB-SEM models: switch the model to CB-SEM (Model tab).',
    );
    // (one covariance left out is enough; the free covariance of two exogenous composites is fine)
    expect(
      blocked({
        correlations: [
          { id: 'c', kind: 'construct', a: 'X', b: 'Y' },
          { id: 'd', kind: 'construct', a: 'X', b: 'Y', zero: true },
        ],
      }),
    ).toBe(remove('covariances'));
    expect(blocked({ means: [{ id: 'm', target: 'a1' }] })).toBe(
      remove('means or other parameters'),
    );
    expect(
      blocked({ parameters: [{ id: 'v', kind: 'variance', target: 'a1', indicator: true }] }),
    ).toBe(remove('means or other parameters'));
    // (a direct effect on a factor's indicator: left out too, before the constructs are checked)
    expect(
      blocked({
        constructs: [C('X', ['a1', 'a2']), C('Z', ['b2', 'b3']), K('W', ['a3', 'b1', 'other'])],
        paths: [
          { id: 'p', from: 'X', to: 'Z' },
          { id: 'w', from: 'W', to: 'Z' },
        ],
        indicatorPaths: [{ id: 'i', from: 'X', to: 'other' }],
      }),
    ).toBe(remove('means or other parameters'));
    // (each thing to remove named, comma-separated)
    expect(
      blocked({
        paths: [{ ...composites.paths[0], label: 'g' }, composites.paths[1]],
        defined: [{ id: 'd', name: 'dd', expr: 'g*2' }],
        cluster: 'other',
      }),
    ).toBe(
      remove(
        'fixed or labelled paths, defined parameters or constraints, sampling weights or clusters',
      ),
    );
    // (a factor among composites)
    expect(
      blocked({ constructs: [K('X', ['a1', 'a2', 'other']), ...composites.constructs.slice(1)] }),
    ).toBe(
      'Composite specifications need every construct to be a composite (an emergent variable) of observed components.',
    );
    expect(blocked({ paths: [] })).toBe('Draw at least one path between composites.');
    expect(blocked({ paths: composites.paths.slice(0, 1) })).toBe(
      'Every composite must be on a path: a composite with free weights cannot be isolated.',
    );
  });

  it('composite specifications: the card, its option, fingerprint, R calls and summary', async () => {
    expect(comp.id).toBe('cbcomposites');
    expect(comp.title).toBe('Composite specifications');
    expect(comp.sub).toContain('Henseler–Ogasawara');
    expect(comp.group).toBe('CB-SEM model');
    expect(comp.fitsModel).toBe(false);
    const c = ctx({ model: composites });
    expect(comp.fingerprint(o, c)).toBe(cbFingerprint(c, [1]));
    expect(comp.fingerprint({ standardize: false }, c)).toBe(cbFingerprint(c, [0]));
    expect(comp.summary(o)).toBe('equal and free weights, standardised components');
    expect(comp.summary({ standardize: false })).toBe('equal and free weights');
    extras.calls = [];
    expect(await comp.run(o, c, () => {})).toBe('compositesR');
    expect(await comp.script!({ standardize: false }, c)).toBe('compositesScriptR');
    expect(extras.calls[0][2]).toBe(true);
    expect(extras.calls[1][2]).toBe(false);
    expect(extras.calls[0][1]).toMatchObject({
      missing: settings.missing,
      estimator: settings.estimator,
    });
    expect(
      (extras.calls[0][1] as { spec: { constructs: { name: string }[] } }).spec.constructs.map(
        (k) => k.name,
      ),
    ).toEqual(['X', 'Y', 'Z']);
    const html = (standardize: boolean) =>
      renderToStaticMarkup(
        <comp.Options options={{ standardize }} set={() => {}} ctx={c} disabled={!standardize} />,
      );
    expect(html(true)).toMatch(/<input type="checkbox" checked=""/);
    expect(html(false)).not.toContain('checked');
    expect(html(false)).toContain('<fieldset class="card-options" disabled=""');
    expect(html(true)).not.toContain('disabled');
    expect(html(true)).toContain('Standardise the components (z-scores) first');
    // (the checkbox sets the option)
    const set = vi.fn();
    const Options = comp.Options as (p: OptionsProps<{ standardize: boolean }>) => ReactElement;
    const fieldset = Options({ options: o, set, ctx: c, disabled: false }) as ReactElement<{
      children: ReactElement<{ children: ReactElement<{ onChange: (e: unknown) => void }>[] }>[];
    }>;
    const input = fieldset.props.children[1].props.children[0];
    input.props.onChange({ target: { checked: false } });
    expect(set).toHaveBeenCalledWith({ standardize: false });
  });

  const fitOf = (k: number) => ({
    paths: [
      { est: k / 10, se: 0.01 },
      { est: null, se: 0.02 },
    ],
    covariances: [{ est: k / 100, se: null }],
    fit: { chisq: k, df: k + 1, rmsea: k + 0.1, srmr: k + 0.2, aic: k + 0.3, bic: k + 0.4 },
    r2: { Z: k / 1000 },
  });
  const result = (over: Partial<CompositesResult> = {}): CompositesResult => ({
    n: 244,
    paths: [
      { from: 'X', to: 'Z' },
      { from: 'Y', to: 'Z' },
    ],
    covariances: [{ a: 'X', b: 'Y' }],
    outcomes: ['Z'],
    standardized: true,
    onestep: null,
    equal: {
      twostep: fitOf(1),
      onestep: { ...fitOf(2), r2: null },
      pseudo: fitOf(3),
      refined: fitOf(4),
      phantom: fitOf(5),
      blended: fitOf(6),
    },
    free: {
      refined: { ...fitOf(7), weights: [{ composite: 'X', component: 'a1', est: 1.5, se: 0.2 }] },
      phantom: { ...fitOf(8), weights: [{ composite: 'X', component: 'a1', est: 1.6, se: null }] },
      blended: { ...fitOf(9), weights: [] },
    },
    warnings: [],
    engine: null as never,
    ...over,
  });
  const view = (r: CompositesResult) =>
    tablesOf(renderToStaticMarkup(<comp.View result={r} options={o} current />));

  it('composite specifications: every specification in its own column, its estimates, fit and R²', () => {
    const [equal, free] = view(result());
    expect(equal.head).toEqual([
      '',
      'Two-step',
      'Modified one-step',
      'Pseudo-indicator',
      'Refined H–O',
      'Phantom-variable H–O',
      'Blended H–O',
    ]);
    expect(equal.rows).toEqual([
      [
        'X → Z',
        '0.100 (0.010)',
        '0.200 (0.010)',
        '0.300 (0.010)',
        '0.400 (0.010)',
        '0.500 (0.010)',
        '0.600 (0.010)',
      ],
      // (no estimate: empty)
      ['Y → Z', '—', '—', '—', '—', '—', '—'],
      ['X ↔ Y', '0.010', '0.020', '0.030', '0.040', '0.050', '0.060'],
      ['χ² (df)', '1.000 (2)', '2.000 (3)', '3.000 (4)', '4.000 (5)', '5.000 (6)', '6.000 (7)'],
      ['RMSEA', '1.100', '2.100', '3.100', '4.100', '5.100', '6.100'],
      ['SRMR', '1.200', '2.200', '3.200', '4.200', '5.200', '6.200'],
      ['AIC', '1.300', '2.300', '3.300', '4.300', '5.300', '6.300'],
      ['BIC', '1.400', '2.400', '3.400', '4.400', '5.400', '6.400'],
      // (the one-step approach has no R²)
      ['R² Z', '0.001', '—', '0.003', '0.004', '0.005', '0.006'],
    ]);
    expect(free.head).toEqual(['', 'Refined H–O', 'Phantom-variable H–O', 'Blended H–O']);
    expect(free.rows).toEqual([
      // (the refined H–O's weights label the rows; a specification without that weight: empty)
      ['w a1 (X)', '1.500 (0.200)', '1.600', '—'],
      ['X → Z', '0.700 (0.010)', '0.800 (0.010)', '0.900 (0.010)'],
      ['Y → Z', '—', '—', '—'],
      ['X ↔ Y', '0.070', '0.080', '0.090'],
      ['χ² (df)', '7.000 (8)', '8.000 (9)', '9.000 (10)'],
      ['RMSEA', '7.100', '8.100', '9.100'],
      ['SRMR', '7.200', '8.200', '9.200'],
      ['AIC', '7.300', '8.300', '9.300'],
      ['BIC', '7.400', '8.400', '9.400'],
      ['R² Z', '0.007', '0.008', '0.009'],
    ]);
    expect(equal.note).toMatch(
      /^Each composite the average of its components \(standardised: z-scores\); /,
    );
    expect(equal.note).toMatch(/N = 244 complete cases/);
    expect(equal.note).toMatch(/and so tests the composite model\.$/);
    // (no failed specification: the note ends with its explanation)
    expect(free.note).toMatch(/So only the ratios within a composite compare across the three\.$/);
  });

  it('composite specifications: no one-step column values when it is missing, and why; unstandardised; failed specifications', () => {
    const [equal] = view(
      result({
        standardized: false,
        onestep: 'A composite is both predicted and predicting.',
        equal: { ...result().equal, onestep: undefined },
        outcomes: [],
      }),
    );
    expect(equal.rows.map((r) => r[2])).toEqual(['—', '—', '—', '—', '—', '—', '—', '—']);
    expect(equal.rows.map((r) => r[0])).toEqual([
      'X → Z',
      'Y → Z',
      'X ↔ Y',
      'χ² (df)',
      'RMSEA',
      'SRMR',
      'AIC',
      'BIC',
    ]);
    expect(equal.note).toMatch(/^Each composite the average of its components; /);
    expect(equal.note).toMatch(
      /and so tests the composite model\. A composite is both predicted and predicting\.$/,
    );
    const failed = result();
    failed.free.phantom.failed = 'Not reached.';
    failed.free.blended.failed = 'Not reached either.';
    const [, free] = view(failed);
    expect(free.note).toMatch(
      /compare across the three\. Phantom-variable H–O: Not reached\. Blended H–O: Not reached either\.$/,
    );
  });

  it('SAM with latent interactions: the columns, a method without an estimate empty', () => {
    const r = {
      n: 2000,
      interaction: true,
      paths: [
        {
          from: 'X',
          to: 'Y',
          local: { est: 0.715, se: 0.029 },
          lms: { est: 0.718, se: null },
          qml: { est: null, se: 0.03 },
        },
        { from: 'X × Z', to: 'Y', local: { est: 0.2, se: 0.01 } },
      ],
      warnings: [],
      engine: null as never,
    };
    const [t] = tablesOf(
      renderToStaticMarkup(<sam.View result={r as never} options={{}} current />),
    );
    expect(t.head).toEqual(['Path', 'SAM, local', 'LMS (modsem)', 'QML (modsem)']);
    expect(t.rows).toEqual([
      ['X → Y', '0.715 (0.029)', '0.718', '—'],
      ['X × Z → Y', '0.200 (0.010)', '—', '—'],
    ]);
    expect(t.note).toMatch(/^Unstandardised estimates \(standard errors\), N = 2000\. /);
  });

  const e = (est: number | null, se: number | null) => ({ est, se });
  const ivResult = {
    n: 75,
    divisor: 'ml' as const,
    sarganAdjust: 'none' as const,
    parameters: [
      {
        lhs: 'B',
        op: '~' as const,
        rhs: 'A',
        ml: e(0.1, 0.01),
        tsls: e(0.2, 0.02),
        liml: e(0.3, null),
        fuller: e(null, 0.03),
        js: e(0.5, 0.05),
        jsa: e(0.6, 0.06),
      },
    ],
    equations: [
      {
        lhs: 'B',
        rhs: ['A', 'C'],
        dv: 'b1',
        regressors: ['a1', 'c1'],
        instruments: ['a2', 'a3'],
        sargan: 8.08,
        sarganDf: 2,
        sarganP: 0.0045,
        sarganPAdj: null,
      },
      {
        lhs: 'a2',
        rhs: ['A'],
        dv: 'a2',
        regressors: ['a1'],
        instruments: ['b1'],
        sargan: null,
        sarganDf: null,
        sarganP: null,
        sarganPAdj: null,
      },
    ],
    tests: {
      tsls: { chisq: 1, df: 11, p: 0.5 },
      liml: { chisq: 2, df: 12, p: 0.04 },
      fuller: { chisq: 3, df: 13, p: 0.3 },
      js: { chisq: 4, df: 14, p: 0.2 },
      jsa: { chisq: 5, df: 15, p: 0.1 },
    },
    warnings: [],
    engine: null as never,
  };

  it('equation-by-equation estimators: the tables cell by cell', () => {
    const [est, eqs, tests] = tablesOf(
      renderToStaticMarkup(<iv.View result={ivResult} options={IVO} current />),
    );
    expect(est.head).toEqual(['Parameter', 'ML', '2SLS', 'LIML', 'Fuller', 'JS', 'JSA']);
    expect(est.rows).toEqual([
      ['A → B', '0.100 (0.010)', '0.200 (0.020)', '0.300', '—', '0.500 (0.050)', '0.600 (0.060)'],
    ]);
    expect(est.note).toMatch(/^Unstandardised estimates \(standard errors\), N = 75\. /);
    expect(eqs.head).toEqual(['Equation', 'Estimated as', 'Instruments', 'Sargan χ²', 'df', 'p']);
    expect(eqs.rows).toEqual([
      ['B ← A + C', 'b1 ← a1 + c1', 'a2, a3', '8.080', '2', '0.004 **'],
      ['a2 ← A', 'a2 ← a1', 'b1', '—', '—', '—'],
    ]);
    expect(tests.head).toEqual(['', '2SLS', 'LIML', 'Fuller', 'JS', 'JSA']);
    expect(tests.rows).toEqual([
      ['χ²', '1.000', '2.000', '3.000', '4.000', '5.000'],
      ['df', '11', '12', '13', '14', '15'],
      ['p', '0.500', '0.040 *', '0.300', '0.200', '0.100'],
    ]);
  });

  it('equation-by-equation estimators: the card, what is blocked, its fingerprint, R calls and summary', async () => {
    expect(iv.id).toBe('cbiv');
    expect(iv.title).toBe('Equation-by-equation estimators');
    expect(iv.sub).toContain('James-Stein');
    expect(iv.group).toBe('CB-SEM model');
    expect(iv.fitsModel).toBe(true);
    expect(iv.defaults(ctx())).toEqual(IVO);
    expect(iv.parseOptions({ x: 1 })).toEqual(IVO);
    expect(iv.parseOptions('x')).toBeNull();
    expect(iv.summary(IVO)).toBe('ML, 2SLS, LIML, Fuller, JS, JSA · divisor N');
    expect(iv.fingerprint(IVO, ctx())).toBe(cbFingerprint(ctx()));
    expect(iv.fingerprint(IVO, ctx())).toBeTruthy();
    const hint = renderToStaticMarkup(
      <iv.Options options={IVO} set={() => {}} ctx={ctx()} disabled={false} />,
    );
    expect(hint).toContain('N (Sargan, MIIVsem)');
    expect(hint).toContain('Holm');
    expect(hint).toContain('The model estimated equation by equation');
    expect(hint).toContain(`estimated with ${settings.estimator} (Model settings).`);
    extras.calls = [];
    const holm = { divisor: 'unbiased' as const, sarganAdjust: 'holm' as const };
    expect(await iv.run(holm, ctx(), () => {})).toBe('ivR');
    expect(await iv.script!(holm, ctx())).toBe('ivScriptR');
    expect(extras.calls.map((c) => c[0])).toEqual(['ivR', 'ivScriptR']);
    expect(extras.calls[0][1]).toMatchObject({ estimator: settings.estimator });
    // the options reach the R call
    expect(extras.calls[0][2]).toEqual(holm);
    expect(extras.calls[1][2]).toEqual(holm);
    // (SAM's R calls too)
    expect(await sam.run({}, ctx(), () => {})).toBe('samR');
    expect(await sam.script!({}, ctx())).toBe('samScriptR');
    expect(iv.blocked(IVO, ctx({ settings: { ...settings, method: 'pls' } }))).toBe(
      'Equation-by-equation estimation is for CB-SEM models: switch the model to CB-SEM (Model tab).',
    );
    expect(iv.blocked(IVO, ctx({ settings: { ...settings, missing: 'mi' } }))).toBe(
      'Equation-by-equation estimation is not available with multiple imputation; it uses complete cases.',
    );
    expect(
      iv.blocked(
        IVO,
        ctx({ model: { ...model, multilevel: { column: 'other', between: 'same' } } }),
      ),
    ).toBe('Equation-by-equation estimation is not available for two-level models.');
    expect(
      iv.blocked(
        IVO,
        ctx({
          model: {
            ...model,
            paths: [],
            esem: { blocks: [{ id: 'e', constructs: ['A', 'B'] }], rotation: 'geomin' },
          },
        }),
      ),
    ).toBe('Equation-by-equation estimation is not available with ESEM blocks.');
    expect(
      iv.blocked(
        IVO,
        ctx({
          model: {
            ...model,
            constructs: [...model.constructs, K('C', ['a1', 'b1', 'other'])],
            paths: [...model.paths, { id: 'q', from: 'C', to: 'B' }],
            moderations: [{ id: 'm', moderator: 'C', path: 'p' }],
          },
        }),
      ),
    ).toBe('Equation-by-equation estimation is not available with latent interactions.');
  });
});
