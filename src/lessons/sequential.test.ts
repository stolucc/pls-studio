// The group sequential designs of inference lesson 9 against rpact 5.0.0 (getDesignGroupSequential,
// getDesignCharacteristics, getSampleSizeMeans, getAnalysisResults) and mvtnorm.

import { describe, expect, it } from 'vitest';
import { tTestSampleSizeExact } from './inference';
import {
  characteristics,
  combineStages,
  equalRates,
  futilityDesign,
  sequentialDesign,
  stopProbabilities,
} from './sequential';

describe('group sequential boundaries', () => {
  it('gives rpact’s critical values for the classical corrections', () => {
    const crit = (design: 'P' | 'OF' | 'HP' | 'WT', K: number) =>
      sequentialDesign({ design, rates: equalRates(K) }).critical;
    // two looks, Pocock: 2.178272, two-sided level 0.02938579 at each
    expect(crit('P', 2)[0]).toBeCloseTo(2.178272089, 6);
    expect(sequentialDesign({ design: 'P', rates: equalRates(2) }).levels[1]).toBeCloseTo(
      0.02938578586,
      7,
    );
    // three looks
    const of = crit('OF', 3);
    expect(of[0]).toBeCloseTo(3.471091442, 6);
    expect(of[2]).toBeCloseTo(2.004035579, 6);
    expect(crit('P', 3)[1]).toBeCloseTo(2.289478061, 6);
    expect(crit('HP', 3)).toEqual([3, 3, expect.closeTo(1.975097601, 6)]);
    expect(crit('WT', 3)[0]).toBeCloseTo(2.741136491, 6);
    expect(crit('WT', 3)[2]).toBeCloseTo(2.082813325, 6);
    // five looks: Pocock 2.41318 (rpact 2.4131803; mvtnorm puts alpha at 2.4131762 closer to .05)
    expect(crit('P', 5)[0]).toBeCloseTo(2.41318, 5);
    expect(crit('OF', 5)[4]).toBeCloseTo(2.0400732, 6);
  });

  it('spends alpha as rpact’s Lan–DeMets functions, and updates the boundaries', () => {
    // default one-sided 0.025, five looks: asP 2.4379767 … 2.3859997, asOF 4.8768849 … 2.0310321
    const asP = sequentialDesign({ design: 'asP', rates: equalRates(5), alpha: 0.025, sided: 1 });
    expect(asP.critical[0]).toBeCloseTo(2.4379767, 6);
    expect(asP.critical[4]).toBeCloseTo(2.3859997, 5);
    expect(asP.alphaSpent[1]).toBeCloseTo(0.013078429, 8);
    const asOF = sequentialDesign({ design: 'asOF', rates: equalRates(5), alpha: 0.025, sided: 1 });
    expect(asOF.critical[0]).toBeCloseTo(4.8768849, 6);
    expect(asOF.critical[4]).toBeCloseTo(2.0310321, 5);
    // three looks, two-sided .05: 0.0226, 0.0217, 0.0217
    const three = sequentialDesign({ design: 'asP', rates: equalRates(3) }).levels;
    expect(three[0]).toBeCloseTo(0.02264162126, 8);
    expect(three[2]).toBeCloseTo(0.02167940659, 7);
    // the first look at 76 of 198: 0.0253, 0.0204, 0.0216, spent 0.0253 and 0.0382
    const late = sequentialDesign({ design: 'asP', rates: [76 / 198, 2 / 3, 1] });
    expect(late.levels[0]).toBeCloseTo(0.0253270987, 8);
    expect(late.levels[1]).toBeCloseTo(0.02043978082, 7);
    expect(late.levels[2]).toBeCloseTo(0.02164754973, 7);
    expect(late.alphaSpent[1]).toBeCloseTo(0.03816912605, 7);
    // 206 instead of 198 collected: the last look's alpha becomes 0.02096654 (rendered output; the text says 0.0208)
    const over = sequentialDesign({
      design: 'asUser',
      rates: [76 / 206, 132 / 206, 1],
      userSpending: [0.0253, 0.0382, 0.05],
    });
    expect(over.levels[2]).toBeCloseTo(0.02096653775, 7);
  });

  it('inflates alpha without correction as Armitage et al. found', () => {
    const overall = (K: number) => {
      const r = equalRates(K);
      const c = r.map(() => 1.959964);
      const p = stopProbabilities(
        r,
        c,
        c.map((v) => -v),
        0,
      );
      return p.upper.reduce((a, b) => a + b, 0) + p.lower.reduce((a, b) => a + b, 0);
    };
    expect(overall(5)).toBeCloseTo(0.142, 3);
    expect(overall(100)).toBeCloseTo(0.374, 3);
  });
});

