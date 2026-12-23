// Viechtbauer & Cheung (2010), "Outlier and influence diagnostics for meta-analysis", sec. 5.1: the BCG vaccine
// trials (their Table I) in a mixed-effects model of the log relative risk with absolute latitude (centred at 33)
// and publication year (centred at 1966). The paper estimates τ² by DerSimonian and Laird's estimator generalised
// to the mixed-effects model (their Eq. 9). The meta-analysis card's influence diagnostics against every number
// the section prints. Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// Table I: year, absolute latitude, treated TB+ and TB−, control TB+ and TB−
const TRIALS: [number, number, number, number, number, number][] = [
  [1948, 44, 4, 119, 11, 128],
  [1949, 55, 6, 300, 29, 274],
  [1960, 42, 3, 228, 11, 209],
  [1977, 52, 62, 13536, 248, 12619],
  [1973, 13, 33, 5036, 47, 5761],
  [1953, 44, 180, 1361, 372, 1079],
  [1973, 19, 8, 2537, 10, 619],
  [1980, 13, 505, 87886, 499, 87892],
  [1968, 27, 29, 7470, 45, 7232],
  [1961, 42, 17, 1699, 65, 1600],
  [1974, 18, 186, 50448, 141, 27197],
  [1969, 33, 5, 2493, 3, 2338],
  [1976, 33, 27, 16886, 29, 17825],
];

const data: Dataset = {
  names: ['year_c', 'lat_c', 'tpos', 'tneg', 'cpos', 'cneg'],
  cols: [
    Float64Array.from(TRIALS, (t) => t[0] - 1966),
    Float64Array.from(TRIALS, (t) => t[1] - 33),
    ...[2, 3, 4, 5].map((j) => Float64Array.from(TRIALS, (t) => t[j])),
  ],
};

const INPUT: MetaInput = {
  measure: 'RR',
  columns: { ai: 'tpos', bi: 'tneg', ci: 'cpos', di: 'cneg' },
  varType: 'vi',
  method: 'DL',
  knha: false,
  tTest: false,
  transf: 'none',
  moderators: ['lat_c', 'year_c'],
  categorical: [],
  cluster: '',
  seType: 'conditional',
  heterogeneityCi: 'QP',
  sjStart: 'crude',
  label: '',
  bias: false,
  eggerModel: 'rma',
  trimfillEstimator: 'L0',
  influence: true,
  confidence: 0.95,
};

describe('Viechtbauer & Cheung (2010), sec. 5.1: influence diagnostics of the BCG mixed-effects model', () => {
  beforeEach(() =>
    cite({
      label:
        'Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. Research Synthesis Methods, 1(2), 112-125: sec. 5.1, the BCG vaccine data of Table I',
      url: 'https://dx.doi.org/10.1002/jrsm.11',
    }),
  );

  it('the model (τ², QE, coefficients) and the hat values, studentized deleted residuals, Cook’s distances, τ² reductions and DFBETAS printed for studies 4, 7 and 13', async () => {
    const r = await metaR(data, INPUT);
    near('τ²', r.heterogeneity.tau2!, 0.079, 0.00005);
    near('QE', r.Q, 28.33, 0.005);
    const coef = (t: string) => r.coefs.find((k) => k.term === t)!;
    near('intercept', coef('intrcpt').est, -0.71, 0.005);
    near('intercept CI lower', coef('intrcpt').ciLow, -0.93, 0.005);
    near('intercept CI upper', coef('intrcpt').ciHigh, -0.49, 0.005);
    near('latitude', coef('lat_c').est, -0.03, 0.005);
    near('latitude CI lower', coef('lat_c').ciLow, -0.05, 0.005);
    near('latitude CI upper', coef('lat_c').ciHigh, -0.01, 0.005);
    near('year', coef('year_c').est, 0.0, 0.005);
    near('year CI upper', coef('year_c').ciHigh, 0.03, 0.005);
    const inf = r.influence!;
    expect(inf).toHaveLength(13);
    const printed: [number, number, number, number, number][] = [
      // study, h, t, D, R (% reduction of τ² without the study)
      [4, 0.82, -1.51, 9.64, 14.5],
      [7, 0.07, -2.65, 0.41, 43.24],
      [13, 0.15, 2.06, 0.59, 26.18],
    ];
    for (const [k, h, t, D, R] of printed) {
      const s = inf[k - 1];
      near(`h${k}`, s.hat, h, 0.005);
      near(`t${k}`, s.rstudent, t, 0.005);
      near(`D${k}`, s.cook, D, 0.005);
      near(
        `R${k} (%)`,
        (100 * (r.heterogeneity.tau2! - s.tau2del)) / r.heterogeneity.tau2!,
        R,
        0.005,
      );
    }
    const order = r.coefs.map((k) => k.term);
    const dfb = inf[3].dfbetas!;
    near('DFBETAS 4, intercept', dfb[order.indexOf('intrcpt')], -0.87, 0.005);
    near('DFBETAS 4, latitude', dfb[order.indexOf('lat_c')], -2.86, 0.005);
    near('DFBETAS 4, year', dfb[order.indexOf('year_c')], -2.47, 0.005);
  }, 900_000);
});
