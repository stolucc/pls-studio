// Result charts shared by the analysis cards that otherwise show only tables: estimates with intervals (caterpillar
// and coefficient plots), horizontal bars, stacked shares of variance, a tile matrix (loadings, missing-data
// patterns), lines with an interval band (forecasts, power curves), lag bars with their bounds (ACF, PACF) and
// labelled points (group centroids). Each draws its key inside the SVG when it has more than one colour, a native
// tooltip (<title>) on every mark, and describes itself to ggplot2 (ChartFrame's figure).

import { ChartFrame } from '../components/ChartFrame';
import { fmt } from '../format';
import type { GgLayer } from '../figure/ggplot';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { NEGATIVE_COLOR, POSITIVE_COLOR, seriesColor, seriesDash } from '../figure/palette';
import { PlotPanel } from '../figure/panel';
import { niceTicks } from '../figure/ticks';

/** A tick's text: whole numbers when every tick is whole, otherwise as many decimals as the tick step needs. */
function tickText(t: number, ticks: readonly number[]): string {
  if (ticks.every((v) => Number.isInteger(v))) return fmt(t, 0);
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : Math.abs(t);
  const decimals = step > 0 ? Math.min(3, Math.max(1, -Math.floor(Math.log10(step) + 1e-9))) : 2;
  return fmt(t, decimals);
}

const CHAR = 6.4;
const ROW_H = 20;

/** Width of the label column: as wide as the longest label (at most 260 px). */
const labelColumn = (labels: string[]) =>
  Math.min(260, Math.ceil(Math.max(4, ...labels.map((s) => s.length)) * CHAR) + 14);

/** The range of the values, widened by 4% (and to include `include`, e.g. 0). */
function span(values: number[], include: number[] = []): [number, number] {
  const all = [...values, ...include].filter(Number.isFinite);
  if (!all.length) return [0, 1];
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (hi === lo) {
    lo -= 0.5;
    hi += 0.5;
  }
  const m = (hi - lo) * 0.04;
  return [lo - m, hi + m];
}

export interface IntervalRow {
  label: string;
  est: number;
  lo?: number | null;
  hi?: number | null;
  /** The series (colour) it belongs to: an index into `series`. */
  group?: number;
}

/**
 * Estimates with intervals, a row each (a caterpillar plot when sorted, a coefficient plot otherwise), with an
 * optional reference line (0, or 1 for odds ratios).
 */
