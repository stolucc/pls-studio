// NCA's difference test of two effect sizes (R/nca.R, ps_nca_difference), computed as the NCA package's
// nca_difference (Dul 2027): two conditions in one sample (contrast), two independent groups, or two
// measurements of the same cases (paired).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList, rNum } from './rjson';
import type { REngineInfo } from './lavaan';
import type { NcaCeiling } from './nca';

export type NcaDifferenceType = 'contrast' | 'independent' | 'paired';
export const NCA_DIFFERENCE_TYPES = ['contrast', 'independent', 'paired'] as const;

/** The common scope of both sides: pooled empirical, each variable min-max normalised, or theoretical. */
export type NcaDifferenceScope = 'pooled' | 'normalized' | [number, number, number, number];

export interface NcaDifferenceRequest {
  type: NcaDifferenceType;
  /** contrast: the two conditions and the outcome; independent: the condition, outcome and group column;
   *  paired: the condition and outcome at the first (x1, y1) and second (x2, y2) measurement. */
  x1: string;
  x2?: string;
  y1: string;
  y2?: string;
  group?: string;
  /** The two values of the group column to compare (independent). */
  levels?: [number, number];
  ceilings: NcaCeiling[];
  scope: NcaDifferenceScope;
  permutations: number;
  /** set.seed() before the test: the same p-values as NCA's nca_difference after set.seed(seed). */
  seed: number | null;
  /** Permutation seeds as NCA 5.1 (from 1 … 10⁹) or as NCA 5.0 (from 1 … 2¹⁵, the version of Dul 2027's output). */
  seeds?: NcaDifferenceSeeds;
}

export type NcaDifferenceSeeds = 'nca5.1' | 'nca5.0';

export interface NcaDifferenceRow {
  ceiling: NcaCeiling;
  d1: number | null;
  d2: number | null;
  /** d2 − d1 */
  difference: number | null;
  p: number | null;
}

export interface NcaDifferenceResult {
  type: NcaDifferenceType;
  n1: number;
  n2: number;
  scope: [number, number, number, number];
  permutations: number;
  seed: number | null;
  seeds: NcaDifferenceSeeds;
  ceilings: NcaDifferenceRow[];
  warnings: string[];
  engine?: REngineInfo;
}

function columnsOf(q: NcaDifferenceRequest): string[] {
  if (q.type === 'contrast') return [q.x1, q.x2 ?? '', q.y1];
  if (q.type === 'independent') return [q.x1, q.y1, q.group ?? ''];
  return [q.x1, q.y1, q.x2 ?? '', q.y2 ?? ''];
}

export function ncaDifferenceRequest(data: Dataset, q: NcaDifferenceRequest) {
  if (data.moments && data.cols.length === 0)
    throw new Error('NCA needs raw data; this dataset is a covariance matrix.');
  return {
    type: q.type,
    x1: q.x1,
    x2: q.x2 ?? null,
    y1: q.y1,
    y2: q.y2 ?? null,
    group: q.group ?? null,
    levels: q.levels ?? null,
    ceilings: q.ceilings,
    scope: q.scope,
    permutations: q.permutations,
    seed: q.seed,
    seeds: q.seeds ?? 'nca5.1',
    data: rColumns(data, columnsOf(q)),
  };
}

/** Run the difference test in R. */
export async function ncaDifferenceR(
  data: Dataset,
  q: NcaDifferenceRequest,
): Promise<NcaDifferenceResult> {
  const raw = await rCall<Record<string, any>>(
    'ps_nca_difference',
    ncaDifferenceRequest(data, q),
    'nca',
  );
  return {
    type: raw.type,
    n1: raw.n1,
    n2: raw.n2,
    scope: rList<number>(raw.scope) as [number, number, number, number],
    permutations: raw.permutations,
    seed: rNum(raw.seed),
    seeds: raw.seeds === 'nca5.0' ? 'nca5.0' : 'nca5.1',
    ceilings: rList<any>(raw.ceilings).map((c) => ({
      ceiling: c.ceiling,
      d1: rNum(c.d1),
      d2: rNum(c.d2),
      difference: rNum(c.difference),
      p: rNum(c.p),
    })),
    warnings: rStrings(raw.warnings),
    engine: raw.engine,
  };
}

/** The self-contained R script of a difference test. */
export function ncaDifferenceScriptR(data: Dataset, q: NcaDifferenceRequest) {
  return rScript('ps_nca_difference', ncaDifferenceRequest(data, q), 'nca');
}
