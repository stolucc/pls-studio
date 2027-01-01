import { clampStrict, isObj } from '../parse';
import { impliedMainEffects } from './impliedMainEffects';
import { newId } from './newId';
import { parseModifications, type PostHocModification } from './posthoc';
import { parseDroppedRows, type RowExclusion } from './rows';
import { DEFAULT_FIGURE_STYLE, parseFigureStyle, type FigureStyle } from '../figure/style';
import { parseEfaDesign, type EfaDesign } from './efa';
import { DEFAULT_CHART_STYLE, parseChartStyle, type ChartStyle } from '../figure/chartStyle';
import type { CbEstimator } from '../engine/cbsem';
import type { McDesign } from '../engine/montecarlo';
import { parseDesign } from './simulation';
import { exprToR, nameError, namesIn, parseConstraint, parseExpr, parseInequality } from './expr';
import {
  BIFACTOR_ROTATIONS,
  ORTHOGONALISABLE_ROTATIONS,
  type ConstructType,
  type Dataset,
  type EsemRotation,
  type FreedParameter,
  type GroupValue,
  type InvarianceLevel,
  type MissingTreatment,
  type Mode,
  type ModelSpec,
  type MomentData,
  type MomentGroup,
  type MultigroupSpec,
  type StructuralEquality,
  type WeightingScheme,
} from '../engine/types';
import { pooledMoments } from '../data/moments';
import { filterError, normalizeData } from '../data/pipeline';
import { parseVariables, type VariableInfo } from '../data/columns';
import { parseMissingCodes, type MissingCodes } from '../data/missingCodes';
import { MAX_CATEGORIES } from '../engine/dataset';
import { parseMeasurement, type MeasurementLog } from '../measurement/state';
import { codeOrderValues, hasGroupValues } from './heldValue';

/** PLS-SEM, CB-SEM, or conditional process analysis (Hayes's PROCESS models, by OLS regression). */
export type Method = 'pls' | 'cbsem' | 'process';

export type Side = 'left' | 'right' | 'top' | 'bottom';

export interface Construct {
  id: string;
  name: string;
  /** Common factor (latent) or composite (emergent). */
  type: ConstructType;
  /** PLS outer weighting mode. */
  mode: Mode;
  indicators: string[];
  x: number;
  y: number;
  side: Side;
  /** CB-SEM higher-order construct: ids of the first-order constructs it is measured by. */
  components?: string[];
  /** CB-SEM (lavaan) higher-order construct: indicators of its components that also load on it directly (by name). */
  directItems?: string[];
  /** CB-SEM: loadings on components held at values (by component id); a value for the first component replaces the marker's 1 (a latent curve: 1, 1, 1 and 0, 1, 2). */
  componentLoadings?: Record<string, number>;
  /**
   * PLS-SEM higher-order construct, repeated indicators: 'reflective' when the construct is reflected in its
   * dimensions (paths construct → dimension; reflective-reflective type, Becker, Klein & Wetzels 2012); absent, the
   * dimensions form it (paths dimension → construct).
   */
  hocDirection?: 'reflective';
  /**
   * CB-SEM: the first loading is estimated too. A higher-order factor: the scale comes from a path into it held at a
   * value (Brown 2015, Table 8.12: STRESS BY SATIS* OPTIM; STRESS ON X1@1). A first-order factor: from another loading
   * held at a value (lavaan F =~ NA*y1 + y2 + 1*y3; Byrne 2012, ch. 5).
   */
  markerFree?: boolean;
  /** CB-SEM observed covariate (single indicator): lavaan fixed.x semantics. */
  covariate?: boolean;
  /** CB-SEM single indicator: known reliability (error variance fixed at (1 − r) × variance; otherwise 0). */
  reliability?: number;
  /** CB-SEM single indicator: its error variance estimated instead of 0, when the model identifies it (Bollen 1989, Figure 5.4: reciprocal effects with an instrument for each). R engine. */
  freeError?: boolean;
  /** CB-SEM multi-indicator factor: known reliabilities of some indicators (by name), fixing their error variances likewise (Hayduk 1987). */
  reliabilities?: Record<string, number>;
  /** Conditional process analysis: model this scale as a latent variable (lavaan::sam) instead of its mean score. */
  latent?: boolean;
  /** CB-SEM: loadings held at a value (by indicator name); a value for the first indicator replaces the marker's 1. */
  fixedLoadings?: Record<string, number>;
  /** How it is drawn: another shape than its type's, and a colour of its own (with its indicators). */
  shape?: 'rectangle' | 'octagon';
  color?: string;
  /** PLS-SEM: pre-defined outer weights, by indicator. */
  predefinedWeights?: Record<string, number>;
  /** PLS: dominant indicator (fixes the construct's sign). */
  dominant?: string;
  /** CB-SEM: labels of loadings (by indicator name); equal labels = equal loadings. */
  loadingLabels?: Record<string, string>;
  /** CB-SEM, several groups: loadings with a value per group (by indicator name; ConstructSpec.loadingsByGroup). */
  loadingsByGroup?: Record<string, GroupValue[]>;
  /**
   * CB-SEM factor: its scale from a variance fixed at 1, every loading estimated (lavaan NA*y1 + …; f ~~ 1*f; Mplus
   * f BY y1* …; f@1); or by effects coding, every loading estimated and constrained to average 1 (Little, Slegers &
   * Card 2006; lavaan only, one group); absent: the first loading fixed at 1 (marker).
   */
  scaling?: 'variance' | 'effects';
  /** Conditional process analysis: X is multicategorical, coded this way (PROCESS mcx). */
  categorical?: 'indicator' | 'sequential' | 'helmert' | 'effect';
}

export interface Path {
  id: string;
  from: string;
  to: string;
  /** CB-SEM: coefficient held at this value instead of estimated. */
  fixed?: number;
  /** CB-SEM: parameter label; parameters with the same label are equal. */
  label?: string;
  /** How it is drawn. */
  line?: 'dashed' | 'dotted';
  curved?: boolean;
  /** CB-SEM specification search (as Amos): the arrow may be dropped; the search fits the model with and without it. */
  optional?: true;
}

export interface Settings {
  /** Recalculate by itself after a change to the model. */
  autoCalculate: boolean;
  method: Method;
  /** Consistent PLS: correct common factors for attenuation (Dijkstra & Henseler 2015). */
  consistent: boolean;
  /** CB-SEM estimator; '2SLS' is Bollen's MIIV-2SLS (equation by equation, no global fit). */
  estimator: CbEstimator | '2SLS';
  /** Who calculates: the reference R packages (in the browser via webR) or the built-in engine. */
  engine: Engine;
  /** R package for PLS-SEM when engine is 'r'. */
  plsPackage: 'cSEM' | 'seminr';
  /** Weighting approach with cSEM: PLS path modeling or GSCA. */
  plsApproach: 'PLS-PM' | 'GSCA' | 'PCA' | 'unit' | 'MAXVAR';
  /**
   * PLS-SEM second-order constructs: the (disjoint) two-stage approach (cSEM "2stage", seminr two_stage),
   * the embedded two-stage approach (cSEM "mixed": repeated indicators in stage 1), or repeated
   * indicators (the dimensions' indicators measure the construct too; Becker et al. 2012; written out for
   * cSEM as its help page does, and for seminr as a composite of the repeated items).
   */
  hocApproach: HocApproach;
  /**
   * Built-in engine, PLS-SEM effect size f²: R² excluded by re-estimating the model without the path (seminr; Hair et
   * al.) or by regressing on the other predictors with the full model's construct correlations (cSEM, ADANCO;
   * Henseler 2021). The R engine follows its package (seminr re-estimates, cSEM regresses).
   */
  plsFSquare: 'reestimate' | 'regression';
  /**
   * PLSc with interaction or quadratic terms, both engines: the covariances among the explanatory terms estimated
   * from the data (cSEM's default) or from normal latent variables (Dijkstra & Schermelleh-Engel 2014; cSEM
   * .normality = TRUE). PlsOptions.plscMoments.
   */
  plscMoments: 'estimated' | 'normal';
  /**
   * PLS-SEM overall fit, the logarithm of the geodesic discrepancy d_G: natural (Dijkstra & Henseler 2015's formula)
   * or base 10 (ADANCO, as Henseler 2021 prints it, and cSEM), a value (ln 10)² ≈ 5.30 times smaller. Both engines.
   */
  plsDG: 'ln' | 'log10';
  /**
   * PLS-SEM overall fit, the GFI's definition (GfiType): ULS, as Schuberth, Rademaker & Henseler (2023) report it for
   * composite models (the default); ML, cSEM's default; or GLS (Jöreskog & Sörbom's trace forms). Both engines.
   */
  plsGfi: 'ULS' | 'ML' | 'GLS';
  /** Look of the diagram and exported figures. */
  figure: FigureStyle;
  /** The exploratory factor analysis panel's design, kept with the project. */
  efa?: EfaDesign;
  /** Text style and axis titles of the result charts. */
  charts: ChartStyle;
  scheme: WeightingScheme;
  maxIter: number;
  /** Stop criterion exponent: tolerance = 10^-stopExp. */
  stopExp: number;
  missing: MissingTreatment;
  /** Multiple imputation: number of imputed data sets. */
  miImputations: number;
  /** CB-SEM multiple imputation: mice (chained equations) or Amelia (EM with bootstrap; Honaker, King & Blackwell). */
  /** mice: predictive mean matching; micenorm: mice's Bayesian normal regression (logistic for nominal columns); amelia; joint: data augmentation
   *  under the unrestricted multivariate normal model, categorical columns through latent responses (Mplus's H1 imputation). */
  miMethod: 'mice' | 'amelia' | 'micenorm' | 'joint';
  /** Multiple imputation, CB-SEM: further columns that inform the imputation without being in the model (auxiliary variables). */
  miAuxiliary: string[];
  /** Amelia: nominal (unordered categorical) columns among the imputation's variables (Amelia's noms). */
  miNominal: string[];
  bootSamples: number;
  /** Bootstrap tests one-tailed (p in the direction of the estimate, intervals [α, 1 − α]) or two-tailed. */
  bootTails: 'two' | 'one';
  /** Bootstrap intervals: percentile, or bias-corrected and accelerated (BCa; adds a jackknife). */
  bootInterval: 'percentile' | 'bca' | 'studentized';
  /**
   * PLSc bootstrap draws with a loading or reliability above 1 or an impossible construct correlation: dropped (cSEM's
   * default) or kept (as matrixpls's default, and simulations that used it, e.g. Aguirre-Urreta & Rönkkö 2018).
   */
  bootInadmissible: 'drop' | 'keep';
  seed: number;
  confidence: number;
  /** Conditional process analysis: moderator values at which effects are probed. */
  probe: 'percentiles' | 'meansd';
  /** Conditional process analysis with X moderating M → Y (model 74): values of X compared (null: automatic). */
  counterfactual: { xref: number; xcf: number } | null;
  /** CB-SEM latent interactions: product indicators (lavaan), LMS or QML (modsem). */
  interaction: 'product' | 'lms' | 'qml';
  /** Conditional process analysis: heteroskedasticity-consistent standard errors (PROCESS's hc option). */
  hc: 'none' | 'HC0' | 'HC1' | 'HC2' | 'HC3' | 'HC4';
}

export interface DataInfo {
  fileName: string;
  rows: number;
  missingCells: number;
  excluded: { name: string; reason: string }[];
  /** 'matrix' for covariance-matrix (summary statistics) datasets. */
  kind?: 'raw' | 'matrix';
  hasNacov?: boolean;
  /** Columns reverse-coded in the app (x -> min + max - x), with their scale. */
  reversed?: { name: string; min: number; max: number }[];
  /** Columns computed from a formula over other columns (data/compute.ts), in the order they were added. */
  computed?: { name: string; expr: string }[];
  /** Cases excluded in the app (e.g. outliers), kept so they can be restored (model/rows.ts). */
  droppedRows?: RowExclusion[];
  /**
   * The dataset-level filter (data/pipeline.ts): only the rows where the condition, a formula of
   * data/compute.ts, is true are analysed; the others are the last entry of droppedRows.
   */
  filter?: { expr: string };
  /** Measurement levels and value labels of columns (data/columns.ts). */
  variables?: VariableInfo[];
  /** User-defined missing values of numeric columns, treated as missing everywhere (data/missingCodes.ts). */
  missingCodes?: MissingCodes[];
}

/** PLS-SEM (seminr): how an interaction term is built; absent = the two-stage approach (products of construct scores). */
export type InteractionMethod = 'orthogonal' | 'product_indicator';
export const INTERACTION_METHOD_NAMES: Record<InteractionMethod, string> = {
  orthogonal: 'orthogonalising',
  product_indicator: 'product indicators',
};

/** A construct moderating a structural path (drawn as an arrow onto that arrow). */
export interface Moderation {
  id: string;
  moderator: string;
  path: string;
  /** PLS-SEM, seminr: interaction_term(method = …); absent = two_stage. cSEM and CB-SEM have their own single approach. */
  method?: InteractionMethod;
}

/**
 * CB-SEM double-headed arrow. kind 'construct': a and b are construct ids
 * (covariance of their disturbances when endogenous). kind 'indicator': a and
 * b are indicator names (correlated measurement errors).
 */
export interface Correlation {
  id: string;
  kind: 'construct' | 'indicator';
  a: string;
  b: string;
  /** Two exogenous constructs fixed as uncorrelated (covariance 0) instead of the default free covariance. */
  zero?: boolean;
  /** CB-SEM: a drawn covariance held at this value instead of estimated. */
  fixed?: number;
  /** CB-SEM: parameter label; parameters with the same label are equal. */
  label?: string;
  /** CB-SEM, several groups: a value or label per group (lavaan c(...)) instead of `fixed` / `label`. */
  byGroup?: GroupValue[];
  /** CB-SEM specification search (as Amos): the covariance may be dropped (fixed at zero). */
  optional?: true;
}

/**
 * CB-SEM: a variance, an indicator's intercept or a threshold held at a value or labelled (lavaan f1 ~~ 1*f1,
 * y1 ~~ ve1*y1, y1 ~ i*1, u1 | t*t1; Mplus f1@1, y1 (ve1), [y1] (i), [u1$1] (t)). `target`: a construct id
 * (its variance, or its disturbance's) or, with `indicator`, an indicator's name.
 */
/**
 * `kind: 'scale'`: an ordinal indicator's scale factor (delta parameterisation; lavaan ~*~, Mplus {u1}). `free`: written
 * out without a value or label, which frees a parameter lavaan fixes by default (an ordinal indicator's scale factor, or
 * its residual variance in the theta parameterisation; lavaan NA*, Mplus {u2} or u2).
 */
