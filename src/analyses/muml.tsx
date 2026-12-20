// Two-level CFA card by Muthén's (1994) MUML estimator (R/muml.R, ps_muml; Mplus ESTIMATOR = MUML; Byrne 2012,
// ch. 12): the diagram's factors within clusters, and between clusters either factors (each indicator on one of
// them: the first factor that lists it unless set) or a saturated level. Fit as Mplus reports it, ICCs, and the
// estimates of each level standardised by that level's variances.

import { c, pCell, Table, type Row } from '../components/results/Table';
import type { MumlEstimate, MumlInput, MumlResult } from '../rengine/muml';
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
import { chosen, FactorPicker, modelFactors } from './invariance';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

const engine = () => import('../rengine/muml');

/** `factors`: the diagram's factors by name (empty: all); `betweenOf`: indicator → between factor, where set. */
export interface MumlOptions {
  factors: string[];
  cluster: string;
  between: MumlInput['between'];
  betweenOf: Record<string, string>;
}

/** The input of a run: the chosen factors; the between factors kept only where they still list the indicator. */
export function mumlInput(o: MumlOptions, ctx: AnalysisCtx): MumlInput {
  const factors = chosen(o.factors, ctx);
  const betweenOf: Record<string, string> = {};
  for (const [item, f] of Object.entries(o.betweenOf))
    if (factors.some((k) => k.name === f && k.indicators.includes(item))) betweenOf[item] = f;
  return { factors, cluster: o.cluster, between: o.between, betweenOf };
}

/** An indicator's between factor: as set, else the first chosen factor that lists it. */
export const betweenFactor = (i: MumlInput, item: string) =>
  i.betweenOf[item] ?? i.factors.find((f) => f.indicators.includes(item))?.name ?? '';

/** Why the card cannot run (null when it can). */
export function mumlBlocked(o: MumlOptions, ctx: AnalysisCtx): string | null {
  if (!rawData(ctx))
    return 'A two-level CFA needs raw data: import a dataset (not a covariance matrix).';
  if (!ctx.model?.constructs.length)
    return 'Draw a measurement model first (Model tab): the card uses its factors.';
  const gone = o.factors.filter((s) => !modelFactors(ctx).some((f) => f.name === s));
  if (gone.length)
    return `Not a factor of the diagram with two or more indicators in the data: ${gone.join(', ')}.`;
  const i = mumlInput(o, ctx);
  if (!i.factors.length)
    return 'The diagram has no factor with two or more indicators in the data.';
  const markers = i.factors.map((f) => f.indicators[0]);
  if (new Set(markers).size < markers.length)
    return 'Two factors share their first indicator, which sets each factor’s scale: reorder the indicators.';
  if (!o.cluster) return 'Choose the cluster column.';
  const items = [...new Set(i.factors.flatMap((f) => f.indicators))];
  if (items.includes(o.cluster)) return 'The cluster column cannot be an indicator.';
  if (items.length > 40) return 'At most 40 indicators.';
  if (o.between === 'factors') {
    const lone = i.factors.find(
      (f) => items.filter((x) => betweenFactor(i, x) === f.name).length === 1,
    );
    if (lone)
      return `The between factor of “${lone.name}” has one indicator: give it another, or leave the between level saturated.`;
  }
  return missingColumns(ctx, [...items, o.cluster], 'A two-level CFA');
}

