// The meta-analyses of inference lesson 10 against metafor (escalc, rma) on Lakens's own simulated data sets
// (set.seed 94, 199 and 3 reproduce his printed output).

import { describe, expect, it } from 'vitest';
import { hedgesG, logOddsRatio, rma, simulateStudies } from './meta';

// set.seed(94): his 12 studies (fixed effect: 0.40 [0.30, 0.51], Q(11) = 2.7368)
const SEED94 = [
  [0.3085, 0.045],
  [0.2477, 0.0403],
  [0.5597, 0.0392],
  [0.4724, 0.026],
  [0.3513, 0.0508],
  [0.468, 0.0374],
  [0.4109, 0.0358],
  [0.3625, 0.0318],
  [0.4709, 0.021],
  [0.2597, 0.0342],
  [0.3835, 0.037],
  [0.4598, 0.0411],
].map(([yi, vi]) => ({ yi, vi }));

// set.seed(3): 15 studies of d = 0.5 (manipulation A), then 15 of d = 0.2 (B)
const YI = [
  0.5011019404, 0.7265359636, 0.4288616483, 0.4914451567, 0.3217726809, 0.6161073002, 0.468259931,
  0.3251084851, 0.5954552037, 0.3957178646, 0.3106710742, 0.5245551271, 0.7750616564, 0.4712769297,
  0.8246897122, 0.262412914, -0.0427668986, 0.1453780792, 0.3112090398, -0.1219727511, 0.345678198,
  0.2083112364, 0.1837098086, 0.4493544784, -0.0426122276, 0.4468978904, 0.1995304331, -0.063539289,
  0.3488759511, 0.5984614405,
];
const VI = [
  0.0606698761, 0.0484537188, 0.0444778387, 0.0412075917, 0.0355418318, 0.0272064552, 0.0285391228,
  0.0285411814, 0.0316460867, 0.0617923684, 0.0217648293, 0.0272209147, 0.0364437312, 0.0663072737,
  0.0339066919, 0.0246001846, 0.0298575709, 0.0328735032, 0.0562281324, 0.028624562, 0.0369067883,
  0.0205188612, 0.0608617371, 0.0366157118, 0.0227324313, 0.0227769937, 0.0218473163, 0.0435002024,
  0.0332857149, 0.0331672861,
];
const SEED3 = YI.map((yi, i) => ({ yi, vi: VI[i] }));

describe('effect sizes for a meta-analysis', () => {
  it('gives escalc’s Hedges g and log odds ratio', () => {
    // escalc(SMD, 50, 5.6, 1.2, 50, 4.9, 1.3): yi = 0.55525746, vi = 0.04154155
    const g = hedgesG(5.6, 1.2, 50, 4.9, 1.3, 50);
    expect(g.yi).toBeCloseTo(0.55525746, 7);
    expect(g.vi).toBeCloseTo(0.04154155, 7);
    // 80/20 vs 70/30: OR 1.714, log OR 0.5390, variance 0.1101
    const or = logOddsRatio(80, 20, 70, 30);
    expect(Math.exp(or.yi)).toBeCloseTo(1.714286, 5);
    expect(or.vi).toBeCloseTo(0.1101, 4);
  });
});

describe('rma', () => {
  it('reproduces the single-study meta-analysis', () => {
    // rma(yi, vi): 0.5553, se 0.2038, z 2.7243, p 0.00644, [0.1558, 0.9547]
    const r = rma([hedgesG(5.6, 1.2, 50, 4.9, 1.3, 50)]);
    expect(r.b[0]).toBeCloseTo(0.5552574605, 8);
    expect(r.se[0]).toBeCloseTo(0.2038174532, 8);
    expect(r.z[0]).toBeCloseTo(2.7242880909, 7);
    expect(r.p[0]).toBeCloseTo(0.0064440269, 8);
    expect(r.ci[0][0]).toBeCloseTo(0.1557825928, 7);
  });

  it('reproduces the fixed-effect analysis of Lakens’s 12 studies', () => {
    const fe = rma(SEED94, 'FE');
    // printed with 4 decimals, so only to 3
    expect(fe.b[0]).toBeCloseTo(0.403794, 3);
    expect(fe.ci[0][0]).toBeCloseTo(0.298292, 3);
    expect(fe.Q).toBeCloseTo(2.736786, 2);
  });

  it('gives REML τ², I², Q and the test of moderators for the heterogeneous set', () => {
    // rma(yi, vi): 0.3578230, se 0.0453464, τ² 0.0273814, I² 45.4253%, Q(29) = 52.30315, p = 0.00504
    const re = rma(SEED3);
    expect(re.b[0]).toBeCloseTo(0.3578230478, 7);
    expect(re.se[0]).toBeCloseTo(0.045346383, 7);
    expect(re.tau2).toBeCloseTo(0.0273813666, 7);
    expect(re.I2).toBeCloseTo(45.4253292521, 4);
    expect(re.Q).toBeCloseTo(52.3031543, 5);
    expect(re.Qp).toBeCloseTo(0.0050420658, 6);
    // fixed effect: 0.34913, se 0.03306
    expect(rma(SEED3, 'FE').b[0]).toBeCloseTo(0.349133616, 7);
    // rma(yi, vi, mods = ~ group): 0.51399, −0.30307, QE(28) 31.5504; with control = list(threshold = 1e-12)
    // (metafor's default stops at a change below 1e-5) τ² = 0.0064853889 and QM(1) = 17.23117506 (printed: 17.231)
    const group = YI.map((_, i) => [i < 15 ? 0 : 1]);
    const mr = rma(SEED3, 'REML', group);
    expect(mr.b[0]).toBeCloseTo(0.5139905103, 6);
    expect(mr.b[1]).toBeCloseTo(-0.3030659941, 6);
    expect(mr.se[1]).toBeCloseTo(0.0730092587, 6);
    expect(mr.tau2).toBeCloseTo(0.0064853889, 9);
    expect(mr.Q).toBeCloseTo(31.5503825216, 5);
    expect(mr.QM).toBeCloseTo(17.23117506, 6);
  });

  it('simulates studies whose random-effects estimate recovers the true effect', () => {
    const studies = simulateStudies(200, 0.4, 0, 7);
    const r = rma(studies);
    expect(Math.abs(r.b[0] - 0.4)).toBeLessThan(0.04);
    expect(studies.every((s) => s.n >= 30 && s.n <= 100)).toBe(true);
    // with τ = 0.2 the estimated τ² is near 0.04
    expect(Math.abs(rma(simulateStudies(200, 0.4, 0.2, 7)).tau2 - 0.04)).toBeLessThan(0.015);
  });
});
