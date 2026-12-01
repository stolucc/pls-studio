// Validity cards (R/validity.R): common method bias — Harman's single-factor test
// (Podsakoff et al. 2003) and Kock's (2015) full-collinearity VIFs, on the PLS model
// (its indicators, its construct scores) or on chosen columns — and the content
// validity index of an item × expert rating matrix (Lynn 1986; Polit & Beck 2006;
// Polit, Beck & Owen 2007) — and the method-variance techniques on the diagram's factors: the
// correlational marker (Lindell & Whitney 2001), the CFA marker (Williams, Hartman & Cavazotte
// 2010) and the unmeasured latent method construct (Williams, Cote & Buckley 1989).

import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { fmt } from '../format';
import type {
  CmbInput,
  CmbResult,
  CviInput,
  CviResult,
  MethodVarianceInput,
  MethodVarianceResult,
} from '../rengine/validity';
import {
  Choice,
  clampNum,
  ColumnSelect,
  columnsFingerprint,
  isObj,
  missingColumns,
  name,
  names,
  oneOf,
  rawData,
  sourceData,
  sourceFingerprint,
} from './common';
import { FactorPicker, factorsBlocked, chosen, modelFactors } from './invariance';
import { cmvBiasAnalysis } from './cmvBias';
import { mtmmAnalysis } from './mtmm';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

const engine = () => import('../rengine/validity');
const Engine = ({ e }: { e: { package: string; version: string } }) => (
  <p className="hint" style={{ marginTop: 0 }}>
    {e.package === 'stats' ? 'Base R' : e.package} {e.version}.
  </p>
);

// ---------------------------------------------------------------- common method bias

/** `source` model: Harman's test on every indicator of the diagram, the VIFs on the PLS construct scores; columns: `vars` of the data. */
export interface CmbOptions {
  type: CmbInput['type'];
  source: 'model' | 'columns';
  vars: string[];
  extraction: CmbInput['extraction'];
}
const CMB_NAME = { harman: 'Harman’s single-factor test', vif: 'Full-collinearity VIFs' } as const;
/** Kock (2015): a VIF above 3.3 signals pathological collinearity, and so common method bias. */
export const KOCK_VIF = 3.3;
/** Harman's single-factor test, or full-collinearity VIFs. */
export const CMB_TYPES = ['harman', 'vif'] as const;

/** The indicators the diagram uses, in canvas order (those in the data). */
const modelIndicators = (ctx: AnalysisCtx) => {
  const ds = rawData(ctx);
  return [...new Set((ctx.model?.constructs ?? []).flatMap((k) => k.indicators))].filter((n) =>
    ds?.names.includes(n),
  );
};
/** The columns a run reads: the data for Harman's test and chosen columns, the construct scores for the model's VIFs. */
export function cmbData(
  o: CmbOptions,
  ctx: AnalysisCtx,
): { data: ReturnType<typeof rawData>; vars: string[] } {
  if (o.source === 'columns') return { data: rawData(ctx), vars: o.vars };
  if (o.type === 'harman') return { data: rawData(ctx), vars: modelIndicators(ctx) };
  return { data: sourceData('scores', ctx), vars: ctx.pls?.constructs ?? [] };
}

function CmbForm({ options: o, set, ctx, disabled }: OptionsProps<CmbOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  const hasModel = !!ctx.model?.constructs.length;
  // Harman's test reads the diagram's indicators; the VIFs read the PLS construct scores.
  let modelSourceTitle = 'Draw a model first';
  if (hasModel)
    modelSourceTitle =
      o.type === 'harman'
        ? 'Every indicator of the diagram'
        : 'The construct scores of the current PLS-SEM results';
  const modelSourceHint = () => {
    if (o.type === 'harman') return `${modelIndicators(ctx).length} indicators of the diagram.`;
    if (ctx.pls) return `${ctx.pls.constructs.length} constructs of the current PLS-SEM results.`;
    return 'Calculate the PLS-SEM model first (Model tab).';
  };
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Test"
        value={o.type}
        onChange={(type) => set({ ...o, type })}
        options={[
          ['harman', 'Harman’s single factor'],
          ['vif', 'Full-collinearity VIFs'],
        ]}
        hint={
          o.type === 'harman'
            ? 'An unrotated one-factor solution of all the measures: if one factor accounts for most of their variance (the usual rule: over 50%), a common method may be at work. Podsakoff et al. (2003) note the test’s weakness: it detects only gross bias and corrects nothing.'
            : 'Each variable regressed on all the others (Kock 2015). On a PLS model, every construct on every other construct, from the construct scores: a VIF above 3.3 signals pathological collinearity, and so common method bias.'
        }
      />
      <div className="field">
        <label>Variables</label>
        <div className="segmented">
          <button
            className={o.source === 'model' ? 'on' : ''}
            disabled={!hasModel}
            onClick={() => set({ ...o, source: 'model' })}
            title={modelSourceTitle}
          >
            {o.type === 'harman' ? 'The model’s indicators' : 'PLS construct scores'}
          </button>
          <button
            className={o.source === 'columns' ? 'on' : ''}
            onClick={() => set({ ...o, source: 'columns' })}
          >
            Data columns
          </button>
        </div>
      </div>
      {o.source === 'columns' ? (
        <OrderedPicker
          label={o.type === 'harman' ? 'Measures (three or more)' : 'Variables (two or more)'}
          columns={numeric}
          value={o.vars}
          onChange={(vars) => set({ ...o, vars })}
        />
      ) : (
        <div className="hint">{modelSourceHint()}</div>
      )}
      {o.type === 'harman' && (
        <Choice
          label="Extraction"
          value={o.extraction}
          onChange={(extraction) => set({ ...o, extraction })}
          options={[
            ['pca', 'Principal component (psych::principal)'],
            ['fa', 'Common factor (psych::fa, minres)'],
          ]}
          hint="Most papers report the unrotated principal component analysis; a common-factor extraction gives the first factor less variance."
        />
      )}
    </fieldset>
  );
}

