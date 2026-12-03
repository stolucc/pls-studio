// The MAIHDA card (analyses/maihda.tsx, R ps_maihda) on its example (packages.ts: evans2024-maihda), both of its cards
// run as the app opens them, against lme4 fitted to the people directly in desktop R (scripts/validation/maihda.R →
// src/engine/__fixtures__/maihda/reference.json) and against Evans, Leckie, Subramanian, Bell & Merlo's (2024)
// Tables 2–4 (Stata mixed and melogit). The data are downloaded from OSF, not kept in the repository: npm run
// data:fetch first. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import type { MaihdaView } from '../../analyses/maihda';
import { analysisType } from '../../analyses/registry';
import { panelPreset } from '../packages';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near, same } from '../../validation/record';
import { open } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

interface RefModel {
  fixed: number[];
  se: number[];
  between: number;
  within: number;
  vpc: number;
  logLik: number;
  auc?: number;
}
interface Ref {
  lme4: string;
  n: number;
  strata: string[];
  sizes: number[];
  null: RefModel;
  main: RefModel;
  pcv: number;
  predNull: number[];
  predMain: number[];
  xbMain: number[];
}
const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'maihda', 'reference.json'),
    'utf8',
  ),
) as { gaussian: Ref; binomial: Ref };

// Table 3 as printed: the main-effects model's terms in the card's order (female; Black, Hispanic; education 2–4;
// income 2–4; age 2–4), estimates and 95% intervals; for diabetes, odds ratios
type Printed = [number, number, number];
const TABLE3_HBA1C: Printed[] = [
  [38.03, 37.45, 38.62],
  [-0.52, -0.83, -0.21],
  [4.45, 4.08, 4.82],
  [1.04, 0.66, 1.42],
  [-0.54, -1.01, -0.07],
  [-0.55, -1.03, -0.06],
  [-1.13, -1.61, -0.65],
  [0.18, -0.23, 0.6],
  [-0.3, -0.73, 0.12],
  [-1.33, -1.82, -0.83],
  [1.1, 0.65, 1.56],
  [1.81, 1.35, 2.27],
  [5.5, 5.03, 5.98],
];
const TABLE3_DIABETES: Printed[] = [
  [0.09, 0.07, 0.1],
  [0.9, 0.83, 0.98],
  [2.36, 2.15, 2.59],
  [1.19, 1.07, 1.32],
  [0.94, 0.83, 1.06],
  [0.89, 0.79, 1.02],
  [0.81, 0.71, 0.92],
  [1.09, 0.98, 1.22],
  [0.96, 0.86, 1.08],
  [0.79, 0.69, 0.91],
  [1.35, 1.18, 1.55],
  [1.55, 1.35, 1.77],
  [3.06, 2.68, 3.49],
];
// Table 4: the five lowest and five highest strata of the main-effects model (stratum code: sex race education income
// age), N, prediction and approximate 95% interval (HbA1c; diabetes in %)
type Row4 = [string, number, number, number, number];
const TABLE4_HBA1C: Row4[] = [
  ['11441', 111, 34.7, 33.4, 36.1],
  ['21341', 43, 35.0, 33.4, 36.6],
  ['21331', 136, 35.1, 33.8, 36.4],
  ['21241', 15, 35.4, 33.7, 37.2],
  ['21441', 114, 35.7, 34.3, 37.0],
  ['12324', 33, 47.6, 46.0, 49.3],
  ['12134', 29, 47.7, 46.0, 49.3],
  ['22214', 157, 47.8, 46.5, 49.0],
  ['22124', 114, 48.1, 46.8, 49.5],
  ['12114', 112, 48.4, 47.0, 49.7],
];
const TABLE4_DIABETES: Row4[] = [
  ['21441', 114, 4.9, 3.4, 6.8],
  ['11441', 111, 4.9, 3.5, 6.9],
  ['21341', 43, 5.1, 3.6, 7.3],
  ['21241', 15, 5.4, 3.8, 7.7],
  ['21442', 445, 5.6, 4.3, 7.4],
  ['12224', 44, 37.5, 30.2, 45.4],
  ['12134', 29, 37.7, 30.0, 46.1],
  ['12324', 33, 37.8, 30.2, 46.0],
  ['12114', 112, 38.9, 32.3, 46.0],
  ['22124', 114, 40.5, 33.8, 47.5],
];
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

