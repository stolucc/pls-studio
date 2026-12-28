// Grimm, K. J., Ram, N., & Estabrook, R. (2017). Growth Modeling: Structural Equation and Multilevel Modeling
// Approaches. Guilford Press, chapter 16: the dual change model (constant change and proportional change, residual
// variances equal over time) of the NLSY-CYA PIAT mathematics scores in grades 2 to 8, N = 933, full-information ML
// (Script 16.1). Output 16.1 (Mplus), with OpenMx's Output 16.2 to more digits:
//   gamma_1 (mean of the initial true score)  32.5327261 (SE 0.434)
//   sigma2_1 (its variance)                    71.9004194 (6.548)
//   sigma2_u (residual variance)               30.8184687 (1.700)
//   gamma_2 (mean of the constant change)      15.2221890 (0.815)
//   sigma2_2 (its variance)                     5.6019870 (0.837)
//   sigma_21 (covariance)                      13.7461381 (1.699)
//   pi (proportional change)                   −0.2410135 (0.018)
//   log-likelihood −7895.605, AIC 15805.209, BIC 15839.071; RMSEA .034, CFI .964, TLI .973
// Mplus prints χ²(28) = 58.075 against its saturated log-likelihood −7866.567; lavaan's saturated model (EM to
// convergence) reaches −7866.306, a higher maximum, so its χ² is 58.597 and the fit indices from it differ in the
// third decimal at most. The data are the book's companion file nlsy_math_wide_R.dat (no licence given): read from
// .cache/grimm2017/, and the test is skipped without it.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/grimm2017 (add PS_NATIVE_R=1 for desktop R).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { near, same } from '../validation/record';
import { lcsR } from './longitudinal';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'grimm2017', 'nlsy_math_wide_R.dat');
const MATH = ['math2', 'math3', 'math4', 'math5', 'math6', 'math7', 'math8'];

/** The math columns of the whitespace-separated file ('.' missing): id female lb_wght anti_k1 math2-math8 ... */
function mathData(): Dataset {
  const rows = readFileSync(FILE, 'utf8')
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .filter((r) => r.length > 10);
  return {
    names: MATH,
    cols: MATH.map((_, j) =>
      Float64Array.from(rows, (r) => (r[4 + j] === '.' ? NaN : Number(r[4 + j]))),
    ),
  };
}

describe.skipIf(!existsSync(FILE))('Grimm, Ram & Estabrook (2017)', () => {
  it('Output 16.1: the dual change model of the NLSY mathematics data by full-information ML', async () => {
    const r = await lcsR(mathData(), {
      x: MATH,
      y: [],
      modelX: { constant: true, proportional: true, autoregressive: false },
      modelY: { constant: false, proportional: false, autoregressive: false },
      coupling: { deltaXY: false, deltaYX: false, xiXY: false, xiYX: false },
      estimator: 'ML',
      missing: 'fiml',
    });
    // Mplus counts 933 cases; one has no score at all, and lavaan leaves it out (it adds nothing to the likelihood)
    same('N', r.n, 932);
    const at = (label: string) => r.estimates.find((e) => e.label === label)!;
    const printed: [string, string, number, number][] = [
      ['gamma_lx1', 'mean of the initial true score', 32.5327261, 0.434],
      ['sigma2_lx1', 'its variance', 71.9004194, 6.548],
      ['sigma2_ux', 'residual variance', 30.8184687, 1.7],
      ['alpha_g2', 'mean of the constant change', 15.222189, 0.815],
      ['sigma2_g2', 'its variance', 5.601987, 0.837],
      ['sigma_g2lx1', 'covariance of initial score and constant change', 13.7461381, 1.699],
      ['beta_x', 'proportional change', -0.2410135, 0.018],
    ];
    for (const [label, what, est, se] of printed) {
      near(`${what} (${label})`, at(label).est, est, Math.abs(est) * 1e-6 + 1e-6);
      near(`${what}: SE (Mplus)`, at(label).se!, se, 5e-4);
    }
    near('log-likelihood', r.fit.logl!, -7895.605, 5e-4);
    near('AIC', r.fit.aic!, 15805.209, 1e-3);
    near('BIC', r.fit.bic!, 15839.071, 1e-3);
    same('df', r.fit.df!, 28);
    // χ² from lavaan's converged saturated model (see above): within 0.6 of Mplus's 58.075
    expect(Math.abs(r.fit.chisq! - 58.075)).toBeLessThan(0.6);
    near('RMSEA', r.fit.rmsea!, 0.034, 1e-3);
    near('CFI', r.fit.cfi!, 0.964, 1e-3);
    near('TLI', r.fit.tli!, 0.973, 1e-3);
  }, 600_000);
});
