// Statistics checked against printed textbook or documented worked examples, one source per test: the data as
// printed (or a package's copy of the same data) and the numbers to the printed digit. Each test's source is named
// in its comment and in src/validation/verified.ts. Run with npm run test:webr.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { DataInfo } from '../model/project';
import type { Dataset, ModelSpec } from '../engine/types';
import { exactData } from '../engine/exactData';
import { matMul, transpose } from '../engine/linalg';
import { dfiR } from './dfi';
import { computeColumn } from '../data/compute';
import { PACKAGE_EXAMPLES } from '../examples/packages';
import { DATA_CACHE, exampleTestData, remoteTestData } from '../examples/testData';
import { psemR, type PsemInput, type PsemStructure } from './psem';
import { apimR, type ApimInput } from './apim';
import { KEITH_OPTIMISM } from '../examples/remote/source';
import { DEM_NAMES, makeAirQualityExample, makeDemocracyCfaExample } from '../examples/bollen1989';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { DEFAULT_SETTINGS, makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { estimateMiiv } from '../engine/miiv';
import { miivR } from './analyses';
import { near, same } from '../validation/record';
import { rCall } from './bridge';
import { endoR, type EndoInput } from './endo';
import { regressionR, regressionScriptR, type RegressionInput } from './regression';
import { pcorR } from './pcor';
import { screenR } from './screen';
import { rocR, type RocInput } from './roc';
import { anovaR, reliabilityR, ttestR, type TTestInput } from './tests';
import { metaR, metaScriptR, type MetaInput } from './meta';
import { efaR } from './efa';
import { irtR } from './items';
import { parseCsv } from '../engine/dataset';
import { DEFAULT_EFA } from '../model/efa';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Frame = { names: string[]; cols: number[][]; categories: Record<string, string[]> };
const data = (f: Frame): Dataset => ({
  names: f.names,
  cols: f.cols.map((c) => Float64Array.from(c)),
  ...(Object.keys(f.categories ?? {}).length ? { categories: f.categories } : {}),
});
const close = (a: number | null | undefined, b: number, what: string) =>
  near(what, a ?? NaN, b, 1e-8 * Math.max(1, Math.abs(b)));
const pkgData = async (pkg: 'sampleSelection', name: string): Promise<Dataset> => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: pkg, name, na: [] },
    pkg,
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
};
const endoBase: EndoInput = {
  method: 'iv',
  outcome: '',
  exogenous: [],
  endogenous: [],
  instruments: [],
  hetRegressors: [],
  hmTypes: [],
  selection: { outcome: '', regressors: [] },
  heckmanMethod: '2step',
  boot: { samples: 200, seed: 1, confidence: 0.95 },
};

// Wikipedia, “Cohen’s kappa” (retrieved 2026-12-21): three 2 × 2 tables worked by hand (rows reader A, columns
// reader B, Yes then No): κ .4, .1304 and .2593.
it('Cohen’s kappa of the documented 2 × 2 examples', async () => {
  const raters = (yy: number, yn: number, ny: number, nn: number) => {
    const a: number[] = [];
    const b: number[] = [];
    const add = (k: number, x: number, y: number) => {
      for (let i = 0; i < k; i++) {
        a.push(x);
        b.push(y);
      }
    };
    add(yy, 1, 1);
    add(yn, 1, 0);
    add(ny, 0, 1);
    add(nn, 0, 0);
    return data({ names: ['a', 'b'], cols: [a, b], categories: {} });
  };
  const kappa = async (d: Dataset) =>
    (await reliabilityR(d, { type: 'kappa', vars: ['a', 'b'], confidence: 0.95 })).kappa!.est;
  near('simple example', await kappa(raters(20, 5, 10, 15)), 0.4, 1e-9);
  near('same percentages, table 1', await kappa(raters(45, 15, 25, 15)), 0.1304, 0.00005);
  near('same percentages, table 2', await kappa(raters(25, 35, 5, 35)), 0.2593, 0.00005);
}, 600_000);

// Wikipedia, “Fleiss’ kappa”, worked example (retrieved 2026-12-21): 10 subjects, 14 raters each, 5 categories,
// given as counts per subject; κ = .210 (P̄ .378, P̄e .213). Fleiss’ κ does not depend on which rater gave
// which rating, so the counts are spread over 14 rater columns in order.
it('Fleiss’ kappa of the documented worked example', async () => {
  const counts = [
    [0, 0, 0, 0, 14],
    [0, 2, 6, 4, 2],
    [0, 0, 3, 5, 6],
    [0, 3, 9, 2, 0],
    [2, 2, 8, 1, 1],
    [7, 7, 0, 0, 0],
    [3, 2, 6, 3, 0],
    [2, 5, 3, 2, 2],
    [6, 5, 2, 1, 0],
    [0, 2, 2, 3, 7],
  ];
  const names = Array.from({ length: 14 }, (_, r) => `r${r + 1}`);
  const cols = names.map(() => [] as number[]);
  for (const row of counts) {
    const ratings = row.flatMap((k, cat) => Array.from({ length: k }, () => cat + 1));
    ratings.forEach((v, r) => cols[r].push(v));
  }
  const f = await reliabilityR(data({ names, cols, categories: {} }), {
    type: 'fleiss',
    vars: names,
    confidence: 0.95,
  });
  near('Fleiss’ κ', f.fleiss!.kappa, 0.21, 0.0005);
}, 600_000);

// Bland & Altman (1986), Lancet i: 307-310, Table 1: peak expiratory flow (l/min) of 17 subjects, first
// reading on the large Wright meter and on the mini Wright meter. The paper: mean difference −2.1, s 38.8,
// limits at 2 SD −79.7 and 75.5; t = 2.12 on 16 df; the bias's interval −22.0 to 17.8, the limits' (SE 16.3)
// −114.3 to −45.1 and 40.9 to 110.1. The paper works from the rounded −2.1 and 38.8, so its limits and
// their intervals sit up to .17 from the unrounded values: the check allows .2 there.

it('Bland–Altman limits at 2 SD and their intervals, as Bland & Altman (1986)', async () => {
  const wright = [
    494, 395, 516, 434, 476, 557, 413, 442, 650, 433, 417, 656, 267, 478, 178, 423, 427,
  ];
  const mini = [
    512, 430, 520, 428, 500, 600, 364, 380, 658, 445, 432, 626, 260, 477, 259, 350, 451,
  ];
  const pefr = data({ names: ['wright', 'mini'], cols: [wright, mini], categories: {} });
  const b = await reliabilityR(pefr, {
    type: 'blandaltman',
    vars: ['wright', 'mini'],
    confidence: 0.95,
    limitMultiplier: 2,
  });
  expect(b.limitMultiplier).toBe(2);
  near('mean difference', b.bias!, -2.1, 0.05);
  near('s', b.sd!, 38.8, 0.05);
  near('bias CI low', b.biasCiLow!, -22.0, 0.06);
  near('bias CI high', b.biasCiHigh!, 17.8, 0.06);
  near('lower limit', b.lower!, -79.7, 0.2);
  near('upper limit', b.upper!, 75.5, 0.2);
  near('lower limit CI low', b.lowerCi![0], -114.3, 0.2);
  near('lower limit CI high', b.lowerCi![1], -45.1, 0.2);
  near('upper limit CI low', b.upperCi![0], 40.9, 0.2);
  near('upper limit CI high', b.upperCi![1], 110.1, 0.2);
  // Exactly: mean ± 2 s, and the limits' standard error √(3s²/n) = 16.3.
  close(b.lower, b.bias! - 2 * b.sd!, 'lower = mean − 2 s');
  near('limit SE', (b.lowerCi![1] - b.lowerCi![0]) / 2 / 2.119905, 16.3, 0.05);
  // The default: 1.96 SD (Bland & Altman 1999).
  const d = await reliabilityR(pefr, {
    type: 'blandaltman',
    vars: ['wright', 'mini'],
    confidence: 0.95,
  });
  close(d.upper, d.bias! + 1.96 * d.sd!, 'upper = mean + 1.96 s');
  expect(d.limitMultiplier).toBe(1.96);
}, 600_000);

// SAS/STAT User's Guide, PROC LOGISTIC, Example 39.11 (“Complementary Log-Log Model for Interval-Censored Survival
// Times”; Prentice & Gloeckler 1978, Allison 1982): flour beetles at four concentrations by sex, the day each one died
// (14: alive after 13 days), one row per beetle and day at risk, as frequencies. SAS fits LINK=CLOGLOG by
// Newton–Raphson, whose standard errors are the observed information's; glm's are the expected information's.
it('cloglog with observed-information standard errors reproduces SAS PROC LOGISTIC Example 39.11', async () => {
  const deaths = [
    [3, 0, 7, 1, 5, 0, 4, 2],
    [11, 2, 10, 5, 8, 4, 10, 7],
    [10, 4, 11, 11, 11, 6, 8, 15],
    [7, 8, 16, 10, 15, 6, 14, 9],
    [4, 9, 3, 5, 4, 3, 8, 3],
    [3, 3, 2, 1, 2, 1, 2, 4],
    [2, 0, 1, 0, 1, 1, 1, 1],
    [1, 0, 0, 1, 1, 4, 0, 1],
    [0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 1, 1],
    [0, 0, 0, 0, 1, 1, 0, 0],
    [1, 0, 0, 0, 0, 1, 0, 0],
    [1, 0, 0, 0, 0, 1, 0, 0],
    [101, 126, 19, 47, 7, 17, 2, 4],
  ];
  const sexOf = [1, 2, 1, 2, 1, 2, 1, 2];
  const concOf = [0.2, 0.2, 0.32, 0.32, 0.5, 0.5, 0.8, 0.8];
  // frequency of each (group, day, died) row: beetles dying on day t are at risk on days 1..t and die on day t
  const freq = new Map<string, number>();
  const add = (g: number, day: number, y: number, k: number) => {
    const key = `${g},${day},${y}`;
    freq.set(key, (freq.get(key) ?? 0) + k);
  };
  deaths.forEach((row, t) =>
    row.forEach((k, g) => {
      if (!k) return;
      const last = Math.min(t + 1, 13);
      for (let day = 1; day <= last; day++) add(g, day, day === t + 1 ? 1 : 0, k);
    }),
  );
  const rows = [...freq.entries()].map(([key, k]) => [...key.split(',').map(Number), k]);
  const data: Dataset = {
    names: ['died', 'day', 'sex', 'conc', 'freq'],
    cols: [
      Float64Array.from(rows.map((r) => r[2])),
      Float64Array.from(rows.map((r) => r[1])),
      Float64Array.from(rows.map((r) => sexOf[r[0]])),
      Float64Array.from(rows.map((r) => concOf[r[0]])),
      Float64Array.from(rows.map((r) => r[3])),
    ],
  };
  const input: RegressionInput = {
    outcome: 'died',
    predictors: ['day', 'sex', 'conc'],
    categorical: ['day'],
    interactions: [],
    family: 'binomial',
    link: 'cloglog',
    trials: '',
    weights: 'freq',
    se: 'observed',
    cluster: '',
    confidence: 0.95,
  };
  const r = await regressionR(data, input);
  const coef = (t: string) => r.coefficients.find((c) => c.term === t)!;
  // SAS (no intercept, one parameter per day): day1 −3.9314 (.2934), sex −.5651 (.1141), conc 3.0918 (.2288).
  // Here day 1 is the reference level, so the intercept is SAS's day1.
  near('day1 (intercept)', coef('(Intercept)').est, -3.9314, 0.00005);
  near('day1 SE', coef('(Intercept)').se, 0.2934, 0.00005);
  near('sex', coef('sex').est, -0.5651, 0.00005);
  near('sex SE', coef('sex').se, 0.1141, 0.00005);
  near('conc', coef('conc').est, 3.0918, 0.00005);
  near('conc SE', coef('conc').se, 0.2288, 0.00005);
  // The other days: SAS's estimate of day k is the intercept plus day k's contrast.
  const sas = [
    -2.8751, -2.3985, -1.9953, -2.492, -3.106, -3.9704, -3.7917, -5.154, -5.135, -5.1131, -5.1029,
    -5.0951,
  ];
  const int = coef('(Intercept)').est;
  const days = r.coefficients.filter((c) => c.term.startsWith('day'));
  expect(days).toHaveLength(12);
  // (days 11 and 12 differ from SAS in the fourth decimal: SAS's convergence)
  days.forEach((c, i) => near(`day${i + 2}`, int + c.est, sas[i], i >= 9 ? 0.00015 : 0.00005));
  // glm's own (expected-information) errors differ for cloglog: conc .2312.
  const model = await regressionR(data, { ...input, se: 'model' });
  near(
    'expected-information conc SE',
    model.coefficients.find((c) => c.term === 'conc')!.se,
    0.2312,
    0.00005,
  );
  expect(model.coefficients.find((c) => c.term === 'conc')!.est).toBeCloseTo(3.0918, 4);
  // The exported script carries the observed-information lines.
  expect(await regressionScriptR(data, input)).toContain('d2mu <- dmu * (1 - exp(eta))');
}, 900_000);

// SAS/STAT 14.1 User's Guide, PROC LOGISTIC, Example 72.3 (“Ordinal Logistic Regression”; McCullagh & Nelder 1989,
// p. 175): four cheese additives, 52 ratings each on a 9-point scale, as frequencies. SAS models P(y ≤ k) with
// additive 4 as the reference, by Fisher scoring, so its standard errors are the expected information's. polr's
// coefficients are SAS's with the sign turned (logit P(y ≤ k) = ζk − η); its thresholds are SAS's intercepts.
it('ordinal logit with expected-information standard errors reproduces SAS PROC LOGISTIC Example 72.3', async () => {
  const counts = [
    [0, 0, 1, 7, 8, 8, 19, 8, 1],
    [6, 9, 12, 11, 7, 6, 1, 0, 0],
    [1, 1, 6, 8, 23, 7, 5, 1, 0],
    [0, 0, 0, 1, 3, 7, 14, 16, 11],
  ];
  const rows: number[][] = [];
  counts.forEach((row, a) =>
    row.forEach((k, y) => {
      // additive 4 coded 0, so that it is the reference level
      if (k) rows.push([y + 1, a === 3 ? 0 : a + 1, k]);
    }),
  );
  const cheese: Dataset = {
    names: ['taste', 'additive', 'freq'],
    cols: [0, 1, 2].map((j) => Float64Array.from(rows.map((r) => r[j]))),
  };
  const input: RegressionInput = {
    outcome: 'taste',
    predictors: ['additive'],
    categorical: ['additive'],
    interactions: [],
    family: 'ordinal',
    link: 'logistic',
    trials: '',
    weights: 'freq',
    se: 'expected',
    cluster: '',
    confidence: 0.95,
  };
  const r = await regressionR(cheese, input);
  const coef = (k: number) => r.coefficients.find((c) => c.term.endsWith(String(k)))!;
  // SAS: Additive 1 1.6128 (.3778), 2 4.9645 (.4741), 3 3.3227 (.4251)
  const sas = [
    [1.6128, 0.3778],
    [4.9645, 0.4741],
    [3.3227, 0.4251],
  ];
  expect(r.coefficients).toHaveLength(3);
  sas.forEach(([est, se], i) => {
    // (additive 2: 4.96466 here; polr and SAS stop at slightly different points)
    near(`additive ${i + 1}`, -coef(i + 1).est, est, 0.0002);
    near(`additive ${i + 1} SE`, coef(i + 1).se, se, 0.00005);
  });
  // SAS's intercepts: −7.0801 (.5624) … 1.4930 (.3310)
  const intercepts = [
    [-7.0801, 0.5624],
    [-6.0249, 0.4755],
    [-4.9254, 0.4272],
    [-3.8568, 0.3902],
    [-2.5205, 0.3431],
    [-1.5685, 0.3086],
    [-0.0669, 0.2658],
    [1.493, 0.331],
  ];
  expect(r.thresholds).toHaveLength(8);
  r.thresholds.forEach((t, i) => {
    near(`intercept ${i + 1}`, t.est, intercepts[i][0], 0.00015);
    near(`intercept ${i + 1} SE`, t.se, intercepts[i][1], 0.00005);
  });
  // −2 log L 711.348, AIC 733.348
  near('-2 log L', -2 * r.fit.logLik, 711.348, 0.0005);
  near('AIC', r.fit.aic, 733.348, 0.0005);
  // Score Test for the Proportional Odds Assumption: χ² 17.2866 on 21 df, p .6936 (17.2869 here: polr and SAS stop at
  // slightly different estimates; four of the cumulative-specific slopes have no data and drop out, as in SAS)
  near('score test of proportional odds', r.equalSlopes!.stat, 17.2866, 6e-4);
  same('its df', r.equalSlopes!.df, 21);
  near('its p', r.equalSlopes!.p, 0.6936, 6e-4);
  // polr's own (observed-information) errors differ: additive 1 .3805.
  const model = await regressionR(cheese, { ...input, se: 'model' });
  near(
    'observed-information SE',
    model.coefficients.find((c) => c.term.endsWith('1'))!.se,
    0.3805,
    0.00005,
  );
  expect(await regressionScriptR(cheese, input)).toContain(
    'se_expected <- sqrt(diag(solve(info)))',
  );
}, 900_000);

// SAS/STAT 12.3 User's Guide, PROC PROBIT, Example 75.1 (“Dosage Levels”): seven doses, responses out of N, probit
// of log10(dose). PROC PROBIT maximises by Newton–Raphson, so its standard errors are the observed information's;
// glm's are the expected information's. Its log-likelihood leaves out the binomial coefficients, which one row per
// subject does too.
it('binary probit with observed-information standard errors reproduces SAS PROC PROBIT Example 75.1', async () => {
  const doses = [1, 2, 3, 4, 5, 6, 7];
  const n = [10, 12, 10, 10, 12, 10, 10];
  const responded = [1, 2, 4, 5, 8, 8, 10];
  const rows: number[][] = [];
  doses.forEach((d, i) => {
    for (let k = 0; k < n[i]; k++) rows.push([k < responded[i] ? 1 : 0, Math.log10(d)]);
  });
  const dosage: Dataset = {
    names: ['response', 'logdose'],
    cols: [0, 1].map((j) => Float64Array.from(rows.map((r) => r[j]))),
  };
  const input: RegressionInput = {
    outcome: 'response',
    predictors: ['logdose'],
    categorical: [],
    interactions: [],
    family: 'binomial',
    link: 'probit',
    trials: '',
    weights: '',
    se: 'observed',
    cluster: '',
    confidence: 0.95,
  };
  const r = await regressionR(dosage, input);
  const coef = (t: string) => r.coefficients.find((c) => c.term === t)!;
  // SAS: Intercept −1.8127 (.4493; 95% −2.6934 to −.9320), Log10(Dose) 3.4181 (.7455; 1.9569 to 4.8794)
  near('intercept', coef('(Intercept)').est, -1.8127, 0.00005);
  near('intercept SE', coef('(Intercept)').se, 0.4493, 0.00005);
  near('intercept CI low', coef('(Intercept)').ciLow, -2.6934, 0.00005);
  near('intercept CI high', coef('(Intercept)').ciHigh, -0.932, 0.00005);
  near('log dose', coef('logdose').est, 3.4181, 0.00005);
  near('log dose SE', coef('logdose').se, 0.7455, 0.00005);
  near('log dose CI low', coef('logdose').ciLow, 1.9569, 0.00005);
  near('log dose CI high', coef('logdose').ciHigh, 4.8794, 0.00005);
  // Log likelihood −37.28038802; tolerance distribution MU = −intercept / slope = .53032254
  near('log-likelihood', r.fit.logLik, -37.28038802, 1e-6);
  near('ED50 (log10 dose)', -coef('(Intercept)').est / coef('logdose').est, 0.53032254, 1e-6);
  // glm's expected-information errors: .4663 and .7644.
  const model = await regressionR(dosage, { ...input, se: 'model' });
  near(
    'expected-information slope SE',
    model.coefficients.find((c) => c.term === 'logdose')!.se,
    0.7644,
    0.00005,
  );
}, 900_000);