export function IntervalChart({
  id,
  name,
  title,
  rows,
  xTitle,
  reference,
  series,
  caption,
  log,
}: {
  id: string;
  name: string;
  title: string;
  rows: IntervalRow[];
  xTitle: string;
  reference?: number;
  series?: string[];
  caption?: string;
  /** A log scale (ratios). */
  log?: boolean;
}) {
  const tf = (v: number) => (log ? Math.log(v) : v);
  const lw = labelColumn(rows.map((r) => r.label));
  const plotW = 340;
  const legend: LegendItem[] = (series ?? []).map((s, k) => ({
    label: s,
    color: seriesColor(k),
    mark: 'dot',
  }));
  const lh = legend.length > 1 ? legendHeight(legend, lw + plotW) : 0;
  const top = 10 + lh;
  const H = top + rows.length * ROW_H + 40;
  const W = lw + plotW + 16;
  const vals = rows
    .flatMap((r) => [r.est, r.lo ?? r.est, r.hi ?? r.est])
    .filter((v) => !log || v > 0);
  const [lo, hi] = span(vals.map(tf), reference === undefined ? [] : [tf(reference)]);
  const sx = (v: number) => lw + ((tf(v) - lo) / (hi - lo)) * plotW;
  const rowY = (i: number) => top + i * ROW_H + ROW_H / 2;
  const bottom = top + rows.length * ROW_H;
  const ticks = log ? niceTicks(lo, hi).map((t) => Math.exp(t)) : niceTicks(lo, hi);
  const color = (r: IntervalRow) => seriesColor(r.group ?? 0);
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      defaults={{ x: xTitle, y: '' }}
      caption={caption ? <span className="hint">{caption}</span> : undefined}
      figure={(labels) => ({
        title,
        x: { title: labels.x, log },
        y: {
          title: labels.y,
          breaks: rows.map((_, i) => rows.length - i),
          labels: rows.map((r) => r.label),
        },
        width: W,
        height: H,
        layers: [
          ...(reference === undefined
            ? []
            : [
                {
                  geom: 'vline' as const,
                  color: '#8a8f98',
                  linetype: 'dashed' as const,
                  x: [reference],
                },
              ]),
          ...(series && series.length ? series : ['']).map((_s, k): GgLayer => {
            const mine = rows.map((r, i) => ({ r, i })).filter(({ r }) => (r.group ?? 0) === k);
            return {
              geom: 'segment',
              color: seriesColor(k),
              x: mine.map(({ r }) => r.lo ?? r.est),
              xend: mine.map(({ r }) => r.hi ?? r.est),
              y: mine.map(({ i }) => rows.length - i),
              yend: mine.map(({ i }) => rows.length - i),
            };
          }),
          ...(series && series.length ? series : ['']).map((s, k): GgLayer => {
            const mine = rows.map((r, i) => ({ r, i })).filter(({ r }) => (r.group ?? 0) === k);
            return {
              geom: 'point',
              series: s,
              color: seriesColor(k),
              x: mine.map(({ r }) => r.est),
              y: mine.map(({ i }) => rows.length - i),
            };
          }),
        ],
      })}
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label={title}>
          {lh > 0 && <SvgLegend items={legend} x={lw} y={0} width={plotW} />}
          <PlotPanel x={lw} y={top} width={plotW} height={bottom - top} />
          {ticks.map((t, _i, all) => (
            <g key={t}>
              <line className="grid-line" x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} />
              <text x={sx(t)} y={bottom + 14} textAnchor="middle">
                {tickText(t, all)}
              </text>
            </g>
          ))}
          {reference !== undefined && (
            <line className="ref-line" x1={sx(reference)} x2={sx(reference)} y1={top} y2={bottom} />
          )}
          {rows.map((r, i) => (
            <g key={`${r.label}-${i}`}>
              <text x={lw - 6} y={rowY(i) + 4} textAnchor="end">
                {r.label}
              </text>
              {r.lo != null && r.hi != null && (
                <line
                  x1={sx(r.lo)}
                  x2={sx(r.hi)}
                  y1={rowY(i)}
                  y2={rowY(i)}
                  stroke={color(r)}
                  strokeWidth={2}
                />
              )}
              <circle cx={sx(r.est)} cy={rowY(i)} r={4} fill={color(r)}>
                <title>
                  {r.lo != null && r.hi != null
                    ? `${r.label}: ${fmt(r.est, 3)} [${fmt(r.lo, 3)}, ${fmt(r.hi, 3)}]`
                    : `${r.label}: ${fmt(r.est, 3)}`}
                </title>
              </circle>
            </g>
          ))}
          <text x={lw + plotW / 2} y={H - 8} textAnchor="middle" className="axis-title">
            {labels.x}
          </text>
        </svg>
      )}
    </ChartFrame>
  );
}

