// The validity card examples (cards/validity.ts) in webR: each example's data loaded as the app loads it, its cards set up
// from the example's options and run as the Run button runs them, and compared with their references:
//   - seminr-corprep-cmb: seminr 2.6.0 run natively in desktop R 4.6.2 (scripts/validation/validity_cards.R):
//     diag(solve(cor(m$construct_scores))) of the extended corporate reputation model, and psych 2.6.9's
//     principal(X, nfactors = 1, rotate = "none") on the 31 indicators' complete cases;
//   - polit-cvi: the I-CVIs, S-CVI/UA and S-CVI/Ave Polit & Beck (2006) print in Table 1, and pc and k* by
//     Polit, Beck & Owen's (2007) formula (desktop R, the same script);
//   - cmv-survey: the correlational marker, CFA marker and equal-loading unmeasured method factor written out by hand
//     in lavaan 0.7-3, desktop R 4.6.2 (scripts/validation/method_variance.R → __fixtures__/methodVariance/cmv-survey.json);
//   - lindell-whitney-marker: Lindell & Whitney's (2001) Table 2 (item data drawn to have its scale correlations and
//     reliabilities exactly, scripts/validation/lindellWhitneySample.R), Equations 4, 6 and 2;
//   - williams-cfa-marker: Williams, Hartman & Cavazotte's (2010) Tables 4-6 (data drawn from their Method-U
//     population, scripts/validation/williamsSample.R): Phases I-III;
//   - williams-anderson-measured: Williams & Anderson's (1994) Tables 2-3, measured method factors (data with exactly
//     the moments of Table 1, scripts/validation/williamsAnderson1994Sample.R);
//   - brown-cluster-a-mtmm, green-mood-mtmm, eid-sun-mtmm: the published fits and estimates of Brown (2015, ch. 6: Table 6.1's MTMM
//     matrix and Green, Goldman & Salovey's 1993 matrix) and Eid (2000, Application II), the data drawn to have the
//     published matrices exactly (scripts/validation/mtmmSamples.R).
// Run with WEBR_TESTS=1 npx vitest run src/examples/cards/validity.

import { afterAll, beforeAll, expect, it } from 'vitest';
import { analysisType } from '../../analyses/registry';
import type { AnalysisCtx } from '../../analyses/types';
import { plsOptions } from '../../analyses/plsAssessment';
import type { Dataset } from '../../engine/types';
import { categoriesOf } from '../../io';
import { DEFAULT_SETTINGS, toSpec } from '../../model/project';
import { rCall, type RPackage } from '../../rengine/bridge';
import { callJson, withR } from '../../rengine/runtime';
import commonR from '../../rengine/R/common.R?raw';
import { estimatePlsR } from '../../rengine/pls';
import type {
  CmbResult,
  CviResult,
  MethodVarianceResult,
  MtmmModelId,
  MtmmResult,
} from '../../rengine/validity';
import cmv from '../../engine/__fixtures__/methodVariance/cmv-survey.json';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, cleanRun, example, near, same } from '../../validation/record';
import {
  exampleModel,
  examplePanels,
  exampleSettings,
  PACKAGE_EXAMPLES,
  panelPreset,
  type ExamplePanel,
  type PackageExample,
} from '../packages';
import { exampleTestData } from '../testData';
import { CARD_VALIDITY } from './validity';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ex = (id: string) => {
  // (the card examples, or a book's example that opens this card: byrne-ch10-mtmm)
  const e = CARD_VALIDITY.find((x) => x.id === id) ?? PACKAGE_EXAMPLES.find((x) => x.id === id);
  if (!e) throw new Error(`No example ${id}`);
  return e;
};

/** The example's data as the app opens it: a CSV shipped with the app or the package's dataset. */
async function load(e: PackageExample): Promise<Dataset> {
  const fromFile = exampleTestData(e);
  if (fromFile) return fromFile;
  const raw = await rCall<{
    names: string[];
    cols: (number | null)[][];
    levels?: Record<string, string[]>;
  }>(
    'ps_dataset',
    { package: e.data.package, name: e.data.name, na: e.data.na ?? [] },
    e.data.package as RPackage,
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    ...categoriesOf(raw.levels),
  };
}

/** One of the example's cards run as the app runs it (options through parseOptions, blocked() clear), its run checked clean. */
async function runPanel<R>(id: string, ctx: AnalysisCtx, p: ExamplePanel): Promise<R> {
  const t = analysisType(p.kind)!;
  const options = t.parseOptions({ ...t.defaults(ctx), ...panelPreset(p) })!;
  expect(t.blocked?.(options, ctx) ?? null, `${id}: the ${p.kind} card is ready to run`).toBeNull();
  const r = (await t.run(options, ctx, () => {})) as R & { warnings: string[] };
  cleanRun(r.warnings.length);
  expect(r.warnings, `${id} warned`).toEqual([]);
  return r;
}

