// Population models for Monte Carlo studies. All variables are standardised.
//
// Common factor j: x = λ η + ε, Var ε = 1 − λ².
// Composite j (Dijkstra & Henseler's composite model): indicators with an
// unrestricted within-block correlation matrix Σ_jj (here: equal correlation
// r), η = wᵀx with wᵀΣ_jj w = 1; cross-block covariances Σ_jj w ρ wᵀ Σ_kk.
// Constructs: exogenous correlations as given; η_t = Σ β η_f + ζ_t with
// Var ζ_t = 1 − R²_t so every construct has unit variance.
// Latent interactions (Chin et al. 2003): η_t also gains v (η_a η_b − φ_ab) for two exogenous common factors a
// and b. With normal factors the centred product is uncorrelated with every exogenous construct; it adds
// v² Var(η_a η_b) to R²_t and is passed on to the constructs η_t affects (cov(η, product) is tracked so that
// chains and shared products keep unit variances), and the data are drawn from the constructs' scores
// (generateLatent in mc.R).

import { cholesky, solve, zeros, type Mat } from './linalg';
import { fleishman, valeMaurelli, type ValeMaurelli } from './nonnormal';
import { mulberry32 } from './stats';
import type { ConstructType, Dataset, ModelSpec } from './types';

export interface PopConstruct {
  name: string;
  type: ConstructType;
  indicators: string[];
  /** Common factors: standardised loadings, one per indicator. */
  loadings?: number[];
  /** Composites: relative weights (rescaled so the composite has unit variance). */
  weights?: number[];
  /** Composites: equal correlation among the block's indicators. */
  withinCor?: number;
  /** Composites: the full correlation matrix of the block's indicators, in place of withinCor. */
  withinMatrix?: number[][];
  /** Overrides of the population-wide indicator skewness / excess kurtosis. */
  skew?: number;
  kurtosis?: number;
  /**
   * In the population only (a misspecification): a common factor with no indicators of its own, acting through
   * cross-loadings, its correlations and paths, and left out of the model the replications are estimated with
   * (Bandalos 2002's secondary factor).
   */
  omitted?: boolean;
}

export interface PopulationSpec {
  constructs: PopConstruct[];
  /** Structural paths; `omitted`: in the population but left out of the model the replications are estimated with. */
  paths: { from: string; to: string; value: number; omitted?: boolean }[];
  /**
   * Correlations between exogenous constructs (0 when not listed); `omitted`: in the population but fixed at 0 in
   * the model the replications are estimated with (CB-SEM; PLS estimates no such parameter).
   */
  exoCor: { a: string; b: string; value: number; omitted?: boolean }[];
  /** Indicator skewness and excess kurtosis (Vale–Maurelli); normal when both are 0 or omitted. */
  skew?: number;
  kurtosis?: number;
  /**
   * How non-normal indicators are generated: 'vale-maurelli' (the default) keeps the population correlations;
   * 'fleishman' applies Fleishman's polynomial to each indicator of multivariate normal data without correcting
   * the correlations, as Goodhue et al. (2012, Appendix D) did, which lowers them.
   */
  nonnormal?: 'vale-maurelli' | 'fleishman';
  /**
   * A common-factor indicator also loading on another construct (standardised). Misspecification unless
   * `estimated`: then CB-SEM frees it in the model the replications are estimated with (lavaan, R engine; PLS and
   * sum scores still leave it out).
   */
  crossLoadings?: { indicator: string; construct: string; value: number; estimated?: boolean }[];
  /** Misspecification: correlations between the errors of two common-factor indicators, not estimated. */
  errorCors?: { a: string; b: string; value: number }[];
  /**
   * Latent interactions: the centred product of the exogenous common factors a and b (a = b: a quadratic term)
   * acting on `to` with coefficient `value` (normal data, common factors only; the R engine only).
   */
  interactions?: PopInteraction[];
}

export interface PopInteraction {
  a: string;
  b: string;
  to: string;
  value: number;
}

