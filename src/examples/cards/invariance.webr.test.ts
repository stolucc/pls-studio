// The measurement invariance card examples (cards/invariance.ts): each example's data loaded as the app loads it, its
// card set up from the example's options and run as the Run button runs it, and compared with the package's documented
// workflow run natively in desktop R (scripts/validation/invariance_cards.R → src/engine/__fixtures__/invariance/reference.json).
// Run with WEBR_TESTS=1 PS_NATIVE_R=1 npx vitest run src/examples/cards/invariance (or in webR without PS_NATIVE_R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { analysisType } from '../../analyses/registry';
import type { AnalysisCtx } from '../../analyses/types';
import type { Dataset } from '../../engine/types';
import { categoriesOf } from '../../io';
import { DEFAULT_SETTINGS } from '../../model/project';
import { rCall, type RPackage } from '../../rengine/bridge';
import type {
  AlignmentResult,
  DmacsItem,
  DmacsResult,
  DmacsScale,
  LsemResult,
  MnlfaResult,
} from '../../rengine/invariance';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, cleanRun, example, near, same } from '../../validation/record';
import { remoteTestData } from '../testData';
import {
  exampleModel,
  examplePanels,
  exampleSettings,
  panelPreset,
  type ExamplePanel,
  type PackageExample,
} from '../packages';
import { CARD_INVARIANCE } from './invariance';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'invariance', 'reference.json'),
    'utf8',
  ),
);
/** One comparison of scripts/validation/dmacs.R (dmacs.json). */
interface DmacsRef {
  reference: string;
  focal: string;
  groups: string[];
  items: (DmacsItem & { dmacsClosed: number })[];
  scales: DmacsScale[];
}
const DMACS = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'invariance', 'dmacs.json'),
    'utf8',
  ),
);
const LSEM = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'invariance', 'lsem.json'),
    'utf8',
  ),
);
const ex = (id: string) => {
  const e = CARD_INVARIANCE.find((x) => x.id === id);
  if (!e) throw new Error(`No example ${id}`);
  return e;
};

