/** PLS outer weighting: Mode A (correlation), Mode B (regression), or sum scores (unit weights; Henseler 2021, ADANCO). */
export type Mode = 'A' | 'B' | 'unit';
/** Common factor (latent variable, reflective) or composite (emergent variable). */
export type ConstructType = 'factor' | 'composite';
export type WeightingScheme = 'path' | 'factor' | 'centroid';
/**
 * 'fiml': full-information maximum likelihood; 'pairwise': pairwise deletion;
 * 'twostage' / 'robusttwostage': the two-stage approach (Savalei & Bentler 2009)
 * — CB-SEM through lavaan only. 'mi': multiple imputation (mice), pooled.
 */
export type MissingTreatment =
  | 'mean'
  | 'casewise'
  | 'fiml'
  | 'mi'
  | 'pairwise'
  | 'twostage'
  | 'robusttwostage';
/** Missing-value treatments that lavaan applies itself (CB-SEM, R engine). */
export const LAVAAN_MISSING: readonly MissingTreatment[] = [
  'fiml',
  'pairwise',
  'twostage',
  'robusttwostage',
];

export interface ConstructSpec {
  name: string;
  /** Outer weighting mode used by PLS. */
  mode: Mode;
  /** Defaults to 'composite' for Mode B and 'factor' for Mode A. */
  type?: ConstructType;
  indicators: string[];
  /** PLS-SEM: outer weights given, by indicator (rescaled so that the score has unit variance); not estimated. */
  predefinedWeights?: Record<string, number>;
  /** Higher-order construct (CB-SEM): measured by these first-order constructs instead of indicators. */
  components?: string[];
  /**
   * CB-SEM (lavaan), higher-order construct: indicators of its components' factors that also load on it directly,
   * besides their own factor (a loading from the higher order, Reynolds & Keith's 2017 WISC-V model: G =~ … + Y7).
   */
  directItems?: string[];
  /** PLS-SEM higher-order construct, repeated indicators: paths construct → dimensions (reflective); absent, dimensions → construct. */
  hocDirection?: 'reflective';
  /** CB-SEM: loadings held at given values (by indicator name) instead of estimated; the marker's 1 can be replaced too. */
  fixedLoadings?: Record<string, number>;
  /** CB-SEM (lavaan): parameter labels of loadings (by indicator name); equal labels = equal values. */
  loadingLabels?: Record<string, string>;
  /**
   * CB-SEM (lavaan), several groups: loadings with a value per group (by indicator name; lavaan c(...), Mplus
   * group-specific MODEL commands): a number holds it in that group, a label names it, null leaves it free. They
   * override the invariance level (they are not held equal across groups unless their labels say so).
   */
  loadingsByGroup?: Record<string, GroupValue[]>;
  /** CB-SEM (lavaan): the factor's scale from its variance fixed at 1 (every loading estimated), or by effects coding (loadings averaging 1), instead of a marker loading. */
  scaling?: 'variance' | 'effects';
  /** PLS: a categorical exogenous variable: its single column becomes k − 1 dummies forming a Mode B composite (engine/categorical.ts). */
  categorical?: boolean;
  /** PLS: the dominant indicator, which fixes the sign of the construct (its loading made positive; cSEM's .dominant_indicators). */
  dominant?: string;
  /** Observed exogenous covariate (single indicator, CB-SEM): variances/covariances fixed at sample values (lavaan fixed.x). */
  covariate?: boolean;
  /** CB-SEM: loadings of a higher-order factor on its components held at values (by component name); a value for the first component replaces the marker's 1 (latent curve models: 1, 1, 1 and 0, 1, 2). */
  componentLoadings?: Record<string, number>;
  /** CB-SEM (lavaan): the first component's loading estimated (scale from a fixed path into the factor). */
  markerFree?: boolean;
  /** CB-SEM (lavaan): a single indicator's known reliability; its error variance is fixed at (1 − reliability) × its variance. */
  reliability?: number;
  /** CB-SEM (lavaan): a single indicator whose error variance is estimated (identified by the model) instead of 0. */
  freeError?: boolean;
  /** CB-SEM (lavaan): known reliabilities of some indicators of a multi-indicator factor (by indicator name), fixing their error variances likewise. */
  reliabilities?: Record<string, number>;
}

