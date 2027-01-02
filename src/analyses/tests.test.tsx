// The basic-statistics cards: options survive a project file, bad values are
// replaced, and each card says what it still needs before it can run.
// (Their results against base R: src/rengine/tests.webr.test.ts.)

import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { ANALYSIS_TYPES } from './registry';
import {
  anovaAnalysis,
  BAYESREL_ITERATIONS,
  contingencyAnalysis,
  correlationAnalysis,
  freqTestAnalysis,
  manovaAnalysis,
  relInput,
  reliabilityAnalysis,
  rmAnovaAnalysis,
  ciText,
  manovaNote,
  ttestAnalysis,
} from './tests';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  AnovaResult,
  ContingencyResult,
  FreqTestResult,
  ReliabilityResult,
  RmAnovaResult,
} from '../rengine/tests';
import { manovaPackage, manovaRequest } from '../rengine/tests';
import type { AnalysisCtx } from './types';

const data = {
  names: ['y', 'x', 'g', 'h'],
  cols: [
    new Float64Array([1, 2, 3, 4]),
    new Float64Array([2, 3, 4, 6]),
    new Float64Array([1, 1, 2, 2]),
    new Float64Array([1, 2, 1, 2]),
  ],
  categories: { g: ['a', 'b'] },
};
const ctx = {
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
} as unknown as AnalysisCtx;

