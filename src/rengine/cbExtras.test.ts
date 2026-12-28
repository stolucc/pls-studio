// The CB-SEM extras' requests and the parsing of R's replies (cbExtras.ts), with the bridge a stand-in: the R function
// and package each card calls, the fields it adds to the model's request, and how auto_unbox replies (scalars for
// one-element vectors, null and NA for absent values) become results. The R side is tested through webR
// (cbExtras.webr.test.ts, cbComposite.webr.test.ts).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import {
  compositesR,
  compositesScriptR,
  ivR,
  ivScriptR,
  samR,
  samScriptR,
  type CbCall,
} from './cbExtras';

const bridge = vi.hoisted(() => ({
  calls: [] as { kind: 'call' | 'script'; fn: string; req: Record<string, unknown>; pkg: string }[],
  reply: {} as Record<string, unknown>,
}));
vi.mock('./bridge', () => ({
  rCall: async (fn: string, req: Record<string, unknown>, pkg: string) => {
    bridge.calls.push({ kind: 'call', fn, req, pkg });
    return bridge.reply;
  },
  rScript: async (fn: string, req: Record<string, unknown>, pkg: string) => {
    bridge.calls.push({ kind: 'script', fn, req, pkg });
    return `# ${fn}`;
  },
  rStrings: (v: unknown) =>
    (Array.isArray(v) ? v : v == null ? [] : [v]).filter((x) => typeof x === 'string'),
}));

const F = (name: string, inds: string[]) => ({
  name,
  type: 'composite' as const,
  mode: 'B' as const,
  indicators: inds,
});
const spec: ModelSpec = {
  constructs: [F('X', ['x1', 'x2']), F('Y', ['y1', 'y2'])],
  paths: [{ from: 'X', to: 'Y' }],
};
const data: Dataset = {
  names: ['x1', 'x2', 'y1', 'y2', 'unused'],
  cols: Array.from({ length: 5 }, (_, i) => Float64Array.from([i, i + 1, NaN])),
};
const call = (over: Partial<CbCall> = {}): CbCall => ({
  data,
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
  ...over,
});

beforeEach(() => {
  bridge.calls = [];
  bridge.reply = {};
});

