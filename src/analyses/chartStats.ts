// The numbers behind the chart card: histogram bins, box-plot statistics,
// an OLS fit for a scatterplot and category counts. Pure functions over the
// dataset's columns; missing values are left out.

import type { Dataset } from '../engine/types';
import { bandwidthNrd0, densityAt, mean, qnorm, quantileSorted, sd } from '../engine/stats';

export interface HistogramBin {
  from: number;
  to: number;
  count: number;
}
export interface BoxStats {
  label: string;
  n: number;
  lo: number;
  q1: number;
  median: number;
  q3: number;
  hi: number;
  outliers: number[];
}

const finite = (col: ArrayLike<number>) => Array.from(col).filter((v) => Number.isFinite(v));

/**
 * How the bins are laid out. `round`: a round width (1, 2, 2.5, 5 × 10^k) at or above the range over the number of
 * bins, each bin [a, b) closed on the left, the last closed on both sides. `r`: as R's hist(): pretty() breaks
 * (widths 1, 2, 5 × 10^k), each bin (a, b] closed on the right, the first closed on both sides (include.lowest).
 * Values on an edge fall into different bins under the two.
 */
export type BinRule = 'round' | 'r';

/** Equal-width bins; `bins` 0 picks Sturges' number. */
export function histogram(
  col: ArrayLike<number>,
  bins = 0,
  rule: BinRule = 'round',
): { bins: HistogramBin[]; n: number; mean: number; sd: number } {
  const v = finite(col);
  const n = v.length;
  if (n === 0) return { bins: [], n: 0, mean: NaN, sd: NaN };
  const m = mean(v);
  const s = n > 1 ? sd(v) : 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of v) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  // (Sturges' number: R's nclass.Sturges)
  const k = bins > 0 ? Math.min(200, Math.round(bins)) : Math.max(1, Math.ceil(Math.log2(n) + 1));
  if (rule === 'r') return { bins: rBins(v, lo, hi, k), n, mean: m, sd: s };
  if (hi === lo) return { bins: [{ from: lo, to: hi, count: n }], n, mean: m, sd: s };
  const step = niceStep((hi - lo) / k);
  const start = Math.floor(lo / step) * step;
  const count = Math.max(1, Math.ceil((hi - start) / step - 1e-9)); // (a maximum on an edge falls into the last bin, which is closed)
  const out: HistogramBin[] = Array.from({ length: count }, (_, i) => ({
    from: start + i * step,
    to: start + (i + 1) * step,
    count: 0,
  }));
  for (const x of v) {
    // (the tolerance puts a value on an edge into the bin that starts there, whatever the rounding of
    // start and step: 1.7 / 0.1 rounds up, so the first bin may start a hair above the minimum)
    const at = Math.floor((x - start) / step + 1e-9);
    out[Math.min(count - 1, Math.max(0, at))].count++;
  }
  return { bins: out, n, mean: m, sd: s };
}

/**
 * R's hist() bins: breaks pretty(range(x), n = k, min.n = 1), counts in (a, b] with the first bin closed on both
 * sides, and R's fuzz (a 1e-7 fraction of the median width) so that a value on an edge is not lost to rounding.
 */
function rBins(v: number[], lo: number, hi: number, k: number): HistogramBin[] {
  const breaks = prettyBreaks(lo, hi, k, 1);
  const widths = breaks.slice(1).map((b, i) => b - breaks[i]);
  const sorted = [...widths].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  const diddle = 1e-7 * median;
  const edges = breaks.map((b, i) => b + (i === 0 ? -diddle : diddle));
  const out: HistogramBin[] = widths.map((_, i) => ({
    from: breaks[i],
    to: breaks[i + 1],
    count: 0,
  }));
  for (const x of v) {
    // (the first bin [edge0, edge1], the others (edge_i, edge_i+1])
    let i = 0;
    while (i < out.length - 1 && x > edges[i + 1]) i++;
    if (x >= edges[0] && x <= edges[out.length]) out[i].count++;
  }
  return out;
}

/**
 * R's pretty(c(lo, hi), n, min.n): about n + 1 equally spaced round breaks (1, 2 or 5 × 10^k apart) covering the
 * range. A port of R_pretty (src/appl/pretty.c) with pretty.default's defaults: high.u.bias 1.5,
 * u5.bias .5 + 1.5 × 1.5, shrink.sml .75.
 */