describe('basic-statistics cards', () => {
  it('are in the Add menu under Basic statistics, before regression', () => {
    const ids = ANALYSIS_TYPES.map((t) => t.id);
    for (const id of [
      'ttest',
      'anova',
      'rmanova',
      'manova',
      'correlation',
      'contingency',
      'freqtest',
      'reliability',
    ]) {
      expect(ids, id).toContain(id);
      expect(ANALYSIS_TYPES.find((t) => t.id === id)!.group).toBe('Basic statistics');
      expect(ids.indexOf(id)).toBeLessThan(ids.indexOf('regression'));
    }
  });
  it('parse their options from a file, replacing invalid values', () => {
    const t = ttestAnalysis.parseOptions({
      type: 'paired',
      pairs: [['y', 'x'], 'junk'],
      alternative: 'sideways',
      testValue: 'NaN',
      student: false,
      rank: true,
    })!;
    expect(t).toMatchObject({
      type: 'paired',
      pairs: [['y', 'x']],
      alternative: 'two.sided',
      testValue: 0,
      student: false,
      rank: true,
      welch: false,
    });
    expect(
      anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'], ssType: 'II' }),
    ).toMatchObject({ ssType: 'III', interactions: true });
    expect(rmAnovaAnalysis.parseOptions({ levels: ['y', 'x'], factorName: '' })).toMatchObject({
      factorName: 'condition',
    });
    expect(
      correlationAnalysis.parseOptions({ vars: ['y', 'x'], method: 'distance' }),
    ).toMatchObject({ method: 'pearson', deletion: 'pairwise' });
    expect(
      freqTestAnalysis.parseOptions({
        type: 'multinomial',
        variable: 'g',
        proportions: [1, -1, 'x', 2],
        testValue: 2,
      }),
    ).toMatchObject({ proportions: [1, 2], testValue: 0.5 });
    expect(reliabilityAnalysis.parseOptions({ type: 'cronbach', vars: ['y', 'x'] })).toEqual({
      type: 'scale',
      vars: ['y', 'x'],
    });
    for (const a of [
      ttestAnalysis,
      anovaAnalysis,
      rmAnovaAnalysis,
      manovaAnalysis,
      correlationAnalysis,
      contingencyAnalysis,
      freqTestAnalysis,
      reliabilityAnalysis,
    ]) {
      expect(a.parseOptions(null), a.id).toBeNull();
      expect(a.parseOptions(a.defaults(ctx)), a.id).toEqual(a.defaults(ctx));
    }
  });
  it('say what they still need, and run when complete', () => {
    const tt = ttestAnalysis.defaults(ctx);
    expect(ttestAnalysis.blocked(tt, ctx)).toMatch(/at least one variable/);
    expect(ttestAnalysis.blocked({ ...tt, vars: ['y'] }, ctx)).toMatch(/grouping variable/);
    expect(ttestAnalysis.blocked({ ...tt, vars: ['y'], group: 'g' }, ctx)).toBeNull();
    expect(ttestAnalysis.blocked({ ...tt, type: 'paired', pairs: [['y', 'y']] }, ctx)).toMatch(
      /two different/,
    );
    expect(
      ttestAnalysis.blocked(
        { ...tt, vars: ['y'], group: 'g', student: false, welch: false, rank: false },
        ctx,
      ),
    ).toMatch(/at least one test/);
    expect(anovaAnalysis.blocked({ ...anovaAnalysis.defaults(ctx), dependent: 'y' }, ctx)).toMatch(
      /factor/,
    );
    expect(
      anovaAnalysis.blocked(
        { ...anovaAnalysis.defaults(ctx), dependent: 'y', factors: ['g'], covariates: ['x'] },
        ctx,
      ),
    ).toBeNull();
    expect(
      rmAnovaAnalysis.blocked({ levels: ['y', 'x'], factorName: '1bad', between: '' }, ctx),
    ).toMatch(/start with a letter/);
    expect(
      rmAnovaAnalysis.blocked({ levels: ['y', 'x'], factorName: 'time', between: 'g' }, ctx),
    ).toBeNull();
    expect(
      manovaAnalysis.blocked({ dependents: ['y'], factors: ['g'], interactions: true }, ctx),
    ).toMatch(/two dependent/);
    expect(
      correlationAnalysis.blocked(
        { ...correlationAnalysis.defaults(ctx), vars: ['y', 'gone'] },
        ctx,
      ),
    ).toMatch(/gone/);
    expect(
      contingencyAnalysis.blocked({ rows: 'g', columns: 'g', counts: '', effectSizes: false }, ctx),
    ).toMatch(/two different/);
    expect(
      freqTestAnalysis.blocked({ ...freqTestAnalysis.defaults(ctx), variable: 'g' }, ctx),
    ).toBeNull();
    expect(reliabilityAnalysis.blocked({ type: 'kappa', vars: ['y', 'x', 'h'] }, ctx)).toMatch(
      /exactly two/,
    );
    expect(reliabilityAnalysis.blocked({ type: 'scale', vars: ['y'] }, ctx)).toMatch(
      /at least two/,
    );
    expect(reliabilityAnalysis.blocked({ type: 'icc', vars: ['y', 'x', 'h'] }, ctx)).toBeNull();
  });
  it('change their fingerprint with the options that change the result', () => {
    const o = { ...correlationAnalysis.defaults(ctx), vars: ['y', 'x'] };
    expect(correlationAnalysis.fingerprint(o, ctx)).not.toBe(
      correlationAnalysis.fingerprint({ ...o, method: 'kendall' }, ctx),
    );
    expect(correlationAnalysis.fingerprint(o, ctx)).not.toBe(
      correlationAnalysis.fingerprint(o, {
        ...ctx,
        settings: { ...DEFAULT_SETTINGS, confidence: 0.9 },
      }),
    );
  });
  it('Kruskal–Wallis’s exact p: parsed, and fingerprinted only with one factor and no covariates', () => {
    const base = anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'] })!;
    expect(base.kruskalExact).toBeUndefined();
    const o = anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'], kruskalExact: true })!;
    expect(o.kruskalExact).toBe(true);
    const fp = (x: typeof o) => anovaAnalysis.fingerprint(x, ctx);
    expect(fp(o)).not.toBe(fp(base));
    const two = { ...base, factors: ['g', 'h'] };
    expect(fp({ ...two, kruskalExact: true })).toBe(fp(two));
    const withCov = { ...base, covariates: ['x'] };
    expect(fp({ ...withCov, kruskalExact: true })).toBe(fp(withCov));
  });
  it('the Jonckheere–Terpstra direction: parsed, fingerprinted and sent only with one factor and no covariates', () => {
    const base = anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'] })!;
    expect(base.jonckheere).toBeUndefined();
    const o = anovaAnalysis.parseOptions({
      dependent: 'y',
      factors: ['g'],
      jonckheere: 'decreasing',
    })!;
    expect(o.jonckheere).toBe('decreasing');
    expect(
      anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'], jonckheere: 'up' })!.jonckheere,
    ).toBeUndefined();
    const fp = (x: typeof o) => anovaAnalysis.fingerprint(x, ctx);
    expect(fp(o)).not.toBe(fp(base));
    expect(fp(o)).not.toBe(fp({ ...o, jonckheere: 'increasing' }));
    const two = { ...base, factors: ['g', 'h'] };
    expect(fp({ ...two, jonckheere: 'increasing' })).toBe(fp(two));
  });
  it('Page’s direction: parsed, fingerprinted and sent only with one within factor and no between factor', () => {
    const base = rmAnovaAnalysis.parseOptions({
      levels: ['y', 'x'],
      factorName: 'f',
      between: '',
    })!;
    expect(base.page).toBeUndefined();
    const o: typeof base = { ...base, page: 'increasing' };
    expect(
      rmAnovaAnalysis.parseOptions({
        levels: ['y', 'x'],
        factorName: 'f',
        between: '',
        page: 'up',
      })!.page,
    ).toBeUndefined();
    expect(
      rmAnovaAnalysis.parseOptions({
        levels: ['y', 'x'],
        factorName: 'f',
        between: '',
        page: 'decreasing',
      })!.page,
    ).toBe('decreasing');
    const fp = (x: typeof base) => rmAnovaAnalysis.fingerprint(x, ctx);
    expect(fp(o)).not.toBe(fp(base));
    const withBetween = { ...base, between: 'g' };
    expect(fp({ ...withBetween, page: 'increasing' })).toBe(fp(withBetween));
  });
  it('Levene’s centre: parsed, fingerprinted only when mean-centred (t-test: independent samples only)', () => {
    const t = ttestAnalysis.parseOptions({ type: 'independent', vars: ['y'], group: 'g' })!;
    expect(t.leveneCenter).toBeUndefined();
    const tm = ttestAnalysis.parseOptions({
      type: 'independent',
      vars: ['y'],
      group: 'g',
      leveneCenter: 'mean',
    })!;
    expect(tm.leveneCenter).toBe('mean');
    expect(
      ttestAnalysis.parseOptions({ type: 'independent', vars: ['y'], leveneCenter: 'x' })!
        .leveneCenter,
    ).toBeUndefined();
    const tfp = (x: typeof t) => ttestAnalysis.fingerprint(x, ctx);
    expect(tfp(tm)).not.toBe(tfp(t));
    // The default written out changes nothing; a one-sample test has no Levene test.
    expect(tfp({ ...t, leveneCenter: 'median' })).toBe(tfp(t));
    const one = { ...t, type: 'one' as const };
    expect(tfp({ ...one, leveneCenter: 'mean' })).toBe(tfp(one));
    const a = anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'] })!;
    const am = anovaAnalysis.parseOptions({
      dependent: 'y',
      factors: ['g'],
      leveneCenter: 'mean',
    })!;
    expect([a.leveneCenter, am.leveneCenter]).toEqual([undefined, 'mean']);
    const afp = (x: typeof a) => anovaAnalysis.fingerprint(x, ctx);
    expect(afp(am)).not.toBe(afp(a));
    expect(afp({ ...a, leveneCenter: 'median' })).toBe(afp(a));
  });
  it('the rank test’s p-value and Hodges–Lehmann options: parsed, fingerprinted only with the rank test', () => {
    const base = ttestAnalysis.parseOptions({ type: 'one', vars: ['y'], rank: true })!;
    expect(base.rankP).toBeUndefined();
    const o = ttestAnalysis.parseOptions({
      type: 'one',
      vars: ['y'],
      rank: true,
      rankP: 'exact',
      rankCi: true,
    })!;
    expect([o.rankP, o.rankCi]).toEqual(['exact', true]);
    expect(ttestAnalysis.parseOptions({ type: 'one', vars: ['y'], rankP: 'bogus' })!.rankP).toBe(
      undefined,
    );
    const fp = (x: typeof o) => ttestAnalysis.fingerprint(x, ctx);
    expect(fp(o)).not.toBe(fp(base));
    expect(fp({ ...base, rankP: 'normal' })).not.toBe(fp({ ...base, rankP: 'exact' }));
    // The default written out changes nothing; without the rank test the options are ignored.
    expect(fp({ ...base, rankP: 'corrected' })).toBe(fp(base));
    const noRank = { ...base, rank: false };
    expect(fp({ ...noRank, rankP: 'exact', rankCi: true })).toBe(fp(noRank));
  });
  it('the binomial test’s z and interval options: parsed, in the fingerprint only when not the defaults', () => {
    const base = freqTestAnalysis.parseOptions({ type: 'binomial', variable: 'g' })!;
    expect(base.binomTest).toBeUndefined();
    expect(base.binomInterval).toBeUndefined();
    const o = freqTestAnalysis.parseOptions({
      type: 'binomial',
      variable: 'g',
      binomTest: 'z',
      binomInterval: 'wilson',
    })!;
    expect([o.binomTest, o.binomInterval]).toEqual(['z', 'wilson']);
    expect(
      freqTestAnalysis.parseOptions({ type: 'binomial', variable: 'g', binomInterval: 'bogus' })!
        .binomInterval,
    ).toBeUndefined();
    const fp = (x: typeof o) => freqTestAnalysis.fingerprint(x, ctx);
    expect(fp(o)).not.toBe(fp(base));
    // clipping: kept only for Agresti–Coull and Laplace–Wald, and only then in the fingerprint
    const clip = (i: string) =>
      freqTestAnalysis.parseOptions({
        type: 'binomial',
        variable: 'g',
        binomInterval: i,
        binomClip: true,
      })!;
    expect(clip('wald').binomClip).toBe(true);
    expect(clip('wilson').binomClip).toBeUndefined();
    const wald = freqTestAnalysis.parseOptions({
      type: 'binomial',
      variable: 'g',
      binomInterval: 'wald',
    })!;
    expect(fp(clip('wald'))).not.toBe(fp(wald));
    expect(fp({ ...o, binomClip: true })).toBe(fp(o));
    expect(fp({ ...base, binomInterval: 'agresti' })).not.toBe(
      fp({ ...base, binomInterval: 'wald' }),
    );
    // The defaults written out change nothing (earlier cards stay current).
    expect(fp({ ...base, binomTest: 'exact', binomInterval: 'clopper' })).toBe(fp(base));
    // The multinomial test ignores them.
    const m = { ...base, type: 'multinomial' as const };
    expect(fp({ ...m, binomTest: 'z' })).toBe(fp(m));
  });
  it('Spearman’s z approximation: parsed, sent only for Spearman, and in the fingerprint', () => {
    const o = correlationAnalysis.parseOptions({
      vars: ['y', 'x'],
      method: 'spearman',
      spearmanZ: true,
    })!;
    expect(o.spearmanZ).toBe(true);
    expect(
      correlationAnalysis.parseOptions({ vars: ['y', 'x'], spearmanZ: 'yes' })!.spearmanZ,
    ).toBe(undefined);
    const { spearmanZ: _z, ...plain } = o;
    expect(correlationAnalysis.fingerprint(o, ctx)).not.toBe(
      correlationAnalysis.fingerprint(plain, ctx),
    );
    // Kendall ignores it: same fingerprint with or without.
    const k = { ...o, method: 'kendall' as const };
    const { spearmanZ: _k, ...kPlain } = k;
    expect(correlationAnalysis.fingerprint(k, ctx)).toBe(
      correlationAnalysis.fingerprint(kPlain, ctx),
    );
  });
});

