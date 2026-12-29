// NCA's power analysis (R/nca.R, ps_nca_power), computed as the NCA package's nca_power (Dul 2027): the share
// of random samples from a population with a given necessity effect in which NCA's permutation test is significant.

import { rCall, rScript, rStrings } from './bridge';
import { rList, rNum } from './rjson';
import type { REngineInfo } from './lavaan';
import type { NcaCeiling } from './nca';

export interface NcaPowerRequest {
  /** Sample sizes (3–5000). */
  n: number[];
  /** Effect sizes of the population (between 0 and 1). */
  effect: number[];
  /** Slopes of the population's ceiling line (above 0). */
  slope: number[];
  ceilings: NcaCeiling[];
  /** The test is significant when p ≤ threshold. */
  threshold: number;
  /** Random samples per combination (NCA's rep). */
  replications: number;
  /** Permutations of each sample's test (NCA's test.rep). */
  permutations: number;
  /** set.seed() first: the same power as nca_power after set.seed(seed). */
  seed: number | null;
}

export interface NcaPowerRow {
  n: number;
  effect: number;
  slope: number;
  /** The ceiling line's intercept that gives the effect size with this slope. */
  intercept: number | null;
  ceiling: NcaCeiling;
  power: number;
}

export interface NcaPowerResult {
  replications: number;
  permutations: number;
  threshold: number;
  seed: number | null;
  rows: NcaPowerRow[];
  warnings: string[];
  engine?: REngineInfo;
}

export function ncaPowerRequest(q: NcaPowerRequest) {
  return {
    n: q.n,
    effect: q.effect,
    slope: q.slope,
    ceilings: q.ceilings,
    threshold: q.threshold,
    replications: q.replications,
    permutations: q.permutations,
    seed: q.seed,
  };
}

/** Run the power analysis in R. */
export async function ncaPowerR(q: NcaPowerRequest): Promise<NcaPowerResult> {
  const raw = await rCall<Record<string, any>>('ps_nca_power', ncaPowerRequest(q), 'nca');
  return {
    replications: raw.replications,
    permutations: raw.permutations,
    threshold: raw.threshold,
    seed: rNum(raw.seed),
    rows: rList<any>(raw.rows).map((r) => ({
      n: r.n,
      effect: r.effect,
      slope: r.slope,
      intercept: rNum(r.intercept),
      ceiling: r.ceiling,
      power: r.power,
    })),
    warnings: rStrings(raw.warnings),
    engine: raw.engine,
  };
}

/** The self-contained R script of a power analysis. */
export function ncaPowerScriptR(q: NcaPowerRequest) {
  return rScript('ps_nca_power', ncaPowerRequest(q), 'nca');
}
