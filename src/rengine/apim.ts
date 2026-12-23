// The dyadic actor-partner interdependence model (R/apim.R, lavaan): actor and partner effects, k and
// the omnibus test of distinguishability, for distinguishable or indistinguishable dyads; for indistinguishable
// dyads also as a multilevel model (nlme: compound symmetry, REML, Satterthwaite's degrees of freedom).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import type { REngineInfo } from './lavaan';
import { rColumns, rList, rNum } from './rjson';

export type Dyads = 'distinguishable' | 'indistinguishable';
/** sem: lavaan, the dyad as the unit; mlm: the pairwise data as a multilevel model (Kenny et al. 2006, pp. 158–162). */
export type ApimEstimation = 'sem' | 'mlm';

export interface ApimInput {
  /** Each member's X and Y: one column (observed) or the items of a latent variable, in the same order. */
  x1: string[];
  x2: string[];
  y1: string[];
  y2: string[];
  dyads: Dyads;
  estimator: 'ML' | 'MLR';
  missing: 'casewise' | 'fiml';
  /** Absent: sem. */
  estimation?: ApimEstimation;
  /** Percentile bootstrap intervals of the effects and k. */
  boot?: { samples: number; seed: number; level: number };
}

export interface ApimEstimate {
  label: string;
  est: number | null;
  se: number | null;
  z: number | null;
  p: number | null;
  low: number | null;
  high: number | null;
  std: number | null;
  bootLow: number | null;
  bootHigh: number | null;
}

/** One model's fit: with MLR the Yuan–Bentler scaled χ² (its df and p) and the robust CFI and RMSEA. */
export interface ApimFit {
  chisq: number | null;
  df: number | null;
  pvalue: number | null;
  cfi: number | null;
  rmsea: number | null;
  srmr: number | null;
}

/** A fixed effect of the multilevel APIM: t on Satterthwaite's degrees of freedom. */
export interface ApimMlmEstimate {
  label: string;
  est: number | null;
  se: number | null;
  df: number | null;
  t: number | null;
  p: number | null;
  low: number | null;
  high: number | null;
}

export interface ApimMlm {
  intercept: ApimMlmEstimate;
  /** a, p. */
  effects: ApimMlmEstimate[];
  k: { est: number | null; se: number | null; low: number | null; high: number | null };
  /** The compound-symmetry covariance of the members and the residual variance (the diagonal offset). */
  cs: number | null;
  residual: number | null;
  /** The partial intraclass correlation cs / (cs + residual). */
  icc: number | null;
  pseudoR2: number | null;
  remlDeviance: number | null;
}

/** The multilevel APIM of distinguishable dyads (Kenny et al. 2006, pp. 173–177): the two-intercept model with
 * heterogeneous compound symmetry, REML, Satterthwaite's degrees of freedom. */
export interface ApimMlmDist {
  intercept1: ApimMlmEstimate;
  intercept2: ApimMlmEstimate;
  /** a1, a2, p1, p2. */
  effects: ApimMlmEstimate[];
  /** actor_average, partner_average, actor_difference (a1 − a2), partner_difference, intercept_difference. */
  contrasts: ApimMlmEstimate[];
  k1: { est: number | null; se: number | null; low: number | null; high: number | null };
  k2: { est: number | null; se: number | null; low: number | null; high: number | null };
  /** The members' error variances, their covariance and correlation. */
  variance1: number | null;
  variance2: number | null;
  covariance: number | null;
  correlation: number | null;
  /** Each member's pseudo R² (1 − error variance / that without the predictors). */
  pseudoR2: [number | null, number | null];
  remlDeviance: number | null;
}

/** A member test of the distinguishable SEM: one effect held equal across the members, the LR test and the common value. */
export interface ApimMemberTest {
  chisqDiff: number | null;
  dfDiff: number | null;
  p: number | null;
  common: number | null;
  scaled: boolean;
}

export interface ApimResult {
  n: number;
  dyads: Dyads;
  estimation: ApimEstimation;
  /** The multilevel estimation's results (then the SEM fields are empty). */
  mlm?: ApimMlm;
  /** The multilevel estimation for distinguishable dyads. */
  mlmDist?: ApimMlmDist;
  latent: { x: boolean; y: boolean };
  /** a1, a2, p1, p2 (distinguishable) or a, p. */
  effects: ApimEstimate[];
  /** k1, k2 or k. */
  k: ApimEstimate[];
  xCor: { est: number | null; se: number | null; p: number | null; std: number | null };
  yCor: { est: number | null; se: number | null; p: number | null; std: number | null };
  fit: ApimFit;
  distFit: ApimFit;
  indistFit: ApimFit;
  /** scaled: MLR, the Satorra–Bentler (2001) scaled difference; the fits are then the scaled χ² and robust indices. */
  test: { chisqDiff: number | null; dfDiff: number | null; p: number | null; scaled: boolean };
  /** The LR test of equal actor and partner effects (k = 1): a = p, or a1 = p1 and a2 = p2. */
  equalTest: { chisqDiff: number | null; dfDiff: number | null; p: number | null; scaled: boolean };
  /** Distinguishable SEM: equal actor effects (a1 = a2) and equal partner effects (p1 = p2), each tested alone. */
  memberTests?: { actors: ApimMemberTest; partners: ApimMemberTest };
  level: number;
  boot: number;
  warnings: string[];
  engine: REngineInfo;
}