describe('composite specifications (compositesR)', () => {
  const fitSpec = (b: number) => ({
    paths: [{ est: b, se: 0.06 }],
    covariances: { est: 0.3, se: 'NA' },
    fit: { chisq: 1.5, df: 2, rmsea: 'NA', srmr: 0.01, aic: 100, bic: 120 },
    r2: { Y: 0.25, Z: 'NaN' },
  });
  const reply = (over: Record<string, unknown> = {}) => ({
    n: 244,
    // (auto_unbox: one path and one covariance arrive as objects, one outcome as a string)
    paths: { from: 'X', to: 'Y' },
    covariances: [
      { a: 'X', b: 'W' },
      { a: 'W', b: 'V' },
    ],
    outcomes: 'Y',
    standardized: true,
    onestep: null,
    equal: {
      twostep: fitSpec(0.1),
      onestep: { ...fitSpec(0.2), r2: null },
      pseudo: fitSpec(0.3),
      refined: fitSpec(0.4),
      phantom: fitSpec(0.5),
      blended: fitSpec(0.6),
    },
    free: {
      refined: {
        ...fitSpec(0.7),
        weights: [
          { composite: 'X', component: 'x1', est: 1.08, se: 0.33 },
          { composite: 'X', component: 'x2', est: 1, se: null },
        ],
      },
      phantom: {
        paths: [],
        covariances: [],
        fit: {},
        r2: null,
        weights: [],
        failed: 'lavaan did not reach it.',
      },
      blended: { ...fitSpec(0.9), weights: { composite: 'Y', component: 'y1', est: 0.5, se: 0.1 } },
    },
    warnings: 'one warning',
    engine: { r: '4.5' },
    ...over,
  });

  it('calls ps_cb_composites with lavaan, the model’s request and standardizeComponents', async () => {
    bridge.reply = reply();
    await compositesR(call(), false);
    expect(bridge.calls).toHaveLength(1);
    const [c] = bridge.calls;
    expect(c).toMatchObject({ kind: 'call', fn: 'ps_cb_composites', pkg: 'lavaan' });
    expect(c.req).toMatchObject({
      kind: 'cb',
      estimator: 'ML',
      missing: 'casewise',
      model: spec,
      standardizeComponents: false,
    });
    // (only the model's columns travel, missing values as null)
    expect(c.req.data).toEqual({
      names: ['x1', 'x2', 'y1', 'y2'],
      cols: [
        [0, 1, null],
        [1, 2, null],
        [2, 3, null],
        [3, 4, null],
      ],
    });
    await compositesR(call(), true);
    expect(bridge.calls[1].req.standardizeComponents).toBe(true);
  });

  it('the script: the same function, request and package', async () => {
    expect(await compositesScriptR(call(), true)).toBe('# ps_cb_composites');
    expect(bridge.calls[0]).toMatchObject({
      kind: 'script',
      fn: 'ps_cb_composites',
      pkg: 'lavaan',
    });
    expect(bridge.calls[0].req).toMatchObject({ model: spec, standardizeComponents: true });
    await compositesScriptR(call(), false);
    expect(bridge.calls[1].req.standardizeComponents).toBe(false);
  });

  it('parses every specification: estimates and SEs (null for NA), the fit, R² by outcome', async () => {
    bridge.reply = reply();
    const r = await compositesR(call(), true);
    expect(r.n).toBe(244);
    expect(r.paths).toEqual([{ from: 'X', to: 'Y' }]);
    expect(r.covariances).toEqual([
      { a: 'X', b: 'W' },
      { a: 'W', b: 'V' },
    ]);
    expect(r.outcomes).toEqual(['Y']);
    expect(r.standardized).toBe(true);
    expect(r.onestep).toBeNull();
    expect(r.equal.twostep).toEqual({
      paths: [{ est: 0.1, se: 0.06 }],
      covariances: [{ est: 0.3, se: null }],
      fit: { chisq: 1.5, df: 2, rmsea: null, srmr: 0.01, aic: 100, bic: 120 },
      r2: { Y: 0.25, Z: null },
    });
    // (each specification from its own entry)
    expect(r.equal.onestep!.paths[0].est).toBe(0.2);
    expect(r.equal.onestep!.r2).toBeNull();
    expect(r.equal.pseudo.paths[0].est).toBe(0.3);
    expect(r.equal.refined.paths[0].est).toBe(0.4);
    expect(r.equal.phantom.paths[0].est).toBe(0.5);
    expect(r.equal.blended.paths[0].est).toBe(0.6);
    expect(r.warnings).toEqual(['one warning']);
    expect(r.engine).toEqual({ r: '4.5' });
  });

  it('free weights: the weights by composite and component, one weight unboxed; a failed specification says why', async () => {
    bridge.reply = reply();
    const r = await compositesR(call(), true);
    expect(r.free.refined.weights).toEqual([
      { composite: 'X', component: 'x1', est: 1.08, se: 0.33 },
      { composite: 'X', component: 'x2', est: 1, se: null },
    ]);
    expect(r.free.refined.paths).toEqual([{ est: 0.7, se: 0.06 }]);
    expect(r.free.refined.r2).toEqual({ Y: 0.25, Z: null });
    expect(r.free.refined).not.toHaveProperty('failed');
    expect(r.free.blended.weights).toEqual([
      { composite: 'Y', component: 'y1', est: 0.5, se: 0.1 },
    ]);
    expect(r.free.blended.paths[0].est).toBe(0.9);
    expect(r.free.phantom).toEqual({
      paths: [],
      covariances: [],
      fit: { chisq: null, df: null, rmsea: null, srmr: null, aic: null, bic: null },
      r2: null,
      weights: [],
      failed: 'lavaan did not reach it.',
    });
  });

  it('a mediating composite: no one-step specification, and why; unstandardised components; absent fields as empty', async () => {
    bridge.reply = reply({
      standardized: false,
      onestep: 'A composite is both predicted and predicting.',
      equal: { ...reply().equal, onestep: null },
      outcomes: null,
      warnings: null,
    });
    const r = await compositesR(call(), false);
    expect(r.standardized).toBe(false);
    expect(r.onestep).toBe('A composite is both predicted and predicting.');
    expect(r.equal).not.toHaveProperty('onestep');
    expect(r.equal.twostep.paths[0].est).toBe(0.1);
    expect(r.outcomes).toEqual([]);
    expect(r.warnings).toEqual([]);
    // (a free-weight specification R left out entirely: empty, no weights, not failed)
    bridge.reply = reply({ free: { ...reply().free, phantom: null } });
    const none = await compositesR(call(), true);
    expect(none.free.phantom).toEqual({
      paths: [],
      covariances: [],
      fit: { chisq: null, df: null, rmsea: null, srmr: null, aic: null, bic: null },
      r2: null,
      weights: [],
    });
    // (a specification R left out: no estimates, no fit)
    bridge.reply = reply({ equal: { ...reply().equal, pseudo: null } });
    const empty = await compositesR(call(), true);
    expect(empty.equal.pseudo).toEqual({
      paths: [],
      covariances: [],
      fit: { chisq: null, df: null, rmsea: null, srmr: null, aic: null, bic: null },
      r2: null,
    });
  });
});

