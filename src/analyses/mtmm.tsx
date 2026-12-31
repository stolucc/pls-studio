// Multitrait-multimethod card (R/validity.R, ps_mtmm): the diagram's factors are the traits, each of their
// indicators measured by one method. Five CFA models side by side (Brown 2015, ch. 6; Eid 2000): correlated
// traits, correlated uniqueness, correlated traits with correlated or uncorrelated method factors, and
// CT-C(M−1) with a reference method. Methods default to the indicators' positions within their factors (the
// usual layout of an MTMM design: the first indicator of every trait by the first method, and so on).

import { c, pCell, Table, type Row } from '../components/results/Table';
import { fmt } from '../format';
import type {
  MtmmComparison,
  MtmmInput,
  MtmmModel,
  MtmmModelId,
  MtmmResult,
} from '../rengine/validity';
import { Choice, columnsFingerprint, isObj, name, names, oneOf, rawData } from './common';
import { FactorPicker, factorsBlocked, chosen } from './invariance';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';
import { mtmmPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';
import { MtmmCharts, mtmmShown } from './cardCharts';

const engine = () => import('../rengine/validity');

/** `traits`: the diagram's factors by name (empty: all); `methods`: each method's indicators (empty: by position). */
export interface MtmmOptions {
  traits: string[];
  methods: { name: string; indicators: string[] }[];
  reference: string;
  methodLoadings: MtmmInput['methodLoadings'];
  /** Indicators whose residual variance is held at 0 (by name). */
  zeroResiduals: string[];
  fitAs: NonNullable<MtmmInput['fitAs']>;
}

/** The longest common suffix of some names (separators trimmed from its front). */
function commonSuffix(xs: string[]): string {
  if (!xs.length) return '';
  let s = xs[0];
  for (const x of xs.slice(1)) {
    let k = 0;
    while (k < s.length && k < x.length && s[s.length - 1 - k] === x[x.length - 1 - k]) k++;
    s = s.slice(s.length - k);
  }
  return s.replace(/^[^A-Za-z0-9]+/, '');
}

/** Methods by position: the j-th indicator of every trait by method j, named after the indicators' common
 *  suffix (PARI, SZTI → I; b_tan, i_tan → tan), else “Method j”; names kept distinct from the traits'. */
export function positionMethods(traits: { name: string; indicators: string[] }[]) {
  const k = Math.max(0, ...traits.map((t) => t.indicators.length));
  const taken = new Set(traits.map((t) => t.name));
  const out: { name: string; indicators: string[] }[] = [];
  for (let j = 0; j < k; j++) {
    const indicators = traits.map((t) => t.indicators[j]).filter((i): i is string => !!i);
    let n = (indicators.length > 1 && commonSuffix(indicators)) || `Method ${j + 1}`;
    while (taken.has(n)) n = `${n} (method)`;
    taken.add(n);
    out.push({ name: n, indicators });
  }
  return out;
}

/** The traits and methods a run uses: the chosen factors, the set methods restricted to their indicators (by
 *  position when none are set), the reference method (the first when the set one is gone). */
export function mtmmInput(o: MtmmOptions, ctx: AnalysisCtx): MtmmInput {
  const traits = chosen(o.traits, ctx);
  const items = new Set(traits.flatMap((t) => t.indicators));
  const methods = o.methods.length
    ? o.methods
        .map((m) => ({ name: m.name, indicators: m.indicators.filter((i) => items.has(i)) }))
        .filter((m) => m.indicators.length)
    : positionMethods(traits);
  const reference = methods.some((m) => m.name === o.reference)
    ? o.reference
    : (methods[0]?.name ?? '');
  return {
    traits,
    methods,
    reference,
    methodLoadings: o.methodLoadings,
    zeroResiduals: o.zeroResiduals.filter((x) => items.has(x)),
    fitAs: o.fitAs,
  };
}

/** Why the design cannot be fitted (null when it can). */
export function mtmmBlocked(o: MtmmOptions, ctx: AnalysisCtx): string | null {
  const i = mtmmInput(o, ctx);
  const why = factorsBlocked(i.traits, o.traits, ctx, 'The multitrait-multimethod card');
  if (why) return why;
  if (i.traits.length < 2) return 'At least two traits (factors) are needed.';
  if (i.methods.length < 2) return 'At least two methods are needed.';
  const assigned = i.methods.flatMap((m) => m.indicators);
  const missing = i.traits.flatMap((t) => t.indicators).filter((x) => !assigned.includes(x));
  if (missing.length) return `Choose a method for ${missing.join(', ')}.`;
  const short = i.methods.find((m) => m.indicators.length < 2);
  if (short) return `The method “${short.name}” needs at least two indicators.`;
  const all = [...i.traits.map((t) => t.name), ...i.methods.map((m) => m.name)];
  if (new Set(all).size < all.length) return 'Traits and methods need distinct names.';
  return null;
}

function MtmmForm({ options: o, set, ctx, disabled }: OptionsProps<MtmmOptions>) {
  const i = mtmmInput(o, ctx);
  const methodOf = (item: string) => i.methods.find((m) => m.indicators.includes(item))?.name ?? '';
  // any edit makes the current methods explicit
  const assign = (item: string, method: string) =>
    set({
      ...o,
      methods: i.methods.map((m) => ({
        name: m.name,
        indicators:
          m.name === method
            ? [...m.indicators.filter((x) => x !== item), item]
            : m.indicators.filter((x) => x !== item),
      })),
    });
  const heldZero = (item: string, on: boolean) =>
    set({
      ...o,
      zeroResiduals: on
        ? [...o.zeroResiduals.filter((x) => x !== item), item]
        : o.zeroResiduals.filter((x) => x !== item),
    });
  const rename = (from: string, to: string) =>
    set({
      ...o,
      methods: i.methods.map((m) => (m.name === from ? { ...m, name: to } : m)),
      reference: o.reference === from ? to : o.reference,
    });
  return (
    <fieldset className="card-options" disabled={disabled}>
      <FactorPicker
        value={o.traits}
        onChange={(traits) => set({ ...o, traits, methods: [] })}
        ctx={ctx}
      />
      <div className="field">
        <label>Methods</label>
        {i.methods.map((m, k) => (
          <input
            key={k}
            className="input"
            aria-label={`Name of method ${k + 1}`}
            value={m.name}
            onChange={(e) => rename(m.name, e.target.value)}
          />
        ))}
        <p className="hint">
          {o.methods.length
            ? 'Set by hand. '
            : 'By position: the first indicator of every trait by the first method, and so on. '}
          {o.methods.length > 0 && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => set({ ...o, methods: [] })}
            >
              Back to positions
            </button>
          )}
        </p>
      </div>
      <table className="grid">
        <thead>
          <tr>
            <th>Indicator</th>
            <th>Trait</th>
            <th>Method</th>
            <th title="The residual variance held at 0 in every model (an improper, negative one)">
              Residual at 0
            </th>
          </tr>
        </thead>
        <tbody>
          {i.traits.flatMap((t) =>
            t.indicators.map((item) => (
              <tr key={item}>
                <td>{item}</td>
                <td>{t.name}</td>
                <td>
                  <select
                    className="input"
                    aria-label={`Method of ${item}`}
                    value={methodOf(item)}
                    onChange={(e) => assign(item, e.target.value)}
                  >
                    {!methodOf(item) && <option value="">Choose…</option>}
                    {i.methods.map((m, k) => (
                      <option key={k} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Residual variance of ${item} held at 0`}
                    checked={o.zeroResiduals.includes(item)}
                    onChange={(e) => heldZero(item, e.target.checked)}
                  />
                </td>
              </tr>
            )),
          )}
        </tbody>
      </table>
      <div className="field">
        <label htmlFor="mtmm-reference">Reference method (CT-C(M−1))</label>
        <select
          id="mtmm-reference"
          className="input"
          value={i.reference}
          onChange={(e) => set({ ...o, reference: e.target.value })}
        >
          {i.methods.map((m, k) => (
            <option key={k} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <Choice
        label="CT-C(M−1) method loadings"
        value={o.methodLoadings}
        onChange={(methodLoadings) => set({ ...o, methodLoadings })}
        options={[
          ['free', 'Free'],
          ['fixed', 'Fixed at 1'],
        ]}
        hint="Eid (2000) fixes them at 1 (method variances free) when each method has only two indicators, as in his applications; with three or more traits they can be free."
      />
      <Choice
        label="Fit as"
        value={o.fitAs}
        onChange={(fitAs) => set({ ...o, fitAs })}
        options={[
          ['lisrel', 'LISREL'],
          ['mplus', 'Mplus'],
        ]}
        hint="LISREL (Brown 2015, Eid 2000): no mean structure, Bentler’s SRMR. Mplus (Byrne 2012): the means estimated, so the SRMR counts their zero residuals (smaller) and AIC / BIC count the means. χ², CFI and RMSEA are the same."
      />
    </fieldset>
  );
}

function solution(m: MtmmModel): [string, string] {
  if (!m.identified) return ['not identified', 'bad'];
  if (!m.converged) return ['did not converge', 'bad'];
  return m.proper ? ['proper', ''] : ['improper', 'bad'];
}
const ci = (m: MtmmModel) =>
  m.rmsea == null
    ? ''
    : `${fmt(m.rmsea, 3)} (${fmt(m.rmsea_lo ?? NaN, 3)}–${fmt(m.rmsea_hi ?? NaN, 3)})`;

const corRows = (xs: { a: string; b: string; r: number }[] | undefined): Row[] =>
  (xs ?? []).map((x): Row => [c(x.a), c(x.b), c(x.r)]);

const by = (r: MtmmResult, id: MtmmModelId) =>
  r.models.find((m) => m.id === id && m.identified && m.converged && m.proper);

function Details({ m, r }: { m: MtmmModel; r: MtmmResult }) {
  const methodFactors = m.id === 'CTCM' || m.id === 'CTUM' || m.id === 'CTCM1';
  return (
    <>
      <Table
        title={`${m.model}: trait correlations`}
        file={`mtmm-${m.id}-traits`}
        columns={['Trait', 'Trait', 'r']}
        rows={corRows(m.traits)}
        note="Standardised: the discriminant validity of the traits (low correlations: distinct traits)."
      />
      {m.id !== 'CTUM' && m.methods && m.methods.length > 0 && (
        <Table
          title={`${m.model}: method correlations`}
          file={`mtmm-${m.id}-methods`}
          columns={['Method', 'Method', 'r']}
          rows={corRows(m.methods)}
          note={
            m.id === 'CTCM1'
              ? `Correlations of the method factors: what the methods share beyond the reference method ${r.reference} (Eid 2000).`
              : 'Correlations of the method factors.'
          }
        />
      )}
      {m.id === 'CTCM1' ? (
        <Table
          title="CT-C(M−1): variance components"
          file="mtmm-CTCM1-components"
          columns={[
            'Indicator',
            'Trait',
            'Method',
            'Trait loading',
            'Method loading',
            'Consistency',
            'Method specificity',
            'Reliability',
            'Con(T)',
          ]}
          rows={(m.indicators ?? []).map((x): Row => {
            const rel = x.trait_share + x.method_share;
            return [
              c(x.item),
              c(x.trait),
              c(x.method),
              c(x.trait_loading),
              c(x.method_loading),
              c(x.trait_share),
              c(x.method_loading == null ? null : x.method_share),
              c(rel),
              c(x.method_loading == null ? null : x.trait_share / rel),
            ];
          })}
          note={`Completely standardised. Consistency: the share of an indicator’s variance due to the trait as the reference method (${r.reference}) measures it; method specificity: the share due to its own method beyond the reference; reliability: their sum; Con(T): the consistency of the true score, consistency / reliability (Eid 2000). The reference method’s indicators have no method factor: their reliability is their consistency.${r.fixed ? ' Method loadings fixed at 1, method variances free.' : ''}`}
        />
      ) : (
        <Table
          title={`${m.model}: loadings`}
          file={`mtmm-${m.id}-loadings`}
          columns={
            methodFactors
              ? [
                  'Indicator',
                  'Trait',
                  'Method',
                  'Trait loading',
                  'Method loading',
                  'Trait share',
                  'Method share',
                  'Error share',
                ]
              : ['Indicator', 'Trait', 'Method', 'Trait loading', 'Trait share', 'Unique share']
          }
          rows={(m.indicators ?? []).map(
            (x): Row =>
              methodFactors
                ? [
                    c(x.item),
                    c(x.trait),
                    c(x.method),
                    c(x.trait_loading),
                    c(x.method_loading),
                    c(x.trait_share),
                    c(x.method_share),
                    c(x.error_share),
                  ]
                : [
                    c(x.item),
                    c(x.trait),
                    c(x.method),
                    c(x.trait_loading),
                    c(x.trait_share),
                    c(x.error_share),
                  ],
          )}
          note={
            methodFactors
              ? 'Completely standardised; the shares are the squared loadings (convergent validity: the trait share; method effects: the method share).'
              : 'Completely standardised; the trait share is the squared loading, the unique share the rest (error and, without method factors, any method variance).'
          }
        />
      )}
      {m.id === 'CTCU' && (
        <Table
          title="Correlated uniqueness: residual covariances, completely standardised"
          file="mtmm-CTCU-uniqueness"
          columns={['Indicator', 'Indicator', 'Covariance / (SD × SD)']}
          rows={corRows(m.uniqueness)}
          note="The residual covariance of two indicators of a method over their model-implied standard deviations, as LISREL reports it (Brown 2015, ch. 6, note 1): not the correlation of the two residuals, which lavaan’s standardised solution gives by dividing by the residual standard deviations instead (larger values)."
        />
      )}
    </>
  );
}

const COMPARISON: Record<MtmmComparison['kind'], string> = {
  convergent: 'Convergent validity: no traits',
  traits: 'Discriminant validity, traits: perfectly correlated',
  methods: 'Discriminant validity, methods: uncorrelated',
};

function MtmmView({ result: r }: { result: MtmmResult }) {
  const order: MtmmModelId[] = ['CTCM1', 'CTCU', 'CTCM', 'CTUM', 'PCTCM', 'NTCM', 'CT'];
  const shown = order.map((id) => by(r, id)).filter((m): m is MtmmModel => !!m);
  const skipped = r.models.filter((m) => !shown.includes(m)).map((m) => m.model);
  return (
    <div className="tables">
      <MtmmCharts m={mtmmShown(r)} />
      <p className="hint" style={{ marginTop: 0 }}>
        lavaan {r.engine.version}.
      </p>
      <Table
        title={`Multitrait-multimethod models, n = ${r.n}`}
        file="mtmm-fits"
        columns={[
          'Model',
          'χ²',
          'df',
          'p',
          'CFI',
          'TLI',
          'RMSEA (90% CI)',
          'SRMR',
          'CAIC',
          'Solution',
        ]}
        rows={r.models.map((m): Row => {
          const [s, cls] = solution(m);
          return [
            c(m.model),
            c(m.chisq ?? null),
            c(m.df ?? null, undefined, 0),
            pCell(m.p ?? null),
            c(m.cfi ?? null),
            c(m.tli ?? null),
            c(ci(m)),
            c(m.srmr ?? null),
            c(m.caic ?? null, undefined, 2),
            c(s, cls),
          ];
        })}
        note={`Correlated traits: one factor per trait, no method effects. Correlated uniqueness: the residuals of each method’s indicators correlated (Marsh 1989). Correlated / uncorrelated methods: a factor per method besides the traits, uncorrelated with them. CT-C(M−1): a factor per method but the reference method ${r.reference}, the method factors correlated with each other (Eid 2000). No traits and perfectly correlated traits (correlations held at 1), both with correlated methods: Widaman’s (1985) nested models. Traits and methods have variance 1.${r.zeroResiduals.length ? ` Residual variance held at 0 in every model: ${r.zeroResiduals.join(', ')}.` : ''} CAIC as LISREL computes it, χ² + npar (1 + ln N), smaller is better. CFI and TLI use lavaan’s ML baseline; LISREL’s, a normal-theory weighted least squares χ², is larger, so LISREL reports higher values for a misfitting model. Models with a factor per method are often not identified or improper (Kenny & Kashy 1992); their estimates are not shown. lavaan ML, complete cases${r.fitAs === 'mplus' ? '; fit as Mplus reports it (means estimated, Mplus’s SRMR, AIC and BIC with the means)' : ''}.`}
      />
      <Table
        title="Widaman’s (1985) model comparisons"
        file="mtmm-widaman"
        columns={['Comparison', 'Δχ²', 'Δdf', 'ΔCFI', 'p']}
        rows={r.comparisons.map(
          (k): Row => [
            c(COMPARISON[k.kind]),
            c(k.chisq ?? null),
            c(k.df ?? null, undefined, 0),
            c(k.cfi ?? null),
            pCell(k.p ?? null),
          ],
        )}
        note="Each against correlated traits, correlated methods. Convergent validity: no traits instead (a large Δχ² and ΔCFI: the traits matter). Discriminant validity of the traits: perfectly correlated traits instead (large: the traits are distinct). Discriminant validity of the methods: uncorrelated methods instead (small: little shared method bias). Byrne (2012, ch. 10) reads ΔCFI against Cheung & Rensvold’s (2002) .01. Empty when a model is not identified or does not converge."
      />
      {skipped.length > 0 && (
        <p className="hint">
          No estimates for {skipped.join('; ')}: not identified, not converged or improper.
        </p>
      )}
      {shown.map((m) => (
        <Details key={m.id} m={m} r={r} />
      ))}
    </div>
  );
}

const parseMethods = (raw: unknown): MtmmOptions['methods'] =>
  Array.isArray(raw)
    ? raw.filter(isObj).map((m) => ({ name: name(m.name), indicators: names(m.indicators) }))
    : [];

export const mtmmAnalysis: AnalysisType<MtmmOptions, MtmmResult> = {
  id: 'mtmm',
  title: 'Multitrait-multimethod',
  sub: 'CFA models of an MTMM matrix: correlated uniqueness, method factors, CT-C(M−1)',
  group: 'Measurement',
  defaults: () => ({
    traits: [],
    methods: [],
    reference: '',
    methodLoadings: 'free',
    zeroResiduals: [],
    fitAs: 'lisrel',
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          traits: names(raw.traits),
          methods: parseMethods(raw.methods),
          reference: name(raw.reference),
          methodLoadings: oneOf(raw.methodLoadings, ['free', 'fixed'] as const, 'free'),
          zeroResiduals: names(raw.zeroResiduals),
          fitAs: oneOf(raw.fitAs, ['lisrel', 'mplus'] as const, 'lisrel'),
        }
      : null,
  Options: MtmmForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={mtmmPicture(options)}
      idPrefix="mtmm"
      empty="Choose at least two traits and two methods, with a measure for every trait by every method."
      shapes="Ellipses: trait factors (T_) and method factors (M_); boxes: the trait-by-method measures."
    />
  ),
  View: MtmmView,
  blocked: mtmmBlocked,
  fingerprint: (o, ctx) => {
    const i = mtmmInput(o, ctx);
    return columnsFingerprint(
      ctx,
      i.traits.flatMap((t) => t.indicators),
      [JSON.stringify(i)],
    );
  },
  run: async (o, ctx) => (await engine()).mtmmR(rawData(ctx)!, mtmmInput(o, ctx)),
  script: async (o, ctx) => (await engine()).mtmmScriptR(rawData(ctx)!, mtmmInput(o, ctx)),
  summary: (o) =>
    `${o.methods.length ? 'methods set' : 'methods by position'} · reference ${o.reference || 'first'}${o.zeroResiduals.length ? ` · ${o.zeroResiduals.length} residual${o.zeroResiduals.length === 1 ? '' : 's'} at 0` : ''}${o.fitAs === 'mplus' ? ' · fit as Mplus' : ''}`,
};