function againstDesktop(r: MaihdaView, ref: Ref, binary: boolean) {
  against({
    label: `scripts/validation/maihda.R: lme4 ${ref.lme4} fitted to the people directly, AUC from ranks`,
    level: 'native',
  });
  same('N', r.n, ref.n);
  same(
    'strata (codes)',
    r.strataRows.map((s) => s.levels.join('')).join(' '),
    ref.strata.join(' '),
  );
  same('strata sizes', r.strataRows.map((s) => s.n).join(' '), ref.sizes.join(' '));
  // (to the optimiser's precision: webR's lme4 stops its optimiser a little off desktop's, 3e-7 on a variance; binary:
  // the card fits the strata's counts, desktop the people)
  const tol = binary ? 2e-5 : 1e-5;
  for (const k of ['null', 'main'] as const) {
    const got = r[k],
      want = ref[k];
    got.fixed.forEach((f, i) => {
      near(`${k}: fixed effect ${i}`, f.est, want.fixed[i], tol);
      near(`${k}: SE of fixed effect ${i}`, f.se, want.se[i], binary ? 1e-3 : 1e-5);
    });
    near(`${k}: between-stratum variance`, got.between.est, want.between, tol);
    if (!binary) near(`${k}: within-stratum variance`, got.within!.est, want.within, 1e-5);
    near(`${k}: VPC`, got.vpc, want.vpc, tol);
    // (the binomial log-likelihood of the counts and the Bernoulli one of the people differ by a constant)
    if (!binary) near(`${k}: log-likelihood`, got.logLik, want.logLik, 1e-5);
    // (each person's probability: lme4's conditional mode against the card's posterior mean)
    if (binary) near(`${k}: AUC`, got.auc!, want.auc!, 2e-4);
  }
  if (binary)
    near(
      'log-likelihood, null − main-effects (the constant cancels)',
      r.null.logLik - r.main.logLik,
      ref.null.logLik - ref.main.logLik,
      1e-4,
    );
  near('PCV', r.pcv, ref.pcv, 1e-5);
  r.strataRows.forEach((s, j) => {
    near(`stratum ${ref.strata[j]}: additive part`, s.main.xb, ref.xbMain[j], tol);
    if (!binary) {
      near(`stratum ${ref.strata[j]}: null-model prediction`, s.null.total, ref.predNull[j], 1e-5);
      near(`stratum ${ref.strata[j]}: prediction`, s.main.total, ref.predMain[j], 1e-5);
    }
  });
}

