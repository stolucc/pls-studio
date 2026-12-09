// The engine of inference lesson 16 (replication studies), against Lakens's chapter 17 output and R: metafor's
// escalc and rma (method = "FE"), cocor's fisher1925, pwr.t.test and pwrss.z.2corrs.

import { describe, expect, it } from 'vitest';
import {
  ALPHA_RATIOS,
  RATIO_D,
  correlationDifference,
  correlationDifferenceN,
  effectDifference,
  interval,
  oneOrTwoStudies,
  sampleSizePerGroup,
  smallTelescopes,
  smdFromD,
} from './replication';
import { rma } from './meta';
import { smallTelescopeD, tTestPowerOneSided } from './inference';

describe('replication analysis', () => {
  const original = smdFromD(0.6, 30, 30);
  const replication = smdFromD(0, 100, 100);

  it('converts d to Hedges g as escalc does', () => {
    expect(original.yi).toBeCloseTo(0.5922021486, 8);
    expect(original.vi).toBeCloseTo(0.0695891949, 9);
    expect(replication.yi).toBe(0);
    expect(replication.vi).toBeCloseTo(0.02, 12);
  });

  it('tests the difference: p = .048, as metafor’s heterogeneity test', () => {
    const d = effectDifference(original, replication);
    expect(d.p).toBeCloseTo(0.047869193, 7);
    expect(d.z * d.z).toBeCloseTo(3.9145723468, 7);
    const fe = rma([original, replication], 'FE');
    expect(fe.Qp).toBeCloseTo(d.p, 9);
    expect(fe.b[0]).toBeCloseTo(0.1322039225, 8);
  });

  it('reproduces Payne et al.: Q = 12.26, p = .0005', () => {
    const r1 = { yi: Math.atanh(0.05), vi: 1 / (545 - 3) };
    const r2 = { yi: Math.atanh(-0.16), vi: 1 / (558 - 3) };
    expect(r2.yi).toBeCloseTo(-0.161386696132, 10);
    const d = effectDifference(r1, r2);
    expect(d.z * d.z).toBeCloseTo(12.2577961025, 7);
    expect(d.p).toBeCloseTo(0.0004633183862, 10);
  });

  it('follows Fisher’s two correlations: z = −1.256, p = .209, 131 per group for 90% power', () => {
    const c = correlationDifference(0.6, 20, 0.8, 25);
    expect(c.z1).toBeCloseTo(0.693147, 6);
    expect(c.z2).toBeCloseTo(1.098612, 6);
    expect(c.se).toBeCloseTo(0.322921, 6);
    expect(c.z).toBeCloseTo(-1.255616, 6);
    expect(c.p).toBeCloseTo(0.209255, 6);
    const n = correlationDifferenceN(0.6, 0.8, 0.9);
    expect(n).toBeCloseTo(130.826, 3);
    expect(Math.ceil(n)).toBe(131);
  });

  it('runs the small telescopes: d33 = 0.399, the replication’s upper bounds 0.277 (95%) and 0.233 (90%)', () => {
    // pwr.t.test prints 0.3988825 at uniroot's default tolerance; the root itself is 0.3988945
    expect(smallTelescopeD(30, 0.33)).toBeCloseTo(0.3988945372, 7);
    expect(interval(replication)[1]).toBeCloseTo(0.2771807649, 9);
    const st = smallTelescopes(replication, smallTelescopeD(30, 0.33));
    expect(st.upper).toBeCloseTo(0.2326174307, 9);
    expect(st.rejected).toBe(true);
  });

  it('computes one-sided power and n as pwr.t.test', () => {
    expect(tTestPowerOneSided(50, 0.5)).toBeCloseTo(0.7989361642, 5);
    expect(sampleSizePerGroup(1.2, 0.9, 0.0025, 1)).toBeCloseTo(25.24667084, 4);
  });

  it('compares one study at .0025 with two at .05: 244 vs 2 × 128, and 218 vs 2 × 102 one-sided', () => {
    expect(sampleSizePerGroup(0.5, 0.8, 0.05, 2)).toBeCloseTo(63.76561, 4);
    expect(sampleSizePerGroup(0.5, 0.8, 0.0025, 2)).toBeCloseTo(121.799376, 4);
    expect(sampleSizePerGroup(0.5, 0.8, 0.05, 1)).toBeCloseTo(50.150797, 4);
    expect(sampleSizePerGroup(0.5, 0.8, 0.0025, 1)).toBeCloseTo(108.483378, 4);
    // the ratios of Lakens's figure (unrounded n), checked in R at d = 0.5
    expect(oneOrTwoStudies(0.5, 0.8, 2).ratio).toBeCloseTo(0.9551, 4);
    expect(oneOrTwoStudies(0.5, 0.8, 1).ratio).toBeCloseTo(1.0816, 4);
    expect(oneOrTwoStudies(0.5, 0.95, 2).ratio).toBeCloseTo(0.8417, 4);
    expect(oneOrTwoStudies(0.5, 0.7, 1).ratio).toBeCloseTo(1.1838, 4);
  });

  it('agrees with the R table across every series of the figure', () => {
    // every fifth effect size of all eight curves (two- and one-sided, 70 to 95% power) recomputed
    for (const sides of [1, 2] as const) {
      for (const power of ['70', '80', '90', '95'] as const) {
        for (const i of [0, 5, 10, 15, 20, 25, 29]) {
          const ratio = oneOrTwoStudies(RATIO_D[i], Number(power) / 100, sides).ratio;
          // the table holds R's ratios rounded to four decimals
          expect(Math.abs(ratio - ALPHA_RATIOS[sides][power][i])).toBeLessThan(6e-5);
        }
      }
    }
  }, 60000);

  it('agrees with the R table the figure is drawn from', () => {
    expect(RATIO_D[2]).toBeCloseTo(0.3, 12);
    expect(oneOrTwoStudies(0.3, 0.9, 2).ratio).toBeCloseTo(ALPHA_RATIOS[2]['90'][2], 4);
    expect(oneOrTwoStudies(2.5, 0.95, 1).ratio).toBeCloseTo(ALPHA_RATIOS[1]['95'][24], 4);
    expect(oneOrTwoStudies(3, 0.7, 2).ratio).toBeCloseTo(ALPHA_RATIOS[2]['70'][29], 4);
  });
});
