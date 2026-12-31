import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import { matchAnalysis as t, matchErrorsText, toInput } from './match';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const data = {
  names: ['treat', 'age', 'educ', 're78', 'other'],
  cols: [
    col(0, 1, 0, 1),
    col(20, 30, 40, 50),
    col(10, 12, 9, 16),
    col(1, 2, 3, 4),
    col(5, 5, 5, 5),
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
const o = {
  ...t.defaults(ctx()),
  treatment: 'treat',
  covariates: ['age', 'educ'],
  outcome: 're78',
};

describe('matching card', () => {
  it('Abadie–Imbens matching sends its own settings, any estimand, and only covariates for exact matching and bias adjustment', () => {
    const nn = {
      ...o,
      method: 'nnmatch' as const,
      estimand: 'ATE' as const,
      ratio: 3,
      metric: 'euclidean' as const,
      exact: ['educ', 'gone'],
      biasAdjust: ['age'],
      varianceMatches: 4,
      caliper: 0.2,
    };
    expect(toInput(nn, 1, 0.95)).toEqual({
      treatment: 'treat',
      covariates: ['age', 'educ'],
      outcome: 're78',
      method: 'nnmatch',
      distance: 'glm',
      estimand: 'ATE',
      ratio: 3,
      caliper: null,
      replace: true,
      seed: 1,
      confidence: 0.95,
      metric: 'euclidean',
      exact: ['educ'],
      biasAdjust: ['age'],
      varianceMatches: 4,
    });
    // (pair matching would turn the ATE into the ATT; Abadie-Imbens matching keeps it)
    expect(toInput({ ...nn, estimand: 'ATC' }, 1, 0.95).estimand).toBe('ATC');
    expect(t.blocked({ ...nn, outcome: '' }, ctx())).toMatch(/choose the outcome/);
    expect(t.blocked(nn, ctx())).toBeNull();
    expect(t.summary(nn)).toContain('Abadie–Imbens');
  });

  it('validates options from files', () => {
    expect(t.parseOptions([])).toBeNull();
    expect(
      t.parseOptions({
        treatment: 'treat',
        method: 'magic',
        ratio: 99,
        caliper: 'x',
        replace: 'yes',
        estimand: 'ATE',
        effectModel: 'ipw',
      }),
    ).toEqual({
      treatment: 'treat',
      covariates: [],
      outcome: '',
      method: 'nearest',
      distance: 'glm',
      estimand: 'ATE',
      ratio: 10,
      caliper: -1,
      replace: false,
      effectModel: 'ipw',
      weightMethod: 'glm',
      link: 'logit',
      matchEffect: 'difference',
      metric: 'mahalanobis',
      exact: [],
      biasAdjust: [],
      varianceMatches: 2,
    });
    expect(
      t.parseOptions({
        treatment: 'treat',
        method: 'nnmatch',
        metric: 'ivariance',
        exact: ['age'],
        biasAdjust: ['educ'],
        varianceMatches: 30,
      }),
    ).toMatchObject({
      method: 'nnmatch',
      metric: 'ivariance',
      exact: ['age'],
      biasAdjust: ['educ'],
      varianceMatches: 10,
    });
    expect(t.parseOptions({ treatment: 'treat', metric: 'cosine' })).toMatchObject({
      metric: 'mahalanobis',
    });
    expect(
      t.parseOptions({
        treatment: 'treat',
        weightMethod: 'ebal',
        link: 'probit',
        matchEffect: 'dr',
      }),
    ).toMatchObject({ weightMethod: 'ebal', link: 'probit', matchEffect: 'dr' });
  });

  it('sends the probit link and the g-computation effect only where they apply, entropy balancing only for weighting', async () => {
    const { toInput } = await import('./match');
    const base = {
      ...t.defaults({} as never),
      treatment: 'treat',
      covariates: ['x'],
      outcome: 'y',
    };
    expect(
      toInput({ ...base, method: 'full', link: 'probit', matchEffect: 'dr' }, 1, 0.95),
    ).toMatchObject({ link: 'probit', matchEffect: 'dr' });
    expect(
      toInput({ ...base, method: 'full', distance: 'mahalanobis', link: 'probit' }, 1, 0.95),
    ).not.toHaveProperty('link');
    expect(toInput({ ...base, method: 'exact', link: 'probit' }, 1, 0.95)).not.toHaveProperty(
      'link',
    );
    expect(
      toInput({ ...base, method: 'weighting', weightMethod: 'ebal', matchEffect: 'dr' }, 1, 0.95),
    ).toMatchObject({ weightMethod: 'ebal' });
    expect(
      toInput({ ...base, method: 'weighting', matchEffect: 'dr' }, 1, 0.95),
    ).not.toHaveProperty('matchEffect');
    expect(
      toInput({ ...base, method: 'nearest', weightMethod: 'ebal' }, 1, 0.95),
    ).not.toHaveProperty('weightMethod');
  });

  it('sends the probit link for weighting by a propensity score, not for entropy balancing', async () => {
    const { toInput } = await import('./match');
    const base = {
      ...t.defaults({} as never),
      treatment: 'treat',
      covariates: ['x'],
      outcome: 'y',
      method: 'weighting' as const,
    };
    expect(toInput({ ...base, link: 'probit' }, 1, 0.95)).toMatchObject({ link: 'probit' });
    expect(toInput({ ...base, link: 'logit' }, 1, 0.95)).not.toHaveProperty('link');
    expect(toInput({ ...base, weightMethod: 'ebal', link: 'probit' }, 1, 0.95)).not.toHaveProperty(
      'link',
    );
  });

  it('says why it cannot run', () => {
    expect(t.blocked(o, ctx())).toBeNull();
    expect(t.blocked({ ...o, treatment: '' }, ctx())).toBe('Choose the treatment.');
    expect(t.blocked({ ...o, covariates: [] }, ctx())).toBe('Choose at least one covariate.');
    expect(t.blocked({ ...o, caliper: -1 }, ctx())).toContain('caliper must be a positive number');
    expect(t.blocked({ ...o, method: 'full', caliper: -1 }, ctx())).toBeNull();
    expect(t.blocked({ ...o, distance: 'mahalanobis', caliper: 0.2 }, ctx())).toContain(
      'standard deviations of the propensity score',
    );
    expect(t.blocked({ ...o, distance: 'mahalanobis', caliper: null }, ctx())).toBeNull();
    expect(t.blocked({ ...o, outcome: 'gone' }, ctx())).toBe('Not in the data: gone.');
  });

  it('names the standard errors R computed: clustered by matched set, or HC3 for strata and with replacement', () => {
    expect(matchErrorsText({ standardErrors: 'cluster' }, { replace: false })).toBe(
      'standard errors clustered by matched set',
    );
    expect(matchErrorsText({ standardErrors: 'HC3' }, { replace: false })).toContain('strata');
    expect(matchErrorsText({ standardErrors: 'HC3' }, { replace: true })).toContain(
      'with replacement',
    );
    // (results stored before the reply named them)
    expect(matchErrorsText({}, { replace: true })).toContain('HC3');
    expect(matchErrorsText({}, { replace: false })).toContain('clustered');
  });

  it('is stale when its columns, the seed or the confidence level change', () => {
    const f = t.fingerprint(o, ctx());
    expect(
      t.fingerprint(
        o,
        ctx({ data: { ...data, cols: [...data.cols.slice(0, 4), col(1, 1, 1, 1)] } }),
      ),
    ).toBe(f);
    expect(
      t.fingerprint(o, ctx({ settings: { ...DEFAULT_SETTINGS, seed: DEFAULT_SETTINGS.seed + 1 } })),
    ).not.toBe(f);
    expect(t.fingerprint(o, ctx({ settings: { ...DEFAULT_SETTINGS, confidence: 0.99 } }))).not.toBe(
      f,
    );
    expect(t.fingerprint({ ...o, outcome: '' }, ctx())).not.toBe(f);
  });

  it('sends R only what applies to the method', () => {
    expect(
      toInput(
        { ...o, method: 'full', estimand: 'ATE', ratio: 3, caliper: 0.2, replace: true },
        7,
        0.9,
      ),
    ).toEqual({
      treatment: 'treat',
      covariates: ['age', 'educ'],
      outcome: 're78',
      method: 'full',
      distance: 'glm',
      estimand: 'ATE',
      ratio: 1,
      caliper: null,
      replace: false,
      seed: 7,
      confidence: 0.9,
    });
    expect(
      toInput(
        { ...o, method: 'nearest', estimand: 'ATE', ratio: 2, caliper: 0.2, replace: true },
        7,
        0.95,
      ),
    ).toMatchObject({ estimand: 'ATT', ratio: 2, caliper: 0.2, replace: true });
    expect(toInput({ ...o, method: 'weighting', effectModel: 'ipw' }, 1, 0.95).effectModel).toBe(
      'ipw',
    );
    expect(toInput(o, 1, 0.95).effectModel).toBeUndefined();
  });
});