/** An interaction term's name (as the app's interactionName, without its quadratic special case). */
export const interactionTerm = (x: Pick<PopInteraction, 'a' | 'b'>) => `${x.a} × ${x.b}`;

export interface Population {
  names: string[];
  Sigma: Mat;
  /** Population construct correlation matrix. */
  Phi: Mat;
  constructs: string[];
  /** True standardised path coefficients [from][to]. */
  paths: number[][];
  /** Paths in the model [from][to], including those with population value 0. */
  specified: boolean[][];
  /** True standardised indirect effects [from][to]. */
  indirect: number[][];
  r2: (number | null)[];
  /** Marker (first-indicator) loading or composite loading, for CB-SEM's unstandardised metric. */
  markerLoading: number[];
  /** Each indicator's standardised loading on its own construct (a composite's indicator: its composite loading). */
  loadings: number[];
  /** Correlations between exogenous constructs that the specification gives and the model estimates (zero ones
   *  included, omitted ones not), as [a, b] indices. */
  covariances: { a: number; b: number; value: number }[];
  /** Non-normal generation (null: multivariate normal). */
  vm: ValeMaurelli | null;
  /** The estimated model differs from the population (cross-loadings, error correlations, omitted paths or
   *  exogenous correlations). */
  misspecified: boolean;
  /** Indicator indices (into names) of each construct's block. */
  blocks: number[][];
  /** Common-factor constructs (false: composites). */
  factor: boolean[];
  /** Constructs in the population only (PopConstruct.omitted). */
  omitted: boolean[];
  /** Covariances of the indicators with the constructs, ΛΦ [indicator][construct] (constructs have variance 1). */
  indicatorCov: Mat;
  /** Latent interactions as construct indices, with the standardised coefficient v·sd(η_a η_b). */
  interactions: { a: number; b: number; to: number; value: number; standardised: number }[];
  /**
   * With interactions, what drawing the constructs' scores needs: Λ [indicator][construct], error variances θ,
   * B [to][from], residual variances ψ (exogenous: 0), the constructs in causal order and which are exogenous
   * (null without).
   */
  latent: {
    Lambda: Mat;
    theta: number[];
    B: Mat;
    psi: number[];
    order: number[];
    exogenous: boolean[];
  } | null;
}

