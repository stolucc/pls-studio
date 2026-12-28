// Fried, Eidhof, Palic, Costantini, Huisman-van Dijk, Bockting, Engelhard, Armour, Nielsen & Karstoft (2018),
// Replicability and generalizability of posttraumatic stress disorder (PTSD) networks: A cross-cultural
// multisite study of PTSD symptoms in four trauma patient samples, Clinical Psychological Science 6(3), 335–351.
// The four samples' raw data cannot be shared; the supplementary material gives their polychoric correlation
// matrices (data_cormatrices.RData) and the networks the authors estimated (networks_individual.RData:
// bootnet 1.0.0's EBICglasso, qgraph 1.4.3; Supplementary Figure S1). Their analysis.R, section 11, re-estimates
// each network from its correlation matrix and N (526, 365, 926, 965). The matrices are not openly licensed:
// they are read from .cache/fried2018/fried2018.json (written from the supplement's .RData files), and the
// test is skipped without it.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { near } from '../validation/record';
import { networkR } from './network';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'fried2018', 'fried2018.json');

interface Supplement {
  names: string[];
  n: number[];
  cor: number[][][];
  published: number[][][];
}

describe('Fried et al. (2018): the four PTSD networks from their correlation matrices', () => {
  it.skipIf(!existsSync(FILE)).each([1, 2, 3, 4])(
    'dataset %i: the EBICglasso network equals the published one, edge for edge',
    async (k) => {
      const sup = JSON.parse(readFileSync(FILE, 'utf8')) as Supplement;
      const i = k - 1;
      const data: Dataset = {
        names: sup.names,
        cols: [],
        moments: { S: sup.cor[i], n: sup.n[i] },
      };
      const r = await networkR(data, {
        vars: sup.names,
        estimator: 'EBICglasso',
        corMethod: 'cor_auto',
        missing: 'pairwise',
        gamma: 0.5,
        boot: { samples: 0, seed: 1 },
      });
      expect(r.matrix).toBe(true);
      expect(r.n).toBe(sup.n[i]);
      const want = sup.published[i];
      let edges = 0;
      let published = 0;
      r.weights.forEach((row, a) =>
        row.forEach((w, b) => {
          if (b <= a) return;
          near(`edge ${sup.names[a]}–${sup.names[b]}`, w, want[a][b], 1e-6);
          if (w !== 0) edges += 1;
          if (want[a][b] !== 0) published += 1;
        }),
      );
      // (the same edges are absent: a regularised network's zeros are part of the result)
      expect(edges).toBe(published);
    },
    900_000,
  );
});
