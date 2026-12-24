// Multilevel regression (lme4) as an analysis card: random intercepts and
// slopes, Satterthwaite tests (lmerTest). Also (nlme where lme4 cannot): repeated
// measures in columns, several outcomes stacked, further cluster levels,
// interaction terms, slopes uncorrelated with the other random effects, a
// residual variance per occasion, and Mplus's robust (MLR) standard errors.

import { useState } from 'react';
import { fmt } from '../format';
import {
  lmmColumns,
  type IccTest,
  type LmmInput,
  type LmmLevel,
  type LmmOutcome,
  type LmmResult,
} from '../rengine/mixed';
import { ChartFrame } from '../components/ChartFrame';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table } from '../components/results/Table';
import {
  Choice,
  clampNum,
  ColumnSelect,
  columnsFingerprint,
  isObj,
  missingColumns,
  name,
  names,
  NumField,
  oneOf,
  rawData,
} from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';
import {
  columnLevels,
  emmBlocked,
  EmmFields,
  emmFingerprint,
  emmPart,
  EmmView,
  withEmm,
} from './emm';
import { legendHeight, SvgLegend, type LegendItem } from '../figure/legend';
import { PlotPanel } from '../figure/panel';

/** Cluster-specific regression lines of the focal predictor (other predictors at 0). */
export function ClusterLines({ l }: { l: NonNullable<LmmResult['lines']> }) {
  const W = 460;
  const H = 260;
  const pad = { l: 56, r: 14, t: 12, b: 40 };
  const [x0, x1] = l.range;
  const ends = l.intercepts.flatMap((a, i) => [a + l.slopes[i] * x0, a + l.slopes[i] * x1]);
  const lo = Math.min(...ends);
  const hi = Math.max(...ends);
  const span = hi - lo || 1;
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + ((hi + 0.06 * span - v) / (span * 1.12)) * (H - pad.t - pad.b);
  const shown = l.intercepts.slice(0, 200);
  const legend: LegendItem[] = [
    { label: 'Each cluster’s line', color: '#94a3b8', mark: 'line' },
    { label: 'Average (fixed) line', color: '#6d28d9', mark: 'line' },
  ];
  const lh = legendHeight(legend, W - pad.l - pad.r);
  return (
    <ChartFrame
      id="lmm:lines"
      name="multilevel-cluster-lines"
      width={W}
      height={H + lh}
      defaults={{ x: l.predictor, y: 'Predicted outcome' }}
      figure={(labels) => ({
        title: `Regression lines of ${l.predictor} per cluster`,
        x: { title: labels.x, limits: [x0, x1] },
        y: { title: labels.y, limits: [lo - 0.06 * span, hi + 0.06 * span] },
        width: W,
        height: H,
        layers: [
          {
            geom: 'segment',
            series: 'Each cluster’s line',
            color: '#94a3b8',
            x: shown.map(() => x0),
            xend: shown.map(() => x1),
            y: shown.map((a, i) => a + l.slopes[i] * x0),
            yend: shown.map((a, i) => a + l.slopes[i] * x1),
          },
          {
            geom: 'segment',
            series: 'Average (fixed) line',
            color: '#6d28d9',
            x: [x0],
            xend: [x1],
            y: [l.fixed[0] + l.fixed[1] * x0],
            yend: [l.fixed[0] + l.fixed[1] * x1],
          },
        ],
      })}
    >
      {(labels) => (
        <svg
          className="mc-chart"
          width={W}
          height={H + lh}
          role="img"
          aria-label="Regression lines per cluster"
        >
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <g transform={`translate(0 ${lh})`}>
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />

            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(lo)} y2={sy(lo)} />
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={sy(hi)} y2={sy(hi)} />
            <text x={pad.l - 6} y={sy(lo) + 4} textAnchor="end">
              {fmt(lo, 1)}
            </text>
            <text x={pad.l - 6} y={sy(hi) + 4} textAnchor="end">
              {fmt(hi, 1)}
            </text>
            <text x={sx(x0)} y={H - pad.b + 16} textAnchor="middle">
              {fmt(x0, 2)}
            </text>
            <text x={sx(x1)} y={H - pad.b + 16} textAnchor="middle">
              {fmt(x1, 2)}
            </text>
            {shown.map((a, i) => (
              <line
                key={i}
                x1={sx(x0)}
                x2={sx(x1)}
                y1={sy(a + l.slopes[i] * x0)}
                y2={sy(a + l.slopes[i] * x1)}
                stroke="#94a3b8"
                strokeWidth={1}
                opacity={0.7}
              />
            ))}
            <line
              x1={sx(x0)}
              x2={sx(x1)}
              y1={sy(l.fixed[0] + l.fixed[1] * x0)}
              y2={sy(l.fixed[0] + l.fixed[1] * x1)}
              stroke="#6d28d9"
              strokeWidth={2.6}
            />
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

/**
 * Shrinkage (one predictor): each cluster's own least-squares intercept and slope (open) against its empirical Bayes
 * estimate (filled), joined by a segment, and the fixed effects; the clusters' estimates are pulled towards the fixed
 * line, most where a cluster has few cases or an extreme line of its own.
 */
export function Shrinkage({ l }: { l: NonNullable<LmmResult['lines']> }) {
  const ols = l.ols!;
  const W = 460;
  const H = 300;
  const pad = { l: 56, r: 14, t: 12, b: 40 };
  const shown = l.intercepts
    .map((a, i) => ({ a, b: l.slopes[i], oa: ols.intercepts[i], ob: ols.slopes[i] }))
    .filter(
      (p): p is { a: number; b: number; oa: number; ob: number } => p.oa !== null && p.ob !== null,
    )
    .slice(0, 300);
  const xs = [...shown.flatMap((p) => [p.a, p.oa]), l.fixed[0]];
  const ys = [...shown.flatMap((p) => [p.b, p.ob]), l.fixed[1]];
  const range = (v: number[]) => {
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    const pad = 0.06 * (hi - lo || 1);
    return [lo - pad, hi + pad] as const;
  };
  const [x0, x1] = range(xs);
  const [y0, y1] = range(ys);
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const sy = (y: number) => pad.t + ((y1 - y) / (y1 - y0)) * (H - pad.t - pad.b);
  const legend: LegendItem[] = [
    { label: 'Cluster’s own line (least squares)', color: '#94a3b8', mark: 'dot' },
    { label: 'Empirical Bayes (the model’s)', color: '#6d28d9', mark: 'dot' },
    { label: 'Fixed effects', color: '#111827', mark: 'dot' },
  ];
  const lh = legendHeight(legend, W - pad.l - pad.r);
  return (
    <ChartFrame
      id="lmm:shrinkage"
      name="multilevel-shrinkage"
      width={W}
      height={H + lh}
      defaults={{ x: 'Intercept', y: `Slope of ${l.predictor}` }}
      figure={(labels) => ({
        title: 'Shrinkage of the clusters’ lines towards the fixed line',
        x: { title: labels.x, limits: [x0, x1] },
        y: { title: labels.y, limits: [y0, y1] },
        width: W,
        height: H,
        layers: [
          {
            geom: 'segment',
            series: 'Shrinkage',
            color: '#cbd5e1',
            x: shown.map((p) => p.oa),
            xend: shown.map((p) => p.a),
            y: shown.map((p) => p.ob),
            yend: shown.map((p) => p.b),
          },
          {
            geom: 'point',
            series: 'Cluster’s own line (least squares)',
            color: '#94a3b8',
            x: shown.map((p) => p.oa),
            y: shown.map((p) => p.ob),
          },
          {
            geom: 'point',
            series: 'Empirical Bayes (the model’s)',
            color: '#6d28d9',
            x: shown.map((p) => p.a),
            y: shown.map((p) => p.b),
          },
          {
            geom: 'point',
            series: 'Fixed effects',
            color: '#111827',
            x: [l.fixed[0]],
            y: [l.fixed[1]],
          },
        ],
      })}
    >
      {(labels) => (
        <svg
          className="mc-chart"
          width={W}
          height={H + lh}
          role="img"
          aria-label="Shrinkage of the clusters’ intercepts and slopes"
        >
          <SvgLegend items={legend} x={pad.l} y={0} width={W - pad.l - pad.r} />
          <g transform={`translate(0 ${lh})`}>
            <PlotPanel x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
            {[x0, x1].map((x) => (
              <text key={`x${x}`} x={sx(x)} y={H - pad.b + 16} textAnchor="middle">
                {fmt(x, 2)}
              </text>
            ))}
            {[y0, y1].map((y) => (
              <text key={`y${y}`} x={pad.l - 6} y={sy(y) + 4} textAnchor="end">
                {fmt(y, 2)}
              </text>
            ))}
            {shown.map((p, i) => (
              <line
                key={`s${i}`}
                x1={sx(p.oa)}
                y1={sy(p.ob)}
                x2={sx(p.a)}
                y2={sy(p.b)}
                stroke="#cbd5e1"
                strokeWidth={1}
              />
            ))}
            {shown.map((p, i) => (
              <circle
                key={`o${i}`}
                cx={sx(p.oa)}
                cy={sy(p.ob)}
                r={3}
                fill="none"
                stroke="#94a3b8"
              />
            ))}
            {shown.map((p, i) => (
              <circle key={`e${i}`} cx={sx(p.a)} cy={sy(p.b)} r={3} fill="#6d28d9" />
            ))}
            <circle cx={sx(l.fixed[0])} cy={sy(l.fixed[1])} r={5} fill="#111827" />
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

/** The spread of the clusters' slopes: their own least-squares lines' and the empirical Bayes ones' (one predictor). */
export function shrinkageSpread(l: NonNullable<LmmResult['lines']>) {
  const sd = (v: number[]) => {
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
  };
  const keep = l.ols!.slopes.map((b) => b !== null);
  return {
    ols: sd(l.ols!.slopes.filter((b): b is number => b !== null)),
    eb: sd(l.slopes.filter((_, i) => keep[i])),
  };
}

/** Lee & Hancock’s (2026) negligible-effect test of the ICC. */
export function IccTestTable({ t, icc }: { t: IccTest; icc: number | null }) {
  const negligible = t.upper < t.bound;
  return (
    <Table
      title={`Is a multilevel model needed? ${negligible ? 'No: the clustering is negligible' : 'Yes: negligible clustering is not shown'}`}
      file="lmm-icc-test"
      columns={['F (MSB / MSW)', 'df', 'n0', 'F lower 5%', 'ICC upper 90%', 'Bound', 'Negligible']}
      rows={[
        [
          c(t.f),
          c(`${t.df1}, ${t.df2}`),
          c(t.n0, undefined, 2),
          c(t.fLower),
          c(t.upper),
          c(t.bound),
          c(negligible ? 'yes' : 'no', negligible ? 'good' : 'warn'),
        ],
      ]}
      note={`Negligible-effect (equivalence) testing of the ICC (Lee & Hancock 2026): H0, the ICC is at least the bound, is rejected at α = .05 when the upper limit of the ICC’s 90% interval is below it. The limit comes from the F pivot of the one-way ANOVA of the outcome by cluster, (F − F_L) / (F + (n0 − 1)·F_L), with F_L the lower 5% point of F(${t.df1}, ${t.df2}) and n0 the cluster size adjusted for unequal sizes; the bound is (DEFF − 1) / (n0 − 1), the ICC at which ignoring the clusters would multiply sampling variances by the design effect ${fmt(t.deff, 3)} (Kish’s 1 + (n0 − 1)·ICC).${icc !== null ? ` The point estimate (${fmt(icc, 3)}, empty model) alone does not decide it.` : ''} ${negligible ? 'Single-level analyses lose little here.' : 'Keep the multilevel model.'}`}
    />
  );
}

export function LmmView({ r }: { r: LmmResult }) {
  // A random effect: the residual (of an outcome), a variance across a level's units, or a covariance.
  const re = (x: LmmResult['random'][number]) => {
    if (x.group === 'Residual') return x.a ? `Residual (${x.a})` : 'Residual';
    if (x.b) return `${x.a} ↔ ${x.b} (across ${x.group})`;
    return `${x.a} (across ${x.group})`;
  };
  const withSe = r.random.some((x) => x.se !== undefined);
  const withWald = r.random.some((x) => x.z !== undefined);
  const units = r.levels?.length
    ? r.levels.map((l) => [`Units: ${l.name}`, l.units, 0] as const)
    : [['Clusters', r.clusters, 0] as const];
  const cards = [
    ['Observations', r.n, 0] as const,
    ...units,
    ...(r.icc !== null ? [['ICC (empty model)', r.icc, 3] as const] : []),
    ...(r.r2
      ? [
          ['R² marginal', r.r2.marginal, 3] as const,
          ['R² conditional', r.r2.conditional, 3] as const,
        ]
      : []),
  ];
  const top = r.levels?.length ? r.levels[r.levels.length - 1].name : 'cluster';
  let fixedNote =
    'Degrees of freedom and p-values by Satterthwaite’s approximation (lmerTest); 95% intervals from the same t distribution, so that they agree with the p-values. A “(cluster mean)” term is the between-cluster effect; the predictor itself is then the within-cluster effect.';
  if (r.robust)
    fixedNote = `Robust standard errors as Mplus’s MLR: the sandwich over the ${top} units with the observed information, for every parameter; z tests and 95% Wald intervals.`;
  else if (r.engine.package === 'nlme')
    fixedNote =
      'Degrees of freedom and p-values by nlme’s rule (the number of units at the level where the term varies); 95% intervals from them.';
  const hasSlopes = r.random.some((x) => x.a && x.a !== 'Intercept' && x.group !== 'Residual');
  const r2Note = r.r2
    ? 'R² after Nakagawa & Schielzeth (2013), with Johnson’s (2014) extension for random slopes: marginal = fixed effects, conditional = fixed and random effects. '
    : '';
  const iccNote = r.icc !== null ? 'ICC: share of the outcome’s variance between clusters. ' : '';
  const bicNote =
    r.cases !== undefined && r.cases !== r.n
      ? `BIC with the number of cases (${r.cases}), the rows of the data, as Mplus.`
      : '';
  const fitNote = `${r2Note}${iccNote}${bicNote}`;
  return (
    <div className="tables">
      <div className="stat-cards">
        {cards.map(([k, v, d]) => (
          <div className="stat-card" key={k}>
            <div className="k">{k}</div>
            <div className="v">{fmt(v, d)}</div>
          </div>
        ))}
      </div>
      <Table
        title="Fixed effects"
        file="lmm-fixed"
        columns={[
          'Term',
          'Estimate',
          'Std. error',
          'df',
          r.robust ? 'z' : 't',
          'p',
          'CI low',
          'CI high',
        ]}
        rows={r.fixed.map((f) => [
          c(f.term),
          c(f.est),
          c(f.se),
          c(f.df, undefined, 1),
          c(f.t, undefined, 2),
          pCell(f.p),
          c(f.ciLow),
          c(f.ciHigh),
        ])}
        note={fixedNote}
      />
      <Table
        title="Random effects"
        file="lmm-random"
        columns={[
          'Component',
          'Variance / covariance',
          'SD / correlation',
          ...(withSe ? ['Std. error'] : []),
          ...(withWald ? ['Wald z', 'p', 'CI low', 'CI high'] : []),
        ]}
        rows={r.random.map((x) => [
          c(re(x)),
          c(x.variance),
          c(x.sd),
          ...(withSe ? [c(x.se ?? null)] : []),
          ...(withWald
            ? [
                c(x.z ?? null, undefined, 3),
                x.p !== undefined ? pCell(x.p) : c(null),
                c(x.ciLow ?? null),
                c(x.ciHigh ?? null),
              ]
            : []),
        ])}
        note={`How much clusters differ in their intercepts${hasSlopes ? ' and slopes' : ''}, and the residual variance within them. ${r.reml ? 'REML estimates.' : 'Maximum likelihood estimates.'}${withWald ? ' Wald tests as SPSS MIXED: standard errors from the observed information at the maximum of the likelihood; a variance’s 95% interval on the log scale, so that it stays positive. A variance cannot be negative (a boundary), so its Wald test is only approximate; the likelihood-ratio test of nested models is better.' : ''}`}
      />
      {r.iccTest && <IccTestTable t={r.iccTest} icc={r.icc} />}
      {r.slopeTest && (
        <Table
          title="Random slopes versus random intercepts only"
          file="lmm-slopes"
          columns={['χ²', 'df', 'p']}
          rows={[
            [
              c(r.slopeTest.chisq, undefined, 2),
              c(r.slopeTest.df, undefined, 0),
              pCell(r.slopeTest.p),
            ],
          ]}
          note="Likelihood-ratio test of the slope variances and covariances. Variances cannot be negative (a boundary), so the p-value is conservative."
        />
      )}
      <Table
        title="Model"
        file="lmm-fit"
        columns={[
          'Log-likelihood',
          ...(r.npar !== undefined ? ['Free parameters'] : []),
          'AIC',
          'BIC',
        ]}
        rows={[
          [
            c(r.logLik, undefined, 3),
            ...(r.npar !== undefined ? [c(r.npar, undefined, 0)] : []),
            c(r.aic, undefined, 3),
            c(r.bic, undefined, 3),
          ],
        ]}
        note={fitNote}
      />
      {r.singular && (
        <div className="issue warning">
          The fit is singular: a variance is (near) zero or a correlation is ±1. The random-effects
          structure is probably more complex than the data support; consider fewer random slopes.
        </div>
      )}
      {r.emm && <EmmView e={r.emm} dependent="the outcome" />}
      {r.lines && <ClusterLines l={r.lines} />}
      {r.lines && (
        <div className="hint">
          Each cluster’s line for {r.lines.predictor}, with the other predictors at 0.
        </div>
      )}
      {r.lines?.ols && r.lines.ols.slopes.some((b) => b !== null) && (
        <>
          <Shrinkage l={r.lines} />
          <div className="hint">
            Each cluster’s own least-squares line (open) and the model’s empirical Bayes estimate
            for it (filled): pulled towards the fixed effects, most where a cluster has few cases or
            an extreme line of its own. Standard deviation of the clusters’ slopes:{' '}
            {fmt(shrinkageSpread(r.lines).ols, 3)} on their own,{' '}
            {fmt(shrinkageSpread(r.lines).eb, 3)} empirical Bayes.
          </div>
        </>
      )}
    </div>
  );
}

/** One row per observation, one cluster level, none of the further options: what lme4's basic fit (and emmeans) covers. */
export const basicModel = (o: LmmInput): boolean =>
  !o.repeated &&
  !o.outcomes?.length &&
  !o.levels?.length &&
  !o.interactions?.length &&
  !o.independent?.length &&
  !o.residuals &&
  !o.se &&
  !o.varianceTests;

/** Options without the categorical predictors' fields when none are left. */
function withFactors(o: LmmInput, factors: string[]): LmmInput {
  if (factors.length)
    return { ...o, factors, slopes: o.slopes.filter((s) => !factors.includes(s)) };
  const { factors: _f, emm: _e, ...rest } = o;
  return rest;
}

/** Where categorical predictors and marginal means can go: lme4's fit, also with interaction terms and further
 *  cluster levels, but one row per observation and one outcome, without uncorrelated slopes, robust standard errors
 *  or Wald tests of the variances. */
export const factorsAllowed = (o: LmmInput): boolean =>
  !o.repeated &&
  !o.outcomes?.length &&
  !o.independent?.length &&
  !o.residuals &&
  !o.se &&
  !o.varianceTests;

/** Categorical predictors and their marginal means. */
function CategoricalFields({ o, set }: { o: LmmInput; set: (o: LmmInput) => void }) {
  if (!o.predictors.length) return null;
  const factors = o.factors ?? [];
  return (
    <>
      <div className="field">
        <label>Categorical predictors (factors)</label>
        <div className="chips">
          {o.predictors.map((p) => (
            <label key={p} className="check">
              <input
                type="checkbox"
                checked={factors.includes(p)}
                onChange={(e) => {
                  const next = e.target.checked ? [...factors, p] : factors.filter((x) => x !== p);
                  set(
                    withFactors(
                      o,
                      o.predictors.filter((x) => next.includes(x)),
                    ),
                  );
                }}
              />{' '}
              {p}
            </label>
          ))}
        </div>
        <div className="hint">
          Each level against the first (dummy coding); text columns and numeric codes alike.
        </div>
      </div>
      <EmmFields value={o.emm} factors={factors} mixed set={(emm) => set(withEmm(o, emm))} />
    </>
  );
}

/** Why the categorical predictors or the marginal means cannot run (null: they can). */
function lmmEmmBlocked(o: LmmInput, ctx: AnalysisCtx): string | null {
  const factors = o.factors ?? [];
  if (!factors.length && !o.emm) return null;
  if (!factorsAllowed(o))
    return 'Categorical predictors and marginal means are for one row per observation and one outcome, without uncorrelated slopes, robust standard errors or Wald tests of the variances.';
  if (factors.length && o.center !== 'none' && !basicModel(o))
    return 'With categorical predictors and interaction terms or further levels, choose no centring (centre numeric predictors as computed columns).';
  if (factors.some((f) => !o.predictors.includes(f)))
    return 'A categorical predictor must be one of the predictors.';
  if (factors.some((f) => o.slopes.includes(f)))
    return 'Random slopes are for numeric predictors, not categorical ones.';
  if (!o.emm) return null;
  return emmBlocked(o.emm, factors, (f) => columnLevels(rawData(ctx), f));
}

/** A group of options (an outcome, a level, a time-varying covariate). */
const SUB = { borderLeft: '2px solid #e2e8f0', paddingLeft: 8 } as const;
type Layout = 'long' | 'wide' | 'stacked';
const LAYOUT_HINT: Record<Layout, string | undefined> = {
  long: undefined,
  wide: 'Each row is a person; the measures become one outcome, one row per person and occasion (as Mplus reads wide data).',
  stacked:
    'The outcomes are modelled together (stacked): each has its own intercept, effects and residual variance; their random intercepts covary.',
};
export const lmmLayout = (o: LmmInput): Layout => {
  if (o.repeated) return 'wide';
  if (o.outcomes?.length) return 'stacked';
  return 'long';
};
/** The names the long data create from wide data: the outcome, the time and the time-varying covariates. */
const createdNames = (o: LmmInput) =>
  o.repeated ? [o.outcome, o.repeated.time, ...o.repeated.varying.map((v) => v.name)] : [];

/** Time scores typed as text; the options keep the numbers once they are valid. */
function TimesInput({
  measures,
  times,
  onChange,
}: {
  measures: string[];
  times: number[];
  onChange: (t: number[]) => void;
}) {
  const [text, setText] = useState(times.join(', '));
  return (
    <div className="field">
      <label htmlFor="lmm-times">Time scores</label>
      <input
        id="lmm-times"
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
      <div className="hint">
        One per occasion (empty: 0, 1, 2, …), the values of the time variable.
      </div>
    </div>
  );
}

/** Random-slope checkboxes for one level; “uncorrelated” puts the slope in its own block (at every level). */
function SlopeChecks({
  label,
  predictors,
  slopes,
  independent,
  onChange,
  onIndependent,
}: {
  label: string;
  predictors: string[];
  slopes: string[];
  independent: string[];
  onChange: (s: string[]) => void;
  onIndependent: (s: string[]) => void;
}) {
  if (!predictors.length) return null;
  return (
    <div className="field">
      <label>{label}</label>
      {predictors.map((p) => (
        <div key={p} className="chips" style={{ alignItems: 'center', marginBottom: 4 }}>
          <label className="check">
            <input
              type="checkbox"
              checked={slopes.includes(p)}
              onChange={(e) =>
                onChange(e.target.checked ? [...slopes, p] : slopes.filter((x) => x !== p))
              }
            />{' '}
            <span>{p}</span>
          </label>
          {slopes.includes(p) && (
            <label className="check">
              <input
                type="checkbox"
                checked={independent.includes(p)}
                onChange={(e) =>
                  onIndependent(
                    e.target.checked ? [...independent, p] : independent.filter((x) => x !== p),
                  )
                }
              />{' '}
              <span>uncorrelated with the other random effects</span>
            </label>
          )}
        </div>
      ))}
    </div>
  );
}

function LmmOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<LmmInput>) {
  const [ia, setIa] = useState<string[]>([]);
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length)
    return (
      <div className="empty-results">
        Import raw data with a cluster column first (one row per person or occasion).
      </div>
    );
  const layout = lmmLayout(o);
  const rp = o.repeated;
  const levels = o.levels ?? [];
  const independent = o.independent ?? [];
  const interactions = o.interactions ?? [];
  const wideCols = rp ? [...rp.measures, ...rp.varying.flatMap((v) => v.columns)] : [];
  const clusters = [o.cluster, ...levels.map((l) => l.cluster)].filter(Boolean);
  const created = rp ? [rp.time, ...rp.varying.map((v) => v.name)].filter(Boolean) : [];
  const candidates = [
    ...created,
    ...columns.filter((n) => n !== o.outcome && !clusters.includes(n) && !wideCols.includes(n)),
  ];
  const setLayout = (l: Layout) => {
    const { repeated: _r, outcomes: _o, residuals: _s, ...base } = o;
    if (l === 'long') set({ ...base, levels: levels.map(({ occasions: _x, ...lv }) => lv) });
    else if (l === 'wide')
      set({
        ...base,
        outcome: 'y',
        cluster: '',
        predictors: [],
        slopes: [],
        center: 'none',
        interactions: [],
        repeated: { measures: [], times: [], time: 'time', varying: [] },
      });
    else
      set({
        ...base,
        center: 'none',
        levels: [],
        interactions: [],
        outcomes: [{ outcome: '', predictors: [], slopes: [] }],
      });
  };
  const setRp = (r: Partial<NonNullable<LmmInput['repeated']>>) =>
    set({ ...o, repeated: { ...rp!, ...r } });
  const setOut = (k: number, v: Partial<LmmOutcome>) =>
    set({ ...o, outcomes: (o.outcomes ?? []).map((x, i) => (i === k ? { ...x, ...v } : x)) });
  const setLevel = (k: number, v: Partial<LmmLevel>) =>
    set({ ...o, levels: levels.map((x, i) => (i === k ? { ...x, ...v } : x)) });
  const keepSlopes = (predictors: string[]) => ({
    slopes: o.slopes.filter((x) => predictors.includes(x)),
    levels: levels.map((l) => ({ ...l, slopes: l.slopes.filter((x) => predictors.includes(x)) })),
  });
  const first = layout === 'wide' ? 'person' : o.cluster || 'cluster';
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Data"
        value={layout}
        onChange={setLayout}
        options={[
          ['long', 'One row per observation'],
          ['wide', 'Repeated measures in columns'],
          ['stacked', 'Several outcomes'],
        ]}
        hint={LAYOUT_HINT[layout]}
      />
      {rp ? (
        <>
          <OrderedPicker
            label="Repeated measures (in time order)"
            hint="Click columns below in time order."
            columns={columns.filter(
              (n) => !clusters.includes(n) && !rp.varying.some((v) => v.columns.includes(n)),
            )}
            value={rp.measures}
            onChange={(measures) => setRp({ measures })}
          />
          <TimesInput
            measures={rp.measures}
            times={rp.times}
            onChange={(times) => setRp({ times })}
          />
          <div className="row2">
            <div className="field">
              <label htmlFor="lmm-yname">Name of the outcome</label>
              <input
                id="lmm-yname"
                className="input"
                value={o.outcome}
                onChange={(e) => set({ ...o, outcome: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="lmm-tname">Name of the time variable</label>
              <input
                id="lmm-tname"
                className="input"
                value={rp.time}
                onChange={(e) =>
                  set({
                    ...o,
                    predictors: o.predictors.map((x) => (x === rp.time ? e.target.value : x)),
                    repeated: { ...rp, time: e.target.value },
                  })
                }
              />
            </div>
          </div>
          <div className="field">
            <label>Time-varying covariates</label>
            {rp.varying.map((v, k) => (
              <div key={k} className="field" style={SUB}>
                <div className="chips" style={{ alignItems: 'center' }}>
                  <input
                    className="input"
                    aria-label="Name of the time-varying covariate"
                    value={v.name}
                    onChange={(e) =>
                      set({
                        ...o,
                        predictors: o.predictors.map((x) => (x === v.name ? e.target.value : x)),
                        repeated: {
                          ...rp,
                          varying: rp.varying.map((w, i) =>
                            i === k ? { ...w, name: e.target.value } : w,
                          ),
                        },
                      })
                    }
                  />
                  <button
                    className="btn sm ghost"
                    onClick={() =>
                      set({
                        ...o,
                        predictors: o.predictors.filter((x) => x !== v.name),
                        ...keepSlopes(o.predictors.filter((x) => x !== v.name)),
                        repeated: { ...rp, varying: rp.varying.filter((_, i) => i !== k) },
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
                <OrderedPicker
                  label={`Its columns, one per occasion (${rp.measures.length})`}
                  hint="Click columns below in time order."
                  columns={columns.filter((n) => !rp.measures.includes(n) && !clusters.includes(n))}
                  value={v.columns}
                  onChange={(cols) =>
                    setRp({
                      varying: rp.varying.map((w, i) => (i === k ? { ...w, columns: cols } : w)),
                    })
                  }
                />
              </div>
            ))}
            <button
              className="btn sm"
              onClick={() =>
                setRp({
                  varying: [...rp.varying, { name: `v${rp.varying.length + 1}`, columns: [] }],
                })
              }
            >
              Add a time-varying covariate
            </button>
            <div className="hint">
              A covariate measured at every occasion (Mplus: y1 ON a1; y2 ON a2; …), or individually
              varying times of observation (Mplus: AT a11-a14).
            </div>
          </div>
        </>
      ) : (
        <>
          <ColumnSelect
            id="lmm-y"
            label={layout === 'stacked' ? 'First outcome' : 'Outcome'}
            value={o.outcome}
            columns={columns}
            exclude={[...clusters, ...o.predictors]}
            onChange={(outcome) => set({ ...o, outcome })}
          />
          <ColumnSelect
            id="lmm-g"
            label="Clusters (e.g. school, person)"
            value={o.cluster}
            columns={columns}
            exclude={[o.outcome, ...o.predictors, ...levels.map((l) => l.cluster)]}
            onChange={(cluster) => set({ ...o, cluster })}
          />
        </>
      )}
      <OrderedPicker
        label={
          layout === 'stacked' ? `Predictors of ${o.outcome || 'the first outcome'}` : 'Predictors'
        }
        columns={candidates}
        value={o.predictors}
        onChange={(predictors) =>
          set({
            ...o,
            predictors,
            ...keepSlopes(predictors),
            interactions: interactions.filter((t) => t.every((x) => predictors.includes(x))),
          })
        }
      />
      {layout !== 'stacked' && o.predictors.length >= 2 && (
        <div className="field">
          <label>Interaction terms</label>
          {interactions.map((t, i) => (
            <div key={i} className="chips" style={{ alignItems: 'center' }}>
              <span>{t.join(' × ')}</span>
              <button
                className="btn sm ghost"
                onClick={() => set({ ...o, interactions: interactions.filter((_, k) => k !== i) })}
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
                  checked={ia.includes(n)}
                  onChange={(e) => setIa(e.target.checked ? [...ia, n] : ia.filter((x) => x !== n))}
                />{' '}
                {n}
              </label>
            ))}
            <button
              className="btn sm"
              disabled={
                ia.length < 2 ||
                interactions.some((t) => t.length === ia.length && t.every((x) => ia.includes(x)))
              }
              onClick={() => {
                set({
                  ...o,
                  interactions: [...interactions, o.predictors.filter((n) => ia.includes(n))],
                });
                setIa([]);
              }}
            >
              Add term
            </button>
          </div>
          <div className="hint">
            Tick two or more predictors and add their product (a:b in R). A cross-level interaction
            is how a random slope is regressed on a cluster-level variable (Mplus: s ON w).
          </div>
        </div>
      )}
      {factorsAllowed(o) && <CategoricalFields o={o} set={set} />}
      <SlopeChecks
        label={`Random slopes across ${first}s`}
        predictors={o.predictors.filter((p) => !(o.factors ?? []).includes(p))}
        slopes={o.slopes}
        independent={independent}
        onChange={(slopes) => set({ ...o, slopes })}
        onIndependent={(x) => set({ ...o, independent: x })}
      />
      {(o.outcomes ?? []).map((out, k) => (
        <div key={k} className="field" style={SUB}>
          <div className="chips" style={{ alignItems: 'center' }}>
            <ColumnSelect
              id={`lmm-y${k + 2}`}
              label={`Outcome ${k + 2}`}
              value={out.outcome}
              columns={columns}
              exclude={[o.outcome, o.cluster, ...(o.outcomes ?? []).map((x) => x.outcome)]}
              onChange={(outcome) => setOut(k, { outcome })}
            />
            {(o.outcomes ?? []).length > 1 && (
              <button
                className="btn sm ghost"
                onClick={() =>
                  set({ ...o, outcomes: (o.outcomes ?? []).filter((_, i) => i !== k) })
                }
              >
                Remove
              </button>
            )}
          </div>
          <OrderedPicker
            label={`Predictors of ${out.outcome || `outcome ${k + 2}`}`}
            columns={columns.filter((n) => n !== out.outcome && n !== o.cluster)}
            value={out.predictors}
            onChange={(predictors) =>
              setOut(k, { predictors, slopes: out.slopes.filter((x) => predictors.includes(x)) })
            }
          />
          <SlopeChecks
            label={`Random slopes across ${first}s`}
            predictors={out.predictors}
            slopes={out.slopes}
            independent={independent}
            onChange={(slopes) => setOut(k, { slopes })}
            onIndependent={(x) => set({ ...o, independent: x })}
          />
        </div>
      ))}
      {layout === 'stacked' && (
        <button
          className="btn sm"
          onClick={() =>
            set({
              ...o,
              outcomes: [...(o.outcomes ?? []), { outcome: '', predictors: [], slopes: [] }],
            })
          }
        >
          Add an outcome
        </button>
      )}
      {layout !== 'stacked' && (
        <div className="field">
          <label>Higher cluster levels</label>
          {levels.map((l, k) => (
            <div key={k} className="field" style={SUB}>
              <div className="chips" style={{ alignItems: 'center' }}>
                <ColumnSelect
                  id={`lmm-l${k + 2}`}
                  label={`Clusters of ${k ? levels[k - 1].cluster || 'the level below' : first + 's'}`}
                  value={l.cluster}
                  columns={columns}
                  exclude={[o.outcome, ...o.predictors, ...wideCols, ...clusters]}
                  onChange={(cluster) => setLevel(k, { cluster })}
                />
                <button
                  className="btn sm ghost"
                  onClick={() => set({ ...o, levels: levels.filter((_, i) => i !== k) })}
                >
                  Remove
                </button>
              </div>
              <SlopeChecks
                label={`Random slopes across ${l.cluster || 'these clusters'}`}
                predictors={o.predictors}
                slopes={l.slopes}
                independent={independent}
                onChange={(slopes) => setLevel(k, { slopes })}
                onIndependent={(x) => set({ ...o, independent: x })}
              />
              {rp && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={!!l.occasions}
                    onChange={(e) => setLevel(k, { occasions: e.target.checked || undefined })}
                  />{' '}
                  <span>
                    A variance per occasion at this level (the occasions’ residual variances between
                    these clusters)
                  </span>
                </label>
              )}
            </div>
          ))}
          <button
            className="btn sm"
            onClick={() =>
              set({ ...o, center: 'none', levels: [...levels, { cluster: '', slopes: [] }] })
            }
          >
            Add a level
          </button>
          <div className="hint">
            Each level nests the one below (classes in schools; with repeated measures, persons in
            clusters). Every unit gets its own intercept, and its own effect of a predictor with a
            random slope.
          </div>
        </div>
      )}
      {rp && (
        <Choice
          label="Residual variances"
          value={o.residuals ?? 'equal'}
          onChange={(v) => {
            const { residuals: _r, ...rest } = o;
            set(v === 'occasion' ? { ...rest, residuals: 'occasion' } : rest);
          }}
          options={[
            ['equal', 'Equal over occasions'],
            ['occasion', 'One per occasion'],
          ]}
          hint="One per occasion: Mplus’s default for growth models (nlme’s varIdent)."
        />
      )}
      {layout === 'long' && !levels.length && (
        <Choice
          label="Centring of the predictors"
          value={o.center}
          onChange={(center) => set({ ...o, center })}
          options={[
            ['none', 'None'],
            ['grand', 'Grand mean'],
            ['cluster', 'Within / between'],
          ]}
          hint="Within / between: each predictor is split into its cluster mean (the between-cluster effect) and the deviation from it (the within-cluster effect)."
        />
      )}
      <Choice
        label="Estimation"
        value={o.estimation}
        onChange={(estimation) => {
          const { se: _s, ...rest } = o;
          set({ ...(estimation === 'REML' ? rest : o), estimation });
        }}
        options={[
          ['REML', 'REML'],
          ['ML', 'ML'],
        ]}
        hint="REML gives unbiased variance components; ML is needed to compare models that differ in their fixed effects."
      />
      {basicModel(o) && (
        <div className="row2">
          <NumField
            label="Tolerable design effect"
            value={o.deff ?? DEFF}
            lo={1.0001}
            hi={100}
            step={0.05}
            fallback={DEFF}
            onChange={(deff) => {
              const { deff: _d, ...rest } = o;
              set(deff === DEFF ? rest : { ...rest, deff });
            }}
          />
          <p className="hint">
            Is a multilevel model needed? Lee &amp; Hancock’s (2026) test that the ICC is
            negligible: below the ICC at which ignoring the clusters would inflate sampling
            variances by this factor.
          </p>
        </div>
      )}
      {o.estimation === 'ML' && (
        <Choice
          label="Standard errors"
          value={o.se ?? 'model'}
          onChange={(v) => {
            const { se: _s, ...rest } = o;
            set(v === 'robust' ? { ...rest, se: 'robust' } : rest);
          }}
          options={[
            ['model', 'Model-based'],
            ['robust', 'Robust (MLR)'],
          ]}
          hint="Robust: Mplus’s MLR, the sandwich over the top-level clusters, with standard errors for the variances and covariances too."
        />
      )}
      {o.estimation === 'ML' && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!o.varianceTests}
            onChange={(e) => {
              const { varianceTests: _v, ...rest } = o;
              set(e.target.checked ? { ...rest, varianceTests: true } : rest);
            }}
          />{' '}
          <span>Wald tests of the variances (as SPSS MIXED)</span>
        </label>
      )}
    </fieldset>
  );
}

/** Lee & Hancock’s (2026) example: 10% more sampling variance tolerated. */
const DEFF = 1.1;
/** The request: time scores 0, 1, 2, … when none are given; empty further options left out (an older card's request is unchanged). */
export function lmmRequestOptions(o: LmmInput): LmmInput {
  const { interactions, independent, levels, outcomes, repeated, ...base } = o;
  return {
    ...base,
    ...(interactions?.length ? { interactions } : {}),
    ...(independent?.length ? { independent } : {}),
    ...(levels?.length ? { levels } : {}),
    ...(outcomes?.length ? { outcomes } : {}),
    ...(repeated
      ? {
          repeated: {
            ...repeated,
            times: repeated.times.length ? repeated.times : repeated.measures.map((_, i) => i),
          },
        }
      : {}),
  };
}

/** The request with the settings' confidence level when marginal means are asked for. */
const lmmInput = (o: LmmInput, ctx: Pick<AnalysisCtx, 'settings'>): LmmInput => {
  const base = lmmRequestOptions(o);
  return o.emm ? { ...base, confidence: ctx.settings.confidence } : base;
};

/** The categorical predictors and marginal means of a project file (factors among the predictors). */
function lmmFactorsPart(raw: Record<string, unknown>, predictors: string[]) {
  const factors = names(raw.factors).filter((f) => predictors.includes(f));
  if (!factors.length) return {};
  return { factors, ...emmPart(raw) };
}

const parseLevels = (v: unknown, predictors: string[]): LmmLevel[] =>
  (Array.isArray(v) ? v.slice(0, 5) : []).filter(isObj).map((l) => ({
    cluster: name(l.cluster),
    slopes: names(l.slopes).filter((x) => predictors.includes(x)),
    ...(l.occasions === true ? { occasions: true } : {}),
  }));
const parseOutcomes = (v: unknown): LmmOutcome[] =>
  (Array.isArray(v) ? v.slice(0, 10) : []).filter(isObj).map((x) => {
    const predictors = names(x.predictors);
    return {
      outcome: name(x.outcome),
      predictors,
      slopes: names(x.slopes).filter((s) => predictors.includes(s)),
    };
  });

/** Why the further options cannot run (null: they can). */
function lmmBlockedExt(o: LmmInput): string | null {
  const levels = o.levels ?? [];
  const rp = o.repeated;
  if (o.se === 'robust' && o.estimation !== 'ML')
    return 'Robust standard errors (Mplus’s MLR) go with ML estimation.';
  if (o.varianceTests && o.estimation !== 'ML')
    return 'Wald tests of the variances go with ML estimation.';
  if (rp && o.outcomes?.length)
    return 'Repeated measures in columns and several outcomes are alternatives.';
  if (o.center !== 'none' && (rp || o.outcomes?.length || levels.length))
    return 'Centring is available with one row per observation and one cluster level; centre the predictors as computed columns.';
  if (o.residuals === 'occasion' && !rp)
    return 'A residual variance per occasion needs repeated measures in columns.';
  if (levels.some((l) => l.occasions) && !rp)
    return 'A variance per occasion at a cluster level needs repeated measures in columns.';
  if (o.outcomes?.length && (levels.length || o.interactions?.length))
    return 'Several outcomes are modelled with one cluster level and without interaction terms (add products as computed columns).';
  if (levels.some((l) => !l.cluster)) return 'Choose the cluster column of every level.';
  const clusters = [o.cluster, ...levels.map((l) => l.cluster)].filter(Boolean);
  if (new Set(clusters).size < clusters.length) return 'Each level needs its own cluster column.';
  if (clusters.some((c) => o.predictors.includes(c) || (o.interactions ?? []).flat().includes(c)))
    return 'The outcome, the clusters and the predictors must be different columns.';
  if ((o.interactions ?? []).some((t) => t.length < 2 || t.some((x) => !o.predictors.includes(x))))
    return 'An interaction term needs two or more of the predictors.';
  if (rp) {
    if (o.cluster)
      return 'With repeated measures in columns each row is a person: clusters of persons are a higher level.';
    if (rp.measures.length < 2) return 'Choose two or more repeated measures (in time order).';
    if (rp.times.length && rp.times.length !== rp.measures.length)
      return `Give one time score per occasion (${rp.measures.length}).`;
    const bad = rp.varying.find((v) => v.columns.length !== rp.measures.length);
    if (bad)
      return `The time-varying covariate ${bad.name || '(unnamed)'} needs one column per occasion (${rp.measures.length}).`;
    const made = createdNames(o);
    if (made.some((x) => !x.trim()) || new Set(made).size < made.length)
      return 'The outcome, the time and the time-varying covariates need different names.';
    if (made.some((x) => lmmColumns(o).includes(x)))
      return 'The outcome, the time and the time-varying covariates need names that are not columns in the model.';
  }
  for (const [k, out] of (o.outcomes ?? []).entries()) {
    if (!out.outcome) return `Choose outcome ${k + 2}.`;
    if ([o.outcome, ...(o.outcomes ?? []).slice(0, k).map((x) => x.outcome)].includes(out.outcome))
      return 'Each outcome must be a different column.';
    if (out.predictors.includes(out.outcome) || out.predictors.includes(o.cluster))
      return 'An outcome’s predictors cannot be the outcome itself or the clusters.';
  }
  return null;
}

export const lmmAnalysis: AnalysisType<LmmInput, LmmResult> = {
  id: 'lmm',
  title: 'Multilevel regression',
  sub: 'random intercepts and slopes (lme4)',
  group: 'Regression and causal inference',
  defaults: () => ({
    outcome: '',
    predictors: [],
    cluster: '',
    slopes: [],
    center: 'none',
    estimation: 'REML',
  }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const rp = isObj(raw.repeated) ? raw.repeated : null;
    const repeated = rp
      ? {
          measures: names(rp.measures),
          times: (Array.isArray(rp.times) ? rp.times.slice(0, 500) : [])
            .map(Number)
            .filter(Number.isFinite),
          time: name(rp.time) || 'time',
          varying: (Array.isArray(rp.varying) ? rp.varying.slice(0, 50) : [])
            .filter(isObj)
            .map((v) => ({ name: name(v.name), columns: names(v.columns) })),
        }
      : null;
    // (with repeated measures in columns, a predictor may be the time or a time-varying covariate: names the long data create)
    const predictors = names(raw.predictors);
    const interactions = (Array.isArray(raw.interactions) ? raw.interactions.slice(0, 50) : [])
      .map((t) => names(t))
      .filter((t) => t.length >= 2);
    const levels = parseLevels(raw.levels, predictors);
    const outcomes = parseOutcomes(raw.outcomes);
    const independent = names(raw.independent);
    return {
      outcome: name(raw.outcome),
      predictors,
      cluster: name(raw.cluster),
      slopes: names(raw.slopes).filter((x) => predictors.includes(x)),
      center: oneOf(raw.center, ['none', 'grand', 'cluster'] as const, 'none'),
      estimation: oneOf(raw.estimation, ['REML', 'ML'] as const, 'REML'),
      ...(interactions.length ? { interactions } : {}),
      ...(independent.length ? { independent } : {}),
      ...(levels.length ? { levels } : {}),
      ...(repeated ? { repeated } : {}),
      ...(raw.residuals === 'occasion' ? { residuals: 'occasion' as const } : {}),
      ...(outcomes.length ? { outcomes } : {}),
      ...(raw.se === 'robust' ? { se: 'robust' as const } : {}),
      ...(raw.varianceTests === true ? { varianceTests: true } : {}),
      ...lmmFactorsPart(raw, predictors),
      ...(typeof raw.deff === 'number' && raw.deff !== DEFF
        ? { deff: clampNum(raw.deff, 1.0001, 100, DEFF) }
        : {}),
    };
  },
  Options: LmmOptionsForm,
  View: ({ result }) => <LmmView r={result} />,
  blocked: (o, ctx) => {
    if (!o.outcome || (!o.cluster && !o.repeated))
      return o.repeated ? 'Name the outcome.' : 'Choose the outcome and the cluster column.';
    const made = createdNames(o);
    if (
      !o.repeated &&
      (o.outcome === o.cluster ||
        o.predictors.includes(o.outcome) ||
        o.predictors.includes(o.cluster))
    )
      return 'The outcome, the clusters and the predictors must be different columns.';
    if (o.repeated && o.predictors.some((x) => x === o.outcome))
      return 'The outcome cannot be a predictor.';
    const ext = lmmBlockedExt(o);
    if (ext) return ext;
    const emm = lmmEmmBlocked(o, ctx);
    if (emm) return emm;
    // (names the long data create are not data columns)
    return missingColumns(
      ctx,
      lmmColumns(o).filter((x) => !made.includes(x)),
      'Multilevel regression',
    );
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, lmmColumns(o), [
      ...(o.factors?.length ? ['factors', ...o.factors] : []),
      ...(o.emm ? [emmFingerprint(o.emm), ctx.settings.confidence] : []),
    ]),
  run: async (o, ctx) => (await import('../rengine/mixed')).lmmR(rawData(ctx)!, lmmInput(o, ctx)),
  script: async (o, ctx) =>
    (await import('../rengine/mixed')).lmmScriptR(rawData(ctx)!, lmmInput(o, ctx)),
  summary: (o) => {
    if (!o.outcome) return 'not set up yet';
    const levels = [
      o.repeated ? 'persons' : o.cluster || '…',
      ...(o.levels ?? []).map((l) => l.cluster || '…'),
    ].join(' in ');
    const slopes =
      o.slopes.length +
      (o.levels ?? []).reduce((a, l) => a + l.slopes.length, 0) +
      (o.outcomes ?? []).reduce((a, x) => a + x.slopes.length, 0);
    const ys = [o.outcome, ...(o.outcomes ?? []).map((x) => x.outcome)].join(', ');
    const randomSlopes = slopes ? ` (random slope${slopes > 1 ? 's' : ''})` : '';
    const mlr =
      (o.se === 'robust' ? ', MLR' : '') + (o.varianceTests ? ', Wald tests of variances' : '');
    return `${o.predictors.join(', ') || 'intercept only'} → ${ys} | ${levels}${randomSlopes} · ${o.estimation}${mlr}`;
  },
};
