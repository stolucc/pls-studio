// Generalized linear mixed models (R/glmm.R): Poisson, negative binomial, zero-inflated and binomial
// outcomes with random intercepts and slopes, by adaptive Gauss-Hermite quadrature (GLMMadaptive), or by the
// Laplace approximation (lme4's glmer; glmmTMB, which also models the negative binomial's dispersion).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList } from './rjson';
import type { REngineInfo } from './lavaan';

export type GlmmFamily = 'poisson' | 'negbin' | 'zip' | 'zinb' | 'binomial' | 'nbinom1' | 'compois';
export const GLMM_FAMILIES: readonly GlmmFamily[] = [
  'poisson',
  'negbin',
  'zip',
  'zinb',
  'binomial',
  'nbinom1',
  'compois',
];
/** Families only glmmTMB fits. */
export const TMB_ONLY: readonly GlmmFamily[] = ['nbinom1', 'compois'];
/** Families with a dispersion parameter (glmmTMB can model it). */
export const hasDispersion = (f: GlmmFamily) =>
  f === 'negbin' || f === 'zinb' || f === 'nbinom1' || f === 'compois';
export const zeroInflated = (f: GlmmFamily) => f === 'zip' || f === 'zinb';
/** The card's modes beside its families (the verification ledger): the glmmTMB engine and its dispersion model. */
export const GLMM_EXTRA_MODES = ['glmmTMB', 'dispersion'] as const;

/**
 * The model. Long data: one row per observation, `outcome` and `cluster` columns. Wide data: one row per
 * person, the outcome at each occasion in `occasions` with its time score in `times` (Mplus's growth models:
 * i s | u1@0 u2@1 ...): the predictors are "time" and time-invariant covariates.
 */
export interface GlmmInput {
  layout: 'long' | 'wide';
  outcome: string;
  cluster: string;
  occasions: string[];
  times: number[];
  predictors: string[];
  /** Long data: predictors entered as categories (dummies against the first). */
  categorical: string[];
  /** Predictors with a random slope (wide data: "time" for a random slope of time). */
  slopes: string[];
  /** Long data: interaction terms, each two or more predictors entered as a:b (with a categorical one: per dummy). */
  interactions?: string[][];
  /** Long data, zero-inflated families: interaction terms of the zero part's predictors. */
  ziInteractions?: string[][];
  /** The random effects uncorrelated (a diagonal covariance matrix: GLMMadaptive's ||). */
  uncorrelated?: boolean;
  /**
   * 'glmer': lme4's Laplace approximation (binomial and Poisson, long data, no robust SEs); 'glmmTMB': glmmTMB's
   * Laplace approximation (every family, long data, no robust SEs); absent: GLMMadaptive.
   */
  engine?: 'glmer' | 'glmmTMB';
  /**
   * glmmTMB with a negative binomial family: numeric columns predicting the dispersion (log θ; glmmTMB's
   * dispformula), in the conditional model or not.
   */
  dispPredictors?: string[];
  family: GlmmFamily;
  /** Zero-inflated families: predictors of the zero part (wide data may name "time"), and a random intercept in it. */
  ziPredictors: string[];
  ziRandom: boolean;
  /** Binomial outcome in long data: the column with the number of trials (absent: a binary outcome). */
  trials?: string;
  /** Quadrature points per random effect (GLMMadaptive's nAGQ). */
  quadrature: number;
  /** lme4's glmer: its nAGQ (absent or 1: the Laplace approximation; more: adaptive quadrature, one random intercept). */
  glmerPoints?: number;
  /** Robust (sandwich) standard errors, as Mplus's MLR. */
  robust: boolean;
  /** 'mplus': Mplus's integration rule (adaptive rectangular, `quadrature` points per dimension) by the integration card's engine (rengine/glmmMplus.ts), wide data only; absent: GLMMadaptive. */
  integration?: 'mplus';
}

export interface GlmmCoef {
  term: string;
  est: number;
  se: number;
  z: number;
  p: number;
}
export interface GlmmResult {
  family: GlmmFamily;
  layout: 'long' | 'wide';
  n: number;
  clusters: number;
  quadrature: number;
  robust: boolean;
  /** Fitted by the Laplace approximation, lme4's glmer or glmmTMB (the random effects then have no standard errors). */
  laplace?: boolean;
  /** Fitted by glmmTMB. */
  tmb?: boolean;
  fixed: GlmmCoef[];
  /** Zero-inflated families: the zero part (logit of a structural zero). */
  zero?: GlmmCoef[];
  /** Variances (b absent) and covariances of the random effects; zeroA / zeroB: the effect is in the zero part. */
  random: {
    a: string;
    b?: string;
    zeroA: boolean;
    zeroB: boolean;
    est: number;
    se: number | null;
  }[];
  /** Negative binomial: the log of the dispersion parameter θ (variance μ + μ²/θ). */
  logPhi?: { est: number; se: number };
  /** glmmTMB with dispersion predictors: the model for log θ. */
  dispersion?: GlmmCoef[];
  logLik: number;
  npar: number;
  aic: number;
  bic: number;
  converged: boolean;
  /** glmer: a singular fit (a random-effect variance at 0 or a correlation of ±1; lme4's isSingular). */
  singular?: boolean;
  /** 'mplus': fitted with Mplus's integration rule (absent: GLMMadaptive). */
  integration?: 'mplus';
  warnings: string[];
  engine: REngineInfo;
}

