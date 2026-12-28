// Regression (R/regression.R): lm, glm (binomial, Poisson, Gamma), MASS
// negative binomial and ordinal, nnet multinomial; survival's censored (tobit)
// and Cox regressions and piecewise exponential model; zero- and censored-
// inflated models by maximum likelihood written out; zero-inflated and hurdle
// count models (pscl).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { resamplingField, type BootInterval, type ResamplingOptions } from './resampling';
import { rColumns, rList } from './rjson';
import type { REngineInfo } from './lavaan';

export type Family =
  | 'gaussian'
  | 'binomial'
  | 'poisson'
  | 'negbin'
  | 'gamma'
  | 'ordinal'
  | 'multinomial'
  | 'censored'
  | 'survival';
export interface RegressionInput {
  outcome: string;
  predictors: string[];
  /** Numeric predictors treated as categorical (factors); text columns are factors anyway. */
  categorical: string[];
  interactions: string[][];
  family: Family;
  /** binomial: logit, probit, cloglog; ordinal: logistic, probit, cloglog; gamma: inverse (also sent as logit), log, identity. */
  link: string;
  /**
   * gamma: the dispersion from the Pearson residuals (glm's; absent), by maximum likelihood (the shape's ML
   * estimate, as SAS PROC GENMOD), which changes the standard errors and the log-likelihood, or from the deviance
   * (deviance / residual df, SAS's SCALE=DEVIANCE and McCullagh & Nelder's worked examples), which changes the
   * model-based standard errors.
   */
  dispersion?: 'pearson' | 'ml' | 'deviance';
  /**
   * poisson, binomial (plain glm, model-based SEs): quasi-likelihood, quasipoisson or quasibinomial (McCullagh & Nelder
   * 1989, section 9.2): standard errors scaled by the square root of the Pearson dispersion, t tests; no likelihood.
   */
  quasi?: boolean;
  /**
   * negbin: the variance function. NB2 (default) is Var = mu + alpha mu^2 (MASS::glm.nb); NB1 is
   * Var = (1 + alpha) mu, fitted by maximum likelihood (Cameron & Trivedi 2013, section 3.3).
   */
  nbVariance?: 'nb1' | 'nb2';
  /** binomial counts: the number of trials per row (the outcome is the number of successes). */
  trials: string;
  /** Frequency weights. */
  weights: string;
  /**
   * HC0: White's sandwich (Mplus MLR); HC3: the leverage-corrected one (small samples); observed: binomial models,
   * the observed rather than the expected information (SAS's Newton–Raphson; differs for probit and cloglog).
   */
  se: 'model' | 'HC0' | 'HC3' | 'cluster' | 'observed' | 'expected';
  cluster: string;
  confidence: number;
  /** ordinal: profile-likelihood intervals of the coefficients (SAS's CLPARM=PL; absent: Wald). */
  ciMethod?: 'profile';
  /** censored: censored from below (at the lowest value) or above (at the highest). */
  censoring?: 'below' | 'above';
  /** poisson: zero-inflated; censored: censored-inflated (a logistic model for the extra values at the limit). */
  inflated?: boolean;
  /** multinomial: the reference level, the first (R's default) or the last (Mplus's). */
  reference?: 'first' | 'last';
  /** survival: the outcome is the time, `status` the 0/1 column; statusCensored: 1 = censored (Mplus's TIMECENSORED), otherwise 1 = event. */
  status?: string;
  statusCensored?: boolean;
  /** survival: cut points of a piecewise-constant baseline hazard (piecewise exponential model); none: Cox regression. */
  cuts?: number[];
  /**
   * survival, Cox: tied event times by Efron's approximation (absent: R's default), Breslow's (SAS PHREG, SPSS,
   * Stata) or the exact partial likelihood.
   */
  ties?: 'efron' | 'breslow' | 'exact';
  /**
   * gaussian: a predictor whose slope varies across cases (a random slope in a one-level model, Mplus TYPE = RANDOM:
   * s | y ON x; s WITH y): the residual variance becomes sigma2 + 2 c x + tau x^2, fitted by maximum likelihood.
   */
  randomSlope?: string;
  /**
   * poisson, negbin: a zero-inflated (pscl::zeroinfl) or hurdle (pscl::hurdle, logit zero hurdle) model; `zeroPart`: the zero
   * part's predictors, the count part's (same), an intercept only, or `zeroPredictors` (y ~ x | z).
   */
  zeroModel?: 'zeroinfl' | 'hurdle';
  zeroPart?: 'same' | 'intercept' | 'chosen';
  zeroPredictors?: string[];
  /**
   * gaussian: further blocks of predictors entered in turn after the predictors and terms above (hierarchical
   * regression): R² change and its F test per block. The coefficients are the full model's.
   */
  blocks?: string[][];
  /** gaussian: each case's residuals, leverage, Cook's distance and DFBETAs (for flags and saving as columns). */
  caseDiagnostics?: boolean;
  /**
   * Unweighted linear regression without interaction terms (2 to 10 predictors): commonality analysis, R² split into
   * each predictor's unique part and the parts sets of predictors share (Reichwein Zientek & Thompson 2006).
   */
  commonality?: boolean;
  /**
   * Unweighted linear regression: collinearity diagnostics (Belsley, Kuh & Welsch 1980; SPSS COLLIN): eigenvalues of
   * the unit-scaled design matrix, condition indices and variance proportions.
   */
  collinearity?: boolean;
  /** Linear regression: bootstrap intervals of the coefficients (boot; cases resampled); absent: none. */
  resampling?: ResamplingOptions | null;
  /** The seed of the resampling (the project's). */
  seed?: number;
}
/** One model of a hierarchical regression: R², its change from the model before and the F test of the change. */
export interface RegressionBlock {
  block: number;
  r2: number;
  adj_r2: number;
  r2_change: number;
  f_change: number;
  df1: number;
  df2: number;
  p_change: number;
}
/** One set of predictors' share of R² in a commonality analysis: unique (one predictor) or common (several). */
export interface CommonalityRow {
  set: string[];
  size: number;
  coefficient: number;
  /** The coefficient as a percentage of R². */
  percent: number;
}
/** Collinearity diagnostics: per dimension, its eigenvalue, condition index and each term's variance proportion. */
export interface Collinearity {
  /** The design matrix's columns, the constant first. */
  terms: string[];
  dimensions: { eigenvalue: number; condition: number; proportions: number[] }[];
}
/** A term of an unweighted linear model: standardised β, zero-order, partial and part correlations, tolerance. */
export interface TermDetail {
  term: string;
  beta: number;
  zero_order: number;
  partial: number;
  part: number;
  tolerance: number;
  vif: number;
}
/** Case diagnostics of a linear model, one value per case used (`row`: its 1-based row in the data). */
export interface CaseDiagnostics {
  row: number[];
  fitted: number[];
  residual: number[];
  standardized: number[];
  studentized: number[];
  leverage: number[];
  cooks: number[];
  /** Standardised DFBETAs per coefficient (the intercept first). */
  dfbetas: { term: string; values: number[] }[];
}
export interface RegressionCurve {
  x: string;
  grid: number[];
  y?: number[];
  levels?: string[];
  probs?: number[][];
  points?: { x: number[]; y: number[] };
}
/** `part`: the inflation's coefficients (inflated models), the zero part of a zero-inflated or hurdle model, a baseline hazard (piecewise exponential; est is the hazard) or a variance or covariance of a random slope. */
export interface Coefficient {
  level?: string;
  part?: 'inflation' | 'zero' | 'baseline' | 'random' | null;
  term: string;
  est: number;
  se: number;
  stat: number;
  p: number;
  ciLow: number;
  ciHigh: number;
  ratio?: number;
}
export interface RegressionResult {
  family: Family;
  link: string;
  formula: string;
  se: string;
  /** negbin: the variance function fitted (absent before the choice: NB2). */
  nbVariance?: 'nb1' | 'nb2' | null;
  /** Cox regression: the handling of tied event times (absent in results from before the choice: Efron). */
  ties?: 'efron' | 'breslow' | 'exact' | null;
  /** Zero-inflated or hurdle count models (pscl). */
  zeroModel?: 'zeroinfl' | 'hurdle' | null;
  coefficients: Coefficient[];
  thresholds: Coefficient[];
  levels: { reference: string; others: string[] } | null;
  /** ordinal: the coefficients' intervals (absent in results from before the choice: Wald). */
  ciMethod?: 'wald' | 'profile' | null;
  /** ordinal: the likelihood-ratio test of each term (the model refitted without it). */
  termTests?: { term: string; df: number; stat: number; p: number }[];
  /** ordinal: the score test of equal slopes (the proportional-odds assumption, as SAS prints it). */
  equalSlopes?: { stat: number; df: number; p: number } | null;
  fit: {
    n: number;
    /** NaN under quasi-likelihood, which has no likelihood (and so no AIC or BIC). */
    logLik: number;
    aic: number;
    bic: number;
    npar: number;
    r2?: number;
    adjR2?: number;
    sigma?: number;
    deviance?: number;
    nullDeviance?: number;
    dfResidual?: number;
    dispersion?: number;
    /** Quasi-likelihood: the Pearson dispersion that scales the standard errors (X² / residual df). */
    quasiDispersion?: number;
    theta?: number;
    thetaSe?: number;
    /** NB1: the dispersion alpha in Var = (1 + alpha) mu, and its standard error (delta method). */
    nbAlpha?: number;
    nbAlphaSe?: number;
    /** gamma (Pearson or deviance dispersion): the dispersion that scales the model-based standard errors. */
    gammaDispersion?: number;
    gammaDispersionFrom?: 'pearson' | 'deviance';
    /** gamma with the dispersion by maximum likelihood: the shape (SAS's scale) and its standard error. */
    gammaShape?: number;
    gammaShapeSe?: number;
    /** censored: the residual variance and its standard error (delta method), as Mplus prints it; the censored, zero and event counts. */
    residualVariance?: number;
    residualVarianceSe?: number;
    censored?: number;
    zeros?: number;
    events?: number;
    /** Zero models: the zeros expected under the model and under the standard count model (sums of the predicted P(y = 0)). */
    zerosPredicted?: number;
    zerosStandard?: number;
  };
  /** coxSnellR2, nagelkerkeR2: binary logistic or probit regression on unweighted cases (absent before they were added). */
  lrt: {
    stat: number;
    df: number;
    p: number;
    pseudoR2?: number;
    coxSnellR2?: number | null;
    nagelkerkeR2?: number | null;
  } | null;
  /** Zero models: Vuong's test against the standard count model (as pscl::vuong), raw and AIC- and BIC-corrected; z > 0 favours the zero model; p one-sided. */
  vuong?: Record<'raw' | 'aic' | 'bic', { z: number; p: number }> | null;
  diagnostics: {
    vif?: { term: string; vif: number | null }[];
    accuracy?: number;
    auc?: number;
    hosmerLemeshow?: { stat: number; df: number; p: number };
    durbinWatson?: DurbinWatson;
  };
  /** One partial-effect curve per numeric predictor: the response over it, the other predictors at their means. */
  curves: RegressionCurve[];
  /** Linear models: the blocks of a hierarchical regression, each term's details, the case diagnostics. */
  blocks?: RegressionBlock[];
  details?: TermDetail[];
  commonality?: CommonalityRow[];
  collinearity?: Collinearity;
  cases?: CaseDiagnostics;
  /** Bootstrap intervals of the coefficients (linear regression). */
  bootstrap?: {
    resamples: number;
    seed: number;
    /** The residuals were resampled (the predictors fixed) rather than the cases. */
    residuals?: boolean;
    rows: (BootInterval & { term: string })[];
  } | null;
  warnings: string[];
  engine: REngineInfo;
}