async function load(e: PackageExample): Promise<Dataset> {
  // (data downloaded from its source by npm run data:fetch, as the app downloads it when the example opens)
  if (e.data.remote) return remoteTestData(e.data.remote);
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

async function runPanel<R>(
  id: string,
  ctx: AnalysisCtx,
  p: ExamplePanel,
  options: Record<string, unknown> = {},
): Promise<R> {
  const t = analysisType(p.kind)!;
  const o = t.parseOptions({ ...t.defaults(ctx), ...panelPreset(p), ...options })!;
  expect(t.blocked(o, ctx), `${id}: the ${p.kind} card is ready to run`).toBeNull();
  const r = (await t.run(o, ctx, () => {})) as R & { warnings: string[] };
  cleanRun(r.warnings.length);
  expect(r.warnings, `${id} warned`).toEqual([]);
  const script = await t.script!(o, ctx);
  const method = (o as { method?: string }).method;
  expect(script).toContain(
    p.kind !== 'alignment'
      ? 'mod <- mnlfa('
      : method === 'mplus'
        ? 'align_mplus('
        : 'invariance.alignment(',
  );
  return r;
}

const rowsNear = (what: string, got: number[][], want: number[][], tol: number) =>
  want.forEach((row, g) =>
    row.forEach((v, j) => near(`${what} [${g + 1}, ${j + 1}]`, got[g][j], v, tol)),
  );

it('am2014-ess-alignment: the paper’s 26 countries, ALIGNMENT = FIXED(25), as the authors’ Mplus output gives it', async () => {
  const e = ex('am2014-ess-alignment');
  example(e.id, { title: e.title, method: 'CB-SEM', packages: ['lavaan', 'sirt'], definition: e });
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
  against({
    label:
      'Asparouhov & Muthén (2014), Multiple-group factor analysis alignment, SEM 21(4), 495–508: the authors’ Mplus output (web note 18, “7.11 schmidt 26 ml fixed-22 reordered.out”)',
    level: 'published',
    url: 'https://doi.org/10.1080/10705511.2014.919210',
  });
  const r = await runPanel<AlignmentResult>(e.id, ctx, panel);
  const f = r.factors[0];
  same('groups', r.groups.length, 26);
  same(
    'N',
    r.n.reduce((a, b) => a + b, 0),
    49894,
  );
  same('reference group', r.reference ?? '', '25');
  near('loss (Mplus −1115.7328)', f.fopt, 1115.7328, 2e-3);
  near('country 26: mean', f.mean[r.groups.indexOf('26')], 0.916, 6e-4);
  near('country 5: mean', f.mean[r.groups.indexOf('5')], -0.472, 6e-4);
  near('country 28: variance', f.sd[r.groups.indexOf('28')] ** 2, 0.714, 6e-4);
  near('country 17: variance', f.sd[r.groups.indexOf('17')] ** 2, 1.628, 6e-4);
  near('ipbhprp: share of the loss, loadings', f.contribution!.lambda[3], 33.941, 5e-3);
  near('ipbhprp: share of the loss, intercepts', f.contribution!.nu[3], 32.836, 5e-3);
}, 1_800_000);

it('sirt-inv4gr-alignment: the help page’s alignment of data.inv4gr, as sirt’s documented workflow gives it', async () => {
  const e = ex('sirt-inv4gr-alignment');
  example(e.id, { title: e.title, method: 'CB-SEM', packages: ['sirt', 'lavaan'], definition: e });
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
  const ref = REF.cases.alignment;
  against({
    label: `sirt ${REF.sirt} and lavaan ${REF.lavaan} in desktop ${REF.R}: ?invariance.alignment example 2 as written (scripts/validation/invariance_cards.R)`,
    level: 'native',
    script: 'scripts/validation/invariance_cards.R',
  });
  const r = await runPanel<AlignmentResult>(e.id, ctx, panel);
  same('groups', r.groups.join(' '), '1 2 3 4');
  same('N per group', r.n.join(' '), '1000 1000 1000 1000');
  near('configural χ² (the help page prints 162.084)', r.fit.chisq, ref.chisq, 1e-6);
  same('configural df', r.fit.df, ref.df);
  const f = r.factors[0];
  same('items', f.items.join(' '), 'I01 I02 I03 I04 I05 I06 I07 I08 I09 I10 I11');
  rowsNear('configural loadings', f.lambda, ref.lambda, 1e-6);
  rowsNear('configural intercepts', f.nu, ref.nu, 1e-6);
  ref.default.mean.forEach((v: number, g: number) =>
    near(`aligned mean, group ${g + 1}`, f.mean[g], v, 1e-6),
  );
  ref.default.sd.forEach((v: number, g: number) =>
    near(`aligned SD, group ${g + 1}`, f.sd[g], v, 1e-6),
  );
  near('R², loadings', f.r2.lambda, ref.default.r2[0], 1e-6);
  near('R², intercepts', f.r2.nu, ref.default.r2[1], 1e-6);
  near('rbar, loadings', f.rbar.lambda, ref.default.rbar[0], 1e-6);
  near('rbar, intercepts', f.rbar.nu, ref.default.rbar[1], 1e-6);
  near('√(1 − R²), loadings', f.sqrtU2.lambda, ref.default.sqrtU2[0], 1e-6);
  rowsNear('aligned loadings', f.lambdaAligned, ref.default.lambdaAligned, 1e-6);
  rowsNear('aligned intercepts', f.nuAligned, ref.default.nuAligned, 1e-6);
  near('loss', f.fopt, ref.default.fopt, 1e-6);
  same('converged', String(f.converged), 'true');
  near(
    'non-invariant loadings (tolerance .2)',
    f.lambdaConstraints.noninvariant,
    ref.noninvariant.lambda,
    1e-9,
  );
  near(
    'non-invariant intercepts (tolerance .4)',
    f.nuConstraints.noninvariant,
    ref.noninvariant.nu,
    1e-9,
  );
  // Lower tolerances, √N weights and least squares: the same card, other options
  const low = await runPanel<AlignmentResult>(e.id, ctx, panel, { tolLambda: 0.05, tolNu: 0.1 });
  near(
    'non-invariant loadings (tolerance .05)',
    low.factors[0].lambdaConstraints.noninvariant,
    ref.noninvariant05.lambda,
    1e-9,
  );
  near(
    'non-invariant intercepts (tolerance .1)',
    low.factors[0].nuConstraints.noninvariant,
    ref.noninvariant05.nu,
    1e-9,
  );
  same(
    'non-invariant loadings per item (tolerance .05)',
    low.factors[0].lambdaConstraints.unique.join(' '),
    ref.noninvariant05.lambdaUnique.join(' '),
  );
  same(
    'non-invariant intercepts per item (tolerance .1)',
    low.factors[0].nuConstraints.unique.join(' '),
    ref.noninvariant05.nuUnique.join(' '),
  );
  const w = await runPanel<AlignmentResult>(e.id, ctx, panel, { groupWeights: 'sqrtN' });
  ref.weighted.mean.forEach((v: number, g: number) =>
    near(`√N weights: aligned mean, group ${g + 1}`, w.factors[0].mean[g], v, 1e-6),
  );
  const ls = await runPanel<AlignmentResult>(e.id, ctx, panel, { powerLambda: 2, powerNu: 2 });
  ref.leastSquares.mean.forEach((v: number, g: number) =>
    near(`least squares: aligned mean, group ${g + 1}`, ls.factors[0].mean[g], v, 1e-6),
  );
  ref.leastSquares.sd.forEach((v: number, g: number) =>
    near(`least squares: aligned SD, group ${g + 1}`, ls.factors[0].sd[g], v, 1e-6),
  );
  near('least squares: R², loadings', ls.factors[0].r2.lambda, ref.leastSquares.r2[0], 1e-6);
}, 600_000);

it('mnlfa-mnlfa01-dif: the help page’s model 4, and a 2PL with a categorical covariate, as mnlfa gives them', async () => {
  const e = ex('mnlfa-mnlfa01-dif');
  example(e.id, { title: e.title, method: 'Measurement', packages: ['mnlfa'], definition: e });
  const data = await load(e);
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
  };
  const [panel] = examplePanels(e);
  against({
    label: `mnlfa ${REF.mnlfa} in desktop ${REF.R}: ?mnlfa example 1, model 4 as written (scripts/validation/invariance_cards.R)`,
    level: 'native',
    script: 'scripts/validation/invariance_cards.R',
  });
  // (webR vs desktop R: the same package versions; the WebAssembly build's floating point moves optimiser results by ~1e-6)
  const check = (
    what: string,
    r: MnlfaResult,
    ref: {
      parm: string[];
      est: number[];
      traitEst: number[];
      deviance: number;
      npar: number;
      aic: number;
      bic: number;
    },
    rename: (t: string) => string = (t) => t,
  ) => {
    same(
      `${what}: item parameters`,
      r.items.map((p) => `${p.item}_${p.kind}_${rename(p.term)}`).join(' '),
      ref.parm.join(' '),
    );
    ref.est.forEach((v, k) => near(`${what}: ${ref.parm[k]}`, r.items[k].est, v, 1e-5));
    ref.traitEst.forEach((v, k) =>
      near(`${what}: trait parameter ${k + 1}`, r.trait[k].est, v, 1e-5),
    );
    near(`${what}: deviance`, r.fit.deviance, ref.deviance, 1e-5);
    same(`${what}: parameters`, r.fit.npar, ref.npar);
    near(`${what}: AIC`, r.fit.aic, ref.aic, 1e-5);
    near(`${what}: BIC`, r.fit.bic, ref.bic, 1e-5);
    same(`${what}: converged`, String(r.converged), 'true');
  };
  const m4 = await runPanel<MnlfaResult>(e.id, ctx, panel);
  check('model 4', m4, REF.cases.mnlfa.model4);
  same(
    'model 4: trait terms',
    m4.trait.map((t) => `${t.kind}_${t.term}`).join(' '),
    REF.cases.mnlfa.model4.trait.join(' '),
  );
  // A three-level categorical covariate (named categories) and the 2PL
  const n = data.cols[0].length;
  const withGroup: AnalysisCtx = {
    ...ctx,
    data: {
      ...data,
      names: [...data.names, 'grp'],
      cols: [...data.cols, Float64Array.from({ length: n }, (_, i) => (i % 3) + 1)],
      categories: { ...data.categories, grp: ['red', 'green', 'blue'] },
    },
  };
  const two = await runPanel<MnlfaResult>(e.id, withGroup, panel, {
    itemType: '2PL',
    covariates: ['age', 'grp'],
    categorical: ['grp'],
    intercept: ['age'],
    slope: ['grp'],
    mean: ['grp'],
    sd: ['age'],
    moderated: ['I1', 'I2', 'I3'],
  });
  check('2PL, categorical covariate', two, REF.cases.mnlfa.twoPL, (t) => t.replace(/^grp_/, 'grp'));
  same(
    'dummy terms named by category',
    two.terms.map((t) => `${t.covariate}=${t.level ?? ''}`).join(' '),
    'age= grp=green grp=blue',
  );
}, 600_000);

