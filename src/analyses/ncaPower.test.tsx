import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { NcaPowerResult } from '../rengine/ncaPower';
import { ncaPowerAnalysis as t, ncaPowerRequestOf, NcaPowerView } from './ncaPower';
import type { AnalysisCtx } from './types';

const ctx: AnalysisCtx = {
  data: null,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
};

describe('NCA power analysis card', () => {
  it('defaults to nca_power’s: n 20, 50, 100, effect 0.1, slope 1, CE-FDH, p ≤ .05, 100 samples of 200 permutations', () => {
    const d = t.defaults(ctx);
    expect(d).toMatchObject({
      n: '20, 50, 100',
      effect: '0.1',
      slope: '1',
      ceilings: ['ce_fdh'],
      threshold: 0.05,
      replications: 100,
      permutations: 200,
      seed: 123,
    });
    expect(t.blocked(d, ctx)).toBeNull();
    expect(t.summary!(d)).toBe('n = 20, 50, 100 · effect 0.1 · CE-FDH · 100 samples');
  });

  it('reads the typed lists, removes repeats and refuses impossible values', () => {
    const d = t.defaults(ctx);
    expect(ncaPowerRequestOf({ ...d, n: '50, 50; 100', effect: '0.2 0.3' })).toMatchObject({
      n: [50, 100],
      effect: [0.2, 0.3],
      slope: [1],
    });
    expect(ncaPowerRequestOf({ ...d, n: '2' })).toMatch(/Sample sizes/);
    expect(ncaPowerRequestOf({ ...d, n: '20.5' })).toMatch(/Sample sizes/);
    expect(ncaPowerRequestOf({ ...d, effect: '1' })).toMatch(/Effect sizes/);
    expect(ncaPowerRequestOf({ ...d, effect: 'x' })).toMatch(/Effect sizes/);
    expect(ncaPowerRequestOf({ ...d, slope: '0' })).toMatch(/Slopes/);
    expect(ncaPowerRequestOf({ ...d, ceilings: [] })).toMatch(/ceiling/);
    expect(ncaPowerRequestOf({ ...d, threshold: 1 })).toMatch(/threshold/);
    expect(t.blocked({ ...d, n: '' }, ctx)).toMatch(/Sample sizes/);
    expect(t.summary!({ ...d, n: '' })).toBe('not set up yet');
  });

  it('reads saved options defensively', () => {
    expect(t.parseOptions(null)).toBeNull();
    const o = t.parseOptions({
      n: 50,
      ceilings: ['c_lp', 'x'],
      threshold: 2,
      replications: 1e9,
      permutations: 'a',
      seed: null,
    })!;
    expect(o.n).toBe('20, 50, 100');
    expect(o.ceilings).toEqual(['c_lp']);
    expect(o.threshold).toBe(0.05);
    expect(o.replications).toBe(10000);
    expect(o.permutations).toBe(200);
    expect(o.seed).toBeNull();
  });

  it('shows the power of each combination', () => {
    const r: NcaPowerResult = {
      replications: 100,
      permutations: 200,
      threshold: 0.05,
      seed: 123,
      rows: [
        { n: 50, effect: 0.2, slope: 1, intercept: 0.3675, ceiling: 'ce_fdh', power: 0.98 },
        { n: 20, effect: 0.1, slope: 2, intercept: 0.3675, ceiling: 'c_lp', power: 0.2 },
      ],
      warnings: [],
    };
    const html = renderToStaticMarkup(<NcaPowerView r={r} />);
    expect(html).toContain('Power');
    expect(html).toContain('CE-FDH');
    expect(html).toContain('C-LP');
    expect(html).toContain('0.98');
    expect(html).toContain('set.seed(123)');
  });
});
