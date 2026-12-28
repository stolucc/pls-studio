// Covariance-based SEM: maximum-likelihood estimation of a LISREL "all-y"
// model, Σ = Λ (I−B)⁻¹ Ψ (I−B)⁻ᵀ Λᵀ + Θ, by Fisher scoring with analytic
// derivatives. Identification uses marker variables (first loading = 1),
// exogenous factors covary freely, single-indicator factors get a zero error
// variance. Results are validated against lavaan in cbsem.test.ts.

import type { MisfitResult } from '../rengine/misfit';
import { cholesky, invert, invertPD, logDetPD, symEigen, zeros, type Mat } from './linalg';
import { compileModel, extractColumns, htmtChecked, type CompiledModel } from './pls';
import { bisect, chisqCdf, mean, ncChisqCdf, normalP } from './stats';
import {
  deltaMatrix,
  gammaADF,
  gammaFixedX,
  gammaNT,
  mm,
  quad,
  t as tp,
  tr,
  trProd,
  vech,
  vechPairs,
  weightNT,
  type Pairs,
} from './vech';
import type { Dataset, MissingTreatment, ModelSpec } from './types';
import type { AdmissibilityInfo } from './admissibility';
import { interactionName, LAVAAN_MISSING } from './types';
import { scoreProxies, type ScoreProxy } from './proxy';
import { pooledGroups, pooledNote } from '../data/moments';
import { modificationIndices } from './modindices';

export type CbParamKind = 'loading' | 'regression' | 'hoLoading' | 'lvcov' | 'residual' | 'rescov';

/**
 * ML: normal-theory maximum likelihood. MLM: ML + robust SEs + Satorra–Bentler
 * scaled χ². MLMV: ML + robust SEs + mean-and-variance adjusted χ². MLR: ML +
 * Huber–White SEs + Yuan–Bentler scaled χ². GLS / ULS: least-squares fitting.
 */
/** WLSMV (ordinal indicators) is estimated by lavaan only. */
/** RML: robust ML with Huber-type case weights (Yuan & Zhang 2012; rsem, R engine only). */
export type CbEstimator = 'ML' | 'MLM' | 'MLMV' | 'MLR' | 'GLS' | 'ULS' | 'WLS' | 'WLSMV' | 'RML';

interface ParamDef {
  kind: CbParamKind;
  /** loading: [indicator, factor]; regression / hoLoading: [to, from] (B entry); lvcov: [k, l]; residual: [indicator, indicator]; rescov: [indicator a, indicator b], a < b */
  i: number;
  j: number;
}

export interface CbEstimate {
  /** weight / fixed-weight: a composite's weights (lavaan <~). */
  /** mean: a latent mean; intercept: an observed variable's or indicator's intercept (fixed when se is null). */
  kind:
    | CbParamKind
    | 'fixed-loading'
    | 'fixed'
    | 'threshold'
    | 'defined'
    /** A new parameter (Mplus NEW), used only in constraints: lhs is its name. */
    | 'new'
    | 'mean'
    | 'intercept'
    | 'weight'
    | 'fixed-weight'
    | 'scale';
  /** lavaan parameter label (equal labels = equality constraint). */
  label?: string;
  /** lavaan-style labels: lhs op rhs. */
  lhs: string;
  op: '=~' | '<~' | '~' | '~~' | '~1';
  rhs: string;
  est: number;
  se: number | null;
  z: number | null;
  p: number | null;
  std: number;
  /** Index into the free-parameter vector (and `vcov`); absent for fixed parameters. */
  index?: number;
}

export interface CbFit {
  chisq: number;
  df: number;
  pvalue: number;
  baselineChisq: number;
  baselineDf: number;
  cfi: number;
  tli: number;
  rmsea: number;
  rmseaLow: number;
  rmseaHigh: number;
  rmseaP: number;
  srmr: number;
  /**
   * Bentler's SRMR over the covariances only, as EQS and LISREL print it, for a model with a mean structure
   * (lavaan's srmr_bentler_nomean; srmr there counts the mean residuals too). Undefined without means.
   */
  srmrNoMean?: number;
  /** EQS's normal-theory RLS χ²: the GLS fit function at the ML estimates (Browne 1974), with its p (ML, complete continuous data). */
  rlsChisq?: number;
  rlsP?: number;
  /**
   * Savalei & Bentler's (2009) residual-based χ² for the two-stage approach to missing values (normal theory; with
   * auxiliary variables their Eq. 14), with its p. Plain two-stage ML only.
   */
  tsResChisq?: number;
  tsResP?: number;
  /** EQS's AIC = χ² − 2 df and CAIC = χ² − (ln N + 1) df, for the model and the independence model. */
  eqsAic?: number;
  eqsCaic?: number;
  eqsBaselineAic?: number;
  eqsBaselineCaic?: number;
  /**
   * Root mean square residual (Jöreskog & Sörbom): the unstandardised residuals S − Σ̂, as LISREL and EQS print it
   * (lavaan's rmr: with a mean structure the mean residuals count too). Undefined where the engine gives none.
   */
  rmr?: number;
  /**
   * Jöreskog and Sörbom's goodness-of-fit index and its df-adjusted version, as LISREL prints them for ML, GLS and
   * ULS (Bollen 1989, pp. 276–277): undefined for other estimators, with means, or (AGFI) with several groups.
   */
  gfi?: number;
  agfi?: number;
  aic: number;
  bic: number;
  logl: number;
  npar: number;
  /** Robust / scaled statistics (MLM, MLMV, MLR); undefined otherwise. */
  chisqScaled?: number;
  dfScaled?: number;
  pvalueScaled?: number;
  scalingFactor?: number;
  shiftParameter?: number;
  baselineChisqScaled?: number;
  cfiScaled?: number;
  tliScaled?: number;
  cfiRobust?: number;
  tliRobust?: number;
  rmseaScaled?: number;
  /** The RMSEA interval and test of close fit from the scaled chi-square (lavaan's rmsea.ci.lower.scaled etc.; the
   *  built-in engine gives them with the fit as Mplus's, from the scaled chi-square as an ordinary one). */
  rmseaScaledLow?: number;
  rmseaScaledHigh?: number;
  rmseaScaledP?: number;
  rmseaRobust?: number;
  /** LISREL 8's indices from the normal-theory WLS χ² (the lisrelC2 option). */
  c2?: LisrelC2;
  /** Amos's minimum discrepancy and the indices from it (the amosCmin option). */
  amos?: AmosCmin;
}

/**
 * Amos's default ML fit (IBM SPSS Amos User Guide, Example 16 and Appendices B–C): the model is fitted to the
 * maximum-likelihood covariance matrix (divisor N), so the estimates are lavaan's, but the minimum discrepancy is
 * C = (N − G)·F (formula D1 with r = G), where lavaan's χ² is N·F. With n = N − G: CMIN/DF, NCP = max(C − d, 0) and its
 * 90% interval, F0 = NCP / n, RMSEA = √(F0 / d) with its interval and PCLOSE, CFI = 1 − NCP / NCP_b,
 * TLI = (C_b / d_b − C / d) / (C_b / d_b − 1) and AIC = C + 2q.
 */
export interface AmosCmin {
  /** CMIN, its p value and CMIN/DF */
  chisq: number;
  pvalue: number;
  ratio: number;
  /** n = N − G, the multiplier of F */
  n: number;
  ncp: number;
  ncpLow: number;
  ncpHigh: number;
  f0: number;
  f0Low: number;
  f0High: number;
  rmsea: number;
  rmseaLow: number;
  rmseaHigh: number;
  pclose: number;
  cfi: number;
  tli: number;
  aic: number;
  baselineChisq: number;
}

/**
 * Amos's CMIN and its indices from lavaan's ML χ² (N·F) and baseline χ², with N cases in G groups and q free parameters.
 */
export function amosCminIndices(
  chisq: number,
  df: number,
  baseline: { chisq: number; df: number },
  cases: number,
  groups: number,
  q: number,
): AmosCmin {
  const n = cases - groups;
  const c = (chisq * n) / cases;
  const cb = (baseline.chisq * n) / cases;
  // the 90% intervals of NCP, F0 and RMSEA are LISREL's C2 ones with the same multiplier n
  const k = lisrelC2Indices(c, df, n, cases, q);
  const ncpB = Math.max(cb - baseline.df, 0);
  const cfi = ncpB > 0 ? 1 - Math.min(k.ncp / ncpB, 1) : 1;
  const tli =
    df > 0 && baseline.df > 0 ? (cb / baseline.df - c / df) / (cb / baseline.df - 1) : NaN;
  return {
    chisq: c,
    pvalue: k.pvalue,
    ratio: df > 0 ? c / df : NaN,
    n,
    ncp: k.ncp,
    ncpLow: k.ncpLow,
    ncpHigh: k.ncpHigh,
    f0: k.f0,
    f0Low: k.f0Low,
    f0High: k.f0High,
    rmsea: k.rmsea,
    rmseaLow: k.rmseaLow,
    rmseaHigh: k.rmseaHigh,
    pclose: k.rmseaP,
    cfi,
    tli,
    aic: c + 2 * q,
    baselineChisq: cb,
  };
}

/**
 * LISREL 8's fit from its normal-theory weighted least squares χ², C2 = n/2 · tr[((S − Σ̂)Σ̂⁻¹)²] (Browne 1974;
 * Jöreskog & Sörbom), with n the χ²'s own multiplier (N − 1 with the Wishart likelihood): RMSEA with its 90% interval
 * and test of close fit, NCP = C2 − df, AIC = C2 + 2q, CAIC = C2 + q(1 + ln N), ECVI = AIC / n.
 */
export interface LisrelC2 {
  chisq: number;
  pvalue: number;
  /** The noncentrality parameter C2 − df (0 if negative) and its 90% interval. */
  ncp: number;
  ncpLow: number;
  ncpHigh: number;
  rmsea: number;
  rmseaLow: number;
  rmseaHigh: number;
  rmseaP: number;
  aic: number;
  caic: number;
  /** The population discrepancy F0 = NCP / n, and its 90% interval. */
  f0: number;
  f0Low: number;
  f0High: number;
  /**
   * ECVI = (NCP + df + 2q) / n with the NCP truncated at 0, and its 90% interval from the NCP's. LISREL 8 prints this
   * truncated form: with C2 below df the point equals the interval's lower end (Raykov & Marcoulides 2006, p. 170:
   * 0.297 = (0 + 25 + 40) / 219, where (C2 + 2q) / n would be 0.275). With C2 ≥ df it equals AIC / n.
   */
  ecvi: number;
  ecviLow: number;
  ecviHigh: number;
  /** The independence and saturated models' AIC, CAIC and ECVI, when the baseline χ² is known. */
  independence?: { aic: number; caic: number; ecvi: number };
  saturated: { aic: number; caic: number; ecvi: number };
}

/** LISREL 8's indices from C2 (the statistic from either engine): n the χ² multiplier, N the cases, q the free parameters. */
export function lisrelC2Indices(
  c2: number,
  df: number,
  n: number,
  cases: number,
  q: number,
  baseline?: { chisq: number; df: number },
): LisrelC2 {
  // The 90% interval of the noncentrality parameter, by inverting the noncentral χ² distribution of C2.
  const ncpBound = (target: number) => {
    if (!(df > 0)) return 0;
    const f = (ncp: number) => ncChisqCdf(c2, df, ncp) - target;
    if (f(0) < 0) return 0;
    let hi = Math.max(10, c2);
    while (f(hi) > 0 && hi < 1e7) hi *= 2;
    return bisect(f, 0, hi, 1e-9);
  };
  const ncpLow = ncpBound(0.95);
  const ncpHigh = ncpBound(0.05);
  const rmseaFrom = (ncp: number) => (df > 0 ? Math.sqrt(ncp / (n * df)) : 0);
  const ncp = Math.max(c2 - df, 0);
  // LISREL's AIC = χ² + 2k and CAIC = χ² + k(1 + ln N), for a model with k free parameters; ECVI = AIC / n.
  const info = (chisq: number, k: number) => ({
    aic: chisq + 2 * k,
    caic: chisq + k * (1 + Math.log(cases)),
    ecvi: (chisq + 2 * k) / n,
  });
  // The saturated model has df + q free parameters (one per moment); the independence model df_saturated − df_baseline.
  const moments = df + q;
  const okBaseline = baseline && Number.isFinite(baseline.chisq) && baseline.df > 0;
  return {
    chisq: c2,
    pvalue: df > 0 ? 1 - chisqCdf(c2, df) : NaN,
    ncp,
    ncpLow,
    ncpHigh,
    rmsea: rmseaOf(c2, df, n),
    rmseaLow: rmseaFrom(ncpLow),
    rmseaHigh: rmseaFrom(ncpHigh),
    rmseaP: df > 0 ? 1 - ncChisqCdf(c2, df, n * df * 0.05 ** 2) : NaN,
    aic: c2 + 2 * q,
    caic: c2 + q * (1 + Math.log(cases)),
    f0: ncp / n,
    f0Low: ncpLow / n,
    f0High: ncpHigh / n,
    ecvi: (ncp + df + 2 * q) / n,
    ecviLow: (ncpLow + df + 2 * q) / n,
    ecviHigh: (ncpHigh + df + 2 * q) / n,
    independence: okBaseline ? info(baseline.chisq, moments - baseline.df) : undefined,
    saturated: info(0, moments),
  };
}