export function buildPopulation(pop: PopulationSpec): Population {
  const C = pop.constructs.map((c) => c.name);
  const J = C.length;
  const idx = new Map(C.map((n, i) => [n, i]));
  const omitted = pop.constructs.map((c) => c.omitted === true);
  for (const c of pop.constructs)
    if (c.omitted && (c.type !== 'factor' || c.indicators.length))
      throw new Error(
        `"${c.name}", in the population only, must be a common factor without indicators.`,
      );
  const B = zeros(J, J); // B[to][from]
  const inPopulation = zeros(J, J).map((r) => r.map(() => false)); // [from][to]
  const specified = zeros(J, J).map((r) => r.map(() => false)); // [from][to]: estimated
  for (const p of pop.paths) {
    const f = idx.get(p.from),
      t = idx.get(p.to);
    if (f === undefined || t === undefined)
      throw new Error(`Population path ${p.from} → ${p.to} references an unknown construct.`);
    B[t][f] = p.value;
    inPopulation[f][t] = true;
    if (!p.omitted && !omitted[f] && !omitted[t]) specified[f][t] = true;
  }
  // A path with population value 0 is still part of the model (Type I error).
  const preds = C.map((_, t) => C.map((__, f) => f).filter((f) => inPopulation[f][t]));
  const exo = preds.map((P) => P.length === 0);

  // Topological order.
  const order: number[] = [];
  const state = new Array<number>(J).fill(0);
  const visit = (j: number) => {
    if (state[j] === 2) return;
    if (state[j] === 1) throw new Error('The population structural model contains a cycle.');
    state[j] = 1;
    preds[j].forEach(visit);
    state[j] = 2;
    order.push(j);
  };
  // (every exogenous construct first: an endogenous construct's covariances are computed with the constructs placed
  // before it, so an exogenous one placed after it, correlated with its predictors, would be left uncorrelated)
  C.forEach((_, j) => {
    if (exo[j]) visit(j);
  });
  C.forEach((_, j) => visit(j));

  const Phi = zeros(J, J);
  for (let j = 0; j < J; j++) Phi[j][j] = 1;
  const covariances: Population['covariances'] = [];
  for (const r of pop.exoCor) {
    // (refused rather than left out: the correlation the user set would silently not be in the population)
    const [a, b] = [r.a, r.b].map((name) => {
      const j = idx.get(name);
      if (j === undefined)
        throw new Error(`An exogenous correlation names an unknown construct "${name}".`);
      return j;
    });
    if (a === b)
      throw new Error(`An exogenous correlation needs two different constructs ("${r.a}").`);
    for (const j of [a, b])
      if (!exo[j])
        throw new Error(
          `The correlation of ${r.a} and ${r.b}: ${C[j]} is not exogenous (it has paths into it).`,
        );
    Phi[a][b] = Phi[b][a] = r.value;
    if (!r.omitted && !omitted[a] && !omitted[b]) covariances.push({ a, b, value: r.value });
  }
  const interactions = (pop.interactions ?? []).map((x) => {
    const [a, b, to] = [x.a, x.b, x.to].map((name) => {
      const j = idx.get(name);
      if (j === undefined) throw new Error(`An interaction names an unknown construct "${name}".`);
      return j;
    });
    const term = interactionTerm(x);
    if (!exo[a] || !exo[b])
      throw new Error(
        `Interaction ${term}: both constructs must be exogenous (no paths into them).`,
      );
    if (exo[to])
      throw new Error(`Interaction ${term}: "${x.to}" needs a path from another construct.`);
    if (to === a || to === b)
      throw new Error(`Interaction ${term} cannot act on its own construct.`);
    if (!Number.isFinite(x.value)) throw new Error(`Interaction ${term} needs a value.`);
    return { a, b, to, value: x.value };
  });
  // (A × B and B × A are the same product.)
  interactions.forEach((x, i) => {
    const twice = interactions
      .slice(0, i)
      .some(
        (y) =>
          y.to === x.to &&
          Math.min(y.a, y.b) === Math.min(x.a, x.b) &&
          Math.max(y.a, y.b) === Math.max(x.a, x.b),
      );
    if (twice)
      throw new Error(`Interaction ${C[x.a]} × ${C[x.b]} on "${C[x.to]}" is listed twice.`);
    // Main effects (the estimation models need every construct in the structural model; a product without its
    // constructs' own effects also confounds them with the interaction).
    for (const j of [x.a, x.b])
      if (!inPopulation[j][x.to])
        throw new Error(
          `Interaction ${C[x.a]} × ${C[x.b]} on "${C[x.to]}" needs the path ${C[j]} → ${C[x.to]} (it may be 0).`,
        );
  });
  if (interactions.length) {
    if (pop.constructs.some((c) => c.type !== 'factor'))
      throw new Error('Latent interactions need every construct to be a common factor.');
    if (pop.skew || pop.kurtosis || pop.constructs.some((c) => c.skew || c.kurtosis))
      throw new Error('Latent interactions are drawn with normal data only.');
    if ((pop.errorCors ?? []).some((r) => r.value !== 0))
      throw new Error('Latent interactions cannot be combined with error correlations.');
  }
  // cov(η_a η_b, η_c η_d) of centred products of normal factors: φ_ac φ_bd + φ_ad φ_bc.
  const productCov = (x: { a: number; b: number }, y: { a: number; b: number }) =>
    Phi[x.a][y.a] * Phi[x.b][y.b] + Phi[x.a][y.b] * Phi[x.b][y.a];
  // Q[k][i] = cov(η_k, P_i), P_i the centred product of interaction i: zero for exogenous constructs; an
  // endogenous construct carrying a product passes it on to everything it affects.
  const Q = C.map(() => interactions.map(() => 0));
  const r2: (number | null)[] = new Array(J).fill(null);
  const done: number[] = [];
  for (const t of order) {
    if (!exo[t]) {
      const own = interactions.flatMap((x, i) => (x.to === t ? [i] : []));
      // ζ_t is uncorrelated with the constructs already placed and with every product, so
      // cov(η_t, ·) = Σ_f β_tf cov(η_f, ·) + Σ_i v_i cov(P_i, ·).
      for (const k of done) {
        const v =
          preds[t].reduce((s, f) => s + B[t][f] * Phi[f][k], 0) +
          own.reduce((s, i) => s + interactions[i].value * Q[k][i], 0);
        Phi[t][k] = Phi[k][t] = v;
      }
      interactions.forEach((y, j) => {
        Q[t][j] =
          preds[t].reduce((s, f) => s + B[t][f] * Q[f][j], 0) +
          own.reduce((s, i) => s + interactions[i].value * productCov(interactions[i], y), 0);
      });
      const R2 =
        preds[t].reduce((s, f) => s + B[t][f] * Phi[f][t], 0) +
        own.reduce((s, i) => s + interactions[i].value * Q[t][i], 0);
      if (!(R2 < 1)) throw new Error(`Population paths imply R² ≥ 1 for "${C[t]}".`);
      r2[t] = R2;
    }
    done.push(t);
  }

  // Indicator-level covariance matrix.
  const names: string[] = [];
  const ofC: number[] = [];
  const blocks: number[][] = pop.constructs.map((c, j) =>
    c.indicators.map((name) => {
      names.push(name);
      ofC.push(j);
      return names.length - 1;
    }),
  );
  /** Per indicator: factor loading, or for composites corr(x, η) = (Σ_jj w)ᵢ. */
  const load = new Array<number>(names.length).fill(0);
  const within: (Mat | null)[] = pop.constructs.map((c, j) => {
    const b = blocks[j];
    if (c.type === 'factor') {
      const l = c.loadings ?? b.map(() => 0.8);
      if (l.length !== b.length) throw new Error(`"${c.name}" needs one loading per indicator.`);
      if (l.some((v) => !(Math.abs(v) < 1)))
        throw new Error(`Loadings of "${c.name}" must lie strictly between −1 and 1.`);
      b.forEach((k, a) => (load[k] = l[a]));
      return null;
    }
    const r = c.withinCor ?? 0.5;
    const R = c.withinMatrix ?? b.map((_, a) => b.map((__, d) => (a === d ? 1 : r)));
    if (c.withinMatrix) checkWithinMatrix(c.name, c.withinMatrix, b.length);
    const w0 = c.weights ?? b.map(() => 1);
    if (w0.length !== b.length) throw new Error(`"${c.name}" needs one weight per indicator.`);
    let v = 0;
    for (let a = 0; a < b.length; a++)
      for (let d = 0; d < b.length; d++) v += w0[a] * R[a][d] * w0[d];
    if (!(v > 0)) throw new Error(`Weights of "${c.name}" give a composite with zero variance.`);
    const w = w0.map((x) => x / Math.sqrt(v));
    // Composite loadings: corr(x, η) = Σ_jj w.
    b.forEach((k, a) => (load[k] = R[a].reduce((s, rv, d) => s + rv * w[d], 0)));
    return R;
  });
  const p = names.length;
  // Λ: each indicator's loading on its construct (for a composite indicator corr(x, η)), plus cross-loadings.
  const Lambda = names.map((_, i) => C.map((__, j) => (j === ofC[i] ? load[i] : 0)));
  const indicatorIndex = (name: string, what: string) => {
    const i = names.indexOf(name);
    if (i < 0) throw new Error(`${what} names an unknown indicator "${name}".`);
    if (within[ofC[i]])
      throw new Error(
        `${what}: "${name}" is a composite indicator; only common-factor indicators can have one.`,
      );
    return i;
  };
  for (const x of pop.crossLoadings ?? []) {
    const i = indicatorIndex(x.indicator, 'A cross-loading');
    const j = idx.get(x.construct);
    if (j === undefined)
      throw new Error(`A cross-loading names an unknown construct "${x.construct}".`);
    if (j === ofC[i]) throw new Error(`"${x.indicator}" already loads on "${x.construct}".`);
    Lambda[i][j] += x.value;
  }
  // Common variance (ΛΦΛ')ᵢᵢ of factor indicators; the error variance makes each variance 1.
  const common = (i: number, k: number) => {
    let v = 0;
    for (let a = 0; a < J; a++) {
      if (!Lambda[i][a]) continue;
      for (let b = 0; b < J; b++) v += Lambda[i][a] * Phi[a][b] * Lambda[k][b];
    }
    return v;
  };
  const theta = names.map((name, i) => {
    if (within[ofC[i]]) return 0;
    const t = 1 - common(i, i);
    if (!(t > 0))
      throw new Error(
        `The loadings of "${name}" leave it no error variance: lower its (cross-)loadings.`,
      );
    return t;
  });
  const errorCov = zeros(p, p);
  for (const r of pop.errorCors ?? []) {
    const i = indicatorIndex(r.a, 'An error correlation');
    const k = indicatorIndex(r.b, 'An error correlation');
    if (i === k) throw new Error(`An error correlation needs two different indicators ("${r.a}").`);
    errorCov[i][k] = errorCov[k][i] = r.value * Math.sqrt(theta[i] * theta[k]);
  }
  const Sigma = zeros(p, p);
  for (let i = 0; i < p; i++)
    for (let k = 0; k < p; k++) {
      if (i === k) {
        Sigma[i][k] = 1;
        continue;
      }
      const a = ofC[i],
        b = ofC[k];
      if (a === b && within[a])
        Sigma[i][k] = within[a]![blocks[a].indexOf(i)][blocks[a].indexOf(k)];
      else Sigma[i][k] = common(i, k) + errorCov[i][k];
    }
  if (!cholesky(Sigma))
    throw new Error(
      'The population covariance matrix is not positive definite; check loadings, weights and paths.',
    );

  const paths = zeros(J, J);
  for (let f = 0; f < J; f++) for (let t = 0; t < J; t++) paths[f][t] = B[t][f];
  // Total effects T = B + B² + … in [from][to] orientation; indirect = T − B.
  const total = paths.map((r) => r.slice());
  let power = paths.map((r) => r.slice());
  for (let s = 1; s < J; s++) {
    const next = zeros(J, J);
    for (let i = 0; i < J; i++)
      for (let k = 0; k < J; k++)
        if (power[i][k]) for (let j = 0; j < J; j++) next[i][j] += power[i][k] * paths[k][j];
    power = next;
    for (let i = 0; i < J; i++) for (let j = 0; j < J; j++) total[i][j] += power[i][j];
  }
  const indirect = total.map((r, i) => r.map((v, j) => v - paths[i][j]));
  // Per-indicator distribution: construct overrides, else the population-wide values.
  const skew = ofC.map((j) => pop.constructs[j].skew ?? pop.skew ?? 0);
  const kurt = ofC.map((j) => pop.constructs[j].kurtosis ?? pop.kurtosis ?? 0);
  const nonnormal = skew.some((v) => v !== 0) || kurt.some((v) => v !== 0);
  let vm: ValeMaurelli | null = null;
  if (nonnormal && pop.nonnormal === 'fleishman')
    vm = { coef: skew.map((v, i) => fleishman(v, kurt[i])), L: cholesky(Sigma)! };
  else if (nonnormal) vm = valeMaurelli(Sigma, skew, kurt);
  return {
    names,
    Sigma,
    Phi,
    constructs: C,
    paths,
    specified,
    indirect,
    r2,
    markerLoading: blocks.map((b) => (b.length ? load[b[0]] : NaN)),
    loadings: load,
    blocks,
    factor: pop.constructs.map((c) => c.type === 'factor'),
    omitted,
    indicatorCov: names.map((_, i) =>
      C.map((__, j) => Lambda[i].reduce((s, l, a) => s + l * Phi[a][j], 0)),
    ),
    covariances,
    vm,
    interactions: interactions.map((x) => ({
      ...x,
      standardised: x.value * Math.sqrt(productCov(x, x)),
    })),
    latent: interactions.length
      ? {
          Lambda,
          theta,
          B,
          psi: C.map((_, j) => (exo[j] ? 0 : 1 - r2[j]!)),
          order,
          exogenous: exo,
        }
      : null,
    misspecified:
      (pop.crossLoadings ?? []).some((x) => x.value !== 0 && !x.estimated) ||
      pop.constructs.some((c) => c.omitted) ||
      (pop.errorCors ?? []).some((r) => r.value !== 0) ||
      // (leaving out a path that is zero in the population is no misspecification)
      pop.paths.some((x) => x.omitted && x.value !== 0) ||
      exoOmitted(pop).some((r) => r.value !== 0),
  };
}

