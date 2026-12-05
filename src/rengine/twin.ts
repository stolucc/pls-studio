// Classical twin models (R/twin.R, ps_twin, base R): the Cholesky ACE or ADE decomposition of one to four traits
// measured in both members of MZ and DZ pairs, by full-information maximum likelihood, with the nested models
// (AE, CE, E) and likelihood-based (profile) intervals of the standardised components and of the genetic and
// environmental correlations, as OpenMx's mxCI.

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import type { REngineInfo } from './lavaan';
import { rColumns, rList } from './rjson';

export interface TwinTrait {
  name: string;
  twin1: string;
  twin2: string;
}

export interface TwinInput {
  traits: TwinTrait[];
  zygosity: string;
  /** Codes of the zygosity column that mark MZ pairs, and DZ pairs (other pairs are left out). */
  mz: number[];
  dz: number[];
  model: 'ACE' | 'ADE';
  /** Pair-level covariates regressing the means (e.g. age). */
  covariates: string[];
  level: number;
  /** Profile-likelihood intervals (slower: two constrained fits per quantity). */
  intervals: boolean;
}

export interface TwinFit {
  model: string;
  logLik: number;
  npar: number;
  aic: number;
  bic: number;
  converged: boolean;
  gradient: number;
  /** Likelihood-ratio test against the full model (absent for the full model). */
  chisq: number | null;
  df: number | null;
  p: number | null;
}

export type TwinComponent = 'A' | 'C' | 'D' | 'E';

export interface TwinEstimate {
  /** proportion: the component's share of a trait's variance; correlation: between two traits' components. */
  kind: 'proportion' | 'correlation';
  component: TwinComponent;
  traits: [string, string];
  /** null where undefined (a correlation of a component that explains none of a trait's variance). */
  est: number | null;
  lower: number | null;
  upper: number | null;
}

export interface TwinResult {
  n: { mz: number; dz: number };
  traits: string[];
  covariates: string[];
  model: TwinInput['model'];
  level: number;
  intervals: boolean;
  fits: TwinFit[];
  twinCorrelations: { trait: string; mz: number | null; dz: number | null }[];
  /** The full model's variance components (traits x traits). */
  components: Partial<Record<TwinComponent, number[][]>>;
  means: number[];
  beta: { covariate: string; weights: number[] }[];
  estimates: TwinEstimate[];
  warnings: string[];
  engine: REngineInfo;
}

/** The request: the pairs' data and the model. */
export function twinRequest(data: Dataset, i: TwinInput) {
  if (data.moments && data.cols.length === 0)
    throw new Error('Twin models need raw data; this dataset is a covariance matrix.');
  const cols = [i.zygosity, ...i.covariates, ...i.traits.flatMap((t) => [t.twin1, t.twin2])];
  for (const n of cols)
    if (!data.names.includes(n)) throw new Error(`“${n}” is not a column of the dataset.`);
  return {
    traits: i.traits,
    zygosity: i.zygosity,
    mz: i.mz,
    dz: i.dz,
    model: i.model,
    covariates: i.covariates,
    level: i.level,
    intervals: i.intervals,
    data: rColumns(data, [...new Set(cols)]),
  };
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const strings = (v: unknown) => rList<unknown>(v).map(String);
const numbers = (v: unknown) => rList<unknown>(v).map(Number);

/** The reply as the card reads it. */
export function twinResult(r: Record<string, any>): TwinResult {
  const components: TwinResult['components'] = {};
  for (const k of ['A', 'C', 'D', 'E'] as const)
    if (r.components?.[k]) components[k] = rList<unknown>(r.components[k]).map(numbers);
  return {
    n: { mz: Number(r.n.mz), dz: Number(r.n.dz) },
    traits: strings(r.traits),
    covariates: strings(r.covariates),
    model: r.model === 'ADE' ? 'ADE' : 'ACE',
    level: Number(r.level),
    intervals: r.intervals === true,
    fits: rList<Record<string, unknown>>(r.fits).map((f) => ({
      model: String(f.model),
      logLik: Number(f.logLik),
      npar: Number(f.npar),
      aic: Number(f.aic),
      bic: Number(f.bic),
      converged: f.converged === true,
      gradient: Number(f.gradient),
      chisq: num(f.chisq),
      df: num(f.df),
      p: num(f.p),
    })),
    twinCorrelations: rList<Record<string, unknown>>(r.twinCorrelations).map((t) => ({
      trait: String(t.trait),
      mz: num(t.mz),
      dz: num(t.dz),
    })),
    components,
    means: numbers(r.means),
    beta: rList<Record<string, unknown>>(r.beta).map((b) => ({
      covariate: String(b.covariate),
      weights: numbers(b.weights),
    })),
    estimates: rList<Record<string, unknown>>(r.estimates).map((e) => {
      const t = strings(e.traits);
      return {
        kind: e.kind === 'correlation' ? 'correlation' : 'proportion',
        component: String(e.component) as TwinComponent,
        traits: [t[0], t[1] ?? t[0]],
        est: num(e.est),
        lower: num(e.lower),
        upper: num(e.upper),
      };
    }),
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

/** Fit the twin models in R. */
export async function twinR(data: Dataset, i: TwinInput): Promise<TwinResult> {
  return twinResult(await rCall<Record<string, any>>('ps_twin', twinRequest(data, i), 'stats'));
}

/** The self-contained R script of the analysis. */
export const twinScriptR = (data: Dataset, i: TwinInput) =>
  rScript('ps_twin', twinRequest(data, i), 'stats');