/** C2's statistic: n/2 · tr[((S − Σ̂)Σ̂⁻¹)²]. */
export function lisrelC2Statistic(S: Mat, Sigma: Mat, n: number): number {
  const inv = invertPD(cholesky(Sigma)!);
  const p = S.length;
  const R = zeros(p, p);
  for (let i = 0; i < p; i++)
    for (let j = 0; j < p; j++) {
      let s = 0;
      for (let k = 0; k < p; k++) s += (S[i][k] - Sigma[i][k]) * inv[k][j];
      R[i][j] = s;
    }
  let tr = 0;
  for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) tr += R[i][j] * R[j][i];
  return (n / 2) * tr;
}

/** Bifactor indices of one ESEM block (Rodriguez, Reise & Haviland 2016), from the standardised solution. */
export interface BifactorIndices {
  general: string;
  /** Indicators in the block. */
  items: number;
  /** Explained common variance: the general factor's share of the common variance. */
  ecv: number;
  /** ω and ω hierarchical of the total score of the block's indicators. */
  omega: number;
  omegaH: number;
  /** Each specific factor: ω and ω hierarchical subscale of the sum of its own (drawn) indicators. */
  specific: { factor: string; omega: number; omegaHS: number; items: number }[];
}
export interface CbResult {
  /** Multiple groups (lavaan): every group's results; this object is group `groupIndex`'s. */
  groups?: {
    labels: string[];
    results: CbResult[];
    score: { param: string; groups: string[]; x2: number; df: number; p: number }[];
    /** Each group's contribution to the χ² (Mplus's contributions from each group): the standard test's and, with a
     *  robust estimator, the scaled test's. */
    chisq?: { standard: number[]; scaled?: number[] };
    /** Two-level model: the "groups" are the within and between levels; intraclass correlations of the indicators. */
    levels?: boolean;
    icc?: Record<string, number>;
  };
  groupIndex?: number;
  /** Every modification index lavaan reports, largest first (the table filters them by a minimum). */
  modindices?: {
    lhs: string;
    op: string;
    rhs: string;
    mi: number;
    epc: number;
    sepc: number;
    group?: string;
  }[];
  /** Why lavaan could not compute modification indices (distinct from none reaching 3.84). */
  modindicesError?: string;
  /** Robust ML (rsem): each analysed case's weight, by data row (1-based); below 1 = down-weighted. */
  caseWeights?: { rows: number[]; weights: number[] };
  /** Multiple imputation: the number of imputed data sets pooled. */
  imputations?: number;
  /** Latent interactions estimated by LMS or QML (modsem); absent for product indicators. */
  interaction?: 'lms' | 'qml';
  /** LMS / QML: the likelihood-ratio test of the interaction terms against the model without them (modsem::compare_fit). */
  lrt?: { D: number; df: number; p: number; llChange: number };
  /** Wald tests of user hypotheses (lavaan). */
  wald?: { name: string; stat: number; df: number; p: number }[];
  estimator: CbEstimator;
  /** lavaan's se option: standard, robust.sem, robust.huber.white, robust.cluster, robust.cluster.sem, bootstrap… (absent: the built-in engine's standard errors). */
  seType?: string;
  n: number;
  iterations: number;
  converged: boolean;
  constructs: string[];
  indicators: { name: string; construct: number }[];
  estimates: CbEstimate[];
  fit: CbFit;
  /** R² of indicators (by indicator index) and of constructs (null for exogenous). */
  r2Indicators: number[];
  r2Constructs: (number | null)[];
  /** Standardised loadings by indicator index. */
  stdLoadings: number[];
  /** Standardised path matrix [from][to]. */
  stdPaths: number[][];
  hasPath: boolean[][];
  stdTotal: number[][];
  stdIndirect: number[][];
  /** Model-implied factor correlations. */
  lvCor: number[][];
  /** cr, ave from the standardised loadings; omega, alpha: semTools::compRelSEM (R engine only). */
  reliability: { cr: number; ave: number; omega?: number; alpha?: number }[];
  /** ω of the sum of all the factors' indicators (semTools total omega; EQS's ρ). R engine, two or more factors. */
  omegaTotal?: number;
  /**
   * How well scores stand in for each factor (proxy.ts): determinacy, Guttman's minimum correlation and the sum
   * score's correlation with the factor; null for a factor with fewer than two indicators. Absent where not computed.
   */
  proxies?: (ScoreProxy | null)[];
  /**
   * Mplus TECH4 (R engine): the model-implied means (with a mean structure), covariances and correlations of the
   * latent variables, endogenous ones with their total variance, and delta-method standard errors (null: held fixed).
   */
  tech4?: {
    names: string[];
    mean?: number[];
    meanSe?: (number | null)[];
    cov: number[][];
    covSe?: (number | null)[][];
    cor: number[][];
    corSe?: (number | null)[][];
  };
  /**
   * Ordinal indicators (R engine), Mplus SAMPSTAT: the sample correlations the model is fitted to (polychoric between
   * ordinal indicators, polyserial with a continuous one, Pearson between continuous ones) and the thresholds.
   */
  sampleCor?: {
    names: string[];
    ordinal: boolean[];
    cor: number[][];
    thresholds: { variable: string; index: number; value: number }[];
  };
  /** Ordinal indicators (R engine), Mplus TECH10: each pair's observed against model-implied two-way table (lavaan::lavTables). */
  tech10?: {
    lhs: string;
    rhs: string;
    df: number;
    x2: number;
    x2p: number;
    g2: number;
    g2p: number;
  }[];
  /** ESEM blocks with a bifactor rotation (R engine): ECV, ω and ωH of the block, ω and ωHS of each specific factor's own indicators. */
  bifactor?: BifactorIndices[];
  /** Standardised residual correlations (observed − implied). */
  residualCor: number[][];
  htmt: (number | null)[][];
  htmt2: (number | null)[][];
  /** Sampling covariance matrix of the free parameters (unstandardised). */
  vcov: number[][] | null;
  moderations: CbModeration[];
  warnings: string[];
  /** The R bridge's explanations of the result (blank cells, conventions), shown with the tables they concern. */
  notes?: string[];
  /** How the fit measures were obtained when not from the model itself (LMS / QML: the baseline model). */
  fitNote?: string;
  /** A caveat on the modification indices (lavaan computes them ignoring equality constraints). */
  modindicesNote?: string;
  /** The Diagnose misfit panel's numbers (lavaan; src/rengine/misfit.ts): absent for the built-in engine. */
  misfit?: MisfitResult;
  droppedRows: number;
  /** lavaan: the eigenvalues of every model matrix per group and level, for the admissibility check (engine/admissibility.ts). */
  admissibility?: AdmissibilityInfo;
}

// ---------- model structure ----------

interface CbModel {
  m: CompiledModel;
  params: ParamDef[];
  p: number;
  k: number;
  singleIndicator: boolean[];
  exo: number[];
  /** Second-order relations child ← parent; the first child of each parent is the marker (B fixed to 1). */
  ho: {
    parent: number;
    child: number;
    marker: boolean;
    /** The loading held at this value (a marker: instead of 1). */ fixed?: number;
  }[];
  /** Observed covariates (lavaan fixed.x): construct indices. */
  covariates: number[];
  /** Ψ entries fixed at sample values (covariates), set per sample by bindSample(). */
  fixedPsi: { i: number; j: number; value: number }[];
  /**
   * Factors scaled by their variance (lavaan's NA* and F ~~ 1*F): every loading free, the marker's included, and
   * the (residual) variance fixed at 1 in fixedPsi.
   */
  unitVariance?: number[];
  /** First-order factors whose first loading is free too (their scale from another loading held at a value). */
  markerFree?: number[];
  /** ULS as LISREL and EQS define it, ½ tr[(S − Σ)²]: each covariance weighted twice against a variance. */
  ulsLisrel?: boolean;
  /**
   * fixed.x = FALSE (lavaan's choice for GLS and ULS): the covariates' variances and their covariances among
   * themselves are free parameters instead of being held at the sample values (freeCovariates()).
   */
  freeX?: boolean;
  /** Loadings / regressions held at given values instead of estimated (user-fixed values; MIIV-2SLS variance step). */
  fixedCoef?: (ParamDef & { value: number })[];
  /** Measurement-error covariances held at given values. */
  fixedThetaCov?: { i: number; j: number; value: number }[];
}

/**
 * One observed variable per indicator name: an indicator listed under several factors (a cross-loading, DEC2 in
 * Byrne 2012, ch. 6; the A, C and E factors of a twin model) is one column of the data with a loading on each, not
 * a copy per factor (which made Σ singular). Its construct (indicatorConstruct) is the first that lists it; every
 * block holds the shared index, so each factor's marker and loadings stay its own.
 */
export function shareIndicators(m: CompiledModel): CompiledModel {
  const first = new Map<string, number>();
  const names: string[] = [];
  const construct: number[] = [];
  const to = m.indicatorNames.map((nm, i) => {
    const seen = first.get(nm);
    if (seen !== undefined) return seen;
    first.set(nm, names.length);
    names.push(nm);
    construct.push(m.indicatorConstruct[i]);
    return names.length - 1;
  });
  if (names.length === m.indicatorNames.length) return m;
  return {
    ...m,
    indicatorNames: names,
    indicatorConstruct: construct,
    blocks: m.blocks.map((b) => b.map((i) => to[i])),
    dominant: m.dominant.map((i) => (i < 0 ? i : to[i])),
  };
}

function buildCbModel(spec: ModelSpec): CbModel {
  const m = shareIndicators(compileModel(spec));
  const k = m.constructs.length;
  const params: ParamDef[] = [];
  const singleIndicator = m.blocks.map((b) => b.length === 1);
  const ho: CbModel['ho'] = [];
  spec.constructs.forEach((c, parent) => {
    if (!c.components?.length) return;
    if (c.indicators.length)
      throw new Error(`"${c.name}" has both indicators and component constructs.`);
    c.components.forEach((name, i) => {
      const child = m.constructs.indexOf(name);
      if (child < 0) throw new Error(`"${c.name}" refers to unknown component "${name}".`);
      if (m.preds[child].length)
        throw new Error(
          `"${name}" is a component of "${c.name}" and cannot have structural predictors.`,
        );
      const fixed = c.componentLoadings?.[name];
      ho.push({ parent, child, marker: i === 0, ...(fixed !== undefined ? { fixed } : {}) });
    });
  });
  spec.constructs.forEach((c, j) => {
    if (!c.components?.length && m.blocks[j].length === 0)
      throw new Error(`"${c.name}" has no indicators.`);
  });
  const isChild = new Set(ho.map((h) => h.child));
  const covariates = spec.constructs.flatMap((c, j) => (c.covariate ? [j] : []));
  for (const j of covariates) {
    if (m.blocks[j].length !== 1 || m.preds[j].length || isChild.has(j)) {
      throw new Error(
        `Covariate "${m.constructs[j]}" must be a single observed variable without predictors.`,
      );
    }
  }
  const isCov = new Set(covariates);
  // Factors scaled by their variance: the marker's loading is free too (fixValues holds the variance at 1).
  if (spec.constructs.some((c) => c.scaling === 'effects'))
    throw new Error(
      'Effects coding is estimated by lavaan: choose “R packages” under Calculated by.',
    );
  if (spec.constructs.some((c) => c.components?.length && (c.markerFree || c.scaling)))
    throw new Error(
      'A higher-order factor scaled by its variance or with its first component loading estimated is estimated by lavaan: choose “R packages” under Calculated by.',
    );
  const unitVariance = spec.constructs.flatMap((c, j) =>
    c.scaling === 'variance' && m.blocks[j].length > 1 ? [j] : [],
  );
  // A first-order factor whose first loading is estimated, its scale from another loading held at a value (fixValues).
  const markerFree = spec.constructs.flatMap((c, j) =>
    c.markerFree && !c.components?.length && m.blocks[j].length > 1 ? [j] : [],
  );
  for (const j of markerFree) {
    const held = Object.entries(spec.constructs[j].fixedLoadings ?? {}).some(
      ([ind, v]) => ind !== m.indicatorNames[m.blocks[j][0]] && v !== 0,
    );
    if (!held)
      throw new Error(
        `"${m.constructs[j]}": with its first loading estimated, hold another loading at a value to set its scale.`,
      );
  }

  m.blocks.forEach((b, j) =>
    (unitVariance.includes(j) || markerFree.includes(j) ? b : b.slice(1)).forEach((i) =>
      params.push({ kind: 'loading', i, j }),
    ),
  );
  for (let t = 0; t < k; t++)
    for (const f of m.preds[t]) params.push({ kind: 'regression', i: t, j: f });
  for (const h of ho)
    if (!h.marker && h.fixed === undefined)
      params.push({ kind: 'hoLoading', i: h.child, j: h.parent });
  const exo = m.constructs
    .map((_, j) => j)
    .filter((j) => m.preds[j].length === 0 && !isChild.has(j));
  for (let j = 0; j < k; j++) if (!isCov.has(j)) params.push({ kind: 'lvcov', i: j, j });
  // Exogenous latent variables covary; observed covariates (fixed.x) do not covary with them (lavaan default).
  const exoLatent = exo.filter((j) => !isCov.has(j));
  // Pairs the user fixed at zero (uncorrelated exogenous constructs) get no parameter.
  const zero = new Set(
    (spec.covariances ?? [])
      .filter((cv) => cv.zero && cv.kind === 'construct')
      .map((cv) =>
        [m.constructs.indexOf(cv.a), m.constructs.indexOf(cv.b)].sort((x, y) => x - y).join(','),
      ),
  );
  for (let a = 0; a < exoLatent.length; a++)
    for (let b = a + 1; b < exoLatent.length; b++) {
      if (!zero.has([exoLatent[a], exoLatent[b]].sort((x, y) => x - y).join(',')))
        params.push({ kind: 'lvcov', i: exoLatent[a], j: exoLatent[b] });
    }
  m.indicatorNames.forEach((_, i) => {
    if (!singleIndicator[m.indicatorConstruct[i]]) params.push({ kind: 'residual', i, j: i });
  });
  addCovariances(spec, m, params, new Set(exoLatent), isCov, singleIndicator);
  return fixValues(spec, {
    m,
    params,
    p: m.indicatorNames.length,
    k,
    singleIndicator,
    exo,
    ho,
    covariates,
    fixedPsi: [],
    ...(unitVariance.length ? { unitVariance } : {}),
    ...(markerFree.length ? { markerFree } : {}),
  });
}

