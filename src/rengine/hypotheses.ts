// Informative hypotheses on the labelled parameters of the CB-SEM model on the canvas (R/hypotheses.R): GORICA
// values and weights (restriktor::goric) and approximate adjusted fractional Bayes factors (bain::bain).

import { rCall, rScript, rStrings, type RPackage } from './bridge';
import { rList, rNum } from './rjson';
import { cbCallRequest, type CbCall } from './cbExtras';
import type { REngineInfo } from './lavaan';
import { constraintText, parseHypotheses } from '../model/hypothesis';
import type { Dataset } from '../engine/types';
import { testRequest } from './tests';

export type HypMethod = 'gorica' | 'bain' | 'both';
export type HypComparison = 'complement' | 'unconstrained' | 'none';
export interface HypRequest {
  text: string;
  method: HypMethod;
  comparison: HypComparison;
  standardized: boolean;
  fraction: number;
  seed: number;
}

export interface GoricaResult {
  models: string[];
  loglik: number[];
  penalty: number[];
  gorica: number[];
  weights: number[];
  ratio: (number | null)[][];
  comparison: HypComparison;
  /** 'goric' (the likelihood of an lm fit) or 'gorica' (the estimates' normal approximation); absent: gorica. */
  type?: 'goric' | 'gorica';
}
export interface BainResult {
  rows: string[];
  fit: (number | null)[];
  com: (number | null)[];
  bfu: (number | null)[];
  bfc: (number | null)[];
  pmpa: (number | null)[];
  pmpb: (number | null)[];
  pmpc: (number | null)[];
  matrix: (number | null)[][];
  fraction: number;
}
export interface HypResult {
  /** Each hypothesis as sent to R (its constraints joined by &). */
  hypotheses: string[];
  /** The labelled parameters the hypotheses name: estimates (standardised when asked) and standard errors. */
  estimates: { label: string; what: string; est: number | null; se: number | null }[];
  standardized: boolean;
  n: number;
  /** Group means: the residual SD of the means model. */
  sigma?: number;
  gorica: GoricaResult | null;
  bain: BainResult | null;
  warnings: string[];
  engine: REngineInfo;
}

/** The package set a method needs (bridge.ts R_PACKAGES). */
export const hypPackage = (m: HypMethod): RPackage => {
  if (m === 'gorica') return 'restriktor';
  if (m === 'bain') return 'bain';
  return 'informative';
};

/** The request's hypotheses: each its constraints, printed from the parsed text (throws on invalid text). */
const hypField = (o: HypRequest) => ({
  hypotheses: parseHypotheses(o.text).map((h) => ({
    constraints: h.constraints.map(constraintText),
  })),
  method: o.method,
  comparison: o.comparison,
  standardized: o.standardized,
  fraction: o.fraction,
  seed: o.seed,
});

