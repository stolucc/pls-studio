// The two-level CFA (MUML) card: the inputs a run reads (between factors of shared indicators), what the card still
// needs, options surviving a project file, the example panel's columns, and the view. (Its results against Byrne
// 2012, ch. 12: src/examples/cards/muml.webr.test.ts.)

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { panelColumns } from '../examples/packages';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import type { MumlResult } from '../rengine/muml';
import { betweenFactor, mumlAnalysis as mu, mumlBlocked, mumlInput } from './muml';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

const cols = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'country'];
const data = {
  names: cols,
  cols: cols.map((_, k) => new Float64Array([1, 2, 3, 4].map((v) => ((v * (k + 1)) % 4) + 1))),
};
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
const model = (...fs: ReturnType<typeof factor>[]) =>
  ({ constructs: fs, paths: [], moderations: [] }) as unknown as ModelState;
const ctxOf = (m: ModelState, d: unknown = data): AnalysisCtx =>
  ({
    data: d,
    info: null,
    settings: DEFAULT_SETTINGS,
    pls: null,
    projectName: 'p',
    model: m,
  }) as unknown as AnalysisCtx;
// b1 loads on both factors (a cross-loading, as Byrne's FV9 and FV14)
const ctx = ctxOf(model(factor('A', ['a1', 'a2', 'a3', 'b1']), factor('B', ['b2', 'b1', 'b3'])));
const o = { ...mu.defaults(ctx), cluster: 'country' };

describe('two-level CFA (MUML) card', () => {
  it('is in the Add menu under Measurement and parses its options', () => {
    expect(ANALYSIS_TYPES.find((t) => t.id === 'muml')?.group).toBe('Measurement');
    expect(mu.parseOptions(null)).toBeNull();
    expect(mu.parseOptions(o)).toEqual(o);
    expect(
      mu.parseOptions({
        factors: ['A', 3],
        cluster: 7,
        between: 'random',
        betweenOf: { b1: 'B', a1: 4 },
      }),
    ).toEqual({ factors: ['A'], cluster: '', between: 'factors', betweenOf: { b1: 'B' } });
  });

  it('puts a shared indicator on the first factor listing it unless set, and drops stale choices', () => {
    const i = mumlInput(o, ctx);
    expect(i.factors.map((f) => f.name)).toEqual(['A', 'B']);
    expect(betweenFactor(i, 'b1')).toBe('A');
    expect(betweenFactor(i, 'b3')).toBe('B');
    const set = mumlInput({ ...o, betweenOf: { b1: 'B', a2: 'B', b3: 'Gone' } }, ctx);
    // (a2 is not an indicator of B, and Gone is not a factor: both ignored)
    expect(set.betweenOf).toEqual({ b1: 'B' });
    expect(betweenFactor(set, 'b1')).toBe('B');
  });

  it('says what it still needs', () => {
    expect(mumlBlocked({ ...o, cluster: '' }, ctx)).toBe('Choose the cluster column.');
    expect(mumlBlocked({ ...o, cluster: 'a1' }, ctx)).toBe(
      'The cluster column cannot be an indicator.',
    );
    expect(mumlBlocked(o, ctx)).toBeNull();
    // b1 between on A (the default) leaves B one indicator; on B (as set) both have two
    const lone = ctxOf(model(factor('A', ['a1', 'a2', 'b1']), factor('B', ['b2', 'b1'])));
    expect(mumlBlocked({ ...o }, lone)).toMatch(/between factor of “B” has one indicator/);
    expect(mumlBlocked({ ...o, between: 'saturated' }, lone)).toBeNull();
    expect(mumlBlocked({ ...o, betweenOf: { b1: 'B' } }, lone)).toBeNull();
    const sameMarker = ctxOf(model(factor('A', ['a1', 'a2']), factor('B', ['a1', 'b2'])));
    expect(mumlBlocked(o, sameMarker)).toMatch(/share their first indicator/);
    expect(mumlBlocked(o, ctxOf(model()))).toMatch(/Draw a measurement model/);
    expect(mumlBlocked({ ...o, factors: ['Nope'] }, ctx)).toMatch(/Not a factor of the diagram/);
    expect(
      mumlBlocked(o, ctxOf(model(factor('A', ['a1', 'a2'])), { names: [], cols: [], moments: {} })),
    ).toMatch(/needs raw data/);
  });

  it('example panels list the cluster column only (the factors are the diagram’s)', () => {
    expect(
      panelColumns({
        kind: 'muml',
        factors: ['F1'],
        cluster: 'COUNTRY',
        between: 'factors',
        betweenOf: { FV9: 'F2' },
      } as never),
    ).toEqual(['COUNTRY']);
  });

  it('shows the fit, the ICCs and both levels', () => {
    const r: MumlResult = {
      n: 100,
      clusters: 10,
      c: 9.5,
      icc: [{ item: 'a1', icc: 0.2 }],
      fit: {
        chisq: 12.3456,
        df: 8,
        pvalue: 0.14,
        cfi: 0.99,
        tli: 0.98,
        rmsea: 0.04,
        rmsea_lo: 0,
        rmsea_hi: 0.08,
        rmsea_close: 0.6,
        srmr_within: 0.03,
        srmr_between: 0.1,
        baseline_chisq: 300.5,
        baseline_df: 24,
        npar: 16,
      },
      estimates: [
        {
          level: 'within',
          kind: 'loading',
          lhs: 'A',
          rhs: 'a1',
          est: 1,
          se: null,
          z: null,
          p: null,
          std: 0.7,
        },
        {
          level: 'between',
          kind: 'covariance',
          lhs: 'A',
          rhs: 'B',
          est: 0.3,
          se: 0.1,
          z: 3,
          p: 0.003,
          std: 0.8,
        },
      ],
      saturated: false,
      warnings: [],
      engine: { package: 'lavaan (MUML)', version: '0.7.3' },
    };
    const html = renderToStaticMarkup(<mu.View result={r} options={o} current />);
    expect(html).toContain('Fit (as Mplus reports MUML)');
    expect(html).toContain('12.346');
    expect(html).toContain('Intraclass correlations');
    expect(html).toContain('Within clusters');
    expect(html).toContain('A → a1');
    expect(html).toContain('A with B');
    expect(html).toContain('c = 9.500');
  });
});
