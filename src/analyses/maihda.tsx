// Intersectional MAIHDA (Multilevel Analysis of Individual Heterogeneity and Discriminatory Accuracy; Merlo 2018;
// Evans, Williams, Onnela & Subramanian 2018; the tutorial of Evans, Leckie, Subramanian, Bell & Merlo 2024): every
// combination of the categories of a few social variables (gender × race × education × …) is a stratum, and the
// strata are the level-2 units of a random-intercept model. The null model says how much of the outcome lies between
// strata (VPC); adding the variables' main effects says how much of that is additive (PCV); what is left, each
// stratum's random effect, is its interaction part. For a binary outcome the AUC says how well the strata tell people
// with the outcome from people without it.

import { OrderedPicker } from '../components/OrderedPicker';
import { labelOf } from '../data/columns';
import { c, Table, type Row } from '../components/results/Table';
import type { DataInfo } from '../model/project';
import type { Dataset } from '../engine/types';
import type { MaihdaFamily, MaihdaInput, MaihdaResult, MaihdaStratum } from '../rengine/maihda';
import {
  Choice,
  ColumnSelect,
  columnsFingerprint,
  isObj,
  missingColumns,
  name,
  names,
  oneOf,
  rawData,
} from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';
import { maihdaPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';
import { MaihdaCharts } from './cardCharts';

export type MaihdaOptions = MaihdaInput;

/** At most this many variables crossed into strata. */
export const MAX_MAIHDA_VARIABLES = 8;
/** At most this many categories per variable (a variable with more is not a set of categories). */
export const MAX_MAIHDA_CATEGORIES = 20;

/** The result with each variable's category names (from the data's categories or value labels). */
export type MaihdaView = MaihdaResult & { labels: string[][] };

const FAMILIES = [
  ['gaussian', 'Continuous'],
  ['binomial', 'Binary (0/1)'],
] as const;

function MaihdaForm({ options: o, set, ctx, disabled }: OptionsProps<MaihdaOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  return (
    <fieldset className="card-options" disabled={disabled}>
      <ColumnSelect
        id="maihda-outcome"
        label="Outcome"
        value={o.outcome}
        columns={d.names.filter((n) => !d.categories?.[n])}
        exclude={o.strata}
        onChange={(outcome) => set({ ...o, outcome })}
      />
      <Choice
        label="Outcome type"
        value={o.family}
        options={FAMILIES}
        onChange={(family) => set({ ...o, family })}
        hint={
          o.family === 'binomial'
            ? 'Logistic random-intercept models (adaptive quadrature, 7 points); the AUC is shown.'
            : 'Linear random-intercept models by maximum likelihood.'
        }
      />
      <OrderedPicker
        label={`Variables crossed into strata (2–${MAX_MAIHDA_VARIABLES})`}
        columns={d.names.filter((n) => n !== o.outcome)}
        value={o.strata}
        onChange={(strata) => set({ ...o, strata })}
      />
      <div className="hint">
        Each combination of the variables’ categories that occurs in the data is a stratum. The
        first category of each variable is the reference of the main-effects model. Rows with a
        missing value in any chosen column are left out.
      </div>
    </fieldset>
  );
}

/** The name of a category: the data's category label or value label, else the code itself. */
export function categoryName(
  data: Dataset | null,
  info: DataInfo | null,
  column: string,
  code: string,
): string {
  const k = Number(code);
  if (!Number.isFinite(k)) return code;
  return data?.categories?.[column]?.[k - 1] ?? labelOf(info, column, k) ?? code;
}

/** The result with the category names of the data it was run on. */
export function withLabels(
  r: MaihdaResult,
  data: Dataset | null,
  info: DataInfo | null,
): MaihdaView {
  return {
    ...r,
    labels: r.levels.map((codes, i) => codes.map((k) => categoryName(data, info, r.strata[i], k))),
  };
}

const logistic = (x: number) => 1 / (1 + Math.exp(-x));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

/** A stratum's name: its categories, in the order of the variables. */
export function stratumName(r: MaihdaView, s: MaihdaStratum): string {
  return s.levels.map((k, i) => r.labels[i][r.levels[i].indexOf(k)] ?? k).join(' · ');
}

/** Strata whose interaction part's interval (u ± 1.96 posterior SD) excludes zero. */
export function interactionStrata(r: MaihdaView): MaihdaStratum[] {
  return r.strataRows.filter((s) => Math.abs(s.main.u) > 1.96 * s.main.uSd);
}

function MaihdaTables({ r }: { r: MaihdaView }) {
  const binary = r.family === 'binomial';
  // For a binary outcome, fixed effects as odds ratios and predictions as probabilities
  const est = (x: number) => (binary ? Math.exp(x) : x);
  const scale = (x: number) => (binary ? pct(logistic(x)) : x);
  const ci = (lo: number, hi: number) =>
    binary ? `${pct(logistic(lo))} – ${pct(logistic(hi))}` : `${lo.toFixed(2)} – ${hi.toFixed(2)}`;
  const span = (lo: number, hi: number) => `[${lo.toFixed(2)}, ${hi.toFixed(2)}]`;
  const term = (f: MaihdaResult['main']['fixed'][number]) => {
    if (f.variable === null) return 'Intercept';
    const i = r.strata.indexOf(f.variable);
    const at = i < 0 ? -1 : r.levels[i].indexOf(f.level ?? '');
    const ref = i < 0 ? '' : r.labels[i][0];
    return `${f.variable}: ${at < 0 ? f.level : r.labels[i][at]} (vs ${ref})`;
  };
  const fixedRows: Row[] = r.main.fixed.map((f) => {
    const nul = f.variable === null ? r.null.fixed[0] : null;
    return [
      c(term(f)),
      c(nul ? est(nul.est) : ''),
      c(nul ? span(est(nul.lo), est(nul.hi)) : ''),
      c(est(f.est)),
      c(span(est(f.lo), est(f.hi))),
    ];
  });
  const variance = (label: string, a: MaihdaResult['main']['between'] | null, b: typeof a): Row => [
    c(label),
    c(a ? a.est : ''),
    c(a ? span(a.lo, a.hi) : ''),
    c(b ? b.est : ''),
    c(b ? span(b.lo, b.hi) : ''),
  ];
  const summaryRows: Row[] = [
    variance('Between-stratum variance', r.null.between, r.main.between),
    ...(binary ? [] : [variance('Within-stratum variance', r.null.within, r.main.within)]),
    [c('VPC'), c(pct(r.null.vpc)), c(''), c(pct(r.main.vpc)), c('')],
    [c('PCV'), c(''), c(''), c(pct(r.pcv)), c('')],
    ...(binary && r.null.auc !== null && r.main.auc !== null
      ? [[c('AUC'), c(r.null.auc), c(''), c(r.main.auc), c('')] as Row]
      : []),
  ];
  const order = [...r.strataRows].sort((a, b) => a.main.total - b.main.total);
  const strataRows: Row[] = order.map((s) => [
    c(stratumName(r, s)),
    c(s.n, '', 0),
    c(binary ? pct(s.observed) : s.observed),
    c(scale(s.null.total)),
    c(scale(s.main.total)),
    c(ci(s.main.lo, s.main.hi)),
    c(scale(s.main.xb)),
    c(s.main.u, Math.abs(s.main.u) > 1.96 * s.main.uSd ? 'warn' : ''),
  ]);
  const flagged = interactionStrata(r);
  const what = binary ? 'the probability of' : 'the mean of';
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        {r.outcome} in {r.nStrata} strata of {r.strata.join(' × ')}, N = {r.n} (lme4{' '}
        {r.engine.version}).
      </p>
      <p className="hint">
        In words: {pct(r.null.vpc)} of the differences in {r.outcome} between people lie between the
        strata (the null model’s VPC). The main effects of {r.strata.join(', ')} explain{' '}
        {pct(r.pcv)} of those between-stratum differences (PCV); the rest, {pct(1 - r.pcv)}, is what
        the additive effects miss: interactions.
        {binary && r.null.auc !== null
          ? ` The strata tell people with ${r.outcome} = 1 from those without with an AUC of ${r.null.auc.toFixed(2)} (0.5: no better than chance; 1: perfectly).`
          : ''}
      </p>
      <Table
        title="Strata sizes"
        file="maihda-sizes"
        columns={['People per stratum', 'Strata']}
        rows={r.sizes.map((s) => [c(s.label), c(s.count, '', 0)])}
        note="Small strata borrow strength from the rest: their predictions are pulled towards what the model expects (shrinkage), more so the smaller they are."
      />
      <Table
        title={binary ? 'Models: odds ratios' : 'Models: coefficients'}
        file="maihda-fixed"
        columns={['', 'Null model', '95% CI', 'Main-effects model', '95% CI']}
        rows={fixedRows}
        note={
          binary
            ? 'Odds ratios of the logistic random-intercept models (the intercept: the odds of the reference stratum). Each category is compared with its variable’s first category, the others held fixed.'
            : 'Coefficients of the linear random-intercept models (the intercept: the mean of the reference stratum). Each category is compared with its variable’s first category, the others held fixed.'
        }
      />
      <Table
        title="Variances, VPC, PCV"
        file="maihda-variances"
        columns={['', 'Null model', '95% CI', 'Main-effects model', '95% CI']}
        rows={summaryRows}
        note={`VPC (variance partition coefficient): the between-stratum share of the total variance${binary ? ', on the latent scale (the individual variance is π²/3 = 3.29)' : ''}. PCV (proportional change in variance): the share of the null model’s between-stratum variance that the main effects explain. ${binary ? 'AUC: the area under the ROC curve of each person’s predicted probability (their stratum’s), how well the model tells people with the outcome from people without it. ' : ''}Variance intervals are Wald intervals on the log standard deviation.`}
      />
      <Table
        title="Strata, from lowest to highest prediction"
        file="maihda-strata"
        columns={[
          'Stratum',
          'N',
          'Observed',
          'Null model',
          'Main-effects model',
          '≈ 95% CI',
          'Additive part',
          `Interaction part${binary ? ' (logit)' : ''}`,
        ]}
        rows={strataRows}
        note={`Each stratum’s predicted ${binary ? 'probability' : 'mean'}: in the null model its observed ${binary ? 'proportion' : 'mean'} pulled towards the overall one; in the main-effects model the additive part (what the main effects predict) plus the interaction part (the stratum’s random effect, its posterior mean). Highlighted: interaction parts whose interval (± 1.96 posterior SD) excludes zero. The CI is approximate: ± 1.96 √(SE of the additive part² + posterior variance of the interaction part)${binary ? ', on the logit scale' : ''}.`}
      />
      <p className="hint">
        {flagged.length
          ? `${flagged.length} ${flagged.length === 1 ? 'stratum differs' : 'strata differ'} from what the main effects predict for ${what} ${r.outcome}: ${flagged
              .slice(0, 6)
              .map((s) => `${stratumName(r, s)} (${s.main.u > 0 ? 'higher' : 'lower'})`)
              .join('; ')}${flagged.length > 6 ? '; …' : ''}.`
          : `No stratum’s interaction part is clearly away from zero: the main effects describe ${what} ${r.outcome} in every stratum.`}
      </p>
    </div>
  );
}

