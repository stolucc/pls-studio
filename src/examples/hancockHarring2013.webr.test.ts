// Hancock, Harring & Lawrence (2013), "Using latent growth modeling to evaluate longitudinal change", in Hancock &
// Mueller (eds.), Structural Equation Modeling: A Second Course, 2nd ed., ch. 8: the linear latent growth model of
// 1,000 girls' math proficiency in grades 9 to 12 (packages.ts: hancock-harring-linear-growth). The data
// (public/examples/hancockharring/math-proficiency.csv, scripts/validation/hancockHarring2013.R) have the printed
// covariance matrix and means exactly, so the example's fit is the fit to the printed moments: the estimates and
// z values on p. 317 and the SRMR, which EQS prints over the covariances only. The chapter's RMSEA .027 is not
// reproduced: χ² 8.37 on 5 df with N = 1,000 gives .026 by every convention (ML, the Wishart likelihood, LISREL's
// normal-theory WLS χ²). Run with npm run test:webr.

import { afterAll, beforeAll, it } from 'vitest';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example, near, same } from '../validation/record';
import { load } from './cards/modelHarness';
import { exampleModel, exampleSettings, PACKAGE_EXAMPLES } from './packages';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

it('linear latent growth: the chapter’s estimates, z values and SRMR (p. 317)', async () => {
  const id = 'hancock-harring-linear-growth';
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
  example(id, { title: ex.title, method: 'CB-SEM', packages: ['lavaan'], definition: ex });
  const data = await load(ex);
  same('N', data.cols[0].length, 1000);
  const settings = exampleSettings(DEFAULT_SETTINGS, ex.settings);
  const r = await estimateCbLavaan(data, toSpec(exampleModel(ex)), settings.missing, 'ML');
  const at = (lhs: string, op: string, rhs: string) =>
    r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;
  const z = (e: { est: number; se: number | null }) => e.est / e.se!;

  against({
    label:
      'Hancock, Harring & Lawrence (2013), pp. 317–318 (EQS, SIMPLIS and Mplus input in the Appendix)',
    level: 'published',
  });
  same('df', r.fit.df, 5);
  // Estimates printed to three decimals. The covariance parts differ from lavaan's in the third decimal (148.714
  // against 148.707, −7.217 against −7.214: one part in 2,000 at most), a convergence difference; the means and
  // every z value agree to the printed digits ±.002.
  const BOOK: [string, string, string, number, number][] = [
    ['Intercept', '~1', '', 32.863, 76.352],
    ['Slope', '~1', '', 3.654, 34.481],
    ['Intercept', '~~', 'Intercept', 148.714, 17.483],
    ['Slope', '~~', 'Slope', 3.61, 4.969],
    ['Intercept', '~~', 'Slope', -7.217, -3.953],
  ];
  for (const [lhs, op, rhs, est, zv] of BOOK) {
    const e = at(lhs, op, rhs);
    const name = `${lhs} ${op} ${rhs}`.trim();
    near(name, e.est, est, Math.max(0.004, Math.abs(est) * 1e-4));
    near(`z of ${name}`, z(e), zv, 0.003);
  }
  near('SRMR (covariances only)', r.fit.srmrNoMean!, 0.01, 0.0005);
  near('RMSEA 90% CI lower', r.fit.rmseaLow, 0, 0.0005);
  near('RMSEA 90% CI upper', r.fit.rmseaHigh, 0.056, 0.0005);
}, 600_000);
