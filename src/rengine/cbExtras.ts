// CB-SEM extras of the model on the canvas (R/lavaan.R): the Bollen-Stine
// bootstrap p of the chi-square test, pairwise parameter comparisons (AMOS's
// critical ratios for differences), factor score weights, and structural after
// measurement against factor-score regression.

import type { CbEstimator } from '../engine/cbsem';
import type { Dataset, MissingTreatment, ModelSpec } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rList, rNum } from './rjson';
import { cbRequest, lavaanPackage, type LatentInteraction, type REngineInfo } from './lavaan';

export interface CbCall {
  data: Dataset;
  spec: ModelSpec;
  missing: MissingTreatment;
  estimator: CbEstimator;
  interaction: LatentInteraction;
}
/** The request for the CB-SEM model on the canvas as the Model tab fits it, plus the analysis's own fields. */
export const cbCallRequest = <E extends object>(c: CbCall, extra: E) => ({
  ...cbRequest(c.data, c.spec, c.missing, c.estimator, c.interaction),
  ...extra,
});

export interface BollenStineResult {
  chisq: number;
  df: number;
  p: number;
  mlChisq: number;
  samples: number;
  valid: number | null;
  boot: number[];
  warnings: string[];
  engine: REngineInfo;
}
export async function bollenStineR(
  c: CbCall,
  boot: { samples: number; seed: number },
): Promise<BollenStineResult> {
  const r = await rCall<Record<string, any>>(
    'ps_cb_bollen_stine',
    cbCallRequest(c, { boot }),
    'lavaan',
  );
  return {
    chisq: r.chisq,
    df: r.df,
    p: r.p,
    mlChisq: r.mlChisq,
    samples: r.samples,
    valid: rNum(r.valid),
    boot: rList<number>(r.boot).filter((x) => typeof x === 'number'),
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}
export const bollenStineScriptR = (c: CbCall, boot: { samples: number; seed: number }) =>
  rScript('ps_cb_bollen_stine', cbCallRequest(c, { boot }), 'lavaan');

export type ParamKind = 'paths' | 'loadings' | 'variances' | 'covariances';
export interface CompareParamsResult {
  params: { label: string; est: number; kind: string }[];
  z: (number | null)[][];
  warnings: string[];
  engine: REngineInfo;
}
export async function compareParamsR(c: CbCall, kinds: ParamKind[]): Promise<CompareParamsResult> {
  const r = await rCall<Record<string, any>>(
    'ps_cb_compare_params',
    cbCallRequest(c, { kinds }),
    lavaanPackage(c.spec),
  );
  return {
    params: rList<CompareParamsResult['params'][number]>(r.params),
    z: rList<unknown>(r.z).map((row) => rList<unknown>(row).map(rNum)),
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}
export const compareParamsScriptR = (c: CbCall, kinds: ParamKind[]) =>
  rScript('ps_cb_compare_params', cbCallRequest(c, { kinds }), lavaanPackage(c.spec));

export type ScoreMethod = 'regression' | 'Bartlett';
export interface ScoreWeightsResult {
  method: ScoreMethod;
  factors: string[];
  variables: string[];
  weights: number[][];
  warnings: string[];
  engine: REngineInfo;
}
export async function scoreWeightsR(c: CbCall, method: ScoreMethod): Promise<ScoreWeightsResult> {
  const r = await rCall<Record<string, any>>(
    'ps_cb_score_weights',
    cbCallRequest(c, { method }),
    'lavaan',
  );
  return {
    method: r.method,
    factors: rList<string>(r.factors),
    variables: rList<string>(r.variables),
    weights: rList<unknown>(r.weights).map((row) => rList<number>(row)),
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}
export const scoreWeightsScriptR = (c: CbCall, method: ScoreMethod) =>
  rScript('ps_cb_score_weights', cbCallRequest(c, { method }), 'lavaan');

/** The sample statistics of one group, as lavaan fits the model to them (lavaan's variable names). */
export interface DataSummaryGroup {
  label: string;
  n: number;
  variables: string[];
  ordinal: boolean[];
  /** Descriptives of the analysed cases on the variables' own scale (category codes for ordinal ones). */
  valid: number[];
  mean: number[];
  sd: number[];
  /** Correlations: Pearson, or polychoric / polyserial with ordinal indicators (the matrix lavaan fits). */
  cor: number[][];
  /** Continuous indicators: covariances (divisor N − 1) and means. */
  cov?: number[][];
  means?: number[];
  /** Ordinal indicators: thresholds, NACOV (N × the asymptotic covariance of the statistics), weights. */
  thresholds?: { variable: string[]; index: number[]; value: number[] };
  nacovNames?: string[];
  nacov?: number[][];
  wlsV?: number[][];
}

/** What a data summary for secondary analysis holds (R/lavaan.R ps_cb_data_summary). */
export interface DataSummaryResult {
  groups: DataSummaryGroup[];
  /** lavaan's names of the constructs and indicators, and the app's. */
  names: { lavaan: string[]; app: string[] };
  /** The lavaan model syntax, one line each. */
  syntax: string[];
  /** The lavaan call that refits the model from the statistics. */
  refitCall: string;
  /** Script lines after the refit call (Mplus's WLSMV standard errors, as the model's). */
  refitAfter: string[];
  refitEstimator: string;
  /** The estimator chosen (lavaan reports MLR, for one, as ML with robust corrections). */
  requestedEstimator: string;
  estimator: string;
  missing: string;
  meanstructure: boolean;
  /** The estimates from the raw data, to check a refit against. */
  estimates: {
    lhs: string[];
    op: string[];
    rhs: string[];
    group: number[];
    est: number[];
    se: (number | null)[];
  };
  chisq: number;
  df: number;
  warnings: string[];
  engine: REngineInfo;
}

const numbers = (v: unknown) => rList<unknown>(v).map((x) => (typeof x === 'number' ? x : NaN));
const matrix = (v: unknown) => rList<unknown>(v).map(numbers);

function parseSummaryGroup(g: any): DataSummaryGroup {
  const out: DataSummaryGroup = {
    label: String(g.label ?? ''),
    n: g.n,
    variables: rList<string>(g.variables),
    ordinal: rList<boolean>(g.ordinal),
    valid: numbers(g.valid),
    mean: numbers(g.mean),
    sd: numbers(g.sd),
    cor: matrix(g.cor),
  };
  if (g.cov) out.cov = matrix(g.cov);
  if (g.means) out.means = numbers(g.means);
  if (g.thresholds) {
    out.thresholds = {
      variable: rList<string>(g.thresholds.variable),
      index: numbers(g.thresholds.index),
      value: numbers(g.thresholds.value),
    };
  }
  if (g.nacov) {
    out.nacovNames = rList<string>(g.nacovNames);
    out.nacov = matrix(g.nacov);
    out.wlsV = matrix(g.wlsV);
  }
  return out;
}

/** The data summary of the CB-SEM model on the canvas (sample statistics, no raw data). */
export async function dataSummaryR(c: CbCall): Promise<DataSummaryResult> {
  const r = await rCall<Record<string, any>>('ps_cb_data_summary', cbCallRequest(c, {}), 'lavaan');
  const e = r.estimates ?? {};
  return {
    groups: rList<any>(r.groups).map(parseSummaryGroup),
    names: { lavaan: rList<string>(r.names?.lavaan), app: rList<string>(r.names?.app) },
    syntax: rList<string>(r.syntax),
    refitCall: String(r.refitCall),
    refitAfter: rList<string>(r.refitAfter),
    refitEstimator: String(r.refitEstimator),
    requestedEstimator: String(r.requestedEstimator),
    estimator: String(r.estimator),
    missing: String(r.missing),
    meanstructure: r.meanstructure === true,
    estimates: {
      lhs: rList<string>(e.lhs),
      op: rList<string>(e.op),
      rhs: rList<string>(e.rhs),
      group: numbers(e.group),
      est: numbers(e.est),
      se: rList<unknown>(e.se).map(rNum),
    },
    chisq: r.chisq,
    df: r.df,
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

/** The R script that computes the data summary. */
export const dataSummaryScriptR = (c: CbCall) =>
  rScript('ps_cb_data_summary', cbCallRequest(c, {}), 'lavaan');

/** One path's estimate and standard error by one method (null where the method gives none). */
export interface SamEstimate {
  est: number | null;
  se: number | null;
}
export interface SamResult {
  n: number;
  /** A model with latent interactions: local SAM next to LMS and QML (modsem); the other methods are absent. */
  interaction?: boolean;
  paths: {
    from: string;
    to: string;
    /** (with latent interactions: LMS and QML by modsem) */
    lms?: SamEstimate;
    qml?: SamEstimate;
    sem: SamEstimate;
    local: SamEstimate;
    global: SamEstimate;
    regression: SamEstimate;
    bartlett: SamEstimate;
    skrondalLaake: SamEstimate;
    /** Consistent factor score regression (lavaan::sam, sam.method = "cfsr"; Bogaert, Loh & Rosseel 2026). */
    cfsr: SamEstimate;
  }[];
  warnings: string[];
  engine: REngineInfo;
}
const samEstimate = (v: unknown): SamEstimate => {
  const o = (v ?? {}) as Record<string, unknown>;
  return { est: rNum(o.est), se: rNum(o.se) };
};
export async function samR(c: CbCall): Promise<SamResult> {
  const r = await rCall<Record<string, any>>('ps_cb_sam', cbCallRequest(c, {}), samPackage(c));
  return {
    n: r.n,
    ...(r.interaction ? { interaction: true } : {}),
    paths: rList<Record<string, unknown>>(r.paths).map((p) => ({
      from: String(p.from),
      to: String(p.to),
      ...(r.interaction ? { lms: samEstimate(p.lms), qml: samEstimate(p.qml) } : {}),
      sem: samEstimate(p.sem),
      local: samEstimate(p.local),
      global: samEstimate(p.global),
      regression: samEstimate(p.regression),
      bartlett: samEstimate(p.bartlett),
      skrondalLaake: samEstimate(p.skrondalLaake),
      cfsr: samEstimate(p.cfsr),
    })),
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}
export const samScriptR = (c: CbCall) => rScript('ps_cb_sam', cbCallRequest(c, {}), samPackage(c));
/** With latent interactions the card also runs modsem (LMS, QML). */
const samPackage = (c: CbCall) => (c.spec.moderations?.length ? 'modsem' : 'lavaan');

/** One composite specification's estimates (R/lavaan.R ps_cb_composites): the paths and the exogenous composites' covariances (est and SE, null where it gives none), the fit and the outcomes' R². */
export interface CompositeSpecFit {
  paths: SamEstimate[];
  covariances: SamEstimate[];
  fit: {
    chisq: number | null;
    df: number | null;
    rmsea: number | null;
    srmr: number | null;
    aic: number | null;
    bic: number | null;
  };
  /** By outcome (absent for the one-step approach, whose composites are not modelled as variables). */
  r2: Record<string, number | null> | null;
}
export interface CompositeWeight extends SamEstimate {
  composite: string;
  component: string;
}
/** Composite specifications (Henseler, Yu, Schamberger, Hancock & Schuberth, arXiv 2509.01292). */
export interface CompositesResult {
  n: number;
  paths: { from: string; to: string }[];
  /** Pairs of exogenous composites, in the order of each spec's covariances. */
  covariances: { a: string; b: string }[];
  outcomes: string[];
  /** The components standardised (z-scores) before the composites are formed. */
  standardized: boolean;
  /** Why the one-step approach is missing (a composite both predicted and predicting), or null. */
  onestep: string | null;
  /** Equal weights: unstandardised paths and covariances. */
  equal: {
    twostep: CompositeSpecFit;
    onestep?: CompositeSpecFit;
    pseudo: CompositeSpecFit;
    refined: CompositeSpecFit;
    phantom: CompositeSpecFit;
    blended: CompositeSpecFit;
  };
  /**
   * Free weights: standardised paths and correlations, and the weights. `failed`: lavaan did not reach the refined
   * H-O's solution for this equivalent specification, which is then shown empty.
   */
  free: Record<
    'refined' | 'phantom' | 'blended',
    CompositeSpecFit & { weights: CompositeWeight[]; failed?: string }
  >;
  warnings: string[];
  engine: REngineInfo;
}
const compositeSpec = (v: unknown): CompositeSpecFit => {
  const o = (v ?? {}) as Record<string, any>;
  const f = (o.fit ?? {}) as Record<string, unknown>;
  return {
    paths: rList<unknown>(o.paths).map(samEstimate),
    covariances: rList<unknown>(o.covariances).map(samEstimate),
    fit: {
      chisq: rNum(f.chisq),
      df: rNum(f.df),
      rmsea: rNum(f.rmsea),
      srmr: rNum(f.srmr),
      aic: rNum(f.aic),
      bic: rNum(f.bic),
    },
    r2: o.r2 ? Object.fromEntries(Object.entries(o.r2).map(([k, x]) => [k, rNum(x)])) : null,
  };
};
const compositeFree = (v: unknown) => ({
  ...compositeSpec(v),
  ...((v as Record<string, unknown>)?.failed
    ? { failed: String((v as Record<string, unknown>).failed) }
    : {}),
  weights: rList<Record<string, unknown>>((v as Record<string, unknown>)?.weights).map((w) => ({
    composite: String(w.composite),
    component: String(w.component),
    ...samEstimate(w),
  })),
});
export async function compositesR(c: CbCall, standardize: boolean): Promise<CompositesResult> {
  const r = await rCall<Record<string, any>>(
    'ps_cb_composites',
    cbCallRequest(c, { standardizeComponents: standardize }),
    'lavaan',
  );
  return {
    n: r.n,
    paths: rList<Record<string, unknown>>(r.paths).map((p) => ({
      from: String(p.from),
      to: String(p.to),
    })),
    covariances: rList<Record<string, unknown>>(r.covariances).map((p) => ({
      a: String(p.a),
      b: String(p.b),
    })),
    outcomes: rStrings(r.outcomes),
    standardized: !!r.standardized,
    onestep: r.onestep ? String(r.onestep) : null,
    equal: {
      twostep: compositeSpec(r.equal.twostep),
      ...(r.equal.onestep ? { onestep: compositeSpec(r.equal.onestep) } : {}),
      pseudo: compositeSpec(r.equal.pseudo),
      refined: compositeSpec(r.equal.refined),
      phantom: compositeSpec(r.equal.phantom),
      blended: compositeSpec(r.equal.blended),
    },
    free: {
      refined: compositeFree(r.free.refined),
      phantom: compositeFree(r.free.phantom),
      blended: compositeFree(r.free.blended),
    },
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}
export const compositesScriptR = (c: CbCall, standardize: boolean) =>
  rScript('ps_cb_composites', cbCallRequest(c, { standardizeComponents: standardize }), 'lavaan');

/** lavaan's equation-by-equation estimators (R/lavaan.R ps_cb_iv): model-implied IV (2SLS, LIML, Fuller) and James-Stein (JS, JSA), next to ML. */
/** Divisors of lavaan's IV estimators: N throughout (MIIVsem, Bollen et al. 2022) or lavaan's unbiased ones. */
export type IvDivisor = 'ml' | 'unbiased';
export type SarganAdjust = 'none' | 'holm' | 'bonferroni' | 'BH';
export interface IvOptions {
  divisor: IvDivisor;
  sarganAdjust: SarganAdjust;
}
export interface IvResult {
  n: number;
  divisor: IvDivisor;
  sarganAdjust: SarganAdjust;
  /** The free loadings and regressions: ML, 2SLS, LIML, Fuller, JS and JSA (est and SE; null where absent). */
  parameters: {
    lhs: string;
    op: '=~' | '~';
    rhs: string;
    ml: SamEstimate;
    tsls: SamEstimate;
    liml: SamEstimate;
    fuller: SamEstimate;
    js: SamEstimate;
    jsa: SamEstimate;
  }[];
  /** Each equation: its latent form (lhs on rhs), the observed form after substituting scaling indicators, its instruments, Sargan's test (2SLS; null for a just-identified equation). */
  equations: {
    lhs: string;
    rhs: string[];
    dv: string;
    regressors: string[];
    instruments: string[];
    sargan: number | null;
    sarganDf: number | null;
    sarganP: number | null;
    /** The p-value adjusted over the overidentified equations (null without an adjustment). */
    sarganPAdj: number | null;
  }[];
  /** Browne's residual-based test of the model for each estimator. */
  tests: Record<
    'tsls' | 'liml' | 'fuller' | 'js' | 'jsa',
    { chisq: number; df: number; p: number }
  >;
  warnings: string[];
  engine: REngineInfo;
}
const IV_DEFAULTS: IvOptions = { divisor: 'ml', sarganAdjust: 'none' };
export async function ivR(c: CbCall, o: IvOptions = IV_DEFAULTS): Promise<IvResult> {
  const r = await rCall<Record<string, any>>(
    'ps_cb_iv',
    cbCallRequest(c, { divisor: o.divisor, sarganAdjust: o.sarganAdjust }),
    'lavaan',
  );
  return {
    n: r.n,
    divisor: r.divisor === 'unbiased' ? 'unbiased' : 'ml',
    sarganAdjust:
      (['holm', 'bonferroni', 'BH'] as const).find((a) => a === r.sarganAdjust) ?? 'none',
    parameters: rList<Record<string, unknown>>(r.parameters).map((p) => ({
      lhs: String(p.lhs),
      op: p.op as '=~' | '~',
      rhs: String(p.rhs),
      ml: samEstimate(p.ml),
      tsls: samEstimate(p.tsls),
      liml: samEstimate(p.liml),
      fuller: samEstimate(p.fuller),
      js: samEstimate(p.js),
      jsa: samEstimate(p.jsa),
    })),
    equations: rList<Record<string, unknown>>(r.equations).map((e) => ({
      lhs: String(e.lhs),
      rhs: rList<string>(e.rhs).map(String),
      dv: String(e.dv),
      regressors: rList<string>(e.regressors).map(String),
      instruments: rList<string>(e.instruments).map(String),
      sargan: rNum(e.sargan),
      sarganDf: rNum(e.sarganDf),
      sarganP: rNum(e.sarganP),
      sarganPAdj: rNum(e.sarganPAdj),
    })),
    tests: r.tests,
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}
export const ivScriptR = (c: CbCall, o: IvOptions = IV_DEFAULTS) =>
  rScript(
    'ps_cb_iv',
    cbCallRequest(c, { divisor: o.divisor, sarganAdjust: o.sarganAdjust }),
    'lavaan',
  );
