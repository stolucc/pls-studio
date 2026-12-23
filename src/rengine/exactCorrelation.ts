// Test data with a given sample correlation matrix exactly, for checks against published examples that print only
// a correlation matrix or R² (the statistics then depend on the data only through it).

import type { Dataset } from '../engine/types';
import { cholesky, matMul, transpose } from '../engine/linalg';

/** n rows whose sample correlation matrix is C exactly: centred columns made orthonormal (Gram–Schmidt), times chol(C)ᵀ. */
export function exactCorrelation(C: number[][], n: number, seed0 = 7): number[][] {
  let seed = seed0;
  const u = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const q: number[][] = [];
  for (let j = 0; j < C.length; j++) {
    let v = Array.from({ length: n }, u);
    const m = v.reduce((a, b) => a + b, 0) / n;
    v = v.map((x) => x - m);
    for (const w of q) {
      const d = v.reduce((a, x, i) => a + x * w[i], 0);
      v = v.map((x, i) => x - d * w[i]);
    }
    const len = Math.sqrt(v.reduce((a, x) => a + x * x, 0));
    q.push(v.map((x) => x / len));
  }
  const L = cholesky(C);
  if (!L) throw new Error('The correlation matrix is not positive definite.');
  return matMul(transpose(q), transpose(L));
}

/** The rows as a dataset with these column names. */
export const asDataset = (names: string[], x: number[][]): Dataset => ({
  names,
  cols: names.map((_, j) => Float64Array.from(x, (row) => row[j])),
});
