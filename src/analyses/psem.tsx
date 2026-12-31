// Piecewise SEM (Shipley 2000, 2009; Lefcheck 2016): the observed-variable path model on the canvas fitted one
// equation at a time (lm / glm; lmer / glmer, or nlme's lme, with a random intercept for a grouping column), tested by Shipley's
// d-separation claims and Fisher's C, with AIC, AICc and standardised coefficients (piecewiseSEM; rengine/psem.ts).

import { fmt } from '../format';
import { c, pCell, Table, type Row } from '../components/results/Table';
import {
  PSEM_FAMILIES,
  PSEM_PHYLO_MODELS,
  PSEM_TREE_MAX,
  psemClaimPairs,
  psemColumns,
  psemStructure,
  type PsemFamily,
  type PsemMixed,
  type PsemPhyloModel,
  type PsemResult,
  type PsemStandardize,
  type PsemStructure,
} from '../rengine/psem';
import {
  Choice,
  ColumnSelect,
  columnsFingerprint,
  Hint,
  isObj,
  missingColumns,
  name,
  oneOf,
  rawData,
} from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

/**
 * families: per endogenous variable (data column), its family (absent: normal); group: a column whose groups get a
 * random intercept in every equation; mixed: the package of those mixed models; standardize: how non-normal
 * outcomes' coefficients are standardised.
 */
export interface PsemOptions {
  families: Record<string, PsemFamily>;
  group?: string;
  /** A second grouping column nested in `group` (e.g. trees within sites): random intercepts for both. */
  group2?: string;
  mixed: PsemMixed;
  standardize: PsemStandardize;
  /** A species column and a Newick tree: gls with a phylogenetic correlation. */
  species?: string;
  tree?: string;
  /** The evolutionary model of the phylogenetic correlation (absent: Brownian motion). */
  phyloModel?: PsemPhyloModel;
  /**
   * The response of chosen independence claims: key "a|b" (the two outcomes, as psemClaimPairs gives them), value
   * the response. Without an entry, piecewiseSEM's own choice.
   */
  responses?: Record<string, string>;
}

const pairKey = (a: string, b: string) => `${a}|${b}`;

/** The chosen responses of the structure's claims (stale entries left out), as the engine's triples. */
function responsesFor(o: PsemOptions, s: PsemStructure): [string, string, string][] {
  const out: [string, string, string][] = [];
  for (const [a, b] of psemClaimPairs(s)) {
    const r = o.responses?.[pairKey(a, b)];
    if (r === a || r === b) out.push([a, b, r]);
  }
  return out;
}

/**
 * Which variable of each unconnected pair of outcomes is the response of its independence claim. Neither is
 * implied by the diagram when neither causes the other, and the test (by a regression) depends on the choice.
 */
