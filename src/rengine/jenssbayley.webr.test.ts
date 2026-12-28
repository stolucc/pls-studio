// New parameters (Mplus NEW) and nonlinear constraints with exp() in CB-SEM (lavaan) equal OpenMx: the Jenss-Bayley
// growth rate model of Grimm, Ram & Estabrook (2017, Growth Modeling, ch. 18), fitted as the book's Script 18.4 does
// (the loadings of b3 an mxAlgebra of gamma), to data simulated from the book's estimates
// (scripts/validation/jenssbayley.R). In the app gamma is a new parameter and the loadings of b3 are labelled and set
// by == constraints; lavaan carries gamma as a loading of a factor with variance 0, which no result may show.
// Run with npm run test:webr (PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { constraintErrors, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { near } from '../validation/record';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'jenssbayley.json'), 'utf8'),
);
const names: string[] = ref.names;
const ages: number[] = ref.ages;
const data: Dataset = { names, cols: ref.cols.map((c: number[]) => Float64Array.from(c)) };

// Script 18.3 (Mplus) as lavaan syntax: b1 and dy with fixed loadings, b3 with labelled loadings (the first free:
// its label is set by a constraint), the factors' covariances, equal residual variances, the intercepts at 0 and the
// factor means free.
const syntax = [
  `b1 =~ ${names.map((v) => `1*${v}`).join(' + ')}`,
  `dy =~ ${names.map((v, i) => `${ages[i]}*${v}`).join(' + ')}`,
  `b3 =~ NA*${names[0]} + ${names.map((v, i) => `L${i + 1}*${v}`).join(' + ')}`,
  'b1 ~~ dy + b3',
  'dy ~~ b3',
  ...names.map((v) => `${v} ~~ s2u*${v}`),
  ...names.map((v) => `${v} ~ 0*1`),
  'b1 ~ 1',
  'dy ~ 1',
  'b3 ~ 1',
].join('\n');
// MODEL CONSTRAINT: NEW(gamma*-2); L1 = -gamma*exp(gamma*0.25)*0.0833 + (exp(gamma*0.0833) - 1); …
const constraints = ages
  .map((a, i) => `L${i + 1} == -gamma*exp(gamma*0.25)*${a} + (exp(gamma*${a}) - 1)`)
  .join('\n');

function jenssBayley() {
  const parsed = parseLavaanSyntax(`${syntax}\n${constraints}`);
  return {
    warnings: parsed.warnings,
    model: {
      ...parsed.model,
      newParameters: [{ id: 'n1', name: 'gamma', start: -2 }],
      // (OpenMx's standard errors are from the observed information)
      information: 'observed' as const,
    },
  };
}

describe('new parameters and exp() constraints: the Jenss-Bayley growth rate model (Grimm et al. 2017)', () => {
  it('imports with b3’s first loading free (its label set by a constraint) and no problems', () => {
    const { model, warnings } = jenssBayley();
    expect(warnings).toEqual([]);
    expect(model.constructs.find((c) => c.name === 'b3')!.markerFree).toBe(true);
    expect(constraintErrors(model)).toEqual([]);
  });

  it('equals OpenMx (Script 18.4): gamma, the means, variances and covariances, the standard errors, the likelihood', async () => {
    const { model } = jenssBayley();
    const r = await estimateCbLavaan(data, toSpec(model), 'casewise', 'ML');
    const est = ref.estimates as Record<string, number>;
    const se = ref.se as Record<string, number>;
    const gamma = r.estimates.find((e) => e.kind === 'new' && e.lhs === 'gamma')!;
    near('gamma', gamma.est, est.g, 1e-4);
    near('SE of gamma', gamma.se!, se.g, 2e-4);
    const mean = (f: string) => r.estimates.find((e) => e.op === '~1' && e.lhs === f)!;
    near('mean of b1', mean('b1').est, est.beta_1, 1e-3);
    near('mean of dy', mean('dy').est, est.beta_dy, 1e-3);
    near('mean of b3', mean('b3').est, est.beta_3, 1e-3);
    near('SE of the mean of dy', mean('dy').se!, se.beta_dy, 1e-3);
    const cov = (a: string, b: string) =>
      r.estimates.find(
        (e) => e.op === '~~' && ((e.lhs === a && e.rhs === b) || (e.lhs === b && e.rhs === a)),
      )!;
    near('variance of b1', cov('b1', 'b1').est, est.sigma2_1, 2e-3);
    near('variance of dy', cov('dy', 'dy').est, est.sigma2_dy, 2e-3);
    near('variance of b3', cov('b3', 'b3').est, est.sigma2_3, 2e-3);
    near('covariance of b1 and dy', cov('b1', 'dy').est, est.sigma_dy1, 2e-3);
    near('covariance of b3 and dy', cov('b3', 'dy').est, est.sigma_3dy, 2e-3);
    near('SE of the variance of b3', cov('b3', 'b3').se!, se.sigma2_3, 2e-3);
    near('residual variance', cov(names[0], names[0]).est, est.sigma2_u, 1e-4);
    // b3's loadings follow the constraint: OpenMx's algebra at its gamma
    const loadings = names.map(
      (v) => r.estimates.find((e) => e.op === '=~' && e.lhs === 'b3' && e.rhs === v)!.est,
    );
    loadings.forEach((l, i) => near(`b3 loading ${i + 1}`, l, ref.loadings_b3[i], 1e-4));
    near('-2 log-likelihood', -2 * r.fit.logl, ref.minus2LL, 1e-3);
    // The carrier of gamma (a factor with variance 0) shows nowhere: not as a construct, an estimate or a warning.
    expect(JSON.stringify(r)).not.toMatch(/ps_new_/);
    // (lavaan's own note stays: Browne's residual-based test is not available with nonlinear constraints)
    expect(r.warnings).toEqual([expect.stringMatching(/Browne's test is not available \(yet\)/)]);
    // TECH4: the implied latent means at gamma are the factor means, without the carrier
    expect(r.tech4!.names).toEqual(['b1', 'dy', 'b3']);
  }, 600_000);

  it('writes gamma into the R script as a loading of a factor with variance 0, the constraints with exp()', async () => {
    const { model } = jenssBayley();
    const script = await cbScriptLavaan(data, toSpec(model), 'casewise', 'ML');
    expect(script).toContain('ps_new_gamma =~ NA*h01 + gamma*h01 + start(-2)*h01');
    expect(script).toContain('ps_new_gamma ~~ 0*ps_new_gamma');
    expect(script).toContain('ps_new_gamma ~~ 0*b1 + 0*dy + 0*b3');
    expect(script).toContain('ps_new_gamma ~ 0*1');
    expect(script).toContain('L1 == ((((-gamma) * exp((gamma * 0.25))) * 0.0833)');
    // (started from the model with gamma held at its starting value: without it lavaan stops at a local optimum)
    expect(script).toContain('L1 == ((((-(-2)) * exp(((-2) * 0.25))) * 0.0833)');
    expect(script).toContain('fit_start <- sem(model_start, ');
    expect(script).toContain(
      'start_values <- start_values[!start_values$label %in% c("L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8", "L9"), ]',
    );
    expect(script).toMatch(/fit <- sem\(model, .*, start = start_values\)/);
  }, 600_000);
});
