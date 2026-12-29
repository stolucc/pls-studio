// Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach (Wiley): the printed metaSEM results the
// meta-analysis cards reproduce with their metaSEM options. metaSEM runs on OpenMx, desktop R only: these run with
// PS_NATIVE_R (the helper's R). (Cheung's chapters 5 and 6 on metadat's data run in both engines: textbook.webr.test.ts.)

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { Dataset } from '../engine/types';
import { toSpec, type ModelState } from '../model/project';
import { near } from '../validation/record';
import { rCall } from './bridge';
import { metaR, type MetaInput } from './meta';
import { metaSemR, metaSemScriptR, type MetaSemResult } from './metasem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ROOT = join(__dirname, '..', '..');
const data = parseCsv(
  readFileSync(join(ROOT, 'public', 'examples', 'metasem', 'digman97.csv'), 'utf8'),
).dataset;
const F = (id: string, indicators: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [F('Alpha', ['A', 'C', 'ES']), F('Beta', ['E', 'I'])],
  paths: [],
  moderations: [],
  correlations: [{ id: 'k', kind: 'construct', a: 'Alpha', b: 'Beta' }],
};
const name = (p: MetaSemResult['stage2']['params'][number]) =>
  p.kind === 'covariance' ? `${p.from} ↔ ${p.to}` : `${p.from} → ${p.to}`;

// Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach (Wiley), section 7.5: Digman's (1997) five
// factor correlations, a two-factor model by TSSEM. The book ran metaSEM before version 1.2, whose random-effects
// stage 1 took each study's sampling covariances from its own correlations (acov = "individual"); metaSEM's default
// has since become "weighted", which does not give the printed numbers. Where metaSEM itself now differs slightly
// from the book (its optimiser; the same differences when metaSEM is called directly), the test bounds the
// difference and says so.
it('Cheung (2015): Digman97 by fixed- and random-effects TSSEM, as printed', async () => {
  const fem = await metaSemR(data, toSpec(model), {
    n: 'N',
    method: 'FEM',
    reType: 'Diag',
    acov: 'weighted',
  });
  const femPooled = [0.3631, 0.3902, 0.1038, 0.0922, 0.416, 0.1352, 0.1412, 0.2445, 0.1382, 0.4245];
  // metaSEM 1.5 vs the book: up to 2.1e-4 on the pooled correlations
  fem.stage1.pooled.forEach((p, k) =>
    near(`Cheung FEM pooled r ${p.a}–${p.b}`, p.r, femPooled[k], 3e-4),
  );
  near('Cheung FEM SE r A–C', fem.stage1.pooled[0].se, 0.0134, 5e-5);
  near('Cheung FEM stage 1 df', fem.stage1.df!, 130, 0);
  near('Cheung FEM stage 1 RMSEA', fem.stage1.rmsea!, 0.18, 0.005);
  near('Cheung FEM stage 1 SRMR', fem.stage1.srmr!, 0.16, 0.005);
  near('Cheung FEM stage 1 CFI', fem.stage1.cfi!, 0.68, 0.005);
  near('Cheung FEM stage 2 df', fem.stage2.fit.df!, 4, 0);
  near('Cheung FEM stage 2 CFI', fem.stage2.fit.cfi!, 0.9802, 5e-5);
  near('Cheung FEM stage 2 SRMR', fem.stage2.fit.srmr!, 0.0284, 5e-5);
  // the χ² values: 1505.44 for the printed 1499.73 (0.4%), 65.45 for 65.06 (0.6%)
  near('Cheung FEM stage 1 χ²', fem.stage1.chisq!, 1499.73, 0.005 * 1499.73);
  near('Cheung FEM stage 2 χ²', fem.stage2.fit.chisq!, 65.0609, 0.008 * 65.0609);
  near('Cheung FEM stage 2 RMSEA', fem.stage2.fit.rmsea!, 0.0583, 3e-4);

  // The card's "N − 1 per study (Wishart)" sample sizes: each study weighted by N − 1, the Wishart likelihood's
  // count, as metaSEM on the OpenMx of the book's time gave. The pooled correlations, their SEs and the stage 2 fit
  // then match the book to its printed digits. Stage 1 χ² comes out 1499.50 for the printed 1499.7340: the printed
  // value is the exact Wishart χ² (lavaan with likelihood = "wishart" on the same multigroup model gives 1499.735),
  // and current OpenMx sits 0.23 below the exact likelihood-ratio χ² with either N or N − 1 (1505.44 for N, where
  // lavaan's normal-theory χ² is 1505.68).
  const wish = await metaSemR(data, toSpec(model), {
    n: 'N',
    method: 'FEM',
    reType: 'Diag',
    acov: 'weighted',
    wishart: true,
  });
  expect(wish.stage1.wishart).toBe(true);
  // the option reaches metaSEM: the N − 1 fit is not the N fit
  expect(Math.abs(wish.stage1.chisq! - fem.stage1.chisq!)).toBeGreaterThan(5);
  expect(wish.stage1.totalN).toBe(4496);
  const femSe = [0.0134, 0.0129, 0.0151, 0.0151, 0.0125, 0.0148, 0.0149, 0.0142, 0.0149, 0.0124];
  wish.stage1.pooled.forEach((p, k) => {
    near(`Cheung FEM (N − 1) pooled r ${p.a}–${p.b}`, p.r, femPooled[k], 6e-5);
    near(`Cheung FEM (N − 1) SE ${p.a}–${p.b}`, p.se, femSe[k], 6e-5);
  });
  near('Cheung FEM (N − 1) stage 1 χ²', wish.stage1.chisq!, 1499.734, 0.25);
  near('Cheung FEM (N − 1) stage 1 RMSEA', wish.stage1.rmsea!, 0.18, 0.005);
  near('Cheung FEM (N − 1) stage 1 SRMR', wish.stage1.srmr!, 0.16, 0.005);
  near('Cheung FEM (N − 1) stage 1 CFI', wish.stage1.cfi!, 0.68, 0.005);
  near('Cheung FEM (N − 1) stage 2 χ²', wish.stage2.fit.chisq!, 65.0609, 0.002);
  near('Cheung FEM (N − 1) stage 2 CFI', wish.stage2.fit.cfi!, 0.9802, 5e-5);
  near('Cheung FEM (N − 1) stage 2 RMSEA', wish.stage2.fit.rmsea!, 0.0583, 5e-5);
  near('Cheung FEM (N − 1) stage 2 SRMR', wish.stage2.fit.srmr!, 0.0284, 5e-5);
  const wishScript = await metaSemScriptR(data, toSpec(model), {
    n: 'N',
    method: 'FEM',
    reType: 'Diag',
    acov: 'weighted',
    wishart: true,
  });
  expect(wishScript).toContain('tssem1(R, n - 1, method = "FEM")');

  const rem = await metaSemR(data, toSpec(model), {
    n: 'N',
    method: 'REM',
    reType: 'Diag',
    acov: 'individual',
  });
  expect(rem.stage1.acov).toBe('individual');
  const remPooled = [0.395, 0.44, 0.0545, 0.0987, 0.43, 0.129, 0.205, 0.24, 0.189, 0.444];
  const remTau2 = [0.0372, 0.0203, 0.0482, 0.0246, 0.0187, 0.0183, 0.0294, 0.00965, 0.0209, 0.0112];
  rem.stage1.pooled.forEach((p, k) => {
    // printed to three significant digits
    near(
      `Cheung REM pooled r ${p.a}–${p.b}`,
      p.r,
      remPooled[k],
      0.0006 * Math.max(1, 10 * Math.abs(remPooled[k])),
    );
    near(`Cheung REM τ² ${p.a}–${p.b}`, p.tau2!, remTau2[k], 0.01 * remTau2[k]);
  });
  near('Cheung REM Q df', rem.stage1.qDf!, 130, 0);
  // Q: 2390.1 for the printed 2381 (0.4%)
  near('Cheung REM Q', rem.stage1.q!, 2381, 0.005 * 2381);
  const est: Record<string, [number, number]> = {
    'Alpha → A': [0.5726, 0.0516],
    'Alpha → C': [0.5901, 0.0518],
    'Alpha → ES': [0.7705, 0.061],
    'Beta → E': [0.6934, 0.0748],
    'Beta → I': [0.6401, 0.0689],
    'Alpha ↔ Beta': [0.3937, 0.0476],
  };
  // metaSEM 1.5 vs the book: up to 2e-4 on an estimate, 1e-4 on a standard error
  for (const p of rem.stage2.params) {
    const [b, se] = est[name(p)];
    near(`Cheung REM ${name(p)}`, p.est, b, 3e-4);
    near(`Cheung REM SE ${name(p)}`, p.se, se, 1.5e-4);
  }
  near('Cheung REM stage 2 CFI', rem.stage2.fit.cfi!, 0.9911, 5e-5);
  near('Cheung REM stage 2 RMSEA', rem.stage2.fit.rmsea!, 0.0158, 5e-5);
  near('Cheung REM stage 2 SRMR', rem.stage2.fit.srmr!, 0.0463, 5e-5);
  // χ²: 8.507 for the printed 8.512
  near('Cheung REM stage 2 χ²', rem.stage2.fit.chisq!, 8.5118, 0.01);

  // metaSEM's current default does not give the book's random-effects numbers: the option is what reproduces them.
  const now = await metaSemR(data, toSpec(model), {
    n: 'N',
    method: 'REM',
    reType: 'Diag',
    acov: 'weighted',
  });
  expect(Math.abs(now.stage1.q! - 2381)).toBeGreaterThan(1000);
  expect(Math.abs(now.stage2.fit.chisq! - 8.5118)).toBeGreaterThan(0.5);
  const script = await metaSemScriptR(data, toSpec(model), {
    n: 'N',
    method: 'REM',
    reType: 'Diag',
    acov: 'individual',
  });
  expect(script).toContain('tssem1(R, n, method = "REM", RE.type = "Diag", acov = "individual")');
}, 900_000);

