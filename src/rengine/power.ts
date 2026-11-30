// Analytic power analysis (R/power.R, semPower): a priori, post hoc and compromise power for misfit given as an
// effect, the power to detect one parameter of the CB-SEM model on the canvas, and the RMSEA equivalence test
// (Yuan et al. 2016's T-size RMSEA and adjusted cutoffs, computed from the formulas); power for the RMSEA tests of
// close and not-close fit (MacCallum, Browne & Sugawara 1996; Hancock & Freeman 2001) and n_max (Hancock & Feng
// 2026), both from their formulas in base R.

import type { CbEstimator } from '../engine/cbsem';
import type { Dataset, MissingTreatment, ModelSpec } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rList } from './rjson';
import { cbRequest, type REngineInfo } from './lavaan';

export type PowerAnalysis =
  | 'apriori'
  | 'posthoc'
  | 'compromise'
  | 'parameter'
  | 'equivalence'
  | 'rmseafit'
  | 'nmax';
export type EffectMeasure = 'RMSEA' | 'F0' | 'Mc' | 'GFI' | 'AGFI';
/** A parameter of the model by its app names (constructs, indicators), lavaan's operator, and its value under H0. */
export interface PowerParam {
  lhs: string;
  op: '=~' | '~' | '~~';
  rhs: string;
  value: number;
}
/** What the bridge needs: the numbers of the chosen analysis (the model travels separately when it is fitted). */
export interface PowerInput {
  analysis: PowerAnalysis;
  alpha: number;
  measure?: EffectMeasure;
  effect?: number;
  df?: number;
  p?: number;
  power?: number;
  n?: number;
  abratio?: number;
  param?: PowerParam;
  type?: 'apriori' | 'posthoc';
  source?: 'model' | 'manual';
  chisq?: number;
  /** The RMSEA test of close fit (H0 RMSEA ≤ e0) or of not-close fit (H0 RMSEA ≥ e0), the RMSEA ea under the alternative. */
  test?: 'close' | 'notclose';
  e0?: number;
  ea?: number;
  /** n_max: the smallest standardized slope of interest and the bound on its predictor's collinearity with the covariates. */
  gamma?: number;
  rho?: number;
}
export interface PowerResult {
  analysis: PowerAnalysis;
  type?: 'apriori' | 'posthoc' | 'compromise';
  alpha?: number;
  beta?: number;
  power?: number;
  n?: number;
  df?: number;
  ncp?: number;
  chiCrit?: number;
  fmin?: number;
  rmsea?: number;
  mc?: number;
  gfi?: number;
  agfi?: number;
  abratio?: number;
  curve?: { n: number[]; power: number[] };
  /** A parameter: its estimate in the fitted model (the population value) and the sample's N. */
  estimate?: number;
  sampleN?: number;
  param?: PowerParam;
  /** The RMSEA equivalence test. */
  chisq?: number;
  rmseaT?: number;
  ncpT?: number;
  cutoffs?: number[];
  verdict?: 'excellent' | 'close' | 'fair' | 'mediocre' | 'poor';
  /** The RMSEA test of close or not-close fit: the two RMSEAs and their noncentralities at N. */
  test?: 'close' | 'notclose';
  e0?: number;
  ea?: number;
  ncp0?: number;
  ncpa?: number;
  /** n_max: the 1-df noncentrality for the power, the unrounded N, and n_max for each collinearity bound. */
  gamma?: number;
  rho?: number;
  lambda?: number;
  nExact?: number;
  grid?: { rho: number[]; n: number[] };
  warnings: string[];
  engine: REngineInfo & { desktop?: string };
}
/** The model on the canvas, for the analyses that fit it. */
export interface PowerModel {
  data: Dataset;
  spec: ModelSpec;
  missing: MissingTreatment;
  estimator: CbEstimator;
}

const fitsModel = (o: PowerInput) =>
  o.analysis === 'parameter' || (o.analysis === 'equivalence' && o.source === 'model');
export const powerRequest = (o: PowerInput, m: PowerModel | null) => {
  if (fitsModel(o) && !m)
    throw new Error('This power analysis needs the CB-SEM model on the canvas.');
  return {
    ...(fitsModel(o) && m ? cbRequest(m.data, m.spec, m.missing, m.estimator) : {}),
    power: o,
  };
};

const nums = (v: unknown): number[] => rList<unknown>(v).map(Number);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
/** The reply as the card reads it (R's single values and empty lists normalised). */
export function powerResult(r: Record<string, any>): PowerResult {
  const out: PowerResult = {
    analysis: r.analysis,
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
  for (const k of [
    'alpha',
    'beta',
    'power',
    'n',
    'df',
    'ncp',
    'chiCrit',
    'fmin',
    'rmsea',
    'mc',
    'gfi',
    'agfi',
    'abratio',
    'estimate',
    'sampleN',
    'chisq',
    'rmseaT',
    'ncpT',
    'e0',
    'ea',
    'ncp0',
    'ncpa',
    'gamma',
    'rho',
    'lambda',
    'nExact',
  ] as const) {
    const v = num(r[k]);
    if (v !== undefined) out[k] = v;
  }
  if (r.type) out.type = r.type;
  if (r.test) out.test = r.test;
  if (r.grid && !Array.isArray(r.grid)) out.grid = { rho: nums(r.grid.rho), n: nums(r.grid.n) };
  if (r.curve && !Array.isArray(r.curve))
    out.curve = { n: nums(r.curve.n), power: nums(r.curve.power) };
  if (r.param && !Array.isArray(r.param))
    out.param = {
      lhs: String(r.param.lhs),
      op: r.param.op,
      rhs: String(r.param.rhs),
      value: Number(r.param.value),
    };
  if (r.cutoffs) out.cutoffs = nums(r.cutoffs);
  if (r.verdict) out.verdict = r.verdict;
  return out;
}

export async function powerR(o: PowerInput, m: PowerModel | null): Promise<PowerResult> {
  return powerResult(await rCall<Record<string, any>>('ps_power', powerRequest(o, m), 'semPower'));
}
export const powerScriptR = (o: PowerInput, m: PowerModel | null) =>
  rScript('ps_power', powerRequest(o, m), 'semPower');