/** The population with other values for some paths (a second group's, McDesign.groups). */
export function withPathValues(
  pop: PopulationSpec,
  values: { from: string; to: string; value: number }[],
): PopulationSpec {
  const value = new Map(values.map((x) => [`${x.from}→${x.to}`, x.value]));
  return {
    ...pop,
    paths: pop.paths.map((x) => ({ ...x, value: value.get(`${x.from}→${x.to}`) ?? x.value })),
  };
}

/** The cross-loadings CB-SEM estimates (indicator and construct; R engine). */
export const estimatedCrossLoadings = (pop: PopulationSpec) =>
  (pop.crossLoadings ?? [])
    .filter((x) => x.estimated)
    .map(({ indicator, construct }) => ({ indicator, construct }));

/** The constructs in the population only. */
const omittedNames = (pop: PopulationSpec) =>
  new Set(pop.constructs.filter((c) => c.omitted).map((c) => c.name));

/** The exogenous correlations the estimated model fixes at 0 (only between constructs that are exogenous). */
function exoOmitted(pop: PopulationSpec) {
  const endogenous = new Set(pop.paths.map((p) => p.to));
  const hidden = omittedNames(pop);
  return pop.exoCor.filter(
    (r) =>
      r.omitted &&
      r.a !== r.b &&
      !endogenous.has(r.a) &&
      !endogenous.has(r.b) &&
      !hidden.has(r.a) &&
      !hidden.has(r.b),
  );
}

