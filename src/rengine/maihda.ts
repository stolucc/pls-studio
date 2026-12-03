// Intersectional MAIHDA (R/maihda.R, ps_maihda, lme4): people nested in strata, every combination of the categories of
// the chosen variables; a null random-intercept model and one with the variables' main effects, their between-stratum
// variances (VPC, PCV), each stratum's prediction split into its additive and interaction parts, and for a binary
// outcome the AUC (Evans, Leckie, Subramanian, Bell & Merlo 2024).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import type { REngineInfo } from './lavaan';
import { rColumns, rList } from './rjson';

export type MaihdaFamily = 'gaussian' | 'binomial';

export interface MaihdaInput {
  outcome: string;
  /** The variables crossed into strata (2–8). */
  strata: string[];
  family: MaihdaFamily;
}

/** An estimate with its 95% interval. */
export interface Interval {
  est: number;
  lo: number;
  hi: number;
}

export interface MaihdaFixed extends Interval {
  se: number;
  /** null for the intercept; otherwise the variable and its category's code (vs. the first category). */
  variable: string | null;
  level: string | null;
}

export interface MaihdaModel {
  fixed: MaihdaFixed[];
  /** The between-stratum variance with its Wald interval (on the log SD). */
  between: Interval;
  /** The within-stratum variance (continuous outcome); for a binary outcome it is π²/3. */
  within: Interval | null;
  vpc: number;
  /** Binary outcome: the area under the ROC curve of the predicted probabilities. */
  auc: number | null;
  logLik: number;
}

export interface MaihdaStratum {
  /** The category codes of the stratum, in the order of `strata`. */
  levels: string[];
  n: number;
  /** The observed mean (or proportion). */
  observed: number;
  /** The null model's prediction (the precision-weighted stratum mean), on the linear-predictor scale. */
  null: { total: number; lo: number; hi: number };
  /** The main-effects model: the additive part xb, the interaction part u (posterior SD uSd), their sum. */
  main: { xb: number; u: number; uSd: number; total: number; lo: number; hi: number };
}

export interface MaihdaResult {
  outcome: string;
  family: MaihdaFamily;
  strata: string[];
  n: number;
  nStrata: number;
  /** The number of strata of at least 100, 50, 30, 20, 10 people, and of fewer than 10. */
  sizes: { label: string; count: number }[];
  /** Proportional change in the between-stratum variance from the null to the main-effects model. */
  pcv: number;
  null: MaihdaModel;
  main: MaihdaModel;
  /** Each variable's category codes, in order (the first is the reference). */
  levels: string[][];
  strataRows: MaihdaStratum[];
  warnings: string[];
  engine: REngineInfo;
}

/** The request: the outcome's and the strata variables' data. */
export function maihdaRequest(data: Dataset, i: MaihdaInput) {
  if (data.moments && data.cols.length === 0)
    throw new Error('MAIHDA needs raw data; this dataset is a covariance matrix.');
  const names = [i.outcome, ...i.strata];
  for (const n of names)
    if (!data.names.includes(n)) throw new Error(`“${n}” is not a column of the dataset.`);
  return { ...i, data: rColumns(data, names) };
}

const interval = (v: Record<string, unknown>): Interval => ({
  est: Number(v.est),
  lo: Number(v.lo),
  hi: Number(v.hi),
});

const text = (v: unknown) => (typeof v === 'string' ? v : null);

function model(m: Record<string, any>): MaihdaModel {
  return {
    fixed: rList<Record<string, unknown>>(m.fixed).map((f) => ({
      ...interval(f),
      se: Number(f.se),
      variable: text(f.variable),
      level: text(f.level),
    })),
    between: interval(m.between),
    within: m.within ? interval(m.within) : null,
    vpc: Number(m.vpc),
    auc: typeof m.auc === 'number' ? m.auc : null,
    logLik: Number(m.logLik),
  };
}

/** The reply as the card reads it. */
export function maihdaResult(r: Record<string, any>): MaihdaResult {
  return {
    outcome: String(r.outcome),
    family: r.family === 'binomial' ? 'binomial' : 'gaussian',
    strata: rList<string>(r.strata),
    n: Number(r.n),
    nStrata: Number(r.nStrata),
    sizes: Object.entries(r.sizes as Record<string, number>).map(([label, count]) => ({
      label,
      count: Number(count),
    })),
    pcv: Number(r.pcv),
    null: model(r.null),
    main: model(r.main),
    levels: rList<unknown>(r.levels).map((l) => rList<unknown>(l).map(String)),
    strataRows: rList<Record<string, any>>(r.strataRows).map((s) => ({
      levels: rList<unknown>(s.levels).map(String),
      n: Number(s.n),
      observed: Number(s.observed),
      null: { total: Number(s.null.total), lo: Number(s.null.lo), hi: Number(s.null.hi) },
      main: {
        xb: Number(s.main.xb),
        u: Number(s.main.u),
        uSd: Number(s.main.uSd),
        total: Number(s.main.total),
        lo: Number(s.main.lo),
        hi: Number(s.main.hi),
      },
    })),
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

/** Run the MAIHDA in R. */
export async function maihdaR(data: Dataset, i: MaihdaInput): Promise<MaihdaResult> {
  return maihdaResult(
    await rCall<Record<string, any>>('ps_maihda', maihdaRequest(data, i), 'lme4'),
  );
}

/** The self-contained R script of the analysis. */
export const maihdaScriptR = (data: Dataset, i: MaihdaInput) =>
  rScript('ps_maihda', maihdaRequest(data, i), 'lme4');
