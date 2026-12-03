// The glass box of a CB-SEM fit: every quantity maximum likelihood goes through, from the sample covariance matrix S
// to the standard errors, computed by the built-in engine (cbsem.ts) for the results' Mathematics tab. Each piece is
// the one the engine uses, laid out for reading (Bollen 1989, chapters 4 and 8): the model's matrices
// Λ, B, Ψ and Θ; the implied covariance matrix Σ(θ) = Λ(I − B)⁻¹Ψ(I − B)⁻ᵀΛᵀ + Θ; the fitting function
// F_ML = log|Σ| + tr(SΣ⁻¹) − log|S| − p and its Fisher-scoring iterations; the test statistic N·F_ML and its degrees of
// freedom; RMSEA, CFI and TLI from it and the independence model; the information matrix and the standard errors.

import {
  bindSample,
  cbDerivatives,
  covForEstimator,
  estimateCb,
  fitEstimator,
  prepareCb,
  type CbIteration,
  type CbModel,
  type CbResult,
  type StartStrategy,
} from './cbsem';
import { cholesky, invert, invertPD, logDetPD, type Mat } from './linalg';
import { chisqCdf } from './stats';
import type { Dataset, MissingTreatment, ModelSpec } from './types';
import { deltaMatrix, quad, vechPairs, weightNT } from './vech';

/** One entry of a model matrix: its value, and the free parameter it is (index into params), or null when fixed. */
export interface GlassCell {
  value: number;
  free: number | null;
}
export interface GlassMatrix {
  rows: string[];
  cols: string[];
  cells: GlassCell[][];
}

/** A free parameter: where it sits, its start, estimate and standard error. */
export interface GlassParam {
  /** e.g. λ₂₁, β₂₁, ψ₁₁, θ₃₃ */
  symbol: string;
  /** what it is, in the model's names */
  label: string;
  matrix: 'Λ' | 'B' | 'Ψ' | 'Θ';
  start: number;
  est: number;
  se: number | null;
}