/**
 * Parameters the user fixed at a value (lavaan's `a*x`): removed from the
 * free parameters and held in the model matrices instead.
 */
function fixValues(spec: ModelSpec, cm: CbModel): CbModel {
  const { m } = cm;
  let params = cm.params;
  const fixedCoef: NonNullable<CbModel['fixedCoef']> = [];
  const fixedPsi: CbModel['fixedPsi'] = [];
  const fixedThetaCov: NonNullable<CbModel['fixedThetaCov']> = [];
  const take = (match: (d: ParamDef) => boolean) => {
    const d = params.find(match);
    params = params.filter((x) => x !== d);
    return d;
  };
  for (const p of spec.paths) {
    if (p.fixed === undefined) continue;
    const i = m.constructs.indexOf(p.to),
      j = m.constructs.indexOf(p.from);
    const d = take((x) => x.kind === 'regression' && x.i === i && x.j === j);
    if (!d) throw new Error(`The path ${p.from} → ${p.to} cannot be fixed.`);
    fixedCoef.push({ ...d, value: p.fixed });
  }
  spec.constructs.forEach((c, j) => {
    for (const [ind, value] of Object.entries(c.fixedLoadings ?? {})) {
      const i = m.indicatorNames.indexOf(ind);
      if (i < 0 || !m.blocks[j].includes(i))
        throw new Error(`"${ind}" is not an indicator of ${c.name}; its loading cannot be fixed.`);
      // The marker has no free loading: its value replaces the 1.
      take((x) => x.kind === 'loading' && x.i === i && x.j === j);
      fixedCoef.push({ kind: 'loading', i, j, value });
    }
  });
  for (const j of cm.unitVariance ?? []) {
    if (!take((x) => x.kind === 'lvcov' && x.i === j && x.j === j))
      throw new Error(`The variance of ${m.constructs[j]} cannot be fixed at 1.`);
    fixedPsi.push({ i: j, j, value: 1 });
  }
  for (const cv of spec.covariances ?? []) {
    if (cv.fixed === undefined || cv.zero) continue;
    if (cv.kind === 'construct') {
      const [i, j] = [m.constructs.indexOf(cv.a), m.constructs.indexOf(cv.b)].sort((x, y) => x - y);
      if (!take((x) => x.kind === 'lvcov' && x.i === i && x.j === j))
        throw new Error(`The covariance ${cv.a} ↔ ${cv.b} cannot be fixed.`);
      fixedPsi.push({ i, j, value: cv.fixed });
    } else {
      const [i, j] = [m.indicatorNames.indexOf(cv.a), m.indicatorNames.indexOf(cv.b)].sort(
        (x, y) => x - y,
      );
      if (!take((x) => x.kind === 'rescov' && x.i === i && x.j === j))
        throw new Error(`The error covariance ${cv.a} ↔ ${cv.b} cannot be fixed.`);
      fixedThetaCov.push({ i, j, value: cv.fixed });
    }
  }
  return {
    ...cm,
    params,
    fixedPsi,
    ...(fixedCoef.length ? { fixedCoef } : {}),
    ...(fixedThetaCov.length ? { fixedThetaCov } : {}),
  };
}

/**
 * User-specified covariances: disturbance covariances between two endogenous
 * constructs (or higher-order components), and correlated measurement errors.
 */
function addCovariances(
  spec: ModelSpec,
  m: CompiledModel,
  params: ParamDef[],
  exoLatent: Set<number>,
  isCov: Set<number>,
  singleIndicator: boolean[],
) {
  const seen = new Set<string>();
  for (const cv of spec.covariances ?? []) {
    const label = `${cv.a} ↔ ${cv.b}`;
    if (cv.kind === 'construct') {
      const a = m.constructs.indexOf(cv.a),
        b = m.constructs.indexOf(cv.b);
      if (a < 0 || b < 0) throw new Error(`Correlation ${label} refers to an unknown construct.`);
      if (a === b) throw new Error(`Correlation ${label} connects a construct with itself.`);
      if (isCov.has(a) || isCov.has(b))
        throw new Error(`Correlation ${label}: covariates (fixed.x) cannot get extra covariances.`);
      const ea = exoLatent.has(a),
        eb = exoLatent.has(b);
      if (cv.zero) {
        if (!ea || !eb)
          throw new Error(
            `Correlation ${label}: only two exogenous constructs can be fixed as uncorrelated.`,
          );
        continue; // handled where the exogenous covariances are set up
      }
      if (ea && eb) continue; // exogenous constructs covary already
      if (ea !== eb)
        throw new Error(
          `Correlation ${label} joins an exogenous construct with the disturbance of an endogenous one; correlate disturbances of endogenous constructs only.`,
        );
      const [i, j] = a < b ? [a, b] : [b, a];
      if (seen.has(`c${i},${j}`)) continue;
      seen.add(`c${i},${j}`);
      params.push({ kind: 'lvcov', i, j });
    } else {
      const a = m.indicatorNames.indexOf(cv.a),
        b = m.indicatorNames.indexOf(cv.b);
      if (a < 0 || b < 0)
        throw new Error(
          `Error correlation ${label} refers to an indicator that is not in the model.`,
        );
      if (a === b) throw new Error(`Error correlation ${label} connects an indicator with itself.`);
      if (singleIndicator[m.indicatorConstruct[a]] || singleIndicator[m.indicatorConstruct[b]]) {
        throw new Error(
          `Error correlation ${label}: single-indicator constructs have no measurement error to correlate.`,
        );
      }
      const [i, j] = a < b ? [a, b] : [b, a];
      if (seen.has(`i${i},${j}`)) continue;
      seen.add(`i${i},${j}`);
      params.push({ kind: 'rescov', i, j });
    }
  }
}

/** Fix covariate (co)variances at the values of this sample covariance matrix. */
export function bindSample(cm: CbModel, S: Mat): CbModel {
  if (cm.covariates.length === 0 || cm.freeX) return cm;
  // User-fixed covariances stay; covariate (co)variances take this sample's values.
  const fixedPsi: CbModel['fixedPsi'] = cm.fixedPsi.filter(
    (f) => !(cm.covariates.includes(f.i) && cm.covariates.includes(f.j)),
  );
  for (const a of cm.covariates)
    for (const b of cm.covariates) {
      if (b < a) continue;
      fixedPsi.push({ i: a, j: b, value: S[cm.m.blocks[a][0]][cm.m.blocks[b][0]] });
    }
  return { ...cm, fixedPsi };
}

/**
 * fixed.x = FALSE: estimate the covariates' variances and the covariances among the covariates (they still do
 * not covary with exogenous latent variables), as lavaan does for GLS and ULS. Idempotent.
 */
export function freeCovariates(cm: CbModel): CbModel {
  if (cm.covariates.length === 0 || cm.freeX) return cm;
  const isCovPair = (f: { i: number; j: number }) =>
    cm.covariates.includes(f.i) && cm.covariates.includes(f.j);
  const params = cm.params.slice();
  const xs = [...cm.covariates].sort((a, b) => a - b);
  for (let a = 0; a < xs.length; a++)
    for (let b = a; b < xs.length; b++) params.push({ kind: 'lvcov', i: xs[a], j: xs[b] });
  return { ...cm, params, fixedPsi: cm.fixedPsi.filter((f) => !isCovPair(f)), freeX: true };
}

/** Least-squares estimators treat covariates as random (fixed.x = FALSE); the ML family holds them at the sample values. */
export const fixedXFor = (estimator: CbEstimator) => estimator !== 'GLS' && estimator !== 'ULS';

/** The model as the estimator fits it to this sample: covariates bound to S (fixed.x) or freed. */
export function modelFor(cm: CbModel, S: Mat, estimator: CbEstimator): CbModel {
  return fixedXFor(estimator) ? bindSample(cm, S) : freeCovariates(cm);
}

interface Matrices {
  L: Mat;
  B: Mat;
  Psi: Mat;
  theta: number[];
  thetaCov: { i: number; j: number; v: number }[];
  A: Mat;
  C: Mat;
  Sigma: Mat;
}

function matrices(cm: CbModel, th: number[]): Matrices {
  const { p, k, m } = cm;
  const L = zeros(p, k);
  m.blocks.forEach((b, j) => {
    if (b.length) L[b[0]][j] = 1;
  });
  const B = zeros(k, k);
  const Psi = zeros(k, k);
  const theta = new Array<number>(p).fill(0);
  const thetaCov: Matrices['thetaCov'] = [];
  for (const h of cm.ho) if (h.marker || h.fixed !== undefined) B[h.child][h.parent] = h.fixed ?? 1;
  for (const f of cm.fixedPsi) {
    Psi[f.i][f.j] = f.value;
    Psi[f.j][f.i] = f.value;
  }
  for (const f of cm.fixedCoef ?? []) {
    if (f.kind === 'loading') L[f.i][f.j] = f.value;
    else B[f.i][f.j] = f.value;
  }
  for (const f of cm.fixedThetaCov ?? []) thetaCov.push({ i: f.i, j: f.j, v: f.value });
  cm.params.forEach((d, a) => {
    const v = th[a];
    if (d.kind === 'loading') L[d.i][d.j] = v;
    else if (d.kind === 'regression' || d.kind === 'hoLoading') B[d.i][d.j] = v;
    else if (d.kind === 'lvcov') {
      Psi[d.i][d.j] = v;
      Psi[d.j][d.i] = v;
    } else if (d.kind === 'rescov') thetaCov.push({ i: d.i, j: d.j, v });
    else theta[d.i] = v;
  });
  const IB = B.map((row, i) => row.map((v, j) => (i === j ? 1 : 0) - v));
  const A = invert(IB);
  const C = sandwich(A, Psi);
  const LC = mul(L, C);
  const Sigma = zeros(p, p);
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let q = 0; q < k; q++) s += LC[i][q] * L[j][q];
      if (i === j) s += theta[i];
      Sigma[i][j] = s;
      Sigma[j][i] = s;
    }
  for (const t of thetaCov) {
    Sigma[t.i][t.j] += t.v;
    Sigma[t.j][t.i] += t.v;
  }
  return { L, B, Psi, theta, thetaCov, A, C, Sigma };
}

function mul(a: Mat, b: Mat): Mat {
  const r = a.length,
    k = b.length,
    c = b[0]?.length ?? 0;
  const out = zeros(r, c);
  for (let i = 0; i < r; i++) {
    const ai = a[i],
      oi = out[i];
    for (let q = 0; q < k; q++) {
      const v = ai[q];
      if (v === 0) continue;
      const bq = b[q];
      for (let j = 0; j < c; j++) oi[j] += v * bq[j];
    }
  }
  return out;
}
/** A M Aᵀ */
const sandwich = (A: Mat, M: Mat): Mat =>
  mul(
    mul(A, M),
    A.map((_, i) => A.map((r) => r[i])),
  );

/**
 * dΣ/dθ_a for every free parameter. Each derivative is a symmetric outer
 * product c (u vᵀ + v uᵀ), which keeps gradient and information cheap.
 */
interface Deriv {
  u: number[];
  v: number[];
  c: number;
}

function derivatives(cm: CbModel, X: Matrices): Deriv[] {
  const { p } = cm;
  const LC = mul(X.L, X.C);
  const LA = mul(X.L, X.A);
  const col = (M: Mat, j: number) => M.map((r) => r[j]);
  const unit = (i: number) => {
    const e = new Array<number>(p).fill(0);
    e[i] = 1;
    return e;
  };
  return cm.params.map((d) => {
    switch (d.kind) {
      case 'loading':
        return { u: unit(d.i), v: col(LC, d.j), c: 1 };
      case 'regression':
      case 'hoLoading':
        return { u: col(LA, d.i), v: col(LC, d.j), c: 1 };
      case 'lvcov':
        return { u: col(LA, d.i), v: col(LA, d.j), c: d.i === d.j ? 0.5 : 1 };
      case 'residual': {
        const e = unit(d.i);
        return { u: e, v: e, c: 0.5 };
      }
      case 'rescov':
        return { u: unit(d.i), v: unit(d.j), c: 1 };
    }
  });
}

const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const matVec = (M: Mat, v: number[]) => M.map((r) => dot(r, v));

type StartStrategy = 'fabin' | 'covratio' | 'simple';

/**
 * Starting values. 'fabin': FABIN3 instrumental-variable loadings (Hägglund
 * 1982, lavaan's default) with factor variances from the implied covariances;
 * 'covratio': ratios of average within-block covariances; 'simple': unit
 * loadings and small factor variances (lavaan's "simple").
 */
