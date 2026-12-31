// ARIMA models of one series (R/timeseries.R, base R stats::arima), the Box–Jenkins way: identification by the
// correlograms of the differenced series, estimation (with seasonal and intervention terms), the Ljung–Box test of
// the residuals, and forecasts with their limits. Checked against the NIST/SEMATECH e-Handbook's airline example.

import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { clampStrict } from '../parse';
import type { ArimaInput, ArimaResult } from '../rengine/timeseries';
import {
  Choice,
  ColumnSelect,
  columnsFingerprint,
  isObj,
  missingColumns,
  name,
  names,
  NumField,
  oneOf,
  rawData,
} from './common';
import type { AnalysisType, OptionsProps } from './types';
import { ArimaCharts } from './cardCharts';

export type ArimaOptions = ArimaInput;

const TRANSFORMS: [ArimaInput['transform'], string][] = [
  ['none', 'None'],
  ['log', 'Natural log'],
];
const METHODS: [ArimaInput['method'], string][] = [
  ['CSS-ML', 'Maximum likelihood, started from CSS (R’s default)'],
  ['ML', 'Maximum likelihood'],
  ['CSS', 'Conditional sum of squares'],
];
const BACK: [ArimaInput['backtransform'], string][] = [
  ['median', 'Median: exp(forecast)'],
  ['mean', 'Mean: exp(forecast + variance/2)'],
];

type Triple = [number, number, number];
const orders = (v: unknown, hi: Triple): Triple => {
  const a = Array.isArray(v) ? v : [];
  return [0, 1, 2].map((k) => clampStrict(a[k], 0, hi[k], 0, true)) as Triple;
};
const ORDER_MAX: Triple = [10, 2, 10];
const SEASONAL_MAX: Triple = [3, 1, 3];

function ArimaForm({ options: o, set, ctx, disabled }: OptionsProps<ArimaOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  const setOrder = (k: number, v: number) => {
    const order = [...o.order] as Triple;
    order[k] = v;
    set({ ...o, order });
  };
  const setSeasonal = (k: number, v: number) => {
    const seasonal = [...o.seasonal] as Triple;
    seasonal[k] = v;
    set({ ...o, seasonal });
  };
  const seasonalUsed = o.seasonal.some((x) => x > 0);
  const differenced = o.order[1] + o.seasonal[1] > 0;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <ColumnSelect
        id="arima-series"
        label="Series (the rows in time order)"
        value={o.series}
        columns={numeric}
        exclude={o.interventions}
        onChange={(series) => set({ ...o, series })}
      />
      <Choice
        label="Transform"
        value={o.transform}
        onChange={(transform) => set({ ...o, transform })}
        options={TRANSFORMS}
      />
      <div className="row3">
        <NumField
          id="arima-p"
          label="AR order p"
          value={o.order[0]}
          lo={0}
          hi={10}
          int
          onChange={(v) => setOrder(0, v)}
        />
        <NumField
          id="arima-d"
          label="Differencing d"
          value={o.order[1]}
          lo={0}
          hi={2}
          int
          onChange={(v) => setOrder(1, v)}
        />
        <NumField
          id="arima-q"
          label="MA order q"
          value={o.order[2]}
          lo={0}
          hi={10}
          int
          onChange={(v) => setOrder(2, v)}
        />
      </div>
      <div className="row3">
        <NumField
          id="arima-sp"
          label="Seasonal AR P"
          value={o.seasonal[0]}
          lo={0}
          hi={3}
          int
          onChange={(v) => setSeasonal(0, v)}
        />
        <NumField
          id="arima-sd"
          label="Seasonal differencing D"
          value={o.seasonal[1]}
          lo={0}
          hi={1}
          int
          onChange={(v) => setSeasonal(1, v)}
        />
        <NumField
          id="arima-sq"
          label="Seasonal MA Q"
          value={o.seasonal[2]}
          lo={0}
          hi={3}
          int
          onChange={(v) => setSeasonal(2, v)}
        />
      </div>
      <div className="row2">
        <NumField
          id="arima-period"
          label="Period (values per season)"
          value={o.period}
          lo={1}
          hi={366}
          int
          onChange={(period) => set({ ...o, period })}
        />
        <NumField
          id="arima-lags"
          label="Lags (correlograms, Ljung–Box)"
          value={o.lags}
          lo={1}
          hi={200}
          int
          onChange={(lags) => set({ ...o, lags })}
        />
      </div>
      {!differenced && (
        <div className="field">
          <label className="check">
            <input
              type="checkbox"
              checked={o.mean}
              onChange={(e) => set({ ...o, mean: e.target.checked })}
            />{' '}
            Include a constant (the series’ mean)
          </label>
        </div>
      )}
      <Choice
        label="Estimation"
        value={o.method}
        onChange={(method) => set({ ...o, method })}
        options={METHODS}
      />
      <OrderedPicker
        label="Interventions (regressors: step or pulse codes)"
        columns={numeric.filter((n) => n !== o.series)}
        value={o.interventions}
        onChange={(interventions) => set({ ...o, interventions })}
      />
      <div className="row2">
        <NumField
          id="arima-h"
          label="Forecasts"
          value={o.h}
          lo={0}
          hi={120}
          int
          onChange={(h) => set({ ...o, h })}
        />
        <NumField
          id="arima-level"
          label="Forecast limits (%)"
          value={o.level}
          lo={50}
          hi={99.9}
          step={1}
          onChange={(level) => set({ ...o, level })}
        />
      </div>
      {o.transform === 'log' && (
        <Choice
          label="Forecasts back from the log"
          value={o.backtransform}
          onChange={(backtransform) => set({ ...o, backtransform })}
          options={BACK}
          hint="The median keeps the limits’ centre; the mean (a lognormal’s expected value) adds half each step’s forecast variance."
        />
      )}
      <div className="hint">
        Choose the orders from the correlograms (shown with the results): an AR(p) has a partial
        autocorrelation that cuts off after lag p, an MA(q) an autocorrelation that cuts off after
        lag q.{seasonalUsed && o.period < 2 ? ' A seasonal part needs a period of 2 or more.' : ''}
        {o.interventions.length && o.h > 0
          ? ' Forecasts need the interventions’ future values: set Forecasts to 0.'
          : ''}
      </div>
    </fieldset>
  );
}