describe('sample size and power of sequential designs', () => {
  it('gives rpact’s inflation factors, sample sizes and expected sample sizes', () => {
    // fixed design, d = .5, 90%: 85.03 per group (pwr)
    const fixed90 = tTestSampleSizeExact(0.5, 0.9);
    expect(fixed90).toBeCloseTo(85.0313, 3);
    // two looks, Pocock-like: inflation 1.1110466, 47.24 and 94.47 per group, 0.602 reject at look 1, E[N|H1] 132.06
    const asP = characteristics(sequentialDesign({ design: 'asP', rates: equalRates(2) }), 0.9);
    expect(asP.inflation).toBeCloseTo(1.11105, 4);
    expect(asP.inflation * fixed90).toBeCloseTo(94.4738, 2);
    expect(asP.reject[0]).toBeCloseTo(0.6021876543, 5);
    expect(2 * fixed90 * asP.expectedH1).toBeCloseTo(132.0563, 1);
    // O'Brien–Fleming-like: 85.32 per group (172 in total, as without the look), E[N|H1] 149.10
    const asOF = characteristics(sequentialDesign({ design: 'asOF', rates: equalRates(2) }), 0.9);
    expect(asOF.inflation * fixed90).toBeCloseTo(85.32194593, 2);
    expect(2 * fixed90 * asOF.expectedH1).toBeCloseTo(149.098277, 1);
    // Q7–Q11: five looks, 80% power: Pocock 156.68 in total (inflation 1.2286, E[N|H1] 101.9), fixed 127.53, OF 1.0284
    const fixed80 = tTestSampleSizeExact(0.5, 0.8);
    expect(2 * fixed80).toBeCloseTo(127.5315684, 3);
    const p5 = characteristics(sequentialDesign({ design: 'P', rates: equalRates(5) }), 0.8);
    // rpact 1.2285926 from its coarser integration; mvtnorm-exact boundaries give 1.22837
    expect(p5.inflation).toBeCloseTo(1.2284, 4);
    expect(2 * fixed80 * p5.inflation).toBeCloseTo(156.68, 0);
    expect(2 * fixed80 * p5.expectedH1).toBeCloseTo(101.9, 1);
    const of5 = characteristics(sequentialDesign({ design: 'OF', rates: equalRates(5) }), 0.8);
    expect(of5.inflation).toBeCloseTo(1.028410969, 5);
  });

  it('gives rpact’s beta-spending futility bounds (Q13)', () => {
    // asOF / bsOF, one-sided, alpha = beta = .05, three looks: critical 3.2001, 2.1408, 1.6948; futility −1.2564, 0.6079
    const f = futilityDesign(equalRates(3), 0.05, 0.05);
    expect(f.critical[0]).toBeCloseTo(3.200102, 5);
    expect(f.critical[2]).toBeCloseTo(1.694812, 5);
    expect(f.futility[0]).toBeCloseTo(-1.25644082, 5);
    expect(f.futility[1]).toBeCloseTo(0.60794357, 5);
    expect(f.inflation).toBeCloseTo(1.047243944, 5);
  });

  it('combines the stages of the reported example as rpact does', () => {
    const c = combineStages([
      { n1: 48, n2: 48, m1: 1.12, m2: 1.03, sd1: 0.98, sd2: 1.06 },
      { n1: 47, n2: 47, m1: 1.51, m2: 1.01, sd1: 1.03, sd2: 0.96 },
    ]);
    // overall effect 0.2928, t = 1.9931765, one-sided p 0.02384 (two-sided 0.0477 > 0.0277: H0 not rejected)
    expect(c.diff).toBeCloseTo(0.29284211, 7);
    expect(c.t).toBeCloseTo(1.9931765, 6);
    expect(c.p).toBeCloseTo(0.023844, 5);
  });
});
