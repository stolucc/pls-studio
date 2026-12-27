// Zhou, Brizendine & Pritz (1999), "Methods for combining rates from several studies", Statistics in Medicine 18,
// 557–566: Table IV, the "weighted average" of the success rates of hyperdynamic therapy for cerebral vasospasm in
// 14 studies (Pritz et al. 1996; metadat's dat.pritz1997), each study's raw proportion weighted by its sample size,
// standard error sqrt(sum(n² v)) / sum(n) with v = p(1 − p)/n. One study (12 of 12) has a proportion of 1, so its
// sampling variance is 0: inverse-variance weights are undefined there, and the paper adds no correction for it.
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// improved, treated (Zhou et al. 1999, Table I; metadat's dat.pritz1997)
const STUDIES: [number, number][] = [
  [16, 17],
  [10, 12],
  [4, 8],
  [43, 58],
  [10, 10],
  [25, 42],
  [13, 14],
  [12, 12],
  [22, 41],
  [4, 5],
  [5, 6],
  [18, 23],
  [58, 68],
  [6, 10],
];

const data: Dataset = {
  names: ['xi', 'ni'],
  cols: [0, 1].map((j) => Float64Array.from(STUDIES, (s) => s[j])),
};

const ZHOU: MetaInput = {
  measure: 'PR',
  columns: { xi: 'xi', ni: 'ni' },
  varType: 'vi',
  method: 'FE',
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
  weighting: 'n',
  zeroCells: 'none',
  influence: false,
  confidence: 0.95,
};

// The closed form of metadat's help page for dat.pritz1997 (sum(n p) / sum(n); sqrt(sum(n² v)) / sum(n)), in R:
const EXACT = { est: 0.754601227, se: 0.022425613 };

describe('Zhou et al. (1999), Table IV: the weighted average of the success rates', () => {
  it('sample-size weights, raw proportions, no zero-cell correction', async () => {
    cite({
      label:
        'Zhou, Brizendine & Pritz (1999), Statistics in Medicine 18, 557–566: Table IV, weighted average (hyperdynamic therapy, 14 studies)',
      url: 'https://doi.org/10.1002/(SICI)1097-0258(19990315)18:5<557::AID-SIM53>3.0.CO;2-F',
    });
    const r = await metaR(data, ZHOU);
    same('k', r.k, 14);
    same('weights', r.weighting ?? 'inverse', 'n');
    same('zero cells', r.zeroCells ?? 'half', 'none');
    const p = r.pooled!;
    // The paper prints .754 for .7546 (truncated) and its upper limit as .800 for .7986 (.754 + 1.96 × .0224 = .798).
    near('weighted average', p.est, 0.754, 1e-3);
    near('SD', p.se!, 0.0224, 5e-5);
    near('normal CI lower', p.ciLow, 0.71, 1e-3);
    near('weighted average (closed form)', p.est, EXACT.est, 1e-8);
    near('SD (closed form)', p.se!, EXACT.se, 1e-8);
    near('normal CI upper (closed form)', p.ciHigh, EXACT.est + 1.959963985 * EXACT.se, 1e-7);
  }, 600_000);

  it('the same proportions with inverse-variance weights stop with a plain message', async () => {
    await expect(metaR(data, { ...ZHOU, weighting: 'inverse' })).rejects.toThrow(
      /sampling variance of 0 \(a proportion of 0 or 1\)/,
    );
  }, 600_000);

  it('random effects on the raw proportions fit, without the intervals metafor cannot give', async () => {
    const r = await metaR(data, { ...ZHOU, method: 'REML', weighting: 'inverse' });
    expect(Number.isFinite(r.pooled!.est)).toBe(true);
    expect(r.heterogeneity.ci?.tau2 ?? null).toBeNull();
    expect(r.heterogeneity.ci?.I2 ?? null).toBeNull();
  }, 600_000);

  it('metafor’s ½ correction changes the 12-of-12 study and with it the average', async () => {
    const r = await metaR(data, { ...ZHOU, zeroCells: 'half' });
    // in R: escalc("PR", add = 1/2) then rma(yi, vi, weights = ni, method = "EE"): 0.7517912, SE 0.0225937
    near('weighted average, ½ added', r.pooled!.est, 0.7517912, 1e-6);
    near('SD, ½ added', r.pooled!.se!, 0.0225937, 1e-6);
  }, 600_000);
});