/** Model specification matching a population (for estimating simulated data). */
export function specFromPopulation(pop: PopulationSpec, as?: ConstructType): ModelSpec {
  return {
    constructs: pop.constructs
      .filter((c) => !c.omitted)
      .map((c) => {
        const type = as ?? c.type;
        return {
          name: c.name,
          indicators: c.indicators,
          type,
          mode: type === 'composite' ? 'B' : 'A',
        };
      }),
    paths: pop.paths
      .filter((x) => !x.omitted && !omittedNames(pop).has(x.from) && !omittedNames(pop).has(x.to))
      .map(({ from, to }) => ({ from, to })),
    ...(exoOmitted(pop).length
      ? {
          covariances: exoOmitted(pop).map((r) => ({
            a: r.a,
            b: r.b,
            kind: 'construct' as const,
            zero: true,
          })),
        }
      : {}),
  };
}

/** Standard normal draws (Box–Muller) from a seeded generator. */
export function normalRng(seed: number): () => number {
  const u = mulberry32(seed);
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    const a = 1 - u(),
      b = u();
    const r = Math.sqrt(-2 * Math.log(a));
    spare = r * Math.sin(2 * Math.PI * b);
    return r * Math.cos(2 * Math.PI * b);
  };
}

/** Draw n observations with covariance Σ: multivariate normal, or Vale–Maurelli non-normal. */
export function generateData(population: Population, n: number, seed: number): Dataset {
  const vm = population.vm;
  const L = vm ? vm.L : cholesky(population.Sigma)!;
  const p = L.length;
  const rnd = normalRng(seed);
  const cols = Array.from({ length: p }, () => new Float64Array(n));
  const z = new Float64Array(p);
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < p; k++) z[k] = rnd();
    for (let i = 0; i < p; i++) {
      let s = 0;
      for (let k = 0; k <= i; k++) s += L[i][k] * z[k];
      if (vm) {
        const f = vm.coef[i];
        s = f.a + s * (f.b + s * (f.c + s * f.d));
      }
      cols[i][r] = s;
    }
  }
  return { names: population.names, cols };
}

