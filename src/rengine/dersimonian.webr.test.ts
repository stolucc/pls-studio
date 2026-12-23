// DerSimonian & Kacker (2007), "Random-effects model for meta-analysis of clinical trials: an update", Contemporary
// Clinical Trials 28(2), 105–114, Tables 3 and 4: the six CLASP (1994) trials of low-dose aspirin (events and
// patients per arm) as log odds ratios, with τ, the pooled log odds ratio μ and its SE for the Paule–Mandel, Cochran
// (the Hedges estimator) and DerSimonian–Laird estimators of τ², to the 4 decimals the paper prints. The paper's
// values as quoted in Viechtbauer's reproduction: https://www.metafor-project.org/doku.php/analyses:dersimonian2007

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { metaR, type MetaInput, type MetaMethod } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// patients and events: aspirin, placebo
const N1 = [156, 303, 565, 1570, 103, 4659];
const N2 = [74, 303, 477, 1565, 105, 4650];
const A = [5, 5, 12, 69, 9, 313];
const C = [8, 17, 9, 94, 11, 352];

const data: Dataset = {
  names: ['ai', 'bi', 'ci', 'di'],
  cols: [
    Float64Array.from(A),
    Float64Array.from(A, (a, i) => N1[i] - a),
    Float64Array.from(C),
    Float64Array.from(C, (c, i) => N2[i] - c),
  ],
};

const BASE: MetaInput = {
  measure: 'OR',
  columns: { ai: 'ai', bi: 'bi', ci: 'ci', di: 'di' },
  varType: 'vi',
  method: 'DL',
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

// Tables 3 and 4: τ, μ, SE(μ)
const TABLES: [string, MetaMethod, number, number, number][] = [
  ['Paule–Mandel', 'PM', 0.3681, -0.3811, 0.206],
  ['Cochran (Hedges)', 'HE', 0.441, -0.4035, 0.2327],
  ['DerSimonian–Laird', 'DL', 0.2323, -0.324, 0.154],
];

describe('DerSimonian & Kacker (2007), Tables 3–4: CLASP, log odds ratios', () => {
  it.each(TABLES)(
    '%s: τ, μ and SE to 4 decimals',
    async (_, method, tau, mu, se) => {
      const r = await metaR(data, { ...BASE, method });
      const c = r.coefs[0];
      near('τ', Math.sqrt(r.heterogeneity.tau2!), tau, 0.00005);
      near('μ', c.est, mu, 0.00005);
      near('SE', c.se, se, 0.00005);
    },
    300_000,
  );
});
