// Chart statistics: hand-checked cases, and the box plot's quartiles and whiskers and the bar chart's counts against R
// (scripts/validation/charts.R, R's airquality).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import {
  bandwidthNrd0,
  boxStats,
  quantileType6,
  counts,
  groupsOf,
  histogram,
  kernelDensity,
  niceStep,
  olsLine,
  prettyBreaks,
  qqPlot,
} from './chartStats';
import { quantileSorted } from '../engine/stats';
import {
  chartAnalysis,
  chartColumns,
  chartKindsFor,
  chartResult,
  MAX_POINTS,
  type ChartKind,
  type ChartOptions,
} from './charts';
import type { Dataset } from '../engine/types';
import type { AnalysisCtx } from './types';
import { parseCsv } from '../engine/dataset';
import { same } from '../validation/record';

const data = {
  names: ['x', 'y', 'g', 't'],
  cols: [
    Float64Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, NaN]),
    Float64Array.from([2.1, 3.9, 6.2, 7.8, 10.1, 12.2, 13.8, 16.1, 18.0, 20]),
    Float64Array.from([1, 1, 2, 2, 1, 2, 1, 2, 1, 2]),
    Float64Array.from([1, 2, 1, 2, 3, 3, 1, 2, 3, 1]),
  ],
  categories: { t: ['a', 'b', 'c'] },
};
const ctx = (d: Dataset = data): AnalysisCtx => ({
  data: d,
  info: null,
  settings: DEFAULT_SETTINGS,
  pls: null,
  projectName: 'p',
});
const o = (p: Partial<ChartOptions>): ChartOptions => ({ ...chartAnalysis.defaults(ctx()), ...p });