// The reliability of a composite as the simulation studies of PLS measure it
// (Rönkkö & Evermann 2013; Rönkkö, McIntosh, Antonakis & Edwards 2016): the
// squared correlation of the weighted sum of a construct's standardised
// indicators with the construct itself, here from the population moments, so
// that it depends only on the weights: (w′a)² / (w′Sw), a = cov(x, η) of the
// block, S its covariance matrix. Ideal weights (S⁻¹a, the regression of η on
// the block) give the largest reliability possible, a′S⁻¹a; unit weights the
// sum score's.

/** The block's covariance matrix and covariances with construct j. */
export function blockMoments(pop: Population, j: number): { a: number[]; S: Mat } {
  const b = pop.blocks[j];
  return {
    a: b.map((i) => pop.indicatorCov[i][j]),
    S: b.map((i) => b.map((k) => pop.Sigma[i][k])),
  };
}

/** A composite's indicator correlation matrix: square, one row per indicator, symmetric, 1 on the diagonal. */
function checkWithinMatrix(name: string, R: number[][], k: number) {
  const square = R.length === k && R.every((row) => row.length === k);
  if (!square) throw new Error(`"${name}" needs a ${k} × ${k} indicator correlation matrix.`);
  for (let a = 0; a < k; a++)
    for (let d = 0; d < k; d++) {
      const ok = a === d ? R[a][d] === 1 : Math.abs(R[a][d]) < 1 && R[a][d] === R[d][a];
      if (!ok)
        throw new Error(
          `The indicator correlation matrix of "${name}" must be symmetric with 1 on the diagonal.`,
        );
    }
}

