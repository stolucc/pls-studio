// Geiser, C. (2013), Data analysis with Mplus (Guilford), companion materials, chapter 3: the three-factor CFA of
// the six KFT ability subtests (Figure 3.8; KFT.dat, missing -99, listwise deletion: N = 455), ML, OUTPUT TECH4.
// The card's implied latent moments (Mplus TECH4) and fit reproduce the printed output (Mplus 6.1): chi-squared 7.093
// on 6 df, the latent covariance matrix (10.424; 5.247, 4.659; 11.088, 7.123, 14.953) and correlations (.753, .888,
// .853), with the latent means 0. Two covariances differ from lavaan's optimum by .001 (Mplus's convergence; see below). The data come with the book without a licence, so they are read from
// .cache/geiser2013/KFT.dat and the test is skipped without them.
// Run with npm run test:webr.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { ModelSpec } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const FILE = join(DATA_CACHE, 'geiser2013', 'KFT.dat');
const NAMES = ['kft_v1', 'kft_v3', 'kft_q1', 'kft_q3', 'kft_n1', 'kft_n3'];

function readKft() {
  const rows = readFileSync(FILE, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.split(/\s+/).map((v) => (v === '-99' ? '' : v)));
  const csv = [NAMES.join(','), ...rows.map((r) => r.join(','))].join('\n');
  return parseCsv(csv).dataset;
}

describe.skipIf(!existsSync(FILE))(
  'Geiser (2013), chapter 3: three-factor CFA of the KFT subtests, TECH4',
  () => {
    beforeAll(startTestRuntime);
    afterAll(stopTestRuntime);
    beforeEach(() =>
      cite({
        label:
          'Geiser, C. (2013). Data analysis with Mplus. Guilford Press: companion materials, chapter 3, 2_cfa_3_factors.out (KFT data, N = 455, Mplus 6.1, OUTPUT TECH4)',
        url: 'https://www.guilford.com/geiser-materials',
      }),
    );

    it('chi-squared 7.093 on 6 df; latent covariances, correlations and means as printed by TECH4', async () => {
      const data = readKft();
      const f = (name: string, indicators: string[]) => ({
        name,
        type: 'factor' as const,
        mode: 'A' as const,
        indicators,
      });
      const spec: ModelSpec = {
        constructs: [
          f('KFT_V', ['kft_v1', 'kft_v3']),
          f('KFT_Q', ['kft_q1', 'kft_q3']),
          f('KFT_N', ['kft_n1', 'kft_n3']),
        ],
        paths: [],
        covariances: [
          { a: 'KFT_V', b: 'KFT_Q', kind: 'construct' },
          { a: 'KFT_V', b: 'KFT_N', kind: 'construct' },
          { a: 'KFT_Q', b: 'KFT_N', kind: 'construct' },
        ],
      };
      const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
      expect(r.n).toBe(455);
      near('χ²', r.fit.chisq, 7.093, 0.0006);
      expect(r.fit.df).toBe(6);
      const t = r.tech4!;
      // Mplus's default convergence criterion leaves two covariances a unit in the third decimal from the optimum
      // (printed 5.247 and 7.123; lavaan, also with a tighter tolerance, 5.2463 and 7.1221), with the same chi-squared.
      const COV_TOL = 0.0015;
      expect(t.names).toEqual(['KFT_V', 'KFT_Q', 'KFT_N']);
      const cov = [
        [10.424, 5.247, 11.088],
        [5.247, 4.659, 7.123],
        [11.088, 7.123, 14.953],
      ];
      const cor = [
        [1, 0.753, 0.888],
        [0.753, 1, 0.853],
        [0.888, 0.853, 1],
      ];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          near(`latent covariance ${t.names[i]}, ${t.names[j]}`, t.cov[i][j], cov[i][j], COV_TOL);
          near(`latent correlation ${t.names[i]}, ${t.names[j]}`, t.cor[i][j], cor[i][j], 0.0006);
        }
      if (t.mean) t.mean.forEach((m, i) => near(`latent mean ${t.names[i]}`, m, 0, 1e-9));
    }, 600_000);
  },
);