/**
 * Durbin–Watson test of an unweighted linear model's residuals in the rows' order (lmtest::dwtest):
 * H1 positive autocorrelation; `exact`: Pan's algorithm (below 100 rows), else the normal approximation.
 * `r1`: the lag-1 autocorrelation of the residuals.
 */
export interface DurbinWatson {
  stat: number;
  p: number;
  exact: boolean;
  r1: number;
}

export function regressionRequest(data: Dataset, i: RegressionInput) {
  if (data.moments && data.cols.length === 0)
    throw new Error('Regression needs raw data; this dataset is a covariance matrix.');
  // (the cluster column only when it is used: a stale choice must not drop rows or fail the run)
  const cluster = i.se === 'cluster' ? i.cluster : '';
  const status = i.family === 'survival' ? (i.status ?? '') : '';
  const zero = zeroOptions(i);
  const names = [
    ...new Set(
      [
        i.outcome,
        ...i.predictors,
        ...i.interactions.flat(),
        ...(zero.zeroPredictors ?? []),
        ...linearExtras(i).flat(),
        i.trials,
        i.weights,
        cluster,
        status,
      ].filter(Boolean),
    ),
  ];
  const categories = Object.fromEntries(
    names.filter((c) => data.categories?.[c]).map((c) => [c, data.categories![c]]),
  );
  const {
    zeroModel: _z,
    zeroPart: _p,
    zeroPredictors: _q,
    blocks: _b,
    caseDiagnostics: _c,
    commonality: _m,
    collinearity: _k,
    quasi: _quasi,
    nbVariance: _nbv,
    resampling,
    seed,
    ...rest
  } = i;
  const blocks = linearExtras(i);
  const linear = isPlainLinear(i);
  return {
    kind: 'regression',
    ...rest,
    ...resamplingField(resampling, seed ?? 1234),
    ...zero,
    ...(blocks.length ? { blocks } : {}),
    ...(linear && i.caseDiagnostics ? { caseDiagnostics: true } : {}),
    ...(linear && i.commonality ? { commonality: true } : {}),
    ...(linear && i.collinearity ? { collinearity: true } : {}),
    cluster,
    status,
    dispersion:
      i.family === 'gamma' && (i.dispersion === 'ml' || i.dispersion === 'deviance')
        ? i.dispersion
        : 'pearson',
    ...((i.family === 'poisson' || i.family === 'binomial') && i.quasi && !i.zeroModel
      ? { quasi: true }
      : {}),
    ...(i.family === 'negbin' && i.nbVariance === 'nb1' && !i.zeroModel
      ? { nbVariance: 'nb1' }
      : {}),
    cuts: i.family === 'survival' ? (i.cuts ?? []) : [],
    ties: i.family === 'survival' && !(i.cuts ?? []).length ? (i.ties ?? 'efron') : 'efron',
    categories,
    data: rColumns(data, names),
  };
}

