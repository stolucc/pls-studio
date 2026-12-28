// CB-SEM extras of the model on the canvas as analysis cards (lavaan): the
// Bollen-Stine bootstrap p of the chi-square test, pairwise parameter
// comparisons (AMOS's critical ratios for differences) and factor score weights.

import type { CbEstimator } from '../engine/cbsem';
import { mean, quantileOf } from '../engine/stats';
import { csvCell, downloadText, extent, fmt } from '../format';
import { toSpec } from '../model/project';
import { validateModel } from '../model/validate';
import type {
  BollenStineResult,
  CbCall,
  CompareParamsResult,
  CompositeSpecFit,
  CompositesResult,
  IvOptions,
  IvResult,
  ParamKind,
  SamResult,
  SarganAdjust,
  ScoreMethod,
  ScoreWeightsResult,
} from '../rengine/cbExtras';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { factorScoresUnavailable, SaveFactorScores } from '../components/results/SaveScores';
import type { FactorScores } from '../rengine/lavaan';
import { useState } from 'react';
import { fingerprint } from './codec';
import { columnsFingerprint, Hint, isObj, oneOf, rawData } from './common';
import type { AnalysisCtx, AnalysisType } from './types';

const CB_GROUP = 'CB-SEM model' as const;

/** Why the CB-SEM model on the canvas cannot be used (null when it can); raw: the analysis needs raw data. */
export function cbModelBlocked(ctx: AnalysisCtx, what: string, raw = true): string | null {
  if (ctx.settings.method !== 'cbsem')
    return `${what} is for CB-SEM models: switch the model to CB-SEM (Model tab).`;
  if ((ctx.settings.engine ?? 'r') !== 'r') return `${what} needs the R engine (Model settings).`;
  if (!ctx.data) return 'Import data first.';
  if (raw && !rawData(ctx)) return `${what} needs raw data, not a covariance matrix.`;
  if (!ctx.model?.constructs.length) return 'Draw a CB-SEM model first (Model tab).';
  const err = validateModel(ctx.model, ctx.data, ctx.settings).find((i) => i.level === 'error');
  return err ? `Fix the model first: ${err.message}` : null;
}

/** Fingerprint of the model, the CB settings it is fitted with and its indicator columns (or the covariance matrix). */
export function cbFingerprint(
  ctx: AnalysisCtx,
  extra: (string | number | null)[] = [],
): string | null {
  if (ctx.settings.method !== 'cbsem' || !ctx.model || !ctx.data) return null;
  const spec = toSpec(ctx.model);
  const cols = rawData(ctx)
    ? columnsFingerprint(ctx, [
        ...new Set([
          ...ctx.model.constructs.flatMap((k) => k.indicators),
          ...(spec.multigroup ? [spec.multigroup.column] : []),
          ...(spec.weights ? [spec.weights] : []),
          ...(spec.cluster ? [spec.cluster] : []),
          ...(spec.auxiliary ?? []),
        ]),
      ])
    : JSON.stringify(ctx.data.moments);
  return (
    cols &&
    fingerprint([
      cols,
      JSON.stringify(spec),
      ctx.settings.estimator,
      ctx.settings.missing,
      ctx.settings.interaction,
      ...extra,
    ])
  );
}

/** The model on the canvas as the Model tab fits it (call after cbModelBlocked passes). */
export const cbCall = (ctx: AnalysisCtx): CbCall => ({
  data: ctx.data!,
  spec: toSpec(ctx.model!),
  missing: ctx.settings.missing,
  estimator: ctx.settings.estimator as CbEstimator,
  interaction: ctx.settings.interaction,
});
const fitNote = (ctx: AnalysisCtx) =>
  `The CB-SEM model on the canvas, estimated with ${ctx.settings.estimator} (Model settings).`;
export const bootOf = (ctx: AnalysisCtx) => ({
  samples: Math.max(10, Math.min(100000, Math.floor(ctx.settings.bootSamples))),
  seed: ctx.settings.seed,
});

// ---------- Bollen-Stine ----------

function BollenStineView({ r }: { r: BollenStineResult }) {
  const valid = r.valid ?? r.samples;
  return (
    <div className="tables">
      <Table
        title="Bollen–Stine bootstrap test of exact fit"
        file="bollen-stine"
        columns={['χ²', 'df', 'p (Bollen–Stine)', 'Bootstrap samples']}
        rows={[
          [
            c(r.chisq, undefined, 3),
            c(r.df, undefined, 0),
            pCell(r.p),
            c(`${valid}${valid < r.samples ? ` of ${r.samples}` : ''}`),
          ],
        ]}
        note={`Bollen & Stine (1992): the data are transformed so that the model holds exactly, resampled with replacement, and the model refitted; p is the share of bootstrap χ² values at least as large as the observed ${fmt(r.chisq, 2)}. Unlike the usual χ² p, it does not assume multivariate normality. ${r.engine.package} ${r.engine.version}, test = "bollen.stine".`}
      />
      {r.boot.length > 0 && (
        <Table
          title="Bootstrap χ² distribution"
          file="bollen-stine-quantiles"
          columns={['Mean', '50%', '90%', '95%', '99%', 'Observed']}
          rows={[
            [
              c(mean(r.boot), undefined, 2),
              ...[0.5, 0.9, 0.95, 0.99].map((q) => c(quantileOf(r.boot, q), undefined, 2)),
              c(r.chisq, undefined, 2),
            ],
          ]}
          note="Quantiles of χ² over the bootstrap samples: the observed value above the 95% quantile rejects exact fit at the 5% level."
        />
      )}
    </div>
  );
}