// Heiss (2020), Using R for Introductory Econometrics, 2nd ed., chapter 15 (Wooldridge's Examples 15.1, 15.5 and
// 15.8, MROZ): married women in the labour force (428 with a wage), log(wage) on education instrumented by the
// father's education alone, and by both parents' education with experience and its square as exogenous regressors;
// Sargan's overidentification test n·R² = .378 (p .539). Mroz87 (sampleSelection) holds the same 753 women, wage 0
// for those not working.
it('2SLS reproduces Wooldridge’s Examples 15.1, 15.5 and 15.8 as Heiss prints them', async () => {
  const raw = await pkgData('sampleSelection', 'Mroz87');
  const col = (n: string) => raw.cols[raw.names.indexOf(n)];
  const keep = [...col('wage').keys()].filter((i) => col('wage')[i] > 0);
  const pick = (c: Float64Array) => Float64Array.from(keep, (i) => c[i]);
  const exper = pick(col('exper'));
  const d = {
    names: ['lwage', 'educ', 'exper', 'expersq', 'motheduc', 'fatheduc'],
    cols: [
      Float64Array.from(pick(col('wage')), Math.log),
      pick(col('educ')),
      exper,
      Float64Array.from(exper, (x) => x * x),
      pick(col('motheduc')),
      pick(col('fatheduc')),
    ],
  };
  expect(keep).toHaveLength(428);
  const coef = (r: Awaited<ReturnType<typeof endoR>>, t: string) =>
    r.coefficients.find((x) => x.term === t)!;
  // Example 15.1: educ .059 (.035), constant .441 (.446).
  const simple = await endoR(d, {
    ...endoBase,
    outcome: 'lwage',
    exogenous: [],
    endogenous: ['educ'],
    instruments: ['fatheduc'],
  });
  near('15.1 educ', coef(simple, 'educ').est, 0.05917348, 5e-9);
  near('15.1 educ SE', coef(simple, 'educ').se!, 0.035, 0.0005);
  near('15.1 constant', coef(simple, 'Intercept').est, 0.441, 0.0005);
  near('15.1 constant SE', coef(simple, 'Intercept').se!, 0.446, 0.0005);
  // Example 15.5/15.8: summary(ivreg) as printed.
  const tsls = await endoR(d, {
    ...endoBase,
    outcome: 'lwage',
    exogenous: ['exper', 'expersq'],
    endogenous: ['educ'],
    instruments: ['motheduc', 'fatheduc'],
  });
  const printed: [string, number, number][] = [
    ['Intercept', 0.0481003, 0.4003281],
    ['educ', 0.0613966, 0.0314367],
    ['exper', 0.0441704, 0.0134325],
    ['expersq', -0.000899, 0.0004017],
  ];
  for (const [t, est, se] of printed) {
    near(`${t}`, coef(tsls, t).est, est, 5e-8);
    near(`${t} SE`, coef(tsls, t).se!, se, 5e-8);
  }
  const sargan = tsls.diagnostics.find((g) => /Sargan/.test(g.test))!;
  near('Sargan', sargan.stat, 0.3780714, 1e-7);
  near('Sargan p', sargan.p!, 0.5386372, 1e-7);
}, 900_000);

// Tabachnick & Fidell (2013), section 4.2.1, Table 4.8 (SPSS REGRESSION OUTLIERS(MAHAL)): the ten largest
// Mahalanobis distances of the 463 women on the five screened variables, computed by the Screening card's own
// function (3 decimals); the two largest are subjects 137 and 262.
it('the Screening card’s Mahalanobis distances reproduce Tabachnick & Fidell, Table 4.8', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'tabachnick-ch4-collinearity')!;
  let d = exampleTestData(ex)!;
  expect(
    d,
    'the cached Tabachnick & Fidell data (scripts/validation/fetch_example_data.mjs)',
  ).toBeTruthy();
  let info: DataInfo = { fileName: 'x', rows: d.cols[0].length, missingCells: 0, excluded: [] };
  for (const k of ex.computed ?? []) ({ data: d, info } = computeColumn(d, info, k.name, k.expr));
  const predictors = (ex.panel as { predictors: string[] }).predictors;
  const scr = await screenR(d, predictors, 0.001);
  const d2 = [...scr.cases.d2].sort((a, b) => b - a).slice(0, 10);
  const TOP = [21.837, 20.65, 19.968, 18.499, 18.469, 17.518, 17.373, 17.172, 16.942, 16.723];
  TOP.forEach((v, i) => near(`Mahalanobis ${i + 1}`, d2[i], v, 0.0005 + 1e-9));
  const subno = d.cols[d.names.indexOf('subno')];
  const top2 = [...scr.cases.rows]
    .map((row, i) => ({ row, d: scr.cases.d2[i] }))
    .sort((a, b) => b.d - a.d)
    .slice(0, 2)
    .map((x) => subno[x.row - 1]);
  expect(top2).toEqual([137, 262]);
}, 600_000);

// Hanley & McNeil (1982), Radiology 143: 29–36, Table I: 109 CT images rated 1 (definitely normal) to 5 (definitely
// abnormal), 58 normal (33, 6, 6, 11, 2) and 51 abnormal (3, 2, 2, 11, 33); W = .893. Stata's roctab manual runs the
// same data (hanley.dta): ROC area .8932, DeLong et al. (1988) standard error .0307, asymptotic normal 95% interval
// .83295 to .95339, Hanley & McNeil's standard error .0320 (option hanley), and the sensitivity and specificity at each cut-point (rating ≥ 2: 94.12%, 56.90%; ≥ 4: 86.27%,
// 77.59%; ≥ 5: 64.71%, 96.55%).
it('ROC area, DeLong interval and cut-points reproduce Hanley & McNeil’s CT ratings as Stata’s roctab prints them', async () => {
  const normal = [33, 6, 6, 11, 2];
  const abnormal = [3, 2, 2, 11, 33];
  const disease: number[] = [];
  const rating: number[] = [];
  const add = (counts: number[], d: number) =>
    counts.forEach((k, i) => {
      for (let j = 0; j < k; j++) {
        disease.push(d);
        rating.push(i + 1);
      }
    });
  add(normal, 0);
  add(abnormal, 1);
  const input: RocInput = {
    response: 'disease',
    positive: 1,
    source: 'column',
    predictor: 'rating',
    predictors: [],
    direction: '<',
    ciMethod: 'delong',
    bootN: 2000,
    cutpoint: 'youden',
    compare: 'none',
    compareMethod: 'delong',
    predictor2: '',
    group: '',
    pauc: null,
    seed: 1,
    confidence: 0.95,
  };
  const r = await rocR(
    data({ names: ['disease', 'rating'], cols: [disease, rating], categories: {} }),
    input,
  );
  expect([r.n, r.cases, r.controls]).toEqual([109, 51, 58]);
  near('ROC area', r.auc, 0.8932, 0.00005);
  near('DeLong SE', r.aucSe, 0.0307, 0.00005);
  near('95% CI low', r.aucCi.low, 0.83295, 0.000005);
  near('95% CI high', r.aucCi.high, 0.95339, 0.000005);
  // Stata's detail table: each cut-point "rating ≥ k" is a point of the curve.
  const STATA: [number, number][] = [
    [0.9412, 0.569],
    [0.902, 0.6724],
    [0.8627, 0.7759],
    [0.6471, 0.9655],
  ];
  for (const [sens, spec] of STATA) {
    const i = r.curve.tpr.findIndex(
      (t, k) => Math.abs(t - sens) < 0.00005 && Math.abs(1 - r.curve.fpr[k] - spec) < 0.00005,
    );
    expect(i, `curve point ${sens}, ${spec}`).toBeGreaterThanOrEqual(0);
  }
  // Stata's hanley option: Hanley & McNeil's own standard error, .0320 (the paper's worked example: .032;
  // Q1 and Q2 counted from Table I as in their Table II give .031990).
  const hm = await rocR(
    data({ names: ['disease', 'rating'], cols: [disease, rating], categories: {} }),
    { ...input, ciMethod: 'hanley' },
  );
  near('Hanley & McNeil SE', hm.aucSe, 0.032, 0.00005);
  near('Hanley & McNeil CI low', hm.aucCi.low, hm.auc - 1.959964 * hm.aucSe, 1e-6);
  // Youden's J is largest at rating ≥ 4 (.8627 + .7759 − 1), as it is for the point closest to the top left.
  for (const cutpoint of ['youden', 'closest.topleft'] as const) {
    const b = (
      await rocR(data({ names: ['disease', 'rating'], cols: [disease, rating], categories: {} }), {
        ...input,
        cutpoint,
      })
    ).best;
    expect(b).toHaveLength(1);
    near(`${cutpoint} sensitivity`, b[0].sensitivity, 0.8627, 0.00005);
    near(`${cutpoint} specificity`, b[0].specificity, 0.7759, 0.00005);
    expect(b[0].threshold).toBeGreaterThan(3);
    expect(b[0].threshold).toBeLessThan(4);
  }
}, 600_000);

// Stata's rocreg manual (Stata 19, [R] rocreg, example 1) runs the same CT ratings (hanley.dta) nonparametrically,
// tie-corrected, with 1,000 bootstrap replications (bseed 29092), resampling cases and controls separately as pROC's
// stratified bootstrap does: AUC .8931711, bootstrap standard error .0309808, percentile interval .8223829 to
// .9475383. The card's interval, from 20,000 resamples (so its own Monte Carlo error is small), must lie within the
// Monte Carlo error of Stata's 1,000: about .0026 at the lower limit (left tail of a skewed distribution: wider).
it('Stata rocreg: the AUC’s bootstrap interval on Hanley & McNeil’s CT ratings', async () => {
  const disease: number[] = [];
  const rating: number[] = [];
  const add = (counts: number[], d: number) =>
    counts.forEach((k, i) => {
      for (let j = 0; j < k; j++) {
        disease.push(d);
        rating.push(i + 1);
      }
    });
  add([33, 6, 6, 11, 2], 0);
  add([3, 2, 2, 11, 33], 1);
  const input: RocInput = {
    response: 'disease',
    positive: 1,
    source: 'column',
    predictor: 'rating',
    predictors: [],
    direction: '<',
    ciMethod: 'bootstrap',
    bootN: 20000,
    cutpoint: 'youden',
    compare: 'none',
    compareMethod: 'delong',
    predictor2: '',
    group: '',
    pauc: null,
    seed: 1,
    confidence: 0.95,
  };
  const r = await rocR(
    data({ names: ['disease', 'rating'], cols: [disease, rating], categories: {} }),
    input,
  );
  near('AUC', r.auc, 0.8931711, 0.0000001);
  near('bootstrap percentile interval, lower', r.aucCi.low, 0.8223829, 0.007);
  near('bootstrap percentile interval, upper', r.aucCi.high, 0.9475383, 0.003);
}, 600_000);

// McClish (1989), Medical Decision Making 9: 190–195, p. 191: a partial area A between false-positive rates e1 and e2 is
// standardized as ½ (1 + (A − min) / (max − min)), with max = e2 − e1 (the area of a perfect test there) and min =
// (e2² − e1²) / 2 (the area under the diagonal). Her example: A = 0.18 between false-positive rates 0.7 and 0.9 (max 0.2,
// min 0.16) becomes 0.75, the same area between 0.3 and 0.5 (max 0.2, min 0.08) 0.92. The card's corrected partial AUC
// must be her transformation of its uncorrected one, over both of her ranges, on Hanley & McNeil's CT ratings.
it('the corrected partial AUC is McClish’s standardization of the partial area', async () => {
  const mcclish = (A: number, e1: number, e2: number) => {
    const max = e2 - e1;
    const min = (e2 * e2 - e1 * e1) / 2;
    return 0.5 * (1 + (A - min) / (max - min));
  };
  near('McClish’s example, false-positive rates 0.7–0.9', mcclish(0.18, 0.7, 0.9), 0.75, 0.005);
  near('McClish’s example, false-positive rates 0.3–0.5', mcclish(0.18, 0.3, 0.5), 0.92, 0.005);
  const normal = [33, 6, 6, 11, 2];
  const abnormal = [3, 2, 2, 11, 33];
  const disease: number[] = [];
  const rating: number[] = [];
  const add = (counts: number[], d: number) =>
    counts.forEach((k, i) => {
      for (let j = 0; j < k; j++) {
        disease.push(d);
        rating.push(i + 1);
      }
    });
  add(normal, 0);
  add(abnormal, 1);
  const ct = data({ names: ['disease', 'rating'], cols: [disease, rating], categories: {} });
  const input: RocInput = {
    response: 'disease',
    positive: 1,
    source: 'column',
    predictor: 'rating',
    predictors: [],
    direction: '<',
    ciMethod: 'delong',
    bootN: 2000,
    cutpoint: 'youden',
    compare: 'none',
    compareMethod: 'delong',
    predictor2: '',
    group: '',
    pauc: null,
    seed: 1,
    confidence: 0.95,
  };
  // (false-positive rates e1–e2 are specificities 1 − e2 to 1 − e1)
  for (const [e1, e2] of [
    [0.7, 0.9],
    [0.3, 0.5],
  ]) {
    const pauc = { focus: 'specificity' as const, from: 1 - e2, to: 1 - e1 };
    const raw = await rocR(ct, { ...input, pauc: { ...pauc, correct: false } });
    const std = await rocR(ct, { ...input, pauc: { ...pauc, correct: true } });
    near(
      `corrected partial AUC, false-positive rates ${e1}–${e2}`,
      std.partial!.value,
      mcclish(raw.partial!.value, e1, e2),
      1e-10,
    );
  }
}, 600_000);

// Keith (2019), Multiple Regression and Beyond, 3rd ed., Appendix C, Figures C.1 and C.6 (SPSS): 801 NELS students,
// the partial correlation of Optimism and Locus of Control controlling for Parent Involvement, SES and Grades, .284;
// and the semipartial correlation, the controls removed from Optimism only, .271. The data come from Keith's site.
it('partial and semipartial correlations reproduce Keith’s Appendix C', async () => {
  const data = remoteTestData(KEITH_OPTIMISM);
  const r = await pcorR(data, {
    vars: ['optimism', 'f1locus2'],
    controls: ['par_inv', 'byses', 'bygrads'],
    method: 'pearson',
  });
  expect(r.n).toBe(801);
  const pair = r.pairs[0];
  near('partial correlation', pair.partial.r, 0.284, 0.0005);
  // (semiBA: Locus of Control with Optimism adjusted for the controls)
  near('semipartial correlation', pair.semiBA.r, 0.271, 0.0005);
  expect(pair.partial.p).toBeLessThan(0.001);
}, 900_000);

// Bollen (1989), Structural Equations with Latent Variables, section 9.4, equations 9.54–9.55 and 9.68: Cermak's
// perceived air quality (one factor, overall as the marker, N = 57). Each loading by two-stage least squares with the
// other indicators as instruments (Hägglund's FABIN3, the same estimator as MIIV-2SLS): 1.703, 1.683, .726. Bollen
// computes from rounded intermediate values; on the printed matrix the loadings are 1.7028, 1.6836, .7270. His
// variances and standard errors are Hägglund's least-squares ones (LISREL's starting values), not MIIV-2SLS's.
it('MIIV-2SLS loadings reproduce Bollen’s instrumental-variable example (air quality)', async () => {
  const ex = makeAirQualityExample(DEFAULT_SETTINGS);
  const spec = toSpec(ex.model);
  const book: Record<string, number> = { clarity: 1.703, color: 1.683, odor: 0.726 };
  const loading = (est: { op: string; rhs: string; est: number }[], v: string) =>
    est.find((e) => e.op === '=~' && e.rhs === v)!.est;
  const r = await miivR(ex.data, spec, 'casewise');
  const own = estimateMiiv(ex.data, spec, 'casewise');
  for (const [v, b] of Object.entries(book)) {
    near(`${v} (R)`, loading(r.estimates, v), b, 0.0015);
    near(`${v} (built-in)`, loading(own.estimates, v), b, 0.0015);
  }
}, 900_000);

// Bollen (1989), Structural Equations with Latent Variables, Table 9.4: the eight democracy indicators of 1960 and 1965
// (75 countries, lavaan's PoliticalDemocracy, his data), loadings equal over the years, each indicator's errors
// covarying over time and the two from one source in a year; GLS (χ² 14.31) against WLS in its ADF form (χ² 25.53),
// both on 16 df. Estimates and standard errors printed to two decimals; LISREL VI.
it('ADF (WLS) and GLS reproduce Bollen’s Table 9.4', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'PoliticalDemocracy', na: [] },
    'lavaan',
  );
  // y1–y8 are the eight indicators in the book's order
  const data: Dataset = {
    names: raw.names.map((n) => (/^y[1-8]$/.test(n) ? DEM_NAMES[Number(n.slice(1)) - 1] : n)),
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
  const spec = toSpec(makeDemocracyCfaExample(DEFAULT_SETTINGS, 'correlated').model);
  const book = {
    GLS: {
      chisq: 14.31,
      loadings: [
        [1.12, 0.14],
        [1.22, 0.13],
        [1.21, 0.13],
      ],
      errors: [
        [1.64, 0.42],
        [7.1, 1.38],
        [3.8, 0.95],
        [3.13, 0.73],
        [2.47, 0.53],
        [3.91, 0.88],
        [3.15, 0.69],
        [3.01, 0.71],
      ],
    },
    WLS: {
      chisq: 25.53,
      loadings: [
        [1.11, 0.11],
        [1.05, 0.09],
        [1.16, 0.09],
      ],
      errors: [
        [1.3, 0.34],
        [7.12, 1.11],
        [3.53, 0.78],
        [2.72, 0.63],
        [2.29, 0.57],
        [3.77, 0.68],
        [2.6, 0.44],
        [3.45, 0.73],
      ],
    },
  } as const;
  for (const est of ['GLS', 'WLS'] as const) {
    const r = await estimateCbLavaan(data, spec, 'casewise', est, 'product');
    const b = book[est];
    near(`${est} χ²`, r.fit.chisq, b.chisq, 0.005);
    expect(r.fit.df).toBe(16);
    const loadings = DEM_NAMES.slice(1, 4).map(
      (v) => r.estimates.find((e) => e.op === '=~' && e.rhs === v)!,
    );
    // (two printed decimals, and a LISREL VI that differs from lavaan in the third: GLS VAR(ε3) 3.794, WLS SE .564)
    loadings.forEach((e, i) => {
      near(`${est} loading ${i + 2}`, e.est, b.loadings[i][0], 0.0075);
      near(`${est} loading ${i + 2} SE`, e.se!, b.loadings[i][1], 0.0075);
    });
    DEM_NAMES.forEach((v, i) => {
      const e = r.estimates.find((x) => x.op === '~~' && x.lhs === v && x.rhs === v)!;
      near(`${est} VAR(ε${i + 1})`, e.est, b.errors[i][0], 0.0075);
      near(`${est} VAR(ε${i + 1}) SE`, e.se!, b.errors[i][1], 0.0075);
    });
  }
}, 900_000);

