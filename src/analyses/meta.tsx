// Meta-analysis card: one row per study (or per effect size, in a three-level model), effect sizes given or computed
// from summary data, an equal- or random-effects model, meta-regression, publication bias and influence diagnostics
// (metafor; rengine/meta.ts). It needs no raw case data: the studies' summaries are the data.

import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { fmt, fmtP, pIs } from '../format';
import { qnorm } from '../engine/stats';
import {
  META_MEASURES,
  META_METHODS,
  META_ROLE_LABELS,
  measureTransf,
  metaColumns,
  metaRoles,
  type MetaEggerModel,
  type MetaHeterogeneityCi,
  type MetaSjStart,
  type MetaInput,
  type MetaSeType,
  type MetaPredictionInterval,
  type MetaSubgroupTau2,
  type MetaSmdVariance,
  type MetaWeighting,
  type MetaZeroCells,
  COUNT_MEASURES,
  sampleSizeWeights,
  type MetaTrimfillEstimator,
  type MetaMeasure,
  type MetaMethod,
  type MetaResult,
  type MetaTransf,
} from '../rengine/meta';
import {
  Choice,
  ColumnSelect,
  columnsFingerprint,
  flag,
  Hint,
  isObj,
  missingColumns,
  name,
  names,
  oneOf,
  rawData,
} from './common';
import { ForestPlot, FunnelPlot } from './metaCharts';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

export interface MetaOptions {
  measure: MetaMeasure;
  /** role → column (escalc's argument names). */
  columns: Record<string, string>;
  varType: 'vi' | 'sei';
  method: MetaMethod;
  knha: boolean;
  /** t tests on k − p df, the standard errors not adjusted (metafor's test = "t"; SAS PROC MIXED's). */
  tTest: boolean;
  /** Given effect sizes (GEN): the scale they are on, for the back-transformed pooled estimate. */
  transf: MetaTransf;
  moderators: string[];
  categorical: string[];
  cluster: string;
  /** Three-level standard errors: metafor's (variances as known) or metaSEM's (full observed information). */
  seType: MetaSeType;
  /** A two-level random-effects model's τ², τ, I² and H² intervals: Q-profile or profile likelihood. */
  heterogeneityCi: MetaHeterogeneityCi;
  sjStart: MetaSjStart;
  label: string;
  bias: boolean;
  /** Egger's test: metafor's meta-regression ('rma') or Egger et al.'s (1997) weighted regression ('lm'). */
  eggerModel: MetaEggerModel;
  /** Trim-and-fill's estimator of the number of missing studies (Duval & Tweedie 2000). */
  trimfillEstimator: MetaTrimfillEstimator;
  /** SMD: Hedges' large-sample variance of g (metafor) or J²·V_d (Borenstein et al.). */
  smdVariance: MetaSmdVariance;
  /** Two-level random effects: metafor's prediction interval or Riley et al.'s (t, k − 2 df). */
  predictionInterval: MetaPredictionInterval;
  /** One categorical moderator: τ² pooled over the subgroups (meta-regression) or one per subgroup. */
  subgroupTau2: MetaSubgroupTau2;
  /** Proportions and correlations: inverse-variance or sample-size weights (Zhou et al. 1999). */
  weighting: MetaWeighting;
  /** Counts: ½ added to a study with a zero cell (metafor) or the counts as they are. */
  zeroCells: MetaZeroCells;
  influence: boolean;
}
type Result = MetaResult & { input: MetaInput };

const MEASURE_IDS = Object.keys(META_MEASURES) as MetaMeasure[];
const METHOD_IDS = META_METHODS.map(([id]) => id);
const TRANSFS = ['none', 'exp', 'ztor', 'ilogit'] as const;
const ROLES = Object.keys(META_ROLE_LABELS);

/** The card's statistically distinct modes (validation/cards.ts). */
export const META_MODES = [
  ...MEASURE_IDS.map((m) => `measure:${m}`),
  'measure:GEN:sei',
  ...METHOD_IDS.map((m) => `method:${m}`),
  'knha',
  'ttest',
  'moderators',
  'categorical',
  'subgroupTau2:separate',
  'threelevel',
  'threelevel:fullse',
  'fullse',
  'hetci:PL',
  'hetci:SATT',
  'hetci:SJ',
  'sjstart:HE',
  'smdvariance:LS2',
  'weights:n',
  'zerocells:none',
  'pi:riley',
  'pi:simple',
  'bias',
  'bias:egger:lm',
  'bias:trimfill:R0',
  'bias:trimfill:Q0',
  'influence',
] as const;

function MetaOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<MetaOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  if (!columns.length) {
    return (
      <div className="empty-results">
        Import the studies first: one row per study, with its effect size and variance, or its
        summary data (means, SDs and ns; event counts; correlations; proportions).
      </div>
    );
  }
  const roles = metaRoles(o);
  const taken = roles.map((r) => o.columns[r] ?? '').filter(Boolean);
  const setColumn = (role: string, column: string) =>
    set({ ...o, columns: { ...o.columns, [role]: column } });
  const toggleCategorical = (m: string, on: boolean) => {
    const rest = o.categorical.filter((x) => x !== m);
    set({ ...o, categorical: on ? [...rest, m] : rest });
  };
  const twoLevel = !o.cluster;
  const nWeights = sampleSizeWeights({
    ...o,
    subgroupTau2: separateTau2(o) ? 'separate' : 'pooled',
  });
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>
        Pools the studies’ effects (metafor, Viechtbauer 2010): each row is a study, with its effect
        size and sampling variance, or the summary data the effect size is computed from (escalc).
      </Hint>
      <div className="field">
        <label htmlFor="meta-measure">Effect size</label>
        <select
          id="meta-measure"
          className="select"
          value={o.measure}
          onChange={(e) => set({ ...o, measure: e.target.value as MetaMeasure })}
        >
          {MEASURE_IDS.map((m) => (
            <option key={m} value={m}>
              {META_MEASURES[m].label}
            </option>
          ))}
        </select>
      </div>
      {o.measure === 'GEN' && (
        <Choice
          label="Precision given as"
          value={o.varType}
          onChange={(varType) => set({ ...o, varType })}
          options={
            [
              ['vi', 'Variances'],
              ['sei', 'Standard errors'],
            ] as const
          }
        />
      )}
      <div className="row2">
        {roles.map((role) => (
          <ColumnSelect
            key={role}
            id={`meta-${role}`}
            label={META_ROLE_LABELS[role]}
            value={o.columns[role] ?? ''}
            columns={columns}
            exclude={taken.filter((x) => x !== o.columns[role])}
            onChange={(v) => setColumn(role, v)}
          />
        ))}
      </div>
      {o.measure === 'SMD' && (
        <Choice
          label="Variance of Hedges’ g"
          value={o.smdVariance}
          onChange={(smdVariance) => set({ ...o, smdVariance })}
          options={
            [
              ['LS', 'Large-sample, 1/n₁ + 1/n₂ + g²/(2N) (Hedges 1981; metafor)'],
              ['LS2', 'J² × variance of d (Borenstein et al. 2009, eq. 4.24)'],
            ] as const
          }
        />
      )}
      {o.measure === 'GEN' && (
        <Choice
          label="The effect sizes are"
          value={o.transf}
          onChange={(transf) => set({ ...o, transf })}
          options={
            [
              ['none', 'As they are'],
              ['exp', 'Log ratios'],
              ['ztor', 'Fisher’s z'],
              ['ilogit', 'Logits'],
            ] as const
          }
          hint="Log ratios, Fisher’s z and logits are also reported back-transformed (ratio, correlation, proportion)."
        />
      )}
      <ColumnSelect
        id="meta-label"
        label="Study labels (optional)"
        value={o.label}
        columns={columns}
        optional="Row numbers"
        onChange={(label) => set({ ...o, label })}
      />
      <div className="row2">
        <div className="field">
          <label htmlFor="meta-method">Model</label>
          <select
            id="meta-method"
            className="select"
            value={o.method}
            onChange={(e) => set({ ...o, method: e.target.value as MetaMethod })}
          >
            {META_METHODS.map(([id, label]) => (
              <option key={id} value={id} disabled={!twoLevel && id !== 'REML' && id !== 'ML'}>
                {id === 'FE' ? label : `Random effects: ${label}`}
              </option>
            ))}
          </select>
        </div>
        <ColumnSelect
          id="meta-cluster"
          label="Three-level: effect sizes nested in (optional)"
          value={o.cluster}
          columns={columns}
          exclude={[...taken, ...o.moderators]}
          optional="None: one effect per study"
          onChange={(cluster) => set({ ...o, cluster })}
        />
      </div>
      {(!twoLevel || o.method === 'ML' || o.seType === 'full') && (
        <div className="field">
          <label htmlFor="meta-se">Standard errors</label>
          <select
            id="meta-se"
            value={o.seType}
            disabled={disabled}
            onChange={(e) => set({ ...o, seType: e.target.value as MetaSeType })}
          >
            <option value="conditional">Variance components taken as known (metafor)</option>
            <option value="full">Full observed information (metaSEM)</option>
          </select>
          <div className="hint">
            metafor treats the variance components as known; metaSEM’s full observed information
            (Cheung 2015, ML) also allows for their uncertainty.
          </div>
        </div>
      )}
      {twoLevel && o.method === 'SJ' && (
        <div className="field">
          <label htmlFor="meta-sjstart">Sidik–Jonkman starting value</label>
          <select
            id="meta-sjstart"
            value={o.sjStart}
            disabled={disabled}
            onChange={(e) => set({ ...o, sjStart: e.target.value as MetaSjStart })}
          >
            <option value="crude">Crude (metafor; MV)</option>
            <option value="HE">Hedges’ estimate (MVvc)</option>
          </select>
          <div className="hint">
            The crude start is var(y)·(k − 1)/k, as metafor (Sidik &amp; Jonkman’s MV); the other
            starts from Hedges’ estimate (Sidik &amp; Jonkman’s MVvc, 2007).
          </div>
        </div>
      )}
      {twoLevel && o.method !== 'FE' && (
        <div className="field">
          <label htmlFor="meta-hetci">Heterogeneity intervals</label>
          <select
            id="meta-hetci"
            value={o.heterogeneityCi}
            disabled={disabled}
            onChange={(e) => set({ ...o, heterogeneityCi: e.target.value as MetaHeterogeneityCi })}
          >
            <option value="QP">Q-profile (metafor)</option>
            <option value="PL">Profile likelihood (metaSEM)</option>
            <option value="SATT">Satterthwaite (SAS PROC MIXED)</option>
            <option value="SJ">Sidik &amp; Jonkman (2005)</option>
          </select>
          <div className="hint">
            The profile likelihood (metaSEM; Cheung 2015) and Satterthwaite intervals (SAS PROC
            MIXED) take ML or REML; Sidik &amp; Jonkman’s (2005) goes with the SJ estimator.
          </div>
        </div>
      )}
      {twoLevel && o.method !== 'FE' && (
        <Choice
          label="Prediction interval"
          value={o.predictionInterval}
          onChange={(predictionInterval) => set({ ...o, predictionInterval })}
          options={
            [
              ['default', 'Normal quantile (metafor)'],
              ['riley', 't with k − 2 df (Higgins et al. 2009; Riley et al. 2011)'],
              ['simple', 'μ ± z·τ, the true effects only (Raudenbush 2009)'],
            ] as const
          }
        />
      )}
      {twoLevel && (
        <label className="check">
          <input
            type="checkbox"
            checked={o.knha}
            onChange={(e) => set({ ...o, knha: e.target.checked, tTest: false })}
          />{' '}
          Knapp–Hartung adjustment (t and F tests; better coverage with few studies)
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={o.tTest}
          onChange={(e) => set({ ...o, tTest: e.target.checked, knha: false })}
        />{' '}
        t and F tests on k − p df, standard errors not adjusted (as SAS PROC MIXED)
      </label>
      <OrderedPicker
        label="Moderators: meta-regression (optional)"
        columns={columns.filter((n) => !taken.includes(n) && n !== o.cluster)}
        value={o.moderators}
        onChange={(moderators) => set({ ...o, moderators })}
      />
      {o.moderators.map((m) => (
        <label className="check" key={m}>
          <input
            type="checkbox"
            checked={o.categorical.includes(m)}
            onChange={(e) => toggleCategorical(m, e.target.checked)}
          />{' '}
          {m} is categorical (dummy-coded, first category as reference)
        </label>
      ))}
      {subgroupModel(o) && o.method !== 'FE' && (
        <Choice
          label="Subgroups: τ²"
          value={o.subgroupTau2}
          onChange={(subgroupTau2) => set({ ...o, subgroupTau2 })}
          options={
            [
              ['pooled', 'One τ² for all subgroups (meta-regression)'],
              ['separate', 'A separate τ² in each subgroup (Borenstein et al. 2021, ch. 21)'],
            ] as const
          }
        />
      )}
      {COUNT_MEASURES.includes(o.measure) && (
        <Choice
          label="Studies with a zero cell"
          value={o.zeroCells}
          onChange={(zeroCells) => set({ ...o, zeroCells })}
          options={
            [
              ['half', 'Add ½ to their cells (metafor)'],
              ['none', 'No correction (counts as they are)'],
            ] as const
          }
        />
      )}
      {(o.measure === 'PR' || o.measure === 'PLO' || o.measure === 'ZCOR') &&
        twoLevel &&
        o.seType !== 'full' &&
        !separateTau2(o) && (
          <Choice
            label="Weights"
            value={o.weighting}
            onChange={(weighting) => set({ ...o, weighting })}
            options={
              [
                ['inverse', 'Inverse variances (metafor)'],
                ['n', 'Sample sizes, Zhou et al.’s (1999) weighted average'],
              ] as const
            }
          />
        )}
      <label className="check">
        <input
          type="checkbox"
          checked={o.bias && !nWeights}
          disabled={o.moderators.length > 0 || !twoLevel || nWeights}
          onChange={(e) => set({ ...o, bias: e.target.checked })}
        />{' '}
        Publication bias: Egger’s test, rank correlation, trim-and-fill, PET-PEESE
        {nWeights
          ? ' (inverse-variance weights)'
          : (o.moderators.length > 0 || !twoLevel) && ' (models without moderators, two levels)'}
      </label>
      {o.bias && !nWeights && o.moderators.length === 0 && twoLevel && (
        <>
          <Choice
            label="Egger’s test"
            value={o.eggerModel}
            options={[
              ['rma', 'Meta-regression on the standard error'],
              ['lm', 'Weighted regression (Egger et al. 1997)'],
            ]}
            onChange={(eggerModel) => set({ ...o, eggerModel })}
            hint={
              o.eggerModel === 'lm'
                ? 'The test as Egger et al. (1997) ran it: weighted least squares of the effect sizes on their standard errors, the residual variance estimated (regtest, model = "lm"). Gives the p values most papers quote.'
                : 'The standard error added as a moderator of the fitted model, its heterogeneity kept (regtest’s default, model = "rma"); Sterne & Egger (2005) describe both.'
            }
          />
          <Choice
            label="Trim-and-fill estimator"
            value={o.trimfillEstimator}
            options={[
              ['L0', 'L0'],
              ['R0', 'R0'],
              ['Q0', 'Q0'],
            ]}
            onChange={(trimfillEstimator) => set({ ...o, trimfillEstimator })}
            hint="Duval & Tweedie’s (2000) estimators of the number of missing studies: L0 (the default, from the rank sum), R0 (from the rightmost run of ranks), or Q0 (which they found to overestimate)."
          />
        </>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={o.influence}
          disabled={!twoLevel}
          onChange={(e) => set({ ...o, influence: e.target.checked })}
        />{' '}
        Influence diagnostics: Cook’s distance, studentised residuals, leave-one-out
        {!twoLevel && ' (two-level models)'}
      </label>
    </fieldset>
  );
}

/** The interval of an estimate as text. */
const ci = (lo: number, hi: number) => `[${fmt(lo)}, ${fmt(hi)}]`;

function StatCards({ items }: { items: [string, string][] }) {
  return (
    <div className="stat-cards">
      {items.map(([k, v]) => (
        <div className="stat-card" key={k}>
          <div className="k">{k}</div>
          <div className="v">{v}</div>
        </div>
      ))}
    </div>
  );
}

/** One categorical moderator in a two-level model: a subgroup analysis. */
function subgroupModel(o: MetaOptions): boolean {
  return !o.cluster && o.moderators.length === 1 && o.categorical.includes(o.moderators[0]);
}

/** The model as words, for the paragraph under the numbers. */
function modelText(r: MetaResult): string {
  const method = META_METHODS.find(([id]) => id === r.method)?.[1] ?? r.method;
  const model =
    r.method === 'FE'
      ? 'equal-effects model'
      : `random-effects model (τ² by ${method}${r.sjStart === 'HE' ? ', started from Hedges’ estimate' : ''})`;
  const what = r.threeLevel
    ? `three-level ${model}`
    : r.subgroups?.tau2 === 'separate'
      ? `${model} in each subgroup with its own τ², the subgroup means compared by a fixed-effect meta-regression`
      : model;
  const test = r.knha
    ? '; Knapp–Hartung t and F tests'
    : r.tTest
      ? '; t and F tests on k − p df (standard errors not adjusted)'
      : '';
  const se =
    r.seType === 'full'
      ? '; standard errors from the observed information of all parameters, as metaSEM (Cheung 2015)'
      : '';
  return `${r.k} effect sizes, ${what}${test}${se} (${r.engine.package} ${r.engine.version}).`;
}

function heterogeneityRows(r: Result): Row[] {
  const h = r.heterogeneity;
  const qRow: Row = [c('Q (residual heterogeneity)'), c(r.Q), c(`df = ${r.Qdf}`), pCell(r.Qp)];
  if (r.threeLevel) {
    const levels = h.levels ?? [];
    const sigma2 = h.sigma2 ?? [];
    const i2 = Array.isArray(h.I2) ? h.I2 : [];
    return [
      ...sigma2.map((s, i): Row => {
        const se = h.sigma2se?.[i];
        const z = qnorm(1 - (1 - r.input.confidence) / 2);
        return [
          c(`σ² ${levels[i] ?? i + 1}`),
          c(s),
          se === undefined
            ? c('')
            : c(`[${fmt(s - z * se)}, ${fmt(s + z * se)}] (Wald, SE ${fmt(se)})`),
          c(''),
        ];
      }),
      ...i2.map(
        (v, i): Row => [c(`I² ${levels[i] ?? i + 1} (%)`), c(v, undefined, 1), c(''), c('')],
      ),
      qRow,
    ];
  }
  const bounds = (b?: { ciLow: number; ciHigh: number } | null, d?: number) =>
    b ? c(`[${fmt(b.ciLow, d)}, ${fmt(b.ciHigh, d)}]`) : c('');
  const rows: Row[] = [];
  if (r.method !== 'FE') {
    rows.push([c('τ²'), c(h.tau2 ?? null), bounds(h.ci?.tau2), c('')]);
    rows.push([c('τ'), c(Math.sqrt(h.tau2 ?? 0)), bounds(h.ci?.tau), c('')]);
  }
  rows.push([
    c('I² (%)'),
    c(typeof h.I2 === 'number' ? h.I2 : null, undefined, 1),
    bounds(h.ci?.I2, 1),
    c(''),
  ]);
  rows.push([c('H²'), c(h.H2 ?? null), bounds(h.ci?.H2), c('')]);
  if (h.R2 !== undefined && h.R2 !== null) {
    rows.push([c('R² (%, heterogeneity explained)'), c(h.R2, undefined, 1), c(''), c('')]);
  }
  rows.push(qRow);
  return rows;
}

function SubgroupTable({ r, pct }: { r: Result; pct: number }) {
  const s = r.subgroups;
  if (!s) return null;
  const separate = s.tau2 === 'separate';
  const rows: Row[] = s.rows.map((g) => [
    c(g.level),
    c(g.k, undefined, 0),
    c(g.est),
    c(g.se),
    c(ci(g.ciLow, g.ciHigh)),
    pCell(g.p),
    c(g.Q ?? null),
    c(g.Qdf ?? null, undefined, 0),
    g.Qp === undefined ? c('') : pCell(g.Qp),
    c(r.method === 'FE' ? null : (g.tau2 ?? null), undefined, 4),
    c(g.I2 ?? null, undefined, 1),
  ]);
  const o = s.overall;
  if (o) {
    rows.push([
      c('Combined'),
      c(r.k, undefined, 0),
      c(o.est),
      c(o.se),
      c(ci(o.ciLow, o.ciHigh)),
      c(''),
      c(''),
      c(''),
      c(''),
      c(''),
      c(''),
    ]);
  }
  const tests: Row[] = [
    [c('Between subgroups'), c(s.Qbetween), c(s.QbetweenDf, undefined, 0), pCell(s.QbetweenP)],
    [c('Within subgroups'), c(s.Qwithin), c(s.QwithinDf, undefined, 0), pCell(s.QwithinP)],
  ];
  const means =
    r.method === 'FE'
      ? 'fixed-effect means'
      : separate
        ? 'each subgroup’s random-effects mean with its own τ²'
        : 'random-effects means with the model’s common τ²';
  return (
    <>
      <Table
        title="Subgroups"
        file="meta-subgroups"
        columns={[
          'Subgroup',
          'k',
          'Mean',
          'Std. error',
          `${pct}% CI`,
          'p',
          'Q',
          'df',
          'p (Q)',
          'Own τ²',
          'I² (%)',
        ]}
        rows={rows}
        note={`Means: ${means}. Q, τ² and I² of each subgroup on its own (Q with fixed-effect weights). Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, ch. 21.${o ? ' Combined: the subgroup means pooled with fixed-effect weights.' : ''}`}
      />
      <Table
        title="Comparing the subgroups"
        file="meta-subgroup-tests"
        columns={['Test', 'Q', 'df', 'p']}
        rows={tests}
        note={
          separate
            ? 'Between: the subgroup means (each with its own τ²) compared by a fixed-effect meta-regression on them. Within: the subgroups’ own Q statistics summed.'
            : 'Between: the test of the moderator (Q_M). Within: the residual heterogeneity (Q_E).'
        }
      />
    </>
  );
}

function BiasTables({ r }: { r: MetaResult }) {
  const b = r.bias;
  if (!b) return null;
  const tf = b.trimfill;
  const statName = (x: { df: number | null }) => (x.df ? `t(${x.df})` : 'z');
  // Stanley & Doucouliagos (2014): PEESE when PET's intercept is significant (5%, two-sided).
  const peese = b.pet.estP < 0.05;
  return (
    <Table
      title="Publication bias"
      file="meta-bias"
      columns={['Test', 'Statistic', 'p', 'Limit / adjusted estimate', 'CI']}
      rows={[
        [
          c(
            b.egger.model === 'lm'
              ? 'Egger’s regression test (weighted regression)'
              : 'Egger’s regression test',
          ),
          c(
            `${statName(b.egger)} = ${fmt(b.egger.stat)}` +
              (b.egger.slope !== undefined ? `; bias ${fmt(b.egger.slope)}` : ''),
          ),
          pCell(b.egger.p),
          c(b.egger.est),
          c(ci(b.egger.ciLow, b.egger.ciHigh)),
        ],
        [
          c('Rank correlation (Kendall’s τ)'),
          c(`τ = ${fmt(b.rank.tau)}`),
          pCell(b.rank.p),
          c(''),
          c(''),
        ],
        [
          c(
            `Trim-and-fill (${tf.estimator ?? 'L0'}: ${tf.k0} added on the ${tf.side}${tf.k0Se !== undefined ? `, SE ${fmt(tf.k0Se, 2)}` : ''})`,
          ),
          c(''),
          pCell(tf.p),
          c(tf.est),
          c(ci(tf.ciLow, tf.ciHigh)),
        ],
        [
          c('PET (precision-effect test)'),
          c(`${statName(b.pet)} = ${fmt(b.pet.stat)}`),
          pCell(b.pet.p),
          c(b.pet.est),
          c(ci(b.pet.ciLow, b.pet.ciHigh)),
        ],
        [
          c('PEESE (with the variance)'),
          c(`${statName(b.peese)} = ${fmt(b.peese.stat)}`),
          pCell(b.peese.p),
          c(b.peese.est),
          c(ci(b.peese.ciLow, b.peese.ciHigh)),
        ],
      ]}
      note={
        (b.egger.model === 'lm'
          ? 'Egger’s test (as Egger et al. 1997 ran it: weighted least squares of the effects on their standard errors) and the rank '
          : 'Egger’s test (metafor’s regtest: the standard error as a moderator of the model) and the rank ') +
        'correlation test small-study effects (funnel asymmetry); a small p suggests bias. Egger’s bias is the ' +
        'coefficient of the standard error (Egger et al.’s intercept in the regression of z on precision); ' +
        'the p values are two-sided. Trim-and-fill ' +
        '(Duval & Tweedie) adds the studies the asymmetry suggests are missing and re-estimates. PET and ' +
        'PEESE (Stanley & Doucouliagos 2014; weighted least squares on the standard error or the variance) ' +
        `give the effect of a study with no sampling error. PET’s intercept p = ${fmtP(b.pet.estP)}: ` +
        `by the conditional rule, ${peese ? 'PEESE' : 'PET'} is the corrected estimate.`
      }
    />
  );
}

function InfluenceTables({ r }: { r: MetaResult }) {
  if (!r.influence) return null;
  return (
    <>
      <Table
        title="Influence diagnostics"
        file="meta-influence"
        columns={[
          'Study',
          'Studentised residual',
          'DFFITS',
          'Cook’s distance',
          'Cov. ratio',
          'τ² without',
          'Hat',
          'Weight (%)',
          'Influential',
        ]}
        rows={r.influence.map((s) => [
          c(s.label),
          c(s.rstudent),
          c(s.dffits),
          c(s.cook),
          c(s.covr),
          c(s.tau2del),
          c(s.hat),
          c(s.weight, undefined, 1),
          c(s.influential ? 'yes' : '', s.influential ? 'bad' : undefined),
        ])}
        note="metafor’s influence(): a study is flagged when it is influential by any of Viechtbauer & Cheung’s (2010) cut-offs (DFFITS, Cook’s distance, covariance ratio, hat value)."
      />
      {r.influence.some((s) => s.dfbetas?.length) && (
        <Table
          title="DFBETAS"
          file="meta-dfbetas"
          columns={['Study', ...r.coefs.map((k) => k.term)]}
          rows={r.influence.map((s) => [
            c(s.label),
            ...r.coefs.map((_, j) => c(s.dfbetas?.[j] ?? null)),
          ])}
          note="The change in each coefficient when the study is left out, in units of its standard error (Viechtbauer & Cheung 2010, Eq. 20); values beyond ±1 are often taken as influential."
        />
      )}
      {r.leaveOneOut && (
        <Table
          title="Leave-one-out"
          file="meta-leave-one-out"
          columns={['Study left out', 'Estimate', 'Std. error', 'p', 'CI', 'Q', 'τ²', 'I² (%)']}
          rows={r.leaveOneOut.map((s) => [
            c(s.label),
            c(s.est),
            c(s.se),
            pCell(s.p),
            c(ci(s.ciLow, s.ciHigh)),
            c(s.Q),
            c(s.tau2),
            c(s.I2, undefined, 1),
          ])}
          note="The model refitted without each study in turn: a large shift marks a study the result depends on."
        />
      )}
    </>
  );
}

function MetaView({ r }: { r: Result }) {
  const pct = Math.round(r.input.confidence * 100);
  const p = r.pooled;
  const back = r.pooledBack;
  const items: [string, string][] = [['Studies (k)', String(r.k)]];
  if (r.weighting === 'n') items.push(['Weights', 'Sample sizes (Zhou et al. 1999)']);
  if (r.zeroCells === 'none') items.push(['Zero cells', 'No correction']);
  if (p) {
    items.push(['Pooled estimate', fmt(p.est)]);
    items.push([`${pct}% CI`, ci(p.ciLow, p.ciHigh)]);
    if (r.method !== 'FE')
      items.push([
        `${pct}% prediction interval${r.predictionInterval === 'riley' ? ' (t, k − 2 df)' : r.predictionInterval === 'simple' ? ' (μ ± z·τ)' : ''}`,
        ci(p.piLow, p.piHigh),
      ]);
    if (back) items.push(['Back-transformed', `${fmt(back.est)} ${ci(back.ciLow, back.ciHigh)}`]);
  }
  if (!r.threeLevel && typeof r.heterogeneity.I2 === 'number') {
    items.push(['I²', `${fmt(r.heterogeneity.I2, 1)}%`]);
  }
  const moderated = r.QM !== null;
  const qmText = () => {
    if (r.QM === null) return '';
    const stat = r.QMdf.length === 2 ? `F(${r.QMdf[0]}, ${r.QMdf[1]})` : `Q_M(${r.QMdf[0]})`;
    return ` Test of the moderators: ${stat} = ${fmt(r.QM, 2)}, p ${pIs(r.QMp ?? 1)}.`;
  };
  return (
    <div className="tables">
      <StatCards items={items} />
      <p className="hint" style={{ marginTop: 0 }}>
        {modelText(r)}
        {` Heterogeneity: Q(${r.Qdf}) = ${fmt(r.Q, 2)}, p ${pIs(r.Qp)}.`}
        {qmText()}
        {back && ` Back-transformed: ${backName(r.input)}.`}
      </p>
      <ForestPlot r={r} pct={pct} />
      <Table
        title={moderated ? 'Meta-regression' : 'Model'}
        file="meta-coefficients"
        columns={[
          'Term',
          'Estimate',
          'Std. error',
          r.knha || r.tTest ? 't' : 'z',
          'p',
          `${pct}% CI`,
        ]}
        rows={r.coefs.map((k) => [
          c(k.term === 'intrcpt' ? 'Intercept' : k.term),
          c(k.est),
          c(k.se),
          c(k.stat),
          pCell(k.p),
          c(ci(k.ciLow, k.ciHigh)),
        ])}
      />
      <SubgroupTable r={r} pct={pct} />
      {r.subgroups?.tau2 !== 'separate' && (
        <Table
          title="Heterogeneity"
          file="meta-heterogeneity"
          columns={['Statistic', 'Estimate', `${pct}% CI`, 'p']}
          rows={heterogeneityRows(r)}
          note={
            r.threeLevel
              ? 'Variance components of the three-level model and the share of the total variance at each level (multilevel I², Cheung 2014).'
              : `τ²: the variance of the true effects; I²: the share of the observed variance that is heterogeneity, not sampling error; H²: total over sampling variance. Confidence intervals by ${r.heterogeneityCi === 'PL' ? 'profile likelihood (confint, type = "PL"), as metaSEM’s likelihood-based intervals' : r.heterogeneityCi === 'SATT' ? 'Satterthwaite’s approximation from τ²’s standard error, as SAS PROC MIXED (Konstantopoulos 2011)' : r.heterogeneityCi === 'SJ' ? 'Sidik & Jonkman’s (2005) (k − p) τ̂² / χ²(k − p)' : 'the Q-profile method (confint)'}.${r.seType === 'full' && r.heterogeneity.tau2se !== undefined ? ` Standard error of τ² from the full observed information: ${fmt(r.heterogeneity.tau2se, 5)}.` : ''}`
          }
        />
      )}
      {!moderated && <FunnelPlot r={r} pct={pct} />}
      <BiasTables r={r} />
      <InfluenceTables r={r} />
    </div>
  );
}

/** What the back-transformed estimate is. */
function backName(i: MetaInput): string {
  const t = measureTransf(i.measure, i.transf);
  if (t === 'exp') return 'a ratio (exp)';
  if (t === 'ztor') return 'a correlation (Fisher’s z to r)';
  if (t === 'ilogit') return 'a proportion (inverse logit)';
  return '';
}

/** "factor(alloc)2" → "alloc: random" (a text column's category), or "alloc = 2". */
export function termLabel(term: string, categories?: Record<string, string[]>): string {
  const m = /^factor\((.+)\)(.+)$/.exec(term);
  if (!m) return term;
  const [, column, level] = m;
  const cats = categories?.[column];
  const code = Number(level);
  if (cats && Number.isInteger(code) && code >= 1 && code <= cats.length) {
    return `${column}: ${cats[code - 1]}`;
  }
  return `${column} = ${level}`;
}

/** A separate τ² per subgroup applies: one categorical moderator, two levels, random effects. */
const separateTau2 = (o: MetaOptions) =>
  o.subgroupTau2 === 'separate' && subgroupModel(o) && o.method !== 'FE';

export const metaInput = (o: MetaOptions, ctx: Pick<AnalysisCtx, 'settings'>): MetaInput => ({
  ...o,
  subgroupTau2: separateTau2(o) ? 'separate' : 'pooled',
  confidence: ctx.settings.confidence,
});

export const metaAnalysis: AnalysisType<MetaOptions, Result> = {
  id: 'meta',
  title: 'Meta-analysis',
  sub: 'pool studies’ effect sizes: random effects, meta-regression, three-level models, forest and funnel plots, publication bias (metafor)',
  group: 'Basic statistics',
  defaults: () => ({
    measure: 'GEN',
    columns: {},
    varType: 'vi',
    method: 'REML',
    knha: false,
    tTest: false,
    transf: 'none',
    moderators: [],
    categorical: [],
    cluster: '',
    seType: 'conditional',
    heterogeneityCi: 'QP',
    sjStart: 'crude',
    label: '',
    bias: true,
    eggerModel: 'rma',
    trimfillEstimator: 'L0',
    smdVariance: 'LS',
    predictionInterval: 'default',
    subgroupTau2: 'pooled',
    weighting: 'inverse',
    zeroCells: 'half',
    influence: false,
  }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const columns: Record<string, string> = {};
    if (isObj(raw.columns)) {
      for (const role of ROLES) {
        const v = name(raw.columns[role]);
        if (v) columns[role] = v;
      }
    }
    const moderators = names(raw.moderators);
    return {
      measure: oneOf(raw.measure, MEASURE_IDS, 'GEN'),
      columns,
      varType: oneOf(raw.varType, ['vi', 'sei'] as const, 'vi'),
      method: oneOf(raw.method, METHOD_IDS, 'REML'),
      // (a three-level card saved with the Knapp–Hartung box ran t tests: it keeps them, under their own name)
      knha: flag(raw.knha) && !name(raw.cluster),
      tTest: flag(raw.knha) ? !!name(raw.cluster) : flag(raw.tTest),
      transf: oneOf(raw.transf, TRANSFS, 'none'),
      moderators,
      categorical: names(raw.categorical).filter((m) => moderators.includes(m)),
      cluster: name(raw.cluster),
      seType: oneOf(raw.seType, ['conditional', 'full'] as const, 'conditional'),
      heterogeneityCi: oneOf(raw.heterogeneityCi, ['QP', 'PL', 'SATT', 'SJ'] as const, 'QP'),
      sjStart: oneOf(raw.sjStart, ['crude', 'HE'] as const, 'crude'),
      label: name(raw.label),
      bias: flag(raw.bias),
      eggerModel: oneOf(raw.eggerModel, ['rma', 'lm'] as const, 'rma'),
      trimfillEstimator: oneOf(raw.trimfillEstimator, ['L0', 'R0', 'Q0'] as const, 'L0'),
      smdVariance: oneOf(raw.smdVariance, ['LS', 'LS2'] as const, 'LS'),
      predictionInterval: oneOf(
        raw.predictionInterval,
        ['default', 'riley', 'simple'] as const,
        'default',
      ),
      subgroupTau2: oneOf(raw.subgroupTau2, ['pooled', 'separate'] as const, 'pooled'),
      weighting: oneOf(raw.weighting, ['inverse', 'n'] as const, 'inverse'),
      zeroCells: oneOf(raw.zeroCells, ['half', 'none'] as const, 'half'),
      influence: flag(raw.influence),
    };
  },
  Options: MetaOptionsForm,
  View: ({ result }) => <MetaView r={result} />,
  blocked: (o, ctx) => {
    const roles = metaRoles(o);
    const missing = roles.filter((r) => !o.columns[r]);
    if (missing.length) {
      return `Choose the columns: ${missing.map((r) => META_ROLE_LABELS[r]).join(', ')}.`;
    }
    const used = roles.map((r) => o.columns[r]);
    if (new Set(used).size < used.length)
      return 'Each summary-data column must be a different column.';
    if (o.moderators.some((m) => used.includes(m) || m === o.cluster)) {
      return 'Moderators must be other columns than the effect sizes and the cluster.';
    }
    if (o.cluster && used.includes(o.cluster)) {
      return 'The cluster must be another column than the effect sizes.';
    }
    if (o.cluster && o.method !== 'REML' && o.method !== 'ML') {
      return 'A three-level model is estimated by REML or ML: choose one of them.';
    }
    if (o.seType === 'full' && o.method !== 'ML') {
      return 'Standard errors from the full observed information are those of metaSEM’s ML models: choose ML.';
    }
    if (
      !o.cluster &&
      o.method !== 'FE' &&
      o.heterogeneityCi === 'PL' &&
      o.method !== 'ML' &&
      o.method !== 'REML'
    ) {
      return 'Profile-likelihood intervals of the heterogeneity need a likelihood: choose ML or REML.';
    }
    if (
      !o.cluster &&
      o.method !== 'FE' &&
      o.heterogeneityCi === 'SATT' &&
      !['ML', 'REML'].includes(o.method)
    ) {
      return 'Satterthwaite intervals of the heterogeneity need the standard error of τ² by ML or REML: choose one of them.';
    }
    if (!o.cluster && o.method !== 'FE' && o.heterogeneityCi === 'SJ' && o.method !== 'SJ') {
      return 'Sidik & Jonkman’s interval of the heterogeneity is for their estimator: choose the Sidik–Jonkman (SJ) estimator.';
    }
    if (o.knha && o.tTest)
      return 'Choose either the Knapp–Hartung adjustment or t tests without it.';
    if (separateTau2(o)) {
      if (o.knha || o.tTest || o.seType === 'full') {
        return 'With a separate τ² per subgroup the subgroups are compared by z tests: turn the Knapp–Hartung adjustment, t tests and full-information standard errors off.';
      }
      if (o.influence) {
        return 'Influence diagnostics are for one model of all studies: turn them off, or use one τ² for all subgroups.';
      }
    }
    if (o.cluster && o.knha) {
      return 'The Knapp–Hartung adjustment is not available for three-level models (experimental in metafor): choose t tests.';
    }
    if (o.seType === 'full' && o.tTest) {
      return 'Standard errors from the full observed information come with z tests: turn t tests off.';
    }
    if (o.seType === 'full' && o.knha) {
      return 'Standard errors from the full observed information come with z tests: turn the Knapp–Hartung adjustment off.';
    }
    return missingColumns(ctx, metaColumns(metaInput(o, ctx)), 'Meta-analysis');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, metaColumns(metaInput(o, ctx)), [
      JSON.stringify(o),
      ctx.settings.confidence,
    ]),
  run: async (o, ctx) => {
    const input = metaInput(o, ctx);
    const r = await (await import('../rengine/meta')).metaR(rawData(ctx)!, input);
    const categories = rawData(ctx)?.categories;
    const coefs = r.coefs.map((k) => ({ ...k, term: termLabel(k.term, categories) }));
    const column = input.moderators[0];
    const subgroups = r.subgroups && {
      ...r.subgroups,
      rows: r.subgroups.rows.map((g) => ({
        ...g,
        level: termLabel(`factor(${column})${g.level}`, categories),
      })),
    };
    return { ...r, coefs, ...(subgroups ? { subgroups } : {}), input };
  },
  script: async (o, ctx) =>
    (await import('../rengine/meta')).metaScriptR(rawData(ctx)!, metaInput(o, ctx)),
  summary: (o) => {
    const method =
      o.method === 'FE'
        ? 'equal effects'
        : `random effects (${o.method}${o.method === 'SJ' && !o.cluster && o.sjStart === 'HE' ? ', from HE' : ''})`;
    const parts = [META_MEASURES[o.measure].label, method];
    if (o.moderators.length) parts.push(`moderators: ${o.moderators.join(', ')}`);
    if (o.cluster) parts.push(`three-level by ${o.cluster}`);
    return parts.join(' · ');
  },
};
