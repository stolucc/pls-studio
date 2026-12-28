// Kline (2011), Principles and Practice of Structural Equation Modeling (3rd ed.), printed answers to exercises:
// - chapter 3, exercise 4 (p. 370): the pairwise-deletion covariances of the incomplete data of Table 3.3;
// - chapter 9, exercise 6 (p. 382): the Heywood case of the configural model of Figure 9.8 for the wives of
//   Table 9.8 (n = 103), the intimacy indicator's error variance, −40.282 in LISREL;
// - chapter 8, Table 8.3: the correlation residuals (EQS) of Roth et al.'s recursive path model (N = 373);
// - chapter 8, Table 8.4: the chi-square difference for each of six paths added to that model (EQS).
// Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkAdmissibility } from '../engine/admissibility';
import type { Dataset, ModelSpec } from '../engine/types';
import {
  makeRothExample,
  ROTH_NAMES,
  ROTH_S,
  SABATELLI_NAMES,
  SABATELLI_S,
} from '../examples/kline';
import { asDataset, exactCorrelation } from './exactCorrelation';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { compareModelsR, localFitR } from './cbDiag';
import { specSearchR, type ArrowRef } from './search';
import { near, same } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { chartAnalysis } from '../analyses/charts';
import type { AnalysisCtx } from '../analyses/types';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const F = (name: string, inds: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
});

// Kline (2011), Principles and Practice of SEM (3rd ed.), Table 3.3 and exercise 4 of chapter 3 (answer p. 370):
// the pairwise-deletion covariances of X, Y and W with their pairwise N, and the matrix is not positive definite
// (the Y–W correlation, −10.667 / √(10 × 5.2) = −1.48, is out of bounds). Each variable is an error-free single
// indicator, so the factor (co)variances are the observed ones. lavaan’s pairwise ML rescales the pairwise
// (N − 1)-covariances by (N − 1)/N, N the 7 cases.
describe('Kline (2011), Table 3.3: pairwise covariances and the matrix that is not positive definite', () => {
  const kline = {
    names: ['X', 'Y', 'W'],
    cols: [
      Float64Array.from([42, 34, 22, NaN, 24, 16, 30]),
      Float64Array.from([8, 10, 12, 14, 16, NaN, NaN]),
      Float64Array.from([13, 12, NaN, 8, 7, 10, 10]),
    ],
  };
  const single = (vars: string[]): ModelSpec => ({
    constructs: vars.map((v) => ({ ...F(`f${v}`, [v]), fixedLoadings: { [v]: 1 } })),
    paths: [],
    covariances: vars.flatMap((a, i) =>
      vars.slice(i + 1).map((b) => ({ a: `f${a}`, b: `f${b}`, kind: 'construct' as const })),
    ),
  });
  const rescale = 7 / 6;
  it.each([
    ['X', 'Y', 86.4, 10.0, -26.333],
    ['X', 'W', 86.4, 5.2, 15.9],
  ] as const)(
    '%s and %s: the variances and covariance of the answer to exercise 4',
    async (a, b, va, vb, cov) => {
      const r = await estimateCbLavaan(kline, single([a, b]), 'pairwise', 'ML');
      const est = (lhs: string, rhs: string) =>
        r.estimates.find(
          (e) =>
            e.op === '~~' && ((e.lhs === lhs && e.rhs === rhs) || (e.lhs === rhs && e.rhs === lhs)),
        )!.est;
      near(`pairwise variance of ${a}`, est(`f${a}`, `f${a}`) * rescale, va, 5e-4);
      near(`pairwise variance of ${b}`, est(`f${b}`, `f${b}`) * rescale, vb, 5e-4);
      near(`pairwise covariance of ${a} and ${b}`, est(`f${a}`, `f${b}`) * rescale, cov, 5e-4);
    },
    900_000,
  );
  it('all three: refused, the pairwise covariance matrix is not positive definite', async () => {
    await expect(
      estimateCbLavaan(kline, single(['X', 'Y', 'W']), 'pairwise', 'ML'),
    ).rejects.toThrow(/not positive.definite/);
  }, 900_000);
});