describe('structural after measurement (samR)', () => {
  const est = (e: number) => ({ est: e, se: 0.1 });
  const path = {
    from: 'X',
    to: 'Y',
    sem: est(0.5),
    local: est(0.49),
    global: est(0.51),
    regression: est(0.45),
    bartlett: est(0.4),
    skrondalLaake: { est: 0.5, se: 'NA' },
    cfsr: est(0.48),
    lms: est(0.71),
    qml: est(0.72),
  };

  it('lavaan without latent interactions; modsem with them (the script too)', async () => {
    bridge.reply = { n: 75, paths: path };
    await samR(call());
    expect(bridge.calls[0]).toMatchObject({ kind: 'call', fn: 'ps_cb_sam', pkg: 'lavaan' });
    expect(bridge.calls[0].req).toMatchObject({ kind: 'cb', model: spec });
    const moderated = { ...spec, moderations: [{ from: 'X', moderator: 'X', to: 'Y' }] };
    await samR(call({ spec: moderated }));
    expect(bridge.calls[1]).toMatchObject({ fn: 'ps_cb_sam', pkg: 'modsem' });
    expect(await samScriptR(call())).toBe('# ps_cb_sam');
    expect(bridge.calls[2]).toMatchObject({ kind: 'script', fn: 'ps_cb_sam', pkg: 'lavaan' });
    expect(bridge.calls[2].req).toMatchObject({ model: spec });
    await samScriptR(call({ spec: moderated }));
    expect(bridge.calls[3]).toMatchObject({ kind: 'script', fn: 'ps_cb_sam', pkg: 'modsem' });
    // (an empty list of moderations: lavaan)
    await samScriptR(call({ spec: { ...spec, moderations: [] } }));
    expect(bridge.calls[4].pkg).toBe('lavaan');
  });

  it('every method’s estimate; LMS and QML only with latent interactions', async () => {
    bridge.reply = { n: 75, paths: path, warnings: 'w' };
    const r = await samR(call());
    expect(r.n).toBe(75);
    expect(r).not.toHaveProperty('interaction');
    expect(r.paths).toEqual([
      {
        from: 'X',
        to: 'Y',
        sem: est(0.5),
        local: est(0.49),
        global: est(0.51),
        regression: est(0.45),
        bartlett: est(0.4),
        skrondalLaake: { est: 0.5, se: null },
        cfsr: est(0.48),
      },
    ]);
    expect(r.warnings).toEqual(['w']);
    bridge.reply = { n: 75, interaction: true, paths: [path, { from: 'Z', to: 'Y' }] };
    const i = await samR(call());
    expect(i.interaction).toBe(true);
    expect(i.paths[0].lms).toEqual(est(0.71));
    expect(i.paths[0].qml).toEqual(est(0.72));
    // (a method R gives nothing for: no estimate)
    expect(i.paths[1].lms).toEqual({ est: null, se: null });
    expect(i.paths[1].sem).toEqual({ est: null, se: null });
  });
});