const nums = (v: unknown) => rList<unknown>(v).map(rNum);
export function parseHyp(r: Record<string, any>): HypResult {
  const e = r.estimates ?? {};
  const labels = rList<string>(e.label);
  const what = rList<string>(e.what);
  const est = nums(e.est);
  const se = nums(e.se);
  const g = r.gorica;
  const b = r.bain;
  return {
    hypotheses: rList<string>(r.hypotheses),
    estimates: labels.map((label, i) => ({
      label,
      what: what[i] ?? label,
      est: est[i] ?? null,
      se: se[i] ?? null,
    })),
    standardized: r.standardized === true,
    n: rNum(r.n) ?? 0,
    ...(rNum(r.sigma) !== null ? { sigma: rNum(r.sigma)! } : {}),
    gorica: g
      ? {
          models: rList<string>(g.models),
          loglik: nums(g.loglik).map((x) => x ?? NaN),
          penalty: nums(g.penalty).map((x) => x ?? NaN),
          gorica: nums(g.gorica).map((x) => x ?? NaN),
          weights: nums(g.weights).map((x) => x ?? NaN),
          ratio: rList<unknown>(g.ratio).map(nums),
          comparison: g.comparison,
          ...(g.type === 'goric' ? { type: 'goric' as const } : {}),
        }
      : null,
    bain: b
      ? {
          rows: rList<string>(b.rows),
          fit: nums(b.fit),
          com: nums(b.com),
          bfu: nums(b.bfu),
          bfc: nums(b.bfc),
          pmpa: nums(b.pmpa),
          pmpb: nums(b.pmpb),
          pmpc: nums(b.pmpc),
          matrix: rList<unknown>(b.matrix).map(nums),
          fraction: rNum(b.fraction) ?? 1,
        }
      : null,
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

export async function hypothesesR(c: CbCall, o: HypRequest): Promise<HypResult> {
  return parseHyp(
    await rCall<Record<string, any>>(
      'ps_cb_hypotheses',
      cbCallRequest(c, { hyp: hypField(o) }),
      hypPackage(o.method),
    ),
  );
}
export const hypothesesScriptR = (c: CbCall, o: HypRequest) =>
  rScript('ps_cb_hypotheses', cbCallRequest(c, { hyp: hypField(o) }), hypPackage(o.method));

// ---------------------------------------------------------------- group means (R/hypotheses.R, ps_hyp_means)

/** Informative hypotheses on the means of an outcome in the groups of one factor, or the cells of two. */
export interface HypMeansInput extends HypRequest {
  outcome: string;
  factors: string[];
}
/** A parameter name the hypothesis syntax accepts, as R's ps_hyp_ident (made unique in order). */
function identOf(xs: string[]): string[] {
  const seen = new Map<string, number>();
  const base = xs.map((x) => {
    const s = x.replace(/[^A-Za-z0-9_]/g, '_').replace(/_+/g, '_');
    return /^[A-Za-z]/.test(s) ? s : `m${s}`;
  });
  const taken = new Set(base);
  return base.map((b) => {
    if (!seen.has(b)) {
      seen.set(b, 0);
      return b;
    }
    // make.unique(sep = "_"): b_1, b_2, ... skipping names already taken
    let k = seen.get(b)!;
    let name: string;
    do {
      k += 1;
      name = `${b}_${k}`;
    } while (taken.has(name));
    seen.set(b, k);
    taken.add(name);
    return name;
  });
}
/** The level names of a column as R's ps_bt_labels: its sorted codes, named by its categories when it has them. */
function levelsOf(d: Dataset, col: string): string[] {
  const i = d.names.indexOf(col);
  if (i < 0) return [];
  const codes = [...new Set(Array.from(d.cols[i]).filter((x) => !Number.isNaN(x)))].sort(
    (a, b) => a - b,
  );
  const cats = d.categories?.[col];
  if (cats && codes.length && codes.every((c) => Number.isInteger(c) && c >= 1 && c <= cats.length))
    return codes.map((c) => cats[c - 1]);
  return codes.map((c) => String(c));
}
/** The names of the group means the hypotheses use: "group1"; with two factors "sexf_condA" (as R names them). */
export function meanNames(d: Dataset, factors: string[]): string[] {
  const labs = factors.map((f) => levelsOf(d, f));
  if (factors.length === 1) return identOf(labs[0].map((l) => `${factors[0]}${l}`));
  if (factors.length !== 2) return [];
  return identOf(labs[0].flatMap((a) => labs[1].map((b) => `${factors[0]}${a}_${factors[1]}${b}`)));
}
const meansRequest = (d: Dataset, i: HypMeansInput) =>
  testRequest(d, 'hypmeans', [i.outcome, ...i.factors], {
    outcome: i.outcome,
    factors: i.factors,
    hyp: hypField(i),
  });
export async function hypMeansR(d: Dataset, i: HypMeansInput): Promise<HypResult> {
  return parseHyp(
    await rCall<Record<string, any>>('ps_hyp_means', meansRequest(d, i), hypPackage(i.method)),
  );
}
export const hypMeansScriptR = (d: Dataset, i: HypMeansInput) =>
  rScript('ps_hyp_means', meansRequest(d, i), hypPackage(i.method));
