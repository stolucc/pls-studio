import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { NcaDifferenceResult } from '../rengine/ncaDifference';
import {
  distinctValues,
  ncaDifferenceAnalysis as t,
  ncaDifferenceRequestOf,
  NcaDifferenceView,
  sideNames,
} from './ncaDifference';
import type { AnalysisCtx } from './types';

const data = {
  names: ['a', 'b', 'y', 'g', 'y2'],
  cols: [
    Float64Array.from([1, 2, 3, 4]),
    Float64Array.from([2, 1, 4, 3]),
    Float64Array.from([1, 3, 2, 4]),
    Float64Array.from([1, 1, 2, NaN]),
    Float64Array.from([2, 2, 3, 4]),
  ],
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  ...over,
});

describe('NCA difference test card', () => {
  it('defaults to a contrast with CE-FDH, the pooled scope, 1000 permutations and seed 123', () => {
    const d = t.defaults(ctx());
    expect(d).toMatchObject({
      type: 'contrast',
      ceilings: ['ce_fdh'],
      scope: 'pooled',
      permutations: 1000,
      seed: 123,
      seeds: 'nca5.1',
    });
    expect(t.summary!(d)).toBe('not set up yet');
  });

  it('reads saved options defensively', () => {
    expect(t.parseOptions(null)).toBeNull();
    const o = t.parseOptions({
      type: 'paired',
      x1: 'a',
      y1: 'y',
      x2: 'b',
      y2: 'y2',
      ceilings: ['c_lp', 'nonsense'],
      scope: 'theoretical',
      theoretical: [0, 5, 0, 5],
      permutations: 1e9,
      seed: null,
      levels: [1, 'x'],
    })!;
    expect(o.type).toBe('paired');
    expect(o.ceilings).toEqual(['c_lp']);
    expect(o.scope).toBe('theoretical');
    expect(o.theoretical).toEqual([0, 5, 0, 5]);
    expect(o.permutations).toBe(20000);
    expect(o.seed).toBeNull();
    expect(o.seeds).toBe('nca5.1');
    expect(t.parseOptions({ seeds: 'nca5.0' })!.seeds).toBe('nca5.0');
    expect(o.levels).toBeNull();
    const bad = t.parseOptions({ type: 'other', scope: 'x', theoretical: [1, 2], seed: 'abc' })!;
    expect(bad.type).toBe('contrast');
    expect(bad.scope).toBe('pooled');
    expect(bad.theoretical).toEqual([0, 1, 0, 1]);
    expect(bad.ceilings).toEqual(['ce_fdh']);
    expect(bad.seed).toBeNull();
  });

  it('blocks incomplete or contradictory set-ups', () => {
    const base = { ...t.defaults(ctx()), x1: 'a', x2: 'b', y1: 'y' };
    expect(t.blocked(base, ctx())).toBeNull();
    expect(t.blocked({ ...base, x2: '' }, ctx())).toMatch(/all the variables/);
    expect(t.blocked({ ...base, x2: 'a' }, ctx())).toMatch(/different column/);
    expect(t.blocked({ ...base, x2: 'zz' }, ctx())).toMatch(/Not in the data: zz/);
    expect(t.blocked({ ...base, ceilings: [] }, ctx())).toMatch(/ceiling/);
    expect(t.blocked({ ...base, scope: 'theoretical', theoretical: [1, 0, 0, 1] }, ctx())).toMatch(
      /X min < X max/,
    );
    expect(t.blocked(base, ctx({ data: null }))).toMatch(/raw data/);
    const ind = {
      ...t.defaults(ctx()),
      type: 'independent' as const,
      x1: 'a',
      y1: 'y',
      group: 'g',
    };
    expect(t.blocked(ind, ctx())).toMatch(/two different groups/);
    expect(t.blocked({ ...ind, levels: [1, 2] }, ctx())).toBeNull();
  });

  it('lists the group values and names the sides', () => {
    expect(distinctValues(data, 'g')).toEqual([1, 2]);
    expect(distinctValues(data, 'missing')).toEqual([]);
    const ind = {
      ...t.defaults(ctx()),
      type: 'independent' as const,
      x1: 'a',
      y1: 'y',
      group: 'g',
      levels: [1, 2] as [number, number],
    };
    expect(sideNames(ind)).toEqual(['g = 1', 'g = 2']);
    expect(sideNames({ ...t.defaults(ctx()), x1: 'a', x2: 'b' })).toEqual(['a', 'b']);
    expect(t.summary!(ind)).toBe('g = 1 vs g = 2 (independent) · CE-FDH · 1000 permutations');
  });

  it('sends only the columns of the chosen comparison', () => {
    const q = ncaDifferenceRequestOf({
      ...t.defaults(ctx()),
      type: 'independent',
      x1: 'a',
      x2: 'b',
      y1: 'y',
      y2: 'y2',
      group: 'g',
      levels: [1, 2],
      scope: 'normalized',
    });
    expect(q).toMatchObject({ type: 'independent', x1: 'a', y1: 'y', group: 'g', levels: [1, 2] });
    expect(q.x2).toBeUndefined();
    expect(q.y2).toBeUndefined();
    expect(q.scope).toBe('normalized');
    const th = ncaDifferenceRequestOf({
      ...t.defaults(ctx()),
      x1: 'a',
      x2: 'b',
      y1: 'y',
      scope: 'theoretical',
      theoretical: [0, 9, 0, 9],
    });
    expect(th.scope).toEqual([0, 9, 0, 9]);
    expect(th.group).toBeUndefined();
  });

  it('shows both effect sizes, their difference and p per ceiling', () => {
    const r: NcaDifferenceResult = {
      type: 'contrast',
      n1: 48,
      n2: 48,
      scope: [0, 1, 0, 1],
      permutations: 1000,
      seed: 123,
      seeds: 'nca5.0',
      ceilings: [
        { ceiling: 'ce_fdh', d1: 0.3066, d2: 0.3213, difference: 0.0147, p: 0.1329 },
        { ceiling: 'c_lp', d1: 0.1753, d2: 0.1788, difference: 0.0035, p: 1 },
      ],
      warnings: [],
    };
    const html = renderToStaticMarkup(
      <NcaDifferenceView
        r={r}
        options={{ ...t.defaults(ctx()), x1: 'Goodwill', x2: 'Competence' }}
      />,
    );
    expect(html).toContain('d (Goodwill)');
    expect(html).toContain('d (Competence)');
    expect(html).toContain('Difference (2 − 1)');
    expect(html).toContain('CE-FDH');
    expect(html).toContain('C-LP');
    expect(html).toContain('set.seed(123), drawn as NCA 5.0');
    expect(html).toContain('n = 48.');
  });
});
