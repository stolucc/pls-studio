import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import {
  bollenStineAnalysis as bs,
  cbFingerprint,
  cbModelBlocked,
  compareParamsAnalysis as cmp,
  ivAnalysis as iv,
  samAnalysis as sam,
  scoreWeightsAnalysis as sw,
} from './cbModel';
import { quantileOf } from '../engine/stats';
import type { AnalysisCtx } from './types';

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
    expect(iv.blocked({}, ctx())).toBeNull();
    expect(
      iv.blocked(
        {},
        ctx({
          model: { ...model, multigroup: { column: 'other', invariance: 'configural', free: [] } },
        }),
      ),
    ).toMatch(/without groups/);
    expect(iv.blocked({}, ctx({ settings: { ...settings, missing: 'mi' } }))).toMatch(
      /multiple imputation|Fix the model first/,
    );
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
    const text = renderToStaticMarkup(<iv.View result={r} options={{}} current />).replace(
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
    expect(text).toContain('0.790 (0.100)');
    expect(text).toContain('Burghgraeve, De Neve &amp; Rosseel 2021');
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
