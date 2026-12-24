// Mulder, J. D., & Hamaker, E. L. (2021), "Three extensions of the random intercept cross-lagged panel model",
// Structural Equation Modeling 28(4), 638–648: the RI-CLPM card (R ps_riclpm) on the paper's simulated data (the
// tutorial's repository, pinned commit, no licence stated: downloaded to .cache by npm run data:fetch, not kept
// here) against the printed results.
//   Basic model (p. 641): the standardised lagged effects, the random intercepts' correlation, χ²(21) = 25.81; equal
//   lagged effects over time χ²(33) = 90.97, Δχ²(12) = 65.16.
//   Extension 1 (p. 643): a time-invariant predictor on the observed scores, its effects equal over waves
//   Δχ²(8) = 8.91, p = .350; on the random intercepts, standardised .27 and .24.
//   Extension 2 (p. 644): two groups χ²(42) = 45.64; lagged effects equal across groups χ²(58) = 54.80,
//   Δχ²(16) = 9.162, p = .907.
//   Extension 3 (pp. 645–646): three indicators per wave; weak invariance Δχ²(16) = 10.12, p = .861; strong
//   Δχ²(16) = 21.64, p = .155; random intercepts at the latent level Δχ²(18) = 17.23, p = .508.
// The time-invariant outcome (on the random intercepts, on the within-person parts) is not printed in the paper:
// against the tutorial's own lavaan code (RICLPM3.ext1, RICLPM4.ext1) run in desktop lavaan 0.7-3.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import {
  RICLPM_DATA,
  RICLPM_MG_DATA,
  RICLPM_MI_DATA,
  RICLPM_Z_DATA,
} from '../examples/remote/source';
import { remoteTestData } from '../examples/testData';
import { cite, near, same } from '../validation/record';
import { riclpmR, type RiclpmInput, type RiclpmResult } from './longitudinal';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const PAPER = {
  label:
    'Mulder, J. D., & Hamaker, E. L. (2021). Three extensions of the random intercept cross-lagged panel model. Structural Equation Modeling, 28(4), 638–648',
  url: 'https://doi.org/10.1080/10705511.2020.1784738',
};
const X = ['x1', 'x2', 'x3', 'x4', 'x5'];
const Y = ['y1', 'y2', 'y3', 'y4', 'y5'];

const run = (data: Dataset, extra: Partial<RiclpmInput> = {}) =>
  riclpmR(data, { x: X, y: Y, equal: false, estimator: 'ML', missing: 'fiml', ...extra });

const est = (r: RiclpmResult, lhs: string, op: string, rhs: string, group?: number) => {
  const e = r.estimates.find(
    (x) =>
      x.lhs === lhs && x.op === op && x.rhs === rhs && (group === undefined || x.group === group),
  );
  expect(e, `${lhs} ${op} ${rhs}`).toBeTruthy();
  return e!;
};

describe('Mulder & Hamaker (2021): the basic RI-CLPM', () => {
  it('reproduces the standardised lagged effects and the equal-over-time test', async () => {
    cite({ ...PAPER, label: `${PAPER.label}, p. 641` });
    const data = remoteTestData(RICLPM_DATA);
    const r = await run(data);
    near('χ²', r.fit.chisq!, 25.81, 0.005);
    same('df', r.fit.df!, 21);
    // x: sleep problems, y: anxiety. α: x on x, δ: y on y, β: x → y (standardised, two decimals as printed).
    const PRINTED: [string, string, number][] = [
      ['wx2', 'wx1', 0.29],
      ['wx3', 'wx2', 0.24],
      ['wx4', 'wx3', 0.27],
      ['wx5', 'wx4', 0.29],
      ['wy2', 'wy1', 0.004],
      ['wy3', 'wy2', 0.25],
      ['wy4', 'wy3', 0.29],
      ['wy5', 'wy4', 0.4],
      ['wy2', 'wx1', 0.15],
      ['wy3', 'wx2', 0.1],
      ['wy4', 'wx3', 0.11],
      ['wy5', 'wx4', 0.08],
    ];
    for (const [lhs, rhs, v] of PRINTED)
      near(
        `standardised ${lhs} ~ ${rhs}`,
        est(r, lhs, '~', rhs).std,
        v,
        v === 0.004 ? 0.0006 : 0.005,
      );
    near('random intercepts’ correlation', est(r, 'RIx', '~~', 'RIy').std, 0.59, 0.005);
    near('random intercepts’ covariance', est(r, 'RIx', '~~', 'RIy').est, 0.01, 0.0006);
    near('its SE', est(r, 'RIx', '~~', 'RIy').se!, 0.001, 0.0006);

    const eq = await run(data, { equal: true });
    near('equal over time: χ²', eq.fit.chisq!, 90.97, 0.005);
    same('equal over time: df', eq.fit.df!, 33);
    near('Δχ²', eq.fit.chisq! - r.fit.chisq!, 65.16, 0.01);
  }, 900_000);
});

