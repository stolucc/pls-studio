// Meta-analysis for the statistical-inference lessons (after Lakens, Improving Your Statistical Inferences, chapter
// 11), computed as metafor computes it: escalc's effect sizes (Hedges' g, the log odds ratio) with their sampling
// variances, the fixed (equal) effect model by inverse-variance weights, and the random-effects model and
// meta-regression with τ² by REML (Fisher scoring), Cochran's Q, I² and the test of moderators.

import { chisqCdf, pnorm, qnorm } from '../engine/stats';
import { hedgesJ, randomSource } from './inference';

export interface EffectSize {
  yi: number;
  vi: number;
}

/** escalc(measure = "SMD"): Hedges' g with metafor's large-sample variance 1/n₁ + 1/n₂ + g² / (2(n₁ + n₂)). */
export function hedgesG(
  m1: number,
  sd1: number,
  n1: number,
  m2: number,
  sd2: number,
  n2: number,
): EffectSize {
  const sp = Math.sqrt(((n1 - 1) * sd1 * sd1 + (n2 - 1) * sd2 * sd2) / (n1 + n2 - 2));
  const g = hedgesJ(n1 + n2 - 2) * ((m1 - m2) / sp);
  return { yi: g, vi: 1 / n1 + 1 / n2 + (g * g) / (2 * (n1 + n2)) };
}

/** escalc(measure = "OR"): log odds ratio of a 2 × 2 table and its variance 1/A + 1/B + 1/C + 1/D. */
export const logOddsRatio = (a: number, b: number, c: number, d: number): EffectSize => ({
  yi: Math.log((a * d) / (b * c)),
  vi: 1 / a + 1 / b + 1 / c + 1 / d,
});

export interface MetaResult {
  /** Coefficients: the pooled effect, then any moderators. */
  b: number[];
  se: number[];
  z: number[];
  p: number[];
  ci: [number, number][];
  tau2: number;
  /** Cochran's Q (residual heterogeneity, for a meta-regression), its df and p. */
  Q: number;
  df: number;
  Qp: number;
  /** I² in percent, metafor's definition τ² / (τ² + s²) with s² the typical sampling variance. */
  I2: number;
  /** Wald test of the moderators (no moderators: undefined). */
  QM?: number;
  QMp?: number;
  /** The weight of each study, in percent. */
  weights: number[];
}

/** Solve A x = b for a small symmetric positive definite A (Gaussian elimination). */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

const inverse = (A: number[][]) =>
  A.map((_, j) =>
    solve(
      A,
      A.map((__, i) => (i === j ? 1 : 0)),
    ),
  ).map((col, j, cols) => col.map((_, i) => cols[i][j]));

/** Weighted least squares at τ²: coefficients, their covariance, and the matrix P = W − W X (X'WX)⁻¹ X' W. */
function wls(y: number[], v: number[], X: number[][], tau2: number) {
  const k = y.length;
  const p = X[0].length;
  const w = v.map((vi) => 1 / (vi + tau2));
  const XtWX = Array.from({ length: p }, (_, a) =>
    Array.from({ length: p }, (__, c) => X.reduce((s, row, i) => s + row[a] * w[i] * row[c], 0)),
  );
  const XtWy = Array.from({ length: p }, (_, a) =>
    X.reduce((s, row, i) => s + row[a] * w[i] * y[i], 0),
  );
  const cov = inverse(XtWX);
  const b = cov.map((row) => row.reduce((s, c, j) => s + c * XtWy[j], 0));
  const P = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (__, j) => {
      let s = 0;
      for (let a = 0; a < p; a++) for (let c = 0; c < p; c++) s += X[i][a] * cov[a][c] * X[j][c];
      return (i === j ? w[i] : 0) - w[i] * s * w[j];
    }),
  );
  return { w, b, cov, P };
}

/**
 * metafor's rma: the fixed (equal) effect model ('FE') or the random-effects model with τ² by REML ('REML', the
 * default), optionally with moderators (rows of X without the intercept, which is added).
 */
