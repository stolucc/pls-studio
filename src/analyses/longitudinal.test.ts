import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import {
  gmmAnalysis as gmm,
  gmmInput,
  growthAnalysis as growth,
  growthInput,
  riclpmAnalysis as ri,
  riclpmInput,
} from './longitudinal';
import type { AnalysisCtx } from './types';

const col = (...v: number[]) => Float64Array.from(v);
const data = {
  names: ['t1', 't2', 't3', 't4', 'c', 'id'],
  cols: [col(1, 2), col(2, 3), col(3, 4), col(4, 5), col(0, 1), col(1, 2)],
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  ...over,
});
const t = ['t1', 't2', 't3', 't4'];

describe('growth curve card', () => {
  it('defaults the time scores to 0, 1, 2, … and takes the estimator and missing data from the settings', () => {
    const o = { ...growth.defaults(ctx()), measures: t };
    expect(
      growthInput(o, ctx({ settings: { ...DEFAULT_SETTINGS, estimator: 'MLR', missing: 'fiml' } })),
    ).toEqual({
      measures: t,
      times: [0, 1, 2, 3],
      shape: 'linear',
      covariates: [],
      timeVarying: [],
      estimator: 'MLR',
      missing: 'fiml',
    });
    expect(growthInput({ ...o, times: [0, 0.5, 1, 2] }, ctx()).times).toEqual([0, 0.5, 1, 2]);
    expect(
      growthInput(o, ctx({ settings: { ...DEFAULT_SETTINGS, estimator: 'WLSMV' } })).estimator,
    ).toBe('ML');
  });

  it('says why it cannot run, and is stale when the estimator changes', () => {
    const o = { ...growth.defaults(ctx()), measures: t };
    expect(growth.blocked(o, ctx())).toBeNull();
    expect(growth.blocked({ ...o, measures: t.slice(0, 2) }, ctx())).toContain('at least three');
    expect(growth.blocked({ ...o, times: [0, 1] }, ctx())).toContain('one time score per measure');
    expect(
      growth.fingerprint(o, ctx({ settings: { ...DEFAULT_SETTINGS, estimator: 'MLR' } })),
    ).not.toBe(growth.fingerprint(o, ctx()));
    expect(growth.parseOptions({ measures: t, times: [0, 'x', 2], shape: 'cubic' })).toEqual({
      measures: t,
      times: [0, 2],
      shape: 'linear',
      covariates: [],
      timeVarying: [],
    });
    expect(
      growth.blocked({ ...growth.defaults(ctx()), measures: t, timeVarying: ['c1'] }, ctx()),
    ).toMatch(/one time-varying covariate per occasion/);
  });

  it('distal outcomes: kept by the options, sent to R, checked against the measures, named in the summary', () => {
    const o = { ...growth.defaults(ctx()), measures: t, distal: ['c'] };
    expect(growth.parseOptions(o)).toEqual(o);
    // (none: no key, so saved cards and their fingerprints stay as they were)
    expect(growth.parseOptions({ ...o, distal: [] })).not.toHaveProperty('distal');
    expect(growthInput(o, ctx()).distal).toEqual(['c']);
    expect(growthInput({ ...o, distal: [] }, ctx())).not.toHaveProperty('distal');
    expect(growthInput({ ...o, syntax: 'i =~ 1*t1' }, ctx())).not.toHaveProperty('distal');
    expect(growth.blocked(o, ctx())).toBeNull();
    expect(growth.blocked({ ...o, distal: ['t4'] }, ctx())).toMatch(/cannot also be a repeated/);
    expect(growth.blocked({ ...o, distal: ['nope'] }, ctx())).not.toBeNull();
    expect(growth.fingerprint(o, ctx())).not.toBe(
      growth.fingerprint({ ...o, distal: undefined }, ctx()),
    );
    expect(growth.summary!(o)).toContain('predicts c');
  });
});

describe('RI-CLPM card', () => {
  it('needs X and Y at the same three or more waves', () => {
    expect(ri.blocked({ x: t.slice(0, 2), y: t.slice(2), equal: false }, ctx())).toContain(
      'three or more waves',
    );
    expect(ri.blocked({ x: ['t1', 't2', 't3'], y: ['t4', 'c'], equal: false }, ctx())).toContain(
      'same number of waves',
    );
    expect(
      ri.blocked({ x: ['t1', 't2', 't3'], y: ['t4', 'c', 'id'], equal: true }, ctx()),
    ).toBeNull();
  });

  it('linear growth between persons (the LCM-SR): four or more waves, kept by the options and the summary', () => {
    const three = { x: ['t1', 't2', 't3'], y: ['t4', 'c', 'id'], equal: true };
    expect(ri.blocked({ ...three, between: 'growth' }, ctx())).toContain('four or more waves');
    expect(ri.blocked(three, ctx())).toBeNull();
    expect(ri.parseOptions({ ...three, between: 'growth' })).toEqual({
      ...three,
      between: 'growth',
    });
    // (random intercepts, the default, leave the options as they were before the choice existed)
    expect(ri.parseOptions({ ...three, between: 'intercepts' })).toEqual(three);
    expect(ri.parseOptions({ ...three, between: 'other' })).toEqual(three);
    expect(ri.summary!({ ...three, between: 'growth' })).toContain('LCM-SR');
  });
});