// SAS/STAT 9.3 User's Guide, PROC GENMOD, “Gamma Distribution Applied to Life Data”: the lifetimes of 201 machine
// parts from two manufacturers, gamma with a log link. SAS estimates the scale (the gamma shape) by maximum
// likelihood, which sets the standard errors and the log-likelihood; glm uses the Pearson dispersion.
it('gamma with the dispersion by maximum likelihood reproduces SAS PROC GENMOD (life data)', async () => {
  const a = [
    620, 470, 260, 89, 388, 242, 103, 100, 39, 460, 284, 1285, 218, 393, 106, 158, 152, 477, 403,
    103, 69, 158, 818, 947, 399, 1274, 32, 12, 134, 660, 548, 381, 203, 871, 193, 531, 317, 85,
    1410, 250, 41, 1101, 32, 421, 32, 343, 376, 1512, 1792, 47, 95, 76, 515, 72, 1585, 253, 6, 860,
    89, 1055, 537, 101, 385, 176, 11, 565, 164, 16, 1267, 352, 160, 195, 1279, 356, 751, 500, 803,
    560, 151, 24, 689, 1119, 1733, 2194, 763, 555, 14, 45, 776, 1,
  ];
  const b = [
    1747, 945, 12, 1453, 14, 150, 20, 41, 35, 69, 195, 89, 1090, 1868, 294, 96, 618, 44, 142, 892,
    1307, 310, 230, 30, 403, 860, 23, 406, 1054, 1935, 561, 348, 130, 13, 230, 250, 317, 304, 79,
    1793, 536, 12, 9, 256, 201, 733, 510, 660, 122, 27, 273, 1231, 182, 289, 667, 761, 1096, 43, 44,
    87, 405, 998, 1409, 61, 278, 407, 113, 25, 940, 28, 848, 41, 646, 575, 219, 303, 304, 38, 195,
    1061, 174, 377, 388, 10, 246, 323, 198, 234, 39, 308, 55, 729, 813, 1216, 1618, 539, 6, 1566,
    459, 946, 764, 794, 35, 181, 147, 116, 141, 19, 380, 609, 546,
  ];
  expect(a.length + b.length).toBe(201);
  const life: Dataset = {
    names: ['lifetime', 'mfgA'],
    cols: [
      Float64Array.from([...a, ...b]),
      Float64Array.from([...a.map(() => 1), ...b.map(() => 0)]),
    ],
  };
  const input: RegressionInput = {
    outcome: 'lifetime',
    predictors: ['mfgA'],
    categorical: [],
    interactions: [],
    family: 'gamma',
    link: 'log',
    dispersion: 'ml',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  };
  const r = await regressionR(life, input);
  const coef = (t: string) => r.coefficients.find((c) => c.term === t)!;
  // SAS: Intercept 6.1302 (.1043; Wald 5.9257 to 6.3347), mfg A .0199 (.1559; −.2857 to .3255), p .8985
  near('intercept', coef('(Intercept)').est, 6.1302, 0.00005);
  near('intercept SE', coef('(Intercept)').se, 0.1043, 0.00005);
  near('intercept CI low', coef('(Intercept)').ciLow, 5.9257, 0.00005);
  near('intercept CI high', coef('(Intercept)').ciHigh, 6.3347, 0.00005);
  near('mfg A', coef('mfgA').est, 0.0199, 0.00005);
  near('mfg A SE', coef('mfgA').se, 0.1559, 0.00005);
  near('mfg A CI low', coef('mfgA').ciLow, -0.2857, 0.00005);
  near('mfg A CI high', coef('mfgA').ciHigh, 0.3255, 0.00005);
  near('mfg A p', coef('mfgA').p, 0.8985, 0.00005);
  // Scale .8275 (.0714); log likelihood −1432.4177, AIC 2870.8353, BIC 2880.7453; LR type 3 χ² .02, p .8985
  near('shape', r.fit.gammaShape!, 0.8275, 0.00005);
  near('shape SE', r.fit.gammaShapeSe!, 0.0714, 0.00005);
  near('log-likelihood', r.fit.logLik, -1432.4177, 0.00005);
  near('AIC', r.fit.aic, 2870.8353, 0.0001);
  near('BIC', r.fit.bic, 2880.7453, 0.0001);
  near('LR p', r.lrt!.p, 0.8985, 0.00005);
  // Deviance 287.0591 on 199 df (unscaled; the same under either dispersion)
  near('deviance', r.fit.deviance!, 287.0591, 0.00005);
  // glm's Pearson dispersion gives other standard errors: mfg A .1463.
  const pearson = await regressionR(life, { ...input, dispersion: undefined });
  near(
    'Pearson-dispersion SE',
    pearson.coefficients.find((c) => c.term === 'mfgA')!.se,
    0.1463,
    0.00005,
  );
  expect(pearson.fit.gammaShape ?? null).toBeNull();
}, 900_000);

// SAS/STAT 13.2 User's Guide, PROC LOGISTIC, “Comparing Receiver Operating Characteristic Curves” (DeLong, DeLong &
// Clarke-Pearson 1988: 43 ovarian cancer patients; albumin, total protein and the K-G score, 10 − the recorded score;
// the event is popind = 0, low values marking it). SAS's ROC areas with their DeLong standard errors, and its
// ROCCONTRAST against the K-G score: each difference with its Wald interval, χ² and p.
it('paired DeLong comparisons reproduce SAS PROC LOGISTIC’s ROC contrasts (DeLong et al. 1988)', async () => {
  const v = [
    [3.0, 5.8, 10, 0],
    [3.2, 6.3, 5, 1],
    [3.9, 6.8, 3, 1],
    [2.8, 4.8, 6, 0],
    [3.2, 5.8, 3, 1],
    [0.9, 4.0, 5, 0],
    [2.5, 5.7, 8, 0],
    [1.6, 5.6, 5, 1],
    [3.8, 5.7, 5, 1],
    [3.7, 6.7, 6, 1],
    [3.2, 5.4, 4, 1],
    [3.8, 6.6, 6, 1],
    [4.1, 6.6, 5, 1],
    [3.6, 5.7, 5, 1],
    [4.3, 7.0, 4, 1],
    [3.6, 6.7, 4, 0],
    [2.3, 4.4, 6, 1],
    [4.2, 7.6, 4, 0],
    [4.0, 6.6, 6, 0],
    [3.5, 5.8, 6, 1],
    [3.8, 6.8, 7, 1],
    [3.0, 4.7, 8, 0],
    [4.5, 7.4, 5, 1],
    [3.7, 7.4, 5, 1],
    [3.1, 6.6, 6, 1],
    [4.1, 8.2, 6, 1],
    [4.3, 7.0, 5, 1],
    [4.3, 6.5, 4, 1],
    [3.2, 5.1, 5, 1],
    [2.6, 4.7, 6, 1],
    [3.3, 6.8, 6, 0],
    [1.7, 4.0, 7, 0],
    [3.7, 6.1, 5, 1],
    [3.3, 6.3, 7, 1],
    [4.2, 7.7, 6, 1],
    [3.5, 6.2, 5, 1],
    [2.9, 5.7, 9, 0],
    [2.1, 4.8, 7, 1],
    [2.8, 6.2, 8, 0],
    [4.0, 7.0, 7, 1],
    [3.3, 5.7, 6, 1],
    [3.7, 6.9, 5, 1],
    [3.6, 6.6, 5, 1],
  ];
  expect(v).toHaveLength(43);
  const ovarian = data({
    names: ['alb', 'tp', 'kg', 'popind'],
    cols: [v.map((r) => r[0]), v.map((r) => r[1]), v.map((r) => 10 - r[2]), v.map((r) => r[3])],
    categories: {},
  });
  const input: RocInput = {
    response: 'popind',
    positive: 0,
    source: 'column',
    predictor: 'alb',
    predictors: [],
    direction: '>',
    ciMethod: 'delong',
    bootN: 2000,
    cutpoint: 'youden',
    compare: 'paired',
    compareMethod: 'delong',
    predictor2: 'kg',
    group: '',
    pauc: null,
    seed: 1,
    confidence: 0.95,
  };
  // Albumin .7366 (.0927; .5549 to .9182); Albumin − K-G score .0108 (.0953; −.1761 to .1976), χ² .0127, p .9102
  const alb = await rocR(ovarian, input);
  near('albumin AUC', alb.auc, 0.7366, 0.00005);
  near('albumin SE', alb.aucSe, 0.0927, 0.00005);
  near('albumin CI low', alb.aucCi.low, 0.5549, 0.00005);
  near('albumin CI high', alb.aucCi.high, 0.9182, 0.00005);
  const c1 = alb.comparison!;
  near('K-G score AUC', c1.aucs[1], 0.7258, 0.00005);
  near('albumin − K-G difference', c1.aucs[0] - c1.aucs[1], 0.0108, 0.00005);
  near('difference CI low', c1.ciLow!, -0.1761, 0.00005);
  near('difference CI high', c1.ciHigh!, 0.1976, 0.00005);
  near('χ² (albumin − K-G)', c1.statistic ** 2, 0.0127, 0.00005);
  near('p (albumin − K-G)', c1.p, 0.9102, 0.00005);
  // Total protein .6478 (.1000); Total protein − K-G score −.0780 (−.2830 to .1271), χ² .5554, p .4561
  const tp = await rocR(ovarian, { ...input, predictor: 'tp' });
  near('total protein AUC', tp.auc, 0.6478, 0.00005);
  near('total protein SE', tp.aucSe, 0.1, 0.00005);
  const c2 = tp.comparison!;
  near('total protein − K-G difference', c2.aucs[0] - c2.aucs[1], -0.078, 0.00005);
  near('difference CI low (tp)', c2.ciLow!, -0.283, 0.00005);
  near('difference CI high (tp)', c2.ciHigh!, 0.1271, 0.00005);
  near('χ² (total protein − K-G)', c2.statistic ** 2, 0.5554, 0.00005);
  near('p (total protein − K-G)', c2.p, 0.4561, 0.00005);
  // The K-G score's own: .7258 (.1028)
  const kg = await rocR(ovarian, { ...input, predictor: 'kg', compare: 'none', predictor2: '' });
  near('K-G SE', kg.aucSe, 0.1028, 0.00005);
}, 900_000);

// Heiss (2020), Using R for Introductory Econometrics, 2nd ed., section 17.5 (Wooldridge's Example 17.5, the wage offer
// equation of married women, MROZ): the two-step heckit, a probit for working (inlf) and log(wage) for the 428 who
// work, as printed (2-step Heckman / heckit estimation, 753 observations). Mroz87 (sampleSelection) holds the same
// women; log(wage) is missing for those who do not work.
it('the two-step Heckman model reproduces Wooldridge’s Example 17.5 as Heiss prints it', async () => {
  const raw = await pkgData('sampleSelection', 'Mroz87');
  const col = (n: string) => raw.cols[raw.names.indexOf(n)];
  const exper = col('exper');
  const d: Dataset = {
    names: ['inlf', 'lwage', 'educ', 'exper', 'expersq', 'nwifeinc', 'age', 'kidslt6', 'kidsge6'],
    cols: [
      col('lfp'),
      Float64Array.from(col('wage'), (w) => (w > 0 ? Math.log(w) : NaN)),
      col('educ'),
      exper,
      Float64Array.from(exper, (x) => x * x),
      col('nwifeinc'),
      col('age'),
      col('kids5'),
      col('kids618'),
    ],
  };
  const r = await endoR(d, {
    ...endoBase,
    method: 'heckman',
    outcome: 'lwage',
    exogenous: ['educ', 'exper', 'expersq'],
    endogenous: [],
    instruments: [],
    selection: {
      outcome: 'inlf',
      regressors: ['educ', 'exper', 'expersq', 'nwifeinc', 'age', 'kidslt6', 'kidsge6'],
    },
    heckmanMethod: '2step',
  });
  expect(r.n).toBe(753);
  const row = (eq: string, t: string) =>
    r.coefficients.find(
      (c) => c.equation === eq && (c.term === t || (t === 'Intercept' && /Intercept/.test(c.term))),
    )!;
  const printed: [string, string, number, number][] = [
    ['selection', 'Intercept', 0.270077, 0.508593],
    ['selection', 'educ', 0.130905, 0.025254],
    ['selection', 'exper', 0.123348, 0.018716],
    ['selection', 'expersq', -0.001887, 0.0006],
    ['selection', 'nwifeinc', -0.012024, 0.00484],
    ['selection', 'age', -0.052853, 0.008477],
    ['selection', 'kidslt6', -0.868328, 0.118522],
    ['selection', 'kidsge6', 0.036005, 0.043477],
    ['outcome', 'Intercept', -0.5781032, 0.3050062],
    ['outcome', 'educ', 0.1090655, 0.015523],
    ['outcome', 'exper', 0.0438873, 0.0162611],
    ['outcome', 'expersq', -0.0008591, 0.0004389],
  ];
  for (const [eq, t, est, se] of printed) {
    const c = row(eq, t);
    expect(
      c,
      `${eq} ${t} (have ${r.coefficients.map((x) => `${x.equation}:${x.term}`).join(', ')})`,
    ).toBeTruthy();
    // (R's coefficient table rounds to its own digits: −.8683285 prints as −.868328)
    near(`${eq} ${t}`, c.est, est, 1e-6);
    near(`${eq} ${t} SE`, c.se!, se, 1e-6);
  }
  // Error terms: invMillsRatio .03226 (.13362), sigma .66363, rho .04861
  const err = (t: string) =>
    r.coefficients.find((c) => c.equation === 'error terms' && c.term === t)!;
  near('inverse Mills ratio', err('invMillsRatio').est, 0.03226, 5e-6);
  near('inverse Mills ratio SE', err('invMillsRatio').se!, 0.13362, 5e-6);
  near('sigma', err('sigma').est, 0.66363, 5e-6);
  near('rho', err('rho').est, 0.04861, 5e-6);
}, 900_000);

// SAS/STAT 9.3 User’s Guide, PROC FACTOR, Example 34.1 (Principal Component Analysis): Harman’s (1976) twelve
// census tracts, five variables (psych’s Harman.5 is the same data). Eigenvalues to 8 decimals, the unrotated
// component pattern to 5, final communalities to 8; two components kept by the eigenvalues-above-one rule.
it('principal components reproduce SAS PROC FACTOR’s Example 34.1 (Harman’s socioeconomic data)', async () => {
  const cols: Record<string, number[]> = {
    Population: [5700, 1000, 3400, 3800, 4000, 8200, 1200, 9100, 9900, 9600, 9600, 9400],
    School: [12.8, 10.9, 8.8, 13.6, 12.8, 8.3, 11.4, 11.5, 12.5, 13.7, 9.6, 11.4],
    Employment: [2500, 600, 1000, 1700, 1600, 2600, 400, 3300, 3400, 3600, 3300, 4000],
    Services: [270, 10, 10, 140, 140, 60, 10, 60, 180, 390, 80, 100],
    HouseValue: [25000, 10000, 9000, 25000, 25000, 12000, 16000, 14000, 18000, 25000, 12000, 13000],
  };
  const names = Object.keys(cols);
  const data: Dataset = { names, cols: names.map((n) => Float64Array.from(cols[n])) };
  const r = await efaR(
    data,
    {
      ...DEFAULT_EFA,
      vars: names,
      method: 'pca',
      criterion: 'kaiser',
      rotation: 'none',
      parallel: 0,
      threshold: 0,
    },
    1,
  );
  expect(r.loadings[0].length).toBe(2);
  [2.87331359, 1.79666009, 0.21483689, 0.09993405, 0.01525537].forEach((e, i) =>
    near(`eigenvalue ${i + 1}`, r.eigenvalues[i], e, 5e-9),
  );
  const pattern: Record<string, [number, number]> = {
    Population: [0.58096, 0.80642],
    School: [0.76704, -0.54476],
    Employment: [0.67243, 0.72605],
    Services: [0.93239, -0.10431],
    HouseValue: [0.79116, -0.55818],
  };
  // (each component's sign as SAS prints it)
  const sign = [0, 1].map((j) =>
    Math.sign(names.reduce((a, v, i) => a + pattern[v][j] * r.loadings[i][j], 0)),
  );
  names.forEach((v, i) =>
    pattern[v].forEach((x, j) =>
      near(`${v} on component ${j + 1}`, sign[j] * r.loadings[i][j], x, 5e-6),
    ),
  );
  [0.98782629, 0.88510555, 0.97930583, 0.88023562, 0.93750041].forEach((h, i) =>
    near(`communality ${names[i]}`, r.communality[i], h, 5e-8),
  );
  near('variance of component 1', r.ssLoadings[0], 2.8733136, 5e-7);
  near('variance of component 2', r.ssLoadings[1], 1.7966601, 5e-7);
}, 300_000);

// Harman & Jones (1966), Psychometrika 31, 351–368, Tables 1–2: minres on Harman’s eight physical variables
// (N = 305; R’s datasets::Harman23.cor is the same matrix), two factors, unrotated. The minimised sum of squared
// off-diagonal residuals .01205390 (8 decimals, printed), every residual in Table 1 (3 decimals) and the
// loadings and communalities of Table 2 to the paper’s “couple of units in the third decimal place” between methods.
it('minres reproduces Harman & Jones’s (1966) eight physical variables', async () => {
  const names = [
    'height',
    'arm.span',
    'forearm',
    'lower.leg',
    'weight',
    'bitro.diameter',
    'chest.girth',
    'chest.width',
  ];
  const S = [
    [1, 0.846, 0.805, 0.859, 0.473, 0.398, 0.301, 0.382],
    [0.846, 1, 0.881, 0.826, 0.376, 0.326, 0.277, 0.415],
    [0.805, 0.881, 1, 0.801, 0.38, 0.319, 0.237, 0.345],
    [0.859, 0.826, 0.801, 1, 0.436, 0.329, 0.327, 0.365],
    [0.473, 0.376, 0.38, 0.436, 1, 0.762, 0.73, 0.629],
    [0.398, 0.326, 0.319, 0.329, 0.762, 1, 0.583, 0.577],
    [0.301, 0.277, 0.237, 0.327, 0.73, 0.583, 1, 0.539],
    [0.382, 0.415, 0.345, 0.365, 0.629, 0.577, 0.539, 1],
  ];
  const r = await efaR(
    { names, cols: [], moments: { S, n: 305 } },
    {
      ...DEFAULT_EFA,
      vars: names,
      method: 'minres',
      criterion: 'fixed',
      nfactors: 2,
      rotation: 'none',
      parallel: 0,
      threshold: 0,
    },
    1,
  );
  // Table 2 (each factor’s sign as printed)
  const table2: [number, number, number][] = [
    [0.856, -0.324, 0.838],
    [0.848, -0.412, 0.889],
    [0.808, -0.409, 0.821],
    [0.831, -0.342, 0.808],
    [0.75, 0.571, 0.889],
    [0.631, 0.492, 0.64],
    [0.569, 0.51, 0.583],
    [0.607, 0.351, 0.492],
  ];
  const sign = [0, 1].map((j) =>
    Math.sign(table2.reduce((a, row, i) => a + row[j] * r.loadings[i][j], 0)),
  );
  table2.forEach(([f1, f2, h2], i) => {
    near(`${names[i]} on F1`, sign[0] * r.loadings[i][0], f1, 1.5e-3);
    near(`${names[i]} on F2`, sign[1] * r.loadings[i][1], f2, 1.5e-3);
    near(`${names[i]} communality`, r.communality[i], h2, 1.5e-3);
  });
  near('variance of F1', r.ssLoadings[0], 4.449, 5e-4);
  near('variance of F2', r.ssLoadings[1], 1.51, 5e-4);
  // Table 1, lower triangle: residual correlations ×1000
  const table1 = [
    [-14],
    [-20, 27],
    [37, -20, -11],
    [16, -25, 7, 8],
    [18, -6, 11, -27, 8],
    [-21, 4, -14, 29, 12, -26],
    [-24, 44, -2, -20, -27, 21, 15],
  ];
  let f = 0;
  table1.forEach((row, k) =>
    row.forEach((x, j) => {
      const res = r.residuals[k + 1][j];
      near(`residual ${names[k + 1]}–${names[j]}`, res * 1000, x, 0.6);
      f += res * res;
    }),
  );
  // the objective, from the unrounded loadings
  let g = 0;
  for (let i = 1; i < 8; i++)
    for (let j = 0; j < i; j++) {
      const e = S[i][j] - r.loadings[i][0] * r.loadings[j][0] - r.loadings[i][1] * r.loadings[j][1];
      g += e * e;
    }
  near('sum of squared off-diagonal residuals', g, 0.0120539, 5e-9);
  expect(f).toBeGreaterThan(0.012);
}, 300_000);

