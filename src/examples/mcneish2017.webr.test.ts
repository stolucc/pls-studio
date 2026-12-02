// McNeish, Stapleton & Silverman's (2017) third example (packages.ts: mcneish2017-religion-*): religious attendance of
// 135,508 people in 59 countries, Snijders & Bosker's data downloaded at use (npm run data:fetch fills the test
// cache). Each card is run as the app opens it and compared with Table 7 (printed) and with the same model in desktop R
// (scripts/validation/mcneish2017.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import { regressionR, type RegressionInput } from '../rengine/regression';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example, near, same } from '../validation/record';
import { PACKAGE_EXAMPLES, panelPreset } from './packages';
import { exampleTestData } from './testData';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const REF = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'mcneish2017', 'reference.json'), 'utf8'),
) as {
  n: number;
  clusters: number;
  gee: { term: string; est: number; se: number; naive: number }[];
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
  const r = await regressionR(data, { ...(preset as unknown as RegressionInput), confidence: 0.95 });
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