/** Columns with more distinct values than a set of categories has. */
function tooMany(data: Dataset, cols: string[]): string | null {
  for (const n of cols) {
    const k = data.names.indexOf(n);
    if (k < 0) continue;
    const seen = new Set<number>();
    for (const v of data.cols[k]) {
      if (!Number.isNaN(v)) seen.add(v);
      if (seen.size > MAX_MAIHDA_CATEGORIES) return n;
    }
  }
  return null;
}

function maihdaBlocked(o: MaihdaOptions, ctx: AnalysisCtx): string | null {
  if (!o.outcome) return 'Choose the outcome.';
  if (o.strata.length < 2) return 'Choose at least two variables to cross into strata.';
  if (o.strata.length > MAX_MAIHDA_VARIABLES)
    return `Choose at most ${MAX_MAIHDA_VARIABLES} variables to cross into strata.`;
  if (o.strata.includes(o.outcome)) return 'The outcome cannot also define the strata.';
  const missing = missingColumns(ctx, [o.outcome, ...o.strata], 'MAIHDA');
  if (missing) return missing;
  const d = rawData(ctx);
  const wide = d && tooMany(d, o.strata);
  if (wide)
    return `${wide} has more than ${MAX_MAIHDA_CATEGORIES} different values: strata are combinations of categories.`;
  return null;
}

