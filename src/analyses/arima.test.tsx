// @vitest-environment happy-dom
// The ARIMA card: options from files, what blocks a run, the fingerprint and the view (numbers from the NIST
// e-Handbook's airline example; the computation itself is checked in rengine/timeseries.webr.test.ts).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { ArimaResult } from '../rengine/timeseries';
import { arimaAnalysis as t } from './arima';
import type { AnalysisCtx } from './types';

const data = {
  names: ['y', 'shift'],
  cols: [
    Float64Array.from({ length: 20 }, (_, i) => 10 + (i % 4)),
    Float64Array.from({ length: 20 }, (_, i) => (i > 9 ? 1 : 0)),
  ],
};
const ctx = { data, info: null, settings: DEFAULT_SETTINGS, pls: null } as unknown as AnalysisCtx;
const base = t.defaults(ctx);
const ok = { ...base, series: 'y' };

const result: ArimaResult = {
  series: 'passengers',
  interventions: [],
  transform: 'log',
  order: [0, 1, 1],
  seasonal: [0, 1, 1],
  period: 12,
  mean: false,
  method: 'CSS-ML',
  backtransform: 'mean',
  level: 90,
  estimates: [
    { parameter: 'ma1', estimate: -0.4018, se: 0.0896, z: -4.48, p: 0.00001 },
    { parameter: 'sma1', estimate: -0.5569, se: 0.0731, z: -7.62, p: 0.00001 },
  ],
  fit: { sigma2: 0.001348, loglik: 244.7, aic: -483.4, aicc: -483.21, bic: -474.77, n: 131 },
  correlogram: [
    { lag: 1, acf: -0.341, se: 0.0874, pacf: -0.341, pse: 0.0874 },
    { lag: 2, acf: 0.105, se: 0.097, pacf: -0.013, pse: 0.0874 },
  ],
  residualAcf: [0.02, 0.01],
  ljung: { q: 29.4935, df: 28, p: 0.388 },
  forecasts: [{ step: 1, forecast: 450.7261, se: 0.0367, lower: 424.0256, upper: 478.4624 }],
  differenced: 131,
  warnings: [],
  engine: { package: 'stats', version: '4.5.1' },
};

describe('ARIMA card', () => {
  it('parses options from untrusted files, clamping orders to whole numbers in range', () => {
    expect(t.parseOptions(null)).toBeNull();
    const o = t.parseOptions({
      series: 'y',
      order: [2.4, 9, 'x'],
      seasonal: [1, 5],
      period: '12',
      method: 'nope',
      transform: 'log',
      interventions: ['shift', 3],
      h: 500,
      level: 120,
      lags: 0,
      mean: false,
    })!;
    expect(o.order).toEqual([2, 2, 0]);
    expect(o.seasonal).toEqual([1, 1, 0]);
    // (text from a file is not a number)
    expect(o.period).toBe(1);
    expect(o.method).toBe('CSS-ML');
    expect(o.transform).toBe('log');
    expect(o.interventions).toEqual(['shift']);
    expect([o.h, o.level, o.lags, o.mean]).toEqual([120, 99.9, 1, false]);
  });

  it('needs a series, a period for a seasonal part, and no forecasts with interventions', () => {
    expect(t.blocked(base, ctx)).toMatch(/series/);
    expect(t.blocked({ ...ok, interventions: ['y'] }, ctx)).toMatch(/cannot also be/);
    expect(t.blocked({ ...ok, seasonal: [0, 1, 1], period: 1 }, ctx)).toMatch(/period of 2/);
    expect(t.blocked({ ...ok, interventions: ['shift'] }, ctx)).toMatch(/future values/);
    expect(t.blocked({ ...ok, interventions: ['shift'], h: 0 }, ctx)).toBeNull();
    expect(t.blocked({ ...ok, series: 'nope' }, ctx)).toMatch(/nope/);
    expect(t.blocked(ok, ctx)).toBeNull();
  });

  it('changes its fingerprint with every setting that reaches R', () => {
    const fp = t.fingerprint(ok, ctx);
    for (const o of [
      { ...ok, transform: 'log' as const },
      { ...ok, order: [1, 1, 0] as [number, number, number] },
      { ...ok, seasonal: [0, 0, 1] as [number, number, number] },
      { ...ok, period: 4 },
      { ...ok, mean: false },
      { ...ok, method: 'ML' as const },
      { ...ok, interventions: ['shift'] },
      { ...ok, h: 3 },
      { ...ok, level: 90 },
      { ...ok, backtransform: 'mean' as const },
      { ...ok, lags: 10 },
    ])
      expect(t.fingerprint(o, ctx)).not.toBe(fp);
  });

  it('shows the model, estimates, fit, Ljung–Box, correlograms and forecasts', () => {
    const html = renderToStaticMarkup(<t.View result={result} options={base} current />);
    expect(html).toContain('ARIMA(0,1,1)(0,1,1)12 of log(passengers)');
    expect(html).toContain('Seasonal MA(1)');
    expect(html).toContain('-0.402');
    expect(html).toContain('29.4935');
    // (lag 1 beyond 1.96 SE: starred)
    expect(html).toContain('-0.341 *');
    expect(html).toContain('450.7261');
    expect(html).toContain('the mean, exp(μ + SE²/2)');
  });
});