export const bollenStineAnalysis: AnalysisType<Record<string, never>, BollenStineResult> = {
  id: 'bollenstine',
  title: 'Bollen–Stine bootstrap',
  sub: 'p of the χ² test without assuming normality (lavaan)',
  group: CB_GROUP,
  fitsModel: true,
  defaults: () => ({}),
  parseOptions: (raw) => (isObj(raw) ? {} : null),
  Options: ({ ctx }) => (
    <Hint>{`Bootstrap test of exact fit (Bollen & Stine 1992): the χ² p-value when the data are not multivariate normal. ${fitNote(ctx)} ${bootOf(ctx).samples} bootstrap samples and seed ${bootOf(ctx).seed} from the Model settings; each sample refits the model, so this takes a while.`}</Hint>
  ),
  View: ({ result }) => <BollenStineView r={result} />,
  blocked: (_o, ctx) =>
    cbModelBlocked(ctx, 'The Bollen–Stine bootstrap') ??
    (ctx.model?.ordered?.length
      ? 'The Bollen–Stine bootstrap is for continuous indicators; this model has ordinal ones.'
      : null),
  fingerprint: (_o, ctx) => cbFingerprint(ctx, [bootOf(ctx).samples, bootOf(ctx).seed]),
  run: async (_o, ctx) =>
    (await import('../rengine/cbExtras')).bollenStineR(cbCall(ctx), bootOf(ctx)),
  script: async (_o, ctx) =>
    (await import('../rengine/cbExtras')).bollenStineScriptR(cbCall(ctx), bootOf(ctx)),
  summary: () => 'the CB-SEM model on the canvas',
};

// ---------- pairwise parameter comparisons ----------

export interface CompareParamsOptions {
  kinds: ParamKind[];
}
const KINDS: [ParamKind, string][] = [
  ['paths', 'Structural paths'],
  ['loadings', 'Loadings'],
  ['variances', 'Variances'],
  ['covariances', 'Covariances'],
];

function CompareParamsView({ r }: { r: CompareParamsResult }) {
  if (!r.params.length) return <div className="muted">No free parameters of the chosen kinds.</div>;
  const n = r.params.length;
  const rows: Row[] = r.params.map((p, i) => [
    c(`${i + 1}. ${p.label}`),
    c(p.est),
    ...Array.from({ length: n }, (_, j) => {
      const z = r.z[i]?.[j] ?? null;
      return j >= i || z === null
        ? c('')
        : { ...c(z, Math.abs(z) > 1.96 ? 'bad' : 'dim', 2), bold: Math.abs(z) > 1.96 };
    }),
  ]);
  return (
    <div className="tables">
      <Table
        title="Critical ratios for differences between parameters"
        file="parameter-comparisons"
        columns={['Parameter', 'Estimate', ...r.params.map((_, j) => String(j + 1))]}
        rows={rows}
        note="z = (row − column) / SE of the difference, from the covariance matrix of the estimates (as AMOS’s critical ratios for differences). |z| > 1.96 (bold): the two differ at the 5% level (two-sided, no correction for the number of comparisons). Unstandardised estimates: compare parameters on the same scale. Parameters held equal appear once."
      />
    </div>
  );
}

/** Structural paths alone: a pairwise comparison needs at least two free ones (paths held equal by a label count once). */
function tooFewPaths(o: CompareParamsOptions, ctx: AnalysisCtx): string | null {
  if (o.kinds.length !== 1 || o.kinds[0] !== 'paths' || !ctx.model) return null;
  const free = ctx.model.paths.filter((p) => p.fixed === undefined);
  const n = new Set(free.map((p) => p.label ?? p.id)).size;
  return n >= 2
    ? null
    : `The model has ${n === 0 ? 'no free structural paths' : 'one free structural path'}: a comparison needs at least two. Draw more paths, or compare loadings, variances or covariances too.`;
}

