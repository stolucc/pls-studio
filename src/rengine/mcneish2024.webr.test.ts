// McNeish (2024), "Dynamic fit index cutoffs for factor analysis with Likert, ordinal, or binary responses",
// Psychological Methods: likertHB (dynamic) checked on the design of the paper's Simulation 1. The paper has no worked
// example; its tables are sensitivity rates. Its per-replication Likert DFI cutoffs are on OSF (https://osf.io/8bt2m/,
// licence not stated: only their summaries are written here, as numbers from the paper's materials).
//
// Design: three factors (items I1–I12, four per factor, loadings .6, .7, .8, .9), factor correlations .50, 5-point
// items cut at 10/20/40/20/10 (balanced) or 10/10/10/20/50 (skewed), N = 400; the "misspecified" cells add four
// methods factors at .30 (item k of each factor on Mk) that the fitted three-factor model leaves out. The fitted
// model is by ML, the Likert DFI cutoffs from dynamic::likertHB(fit, data = data).
//
// Two layers of evidence:
// 1. the card itself (likertHB, the package's rule) on one replication of the correct balanced cell generated here:
//    its Level-1 cutoffs lie in the range of the paper's own per-replication cutoffs;
// 2. the rerun of the four N = 400 cells with the card's steps, 60 replications each (scripts/validation/
//    mcneish2024_likert.R, fixture __fixtures__/mcneish2024-rerun.json): the mean cutoffs equal the OSF means within
//    three standard errors of the difference (all twelve within two).
// On OSF, the columns SRMR_HB, RMSEA_HB, CFI_HB are the multivariate-normal DFI (cfaHB gives them on the same data) and
// SRMR_NN, RMSEA_NN, CFI_NN the Likert DFI (likertHB).
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cholesky, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import { qnorm } from '../engine/stats';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import type { CbCall } from './cbExtras';
import { dfiR, type DfiArgs, type DfiResult } from './dfi';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Ix = 'srmr' | 'rmsea' | 'cfi';
const INDICES: Ix[] = ['srmr', 'rmsea', 'cfi'];
type CellKey = 'cor_balanced' | 'mis_balanced' | 'cor_skewed' | 'mis_skewed';
const CELLS: CellKey[] = ['cor_balanced', 'mis_balanced', 'cor_skewed', 'mis_skewed'];

/** The OSF Likert DFI cutoffs (Level 1) per cell, 200 replications: mean, SD, range. */
const OSF: Record<CellKey, Record<Ix, { mean: number; sd: number; min: number; max: number }>> = {
  cor_balanced: {
    srmr: { mean: 0.0435, sd: 0.0037, min: 0.034, max: 0.053 },
    rmsea: { mean: 0.0596, sd: 0.0075, min: 0.042, max: 0.079 },
    cfi: { mean: 0.961, sd: 0.0088, min: 0.938, max: 0.981 },
  },
  mis_balanced: {
    srmr: { mean: 0.0402, sd: 0.003, min: 0.034, max: 0.05 },
    rmsea: { mean: 0.056, sd: 0.0066, min: 0.037, max: 0.073 },
    cfi: { mean: 0.9666, sd: 0.0072, min: 0.946, max: 0.983 },
  },
  cor_skewed: {
    srmr: { mean: 0.0424, sd: 0.0022, min: 0.039, max: 0.052 },
    rmsea: { mean: 0.0474, sd: 0.0065, min: 0.037, max: 0.072 },
    cfi: { mean: 0.9649, sd: 0.0067, min: 0.934, max: 0.975 },
  },
  mis_skewed: {
    srmr: { mean: 0.0414, sd: 0.002, min: 0.039, max: 0.05 },
    rmsea: { mean: 0.0469, sd: 0.0063, min: 0.037, max: 0.066 },
    cfi: { mean: 0.9667, sd: 0.0062, min: 0.944, max: 0.976 },
  },
};
const OSF_REPLICATIONS = 200;

const ITEMS = Array.from({ length: 12 }, (_, i) => `I${i + 1}`);
const LOADINGS = [0.6, 0.7, 0.8, 0.9];

/** The population correlations of the twelve latent responses of the correct model (no methods factors). */
function population(): Mat {
  const factor = (i: number) => Math.floor(i / 4);
  const lam = (i: number) => LOADINGS[i % 4];
  return ITEMS.map((_, i) =>
    ITEMS.map((_, j) => {
      if (i === j) return 1;
      const phi = factor(i) === factor(j) ? 1 : 0.5;
      return lam(i) * phi * lam(j);
    }),
  );
}

