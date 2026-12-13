// Monte Carlo simulation as an analysis card: power, sample size and
// estimator comparison for a population built from the model (lavaan's
// simulateData with cSEM and lavaan, or the built-in engine).

import { useEffect, useMemo, useState } from 'react';
import { KEEP_INADMISSIBLE_NOTE } from '../engine/bootstrap';
import { fitRuleOf, poorFitRule } from '../engine/mcFitIndices';
import { MC_VALIDITY_RULES } from '../engine/mcValidity';
import {
  DEFAULT_INFERENCE,
  MC_TEST_LABELS,
  MC_TESTS,
  type McInference,
} from '../engine/mcInference';
import type {
  McDesign,
  McHistogram,
  McMissing,
  McOrdinal,
  McParam,
  McSummaryRow,
} from '../engine/montecarlo';
import {
  estimatorRuns,
  parcelingError,
  THIN_BOOT,
  threeFormBlocks,
  threeFormShare,
  waveBlocks,
  waveMaxSkip,
  waveShare,
} from '../engine/montecarlo';
import { buildPopulation, withPathValues, type PopulationSpec } from '../engine/population';
import { fmt } from '../format';
import {
  defaultDesign,
  ESTIMATOR_CHOICES,
  parseDesign,
  populationFromModel,
} from '../model/simulation';
import { cancelSimulation, workerCount } from '../runner';
import { ChartFrame } from '../components/ChartFrame';
import { c, Table, type Row } from '../components/results/Table';
import { emptyModel, useStore } from '../store';
import { useCompute } from '../rengine/compute';
import { useHelper } from '../rengine/helper';
import { fingerprint } from './codec';
import type { AnalysisType, OptionsProps } from './types';
import { OTHER_COLOR, seriesColor, seriesDash } from '../figure/palette';
import { niceTicks, tickLabel } from '../figure/ticks';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { PlotPanel } from '../figure/panel';