export function prettyBreaks(
  lo: number,
  hi: number,
  n: number,
  minN = Math.floor(n / 3),
): number[] {
  const h = 1.5;
  const h5 = 0.5 + 1.5 * h;
  const shrink = 0.75;
  const roundingEps = 1e-10;
  const ndiv = Math.max(1, n);
  const dx = hi - lo;
  let cell: number;
  let small: boolean;
  if (dx === 0 && hi === 0) {
    cell = 1;
    small = true;
  } else {
    cell = Math.max(Math.abs(lo), Math.abs(hi));
    const u = (1 + (h5 >= 1.5 * h + 0.5 ? 1 / (1 + h) : 1.5 / (1 + h5))) * ndiv * Number.EPSILON;
    small = dx < cell * u * 3;
  }
  if (small) {
    if (cell > 10) cell = 9 + cell / 10;
    cell *= shrink;
    if (minN > 1) cell /= minN;
  } else {
    cell = dx;
    if (ndiv > 1) cell /= ndiv;
  }
  const base = 10 ** Math.floor(Math.log10(cell));
  let unit = base;
  if (2 * base - cell < h * (cell - unit)) {
    unit = 2 * base;
    if (5 * base - cell < h5 * (cell - unit)) {
      unit = 5 * base;
      if (10 * base - cell < h * (cell - unit)) unit = 10 * base;
    }
  }
  let ns = Math.floor(lo / unit + roundingEps);
  let nu = Math.ceil(hi / unit - roundingEps);
  while (ns * unit > lo + roundingEps * unit) ns--;
  while (nu * unit < hi - roundingEps * unit) nu++;
  let count = Math.floor(0.5 + nu - ns);
  if (count < minN) {
    const extra = minN - count;
    if (ns >= 0) {
      nu += Math.floor(extra / 2);
      ns -= Math.floor(extra / 2) + (extra % 2);
    } else {
      ns -= Math.floor(extra / 2);
      nu += Math.floor(extra / 2) + (extra % 2);
    }
    count = minN;
  }
  // (seq.int(ns * unit, nu * unit, length.out = count + 1))
  const from = ns * unit;
  const step = (nu * unit - from) / count;
  return Array.from({ length: count + 1 }, (_, i) => (i === count ? nu * unit : from + i * step));
}

/** A round bin width (1, 2, 2.5, 5 × 10^k) at or above the raw width. */
export function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const mantissa = [1, 2, 2.5, 5].find((m) => f <= m) ?? 10;
  return mantissa * p;
}

/** Quantile by linear interpolation (R's type 7) of sorted values: the engine's. */

/** Tukey box: quartiles, whiskers to the last value within 1.5 IQR, the rest outliers. */
/**
 * The box's lower and upper edges. `hinges`: Tukey's (1977) hinges, the medians of the lower and upper halves
 * (R's fivenum and boxplot()). `type7`: the quartiles by linear interpolation, R's quantile(type = 7) (ggplot2's
 * geom_boxplot). `type6`: the quartiles at position (n + 1)p, R's quantile(type = 6) (Minitab's box plot, SPSS's
 * percentiles; Kline 2011, Figure 3.2). They differ for some sample sizes.
 */
export type BoxQuartiles = 'hinges' | 'type7' | 'type6';

/**
 * Quantile at position (n + 1)p of sorted values, interpolated between neighbours (Hyndman & Fan's type 6, R's
 * quantile(type = 6)); positions below 1 or above n give the smallest or largest value.
 */
export function quantileType6(v: ArrayLike<number>, p: number): number {
  const n = v.length;
  if (n === 0) return NaN;
  const h = (n + 1) * p;
  if (h <= 1) return v[0];
  if (h >= n) return v[n - 1];
  const lo = Math.floor(h);
  return v[lo - 1] + (h - lo) * (v[lo] - v[lo - 1]);
}

/** The box's lower and upper edges under the chosen rule. */
function boxEdges(v: number[], quartiles: BoxQuartiles): [number, number] {
  if (quartiles === 'type7') return [quantileSorted(v, 0.25), quantileSorted(v, 0.75)];
  if (quartiles === 'type6') return [quantileType6(v, 0.25), quantileType6(v, 0.75)];
  return hinges(v);
}