export interface PathSpec {
  from: string;
  to: string;
  /** CB-SEM: the coefficient is held at this value instead of estimated. */
  fixed?: number;
  /** CB-SEM (lavaan): parameter label; equal labels = equal values. */
  label?: string;
}

/** A moderator acting on the path from → to (two-stage interaction term). */
export interface ModerationSpec {
  from: string;
  moderator: string;
  to: string;
  /** PLS-SEM, seminr: interaction_term(method = …); absent = two_stage (results report two_stage explicitly). */
  method?: 'two_stage' | 'orthogonal' | 'product_indicator';
}

/**
 * A free covariance (CB-SEM double-headed arrow). Between constructs: the
 * covariance of their disturbances (exogenous constructs covary anyway).
 * Between indicators: correlated measurement errors.
 */
export interface CovarianceSpec {
  a: string;
  b: string;
  kind: 'construct' | 'indicator';
  /** Fixed at zero: two exogenous constructs that do not covary (otherwise they covary freely). */
  zero?: boolean;
  /** CB-SEM: a drawn covariance held at this value instead of estimated. */
  fixed?: number;
  /** CB-SEM (lavaan): parameter label; equal labels = equal values. */
  label?: string;
  /** CB-SEM (lavaan), several groups: a value per group (lavaan's c(...)), instead of `fixed` / `label`. */
  byGroup?: GroupValue[];
}

/** CB-SEM (lavaan), several groups: a number holds the parameter at that value in that group, a name labels it (equal names, equal parameters), null leaves it free. */
export type GroupValue = number | string | null;

/**
 * CB-SEM (lavaan): a variance, an indicator's intercept or a threshold held at a value or labelled (Mplus f1@1;
 * y1-y3 (ve1-ve3); [y1a y1b y1c] (1); [u1$1] (t)). `target` is a construct's name (its variance, or its
 * disturbance's when it is explained) or, with `indicator`, an indicator's name (its residual variance,
 * intercept or threshold number `threshold`, 1 when absent).
 */
/** `free`: written out without a value, freeing a parameter lavaan fixes by default (NA*). */
export interface ParameterSpec {
  kind: 'variance' | 'intercept' | 'threshold' | 'scale';
  target: string;
  indicator?: boolean;
  threshold?: number;
  fixed?: number;
  label?: string;
  byGroup?: GroupValue[];
  free?: true;
}

/** A three-way interaction in the equation of `to`. */
export interface ThreeWaySpec {
  from: string;
  moderator: string;
  moderator2: string;
  to: string;
}
export const threeWayName = (t: Pick<ThreeWaySpec, 'from' | 'moderator' | 'moderator2'>) =>
  `${t.from} × ${t.moderator} × ${t.moderator2}`;

/** A Gaussian copula term (Park & Gupta 2012; Hult et al. 2018) for the predictor `from` in the equation of `to`. */
export interface CopulaSpec {
  from: string;
  to: string;
}
export const copulaName = (from: string, to: string) => `GC(${from} → ${to})`;

/** Name of an interaction term; a construct times itself is its quadratic term (X²). */
export const interactionName = (from: string, moderator: string) =>
  from === moderator ? `${from}²` : `${from} × ${moderator}`;

/** `bigeomin`, `biquartimin`: bifactor rotations (Jennrich & Bentler 2011, 2012); the block's first factor is the general one. */
export type EsemRotation =
  | 'geomin'
  | 'oblimin'
  | 'quartimin'
  | 'varimax'
  | 'target'
  | 'bigeomin'
  | 'biquartimin';
