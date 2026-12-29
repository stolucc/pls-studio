// Necessary condition analysis (R/nca.R), computed as the NCA package does.

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList, rNum } from './rjson';
import type { REngineInfo } from './lavaan';

/** A bottleneck cell: X needed in the table's X unit, or NCA's NN (not necessary) or NA (not reachable). */
export type NcaCell = number | 'NN' | 'NA' | null;
/** The bottleneck table's units (NCA's bottleneck.x and bottleneck.y). */
export type NcaUnit = 'percentage.range' | 'percentage.max' | 'actual' | 'percentile';
export const NCA_UNITS = ['percentage.range', 'percentage.max', 'actual', 'percentile'] as const;
/** The ceiling lines (NCA's ceilings): CE-FDH, CR-FDH and C-LP. */
export type NcaCeiling = 'ce_fdh' | 'cr_fdh' | 'c_lp';
export const NCA_CEILINGS = ['ce_fdh', 'cr_fdh', 'c_lp'] as const;

export interface NcaCondition {
  x: string;
  n: number;
  /** The scope (theoretical when given, else empirical): x min, x max, y min, y max. */
  scope: [number, number, number, number];
  /** The data's own minima and maxima (absent in results from before the theoretical scope). */
  empiricalScope?: [number, number, number, number];
  ceFdh: number;
  crFdh: number;
  /** C-LP effect size (absent in results from before C-LP). */
  cLp?: number;
  intercept: number | null;
  slope: number | null;
  lpIntercept?: number | null;
  lpSlope?: number | null;
  accuracy: number | null;
  p: { ce_fdh: number; cr_fdh: number; c_lp?: number } | null;
  peers: { x: number[]; y: number[] };
  points: { x: number[]; y: number[] };
  /**
   * X needed at each Y level (y: the level in the Y unit). Results from before the bottleneck units: percentages
   * of the range, null not reachable, 0 or less not necessary.
   */
  bottleneck: {
    y: number;
    ceFdh: NcaCell;
    crFdh: NcaCell;
    cLp?: NcaCell;
    /** With X as percentiles: the number of cases below the X needed, per ceiling. */
    cases?: { ce_fdh?: number; cr_fdh?: number; c_lp?: number };
  }[];
  /** Robustness checks; absent when not requested. */
  robustness?: NcaRobustness;
}

/** A potential outlier (NCA's nca_outliers, one case at a time). */
export interface NcaOutlier {
  /** Row number in the data (1-based); of a pair, the case that matters more on its own. */
  case: number;
  /** A pair of cases removed together (nca_outliers with k = 2): both row numbers. */
  cases?: number[];
  /** Effect size without this case; null when the ceiling is undefined. */
  d: number | null;
  change: number;
  /** Change as a percentage of the effect size with all cases; null: infinite. */
  percent: number | null;
  /** The case is a corner point of the ceiling. */
  ceiling: boolean;
  /** Removing the case changes the scope. */
  scope: boolean;
}

/** Effect sizes and p-values of the ceilings with one case (or a pair) removed. */
export interface NcaWithout {
  case: number;
  /** A pair removed together: both row numbers. */
  cases?: number[];
  n: number;
  ceFdh: number | null;
  crFdh: number | null;
  cLp?: number | null;
  p: { ce_fdh: number; cr_fdh: number; c_lp?: number } | null;
}

/** Potential outliers per ceiling, and the analysis without the most influential one of each. */
export interface NcaRobustness {
  outliers: { ceFdh: NcaOutlier[]; crFdh: NcaOutlier[]; cLp?: NcaOutlier[] };
  /** Entries beyond the 25 shown (pairs only, as nca_outliers). */
  hidden?: { ceFdh: number; crFdh: number; cLp: number };
  without: NcaWithout[];
}
export interface NcaResult {
  y: string;
  permutations: number;
  conditions: NcaCondition[];
  /** The bottleneck table's units (absent in results from before them: percentages of the range). */
  bottleneckX?: NcaUnit;
  bottleneckY?: NcaUnit;
  /** A theoretical scope was given. */
  theoretical?: boolean;
  /** Data rows left out. */
  excluded?: number[];
  /** The potential outliers include pairs of cases (k = 2), condensed as Dul (2027) or not. */
  outlierPairs?: boolean;
  condensed?: boolean;
  warnings: string[];
  engine: REngineInfo;
}

/**
 * NCA's bottleneck notation: NN (not necessary: X may be at its minimum), NA (not reachable), else the X needed, to
 * 3 decimals in actual values and 1 in percentages, as NCA prints it. `unit` absent: a result from before the units,
 * whose cells are percentages of the range (null not reachable, 0 or less not necessary).
 */
export const bottleneckText = (v: NcaCell | undefined, unit?: NcaUnit) => {
  if (v === 'NN' || v === 'NA') return v;
  if (v === null || v === undefined) return 'NA';
  if (!unit) {
    if (v <= 1e-9) return 'NN';
    if (v > 100 + 1e-9) return 'NA';
    return v.toFixed(1);
  }
  const digits = unit === 'actual' ? 3 : 1;
  return printfFixed(Math.abs(v) < 0.1 ** digits ? 0 : v, digits);
};

/**
 * A number to `digits` decimals as R's sprintf (C's printf) writes it: like toFixed, except that a value exactly
 * halfway (31.25 to one decimal) goes to the even digit (31.2), where toFixed goes up (31.3).
 */
