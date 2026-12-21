// Krippendorff, K. (2011). Computing Krippendorff's Alpha-Reliability (Annenberg School for Communication,
// University of Pennsylvania): the worked examples, on the data the paper prints. A: binary data, two observers
// (Meg and Owen, ten units), α = .095. B: nominal data, two observers (Ben and Gerry, twelve units, values a–e),
// α = .692. C and D: four observers by twelve units with 7 of the 48 values missing (41 values, 40 pairable),
// α = .743 nominal, .815 ordinal, .849 interval and .797 ratio. Run with npm run test:webr.

import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { reliabilityR, type KrippLevel } from '../rengine/tests';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** Observers as columns, units as rows (the paper prints observers as rows); null is a missing value. */
const observers = (names: string[], rows: (number | null)[][]): Dataset => ({
  names,
  cols: names.map((_, j) => Float64Array.from(rows[j], (x) => (x === null ? NaN : x))),
});

const alpha = async (data: Dataset, krippLevel: KrippLevel) =>
  (
    await reliabilityR(data, {
      type: 'kripp',
      vars: data.names,
      confidence: 0.95,
      krippLevel,
      bootstrap: 0,
    })
  ).kripp!;

it('Krippendorff (2011), A: binary data, two observers (α = .095)', async () => {
  const data = observers(
    ['Meg', 'Owen'],
    [
      [0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
      [1, 1, 1, 0, 0, 1, 0, 0, 0, 0],
    ],
  );
  const r = await alpha(data, 'nominal');
  same('A: pairable values n = 2N', r.pairable, 20);
  near('A: α (.095)', r.alpha, 0.095, 0.0005 + 1e-9);
  // 1 − (n − 1) o01 / (n0 n1) = 1 − 19 · 4 / (14 · 6)
  near('A: α = 1 − 19 · 4 / 84', r.alpha, 1 - (19 * 4) / 84, 1e-12);
}, 300_000);

it('Krippendorff (2011), B: nominal data, two observers (α = .692)', async () => {
  // values a–e coded 1–5
  const data = observers(
    ['Ben', 'Gerry'],
    [
      [1, 1, 2, 2, 4, 3, 3, 3, 5, 4, 4, 1],
      [2, 1, 2, 2, 2, 3, 3, 3, 5, 4, 4, 4],
    ],
  );
  const r = await alpha(data, 'nominal');
  same('B: pairable values', r.pairable, 24);
  near('B: α (.692)', r.alpha, 0.692, 0.0005 + 1e-9);
  // ((n − 1) Σ o_cc − Σ n_c(n_c − 1)) / (n(n − 1) − Σ n_c(n_c − 1)), Σ o_cc = 18, n_c = 4, 6, 6, 6, 2
  const e = 4 * 3 + 6 * 5 + 6 * 5 + 6 * 5 + 2 * 1;
  near('B: α by the paper’s formula', r.alpha, (23 * 18 - e) / (24 * 23 - e), 1e-12);
}, 300_000);

it('Krippendorff (2011), C and D: four observers, missing values, each level of measurement', async () => {
  const data = observers(
    ['A', 'B', 'C', 'D'],
    [
      [1, 2, 3, 3, 2, 1, 4, 1, 2, null, null, null],
      [1, 2, 3, 3, 2, 2, 4, 1, 2, 5, null, 3],
      [null, 3, 3, 3, 2, 3, 4, 2, 2, 5, 1, null],
      [1, 2, 3, 3, 2, 4, 4, 1, 2, 5, 1, null],
    ],
  );
  const printed: Record<KrippLevel, number> = {
    nominal: 0.743,
    ordinal: 0.815,
    interval: 0.849,
    ratio: 0.797,
  };
  for (const level of ['nominal', 'ordinal', 'interval', 'ratio'] as const) {
    const r = await alpha(data, level);
    same(`C: pairable values (${level})`, r.pairable, 40);
    near(`D: α ${level} (${printed[level]})`, r.alpha, printed[level], 0.0005 + 1e-9);
  }
  // C's coincidence matrix: o_cc = 7, 10, 8, 4, 3; n_c = 9, 13, 10, 5, 3; n = 40.
  const e = 9 * 8 + 13 * 12 + 10 * 9 + 5 * 4 + 3 * 2;
  near(
    'C: α nominal by the paper’s formula',
    (await alpha(data, 'nominal')).alpha,
    (39 * 32 - e) / (40 * 39 - e),
    1e-12,
  );
}, 600_000);
