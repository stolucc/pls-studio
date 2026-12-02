import { describe, expect, it } from 'vitest';
import {
  CLASS_ENUM_DEFAULTS,
  classEnumError,
  fittedClasses,
  informationCriteria,
  parseClassEnum,
  summariseClassEnum,
  type ClassEnumDesign,
  type ClassEnumRep,
} from './classEnum';

const design: ClassEnumDesign = {
  ...CLASS_ENUM_DEFAULTS,
  scale: 'binary',
  shares: [0.5, 0.5],
  items: [
    [0.9, 0.1],
    [0.9, 0.1],
    [0.1, 0.9],
  ],
  variances: [1, 1, 1],
  sampleSizes: [200],
  replications: 3,
  from: 1,
  to: 4,
  starts: 10,
  final: 2,
  blrt: true,
  seed: 1,
};

/** A replication over k = 1..4 with these log-likelihoods and p values (k = 1 has no test). */
function rep(
  ll: number[],
  p: Partial<Record<'ncs' | 'lmr' | 'blrt', number[]>>,
  converged = [1, 1, 1, 1],
): ClassEnumRep {
  const tests = (v?: number[]) => [NaN, ...(v ?? [NaN, NaN, NaN])];
  return {
    ll,
    npar: [3, 7, 11, 15],
    entropy: [NaN, 0.9, 0.8, 0.7],
    en: [0, 10, 20, 30],
    converged,
    proper: [1, 1, 1, 1],
    ncs: tests(p.ncs),
    lmr: tests(p.lmr),
    almr: tests(),
    vuong: tests(),
    blrt: tests(p.blrt),
  };
}