describe('chart statistics', () => {
  it('bins with a round width (Sturges by default), the last bin closed', () => {
    const h = histogram(data.cols[0]);
    expect(h.n).toBe(9);
    expect(h.bins.reduce((s, b) => s + b.count, 0)).toBe(9);
    expect(h.bins[0].from).toBeLessThanOrEqual(1);
    expect(h.bins[h.bins.length - 1].to).toBeGreaterThanOrEqual(9);
    expect(h.mean).toBe(5);
    expect(histogram(data.cols[0], 3).bins.every((b) => Number.isFinite(b.count))).toBe(true);
    expect(histogram(Float64Array.from([4, 4, 4]))).toMatchObject({
      bins: [{ from: 4, to: 4, count: 3 }],
      n: 3,
      mean: 4,
      sd: 0,
    });
    // A maximum on a bin edge falls into the last bin (closed): no lone trailing bar.
    const edge = histogram(Float64Array.from({ length: 11 }, (_, i) => i));
    expect(edge.bins.map((b) => b.count).reduce((a, b) => a + b, 0)).toBe(11);
    expect(edge.bins[edge.bins.length - 1].count).toBeGreaterThan(1);
    expect(edge.bins[edge.bins.length - 1].to).toBe(10);
    expect(histogram(Float64Array.from([NaN]))).toMatchObject({ bins: [], n: 0 });
    expect([0.3, 1.2, 2.2, 4, 7, 23].map(niceStep)).toEqual([0.5, 2, 2.5, 5, 10, 25]);
  });
  it('bins a minimum that floating point puts just below the first edge (1.7 / 0.1 rounds up)', () => {
    const h = histogram(Float64Array.from([1.7, 2.0, 2.2, 2.4, 2.5]), 8);
    expect(h.bins.reduce((s, b) => s + b.count, 0)).toBe(5);
    expect(h.bins[0].count).toBe(1);
    // A value on an interior edge falls into the bin that starts there (2.2 into [2.2, 2.3), not [2.1, 2.2)).
    const at = (from: number) => h.bins.find((b) => Math.abs(b.from - from) < 1e-9)!.count;
    expect(at(2.2)).toBe(1);
    expect(at(2.1)).toBe(0);
  });
  it('computes quartiles as R does and Tukey whiskers', () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100];
    expect(quantileSorted(s, 0.5)).toBe(5.5);
    expect(quantileSorted(s, 0.25)).toBe(3.25);
    // (Tukey's hinges, the default: the medians of 1–5 and 6–100)
    expect(boxStats(Float64Array.from(s), 'all')).toMatchObject({ q1: 3, q3: 8, lo: 1, hi: 9 });
    const b = boxStats(Float64Array.from(s), 'all', 'type7')!;
    expect(b).toMatchObject({
      n: 10,
      median: 5.5,
      q1: 3.25,
      q3: 7.75,
      lo: 1,
      hi: 9,
      outliers: [100],
    });
    expect(boxStats(Float64Array.from([NaN]), 'x')).toBeNull();
  });
  it('quartiles at (n + 1)p as R’s quantile(type = 6)', () => {
    // (R 4.6: quantile(1:10, c(.25, .75), type = 6) 2.75 8.25; c(2, 4, 4, 5, 7, 9, 11) 4 9; c(3, 8) 3 8)
    const ten = Array.from({ length: 10 }, (_, i) => i + 1);
    expect(quantileType6(ten, 0.25)).toBeCloseTo(2.75, 12);
    expect(quantileType6(ten, 0.75)).toBeCloseTo(8.25, 12);
    expect(quantileType6([2, 4, 4, 5, 7, 9, 11], 0.25)).toBe(4);
    expect(quantileType6([2, 4, 4, 5, 7, 9, 11], 0.75)).toBe(9);
    expect(quantileType6([3, 8], 0.25)).toBe(3);
    expect(quantileType6([3, 8], 0.75)).toBe(8);
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100];
    expect(boxStats(Float64Array.from(s), 'all', 'type6')).toMatchObject({
      q1: 2.75,
      median: 5.5,
      q3: 8.25,
      lo: 1,
      hi: 9,
      outliers: [100],
    });
  });
  it('fits a least-squares line over complete pairs', () => {
    const f = olsLine(data.cols[0], data.cols[1])!;
    expect(f.n).toBe(9);
    expect(f.slope).toBeCloseTo(2.0, 1);
    expect(f.r).toBeGreaterThan(0.99);
    expect(olsLine(Float64Array.from([1, 1, 1]), Float64Array.from([1, 2, 3]))).toBeNull();
    expect(olsLine(Float64Array.from([1, 2]), Float64Array.from([1, 2]))).toBeNull();
  });
  it('lists groups with category names and counts them', () => {
    expect(groupsOf(data, 't')).toEqual([
      { label: 'a', value: 1 },
      { label: 'b', value: 2 },
      { label: 'c', value: 3 },
    ]);
    expect(counts(data, 't')).toEqual([
      { label: 'a', count: 4 },
      { label: 'b', count: 3 },
      { label: 'c', count: 3 },
    ]);
    expect(groupsOf(data, 'y', 5)).toBeNull();
    expect(groupsOf(data, 'nope')).toBeNull();
  });
});

describe('chart statistics against R (airquality: Ozone by Month)', () => {
  const FX = join(__dirname, '..', 'engine', '__fixtures__', 'charts');
  const aq = parseCsv(readFileSync(join(FX, 'airquality.csv'), 'utf8')).dataset;
  const ref = JSON.parse(readFileSync(join(FX, 'reference.json'), 'utf8')) as {
    box: Record<string, Record<'n' | 'q1' | 'median' | 'q3' | 'lo' | 'hi' | 'outliers', number[]>>;
    counts: Record<string, number[]>;
    density: { bw: number[]; x: number[]; y: number[] };
    qq: {
      theoretical: number[];
      sample: number[];
      slope: number[];
      intercept: number[];
      small: number[];
    };
  };
  const ozone = aq.cols[aq.names.indexOf('Ozone')],
    month = aq.cols[aq.names.indexOf('Month')];
  it('box plots: quartiles as quantile(type = 7), Tukey whiskers and the values beyond them', () => {
    for (const [m, w] of Object.entries(ref.box)) {
      const b = boxStats(
        Float64Array.from(ozone.filter((_, i) => month[i] === Number(m))),
        m,
        'type7',
      )!;
      same(`month ${m}: n (missing left out)`, b.n, w.n[0]);
      for (const k of ['q1', 'median', 'q3', 'lo', 'hi'] as const)
        expect(b[k], `month ${m}: ${k}`).toBeCloseTo(w[k][0], 10);
      same(`month ${m}: outliers`, b.outliers.join(', '), w.outliers.join(', '));
    }
  });
  it('bar charts: the counts of table()', () => {
    const c = counts(aq, 'Month')!;
    same('categories', c.map((x) => x.label).join(', '), Object.keys(ref.counts).join(', '));
    for (const x of c) same(`count of ${x.label}`, x.count, ref.counts[x.label][0]);
  });
});

