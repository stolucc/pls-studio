// Difference-in-differences card: a treated group before and after (two-way
// fixed effects, fixest) or staggered adoption (did), with an event-study chart.

import { ChartFrame } from '../components/ChartFrame';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table } from '../components/results/Table';
import { pnorm } from '../engine/stats';
import { fmt, fmtP, pIs } from '../format';
import type { DidInput, DidResult } from '../rengine/did';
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
import { PlotPanel } from '../figure/panel';

export interface DidOptions {
  design: DidInput['design'];
  outcome: string;
  unit: string;
  time: string;
  treated: string;
  post: string;
  firstPeriod: number | null;
  covariates: string[];
  control: DidInput['control'];
  eventStudy: boolean;
  /** Staggered adoption only (Callaway & Sant’Anna 2021): see DidInput. */
  estMethod: NonNullable<DidInput['estMethod']>;
  basePeriod: NonNullable<DidInput['basePeriod']>;
  anticipation: number;
  byGroup: boolean;
  byCalendar: boolean;
  balanceE: number | null;
  twfeCompare: boolean;
}
type Result = DidResult & { input: DidInput };

function DidOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<DidOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length)
    return (
      <div className="empty-results">Import panel data first (one row per unit and period).</div>
    );
  const taken = [o.outcome, o.unit, o.time, o.treated, o.post];
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Design"
        value={o.design}
        onChange={(design) => set({ ...o, design })}
        options={
          [
            ['twfe', 'Treated group, before and after'],
            ['staggered', 'Staggered adoption'],
          ] as const
        }
        hint={
          o.design === 'twfe'
            ? 'Two-way fixed effects (unit and period), standard errors clustered by unit (fixest).'
            : 'Callaway & Sant’Anna (2021): group-time effects, free of the forbidden comparisons of two-way fixed effects (did).'
        }
      />
      <ColumnSelect
        id="did-y"
        label="Outcome"
        value={o.outcome}
        columns={columns}
        exclude={taken.filter((x) => x !== o.outcome)}
        onChange={(outcome) => set({ ...o, outcome })}
      />
      <ColumnSelect
        id="did-id"
        label="Unit (person, firm, county…)"
        value={o.unit}
        columns={columns}
        exclude={taken.filter((x) => x !== o.unit)}
        onChange={(unit) => set({ ...o, unit })}
      />
      <ColumnSelect
        id="did-t"
        label="Time (period)"
        value={o.time}
        columns={columns}
        exclude={taken.filter((x) => x !== o.time)}
        onChange={(time) => set({ ...o, time })}
      />
      <ColumnSelect
        id="did-d"
        label={
          o.design === 'twfe' ? 'Treated group (0/1)' : 'First treated period (0 = never treated)'
        }
        value={o.treated}
        columns={columns}
        exclude={taken.filter((x) => x !== o.treated)}
        onChange={(treated) => set({ ...o, treated })}
      />
      {o.design === 'twfe' && (
        <div className="row2">
          <ColumnSelect
            id="did-post"
            label="Post period (0/1)"
            optional="From the first treated period"
            value={o.post}
            columns={columns}
            exclude={taken.filter((x) => x !== o.post)}
            onChange={(post) => set({ ...o, post })}
          />
          <div className="field">
            <label htmlFor="did-first">First treated period</label>
            <input
              id="did-first"
              className="input num"
              type="number"
              value={o.firstPeriod ?? ''}
              placeholder={o.post ? 'for the event study' : 'required'}
              onChange={(e) =>
                set({
                  ...o,
                  firstPeriod: e.target.value.trim() === '' ? null : Number(e.target.value),
                })
              }
            />
          </div>
        </div>
      )}
      {o.design === 'staggered' && (
        <Choice
          label="Control group"
          value={o.control}
          onChange={(control) => set({ ...o, control })}
          options={
            [
              ['nevertreated', 'Never treated'],
              ['notyettreated', 'Not yet treated'],
            ] as const
          }
          hint="Not yet treated uses later-treated units as controls too (more comparisons; assumes no anticipation)."
        />
      )}
      <OrderedPicker
        label="Covariates (optional)"
        columns={columns.filter((n) => !taken.includes(n))}
        value={o.covariates}
        onChange={(covariates) => set({ ...o, covariates })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={o.eventStudy}
          onChange={(e) => set({ ...o, eventStudy: e.target.checked })}
        />{' '}
        Event study (effect by period, with a pre-trend test)
      </label>
      {o.design === 'staggered' && (
        <>
          <Choice
            label="Estimator of each ATT(g, t)"
            value={o.estMethod}
            onChange={(estMethod) => set({ ...o, estMethod })}
            options={
              [
                ['dr', 'Doubly robust'],
                ['ipw', 'Inverse probability weighting'],
                ['reg', 'Outcome regression'],
              ] as const
            }
            hint={
              o.covariates.length
                ? 'How the covariates enter: doubly robust (Sant’Anna & Zhao 2020) is did’s default and Callaway & Sant’Anna’s choice.'
                : 'Matters only with covariates: without them the three give the same effects.'
            }
          />
          <Choice
            label="Base period"
            value={o.basePeriod}
            onChange={(basePeriod) => set({ ...o, basePeriod })}
            options={
              [
                ['varying', 'Varying'],
                ['universal', 'Universal'],
              ] as const
            }
            hint={
              o.basePeriod === 'varying'
                ? 'Each pre-treatment cell against the period just before it (did’s default); post-treatment cells against the last period before treatment.'
                : 'Every cell against the last period before treatment, as a two-way fixed effects event study (the reference period is 0).'
            }
          />
          <div className="field">
            <label htmlFor="did-anticipation">Anticipation (periods)</label>
            <input
              id="did-anticipation"
              className="input num"
              type="number"
              min={0}
              max={100}
              step={1}
              value={o.anticipation}
              onChange={(e) =>
                set({ ...o, anticipation: Math.round(clampNum(e.target.value, 0, 100, 0)) })
              }
            />
            <div className="hint">
              Periods before its first treated period in which a group may already respond (0:
              none); each group’s base period moves back that many periods (Callaway &amp; Sant’Anna
              2021, Assumption 3).
            </div>
          </div>
          <div className="field">
            <span className="label">Also aggregate</span>
            <label className="check">
              <input
                type="checkbox"
                checked={o.byGroup}
                onChange={(e) => set({ ...o, byGroup: e.target.checked })}
              />{' '}
              By group (the period first treated)
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={o.byCalendar}
                onChange={(e) => set({ ...o, byCalendar: e.target.checked })}
              />{' '}
              By calendar period
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={o.twfeCompare}
                onChange={(e) => set({ ...o, twfeCompare: e.target.checked })}
              />{' '}
              Two-way fixed effects, for comparison
            </label>
          </div>
          {o.eventStudy && (
            <div className="field">
              <label htmlFor="did-balance">Balanced event study (optional)</label>
              <input
                id="did-balance"
                className="input num"
                type="number"
                min={0}
                step={1}
                value={o.balanceE ?? ''}
                placeholder="periods after treatment"
                onChange={(e) =>
                  set({
                    ...o,
                    balanceE:
                      e.target.value.trim() === ''
                        ? null
                        : Math.max(0, Math.round(Number(e.target.value))),
                  })
                }
              />
              <span className="hint">
                Only the groups observed for this many periods after treatment, so the event study’s
                lengths compare the same groups (did’s balance_e).
              </span>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}

export function EventChart({ r }: { r: DidResult }) {
  const W = 520;
  const H = 300;
  const pad = { l: 56, r: 16, t: 14, b: 44 };
  const ev = r.event;
  const lo = Math.min(0, ...ev.map((e) => e.ciLow));
  const hi = Math.max(0, ...ev.map((e) => e.ciHigh));
  const m = (hi - lo || 1) * 0.08;
  const xs = ev.map((e) => e.rel);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const sx = (v: number) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((hi + m - v) / (hi - lo + 2 * m)) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: 6 }, (_, i) => lo - m + ((hi - lo + 2 * m) * i) / 5);
  return (
    <ChartFrame
      id="did:event"
      name="did-event-study"
      width={W}
      height={H}
      figure={(labels) => ({
        title: 'Event study',
        x: { title: labels.x, ...(x1 > x0 ? { limits: [x0, x1] as [number, number] } : {}) },
        y: { title: labels.y, limits: [lo - m, hi + m] },
        width: W,
        height: H,
        layers: [
          // (as on screen: no legend; the reference lines at 0 and between the last pre-treatment period and
          // the first treated one, the intervals, pre-treatment points in the accent, the others in red)
          { geom: 'hline', color: '#8a94a6', linetype: 'dashed', y: [0] },
          { geom: 'vline', color: '#8a94a6', linetype: 'dashed', x: [-0.5] },
          {
            geom: 'segment',
            color: '#4a5468',
            x: xs,
            xend: xs,
            y: ev.map((e) => e.ciLow),
            yend: ev.map((e) => e.ciHigh),
          },
          ...[false, true].flatMap((after) => {
            const these = ev.filter((e) => e.rel >= 0 === after);
            return these.length
              ? [
                  {
                    geom: 'point' as const,
                    color: after ? '#d93b2f' : '#4f46e5',
                    x: these.map((e) => e.rel),
                    y: these.map((e) => e.est),
                  },
                ]
              : [];
          }),
        ],
      })}
      defaults={{
        x: r.design === 'twfe' ? 'Period relative to treatment' : 'Periods since treatment',
        y: 'Effect on the outcome',
      }}
      caption={
        <span className="hint">
          Points: the effect in each period relative to the last pre-treatment period (0 by
          construction); bars: {r.design === 'staggered' ? 'simultaneous' : ''} confidence
          intervals. Pre-treatment effects near zero support parallel trends.
        </span>
      }
    >
      {(labels) => (
        <svg
          className="mc-chart data-chart"
          width={W}
          height={H}
          role="img"
          aria-label="Event study"
        >
          <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />

          {ticks.map((v) => (
            <g key={v}>
              <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} />
              <text x={pad.l - 6} y={sy(v) + 4} textAnchor="end">
                {fmt(v, 2)}
              </text>
            </g>
          ))}
          <line className="ref-line" x1={pad.l} x2={W - pad.r} y1={sy(0)} y2={sy(0)} />
          <line className="ref-line" x1={sx(-0.5)} x2={sx(-0.5)} y1={pad.t} y2={H - pad.b} />
          {ev.map((e) => (
            <g key={e.rel}>
              <line
                className="whisker"
                x1={sx(e.rel)}
                x2={sx(e.rel)}
                y1={sy(e.ciLow)}
                y2={sy(e.ciHigh)}
              />
              <circle
                className="dot"
                cx={sx(e.rel)}
                cy={sy(e.est)}
                r={4}
                style={e.rel >= 0 ? { fill: 'var(--bad)' } : undefined}
              />
              <text x={sx(e.rel)} y={H - pad.b + 16} textAnchor="middle">
                {e.rel}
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

function DidView({ r }: { r: Result }) {
  const a = r.att;
  const pct = Math.round(r.input.confidence * 100);
  return (
    <div className="tables">
      <div className="stat-cards">
        {(
          [
            ['ATT', fmt(a.est)],
            ['Std. error', fmt(a.se)],
            ['p', fmtP(a.p)],
            [`${pct}% CI`, `[${fmt(a.ciLow)}, ${fmt(a.ciHigh)}]`],
            ['Units', String(r.units)],
            ['Periods', String(r.periods)],
          ] as const
        ).map(([k, v]) => (
          <div className="stat-card" key={k}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 0 }}>
        {r.design === 'twfe'
          ? `Average treatment effect on the treated: the treated group’s change from before to after, net of the controls’ change (two-way fixed effects, ${r.engine.package} ${r.engine.version}; ${r.treatedUnits} of ${r.units} units treated, standard errors clustered by unit).`
          : `Average treatment effect on the treated over all treated groups and post-treatment periods (Callaway & Sant’Anna 2021, ${r.engine.package} ${r.engine.version}; control group: ${r.control === 'notyettreated' ? 'not yet treated' : 'never treated'} units; ${r.treatedUnits} of ${r.units} units ever treated).`}
        {r.preTrend && (
          <>
            {' '}
            Pre-trend test:{' '}
            {r.design === 'twfe'
              ? `F(${r.preTrend.df1}, ${r.preTrend.df2}) = ${fmt(r.preTrend.stat, 2)}`
              : `Wald χ² = ${fmt(r.preTrend.stat, 2)}`}
            , p {pIs(r.preTrend.p)}
            {r.preTrend.p < 0.05
              ? ' — pre-treatment differences: parallel trends are doubtful.'
              : ' — no sign of differing pre-trends.'}
          </>
        )}
      </p>
      {r.event.length > 0 && <EventChart r={r} />}
      {r.event.length > 0 && (
        <Table
          title="Event study"
          file="did-event"
          columns={[
            r.design === 'twfe' ? 'Period' : 'Periods since treatment',
            'Effect',
            'Std. error',
            `${pct}% CI`,
          ]}
          rows={r.event.map((e) => [
            c(r.design === 'twfe' ? `${e.time} (${e.rel >= 0 ? '+' : ''}${e.rel})` : String(e.rel)),
            c(e.est),
            c(e.se),
            c(`[${fmt(e.ciLow)}, ${fmt(e.ciHigh)}]`),
          ])}
        />
      )}
      {r.design === 'staggered' && <AggregationsTable r={r} pct={pct} />}
      {r.byGroup && (
        <Table
          title="Effect by group"
          file="did-by-group"
          columns={['First treated in', 'ATT', 'Std. error', `${pct}% CI`]}
          rows={r.byGroup.rows.map((g) => [
            c(String(g.group)),
            c(g.est),
            c(g.se),
            c(`[${fmt(g.ciLow)}, ${fmt(g.ciHigh)}]`),
          ])}
          note="Each group’s average effect over its post-treatment periods; intervals simultaneous over the groups (did’s bootstrap)."
        />
      )}
      {r.byCalendar && (
        <Table
          title="Effect by calendar period"
          file="did-by-calendar"
          columns={['Period', 'ATT', 'Std. error', `${pct}% CI`]}
          rows={r.byCalendar.rows.map((g) => [
            c(String(g.time)),
            c(g.est),
            c(g.se),
            c(`[${fmt(g.ciLow)}, ${fmt(g.ciHigh)}]`),
          ])}
          note="The average effect in each period over the groups treated by then; intervals simultaneous over the periods."
        />
      )}
      {r.balanced && (
        <Table
          title={`Balanced event study (groups observed ${r.balanced.length} period${r.balanced.length === 1 ? '' : 's'} after treatment)`}
          file="did-balanced"
          columns={['Periods since treatment', 'Effect', 'Std. error', `${pct}% CI`]}
          rows={r.balanced.rows.map((e) => [
            c(String(e.rel)),
            c(e.est),
            c(e.se),
            c(`[${fmt(e.ciLow)}, ${fmt(e.ciHigh)}]`),
          ])}
          note="As the event study, but only the groups seen for every length shown, so a change between lengths is not a change of groups."
        />
      )}
      {r.groupTime && r.groupTime.length > 0 && (
        <Table
          title="Group-time effects ATT(g, t)"
          file="did-group-time"
          columns={['Treated in', 'Period', 'ATT', 'Std. error', 'p']}
          rows={r.groupTime.map((g) => [
            c(String(g.group)),
            c(String(g.time)),
            c(g.est),
            c(g.se),
            pCell(2 * (1 - pnorm(Math.abs(g.est / g.se)))),
          ])}
          note="Each cell: the effect for the units first treated in that year, in that period, against the control group. Pre-treatment cells (period before the group’s treatment) test parallel trends."
        />
      )}
    </div>
  );
}

/** The overall effects side by side, as Callaway & Sant’Anna’s (2021) Table 3: each aggregation’s average. */
function AggregationsTable({ r, pct }: { r: DidResult; pct: number }) {
  const rows: [string, { est: number; se: number; ciLow: number; ciHigh: number }][] = [
    ['Simple (all post-treatment cells, by group size)', r.att],
  ];
  if (r.byGroup) rows.push(['By group', r.byGroup.overall]);
  if (r.eventOverall) rows.push(['Event study (average over lengths)', r.eventOverall]);
  if (r.byCalendar) rows.push(['By calendar period', r.byCalendar.overall]);
  if (r.balanced)
    rows.push([`Balanced event study (e ≤ ${r.balanced.length})`, r.balanced.overall]);
  if (r.twfe) rows.push(['Two-way fixed effects (one post dummy)', r.twfe]);
  if (rows.length < 2) return null;
  return (
    <Table
      title="Overall effects"
      file="did-overall"
      columns={['Aggregation', 'ATT', 'Std. error', `${pct}% CI`]}
      rows={rows.map(([k, e]) => [
        c(k),
        c(e.est),
        c(e.se),
        c(`[${fmt(e.ciLow)}, ${fmt(e.ciHigh)}]`),
      ])}
      note={`Callaway & Sant’Anna (2021) aggregations of the same ATT(g, t) (${r.estMethod === 'ipw' ? 'inverse probability weighting' : r.estMethod === 'reg' ? 'outcome regression' : 'doubly robust'}, ${r.basePeriod ?? 'varying'} base period${r.anticipation ? `, ${r.anticipation} period${r.anticipation === 1 ? '' : 's'} of anticipation` : ''}).${r.twfe ? ' The two-way fixed effects row is not one of them: under staggered adoption with effects that change over time it mixes in comparisons of later- with earlier-treated units.' : ''}`}
    />
  );
}

/** Two-way fixed effects (fixest) or staggered adoption (did). */
export const DID_DESIGNS = ['twfe', 'staggered'] as const;
export const didInput = (o: DidOptions, ctx: Pick<AnalysisCtx, 'settings'>): DidInput => ({
  ...o,
  // (the balanced event study is a variant of the event study)
  balanceE: o.design === 'staggered' && o.eventStudy ? o.balanceE : null,
  seed: ctx.settings.seed,
  confidence: ctx.settings.confidence,
});
const didColumns = (o: DidOptions) =>
  [
    o.outcome,
    o.unit,
    o.time,
    o.treated,
    ...(o.design === 'twfe' && o.post ? [o.post] : []),
    ...o.covariates,
  ].filter(Boolean);

export const didAnalysis: AnalysisType<DidOptions, Result> = {
  id: 'did',
  title: 'Difference-in-differences',
  sub: 'treatment effects from panel data: two-way fixed effects or staggered adoption (fixest, did)',
  group: 'Regression and causal inference',
  defaults: () => ({
    design: 'twfe',
    outcome: '',
    unit: '',
    time: '',
    treated: '',
    post: '',
    firstPeriod: null,
    covariates: [],
    control: 'nevertreated',
    eventStudy: true,
    estMethod: 'dr',
    basePeriod: 'varying',
    anticipation: 0,
    byGroup: false,
    byCalendar: false,
    balanceE: null,
    twfeCompare: false,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          design: oneOf(raw.design, DID_DESIGNS, 'twfe'),
          outcome: name(raw.outcome),
          unit: name(raw.unit),
          time: name(raw.time),
          treated: name(raw.treated),
          post: name(raw.post),
          firstPeriod:
            raw.firstPeriod === null ||
            raw.firstPeriod === undefined ||
            !Number.isFinite(Number(raw.firstPeriod))
              ? null
              : clampNum(raw.firstPeriod, -1e9, 1e9, 0),
          covariates: names(raw.covariates),
          control: oneOf(raw.control, ['nevertreated', 'notyettreated'] as const, 'nevertreated'),
          eventStudy: flag(raw.eventStudy),
          estMethod: oneOf(raw.estMethod, ['dr', 'ipw', 'reg'] as const, 'dr'),
          basePeriod: oneOf(raw.basePeriod, ['varying', 'universal'] as const, 'varying'),
          anticipation: Math.round(clampNum(raw.anticipation, 0, 100, 0)),
          byGroup: flag(raw.byGroup),
          byCalendar: flag(raw.byCalendar),
          balanceE:
            raw.balanceE === null ||
            raw.balanceE === undefined ||
            !Number.isFinite(Number(raw.balanceE))
              ? null
              : Math.round(clampNum(raw.balanceE, 0, 1e6, 0)),
          twfeCompare: flag(raw.twfeCompare),
        }
      : null,
  Options: DidOptionsForm,
  View: ({ result }) => <DidView r={result} />,
  blocked: (o, ctx) => {
    if (!o.outcome || !o.unit || !o.time || !o.treated)
      return 'Choose the outcome, the unit, the time and the treatment columns.';
    if (new Set([o.outcome, o.unit, o.time, o.treated]).size < 4)
      return 'The outcome, unit, time and treatment must be different columns.';
    if (o.design === 'twfe' && !o.post && o.firstPeriod === null)
      return 'Give the post-period indicator, or the first treated period.';
    return missingColumns(ctx, didColumns(o), 'Difference-in-differences');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, didColumns(o), [
      o.design,
      o.firstPeriod,
      o.control,
      o.eventStudy ? 1 : 0,
      ...(o.design === 'staggered'
        ? [
            o.estMethod,
            o.basePeriod,
            o.anticipation,
            o.byGroup ? 1 : 0,
            o.byCalendar ? 1 : 0,
            o.eventStudy ? o.balanceE : null,
            o.twfeCompare ? 1 : 0,
          ]
        : []),
      ctx.settings.seed,
      ctx.settings.confidence,
    ]),
  run: async (o, ctx) => {
    const input = didInput(o, ctx);
    return { ...(await (await import('../rengine/did')).didR(rawData(ctx)!, input)), input };
  },
  script: async (o, ctx) =>
    (await import('../rengine/did')).didScriptR(rawData(ctx)!, didInput(o, ctx)),
  summary: (o) => {
    const design =
      o.design === 'twfe' ? 'two-way fixed effects' : 'staggered (Callaway & Sant’Anna)';
    const eventStudy = o.eventStudy ? ' · event study' : '';
    return `${design} · ${o.outcome || '…'} on ${o.treated || '…'}${eventStudy}`;
  },
};