export interface ParameterTerm {
  id: string;
  kind: 'variance' | 'intercept' | 'threshold' | 'scale';
  target: string;
  indicator?: boolean;
  threshold?: number;
  fixed?: number;
  label?: string;
  byGroup?: GroupValue[];
  free?: true;
}

/**
 * CB-SEM: a direct effect on an indicator (lavaan y1 ~ x1; Mplus y1 ON x1), beside its loading: from a construct
 * or covariate (`from`, a construct id) to an indicator (`to`, its name), as in MIMIC models with direct effects.
 */
export interface IndicatorPath {
  id: string;
  from: string;
  to: string;
  fixed?: number;
  label?: string;
}

/** CB-SEM: a defined parameter, name := expression over labels (e.g. an indirect effect a*b). */
export interface DefinedParameter {
  id: string;
  name: string;
  expr: string;
}
/**
 * CB-SEM: a parameter that appears only in constraints (Mplus MODEL CONSTRAINT: NEW), e.g. gamma in
 * L1 == gamma*exp(gamma*1), a nonlinear growth model's loadings; with an optional starting value (NEW(gamma*-2)).
 */
export interface NewParameter {
  id: string;
  name: string;
  start?: number;
}
/** CB-SEM: a Wald test of one or more hypotheses "left == right" (one per line). */
export interface WaldTest {
  id: string;
  name: string;
  constraints: string;
}

/**
 * Moderated moderation (conditional process analysis): a construct moderating
 * a moderation, i.e. the three-way interaction path × W × Z. Drawn as an arrow
 * onto the moderation's arrow; the two-way terms below it are implied.
 */
export interface ThreeWay {
  id: string;
  /** The moderation (path × W) being moderated. */
  moderation: string;
  /** Z. */
  moderator: string;
}

/**
 * One statement of a two-level model's between level as written in syntax (lavaan's level: 2 block): `lhs op rhs`,
 * each right-hand term a data column or a between-level factor, fixed at a value or labelled. `~1` is an intercept
 * or mean (its one term is named "1"). Names are column or factor names, not construct ids.
 */
export interface BetweenStatement {
  lhs: string;
  op: '=~' | '~' | '~~' | '~1';
  rhs: { name: string; fixed?: number; label?: string }[];
}

/** PLS-SEM: a Gaussian copula term for this path's predictor in its outcome's equation. */
export interface Copula {
  id: string;
  path: string;
}

/** A count indicator's distribution. */
export type CountKind = 'poisson' | 'nb' | 'zip' | 'zinb';
export const COUNT_KINDS: readonly CountKind[] = ['poisson', 'nb', 'zip', 'zinb'];

/** A comment on the diagram; not part of the model. */
export interface Note {
  id: string;
  x: number;
  y: number;
  text: string;
}

export interface ModelState {
  notes?: Note[];
  constructs: Construct[];
  paths: Path[];
  moderations: Moderation[];
  copulas?: Copula[];
  correlations?: Correlation[];
  threeWay?: ThreeWay[];
  /** Indicators (data columns) treated as ordered categorical: WLSMV in CB-SEM, OrdPLS/OrdPLSc (cSEM, polychoric correlations) in PLS-SEM. */
  ordered?: string[];
  /**
   * CB-SEM: indicators (data columns) declared as counts, by name: Poisson, negative binomial, zero-inflated Poisson or
   * zero-inflated negative binomial (Mplus COUNT = u, u (nb), u (i), u (nbi)). Such models are estimated by maximum
   * likelihood with numerical integration (the Integration ML card, from the diagram: model/countModel.ts), not lavaan.
   */
  count?: Record<string, CountKind>;
  defined?: DefinedParameter[];
  /** CB-SEM (lavaan): parameters used only in constraints (Mplus NEW). */
  newParameters?: NewParameter[];
  waldTests?: WaldTest[];
  /** CB-SEM (lavaan): inequality constraints on labelled parameters, one per line ("a > 0", "a < b"). */
  inequalities?: string;
  /** CB-SEM (lavaan): keep (residual) variances non-negative (bounds = "pos.var"). */
  positiveVariances?: boolean;
  /** CB-SEM (lavaan): starting values from lavaan's "simple" rule (loadings 1, variances 0.05) instead of its default (Troubleshoot tab). */
  startValues?: 'simple';
  /** CB-SEM (lavaan): the BFGS optimiser instead of lavaan's default (nlminb) (Troubleshoot tab). */
  optimizer?: 'BFGS';
  /** CB-SEM (lavaan): bounded estimation of variances and loadings (bounds = "standard" / "wide"; De Jonckere & Rosseel 2022) (Troubleshoot tab). */
  bounds?: 'standard' | 'wide';
  /** CB-SEM (lavaan), MLR: the small-sample correction of the sandwich standard errors (information.meat.hc, lavaan 0.7-3) (Troubleshoot tab). */
  meatHc?: 'HC1' | 'HC2' | 'HC3';
  /**
   * CB-SEM (lavaan): standard errors from the observed information (the Hessian; Mplus's default for ML) or the
   * expected; absent: lavaan's default, the expected, but the observed when missing values are fitted by
   * full-information ML (missing = "ml"; also with complete data).
   */
  information?: 'observed' | 'expected';
  /** CB-SEM (lavaan), WLSMV with ordinal indicators: 'lavaan': lavaan 0.7's standard errors (the observed information in the sandwich); absent: Mplus's (classic WLSMV, the expected information; the default, also for projects saved before the option). */
  wlsmvSe?: 'lavaan';
  /**
   * CB-SEM (lavaan), WLSMV with ordinal indicators, one group: 'meanVariance': the test statistic of Mplus 5 and earlier,
   * the mean- and variance-adjusted χ² with its degrees of freedom estimated and rounded to the nearest integer
   * (Asparouhov & Muthén 2010, eqs. 2–3; lavaan test = "mean.var.adjusted" with mimic = "Mplus"); absent: the scaled and
   * shifted χ² with the model's df (Mplus 6 and later, lavaan's WLSMV).
   */
  wlsmvTest?: 'meanVariance';
  /**
   * CB-SEM: the test statistic as Mplus's. WLSMV with ordinal indicators (lavaan): mimic = "Mplus" (with groups its
   * test-statistic options, the equalities unchanged). MLM / MLMV (lavaan and the built-in engine): the scaling at the
   * sample moments, h1.information = "unstructured".
   */
  mimic?: 'Mplus';
  /** CB-SEM (lavaan): the baseline of CFI and TLI. Absent: the covariances among exogenous observed variables stay free (Mplus; lavaan with fixed.x); 'independence': every variable uncorrelated (LISREL; lavaan when the syntax writes those covariances out). */
  baseline?: 'independence';
  /** CB-SEM (lavaan): 'wishart': χ² and standard errors with N − 1 and the covariance matrix as given (LISREL, EQS, CALIS, the sem package; Amos's default is amosCmin); absent: lavaan's normal likelihood with N. */
  likelihood?: 'wishart';
  /** CB-SEM (lavaan), covariance-matrix input: false fits the matrix as given instead of rescaling it by (N − 1)/N (lavaan's sample.cov.rescale = FALSE; Kline's scripts). */
  sampleCovRescale?: false;
  /**
   * CB-SEM, ML: also LISREL 8's indices from its normal-theory weighted least squares χ² (C2), from which LISREL 8
   * computes RMSEA, its interval and test of close fit, NCP, AIC, CAIC and ECVI (CFI and NNFI stay on the minimum
   * fit χ²).
   */
  lisrelC2?: true;
  /**
   * CB-SEM, ML with N: also Amos's minimum discrepancy, C = (N − G)·F at the same estimates (Amos fits the ML covariance
   * matrix and multiplies by N − G), and the CMIN/DF, NCP, F0, RMSEA, PCLOSE, CFI, TLI and AIC Amos derives from it.
   */
  amosCmin?: true;
  /**
   * CB-SEM, ML with N: standard errors as Amos's. Amos minimises C = (N − G)·F (IBM SPSS Amos User Guide, Appendix B),
   * so its covariance matrix of the estimates is lavaan's normal-theory one × N / (N − G); z, p, intervals, Wald tests
   * and the critical ratios for differences follow (Example 6). Estimates unchanged.
   */
  amosSe?: true;
  /** CB-SEM, ULS: LISREL's and EQS's ½ tr[(S − Σ)²], each covariance weighted twice (lavaan weights all alike). */
  ulsWeights?: 'lisrel';
  /** CB-SEM: multiple groups by a data column, with measurement invariance (constructs by id in `free`). */
  multigroup?: MultigroupSpec;
  /**
   * 'appearance': the values per group (byGroup) are in the order the groups first appear in the data, lavaan's
   * order, as lavaan syntax writes c(...) and projects before format 3 stored them; converted to the order of the
   * group codes (heldValue.ts codeOrderValues) once the data are known. Absent: in the order of the group codes.
   */
  groupValueOrder?: 'appearance';
  /** CB-SEM: two-level model by a cluster column. */
  /** between: 'factors': each factor measured by the same indicators between clusters, regressed on `betweenCovariates` (cluster-level variables), as lavaan's tutorial model. */
  /** between: 'model': the between-level model as written in syntax (lavaan's level: 2 block, Mplus %BETWEEN%), `betweenModel`. */
  multilevel?: {
    column: string;
    between: 'same' | 'saturated' | 'factors' | 'model';
    betweenCovariates?: string[];
    betweenModel?: BetweenStatement[];
  };
  /** CB-SEM: sampling (survey) weights column. */
  weights?: string;
  /**
   * CB-SEM: sampling clusters of a complex design (lavaan's cluster = in a single-level model: cluster-robust
   * standard errors and, with MLR, a Yuan-Bentler scaled test, as Mplus TYPE = COMPLEX). Not a two-level model.
   */
  cluster?: string;
  /**
   * CB-SEM: strata of a complex survey design (Mplus TYPE = COMPLEX with STRATIFICATION). The model is then fitted to
   * design-based means and covariances (the survey package; lavaan.survey's method), with `cluster` as the primary
   * sampling units and `weights` as the design weights.
   */
  strata?: string;
  /**
   * CB-SEM strata: `sandwich` takes Mplus's TYPE = COMPLEX with STRATIFICATION instead of the design-based moments,
   * the MLR sandwich over the strata (each case its own sampling unit, or the clusters nested in the strata) with
   * FIML allowed (Keith 2019, Figure 22.28). Absent: the design-based fit.
   */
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
  /**
   * CB-SEM, FIML or the two-stage approach: auxiliary variables (lavaan aux =), columns not in the model that make missing at
   * random more plausible: saturated correlates (Graham 2003) with FIML, part of the first-stage EM with the two-stage approach.
   */
  auxiliary?: string[];
  /** CB-SEM: exploratory SEM blocks (construct ids) and their rotation. */
  /** `epsilon`: geomin's ε (lavaan's default 0.001; Mplus uses 0.0001 for two factors). */
  /** `orthogonal`: the rotation kept orthogonal (uncorrelated factors). A bifactor rotation's general factor is the block's first. */
  /** `invariant`: the blocks' loadings equal (the k-th indicators of the blocks alike), rotated jointly (geomin; Mplus ex. 5.26). */
  esem?: {
    blocks: { id: string; constructs: string[] }[];
    rotation: EsemRotation;
    epsilon?: number;
    orthogonal?: boolean;
    invariant?: boolean;
  };
  /**
   * CB-SEM (lavaan): the mean structure. `constant` is the triangle ("1") on the canvas; its
   * presence turns the mean structure on (every indicator intercept is estimated, lavaan's
   * default). `means` are its arrows: the latent mean of a construct, or the intercept of an
   * observed variable; free, fixed at a value, or labelled.
   */
  constant?: { x: number; y: number };
  means?: MeanTerm[];
  /** CB-SEM (lavaan): variances, indicator intercepts and thresholds held at values or labelled. */
  parameters?: ParameterTerm[];
  /** CB-SEM (lavaan), ordinal indicators: the theta parameterisation instead of delta (Mplus PARAMETERIZATION = THETA). */
  parameterization?: 'theta';
  /** CB-SEM: direct effects of constructs or covariates on indicators. */
  indicatorPaths?: IndicatorPath[];
  /** CB-SEM: post hoc modifications made after seeing results (freed from the Diagnose misfit panel, non-significant paths deleted): model/posthoc.ts. */
  modifications?: PostHocModification[];
  /** Measurement-quality helpers: pairs marked conceptually similar (HTMT 0.90) and the deleted-items log. */
  measurement?: MeasurementLog;
}

/** An arrow from the constant: a latent mean (or an observed variable's intercept) of construct `target`. */
/** `bias`: the marker indicator's intercept fixed at this value instead of 0 (a known measurement bias; one value per group with groups). */
export interface MeanTerm {
  id: string;
  target: string;
  fixed?: number;
  label?: string;
  bias?: number | number[];
  /** Values per group (lavaan c(...)): a number holds the mean in that group, null leaves it free. */ byGroup?: GroupValue[];
}

/**
 * Count declarations from a project file: an object of indicator name to kind, every kind known and no indicator also
 * ordinal (anything else is an invalid file); names that are no longer indicators of the model (removed since) are dropped.
 */
function parseCount(
  raw: unknown,
  indicators: Set<string>,
  ordered: unknown[],
): Pick<ModelState, 'count'> {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw))
    throw new Error(
      'Invalid project file: count indicators must be an object of indicator names and kinds.',
    );
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 5000) throw new Error('Invalid project file: too many count indicators.');
  for (const [k, v] of entries) {
    if (k.length > 200)
      throw new Error('Invalid project file: a count indicator’s name is too long.');
    if (!COUNT_KINDS.includes(v as CountKind))
      throw new Error(`Invalid project file: “${k.slice(0, 80)}” has an unknown count kind.`);
    if (ordered.includes(k))
      throw new Error(
        `Invalid project file: “${k.slice(0, 80)}” is declared both ordinal and a count.`,
      );
  }
  const kept = entries.filter(([k]) => indicators.has(k));
  return kept.length ? { count: Object.fromEntries(kept) as Record<string, CountKind> } : {};
}

/** Drop mean arrows whose construct is gone, and all of them without the constant. */
/**
 * CB-SEM: whether the model is fitted to design-based moments (the survey package, as lavaan.survey): always with
 * strata; without strata when designBased asks for it and there are sampling clusters or weights.
 */
