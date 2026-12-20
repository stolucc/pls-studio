// Validity checks (R/validity.R): common method bias (Harman's single-factor test with
// psych, Kock's full-collinearity VIFs in base R) and the content validity index (base R).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList } from './rjson';
import type { REngineInfo } from './lavaan';

/** `vars`: the columns of `data` analysed (data columns, the model's indicators, or the PLS construct scores). */
export interface CmbInput {
  type: 'harman' | 'vif';
  vars: string[];
  extraction: 'pca' | 'fa';
}
export interface CmbResult {
  type: CmbInput['type'];
  vars: string[];
  n: number;
  /** Harman: the single factor's share of the total variance, its sum of squared loadings, the eigenvalues of the correlation matrix (and each one's share), how many exceed 1, and the loadings on the single factor. */
  extraction?: CmbInput['extraction'];
  share?: number;
  ssLoadings?: number;
  eigenvalues?: number[];
  proportions?: number[];
  kaiser?: number;
  loadings?: { variable: string; loading: number }[];
  /** Full collinearity: each variable's VIF and R² on all the others. */
  rows?: { variable: string; vif: number; r2: number }[];
  maxVif?: number;
  warnings: string[];
  engine: REngineInfo;
}

/** One row per item, one column per expert (`raters`); `item`: an optional column naming the items; a rating at or above `threshold` is relevant. */
export interface CviInput {
  raters: string[];
  item: string;
  threshold: number;
}
export interface CviItem {
  item: string;
  n: number;
  agree: number;
  icvi: number;
  pc: number;
  kappa: number;
}
export interface CviResult {
  experts: string[];
  threshold: number;
  nItems: number;
  items: CviItem[];
  scviAve: number;
  scviUA: number;
  expertProportions: { expert: string; proportion: number; rated: number }[];
  warnings: string[];
  engine: REngineInfo;
}

/** The request: the named columns only (missing values as null) and the category names of text columns. */
function request(data: Dataset, kind: string, columns: string[], fields: object) {
  if (data.moments && data.cols.length === 0)
    throw new Error('This analysis needs raw data; the dataset is a covariance matrix.');
  const names = [...new Set(columns.filter(Boolean))];
  for (const n of names)
    if (!data.names.includes(n)) throw new Error(`“${n}” is not a column of the dataset.`);
  const categories = Object.fromEntries(
    names.filter((c) => data.categories?.[c]).map((c) => [c, data.categories![c]]),
  );
  return { kind, ...fields, categories, data: rColumns(data, names) };
}

const cmbPackage = (i: CmbInput) => (i.type === 'harman' ? ('psych' as const) : ('stats' as const));
export const cmbRequest = (d: Dataset, i: CmbInput) => request(d, 'cmb', i.vars, i);
export async function cmbR(d: Dataset, i: CmbInput): Promise<CmbResult> {
  const r = await rCall<Record<string, any>>('ps_cmb', cmbRequest(d, i), cmbPackage(i));
  return {
    ...r,
    vars: rList<string>(r.vars),
    ...(r.type === 'harman'
      ? {
          eigenvalues: rList<number>(r.eigenvalues),
          proportions: rList<number>(r.proportions),
          loadings: rList(r.loadings),
        }
      : { rows: rList(r.rows) }),
    warnings: rStrings(r.warnings),
  } as CmbResult;
}
export const cmbScriptR = (d: Dataset, i: CmbInput) =>
  rScript('ps_cmb', cmbRequest(d, i), cmbPackage(i));

export const cviRequest = (d: Dataset, i: CviInput) => request(d, 'cvi', [i.item, ...i.raters], i);
export async function cviR(d: Dataset, i: CviInput): Promise<CviResult> {
  const r = await rCall<Record<string, any>>('ps_cvi', cviRequest(d, i), 'stats');
  return {
    ...r,
    experts: rList<string>(r.experts),
    items: rList<CviItem>(r.items),
    expertProportions: rList(r.expertProportions),
    warnings: rStrings(r.warnings),
  } as CviResult;
}
export const cviScriptR = (d: Dataset, i: CviInput) => rScript('ps_cvi', cviRequest(d, i), 'stats');

