// The bias-detection methods of inference lesson 11 against R: metafor's PET-PEESE and trimfill on Lakens's
// seed-5 biased literature (100 studies, 96 significant) and his seed-27988 test-yourself set, prop.test's interval for the observed discovery rate, and
// the p-curve Stouffer tests computed with pt and uniroot.

import { describe, expect, it } from 'vitest';
import {
  allSignificant,
  discoveryRate,
  grim,
  pCurve,
  pCurveBins,
  petPeese,
  simulateLiterature,
  testsFromEffects,
  trimFill,
} from './bias';
import { LAKENS_Q2, LAKENS_SEED5 } from './bias-data';
import { tTestP } from '../engine/stats';
import { rma } from './meta';

const SEED5 = LAKENS_SEED5.yi.map((yi, i) => ({ yi, vi: LAKENS_SEED5.vi[i] }));
const Q2 = LAKENS_Q2.yi.map((yi, i) => ({ yi, vi: LAKENS_Q2.vi[i] }));

// his set.seed(27988) studies as t.test printed them
const Q2_T = [
  2.01052099890447, 2.14145871998979, 2.1480452869576, 2.2405357444919, 2.57813466663319,
  2.37975481626769, 2.00152561874051, 2.43945202164295, 2.12222893728806, 2.84820392896244,
];
const Q2_DF = [182, 136, 154, 40, 274, 166, 218, 92, 88, 374];

describe('bias detection', () => {
  it('GRIM accepts only means that n whole numbers can produce', () => {
    // 20 answers: means move in steps of 0.05
    expect(grim(18.05, 20, 2)).toBe(true);
    expect(grim(18.08, 20, 2)).toBe(false);
    // 15 answers on 2 items: steps of 1/30
    expect(grim(3.47, 15, 2, 2)).toBe(true);
    expect(grim(3.48, 15, 2, 2)).toBe(false);
  });

  it('the chance that all of k studies are significant', () => {
    expect(allSignificant(0.5, 5)).toBeCloseTo(0.03125, 12);
  });

  it('PET-PEESE matches metafor on the biased literature', () => {
    expect(rma(SEED5, 'REML').b[0]).toBeCloseTo(0.2666638426, 6);
    const pp = petPeese(SEED5);
    expect(pp.pet.b).toBeCloseTo(0.0033869584, 9);
    expect(pp.pet.slope).toBeCloseTo(2.2336441458, 8);
    expect(pp.pet.ci[0]).toBeCloseTo(-0.0808795244, 9);
    expect(pp.pet.ci[1]).toBeCloseTo(0.0876534411, 9);
    expect(pp.peese.b).toBeCloseTo(0.1569946762, 9);
    expect(pp.peese.slope).toBeCloseTo(7.247623734, 7);
  });

  it('trim-and-fill matches metafor', () => {
    const tf = trimFill(SEED5);
    expect(tf.side).toBe('left');
    expect(tf.k0).toBe(37);
    expect(tf.filled).toHaveLength(37);
    expect(tf.b).toBeCloseTo(0.229548228, 6);
    expect(tf.se).toBeCloseTo(0.0112749098, 6);
  });

  it('the observed discovery rate has the prop.test interval', () => {
    const a = discoveryRate(96, 100);
    expect(a.odr).toBe(0.96);
    expect(a.ci[0]).toBeCloseTo(0.8948884804, 9);
    expect(a.ci[1]).toBeCloseTo(0.9871091338, 9);
    expect(discoveryRate(10, 10).ci[0]).toBeCloseTo(0.6554627817, 9);
    expect(discoveryRate(10, 10).ci[1]).toBe(1);
    expect(discoveryRate(3, 10).ci[0]).toBeCloseTo(0.0809478242, 9);
    expect(discoveryRate(3, 10).ci[1]).toBeCloseTo(0.6463292765, 9);
  });

  it('p-curve Stouffer tests match the computation in R', () => {
    const tests = [
      { t: 2.3, df: 38 },
      { t: 3.1, df: 58 },
      { t: 2.05, df: 98 },
      { t: 4.2, df: 48 },
      { t: 2.6, df: 78 },
      { t: 1.5, df: 40 },
    ];
    const pc = pCurve(tests);
    expect(pc.k).toBe(5);
    expect(pc.rightZ).toBeCloseTo(-1.7744075392, 6);
    expect(pc.rightP).toBeCloseTo(0.0379978818, 6);
    expect(pc.flatZ).toBeCloseTo(0.3482013198, 5);
    expect(pc.flatP).toBeCloseTo(0.6361555017, 5);
  });

  it('a biased null literature has a flat p-curve, a powered one a right-skewed curve', () => {
    const nullLit = simulateLiterature(100, 0, 0.96, 3);
    expect(nullLit.filter((s) => s.p < 0.05 && s.t > 0)).toHaveLength(96);
    expect(nullLit.slice(96).every((s) => s.p >= 0.05)).toBe(true);
    const flat = pCurve(nullLit);
    expect(flat.rightP).toBeGreaterThan(0.05);
    expect(flat.flatP).toBeLessThan(0.001);
    const real = pCurve(simulateLiterature(100, 0.5, 1, 4));
    expect(real.rightP).toBeLessThan(0.001);
  });

  it('recovers the t-tests from the effect sizes', () => {
    const tests = testsFromEffects(Q2);
    tests.forEach((s, i) => {
      expect(s.df).toBe(Q2_DF[i]);
      expect(s.t).toBeCloseTo(Q2_T[i], 6);
    });
    // seed 5: his first and last p-values
    const five = testsFromEffects(SEED5);
    expect(tTestP(five[0].t, five[0].df)).toBeCloseTo(0.02143184851, 7);
    expect(tTestP(five[99].t, five[99].df)).toBeCloseTo(0.7307418839, 6);
  });

  it('the test-yourself set: meta-analysis, PET-PEESE, trim-and-fill and p-curve as in R', () => {
    const re = rma(Q2, 'REML');
    expect(re.b[0]).toBeCloseTo(0.3372682385, 6);
    expect(re.ci[0][0]).toBeCloseTo(0.2427024395, 6);
    const pp = petPeese(Q2);
    expect(pp.pet.b).toBeCloseTo(0.0840415233, 8);
    expect(pp.pet.ci[0]).toBeCloseTo(-0.2652711622, 8);
    expect(pp.pet.ci[1]).toBeCloseTo(0.4333542089, 8);
    expect(pp.peese.b).toBeCloseTo(0.2272531565, 8);
    const tf = trimFill(Q2);
    expect(tf.k0).toBe(3);
    expect(tf.side).toBe('left');
    expect(tf.b).toBeCloseTo(0.31216777808946, 5);
    const tests = Q2_T.map((t, i) => ({ t, df: Q2_DF[i] }));
    const pc = pCurve(tests);
    expect(pc.rightZ).toBeCloseTo(0.5622101719, 6);
    expect(pc.rightP).toBeCloseTo(0.7130135841, 6);
    expect(pc.flatZ).toBeCloseTo(-2.2476935991, 5);
    expect(pc.flatP).toBeCloseTo(0.0122978672, 5);
    const bins = pCurveBins(tests);
    expect(bins.observed).toEqual([10, 30, 0, 40, 20]);
    [43.68134055, 19.69079311, 14.60016705, 11.89030649, 10.13739279].forEach((v, i) =>
      expect(bins.power33[i]).toBeCloseTo(v, 5),
    );
  });
});