/** Horizontal bars, a row each; signed values grow from 0 (positive blue, negative red). */
export function BarRowsChart({
  id,
  name,
  title,
  rows,
  xTitle,
  caption,
  digits = 3,
}: {
  id: string;
  name: string;
  title: string;
  rows: { label: string; value: number }[];
  xTitle: string;
  caption?: string;
  digits?: number;
}) {
  const lw = labelColumn(rows.map((r) => r.label));
  const plotW = 320;
  const W = lw + plotW + 60;
  const top = 10;
  const H = top + rows.length * ROW_H + 40;
  const signed = rows.some((r) => r.value < 0);
  const [lo, hi] = span(
    rows.map((r) => r.value),
    [0],
  );
  const sx = (v: number) => lw + ((v - lo) / (hi - lo)) * plotW;
  const rowY = (i: number) => top + i * ROW_H;
  const bottom = top + rows.length * ROW_H;
  const fill = (v: number) => (signed && v < 0 ? NEGATIVE_COLOR : POSITIVE_COLOR);
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      defaults={{ x: xTitle, y: '' }}
      caption={caption ? <span className="hint">{caption}</span> : undefined}
      figure={(labels) => ({
        title,
        x: { title: labels.x },
        y: {
          title: labels.y,
          breaks: rows.map((_, i) => rows.length - i),
          labels: rows.map((r) => r.label),
        },
        width: W,
        height: H,
        layers: [
          {
            geom: 'rect',
            color: POSITIVE_COLOR,
            xmin: rows.map((r) => Math.min(0, r.value)),
            xmax: rows.map((r) => Math.max(0, r.value)),
            ymin: rows.map((_, i) => rows.length - i - 0.35),
            ymax: rows.map((_, i) => rows.length - i + 0.35),
          },
        ],
      })}
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label={title}>
          <PlotPanel x={lw} y={top} width={plotW} height={bottom - top} />
          {niceTicks(lo, hi).map((t, _i, all) => (
            <g key={t}>
              <line className="grid-line" x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} />
              <text x={sx(t)} y={bottom + 14} textAnchor="middle">
                {tickText(t, all)}
              </text>
            </g>
          ))}
          <line className="ref-line" x1={sx(0)} x2={sx(0)} y1={top} y2={bottom} />
          {rows.map((r, i) => (
            <g key={`${r.label}-${i}`}>
              <text x={lw - 6} y={rowY(i) + ROW_H / 2 + 4} textAnchor="end">
                {r.label}
              </text>
              <rect
                x={Math.min(sx(0), sx(r.value))}
                y={rowY(i) + 3}
                width={Math.abs(sx(r.value) - sx(0))}
                height={ROW_H - 6}
                rx={3}
                fill={fill(r.value)}
                fillOpacity={0.85}
              >
                <title>{`${r.label}: ${fmt(r.value, digits)}`}</title>
              </rect>
              <text x={Math.max(sx(0), sx(r.value)) + 4} y={rowY(i) + ROW_H / 2 + 4}>
                {fmt(r.value, digits)}
              </text>
            </g>
          ))}
          <text x={lw + plotW / 2} y={H - 8} textAnchor="middle" className="axis-title">
            {labels.x}
          </text>
        </svg>
      )}
    </ChartFrame>
  );
}

