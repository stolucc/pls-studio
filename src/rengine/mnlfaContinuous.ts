// Moderated nonlinear factor analysis of continuous items (R/mnlfacont.R, ps_mnlfa_continuous, base R): intercepts,
// loadings and residual variances that depend on moderators (DIF), factor means, variances and correlations that do
// too (impact), by maximum likelihood, with the steps of Kolbe, Molenaar, Jak & Jorgensen (2024): configural against
// scalar, all-but-one tests to choose anchors, anchors-plus-one tests to find the items with DIF, the final model.

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import type { REngineInfo } from './lavaan';
import { rColumns, rList } from './rjson';

export interface MnlfacFactor {
  name: string;
  indicators: string[];
}

export interface MnlfacInput {
  factors: MnlfacFactor[];
  moderators: string[];
  /** 'steps': Kolbe et al.'s procedure; 'model': the final model only, with the DIF items given. */
  procedure: 'steps' | 'model';
  /** Anchor items (empty: the two per factor with the smallest all-but-one statistics). */
  anchors: string[];
  /** DIF items: with procedure 'model' the model's; with 'steps' empty (chosen by the tests) or given. */
  dif: string[];
  adjust: 'BH' | 'bonferroni' | 'none';
  alpha: number;
}

export interface MnlfacFit {
  logLik: number;
  npar: number;
  aic: number;
  bic: number;
  converged: boolean;
  gradient: number;
}

export interface MnlfacTest {
  chisq: number;
  df: number;
  p: number;
}

export interface MnlfacParameter {
  kind: 'intercept' | 'loading' | 'residual' | 'mean' | 'variance' | 'correlation';
  item: string | null;
  /** The factor (loading, mean, variance) or the two factors (correlation). */
  factor: string | string[] | null;
  /** null: the parameter at moderators 0 (intercept, loading, residual variance, Fisher's z of the correlation). */
  moderator: string | null;
  est: number;
  se: number | null;
}

export interface MnlfacResult {
  n: number;
  items: string[];
  factors: string[];
  /** The factor of each item (1-based, in `factors`). */
  factorOf: number[];
  moderators: string[];
  steps: boolean;
  scalar: MnlfacFit;
  configural: MnlfacFit | null;
  omnibus: MnlfacTest | null;
  allButOne: (MnlfacTest & { item: string })[];
  anchors: string[];
  anchorsOnly: MnlfacFit | null;
  anchorsPlusOne: (MnlfacTest & { item: string; bonferroni: number; BH: number })[];
  adjust: MnlfacInput['adjust'];
  alpha: number;
  dif: string[];
  final: MnlfacFit & { parameters: MnlfacParameter[] };
  warnings: string[];
  engine: REngineInfo;
}

/** The request: the items' and moderators' data and the model. */
export function mnlfacRequest(data: Dataset, i: MnlfacInput) {
  if (data.moments && data.cols.length === 0)
    throw new Error('MNLFA needs raw data; this dataset is a covariance matrix.');
  const items = i.factors.flatMap((f) => f.indicators);
  for (const n of [...items, ...i.moderators])
    if (!data.names.includes(n)) throw new Error(`“${n}” is not a column of the dataset.`);
  return {
    factors: i.factors.map((f) => ({ name: f.name, items: f.indicators })),
    moderators: i.moderators,
    procedure: i.procedure,
    anchors: i.anchors,
    dif: i.dif,
    adjust: i.adjust,
    alpha: i.alpha,
    data: rColumns(data, [...i.moderators, ...items]),
  };
}

const num = (v: unknown) => (typeof v === 'number' ? v : null);

function fit(f: Record<string, unknown> | null | undefined): MnlfacFit | null {
  if (!f) return null;
  return {
    logLik: Number(f.logLik),
    npar: Number(f.npar),
    aic: Number(f.aic),
    bic: Number(f.bic),
    converged: f.converged === true,
    gradient: Number(f.gradient),
  };
}

const test = (t: Record<string, unknown>): MnlfacTest => ({
  chisq: Number(t.chisq),
  df: Number(t.df),
  p: Number(t.p),
});

const strings = (v: unknown) => rList<unknown>(v).map(String);

/** The reply as the card reads it. */
export function mnlfacResult(r: Record<string, any>): MnlfacResult {
  return {
    n: Number(r.n),
    items: strings(r.items),
    factors: strings(r.factors),
    factorOf: rList<number>(r.factorOf).map(Number),
    moderators: strings(r.moderators),
    steps: r.steps === true,
    scalar: fit(r.scalar)!,
    configural: fit(r.configural),
    omnibus: r.omnibus ? test(r.omnibus) : null,
    allButOne: rList<Record<string, unknown>>(r.allButOne).map((t) => ({
      item: String(t.item),
      ...test(t),
    })),
    anchors: strings(r.anchors),
    anchorsOnly: fit(r.anchorsOnly),
    anchorsPlusOne: rList<Record<string, unknown>>(r.anchorsPlusOne).map((t) => ({
      item: String(t.item),
      ...test(t),
      bonferroni: Number(t.bonferroni),
      BH: Number(t.BH),
    })),
    adjust: r.adjust === 'bonferroni' || r.adjust === 'none' ? r.adjust : 'BH',
    alpha: Number(r.alpha),
    dif: strings(r.dif),
    final: {
      ...fit(r.final)!,
      parameters: rList<Record<string, unknown>>(r.final.parameters).map((p) => ({
        kind: p.kind as MnlfacParameter['kind'],
        item: typeof p.item === 'string' ? p.item : null,
        factor: Array.isArray(p.factor)
          ? p.factor.map(String)
          : typeof p.factor === 'string'
            ? p.factor
            : null,
        moderator: typeof p.moderator === 'string' ? p.moderator : null,
        est: Number(p.est),
        se: num(p.se),
      })),
    },
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

/** Run the MNLFA in R. */
export async function mnlfacR(data: Dataset, i: MnlfacInput): Promise<MnlfacResult> {
  return mnlfacResult(
    await rCall<Record<string, any>>('ps_mnlfa_continuous', mnlfacRequest(data, i), 'stats'),
  );
}

/** The self-contained R script of the analysis. */
export const mnlfacScriptR = (data: Dataset, i: MnlfacInput) =>
  rScript('ps_mnlfa_continuous', mnlfacRequest(data, i), 'stats');