export interface GlassBox {
  n: number;
  /** observed variables, and the free parameters */
  p: number;
  t: number;
  /** p(p + 1)/2 sample moments (less those of fixed covariates) */
  moments: number;
  df: number;
  indicators: string[];
  constructs: string[];
  S: Mat;
  logDetS: number;
  matrices: { Lambda: GlassMatrix; B: GlassMatrix; Psi: GlassMatrix; Theta: GlassMatrix };
  params: GlassParam[];
  start: StartStrategy;
  trace: CbIteration[];
  converged: boolean;
  Sigma: Mat;
  /** the factors' variances and covariances the model implies, (I − B)⁻¹ Ψ (I − B)⁻ᵀ */
  factorCov: Mat;
  residual: Mat;
  /** F_ML at the estimates, term by term */
  fml: { logDetSigma: number; trace: number; logDetS: number; p: number; F: number };
  chisq: number;
  pValue: number;
  baseline: { chisq: number; df: number };
  rmsea: number;
  cfi: number;
  tli: number;
  /** the expected information of F_ML/2 per observation, Δᵀ W Δ, and the estimates' covariance matrix, its inverse / N */
  information: Mat;
  cov: Mat | null;
  /** the engine's own results for the same model, for the cross-check */
  result: CbResult;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (k: number) =>
  String(k)
    .split('')
    .map((d) => SUB[Number(d)])
    .join('');
/** Indices of a matrix entry as subscripts, comma-separated beyond 9 (λ₁₂, λ₁₀,₂). */
const subs = (i: number, j: number) =>
  i < 9 && j < 9 ? sub(i + 1) + sub(j + 1) : `${sub(i + 1)},${sub(j + 1)}`;

/** Why the glass box is not available for this model and these settings, or null. */
export function glassBoxBlocked(estimator: string, spec: ModelSpec): string | null {
  if (estimator !== 'ML')
    return 'The mathematics are shown for maximum likelihood (ML); choose ML in the settings to see them.';
  if (spec.moderations?.length)
    return 'The mathematics are shown for models without latent interactions.';
  return null;
}

/**
 * The glass box of the ML fit of `spec` to `data`. Throws what estimateCb throws for a model the built-in engine does
 * not estimate (those are fitted by lavaan in R).
 */
export function glassBox(data: Dataset, spec: ModelSpec, missing: MissingTreatment): GlassBox {
  const blocked = glassBoxBlocked('ML', spec);
  if (blocked) throw new Error(blocked);
  const result = estimateCb(data, spec, missing, 'ML');
  const input = prepareCb(data, spec, missing);
  const n = input.n;
  const S = covForEstimator(input.SN, n, 'ML');
  const cm: CbModel = bindSample(input.cm, S);
  const core = fitEstimator(cm, S, 'ML');
  const X = core.X;
  const { p, k, m } = cm;
  const indicators = m.indicatorNames;
  const constructs = m.constructs;
  const t = cm.params.length;
  const kx = cm.covariates.length;
  const moments = (p * (p + 1)) / 2 - (kx * (kx + 1)) / 2;

  // The model matrices, each entry marked free (its parameter) or fixed.
  const freeAt = new Map<string, number>();
  cm.params.forEach((d, a) => {
    const key =
      d.kind === 'loading'
        ? `L ${d.i} ${d.j}`
        : d.kind === 'regression' || d.kind === 'hoLoading'
          ? `B ${d.i} ${d.j}`
          : d.kind === 'lvcov'
            ? `P ${Math.min(d.i, d.j)} ${Math.max(d.i, d.j)}`
            : d.kind === 'residual'
              ? `T ${d.i} ${d.i}`
              : `T ${d.i} ${d.j}`;
    freeAt.set(key, a);
  });
  const cellsOf = (
    rows: number,
    cols: number,
    value: (i: number, j: number) => number,
    key: (i: number, j: number) => string,
  ) =>
    Array.from({ length: rows }, (_, i) =>
      Array.from({ length: cols }, (_, j) => ({
        value: value(i, j),
        free: freeAt.get(key(i, j)) ?? null,
      })),
    );
  const ThetaFull = Array.from({ length: p }, (_, i) =>
    Array.from({ length: p }, (_, j) => (i === j ? X.theta[i] : 0)),
  );
  for (const c of X.thetaCov) {
    ThetaFull[c.i][c.j] += c.v;
    ThetaFull[c.j][c.i] += c.v;
  }
  const lo = (i: number, j: number) => [Math.min(i, j), Math.max(i, j)].join(' ');
  const matrices = {
    Lambda: {
      rows: indicators,
      cols: constructs,
      cells: cellsOf(
        p,
        k,
        (i, j) => X.L[i][j],
        (i, j) => `L ${i} ${j}`,
      ),
    },
    B: {
      rows: constructs,
      cols: constructs,
      cells: cellsOf(
        k,
        k,
        (i, j) => X.B[i][j],
        (i, j) => `B ${i} ${j}`,
      ),
    },
    Psi: {
      rows: constructs,
      cols: constructs,
      cells: cellsOf(
        k,
        k,
        (i, j) => X.Psi[i][j],
        (i, j) => `P ${lo(i, j)}`,
      ),
    },
    Theta: {
      rows: indicators,
      cols: indicators,
      cells: cellsOf(
        p,
        p,
        (i, j) => ThetaFull[i][j],
        (i, j) => `T ${lo(i, j)}`,
      ),
    },
  };

  // The information matrix (per observation) and the estimates' covariance matrix.
  const pairs = vechPairs(p);
  const SigmaInv = invertPD(cholesky(X.Sigma)!);
  const Delta = deltaMatrix(cbDerivatives(cm, X), pairs);
  const information = quad(Delta, weightNT(SigmaInv, pairs));
  let cov: Mat | null = null;
  try {
    cov = invert(information).map((r) => r.map((v) => v / n));
  } catch {
    cov = null;
  }

  const startTheta = core.trace?.[0]?.theta ?? core.theta;
  const params: GlassParam[] = cm.params.map((d, a) => {
    const se = cov && cov[a][a] > 0 ? Math.sqrt(cov[a][a]) : null;
    const base = { start: startTheta[a], est: core.theta[a], se };
    if (d.kind === 'loading')
      return {
        ...base,
        matrix: 'Λ',
        symbol: `λ${subs(d.i, d.j)}`,
        label: `${indicators[d.i]} ← ${constructs[d.j]}`,
      };
    if (d.kind === 'regression' || d.kind === 'hoLoading')
      return {
        ...base,
        matrix: 'B',
        symbol: `β${subs(d.i, d.j)}`,
        label: `${constructs[d.i]} ← ${constructs[d.j]}`,
      };
    if (d.kind === 'lvcov')
      return {
        ...base,
        matrix: 'Ψ',
        symbol: `ψ${subs(d.i, d.j)}`,
        label:
          d.i === d.j
            ? `variance of ${constructs[d.i]}`
            : `${constructs[d.i]} ↔ ${constructs[d.j]}`,
      };
    if (d.kind === 'residual')
      return {
        ...base,
        matrix: 'Θ',
        symbol: `θ${subs(d.i, d.i)}`,
        label: `error variance of ${indicators[d.i]}`,
      };
    return {
      ...base,
      matrix: 'Θ',
      symbol: `θ${subs(d.i, d.j)}`,
      label: `errors of ${indicators[d.i]} ↔ ${indicators[d.j]}`,
    };
  });

  const IB = X.B.map((r, i) => r.map((v, j) => (i === j ? 1 : 0) - v));
  const IBinv = invert(IB);
  const factorCov = IBinv.map((_, i) =>
    IBinv.map((_, j) => {
      let v = 0;
      for (let a = 0; a < k; a++)
        for (let b = 0; b < k; b++) v += IBinv[i][a] * X.Psi[a][b] * IBinv[j][b];
      return v;
    }),
  );

  const logDetS = logDetPD(cholesky(S)!);
  let trSSi = 0;
  for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) trSSi += S[i][j] * SigmaInv[j][i];
  const fml = { logDetSigma: core.logDetSigma, trace: trSSi, logDetS, p, F: core.F };
  const df = moments - t;
  const chisq = n * core.F;
  const baseline = { chisq: result.fit.baselineChisq, df: result.fit.baselineDf };
  const rmsea = df > 0 ? Math.sqrt(Math.max((chisq - df) / (n * df), 0)) : 0;
  const t1 = Math.max(chisq - df, 0);
  const t2 = Math.max(chisq - df, baseline.chisq - baseline.df, 0);
  const cfi = t2 === 0 ? 1 : 1 - t1 / t2;
  const tli = df > 0 ? 1 - ((chisq - df) * baseline.df) / ((baseline.chisq - baseline.df) * df) : 1;