/** Number input that keeps the typed text until blur (so "-0." can be typed). */
export function Num({
  value,
  onChange,
  step = 0.05,
  min,
  max,
  width = 64,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  width?: number;
  disabled?: boolean;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const v = Number(text);
    if (!Number.isFinite(v)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    onChange(clamped);
    setText(String(clamped));
  };
  return (
    <input
      className="input num"
      style={{ width, height: 26, padding: '0 6px' }}
      type="number"
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

/** Each chart's reference line (80% power, 95% coverage, no bias) and axis title. */
const METRIC_AXIS = {
  rejection: { title: 'Power (rejection rate)' },
  coverage: { title: 'CI coverage' },
  relBias: { title: 'Relative bias' },
} as const;

/** The fit index a fit parameter stands for; undefined for the χ² test. */
const fitIndexOf = (p: McParam) => fitRuleOf(p.key);
/** Where a fit rule's cutoff comes from. */
const fitSource = (p: McParam) =>
  fitIndexOf(p) && 'measure' in fitIndexOf(p)! ? 'Chen et al. 2008' : 'Hu & Bentler 1999';

/** A parameter in the menu, with its true value. */
function paramOption(p: McParam): string {
  if (p.kind === 'joint') return 'All focal hypotheses jointly';
  if (p.kind === 'fit')
    return `${paramTitle(p)} (CB-SEM, ${p.value ? 'misspecified' : 'correct'} model)`;
  if (p.kind === 'covariance') return `${p.from} ↔ ${p.to} (correlation, true ${fmt(p.value)})`;
  if (p.kind === 'reliability') return `${p.from}: composite reliability (ideal ${fmt(p.value)})`;
  if (p.kind === 'validity') return `${paramTitle(p)} (PLS check, population ${fmt(p.value)})`;
  const indirect = p.kind === 'indirect' ? 'indirect ' : '';
  return `${indirect}${p.from} → ${p.to} (true ${fmt(p.value)})`;
}

/** A parameter as the title of its table. */
function paramTitle(p: McParam): string {
  if (p.kind === 'joint') return 'All focal hypotheses jointly';
  if (p.kind === 'fit') {
    const index = fitIndexOf(p);
    return index ? `${index.label}, poor fit if ${poorFitRule(index)}` : 'Model χ² test';
  }
  if (p.kind === 'covariance') return `${p.from} ↔ ${p.to} (correlation)`;
  if (p.kind === 'reliability') return `${p.from}: reliability of the composite`;
  if (p.kind === 'validity') {
    const rule = MC_VALIDITY_RULES[p.rule!];
    const where = p.from === 'model' ? 'model' : p.from === p.to ? p.from : `${p.from} – ${p.to}`;
    return `${where}: ${rule.label}, fails if ${rule.poorBelow ? '<' : '>'} ${rule.cutoff}`;
  }
  return `${p.from} → ${p.to}${p.kind === 'indirect' ? ' (indirect)' : ''}`;
}

export function PowerChart({
  rows,
  paramKey,
  estimators,
  metric,
  alpha,
}: {
  rows: McSummaryRow[];
  paramKey: string;
  estimators: string[];
  metric: 'rejection' | 'relBias' | 'coverage';
  alpha: number;
}) {
  const W = 460;
  const sel = rows.filter((r) => r.param.key === paramKey);
  // A null effect's rejection rate is the Type I error, against the nominal α (not the target power).
  const typeI = metric === 'rejection' && sel.length > 0 && Math.abs(sel[0].param.value) < 1e-12;
  const reference = {
    rejection: typeI
      ? { ref: alpha, label: `Nominal α = ${alpha}`, title: 'Type I error rate' }
      : { ref: 0.8, label: 'Power .80', title: METRIC_AXIS.rejection.title },
    coverage: {
      ref: 1 - alpha,
      label: `Nominal ${Number((1 - alpha).toFixed(6))}`,
      title: METRIC_AXIS.coverage.title,
    },
    relBias: { ref: 0, label: 'No bias', title: METRIC_AXIS.relBias.title },
  }[metric];
  // Each estimator's line, and the dashed reference line (the target power or α, the nominal coverage, no bias).
  const legend: LegendItem[] = [
    ...estimators.map((e, k) => ({ label: e, color: seriesColor(k), dash: seriesDash(k).svg })),
    { label: reference.label, color: OTHER_COLOR, mark: 'dash' as const },
  ];
  const legendH = legendHeight(legend, W - 54 - 12);
  const H = 240 + legendH;
  const pad = { l: 54, r: 12, t: 12 + legendH, b: 36 };
  const ns = [...new Set(sel.map((r) => r.n))].sort((a, b) => a - b);
  if (ns.length === 0) return null;
  const val = (r: McSummaryRow) => r[metric];
  const vals = sel.map(val).filter((v): v is number => v !== null && Number.isFinite(v));
  // The y range: symmetric around 0 for the bias (at least ±.1), up to 1 for the rates (Type I errors: up to
  // a little above the largest, at least 4α).
  let lo = 0;
  let hi = 1;
  if (typeI) hi = Math.min(1, Math.max(4 * alpha, ...vals.map((v) => v * 1.2)));
  else if (metric === 'relBias') {
    lo = Math.min(-0.1, ...vals) * 1.1;
    hi = Math.max(0.1, ...vals) * 1.1;
  } else if (metric === 'coverage') lo = Math.min(0.8, ...vals);
  // N on a log scale; a single N in the middle.
  const xShare = (n: number) => {
    if (ns.length === 1) return 0.5;
    return (Math.log(n) - Math.log(ns[0])) / (Math.log(ns[ns.length - 1]) - Math.log(ns[0]));
  };
  const sx = (n: number) => pad.l + xShare(n) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((hi - v) / (hi - lo)) * (H - pad.t - pad.b);
  const { ref, title: yTitle } = reference;
  const ticks = niceTicks(lo, hi, 4);
  return (
    <ChartFrame
      id={`mc:${metric}`}
      name={`simulation-${metric}`}
      width={W}
      height={H}
      defaults={{ x: 'Sample size', y: yTitle }}
      figure={(labels) => ({
        title: `${yTitle} by sample size`,
        x: { title: labels.x, log: ns.length > 1 },
        y: { title: labels.y, limits: [lo, hi], percent: metric !== 'relBias' },
        width: W,
        height: H - legendH,
        layers: [
          ...estimators.flatMap((e, k) => {
            const line = ns.map((n) => {
              const r = sel.find((x) => x.n === n && x.estimator === e);
              const v = r ? val(r) : null;
              return v !== null && Number.isFinite(v) ? v : null;
            });
            return [
              {
                geom: 'line' as const,
                series: e,
                color: seriesColor(k),
                linetype: seriesDash(k).ggplot,
                x: ns,
                y: line,
              },
              { geom: 'point' as const, series: e, color: seriesColor(k), x: ns, y: line },
            ];
          }),
          {
            geom: 'hline' as const,
            series: reference.label,
            color: OTHER_COLOR,
            linetype: 'dashed' as const,
            y: [ref],
          },
        ],
      })}
    >
      {(labels) => (
        <svg
          className="mc-chart"
          width={W}
          height={H}
          role="img"
          aria-label={`${metric} by sample size`}
        >
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
          {ticks.map((v) => (
            <g key={v}>
              <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
              <line className="tick-mark" x1={pad.l - 4} x2={pad.l} y1={sy(v)} y2={sy(v)} />
              <text x={pad.l - 7} y={sy(v) + 4} textAnchor="end">
                {`${tickLabel(
                  v * 100,
                  ticks.map((t) => t * 100),
                )}%`}
              </text>
            </g>
          ))}
          <line
            className="ref-line"
            style={{ stroke: OTHER_COLOR }}
            x1={pad.l}
            x2={W - pad.r}
            y1={sy(ref)}
            y2={sy(ref)}
          />
          {ns.map((n) => (
            <g key={n}>
              <line className="tick-mark" x1={sx(n)} x2={sx(n)} y1={H - pad.b} y2={H - pad.b + 4} />
              <text x={sx(n)} y={H - pad.b + 17} textAnchor="middle">
                {n}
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
          {estimators.map((e, k) => {
            const pts = ns
              .map((n) => sel.find((r) => r.n === n && r.estimator === e))
              .filter((r): r is McSummaryRow => !!r && val(r) !== null);
            if (!pts.length) return null;
            return (
              <g key={e}>
                <path
                  d={pts.map((r, i) => `${i ? 'L' : 'M'} ${sx(r.n)} ${sy(val(r)!)}`).join(' ')}
                  stroke={seriesColor(k)}
                  strokeWidth={1.75}
                  strokeDasharray={seriesDash(k).svg || undefined}
                  fill="none"
                />
                {pts.map((r) => (
                  <circle key={r.n} cx={sx(r.n)} cy={sy(val(r)!)} r={3} fill={seriesColor(k)} />
                ))}
              </g>
            );
          })}
        </svg>
      )}
    </ChartFrame>
  );
}

/**
 * Two groups (Qureshi & Compeau 2009): a second group with its own path values and the same measurement; every
 * estimator tests each path's difference between the groups (R engine).
 */
export function GroupsBlock({ design, set }: { design: McDesign; set: (d: McDesign) => void }) {
  const pop = design.population;
  if (!pop.paths.length) return null;
  const groups = design.groups;
  const valueOf = (x: { from: string; to: string; value: number }) =>
    groups?.paths.find((y) => y.from === x.from && y.to === x.to)?.value ?? x.value;
  const toggle = (on: boolean) => {
    const { groups: _, ...rest } = design;
    set(
      on
        ? {
            ...rest,
            // (a path not listed is the same in both groups and follows the first group's value)
            groups: { paths: [] },
          }
        : rest,
    );
  };
  return (
    <div className="pop-block mc-misspec">
      <label className="check">
        <input type="checkbox" checked={!!groups} onChange={(e) => toggle(e.target.checked)} />
        <b>Compare two groups</b>{' '}
        <span className="muted">
          n cases from each; the second group’s paths below, the same measurement; R engine
        </span>
      </label>
      {groups && (
        <div className="mc-misspec-group">
          {pop.paths.map((x) => (
            <div className="mc-misspec-row" key={`${x.from}-${x.to}`}>
              <span>
                {x.from} → {x.to}
              </span>
              <span className="muted">first group {fmt(x.value)}, second</span>
              <Num
                value={valueOf(x)}
                min={-0.99}
                max={0.99}
                onChange={(v) =>
                  set({
                    ...design,
                    groups: {
                      paths: pop.paths
                        .map((y) => ({
                          from: y.from,
                          to: y.to,
                          value: y.from === x.from && y.to === x.to ? v : valueOf(y),
                        }))
                        .filter((y, i) => y.value !== pop.paths[i].value),
                    },
                  })
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Latent interactions (Chin et al. 2003): the centred product of two exogenous common factors acting on another
 * construct. Estimated by PLS with product indicators and by regression on sum scores (R engine).
 */
export function InteractionBlock({
  pop,
  setPop,
}: {
  pop: PopulationSpec;
  setPop: (fn: (p: PopulationSpec) => PopulationSpec) => void;
}) {
  const explained = new Set(pop.paths.map((x) => x.to));
  const exogenous = pop.constructs.filter((c) => !explained.has(c.name)).map((c) => c.name);
  const endogenous = pop.constructs.filter((c) => explained.has(c.name)).map((c) => c.name);
  const list = pop.interactions ?? [];
  const set = (next: typeof list) =>
    setPop((p) => {
      const { interactions: _, ...rest } = p;
      return next.length ? { ...rest, interactions: next } : rest;
    });
  if (!exogenous.length || !endogenous.length) return null;
  const edit = (i: number, change: Partial<(typeof list)[number]>) =>
    set(list.map((y, k) => (k === i ? { ...y, ...change } : y)));
  return (
    <div className="pop-block mc-misspec">
      <div className="pop-head">
        <b>Latent interactions</b>{' '}
        <span className="muted">
          the product of two exogenous factors; PLS (product indicators) and sum scores, R engine
        </span>
      </div>
      <div className="mc-misspec-group">
        {list.map((x, i) => (
          <div className="mc-misspec-row" key={i}>
            {(['a', 'b'] as const).map((side) => (
              <select
                key={side}
                className="select"
                aria-label={`Interaction ${i + 1}: ${side === 'a' ? 'first' : 'second'} construct`}
                value={x[side]}
                onChange={(e) => edit(i, { [side]: e.target.value })}
              >
                {exogenous.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            ))}
            <span className="muted">acts on</span>
            <select
              className="select"
              aria-label={`Interaction ${i + 1}: outcome`}
              value={x.to}
              onChange={(e) => edit(i, { to: e.target.value })}
            >
              {endogenous.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <Num value={x.value} min={-0.99} max={0.99} onChange={(v) => edit(i, { value: v })} />
            <button
              className="btn sm ghost"
              onClick={() => set(list.filter((_, k) => k !== i))}
              aria-label={`Remove interaction ${i + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          className="btn sm"
          onClick={() =>
            set([
              ...list,
              {
                a: exogenous[0],
                b: exogenous[1] ?? exogenous[0],
                to: endogenous[0],
                value: 0.3,
              },
            ])
          }
        >
          Add interaction
        </button>
      </div>
    </div>
  );
}

/**
 * What the population has and the estimated model leaves out: cross-loadings and error correlations of
 * common-factor indicators, structural paths, correlations of exogenous constructs. Fit tests then measure power to
 * detect it, and the parameters show the bias it causes.
 */
function MisspecificationBlock({
  pop,
  setPop,
}: {
  pop: PopulationSpec;
  setPop: (fn: (p: PopulationSpec) => PopulationSpec) => void;
}) {
  const factors = pop.constructs.filter((c) => c.type === 'factor');
  const indicators = factors.flatMap((c) => c.indicators);
  const owner = (ind: string) => pop.constructs.find((c) => c.indicators.includes(ind))?.name;
  const cross = pop.crossLoadings ?? [];
  const errors = pop.errorCors ?? [];
  const setCross = (next: typeof cross) => setPop((p) => ({ ...p, crossLoadings: next }));
  const setErrors = (next: typeof errors) => setPop((p) => ({ ...p, errorCors: next }));
  const firstOther = (ind: string) => pop.constructs.find((c) => c.name !== owner(ind))?.name ?? '';
  return (
    <div className="pop-block mc-misspec">
      <div className="pop-head">
        <b>Misspecification</b>{' '}
        <span className="muted">in the population, left out of the estimated model</span>
      </div>
      {pop.paths.length > 0 && (
        <div className="mc-misspec-group">
          <span className="mc-misspec-title">Paths left out</span>
          {pop.paths.map((x, pi) => (
            <label key={`${x.from}-${x.to}`} className="check">
              <input
                type="checkbox"
                checked={!!x.omitted}
                onChange={(e) =>
                  setPop((p) => ({
                    ...p,
                    paths: p.paths.map((y, i) =>
                      i === pi
                        ? {
                            from: y.from,
                            to: y.to,
                            value: y.value,
                            ...(e.target.checked ? { omitted: true } : {}),
                          }
                        : y,
                    ),
                  }))
                }
              />
              {x.from} → {x.to}
            </label>
          ))}
        </div>
      )}
      {pop.exoCor.length > 0 && (
        <div className="mc-misspec-group">
          <span
            className="mc-misspec-title"
            title="Fixed at 0 in the estimated model (CB-SEM; PLS estimates no correlation of exogenous constructs)"
          >
            Correlations fixed at 0
          </span>
          {pop.exoCor.map((x, ri) => (
            <label key={`${x.a}-${x.b}`} className="check">
              <input
                type="checkbox"
                checked={!!x.omitted}
                onChange={(e) =>
                  setPop((p) => ({
                    ...p,
                    exoCor: p.exoCor.map((y, i) =>
                      i === ri
                        ? {
                            a: y.a,
                            b: y.b,
                            value: y.value,
                            ...(e.target.checked ? { omitted: true } : {}),
                          }
                        : y,
                    ),
                  }))
                }
              />
              {x.a} ↔ {x.b}
            </label>
          ))}
        </div>
      )}
      {indicators.length > 0 && (
        <>
          <div className="mc-misspec-group">
            <span className="mc-misspec-title">Cross-loadings</span>
            {cross.map((x, i) => (
              <div className="mc-misspec-row" key={i}>
                <select
                  className="select"
                  aria-label={`Cross-loading ${i + 1}: indicator`}
                  value={x.indicator}
                  onChange={(e) =>
                    setCross(
                      cross.map((y, k) =>
                        k === i
                          ? {
                              ...y,
                              indicator: e.target.value,
                              construct:
                                y.construct === owner(e.target.value)
                                  ? firstOther(e.target.value)
                                  : y.construct,
                            }
                          : y,
                      ),
                    )
                  }
                >
                  {indicators.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
                <span className="muted">also loads on</span>
                <select
                  className="select"
                  aria-label={`Cross-loading ${i + 1}: construct`}
                  value={x.construct}
                  onChange={(e) =>
                    setCross(
                      cross.map((y, k) => (k === i ? { ...y, construct: e.target.value } : y)),
                    )
                  }
                >
                  {pop.constructs
                    .filter((c) => c.name !== owner(x.indicator))
                    .map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                </select>
                <Num
                  value={x.value}
                  min={-0.99}
                  max={0.99}
                  onChange={(v) =>
                    setCross(cross.map((y, k) => (k === i ? { ...y, value: v } : y)))
                  }
                />
                <label
                  className="check"
                  title="Freed in the CB-SEM model (lavaan, R engine), so no misspecification there; PLS and sum scores leave it out"
                >
                  <input
                    type="checkbox"
                    aria-label={`Cross-loading ${i + 1}: estimated`}
                    checked={!!x.estimated}
                    onChange={(e) =>
                      setCross(
                        cross.map((y, k) =>
                          k === i
                            ? {
                                indicator: y.indicator,
                                construct: y.construct,
                                value: y.value,
                                ...(e.target.checked ? { estimated: true } : {}),
                              }
                            : y,
                        ),
                      )
                    }
                  />
                  estimated
                </label>
                <button
                  className="btn sm ghost"
                  onClick={() => setCross(cross.filter((_, k) => k !== i))}
                  aria-label={`Remove cross-loading ${i + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}
            {pop.constructs.length > 1 && (
              <button
                className="btn sm"
                onClick={() =>
                  setCross([
                    ...cross,
                    { indicator: indicators[0], construct: firstOther(indicators[0]), value: 0.3 },
                  ])
                }
              >
                Add cross-loading
              </button>
            )}
          </div>
          <div className="mc-misspec-group">
            <span className="mc-misspec-title">Error correlations</span>
            {errors.map((r, i) => (
              <div className="mc-misspec-row" key={i}>
                {(['a', 'b'] as const).map((side) => (
                  <select
                    key={side}
                    className="select"
                    aria-label={`Error correlation ${i + 1}: ${side === 'a' ? 'first' : 'second'} indicator`}
                    value={r[side]}
                    onChange={(e) =>
                      setErrors(
                        errors.map((y, k) => (k === i ? { ...y, [side]: e.target.value } : y)),
                      )
                    }
                  >
                    {indicators.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                ))}
                <Num
                  value={r.value}
                  min={-0.99}
                  max={0.99}
                  onChange={(v) =>
                    setErrors(errors.map((y, k) => (k === i ? { ...y, value: v } : y)))
                  }
                />
                <button
                  className="btn sm ghost"
                  onClick={() => setErrors(errors.filter((_, k) => k !== i))}
                  aria-label={`Remove error correlation ${i + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}
            {indicators.length > 1 && (
              <button
                className="btn sm"
                onClick={() =>
                  setErrors([...errors, { a: indicators[0], b: indicators[1], value: 0.3 }])
                }
              >
                Add error correlation
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Ordinal (Likert-type) indicators: categories and thresholds. */
function OrdinalFields({ design, set }: { design: McDesign; set: (p: Partial<McDesign>) => void }) {
  const o = design.ordinal;
  return (
    <>
      <div className="field">
        <label>Indicator scale</label>
        <div className="segmented">
          <button className={!o ? 'on' : ''} onClick={() => set({ ordinal: undefined })}>
            Continuous
          </button>
          <button
            className={o ? 'on' : ''}
            onClick={() => set({ ordinal: o ?? { categories: 5, thresholds: 'symmetric' } })}
          >
            Ordinal
          </button>
        </div>
      </div>
      {o && (
        <div className="row2">
          <div className="field">
            <label>Categories</label>
            <Num
              value={o.categories}
              step={1}
              min={2}
              max={10}
              width={70}
              // (the printed thresholds of a paper's design fit its categories only)
              onChange={(v) =>
                set({ ordinal: { categories: Math.round(v), thresholds: o.thresholds } })
              }
            />
          </div>
          <div className="field">
            <label>Thresholds</label>
            <select
              className="select"
              value={o.thresholds}
              onChange={(e) =>
                set({
                  ordinal: {
                    categories: o.categories,
                    thresholds: e.target.value as McOrdinal['thresholds'],
                  },
                })
              }
            >
              <option value="symmetric">Symmetric (equal shares)</option>
              <option value="asymmetric">Asymmetric (most cases high)</option>
            </select>
          </div>
        </div>
      )}
      {o?.cuts && (
        <div className="hint">
          The paper’s thresholds: {o.cuts.map((c) => fmt(c, 3)).join(', ')} (z-scores)
          {o.alternate ? ', mirrored on every other indicator' : ''}. Changing the categories or
          thresholds replaces them.
        </div>
      )}
    </>
  );
}

const INTERVAL_LABELS: Record<McInference['interval'], string> = {
  percentile: 'Percentile',
  normal: 'Normal (bias-corrected)',
  basic: 'Basic',
  bca: 'BCa',
};

/** The PLS interval as the notes name it, e.g. "bootstrap BCa, individual sign-change correction". */
function inferenceNote(inf: McInference): string {
  const name = inf.interval === 'bca' ? 'BCa' : inf.interval;
  const correction = inf.signChange === 'none' ? '' : `, ${inf.signChange} sign-change correction`;
  const kept = inf.inadmissible === 'keep' ? ', inadmissible PLSc draws kept' : '';
  return `bootstrap ${name}${correction}${kept}`;
}

/**
 * PLS bootstrap inference: the sign-change correction of the draws and the interval coverage is reported for.
 * Every test is computed from the same draws either way (the rejection-by-test table).
 */
function InferenceFields({
  design,
  set,
}: {
  design: McDesign;
  set: (p: Partial<McDesign>) => void;
}) {
  const inf = design.inference ?? DEFAULT_INFERENCE;
  const change = (patch: Partial<McInference>) => set({ inference: { ...inf, ...patch } });
  const plsc = design.estimators.some((e) => e.method === 'pls' && e.consistent);
  return (
    <>
      <div className="row2">
        <div className="field">
          <label>Sign-change correction</label>
          <select
            className="select"
            value={inf.signChange}
            onChange={(e) => change({ signChange: e.target.value as McInference['signChange'] })}
          >
            <option value="none">None</option>
            <option value="individual">Individual</option>
            <option value="construct">Construct level</option>
          </select>
        </div>
        <div className="field">
          <label>Interval (coverage)</label>
          <select
            className="select"
            value={inf.interval}
            onChange={(e) => change({ interval: e.target.value as McInference['interval'] })}
          >
            {(Object.keys(INTERVAL_LABELS) as McInference['interval'][]).map((k) => (
              <option key={k} value={k}>
                {INTERVAL_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {plsc && (
        <div className="field">
          <label>Inadmissible PLSc draws</label>
          <select
            className="select"
            value={inf.inadmissible ?? 'drop'}
            onChange={(e) =>
              change({ inadmissible: e.target.value === 'keep' ? 'keep' : undefined })
            }
            title="Drop draws with a loading or reliability above 1 or an impossible construct correlation (cSEM's default), or keep them all (matrixpls's default, as some published simulations did)"
          >
            <option value="drop">Drop (as cSEM)</option>
            <option value="keep">Keep (as matrixpls)</option>
          </select>
        </div>
      )}
      {plsc && inf.inadmissible === 'keep' && <div className="hint">{KEEP_INADMISSIBLE_NOTE}</div>}
    </>
  );
}

const NO_MISSING: McMissing = { rate: 0, mechanism: 'MCAR', pls: 'mean', cb: 'casewise' };

/** Missing values in every replication, and how PLS and CB-SEM treat them. */
export function MissingFields({
  design,
  set,
}: {
  design: McDesign;
  set: (p: Partial<McDesign>) => void;
}) {
  const m = design.missing ?? NO_MISSING;
  const change = (patch: Partial<McMissing>) => set({ missing: { ...m, ...patch } });
  // The three-form design fixes the share of missing values (montecarlo.ts threeFormShare).
  const blocks = threeFormBlocks(design.population);
  const planned = threeFormShare(blocks);
  const threeForm = m.mechanism === 'three-form';
  // The wave-missing design: each construct a wave; its share follows from the waves each case misses.
  const waves = waveBlocks(design.population);
  const maxSkip = waveMaxSkip(waves);
  const skip = Math.min(m.skip ?? 1, Math.max(1, maxSkip));
  const waveMissing = m.mechanism === 'wave-missing';
  const byDesign = threeForm || waveMissing;
  return (
    <>
      <div className="field">
        <label>Missing values</label>
        <div className="row2">
          <Num
            value={Math.round(
              (threeForm ? planned : waveMissing ? waveShare(waves, skip) : m.rate) * 100,
            )}
            step={5}
            min={0}
            max={50}
            width={70}
            disabled={byDesign}
            onChange={(v) => change({ rate: v / 100 })}
          />
          <span className="muted">
            % of the values
            {threeForm
              ? ', set by the three-form design'
              : waveMissing
                ? ', set by the wave-missing design'
                : ''}
          </span>
        </div>
      </div>
      {m.rate > 0 && (
        <div className="row2">
          <div className="field">
            <label>Mechanism</label>
            <select
              className="select"
              value={m.mechanism}
              onChange={(e) => {
                const mechanism = e.target.value as McMissing['mechanism'];
                if (mechanism === 'three-form') change({ mechanism, rate: planned });
                else if (mechanism === 'wave-missing')
                  change({ mechanism, skip: 1, rate: Math.min(0.5, waveShare(waves, 1)) });
                else change({ mechanism });
              }}
            >
              <option value="MCAR">MCAR (completely at random)</option>
              <option value="MAR">MAR (on the first indicator)</option>
              <option value="three-form" disabled={planned === 0}>
                Three-form design (planned missing)
              </option>
              <option value="wave-missing" disabled={maxSkip === 0}>
                Wave-missing design (planned missing)
              </option>
            </select>
          </div>
          <div className="field">
            <label>Treatment (PLS / CB-SEM)</label>
            <div className="row2">
              <select
                className="select"
                aria-label="PLS treatment of missing values"
                value={m.pls}
                onChange={(e) => change({ pls: e.target.value as McMissing['pls'] })}
              >
                <option value="mean">Mean replacement</option>
                <option value="casewise">Casewise deletion</option>
              </select>
              <select
                className="select"
                aria-label="CB-SEM treatment of missing values"
                value={m.cb}
                onChange={(e) => change({ cb: e.target.value as McMissing['cb'] })}
              >
                <option value="casewise">Casewise deletion</option>
                <option value="fiml">FIML (R engine)</option>
              </select>
            </div>
          </div>
        </div>
      )}
      {m.rate > 0 && threeForm && (
        <p className="muted small" data-testid="three-form-note">
          Each construct’s indicators go in turn to block X (on every form), A, B and C; each case
          answers one of three forms, each leaving out one of A, B and C (Graham et al., 2006):{' '}
          {design.population.constructs
            .map((c) => {
              const at = (b: number) =>
                c.indicators.filter((_, k) => k % 4 === b).join(', ') || '–';
              return `${c.name}: X ${at(0)}; A ${at(1)}; B ${at(2)}; C ${at(3)}`;
            })
            .join(' · ')}
          . Compare power and bias with the complete-data run of the same design; with casewise
          deletion no case is complete, so use FIML.
        </p>
      )}
      {m.rate > 0 && waveMissing && (
        <>
          <div className="field">
            <label>Waves each case misses</label>
            <div className="row2">
              <Num
                value={m.skip ?? 1}
                step={1}
                min={1}
                max={maxSkip}
                width={70}
                onChange={(v) => {
                  const k = Math.max(1, Math.min(maxSkip, Math.round(v)));
                  change({ skip: k, rate: Math.min(0.5, waveShare(waves, k)) });
                }}
              />
              <span className="muted">of the {waves.length ? maxSkip + 2 : 0} later waves</span>
            </div>
          </div>
          <p className="muted small" data-testid="wave-missing-note">
            Each construct is a wave of measurement, in the model’s order:{' '}
            {design.population.constructs.map((c) => c.name).join(', ')}. The first wave is measured
            on every case; each case misses {skip === 1 ? 'one' : skip} of the later waves, all of
            their indicators, the waves drawn at random among every set of {skip}, so that every
            pair of waves is still measured together on some cases (Graham, Taylor &amp; Cumsille
            2001; Rhemtulla &amp; Hancock 2016). Feng &amp; Hancock (2021) choose such designs after
            a funding cut, by their power: compare power and bias with the complete-data run, at the
            cost of the measurements saved. With casewise deletion no case is complete, so use FIML.
          </p>
        </>
      )}
    </>
  );
}

export function McOptionsForm({
  options: design,
  set: setDesign,
  ctx,
  disabled,
}: OptionsProps<McDesign>) {
  const model = ctx.model ?? emptyModel();
  const method = ctx.settings.method;
  const engine = ctx.settings.engine;
  const results = ctx.pls || ctx.cb ? { pls: ctx.pls, cb: ctx.cb ?? null } : null;
  const [sizesText, setSizesText] = useState(design.sampleSizes.join(', '));
  const check = useMemo(() => {
    try {
      return { pop: buildPopulation(design.population), error: null as string | null };
    } catch (e) {
      return { pop: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [design]);
  const set = (patch: Partial<McDesign>) => setDesign({ ...design, ...patch });
  const setPop = (fn: (p: PopulationSpec) => PopulationSpec) =>
    set({ population: fn(design.population) });
  const fromEstimates = () =>
    setDesign({ ...design, population: populationFromModel(model, ctx.pls, ctx.cb ?? null) });
  return (
    <fieldset className="card-options sim-options" disabled={disabled}>
      <div className="table-tools">
        <h3>Population model</h3>
        <button
          className="btn sm"
          onClick={fromEstimates}
          title="Use the current estimates as population values"
        >
          {results ? 'Use current estimates' : 'Reset to defaults'}
        </button>
      </div>
      {model.moderations.length > 0 && (
        <div className="issue warning">
          Interaction effects are not simulated; moderations are ignored.
        </div>
      )}
      {(model.correlations?.length ?? 0) > 0 && (
        <div className="issue warning">
          Correlated errors and disturbances are not simulated: the population has uncorrelated
          errors and the replications are estimated without the correlation arrows.
        </div>
      )}
      {method === 'pls' &&
        results?.pls &&
        !results.pls.consistent &&
        model.constructs.some((k) => k.type === 'factor') && (
          <div className="hint" style={{ marginBottom: 8 }}>
            Tip: plain PLS estimates of common factors are inconsistent (loadings too high, paths
            too low). For a common-factor population, take values from PLSc or CB-SEM estimates.
          </div>
        )}
      {check?.error && <div className="issue error">{check.error}</div>}
      {design.population.constructs.map((k, ci) => (
        <div className="pop-block" key={k.name}>
          <div className="pop-head">
            <b>{k.name}</b>{' '}
            <span className="chip">
              {k.type === 'composite' ? 'composite: weights' : 'common factor: loadings'}
            </span>
            {check?.pop && check.pop.r2[ci] !== null && (
              <span className="muted num" style={{ marginLeft: 'auto' }}>
                R² {fmt(check.pop.r2[ci])}
              </span>
            )}
          </div>
          <div className="pop-items">
            {k.indicators.map((ind, ii) => (
              <label key={ind}>
                <span title={ind}>{ind}</span>
                <Num
                  value={(k.type === 'factor' ? k.loadings?.[ii] : k.weights?.[ii]) ?? 0}
                  min={k.type === 'factor' ? -0.99 : -100}
                  max={k.type === 'factor' ? 0.99 : 100}
                  onChange={(v) =>
                    setPop((p) => ({
                      ...p,
                      constructs: p.constructs.map((x, j) => {
                        if (j !== ci) return x;
                        // Set the ii-th loading (factor) or weight (composite), filling in the defaults.
                        if (k.type === 'factor') {
                          const loadings = x.loadings ?? x.indicators.map(() => 0.75);
                          return { ...x, loadings: loadings.map((l, a) => (a === ii ? v : l)) };
                        }
                        const weights = x.weights ?? x.indicators.map(() => 1);
                        return { ...x, weights: weights.map((w, a) => (a === ii ? v : w)) };
                      }),
                    }))
                  }
                />
              </label>
            ))}
            {k.type === 'composite' && k.withinMatrix && (
              <span className="muted" title="The card's own correlation matrix of the indicators">
                indicator r: a matrix
              </span>
            )}
            {k.type === 'composite' && !k.withinMatrix && (
              <label>
                <span>indicator r</span>
                <Num
                  value={k.withinCor ?? 0.5}
                  min={-0.5}
                  max={0.99}
                  onChange={(v) =>
                    setPop((p) => ({
                      ...p,
                      constructs: p.constructs.map((x, j) =>
                        j === ci ? { ...x, withinCor: v } : x,
                      ),
                    }))
                  }
                />
              </label>
            )}
          </div>
        </div>
      ))}
      <div className="pop-block">
        <div className="pop-head">
          <b>Structural paths</b> <span className="muted">standardised; 0 tests Type I error</span>
        </div>
        <div className="pop-items">
          {design.population.paths.map((p, pi) => (
            <label key={`${p.from}-${p.to}`}>
              <span title={`${p.from} → ${p.to}`}>
                {p.from} → {p.to}
              </span>
              <Num
                value={p.value}
                min={-0.99}
                max={0.99}
                onChange={(v) =>
                  setPop((pp) => ({
                    ...pp,
                    paths: pp.paths.map((x, i) => (i === pi ? { ...x, value: v } : x)),
                  }))
                }
              />
            </label>
          ))}
          {design.population.exoCor.map((r, ri) => (
            <label key={`${r.a}-${r.b}`}>
              <span title={`${r.a} ↔ ${r.b} (correlation)`}>
                {r.a} ↔ {r.b}
              </span>
              <Num
                value={r.value}
                min={-1}
                max={1}
                onChange={(v) =>
                  setPop((pp) => ({
                    ...pp,
                    exoCor: pp.exoCor.map((x, i) => (i === ri ? { ...x, value: v } : x)),
                  }))
                }
              />
            </label>
          ))}
        </div>
      </div>
      <MisspecificationBlock pop={design.population} setPop={setPop} />
      <InteractionBlock pop={design.population} setPop={setPop} />
      <GroupsBlock design={design} set={setDesign} />
      <h3 style={{ marginTop: 14 }}>Design</h3>
      <div className="field">
        <label>Sample sizes</label>
        <input
          className="input"
          value={sizesText}
          onChange={(e) => setSizesText(e.target.value)}
          onBlur={() => {
            const sizes = [
              ...new Set(
                sizesText
                  .split(/[,\s]+/)
                  .map(Number)
                  .filter((n) => Number.isInteger(n) && n >= 10 && n <= 100000),
              ),
            ]
              .sort((a, b) => a - b)
              .slice(0, 20);
            if (sizes.length) set({ sampleSizes: sizes });
            else setSizesText(design.sampleSizes.join(', '));
          }}
        />
      </div>
      <div className="row2">
        <div className="field">
          <label>Replications</label>
          <Num
            value={design.replications}
            step={50}
            min={2}
            max={100000}
            width={90}
            onChange={(v) => set({ replications: Math.round(v) })}
          />
        </div>
        <div className="field">
          <label>α</label>
          <Num
            value={design.alpha}
            step={0.01}
            min={0.001}
            max={0.2}
            width={90}
            onChange={(v) => set({ alpha: v })}
          />
        </div>
      </div>
      <div className="field">
        <label>Estimators</label>
        <div className="est-grid">
          {ESTIMATOR_CHOICES.map((e) => (
            <label key={e.id} className="check" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={design.estimators.some((x) => x.id === e.id)}
                onChange={(ev) =>
                  set({
                    estimators: ev.target.checked
                      ? ESTIMATOR_CHOICES.filter(
                          (x) => x.id === e.id || design.estimators.some((y) => y.id === x.id),
                        )
                      : design.estimators.filter((x) => x.id !== e.id),
                  })
                }
              />
              {e.id}
            </label>
          ))}
        </div>
      </div>
      {design.estimators.some((e) => e.method === 'cb') && (
        <label
          className="check"
          title="ρc, AVE, Fornell–Larcker and HTMT from each CB-SEM solution, and per pair of factors the tests of their correlation: the upper bound of its interval (1 − α) against 1, .90 and .85, and χ²(1), the χ² difference against the correlation fixed at 1 (R engine). HTMT inference takes the bootstrap samples below."
        >
          <input
            type="checkbox"
            checked={design.cbChecks === true}
            onChange={(ev) => set({ cbChecks: ev.target.checked ? true : undefined })}
          />
          Measurement checks for CB-SEM (discriminant validity tests of Rönkkö &amp; Cho 2022)
        </label>
      )}
      {design.estimators.some((e) => e.method === 'cb') && (
        <label
          className="check"
          title="Besides RMSEA > .06: RMSEA against .05 and .10, the lower bound of its 90% confidence interval against .05 (the test of close fit) and the upper bound against .10, each rejecting the model when above (Chen, Curran, Bollen, Kirby & Paxton 2008)."
        >
          <input
            type="checkbox"
            checked={design.rmseaTests === true}
            onChange={(ev) => set({ rmseaTests: ev.target.checked ? true : undefined })}
          />
          RMSEA cutoffs .05 and .10, with its confidence interval (Chen et al. 2008)
        </label>
      )}
      {!!design.parcelings?.length && (
        <div className="hint">
          CB-SEM also on parcels (means of items):{' '}
          {design.parcelings.map((p) => p.label).join('; ')}.{' '}
          <button
            type="button"
            className="btn sm ghost"
            disabled={disabled}
            onClick={() => set({ parcelings: undefined })}
          >
            Items only
          </button>
        </div>
      )}
      {design.population.constructs.some((c) => c.type === 'composite') && (
        <label
          className="check"
          title="PLS and PLSc estimate the composites of the population as common factors (mode A, and PLSc corrects them for attenuation), as Sarstedt et al. (2016) did; CB-SEM always estimates common factors."
        >
          <input
            type="checkbox"
            checked={design.factorModel === true}
            onChange={(ev) => set({ factorModel: ev.target.checked ? true : undefined })}
          />
          Estimate every construct as a common factor
        </label>
      )}
      <div className="row2">
        <div className="field">
          <label>Bootstrap / rep (PLS)</label>
          <Num
            value={design.bootSamples}
            step={50}
            min={0}
            max={10000}
            width={90}
            onChange={(v) => set({ bootSamples: Math.round(v) })}
          />
        </div>
        <div className="field">
          <label>MC draws (CB indirect)</label>
          <Num
            value={design.mcDraws}
            step={500}
            min={0}
            max={1000000}
            width={90}
            onChange={(v) => set({ mcDraws: Math.round(v) })}
          />
        </div>
      </div>
      {design.bootSamples > 0 && design.estimators.some((e) => e.method === 'pls') && (
        <InferenceFields design={design} set={set} />
      )}
      <div className="field">
        <label>Indicator distribution</label>
        <div className="segmented">
          <button
            className={!(design.population.skew || design.population.kurtosis) ? 'on' : ''}
            onClick={() => setPop((p) => ({ ...p, skew: 0, kurtosis: 0 }))}
          >
            Normal
          </button>
          <button
            className={design.population.skew || design.population.kurtosis ? 'on' : ''}
            onClick={() => setPop((p) => ({ ...p, skew: p.skew || 1, kurtosis: p.kurtosis || 3 }))}
          >
            Non-normal
          </button>
        </div>
      </div>
      {design.population.skew || design.population.kurtosis ? (
        <div className="row2">
          <div className="field">
            <label>Skewness</label>
            <Num
              value={design.population.skew ?? 0}
              step={0.25}
              min={-5}
              max={5}
              width={90}
              onChange={(v) => setPop((p) => ({ ...p, skew: v }))}
            />
          </div>
          <div className="field">
            <label>Excess kurtosis</label>
            <Num
              value={design.population.kurtosis ?? 0}
              step={0.5}
              min={-1.2}
              max={60}
              width={90}
              onChange={(v) => setPop((p) => ({ ...p, kurtosis: v }))}
            />
          </div>
        </div>
      ) : null}
      {design.population.skew || design.population.kurtosis ? (
        <div className="field">
          <label id="mc-nonnormal">Generated by</label>
          <div className="segmented" role="radiogroup" aria-labelledby="mc-nonnormal">
            <button
              role="radio"
              aria-checked={design.population.nonnormal !== 'fleishman'}
              className={design.population.nonnormal !== 'fleishman' ? 'on' : ''}
              onClick={() => setPop((p) => ({ ...p, nonnormal: undefined }))}
            >
              Vale–Maurelli
            </button>
            <button
              role="radio"
              aria-checked={design.population.nonnormal === 'fleishman'}
              className={design.population.nonnormal === 'fleishman' ? 'on' : ''}
              onClick={() => setPop((p) => ({ ...p, nonnormal: 'fleishman' }))}
            >
              Fleishman per indicator
            </button>
          </div>
          <div className="hint">
            {design.population.nonnormal === 'fleishman'
              ? 'Fleishman’s polynomial applied to each indicator of normal data, as Goodhue et al. (2012) did: the correlations come out lower than the population’s.'
              : 'Keeps the population’s correlations (lavaan::simulateData does the same).'}
          </div>
        </div>
      ) : null}
      <OrdinalFields design={design} set={set} />
      <MissingFields design={design} set={set} />
      <div className="field">
        <label>Random seed</label>
        <Num
          value={design.seed}
          step={1}
          min={0}
          max={2 ** 31}
          width={110}
          onChange={(v) => set({ seed: Math.round(v) })}
        />
      </div>
      <div className="hint" style={{ marginBottom: 10 }}>
        CB-SEM analyses every construct as a common factor, so composite populations show its
        misspecification bias. Non-normal data use the Vale–Maurelli method (Fleishman polynomials,
        population correlations preserved); compare ML with MLM/MLMV/MLR via the model χ² test. PLS
        with 0 bootstrap samples reports bias and RMSE only.
        <McDuration design={design} engine={engine} />
      </div>
    </fieldset>
  );
}

const workUnitsOf = (d: McDesign) =>
  d.replications *
  d.sampleSizes.length *
  estimatorRuns(d).reduce((s, e) => s + (e.method === 'pls' ? Math.max(1, d.bootSamples) : 1), 0);

/**
 * Milliseconds per model estimation, as measured on the Rönkkö & Evermann card (N = 100, two constructs):
 * cSEM refits each bootstrap sample (pls_boot) in about 3 to 6 ms in desktop R, the built-in engine in about
 * 0.1 to 0.2 ms; R in the browser (webR) is about three times slower than desktop R.
 */
const MS_PER_FIT = {
  builtin: { pls: 0.15, regression: 0.3, cb: 2 },
  desktop: { pls: 4.5, regression: 15, cb: 50 },
  browser: { pls: 13.5, regression: 45, cb: 150 },
};

/**
 * Roughly how long a simulation takes, in seconds: every estimation (each PLS bootstrap sample one) at its
 * typical speed, spread over the parallel sessions (R) or cores (built-in engine).
 */
/** Pairs of common factors with two or more indicators: the pairs CB-SEM's χ²(1) refits for. */
const factorPairs = (d: McDesign) => {
  const k = d.population.constructs.filter(
    (c) => c.type !== 'composite' && c.indicators.length >= 2,
  ).length;
  return (k * (k - 1)) / 2;
};

export function mcSeconds(
  d: McDesign,
  where: 'builtin' | 'desktop' | 'browser',
  parallel: number,
): number {
  const ms = MS_PER_FIT[where];
  const perReplication = estimatorRuns(d).reduce((s, e) => {
    if (e.method === 'pls') return s + ms.pls * (d.bootSamples > 0 ? d.bootSamples + 1 : 1);
    // (CB measurement checks: χ²(1) refits the model once per pair of factors in R)
    if (e.method === 'cb' && d.cbChecks && where !== 'builtin')
      return s + ms.cb * (1 + factorPairs(d));
    return s + ms[e.method];
  }, 0);
  return (d.replications * d.sampleSizes.length * perReplication) / 1000 / Math.max(1, parallel);
}

/** A duration for the hint: seconds, minutes, or hours and minutes. */
export function roughDuration(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  const h = Math.floor(seconds / 3600);
  return `${h} h ${Math.round((seconds - h * 3600) / 60)} min`;
}

/**
 * Whether only the R engine runs the design: lavaan's WLSMV, categories analysed as ordinal, std.lv, cSEM's GSCA,
 * latent interactions, cross-loadings CB-SEM estimates, parcels.
 */
export const needsR = (d: McDesign) =>
  !!d.population.interactions?.length ||
  (!!d.population.crossLoadings?.some((x) => x.estimated) &&
    d.estimators.some((e) => e.method === 'cb')) ||
  !!d.groups ||
  d.stdLv === true ||
  !!d.parcelings?.length ||
  d.estimators.some(
    (e) =>
      (e.method === 'cb' && (e.estimator === 'WLSMV' || e.ordinal === true)) ||
      (e.method === 'pls' && e.approach === 'GSCA'),
  );

/** Why a two-group design cannot run as it is (null: it can). */
export function groupsError(d: McDesign): string | null {
  if (!d.groups) return null;
  if (d.estimators.some((e) => e.method === 'regression'))
    return 'Two groups are compared by PLS and CB-SEM: remove the regression estimators.';
  if (d.population.interactions?.length)
    return 'Two groups cannot be combined with latent interactions.';
  if (d.ordinal || (d.missing && d.missing.rate > 0))
    return 'Two groups are drawn with continuous, complete data: turn off ordinal indicators and missing values.';
  const pls = d.estimators.some((e) => e.method === 'pls');
  if (pls && d.bootSamples < 2)
    return 'Two groups: PLS compares the groups by bootstrap standard errors; set bootstrap samples.';
  if (pls && d.inference?.interval === 'bca')
    return 'Two groups: PLS compares the groups by the pooled-SE t test, not a BCa interval.';
  return null;
}

/** Why a design's estimators cannot take its latent interactions (null: they can). */
export function interactionError(d: McDesign): string | null {
  if (!d.population.interactions?.length) return null;
  const bad = d.estimators.filter(
    (e) =>
      e.method === 'cb' ||
      (e.method === 'pls' && (e.consistent || e.approach !== undefined)) ||
      (e.method === 'regression' && e.dr),
  );
  return bad.length
    ? `Latent interactions are estimated by PLS (product indicators) and regression on sum scores only: remove ${bad.map((e) => e.id).join(', ')}.`
    : null;
}

/**
 * Where R runs and how long it takes, and when the built-in engine would be much quicker (a long R run with
 * the bootstrap), the offer to switch: the same estimators, validated against the R packages.
 */
export function McDuration({ design, engine }: { design: McDesign; engine: 'r' | 'builtin' }) {
  const backend = useCompute((s) => s.backend);
  const browserSessions = useCompute((s) => s.workers);
  const { state, info } = useHelper();
  const cores = workerCount();
  const builtin = mcSeconds(design, 'builtin', cores);
  if (engine === 'builtin')
    return (
      <>
        {' '}
        About {workUnitsOf(design).toLocaleString()} model estimations on {cores} cores (built-in
        engine): roughly {roughDuration(builtin)}.
      </>
    );
  const desktop = backend === 'helper' && state === 'ready' && info !== null;
  const sessions = desktop ? info.workers : browserSessions;
  const r = mcSeconds(design, desktop ? 'desktop' : 'browser', sessions);
  // (not for estimators only R has)
  const offer = r > 60 && builtin * 5 < r && !needsR(design);
  return (
    <>
      {' '}
      Data: lavaan::simulateData; estimation: cSEM (PLS) and lavaan (CB-SEM) in{' '}
      {desktop ? 'desktop R through the helper' : 'R in this browser'}, {sessions}{' '}
      {sessions === 1 ? 'session' : 'sessions'} at once: about{' '}
      {workUnitsOf(design).toLocaleString()} model estimations, roughly {roughDuration(r)}.
      {offer && (
        <>
          {' '}
          The built-in engine runs the same estimators (validated against these packages) in roughly{' '}
          {roughDuration(builtin)}.{' '}
          <button
            type="button"
            className="btn sm"
            onClick={() => useStore.getState().setSettings({ engine: 'builtin' })}
          >
            Use the built-in engine
          </button>
        </>
      )}
    </>
  );
}

/** The true value's line (a solid dark line, as simulation figures draw it). */
const TRUTH_COLOR = '#374151';

/**
 * The distribution of the estimates at one sample size: a kernel density per estimator (or its share of
 * replications per bin), in its colour and line type, the true value as a solid line. A null effect estimated by PLS shows here as two humps
 * around 0 (Rönkkö & Evermann 2013) where a mean and SD show nothing unusual.
 */
function DistributionChart({
  rows,
  param,
  n,
  estimators,
  shape,
}: {
  rows: McSummaryRow[];
  param: McParam;
  n: number;
  estimators: string[];
  /** Density (a smooth kernel estimate, as published simulation figures draw it) or the histogram's bins. */
  shape: 'density' | 'histogram';
}) {
  const W = 460;
  const series = estimators
    .map((e, k) => ({
      e,
      k,
      row: rows.find((r) => r.param.key === param.key && r.n === n && r.estimator === e),
    }))
    .filter(
      (x): x is { e: string; k: number; row: McSummaryRow & { hist: McHistogram } } =>
        !!x.row?.hist,
    );
  if (!series.length) return null;
  const truth = param.kind !== 'fit';
  // Each estimator's curve in its colour and line type, and the solid line at the true value (fit indices have none).
  const legend: LegendItem[] = [
    ...series.map(({ e, k }) => ({ label: e, color: seriesColor(k), dash: seriesDash(k).svg })),
    ...(truth ? [{ label: 'True value', color: TRUTH_COLOR }] : []),
  ];
  const legendH = legendHeight(legend, W - 54 - 12);
  const H = 250 + legendH;
  const pad = { l: 54, r: 14, t: 12 + legendH, b: 40 };
  const hist = series[0].row.hist;
  const bins = hist.counts.length;
  const smooth = shape === 'density' && series.every(({ row }) => row.hist.density);
  // (the density reaches past the histogram's range, as R's density() does, so its curves come down to 0)
  const lo = smooth ? (hist.densityLo ?? hist.lo) : hist.lo;
  const hi = smooth ? (hist.densityHi ?? hist.hi) : hist.hi;
  const share = (row: McSummaryRow & { hist: McHistogram }, b: number) =>
    row.reps ? row.hist.counts[b] / row.reps : 0;
  const peak = smooth
    ? Math.max(1e-9, ...series.flatMap(({ row }) => row.hist.density!))
    : Math.max(0.01, ...series.flatMap(({ row }) => row.hist.counts.map((_, b) => share(row, b))));
  const xTicks = niceTicks(lo, hi);
  // (the top at the round value just above the highest point)
  const yStep = niceTicks(0, peak, 4)[1] ?? peak;
  const top = Math.ceil(peak / yStep - 1e-9) * yStep;
  const yTicks = niceTicks(0, top, 4);
  const points = hist.density?.length ?? 0;
  const at = (i: number) => lo + ((hi - lo) * i) / Math.max(1, points - 1);
  const x0 = pad.l;
  const x1 = W - pad.r;
  const y0 = H - pad.b;
  const sx = (v: number) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
  const sy = (v: number) => pad.t + (1 - v / top) * (y0 - pad.t);
  const edge = (b: number) => hist.lo + ((hist.hi - hist.lo) * b) / bins;
  const outline = (row: McSummaryRow & { hist: McHistogram }) => {
    let d = `M ${sx(hist.lo)} ${sy(0)}`;
    for (let b = 0; b < bins; b++) d += ` V ${sy(share(row, b))} H ${sx(edge(b + 1))}`;
    return `${d} V ${sy(0)}`;
  };
  const curve = (row: McSummaryRow & { hist: McHistogram }) =>
    row.hist.density!.map((y, i) => `${i ? 'L' : 'M'} ${sx(at(i))} ${sy(y)}`).join(' ');
  const outside = smooth ? [] : series.filter(({ row }) => row.hist.below + row.hist.above > 0);
  return (
    <ChartFrame
      id="mc:distribution"
      name="simulation-distribution"
      width={W}
      height={H}
      defaults={{ x: 'Estimate', y: smooth ? 'Density' : 'Share of replications' }}
      caption={
        outside.length > 0 && (
          <figcaption className="hint">
            Outside the range shown:{' '}
            {outside.map(({ e, row }) => `${e} ${row.hist.below + row.hist.above}`).join(', ')}.
          </figcaption>
        )
      }
      figure={(labels) => ({
        title: `Distribution of the estimates at N = ${n}`,
        x: { title: labels.x, limits: [lo, hi] },
        y: { title: labels.y, limits: [0, top], percent: !smooth },
        width: W,
        height: H - legendH,
        layers: [
          // (the density at its points, or each bin's share as a step outline like the chart's)
          ...series.map(({ e, k, row }) => ({
            geom: smooth ? ('line' as const) : ('step' as const),
            series: e,
            color: seriesColor(k),
            linetype: seriesDash(k).ggplot,
            x: smooth
              ? row.hist.density!.map((_, i) => at(i))
              : Array.from({ length: bins + 1 }, (_, b) => edge(b)),
            y: smooth
              ? row.hist.density!
              : Array.from({ length: bins + 1 }, (_, b) => share(row, Math.min(b, bins - 1))),
          })),
          ...(truth
            ? [
                {
                  geom: 'vline' as const,
                  series: 'True value',
                  color: TRUTH_COLOR,
                  x: [param.value],
                },
              ]
            : []),
        ],
      })}
    >
      {(labels) => (
        <svg
          className="mc-chart"
          width={W}
          height={H}
          role="img"
          aria-label={`Distribution of the estimates at N = ${n}`}
        >
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <PlotPanel x={x0} y={pad.t} width={x1 - x0} height={y0 - pad.t} />
          {yTicks.map((v) => (
            <g key={`y${v}`}>
              <line className="grid-line" x1={x0} x2={x1} y1={sy(v)} y2={sy(v)} />
              <line className="tick-mark" x1={x0 - 4} x2={x0} y1={sy(v)} y2={sy(v)} />
              <text x={x0 - 7} y={sy(v) + 4} textAnchor="end">
                {smooth
                  ? tickLabel(v, yTicks)
                  : `${tickLabel(
                      v * 100,
                      yTicks.map((t) => t * 100),
                    )}%`}
              </text>
            </g>
          ))}
          {xTicks.map((v) => (
            <g key={`x${v}`}>
              <line className="tick-mark" x1={sx(v)} x2={sx(v)} y1={y0} y2={y0 + 4} />
              <text x={sx(v)} y={y0 + 17} textAnchor="middle">
                {tickLabel(v, xTicks)}
              </text>
            </g>
          ))}
          <text x={x0 + (x1 - x0) / 2} y={H - 4} textAnchor="middle" className="axis-title">
            {labels.x}
          </text>
          <text
            transform={`translate(11 ${pad.t + (y0 - pad.t) / 2}) rotate(-90)`}
            textAnchor="middle"
            className="axis-title"
          >
            {labels.y}
          </text>
          {truth && (
            <line
              className="truth-line"
              stroke={TRUTH_COLOR}
              x1={sx(param.value)}
              x2={sx(param.value)}
              y1={pad.t}
              y2={y0}
            />
          )}
          {series.map(({ e, k, row }) => (
            <path
              key={e}
              d={smooth ? curve(row) : outline(row)}
              stroke={seriesColor(k)}
              strokeWidth={1.75}
              strokeDasharray={seriesDash(k).svg || undefined}
              fill="none"
            />
          ))}
          {/* Hover (density): every estimator's density at the nearest point. */}
          {smooth &&
            Array.from({ length: points }, (_, i) => (
              <rect
                key={i}
                className="mc-hit"
                x={sx(at(Math.max(0, i - 0.5)))}
                y={pad.t}
                width={sx(at(Math.min(points - 1, i + 0.5))) - sx(at(Math.max(0, i - 0.5)))}
                height={y0 - pad.t}
              >
                <title>
                  {`${fmt(at(i))}\n` +
                    series
                      .map(({ e, row }) => `${e}: density ${fmt(row.hist.density![i])}`)
                      .join('\n')}
                </title>
              </rect>
            ))}
          {/* Hover (histogram): each bin's range and every estimator's share in it. */}
          {!smooth &&
            hist.counts.map((_, b) => (
              <rect
                key={b}
                className="mc-hit"
                x={sx(edge(b))}
                y={pad.t}
                width={sx(edge(b + 1)) - sx(edge(b))}
                height={y0 - pad.t}
              >
                <title>
                  {`${fmt(edge(b))} to ${fmt(edge(b + 1))}\n` +
                    series
                      .map(({ e, row }) => `${e}: ${(share(row, b) * 100).toFixed(1)}%`)
                      .join('\n')}
                </title>
              </rect>
            ))}
        </svg>
      )}
    </ChartFrame>
  );
}

export function McView({ rows: all, design }: { rows: McSummaryRow[]; design: McDesign }) {
  // (a plan's joint power is shown by its own view, samplePlan.tsx)
  const rows = all.filter((r) => r.param.kind !== 'joint');
  const [paramKey, setParamKey] = useState('');
  const [metric, setMetric] = useState<'rejection' | 'relBias' | 'coverage'>('rejection');
  const params = [...new Map(rows.map((r) => [r.param.key, r.param])).values()];
  const activeParam = params.find((p) => p.key === paramKey) ?? params[0];
  // (bootstrap estimators only; absent from results computed before the column existed)
  const showSeRatio = rows.some((r) => r.param.key === activeParam?.key && r.seRatio !== undefined);
  // (only when some replication's bootstrap kept fewer than THIN_BOOT admissible draws)
  const showThin = rows.some((r) => r.param.key === activeParam?.key && (r.thinBoot ?? 0) > 0);
  const ns = [...new Set(rows.map((r) => r.n))].sort((a, b) => a - b);
  const [distN, setDistN] = useState<number | null>(null);
  const [shape, setShape] = useState<'density' | 'histogram'>('density');
  const shownN = distN !== null && ns.includes(distN) ? distN : ns[0];
  return (
    <div className="tables">
      {!rows ? (
        <div className="empty-results">Run the simulation to see power curves and bias.</div>
      ) : (
        activeParam && (
          <>
            <div className="ipma-controls mc-row">
              <label>
                Parameter
                <select
                  className="select"
                  value={activeParam.key}
                  onChange={(e) => setParamKey(e.target.value)}
                >
                  {params.map((p) => (
                    <option key={p.key} value={p.key}>
                      {paramOption(p)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mc-charts">
              {ns.length > 1 && (
                <div className="mc-chart-col">
                  <div className="mc-chart-head">
                    <span className="mc-subtitle">By sample size</span>
                    <div className="segmented compact">
                      <button
                        className={metric === 'rejection' ? 'on' : ''}
                        onClick={() => setMetric('rejection')}
                      >
                        {Math.abs(activeParam.value) < 1e-12 ? 'Type I' : 'Power'}
                      </button>
                      <button
                        className={metric === 'relBias' ? 'on' : ''}
                        onClick={() => setMetric('relBias')}
                        disabled={Math.abs(activeParam.value) < 1e-12}
                      >
                        Rel. bias
                      </button>
                      <button
                        className={metric === 'coverage' ? 'on' : ''}
                        onClick={() => setMetric('coverage')}
                      >
                        Coverage
                      </button>
                    </div>
                  </div>
                  <PowerChart
                    rows={rows}
                    paramKey={activeParam.key}
                    estimators={estimatorRuns(design).map((e) => e.id)}
                    metric={metric}
                    alpha={design.alpha}
                  />
                </div>
              )}
              {rows.some((r) => r.hist) && (
                <div className="mc-chart-col">
                  <div className="mc-chart-head">
                    <span className="mc-subtitle">Distribution of the estimates</span>
                    {ns.length > 1 && (
                      <label>
                        N
                        <select
                          className="select"
                          value={shownN}
                          onChange={(e) => setDistN(Number(e.target.value))}
                        >
                          {ns.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {rows.every((r) => !r.hist || r.hist.density) && (
                      <div
                        className="segmented compact"
                        role="radiogroup"
                        aria-label="Shape of the distribution"
                      >
                        {(['density', 'histogram'] as const).map((k) => (
                          <button
                            key={k}
                            role="radio"
                            aria-checked={shape === k}
                            className={shape === k ? 'on' : ''}
                            onClick={() => setShape(k)}
                          >
                            {k === 'density' ? 'Density' : 'Histogram'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <DistributionChart
                    rows={rows}
                    param={activeParam}
                    n={shownN}
                    estimators={estimatorRuns(design).map((e) => e.id)}
                    shape={shape}
                  />
                </div>
              )}
            </div>
            <Table
              title={paramTitle(activeParam)}
              file="simulation"
              columns={[
                'Estimator',
                'N',
                'Reps',
                'Mean',
                'Bias',
                'Rel. bias',
                'SD',
                'RMSE',
                'Coverage',
                'CI width',
                ...(showSeRatio ? ['Boot SE / SD'] : []),
                ...(showThin ? ['Thin bootstrap'] : []),
                activeParam.kind === 'validity'
                  ? 'Fails cutoff'
                  : Math.abs(activeParam.value) < 1e-12
                    ? 'Type I'
                    : 'Power',
                'Inadmissible',
              ]}
              rows={rows
                .filter((r) => r.param.key === activeParam.key)
                .map(
                  (r): Row => [
                    c(r.estimator),
                    c(String(r.n)),
                    c(`${r.reps}${r.failed ? ` (−${r.failed})` : ''}`),
                    c(r.mean),
                    c(r.bias),
                    c(
                      r.relBias === null ? null : `${(r.relBias * 100).toFixed(1)}%`,
                      r.relBias !== null && Math.abs(r.relBias) > 0.1 ? 'bad' : '',
                    ),
                    c(r.sd),
                    c(r.rmse),
                    c(
                      r.coverage,
                      r.coverage !== null && (r.coverage < 0.9 || r.coverage > 0.98) ? 'warn' : '',
                    ),
                    c(r.width),
                    ...(showSeRatio
                      ? [
                          c(
                            r.seRatio ?? null,
                            r.seRatio !== undefined && Math.abs(r.seRatio - 1) > 0.1 ? 'warn' : '',
                          ),
                        ]
                      : []),
                    ...(showThin
                      ? [
                          c(
                            r.thinBoot === undefined
                              ? null
                              : `${Math.round(r.thinBoot * 100)}% (${Math.round(r.keptMedian!)})`,
                            (r.thinBoot ?? 0) > 0.05 ? 'warn' : '',
                          ),
                        ]
                      : []),
                    c(
                      r.rejection,
                      r.rejection !== null &&
                        Math.abs(activeParam.value) > 1e-12 &&
                        r.rejection >= 0.8
                        ? 'good'
                        : '',
                    ),
                    c(
                      r.reps ? `${((r.improper / r.reps) * 100).toFixed(1)}%` : null,
                      r.improper > 0 ? 'warn' : '',
                    ),
                  ],
                )}
              note={
                activeParam.kind === 'validity' ? (
                  <>
                    A measurement check of PLS reports in every replication, against the same check
                    of the population ({fmt(activeParam.value)}): ρc and AVE from the loadings, the
                    Fornell–Larcker margin √AVE − the largest correlation with another construct,
                    HTMT from the indicator correlations, GoF = √(mean AVE · mean R²). Fails cutoff:
                    share of replications failing {MC_VALIDITY_RULES[activeParam.rule!].label}{' '}
                    {MC_VALIDITY_RULES[activeParam.rule!].poorBelow ? '<' : '>'}{' '}
                    {MC_VALIDITY_RULES[activeParam.rule!].cutoff}. With a misspecified population it
                    is the share of replications in which the check would notice; Rönkkö &amp;
                    Evermann (2013) found these checks rarely do. PLS loadings overstate factor
                    loadings, so ρc and AVE run above the population&apos;s.
                  </>
                ) : activeParam.kind === 'reliability' ? (
                  <>
                    Reliability of the composite: the squared correlation of the weighted sum of the
                    indicators with the construct, from each replication&apos;s weights and the
                    population (Rönkkö &amp; Evermann 2013). Bias is against ideal weights, the most
                    any weights give ({fmt(activeParam.value)}); unit weights (sum scores) give{' '}
                    {fmt(activeParam.unit ?? NaN)}. Weights estimated from a sample capitalise on
                    chance, so PLS reliabilities fall below the ideal and may fall below the sum
                    score&apos;s.
                  </>
                ) : activeParam.kind === 'fit' && fitIndexOf(activeParam) ? (
                  activeParam.value ? (
                    <>
                      Mean: average {fitIndexOf(activeParam)!.label}. Power: share of replications
                      whose {fitIndexOf(activeParam)!.label} misses its cutoff (poor fit if{' '}
                      {poorFitRule(fitIndexOf(activeParam)!)}; {fitSource(activeParam)}), detecting
                      that the estimated model leaves out what the population has (cross-loadings,
                      error correlations or paths). Robust estimators use the robust index.
                    </>
                  ) : (
                    <>
                      Mean: average {fitIndexOf(activeParam)!.label}. Type I: share of replications
                      whose {fitIndexOf(activeParam)!.label} misses its cutoff (poor fit if{' '}
                      {poorFitRule(fitIndexOf(activeParam)!)}; {fitSource(activeParam)}) although
                      the model is correct. Robust estimators use the robust index. Cutoffs that
                      reject correct models often at your sample size are too strict for this model.
                    </>
                  )
                ) : activeParam.kind === 'fit' ? (
                  activeParam.value ? (
                    <>
                      Mean: average (scaled) χ². Power: share of replications rejecting the
                      misspecified model at α = {design.alpha}. Robust estimators use their scaled
                      statistic.
                    </>
                  ) : (
                    <>
                      Mean: average (scaled) χ². Type I: share of replications rejecting the correct
                      model at α = {design.alpha}; it should be close to α. Robust estimators use
                      their scaled statistic.
                    </>
                  )
                ) : (
                  <>
                    Bias and RMSE against the true standardised value. Coverage: share of{' '}
                    {Math.round((1 - design.alpha) * 100)}% intervals containing the true value
                    (PLS: {inferenceNote(design.inference ?? DEFAULT_INFERENCE)}; CB: Wald for
                    paths, Monte Carlo for indirect effects). Power: share of replications rejecting
                    H₀ at α = {design.alpha}; 0.80 is the usual target. CI width: mean width of the
                    intervals, standardised (CB-SEM: the marker-metric width rescaled by the
                    population loadings), for planning a sample size by precision.
                    {showSeRatio &&
                      ' Boot SE / SD: the mean bootstrap SE over the SD of the estimates across replications; near 1 the bootstrap gets the sampling variability right, above 1 its intervals are too wide and its tests conservative (PLS at small n: the weights, re-estimated in every bootstrap sample, vary more than between samples).'}{' '}
                    {showThin &&
                      ` Thin bootstrap: share of replications whose bootstrap kept fewer than ${THIN_BOOT} admissible draws (in brackets, the median number kept); intervals and tests resting on so few draws mean little, so read the coverage and rejection rates of those rows with care.`}{' '}
                    Inadmissible: share of solutions that are not possible ones (CB-SEM: negative
                    variances or correlations beyond ±1; PLSc: reliabilities or correlations beyond
                    1); they stay in the summary. Failed replications (non-convergence) are excluded
                    and counted.
                  </>
                )
              }
            />
            <TestsTable rows={rows} param={activeParam} alpha={design.alpha} />
          </>
        )
      )}
    </div>
  );
}

/**
 * Rejection rate of every bootstrap test from the same draws (PLS with bootstrap samples): the comparison
 * of Rönkkö, McIntosh & Antonakis (2015, table 2) — at a true value of 0, the false-positive rate.
 */
function TestsTable({
  rows,
  param,
  alpha,
}: {
  rows: McSummaryRow[];
  param: McParam;
  alpha: number;
}) {
  const shown = rows.filter((r) => r.param.key === param.key && r.tests);
  if (!shown.length) return null;
  const isNull = Math.abs(param.value) < 1e-12;
  return (
    <Table
      title={isNull ? 'Type I error by test' : 'Power by test'}
      file="simulation-tests"
      columns={['Estimator', 'N', ...MC_TESTS.map((t) => MC_TEST_LABELS[t])]}
      rows={shown.map(
        (r): Row => [
          c(r.estimator),
          c(String(r.n)),
          ...MC_TESTS.map((t) => {
            const v = r.tests?.[t];
            const off = isNull && v !== undefined && v > 2 * alpha;
            return c(v ?? null, off ? 'bad' : '');
          }),
        ],
      )}
      note={
        <>
          Share of replications rejecting H₀: θ = 0 at α = {alpha}, every test from the same
          bootstrap draws (after the sign-change correction). t: estimate / bootstrap SE on n − 1
          df. Interval tests reject when the interval excludes 0.{' '}
          {isNull ? 'The true value is 0, so these are false positives; above 2α is marked.' : ''}{' '}
          BCa needs the jackknife: it is computed only when BCa is the chosen interval.
        </>
      }
    />
  );
}

function populationError(d: McDesign): string | null {
  try {
    buildPopulation(d.population);
    if (d.groups) buildPopulation(withPathValues(d.population, d.groups.paths));
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

export const mcAnalysis: AnalysisType<McDesign, McSummaryRow[]> = {
  id: 'mc',
  title: 'Monte Carlo simulation',
  sub: 'power, sample size, estimators: from a population built on the model',
  group: 'PLS-SEM model',
  engineChoice: true,
  defaults: (ctx) =>
    defaultDesign(populationFromModel(ctx.model ?? emptyModel(), ctx.pls, ctx.cb ?? null)),
  parseOptions: (raw) => parseDesign(raw),
  Options: McOptionsForm,
  View: ({ result, options }) => <McView rows={result} design={options} />,
  blocked: (d, ctx) => {
    if (ctx.settings.method === 'process')
      return 'Monte Carlo simulation is for PLS-SEM and CB-SEM models.';
    if (!d.population.constructs.length)
      return 'Build a model first (Model tab), then press Reset to defaults: the population uses its constructs, indicators and paths.';
    if (!d.estimators.length) return 'Choose at least one estimator.';
    const wlsmv = d.estimators.some((e) => e.method === 'cb' && e.estimator === 'WLSMV');
    if (wlsmv && ctx.settings.engine !== 'r')
      return 'WLSMV is estimated by lavaan: choose the R engine.';
    const interaction = interactionError(d) ?? groupsError(d) ?? parcelingError(d);
    if (interaction) return interaction;
    if (d.parcelings?.length && ctx.settings.engine !== 'r')
      return 'Parcels are estimated by lavaan: choose the R engine.';
    if (d.groups && ctx.settings.engine !== 'r')
      return 'Two groups are compared by cSEM and lavaan: choose the R engine.';
    if (d.population.interactions?.length && ctx.settings.engine !== 'r')
      return 'Latent interactions are estimated by cSEM: choose the R engine.';
    const ordinalOnly = d.estimators.filter((e) => e.method === 'cb' && e.ordinal === true);
    if (ordinalOnly.length && !d.ordinal)
      return `${ordinalOnly.map((e) => e.id).join(' and ')} analyse${ordinalOnly.length === 1 ? 's' : ''} ordinal categories: set the indicator scale to Ordinal or choose another estimator.`;
    if (ordinalOnly.length && ctx.settings.engine !== 'r')
      return 'Categories analysed as ordinal (polychoric correlations) are estimated by lavaan: choose the R engine.';
    if (
      d.population.crossLoadings?.some((x) => x.estimated) &&
      d.estimators.some((e) => e.method === 'cb') &&
      ctx.settings.engine !== 'r'
    )
      return 'Estimated cross-loadings are fitted by lavaan: choose the R engine.';
    if (d.stdLv && ctx.settings.engine !== 'r')
      return 'Factor variances fixed at 1 (std.lv) are estimated by lavaan: choose the R engine.';
    if (needsR(d) && ctx.settings.engine !== 'r')
      return 'GSCA is estimated by cSEM: choose the R engine.';
    if (d.missing && d.missing.rate > 0 && d.missing.mechanism === 'wave-missing') {
      const most = waveMaxSkip(waveBlocks(d.population));
      if (most === 0)
        return 'The wave-missing design needs at least four constructs, one per wave: the first measured on every case, and every pair of waves measured together on some cases.';
      if ((d.missing.skip ?? 1) > most)
        return `With ${most + 3} waves a case can miss at most ${most} of them, so that every pair of waves is measured together on some cases: lower the waves each case misses.`;
      // (every case misses a wave: casewise deletion leaves no cases)
      if (d.missing.cb === 'casewise' && d.estimators.some((e) => e.method === 'cb'))
        return 'In the wave-missing design every case misses a wave, so casewise deletion leaves no cases: choose FIML for CB-SEM.';
      if (d.missing.pls === 'casewise' && d.estimators.some((e) => e.method !== 'cb'))
        return 'In the wave-missing design every case misses a wave, so casewise deletion leaves no cases: choose mean replacement for PLS-SEM.';
    }
    // (continuous indicators too: lavaan refuses missing = "ml" with WLSMV whatever the data)
    if (wlsmv && d.missing && d.missing.rate > 0 && d.missing.cb === 'fiml')
      return 'lavaan has no FIML for WLSMV: choose casewise deletion for CB-SEM.';
    if (
      d.missing &&
      d.missing.rate > 0 &&
      d.missing.cb === 'fiml' &&
      ctx.settings.engine !== 'r' &&
      d.estimators.some((e) => e.method === 'cb')
    )
      return 'FIML is estimated by lavaan: choose the R engine, or casewise deletion for CB-SEM.';
    // (a measurement model only is fine: PLS then weights every pair of constructs as inner neighbours)
    if (
      !d.population.paths.length &&
      d.population.constructs.length < 2 &&
      d.estimators.some((e) => e.method !== 'cb')
    )
      return 'PLS-SEM needs at least two constructs; for a single factor, use the CB-SEM estimators.';
    return populationError(d);
  },
  // The study depends on its design (the options) and the engine only, not on the data.
  fingerprint: (_d, ctx) => fingerprint(['mc', ctx.settings.engine]),
  run: async (d, ctx, progress) =>
    (await import('../runner')).simulate(d, ctx.settings.engine, (done, total) =>
      progress(done, total),
    ),
  cancel: cancelSimulation,
  script: async (d) => (await import('../rengine/mc')).mcScriptR(d),
  summary: (d) =>
    `${d.estimators.map((e) => e.id).join(', ') || 'no estimator'} · N = ${d.sampleSizes.join(', ')} · ${d.replications} replications`,
};
