// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { meanNames, type HypResult } from '../rengine/hypotheses';
import { hypMeanLabels, hypMeansAnalysis as hm } from './hypmeans';
import type { AnalysisCtx } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const data = {
  names: ['y', 'g', 'sex'],
  cols: [
    Float64Array.from({ length: 12 }, (_, i) => i + (i % 3)),
    Float64Array.from({ length: 12 }, (_, i) => 1 + (i % 3)),
    Float64Array.from({ length: 12 }, (_, i) => 1 + (i % 2)),
  ],
  categories: { sex: ['f', 'm'] },
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: { ...DEFAULT_SETTINGS, engine: 'r' as const },
  pls: null,
  projectName: 'p',
  model: { constructs: [], paths: [], moderations: [] },
  ...over,
});
const opts = (over: Partial<ReturnType<typeof hm.defaults>> = {}) => ({
  ...hm.defaults(ctx()),
  outcome: 'y',
  factors: ['g'],
  text: 'g1 > g2 > g3',
  ...over,
});

describe('the informative hypotheses on group means card', () => {
  it('names the means as R does: factor name and level, cells joined by _', () => {
    expect(meanNames(data, ['g'])).toEqual(['g1', 'g2', 'g3']);
    expect(meanNames(data, ['sex'])).toEqual(['sexf', 'sexm']);
    expect(meanNames(data, ['g', 'sex'])).toEqual([
      'g1_sexf',
      'g1_sexm',
      'g2_sexf',
      'g2_sexm',
      'g3_sexf',
      'g3_sexm',
    ]);
    expect(hypMeanLabels(opts({ factors: ['g'] }), ctx())).toEqual(['g1', 'g2', 'g3']);
    expect(hypMeanLabels(opts({ factors: ['nope'] }), ctx())).toEqual([]);
    expect(hypMeanLabels(opts(), ctx({ data: null }))).toEqual([]);
  });

  it('reads options from files, keeping at most two factors and a fraction of 1 to 3', () => {
    expect(hm.parseOptions([])).toBeNull();
    expect(
      hm.parseOptions({
        outcome: 'y',
        factors: ['g', 'sex', 'extra', 4],
        text: 'g1 > g2',
        method: 'bogus',
        comparison: 'none',
        fraction: 9,
      }),
    ).toEqual({
      outcome: 'y',
      factors: ['g', 'sex'],
      text: 'g1 > g2',
      method: 'both',
      comparison: 'none',
      fraction: 3, // clamped to the largest fraction
    });
    expect(hm.parseOptions({ fraction: 1.4 })).toMatchObject({ fraction: 1, factors: [] }); // rounded to a whole fraction
    expect(hm.parseOptions({ fraction: 3 })).toMatchObject({ fraction: 3 });
  });

  it('says what is missing before running', () => {
    const c = ctx();
    expect(hm.blocked!(opts({ outcome: '' }), c)).toMatch(/outcome/);
    expect(hm.blocked!(opts({ factors: [] }), c)).toMatch(/groups/);
    expect(hm.blocked!(opts({ text: '' }), c)).toMatch(/g1, g2, g3/);
    expect(hm.blocked!(opts({ text: 'g1 > g9' }), c)).toMatch(/g9/);
    expect(hm.blocked!(opts({ text: 'g1 > g2\ng1 = g2', method: 'gorica' }), c)).toMatch(
      /complement is for one/,
    );
    expect(hm.blocked!(opts({ method: 'gorica', comparison: 'none' }), c)).toMatch(
      /With one hypothesis/,
    );
    expect(hm.blocked!(opts({ text: 'g1 > g2\ng1 = g2', method: 'bain' }), c)).toBeNull();
    expect(hm.blocked!(opts(), c)).toBeNull();
    expect(hm.blocked!(opts({ factors: ['y2'] }), c)).toMatch(/y2/);
  });

  it('re-runs when the hypotheses, the method or the fraction change', () => {
    const c = ctx();
    const f = (o: ReturnType<typeof opts>) => hm.fingerprint!(o, c);
    expect(f(opts())).toBe(f(opts()));
    expect(f(opts({ text: 'g1 < g2' }))).not.toBe(f(opts()));
    expect(f(opts({ fraction: 2 }))).not.toBe(f(opts()));
    expect(f(opts({ method: 'bain' }))).not.toBe(f(opts()));
  });

  it('shows the means, the GORIC weights and the Bayes factors', () => {
    const r: HypResult = {
      hypotheses: ['g1 > g2 > g3'],
      estimates: [
        { label: 'g1', what: 'Mean of y, g = 1 (n = 4)', est: 3, se: 0.5 },
        { label: 'g2', what: 'Mean of y, g = 2 (n = 4)', est: 2, se: 0.5 },
        { label: 'g3', what: 'Mean of y, g = 3 (n = 4)', est: 1, se: 0.5 },
      ],
      standardized: false,
      n: 12,
      sigma: 1,
      gorica: {
        type: 'goric',
        models: ['H1', 'complement'],
        loglik: [1, 0.5],
        penalty: [1.5, 2],
        gorica: [1, 3],
        weights: [0.7, 0.3],
        ratio: [
          [1, 2.33],
          [0.43, 1],
        ],
        comparison: 'complement',
      },
      bain: {
        rows: ['H1', 'Hu', 'Hc'],
        fit: [0.9, null, 0.1],
        com: [0.17, null, 0.83],
        bfu: [5.3, null, 0.12],
        bfc: [44, null, null],
        pmpa: [1, null, null],
        pmpb: [0.84, 0.16, null],
        pmpc: [0.83, null, 0.02],
        matrix: [[1]],
        fraction: 1,
      },
      warnings: [],
      engine: { package: 'bain', version: '0.2.11' },
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<hm.View result={r} options={opts()} current />));
    const t = host.textContent!;
    for (const s of ['Mean of y, g = 1 (n = 4)', 'GORIC', 'Bayes factors', 'H1: g1 > g2 > g3'])
      expect(t, s).toContain(s);
    expect(t).not.toContain('GORICA values');
    act(() => root.unmount());
  });
});