export function designBasedFit(
  model: Pick<ModelState, 'strata' | 'strataMethod' | 'designBased' | 'cluster' | 'weights'>,
): boolean {
  if (model.strata) return model.strataMethod !== 'sandwich';
  return model.designBased === true && Boolean(model.cluster || model.weights);
}

export function pruneMeans(model: ModelState): ModelState {
  if (!model.means?.length) return model;
  if (!model.constant) {
    const { means: _m, ...rest } = model;
    return rest;
  }
  const ids = new Set(model.constructs.map((c) => c.id));
  const means = model.means.filter((t) => ids.has(t.target));
  return means.length === model.means.length ? model : { ...model, means };
}

/** Drop fixed loadings and loading labels of indicators that left their construct. */
export function pruneFixedLoadings(model: ModelState): ModelState {
  const stale = (r: Record<string, unknown> | undefined, c: Construct) =>
    !!r && Object.keys(r).some((i) => !c.indicators.includes(i));
  if (
    !model.constructs.some(
      (c) => stale(c.fixedLoadings, c) || stale(c.loadingLabels, c) || stale(c.loadingsByGroup, c),
    )
  )
    return model;
  const keep = <T>(r: Record<string, T> | undefined, c: Construct) =>
    r ? Object.fromEntries(Object.entries(r).filter(([i]) => c.indicators.includes(i))) : {};
  return {
    ...model,
    constructs: model.constructs.map((c) => {
      const fixedLoadings = keep(c.fixedLoadings, c),
        loadingLabels = keep(c.loadingLabels, c),
        loadingsByGroup = keep(c.loadingsByGroup, c);
      const { fixedLoadings: _f, loadingLabels: _l, loadingsByGroup: _g, ...rest } = c;
      return {
        ...rest,
        ...(Object.keys(fixedLoadings).length ? { fixedLoadings } : {}),
        ...(Object.keys(loadingLabels).length ? { loadingLabels } : {}),
        ...(Object.keys(loadingsByGroup).length ? { loadingsByGroup } : {}),
      };
    }),
  };
}

/** The indicators a higher-order construct can load directly: those of its components that are first-order factors. */
export function directItemCandidates(model: ModelState, c: Construct): string[] {
  const comps = new Set(c.components ?? []);
  return model.constructs
    .filter((k) => comps.has(k.id) && k.type === 'factor' && !k.components?.length)
    .flatMap((k) => k.indicators);
}

/** Drop direct loadings on a higher-order construct whose item is no longer an indicator of one of its components. */
export function pruneDirectItems(model: ModelState): ModelState {
  const stale = (c: Construct) => {
    if (!c.directItems?.length) return false;
    const ok = new Set(directItemCandidates(model, c));
    return c.directItems.some((i) => !ok.has(i));
  };
  if (!model.constructs.some(stale)) return model;
  return {
    ...model,
    constructs: model.constructs.map((c) => {
      if (!stale(c)) return c;
      const ok = new Set(directItemCandidates(model, c));
      const kept = c.directItems!.filter((i) => ok.has(i));
      const { directItems: _d, ...rest } = c;
      return kept.length ? { ...rest, directItems: kept } : rest;
    }),
  };
}

/**
 * Drop direct effects on indicators whose construct or indicator is no longer in the model
 * (after a construct is deleted or an indicator unassigned).
 */
export function pruneIndicatorPaths(model: ModelState): ModelState {
  if (!model.indicatorPaths?.length) return model;
  const ids = new Set(model.constructs.map((c) => c.id));
  const assigned = new Set(model.constructs.flatMap((c) => c.indicators));
  const kept = model.indicatorPaths.filter((p) => ids.has(p.from) && assigned.has(p.to));
  if (kept.length === model.indicatorPaths.length) return model;
  const { indicatorPaths: _p, ...rest } = model;
  return kept.length ? { ...rest, indicatorPaths: kept } : rest;
}

export function pruneCorrelations(model: ModelState): ModelState {
  if (!model.correlations?.length) return model;
  const ids = new Set(model.constructs.map((c) => c.id));
  const assigned = new Set(model.constructs.flatMap((c) => c.indicators));
  const ok = (k: Correlation) =>
    k.a !== k.b &&
    (k.kind === 'construct'
      ? ids.has(k.a) && ids.has(k.b)
      : assigned.has(k.a) && assigned.has(k.b));
  const kept = model.correlations.filter(ok);
  return kept.length === model.correlations.length ? model : { ...model, correlations: kept };
}

/**
 * Pairs of exogenous constructs whose correlation is a modelling choice: two
 * latent constructs (not covariates), except factors of one ESEM block, which
 * the rotation correlates. Undrawn, such a pair is uncorrelated (CB-SEM: the
 * diagram is the model, as in AMOS).
 */
export function exogenousPairs(model: ModelState): [Construct, Construct][] {
  const endo = endogenousIds(model);
  const exo = model.constructs.filter(
    (c) =>
      !endo.has(c.id) &&
      !c.covariate &&
      (c.indicators.length > 0 ||
        (c.components?.length ?? 0) > 0 ||
        isBifactorGeneral(model, c.id)),
  );
  const block = new Map(
    (model.esem?.blocks ?? []).flatMap((b) => b.constructs.map((id) => [id, b.id] as const)),
  );
  const out: [Construct, Construct][] = [];
  for (let i = 0; i < exo.length; i++)
    for (let j = i + 1; j < exo.length; j++) {
      const a = exo[i],
        b = exo[j];
      if (block.has(a.id) && block.get(a.id) === block.get(b.id)) continue;
      out.push([a, b]);
    }
  return out;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** Construct pairs with a correlation record (drawn, or fixed at zero = confirmed uncorrelated). */
const recorded = (model: ModelState) =>
  new Set(
    (model.correlations ?? []).filter((k) => k.kind === 'construct').map((k) => pairKey(k.a, k.b)),
  );

/** Exogenous pairs with no correlation drawn and not confirmed as uncorrelated. */
export function unconfirmedUncorrelated(model: ModelState): [Construct, Construct][] {
  const has = recorded(model);
  return exogenousPairs(model).filter(([a, b]) => !has.has(pairKey(a.id, b.id)));
}

/**
 * Projects from before correlations were explicit (file format 1): CB-SEM
 * estimated every undrawn exogenous pair, so draw them, keeping the results.
 */
export function makeCovariancesExplicit(model: ModelState): ModelState {
  const missing = unconfirmedUncorrelated(model);
  if (!missing.length) return model;
  return {
    ...model,
    correlations: [
      ...(model.correlations ?? []),
      ...missing.map(
        ([a, b]): Correlation => ({ id: newId('k'), kind: 'construct', a: a.id, b: b.id }),
      ),
    ],
  };
}

/**
 * Covariances CB-SEM estimates or fixes without them being a choice: pairs of
 * observed covariates (fixed at their sample covariance, fixed.x) and factors
 * of one ESEM block (correlated by the rotation). Ids: `auto:<a>:<b>`.
 */
export function impliedCorrelations(model: ModelState): Correlation[] {
  const endo = endogenousIds(model);
  const exo = model.constructs.filter(
    (c) =>
      !endo.has(c.id) &&
      (c.indicators.length > 0 ||
        (c.components?.length ?? 0) > 0 ||
        isBifactorGeneral(model, c.id)),
  );
  const has = recorded(model);
  const block = new Map(
    (model.esem?.blocks ?? []).flatMap((b) => b.constructs.map((id) => [id, b.id] as const)),
  );
  const out: Correlation[] = [];
  for (let i = 0; i < exo.length; i++)
    for (let j = i + 1; j < exo.length; j++) {
      const a = exo[i],
        b = exo[j];
      const covariates = !!a.covariate && !!b.covariate;
      const rotated =
        !a.covariate &&
        !b.covariate &&
        block.has(a.id) &&
        block.get(a.id) === block.get(b.id) &&
        rotationCorrelates(model.esem!, a.id, b.id);
      if ((covariates || rotated) && !has.has(pairKey(a.id, b.id)))
        out.push({ id: `auto:${a.id}:${b.id}`, kind: 'construct', a: a.id, b: b.id });
    }
  return out;
}

/**
 * The correlations among each composite's indicators: the composite model leaves them unrestricted
 * (Henseler, 2021; Dijkstra & Henseler, 2015), so its implied correlations within a block are the observed
 * ones. Nobody draws or estimates them as parameters; the diagram can show them, like a moderator's
 * implied main effect.
 */
export function impliedCompositeCorrelations(
  model: Pick<ModelState, 'constructs'>,
): (Correlation & { construct: string })[] {
  const out: (Correlation & { construct: string })[] = [];
  for (const c of model.constructs) {
    if (c.type !== 'composite' || c.covariate || c.components?.length) continue;
    const inds = [...new Set(c.indicators)];
    for (let i = 0; i < inds.length; i++)
      for (let j = i + 1; j < inds.length; j++)
        out.push({
          id: `implied-ind:${c.id}:${inds[i]}:${inds[j]}`,
          kind: 'indicator',
          a: inds[i],
          b: inds[j],
          construct: c.id,
        });
  }
  return out;
}

/**
 * Whether an ESEM rotation correlates two factors of one block: not an orthogonal one, and a bifactor
 * rotation keeps its general factor (the block's first) uncorrelated with the specific factors.
 */
/** The general factor of a bifactor ESEM block (its first): it loads on every indicator of the block and needs none of its own. */
export function isBifactorGeneral(model: ModelState, id: string): boolean {
  return (
    !!model.esem &&
    BIFACTOR_ROTATIONS.includes(model.esem.rotation) &&
    model.esem.blocks.some((b) => b.constructs[0] === id)
  );
}

export function rotationCorrelates(
  esem: NonNullable<ModelState['esem']>,
  a: string,
  b: string,
): boolean {
  if (
    esem.rotation === 'varimax' ||
    (esem.orthogonal && ORTHOGONALISABLE_ROTATIONS.includes(esem.rotation))
  )
    return false;
  if (!BIFACTOR_ROTATIONS.includes(esem.rotation)) return true;
  const general = esem.blocks.find((bl) => bl.constructs.includes(a))?.constructs[0];
  return a !== general && b !== general;
}

/** One end of a correlation being drawn: a construct's shape, its disturbance (ζ) circle, or an indicator error. */
export interface CorrelationEnd {
  kind: Correlation['kind'];
  id: string;
  via?: 'disturbance';
}

/**
 * SEM rules for drawing a correlation (LISREL / lavaan): an endogenous
 * construct is explained by its predictors plus a disturbance ζ, so only the
 * disturbance can covary; exogenous constructs covary with each other; and
 * exogenous constructs are uncorrelated with disturbances by assumption.
 * Returns why the end (or pair) is not allowed, or null.
 */
export function correlationEndError(model: ModelState, end: CorrelationEnd): string | null {
  if (end.kind !== 'construct' || end.via === 'disturbance') return null;
  const c = model.constructs.find((k) => k.id === end.id);
  if (c && endogenousIds(model).has(c.id)) {
    return `${c.name} is endogenous: its variance is explained by its predictors, so the construct itself cannot be correlated. Click its disturbance (ζ) to let the unexplained parts covary.`;
  }
  return null;
}

export function correlationPairError(
  model: ModelState,
  a: CorrelationEnd,
  b: CorrelationEnd,
): string | null {
  if (a.kind !== b.kind)
    return 'Correlate two constructs (or disturbances), or two indicator errors.';
  if (a.kind === 'construct' && (a.via === 'disturbance') !== (b.via === 'disturbance')) {
    return 'An exogenous construct and a disturbance (ζ) are uncorrelated by assumption in SEM. Correlate two exogenous constructs, or two disturbances.';
  }
  return correlationEndError(model, a) ?? correlationEndError(model, b);
}

/** Constructs with a disturbance: structural predictors, or components of a higher-order construct. */
export function endogenousIds(model: ModelState): Set<string> {
  return new Set([
    ...model.paths.map((p) => p.to),
    ...model.constructs.flatMap((c) => c.components ?? []),
  ]);
}

export type Engine = 'r' | 'builtin';
export type HocApproach = 'two_stage' | 'embedded' | 'repeated';
export const HOC_APPROACH_NAMES: Record<HocApproach, string> = {
  two_stage: 'two-stage (disjoint)',
  embedded: 'embedded two-stage',
  repeated: 'repeated indicators',
};

export const DEFAULT_SETTINGS: Settings = {
  autoCalculate: false,
  method: 'pls',
  consistent: false,
  estimator: 'ML',
  engine: 'r',
  plsPackage: 'cSEM',
  plsApproach: 'PLS-PM',
  hocApproach: 'two_stage',
  plsFSquare: 'reestimate',
  plscMoments: 'estimated',
  plsDG: 'ln',
  plsGfi: 'ULS',
  figure: DEFAULT_FIGURE_STYLE,
  charts: DEFAULT_CHART_STYLE,
  scheme: 'path',
  maxIter: 300,
  stopExp: 7,
  missing: 'mean',
  miImputations: 20,
  miMethod: 'mice',
  miAuxiliary: [],
  miNominal: [],
  bootSamples: 1000,
  bootTails: 'two',
  bootInterval: 'percentile',
  bootInadmissible: 'drop',
  seed: 1234,
  confidence: 0.95,
  probe: 'percentiles',
  hc: 'none',
  interaction: 'product',
  counterfactual: null,
};

export { newId };

export { impliedMainEffects };

/**
 * The intercepts the constant implies (estimated, not drawn): every indicator's,
 * except the marker of a construct whose latent mean is drawn free (its
 * intercept is fixed at 0 to identify the mean), as lavaan.R writes the model.
 * Observed covariates have no indicator boxes (their intercept is the sample
 * mean unless an arrow is drawn).
 */
/** Whether the constant (triangle) is drawn: only with an arrow on show — a drawn mean, or its implied intercepts while they are shown. */
export function constantDrawn(model: ModelState, showIntercepts: boolean): boolean {
  if (!model.constant) return false;
  return (
    (model.means ?? []).some((t) => model.constructs.some((c) => c.id === t.target)) ||
    (showIntercepts && impliedIntercepts(model).length > 0)
  );
}

export function impliedIntercepts(model: ModelState): { construct: string; indicator: string }[] {
  if (!model.constant) return [];
  const out: { construct: string; indicator: string }[] = [];
  const elsewhere = indicatorsDrawnElsewhere(model);
  for (const c of model.constructs) {
    if (c.covariate || c.components?.length) continue;
    const freeMean = (model.means ?? []).some((t) => t.target === c.id && t.fixed === undefined);
    // (one arrow per indicator, to the box that draws it)
    c.indicators.forEach((indicator, i) => {
      if (!(freeMean && i === 0) && !elsewhere.get(c.name)?.has(indicator))
        out.push({ construct: c.id, indicator });
    });
  }
  return out;
}

/**
 * The covariances to estimate (drawn correlations) or fix: confirmed and
 * undrawn pairs of exogenous latent constructs are uncorrelated (fixed at 0;
 * the diagram is the model).
 */
function covarianceSpec(
  model: ModelState,
  name: Map<string, string>,
): Pick<ModelSpec, 'covariances'> {
  const drawn = (model.correlations?.length ? pruneCorrelations(model).correlations! : []).map(
    (k) =>
      k.kind === 'construct'
        ? {
            a: name.get(k.a)!,
            b: name.get(k.b)!,
            kind: 'construct' as const,
            ...(k.zero ? { zero: true } : {}),
            ...heldOrLabelled(k),
            ...(k.byGroup?.length && !k.zero ? { byGroup: k.byGroup } : {}),
          }
        : {
            a: k.a,
            b: k.b,
            kind: 'indicator' as const,
            ...heldOrLabelled(k),
            ...(k.byGroup?.length ? { byGroup: k.byGroup } : {}),
          },
  );
  const zeros = unconfirmedUncorrelated(model).map(([a, b]) => ({
    a: name.get(a.id)!,
    b: name.get(b.id)!,
    kind: 'construct' as const,
    zero: true,
  }));
  const all = [...drawn, ...zeros];
  return all.length ? { covariances: all } : {};
}

/**
 * An indicator of several factors is one variable, so it is drawn once: with the factor of fewest indicators (a bifactor
 * model's specific factor; the first of equals), and the others reach its box by an arrow. By construct name: the boxes
 * each construct leaves to another.
 */
export function indicatorsDrawnElsewhere(
  model: Pick<ModelState, 'constructs'>,
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const eligible = model.constructs.filter(
    (c) => c.type === 'factor' && !c.covariate && !c.components?.length,
  );
  for (const name of sharedIndicators(model)) {
    const having = eligible.filter((c) => c.indicators.includes(name));
    const owner = having.reduce((a, b) => (b.indicators.length < a.indicators.length ? b : a));
    for (const c of having)
      if (c !== owner) out.set(c.name, (out.get(c.name) ?? new Set<string>()).add(name));
  }
  return out;
}

/** Why an indicator typed by name cannot be added to this construct (null: it can). Names need no data yet. */
export function indicatorNameError(name: string, c: Pick<Construct, 'indicators'>): string | null {
  const n = name.trim();
  if (!n) return 'Type the name of the data column.';
  if (n.length > 64) return 'A column name has at most 64 characters.';
  if (c.indicators.includes(n)) return `${n} is already an indicator of this construct.`;
  return null;
}

/**
 * A name for a new indicator of construct c: the construct's name in lower case (at most six letters and digits)
 * with the first number no variable of the model uses yet (Satisfaction: satisf1, satisf2, …).
 */
export function suggestIndicatorName(m: Pick<ModelState, 'constructs'>, c: Construct): string {
  const base =
    c.name
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .replace(/^[0-9_]+/, '')
      .slice(0, 6) || 'item';
  const used = new Set(m.constructs.flatMap((k) => [...k.indicators, k.name]));
  let k = c.indicators.length + 1;
  while (used.has(`${base}${k}`)) k++;
  return `${base}${k}`;
}

/**
 * CB-SEM: a causal indicator of factor `id` (Bollen, 1989; Bollen & Bauldry, 2011): an observed variable, drawn
 * as a box (a covariate), with a path into the factor, whose disturbance ζ is free. It goes on the side away
 * from the factor's reflective indicators, below or above the causes already there. Its name stands for the
 * data column, like a new indicator's.
 */
export function addCausalIndicator(m: ModelState, id: string): ModelState {
  const c = m.constructs.find((k) => k.id === id);
  if (!c || c.covariate || c.components?.length || c.type !== 'factor') return m;
  const base =
    c.name
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .replace(/^[0-9_]+/, '')
      .slice(0, 6) || 'cause';
  const causes = m.constructs.filter(
    (k) => k.covariate && m.paths.some((p) => p.from === k.id && p.to === c.id),
  );
  const used = new Set(m.constructs.flatMap((k) => [...k.indicators, k.name]));
  let n = causes.length + 1;
  while (used.has(`${base}_x${n}`)) n++;
  const name = `${base}_x${n}`;
  // Away from the indicators (c.side), stacked across: 0, +110, −110, +220, …
  const gap = 300;
  const i = causes.length;
  const across = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 110;
  const [dx, dy] = { left: [gap, 0], right: [-gap, 0], top: [0, gap], bottom: [0, -gap] }[c.side];
  const at = dx ? { x: c.x + dx, y: c.y + across } : { x: c.x + across, y: c.y + dy };
  const cause: Construct = {
    id: newId('c'),
    name,
    type: 'factor',
    mode: 'A',
    indicators: [name],
    ...at,
    side: c.side,
    covariate: true,
  };
  return {
    ...m,
    constructs: [...m.constructs, cause],
    paths: [...m.paths, { id: newId('p'), from: cause.id, to: c.id }],
  };
}

/**
 * The model with observed covariate `id` standing for column `to`: its variable renamed everywhere
 * (renameIndicator), and its name too while that was the column's.
 */
export function renameCovariate(m: ModelState, id: string, to: string): ModelState {
  const c = m.constructs.find((k) => k.id === id);
  const from = c?.covariate ? c.indicators[0] : undefined;
  if (!c || from === undefined) return m;
  const r = renameIndicator(m, from, to);
  if (r === m || c.name !== from) return r;
  return {
    ...r,
    constructs: r.constructs.map((k) => (k.id === id ? { ...k, name: to.trim() } : k)),
  };
}

/** Why an indicator cannot be renamed to `to` (null when it can). */
export function renameIndicatorError(
  m: Pick<ModelState, 'constructs'>,
  from: string,
  to: string,
): string | null {
  const n = to.trim();
  if (!n) return 'Type the name of the data column.';
  if (n.length > 64) return 'A column name has at most 64 characters.';
  if (n === from) return null;
  if (m.constructs.some((k) => k.indicators.includes(n)))
    return `${n} is already a variable of the model.`;
  if (m.constructs.some((k) => k.name === n)) return `${n} is the name of a construct.`;
  return null;
}

/** Keys whose strings never name an indicator: a construct's own name and id, labels, free text. */
const NOT_INDICATOR_KEYS = new Set(['id', 'name', 'label', 'notes', 'title', 'text']);

/**
 * The model with indicator `from` renamed to `to` everywhere it is referenced: in every construct it measures
 * (an indicator is a data column, so it is the same variable in each), and in the options keyed by it or naming it
 * (ordinal and count indicators, held loadings, loading labels, error correlations, held parameters, …).
 */
export function renameIndicator(m: ModelState, from: string, to: string): ModelState {
  const n = to.trim();
  if (!n || n === from) return m;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v === from ? n : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [
          k === from ? n : k,
          NOT_INDICATOR_KEYS.has(k) ? x : walk(x),
        ]),
      );
    return v;
  };
  return walk(m) as ModelState;
}