function HarmanView({ r }: { r: CmbResult }) {
  const pctShare = r.share! * 100;
  const over = r.share! > 0.5;
  const verdict = over
    ? 'A single factor accounts for more than half of the variance: by the usual heuristic, common method variance may be substantial.'
    : 'No single factor accounts for more than half of the variance (the usual heuristic), and more than one factor emerges.';
  const extraction =
    r.extraction === 'fa'
      ? 'Unrotated common-factor (minres) extraction of one factor, psych::fa.'
      : 'Unrotated principal component analysis of one component, psych::principal, as most papers run it.';
  return (
    <div className="tables">
      <Engine e={r.engine} />
      <Table
        title={`Harman’s single-factor test: ${r.vars.length} measures, n = ${r.n}`}
        file="cmb-harman"
        columns={['Statistic', 'Value']}
        rows={[
          [
            c(
              `Variance accounted for by the single ${r.extraction === 'fa' ? 'factor' : 'component'} (%)`,
            ),
            c(pctShare, over ? 'bad' : 'good', 1),
          ],
          [c('Sum of squared loadings'), c(r.ssLoadings ?? null)],
          [c('Eigenvalues above 1'), c(r.kaiser ?? null, undefined, 0)],
          [c('Largest eigenvalue'), c(r.eigenvalues?.[0] ?? null)],
        ]}
        note={`${verdict} The 50% rule is a convention, not a test: Podsakoff, MacKenzie, Lee & Podsakoff (2003) and Podsakoff, MacKenzie & Podsakoff (2012) warn that the test is insensitive (a method factor rarely explains most of the variance even when it biases the estimates), that the cutoff is arbitrary, and that it corrects nothing; report it alongside a stronger check such as the full-collinearity VIFs or a marker variable. ${extraction} Complete cases.`}
      />
      <Table
        title="Eigenvalues of the correlation matrix"
        file="cmb-eigenvalues"
        columns={['Component', 'Eigenvalue', '% of variance', 'Cumulative %']}
        rows={(r.eigenvalues ?? []).map(
          (ev, i): Row => [
            c(i + 1, undefined, 0),
            c(ev),
            c(r.proportions![i] * 100, undefined, 1),
            c(r.proportions!.slice(0, i + 1).reduce((a, b) => a + b, 0) * 100, undefined, 1),
          ],
        )}
      />
      <Table
        title={`Loadings on the single ${r.extraction === 'fa' ? 'factor' : 'component'}`}
        file="cmb-loadings"
        columns={['Measure', 'Loading']}
        rows={(r.loadings ?? []).map((l): Row => [c(l.variable), c(l.loading)])}
      />
    </div>
  );
}

/** Kock's full-collinearity threshold in red, amber above 3. */
function vifClass(vif: number) {
  if (vif > KOCK_VIF) return 'bad';
  if (vif > 3) return 'warn';
  return 'good';
}

function VifView({ r, scores }: { r: CmbResult; scores: boolean }) {
  const over = (r.rows ?? []).filter((x) => x.vif > KOCK_VIF);
  const verdict = over.length
    ? `${over.map((x) => x.variable).join(', ')} exceed${over.length === 1 ? 's' : ''} ${KOCK_VIF}: by Kock’s (2015) criterion the model shows pathological collinearity, which a common method shared by the measures can produce.`
    : `Every VIF is at most ${KOCK_VIF}: by Kock’s (2015) criterion the model is free of common method bias.`;
  const data = scores
    ? ' Construct scores of the current PLS-SEM results (standardised; the VIF does not depend on the scale).'
    : ' Complete cases.';
  return (
    <div className="tables">
      <Engine e={r.engine} />
      <Table
        title={`Full-collinearity VIFs: ${scores ? 'construct scores' : 'variables'}, n = ${r.n}`}
        file="cmb-vif"
        columns={[scores ? 'Construct' : 'Variable', 'R² on all the others', 'VIF']}
        rows={(r.rows ?? []).map(
          (x): Row => [c(x.variable), c(x.r2), c(x.vif, vifClass(x.vif), 3)],
        )}
        note={`${verdict} Full collinearity (Kock & Lynn 2012; Kock 2015): each ${scores ? 'construct' : 'variable'} regressed on all the others, VIF = 1 / (1 − R²); unlike the lateral (predictor-only) VIFs it also catches vertical collinearity between a dependent construct and its predictors. Kock’s threshold is 3.3 (red; amber above 3), set for the full-collinearity test; 5 and 10 are the more lenient conventions for predictors in a regression.${data}`}
      />
    </div>
  );
}

