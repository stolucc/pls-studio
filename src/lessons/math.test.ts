// The lessons' arithmetic (math.ts): against values worked out by hand, and the simulated samples' moments against
// the model's.

import { describe, expect, it } from 'vitest';
import { correlation, covariance, mean, normals, regressionSample, variance } from './math';

describe('the lessons’ arithmetic', () => {
  it('computes variance, covariance and correlation as the lessons do by hand', () => {
    // the exercises of lesson 1
    expect(variance([2, 4, 6])).toBeCloseTo(8 / 3, 12);
    expect(variance([2, 4, 6], 'N-1')).toBeCloseTo(4, 12);
    expect(covariance([1, 2, 3], [2, 2, 5])).toBeCloseTo(1, 12);
    expect(mean([1, 2, 3, 6])).toBe(3);
    expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 12);
    expect(correlation([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1, 12);
  });

  it('draws the same standard normals from a seed', () => {
    const z = normals(20000, 7);
    expect(normals(20000, 7)).toEqual(z);
    expect(normals(10, 8)).not.toEqual(z.slice(0, 10));
    expect(mean(z)).toBeCloseTo(0, 1);
    expect(variance(z)).toBeCloseTo(1, 1);
  });

  it('simulates Y = βX + e with the covariances the model implies, up to sampling error', () => {
    const n = 20000;
    const z = { x: normals(n, 1), e: normals(n, 2) };
    const { x, y } = regressionSample(z, 0.5, 4, 3);
    // Cov(X, Y) = β Var(X) = 2; Var(Y) = β² Var(X) + Var(e) = 4
    expect(covariance(x, y)).toBeCloseTo(2, 0);
    expect(variance(y)).toBeCloseTo(4, 0);
    expect(Math.abs(covariance(x, y) - 2)).toBeLessThan(0.1);
    expect(Math.abs(variance(y) - 4)).toBeLessThan(0.15);
  });
});
