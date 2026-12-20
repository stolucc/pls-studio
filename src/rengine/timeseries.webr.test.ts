// The ARIMA card's R (R/timeseries.R), against the NIST/SEMATECH e-Handbook of Statistical Methods, section 6.4.4.10:
// Box–Jenkins analysis of seasonal data, the airline passengers (Box & Jenkins Series G; R's AirPassengers). NIST ran
// it in R, so its estimates, standard errors, residual SD, log-likelihood, AIC and Ljung–Box Q match to every printed
// digit. Its forecasts differ in two documented ways: the limits use z = 1.645 (the card uses the exact quantile,
// 1.6449: a difference of 0.002 in the limits), and its point forecasts add half the ONE-step variance at every
// horizon (exp(μ + σ²/2)); the card's mean back-transform adds half each step's own forecast variance, so only the
// first forecast, 450.7261, is the same.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { exampleTestData } from '../examples/testData';
import { PACKAGE_EXAMPLES, panelPreset } from '../examples/packages';
import { against, example as exampleCheck, near, same } from '../validation/record';
import { arimaR, arimaScriptR, type ArimaInput } from './timeseries';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** Half a unit of the last printed decimal. */
const tol = (decimals: number) => 0.5 * 10 ** -decimals + 1e-9;

describe('NIST/SEMATECH e-Handbook, section 6.4.4.10: Box–Jenkins analysis of seasonal data (Series G, the airline model)', () => {
  const id = 'nist-airline-arima';
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
  const input = panelPreset(ex.panel!) as unknown as ArimaInput;
  const data = exampleTestData(ex)!;

  it('the airline model: estimates, fit, Ljung–Box and the forecasts', async () => {
    exampleCheck(id, {
      title: ex.title,
      method: 'Basic statistics',
      packages: ['stats'],
      definition: ex,
    });
    against({
      label:
        'NIST/SEMATECH e-Handbook of Statistical Methods, section 6.4.4.10, Box-Jenkins Analysis of Seasonal Data: the printed estimates, standard errors, residual standard deviation, log-likelihood, AIC, Box–Ljung test and forecasts',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section4/pmc44a.htm',
      level: 'published',
    });
    const r = await arimaR(data, input);
    const est = (name: string) => r.estimates.find((e) => e.parameter === name)!;
    near('MA(1)', est('ma1').estimate, -0.4018, tol(4));
    near('MA(1) SE', est('ma1').se!, 0.0896, tol(4));
    near('seasonal MA(1)', est('sma1').estimate, -0.5569, tol(4));
    near('seasonal MA(1) SE', est('sma1').se!, 0.0731, tol(4));
    near('residual SD', Math.sqrt(r.fit.sigma2), 0.0367, tol(4));
    near('log-likelihood', r.fit.loglik!, 244.7, tol(1));
    near('AIC', r.fit.aic!, -483.4, tol(1));
    // (Box–Ljung on 30 lags, h = 30 − 2 = 28)
    near('Ljung–Box Q', r.ljung.q, 29.4935, tol(4));
    same('Ljung–Box df', r.ljung.df, 28);
    // (the likelihood uses 144 − 1 − 12 values; BIC as R's BIC())
    same('n', r.fit.n, 131);
    near('BIC', r.fit.bic!, r.fit.aic! + (Math.log(131) - 2) * 3, 1e-9);
    const f = r.forecasts!;
    same('forecasts', f.length, 12);
    // (the first forecast: the mean back-transform, as NIST prints it)
    near('forecast 145', f[0].forecast, 450.7261, tol(4));
    const limits: [number, number][] = [
      [424.0234, 478.4649],
      [396.7861, 456.7577],
      [442.5731, 518.4399],
      [451.3902, 537.1454],
      [463.3034, 559.3245],
      [527.3754, 645.2544],
      [601.9371, 745.783],
      [595.7602, 746.9323],
      [495.7137, 628.5389],
      [439.19, 562.8899],
      [377.7598, 489.173],
      [417.3149, 545.776],
    ];
    // (NIST's later point forecasts add half the one-step variance, not each step's own: rebuilt from the card's
    // medians they agree to the printed digits)
    const nistPoints = [450.7261, 426.0042, 479.3298, 492.7365, 509.3982, 583.7383];
    const median = await arimaR(data, { ...input, backtransform: 'median' });
    // (NIST's 90% limits: z = 1.645 on the log scale, within one unit of the last printed digit (377.75985 is printed .7598); the card's exact quantile moves them
    // by the limit times (1.645 − 1.64485) × SE)
    limits.forEach(([lo, hi], k) => {
      const mu = Math.log(median.forecasts![k].forecast);
      const se = median.forecasts![k].se;
      near(`lower ${145 + k}, z = 1.645`, Math.exp(mu - 1.645 * se), lo, 1e-4);
      near(`upper ${145 + k}, z = 1.645`, Math.exp(mu + 1.645 * se), hi, 1e-4);
      near(`lower ${145 + k}`, f[k].lower, lo, lo * 0.00015 * se + 1e-4);
      near(`upper ${145 + k}`, f[k].upper, hi, hi * 0.00015 * se + 1e-4);
    });
    nistPoints.forEach((x, k) => {
      near(
        `forecast ${145 + k}, NIST's correction`,
        median.forecasts![k].forecast * Math.exp(r.fit.sigma2 / 2),
        x,
        tol(4),
      );
    });
    // (the mean back-transform with each step's own variance is larger from the second forecast on)
    expect(f[1].forecast).toBeGreaterThan(426.0042 + 0.05);
  });

  it('identifies the model: correlograms of the differenced series, and the median back-transform', async () => {
    const r = await arimaR(data, { ...input, backtransform: 'median', h: 1 });
    same('differenced values', r.differenced, 131);
    same('lags', r.correlogram.length, 30);
    // (the lag-1 autocorrelation of the twice-differenced log series: the MA(1) signature)
    expect(r.correlogram[0].acf).toBeLessThan(-0.3);
    // (the lag-12 one: the seasonal MA(1) signature)
    expect(r.correlogram[11].acf).toBeLessThan(-0.3);
    near('PACF lag 1 equals ACF lag 1', r.correlogram[0].pacf, r.correlogram[0].acf, 1e-12);
    near('Bartlett SE lag 1', r.correlogram[0].se, 1 / Math.sqrt(131), 1e-12);
    same('residual ACF lags', r.residualAcf.length, 30);
    // (the median back-transform: the first forecast without NIST's correction)
    near('median forecast', r.forecasts![0].forecast, 450.7261 / Math.exp(r.fit.sigma2 / 2), 1e-4);
  });

  it('writes a script that runs on its own', async () => {
    const s = await arimaScriptR(data, input);
    expect(s).toContain('arima_analysis <- function(');
    expect(s).toContain('order = c(0, 1, 1), seasonal = c(0, 1, 1), period = 12');
    expect(s).toContain('transform = "log"');
  });
});