/** One replication of the correct balanced cell: normal responses cut into five categories (codes 1..5). */
function replication(seed: number): Dataset {
  const n = 400;
  const L = cholesky(population())!;
  const cuts: number[] = [];
  let cum = 0;
  for (const p of [0.1, 0.2, 0.4, 0.2]) {
    cum += p;
    cuts.push(qnorm(cum));
  }
  const rnd = normalRng(seed);
  const cols = ITEMS.map(() => new Float64Array(n));
  for (let r = 0; r < n; r++) {
    const e = ITEMS.map(() => rnd());
    ITEMS.forEach((_, i) => {
      let z = 0;
      for (let k = 0; k <= i; k++) z += L[i][k] * e[k];
      cols[i][r] = 1 + cuts.filter((c) => c < z).length;
    });
  }
  return { names: ITEMS, cols };
}

const spec: ModelSpec = {
  constructs: [0, 1, 2].map((f) => ({
    name: `F${f + 1}`,
    type: 'factor' as const,
    mode: 'A' as const,
    indicators: ITEMS.slice(4 * f, 4 * f + 4),
  })),
  paths: [],
};
const call: CbCall = {
  data: replication(2024),
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
};
const args: DfiArgs = {
  fn: 'likertHB',
  reps: 250,
  estimator: '',
  scale: 'normal',
  mad: [],
  rule: 'package',
};

const COLUMN: Record<Ix, string> = { srmr: 'SRMR', rmsea: 'RMSEA', cfi: 'CFI' };
const level1 = (r: DfiResult, ix: Ix) => {
  const t = r.cutoffs!;
  return Number(t.cells[t.rows.indexOf('Level-1')]?.[t.columns.indexOf(COLUMN[ix])]);
};

const CITATION = {
  label:
    'McNeish, D. (2024). Dynamic fit index cutoffs for factor analysis with Likert, ordinal, or binary responses. Psychological Methods: Simulation 1, the per-replication Likert DFI cutoffs on OSF (https://osf.io/8bt2m/)',
  url: 'https://dx.doi.org/10.1037/met0000683',
};

describe('McNeish (2024): the card’s likertHB on a replication of Simulation 1', () => {
  beforeEach(() => cite(CITATION));

  // Cutoffs are printed to three decimals: half a unit of the last digit either side of the OSF range.
  const ROUNDED = 0.0005;

  it('correct model, balanced, N 400: the Level-1 cutoffs lie in the paper’s per-replication range', async () => {
    const r = await dfiR(call, args);
    expect(r.fn).toBe('likertHB');
    expect(r.n).toBe(400);
    expect(r.warnings).toEqual([]);
    for (const ix of INDICES) {
      const v = level1(r, ix);
      const o = OSF.cor_balanced[ix];
      expect(Number.isFinite(v), `${ix} has a Level-1 cutoff`).toBe(true);
      expect(v, `${ix} ≥ ${o.min}`).toBeGreaterThanOrEqual(o.min - ROUNDED);
      expect(v, `${ix} ≤ ${o.max}`).toBeLessThanOrEqual(o.max + ROUNDED);
    }
  }, 3_600_000);
});

interface Rerun {
  cells: Record<
    CellKey,
    { replications: number; errors: number } & Record<Ix, { mean: number; sd: number }>
  >;
}
const rerun = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'mcneish2024-rerun.json'), 'utf8'),
) as Rerun;

describe('McNeish (2024): the rerun of the four N = 400 cells with the card’s steps', () => {
  beforeEach(() => cite(CITATION));

  it('every replication ran', () => {
    for (const k of CELLS) {
      expect(rerun.cells[k].replications, k).toBe(60);
      expect(rerun.cells[k].errors, k).toBe(0);
    }
  });

  it('the mean Level-1 cutoffs equal the paper’s (OSF) means within three standard errors', () => {
    for (const k of CELLS)
      for (const ix of INDICES) {
        const ours = rerun.cells[k][ix];
        const osf = OSF[k][ix];
        const se = Math.sqrt(
          ours.sd ** 2 / rerun.cells[k].replications + osf.sd ** 2 / OSF_REPLICATIONS,
        );
        near(`${k} mean ${ix} cutoff`, ours.mean, osf.mean, 3 * se, { monteCarlo: true });
      }
  });
});