it('sirt-lsem01-age: the help page’s local SEM of data.lsem01, its bootstrap and permutation test, as sirt gives them', async () => {
  const e = ex('sirt-lsem01-age');
  example(e.id, { title: e.title, method: 'CB-SEM', packages: ['sirt', 'lavaan'], definition: e });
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
  const t = analysisType('lsem')!;
  const opts = (more: Record<string, unknown> = {}) =>
    t.parseOptions({ ...t.defaults(ctx), ...panelPreset(panel), ...more })!;
  against({
    label: `sirt ${LSEM.sirt} and lavaan ${LSEM.lavaan} in desktop ${LSEM.R}: ?lsem.estimate example 1, model 1 as written, lsem.bootstrap and lsem.permutationTest after set.seed(1234) (scripts/validation/lsem.R)`,
    level: 'native',
    script: 'scripts/validation/lsem.R',
  });
  expect(t.blocked(opts(), ctx), 'the lsem card is ready to run').toBeNull();
  const r = (await t.run(opts(), ctx, () => {})) as LsemResult;
  cleanRun(r.warnings.length);
  expect(r.warnings, `${e.id} warned`).toEqual([]);
  expect(await t.script!(opts(), ctx)).toContain('lsem.permutationTest(mod, B = 10');
  const m = LSEM.model1;
  same('N', r.n, m.n);
  same('focal points', r.grid.join(' '), m.grid.join(' '));
  near('bandwidth', r.bw, m.bw, 1e-12);
  m.weight.forEach((v: number, i: number) =>
    near(`density weight at ${m.grid[i]}`, r.weight[i], v, 1e-9),
  );
  m.neff.forEach((v: number, i: number) => near(`effective N at ${m.grid[i]}`, r.neff[i], v, 1e-9));
  same('parameters', r.params.map((p) => p.par).join(' '), m.pars.join(' '));
  // (webR vs desktop R: the same package versions; each local fit is an optimiser result, ~1e-6 apart in WebAssembly)
  for (const p of r.params) {
    const want = m.curves[p.par],
      s = m.summary[p.par];
    want.est.forEach((v: number, i: number) => near(`${p.par} at ${m.grid[i]}`, p.est[i], v, 1e-5));
    if (p.op !== 'fit')
      want.se.forEach((v: number, i: number) =>
        near(`${p.par} SE at ${m.grid[i]}`, p.se[i]!, v, 1e-5),
      );
    near(`${p.par}: SD over the focal points`, p.summary!.sd, s.sd, 1e-5);
    near(`${p.par}: linear slope`, p.summary!.linSlope, s.linSlope, 1e-5);
    near(`${p.par}: mean`, p.summary!.mean, s.mean, 1e-5);
    const perm = m.perm[p.par];
    // A parameter that does not vary over the focal points (F~~F, fixed at 1 to identify the factor) has permutation
    // statistics made of rounding noise (its SD over the points is 1e-8 in desktop R): its permutation p-values compare
    // noise with noise, which WebAssembly's floating point decides differently (the SD's p is 0.5 in desktop R, 1 in
    // webR). Its constant estimates are compared above; its p-values are left out.
    const constant = want.est.every((v: number) => v === want.est[0]);
    if (perm && !constant) {
      near(`${p.par}: permutation p of the SD`, p.test!.sdP, perm.sdP, 1e-12);
      near(`${p.par}: permutation p of the MAD`, p.test!.madP, perm.madP, 1e-12);
      near(`${p.par}: permutation p of the slope`, p.test!.linSlopeP, perm.linSlopeP, 1e-12);
      same(
        `${p.par}: pointwise permutation p`,
        p.test!.pointwise.join(' '),
        perm.pointwise.join(' '),
      );
    }
  }
  same(
    'loadings and variances named back',
    r.params
      .filter((p) => p.op !== 'fit')
      .map((p) => `${p.lhs}${p.op}${p.rhs}`)
      .join(' '),
    m.pars.filter((x: string) => x.includes('~')).join(' '),
  );
  // Bootstrap (20 samples after set.seed(1234)): some resamples have a negative residual variance at an end of the age range, which lavaan and sirt warn about
  const b = (await t.run(
    opts({ permutation: false, bootstrap: true, bootR: 20 }),
    ctx,
    () => {},
  )) as LsemResult;
  for (const w of b.warnings) expect(w).toMatch(/ov variances are negative|NaNs produced/);
  for (const p of b.params.filter((x) => x.op !== 'fit')) {
    const want = m.boot[p.par];
    want.se.forEach((v: number, i: number) =>
      near(`${p.par}: bootstrap SE at ${m.grid[i]}`, p.boot!.se[i]!, v, 1e-5),
    );
    want.lower.forEach((v: number, i: number) =>
      near(`${p.par}: bootstrap lower limit at ${m.grid[i]}`, p.boot!.lower[i]!, v, 1e-5),
    );
  }
  // Another kernel, bandwidth and grid
  const k = (await t.run(
    opts({ permutation: false, kernel: 'epanechnikov', h: 1.1, points: 8 }),
    ctx,
    () => {},
  )) as LsemResult;
  const m2 = LSEM.model2;
  m2.grid.forEach((v: number, i: number) =>
    near(`Epanechnikov: focal point ${i + 1}`, k.grid[i], v, 1e-12),
  );
  near('Epanechnikov: bandwidth', k.bw, m2.bw, 1e-12);
  for (const p of k.params)
    m2.curves[p.par].est.forEach((v: number, i: number) =>
      near(`Epanechnikov, h = 1.1: ${p.par} at focal point ${i + 1}`, p.est[i], v, 1e-5),
    );
  // FIML: the help page's example 2, its missing values of v1 and v2 (drawn in R after set.seed(98)) deleted here
  const fm = LSEM.fiml,
    drop = (name: string, rows: number[]) => {
      const k2 = data.names.indexOf(name);
      const col = Float64Array.from(data.cols[k2]);
      for (const r1 of rows) col[r1 - 1] = NaN;
      return col;
    };
  const holes: Dataset = {
    ...data,
    cols: data.cols.map((c, k2) =>
      data.names[k2] === 'v1'
        ? drop('v1', fm.missingV1)
        : data.names[k2] === 'v2'
          ? drop('v2', fm.missingV2)
          : c,
    ),
  };
  const fctx: AnalysisCtx = { ...ctx, data: holes, settings: { ...ctx.settings, missing: 'fiml' } };
  const fo = opts({ permutation: false, from: 4, to: 22, points: 10 });
  expect(t.blocked(fo, fctx)).toBeNull();
  const f = (await t.run(fo, fctx, () => {})) as LsemResult;
  same(
    'FIML: parameters (with the mean structure FIML brings)',
    f.params.map((p) => p.par).join(' '),
    Object.keys(fm.curves).join(' '),
  );
  for (const p of f.params)
    fm.curves[p.par].est.forEach((v: number, i: number) =>
      near(`FIML: ${p.par} at ${fm.grid[i]}`, p.est[i], v, 1e-5),
    );
}, 900_000);