describe('Mulder & Hamaker (2021), Extension 1: a time-invariant predictor and outcome', () => {
  it('tests the predictor’s effects equal over waves and gives its effects on the random intercepts', async () => {
    cite({ ...PAPER, label: `${PAPER.label}, Extension 1, p. 643` });
    const data = remoteTestData(RICLPM_Z_DATA);
    const free = await run(data, { predictors: ['z1'], predictorOn: 'observed' });
    const t = free.tests?.find((x) => x.key === 'predictor');
    expect(t).toBeTruthy();
    near('Δχ², effects equal over waves', t!.chisqDiff, 8.91, 0.005);
    same('Δdf', t!.dfDiff, 8);
    near('p', t!.p, 0.35, 0.0006);
    // Free per wave: every wave's score on z1, for both variables.
    for (const v of [...X, ...Y]) expect(est(free, v, '~', 'z1').se).not.toBeNull();

    const ri = await run(data, { predictors: ['z1'], predictorOn: 'intercepts' });
    near('standardised RIx ~ z1', est(ri, 'RIx', '~', 'z1').std, 0.27, 0.005);
    near('standardised RIy ~ z1', est(ri, 'RIy', '~', 'z1').std, 0.24, 0.005);
    // The constraint over waves and the effect on the random intercepts are the same model (p. 643).
    const eq = await run(data, { predictors: ['z1'], predictorOn: 'observedEqual' });
    near('equal over waves = on the random intercepts: χ²', eq.fit.chisq!, ri.fit.chisq!, 1e-4);
    same('df', eq.fit.df!, ri.fit.df!);
    near('equal-over-waves χ² = the test’s other model', t!.fit.chisq!, eq.fit.chisq!, 1e-4);
    // No CLPM comparison where the predictor works through the random intercepts.
    expect(ri.comparison).toBeUndefined();
  }, 900_000);

  it('predicts a time-invariant outcome as the tutorial’s code does', async () => {
    cite({
      label:
        'Mulder & Hamaker (2021), the RI-CLPM tutorial’s lavaan code (RICLPM3.ext1, RICLPM4.ext1) run in desktop lavaan 0.7-3',
      url: 'https://jeroendmulder.github.io/RI-CLPM/lavaan.html',
    });
    const data = remoteTestData(RICLPM_Z_DATA);
    // RICLPM3.ext1: z2 on the random intercepts, z1 on the observed scores equal over waves.
    const onRi = await run(data, {
      predictors: ['z1'],
      predictorOn: 'observedEqual',
      outcomes: ['z2'],
      outcomeOn: 'intercepts',
    });
    near('outcome on the random intercepts: χ²', onRi.fit.chisq!, 47.724, 0.001);
    same('df', onRi.fit.df!, 38);
    expect(est(onRi, 'z2', '~', 'RIx').se).not.toBeNull();
    // RICLPM4.ext1: z2 on every wave's within-person part.
    const onWithin = await run(data, {
      predictors: ['z1'],
      predictorOn: 'observedEqual',
      outcomes: ['z2'],
      outcomeOn: 'within',
    });
    near('outcome on the within-person parts: χ²', onWithin.fit.chisq!, 37.387, 0.001);
    same('df', onWithin.fit.df!, 30);
    expect(est(onWithin, 'z2', '~', 'wy5').se).not.toBeNull();
  }, 900_000);
});

