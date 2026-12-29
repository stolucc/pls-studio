// Chart card: a histogram, scatterplot, box plot or bar chart of columns of
// the dataset, drawn in the browser (no R) and exportable like every chart.

import { useMemo } from 'react';
import { ChartFrame, type AxisLabels } from '../components/ChartFrame';
import type { Dataset } from '../engine/types';
import { fmt } from '../format';
import {
  boxStats,
  counts,
  groupsOf,
  histogram,
  olsLine,
  type BinRule,
  type BoxQuartiles,
  type BoxStats,
  type HistogramBin,
} from './chartStats';
import {
  Choice,
  clampNum,
  ColumnSelect,
  columnsFingerprint,
  flag,
  isObj,
  missingColumns,
  name,
  oneOf,
  rawData,
} from './common';
import type { AnalysisType, OptionsProps } from './types';
import type { FigureSpec, GgLayer } from '../figure/ggplot';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { seriesColor } from '../figure/palette';
import { PlotPanel } from '../figure/panel';

export type ChartKind = 'histogram' | 'scatter' | 'box' | 'bar';
export interface ChartOptions {
  kind: ChartKind;
  x: string;
  y: string;
  group: string;
  bins: number;
  /** Histograms: round widths with bins closed on the left, or R's hist() (pretty() breaks, closed on the right). */
  binRule: BinRule;
  /** Box plots: Tukey's hinges (R's boxplot()) or type-7 quartiles (ggplot2). */
  boxQuartiles: BoxQuartiles;
  fit: boolean;
}
export type ChartResult =
  | {
      kind: 'histogram';
      x: string;
      bins: HistogramBin[];
      n: number;
      mean: number;
      sd: number;
      binRule: BinRule;
    }
  | {
      kind: 'scatter';
      x: string;
      y: string;
      group: string;
      groups: string[];
      points: { x: number; y: number; g: number }[];
      n: number;
      omitted: number;
      fit: { slope: number; intercept: number; r: number; n: number } | null;
    }
  | { kind: 'box'; x: string; group: string; boxes: BoxStats[]; quartiles: BoxQuartiles }
  | { kind: 'bar'; x: string; bars: { label: string; count: number }[]; n: number };

export const MAX_POINTS = 5000;
/** The chart kinds (each computes its own statistics: bins, OLS line, quartiles, counts). */
export const CHART_KINDS = ['histogram', 'scatter', 'box', 'bar'] as const;
const KINDS: readonly (readonly [ChartKind, string])[] = [
  ['histogram', 'Histogram'],
  ['scatter', 'Scatterplot'],
  ['box', 'Box plot'],
  ['bar', 'Bar chart'],
];
/** The chart kinds the data can draw (the chosen kind stays listed, so a saved card keeps its choice). */
export function chartKindsFor(numeric: number, counted: number, current: ChartKind) {
  const can: Record<ChartKind, boolean> = {
    histogram: numeric >= 1,
    box: numeric >= 1,
    scatter: numeric >= 2,
    bar: counted >= 1,
  };
  return KINDS.filter(([k]) => can[k] || k === current);
}

const KIND_NAME: Record<ChartKind, string> = {
  histogram: 'Histogram',
  scatter: 'Scatterplot',
  box: 'Box plot',
  bar: 'Bar chart',
};

const isText = (d: Dataset, n: string) => !!d.categories?.[n];
/** At most this many groups (a box or a colour each), text or numeric. */
const MAX_GROUPS = 12;
/** At most this many bars: a text column's categories (a numeric column: MAX_GROUPS values). */
const MAX_BARS = 30;
/** Columns usable as groups: two to MAX_GROUPS distinct values (a text column with more is refused, not ignored). */
const groupable = (d: Dataset, n: string) => (groupsOf(d, n, MAX_GROUPS)?.length ?? 0) >= 2;
/** Columns a bar chart can count: a text column with at most MAX_BARS categories, or a groupable numeric one. */
const countable = (d: Dataset, n: string) =>
  isText(d, n) ? groupsOf(d, n, MAX_BARS) !== null : groupable(d, n);

function ChartOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<ChartOptions>) {
  const d = rawData(ctx);
  const columns = d?.names ?? [];
  // (scanning every column for distinct values once per dataset, not per keystroke)
  const { numeric, groups, counted } = useMemo(
    () =>
      d
        ? {
            numeric: d.names.filter((n) => !isText(d, n)),
            groups: d.names.filter((n) => groupable(d, n)),
            counted: d.names.filter((n) => countable(d, n)),
          }
        : { numeric: [], groups: [], counted: [] },
    [d],
  );
  if (!d || !columns.length) return <div className="empty-results">Import raw data first.</div>;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Chart"
        value={o.kind}
        onChange={(kind) => set({ ...o, kind })}
        options={chartKindsFor(numeric.length, counted.length, o.kind)}
        hint={
          !counted.length && o.kind !== 'bar'
            ? 'No bar chart: no column has few enough distinct values to count (text with at most 30 categories, or numbers with 2 to 12 values).'
            : undefined
        }
      />
      {o.kind === 'bar' ? (
        <ColumnSelect
          id="chart-x"
          label="Variable (categories)"
          value={o.x}
          columns={counted}
          onChange={(x) => set({ ...o, x })}
        />
      ) : (
        <ColumnSelect
          id="chart-x"
          label={o.kind === 'scatter' ? 'Horizontal axis (x)' : 'Variable'}
          value={o.x}
          columns={numeric}
          exclude={[o.y]}
          onChange={(x) => set({ ...o, x })}
        />
      )}
      {o.kind === 'scatter' && (
        <ColumnSelect
          id="chart-y"
          label="Vertical axis (y)"
          value={o.y}
          columns={numeric}
          exclude={[o.x]}
          onChange={(y) => set({ ...o, y })}
        />
      )}
      {(o.kind === 'scatter' || o.kind === 'box') && (
        <ColumnSelect
          id="chart-group"
          label={o.kind === 'box' ? 'One box per group (optional)' : 'Colour by group (optional)'}
          value={o.group}
          columns={groups}
          exclude={[o.x, o.y]}
          onChange={(group) => set({ ...o, group })}
          optional="No grouping"
        />
      )}
      {o.kind === 'histogram' && (
        <label className="field-inline">
          Bins
          <input
            className="input num"
            type="number"
            min={0}
            max={200}
            value={o.bins || ''}
            placeholder="auto"
            onChange={(e) =>
              set({
                ...o,
                bins: Math.max(0, Math.min(200, Math.round(Number(e.target.value) || 0))),
              })
            }
          />
          <span className="hint">0 or empty: Sturges’ rule, rounded to a round bin width.</span>
        </label>
      )}
      {o.kind === 'histogram' && (
        <Choice
          label="Bin edges"
          value={o.binRule}
          onChange={(binRule) => set({ ...o, binRule })}
          options={[
            ['round', 'Round widths, closed on the left'],
            ['r', 'As R’s hist(), closed on the right'],
          ]}
          hint={
            o.binRule === 'r'
              ? 'R’s hist(): breaks from pretty() (widths 1, 2 or 5 × 10^k), each bin (a, b], the first [a, b]. A value on an edge counts in the bin below it.'
              : 'Widths 1, 2, 2.5 or 5 × 10^k, each bin [a, b), the last [a, b]. A value on an edge counts in the bin above it; R’s hist() counts it below.'
          }
        />
      )}
      {o.kind === 'box' && (
        <Choice
          label="Box edges"
          value={o.boxQuartiles}
          onChange={(boxQuartiles) => set({ ...o, boxQuartiles })}
          options={[
            ['hinges', 'Tukey’s hinges (R’s boxplot())'],
            ['type7', 'Quartiles, type 7 (ggplot2)'],
            ['type6', 'Quartiles at (n + 1)p, type 6 (Minitab, SPSS percentiles)'],
          ]}
          hint="Tukey (1977) draws the box from hinge to hinge: the medians of the lower and upper halves of the data, as R’s boxplot() and fivenum(). ggplot2 uses quantile(type = 7); Minitab, SPSS’s percentiles and textbooks such as Kline (2011) the quartiles at position (n + 1)p, quantile(type = 6). They differ for some sample sizes; the whiskers and outliers follow the box."
        />
      )}
      {o.kind === 'scatter' && (
        <label className="check">
          <input
            type="checkbox"
            checked={o.fit}
            onChange={(e) => set({ ...o, fit: e.target.checked })}
          />{' '}
          Least-squares line and correlation
        </label>
      )}
    </fieldset>
  );
}

