// The Add-analysis dialog's organisation (catalog.ts): every analysis has exactly one goal, no place is stale, every
// analysis the question flow or the suggestions name exists, and the synonyms find analyses by the names users know.
import { describe, expect, it } from 'vitest';
import {
  allPicks,
  catalog,
  chooserStart,
  entryKey,
  GOALS,
  PLACE_KEYS,
  placeOf,
  repeatedStems,
  suggestionsFor,
} from './catalog';
import { ANALYSIS_TYPES } from './registry';
import { matchesSearch } from './search';
import { DEFAULT_SETTINGS } from '../model/project';
import type { AnalysisCtx } from './types';

const entries = catalog(ANALYSIS_TYPES);
const keys = new Set(entries.map((e) => e.key));

describe('the catalog of analyses', () => {
  it('gives every Add-menu entry a goal', () => {
    const missing: string[] = [];
    for (const t of ANALYSIS_TYPES.filter((x) => !x.frozen)) {
      for (const e of t.entries ?? [{ title: t.title }]) {
        if (!placeOf(t.id, e.title)) missing.push(entryKey(t.id, e.title));
      }
    }
    expect(missing).toEqual([]);
  });

  it('has no place for an analysis or entry that does not exist', () => {
    const typeIds = new Set(ANALYSIS_TYPES.map((t) => t.id));
    const stale = PLACE_KEYS.filter((key) => {
      const [id, title] = key.split('|');
      if (!typeIds.has(id)) return true;
      return title !== '*' && !keys.has(key);
    });
    expect(stale).toEqual([]);
  });

  it('puts something under every goal', () => {
    for (const g of GOALS)
      expect(
        entries.some((e) => e.goal === g.id),
        g.id,
      ).toBe(true);
  });

  it('marks the analyses that fit the canvas model as using it', () => {
    const local = entries.find((e) => e.key === entryKey('localfit', 'Local fit'))!;
    expect(local.tags).toContain('canvas');
  });

  it('finds analyses by the names users search for', () => {
    const find = (q: string) =>
      entries.filter((e) => matchesSearch(q, e.title, e.sub, e.keywords)).map((e) => e.title);
    expect(find('cronbach')).toContain('Scale reliability');
    expect(find('heritability')).toContain('Twin models (ACE, ADE)');
    expect(find('inter-rater')).toContain('Cohen’s kappa');
    expect(find('propensity')).toContain('Propensity score matching');
    expect(find('latent profile')).toContain('Mixture model');
    expect(find('mann whitney')).toContain('Independent-samples t-test');
  });
});

describe('the question flow', () => {
  const start = chooserStart(entries);

  it('starts with every goal', () => {
    expect(start.options.map((o) => o.label)).toEqual(GOALS.map((g) => g.title));
  });

  it('only recommends analyses that exist, each with a reason', () => {
    const picks = allPicks(start);
    expect(picks.length).toBeGreaterThan(80);
    expect(picks.filter((p) => !keys.has(p.key)).map((p) => p.key)).toEqual([]);
    expect(picks.every((p) => p.why.length > 0)).toBe(true);
  });

  it('leads from a goal to a choice (compare → two groups → the t-tests)', () => {
    const compare = start.options.find((o) => o.label === 'Compare groups or conditions')!;
    const means = compare.next!.options.find((o) => o.label.startsWith('Means'))!;
    const two = means.next!.options.find((o) => o.label === 'Two groups of different people')!;
    expect(two.picks!.map((p) => p.key)).toEqual([
      entryKey('ttest', 'Independent-samples t-test'),
      entryKey('bttest', 'Bayesian independent-samples t-test'),
    ]);
  });

  it('lists a goal’s analyses at once when it has no questions of its own', () => {
    const plan = start.options.find((o) => o.label === 'Plan a study')!;
    expect(plan.next).toBeUndefined();
    expect(plan.picks!.map((p) => p.key)).toContain(entryKey('pwr', 'Power (standard tests)'));
  });
});

describe('suggestions for the open data', () => {
  const ctx = (names: string[], missing = 0, extra: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
    data: { names, cols: names.map(() => new Float64Array([1, 2, 3])) },
    info: { fileName: 'd.csv', rows: 3, missingCells: missing, excluded: [] },
    settings: DEFAULT_SETTINGS,
    pls: null,
    projectName: 'p',
    ...extra,
  });

  it('suggests nothing without data', () => {
    expect(suggestionsFor({ ...ctx([]), data: null, info: null }, 0)).toEqual([]);
  });

  it('suggests a first look, missing data and growth from what the data show', () => {
    const s = suggestionsFor(ctx(['id', 'anx1', 'anx2', 'anx3', 'sex'], 4), 0);
    const got = s.map((x) => x.key);
    expect(got).toContain(entryKey('explore', 'Descriptives'));
    expect(got).toContain(entryKey('missingdata', 'Missing data'));
    expect(got).toContain(entryKey('growth', 'Latent growth curve'));
    expect(s.find((x) => x.key.startsWith('growth'))!.why).toMatch(/anx.*3 columns/);
    for (const k of got) expect(keys.has(k), k).toBe(true);
  });

  it('leaves out the first look once there are cards', () => {
    const got = suggestionsFor(ctx(['a', 'b']), 2).map((x) => x.key);
    expect(got).not.toContain(entryKey('explore', 'Descriptives'));
  });

  it('suggests model checks for a model on the canvas', () => {
    const model = { constructs: [{ id: 'c' }], paths: [], moderations: [] } as never;
    const cb = suggestionsFor(
      ctx(['a'], 0, { model, settings: { ...DEFAULT_SETTINGS, method: 'cbsem' } }),
      1,
    );
    expect(cb.map((x) => x.key)).toContain(entryKey('localfit', 'Local fit'));
    const pls = suggestionsFor(
      ctx(['a'], 0, { model, settings: { ...DEFAULT_SETTINGS, method: 'pls' } }),
      1,
    );
    expect(pls.map((x) => x.key)).toContain(entryKey('plspredict', 'PLSpredict'));
    for (const k of [...cb, ...pls].map((x) => x.key)) expect(keys.has(k), k).toBe(true);
  });

  it('recognises repeated measures by their numbered names', () => {
    expect(repeatedStems(['dep_1', 'dep_2', 'dep_3', 'age', 'x1', 'x2'])).toEqual(['dep']);
  });
});
