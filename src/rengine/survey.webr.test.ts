// Complex survey designs with strata (Mplus TYPE = COMPLEX with STRATIFICATION) against lavaan.survey run
// natively (scripts/validation/survey.R), on the survey package's stratified sample of California schools
// (apistrat): its documented regression with strata and weights, and a factor model with school districts as
// primary sampling units. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { toSpec, type ModelState } from '../model/project';
import { rCall } from './bridge';
import { bollenStineR, compareParamsR } from './cbExtras';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

interface RefEstimate {
  lhs: string;
  op: string;
  rhs: string;
  est: number;
  se: number;
}
interface RefFit {
  estimates: RefEstimate[];
  fit: Record<string, number | string>;
  n: number;
}
const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'survey', 'reference.json'), 'utf8'),
) as {
  regression: RefFit;
  svyglm: { est: Record<string, number>; se: Record<string, number> };
  factor: RefFit;
  factorPlainSE: RefEstimate[];
};

async function apistrat(): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'survey', name: 'apistrat', na: [] },
    'survey',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

const C = (id: string, indicators: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const correlate = (pairs: [string, string][]) =>
  pairs.map(([a, b]) => ({ id: `${a}-${b}`, kind: 'construct' as const, a, b }));

// survey's documented design (?api, ?svyglm): strata stype, weights pw; api00 on ell, meals and mobility.
const regression: ModelState = {
  constructs: [
    C('api00', ['api00']),
    C('ell', ['ell']),
    C('meals', ['meals']),
    C('mobility', ['mobility']),
  ],
  paths: ['ell', 'meals', 'mobility'].map((x) => ({ id: `p-${x}`, from: x, to: 'api00' })),
  moderations: [],
  correlations: correlate([
    ['ell', 'meals'],
    ['ell', 'mobility'],
    ['meals', 'mobility'],
  ]),
  strata: 'stype',
  weights: 'pw',
};

// A factor model, the districts (dnum) as primary sampling units within the strata.
const factorModel: ModelState = {
  constructs: [
    C('disadvantage', ['meals', 'not.hsg', 'ell']),
    C('api00', ['api00']),
    C('mobility', ['mobility']),
  ],
  paths: [
    { id: 'p1', from: 'disadvantage', to: 'api00' },
    { id: 'p2', from: 'mobility', to: 'api00' },
  ],
  moderations: [],
  correlations: correlate([['disadvantage', 'mobility']]),
  strata: 'stype',
  cluster: 'dnum',
  weights: 'pw',
};

type Key = { lhs: string; op: string; rhs: string };
const find = <T extends Key>(rows: T[], x: Key) =>
  rows.find((q) => q.lhs === x.lhs && q.op === x.op && q.rhs === x.rhs);

it('a stratified, weighted design reproduces lavaan.survey and svyglm’s coefficients', async () => {
  const data = await apistrat();
  const spec = toSpec(regression);
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  expect(r.converged).toBe(true);
  for (const x of ref.regression.estimates.filter((e) => e.op === '~')) {
    const e = find(r.estimates, x);
    expect(e, `${x.lhs} ${x.op} ${x.rhs}`).toBeTruthy();
    expect(e!.est).toBeCloseTo(x.est, 6);
    expect(e!.se!, `SE ${x.lhs} ~ ${x.rhs}`).toBeCloseTo(x.se, 6);
    // The same coefficients as survey's own regression; standard errors within sqrt(n / (n - 1)).
    expect(e!.est).toBeCloseTo(ref.svyglm.est[x.rhs], 6);
    expect(e!.se! / ref.svyglm.se[x.rhs]).toBeCloseTo(Math.sqrt(200 / 199), 2);
  }
  expect(r.notes?.some((n) => /survey design is taken into account by MLM/.test(n))).toBe(true);
  const script = await cbScriptLavaan(data, spec, 'casewise', 'ML');
  for (const line of [
    'library(survey)',
    'design <- svydesign(ids = ~1, strata = ~stype, weights = ~pw, nest = TRUE, data = data)',
    'NACOV = NACOV, estimator = "MLM", fixed.x = FALSE',
    'Mplus TYPE = COMPLEX with STRATIFICATION',
  ])
    expect(script).toContain(line);
}, 600_000);

it('strata, primary sampling units and weights together reproduce lavaan.survey', async () => {
  const data = await apistrat();
  const spec = toSpec(factorModel);
  const r = await estimateCbLavaan(data, spec, 'casewise', 'MLM');
  expect(r.converged).toBe(true);
  for (const x of ref.factor.estimates.filter((e) => e.op === '=~' || e.op === '~')) {
    const e = find(r.estimates, x);
    expect(e, `${x.lhs} ${x.op} ${x.rhs}`).toBeTruthy();
    // (5 decimals: the app writes single indicators as constructs, an equivalent parameterisation whose
    //  optimum agrees to the optimiser's tolerance)
    expect(e!.est).toBeCloseTo(x.est, 5);
    if (x.se > 0) expect(e!.se!, `SE ${x.lhs} ${x.op} ${x.rhs}`).toBeCloseTo(x.se, 5);
  }
  // The design matters: not the standard errors of the same model without it.
  const shifts = ref.factor.estimates
    .filter((x) => x.op === '~' && x.se > 0)
    .map((x) => Math.abs(find(r.estimates, x)!.se! - find(ref.factorPlainSE, x)!.se));
  expect(Math.max(...shifts)).toBeGreaterThan(1e-2);
  expect(r.fit.chisq).toBeCloseTo(ref.factor.fit.chisq as number, 4);
  expect(r.fit.df).toBe(ref.factor.fit.df);
  expect(r.fit.chisqScaled).toBeCloseTo(ref.factor.fit['chisq.scaled'] as number, 4);
  const script = await cbScriptLavaan(data, spec, 'casewise', 'MLM');
  expect(script).toContain(
    'design <- svydesign(ids = ~dnum, strata = ~stype, weights = ~pw, nest = TRUE',
  );

  // Analyses on the fit's estimates and their covariance matrix work; those that refit raw data are refused.
  const call = {
    data,
    spec,
    missing: 'casewise' as const,
    estimator: 'MLM' as const,
    interaction: 'product' as const,
  };
  const compared = await compareParamsR(call, ['paths']);
  expect(compared.params.length).toBe(2);
  await expect(bollenStineR(call, { samples: 10, seed: 1 })).rejects.toThrow(
    /not available with a stratified survey design/,
  );
}, 600_000);