describe('ARIMA: a constant, an intervention, the estimation methods and the refusals', () => {
  // (a short AR(1) series with a level shift at t = 21, the intervention coded 0 before and 1 from there)
  const n = 40;
  const e = [0.3, -0.5, 0.8, 0.1, -0.2, 0.6, -0.9, 0.4, 0.2, -0.3];
  const y: number[] = [];
  for (let t = 0; t < n; t++) {
    const prev = t ? y[t - 1] - 10 - (t > 20 ? 3 : 0) : 0;
    y.push(10 + (t >= 20 ? 3 : 0) + 0.5 * prev + e[t % 10] * (1 + (t % 3)));
  }
  const data: Dataset = {
    names: ['y', 'shift'],
    cols: [Float64Array.from(y), Float64Array.from({ length: n }, (_, t) => (t >= 20 ? 1 : 0))],
  };
  const base: ArimaInput = {
    series: 'y',
    transform: 'none',
    order: [1, 0, 0],
    seasonal: [0, 0, 0],
    period: 1,
    mean: true,
    method: 'ML',
    interventions: [],
    h: 3,
    level: 95,
    backtransform: 'median',
    lags: 10,
  };

  it('fits a constant and an intervention, named by its column', async () => {
    const r = await arimaR(data, { ...base, interventions: ['shift'], h: 0 });
    expect(r.estimates.map((x) => x.parameter)).toEqual(['ar1', 'intercept', 'shift']);
    expect(r.forecasts).toBeUndefined();
    same('Ljung–Box df', r.ljung.df, 9);
  });

  it('gives no AIC for conditional sums of squares, and drops the constant when the model differences', async () => {
    const css = await arimaR(data, { ...base, method: 'CSS' });
    expect(css.fit.aic).toBeUndefined();
    const diffed = await arimaR(data, { ...base, order: [1, 1, 0] });
    expect(diffed.mean).toBe(false);
    expect(diffed.estimates.map((x) => x.parameter)).toEqual(['ar1']);
  });

  it('refuses what cannot be fitted, in words', async () => {
    await expect(arimaR(data, { ...base, transform: 'log', series: 'shift' })).rejects.toThrow(
      'positive',
    );
    await expect(arimaR(data, { ...base, interventions: ['shift'] })).rejects.toThrow(
      'future values',
    );
    await expect(arimaR(data, { ...base, seasonal: [1, 0, 0], period: 1 })).rejects.toThrow(
      'period of at least 2',
    );
    await expect(arimaR(data, { ...base, order: [1.5, 0, 0] })).rejects.toThrow('whole number');
    await expect(arimaR(data, { ...base, lags: 1 })).rejects.toThrow('more lags');
    // (eight values: an ARMA(3, 3) with a constant has seven parameters)
    const short: Dataset = { names: ['y'], cols: [Float64Array.from(y.slice(0, 8))] };
    await expect(arimaR(short, { ...base, order: [3, 0, 3] })).rejects.toThrow('too short');
    await expect(arimaR(data, { ...base, interventions: ['y'] })).rejects.toThrow('cannot also be');
  });
});