// R's own documented examples (scripts/validation/charts.R): ?hist's hist(islands) and other data, ?boxplot's
// InsectSprays and OrchardSprays, ?table's counts. No textbook prints a histogram's bins or a box plot's numbers to
// check against, so these give the chart card the package-example status (validation/packageChecked.ts).
describe('chart statistics against R’s documented examples', () => {
  const FX = join(__dirname, '..', 'engine', '__fixtures__', 'charts');
  const ref = JSON.parse(readFileSync(join(FX, 'reference.json'), 'utf8')) as {
    hist: Record<string, { x: number[]; breaks: number[]; counts: number[] }>;
    pretty: { lo: number[]; hi: number[]; n: number[]; breaks: number[] }[];
    boxes: Record<
      string,
      Record<string, { x: number[]; stats: number[]; out: number[]; q7: number[] }>
    >;
    bars: Record<string, { x: string[]; counts: Record<string, number[]> }>;
  };
  it('pretty(): the breaks R chooses', () => {
    for (const c of ref.pretty) {
      const b = prettyBreaks(c.lo[0], c.hi[0], c.n[0], 1);
      same(`pretty(c(${c.lo[0]}, ${c.hi[0]}), n = ${c.n[0]}): breaks`, b.length, c.breaks.length);
      b.forEach((v, i) => expect(v, `break ${i}`).toBeCloseTo(c.breaks[i], 10));
    }
  });
  it('histograms as R’s hist(): its breaks and counts (hist(islands), faithful, precip, rivers, Ozone, edges)', () => {
    for (const [name, h] of Object.entries(ref.hist)) {
      const r = histogram(Float64Array.from(h.x), 0, 'r');
      same(`${name}: bins`, r.bins.length, h.counts.length);
      r.bins.forEach((b, i) => {
        expect(b.from, `${name}: break ${i}`).toBeCloseTo(h.breaks[i], 10);
        same(`${name}: count ${i}`, b.count, h.counts[i]);
      });
    }
  });
  it('the round-width bins differ from R’s where values sit on an edge: faithful', () => {
    const h = ref.hist.eruptions;
    const r = histogram(Float64Array.from(h.x), 0, 'round');
    expect(r.bins.map((b) => b.from)).toEqual(h.breaks.slice(0, -1));
    expect(r.bins.map((b) => b.count)).not.toEqual(h.counts);
    expect(r.bins.reduce((s, b) => s + b.count, 0)).toBe(272);
  });
  it('box plots as R’s boxplot(): Tukey’s hinges, whiskers and outliers (InsectSprays, OrchardSprays)', () => {
    let differs = 0;
    for (const [set, groups] of Object.entries(ref.boxes))
      for (const [g, w] of Object.entries(groups)) {
        const b = boxStats(Float64Array.from(w.x), g)!;
        const got = [b.lo, b.q1, b.median, b.q3, b.hi];
        got.forEach((v, i) =>
          expect(v, `${set} ${g}: statistic ${i + 1}`).toBeCloseTo(w.stats[i], 10),
        );
        same(`${set} ${g}: outliers`, b.outliers.join(', '), w.out.join(', '));
        const t = boxStats(Float64Array.from(w.x), g, 'type7')!;
        expect(t.q1, `${set} ${g}: type 7 lower`).toBeCloseTo(w.q7[0], 10);
        expect(t.q3, `${set} ${g}: type 7 upper`).toBeCloseTo(w.q7[1], 10);
        if (Math.abs(t.q1 - b.q1) > 1e-12 || Math.abs(t.q3 - b.q3) > 1e-12) differs++;
      }
    // (hinges and type-7 quartiles differ for some groups: the option matters)
    expect(differs).toBeGreaterThan(0);
  });
  it('bar charts: the counts of table() (?table: warpbreaks’ tension, state.region)', () => {
    for (const [name, b] of Object.entries(ref.bars)) {
      const levels = [...new Set(b.x)];
      const data: Dataset = {
        names: ['v'],
        cols: [Float64Array.from(b.x, (v) => levels.indexOf(v) + 1)],
        categories: { v: levels },
      };
      const c = counts(data, 'v')!;
      for (const [label, n] of Object.entries(b.counts))
        same(`${name}: ${label}`, c.find((x) => x.label === label)?.count ?? -1, n[0]);
    }
  });
});