function startValues(cm: CbModel, S: Mat, strategy: StartStrategy = 'fabin'): number[] {
  const { m } = cm;
  const scale = new Array<number>(cm.k).fill(0);
  const lambda = new Map<number, number>();
  m.blocks.forEach((b, j) => {
    const mk = b[0];
    if (b.length === 0) return; // higher-order: set from its components below
    if (strategy === 'simple') {
      b.forEach((i) => lambda.set(i, 1));
      scale[j] = b.length > 1 ? 0.05 : S[mk][mk];
      return;
    }
    if (strategy === 'covratio' || b.length < 3) {
      const avgCov = (i: number) => {
        const others = b.filter((o) => o !== i);
        return others.length ? mean(others.map((o) => S[i][o])) : S[i][i];
      };
      const ref = avgCov(mk);
      // Tolerances here are relative to the marker's variance, so the start
      // values do not depend on the units of the data.
      const usable = b.length > 1 && Math.abs(ref) > 1e-8 * S[mk][mk];
      b.forEach((i) => lambda.set(i, usable ? avgCov(i) / ref : 1));
    } else {
      lambda.set(mk, 1);
      for (const i of b.slice(1)) {
        const Z = b.filter((o) => o !== mk && o !== i);
        try {
          const Szz = invert(Z.map((a) => Z.map((c) => S[a][c])));
          const zMk = Z.map((z) => S[z][mk]);
          const w = Szz.map((row) => dot(row, zMk));
          const num = Z.reduce((acc, z, a) => acc + S[i][z] * w[a], 0);
          const den = Z.reduce((acc, z, a) => acc + S[mk][z] * w[a], 0);
          lambda.set(i, Math.abs(den) > 1e-10 * S[mk][mk] ? num / den : 1);
        } catch {
          lambda.set(i, 1);
        }
      }
    }
    if (b.length === 1) {
      scale[j] = S[mk][mk];
      return;
    }
    // Factor variance from off-diagonal covariances: s_il ≈ λ_i λ_l ψ.
    const est: number[] = [];
    for (let a = 0; a < b.length; a++)
      for (let c = a + 1; c < b.length; c++) {
        const ll = lambda.get(b[a])! * lambda.get(b[c])!;
        // λ_i is in units of indicator i per unit of the marker.
        const unit = Math.sqrt(S[b[a]][b[a]] * S[b[c]][b[c]]) / S[mk][mk];
        if (Math.abs(ll) > 1e-8 * unit) est.push(S[b[a]][b[c]] / ll);
      }
    scale[j] = Math.max(
      0.05 * S[mk][mk],
      Math.min(S[mk][mk], est.length ? mean(est) : 0.5 * S[mk][mk]),
    );
  });
  // Higher-order factors: half the average component variance; components keep the other half as disturbance.
  const parents = [...new Set(cm.ho.map((h) => h.parent))];
  for (const par of parents) {
    const kids = cm.ho.filter((h) => h.parent === par).map((h) => scale[h.child]);
    scale[par] = 0.5 * mean(kids);
    for (const h of cm.ho.filter((x) => x.parent === par)) scale[h.child] *= 0.5;
  }
  const unitVariance = new Set(cm.unitVariance ?? []);
  return cm.params.map((d) => {
    // (a factor with its variance at 1: the loadings in indicator units per factor SD)
    if (d.kind === 'loading')
      return (lambda.get(d.i) ?? 1) * (unitVariance.has(d.j) ? Math.sqrt(scale[d.j]) : 1);
    if (d.kind === 'hoLoading') return 1;
    if (d.kind === 'regression') return 0;
    if (d.kind === 'lvcov') {
      if (d.i === d.j) return scale[d.i];
      // fixed.x = FALSE: two covariates start at their sample covariance.
      const xs = cm.freeX ? cm.covariates : [];
      return xs.includes(d.i) && xs.includes(d.j) ? S[m.blocks[d.i][0]][m.blocks[d.j][0]] : 0;
    }
    if (d.kind === 'rescov') return 0;
    if (strategy === 'simple') return 0.5 * S[d.i][d.i];
    const l = lambda.get(d.i) ?? 1;
    return Math.max(0.1 * S[d.i][d.i], S[d.i][d.i] - l * l * scale[m.indicatorConstruct[d.i]]);
  });
}

/** ML discrepancy F = log|Σ| + tr(SΣ⁻¹) − log|S| − p, or Infinity if Σ is not PD. */
function discrepancy(
  S: Mat,
  logDetS: number,
  Sigma: Mat,
): { F: number; inv: Mat; logDet: number } | null {
  const L = cholesky(Sigma);
  if (!L) return null;
  const inv = invertPD(L);
  const logDet = logDetPD(L);
  let tr = 0;
  for (let i = 0; i < S.length; i++) for (let j = 0; j < S.length; j++) tr += S[i][j] * inv[j][i];
  return { F: logDet + tr - logDetS - S.length, inv, logDet };
}

/** One Fisher-scoring iteration of the ML fit: F and the scaled gradient at the iterate, and the step taken from it. */
export interface CbIteration {
  F: number;
  /** Largest gradient component in its parameter's own scale (scaledGradient). */
  gradient: number;
  /** The fraction of the Fisher-scoring step taken (1, ½, ¼, ...); null where the fit stopped. */
  step: number | null;
  /** The parameters at the iterate. */
  theta: number[];
}

export interface CbCore {
  theta: number[];
  X: Matrices;
  F: number;
  logDetSigma: number;
  /** Expected-information matrix of F (Fisher), used for standard errors. */
  H: Mat;
  iterations: number;
  converged: boolean;
  /** ML: the iterations of the winning attempt, and the starting values it began from. */
  trace?: CbIteration[];
  start?: StartStrategy;
}

/**
 * ML fit with a multi-start fallback: FABIN3 starts first, then the other
 * strategies if the solution did not converge or is improper (negative
 * variances). The best converged proper solution, else the lowest F, wins.
 */
export function fitCb(cm: CbModel, S: Mat, init?: number[], maxIter = 500): CbCore {
  const proper = (c: CbCore) =>
    cm.params.every(
      (d, a) => !((d.kind === 'residual' || (d.kind === 'lvcov' && d.i === d.j)) && c.theta[a] < 0),
    );
  const attempts: CbCore[] = [];
  const tryStart = (th: number[] | undefined, strategy: StartStrategy) => {
    try {
      const c = {
        ...fitCbFrom(cm, S, th ?? startValues(cm, S, strategy), maxIter),
        start: strategy,
      };
      attempts.push(c);
      return c.converged && proper(c);
    } catch {
      return false;
    }
  };
  if (init && tryStart(init, 'fabin')) return attempts[0];
  for (const strategy of ['fabin', 'covratio', 'simple'] as const)
    if (tryStart(undefined, strategy)) return attempts[attempts.length - 1];
  if (attempts.length === 0) throw new Error('Could not find valid starting values.');
  const rank = (c: CbCore) => (c.converged ? 0 : 2) + (proper(c) ? 0 : 1);
  return attempts.reduce((best, c) =>
    rank(c) < rank(best) || (rank(c) === rank(best) && c.F < best.F) ? c : best,
  );
}

function fitCbFrom(cm: CbModel, S: Mat, init: number[], maxIter: number): CbCore {
  const SL = cholesky(S);
  if (!SL)
    throw new Error(
      'The indicator covariance matrix is not positive definite (collinear or constant indicators).',
    );
  const logDetS = logDetPD(SL);
  let th = init.slice();
  let X = matrices(cm, th);
  let cur = discrepancy(S, logDetS, X.Sigma);
  if (!cur) throw new Error('Starting values give a non-positive-definite Σ.');
  const q = th.length;
  let H: Mat = zeros(q, q);
  let converged = false;
  let it = 0;
  const trace: CbIteration[] = [];
  for (; it < maxIter; it++) {
    const D = derivatives(cm, X);
    const P = cur.inv;
    // W = Σ⁻¹ − Σ⁻¹ S Σ⁻¹ ; g_a = tr(W dΣ_a) = 2c u'Wv
    const PS = mul(P, S);
    const PSP = mul(PS, P);
    const W = P.map((r, i) => r.map((v, j) => v - PSP[i][j]));
    const g = D.map((d) => 2 * d.c * dot(d.u, matVec(W, d.v)));
    // H_ab = tr(Σ⁻¹ dΣ_a Σ⁻¹ dΣ_b) = 2 c_a c_b [(u_a'Pu_b)(v_a'Pv_b) + (u_a'Pv_b)(v_a'Pu_b)]
    const Pu = D.map((d) => matVec(P, d.u));
    const Pv = D.map((d) => matVec(P, d.v));
    H = zeros(q, q);
    for (let a = 0; a < q; a++)
      for (let b = a; b < q; b++) {
        const da = D[a];
        const v =
          2 *
          da.c *
          D[b].c *
          (dot(da.u, Pu[b]) * dot(da.v, Pv[b]) + dot(da.u, Pv[b]) * dot(da.v, Pu[b]));
        H[a][b] = v;
        H[b][a] = v;
      }
    const at: CbIteration = { F: cur.F, gradient: scaledGradient(g, H), step: null, theta: th };
    trace.push(at);
    if (at.gradient < 1e-9) {
      converged = true;
      break;
    }
    // Levenberg damping when the information matrix is (locally) singular,
    // e.g. a two-indicator factor that is disconnected at the start values.
    let Hinv: Mat | null = null;
    for (let mu = 0; !Hinv && mu < 1e6; mu = mu === 0 ? 1e-6 : mu * 10) {
      try {
        Hinv = invert(
          mu === 0 ? H : H.map((r, a) => r.map((v, b) => (a === b ? v * (1 + mu) + mu : v))),
        );
      } catch {
        /* increase damping */
      }
    }
    if (!Hinv) throw new Error('The model is not identified (information matrix is singular).');
    const step = Hinv.map((row) => -row.reduce((s, v, b) => s + v * g[b], 0));
    let t = 1;
    let accepted = false;
    for (let half = 0; half < 30; half++, t /= 2) {
      const cand = th.map((v, a) => v + t * step[a]);
      let Xc: Matrices;
      try {
        Xc = matrices(cm, cand);
      } catch {
        continue;
      }
      const dc = discrepancy(S, logDetS, Xc.Sigma);
      if (dc && dc.F <= cur.F + 1e-12) {
        const improvement = cur.F - dc.F;
        th = cand;
        X = Xc;
        cur = dc;
        accepted = true;
        at.step = t;
        if (improvement < 1e-14 && half === 0) converged = true;
        break;
      }
    }
    if (!accepted || converged) {
      converged = converged || (!accepted && scaledGradient(g, H) < 1e-6);
      break;
    }
  }
  // (the iterate the fit stopped at, when the last step was taken)
  if (trace.length && trace[trace.length - 1].step !== null)
    trace.push({ F: cur.F, gradient: NaN, step: null, theta: th });
  return {
    theta: th,
    X,
    F: cur.F,
    logDetSigma: cur.logDet,
    H,
    // passes through the loop: it + 1 when it stopped early, maxIter when it ran out
    iterations: Math.min(it + 1, maxIter),
    converged,
    trace,
  };
}

/**
 * Largest gradient component in units of its parameter's own scale,
 * |g_a| / √H_aa. Rescaling a parameter by d (a variable's units) divides g_a by
 * d and H_aa by d², so this measure, unlike max |g_a|, does not depend on the
 * units the data are measured in: a variance of 4·10⁶ (SD 2000) would otherwise
 * pass a 1e-9 gradient test long before it has converged. Components whose
 * diagonal is not positive (a parameter the data do not reach yet) count as
 * unscaled.
 */
function scaledGradient(g: number[], H: Mat): number {
  let worst = 0;
  for (let a = 0; a < g.length; a++) {
    const h = H[a][a];
    worst = Math.max(worst, Math.abs(g[a]) / (h > 0 ? Math.sqrt(h) : 1));
  }
  return worst;
}

/** Gradient of the ML discrepancy F at θ (for the observed information used by MLR). */
function mlGradient(cm: CbModel, S: Mat, th: number[]): number[] {
  const X = matrices(cm, th);
  const P = invertPD(cholesky(X.Sigma)!);
  const PSP = mul(mul(P, S), P);
  const W = P.map((r, i) => r.map((v, j) => v - PSP[i][j]));
  return derivatives(cm, X).map((d) => 2 * d.c * dot(d.u, matVec(W, d.v)));
}

/**
 * Least-squares fitting, F = rᵀVr with r = vech(S − Σ(θ)): GLS (V = ½Dᵀ(S⁻¹⊗S⁻¹)D)
 * and ULS (V = I). Gauss–Newton with step halving and Levenberg damping.
 */
function fitLS(cm: CbModel, S: Mat, V: Mat, pairs: Pairs, init?: number[], maxIter = 500): CbCore {
  const s = vech(S, pairs);
  let th = init ? init.slice() : startValues(cm, S);
  const objective = (X: Matrices) => {
    const r = vech(X.Sigma, pairs).map((v, a) => s[a] - v);
    let f = 0;
    for (let a = 0; a < r.length; a++) {
      let row = 0;
      for (let b = 0; b < r.length; b++) row += V[a][b] * r[b];
      f += r[a] * row;
    }
    return { f, r };
  };
  let X = matrices(cm, th);
  let cur = objective(X);
  const q = th.length;
  let converged = false;
  let it = 0;
  for (; it < maxIter; it++) {
    const Delta = deltaMatrix(derivatives(cm, X), pairs);
    const VD = mm(V, Delta);
    const E = mm(tp(Delta), VD);
    const g = tp(VD).map((row) => -2 * dot(row, cur.r));
    if (scaledGradient(g, E) < 1e-10) {
      converged = true;
      break;
    }
    let Einv: Mat | null = null;
    for (let mu = 0; !Einv && mu < 1e6; mu = mu === 0 ? 1e-6 : mu * 10) {
      try {
        Einv = invert(
          mu === 0 ? E : E.map((r, a) => r.map((v, b) => (a === b ? v * (1 + mu) + mu : v))),
        );
      } catch {
        /* damp more */
      }
    }
    if (!Einv) throw new Error('The model is not identified (information matrix is singular).');
    const step = Einv.map((row) => -0.5 * dot(row, g));
    let accepted = false;
    for (let half = 0, tt = 1; half < 30; half++, tt /= 2) {
      const cand = th.map((v, a) => v + tt * step[a]);
      let Xc: Matrices;
      try {
        Xc = matrices(cm, cand);
      } catch {
        continue;
      }
      const oc = objective(Xc);
      if (oc.f <= cur.f + 1e-15) {
        const improvement = cur.f - oc.f;
        th = cand;
        X = Xc;
        cur = oc;
        accepted = true;
        if (improvement < 1e-16 && half === 0) converged = true;
        break;
      }
    }
    if (!accepted || converged) {
      converged = converged || scaledGradient(g, E) < 1e-7;
      break;
    }
  }
  const L = cholesky(X.Sigma);
  return {
    theta: th,
    X,
    F: cur.f,
    logDetSigma: L ? logDetPD(L) : NaN,
    H: zeros(q, q),
    // passes through the loop: it + 1 when it stopped early, maxIter when it ran out
    iterations: Math.min(it + 1, maxIter),
    converged,
  };
}