// LISREL fits the unbiased covariance matrix with N − 1 (lavaan’s likelihood = "wishart"); with lavaan’s default
// (the matrix rescaled by (N − 1)/N) the estimate is −39.892, 102/103 of LISREL’s. Without equality constraints
// across groups the wives’ estimates are those of the wives alone.
describe('Kline (2011), chapter 9, exercise 6: the Heywood case for the wives (LISREL −40.282)', () => {
  const data: Dataset = { names: SABATELLI_NAMES, cols: [], moments: { S: SABATELLI_S, n: 103 } };
  const spec: ModelSpec = {
    constructs: [F('Marital', ['problems', 'intimacy']), F('FOE', ['father', 'mother', 'both'])],
    paths: [],
    likelihood: 'wishart',
  };
  it('the negative error variance of intimacy as LISREL gives it, and the card calls the solution inadmissible', async () => {
    const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
    const e = r.estimates.find(
      (x) => x.op === '~~' && x.lhs === 'intimacy' && x.rhs === 'intimacy',
    )!;
    // (−40.2826 here: within .001, LISREL’s convergence criterion for a solution at a boundary-crossing estimate)
    near('error variance of intimacy (LISREL, N − 1)', e.est, -40.282, 1e-3);
    const a = checkAdmissibility(r);
    const neg = a.findings.filter((f) => f.kind === 'negative-variance');
    same('negative variances found', neg.length, 1);
    same('the indicator responsible', neg[0].params[0], 'intimacy');
    expect(a.status).not.toBe('ok');
  }, 900_000);
});

// Table 8.3, top: the correlation residuals EQS computes (the covariance residuals divided by the observed standard
// deviations, lavaan’s cor.bentler) for the path model of Figure 8.1 fitted to Table 3.4. The card’s z statistics are
// lavResiduals’ tests of these correlation residuals, not LISREL’s standardized covariance residuals in the bottom
// part of the table, so only the top part is compared.
describe('Kline (2011), Table 8.3: correlation residuals of Roth et al.’s path model (EQS)', () => {
  it('every correlation residual to the printed digit', async () => {
    const ex = makeRothExample(DEFAULT_SETTINGS);
    const r = await localFitR(
      {
        data: ex.data,
        spec: toSpec(ex.model),
        missing: 'casewise',
        estimator: 'ML',
        interaction: 'product',
      },
      { tests: [], base: 'standard' },
    );
    const b = r.blocks[0];
    const at = (x: string, y: string) => {
      const i = b.names.indexOf(x);
      const j = b.names.indexOf(y);
      return b.residual[Math.max(i, j)][Math.min(i, j)] as number;
    };
    // (Kline’s variable order: exercise, hardiness, fitness, stress, illness; the lower triangle and illness’s diagonal)
    const printed: [string, string, number][] = [
      ['hardy', 'exercise', 0],
      ['fitness', 'exercise', 0],
      ['fitness', 'hardy', 0.082],
      ['stress', 'exercise', -0.057],
      ['stress', 'hardy', 0],
      ['stress', 'fitness', -0.133],
      ['illness', 'exercise', 0.015],
      ['illness', 'hardy', -0.092],
      ['illness', 'fitness', -0.041],
      ['illness', 'stress', 0.033],
      ['illness', 'illness', 0.02],
    ];
    for (const [x, y, want] of printed)
      near(`correlation residual ${x}–${y}`, at(x, y), want, 5e-4);
  }, 900_000);
});

// Table 8.4, third column: χ²D(1) for each omitted direct effect added to the Roth et al. model and refitted in EQS
// (normal ML with N − 1: lavaan’s likelihood = "wishart"; with lavaan’s default each value is 373/372 of it). The card
// compares the diagram (model 1) with the saved alternative; here the model with the path is the alternative, and
// the card finds the original nested in it.
describe('Kline (2011), Table 8.4: chi-square differences for six added paths (EQS)', () => {
  const ex = makeRothExample(DEFAULT_SETTINGS);
  // (sampleCovRescale is for matrix input; with raw data the wishart likelihood fits the unbiased matrix)
  const { sampleCovRescale: _rescale, ...rothSpec } = toSpec(ex.model);
  const base: ModelSpec = { ...rothSpec, likelihood: 'wishart' };
  // (the card needs raw data: 373 rows whose unbiased covariance matrix is Table 3.4’s exactly)
  const sd = ROTH_S.map((row, i) => Math.sqrt(row[i]));
  const R = ROTH_S.map((row, i) => row.map((v, j) => v / (sd[i] * sd[j])));
  const raw = exactCorrelation(R, 373).map((row) => row.map((v, j) => v * sd[j] * Math.sqrt(372)));
  const data = asDataset(ROTH_NAMES, raw);
  const added: [string, string, number][] = [
    ['stress', 'fitness', 5.41],
    ['fitness', 'stress', 5.157],
    ['hardy', 'fitness', 2.943],
    ['hardy', 'illness', 2.471],
    ['exercise', 'stress', 1.275],
    ['exercise', 'illness', 0.577],
  ];
  it.each(added)(
    '%s → %s: χ²D(1) = %s',
    async (from, to, want) => {
      const alternative: ModelSpec = { ...base, paths: [...base.paths, { from, to }] };
      const r = await compareModelsR(
        { data, spec: base, missing: 'casewise', estimator: 'ML', interaction: 'product' },
        alternative,
        'auto',
      );
      near('χ² of the original model (Kline: 11.078)', r.fit1.chisq!, 11.078, 5e-4);
      same('the original nested in the one with the path', String(r.net.nested12), 'true');
      same('df of the difference', r.lrt.df!, 1);
      // (within .001: fitness → stress gives 5.1563 for the printed 5.157, EQS’s convergence; the others within .0005)
      near(`χ²D(1), ${from} → ${to}`, r.lrt.chisq!, want, 1e-3);
    },
    900_000,
  );

  // The specification search card on the same table: the four paths that do not involve fitness and stress together
  // on the diagram (df 1) and all four optional. Of its 16 models, the one without any is Roth et al.'s (χ² 11.078),
  // and the four with one path each have χ² = 11.078 − χ²D(1) of Table 8.4.
  it('specification search: the models with none or one of four added paths, as Table 8.4', async () => {
    const four = added.slice(2);
    const optional: ArrowRef[] = four.map(([from, to]) => ({ type: 'path', from, to }));
    const diagram: ModelSpec = {
      ...base,
      paths: [...base.paths, ...four.map(([from, to]) => ({ from, to }))],
    };
    const r = await specSearchR(
      { data, spec: diagram, missing: 'casewise', estimator: 'ML', interaction: 'product' },
      optional,
    );
    same('models searched', r.models.length, 16);
    const none = r.models.find((m) => m.keep.every((k) => !k))!;
    near('χ² without the four paths (Kline: 11.078)', none.chisq!, 11.078, 5e-4);
    same('its df', none.df!, 5);
    four.forEach(([from, to, d], j) => {
      const one = r.models.find((m) => m.keep.every((k, i) => k === (i === j)))!;
      near(`χ² with ${from} → ${to} only (11.078 − ${d})`, one.chisq!, 11.078 - d, 1e-3);
      same(`df with ${from} → ${to} only`, one.df!, 4);
    });
  }, 900_000);
});