export const BIFACTOR_ROTATIONS: readonly EsemRotation[] = ['bigeomin', 'biquartimin'];
/** Rotations that can be made orthogonal (Mplus's GEOMIN(ORTHOGONAL); lavaan rotation.args orthogonal). */
export const ORTHOGONALISABLE_ROTATIONS: readonly EsemRotation[] = [
  'geomin',
  'oblimin',
  'quartimin',
  'bigeomin',
  'biquartimin',
];
export type InvarianceLevel = 'configural' | 'metric' | 'scalar' | 'strict';
/** Parameters freed across groups despite the invariance level (partial invariance). */
export type FreedParameter =
  | { kind: 'loading'; construct: string; indicator: string }
  | { kind: 'intercept'; indicator: string }
  | { kind: 'regression'; from: string; to: string }
  | { kind: 'mean'; construct: string };
/** Structural parameters held equal across groups (lavaan's group.equal): the paths, the constructs' variances, covariances, and means / intercepts (the constant drawn). */
export type StructuralEquality = 'regressions' | 'lv.variances' | 'lv.covariances' | 'means';
/**
 * Multiple groups: by a data column, or (column '') the groups of a dataset of
 * several covariance matrices (a stacked model). `invariance` is the measurement
 * level; `structural` what else is held equal; `free` the exceptions.
 */
/** `meanStructure: false`: no means and intercepts in the groups (Mplus MODEL = NOMEANSTRUCTURE; lavaan meanstructure = FALSE). */
/**
 * `ordinalScales: 'free'`: with ordinal indicators and equal thresholds, their scale factors (delta) or residual
 * variances (theta) are free in every group after the first, as Mplus's default; an indicator whose thresholds
 * are freed keeps them at 1 in every group (Mplus {u3@1}). Absent: lavaan's default, 1 in every group.
 */
export interface MultigroupSpec {
  column: string;
  invariance: InvarianceLevel;
  free: FreedParameter[];
  structural?: StructuralEquality[];
  meanStructure?: false;
  ordinalScales?: 'free';
  /**
   * The invariance comparison's order with ordinal indicators: absent, thresholds first (configural, thresholds,
   * loadings, intercepts; Wu & Estabrook 2016, through semTools as the guided invariance card); 'classic': loadings
   * first (configural, metric, scalar, strict). Continuous indicators always use the classic order.
   */
  order?: 'classic';
  /** 'appearance': values per group (byGroup) are in the order the groups first appear in the data, lavaan's order
   *  (lavaan syntax, projects saved before format 3, not yet converted); absent: in the order of the group codes. */
  valueOrder?: 'appearance';
}

