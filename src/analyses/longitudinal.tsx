// Longitudinal models as analysis cards: latent growth curves and the
// random-intercept cross-lagged panel model (lavaan), and growth mixture
// models (lcmm). Latent change score models: lcs.tsx.

import { useState } from 'react';
import { fmt } from '../format';
import {
  syntaxColumns,
  type GrowthInput,
  type GrowthResult,
  type LongEstimate,
  type PanelBetween,
  type RiclpmInput,
  type RiclpmInvariance,
  type RiclpmOutcomeOn,
  type RiclpmPredictorOn,
  type RiclpmResult,
} from '../rengine/longitudinal';
import type { GmmInput, GmmModel, GmmResult } from '../rengine/mixed';
import { ChartFrame } from '../components/ChartFrame';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import {
  Choice,
  clampNum,
  ColumnSelect,
  columnsFingerprint,
  flag,
  isObj,
  missingColumns,
  name,
  names,
  oneOf,
  rawData,
} from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';
import { growthPicture } from './growthPicture';
import { PathDiagram } from './PathDiagram';
import { seriesColor } from '../figure/palette';
import { ClassFailures } from './classFailures';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { PlotPanel } from '../figure/panel';
import { gmmPicture, riclpmPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';

/** `syntax`: the model as lavaan syntax for growth() instead of the shape and covariates; `group`: a grouping column for it. */
export interface GrowthOptions {
  measures: string[];
  times: number[];
  shape: GrowthInput['shape'];
  covariates: string[];
  timeVarying: string[];
  /** Outcomes regressed on the growth factors (absent: none). */
  distal?: string[];
  syntax?: string;
  group?: string;
}
export interface RiclpmOptions {
  x: string[];
  y: string[];
  equal: boolean;
  /** Absent: random intercepts (the RI-CLPM). */
  between?: PanelBetween;
  /** Mulder & Hamaker (2021)'s extensions (random intercepts only). */
  predictors?: string[];
  predictorOn?: RiclpmPredictorOn;
  outcomes?: string[];
  outcomeOn?: RiclpmOutcomeOn;
  group?: string;
  groupEqual?: boolean;
  /** Several indicators per wave (Extension 3): x and y list them wave by wave. */
  indicators?: number;
  invariance?: RiclpmInvariance;
}
export interface GmmOptions {
  format: 'wide' | 'long';
  measures: string[];
  times: number[];
  subject: string;
  time: string;
  outcome: string;
  covariates: string[];
  shape: GmmInput['shape'];
  random: GmmInput['random'];
  to: number;
  nrep: number;
  /** Wide data: a residual variance per occasion (Mplus's default; covariates predict the growth factors, `membership` the class). */
  residuals?: 'occasion';
  membership?: string[];
}
type WithInput<R, I> = R & { input: I };

export const fitCards = (f: Partial<Record<'chisq' | 'df' | 'cfi' | 'rmsea' | 'srmr', number>>) => (
  <div className="stat-cards">
    {(
      [
        ['χ²', f.chisq, 2],
        ['df', f.df, 0],
        ['CFI', f.cfi, 3],
        ['RMSEA', f.rmsea, 3],
        ['SRMR', f.srmr, 3],
      ] as const
    ).map(([k, v, d]) => (
      <div className="stat-card" key={k}>
        <div className="k">{k}</div>
        <div className="v">{v === undefined ? '—' : fmt(v, d)}</div>
      </div>
    ))}
  </div>
);
const estRow = (e: LongEstimate, label: string): Row => [
  c(label),
  c(e.est),
  c(e.se),
  c(e.z),
  pCell(e.p),
  c(e.std),
];
const estCols = ['Parameter', 'Estimate', 'Std. error', 'z', 'p', 'Standardised'];

const IMPLIED_COLOR = '#6d28d9';
const OBSERVED_COLOR = '#0f9d63';

/** The model-implied mean at each occasion (line) and the observed means (dots). */
export function Trajectory({ r }: { r: GrowthResult }) {
  const W = 460;
  const legend: LegendItem[] = [
    { label: 'Model-implied mean', color: IMPLIED_COLOR },
    { label: 'Observed mean', color: OBSERVED_COLOR, mark: 'dot' },
  ];
  const top = legendHeight(legend, W - 56 - 14);
  const H = 240 + top;
  const pad = { l: 56, r: 14, t: 12 + top, b: 40 };
  const all = [...r.impliedMeans, ...r.observedMeans];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const t0 = Math.min(...r.times);
  const t1 = Math.max(...r.times);
  const sx = (t: number) => pad.l + ((t - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((hi + 0.08 * span - v) / (span * 1.16)) * (H - pad.t - pad.b);
  return (
    <>
      <ChartFrame
        id="growth:trajectory"
        name="growth-trajectory"
        width={W}
        height={H}
        defaults={{ x: 'Time', y: 'Mean' }}
        figure={(labels) => ({
          title: 'Mean trajectory',
          x: { title: labels.x, limits: [t0, t1] },
          y: { title: labels.y, limits: [lo - 0.08 * span, hi + 0.08 * span] },
          width: W,
          height: H - top,
          layers: [
            {
              geom: 'line',
              series: 'Model-implied mean',
              color: IMPLIED_COLOR,
              x: r.times,
              y: r.impliedMeans,
            },
            {
              geom: 'point',
              series: 'Observed mean',
              color: OBSERVED_COLOR,
              x: r.times,
              y: r.observedMeans,
            },
          ],
        })}
      >
        {(labels) => (
          <svg className="mc-chart" width={W} height={H} role="img" aria-label="Mean trajectory">
            <SvgLegend items={legend} x={pad.l} y={4} width={W - pad.l - pad.r} />
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(lo)} y2={sy(lo)} />
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(hi)} y2={sy(hi)} />
            <text x={pad.l - 6} y={sy(lo) + 4} textAnchor="end">
              {fmt(lo, 2)}
            </text>
            <text x={pad.l - 6} y={sy(hi) + 4} textAnchor="end">
              {fmt(hi, 2)}
            </text>
            {r.times.map((t, i) => (
              <text key={i} x={sx(t)} y={H - pad.b + 16} textAnchor="middle">
                {r.measures[i]}
              </text>
            ))}
            <path
              d={r.times
                .map((t, i) => `${i ? 'L' : 'M'} ${sx(t)} ${sy(r.impliedMeans[i])}`)
                .join(' ')}
              stroke={IMPLIED_COLOR}
              strokeWidth={2.2}
              fill="none"
            />
            {r.times.map((t, i) => (
              <circle key={i} cx={sx(t)} cy={sy(r.observedMeans[i])} r={4} fill={OBSERVED_COLOR} />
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
              transform={`translate(11 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
              textAnchor="middle"
              className="axis-title"
            >
              {labels.y}
            </text>
          </svg>
        )}
      </ChartFrame>
    </>
  );
}

/** A growth model written as syntax: every parameter as lavaan lists it, by group, with the trajectory when occasions are given. */
function SyntaxGrowthView({ r }: { r: GrowthResult & { input?: { estimator?: string } } }) {
  const se = r.input?.estimator === 'MLR' ? 'Robust SE' : 'Std. error';
  const OPS: Record<string, string> = {
    '=~': 'measured by',
    '~': 'on',
    '~~': 'with',
    '~1': 'mean / intercept',
    '|': 'threshold',
    '~*~': 'scale',
    ':=': 'defined',
  };
  const label = (e: LongEstimate) => {
    if (e.op === '~1') return `${e.lhs} (${OPS[e.op]})`;
    if (e.op === '~~' && e.lhs === e.rhs) return `${e.lhs} (variance)`;
    return `${e.lhs} ${OPS[e.op] ?? e.op} ${e.rhs}`;
  };
  const groups = r.groups?.length ? r.groups : [''];
  return (
    <div className="tables">
      {fitCards(r.fit)}
      {groups.map((g, k) => (
        <Table
          key={k}
          title={g ? `Parameters, group ${g}` : 'Parameters'}
          file={g ? `growth-parameters-${k + 1}` : 'growth-parameters'}
          columns={['Parameter', 'Label', 'Estimate', se, 'z', 'p', 'Standardised']}
          rows={r.estimates
            .filter((e) => !g || e.group === k + 1)
            .map((e) => [
              c(label(e)),
              c(e.label ?? ''),
              c(e.est),
              c(e.se),
              c(e.z),
              pCell(e.p),
              c(e.std),
            ])}
          note={
            k === 0
              ? 'As lavaan lists them: loadings (time scores), regressions, (co)variances, means and intercepts, constraints’ new parameters (defined). Fixed parameters have no standard error; parameters with the same label are held equal.'
              : undefined
          }
        />
      ))}
      {groups.length > 1 && r.estimates.some((e) => e.op === ':=') && (
        <Table
          title="Defined parameters"
          file="growth-defined"
          columns={['Parameter', 'Estimate', se, 'z', 'p']}
          rows={r.estimates
            .filter((e) => e.op === ':=')
            .map((e) => [c(e.lhs), c(e.est), c(e.se), c(e.z), pCell(e.p)])}
        />
      )}
      {r.measures.length > 1 && <Trajectory r={r} />}
    </div>
  );
}

function GrowthView({ r }: { r: GrowthResult & { input?: { estimator?: string } } }) {
  const estCols = [
    'Parameter',
    'Estimate',
    r.input?.estimator === 'MLR' ? 'Robust SE' : 'Std. error',
    'z',
    'p',
    'Standardised',
  ];
  const name: Record<string, string> = { i: 'Intercept', s: 'Slope', q: 'Quadratic' };
  const f = (x: string) => name[x] ?? x;
  const growthFactor = (x: string) => x in name;
  const regs = r.estimates.filter((e) => e.op === '~' && growthFactor(e.lhs));
  // Outcomes regressed on the growth factors (a distal outcome, written as syntax), apart from the time-varying covariates.
  const distal = r.estimates.filter(
    (e) => e.op === '~' && !growthFactor(e.lhs) && growthFactor(e.rhs),
  );
  const outcomes = new Set(distal.map((e) => e.lhs));
  const tvc = r.estimates.filter(
    (e) => e.op === '~' && !growthFactor(e.lhs) && !outcomes.has(e.lhs),
  );
  const means = r.estimates.filter((e) => e.op === '~1' && !outcomes.has(e.lhs));
  const vars = r.estimates.filter((e) => e.op === '~~' && !outcomes.has(e.lhs));
  const outcomeRows = [...outcomes].flatMap((y) => [
    ...r.estimates
      .filter((e) => e.lhs === y && e.op === '~1')
      .map((e) => estRow(e, `Intercept of ${y}`)),
    ...distal.filter((e) => e.lhs === y).map((e) => estRow(e, `${f(e.rhs)} → ${y}`)),
    ...r.estimates
      .filter((e) => e.lhs === y && e.op === '~~' && e.rhs === y)
      .map((e) => estRow(e, `Residual variance of ${y}`)),
  ]);
  const outcomeR2 = [...outcomes]
    .filter((y) => r.r2[y] !== undefined)
    .map((y) => `R² of ${y}: ${r.r2[y].toFixed(3)}`)
    .join('; ');
  return (
    <div className="tables">
      {fitCards(r.fit)}
      <Table
        title={regs.length ? 'Growth factors: intercepts' : 'Growth factors: means'}
        file="growth-means"
        columns={estCols}
        rows={means.map((e) => estRow(e, f(e.lhs)))}
        note={
          regs.length
            ? 'With covariates these are intercepts: the expected level (at time score 0) and change per unit of time when every covariate is 0.'
            : 'The intercept mean is the average level at time score 0; the slope mean the average change per unit of time.'
        }
      />
      <Table
        title="Growth factors: variances and covariances"
        file="growth-variances"
        columns={estCols}
        rows={vars.map((e) => estRow(e, e.lhs === e.rhs ? f(e.lhs) : `${f(e.lhs)} ↔ ${f(e.rhs)}`))}
        note="Variances: how much people differ in level and change; covariance: whether people who start higher change faster."
      />
      {regs.length > 0 && (
        <Table
          title="Covariates predicting the growth factors"
          file="growth-covariates"
          columns={estCols}
          rows={regs.map((e) => estRow(e, `${e.rhs} → ${f(e.lhs)}`))}
        />
      )}
      {outcomeRows.length > 0 && (
        <Table
          title="Growth factors predicting outcomes"
          file="growth-outcomes"
          columns={estCols}
          rows={outcomeRows}
          note={`${outcomeR2 ? `${outcomeR2}. ` : ''}The slope's effect is its effect at a fixed level at time score 0, so it changes with where time is coded zero: the intercept is the level at that occasion (McCormick, Curran & Hancock, 2026). In a linear model the intercept's effect and the fit do not change.`}
        />
      )}
      {tvc.length > 0 && (
        <Table
          title="Time-varying covariates"
          file="growth-time-varying"
          columns={estCols}
          rows={tvc.map((e) => estRow(e, `${e.rhs} → ${e.lhs}`))}
          note="Each occasion regressed on its own covariate: the effect of the covariate at that time, over and above the growth curve."
        />
      )}
      <Trajectory r={r} />
    </div>
  );
}

function RiclpmView({ r, input }: { r: RiclpmResult; input: RiclpmInput }) {
  const growth = r.between === 'growth';
  const isW = (s: string) => /^w[xy]\d+$/.test(s);
  const lagged = r.estimates.filter((e) => e.op === '~' && isW(e.lhs) && isW(e.rhs));
  const predictors = input.predictors ?? [];
  const outcomes = input.outcomes ?? [];
  const zRows = r.estimates.filter((e) => e.op === '~' && predictors.includes(e.rhs));
  const oRows = r.estimates.filter((e) => e.op === '~' && outcomes.includes(e.lhs));
  const groupOf = (e: LongEstimate) =>
    r.groups && e.group !== undefined ? `${input.group} = ${r.groups[e.group - 1]}: ` : '';
  const xName = input.x[0].replace(/\d+$/, '').replace(/_$/, '') || 'X';
  const yName = input.y[0].replace(/\d+$/, '').replace(/_$/, '') || 'Y';
  const lbl = (e: LongEstimate) => {
    const v = (s: string) => (s.startsWith('wx') ? xName : yName);
    const wave = (s: string) => s.slice(2);
    const kind = e.lhs.slice(0, 2) === e.rhs.slice(0, 2) ? 'autoregressive' : 'cross-lagged';
    return `${groupOf(e)}${v(e.rhs)}(${wave(e.rhs)}) → ${v(e.lhs)}(${wave(e.lhs)}), ${kind}`;
  };
  const factorName: Record<string, string> = {
    RIx: 'RIx',
    RIy: 'RIy',
    Ix: `Intercept of ${xName}`,
    Sx: `Slope of ${xName}`,
    Iy: `Intercept of ${yName}`,
    Sy: `Slope of ${yName}`,
  };
  const k = r.indicators ?? 1;
  for (let j = 1; j <= k && k > 1; j++) {
    factorName[`RIx${j}`] = `RIx, indicator ${j}`;
    factorName[`RIy${j}`] = `RIy, indicator ${j}`;
  }
  const isFactor = (s: string) => s in factorName;
  const between = r.estimates.filter(
    (e) => e.op === '~~' && isFactor(e.lhs) && isFactor(e.rhs) && e.se !== null,
  );
  const means = growth ? r.estimates.filter((e) => e.op === '~1' && isFactor(e.lhs)) : [];
  const fitRow = (label: string, f: Partial<RiclpmResult['fit']>, extra: Row = []): Row => [
    c(label),
    c(f.chisq ?? null),
    c(f.df ?? null, '', 0),
    c(f.cfi ?? null),
    c(f.rmsea ?? null),
    ...extra,
  ];
  return (
    <div className="tables">
      {fitCards(r.fit)}
      <Table
        title="Within-person lagged effects"
        file="riclpm-lagged"
        columns={estCols}
        rows={lagged.map((e) => estRow(e, lbl(e)))}
        note={
          growth
            ? `Effects among each person's deviations from their own trajectory (Curran et al., 2014)${r.equal ? ', held equal over time' : ''}. Cross-lagged: a person above their own trajectory on one variable is later above (or below) it on the other.`
            : `Effects among within-person deviations from each person's own mean (Hamaker, Kuiper & Grasman, 2015)${r.equal ? ', held equal over time' : ''}. Cross-lagged: a person above their usual level on one variable is later above (or below) their usual level on the other.`
        }
      />
      {growth && (
        <Table
          title="Between-person: mean trajectories"
          file="lcmsr-means"
          columns={estCols}
          rows={means.map((e) => estRow(e, `Mean ${factorName[e.lhs].toLowerCase()}`))}
          note="The average starting level (first wave) and change per wave on each variable."
        />
      )}
      <Table
        title={growth ? 'Between-person: growth factors' : 'Between-person: random intercepts'}
        file="riclpm-between"
        columns={estCols}
        rows={between.map((e) =>
          estRow(
            e,
            groupOf(e) +
              (e.lhs === e.rhs
                ? `Variance of ${factorName[e.lhs]}`
                : `${factorName[e.lhs]} ↔ ${factorName[e.rhs]} (standardised: correlation)`),
          ),
        )}
        note={
          growth
            ? 'How people differ in their starting levels and in their rates of change, and how these go together across the two variables.'
            : 'Stable differences between persons, separated from the within-person dynamics.'
        }
      />
      {zRows.length > 0 && (
        <Table
          title="Time-invariant predictors"
          file="riclpm-predictors"
          columns={estCols}
          rows={zRows.map((e) =>
            estRow(e, `${groupOf(e)}${e.rhs} → ${factorName[e.lhs] ?? e.lhs}`),
          )}
          note={
            input.predictorOn === 'intercepts'
              ? 'Effects on the random intercepts: on each person’s stable level (Mulder & Hamaker, 2021, Extension 1).'
              : input.predictorOn === 'observedEqual'
                ? 'Effects on every wave’s observed score, held equal over waves: the same model as effects on the random intercepts (Mulder & Hamaker, 2021).'
                : 'Effects on each wave’s observed score, free over waves; the test below asks whether they can be held equal (Mulder & Hamaker, 2021).'
          }
        />
      )}
      {oRows.length > 0 && (
        <Table
          title="Time-invariant outcomes"
          file="riclpm-outcomes"
          columns={estCols}
          rows={oRows.map((e) =>
            estRow(
              e,
              `${groupOf(e)}${isW(e.rhs) ? `${e.rhs.startsWith('wx') ? xName : yName}(${e.rhs.slice(2)}), within` : (factorName[e.rhs] ?? e.rhs)} → ${e.lhs}`,
            ),
          )}
          note={
            input.outcomeOn === 'within'
              ? 'Predicted from every wave’s within-person part: what the temporary deviations from each person’s own mean say about the outcome.'
              : 'Predicted from the random intercepts: from the stable between-person part only.'
          }
        />
      )}
      {(r.steps ?? []).length > 0 && (
        <Table
          title="Measurement invariance over time"
          file="riclpm-invariance"
          columns={['Model', 'χ²', 'df', 'CFI', 'RMSEA', 'Δχ²', 'Δdf', 'p']}
          rows={(r.steps ?? []).map((t) => [
            c(`${t.label}${t.level === r.invariance ? ' (shown)' : ''}`),
            c(t.fit.chisq ?? null),
            c(t.fit.df ?? null, '', 0),
            c(t.fit.cfi ?? null),
            c(t.fit.rmsea ?? null),
            c(t.chisqDiff ?? null),
            c(t.dfDiff ?? null, '', 0),
            pCell(t.p ?? null),
          ])}
          note="Each step compared with the one before by a χ² difference test (Mulder & Hamaker, 2021, Extension 3). A non-significant difference: the step’s constraints are tenable. Weak invariance lets individual differences be compared over time; strong, also the means."
        />
      )}
      {(r.tests ?? []).length > 0 && (
        <Table
          title="Nested tests"
          file="riclpm-tests"
          columns={['Constraint', 'χ²', 'df', 'Δχ²', 'Δdf', 'p']}
          rows={(r.tests ?? []).map((t) => [
            c(t.label),
            c(t.fit.chisq ?? null),
            c(t.fit.df ?? null, '', 0),
            c(t.chisqDiff),
            c(t.dfDiff, '', 0),
            pCell(t.p),
          ])}
          note="Each constraint fitted as its own model and compared with the model above by a χ² difference test (Mulder & Hamaker, 2021). A non-significant difference: the constraint is tenable."
        />
      )}
      {r.groupDropped ? (
        <div className="hint">
          {r.groupDropped} rows without a value of {input.group} left out.
        </div>
      ) : null}
      {growth ? (
        <Table
          title="LCM-SR versus the RI-CLPM"
          file="lcmsr-vs-riclpm"
          columns={['Model', 'χ²', 'df', 'CFI', 'RMSEA', 'AIC', 'BIC']}
          rows={[
            fitRow('RI-CLPM (random intercepts, no growth)', r.riclpmFit ?? {}, [
              c(r.riclpmFit?.aic ?? null),
              c(r.riclpmFit?.bic ?? null),
            ]),
            fitRow('LCM-SR', r.fit, [c(r.fit.aic ?? null), c(r.fit.bic ?? null)]),
          ]}
          note="Lower AIC and BIC favour a model. The two are not nested (the RI-CLPM leaves each wave's mean free), so no χ² difference test. Where people change at different rates, the RI-CLPM leaves that change in the within-person part, where it can show up as lagged effects."
        />
      ) : !r.clpmFit ? null : (
        <Table
          title="RI-CLPM versus the traditional cross-lagged panel model"
          file="riclpm-vs-clpm"
          columns={['Model', 'χ²', 'df', 'CFI', 'RMSEA', 'Δχ²', 'Δdf', 'p']}
          rows={[
            fitRow('CLPM (no random intercepts)', r.clpmFit ?? {}, [c(null), c(null), c(null)]),
            fitRow('RI-CLPM', r.fit, [
              c(r.comparison?.chisqDiff ?? null),
              c(r.comparison?.dfDiff ?? null, '', 0),
              pCell(r.comparison?.p ?? null),
            ]),
          ]}
          note="A significant difference favours the random intercepts: stable between-person differences would otherwise be mistaken for lagged effects. The test is conservative (variances on the boundary)."
        />
      )}
    </div>
  );
}

/** Best model by BIC (the usual choice for the number of classes). */
export const bestByBic = (models: GmmModel[]) =>
  models.reduce((a, b) => (b.bic < a.bic ? b : a), models[0]);

export function Trajectories({ r, m }: { r: GmmResult; m: GmmModel }) {
  const W = 480;
  const legend: LegendItem[] = m.trajectories.map((_, k) => ({
    label: `Class ${k + 1} (${fmt(100 * m.shares[k], 0)}%)`,
    color: seriesColor(k),
  }));
  const top = legendHeight(legend, W - 56 - 14);
  const H = 260 + top;
  const pad = { l: 56, r: 14, t: 12 + top, b: 40 };
  const all = [
    ...m.trajectories.flat(),
    ...(m.observed ?? []).flat().filter((v): v is number => v !== null),
  ];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const t0 = r.times[0];
  const t1 = r.times[r.times.length - 1];
  const sx = (t: number) => pad.l + ((t - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((hi + 0.08 * span - v) / (span * 1.16)) * (H - pad.t - pad.b);
  return (
    <ChartFrame
      id="gmm:trajectories"
      name="growth-mixture-trajectories"
      width={W}
      height={H}
      defaults={{ x: 'Time', y: 'Outcome' }}
      figure={(labels) => ({
        title: 'Class trajectories',
        x: { title: labels.x, limits: [t0, t1] },
        y: { title: labels.y, limits: [lo - 0.08 * span, hi + 0.08 * span] },
        width: W,
        height: H - top,
        // Each class's estimated trajectory, and its observed means where the model gives them.
        layers: m.trajectories.flatMap((tr, k) => [
          {
            geom: 'line' as const,
            series: legend[k].label,
            color: seriesColor(k),
            x: r.times,
            y: tr,
          },
          ...(m.observed?.[k]
            ? [
                {
                  geom: 'point' as const,
                  series: legend[k].label,
                  color: seriesColor(k),
                  x: r.observedTimes,
                  y: m.observed[k],
                },
              ]
            : []),
        ]),
      })}
    >
      {(labels) => (
        <svg className="mc-chart" width={W} height={H} role="img" aria-label="Class trajectories">
          <SvgLegend items={legend} x={pad.l} y={4} width={W - pad.l - pad.r} />
          <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
          <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(lo)} y2={sy(lo)} />
          <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(hi)} y2={sy(hi)} />
          <text x={pad.l - 6} y={sy(lo) + 4} textAnchor="end">
            {fmt(lo, 2)}
          </text>
          <text x={pad.l - 6} y={sy(hi) + 4} textAnchor="end">
            {fmt(hi, 2)}
          </text>
          <text x={sx(t0)} y={H - pad.b + 16} textAnchor="middle">
            {fmt(t0, 2)}
          </text>
          <text x={sx(t1)} y={H - pad.b + 16} textAnchor="middle">
            {fmt(t1, 2)}
          </text>
          {m.trajectories.map((tr, k) => (
            <g key={k}>
              <path
                d={tr.map((v, i) => `${i ? 'L' : 'M'} ${sx(r.times[i])} ${sy(v)}`).join(' ')}
                stroke={seriesColor(k)}
                strokeWidth={2.2}
                fill="none"
              />
              {m.observed?.[k]?.map(
                (v, i) =>
                  v !== null && (
                    <circle
                      key={i}
                      cx={sx(r.observedTimes[i])}
                      cy={sy(v)}
                      r={3.5}
                      fill={seriesColor(k)}
                      opacity={0.7}
                    />
                  ),
              )}
              <text
                x={W - pad.r}
                y={sy(tr[tr.length - 1]) - 5}
                textAnchor="end"
                fill={seriesColor(k)}
              >
                Class {k + 1} ({fmt(100 * m.shares[k], 0)}%)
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
            transform={`translate(11 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)`}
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

export function GmmView({ r }: { r: GmmResult }) {
  const best = bestByBic(r.models);
  const [k, setK] = useState(best.k);
  const m = r.models.find((x) => x.k === k) ?? best;
  return (
    <div className="tables">
      <Table
        title="Number of classes"
        file="gmm-classes"
        columns={[
          'Classes',
          'Log-likelihood',
          'Parameters',
          'AIC',
          'BIC',
          'SABIC',
          'Entropy',
          'Smallest class',
          'Converged',
        ]}
        rows={r.models.map((x) => [
          c(x.k, undefined, 0),
          c(x.logLik, undefined, 2),
          c(x.npar, undefined, 0),
          c(x.aic, undefined, 1),
          { ...c(x.bic, undefined, 1), bold: x.k === best.k },
          c(x.sabic, undefined, 1),
          c(x.entropy),
          c(`${fmt(100 * Math.min(...x.shares), 1)}%`),
          c(x.converged ? 'yes' : 'no'),
        ])}
        note={`${r.n} persons, ${r.observations} observations. Lower BIC is better (bold: the lowest); entropy near 1 means well-separated classes. Very small classes (under about 5%) are often not worth keeping. Each solution with two or more classes is the best of several random starts; if the best log-likelihood was found only once, run more starts.`}
      />
      <ClassFailures failed={r.failed} pkg="lcmm" file="gmm-failed" />
      <div
        className="segmented wrap"
        role="radiogroup"
        aria-label="Solution shown"
        style={{ alignSelf: 'flex-start' }}
      >
        {r.models.map((x) => (
          <button
            key={x.k}
            role="radio"
            aria-checked={x.k === k}
            className={x.k === k ? 'on' : ''}
            onClick={() => setK(x.k)}
          >
            {x.k} {x.k === 1 ? 'class' : 'classes'}
          </button>
        ))}
      </div>
      <Trajectories r={r} m={m} />
      <div className="hint">
        Lines: each class’s mean trajectory (covariates at their means); dots: observed means of the
        people assigned to the class
        {m.observed ? '' : ' (shown when there are at most 20 distinct occasions)'}.
      </div>
      <Table
        title={`Parameters, ${m.k} ${m.k === 1 ? 'class' : 'classes'}`}
        file={`gmm-${m.k}-parameters`}
        columns={['Parameter', 'Estimate', 'Std. error', 'p']}
        rows={m.params.map((p) => [c(p.name), c(p.est), c(p.se), pCell(p.p)])}
        note="Class membership: log-odds of each class relative to the last one. Then the class-specific trajectory coefficients (… class k), the covariates, the random-effect variances and covariances (varcov) and the residual standard error (stderr), in lcmm's names."
      />
    </div>
  );
}

export const IN_TIME_ORDER = 'Click columns below in time order.';
export const MISSING_NOTE: Partial<Record<string, string>> = {
  fiml: ', FIML',
  pairwise: ', pairwise deletion',
  twostage: ', two-stage',
  robusttwostage: ', robust two-stage',
};
/** lavaan settings from the project: ML or MLR, and its missing-data treatment. */
export const lavaanOf = (ctx: Pick<AnalysisCtx, 'settings' | 'model'>) => {
  const estimator = ctx.settings.estimator === 'MLR' ? ('MLR' as const) : ('ML' as const);
  // (standard errors from the observed or expected information: the Model settings' option under ML)
  const information = ctx.model?.information;
  return {
    estimator,
    missing: ctx.settings.missing,
    ...(estimator === 'ML' && information ? { information } : {}),
  };
};
/** The growth card's Model tab: the growth model drawn and described. */
export function GrowthPictureView({ o }: { o: GrowthOptions }) {
  const pic = growthPicture(o);
  if (!pic) return <div className="hint">Choose the repeated measures (at least two).</div>;
  return (
    <div className="mix-picture">
      <div className="mix-section-title">The model</div>
      <PathDiagram panels={pic.panels} idPrefix="growth" />
      <div className="hint">
        Ellipses: growth factors (and factors); boxes: observed variables. The numbers on the arrows
        are the fixed loadings: the time scores.
      </div>
      <ul className="mix-explain">
        {pic.sentences.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/** Time scores 0, 1, 2, … unless given. */
const timeScores = (measures: string[], times: number[]) =>
  times.length ? times : measures.map((_, i) => i);
const parseTimes = (v: unknown) =>
  Array.isArray(v) ? v.slice(0, 500).map(Number).filter(Number.isFinite) : [];

/** Time scores typed as text; the options keep the numbers once they are valid. */
function TimesField({
  id,
  measures,
  times,
  onChange,
  hint,
}: {
  id: string;
  measures: string[];
  times: number[];
  onChange: (t: number[]) => void;
  hint?: string;
}) {
  const [text, setText] = useState(times.join(', '));
  return (
    <div className="field">
      <label htmlFor={id}>Time scores</label>
      <input
        id={id}
        className="input"
        value={text}
        placeholder={measures.map((_, i) => i).join(', ') || '0, 1, 2, 3'}
        onChange={(e) => {
          setText(e.target.value);
          const v = e.target.value.trim()
            ? e.target.value
                .split(/[,\s]+/)
                .filter(Boolean)
                .map(Number)
            : [];
          if (v.every(Number.isFinite)) onChange(v);
        }}
      />
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

function GrowthOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<GrowthOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length)
    return <div className="empty-results">Import raw data with repeated measures first.</div>;
  const l = lavaanOf(ctx);
  const written = !!o.syntax?.trim();
  return (
    <fieldset className="card-options" disabled={disabled}>
      <OrderedPicker
        label={
          written
            ? 'Occasions for the trajectory chart (optional, in time order)'
            : 'Repeated measures (in time order)'
        }
        hint={IN_TIME_ORDER}
        columns={columns.filter((n) => !o.covariates.includes(n))}
        value={o.measures}
        onChange={(measures) => set({ ...o, measures })}
      />
      <TimesField
        id="growth-times"
        measures={o.measures}
        times={o.times}
        onChange={(times) => set({ ...o, times })}
        hint="Default 0, 1, 2, …: the intercept is the level at the first occasion. Use e.g. 0, 0.5, 1, 2 for unequal spacing."
      />
      <div className="field">
        <label htmlFor="growth-syntax">Model as lavaan syntax (optional)</label>
        <textarea
          id="growth-syntax"
          className="input"
          rows={written ? 8 : 2}
          spellCheck={false}
          maxLength={20000}
          value={o.syntax ?? ''}
          style={{ fontFamily: 'var(--mono)', fontSize: 12, resize: 'vertical' }}
          placeholder={'i =~ 1*y1 + 1*y2 + 1*y3 + 1*y4\ns =~ 0*y1 + 1*y2 + 2*y3 + 3*y4'}
          onChange={(e) => set({ ...o, syntax: e.target.value })}
        />
        <div className="hint">
          Estimated by lavaan’s growth() (growth factor means free, the occasions’ intercepts 0)
          instead of the shape and covariates below: piecewise or parallel growth, several
          indicators per occasion, labels for equal parameters, constraints (==, :=), per-group
          values with c(…).
        </div>
      </div>
      {written && (
        <ColumnSelect
          id="growth-group"
          label="Groups (optional)"
          optional="None"
          value={o.group ?? ''}
          columns={columns}
          onChange={(group) => set({ ...o, group })}
        />
      )}
      {!written && (
        <>
          <Choice
            label="Shape"
            value={o.shape}
            onChange={(shape) => set({ ...o, shape })}
            options={[
              ['linear', 'Linear'],
              ['quadratic', 'Quadratic'],
              ['basis', 'Latent basis'],
            ]}
            hint="Latent basis: the first two time scores fixed (0, 1), the others estimated, so the shape of change is free."
          />
          <OrderedPicker
            label="Covariates predicting the growth factors (optional)"
            columns={columns.filter((n) => !o.measures.includes(n) && !o.timeVarying.includes(n))}
            value={o.covariates}
            onChange={(covariates) => set({ ...o, covariates })}
          />
          <OrderedPicker
            label="Time-varying covariates (optional: one per occasion, in time order)"
            hint="Each occasion is regressed on its own covariate (lavaan tutorial: t1 ~ c1, t2 ~ c2, …)."
            columns={columns.filter((n) => !o.measures.includes(n) && !o.covariates.includes(n))}
            value={o.timeVarying}
            onChange={(timeVarying) => set({ ...o, timeVarying })}
          />
          <OrderedPicker
            label="Distal outcomes predicted by the growth factors (optional)"
            hint="Each outcome regressed on the intercept and slope. The slope's effect depends on where the time scores put 0: 0, 1, 2, … asks about change at a fixed starting level, …, −2, −1, 0 at a fixed final level (McCormick, Curran & Hancock, 2026)."
            columns={columns.filter(
              (n) =>
                !o.measures.includes(n) && !o.covariates.includes(n) && !o.timeVarying.includes(n),
            )}
            value={o.distal ?? []}
            onChange={(distal) => set({ ...o, distal })}
          />
        </>
      )}
      <div className="hint">
        lavaan {l.estimator}
        {MISSING_NOTE[l.missing] ?? ''}
        {l.information ? `, ${l.information}-information standard errors` : ''} (from the Model
        settings).
      </div>
    </fieldset>
  );
}

function RiclpmOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<RiclpmOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length)
    return <div className="empty-results">Import raw data with repeated measures first.</div>;
  const l = lavaanOf(ctx);
  const k = o.indicators ?? 1;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <div className="field">
        <label htmlFor="riclpm-k">Indicators per wave</label>
        <input
          id="riclpm-k"
          className="input num"
          type="number"
          min={1}
          max={10}
          value={o.indicators ?? 1}
          onChange={(e) => {
            const k = Math.max(1, Math.min(10, Math.round(Number(e.target.value)) || 1));
            set(
              k === 1
                ? { ...o, indicators: undefined, invariance: undefined }
                : {
                    x: o.x,
                    y: o.y,
                    equal: o.equal,
                    indicators: k,
                    invariance: o.invariance ?? 'strong',
                  },
            );
          }}
        />
        <div className="hint">
          More than one: a factor per wave, a random intercept per indicator, and the steps of
          measurement invariance over time (Mulder & Hamaker 2021, Extension 3).
        </div>
      </div>
      <OrderedPicker
        label={
          k > 1 ? `X: its ${k} indicators at each wave, wave by wave` : 'Variable X at each wave'
        }
        hint={IN_TIME_ORDER}
        columns={columns.filter((n) => !o.y.includes(n))}
        value={o.x}
        onChange={(x) => set({ ...o, x })}
      />
      <OrderedPicker
        label={
          k > 1
            ? `Y: its ${k} indicators at the same waves, wave by wave`
            : 'Variable Y at the same waves'
        }
        hint={IN_TIME_ORDER}
        columns={columns.filter((n) => !o.x.includes(n))}
        value={o.y}
        onChange={(y) => set({ ...o, y })}
      />
      {k > 1 && (
        <Choice
          label="Report the model with"
          value={o.invariance ?? 'strong'}
          onChange={(invariance) => set({ ...o, invariance })}
          options={[
            ['configural', 'Configural invariance'],
            ['weak', 'Weak: loadings equal over waves'],
            ['strong', 'Strong: and intercepts equal'],
            ['latent', 'Strong, random intercepts at the latent level'],
          ]}
          hint="Every step is fitted and each compared with the one before; this one’s estimates are shown."
        />
      )}
      {k === 1 && (
        <Choice
          label="Between persons"
          value={o.between ?? 'intercepts'}
          onChange={(between) =>
            set(
              between === 'intercepts'
                ? { ...o, between: undefined }
                : { x: o.x, y: o.y, equal: o.equal, between },
            )
          }
          options={[
            ['intercepts', 'Random intercepts (RI-CLPM)'],
            ['growth', 'Linear growth (LCM-SR)'],
          ]}
          hint={
            (o.between ?? 'intercepts') === 'growth'
              ? 'Each person’s own linear trajectory on both variables, the lagged effects among the deviations from it (Curran et al. 2014); compared with the RI-CLPM. Equally spaced waves, four or more.'
              : 'Each person’s own mean on both variables, the lagged effects among the deviations from it (Hamaker et al. 2015); compared with the traditional CLPM.'
          }
        />
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={o.equal}
          onChange={(e) => set({ ...o, equal: e.target.checked })}
        />
        <span>
          Hold the lagged effects equal over time
          <br />
          <span className="hint">
            For equally spaced waves; test it against the free model by comparing fit.
          </span>
        </span>
      </label>
      {(o.between ?? 'intercepts') === 'intercepts' && k === 1 && (
        <>
          <OrderedPicker
            label="Time-invariant predictors (optional)"
            hint="Measured once, before the waves (Mulder & Hamaker 2021, Extension 1). Complete values needed: they are conditioned on."
            columns={columns.filter(
              (n) => ![...o.x, ...o.y, ...(o.outcomes ?? []), o.group].includes(n),
            )}
            value={o.predictors ?? []}
            onChange={(predictors) => set({ ...o, predictors })}
          />
          {(o.predictors ?? []).length > 0 && (
            <Choice
              label="Predictors act on"
              value={o.predictorOn ?? 'observed'}
              onChange={(predictorOn) => set({ ...o, predictorOn })}
              options={[
                ['observed', 'Each wave’s scores, free over waves'],
                ['observedEqual', 'Each wave’s scores, equal over waves'],
                ['intercepts', 'The random intercepts'],
              ]}
              hint={
                (o.predictorOn ?? 'observed') === 'observed'
                  ? 'Also fits the effects equal over waves and tests the difference.'
                  : 'Equal over waves and on the random intercepts are the same model (intercepts’ loadings fixed at 1).'
              }
            />
          )}
          <OrderedPicker
            label="Time-invariant outcomes (optional)"
            hint="Measured once, after the waves."
            columns={columns.filter(
              (n) => ![...o.x, ...o.y, ...(o.predictors ?? []), o.group].includes(n),
            )}
            value={o.outcomes ?? []}
            onChange={(outcomes) => set({ ...o, outcomes })}
          />
          {(o.outcomes ?? []).length > 0 && (
            <Choice
              label="Outcomes predicted from"
              value={o.outcomeOn ?? 'intercepts'}
              onChange={(outcomeOn) => set({ ...o, outcomeOn })}
              options={[
                ['intercepts', 'The random intercepts'],
                ['within', 'Every wave’s within-person part'],
              ]}
            />
          )}
          <ColumnSelect
            id="riclpm-group"
            label="Groups (optional)"
            optional="None"
            value={o.group ?? ''}
            columns={columns.filter(
              (n) => ![...o.x, ...o.y, ...(o.predictors ?? []), ...(o.outcomes ?? [])].includes(n),
            )}
            onChange={(group) =>
              set(group ? { ...o, group } : { ...o, group: undefined, groupEqual: undefined })
            }
          />
          {o.group && (
            <label className="check">
              <input
                type="checkbox"
                checked={!!o.groupEqual}
                onChange={(e) => set({ ...o, groupEqual: e.target.checked })}
              />
              <span>
                Hold the lagged effects equal across groups
                <br />
                <span className="hint">
                  Either way the other model is fitted too and the two compared (Extension 2).
                </span>
              </span>
            </label>
          )}
        </>
      )}
      <div className="hint">
        lavaan {l.estimator}
        {MISSING_NOTE[l.missing] ?? ''}
        {l.information ? `, ${l.information}-information standard errors` : ''} (from the Model
        settings).
      </div>
    </fieldset>
  );
}

function GmmOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<GmmOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length)
    return <div className="empty-results">Import raw data with repeated measures first.</div>;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Data layout"
        value={o.format}
        onChange={(format) => set({ ...o, format })}
        options={[
          ['wide', 'One column per occasion'],
          ['long', 'One row per occasion'],
        ]}
      />
      {o.format === 'wide' ? (
        <>
          <OrderedPicker
            label="Repeated measures (in time order)"
            hint={IN_TIME_ORDER}
            columns={columns.filter((n) => !o.covariates.includes(n))}
            value={o.measures}
            onChange={(measures) => set({ ...o, measures })}
          />
          <TimesField
            id="gmm-times"
            measures={o.measures}
            times={o.times}
            onChange={(times) => set({ ...o, times })}
          />
        </>
      ) : (
        <>
          <ColumnSelect
            id="gmm-subject"
            label="Person (subject id)"
            value={o.subject}
            columns={columns}
            exclude={[o.time, o.outcome, ...o.covariates]}
            onChange={(subject) => set({ ...o, subject })}
          />
          <ColumnSelect
            id="gmm-time"
            label="Time"
            value={o.time}
            columns={columns}
            exclude={[o.subject, o.outcome, ...o.covariates]}
            onChange={(time) => set({ ...o, time })}
          />
          <ColumnSelect
            id="gmm-outcome"
            label="Outcome"
            value={o.outcome}
            columns={columns}
            exclude={[o.subject, o.time, ...o.covariates]}
            onChange={(outcome) => set({ ...o, outcome })}
          />
        </>
      )}
      {o.format === 'wide' && (
        <Choice
          label="Residual variances"
          value={o.residuals ?? 'common'}
          onChange={(v) => set({ ...o, residuals: v === 'occasion' ? 'occasion' : undefined })}
          options={[
            ['common', 'Equal over occasions (lcmm)'],
            ['occasion', 'One per occasion (as Mplus)'],
          ]}
          hint={
            o.residuals === 'occasion'
              ? 'Mplus’s growth mixture model, fitted by maximum likelihood in R: the covariates predict the intercept and slope (the same effects in every class), the class-membership covariates the class; growth factor (co)variances and residual variances equal across classes. Persons missing an occasion or a covariate are left out.'
              : undefined
          }
        />
      )}
      <OrderedPicker
        label={
          gmmOccasion(o)
            ? 'Covariates predicting the growth factors (optional, same effect in every class)'
            : 'Covariates (optional, same effect in every class)'
        }
        columns={columns.filter(
          (n) =>
            ![...(o.format === 'wide' ? o.measures : [o.subject, o.time, o.outcome])].includes(n),
        )}
        value={o.covariates}
        onChange={(covariates) => set({ ...o, covariates })}
      />
      {gmmOccasion(o) && (
        <OrderedPicker
          label="Covariates predicting class membership (optional)"
          columns={columns.filter((n) => !o.measures.includes(n))}
          value={o.membership ?? []}
          onChange={(membership) => set({ ...o, membership })}
        />
      )}
      <Choice
        label="Trajectory"
        value={o.shape}
        onChange={(shape) => set({ ...o, shape })}
        options={[
          ['linear', 'Linear'],
          ['quadratic', 'Quadratic'],
        ]}
      />
      <Choice
        label="Random effects within classes"
        value={o.random}
        onChange={(random) => set({ ...o, random })}
        options={[
          ['none', 'None (LCGA)'],
          ['intercept', 'Intercept'],
          ['slope', 'Intercept + slope'],
        ]}
        hint="None: latent class growth analysis (people within a class follow its trajectory exactly). With random effects, people vary around their class’s trajectory."
      />
      <div className="row2">
        <div className="field">
          <label htmlFor="gmm-to">Classes: 1 to</label>
          <input
            id="gmm-to"
            className="input num"
            type="number"
            min={2}
            max={6}
            value={o.to}
            onChange={(e) =>
              set({ ...o, to: Math.max(2, Math.min(6, Math.round(Number(e.target.value)) || 2)) })
            }
          />
        </div>
        <div className="field">
          <label htmlFor="gmm-nrep">Random starts</label>
          <input
            id="gmm-nrep"
            className="input num"
            type="number"
            min={5}
            max={100}
            value={o.nrep}
            onChange={(e) =>
              set({
                ...o,
                nrep: Math.max(5, Math.min(100, Math.round(Number(e.target.value)) || 5)),
              })
            }
          />
        </div>
      </div>
      <div className="hint">
        Mixture models have local optima: each solution starts from {o.nrep} random starting values
        (seed from the Model settings;{' '}
        {gmmOccasion(o) ? 'k-means of the persons’ own growth factors' : 'lcmm::gridsearch'}). This
        takes a while.
      </div>
    </fieldset>
  );
}

export const growthInput = (
  o: GrowthOptions,
  ctx: Pick<AnalysisCtx, 'settings' | 'model'>,
): GrowthInput => {
  const { syntax, group, distal, ...rest } = o;
  // (written as syntax: the shape and covariates do not apply; the group column only there)
  return syntax?.trim()
    ? {
        ...rest,
        covariates: [],
        timeVarying: [],
        times: o.measures.length ? timeScores(o.measures, o.times) : [],
        syntax,
        ...(group ? { group } : {}),
        ...lavaanOf(ctx),
      }
    : {
        ...rest,
        ...(distal?.length ? { distal } : {}),
        times: timeScores(o.measures, o.times),
        ...lavaanOf(ctx),
      };
};
const growthColumns = (o: GrowthOptions, ctx: AnalysisCtx) =>
  o.syntax?.trim()
    ? [
        ...o.measures,
        ...syntaxColumns(o.syntax, rawData(ctx)?.names ?? []),
        ...(o.group ? [o.group] : []),
      ]
    : [...o.measures, ...o.covariates, ...o.timeVarying, ...(o.distal ?? [])];
const riclpmColumns = (o: RiclpmOptions) => [
  ...o.x,
  ...o.y,
  ...(o.predictors ?? []),
  ...(o.outcomes ?? []),
  ...(o.group ? [o.group] : []),
];
export const riclpmInput = (
  o: RiclpmOptions,
  ctx: Pick<AnalysisCtx, 'settings' | 'model'>,
): RiclpmInput => ({ ...o, ...lavaanOf(ctx) });
const gmmOccasion = (o: GmmOptions) => o.format === 'wide' && o.residuals === 'occasion';
export function gmmInput(o: GmmOptions, seed: number): GmmInput {
  const common = {
    shape: o.shape,
    random: o.random,
    classes: Array.from({ length: o.to }, (_, i) => i + 1),
    covariates: o.covariates,
    nrep: o.nrep,
    seed,
  };
  return o.format === 'wide'
    ? {
        ...common,
        format: 'wide',
        measures: o.measures,
        times: timeScores(o.measures, o.times),
        ...(gmmOccasion(o)
          ? { residuals: 'occasion' as const, membership: o.membership ?? [] }
          : {}),
      }
    : { ...common, format: 'long', subject: o.subject, time: o.time, outcome: o.outcome };
}
const gmmColumns = (o: GmmOptions) => [
  ...(o.format === 'wide' ? o.measures : [o.subject, o.time, o.outcome]),
  ...o.covariates,
  ...(gmmOccasion(o) ? (o.membership ?? []) : []),
];

export const growthAnalysis: AnalysisType<GrowthOptions, WithInput<GrowthResult, GrowthInput>> = {
  id: 'growth',
  title: 'Latent growth curve',
  sub: 'linear, quadratic or free change over occasions (lavaan)',
  group: 'Longitudinal',
  defaults: () => ({ measures: [], times: [], shape: 'linear', covariates: [], timeVarying: [] }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          measures: names(raw.measures),
          times: parseTimes(raw.times),
          shape: oneOf(raw.shape, ['linear', 'quadratic', 'basis'] as const, 'linear'),
          covariates: names(raw.covariates),
          timeVarying: names(raw.timeVarying),
          ...(names(raw.distal).length ? { distal: names(raw.distal) } : {}),
          ...(typeof raw.syntax === 'string' && raw.syntax
            ? { syntax: raw.syntax.slice(0, 20000) }
            : {}),
          ...(name(raw.group) ? { group: name(raw.group) } : {}),
        }
      : null,
  Options: GrowthOptionsForm,
  ModelView: ({ options }) => <GrowthPictureView o={options} />,
  View: ({ result }) =>
    result.input?.syntax ? <SyntaxGrowthView r={result} /> : <GrowthView r={result} />,
  blocked: (o, ctx) => {
    if (o.syntax?.trim()) {
      if (!syntaxColumns(o.syntax, rawData(ctx)?.names ?? []).length)
        return 'The syntax names no column of the data.';
      if (o.times.length && o.times.length !== o.measures.length)
        return 'Give one time score per occasion of the chart (or none for 0, 1, 2, …).';
      return missingColumns(ctx, growthColumns(o, ctx), 'A growth curve');
    }
    if (o.measures.length < 3) return 'Choose at least three repeated measures.';
    if (o.times.length && o.times.length !== o.measures.length)
      return 'Give one time score per measure (or none for 0, 1, 2, …).';
    if (o.timeVarying.length && o.timeVarying.length !== o.measures.length)
      return 'Give one time-varying covariate per occasion (or none).';
    const used = [...o.measures, ...o.covariates, ...o.timeVarying];
    if (o.distal?.some((v) => used.includes(v)))
      return 'A distal outcome cannot also be a repeated measure or a covariate.';
    return missingColumns(ctx, growthColumns(o, ctx), 'A growth curve');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, growthColumns(o, ctx), [
      lavaanOf(ctx).estimator,
      lavaanOf(ctx).missing,
      lavaanOf(ctx).information ?? '',
      o.syntax?.trim() ? `${o.syntax}|${o.group ?? ''}` : '',
    ]),
  run: async (o, ctx) => {
    const input = growthInput(o, ctx);
    return {
      ...(await (await import('../rengine/longitudinal')).growthR(rawData(ctx)!, input)),
      input,
    };
  },
  script: async (o, ctx) =>
    (await import('../rengine/longitudinal')).growthScriptR(rawData(ctx)!, growthInput(o, ctx)),
  summary: (o) => {
    if (o.syntax?.trim())
      return `written as lavaan syntax${o.group ? ` · groups by ${o.group}` : ''}`;
    const shape = o.shape === 'basis' ? 'latent basis' : o.shape;
    const covariates = o.covariates.length ? ` · ${o.covariates.length} covariates` : '';
    const timeVarying = o.timeVarying.length ? ' · time-varying' : '';
    const distal = o.distal?.length
      ? ` · predicts ${o.distal.length === 1 ? o.distal[0] : `${o.distal.length} outcomes`}`
      : '';
    return `${o.measures.length} occasions · ${shape}${covariates}${timeVarying}${distal}`;
  },
};

export const riclpmAnalysis: AnalysisType<RiclpmOptions, WithInput<RiclpmResult, RiclpmInput>> = {
  id: 'riclpm',
  title: 'Random-intercept cross-lagged panel model',
  sub: 'RI-CLPM or LCM-SR: within-person cross-lagged effects (lavaan)',
  group: 'Longitudinal',
  defaults: () => ({ x: [], y: [], equal: false }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const o: RiclpmOptions = { x: names(raw.x), y: names(raw.y), equal: flag(raw.equal) };
    const k =
      typeof raw.indicators === 'number'
        ? Math.max(1, Math.min(10, Math.round(raw.indicators)))
        : 1;
    if (k > 1)
      return {
        ...o,
        indicators: k,
        invariance: oneOf(
          raw.invariance,
          ['configural', 'weak', 'strong', 'latent'] as const,
          'strong',
        ),
      };
    if (oneOf(raw.between, ['intercepts', 'growth'], 'intercepts') === 'growth')
      return { ...o, between: 'growth' };
    const predictors = names(raw.predictors);
    const outcomes = names(raw.outcomes);
    return {
      ...o,
      ...(predictors.length
        ? {
            predictors,
            predictorOn: oneOf(
              raw.predictorOn,
              ['observed', 'observedEqual', 'intercepts'] as const,
              'observed',
            ),
          }
        : {}),
      ...(outcomes.length
        ? {
            outcomes,
            outcomeOn: oneOf(raw.outcomeOn, ['intercepts', 'within'] as const, 'intercepts'),
          }
        : {}),
      ...(name(raw.group) ? { group: name(raw.group), groupEqual: flag(raw.groupEqual) } : {}),
    };
  },
  Options: RiclpmOptionsForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={riclpmPicture(options)}
      idPrefix="riclpm"
      empty="Choose the waves of both variables (at least two each, in time order)."
      shapes="Ellipses: the random intercepts (or growth factors) and each wave’s within-person part; boxes: the observed scores. The numbers on the arrows are fixed loadings."
    />
  ),
  View: ({ result }) => <RiclpmView r={result} input={result.input} />,
  blocked: (o, ctx) => {
    const k = o.indicators ?? 1;
    if (k > 1) {
      if (o.x.length % k !== 0 || o.x.length < 3 * k)
        return `Choose X’s ${k} indicators at three or more waves, wave by wave.`;
      if (o.y.length !== o.x.length) return 'Choose Y’s indicators at the same waves as X’s.';
      return missingColumns(ctx, [...o.x, ...o.y], 'The RI-CLPM');
    }
    if (o.x.length < 3) return 'Choose X at three or more waves.';
    if (o.x.length !== o.y.length) return 'Choose Y at the same number of waves as X.';
    if (o.between === 'growth' && o.x.length < 4)
      return 'The latent curve model with structured residuals needs four or more waves.';
    const roles = riclpmColumns(o);
    if (new Set(roles).size !== roles.length)
      return 'A column can play only one role: repeated measure, predictor, outcome or group.';
    return missingColumns(ctx, roles, 'The RI-CLPM');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, riclpmColumns(o), [
      lavaanOf(ctx).estimator,
      lavaanOf(ctx).missing,
      lavaanOf(ctx).information ?? '',
    ]),
  run: async (o, ctx) => {
    const input = riclpmInput(o, ctx);
    return {
      ...(await (await import('../rengine/longitudinal')).riclpmR(rawData(ctx)!, input)),
      input,
    };
  },
  script: async (o, ctx) =>
    (await import('../rengine/longitudinal')).riclpmScriptR(rawData(ctx)!, riclpmInput(o, ctx)),
  summary: (o) =>
    [
      `${o.x.length / (o.indicators ?? 1)} waves`,
      o.between === 'growth' ? 'linear growth (LCM-SR)' : '',
      o.equal ? 'equal lagged effects' : '',
      o.predictors?.length
        ? `${o.predictors.length} predictor${o.predictors.length > 1 ? 's' : ''}`
        : '',
      o.outcomes?.length ? `${o.outcomes.length} outcome${o.outcomes.length > 1 ? 's' : ''}` : '',
      o.group ? `groups by ${o.group}${o.groupEqual ? ', lagged effects equal' : ''}` : '',
      (o.indicators ?? 1) > 1
        ? `${o.indicators} indicators per wave, ${o.invariance ?? 'strong'} invariance`
        : '',
    ]
      .filter(Boolean)
      .join(' · '),
};

export const gmmAnalysis: AnalysisType<GmmOptions, GmmResult> = {
  id: 'gmm',
  title: 'Growth mixture model',
  sub: 'classes of trajectories, LCGA (lcmm)',
  group: 'Longitudinal',
  defaults: () => ({
    format: 'wide',
    measures: [],
    times: [],
    subject: '',
    time: '',
    outcome: '',
    covariates: [],
    shape: 'linear',
    random: 'intercept',
    to: 3,
    nrep: 30,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          format: raw.format === 'long' ? 'long' : 'wide',
          measures: names(raw.measures),
          times: parseTimes(raw.times),
          subject: name(raw.subject),
          time: name(raw.time),
          outcome: name(raw.outcome),
          covariates: names(raw.covariates),
          shape: oneOf(raw.shape, ['linear', 'quadratic'] as const, 'linear'),
          random: oneOf(raw.random, ['none', 'intercept', 'slope'] as const, 'intercept'),
          to: clampNum(raw.to, 2, 6, 3, true),
          nrep: clampNum(raw.nrep, 5, 100, 30, true),
          ...(raw.residuals === 'occasion'
            ? { residuals: 'occasion' as const, membership: names(raw.membership) }
            : {}),
        }
      : null,
  Options: GmmOptionsForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={gmmPicture(options)}
      idPrefix="gmm"
      empty="Choose the repeated measures (wide data) or the outcome (long data)."
      shapes="Ellipses: growth factors; the circle c: the latent class variable; boxes: the observed scores. The numbers on the arrows are the time scores."
    />
  ),
  View: ({ result }) => <GmmView key={result.models.length + result.n} r={result} />,
  blocked: (o, ctx) => {
    if (o.format === 'wide') {
      if (o.measures.length < 3) return 'Choose at least three repeated measures.';
      if (o.times.length && o.times.length !== o.measures.length)
        return 'Give one time score per measure (or none for 0, 1, 2, …).';
    } else {
      if (!o.subject || !o.time || !o.outcome)
        return 'Choose the person, time and outcome columns.';
      if (new Set([o.subject, o.time, o.outcome]).size < 3)
        return 'The person, time and outcome columns must be different.';
    }
    return missingColumns(ctx, gmmColumns(o), 'A growth mixture model');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, gmmColumns(o), [
      ctx.settings.seed,
      ...(gmmOccasion(o) ? ['occasion', ...(o.membership ?? [])] : []),
    ]),
  run: async (o, ctx) =>
    (await import('../rengine/mixed')).gmmR(rawData(ctx)!, gmmInput(o, ctx.settings.seed)),
  script: async (o, ctx) =>
    (await import('../rengine/mixed')).gmmScriptR(rawData(ctx)!, gmmInput(o, ctx.settings.seed)),
  summary: (o) => {
    const data =
      o.format === 'wide'
        ? `${o.measures.length} occasions`
        : `${o.outcome || '…'} by ${o.time || '…'}`;
    const model = o.random === 'none' ? 'LCGA' : `random ${o.random}`;
    return `${data} · 1–${o.to} classes · ${model}`;
  },
};