/** The columns the model reads. */
export const glmmColumns = (o: GlmmInput) =>
  o.layout === 'wide'
    ? [...o.occasions, ...o.predictors]
    : [
        o.outcome,
        o.cluster,
        ...o.predictors,
        ...(o.family === 'binomial' && o.trials ? [o.trials] : []),
        ...dispersionColumns(o).filter((x) => !o.predictors.includes(x)),
      ];

/** The dispersion's predictors the request sends: glmmTMB with a negative binomial family, long data. */
function dispersionColumns(o: GlmmInput): string[] {
  if (o.engine !== 'glmmTMB' || o.layout !== 'long') return [];
  if (!hasDispersion(o.family)) return [];
  return (o.dispPredictors ?? []).filter(
    (x) => x !== o.outcome && x !== o.cluster && !o.categorical.includes(x),
  );
}

export function glmmRequest(data: Dataset, o: GlmmInput) {
  const zi = zeroInflated(o.family);
  return {
    kind: 'glmm',
    layout: o.layout,
    family: o.family,
    predictors: o.predictors,
    slopes: o.slopes,
    quadrature: o.quadrature,
    robust: o.robust,
    ...(o.uncorrelated ? { uncorrelated: true } : {}),
    ...(o.engine ? { engine: o.engine } : {}),
    ...(o.engine === 'glmer' && (o.glmerPoints ?? 1) > 1 ? { glmerPoints: o.glmerPoints } : {}),
    ...(dispersionColumns(o).length ? { dispPredictors: dispersionColumns(o) } : {}),
    ...(o.layout === 'wide'
      ? {
          occasions: o.occasions,
          times: o.times.length === o.occasions.length ? o.times : o.occasions.map((_, i) => i),
        }
      : {
          outcome: o.outcome,
          cluster: o.cluster,
          categorical: o.categorical.filter((c) => o.predictors.includes(c)),
          // (the category names of text columns among them, for the dummies' labels)
          categories: Object.fromEntries(
            o.categorical
              .filter((c) => o.predictors.includes(c) && data.categories?.[c])
              .map((c) => [c, data.categories![c]]),
          ),
          ...(o.interactions?.length ? { interactions: o.interactions } : {}),
          ...(o.family === 'binomial' && o.trials ? { trials: o.trials } : {}),
        }),
    ...(zi ? { ziPredictors: o.ziPredictors, ziRandom: o.ziRandom } : {}),
    ...(zi && o.layout === 'long' && o.ziInteractions?.length
      ? {
          ziInteractions: o.ziInteractions.filter((t) =>
            t.every((x) => o.ziPredictors.includes(x)),
          ),
        }
      : {}),
    data: rColumns(data, glmmColumns(o)),
  };
}

/** The R package an input's engine needs. */
const glmmPackage = (o: GlmmInput) =>
  o.engine === 'glmer' ? 'lme4' : o.engine === 'glmmTMB' ? 'glmmTMB' : 'GLMMadaptive';

export async function glmmR(data: Dataset, o: GlmmInput): Promise<GlmmResult> {
  const raw = await rCall<Record<string, any>>('ps_glmm', glmmRequest(data, o), glmmPackage(o));
  return {
    ...raw,
    fixed: rList<GlmmCoef>(raw.fixed),
    ...(raw.zero != null ? { zero: rList<GlmmCoef>(raw.zero) } : {}),
    random: rList<any>(raw.random).map((x) => ({
      ...x,
      ...(x.b == null ? { b: undefined } : {}),
      se: x.se ?? null,
    })),
    logPhi: raw.logPhi ?? undefined,
    dispersion: raw.dispersion != null ? rList<GlmmCoef>(raw.dispersion) : undefined,
    tmb: raw.tmb === true,
    singular: raw.singular === true,
    warnings: rStrings(raw.warnings),
  } as GlmmResult;
}
export const glmmScriptR = (data: Dataset, o: GlmmInput) =>
  rScript('ps_glmm', glmmRequest(data, o), glmmPackage(o));