export interface ModelSpec {
  constructs: ConstructSpec[];
  paths: PathSpec[];
  moderations?: ModerationSpec[];
  /** PLS-SEM: three-way interactions from × moderator × moderator2; their lower-order terms and main effects are implied. */
  threeWay?: ThreeWaySpec[];
  /** PLS-SEM: Gaussian copula terms, estimated in two stages like interaction terms. */
  copulas?: CopulaSpec[];
  covariances?: CovarianceSpec[];
  /** Indicators treated as ordered categorical: CB-SEM (lavaan) thresholds, polychoric correlations, WLSMV; PLS-SEM cSEM OrdPLS/OrdPLSc. */
  ordered?: string[];
  /** CB-SEM (lavaan): defined parameters, name := expression (R syntax printed from a parsed expression). */
  defined?: { name: string; expr: string }[];
  /** CB-SEM (lavaan): Wald tests, each a set of hypotheses "left == right" (R syntax printed from parsed expressions). */
  waldTests?: { name: string; constraints: string[] }[];
  /** CB-SEM (lavaan): inequality constraints "left < right" / "left > right" (R syntax printed from parsed expressions). */
  inequalities?: string[];
  /** CB-SEM (lavaan): keep variances non-negative (bounds = "pos.var"). */
  positiveVariances?: boolean;
  /**
   * CB-SEM (lavaan): standard errors from the observed information (the Hessian; Mplus's default for ML) or the
   * expected; absent: lavaan's default, the expected, but the observed when missing values are fitted by
   * full-information ML (missing = "ml"; also with complete data).
   */
  information?: 'observed' | 'expected';
  /** CB-SEM (lavaan): start = "simple" (ModelState.startValues). */
  startValues?: 'simple';
  /** CB-SEM (lavaan): optim.method = "BFGS" (ModelState.optimizer). */
  optimizer?: 'BFGS';
  /** CB-SEM (lavaan): bounds = "standard" / "wide" (ModelState.bounds). */
  bounds?: 'standard' | 'wide';
  /** CB-SEM (lavaan), MLR: information.meat.hc (ModelState.meatHc). */
  meatHc?: 'HC1' | 'HC2' | 'HC3';
  /**
   * CB-SEM (lavaan), WLSMV with ordinal indicators: 'lavaan': lavaan 0.7's standard errors (the observed information in
   * the sandwich). Absent: Mplus's (classic WLSMV): the expected information in the sandwich, the covariance matrix of
   * the estimates divided by N rather than N − G.
   */
  wlsmvSe?: 'lavaan';
  /** CB-SEM (lavaan), WLSMV: 'meanVariance': Mplus 5's mean- and variance-adjusted χ² with estimated (rounded) df. */
  wlsmvTest?: 'meanVariance';
  /**
   * CB-SEM: Mplus's test statistic. WLSMV with ordinal indicators (lavaan): mimic = "Mplus", gamma.vcov.mplus = FALSE.
   * MLM / MLMV: the scaling and the expected information at the sample moments (lavaan h1.information = "unstructured").
   */
  mimic?: 'Mplus';
  /** CB-SEM (lavaan): CFI/TLI baseline of uncorrelated variables (otherwise the exogenous observed variables' covariances stay free). */
  baseline?: 'independence';
  /** CB-SEM (lavaan): likelihood = "wishart" (the unbiased matrix and N − 1, as LISREL, EQS, the sem package). */
  likelihood?: 'wishart';
  /** CB-SEM (lavaan): sample.cov.rescale = FALSE (covariance-matrix input fitted as given). */
  sampleCovRescale?: false;
  /** CB-SEM, ML: also LISREL 8's fit from the normal-theory WLS χ² (C2): RMSEA, NCP, AIC, CAIC and ECVI from it. */
  lisrelC2?: true;
  /** ML: also Amos's minimum discrepancy C = (N − G)·F and its indices. */
  amosCmin?: true;
  /** ML: standard errors as Amos's, the covariance matrix of the estimates on N − G (× N / (N − G)). */
  amosSe?: true;
  /** CB-SEM, ULS: LISREL's and EQS's ½ tr[(S − Σ)²], each covariance weighted twice (lavaan weights all alike). */
  ulsWeights?: 'lisrel';
  /** CB-SEM (lavaan): multiple-group analysis by a grouping column, with a level of measurement invariance. */
  multigroup?: MultigroupSpec;
  /** Sampling (survey) weights from this column: CB-SEM, lavaan's sampling.weights (robust standard errors); PLS-SEM, weighted PLS (built-in engine). */
  weights?: string;
  /** CB-SEM: sampling clusters in a single-level model (lavaan cluster =; cluster-robust standard errors). */
  cluster?: string;
  /**
   * CB-SEM: strata of a complex survey design. The model is then fitted to design-based moments (the survey
   * package; lavaan.survey's method), with `cluster` as the primary sampling units and `weights` as the design weights.
   */
  strata?: string;
  /** CB-SEM strata by Mplus's TYPE = COMPLEX sandwich (MLR) instead of the design-based moments. */
  strataMethod?: 'sandwich';
  /**
   * CB-SEM survey design with strata, lavaan.survey's options (Oberski 2014): the design variance by the stratified
   * jackknife instead of Taylor linearisation; WLS with the inverse of Gamma as weights instead of ML with
   * design-based standard errors; Gamma smoothed by the model (Yuan & Bentler). Absent: the defaults.
   */
  /**
   * CB-SEM sampling clusters and weights without strata: fitted to the design's design-based moments (the survey
   * package; lavaan.survey's method, Oberski 2014, sections 4.3 and 4.4) instead of lavaan's cluster = and
   * sampling.weights (Mplus TYPE = COMPLEX's MLR). With strata the fit is design-based anyway. The survey options
   * below then apply as well.
   */
  designBased?: true;
  surveyVariance?: 'jackknife';
  surveyEstimator?: 'wls';
  surveyGamma?: 'yuan-bentler';
  /** CB-SEM (lavaan aux =): auxiliary variables of FIML or the two-stage approach (columns not in the model; saturated correlates). */
  auxiliary?: string[];
  /** CB-SEM (lavaan): two-level model by a cluster column; between level saturated or with the same structure. */
  multilevel?: {
    column: string;
    between: 'same' | 'saturated' | 'factors' | 'model';
    betweenCovariates?: string[];
    betweenModel?: {
      lhs: string;
      op: '=~' | '~' | '~~' | '~1';
      rhs: { name: string; fixed?: number; label?: string }[];
    }[];
  };
  /** CB-SEM (lavaan): exploratory SEM blocks (construct names), whose factors load on all the block's indicators, rotated. */
  esem?: {
    blocks: string[][];
    rotation: EsemRotation;
    epsilon?: number;
    orthogonal?: boolean;
    invariant?: boolean;
  };
  /** CB-SEM (lavaan): estimate the mean structure (meanstructure = TRUE: every indicator intercept free). */
  meanStructure?: boolean;
  /** CB-SEM (lavaan): latent means (or observed variables' intercepts) to estimate, fix or label. */
  /** `bias`: the marker indicator's intercept fixed at this value instead of 0 (a known measurement bias, Hayduk 1987); with groups one value per group. */
  means?: {
    construct: string;
    fixed?: number;
    label?: string;
    bias?: number | number[];
    byGroup?: GroupValue[];
  }[];
  /** CB-SEM (lavaan): variances, indicator intercepts and thresholds held at values or labelled. */
  parameters?: ParameterSpec[];
  /** CB-SEM (lavaan), ordinal indicators: the theta parameterisation (residual variances of the latent responses fixed at 1) instead of delta. */
  parameterization?: 'theta';
  /** CB-SEM (lavaan): direct effects on indicators (lavaan y1 ~ x1), from a construct (by name) to an indicator. */
  indicatorPaths?: { from: string; to: string; fixed?: number; label?: string }[];
  /** CB-SEM (lavaan): equality constraints "left == right" on labels and defined parameters (R syntax printed from parsed expressions). */
  equalities?: string[];
  /**
   * CB-SEM (lavaan): parameters that appear only in constraints (Mplus MODEL CONSTRAINT: NEW), each with an optional
   * starting value; lavaan carries each as the loading of a factor with variance 0 (no effect on the fit).
   */
  newParameters?: { name: string; start?: number }[];
}