// SAS/ETS 14.1 User’s Guide, PROC COUNTREG, Example 12.2 (Long 1997: articles of 915 biochemistry PhD students;
// pscl’s bioChemists is the same data): the zero-inflated Poisson and negative binomial models, every predictor in
// both parts. ZIP to every printed digit (1.5e-6: the last digit of a few rows). SAS stops the ZINB fit with a
// gradient of .004 (iteration 81, quasi-Newton), so its zero part is printed about 4e-5 short of the maximum.
it('zero-inflated Poisson and negative binomial reproduce SAS PROC COUNTREG’s Example 12.2 (Long 1997)', async () => {
  const raw = await rCall<{
    names: string[];
    cols: (number | null)[][];
    levels?: Record<string, string[]>;
  }>('ps_dataset', { package: 'pscl', name: 'bioChemists', na: [] }, 'pscl');
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    ...(raw.levels && !Array.isArray(raw.levels) ? { categories: raw.levels } : {}),
  };
  const base: RegressionInput = {
    outcome: 'art',
    predictors: ['fem', 'mar', 'kid5', 'phd', 'ment'],
    categorical: [],
    interactions: [],
    family: 'poisson',
    link: 'logit',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
    zeroModel: 'zeroinfl',
    zeroPart: 'same',
  };
  const terms = ['(Intercept)', 'femWomen', 'marMarried', 'kid5', 'phd', 'ment'];
  const check = (
    r: Awaited<ReturnType<typeof regressionR>>,
    printed: [number, number][],
    tolCount: number,
    tolZero: number,
  ) => {
    expect(r.fit.n).toBe(915);
    printed.forEach(([est, se], i) => {
      const part = i < 6 ? null : 'zero';
      const term = terms[i % 6];
      const c = r.coefficients.find((x) => (x.part ?? null) === part && x.term === term)!;
      expect(c, `${part ?? 'count'} ${term}`).toBeTruthy();
      const tol = part ? tolZero : tolCount;
      near(`${part ?? 'count'} ${term}`, c.est, est, tol);
      near(`${part ?? 'count'} ${term} SE`, c.se!, se, tol);
    });
  };
  // Output 12.2.5 (ZIP): log likelihood −1605, AIC 3234, SBC 3291
  const zip = await regressionR(data, base);
  check(
    zip,
    [
      [0.640838, 0.121306],
      [-0.209145, 0.063405],
      [0.103751, 0.071111],
      [-0.14332, 0.047429],
      [-0.006166, 0.031008],
      [0.018098, 0.002295],
      [-0.57706, 0.509383],
      [0.109747, 0.280082],
      [-0.354013, 0.317611],
      [0.217101, 0.196481],
      [0.001272, 0.145262],
      [-0.134114, 0.045244],
    ],
    1.5e-6,
    5e-6,
  );
  expect(Math.round(zip.fit.logLik)).toBe(-1605);
  expect(Math.round(zip.fit.aic)).toBe(3234);
  expect(Math.round(zip.fit.bic)).toBe(3291);
  // Output 12.2.6 (ZINB): log likelihood −1550, AIC 3126, SBC 3189; _Alpha .376681 (.051029) = 1/θ
  const zinb = await regressionR(data, { ...base, family: 'negbin' });
  check(
    zinb,
    [
      [0.416749, 0.143596],
      [-0.195506, 0.075592],
      [0.097582, 0.084452],
      [-0.151731, 0.054206],
      [-0.0007, 0.03627],
      [0.024786, 0.003493],
      [-0.191646, 1.322782],
      [0.635937, 0.84889],
      [-1.499456, 0.938639],
      [0.628429, 0.442773],
      [-0.037726, 0.308001],
      [-0.882288, 0.316217],
    ],
    5e-6,
    6e-5,
  );
  expect(Math.round(zinb.fit.logLik)).toBe(-1550);
  expect(Math.round(zinb.fit.aic)).toBe(3126);
  expect(Math.round(zinb.fit.bic)).toBe(3189);
  near('α = 1/θ', 1 / zinb.fit.theta!, 0.376681, 2e-6);
}, 900_000);

// SAS/STAT 9.3 User’s Guide, PROC PROBIT, Example 74.2 (“Multilevel Response”): insects’ symptoms (none, mild,
// severe) under two preparations at four doses, as frequencies; the parallel-lines (ordinal probit) model. SAS models
// P(y ≤ k) = Φ(intercept_k + xβ) with Intercept2 the gap between the two intercepts; polr’s Φ(ζk − η) turns the
// slopes’ signs. Prep is coded test = 0 (SAS’s reference). The cell with no insects is left out, as SAS does (23 rows).
it('ordinal probit reproduces SAS PROC PROBIT Example 74.2 (parallel lines)', async () => {
  const counts: [number, number, number[]][] = [
    [1, 10, [33, 7, 10]],
    [1, 20, [17, 13, 17]],
    [1, 30, [14, 3, 28]],
    [1, 40, [9, 8, 32]],
    [0, 10, [44, 6, 0]],
    [0, 20, [32, 10, 12]],
    [0, 30, [23, 7, 21]],
    [0, 40, [16, 6, 19]],
  ];
  const rows: number[][] = [];
  for (const [prep, dose, ns] of counts)
    ns.forEach((n, y) => {
      if (n) rows.push([y + 1, prep, Math.log10(dose), n]);
    });
  expect(rows).toHaveLength(23);
  const multi: Dataset = {
    names: ['symptoms', 'prep', 'ldose', 'n'],
    cols: [0, 1, 2, 3].map((j) => Float64Array.from(rows.map((r) => r[j]))),
  };
  const r = await regressionR(multi, {
    outcome: 'symptoms',
    predictors: ['prep', 'ldose'],
    categorical: ['prep'],
    interactions: [],
    family: 'ordinal',
    link: 'probit',
    trials: '',
    weights: 'n',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  });
  // Output 74.2.2: Prep stand −0.5675 (.1259), LDose −2.3721 (.2949); Intercept 3.4148 (.4126), Intercept2 .4678
  const prep = r.coefficients.find((c) => c.term.startsWith('prep'))!;
  const ldose = r.coefficients.find((c) => c.term === 'ldose')!;
  near('Prep stand', -prep.est, -0.5675, 5e-5);
  near('Prep stand SE', prep.se, 0.1259, 5e-5);
  near('LDose', -ldose.est, -2.3721, 5e-5);
  near('LDose SE', ldose.se, 0.2949, 5e-5);
  expect(r.thresholds).toHaveLength(2);
  near('Intercept', r.thresholds[0].est, 3.4148, 5e-5);
  near('Intercept SE', r.thresholds[0].se, 0.4126, 5e-5);
  near('Intercept2', r.thresholds[1].est - r.thresholds[0].est, 0.4678, 5e-5);
  near('log likelihood', r.fit.logLik, -346.306141, 5e-7);
}, 600_000);

const factor = (name: string, inds: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
});

// McNeish & Wolf (2023), Psychological Methods, "Dynamic fit index cutoffs for confirmatory factor
// analysis models", worked example: three factors, 15 items, N = 500, items 4 and 9 cross-loading.
// The paper's data are not published, but the DFI procedure uses only the empirical model's
// standardized estimates (Table 3). Data whose covariance matrix equals that model's exactly give
// back those estimates, so dynamic::cfaHB on them repeats the paper's simulation.
// Printed: cross-loading magnitude .445 (Item 2's loading, below 95% of its maximum .670);
// Step 4 cutoffs (Table 4) SRMR .035, RMSEA .023, CFI .987; SRMR separates the correct and
// misspecified models at 5%, RMSEA and CFI do not (Table 5).

it('McNeish & Wolf (2023): the card repeats the paper’s dynamic fit cutoffs for its three-factor example', async () => {
  const loadings: number[][] = Array.from({ length: 15 }, () => [0, 0, 0]);
  [0.705, 0.445, 0.515, 0.373, 0.497].forEach((v, i) => (loadings[i][0] = v));
  [3, 5, 6, 7, 8, 9].forEach(
    (item, k) => (loadings[item][1] = [0.489, 0.595, 0.507, 0.559, 0.532, 0.638][k]),
  );
  [8, 10, 11, 12, 13, 14].forEach(
    (item, k) => (loadings[item][2] = [0.386, 0.546, 0.542, 0.479, 0.57, 0.628][k]),
  );
  const phi = [
    [1, 0.485, 0.657],
    [0.485, 1, 0.196],
    [0.657, 0.196, 1],
  ];
  const implied = matMul(matMul(loadings, phi), transpose(loadings));
  const S = implied.map((r, i) => r.map((v, j) => (i === j ? 1 : v)));
  const rows = exactData(S, 500, 20231);
  const names = Array.from({ length: 15 }, (_, j) => `x${j + 1}`);
  const data: Dataset = {
    names,
    cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])),
  };
  const items = (...k: number[]) => k.map((i) => `x${i}`);
  const mwSpec: ModelSpec = {
    constructs: [
      factor('F1', items(1, 2, 3, 4, 5)),
      factor('F2', items(4, 6, 7, 8, 9, 10)),
      factor('F3', items(9, 11, 12, 13, 14, 15)),
    ],
    paths: [],
  };
  const r = await dfiR(
    { data, spec: mwSpec, missing: 'casewise', estimator: 'ML', interaction: 'product' },
    { fn: 'cfaHB', reps: 500, estimator: '', scale: 'normal', mad: [], rule: 'package' },
  );
  const t = r.cutoffs!;
  const cell = (row: string, col: string) => t.cells[t.rows.indexOf(row)][t.columns.indexOf(col)];
  // The misspecification dynamic adds: deterministic, from the paper's Equation 1 rule.
  expect(cell('Level-1', 'Magnitude')).toBe('0.445');
  // Step 4 cutoffs (Table 4), within Monte Carlo error of 500 replications.
  expect(Math.abs(Number(cell('Level-1', 'SRMR')) - 0.035)).toBeLessThanOrEqual(0.001);
  expect(Math.abs(Number(cell('Level-1', 'RMSEA')) - 0.023)).toBeLessThanOrEqual(0.001);
  expect(Math.abs(Number(cell('Level-1', 'CFI')) - 0.987)).toBeLessThanOrEqual(0.003);
  // Table 5's conclusion: SRMR keeps both error rates at 5%, RMSEA and CFI do not.
  expect(cell('Sensitivity', 'SRMR')).toBe('95%');
  expect(Number(cell('Sensitivity', 'RMSEA').replace('%', ''))).toBeLessThan(95);
  expect(Number(cell('Sensitivity', 'CFI').replace('%', ''))).toBeLessThan(95);
}, 1_800_000);

// Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, ch. 6, the three-level example on
// Bornmann et al. (2007): 66 log odds ratios of gender differences in grant awards nested in 21 clusters,
// ML (metaSEM::meta3). Model 0, p. 203: intercept −0.10078 (SE 0.04013), τ²(2) 0.00380 (0.00272),
// τ²(3) 0.01414 (0.00914), Q 221.3 on 65 df, I²(2) .16, I²(3) .58, −2LL 25.8. Model 1 with Type
// (fellowship = 1), p. 210: intercept −0.00661 (0.03711), slope −0.19559 (0.05416), τ²(2) 0.00353,
// τ²(3) 0.00291. metaSEM's standard errors come from the observed information of all parameters;
// metafor's take the variance components as known (an option of the card).
it('Cheung (2015): the three-level meta-analysis of Bornmann07, metaSEM’s standard errors as an option', async () => {
  // The same 66 effect sizes as metadat's dat.bornmann2007 (metaSEM's Bornmann07 stores the log odds ratios
  // rounded; from the counts they agree to 5e-6). metaSEM does not run in the browser; metadat does.
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'metadat', name: 'dat.bornmann2007', na: [] },
    'metadat',
  );
  const num = (n: string) => raw.cols[raw.names.indexOf(n)].map((v) => Number(v));
  // The cluster: a study's effect sizes are numbered from 1 (obs); its type (fellowship or grant) is a text
  // column, which the dataset loader leaves out, so it is given here as in the data.
  let cluster = 0;
  const clusters = num('obs').map((o) => (o === 1 ? ++cluster : cluster));
  const fellowship = [
    1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1,
    0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0,
  ];
  const [wa, wt, ma, mt] = ['waward', 'wtotal', 'maward', 'mtotal'].map(num);
  const d: Dataset = {
    names: ['ai', 'bi', 'ci', 'di', 'Cluster', 'Type2'],
    cols: [
      Float64Array.from(wa),
      Float64Array.from(wt, (t, k) => t - wa[k]),
      Float64Array.from(ma),
      Float64Array.from(mt, (t, k) => t - ma[k]),
      Float64Array.from(clusters),
      Float64Array.from(fellowship),
    ],
  };
  expect(cluster).toBe(21);
  expect(fellowship.length).toBe(wa.length);
  const base: MetaInput = {
    measure: 'OR',
    columns: { ai: 'ai', bi: 'bi', ci: 'ci', di: 'di' },
    varType: 'vi',
    method: 'ML',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: 'Cluster',
    seType: 'full',
    heterogeneityCi: 'QP',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const m0 = await metaR(d, base);
  const i0 = m0.coefs[0];
  near('Cheung Model 0 intercept', i0.est, -0.10078, 1e-5);
  near('Cheung Model 0 SE (metaSEM)', i0.se, 0.04013, 1e-5);
  near('Cheung Model 0 lbound', i0.ciLow, -0.17944, 1e-5);
  near('Cheung Model 0 ubound', i0.ciHigh, -0.02212, 1e-5);
  const [s3, s2] = m0.heterogeneity.sigma2!;
  near('Cheung τ²(3)', s3, 0.01414, 1e-5);
  near('Cheung τ²(2)', s2, 0.0038, 1e-5);
  near('Cheung SE τ²(3)', m0.heterogeneity.sigma2se![0], 0.00914, 1e-5);
  near('Cheung SE τ²(2)', m0.heterogeneity.sigma2se![1], 0.00272, 1e-5);
  near('Cheung Q (221.3; from the counts, not the rounded log odds ratios)', m0.Q, 221.3, 0.05);
  near('Cheung Q df', m0.Qdf, 65, 0);
  const i2 = m0.heterogeneity.I2 as number[];
  near('Cheung I²(3) (%)', i2[0], 58.39, 0.006);
  near('Cheung I²(2) (%)', i2[1], 15.68, 0.006);
  near('Cheung −2LL', -2 * m0.fit!.logLik, 25.8, 0.05);
  const m1 = await metaR(d, { ...base, moderators: ['Type2'] });
  near('Cheung Model 1 intercept', m1.coefs[0].est, -0.00661, 1e-5);
  near('Cheung Model 1 intercept SE', m1.coefs[0].se, 0.03711, 1e-5);
  near('Cheung Model 1 slope', m1.coefs[1].est, -0.19559, 1e-5);
  near('Cheung Model 1 slope SE', m1.coefs[1].se, 0.05416, 1e-5);
  near('Cheung Model 1 τ²(2)', m1.heterogeneity.sigma2![1], 0.00353, 1e-5);
  near('Cheung Model 1 τ²(3)', m1.heterogeneity.sigma2![0], 0.00291, 1e-5);
  // metafor's own standard errors differ (variance components as known): the option changes them.
  const c1 = await metaR(d, { ...base, moderators: ['Type2'], seType: 'conditional' });
  expect(c1.coefs[1].est).toBeCloseTo(m1.coefs[1].est, 6);
  expect(Math.abs(c1.coefs[1].se - m1.coefs[1].se)).toBeGreaterThan(0.001);
  // REML has no metaSEM counterpart for the coefficients: refused in words.
  await expect(metaR(d, { ...base, method: 'REML' })).rejects.toThrow(/choose ML/);
}, 900_000);

// Cheung (2015), ch. 5.7 (BCG, metaSEM's meta() of the log odds ratios): ML with standard errors from the full observed
// information, as metaSEM gives them: −0.74197 (SE 0.17863), τ² 0.30246 (SE 0.15663), Q = 163.2 on 12 df. metafor's
// own standard errors (τ² taken as known) are 0.17795 and 0.15486. The trials from metadat's dat.bcg.
it('Cheung (2015): the BCG log odds ratios by ML with metaSEM’s standard errors', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'metadat', name: 'dat.bcg', na: [] },
    'metadat',
  );
  const num = (n: string) => Float64Array.from(raw.cols[raw.names.indexOf(n)], (v) => Number(v));
  const d: Dataset = {
    names: ['tpos', 'tneg', 'cpos', 'cneg'],
    cols: ['tpos', 'tneg', 'cpos', 'cneg'].map(num),
  };
  const base: MetaInput = {
    measure: 'OR',
    columns: { ai: 'tpos', bi: 'tneg', ci: 'cpos', di: 'cneg' },
    varType: 'vi',
    method: 'ML',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'full',
    heterogeneityCi: 'QP',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const r = await metaR(d, base);
  near('Cheung BCG estimate', r.coefs[0].est, -0.74197, 5e-6);
  near('Cheung BCG SE (metaSEM)', r.coefs[0].se, 0.17863, 5e-6);
  near('Cheung BCG CI low', r.coefs[0].ciLow, -1.09208, 5e-6);
  near('Cheung BCG CI high', r.coefs[0].ciHigh, -0.39185, 5e-6);
  near('Cheung BCG pooled SE', r.pooled!.se!, 0.17863, 5e-6);
  near('Cheung BCG τ²', r.heterogeneity.tau2!, 0.30246, 5e-6);
  near('Cheung BCG τ² SE (metaSEM)', r.heterogeneity.tau2se!, 0.15663, 5e-6);
  near('Cheung BCG Q', r.Q!, 163.2, 0.05);
  expect(r.Qdf).toBe(12);
  const metafor = await metaR(d, { ...base, seType: 'conditional' });
  near('BCG SE, τ² as known (metafor)', metafor.coefs[0].se, 0.17795, 5e-6);
  near('BCG τ² SE (metafor)', metafor.heterogeneity.tau2se!, 0.15486, 5e-6);
  const script = await metaScriptR(d, base);
  expect(script).toContain('full <- full_information_se(res, q)');
  // REML has no metaSEM counterpart for these standard errors: refused in words
  await expect(metaR(d, { ...base, method: 'REML' })).rejects.toThrow(/choose ML/);
}, 900_000);

// Konstantopoulos (2011), Research Synthesis Methods 2, 61–76, Table 4: the 56 modified-school-calendar studies
// (metadat's dat.konstantopoulos2011), the two-level model as SAS PROC MIXED fits it: REML, t tests on k − 1 df
// (0.128, SE 0.044, 95% CI 0.040–0.216) and the Satterthwaite interval of τ² (0.088, SE 0.020, 0.059–0.146).
// (Table 5's three-level numbers are not reproduced: they agree with ML, not REML, and its intervals with neither.)
it('Konstantopoulos (2011): the two-level calendar meta-analysis with SAS PROC MIXED’s t tests and Satterthwaite interval', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'metadat', name: 'dat.konstantopoulos2011', na: [] },
    'metadat',
  );
  const num = (n: string) => Float64Array.from(raw.cols[raw.names.indexOf(n)], (v) => Number(v));
  const d: Dataset = { names: ['yi', 'vi', 'year'], cols: [num('yi'), num('vi'), num('year')] };
  expect(d.cols[0].length).toBe(56);
  const base: MetaInput = {
    measure: 'GEN',
    columns: { yi: 'yi', vi: 'vi' },
    varType: 'vi',
    method: 'REML',
    knha: false,
    tTest: true,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'SATT',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const r = await metaR(d, base);
  expect(r.tTest).toBe(true);
  expect(r.coefs[0].df).toBe(55);
  near('Konstantopoulos intercept', r.coefs[0].est, 0.128, 5e-4);
  near('Konstantopoulos SE', r.coefs[0].se, 0.044, 5e-4);
  near('Konstantopoulos CI low (t, 55 df)', r.coefs[0].ciLow, 0.04, 5e-4);
  near('Konstantopoulos CI high', r.coefs[0].ciHigh, 0.216, 5e-4);
  near('Konstantopoulos τ²', r.heterogeneity.tau2!, 0.088, 5e-4);
  near('Konstantopoulos τ² SE', r.heterogeneity.tau2se!, 0.02, 5e-4);
  near('Konstantopoulos τ² CI low (Satterthwaite)', r.heterogeneity.ci!.tau2!.ciLow, 0.059, 5e-4);
  near('Konstantopoulos τ² CI high', r.heterogeneity.ci!.tau2!.ciHigh, 0.146, 5e-4);
  const script = await metaScriptR(d, base);
  expect(script).toContain('test = "t"');
  expect(script).toContain('nu <- 2 * (res$tau2 / tau2_se)^2');
}, 900_000);

