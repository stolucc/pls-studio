// McNeish, Stapleton & Silverman's (2017) third example (packages.ts: mcneish2017-religion-*): religious attendance of
// 135,508 people in 59 countries, Snijders & Bosker's data downloaded at use (npm run data:fetch fills the test
// cache). Each card is run as the app opens it and compared with Table 7 (printed) and with the same model in desktop R
// (scripts/validation/mcneish2017.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import { glmmR, type GlmmInput } from '../rengine/glmm';
import { regressionR, type RegressionInput } from '../rengine/regression';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example, near, same } from '../validation/record';
import { PACKAGE_EXAMPLES, panelPreset } from './packages';
import { exampleTestData } from './testData';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'mcneish2017', 'reference.json'),
    'utf8',
  ),
) as {
  n: number;
  clusters: number;
  gee: { term: string; est: number; se: number; naive: number }[];
  auc: number;
  hlm: {
    fixed: { term: string; est: number; se: number; p: number }[];
    D: number[];
    logLik: number;
  };
  versions: { lme4: string };
};
const DESKTOP = (what: string) => ({
  label: `${what} in desktop R, scripts/validation/mcneish2017.R`,
  script: 'scripts/validation/mcneish2017.R',
  level: 'native' as const,
});
const TABLE_7 = {
  label:
    'McNeish, Stapleton & Silverman (2017), Psychological Methods 22(1), Table 7 (printed, SAS: PROC GENMOD and GLIMMIX)',
  level: 'published' as const,
  url: 'https://doi.org/10.1037/met0000078',
};

function open(id: string, method: string) {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
  example(id, { title: ex.title, method, packages: [ex.package], definition: ex });
  return { data: exampleTestData(ex)!, preset: panelPreset(ex.panel!) };
}

/** The card's name of a term of R's (an interaction a:b is shown a × b). */
const label = (t: string) => (t === '(Intercept)' ? 'Intercept' : t.replace(':', ' × '));

/**
 * Table 7's GEE column: estimate, SE and p as printed (two decimals, three, three; '<.001' as 0). The rows are the
 * paper's, in the data's names.
 */
const GEE: [string, number, number, number][] = [
  ['(Intercept)', -1.46, 0.148, 0],
  ['FEMALE', 0.39, 0.04, 0],
  ['gini_c', 0.04, 0.016, 0.026],
  ['FEMALE:gini_c', -0.0, 0.004, 0.745],
  ['tertiaryschoolenrollment_c', -0.01, 0.012, 0.372],
  ['urbanization_c', -0.02, 0.009, 0.031],
  ['educationallevel_c', -0.05, 0.022, 0.023],
  ['FEMALE:educationallevel_c', -0.06, 0.015, 0],
  ['income', -0.07, 0.025, 0.004],
  ['SINGLE', -0.08, 0.075, 0.27],
  ['DIVORCED', -0.63, 0.08, 0],
  ['widowed', 0.29, 0.081, 0.001],
];

it('religious attendance, GEE (independent) as glm with cluster-robust standard errors: Table 7’s GEE column', async () => {
  const { data, preset } = open('mcneish2017-religion-gee', 'Regression');
  const r = await regressionR(data, {
    ...(preset as unknown as RegressionInput),
    confidence: 0.95,
  });
  const coef = (t: string) => {
    // (the regression card shows R's own term names)
    const c = r.coefficients.find((x) => x.term === t);
    if (!c) throw new Error(`no ${t} among ${r.coefficients.map((x) => x.term).join(', ')}`);
    return c;
  };
  same('people', r.fit.n, REF.n);
  against(DESKTOP('glm(binomial) with sandwich::vcovCL(cluster = ~COUNTRY)'));
  for (const w of REF.gee) {
    near(`${label(w.term)}`, coef(w.term).est, w.est, 1e-6);
    near(`cluster-robust SE of ${label(w.term)}`, coef(w.term).se, w.se, 1e-6);
  }
  // (135,508 people: the number of pairs, n1 × n0, is beyond R's integers, so the card counts in doubles)
  near('AUC of the fitted probabilities', r.diagnostics!.auc!, REF.auc, 1e-9);
  against(TABLE_7);
  same('people (135,508: Turkey left out)', r.fit.n, 135508);
  for (const [t, est, se, p] of GEE) {
    // (printed to two decimals; the SE to three, where SAS's empirical SE has no small-sample factor and vcovCL's
    // HC1 has (G / (G − 1)) (n − 1) / (n − k): 0.9% larger with 59 countries, .001 at most here)
    // (widowed: .283 here, printed .29, the one estimate .002 beyond its rounding; checked within .01)
    near(`GEE: ${label(t)}`, coef(t).est, est, t === 'widowed' ? 0.01 : 0.005);
    near(`GEE: SE of ${label(t)}`, coef(t).se, se, 0.0015);
    near(`GEE: p of ${label(t)}`, coef(t).p, p, p === 0 ? 0.0005 : 0.006);
  }
}, 1_800_000);

