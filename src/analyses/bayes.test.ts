// The Bayesian cards: Bayes factors written for reading, the evidence
// categories, options from a file, and what each card still needs.
// (Their results against independent integrals: src/rengine/bayes.webr.test.ts.)

import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import {
  bayesAnovaAnalysis,
  bayesBinomialAnalysis,
  bayesContingencyAnalysis,
  bayesCorrelationAnalysis,
  bayesRegressionAnalysis,
  bayesRmAnovaAnalysis,
  bayesTtestAnalysis,
  evidence,
  fmtBF,
} from './bayes';
import { ANALYSIS_TYPES } from './registry';
import type { AnalysisCtx } from './types';

const data = {
  names: ['y', 'x', 'g'],
  cols: [
    new Float64Array([1, 2, 3, 4]),
    new Float64Array([2, 3, 4, 6]),
    new Float64Array([1, 1, 2, 2]),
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

describe('Bayesian cards', () => {
  it('write Bayes factors for reading', () => {
    expect(fmtBF(17.25888)).toBe('17.259');
    expect(fmtBF(250)).toBe('250.0');
    expect(fmtBF(77198223)).toBe('7.72 × 10^7');
    expect(fmtBF(0.0004)).toBe('4.00 × 10^-4');
    expect(fmtBF(Infinity)).toBe('∞');
  });
  it('name the evidence (Lee & Wagenmakers 2013)', () => {
    expect(evidence(1)).toBe('none');
    expect(evidence(2)).toBe('anecdotal for H1');
    expect(evidence(17.26)).toBe('strong for H1');
    expect(evidence(1 / 5)).toBe('moderate for H0');
    expect(evidence(1e6)).toBe('extreme for H1');
  });
  it('are in the Add menu with JASP’s default priors', () => {
    for (const id of [
      'bttest',
      'banova',
      'brmanova',
      'bregression',
      'bcorrelation',
      'bcontingency',
      'bbinomial',
    ])
      expect(ANALYSIS_TYPES.find((t) => t.id === id)?.group).toBe('Basic statistics');
    expect(bayesRmAnovaAnalysis.defaults(ctx)).toMatchObject({ priorFixed: 0.5, priorRandom: 1 });
    expect(bayesRegressionAnalysis.defaults(ctx)).toMatchObject({ modelPrior: 'betabinomial' });
    expect(bayesRegressionAnalysis.defaults(ctx).priorWidth).toBeCloseTo(Math.SQRT2 / 4, 12);
    expect(bayesTtestAnalysis.defaults(ctx)).toMatchObject({
      robustness: false,
      sequential: false,
    });
    expect(bayesAnovaAnalysis.defaults(ctx)).toMatchObject({ priorFixed: 0.5, interactions: true });
    expect(bayesAnovaAnalysis.defaults(ctx).priorCovariates).toBeCloseTo(Math.SQRT2 / 4, 12);
    expect(bayesContingencyAnalysis.defaults(ctx)).toMatchObject({
      sampling: 'jointMulti',
      priorConcentration: 1,
    });
    expect(bayesTtestAnalysis.defaults(ctx).priorWidth).toBeCloseTo(Math.SQRT1_2, 12);
    expect(bayesCorrelationAnalysis.defaults(ctx).priorWidth).toBe(1);
    expect(bayesBinomialAnalysis.defaults(ctx)).toMatchObject({
      priorA: 1,
      priorB: 1,
      testValue: 0.5,
    });
  });
  it('parse options from a file, replacing invalid values', () => {
    expect(
      bayesTtestAnalysis.parseOptions({
        type: 'one',
        vars: ['y'],
        priorWidth: -1,
        iterations: 5,
        alternative: 'up',
      }),
    ).toMatchObject({ priorWidth: Math.SQRT1_2, iterations: 10000, alternative: 'two.sided' });
    expect(
      bayesBinomialAnalysis.parseOptions({ variable: 'g', priorA: 0, testValue: 1 }),
    ).toMatchObject({ priorA: 1, testValue: 0.5 });
    expect(
      bayesContingencyAnalysis.parseOptions({
        rows: 'g',
        columns: 'y',
        sampling: 'binomial',
        priorConcentration: -2,
      }),
    ).toMatchObject({ sampling: 'jointMulti', priorConcentration: 1 });
    expect(
      bayesAnovaAnalysis.parseOptions({ dependent: 'y', factors: ['g'], priorFixed: 0 }),
    ).toMatchObject({ priorFixed: 0.5 });
    expect(
      bayesRegressionAnalysis.parseOptions({
        outcome: 'y',
        predictors: ['x'],
        modelPrior: 'dirichlet',
      }),
    ).toMatchObject({ modelPrior: 'betabinomial' });
    expect(
      bayesTtestAnalysis.parseOptions({
        type: 'one',
        vars: ['y'],
        robustness: 'yes',
        sequential: true,
      }),
    ).toMatchObject({ robustness: false, sequential: true });
    for (const a of [
      bayesTtestAnalysis,
      bayesAnovaAnalysis,
      bayesRmAnovaAnalysis,
      bayesRegressionAnalysis,
      bayesCorrelationAnalysis,
      bayesContingencyAnalysis,
      bayesBinomialAnalysis,
    ]) {
      expect(a.parseOptions(null)).toBeNull();
      expect(a.parseOptions(a.defaults(ctx))).toEqual(a.defaults(ctx));
    }
  });
  it('say what they need, and rerun when the seed or the prior changes', () => {
    const t = bayesTtestAnalysis.defaults(ctx);
    expect(bayesTtestAnalysis.blocked(t, ctx)).toMatch(/at least one variable/);
    expect(bayesTtestAnalysis.blocked({ ...t, vars: ['y'], group: 'g' }, ctx)).toBeNull();
    expect(
      bayesCorrelationAnalysis.blocked(
        { ...bayesCorrelationAnalysis.defaults(ctx), vars: ['y'] },
        ctx,
      ),
    ).toMatch(/two variables/);
    expect(
      bayesAnovaAnalysis.blocked({ ...bayesAnovaAnalysis.defaults(ctx), dependent: 'y' }, ctx),
    ).toMatch(/factor/);
    expect(
      bayesAnovaAnalysis.blocked(
        { ...bayesAnovaAnalysis.defaults(ctx), dependent: 'y', factors: ['g'], covariates: ['x'] },
        ctx,
      ),
    ).toBeNull();
    expect(
      bayesContingencyAnalysis.blocked(
        { ...bayesContingencyAnalysis.defaults(ctx), rows: 'g', columns: 'g' },
        ctx,
      ),
    ).toMatch(/two different/);
    expect(
      bayesRmAnovaAnalysis.blocked(
        { ...bayesRmAnovaAnalysis.defaults(ctx), levels: ['y', 'x'], factorName: 'subject' },
        ctx,
      ),
    ).toMatch(/not be subject/);
    expect(
      bayesRmAnovaAnalysis.blocked(
        { ...bayesRmAnovaAnalysis.defaults(ctx), levels: ['y', 'x'], between: 'g' },
        ctx,
      ),
    ).toBeNull();
    expect(
      bayesRegressionAnalysis.blocked(
        { ...bayesRegressionAnalysis.defaults(ctx), outcome: 'y' },
        ctx,
      ),
    ).toMatch(/predictor/);
    expect(
      bayesRegressionAnalysis.blocked(
        {
          ...bayesRegressionAnalysis.defaults(ctx),
          outcome: 'y',
          predictors: Array.from({ length: 11 }, (_, i) => `x${i}`),
        },
        ctx,
      ),
    ).toMatch(/ten/);
    expect(
      bayesRegressionAnalysis.blocked(
        { ...bayesRegressionAnalysis.defaults(ctx), outcome: 'y', predictors: ['x'] },
        ctx,
      ),
    ).toBeNull();
    const t0 = { ...bayesTtestAnalysis.defaults(ctx), vars: ['y'], group: 'g' };
    expect(bayesTtestAnalysis.fingerprint({ ...t0, sequential: true }, ctx)).not.toBe(
      bayesTtestAnalysis.fingerprint(t0, ctx),
    );
    const o = { ...t, vars: ['y'], group: 'g' };
    const f = bayesTtestAnalysis.fingerprint(o, ctx);
    expect(bayesTtestAnalysis.fingerprint({ ...o, priorWidth: 1 }, ctx)).not.toBe(f);
    expect(
      bayesTtestAnalysis.fingerprint(o, { ...ctx, settings: { ...DEFAULT_SETTINGS, seed: 99 } }),
    ).not.toBe(f);
  });

  it('a paired t-test is stale when the pairing changes, though the columns do not', () => {
    type Pairs = [string, string][];
    const paired = { ...bayesTtestAnalysis.defaults(ctx), type: 'paired' as const };
    const ab_ac = {
      ...paired,
      pairs: [
        ['y', 'x'],
        ['y', 'g'],
      ] as Pairs,
    };
    const ab_bc = {
      ...paired,
      pairs: [
        ['y', 'x'],
        ['x', 'g'],
      ] as Pairs,
    };
    expect(bayesTtestAnalysis.fingerprint(ab_ac, ctx)).not.toBe(
      bayesTtestAnalysis.fingerprint(ab_bc, ctx),
    );
  });
});

describe('Bayesian t-test: the normal prior (Rouder et al. 2009)', () => {
  const base = { ...bayesTtestAnalysis.defaults(ctx), vars: ['y'], group: 'g' };
  it('is read from a file only as normal; anything else is the Cauchy', () => {
    expect(bayesTtestAnalysis.parseOptions({ ...base, prior: 'normal' })?.prior).toBe('normal');
    expect(bayesTtestAnalysis.parseOptions({ ...base, prior: 'gamma' })?.prior).toBeUndefined();
    expect(bayesTtestAnalysis.parseOptions(base)?.prior).toBeUndefined();
  });
  it('is refused for one-sided tests and with the robustness or sequential checks', () => {
    const n = { ...base, prior: 'normal' as const };
    expect(bayesTtestAnalysis.blocked(n, ctx)).toBeNull();
    expect(bayesTtestAnalysis.blocked({ ...n, alternative: 'greater' }, ctx)).toMatch(/two-sided/);
    expect(bayesTtestAnalysis.blocked({ ...n, robustness: true }, ctx)).toMatch(/Cauchy/);
    expect(bayesTtestAnalysis.blocked({ ...n, sequential: true }, ctx)).toMatch(/Cauchy/);
  });
  it('reruns when the prior changes', () => {
    expect(bayesTtestAnalysis.fingerprint({ ...base, prior: 'normal' }, ctx)).not.toBe(
      bayesTtestAnalysis.fingerprint(base, ctx),
    );
  });
});

describe('Bayesian correlation: the JZS prior and partial correlations (Wetzels & Wagenmakers 2012)', () => {
  const base = { ...bayesCorrelationAnalysis.defaults(ctx), vars: ['y', 'x'] };
  it('reads the prior and controls from a file only as JZS', () => {
    const j = bayesCorrelationAnalysis.parseOptions({ ...base, prior: 'jzs', controls: ['g'] });
    expect(j?.prior).toBe('jzs');
    expect(j?.controls).toEqual(['g']);
    const s = bayesCorrelationAnalysis.parseOptions({ ...base, prior: 'other', controls: ['g'] });
    expect(s?.prior).toBeUndefined();
    expect(s?.controls).toBeUndefined();
  });
  it('refuses one-sided JZS tests, the curve checks, and a control among the variables', () => {
    const j = { ...base, prior: 'jzs' as const, controls: [] as string[] };
    expect(bayesCorrelationAnalysis.blocked(j, ctx)).toBeNull();
    expect(bayesCorrelationAnalysis.blocked({ ...j, alternative: 'greater' }, ctx)).toMatch(
      /two-sided/,
    );
    expect(bayesCorrelationAnalysis.blocked({ ...j, robustness: true }, ctx)).toMatch(
      /stretched beta/,
    );
    expect(bayesCorrelationAnalysis.blocked({ ...j, controls: ['x'] }, ctx)).toMatch(
      /control variable/,
    );
  });
  it('reruns when the prior or the controls change', () => {
    const j = { ...base, prior: 'jzs' as const, controls: [] as string[] };
    const f = (o: typeof j) => bayesCorrelationAnalysis.fingerprint(o, ctx);
    expect(f(j)).not.toBe(bayesCorrelationAnalysis.fingerprint(base, ctx));
    expect(f({ ...j, controls: ['g'] })).not.toBe(f(j));
  });
});

describe('Bayesian contingency table', () => {
  it('refuses a prior concentration below 1 (BayesFactor)', () => {
    const o = { ...bayesContingencyAnalysis.defaults(ctx), rows: 'g', columns: 'h' };
    expect(bayesContingencyAnalysis.blocked({ ...o, priorConcentration: 0.8 }, ctx)).toMatch(
      /at least 1/,
    );
    expect(bayesContingencyAnalysis.blocked({ ...o, priorConcentration: 1 }, ctx)).not.toMatch(
      /at least 1/,
    );
  });
});
