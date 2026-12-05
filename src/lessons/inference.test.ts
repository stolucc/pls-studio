// The simulations and numbers of the statistical-inference lessons (inference.ts, inference1.tsx, inference2.tsx)
// against exact values: R's t.test and power.t.test, the critical differences of Lakens's chapter 1, the outcomes of
// his 200 studies, Ioannidis's (2005) PPV with bias, and the Type 1 error of optional stopping with and without
// Pocock's correction (mvtnorm::pmvnorm on the looks' correlated z statistics: 0.0831 for two looks, 0.1416 for five;
// 0.0500, 0.0498, 0.0505 and 0.0494 with Pocock's alphas), and the likelihoods of chapter 3 (R's dbinom and dt
// with ncp; Lakens & Etz 2017), and the beta updating of chapter 4 (dbeta, qbeta, binom::binom.bayes), and the effect sizes of chapter 6.

import { describe, expect, it } from 'vitest';
import {
  betaUpdate,
  cohenU3,
  dFromT,
  dToR,
  epsilonPartial,
  etaPartial,
  hedgesJ,
  interactionF,
  numberNeeded,
  omegaPartial,
  overlap,
  rToD,
  simulateEffects,
  superiority,
  criticalDifference,
  dbeta,
  dbinom,
  dtNoncentral,
  mixedResults,
  royall,
  tLikelihood,
  histogram,
  optionalStopping,
  POCOCK_05,
  posteriorProbability,
  qbeta,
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

describe('likelihoods (lesson 3)', () => {
  it('gives the coin likelihoods and ratios of the chapter', () => {
    // dbinom(8, 10, .5), dbinom(8, 10, .8): ratio 6.87
    expect(dbinom(8, 10, 0.5)).toBeCloseTo(0.0439453125, 12);
    expect(dbinom(8, 10, 0.8)).toBeCloseTo(0.301989888, 9);
    expect(dbinom(8, 10, 0.8) / dbinom(8, 10, 0.5)).toBeCloseTo(6.871947674, 7);
    // 4 heads: 37.25 for a fair coin over p = .8
    expect(dbinom(4, 10, 0.5) / dbinom(4, 10, 0.8)).toBeCloseTo(37.25290298, 6);
    // 50 of 100, p = .3 against .8: 803462
    expect(dbinom(50, 100, 0.3) / dbinom(50, 100, 0.8)).toBeCloseTo(803462.4855, 1);
    // 5/10, 50/100, 500/1000: p = .5 against .4
    expect(dbinom(5, 10, 0.5) / dbinom(5, 10, 0.4)).toBeCloseTo(1.22643302, 7);
    expect(dbinom(50, 100, 0.5) / dbinom(50, 100, 0.4)).toBeCloseTo(7.699071414, 7);
    expect(dbinom(500, 1000, 0.5) / dbinom(500, 1000, 0.4) / 731784961.4).toBeCloseTo(1, 7);
    // the edges: 0 heads is most likely at p = 0
    expect(dbinom(0, 10, 0)).toBe(1);
    expect(dbinom(3, 10, 0)).toBe(0);
    expect(dbinom(10, 10, 1)).toBe(1);
  });

  it('combines likelihoods: 4/10 times 8/10 is proportional to 12/20', () => {
    const ratio = (p: number) => (dbinom(4, 10, p) * dbinom(8, 10, p)) / dbinom(12, 20, p);
    expect(ratio(0.3) / ratio(0.7)).toBeCloseTo(1, 12);
  });

  it('gives Lakens & Etz’s likelihood ratios for mixed results', () => {
    const two = mixedResults(3, 2, 0.05, 0.8);
    expect(two.h0).toBeCloseTo(0.007125, 12);
    expect(two.h1).toBeCloseTo(0.384, 12);
    expect(two.lr).toBeCloseTo(53.89473684, 7);
    expect(mixedResults(6, 3, 0.05, 0.8).lr).toBeCloseTo(38.21898236, 7);
    expect(mixedResults(4, 3, 0.05, 0.5).lr).toBeCloseTo(526.3157895, 6);
    // question 11: the power at which 3 of 4 gives 32 (R's uniroot: 0.1657672722)
    expect(mixedResults(4, 3, 0.05, 0.1657672722).lr).toBeCloseTo(32, 6);
    // question 12: alpha .20 caps 2 of 3 at 4.63 (at power 2/3)
    expect(mixedResults(3, 2, 0.2, 2 / 3).lr).toBeCloseTo(4.62962963, 7);
    expect(mixedResults(3, 2, 0.2, 0.5).lr).toBeLessThan(4.63);
  });

  it('labels likelihood ratios by Royall’s benchmarks, either way round', () => {
    expect(royall(6.87)).toBe('weak');
    expect(royall(8)).toBe('moderate');
    expect(royall(1 / 37.25)).toBe('strong');
    expect(royall(1)).toBe('no');
    expect(royall(Infinity)).toBe('strong');
  });

  it('gives R’s noncentral t density', () => {
    // dt(1.5, 38, .5 * sqrt(10)), dt(2.1, 18, 1), dt(-0.7, 5, 2), dt(3, 98, 2.5), dt(0.2, 2, 0.3)
    expect(dtNoncentral(1.5, 38, 0.5 * Math.sqrt(10))).toBeCloseTo(0.3896541909, 9);
    expect(dtNoncentral(2.1, 18, 1)).toBeCloseTo(0.2107977308, 9);
    expect(dtNoncentral(-0.7, 5, 2)).toBeCloseTo(0.01034105873, 9);
    expect(dtNoncentral(3, 98, 2.5)).toBeCloseTo(0.3440565413, 9);
    expect(dtNoncentral(0.2, 2, 0.3)).toBeCloseTo(0.3509937019, 9);
  });

  it('shows a nonsignificant t that favours an effect', () => {
    // n = 20 per group, t = 1.5 (p = .142): d = .5 is 3.02 times as likely as d = 0; at n = 50, t = 2.1: 8.10
    expect(tLikelihood(1.5, 20, 0.5) / tLikelihood(1.5, 20, 0)).toBeCloseTo(3.018427678, 6);
    expect(tLikelihood(2.1, 50, 0.5) / tLikelihood(2.1, 50, 0)).toBeCloseTo(8.097341288, 6);
  });
});

describe('Bayesian statistics (lesson 4)', () => {
  it('gives R’s beta density and quantiles', () => {
    // dbeta(.3, 2.5, 4), dbeta(.62, 190, 110), dbeta(.1, 1, .5), dbeta(.9, 190, 110)
    expect(dbeta(0.3, 2.5, 4)).toBeCloseTo(2.034267253, 8);
    expect(dbeta(0.62, 190, 110)).toBeCloseTo(12.60265196, 7);
    expect(dbeta(0.1, 1, 0.5)).toBeCloseTo(0.5270462767, 9);
    expect(dbeta(0.9, 190, 110) / 3.11784758e-32).toBeCloseTo(1, 6);
    expect(dbeta(0.4, 1, 1)).toBeCloseTo(1, 14);
    expect(dbeta(1, 1, 0.5)).toBe(Infinity);
    // qbeta(.025, 1, .5), qbeta(.975, 11, 10.5), qbeta(.5, 4, 4)
    expect(qbeta(0.025, 1, 0.5)).toBeCloseTo(0.049375, 10);
    expect(qbeta(0.975, 11, 10.5)).toBeCloseTo(0.714918161, 8);
    expect(qbeta(0.5, 4, 4)).toBeCloseTo(0.5, 10);
  });

  it('updates the newborn’s uniform prior as binom.bayes does, with Savage–Dickey 3.70 at p = .5', () => {
    const u = betaUpdate(1, 1, 20, 10, 0.5);
    expect([u.a, u.b, u.mean]).toEqual([11, 11, 0.5]);
    // binom.bayes(10, 20, type = "central"): 0.2978068, 0.7021932
    expect(u.lower).toBeCloseTo(0.2978068388, 9);
    expect(u.upper).toBeCloseTo(0.7021931612, 9);
    expect(u.bf01).toBeCloseTo(3.700138092, 8);
  });

  it('gives the chapter’s other priors and questions', () => {
    // question 1: the believer's Beta(1, .5) becomes Beta(11, 10.5); question 2: Beta(150, 150)
    expect(betaUpdate(1, 0.5, 20, 10, 0.5)).toMatchObject({ a: 11, b: 10.5 });
    expect(betaUpdate(100, 100, 100, 50, 0.5)).toMatchObject({ a: 150, b: 150 });
    // question 3: at p = .675 the newborn's belief hardly changes; question 4: the skeptic's 1.05
    expect(betaUpdate(1, 1, 20, 10, 0.675).bf01).toBeCloseTo(1.001588165, 8);
    expect(betaUpdate(100, 100, 20, 10, 0.5).bf01).toBeCloseTo(1.048928036, 8);
    // the skeptic seeing 90 of 100: belief in a fair coin all but gone, posterior mean .633
    const s = betaUpdate(100, 100, 100, 90, 0.5);
    expect(s.bf01 / 2.416404829e-5).toBeCloseTo(1, 6);
    expect(s.mean).toBeCloseTo(0.6333333333, 10);
    expect(s.lower).toBeCloseTo(0.5780948055, 8);
    expect(s.upper).toBeCloseTo(0.686887845, 8);
    // question 5: 18 of 20 with a uniform prior, posterior mean 19/22 below the observed .9
    expect(betaUpdate(1, 1, 20, 18, 0.5).mean).toBeCloseTo(0.8636363636, 10);
  });

  it('turns prior odds into posterior odds with the Bayes factor', () => {
    expect(posteriorProbability(0.5, 3)).toBeCloseTo(0.75, 12);
    expect(posteriorProbability(0.5, 10)).toBeCloseTo(0.9090909091, 10);
    expect(posteriorProbability(0.1, 10)).toBeCloseTo(0.5263157895, 10);
    // telepathy: a prior of 1 in 1000 and BF 14 leave 1.4%
    expect(posteriorProbability(0.001, 14)).toBeCloseTo(0.01382033564, 10);
  });
});

describe('effect sizes (lesson 5)', () => {
  it('expresses d as the chapter’s probabilities of superiority and numbers needed to treat', () => {
    // pnorm(d / sqrt(2)): 50.03% (Facebook), 61.9% (median), 92.1% (Dutch heights), 89.3% (question 1)
    expect(superiority(0.001)).toBeCloseTo(0.5002821, 7);
    expect(superiority(0.43)).toBeCloseTo(0.6194574, 7);
    expect(superiority(2)).toBeCloseTo(0.9213504, 7);
    expect(superiority(1.76)).toBeCloseTo(0.8933437, 7);
    // 1 / (pnorm(d + qnorm(CER)) - CER): 3,570 at CER 20%, 20,632 at 2%
    expect(numberNeeded(0.001, 0.2)).toBeCloseTo(3570.412, 1);
    expect(numberNeeded(0.001, 0.02)).toBeCloseTo(20632.22, 0);
    expect(cohenU3(0.43)).toBeCloseTo(0.6664022, 7);
    expect(overlap(0.43)).toBeCloseTo(0.8297673, 7);
  });

  it('converts between r and d as the chapter and effectsize do', () => {
    // r = .63, .66, .6, .62, .21, .1 and d = .8, .2, .5
    const d = [0.63, 0.66, 0.6, 0.62, 0.21, 0.1].map(rToD);
    const want = [1.622467, 1.757035, 1.5, 1.580419, 0.429579, 0.2010076];
    d.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
    expect(dToR(0.8)).toBeCloseTo(0.3713907, 7);
    expect(dToR(0.2)).toBeCloseTo(0.09950372, 8);
    expect(dToR(0.5)).toBeCloseTo(0.2425356, 7);
    expect(dToR(rToD(0.37))).toBeCloseTo(0.37, 12);
  });

  it('gives d from t, Hedges’s correction, and the F-based r family of the questions', () => {
    // question 7 (19 per group): t sqrt(2/19) = 0.694; MOTE's 2t / sqrt(df) = 0.713
    expect(dFromT(2.14, 19, 19)).toBeCloseTo(0.6943077, 7);
    // exact J (gamma functions) and the familiar approximation 1 - 3 / (4 df - 1)
    expect(hedgesJ(18)).toBeCloseTo(0.9576464, 7);
    expect(hedgesJ(38)).toBeCloseTo(0.9801104, 7);
    expect(hedgesJ(18)).toBeCloseTo(1 - 3 / (4 * 18 - 1), 3);
    // F(1, 38) = 7.21: 0.16; F(2, 122) = 4.13: 0.063 (question 8), omega 0.048 (question 9), epsilon 0.048
    expect(etaPartial(7.21, 1, 38)).toBeCloseTo(0.159478, 6);
    expect(etaPartial(4.13, 2, 122)).toBeCloseTo(0.06341164, 8);
    expect(omegaPartial(4.13, 2, 122)).toBeCloseTo(0.0476916, 7);
    expect(epsilonPartial(4.13, 2, 122)).toBeCloseTo(0.04805773, 8);
  });

  it('gives the chapter’s interaction effects: cross-over twice the ordinal', () => {
    expect(
      interactionF(
        [
          [1, 0],
          [0, 1],
        ],
        2,
      ),
    ).toBeCloseTo(0.25, 12);
    expect(
      interactionF(
        [
          [1, 0],
          [0, 0],
        ],
        2,
      ),
    ).toBeCloseTo(0.125, 12);
    // and a main effect alone has no interaction
    expect(
      interactionF(
        [
          [1, 1],
          [0, 0],
        ],
        2,
      ),
    ).toBeCloseTo(0, 12);
  });

  it('inflates effect sizes selected for significance, as the truncated noncentral t says', () => {
    // R: E[d | t > t_crit] by integrating the noncentral t: n = 50, δ = .5: 0.6059 (all studies: 0.5039);
    // n = 20, δ = .3: 0.8206
    const tc = (n: number) => tCrit(0.05, 2 * n - 2) * Math.sqrt(2 / n);
    const sigMean = (n: number, delta: number, seed: number) => {
      const d = simulateEffects(n, delta, 40000, seed);
      let sum = 0;
      let k = 0;
      let all = 0;
      for (const v of d) {
        all += v;
        if (v > tc(n)) {
          sum += v;
          k++;
        }
      }
      return { sig: sum / k, all: all / d.length, power: k / d.length };
    };
    const a = sigMean(50, 0.5, 5);
    expect(Math.abs(a.sig - 0.6059057)).toBeLessThan(0.005);
    expect(Math.abs(a.all - 0.5038676)).toBeLessThan(0.005);
    expect(Math.abs(a.power - 0.6968888)).toBeLessThan(0.01);
    const b = sigMean(20, 0.3, 6);
    expect(Math.abs(b.sig - 0.8205609)).toBeLessThan(0.01);
  });
});
