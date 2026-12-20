// Modification indices of the built-in CB-SEM engine: the score (Lagrange multiplier) test of freeing each parameter
// the model holds fixed or leaves out, at the maximum-likelihood estimates (Sörbom 1989; Bollen 1989, pp. 293-296).
//
// With F the ML discrepancy, g_c = ∂F/∂θ_c at the estimates (zero for the free parameters) and H the expected
// information of F, H_ab = tr(Σ⁻¹ ∂Σ/∂θ_a Σ⁻¹ ∂Σ/∂θ_b), the log-likelihood's score is −(n/2) g and its information
// (n/2) H, so the index of a fixed parameter c, after the free parameters θ are re-estimated, is
//
//   MI_c = n g_c² / (2 h_c),   h_c = H_cc − H_cθ H_θθ⁻¹ H_θc,
//
// and its expected parameter change EPC_c = −g_c / h_c (Saris, Satorra & Sörbom 1987). n is the χ²'s own (χ² = n F).
// The candidates are lavaan's: every cross-loading of an indicator on another factor, every regression between two
// constructs not in the model (either direction), every covariance between constructs and every covariance between
// indicators' residuals not estimated. `mplusScale`: MLM with the test statistic as Mplus's, whose indices are the ML
// ones divided by the model's scaling correction factor (Byrne 2012, Table 6.3).

import type { CbModel, Matrices, ParamDef } from './cbsem';
import { cholesky, invert, invertPD, type Mat } from './linalg';

export interface ModIndex {
  lhs: string;
  op: string;
  rhs: string;
  mi: number;
  epc: number;
  sepc: number;
}

const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const matVec = (M: Mat, v: number[]) => M.map((r) => dot(r, v));

/** The parameters lavaan's modindices() lists for a single-group model without means that this model does not estimate. */
function candidates(cm: CbModel): ParamDef[] {
  const { m, k, p } = cm;
  const cov = new Set(cm.covariates);
  // (single-indicator constructs are observed variables in lavaan: no loadings on them, no residuals of their own)
  const factor = (j: number) => m.blocks[j].length >= 2 && !cm.singleIndicator[j] && !cov.has(j);
  const loads = new Set<string>();
  m.blocks.forEach((b, j) => b.forEach((i) => loads.add(`${i},${j}`)));
  const has = new Set<string>();
  for (const d of cm.params) has.add(`${d.kind},${d.i},${d.j}`);
  for (const f of cm.fixedCoef ?? []) has.add(`${f.kind},${f.i},${f.j}`);
  for (const h of cm.ho) has.add(`regression,${h.child},${h.parent}`);
  for (const h of cm.ho) has.add(`hoLoading,${h.child},${h.parent}`);
  for (const f of cm.fixedPsi) has.add(`lvcov,${Math.min(f.i, f.j)},${Math.max(f.i, f.j)}`);
  for (const f of cm.fixedThetaCov ?? [])
    has.add(`rescov,${Math.min(f.i, f.j)},${Math.max(f.i, f.j)}`);
  const out: ParamDef[] = [];
  // (an indicator listed under several constructs is one observed variable: by name)
  const seen = new Set<string>();
  const indicators: number[] = [];
  m.indicatorNames.forEach((nm, i) => {
    if (seen.has(nm) || !factor(m.indicatorConstruct[i])) return;
    seen.add(nm);
    indicators.push(i);
  });
  const sameName = (i: number, j: number) => m.indicatorNames[i] === m.indicatorNames[j];
  for (let j = 0; j < k; j++) {
    if (!factor(j)) continue;
    for (const i of indicators)
      if (!m.blocks[j].some((b) => sameName(b, i)) && !loads.has(`${i},${j}`))
        out.push({ kind: 'loading', i, j });
  }
  for (let t = 0; t < k; t++)
    for (let f = 0; f < k; f++) {
      if (t === f || cov.has(t)) continue;
      if (!has.has(`regression,${t},${f}`) && !has.has(`hoLoading,${t},${f}`))
        out.push({ kind: 'regression', i: t, j: f });
    }
  for (let a = 0; a < k; a++)
    for (let b = a + 1; b < k; b++) {
      if (cov.has(a) || cov.has(b)) continue;
      if (!has.has(`lvcov,${a},${b}`)) out.push({ kind: 'lvcov', i: a, j: b });
    }
  for (let x = 0; x < indicators.length; x++)
    for (let y = x + 1; y < indicators.length; y++) {
      const a = Math.min(indicators[x], indicators[y]);
      const b = Math.max(indicators[x], indicators[y]);
      if (!has.has(`rescov,${a},${b}`) && a < p && b < p) out.push({ kind: 'rescov', i: a, j: b });
    }
  return out;
}

