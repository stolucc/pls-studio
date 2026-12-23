// Endogeneity (R/endo.R): instrumental variables, Gaussian copula, Lewbel's
// heteroskedasticity-based and higher-moment instruments, Heckman selection.

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList, rNum } from './rjson';
import type { REngineInfo } from './lavaan';

export type EndoMethod = 'iv' | 'copula' | 'het' | 'hm' | 'liv' | 'heckman';
export type HmType = 'g' | 'gp' | 'gy' | 'yp' | 'p2' | 'y2';
export interface EndoInput {
  method: EndoMethod;
  outcome: string;
  exogenous: string[];
  endogenous: string[];
  /** External instruments (method 'iv'). */
  instruments: string[];
  /** Exogenous regressors that build the internal instruments ('het', 'hm'). */
  hetRegressors: string[];
  hmTypes: HmType[];
  /** Heckman: the selection indicator (non-zero = selected) and its regressors. */
  selection: { outcome: string; regressors: string[] };
  heckmanMethod: 'ml' | '2step';
  /**
   * copula: augmented OLS (P* as a regressor; absent) or, with one continuous endogenous regressor, the copula
   * likelihood REndo::copulaCorrection maximises (Park & Gupta 2012).
   */
  copulaFit?: 'ols' | 'ml';
  /** copula: P* at the extremes as REndo since 2.4.10 (n / (n + 1), Qian, Koschmann & Xie 2024; absent) or up to 2.4.9 (1e-7 from 0 and 1). */
  copulaPstar?: 'qkx' | 'legacy';
  boot: { samples: number; seed: number; confidence: number };
}
export interface EndoCoef {
  term: string;
  equation?: string;
  est: number;
  se: number | null;
  stat: number | null;
  p: number | null;
  ciLow: number | null;
  ciHigh: number | null;
}
export interface EndoResult {
  method: EndoMethod;
  n: number;
  coefficients: EndoCoef[];
  ols: EndoCoef[];
  diagnostics: { test: string; df1: number; df2: number; stat: number; p: number }[];
  normality: { variable: string; p: number }[];
  heteroskedasticity: { variable: string; p: number }[];
  selection: { selected: number; total: number } | null;
  boot: { samples: number; confidence: number } | null;
  copulaFit?: 'ols' | 'ml';
  copulaPstar?: 'qkx' | 'legacy';
  /** The copula likelihood: rho and sigma (bootstrap SEs, percentile intervals), the log-likelihood, AIC, BIC. */
  copulaMl?: {
    rho: number;
    rhoSe: number;
    rhoCi: [number, number];
    sigma: number;
    sigmaSe: number;
    sigmaCi: [number, number];
    logLik: number;
    aic: number;
    bic: number;
    converged: boolean;
  } | null;
  warnings: string[];
  engine: REngineInfo;
}

const coefs = (v: unknown): EndoCoef[] =>
  rList<any>(v).map((c) => ({
    term: c.term,
    ...(c.equation ? { equation: c.equation } : {}),
    est: c.est,
    se: rNum(c.se),
    stat: rNum(c.stat),
    p: rNum(c.p),
    ciLow: rNum(c.ciLow),
    ciHigh: rNum(c.ciHigh),
  }));
const used = (i: EndoInput) =>
  i.method === 'heckman'
    ? [i.outcome, ...i.exogenous, i.selection.outcome, ...i.selection.regressors]
    : [i.outcome, ...i.exogenous, ...i.endogenous, ...(i.method === 'iv' ? i.instruments : [])];
export const endoRequest = (data: Dataset, i: EndoInput) => {
  if (data.moments && data.cols.length === 0)
    throw new Error('These methods need raw data; this dataset is a covariance matrix.');
  return { ...i, data: rColumns(data, used(i).filter(Boolean)) };
};
const pkg = (i: EndoInput) => {
  if (i.method === 'heckman') return 'sampleSelection';
  if (i.method === 'liv') return 'optimx';
  return 'ivreg';
};

export async function endoR(data: Dataset, input: EndoInput): Promise<EndoResult> {
  const raw = await rCall<Record<string, any>>('ps_endo', endoRequest(data, input), pkg(input));
  return {
    method: raw.method,
    n: raw.n,
    coefficients: coefs(raw.coefficients),
    ols: coefs(raw.ols),
    diagnostics: rList(raw.diagnostics),
    normality: rList(raw.normality),
    heteroskedasticity: rList(raw.heteroskedasticity),
    selection: raw.selection ?? null,
    boot: raw.boot ?? null,
    ...(raw.copulaFit ? { copulaFit: raw.copulaFit, copulaPstar: raw.copulaPstar } : {}),
    copulaMl:
      raw.copulaMl && !Array.isArray(raw.copulaMl)
        ? {
            ...raw.copulaMl,
            rhoCi: rList<number>(raw.copulaMl.rhoCi) as [number, number],
            sigmaCi: rList<number>(raw.copulaMl.sigmaCi) as [number, number],
          }
        : null,
    warnings: rStrings(raw.warnings),
    engine: raw.engine,
  };
}
export const endoScriptR = (data: Dataset, input: EndoInput) =>
  rScript('ps_endo', endoRequest(data, input), pkg(input));