const cmbVars = (o: CmbOptions, ctx: AnalysisCtx) => cmbData(o, ctx).vars;
const cmbInput = (o: CmbOptions, ctx: AnalysisCtx): CmbInput => ({
  type: o.type,
  vars: cmbVars(o, ctx),
  extraction: o.extraction,
});
export const cmbAnalysis: AnalysisType<CmbOptions, CmbResult> = {
  id: 'cmb',
  title: 'Common method bias',
  sub: 'Harman’s single-factor test; full-collinearity VIFs (Kock 2015)',
  group: 'Measurement',
  fitsModel: (o) => o.source === 'model',
  entries: [
    {
      title: 'Harman’s single-factor test',
      sub: 'one unrotated factor of all the measures: its share of the variance (Podsakoff et al. 2003)',
      options: (o) => ({ ...o, type: 'harman' }),
    },
    {
      title: 'Full-collinearity VIFs',
      sub: 'each construct on all the others, from the PLS construct scores; Kock’s 3.3',
      options: (o) => ({ ...o, type: 'vif' }),
    },
  ],
  cardTitle: (o) => CMB_NAME[o.type],
  defaults: (ctx) => ({
    type: 'harman',
    source: ctx.model?.constructs.length ? 'model' : 'columns',
    vars: [],
    extraction: 'pca',
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          type: oneOf(raw.type, CMB_TYPES, 'harman'),
          source: oneOf(raw.source, ['model', 'columns'] as const, 'model'),
          vars: names(raw.vars),
          extraction: oneOf(raw.extraction, ['pca', 'fa'] as const, 'pca'),
        }
      : null,
  Options: CmbForm,
  View: ({ result, options }) =>
    result.type === 'harman' ? (
      <HarmanView r={result} />
    ) : (
      <VifView r={result} scores={options?.source === 'model'} />
    ),
  blocked: (o, ctx) => {
    const need = o.type === 'harman' ? 3 : 2;
    if (o.source === 'columns')
      return o.vars.length < need
        ? `Choose at least ${need} variables.`
        : missingColumns(ctx, o.vars, CMB_NAME[o.type]);
    if (!ctx.model?.constructs.length)
      return 'Draw a model first (Model tab), or choose data columns.';
    if (o.type === 'harman') {
      const m = missingColumns(ctx, [], CMB_NAME.harman);
      if (m) return m;
      return modelIndicators(ctx).length < need
        ? 'The diagram needs at least three indicators in the data.'
        : null;
    }
    if (!ctx.pls)
      return 'Calculate the PLS-SEM model first (Model tab): the VIFs are computed from its construct scores.';
    return ctx.pls.constructs.length < need ? 'The model needs at least two constructs.' : null;
  },
  fingerprint: (o, ctx) =>
    o.source === 'model' && o.type === 'vif'
      ? sourceFingerprint('scores', ctx, ctx.pls?.constructs ?? [], ['vif'])
      : columnsFingerprint(ctx, cmbVars(o, ctx), [
          o.type,
          o.source,
          o.type === 'harman' ? o.extraction : '',
          ...cmbVars(o, ctx),
        ]),
  run: async (o, ctx) => (await engine()).cmbR(cmbData(o, ctx).data!, cmbInput(o, ctx)),
  script: async (o, ctx) => (await engine()).cmbScriptR(cmbData(o, ctx).data!, cmbInput(o, ctx)),
  summary: (o) => {
    let variables = o.vars.join(', ') || '…';
    if (o.source === 'model')
      variables = o.type === 'harman' ? 'the model’s indicators' : 'construct scores';
    let extraction = '';
    if (o.type === 'harman')
      extraction = ` · ${o.extraction === 'fa' ? 'common factor' : 'principal component'}`;
    return `${CMB_NAME[o.type].toLowerCase()} · ${variables}${extraction}`;
  },
};

// ---------------------------------------------------------------- content validity index

export type CviOptions = CviInput;

/** Cicchetti & Sparrow's (1981) bands for k*, as Polit, Beck & Owen (2007) apply them. */
export const kappaBand = (k: number) => {
  if (k > 0.74) return 'excellent';
  if (k >= 0.6) return 'good';
  if (k >= 0.4) return 'fair';
  return 'poor';
};
const bandClass = { excellent: 'good', good: '', fair: 'warn', poor: 'bad' } as const;

function CviForm({ options: o, set, ctx, disabled }: OptionsProps<CviOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <OrderedPicker
        label="Experts’ ratings (one column per expert, one row per item)"
        columns={numeric.filter((n) => n !== o.item)}
        value={o.raters}
        onChange={(raters) => set({ ...o, raters })}
      />
      <div className="row2">
        <ColumnSelect
          id="cvi-item"
          label="Item names (optional)"
          optional="None: Item 1, 2, …"
          value={o.item}
          columns={d.names}
          exclude={o.raters}
          onChange={(item) => set({ ...o, item })}
        />
        <div className="field">
          <label htmlFor="cvi-th">Relevant from a rating of</label>
          <input
            id="cvi-th"
            className="input num"
            type="number"
            step="any"
            value={o.threshold}
            onChange={(e) => set({ ...o, threshold: clampNum(e.target.value, -1e6, 1e6, 3) })}
          />
        </div>
      </div>
      <div className="hint">
        Relevance on a 4-point scale (1 not relevant … 4 highly relevant): a rating of 3 or 4 counts
        as relevant (Lynn 1986). Wide format: each row is an item, each chosen column an expert.
      </div>
    </fieldset>
  );
}

/** The scale-level CVI (average): .90 or higher is excellent, .80 acceptable. */
function scviAveClass(scvi: number) {
  if (scvi >= 0.9) return 'good';
  if (scvi >= 0.8) return 'warn';
  return 'bad';
}