it('seminr-corprep-cmb: full-collinearity VIFs of seminr’s construct scores, and Harman’s test on the indicators', async () => {
  const e = ex('seminr-corprep-cmb');
  example(e.id, {
    title: e.title,
    method: 'PLS-SEM',
    packages: ['seminr', 'psych'],
    definition: e,
  });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  ctx.pls = await estimatePlsR(data, toSpec(ctx.model!), plsOptions(ctx.settings), 'seminr');
  const [vifPanel, harmanPanel] = examplePanels(e);
  const vif = await runPanel<CmbResult>(e.id, ctx, vifPanel);
  against({
    label:
      'seminr 2.6.0 in desktop R 4.6.2: diag(solve(cor(construct_scores))) of the extended corporate reputation model (scripts/validation/validity_cards.R)',
    level: 'native',
  });
  same('n', vif.n, 344);
  same('type', vif.type, 'vif');
  const VIF: [string, number][] = [
    ['QUAL', 4.27530465],
    ['PERF', 3.15195087],
    ['CSOR', 2.17468869],
    ['ATTR', 2.20154459],
    ['COMP', 2.76883519],
    ['LIKE', 2.68939866],
    ['CUSA', 2.02318416],
    ['CUSL', 2.3223171],
  ];
  same('constructs', vif.rows!.map((x) => x.variable).join(', '), VIF.map(([k]) => k).join(', '));
  for (const [k, v] of VIF) {
    const row = vif.rows!.find((x) => x.variable === k)!;
    near(`VIF of ${k}`, row.vif, v, 1e-5);
    near(`R² of ${k}`, row.r2, 1 - 1 / v, 1e-6);
  }
  near('largest VIF', vif.maxVif!, 4.27530465, 1e-5);
  const harman = await runPanel<CmbResult>(e.id, ctx, harmanPanel);
  against({
    label:
      'psych 2.6.9 in desktop R 4.6.2: principal(X, nfactors = 1, rotate = "none") on the 31 indicators’ 336 complete cases (scripts/validation/validity_cards.R)',
    level: 'native',
  });
  same('complete cases', harman.n, 336);
  same('indicators', harman.vars.length, 31);
  near('share of variance of the single component', harman.share!, 0.4072987408, 1e-7);
  near('sum of squared loadings', harman.ssLoadings!, 12.62626097, 1e-6);
  near('largest eigenvalue', harman.eigenvalues![0], 12.62626097, 1e-6);
  same('eigenvalues above 1', harman.kaiser!, 4);
  expect(harman.loadings).toHaveLength(31);
  // One common factor (minimum residual) instead of a principal component: against psych::fa run directly.
  const fa = await runPanel<CmbResult>(e.id, ctx, { ...harmanPanel, extraction: 'fa' } as never);
  expect(fa.extraction).toBe('fa');
  const cols = fa.vars.map((v) => JSON.stringify(v)).join(', ');
  const direct = (await withR(['jsonlite', 'seminr', 'psych'], { common: commonR }, (webR) =>
    callJson(
      webR,
      `data(corp_rep_data, package = "seminr"); X <- corp_rep_data[, c(${cols})]; X[X == -99] <- NA; X <- X[complete.cases(X), ]  # (-99: missing)
       h <- suppressWarnings(psych::fa(X, nfactors = 1, fm = "minres", rotate = "none"))
       ps_json(list(n = nrow(X), share = h$Vaccounted["Proportion Var", 1], ss = h$Vaccounted["SS loadings", 1]))`,
      null,
    ),
  )) as { n: number; share: number; ss: number };
  same('fa: complete cases', fa.n, direct.n);
  near('fa: share of variance of the single factor', fa.share!, direct.share, 1e-7);
  near('fa: sum of squared loadings', fa.ssLoadings!, direct.ss, 1e-6);
  // (a common factor leaves the unique variance out: a smaller share than the component's)
  expect(fa.share!).toBeLessThan(harman.share!);
}, 900_000);