/** Reliability of construct j's composite with weights w (in the order of its block). */
export function compositeReliability(pop: Population, j: number, w: number[]): number {
  const { a, S } = blockMoments(pop, j);
  const cov = w.reduce((s, v, i) => s + v * a[i], 0);
  let variance = 0;
  w.forEach((v, i) => w.forEach((u, k) => (variance += v * S[i][k] * u)));
  return variance > 0 ? (cov * cov) / variance : NaN;
}

/** The largest reliability any weights give construct j's composite (ideal weights S⁻¹a). */
export function idealReliability(pop: Population, j: number): number {
  const { a, S } = blockMoments(pop, j);
  return solve(S, a).reduce((s, v, i) => s + v * a[i], 0);
}

/** Reliability of construct j's sum score (unit weights). */
export const unitReliability = (pop: Population, j: number) =>
  compositeReliability(
    pop,
    j,
    pop.blocks[j].map(() => 1),
  );

/** The population's inputs to the measurement checks (mcValidity.ts): loadings are indicator–construct correlations. */
export function populationValidityInputs(pop: Population) {
  const own = new Array<number>(pop.names.length).fill(NaN);
  pop.blocks.forEach((b, j) => b.forEach((i) => (own[i] = pop.indicatorCov[i][j])));
  return {
    constructs: pop.constructs,
    blocks: pop.blocks,
    factor: pop.factor,
    loadings: own,
    C: pop.Phi,
    R: pop.Sigma,
    r2: pop.r2,
    cross: pop.indicatorCov,
    boot: 'population' as const,
    factorTests: 'population' as const,
  };
}