const PARAMETER_NAMES: Record<string, string> = {
  intercept: 'Constant (mean)',
};
const parameterName = (p: string) => {
  const m = /^(s?)(ar|ma)(\d+)$/.exec(p);
  if (m) return `${m[1] ? 'Seasonal ' : ''}${m[2].toUpperCase()}(${m[3]})`;
  return PARAMETER_NAMES[p] ?? p;
};

function modelName(r: ArimaResult): string {
  const [p, d, q] = r.order;
  const [P, D, Q] = r.seasonal;
  const seasonal = P + D + Q > 0 ? `(${P},${D},${Q})${r.period}` : '';
  return `ARIMA(${p},${d},${q})${seasonal}`;
}

function ArimaView({ r }: { r: ArimaResult }) {
  const estimates: Row[] = r.estimates.map((e) => [
    c(parameterName(e.parameter)),
    c(e.estimate),
    c(e.se ?? null),
    c(e.z ?? null, undefined, 3),
    e.p === undefined ? c(null) : pCell(e.p),
    c(e.se === undefined ? null : e.estimate - 1.96 * e.se),
    c(e.se === undefined ? null : e.estimate + 1.96 * e.se),
  ]);
  const f = r.fit;
  const fit: Row[] = [
    [c('Residual variance σ²'), c(f.sigma2, undefined, 6)],
    [c('Residual SD σ'), c(Math.sqrt(f.sigma2), undefined, 4)],
    [c('Log-likelihood'), c(f.loglik ?? null, undefined, 2)],
    [c('AIC'), c(f.aic ?? null, undefined, 2)],
    [c('AICc'), c(f.aicc ?? null, undefined, 2)],
    [c('BIC'), c(f.bic ?? null, undefined, 2)],
    [c('Values used'), c(f.n, undefined, 0)],
  ];
  const outside = (x: number, se: number) => (Math.abs(x) > 1.96 * se ? ' *' : '');
  const correlogram: Row[] = r.correlogram.map((x, k) => [
    c(x.lag, undefined, 0),
    c(`${x.acf.toFixed(3)}${outside(x.acf, x.se)}`),
    c(x.se),
    c(`${x.pacf.toFixed(3)}${outside(x.pacf, x.pse)}`),
    c(r.residualAcf[k] ?? null),
  ]);
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        {modelName(r)} of {r.transform === 'log' ? `log(${r.series})` : r.series}
        {r.interventions.length ? ` with ${r.interventions.join(', ')}` : ''}
        {r.mean ? ', with a constant' : ''}; {METHODS.find(([m]) => m === r.method)?.[1]}; R{' '}
        {r.engine.version}.
      </p>
      <Table
        title="Estimates"
        file="arima-estimates"
        columns={['Parameter', 'Estimate', 'SE', 'z', 'p', '95% CI lower', 'upper']}
        rows={estimates}
        note="R’s sign convention: MA terms enter as + θ·a(t−1) (SPSS and some books print −θ). Interventions: the change in the series (on the transformed scale) per unit of the column."
      />
      <Table
        title="Fit"
        file="arima-fit"
        columns={['Statistic', 'Value']}
        rows={fit}
        note={
          r.method === 'CSS'
            ? 'Conditional sums of squares give no likelihood, so no information criteria.'
            : undefined
        }
      />
      <Table
        title="Ljung–Box test of the residuals"
        file="arima-ljung"
        columns={['Lags', 'Q', 'df', 'p']}
        rows={[
          [
            c(r.correlogram.length, undefined, 0),
            c(r.ljung.q, undefined, 4),
            c(r.ljung.df, undefined, 0),
            pCell(r.ljung.p),
          ],
        ]}
        note="df = lags − (p + q + P + Q). A large p: no autocorrelation left in the residuals."
      />
      <Table
        title={`Correlograms of the differenced series (${r.differenced} values)`}
        file="arima-correlogram"
        columns={['Lag', 'ACF', 'SE (Bartlett)', 'PACF', 'Residual ACF']}
        rows={correlogram}
        note="* beyond 1.96 SE. The PACF’s SE is 1/√n. The series as the model sees it: transformed and differenced (d, then D at the period)."
      />
      {r.forecasts && (
        <Table
          title="Forecasts"
          file="arima-forecasts"
          columns={[
            'Step',
            'Forecast',
            `${r.level}% lower`,
            'upper',
            r.transform === 'log' ? 'SE (log scale)' : 'SE',
          ]}
          rows={r.forecasts.map((x) => [
            c(x.step, undefined, 0),
            c(x.forecast, undefined, 4),
            c(x.lower, undefined, 4),
            c(x.upper, undefined, 4),
            c(x.se),
          ])}
          note={
            r.transform === 'log'
              ? `Back from the log: limits exp(μ ± z·SE); the forecast is the ${r.backtransform === 'mean' ? 'mean, exp(μ + SE²/2)' : 'median, exp(μ)'}.`
              : 'Limits: forecast ± z·SE.'
          }
        />
      )}
    </div>
  );
}