function ClaimResponses({
  o,
  s,
  set,
}: {
  o: PsemOptions;
  s: PsemStructure;
  set: (o: PsemOptions) => void;
}) {
  const pairs = psemClaimPairs(s);
  if (!pairs.length) return null;
  const chosen = responsesFor(o, s).length;
  const setResponse = (key: string, r: string) => {
    const responses = { ...o.responses };
    if (r) responses[key] = r;
    else delete responses[key];
    set({ ...o, responses: Object.keys(responses).length ? responses : undefined });
  };
  return (
    <details className="field psem-responses">
      <summary>
        Response of the independence claims ({chosen ? `${chosen} chosen` : 'automatic'})
      </summary>
      <table className="psem-responses-table">
        <thead>
          <tr>
            <th>Claim between</th>
            <th>Response</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map(([a, b]) => {
            const key = pairKey(a, b);
            const r = o.responses?.[key];
            return (
              <tr key={key}>
                <td>
                  {a} and {b}
                </td>
                <td>
                  <select
                    className="select"
                    aria-label={`Response of the claim between ${a} and ${b}`}
                    value={r === a || r === b ? r : ''}
                    onChange={(ev) => setResponse(key, ev.target.value)}
                  >
                    <option value="">Automatic (piecewiseSEM)</option>
                    <option value={a}>{a}</option>
                    <option value={b}>{b}</option>
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="hint">
        A claim between two outcomes the diagram leaves unconnected is tested by regressing one on
        the other and the conditioning variables. With ordinary (lm) regressions either way gives
        the same p; with a phylogenetic correlation, mixed models or other families it differs.
        Choose the response as the study does (Gonzalez-Voyer &amp; von Hardenberg 2014: by the
        direction of causality, and when neither causes the other, the researcher decides).
      </div>
    </details>
  );
}

export const PSEM_STANDARDIZE: readonly (readonly [PsemStandardize, string])[] = [
  ['latent.linear', 'Latent-theoretic'],
  ['Menard.OE', 'Observation-empirical'],
];
const FAMILY_IDS = PSEM_FAMILIES.map(([id]) => id);

export const PSEM_MIXED: readonly (readonly [PsemMixed, string])[] = [
  ['lme4', 'lme4 (lmer / glmer)'],
  ['nlme', 'nlme (lme)'],
];

/** The card's statistically distinct modes (validation/cards.ts): each family, mixed models, the OE standardisation. */
export const PSEM_MODES = [
  ...FAMILY_IDS,
  'mixed',
  'mixed:nlme',
  'standardize:Menard.OE',
  'phylo',
  'phylo:lambda',
] as const;

/** The structure of the canvas, or why there is none. */
function structureOf(ctx: AnalysisCtx) {
  return psemStructure(ctx.model);
}

/** The families of the structure's outcomes only (stale entries for variables no longer endogenous left out). */
function familiesFor(o: PsemOptions, ctx: AnalysisCtx): Record<string, PsemFamily> {
  const s = structureOf(ctx);
  if (typeof s === 'string') return {};
  const out: Record<string, PsemFamily> = {};
  for (const e of s.equations) {
    const f = o.families[e.y];
    if (f && f !== 'gaussian') out[e.y] = f;
  }
  return out;
}

function PsemOptionsForm({ options: o, set, ctx, disabled }: OptionsProps<PsemOptions>) {
  const s = structureOf(ctx);
  const columns = rawData(ctx)?.names ?? [];
  const intro = (
    <Hint>
      Piecewise (local) estimation of the path model on the canvas: every variable with arrows into
      it gets its own regression, so each outcome can have its own distribution, and the model is
      tested by the independences the diagram implies (Shipley’s d-separation test, Fisher’s C;
      Lefcheck 2016). Each variable on the canvas must be one data column.
    </Hint>
  );
  if (typeof s === 'string') {
    return (
      <fieldset className="card-options" disabled={disabled}>
        {intro}
        <div className="empty-results">{s}</div>
      </fieldset>
    );
  }
  const used = psemColumns(s);
  const nonNormal = s.equations.some((e) => (o.families[e.y] ?? 'gaussian') !== 'gaussian');
  const setFamily = (y: string, f: PsemFamily) => {
    const families = { ...o.families };
    if (f === 'gaussian') delete families[y];
    else families[y] = f;
    set({ ...o, families });
  };
  return (
    <fieldset className="card-options" disabled={disabled}>
      {intro}
      {s.equations.map((e) => (
        <div className="field" key={e.y}>
          <label htmlFor={`psem-family-${e.y}`}>
            {e.y} ← {e.x.join(', ')}
          </label>
          <select
            id={`psem-family-${e.y}`}
            className="select"
            value={o.families[e.y] ?? 'gaussian'}
            onChange={(ev) => setFamily(e.y, ev.target.value as PsemFamily)}
          >
            {PSEM_FAMILIES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <ColumnSelect
        id="psem-group"
        label="Random intercept for (optional)"
        value={o.group ?? ''}
        columns={columns}
        exclude={used}
        optional="None: lm / glm"
        onChange={(group) =>
          set({ ...o, group: group || undefined, ...(group ? {} : { group2: undefined }) })
        }
      />
      <div className="hint">
        With a grouping column (e.g. site) every equation is a mixed model with a random intercept
        per group.
      </div>
      {o.group && (
        <>
          <ColumnSelect
            id="psem-group2"
            label={`Nested within ${o.group} (optional)`}
            value={o.group2 ?? ''}
            columns={columns}
            exclude={[...used, o.group]}
            optional="None"
            onChange={(group2) => set({ ...o, group2: group2 || undefined })}
          />
          <div className="hint">
            A second level of groups inside the first (e.g. trees within sites, as in Shipley 2009):
            random intercepts for both ({o.group}/{o.group2 ?? '…'}).
          </div>
        </>
      )}
      <ColumnSelect
        id="psem-species"
        label="Phylogenetic correlation: species column (optional)"
        value={o.species ?? ''}
        columns={columns}
        exclude={used}
        optional="None: independent cases"
        onChange={(species) => set({ ...o, species: species || undefined })}
      />
      {o.species && (
        <div className="field">
          <label htmlFor="psem-tree">Tree (Newick)</label>
          <textarea
            id="psem-tree"
            className="input"
            rows={4}
            spellCheck={false}
            value={o.tree ?? ''}
            placeholder="((a:0.1,b:0.2):0.05,c:0.3);"
            onChange={(ev) => set({ ...o, tree: ev.target.value.slice(0, PSEM_TREE_MAX) })}
          />
          <input
            type="file"
            aria-label="Load a tree file"
            accept=".txt,.tre,.tree,.nwk,.newick"
            onChange={(ev) => {
              const f = ev.target.files?.[0];
              if (f && f.size <= PSEM_TREE_MAX) void f.text().then((tree) => set({ ...o, tree }));
            }}
          />
          <div className="hint">
            Every equation by gls with a correlation from the tree: the species in the column are
            matched to the tree&rsquo;s tips by name, tips without data are left out. Normal
            outcomes, no grouping column.
          </div>
        </div>
      )}
      {o.species && (
        <Choice
          label="Evolutionary model"
          value={o.phyloModel ?? 'brownian'}
          options={PSEM_PHYLO_MODELS}
          onChange={(m) => set({ ...o, phyloModel: m === 'brownian' ? undefined : m })}
          hint={
            o.phyloModel === 'lambda'
              ? 'Pagel’s λ: the Brownian-motion correlations multiplied by λ (0: no phylogenetic signal, 1: Brownian motion), λ estimated with each equation and each claim’s regression by maximum likelihood (ape::corPagel; as caper’s pgls(lambda = "ML"); Gonzalez-Voyer & von Hardenberg 2014).'
              : 'Brownian motion: two species correlate by their shared branch length over the root-to-tip length (ape::corBrownian, REML; Lefcheck 2016).'
          }
        />
      )}
      <ClaimResponses o={o} s={s} set={set} />
      {o.group && (
        <Choice
          label="Mixed models"
          value={o.mixed}
          options={PSEM_MIXED}
          onChange={(mixed) => set({ ...o, mixed })}
          hint={
            o.mixed === 'nlme'
              ? 'nlme’s lme for normal outcomes, as in Lefcheck (2016): the tests use lme’s own denominator degrees of freedom. Binary and count outcomes by lme4’s glmer (lme fits normal outcomes only), as in Shipley (2009).'
              : 'lme4’s lmer and glmer: the tests of normal outcomes use Kenward–Roger degrees of freedom.'
          }
        />
      )}
      {nonNormal && (
        <Choice
          label="Standardising non-normal outcomes"
          value={o.standardize}
          options={PSEM_STANDARDIZE}
          onChange={(standardize) => set({ ...o, standardize })}
          hint={
            o.standardize === 'latent.linear'
              ? 'Binary outcomes: on the scale of a latent propensity (the variance of the linear predictor plus π²/3); Poisson outcomes always by the observation-empirical rule (piecewiseSEM).'
              : 'The variance of the linear predictor divided by the squared correlation of the observed and predicted values (Menard); not available for mixed models.'
          }
        />
      )}
    </fieldset>
  );
}

const claimText = (k: PsemResult['claims'][number]) =>
  `${k.y} ⫫ ${k.x}${k.given.length ? ` | ${k.given.join(', ')}` : ''}`;

function PsemView({ r }: { r: PsemResult }) {
  const paths = r.coefs.filter((k) => !k.correlation);
  const errors = r.coefs.filter((k) => k.correlation);
  const mixed = r.r2.some((x) => x.marginal !== null);
  const stats: [string, string][] = [
    ['n', String(r.n)],
    ['Fisher’s C', fmt(r.fisherC, 3)],
    ['df', String(r.df)],
    ['p', r.p === null ? '—' : fmt(r.p, 3)],
    ...(r.chisq
      ? ([
          [
            'Log-likelihood χ²',
            r.chisq.reml
              ? '— (needs ML fits; the mixed or phylogenetic equations are REML)'
              : r.chisq.stat === null
                ? '—'
                : fmt(r.chisq.stat, 3),
          ],
          ['χ² df', r.chisq.df === null ? '—' : String(r.chisq.df)],
          ['χ² p', r.chisq.p === null ? '—' : fmt(r.chisq.p, 3)],
        ] as [string, string][])
      : []),
    ['AIC', fmt(r.aic, 2)],
    ['AICc', fmt(r.aicc, 2)],
    ['Parameters (K)', String(r.k)],
  ];
  const pathRows: Row[] = paths.map((k) => [
    c(k.response),
    c(k.predictor),
    c(k.est),
    c(k.se),
    c(k.df, '', mixed ? 1 : 0),
    c(k.stat),
    pCell(k.p),
    c(k.std),
  ]);
  const r2Rows: Row[] = r.r2.map((x) =>
    mixed
      ? [c(x.response), c(`${x.family} (${x.link})`), c(x.method), c(x.marginal), c(x.conditional)]
      : [c(x.response), c(`${x.family} (${x.link})`), c(x.method), c(x.r2)],
  );
  return (
    <div className="tables">
      <div className="stat-cards">
        {stats.map(([k, v]) => (
          <div className="stat-card" key={k}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
      </div>
      {r.claims.length > 0 ? (
        <Table
          title="Tests of directed separation (basis set)"
          file="psem-dsep"
          columns={['Independence claim', 'df', 'Statistic', 'p']}
          rows={r.claims.map((k) => [
            c(claimText(k)),
            c(k.df, '', mixed ? 1 : 0),
            c(k.stat),
            pCell(k.p),
          ])}
          note={`Each pair of variables the diagram leaves unconnected must be independent given the variables shown (the claim’s outcome regressed on both, by its own family; the test of the second). Fisher’s C = −2 Σ ln p over the ${r.claims.length} claims, χ² with ${r.df} df: a small p says the diagram misses a path (Shipley 2000, 2009). The statistic is the claim’s t (or z, or F for a mixed model).`}
        />
      ) : (
        <p className="muted">
          The diagram leaves no pair of variables unconnected: no independence claims to test (a
          saturated model).
        </p>
      )}
      <Table
        title="Path coefficients"
        file="psem-coefs"
        columns={[
          'Response',
          'Predictor',
          'Estimate',
          'SE',
          'df',
          'Statistic',
          'p',
          'Standardised',
        ]}
        rows={pathRows}
        note={`Each equation fitted on its own${r.group ? `, with a random intercept for ${r.group}${r.group2 ? ` and for ${r.group2} within it` : ''} (${r.mixed === 'nlme' ? 'nlme’s lme' : 'lme4'})` : ''}${r.phylo ? ` by gls with a ${r.phylo.model === 'lambda' ? 'Pagel’s λ (maximum likelihood)' : 'Brownian-motion'} phylogenetic correlation (ape ${r.engine.ape ?? ''}): ${r.phylo.tips} species of the tree, matched by ${r.phylo.species}${r.phylo.dropped.length ? `; ${r.phylo.dropped.length} tips without data left out` : ''}` : ''}. Standardised: the estimate × SD(x) / SD(y), where for a non-normal outcome SD(y) is that of the ${r.standardizeType === 'latent.linear' ? 'latent-theoretic' : 'observation-empirical'} scale (piecewiseSEM ${r.engine.version}). AIC and AICc are the sums over the equations.`}
      />
      {r.phylo?.model === 'lambda' && r.phylo.lambda.length > 0 && (
        <Table
          title="Pagel’s λ"
          file="psem-lambda"
          columns={['Response', 'λ']}
          rows={r.phylo.lambda.map((x) => [c(x.response), c(x.lambda)])}
          note="Each equation’s phylogenetic signal, estimated with it by maximum likelihood: 0 no signal, 1 Brownian motion. Each claim’s regression estimates its own λ."
        />
      )}
      {errors.length > 0 && (
        <Table
          title="Correlated errors"
          file="psem-errors"
          columns={['Variable', 'Variable', 'Correlation', 'df', 'Statistic', 'p']}
          rows={errors.map((k) => [
            c(k.response),
            c(k.predictor),
            c(k.est),
            c(k.df, '', 0),
            c(k.stat),
            pCell(k.p),
          ])}
          note="The correlation of the two outcomes’ residuals; such a pair is left out of the basis set."
        />
      )}
      <Table
        title={mixed ? 'R² (marginal and conditional)' : 'R²'}
        file="psem-r2"
        columns={
          mixed
            ? ['Response', 'Family', 'Method', 'Marginal R²', 'Conditional R²']
            : ['Response', 'Family', 'Method', 'R²']
        }
        rows={r2Rows}
        note={
          mixed
            ? 'Marginal: the fixed effects; conditional: with the random intercepts (Nakagawa & Schielzeth).'
            : undefined
        }
      />
    </div>
  );
}

function parseFamilies(raw: unknown): Record<string, PsemFamily> {
  const out: Record<string, PsemFamily> = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw).slice(0, 500)) {
    const key = name(k);
    const f = oneOf(v, FAMILY_IDS, 'gaussian');
    if (key && f !== 'gaussian') out[key] = f;
  }
  return out;
}

function inputOf(o: PsemOptions, ctx: AnalysisCtx) {
  const s = structureOf(ctx);
  return {
    families: familiesFor(o, ctx),
    group: o.group,
    ...(o.group && o.group2 ? { group2: o.group2 } : {}),
    mixed: o.mixed,
    standardize: o.standardize,
    ...(o.species && o.tree
      ? { phylo: { species: o.species, tree: o.tree, model: o.phyloModel ?? 'brownian' } }
      : {}),
    ...(typeof s === 'string' ? {} : { responses: responsesFor(o, s) }),
  };
}

/** The data columns of the run: the model's, and the grouping or species column. */
function runColumns(o: PsemOptions, cols: string[]): string[] {
  return [
    ...cols,
    ...(o.group ? [o.group] : []),
    ...(o.group && o.group2 ? [o.group2] : []),
    ...(o.species ? [o.species] : []),
  ];
}

export const psemAnalysis: AnalysisType<PsemOptions, PsemResult> = {
  id: 'psem',
  title: 'Piecewise SEM',
  sub: 'path model fitted equation by equation (lm, glm, mixed models); d-separation tests, Fisher’s C (piecewiseSEM)',
  group: 'Regression and causal inference',
  defaults: () => ({ families: {}, mixed: 'lme4', standardize: 'latent.linear' }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const o: PsemOptions = {
      families: parseFamilies(raw.families),
      mixed: oneOf(
        raw.mixed,
        PSEM_MIXED.map(([id]) => id),
        'lme4',
      ),
      standardize: oneOf(
        raw.standardize,
        PSEM_STANDARDIZE.map(([id]) => id),
        'latent.linear',
      ),
    };
    const group = name(raw.group);
    if (group) o.group = group;
    const group2 = name(raw.group2);
    if (group && group2 && group2 !== group) o.group2 = group2;
    const species = name(raw.species);
    if (species) o.species = species;
    if (typeof raw.tree === 'string' && raw.tree.trim()) o.tree = raw.tree.slice(0, PSEM_TREE_MAX);
    if (raw.phyloModel === 'lambda') o.phyloModel = 'lambda';
    if (isObj(raw.responses)) {
      const responses: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw.responses).slice(0, 2000)) {
        const parts = k.split('|');
        const r = name(v);
        if (parts.length === 2 && r && parts.includes(r)) responses[k] = r;
      }
      if (Object.keys(responses).length) o.responses = responses;
    }
    return o;
  },
  Options: PsemOptionsForm,
  View: ({ result }) => <PsemView r={result} />,
  blocked: (o, ctx) => {
    const s = structureOf(ctx);
    if (typeof s === 'string') return s;
    const cols = psemColumns(s);
    if (o.group && cols.includes(o.group))
      return 'The grouping column cannot be a variable of the model.';
    if (o.group && o.group2 && (cols.includes(o.group2) || o.group2 === o.group))
      return 'The nested grouping column must be another column that is not a variable of the model.';
    if (o.species) {
      if (cols.includes(o.species)) return 'The species column cannot be a variable of the model.';
      if (!o.tree?.trim()) return 'Paste the phylogenetic tree (Newick) or load its file.';
      if (o.group)
        return 'A phylogenetic correlation and a grouping column cannot be combined: choose one.';
      if (Object.keys(familiesFor(o, ctx)).length > 0)
        return 'The phylogenetic model (gls) is for normal outcomes: binary and count outcomes are not supported.';
    }
    return missingColumns(ctx, runColumns(o, cols), 'Piecewise SEM');
  },
  fingerprint: (o, ctx) => {
    const s = structureOf(ctx);
    if (typeof s === 'string') return null;
    const cols = psemColumns(s);
    const extra = [
      JSON.stringify(s),
      JSON.stringify(familiesFor(o, ctx)),
      o.group ?? '',
      o.group ? o.mixed : '',
      o.group ? (o.group2 ?? '') : '',
      o.standardize,
      o.species ?? '',
      o.species ? (o.tree ?? '') : '',
      o.species ? (o.phyloModel ?? 'brownian') : '',
      JSON.stringify(responsesFor(o, s)),
    ];
    return columnsFingerprint(ctx, runColumns(o, cols), extra);
  },
  run: async (o, ctx) => {
    const s = structureOf(ctx);
    if (typeof s === 'string') throw new Error(s);
    return (await import('../rengine/psem')).psemR(rawData(ctx)!, s, inputOf(o, ctx));
  },
  script: async (o, ctx) => {
    const s = structureOf(ctx);
    if (typeof s === 'string') throw new Error(s);
    return (await import('../rengine/psem')).psemScriptR(rawData(ctx)!, s, inputOf(o, ctx));
  },
  summary: (o) => {
    const fams = Object.values(o.families);
    const kinds = [...new Set(fams)].join(', ');
    return `${kinds ? `normal and ${kinds}` : 'normal outcomes'}${o.group ? ` · random intercept for ${o.group}${o.group2 ? `/${o.group2}` : ''}${o.mixed === 'nlme' ? ' (nlme)' : ''}` : ''}${o.species ? ` · phylogenetic correlation (${o.species}${o.phyloModel === 'lambda' ? ', Pagel’s λ' : ''})` : ''}`;
  },
};