/** The covariance matrix an estimator works with: lavaan fits GLS/ULS to the unbiased (N − 1) matrix. */
export function covForEstimator(SN: Mat, n: number, estimator: CbEstimator): Mat {
  return estimator === 'GLS' || estimator === 'ULS'
    ? SN.map((r) => r.map((v) => (v * n) / (n - 1)))
    : SN;
}

export function sampleCov(cols: Float64Array[], estimator: CbEstimator): Mat {
  return covForEstimator(covarianceN(cols), cols[0].length, estimator);
}

/** Point estimates: ML for the ML family (MLM/MLMV/MLR differ only in inference), else least squares. */
export function fitEstimator(
  cm0: CbModel,
  S: Mat,
  estimator: CbEstimator,
  init?: number[],
  maxIter = 500,
): CbCore {
  const cm = modelFor(cm0, S, estimator);
  if (estimator !== 'GLS' && estimator !== 'ULS') return fitCb(cm, S, init, maxIter);
  const pairs = vechPairs(cm.p);
  const V = estimator === 'GLS' ? weightNT(invertPD(cholesky(S)!), pairs) : ulsWeights(pairs, cm);
  return fitLS(cm, S, V, pairs, init, maxIter);
}

/**
 * ULS's weight matrix over the distinct (co)variances: the identity (lavaan), or with LISREL's and EQS's
 * ½ tr[(S − Σ)²] each covariance counted twice against a variance (Bollen 1989, p. 111).
 */
function ulsWeights(pairs: [number, number][], cm: CbModel): Mat {
  return pairs.map(([i, j], a) =>
    pairs.map((_, b) => (a !== b ? 0 : cm.ulsLisrel && i !== j ? 2 : 1)),
  );
}

// ---------- data ----------

export function covarianceN(cols: Float64Array[]): Mat {
  const n = cols[0].length;
  const means = cols.map((c) => mean(c));
  return cols.map((a, i) =>
    cols.map((b, j) => {
      let s = 0;
      for (let r = 0; r < n; r++) s += (a[r] - means[i]) * (b[r] - means[j]);
      return s / n;
    }),
  );
}

export interface CbModeration {
  from: string;
  moderator: string;
  to: string;
  construct: number;
}

/**
 * Compile the model and extract its indicator columns. Moderation is modelled
 * as a latent interaction measured by matched-pair product indicators of
 * mean-centred items (Marsh, Wen & Hau 2004): the i-th indicator of the
 * predictor times the i-th indicator of the moderator, in listed order.
 */
export function prepareCb(data: Dataset, spec: ModelSpec, missing: MissingTreatment): CbInput {
  const input = prepareCbData(data, spec, missing);
  return spec.ulsWeights === 'lisrel' ? { ...input, cm: { ...input.cm, ulsLisrel: true } } : input;
}

function prepareCbData(data: Dataset, spec: ModelSpec, missing: MissingTreatment): CbInput {
  if (data.moments && data.cols.length === 0) return matrixInput(data, spec);
  // Mean replacement shrinks every variance and covariance of an indicator with missing values
  // (lavaan has no such option): CB-SEM deletes incomplete cases instead, as lavaan's default.
  const input = prepareRaw(data, spec, missing === 'mean' ? 'casewise' : missing);
  if (missing === 'mean' && input.dropped > 0)
    input.warnings.push(meanReplacementNote(input.dropped));
  return input;
}

/** The warning when a CB-SEM run with mean replacement chosen deleted incomplete cases instead. */
export const meanReplacementNote = (dropped: number) =>
  `Mean replacement is not used for CB-SEM (it shrinks the variances and covariances of the indicators with ` +
  `missing values, and lavaan has no such option): ${dropped} incomplete ${dropped === 1 ? 'case was' : 'cases were'} ` +
  'deleted (casewise, as lavaan’s default). For all the observed values choose FIML (R engine) under Missing values.';

function prepareRaw(data: Dataset, spec: ModelSpec, missing: MissingTreatment): CbInput {
  const mods = spec.moderations ?? [];
  if (mods.length === 0) {
    const cm = buildCbModel(spec);
    const { cols, dropped } = extractColumns(data, cm.m, missing);
    return rawInput(cm, cols, dropped, []);
  }
  const m0 = compileModel({ constructs: spec.constructs, paths: spec.paths });
  const { cols, dropped } = extractColumns(data, m0, missing);
  const names = [...m0.indicatorNames];
  const all = [...cols];
  const extraConstructs: ModelSpec['constructs'] = [];
  const extraPaths: ModelSpec['paths'] = [];
  for (const mo of mods) {
    const f = m0.constructs.indexOf(mo.from),
      mm = m0.constructs.indexOf(mo.moderator),
      t = m0.constructs.indexOf(mo.to);
    if (f < 0 || mm < 0 || t < 0)
      throw new Error(
        `Moderation ${mo.moderator} on ${mo.from} → ${mo.to} references an unknown construct.`,
      );
    if (m0.preds[f].length || m0.preds[mm].length) {
      throw new Error(
        `Latent interactions need an exogenous predictor and moderator; ${m0.preds[f].length ? mo.from : mo.moderator} has incoming paths.`,
      );
    }
    for (const src of [mo.from, mo.moderator]) {
      if (!spec.paths.some((p) => p.from === src && p.to === mo.to))
        throw new Error(`Moderation needs the main effect ${src} → ${mo.to}.`);
    }
    // (the same pair on paths to two outcomes: one interaction factor with a path to each; its product indicators
    //  built twice made the indicator covariance matrix singular)
    const factor = interactionName(mo.from, mo.moderator);
    extraPaths.push({ from: factor, to: mo.to });
    if (extraConstructs.some((c) => c.name === factor)) continue;
    const xi = m0.blocks[f],
      mi = m0.blocks[mm];
    const k = Math.min(xi.length, mi.length);
    const prodNames: string[] = [];
    for (let i = 0; i < k; i++) {
      const a = cols[xi[i]],
        b = cols[mi[i]];
      const ma = mean(a),
        mb = mean(b);
      const name = `${names[xi[i]]}×${names[mi[i]]}`;
      names.push(name);
      all.push(Float64Array.from(a, (v, r) => (v - ma) * (b[r] - mb)));
      prodNames.push(name);
    }
    extraConstructs.push({ name: factor, mode: 'A', type: 'factor', indicators: prodNames });
  }
  const cm = buildCbModel({
    constructs: [...spec.constructs, ...extraConstructs],
    paths: [...spec.paths, ...extraPaths],
    covariances: spec.covariances,
  });
  const ext = extractColumns({ names, cols: all }, cm.m, 'casewise');
  return rawInput(
    cm,
    ext.cols,
    dropped,
    mods.map((mo) => ({
      ...mo,
      construct: cm.m.constructs.indexOf(interactionName(mo.from, mo.moderator)),
    })),
  );
}

export interface CbInput {
  cm: CbModel;
  /** Raw indicator columns, or null for covariance-matrix input. */
  cols: Float64Array[] | null;
  /** Covariance matrix with divisor N, in model indicator order. */
  SN: Mat;
  n: number;
  /**
   * ADF Γ in model vech order, or null when unavailable (matrix input without NACOV). With observed
   * covariates (fixed.x) this is lavaan's conditional Γ (gammaFixedX), used by MLM / MLMV and MLR's h1 trace.
   */
  gamma: () => Mat | null;
  /** The unconditional ADF Γ (raw data only): MLR's first-order meat is built from the cases' full scores. */
  gammaFull?: () => Mat;
  dropped: number;
  moderations: CbModeration[];
  /** Warnings about the data step (mean replacement refused). */
  warnings: string[];
  /**
   * A pooled within-group matrix of G groups: n is then N − G (the degrees of freedom left after the groups'
   * means), and the result reports the real N, the number of cases.
   */
  pooled?: { cases: number; groups: number };
  /** The Wishart likelihood: n is then N − 1, and the result reports the real N, the number of cases. */
  wishartCases?: number;
}

/**
 * The sample-size conventions of lavaan's likelihood = "wishart" and sample.cov.rescale = FALSE. The Wishart
 * likelihood fits the unbiased matrix (divisor N − 1) with N − 1 in χ² and the standard errors, as LISREL, EQS and
 * Amos do; a covariance matrix "as given" is fitted unrescaled with N, as Kline's lavaan scripts do. The
 * log-likelihood keeps lavaan's sample size (N). A pooled within-group matrix already has its own (matrixInput).
 */
function conventionInput(input: CbInput, spec: ModelSpec, estimator: CbEstimator): CbInput {
  const asGiven = spec.sampleCovRescale === false;
  if ((!spec.likelihood && !asGiven) || input.pooled) return input;
  if (estimator !== 'ML')
    throw new Error(
      `The built-in engine applies the Wishart likelihood and an unrescaled covariance matrix with ML; with ${estimator} choose “R packages” under Calculated by.`,
    );
  if (asGiven && input.cols)
    throw new Error('An unrescaled covariance matrix applies to covariance-matrix input.');
  const n = input.n;
  // (SN has divisor N: × N / (N − 1) gives the unbiased matrix, which is the matrix as given for matrix input)
  const SN = input.SN.map((r) => r.map((v) => (v * n) / (n - 1)));
  return asGiven ? { ...input, SN } : { ...input, SN, n: n - 1, wishartCases: n };
}

function rawInput(
  cm: CbModel,
  cols: Float64Array[],
  dropped: number,
  moderations: CbModeration[],
): CbInput {
  let cache: Mat | null = null;
  let cacheFull: Mat | null = null;
  const centred = () =>
    cols.map((c) => {
      const m = mean(c);
      return c.map((v) => v - m);
    });
  const xIdx = cm.covariates.map((j) => cm.m.blocks[j][0]);
  // Observed covariates (fixed.x): lavaan 0.7 uses Γ of the y-residuals given x,
  // with zero rows for the covariate moments (gammaFixedX).
  const gamma = () => {
    if (!cache) cache = gammaFixedX(centred(), xIdx, vechPairs(cols.length));
    return cache;
  };
  return {
    cm,
    cols,
    SN: covarianceN(cols),
    n: cols[0]?.length ?? 0,
    dropped,
    moderations,
    warnings: [],
    gamma,
    gammaFull: () => {
      if (xIdx.length === 0) return gamma();
      if (!cacheFull) cacheFull = gammaADF(centred(), vechPairs(cols.length)).Gamma;
      return cacheFull;
    },
  };
}

/**
 * Summary-statistics input (as lavaan's sample.cov / sample.nobs / NACOV):
 * S is taken as the unbiased covariance matrix, NACOV in the column-major
 * vech order of the file's variables, both reordered to the model's indicators.
 */
function matrixInput(data: Dataset, spec: ModelSpec): CbInput {
  if (spec.moderations?.length)
    throw new Error(
      'Latent interactions need raw data (product indicators); this dataset is a covariance matrix.',
    );
  const mom = data.moments!;
  const cm = buildCbModel(spec);
  const idx = cm.m.indicatorNames.map((nm) => {
    const i = data.names.indexOf(nm);
    if (i < 0) throw new Error(`Indicator "${nm}" is not in the covariance matrix.`);
    return i;
  });
  if (!(mom.n > 2)) throw new Error('The covariance matrix needs a sample size N.');
  // Several groups pooled (S the pooled within-group matrix, divisor N − G): fitted with N − G degrees of freedom
  // and the matrix as given, lavaan's likelihood = "wishart" with sample.nobs = N − G + 1 (Muthén 1994).
  const groups = pooledGroups(mom);
  const n = groups ? mom.n - groups : mom.n;
  if (!(n > 2)) throw new Error('The pooled covariance matrix needs more cases than groups.');
  const SN = groups
    ? idx.map((a) => idx.map((b) => mom.S[a][b]))
    : idx.map((a) => idx.map((b) => (mom.S[a][b] * (n - 1)) / n));
  const p0 = data.names.length;
  const pos = (i: number, j: number) => {
    const hi = Math.max(i, j),
      lo = Math.min(i, j);
    return lo * p0 - (lo * (lo - 1)) / 2 + (hi - lo);
  };
  const pairs = vechPairs(idx.length);
  const G = mom.nacov
    ? pairs.map(([a, b]) =>
        pairs.map(([c, d]) => mom.nacov![pos(idx[a], idx[b])][pos(idx[c], idx[d])]),
      )
    : null;
  return {
    cm,
    cols: null,
    SN,
    n,
    gamma: () => G,
    dropped: 0,
    moderations: [],
    warnings: [],
    ...(groups ? { pooled: { cases: mom.n, groups } } : {}),
  };
}