const estimateOf = (v: Record<string, unknown>): ApimEstimate => ({
  label: String(v.label),
  est: rNum(v.est),
  se: rNum(v.se),
  z: rNum(v.z),
  p: rNum(v.p),
  low: rNum(v.low),
  high: rNum(v.high),
  std: rNum(v.std),
  bootLow: rNum(v.bootLow),
  bootHigh: rNum(v.bootHigh),
});

const fitOf = (v: Record<string, unknown> = {}): ApimFit => ({
  chisq: rNum(v.chisq),
  df: rNum(v.df),
  pvalue: rNum(v.pvalue),
  cfi: rNum(v.cfi),
  rmsea: rNum(v.rmsea),
  srmr: rNum(v.srmr),
});

const corOf = (v: Record<string, unknown> = {}) => ({
  est: rNum(v.est),
  se: rNum(v.se),
  p: rNum(v.p),
  std: rNum(v.std),
});

const mlmEstimateOf = (v: Record<string, unknown> = {}): ApimMlmEstimate => ({
  label: String(v.label),
  est: rNum(v.est),
  se: rNum(v.se),
  df: rNum(v.df),
  t: rNum(v.t),
  p: rNum(v.p),
  low: rNum(v.low),
  high: rNum(v.high),
});

const mlmOf = (m: Record<string, any>): ApimMlm => ({
  intercept: mlmEstimateOf(m.intercept),
  effects: rList<Record<string, unknown>>(m.effects).map(mlmEstimateOf),
  k: { est: rNum(m.k?.est), se: rNum(m.k?.se), low: rNum(m.k?.low), high: rNum(m.k?.high) },
  cs: rNum(m.cs),
  residual: rNum(m.residual),
  icc: rNum(m.icc),
  pseudoR2: rNum(m.pseudoR2),
  remlDeviance: rNum(m.remlDeviance),
});

const kOf = (v: Record<string, unknown> = {}) => ({
  est: rNum(v.est),
  se: rNum(v.se),
  low: rNum(v.low),
  high: rNum(v.high),
});

const mlmDistOf = (m: Record<string, any>): ApimMlmDist => ({
  intercept1: mlmEstimateOf(m.intercept),
  intercept2: mlmEstimateOf(m.intercept2),
  effects: rList<Record<string, unknown>>(m.effects).map(mlmEstimateOf),
  contrasts: rList<Record<string, unknown>>(m.contrasts).map(mlmEstimateOf),
  k1: kOf(m.k),
  k2: kOf(m.k2),
  variance1: rNum(m.variance1),
  variance2: rNum(m.variance2),
  covariance: rNum(m.covariance),
  correlation: rNum(m.correlation),
  pseudoR2: [rNum(m.pseudoR2), rNum(m.pseudoR2b)],
  remlDeviance: rNum(m.remlDeviance),
});

const memberTestOf = (v: Record<string, unknown> = {}): ApimMemberTest => ({
  chisqDiff: rNum(v.chisqDiff),
  dfDiff: rNum(v.dfDiff),
  p: rNum(v.p),
  common: rNum(v.common),
  scaled: v.scaled === true,
});

export function parseApim(r: Record<string, any>): ApimResult {
  return {
    n: rNum(r.n) ?? 0,
    dyads: r.dyads === 'indistinguishable' ? 'indistinguishable' : 'distinguishable',
    estimation: r.estimation === 'mlm' ? 'mlm' : 'sem',
    ...(r.mlm ? { mlm: mlmOf(r.mlm) } : {}),
    ...(r.mlmDist ? { mlmDist: mlmDistOf(r.mlmDist) } : {}),
    latent: { x: r.latent?.x === true, y: r.latent?.y === true },
    effects: rList<Record<string, unknown>>(r.effects).map(estimateOf),
    k: rList<Record<string, unknown>>(r.k).map(estimateOf),
    xCor: corOf(r.xCor),
    yCor: corOf(r.yCor),
    fit: fitOf(r.fit),
    distFit: fitOf(r.distFit),
    indistFit: fitOf(r.indistFit),
    test: {
      chisqDiff: rNum(r.test?.chisqDiff),
      dfDiff: rNum(r.test?.dfDiff),
      p: rNum(r.test?.p),
      scaled: r.test?.scaled === true,
    },
    equalTest: {
      chisqDiff: rNum(r.equalTest?.chisqDiff),
      dfDiff: rNum(r.equalTest?.dfDiff),
      p: rNum(r.equalTest?.p),
      scaled: r.equalTest?.scaled === true,
    },
    ...(r.memberTests
      ? {
          memberTests: {
            actors: memberTestOf(r.memberTests.actors),
            partners: memberTestOf(r.memberTests.partners),
          },
        }
      : {}),
    level: rNum(r.level) ?? 0.95,
    boot: rNum(r.boot) ?? 0,
    warnings: rStrings(r.warnings),
    engine: r.engine,
  };
}

/** The R packages the request needs: nlme for the multilevel estimation, else lavaan. */
const packagesOf = (i: ApimInput) => (i.estimation === 'mlm' ? 'nlme' : 'lavaan');

export const apimRequest = (data: Dataset, i: ApimInput) => ({
  ...i,
  data: rColumns(data, [...i.x1, ...i.x2, ...i.y1, ...i.y2]),
});

export async function apimR(data: Dataset, input: ApimInput): Promise<ApimResult> {
  const raw = await rCall<Record<string, any>>(
    'ps_apim',
    apimRequest(data, input),
    packagesOf(input),
  );
  return parseApim(raw);
}

export const apimScriptR = (data: Dataset, input: ApimInput) =>
  rScript('ps_apim', apimRequest(data, input), packagesOf(input));