// Figure 3.2 (p. 61): a stem-and-leaf plot of N = 64 scores (M = 12.73, SD = 2.51) and its box plot: the 25th and
// 75th percentiles 11 and 13.75, the median 12, the lowest and highest scores that are not extreme 10 and 17, and the
// outlier 27. The stem-and-leaf gives the scores: six 10s, fifteen 11s, fourteen 12s, thirteen 13s, five 14s, five
// 15s, four 16s, one 17 and one 27. Kline's percentiles are at position (n + 1)p (13 + .75 for the 75th); Tukey's
// hinges would put the upper edge at 13.5.
describe('Kline (2011), Figure 3.2: the box plot of 64 scores', () => {
  const counts: [number, number][] = [
    [10, 6],
    [11, 15],
    [12, 14],
    [13, 13],
    [14, 5],
    [15, 5],
    [16, 4],
    [17, 1],
    [27, 1],
  ];
  const scores = counts.flatMap(([v, k]) => Array<number>(k).fill(v));
  const data: Dataset = { names: ['score'], cols: [Float64Array.from(scores)] };
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: DEFAULT_SETTINGS,
    pls: null,
    projectName: 'Kline',
  };
  it('quartiles at (n + 1)p: 11, 12, 13.75, whiskers 10 and 17, the outlier 27; M 12.73, SD 2.51', async () => {
    same('N', scores.length, 64);
    near('M', scores.reduce((s, x) => s + x, 0) / 64, 12.73, 5e-3);
    const m = scores.reduce((s, x) => s + x, 0) / 64;
    near('SD', Math.sqrt(scores.reduce((s, x) => s + (x - m) ** 2, 0) / 63), 2.51, 5e-3);
    const o = {
      ...chartAnalysis.defaults(ctx),
      kind: 'box' as const,
      x: 'score',
      boxQuartiles: 'type6' as const,
    };
    expect(chartAnalysis.blocked(o, ctx)).toBeNull();
    const r = await chartAnalysis.run(o, ctx, () => {});
    if (r.kind !== 'box') throw new Error('not a box plot');
    const [b] = r.boxes;
    same('n', b.n, 64);
    near('25th percentile', b.q1, 11, 1e-12);
    near('median', b.median, 12, 1e-12);
    near('75th percentile', b.q3, 13.75, 1e-12);
    same('lowest score not extreme', b.lo, 10);
    same('highest score not extreme', b.hi, 17);
    same('outliers', b.outliers.join(' '), '27');
    // (the default, Tukey's hinges, differs: the upper hinge is the median of the upper 32 scores, 13.5)
    const hinges = await chartAnalysis.run({ ...o, boxQuartiles: 'hinges' }, ctx, () => {});
    if (hinges.kind !== 'box') throw new Error('not a box plot');
    near('upper hinge', hinges.boxes[0].q3, 13.5, 1e-12);
  });
});