/** CB-SEM: indicators that load on several factors (outside ESEM blocks too: the A, C and E factors of a twin model). */
export function sharedIndicators(model: Pick<ModelState, 'constructs'>): Set<string> {
  const seen = new Set<string>(),
    shared = new Set<string>();
  for (const c of model.constructs)
    if (c.type === 'factor' && !c.covariate && !c.components?.length)
      for (const i of c.indicators) (seen.has(i) ? shared : seen).add(i);
  return shared;
}

/** One construct of the spec: references to other constructs by name, and only the options that apply to it. */
function constructSpec(
  c: Construct,
  name: Map<string, string>,
  shared: Set<string>,
): ModelSpec['constructs'][number] {
  const components = c.components ?? [];
  const isComponent = (id: string) => components.includes(id);
  const singleIndicator = c.indicators.length === 1 && !c.covariate;
  return {
    name: c.name,
    type: c.type,
    mode: c.mode,
    indicators: c.indicators,
    ...(components.length ? { components: components.map((id) => name.get(id) ?? id) } : {}),
    ...(components.length && c.directItems?.length ? { directItems: c.directItems } : {}),
    ...(components.length && c.hocDirection === 'reflective'
      ? { hocDirection: 'reflective' as const }
      : {}),
    ...(components.length &&
    c.componentLoadings &&
    Object.keys(c.componentLoadings).some(isComponent)
      ? {
          componentLoadings: Object.fromEntries(
            Object.entries(c.componentLoadings)
              .filter(([id]) => isComponent(id))
              .map(([id, v]) => [name.get(id) ?? id, v]),
          ),
        }
      : {}),
    ...(c.markerFree && (components.length || c.indicators.length > 1) ? { markerFree: true } : {}),
    ...(c.covariate ? { covariate: true } : {}),
    ...(c.reliability !== undefined && singleIndicator ? { reliability: c.reliability } : {}),
    ...(c.freeError && c.reliability === undefined && singleIndicator ? { freeError: true } : {}),
    ...(c.reliabilities &&
    c.indicators.length > 1 &&
    !c.covariate &&
    Object.keys(c.reliabilities).some((k) => c.indicators.includes(k))
      ? {
          reliabilities: Object.fromEntries(
            Object.entries(c.reliabilities).filter(([k]) => c.indicators.includes(k)),
          ),
        }
      : {}),
    ...(c.dominant && c.indicators.includes(c.dominant) ? { dominant: c.dominant } : {}),
    ...(c.predefinedWeights
      ? {
          predefinedWeights: Object.fromEntries(
            c.indicators.map((i) => [i, c.predefinedWeights![i] ?? 0]),
          ),
        }
      : {}),
    ...(c.categorical && c.indicators.length === 1 ? { categorical: true } : {}),
    ...(c.fixedLoadings && Object.keys(c.fixedLoadings).length
      ? { fixedLoadings: c.fixedLoadings }
      : {}),
    ...(c.loadingLabels && Object.keys(c.loadingLabels).length
      ? { loadingLabels: c.loadingLabels }
      : {}),
    ...(c.loadingsByGroup && Object.keys(c.loadingsByGroup).length
      ? { loadingsByGroup: c.loadingsByGroup }
      : {}),
    ...((c.scaling === 'variance' || c.scaling === 'effects') &&
    (c.indicators.length > 1 || shared.has(c.indicators[0])) &&
    !c.covariate &&
    !components.length
      ? { scaling: c.scaling }
      : {}),
    // (a higher-order factor scaled by its variance: every component loading estimated, the variance 1)
    ...(c.scaling === 'variance' && components.length > 1 ? { scaling: 'variance' as const } : {}),
  };
}

export function toSpec(model: ModelState): ModelSpec {
  const name = new Map(model.constructs.map((c) => [c.id, c.name]));
  // (a factor of one indicator it shares with other factors is a factor, not the variable: it may be scaled by its variance)
  const shared = sharedIndicators(model);
  return {
    constructs: model.constructs.map((c) => constructSpec(c, name, shared)),
    paths: [
      ...model.paths.map((p) => ({
        from: name.get(p.from)!,
        to: name.get(p.to)!,
        ...heldOrLabelled(p),
      })),
      // A moderation implies the moderator's main effect on the outcome (the convention, as in PROCESS):
      // estimated with the model even when it is not drawn.
      ...impliedMainEffects(model).map((e) => ({ from: name.get(e.from)!, to: name.get(e.to)! })),
    ],
    ...constraintSpec(model),
    ...(model.multilevel ? { multilevel: model.multilevel } : {}),
    ...(model.weights ? { weights: model.weights } : {}),
    ...(model.cluster ? { cluster: model.cluster } : {}),
    ...(model.strata ? { strata: model.strata } : {}),
    ...(model.strata && model.strataMethod === 'sandwich'
      ? { strataMethod: 'sandwich' as const }
      : {}),
    ...(!model.strata && designBasedFit(model) ? { designBased: true as const } : {}),
    ...(designBasedFit(model) && model.surveyVariance
      ? { surveyVariance: model.surveyVariance }
      : {}),
    ...(designBasedFit(model) && model.surveyEstimator
      ? { surveyEstimator: model.surveyEstimator }
      : {}),
    ...(designBasedFit(model) && model.surveyGamma ? { surveyGamma: model.surveyGamma } : {}),
    ...(model.auxiliary?.length ? { auxiliary: model.auxiliary } : {}),
    ...(model.esem?.blocks.length
      ? {
          esem: {
            rotation: model.esem.rotation,
            blocks: model.esem.blocks.map((b) => b.constructs.map((id) => name.get(id) ?? id)),
            ...(model.esem.epsilon !== undefined ? { epsilon: model.esem.epsilon } : {}),
            ...(model.esem.orthogonal && ORTHOGONALISABLE_ROTATIONS.includes(model.esem.rotation)
              ? { orthogonal: true }
              : {}),
            ...(model.esem.invariant ? { invariant: true } : {}),
          },
        }
      : {}),
    ...(model.information ? { information: model.information } : {}),
    ...(model.startValues ? { startValues: model.startValues } : {}),
    ...(model.optimizer ? { optimizer: model.optimizer } : {}),
    ...(model.bounds ? { bounds: model.bounds } : {}),
    ...(model.meatHc ? { meatHc: model.meatHc } : {}),
    ...(model.wlsmvSe ? { wlsmvSe: model.wlsmvSe } : {}),
    ...(model.wlsmvTest ? { wlsmvTest: model.wlsmvTest } : {}),
    ...(model.mimic ? { mimic: model.mimic } : {}),
    ...(model.baseline ? { baseline: model.baseline } : {}),
    ...(model.likelihood ? { likelihood: model.likelihood } : {}),
    ...(model.sampleCovRescale === false ? { sampleCovRescale: false as const } : {}),
    ...(model.lisrelC2 ? { lisrelC2: true as const } : {}),
    ...(model.amosCmin ? { amosCmin: true as const } : {}),
    ...(model.amosSe ? { amosSe: true as const } : {}),
    ...(model.ulsWeights === 'lisrel' ? { ulsWeights: 'lisrel' as const } : {}),
    ...(model.multigroup
      ? {
          multigroup: {
            ...model.multigroup,
            free: renameFreedParameters(model.multigroup.free, (id) => name.get(id) ?? id),
            ...(model.groupValueOrder === 'appearance'
              ? { valueOrder: 'appearance' as const }
              : {}),
          },
        }
      : {}),
    ...(model.constant
      ? {
          meanStructure: true,
          means: (model.means ?? []).flatMap((t) =>
            name.has(t.target)
              ? [
                  {
                    construct: name.get(t.target)!,
                    ...(t.byGroup?.length ? { byGroup: t.byGroup } : heldOrLabelled(t)),
                    ...(t.bias !== undefined ? { bias: t.bias } : {}),
                  },
                ]
              : [],
          ),
        }
      : {}),
    moderations: (model.moderations ?? []).flatMap((mo) => {
      const p = model.paths.find((q) => q.id === mo.path);
      return p
        ? [
            {
              from: name.get(p.from)!,
              moderator: name.get(mo.moderator)!,
              to: name.get(p.to)!,
              ...(mo.method ? { method: mo.method } : {}),
            },
          ]
        : [];
    }),
    ...(model.threeWay?.length
      ? {
          threeWay: model.threeWay.flatMap((t) => {
            const mo = model.moderations.find((x) => x.id === t.moderation);
            const p = mo && model.paths.find((q) => q.id === mo.path);
            return mo && p
              ? [
                  {
                    from: name.get(p.from)!,
                    moderator: name.get(mo.moderator)!,
                    moderator2: name.get(t.moderator)!,
                    to: name.get(p.to)!,
                  },
                ]
              : [];
          }),
        }
      : {}),
    ...(model.copulas?.length
      ? {
          copulas: model.copulas.flatMap((k) => {
            const p = model.paths.find((q) => q.id === k.path);
            return p ? [{ from: name.get(p.from)!, to: name.get(p.to)! }] : [];
          }),
        }
      : {}),
    ...(model.ordered?.length
      ? {
          ordered: model.ordered.filter((i) =>
            model.constructs.some((c) => c.indicators.includes(i)),
          ),
        }
      : {}),
    ...covarianceSpec(model, name),
    ...parameterSpec(model, name),
    ...(model.indicatorPaths?.some(
      (p) => name.has(p.from) && model.constructs.some((c) => c.indicators.includes(p.to)),
    )
      ? {
          indicatorPaths: model.indicatorPaths
            .filter(
              (p) => name.has(p.from) && model.constructs.some((c) => c.indicators.includes(p.to)),
            )
            .map((p) => ({
              from: name.get(p.from)!,
              to: p.to,
              ...heldOrLabelled(p),
            })),
        }
      : {}),
    ...(model.parameterization ? { parameterization: model.parameterization } : {}),
  };
}