// ---------- test statistics and fit indices ----------

interface TestStats {
  chisq: number;
  baselineChisq: number;
  /** ULS: lavaan's "standard" statistic (N − 1)·F_ULS, which has no reference distribution. */
  ulsChisq?: number;
  /** Robust traces (MLM/MLMV/MLR): tr(UΓ), tr((UΓ)²) for model and baseline. */
  trU?: number;
  trU2?: number;
  trUb?: number;
  trU2b?: number;
}

const cfiOf = (x2: number, df: number, x2b: number, dfb: number, c = 1, cb = 1) => {
  const useC = df > 0 && c !== 1 && cb !== 1;
  const t1 = Math.max(x2 - (useC ? c : 1) * df, 0);
  const t2 = Math.max(x2 - (useC ? c : 1) * df, x2b - (useC ? cb : 1) * dfb, 0);
  return Math.abs(t1) < 1e-12 && Math.abs(t2) < 1e-12 ? 1 : 1 - t1 / t2;
};
const tliOf = (x2: number, df: number, x2b: number, dfb: number, c = 1, cb = 1) => {
  const useC = df > 0 && c !== 1 && cb !== 1;
  const t1 = (x2 - (useC ? c : 1) * df) * dfb;
  const t2 = (x2b - (useC ? cb : 1) * dfb) * df;
  return df > 0 && Math.abs(t2) > 0 ? 1 - t1 / t2 : 1;
};
const rmseaOf = (x2: number, df: number, n: number, c = 1) =>
  df > 0 ? Math.sqrt(Math.max(x2 / n / df - c / n, 0)) : 0;

/**
 * The RMSEA's 90% interval, by inverting the noncentral chi-square in its noncentrality parameter, and the test of
 * close fit (H0: RMSEA ≤ .05), from a chi-square `x2` on `df` degrees of freedom with sample size `n`.
 */
export function rmseaInterval(
  x2: number,
  df: number,
  n: number,
): { low: number; high: number; p: number } {
  if (!(df > 0)) return { low: 0, high: 0, p: NaN };
  const ciFor = (target: number) => {
    const f = (ncp: number) => ncChisqCdf(x2, df, ncp) - target;
    if (f(0) < 0) return 0;
    let hi = Math.max(10, x2);
    while (f(hi) > 0 && hi < 1e7) hi *= 2;
    return Math.sqrt(bisect(f, 0, hi, 1e-9) / (n * df));
  };
  return { low: ciFor(0.95), high: ciFor(0.05), p: 1 - ncChisqCdf(x2, df, n * df * 0.05 ** 2) };
}

/**
 * Mplus's SRMR with the observed information (MLR): the differences between the observed and the model-implied
 * correlations, plus each variance's residual as a proportion of the observed variance (lavaan's srmr_mplus,
 * with the means saturated: Mplus fits them for raw data, their residuals are zero but counted). With the expected
 * information (MLM, MLMV) Mplus prints Bentler's, the engine's default.
 */
export function srmrMplus(S: Mat, Sigma: Mat, withMeans = true): number {
  const p = S.length;
  let ss = 0;
  for (let i = 0; i < p; i++) {
    const v = (S[i][i] - Sigma[i][i]) / S[i][i];
    ss += v * v;
    for (let j = 0; j < i; j++) {
      const r =
        S[i][j] / Math.sqrt(S[i][i] * S[j][j]) - Sigma[i][j] / Math.sqrt(Sigma[i][i] * Sigma[j][j]);
      ss += r * r;
    }
  }
  // Mplus estimates the means of raw data always: their p residuals are zero here but counted (withMeans).
  return Math.sqrt(ss / ((p * (p + 1)) / 2 + (withMeans ? p : 0)));
}

/**
 * Jöreskog and Sörbom's GFI for one group (Bollen 1989, pp. 276–277):
 * ML 1 − tr[(Σ̂⁻¹S − I)²] / tr[(Σ̂⁻¹S)²], GLS 1 − tr[(I − S⁻¹Σ̂)²] / p, ULS 1 − tr[(S − Σ̂)²] / tr(S²).
 * The ML formula serves the robust ML estimators too (their estimates are ML's). Undefined for other estimators.
 */
export function gfiOf(S: Mat, Sigma: Mat, estimator: CbEstimator): number | undefined {
  const p = S.length;
  // tr(A²) of a square matrix
  const trSq = (A: Mat) => {
    let t = 0;
    for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) t += A[i][j] * A[j][i];
    return t;
  };
  const minusI = (A: Mat) => A.map((r, i) => r.map((v, j) => (i === j ? v - 1 : v)));
  if (estimator === 'ML' || estimator === 'MLM' || estimator === 'MLMV' || estimator === 'MLR') {
    const A = mm(invertPD(cholesky(Sigma)!), S);
    return 1 - trSq(minusI(A)) / trSq(A);
  }
  if (estimator === 'GLS') {
    const A = mm(invertPD(cholesky(S)!), Sigma);
    return 1 - trSq(minusI(A)) / p;
  }
  if (estimator === 'ULS') {
    const D = S.map((r, i) => r.map((v, j) => v - Sigma[i][j]));
    return 1 - trSq(D) / trSq(S);
  }
  return undefined;
}

/** LISREL's AGFI from the GFI: 1 − p(p + 1) / (2 df) · (1 − GFI). Undefined without degrees of freedom. */
export function agfiOf(gfi: number, p: number, df: number): number | undefined {
  return df > 0 ? 1 - ((p * (p + 1)) / (2 * df)) * (1 - gfi) : undefined;
}

function fitIndices(
  cm: CbModel,
  S: Mat,
  core: CbCore,
  n: number,
  estimator: CbEstimator,
  ts: TestStats,
  // the sample size of the log-likelihood, AIC and BIC: n, but N − G + 1 for a pooled within-group matrix
  // (lavaan's sample.nobs there, so that both engines report the same values)
  nLogl = n,
): CbFit {
  const p = cm.p;
  const npar = cm.params.length;
  // fixed.x: covariate (co)variances are not data moments for the model (fixed.x = FALSE: they are).
  const kx = cm.freeX ? 0 : cm.covariates.length;
  // The baseline model keeps the covariates' (co)variances free (lavaan, either fixed.x).
  const kxB = cm.covariates.length;
  const pstar = (p * (p + 1)) / 2 - (kx * (kx + 1)) / 2;
  const df = pstar - npar;
  const { chisq, baselineChisq } = ts;
  const baselineDf = (p * (p + 1)) / 2 - (kxB * (kxB + 1)) / 2 - (p - kxB);
  const cfi = cfiOf(chisq, df, baselineChisq, baselineDf);
  const tli = tliOf(chisq, df, baselineChisq, baselineDf);
  // Least-squares estimators work with N − 1 throughout (as lavaan).
  const nR = estimator === 'GLS' || estimator === 'ULS' ? n - 1 : n;
  const rmsea = rmseaOf(chisq, df, nR);

  const { low: rmseaLow, high: rmseaHigh, p: rmseaP } = rmseaInterval(chisq, df, nR);

  const Sig = core.X.Sigma;
  let ss = 0;
  let ssRaw = 0;
  // Bentler's SRMR: residuals scaled by the observed standard deviations (as lavaan).
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      const raw = S[i][j] - Sig[i][j];
      const r = raw / Math.sqrt(S[i][i] * S[j][j]);
      ss += r * r;
      ssRaw += raw * raw;
    }
  const srmr = Math.sqrt(ss / ((p * (p + 1)) / 2));
  // The RMR: the same average of the unstandardised residuals.
  const rmr = Math.sqrt(ssRaw / ((p * (p + 1)) / 2));
  // Log-likelihood (and AIC/BIC) are only meaningful for the ML family.
  let logl = NaN;
  if (estimator !== 'GLS' && estimator !== 'ULS') {
    let trc = 0;
    const inv = invertPD(cholesky(Sig)!);
    for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) trc += S[i][j] * inv[j][i];
    logl = (-nLogl / 2) * (p * Math.log(2 * Math.PI) + core.logDetSigma + trc);
    // fixed.x: lavaan reports the likelihood conditional on the covariates, i.e. minus
    // the (saturated) marginal likelihood of x.
    if (kx > 0) {
      const xi = cm.covariates.map((j) => cm.m.blocks[j][0]);
      const Sxx = xi.map((a) => xi.map((b) => S[a][b]));
      logl -= (-nLogl / 2) * (kx * Math.log(2 * Math.PI) + logDetPD(cholesky(Sxx)!) + kx);
    }
  }
  const fit: CbFit = {
    chisq,
    df,
    pvalue: df > 0 ? 1 - chisqCdf(chisq, df) : NaN,
    baselineChisq,
    baselineDf,
    cfi,
    tli,
    rmsea,
    rmseaLow,
    rmseaHigh,
    rmseaP,
    srmr,
    rmr,
    logl,
    npar,
    aic: -2 * logl + 2 * npar,
    bic: -2 * logl + npar * Math.log(nLogl),
  };
  const gfi = gfiOf(S, Sig, estimator);
  if (gfi !== undefined) {
    fit.gfi = gfi;
    const agfi = agfiOf(gfi, p, df);
    if (agfi !== undefined) fit.agfi = agfi;
  }

  if (ts.trU !== undefined && df > 0) {
    let scaled: number, scaledB: number, c: number, cb: number, rmseaScaled: number;
    if (estimator === 'MLMV') {
      // Scaled-and-shifted (Asparouhov & Muthén 2010), as lavaan "scaled.shifted".
      const a = Math.sqrt(df / ts.trU2!),
        b = df - a * ts.trU;
      const ab = Math.sqrt(baselineDf / ts.trU2b!),
        bb = baselineDf - ab * ts.trUb!;
      scaled = chisq * a + b;
      scaledB = baselineChisq * ab + bb;
      fit.scalingFactor = 1 / a;
      fit.shiftParameter = b;
      c = ((1 / a) * (df - b)) / df;
      cb = ((1 / ab) * (baselineDf - bb)) / baselineDf;
      rmseaScaled = rmseaOf(scaled, df, n);
    } else {
      // Satorra–Bentler (MLM) or Yuan–Bentler (MLR) mean scaling.
      c = ts.trU / df;
      cb = ts.trUb! / baselineDf;
      scaled = chisq / c;
      scaledB = baselineChisq / cb;
      fit.scalingFactor = c;
      rmseaScaled = rmseaOf(chisq, ts.trU, n);
    }
    Object.assign(fit, {
      chisqScaled: scaled,
      dfScaled: df,
      pvalueScaled: 1 - chisqCdf(scaled, df),
      baselineChisqScaled: scaledB,
      cfiScaled: cfiOf(scaled, df, scaledB, baselineDf),
      tliScaled: tliOf(scaled, df, scaledB, baselineDf),
      // Robust indices (Brosseau-Liard & Savalei): population-corrected with ĉ.
      cfiRobust: cfiOf(chisq, df, baselineChisq, baselineDf, c, cb),
      tliRobust: tliOf(chisq, df, baselineChisq, baselineDf, c, cb),
      rmseaScaled,
      rmseaRobust: rmseaOf(chisq, df, n, c),
    });
  }
  return fit;
}

// ---------- inference per estimator ----------

/**
 * Browne's (1984) residual-based statistic with the normal-theory weight W = ½Dᵀ(S⁻¹⊗S⁻¹)D (lavaan's
 * lav_test_browne, adf = FALSE, with N − 1): (N − 1)·[rᵀWr − rᵀWΔ(ΔᵀWΔ)⁻¹ΔᵀWr]. The residuals r are
 * projected off the columns of Δ, so for a model linear in its parameters (the baseline) any r = s − Δψ
 * gives the same value, and r = s may be passed.
 */
function browneNT(W: Mat, r: number[], Delta: Mat, n: number): number {
  const Wr = W.map((row) => dot(row, r));
  const DtWr = tp(Delta).map((col) => dot(col, Wr));
  const A = quad(Delta, W);
  let projected: number;
  try {
    projected = dot(DtWr, solveSym(A, DtWr));
  } catch {
    return NaN;
  }
  return clipRounding((n - 1) * (dot(r, Wr) - projected));
}

/** A χ² statistic that rounding left slightly below 0 (a saturated model's F is 0): 0. */
const clipRounding = (stat: number) => (stat < 0 && stat > -1e-8 ? 0 : stat);

const solveSym = (A: Mat, b: number[]) => invert(A).map((row) => dot(row, b));

interface Inference {
  cov: Mat | null;
  ts: TestStats;
}