export function printfFixed(v: number, digits: number) {
  // (toFixed with many digits gives the double's exact decimal expansion)
  const exact = Math.abs(v).toFixed(Math.min(100, digits + 60));
  const [whole, frac = ''] = exact.split('.');
  if (!/^50*$/.test(frac.slice(digits))) return v.toFixed(digits);
  const kept = digits ? `${whole}.${frac.slice(0, digits)}` : whole;
  const last = Number((whole + frac.slice(0, digits)).slice(-1));
  if (last % 2 === 1) return v.toFixed(digits);
  return v < 0 ? `-${kept}` : kept;
}

/** The options beyond the ceilings' data: NCA's scope, bottleneck units and steps, and rows to leave out. */
export interface NcaExtra {
  /** Theoretical scope: x min, x max, y min, y max; absent: empirical. */
  scope?: [number, number, number, number] | null;
  bottleneckX?: NcaUnit;
  bottleneckY?: NcaUnit;
  /** A number of equal steps, or two or more Y levels (in Y's unit). */
  steps?: number | number[];
  /** Data rows (1-based) to leave out. */
  exclude?: number[];
  /** Potential outliers also in pairs (nca_outliers with k = 2), and whether to condense that list. */
  outlierPairs?: boolean;
  condensed?: boolean;
}

export function ncaRequest(
  data: Dataset,
  x: string[],
  y: string,
  permutations: number,
  outliers = false,
  extra: NcaExtra = {},
) {
  if (data.moments && data.cols.length === 0)
    throw new Error('NCA needs raw data; this dataset is a covariance matrix.');
  return {
    x,
    y,
    permutations,
    outliers,
    scope: extra.scope ?? null,
    bottleneckX: extra.bottleneckX ?? 'percentage.range',
    bottleneckY: extra.bottleneckY ?? 'percentage.range',
    steps: extra.steps ?? 10,
    exclude: extra.exclude ?? [],
    outlierPairs: extra.outlierPairs === true,
    condensed: extra.condensed !== false,
    data: rColumns(data, [...x, y]),
  };
}

const cellOf = (v: unknown): NcaCell => (v === 'NN' || v === 'NA' ? v : rNum(v));

function parseOutliers(raw: unknown): NcaOutlier[] {
  return rList<any>(raw).map((o) => ({
    case: o.case,
    ...(o.cases ? { cases: rList<number>(o.cases) } : {}),
    d: rNum(o.d),
    change: o.change,
    percent: rNum(o.percent),
    ceiling: o.ceiling === true,
    scope: o.scope === true,
  }));
}

function parseRobustness(raw: any): NcaRobustness | undefined {
  if (!raw) return undefined;
  return {
    outliers: {
      ceFdh: parseOutliers(raw.outliers?.ceFdh),
      crFdh: parseOutliers(raw.outliers?.crFdh),
      cLp: parseOutliers(raw.outliers?.cLp),
    },
    ...(raw.hidden
      ? {
          hidden: {
            ceFdh: raw.hidden.ceFdh ?? 0,
            crFdh: raw.hidden.crFdh ?? 0,
            cLp: raw.hidden.cLp ?? 0,
          },
        }
      : {}),
    without: rList<any>(raw.without).map((w) => ({
      case: w.case,
      ...(w.cases ? { cases: rList<number>(w.cases) } : {}),
      n: w.n,
      ceFdh: rNum(w.ceFdh),
      crFdh: rNum(w.crFdh),
      cLp: rNum(w.cLp),
      p: w.p ?? null,
    })),
  };
}

/** Run NCA in R; `outliers` adds the robustness checks (potential outliers and their influence). */
export async function ncaR(
  data: Dataset,
  x: string[],
  y: string,
  permutations: number,
  outliers = false,
  extra: NcaExtra = {},
): Promise<NcaResult> {
  const req = ncaRequest(data, x, y, permutations, outliers, extra);
  const raw = await rCall<Record<string, any>>('ps_nca', req, 'nca');
  return {
    y: raw.y,
    permutations: raw.permutations,
    warnings: rStrings(raw.warnings),
    engine: raw.engine,
    bottleneckX: raw.bottleneckX,
    bottleneckY: raw.bottleneckY,
    theoretical: raw.theoretical === true,
    excluded: rList<number>(raw.excluded),
    outlierPairs: raw.outlierPairs === true,
    condensed: raw.condensed === true,
    conditions: rList<any>(raw.conditions).map((c) => ({
      ...c,
      scope: rList<number>(c.scope),
      empiricalScope: rList<number>(c.empiricalScope),
      intercept: rNum(c.intercept),
      slope: rNum(c.slope),
      lpIntercept: rNum(c.lpIntercept),
      lpSlope: rNum(c.lpSlope),
      accuracy: rNum(c.accuracy),
      p: c.p ?? null,
      peers: { x: rList<number>(c.peers?.x), y: rList<number>(c.peers?.y) },
      points: { x: rList<number>(c.points?.x), y: rList<number>(c.points?.y) },
      bottleneck: rList<any>(c.bottleneck).map((b) => ({
        y: b.y,
        ceFdh: cellOf(b.ceFdh),
        crFdh: cellOf(b.crFdh),
        cLp: cellOf(b.cLp),
        ...(b.cases ? { cases: b.cases } : {}),
      })),
      robustness: parseRobustness(c.robustness),
    })),
  };
}
/** The self-contained R script of an NCA run. */
export function ncaScriptR(
  data: Dataset,
  x: string[],
  y: string,
  permutations: number,
  outliers = false,
  extra: NcaExtra = {},
) {
  return rScript('ps_nca', ncaRequest(data, x, y, permutations, outliers, extra), 'nca');
}