/** The method-variance techniques: the correlational marker (Lindell & Whitney 2001), the CFA marker (Williams, Hartman & Cavazotte 2010), measured method factors (Williams & Anderson 1994) and the unmeasured latent method construct (Williams, Cote & Buckley 1989). `constructs`: the diagram's factors (the marker or the method constructs among them, except for the ULMC); `methodLoadings`: the ULMC's method loadings, one free loading per item or one for all; `methods`, `paths`: measured method factors, the method constructs and the diagram's paths among the substantive constructs (none: a CFA). */
export interface MethodVarianceInput {
  technique: 'marker' | 'cfamarker' | 'ulmc' | 'measured';
  constructs: { name: string; indicators: string[] }[];
  marker: string;
  methodLoadings: 'free' | 'equal';
  methods?: string[];
  paths?: { from: string; to: string }[];
}
export interface MethodVarianceFit {
  model: string;
  chisq: number | null;
  df: number | null;
  p: number | null;
  cfi: number | null;
  rmsea: number | null;
  converged: boolean;
}
export interface MethodVarianceResult {
  technique: MethodVarianceInput['technique'];
  marker?: string;
  n: number;
  /** Correlational marker: rS (the smallest positive correlation of the marker with a construct) and the marker's correlations. */
  rS?: number;
  markerCorrelations?: { construct: string; r: number }[];
  /** Each pair of substantive constructs: (marker) r and its p, the corrected rA, its t and p on N − 3 df; (CFA marker, ULMC) the construct correlation before and after the method factor. */
  pairs: {
    a: string;
    b: string;
    r?: number;
    p?: number;
    corrected: number | null;
    t?: number;
    pCorrected?: number;
    uncorrected?: number | null;
    /** Correlational marker: corrected for unreliability as well (Lindell & Whitney's Equation 6; no test). */
    disattenuated?: number | null;
  }[];
  /** Correlational marker: coefficient alpha of each construct's items, the construct rS comes from, rS disattenuated. */
  reliability?: { construct: string; alpha: number }[];
  rSConstruct?: string | null;
  rSDisattenuated?: number;
  /** Correlational marker, sensitivity (step 6): rS at upper points of its confidence interval (Equation 2) and every
   *  pair's corrected r and p with it, pairs in the order of `pairs`. */
  sensitivity?: { level: number; z: number; rS: number; corrected: number[]; p: number[] }[];
  fits?: MethodVarianceFit[];
  /** χ² differences: cmv (method factor against none), unequal (CFA marker: free against equal method loadings), bias (correlations held at their values without the method factor); measured method factors also within and across (a method factor's loadings equal within each construct, across all, against the model before; `method`: which factor) and relations (the substantive paths and covariances at 0). */
  tests?: {
    test: 'cmv' | 'unequal' | 'bias' | 'within' | 'across' | 'relations';
    chisq: number | null;
    df: number | null;
    p: number | null;
    method?: string;
  }[];
  /** Measured method factors: the method constructs and the loadings each keeps (free, equal within constructs, equal across). */
  methods?: string[];
  accepted?: { method: string; loadings: 'free' | 'within' | 'across' }[];
  unequal?: boolean;
  equal?: boolean;
  /** ULMC: a unique proper solution (`unique`: the start values agree on the correlations; `improper`: the best solution has a negative variance or similar). */
  identified?: boolean;
  unique?: boolean;
  improper?: boolean;
  /** CFA marker, Phase II (Williams, Hartman & Cavazotte 2010, Equations 1–3): each construct's total reliability
   *  from the Baseline Model and, substantive constructs only, its substantive and method reliability from the better
   *  method model and the method reliability as a percentage of the total. */
  cfaReliability?: {
    construct: string;
    total: number | null;
    substantive?: number | null;
    method?: number | null;
    percent?: number | null;
  }[];
  /** CFA marker, Phase III: Method-S models, the method loadings fixed at estimate + z SE (α = .05, .01), with every
   *  pair's correlation and its p, pairs in the order of `pairs`. */
  methodS?: {
    level: number;
    z: number;
    fit: MethodVarianceFit;
    corrected: (number | null)[];
    p: (number | null)[];
  }[];
  /** The standardised method loading of each substantive item (its square: the item's share of method variance). */
  methodLoadings?: { item: string; loading: number | null; method?: string }[];
  warnings: string[];
  engine: REngineInfo;
}

const mvPackage = (i: MethodVarianceInput) =>
  i.technique === 'marker' ? ('stats' as const) : ('lavaan' as const);
export const methodVarianceRequest = (d: Dataset, i: MethodVarianceInput) =>
  request(
    d,
    'methodvariance',
    i.constructs.flatMap((k) => k.indicators),
    i,
  );
export async function methodVarianceR(
  d: Dataset,
  i: MethodVarianceInput,
): Promise<MethodVarianceResult> {
  const r = await rCall<Record<string, any>>(
    'ps_method_variance',
    methodVarianceRequest(d, i),
    mvPackage(i),
  );
  return {
    ...r,
    pairs: rList(r.pairs),
    ...(r.markerCorrelations ? { markerCorrelations: rList(r.markerCorrelations) } : {}),
    ...(r.fits ? { fits: rList(r.fits) } : {}),
    ...(r.tests ? { tests: rList(r.tests) } : {}),
    ...(r.methods ? { methods: rStrings(r.methods) } : {}),
    ...(r.accepted ? { accepted: rList(r.accepted) } : {}),
    ...(r.methodLoadings ? { methodLoadings: rList(r.methodLoadings) } : {}),
    ...(r.reliability ? { reliability: rList(r.reliability) } : {}),
    ...(r.sensitivity
      ? {
          sensitivity: rList<Record<string, any>>(r.sensitivity).map((x) => ({
            ...x,
            corrected: rList(x.corrected),
            p: rList(x.p),
          })),
        }
      : {}),
    ...(r.cfaReliability ? { cfaReliability: rList(r.cfaReliability) } : {}),
    ...(r.methodS
      ? {
          methodS: rList<Record<string, any>>(r.methodS).map((x) => ({
            ...x,
            corrected: rList(x.corrected),
            p: rList(x.p),
          })),
        }
      : {}),
    warnings: rStrings(r.warnings),
  } as MethodVarianceResult;
}
export const methodVarianceScriptR = (d: Dataset, i: MethodVarianceInput) =>
  rScript('ps_method_variance', methodVarianceRequest(d, i), mvPackage(i));