function inference(
  cm: CbModel,
  S: Mat,
  gammaOf: () => Mat | null,
  core: CbCore,
  n: number,
  estimator: CbEstimator,
  gammaFullOf?: () => Mat,
  // MLM / MLMV as Mplus: the expected information and the trace's U evaluated at the sample moments S
  // (lavaan h1.information = "unstructured") instead of the model-implied Σ̂ (lavaan's default, EQS)
  sampleH1 = false,
): Inference {
  const p = cm.p;
  const pairs = vechPairs(p);
  const X = core.X;
  const Delta = deltaMatrix(derivatives(cm, X), pairs);
  const s = vech(S, pairs);
  const sigma = vech(X.Sigma, pairs);
  const SL = cholesky(S)!;
  const Sinv = invertPD(SL);
  const inv = (M: Mat) => {
    try {
      return invert(M);
    } catch {
      return null;
    }
  };
  const sandwichCov = (Ainv: Mat, B: Mat, divisor = n) =>
    mm(mm(Ainv, B), Ainv).map((r) => r.map((v) => v / divisor));

  // Independence (baseline) model: Σ_b = diag(ψ) for outcomes; covariates keep their
  // sample (co)variances (fixed.x). Δ_b has one column per free variance.
  const xInd = new Set(cm.covariates.map((j) => cm.m.blocks[j][0]));
  const yInd = Array.from({ length: p }, (_, i) => i).filter((i) => !xInd.has(i));
  const Db: Mat = pairs.map(([i, j]) => yInd.map((k) => (i === j && i === k ? 1 : 0)));

  if (estimator === 'GLS' || estimator === 'ULS') {
    // (fixed.x = FALSE: the covariates are random, so their (co)variances are data moments with
    // free parameters, in the model and in the baseline.)
    const Wnt = weightNT(Sinv, pairs);
    const V = estimator === 'GLS' ? Wnt : ulsWeights(pairs, cm);
    const E = quad(Delta, V);
    const Einv = inv(E);
    // Baseline: free variances of the outcomes and a free covariance block of the covariates.
    const xBlock = pairs.flatMap(([i, j], a) => (xInd.has(i) && xInd.has(j) ? [a] : []));
    const DbLS: Mat = pairs.map(([i, j], a) => [
      ...yInd.map((k) => (i === j && i === k ? 1 : 0)),
      ...xBlock.map((b) => (a === b ? 1 : 0)),
    ]);
    if (estimator === 'GLS') {
      // lavaan's GLS defaults (se = "standard", test = "standard"): (ΔᵀVΔ)⁻¹ / (N − 1) and (N − 1)·F_GLS.
      const cov = Einv && Einv.map((r) => r.map((v) => v / (n - 1)));
      return {
        cov,
        ts: { chisq: clipRounding((n - 1) * core.F), baselineChisq: browneNT(Wnt, s, DbLS, n) },
      };
    }
    // ULS, lavaan ≥ 0.6.17 defaults: se = "robust.sem.nt", the sandwich
    // (ΔᵀVΔ)⁻¹ ΔᵀV Γ_NT VΔ (ΔᵀVΔ)⁻¹ / (N − 1) with the normal-theory Γ of the (unbiased) S (V the ULS weights),
    // and test = "browne.residual.nt", Browne's (1984) residual-based statistic
    // with the normal-theory weight, (N − 1)·[rᵀWr − rᵀWΔ(ΔᵀWΔ)⁻¹ΔᵀWr],
    // for the model and for the baseline (fit indices use it, as fitMeasures does).
    const cov = Einv && sandwichCov(Einv, quad(mm(V, Delta), gammaNT(S, pairs)), n - 1);
    const r = s.map((v, a) => v - sigma[a]);
    return {
      cov,
      ts: {
        chisq: browneNT(Wnt, r, Delta, n),
        baselineChisq: browneNT(Wnt, s, DbLS, n),
        ulsChisq: clipRounding((n - 1) * core.F),
      },
    };
  }

  // ML family
  const chisq = clipRounding(n * core.F);
  const Sxx = [...xInd].map((a) => [...xInd].map((b) => S[a][b]));
  const logDetSxx = Sxx.length ? logDetPD(cholesky(Sxx)!) : 0;
  const baselineChisq =
    n * (yInd.reduce((acc, i) => acc + Math.log(S[i][i]), 0) + logDetSxx - logDetPD(SL));
  const W = weightNT(invertPD(cholesky(X.Sigma)!), pairs);
  const E = quad(Delta, W);
  const Einv = inv(E);
  if (estimator === 'ML')
    return { cov: Einv && Einv.map((r) => r.map((v) => v / n)), ts: { chisq, baselineChisq } };

  const Gamma = gammaOf();
  if (!Gamma)
    throw new Error(`${estimator} needs raw data or a NACOV (asymptotic covariance) matrix.`);
  // (S with the covariances zeroed, except those among the exogenous observed variables)
  const SigmaB = S.map((r, i) =>
    r.map((v, j) => {
      const kept = i === j || (xInd.has(i) && xInd.has(j));
      return kept ? v : 0;
    }),
  );
  const Wb = weightNT(invertPD(cholesky(SigmaB)!), pairs);
  const Eb = quad(Db, Wb);

  if (estimator === 'MLM' || estimator === 'MLMV') {
    // (as Mplus: the normal-theory weight of S for the model and the baseline alike)
    const Wh = sampleH1 ? weightNT(Sinv, pairs) : W;
    const Eh = sampleH1 ? quad(Delta, Wh) : E;
    const EhInv = sampleH1 ? inv(Eh) : Einv;
    const WD = mm(Wh, Delta);
    const cov = EhInv && sandwichCov(EhInv, quad(WD, Gamma));
    const uTrace = (Wm: Mat, Dm: Mat, Em: Mat) => {
      // A singular information matrix (an unidentified model) leaves the scaled test undefined.
      const EmInv = inv(Em);
      if (!EmInv) return { tr1: NaN, tr2: NaN };
      const WDm = mm(Wm, Dm);
      const U = mm(mm(WDm, EmInv), tp(WDm)).map((r, a) => r.map((v, b) => Wm[a][b] - v));
      const UG = mm(U, Gamma);
      return { tr1: tr(UG), tr2: trProd(UG, UG) };
    };
    const m0 = uTrace(Wh, Delta, Eh);
    const b0 = sampleH1 ? uTrace(Wh, Db, quad(Db, Wh)) : uTrace(Wb, Db, Eb);
    return {
      cov,
      ts: { chisq, baselineChisq, trU: m0.tr1, trU2: m0.tr2, trUb: b0.tr1, trU2b: b0.tr2 },
    };
  }

  // MLR: observed (Hessian) information, first-order meat, Yuan–Bentler (Mplus) trace.
  const q = core.theta.length;
  const Eobs = zeros(q, q);
  for (let a = 0; a < q; a++) {
    const h = 1e-5 * Math.max(1, Math.abs(core.theta[a]));
    const up = core.theta.slice();
    up[a] += h;
    const dn = core.theta.slice();
    dn[a] -= h;
    const gu = mlGradient(cm, S, up),
      gd = mlGradient(cm, S, dn);
    for (let b = 0; b < q; b++) Eobs[b][a] = (0.5 * (gu[b] - gd[b])) / (2 * h);
  }
  const Esym = Eobs.map((r, a) => r.map((v, b) => (v + Eobs[b][a]) / 2));
  const EobsInv = inv(Esym);
  const r = s.map((v, a) => v - sigma[a]);
  // The first-order meat is the cross-product of the cases' scores at the model: built from the
  // unconditional Γ (with covariates, the h1 trace below still uses the conditional Γ, as lavaan does).
  const GammaFull = gammaFullOf ? gammaFullOf() : Gamma;
  const meatOf = (Wm: Mat, Dm: Mat, resid: number[]) => {
    const G2 = GammaFull.map((row, a) => row.map((v, b) => v + resid[a] * resid[b]));
    return quad(mm(Wm, Dm), G2);
  };
  const B0 = meatOf(W, Delta, r);
  const cov = EobsInv && sandwichCov(EobsInv, B0);
  const h1 = trProd(weightNT(Sinv, pairs), Gamma);
  const sigmaB = vech(SigmaB, pairs);
  const rb = s.map((v, a) => v - sigmaB[a]);
  const trU = h1 - (EobsInv ? trProd(B0, EobsInv) : NaN);
  const trUb = h1 - trProd(meatOf(Wb, Db, rb), invert(Eb));
  return { cov, ts: { chisq, baselineChisq, trU, trUb } };
}

// ---------- standardised quantities ----------

export function standardized(cm: CbModel, X: Matrices) {
  const { m, k } = cm;
  const sdEta = X.C.map((r, i) => Math.sqrt(r[i]));
  const sdX = X.Sigma.map((r, i) => Math.sqrt(r[i]));
  const stdLoadings = m.indicatorConstruct.map((j, i) => (X.L[i][j] * sdEta[j]) / sdX[i]);
  /** The standardised loading of indicator i on construct j (a shared indicator has one per factor). */
  const stdLoading = (i: number, j: number) => (X.L[i][j] * sdEta[j]) / sdX[i];
  const stdPaths = zeros(k, k);
  for (let t = 0; t < k; t++)
    for (const f of m.preds[t]) stdPaths[f][t] = (X.B[t][f] * sdEta[f]) / sdEta[t];
  // Total effects in [from][to] orientation: T = B + B² + …, standardised.
  const total = zeros(k, k);
  let power = stdPaths.map((r) => r.slice());
  for (let s = 0; s < k; s++) {
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) total[i][j] += power[i][j];
    power = mul(power, stdPaths);
  }
  const indirect = total.map((r, i) => r.map((v, j) => v - stdPaths[i][j]));
  const lvCor = X.C.map((r, i) => r.map((v, j) => v / (sdEta[i] * sdEta[j])));
  return { stdLoadings, stdLoading, stdPaths, total, indirect, lvCor, sdEta, sdX };
}

/**
 * Why a sample covariance matrix is not positive definite, naming the
 * variables involved, or null when it is. Every estimator needs S⁻¹ or log|S|
 * (ML, GLS, and the ULS standard errors), so this is checked once up front. A
 * constant variable is named as such; otherwise the variables with weight in
 * the eigenvector of the smallest eigenvalue of the correlation matrix (the
 * linear combination that is (nearly) constant) are listed, which finds, for
 * example, a scale score entered next to its own items.
 */
export function notPositiveDefinite(S: Mat, names: string[]): string | null {
  // (values beyond ~1e150 square past the largest double: the variance is Infinity, the correlations NaN)
  const overflow = names.filter((_, i) => S[i][i] === Infinity);
  if (overflow.length)
    return `The indicator covariance matrix cannot be computed: the values of ${overflow.join(', ')} are too large (their variance exceeds the largest number a computer represents). Rescale ${overflow.length === 1 ? 'it' : 'them'}, for example divide by a power of ten.`;
  const constant = names.filter((_, i) => !(S[i][i] > 0));
  if (constant.length)
    return `The indicator covariance matrix is not positive definite: ${constant.join(', ')} ${constant.length === 1 ? 'has' : 'have'} no variance.`;
  const d = S.map((row, i) => Math.sqrt(row[i]));
  const R = S.map((row, i) => row.map((v, j) => v / (d[i] * d[j])));
  const { values, vectors } = symEigen(R);
  const smallest = Math.min(...values);
  if (smallest > 1e-10 && cholesky(R)) return null;
  const k = values.indexOf(smallest);
  const involved = names.filter((_, i) => Math.abs(vectors[i][k]) > 0.1);
  return (
    'The indicator covariance matrix is not positive definite: ' +
    `${involved.join(', ')} are (nearly) linearly dependent — for instance a sum or mean score next to its own items, or duplicated variables. ` +
    'Remove one of them.'
  );
}