describe('Bayesian scale reliability (Bayesrel)', () => {
  const t = reliabilityAnalysis;
  const o = { type: 'scale' as const, vars: ['y', 'x', 'h'], bayes: true as const };

  it('keeps the options from a project file only when valid', () => {
    expect(t.parseOptions({ ...o, bayesGlb: true, iterations: 2000 })).toEqual({
      ...o,
      bayesGlb: true,
      iterations: 2000,
    });
    expect(t.parseOptions({ ...o, iterations: 5 })!.iterations).toBe(100);
    expect(t.parseOptions({ ...o, iterations: '2000' })!.iterations).toBe(BAYESREL_ITERATIONS);
    const plain = t.parseOptions({ type: 'scale', vars: ['y', 'x'], bayes: 'yes', bayesGlb: 1 })!;
    expect(['bayes', 'bayesGlb', 'iterations'].filter((k) => k in plain)).toEqual([]);
  });

  it('sends the seed of the settings and the iterations with the scale analysis only', () => {
    expect(relInput(o, { settings: { ...DEFAULT_SETTINGS, seed: 7 } })).toMatchObject({
      bayes: true,
      iterations: 1000,
      seed: 7,
    });
    expect('bayesGlb' in relInput(o, ctx)).toBe(false);
    expect(relInput({ ...o, bayesGlb: true }, ctx)).toMatchObject({ bayesGlb: true });
    const icc = relInput({ ...o, type: 'icc' }, ctx);
    expect(['bayes', 'seed', 'iterations'].filter((k) => k in icc)).toEqual([]);
  });

  it('computes the glb exactly on new cards; saved cards without the choice keep psych’s estimate', () => {
    expect(t.defaults(ctx)).toMatchObject({ type: 'scale', glbMethod: 'exact' });
    const saved = t.parseOptions({ type: 'scale', vars: ['y', 'x', 'h'] })!;
    expect('glbMethod' in saved).toBe(false);
    expect(t.parseOptions({ ...saved, glbMethod: 'exact' })).toMatchObject({ glbMethod: 'exact' });
    expect('glbMethod' in t.parseOptions({ ...saved, glbMethod: 'nonsense' })!).toBe(false);
    // psych's estimate chosen explicitly (a new card's default is exact): kept, and sent as the default (none)
    expect(t.parseOptions({ ...saved, glbMethod: 'fa' })).toMatchObject({ glbMethod: 'fa' });
    expect('glbMethod' in relInput({ ...saved, glbMethod: 'fa' }, ctx)).toBe(false);
    expect(t.fingerprint({ ...saved, glbMethod: 'fa' }, ctx)).toBe(t.fingerprint(saved, ctx));
    // the request carries the choice for the scale analysis only, and only when exact
    expect(relInput({ ...saved, glbMethod: 'exact' }, ctx)).toMatchObject({ glbMethod: 'exact' });
    expect('glbMethod' in relInput(saved, ctx)).toBe(false);
    expect('glbMethod' in relInput({ ...saved, type: 'icc', glbMethod: 'exact' }, ctx)).toBe(false);
    // a saved card's fingerprint is unchanged; choosing the exact glb makes it stale
    const f = t.fingerprint(saved, ctx);
    expect(t.fingerprint({ ...saved, glbMethod: 'exact' }, ctx)).not.toBe(f);
  });

  it('needs three items, and a new seed or more iterations make the result stale', () => {
    expect(t.blocked({ ...o, vars: ['y', 'x'] }, ctx)).toMatch(/at least three items/);
    expect(t.blocked(o, ctx)).toBeNull();
    const f = t.fingerprint(o, ctx);
    expect(t.fingerprint(o, { ...ctx, settings: { ...DEFAULT_SETTINGS, seed: 99 } })).not.toBe(f);
    expect(t.fingerprint({ ...o, iterations: 2000 }, ctx)).not.toBe(f);
    expect(t.fingerprint({ ...o, bayesGlb: true }, ctx)).not.toBe(f);
    // Without the Bayesian estimates the seed does not matter.
    const plain = { type: 'scale' as const, vars: ['y', 'x', 'h'] };
    expect(t.fingerprint(plain, { ...ctx, settings: { ...DEFAULT_SETTINGS, seed: 99 } })).toBe(
      t.fingerprint(plain, ctx),
    );
  });

  it('shows the posterior means, credible intervals and convergence with the source', () => {
    const result = {
      type: 'scale',
      vars: ['y', 'x', 'h'],
      n: 78,
      confidence: 0.95,
      alpha: 0.8,
      items: [],
      bayes: {
        estimates: [
          { estimate: 'alpha', mean: 0.786, low: 0.714, high: 0.857, rhat: 1.0001, ess: 2800 },
          { estimate: 'omega', mean: 0.774, low: 0.696, high: 0.852, rhat: 1.05, ess: 300 },
        ],
        interval: 0.95,
        iterations: 1000,
        burnin: 50,
        chains: 3,
        seed: 1,
        version: '0.8.0',
      },
      warnings: [],
      engine: { package: 'psych', version: '2.6.9' },
    } as unknown as ReliabilityResult;
    const html = renderToStaticMarkup(<t.View result={result} options={o} current />);
    expect(html).toContain('Bayesian reliability (posterior)');
    expect(html).toContain('95% credible interval');
    expect(html).toContain('McDonald’s ω (one factor)');
    expect(html).toContain('Bayesrel 0.8.0 (strel): 3 chains of 1,000 iterations');
    expect(html).toContain('Multivariate Behavioral Research, 57(4)');
    expect(html).toMatch(/class="num bad"[^>]*>1\.050/);
  });
});