/** Column-oriented numeric data; NaN marks a missing value. */
/** Summary-statistics input: unbiased covariance matrix (in `names` order), N, optional NACOV (Γ, vech order). */
export interface MomentData {
  S: number[][];
  n: number;
  nacov?: number[][];
  /** The variables' means (in `names` order): a mean structure can then be estimated from the matrix. */
  means?: number[];
  /** Several groups (a stacked model): each group's own covariance matrix and N; S and n are then the pooled matrix and the total. */
  groups?: MomentGroup[];
}
/** One group's summary statistics of a multiple-group (stacked) dataset. */
export interface MomentGroup {
  label: string;
  S: number[][];
  n: number;
  means?: number[];
}

export interface Dataset {
  names: string[];
  /** Raw data columns; empty when the dataset is a covariance matrix. */
  cols: Float64Array[];
  moments?: MomentData;
  /** Text (categorical) columns, coded 1, 2, ...: the category of each code (code k = labels[k - 1]). */
  categories?: Record<string, string[]>;
}

export interface PlsOptions {
  scheme: WeightingScheme;
  maxIter: number;
  /** Convergence threshold on the sum of absolute outer-weight changes. */
  tolerance: number;
  missing: MissingTreatment;
  /** Consistent PLS (PLSc): correct common factors for attenuation. */
  consistent: boolean;
  /** Multiple imputation (missing = 'mi', R engine): number of imputed data sets, seed and the setting's method (PLS uses mice: R/pls.R). */
  mi?: { m: number; seed: number; method?: 'mice' | 'amelia' | 'micenorm' | 'joint' };
  /** Weighting approach (cSEM): PLS path modeling, or generalized structured component analysis (GSCA; Hwang & Takane 2004). */
  approach?: 'PLS-PM' | 'GSCA' | 'PCA' | 'unit' | 'MAXVAR';
  /** Second-order constructs: (disjoint) two-stage, embedded two-stage (cSEM "mixed") or repeated indicators. */
  hocApproach?: 'two_stage' | 'embedded' | 'repeated';
  /**
   * PLSc, built-in engine: where ρA comes out negative, correct with |ρA| (as cSEM and matrixpls do) instead of
   * leaving the corrected correlations, paths and loadings undefined (NaN; seminr refuses such a model). Set only
   * for a bootstrap that keeps inadmissible draws (bootInadmissible 'keep'), never for an estimate on its own.
   */
  absRhoA?: boolean;
  /**
   * Built-in engine, f²'s R² excluded: 'reestimate' (seminr, Hair et al.: the whole model re-estimated without the
   * path; the default) or 'regression' (cSEM, ADANCO, Henseler 2021: the endogenous construct regressed on the
   * other predictors with the full model's construct correlations).
   */
  fSquare?: PlsDefinitions['fSquare'];
  /**
   * The logarithm of d_G: 'ln' (Dijkstra & Henseler 2015's formula; the default) or 'log10' (ADANCO, as Henseler
   * 2021 prints it, and cSEM's calculateDG), a value (ln 10)² ≈ 5.30 times smaller. Every other quantity is the same.
   */
  dG?: PlsDefinitions['dG'];
  /** The GFI's definition (GfiType): 'ULS' (the default), 'ML' or 'GLS'. */
  gfi?: GfiType;
  /**
   * PLSc with interaction or quadratic terms: the covariances among a structural equation's explanatory terms
   * 'estimated' from the proxies with their error moments taken out (no distributional assumption on the latent
   * variables; cSEM's default, .normality = FALSE; the default), or 'normal': from the latent correlations by
   * Isserlis' theorem, the latent variables taken to be jointly normal (Dijkstra & Schermelleh-Engel 2014, as their
   * simulations; cSEM .normality = TRUE). 'normal' needs every explanatory construct of such an equation exogenous.
   */
  plscMoments?: 'estimated' | 'normal';
}