/** Parameters freed across groups, with their constructs passed through `rename` (ids to names, or back). */
export function renameFreedParameters(
  free: FreedParameter[],
  rename: (construct: string) => string,
): FreedParameter[] {
  return free.map((f) => {
    if (f.kind === 'loading' || f.kind === 'mean') return { ...f, construct: rename(f.construct) };
    if (f.kind === 'regression') return { ...f, from: rename(f.from), to: rename(f.to) };
    return f;
  });
}

/** A term's held value or, when it is free, its label (a held value wins; neither: nothing). */
function heldOrLabelled(term: {
  fixed?: number;
  label?: string;
}): { fixed: number } | { label: string } | Record<string, never> {
  if (term.fixed !== undefined) return { fixed: term.fixed };
  if (term.label) return { label: term.label };
  return {};
}

/** What a variance/intercept/threshold term sets: values per group, else held or labelled, else freed. */
function parameterValue(t: ParameterTerm) {
  if (t.byGroup?.length) return { byGroup: t.byGroup };
  if (t.fixed !== undefined) return { fixed: t.fixed };
  if (t.label) return { label: t.label };
  if (t.free) return { free: true as const };
  return {};
}

/** Variances, intercepts and thresholds held or labelled, by construct name (terms whose construct or indicator is gone are dropped). */
function parameterSpec(
  model: ModelState,
  name: Map<string, string>,
): Pick<ModelSpec, 'parameters'> {
  const assigned = new Set(model.constructs.flatMap((c) => c.indicators));
  const parameters = (model.parameters ?? []).flatMap((t) => {
    if (t.indicator ? !assigned.has(t.target) : t.kind !== 'variance' || !name.has(t.target))
      return [];
    return [
      {
        kind: t.kind,
        target: t.indicator ? t.target : name.get(t.target)!,
        ...(t.indicator ? { indicator: true } : {}),
        ...(t.threshold !== undefined ? { threshold: t.threshold } : {}),
        ...parameterValue(t),
      },
    ];
  });
  return parameters.length ? { parameters } : {};
}

/** A variance/intercept/scale/threshold term as the labels list names it. */
function describeParameter(t: ParameterTerm, name: (id: string) => string): string {
  if (t.kind === 'variance') return `variance of ${t.indicator ? t.target : name(t.target)}`;
  if (t.kind === 'intercept') return `intercept of ${t.target}`;
  if (t.kind === 'scale') return `scale factor of ${t.target}`;
  return `threshold ${t.threshold ?? 1} of ${t.target}`;
}

/** Every label in use, with the parameters carrying it. */
export function labelUses(model: ModelState): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (l: string | undefined, what: string) => {
    if (l) out.set(l, [...(out.get(l) ?? []), what]);
  };
  const name = (id: string) => model.constructs.find((c) => c.id === id)?.name ?? id;
  for (const p of model.paths)
    if (p.fixed === undefined) add(p.label, `${name(p.from)} → ${name(p.to)}`);
  for (const c of model.constructs)
    for (const [ind, l] of Object.entries(c.loadingLabels ?? {}))
      if (c.fixedLoadings?.[ind] === undefined) add(l, `${c.name} → ${ind}`);
  for (const c of model.constructs)
    for (const [ind, vs] of Object.entries(c.loadingsByGroup ?? {}))
      for (const v of vs) if (typeof v === 'string') add(v, `${c.name} → ${ind}`);
  // (a correlation between constructs is shown by their names; between indicators, by the columns)
  const correlationText = (k: Correlation) => {
    const end = (id: string) => (k.kind === 'construct' ? name(id) : id);
    return `${end(k.a)} ↔ ${end(k.b)}`;
  };
  for (const k of model.correlations ?? [])
    if (k.fixed === undefined && !k.zero) add(k.label, correlationText(k));
  for (const k of model.correlations ?? [])
    if (!k.zero)
      for (const v of k.byGroup ?? []) if (typeof v === 'string') add(v, correlationText(k));
  for (const p of model.indicatorPaths ?? [])
    if (p.fixed === undefined) add(p.label, `${name(p.from)} → ${p.to}`);
  for (const t of model.parameters ?? []) {
    const what = describeParameter(t, name);
    if (t.byGroup?.length) {
      for (const v of t.byGroup) if (typeof v === 'string') add(v, what);
    } else if (t.fixed === undefined) add(t.label, what);
  }
  // (a between level as written: its labelled parameters, between clusters)
  if (model.multilevel?.between === 'model')
    for (const st of model.multilevel.betweenModel ?? [])
      for (const t of st.rhs)
        if (t.fixed === undefined)
          add(t.label, `${st.lhs} ${st.op === '~1' ? '~ 1' : `${st.op} ${t.name}`} (between)`);
  return out;
}

const hypotheses = (t: WaldTest) =>
  t.constraints
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
const inequalityLines = (model: ModelState) =>
  (model.inequalities ?? '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Labels set by a constraint "label == expression" (as a path diagram writes a constrained path, e.g. Grimm et al.'s
 * γ·exp(γ·t)): the expression by label, as written. Only constraints with the label alone on one side.
 */
export function labelFormulas(model: ModelState): Map<string, string> {
  const labels = labelUses(model);
  const out = new Map<string, string>();
  for (const line of inequalityLines(model)) {
    if (!line.includes('==')) continue;
    const [l, r] = line.split('==').map((x) => x.trim());
    if (labels.has(l) && !out.has(l)) out.set(l, r);
    else if (labels.has(r) && !out.has(r)) out.set(r, l);
  }
  return out;
}

/** Problems with labels, defined parameters and Wald tests. */
export function constraintErrors(model: ModelState): string[] {
  const errs: string[] = [];
  const labels = labelUses(model);
  const variables = new Set([
    ...model.constructs.map((c) => c.name),
    ...model.constructs.flatMap((c) => c.indicators),
  ]);
  for (const l of labels.keys()) {
    const e = nameError(l);
    if (e) errs.push(`Label ${e}`);
    else if (variables.has(l))
      errs.push(
        `The label “${l}” is also the name of a construct or variable; lavaan needs labels that differ from variable names.`,
      );
  }
  const known = new Set(labels.keys());
  // New parameters (Mplus NEW): each needs an == constraint that determines it, or nothing would.
  const equalityNames = new Set(
    inequalityLines(model)
      .filter((l) => l.includes('=='))
      .flatMap((l) => {
        try {
          const c = parseConstraint(l);
          return [...namesIn(c.left), ...namesIn(c.right)];
        } catch {
          return [];
        }
      }),
  );
  for (const q of model.newParameters ?? []) {
    const e = nameError(q.name);
    if (e) {
      errs.push(`New parameter: ${e}`);
      continue;
    }
    if (known.has(q.name) || variables.has(q.name)) {
      errs.push(
        `The new parameter “${q.name}” has the name of a label, construct or variable; choose another.`,
      );
      continue;
    }
    if (q.start !== undefined && !Number.isFinite(q.start))
      errs.push(`The new parameter “${q.name}” has no valid starting value.`);
    if (!equalityNames.has(q.name))
      errs.push(
        `The new parameter “${q.name}” is in no == constraint, so nothing determines it: use it in one (e.g. L1 == ${q.name}*exp(${q.name}*1)) or remove it.`,
      );
    known.add(q.name);
  }
  for (const d of model.defined ?? []) {
    const e = nameError(d.name);
    if (e) {
      errs.push(`Defined parameter: ${e}`);
      continue;
    }
    if (known.has(d.name) || variables.has(d.name)) {
      errs.push(
        `The defined parameter “${d.name}” has the name of a label, new parameter, construct or variable; choose another.`,
      );
      continue;
    }
    try {
      const unknown = namesIn(parseExpr(d.expr)).filter((n) => !known.has(n));
      if (unknown.length)
        errs.push(
          `${d.name} := ${d.expr}: ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not a parameter label (right-click a path, loading or covariance → Label…).`,
        );
    } catch (x) {
      errs.push(`${d.name} := ${d.expr}: ${(x as Error).message}`);
    }
    known.add(d.name);
  }
  for (const line of inequalityLines(model)) {
    try {
      // (an equality constraint, left == right, is written on the same list: lavaan's ==)
      const c = line.includes('==') ? parseConstraint(line) : parseInequality(line);
      const unknown = [...namesIn(c.left), ...namesIn(c.right)].filter((n) => !known.has(n));
      if (unknown.length)
        errs.push(
          `${line.includes('==') ? 'Constraint' : 'Inequality'} “${line}”: ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not a label, new parameter or defined parameter.`,
        );
    } catch (x) {
      errs.push(
        `${line.includes('==') ? 'Constraint' : 'Inequality'} “${line}”: ${(x as Error).message}`,
      );
    }
  }
  for (const t of model.waldTests ?? []) {
    if (!hypotheses(t).length) errs.push(`Wald test “${t.name}” has no hypothesis.`);
    for (const line of hypotheses(t)) {
      try {
        const c = parseConstraint(line);
        const unknown = [...namesIn(c.left), ...namesIn(c.right)].filter((n) => !known.has(n));
        if (unknown.length)
          errs.push(
            `Wald test “${t.name}”: ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not a label or defined parameter.`,
          );
      } catch (x) {
        errs.push(`Wald test “${t.name}”, “${line}”: ${(x as Error).message}`);
      }
    }
  }
  return errs;
}

/** Defined parameters and Wald tests for the request, printed from their parsed form (only when all are valid). */
function constraintSpec(
  model: ModelState,
): Pick<
  ModelSpec,
  'defined' | 'waldTests' | 'inequalities' | 'equalities' | 'positiveVariances' | 'newParameters'
> {
  const bounds = model.positiveVariances ? { positiveVariances: true } : {};
  if (
    !(
      model.defined?.length ||
      model.waldTests?.length ||
      inequalityLines(model).length ||
      model.newParameters?.length
    ) ||
    constraintErrors(model).length
  )
    return bounds;
  return {
    ...bounds,
    ...(inequalityLines(model).some((l) => !l.includes('=='))
      ? {
          inequalities: inequalityLines(model)
            .filter((l) => !l.includes('=='))
            .map((line) => {
              const c = parseInequality(line);
              return `${exprToR(c.left)} ${c.op} ${exprToR(c.right)}`;
            }),
        }
      : {}),
    ...(inequalityLines(model).some((l) => l.includes('=='))
      ? {
          equalities: inequalityLines(model)
            .filter((l) => l.includes('=='))
            .map((line) => {
              const c = parseConstraint(line);
              return `${exprToR(c.left)} == ${exprToR(c.right)}`;
            }),
        }
      : {}),
    ...(model.newParameters?.length
      ? {
          newParameters: model.newParameters.map((q) => ({
            name: q.name,
            ...(q.start !== undefined ? { start: q.start } : {}),
          })),
        }
      : {}),
    ...(model.defined?.length
      ? { defined: model.defined.map((d) => ({ name: d.name, expr: exprToR(parseExpr(d.expr)) })) }
      : {}),
    ...(model.waldTests?.length
      ? {
          waldTests: model.waldTests.map((t) => ({
            name: t.name,
            constraints: hypotheses(t).map((line) => {
              const c = parseConstraint(line);
              return `${exprToR(c.left)} == ${exprToR(c.right)}`;
            }),
          })),
        }
      : {}),
  };
}

/** Does the model use labels, defined parameters or Wald tests (lavaan only)? */
export const usesConstraints = (model: ModelState) =>
  labelUses(model).size > 0 ||
  !!model.defined?.length ||
  !!model.newParameters?.length ||
  !!model.waldTests?.length ||
  inequalityLines(model).length > 0 ||
  !!model.positiveVariances;

export interface Issue {
  level: 'error' | 'warning';
  message: string;
  constructId?: string;
  /** Exogenous constructs left uncorrelated (no correlation drawn): offer to correlate them or confirm. Count indicators: open the integration card. */
  action?: 'exogenous-correlations' | 'count-integration';
}

/** The paths as adjacency lists: each construct to the constructs its paths point to. */
export function pathAdjacency(paths: Path[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of paths) addToAdjacency(out, p.from, p.to);
  return out;
}

/** Add the edge from→to to adjacency lists (in place). */
export function addToAdjacency(out: Map<string, string[]>, from: string, to: string): void {
  const next = out.get(from);
  if (next) next.push(to);
  else out.set(from, [to]);
}