export async function regressionR(
  data: Dataset,
  input: RegressionInput,
): Promise<RegressionResult> {
  const raw = await rCall<Record<string, any>>(
    'ps_regression',
    regressionRequest(data, input),
    regressionPackages(input),
  );
  const curves: RegressionCurve[] = rList<any>(raw.curves)
    .filter((c) => c && typeof c === 'object' && !Array.isArray(c))
    .map((c) => ({
      x: String(c.x),
      grid: rList<number>(c.grid),
      ...(c.y ? { y: rList<number>(c.y) } : {}),
      ...(c.levels
        ? {
            levels: rList<string>(c.levels),
            probs: rList<unknown>(c.probs).map((p) => rList<number>(p)),
          }
        : {}),
      ...(c.points
        ? { points: { x: rList<number>(c.points.x), y: rList<number>(c.points.y) } }
        : {}),
    }));
  const diag = raw.diagnostics && !Array.isArray(raw.diagnostics) ? raw.diagnostics : {};
  const cases = raw.cases && !Array.isArray(raw.cases) ? caseDiagnostics(raw.cases) : undefined;
  return {
    ...raw,
    fit: {
      ...raw.fit,
      logLik: raw.fit.logLik ?? NaN,
      aic: raw.fit.aic ?? NaN,
      bic: raw.fit.bic ?? NaN,
    },
    coefficients: rList(raw.coefficients),
    thresholds: rList(raw.thresholds),
    ...(raw.termTests ? { termTests: rList(raw.termTests) } : {}),
    equalSlopes: raw.equalSlopes && !Array.isArray(raw.equalSlopes) ? raw.equalSlopes : null,
    levels:
      raw.levels && !Array.isArray(raw.levels)
        ? { reference: String(raw.levels.reference), others: rList<string>(raw.levels.others) }
        : null,
    lrt: raw.lrt && !Array.isArray(raw.lrt) ? raw.lrt : null,
    vuong: raw.vuong && !Array.isArray(raw.vuong) ? raw.vuong : null,
    diagnostics: { ...diag, ...(diag.vif ? { vif: rList(diag.vif) } : {}) },
    curves,
    blocks: raw.blocks ? rList<RegressionBlock>(raw.blocks) : undefined,
    details: raw.details ? rList<TermDetail>(raw.details) : undefined,
    commonality: raw.commonality
      ? rList<any>(raw.commonality).map((x) => ({ ...x, set: rList<string>(x.set) }))
      : undefined,
    collinearity: raw.collinearity
      ? {
          terms: rList<string>(raw.collinearity.terms),
          dimensions: rList<any>(raw.collinearity.dimensions).map((x) => ({
            ...x,
            proportions: rList<number>(x.proportions),
          })),
        }
      : undefined,
    cases,
    bootstrap: raw.bootstrap
      ? {
          resamples: raw.bootstrap.resamples,
          seed: raw.bootstrap.seed,
          ...(raw.bootstrap.residuals === true ? { residuals: true } : {}),
          rows: rList<BootInterval & { term: string }>(raw.bootstrap.rows),
        }
      : null,
    warnings: rStrings(raw.warnings),
  } as RegressionResult;
}
export const regressionScriptR = (data: Dataset, input: RegressionInput) =>
  rScript('ps_regression', regressionRequest(data, input), regressionPackages(input));
