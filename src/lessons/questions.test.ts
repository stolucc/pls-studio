// The calculations of inference lesson 5b (asking statistical questions) against R: pwr.t.test for one- and
// two-sided one-sample designs (Lakens's figure 5.4), pt for the Type S error, and qt/qf for t² = F.

import { describe, expect, it } from 'vitest';
import { qf, tCrit } from './inference';
import {
  DIRECTIONAL_RATIOS,
  RATIO_DS,
  directionalRatio,
  luckyHits,
  oneSampleN,
  typeS,
} from './questions';

describe('asking statistical questions', () => {
  it('one- and two-sided one-sample sample sizes match pwr.t.test', () => {
    // pwr.t.test(d, power, type = "one.sample", alternative = "two.sided" / "greater")$n
    const cases: [number, number, number, number][] = [
      [0.1, 0.8, 786.80894304, 619.61074546],
      [0.5, 0.5, 17.35044702, 12.26476829],
      [0.5, 0.95, 53.94061434, 44.67998247],
      [1, 0.8, 9.93784993, 7.7276177],
      [3, 0.5, 2.49557984, 2.01105259],
    ];
    for (const [d, power, two, one] of cases) {
      expect(oneSampleN(d, power, 2)).toBeCloseTo(two, 4);
      expect(oneSampleN(d, power, 1)).toBeCloseTo(one, 4);
    }
    // the ratio Lakens plots: about 0.79 at 80% power, from 0.70 at 50% to 0.83 at 95% for small effects
    expect(directionalRatio(0.5, 0.8)).toBeCloseTo(0.78333163, 5);
    expect(directionalRatio(0.1, 0.5)).toBeCloseTo(0.70438525, 5);
    expect(directionalRatio(0.1, 0.95)).toBeCloseTo(0.83262432, 5);
  });

  it('the squared critical t is the critical F with df1 = 1', () => {
    expect(tCrit(0.05, 100)).toBeCloseTo(1.9839715185, 8);
    expect(tCrit(0.05, 100) ** 2).toBeCloseTo(3.9361429863, 7);
    expect(qf(0.95, 1, 100)).toBeCloseTo(3.9361429863, 7);
  });

  it('Type S errors as computed with pt', () => {
    // d = 0.1, 20 per group: power 0.061, 19% of significant results in the wrong direction
    const a = typeS(0.1, 20);
    expect(a.power).toBeCloseTo(0.0609591247, 8);
    expect(a.typeS).toBeCloseTo(0.1911819257, 7);
    const b = typeS(0.2, 10);
    expect(b.power).toBeCloseTo(0.0708213452, 8);
    expect(b.typeS).toBeCloseTo(0.120822945, 7);
    const c = typeS(0.5, 50);
    expect(c.power).toBeCloseTo(0.6968934055, 8);
    expect(c.typeS).toBeCloseTo(0.0000065813, 9);
  });

  it('Meehl’s forecasts as chances of a lucky hit', () => {
    const h = luckyHits();
    expect(h.someRain).toBeCloseTo(0.999654699316, 10);
    expect(h.sevenDays).toBeCloseTo(0.170029382249, 10);
    expect(h.namedDays).toBeCloseTo(4.91207387759e-7, 15);
  });

  it('the figure’s table agrees with the solver', () => {
    expect(RATIO_DS).toHaveLength(15);
    for (const i of [0, 4, 9, 14]) {
      expect(directionalRatio(RATIO_DS[i], 0.5)).toBeCloseTo(DIRECTIONAL_RATIOS['50'][i], 4);
      expect(directionalRatio(RATIO_DS[i], 0.95)).toBeCloseTo(DIRECTIONAL_RATIOS['95'][i], 4);
    }
    expect(directionalRatio(RATIO_DS[7], 0.8)).toBeCloseTo(DIRECTIONAL_RATIOS['80'][7], 4);
  });
});