export const DEFAULT_OPTIONS: PlsOptions = {
  scheme: 'path',
  maxIter: 300,
  tolerance: 1e-7,
  missing: 'mean',
  consistent: false,
};

export interface Discrepancies {
  srmr: number;
  /** Unweighted least squares distance ½‖S − Σ̂‖². */
  dULS: number;
  /**
   * Geodesic distance ½ Σ (ln φ)², φ the eigenvalues of S⁻¹Σ̂ (Dijkstra & Henseler 2015). cSEM's
   * calculateDG() uses log10 instead, a value (ln 10)² ≈ 5.30 times smaller (PlsResult.definitions).
   */
  dG: number;
}

/**
 * Which definition a PLS result's quantities follow where the reference packages differ, so the
 * report can label them. dG: 'ln' (natural log, Dijkstra & Henseler 2015) or 'log10' (cSEM's
 * calculateDG). fSquare: 'reestimate' (seminr, Hair et al.: R² of the whole model re-estimated without
 * the path) or 'regression' (cSEM's calculatef2: R² of the endogenous construct regressed on the other
 * predictors' scores from the full model, no re-estimation).
 */
export interface PlsDefinitions {
  dG: 'ln' | 'log10';
  fSquare: 'reestimate' | 'regression';
}

/** The built-in engine's definitions, with the text the reports show. */
export const BUILTIN_PLS_DEFINITIONS: PlsDefinitions = { dG: 'ln', fSquare: 'reestimate' };
export const PLS_DEFINITION_NOTES = {
  dG: {
    ln: 'd_G uses the natural logarithm (Dijkstra & Henseler 2015); ADANCO and cSEM use log10, which gives a value (ln 10)² ≈ 5.30 times smaller.',
    log10:
      'd_G uses log10, as ADANCO and cSEM; with the natural logarithm (Dijkstra & Henseler 2015) it is (ln 10)² ≈ 5.30 times larger.',
  },
  fSquare: {
    reestimate:
      'f² follows seminr (Hair et al.): R² excluded comes from re-estimating the whole model without the path; cSEM instead regresses on the remaining predictors without re-estimating.',
    regression:
      'f² follows cSEM: R² excluded comes from regressing on the remaining predictors without re-estimating; seminr re-estimates the whole model without the path.',
  },
} as const;