/** CFA models of a multitrait-multimethod matrix: correlated traits, correlated uniqueness, correlated or uncorrelated methods, CT-C(M−1) (Brown 2015, ch. 6; Eid 2000). Every indicator belongs to one trait and one method; `reference`: the method without a factor in CT-C(M−1); `methodLoadings`: its method loadings free or fixed at 1. */
export interface MtmmInput {
  traits: { name: string; indicators: string[] }[];
  methods: { name: string; indicators: string[] }[];
  reference: string;
  methodLoadings: 'free' | 'fixed';
  /** Indicators whose residual variance is held at 0 in every model (an improper negative one; Byrne 2012, ch. 10). */
  zeroResiduals?: string[];
  /** The fit as LISREL reports it (no means, Bentler's SRMR) or as Mplus (means estimated, Mplus's SRMR). */
  fitAs?: 'lisrel' | 'mplus';
}
/** NTCM and PCTCM: Widaman's (1985) no traits and perfectly correlated traits, both with correlated methods. */
export type MtmmModelId = 'CT' | 'CTCU' | 'CTCM' | 'CTUM' | 'CTCM1' | 'NTCM' | 'PCTCM';
/** Widaman's comparison of the correlated traits/correlated methods model with a nested one: convergent validity
 *  (no traits), discriminant validity of the traits (perfectly correlated) and of the methods (uncorrelated). */
export interface MtmmComparison {
  kind: 'convergent' | 'traits' | 'methods';
  chisq?: number;
  df?: number;
  cfi?: number;
  p?: number;
}
export interface MtmmModel {
  id: MtmmModelId;
  model: string;
  /** Not identified: more parameters than moments (no fit reported). */
  identified: boolean;
  converged: boolean;
  /** Converged and proper (no negative variance, no correlation beyond ±1). */
  proper: boolean;
  chisq?: number;
  df?: number;
  p?: number;
  cfi?: number;
  tli?: number;
  rmsea?: number;
  rmsea_lo?: number;
  rmsea_hi?: number;
  srmr?: number;
  aic?: number;
  bic?: number;
  /** χ² + npar (1 + ln N), as LISREL computes it (Eid 2000). */
  caic?: number;
  traits?: { a: string; b: string; r: number }[];
  methods?: { a: string; b: string; r: number }[];
  /** Standardised loadings and the shares of variance from the trait, the method factor (0 without one) and error. */
  indicators?: {
    item: string;
    trait: string;
    method: string;
    trait_loading: number | null;
    method_loading: number | null;
    trait_share: number;
    method_share: number;
    error_share: number;
  }[];
  /** Correlated uniqueness: residual covariances over the model-implied indicator variances (as LISREL reports them). */
  uniqueness?: { a: string; b: string; r: number }[];
}
export interface MtmmResult {
  n: number;
  reference: string;
  fixed: boolean;
  models: MtmmModel[];
  comparisons: MtmmComparison[];
  zeroResiduals: string[];
  fitAs: 'lisrel' | 'mplus';
  warnings: string[];
  engine: REngineInfo;
}

export const mtmmRequest = (d: Dataset, i: MtmmInput) =>
  request(
    d,
    'mtmm',
    i.traits.flatMap((k) => k.indicators),
    i,
  );
export async function mtmmR(d: Dataset, i: MtmmInput): Promise<MtmmResult> {
  const r = await rCall<Record<string, any>>('ps_mtmm', mtmmRequest(d, i), 'lavaan');
  return {
    ...r,
    models: rList<Record<string, any>>(r.models).map((m) => ({
      ...m,
      traits: rList(m.traits),
      methods: rList(m.methods),
      indicators: rList(m.indicators),
      uniqueness: rList(m.uniqueness),
    })),
    comparisons: rList<MtmmComparison>(r.comparisons),
    zeroResiduals: rStrings(r.zeroResiduals),
    warnings: rStrings(r.warnings),
  } as MtmmResult;
}
export const mtmmScriptR = (d: Dataset, i: MtmmInput) =>
  rScript('ps_mtmm', mtmmRequest(d, i), 'lavaan');
