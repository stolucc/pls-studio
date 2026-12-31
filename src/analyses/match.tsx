// Propensity score matching (MatchIt) and weighting (WeightIt) as an analysis
// card, with balance by cobalt.

import { useState } from 'react';
import { fmt } from '../format';
import type { MatchInput, MatchMethod, MatchResult, NnMetric } from '../rengine/match';
import { ChartFrame } from '../components/ChartFrame';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table } from '../components/results/Table';
import {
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
import type { AnalysisType, OptionsProps } from './types';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { PlotPanel } from '../figure/panel';

export type MatchPreset = Partial<MatchInput>;
export type MatchOptions = Omit<
  MatchInput,
  | 'seed'
  | 'confidence'
  | 'effectModel'
  | 'weightMethod'
  | 'link'
  | 'matchEffect'
  | 'metric'
  | 'exact'
  | 'biasAdjust'
  | 'varianceMatches'
> & {
  effectModel: 'ipw' | 'dr';
  weightMethod: 'glm' | 'ebal';
  link: 'logit' | 'probit';
  matchEffect: 'difference' | 'dr';
  metric: NnMetric;
  exact: string[];
  biasAdjust: string[];
  varianceMatches: number;
};
type MatchCardResult = MatchResult & { input: MatchInput };

const METHODS: { id: MatchMethod; label: string; hint: string }[] = [
  {
    id: 'nearest',
    label: 'Nearest neighbour',
    hint: 'Each treated case gets its closest control(s) on the propensity score (greedy). Estimates the ATT.',
  },
  {
    id: 'optimal',
    label: 'Optimal pair',
    hint: 'Pairs that minimise the total distance (optmatch). Estimates the ATT.',
  },
  {
    id: 'full',
    label: 'Full matching',
    hint: 'Every case in a matched set with at least one treated and one control case; nothing discarded (optmatch). ATT or ATE.',
  },
  {
    id: 'subclass',
    label: 'Subclassification',
    hint: 'Strata of the propensity score; cases weighted within strata. ATT or ATE.',
  },
  {
    id: 'cem',
    label: 'Coarsened exact',
    hint: 'Exact matching on coarsened covariates (bins); unmatched cases are dropped.',
  },
  {
    id: 'exact',
    label: 'Exact',
    hint: 'Only cases with identical covariate values are matched: for few, categorical covariates.',
  },
  {
    id: 'nnmatch',
    label: 'Abadie–Imbens (nearest neighbour)',
    hint: 'Every case of the target group is matched to its nearest case(s) of the other group on the covariates themselves, with replacement and all ties kept; optional exact matching and bias adjustment, and Abadie and Imbens’s robust standard error (as Stata’s teffects nnmatch). ATE, ATT or ATC; needs the outcome.',
  },
  {
    id: 'weighting',
    label: 'Weighting (IPW, WeightIt)',
    hint: 'No matching: every case is weighted by its inverse probability of the treatment it got (propensity score by logistic regression), so the weighted groups resemble each other. ATT, ATE or ATC; nothing discarded.',
  },
];

/** Love plot: absolute standardised mean differences before and after matching (or weighting). */
export function LovePlot({
  b,
  stage,
}: {
  b: MatchResult['balance'];
  stage: 'matching' | 'weighting';
}) {
  const rows = b.filter((x) => Number.isFinite(x.diffBefore));
  const W = 460;
  const rowH = 20;
  const pad = { l: 150, r: 16, t: 12, b: 40 };
  const H = pad.t + pad.b + rows.length * rowH;
  const max = Math.max(
    0.25,
    ...rows.flatMap((x) => [Math.abs(x.diffBefore), Math.abs(x.diffAfter)]),
  );
  const sx = (v: number) => pad.l + (Math.abs(v) / max) * (W - pad.l - pad.r);
  const legend: LegendItem[] = [
    { label: `Before ${stage} (open circle)`, color: '#94a3b8', mark: 'dot' },
    { label: `After ${stage}`, color: '#6d28d9', mark: 'dot' },
  ];
  const lh = legendHeight(legend, W - pad.l - pad.r);
  return (
    <ChartFrame
      id="match:love"
      name="love-plot"
      width={W}
      height={H + lh}
      defaults={{ x: 'Absolute standardised mean difference', y: '' }}
    >
      {(labels) => (
        <svg className="mc-chart" width={W} height={H + lh} role="img" aria-label="Love plot">
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <g transform={`translate(0 ${lh})`}>
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />

            <line
              className="grid-line"
              x1={sx(0.1)}
              x2={sx(0.1)}
              y1={pad.t}
              y2={H - pad.b}
              strokeDasharray="4 3"
            />
            <text x={sx(0.1)} y={H - pad.b + 14} textAnchor="middle">
              0.1
            </text>
            <text x={sx(0)} y={H - pad.b + 14} textAnchor="middle">
              0
            </text>
            <text x={sx(max)} y={H - pad.b + 14} textAnchor="end">
              {fmt(max, 2)}
            </text>
            {rows.map((x, i) => {
              const y = pad.t + i * rowH + rowH / 2;
              return (
                <g key={x.variable}>
                  <text x={pad.l - 6} y={y + 4} textAnchor="end">
                    {x.variable}
                  </text>
                  <line x1={sx(x.diffBefore)} x2={sx(x.diffAfter)} y1={y} y2={y} stroke="#cbd5e1" />
                  <circle
                    cx={sx(x.diffBefore)}
                    cy={y}
                    r={4}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth={1.6}
                  />
                  <circle cx={sx(x.diffAfter)} cy={y} r={4} fill="#6d28d9" />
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
          </g>
        </svg>
      )}
    </ChartFrame>
  );
}

/** Whom the effect is averaged over: the treated, the controls, or everyone (`all`). */
function estimandGroup(estimand: MatchResult['estimand'], all: string) {
  if (estimand === 'ATT') return 'treated';
  if (estimand === 'ATC') return 'controls';
  return all;
}

/**
 * The matching effect's standard errors in words: clustered by matched set for pair matching (without replacement)
 * and full matching, HC3 otherwise (MatchIt's vignette "Estimating effects after matching"). Results stored before
 * the reply named them: clustered unless matching was with replacement, as they were computed then.
 */
export function matchErrorsText(
  r: Pick<MatchResult, 'standardErrors'>,
  input: Pick<MatchInput, 'replace'>,
) {
  const kind = r.standardErrors ?? (input.replace ? 'HC3' : 'cluster');
  if (kind === 'cluster') return 'standard errors clustered by matched set';
  if (input.replace) return 'HC3 robust standard errors (matching with replacement)';
  return 'HC3 robust standard errors (strata, not matched sets, as MatchIt’s vignette advises for exact, coarsened exact and subclassification matching)';
}

/** How the treatment effect was estimated, for the note under its table. */
function effectNote(r: MatchResult, input: MatchInput): string {
  if (r.method === 'nnmatch') {
    const metric = NN_METRICS.find((m) => m.id === (r.metric ?? 'mahalanobis'))!.label;
    const exact = input.exact?.length ? `, exactly on ${input.exact.join(', ')}` : '';
    const bias = r.biasAdjusted
      ? ` Bias-adjusted by a linear regression on ${input.biasAdjust!.join(', ')} in each group (Abadie & Imbens 2011).`
      : '';
    const m = r.matches;
    const ties = m
      ? ` ${m.requested} match${m.requested === 1 ? '' : 'es'} requested; with ties a case got ${m.min} to ${m.max}.`
      : '';
    return `Nearest-neighbour matching with replacement (Abadie & Imbens 2006) on the ${metric.toLowerCase()} distance${exact}: the mean over the ${estimandGroup(r.estimand, 'whole sample')} of the outcome minus the mean outcome of its matches.${bias}${ties} Abadie and Imbens’s robust standard error from ${input.varianceMatches ?? 2} matches within each group; z and p from the normal distribution.`;
  }
  if (r.method === 'weighting') {
    if (r.effectModel === 'ipw')
      return 'IPW: the weighted difference in the outcome between treated and controls (lm_weightit), with standard errors that account for estimating the weights (M-estimation; WeightIt).';
    return `Doubly robust: the weighted outcome model with the covariates and their interactions with treatment, averaged over the ${estimandGroup(r.estimand, 'whole sample')} by g-computation (marginaleffects); consistent if either the propensity or the outcome model is right. Standard errors account for estimating the weights (WeightIt’s recommended approach).`;
  }
  const errors = matchErrorsText(r, input);
  if (r.matchEffect === 'dr')
    return `The outcome model with the covariates and their interactions with treatment, fitted to the matched sample with the matching weights and averaged over the ${estimandGroup(r.estimand, 'matched sample')} by g-computation (marginaleffects); ${errors}, as in MatchIt’s “Getting started” vignette.`;
  return `Difference in the outcome between treated and controls in the matched sample, weighted by the matching weights; ${errors} (MatchIt’s recommended approach).`;
}

function MatchView({ r, input }: { r: MatchResult; input: MatchInput }) {
  const level = Math.round(100 * input.confidence);
  const weighting = r.method === 'weighting';
  const nn = r.method === 'nnmatch';
  let countsNote =
    'Matched (ESS): the effective sample size after weighting. Unmatched cases are not used.';
  if (weighting)
    countsNote = `Effective sample size: how many unweighted cases the weighted group is worth (Kish). Weights from ${fmt(r.weights!.controlRange[0], 3)} to ${fmt(r.weights!.controlRange[1], 3)} among controls; the largest ${fmt(r.weights!.max, 2)}. Very large weights make the estimate unstable.`;
  if (nn)
    countsNote =
      'Used as a match: cases that stand in for at least one case of the other group (with replacement, a case can be used many times). Balance below weights each case by how often it appears in the matched sample.';
  return (
    <div className="tables">
      {weighting && r.weightMethod === 'ebal' && (
        <div className="hint">
          Entropy balancing (Hainmueller 2012): weights that make the control group’s covariate
          means equal the treated group’s exactly.
        </div>
      )}
      <Table
        title="Sample sizes"
        file="matching-counts"
        columns={['', 'Control', 'Treated']}
        rows={r.counts.map((x) => [
          c(x.row),
          c(x.control, undefined, Number.isInteger(x.control) ? 0 : 2),
          c(x.treated, undefined, Number.isInteger(x.treated) ? 0 : 2),
        ])}
        note={countsNote}
      />
      <LovePlot b={r.balance} stage={weighting ? 'weighting' : 'matching'} />
      <div className="hint">Differences under 0.1 (dashed) are usually considered balanced.</div>
      <Table
        title="Covariate balance"
        file="matching-balance"
        columns={[
          'Covariate',
          'Type',
          'Std. diff. before',
          'Std. diff. after',
          'Variance ratio before',
          'Variance ratio after',
        ]}
        rows={r.balance.map((x) => [
          c(x.variable),
          c(x.type),
          c(x.diffBefore),
          { ...c(x.diffAfter), bold: Math.abs(x.diffAfter) >= 0.1 },
          c(x.ratioBefore),
          c(x.ratioAfter),
        ])}
        note="cobalt: standardised mean differences (bold: still 0.1 or more) and variance ratios (close to 1 is good) for each covariate, factor levels separately."
      />
      {r.effect && (
        <Table
          title={`Treatment effect (${r.estimand}${weighting ? `, ${r.effectModel === 'ipw' ? 'IPW' : 'doubly robust'}` : ''})`}
          file="matching-effect"
          columns={[
            'Estimate',
            'Std. error',
            weighting || nn ? 'z' : 't',
            'p',
            `${level}% CI low`,
            `${level}% CI high`,
            weighting || nn ? 'n' : 'n (matched)',
          ]}
          rows={[
            [
              c(r.effect.est),
              c(r.effect.se),
              c(r.effect.t, undefined, 2),
              pCell(r.effect.p),
              c(r.effect.ciLow),
              c(r.effect.ciHigh),
              c(r.effect.n, undefined, 0),
            ],
          ]}
          note={effectNote(r, input)}
        />
      )}
      {r.warnings.length > 0 && (
        <div>
          {r.warnings.map((w, i) => (
            <div key={i} className="issue warning">
              {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const pairsOf = (m: MatchMethod) => m === 'nearest' || m === 'optimal';

export const NN_METRICS: { id: NnMetric; label: string; title: string }[] = [
  {
    id: 'mahalanobis',
    label: 'Mahalanobis',
    title: 'The inverse covariance matrix of the covariates (Stata’s default)',
  },
  {
    id: 'ivariance',
    label: 'Inverse variance',
    title: 'Each covariate scaled by its variance, ignoring their correlations (Abadie & Imbens)',
  },
  { id: 'euclidean', label: 'Euclidean', title: 'The covariates as they are' },
];

/** What R gets: settings that do not apply to the method are left at their neutral values. */
export function toInput(o: MatchOptions, seed: number, confidence: number): MatchInput {
  const pairs = pairsOf(o.method);
  if (o.method === 'nnmatch') {
    const exact = o.exact.filter((x) => o.covariates.includes(x));
    return {
      treatment: o.treatment,
      covariates: o.covariates,
      outcome: o.outcome,
      method: 'nnmatch',
      distance: 'glm',
      estimand: o.estimand,
      ratio: o.ratio,
      caliper: null,
      replace: true,
      seed,
      confidence,
      metric: o.metric,
      exact,
      biasAdjust: o.biasAdjust.filter((x) => o.covariates.includes(x)),
      varianceMatches: o.varianceMatches,
    };
  }
  return {
    treatment: o.treatment,
    covariates: o.covariates,
    outcome: o.outcome,
    method: o.method,
    distance: o.distance,
    estimand: pairs && o.estimand === 'ATE' ? 'ATT' : o.estimand,
    ratio: pairs ? o.ratio : 1,
    caliper: o.method === 'nearest' ? o.caliper : null,
    replace: o.method === 'nearest' && o.replace,
    seed,
    confidence,
    ...(o.method === 'weighting'
      ? {
          effectModel: o.effectModel,
          ...(o.weightMethod === 'ebal' ? { weightMethod: 'ebal' as const } : {}),
          ...(o.weightMethod === 'glm' && o.link === 'probit' ? { link: 'probit' as const } : {}),
        }
      : {}),
    ...(['nearest', 'optimal', 'full', 'subclass'].includes(o.method) &&
    o.distance === 'glm' &&
    o.link === 'probit'
      ? { link: 'probit' as const }
      : {}),
    ...(o.method !== 'weighting' && o.matchEffect === 'dr' ? { matchEffect: 'dr' as const } : {}),
  };
}

/** Abadie-Imbens matching: distance, matches, exact matching, bias adjustment and the variance's matches. */
function NnMatchFields({ o, set }: { o: MatchOptions; set: (o: MatchOptions) => void }) {
  const whole = (v: string) => Math.max(1, Math.min(10, Math.round(Number(v)) || 1));
  return (
    <>
      <div className="field">
        <label>Distance</label>
        <div className="segmented">
          {NN_METRICS.map((m) => (
            <button
              key={m.id}
              className={o.metric === m.id ? 'on' : ''}
              title={m.title}
              onClick={() => set({ ...o, metric: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <OrderedPicker
        label="Match exactly on (optional)"
        columns={o.covariates}
        value={o.exact.filter((x) => o.covariates.includes(x))}
        onChange={(exact) => set({ ...o, exact })}
      />
      <OrderedPicker
        label="Bias adjustment on (optional; continuous covariates)"
        columns={o.covariates}
        value={o.biasAdjust.filter((x) => o.covariates.includes(x))}
        onChange={(biasAdjust) => set({ ...o, biasAdjust })}
      />
      <div className="hint">
        Matching on more than one continuous covariate leaves a bias that does not vanish in large
        samples; the bias adjustment removes it by a regression on the covariates chosen here
        (Abadie &amp; Imbens 2011).
      </div>
      <div className="row2">
        <div className="field">
          <label htmlFor="match-nn-m">Matches per case</label>
          <input
            id="match-nn-m"
            className="input num"
            type="number"
            min={1}
            max={10}
            value={o.ratio}
            onChange={(e) => set({ ...o, ratio: whole(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor="match-nn-h">Matches for the standard error</label>
          <input
            id="match-nn-h"
            className="input num"
            type="number"
            min={1}
            max={10}
            value={o.varianceMatches}
            onChange={(e) => set({ ...o, varianceMatches: whole(e.target.value) })}
          />
        </div>
      </div>
    </>
  );
}

function MatchOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<MatchOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  const [caliper, setCaliper] = useState(o.caliper === null ? '' : String(o.caliper));
  const m = METHODS.find((x) => x.id === o.method)!;
  const pairs = pairsOf(o.method);
  if (!columns.length) return <div className="empty-results">Import raw data first.</div>;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <ColumnSelect
        id="match-t"
        label="Treatment (two values; the higher is “treated”)"
        value={o.treatment}
        columns={columns}
        exclude={[...o.covariates, o.outcome]}
        onChange={(treatment) => set({ ...o, treatment })}
      />
      <OrderedPicker
        label="Covariates (measured before treatment)"
        columns={columns.filter((n) => n !== o.treatment && n !== o.outcome)}
        value={o.covariates}
        onChange={(covariates) => set({ ...o, covariates })}
      />
      <ColumnSelect
        id="match-y"
        label="Outcome (optional: estimates the effect)"
        optional="None (balance only)"
        value={o.outcome}
        columns={columns}
        exclude={[o.treatment, ...o.covariates]}
        onChange={(outcome) => set({ ...o, outcome })}
      />
      <div className="field">
        <label htmlFor="match-m">Method</label>
        <select
          id="match-m"
          className="select"
          value={o.method}
          onChange={(e) => set({ ...o, method: e.target.value as MatchMethod })}
        >
          {METHODS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <div className="hint">{m.hint}</div>
      </div>
      {o.method === 'weighting' && (
        <div className="field">
          <label>Weights</label>
          <div className="segmented">
            <button
              className={o.weightMethod === 'glm' ? 'on' : ''}
              onClick={() => set({ ...o, weightMethod: 'glm' })}
              title="Inverse probability weights from a logistic propensity score"
            >
              Propensity score
            </button>
            <button
              className={o.weightMethod === 'ebal' ? 'on' : ''}
              onClick={() => set({ ...o, weightMethod: 'ebal' })}
              title="Entropy balancing (Hainmueller 2012): weights that balance the covariate means exactly"
            >
              Entropy balancing
            </button>
          </div>
        </div>
      )}
      {o.method === 'weighting' && o.weightMethod === 'glm' && (
        <div className="field">
          <label>Propensity score model</label>
          <div className="segmented">
            <button
              className={o.link === 'logit' ? 'on' : ''}
              onClick={() => set({ ...o, link: 'logit' })}
            >
              Logit
            </button>
            <button
              className={o.link === 'probit' ? 'on' : ''}
              onClick={() => set({ ...o, link: 'probit' })}
            >
              Probit
            </button>
          </div>
          <div className="hint">
            Logit is WeightIt’s default; Stata’s teffects ipw uses probit. The weights change little
            in most data.
          </div>
        </div>
      )}
      {o.method === 'nnmatch' && <NnMatchFields o={o} set={set} />}
      {o.method !== 'weighting' && o.method !== 'nnmatch' && o.outcome && (
        <div className="field">
          <label>Effect</label>
          <div className="segmented">
            <button
              className={o.matchEffect === 'difference' ? 'on' : ''}
              onClick={() => set({ ...o, matchEffect: 'difference' })}
              title="The weighted difference in the outcome between treated and controls in the matched data"
            >
              Difference
            </button>
            <button
              className={o.matchEffect === 'dr' ? 'on' : ''}
              onClick={() => set({ ...o, matchEffect: 'dr' })}
              title="The weighted outcome model with the covariates and their interactions with treatment, averaged by g-computation (MatchIt's vignette)"
            >
              With covariates
            </button>
          </div>
        </div>
      )}
      {o.method === 'weighting' && (
        <div className="field">
          <label>Effect</label>
          <div className="segmented">
            <button
              className={o.effectModel === 'dr' ? 'on' : ''}
              onClick={() => set({ ...o, effectModel: 'dr' })}
              title="Weighted outcome model with the covariates, averaged by g-computation"
            >
              Doubly robust
            </button>
            <button
              className={o.effectModel === 'ipw' ? 'on' : ''}
              onClick={() => set({ ...o, effectModel: 'ipw' })}
              title="Weighted difference between treated and controls"
            >
              IPW
            </button>
          </div>
        </div>
      )}
      {o.method !== 'exact' &&
        o.method !== 'cem' &&
        o.method !== 'weighting' &&
        o.method !== 'nnmatch' && (
          <div className="field">
            <label>Distance</label>
            <div className="segmented">
              <button
                className={o.distance === 'glm' && o.link === 'logit' ? 'on' : ''}
                onClick={() => set({ ...o, distance: 'glm', link: 'logit' })}
              >
                Propensity score (logit)
              </button>
              <button
                className={o.distance === 'glm' && o.link === 'probit' ? 'on' : ''}
                onClick={() => set({ ...o, distance: 'glm', link: 'probit' })}
              >
                Propensity score (probit)
              </button>
              <button
                className={o.distance === 'mahalanobis' ? 'on' : ''}
                disabled={o.method === 'subclass'}
                onClick={() => set({ ...o, distance: 'mahalanobis' })}
              >
                Mahalanobis
              </button>
            </div>
          </div>
        )}
      <div className="field">
        <label>Estimand</label>
        <div className="segmented">
          {(['ATT', 'ATE', 'ATC'] as const).map((x) => (
            <button
              key={x}
              className={toInput(o, 0, 0).estimand === x ? 'on' : ''}
              disabled={pairs && x === 'ATE'}
              onClick={() => set({ ...o, estimand: x })}
            >
              {x}
            </button>
          ))}
        </div>
        <div className="hint">
          ATT: the effect for the treated; ATE: for everyone; ATC: for the controls.
        </div>
      </div>
      {pairs && o.method !== 'nnmatch' && (
        <div className="row2">
          <div className="field">
            <label htmlFor="match-ratio">Controls per treated</label>
            <input
              id="match-ratio"
              className="input num"
              type="number"
              min={1}
              max={10}
              value={o.ratio}
              onChange={(e) =>
                set({
                  ...o,
                  ratio: Math.max(1, Math.min(10, Math.round(Number(e.target.value)) || 1)),
                })
              }
            />
          </div>
          {o.method === 'nearest' && (
            <div className="field">
              <label htmlFor="match-cal">Caliper (SD of the propensity score)</label>
              <input
                id="match-cal"
                className="input num"
                placeholder="none"
                value={caliper}
                onChange={(e) => {
                  setCaliper(e.target.value);
                  const v = Number(e.target.value);
                  // Empty: no caliper; anything but a positive number: -1, which blocks the run.
                  let typed: number | null = -1;
                  if (e.target.value.trim() === '') typed = null;
                  else if (Number.isFinite(v) && v > 0) typed = v;
                  set({ ...o, caliper: typed });
                }}
              />
            </div>
          )}
        </div>
      )}
      {o.method === 'nearest' && (
        <label className="check">
          <input
            type="checkbox"
            checked={o.replace}
            onChange={(e) => set({ ...o, replace: e.target.checked })}
          />
          <span>Match with replacement (a control can be used more than once)</span>
        </label>
      )}
    </fieldset>
  );
}

export const MATCH_METHODS = [
  'nearest',
  'optimal',
  'full',
  'exact',
  'cem',
  'subclass',
  'weighting',
  'nnmatch',
] as const;

export const matchAnalysis: AnalysisType<MatchOptions, MatchCardResult> = {
  id: 'match',
  title: 'Propensity score matching',
  sub: 'matching, weighting, balance, treatment effect (MatchIt, WeightIt)',
  group: 'Regression and causal inference',
  defaults: () => ({
    treatment: '',
    covariates: [],
    outcome: '',
    method: 'nearest',
    distance: 'glm',
    estimand: 'ATT',
    ratio: 1,
    caliper: null,
    replace: false,
    effectModel: 'dr',
    weightMethod: 'glm',
    link: 'logit',
    matchEffect: 'difference',
    metric: 'mahalanobis',
    exact: [],
    biasAdjust: [],
    varianceMatches: 2,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          treatment: name(raw.treatment),
          covariates: names(raw.covariates),
          outcome: name(raw.outcome),
          method: oneOf(raw.method, MATCH_METHODS, 'nearest'),
          distance: oneOf(raw.distance, ['glm', 'mahalanobis'] as const, 'glm'),
          estimand: oneOf(raw.estimand, ['ATT', 'ATE', 'ATC'] as const, 'ATT'),
          ratio: clampNum(raw.ratio, 1, 10, 1, true),
          caliper:
            raw.caliper === null || raw.caliper === undefined
              ? null
              : clampNum(raw.caliper, -1, 100, -1),
          replace: flag(raw.replace),
          effectModel: oneOf(raw.effectModel, ['ipw', 'dr'] as const, 'dr'),
          // (cards saved before these options: the logistic score, the difference, propensity-score weights)
          weightMethod: oneOf(raw.weightMethod, ['glm', 'ebal'] as const, 'glm'),
          link: oneOf(raw.link, ['logit', 'probit'] as const, 'logit'),
          matchEffect: oneOf(raw.matchEffect, ['difference', 'dr'] as const, 'difference'),
          metric: oneOf(
            raw.metric,
            ['mahalanobis', 'ivariance', 'euclidean'] as const,
            'mahalanobis',
          ),
          exact: names(raw.exact),
          biasAdjust: names(raw.biasAdjust),
          varianceMatches: clampNum(raw.varianceMatches, 1, 10, 2, true),
        }
      : null,
  Options: MatchOptionsForm,
  View: ({ result }) => <MatchView r={result} input={result.input} />,
  blocked: (o, ctx) => {
    if (!o.treatment) return 'Choose the treatment.';
    if (!o.covariates.length) return 'Choose at least one covariate.';
    if (o.method === 'nnmatch' && !o.outcome)
      return 'Nearest-neighbour matching (Abadie–Imbens) estimates an effect: choose the outcome.';
    if (o.method === 'nearest' && o.caliper !== null && !(o.caliper > 0))
      return 'The caliper must be a positive number (or empty for none).';
    if (o.method === 'nearest' && o.caliper !== null && o.distance === 'mahalanobis')
      return 'A caliper is in standard deviations of the propensity score: choose the propensity score distance, or no caliper.';
    return missingColumns(
      ctx,
      [o.treatment, ...o.covariates, o.outcome],
      o.method === 'weighting' ? 'Weighting' : 'Matching',
    );
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(
      ctx,
      [o.treatment, ...o.covariates, o.outcome],
      [ctx.settings.seed, ctx.settings.confidence],
    ),
  run: async (o, ctx) => {
    const input = toInput(o, ctx.settings.seed, ctx.settings.confidence);
    return { ...(await (await import('../rengine/match')).matchR(rawData(ctx)!, input)), input };
  },
  script: async (o, ctx) =>
    (await import('../rengine/match')).matchScriptR(
      rawData(ctx)!,
      toInput(o, ctx.settings.seed, ctx.settings.confidence),
    ),
  summary: (o) => {
    if (!o.treatment) return 'not set up yet';
    const plural = o.covariates.length === 1 ? '' : 's';
    const outcome = o.outcome ? ` → ${o.outcome}` : '';
    const method = METHODS.find((m) => m.id === o.method)!.label;
    return `${o.treatment} on ${o.covariates.length} covariate${plural}${outcome} · ${method}`;
  },
};