/**
 * The GFI's definition (Jöreskog & Sörbom's trace forms, as cSEM's calculateGFI): 'ULS' 1 − tr[(S − Σ̂)²] / tr(S²), as
 * Schuberth, Rademaker & Henseler (2023) report it for composite models and GSCA's GFI; 'ML' 1 − tr[(Σ̂⁻¹S − I)²] /
 * tr[(Σ̂⁻¹S)²] (cSEM's default); 'GLS' 1 − tr[(I − Σ̂S⁻¹)²] / p. (Not lavaan 0.7.3's gfi, Steiger's population
 * index, which needs a χ².)
 */
export type GfiType = 'ULS' | 'ML' | 'GLS';

/** Approximate fit indices between the indicator correlations and those the model implies (cSEM's definitions). */
export interface FitIndices {
  /** Bentler & Bonett's NFI on the ML discrepancy, the null model uncorrelated indicators (cSEM's calculateNFI). */
  nfi: number;
  /** The GFI of ModelFit.indices.gfiType. */
  gfi: number;
}

/** Overall model fit after Dijkstra & Henseler (2015). */
export interface ModelFit {
  /** NFI and GFI (absent in results from before they were added, and where fit is not defined). */
  indices?: { gfiType: GfiType; saturated: FitIndices; estimated: FitIndices };
  saturated: Discrepancies;
  estimated: Discrepancies;
}

export interface ConstructQuality {
  alpha: number;
  rhoC: number;
  rhoA: number;
  ave: number;
}

/** All results are index-aligned with `constructs` / `indicators`. */
/** Generalized structured component analysis's fit measures (Hwang & Takane 2014, sec. 2.3). */
export interface GscaFit {
  /** Proportion of the variance of all indicators and components explained (Eq. 2.20). */
  fit: number;
  /** FIT adjusted for the number of free parameters (Eq. 2.21). */
  afit: number;
  /** FIT of the measurement model alone (Eq. 2.24). */
  fitm: number;
  /** FIT of the structural model alone (Eq. 2.25). */
  fits: number;
  /** Unweighted least-squares GFI of the implied covariance matrix (Eq. 2.22). */
  gfi: number;
  /** SRMR of the correlation residuals (Eq. 2.22). */
  srmr: number;
  npar: number;
}

