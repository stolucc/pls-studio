// The simulations and numbers of the statistical-inference lessons (inference.ts, inference1.tsx, inference2.tsx)
// against exact values: R's t.test and power.t.test, the critical differences of Lakens's chapter 1, the outcomes of
// his 200 studies, Ioannidis's (2005) PPV with bias, and the Type 1 error of optional stopping with and without
// Pocock's correction (mvtnorm::pmvnorm on the looks' correlated z statistics: 0.0831 for two looks, 0.1416 for five;
// 0.0500, 0.0498, 0.0505 and 0.0494 with Pocock's alphas).

import { describe, expect, it } from 'vitest';
import {
  criticalDifference,
  histogram,
  optionalStopping,
  POCOCK_05,
  shareBelow,
  simulatePValues,
  studyOutcomes,
  tCrit,
} from './inference';
import { FRIENDS, studentT } from './inference1';
import { familywise } from './inference2';

describe('p-values (lesson 1)', () => {
  it('computes Lakens’s friends example as t.test(var.equal = TRUE) does', () => {
    const r = studentT(FRIENDS.daniel, FRIENDS.kyra);
    expect(r.t).toBeCloseTo(2.517544, 5);
    expect(r.df).toBe(18);
    expect(r.p).toBeCloseTo(0.02150833, 7);
  });

  it('gives uniform p-values without an effect', () => {
    const ps = simulatePValues(30, 0, 20000, 7);
    // (binomial SE of a share of 20,000: 0.0015 at 0.05, 0.0035 at 0.5)
    expect(shareBelow(ps, 0.05)).toBeCloseTo(0.05, 2);
    expect(Math.abs(shareBelow(ps, 0.5) - 0.5)).toBeLessThan(0.012);
    const bars = histogram(ps, 20);
    expect(bars.reduce((a, b) => a + b, 0)).toBe(20000);
    for (const b of bars) expect(Math.abs(b - 1000)).toBeLessThan(130);
  });

  it('gives the power of power.t.test as the share below alpha', () => {
    // power.t.test(n = 49, delta = 0.4) = 0.5000442 (Lakens’s 100 vs 130 ms, SD 75); n = 50, delta = 0.5: 0.6968888
    expect(Math.abs(shareBelow(simulatePValues(49, 0.4, 20000, 1), 0.05) - 0.5000442)).toBeLessThan(
      0.012,
    );
    expect(Math.abs(shareBelow(simulatePValues(50, 0.5, 20000, 2), 0.05) - 0.6968888)).toBeLessThan(
      0.012,
    );
    // n = 150, delta = 0.5: 0.9907677 (the lesson’s “99%”)
    expect(
      Math.abs(shareBelow(simulatePValues(150, 0.5, 20000, 3), 0.05) - 0.9907677),
    ).toBeLessThan(0.004);
  });

  it('shows Lindley’s paradox at high power: p between 0.04 and 0.05 rarer than under the null', () => {
    const ps = simulatePValues(150, 0.5, 20000, 4);
    const [, , , , bin] = histogram(ps, 5, 0, 0.05);
    // (under the null 1% fall there: 200 of 20,000; with 99% power about 0.26% (R: noncentral t))
    expect(bin).toBeLessThan(100);
    expect(bin).toBeGreaterThan(20);
  });

  it('gives the critical differences of the chapter', () => {
    // qt(.975, 98) * sqrt(2/50) and so on
    expect(criticalDifference(50, 0.05)).toBeCloseTo(0.3968935, 6);
    expect(criticalDifference(50, 0.01)).toBeCloseTo(0.5253862, 6);
    expect(criticalDifference(50000, 0.05)).toBeCloseTo(0.01239605, 7);
    expect(tCrit(0.05, 18)).toBeCloseTo(2.100922, 5);
  });
});

describe('error control (lesson 2)', () => {
  it('gives Lakens’s 200 studies', () => {
    const o = studyOutcomes(200, 0.5, 0.8, 0.05);
    expect(o).toMatchObject({
      truePositive: 80,
      falsePositive: 5,
      trueNegative: 95,
      falseNegative: 20,
    });
    expect(o.ppv).toBeCloseTo(80 / 85, 12);
    // PPV is one half only when power equals alpha (question 2)
    expect(studyOutcomes(200, 0.5, 0.05, 0.05).ppv).toBeCloseTo(0.5, 12);
    // no true hypotheses: 5% false positives, PPV 0 (question 4)
    expect(studyOutcomes(200, 0, 0.8, 0.05)).toMatchObject({ falsePositive: 10, ppv: 0 });
  });

  it('gives Ioannidis’s PPV with bias', () => {
    // Ioannidis (2005): PPV = ((1 − β)R + uβR) / (R + α − βR + u − uα + uβR), R the odds of a true hypothesis
    for (const [pH1, power, alpha, u] of [
      [0.5, 0.8, 0.05, 0.2],
      [0.1, 0.5, 0.05, 0.3],
      [0.25, 0.2, 0.01, 0.1],
    ]) {
      const R = pH1 / (1 - pH1);
      const b = 1 - power;
      const want = ((1 - b) * R + u * b * R) / (R + alpha - b * R + u - u * alpha + u * b * R);
      expect(studyOutcomes(200, pH1, power, alpha, u).ppv).toBeCloseTo(want, 12);
    }
  });

  it('gives the familywise error of independent tests', () => {
    expect(familywise(3, 0.05)).toBeCloseTo(0.142625, 9);
    expect(familywise(3, 0.05 / 3)).toBeLessThan(0.05);
  });

  it('inflates the Type 1 error by optional stopping, and Pocock’s alphas bring it back', () => {
    const five = optionalStopping(100, 5, 0.05, 20000, 11);
    // (each look on its own: alpha)
    for (const r of five.perLook) expect(Math.abs(r - 0.05)).toBeLessThan(0.006);
    // (z-tests, mvtnorm: 0.1416 and 0.0831; the t-tests are a little more liberal at the first, small looks, which is
    // why the lesson says about 15% and 9%)
    expect(five.overall).toBeGreaterThan(0.1416 - 0.005);
    expect(five.overall).toBeLessThan(0.1416 + 0.012);
    const two = optionalStopping(100, 2, 0.05, 20000, 12);
    expect(two.overall).toBeGreaterThan(0.0831 - 0.005);
    expect(two.overall).toBeLessThan(0.0831 + 0.008);
    for (const k of [2, 3, 4, 5]) {
      const r = optionalStopping(100, k, POCOCK_05[k], 20000, 20 + k);
      expect(Math.abs(r.overall - 0.05), `Pocock, ${k} looks`).toBeLessThan(0.007);
    }
    // the reported p-values pile up below .05: the first bar above the uniform 5%, the next below it
    const bars = histogram(five.reported, 20);
    expect(bars[0]).toBeGreaterThan(2000);
    expect(bars[1]).toBeLessThan(1000);
  });
});