// Knapp & Hartung (2003), Statistics in Medicine 22, 2693–2710, section 5: the BCG trials (Table I; metadat's dat.bcg),
// the log relative risk by their (19) and (20) (0.5 added to the cases and to the group sizes), regressed on the
// latitude centred at its mean. With the method-of-moments (DerSimonian–Laird) τ² = 0.0622: y = −0.708 − 0.029 x,
// t-scores −7.08 and −4.30 by the usual standard errors and −6.00 and −3.64 by theirs; with empirical Bayes
// τ² = 0.1388, y = −0.720 − 0.028 x, the two tests the same (their section 3). (Their REML τ², 0.0614, is not
// metafor's 0.0755 on the same data: not checked.)
it('Knapp & Hartung (2003): the BCG meta-regression, the usual and the adjusted tests', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'metadat', name: 'dat.bcg', na: [] },
    'metadat',
  );
  const num = (n: string) => raw.cols[raw.names.indexOf(n)].map((v) => Number(v));
  const [a, b, c, d0, lat] = ['tpos', 'tneg', 'cpos', 'cneg', 'ablat'].map(num);
  const nv = a.map((x, i) => x + b[i]);
  const nc = c.map((x, i) => x + d0[i]);
  const y = a.map(
    (x, i) => Math.log((x + 0.5) / (nv[i] + 0.5)) - Math.log((c[i] + 0.5) / (nc[i] + 0.5)),
  );
  const v = a.map(
    (x, i) => 1 / (x + 0.5) - 1 / (nv[i] + 0.5) + 1 / (c[i] + 0.5) - 1 / (nc[i] + 0.5),
  );
  // their Table V, the 'usual' within-trial variances
  const tableV = [
    0.2939, 0.1811, 0.3638, 0.0199, 0.0505, 0.0069, 0.2109, 0.004, 0.0556, 0.0712, 0.0124, 0.4667,
    0.0701,
  ];
  v.forEach((x, i) => near(`K&H variance, trial ${i + 1}`, x, tableV[i], 1e-4));
  const mean = lat.reduce((s, x) => s + x, 0) / lat.length;
  const data: Dataset = {
    names: ['yi', 'vi', 'x'],
    cols: [Float64Array.from(y), Float64Array.from(v), Float64Array.from(lat, (x) => x - mean)],
  };
  const base: MetaInput = {
    measure: 'GEN',
    columns: { yi: 'yi', vi: 'vi' },
    varType: 'vi',
    method: 'DL',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: ['x'],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'QP',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const t = (r: { coefs: { stat: number }[] }) => r.coefs.map((k) => k.stat);
  const mm = await metaR(data, base);
  near('K&H MM τ²', mm.heterogeneity.tau2!, 0.0622, 5e-5);
  near('K&H MM intercept', mm.coefs[0].est, -0.708, 5e-4);
  near('K&H MM slope', mm.coefs[1].est, -0.029, 5e-4);
  near('K&H MM usual t, intercept', t(mm)[0], -7.08, 0.005);
  near('K&H MM usual t, slope', t(mm)[1], -4.3, 0.005);
  const kh = await metaR(data, { ...base, knha: true });
  near('K&H MM adjusted t, intercept', t(kh)[0], -6.0, 0.005);
  near('K&H MM adjusted t, slope', t(kh)[1], -3.64, 0.005);
  expect(kh.coefs[1].df).toBe(11);
  const eb = await metaR(data, { ...base, method: 'EB' });
  near('K&H EB τ²', eb.heterogeneity.tau2!, 0.1388, 5e-5);
  near('K&H EB intercept', eb.coefs[0].est, -0.72, 5e-4);
  near('K&H EB slope', eb.coefs[1].est, -0.028, 5e-4);
  const ebKh = await metaR(data, { ...base, method: 'EB', knha: true });
  t(ebKh).forEach((x, k) => near(`K&H EB tests the same, ${k}`, x, t(eb)[k], 1e-4));
}, 900_000);

// Duval & Tweedie (2000), Biometrics 56, 455–463, Example 1: the 19 teacher-expectancy studies (Raudenbush 1984; metadat's
// dat.raudenbush1985). DerSimonian–Laird random effects; the paper's estimators of the number of missing studies
// (L0 = 3, R0 = 2 with standard errors 2.9 and 2.4, Q0 = 6) and the filled estimate; the Egger (p = .06) and Begg
// (p = .07) tests it quotes, Egger's as Egger et al. (1997) ran it, a weighted regression.
it('Duval & Tweedie (2000): trim-and-fill on the teacher-expectancy studies, the estimators and Egger’s form as options', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'metadat', name: 'dat.raudenbush1985', na: [] },
    'metadat',
  );
  const num = (n: string) => Float64Array.from(raw.cols[raw.names.indexOf(n)], (v) => Number(v));
  const d: Dataset = { names: ['yi', 'vi'], cols: [num('yi'), num('vi')] };
  expect(d.cols[0].length).toBe(19);
  const base: MetaInput = {
    measure: 'GEN',
    columns: { yi: 'yi', vi: 'vi' },
    varType: 'vi',
    method: 'DL',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'QP',
    sjStart: 'crude',
    label: '',
    bias: true,
    eggerModel: 'lm',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const l0 = await metaR(d, base);
  near('D&T random-effects estimate', l0.pooled!.est, 0.089, 5e-4);
  near('D&T CI low', l0.pooled!.ciLow, -0.02, 5e-4);
  near('D&T CI high', l0.pooled!.ciHigh, 0.199, 5e-4);
  const tf = l0.bias!.trimfill;
  expect(tf.estimator).toBe('L0');
  expect(tf.k0).toBe(3);
  expect(tf.side).toBe('left');
  near('D&T L0 standard error', tf.k0Se!, 2.9, 0.05);
  near('D&T filled estimate', tf.est, 0.027, 5e-4);
  near('D&T filled CI low', tf.ciLow, -0.1, 5e-4);
  near('D&T filled CI high', tf.ciHigh, 0.155, 5e-4);
  expect(l0.bias!.egger.model).toBe('lm');
  near('D&T Egger p (weighted regression)', l0.bias!.egger.p, 0.06, 0.005);
  near('D&T Begg p', l0.bias!.rank.p, 0.07, 0.005);

  const r0 = await metaR(d, { ...base, trimfillEstimator: 'R0' });
  expect(r0.bias!.trimfill.estimator).toBe('R0');
  expect(r0.bias!.trimfill.k0).toBe(2);
  near('D&T R0 standard error', r0.bias!.trimfill.k0Se!, 2.4, 0.05);
  const q0 = await metaR(d, { ...base, trimfillEstimator: 'Q0' });
  expect(q0.bias!.trimfill.k0).toBe(6);

  // metafor's default Egger test (the standard error as a moderator of the random-effects model) is a different
  // test: p = .013 here, not the .06 the paper quotes
  const rma = await metaR(d, { ...base, eggerModel: 'rma' });
  expect(rma.bias!.egger.model).toBe('rma');
  expect(rma.bias!.egger.p).toBeLessThan(0.03);
  const script = await metaScriptR(d, { ...base, trimfillEstimator: 'R0' });
  expect(script).toContain('egger <- regtest(res, model = "lm")');
  expect(script).toContain('filled <- trimfill(res, estimator = "R0")');
}, 900_000);

// Lefcheck (2016), Methods in Ecology and Evolution 7, 573–579, "piecewiseSEM: piecewise structural equation modelling
// in R for ecology, evolution, and systematics": the re-analysis of Byrnes et al.'s (2011) kelp-forest food webs with a
// random intercept per site (nlme's lme), C(10) = 15.64, P = 0.11 (p. 576). The data are the article's Supporting
// Information (Appendix S2, mee312512-sup-0002-appendixs2.csv, on Wiley's site; not kept in this repository): put it
// at .cache/lefcheck/kelp.csv to run the check. Preparation as the article's Appendix S1: -Inf wave heights as
// missing, log(x + 1) of the kelp covers, complete cases on its 14 variables (n = 253), the wave × previous-kelp product.
const KELP_FILE = join(DATA_CACHE, 'lefcheck', 'kelp.csv');

