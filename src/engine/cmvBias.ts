// Common method bias in regression estimates, analytically (Siemsen, Roth & Oliveira 2010, Organizational Research
// Methods 13(3)): every measure is its latent variable plus b times one method factor M, uncorrelated with the
// latent variables; latent variables and M standardised. The probability limits of the OLS estimates:
//  - linear (Equations 7, 8, 13, 15, 16, 18 as special cases): with Σ the predictors' correlations, c their
//    correlations with Z, b their method loadings and bZ the outcome's, the true slopes Σ⁻¹c and the observed
//    (Σ + b bᵀ)⁻¹ (c + b bZ);
//  - the observed correlation of one predictor with Z (Equation 11);
//  - quadratic term: true / observed = (1 + bX²)² (Equation 22);
//  - interaction term: true / observed (Equation 26).
// A share of method variance P converts to a loading by b = √(P / (1 − P)) (the Technical Appendix, standardised).

import { cholesky, solve, type Mat } from './linalg';

/** The method loading of a measure with share P of method variance (latent variable and M standardised). */
export const loadingOf = (share: number) => Math.sqrt(share / (1 - share));
/** The share of method variance of a measure with method loading b. */
export const shareOf = (b: number) => (b * b) / (1 + b * b);

export interface LinearCmv {
  /** Correlations of the latent predictors (K × K, unit diagonal). */
  sigma: Mat;
  /** Correlations of the latent predictors with the latent outcome. */
  rz: number[];
  /** Method loadings of the predictors' measures and of the outcome's. */
  b: number[];
  bz: number;
}
export interface LinearCmvResult {
  /** True standardised slopes (Σ⁻¹c) and the slopes the measures give in large samples. */
  trueSlopes: number[];
  observedSlopes: number[];
  /** The true model's R² (must be below 1). */
  r2: number;
  /** One predictor: the true and the observed correlation (Equations 10 and 11). */
  trueR?: number;
  observedR?: number;
}

/** Why the latent correlations are impossible (null when they are fine). */
export function linearCmvProblem(m: Pick<LinearCmv, 'sigma' | 'rz'>): string | null {
  if (!cholesky(m.sigma)) return 'The predictors’ correlations are not positive definite.';
  const r2 = m.rz.reduce((s, r, i) => s + r * solve(m.sigma, m.rz)[i], 0);
  if (!(r2 < 1)) return 'These correlations with the outcome imply R² ≥ 1.';
  return null;
}

export function linearCmv(m: LinearCmv): LinearCmvResult {
  const k = m.rz.length;
  const trueSlopes = solve(m.sigma, m.rz);
  const observedSigma = m.sigma.map((row, i) => row.map((v, j) => v + m.b[i] * m.b[j]));
  const observedC = m.rz.map((r, i) => r + m.b[i] * m.bz);
  const observedSlopes = solve(observedSigma, observedC);
  const r2 = m.rz.reduce((s, r, i) => s + r * trueSlopes[i], 0);
  const out: LinearCmvResult = { trueSlopes, observedSlopes, r2 };
  if (k === 1) {
    out.trueR = m.rz[0];
    out.observedR = (m.rz[0] + m.b[0] * m.bz) / Math.sqrt((1 + m.b[0] ** 2) * (1 + m.bz ** 2));
  }
  return out;
}

/** Equation 22: the true quadratic effect over the observed one, V[X] = V[M] = 1. */
export const quadraticDeflation = (bx: number) => (1 + bx * bx) ** 2;

/** Equation 26: the true interaction effect over the observed one, V[X] = V[Y] = V[M] = 1. */
export function interactionDeflation(bx: number, by: number, rxy: number) {
  const base = 1 + rxy * rxy;
  return (base + bx * bx + 2 * bx * by * rxy + by * by + 2 * bx * bx * by * by) / base;
}

/** Equation 18's heuristic: with equal method effects and equal correlations r with the outcome, common method
 *  bias turns from inflation to deflation at K* = 1 / r predictors. */
export const deflationPoint = (r: number) => 1 / r;