it('lavaan-hs-dmacs: dMACS, signed dMACS and the mean and variance biases of the partial invariance model, as the dmacs package’s functions give them; the configural model refused', async () => {
  const e = ex('lavaan-hs-dmacs');
  example(e.id, { title: e.title, method: 'CB-SEM', packages: ['lavaan'], definition: e });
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
  const t = analysisType('dmacs')!;
  against({
    label: `dmacs ${DMACS.dmacs}: item_dmacs() and delta_mean_item() on lavaan ${DMACS.lavaan} estimates in desktop ${DMACS.R}, with Nye & Drasgow’s pooled SD and equations 7–9 for the scale variance (scripts/validation/dmacs.R)`,
    level: 'native',
    script: 'scripts/validation/dmacs.R',
  });
  const run = async (c: AnalysisCtx, more: Record<string, unknown> = {}) => {
    const o = t.parseOptions({ ...t.defaults(c), ...panelPreset(panel), ...more })!;
    expect(t.blocked(o, c), 'the dmacs card is ready to run').toBeNull();
    const r = (await t.run(o, c, () => {})) as DmacsResult;
    cleanRun(r.warnings.length);
    expect(r.warnings).toEqual([]);
    expect(await t.script!(o, c)).toContain('dmacs_item <- function');
    return r;
  };
  // (lavaan's estimates are optimiser results: the app writes the equalities as labels where the reference uses group.equal, and webR's floating point
  // differs from desktop R's, ~1e-6 apart, so the effects, functions of differences of estimates, agree to 1e-5; the SDs are closed forms of the data)
  const check = (what: string, r: DmacsResult, ref: DmacsRef) => {
    same(`${what}: reference group`, r.reference, ref.reference);
    same(`${what}: groups`, r.groups.join(' '), ref.groups.join(' '));
    same(
      `${what}: items`,
      r.items.map((x) => `${x.factor}:${x.item}`).join(' '),
      ref.items.map((x) => `${x.factor}:${x.item}`).join(' '),
    );
    ref.items.forEach((w, k) => {
      const g = r.items[k];
      same(`${what}: ${w.item} focal group`, g.focal, ref.focal);
      near(`${what}: ${w.item} SD`, g.sd, w.sd, 1e-9);
      near(`${what}: ${w.item} λ focal`, g.lambdaFocal, w.lambdaFocal, 1e-5);
      near(`${what}: ${w.item} dMACS (dmacs::item_dmacs)`, g.dmacs, w.dmacs, 1e-5);
      near(`${what}: ${w.item} dMACS (closed form)`, g.dmacs, w.dmacsClosed, 1e-5);
      near(`${what}: ${w.item} mean bias (dmacs::delta_mean_item)`, g.meanBias, w.meanBias, 1e-5);
      near(`${what}: ${w.item} signed dMACS`, g.signed, w.signed, 1e-5);
      near(`${what}: ${w.item} variance bias`, g.varBias, w.varBias, 1e-5);
    });
    for (const w of ref.scales) {
      const g = r.scales.find((x) => x.factor === w.factor)!;
      same(`${what}: ${w.factor} items`, g.items, w.items);
      near(`${what}: ${w.factor} factor mean (focal)`, g.kappa, w.kappa, 1e-5);
      near(`${what}: ${w.factor} factor variance (focal)`, g.phi, w.phi, 1e-5);
      near(`${what}: ${w.factor} scale mean bias`, g.meanBias, w.meanBias, 1e-5);
      near(
        `${what}: ${w.factor} scale variance bias (Nye & Drasgow equations 7–9)`,
        g.varBias,
        w.varBias,
        5e-5,
      ); // (a sum of squared sums of loadings, each ~3e-6 apart)
    }
  };
  check('partial invariance, reference Pasteur', await run(ctx), DMACS.partialPasteur);
  check(
    'partial invariance, reference Grant-White, its SDs',
    await run(ctx, { reference: 'Grant-White', sd: 'reference' }),
    DMACS.partialGrantWhite,
  );
  const conf: AnalysisCtx = {
    ...ctx,
    model: {
      ...ctx.model!,
      multigroup: { ...ctx.model!.multigroup!, invariance: 'configural', free: [] },
    },
  };
  // The configural model fixes every group's factor means at 0: its intercept differences hold the groups' mean
  // differences, so dMACS (which needs anchor items for a common latent scale) is refused, not computed.
  const o = t.parseOptions({ ...t.defaults(conf), ...panelPreset(panel) })!;
  await expect(t.run(o, conf, () => {})).rejects.toThrow(
    /each factor needs an anchor, an item whose loading and intercept are held equal across the groups/,
  );
  // Data with one group left (a filter, a small sample): refused in words, not R's "group length is 0" from split().
  const g = data.names.indexOf(ctx.model!.multigroup!.column);
  const keep = [...data.cols[g].keys()].filter((i) => data.cols[g][i] === data.cols[g][0]);
  const oneGroup: AnalysisCtx = {
    ...ctx,
    data: { ...data, cols: data.cols.map((c) => Float64Array.from(keep, (i) => c[i])) },
  };
  const o1 = t.parseOptions({ ...t.defaults(oneGroup), ...panelPreset(panel) })!;
  await expect(t.run(o1, oneGroup, () => {})).rejects.toThrow(/The grouping column has one group/);
}, 600_000);