function CviView({ r }: { r: CviResult }) {
  const N = r.experts.length;
  const icviRule = N <= 5 ? 1 : 0.78;
  const low = r.items.filter((x) => x.icvi < icviRule);
  return (
    <div className="tables">
      <Engine e={r.engine} />
      <Table
        title={`Scale-level CVI: ${r.nItems} items, ${N} experts`}
        file="cvi-scale"
        columns={['Index', 'Value']}
        rows={[
          [c('S-CVI/Ave (mean of the I-CVIs)'), c(r.scviAve, scviAveClass(r.scviAve), 2)],
          [
            c('S-CVI/UA (items every expert found relevant)'),
            c(r.scviUA, r.scviUA >= 0.8 ? 'good' : 'bad', 2),
          ],
          [
            c('Mean proportion relevant per expert'),
            c(
              r.expertProportions.reduce((a, e) => a + e.proportion, 0) /
                Math.max(1, r.expertProportions.length),
              undefined,
              2,
            ),
          ],
        ]}
        note="S-CVI/Ave is the mean I-CVI (equivalently the mean of the experts’ proportions); S-CVI/UA counts items on which every expert agreed. Polit & Beck (2006) recommend S-CVI/Ave of .90 or higher (S-CVI/UA .80) and advise stating which was computed, as the two can differ widely."
      />
      <Table
        title="Item-level CVI and modified kappa"
        file="cvi-items"
        columns={['Item', 'Experts', 'Relevant', 'I-CVI', 'pc', 'k*', 'Evaluation']}
        rows={r.items.map((x): Row => {
          const b = kappaBand(x.kappa);
          return [
            c(x.item),
            c(x.n, undefined, 0),
            c(x.agree, undefined, 0),
            c(x.icvi, x.icvi < icviRule ? 'warn' : '', 2),
            c(x.pc, undefined, 2),
            c(x.kappa, bandClass[b], 2),
            c(b, bandClass[b]),
          ];
        })}
        note={`I-CVI: the proportion of experts rating the item relevant (a rating of ${fmt(r.threshold, Number.isInteger(r.threshold) ? 0 : 2)} or higher). pc = N! / [A! (N − A)!] × .5ᴺ is the probability that A of N experts agree by chance; k* = (I-CVI − pc) / (1 − pc) is the item’s agreement beyond chance (Polit, Beck & Owen 2007), evaluated with Cicchetti & Sparrow’s (1981) bands: above .74 excellent, .60–.74 good, .40–.59 fair, below .40 poor. Lynn (1986): with five or fewer experts every expert should agree (I-CVI 1.00); with six or more an I-CVI of .78 or higher is acceptable${low.length ? ` (amber: ${low.map((x) => x.item).join(', ')})` : ''}. Polit, Beck & Owen note that any I-CVI of .78 or higher with three or more experts is excellent by k* as well.`}
      />
      <Table
        title="Experts"
        file="cvi-experts"
        columns={['Expert', 'Items rated', 'Proportion relevant']}
        rows={r.expertProportions.map(
          (e): Row => [c(e.expert), c(e.rated, undefined, 0), c(e.proportion, undefined, 2)],
        )}
      />
    </div>
  );
}

const cviCols = (o: CviOptions) => [o.item, ...o.raters].filter(Boolean);
export const cviAnalysis: AnalysisType<CviOptions, CviResult> = {
  id: 'cvi',
  title: 'Content validity index',
  sub: 'I-CVI, S-CVI/Ave, S-CVI/UA and the modified kappa of expert relevance ratings',
  group: 'Measurement',
  cardTitle: () => 'Content validity index',
  defaults: () => ({ raters: [], item: '', threshold: 3 }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          raters: names(raw.experts ?? raw.raters),
          item: name(raw.item),
          threshold: clampNum(raw.threshold, -1e6, 1e6, 3),
        }
      : null,
  Options: CviForm,
  View: ({ result }) => <CviView r={result} />,
  blocked: (o, ctx) => {
    if (o.raters.length < 2) return 'Choose at least two experts’ columns.';
    if (o.raters.includes(o.item)) return 'The item column cannot be an expert’s ratings.';
    return missingColumns(ctx, cviCols(o), 'The content validity index');
  },
  fingerprint: (o, ctx) => columnsFingerprint(ctx, cviCols(o), [o.threshold, o.item, ...o.raters]),
  run: async (o, ctx) => (await engine()).cviR(rawData(ctx)!, o),
  script: async (o, ctx) => (await engine()).cviScriptR(rawData(ctx)!, o),
  summary: (o) =>
    `${o.raters.length ? `${o.raters.length} experts: ${o.raters.join(', ')}` : '…'} · relevant from ${o.threshold}`,
};

// ---------------------------------------------------------------- method variance

/** `constructs`: the diagram's factors by name (empty: all); `marker`: the marker among them (correlational and CFA
 *  marker); `methods`: the method constructs (measured method factors). */
