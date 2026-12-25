// Stijnen, Hamza & Özdemir (2010), "Random effects meta-analysis of event outcome in the framework of the generalized
// linear mixed model with applications in sparse data", Statistics in Medicine 29, 3046–3067: Table II, the
// normal-normal (approximate likelihood) random-effects meta-analysis of the logit event proportions in each arm of
// Niel-Weise et al.'s (2007) 18 trials of anti-infective-treated central venous catheters (catheter-related
// bloodstream infections). The REML results to 3 decimals as the metafor project's reproduction of the article prints
// them (https://www.metafor-project.org/doku.php/analyses:stijnen2010), which states they match Table II.
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near, same } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// anti-infective arm: infections, patients; standard arm: infections, patients (Niel-Weise et al. 2007, Figure 2)
const TRIALS: [number, number, number, number][] = [
  [0, 116, 3, 117],
  [1, 44, 3, 35],
  [2, 208, 9, 195],
  [0, 130, 7, 136],
  [5, 151, 6, 157],
  [1, 98, 4, 139],
  [1, 174, 3, 177],
  [1, 74, 2, 39],
  [1, 97, 19, 103],
  [1, 113, 2, 122],
  [0, 66, 7, 64],
  [0, 70, 1, 58],
  [3, 188, 5, 175],
  [6, 187, 11, 180],
  [0, 118, 0, 105],
  [0, 252, 1, 262],
  [1, 345, 3, 362],
  [4, 64, 1, 69],
];

const data: Dataset = {
  names: ['ai', 'n1i', 'ci', 'n2i'],
  cols: [0, 1, 2, 3].map((j) => Float64Array.from(TRIALS, (t) => t[j])),
};

const BASE: MetaInput = {
  measure: 'PLO',
  columns: { xi: 'ci', ni: 'n2i' },
  varType: 'vi',
  method: 'REML',
  knha: false,
  tTest: false,
  transf: 'ilogit',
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

const TOL = 6e-4; // 3 printed decimals

describe('Stijnen et al. (2010), Table II: logit proportions, normal-normal model (REML)', () => {
  const arms = [
    {
      arm: 'standard catheters',
      columns: { xi: 'ci', ni: 'n2i' },
      est: -3.302,
      se: 0.238,
      ci: [-3.768, -2.836],
      tau2: 0.663,
      tau2se: 0.338,
      Q: 72.166,
      I2: 74.01,
      back: [0.036, 0.023, 0.055, 0.007, 0.163],
    },
    {
      arm: 'anti-infective catheters',
      columns: { xi: 'ai', ni: 'n1i' },
      est: -4.26,
      se: 0.259,
      ci: [-4.768, -3.753],
      tau2: 0.393,
      tau2se: 0.374,
      Q: 23.671,
      I2: 37.6,
      back: [0.014, 0.008, 0.023, 0.004, 0.051],
    },
  ];
  for (const a of arms) {
    it(`the ${a.arm}' arm`, async () => {
      cite({
        label:
          'Stijnen, Hamza & Özdemir (2010), Statistics in Medicine 29, 3046–3067: Table II, normal-normal model of the logit proportions (Niel-Weise et al. 2007 catheter trials)',
        url: 'https://doi.org/10.1002/sim.4040',
      });
      const r = await metaR(data, { ...BASE, columns: a.columns });
      same('k', r.k, 18);
      near('pooled logit', r.pooled!.est, a.est, TOL);
      near('SE', r.pooled!.se!, a.se, TOL);
      near('CI lower', r.pooled!.ciLow, a.ci[0], TOL);
      near('CI upper', r.pooled!.ciHigh, a.ci[1], TOL);
      near('τ²', r.heterogeneity.tau2!, a.tau2, TOL);
      near('SE of τ²', r.heterogeneity.tau2se!, a.tau2se, TOL);
      near('Q (17 df)', r.Q, a.Q, TOL);
      same('Q df', r.Qdf, 17);
      near('I² (%)', r.heterogeneity.I2 as number, a.I2, 6e-3);
      const b = r.pooledBack!;
      const [p, lo, hi, plo, phi] = a.back;
      near('proportion', b.est, p, TOL);
      near('proportion CI lower', b.ciLow, lo, TOL);
      near('proportion CI upper', b.ciHigh, hi, TOL);
      near('prediction interval lower', b.piLow, plo, TOL);
      near('prediction interval upper', b.piHigh, phi, TOL);
    }, 600_000);
  }
});
