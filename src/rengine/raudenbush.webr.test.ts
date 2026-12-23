// Raudenbush (2009), "Analyzing effect sizes: random-effects models", in Cooper, Hedges & Valentine (eds.), The
// Handbook of Research Synthesis and Meta-Analysis (2nd ed.), pp. 295–315: the 19 teacher-expectancy studies of
// Table 16.1 (standardised mean differences and their variances; study 10's d is 0.80, the book's 0.87 a misprint, cf.
// Raudenbush & Bryk 1985, Table 1) and the results of Table 16.2, to the digits the book prints:
// - the fixed-effect (equal-effects) model: θ = .060, SE .036, z = 1.66, 95% CI (−.011, .132); Q(18) = 35.83,
//   p = .007;
// - the random-effects model by REML: τ² = .019, μ = .084, SE .052, z = 1.62;
// - the mixed-effects model with prior contact weeks (values above 3 set to 3): b0 = .407 (SE .087, z 4.68),
//   b1 = −.157 (SE .036, z −4.39; the book prints −4.90, which its b1 and SE do not give), Q_E(17) = 16.57.
// The book's values as quoted in Viechtbauer's reproduction: https://www.metafor-project.org/doku.php/analyses:raudenbush2009

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// Table 16.1: d, its variance, prior contact weeks
const TABLE: [number, number, number][] = [
  [0.03, 0.0156, 2],
  [0.12, 0.0216, 21],
  [-0.14, 0.0279, 19],
  [1.18, 0.1391, 0],
  [0.26, 0.1362, 0],
  [-0.06, 0.0106, 3],
  [-0.02, 0.0106, 17],
  [-0.32, 0.0484, 24],
  [0.27, 0.0269, 0],
  [0.8, 0.063, 1],
  [0.54, 0.0912, 0],
  [0.18, 0.0497, 0],
  [-0.02, 0.0835, 1],
  [0.23, 0.0841, 2],
  [-0.18, 0.0253, 17],
  [-0.06, 0.0279, 5],
  [0.3, 0.0193, 1],
  [0.07, 0.0088, 2],
  [-0.07, 0.0303, 7],
];

const data: Dataset = {
  names: ['d', 'v', 'weeks'],
  cols: [
    Float64Array.from(TABLE, (r) => r[0]),
    Float64Array.from(TABLE, (r) => r[1]),
    // (the chapter's moderator: weeks above 3 set to 3)
    Float64Array.from(TABLE, (r) => Math.min(r[2], 3)),
  ],
};

const BASE: MetaInput = {
  measure: 'GEN',
  columns: { yi: 'd', vi: 'v' },
  varType: 'vi',
  method: 'REML',
  knha: false,
  tTest: false,
  transf: 'none',
  moderators: [],
  categorical: [],
  cluster: '',
  seType: 'conditional',
  heterogeneityCi: 'QP',
  sjStart: 'crude',
  label: '',
  bias: false,
  eggerModel: 'rma',
  trimfillEstimator: 'L0',
  influence: false,
  confidence: 0.95,
};

/** Half a unit in the last printed place. */
const printed = (decimals: number) => 0.5 * 10 ** -decimals;

describe('Raudenbush (2009), Table 16.2: teacher expectancy and IQ', () => {
  it('the fixed-effect model and the test of homogeneity', async () => {
    const r = await metaR(data, { ...BASE, method: 'FE' });
    same('k', r.k, 19);
    const c = r.coefs[0];
    near('θ', c.est, 0.06, printed(3));
    near('SE', c.se, 0.036, printed(3));
    near('z', c.stat, 1.66, printed(2));
    near('CI lower', c.ciLow, -0.011, printed(3));
    near('CI upper', c.ciHigh, 0.132, printed(3));
    near('Q', r.Q, 35.83, printed(2));
    same('Q df', r.Qdf, 18);
    near('Q p', r.Qp, 0.007, printed(3));
  }, 300_000);

  it('the random-effects model by REML', async () => {
    const r = await metaR(data, { ...BASE, method: 'REML' });
    const c = r.coefs[0];
    near('τ²', r.heterogeneity.tau2!, 0.019, printed(3));
    near('μ', c.est, 0.084, printed(3));
    near('SE', c.se, 0.052, printed(3));
    near('z', c.stat, 1.62, printed(2));
    // the range of the true effects, μ ± 1.96τ (the option; computed from the app's own μ and τ², not printed here)
    const s = await metaR(data, { ...BASE, method: 'REML', predictionInterval: 'simple' });
    expect(s.predictionInterval).toBe('simple');
    const half = 1.959963984540054 * Math.sqrt(s.heterogeneity.tau2!);
    near('μ − 1.96τ', s.pooled!.piLow, s.coefs[0].est - half, 1e-8);
    near('μ + 1.96τ', s.pooled!.piHigh, s.coefs[0].est + half, 1e-8);
  }, 300_000);

  it('the mixed-effects model with prior contact weeks', async () => {
    const r = await metaR(data, { ...BASE, method: 'REML', moderators: ['weeks'] });
    const [b0, b1] = r.coefs;
    near('b0', b0.est, 0.407, printed(3));
    near('SE b0', b0.se, 0.087, printed(3));
    near('z b0', b0.stat, 4.68, printed(2));
    near('b1', b1.est, -0.157, printed(3));
    near('SE b1', b1.se, 0.036, printed(3));
    near('z b1', b1.stat, -4.39, printed(2));
    near('Q_E', r.Q, 16.57, printed(2));
    same('Q_E df', r.Qdf, 17);
    near('residual τ²', r.heterogeneity.tau2!, 0, printed(3));
  }, 300_000);
});