export function estimateCb(
  data: Dataset,
  spec: ModelSpec,
  missing: MissingTreatment = 'casewise',
  estimator: CbEstimator = 'ML',
): CbResult {
  if (estimator === 'WLSMV' || spec.ordered?.length || LAVAAN_MISSING.includes(missing))
    throw new Error(
      'Ordinal indicators, WLSMV, FIML, pairwise deletion and the two-stage approach are estimated by lavaan: choose the R engine.',
    );
  if (estimator === 'WLS')
    throw new Error(
      'Distribution-free estimation (ADF / WLS) is done by lavaan: choose the R engine.',
    );
  if (spec.multigroup)
    throw new Error('Multiple-group analysis is estimated by lavaan: choose the R engine.');
  if (spec.multilevel)
    throw new Error('Two-level models are estimated by lavaan: choose the R engine.');
  if (spec.esem?.blocks.length)
    throw new Error('Exploratory SEM (ESEM) is estimated by lavaan: choose the R engine.');
  if (spec.constructs.some((c) => c.type === 'composite'))
    throw new Error('Composites in CB-SEM are estimated by lavaan: choose the R engine.');
  if (spec.constructs.some((c) => c.reliability !== undefined))
    throw new Error(
      'Single indicators with a known reliability are estimated by lavaan: choose the R engine.',
    );
  if (spec.constructs.some((c) => c.freeError))
    throw new Error(
      'Single indicators with an estimated error variance are estimated by lavaan: choose the R engine.',
    );
  if (
    spec.paths.some((p) => p.label) ||
    spec.constructs.some((c) => c.loadingLabels && Object.keys(c.loadingLabels).length) ||
    spec.covariances?.some((k) => k.label) ||
    spec.defined?.length ||
    spec.waldTests?.length
  ) {
    throw new Error(
      'Parameter labels, equality constraints, defined parameters and Wald tests are estimated by lavaan: choose the R engine.',
    );
  }
  const input = conventionInput(prepareCb(data, spec, missing), spec, estimator);
  const { dropped, moderations, n } = input;
  if (n < 3) throw new Error('Not enough complete observations to estimate the model.');
  if (!input.cols && estimator === 'MLR')
    throw new Error(
      'MLR needs raw data; with a covariance matrix use MLM or MLMV (with NACOV), ML, GLS or ULS.',
    );
  const S = covForEstimator(input.SN, n, estimator);
  const singular = notPositiveDefinite(S, input.cm.m.indicatorNames);
  if (singular) throw new Error(singular);
  const cm = modelFor(input.cm, S, estimator);
  const kx = cm.freeX ? 0 : cm.covariates.length;
  const df = (cm.p * (cm.p + 1)) / 2 - (kx * (kx + 1)) / 2 - cm.params.length;
  if (df < 0)
    throw new Error(
      `The model has more parameters (${cm.params.length}) than covariances; it is not identified.`,
    );
  let core: CbCore;
  try {
    core = fitEstimator(cm, S, estimator);
  } catch (e) {
    // A singular system at this stage means parameters the data cannot separate.
    if (/singular/i.test((e as Error).message)) {
      throw new Error(
        'The model is not identified: some parameters cannot be estimated separately. Typical causes: a correlation between the disturbances of two constructs where one predicts the other, or between the only two components of a higher-order factor; or a factor with too few indicators.',
        { cause: e },
      );
    }
    throw e;
  }
  const X = core.X;
  const st = standardized(cm, X);
  const { m } = cm;
  const warnings: string[] = [...input.warnings];
  if (!core.converged)
    warnings.push(`The optimizer did not converge after ${core.iterations} iterations.`);

  const inferred = inference(
    cm,
    S,
    input.gamma,
    core,
    n,
    estimator,
    input.gammaFull,
    spec.mimic === 'Mplus',
  );
  const { ts } = inferred;
  let cov = inferred.cov;
  // Standard errors as Amos's (the amosSe option): Amos minimises C = (N − 1)·F (one group; Amos User Guide,
  // Appendix B), so its covariance matrix of the estimates is the ML one with N times N / (N − 1).
  if (spec.amosSe) {
    if (estimator !== 'ML') throw new Error('Amos’s standard errors are for the ML estimator.');
    if (input.pooled || input.wishartCases)
      throw new Error(
        'Amos’s standard errors are for the maximum-likelihood fit with N: choose “N (lavaan, Mplus)” under Sample size in χ².',
      );
    const k = n / (n - 1);
    cov = cov && cov.map((r) => r.map((v) => v * k));
  }
  if (!cov)
    warnings.push(
      'Standard errors are unavailable: the information matrix is singular, which usually means the model is not ' +
        'identified (some parameter can change without changing the fit).',
    );
  const notes: string[] = [];
  if (estimator === 'ULS')
    notes.push(
      `ULS (as lavaan ≥ 0.6.17): standard errors are robust (sandwich with the normal-theory Γ, se = "robust.sem.nt"); ` +
        `χ² and the fit indices use Browne's residual-based test (test = "browne.residual.nt"). ` +
        `The plain ULS statistic (N − 1)·F = ${ts.ulsChisq!.toFixed(3)} has no reference distribution.`,
    );
  if (cm.freeX)
    notes.push(
      `${estimator} treats the covariates as random (lavaan's fixed.x = FALSE for least squares): their variances ` +
        'and covariances are estimated.',
    );

  const name = (i: number) => m.indicatorNames[i];
  const lv = (j: number) => m.constructs[j];
  const se = (a: number) => (cov && cov[a][a] > 0 ? Math.sqrt(cov[a][a]) : null);
  const estimates: CbEstimate[] = [];
  const push = (e: Omit<CbEstimate, 'z' | 'p'>) => {
    const z = e.se ? e.est / e.se : null;
    estimates.push({ ...e, z, p: z === null ? null : normalP(z) });
  };

  const userFixed = cm.fixedCoef ?? [];
  m.blocks.forEach((b, j) => {
    if (
      b.length &&
      !cm.unitVariance?.includes(j) &&
      !cm.markerFree?.includes(j) &&
      !userFixed.some((f) => f.kind === 'loading' && f.i === b[0] && f.j === j)
    )
      push({
        kind: 'fixed-loading',
        lhs: lv(j),
        op: '=~',
        rhs: name(b[0]),
        est: 1,
        se: null,
        std: st.stdLoading(b[0], j),
      });
  });
  for (const f of userFixed) {
    if (f.kind === 'loading')
      push({
        kind: 'fixed-loading',
        lhs: lv(f.j),
        op: '=~',
        rhs: name(f.i),
        est: f.value,
        se: null,
        std: st.stdLoading(f.i, f.j),
      });
    else if (f.kind === 'regression')
      push({
        kind: 'fixed',
        lhs: lv(f.i),
        op: '~',
        rhs: lv(f.j),
        est: f.value,
        se: null,
        std: st.stdPaths[f.j][f.i],
      });
  }
  for (const f of cm.fixedThetaCov ?? [])
    push({
      kind: 'fixed',
      lhs: name(f.i),
      op: '~~',
      rhs: name(f.j),
      est: f.value,
      se: null,
      std: f.value / Math.sqrt(X.theta[f.i] * X.theta[f.j]),
    });
  const stdHo = (child: number, parent: number) =>
    (X.B[child][parent] * st.sdEta[parent]) / st.sdEta[child];
  for (const h of cm.ho)
    if (h.marker || h.fixed !== undefined)
      push({
        kind: 'fixed-loading',
        lhs: lv(h.parent),
        op: '=~',
        rhs: lv(h.child),
        est: h.fixed ?? 1,
        se: null,
        std: stdHo(h.child, h.parent),
      });
  for (const f of cm.fixedPsi)
    push({
      kind: 'fixed',
      lhs: lv(f.i),
      op: '~~',
      rhs: lv(f.j),
      est: f.value,
      se: null,
      std: f.value / (st.sdEta[f.i] * st.sdEta[f.j]),
    });
  cm.params.forEach((d, a) => {
    const est = core.theta[a];
    if (d.kind === 'loading')
      push({
        kind: d.kind,
        lhs: lv(d.j),
        op: '=~',
        rhs: name(d.i),
        est,
        se: se(a),
        std: st.stdLoading(d.i, d.j),
        index: a,
      });
    else if (d.kind === 'regression')
      push({
        kind: d.kind,
        lhs: lv(d.i),
        op: '~',
        rhs: lv(d.j),
        est,
        se: se(a),
        std: st.stdPaths[d.j][d.i],
        index: a,
      });
    else if (d.kind === 'hoLoading')
      push({
        kind: d.kind,
        lhs: lv(d.j),
        op: '=~',
        rhs: lv(d.i),
        est,
        se: se(a),
        std: stdHo(d.i, d.j),
        index: a,
      });
    // Covariances standardise by the (residual) variances: disturbance and error correlations, as lavaan's std.all.
    else if (d.kind === 'lvcov')
      push({
        kind: d.kind,
        lhs: lv(d.i),
        op: '~~',
        rhs: lv(d.j),
        est,
        se: se(a),
        std: d.i === d.j ? est / X.C[d.i][d.i] : est / Math.sqrt(X.Psi[d.i][d.i] * X.Psi[d.j][d.j]),
        index: a,
      });
    else if (d.kind === 'rescov')
      push({
        kind: d.kind,
        lhs: name(d.i),
        op: '~~',
        rhs: name(d.j),
        est,
        se: se(a),
        std: est / Math.sqrt(X.theta[d.i] * X.theta[d.j]),
        index: a,
      });
    else
      push({
        kind: d.kind,
        lhs: name(d.i),
        op: '~~',
        rhs: name(d.i),
        est,
        se: se(a),
        std: est / X.Sigma[d.i][d.i],
        index: a,
      });
  });
  // Order like lavaan: loadings, regressions, then variances/covariances.
  const order = {
    'fixed-loading': 0,
    loading: 0,
    weight: 0,
    'fixed-weight': 0,
    hoLoading: 0,
    regression: 1,
    residual: 2,
    rescov: 2,
    lvcov: 3,
    fixed: 3,
    threshold: 4,
    scale: 4,
    defined: 5,
    new: 5,
    mean: 4,
    intercept: 4,
  } as const;
  // Fixed values sort with their kind of parameter (op).
  const rank = (e: CbEstimate) => {
    if (e.kind !== 'fixed') return order[e.kind];
    return e.op === '~' ? order.regression : order.fixed;
  };
  estimates.sort((x, y) => rank(x) - rank(y));

  for (const e of estimates) {
    if (e.op === '~~' && e.lhs === e.rhs && e.est < 0)
      warnings.push(`Negative variance for ${e.lhs} (Heywood case).`);
  }

  const r2Indicators = X.theta.map((t, i) => 1 - t / X.Sigma[i][i]);
  const isChild = new Set(cm.ho.map((h) => h.child));
  const r2Constructs = m.constructs.map((_, j) =>
    m.preds[j].length || isChild.has(j) ? 1 - X.Psi[j][j] / X.C[j][j] : null,
  );
  const reliability = m.blocks.map((b, j) => {
    if (b.length === 0) return { cr: NaN, ave: NaN };
    const l = b.map((i) => st.stdLoading(i, j));
    const sum = l.reduce((s, v) => s + v, 0);
    const err = l.reduce((s, v) => s + (1 - v * v), 0);
    return {
      cr: (sum * sum) / (sum * sum + err),
      ave: l.reduce((s, v) => s + v * v, 0) / l.length,
    };
  });
  const proxyAll = scoreProxies(X.L, X.C, X.Sigma, m.blocks);
  const proxies = m.blocks.map((b, j) => (b.length >= 2 ? proxyAll[j] : null));
  const Sc = S.map((r, i) => r.map((v, j) => v / Math.sqrt(S[i][i] * S[j][j])));
  const htmtChecks = htmtChecked(m, Sc);
  notes.push(...htmtChecks.notes);
  if (input.pooled) notes.push(pooledNote(input.pooled.cases, input.pooled.groups));
  const residualCor = S.map((r, i) =>
    r.map(
      (v, j) =>
        v / Math.sqrt(S[i][i] * S[j][j]) - X.Sigma[i][j] / Math.sqrt(X.Sigma[i][i] * X.Sigma[j][j]),
    ),
  );

  const fit = fitIndices(
    cm,
    S,
    core,
    n,
    estimator,
    ts,
    input.pooled || input.wishartCases ? n + 1 : n,
  );
  // Robust ML as Mplus prints it (spec.mimic): the RMSEA interval and test of close fit from the scaled chi-square
  // taken as an ordinary one (lavaan rmsea.scaled.mplus), and with MLR (the observed information) Mplus's SRMR
  // (Byrne 2012, Tables 11.3 and 11.7).
  if (spec.mimic === 'Mplus' && fit.chisqScaled !== undefined) {
    const ci = rmseaInterval(fit.chisqScaled, fit.df, n);
    fit.rmseaScaledLow = ci.low;
    fit.rmseaScaledHigh = ci.high;
    fit.rmseaScaledP = ci.p;
    if (estimator === 'MLR') fit.srmr = srmrMplus(S, X.Sigma);
  }
  if (spec.amosCmin) {
    if (estimator !== 'ML')
      throw new Error('Amos’s minimum discrepancy (CMIN) is reported with ML.');
    if (input.pooled || input.wishartCases)
      throw new Error(
        'Amos’s CMIN is for the maximum-likelihood fit with N: choose “N (lavaan, Mplus)” under Sample size in χ².',
      );
    fit.amos = amosCminIndices(
      fit.chisq,
      fit.df,
      { chisq: fit.baselineChisq, df: fit.baselineDf },
      n,
      1,
      fit.npar,
    );
  }
  if (spec.lisrelC2) {
    if (estimator !== 'ML')
      throw new Error('LISREL’s normal-theory WLS χ² (C2) is reported with ML.');
    fit.c2 = lisrelC2Indices(
      lisrelC2Statistic(S, X.Sigma, n),
      fit.df,
      n,
      input.pooled?.cases ?? input.wishartCases ?? n,
      fit.npar,
      { chisq: fit.baselineChisq, df: fit.baselineDf },
    );
  }
  // Modification indices (modindices.ts): the ML score tests; with MLM and the test statistic as Mplus's, Mplus's
  // (each divided by the scaling correction factor). For the other estimators lavaan's conventions differ.
  const mplusMlm = estimator === 'MLM' && spec.mimic === 'Mplus' && fit.scalingFactor! > 0;
  let modindices: CbResult['modindices'];
  let modindicesError: string | undefined;
  let modindicesNote: string | undefined;
  if (estimator !== 'ML' && !mplusMlm)
    modindicesError = `The built-in engine computes modification indices for ML, and for MLM with the scaled χ² as Mplus; with ${estimator} choose “R packages” under Calculated by.`;
  else {
    try {
      modindices = modificationIndices(
        { matrices, derivatives },
        cm,
        core.theta,
        S,
        n,
        mplusMlm ? fit.scalingFactor! : 1,
      );
      if (mplusMlm)
        modindicesNote = `As Mplus with MLM: each index is the maximum-likelihood one divided by the model's scaling correction factor (${fit.scalingFactor!.toFixed(3)}), and the expected parameter changes are the maximum-likelihood ones.`;
    } catch {
      modindicesError =
        'The modification indices are not available: the information matrix of the estimates is singular.';
    }
  }

  return {
    n: input.pooled?.cases ?? input.wishartCases ?? n,
    iterations: core.iterations,
    converged: core.converged,
    constructs: m.constructs,
    indicators: m.indicatorNames.map((nm, i) => ({ name: nm, construct: m.indicatorConstruct[i] })),
    estimator,
    estimates,
    fit,
    ...(modindices ? { modindices } : {}),
    ...(modindicesError ? { modindicesError } : {}),
    ...(modindicesNote ? { modindicesNote } : {}),
    r2Indicators,
    r2Constructs,
    stdLoadings: st.stdLoadings,
    stdPaths: st.stdPaths,
    hasPath: m.hasPath,
    stdTotal: st.total,
    stdIndirect: st.indirect,
    lvCor: st.lvCor,
    reliability,
    proxies,
    residualCor,
    htmt: htmtChecks.htmt,
    htmt2: htmtChecks.htmt2,
    vcov: cov,
    moderations,
    warnings,
    droppedRows: dropped,
    ...(notes.length ? { notes } : {}),
  };
}

export { buildCbModel, matrices };
export type { CbModel, ParamDef, Matrices, StartStrategy };
export { derivatives as cbDerivatives };