export const W = 520;
export const H = 320;
export const pad = { l: 56, r: 16, t: 14, b: 44 };
const ticks = (lo: number, hi: number, k = 5) =>
  Array.from({ length: k + 1 }, (_, i) => lo + ((hi - lo) * i) / k);
/** A tick label with as many decimals as the axis span needs (none from 1000), trailing zeros dropped. */
const tickText = (v: number, span: number) => {
  let digits = 2;
  if (Math.abs(v) >= 1000 || span >= 1000) digits = 0;
  else if (span >= 10) digits = 1;
  return v.toFixed(digits).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m));
};

export function Axes({
  xs,
  ys,
  xTitle,
  yTitle,
  xTick,
  yTick,
}: {
  xs: [number, number];
  ys: [number, number];
  xTitle: string;
  yTitle: string;
  xTick?: (v: number) => string;
  yTick?: (v: number) => string;
}) {
  const sx = (v: number) => pad.l + ((v - xs[0]) / (xs[1] - xs[0] || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((ys[1] - v) / (ys[1] - ys[0] || 1)) * (H - pad.t - pad.b);
  return (
    <>
      {ticks(ys[0], ys[1]).map((v) => (
        <g key={`y${v}`}>
          <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
          <text x={pad.l - 6} y={sy(v) + 4} textAnchor="end">
            {(yTick ?? ((t) => tickText(t, ys[1] - ys[0])))(v)}
          </text>
        </g>
      ))}
      {ticks(xs[0], xs[1]).map((v) => (
        <text key={`x${v}`} x={sx(v)} y={H - pad.b + 16} textAnchor="middle">
          {(xTick ?? ((t) => tickText(t, xs[1] - xs[0])))(v)}
        </text>
      ))}
      <text
        x={pad.l + (W - pad.l - pad.r) / 2}
        y={H - 4}
        textAnchor="middle"
        className="axis-title"
      >
        {xTitle}
      </text>
      <text
        transform={`translate(12 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
        textAnchor="middle"
        className="axis-title"
      >
        {yTitle}
      </text>
    </>
  );
}

function ChartView({ r }: { r: ChartResult }) {
  const id = `chart:${r.kind}:${r.x}${'y' in r ? `:${r.y}` : ''}`;
  if (r.kind === 'histogram') {
    if (!r.bins.length) return <div className="empty-results">No values to chart.</div>;
    const xs: [number, number] = [r.bins[0].from, r.bins[r.bins.length - 1].to];
    const yMax = Math.max(...r.bins.map((b) => b.count)) * 1.05 || 1;
    const sx = (v: number) => pad.l + ((v - xs[0]) / (xs[1] - xs[0] || 1)) * (W - pad.l - pad.r);
    const sy = (v: number) => pad.t + ((yMax - v) / yMax) * (H - pad.t - pad.b);
    return (
      <ChartFrame
        id={id}
        name={`histogram-${r.x}`}
        width={W}
        height={H}
        defaults={{ x: r.x, y: 'Count' }}
        figure={(labels) => ({
          title: `Histogram of ${r.x}`,
          x: { title: labels.x, limits: xs },
          y: { title: labels.y, limits: [0, yMax] },
          width: W,
          height: H,
          layers: [
            {
              geom: 'rect',
              color: ACCENT,
              alpha: 0.8,
              xmin: r.bins.map((b) => b.from),
              xmax: r.bins.map((b) => b.to),
              ymin: r.bins.map(() => 0),
              ymax: r.bins.map((b) => b.count),
            },
          ],
        })}
        caption={
          <span className="hint">
            n = {r.n}, mean {fmt(r.mean)}, SD {fmt(r.sd)}; {r.bins.length} bins of width{' '}
            {fmt(r.bins[0].to - r.bins[0].from, 3)}.
          </span>
        }
      >
        {(labels) => (
          <svg
            className="mc-chart data-chart"
            width={W}
            height={H}
            role="img"
            aria-label={`Histogram of ${r.x}`}
          >
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
            <Axes
              xs={xs}
              ys={[0, yMax]}
              xTitle={labels.x}
              yTitle={labels.y}
              yTick={(v) => v.toFixed(0)}
            />
            {r.bins.map((b) => (
              <rect
                key={b.from}
                className="bar"
                x={sx(b.from) + 0.5}
                y={sy(b.count)}
                width={Math.max(1, sx(b.to) - sx(b.from) - 1)}
                height={sy(0) - sy(b.count)}
              >
                <title>{`${fmt(b.from, 3)} – ${fmt(b.to, 3)}: ${b.count}`}</title>
              </rect>
            ))}
          </svg>
        )}
      </ChartFrame>
    );
  }
  if (r.kind === 'bar') {
    const yMax = Math.max(...r.bars.map((b) => b.count)) * 1.05 || 1;
    const bw = (W - pad.l - pad.r) / r.bars.length;
    const sy = (v: number) => pad.t + ((yMax - v) / yMax) * (H - pad.t - pad.b);
    return (
      <ChartFrame
        id={id}
        name={`bar-${r.x}`}
        width={W}
        height={H}
        defaults={{ x: r.x, y: 'Count' }}
        caption={
          <span className="hint">
            n = {r.n} in {r.bars.length} categories.
          </span>
        }
      >
        {(labels) => (
          <svg
            className="mc-chart data-chart"
            width={W}
            height={H}
            role="img"
            aria-label={`Bar chart of ${r.x}`}
          >
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
            {ticks(0, yMax).map((v) => (
              <g key={v}>
                <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
                <text x={pad.l - 6} y={sy(v) + 4} textAnchor="end">
                  {v.toFixed(0)}
                </text>
              </g>
            ))}
            {r.bars.map((b, i) => (
              <g key={b.label}>
                <rect
                  className="bar"
                  x={pad.l + i * bw + bw * 0.15}
                  y={sy(b.count)}
                  width={bw * 0.7}
                  height={sy(0) - sy(b.count)}
                >
                  <title>{`${b.label}: ${b.count}`}</title>
                </rect>
                <text x={pad.l + i * bw + bw / 2} y={H - pad.b + 16} textAnchor="middle">
                  {b.label.length > 12 ? `${b.label.slice(0, 11)}…` : b.label}
                </text>
              </g>
            ))}
            <text
              x={pad.l + (W - pad.l - pad.r) / 2}
              y={H - 4}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.x}
            </text>
            <text
              transform={`translate(12 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.y}
            </text>
          </svg>
        )}
      </ChartFrame>
    );
  }
  if (r.kind === 'box') {
    if (!r.boxes.length) return <div className="empty-results">No values to chart.</div>;
    const all = r.boxes.flatMap((b) => [b.lo, b.hi, ...b.outliers]);
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of all) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const m = (hi - lo || 1) * 0.05;
    const ys: [number, number] = [lo - m, hi + m];
    const bw = (W - pad.l - pad.r) / r.boxes.length;
    const sy = (v: number) => pad.t + ((ys[1] - v) / (ys[1] - ys[0] || 1)) * (H - pad.t - pad.b);
    return (
      <ChartFrame
        id={id}
        name={`box-${r.x}`}
        width={W}
        height={H}
        defaults={{ x: r.group || '', y: r.x }}
        caption={
          <span className="hint">
            Boxes: {r.quartiles === 'hinges' ? 'Tukey’s hinges' : 'quartiles (type 7)'} and median;
            whiskers: last values within 1.5 × the box’s height; dots: outliers.{' '}
            {r.boxes.map((b) => `${b.label}: n = ${b.n}, median ${fmt(b.median)}`).join('; ')}.
          </span>
        }
      >
        {(labels) => (
          <svg
            className="mc-chart data-chart"
            width={W}
            height={H}
            role="img"
            aria-label={`Box plot of ${r.x}`}
          >
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
            {ticks(ys[0], ys[1]).map((v) => (
              <g key={v}>
                <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
                <text x={pad.l - 6} y={sy(v) + 4} textAnchor="end">
                  {tickText(v, ys[1] - ys[0])}
                </text>
              </g>
            ))}
            {r.boxes.map((b, i) => {
              const cx = pad.l + i * bw + bw / 2;
              const half = Math.min(40, bw * 0.3);
              return (
                <g key={b.label}>
                  <line className="whisker" x1={cx} x2={cx} y1={sy(b.hi)} y2={sy(b.q3)} />
                  <line className="whisker" x1={cx} x2={cx} y1={sy(b.q1)} y2={sy(b.lo)} />
                  <line
                    className="whisker"
                    x1={cx - half / 2}
                    x2={cx + half / 2}
                    y1={sy(b.hi)}
                    y2={sy(b.hi)}
                  />
                  <line
                    className="whisker"
                    x1={cx - half / 2}
                    x2={cx + half / 2}
                    y1={sy(b.lo)}
                    y2={sy(b.lo)}
                  />
                  <rect
                    className="box"
                    x={cx - half}
                    y={sy(b.q3)}
                    width={half * 2}
                    height={Math.max(1, sy(b.q1) - sy(b.q3))}
                  />
                  <line
                    className="median"
                    x1={cx - half}
                    x2={cx + half}
                    y1={sy(b.median)}
                    y2={sy(b.median)}
                  />
                  {b.outliers.map((v, k) => (
                    <circle key={k} className="dot" cx={cx} cy={sy(v)} r={3} />
                  ))}
                  {r.boxes.length > 1 && (
                    <text x={cx} y={H - pad.b + 16} textAnchor="middle">
                      {b.label.length > 12 ? `${b.label.slice(0, 11)}…` : b.label}
                    </text>
                  )}
                </g>
              );
            })}
            <text
              x={pad.l + (W - pad.l - pad.r) / 2}
              y={H - 4}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.x}
            </text>
            <text
              transform={`translate(12 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.y}
            </text>
          </svg>
        )}
      </ChartFrame>
    );
  }
  return <Scatter r={r} id={id} />;
}

/** The chart colours ggplot2 draws with: the app's accent and the fitted line's red (styles.css). */
const ACCENT = '#4f46e5';
const FIT_COLOR = '#d93b2f';

/** The scatterplot for ggplot2: the points of each group (named as in the legend) and the fitted line. */
function scatterFigure(
  r: Extract<ChartResult, { kind: 'scatter' }>,
  xs: [number, number],
  ys: [number, number],
  labels: AxisLabels,
): FigureSpec {
  const grouped = r.groups.length > 1;
  const groups = grouped ? r.groups : [r.fit ? 'Observations' : ''];
  const points = groups.map((g, i): GgLayer => {
    const mine = r.points.filter((p) => (grouped ? p.g === i : true));
    return {
      geom: 'point',
      series: g,
      color: seriesColor(i),
      x: mine.map((p) => p.x),
      y: mine.map((p) => p.y),
    };
  });
  const f = r.fit;
  return {
    title: `Scatterplot of ${r.y} against ${r.x}`,
    x: { title: labels.x, limits: xs },
    y: { title: labels.y, limits: ys },
    width: W,
    height: H,
    layers: [
      ...points,
      ...(f
        ? [
            {
              geom: 'line' as const,
              series: 'Least squares',
              color: FIT_COLOR,
              x: xs,
              y: xs.map((x) => f.intercept + f.slope * x),
            },
          ]
        : []),
    ],
  };
}

function Scatter({ r, id }: { r: Extract<ChartResult, { kind: 'scatter' }>; id: string }) {
  const { xs, ys } = useMemo(() => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of r.points) {
      if (p.x < x0) x0 = p.x;
      if (p.x > x1) x1 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.y > y1) y1 = p.y;
    }
    const pad5 = (lo: number, hi: number): [number, number] => {
      const m = (hi - lo || 1) * 0.05;
      return [lo - m, hi + m];
    };
    return { xs: pad5(x0, x1), ys: pad5(y0, y1) };
  }, [r.points]);
  if (!r.points.length) return <div className="empty-results">No complete pairs to chart.</div>;
  const sx = (v: number) => pad.l + ((v - xs[0]) / (xs[1] - xs[0] || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((ys[1] - v) / (ys[1] - ys[0] || 1)) * (H - pad.t - pad.b);
  const f = r.fit;
  // The legend names every colour: the groups (or the points, when there are none) and the fitted line.
  const legend: LegendItem[] = [
    ...(r.groups.length > 1
      ? r.groups.map((g, i) => ({ label: g, color: seriesColor(i), mark: 'dot' as const }))
      : f
        ? [{ label: 'Observations', color: seriesColor(0), mark: 'dot' as const }]
        : []),
    ...(f ? [{ label: 'Least squares', color: 'var(--bad)', mark: 'line' as const }] : []),
  ];
  const lh = legendHeight(legend, W - pad.l - pad.r);
  return (
    <ChartFrame
      id={id}
      name={`scatter-${r.x}-${r.y}`}
      width={W}
      height={H + lh}
      defaults={{ x: r.x, y: r.y }}
      figure={(labels) => scatterFigure(r, xs, ys, labels)}
      caption={
        <span className="hint">
          n = {r.n} pairs{r.omitted ? ` (${r.omitted} not drawn)` : ''}
          {f
            ? `; least squares: ${r.y} = ${fmt(f.intercept)} + ${fmt(f.slope)} × ${r.x}, r = ${fmt(f.r)}`
            : ''}
          .
        </span>
      }
    >
      {(labels) => (
        <svg
          className="mc-chart data-chart"
          width={W}
          height={H + lh}
          role="img"
          aria-label={`Scatterplot of ${r.y} against ${r.x}`}
        >
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <g transform={`translate(0 ${lh})`}>
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
            <Axes xs={xs} ys={ys} xTitle={labels.x} yTitle={labels.y} />
            {r.points.map((p, i) => (
              <circle
                key={i}
                className="dot"
                cx={sx(p.x)}
                cy={sy(p.y)}
                r={3}
                style={{ fill: seriesColor(p.g) }}
              />
            ))}
            {f && (
              <line
                className="fit-line"
                x1={sx(xs[0])}
                y1={sy(f.intercept + f.slope * xs[0])}
                x2={sx(xs[1])}
                y2={sy(f.intercept + f.slope * xs[1])}
              />
            )}
          </g>
        </svg>
      )}
    </ChartFrame>
  );
}

/** The columns a chart reads. */
export const chartColumns = (o: ChartOptions) =>
  [
    o.x,
    ...(o.kind === 'scatter' ? [o.y] : []),
    ...((o.kind === 'scatter' || o.kind === 'box') && o.group ? [o.group] : []),
  ].filter(Boolean);

export function chartResult(o: ChartOptions, d: Dataset): ChartResult {
  const col = (n: string) => d.cols[d.names.indexOf(n)];
  if (o.kind === 'histogram')
    return {
      kind: 'histogram',
      x: o.x,
      ...histogram(col(o.x), o.bins, o.binRule),
      binRule: o.binRule,
    };
  if (o.kind === 'bar') {
    const bars = counts(d, o.x, MAX_BARS) ?? [];
    return { kind: 'bar', x: o.x, bars, n: bars.reduce((s, b) => s + b.count, 0) };
  }
  const groups = o.group ? groupsOf(d, o.group, MAX_GROUPS) : null;
  if (o.kind === 'box') {
    const x = col(o.x);
    const boxes = groups
      ? groups.flatMap((g) => {
          const gc = col(o.group);
          const b = boxStats(
            Array.from(x).filter((_, i) => gc[i] === g.value),
            g.label,
            o.boxQuartiles,
          );
          return b ? [b] : [];
        })
      : [boxStats(x, o.x, o.boxQuartiles)].filter((b): b is BoxStats => !!b);
    return { kind: 'box', x: o.x, group: o.group, boxes, quartiles: o.boxQuartiles };
  }
  const x = col(o.x);
  const y = col(o.y);
  const gc = groups ? col(o.group) : null;
  const points: { x: number; y: number; g: number }[] = [];
  let complete = 0;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue;
    complete++;
    if (points.length < MAX_POINTS)
      points.push({
        x: x[i],
        y: y[i],
        g:
          gc && groups
            ? Math.max(
                0,
                groups.findIndex((g) => g.value === gc[i]),
              )
            : 0,
      });
  }
  return {
    kind: 'scatter',
    x: o.x,
    y: o.y,
    group: o.group,
    groups: groups ? groups.map((g) => g.label) : [],
    points,
    n: complete,
    omitted: complete - points.length,
    fit: o.fit ? olsLine(x, y) : null,
  };
}

export const chartAnalysis: AnalysisType<ChartOptions, ChartResult> = {
  id: 'chart',
  title: 'Chart',
  sub: 'histogram, scatterplot, box plot or bar chart of the data',
  group: 'Data',
  entries: [
    {
      title: 'Histogram',
      sub: 'distribution of one variable',
      options: (o) => ({ ...o, kind: 'histogram' }),
    },
    {
      title: 'Scatterplot',
      sub: 'two variables, with a least-squares line',
      options: (o) => ({ ...o, kind: 'scatter', fit: true }),
    },
    {
      title: 'Box plot',
      sub: 'quartiles and outliers, per group',
      options: (o) => ({ ...o, kind: 'box' }),
    },
    {
      title: 'Bar chart',
      sub: 'counts of a categorical variable',
      options: (o) => ({ ...o, kind: 'bar' }),
    },
  ],
  cardTitle: (o) =>
    `${KIND_NAME[o.kind]}${o.x ? `: ${o.x}${o.kind === 'scatter' && o.y ? ` and ${o.y}` : ''}` : ''}`,
  defaults: () => ({
    kind: 'histogram',
    x: '',
    y: '',
    group: '',
    bins: 0,
    binRule: 'round',
    boxQuartiles: 'hinges',
    fit: true,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          kind: oneOf(raw.kind, CHART_KINDS, 'histogram'),
          x: name(raw.x),
          y: name(raw.y),
          group: name(raw.group),
          bins: clampNum(raw.bins, 0, 200, 0, true),
          binRule: oneOf(raw.binRule, ['round', 'r'] as const, 'round'),
          boxQuartiles: oneOf(raw.boxQuartiles, ['hinges', 'type7', 'type6'] as const, 'hinges'),
          fit: flag(raw.fit),
        }
      : null,
  Options: ChartOptionsForm,
  View: ({ result }) => <ChartView r={result} />,
  blocked: (o, ctx) => {
    const d = rawData(ctx);
    if (!d) return 'Charts need raw data.';
    if (!o.x) return 'Choose a variable.';
    if (o.kind === 'scatter' && !o.y) return 'Choose the variable for the vertical axis.';
    if (o.kind === 'scatter' && o.x === o.y) return 'Choose two different variables.';
    const missing = missingColumns(ctx, chartColumns(o), 'The chart');
    if (missing) return missing;
    if (o.kind === 'bar')
      return countable(d, o.x)
        ? null
        : `“${o.x}” has too many distinct values for a bar chart (at most ${isText(d, o.x) ? MAX_BARS : MAX_GROUPS}); try a histogram.`;
    for (const n of [o.x, ...(o.kind === 'scatter' ? [o.y] : [])])
      if (isText(d, n))
        return `“${n}” is a text column; choose a numeric variable${o.kind === 'histogram' ? ', or a bar chart' : ''}.`;
    if (o.group && !groupable(d, o.group))
      return `“${o.group}” has too many distinct values to group by (at most ${MAX_GROUPS}).`;
    return null;
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, chartColumns(o), [
      o.kind,
      o.bins,
      o.fit ? 1 : 0,
      o.binRule,
      o.boxQuartiles,
    ]),
  run: async (o, ctx) => chartResult(o, rawData(ctx)!),
  summary: (o) => {
    const y = o.kind === 'scatter' ? ` and ${o.y || '…'}` : '';
    // (only scatter plots and box plots are split by a group)
    const grouped = o.group && (o.kind === 'scatter' || o.kind === 'box');
    return `${KIND_NAME[o.kind].toLowerCase()} of ${o.x || '…'}${y}${grouped ? ` by ${o.group}` : ''}`;
  },
};
