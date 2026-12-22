import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { PlsResult } from '../engine/types';
import type { EndoResult } from '../rengine/endo';
import { endoAnalysis as t, toInput } from './endo';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const data = {
  names: ['y', 'P', 'X1', 'X2', 'Z'],
  cols: [col(1, 2, 3), col(2, 3, 4), col(0, 1, 0), col(5, 4, 3), col(9, 8, 7)],
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  ...over,
});
const o = { ...t.defaults(ctx()), outcome: 'y', endogenous: ['P'], exogenous: ['X1', 'X2'] };

describe('endogeneity card', () => {
  it('validates options from files', () => {
    const p = t.parseOptions({
      method: 'hm',
      hmTypes: ['gp', 'evil', 'gp'],
      selection: 'x',
      heckmanMethod: 'fast',
      source: 'scores',
    })!;
    expect(p.method).toBe('hm');
    expect(p.hmTypes).toEqual(['gp']);
    expect(p.selection).toEqual({ outcome: '', regressors: [] });
    expect(p.heckmanMethod).toBe('ml');
    expect(p.source).toBe('scores');
    expect(t.parseOptions(5)).toBeNull();
  });

  it('says why it cannot run, per method', () => {
    expect(t.blocked(o, ctx())).toBeNull();
    expect(t.blocked({ ...o, method: 'iv' }, ctx())).toContain('at least as many instruments');
    expect(t.blocked({ ...o, method: 'iv', instruments: ['Z'] }, ctx())).toBeNull();
    expect(
      t.blocked({ ...o, method: 'het', endogenous: ['P', 'X1'], exogenous: ['X2'] }, ctx()),
    ).toBe('This method handles one endogenous regressor.');
    expect(t.blocked({ ...o, method: 'hm', hmTypes: [] }, ctx())).toBe(
      'Choose at least one internal instrument.',
    );
    expect(t.blocked({ ...o, method: 'heckman' }, ctx())).toBe(
      'Choose the selection indicator and its regressors.',
    );
    expect(
      t.blocked(
        { ...o, method: 'heckman', selection: { outcome: 'Z', regressors: ['gone'] } },
        ctx(),
      ),
    ).toBe('Not in the data: gone.');
    expect(t.blocked({ ...o, source: 'scores' }, ctx())).toContain(
      'Calculate a PLS-SEM model first',
    );
  });

  it('runs on PLS construct scores when asked', () => {
    const pls = {
      constructs: ['y', 'P', 'X1', 'X2'],
      scores: data.cols.slice(0, 4),
    } as unknown as PlsResult;
    const s = { ...o, source: 'scores' as const };
    expect(t.blocked(s, ctx({ pls }))).toBeNull();
    expect(t.fingerprint(s, ctx({ pls }))).not.toBe(t.fingerprint(o, ctx({ pls })));
  });

  it('is stale when bootstrap settings change only for the copula', () => {
    const more = ctx({
      settings: { ...DEFAULT_SETTINGS, bootSamples: DEFAULT_SETTINGS.bootSamples + 100 },
    });
    expect(t.fingerprint(o, more)).not.toBe(t.fingerprint(o, ctx()));
    const iv = { ...o, method: 'iv' as const, instruments: ['Z'] };
    expect(t.fingerprint(iv, more)).toBe(t.fingerprint(iv, ctx()));
    expect(
      t.fingerprint(iv, ctx({ data: { ...data, cols: [...data.cols.slice(0, 4), col(1, 1, 1)] } })),
    ).not.toBe(t.fingerprint(iv, ctx()));
  });

  it('is stale when the method, its own choices or a column’s role change', () => {
    const fp = (x: typeof o) => t.fingerprint(x, ctx());
    const het = { ...o, method: 'het' as const };
    const hm = { ...o, method: 'hm' as const };
    expect(fp(hm)).not.toBe(fp(het));
    expect(fp({ ...hm, hmTypes: ['p2'] })).not.toBe(fp(hm));
    const heckman = {
      ...o,
      method: 'heckman' as const,
      selection: { outcome: 'Z', regressors: ['X2'] },
    };
    expect(fp({ ...heckman, heckmanMethod: '2step' })).not.toBe(fp(heckman));
    // The same columns in other roles: endogenous [P, X1] against endogenous [P] with X1 exogenous.
    expect(fp({ ...o, endogenous: ['P', 'X1'], exogenous: ['X2'] })).not.toBe(fp(o));
    // Choices of other methods do not make a result stale.
    expect(fp({ ...o, instruments: ['Z'], hmTypes: ['y2'] })).toBe(fp(o));
  });

  it('leaves the fields of other methods out of the request', () => {
    const left = {
      ...o,
      instruments: ['Z'],
      hetRegressors: ['X1'],
      hmTypes: ['p2' as const],
      selection: { outcome: 'Z', regressors: ['X2'] },
      heckmanMethod: '2step' as const,
    };
    const copula = toInput(left, ctx());
    expect(copula.instruments).toEqual([]);
    expect(copula.hetRegressors).toEqual([]);
    expect(copula.hmTypes).toEqual([]);
    expect(copula.selection).toEqual({ outcome: '', regressors: [] });
    expect(copula.heckmanMethod).toBe('ml');
    expect(toInput({ ...left, method: 'iv' }, ctx()).instruments).toEqual(['Z']);
    expect(toInput({ ...left, method: 'hm' }, ctx()).hmTypes).toEqual(['p2']);
    const heckman = toInput({ ...left, method: 'heckman' }, ctx());
    expect(heckman.endogenous).toEqual([]);
    expect(heckman.selection).toEqual({ outcome: 'Z', regressors: ['X2'] });
    expect(heckman.heckmanMethod).toBe('2step');
  });

  it('the copula’s estimator and P* rule: parsed, blocked with several regressors, sent only for the copula', () => {
    const p = t.parseOptions({ method: 'copula', copulaFit: 'ml', copulaPstar: 'legacy' })!;
    expect(p.copulaFit).toBe('ml');
    expect(p.copulaPstar).toBe('legacy');
    const q = t.parseOptions({ method: 'copula', copulaFit: 'fast', copulaPstar: 'old' })!;
    expect(q.copulaFit).toBeUndefined();
    expect(q.copulaPstar).toBeUndefined();
    const ml = { ...o, copulaFit: 'ml' as const };
    expect(t.blocked(ml, ctx())).toBeNull();
    expect(t.blocked({ ...ml, endogenous: ['P', 'X1'], exogenous: ['X2'] }, ctx())).toContain(
      'one continuous endogenous regressor',
    );
    expect(toInput({ ...ml, copulaPstar: 'legacy' }, ctx())).toMatchObject({
      copulaFit: 'ml',
      copulaPstar: 'legacy',
    });
    const iv = toInput({ ...ml, copulaPstar: 'legacy', method: 'iv', instruments: ['Z'] }, ctx());
    expect(iv.copulaFit).toBeUndefined();
    expect(iv.copulaPstar).toBeUndefined();
    const fp = (x: typeof o) => t.fingerprint(x, ctx());
    expect(fp(ml)).not.toBe(fp(o));
    expect(fp({ ...o, copulaPstar: 'legacy' })).not.toBe(fp(o));
  });

  it('names what each method computes: LIV’s t(n − 1) p-values, the copula’s control function', () => {
    const coef = { term: 'P', est: 1, se: 0.5, stat: 2, p: 0.05, ciLow: 0, ciHigh: 2 };
    const res = (method: EndoResult['method']) => ({
      method,
      n: 200,
      coefficients: [coef],
      ols: [],
      diagnostics: [],
      normality: [],
      heteroskedasticity: [],
      selection: null,
      boot: method === 'copula' ? { samples: 500, confidence: 0.95 } : null,
      warnings: [],
      engine: { package: 'x', version: '1' },
      input: toInput({ ...o, method }, ctx()),
    });
    const html = (method: EndoResult['method']) =>
      renderToStaticMarkup(
        createElement(t.View, { result: res(method), options: o, current: true }),
      );
    const liv = html('liv');
    expect(liv).toContain('<th>t</th>');
    expect(liv).toContain('t distribution with n − 1 = 199 df');
    const copula = html('copula');
    expect(copula).toContain('<th>z</th>');
    expect(copula).toContain('control-function (augmented OLS) estimator');
    expect(copula).toContain(
      'with a single continuous regressor REndo maximises the copula likelihood',
    );
  });

  it('sends R what applies to the method', () => {
    expect(toInput({ ...o, method: 'liv' }, ctx()).exogenous).toEqual([]);
    expect(toInput({ ...o, method: 'het', hetRegressors: [] }, ctx()).hetRegressors).toEqual([
      'X1',
      'X2',
    ]);
    expect(toInput(o, ctx()).boot).toEqual({
      samples: DEFAULT_SETTINGS.bootSamples,
      seed: DEFAULT_SETTINGS.seed,
      confidence: DEFAULT_SETTINGS.confidence,
    });
    // The project's subsamples go to R as they are (the Inspector allows up to 100,000).
    expect(
      toInput(o, ctx({ settings: { ...DEFAULT_SETTINGS, bootSamples: 100_000 } })).boot.samples,
    ).toBe(100_000);
    expect(
      toInput(o, ctx({ settings: { ...DEFAULT_SETTINGS, bootSamples: 3 } })).boot.samples,
    ).toBe(10);
    expect('source' in toInput(o, ctx())).toBe(false);
  });
});