/** Would an edge from→to close a cycle in these adjacency lists? (built once by the caller) */
export function closesCycle(out: Map<string, string[]>, from: string, to: string): boolean {
  if (from === to) return true;
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === from) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const next of out.get(cur) ?? []) stack.push(next);
  }
  return false;
}

/** Does adding from→to create a cycle? (PLS-SEM requires a recursive model.) */
export function createsCycle(paths: Path[], from: string, to: string): boolean {
  return closesCycle(pathAdjacency(paths), from, to);
}

/** The checks run before anything is estimated (validate.ts). */

/** JSON-ready data section (NaN → null). Used in project files and for server datasets. */
export function serializeDataSection(data: Dataset, info: DataInfo) {
  return {
    info,
    names: data.names,
    columns: data.cols.map((c) => Array.from(c, (v) => (Number.isNaN(v) ? null : v))),
    ...(data.moments ? { moments: data.moments } : {}),
    ...(data.categories ? { categories: data.categories } : {}),
  };
}

/**
 * Category labels of coded text columns, for columns that exist (labels are plain text). A
 * null-prototype object: a column named __proto__ is an ordinary key, and constructor or
 * toString find nothing inherited.
 */
function parseCategories(raw: unknown, names: string[]): { categories?: Record<string, string[]> } {
  if (!isObj(raw)) return {};
  const out: Record<string, string[]> = Object.create(null);
  for (const [k, v] of Object.entries(raw)) {
    if (!names.includes(k) || !Array.isArray(v) || v.length > MAX_CATEGORIES) continue;
    out[k] = v.map((x: unknown) => str(x, 200));
  }
  return Object.keys(out).length ? { categories: out } : {};
}

/** Reverse-coded columns of a project file (columns that exist, finite scales). */
function parseComputed(
  raw: unknown,
  names: string[],
): { computed?: { name: string; expr: string }[] } {
  if (!Array.isArray(raw)) return {};
  const out = raw
    .filter((r): r is Record<string, unknown> => isObj(r))
    .map((r) => ({ name: str(r.name, 64), expr: str(r.expr, 500) }))
    .filter((r) => r.name && r.expr && names.includes(r.name));
  return out.length ? { computed: out } : {};
}

function parseReversed(
  raw: unknown,
  names: string[],
): { reversed?: { name: string; min: number; max: number }[] } {
  if (!Array.isArray(raw)) return {};
  const out = raw
    .filter((r): r is Record<string, unknown> => isObj(r))
    .map((r) => ({ name: str(r.name), min: Number(r.min), max: Number(r.max) }))
    .filter(
      (r) =>
        names.includes(r.name) && Number.isFinite(r.min) && Number.isFinite(r.max) && r.min < r.max,
    );
  return out.length ? { reversed: out } : {};
}

/** The dataset filter of a project file: a condition that parses and reads columns that exist. */
function parseFilter(raw: unknown, data: Dataset): { filter?: { expr: string } } {
  if (!isObj(raw) || typeof raw.expr !== 'string') return {};
  const expr = raw.expr.trim();
  if (!expr || expr.length > 500 || filterError(expr, data)) return {};
  return { filter: { expr } };
}

/**
 * Excluded rows of a project file; only the last may be the filter's, and only with a filter
 * (otherwise its rows stay excluded as an ordinary exclusion, restorable).
 */
function parseExclusions(raw: unknown, names: string[], rows: number, hasFilter: boolean) {
  const dropped = parseDroppedRows(raw, names, rows);
  if (!dropped) return {};
  const last = dropped.length - 1;
  const out = dropped.map((d, k) => {
    if (!d.filter || (hasFilter && k === last)) return d;
    const { filter: _f, ...rest } = d;
    return rest;
  });
  return { droppedRows: out };
}

