// Grace (USGS), "SEM 05: The test of mediation" (structural equation modeling tutorial series, U.S. Geological
// Survey), on Grace & Keeley's (2006) post-fire shrubland data (piecewiseSEM's keeley, N = 90): Grace's own lavaan
// output for the partial mediation model (slide 16: estimates, standardised estimates, R²) and the likelihood-ratio
// test of complete against partial mediation (slide 11: χ² 3.2974, 1 df). The Piecewise SEM card fits each equation
// by lm, whose coefficients are lavaan's maximum-likelihood ones for a recursive model of observed variables (their
// standard errors differ by the residual degrees of freedom: n against n - k), and its d-separation claim for the
// complete mediation model is that test's t: n·ln(1 + t²/df) is the likelihood-ratio statistic. Run with
// npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { rCall } from './bridge';
import { psemR, type PsemInput, type PsemResult, type PsemStructure } from './psem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

async function keeley(): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'piecewiseSEM', name: 'keeley', na: [] },
    'piecewiseSEM',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((col) => Float64Array.from(col, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

const PARTIAL: PsemStructure = {
  equations: [
    { y: 'cover', x: ['firesev', 'age'] },
    { y: 'firesev', x: ['age'] },
  ],
  isolated: [],
  correlations: [],
};
const COMPLETE: PsemStructure = {
  equations: [
    { y: 'cover', x: ['firesev'] },
    { y: 'firesev', x: ['age'] },
  ],
  isolated: [],
  correlations: [],
};
const normal: PsemInput = { families: {}, standardize: 'latent.linear' };

const coef = (r: PsemResult, y: string, x: string) =>
  r.coefs.find((k) => !k.correlation && k.response === y && k.predictor === x)!;

describe('Grace (USGS SEM 05): mediation of stand age by fire severity (Keeley data)', () => {
  beforeEach(() =>
    cite({
      label:
        'Grace, J. B. SEM 05: The test of mediation. Structural equation modeling tutorial series, U.S. Geological Survey, slides 11 and 16 (data: Grace & Keeley 2006, Ecological Applications 16(2), 503-514)',
      url: 'https://www.usgs.gov/centers/wetland-and-aquatic-research-center/science/quantitative-analysis-using-structural-equation',
    }),
  );

  it('partial mediation: estimates, standardised estimates and R² as Grace’s lavaan prints them', async () => {
    const r = await psemR(await keeley(), PARTIAL, normal);
    expect(r.n).toBe(90);
    // [response, predictor, Estimate, Std.all], printed to three decimals
    const SLIDE16: [string, string, number, number][] = [
      ['cover', 'firesev', -0.067, -0.35],
      ['cover', 'age', -0.005, -0.191],
      ['firesev', 'age', 0.06, 0.454],
    ];
    for (const [y, x, est, std] of SLIDE16) {
      const k = coef(r, y, x);
      near(`${y} ← ${x}: estimate`, k.est!, est, 0.00051);
      near(`${y} ← ${x}: standardised`, k.std!, std, 0.00051);
    }
    const r2 = (y: string) => r.r2.find((x) => x.response === y)!.r2!;
    near('R² cover', r2('cover'), 0.22, 0.00051);
    near('R² firesev', r2('firesev'), 0.206, 0.00051);
    // the indirect effect a·b (−0.004) and the total effect c + a·b (−0.009)
    const a = coef(r, 'firesev', 'age').est!;
    const b = coef(r, 'cover', 'firesev').est!;
    const c = coef(r, 'cover', 'age').est!;
    near('indirect effect a·b', a * b, -0.004, 0.00051);
    near('total effect c + a·b', c + a * b, -0.009, 0.00051);
  }, 600_000);

  it('complete mediation: the d-separation claim cover ⫫ age | firesev is the likelihood-ratio test of slide 11', async () => {
    const r = await psemR(await keeley(), COMPLETE, normal);
    expect(r.claims).toHaveLength(1);
    const claim = r.claims[0];
    // n·ln(1 + t²/df): the likelihood-ratio χ² of adding age to the cover equation
    const lr = 90 * Math.log(1 + claim.stat! ** 2 / claim.df!);
    near('likelihood-ratio χ² (complete against partial mediation)', lr, 3.2974, 0.00005);
    near('the claim’s residual degrees of freedom', claim.df!, 87, 0);
  }, 600_000);
});