it('polit-cvi: Polit & Beck’s (2006) Table 1 and the modified kappa of Polit, Beck & Owen (2007)', async () => {
  const e = ex('polit-cvi');
  example(e.id, { title: e.title, method: 'Measurement', packages: ['stats'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: { ...DEFAULT_SETTINGS, ...e.settings },
    pls: null,
    projectName: e.title,
  };
  const r = await runPanel<CviResult>(e.id, ctx, e.panel!);
  against({
    label:
      'Polit & Beck (2006), Table 1: the printed I-CVIs, S-CVI/UA and S-CVI/Ave (two decimals)',
    level: 'published',
    url: 'https://doi.org/10.1002/nur.20147',
  });
  same('items', r.nItems, 10);
  same('experts', r.experts.length, 3);
  for (let i = 0; i < 7; i++) near(`I-CVI of item ${i + 1}`, r.items[i].icvi, 1.0, 1e-12);
  for (let i = 7; i < 10; i++) near(`I-CVI of item ${i + 1}`, r.items[i].icvi, 0.67, 0.005);
  near('S-CVI/UA', r.scviUA, 0.7, 1e-12);
  near('S-CVI/Ave', r.scviAve, 0.9, 1e-12);
  against({
    label:
      'Polit, Beck & Owen (2007): pc = N! / [A! (N − A)!] × .5ᴺ and k* = (I-CVI − pc) / (1 − pc), computed in desktop R (scripts/validation/validity_cards.R)',
    level: 'native',
  });
  for (let i = 0; i < 7; i++) {
    near(`pc of item ${i + 1}`, r.items[i].pc, 0.125, 1e-12);
    near(`k* of item ${i + 1}`, r.items[i].kappa, 1, 1e-12);
  }
  for (let i = 7; i < 10; i++) {
    near(`pc of item ${i + 1}`, r.items[i].pc, 0.375, 1e-12);
    near(`k* of item ${i + 1}`, r.items[i].kappa, 0.4666666667, 1e-9);
  }
  same('item labels', r.items.map((x) => x.item).join(' '), '1 2 3 4 5 6 7 8 9 10');
  same(
    'each expert rated every item',
    r.expertProportions.map((x) => x.rated).join(','),
    '10,10,10',
  );
}, 600_000);

it('cmv-survey: the correlational marker, the CFA marker and the unmeasured method factor, as lavaan by hand', async () => {
  const e = ex('cmv-survey');
  example(e.id, { title: e.title, method: 'Measurement', packages: ['lavaan'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  const [markerPanel, cfaPanel, ulmcPanel] = examplePanels(e);
  const PAIRS = [
    'Satisfaction–Commitment',
    'Satisfaction–Turnover intention',
    'Commitment–Turnover intention',
  ];
  const pairName = (x: { a: string; b: string }) => `${x.a}–${x.b}`;

  const marker = await runPanel<MethodVarianceResult>(e.id, ctx, markerPanel);
  against({
    label:
      'Lindell & Whitney (2001) by hand in desktop R 4.6.2: item-mean scores, rS the smallest positive marker correlation, (r − rS) / (1 − rS), t on N − 3 df (scripts/validation/method_variance.R)',
    level: 'native',
  });
  same('n', marker.n, cmv.n);
  same('pairs', marker.pairs.map(pairName).join(', '), PAIRS.join(', '));
  near('rS', marker.rS!, cmv.marker.rS, 1e-10);
  marker.pairs.forEach((x, i) => {
    near(`r, ${PAIRS[i]}`, x.r!, cmv.marker.r[i], 1e-10);
    near(`corrected r, ${PAIRS[i]}`, x.corrected!, cmv.marker.corrected[i], 1e-10);
    near(`t, ${PAIRS[i]}`, x.t!, cmv.marker.t[i], 1e-8);
    near(
      `disattenuated (Equation 6), ${PAIRS[i]}`,
      x.disattenuated!,
      cmv.marker.disattenuated[i],
      1e-10,
    );
  });
  marker.reliability!.forEach((x, i) =>
    near(`coefficient alpha of ${x.construct}`, x.alpha, cmv.marker.alpha[i], 1e-10),
  );
  marker.sensitivity!.forEach((x, i) =>
    near(`sensitivity: rS at α = ${x.level}`, x.rS, cmv.marker.rSUpper[i], 1e-10),
  );

  const cfa = await runPanel<MethodVarianceResult>(e.id, ctx, cfaPanel);
  against({
    label:
      'Williams, Hartman & Cavazotte (2010) by hand in lavaan 0.7-3, desktop R 4.6.2: CFA, Baseline, Method-C, Method-U, Method-R (scripts/validation/method_variance.R)',
    level: 'native',
  });
  same(
    'models',
    cfa.fits!.map((f) => f.model).join(', '),
    'CFA, Baseline, Method-C, Method-U, Method-R',
  );
  cfa.fits!.forEach((f, i) => near(`χ² of ${f.model}`, f.chisq!, cmv.cfamarker.chisq[i], 1e-4));
  same('Method-U fits better', String(cfa.unequal), String(cmv.cfamarker.unequal));
  const cmvTest = cfa.tests!.find((t) => t.test === 'cmv')!;
  near(
    'Δχ² Baseline − Method-C',
    cmvTest.chisq!,
    cmv.cfamarker.chisq[1] - cmv.cfamarker.chisq[2],
    1e-4,
  );
  same('Δdf Baseline − Method-C', cmvTest.df!, 1);
  cfa.pairs.forEach((x, i) => {
    near(`Baseline correlation, ${PAIRS[i]}`, x.uncorrected!, cmv.cfamarker.uncorrected[i], 1e-5);
    near(`Method-C correlation, ${PAIRS[i]}`, x.corrected!, cmv.cfamarker.corrected[i], 1e-5);
  });
  cfa.cfaReliability!.forEach((x, i) => {
    near(`Phase II total reliability, ${x.construct}`, x.total!, cmv.cfamarker.total[i], 1e-5);
    if (i < 3) {
      near(
        `Phase II substantive reliability, ${x.construct}`,
        x.substantive!,
        cmv.cfamarker.substantive[i],
        1e-5,
      );
      near(`Phase II method reliability, ${x.construct}`, x.method!, cmv.cfamarker.method[i], 1e-5);
    }
  });
  const [s05, s01] = cfa.methodS!;
  s05.corrected.forEach((v, i) =>
    near(`Method-S(.05) correlation, ${PAIRS[i]}`, v!, cmv.cfamarker.methodS05[i], 1e-5),
  );
  s01.corrected.forEach((v, i) =>
    near(`Method-S(.01) correlation, ${PAIRS[i]}`, v!, cmv.cfamarker.methodS01[i], 1e-5),
  );

  const ulmc = await runPanel<MethodVarianceResult>(e.id, ctx, ulmcPanel);
  against({
    label:
      'Williams, Cote & Buckley (1989), equal method loadings, by hand in lavaan 0.7-3, desktop R 4.6.2: trait only, trait/method, trait/method-R (scripts/validation/method_variance.R)',
    level: 'native',
  });
  same('a unique proper solution', String(ulmc.identified), 'true');
  const chi = (m: string) => ulmc.fits!.find((f) => f.model === m)!.chisq!;
  near('χ² of the trait-only model', chi('Trait only'), cmv.ulmc.chisq[0], 1e-4);
  near('χ² of the trait/method model', chi('Trait/method'), cmv.ulmc.chisq[1], 1e-4);
  near('χ² of the trait/method-R model', chi('Trait/method-R'), cmv.ulmc.chisq[2], 1e-4);
  ulmc.pairs.forEach((x, i) =>
    near(`corrected correlation, ${PAIRS[i]}`, x.corrected!, cmv.ulmc.corrected[i], 1e-4),
  );
  ulmc.methodLoadings!.forEach((m, i) =>
    near(`method loading of ${m.item}`, m.loading!, cmv.ulmc.methodLoadings[i], 1e-4),
  );
  // the free-loading variant: improper in these data, reported as such (no test, no corrected correlations)
  const free = (await analysisType('methodvariance')!.run(
    {
      ...analysisType('methodvariance')!.parseOptions({
        ...panelPreset(ulmcPanel),
        methodLoadings: 'free',
      })!,
    },
    ctx,
    () => {},
  )) as MethodVarianceResult;
  same('free loadings: identified', String(free.identified), 'false');
  same('free loadings: improper', String(free.improper), 'true');
  expect(free.pairs.every((x) => x.corrected === null)).toBe(true);
}, 900_000);

it('ps_method_variance refuses what it cannot fit: no marker, an item in two constructs, a one-item construct', async () => {
  const d: Dataset = {
    names: ['a1', 'a2', 'b1', 'b2', 'm1', 'm2'],
    cols: Array.from({ length: 6 }, (_, k) =>
      Float64Array.from({ length: 20 }, (_, i) => ((i * (k + 3)) % 7) + 1),
    ),
  };
  const { methodVarianceRequest } = await import('../../rengine/validity');
  const call = (
    constructs: { name: string; indicators: string[] }[],
    marker: string,
    technique = 'cfamarker',
  ) =>
    rCall(
      'ps_method_variance',
      methodVarianceRequest(d, {
        technique: technique as 'cfamarker',
        constructs,
        marker,
        methodLoadings: 'free',
      }),
      'lavaan',
    );
  const A = { name: 'A', indicators: ['a1', 'a2'] };
  const B = { name: 'B', indicators: ['b1', 'b2'] };
  const M = { name: 'M', indicators: ['m1', 'm2'] };
  await expect(call([A, B, M], '')).rejects.toThrow(/marker construct/);
  await expect(call([A, { name: 'B', indicators: ['a2', 'b1'] }, M], 'M')).rejects.toThrow(
    /one construct only/,
  );
  await expect(call([A, { name: 'B', indicators: ['b1'] }, M], 'M')).rejects.toThrow(
    /at least two items/,
  );
  await expect(call([A, M], 'M')).rejects.toThrow(/two substantive/);
  await expect(call([A, B], '', 'other')).rejects.toThrow(/Invalid method-variance technique/);
}, 300_000);

/** The example's MTMM card run as the app runs it, and a model of its result by id. */
async function mtmmRun(id: string) {
  const e = ex(id);
  example(e.id, { title: e.title, method: 'Measurement', packages: ['lavaan'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  const [panel] = examplePanels(e);
  const r = await runPanel<MtmmResult>(e.id, ctx, panel);
  const model = (m: MtmmModelId) => r.models.find((x) => x.id === m)!;
  return { r, model, data };
}

/** CFI and TLI against LISREL's baseline, a normal-theory WLS χ² of the independence model: n Σ r² over the
 *  distinct correlations (Brown's figures; lavaan's ML baseline is smaller). */
function lisrelIncremental(data: Dataset, chisq: number, df: number) {
  const n = data.cols[0].length;
  const p = data.cols.length;
  const mean = data.cols.map((col) => col.reduce((a, b) => a + b, 0) / n);
  const cov = (i: number, j: number) =>
    data.cols[i].reduce((a, x, k) => a + (x - mean[i]) * (data.cols[j][k] - mean[j]), 0);
  let r2 = 0;
  for (let i = 0; i < p; i++)
    for (let j = 0; j < i; j++) r2 += cov(i, j) ** 2 / (cov(i, i) * cov(j, j));
  const base = n * r2;
  const dfb = (p * (p - 1)) / 2;
  return {
    cfi: 1 - (chisq - df) / (base - dfb),
    tli: (base / dfb - chisq / df) / (base / dfb - 1),
  };
}

it('byrne-ch10-mtmm: Widaman’s four general CFA models and their comparisons (Byrne 2012, Tables 10.3 and 10.4)', async () => {
  const { r, model } = await mtmmRun('byrne-ch10-mtmm');
  against({
    label:
      'Byrne (2012), Structural Equation Modeling with Mplus, ch. 10, Tables 10.3 and 10.4: the Mplus output printed in the book',
    url: 'https://doi.org/10.4324/9780203807644',
    level: 'published',
  });
  same('n', r.n, 193);
  // Table 10.3 (ACSELF's residual variance held at 0 in every model): χ², df, CFI, RMSEA and its interval, SRMR
  const T103: [MtmmModelId, string, number, number, number, number, number, number, number][] = [
    ['CTCM', 'Model 1', 77.164, 77, 1, 0.003, 0, 0.041, 0.042],
    ['NTCM', 'Model 2', 335.635, 99, 0.829, 0.111, 0.098, 0.124, 0.084],
    ['PCTCM', 'Model 3', 216.164, 83, 0.904, 0.091, 0.076, 0.106, 0.071],
    ['CTUM', 'Model 4', 111.117, 83, 0.98, 0.042, 0.017, 0.061, 0.067],
  ];
  for (const [id, what, chisq, df, cfi, rmsea, lo, hi, srmr] of T103) {
    const m = model(id);
    near(`${what}: χ²`, m.chisq!, chisq, 0.0005);
    same(`${what}: df`, m.df!, df);
    near(`${what}: CFI`, m.cfi!, cfi, 0.0005);
    near(`${what}: RMSEA`, m.rmsea!, rmsea, 0.0005);
    near(`${what}: RMSEA, lower limit`, m.rmsea_lo!, lo, 0.0005);
    near(`${what}: RMSEA, upper limit`, m.rmsea_hi!, hi, 0.0005);
    near(`${what}: SRMR (Mplus’s)`, m.srmr!, srmr, 0.0005);
  }
  // Table 10.4: Widaman's comparisons with Model 1
  const T104: [string, number, number, number][] = [
    ['convergent', 258.471, 22, 0.171],
    ['traits', 139, 6, 0.096],
    ['methods', 33.953, 6, 0.02],
  ];
  for (const [kind, chisq, df, cfi] of T104) {
    const k = r.comparisons.find((x) => x.kind === kind)!;
    near(`${kind}: Δχ²`, k.chisq!, chisq, 0.001);
    same(`${kind}: Δdf`, k.df!, df);
    near(`${kind}: ΔCFI`, k.cfi!, cfi, 0.0005);
    expect(k.p!).toBeLessThan(0.001);
  }
}, 300_000);

it('brown-cluster-a-mtmm: Brown’s traits-only and correlated-uniqueness models of Table 6.1 (Table 6.4)', async () => {
  const { r, model, data } = await mtmmRun('brown-cluster-a-mtmm');
  against({
    label:
      'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., ch. 6: the fits in the text and Table 6.4 (LISREL)',
    level: 'published',
  });
  same('n', r.n, 500);
  const ct = model('CT');
  near('traits only: χ²', ct.chisq!, 455.32, 0.006);
  same('traits only: df', ct.df!, 24);
  near('traits only: SRMR', ct.srmr!, 0.063, 0.0005);
  near('traits only: RMSEA', ct.rmsea!, 0.19, 0.0005);
  near('traits only: RMSEA, lower limit', ct.rmsea_lo!, 0.175, 0.0005);
  near('traits only: RMSEA, upper limit', ct.rmsea_hi!, 0.205, 0.0005);
  // Brown's CFI .843 and TLI .765 come from LISREL's baseline
  const lisrel = lisrelIncremental(data, ct.chisq!, ct.df!);
  near('traits only: CFI with LISREL’s baseline', lisrel.cfi, 0.843, 0.0005);
  near('traits only: TLI with LISREL’s baseline', lisrel.tli, 0.765, 0.0005);

  const cu = model('CTCU');
  same('correlated uniqueness: proper', String(cu.proper), 'true');
  near('correlated uniqueness: χ²', cu.chisq!, 14.37, 0.005);
  same('correlated uniqueness: df', cu.df!, 15);
  near('correlated uniqueness: SRMR', cu.srmr!, 0.025, 0.0005);
  near('correlated uniqueness: RMSEA', cu.rmsea!, 0, 0.0005);
  near('correlated uniqueness: RMSEA, upper limit', cu.rmsea_hi!, 0.04, 0.005);
  const LOADINGS: [string, number][] = [
    ['PARI', 0.712],
    ['PARC', 0.841],
    ['PARO', 0.788],
    ['SZTI', 0.788],
    ['SZTC', 0.768],
    ['SZTO', 0.843],
    ['SZDI', 0.769],
    ['SZDC', 0.86],
    ['SZDO', 0.872],
  ];
  for (const [item, l] of LOADINGS)
    near(
      `correlated uniqueness: loading of ${item}`,
      cu.indicators!.find((x) => x.item === item)!.trait_loading!,
      l,
      0.0006,
    );
  const TRAITS: [string, string, number][] = [
    ['Paranoid', 'Schizotypal', 0.381],
    ['Paranoid', 'Schizoid', 0.359],
    ['Schizotypal', 'Schizoid', 0.31],
  ];
  for (const [a, b, v] of TRAITS)
    near(
      `correlated uniqueness: ${a}–${b}`,
      cu.traits!.find((x) => x.a === a && x.b === b)!.r,
      v,
      0.0006,
    );
  const ERRORS: [string, string, number][] = [
    ['PARI', 'SZTI', 0.094],
    ['PARI', 'SZDI', 0.198],
    ['SZTI', 'SZDI', 0.293],
    ['PARC', 'SZTC', -0.037],
    ['PARC', 'SZDC', -0.073],
    ['SZTC', 'SZDC', -0.108],
    ['PARO', 'SZTO', 0.137],
    ['PARO', 'SZDO', 0.111],
    ['SZTO', 'SZDO', 0.126],
  ];
  for (const [a, b, v] of ERRORS)
    near(
      `correlated error ${a}–${b}`,
      cu.uniqueness!.find((x) => x.a === a && x.b === b)!.r,
      v,
      0.0006,
    );
  // Brown does not report the method-factor models ("propensity for improper solutions"); here they are flagged
  for (const id of ['CTCM', 'CTUM', 'CTCM1'] as const)
    same(`${id}: a proper solution`, String(model(id).proper), 'false');
}, 900_000);

it('green-mood-mtmm: Green, Goldman & Salovey’s happy and sad mood, correlated uniqueness (Brown 2015, Figure 6.3)', async () => {
  const { r, model, data } = await mtmmRun('green-mood-mtmm');
  against({
    label:
      'Brown (2015), ch. 6: the correlated-uniqueness fit of Green et al.’s (1993) matrix (LISREL)',
    level: 'published',
  });
  same('n', r.n, 304);
  // (all seven models: CT, CU, CTCM, CTUM, CT-C(M−1) and Widaman's no traits and perfectly correlated traits)
  same('models fitted', r.models.length, 7);
  same('reference: the first method by position', r.reference, 'ACL');
  const cu = model('CTCU');
  same('correlated uniqueness: proper', String(cu.proper), 'true');
  near('χ²', cu.chisq!, 26.21, 0.01);
  same('df', cu.df!, 15);
  near('p', cu.p!, 0.036, 0.0005);
  near('SRMR', cu.srmr!, 0.026, 0.0005);
  near('RMSEA', cu.rmsea!, 0.05, 0.0005);
  near('RMSEA, lower limit', cu.rmsea_lo!, 0.01, 0.005);
  near('RMSEA, upper limit', cu.rmsea_hi!, 0.08, 0.0005);
  const lisrel = lisrelIncremental(data, cu.chisq!, cu.df!);
  near('CFI with LISREL’s baseline', lisrel.cfi, 0.996, 0.0005);
  near('TLI with LISREL’s baseline', lisrel.tli, 0.993, 0.0005);
  near('Happy–Sad', cu.traits![0].r, -0.87, 0.005);
}, 900_000);

it('eid-sun-mtmm: Eid’s CT-C(M−1) model of sun seeking, suntan item as reference (Tables 3 and 4)', async () => {
  const { r, model, data } = await mtmmRun('eid-sun-mtmm');
  against({
    label:
      'Eid (2000), Psychometrika 65(2), Application II: the fits in the text and Table 4 (LISREL 8); the covariance matrix is printed to two decimals, so χ² differs within the rounding (±.005 on each entry moves it from 5.8 to 8.3)',
    level: 'published',
  });
  same('n', r.n, 515);
  same('reference', r.reference, 'suntan');
  const m1 = model('CTCM1');
  same('CT-C(M−1): proper', String(m1.proper), 'true');
  near('CT-C(M−1): χ²', m1.chisq!, 6.59, 0.3);
  same('CT-C(M−1): df', m1.df!, 5);
  near('CT-C(M−1): CAIC', m1.caic!, 122.5, 0.3);
  // CAIC as LISREL computes it: χ² + npar (1 + ln N), npar = 21 − df
  near('CAIC = χ² + npar (1 + ln N)', m1.caic! - m1.chisq!, 16 * (1 + Math.log(515)), 1e-9);
  const cu = model('CTCU');
  near('correlated uniqueness: χ²', cu.chisq!, 9.06, 0.75);
  same('correlated uniqueness: df', cu.df!, 5);
  near('correlated uniqueness: CAIC', cu.caic!, 124.97, 0.75);
  expect(m1.caic!, 'CT-C(M−1) has the smaller CAIC').toBeLessThan(cu.caic!);
  same('correlated methods: identified', String(model('CTCM').identified), 'false');
  near('trait correlation', m1.traits![0].r, 0.9, 0.005);
  near('method correlation', m1.methods![0].r, 0.33, 0.01);
  // Table 4: reliability, consistency and method specificity (Con(T) of the sunbathing behaviour item: the table's
  // .67 disagrees with its own .58 / .77 = .75; checked against the ratio)
  const TABLE4: [string, number, number | null, number | null][] = [
    ['beh_suntan', 0.8, null, null],
    ['int_suntan', 0.8, null, null],
    ['beh_avoidance', 0.62, 0.19, 0.43],
    ['int_avoidance', 0.57, 0.21, 0.36],
    ['beh_sunbathing', 0.77, 0.58, 0.19],
    ['int_sunbathing', 0.83, 0.62, 0.21],
  ];
  for (const [item, rel, con, ms] of TABLE4) {
    const x = m1.indicators!.find((i) => i.item === item)!;
    near(`${item}: reliability`, x.trait_share + x.method_share, rel, 0.015);
    if (con !== null) near(`${item}: consistency`, x.trait_share, con, 0.012);
    if (ms !== null) near(`${item}: method specificity`, x.method_share, ms, 0.012);
  }
  // Table 4's unstandardised trait loadings, the suntan item's fixed at 1: the ratio of standardised loadings times
  // the ratio of SDs (the data's: the model reproduces the variances closely, not exactly, hence .01)
  const sdOf = (item: string) => {
    const col = data.cols[data.names.indexOf(item)];
    const m = col.reduce((a, b) => a + b, 0) / col.length;
    return Math.sqrt(col.reduce((a, x) => a + (x - m) ** 2, 0) / (col.length - 1));
  };
  const std = (item: string) => m1.indicators!.find((i) => i.item === item)!.trait_loading!;
  const UNSTD: [string, number][] = [
    ['beh_avoidance', 0.42],
    ['int_avoidance', 0.51],
    ['beh_sunbathing', 0.8],
    ['int_sunbathing', 0.87],
  ];
  for (const [item, l] of UNSTD) {
    const ref = item.replace(/_.*/, '_suntan');
    near(
      `${item}: unstandardised trait loading`,
      (std(item) * sdOf(item)) / (std(ref) * sdOf(ref)),
      l,
      0.012,
    );
  }
}, 900_000);

it('ps_mtmm refuses what it cannot fit: one trait, an indicator without a method, a one-indicator method', async () => {
  const d: Dataset = {
    names: ['a1', 'a2', 'b1', 'b2'],
    cols: Array.from({ length: 4 }, (_, k) =>
      Float64Array.from({ length: 30 }, (_, i) => ((i * (k + 3)) % 7) + 1),
    ),
  };
  const { mtmmRequest } = await import('../../rengine/validity');
  const T = (name: string, indicators: string[]) => ({ name, indicators });
  const call = (traits: ReturnType<typeof T>[], methods: ReturnType<typeof T>[]) =>
    rCall(
      'ps_mtmm',
      mtmmRequest(d, { traits, methods, reference: '', methodLoadings: 'free' }),
      'lavaan',
    );
  await expect(call([T('A', ['a1', 'a2'])], [T('M1', ['a1']), T('M2', ['a2'])])).rejects.toThrow(
    'At least two traits',
  );
  await expect(
    call([T('A', ['a1', 'a2']), T('B', ['b1', 'b2'])], [T('M1', ['a1', 'b1']), T('M2', ['a2'])]),
  ).rejects.toThrow('Each indicator needs a trait and a method');
  await expect(
    call(
      [T('A', ['a1', 'a2']), T('B', ['b1', 'b2'])],
      [T('M1', ['a1', 'b1']), T('M2', ['a2']), T('M3', ['b2'])],
    ),
  ).rejects.toThrow('needs at least two indicators');
}, 300_000);

it('lindell-whitney-marker: Lindell & Whitney’s Table 2 corrections (Equations 4 and 6) and their sensitivity analysis', async () => {
  const e = ex('lindell-whitney-marker');
  example(e.id, { title: e.title, method: 'Measurement', packages: ['stats'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  const [panel] = examplePanels(e);
  const r = await runPanel<MethodVarianceResult>(e.id, ctx, panel);
  against({
    label:
      'Lindell & Whitney (2001), Journal of Applied Psychology 86(1), Tables 2 and 3 (the disattenuated values printed truncated to two decimals)',
    level: 'published',
  });
  same('n', r.n, 87);
  near('rS: the marker’s correlation with participation', r.rS!, 0.08, 1e-6);
  same('rS comes from', r.rSConstruct!, 'Participation');
  const withY = (a: string) => r.pairs.find((x) => x.a === a && x.b === 'Participation')!;
  const TABLE2: [string, number, number][] = [
    ['Leader', 0.12, 0.13],
    ['Role', 0.07, 0.07],
    ['Team', 0.37, 0.45],
    ['Job', 0.28, 0.33],
  ];
  for (const [a, partial, dis] of TABLE2) {
    near(`${a}: r_Yi·M (Equation 4)`, withY(a).corrected!, partial, 0.005);
    // printed truncated: the value lies in [printed, printed + .01)
    expect(withY(a).disattenuated!, `${a}: r̂_Yi·M (Equation 6)`).toBeGreaterThanOrEqual(dis - 1e-9);
    expect(withY(a).disattenuated!, `${a}: r̂_Yi·M (Equation 6)`).toBeLessThan(dis + 0.01);
    near(
      `${a}: r̂_Yi·M (Equation 6), within truncation`,
      withY(a).disattenuated!,
      dis + 0.005,
      0.005,
    );
  }
  // corrected significance as the text says: team and job stay significant (p < .01), leader and role do not
  same('Team stays significant at .01', String(withY('Team').pCorrected! < 0.01), 'true');
  same('Job stays significant at .01', String(withY('Job').pCorrected! < 0.01), 'true');
  same(
    'Leader not significant after the correction',
    String(withY('Leader').pCorrected! >= 0.05),
    'true',
  );
  // Table 3 from its printed rS′: (r − rS′) / (1 − rS′) — the partials follow; the rS′ themselves (.19, .22, .27) are
  // not what Equation 2 gives at N = 87 (.20, .29, .35 two-sided): recorded, not reproduced.
  const TABLE3: [number, number[]][] = [
    [0.19, [0.0, -0.06, 0.28, 0.19]],
    [0.22, [-0.04, -0.1, 0.26, 0.15]],
    [0.27, [-0.11, -0.18, 0.21, 0.1]],
  ];
  for (const [rs, vals] of TABLE3)
    ['Leader', 'Role', 'Team', 'Job'].forEach((a, k) =>
      near(`Table 3 from rS′ = ${rs}: ${a}`, (withY(a).r! - rs) / (1 - rs), vals[k], 0.006),
    );
  const ours = r.sensitivity!.map((x) => x.rS);
  expect(ours[1], 'Equation 2 at α = .05 gives more than the printed .22').toBeGreaterThan(
    0.22 + 0.05,
  );
}, 300_000);

it('williams-cfa-marker: Williams, Hartman & Cavazotte’s reliability decomposition (Table 5) and Method-S correlations (Table 6)', async () => {
  const e = ex('williams-cfa-marker');
  example(e.id, { title: e.title, method: 'Measurement', packages: ['lavaan'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  const [panel] = examplePanels(e);
  const r = await runPanel<MethodVarianceResult>(e.id, ctx, panel);
  against({
    label:
      'Williams, Hartman & Cavazotte (2010), Organizational Research Methods 13(3), Tables 3–6 (data drawn from the Method-U Model of Table 4; the study’s data are not published)',
    level: 'published',
  });
  same('n', r.n, 148);
  // Phase I: the decisions of Table 3 (its χ² values need the study’s data: not reproduced)
  const test = (t: string) => r.tests!.find((x) => x.test === t)!;
  same('Baseline vs Method-C significant', String(test('cmv').p! < 0.05), 'true');
  same('Method-C vs Method-U significant (Method-U chosen)', String(r.unequal), 'true');
  same('Δdf Method-C vs Method-U', test('unequal').df!, 19);
  same('Method-U vs Method-R not significant', String(test('bias').p! >= 0.05), 'true');
  same('Δdf Method-U vs Method-R', test('bias').df!, 3);
  // Table 4: the Method-U method loadings (the population drawn from: exact)
  const TABLE4 = [
    0.2, 0.23, 0.34, 0.32, 0.3, 0.37, 0.27, 0.38, 0.31, 0.29, 0.11, 0.17, 0.22, 0.38, 0.28, 0.36,
    0.41, 0.31, 0.16, 0.02,
  ];
  r.methodLoadings!.forEach((m, i) =>
    near(`Table 4 marker loading of ${m.item}`, m.loading!, TABLE4[i], 1e-4),
  );
  // the Method-U correlations given in the text
  [0.64, 0.59, 0.48].forEach((v, i) =>
    near(`Method-U correlation, ${r.pairs[i].a}–${r.pairs[i].b}`, r.pairs[i].corrected!, v, 1e-4),
  );
  // Table 5: totals from the Baseline Model, the decomposition from Method-U
  const TABLE5: [string, number, number | null, number | null, number | null][] = [
    ['LMX', 0.96, 0.84, 0.12, 12.5],
    ['Role ambiguity', 0.83, 0.72, 0.11, 13.5],
    ['Job complexity', 0.76, 0.62, 0.15, 19.7],
    ['Benefit administration', 0.87, null, null, null],
  ];
  TABLE5.forEach(([name, total, sub, meth, pct], i) => {
    const x = r.cfaReliability![i];
    same(`Table 5 row ${i + 1}`, x.construct, name);
    near(`Table 5 total reliability, ${name}`, x.total!, total, 0.005);
    if (sub === null) return;
    near(`Table 5 substantive reliability, ${name}`, x.substantive!, sub, 0.006);
    // (role ambiguity: .115 from Table 4’s two-decimal loadings, printed .11)
    near(`Table 5 method reliability, ${name}`, x.method!, meth!, 0.006);
    // the paper divides its rounded values (.12 / .96 = 12.5%, .15 / .76 = 19.7%)
    near(`Table 5 % reliability marker, ${name}`, x.percent!, pct!, 0.4);
  });
  // Table 6: Method-S correlations. Their SEs come from the drawn sample, not the study’s data, so agreement is to
  // about .01 (LMX–job complexity at .05: .601 against .59).
  const TABLE6 = [
    [0.65, 0.59, 0.5],
    [0.66, 0.6, 0.52],
  ];
  r.methodS!.forEach((s, j) => {
    s.corrected.forEach((v, i) =>
      near(
        `Table 6 Method-S(${['.05', '.01'][j]}) correlation, ${r.pairs[i].a}–${r.pairs[i].b}`,
        v!,
        TABLE6[j][i],
        0.012,
      ),
    );
    s.p.forEach((p, i) =>
      same(
        `Table 6 Method-S(${['.05', '.01'][j]}) ${r.pairs[i].a}–${r.pairs[i].b} significant`,
        String(p! < 0.05),
        'true',
      ),
    );
  });
  // Not reproduced (the drawn data fit Method-U exactly): Table 3’s χ² and CFI, and Table 6’s Baseline correlations
  // (.75, .64, .60 printed; the drawn data give about .68, .65, .55).
}, 300_000);

it('williams-anderson-measured: Williams & Anderson’s measured method factors (Tables 2 and 3)', async () => {
  const e = ex('williams-anderson-measured');
  example(e.id, { title: e.title, method: 'Measurement', packages: ['lavaan'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  const [panel] = examplePanels(e);
  const r = await runPanel<MethodVarianceResult>(e.id, ctx, panel);
  against({
    label:
      'Williams & Anderson (1994), Journal of Applied Psychology 79(3), Tables 2–3 (LISREL 7; the data have exactly the means, SDs and correlations of Table 1)',
    level: 'published',
  });
  same('n', r.n, 232);
  // LISREL's χ² is (N − 1) F, lavaan's N F. Two-decimal correlations move each χ² by up to about ±7 (perturbing
  // them by ±.005, scripts/validation/williamsAnderson1994.R); the gaps here are below .7.
  const lisrel = (x: number) => (x * 231) / 232;
  const fit = (m: string) => r.fits!.find((x) => x.model === m)!;
  const TABLE2: [string, string, number, number][] = [
    ['Model 1', 'Method effects free', 95.59, 73],
    ['Model 2', 'No method effects', 156.7, 97],
    ['Model 3', 'Positive emotionality equal within constructs', 103.58, 81],
    ['Model 4', 'Negative emotionality equal within constructs', 124.28, 89],
    ['Model 5', 'Positive emotionality equal across constructs', 104.36, 84],
    ['Model 6', 'Restricted', 106.07, 92],
  ];
  for (const [label, model, chisq, df] of TABLE2) {
    same(`Table 2 ${label} df`, fit(model).df!, df);
    near(`Table 2 ${label} χ² (N − 1)`, lisrel(fit(model).chisq!), chisq, 0.7);
  }
  // Model 8: the printed χ² is that of the model with the method factors' covariance free, 103 df (printed: 104)
  same('Model 8 df (the paper prints 104)', fit('Relative null, no method effects').df!, 103);
  near(
    'Table 2 Model 8 χ² (N − 1)',
    lisrel(fit('Relative null, no method effects').chisq!),
    422.21,
    0.7,
  );
  // Model 9, the independence model: within the rounding band of the correlations (±20 at this size)
  near('Table 2 Model 9 χ² (N − 1)', lisrel(fit('Absolute null').chisq!), 2469.94, 8);
  // Model 7: the minimum is 229.8; the paper's 283.44 is a local minimum (random start values reach 283.8)
  same('Model 7 df', fit('Relative null, method effects').df!, 90);
  near(
    'Model 7 χ² (N − 1), the minimum (the paper: 283.44, a local minimum)',
    lisrel(fit('Relative null, method effects').chisq!),
    229.82,
    0.7,
  );
  // Table 3: the comparisons and the decisions they lead to
  const test = (t: string, m?: string) =>
    r.tests!.find((x) => x.test === t && (m === undefined || x.method === m))!;
  const TABLE3: [string, ReturnType<typeof test>, number, number, boolean][] = [
    ['Model 1 vs Model 2', test('cmv'), 61.11, 24, true],
    ['Model 1 vs Model 3', test('within', 'Positive emotionality'), 7.99, 8, false],
    ['Model 3 vs Model 4', test('within', 'Negative emotionality'), 20.7, 8, true],
    ['Model 3 vs Model 5', test('across', 'Positive emotionality'), 0.78, 3, false],
    ['Model 5 vs Model 6', test('bias'), 1.71, 8, false],
  ];
  for (const [label, t, chisq, df, significant] of TABLE3) {
    same(`Table 3 ${label} Δdf`, t.df!, df);
    near(`Table 3 ${label} Δχ² (N − 1)`, lisrel(t.chisq!), chisq, 1);
    same(`Table 3 ${label} significant`, String(t.p! < 0.05), String(significant));
  }
  same('Model 5 vs Model 7 Δdf', test('relations').df!, 6);
  same(
    'accepted method loadings',
    r.accepted!.map((a) => `${a.method}: ${a.loadings}`).join('; '),
    'Positive emotionality: across; Negative emotionality: free',
  );
  same('accepted model proper', String(r.improper), 'false');
  expect(r.methodLoadings!.length).toBe(24);
}, 300_000);