// Cheung (2015), ch. 4.7: metaSEM's meta() on Jaramillo05 (61 correlations of organisational commitment and job
// performance), the Meta-analysis card with metaSEM's options: ML, standard errors from the full observed information,
// likelihood-based (profile likelihood) intervals of τ² and I². metafor's own τ² SE (expected information, 0.00406) and
// Q-profile intervals differ from the printed ones.
it('Cheung (2015): the Meta-analysis card with metaSEM’s options repeats meta() on Jaramillo05', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'metaSEM', name: 'Jaramillo05', na: [] },
    'metaSEM',
  );
  const col = (n: string) => raw.cols[raw.names.indexOf(n)].map((v) => Number(v));
  const idv = col('IDV');
  const mean = idv.reduce((a, b) => a + b, 0) / idv.length;
  const d: Dataset = {
    names: ['r', 'r_v', 'IDVc'],
    cols: [
      Float64Array.from(col('r')),
      Float64Array.from(col('r_v')),
      Float64Array.from(idv, (x) => x - mean),
    ],
  };
  expect(d.cols[0].length).toBe(61);
  const base: MetaInput = {
    measure: 'GEN',
    columns: { yi: 'r', vi: 'r_v' },
    varType: 'vi',
    method: 'ML',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'full',
    heterogeneityCi: 'PL',
    sjStart: 'crude',
    label: '',
    bias: false,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    influence: false,
    confidence: 0.95,
  };
  const r = await metaR(d, base);
  expect(r.seType).toBe('full');
  expect(r.heterogeneityCi).toBe('PL');
  near('Cheung Jaramillo05 intercept', r.coefs[0].est, 0.18662, 5e-6);
  near('Cheung Jaramillo05 SE', r.coefs[0].se, 0.01933, 5e-6);
  near('Cheung Jaramillo05 CI low', r.coefs[0].ciLow, 0.14874, 5e-6);
  near('Cheung Jaramillo05 CI high', r.coefs[0].ciHigh, 0.22451, 5e-6);
  near('Cheung Jaramillo05 τ²', r.heterogeneity.tau2!, 0.01703, 5e-6);
  near('Cheung Jaramillo05 τ² SE', r.heterogeneity.tau2se!, 0.00414, 5e-6);
  near('Cheung Jaramillo05 Q', r.Q!, 339.4, 0.05);
  near('Cheung Jaramillo05 −2 log likelihood', -2 * r.fit!.logLik, -55.44, 0.005);
  near(
    'Cheung Jaramillo05 τ² interval low (likelihood-based)',
    r.heterogeneity.ci!.tau2!.ciLow,
    0.0106,
    5e-5,
  );
  near('Cheung Jaramillo05 τ² interval high', r.heterogeneity.ci!.tau2!.ciHigh, 0.0276, 5e-5);
  near('Cheung Jaramillo05 I²', r.heterogeneity.I2 as number, 81.4, 0.05);
  near('Cheung Jaramillo05 I² interval low', r.heterogeneity.ci!.I2!.ciLow, 73.19, 0.05);
  near('Cheung Jaramillo05 I² interval high', r.heterogeneity.ci!.I2!.ciHigh, 87.67, 0.05);
  // metafor's defaults give other numbers: the options are what reproduce the book
  const metafor = await metaR(d, { ...base, seType: 'conditional', heterogeneityCi: 'QP' });
  expect(Math.abs(metafor.heterogeneity.tau2se! - 0.00414)).toBeGreaterThan(5e-5);
  expect(Math.abs(metafor.heterogeneity.ci!.tau2!.ciHigh - 0.0276)).toBeGreaterThan(0.001);

  // ch. 4.7.2.4: the individualism index (centred) as a moderator
  const m = await metaR(d, { ...base, moderators: ['IDVc'], heterogeneityCi: 'QP' });
  near('Cheung IDV intercept', m.coefs[0].est, 0.185963, 5e-6);
  near('Cheung IDV intercept SE', m.coefs[0].se, 0.01903, 5e-6);
  near('Cheung IDV slope', m.coefs[1].est, -0.001321, 5e-7);
  near('Cheung IDV slope SE', m.coefs[1].se, 0.000977, 5e-7);
  near('Cheung IDV τ²', m.heterogeneity.tau2!, 0.016341, 5e-7);
  near('Cheung IDV τ² SE', m.heterogeneity.tau2se!, 0.00402, 5e-6);
}, 900_000);
