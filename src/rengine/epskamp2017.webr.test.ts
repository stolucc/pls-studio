// Epskamp, S. (2017). Network Psychometrics (doctoral dissertation, University of Amsterdam), section 2.5,
// "Methods" of the simulation study (p. 25): the true network of Fig. 2.6 is the unregularised partial-correlation
// network of the 25 items of psych's bfi data (2,800 people), from the sample variance-covariance matrix, with all
// absolute edge weights below 0.05 set to zero: "125 out of 300 possible edges were nonzero (41.6%)". The network
// card's partial-correlation network on Pearson correlations (pairwise deletion, its default and bootnet's) must
// give the same count. Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, same } from '../validation/record';
import { rCall } from './bridge';
import { networkR, type NetworkInput } from './network';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

async function bfi(): Promise<Dataset> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'psych', name: 'bfi', na: [] },
    'psych',
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}

// the 25 personality items (A1 ... O5); gender, education and age are left out
const ITEMS = ['A', 'C', 'E', 'N', 'O'].flatMap((t) => [1, 2, 3, 4, 5].map((k) => `${t}${k}`));

const input: NetworkInput = {
  vars: ITEMS,
  estimator: 'pcor',
  corMethod: 'cor',
  missing: 'pairwise',
  gamma: 0.5,
  boot: { samples: 0, seed: 1 },
};

/** Edges with an absolute weight of at least 0.05, each pair once. */
function strongEdges(weights: number[][]): number {
  let count = 0;
  for (let a = 0; a < weights.length; a += 1) {
    for (let b = a + 1; b < weights.length; b += 1) {
      if (Math.abs(weights[a][b]) >= 0.05) count += 1;
    }
  }
  return count;
}

describe('Epskamp (2017), section 2.5: the BFI partial-correlation network', () => {
  beforeEach(() =>
    cite({
      label:
        'Epskamp, S. (2017). Network Psychometrics. Doctoral dissertation, University of Amsterdam: section 2.5 (p. 25), the bfi partial-correlation network of Fig. 2.6, 125 of 300 edges at or above 0.05',
      url: 'https://hdl.handle.net/11245.1/a76273c6-6abc-4cc7-a2e9-3b5f1ae3c29e',
    }),
  );

  it('the Pearson partial-correlation network has 125 of 300 edges at or above 0.05', async () => {
    const data = await bfi();
    const r = await networkR(data, input);
    expect(r.names).toEqual(ITEMS);
    same('edges with |weight| ≥ 0.05', strongEdges(r.weights), 125);
    same('possible edges', (ITEMS.length * (ITEMS.length - 1)) / 2, 300);
    // the count depends on the missing-data handling: listwise deletion (2,436 complete cases) gives 118
    const listwise = await networkR(data, { ...input, missing: 'listwise' });
    expect(listwise.nComplete).toBe(2436);
    expect(strongEdges(listwise.weights)).toBe(118);
  }, 600_000);
});
