// The method-variance techniques (ps_method_variance in R/validity.R) against Richardson, Simmering & Sturman (2009),
// Table 1: their no-CMV data re-simulated (108 cells × 100 replications) and run through the app's own R code
// natively (scripts/validation/richardson2009.R). Each cell pools 900 to 5,400 replications, so it carries Monte
// Carlo error (up to about ±.015 for a rate) besides the paper's two-decimal rounding; rates are compared within
// .02 (.03 for the smaller ideal-marker cells), absolute errors within .006.
//
// Most cells match. The ones that do not are listed in the last block with what the re-simulation gives instead;
// they are recorded, not tuned away. The paper does not give enough of its data generation (the number of items,
// how the marker's correlation enters them) or of its decision rules to say which of its choices differ.

import { describe, expect, it } from 'vitest';
import { near } from '../validation/record';
import rich from '../engine/__fixtures__/methodVariance/richardson2009.json';

const RATE = 0.02;
const ERROR = 0.006;

describe('Richardson, Simmering & Sturman (2009), Table 1, no CMV, re-simulated', () => {
  it('ran the design: 108 cells of 100, the CFA marker models converging', () => {
    expect(rich.replications).toBe(10_800);
    expect(rich.converged).toBeGreaterThan(0.999);
  });

  it('no correction: CI accuracy .94 / .59, error .05 / .09', () => {
    near('no correction, CI accuracy, r = 0', rich.none.cover[0], 0.94, RATE);
    near('no correction, CI accuracy, r > 0', rich.none.cover[1], 0.59, RATE);
    near('no correction, absolute error, r = 0', rich.none.error[0], 0.05, ERROR);
    near('no correction, absolute error, r > 0', rich.none.error[1], 0.09, ERROR);
  });

  it('correlational marker, ideal: absence of bias at r = 0 .97; CI accuracy .49 and error .11 at r > 0', () => {
    const m = rich.marker.ideal;
    near('correlational marker, ideal, no bias, r = 0', m.noBias[0], 0.97, 0.03);
    near('correlational marker, ideal, CI accuracy, r > 0', m.cover[1], 0.49, 0.03);
    near('correlational marker, ideal, absolute error, r > 0', m.error[1], 0.11, ERROR);
  });

  it('correlational marker, nonideal: CMV found .988 / .988, no bias at r = 0 .998, r > 0 CI .12 and error .28', () => {
    const m = rich.marker.nonideal;
    near('correlational marker, nonideal, CMV detected, r = 0', m.cmv[0], 0.988, RATE);
    near('correlational marker, nonideal, CMV detected, r > 0', m.cmv[1], 0.988, RATE);
    near('correlational marker, nonideal, no bias, r = 0', m.noBias[0], 0.998, RATE);
    near('correlational marker, nonideal, CI accuracy, r > 0', m.cover[1], 0.12, RATE);
    near('correlational marker, nonideal, absolute error, r > 0', m.error[1], 0.28, ERROR);
  });

  it('CFA marker, ideal: CMV found .06 / .04, CI accuracy .86 / .85, error .07 / .06', () => {
    const c = rich.cfa.ideal;
    near('CFA marker, ideal, CMV detected, r = 0', c.cmv[0], 0.06, 0.03);
    near('CFA marker, ideal, CMV detected, r > 0', c.cmv[1], 0.04, RATE);
    near('CFA marker, ideal, CI accuracy, r = 0', c.cover[0], 0.86, 0.03);
    near('CFA marker, ideal, CI accuracy, r > 0', c.cover[1], 0.85, RATE);
    near('CFA marker, ideal, absolute error, r = 0', c.error[0], 0.07, ERROR);
    near('CFA marker, ideal, absolute error, r > 0', c.error[1], 0.06, ERROR);
  });

  it('CFA marker, nonideal: CMV found .93 / .90, no bias at r = 0 .68', () => {
    const c = rich.cfa.nonideal;
    near('CFA marker, nonideal, CMV detected, r = 0', c.cmv[0], 0.93, RATE);
    near('CFA marker, nonideal, CMV detected, r > 0', c.cmv[1], 0.9, RATE);
    near('CFA marker, nonideal, no bias, r = 0', c.noBias[0], 0.68, RATE);
  });

  describe('not reproduced', () => {
    it('correlational marker, ideal, r = 0: the paper’s CI .97 and error .04 beat no correction; ours cannot', () => {
      // (r − rS) / (1 − rS), with rS the smallest positive marker correlation, shifts a correlation centred on 0
      // away from 0, so applied as stated it holds the true value less often and errs more than no correction
      // (re-simulated .85 / .068 against .95 / .050).
      expect(rich.marker.ideal.cover[0]).toBeLessThan(rich.none.cover[0]);
      expect(rich.marker.ideal.error[0]).toBeGreaterThan(rich.none.error[0]);
    });

    it('correlational marker, ideal: CMV found .70 / .60 in the paper, about .74 / .69 here', () => {
      // "CMV detected" when some marker correlation is positive: with two marker correlations centred on 0 that
      // happens three times in four at r = 0, a little less as the two correlate (r > 0). The paper's lower rates,
      // especially at r > 0, imply a different rule.
      expect(rich.marker.ideal.cmv[0]).toBeGreaterThan(0.7 + 0.03);
      expect(rich.marker.ideal.cmv[1]).toBeGreaterThan(0.6 + 0.05);
    });

    it('nonideal markers at r = 0 correct more here than in the paper (both marker techniques)', () => {
      // Paper: correlational CI .33, error .23; CFA CI .65 / .67, error .11 / .08. Re-simulated the corrections
      // remove more of the marker-shared variance: lower CI accuracy, larger error.
      expect(rich.marker.nonideal.cover[0]).toBeLessThan(0.33 - 0.05);
      expect(rich.marker.nonideal.error[0]).toBeGreaterThan(0.23 + 0.03);
      expect(rich.cfa.nonideal.cover[0]).toBeLessThan(0.65 - 0.05);
      expect(rich.cfa.nonideal.cover[1]).toBeLessThan(0.67 - 0.05);
      expect(rich.cfa.nonideal.error[0]).toBeGreaterThan(0.11 + 0.01);
    });

    it('absence of bias at r > 0: about .57 for every technique in the paper, not here', () => {
      // With no CMV every correlation is coded unbiased, and the paper reports .56 (correlational, ideal), .41
      // (nonideal), .58 and .57 (CFA). Applying the stated rules (correlational: significant before the correction
      // and not after; CFA: Method-R fits worse than Method-C/U) gives far higher rates. Its CFA ideal-marker .91
      // at r = 0 is likewise above what the rule gives here (Method-R never rejected with an ideal marker).
      expect(rich.marker.ideal.noBias[1]).toBeGreaterThan(0.56 + 0.2);
      expect(rich.marker.nonideal.noBias[1]).toBeGreaterThan(0.41 + 0.2);
      expect(rich.cfa.ideal.noBias[1]).toBeGreaterThan(0.58 + 0.2);
      expect(rich.cfa.nonideal.noBias[1]).toBeGreaterThan(0.57 + 0.1);
      expect(rich.cfa.ideal.noBias[0]).toBeGreaterThan(0.91 + 0.05);
    });
  });
});
