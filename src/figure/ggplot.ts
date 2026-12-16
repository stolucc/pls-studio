// A chart drawn by ggplot2 (R/ggplot.R ps_ggplot): the chart describes what it draws as layers of numbers,
// each with its series (the legend entry), colour and line type, and the axes; with the project's chart style
// (theme, font, size) ggplot2 draws the same figure. ggplotFile returns the file (PDF or PNG in either R, SVG
// in desktop R, which has svglite); ggplotScript the self-contained R script that draws it.

import { roundToRange } from '../format';
import { rCall, rScript } from '../rengine/bridge';
import type { ChartStyle } from './chartStyle';

export type GgGeom =
  | 'line'
  | 'step'
  | 'point'
  | 'rect'
  | 'area'
  | 'ribbon'
  | 'polygon'
  | 'hline'
  | 'vline'
  | 'segment'
  | 'text';

/** One layer: its geom's columns (line: x, y; rect: xmin, xmax, ymin, ymax; ribbon: x, ymin, ymax; …). */
export interface GgLayer {
  geom: GgGeom;
  /** The legend entry ('' or absent: none). */
  series?: string;
  color: string;
  linetype?: 'solid' | 'dashed' | 'dotted' | 'dotdash' | 'longdash' | 'twodash';
  /** Points: open circles (filled otherwise). */
  open?: boolean;
  alpha?: number;
  x?: (number | null)[];
  y?: (number | null)[];
  xmin?: number[];
  xmax?: number[];
  ymin?: number[];
  ymax?: number[];
  xend?: number[];
  yend?: number[];
  label?: string[];
}

/**
 * An axis: its title and range; breaks with labels put categories at numeric positions (study names, variables);
 * percent labels; log10 (sample sizes) or reversed (a funnel plot's standard error) scales.
 */
export interface GgAxis {
  title: string;
  limits?: [number, number];
  breaks?: number[];
  labels?: string[];
  percent?: boolean;
  log?: boolean;
  reverse?: boolean;
}

export interface FigureSpec {
  /** What the chart shows (the script's title). */
  title: string;
  x: GgAxis;
  y: GgAxis;
  layers: GgLayer[];
  /** Size in pixels on screen (the figure keeps the aspect ratio, 6 inches wide). */
  width: number;
  height: number;
}

export type GgFormat = 'pdf' | 'svg' | 'png';

const X_KEYS = ['x', 'xmin', 'xmax', 'xend'] as const;
const Y_KEYS = ['y', 'ymin', 'ymax', 'yend'] as const;

/** The range of an axis's coordinates over every layer (0 when there are none). */
function axisRange(spec: FigureSpec, keys: readonly (keyof GgLayer)[]): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const l of spec.layers)
    for (const k of keys)
      for (const v of (l[k] as (number | null)[] | undefined) ?? [])
        if (v !== null && Number.isFinite(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
  return hi > lo ? hi - lo : 0;
}

/** The request ps_ggplot reads. */
export function ggplotRequest(spec: FigureSpec, style: ChartStyle, format: GgFormat) {
  const inches = 6;
  // Coordinates rounded to six digits of their axis's range: the script stays readable and the
  // figure the same (six digits of the value would merge points such as Unix times). A log axis
  // keeps six digits of each value: its resolution is relative.
  const round = (v: number | null, axis: GgAxis, range: number) =>
    v === null || !Number.isFinite(v)
      ? null
      : axis.log
        ? Number(v.toPrecision(6))
        : roundToRange(v, range);
  const ranges = { x: axisRange(spec, X_KEYS), y: axisRange(spec, Y_KEYS) };
  const layers = spec.layers.map((l) => {
    const out: Record<string, unknown> = { ...l };
    for (const [keys, axis, range] of [
      [X_KEYS, spec.x, ranges.x],
      [Y_KEYS, spec.y, ranges.y],
    ] as const)
      for (const k of keys) {
        const v = l[k];
        if (v) out[k] = v.map((x) => round(x, axis, range));
      }
    return out;
  });
  return {
    title: spec.title,
    format,
    theme: style.theme,
    font: style.font,
    size: style.size,
    width: inches,
    height: Number(((inches * spec.height) / spec.width).toFixed(2)),
    legend: 'top',
    x: spec.x,
    y: spec.y,
    layers,
  };
}

const TYPES: Record<GgFormat, string> = {
  pdf: 'application/pdf',
  svg: 'image/svg+xml',
  png: 'image/png',
};

/** The figure as ggplot2 draws it. */
export async function ggplotFile(
  spec: FigureSpec,
  style: ChartStyle,
  format: GgFormat,
): Promise<Blob> {
  const r = await rCall<{ data: string }>(
    'ps_ggplot',
    ggplotRequest(spec, style, format),
    format === 'svg' ? 'svglite' : 'ggplot2',
  );
  const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: TYPES[format] });
}

/** The R script that draws the figure with ggplot2. */
export const ggplotScript = (spec: FigureSpec, style: ChartStyle) =>
  rScript('ps_ggplot', ggplotRequest(spec, style, 'pdf'), 'ggplot2');
