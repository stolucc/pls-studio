// The NCA power analysis card (R/nca.R, ps_nca_power) against the NCA package's nca_power and Dul (2027),
// Necessary Condition Analysis (NCA): Principles and Application, Chapman & Hall/CRC (online version 2.0.1),
// "Advanced functions": set.seed(123); nca_power(n = 50, effect = 0.2) gives power 0.98.
//
// The reference (scripts/validation/nca-power.R → src/engine/__fixtures__/nca/power.json) holds that case and a
// grid (two sample sizes, two effect sizes, two slopes, all three ceilings; set.seed(7), 30 samples of 100
// permutations) from NCA 5.0.2 and 5.1.0, which agree. The card draws the same samples and the same permutations,
// so each power is the package's exactly, with one difference: a permutation can leave the ceiling zone unchanged,
// so its effect size is the observed one, and NCA's floating-point sums can put it just below, uncounted; the card
// counts it. The reference recomputes each sample's p from NCA's own permuted effect sizes, with NCA's comparison
// ("strict": nca_power's power) and with the ties counted ("tieAware": the card's). Here that changes two C-LP
// cells (n 20, effect 0.1) by one sample of 30.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/ncaPower (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { near, same } from '../validation/record';
import type { NcaCeiling } from './nca';
import { ncaPowerR } from './ncaPower';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

interface Row {
  n: number;
  effect: number;
  slope: number;
  ceiling: NcaCeiling;
  power: number;
  strict: number;
  tieAware: number;
}
const fixture: {
  results: Record<string, { version: string; book: Row[]; grid: Row[] }>;
} = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'power.json'), 'utf8'),
);
const reference = fixture.results['nca5.1'];

describe('Dul (2027), "Advanced functions": the power analysis by the card', () => {
  it('the book’s power analysis: n = 50, effect size 0.2, slope 1, CE-FDH, power 0.98', async () => {
    const r = await ncaPowerR({
      n: [50],
      effect: [0.2],
      slope: [1],
      ceilings: ['ce_fdh'],
      threshold: 0.05,
      replications: 100,
      permutations: 200,
      seed: 123,
    });
    same('warnings', r.warnings.join(' | '), '');
    same('power', r.rows[0].power.toFixed(2), '0.98');
    // (the ceiling line with slope 1 whose empty zone is 0.2: Y = 0.3675 + X, NCA's p_intercept)
    near('intercept', r.rows[0].intercept!, 1 - Math.sqrt(0.4), 1e-12);
    near('power, as NCA', r.rows[0].power, reference.book[0].tieAware, 1e-12);
  }, 900_000);
});

describe('the NCA power analysis card equals NCA’s nca_power', () => {
  for (const slope of [1, 2]) {
    it(`sample sizes 20 and 40, effect sizes 0.1 and 0.3, slope ${slope}, three ceilings`, async () => {
      const r = await ncaPowerR({
        n: [20, 40],
        effect: [0.1, 0.3],
        slope: [slope],
        ceilings: ['ce_fdh', 'cr_fdh', 'c_lp'],
        threshold: 0.05,
        replications: 30,
        permutations: 100,
        seed: 7,
      });
      same('warnings', r.warnings.join(' | '), '');
      const want = reference.grid.filter((k) => k.slope === slope);
      same('combinations', r.rows.length, want.length);
      for (const w of want) {
        const k = r.rows.find(
          (x) => x.ceiling === w.ceiling && x.n === w.n && x.effect === w.effect,
        )!;
        // (the recount with NCA's comparison is nca_power's power: the same samples and permutations)
        near(`NCA recount (${w.ceiling}, n ${w.n}, effect ${w.effect})`, w.strict, w.power, 1e-12);
        near(`power (${w.ceiling}, n ${w.n}, effect ${w.effect})`, k.power, w.tieAware, 1e-12);
      }
    }, 1_800_000);
  }
});