export const compareParamsAnalysis: AnalysisType<CompareParamsOptions, CompareParamsResult> = {
  id: 'cbcompare',
  title: 'Parameter comparisons',
  sub: 'pairwise z-tests of differences between estimates (critical ratios)',
  group: CB_GROUP,
  fitsModel: true,
  defaults: () => ({ kinds: ['paths'] }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          kinds: [
            ...new Set(
              (Array.isArray(raw.kinds) ? raw.kinds : []).filter((k): k is ParamKind =>
                KINDS.some(([id]) => id === k),
              ),
            ),
          ],
        }
      : null,
  Options: ({ options: o, set, ctx, disabled }) => (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>{`Is one estimate larger than another? Every pair of the chosen parameters is tested. ${fitNote(ctx)}`}</Hint>
      <div className="field">
        <label>Parameters</label>
        {KINDS.map(([id, label]) => (
          <label key={id} className="check" style={{ marginBottom: 4 }}>
            <input
              type="checkbox"
              checked={o.kinds.includes(id)}
              onChange={(e) =>
                set({
                  kinds: e.target.checked
                    ? KINDS.map(([k]) => k).filter((k) => k === id || o.kinds.includes(k))
                    : o.kinds.filter((k) => k !== id),
                })
              }
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  ),
  View: ({ result }) => <CompareParamsView r={result} />,
  blocked: (o, ctx) =>
    cbModelBlocked(ctx, 'Comparing parameters', false) ??
    (o.kinds.length ? tooFewPaths(o, ctx) : 'Choose which parameters to compare.'),
  fingerprint: (_o, ctx) => cbFingerprint(ctx),
  run: async (o, ctx) => (await import('../rengine/cbExtras')).compareParamsR(cbCall(ctx), o.kinds),
  script: async (o, ctx) =>
    (await import('../rengine/cbExtras')).compareParamsScriptR(cbCall(ctx), o.kinds),
  summary: (o) =>
    o.kinds.map((k) => KINDS.find(([id]) => id === k)![1].toLowerCase()).join(', ') ||
    'no parameters chosen',
};

// ---------- structural after measurement (SAM) against factor-score regression ----------

const SAM_METHODS: [keyof Omit<SamResult['paths'][number], 'from' | 'to'>, string][] = [
  ['sem', 'Full SEM'],
  ['local', 'SAM, local'],
  ['global', 'SAM, global'],
  ['regression', 'FSR, regression scores'],
  ['bartlett', 'FSR, Bartlett scores'],
  ['skrondalLaake', 'FSR, Skrondal–Laake'],
  ['cfsr', 'Consistent FSR'],
];

const SAM_INTERACTION: ['local' | 'lms' | 'qml', string][] = [
  ['local', 'SAM, local'],
  ['lms', 'LMS (modsem)'],
  ['qml', 'QML (modsem)'],
];

function SamView({ r }: { r: SamResult }) {
  const cell = (e: { est: number | null; se: number | null } | undefined) =>
    c(!e || e.est === null ? null : `${fmt(e.est, 3)}${e.se === null ? '' : ` (${fmt(e.se, 3)})`}`);
  if (r.interaction)
    return (
      <div className="tables">
        <Table
          title="Structural paths with latent interactions"
          file="sam-interaction"
          columns={['Path', ...SAM_INTERACTION.map(([, label]) => label)]}
          rows={r.paths.map((p) => [
            c(`${p.from} → ${p.to}`),
            ...SAM_INTERACTION.map(([k]) => cell(p[k])),
          ])}
          note={`Unstandardised estimates (standard errors), N = ${r.n}. Local structural after measurement (lavaan’s sam with X:Z terms; Rosseel, Burghgraeve, Loh & Schermelleh-Engel 2025) fits the measurement blocks first, then the structural model, interaction included, from the factors’ first- and second-order moments: no product indicators, no integration over the latent distribution. LMS (Klein & Moosbrugger 2000) and QML (Klein & Muthén 2007) estimate everything in one step, under normal latent predictors.`}
        />
      </div>
    );
  return (
    <div className="tables">
      <Table
        title="Structural paths by method"
        file="sam-paths"
        columns={['Path', ...SAM_METHODS.map(([, label]) => label)]}
        rows={r.paths.map((p) => [
          c(`${p.from} → ${p.to}`),
          ...SAM_METHODS.map(([k]) => cell(p[k])),
        ])}
        note="Unstandardised estimates (standard errors). Full SEM fits measurement and structure together; SAM (Rosseel & Loh 2024) fits the measurement blocks first and the structure from them, so a misspecified part of the structure cannot distort the measurement. Factor-score regression (FSR) regresses scores from the measurement model: regression scores for the outcome bias the slopes, Bartlett scores for the predictors attenuate them, and Skrondal & Laake’s (2001) pairing, regression scores for predictors and Bartlett scores for the outcome, is consistent. FSR standard errors are lm’s: they ignore that the scores are estimated. Consistent FSR (lavaan’s sam.method = “cfsr”; Bogaert, Loh & Rosseel 2026) regresses on correlation-preserving factor scores, whose (co)variances are the factors’ own, with SAM’s standard errors."
      />
    </div>
  );
}

export const samAnalysis: AnalysisType<Record<string, never>, SamResult> = {
  id: 'cbsam',
  title: 'Structural after measurement',
  sub: 'full SEM, SAM and factor-score regression side by side (lavaan)',
  group: CB_GROUP,
  fitsModel: true,
  defaults: () => ({}),
  parseOptions: (raw) => (isObj(raw) ? {} : null),
  Options: ({ ctx }) => (
    <fieldset className="card-options">
      <Hint>{`The paths between factors estimated six more ways: structural after measurement (local and global), regressions on factor scores (regression, Bartlett, and Skrondal & Laake’s pairing) and consistent factor score regression. ${fitNote(ctx)}`}</Hint>
    </fieldset>
  ),
  View: ({ result }) => <SamView r={result} />,
  blocked: (_o, ctx) => {
    const base = cbModelBlocked(ctx, 'Structural after measurement');
    if (base) return base;
    const m = ctx.model!;
    if (m.multigroup)
      return 'Structural after measurement is available for a model without groups.';
    if (m.multilevel) return 'Structural after measurement is not available for two-level models.';
    if (m.esem?.blocks.length)
      return 'Structural after measurement is not available with ESEM blocks.';
    if (ctx.settings.missing === 'mi')
      return 'Structural after measurement is not available with multiple imputation; use FIML or casewise deletion.';
    const factor = new Set(
      m.constructs.filter((k) => !k.covariate && k.indicators.length > 1).map((k) => k.id),
    );
    return m.paths.some((p) => factor.has(p.from) && factor.has(p.to))
      ? null
      : 'Draw a path between two factors measured by indicators: those are the paths compared.';
  },
  fingerprint: (_o, ctx) => cbFingerprint(ctx),
  run: async (_o, ctx) => (await import('../rengine/cbExtras')).samR(cbCall(ctx)),
  script: async (_o, ctx) => (await import('../rengine/cbExtras')).samScriptR(cbCall(ctx)),
  summary: () => 'full SEM, SAM, factor-score regression',
};

// ---------- composite specifications (Henseler, Yu, Schamberger, Hancock & Schuberth) ----------

const COMPOSITE_EQUAL: [keyof CompositesResult['equal'], string][] = [
  ['twostep', 'Two-step'],
  ['onestep', 'Modified one-step'],
  ['pseudo', 'Pseudo-indicator'],
  ['refined', 'Refined H–O'],
  ['phantom', 'Phantom-variable H–O'],
  ['blended', 'Blended H–O'],
];
const COMPOSITE_FREE: [keyof CompositesResult['free'], string][] = [
  ['refined', 'Refined H–O'],
  ['phantom', 'Phantom-variable H–O'],
  ['blended', 'Blended H–O'],
];

export function CompositesView({ r }: { r: CompositesResult }) {
  const est = (e: { est: number | null; se: number | null } | undefined) =>
    c(!e || e.est === null ? null : `${fmt(e.est, 3)}${e.se === null ? '' : ` (${fmt(e.se, 3)})`}`);
  const num = (v: number | null | undefined, d = 3) =>
    c(v === null || v === undefined ? null : fmt(v, d));
  const fitRows = (specs: (CompositeSpecFit | undefined)[]): Row[] => [
    [
      c('χ² (df)'),
      ...specs.map((f) => c(f ? `${fmt(f.fit.chisq, 3)} (${fmt(f.fit.df, 0)})` : null)),
    ],
    [c('RMSEA'), ...specs.map((f) => num(f?.fit.rmsea))],
    [c('SRMR'), ...specs.map((f) => num(f?.fit.srmr))],
    [c('AIC'), ...specs.map((f) => num(f?.fit.aic))],
    [c('BIC'), ...specs.map((f) => num(f?.fit.bic))],
    ...r.outcomes.map((o): Row => [c(`R² ${o}`), ...specs.map((f) => num(f?.r2?.[o]))]),
  ];
  const equal = COMPOSITE_EQUAL.map(([k]) => r.equal[k]);
  const free = COMPOSITE_FREE.map(([k]) => r.free[k]);
  const weights = r.free.refined.weights;
  return (
    <div className="tables">
      <Table
        title="Equal weights"
        file="composites-equal"
        columns={['', ...COMPOSITE_EQUAL.map(([, label]) => label)]}
        rows={[
          ...r.paths.map(
            (p, i): Row => [c(`${p.from} → ${p.to}`), ...equal.map((f) => est(f?.paths[i]))],
          ),
          ...r.covariances.map(
            (p, i): Row => [c(`${p.a} ↔ ${p.b}`), ...equal.map((f) => est(f?.covariances[i]))],
          ),
          ...fitRows(equal),
        ]}
        note={`Each composite the average of its components${r.standardized ? ' (standardised: z-scores)' : ''}; unstandardised estimates (standard errors), N = ${r.n} complete cases, by ML whatever the model’s estimator and missing-data settings. The two-step approach forms the composites’ scores and fits the paths among them. The pseudo-indicator approach (Rose, Wagner, Mayer & Nagengast 2019), the refined Henseler–Ogasawara (H–O) specification (Yu, Schuberth & Henseler 2023, refining Schuberth 2023) and Henseler, Yu, Schamberger, Hancock & Schuberth’s (2025) phantom-variable and blended H–O specifications model the components and are saturated here, so they give the two-step estimates; their χ², AIC and BIC are on the components, not the scores. Their modified one-step approach (after Grace & Bollen 2008) regresses the outcomes’ components on the predictor composites, its paths the averages of those effects (:=), and so tests the composite model.${r.onestep ? ` ${r.onestep}` : ''}`}
      />
      <Table
        title="Free weights"
        file="composites-free"
        columns={['', ...COMPOSITE_FREE.map(([, label]) => label)]}
        rows={[
          ...weights.map(
            (w, i): Row => [
              c(`w ${w.component} (${w.composite})`),
              ...free.map((f) => est(f.weights[i])),
            ],
          ),
          ...r.paths.map(
            (p, i): Row => [c(`${p.from} → ${p.to}`), ...free.map((f) => est(f.paths[i]))],
          ),
          ...r.covariances.map(
            (p, i): Row => [c(`${p.a} ↔ ${p.b}`), ...free.map((f) => est(f.covariances[i]))],
          ),
          ...fitRows(free),
        ]}
        note={`The weights estimated: standardised paths and correlations (standard errors). The composites carry every covariance of their components with the rest of the model, so the χ² tests that. The refined H–O’s weights are the composite’s row of the inverse of its loadings, its last loading fixed at 1 (delta-method standard errors); the phantom-variable and blended H–O’s are scaled so one component’s weight is 1 (no standard error): the last, as Henseler et al., unless the refined H–O puts its weight near zero, then the one with the largest weight. So only the ratios within a composite compare across the three.${COMPOSITE_FREE.filter(
          ([k]) => r.free[k].failed,
        )
          .map(([k, label]) => ` ${label}: ${r.free[k].failed}`)
          .join('')}`}
      />
    </div>
  );
}

interface CompositesOptions {
  standardize: boolean;
}

export const compositesAnalysis: AnalysisType<CompositesOptions, CompositesResult> = {
  id: 'cbcomposites',
  title: 'Composite specifications',
  sub: 'two-step, one-step, pseudo-indicator and Henseler–Ogasawara specifications side by side (lavaan)',
  group: CB_GROUP,
  fitsModel: false,
  defaults: () => ({ standardize: true }),
  parseOptions: (raw) => (isObj(raw) ? { standardize: raw.standardize !== false } : null),
  Options: ({ options: o, set, disabled }) => (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>
        A model of composites estimated the ways Henseler, Yu, Schamberger, Hancock & Schuberth
        (2025) compare: with equal weights (each composite the average of its components) and with
        free weights. Each specification’s lavaan syntax is written into the R script.
      </Hint>
      <label className="check">
        <input
          type="checkbox"
          checked={o.standardize}
          onChange={(e) => set({ standardize: e.target.checked })}
        />
        <span>Standardise the components (z-scores) first</span>
      </label>
    </fieldset>
  ),
  View: ({ result }) => <CompositesView r={result} />,
  blocked: (_o, ctx) => compositesBlocked(ctx),
  fingerprint: (o, ctx) => cbFingerprint(ctx, [o.standardize ? 1 : 0]),
  run: async (o, ctx) =>
    (await import('../rengine/cbExtras')).compositesR(cbCall(ctx), o.standardize),
  script: async (o, ctx) =>
    (await import('../rengine/cbExtras')).compositesScriptR(cbCall(ctx), o.standardize),
  summary: (o) => `equal and free weights${o.standardize ? ', standardised components' : ''}`,
};

export function compositesBlocked(ctx: AnalysisCtx): string | null {
  const base = cbModelBlocked(ctx, 'Composite specifications');
  if (base) return base;
  // (groups and levels: the model check already says composites are not available there)
  const m = ctx.model!;
  if (ctx.settings.missing === 'mi')
    return 'Composite specifications are not available with multiple imputation; use casewise deletion.';
  if (m.esem?.blocks.length || m.moderations.length)
    return 'Composite specifications need a model of composites and the paths among them only (no interactions or ESEM blocks).';
  if (m.ordered?.length) return 'Composite specifications are shown for continuous components.';
  // (each specification is built from the composites and the paths alone: anything else drawn would be left out)
  const endogenous = new Set(m.paths.map((p) => p.to));
  const extras = [
    // (a free covariance of two exogenous composites is in every specification already)
    m.correlations?.some((c) => c.zero || endogenous.has(c.a) || endogenous.has(c.b)) &&
      'covariances',
    m.paths.some((p) => p.fixed !== undefined || p.label) && 'fixed or labelled paths',
    (m.defined?.length || m.inequalities?.trim() || m.newParameters?.length) &&
      'defined parameters or constraints',
    (m.copulas?.length || m.threeWay?.length) && 'copulas or three-way interactions',
    (m.means?.length || m.parameters?.length || m.indicatorPaths?.length) &&
      'means or other parameters',
    (m.weights || m.cluster) && 'sampling weights or clusters',
  ].filter(Boolean);
  if (extras.length)
    return `Composite specifications are built from the composites and the paths among them only: remove the ${extras.join(', ')} to compare them.`;
  if (m.constructs.some((k) => k.type !== 'composite' || k.covariate || k.components?.length))
    return 'Composite specifications need every construct to be a composite (an emergent variable) of observed components.';
  if (m.constructs.some((k) => k.indicators.length < 2))
    return 'Every composite needs at least two components.';
  if (!m.paths.length) return 'Draw at least one path between composites.';
  const onPath = new Set(m.paths.flatMap((p) => [p.from, p.to]));
  return m.constructs.every((k) => onPath.has(k.id))
    ? null
    : 'Every composite must be on a path: a composite with free weights cannot be isolated.';
}

// ---------- lavaan's equation-by-equation estimators: model-implied IV and James-Stein ----------

const IV_METHODS: ['ml' | 'tsls' | 'liml' | 'fuller' | 'js' | 'jsa', string][] = [
  ['ml', 'ML'],
  ['tsls', '2SLS'],
  ['liml', 'LIML'],
  ['fuller', 'Fuller'],
  ['js', 'JS'],
  ['jsa', 'JSA'],
];
const IV_TESTS = ['tsls', 'liml', 'fuller', 'js', 'jsa'] as const;

const ADJUST_LABEL: Record<SarganAdjust, string> = {
  none: 'none',
  holm: 'Holm',
  bonferroni: 'Bonferroni',
  BH: 'Benjamini-Hochberg',
};

function IvView({ r }: { r: IvResult }) {
  const adjusted = !!r.sarganAdjust && r.sarganAdjust !== 'none';
  const cell = (e: { est: number | null; se: number | null }) =>
    c(e.est === null ? null : `${fmt(e.est, 3)}${e.se === null ? '' : ` (${fmt(e.se, 3)})`}`);
  const arrow = (p: IvResult['parameters'][number]) =>
    p.op === '=~' ? `${p.lhs} → ${p.rhs}` : `${p.rhs} → ${p.lhs}`;
  const tests = IV_TESTS.map((k) => r.tests[k]);
  return (
    <div className="tables">
      <Table
        title="Loadings and paths by estimator"
        file="iv-estimates"
        columns={['Parameter', ...IV_METHODS.map(([, label]) => label)]}
        rows={r.parameters.map((p) => [c(arrow(p)), ...IV_METHODS.map(([k]) => cell(p[k]))])}
        note={`Unstandardised estimates (standard errors), N = ${r.n}. ML fits the whole model at once; lavaan’s IV estimator (Bollen 1996) estimates each equation on its own with the model-implied instruments, so a misspecified part of the model stays in its equations. 2SLS: two-stage least squares; LIML and Fuller’s modified LIML (c = 1) are k-class estimators that are less biased than 2SLS when the instruments are weak; lavaan warns when an equation’s first-stage F is below 10. The James-Stein estimators (Burghgraeve, De Neve & Rosseel 2021) replace each factor by its conditional expectation given its scaling indicator (JS) or a reliability-weighted aggregate of its indicators (JSA), with Spearman-type reliabilities, then use least squares; also equation by equation and non-iterative.`}
      />
      <Table
        title="Equations and their instruments"
        file="iv-equations"
        columns={[
          'Equation',
          'Estimated as',
          'Instruments',
          'Sargan χ²',
          'df',
          'p',
          ...(adjusted ? [`p, ${ADJUST_LABEL[r.sarganAdjust]}`] : []),
        ]}
        rows={r.equations.map((e) => [
          c(`${e.lhs} ← ${e.rhs.join(' + ')}`),
          c(`${e.dv} ← ${e.regressors.join(' + ')}`),
          c(e.instruments.join(', ')),
          c(e.sargan),
          c(e.sarganDf, undefined, 0),
          e.sarganP === null ? c(null) : pCell(e.sarganP),
          ...(adjusted ? [e.sarganPAdj === null ? c(null) : pCell(e.sarganPAdj)] : []),
        ])}
        note={`Each factor stands in for its scaling indicator, whose error moves into the equation’s disturbance; the instruments are the observed variables the model implies are uncorrelated with that disturbance. Sargan’s test (from the 2SLS fit) asks whether they are: a small p says some instrument is not, so the model is misspecified around that equation. A just-identified equation has no test. ${r.divisor === 'ml' ? 'Sargan’s statistic is N R² of the 2SLS residuals on the instruments (Sargan 1958; Bollen et al. 2022, MIIVsem).' : 'lavaan’s default divisors: the residual variance by N − P, so the statistic is (N − P) / N times N R².'}${adjusted ? ` The adjusted p-values (${ADJUST_LABEL[r.sarganAdjust]}) are over the overidentified equations, as in Bollen et al. (2022, Table 4).` : ''}`}
      />
      <Table
        title="Browne’s residual-based test of the model"
        file="iv-tests"
        columns={['', ...IV_TESTS.map((k) => IV_METHODS.find(([m]) => m === k)![1])]}
        rows={[
          [c('χ²'), ...tests.map((t) => c(t.chisq))],
          [c('df'), ...tests.map((t) => c(t.df, undefined, 0))],
          [c('p'), ...tests.map((t) => pCell(t.p))],
        ]}
        note="lavaan’s test of the whole model for each estimator’s estimates (normal theory): the residuals of the implied covariance matrix, weighted as Browne (1984)."
      />
    </div>
  );
}

export const ivAnalysis: AnalysisType<IvOptions, IvResult> = {
  id: 'cbiv',
  title: 'Equation-by-equation estimators',
  sub: 'model-implied instruments (2SLS, LIML, Fuller, with Sargan tests) and James-Stein (JS, JSA) next to ML (lavaan)',
  group: CB_GROUP,
  fitsModel: true,
  defaults: () => ({ divisor: 'ml', sarganAdjust: 'none' }),
  // (a project saved before the options existed has {} and gets the defaults)
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          divisor: raw.divisor === 'unbiased' ? 'unbiased' : 'ml',
          sarganAdjust: oneOf(
            raw.sarganAdjust,
            ['none', 'holm', 'bonferroni', 'BH'] as const,
            'none',
          ),
        }
      : null,
  Options: ({ options: o, set, ctx, disabled }) => (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>{`The model estimated equation by equation, without iteration, by lavaan’s own estimators: model-implied instrumental variables by two-stage least squares, LIML and Fuller’s estimator, and the James-Stein estimators JS and JSA, next to ML. (The Model settings’ MIIV-2SLS estimator uses MIIVsem.) ${fitNote(ctx)}`}</Hint>
      <div className="field">
        <label>Divisors (2SLS, LIML, Fuller)</label>
        <div className="segmented">
          <button
            className={o.divisor === 'ml' ? 'on' : ''}
            onClick={() => set({ ...o, divisor: 'ml' })}
            title="N throughout, as MIIVsem and Bollen et al. (2022): Sargan’s statistic is N R² (Sargan 1958)"
          >
            N (Sargan, MIIVsem)
          </button>
          <button
            className={o.divisor === 'unbiased' ? 'on' : ''}
            onClick={() => set({ ...o, divisor: 'unbiased' })}
            title="lavaan’s default: covariances by N − 1, residual variances by N − P (also in Sargan’s statistic)"
          >
            Unbiased (lavaan)
          </button>
        </div>
      </div>
      <div className="field">
        <label>Sargan p-values adjusted over the equations</label>
        <div className="segmented">
          {(['none', 'holm', 'bonferroni', 'BH'] as const).map((a) => (
            <button
              key={a}
              className={o.sarganAdjust === a ? 'on' : ''}
              onClick={() => set({ ...o, sarganAdjust: a })}
            >
              {a === 'none' ? 'None' : ADJUST_LABEL[a]}
            </button>
          ))}
        </div>
      </div>
    </fieldset>
  ),
  View: ({ result }) => <IvView r={result} />,
  blocked: (_o, ctx) => {
    const base = cbModelBlocked(ctx, 'Equation-by-equation estimation');
    if (base) return base;
    const m = ctx.model!;
    if (m.multigroup) return 'Equation-by-equation estimation is shown for a model without groups.';
    if (m.multilevel)
      return 'Equation-by-equation estimation is not available for two-level models.';
    if (m.esem?.blocks.length)
      return 'Equation-by-equation estimation is not available with ESEM blocks.';
    if (m.moderations.length)
      return 'Equation-by-equation estimation is not available with latent interactions.';
    if (ctx.settings.missing === 'mi')
      return 'Equation-by-equation estimation is not available with multiple imputation; it uses complete cases.';
    // (as ps_cb_iv refuses them)
    if (m.ordered?.length)
      return 'Equation-by-equation estimation is shown for continuous indicators; this model has ordinal ones.';
    if (m.constructs.some((k) => k.type === 'composite'))
      return 'Equation-by-equation estimation is for common-factor models; the model has composites.';
    return null;
  },
  fingerprint: (_o, ctx) => cbFingerprint(ctx),
  run: async (o, ctx) => (await import('../rengine/cbExtras')).ivR(cbCall(ctx), o),
  script: async (o, ctx) => (await import('../rengine/cbExtras')).ivScriptR(cbCall(ctx), o),
  summary: (o) =>
    `ML, 2SLS, LIML, Fuller, JS, JSA · ${o.divisor === 'ml' ? 'divisor N' : 'unbiased divisors'}${o.sarganAdjust === 'none' ? '' : ` · Sargan p ${ADJUST_LABEL[o.sarganAdjust]}`}`,
};

// ---------- factor scores (id 'scoreweights', its id from when the card showed the weights only) ----------

export interface ScoreWeightsOptions {
  method: ScoreMethod;
}

function ScoreWeightsTable({ r }: { r: ScoreWeightsResult }) {
  return (
    <div className="tables">
      <Table
        title={`Factor score weights (${r.method === 'regression' ? 'regression' : 'Bartlett'})`}
        file="factor-score-weights"
        columns={['Variable', ...r.factors]}
        rows={r.variables.map((v, j) => [
          c(v),
          ...r.factors.map((_, i) => c(r.weights[i]?.[j] ?? null, undefined, 4)),
        ])}
        note={
          r.method === 'regression'
            ? 'Each factor’s score is the weighted sum of the (centred) observed variables: Φ Λᵀ Σ⁻¹ from the model-implied matrices (Thurstone’s regression method; AMOS’s factor score weights; lavPredict(method = "regression")).'
            : 'Bartlett weights (Λᵀ Θ⁻¹ Λ)⁻¹ Λᵀ Θ⁻¹: unbiased factor scores (lavPredict(method = "Bartlett")).'
        }
      />
    </div>
  );
}

type ScoresTab = 'scores' | 'weights';
/** The card's result: the weights, and the scores themselves (absent in results from before the card computed them). */
export type FactorScoresCardResult = ScoreWeightsResult & {
  scores?: FactorScores | null;
  scoresUnavailable?: string | null;
};

const PREVIEW = 20;
/** Mean, SD, min and max of each factor's scores, and their correlations (over the scored cases).
 *  (`scores` holds one array per factor, over the scored cases in the order of `rows`: column-major, as cbScoresR returns it.) */
export function scoreSummary(s: FactorScores) {
  const n = s.rows.length;
  const col = (j: number) => (s.scores[j] ?? []).filter((v) => Number.isFinite(v));
  const stats = s.names.map((name, j) => {
    const x = col(j);
    const m = x.reduce((a, b) => a + b, 0) / (x.length || 1);
    const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1));
    const [min, max] = extent(x);
    return { name, n: x.length, mean: m, sd, min, max };
  });
  const cor = s.names.map((_, i) =>
    s.names.map((__, j) => {
      const xi = s.scores[i] ?? [];
      const xj = s.scores[j] ?? [];
      const mi = stats[i].mean;
      const mj = stats[j].mean;
      let num = 0;
      let di = 0;
      let dj = 0;
      for (let k = 0; k < n; k++) {
        if (!Number.isFinite(xi[k]) || !Number.isFinite(xj[k])) continue;
        num += (xi[k] - mi) * (xj[k] - mj);
        di += (xi[k] - mi) ** 2;
        dj += (xj[k] - mj) ** 2;
      }
      return di && dj ? num / Math.sqrt(di * dj) : null;
    }),
  );
  return { stats, cor };
}
/** All scores as CSV: the data row number, then one column per factor. */
export function scoresCsv(s: FactorScores): string {
  const cell = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? String(v) : '');
  return (
    [
      // (factor names are the user's: quoted, and a leading = + - @ kept from becoming a spreadsheet formula)
      ['row', ...s.names].map(csvCell).join(','),
      ...s.rows.map((row, k) => [row, ...s.names.map((_, j) => cell(s.scores[j]?.[k]))].join(',')),
    ].join('\n') + '\n'
  );
}