function Form({ options: o, set, ctx, disabled }: OptionsProps<MumlOptions>) {
  const columns = rawData(ctx)?.names ?? [];
  const i = mumlInput(o, ctx);
  const items = [...new Set(i.factors.flatMap((f) => f.indicators))];
  const shared = items.filter((x) => i.factors.filter((f) => f.indicators.includes(x)).length > 1);
  const assign = (item: string, f: string) =>
    set({ ...o, betweenOf: { ...o.betweenOf, [item]: f } });
  return (
    <fieldset className="card-options" disabled={disabled}>
      <p className="hint" style={{ marginTop: 0 }}>
        Muthén’s (1994) MUML estimator (Mplus ESTIMATOR = MUML): the pooled within-cluster and the
        between-cluster covariance matrices fitted together. The diagram’s factors hold within
        clusters; between clusters the same factors, or a saturated level.
      </p>
      <FactorPicker value={o.factors} onChange={(factors) => set({ ...o, factors })} ctx={ctx} />
      <ColumnSelect
        id="muml-cluster"
        label="Cluster"
        value={o.cluster}
        columns={columns}
        exclude={items}
        onChange={(cluster) => set({ ...o, cluster })}
      />
      <Choice
        label="Between clusters"
        value={o.between}
        options={[
          ['factors', 'Factors'],
          ['saturated', 'Saturated'],
        ]}
        onChange={(between) => set({ ...o, between })}
        hint={
          o.between === 'factors'
            ? 'Each indicator loads on one between factor; the factors covary.'
            : 'Every between-cluster variance and covariance free: the fit is the within model’s.'
        }
      />
      {o.between === 'factors' && shared.length > 0 && (
        <table className="grid">
          <thead>
            <tr>
              <th>Indicator of two factors</th>
              <th>Between factor</th>
            </tr>
          </thead>
          <tbody>
            {shared.map((item) => (
              <tr key={item}>
                <td>{item}</td>
                <td>
                  <select
                    className="input"
                    aria-label={`Between factor of ${item}`}
                    value={betweenFactor(i, item)}
                    onChange={(e) => assign(item, e.target.value)}
                  >
                    {i.factors
                      .filter((f) => f.indicators.includes(item))
                      .map((f) => (
                        <option key={f.name} value={f.name}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </fieldset>
  );
}

const KIND: Record<MumlEstimate['kind'], string> = {
  loading: 'Loadings',
  residual: 'Residual variances',
  variance: 'Variances',
  covariance: 'Covariances',
};

function label(e: MumlEstimate) {
  if (e.kind === 'loading') return `${e.lhs} → ${e.rhs}`;
  if (e.kind === 'covariance') return `${e.lhs} with ${e.rhs}`;
  return e.lhs;
}

function LevelTable({ r, level }: { r: MumlResult; level: MumlEstimate['level'] }) {
  const rows = r.estimates.filter((e) => e.level === level);
  const order: MumlEstimate['kind'][] = ['loading', 'covariance', 'variance', 'residual'];
  return (
    <Table
      title={level === 'within' ? 'Within clusters' : 'Between clusters'}
      file={`muml-${level}`}
      columns={['Parameter', 'Kind', 'Estimate', 'SE', 'z', 'p', 'Standardised']}
      rows={order.flatMap((k) =>
        rows
          .filter((e) => e.kind === k)
          .map(
            (e): Row => [c(label(e)), c(KIND[k]), c(e.est), c(e.se), c(e.z), pCell(e.p), c(e.std)],
          ),
      )}
      note={
        level === 'within'
          ? 'Standardised by the within-cluster variances of the model (Mplus’s STDYX within). A factor’s first indicator has loading 1 (no SE).'
          : 'Standardised by the between-cluster variances of the model (Mplus’s STDYX between).'
      }
    />
  );
}

function View({ result: r }: { result: MumlResult }) {
  const f = r.fit;
  return (
    <div className="tables">
      <Table
        title="Fit (as Mplus reports MUML)"
        file="muml-fit"
        columns={['Measure', 'Value']}
        rows={[
          [c('χ²'), c(f.chisq, undefined, 3)],
          [c('df'), c(f.df, undefined, 0)],
          [c('p'), pCell(f.pvalue)],
          [c('CFI'), c(f.cfi)],
          [c('TLI'), c(f.tli)],
          [c('RMSEA'), c(f.rmsea)],
          [c('RMSEA 90% interval'), c(`${f.rmsea_lo.toFixed(3)} – ${f.rmsea_hi.toFixed(3)}`)],
          [c('P(RMSEA ≤ .05)'), c(f.rmsea_close)],
          [c('SRMR within'), c(f.srmr_within)],
          [c('SRMR between'), c(f.srmr_between)],
          [c('Baseline χ² (df)'), c(`${f.baseline_chisq.toFixed(3)} (${f.baseline_df})`)],
          [c('Free parameters'), c(f.npar, undefined, 0)],
        ]}
        note={`${r.n} cases in ${r.clusters} clusters (complete cases); quasi-average cluster size c = ${r.c.toFixed(3)}. Estimates minimise (N − G) F_W + (G − 1) F_B (Muthén 1994); χ² is reported as Mplus reports it, (N − G) F_W + G F_B; RMSEA with N; the baseline has no covariances at either level; SRMR from the correlation residuals of the pooled within and the between matrices.${r.saturated ? ' Between level saturated.' : ''}`}
      />
      <Table
        title="Intraclass correlations"
        file="muml-icc"
        columns={['Indicator', 'ICC']}
        rows={r.icc.map((x): Row => [c(x.item), c(x.icc)])}
        note="Muthén’s (1994) estimates: the between variance (S_B − S_PW) / c over the total. Mplus’s own ICCs can differ in the third decimal."
      />
      <LevelTable r={r} level="within" />
      <LevelTable r={r} level="between" />
    </div>
  );
}

const parseBetweenOf = (raw: unknown): Record<string, string> => {
  if (!isObj(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw).slice(0, 40))
    if (typeof v === 'string') out[name(k)] = name(v);
  return out;
};

export const mumlAnalysis: AnalysisType<MumlOptions, MumlResult> = {
  id: 'muml',
  title: 'Two-level CFA (MUML)',
  sub: 'factors within and between clusters by Muthén’s MUML estimator, fit as Mplus reports it (lavaan)',
  group: 'Measurement',
  defaults: () => ({ factors: [], cluster: '', between: 'factors', betweenOf: {} }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          factors: names(raw.factors),
          cluster: name(raw.cluster),
          between: oneOf(raw.between, ['factors', 'saturated'] as const, 'factors'),
          betweenOf: parseBetweenOf(raw.betweenOf),
        }
      : null,
  Options: Form,
  View,
  blocked: mumlBlocked,
  fingerprint: (o, ctx) => {
    const i = mumlInput(o, ctx);
    return columnsFingerprint(
      ctx,
      [...i.factors.flatMap((f) => f.indicators), o.cluster],
      [JSON.stringify(i)],
    );
  },
  run: async (o, ctx) => (await engine()).mumlR(rawData(ctx)!, mumlInput(o, ctx)),
  script: async (o, ctx) => (await engine()).mumlScriptR(rawData(ctx)!, mumlInput(o, ctx)),
  summary: (o) =>
    `${o.factors.length ? o.factors.join(', ') : 'all factors'} in clusters of ${o.cluster || '…'} · between ${o.between}`,
};
