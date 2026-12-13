// End-to-end: the lavaan reference cases re-estimated by lavaan running in
// webR (the self-hosted runtime and package repository in public/webr), through
// the same request/response code the app uses. Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { webrOnlyIt } from './webrSlow';
import type { CbEstimator } from '../engine/cbsem';
import { cases, checkCbResult, loadData, toSpec } from '../engine/validationHarness';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { useR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const lavaanCases = cases.filter((c) => c.kind === 'cb' && c.source === 'lavaan');

describe.each(lavaanCases)('lavaan in webR: $name', (c) => {
  it('reproduces the reference values', async () => {
    const res = await estimateCbLavaan(
      loadData(c),
      toSpec(c),
      'casewise',
      c.options.estimator as CbEstimator,
    );
    // The references come from lavaan 0.6-16. lavaan 0.7 changed the ULS defaults: sandwich
    // standard errors (se = "robust.sem.nt") and Browne's residual-based test instead of the
    // old ULS statistic. The R engine follows the package's defaults, so for ULS only the
    // parameter estimates are compared.
    checkCbResult(c, res, { estimatesOnly: c.options.estimator === 'ULS' });
  }, 300_000);
});

it('exports the script it runs, with the data embedded', async () => {
  const c = cases.find((k) => k.name === 'cov_lavaan_bollen_ml')!;
  const script = await cbScriptLavaan(loadData(c), toSpec(c), 'casewise', 'ML');
  expect(script).toContain('fit <- sem(model, data = data, estimator = "ML", auto.cov.y = FALSE)');
  expect(script).toContain('y1 ~~ y5');
  expect(script).toContain("data <- read.csv(text = '");
}, 300_000);

webrOnlyIt('reports the package versions it ran', () => {
  expect(useR.getState().versions.lavaan).toMatch(/^\d/);
});

it('CB-SEM with the mean-replacement setting drops incomplete rows instead (and says so); FIML keeps them', async () => {
  // (mean replacement shrinks the variances and covariances lavaan fits; the built-in engine does the same)
  const rows = 150;
  let seed = 5;
  const unif = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const normal = () => Math.sqrt(-2 * Math.log(unif() + 1e-12)) * Math.cos(2 * Math.PI * unif());
  const f = Array.from({ length: rows }, () => normal());
  const names = ['a1', 'a2', 'a3', 'a4'];
  const cols = names.map((_n, j) =>
    Float64Array.from(f, (v, k) => (j === 0 && k % 10 === 0 ? NaN : v + 0.6 * normal())),
  );
  const data = { names, cols };
  const spec = {
    constructs: [{ name: 'A', type: 'factor' as const, mode: 'A' as const, indicators: names }],
    paths: [],
  };
  const mean = await estimateCbLavaan(data, spec, 'mean', 'ML');
  expect(mean.n).toBe(rows - 15);
  expect(mean.warnings.join(' ')).toMatch(/Mean replacement is not used for CB-SEM.*FIML/);
  const fiml = await estimateCbLavaan(data, spec, 'fiml', 'ML');
  expect(fiml.n).toBe(rows);
  expect(fiml.warnings.join(' ')).not.toMatch(/Mean replacement/);
}, 600_000);

it('WLSMV with continuous indicators (allowed with a warning) is fitted by DWLS, not stopped by lavaan 0.7', async () => {
  // (lavaan 0.7 stops with "Estimator WLSMV is typically used with categorical data only" unless ordered = FALSE;
  // every CB-SEM card failed on such a model)
  const c = cases.find((k) => k.name === 'cov_lavaan_bollen_ml')!;
  const data = loadData(c);
  const spec = toSpec(c);
  const wlsmv = await estimateCbLavaan(data, spec, 'casewise', 'WLSMV');
  const ml = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  expect(wlsmv.converged).toBe(true);
  expect(wlsmv.fit.chisqScaled).toBeDefined();
  // (both consistent: on these 75 cases the standardised estimates differ by sampling error only, up to 0.13)
  wlsmv.estimates.forEach((e, k) =>
    expect(Math.abs(e.std - ml.estimates[k].std), `${e.lhs} ${e.op} ${e.rhs}`).toBeLessThan(0.2),
  );
  expect(await cbScriptLavaan(data, spec, 'casewise', 'WLSMV')).toContain(
    'estimator = "WLSMV", ordered = FALSE',
  );
}, 600_000);