describe('density and Q-Q plot against R (airquality: Ozone)', () => {
  const FX = join(__dirname, '..', 'engine', '__fixtures__', 'charts');
  const aq = parseCsv(readFileSync(join(FX, 'airquality.csv'), 'utf8')).dataset;
  const ref = JSON.parse(readFileSync(join(FX, 'reference.json'), 'utf8')) as {
    density: { bw: number[]; x: number[]; y: number[] };
    qq: Record<'theoretical' | 'sample' | 'slope' | 'intercept' | 'small', number[]>;
  };
  const ozone = aq.cols[aq.names.indexOf('Ozone')];
  it('kernel density: bw.nrd0, density()’s range, the Gaussian estimate', () => {
    const bw = bandwidthNrd0(ozone);
    expect(bw, 'bandwidth (bw.nrd0)').toBeCloseTo(ref.density.bw[0], 12);
    const k = kernelDensity(ozone, ref.density.x.length);
    same('density points', k.length, ref.density.x.length);
    // (closed forms in double precision on both sides: agreement to about 1e-12)
    for (const i of [0, 31, 64, 100, 127]) {
      expect(k[i].x, `density x[${i}]`).toBeCloseTo(ref.density.x[i], 10);
      expect(k[i].y, `density y[${i}]`).toBeCloseTo(ref.density.y[i], 12);
    }
    expect(kernelDensity(Float64Array.from([1]))).toEqual([]);
  });
  it('normal Q-Q plot: qqnorm’s ppoints and qqline’s quartile line', () => {
    const q = qqPlot(ozone)!;
    same('Q-Q points', q.points.length, ref.qq.theoretical.length);
    for (const i of [0, 10, 57, q.points.length - 1]) {
      expect(q.points[i].theoretical, `theoretical quantile ${i}`).toBeCloseTo(
        ref.qq.theoretical[i],
        12,
      );
      expect(q.points[i].sample, `sample quantile ${i}`).toBe(ref.qq.sample[i]);
    }
    expect(q.slope, 'qqline slope').toBeCloseTo(ref.qq.slope[0], 12);
    expect(q.intercept, 'qqline intercept').toBeCloseTo(ref.qq.intercept[0], 12);
    // Up to 10 values ppoints uses a = 3/8.
    const observed = Float64Array.from(ozone.filter((v) => Number.isFinite(v)));
    const small = qqPlot(observed.slice(0, 8))!;
    small.points.forEach((p, i) =>
      expect(p.theoretical, `small sample: quantile ${i}`).toBeCloseTo(ref.qq.small[i], 12),
    );
    expect(qqPlot(Float64Array.from([1, 2]))).toBeNull();
  });
});