/** Tukey's hinges of sorted values: R's fivenum()'s second and fourth numbers. */
function hinges(v: number[]): [number, number] {
  const n = v.length;
  const n4 = Math.floor((n + 3) / 2) / 2;
  const at = (d: number) => 0.5 * (v[Math.floor(d) - 1] + v[Math.ceil(d) - 1]);
  return [at(n4), at(n + 1 - n4)];
}

export function boxStats(
  col: ArrayLike<number>,
  label: string,
  quartiles: BoxQuartiles = 'hinges',
): BoxStats | null {
  const v = finite(col).sort((a, b) => a - b);
  if (!v.length) return null;
  const [q1, q3] = boxEdges(v, quartiles);
  const median = quantileSorted(v, 0.5);
  const iqr = q3 - q1;
  const inside = v.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
  return {
    label,
    n: v.length,
    lo: inside[0],
    q1,
    median,
    q3,
    hi: inside[inside.length - 1],
    outliers: v.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr),
  };
}

/** Ordinary least squares y on x over complete pairs. */
export function olsLine(
  x: ArrayLike<number>,
  y: ArrayLike<number>,
): { slope: number; intercept: number; r: number; n: number } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < x.length; i++)
    if (Number.isFinite(x[i]) && Number.isFinite(y[i])) {
      xs.push(x[i]);
      ys.push(y[i]);
    }
  const n = xs.length;
  if (n < 3) return null;
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r: syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN, n };
}

/** The distinct values of a column as group labels (category names when it is a text column), at most `max`. */
export function groupsOf(
  data: Dataset,
  name: string,
  max = 30,
): { label: string; value: number }[] | null {
  const j = data.names.indexOf(name);
  if (j < 0) return null;
  const levels = data.categories?.[name];
  const values = [...new Set(finite(data.cols[j]))].sort((a, b) => a - b);
  if (values.length > max) return null;
  return values.map((value) => ({
    value,
    label: levels ? (levels[value - 1] ?? String(value)) : String(value),
  }));
}

/** Counts per group, in the groups' order. */
export function counts(
  data: Dataset,
  name: string,
  max = 30,
): { label: string; count: number }[] | null {
  const groups = groupsOf(data, name, max);
  if (!groups) return null;
  const col = data.cols[data.names.indexOf(name)];
  return groups.map((g) => ({
    label: g.label,
    count: Array.from(col).filter((v) => v === g.value).length,
  }));
}

export { bandwidthNrd0 };

/**
 * A Gaussian kernel density estimate with R's default bandwidth (bw.nrd0), evaluated exactly at `points` points
 * from 3 bandwidths below the minimum to 3 above the maximum (R's density() range; R bins the data first, so its
 * curve differs from this exact one in the third decimal or so).
 */
export function kernelDensity(col: ArrayLike<number>, points = 128): { x: number; y: number }[] {
  const v = finite(col);
  const bw = bandwidthNrd0(v);
  if (!(bw > 0)) return [];
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of v) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return densityAt(v, bw, lo - 3 * bw, hi + 3 * bw, points);
}

/** A normal Q-Q plot as R's qqnorm and qqline draw it. */
export interface QQPlot {
  /** Theoretical normal quantiles, qnorm(ppoints(n)), with the sorted sample. */
  points: { theoretical: number; sample: number }[];
  /** qqline: the line through the first and third quartiles (type 7). */
  intercept: number;
  slope: number;
}

/** The normal Q-Q plot of a column (missing values left out); null with fewer than 3 values. */
export function qqPlot(col: ArrayLike<number>): QQPlot | null {
  const v = finite(col).sort((a, b) => a - b);
  const n = v.length;
  if (n < 3) return null;
  // ppoints: (i - a) / (n + 1 - 2a), a = 3/8 up to 10 values, 1/2 beyond
  const a = n <= 10 ? 3 / 8 : 1 / 2;
  const points = v.map((sample, i) => ({
    theoretical: qnorm((i + 1 - a) / (n + 1 - 2 * a)),
    sample,
  }));
  const z1 = qnorm(0.25);
  const z3 = qnorm(0.75);
  const slope = (quantileSorted(v, 0.75) - quantileSorted(v, 0.25)) / (z3 - z1);
  return { points, intercept: quantileSorted(v, 0.25) - slope * z1, slope };
}