/** Each row's shares (summing to about 1), stacked left to right: the parts of a variance. */
export function StackedShareChart({
  id,
  name,
  title,
  rows,
  parts,
  caption,
}: {
  id: string;
  name: string;
  title: string;
  rows: { label: string; shares: number[] }[];
  parts: string[];
  caption?: string;
}) {
  const lw = labelColumn(rows.map((r) => r.label));
  const plotW = 340;
  const W = lw + plotW + 16;
  const legend: LegendItem[] = parts.map((p, k) => ({
    label: p,
    color: seriesColor(k),
    mark: 'box',
  }));
  const lh = legendHeight(legend, plotW);
  const top = 10 + lh;
  const H = top + rows.length * ROW_H + 40;
  const sx = (v: number) => lw + v * plotW;
  const rowY = (i: number) => top + i * ROW_H;
  const bottom = top + rows.length * ROW_H;
  const starts = (shares: number[]) =>
    shares.map((_, k) => shares.slice(0, k).reduce((a, b) => a + Math.max(0, b), 0));
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      defaults={{ x: 'Share of the variance', y: '' }}
      caption={caption ? <span className="hint">{caption}</span> : undefined}
      figure={(labels) => ({
        title,
        x: { title: labels.x, limits: [0, 1], percent: true },
        y: {
          title: labels.y,
          breaks: rows.map((_, i) => rows.length - i),
          labels: rows.map((r) => r.label),
        },
        width: W,
        height: H,
        layers: parts.map(
          (p, k): GgLayer => ({
            geom: 'rect',
            series: p,
            color: seriesColor(k),
            xmin: rows.map((r) => starts(r.shares)[k]),
            xmax: rows.map((r) => starts(r.shares)[k] + Math.max(0, r.shares[k] ?? 0)),
            ymin: rows.map((_, i) => rows.length - i - 0.35),
            ymax: rows.map((_, i) => rows.length - i + 0.35),
          }),
        ),
      })}
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label={title}>
          <SvgLegend items={legend} x={lw} y={0} width={plotW} />
          <PlotPanel x={lw} y={top} width={plotW} height={bottom - top} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line className="grid-line" x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} />
              <text x={sx(t)} y={bottom + 14} textAnchor="middle">
                {`${Math.round(t * 100)}%`}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const s = starts(r.shares);
            return (
              <g key={`${r.label}-${i}`}>
                <text x={lw - 6} y={rowY(i) + ROW_H / 2 + 4} textAnchor="end">
                  {r.label}
                </text>
                {r.shares.map((v, k) =>
                  v > 0 ? (
                    <rect
                      key={k}
                      x={sx(s[k]) + (k ? 1 : 0)}
                      y={rowY(i) + 3}
                      width={Math.max(0, sx(s[k] + v) - sx(s[k]) - (k ? 1 : 0))}
                      height={ROW_H - 6}
                      fill={seriesColor(k)}
                      fillOpacity={0.9}
                    >
                      <title>{`${r.label}, ${parts[k]}: ${fmt(100 * v, 1)}%`}</title>
                    </rect>
                  ) : null,
                )}
              </g>
            );
          })}
          <text x={lw + plotW / 2} y={H - 8} textAnchor="middle" className="axis-title">
            {labels.x}
          </text>
        </svg>
      )}
    </ChartFrame>
  );
}

/**
 * A matrix of tiles: rows by columns, each tile shaded by its value (signed: blue positive, red negative, by
 * size; `binary`: filled or empty), the value written in it when it fits.
 */
