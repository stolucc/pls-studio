// The result charts of cards that otherwise show only tables (resultCharts.tsx): each takes the card's result and
// draws what its tables hold, the way the method's papers show it (MAIHDA's caterpillar plot of strata, a twin
// model's variance shares, ARIMA's correlogram and forecast, NCA's power curve, …). Each returns null when the
// result has nothing to draw.

import { fmt } from '../format';
import type { DiscrimResult, CancorrResult } from '../rengine/multivariate';
import type { DominanceResult } from '../rengine/dominance';
import type { GlmmResult } from '../rengine/glmm';
import type { HypResult } from '../rengine/hypotheses';
import type { MaihdaResult } from '../rengine/maihda';
import type { NcaDifferenceResult } from '../rengine/ncaDifference';
import type { NcaPowerResult } from '../rengine/ncaPower';
import type { MissingDataResult } from '../rengine/screen';
import type { ArimaResult } from '../rengine/timeseries';
import type { TwinResult } from '../rengine/twin';
import type { Efa2Level, TwoLevelEfaResult } from '../rengine/twolevelefa';
import type { MtmmModel, MtmmResult } from '../rengine/validity';
import {
  BarRowsChart,
  IntervalChart,
  LabelledPointsChart,
  LagBarsChart,
  LinesChart,
  StackedShareChart,
  TileMatrix,
} from './resultCharts';

/** At most this many rows in one chart (strata, coefficients): beyond it the chart would not be readable. */
export const MAX_CHART_ROWS = 60;

const Z95 = 1.959964;
const logistic = (v: number) => 1 / (1 + Math.exp(-v));

// ---------------------------------------------------------------- ARIMA