function ScoresPanel({ r }: { r: FactorScoresCardResult }) {
  const s = r.scores;
  const label = r.method === 'regression' ? 'regression' : 'Bartlett';
  return (
    <div className="tables">
      {s ? (
        (() => {
          const { stats, cor } = scoreSummary(s);
          return (
            <>
              <Table
                title={`Factor scores (${label}): summary`}
                file="factor-scores-summary"
                columns={['Factor', 'N', 'Mean', 'SD', 'Min', 'Max']}
                rows={stats.map(
                  (x): Row => [
                    c(x.name),
                    c(x.n, undefined, 0),
                    c(x.mean),
                    c(x.sd),
                    c(x.min),
                    c(x.max),
                  ],
                )}
                note={
                  r.method === 'regression'
                    ? 'Regression scores shrink towards the mean: their SDs are below the factors’ and they correlate more strongly than the factors do.'
                    : 'Bartlett scores are unbiased: their SDs exceed the factors’ (they include measurement error).'
                }
              />
              {s.names.length > 1 && (
                <Table
                  title="Correlations among the scores"
                  file="factor-scores-correlations"
                  columns={['', ...s.names]}
                  rows={s.names.map(
                    (a, i): Row => [
                      c(a),
                      // (lower triangle; a dash on the diagonal)
                      ...s.names.map((_, j) => {
                        if (j > i) return c(null);
                        if (j === i) return c('—');
                        return c(cor[i][j]);
                      }),
                    ],
                  )}
                />
              )}
              <Table
                title={`Scores of the first ${Math.min(PREVIEW, s.rows.length)} of ${s.rows.length} cases`}
                file="factor-scores-preview"
                columns={['Row', ...s.names]}
                rows={s.rows
                  .slice(0, PREVIEW)
                  .map(
                    (row, k): Row => [
                      c(row, undefined, 0),
                      ...s.names.map((_, j) => c(s.scores[j]?.[k] ?? null)),
                    ],
                  )}
                note={`Row: the case’s row in the data${s.rows.length < (s.rows.at(-1) ?? 0) ? '; rows left out of the analysis (missing values) have no score' : ''}.`}
              />
            </>
          );
        })()
      ) : (
        <p className="muted">
          {r.scoresUnavailable ?? 'Run the card again to compute the scores.'}
        </p>
      )}
      {/* (a row of its own below the tables) */}
      <div style={{ flexBasis: '100%', width: '100%' }}>
        {s && (
          <div className="table-tools">
            <button
              className="btn sm"
              onClick={() => downloadText(`factor-scores-${label}.csv`, scoresCsv(s), 'text/csv')}
            >
              Download all scores (CSV)
            </button>
          </div>
        )}
        <h4 style={{ margin: '12px 0 6px' }}>Save to the dataset</h4>
        <SaveFactorScores initial={r.method} />
      </div>
    </div>
  );
}