export function TileMatrix({
  id,
  name,
  title,
  rowLabels,
  colLabels,
  values,
  binary,
  caption,
  digits = 2,
  rowNotes,
  legendText,
}: {
  id: string;
  name: string;
  title: string;
  rowLabels: string[];
  colLabels: string[];
  values: (number | null)[][];
  /** Tiles on (1) or off (0): missing-data patterns. */
  binary?: { on: string; off: string };
  caption?: string;
  digits?: number;
  /** Text after each row (e.g. its count). */
  rowNotes?: string[];
  legendText?: string;
}) {
  const lw = labelColumn(rowLabels);
  const cell = Math.max(
    28,
    Math.min(54, Math.ceil(Math.max(...colLabels.map((s) => s.length)) * CHAR) + 8),
  );
  const colW = cell;
  const headH = 18 + Math.min(80, Math.max(...colLabels.map((s) => s.length)) * 4.6);
  const noteW = rowNotes ? 70 : 0;
  const W = lw + colLabels.length * colW + noteW + 12;
  const H = headH + rowLabels.length * ROW_H + 26;
  const max = Math.max(1e-9, ...values.flat().map((v) => Math.abs(v ?? 0)));
  const shade = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return { fill: 'transparent', opacity: 0 };
    if (binary) return { fill: POSITIVE_COLOR, opacity: v ? 0.85 : 0 };
    return {
      fill: v < 0 ? NEGATIVE_COLOR : POSITIVE_COLOR,
      opacity: 0.12 + 0.78 * (Math.abs(v) / max),
    };
  };
  const legend: LegendItem[] = binary
    ? [
        { label: binary.on, color: POSITIVE_COLOR, mark: 'box' },
        { label: binary.off, color: 'var(--border)', mark: 'box' },
      ]
    : [];
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      axes={false}
      defaults={{ x: '', y: '' }}
      caption={
        caption || legendText ? (
          <span className="hint">{[caption, legendText].filter(Boolean).join(' ')}</span>
        ) : undefined
      }
      figure={() => ({
        title,
        x: { title: '', breaks: colLabels.map((_, j) => j + 1), labels: colLabels },
        y: {
          title: '',
          breaks: rowLabels.map((_, i) => rowLabels.length - i),
          labels: rowLabels,
        },
        width: W,
        height: H,
        layers: [
          {
            geom: 'rect',
            color: POSITIVE_COLOR,
            xmin: values.flatMap((row) => row.map((_, j) => j + 0.55)),
            xmax: values.flatMap((row) => row.map((_, j) => j + 1.45)),
            ymin: values.flatMap((row, i) => row.map(() => rowLabels.length - i - 0.45)),
            ymax: values.flatMap((row, i) => row.map(() => rowLabels.length - i + 0.45)),
            alpha: 0.6,
          },
          {
            geom: 'text',
            color: '#1f2328',
            x: values.flatMap((row) => row.map((_, j) => j + 1)),
            y: values.flatMap((row, i) => row.map(() => rowLabels.length - i)),
            label: values.flatMap((row) =>
              row.map((v) => (binary || v === null ? '' : fmt(v, digits))),
            ),
          },
        ],
      })}
    >
      {() => (
        <svg
          className="mc-chart data-chart"
          width={W}
          height={H + (legend.length ? 18 : 0)}
          role="img"
          aria-label={title}
        >
          {colLabels.map((c, j) => (
            <text
              key={c + j}
              transform={`translate(${lw + j * colW + colW / 2 + 3} ${headH - 6}) rotate(-50)`}
              textAnchor="start"
            >
              {c}
            </text>
          ))}
          {rowLabels.map((r, i) => (
            <g key={r + i}>
              <text x={lw - 6} y={headH + i * ROW_H + ROW_H / 2 + 4} textAnchor="end">
                {r}
              </text>
              {values[i].map((v, j) => {
                const s = shade(v);
                return (
                  <g key={j}>
                    <rect
                      x={lw + j * colW + 1}
                      y={headH + i * ROW_H + 1}
                      width={colW - 2}
                      height={ROW_H - 2}
                      rx={3}
                      fill={s.fill}
                      fillOpacity={s.opacity}
                      stroke="var(--border)"
                    >
                      <title>
                        {binary
                          ? `${r}, ${colLabels[j]}: ${v ? binary.on : binary.off}`
                          : `${r}, ${colLabels[j]}: ${v === null ? '—' : fmt(v, digits)}`}
                      </title>
                    </rect>
                    {!binary && v !== null && colW >= 34 && (
                      <text
                        x={lw + j * colW + colW / 2}
                        y={headH + i * ROW_H + ROW_H / 2 + 4}
                        textAnchor="middle"
                      >
                        {fmt(v, digits)}
                      </text>
                    )}
                  </g>
                );
              })}
              {rowNotes && (
                <text x={lw + colLabels.length * colW + 8} y={headH + i * ROW_H + ROW_H / 2 + 4}>
                  {rowNotes[i]}
                </text>
              )}
            </g>
          ))}
          {legend.length > 0 && <SvgLegend items={legend} x={lw} y={H} width={W - lw} />}
        </svg>
      )}
    </ChartFrame>
  );
}

export interface LineSeries {
  label: string;
  x: number[];
  y: (number | null)[];
  /** An interval band around the line. */
  lo?: number[];
  hi?: number[];
}