  return {
    n,
    p,
    t,
    moments,
    df,
    indicators,
    constructs,
    S,
    logDetS,
    matrices,
    params,
    start: core.start ?? 'fabin',
    trace: core.trace ?? [],
    converged: core.converged,
    Sigma: X.Sigma,
    factorCov,
    residual: S.map((r, i) => r.map((v, j) => v - X.Sigma[i][j])),
    fml,
    chisq,
    pValue: df > 0 ? 1 - chisqCdf(chisq, df) : NaN,
    baseline,
    rmsea,
    cfi,
    tli,
    information,
    cov,
    result,
  };
}

/** One term of an implied covariance: loading of the row variable × covariance of two factors × loading of the column variable. */
export interface EntryTerm {
  rowFactor: number;
  colFactor: number;
  rowLoading: number;
  factorCov: number;
  colLoading: number;
  value: number;
}

/** How Σ̂[i][j] is built from the diagram: its loading × factor (co)variance × loading terms, and the error (co)variance. */
export interface EntryExplanation {
  terms: EntryTerm[];
  error: number;
  implied: number;
  sample: number;
  residual: number;
}

/**
 * Σ̂[i][j] = Σ_a Σ_b Λ[i][a] · C[a][b] · Λ[j][b] + Θ[i][j], with C the factors' implied covariance matrix: the terms that
 * are not zero (a loading fixed at 0 drops its terms), for reading one entry of Σ̂ as path tracing.
 */
export function explainEntry(g: GlassBox, i: number, j: number): EntryExplanation {
  const L = g.matrices.Lambda.cells;
  const terms: EntryTerm[] = [];
  for (let a = 0; a < g.constructs.length; a++) {
    if (L[i][a].value === 0) continue;
    for (let b = 0; b < g.constructs.length; b++) {
      if (L[j][b].value === 0) continue;
      const value = L[i][a].value * g.factorCov[a][b] * L[j][b].value;
      terms.push({
        rowFactor: a,
        colFactor: b,
        rowLoading: L[i][a].value,
        factorCov: g.factorCov[a][b],
        colLoading: L[j][b].value,
        value,
      });
    }
  }
  const error = g.matrices.Theta.cells[i][j].value;
  return {
    terms,
    error,
    implied: g.Sigma[i][j],
    sample: g.S[i][j],
    residual: g.residual[i][j],
  };
}