export const maihdaAnalysis: AnalysisType<MaihdaOptions, MaihdaView> = {
  id: 'maihda',
  title: 'Intersectional MAIHDA',
  sub: 'strata of crossed categories as a multilevel model: VPC, PCV, interactions, AUC (lme4)',
  group: 'Regression and causal inference',
  defaults: () => ({ outcome: '', strata: [], family: 'gaussian' }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          outcome: name(raw.outcome) ?? '',
          strata: names(raw.strata),
          family: oneOf<MaihdaFamily>(raw.family, ['gaussian', 'binomial'], 'gaussian'),
        }
      : null,
  Options: MaihdaForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={maihdaPicture(options)}
      idPrefix="maihda"
      empty="Choose the outcome and at least two variables to cross into strata."
      shapes="Boxes: the outcome and the variables crossed into strata; the circle u: the strata’s random intercept."
    />
  ),
  View: ({ result }) => (
    <>
      <MaihdaCharts r={result} />
      <MaihdaTables r={result} />
    </>
  ),
  blocked: maihdaBlocked,
  fingerprint: (o, ctx) => columnsFingerprint(ctx, [o.outcome, ...o.strata], [o.family]),
  run: async (o, ctx) => {
    const { maihdaR } = await import('../rengine/maihda');
    return withLabels(await maihdaR(rawData(ctx)!, o), ctx.data, ctx.info);
  },
  script: async (o, ctx) => (await import('../rengine/maihda')).maihdaScriptR(rawData(ctx)!, o),
  summary: (o) => `${o.outcome || '…'} by ${o.strata.join(' × ') || '…'}`,
};
