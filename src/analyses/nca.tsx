// Necessary condition analysis as an analysis card (Dul 2016), on data columns
// or on the construct scores of a PLS-SEM model (Richter et al. 2020).

import type { Dataset } from '../engine/types';
import { fmt } from '../format';
import {
  bottleneckText,
  NCA_CEILINGS,
  NCA_UNITS,
  type NcaCeiling,
  type NcaCondition,
  type NcaExtra,
  type NcaOutlier,
  type NcaResult,
  type NcaUnit,
} from '../rengine/nca';
import { ChartFrame, type AxisLabels } from '../components/ChartFrame';
import type { FigureSpec, GgLayer } from '../figure/ggplot';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { fingerprint } from './codec';
import type { AnalysisCtx, AnalysisType } from './types';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { PlotPanel } from '../figure/panel';

export type NcaPreset = {
  x: string[];
  y: string;
  source?: 'data' | 'scores';
  permutations?: number;
  outliers?: boolean;
};

/** Options of the NCA card; `outliers` adds the robustness checks (NCA's nca_outliers). */
export interface NcaOptions {
  source: 'data' | 'scores';
  x: string[];
  y: string;
  permutations: number;
  outliers: boolean;
  /** The ceiling lines shown (NCA's ceilings); all three are computed. */
  ceilings: NcaCeiling[];
  /** Theoretical scope (X min, X max, Y min, Y max); null: the empirical scope. */
  scope: [number, number, number, number] | null;
  /** The bottleneck table's units (NCA's bottleneck.x and bottleneck.y). */
  bottleneckX: NcaUnit;
  bottleneckY: NcaUnit;
  /** The bottleneck steps as typed: a number of equal steps, or two or more Y levels separated by commas. */
  steps: string;
  /** Data rows to leave out, as typed (row numbers separated by commas). */
  exclude: string;
  /** The robustness checks also take out pairs of cases (nca_outliers with k = 2). */
  outlierPairs: boolean;
  /** That list condensed as Dul (2027): pairs that add nothing beyond the entry above are hidden. */
  condensed: boolean;
}

/** The card's choices with their own published checks (validation/cards.ts). */
export const NCA_MODES = [
  'ceiling:clp',
  'scope:theoretical',
  'bottleneck:units',
  'exclude',
  'outliers:pairs',
] as const;

export const CEILING_NAME: Record<NcaCeiling, string> = {
  ce_fdh: 'CE-FDH',
  cr_fdh: 'CR-FDH',
  c_lp: 'C-LP',
};
const CEILING_KEY = { ce_fdh: 'ceFdh', cr_fdh: 'crFdh', c_lp: 'cLp' } as const;
const UNIT_NAME: Record<NcaUnit, string> = {
  'percentage.range': '% of range',
  'percentage.max': '% of maximum',
  actual: 'actual values',
  percentile: 'percentiles',
};

