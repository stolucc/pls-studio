// Two-level CFA by Muthén's (1994) MUML estimator (R/muml.R, ps_muml; Mplus ESTIMATOR = MUML, Byrne 2012, ch. 12):
// the pooled within-cluster and the between-cluster covariance matrices fitted together, the fit reported as
// Mplus reports it.

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList } from './rjson';
import type { REngineInfo } from './lavaan';

export interface MumlInput {
  factors: { name: string; indicators: string[] }[];
  cluster: string;
  /** Between clusters: the factors (each indicator on its between factor) or saturated. */
  between: 'factors' | 'saturated';
  /** An indicator's between-level factor when it is not the first factor that lists it. */
  betweenOf: Record<string, string>;
}
export interface MumlFit {
  chisq: number;
  df: number;
  pvalue: number;
  cfi: number;
  tli: number;
  rmsea: number;
  rmsea_lo: number;
  rmsea_hi: number;
  /** Probability RMSEA <= .05. */
  rmsea_close: number;
  srmr_within: number;
  srmr_between: number;
  baseline_chisq: number;
  baseline_df: number;
  npar: number;
}
export interface MumlEstimate {
  level: 'within' | 'between';
  kind: 'loading' | 'residual' | 'variance' | 'covariance';
  lhs: string;
  rhs: string;
  est: number | null;
  se: number | null;
  z: number | null;
  p: number | null;
  std: number | null;
}
export interface MumlResult {
  n: number;
  clusters: number;
  /** Muthén's c, the quasi-average cluster size. */
  c: number;
  icc: { item: string; icc: number }[];
  fit: MumlFit;
  estimates: MumlEstimate[];
  saturated: boolean;
  warnings: string[];
  engine: REngineInfo;
}

export function mumlRequest(data: Dataset, i: MumlInput) {
  if (data.moments && data.cols.length === 0)
    throw new Error('A two-level CFA needs raw data; the dataset is a covariance matrix.');
  const names = [...new Set([...i.factors.flatMap((f) => f.indicators), i.cluster])];
  for (const n of names)
    if (!data.names.includes(n)) throw new Error(`“${n}” is not a column of the dataset.`);
  return { kind: 'muml', ...i, categories: {}, data: rColumns(data, names) };
}

export async function mumlR(data: Dataset, i: MumlInput): Promise<MumlResult> {
  const r = await rCall<Record<string, any>>('ps_muml', mumlRequest(data, i), 'lavaan');
  return {
    n: r.n,
    clusters: r.clusters,
    c: r.c,
    icc: rList(r.icc),
    fit: r.fit,
    estimates: rList<Record<string, any>>(r.estimates).map((e) => ({
      level: e.level,
      kind: e.kind,
      lhs: e.lhs,
      rhs: e.rhs,
      est: e.est ?? null,
      se: e.se ?? null,
      z: e.z ?? null,
      p: e.p ?? null,
      std: e.std ?? null,
    })),
    saturated: !!r.saturated,
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

export const mumlScriptR = (data: Dataset, i: MumlInput) =>
  rScript('ps_muml', mumlRequest(data, i), 'lavaan');