/** survival only when the model needs it (censored without inflation, survival); pscl for the zero models. */
export const regressionPackages = (
  i: Pick<RegressionInput, 'family' | 'inflated' | 'zeroModel' | 'resampling'>,
) => {
  if (i.resampling?.bootstrap) return 'regressionBoot';
  if (i.family === 'survival' || (i.family === 'censored' && !i.inflated))
    return 'regressionSurvival';
  if (isZeroModel(i)) return 'pscl';
  return 'regression';
};
/** A zero-inflated or hurdle model applies (a count family, not the zero-inflated Poisson written out). */
export const isZeroModel = (i: Pick<RegressionInput, 'family' | 'inflated' | 'zeroModel'>) =>
  !!i.zeroModel && (i.family === 'poisson' || i.family === 'negbin') && !i.inflated;
/** The zero-model fields the request carries: none unless a zero model applies; the zero predictors only when chosen. */
export function zeroOptions(
  i: RegressionInput,
): Pick<RegressionInput, 'zeroModel' | 'zeroPart' | 'zeroPredictors'> {
  if (!isZeroModel(i)) return {};
  const part = i.zeroPart ?? 'same';
  return {
    zeroModel: i.zeroModel,
    zeroPart: part,
    ...(part === 'chosen' ? { zeroPredictors: i.zeroPredictors ?? [] } : {}),
  };
}

/** A linear model the extras apply to: Gaussian, no random slope. */
export const isPlainLinear = (i: Pick<RegressionInput, 'family' | 'randomSlope'>) =>
  i.family === 'gaussian' && !i.randomSlope;

/** The blocks a request carries: non-empty ones of a plain linear model, none otherwise. */
export function linearExtras(i: RegressionInput): string[][] {
  if (!isPlainLinear(i)) return [];
  return (i.blocks ?? []).filter((b) => b.length > 0);
}

/** R's case diagnostics with every list as an array of numbers (NA as NaN). */
function caseDiagnostics(raw: Record<string, unknown>): CaseDiagnostics {
  const nums = (v: unknown) => rList<number | null>(v).map((x) => (x === null ? NaN : Number(x)));
  return {
    row: nums(raw.row),
    fitted: nums(raw.fitted),
    residual: nums(raw.residual),
    standardized: nums(raw.standardized),
    studentized: nums(raw.studentized),
    leverage: nums(raw.leverage),
    cooks: nums(raw.cooks),
    dfbetas: rList<{ term: string; values: unknown }>(raw.dfbetas).map((d) => ({
      term: String(d.term),
      values: nums(d.values),
    })),
  };
}