/** Numbers typed with commas or spaces between them; null when any is not a number. */
export function numberList(text: string): number[] | null {
  const parts = text
    .split(/[\s,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  const out = parts.map(Number);
  return out.every(Number.isFinite) ? out : null;
}

/** The bottleneck steps typed: one whole number of steps (1–1000), or two or more levels; null: invalid. */
export function parseSteps(text: string): number | number[] | null {
  const v = numberList(text);
  if (!v || !v.length || v.length > 1000) return null;
  if (v.length === 1) return Number.isInteger(v[0]) && v[0] >= 1 && v[0] <= 1000 ? v[0] : null;
  return v;
}

/** The rows to leave out typed: whole numbers of at least 1; null: invalid. */
export function parseExclude(text: string): number[] | null {
  const v = numberList(text);
  if (!v || !v.every((r) => Number.isInteger(r) && r >= 1)) return null;
  return [...new Set(v)];
}

/** The R options of a card's settings (scope, bottleneck units and steps, rows left out). */
export function ncaExtra(o: NcaOptions): NcaExtra {
  return {
    scope: o.scope,
    bottleneckX: o.bottleneckX,
    bottleneckY: o.bottleneckY,
    steps: parseSteps(o.steps) ?? 10,
    exclude: parseExclude(o.exclude) ?? [],
    outlierPairs: o.outliers && o.outlierPairs,
    condensed: o.condensed,
  };
}

/** The ceilings a result shows, in the order of the options (results from before C-LP: CE-FDH and CR-FDH). */
const shown = (r: NcaResult, ceilings?: NcaCeiling[]) =>
  (ceilings ?? ['ce_fdh', 'cr_fdh']).filter(
    (cl) => cl !== 'c_lp' || r.conditions.every((k) => k.cLp !== undefined),
  );

/**
 * NCA's fit of a straight ceiling: its ceiling zone as a percentage of the CE-FDH zone (100 − the relative
 * difference); null when the line's zone is the larger or either is undefined (NCA's p_fit).
 */
export function ceilingFit(line: number | null | undefined, ce: number | null | undefined) {
  if (line === null || line === undefined || ce === null || ce === undefined) return null;
  if (!Number.isFinite(line) || !Number.isFinite(ce) || ce <= 0 || line > ce) return null;
  return 100 - (100 * Math.abs(line - ce)) / ce;
}

const effectOf = (
  k: { ceFdh: number | null; crFdh: number | null; cLp?: number | null },
  cl: NcaCeiling,
) => k[CEILING_KEY[cl]] ?? null;

/** Effect size labels (Dul 2016): 0–0.1 small, 0.1–0.3 medium, 0.3–0.5 large, ≥ 0.5 very large. */
export const effectLabel = (d: number) => {
  if (d < 0.1) return 'small';
  if (d < 0.3) return 'medium';
  if (d < 0.5) return 'large';
  return 'very large';
};

/**
 * The ceiling plot for ggplot2: the observations, the CE-FDH step through the peers (from the left edge of
 * the scope to the right, as drawn on screen) and the CR-FDH line inside the scope.
 */
/** The part of a straight ceiling line inside the scope, as two points; null when it misses the scope. */
function lineInScope(
  a: number | null | undefined,
  b: number | null | undefined,
  scope: [number, number, number, number],
): [number, number][] | null {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  const [x0, x1, y0, y1] = scope;
  const xa = b > 0 ? Math.max(x0, (y0 - a) / b) : x0;
  const xb = b > 0 ? Math.min(x1, (y1 - a) / b) : x1;
  return xa < xb
    ? [
        [xa, a + b * xa],
        [xb, a + b * xb],
      ]
    : null;
}

const LINE_STYLE = {
  cr_fdh: { color: '#d97706', dash: '6 3', linetype: 'dashed' as const },
  c_lp: { color: '#0f766e', dash: '2 3', linetype: 'dotted' as const },
};

function ceilingFigure(
  k: NcaCondition,
  labels: AxisLabels,
  W: number,
  H: number,
  ceilings: NcaCeiling[],
): FigureSpec {
  const [x0, x1, y0, y1] = k.scope;
  const last = k.peers.y[k.peers.y.length - 1];
  const layers: GgLayer[] = [
    {
      geom: 'point',
      series: 'Observations',
      color: '#64748b',
      x: k.points.x,
      y: k.points.y,
    },
  ];
  if (ceilings.includes('ce_fdh'))
    layers.push({
      geom: 'step',
      series: 'CE-FDH ceiling',
      color: '#6d28d9',
      x: [x0, ...k.peers.x, x1],
      y: [k.peers.y[0], ...k.peers.y, last],
    });
  for (const cl of ['cr_fdh', 'c_lp'] as const) {
    if (!ceilings.includes(cl)) continue;
    const seg =
      cl === 'cr_fdh'
        ? lineInScope(k.intercept, k.slope, k.scope)
        : lineInScope(k.lpIntercept, k.lpSlope, k.scope);
    if (seg)
      layers.push({
        geom: 'line',
        series: `${CEILING_NAME[cl]} ceiling`,
        color: LINE_STYLE[cl].color,
        linetype: LINE_STYLE[cl].linetype,
        x: seg.map((q) => q[0]),
        y: seg.map((q) => q[1]),
      });
  }
  return {
    title: `Ceiling lines for ${k.x}`,
    x: { title: labels.x, limits: [x0, x1] },
    y: { title: labels.y, limits: [y0, y1] },
    width: W,
    height: H,
    layers,
  };
}

export function CeilingPlot({
  k,
  y,
  ceilings = ['ce_fdh', 'cr_fdh'],
}: {
  k: NcaCondition;
  y: string;
  ceilings?: NcaCeiling[];
}) {
  const W = 360;
  const H = 280;
  const pad = { l: 48, r: 12, t: 12, b: 40 };
  const [x0, x1, y0, y1] = k.scope;
  const sx = (v: number) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((y1 - v) / (y1 - y0 || 1)) * (H - pad.t - pad.b);
  const step = k.peers.x
    .flatMap((px, i) =>
      i === 0
        ? [`M ${sx(x0)} ${sy(k.peers.y[0])}`, `L ${sx(px)} ${sy(k.peers.y[0])}`]
        : [`L ${sx(px)} ${sy(k.peers.y[i - 1])}`, `L ${sx(px)} ${sy(k.peers.y[i])}`],
    )
    .concat(`L ${sx(x1)} ${sy(k.peers.y[k.peers.y.length - 1])}`)
    .join(' ');
  const lines = (['cr_fdh', 'c_lp'] as const)
    .filter((cl) => ceilings.includes(cl))
    .map((cl) => {
      const seg =
        cl === 'cr_fdh'
          ? lineInScope(k.intercept, k.slope, k.scope)
          : lineInScope(k.lpIntercept, k.lpSlope, k.scope);
      return { cl, seg: seg && seg.map(([u, v]) => [sx(u), sy(v)]) };
    })
    .filter((l) => l.seg);
  const legend: LegendItem[] = [
    { label: 'Observations', color: '#64748b', mark: 'dot' },
    ...(ceilings.includes('ce_fdh')
      ? [{ label: 'CE-FDH ceiling', color: '#6d28d9', mark: 'line' as const }]
      : []),
    ...lines.map((l) => ({
      label: `${CEILING_NAME[l.cl]} ceiling`,
      color: LINE_STYLE[l.cl].color,
      mark: 'dash' as const,
    })),
  ];
  const lh = legendHeight(legend, W - pad.l - pad.r);
  return (
    <ChartFrame
      id={`nca:${k.x}`}
      name={`nca-${k.x}`}
      width={W}
      height={H + lh}
      defaults={{ x: k.x, y }}
      figure={(labels) => ceilingFigure(k, labels, W, H, ceilings)}
    >
      {(labels) => (
        <svg
          className="mc-chart"
          width={W}
          height={H + lh}
          role="img"
          aria-label={`Ceiling lines for ${k.x}`}
        >
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <g transform={`translate(0 ${lh})`}>
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />

            <rect
              x={pad.l}
              y={pad.t}
              width={W - pad.l - pad.r}
              height={H - pad.t - pad.b}
              fill="none"
              stroke="#cbd5e1"
            />
            {k.points.x.map((px, i) => (
              <circle
                key={i}
                cx={sx(px)}
                cy={sy(k.points.y[i])}
                r={2.6}
                fill="#64748b"
                opacity={0.6}
              />
            ))}
            {ceilings.includes('ce_fdh') && (
              <path d={step} stroke="#6d28d9" strokeWidth={1.8} fill="none" />
            )}
            {lines.map((l) => (
              <line
                key={l.cl}
                x1={l.seg![0][0]}
                y1={l.seg![0][1]}
                x2={l.seg![1][0]}
                y2={l.seg![1][1]}
                stroke={LINE_STYLE[l.cl].color}
                strokeWidth={2}
                strokeDasharray={LINE_STYLE[l.cl].dash}
              />
            ))}
            <text x={pad.l} y={H - pad.b + 14} textAnchor="middle">
              {fmt(x0, 1)}
            </text>
            <text x={W - pad.r} y={H - pad.b + 14} textAnchor="end">
              {fmt(x1, 1)}
            </text>
            <text x={pad.l - 6} y={sy(y0) + 4} textAnchor="end">
              {fmt(y0, 1)}
            </text>
            <text x={pad.l - 6} y={sy(y1) + 4} textAnchor="end">
              {fmt(y1, 1)}
            </text>
            <text
              x={pad.l + (W - pad.l - pad.r) / 2}
              y={H - 4}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.x}
            </text>
            <text
              transform={`translate(11 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.y}
            </text>
          </g>
        </svg>
      )}
    </ChartFrame>
  );
}

const yesNo = (v: boolean) => c(v ? 'yes' : '');

/** Rows of the potential outliers of one ceiling, for all conditions. */
function outlierRows(r: NcaResult, pick: (k: NcaCondition) => NcaOutlier[]): Row[] {
  return r.conditions.flatMap((k) =>
    pick(k).map((o) => [
      c(k.x),
      o.cases ? c(o.cases.join(' – ')) : c(o.case, undefined, 0),
      c(o.d),
      c(o.change),
      c(o.percent === null ? '∞' : `${fmt(o.percent, 1)}%`),
      yesNo(o.ceiling),
      yesNo(o.scope),
    ]),
  );
}

/** Effect sizes and p-values of the ceilings shown, with all cases and without each top outlier. */
function sensitivityRows(r: NcaResult, ceilings: NcaCeiling[]): Row[] {
  return r.conditions.flatMap((k) => {
    const all: Row = [
      c(k.x),
      c('all cases'),
      c(k.n, undefined, 0),
      ...ceilings.flatMap((cl) => [c(effectOf(k, cl)), pCell(k.p?.[cl] ?? null)]),
    ];
    const without = (k.robustness?.without ?? []).map(
      (w): Row => [
        c(k.x),
        c(w.cases ? `without cases ${w.cases.join(' and ')}` : `without case ${w.case}`),
        c(w.n, undefined, 0),
        ...ceilings.flatMap((cl) => [c(effectOf(w, cl)), pCell(w.p?.[cl] ?? null)]),
      ],
    );
    return [all, ...without];
  });
}

/** The robustness checks: effect size by ceiling technique and without potential outliers. */
function RobustnessTables({ r, ceilings }: { r: NcaResult; ceilings: NcaCeiling[] }) {
  const outlierColumns = [
    'Condition',
    r.outlierPairs ? 'Cases' : 'Case',
    'd without',
    'Change',
    'Change (%)',
    'Ceiling outlier',
    'Scope outlier',
  ];
  const listNote =
    (r.outlierPairs
      ? 'NCA’s nca_outliers with k = 2: single cases and pairs of cases taken out together'
      : 'NCA’s nca_outliers (one case at a time)') +
    ': corner points of the ceiling and cases at the edge of the scope, whose removal changes ' +
    'the effect size by at least 0.01 %; largest change first. ' +
    (r.outlierPairs
      ? 'A pair is named with the case that matters more on its own first' +
        (r.condensed
          ? '; condensed (Dul 2027): a pair is hidden when it changes the effect size no more ' +
            'than 0.01 % beyond the entry above it. '
          : '. ') +
        'At most 25 entries. '
      : '') +
    'C-LP has no corner points: as NCA, every case counts as a ceiling outlier, and one that ' +
    'leaves the scope unchanged is listed only when it lies on the line. ' +
    'Cases are row numbers in the data.';
  const hiddenNote = (cl: NcaCeiling) => {
    const n = r.conditions.reduce(
      (sum, k) => sum + (k.robustness?.hidden?.[CEILING_KEY[cl]] ?? 0),
      0,
    );
    return n ? `${n} more ${n === 1 ? 'entry' : 'entries'} not shown.` : undefined;
  };
  const sensitivityNote =
    'How the effect size and its p-value depend on the ceiling technique and on the most ' +
    'influential potential outlier (a case or a pair) of each ceiling (Dul 2026, robustness checks). ' +
    (r.permutations
      ? `p from ${r.permutations} permutations of the remaining cases.`
      : 'No permutation test.');
  return (
    <>
      <Table
        title="Robustness: ceiling technique and outliers"
        file="nca-robustness"
        columns={[
          'Condition',
          'Cases',
          'n',
          ...ceilings.flatMap((cl) => [`d (${CEILING_NAME[cl]})`, 'p']),
        ]}
        rows={sensitivityRows(r, ceilings)}
        note={sensitivityNote}
      />
      {ceilings.map((cl, i) => (
        <Table
          key={cl}
          title={`Potential outliers (${CEILING_NAME[cl]})`}
          file={`nca-outliers-${cl === 'ce_fdh' ? 'ce' : cl === 'cr_fdh' ? 'cr' : 'lp'}`}
          columns={outlierColumns}
          rows={outlierRows(r, (k) => k.robustness?.outliers[CEILING_KEY[cl]] ?? [])}
          note={
            [i === 0 ? listNote : '', hiddenNote(cl) ?? ''].filter(Boolean).join(' ') || undefined
          }
        />
      ))}
    </>
  );
}

/** The Y level of a bottleneck row as NCA prints it: actual values to 2 decimals, percentages as they are. */
const levelText = (v: number, unit?: NcaUnit) =>
  unit === 'actual' ? v.toFixed(2) : `${Number(v.toFixed(4))}`;

/** One bottleneck cell, with the number of cases below the X needed when X is in percentiles. */
function bottleneckCell(b: NcaCondition['bottleneck'][number], cl: NcaCeiling, unit?: NcaUnit) {
  const text = bottleneckText(b[CEILING_KEY[cl]], unit);
  const cases = unit === 'percentile' ? b.cases?.[cl] : undefined;
  return cases === undefined ? text : `${text} (${cases})`;
}

export function NcaView({ r, ceilings: chosen }: { r: NcaResult; ceilings?: NcaCeiling[] }) {
  const ceilings = shown(r, chosen);
  const lines = ceilings.filter((cl) => cl !== 'ce_fdh');
  const sizeOf = lines.length ? lines : ceilings;
  const bx = r.bottleneckX;
  const by = r.bottleneckY;
  const yHead = `${r.y} (${by ? UNIT_NAME[by] : '% of range'})`;
  const xHead = (x: string) =>
    `${x} needed (${!bx || bx === 'percentage.range' ? '%' : UNIT_NAME[bx]})`;
  const scopeNote = r.theoretical
    ? ' Theoretical scope: the effect sizes and percentages refer to the scope given (widened where a case lies outside it).'
    : '';
  const leftOut = r.excluded?.length ? ` Rows left out: ${r.excluded.join(', ')}.` : '';
  return (
    <div className="tables">
      <Table
        title="Necessary conditions"
        file="nca-effects"
        columns={[
          'Condition',
          'n',
          ...ceilings.flatMap((cl) => [`d (${CEILING_NAME[cl]})`, 'p']),
          ...sizeOf.map((cl) => `Size (${CEILING_NAME[cl]})`),
          ...(ceilings.includes('cr_fdh') ? ['Accuracy (CR-FDH)'] : []),
        ]}
        rows={r.conditions.map((k) => [
          c(k.x),
          c(k.n, undefined, 0),
          ...ceilings.flatMap((cl) => [c(effectOf(k, cl)), pCell(k.p?.[cl] ?? null)]),
          ...sizeOf.map((cl) => {
            const d = effectOf(k, cl);
            return c(d === null || !Number.isFinite(d) ? null : effectLabel(d));
          }),
          ...(ceilings.includes('cr_fdh')
            ? [c(k.accuracy === null ? null : `${fmt(k.accuracy, 1)}%`)]
            : []),
        ])}
        note={`Dul (2016): X is necessary for ${r.y} in degree when there is an empty space in the upper left of the scatter. Effect size d = ceiling zone / scope (0.1 medium, 0.3 large); ${r.permutations ? `p = (b + 1) / (R + 1) from R = ${r.permutations} permutations, b of them at least as large as the observed effect (Dul et al. 2020; Phipson & Smyth 2010, as NCA 5; p < .05 and d ≥ 0.1 are the usual criteria)` : 'no permutation test'}. CE-FDH: step-function ceiling; CR-FDH: a regression through its corner points; C-LP: the straight line closest above the corner points (linear programming).${scopeNote}${leftOut}`}
      />
      {lines.length > 0 && (
        <Table
          title="Scope and ceiling lines"
          file="nca-lines"
          note="The scope the effect sizes refer to, and the straight ceiling lines Y = intercept + slope × X. Fit: the line’s ceiling zone as a percentage of the CE-FDH zone (NCA’s fit; empty when the line’s zone is the larger)."
          columns={[
            'Condition',
            'X min',
            'X max',
            'Y min',
            'Y max',
            ...lines.flatMap((cl) => [
              `Intercept (${CEILING_NAME[cl]})`,
              `Slope (${CEILING_NAME[cl]})`,
              `Fit (${CEILING_NAME[cl]})`,
            ]),
          ]}
          rows={r.conditions.map((k) => [
            c(k.x),
            ...k.scope.map((v) => c(v)),
            ...lines.flatMap((cl) => {
              const fit = ceilingFit(effectOf(k, cl), k.ceFdh);
              return [
                ...(cl === 'cr_fdh'
                  ? [c(k.intercept), c(k.slope)]
                  : [c(k.lpIntercept ?? null), c(k.lpSlope ?? null)]),
                c(fit === null ? null : `${fmt(fit, 1)}%`),
              ];
            }),
          ])}
        />
      )}
      <div className="mc-grid">
        {r.conditions.map((k) => (
          <CeilingPlot key={k.x} k={k} y={r.y} ceilings={ceilings} />
        ))}
      </div>
      {[...lines, ...ceilings.filter((cl) => cl === 'ce_fdh')].map((cl, i) => (
        <Table
          key={cl}
          title={`Bottleneck table (${CEILING_NAME[cl]})`}
          file={
            cl === 'cr_fdh'
              ? 'nca-bottleneck'
              : cl === 'ce_fdh'
                ? 'nca-bottleneck-ce'
                : 'nca-bottleneck-lp'
          }
          columns={[yHead, ...r.conditions.map((k) => xHead(k.x))]}
          rows={r.conditions[0].bottleneck.map((b, j) => [
            c(levelText(b.y, by)),
            ...r.conditions.map((k) => c(bottleneckCell(k.bottleneck[j], cl, bx))),
          ])}
          note={
            i === 0
              ? `The level of each condition needed for a level of the outcome (Y in ${by ? UNIT_NAME[by] : '% of its range'}, X in ${bx ? UNIT_NAME[bx] : '% of its range'}${bx === 'percentile' ? '; in brackets the number of cases below it' : ''}). NN: not necessary; NA: not reached in the data.`
              : undefined
          }
        />
      ))}
      {r.conditions.some((k) => k.robustness) && <RobustnessTables r={r} ceilings={ceilings} />}
    </div>
  );
}

/** The dataset the options read: data columns, or the PLS construct scores. */
function input(o: NcaOptions, ctx: AnalysisCtx): Dataset | null {
  if (o.source === 'scores')
    return ctx.pls ? { names: ctx.pls.constructs, cols: ctx.pls.scores } : null;
  return ctx.data && !(ctx.data.moments && ctx.data.cols.length === 0) ? ctx.data : null;
}

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : null);

function NcaOptionsForm({
  options: o,
  set,
  ctx,
  disabled,
}: {
  options: NcaOptions;
  set: (o: NcaOptions) => void;
  ctx: AnalysisCtx;
  disabled: boolean;
}) {
  const ds = input(o, ctx);
  const columns = ds?.names ?? [];
  return (
    <fieldset className="card-options" disabled={disabled}>
      <p className="hint" style={{ marginTop: 0 }}>
        Is a condition necessary for the outcome — without it, no high outcome — even if it is not
        sufficient? NCA looks for an empty upper-left corner in the scatter (Dul 2016).
      </p>
      <div className="field">
        <label>Variables</label>
        <div className="segmented">
          <button
            className={o.source === 'data' ? 'on' : ''}
            onClick={() => set({ ...o, source: 'data' })}
          >
            Data columns
          </button>
          <button
            className={o.source === 'scores' ? 'on' : ''}
            disabled={!ctx.pls}
            onClick={() => set({ ...o, source: 'scores' })}
            title={
              ctx.pls
                ? 'The construct scores of the current PLS-SEM results (Richter et al. 2020)'
                : 'Calculate a PLS-SEM model first'
            }
          >
            PLS construct scores
          </button>
        </div>
      </div>
      {!ds ? (
        <div className="empty-results">
          {o.source === 'scores' ? 'Calculate a PLS-SEM model first.' : 'Import raw data first.'}
        </div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="nca-y">Outcome (Y)</label>
            <select
              id="nca-y"
              className="select"
              value={o.y}
              onChange={(e) => set({ ...o, y: e.target.value })}
            >
              <option value="">Choose…</option>
              {columns
                .filter((n) => n === o.y || !o.x.includes(n))
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </select>
          </div>
          <OrderedPicker
            label="Conditions (X)"
            columns={columns.filter((n) => n !== o.y)}
            value={o.x}
            onChange={(x) => set({ ...o, x })}
          />
          <div className="field">
            <label htmlFor="nca-perm">Permutations (0: no test)</label>
            <input
              id="nca-perm"
              className="input num"
              type="number"
              min={0}
              max={20000}
              value={o.permutations}
              onChange={(e) =>
                set({
                  ...o,
                  permutations: Math.max(
                    0,
                    Math.min(20000, Math.round(Number(e.target.value)) || 0),
                  ),
                })
              }
            />
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={o.outliers}
              onChange={(e) => set({ ...o, outliers: e.target.checked })}
            />{' '}
            Robustness checks: potential outliers and their influence on the effect sizes
          </label>
          {o.outliers && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={o.outlierPairs}
                  onChange={(e) => set({ ...o, outlierPairs: e.target.checked })}
                />{' '}
                Also take out pairs of cases (nca_outliers with k = 2)
              </label>
              {o.outlierPairs && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={o.condensed}
                    onChange={(e) => set({ ...o, condensed: e.target.checked })}
                  />{' '}
                  Condensed list: hide pairs that change the effect size no more than the entry
                  above (Dul 2027)
                </label>
              )}
            </>
          )}
          <div className="field">
            <label>Ceiling lines</label>
            {NCA_CEILINGS.map((cl) => (
              <label key={cl} className="check">
                <input
                  type="checkbox"
                  checked={o.ceilings.includes(cl)}
                  onChange={(e) =>
                    set({
                      ...o,
                      ceilings: NCA_CEILINGS.filter((v) =>
                        v === cl ? e.target.checked : o.ceilings.includes(v),
                      ),
                    })
                  }
                />{' '}
                {CEILING_NAME[cl]}
                {cl === 'c_lp' ? ' (straight line closest above the corner points)' : ''}
              </label>
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={o.scope !== null}
              onChange={(e) => {
                if (!e.target.checked) return set({ ...o, scope: null });
                const k = ds.names.indexOf(o.x[0]);
                const j = ds.names.indexOf(o.y);
                const range = (i: number): [number, number] => {
                  const v = i >= 0 ? Array.from(ds.cols[i]).filter(Number.isFinite) : [];
                  return v.length ? [Math.min(...v), Math.max(...v)] : [0, 1];
                };
                set({
                  ...o,
                  scope: [...range(k), ...range(j)] as [number, number, number, number],
                });
              }}
            />{' '}
            Theoretical scope (the possible minimum and maximum of X and Y, not only those observed)
          </label>
          {o.scope && (
            <div className="field">
              <label>Scope: X min, X max, Y min, Y max</label>
              <div style={{ display: 'flex', gap: 4 }}>
                {o.scope.map((v, i) => (
                  <input
                    key={i}
                    aria-label={['X min', 'X max', 'Y min', 'Y max'][i]}
                    className="input num"
                    type="number"
                    value={v}
                    onChange={(e) => {
                      const next = [...o.scope!] as [number, number, number, number];
                      const n = Number(e.target.value);
                      next[i] = Number.isFinite(n) ? n : 0;
                      set({ ...o, scope: next });
                    }}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="nca-by">Bottleneck table: outcome (Y) in</label>
            <select
              id="nca-by"
              className="select"
              value={o.bottleneckY}
              onChange={(e) => set({ ...o, bottleneckY: e.target.value as NcaUnit })}
            >
              {NCA_UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_NAME[u]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="nca-bx">Bottleneck table: conditions (X) in</label>
            <select
              id="nca-bx"
              className="select"
              value={o.bottleneckX}
              onChange={(e) => set({ ...o, bottleneckX: e.target.value as NcaUnit })}
            >
              {NCA_UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_NAME[u]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="nca-steps">Bottleneck steps</label>
            <input
              id="nca-steps"
              className="input"
              value={o.steps}
              onChange={(e) => set({ ...o, steps: e.target.value.slice(0, 2000) })}
            />
            <p className="hint">
              A number of equal steps (10: 0, 10, …, 100%), or two or more levels of Y separated by
              commas, in Y’s unit (for example 0, 90 percentiles). Levels outside the scope are left
              out.
            </p>
          </div>
          <div className="field">
            <label htmlFor="nca-exclude">Leave out rows</label>
            <input
              id="nca-exclude"
              className="input"
              value={o.exclude}
              placeholder="none"
              onChange={(e) => set({ ...o, exclude: e.target.value.slice(0, 2000) })}
            />
            <p className="hint">
              Row numbers in the data, separated by commas: cases left out after inspection, for
              example an outlier the robustness checks found (Dul 2026).
            </p>
          </div>
        </>
      )}
    </fieldset>
  );
}

export const ncaAnalysis: AnalysisType<NcaOptions, NcaResult> = {
  id: 'nca',
  fitsModel: (o) => o.source === 'scores',
  title: 'Necessary condition analysis',
  sub: 'NCA: ceilings, effect sizes, bottlenecks',
  group: 'Necessary conditions',
  defaults: () => ({
    source: 'data',
    x: [],
    y: '',
    permutations: 1000,
    outliers: true,
    ceilings: ['ce_fdh', 'cr_fdh'],
    scope: null,
    bottleneckX: 'percentage.range',
    bottleneckY: 'percentage.range',
    steps: '10',
    exclude: '',
    outlierPairs: false,
    condensed: true,
  }),
  parseOptions: (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const x = Array.isArray(r.x)
      ? r.x
          .slice(0, 500)
          .map(str)
          .filter((v): v is string => !!v)
      : [];
    const p = Number(r.permutations);
    const ceilings = Array.isArray(r.ceilings)
      ? NCA_CEILINGS.filter((cl) => (r.ceilings as unknown[]).includes(cl))
      : [];
    const scope =
      Array.isArray(r.scope) &&
      r.scope.length === 4 &&
      r.scope.every((v) => typeof v === 'number' && Number.isFinite(v))
        ? (r.scope as [number, number, number, number])
        : null;
    const unit = (v: unknown): NcaUnit =>
      NCA_UNITS.includes(v as NcaUnit) ? (v as NcaUnit) : 'percentage.range';
    return {
      source: r.source === 'scores' ? 'scores' : 'data',
      x: [...new Set(x)],
      y: str(r.y) ?? '',
      permutations: Number.isFinite(p) ? Math.max(0, Math.min(20000, Math.round(p))) : 1000,
      // (cards saved before the robustness checks existed keep running without them)
      outliers: r.outliers === true,
      // (cards saved before the ceiling choice show CE-FDH and CR-FDH, as then)
      ceilings: ceilings.length ? ceilings : ['ce_fdh', 'cr_fdh'],
      scope,
      bottleneckX: unit(r.bottleneckX),
      bottleneckY: unit(r.bottleneckY),
      steps: str(r.steps) ?? '10',
      exclude: str(r.exclude) ?? '',
      outlierPairs: r.outlierPairs === true,
      condensed: r.condensed !== false,
    };
  },
  Options: NcaOptionsForm,
  View: ({ result, options }) => <NcaView r={result} ceilings={options?.ceilings} />,
  blocked: (o, ctx) => {
    const ds = input(o, ctx);
    if (!ds)
      return o.source === 'scores'
        ? 'Calculate a PLS-SEM model first: NCA runs on its construct scores.'
        : 'NCA needs raw data: import a dataset (not a covariance matrix).';
    if (!o.y) return 'Choose the outcome (Y).';
    if (!o.x.length) return 'Choose at least one condition (X).';
    const missing = [o.y, ...o.x].filter((n) => !ds.names.includes(n));
    if (missing.length)
      return `Not in the ${o.source === 'scores' ? 'construct scores' : 'data'}: ${missing.join(', ')}.`;
    if (o.x.includes(o.y)) return 'The outcome cannot also be a condition.';
    if (!o.ceilings.length) return 'Choose at least one ceiling line.';
    if (o.scope && !(o.scope[0] < o.scope[1] && o.scope[2] < o.scope[3]))
      return 'The theoretical scope needs X min < X max and Y min < Y max.';
    if (parseSteps(o.steps) === null)
      return 'Bottleneck steps: a whole number of steps (1–1000), or two or more levels separated by commas.';
    if (parseExclude(o.exclude) === null)
      return 'Rows to leave out: row numbers (whole numbers from 1) separated by commas.';
    return null;
  },
  fingerprint: (o, ctx) => {
    const ds = input(o, ctx);
    if (!ds) return null;
    const cols = [o.y, ...o.x].map((n) => ds.names.indexOf(n));
    if (cols.some((k) => k < 0)) return null;
    return fingerprint([o.source, ...cols.flatMap((k) => [ds.names[k], ds.cols[k]])]);
  },
  run: async (o, ctx) => {
    const { ncaR } = await import('../rengine/nca');
    return ncaR(input(o, ctx)!, o.x, o.y, o.permutations, o.outliers, ncaExtra(o));
  },
  script: async (o, ctx) => {
    const { ncaScriptR } = await import('../rengine/nca');
    return ncaScriptR(input(o, ctx)!, o.x, o.y, o.permutations, o.outliers, ncaExtra(o));
  },
  summary: (o) => {
    if (!o.y) return 'not set up yet';
    const source = o.source === 'scores' ? ' (construct scores)' : '';
    const test = o.permutations ? `${o.permutations} permutations` : 'no test';
    const pairs = o.outlierPairs ? ` with pairs${o.condensed ? ' (condensed)' : ''}` : '';
    const robust = o.outliers ? ` · robustness checks${pairs}` : '';
    // (the ceilings named only when they are not the default CE-FDH and CR-FDH)
    const plain = o.ceilings.join() === 'ce_fdh,cr_fdh';
    const lines = plain ? '' : ` · ${o.ceilings.map((cl) => CEILING_NAME[cl]).join(', ')}`;
    const scope = o.scope ? ' · theoretical scope' : '';
    const out = parseExclude(o.exclude)?.length ? ` · without rows ${o.exclude}` : '';
    return `${o.x.join(', ') || '…'} → ${o.y}${source}${lines} · ${test}${robust}${scope}${out}`;
  },
};
