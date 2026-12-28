// Data with an exact sample covariance matrix, for tests whose textbook prints only moments: ML
// estimates, test statistics and modification indices depend on the data through the moments alone.
import { cholesky, invert, matMul, transpose } from './linalg';
import { mulberry32 } from './stats';

const standardNormals = (n: number, p: number, seed: number): number[][] => {
  const u = mulberry32(seed);
  const z: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < p; j++) {
      const r = Math.sqrt(-2 * Math.log(1 - u()));
      row.push(r * Math.cos(2 * Math.PI * u()));
    }
    z.push(row);
  }
  return z;
};

/** n rows whose sample covariance matrix is exactly S (as MASS::mvrnorm(empirical = TRUE)). */
export const exactData = (S: number[][], n: number, seed: number): number[][] => {
  const p = S.length;
  const z = standardNormals(n, p, seed);
  const means = Array.from({ length: p }, (_, j) => z.reduce((a, r) => a + r[j], 0) / n);
  const zc = z.map((r) => r.map((v, j) => v - means[j]));
  const C = Array.from({ length: p }, (_, a) =>
    Array.from({ length: p }, (_, b) => zc.reduce((s, r) => s + r[a] * r[b], 0) / (n - 1)),
  );
  const lc = cholesky(C);
  const ls = cholesky(S);
  if (!lc || !ls) throw new Error('covariance matrix not positive definite');
  // Whiten with the sample's own Cholesky factor, then colour with the target's.
  const whiten = transpose(invert(lc));
  const colour = transpose(ls);
  return matMul(matMul(zc, whiten), colour);
};