const arimaColumns = (o: ArimaOptions) => [o.series, ...o.interventions].filter(Boolean);

export const arimaAnalysis: AnalysisType<ArimaOptions, ArimaResult> = {
  id: 'arima',
  title: 'ARIMA (time series)',
  sub: 'Box–Jenkins models with seasonal and intervention terms: correlograms, estimates, Ljung–Box, forecasts',
  group: 'Basic statistics',
  cardTitle: (o) => `ARIMA${o.series ? `: ${o.series}` : ''}`,
  defaults: () => ({
    series: '',
    transform: 'none',
    order: [1, 0, 0],
    seasonal: [0, 0, 0],
    period: 1,
    mean: true,
    method: 'CSS-ML',
    interventions: [],
    h: 12,
    level: 95,
    backtransform: 'median',
    lags: 24,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          series: name(raw.series),
          transform: oneOf(
            raw.transform,
            TRANSFORMS.map(([id]) => id),
            'none',
          ),
          order: orders(raw.order, ORDER_MAX),
          seasonal: orders(raw.seasonal, SEASONAL_MAX),
          period: clampStrict(raw.period, 1, 366, 1, true),
          mean: raw.mean !== false,
          method: oneOf(
            raw.method,
            METHODS.map(([id]) => id),
            'CSS-ML',
          ),
          interventions: names(raw.interventions),
          h: clampStrict(raw.h, 0, 120, 12, true),
          level: clampStrict(raw.level, 50, 99.9, 95),
          backtransform: oneOf(
            raw.backtransform,
            BACK.map(([id]) => id),
            'median',
          ),
          lags: clampStrict(raw.lags, 1, 200, 24, true),
        }
      : null,
  Options: ArimaForm,
  View: ({ result }) => (
    <>
      <ArimaCharts r={result} />
      <ArimaView r={result} />
    </>
  ),
  blocked: (o, ctx) => {
    if (!o.series) return 'Choose the series.';
    if (o.interventions.includes(o.series)) return 'The series cannot also be an intervention.';
    if (o.seasonal.some((x) => x > 0) && o.period < 2)
      return 'A seasonal part needs a period of 2 or more.';
    if (o.interventions.length && o.h > 0)
      return 'Forecasts need the interventions’ future values: set Forecasts to 0.';
    return missingColumns(ctx, arimaColumns(o), 'ARIMA');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, arimaColumns(o), [
      o.transform,
      o.order.join(','),
      o.seasonal.join(','),
      String(o.period),
      o.mean ? 'mean' : 'no-mean',
      o.method,
      String(o.interventions.length),
      String(o.h),
      String(o.level),
      o.backtransform,
      String(o.lags),
    ]),
  run: async (o, ctx) => (await import('../rengine/timeseries')).arimaR(rawData(ctx)!, o),
  script: async (o, ctx) => (await import('../rengine/timeseries')).arimaScriptR(rawData(ctx)!, o),
  summary: (o) => {
    const [P, D, Q] = o.seasonal;
    const s = P + D + Q > 0 ? `(${o.seasonal.join(',')})${o.period}` : '';
    return `${o.series || '…'} · ARIMA(${o.order.join(',')})${s}`;
  },
};
