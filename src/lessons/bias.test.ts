// The bias-detection methods of inference lesson 11 against R: metafor's PET-PEESE and trimfill on Lakens's
// seed-5 biased literature (100 studies, 96 significant) and his seed-27988 test-yourself set, prop.test's interval for the observed discovery rate, and
// the p-curve Stouffer tests as the p-curve app (4.06) computes them (dmetar's port of its code, run in R), and
// statcheck's rounding rule.

import { describe, expect, it } from 'vitest';
import {
  allSignificant,
  discoveryRate,
  grim,
  pCurve,
  pCurveBins,
  petPeese,
  simulateLiterature,
  statcheck,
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

  it('p-curve Stouffer tests match the p-curve app', () => {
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
    // the app's flatness test uses the two-sided (F) power of 33%
    expect(pc.flatZ).toBeCloseTo(0.3502566579, 5);
    expect(pc.flatP).toBeCloseTo(0.6369269552, 5);
  });

  it('a biased null literature has a flat p-curve, a powered one a right-skewed curve', () => {
    const { studies: nullLit, missing } = simulateLiterature(100, 0, 0.96, 3);
    expect(missing).toBe(0);
    expect(nullLit.filter((s) => s.p < 0.05 && s.t > 0)).toHaveLength(96);
    expect(nullLit.slice(96).every((s) => s.p >= 0.05)).toBe(true);
    const flat = pCurve(nullLit);
    expect(flat.rightP).toBeGreaterThan(0.05);
    expect(flat.flatP).toBeLessThan(0.001);
    const real = pCurve(simulateLiterature(100, 0.5, 1, 4).studies);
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
    // Lakens's screenshot of the app: Z = −2.24, p = .0124
    expect(pc.flatZ).toBeCloseTo(-2.2444913739, 5);
    expect(pc.flatP).toBeCloseTo(0.0124004017, 6);
    const bins = pCurveBins(tests);
    expect(bins.observed).toEqual([10, 30, 0, 40, 20]);
    // the app's prop33 line, computed in R with pf/qf
    [43.64216, 19.68997, 14.6082, 11.90405, 10.15563].forEach((v, i) =>
      expect(bins.power33[i]).toBeCloseTo(v, 4),
    );
  });

  it('the seed-5 literature: p-curve as the app computes it on Lakens’s current script', () => {
    // his chunk re-run with set.seed(5), t-values passed to the app's formulas: 96 significant, 51 below .025
    const pc = pCurve(testsFromEffects(SEED5));
    expect(pc.k).toBe(96);
    expect(pc.rightZ).toBeCloseTo(-0.3095349, 5);
    expect(pc.rightP).toBeCloseTo(0.3784573, 5);
    expect(pc.flatZ).toBeCloseTo(-5.241488, 4);
  });

  it('reports studies that cannot be drawn instead of dropping them silently', () => {
    // d = 0.8 with at least 20 per group: non-significant results are practically impossible
    const lit = simulateLiterature(20, 0.8, 0.05, 1);
    expect(lit.studies.length + lit.missing).toBe(20);
    expect(lit.missing).toBeGreaterThan(0);
    expect(lit.studies.filter((s) => s.p < 0.05)).toHaveLength(1);
  });

  it('statcheck allows for the rounding of t, as statcheck does', () => {
    // t(10) = 2.20 covers t in [2.195, 2.205]: p from 0.051999 to 0.052887 (R), so .053 is a correct report
    const ok = statcheck(2.2, 10, 0.053, 2, 3);
    expect(ok.range[0]).toBeCloseTo(0.051999, 6);
    expect(ok.range[1]).toBeCloseTo(0.052887, 6);
    expect(ok.consistent).toBe(true);
    expect(statcheck(2.2, 10, 0.054, 2, 3).consistent).toBe(false);
    // t(28) = 2.20: p from 0.0358 to 0.0366, so ".03" is wrong and ".04" right
    expect(statcheck(2.2, 28, 0.03, 2, 2).consistent).toBe(false);
    expect(statcheck(2.2, 28, 0.04, 2, 2).consistent).toBe(true);
    // t(40) = 2.02: p from 0.0496 to 0.0507; ".04" is inconsistent but some t in the range is significant
    const near = statcheck(2.02, 40, 0.04, 2, 2);
    expect(near.consistent).toBe(false);
    expect(near.decisionError).toBe(false);
    // t(30) = 2.05: every p in the range is below .05, so a reported .06 is a decision error
    expect(statcheck(2.05, 30, 0.06, 2, 2).decisionError).toBe(true);
  });

  it('refuses a discovery rate of no studies', () => {
    expect(() => discoveryRate(0, 0)).toThrow(RangeError);
    expect(() => discoveryRate(5, 4)).toThrow(RangeError);
  });

  it('trim-and-fill reports convergence', () => {
    expect(trimFill(SEED5).converged).toBe(true);
    expect(trimFill(Q2).converged).toBe(true);
  });
});