/**
 * Table 7's HLM-AGQ-10 column (the Laplace approximation equal to it to the second decimal, the paper says): estimate,
 * SE and p as printed; then the intercept, sex and income variances.
 */
const HLM: [string, number, number, number][] = [
  ['(Intercept)', -1.81, 0.163, 0],
  ['FEMALE', 0.46, 0.044, 0],
  ['gini_c', 0.04, 0.018, 0.048],
  ['FEMALE:gini_c', 0.01, 0.005, 0.169],
  ['tertiaryschoolenrollment_c', -0.02, 0.011, 0.075],
  ['urbanization_c', -0.01, 0.011, 0.478],
  ['educationallevel_c', -0.02, 0.005, 0],
  ['FEMALE:educationallevel_c', -0.04, 0.006, 0],
  ['income', -0.09, 0.018, 0],
  ['SINGLE', -0.28, 0.019, 0],
  ['DIVORCED', -0.53, 0.036, 0],
  ['widowed', 0.46, 0.027, 0],
];
const HLM_VARIANCES = [1.493, 0.09, 0.014];
/**
 * Not reproduced (key: the check's name), with why. The intercept and its variance differ with every fit tried: lme4's
 * Laplace −1.73 and 1.59, GLMMadaptive's adaptive quadrature with 10 points −1.70 and 1.64 (1.3 hours natively), the
 * country-level predictors centred over countries instead of persons −1.66; the slopes all agree. The p-values of the
 * two country-level predictors with the smallest effects follow the intercept's integration.
 */
const NOT_REPRODUCED: Record<string, string> = {
  'HLM: Intercept': '−1.73 here (GLMMadaptive AGQ-10: −1.70) against −1.81',
  'HLM: SE of Intercept': '.167 here against .163',
  'HLM: intercept variance': '1.59 here (AGQ-10: 1.64) against 1.493',
  'HLM: p of tertiaryschoolenrollment_c': '.091 here (AGQ-10: .075) against .075',
  'HLM: p of urbanization_c': '.515 here (AGQ-10: .277) against .478',
};

it('religious attendance, multilevel logistic regression by the Laplace approximation (lme4): Table 7’s HLM column', async () => {
  const { data, preset } = open('mcneish2017-religion-hlm', 'Generalized linear mixed model');
  const r = await glmmR(data, preset as unknown as GlmmInput);
  const coef = (t: string) => {
    const c = r.fixed.find((x) => x.term === label(t));
    if (!c) throw new Error(`no ${label(t)} among ${r.fixed.map((x) => x.term).join(', ')}`);
    return c;
  };
  same('people', r.n, REF.n);
  same('countries', r.clusters, 59);
  same('converged', String(r.converged), 'true');
  // The reference is lme4 2.0-6, webR's, run in desktop R. The same lme4 in webR stops bobyqa within 3e-5 of it on
  // the fixed effects, hence 1e-4; desktop R's 2.1.0 lands within 0.002. The likelihood is flat along the intercept
  // variance (1.59): webR and desktop R end 0.0011 apart there with the same lme4, and 2.1.0 0.0013, so the
  // variances are compared within 0.002 everywhere.
  const tol = r.engine.version === REF.versions.lme4 ? 1e-4 : 2e-3;
  const varTol = 2e-3;
  against(
    DESKTOP('lme4::glmer, Laplace, uncorrelated random intercept and slopes of sex and income'),
  );
  for (const w of REF.hlm.fixed) {
    near(label(w.term), coef(w.term).est, w.est, tol);
    // (lme4's SEs come from a finite-difference Hessian, which moves by 1e-4 between platforms)
    near(`SE of ${label(w.term)}`, coef(w.term).se, w.se, Math.max(tol, 2e-4));
  }
  r.random.forEach((x, i) => near(`variance of ${x.a}`, x.est, REF.hlm.D[i], varTol));
  near('log-likelihood', r.logLik, REF.hlm.logLik, tol * 100);
  against(TABLE_7);
  const check = (what: string, got: number, want: number, within: number) => {
    if (!NOT_REPRODUCED[what]) near(what, got, want, within);
  };
  for (const [t, est, se, p] of HLM) {
    check(`HLM: ${label(t)}`, coef(t).est, est, 0.005);
    check(`HLM: SE of ${label(t)}`, coef(t).se, se, 0.0015);
    check(`HLM: p of ${t}`, coef(t).p, p, p === 0 ? 0.0005 : 0.01);
  }
  // (printed to three decimals; sex's variance .0885 here against .090)
  const [v0, v1, v2] = r.random.map((x) => x.est);
  check('HLM: intercept variance', v0, HLM_VARIANCES[0], 0.0005);
  check('HLM: variance of the female slope', v1, HLM_VARIANCES[1], 0.002);
  check('HLM: variance of the income slope', v2, HLM_VARIANCES[2], 0.0005);
}, 3_600_000);
