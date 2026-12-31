// Informative hypotheses on group means (R/hypotheses.R, ps_hyp_means): the means of an outcome in the groups of
// one factor, or the cells of two, estimated by lm without an intercept, and order-restricted hypotheses on them
// ("group1 > group2 > group3") weighed by bain's Bayes factors and restriktor's GORIC, as in the tutorial of
// Hoijtink, Mulder, van Lissa & Gu (2019).

import { hypothesisErrors } from '../model/hypothesis';
import type { HypComparison, HypMethod, HypResult } from '../rengine/hypotheses';
import { meanNames } from '../rengine/hypotheses';
import { c, Table } from '../components/results/Table';
import { fmt } from '../format';
import {
  Choice,
  clampNum,
  ColumnSelect,
  columnsFingerprint,
  Hint,
  isObj,
  missingColumns,
  name,
  NumField,
  oneOf,
  rawData,
} from './common';
import { BainTables, GoricaTables } from './hypotheses';
import type { AnalysisCtx, AnalysisType } from './types';
import { HypMeansCharts } from './cardCharts';

export interface HypMeansOptions {
  outcome: string;
  /** One factor, or two (their cells). */
  factors: string[];
  text: string;
  method: HypMethod;
  comparison: HypComparison;
  fraction: number;
}

/** The ledger's modes of this card (src/validation/cards.ts). */
export const HYPMEANS_MODES = ['bain', 'gorica'] as const;

const METHODS = [
  ['gorica', 'GORIC'],
  ['bain', 'Bayes factors'],
  ['both', 'Both'],
] as const;
const COMPARISONS = [
  ['complement', 'Complement'],
  ['unconstrained', 'Unconstrained'],
  ['none', 'Each other'],
] as const;
const lines = (t: string) =>
  t
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const engine = () => import('../rengine/hypotheses');
const NoData = () => <div className="empty-results">Import raw data first.</div>;

/** The names of the means the hypotheses can use, from the data (empty without data or factors). */
export function hypMeanLabels(o: HypMeansOptions, ctx: Pick<AnalysisCtx, 'data'>): string[] {
  const d = rawData(ctx as AnalysisCtx);
  if (!d || !o.factors.length || o.factors.some((f) => !d.names.includes(f))) return [];
  return meanNames(d, o.factors);
}

const inputOf = (o: HypMeansOptions, ctx: AnalysisCtx) => ({
  ...o,
  standardized: false,
  seed: ctx.settings.seed,
});

function HypMeansView({ r }: { r: HypResult }) {
  return (
    <div className="tables">
      <Table
        title="Group means"
        file="hypothesis-means"
        columns={['Name', 'Group', 'Mean', 'Std. error']}
        rows={r.estimates.map((e) => [c(e.label), c(e.what), c(e.est), c(e.se)])}
        note={`The means by lm without an intercept (N = ${r.n}${r.sigma !== undefined ? `; residual SD ${fmt(r.sigma)}, pooled over the groups as in ANOVA` : ''}). The hypotheses name the means by the names in the first column.`}
      />
      {r.gorica && <GoricaTables g={r.gorica} names={r.hypotheses} />}
      {r.bain && (
        <BainTables
          b={r.bain}
          names={r.hypotheses}
          prior={`the prior from a fraction of each group’s own data (fraction ${r.bain.fraction}; Hoijtink, Gu & Mulder 2019)`}
        />
      )}
      <p className="hint">
        {[r.gorica ? 'GORIC: restriktor::goric' : '', r.bain ? 'Bayes factors: bain::bain' : '']
          .filter(Boolean)
          .join('; ')}{' '}
        on the lm fit ({r.engine.package} {r.engine.version}). The penalty and the inequality parts
        of the Bayes factors are computed by simulation: the seed comes from the project settings,
        so a rerun gives the same values. State hypotheses before seeing the means.
      </p>
    </div>
  );
}