describe('equation-by-equation estimators (ivR)', () => {
  it('calls ps_cb_iv with lavaan and the model’s request (the script too)', async () => {
    bridge.reply = { n: 1, parameters: [], equations: [], tests: {} };
    await ivR(call());
    expect(bridge.calls[0]).toMatchObject({ kind: 'call', fn: 'ps_cb_iv', pkg: 'lavaan' });
    expect(bridge.calls[0].req).toMatchObject({ kind: 'cb', model: spec });
    expect(await ivScriptR(call())).toBe('# ps_cb_iv');
    expect(bridge.calls[1]).toMatchObject({ kind: 'script', fn: 'ps_cb_iv', pkg: 'lavaan' });
    expect(bridge.calls[1].req).toMatchObject({ kind: 'cb', model: spec });
  });

  it('parses the parameters by estimator, the equations (one regressor or instrument unboxed), Sargan’s test null when just identified', async () => {
    const e = (est: number) => ({ est, se: 0.1 });
    const tests = { tsls: { chisq: 35.5, df: 35, p: 0.45 } };
    bridge.reply = {
      n: 75,
      parameters: {
        lhs: 'Y',
        op: '~',
        rhs: 'X',
        ml: e(0.8),
        tsls: e(0.7),
        liml: e(0.71),
        fuller: e(0.72),
        js: { est: 0.81, se: 'NA' },
        jsa: e(0.79),
      },
      equations: [
        {
          lhs: 'x2',
          rhs: 'X',
          dv: 'x2',
          regressors: 'x1',
          instruments: ['y1', 'y2'],
          sargan: 8.08,
          sarganDf: 1,
          sarganP: 0.0045,
        },
        {
          lhs: 'Y',
          rhs: ['X', 'W'],
          dv: 'y1',
          regressors: ['x1', 'w1'],
          instruments: 'x2',
          sargan: 'NA',
          sarganDf: null,
        },
      ],
      tests,
      warnings: ['a', 'b'],
      engine: { r: '4.5' },
    };
    const r = await ivR(call());
    expect(r.n).toBe(75);
    expect(r.parameters).toEqual([
      {
        lhs: 'Y',
        op: '~',
        rhs: 'X',
        ml: e(0.8),
        tsls: e(0.7),
        liml: e(0.71),
        fuller: e(0.72),
        js: { est: 0.81, se: null },
        jsa: e(0.79),
      },
    ]);
    expect(r.equations).toEqual([
      {
        lhs: 'x2',
        rhs: ['X'],
        dv: 'x2',
        regressors: ['x1'],
        instruments: ['y1', 'y2'],
        sargan: 8.08,
        sarganDf: 1,
        sarganP: 0.0045,
        sarganPAdj: null,
      },
      {
        lhs: 'Y',
        rhs: ['X', 'W'],
        dv: 'y1',
        regressors: ['x1', 'w1'],
        instruments: ['x2'],
        sargan: null,
        sarganDf: null,
        sarganP: null,
        sarganPAdj: null,
      },
    ]);
    // (an old reply without the options: the defaults)
    expect(r.divisor).toBe('ml');
    expect(r.sarganAdjust).toBe('none');
    expect(r.tests).toBe(tests);
    expect(r.warnings).toEqual(['a', 'b']);
    expect(r.engine).toEqual({ r: '4.5' });
  });
});