export interface MethodVarianceOptions {
  technique: MethodVarianceInput['technique'];
  constructs: string[];
  marker: string;
  methodLoadings: MethodVarianceInput['methodLoadings'];
  methods: string[];
}
export const MV_TECHNIQUES = ['marker', 'cfamarker', 'measured', 'ulmc'] as const;
const MV_NAME = {
  marker: 'Correlational marker',
  cfamarker: 'CFA marker',
  measured: 'Measured method factors',
  ulmc: 'Unmeasured latent method construct',
} as const;
const MV_HINT = {
  marker:
    'Lindell & Whitney (2001): the smallest positive correlation of a marker (a construct theoretically unrelated to the others, measured the same way) with a substantive construct estimates the method variance; it is partialled out of every correlation of the scale scores (item means).',
  cfamarker:
    'Williams, Hartman & Cavazotte (2010): the marker as a latent factor with its loadings fixed at their CFA values, uncorrelated with the substantive constructs, loading on all of their items. Nested models test for method variance (Method-C against Baseline), unequal method effects (Method-U against Method-C) and bias in the correlations (Method-R).',
  measured:
    'Williams & Anderson (1994): constructs that measure a source of method variance (negative affectivity, social desirability) load on every substantive item, correlated with each other but not with the substantive constructs. The substantive model is the diagram’s paths among the other constructs (no paths: a CFA). Nested models test for method effects, whether each method factor’s loadings are equal within and then across constructs, and whether the method effects change the substantive estimates.',
  ulmc: 'Williams, Cote & Buckley (1989): a method factor with no indicators of its own, uncorrelated with the constructs, loading on every item. No marker is needed, but the model is often weakly identified: it is fitted from several start values and reported only when they agree on one proper solution.',
} as const;

/** The factors a run uses: the chosen ones (all when none chosen), with the marker last when the technique needs one;
 *  measured method factors: the substantive ones, then the method constructs, and the diagram's paths among the
 *  substantive ones. */
export function mvInput(o: MethodVarianceOptions, ctx: AnalysisCtx): MethodVarianceInput {
  if (o.technique === 'measured') {
    const subs = chosen(o.constructs, ctx).filter((f) => !o.methods.includes(f.name));
    const methods = modelFactors(ctx).filter((f) => o.methods.includes(f.name));
    const nameOf = new Map((ctx.model?.constructs ?? []).map((k) => [k.id, k.name]));
    const inSubs = new Set(subs.map((f) => f.name));
    const paths = (ctx.model?.paths ?? [])
      .map((p) => ({ from: nameOf.get(p.from) ?? '', to: nameOf.get(p.to) ?? '' }))
      .filter((p) => inSubs.has(p.from) && inSubs.has(p.to));
    return {
      technique: o.technique,
      constructs: [...subs, ...methods],
      marker: '',
      methodLoadings: o.methodLoadings,
      methods: methods.map((f) => f.name),
      paths,
    };
  }
  const fs = chosen(o.constructs, ctx);
  const marker = o.technique === 'ulmc' ? '' : o.marker;
  const withMarker =
    marker && !fs.some((f) => f.name === marker)
      ? [...fs, ...modelFactors(ctx).filter((f) => f.name === marker)]
      : fs;
  return {
    technique: o.technique,
    constructs: withMarker,
    marker,
    methodLoadings: o.methodLoadings,
  };
}