/** Two tabs: the factor scores themselves (shown, downloadable, savable as data columns) and the weights that compute them. */
export function ScoreWeightsView({ r }: { r: FactorScoresCardResult }) {
  const [tab, setTab] = useState<ScoresTab>('scores');
  const tabs: [ScoresTab, string][] = [
    ['scores', 'Scores'],
    ['weights', 'Weights'],
  ];
  return (
    <>
      <div className="segmented efa-tabs" role="tablist" aria-label="Factor scores">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'on' : ''}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'scores' ? <ScoresPanel r={r} /> : <ScoreWeightsTable r={r} />}
    </>
  );
}

export const scoreWeightsAnalysis: AnalysisType<ScoreWeightsOptions, FactorScoresCardResult> = {
  id: 'scoreweights',
  title: 'Factor scores',
  sub: 'the factor scores of every case (summary, table, CSV, data columns) and the weights that compute them',
  group: CB_GROUP,
  fitsModel: true,
  defaults: () => ({ method: 'regression' }),
  parseOptions: (raw) =>
    isObj(raw) ? { method: raw.method === 'Bartlett' ? 'Bartlett' : 'regression' } : null,
  Options: ({ options: o, set, ctx, disabled }) => (
    <fieldset className="card-options" disabled={disabled}>
      <Hint>{`Factor scores of the fitted model: every case’s scores, summarised, previewed and downloadable, and savable as data columns (Scores tab: regression, Bartlett or plausible values); and the weights that turn the observed variables into the scores (Weights tab). ${fitNote(ctx)}`}</Hint>
      <div className="field">
        <label>Method</label>
        <div className="segmented">
          <button
            className={o.method === 'regression' ? 'on' : ''}
            onClick={() => set({ method: 'regression' })}
          >
            Regression
          </button>
          <button
            className={o.method === 'Bartlett' ? 'on' : ''}
            onClick={() => set({ method: 'Bartlett' })}
          >
            Bartlett
          </button>
        </div>
      </div>
    </fieldset>
  ),
  View: ({ result }) => <ScoreWeightsView r={result} />,
  blocked: (_o, ctx) =>
    cbModelBlocked(ctx, 'Factor scores', false) ??
    (ctx.model?.multigroup
      ? 'Factor scores are computed for one group: remove the grouping.'
      : null),
  fingerprint: (_o, ctx) => cbFingerprint(ctx),
  run: async (o, ctx) => {
    const call = cbCall(ctx);
    const weights = await (await import('../rengine/cbExtras')).scoreWeightsR(call, o.method);
    // The scores of every case (lavPredict), with the same method; where they cannot be computed, why.
    const why = factorScoresUnavailable(rawData(ctx), ctx.settings);
    if (why) return { ...weights, scores: null, scoresUnavailable: why };
    const scores = await (
      await import('../rengine/lavaan')
    ).cbScoresR(call.data, call.spec, call.missing, call.estimator, o.method);
    return {
      ...weights,
      scores,
      warnings: [...new Set([...weights.warnings, ...scores.warnings])],
    };
  },
  script: async (o, ctx) =>
    (await import('../rengine/cbExtras')).scoreWeightsScriptR(cbCall(ctx), o.method),
  summary: (o) => `${o.method === 'regression' ? 'regression' : 'Bartlett'} method`,
};