export const hypMeansAnalysis: AnalysisType<HypMeansOptions, HypResult> = {
  id: 'hypmeans',
  title: 'Informative hypotheses on group means',
  sub: 'order-restricted hypotheses on the means of groups (group1 > group2 > group3) by Bayes factors and GORIC weights (bain, restriktor)',
  group: 'Basic statistics',
  cardTitle: (o) => `Informative hypotheses${o.outcome ? `: ${o.outcome}` : ''}`,
  defaults: () => ({
    outcome: '',
    factors: [],
    text: '',
    method: 'both',
    comparison: 'complement',
    fraction: 1,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          outcome: name(raw.outcome),
          factors: (Array.isArray(raw.factors) ? raw.factors : [])
            .map((f) => name(f))
            .filter(Boolean)
            .slice(0, 2),
          text: name(raw.text, 5000),
          method: oneOf(raw.method, ['gorica', 'bain', 'both'] as const, 'both'),
          comparison: oneOf(
            raw.comparison,
            ['complement', 'unconstrained', 'none'] as const,
            'complement',
          ),
          fraction: clampNum(raw.fraction, 1, 3, 1, true),
        }
      : null,
  Options: ({ options: o, set, ctx, disabled }) => {
    const d = rawData(ctx);
    if (!d) return <NoData />;
    const labels = hypMeanLabels(o, ctx);
    const setFactor = (k: 0 | 1) => (f: string) => {
      const next = [...o.factors];
      next[k] = f;
      set({ ...o, factors: next.filter(Boolean) });
    };
    return (
      <fieldset className="card-options" disabled={disabled}>
        <Hint>
          Theory often predicts an order of the group means (“the obedient person is rated highest,
          then the rebel after self-affirmation, then the rebel”) rather than “not all equal”. Write
          each hypothesis on its own line over the means’ names, constraints joined by & (group1
          &gt; group2 &gt; group3; group1 = group2 &gt; group3; differences such as group1 − group2
          &gt; group3 − group4 too).
        </Hint>
        <ColumnSelect
          id="hm-y"
          label="Outcome"
          value={o.outcome}
          columns={d.names}
          exclude={o.factors}
          onChange={(outcome) => set({ ...o, outcome })}
        />
        <div className="row2">
          <ColumnSelect
            id="hm-f1"
            label="Groups"
            value={o.factors[0] ?? ''}
            columns={d.names}
            exclude={[o.outcome, o.factors[1] ?? '']}
            onChange={setFactor(0)}
          />
          <ColumnSelect
            id="hm-f2"
            label="Second factor (cells)"
            value={o.factors[1] ?? ''}
            columns={d.names}
            exclude={[o.outcome, o.factors[0] ?? '']}
            optional="None"
            onChange={setFactor(1)}
          />
        </div>
        <div className="field">
          <label htmlFor="hm-text">Hypotheses (one per line)</label>
          <textarea
            id="hm-text"
            className="input"
            rows={Math.max(2, Math.min(8, lines(o.text).length + 1))}
            value={o.text}
            placeholder={labels.length > 1 ? `${labels[0]} > ${labels[1]}` : 'group1 > group2'}
            spellCheck={false}
            onChange={(e) => set({ ...o, text: e.target.value })}
          />
          <div className="hint">
            {labels.length
              ? `The means: ${labels.join(', ')}.`
              : 'Choose the groups: the means are named after the factor and its levels (group1, group2, …).'}
          </div>
        </div>
        <Choice
          label="Evaluate by"
          value={o.method}
          options={METHODS}
          onChange={(method) => set({ ...o, method })}
        />
        {o.method !== 'bain' && (
          <Choice
            label="GORIC: compare with"
            value={o.comparison}
            options={COMPARISONS}
            onChange={(comparison) => set({ ...o, comparison })}
            hint="one hypothesis: its complement (recommended) or the unconstrained hypothesis; several: the unconstrained hypothesis or each other."
          />
        )}
        {o.method !== 'gorica' && (
          <NumField
            id="hm-fraction"
            label="bain: fraction of each group’s data in the prior"
            value={o.fraction}
            lo={1}
            hi={3}
            int
            onChange={(fraction) => set({ ...o, fraction })}
          />
        )}
      </fieldset>
    );
  },
  View: ({ result }) => (
    <>
      <HypMeansCharts r={result} />
      <HypMeansView r={result} />
    </>
  ),
  blocked: (o, ctx) => {
    if (!o.outcome) return 'Choose the outcome.';
    if (!o.factors.length) return 'Choose the groups.';
    const missing = missingColumns(ctx, [o.outcome, ...o.factors], 'Informative hypotheses');
    if (missing) return missing;
    const labels = hypMeanLabels(o, ctx);
    if (labels.length < 2) return 'The groups need at least two levels.';
    if (!o.text.trim()) return `Write a hypothesis over the means (${labels.join(', ')}).`;
    const err = hypothesisErrors(o.text, new Set(labels), o.method !== 'gorica')[0];
    if (err) return err;
    const n = lines(o.text).length;
    if (o.method !== 'bain' && o.comparison === 'complement' && n > 1)
      return 'The comparison with the complement is for one hypothesis: with several, compare them with the unconstrained hypothesis or with each other.';
    if (o.method !== 'bain' && o.comparison === 'none' && n < 2)
      return 'With one hypothesis, compare it with its complement or the unconstrained hypothesis.';
    return null;
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(
      ctx,
      [o.outcome, ...o.factors],
      [o.text, o.method, o.comparison, o.fraction, ctx.settings.seed],
    ),
  run: async (o, ctx) => (await engine()).hypMeansR(rawData(ctx)!, inputOf(o, ctx)),
  script: async (o, ctx) => (await engine()).hypMeansScriptR(rawData(ctx)!, inputOf(o, ctx)),
  summary: (o) => {
    const count = lines(o.text).length;
    const method = METHODS.find(([m]) => m === o.method)![1];
    return `${o.outcome || '…'} by ${o.factors.join(' × ') || '…'} · ${count} hypothes${count === 1 ? 'is' : 'es'}, ${method}`;
  },
};