function againstTables(r: MaihdaView, binary: boolean) {
  against({
    label:
      'Evans, Leckie, Subramanian, Bell & Merlo (2024), SSM - Population Health 26, 101664, Tables 2–4 (Stata)',
    level: 'published',
  });
  same(
    'Table 2: strata of ≥100, ≥50, ≥30, ≥20, ≥10, <10 people',
    r.sizes.map((s) => s.count).join(' '),
    '107 202 267 311 347 37',
  );
  const show = (x: number) => (binary ? Math.exp(x) : x);
  (binary ? TABLE3_DIABETES : TABLE3_HBA1C).forEach(([est, lo, hi], i) => {
    const f = r.main.fixed[i];
    near(`Table 3, main-effects model, term ${i}`, show(f.est), est, 0.005);
    near(`Table 3, term ${i}: lower limit`, show(f.lo), lo, 0.005);
    near(`Table 3, term ${i}: upper limit`, show(f.hi), hi, 0.005);
  });
  const nul = r.null.fixed[0];
  if (binary) {
    near('Table 3, null model: odds of the intercept', Math.exp(nul.est), 0.16, 0.005);
    near('Table 3: between-stratum variance, null', r.null.between.est, 0.39, 0.005);
    near('Table 3: its lower limit', r.null.between.lo, 0.32, 0.005);
    near('Table 3: its upper limit', r.null.between.hi, 0.49, 0.005);
    near('Table 3: between-stratum variance, main effects', r.main.between.est, 0.03, 0.005);
    near('Table 3: its lower limit', r.main.between.lo, 0.02, 0.005);
    near('Table 3: its upper limit', r.main.between.hi, 0.06, 0.005);
    near('Table 3: VPC, null (%)', 100 * r.null.vpc, 10.7, 0.05);
    near('Table 3: VPC, main effects (%)', 100 * r.main.vpc, 0.9, 0.05);
    near('Table 3: PCV (%)', 100 * r.pcv, 92.2, 0.05);
    near('Table 3: AUC, null', r.null.auc!, 0.68, 0.005);
    near('Table 3: AUC, main effects', r.main.auc!, 0.67, 0.005);
  } else {
    near('Table 3, null model: intercept', nul.est, 40.79, 0.005);
    near('Table 3: its lower limit', nul.lo, 40.44, 0.005);
    near('Table 3: its upper limit', nul.hi, 41.13, 0.005);
    const v: [string, { est: number; lo: number; hi: number }, Printed][] = [
      ['between-stratum variance, null', r.null.between, [9.33, 7.82, 11.14]],
      ['between-stratum variance, main effects', r.main.between, [0.8, 0.55, 1.15]],
      ['within-stratum variance, null', r.null.within!, [90.26, 88.89, 91.66]],
      ['within-stratum variance, main effects', r.main.within!, [90.27, 88.89, 91.66]],
    ];
    for (const [label, got, [est, lo, hi]] of v) {
      near(`Table 3: ${label}`, got.est, est, 0.005);
      near(`Table 3: ${label}, lower limit`, got.lo, lo, 0.005);
      near(`Table 3: ${label}, upper limit`, got.hi, hi, 0.005);
    }
    near('Table 3: VPC, null (%)', 100 * r.null.vpc, 9.4, 0.05);
    near('Table 3: VPC, main effects (%)', 100 * r.main.vpc, 0.9, 0.05);
    near('Table 3: PCV (%)', 100 * r.pcv, 91.4, 0.05);
  }
  const sorted = [...r.strataRows].sort((a, b) => a.main.total - b.main.total);
  const ends = [...sorted.slice(0, 5), ...sorted.slice(-5)];
  const scale = (x: number) => (binary ? 100 * logistic(x) : x);
  (binary ? TABLE4_DIABETES : TABLE4_HBA1C).forEach(([code, n, est, lo, hi], i) => {
    const s = ends[i];
    same(`Table 4, rank ${i < 5 ? i + 1 : 384 - 9 + i}: stratum`, s.levels.join(''), code);
    same(`Table 4, stratum ${code}: N`, s.n, n);
    near(`Table 4, stratum ${code}: prediction`, scale(s.main.total), est, 0.05);
    near(`Table 4, stratum ${code}: lower limit`, scale(s.main.lo), lo, 0.05);
    near(`Table 4, stratum ${code}: upper limit`, scale(s.main.hi), hi, 0.05);
  });
}

it('evans2024-maihda: HbA1c, the linear MAIHDA, as lme4 fits the people and as Tables 2–4 print it', async () => {
  const { run } = await open('evans2024-maihda', 'Intersectional MAIHDA', ['lme4']);
  const r = await run<MaihdaView>();
  same('warnings', r.warnings.join('; '), '');
  againstDesktop(r, REF.gaussian, false);
  againstTables(r, false);
}, 600_000);

it('evans2024-maihda: diabetes, the logistic MAIHDA, as lme4 fits the people and as Tables 2–4 print it', async () => {
  const { ex, ctx } = await open('evans2024-maihda', 'Intersectional MAIHDA', ['lme4']);
  const t = analysisType('maihda')!;
  const options = t.parseOptions({ ...t.defaults(ctx), ...panelPreset(ex.morePanels![0]) })!;
  const r = (await t.run(options as never, ctx, () => {})) as MaihdaView;
  same('warnings', r.warnings.join('; '), '');
  againstDesktop(r, REF.binomial, true);
  againstTables(r, true);
}, 600_000);