describe('effect sizes and equivalence tests of the basic cards', () => {
  it('are off in projects from before them, on for new cards, and keep their fingerprint when off', () => {
    const old = ttestAnalysis.parseOptions({ type: 'independent', vars: ['y'], group: 'g' })!;
    expect(old.effectSizes).toBe(false);
    expect(old.tost).toBe(false);
    expect(ttestAnalysis.defaults(ctx).effectSizes).toBe(true);
    expect(anovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'] })!.effectSizes).toBe(false);
    expect(anovaAnalysis.defaults(ctx).effectSizes).toBe(true);
    expect(contingencyAnalysis.parseOptions({ rows: 'g', columns: 'h' })!.effectSizes).toBe(false);
    expect(contingencyAnalysis.defaults(ctx).effectSizes).toBe(true);
    const cor = correlationAnalysis.parseOptions({ vars: ['y', 'x'] })!;
    expect(cor.tost).toBeUndefined();
    // (an option that is off adds nothing to the fingerprint: old cards stay current)
    const t = { ...old, tostLow: -9 };
    expect(ttestAnalysis.fingerprint(t, ctx)).toBe(ttestAnalysis.fingerprint(old, ctx));
    expect(ttestAnalysis.fingerprint({ ...old, effectSizes: true }, ctx)).not.toBe(
      ttestAnalysis.fingerprint(old, ctx),
    );
  });
  it('validate equivalence bounds from a file and say when they are unusable', () => {
    const o = ttestAnalysis.parseOptions({
      type: 'one',
      vars: ['y'],
      tost: true,
      tostLow: 'x',
      tostHigh: Infinity,
      tostUnits: 'cohen',
    })!;
    expect([o.tost, o.tostLow, o.tostHigh, o.tostUnits]).toEqual([true, -0.5, 0.5, 'smd']);
    expect(ttestAnalysis.blocked({ ...o, tostLow: 1, tostHigh: 1 }, ctx)).toMatch(
      /lower equivalence bound/,
    );
    expect(ttestAnalysis.blocked(o, ctx)).toBeNull();
    const c = correlationAnalysis.parseOptions({ vars: ['y', 'x'], tost: true, tostBound: 7 })!;
    expect(c.tostBound).toBe(0.99);
    expect(correlationAnalysis.summary(c)).toMatch(/TOST/);
    expect(correlationAnalysis.summary({ ...c, method: 'polychoric' })).not.toMatch(/TOST/);
  });
  it('show the effect sizes with their intervals, open ends of one-sided ones as infinity', () => {
    const row = {
      label: 'y',
      variables: ['y'],
      student: { stat: 2, df: 10, p: 0.07, ciLow: -0.1, ciHigh: 1 },
      welch: null,
      rank: null,
      d: 0.5,
      levene: null,
      shapiro: [null],
      descriptives: [{ n: 11, mean: 1, sd: 1, se: 0.3, median: 1 }],
      effects: [
        { id: 'd', est: 0.5, ciLow: 0.1, ciHigh: Infinity },
        { id: 'g', est: 0.48, ciLow: 0.09, ciHigh: Infinity },
      ],
      tost: {
        lower: { t: 3, df: 10, p: 0.01 },
        upper: { t: -2.5, df: 10, p: 0.02 },
        p: 0.02,
        low: -1,
        high: 1,
        lowSmd: -1,
        highSmd: 1,
        raw: { label: 'Raw', est: 0.2, ciLow: -0.3, ciHigh: 0.7 },
        smd: { label: 'Hedges’s g', est: 0.19, ciLow: -0.3, ciHigh: 0.6 },
        level: 0.9,
      },
    };
    const html = renderToStaticMarkup(
      <ttestAnalysis.View
        result={{
          type: 'one',
          alternative: 'greater',
          testValue: 0,
          confidence: 0.95,
          groups: null,
          rows: [row],
          warnings: [],
          engine: { package: 'stats', version: '4.6.2' },
        }}
        options={ttestAnalysis.defaults(ctx)}
        current
      />,
    );
    expect(html).toContain('Effect sizes');
    expect(html).toContain('[0.100, ∞]');
    expect(html).toContain('One-sided intervals (greater)');
    expect(html).toContain('Equivalence test (TOST)');
    expect(html).toContain('equivalent');
  });
  it('show ANOVA effect sizes by term and Kruskal–Wallis ε²', () => {
    const e = { est: 0.2, ciLow: 0.05, ciHigh: 0.4 };
    const html = renderToStaticMarkup(
      <anovaAnalysis.View
        result={{
          dependent: 'y',
          factors: ['g'],
          covariates: [],
          ssType: 'III',
          formula: 'y ~ g',
          table: [
            {
              term: 'g',
              ss: 1,
              df: 1,
              ms: 1,
              f: 4,
              p: 0.1,
              eta2: 0.2,
              partialEta2: 0.2,
              omega2: 0.1,
            },
          ],
          residual: { ss: 4, df: 2, ms: 2 },
          n: 4,
          levene: { stat: 1, df1: 1, df2: 2, p: 0.4 },
          shapiro: null,
          welch: null,
          kruskal: { stat: 2, df: 1, p: 0.15 },
          tukey: null,
          cells: [],
          effects: [{ term: 'g', eta2: e, partialEta2: e, omega2: e, partialOmega2: e }],
          epsilon2: { id: 'epsilon2', est: 0.3, ciLow: 0.1, ciHigh: 0.6 },
          warnings: [],
          engine: { package: 'stats', version: '4.6.2' },
          confidence: 0.95,
        }}
        options={anovaAnalysis.defaults(ctx)}
        current
      />,
    );
    expect(html).toContain('Partial ω²');
    expect(html).toContain('0.200 [0.050, 0.400]');
    expect(html).toContain('Rank ε²');
    expect(html).toContain('type III sums of squares η² and ω² divide');
  });
});

describe('agreement of several raters (irr)', () => {
  const t = reliabilityAnalysis;
  const o = { type: 'kripp' as const, vars: ['y', 'x', 'g'] };

  it('keeps Krippendorff’s options from a project file only when valid and not the default', () => {
    expect(t.parseOptions({ ...o, krippLevel: 'interval', bootstrap: 500 })).toEqual({
      ...o,
      krippLevel: 'interval',
      bootstrap: 500,
    });
    expect(t.parseOptions({ ...o, krippLevel: 'nominal' })).toEqual(o);
    expect(t.parseOptions({ ...o, krippLevel: 'cardinal' })).toEqual(o);
    expect(t.parseOptions({ ...o, bootstrap: 1e9 })!.bootstrap).toBe(20000);
    expect(t.parseOptions({ type: 'fleiss', vars: ['y', 'x'] })!.type).toBe('fleiss');
    expect(t.parseOptions({ type: 'kendallw', vars: ['y', 'x'] })!.type).toBe('kendallw');
  });

  it('sends the level, the bootstrap samples and the seed with Krippendorff’s alpha only', () => {
    const settings = { ...DEFAULT_SETTINGS, seed: 7 };
    expect(relInput({ ...o, krippLevel: 'ordinal' }, { settings })).toMatchObject({
      krippLevel: 'ordinal',
      bootstrap: 1000,
      seed: 7,
    });
    const fleiss = relInput({ ...o, type: 'fleiss', bootstrap: 200 }, { settings });
    expect(['krippLevel', 'bootstrap', 'seed'].filter((k) => k in fleiss)).toEqual([]);
  });

  it('refuses 1 to 99 bootstrap samples; the seed matters only with a bootstrap', () => {
    expect(t.blocked({ ...o, bootstrap: 50 }, ctx)).toMatch(/at least 100/);
    expect(t.blocked({ ...o, bootstrap: 0 }, ctx)).toBeNull();
    const seeded = { ...ctx, settings: { ...DEFAULT_SETTINGS, seed: 99 } };
    expect(t.fingerprint(o, seeded)).not.toBe(t.fingerprint(o, ctx));
    const none = { ...o, bootstrap: 0 };
    expect(t.fingerprint(none, seeded)).toBe(t.fingerprint(none, ctx));
    expect(t.fingerprint({ ...o, krippLevel: 'ratio' }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });

  it('shows Fleiss’, Krippendorff’s and Kendall’s tables', () => {
    const base = { vars: ['y', 'x'], n: 30, raters: 2, confidence: 0.95, warnings: [] };
    const engine = { package: 'irr', version: '0.85' };
    const view = (r: object) =>
      renderToStaticMarkup(
        <t.View
          result={{ ...base, engine, ...r } as unknown as ReliabilityResult}
          options={o}
          current
        />,
      );
    const fleiss = view({
      type: 'fleiss',
      fleiss: { kappa: 0.43, z: 17.6, p: 0, exact: 0.442 },
      fleissCategories: [{ category: 'Neurosis', kappa: 0.471, z: 9.99, p: 0 }],
    });
    expect(fleiss).toContain('Conger’s exact κ');
    expect(fleiss).toContain('Neurosis');
    const kripp = view({
      type: 'kripp',
      kripp: {
        alpha: 0.815,
        level: 'ordinal',
        pairable: 40,
        bootstrap: 1000,
        seed: 1,
        ciLow: 0.48,
        ciHigh: 1,
        below667: 0.16,
        below800: 0.45,
      },
    });
    expect(kripp).toContain('Krippendorff’s alpha (ordinal)');
    expect(kripp).toContain('1,000 bootstrap samples of the subjects, seed 1');
    expect(kripp).toContain('[0.480, 1.000]');
    const kendall = view({
      type: 'kendallw',
      kendall: [
        { corrected: false, w: 0.5, chisq: 28.6, df: 19, p: 0.07 },
        { corrected: true, w: 0.54, chisq: 30.8, df: 19, p: 0.04 },
      ],
    });
    expect(kendall).toContain('W, corrected for ties');
  });
});

describe('Bland–Altman limits (1.96 or 2 SD)', () => {
  const t = reliabilityAnalysis;
  const o = { type: 'blandaltman' as const, vars: ['y', 'x'] };

  it('keeps 2 SD only when chosen, and sends it with Bland–Altman only', () => {
    expect(t.parseOptions({ ...o, limitMultiplier: 2 })).toEqual({ ...o, limitMultiplier: 2 });
    expect(t.parseOptions({ ...o, limitMultiplier: 1.96 })).toEqual(o);
    expect(t.parseOptions({ ...o, limitMultiplier: 3 })).toEqual(o);
    expect(relInput({ ...o, limitMultiplier: 2 }, ctx)).toMatchObject({ limitMultiplier: 2 });
    expect('limitMultiplier' in relInput({ ...o, type: 'kappa', limitMultiplier: 2 }, ctx)).toBe(
      false,
    );
    expect(t.fingerprint({ ...o, limitMultiplier: 2 }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });
});

describe('Gwet’s AC1 / AC2 (irrCAC)', () => {
  const t = reliabilityAnalysis;
  const o = { type: 'gwet' as const, vars: ['y', 'x', 'g'] };

  it('keeps the weights only when valid and not unweighted, and sends them with Gwet only', () => {
    expect(t.parseOptions({ ...o, gwetWeights: 'quadratic' })).toEqual({
      ...o,
      gwetWeights: 'quadratic',
    });
    expect(t.parseOptions({ ...o, gwetWeights: 'unweighted' })).toEqual(o);
    expect(t.parseOptions({ ...o, gwetWeights: 'cubic' })).toEqual(o);
    expect(relInput({ ...o, gwetWeights: 'linear' }, ctx)).toMatchObject({ gwetWeights: 'linear' });
    const kripp = relInput({ ...o, type: 'kripp', gwetWeights: 'linear' }, ctx);
    expect('gwetWeights' in kripp).toBe(false);
    expect(t.fingerprint({ ...o, gwetWeights: 'linear' }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });

  it('shows the coefficient, its standard error and the agreement', () => {
    const result = {
      type: 'gwet',
      vars: ['y', 'x'],
      n: 12,
      raters: 4,
      confidence: 0.95,
      gwet: {
        name: 'AC2',
        weights: 'quadratic',
        value: 0.914,
        pa: 0.975,
        pe: 0.714,
        se: 0.10396,
        ciLow: 0.685,
        ciHigh: 1,
        p: 1e-6,
        ratings: 41,
      },
      warnings: [],
      engine: { package: 'irrCAC', version: '1.4' },
    } as unknown as ReliabilityResult;
    const html = renderToStaticMarkup(<t.View result={result} options={o} current />);
    expect(html).toContain('Gwet’s AC2 (quadratic): 4 raters, 12 subjects');
    expect(html).toContain('Chance agreement');
    expect(html).toContain('p (one-sided)');
  });
});

describe('paired contingency tables (McNemar, Bowker)', () => {
  const t = contingencyAnalysis;
  const o = { rows: 'g', columns: 'h', counts: '', effectSizes: false };

  it('keeps `paired` only when true, and it makes the result stale', () => {
    expect(t.parseOptions({ ...o, paired: true })).toEqual({ ...o, paired: true });
    expect(t.parseOptions({ ...o, paired: 'yes' })).toEqual(o);
    expect(t.fingerprint({ ...o, paired: true }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });

  it('shows McNemar’s tests for 2 × 2 and Bowker’s for larger tables', () => {
    const base = {
      rows: 'g',
      columns: 'h',
      rowLevels: ['a', 'b'],
      colLevels: ['a', 'b'],
      counts: [
        [794, 150],
        [86, 570],
      ],
      expected: [
        [500, 400],
        [400, 300],
      ],
      n: 1600,
      chisq: { stat: 1, df: 1, p: 0.3 },
      yates: null,
      likelihoodRatio: { stat: 1, df: 1, p: 0.3 },
      fisher: null,
      cramerV: 0.1,
      phi: null,
      oddsRatio: null,
      confidence: 0.95,
      warnings: [],
      engine: { package: 'stats', version: '4.6.2' },
    };
    const paired = {
      levels: ['a', 'b'],
      counts: base.counts,
      mcnemar: { stat: 17.36, df: 1, p: 3e-5 },
      mcnemarCorrected: { stat: 16.82, df: 1, p: 4e-5 },
      exact: { p: 3.7e-5, b: 150, c: 86 },
      bowker: null,
    };
    const view = (p: object) =>
      renderToStaticMarkup(
        <t.View
          result={{ ...base, paired: p } as unknown as ContingencyResult}
          options={o}
          current
        />,
      );
    const two = view(paired);
    expect(two).toContain('McNemar χ², continuity correction');
    expect(two).toContain('the 150 subjects who moved one way against the 86');
    const three = view({
      ...paired,
      mcnemar: null,
      mcnemarCorrected: null,
      exact: null,
      bowker: { stat: 3, df: 2, p: 0.22 },
    });
    expect(three).toContain('Bowker’s test of symmetry');
    expect(three).not.toContain('McNemar');
  });
});

describe('Cochran’s Q', () => {
  const t = freqTestAnalysis;
  const o = { ...t.defaults(ctx), type: 'cochran' as const, vars: ['y', 'x', 'h'] };

  it('keeps the measures and the adjustment from a project file, and needs two measures', () => {
    expect(t.parseOptions({ ...o, adjust: 'BH' })).toMatchObject({ vars: o.vars, adjust: 'BH' });
    expect('adjust' in t.parseOptions({ ...o, adjust: 'sidak' })!).toBe(false);
    expect(t.blocked({ ...o, vars: ['y'] }, ctx)).toMatch(/at least two binary measures/);
    expect(t.blocked(o, ctx)).toBeNull();
    expect(t.fingerprint({ ...o, adjust: 'bonferroni' }, ctx)).not.toBe(t.fingerprint(o, ctx));
    expect(t.cardTitle!(o)).toBe('Cochran’s Q: y, x, h');
  });

  it('shows the shares, Q and the pairs with the adjustment named', () => {
    const result = {
      type: 'cochran',
      variable: '',
      levels: [],
      counts: [],
      n: 15,
      alternative: 'two.sided',
      confidence: 0.95,
      binomial: null,
      testValue: null,
      multinomial: null,
      vars: ['y', 'x'],
      success: 'yes',
      proportions: [0.8, 0.4],
      cochran: { stat: 8.6, df: 1, p: 0.01 },
      posthoc: [
        {
          comparison: 'y - x',
          b: 6,
          c: 0,
          chisq: 4.17,
          p: 0.04,
          pAdjusted: 0.04,
          pExact: 0.03,
          pExactAdjusted: 0.03,
        },
      ],
      adjust: 'BH',
      warnings: [],
      engine: { package: 'stats', version: '4.6.2' },
    } as unknown as FreqTestResult;
    const html = renderToStaticMarkup(<t.View result={result} options={o} current />);
    expect(html).toContain('Share of “yes”');
    expect(html).toContain('Cochran’s Q test');
    expect(html).toContain('Benjamini–Hochberg');
  });
});

describe('Dunn’s test after Kruskal–Wallis', () => {
  const t = anovaAnalysis;
  const o = { ...t.defaults(ctx), dependent: 'y', factors: ['g'] };

  it('keeps the adjustment only when it is not Holm, and it makes the result stale', () => {
    expect(t.parseOptions({ ...o, adjust: 'bonferroni' })).toMatchObject({ adjust: 'bonferroni' });
    expect('adjust' in t.parseOptions({ ...o, adjust: 'holm' })!).toBe(false);
    expect('adjust' in t.parseOptions({ ...o, adjust: 'none' })!).toBe(false);
    expect(t.fingerprint({ ...o, adjust: 'BH' }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });

  it('shows Dunn’s comparisons with the adjustment named', () => {
    const result = {
      dependent: 'y',
      factors: ['g'],
      covariates: [],
      ssType: 'III',
      formula: 'y ~ g',
      table: [],
      residual: { ss: 1, df: 2, ms: 0.5 },
      n: 4,
      levene: { stat: 1, df1: 1, df2: 2, p: 0.4 },
      shapiro: null,
      welch: null,
      kruskal: null,
      tukey: null,
      dunn: [{ comparison: 'a - b', z: -1.2, p: 0.23, pAdjusted: 0.46 }],
      adjust: 'bonferroni',
      cells: [],
      warnings: [],
      engine: { package: 'stats', version: '4.6.2' },
    } as unknown as AnovaResult;
    const html = renderToStaticMarkup(<t.View result={result} options={o} current />);
    expect(html).toContain('Post hoc after Kruskal–Wallis (Dunn’s test)');
    expect(html).toContain('adjusted by Bonferroni');
  });
});

describe('Conover’s test after Friedman', () => {
  const t = rmAnovaAnalysis;
  const o = { levels: ['y', 'x', 'h'], factorName: 'condition', between: '' };

  it('keeps the adjustment only when it is not Holm, and it makes the result stale', () => {
    expect(t.parseOptions({ ...o, adjust: 'BH' })).toMatchObject({ adjust: 'BH' });
    expect('adjust' in t.parseOptions(o)!).toBe(false);
    expect(t.fingerprint({ ...o, adjust: 'BH' }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });

  it('shows Conover’s comparisons after Friedman’s test', () => {
    const result = {
      factorName: 'condition',
      levels: ['y', 'x'],
      between: '',
      n: 4,
      within: [],
      betweenTable: [],
      sphericity: null,
      corrected: [],
      friedman: { stat: 4, df: 1, p: 0.05 },
      conover: [{ comparison: 'y - x', t: 2.6, df: 3, p: 0.08, pAdjusted: 0.08 }],
      adjust: 'holm',
      cells: [],
      warnings: [],
      engine: { package: 'stats', version: '4.6.2' },
    } as unknown as RmAnovaResult;
    const html = renderToStaticMarkup(<t.View result={result} options={o} current />);
    expect(html).toContain('Post hoc after Friedman (Conover’s test)');
    expect(html).toContain('adjusted by Holm');
  });
});

describe('fixes of the 2026-12 audit (basic statistics)', () => {
  const ttestResult = (rows: unknown[], over: object = {}) => ({
    type: 'one' as const,
    alternative: 'two.sided' as const,
    testValue: 5,
    confidence: 0.95,
    groups: null,
    rows: rows as never,
    warnings: [],
    engine: { package: 'stats', version: '4.6.2' },
    ...over,
  });
  const oneRow = {
    label: 'y',
    variables: ['y'],
    student: { stat: 2, df: 10, p: 0.07, ciLow: 4.9, ciHigh: 7.1 },
    welch: null,
    rank: null,
    d: 0.5,
    levene: null,
    shapiro: [null],
    descriptives: [{ n: 11, mean: 6, sd: 1, se: 0.3, median: 6 }],
  };
  const view = (result: ReturnType<typeof ttestResult>) =>
    renderToStaticMarkup(
      <ttestAnalysis.View result={result} options={ttestAnalysis.defaults(ctx)} current />,
    );

  it('names the one-sample interval as that of the mean (t.test’s), not of mean − test value', () => {
    const html = view(ttestResult([oneRow]));
    expect(html).toContain('95% CI of mean<');
    expect(html).not.toContain('mean − 5.000');
  });
  it('shows an open end of an interval as ∞ and a missing bound as —', () => {
    expect(ciText({ ciLow: 0.1, ciHigh: Infinity })).toBe('[0.100, ∞]');
    expect(ciText({ ciLow: -Infinity, ciHigh: 0.2 })).toBe('[−∞, 0.200]');
    expect(ciText({ ciLow: null, ciHigh: 0.2 })).toBe('[—, 0.200]');
    expect(ciText({ ciLow: 0.1, ciHigh: null })).toBe('[0.100, —]');
  });
  it('lists a variable that could not be tested with R’s reason, the others as usual', () => {
    const failed = {
      ...oneRow,
      label: 'z',
      variables: ['z'],
      error: 'data are essentially constant',
      student: null,
      d: null,
    };
    const html = view(ttestResult([oneRow, failed]));
    expect(html).toContain('Not tested');
    expect(html).toContain('data are essentially constant');
    expect(html).toContain('2.000');
  });
  it('reports Welch’s ANOVA as not available, with the reason, when a group has one case', () => {
    const r = {
      dependent: 'y',
      factors: ['g'],
      covariates: [],
      ssType: 'III',
      formula: 'y ~ g',
      table: [
        {
          term: 'g',
          ss: 1,
          df: 2,
          ms: 0.5,
          f: 0.3,
          p: 0.7,
          eta2: 0.1,
          partialEta2: 0.1,
          omega2: 0,
        },
      ],
      residual: { ss: 9, df: 18, ms: 0.5 },
      n: 21,
      levene: { stat: 1, df1: 2, df2: 18, p: 0.4 },
      shapiro: null,
      welch: null,
      welchUnavailable: 'Welch’s ANOVA needs at least two cases in every group (fewer in: c).',
      kruskal: { stat: 1.1, df: 2, p: 0.57 },
      tukey: null,
      cells: [],
      warnings: [],
      engine: { package: 'stats', version: '4.6.2' },
    } as unknown as AnovaResult;
    const html = renderToStaticMarkup(
      <anovaAnalysis.View result={r} options={anovaAnalysis.defaults(ctx)} current />,
    );
    expect(html).toContain('fewer in: c');
    expect(html).toContain('Kruskal–Wallis');
  });
  it('states the order of the terms of type I sums of squares (covariates first)', () => {
    const html = renderToStaticMarkup(
      <anovaAnalysis.Options
        options={anovaAnalysis.defaults(ctx)}
        set={() => {}}
        ctx={ctx}
        disabled={false}
      />,
    );
    expect(html).toContain('the covariates first, then the');
  });
  it('says which sums of squares the MANOVA’s tests use: type III for new cards, type I for earlier ones', () => {
    expect(manovaNote('I')).toContain('Sequential (type I)');
    expect(manovaNote('III')).toContain('Type III tests');
    // A result from before the choice (no ssType) was type I.
    const view = (ssType?: 'I' | 'III') =>
      renderToStaticMarkup(
        <manovaAnalysis.View
          result={{
            dependents: ['y', 'x'],
            factors: ['g'],
            ...(ssType ? { ssType } : {}),
            n: 4,
            tests: [],
            warnings: [],
            engine: { package: 'stats', version: '4.6.2' },
          }}
          options={manovaAnalysis.defaults(ctx)}
          current
        />,
      );
    expect(view()).toContain('Sequential (type I) tests');
    expect(view('III')).toContain('Type III tests');
    expect(manovaAnalysis.defaults(ctx).ssType).toBe('III');
    // Saved cards without the option keep type I; a saved choice is kept.
    expect(manovaAnalysis.parseOptions({ dependents: ['y'], factors: ['g'] })?.ssType).toBe('I');
    expect(
      manovaAnalysis.parseOptions({ dependents: ['y'], factors: ['g'], ssType: 'III' })?.ssType,
    ).toBe('III');
  });
  it('sends the MANOVA’s type of sums of squares to R, and refits when it changes', () => {
    const o = { ...manovaAnalysis.defaults(ctx), dependents: ['y', 'x'], factors: ['g'] };
    const typeI = { ...o, ssType: 'I' as const };
    expect(manovaRequest(data, o)).toMatchObject({ ssType: 'III' });
    expect(manovaRequest(data, typeI)).toMatchObject({ ssType: 'I' });
    expect(manovaAnalysis.fingerprint(o, ctx)).not.toBe(manovaAnalysis.fingerprint(typeI, ctx));
    expect([manovaPackage(o), manovaPackage(typeI)]).toEqual(['car', 'stats']);
    // A card from before the choice (type I, no ssType) keeps its fingerprint: its result is not stale.
    const { ssType: _drop, ...earlier } = typeI;
    expect(manovaAnalysis.fingerprint(typeI, ctx)).toBe(manovaAnalysis.fingerprint(earlier, ctx));
  });
  it('refuses subject or y as the name of the one within-subject factor', () => {
    for (const factorName of ['y', 'subject']) {
      const o = { ...rmAnovaAnalysis.defaults(ctx), levels: ['y', 'x'], factorName };
      expect(rmAnovaAnalysis.blocked(o, ctx)).toMatch(/cannot be subject or y/);
    }
  });
});

describe('reliability, Gwet’s mode: the coefficient and the variance (Gwet 2008)', () => {
  const t = ANALYSIS_TYPES.find((a) => a.id === 'reliability')!;
  const o = { type: 'gwet' as const, vars: ['y', 'x'] };
  it('reads them from a file only when set, and sends them only in Gwet’s mode', () => {
    expect(t.parseOptions({ ...o, gwetCoefficient: 'bp', gwetVariance: 'n' })).toEqual({
      ...o,
      gwetCoefficient: 'bp',
      gwetVariance: 'n',
    });
    expect(t.parseOptions({ ...o, gwetCoefficient: 'ac', gwetVariance: 'n1' })).toEqual(o);
    expect(t.parseOptions({ ...o, gwetCoefficient: 'zeta' })).toEqual(o);
    expect(relInput({ ...o, gwetCoefficient: 'fleiss', gwetVariance: 'n' }, ctx)).toMatchObject({
      gwetCoefficient: 'fleiss',
      gwetVariance: 'n',
    });
    const kripp = relInput(
      { ...o, type: 'kripp', gwetCoefficient: 'fleiss', gwetVariance: 'n' },
      ctx,
    );
    expect('gwetCoefficient' in kripp || 'gwetVariance' in kripp).toBe(false);
  });
  it('reruns when either changes', () => {
    expect(t.fingerprint({ ...o, gwetCoefficient: 'conger' }, ctx)).not.toBe(t.fingerprint(o, ctx));
    expect(t.fingerprint({ ...o, gwetVariance: 'n' }, ctx)).not.toBe(t.fingerprint(o, ctx));
  });
});