describe('RI-CLPM card: Mulder & Hamaker (2021)’s extensions', () => {
  const three = { x: ['t1', 't2', 't3'], y: ['t4', 'c', 'id'], equal: false };
  const d2 = {
    names: [...data.names, 'z', 'o', 'g'],
    cols: [...data.cols, col(0, 1), col(2, 3), col(1, 2)],
  };
  const c2 = () => ctx({ data: d2 });
  it('keeps predictors, outcomes and groups in the options, drops them with linear growth', () => {
    const o = {
      ...three,
      predictors: ['z'],
      predictorOn: 'intercepts' as const,
      outcomes: ['o'],
      outcomeOn: 'within' as const,
      group: 'g',
      groupEqual: true,
    };
    expect(ri.parseOptions(o)).toEqual(o);
    expect(ri.parseOptions({ ...o, predictorOn: 'bad', outcomeOn: 'bad' })).toEqual({
      ...o,
      predictorOn: 'observed',
      outcomeOn: 'intercepts',
    });
    expect(ri.parseOptions({ ...o, between: 'growth' })).toEqual({ ...three, between: 'growth' });
    expect(ri.parseOptions({ ...three, predictors: [], predictorOn: 'intercepts' })).toEqual(three);
    expect(ri.summary!(o)).toBe(
      '3 waves · 1 predictor · 1 outcome · groups by g, lagged effects equal',
    );
  });
  it('sends them to R, refuses a column in two roles, and is stale when one changes', () => {
    const o = { ...three, predictors: ['z'], predictorOn: 'observed' as const, group: 'g' };
    expect(riclpmInput(o, c2())).toMatchObject({
      predictors: ['z'],
      predictorOn: 'observed',
      group: 'g',
    });
    expect(ri.blocked(o, c2())).toBeNull();
    expect(ri.blocked({ ...o, outcomes: ['z'] }, c2())).toContain('only one role');
    expect(ri.blocked({ ...o, group: 't1' }, c2())).toContain('only one role');
    expect(ri.blocked({ ...o, predictors: ['nope'] }, c2())).not.toBeNull();
    expect(ri.fingerprint!(o, c2())).not.toBe(ri.fingerprint!({ ...three, group: 'g' }, c2()));
  });
});

describe('RI-CLPM card: several indicators per wave (Extension 3)', () => {
  const six = ['t1', 't2', 't3', 't4', 'c', 'id'];
  it('keeps the indicators and invariance level, drops the other extensions, checks the counts', () => {
    const o = { x: six, y: six, equal: false, indicators: 2, invariance: 'weak' as const };
    expect(ri.parseOptions({ ...o, predictors: ['z'], group: 'g', between: 'growth' })).toEqual(o);
    expect(ri.parseOptions({ ...o, invariance: 'bad' })).toEqual({ ...o, invariance: 'strong' });
    expect(ri.parseOptions({ ...o, indicators: 1 })).toEqual({ x: six, y: six, equal: false });
    expect(ri.blocked({ ...o, x: six.slice(0, 5) }, ctx())).toContain(
      '2 indicators at three or more waves',
    );
    expect(ri.blocked({ ...o, x: six.slice(0, 4), y: six.slice(0, 4) }, ctx())).toContain(
      'three or more',
    );
    expect(ri.blocked({ ...o, y: six.slice(0, 4) }, ctx())).toContain('same waves');
    expect(ri.blocked(o, ctx())).toBeNull();
    expect(ri.summary!(o)).toBe('3 waves · 2 indicators per wave, weak invariance');
    expect(riclpmInput(o, ctx())).toMatchObject({ indicators: 2, invariance: 'weak' });
  });
});

describe('growth mixture card', () => {
  it('builds the lcmm input for wide and long data', () => {
    const wide = { ...gmm.defaults(ctx()), measures: t, to: 3 };
    expect(gmmInput(wide, 5)).toEqual({
      format: 'wide',
      measures: t,
      times: [0, 1, 2, 3],
      shape: 'linear',
      random: 'intercept',
      classes: [1, 2, 3],
      covariates: [],
      nrep: 30,
      seed: 5,
    });
    const long = {
      ...gmm.defaults(ctx()),
      format: 'long' as const,
      subject: 'id',
      time: 't1',
      outcome: 't2',
    };
    expect(gmmInput(long, 5)).toMatchObject({
      format: 'long',
      subject: 'id',
      time: 't1',
      outcome: 't2',
    });
    expect(gmm.blocked(long, ctx())).toBeNull();
    expect(gmm.blocked({ ...long, time: 'id' }, ctx())).toContain('must be different');
    expect(gmm.fingerprint(long, ctx({ settings: { ...DEFAULT_SETTINGS, seed: 9 } }))).not.toBe(
      gmm.fingerprint(long, ctx()),
    );
    expect(gmm.parseOptions({ to: 50, nrep: 1, random: 'all' })).toMatchObject({
      to: 6,
      nrep: 5,
      random: 'intercept',
    });
  });

  it('wide data with a residual variance per occasion (as Mplus): the class-membership covariates go to R and into the fingerprint', () => {
    const o = {
      ...gmm.defaults(ctx()),
      measures: t,
      to: 2,
      covariates: ['c'],
      residuals: 'occasion' as const,
      membership: ['id'],
    };
    expect(gmmInput(o, 5)).toMatchObject({
      format: 'wide',
      residuals: 'occasion',
      membership: ['id'],
      covariates: ['c'],
    });
    expect(gmmInput({ ...o, residuals: undefined }, 5)).not.toHaveProperty('residuals');
    expect(gmm.blocked(o, ctx())).toBeNull();
    expect(gmm.blocked({ ...o, membership: ['x'] }, ctx())).toBe('Not in the data: x.');
    expect(gmm.fingerprint(o, ctx())).not.toBe(
      gmm.fingerprint({ ...o, residuals: undefined }, ctx()),
    );
    expect(gmm.parseOptions({ residuals: 'occasion', membership: ['c', 'c'] })).toMatchObject({
      residuals: 'occasion',
      membership: ['c'],
    });
    expect(gmm.parseOptions({ residuals: 'other', membership: ['c'] })).not.toHaveProperty(
      'residuals',
    );
  });
});