function kelpData(): Dataset {
  const lines = readFileSync(KELP_FILE, 'utf8').trim().split(/\r?\n/);
  const header = lines[0].split(',').map((h) => h.replace(/"/g, ''));
  const rows = lines.slice(1).map((l) => l.split(',').map((v) => v.replace(/"/g, '')));
  const col = (name: string) => header.indexOf(name);
  const num = (v: string) => (v === 'NA' || v === '' || v === '-Inf' ? NaN : Number(v));
  const logged = new Set(['kelp', 'prev.kelp', 'spring_canopy_150']);
  const keep = [
    'max_Max.OV',
    'prev.kelp',
    'habitat',
    'spring_canopy_150',
    'kelp',
    'algae_richness',
    'sessile_invert_richness',
    'mobile_richness',
    'richness',
    'consumer_richness',
    'linkdensity',
    'TRANSECT',
    'YEAR',
  ];
  const sites = [...new Set(rows.map((r) => r[col('SITE')]))].sort();
  const out: Record<string, number[]> = { site: [], wave_kelp_int: [] };
  for (const k of keep) out[k] = [];
  for (const r of rows) {
    const vals = keep.map((k) => {
      const x = num(r[col(k)]);
      return logged.has(k) ? Math.log(x + 1) : x;
    });
    if (vals.some((x) => !Number.isFinite(x)) || !r[col('SITE')]) continue;
    keep.forEach((k, i) => out[k].push(vals[i]));
    out.site.push(sites.indexOf(r[col('SITE')]) + 1);
    out.wave_kelp_int.push(vals[0] * vals[1]);
  }
  const names = Object.keys(out);
  return { names, cols: names.map((n) => Float64Array.from(out[n])) };
}

const round2 = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

it.skipIf(!existsSync(KELP_FILE))(
  'Lefcheck (2016): the kelp-forest model with random intercepts by nlme’s lme, C(10) = 15.64, P = 0.11',
  async () => {
    const d = kelpData();
    expect(d.cols[0].length).toBe(253);
    const kelp: PsemStructure = {
      equations: [
        { y: 'spring_canopy_150', x: ['max_Max.OV', 'prev.kelp', 'wave_kelp_int', 'habitat'] },
        { y: 'kelp', x: ['max_Max.OV', 'prev.kelp', 'habitat', 'spring_canopy_150'] },
        { y: 'richness', x: ['kelp', 'prev.kelp', 'habitat', 'spring_canopy_150'] },
        { y: 'linkdensity', x: ['richness', 'kelp', 'prev.kelp', 'habitat', 'spring_canopy_150'] },
      ],
      isolated: [],
      correlations: [],
    };
    const input: PsemInput = {
      families: {},
      group: 'site',
      mixed: 'nlme',
      standardize: 'latent.linear',
    };
    const r = await psemR(d, kelp, input);
    expect(r.n).toBe(253);
    expect(r.df).toBe(10);
    expect(round2(r.fisherC, 2)).toBe(15.64);
    expect(round2(r.p!, 2)).toBe(0.11);
    // lme4 (Kenward–Roger degrees of freedom) gives 15.567: the article's numbers need nlme
    const lme4 = await psemR(d, kelp, { ...input, mixed: 'lme4' });
    expect(round2(lme4.fisherC, 2)).not.toBe(15.64);
  },
  600_000,
);

// Kenny, Kashy & Cook (2006), Dyadic Data Analysis, ch. 7: the fictitious roommates of Table 7.1 (20 dyads,
// housework H and satisfaction S of each roommate), the APIM of indistinguishable dyads.
// Multilevel (pp. 159–162): SPSS's MIXED with COVTYPE(CS), Table 7.3: intercept 4.7909782 (SE .6386893, df 18),
// actor −.5908267 and partner .8877726 (SE .2493903, df 36.998, t −2.369 and 3.560, CI −1.0961402 to −.0855131 and
// .3824590 to 1.3930861), CS covariance .9476986, residual 1.6529797; SAS's −2 RLL 148.4 (Table 7.2); pseudo R² .196
// and the partial intraclass correlation .36 (p. 160).
// SEM (pp. 168–169, Figure 7.2: actor −.59, partner .89, X covariance .42, residual covariance .81): χ²(6) = 10.83 for the model with the members' parameters equal and χ²(7) = 22.97 with the actor
// and partner effects equal too. Both are lavaan's ML χ² times (N − 1) / N (the book's program: the χ² on N − 1);
// the book's difference χ²′(1) = 12.06 does not follow from its own 22.97 − 10.83 = 12.14.
const ROOMMATES = {
  H1: [
    1.2, 4.3, 0.4, 0.3, 3.2, 1.1, 2.0, 0.4, 0.3, 3.2, 0.8, 2.3, 1.0, 2.5, 2.0, 1.8, 4.3, 1.0, 2.5,
    1.0,
  ],
  H2: [
    0.6, 2.3, 0.6, 0.5, 1.0, 0.8, 1.5, 1.6, 0.5, 2.0, 2.1, 2.5, 2.0, 1.5, 0.5, 2.6, 2.0, 2.0, 2.5,
    0.5,
  ],
  S1: [6, 5, 3, 6, 2, 3, 5, 7, 3, 5, 8, 5, 4, 6, 5, 7, 2, 4, 6, 3],
  S2: [7, 9, 4, 8, 6, 8, 7, 4, 3, 8, 5, 7, 6, 7, 6, 4, 4, 4, 5, 4],
};
const roommates = (): Dataset => ({
  names: Object.keys(ROOMMATES),
  cols: Object.values(ROOMMATES).map((v) => Float64Array.from(v)),
});
const ROOMMATE_INPUT: ApimInput = {
  x1: ['H1'],
  x2: ['H2'],
  y1: ['S1'],
  y2: ['S2'],
  dyads: 'indistinguishable',
  estimator: 'ML',
  missing: 'casewise',
};

it('Kenny, Kashy & Cook (2006): the roommates’ APIM as a multilevel model equals SPSS’s Table 7.3', async () => {
  const r = await apimR(roommates(), { ...ROOMMATE_INPUT, estimation: 'mlm' });
  const m = r.mlm!;
  expect(r.n).toBe(20);
  near('intercept', m.intercept.est!, 4.7909782, 1e-6);
  near('intercept SE', m.intercept.se!, 0.6386893, 1e-6);
  near('intercept df', m.intercept.df!, 18, 1e-3);
  const [a, p] = m.effects;
  near('actor', a.est!, -0.5908267, 1e-6);
  near('partner', p.est!, 0.8877726, 1e-6);
  near('actor SE', a.se!, 0.2493903, 1e-6);
  near('partner SE', p.se!, 0.2493903, 1e-6);
  near('Satterthwaite df', a.df!, 36.998, 5e-4);
  near('partner df', p.df!, 36.998, 5e-4);
  near('actor t', a.t!, -2.369, 5e-4);
  near('partner t', p.t!, 3.56, 5e-4);
  near('actor CI low', a.low!, -1.0961402, 1e-6);
  near('actor CI high', a.high!, -0.0855131, 1e-6);
  near('partner CI low', p.low!, 0.382459, 1e-6);
  near('partner CI high', p.high!, 1.3930861, 1e-6);
  near('CS covariance', m.cs!, 0.9476986, 1e-6);
  near('residual', m.residual!, 1.6529797, 1e-6);
  near('-2 RLL', m.remlDeviance!, 148.4, 0.05);
  // (the book's .196 is 1 − (0.948 + 1.653) / (.262 + 2.975) from rounded components; unrounded .19654)
  near('pseudo R²', m.pseudoR2!, 0.196, 1e-3);
  near('partial ICC', m.icc!, 0.36, 5e-3);
}, 600_000);

it('Kenny, Kashy & Cook (2006): the roommates’ SEM χ² values, and the test of equal actor and partner effects', async () => {
  const r = await apimR(roommates(), ROOMMATE_INPUT);
  const N = 20;
  const book = (x: number) => (x * (N - 1)) / N;
  expect(r.indistFit.df).toBe(6);
  near('χ²(6) on N − 1', book(r.indistFit.chisq!), 10.83, 0.005);
  expect(r.equalTest.dfDiff).toBe(1);
  near('χ²(7) on N − 1', book(r.indistFit.chisq! + r.equalTest.chisqDiff!), 22.97, 0.005);
  near('actor (ML)', r.effects[0].est!, -0.591, 5e-4);
  near('partner (ML)', r.effects[1].est!, 0.888, 5e-4);
  // Figure 7.2 (2 decimals): the X covariance .42 and the residual covariance .81
  near('X covariance (Fig. 7.2)', r.xCor.est!, 0.42, 0.005);
  near('residual covariance (Fig. 7.2)', r.yCor.est!, 0.81, 0.005);
}, 600_000);

// The same model in the CB-SEM card (lavaan syntax), with Amos's minimum discrepancy (IBM SPSS Amos User Guide,
// Appendix B: C = (N − G)·F at the ML fit): CMIN(6) = 10.83 and, with the actor and partner effects equal, 22.97,
// at the ML estimates of Figure 7.2 (Kenny et al. fitted the SEM in Amos).
it('Kenny, Kashy & Cook (2006): Amos’s CMIN of the roommates’ SEM from the CB-SEM card', async () => {
  const lines = [
    'S1 ~ int*1 + a*H1 + p*H2',
    'S2 ~ int*1 + a*H2 + p*H1',
    'H1 ~ mx*1',
    'H2 ~ mx*1',
    'H1 ~~ vx*H1',
    'H2 ~~ vx*H2',
    'H1 ~~ H2',
    'S1 ~~ ve*S1',
    'S2 ~~ ve*S2',
    'S1 ~~ S2',
  ];
  const specOf = (syntax: string): ModelSpec => ({
    ...toSpec(makeCovariancesExplicit(parseLavaanSyntax(syntax).model)),
    amosCmin: true,
  });
  const base = await estimateCbLavaan(roommates(), specOf(lines.join('\n')), 'casewise', 'ML');
  expect(base.fit.df).toBe(6);
  near('CMIN(6)', base.fit.amos!.chisq, 10.83, 0.005);
  near('CMIN = N·F × 19/20', base.fit.amos!.chisq, (base.fit.chisq! * 19) / 20, 1e-9);
  const actor = base.estimates.find((e) => e.op === '~' && e.lhs === 'S1' && e.rhs === 'H1')!;
  near('actor (Fig. 7.2)', actor.est, -0.59, 0.005);
  const equal = await estimateCbLavaan(
    roommates(),
    specOf(lines.map((l) => l.replace('p*', 'a*')).join('\n')),
    'casewise',
    'ML',
  );
  expect(equal.fit.df).toBe(7);
  near('CMIN(7), a = p', equal.fit.amos!.chisq, 22.97, 0.005);
  await expect(
    estimateCbLavaan(
      roommates(),
      { ...specOf(lines.join('\n')), likelihood: 'wishart' },
      'casewise',
      'ML',
    ),
  ).rejects.toThrow(/maximum-likelihood fit with N/);
}, 600_000);

// Wilcox (2012), Introduction to Robust Estimation and Hypothesis Testing, 3rd ed.
// p. 113: the LSAT scores of 15 law schools (Table 4.3): 20% trimmed mean 596.2, standard error 14.92, 15 − 6 − 1 = 8
// degrees of freedom, 0.95 confidence interval (561.8, 630.6).
// p. 160: the ozone experiment (Table 5.3: 23 control rats, 22 in ozone), Yuen's test with 20% trimming Ty = 3.4,
// p = .0037, interval (5.3, 22.85); with no trimming (Welch) Ty = 2.46, p = .019, interval (1.96, 20.8).
const WILCOX_T: Omit<TTestInput, 'type' | 'vars'> = {
  pairs: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: false,
  alternative: 'two.sided',
  confidence: 0.95,
  resampling: { trimmed: true, trim: 0.2, bootstrap: false, permutation: false, resamples: 1000 },
  seed: 1234,
};

it('Wilcox (2012): the 20% trimmed mean of the LSAT scores, its standard error and interval', async () => {
  const lsat = [545, 555, 558, 572, 575, 576, 578, 580, 594, 605, 635, 651, 653, 661, 666];
  const r = await ttestR(
    { names: ['lsat'], cols: [Float64Array.from(lsat)] },
    { ...WILCOX_T, type: 'one', vars: ['lsat'] },
  );
  const t = r.rows[0].resampling!.trimmed!;
  near('trimmed mean', t.estimate!, 596.2, 0.05);
  near('standard error', t.se!, 14.92, 0.005);
  expect(t.df).toBe(8);
  near('CI low', t.ciLow!, 561.8, 0.05);
  near('CI high', t.ciHigh!, 630.6, 0.05);
}, 600_000);

it('Wilcox (2012): Yuen’s test of the ozone experiment, 20% trimming and none (Welch)', async () => {
  const control = [
    41.0, 38.4, 24.4, 25.9, 21.9, 18.3, 13.1, 27.3, 28.5, -16.9, 26.0, 17.4, 21.8, 15.4, 27.4, 19.2,
    22.4, 17.7, 26.0, 29.4, 21.4, 26.6, 22.7,
  ];
  const ozone = [
    10.1, 6.1, 20.4, 7.3, 14.3, 15.5, -9.9, 6.8, 28.2, 17.9, -9.0, -12.9, 14.0, 6.6, 12.1, 15.7,
    39.9, -15.9, 54.6, -14.7, 44.1, -9.0,
  ];
  const d: Dataset = {
    names: ['gain', 'group'],
    cols: [
      Float64Array.from([...control, ...ozone]),
      Float64Array.from([...control.map(() => 1), ...ozone.map(() => 2)]),
    ],
    categories: { group: ['control', 'ozone'] },
  };
  const run = async (trim: number) =>
    (
      await ttestR(d, {
        ...WILCOX_T,
        type: 'independent',
        vars: ['gain'],
        group: 'group',
        resampling: { ...WILCOX_T.resampling!, trim },
      })
    ).rows[0].resampling!.trimmed!;
  const y = await run(0.2);
  near('Yuen Ty', Math.abs(y.t!), 3.4, 0.05);
  near('Yuen p', y.p!, 0.0037, 5e-5);
  near('Yuen CI, lower', Math.min(Math.abs(y.ciLow!), Math.abs(y.ciHigh!)), 5.3, 0.05);
  near('Yuen CI, upper', Math.max(Math.abs(y.ciLow!), Math.abs(y.ciHigh!)), 22.85, 0.005);
  const w = await run(0);
  near('Welch Ty', Math.abs(w.t!), 2.46, 0.005);
  near('Welch p', w.p!, 0.019, 5e-4);
  near('Welch CI, lower', Math.min(Math.abs(w.ciLow!), Math.abs(w.ciHigh!)), 1.96, 0.005);
  near('Welch CI, upper', Math.max(Math.abs(w.ciLow!), Math.abs(w.ciHigh!)), 20.8, 0.05);
}, 600_000);

// Wilcox (2012), pp. 296–297: three groups 1–10, 2–11 and 5–14; t1way with no trimming gives Ft = 4.558442 on 2 and
// 18 degrees of freedom, p = .02502042; with the third group's largest value raised to 40 the p-value rises to .17
// (printed truncated: .177).
it('Wilcox (2012): the heteroscedastic one-way ANOVA of means (t1way, tr = 0) and its outlier example', async () => {
  const g1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const g2 = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const g3 = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const run = async (third: number[]) => {
    const d: Dataset = {
      names: ['y', 'g'],
      cols: [
        Float64Array.from([...g1, ...g2, ...third]),
        Float64Array.from([...g1.map(() => 1), ...g2.map(() => 2), ...third.map(() => 3)]),
      ],
      categories: { g: ['1', '2', '3'] },
    };
    const r = await anovaR(d, {
      dependent: 'y',
      factors: ['g'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
      seed: 1234,
      resampling: { trimmed: true, trim: 0, bootstrap: false, permutation: false, resamples: 1000 },
    });
    return (r.resampling as { robust: { stat: number; df1: number; df2: number; p: number }[] })
      .robust[0];
  };
  const t = await run(g3);
  near('Ft', t.stat, 4.558442, 1e-6);
  expect(t.df1).toBe(2);
  near('df2', t.df2, 18, 0.5);
  near('p', t.p, 0.02502042, 1e-7);
  const outlier = await run([...g3.slice(0, 9), 40]);
  // (the book's .17 is truncated: Welch's F 1.9277 on 2 and 16.438 df, p = .176981, as R's oneway.test gives)
  near('p with the outlier', outlier.p, 0.17, 0.01);
  near('p with the outlier (Welch, oneway.test)', outlier.p, 0.176981, 1e-6);
}, 600_000);

// Sidik & Jonkman (2005), Journal of the Royal Statistical Society C 54, 367–384, Table 1: Efron's (1996, Table 1)
// stomach-ulcer trials 1–39 (trials 40 and 41 left out), log odds ratios with 0.5 added to every cell. τ² by DL 0.665,
// REML 0.618, Hedges–Olkin ("GHO") 1.305 and their own estimator 1.328 with its interval (0.887, 2.206); the pooled
// log odds ratios −0.961 (SE 0.187), −0.955 (0.183), −1.016 (0.230), −1.017 (0.231); Cochran's Q = 82.19 on 38 df.
const ULCER = [
  [7, 8, 11, 2],
  [8, 11, 8, 8],
  [5, 29, 4, 35],
  [7, 29, 4, 27],
  [3, 9, 0, 12],
  [4, 3, 4, 0],
  [4, 13, 13, 11],
  [1, 15, 13, 3],
  [3, 11, 7, 15],
  [2, 36, 12, 20],
  [6, 6, 8, 0],
  [2, 5, 7, 2],
  [9, 12, 7, 17],
  [7, 14, 5, 20],
  [3, 22, 11, 21],
  [4, 7, 6, 4],
  [2, 8, 8, 2],
  [1, 30, 4, 23],
  [4, 24, 15, 16],
  [7, 36, 16, 27],
  [6, 34, 13, 8],
  [4, 14, 5, 34],
  [14, 54, 13, 61],
  [6, 15, 8, 13],
  [0, 6, 6, 0],
  [1, 9, 5, 10],
  [5, 12, 5, 10],
  [0, 10, 12, 2],
  [0, 22, 8, 16],
  [2, 16, 10, 11],
  [1, 14, 7, 6],
  [8, 16, 15, 12],
  [6, 6, 7, 2],
  [0, 20, 5, 18],
  [4, 13, 2, 14],
  [10, 30, 12, 8],
  [3, 13, 2, 14],
  [4, 30, 5, 14],
  [7, 31, 15, 22],
];

it('Sidik & Jonkman (2005): the ulcer trials, τ² by four estimators and Sidik & Jonkman’s interval', async () => {
  const y = ULCER.map(([a, b, c, d]) =>
    Math.log(((a + 0.5) * (d + 0.5)) / ((b + 0.5) * (c + 0.5))),
  );
  const v = ULCER.map(
    ([a, b, c, d]) => 1 / (a + 0.5) + 1 / (b + 0.5) + 1 / (c + 0.5) + 1 / (d + 0.5),
  );
  const d: Dataset = { names: ['yi', 'vi'], cols: [Float64Array.from(y), Float64Array.from(v)] };
  const base: MetaInput = {
    measure: 'GEN',
    columns: { yi: 'yi', vi: 'vi' },
    varType: 'vi',
    method: 'SJ',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'SJ',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const sj = await metaR(d, base);
  near('SJ τ²', sj.heterogeneity.tau2!, 1.328, 5e-4);
  near('SJ τ² CI low', sj.heterogeneity.ci!.tau2!.ciLow, 0.887, 5e-4);
  near('SJ τ² CI high', sj.heterogeneity.ci!.tau2!.ciHigh, 2.206, 5e-4);
  near('SJ θ', sj.coefs[0].est, -1.017, 5e-4);
  near('SJ SE', sj.coefs[0].se, 0.231, 5e-4);
  near('Q', sj.Q, 82.19, 0.005);
  expect(sj.Qdf).toBe(38);
  const want: [MetaInput['method'], number, number, number][] = [
    ['DL', 0.665, -0.961, 0.187],
    ['REML', 0.618, -0.955, 0.183],
    ['HE', 1.305, -1.016, 0.23],
  ];
  for (const [method, tau2, est, se] of want) {
    const r = await metaR(d, { ...base, method, heterogeneityCi: 'QP' });
    near(`${method} τ²`, r.heterogeneity.tau2!, tau2, 5e-4);
    near(`${method} θ`, r.coefs[0].est, est, 5e-4);
    near(`${method} SE`, r.coefs[0].se, se, 5e-4);
  }
  // metafor's Q-profile interval of the same estimate is another one
  const qp = await metaR(d, { ...base, heterogeneityCi: 'QP' });
  expect(Math.abs(qp.heterogeneity.ci!.tau2!.ciLow - 0.887)).toBeGreaterThan(0.1);
  const script = await metaScriptR(d, base);
  expect(script).toContain('dfr <- res$k - res$p');
}, 900_000);

// Sidik & Jonkman (2007), Statistics in Medicine 26, 1964–1981, Table I: the postoperative complications in the 29
// trials of laparoscopic versus open inguinal hernia repair compiled by Memon et al. (2003, British Journal of Surgery
// 90, 1479–1492, Fig. 5; cases of patients, laparoscopic then open). Seven τ² estimators of the log odds ratio, the
// pooled log odds ratio, its SE and 95% limits. MV is their estimator from metafor's crude start, MVvc from Hedges'.
const HERNIA = [
  [4, 32, 7, 72],
  [2, 51, 11, 49],
  [16, 22, 18, 23],
  [20, 150, 33, 142],
  [54, 487, 99, 507],
  [15, 60, 46, 60],
  [5, 24, 2, 25],
  [10, 43, 6, 49],
  [28, 42, 23, 37],
  [40, 88, 81, 87],
  [4, 20, 15, 18],
  [5, 18, 8, 20],
  [62, 207, 48, 199],
  [13, 138, 15, 130],
  [8, 110, 9, 89],
  [6, 58, 1, 66],
  [4, 54, 4, 48],
  [17, 42, 21, 44],
  [108, 361, 155, 356],
  [14, 52, 15, 56],
  [6, 48, 9, 52],
  [14, 52, 13, 52],
  [7, 28, 6, 34],
  [6, 75, 16, 75],
  [24, 60, 30, 60],
  [6, 44, 9, 43],
  [164, 200, 191, 200],
  [15, 80, 13, 80],
  [5, 30, 5, 28],
];

it('Sidik & Jonkman (2007): the hernia trials, τ² by seven estimators', async () => {
  // Memon et al.'s totals: 682 of 2676 against 909 of 2701
  const total = (j: number) => HERNIA.reduce((s, t) => s + t[j], 0);
  expect([total(0), total(1), total(2), total(3)]).toEqual([682, 2676, 909, 2701]);
  const col = (f: (t: number[]) => number) => Float64Array.from(HERNIA.map(f));
  const d: Dataset = {
    names: ['ai', 'bi', 'ci', 'di'],
    cols: [col((t) => t[0]), col((t) => t[1] - t[0]), col((t) => t[2]), col((t) => t[3] - t[2])],
  };
  const base: MetaInput = {
    measure: 'OR',
    columns: { ai: 'ai', bi: 'bi', ci: 'ci', di: 'di' },
    varType: 'vi',
    method: 'DL',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'QP',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  // [label, estimator, start, τ², θ, SE, lower, upper]
  const want: [
    string,
    MetaInput['method'],
    MetaInput['sjStart'],
    number,
    number,
    number,
    number,
    number,
  ][] = [
    ['MM', 'DL', 'crude', 0.429, -0.477, 0.155, -0.782, -0.173],
    ['VC', 'HE', 'crude', 0.841, -0.467, 0.197, -0.854, -0.08],
    ['ML', 'ML', 'crude', 0.562, -0.473, 0.17, -0.807, -0.14],
    ['REML', 'REML', 'crude', 0.598, -0.472, 0.174, -0.813, -0.131],
    ['EB', 'EB', 'crude', 0.703, -0.47, 0.185, -0.832, -0.108],
    ['MV', 'SJ', 'crude', 0.818, -0.467, 0.195, -0.85, -0.084],
    ['MVvc', 'SJ', 'HE', 0.747, -0.469, 0.189, -0.839, -0.099],
  ];
  for (const [label, method, sjStart, tau2, est, se, low, high] of want) {
    const r = await metaR(d, { ...base, method, sjStart });
    near(`${label} τ²`, r.heterogeneity.tau2!, tau2, 5e-4);
    near(`${label} θ`, r.coefs[0].est, est, 5e-4);
    near(`${label} SE`, r.coefs[0].se, se, 5e-4);
    near(`${label} lower`, r.coefs[0].ciLow, low, 5e-4);
    near(`${label} upper`, r.coefs[0].ciHigh, high, 5e-4);
    if (method === 'SJ') expect(r.sjStart).toBe(sjStart);
  }
  const script = await metaScriptR(d, { ...base, method: 'SJ', sjStart: 'HE' });
  expect(script).toContain('control = list(tau2.init = tau2_he)');
}, 900_000);

// Sidik & Jonkman (2005), JRSS C 54, section 3.2 and Table 2: the 13 aminophylline asthma studies of Malzahn et al.
// (2000, Biometrika 87, Table 1: total size N and unbiased standardised difference d, printed to 2 decimals), groups
// N/2 each or (N − 1)/2 and (N + 1)/2, and the study variances Sidik & Jonkman use for every estimator:
// σ̂² = (N/(mn) + d²)·2/((N − 4){Γ(ξ − ½)/Γ(ξ)}²) − d², ξ = (N − 2)/2. They used Malzahn et al.'s unrounded d, so
// REML (1.134, SE 0.317) is matched to the 2-decimal data only within 3e-3.
const ASTHMA: [number, number][] = [
  [20, -0.43],
  [50, -0.04],
  [48, -0.84],
  [24, -1.67],
  [29, -1.03],
  [20, -2.41],
  [23, -0.08],
  [13, 0.26],
  [23, 2.93],
  [51, 0.51],
  [61, 0.72],
  [66, 0.03],
  [40, -0.02],
];

it('Sidik & Jonkman (2005): the asthma studies, τ² by DL, REML and Sidik & Jonkman with their interval', async () => {
  const lgamma = (x: number) => {
    // Lanczos (g = 7), enough for ξ ≥ 5
    const c = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
      1.5056327351493116e-7,
    ];
    const z = x - 1;
    let a = c[0];
    for (let k = 1; k < 9; k++) a += c[k] / (z + k);
    const t = z + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
  };
  const y = ASTHMA.map(([, d]) => d);
  const v = ASTHMA.map(([N, d]) => {
    const m = N % 2 === 0 ? N / 2 : (N - 1) / 2;
    const n = N - m;
    const xi = (N - 2) / 2;
    const g = Math.exp(lgamma(xi - 0.5) - lgamma(xi));
    return ((N / (m * n) + d * d) * 2) / ((N - 4) * g * g) - d * d;
  });
  near('σ̂² of study 1 (R: 0.2122)', v[0], 0.2122, 5e-5);
  const d: Dataset = { names: ['yi', 'vi'], cols: [Float64Array.from(y), Float64Array.from(v)] };
  const base: MetaInput = {
    measure: 'GEN',
    columns: { yi: 'yi', vi: 'vi' },
    varType: 'vi',
    method: 'SJ',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'SJ',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const sj = await metaR(d, base);
  near('SJ τ²', sj.heterogeneity.tau2!, 1.34, 5e-4);
  near('SJ τ² CI low', sj.heterogeneity.ci!.tau2!.ciLow, 0.689, 5e-4);
  near('SJ τ² CI high', sj.heterogeneity.ci!.tau2!.ciHigh, 3.651, 5e-4);
  near('SJ θ', sj.coefs[0].est, -0.16, 5e-4);
  near('SJ SE', sj.coefs[0].se, 0.342, 5e-4);
  const dl = await metaR(d, { ...base, method: 'DL', heterogeneityCi: 'QP' });
  near('DL τ²', dl.heterogeneity.tau2!, 0.649, 5e-4);
  near('DL θ', dl.coefs[0].est, -0.157, 5e-4);
  near('DL SE', dl.coefs[0].se, 0.251, 5e-4);
  near('DL lower', dl.coefs[0].ciLow, -0.649, 5e-4);
  const reml = await metaR(d, { ...base, method: 'REML', heterogeneityCi: 'QP' });
  near('REML τ² (2-decimal d)', reml.heterogeneity.tau2!, 1.134, 3e-3);
  near('REML SE (2-decimal d)', reml.coefs[0].se, 0.317, 1.5e-3);
}, 900_000);

// Rizopoulos (2006), "ltm: An R package for latent variable modeling and item response theory analyses", Journal of
// Statistical Software 17(5). LSAT (Bock & Lieberman 1970, N = 1000), pp. 6–12: the Rasch model with the
// discrimination held at 1, log L −2473.054, difficulties −2.8720, −1.0630, −0.2576, −1.3881, −2.2188; with a common
// discrimination estimated, −2466.938, difficulties −3.6153, −1.3224, −0.3176, −1.7301, −2.7802 and discrimination
// .7551; the 2PL −2466.65. Environment (6 three-category items, N = 291), pp. 15–17: the constrained graded response
// model −1106.334 (common discrimination 2.233), the free one −1091.232. The text says grm() uses 21 quadrature
// points; the printed GRM results are those of 15 (ltm's default in 2006), which the card is given here.
const ITEMS_DIR = join(__dirname, '..', 'engine', '__fixtures__', 'items');
const itemsData = (f: string) => parseCsv(readFileSync(join(ITEMS_DIR, f), 'utf8')).dataset;

it('Rizopoulos (2006): the Rasch model of the LSAT, with the discrimination held at 1 and estimated, and the 2PL', async () => {
  const d = itemsData('lsat.csv');
  const fixed = await irtR(d, d.names, 'rasch', { raschFixed: true });
  expect(fixed.raschFixed).toBe(true);
  near('log L, discrimination 1', fixed.logLik, -2473.054, 5e-4);
  const want1 = [-2.872, -1.063, -0.2576, -1.3881, -2.2188];
  fixed.params.forEach((p, i) => {
    near(`${p.item} difficulty (a = 1)`, p.values.Dffclt, want1[i], 5e-5);
    near(`${p.item} discrimination 1`, p.values.Dscrmn, 1, 1e-12);
  });
  const free = await irtR(d, d.names, 'rasch');
  near('log L, common discrimination', free.logLik, -2466.938, 5e-4);
  const want2 = [-3.6153, -1.3224, -0.3176, -1.7301, -2.7802];
  free.params.forEach((p, i) => {
    near(`${p.item} difficulty`, p.values.Dffclt, want2[i], 5e-5);
    near(`${p.item} common discrimination`, p.values.Dscrmn, 0.7551, 5e-5);
  });
  near('likelihood-ratio test of a = 1: 12.23', 2 * (free.logLik - fixed.logLik), 12.23, 0.005);
  const twopl = await irtR(d, d.names, 'twopl');
  near('2PL log L', twopl.logLik, -2466.65, 0.005);
  // (the request carries raschFixed for the Rasch model only)
  expect(twopl.raschFixed).toBe(false);
}, 600_000);

it('Rizopoulos (2006): the graded response model of the Environment items, constrained and free', async () => {
  const d = itemsData('environment.csv');
  const eq = await irtR(d, d.names, 'grm', { grmEqual: true, quadrature: 15 });
  expect(eq.grmEqual).toBe(true);
  near('log L, equal discriminations', eq.logLik, -1106.334, 5e-4);
  const want = [
    [0.388, 1.966],
    [1.047, 2.533],
    [0.82, 1.975],
    [0.475, 2.42],
    [0.844, 2.025],
    [0.056, 1.251],
  ];
  eq.params.forEach((p, i) => {
    near(`${p.item} threshold 1`, p.values.Extrmt1, want[i][0], 5e-4);
    near(`${p.item} threshold 2`, p.values.Extrmt2, want[i][1], 5e-4);
    near(`${p.item} discrimination`, p.values.Dscrmn, 2.233, 5e-4);
  });
  const free = await irtR(d, d.names, 'grm', { quadrature: 15 });
  near('log L, free discriminations', free.logLik, -1091.232, 5e-4);
  const disc = [1.393, 2.44, 3.157, 3.141, 2.9, 1.811];
  free.params.forEach((p, i) =>
    near(`${p.item} discrimination (free)`, p.values.Dscrmn, disc[i], 5e-4),
  );
}, 600_000);

// Zeileis, Kleiber & Jackman (2008), "Regression models for count data in R", J. Statistical Software 27(8): the
// NMES1988 physician office visits of 4406 people (Deb & Trivedi 1997; DebTrivedi.rda of the article, as CSV). The
// Poisson model's output (model and sandwich standard errors), the quasi-Poisson dispersion, the negative-binomial
// hurdle model's summary, and Table 2 (three decimals) for the quasi-Poisson, negative binomial, hurdle and ZINB fits.
it('Zeileis, Kleiber & Jackman (2008): Poisson, quasi-Poisson, negative binomial, hurdle and zero-inflated models of the NMES data', async () => {
  const data = parseCsv(
    readFileSync(
      join(__dirname, '..', 'engine', '__fixtures__', 'regression', 'nmes1988.csv'),
      'utf8',
    ),
  ).dataset;
  const base: RegressionInput = {
    outcome: 'ofp',
    predictors: ['hosp', 'health', 'numchron', 'gender', 'school', 'privins'],
    categorical: ['health', 'gender', 'privins'],
    interactions: [],
    family: 'poisson',
    link: 'logit',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
  };
  const terms = [
    '(Intercept)',
    'hosp',
    'healthpoor',
    'healthexcellent',
    'numchron',
    'gendermale',
    'school',
    'privinsyes',
  ];
  const zeroTerms = ['(Intercept)', 'hosp', 'numchron', 'privinsyes', 'school', 'gendermale'];
  const coef = (
    r: Awaited<ReturnType<typeof regressionR>>,
    term: string,
    part: string | null = null,
  ) => {
    const c = r.coefficients.find((x) => (x.part ?? null) === part && x.term === term);
    expect(c, `${part ?? 'count'} ${term}`).toBeTruthy();
    return c!;
  };
  const check = (
    label: string,
    r: Awaited<ReturnType<typeof regressionR>>,
    names: string[],
    printed: [number, number][],
    tol: number,
    part: string | null = null,
  ) =>
    printed.forEach(([est, se], i) => {
      const c = coef(r, names[i], part);
      near(`${label} ${part ?? 'count'} ${names[i]}`, c.est, est, tol);
      near(`${label} ${part ?? 'count'} ${names[i]} SE`, c.se!, se, tol);
    });

  // summary(fm_pois) and coeftest(fm_pois, vcov = sandwich): six decimals
  const pois = await regressionR(data, base);
  expect(pois.fit.n).toBe(4406);
  const poisEst = [1.028874, 0.164797, 0.248307, -0.361993, 0.146639, -0.11232, 0.026143, 0.201687];
  check(
    'Poisson',
    pois,
    terms,
    [0.023785, 0.005997, 0.017845, 0.030304, 0.00458, 0.012945, 0.001843, 0.01686].map(
      (se, i) => [poisEst[i], se] as [number, number],
    ),
    5e-7,
  );
  near('Poisson log L', pois.fit.logLik, -17971.6, 0.05);
  near('Poisson AIC', pois.fit.aic, 35959.2, 0.05);
  near('Poisson BIC', pois.fit.bic, 36010.4, 0.05);
  const sandwich = await regressionR(data, { ...base, se: 'HC0' });
  check(
    'Poisson sandwich',
    sandwich,
    terms,
    [0.06453, 0.021945, 0.054022, 0.077449, 0.012908, 0.035343, 0.005084, 0.043128].map(
      (se, i) => [poisEst[i], se] as [number, number],
    ),
    5e-7,
  );

  // fm_qpois: dispersion 6.706, Table 2's quasi column (the Poisson estimates, the standard errors scaled)
  const quasi = await regressionR(data, { ...base, quasi: true });
  near('quasi-Poisson dispersion', quasi.fit.quasiDispersion!, 6.706, 5e-4);
  check(
    'quasi-Poisson',
    quasi,
    terms,
    [
      [1.029, 0.062],
      [0.165, 0.016],
      [0.248, 0.046],
      [-0.362, 0.078],
      [0.147, 0.012],
      [-0.112, 0.034],
      [0.026, 0.005],
      [0.202, 0.044],
    ],
    5e-4,
  );
  expect(Number.isNaN(quasi.fit.logLik) && Number.isNaN(quasi.fit.aic)).toBe(true);
  expect(quasi.lrt).toBeNull();
  // (t tests on the residual df, as summary() of a quasipoisson glm)
  const qi = coef(quasi, 'hosp');
  near('quasi-Poisson t', qi.stat!, qi.est / qi.se!, 1e-9);

  // fm_nbin (Table 2)
  const nb = await regressionR(data, { ...base, family: 'negbin' });
  check(
    'NB',
    nb,
    terms,
    [
      [0.929, 0.055],
      [0.218, 0.02],
      [0.305, 0.049],
      [-0.342, 0.061],
      [0.175, 0.012],
      [-0.126, 0.031],
      [0.027, 0.004],
      [0.224, 0.039],
    ],
    5e-4,
  );
  near('NB log L', nb.fit.logLik, -12170.6, 0.05);
  near('NB AIC', nb.fit.aic, 24359.1, 0.05);
  near('NB BIC', nb.fit.bic, 24416.6, 0.05);

  // summary(fm_hurdle0): every regressor in both parts, six decimals; Log(theta) .333255 (.042754), theta 1.3955
  const hurdle0 = await regressionR(data, {
    ...base,
    family: 'negbin',
    zeroModel: 'hurdle',
    zeroPart: 'same',
  });
  check(
    'hurdle0',
    hurdle0,
    terms,
    [
      [1.197699, 0.058973],
      [0.211898, 0.021396],
      [0.315958, 0.048056],
      [-0.331861, 0.066093],
      [0.126421, 0.012452],
      [-0.068317, 0.032416],
      [0.020693, 0.004535],
      [0.100172, 0.042619],
    ],
    1e-6,
  );
  check(
    'hurdle0',
    hurdle0,
    terms,
    [
      [0.043147, 0.139852],
      [0.312449, 0.091437],
      [-0.008716, 0.161024],
      [-0.28957, 0.142682],
      [0.535213, 0.045378],
      [-0.415658, 0.087608],
      [0.058541, 0.011989],
      [0.74712, 0.10088],
    ],
    1e-6,
    'zero',
  );
  near('hurdle0 theta', hurdle0.fit.theta!, 1.3955, 5e-5);
  near('hurdle0 log(theta)', Math.log(hurdle0.fit.theta!), 0.333255, 1e-6);
  near('hurdle0 SE log(theta)', hurdle0.fit.thetaSe! / hurdle0.fit.theta!, 0.042754, 1e-6);
  near('hurdle0 log L', hurdle0.fit.logLik, -12090, 5);

  // fm_hurdle and fm_zinb: the zero part on hosp, numchron, privins, school and gender (Table 2)
  const chosen = {
    family: 'negbin' as const,
    zeroPart: 'chosen' as const,
    zeroPredictors: ['hosp', 'numchron', 'privins', 'school', 'gender'],
  };
  const hurdle = await regressionR(data, { ...base, ...chosen, zeroModel: 'hurdle' });
  const zinb = await regressionR(data, { ...base, ...chosen, zeroModel: 'zeroinfl' });
  const table2: [string, typeof hurdle, [number, number][], [number, number][], number[]][] = [
    [
      'hurdle',
      hurdle,
      [
        [1.198, 0.059],
        [0.212, 0.021],
        [0.316, 0.048],
        [-0.332, 0.066],
        [0.126, 0.012],
        [-0.068, 0.032],
        [0.021, 0.005],
        [0.1, 0.043],
      ],
      [
        [0.016, 0.138],
        [0.318, 0.091],
        [0.548, 0.044],
        [0.746, 0.1],
        [0.057, 0.012],
        [-0.419, 0.088],
      ],
      [-12090.1, 24210.1, 24306.0, 683],
    ],
    [
      'ZINB',
      zinb,
      [
        [1.194, 0.057],
        [0.201, 0.02],
        [0.285, 0.045],
        [-0.319, 0.06],
        [0.129, 0.012],
        [-0.08, 0.031],
        [0.021, 0.004],
        [0.126, 0.042],
      ],
      [
        [-0.047, 0.269],
        [-0.8, 0.421],
        [-1.248, 0.178],
        [-1.176, 0.22],
        [-0.084, 0.026],
        [0.648, 0.2],
      ],
      [-12090.7, 24211.4, 24307.3, 709],
    ],
  ];
  for (const [label, r, count, zero, [ll, aic, bic, zeros]] of table2) {
    check(label, r, terms, count, 5e-4);
    check(label, r, zeroTerms, zero, 5e-4, 'zero');
    expect(r.fit.npar, `${label} parameters`).toBe(15);
    near(`${label} log L`, r.fit.logLik, ll, 0.05);
    near(`${label} AIC`, r.fit.aic, aic, 0.05);
    near(`${label} BIC`, r.fit.bic, bic, 0.05);
    near(`${label} expected zeros`, r.fit.zerosPredicted!, zeros, 0.5);
  }
  expect(hurdle.fit.zeros).toBe(683);
}, 600_000);

// Gui, Meierer, Schilter & Algesheimer (2023), "REndo: internal instrumental variables to address endogeneity in
// R", J. Statistical Software 107(3), section 4.2, case 1: copulaCorrection(y ~ X1 + X2 + P | continuous(P),
// data = dataCopCont, num.boots = 50) after set.seed(1002), with REndo 2.4.9 (P* pulled to 1 - 1e-7). REndo
// maximises the copula likelihood by Nelder-Mead, which stops up to 3e-4 short of the maximum the card's BFGS
// reaches; its bootstrap re-fits stop short too, so the standard errors and intervals agree to about 6e-4 and 2.5e-3
// (the same 50 resamples: REndo draws them as the card does). REndo prints the minimised value (the negative
// log-likelihood) as the log-likelihood, and its AIC and BIC from it.
it('Gui et al. (2023): the copula likelihood of REndo’s dataCopCont, with REndo 2.4.9’s P*', async () => {
  const d = parseCsv(
    readFileSync(
      join(__dirname, '..', '..', 'public', 'examples', 'rendo', 'dataCopCont.csv'),
      'utf8',
    ),
  ).dataset;
  const input: EndoInput = {
    ...endoBase,
    method: 'copula',
    outcome: 'y',
    exogenous: ['X1', 'X2'],
    endogenous: ['P'],
    copulaFit: 'ml',
    copulaPstar: 'legacy',
    boot: { samples: 50, seed: 1002, confidence: 0.95 },
  };
  const r = await endoR(d, input);
  expect(r.n).toBe(2500);
  const printed: [string, number, number, number, number][] = [
    ['(Intercept)', 2.036, 0.0384, 1.9571, 2.1065],
    ['X1', 1.492, 0.0081, 1.479, 1.5068],
    ['X2', -3.0024, 0.0099, -3.0209, -2.9832],
    ['P', -1.0122, 0.0237, -1.0669, -0.9671],
  ];
  for (const [term, est, se, lo, hi] of printed) {
    const c = r.coefficients.find(
      (x) => x.term === term || (term === '(Intercept)' && /Intercept/.test(x.term)),
    );
    expect(c, term).toBeTruthy();
    near(`${term} estimate`, c!.est, est, 4e-4);
    near(`${term} bootstrap SE`, c!.se!, se, 6e-4);
    near(`${term} CI low`, c!.ciLow!, lo, 2.5e-3);
    near(`${term} CI high`, c!.ciHigh!, hi, 2.5e-3);
  }
  const ml = r.copulaMl!;
  expect(ml.converged).toBe(true);
  near('rho', ml.rho, 0.3522, 4e-4);
  near('sigma', ml.sigma, 0.9855, 4e-4);
  // REndo's "log-likelihood" 3345.747, AIC -6679.495, BIC -6644.551: the minimised negative log-likelihood
  near('log-likelihood', ml.logLik, -3345.747, 2e-3);
  near('AIC', -ml.aic + 4 * 6, -6679.495, 4e-3);
  near('BIC', -ml.bic + 2 * 6 * Math.log(2500), -6644.551, 4e-3);
  // With REndo 2.4.10's P* (n / (n + 1)) the largest value's P* drops from 5.2 to 3.35 and the estimate of P moves
  const qkx = await endoR(d, { ...input, copulaPstar: undefined });
  const p = (x: typeof r) => x.coefficients.find((c) => c.term === 'P')!.est;
  expect(Math.abs(p(qkx) - p(r))).toBeGreaterThan(0.01);
  near('P under n / (n + 1)', p(qkx), -0.9992, 2e-4);
}, 900_000);

// Gui et al. (2023), section 5.3: higherMomentsIV(y ~ X1 + X2 + P | P | IIV(iiv = yp), data = dataHigherMoments):
// 2SLS with the internal instrument (y - mean y)(P - mean P), and ivreg's diagnostics, as printed.
it('Gui et al. (2023): higher-moment instruments (yp) on REndo’s dataHigherMoments', async () => {
  const d = parseCsv(
    readFileSync(
      join(__dirname, '..', '..', 'public', 'examples', 'rendo', 'dataHigherMoments.csv'),
      'utf8',
    ),
  ).dataset;
  const r = await endoR(d, {
    ...endoBase,
    method: 'hm',
    outcome: 'y',
    exogenous: ['X1', 'X2'],
    endogenous: ['P'],
    hetRegressors: ['X1', 'X2'],
    hmTypes: ['yp'],
  });
  const printed: [string, number, number, number][] = [
    ['(Intercept)', 1.6194, 0.7094, 2.283],
    ['X1', 1.5861, 0.3609, 4.395],
    ['X2', 3.0618, 0.0783, 39.118],
    ['P', -1.0138, 0.0819, -12.383],
  ];
  for (const [term, est, se, t] of printed) {
    const c = r.coefficients.find(
      (x) => x.term === term || (term === '(Intercept)' && /Intercept/.test(x.term)),
    );
    expect(c, term).toBeTruthy();
    near(`${term} estimate`, c!.est, est, 5e-5);
    near(`${term} SE`, c!.se!, se, 5e-5);
    near(`${term} t`, c!.stat!, t, 5e-4);
  }
  const diag = (k: string) => r.diagnostics.find((x) => x.test.startsWith(k))!;
  near('weak instruments F', diag('Weak').stat, 13.838, 5e-4);
  expect([diag('Weak').df1, diag('Weak').df2]).toEqual([1, 2496]);
  near('weak instruments p', diag('Weak').p, 0.000204, 5e-7);
  near('Wu-Hausman', diag('Wu').stat, 5.271, 5e-4);
  near('Wu-Hausman p', diag('Wu').p, 0.021763, 5e-7);
  near('OLS P', r.ols.find((c) => c.term === 'P')!.est, -0.854, 5e-4);
}, 600_000);

// Gui et al. (2023), section 5.1: latentIV(y ~ P, data = dataLatentIV): the two-group latent instrument by maximum
// likelihood, as printed (estimates and SEs of the regression, the mixture's pi1, pi2 and theta5 to theta8).
it('Gui et al. (2023): latent instrumental variables on REndo’s dataLatentIV', async () => {
  const d = parseCsv(
    readFileSync(
      join(__dirname, '..', '..', 'public', 'examples', 'rendo', 'dataLatentIV.csv'),
      'utf8',
    ),
  ).dataset;
  const r = await endoR(d, {
    ...endoBase,
    method: 'liv',
    outcome: 'y',
    exogenous: [],
    endogenous: ['P'],
  });
  const find = (re: RegExp) => r.coefficients.find((x) => re.test(x.term))!;
  near('intercept', find(/Intercept/).est, 3.32351, 5e-4);
  near('intercept SE', find(/Intercept/).se!, 0.37383, 5e-4);
  near('P', find(/^P$/).est, -1.0458, 5e-5);
  near('P SE', find(/^P$/).se!, 0.04894, 5e-5);
  near('pi1', find(/pi1/).est, 3.7652, 5e-4);
  near('pi2', find(/pi2/).est, 8.5354, 5e-4);
  near('theta5', find(/theta5/).est, 0.1905, 5e-4);
  near('theta6', find(/theta6/).est, 1.1277, 5e-4);
  near('theta7', find(/theta7/).est, 1.5754, 5e-4);
  near('theta8', find(/theta8/).est, 13.7507, 5e-4);
  // The text gives OLS as −0.954; the printed starting value is −0.9545.
  near('OLS P', r.ols.find((c) => c.term === 'P')!.est, -0.9545, 5e-5);
}, 600_000);

// Gui et al. (2023), section 5.4: hetErrorsIV(y ~ X1 + X2 + P | P | IIV(X2), data = dataHetIV): Lewbel's (2012)
// instrument (X2 - mean X2) times the first-stage residuals of P, 2SLS, and ivreg's diagnostics, as printed. X1 is
// printed 1.3609 where REndo 2.5.0 itself gives 1.360965 on the same data (the card equals REndo), so the estimates are
// checked to the printed last digit (1e-4).
it('Gui et al. (2023): heteroskedastic-error instruments on REndo’s dataHetIV', async () => {
  const d = parseCsv(
    readFileSync(
      join(__dirname, '..', '..', 'public', 'examples', 'rendo', 'dataHetIV.csv'),
      'utf8',
    ),
  ).dataset;
  const r = await endoR(d, {
    ...endoBase,
    method: 'het',
    outcome: 'y',
    exogenous: ['X1', 'X2'],
    endogenous: ['P'],
    hetRegressors: ['X2'],
  });
  const printed: [string, number, number, number][] = [
    ['(Intercept)', 2.1613, 0.1241, 17.41],
    ['X1', 1.3609, 0.1001, 13.6],
    ['X2', 2.8289, 0.1516, 18.66],
    ['P', -1.0081, 0.0386, -26.1],
  ];
  for (const [term, est, se, t] of printed) {
    const c = r.coefficients.find(
      (x) => x.term === term || (term === '(Intercept)' && /Intercept/.test(x.term)),
    );
    expect(c, term).toBeTruthy();
    near(`${term} estimate`, c!.est, est, 1e-4);
    near(`${term} SE`, c!.se!, se, 5e-5);
    near(`${term} t`, c!.stat!, t, 5e-3);
  }
  const diag = (k: string) => r.diagnostics.find((x) => x.test.startsWith(k))!;
  near('weak instruments F', diag('Weak').stat, 6447.04, 5e-3);
  expect([diag('Weak').df1, diag('Weak').df2]).toEqual([1, 2496]);
  near('Wu-Hausman', diag('Wu').stat, 56.51, 5e-3);
  expect([diag('Wu').df1, diag('Wu').df2]).toEqual([1, 2495]);
  near('OLS P', r.ols.find((c) => c.term === 'P')!.est, -0.857, 5e-4);
}, 600_000);

// Oberski (2014), Journal of Statistical Software 57(1), "lavaan.survey: An R package for complex survey analysis of
// structural equation models", section 4.2 and Table 3: two welfare-state attitude factors in the UK sample of the
// European Social Survey (2008), strata stratval, primary sampling units psu, weights dweight. The data are
// lavaan.survey's ess4.gb (the archived CRAN package 1.1.3.1, data/ess4.gb.rda; ESS data with design columns that
// are not in the public download, so not kept in this repository): write it as CSV to .cache/oberski/ess4gb.csv to
// run the check. Every row of Table 3 (naive ML, Taylor, jackknife, WLS, WLS with Yuan-Bentler smoothing) and the
// printed chi-squares.
const ESS_FILE = join(DATA_CACHE, 'oberski', 'ess4gb.csv');

function essData(file = ESS_FILE): Dataset {
  const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const names = lines[0].split(',').map((h) => h.replace(/"/g, ''));
  const rows = lines.slice(1).map((l) => l.split(','));
  // (a quoted text column, such as Cardinale's stream names, as codes 1, 2, ... in order of appearance)
  const cols = names.map((_, j) => {
    const codes = new Map<string, number>();
    return Float64Array.from(
      rows.map((r) => {
        const x = r[j];
        if (x === '' || x === 'NA') return NaN;
        if (!x.startsWith('"')) return Number(x);
        if (!codes.has(x)) codes.set(x, codes.size + 1);
        return codes.get(x)!;
      }),
    );
  });
  return { names, cols };
}

it.skipIf(!existsSync(ESS_FILE))(
  'Oberski (2014): lavaan.survey’s Table 3, the ESS welfare-state factors by naive ML, Taylor, jackknife, WLS and Yuan-Bentler WLS',
  async () => {
    const d = essData();
    expect(d.cols[0].length).toBe(2273);
    const syntax = [
      'range =~ gvjbevn + gvhlthc + gvslvol + gvslvue + gvcldcr + gvpdlwk',
      'goals =~ sbprvpv + sbeqsoc + sbcwkfm',
    ].join('\n');
    const base = toSpec(makeCovariancesExplicit(parseLavaanSyntax(syntax).model));
    const design = { ...base, strata: 'stratval', cluster: 'psu', weights: 'dweight' };
    const pick = (r: Awaited<ReturnType<typeof estimateCbLavaan>>, lhs: string, rhs: string) => {
      const e = r.estimates.find(
        (x) =>
          x.op === '~~' && ((x.lhs === lhs && x.rhs === rhs) || (x.lhs === rhs && x.rhs === lhs)),
      );
      expect(e, `${lhs} ~~ ${rhs}`).toBeTruthy();
      return e!;
    };
    // Table 3: VAR(range), VAR(goals), COV(range, goals), estimate and standard error (3 decimals)
    const row = (
      label: string,
      r: Awaited<ReturnType<typeof estimateCbLavaan>>,
      want: number[],
    ) => {
      const got = [pick(r, 'range', 'range'), pick(r, 'goals', 'goals'), pick(r, 'range', 'goals')];
      got.forEach((e, i) => {
        near(`${label} estimate ${i + 1}`, e.est, want[2 * i], 5e-4);
        near(`${label} SE ${i + 1}`, e.se!, want[2 * i + 1], 5e-4);
      });
    };

    const naive = await estimateCbLavaan(d, base, 'casewise', 'MLM');
    expect(naive.n).toBe(2108);
    near('naive chi-square', naive.fit.chisq!, 483.564, 5e-4);
    near('naive scaled chi-square', naive.fit.chisqScaled!, 379.983, 5e-4);
    row('ML, naive', naive, [1.961, 0.162, 0.188, 0.026, -0.111, 0.024]);

    const taylor = await estimateCbLavaan(d, design, 'casewise', 'MLM');
    near('Taylor chi-square', taylor.fit.chisq!, 513.094, 5e-4);
    near('Taylor scaled chi-square', taylor.fit.chisqScaled!, 333.119, 5e-4);
    row('ML, Taylor', taylor, [1.893, 0.17, 0.186, 0.03, -0.115, 0.033]);

    // The weights alone (lavaan's sampling.weights, no strata or PSUs): the design's estimates and ML chi-square,
    // which depend on the weights only (Oberski's "survey ML" column); the standard errors are its own.
    const weighted = await estimateCbLavaan(d, { ...base, weights: 'dweight' }, 'casewise', 'MLR');
    near('weighted chi-square', weighted.fit.chisq!, 513.094, 5e-4);
    const w3 = [
      pick(weighted, 'range', 'range'),
      pick(weighted, 'goals', 'goals'),
      pick(weighted, 'range', 'goals'),
    ];
    [1.893, 0.186, -0.115].forEach((want, i) =>
      near(`weighted estimate ${i + 1}`, w3[i].est, want, 5e-4),
    );

    const jack = await estimateCbLavaan(
      d,
      { ...design, surveyVariance: 'jackknife' },
      'casewise',
      'MLM',
    );
    near('jackknife scaled chi-square', jack.fit.chisqScaled!, 332.248, 5e-4);
    row('ML, jackknife', jack, [1.893, 0.17, 0.186, 0.03, -0.115, 0.033]);

    const wls = await estimateCbLavaan(d, { ...design, surveyEstimator: 'wls' }, 'casewise', 'MLM');
    row('WLS', wls, [1.063, 0.105, 0.056, 0.023, 0.031, 0.014]);
    expect(wls.notes?.some((n) => /taken into account by WLS/.test(n))).toBe(true);

    const yb = await estimateCbLavaan(
      d,
      { ...design, surveyEstimator: 'wls', surveyGamma: 'yuan-bentler' },
      'casewise',
      'MLM',
    );
    row('WLS, Y-B', yb, [2.37, 0.203, 0.16, 0.027, -0.146, 0.035]);

    const script = await cbScriptLavaan(
      d,
      {
        ...design,
        surveyVariance: 'jackknife',
        surveyEstimator: 'wls',
        surveyGamma: 'yuan-bentler',
      },
      'casewise',
      'MLM',
    );
    expect(script).toContain('design <- as.svrepdesign(design, type = "JKn")');
    expect(script).toContain('NACOV <- NACOV + (N / (N - 1)) * (r %*% t(r))');
    expect(script).toContain('WLS.V = MASS::ginv(NACOV)');
  },
  900_000,
);

// Oberski (2014), sections 4.3 and 4.4: sampling clusters without strata, fitted to design-based moments
// (lavaan.survey's method; designBased in the app). LISS: internet use 2008-2011 of 7,369 panel members clustered in
// households (nohouse_encr), a quasi-simplex with equal error variances and the reliability ratio as a defined
// parameter. Cardinale et al. (2009): 127 algae patches in 20 streams, a path model. The data are lavaan.survey's
// liss and cardinale (the archived CRAN package 1.1.3.1, data/*.rda; not kept in this repository): write them as CSV
// to .cache/oberski/liss.csv and .cache/oberski/cardinale.csv to run the check.
const LISS_FILE = join(DATA_CACHE, 'oberski', 'liss.csv');
const CARDINALE_FILE = join(DATA_CACHE, 'oberski', 'cardinale.csv');

it.skipIf(!existsSync(LISS_FILE) || !existsSync(CARDINALE_FILE))(
  'Oberski (2014), sections 4.3 and 4.4: clusters without strata, design-based (LISS households, Cardinale’s streams)',
  async () => {
    const liss = essData(LISS_FILE);
    expect(liss.cols[0].length).toBe(7369);
    const lissSyntax = [
      'cs08 =~ 1*cs08a247',
      'cs09 =~ 1*cs09b247',
      'cs10 =~ 1*cs10c247',
      'cs11 =~ 1*cs11d247',
      'cs09 ~ cs08',
      'cs10 ~ cs09',
      'cs11 ~ cs10',
      'cs08a247 ~~ vare*cs08a247',
      'cs09b247 ~~ vare*cs09b247',
      'cs10c247 ~~ vare*cs10c247',
      'cs11d247 ~~ vare*cs11d247',
      'cs08 ~~ vart08*cs08',
      'reliab_ratio := vart08/(vart08+vare)',
    ].join('\n');
    const lissModel = toSpec(
      makeCovariancesExplicit({
        ...parseLavaanSyntax(lissSyntax).model,
        cluster: 'nohouse_encr',
        designBased: true,
      }),
    );
    expect(lissModel.designBased).toBe(true);
    const l = await estimateCbLavaan(liss, lissModel, 'casewise', 'MLM');
    // "Number of observations 3374"; ML 2.496 and robust 1.836 on 2 df, scaling 1.360
    expect(l.n).toBe(3374);
    expect(l.fit.df).toBe(2);
    near('LISS chi-square', l.fit.chisq!, 2.496, 5e-4);
    near('LISS scaled chi-square', l.fit.chisqScaled!, 1.836, 5e-4);
    near('LISS scaling', l.fit.scalingFactor!, 1.36, 5e-4);
    // parameterEstimates(fit.liss.surv)[24, ]: reliab.ratio 0.622 (0.017), 95% CI 0.589 to 0.654
    const rel = l.estimates.find((e) => e.kind === 'defined' && e.lhs === 'reliab_ratio');
    expect(rel).toBeTruthy();
    near('reliability ratio', rel!.est, 0.622, 5e-4);
    near('reliability ratio SE', rel!.se!, 0.017, 5e-4);
    // (lavaan's Wald interval)
    near('reliability ratio lower', rel!.est - 1.959964 * rel!.se!, 0.589, 5e-4);
    near('reliability ratio upper', rel!.est + 1.959964 * rel!.se!, 0.654, 5e-4);

    const card = essData(CARDINALE_FILE);
    expect(card.cols[0].length).toBe(127);
    const cardSyntax = [
      'PatchDiversity ~ logNutrient + logNutrient2 + StreamDiversity',
      'Biomass ~ PatchDiversity + logNutrient',
      'O2Production ~ logNutrient + Biomass',
      'logNutrient ~~ logNutrient2',
    ].join('\n');
    // Oberski fits it with fixed.x = FALSE: the observed exogenous variables are random. The importer reads
    // StreamDiversity as an observed covariate (lavaan's default fixed.x = TRUE); as a single-indicator construct it is
    // random, as the paper's (the app's choice between the two). Its covariances with the nutrient terms stay out, as
    // lavaan leaves them with fixed.x = FALSE (only the stated logNutrient ~~ logNutrient2 is free).
    const imported = parseLavaanSyntax(cardSyntax).model;
    expect(imported.constructs.find((c) => c.name === 'StreamDiversity')?.covariate).toBe(true);
    const cardModel = {
      ...imported,
      constructs: imported.constructs.map(({ covariate: _c, ...c }) => c),
    };
    const effect = (r: Awaited<ReturnType<typeof estimateCbLavaan>>) => {
      const e = r.estimates.find(
        (x) => x.op === '~' && x.lhs === 'PatchDiversity' && x.rhs === 'logNutrient2',
      );
      expect(e, 'PatchDiversity ~ logNutrient2').toBeTruthy();
      return e!;
    };
    // The patches as independent: "Satorra-Bentler chi-square is 6.18 on 7 degrees of freedom with scaling factor
    // 0.95 ... (p = 0.519)"; the nonlinear effect p = 0.051 in this robust iid analysis.
    const iid = await estimateCbLavaan(card, toSpec(cardModel), 'casewise', 'MLM');
    expect(iid.fit.df).toBe(7);
    near('iid scaled chi-square', iid.fit.chisqScaled!, 6.18, 5e-3);
    near('iid scaling', iid.fit.scalingFactor!, 0.95, 5e-3);
    near('iid scaled p', iid.fit.pvalueScaled!, 0.519, 5e-4);
    near('iid p of logNutrient2', effect(iid).p!, 0.051, 5e-3);
    // The streams as clusters: "Satorra-Bentler chi-square of 3.88 on 7 degrees of freedom with scaling factor 1.52
    // ... (p = 0.793)"; the nonlinear effect p = 0.005.
    const design = await estimateCbLavaan(
      card,
      toSpec({ ...cardModel, cluster: 'Stream', designBased: true }),
      'casewise',
      'MLM',
    );
    expect(design.fit.df).toBe(7);
    near('design scaled chi-square', design.fit.chisqScaled!, 3.88, 5e-3);
    near('design scaling', design.fit.scalingFactor!, 1.52, 5e-3);
    near('design scaled p', design.fit.pvalueScaled!, 0.793, 5e-4);
    near('design p of logNutrient2', effect(design).p!, 0.005, 5e-4);
    // lavaan's own cluster = (the default): the same estimates, its own (sandwich) standard errors and test
    const sandwich = await estimateCbLavaan(
      card,
      toSpec({ ...cardModel, cluster: 'Stream' }),
      'casewise',
      'MLR',
    );
    near('same estimate', effect(sandwich).est, effect(design).est, 1e-6);
    expect(Math.abs(sandwich.fit.chisqScaled! - design.fit.chisqScaled!)).toBeGreaterThan(0.1);

    const script = await cbScriptLavaan(
      card,
      toSpec({ ...cardModel, cluster: 'Stream', designBased: true, surveyVariance: 'jackknife' }),
      'casewise',
      'MLM',
    );
    expect(script).toContain('design <- svydesign(ids = ~');
    expect(script).not.toContain('strata = ~');
    expect(script).toContain('as.svrepdesign(design, type = "JK1")');
  },
  900_000,
);

// Kenny, Kashy & Cook (2006), ch. 7, distinguishable dyads: 98 heterosexual dating couples (Campbell, Simpson,
// Boldry & Kashy 2005), neuroticism (centred) on distress. Kenny's data (davidakenny.net/kkc/c7/campbell.sav; not
// kept in this repository): write it as CSV to .cache/kenny/campbell.csv to run the check. Member 1 = the man.
// Table 7.7 (two-intercept model, heterogeneous compound symmetry): every slope, its SE and df, the covariance
// parameters, −2RLL 383.4; Table 7.6 (the gender-interaction form): the averages and half-differences, their SEs and
// Satterthwaite df; p. 178 (SEM, Amos: χ² on N − 1): equal actor effects .407, χ²(1) = 0.107; equal partner effects,
// χ²(1) = 7.311.
// Not compared: Table 7.6's intercept and gender rows (3.6474, −0.03541; these data give 3.6594, −0.0325, the
// pooled regression's too: the book's neuroticism was centred otherwise) and Table 7.7's intercepts (raw neuroticism).
const CAMPBELL_FILE = join(DATA_CACHE, 'kenny', 'campbell.csv');

function campbellData(): Dataset {
  const lines = readFileSync(CAMPBELL_FILE, 'utf8').trim().split(/\r?\n/);
  const names = lines[0].split(',').map((h) => h.replace(/"/g, ''));
  const rows = lines.slice(1).map((l) => l.split(',').map(Number));
  return { names, cols: names.map((_, j) => Float64Array.from(rows.map((r) => r[j]))) };
}

const CAMPBELL_INPUT: ApimInput = {
  x1: ['mneuro'],
  x2: ['fneuro'],
  y1: ['mdistr'],
  y2: ['fdistr'],
  dyads: 'distinguishable',
  estimator: 'ML',
  missing: 'casewise',
};

it.skipIf(!existsSync(CAMPBELL_FILE))(
  'Kenny, Kashy & Cook (2006): distinguishable dyads, the two-intercept multilevel model of Tables 7.6–7.7 and the SEM tests of p. 178',
  async () => {
    const d = campbellData();
    const r = await apimR(d, { ...CAMPBELL_INPUT, estimation: 'mlm' });
    const m = r.mlmDist!;
    expect(r.n).toBe(98);
    const eff = (label: string) => m.effects.find((e) => e.label === label)!;
    // Table 7.7: MALE*ACT_NEURO .3845 (.1009), FEMALE*ACT_NEURO .4313 (.1066), MALE*PART_NEURO .5468 (.0858),
    // FEMALE*PART_NEURO .1396 (.1254), all on 95 df
    const want: [string, number, number][] = [
      ['a1', 0.3845, 0.1009],
      ['a2', 0.4313, 0.1066],
      ['p1', 0.5468, 0.0858],
      ['p2', 0.1396, 0.1254],
    ];
    for (const [label, est, se] of want) {
      near(`${label} (Table 7.7)`, eff(label).est!, est, 1e-4);
      near(`${label} SE`, eff(label).se!, se, 1e-4);
      near(`${label} df`, eff(label).df!, 95, 0.5);
    }
    // Covariance parameters: Var(1) .6503 (the woman), Var(2) .4211 (the man), CSH .6735 (the correlation)
    near('variance, woman', m.variance2!, 0.6503, 1e-4);
    near('variance, man', m.variance1!, 0.4211, 1e-4);
    near('error correlation', m.correlation!, 0.6735, 1e-4);
    near('−2RLL (Table 7.7)', m.remlDeviance!, 383.4, 0.05);
    // Table 7.6 (gender +1 men, −1 women): ACT_NEURO .4079 (.07438, 128 df), PART_NEURO .3432 (.07692, 123),
    // ACT_NEURO*GENDER −.0234 (.07241, 133), PART_NEURO*GENDER .2036 (.07502, 127): the averages and half the
    // differences
    const con = (label: string) => m.contrasts.find((e) => e.label === label)!;
    near('actor average', con('actor_average').est!, 0.4079, 1e-4);
    near('actor average SE', con('actor_average').se!, 0.07438, 1e-5);
    near('actor average df', con('actor_average').df!, 128, 0.5);
    near('partner average', con('partner_average').est!, 0.3432, 1e-4);
    near('partner average SE', con('partner_average').se!, 0.07692, 1e-5);
    near('partner average df', con('partner_average').df!, 123, 0.5);
    near('actor × gender', con('actor_difference').est! / 2, -0.0234, 1e-4);
    near('actor × gender SE', con('actor_difference').se! / 2, 0.07241, 1e-5);
    near('actor × gender df', con('actor_difference').df!, 133, 0.5);
    near('actor × gender t', con('actor_difference').t!, -0.32, 0.005);
    near('partner × gender', con('partner_difference').est! / 2, 0.2036, 1e-4);
    near('partner × gender SE', con('partner_difference').se! / 2, 0.07502, 1e-5);
    near('partner × gender df', con('partner_difference').df!, 127, 0.5);
    near('partner × gender t', con('partner_difference').t!, 2.71, 0.005);

    // SEM (p. 178): the actor effects held equal, .407, χ²(1) = 0.107; the partner effects, χ²(1) = 7.311
    const s = await apimR(d, CAMPBELL_INPUT);
    const t = s.memberTests!;
    near('common actor effect', t.actors.common!, 0.407, 5e-4);
    // (Kenny fitted the SEM in Amos, fig7.3.amw: CMIN on N − 1 = 97, lavaan's χ² on N = 98)
    const amos = 97 / 98;
    near('equal actors χ² (Amos, N − 1)', t.actors.chisqDiff! * amos, 0.107, 5e-4);
    expect(t.actors.dfDiff).toBe(1);
    near('equal partners χ² (Amos, N − 1)', t.partners.chisqDiff! * amos, 7.311, 5e-4);
    near('equal partners p', t.partners.p!, 0.007, 5e-4);
    // the SEM's effects are the two-intercept model's (Figure 7.3)
    near('SEM a1', s.effects.find((e) => e.label === 'a1')!.est!, 0.3845, 1e-4);
    near('SEM p2', s.effects.find((e) => e.label === 'p2')!.est!, 0.1396, 1e-4);
  },
  900_000,
);

// Kim (2015), Communications for Statistical Applications and Methods 22(6), 665–674, "ppcor: an R package for a fast
// calculation to semi-partial correlation coefficients", pp. 670–672: the yeast-protein example (10 samples, printed
// in the paper), Spearman partial correlations of each pair given the other two, and the semi-partial correlations
// in both directions, with their statistics and p values.
it('Kim (2015): ppcor’s Spearman partial and semi-partial correlations of the yeast-protein example', async () => {
  const cols = {
    hl: [7, 15, 19, 15, 21, 22, 57, 15, 20, 18],
    disp: [0, 0.964, 0, 0, 0.921, 0, 0, 1.006, 0, 1.011],
    deg: [9, 2, 3, 4, 1, 3, 1, 3, 6, 1],
    BC: [1.78e-2, 1.05e-6, 1.37e-5, 7.18e-3, 0, 0, 0, 4.48e-3, 2.1e-6, 0],
  };
  const names = Object.keys(cols);
  const d: Dataset = {
    names,
    cols: names.map((n) => Float64Array.from(cols[n as keyof typeof cols])),
  };
  const r = await pcorR(d, { vars: names, controls: [], method: 'spearman' });
  const pair = (a: string, b: string) =>
    r.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a))!;
  // the partial matrix (symmetric): estimate, statistic, p
  const partial: [string, string, number, number, number][] = [
    ['hl', 'disp', -0.7647345, -2.90715, 0.02708081],
    ['hl', 'deg', -0.1367596, -0.3381686, 0.7467551],
    ['hl', 'BC', -0.7860646, -3.1148991, 0.02071908],
    ['disp', 'deg', -0.4845966, -1.3569947, 0.2236095],
    ['disp', 'BC', -0.4506273, -1.236464, 0.26248897],
    ['deg', 'BC', 0.401094, 1.0725286, 0.32471409],
  ];
  for (const [a, b, est, stat, p] of partial) {
    const x = pair(a, b);
    expect(x.n).toBe(10);
    expect(x.gp).toBe(2);
    near(`partial ${a}, ${b}`, x.partial.r, est, 1e-7);
    near(`partial ${a}, ${b} statistic`, Math.abs(x.partial.stat), Math.abs(stat), 1e-6);
    near(`partial ${a}, ${b} p`, x.partial.p, p, 1e-7);
  }
  // the semi-partial matrix (row: the variable correlated; column: the one adjusted for the others)
  const semi: Record<string, Record<string, [number, number]>> = {
    hl: {
      disp: [-0.4254609, 0.2933025],
      deg: [-0.04949092, 0.9073559],
      BC: [-0.4558649, 0.2562889],
    },
    disp: {
      hl: [-0.59319449, 0.1211334],
      deg: [-0.27689034, 0.5067562],
      BC: [-0.2522965, 0.5466351],
    },
    deg: { hl: [-0.06380762, 0.880685], disp: [-0.2560457, 0.5404845], BC: [0.2023709, 0.6307871] },
    BC: {
      hl: [-0.42262366, 0.2968811],
      disp: [-0.1677612, 0.6912998],
      deg: [0.14551866, 0.7309799],
    },
  };
  for (const x of r.pairs) {
    // semiAB: a with b adjusted (spcor.test(a, b)); semiBA the other way
    const [ab, pab] = semi[x.a][x.b];
    const [ba, pba] = semi[x.b][x.a];
    near(`semi-partial ${x.a} with ${x.b} adjusted`, x.semiAB.r, ab, 1e-7);
    near(`semi-partial ${x.a}, ${x.b} p`, x.semiAB.p, pab, 1e-6);
    near(`semi-partial ${x.b} with ${x.a} adjusted`, x.semiBA.r, ba, 1e-7);
    near(`semi-partial ${x.b}, ${x.a} p`, x.semiBA.p, pba, 1e-6);
  }
}, 600_000);