/** Lines over a numeric x, each optionally with an interval band; an optional horizontal reference line. */
export function LinesChart({
  id,
  name,
  title,
  series,
  xTitle,
  yTitle,
  reference,
  yLimits,
  caption,
  points,
}: {
  id: string;
  name: string;
  title: string;
  series: LineSeries[];
  xTitle: string;
  yTitle: string;
  reference?: { y: number; label: string };
  yLimits?: [number, number];
  caption?: string;
  /** Mark each value with a dot. */
  points?: boolean;
}) {
  const W = 520;
  const pad = { l: 56, r: 16, t: 10, b: 44 };
  const legend: LegendItem[] = series.map((s, k) => ({
    label: s.label,
    color: seriesColor(k),
    mark: 'line',
    dash: seriesDash(k).svg,
  }));
  if (reference) legend.push({ label: reference.label, color: '#8a8f98', mark: 'dash' });
  const lh = legend.length > 1 ? legendHeight(legend, W - pad.l - pad.r) : 0;
  const H = 300 + lh;
  const top = pad.t + lh;
  const xs = span(series.flatMap((s) => s.x));
  const ys =
    yLimits ??
    span(
      series.flatMap((s) =>
        [...s.y, ...(s.lo ?? []), ...(s.hi ?? [])].filter((v): v is number => v !== null),
      ),
      reference ? [reference.y] : [],
    );
  const sx = (v: number) => pad.l + ((v - xs[0]) / (xs[1] - xs[0])) * (W - pad.l - pad.r);
  const sy = (v: number) => top + ((ys[1] - v) / (ys[1] - ys[0])) * (H - top - pad.b);
  const path = (x: number[], y: (number | null)[]) => {
    let d = '';
    let pen = false;
    x.forEach((xv, i) => {
      const yv = y[i];
      if (yv === null || !Number.isFinite(yv)) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)} `;
      pen = true;
    });
    return d.trim();
  };
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      defaults={{ x: xTitle, y: yTitle }}
      caption={caption ? <span className="hint">{caption}</span> : undefined}
      figure={(labels) => ({
        title,
        x: { title: labels.x },
        y: { title: labels.y, ...(yLimits ? { limits: yLimits } : {}) },
        width: W,
        height: H,
        layers: [
          ...series.flatMap((s, k): GgLayer[] =>
            s.lo && s.hi
              ? [
                  {
                    geom: 'ribbon',
                    color: seriesColor(k),
                    alpha: 0.18,
                    x: s.x,
                    ymin: s.lo,
                    ymax: s.hi,
                  },
                ]
              : [],
          ),
          ...(reference
            ? [
                {
                  geom: 'hline' as const,
                  series: reference.label,
                  color: '#8a8f98',
                  linetype: 'dashed' as const,
                  y: [reference.y],
                },
              ]
            : []),
          ...series.map(
            (s, k): GgLayer => ({
              geom: 'line',
              series: s.label,
              color: seriesColor(k),
              linetype: seriesDash(k).ggplot,
              x: s.x,
              y: s.y,
            }),
          ),
        ],
      })}
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label={title}>
          {lh > 0 && <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />}
          <PlotPanel x={pad.l} y={top} width={W - pad.l - pad.r} height={H - top - pad.b} />
          {niceTicks(ys[0], ys[1]).map((t, _i, all) => (
            <g key={`y${t}`}>
              <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} />
              <text x={pad.l - 6} y={sy(t) + 4} textAnchor="end">
                {tickText(t, all)}
              </text>
            </g>
          ))}
          {niceTicks(xs[0], xs[1]).map((t, _i, all) => (
            <text key={`x${t}`} x={sx(t)} y={H - pad.b + 16} textAnchor="middle">
              {tickText(t, all)}
            </text>
          ))}
          {series.map((s, k) =>
            s.lo && s.hi ? (
              <polygon
                key={`band${k}`}
                points={[
                  ...s.x.map((x, i) => `${sx(x)},${sy(s.hi![i])}`),
                  ...[...s.x].reverse().map((x, i) => `${sx(x)},${sy(s.lo![s.x.length - 1 - i])}`),
                ].join(' ')}
                fill={seriesColor(k)}
                fillOpacity={0.16}
              />
            ) : null,
          )}
          {reference && (
            <line
              className="ref-line"
              x1={pad.l}
              x2={W - pad.r}
              y1={sy(reference.y)}
              y2={sy(reference.y)}
            />
          )}
          {series.map((s, k) => (
            <g key={`line${k}`}>
              <path
                d={path(s.x, s.y)}
                fill="none"
                stroke={seriesColor(k)}
                strokeWidth={2}
                strokeDasharray={seriesDash(k).svg || undefined}
              />
              {(points || s.x.length <= 30) &&
                s.x.map((x, i) =>
                  s.y[i] === null ? null : (
                    <circle key={i} cx={sx(x)} cy={sy(s.y[i]!)} r={3} fill={seriesColor(k)}>
                      <title>
                        {`${s.label}, ${xTitle} ${fmt(x, 2)}: ${fmt(s.y[i]!, 3)}${
                          s.lo && s.hi ? ` [${fmt(s.lo[i], 3)}, ${fmt(s.hi[i], 3)}]` : ''
                        }`}
                      </title>
                    </circle>
                  ),
                )}
            </g>
          ))}
          <text
            x={pad.l + (W - pad.l - pad.r) / 2}
            y={H - 6}
            textAnchor="middle"
            className="axis-title"
          >
            {labels.x}
          </text>
          <text
            transform={`translate(12 ${top + (H - top - pad.b) / 2}) rotate(-90)`}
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

/** Bars at each lag (autocorrelations), with the ±bound band around 0 per lag. */
export function LagBarsChart({
  id,
  name,
  title,
  lags,
  values,
  bounds,
  yTitle,
  caption,
}: {
  id: string;
  name: string;
  title: string;
  lags: number[];
  values: number[];
  bounds: number[];
  yTitle: string;
  caption?: string;
}) {
  const W = 520;
  const pad = { l: 56, r: 16, t: 10, b: 44 };
  const H = 240;
  const top = pad.t;
  const m = Math.max(0.2, ...values.map(Math.abs), ...bounds) * 1.08;
  const ys: [number, number] = [-Math.min(1, m), Math.min(1, m)];
  const xs: [number, number] = [Math.min(...lags) - 0.6, Math.max(...lags) + 0.6];
  const sx = (v: number) => pad.l + ((v - xs[0]) / (xs[1] - xs[0])) * (W - pad.l - pad.r);
  const sy = (v: number) => top + ((ys[1] - v) / (ys[1] - ys[0])) * (H - top - pad.b);
  const bw = Math.max(2, Math.min(14, ((W - pad.l - pad.r) / lags.length) * 0.5));
  const beyond = (i: number) => Math.abs(values[i]) > bounds[i];
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      defaults={{ x: 'Lag', y: yTitle }}
      caption={caption ? <span className="hint">{caption}</span> : undefined}
      figure={(labels) => ({
        title,
        x: { title: labels.x },
        y: { title: labels.y, limits: ys },
        width: W,
        height: H,
        layers: [
          { geom: 'line', color: '#8a8f98', linetype: 'dashed', x: lags, y: bounds },
          { geom: 'line', color: '#8a8f98', linetype: 'dashed', x: lags, y: bounds.map((b) => -b) },
          { geom: 'hline', color: '#8a8f98', y: [0] },
          {
            geom: 'segment',
            color: POSITIVE_COLOR,
            x: lags,
            xend: lags,
            y: lags.map(() => 0),
            yend: values,
          },
        ],
      })}
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label={title}>
          <PlotPanel x={pad.l} y={top} width={W - pad.l - pad.r} height={H - top - pad.b} />
          {niceTicks(ys[0], ys[1]).map((t, _i, all) => (
            <g key={`y${t}`}>
              <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} />
              <text x={pad.l - 6} y={sy(t) + 4} textAnchor="end">
                {tickText(t, all)}
              </text>
            </g>
          ))}
          <polyline
            className="ref-line"
            fill="none"
            points={lags.map((l, i) => `${sx(l)},${sy(bounds[i])}`).join(' ')}
          />
          <polyline
            className="ref-line"
            fill="none"
            points={lags.map((l, i) => `${sx(l)},${sy(-bounds[i])}`).join(' ')}
          />
          <line x1={pad.l} x2={W - pad.r} y1={sy(0)} y2={sy(0)} stroke="var(--text-3)" />
          {lags.map((l, i) => (
            <rect
              key={l}
              x={sx(l) - bw / 2}
              y={Math.min(sy(0), sy(values[i]))}
              width={bw}
              height={Math.abs(sy(values[i]) - sy(0))}
              rx={2}
              fill={beyond(i) ? NEGATIVE_COLOR : POSITIVE_COLOR}
              fillOpacity={0.85}
            >
              <title>{`Lag ${l}: ${fmt(values[i], 3)} (bound ±${fmt(bounds[i], 3)})`}</title>
            </rect>
          ))}
          {lags
            .filter((l) => lags.length <= 24 || l % 2 === 0)
            .map((l) => (
              <text key={`x${l}`} x={sx(l)} y={H - pad.b + 16} textAnchor="middle">
                {l}
              </text>
            ))}
          <text
            x={pad.l + (W - pad.l - pad.r) / 2}
            y={H - 6}
            textAnchor="middle"
            className="axis-title"
          >
            {labels.x}
          </text>
          <text
            transform={`translate(12 ${top + (H - top - pad.b) / 2}) rotate(-90)`}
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

/** Labelled points in two dimensions (group centroids on two discriminant functions). */
export function LabelledPointsChart({
  id,
  name,
  title,
  points,
  xTitle,
  yTitle,
  caption,
}: {
  id: string;
  name: string;
  title: string;
  points: { label: string; x: number; y: number }[];
  xTitle: string;
  yTitle: string;
  caption?: string;
}) {
  const W = 480;
  const pad = { l: 56, r: 24, t: 14, b: 44 };
  const H = 320;
  const xs = span(
    points.map((p) => p.x),
    [0],
  );
  const ys = span(
    points.map((p) => p.y),
    [0],
  );
  const sx = (v: number) => pad.l + ((v - xs[0]) / (xs[1] - xs[0])) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((ys[1] - v) / (ys[1] - ys[0])) * (H - pad.t - pad.b);
  return (
    <ChartFrame
      id={id}
      name={name}
      width={W}
      height={H}
      defaults={{ x: xTitle, y: yTitle }}
      caption={caption ? <span className="hint">{caption}</span> : undefined}
      figure={(labels) => ({
        title,
        x: { title: labels.x },
        y: { title: labels.y },
        width: W,
        height: H,
        layers: [
          { geom: 'hline', color: '#8a8f98', linetype: 'dashed', y: [0] },
          { geom: 'vline', color: '#8a8f98', linetype: 'dashed', x: [0] },
          ...points.map(
            (p, k): GgLayer => ({
              geom: 'point',
              series: p.label,
              color: seriesColor(k),
              x: [p.x],
              y: [p.y],
            }),
          ),
          {
            geom: 'text',
            color: '#1f2328',
            x: points.map((p) => p.x),
            y: points.map((p) => p.y),
            label: points.map((p) => p.label),
          },
        ],
      })}
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label={title}>
          <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
          {niceTicks(ys[0], ys[1]).map((t, _i, all) => (
            <g key={`y${t}`}>
              <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} />
              <text x={pad.l - 6} y={sy(t) + 4} textAnchor="end">
                {tickText(t, all)}
              </text>
            </g>
          ))}
          {niceTicks(xs[0], xs[1]).map((t, _i, all) => (
            <text key={`x${t}`} x={sx(t)} y={H - pad.b + 16} textAnchor="middle">
              {tickText(t, all)}
            </text>
          ))}
          <line className="ref-line" x1={pad.l} x2={W - pad.r} y1={sy(0)} y2={sy(0)} />
          <line className="ref-line" x1={sx(0)} x2={sx(0)} y1={pad.t} y2={H - pad.b} />
          {points.map((p, k) => (
            <g key={p.label + k}>
              <circle
                cx={sx(p.x)}
                cy={sy(p.y)}
                r={6}
                fill={seriesColor(k)}
                stroke="white"
                strokeWidth={2}
              >
                <title>{`${p.label}: (${fmt(p.x, 3)}, ${fmt(p.y, 3)})`}</title>
              </circle>
              <text x={sx(p.x) + 9} y={sy(p.y) + 4} style={{ fill: 'var(--text)' }}>
                {p.label}
              </text>
            </g>
          ))}
          <text
            x={pad.l + (W - pad.l - pad.r) / 2}
            y={H - 6}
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