export function rma(
  studies: EffectSize[],
  method: 'REML' | 'FE' = 'REML',
  moderators?: number[][],
  level = 0.95,
): MetaResult {
  const y = studies.map((s) => s.yi);
  const v = studies.map((s) => s.vi);
  const k = y.length;
  const X = y.map((_, i) => [1, ...(moderators ? moderators[i] : [])]);
  const p = X[0].length;

  let tau2 = 0;
  if (method === 'REML' && k > p) {
    // Fisher scoring on the restricted likelihood: score −½ tr(P) + ½ y'PPy, information ½ tr(PP)
    for (let it = 0; it < 200; it++) {
      const { P } = wls(y, v, X, tau2);
      const Py = P.map((row) => row.reduce((s, c, j) => s + c * y[j], 0));
      let trP = 0;
      let trPP = 0;
      for (let i = 0; i < k; i++) {
        trP += P[i][i];
        for (let j = 0; j < k; j++) trPP += P[i][j] * P[j][i];
      }
      const score = -0.5 * trP + 0.5 * Py.reduce((s, c) => s + c * c, 0);
      const next = Math.max(0, tau2 + score / (0.5 * trPP));
      if (Math.abs(next - tau2) < 1e-12) {
        tau2 = next;
        break;
      }
      tau2 = next;
    }
  }

  const fit = wls(y, v, X, tau2);
  const se = fit.cov.map((row, i) => Math.sqrt(row[i]));
  const z = fit.b.map((b, i) => b / se[i]);
  const crit = qnorm(1 - (1 - level) / 2);

  // Cochran's Q from the fixed-effect weights, and the typical sampling variance for I²
  const fe = wls(y, v, X, 0);
  const Q = y.reduce((s, yi, i) => {
    const pred = X[i].reduce((a, x, j) => a + x * fe.b[j], 0);
    return s + fe.w[i] * (yi - pred) ** 2;
  }, 0);
  const trP0 = fe.P.reduce((s, row, i) => s + row[i], 0);
  const s2 = (k - p) / trP0;

  let QM: number | undefined;
  if (p > 1) {
    const sub = fit.cov.slice(1).map((row) => row.slice(1));
    const bm = fit.b.slice(1);
    const x = solve(sub, bm);
    QM = bm.reduce((s, b, i) => s + b * x[i], 0);
  }
  const wsum = fit.w.reduce((a, b) => a + b, 0);
  return {
    b: fit.b,
    se,
    z,
    p: z.map((zi) => 2 * pnorm(-Math.abs(zi))),
    ci: fit.b.map((b, i) => [b - crit * se[i], b + crit * se[i]] as [number, number]),
    tau2,
    Q,
    df: k - p,
    Qp: k > p ? chisqUpper(Q, k - p) : 1,
    I2: (100 * tau2) / (tau2 + s2),
    QM,
    QMp: QM === undefined ? undefined : chisqUpper(QM, p - 1),
    weights: fit.w.map((w) => (100 * w) / wsum),
  };
}

/** Upper tail of the chi-square distribution. */
const chisqUpper = (x: number, df: number) => (x <= 0 ? 1 : 1 - chisqCdf(x, df));

export interface SimulatedStudy extends EffectSize {
  n: number;
  /** This study's true effect (the same for all without heterogeneity). */
  delta: number;
}

/**
 * k two-group studies with n per group drawn between nLo and nHi, true effects normal around d with SD τ, as
 * Lakens's loops simulate them. Each study's means and SDs are drawn exactly as raw scores would give them.
 */
export function simulateStudies(
  k: number,
  d: number,
  tau: number,
  seed: number,
  nLo = 30,
  nHi = 100,
): SimulatedStudy[] {
  const r = randomSource(seed);
  const out: SimulatedStudy[] = [];
  for (let i = 0; i < k; i++) {
    const n = nLo + Math.floor(r.uniform() * (nHi - nLo + 1));
    const delta = d + tau * r.normal();
    const m1 = delta + r.normal() / Math.sqrt(n);
    const m2 = r.normal() / Math.sqrt(n);
    // (n − 1) s² ~ χ²(n − 1) = 2 · Gamma((n − 1) / 2)
    const sd1 = Math.sqrt((2 * r.gamma((n - 1) / 2)) / (n - 1));
    const sd2 = Math.sqrt((2 * r.gamma((n - 1) / 2)) / (n - 1));
    out.push({ ...hedgesG(m1, sd1, n, m2, sd2, n), n, delta });
  }
  return out;
}
