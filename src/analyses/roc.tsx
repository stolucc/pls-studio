// ROC analysis card: how well a predictor (a data column, or the fitted probabilities of a logistic regression)
// separates the two values of a binary outcome: the ROC curve, AUC with DeLong or bootstrap intervals, the optimal
// cut-point with sensitivity, specificity, PPV and NPV, the partial AUC, and DeLong's test comparing two curves (pROC).

import { useState } from 'react';
import { ChartFrame } from '../components/ChartFrame';
import { OrderedPicker } from '../components/OrderedPicker';
import { WarningList } from '../components/results/Admissibility';
import { c, pCell, Table } from '../components/results/Table';
import type { GgLayer } from '../figure/ggplot';
import { OTHER_COLOR, seriesColor } from '../figure/palette';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { PlotPanel } from '../figure/panel';
import { fmt, pIs } from '../format';
import type { RocInput, RocPoints, RocResult } from '../rengine/roc';
import { rocColumns } from '../rengine/roc';
import {
  Choice,
  clampNum,
  ColumnSelect,
  columnsFingerprint,
  flag,
  Hint,
  isObj,
  missingColumns,
  name,
  names,
  NumField,
  oneOf,
  rawData,
} from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

export interface RocOptions {
  response: string;
  /** The outcome value that marks a case; null: the higher value. */
  positive: number | null;
  source: RocInput['source'];
  predictor: string;
  predictors: string[];
  /** Interaction terms of the logistic regression (products of its predictors). */
  interactions: string[][];
  direction: RocInput['direction'];
  ciMethod: RocInput['ciMethod'];
  bootN: number;
  cutpoint: RocInput['cutpoint'];
  compare: RocInput['compare'];
  compareMethod: RocInput['compareMethod'];
  /** DeLong's unpaired test: the normal reference (default, Hanley & McNeil 1983) or pROC's t. */
  unpairedReference: 'normal' | 't';
  predictor2: string;
  group: string;
  pauc: boolean;
  paucFocus: 'specificity' | 'sensitivity';
  paucFrom: number;
  paucTo: number;
  paucCorrect: boolean;
  /** The partial AUC's estimator: pROC's trapezoid (default) or Dodd & Pepe's empirical one (Stata's rocreg). */
  paucMethod: 'trapezoid' | 'empirical';
}
type Result = RocResult & { input: RocInput };

/** The card's statistically distinct modes (validation/cards.ts). */
export const ROC_MODES = [
  'ci:delong',
  'ci:hanley',
  'ci:bootstrap',
  'source:logistic',
  'direction',
  'positive',
  'cutpoint:youden',
  'cutpoint:closest.topleft',
  'compare:paired',
  'compare:groups',
  'compare:groups:t',
  'compare:bootstrap',
  'compare:venkatraman',
  'pauc',
  'pauc:correct',
  'pauc:empirical',
] as const;

/** The distinct values of a column (up to `max`), with a text column's labels. */
function valuesOf(ctx: AnalysisCtx, column: string, max = 12): [number, string][] {
  const data = rawData(ctx);
  const k = data?.names.indexOf(column) ?? -1;
  if (!data || k < 0) return [];
  const seen = new Set<number>();
  for (const v of data.cols[k]) {
    if (!Number.isNaN(v)) seen.add(v);
    if (seen.size > max) return [];
  }
  const cats = data.categories?.[column];
  return [...seen]
    .sort((a, b) => a - b)
    .map((v) => [v, cats && Number.isInteger(v) && cats[v - 1] ? cats[v - 1] : String(v)]);
}

const COMPARE_HINTS: Record<RocOptions['compare'], string | undefined> = {
  none: undefined,
  paired: 'Two ROC curves of the same cases (paired).',
  groups: 'The predictor’s ROC curves in two independent groups (unpaired).',
};
const TEST_HINTS: Record<RocOptions['compareMethod'], string> = {
  delong:
    'DeLong, DeLong & Clarke-Pearson (1988): the difference of the two AUCs over its standard error.',
  bootstrap:
    'The difference of the two AUCs over its bootstrap standard error (stratified, the samples and seed of the interval). With a partial AUC chosen, it compares the partial AUCs (Robin et al. 2011).',
  venkatraman:
    'Venkatraman (2000) and Venkatraman & Begg (1996): a permutation test of whether the two curves differ anywhere, not only in their area.',
};
const TEST_NAMES: Record<RocOptions['compareMethod'], string> = {
  delong: 'DeLong',
  bootstrap: 'bootstrap',
  venkatraman: 'Venkatraman',
};

function RocOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<RocOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length) {
    return <div className="empty-results">Import data with a binary outcome first.</div>;
  }
  const values = valuesOf(ctx, o.response);
  const taken = [o.response, o.predictor, o.predictor2, o.group].filter(Boolean);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>
        How well a score separates cases from controls: the ROC curve, the area under it (AUC; 0.5
        is chance, 1 is perfect separation), the best cut-point and its sensitivity and specificity
        (pROC, Robin et al. 2011).
      </Hint>
      <div className="row2">
        <ColumnSelect
          id="roc-response"
          label="Outcome (two values)"
          value={o.response}
          columns={columns}
          exclude={taken.filter((x) => x !== o.response)}
          onChange={(response) => set({ ...o, response, positive: null })}
        />
        <div className="field">
          <label htmlFor="roc-positive">Cases are</label>
          <select
            id="roc-positive"
            className="select"
            value={o.positive === null ? '' : String(o.positive)}
            onChange={(e) =>
              set({ ...o, positive: e.target.value === '' ? null : Number(e.target.value) })
            }
          >
            <option value="">The higher value</option>
            {values.map(([v, label]) => (
              <option key={v} value={String(v)}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Choice
        label="Predictor"
        value={o.source}
        onChange={(source) => set({ ...o, source })}
        options={
          [
            ['column', 'A data column'],
            ['logistic', 'Logistic regression'],
          ] as const
        }
        hint={
          o.source === 'logistic'
            ? 'The fitted probabilities of a logistic regression of the outcome on the predictors below (the model of the Regression card with a binomial family and logit link).'
            : undefined
        }
      />
      {o.source === 'column' ? (
        <div className="row2">
          <ColumnSelect
            id="roc-predictor"
            label="Predictor (score, test result)"
            value={o.predictor}
            columns={columns}
            exclude={taken.filter((x) => x !== o.predictor)}
            onChange={(predictor) => set({ ...o, predictor })}
          />
          <div className="field">
            <label htmlFor="roc-direction">Cases have</label>
            <select
              id="roc-direction"
              className="select"
              value={o.direction}
              onChange={(e) => set({ ...o, direction: e.target.value as RocOptions['direction'] })}
            >
              <option value="auto">Decided from the data (medians)</option>
              <option value="<">Higher values</option>
              <option value=">">Lower values</option>
            </select>
          </div>
        </div>
      ) : (
        <>
          <OrderedPicker
            label="Predictors of the logistic regression"
            columns={columns.filter((n) => n !== o.response && n !== o.group)}
            value={o.predictors}
            onChange={(predictors) => set({ ...o, predictors })}
          />
          {o.predictors.length >= 2 && <RocInteractions o={o} set={set} />}
        </>
      )}
      <div className="row2">
        <Choice
          label="AUC interval"
          value={o.ciMethod}
          onChange={(ciMethod) => set({ ...o, ciMethod })}
          options={
            [
              ['delong', 'DeLong'],
              ['hanley', 'Hanley & McNeil'],
              ['bootstrap', 'Bootstrap'],
            ] as const
          }
          hint="DeLong et al. (1988), pROC’s and Stata’s default; Hanley & McNeil (1982), their original formula, with its two pair probabilities counted from the data; or a stratified bootstrap."
        />
        {o.ciMethod === 'bootstrap' && (
          <NumField
            id="roc-boot"
            label="Bootstrap samples"
            value={o.bootN}
            lo={100}
            hi={100000}
            step={100}
            int
            onChange={(bootN) => set({ ...o, bootN })}
          />
        )}
      </div>
      <Choice
        label="Best cut-point"
        value={o.cutpoint}
        onChange={(cutpoint) => set({ ...o, cutpoint })}
        options={
          [
            ['youden', 'Youden’s J'],
            ['closest.topleft', 'Closest to top-left'],
          ] as const
        }
        hint={
          o.cutpoint === 'youden'
            ? 'The threshold with the largest sensitivity + specificity − 1.'
            : 'The threshold whose point is nearest the corner of perfect separation, (1 − sensitivity)² + (1 − specificity)².'
        }
      />
      <Choice
        label="Compare with"
        value={o.compare}
        onChange={(compare) => set({ ...o, compare })}
        options={
          [
            ['none', 'Nothing'],
            ['paired', 'A second predictor'],
            ['groups', 'Two groups'],
          ] as const
        }
        hint={COMPARE_HINTS[o.compare]}
      />
      {o.compare !== 'none' && (
        <Choice
          label="Test"
          value={o.compareMethod}
          onChange={(compareMethod) => set({ ...o, compareMethod })}
          options={
            [
              ['delong', 'DeLong'],
              ['bootstrap', 'Bootstrap'],
              ['venkatraman', 'Venkatraman'],
            ] as const
          }
          hint={TEST_HINTS[o.compareMethod]}
        />
      )}
      {o.compare === 'groups' && o.compareMethod === 'delong' && (
        <Choice
          label="p-value from"
          value={o.unpairedReference}
          onChange={(unpairedReference) => set({ ...o, unpairedReference })}
          options={
            [
              ['normal', 'Normal (z)'],
              ['t', 't (pROC)'],
            ] as const
          }
          hint={
            o.unpairedReference === 'normal'
              ? 'The difference of the two independent AUCs over its standard error against the normal distribution (Hanley & McNeil 1983; DeLong et al. 1988; Stata’s roccomp).'
              : 'pROC’s unpaired test: the same statistic against a t distribution with Welch-type degrees of freedom.'
          }
        />
      )}
      {o.compare === 'paired' && (
        <ColumnSelect
          id="roc-predictor2"
          label="Second predictor"
          value={o.predictor2}
          columns={columns}
          exclude={taken.filter((x) => x !== o.predictor2)}
          onChange={(predictor2) => set({ ...o, predictor2 })}
        />
      )}
      {o.compare === 'groups' && (
        <ColumnSelect
          id="roc-group"
          label="Grouping column (two values)"
          value={o.group}
          columns={columns}
          exclude={taken.filter((x) => x !== o.group)}
          onChange={(group) => set({ ...o, group })}
        />
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={o.pauc}
          onChange={(e) => set({ ...o, pauc: e.target.checked })}
        />{' '}
        Partial AUC
      </label>
      {o.pauc && (
        <>
          <div className="row2">
            <Choice
              label="Over a range of"
              value={o.paucFocus}
              onChange={(paucFocus) => set({ ...o, paucFocus })}
              options={
                [
                  ['specificity', 'Specificity'],
                  ['sensitivity', 'Sensitivity'],
                ] as const
              }
            />
            <NumField
              id="roc-pauc-from"
              label="From"
              value={o.paucFrom}
              lo={0}
              hi={0.99}
              step={0.05}
              onChange={(paucFrom) => set({ ...o, paucFrom })}
            />
            <NumField
              id="roc-pauc-to"
              label="To"
              value={o.paucTo}
              lo={0.01}
              hi={1}
              step={0.05}
              onChange={(paucTo) => set({ ...o, paucTo })}
            />
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={o.paucCorrect}
              onChange={(e) => set({ ...o, paucCorrect: e.target.checked })}
            />{' '}
            McClish’s correction (0.5 for chance, 1 for a perfect test)
          </label>
          <Choice
            label="Estimator"
            value={o.paucMethod}
            onChange={(paucMethod) => set({ ...o, paucMethod })}
            options={
              [
                ['trapezoid', 'Trapezoid (pROC)'],
                ['empirical', 'Empirical (Stata rocreg)'],
              ] as const
            }
            hint="pROC integrates the empirical curve with the trapezoid rule; Dodd & Pepe’s (2003) empirical estimator averages, over the cases, the share of the false-positive range below each case’s placement value (Pepe 2003; Stata’s rocreg, pauc()). They differ slightly where the curve steps; the empirical one is offered over a range of specificity."
          />
        </>
      )}
    </fieldset>
  );
}

/** The ROC curves: the main one first, then the comparison's. */
function RocChart({ r }: { r: Result }) {
  const W = 400;
  const comparison = r.comparison;
  const curves: { label: string; points: RocPoints }[] = [];
  if (comparison?.type === 'groups') {
    comparison.curves.forEach((points, i) =>
      curves.push({ label: `Group ${comparison.groups?.[i] ?? i + 1}`, points }),
    );
  } else {
    curves.push({ label: r.input.predictor || 'Fitted probability', points: r.curve });
    if (comparison) curves.push({ label: r.input.predictor2, points: comparison.curves[0] });
  }
  const best = r.best[0];
  const showBest = !!best && comparison?.type !== 'groups';
  // The key: every curve, and the best cut-point's dot when it is drawn.
  const legend: LegendItem[] = [
    ...curves.map((cv, i): LegendItem => ({ label: cv.label, color: seriesColor(i) })),
    ...(showBest ? [{ label: 'Best cut-point', color: seriesColor(0), mark: 'dot' as const }] : []),
  ];
  const top = legendHeight(legend, W - 56 - 16);
  const H = 400 + top;
  const pad = { l: 56, r: 16, t: 14 + top, b: 44 };
  const size = W - pad.l - pad.r;
  const sx = (v: number) => pad.l + v * size;
  const sy = (v: number) => pad.t + (1 - v) * (H - pad.t - pad.b);
  const path = (p: RocPoints) =>
    p.fpr.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(p.tpr[i]).toFixed(1)}`).join('');
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];
  return (
    <ChartFrame
      id="roc:curve"
      name="roc-curve"
      width={W}
      height={H}
      defaults={{
        x: '1 − specificity (false positive rate)',
        y: 'Sensitivity (true positive rate)',
      }}
      figure={(labels) => {
        // (the legend's names when it has two or more entries, as on screen)
        const named = legend.length > 1;
        return {
          title: 'ROC curve',
          x: { title: labels.x, limits: [0, 1] },
          y: { title: labels.y, limits: [0, 1] },
          width: W,
          height: H - top,
          layers: [
            {
              geom: 'segment',
              color: OTHER_COLOR,
              linetype: 'dashed',
              x: [0],
              y: [0],
              xend: [1],
              yend: [1],
            },
            ...curves.map(
              (cv, i): GgLayer => ({
                geom: 'line',
                series: named ? cv.label : '',
                color: seriesColor(i),
                x: cv.points.fpr,
                y: cv.points.tpr,
              }),
            ),
            ...(showBest
              ? [
                  {
                    geom: 'point' as const,
                    series: 'Best cut-point',
                    color: seriesColor(0),
                    x: [1 - best.specificity],
                    y: [best.sensitivity],
                  },
                ]
              : []),
          ],
        };
      }}
      caption={
        <span className="hint">
          The diagonal is a predictor no better than chance.
          {showBest &&
            ` Best cut-point (${r.cutpoint === 'youden' ? 'Youden’s J' : 'closest to the top-left corner'}): threshold ${fmt(best.threshold)}.`}
        </span>
      }
    >
      {(labels) => (
        <svg className="mc-chart data-chart" width={W} height={H} role="img" aria-label="ROC curve">
          <SvgLegend items={legend} x={pad.l} y={4} width={size} />
          <PlotPanel x={pad.l} y={pad.t} width={size} height={H - pad.t - pad.b} />
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid-line" x1={sx(0)} x2={sx(1)} y1={sy(t)} y2={sy(t)} />
              <line className="grid-line" x1={sx(t)} x2={sx(t)} y1={sy(0)} y2={sy(1)} />
              <text x={pad.l - 6} y={sy(t) + 4} textAnchor="end">
                {fmt(t, 1)}
              </text>
              <text x={sx(t)} y={H - pad.b + 16} textAnchor="middle">
                {fmt(t, 1)}
              </text>
            </g>
          ))}
          <line className="ref-line" x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} />
          {curves.map((cv, i) => (
            <path key={i} d={path(cv.points)} fill="none" stroke={seriesColor(i)} strokeWidth={2} />
          ))}
          {showBest && (
            <circle
              cx={sx(1 - best.specificity)}
              cy={sy(best.sensitivity)}
              r={5}
              fill={seriesColor(0)}
              stroke="white"
            />
          )}
          <text x={pad.l + size / 2} y={H - 4} textAnchor="middle" className="axis-title">
            {labels.x}
          </text>
          <text
            transform={`translate(14 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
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

function ComparisonTable({ r, pct }: { r: Result; pct: number }) {
  const k = r.comparison;
  if (!k) return null;
  const paired = k.type === 'paired';
  const names = paired
    ? [r.input.predictor || 'Fitted probability', r.input.predictor2]
    : (k.groups ?? [1, 2]).map((g) => `Group ${g}`);
  const symbol = k.method === 'venkatraman' ? 'E' : k.method === 'bootstrap' || !paired ? 'D' : 'Z';
  const stat = k.df
    ? `D(${fmt(k.df, 1)}) = ${fmt(k.statistic)}`
    : `${symbol} = ${fmt(k.statistic)}`;
  const area = k.partial ? 'partial AUC' : 'AUC';
  const diff = k.ciLow !== null && k.ciHigh !== null ? `[${fmt(k.ciLow)}, ${fmt(k.ciHigh)}]` : '';
  return (
    <Table
      title={`Comparison of two ${paired ? 'predictors' : 'groups'} (${TEST_NAMES[k.method]}, ${paired ? 'paired' : 'unpaired'})`}
      file="roc-comparison"
      columns={[
        `${area} ${names[0]}`,
        `${area} ${names[1]}`,
        'Statistic',
        'p',
        `${pct}% CI of the difference`,
      ]}
      rows={[[c(k.aucs[0]), c(k.aucs[1]), c(stat), pCell(k.p), c(diff)]]}
      note={`${TEST_HINTS[k.method]} A small p means the curves differ${k.method === 'venkatraman' ? '' : ` in their ${area}`}. Both curves take the main curve’s direction (${r.direction === '<' ? 'higher' : 'lower'} values mark cases), so an AUC below 0.5 means the ${paired ? 'predictor' : 'predictor in that group'} works the other way.`}
    />
  );
}

function RocView({ r }: { r: Result }) {
  const pct = Math.round(r.input.confidence * 100);
  const intervalName =
    r.ciMethod === 'delong'
      ? 'DeLong'
      : r.ciMethod === 'hanley'
        ? 'Hanley & McNeil'
        : `bootstrap, ${r.input.bootN} samples`;
  const cases = r.levels[1];
  const items: [string, string][] = [
    ['AUC', fmt(r.auc)],
    [`${pct}% CI (${intervalName})`, `[${fmt(r.aucCi.low)}, ${fmt(r.aucCi.high)}]`],
    ['Std. error (DeLong)', fmt(r.aucSe)],
    ['Cases / controls', `${r.cases} / ${r.controls}`],
  ];
  if (r.partial) items.push(['Partial AUC', fmt(r.partial.value)]);
  const directionText = r.direction === '<' ? 'higher' : 'lower';
  return (
    <div className="tables">
      <div className="stat-cards">
        {items.map(([k, v]) => (
          <div className="stat-card" key={k}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 0 }}>
        {`Cases: ${r.input.response} = ${cases}; ${directionText} predictor values mark cases (${r.n} complete rows; ${r.engine.package} ${r.engine.version}).`}
        {r.partial &&
          r.input.pauc &&
          ` Partial AUC over ${r.input.pauc.focus} ${r.input.pauc.from} to ${r.input.pauc.to}${r.input.pauc.correct ? ' (McClish-corrected)' : ''}${r.partial.method === 'empirical' ? ' (empirical estimator, Dodd & Pepe 2003)' : ''}${r.partial.ciLow !== null ? `, ${pct}% bootstrap CI [${fmt(r.partial.ciLow)}, ${fmt(r.partial.ciHigh!)}]` : ''}.`}
        {r.comparison && ` Comparison: p ${pIs(r.comparison.p)}.`}
      </p>
      <RocChart r={r} />
      <Table
        title={`Best cut-point (${r.cutpoint === 'youden' ? 'Youden’s J' : 'closest to the top-left corner'})`}
        file="roc-cutpoint"
        columns={[
          'Threshold',
          'Sensitivity',
          'Specificity',
          'PPV',
          'NPV',
          'Accuracy',
          'Youden’s J',
        ]}
        rows={r.best.map((b) => [
          c(b.threshold),
          c(b.sensitivity),
          c(b.specificity),
          c(b.ppv),
          c(b.npv),
          c(b.accuracy),
          c(b.youden),
        ])}
        note="PPV and NPV at the sample’s prevalence of cases. Several rows: thresholds that tie."
      />
      {r.logistic && (
        <Table
          title="Logistic regression"
          file="roc-logistic"
          columns={['Term', 'Estimate (log odds)', 'Std. error', 'z', 'p']}
          rows={r.logistic.map((k) => [c(k.term), c(k.est), c(k.se), c(k.z), pCell(k.p)])}
          note="The model whose fitted probabilities are the predictor of the ROC curve."
        />
      )}
      <ComparisonTable r={r} pct={pct} />
      <WarningList warnings={r.warnings} />
    </div>
  );
}

const DIRECTIONS = ['auto', '<', '>'] as const;

/** The interaction terms whose predictors are all among the logistic regression's. */
export const liveInteractions = (o: Pick<RocOptions, 'predictors' | 'interactions'>) =>
  o.interactions.filter((t) => t.every((x) => o.predictors.includes(x)));

/** Interaction terms of the logistic regression: tick two or more predictors and add their product. */
function RocInteractions({ o, set }: { o: RocOptions; set: (o: RocOptions) => void }) {
  const [ia, setIa] = useState<string[]>([]);
  const terms = liveInteractions(o);
  const pick = ia.filter((x) => o.predictors.includes(x));
  return (
    <div className="field">
      <label>Interaction terms</label>
      {terms.map((t) => (
        <div key={t.join('×')} className="chips" style={{ alignItems: 'center' }}>
          <span>{t.join(' × ')}</span>
          <button
            className="btn sm ghost"
            onClick={() => set({ ...o, interactions: o.interactions.filter((u) => u !== t) })}
            aria-label={`Remove ${t.join(' × ')}`}
          >
            Remove
          </button>
        </div>
      ))}
      <div className="chips" style={{ alignItems: 'center' }}>
        {o.predictors.map((n) => (
          <label key={n} className="check">
            <input
              type="checkbox"
              checked={pick.includes(n)}
              onChange={(e) => setIa(e.target.checked ? [...pick, n] : pick.filter((x) => x !== n))}
            />{' '}
            {n}
          </label>
        ))}
        <button
          className="btn sm"
          disabled={
            pick.length < 2 ||
            terms.some((t) => t.length === pick.length && t.every((x) => pick.includes(x)))
          }
          onClick={() => {
            set({ ...o, interactions: [...terms, o.predictors.filter((n) => pick.includes(n))] });
            setIa([]);
          }}
        >
          Add term
        </button>
      </div>
      <div className="hint">
        Tick two or more predictors and add their product (a:b in R), as Hosmer, Lemeshow &amp;
        Sturdivant’s models with interactions.
      </div>
    </div>
  );
}

export const rocInput = (o: RocOptions, ctx: Pick<AnalysisCtx, 'settings'>): RocInput => ({
  response: o.response,
  positive: o.positive,
  source: o.source,
  predictor: o.predictor,
  predictors: o.predictors,
  // (terms whose predictors were all kept)
  interactions: o.source === 'logistic' ? liveInteractions(o) : [],
  direction: o.direction,
  ciMethod: o.ciMethod,
  bootN: o.bootN,
  cutpoint: o.cutpoint,
  compare: o.compare,
  compareMethod: o.compareMethod,
  unpairedReference: o.unpairedReference,
  predictor2: o.predictor2,
  group: o.group,
  pauc: o.pauc
    ? {
        focus: o.paucFocus,
        from: o.paucFrom,
        to: o.paucTo,
        correct: o.paucCorrect,
        ...(o.paucMethod === 'empirical' ? { method: 'empirical' as const } : {}),
      }
    : null,
  seed: ctx.settings.seed,
  confidence: ctx.settings.confidence,
});

export const rocAnalysis: AnalysisType<RocOptions, Result> = {
  id: 'roc',
  title: 'ROC analysis',
  sub: 'ROC curve, AUC with DeLong or bootstrap intervals, optimal cut-points, partial AUC, comparing two curves (pROC)',
  group: 'Basic statistics',
  defaults: () => ({
    response: '',
    positive: null,
    source: 'column',
    predictor: '',
    predictors: [],
    interactions: [],
    direction: 'auto',
    ciMethod: 'delong',
    bootN: 2000,
    cutpoint: 'youden',
    compare: 'none',
    compareMethod: 'delong',
    unpairedReference: 'normal',
    predictor2: '',
    group: '',
    pauc: false,
    paucFocus: 'specificity',
    paucFrom: 0.8,
    paucTo: 1,
    paucCorrect: false,
    paucMethod: 'trapezoid',
  }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const positive =
      typeof raw.positive === 'number' && Number.isFinite(raw.positive) ? raw.positive : null;
    return {
      response: name(raw.response),
      positive,
      source: oneOf(raw.source, ['column', 'logistic'] as const, 'column'),
      predictor: name(raw.predictor),
      predictors: names(raw.predictors),
      interactions: (Array.isArray(raw.interactions) ? raw.interactions.slice(0, 50) : [])
        .map((t) => names(t))
        .filter((t) => t.length >= 2 && new Set(t).size === t.length),
      direction: oneOf(raw.direction, DIRECTIONS, 'auto'),
      ciMethod: oneOf(raw.ciMethod, ['delong', 'bootstrap', 'hanley'] as const, 'delong'),
      bootN: clampNum(raw.bootN, 100, 100000, 2000, true),
      cutpoint: oneOf(raw.cutpoint, ['youden', 'closest.topleft'] as const, 'youden'),
      compare: oneOf(raw.compare, ['none', 'paired', 'groups'] as const, 'none'),
      compareMethod: oneOf(
        raw.compareMethod,
        ['delong', 'bootstrap', 'venkatraman'] as const,
        'delong',
      ),
      unpairedReference: oneOf(raw.unpairedReference, ['normal', 't'] as const, 'normal'),
      predictor2: name(raw.predictor2),
      group: name(raw.group),
      pauc: flag(raw.pauc),
      paucFocus: oneOf(raw.paucFocus, ['specificity', 'sensitivity'] as const, 'specificity'),
      paucFrom: clampNum(raw.paucFrom, 0, 0.99, 0.8),
      paucTo: clampNum(raw.paucTo, 0.01, 1, 1),
      paucCorrect: flag(raw.paucCorrect),
      paucMethod: oneOf(raw.paucMethod, ['trapezoid', 'empirical'] as const, 'trapezoid'),
    };
  },
  Options: RocOptionsForm,
  View: ({ result }) => <RocView r={result} />,
  blocked: (o, ctx) => {
    if (!o.response) return 'Choose the outcome.';
    if (o.source === 'column' && !o.predictor) return 'Choose the predictor.';
    if (o.source === 'logistic' && !o.predictors.length) {
      return 'Choose the predictors of the logistic regression.';
    }
    const predictors = o.source === 'column' ? [o.predictor] : o.predictors;
    if (predictors.includes(o.response)) return 'The predictor cannot be the outcome.';
    if (o.compare === 'paired' && !o.predictor2) return 'Choose the second predictor.';
    if (o.compare === 'groups' && !o.group) return 'Choose the grouping column.';
    if (o.compare === 'groups' && [o.response, ...predictors].includes(o.group)) {
      return 'The grouping column must be another column than the outcome and the predictor.';
    }
    if (o.pauc && o.paucFrom >= o.paucTo) return 'The partial AUC range must run from low to high.';
    if (o.pauc && o.paucMethod === 'empirical' && o.paucFocus !== 'specificity') {
      return 'The empirical partial AUC is offered over a range of specificity.';
    }
    if (
      o.pauc &&
      o.paucMethod === 'empirical' &&
      o.compare !== 'none' &&
      o.compareMethod === 'venkatraman'
    ) {
      return 'Venkatraman’s test compares whole curves: choose the trapezoidal partial AUC or another test.';
    }
    const missing = missingColumns(ctx, rocColumns(rocInput(o, ctx)), 'ROC analysis');
    if (missing) return missing;
    const values = valuesOf(ctx, o.response, 2);
    if (values.length !== 2) return `The outcome ${o.response} must have exactly two values.`;
    if (o.positive !== null && !values.some(([v]) => v === o.positive)) {
      return `${o.positive} is not a value of ${o.response}.`;
    }
    return null;
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, rocColumns(rocInput(o, ctx)), [
      JSON.stringify(o),
      ctx.settings.seed,
      ctx.settings.confidence,
    ]),
  run: async (o, ctx) => {
    const input = rocInput(o, ctx);
    return { ...(await (await import('../rengine/roc')).rocR(rawData(ctx)!, input)), input };
  },
  script: async (o, ctx) =>
    (await import('../rengine/roc')).rocScriptR(rawData(ctx)!, rocInput(o, ctx)),
  summary: (o) => {
    const predictor = o.source === 'column' ? o.predictor || '…' : 'logistic regression';
    const parts = [
      `${predictor} for ${o.response || '…'}`,
      o.ciMethod === 'delong' ? 'DeLong' : 'bootstrap',
    ];
    if (o.compare === 'paired') parts.push(`vs ${o.predictor2 || '…'}`);
    if (o.compare === 'groups') parts.push(`by ${o.group || '…'}`);
    if (o.pauc) parts.push('partial AUC');
    return parts.join(' · ');
  },
};
