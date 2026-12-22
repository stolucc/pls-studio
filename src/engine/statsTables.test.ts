// The built-in engine's distributions (engine/stats.ts) against the NIST/SEMATECH e-Handbook of Statistical Methods,
// section 1.3.6.7: the critical values of Student's t (Table 1.3.6.7.2) and of χ² (Table 1.3.6.7.4, upper and lower
// tails) and the standard normal areas from 0 to z (Table 1.3.6.7.1), each to the three (t, χ²) or five (normal)
// decimals printed.

import { expect, it } from 'vitest';
import { near } from '../validation/record';
import { chisqCdf, chisqQuantile, normalP, qnorm, tTestP } from './stats';

const P = [0.9, 0.95, 0.975, 0.99, 0.995, 0.999];
// Table 1.3.6.7.2: t with P(T < t) as the column header
const T: [number, number[]][] = [
  [1, [3.078, 6.314, 12.706, 31.821, 63.657, 318.309]],
  [2, [1.886, 2.92, 4.303, 6.965, 9.925, 22.327]],
  [5, [1.476, 2.015, 2.571, 3.365, 4.032, 5.893]],
  [10, [1.372, 1.812, 2.228, 2.764, 3.169, 4.144]],
  [30, [1.31, 1.697, 2.042, 2.457, 2.75, 3.385]],
  [100, [1.29, 1.66, 1.984, 2.364, 2.626, 3.174]],
];
const NORMAL_ROW = [1.282, 1.645, 1.96, 2.326, 2.576, 3.09];
// Table 1.3.6.7.4: χ² with P(X < x) as the column header (upper tail; lower tail below)
const UPPER_P = [0.9, 0.95, 0.975, 0.99, 0.999];
const CHI_UPPER: [number, number[]][] = [
  [1, [2.706, 3.841, 5.024, 6.635, 10.828]],
  [2, [4.605, 5.991, 7.378, 9.21, 13.816]],
  [5, [9.236, 11.07, 12.833, 15.086, 20.515]],
  [10, [15.987, 18.307, 20.483, 23.209, 29.588]],
  [20, [28.412, 31.41, 34.17, 37.566, 45.315]],
  [50, [63.167, 67.505, 71.42, 76.154, 86.661]],
  [100, [118.498, 124.342, 129.561, 135.807, 149.449]],
];
const LOWER_P = [0.1, 0.05, 0.025, 0.01, 0.001];
const CHI_LOWER: [number, number[]][] = [
  [5, [1.61, 1.145, 0.831, 0.554, 0.21]],
  [10, [4.865, 3.94, 3.247, 2.558, 1.479]],
];

/** The t value with P(T < t) = p, found by bisection on the two-tailed p-value. */
function tQuantile(p: number, df: number): number {
  let lo = 0,
    hi = 1000;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (1 - tTestP(mid, df) / 2 < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

it('t, χ² and normal: the NIST/SEMATECH e-Handbook’s tables to every printed digit', () => {
  for (const [df, row] of T)
    row.forEach((t, j) => near(`t(${P[j]}, ${df})`, tQuantile(P[j], df), t, 0.0005));
  // the last row (df = ∞): normal quantiles
  NORMAL_ROW.forEach((z, j) => near(`z(${P[j]})`, qnorm(P[j]), z, 0.0005));
  for (const [df, row] of CHI_UPPER)
    row.forEach((x, j) => {
      near(`χ²(${UPPER_P[j]}, ${df})`, chisqQuantile(UPPER_P[j], df), x, 0.0005);
      near(`P(χ²_${df} < ${x})`, chisqCdf(x, df), UPPER_P[j], 0.0005 * 0.2);
    });
  for (const [df, row] of CHI_LOWER)
    row.forEach((x, j) =>
      near(`χ²(${LOWER_P[j]}, ${df})`, chisqQuantile(LOWER_P[j], df), x, 0.0005),
    );
  // Table 1.3.6.7.1: the area from 0 to z
  const AREA: [number, number][] = [
    [1, 0.34134],
    [1.64, 0.4495],
    [1.96, 0.475],
    [2.33, 0.4901],
    [2.58, 0.49506],
    [3, 0.49865],
  ];
  for (const [z, a] of AREA) near(`area 0 to ${z}`, 0.5 - normalP(z) / 2, a, 0.000005);
  expect(tTestP(0, 10)).toBeCloseTo(1, 12);
});
