import { describe, expect, it } from 'vitest';
import { familyZ, proportionTolerance } from './mcTolerance';

describe('Monte Carlo tolerances', () => {
  it('familyZ is the two-sided Bonferroni z', () => {
    expect(familyZ(1)).toBeCloseTo(1.959964, 5);
    // R: qnorm(1 - .025 / 400)
    expect(familyZ(400)).toBeCloseTo(3.836107, 5);
    expect(familyZ(25)).toBeGreaterThan(familyZ(5));
    expect(() => familyZ(0)).toThrow();
  });

  it('proportionTolerance: z SEs of the difference of two independent proportions', () => {
    // Curran et al. (1996) and the card: 200 replications each, power .543
    const se = Math.sqrt(0.543 * 0.457 * (2 / 200));
    expect(proportionTolerance(0.543, 200, 200, 1)).toBeCloseTo(1.959964 * se, 6);
    // the variance floor near 0 and 1
    expect(proportionTolerance(0, 500, 500, 1)).toBeCloseTo(
      1.959964 * Math.sqrt(0.01 * (2 / 500)),
      6,
    );
    expect(proportionTolerance(0.999, 500, 500, 1, 0.02)).toBeCloseTo(
      1.959964 * Math.sqrt(0.02 * (2 / 500)),
      6,
    );
  });
});