export interface PlsResult {
  n: number;
  iterations: number;
  converged: boolean;
  constructs: string[];
  indicators: { name: string; construct: number }[];
  weights: number[];
  loadings: number[];
  /** pathCoef[from][to]; 0 where no path is specified. */
  pathCoef: number[][];
  hasPath: boolean[][];
  totalEffects: number[][];
  indirectEffects: number[][];
  /** null for exogenous constructs. */
  rSquared: (number | null)[];
  adjRSquared: (number | null)[];
  constructCor: number[][];
  quality: ConstructQuality[];
  /** cSEM's redundancy analysis: Mode B composite correlated with a Mode A version of its indicators (by construct name). */
  redundancy?: Record<string, number>;
  /** htmt[i][j] for i > j; null elsewhere. */
  htmt: (number | null)[][];
  htmt2: (number | null)[][];
  fit: ModelFit;
  /** GSCA's own fit measures: GSCA runs only (cSEM), linear one-stage models. */
  gscaFit?: GscaFit;
  consistent: boolean;
  types: ConstructType[];
  /** Moderations with the index of their interaction construct in `constructs`. */
  /** `method`: how the interaction term was built (seminr: two_stage, orthogonal, product_indicator; cSEM:
   *  csem_scores, its own estimation of products of the construct scores, which is not the two-stage approach). */
  moderations: (Omit<ModerationSpec, 'method'> & {
    method?: ModerationSpec['method'] | 'csem_scores';
    construct: number;
  })[];
  /** Three-way interactions, with the index of their construct. */
  threeWay?: (ThreeWaySpec & { construct: number })[];
  /** Gaussian copula terms, with the index of their construct and the Cramér–von Mises normality test of the predictor's scores. */
  copulas?: (CopulaSpec & { construct: number; normality: { statistic: number; p: number } })[];
  /** cSEM's weighting approach: PLS-PM (each construct's mode) or GSCA, PCA, unit (sum scores) for every construct. */
  approach?: 'PLS-PM' | 'GSCA' | 'PCA' | 'unit' | 'MAXVAR';
  /** With second-order constructs: how they were estimated. */
  hocApproach?: 'two_stage' | 'embedded' | 'repeated';
  /** fSquare[from][to]; null where no path. Its definition: definitions.fSquare. */
  fSquare: (number | null)[][];
  /** Definitions where seminr and cSEM differ (d_G's logarithm, f²); absent in results from before. */
  definitions?: PlsDefinitions;
  /** vifInner[from][to]; null where no path. */
  vifInner: (number | null)[][];
  vifOuter: number[];
  /** Standardised construct scores, one column per construct. */
  scores: Float64Array[];
  /** The R bridge's explanations of the result (blank cells, conventions), shown with the tables they concern. */
  notes?: string[];
  /** Problems with the solution (built-in engine: an inadmissible PLSc solution), shown in Messages. */
  warnings?: string[];
  droppedRows: number;
  /** WPLS (built-in engine): the sampling-weights column every correlation and regression was weighted by. */
  samplingWeights?: string;
  /** Multiple imputation: the number of imputed data sets the estimates are averaged over. */
  imputations?: number;
  /** Multiple imputation: how R imputed (mice with predictive mean matching, or with Bayesian normal regression). */
  imputationMethod?: 'mice' | 'micenorm';
  /** Second-order constructs (cSEM two-stage): loading and weight of each component, by index in `constructs`. */
  higherOrder?: { construct: number; component: number; loading: number; weight: number }[];
  /** Ordinal indicators (cSEM's OrdPLS/OrdPLSc: weights and paths from polychoric and polyserial correlations). */
  ordinal?: string[];
}

export interface BootstrapOptions {
  samples: number;
  seed: number;
  /** Confidence level of the intervals, e.g. 0.95. */
  confidence: number;
  /** One-tailed tests: p for the direction of the estimate, intervals [α, 1 − α] (default two-tailed). */
  tails?: 1 | 2;
  /** Percentile intervals (default) or bias-corrected and accelerated (BCa: needs a jackknife). */
  interval?: 'percentile' | 'bca' | 'studentized';
  /** PLSc draws that are not admissible: dropped (default, as cSEM) or kept (as matrixpls; built-in engine: a negative ρA taken as |ρA|, PlsOptions.absRhoA). */
  inadmissible?: 'drop' | 'keep';
}

export interface BootstrapStat {
  key: string;
  /** specific: one chain's indirect effect, key "specific:X:M:Y" (the R bootstrap of PLS-SEM). */
  group: 'path' | 'total' | 'indirect' | 'specific' | 'loading' | 'weight' | 'r2' | 'estimate';
  label: string;
  original: number;
  mean: number;
  sd: number;
  t: number;
  p: number;
  ciLow: number;
  ciHigh: number;
}

export interface BootstrapResult {
  samples: number;
  failed: number;
  confidence: number;
  stats: BootstrapStat[];
  /** One-tailed tests (absent: two-tailed). */
  tails?: 1 | 2;
  /** BCa intervals (absent: percentile). */
  interval?: 'percentile' | 'bca' | 'studentized';
  /** Several groups or levels: every block's statistics (stats holds the block shown). */
  byBlock?: BootstrapStat[][];
  /** Multiple imputation: bootstraps in this many imputed data sets, pooled by Rubin's rules. */
  imputations?: number;
  /** The R package that resampled (absent for the built-in engine). */
  engine?: { package: string; version: string };
  /** The random seed it ran with (stamped when stored with the results; absent in results from before). */
  seed?: number;
}
