// Kuiper, Hoijtink & Silvapulle (2011), "An Akaike-type information criterion for model selection under inequality
// constraints", Biometrika 98(2), 495-501, section 3 and Table 1: the GORIC of four hypotheses on the mean age at
// which infants first walked in Zelazo, Zelazo & Kolb's (1972) four groups (Silvapulle & Sen 2005, p. 34; restriktor's
// ZelazoKolb1972). The paper's θ1..θ4 are active exercise (n 6), passive exercise (6), no exercise (5) and the
// weekly-checked control group (6). H2 has four inequalities of rank 3 (θ2 ≤ θ4 is linearly dependent on the other
// three but not implied by them); restriktor 0.6-50 dropped it when computing the level probabilities (penalty 3.82),
// restriktor 0.7 keeps it (3.62, as printed). Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { hypMeansR, meanNames, type HypMeansInput } from './hypotheses';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const GROUPS = ['Active', 'Passive', 'No', 'Control'];
/** Age (months) at first walking, by group (Zelazo, Zelazo & Kolb 1972). */
const AGES: number[][] = [
  [9, 9.5, 9.75, 10, 13, 9.5],
  [11, 10, 10, 11.75, 10.5, 15],
  [13.25, 11.5, 12, 13.5, 11.5],
  [11.5, 12, 9, 11.5, 13.25, 13],
];
const walking = (): Dataset => {
  const age = AGES.flat();
  const group = AGES.flatMap((a, g) => a.map(() => g + 1));
  return {
    names: ['age', 'group'],
    cols: [Float64Array.from(age), Float64Array.from(group)],
    categories: { group: GROUPS },
  };
};

// One hypothesis per line, as the card takes them; θ1..θ4 = groupActive, groupPassive, groupNo, groupControl.
const HYPOTHESES = [
  'groupActive = groupPassive = groupNo = groupControl',
  'groupActive < groupPassive < groupControl < groupNo',
  'groupActive < groupNo; groupPassive < groupNo; groupActive < groupControl; groupPassive < groupControl',
].join('\n');

const input: HypMeansInput = {
  outcome: 'age',
  factors: ['group'],
  text: HYPOTHESES,
  method: 'gorica',
  comparison: 'unconstrained',
  standardized: false,
  fraction: 1,
  seed: 100,
};

describe('Kuiper, Hoijtink & Silvapulle (2011): GORIC of the walking-exercise hypotheses (Table 1)', () => {
  beforeEach(() =>
    cite({
      label:
        'Kuiper, R. M., Hoijtink, H., & Silvapulle, M. J. (2011). An Akaike-type information criterion for model selection under inequality constraints. Biometrika, 98(2), 495-501: Table 1',
      url: 'https://dx.doi.org/10.1093/biomet/asr002',
    }),
  );

  it('names the four group means', () => {
    expect(meanNames(walking(), ['group'])).toEqual([
      'groupActive',
      'groupPassive',
      'groupNo',
      'groupControl',
    ]);
  });

  it('penalty, log-likelihood and GORIC of H0, H1, H2 and Hu as printed', async () => {
    const r = await hypMeansR(walking(), input);
    const g = r.gorica!;
    expect(g.models).toEqual(['H1', 'H2', 'H3', 'unconstrained']);
    // Table 1: [penalty, log-likelihood, GORIC], printed to two decimals.
    const TABLE1: [number, number, number][] = [
      [2.0, -43.36, 90.73],
      [3.1, -40.01, 86.23],
      [3.61, -40.01, 87.25],
      [5.0, -40.01, 90.03],
    ];
    TABLE1.forEach(([penalty, loglik, goric], k) => {
      const h = ['H0', 'H1', 'H2', 'Hu'][k];
      near(`${h} log-likelihood`, g.loglik[k], loglik, 0.0051);
      // H1's and H2's penalties come from simulated level probabilities (restriktor's own draws, seed 100):
      // within .02 of the printed values (Monte Carlo error and rounding); H0's and Hu's are exact.
      near(`${h} penalty`, g.penalty[k], penalty, k === 0 || k === 3 ? 1e-9 : 0.02);
      // The GORIC is -2 (log-likelihood - penalty): the printed value carries the rounding of both.
      near(`${h} GORIC`, g.gorica[k], goric, k === 0 || k === 3 ? 0.0051 : 0.045);
    });
    // "model H1 fits better than the other three"
    expect(g.gorica.indexOf(Math.min(...g.gorica))).toBe(1);
  }, 600_000);

  it('H2 keeps its fourth inequality: the penalty is not that of the first three alone (3.82)', async () => {
    const r = await hypMeansR(walking(), input);
    const three = await hypMeansR(walking(), {
      ...input,
      text: 'groupActive < groupNo; groupPassive < groupNo; groupActive < groupControl',
    });
    expect(r.gorica!.penalty[2]).toBeLessThan(3.7);
    near('the first three inequalities alone', three.gorica!.penalty[0], 3.81, 0.02);
  }, 600_000);
});
