// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { ApimEstimate, ApimResult } from '../rengine/apim';
import { apimAnalysis as ap, apimInput, type ApimOptions } from './apim';
import type { AnalysisCtx } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const names = ['x1', 'x2', 'y1', 'y2'];
const data = {
  names,
  cols: names.map((_, k) => Float64Array.from({ length: 30 }, (_, i) => Math.sin(i * (k + 1.3)))),
};
const ctx = (over: Partial<AnalysisCtx> = {}): AnalysisCtx => ({
  data,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
  ...over,
});
const O: ApimOptions = {
  x1: ['x1'],
  x2: ['x2'],
  y1: ['y1'],
  y2: ['y2'],
  dyads: 'distinguishable',
  estimation: 'sem',
  bootstrap: false,
};

const est = (label: string, v: number): ApimEstimate => ({
  label,
  est: v,
  se: 0.1,
  z: v / 0.1,
  p: 0.01,
  low: v - 0.2,
  high: v + 0.2,
  std: v / 2,
  bootLow: v - 0.25,
  bootHigh: v + 0.25,
});
const fit = { chisq: 10, df: 6, pvalue: 0.12, cfi: 0.99, rmsea: 0.04, srmr: 0.02 };

describe('the APIM card', () => {
  it('validates options from files', () => {
    expect(
      ap.parseOptions({
        x1: ['a', 'a', 3],
        x2: 'b',
        y1: [],
        y2: ['d'],
        dyads: 'twins',
        bootstrap: 1,
      }),
    ).toEqual({
      x1: ['a'],
      x2: [],
      y1: [],
      y2: ['d'],
      dyads: 'distinguishable',
      estimation: 'sem',
      bootstrap: false,
    });
    expect(ap.parseOptions({ estimation: 'mlm' })!.estimation).toBe('mlm');
    expect(ap.parseOptions({ estimation: 'gee' })!.estimation).toBe('sem');
    expect(ap.parseOptions({ dyads: 'indistinguishable', bootstrap: true })).toMatchObject({
      dyads: 'indistinguishable',
      bootstrap: true,
    });
    expect(ap.parseOptions('x')).toBeNull();
  });

  it('says why it cannot run, and takes the estimator, missing values and bootstrap from the Model settings', () => {
    expect(ap.blocked(O, ctx())).toBeNull();
    expect(ap.blocked({ ...O, y2: [] }, ctx())).toMatch(/Choose the columns/);
    expect(ap.blocked({ ...O, y2: ['zz'] }, ctx())).toMatch(/Not in the data: zz/);
    expect(apimInput(O, ctx())).toEqual({
      x1: ['x1'],
      x2: ['x2'],
      y1: ['y1'],
      y2: ['y2'],
      dyads: 'distinguishable',
      estimator: 'ML',
      missing: 'casewise',
    });
    const s = {
      ...DEFAULT_SETTINGS,
      estimator: 'MLR' as const,
      missing: 'fiml' as const,
      bootSamples: 10,
      seed: 7,
      confidence: 0.9,
    };
    expect(apimInput({ ...O, bootstrap: true }, { settings: s })).toMatchObject({
      estimator: 'MLR',
      missing: 'fiml',
      boot: { samples: 50, seed: 7, level: 0.9 },
    });
    expect(ap.fingerprint(O, ctx())).not.toBe(
      ap.fingerprint({ ...O, dyads: 'indistinguishable' }, ctx()),
    );
    // The same columns split into other roles (X latent with two items, Y observed; or the reverse) are another model.
    const four = { ...O, x1: ['x1', 'x2'], x2: ['y1', 'y2'], y1: ['a'], y2: ['b'] };
    const split = { ...O, x1: ['x1'], x2: ['x2'], y1: ['y1', 'y2'], y2: ['a', 'b'] };
    const six = {
      ...data,
      names: [...names, 'a', 'b'],
      cols: [...data.cols, ...data.cols.slice(0, 2)],
    };
    expect(ap.fingerprint(four, ctx({ data: six }))).not.toBe(
      ap.fingerprint(split, ctx({ data: six })),
    );
    expect(ap.summary({ ...O, bootstrap: true })).toBe('distinguishable dyads, bootstrap');
  });

  it('runs the multilevel estimation for either kind of dyads with observed X and Y only', () => {
    const m = { ...O, dyads: 'indistinguishable' as const, estimation: 'mlm' as const };
    expect(ap.blocked(m, ctx())).toBeNull();
    expect(apimInput(m, ctx()).estimation).toBe('mlm');
    expect(apimInput({ ...O, dyads: 'indistinguishable' }, ctx()).estimation).toBeUndefined();
    // Distinguishable dyads too (the two-intercept model with heterogeneous compound symmetry)
    expect(ap.blocked({ ...m, dyads: 'distinguishable' }, ctx())).toBeNull();
    expect(apimInput({ ...m, dyads: 'distinguishable' }, ctx())).toMatchObject({
      dyads: 'distinguishable',
      estimation: 'mlm',
    });
    expect(
      ap.blocked({ ...m, x1: ['x1', 'y1'], x2: ['x2', 'y2'], y1: ['a'], y2: ['b'] }, ctx()),
    ).toMatch(/observed X and Y/);
    expect(ap.blocked(m, ctx({ settings: { ...DEFAULT_SETTINGS, missing: 'fiml' } }))).toMatch(
      /complete dyads/,
    );
    expect(ap.blocked({ ...m, bootstrap: true }, ctx())).toMatch(/option of the SEM APIM/);
    expect(ap.fingerprint(m, ctx())).not.toBe(ap.fingerprint({ ...m, estimation: 'sem' }, ctx()));
    expect(ap.summary(m)).toBe('indistinguishable dyads, multilevel');
  });

  it('shows the multilevel effects with Satterthwaite’s degrees of freedom and the covariance parameters', () => {
    const fx = (label: string, v: number) => ({
      label,
      est: v,
      se: 0.25,
      df: 36.998,
      t: v / 0.25,
      p: 0.02,
      low: v - 0.5,
      high: v + 0.5,
    });
    const nofit = { chisq: null, df: null, pvalue: null, cfi: null, rmsea: null, srmr: null };
    const r: ApimResult = {
      n: 20,
      dyads: 'indistinguishable',
      estimation: 'mlm',
      mlm: {
        intercept: fx('intercept', 4.79),
        effects: [fx('a', -0.59), fx('p', 0.89)],
        k: { est: -1.5, se: 0.75, low: -2.97, high: -0.03 },
        cs: 0.9477,
        residual: 1.653,
        icc: 0.364,
        pseudoR2: 0.197,
        remlDeviance: 148.36,
      },
      latent: { x: false, y: false },
      effects: [],
      k: [],
      xCor: { est: null, se: null, p: null, std: null },
      yCor: { est: null, se: null, p: null, std: null },
      fit: nofit,
      distFit: nofit,
      indistFit: nofit,
      test: { chisqDiff: null, dfDiff: null, p: null, scaled: false },
      equalTest: { chisqDiff: null, dfDiff: null, p: null, scaled: false },
      level: 0.95,
      boot: 0,
      warnings: [],
      engine: { package: 'nlme', version: '3.1-168' },
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<ap.View result={r} options={O} current />));
    const t = host.textContent!;
    for (const s of [
      'Actor and partner effects (indistinguishable dyads, multilevel)',
      'Satterthwaite',
      '37.00',
      'Compound symmetry covariance (CS)',
      'Partial intraclass correlation',
      '40 persons',
    ])
      expect(t, s).toContain(s);
    expect(t).not.toContain('Test of distinguishability');
    act(() => root.unmount());
    host.remove();
  });

  it('shows the distinguishable multilevel effects, the members’ differences and their variances', () => {
    const fx = (label: string, v: number) => ({
      label,
      est: v,
      se: 0.1,
      df: 127.4,
      t: v / 0.1,
      p: 0.01,
      low: v - 0.2,
      high: v + 0.2,
    });
    const nofit = { chisq: null, df: null, pvalue: null, cfi: null, rmsea: null, srmr: null };
    const r: ApimResult = {
      n: 98,
      dyads: 'distinguishable',
      estimation: 'mlm',
      mlmDist: {
        intercept1: fx('intercept1', 3.63),
        intercept2: fx('intercept2', 3.69),
        effects: [fx('a1', 0.3845), fx('a2', 0.4313), fx('p1', 0.5469), fx('p2', 0.1396)],
        contrasts: [fx('actor_difference', -0.0468), fx('partner_difference', 0.4073)],
        k1: { est: 1.42, se: 0.4, low: 0.6, high: 2.2 },
        k2: { est: 0.32, se: 0.3, low: -0.3, high: 0.9 },
        variance1: 0.4211,
        variance2: 0.6503,
        covariance: 0.3524,
        correlation: 0.6735,
        pseudoR2: [0.2, 0.15],
        remlDeviance: 383.44,
      },
      latent: { x: false, y: false },
      effects: [],
      k: [],
      xCor: { est: null, se: null, p: null, std: null },
      yCor: { est: null, se: null, p: null, std: null },
      fit: nofit,
      distFit: nofit,
      indistFit: nofit,
      test: { chisqDiff: null, dfDiff: null, p: null, scaled: false },
      equalTest: { chisqDiff: null, dfDiff: null, p: null, scaled: false },
      level: 0.95,
      boot: 0,
      warnings: [],
      engine: { package: 'nlme', version: '3.1-168' },
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<ap.View result={r} options={O} current />));
    const t = host.textContent!;
    for (const s of [
      'Actor and partner effects (distinguishable dyads, multilevel)',
      'heterogeneous compound symmetry',
      'Intercept, member 2',
      'Partner difference p1 − p2',
      '127.40',
      'Error correlation',
      '0.673',
      '196 persons',
    ])
      expect(t, s).toContain(s);
    act(() => root.unmount());
    host.remove();
  });

  it('shows the effects, k with its patterns, nonindependence and the test of distinguishability', () => {
    const r: ApimResult = {
      n: 100,
      dyads: 'indistinguishable',
      estimation: 'sem',
      latent: { x: false, y: true },
      effects: [est('a', 0.5), est('p', 0.4)],
      k: [{ ...est('k', 0.8), bootLow: 0.3, bootHigh: 1.2 }],
      xCor: { est: 0.3, se: 0.1, p: 0.01, std: 0.4 },
      yCor: { est: 0.2, se: 0.1, p: 0.04, std: 0.25 },
      fit,
      distFit: { ...fit, chisq: 0, df: 0 },
      indistFit: fit,
      test: { chisqDiff: 10, dfDiff: 6, p: 0.12, scaled: false },
      equalTest: { chisqDiff: 12.78, dfDiff: 1, p: 0.0004, scaled: false },
      level: 0.95,
      boot: 1000,
      warnings: [],
      engine: { package: 'lavaan', version: '0.7.3' },
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<ap.View result={r} options={O} current />));
    const t = host.textContent!;
    for (const s of [
      'Actor and partner effects (indistinguishable dyads)',
      'Actor (both members)',
      '95% bootstrap CI',
      'couple (k = 1)',
      'Y1 ↔ Y2 (residuals)',
      'Test of distinguishability',
      'Not significant',
      'Are the actor and partner effects equal?',
      'a = p',
      '12.78',
    ])
      expect(t, s).toContain(s);
    expect(t).not.toContain('actor-only (k = 0)');
    expect(t).not.toContain('χ² (scaled)');
    // MLR: the rows and the difference are labelled as scaled / robust.
    act(() =>
      root.render(
        <ap.View result={{ ...r, test: { ...r.test, scaled: true } }} options={O} current />,
      ),
    );
    const m = host.textContent!;
    for (const s of [
      'χ² (scaled)',
      'CFI (robust)',
      'Difference (scaled LR test)',
      'Satorra–Bentler (2001)',
    ])
      expect(m, s).toContain(s);
    act(() => root.unmount());
  });
});