describe('class enumeration summaries (Nylund et al. 2007, Tables 5 to 8)', () => {
  it('fits from one class fewer than the first compared (the first test’s null model), at least one', () => {
    expect(fittedClasses({ ...design, from: 2, to: 6 })).toEqual([1, 2, 3, 4, 5, 6]);
    expect(fittedClasses({ ...design, from: 1, to: 3 })).toEqual([1, 2, 3]);
    expect(fittedClasses({ ...design, from: 3, to: 5 })).toEqual([2, 3, 4, 5]);
  });

  it('defines the information criteria as Nylund et al. (p. 545) and Bauer & Curran (p. 344) do', () => {
    const ic = informationCriteria(-1000, 10, 200, 30, -1100, 2);
    expect(ic.aic).toBeCloseTo(2020, 10);
    expect(ic.bic).toBeCloseTo(2000 + 10 * Math.log(200), 10);
    expect(ic.caic).toBeCloseTo(2000 + 10 * (Math.log(200) + 1), 10);
    expect(ic.abic).toBeCloseTo(2000 + 10 * Math.log(202 / 24), 10);
    expect(ic.clc).toBeCloseTo(2060, 10);
    expect(ic.iclbic).toBeCloseTo(ic.bic + 60, 10);
    // NEC: EN over the gain in log-likelihood on one class; one class: 1; no gain: infinite
    expect(ic.nec).toBeCloseTo(0.3, 12);
    expect(informationCriteria(-1100, 3, 200, 0, -1100, 1).nec).toBe(1);
    expect(informationCriteria(-1100, 7, 200, 5, -1100, 2).nec).toBe(Infinity);
  });

  it('counts the lowest criterion, the first non-significant test, Type I error and power; drops non-converged replications', () => {
    const reps = [
      // the third class gains 10 log-likelihood points in the first replication, 1 in the second
      rep([-1000, -900, -890, -889.9], {
        ncs: [0, 0.01, 0.5],
        lmr: [0, 0.2, 0.5],
        blrt: [0, 0.3, NaN],
      }),
      rep([-1000, -900, -899, -898.9], {
        ncs: [0, 0.01, 0.01],
        lmr: [0, 0.01, 0.6],
        blrt: [0, 0.01, 0.9],
      }),
      rep([-1000, -900, -899, -898], { ncs: [0, 0, 0] }, [1, 1, 0, 1]),
    ];
    const s = summariseClassEnum(design, 200, reps);
    expect(s.reps).toBe(3);
    expect(s.used).toBe(2);
    // AIC: rep 1 drops 20 for 4 parameters at k = 3 (−2 log L falls 20, penalty rises 8); rep 2 stays at 2
    expect(s.ic.aic).toEqual([0, 0.5, 0.5, 0]);
    expect(s.ic.bic).toEqual([0, 1, 0, 0]);
    // selections over k = 1..4 (k − 1 at the first p > .05; all significant: 4)
    expect(s.pick.ncs).toEqual([0, 0, 0.5, 0.5]);
    expect(s.pick.lmr).toEqual([0, 0.5, 0.5, 0]);
    expect(s.pick.blrt).toEqual([0, 0.5, 0.5, 0]);
    expect(s.pick.almr).toBeNull();
    // the population has 2 classes: Type I error at 3 vs 2, power at 2 vs 1
    expect(s.typeI.ncs).toBe(1);
    expect(s.typeI.lmr).toBe(0.5);
    expect(s.typeI.blrt).toBe(0.5);
    expect(s.power.lmr).toBe(1);
    expect(s.typeI.almr).toBeNull();
    expect(s.entropy[1]).toBeCloseTo(0.9, 12);
  });

  it('a model that did not converge counts for one class fewer (Nylund et al.’s rule), or drops the replication; improper solutions can drop it too', () => {
    // the 3-class model fails to converge in the first replication; the second has an improper 2-class solution
    const a = rep([-1000, -900, NaN, -898], { lmr: [0, NaN, 0.01] }, [1, 1, 0, 1]);
    const b = { ...rep([-1000, -900, -899, -898.9], { lmr: [0, 0.6, 0.6] }), proper: [1, 0, 1, 1] };
    const fewer = summariseClassEnum({ ...design, nonconverged: 'fewer' }, 200, [a, b]);
    expect(fewer.used).toBe(2);
    // LMR: the failed 3 counts as non-significant (selects 2); b's 2 vs 3 has p = .6 (selects 2)
    expect(fewer.pick.lmr).toEqual([0, 1, 0, 0]);
    // the failed model is no candidate for the lowest BIC: 2 classes in both
    expect(fewer.ic.bic).toEqual([0, 1, 0, 0]);
    expect(fewer.typeI.lmr).toBe(0);
    expect(fewer.converged).toEqual([1, 1, 0.5, 1]);
    expect(fewer.proper).toEqual([1, 0.5, 1, 1]);
    expect(summariseClassEnum(design, 200, [a, b]).used).toBe(1);
    expect(
      summariseClassEnum({ ...design, nonconverged: 'fewer', improper: 'drop' }, 200, [a, b]).used,
    ).toBe(1);
  });

  it('checks growth and factor mixture designs', () => {
    const growth: ClassEnumDesign = {
      ...design,
      model: 'growth',
      shares: [1],
      times: [0, 1, 2, 3, 4],
      growth: [{ alpha: [1, 0.8], psi: [1, 0.11, 0.2], theta: [1, 1.42, 2.04, 2.86, 3.88] }],
      skew: 1,
      kurtosis: 1,
    };
    expect(classEnumError(growth)).toBeNull();
    expect(
      classEnumError({ ...growth, growth: [{ ...growth.growth[0], psi: [1, 2, 0.2] }] }),
    ).toMatch(/positive/);
    expect(classEnumError({ ...growth, times: [0, 1] })).toMatch(/3 to 20/);
    expect(classEnumError({ ...growth, skew: 2, kurtosis: 1 })).toMatch(/out of reach/);
    expect(
      classEnumError({
        ...growth,
        shares: [0.5, 0.5],
        growth: [growth.growth[0], growth.growth[0]],
      }),
    ).toMatch(/one-class population/);
    const factor: ClassEnumDesign = {
      ...design,
      model: 'factor',
      loadings: [1, 1, 1],
      factorVariance: 3,
    };
    expect(classEnumError(factor)).toBeNull();
    expect(classEnumError({ ...factor, loadings: [1, 1] })).toMatch(/loading/);
    expect(classEnumError({ ...factor, factorVariance: 0 })).toMatch(/factor variance/);
    expect(parseClassEnum(JSON.parse(JSON.stringify(growth)))).toEqual(growth);
    // variances kept positive: only a literal true (Nylund et al.'s growth mixture), anything else free
    expect(parseClassEnum({ ...growth, nonnegative: true })?.nonnegative).toBe(true);
    expect(parseClassEnum({ ...growth, nonnegative: 'yes' })?.nonnegative).toBe(false);
  });

  it('checks the design and reads it back from a project file', () => {
    expect(classEnumError(design)).toBeNull();
    expect(classEnumError({ ...design, shares: [0.5, 0.6] })).toMatch(/add up to 1/);
    expect(
      classEnumError({
        ...design,
        items: [
          [0.9, 1.2],
          [0.1, 0.9],
        ],
      }),
    ).toMatch(/between 0 and 1/);
    expect(classEnumError({ ...design, items: [[0.9], [0.1]] })).toMatch(/each class/);
    expect(classEnumError({ ...design, from: 4, to: 4 })).toMatch(/at least two models/);
    expect(classEnumError({ ...design, starts: 2, final: 5 })).toMatch(/outnumber/);
    expect(classEnumError({ ...design, scale: 'continuous', variances: [1, 0, 1] })).toMatch(
      /positive variance/,
    );
    expect(parseClassEnum(JSON.parse(JSON.stringify(design)))).toEqual(design);
    expect(
      parseClassEnum({ ...design, sampleSizes: [500, 5, 200, 200], replications: 1e9 }),
    ).toMatchObject({
      sampleSizes: [200, 500],
      replications: 5000,
    });
    expect(parseClassEnum('x')).toBeNull();
  });
});