describe('Mulder & Hamaker (2021), Extension 2: multiple groups', () => {
  it('tests the lagged effects equal across the groups', async () => {
    cite({ ...PAPER, label: `${PAPER.label}, Extension 2, p. 644` });
    const data = remoteTestData(RICLPM_MG_DATA);
    const free = await run(data, { group: 'G' });
    near('free across groups: χ²', free.fit.chisq!, 45.64, 0.005);
    same('df', free.fit.df!, 42);
    expect(free.groups?.length).toBe(2);
    expect(est(free, 'wx2', '~', 'wx1', 2).se).not.toBeNull();
    const t = free.tests?.find((x) => x.key === 'group');
    expect(t).toBeTruthy();
    near('equal across groups: χ²', t!.fit.chisq!, 54.8, 0.005);
    same('df', t!.fit.df!, 58);
    near('Δχ²', t!.chisqDiff, 9.162, 0.002);
    same('Δdf', t!.dfDiff, 16);
    near('p', t!.p, 0.907, 0.0006);

    const eq = await run(data, { group: 'G', groupEqual: true });
    near('chosen equal: χ²', eq.fit.chisq!, 54.8, 0.005);
    const a1 = est(eq, 'wx2', '~', 'wx1', 1).est;
    near('equal across groups: same lagged effect', est(eq, 'wx2', '~', 'wx1', 2).est, a1, 1e-8);
  }, 900_000);
});

describe('Mulder & Hamaker (2021), Extension 3: the multiple-indicator RI-CLPM', () => {
  it('tests weak and strong invariance over time and the random intercepts at the latent level', async () => {
    cite({ ...PAPER, label: `${PAPER.label}, Extension 3, pp. 645–646` });
    const data = remoteTestData(RICLPM_MI_DATA);
    // Wave by wave: x11, x12, x13 (wave 1), x21, … — the tutorial's x{wave}{indicator}.
    const wise = (v: string) =>
      [1, 2, 3, 4, 5].flatMap((t) => [1, 2, 3].map((j) => `${v}${t}${j}`));
    const r = await riclpmR(data, {
      x: wise('x'),
      y: wise('y'),
      equal: false,
      indicators: 3,
      invariance: 'strong',
      estimator: 'ML',
      missing: 'fiml',
    });
    const step = (l: string) => r.steps!.find((s) => s.level === l)!;
    expect(r.steps?.map((s) => s.level)).toEqual(['configural', 'weak', 'strong', 'latent']);
    // The tutorial's RICLPM1–4.ext3 in desktop lavaan 0.7-3: χ² 332.627 (363), 342.743 (379), 364.379 (395), 381.605 (413).
    same('configural df', step('configural').fit.df!, 363);
    near('weak: Δχ²', step('weak').chisqDiff!, 10.12, 0.005);
    same('weak: Δdf', step('weak').dfDiff!, 16);
    near('weak: p', step('weak').p!, 0.861, 0.0006);
    near('strong: Δχ²', step('strong').chisqDiff!, 21.64, 0.005);
    same('strong: Δdf', step('strong').dfDiff!, 16);
    near('strong: p', step('strong').p!, 0.155, 0.0006);
    near('latent: Δχ²', step('latent').chisqDiff!, 17.23, 0.005);
    same('latent: Δdf', step('latent').dfDiff!, 18);
    near('latent: p', step('latent').p!, 0.508, 0.0006);
    // The reported model is the step chosen.
    near('reported = strong', r.fit.chisq!, step('strong').fit.chisq!, 1e-8);
    expect(est(r, 'wy5', '~', 'wx4').se).not.toBeNull();
    expect(est(r, 'RIx1', '~~', 'RIy3')).toBeTruthy();
  }, 1_200_000);
});