/** Validate the data section of a project file (also used for datasets stored on the server). */
export function parseDataSection(d: Record<string, unknown>): { data: Dataset; info: DataInfo } {
  let data: Dataset;
  let info: DataInfo;
  const matrixData = d.moments !== undefined && Array.isArray(d.columns) && d.columns.length === 0;
  if (
    !Array.isArray(d.names) ||
    !Array.isArray(d.columns) ||
    (!matrixData && d.names.length !== d.columns.length) ||
    !isObj(d.info)
  ) {
    throw new Error('Invalid project file: data section is malformed.');
  }
  const names = d.names.map((n: unknown) => str(n));
  if (names.some((n) => n.trim() === ''))
    throw new Error('Invalid project file: a data column has no name.');
  if (new Set(names).size !== names.length)
    throw new Error('Invalid project file: two data columns have the same name.');
  const cols = d.columns.map((col: unknown) => {
    if (!Array.isArray(col)) throw new Error('Invalid project file: data column is malformed.');
    return Float64Array.from(col, (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? v : NaN,
    );
  });
  if (cols.some((c: Float64Array) => c.length !== cols[0].length))
    throw new Error('Invalid project file: columns differ in length.');
  data = { names, cols, ...parseCategories(d.categories, names) };
  const filter = d.moments === undefined ? parseFilter(d.info.filter, data) : {};
  info = {
    fileName: str(d.info.fileName ?? 'data.csv'),
    rows: cols[0]?.length ?? 0,
    missingCells: cols.reduce((s: number, c: Float64Array) => s + c.filter(Number.isNaN).length, 0),
    excluded: [],
    ...parseReversed(d.info.reversed, names),
    ...parseComputed(d.info.computed, names),
    ...parseExclusions(d.info.droppedRows, names, cols[0]?.length ?? 0, !!filter.filter),
    ...filter,
  };
  const variables = parseVariables(d.info.variables, data);
  if (variables) info.variables = variables;
  const computedNames = (info.computed ?? []).map((c) => c.name);
  const missingCodes = parseMissingCodes(d.info.missingCodes, data, computedNames);
  if (missingCodes && d.moments === undefined) info.missingCodes = missingCodes;
  if (d.moments !== undefined) {
    const moments = parseMoments(d.moments, names.length);
    data = { names, cols: [], moments };
    info = { ...info, rows: moments.n, missingCells: 0, kind: 'matrix', hasNacov: !!moments.nacov };
    return { data, info };
  }
  // The filter's rows and the masked codes are derived again (never trusted from the file).
  if (info.filter || info.missingCodes) return normalizeData(data, info);
  return { data, info };
}

// ---------- persistence ----------

/** Validate summary statistics: a finite symmetric positive-diagonal p × p matrix, N > 2, optional p* × p* NACOV. */
export function parseMoments(raw: unknown, p: number): MomentData {
  if (typeof raw !== 'object' || raw === null) throw new Error('Invalid covariance-matrix data.');
  const r = raw as Record<string, unknown>;
  // Several groups (a stacked model): each its own matrix and N; S and n are recomputed from them (pooled, total).
  if (r.groups !== undefined && r.groups !== null) {
    if (!Array.isArray(r.groups) || r.groups.length < 2 || r.groups.length > 20)
      throw new Error('Invalid covariance-matrix data: expected 2 to 20 groups.');
    const groups: MomentGroup[] = r.groups.map((g: unknown, i: number) => {
      if (!isObj(g)) throw new Error('Invalid covariance-matrix data: malformed group.');
      const { S, n, means } = parseMoments({ S: g.S, n: g.n, means: g.means }, p);
      const label =
        typeof g.label === 'string' && g.label.trim()
          ? g.label.trim().slice(0, 60)
          : `Group ${i + 1}`;
      return { label, S, n, ...(means ? { means } : {}) };
    });
    if (new Set(groups.map((g) => g.label)).size !== groups.length)
      throw new Error('Invalid covariance-matrix data: group labels must differ.');
    if (groups.some((g) => g.means) && !groups.every((g) => g.means))
      throw new Error('Invalid covariance-matrix data: either every group has means or none.');
    return { ...pooledMoments(groups), groups };
  }
  const square = (m: unknown, k: number, what: string): number[][] => {
    if (!Array.isArray(m) || m.length !== k || k > 20000)
      throw new Error(`Invalid ${what}: expected a ${k} × ${k} matrix.`);
    return m.map((row) => {
      if (!Array.isArray(row) || row.length !== k)
        throw new Error(`Invalid ${what}: expected a ${k} × ${k} matrix.`);
      return row.map((v) => {
        if (typeof v !== 'number' || !Number.isFinite(v))
          throw new Error(`Invalid ${what}: non-numeric entry.`);
        return v;
      });
    });
  };
  if (p > 300) throw new Error('Covariance matrices are limited to 300 variables.');
  const S = square(r.S, p, 'covariance matrix');
  for (let i = 0; i < p; i++) {
    if (!(S[i][i] > 0)) throw new Error('Invalid covariance matrix: variances must be positive.');
    for (let j = 0; j < i; j++)
      if (Math.abs(S[i][j] - S[j][i]) > 1e-8 * Math.max(1, Math.abs(S[i][j])))
        throw new Error('Invalid covariance matrix: not symmetric.');
  }
  const n = typeof r.n === 'number' && Number.isInteger(r.n) && r.n > 2 && r.n < 1e9 ? r.n : NaN;
  if (Number.isNaN(n))
    throw new Error('Invalid covariance-matrix data: N must be an integer above 2.');
  const nacov =
    r.nacov === undefined || r.nacov === null
      ? undefined
      : square(r.nacov, (p * (p + 1)) / 2, 'NACOV matrix');
  let means: number[] | undefined;
  if (r.means !== undefined && r.means !== null) {
    if (
      !Array.isArray(r.means) ||
      r.means.length !== p ||
      r.means.some((v) => typeof v !== 'number' || !Number.isFinite(v))
    )
      throw new Error(`Invalid means: expected ${p} numbers.`);
    means = r.means as number[];
  }
  return { S, n, ...(nacov ? { nacov } : {}), ...(means ? { means } : {}) };
}

/**
 * Project file format. 2: a correlation between exogenous constructs is
 * estimated only when drawn (1: CB-SEM estimated undrawn pairs too). 3: values
 * per group are in the order of the group codes (1, 2: in the order the groups
 * first appear in the data, lavaan's).
 */
export const FORMAT_VERSION = 3;

/** The first format whose values per group are in the order of the group codes (older: lavaan's order). */
const CODE_ORDER_FORMAT = 3;

/**
 * A model stored in a container (project file, model-run card, shared document) of format
 * `version`, with its values per group in the order of the group codes: formats before 3 stored
 * them in lavaan's order, so such a model is marked (groupValueOrder 'appearance') and then
 * converted with `data` (heldValue.ts codeOrderValues; no data: it stays marked, which keeps the
 * values' meaning). Idempotent: a converted model has no marker, and a container read again is
 * of the current format, so nothing is marked or reordered twice.
 */
export function migrateGroupValues(
  model: ModelState,
  version: number,
  data: Dataset | null | undefined,
): ModelState {
  const old = version < CODE_ORDER_FORMAT && hasGroupValues(model);
  const marked: ModelState = old ? { ...model, groupValueOrder: 'appearance' } : model;
  return codeOrderValues(marked, data);
}

export interface ProjectFile {
  format: 'pls-studio';
  version: typeof FORMAT_VERSION;
  model: ModelState;
  settings: Settings;
  data: {
    info: DataInfo;
    names: string[];
    columns: (number | null)[][];
    moments?: MomentData;
  } | null;
  simulation?: McDesign | null;
  /** The Analyses tab: cards in order (validated by analyses/persist.ts). */
  analyses?: unknown[];
}

export function serializeProject(
  model: ModelState,
  settings: Settings,
  data: Dataset | null,
  info: DataInfo | null,
  simulation: McDesign | null = null,
  analyses: unknown[] = [],
): string {
  const file: ProjectFile = {
    format: 'pls-studio',
    version: FORMAT_VERSION,
    model,
    settings,
    data: data && info ? serializeDataSection(data, info) : null,
    simulation,
    ...(analyses.length ? { analyses } : {}),
  };
  return JSON.stringify(file);
}

const str = (v: unknown, max = 200): string => {
  if (typeof v !== 'string') throw new Error('Invalid project file.');
  return v.slice(0, max);
};
/** A fixed parameter value from a file: a finite number of sensible size. */
const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e6;
const LEVELS: InvarianceLevel[] = ['configural', 'metric', 'scalar', 'strict'];
/** A saved between-level model (two-level syntax): well-formed statements only, names as plain identifiers. */
export function parseBetweenModel(v: unknown): BetweenStatement[] {
  if (!Array.isArray(v)) return [];
  const ident = (x: unknown): x is string =>
    typeof x === 'string' && /^[A-Za-z_.][A-Za-z0-9_.]{0,199}$/.test(x);
  const ops: BetweenStatement['op'][] = ['=~', '~', '~~', '~1'];
  const obj = (x: unknown): x is Record<string, unknown> =>
    !!x && typeof x === 'object' && !Array.isArray(x);
  return v
    .slice(0, 500)
    .filter(obj)
    .filter(
      (st) =>
        ident(st.lhs) && ops.includes(st.op as BetweenStatement['op']) && Array.isArray(st.rhs),
    )
    .map((st) => ({
      lhs: st.lhs as string,
      op: st.op as BetweenStatement['op'],
      rhs: (st.rhs as unknown[])
        .slice(0, 200)
        .filter(obj)
        .filter((t) => (st.op === '~1' ? t.name === '1' : ident(t.name)))
        .map((t) => ({
          name: t.name as string,
          ...(typeof t.fixed === 'number' && Number.isFinite(t.fixed) ? { fixed: t.fixed } : {}),
          ...(ident(t.label) ? { label: t.label } : {}),
        })),
    }))
    .filter((st) => st.rhs.length > 0);
}

function parseMultigroup(r: Record<string, unknown>, ids: Set<string>): MultigroupSpec {
  const free = (Array.isArray(r.free) ? r.free.slice(0, 1000) : [])
    .filter(isObj)
    .flatMap((f: Record<string, unknown>): FreedParameter[] => {
      if (
        f.kind === 'loading' &&
        typeof f.construct === 'string' &&
        ids.has(f.construct) &&
        typeof f.indicator === 'string'
      )
        return [{ kind: 'loading' as const, construct: f.construct, indicator: str(f.indicator) }];
      if (f.kind === 'intercept' && typeof f.indicator === 'string')
        return [{ kind: 'intercept' as const, indicator: str(f.indicator) }];
      if (
        f.kind === 'regression' &&
        typeof f.from === 'string' &&
        typeof f.to === 'string' &&
        ids.has(f.from) &&
        ids.has(f.to)
      )
        return [{ kind: 'regression' as const, from: f.from, to: f.to }];
      if (f.kind === 'mean' && typeof f.construct === 'string' && ids.has(f.construct))
        return [{ kind: 'mean' as const, construct: f.construct }];
      return [];
    });
  const STRUCTURAL: StructuralEquality[] = [
    'regressions',
    'lv.variances',
    'lv.covariances',
    'means',
  ];
  const structural = Array.isArray(r.structural)
    ? STRUCTURAL.filter((k) => (r.structural as unknown[]).includes(k))
    : [];
  return {
    column: str(r.column),
    invariance: LEVELS.find((l) => l === r.invariance) ?? 'configural',
    free,
    ...(structural.length ? { structural } : {}),
    ...(r.meanStructure === false ? { meanStructure: false as const } : {}),
    ...(r.ordinalScales === 'free' ? { ordinalScales: 'free' as const } : {}),
    ...(r.order === 'classic' ? { order: 'classic' as const } : {}),
  };
}

/** A parameter label from a file (validated again before use). */
/** A multilevel model's between level as read from a file: unknown values, or a between model that does not parse, are saturated. */
function betweenLevelOf(
  between: unknown,
  betweenModel: unknown,
): 'same' | 'saturated' | 'factors' | 'model' {
  if (between === 'same') return 'same';
  if (between === 'factors') return 'factors';
  if (between === 'model' && parseBetweenModel(betweenModel).length) return 'model';
  return 'saturated';
}

/** A mean term's bias as read from a file: one number, or one per group (1 to 20 of them). */
function meanBiasOf(v: unknown): { bias: number } | { bias: number[] } | Record<string, never> {
  if (finite(v)) return { bias: v };
  const perGroup = Array.isArray(v) && v.length >= 1 && v.length <= 20 && v.every(finite);
  if (perGroup) return { bias: v as number[] };
  return {};
}

const labelOf = (v: unknown): { label?: string } =>
  typeof v === 'string' && v.trim() ? { label: v.trim().slice(0, 31) } : {};
/** Values per group from a file: numbers, labels (validated again before use) or null (free). */
const byGroupOf = (v: unknown): { byGroup?: GroupValue[] } =>
  Array.isArray(v) &&
  v.length >= 1 &&
  v.length <= 50 &&
  v.every((x) => x === null || finite(x) || (typeof x === 'string' && x.trim()))
    ? {
        byGroup: v.map((x) =>
          typeof x === 'string' ? x.trim().slice(0, 31) : (x as number | null),
        ),
      }
    : {};
function loadingsByGroupOf(
  raw: unknown,
  indicators: unknown[],
): { loadingsByGroup?: Record<string, GroupValue[]> } {
  if (!isObj(raw)) return {};
  const out: Record<string, GroupValue[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    const g = byGroupOf(v).byGroup;
    if (indicators.includes(k) && g) out[k] = g;
  }
  return Object.keys(out).length ? { loadingsByGroup: out } : {};
}
function componentLoadingsOf(
  raw: unknown,
  components: unknown[],
): { componentLoadings?: Record<string, number> } {
  if (!isObj(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw))
    if (components.includes(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return Object.keys(out).length ? { componentLoadings: out } : {};
}
function reliabilitiesOf(
  raw: unknown,
  indicators: unknown[],
): { reliabilities?: Record<string, number> } {
  if (!isObj(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw))
    if (indicators.includes(k) && typeof v === 'number' && v > 0 && v <= 1) out[k] = v;
  return Object.keys(out).length ? { reliabilities: out } : {};
}
function loadingLabelsOf(
  raw: unknown,
  indicators: unknown[],
): { loadingLabels?: Record<string, string> } {
  if (!isObj(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw))
    if (indicators.includes(k) && typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, 31);
  return Object.keys(out).length ? { loadingLabels: out } : {};
}
function fixedLoadingsOf(
  raw: unknown,
  indicators: unknown[],
): { fixedLoadings?: Record<string, number> } {
  if (!isObj(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) if (indicators.includes(k) && finite(v)) out[k] = v;
  return Object.keys(out).length ? { fixedLoadings: out } : {};
}

/** Parse and strictly validate an untrusted project file. */
export function parseProject(text: string): {
  model: ModelState;
  settings: Settings;
  data: Dataset | null;
  info: DataInfo | null;
  simulation: McDesign | null;
  analyses: unknown[];
  /** The file's format: cards are read with it (analyses/persist.ts parseCards migrates their models). */
  version: number;
} {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (
    !isObj(raw) ||
    raw.format !== 'pls-studio' ||
    (raw.version !== 1 && raw.version !== 2 && raw.version !== FORMAT_VERSION)
  )
    throw new Error('Not a PLS Studio project file (or an unsupported version).');
  const parsed = parseModelState(raw.model);
  const settings = parseSettings(raw.settings);
  const { data, info } = isObj(raw.data) ? parseDataSection(raw.data) : { data: null, info: null };
  // Formats 1 and 2 stored values per group in lavaan's order (first appearance in the data): mark them so, then
  // put them in the order of the group codes with the project's own data (same results as before).
  const model = migrateGroupValues(parsed, raw.version, data);
  return {
    // Format 1 estimated every undrawn exogenous pair in CB-SEM: draw those correlations (same results).
    model: raw.version === 1 ? makeCovariancesExplicit(model) : model,
    settings,
    data,
    info,
    simulation: raw.simulation ? parseDesign(raw.simulation) : null,
    analyses: Array.isArray(raw.analyses) ? raw.analyses.slice(0, 200) : [],
    version: raw.version,
  };
}

/** Parse and strictly validate an untrusted model (a project file's, or one kept in a model-run card). */
export function parseModelState(m: unknown): ModelState {
  if (!isObj(m) || !Array.isArray(m.constructs) || !Array.isArray(m.paths))
    throw new Error('Invalid project file: model missing.');
  if (m.constructs.length > 500 || m.paths.length > 5000) throw new Error('Project is too large.');
  const sides: Side[] = ['left', 'right', 'top', 'bottom'];
  const constructs: Construct[] = m.constructs.map((c: unknown) => {
    if (!isObj(c) || !Array.isArray(c.indicators))
      throw new Error('Invalid construct in project file.');
    const mode: Mode = c.mode === 'B' || c.mode === 'unit' ? c.mode : 'A';
    // Files from before construct types existed: Mode B meant formative/composite.
    const legacyType: Construct['type'] = mode === 'B' ? 'composite' : 'factor';
    return {
      id: str(c.id, 64),
      name: str(c.name, 100),
      type: c.type === 'composite' || c.type === 'factor' ? c.type : legacyType,
      mode,
      indicators: c.indicators.slice(0, 1000).map((i: unknown) => str(i)),
      x: clampStrict(c.x, -1e6, 1e6, 0),
      y: clampStrict(c.y, -1e6, 1e6, 0),
      side: sides.includes(c.side as Side) ? (c.side as Side) : 'left',
      ...(Array.isArray(c.components) && c.components.length
        ? { components: c.components.slice(0, 100).map((x: unknown) => str(x, 64)) }
        : {}),
      ...componentLoadingsOf(c.componentLoadings, Array.isArray(c.components) ? c.components : []),
      ...(Array.isArray(c.components) &&
      c.components.length &&
      Array.isArray(c.directItems) &&
      c.directItems.length
        ? { directItems: [...new Set(c.directItems.slice(0, 1000).map((x: unknown) => str(x)))] }
        : {}),
      ...(c.hocDirection === 'reflective' && Array.isArray(c.components) && c.components.length
        ? { hocDirection: 'reflective' as const }
        : {}),
      ...(c.markerFree === true &&
      ((Array.isArray(c.components) && c.components.length) ||
        (Array.isArray(c.indicators) && c.indicators.length > 1))
        ? { markerFree: true }
        : {}),
      ...(c.covariate === true ? { covariate: true } : {}),
      ...(typeof c.reliability === 'number' && c.reliability > 0 && c.reliability <= 1
        ? { reliability: c.reliability }
        : {}),
      ...(c.freeError === true ? { freeError: true } : {}),
      ...reliabilitiesOf(c.reliabilities, c.indicators as unknown[]),
      ...(typeof c.dominant === 'string' && (c.indicators as unknown[]).includes(c.dominant)
        ? { dominant: c.dominant }
        : {}),
      ...(c.shape === 'rectangle' || c.shape === 'octagon' ? { shape: c.shape } : {}),
      ...(typeof c.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.color)
        ? { color: c.color }
        : {}),
      ...(isObj(c.predefinedWeights)
        ? {
            predefinedWeights: Object.fromEntries(
              (c.indicators as string[]).map((i) => {
                const v = (c.predefinedWeights as Record<string, unknown>)[i];
                return [i, typeof v === 'number' && Number.isFinite(v) ? v : 0];
              }),
            ),
          }
        : {}),
      ...(c.latent === true ? { latent: true } : {}),
      ...((['indicator', 'sequential', 'helmert', 'effect'] as const).includes(
        c.categorical as 'indicator',
      )
        ? { categorical: c.categorical as 'indicator' }
        : {}),
      ...fixedLoadingsOf(c.fixedLoadings, c.indicators as unknown[]),
      ...loadingLabelsOf(c.loadingLabels, c.indicators as unknown[]),
      ...loadingsByGroupOf(c.loadingsByGroup, c.indicators as unknown[]),
      ...(c.scaling === 'variance' || c.scaling === 'effects' ? { scaling: c.scaling } : {}),
    };
  });
  const ids = new Set(constructs.map((c) => c.id));
  if (ids.size !== constructs.length)
    throw new Error('Invalid project file: duplicate construct ids.');
  for (const c of constructs)
    if (c.components?.some((x) => !ids.has(x) || x === c.id))
      throw new Error(
        'Invalid project file: higher-order construct refers to an unknown component.',
      );
  const paths: Path[] = m.paths.map((p: unknown) => {
    if (!isObj(p)) throw new Error('Invalid path in project file.');
    const path = {
      id: str(p.id, 64),
      from: str(p.from, 64),
      to: str(p.to, 64),
      ...(finite(p.fixed) ? { fixed: p.fixed } : {}),
      ...labelOf(p.label),
      ...(p.line === 'dashed' || p.line === 'dotted'
        ? { line: p.line as 'dashed' | 'dotted' }
        : {}),
      ...(p.curved === true ? { curved: true } : {}),
      ...(p.optional === true ? { optional: true as const } : {}),
    };
    if (!ids.has(path.from) || !ids.has(path.to))
      throw new Error('Invalid project file: path references unknown construct.');
    if (path.from === path.to)
      throw new Error('Invalid project file: a path from a construct to itself.');
    return path;
  });
  if (new Set(paths.map((p) => p.id)).size !== paths.length)
    throw new Error('Invalid project file: duplicate path ids.');
  if (new Set(paths.map((p) => `${p.from}\u0000${p.to}`)).size !== paths.length)
    throw new Error('Invalid project file: two paths between the same constructs.');

  const pathIds = new Set(paths.map((p) => p.id));
  const rawMods = Array.isArray(m.moderations) ? m.moderations.slice(0, 1000) : [];
  const moderations: Moderation[] = rawMods.map((mo: unknown) => {
    if (!isObj(mo)) throw new Error('Invalid moderation in project file.');
    const out: Moderation = {
      id: str(mo.id, 64),
      moderator: str(mo.moderator, 64),
      path: str(mo.path, 64),
      ...(mo.method === 'orthogonal' || mo.method === 'product_indicator'
        ? { method: mo.method }
        : {}),
    };
    if (!ids.has(out.moderator) || !pathIds.has(out.path))
      throw new Error('Invalid project file: moderation references unknown construct or path.');
    return out;
  });
  const modIds = new Set(moderations.map((mo) => mo.id));
  const notes: Note[] = (Array.isArray(m.notes) ? m.notes.slice(0, 1000) : []).flatMap(
    (k: unknown) =>
      isObj(k) && finite(k.x) && finite(k.y) && typeof k.text === 'string'
        ? [{ id: str(k.id, 64), x: k.x, y: k.y, text: k.text.slice(0, 5000) }]
        : [],
  );
  const rawCopulas = Array.isArray(m.copulas) ? m.copulas.slice(0, 1000) : [];
  const copulas: Copula[] = rawCopulas.map((k: unknown) => {
    if (!isObj(k)) throw new Error('Invalid Gaussian copula in project file.');
    const out: Copula = { id: str(k.id, 64), path: str(k.path, 64) };
    if (!pathIds.has(out.path))
      throw new Error('Invalid project file: Gaussian copula references an unknown path.');
    return out;
  });
  const rawThree = Array.isArray(m.threeWay) ? m.threeWay.slice(0, 1000) : [];
  const threeWay: ThreeWay[] = rawThree.map((t: unknown) => {
    if (!isObj(t)) throw new Error('Invalid moderated moderation in project file.');
    const out = {
      id: str(t.id, 64),
      moderation: str(t.moderation, 64),
      moderator: str(t.moderator, 64),
    };
    if (!ids.has(out.moderator) || !modIds.has(out.moderation))
      throw new Error(
        'Invalid project file: moderated moderation references an unknown construct or moderation.',
      );
    return out;
  });
  const indicatorNames = new Set(constructs.flatMap((c) => c.indicators));
  const rawCorrs = Array.isArray(m.correlations) ? m.correlations.slice(0, 5000) : [];
  const correlations: Correlation[] = rawCorrs.map((k: unknown) => {
    if (!isObj(k) || (k.kind !== 'construct' && k.kind !== 'indicator'))
      throw new Error('Invalid correlation in project file.');
    const out: Correlation = {
      id: str(k.id, 64),
      kind: k.kind,
      a: str(k.a),
      b: str(k.b),
      ...(k.zero === true && k.kind === 'construct' ? { zero: true } : {}),
      ...(finite(k.fixed) ? { fixed: k.fixed } : {}),
      ...labelOf(k.label),
      ...byGroupOf(k.byGroup),
      ...(k.optional === true && k.zero !== true ? { optional: true as const } : {}),
    };
    const known = out.kind === 'construct' ? ids : indicatorNames;
    if (!known.has(out.a) || !known.has(out.b) || out.a === out.b)
      throw new Error(
        'Invalid project file: correlation references an unknown construct or indicator.',
      );
    return out;
  });
  return {
    constructs,
    paths,
    moderations,
    ...(notes.length ? { notes } : {}),
    ...(copulas.length ? { copulas } : {}),
    ...(correlations.length ? { correlations } : {}),
    ...(threeWay.length ? { threeWay } : {}),
    ...(Array.isArray(m.ordered) && m.ordered.length
      ? { ordered: [...new Set(m.ordered.slice(0, 5000).map((x: unknown) => str(x)))] }
      : {}),
    ...parseCount(m.count, indicatorNames, Array.isArray(m.ordered) ? m.ordered : []),
    ...(Array.isArray(m.defined) && m.defined.length
      ? {
          defined: m.defined
            .slice(0, 200)
            .filter(isObj)
            .map((d: Record<string, unknown>) => ({
              id: str(d.id, 64),
              name: str(d.name, 31),
              expr: str(d.expr, 500),
            })),
        }
      : {}),
    ...(Array.isArray(m.newParameters) && m.newParameters.length
      ? {
          newParameters: m.newParameters
            .slice(0, 100)
            .filter(isObj)
            .map((q: Record<string, unknown>) => ({
              id: str(q.id, 64),
              name: str(q.name, 31),
              ...(finite(q.start) ? { start: q.start } : {}),
            })),
        }
      : {}),
    ...(isObj(m.multigroup) && typeof m.multigroup.column === 'string'
      ? { multigroup: parseMultigroup(m.multigroup, ids) }
      : {}),
    ...(m.groupValueOrder === 'appearance' ? { groupValueOrder: 'appearance' as const } : {}),
    ...(typeof m.weights === 'string' && m.weights ? { weights: str(m.weights) } : {}),
    ...(typeof m.cluster === 'string' && m.cluster ? { cluster: str(m.cluster) } : {}),
    ...(typeof m.strata === 'string' && m.strata ? { strata: str(m.strata) } : {}),
    ...(m.strataMethod === 'sandwich' ? { strataMethod: 'sandwich' as const } : {}),
    ...(m.designBased === true ? { designBased: true as const } : {}),
    ...(m.surveyVariance === 'jackknife' ? { surveyVariance: 'jackknife' as const } : {}),
    ...(m.surveyEstimator === 'wls' ? { surveyEstimator: 'wls' as const } : {}),
    ...(m.surveyGamma === 'yuan-bentler' ? { surveyGamma: 'yuan-bentler' as const } : {}),
    ...(Array.isArray(m.auxiliary) && m.auxiliary.some((x: unknown) => typeof x === 'string' && x)
      ? {
          auxiliary: [
            ...new Set(
              (m.auxiliary as unknown[])
                .slice(0, 500)
                .filter((x): x is string => typeof x === 'string' && !!x)
                .map((x) => x.slice(0, 200)),
            ),
          ],
        }
      : {}),
    ...(isObj(m.multilevel) && typeof m.multilevel.column === 'string'
      ? {
          multilevel: {
            column: str(m.multilevel.column),
            between: betweenLevelOf(m.multilevel.between, m.multilevel.betweenModel),
            ...(m.multilevel.between === 'factors' &&
            Array.isArray(m.multilevel.betweenCovariates) &&
            m.multilevel.betweenCovariates.length
              ? {
                  betweenCovariates: [
                    ...new Set(
                      (m.multilevel.betweenCovariates as unknown[])
                        .slice(0, 100)
                        .filter((x): x is string => typeof x === 'string')
                        .map((x) => x.slice(0, 200)),
                    ),
                  ],
                }
              : {}),
            ...(m.multilevel.between === 'model' &&
            parseBetweenModel(m.multilevel.betweenModel).length
              ? { betweenModel: parseBetweenModel(m.multilevel.betweenModel) }
              : {}),
          },
        }
      : {}),
    ...(isObj(m.esem) && Array.isArray(m.esem.blocks)
      ? {
          esem: {
            rotation:
              (
                [
                  'geomin',
                  'oblimin',
                  'quartimin',
                  'varimax',
                  'target',
                  'bigeomin',
                  'biquartimin',
                ] as const
              ).find((r) => r === (m.esem as Record<string, unknown>).rotation) ?? 'geomin',
            blocks: m.esem.blocks
              .slice(0, 50)
              .filter(isObj)
              .map((b: Record<string, unknown>) => ({
                id: str(b.id, 64),
                constructs: (Array.isArray(b.constructs) ? b.constructs : [])
                  .map((x: unknown) => str(x, 64))
                  .filter((x: string) => ids.has(x)),
              })),
            ...(typeof m.esem.epsilon === 'number' && m.esem.epsilon > 0 && m.esem.epsilon <= 1
              ? { epsilon: m.esem.epsilon }
              : {}),
            ...(m.esem.orthogonal === true ? { orthogonal: true } : {}),
            ...(m.esem.invariant === true ? { invariant: true } : {}),
          },
        }
      : {}),
    ...(m.information === 'observed' || m.information === 'expected'
      ? { information: m.information }
      : {}),
    ...(m.startValues === 'simple' ? { startValues: 'simple' as const } : {}),
    ...(m.optimizer === 'BFGS' ? { optimizer: 'BFGS' as const } : {}),
    ...(m.bounds === 'standard' || m.bounds === 'wide' ? { bounds: m.bounds } : {}),
    ...(m.meatHc === 'HC1' || m.meatHc === 'HC2' || m.meatHc === 'HC3' ? { meatHc: m.meatHc } : {}),
    ...(m.wlsmvSe === 'lavaan' ? { wlsmvSe: 'lavaan' as const } : {}),
    ...(m.wlsmvTest === 'meanVariance' ? { wlsmvTest: 'meanVariance' as const } : {}),
    ...(m.mimic === 'Mplus' ? { mimic: 'Mplus' as const } : {}),
    ...(m.baseline === 'independence' ? { baseline: 'independence' as const } : {}),
    ...(m.likelihood === 'wishart' ? { likelihood: 'wishart' as const } : {}),
    ...(m.sampleCovRescale === false ? { sampleCovRescale: false as const } : {}),
    ...(m.lisrelC2 === true ? { lisrelC2: true as const } : {}),
    ...(m.amosCmin === true ? { amosCmin: true as const } : {}),
    ...(m.amosSe === true ? { amosSe: true as const } : {}),
    ...(m.ulsWeights === 'lisrel' ? { ulsWeights: 'lisrel' as const } : {}),
    ...(typeof m.inequalities === 'string' && m.inequalities.trim()
      ? { inequalities: str(m.inequalities, 2000) }
      : {}),
    ...(m.positiveVariances === true ? { positiveVariances: true } : {}),
    ...modificationsOf(m.modifications),
    ...(m.parameterization === 'theta' ? { parameterization: 'theta' as const } : {}),
    ...(Array.isArray(m.indicatorPaths) && m.indicatorPaths.length
      ? {
          indicatorPaths: m.indicatorPaths
            .slice(0, 2000)
            .filter(isObj)
            .flatMap((p: Record<string, unknown>): IndicatorPath[] => {
              const from = str(p.from, 64),
                to = str(p.to, 200);
              return ids.has(from) && indicatorNames.has(to)
                ? [
                    {
                      id: str(p.id, 64),
                      from,
                      to,
                      ...(finite(p.fixed) ? { fixed: p.fixed } : {}),
                      ...labelOf(p.label),
                    },
                  ]
                : [];
            }),
        }
      : {}),
    ...(Array.isArray(m.parameters) && m.parameters.length
      ? {
          parameters: m.parameters
            .slice(0, 2000)
            .filter(isObj)
            .flatMap((t: Record<string, unknown>): ParameterTerm[] => {
              if (
                t.kind !== 'variance' &&
                t.kind !== 'intercept' &&
                t.kind !== 'threshold' &&
                t.kind !== 'scale'
              )
                return [];
              const indicator = t.indicator === true || t.kind !== 'variance';
              const target = str(t.target, 200);
              if (indicator ? !indicatorNames.has(target) : !ids.has(target)) return [];
              return [
                {
                  id: str(t.id, 64),
                  kind: t.kind,
                  target,
                  ...(indicator ? { indicator: true } : {}),
                  ...(t.kind === 'threshold' &&
                  finite(t.threshold) &&
                  t.threshold >= 1 &&
                  t.threshold <= 50
                    ? { threshold: Math.round(t.threshold) }
                    : {}),
                  ...(finite(t.fixed) ? { fixed: t.fixed } : {}),
                  ...labelOf(t.label),
                  ...byGroupOf(t.byGroup),
                  ...(t.free === true ? { free: true as const } : {}),
                },
              ];
            }),
        }
      : {}),
    ...(Array.isArray(m.waldTests) && m.waldTests.length
      ? {
          waldTests: m.waldTests
            .slice(0, 100)
            .filter(isObj)
            .map((t: Record<string, unknown>) => ({
              id: str(t.id, 64),
              name: str(t.name, 100),
              constraints: str(t.constraints, 2000),
            })),
        }
      : {}),
    ...(isObj(m.constant)
      ? {
          constant: {
            x: clampStrict(m.constant.x, -1e6, 1e6, 0),
            y: clampStrict(m.constant.y, -1e6, 1e6, 0),
          },
        }
      : {}),
    ...(isObj(m.constant) && Array.isArray(m.means) && m.means.length
      ? {
          means: (() => {
            const seen = new Set<string>();
            return m
              .means!.slice(0, 500)
              .filter(isObj)
              .flatMap((t: Record<string, unknown>): MeanTerm[] => {
                const target = str(t.target, 64);
                if (!ids.has(target) || seen.has(target)) return [];
                seen.add(target);
                const bias = meanBiasOf(t.bias);
                return [
                  {
                    id: str(t.id, 64),
                    target,
                    ...(finite(t.fixed) ? { fixed: t.fixed } : {}),
                    ...labelOf(t.label),
                    ...bias,
                  },
                ];
              });
          })(),
        }
      : {}),
    ...parseMeasurement(m.measurement, ids, indicatorNames),
  };
}

/** The estimation choices of the Model tab (the first of each is the default; validation/cards.ts lists the evidence of each). */
export const CB_ESTIMATORS = [
  'ML',
  'MLM',
  'MLMV',
  'MLR',
  'GLS',
  'ULS',
  'WLS',
  'WLSMV',
  '2SLS',
  'RML',
] as const;
export const PLS_APPROACHES = ['PLS-PM', 'GSCA', 'PCA', 'unit', 'MAXVAR'] as const;
export const HOC_APPROACHES = ['two_stage', 'embedded', 'repeated'] as const;
export const MISSING_TREATMENTS = [
  'mean',
  'casewise',
  'fiml',
  'mi',
  'pairwise',
  'twostage',
  'robusttwostage',
] as const;
export const BOOT_INTERVALS = ['percentile', 'bca', 'studentized'] as const;
export const INTERACTIONS = ['product', 'lms', 'qml'] as const;
/** Parse and strictly validate untrusted settings (a project file's, or those kept in a model-run card); anything missing takes its default. */
export function parseSettings(raw: unknown): Settings {
  const s = isObj(raw) ? raw : {};
  return {
    method: s.method === 'cbsem' || s.method === 'process' ? s.method : 'pls',
    consistent: s.consistent === true,
    estimator: CB_ESTIMATORS.find((e) => e === s.estimator) ?? 'ML',
    engine: s.engine === 'builtin' ? 'builtin' : 'r',
    plsPackage: s.plsPackage === 'seminr' ? 'seminr' : 'cSEM',
    plsApproach: PLS_APPROACHES.find((x) => x === s.plsApproach) ?? 'PLS-PM',
    hocApproach: HOC_APPROACHES.find((x) => x === s.hocApproach) ?? 'two_stage',
    plsFSquare: s.plsFSquare === 'regression' ? 'regression' : 'reestimate',
    plscMoments: s.plscMoments === 'normal' ? 'normal' : 'estimated',
    plsDG: s.plsDG === 'log10' ? 'log10' : 'ln',
    plsGfi: s.plsGfi === 'ML' || s.plsGfi === 'GLS' ? s.plsGfi : 'ULS',
    figure: parseFigureStyle(s.figure),
    ...(parseEfaDesign(s.efa) ? { efa: parseEfaDesign(s.efa) } : {}),
    charts: parseChartStyle(s.charts),
    scheme: s.scheme === 'factor' || s.scheme === 'centroid' ? s.scheme : 'path',
    maxIter: Math.round(clampStrict(s.maxIter, 10, 10000, DEFAULT_SETTINGS.maxIter)),
    stopExp: Math.round(clampStrict(s.stopExp, 3, 12, DEFAULT_SETTINGS.stopExp)),
    missing: MISSING_TREATMENTS.find((m) => m === s.missing) ?? 'mean',
    miImputations: Math.round(clampStrict(s.miImputations, 2, 200, DEFAULT_SETTINGS.miImputations)),
    miMethod:
      s.miMethod === 'amelia' || s.miMethod === 'micenorm' || s.miMethod === 'joint'
        ? s.miMethod
        : 'mice',
    miAuxiliary: Array.isArray(s.miAuxiliary)
      ? [
          ...new Set(
            s.miAuxiliary
              .slice(0, 500)
              .filter((x: unknown): x is string => typeof x === 'string')
              .map((x: string) => x.slice(0, 200)),
          ),
        ]
      : [],
    miNominal: Array.isArray(s.miNominal)
      ? [
          ...new Set(
            s.miNominal
              .slice(0, 500)
              .filter((x: unknown): x is string => typeof x === 'string')
              .map((x: string) => x.slice(0, 200)),
          ),
        ]
      : [],
    bootSamples: Math.round(clampStrict(s.bootSamples, 10, 100000, DEFAULT_SETTINGS.bootSamples)),
    autoCalculate: s.autoCalculate === true,
    bootTails: s.bootTails === 'one' ? 'one' : 'two',
    bootInterval: BOOT_INTERVALS.find((x) => x === s.bootInterval) ?? 'percentile',
    bootInadmissible: s.bootInadmissible === 'keep' ? 'keep' : 'drop',
    seed: Math.round(clampStrict(s.seed, 0, 2 ** 31, DEFAULT_SETTINGS.seed)),
    confidence: clampStrict(s.confidence, 0.5, 0.999, DEFAULT_SETTINGS.confidence),
    probe: s.probe === 'meansd' ? 'meansd' : 'percentiles',
    hc: (['HC0', 'HC1', 'HC2', 'HC3', 'HC4'] as const).find((h) => h === s.hc) ?? 'none',
    interaction: INTERACTIONS.find((x) => x === s.interaction) ?? 'product',
    counterfactual:
      isObj(s.counterfactual) && finite(s.counterfactual.xref) && finite(s.counterfactual.xcf)
        ? { xref: s.counterfactual.xref, xcf: s.counterfactual.xcf }
        : null,
  };
}

/** The post hoc modification log of a project file (model/posthoc.ts validates it strictly); absent when empty. */
function modificationsOf(raw: unknown): Pick<ModelState, 'modifications'> {
  const log = parseModifications(raw);
  return log?.length ? { modifications: log } : {};
}