describe('chart card', () => {
  it('says what it needs, and takes the chart kind from the Add menu entries', () => {
    expect(chartAnalysis.blocked(o({}), ctx())).toMatch(/Choose a variable/);
    expect(chartAnalysis.blocked(o({ x: 'x' }), { ...ctx(), data: null })).toMatch(/raw data/);
    expect(chartAnalysis.blocked(o({ kind: 'scatter', x: 'x' }), ctx())).toMatch(/vertical axis/);
    expect(chartAnalysis.blocked(o({ kind: 'scatter', x: 'x', y: 'x' }), ctx())).toMatch(
      /two different/,
    );
    expect(chartAnalysis.blocked(o({ x: 't' }), ctx())).toMatch(/text column/);
    const many = {
      names: ['x', 'm'],
      cols: [
        Float64Array.from({ length: 20 }, (_, i) => i),
        Float64Array.from({ length: 20 }, (_, i) => i * 2),
      ],
    };
    expect(chartAnalysis.blocked(o({ kind: 'bar', x: 'm' }), ctx(many))).toMatch(
      /too many distinct values/,
    );
    expect(chartAnalysis.blocked(o({ kind: 'box', x: 'x', group: 'm' }), ctx(many))).toMatch(
      /group by/,
    );
    // A text column with more than 12 categories is refused as a group (it was drawn ungrouped without a word);
    // a bar chart counts up to 30 of its categories.
    const letters = Array.from({ length: 31 }, (_, i) => `c${i + 1}`);
    const text = {
      names: ['x', 'k', 'w'],
      cols: [
        Float64Array.from({ length: 31 }, (_, i) => i),
        Float64Array.from({ length: 31 }, (_, i) => (i % 13) + 1),
        Float64Array.from({ length: 31 }, (_, i) => i + 1),
      ],
      categories: { k: letters.slice(0, 13), w: letters },
    };
    expect(chartAnalysis.blocked(o({ kind: 'box', x: 'x', group: 'k' }), ctx(text))).toMatch(
      /group by \(at most 12\)/,
    );
    expect(chartAnalysis.blocked(o({ kind: 'bar', x: 'k' }), ctx(text))).toBeNull();
    expect(chartAnalysis.blocked(o({ kind: 'bar', x: 'w' }), ctx(text))).toMatch(/at most 30/);
    expect(chartAnalysis.blocked(o({ x: 'gone' }), ctx())).toMatch(/gone/);
    expect(
      chartAnalysis.blocked(o({ kind: 'scatter', x: 'x', y: 'y', group: 't' }), ctx()),
    ).toBeNull();
    const entries = chartAnalysis.entries!.map(
      (e) => e.options(chartAnalysis.defaults(ctx())).kind,
    );
    expect(entries).toEqual(['histogram', 'scatter', 'box', 'bar']);
    // Old Faithful: two continuous columns, nothing to count, so no bar chart on offer
    const kinds = (n: number, c: number, cur: ChartKind) =>
      chartKindsFor(n, c, cur).map(([k]) => k);
    expect(kinds(2, 0, 'histogram')).toEqual(['histogram', 'scatter', 'box']);
    expect(kinds(1, 0, 'histogram')).toEqual(['histogram', 'box']);
    expect(kinds(0, 2, 'bar')).toEqual(['bar']);
    // a saved card keeps the kind it was made with
    expect(kinds(2, 0, 'bar')).toEqual(['histogram', 'scatter', 'box', 'bar']);
    expect(chartAnalysis.parseOptions({ kind: 'pie', x: 'x', bins: 999, fit: 'yes' })).toEqual({
      kind: 'histogram',
      x: 'x',
      y: '',
      group: '',
      bins: 200,
      binRule: 'round',
      boxQuartiles: 'hinges',
      fit: false,
    });
    // (unknown values fall back to the defaults; the R-style bins and type-7 quartiles are kept)
    expect(chartAnalysis.parseOptions({ binRule: 'r', boxQuartiles: 'type7' })).toMatchObject({
      binRule: 'r',
      boxQuartiles: 'type7',
    });
    expect(chartAnalysis.parseOptions({ binRule: 'sturges', boxQuartiles: 'x' })).toMatchObject({
      binRule: 'round',
      boxQuartiles: 'hinges',
    });
    expect(chartColumns(o({ kind: 'scatter', x: 'x', y: 'y', group: 'g' }))).toEqual([
      'x',
      'y',
      'g',
    ]);
    expect(chartColumns(o({ kind: 'histogram', x: 'x', group: 'g' }))).toEqual(['x']);
    expect(chartAnalysis.cardTitle!(o({ kind: 'scatter', x: 'x', y: 'y' }))).toBe(
      'Scatterplot: x and y',
    );
    expect(chartAnalysis.summary(o({ kind: 'box', x: 'x', group: 'g' }))).toBe(
      'box plot of x by g',
    );
    expect(chartAnalysis.fingerprint(o({ kind: 'histogram', x: 'x', bins: 5 }), ctx())).not.toBe(
      chartAnalysis.fingerprint(o({ kind: 'histogram', x: 'x', bins: 6 }), ctx()),
    );
  });
  it('computes each chart and renders it as SVG', async () => {
    const hist = await chartAnalysis.run(o({ x: 'x' }), ctx(), () => {});
    expect(hist).toMatchObject({ kind: 'histogram', x: 'x', n: 9 });
    const sc = chartResult(o({ kind: 'scatter', x: 'x', y: 'y', group: 't', fit: true }), data);
    expect(sc).toMatchObject({ kind: 'scatter', n: 9, omitted: 0, groups: ['a', 'b', 'c'] });
    if (sc.kind === 'scatter') {
      expect(sc.points[2].g).toBe(0);
      expect(sc.points[4].g).toBe(2);
      expect(sc.fit!.slope).toBeCloseTo(2, 1);
    }
    const box = chartResult(o({ kind: 'box', x: 'y', group: 'g' }), data);
    if (box.kind === 'box')
      expect(box.boxes.map((b) => [b.label, b.n])).toEqual([
        ['1', 5],
        ['2', 5],
      ]);
    const bar = chartResult(o({ kind: 'bar', x: 't' }), data);
    expect(bar).toMatchObject({ kind: 'bar', n: 10 });
    for (const r of [hist, sc, box, bar]) {
      const html = renderToStaticMarkup(<chartAnalysis.View result={r} options={o({})} current />);
      expect(html).toContain('<svg');
      expect(html).toContain('axis-title');
    }
    expect(
      renderToStaticMarkup(<chartAnalysis.View result={sc} options={o({})} current />),
    ).toContain('fit-line');
  });
  it('draws a plot panel under every chart, and the scatterplot’s legend inside its SVG', () => {
    const sc = chartResult(o({ kind: 'scatter', x: 'x', y: 'y', group: 't', fit: true }), data);
    const hist = chartResult(o({ x: 'x' }), data);
    for (const r of [sc, hist])
      expect(
        renderToStaticMarkup(<chartAnalysis.View result={r} options={o({})} current />),
      ).toContain('class="plot-panel"');
    const html = renderToStaticMarkup(<chartAnalysis.View result={sc} options={o({})} current />);
    const svg = html.slice(html.indexOf('<svg'), html.indexOf('</svg>'));
    expect(svg).toContain('aria-label="Legend"');
    for (const l of ['a', 'b', 'c', 'Least squares']) expect(svg).toContain(`>${l}</text>`);
    expect(html).not.toContain('Colours:');
    // (no groups and no line: one colour, nothing to tell apart)
    const plain = chartResult(o({ kind: 'scatter', x: 'x', y: 'y', fit: false }), data);
    expect(
      renderToStaticMarkup(<chartAnalysis.View result={plain} options={o({})} current />),
    ).not.toContain('aria-label="Legend"');
  });
  it('caps the points it stores and counts the rest', () => {
    const n = MAX_POINTS + 7;
    const big = {
      names: ['a', 'b'],
      cols: [
        Float64Array.from({ length: n }, (_, i) => i),
        Float64Array.from({ length: n }, (_, i) => i % 13),
      ],
    };
    const r = chartResult(o({ kind: 'scatter', x: 'a', y: 'b', fit: false }), big);
    expect(r).toMatchObject({ kind: 'scatter', n, omitted: 7, fit: null });
  });
});

describe('the chart kinds on offer follow the data', () => {
  it('offers no bar chart for Old Faithful (two continuous columns), with the reason', () => {
    const faithful = parseCsv(
      'eruptions,waiting\n' +
        Array.from({ length: 40 }, (_, i) => `${(1.5 + i * 0.09).toFixed(3)},${45 + i}`).join('\n'),
    ).dataset;
    const form = (k: ChartKind) =>
      renderToStaticMarkup(
        <chartAnalysis.Options
          options={o({ kind: k })}
          set={() => {}}
          ctx={ctx(faithful)}
          disabled={false}
        />,
      );
    const html = form('histogram');
    expect(html).toContain('Scatterplot');
    expect(html).not.toContain('>Bar chart<');
    expect(html).toContain('No bar chart: no column has few enough distinct values');
    // a categorical column brings it back, without the hint
    const withCat = parseCsv('x,g\n1,a\n2,b\n3,a\n4,b\n').dataset;
    const html2 = renderToStaticMarkup(
      <chartAnalysis.Options options={o({})} set={() => {}} ctx={ctx(withCat)} disabled={false} />,
    );
    expect(html2).toContain('>Bar chart<');
    expect(html2).not.toContain('No bar chart');
  });
});
