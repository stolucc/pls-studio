// The simulations and numbers of the statistical-inference lessons (inference.ts, inference1.tsx, inference2.tsx)
// against exact values: R's t.test and power.t.test, the critical differences of Lakens's chapter 1, the outcomes of
// his 200 studies, Ioannidis's (2005) PPV with bias, and the Type 1 error of optional stopping with and without
// Pocock's correction (mvtnorm::pmvnorm on the looks' correlated z statistics: 0.0831 for two looks, 0.1416 for five;
// 0.0500, 0.0498, 0.0505 and 0.0494 with Pocock's alphas), and the likelihoods of chapter 3 (R's dbinom and dt
// with ncp; Lakens & Etz 2017), and the beta updating of chapter 4 (dbeta, qbeta, binom::binom.bayes), the effect sizes of chapter 6, and
// the confidence intervals of chapter 7 (Lakens's own chunks run in R: MOTE/MBESS, pwr, qchisq, his capture script).

import { describe, expect, it } from 'vitest';
import {
  correlationPower,
  dtCentral,
  metaTost,
  smallTelescopeD,
  smallTelescopeR,
  tostPower,
  tostSampleSize,
  welchTost,
  anovaPower,
  anovaSampleSize,
  bucssSampleSize,
  compromiseAlpha,
  correlationInterval,
  correlationSampleSize,
  dDensity,
  etaDensity,
  fFromEta,
  observedPower,
  oneSamplePower,
  pfNoncentral,
  precisionN,
  qf,
  sensitivityD,
  simulatedPower,
  betaUpdate,
  capture,
  dInterval,
  meanInterval,
  predictionInterval,
  ptNoncentral,
  qchisq,
  sampleIntervals,
  sdInterval,
  tTestPower,
  tTestSampleSize,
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

describe('confidence intervals (lesson 6)', () => {
  it('gives R’s noncentral t distribution, chi-square quantiles and t-test power', () => {
    // pt(2.1, 18, 1), pt(-0.7, 5, 2), pt(3, 98, 2.5), pt(1.5, 38, 1.58), pt(0.2, 2, 0.3)
    expect(ptNoncentral(2.1, 18, 1)).toBeCloseTo(0.8441666587, 9);
    expect(ptNoncentral(-0.7, 5, 2)).toBeCloseTo(0.004533338058, 10);
    expect(ptNoncentral(3, 98, 2.5)).toBeCloseTo(0.6848733669, 9);
    expect(ptNoncentral(1.5, 38, 1.58)).toBeCloseTo(0.464685791, 9);
    expect(ptNoncentral(0.2, 2, 0.3)).toBeCloseTo(0.4513256522, 9);
    // qchisq(.025, 19), qchisq(.975, 99), qchisq(.5, 3)
    expect(qchisq(0.025, 19)).toBeCloseTo(8.906516482, 8);
    expect(qchisq(0.975, 99)).toBeCloseTo(128.4219886, 7);
    expect(qchisq(0.5, 3)).toBeCloseTo(2.365973884, 8);
    // power.t.test(n = 50, delta = .5, strict = TRUE), n = 20, delta = .8
    expect(tTestPower(50, 0.5)).toBeCloseTo(0.6968934055, 8);
    expect(tTestPower(20, 0.8)).toBeCloseTo(0.6934041966, 8);
  });

  it('gives the chapter’s intervals for a mean, a prediction and Cohen’s d', () => {
    // question 5: 7.5 ± 2.093 · 6.3 / √20, upper 10.45
    expect(meanInterval(7.5, 6.3, 20)[1]).toBeCloseTo(7.5 + 2.093024 * (6.3 / Math.sqrt(20)), 5);
    expect(predictionInterval(100, 15, 20)[1]).toBeCloseTo(
      100 + 2.093024 * 15 * Math.sqrt(1.05),
      4,
    );
    // MOTE::d_ind_t(1.7, 2.1, 1.01, 0.96, 77, 78): d = -0.41, 95% CI [-0.72, -0.09] (the noncentral t, as MBESS)
    const sp = Math.sqrt((76 * 1.01 ** 2 + 77 * 0.96 ** 2) / 153);
    const d = (1.7 - 2.1) / sp;
    expect(d).toBeCloseTo(-0.406028, 6);
    const [lo, hi] = dInterval(d, 77, 78);
    expect(lo).toBeCloseTo(-0.7235049, 6);
    expect(hi).toBeCloseTo(-0.08725143, 6);
  });

  it('gives the standard deviation intervals and the power analyses of questions 9 to 14', () => {
    // Lakens's chunk: n = 100, SD 1: [0.878, 1.162]; SD 2: [1.76, 2.32]; n = 20: [0.76, 1.46]; n = 50, SD 1.2: [1.002, 1.495]
    const close = (got: [number, number], want: [number, number]) => {
      expect(got[0]).toBeCloseTo(want[0], 6);
      expect(got[1]).toBeCloseTo(want[1], 6);
    };
    close(sdInterval(1, 100), [0.8780068, 1.161675]);
    close(sdInterval(2, 100), [1.756014, 2.323351]);
    close(sdInterval(1, 20), [0.7604904, 1.460572]);
    close(sdInterval(1.2, 50), [1.002401, 1.49536]);
    // question 11: the upper limit first falls below 1.05 at n = 849
    expect(sdInterval(1, 848)[1]).toBeGreaterThan(1.05);
    expect(sdInterval(1, 849)[1]).toBeLessThan(1.05);
    // question 14: pwr.t.test(power = .9) with d from the SD limits: 86 and 189 per group; the true SD: 123
    const [l, u] = sdInterval(1.2, 50);
    expect(tTestSampleSize(0.5 / l, 0.9)).toBe(86);
    expect(tTestSampleSize(0.5 / u, 0.9)).toBe(189);
    expect(tTestSampleSize(0.5 / 1.2, 0.9)).toBe(123);
  });

  it('covers the true mean 95% of the time, and captures 83.4% of future means on average', () => {
    const ints = sampleIntervals(20, 100, 15, 20000, 3);
    const covered = ints.filter((c) => c.lo < 100 && c.hi > 100).length / ints.length;
    expect(Math.abs(covered - 0.95)).toBeLessThan(0.005);
    // Lakens's question 8 (set.seed(1000)): the interval [89.19, 99.34] captures 42.1% of future means
    expect(capture(89.19448, 99.33544, 100, 15, 20)).toBeCloseTo(0.4208334, 5);
    // the average capture of t intervals with n = 20 (R, 200,000 samples: 0.8447; for z, and large n, 0.8342)
    const mean = ints.reduce((a, c) => a + capture(c.lo, c.hi, 100, 15, 20), 0) / ints.length;
    expect(Math.abs(mean - 0.8447)).toBeLessThan(0.004);
  });
});

describe('sample size justification (lesson 7)', () => {
  it('gives R’s noncentral F and one-way ANOVA power', () => {
    // pf(3, 2, 40, 5), qf(.95, 2, 72)
    expect(pfNoncentral(3, 2, 40, 5)).toBeCloseTo(0.4904611149, 8);
    expect(qf(0.95, 2, 72)).toBeCloseTo(3.123907449, 7);
    // Lakens's figure: 3 groups of 25, η²p = 0.0588, λ = 75 / (1 / 0.0588 − 1); density of η² by F density · Jacobian
    const ncp = 75 / (1 / 0.0588 - 1);
    expect(etaDensity(0.05, 2, 72, ncp)).toBeCloseTo(7.742839716, 6);
    expect(etaDensity(0.05, 2, 72, 0)).toBeCloseTo(5.979001824, 6);
    expect(etaDensity(0.2, 2, 72, ncp)).toBeCloseTo(0.9807337998, 6);
    expect(pfNoncentral(fFromEta(0.01, 2, 72), 2, 72, ncp)).toBeCloseTo(0.042910515, 7);
    // pwr.anova.test(k = 3, n = 25, f = √(.0588 / .9412)) = 0.4599
    expect(anovaPower(3, 25, Math.sqrt(0.0588 / 0.9412))).toBeCloseTo(0.4599102342, 7);
    // the text: η²p = .176 (f = 0.4621604) needs 17 per group; η²p = .01 needs 319 per group, 957 in total
    expect(anovaSampleSize(3, 0.4621604, 0.8)).toBe(17);
    expect(anovaSampleSize(3, Math.sqrt(0.01 / 0.99), 0.8)).toBe(319);
  });

  it('reproduces BUCSS’s bias-corrected 73 per group for F(2, 42) = 4.5', () => {
    // BUCSS::ss.power.ba(F.observed = 4.5, N = 45, levels.A = 3, assurance = .5, power = .8): 73
    expect(bucssSampleSize(4.5, 45, 3, 0.8)).toBe(73);
    // a barely significant F leaves no positive λ: no correction possible
    expect(bucssSampleSize(3.25, 45, 3, 0.8)).toBeNull();
  });

  it('gives the chapter’s power, sensitivity and precision numbers', () => {
    // power.t.test(sig.level = .05, power = .9, delta = .4): 132.3, so 133
    expect(tTestSampleSize(0.4, 0.9)).toBe(133);
    // 90 per group gives d = .5 more than 90% power (0.9156)
    expect(tTestPower(90, 0.5)).toBeCloseTo(0.9155872, 6);
    // Bonferroni over four tests: pwr.t.test(d = .5, power = .8, sig.level = .0125) = 90.8
    expect(tTestSampleSize(0.5, 0.8, 0.0125)).toBe(91);
    // the one-sample simulation: power.t.test(n = 20, delta = .5, type = "one.sample", strict = TRUE) = 0.5645
    expect(oneSamplePower(20, 0.5)).toBeCloseTo(0.5645044184, 8);
    expect(Math.abs(simulatedPower(20, 0.5, 10000, 1) - 0.5645)).toBeLessThan(0.015);
    // power.t.test(n = 15, power = .9, strict = TRUE, tol = 1e-12)$delta = 1.23 (pwr's looser root: 1.226452); at 50% power, n = 15: 0.741, n = 150: 0.227
    expect(sensitivityD(15, 0.9)).toBeCloseTo(1.22644357, 7);
    expect(sensitivityD(15, 0.5)).toBeCloseTo(0.7411271941, 7);
    expect(sensitivityD(150, 0.5)).toBeCloseTo(0.2270362111, 7);
    // IQ within ± 2, SD 15: (1.96 · 15 / 2)² = 216.1, and 219 with t
    const iq = precisionN(15, 2);
    expect(iq.z).toBeCloseTo(216.0821, 3);
    expect(iq.t).toBe(219);
    // r = .3, n = 50: [0.024, 0.534]; width 0.2 first at n = 320: [0.197, 0.397]
    const r50 = correlationInterval(0.3, 50);
    expect(r50[0]).toBeCloseTo(0.02362508, 7);
    expect(r50[1]).toBeCloseTo(0.5337752, 6);
    expect(correlationSampleSize(0.3, 0.2)).toBe(320);
    expect(correlationInterval(0.3, 320)[0]).toBeCloseTo(0.1968343, 6);
    expect(correlationInterval(0.5, 100, 0.9)[1]).toBeCloseTo(0.6146219911, 8);
  });

  it('gives the distribution of d, compromise alphas and observed power', () => {
    // dt(x · √(n/2), 2n − 2, δ √(n/2)) · √(n/2), n = 15
    expect(dDensity(0.3, 15, 0.5)).toBeCloseTo(
      dtNoncentral(0.3 * Math.sqrt(7.5), 28, 0.5 * Math.sqrt(7.5)) * Math.sqrt(7.5),
      10,
    );
    // the critical d for n = 15 is 0.748; d = .57 needs 50 per group, whose critical d is 0.397
    expect(criticalDifference(15, 0.05)).toBeCloseTo(0.7479725, 6);
    expect(tTestSampleSize(0.57, 0.8)).toBe(50);
    expect(criticalDifference(50, 0.05)).toBeCloseTo(0.3968935, 6);
    // compromise: n = 1000, d = .2 gives α = β = 0.0179; n = 50, d = .5: 0.149; β/α = 4: 0.0655
    expect(compromiseAlpha(0.2, 1000)).toBeCloseTo(0.0178511, 6);
    expect(compromiseAlpha(0.5, 50)).toBeCloseTo(0.1486166, 6);
    expect(compromiseAlpha(0.5, 50, 4)).toBeCloseTo(0.0655362736, 7);
    // and at α = .05 the 2000 employees have power 0.994, a Type I error 8.3 times as likely as a Type II error
    expect(tTestPower(1000, 0.2)).toBeCloseTo(0.9939638, 6);
    // observed power, n = 10: p = .05 gives 0.511 (not exactly 50%: the noncentral t is skewed); p = .2, 0.242
    expect(observedPower(0.05, 10)).toBeCloseTo(0.5113185, 6);
    expect(observedPower(0.2, 10)).toBeCloseTo(0.241986341, 6);
    expect(observedPower(0.5, 10)).toBeCloseTo(0.09550491, 6);
  });
});

describe('equivalence tests (lesson 8)', () => {
  it('gives TOSTER’s Welch two one-sided tests and the minimum effect test', () => {
    // tsum_TOST(m1 = 4.55, m2 = 4.87, sd1 = 1.05, sd2 = 1.11, n1 = n2 = 15, bounds ±0.5)
    const small = welchTost(4.55, 1.05, 15, 4.87, 1.11, 15, -0.5, 0.5);
    expect(small.df).toBeCloseTo(27.91397855, 7);
    expect(small.nhst.t).toBeCloseTo(-0.8111279511, 8);
    expect(small.nhst.p).toBeCloseTo(0.42415466788, 8);
    expect(small.lower.p).toBeCloseTo(0.32586680323, 8);
    expect(small.upper.t).toBeCloseTo(-2.0785153747, 8);
    expect(small.upper.p).toBeCloseTo(0.02348581507, 8);
    expect(small.ci[0]).toBeCloseTo(-0.9911879153, 8);
    expect(small.ci[1]).toBeCloseTo(0.3511879153, 8);
    expect(small.significant).toBe(false);
    // the same data from 200 per group: the lower test just significant
    const big = welchTost(4.55, 1.05, 200, 4.87, 1.11, 200, -0.5, 0.5);
    expect(big.lower.p).toBeCloseTo(0.04824892666, 8);
    expect(big.nhst.p).toBeCloseTo(0.003242189726, 8);
    expect(big.significant).toBe(true);
    // hypothesis = "MET" with m1 = 5.73: lower p = 1, upper p = 0.000471
    const met = welchTost(5.73, 1.05, 200, 4.87, 1.11, 200, -0.5, 0.5, 0.05, 'MET');
    expect(met.lower.p).toBeCloseTo(1, 8);
    expect(met.upper.p).toBeCloseTo(0.0004714941195, 10);
    expect(met.ci[0]).toBeCloseTo(0.6818713903, 8);
    expect(met.significant).toBe(true);
  });

  it('answers the textbook questions Q3 to Q5 as TOSTER does', () => {
    const q = (n: number) => welchTost(7.35, 1.15, n, 7.13, 1.21, n, -0.5, 0.5);
    expect(q(50).upper.p).toBeCloseTo(0.11923732, 6);
    expect([q(50).nhst.p < 0.05, q(50).significant]).toEqual([false, false]);
    expect(q(150).upper.p).toBeCloseTo(0.0204099, 6);
    expect([q(150).nhst.p < 0.05, q(150).significant]).toEqual([false, true]);
    expect(q(500).nhst.p).toBeCloseTo(0.00328426, 6);
    expect([q(500).nhst.p < 0.05, q(500).significant]).toEqual([true, true]);
  });

  it('gives power_t_TOST’s exact power and sample sizes', () => {
    // power = .9, bounds ±0.5, sd 1: 87.26 (delta 0), 108.92 (delta 0.1), 69.20 (one-sided, lower bound −5)
    expect(tostSampleSize(0.9, 0, 1, -0.5, 0.5)).toBeCloseTo(87.26262, 3);
    expect(tostSampleSize(0.9, 0.1, 1, -0.5, 0.5)).toBeCloseTo(108.9187, 3);
    expect(tostSampleSize(0.9, 0, 1, -5, 0.5)).toBeCloseTo(69.19784, 3);
    // chapter 8's 136 per group to reject d = ±0.4: 135.96
    expect(tostSampleSize(0.9, 0, 1, -0.4, 0.4)).toBeCloseTo(135.9591984, 3);
    // Q6, Q7: sd 1.2, n = 50 and 15; Q9–Q11: 125.35, 156.54, 3117.46
    expect(tostPower(50, 0, 1.2, -0.5, 0.5)).toBeCloseTo(0.3284872163, 8);
    expect(tostPower(15, 0, 1.2, -0.5, 0.5)).toBeCloseTo(0.0002661742892, 10);
    expect(tostSampleSize(0.9, 0, 1.2, -0.5, 0.5)).toBeCloseTo(125.3539472, 3);
    expect(tostSampleSize(0.9, 0.1, 1.2, -0.5, 0.5)).toBeCloseTo(156.5402547, 3);
    expect(tostSampleSize(0.9, 0, 1.2, -0.1, 0.1)).toBeCloseTo(3117.462692, 2);
  });

  it('gives TOSTmeta’s interval and the small telescopes', () => {
    // TOSTmeta(ES = .06, se = .003, bounds ±0.1, alpha = .01): 98% CI [0.053, 0.067]
    const m = metaTost(0.06, 0.003, -0.1, 0.1, 0.01);
    expect(m.ci[0]).toBeCloseTo(0.05302096, 7);
    expect(m.upper.t).toBeCloseTo(-13.33333, 5);
    expect(m.significant).toBe(true);
    // power.t.test(..., strict = TRUE, tol = 1e-12): one sample n = 20 at .33 power 0.3578 (Lakens: 0.358);
    // two groups of 30 at 1/3: 0.4013; groups of 20 at .33 and 1/3: 0.4929 and 0.4959 (Q13)
    expect(smallTelescopeD(20, 0.33, 'one')).toBeCloseTo(0.3577541216, 7);
    expect(smallTelescopeD(30, 1 / 3)).toBeCloseTo(0.4013134223, 7);
    expect(smallTelescopeD(20, 0.33)).toBeCloseTo(0.492899699, 7);
    expect(smallTelescopeD(20, 1 / 3)).toBeCloseTo(0.495889199, 7);
    // pwr.r.test's power at the solved r is .33; uniroot to 1e-12 gives r = 0.01240576 for n = 15000 (Q14, Q15)
    expect(correlationPower(15000, 0.012405761214)).toBeCloseTo(0.33, 8);
    expect(smallTelescopeR(15000, 0.33)).toBeCloseTo(0.01240576124, 8);
    expect(smallTelescopeR(150, 0.33)).toBeCloseTo(0.1243, 4);
    expect(smallTelescopeR(150, 1 / 3)).toBeCloseTo(0.1251, 4);
    expect(dtCentral(0.7, 7.5)).toBeCloseTo(0.2948914383, 9);
  });
});