/** The correlogram of the differenced series (ACF, PACF), the residual ACF and the forecasts with their interval. */
export function ArimaCharts({ r }: { r: ArimaResult }) {
  const c = r.correlogram;
  const n = r.fit.n || 1;
  return (
    <div className="mc-charts">
      {c.length > 0 && (
        <LagBarsChart
          id="arima:acf"
          name="arima-acf"
          title="Autocorrelation function"
          lags={c.map((x) => x.lag)}
          values={c.map((x) => x.acf)}
          bounds={c.map((x) => Z95 * x.se)}
          yTitle="ACF"
          caption="Autocorrelations of the differenced series; dashed: ±1.96 Bartlett standard errors. Red bars lie beyond them."
        />
      )}
      {c.length > 0 && (
        <LagBarsChart
          id="arima:pacf"
          name="arima-pacf"
          title="Partial autocorrelation function"
          lags={c.map((x) => x.lag)}
          values={c.map((x) => x.pacf)}
          bounds={c.map((x) => Z95 * x.pse)}
          yTitle="PACF"
          caption="Partial autocorrelations of the differenced series; dashed: ±1.96/√n."
        />
      )}
      {r.residualAcf.length > 0 && (
        <LagBarsChart
          id="arima:residual-acf"
          name="arima-residual-acf"
          title="Autocorrelation of the residuals"
          lags={r.residualAcf.map((_, i) => i + 1)}
          values={r.residualAcf}
          bounds={r.residualAcf.map(() => Z95 / Math.sqrt(n))}
          yTitle="Residual ACF"
          caption={`Autocorrelations of the model’s residuals; dashed: ±1.96/√n. A good model leaves none beyond them (Ljung–Box p = ${fmt(r.ljung.p, 3)}).`}
        />
      )}
      {r.forecasts && r.forecasts.length > 0 && (
        <LinesChart
          id="arima:forecast"
          name="arima-forecast"
          title="Forecasts"
          series={[
            {
              label: `Forecast (${Math.round(r.level * 100)}% interval)`,
              x: r.forecasts.map((f) => f.step),
              y: r.forecasts.map((f) => f.forecast),
              lo: r.forecasts.map((f) => f.lower),
              hi: r.forecasts.map((f) => f.upper),
            },
          ]}
          xTitle="Steps ahead"
          yTitle={r.series}
          caption="The forecast and its prediction interval, which widens with each step ahead."
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- MAIHDA

/** The caterpillar plot of the strata: each stratum's predicted value with its interval, in order. */
export function MaihdaCharts({ r }: { r: MaihdaResult & { labels?: string[][] } }) {
  if (!r.strataRows.length) return null;
  const name = (s: MaihdaResult['strataRows'][number]) =>
    s.levels
      .map((code, i) => {
        const at = r.levels[i]?.indexOf(code) ?? -1;
        return at >= 0 && r.labels?.[i]?.[at] ? r.labels[i][at] : code;
      })
      .join(' · ');
  const back = r.family === 'binomial' ? logistic : (v: number) => v;
  const rows = [...r.strataRows]
    .sort((a, b) => a.main.total - b.main.total)
    .slice(-MAX_CHART_ROWS)
    .map((s) => ({
      label: `${name(s)} (n ${s.n})`,
      est: back(s.main.total),
      lo: back(s.main.lo),
      hi: back(s.main.hi),
    }));
  const more = r.strataRows.length - rows.length;
  return (
    <div className="mc-charts">
      <IntervalChart
        id="maihda:caterpillar"
        name="maihda-strata"
        title="Predicted value by stratum"
        rows={rows}
        xTitle={
          r.family === 'binomial'
            ? `Predicted probability of ${r.outcome}`
            : `Predicted ${r.outcome}`
        }
        caption={`Each stratum’s prediction from the main-effects model (the additive effects plus the stratum’s own interaction part) with its 95% interval, from lowest to highest.${
          more > 0 ? ` The ${rows.length} highest of ${r.strataRows.length} strata.` : ''
        }`}
      />
    </div>
  );
}

// ---------------------------------------------------------------- GLMM

/** The fixed effects with their 95% Wald intervals (odds or rate ratios on a log scale under a log or logit link). */
export function GlmmCharts({ r }: { r: GlmmResult }) {
  const terms = r.fixed.filter((f) => !/^\(Intercept\)$/.test(f.term) && Number.isFinite(f.se));
  if (!terms.length) return null;
  // (every family of the card has a log or logit link: exp(b) is a rate or an odds ratio)
  const tf = Math.exp;
  const rows = terms.slice(0, MAX_CHART_ROWS).map((f) => ({
    label: f.term,
    est: tf(f.est),
    lo: tf(f.est - Z95 * f.se),
    hi: tf(f.est + Z95 * f.se),
  }));
  return (
    <div className="mc-charts">
      <IntervalChart
        id="glmm:coefficients"
        name="glmm-coefficients"
        title="Fixed effects"
        rows={rows}
        xTitle={r.family === 'binomial' ? 'Odds ratio' : 'Rate ratio (zero part: odds ratio)'}
        reference={1}
        log
        caption="The fixed effects with their 95% Wald intervals, exponentiated (log scale); the dashed line marks no effect."
      />
    </div>
  );
}

// ---------------------------------------------------------------- twin models

/** The shares of each trait's variance from A, C (or D) and E. */
export function TwinCharts({ r }: { r: TwinResult }) {
  const second = r.model === 'ADE' ? 'D' : 'C';
  const parts = ['A', second, 'E'] as const;
  const share = (trait: string, comp: string) =>
    r.estimates.find(
      (e) =>
        e.kind === 'proportion' &&
        e.component === comp &&
        e.traits[0] === trait &&
        e.traits[1] === trait,
    )?.est ?? null;
  const rows = r.traits
    .map((t) => ({ label: t, shares: parts.map((p) => share(t, p)) }))
    .filter((x) => x.shares.every((v) => v !== null))
    .map((x) => ({ label: x.label, shares: x.shares as number[] }));
  if (!rows.length) return null;
  return (
    <div className="mc-charts">
      <StackedShareChart
        id="twin:shares"
        name="twin-variance-shares"
        title="Shares of the variance"
        rows={rows}
        parts={[
          'A (additive genetic)',
          second === 'C' ? 'C (shared environment)' : 'D (dominance)',
          'E (unique environment)',
        ]}
        caption={`Each trait’s variance split into its parts in the full ${r.model} model (the standardised components: heritability is the A share).`}
      />
    </div>
  );
}

// ---------------------------------------------------------------- MTMM

/** Each measure's variance from its trait, its method and error, in the model chosen. */
export function MtmmCharts({ m }: { m: MtmmModel | undefined }) {
  if (!m?.indicators?.length) return null;
  return (
    <div className="mc-charts">
      <StackedShareChart
        id="mtmm:shares"
        name="mtmm-variance-shares"
        title={`Trait, method and error variance (${m.model})`}
        rows={m.indicators.map((i) => ({
          label: `${i.item} (${i.trait}, ${i.method})`,
          shares: [i.trait_share, i.method_share, i.error_share],
        }))}
        parts={['Trait', 'Method', 'Error']}
        caption="Each measure’s standardised variance: from its trait factor (convergent validity), its method factor (method effects) and error."
      />
    </div>
  );
}

/** The first proper model with variance shares, in the card's order of preference. */
export function mtmmShown(r: MtmmResult): MtmmModel | undefined {
  const order = ['CTCM1', 'CTCM', 'CTUM', 'CTCU', 'PCTCM', 'NTCM', 'CT'];
  return order
    .map((id) => r.models.find((m) => m.id === id))
    .find((m) => m && m.proper && m.indicators?.length);
}

// ---------------------------------------------------------------- discriminant and canonical analyses

/** The group centroids on the first two discriminant functions (or bars on the only one). */
export function DiscrimCharts({ r }: { r: DiscrimResult }) {
  if (!r.centroids.length || !r.centroids[0]?.length) return null;
  if (r.centroids[0].length >= 2)
    return (
      <div className="mc-charts">
        <LabelledPointsChart
          id="discrim:centroids"
          name="discrim-centroids"
          title="Group centroids"
          points={r.groups.map((g, i) => ({
            label: g,
            x: r.centroids[i][0],
            y: r.centroids[i][1],
          }))}
          xTitle="Function 1"
          yTitle="Function 2"
          caption="Each group’s mean on the first two discriminant functions: the further apart, the better the functions separate them."
        />
      </div>
    );
  return (
    <div className="mc-charts">
      <BarRowsChart
        id="discrim:centroids"
        name="discrim-centroids"
        title="Group centroids"
        rows={r.groups.map((g, i) => ({ label: g, value: r.centroids[i][0] }))}
        xTitle="Discriminant function"
        caption="Each group’s mean on the discriminant function."
      />
    </div>
  );
}

/** The loadings (structure coefficients) of both sets on the first pair of canonical variates. */
export function CancorrCharts({ r }: { r: CancorrResult }) {
  if (!r.loadings1.length || !r.loadings2.length) return null;
  const rows = [
    ...r.set1.map((v, i) => ({ label: `${v} → U1`, value: r.loadings1[i][0] })),
    ...r.set2.map((v, i) => ({ label: `${v} → V1`, value: r.loadings2[i][0] })),
  ];
  return (
    <div className="mc-charts">
      <BarRowsChart
        id="cancorr:loadings"
        name="cancorr-loadings"
        title="Loadings on the first canonical variates"
        rows={rows}
        xTitle="Loading (correlation with the variate)"
        caption={`Each variable’s correlation with its set’s first canonical variate (first canonical correlation ${fmt(r.correlations[0]?.r ?? NaN, 3)}).`}
      />
    </div>
  );
}

// ---------------------------------------------------------------- dominance, means

export function DominanceCharts({ r }: { r: DominanceResult }) {
  if (!r.predictors.length) return null;
  const rows = r.predictors
    .map((p, i) => ({ label: p, value: r.general[i] }))
    .sort((a, b) => b.value - a.value);
  return (
    <div className="mc-charts">
      <BarRowsChart
        id="dominance:general"
        name="dominance-general"
        title="General dominance"
        rows={rows}
        xTitle="Share of R²"
        caption={`Each predictor’s general dominance weight: its average contribution to R² over all subsets of the others. The weights sum to R² = ${fmt(r.r2, 3)}.`}
      />
    </div>
  );
}

export function HypMeansCharts({ r }: { r: HypResult }) {
  const rows = r.estimates
    .filter((e) => e.est !== null)
    .map((e) => ({
      label: e.what ? `${e.label} (${e.what})` : e.label,
      est: e.est as number,
      lo: e.se === null ? null : (e.est as number) - Z95 * e.se,
      hi: e.se === null ? null : (e.est as number) + Z95 * e.se,
    }));
  if (!rows.length) return null;
  return (
    <div className="mc-charts">
      <IntervalChart
        id="hypmeans:means"
        name="hypothesis-means"
        title="Group means"
        rows={rows}
        xTitle="Mean"
        caption="Each group’s mean with its 95% confidence interval (the hypotheses order or compare these means)."
      />
    </div>
  );
}

// ---------------------------------------------------------------- missing data

/** The missing-data patterns (rows: patterns, columns: variables) and the covariance coverage. */
export function MissingDataCharts({ r }: { r: MissingDataResult }) {
  if (!r.patterns.length) return null;
  const patterns = [...r.patterns].sort((a, b) => b.n - a.n).slice(0, MAX_CHART_ROWS);
  return (
    <div className="mc-charts">
      <TileMatrix
        id="missing:patterns"
        name="missing-patterns"
        title="Missing-data patterns"
        rowLabels={patterns.map((_, k) => `Pattern ${k + 1}`)}
        colLabels={r.variables}
        values={patterns.map((p) => p.observed.map((o) => (o ? 1 : 0)))}
        binary={{ on: 'Observed', off: 'Missing' }}
        rowNotes={patterns.map((p) => `n ${p.n} (${fmt((100 * p.n) / (r.n || 1), 1)}%)`)}
        caption={`Each pattern of observed (filled) and missing (empty) values, most frequent first${
          r.patterns.length > patterns.length
            ? ` (the ${patterns.length} most frequent of ${r.patterns.length})`
            : ''
        }.`}
      />
      {r.coverage.length > 0 && r.variables.length <= 30 && (
        <TileMatrix
          id="missing:coverage"
          name="missing-coverage"
          title="Covariance coverage"
          rowLabels={r.variables}
          colLabels={r.variables}
          values={r.coverage}
          caption="The share of cases observed on both variables of each pair (the diagonal: on the variable)."
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- NCA

export function NcaDifferenceCharts({ r }: { r: NcaDifferenceResult }) {
  const rows = r.ceilings.flatMap((c) => [
    ...(c.d1 === null ? [] : [{ label: `${c.ceiling}, group 1`, est: c.d1, group: 0 }]),
    ...(c.d2 === null ? [] : [{ label: `${c.ceiling}, group 2`, est: c.d2, group: 1 }]),
  ]);
  if (!rows.length) return null;
  return (
    <div className="mc-charts">
      <IntervalChart
        id="ncadiff:effects"
        name="nca-difference-effects"
        title="Effect sizes by group"
        rows={rows}
        series={['Group 1', 'Group 2']}
        xTitle="Effect size d"
        caption={`Each group’s necessity effect size by ceiling line; the permutation test of their difference: ${r.ceilings
          .map((c) => `${c.ceiling} p = ${c.p === null ? '—' : fmt(c.p, 3)}`)
          .join(', ')}.`}
      />
    </div>
  );
}

export function NcaPowerCharts({ r }: { r: NcaPowerResult }) {
  const keys = [...new Set(r.rows.map((x) => `${x.ceiling}|${x.effect}|${x.slope}`))];
  const series = keys
    .map((k) => {
      const rows = r.rows
        .filter((x) => `${x.ceiling}|${x.effect}|${x.slope}` === k)
        .sort((a, b) => a.n - b.n);
      const [ceiling, effect, slope] = k.split('|');
      return {
        label: `${ceiling}, d = ${effect}${keys.length > 1 && Number(slope) !== 1 ? `, slope ${slope}` : ''}`,
        x: rows.map((x) => x.n),
        y: rows.map((x) => x.power),
      };
    })
    .filter((s) => s.x.length > 1);
  if (!series.length) return null;
  return (
    <div className="mc-charts">
      <LinesChart
        id="ncapower:curve"
        name="nca-power-curve"
        title="Power by sample size"
        series={series.slice(0, 8)}
        xTitle="Sample size"
        yTitle="Power"
        yLimits={[0, 1]}
        reference={{ y: 0.8, label: 'Power .80' }}
        points
        caption={`The share of ${r.replications} simulated samples in which the permutation test (${r.permutations} permutations) finds the necessity effect at p < ${r.threshold}.`}
      />
    </div>
  );
}

// ---------------------------------------------------------------- two-level EFA

function LoadingTiles({
  level,
  items,
  title,
  id,
}: {
  level: Efa2Level;
  items: string[];
  title: string;
  id: string;
}) {
  if (!level.loadings.length) return null;
  const at = new Map(level.loadings.map((l) => [l.item, l.est]));
  return (
    <TileMatrix
      id={id}
      name={id.replace(':', '-')}
      title={title}
      rowLabels={items.filter((i) => at.has(i))}
      colLabels={level.factors}
      values={items.filter((i) => at.has(i)).map((i) => at.get(i)!)}
      caption="Rotated loadings: blue positive, red negative, darker for larger."
    />
  );
}

/** The loadings at each level of the solution shown (the first converged one with factors at both levels). */
export function TwoLevelEfaCharts({ r }: { r: TwoLevelEfaResult }) {
  const s =
    r.solutions.find((x) => x.converged && x.withinLevel && x.betweenLevel) ??
    r.solutions.find((x) => x.converged && (x.withinLevel || x.betweenLevel));
  if (!s) return null;
  return (
    <div className="mc-charts">
      {s.withinLevel && (
        <LoadingTiles
          level={s.withinLevel}
          items={r.items}
          id="efa2l:within"
          title={`Within-cluster loadings (${s.within} within, ${s.between} between)`}
        />
      )}
      {s.betweenLevel && (
        <LoadingTiles
          level={s.betweenLevel}
          items={r.items}
          id="efa2l:between"
          title={`Between-cluster loadings (${s.within} within, ${s.between} between)`}
        />
      )}
    </div>
  );
}
