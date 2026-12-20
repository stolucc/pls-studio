// Time series (R/timeseries.R, base R): ARIMA models with seasonal and intervention terms, the correlograms, the
// Ljung–Box test of the residuals and forecasts. Checked against the NIST/SEMATECH e-Handbook's Box–Jenkins
// analysis of the airline series (timeseries.webr.test.ts).

import type { Dataset } from '../engine/types';
import { rCall, rScript } from './bridge';
import type { REngineInfo } from './lavaan';
import { rList, rNum } from './rjson';
import { testRequest } from './tests';

export interface ArimaInput {
  /** The series: one column, its rows in time order. */
  series: string;
  /** Model the series or its natural log. */
  transform: 'none' | 'log';
  /** Non-seasonal orders (p, d, q). */
  order: [number, number, number];
  /** Seasonal orders (P, D, Q). */
  seasonal: [number, number, number];
  /** Observations per season (12 for monthly data); 1 without a seasonal part. */
  period: number;
  /** A constant (the mean), when the model has no differencing. */
  mean: boolean;
  /** Estimation: exact maximum likelihood started from conditional sums of squares (R's default), ML, or CSS. */
  method: 'CSS-ML' | 'ML' | 'CSS';
  /** Columns entered as regressors (intervention analysis: step or pulse codes). */
  interventions: string[];
  /** Number of forecasts (0 with interventions). */
  h: number;
  /** Forecast interval level, per cent. */
  level: number;
  /** Forecasts of a logged series taken back by exp(μ) (the median) or exp(μ + σ²/2) (the mean). */
  backtransform: 'median' | 'mean';
  /** Lags of the correlograms and of the Ljung–Box test. */
  lags: number;
}

export interface ArimaEstimate {
  parameter: string;
  estimate: number;
  se?: number;
  z?: number;
  p?: number;
}

export interface ArimaResult {
  series: string;
  interventions: string[];
  transform: ArimaInput['transform'];
  order: number[];
  seasonal: number[];
  period: number;
  mean: boolean;
  method: ArimaInput['method'];
  backtransform: ArimaInput['backtransform'];
  level: number;
  estimates: ArimaEstimate[];
  /** σ², log-likelihood, AIC, AICc, BIC (the last three missing for CSS) and the values the likelihood uses. */
  fit: { sigma2: number; loglik?: number; aic?: number; aicc?: number; bic?: number; n: number };
  /** ACF (with Bartlett's SE) and PACF (SE 1/√n) of the differenced series. */
  correlogram: { lag: number; acf: number; se: number; pacf: number; pse: number }[];
  residualAcf: number[];
  ljung: { q: number; df: number; p: number };
  forecasts?: { step: number; forecast: number; se: number; lower: number; upper: number }[];
  /** Values of the differenced series. */
  differenced: number;
  warnings: string[];
  engine: REngineInfo;
}

export const arimaRequest = (d: Dataset, i: ArimaInput) =>
  testRequest(d, 'arima', [i.series, ...i.interventions], i);

export async function arimaR(d: Dataset, i: ArimaInput): Promise<ArimaResult> {
  const r = await rCall<Record<string, any>>('ps_arima', arimaRequest(d, i), 'stats');
  // (R's NULL, for a statistic that does not exist, reaches here as null: make it undefined)
  const opt = (v: unknown) => rNum(v) ?? undefined;
  return {
    ...r,
    interventions: rList<string>(r.interventions),
    order: rList<number>(r.order),
    seasonal: rList<number>(r.seasonal),
    estimates: rList<Record<string, unknown>>(r.estimates).map((e) => ({
      parameter: String(e.parameter),
      estimate: Number(e.estimate),
      se: opt(e.se),
      z: opt(e.z),
      p: opt(e.p),
    })),
    fit: {
      sigma2: Number(r.fit.sigma2),
      loglik: opt(r.fit.loglik),
      aic: opt(r.fit.aic),
      aicc: opt(r.fit.aicc),
      bic: opt(r.fit.bic),
      n: Number(r.fit.n),
    },
    correlogram: rList<ArimaResult['correlogram'][number]>(r.correlogram),
    residualAcf: rList<number>(r.residualAcf),
    forecasts: r.forecasts
      ? rList<NonNullable<ArimaResult['forecasts']>[number]>(r.forecasts)
      : undefined,
    warnings: rList<string>(r.warnings),
  } as ArimaResult;
}

export const arimaScriptR = (d: Dataset, i: ArimaInput) =>
  rScript('ps_arima', arimaRequest(d, i), 'stats');