/**
 * Every modification index of the fitted ML model, largest first. `theta` are the estimates, `n` the χ²'s sample size
 * (χ² = n F), `scale` the divisor of Mplus's MLM indices (1 otherwise).
 */
/** dΣ/dθ of each parameter as c (u vᵀ + v uᵀ): the engine's own (cbsem.ts derivatives), passed in (no import cycle). */
export interface ModelFns {
  matrices: (cm: CbModel, theta: number[]) => Matrices;
  derivatives: (cm: CbModel, X: Matrices) => { u: number[]; v: number[]; c: number }[];
}

export function modificationIndices(
  fns: ModelFns,
  cm: CbModel,
  theta: number[],
  S: Mat,
  n: number,
  scale = 1,
): ModIndex[] {
  const { matrices, derivatives: cbDerivatives } = fns;
  const X = matrices(cm, theta);
  const P = invertPD(cholesky(X.Sigma)!);
  const PSP = P.map((r) => matVec(S, r)).map((r) => matVec(P, r));
  const W = P.map((r, i) => r.map((v, j) => v - PSP[i][j]));
  const free = cbDerivatives(cm, X);
  const cands = candidates(cm);
  const D = cbDerivatives({ ...cm, params: cands }, X);
  const Pu = (ds: typeof free) => ds.map((d) => matVec(P, d.u));
  const Pv = (ds: typeof free) => ds.map((d) => matVec(P, d.v));
  const fu = Pu(free);
  const fv = Pv(free);
  const h = (a: (typeof free)[number], au: number[], av: number[], b: (typeof free)[number]) =>
    2 * a.c * b.c * (dot(b.u, au) * dot(b.v, av) + dot(b.u, av) * dot(b.v, au));
  const q = free.length;
  const Htt: Mat = free.map((a, x) => free.map((b) => h(a, fu[x], fv[x], b)));
  const Hinv = invert(Htt);
  const { m } = cm;
  const sdInd = (i: number) => Math.sqrt(X.Sigma[i][i]);
  const sdLv = (j: number) => Math.sqrt(X.C[j][j]);
  const out: ModIndex[] = [];
  D.forEach((d, c) => {
    const du = matVec(P, d.u);
    const dv = matVec(P, d.v);
    const g = 2 * d.c * dot(d.u, matVec(W, d.v));
    const Hct = free.map((b) => h(d, du, dv, b));
    let hc = h(d, du, dv, d);
    for (let a = 0; a < q; a++) {
      let s = 0;
      for (let b = 0; b < q; b++) s += Hinv[a][b] * Hct[b];
      hc -= Hct[a] * s;
    }
    if (!(hc > 1e-10)) return;
    const mi = (n * g * g) / (2 * hc) / scale;
    const epc = -g / hc;
    const def = cands[c];
    let lhs: string, op: string, rhs: string, sepc: number;
    if (def.kind === 'loading') {
      [lhs, op, rhs] = [m.constructs[def.j], '=~', m.indicatorNames[def.i]];
      sepc = (epc * sdLv(def.j)) / sdInd(def.i);
    } else if (def.kind === 'regression') {
      [lhs, op, rhs] = [m.constructs[def.i], '~', m.constructs[def.j]];
      sepc = (epc * sdLv(def.j)) / sdLv(def.i);
    } else if (def.kind === 'lvcov') {
      [lhs, op, rhs] = [m.constructs[def.i], '~~', m.constructs[def.j]];
      sepc = epc / Math.sqrt(X.Psi[def.i][def.i] * X.Psi[def.j][def.j]);
    } else {
      [lhs, op, rhs] = [m.indicatorNames[def.i], '~~', m.indicatorNames[def.j]];
      sepc = epc / Math.sqrt(X.theta[def.i] * X.theta[def.j]);
    }
    out.push({ lhs, op, rhs, mi, epc, sepc });
  });
  return out.sort((a, b) => b.mi - a.mi);
}
