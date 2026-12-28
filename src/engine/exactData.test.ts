import { describe, expect, it } from 'vitest';
import { exactData } from './exactData';

describe('exactData', () => {
  it('gives rows whose sample covariance matrix (n − 1) is the target, with zero means', () => {
    const S = [
      [4, 1.2, -0.6],
      [1.2, 2.25, 0.3],
      [-0.6, 0.3, 1],
    ];
    const n = 50;
    const rows = exactData(S, n, 7);
    expect(rows).toHaveLength(n);
    for (let a = 0; a < 3; a++) {
      const mean = rows.reduce((s, r) => s + r[a], 0) / n;
      expect(Math.abs(mean)).toBeLessThan(1e-12);
      for (let b = 0; b < 3; b++) {
        const c = rows.reduce((s, r) => s + r[a] * r[b], 0) / (n - 1);
        expect(c).toBeCloseTo(S[a][b], 10);
      }
    }
    // the same seed gives the same rows
    expect(exactData(S, n, 7)).toEqual(rows);
  });
  it('refuses a matrix that is not positive definite', () => {
    expect(() =>
      exactData(
        [
          [1, 2],
          [2, 1],
        ],
        10,
        1,
      ),
    ).toThrow(/positive definite/);
  });
});