function MethodVarianceForm({
  options: o,
  set,
  ctx,
  disabled,
}: OptionsProps<MethodVarianceOptions>) {
  const fs = modelFactors(ctx);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <Choice
        label="Technique"
        value={o.technique}
        onChange={(technique) => set({ ...o, technique })}
        options={[
          ['marker', 'Correlational marker'],
          ['cfamarker', 'CFA marker'],
          ['measured', 'Measured method factors'],
          ['ulmc', 'Unmeasured method factor'],
        ]}
        hint={MV_HINT[o.technique]}
      />
      <FactorPicker
        value={o.constructs}
        onChange={(constructs) => set({ ...o, constructs })}
        ctx={ctx}
      />
      {o.technique === 'measured' && (
        <div className="field">
          <label>Method constructs</label>
          {fs.map((f) => (
            <label key={f.name} className="check" style={{ marginBottom: 4 }}>
              <input
                type="checkbox"
                aria-label={`Method construct ${f.name}`}
                checked={o.methods.includes(f.name)}
                onChange={(e) =>
                  set({
                    ...o,
                    methods: e.target.checked
                      ? [...o.methods, f.name]
                      : o.methods.filter((m) => m !== f.name),
                  })
                }
              />{' '}
              {f.name}
            </label>
          ))}
        </div>
      )}
      {(o.technique === 'marker' || o.technique === 'cfamarker') && (
        <div className="field">
          <label htmlFor="mv-marker">Marker construct</label>
          <select
            id="mv-marker"
            className="input"
            value={o.marker}
            onChange={(e) => set({ ...o, marker: e.target.value })}
          >
            <option value="">Choose…</option>
            {fs.map((f) => (
              <option key={f.name} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {o.technique === 'ulmc' && (
        <Choice
          label="Method loadings"
          value={o.methodLoadings}
          onChange={(methodLoadings) => set({ ...o, methodLoadings })}
          options={[
            ['free', 'One per item'],
            ['equal', 'Equal for every item'],
          ]}
          hint="Equal loadings assume the method affects every item alike (noncongeneric); they identify the model more firmly, but with constructs measured alike an equal method factor trades off against the construct correlations."
        />
      )}
    </fieldset>
  );
}

const fitRows = (r: MethodVarianceResult): Row[] =>
  (r.fits ?? []).map(
    (f): Row => [
      c(f.model),
      c(f.chisq),
      c(f.df, undefined, 0),
      pCell(f.p),
      c(f.cfi),
      c(f.rmsea),
      c(f.converged ? 'yes' : 'no', f.converged ? '' : 'bad'),
    ],
  );
const TEST_NAME = {
  cmv: 'Method variance',
  unequal: 'Unequal method effects',
  bias: 'Bias in the correlations',
  within: 'Equal within constructs',
  across: 'Equal across constructs',
  relations: 'Substantive relations',
} as const;
/** Measured method factors: each test with the models it compares (the model names of the fit table). */
function measuredTestRows(r: MethodVarianceResult): Row[] {
  let current = 'Method effects free';
  let final = current;
  const compared = (t: NonNullable<MethodVarianceResult['tests']>[number]) => {
    if (t.test === 'cmv') return 'No method effects − Method effects free';
    if (t.test === 'bias') return `Restricted − ${final}`;
    if (t.test === 'relations') return `Relative null, method effects − ${final}`;
    const model = `${t.method} equal ${t.test === 'within' ? 'within' : 'across'} constructs`;
    const from = current;
    if (t.p !== null && t.p >= 0.05) current = model;
    final = current;
    return `${model} − ${from}`;
  };
  const rows = (r.tests ?? []).map((t): Row => {
    const models = compared(t);
    return [
      c(t.method ? `${TEST_NAME[t.test]}: ${t.method}` : TEST_NAME[t.test]),
      c(models),
      c(t.chisq),
      c(t.df, undefined, 0),
      pCell(t.p),
    ];
  });
  return rows;
}
function testRows(r: MethodVarianceResult): Row[] {
  if (r.technique === 'measured') return measuredTestRows(r);
  const pair = {
    cmv: r.technique === 'ulmc' ? 'Trait only − Trait/method' : 'Baseline − Method-C',
    unequal: 'Method-C − Method-U',
    bias:
      r.technique === 'ulmc'
        ? 'Trait/method-R − Trait/method'
        : `Method-R − Method-${r.unequal ? 'U' : 'C'}`,
  };
  return (r.tests ?? []).map(
    (t): Row => [
      c(TEST_NAME[t.test]),
      c(pair[t.test as keyof typeof pair]),
      c(t.chisq),
      c(t.df, undefined, 0),
      pCell(t.p),
    ],
  );
}

function MarkerView({ r }: { r: MethodVarianceResult }) {
  const pairName = (i: number) => `${r.pairs[i].a}–${r.pairs[i].b}`;
  return (
    <>
      <Table
        title={`Correlational marker: ${r.marker}, n = ${r.n}`}
        file="mv-marker"
        columns={['Construct', 'Construct', 'r', 'p', 'r corrected', 't', 'p', 'Disattenuated']}
        rows={r.pairs.map(
          (x): Row => [
            c(x.a),
            c(x.b),
            c(x.r ?? null),
            pCell(x.p ?? null),
            c(x.corrected),
            c(x.t ?? null),
            pCell(x.pCorrected ?? null),
            c(x.disattenuated ?? null),
          ],
        )}
        note={`rS = ${fmt(r.rS ?? 0, 3)}, the smallest positive correlation of the marker with a substantive construct. Corrected r = (r − rS) / (1 − rS), tested by t = r √(N − 3) / √(1 − r²) on N − 3 df (Lindell & Whitney 2001). Scores: the mean of each construct’s items; complete cases. A correlation that loses significance after the correction is taken as biased by method variance (Richardson, Simmering & Sturman 2009 found the technique flags method variance in almost any data when the marker is related to the constructs, and corrects nothing a reliable measure would not).`}
      />
      <Table
        title="The marker’s correlations"
        file="mv-marker-r"
        columns={['Construct', 'r with the marker']}
        rows={(r.markerCorrelations ?? []).map((x): Row => [c(x.construct), c(x.r)])}
      />
      {r.sensitivity && r.sensitivity.length > 0 && (
        <Table
          title="Sensitivity: rS at upper points of its confidence interval"
          file="mv-marker-sensitivity"
          columns={['α', 'z', 'rS′', ...r.pairs.map((_, i) => pairName(i))]}
          rows={r.sensitivity.map(
            (x): Row => [
              c(x.level, undefined, 2),
              c(x.z),
              c(x.rS),
              ...x.corrected.map((v, i) => c(v, x.p[i] < 0.05 ? '' : 'warn')),
            ],
          )}
          note="Lindell & Whitney’s step 6: rS replaced by the upper limit of its two-sided 1 − α confidence interval, rS′ = tanh(atanh(rS) + z / √(N − 3)) (their Equation 2), and every correlation corrected again. A correlation that stays significant (not highlighted: p < .05, N − 3 df) as rS′ grows is the more robust against method variance as a rival explanation."
        />
      )}
      {r.reliability && r.reliability.length > 0 && (
        <Table
          title="Reliabilities for the disattenuated correction"
          file="mv-marker-alpha"
          columns={['Construct', 'Coefficient α']}
          rows={r.reliability.map((x): Row => [c(x.construct), c(x.alpha)])}
          note={`Disattenuated column: Lindell & Whitney’s Equation 6, every correlation divided by the square root of the two constructs’ α before the correction, rS by the marker’s and ${r.rSConstruct ?? 'its construct'}’s (r̂S = ${fmt(r.rSDisattenuated ?? 0, 3)}). It corrects for unreliability and method variance together; Equation 5’s t test does not apply to it (the authors suggest the jackknife or bootstrap).`}
        />
      )}
    </>
  );
}

const LOADINGS_NAME = {
  free: 'one per item',
  within: 'equal within each construct',
  across: 'equal across the constructs',
} as const;

function LatentView({ r }: { r: MethodVarianceResult }) {
  const ulmc = r.technique === 'ulmc';
  const measured = r.technique === 'measured';
  let unidentified = '';
  if (measured && r.improper)
    unidentified =
      'The accepted method model’s solution is improper (a negative variance or a correlation beyond ±1): read its tests and corrected correlations with care.';
  if (ulmc && !r.identified)
    unidentified = r.improper
      ? 'The best trait/method solution is improper (a negative variance or a correlation beyond ±1): the method factor cannot be separated from the construct correlations in these data, so no test or corrected correlation is reported.'
      : 'Fits from different start values reach the same χ² with different construct correlations: the trait/method model has no unique solution in these data, so no test or corrected correlation is reported.';
  return (
    <>
      {unidentified && <p className="hint">{unidentified}</p>}
      <Table
        title={`${MV_NAME[r.technique]}: models, n = ${r.n}`}
        file="mv-fits"
        columns={['Model', 'χ²', 'df', 'p', 'CFI', 'RMSEA', 'Converged']}
        rows={fitRows(r)}
        note={
          measured
            ? 'No method effects: the substantive model (the diagram’s paths among the constructs, exogenous ones correlated; no paths: a CFA) with the method constructs, correlated with each other and not with the substantive ones. Method effects free: every method construct also loads on every substantive item. Each method factor’s loadings are then made equal within each construct and, if that holds, across the constructs, each step kept unless rejected (p < .05). Restricted: the accepted model with the substantive paths, the residual variances of the endogenous constructs and the covariances of the exogenous ones held at their values without method effects. Relative null: those paths and covariances at 0 (Mulaik et al. 1989). Absolute null: the independence model. Every model is fitted from lavaan’s start values and from the estimates of the models nested in it, the lowest χ² kept (the likelihood has local minima). Williams & Anderson (1994); lavaan ML, complete cases.'
            : ulmc
              ? `Trait only: the constructs’ CFA. Method only: one factor for every item. Trait/method: the constructs plus a method factor (variance 1, uncorrelated with them) loading on every item${r.equal ? ' with one equal loading' : ''}. Trait/method-R: the same with the construct correlations held at their trait-only values (Williams, Cote & Buckley 1989; Richardson, Simmering & Sturman 2009). lavaan ML, complete cases.`
              : 'CFA: every construct with the marker. Baseline: the marker’s loadings and residual variances fixed at their CFA values, its correlations with the constructs fixed at 0. Method-C: the marker also loads on every substantive item, one equal loading; Method-U: one loading per item. Method-R: the better of the two with the construct correlations held at their Baseline values (Williams, Hartman & Cavazotte 2010). lavaan ML, complete cases.'
        }
      />
      <Table
        title="χ² difference tests"
        file="mv-tests"
        columns={['Test', 'Models', 'Δχ²', 'Δdf', 'p']}
        rows={testRows(r)}
        note={`A significant method-variance test says the method factor improves the fit; a significant bias test says holding the construct correlations at their values without it worsens the fit, so the method variance changes the substantive conclusions.${measured ? ` Method loadings kept: ${(r.accepted ?? []).map((a) => `${a.method} ${LOADINGS_NAME[a.loadings]}`).join('; ')}. A significant substantive-relations test says the constructs are related beyond what the measurement and method parts explain.` : ulmc ? '' : ` ${r.unequal ? 'Method-U fits better than Method-C (p < .05): the method effects differ between items, and the corrected correlations come from Method-U.' : 'Method-U does not fit better than Method-C: the corrected correlations come from Method-C.'}`}`}
      />
      <Table
        title="Construct correlations"
        file="mv-correlations"
        columns={[
          'Construct',
          'Construct',
          measured ? 'No method effects' : ulmc ? 'Trait only' : 'Baseline',
          measured ? 'With the method factors' : 'With the method factor',
        ]}
        rows={r.pairs.map((x): Row => [c(x.a), c(x.b), c(x.uncorrected ?? null), c(x.corrected)])}
        note="Standardised latent correlations: the corrected value removes the variance the items share through the method factor (and, being latent, measurement error too)."
      />
      {r.methodLoadings && r.methodLoadings.some((m) => m.loading !== null) && (
        <Table
          title="Method loadings"
          file="mv-loadings"
          columns={[
            ...(measured ? ['Method construct'] : []),
            'Item',
            'Standardised loading',
            'Share of variance',
          ]}
          rows={r.methodLoadings.map(
            (m): Row => [
              ...(measured ? [c(m.method ?? '')] : []),
              c(m.item),
              c(m.loading),
              c(m.loading === null ? null : m.loading * m.loading),
            ],
          )}
          note={`The share of each item’s variance due to ${measured ? 'each method construct' : 'the method factor'}: the squared standardised loading${measured ? ', in the accepted method model' : ''}.`}
        />
      )}
      {r.cfaReliability && r.cfaReliability.length > 0 && (
        <Table
          title="Reliability decomposition (Phase II)"
          file="mv-reliability"
          columns={['Construct', 'Total (Baseline)', 'Substantive', 'Method', '% marker']}
          rows={r.cfaReliability.map(
            (x): Row => [
              c(x.construct),
              c(x.total),
              c(x.substantive ?? null),
              c(x.method ?? null),
              c(x.percent ?? null, undefined, 1),
            ],
          )}
          note={`Williams, Hartman & Cavazotte (2010), completely standardised estimates. Total: (Σλ)² / ((Σλ)² + Σθ) in the Baseline Model (Equation 1). Substantive and method: (Σλ)² and (Σλ_M)² over (Σλ)² + (Σλ_M)² + Σθ in Method-${r.unequal ? 'U' : 'C'} (Equations 2 and 3). % marker: the method reliability as a percentage of the total. The marker is not decomposed.`}
        />
      )}
      {r.methodS && r.methodS.length > 0 && (
        <Table
          title="Sensitivity: Method-S models (Phase III)"
          file="mv-method-s"
          columns={['Model', 'z', 'χ²', 'df', ...r.pairs.map((x) => `${x.a}–${x.b}`)]}
          rows={r.methodS.map(
            (x): Row => [
              c(x.fit.model),
              c(x.z),
              c(x.fit.chisq ?? null),
              c(x.fit.df ?? null, undefined, 0),
              ...x.corrected.map((v, i) => {
                const p = x.p[i];
                return c(v, p !== null && p < 0.05 ? '' : 'warn');
              }),
            ],
          )}
          note={`Every method loading of Method-${r.unequal ? 'U' : 'C'} fixed at the upper limit of its confidence interval, the unstandardised estimate + z SE (α = .05 and .01), and the construct correlations re-estimated (Williams, Hartman & Cavazotte 2010, after Lindell & Whitney’s sensitivity analysis). Correlations that change little and stay significant (not highlighted: p < .05) are robust to sampling error in the method loadings.`}
        />
      )}
    </>
  );
}

export const methodVarianceAnalysis: AnalysisType<MethodVarianceOptions, MethodVarianceResult> = {
  id: 'methodvariance',
  title: 'Common method variance',
  sub: 'Marker variable (Lindell & Whitney; CFA marker), measured method factors and unmeasured latent method construct',
  group: 'Measurement',
  entries: [
    {
      title: 'Correlational marker',
      sub: 'partial the smallest marker correlation out of every correlation (Lindell & Whitney 2001)',
      options: (o) => ({ ...o, technique: 'marker' }),
    },
    {
      title: 'CFA marker',
      sub: 'a latent marker loading on every item: test and correct (Williams et al. 2010)',
      options: (o) => ({ ...o, technique: 'cfamarker' }),
    },
    {
      title: 'Measured method factors',
      sub: 'negative affectivity, social desirability… loading on every item (Williams & Anderson 1994)',
      options: (o) => ({ ...o, technique: 'measured' }),
    },
    {
      title: 'Unmeasured method factor (ULMC)',
      sub: 'a method factor with no indicators of its own (Williams, Cote & Buckley 1989)',
      options: (o) => ({ ...o, technique: 'ulmc' }),
    },
  ],
  cardTitle: (o) => MV_NAME[o.technique],
  defaults: () => ({
    technique: 'cfamarker',
    constructs: [],
    marker: '',
    methodLoadings: 'free',
    methods: [],
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          technique: oneOf(raw.technique, MV_TECHNIQUES, 'cfamarker'),
          constructs: names(raw.constructs),
          marker: name(raw.marker),
          methodLoadings: oneOf(raw.methodLoadings, ['free', 'equal'] as const, 'free'),
          methods: names(raw.methods),
        }
      : null,
  Options: MethodVarianceForm,
  View: ({ result: r }) => (
    <div className="tables">
      <Engine e={r.engine} />
      {r.technique === 'marker' ? <MarkerView r={r} /> : <LatentView r={r} />}
    </div>
  ),
  blocked: (o, ctx) => {
    const i = mvInput(o, ctx);
    const why = factorsBlocked(i.constructs, o.constructs, ctx, 'Common method variance');
    if (why) return why;
    if (o.technique === 'measured') {
      if (!i.methods?.length) return 'Choose the method constructs.';
      const missing = o.methods.find((m) => !i.methods!.includes(m));
      if (missing)
        return `Not a factor of the diagram with two or more indicators in the data: ${missing}.`;
      return i.constructs.length - i.methods.length < 2
        ? 'At least two substantive constructs are needed besides the method constructs.'
        : null;
    }
    if (o.technique !== 'ulmc') {
      if (!o.marker) return 'Choose the marker construct.';
      if (!modelFactors(ctx).some((f) => f.name === o.marker))
        return `Not a factor of the diagram with two or more indicators in the data: ${o.marker}.`;
    }
    const subs = i.constructs.filter((f) => f.name !== i.marker);
    return subs.length < 2
      ? 'At least two substantive constructs are needed besides the marker.'
      : null;
  },
  fingerprint: (o, ctx) => {
    const i = mvInput(o, ctx);
    return columnsFingerprint(
      ctx,
      i.constructs.flatMap((f) => f.indicators),
      [JSON.stringify(i)],
    );
  },
  run: async (o, ctx) => (await engine()).methodVarianceR(rawData(ctx)!, mvInput(o, ctx)),
  script: async (o, ctx) => (await engine()).methodVarianceScriptR(rawData(ctx)!, mvInput(o, ctx)),
  summary: (o) =>
    `${MV_NAME[o.technique].toLowerCase()}${o.technique === 'ulmc' ? ` · ${o.methodLoadings} loadings` : o.technique === 'measured' ? ` · ${o.methods.join(', ') || '…'}` : ` · marker ${o.marker || '…'}`}`,
};

export const VALIDITY_TYPES = [
  cmbAnalysis,
  methodVarianceAnalysis,
  cmvBiasAnalysis,
  mtmmAnalysis,
  cviAnalysis,
];
