// The numbers of inference lesson 12 (preregistration) against R: Lakens's G*Power sensitivity analysis for 62 and 39
// films (reproduced with pt and uniroot) and TOSTER's power_t_TOST with n = c(62, 39).

import { describe, expect, it } from 'vitest';
import { tostPowerUnequal } from './inference';
import {
  evaluateEquivalence,
  flexibleOneSided,
  sensitivityUnequal,
  tTestPowerUnequal,
} from './prereg';

describe('preregistration', () => {
  it('a test chosen after the data inflates alpha', () => {
    const f = flexibleOneSided();
    expect(f.anyDirection).toBeCloseTo(0.1, 12);
    expect(f.predicted).toBeCloseTo(0.075, 12);
  });

  it('reproduces the G*Power sensitivity analysis for 62 and 39 films at alpha .15', () => {
    const s = sensitivityUnequal(62, 39, 0.5, 0.15);
    expect(s.d).toBeCloseTo(0.2947141, 7);
    expect(s.ncp).toBeCloseTo(1.4420104, 7);
    expect(s.tCrit).toBeCloseTo(1.4507883, 7);
    expect(tTestPowerUnequal(62, 39, s.d, 0.15)).toBeCloseTo(0.5, 9);
  });

  it('equivalence-test power matches power_t_TOST(n = c(62, 39), sd = 0.9, eqb = 0.5)', () => {
    expect(tostPowerUnequal(62, 39, 0, 0.9, -0.5, 0.5, 0.15)).toBeCloseTo(0.905956, 5);
    expect(tostPowerUnequal(62, 39, 0.1, 0.9, -0.5, 0.5, 0.15)).toBeCloseTo(0.857915, 5);
    expect(tostPowerUnequal(62, 39, 0, 0.9, -0.5, 0.5, 0.05)).toBeCloseTo(0.708474, 5);
    expect(tostPowerUnequal(62, 39, 0.1, 0.9, -0.5, 0.5, 0.05)).toBeCloseTo(0.641287, 5);
  });

  it('evaluates the preregistered prediction', () => {
    expect(evaluateEquivalence(0.02, 0.6, 0.15)).toBe('corroborated');
    expect(evaluateEquivalence(0.02, 0.1, 0.15)).toBe('falsified');
    expect(evaluateEquivalence(0.4, 0.01, 0.15)).toBe('falsified');
    expect(evaluateEquivalence(0.4, 0.6, 0.15)).toBe('inconclusive');
  });
});
