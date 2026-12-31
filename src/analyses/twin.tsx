// Classical twin models (Neale & Cardon 1992; Neale & Maes 2004): how much of a trait's variance is additive genetic
// (A), dominance (D) or common environment (C) and how much unique environment (E), from how much more alike MZ
// pairs are than DZ pairs. One row per pair; the trait of twin 1 and of twin 2 are two columns. The Cholesky ACE or
// ADE model is fitted by full-information ML (R/twin.R), with the nested models and likelihood-based intervals of
// the standardised components (a², c², e²) and, for several traits, of the genetic and environmental correlations.

import { OrderedPicker } from '../components/OrderedPicker';
import { c, Table, type Row } from '../components/results/Table';
import type { Dataset } from '../engine/types';
import type {
  TwinComponent,
  TwinEstimate,
  TwinInput,
  TwinResult,
  TwinTrait,
} from '../rengine/twin';
import { categoryName } from './maihda';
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
import { twinPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';
import { TwinCharts } from './cardCharts';

export type TwinOptions = TwinInput;

/** At most this many traits (a Cholesky of 4 traits has 30 paths per component). */
export const MAX_TWIN_TRAITS = 4;
/** At most this many distinct codes in a zygosity column. */
export const MAX_ZYGOSITY_CODES = 20;

const MODELS = [
  ['ACE', 'ACE'],
  ['ADE', 'ADE'],
] as const;
const LEVELS = [
  ['0.9', '90%'],
  ['0.95', '95%'],
  ['0.99', '99%'],
] as const;

const COMPONENT_NAMES: Record<TwinComponent, string> = {
  A: 'additive genetic',
  C: 'common environment',
  D: 'dominance',
  E: 'unique environment',
};

/** A trait's name from its two columns: their common stem without a trailing 1/2 (bmi1, bmi2 → bmi). */
export function traitName(twin1: string, twin2: string): string {
  let k = 0;
  while (k < twin1.length && k < twin2.length && twin1[k] === twin2[k]) k++;
  const stem = twin1.slice(0, k).replace(/[\s._-]+(t(win)?)?$|[\s._-]*twin$/i, '');
  return stem || twin1;
}

/** The column for twin 2 that goes with twin 1's column: the same name with its last 1 made 2. */
export function partnerOf(twin1: string, columns: string[]): string {
  const m = twin1.match(/^(.*)1([^0-9]*)$/);
  const guess = m ? `${m[1]}2${m[2]}` : '';
  return columns.includes(guess) ? guess : '';
}

/** The distinct codes of a column, sorted, or null when it has too many to be a zygosity. */
export function codesOf(data: Dataset, column: string): number[] | null {
  const k = data.names.indexOf(column);
  if (k < 0) return [];
  const seen = new Set<number>();
  for (const v of data.cols[k]) {
    if (Number.isNaN(v)) continue;
    seen.add(v);
    if (seen.size > MAX_ZYGOSITY_CODES) return null;
  }
  return [...seen].sort((a, b) => a - b);
}

function TraitRow({
  trait,
  columns,
  used,
  onChange,
  onRemove,
  index,
}: {
  trait: TwinTrait;
  columns: string[];
  used: string[];
  onChange: (t: TwinTrait) => void;
  onRemove: () => void;
  index: number;
}) {
  const set = (twin1: string, twin2: string) =>
    onChange({ twin1, twin2, name: twin1 && twin2 ? traitName(twin1, twin2) : twin1 });
  return (
    <div>
      <div className="row2">
        <ColumnSelect
          id={`twin-t1-${index}`}
          label={`Trait ${index + 1}: twin 1`}
          value={trait.twin1}
          columns={columns}
          exclude={used}
          onChange={(t1) => set(t1, trait.twin2 || partnerOf(t1, columns))}
        />
        <ColumnSelect
          id={`twin-t2-${index}`}
          label="twin 2"
          value={trait.twin2}
          columns={columns}
          exclude={used}
          onChange={(t2) => set(trait.twin1, t2)}
        />
      </div>
      {index > 0 && (
        <button
          className="btn sm ghost"
          onClick={onRemove}
          aria-label={`Remove trait ${index + 1}`}
        >
          Remove trait {index + 1}
        </button>
      )}
    </div>
  );
}

function CodePicker({
  label,
  codes,
  value,
  other,
  nameOf,
  onChange,
}: {
  label: string;
  codes: number[];
  value: number[];
  other: number[];
  nameOf: (k: number) => string;
  onChange: (v: number[]) => void;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="chips">
        {codes.map((k) => (
          <label key={k} className="check">
            <input
              type="checkbox"
              checked={value.includes(k)}
              disabled={other.includes(k)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...value, k].sort((a, b) => a - b)
                    : value.filter((x) => x !== k),
                )
              }
            />
            <span>{nameOf(k)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function TwinForm({ options: o, set, ctx, disabled }: OptionsProps<TwinOptions>) {
  const d = rawData(ctx);
  if (!d)
    return <div className="empty-results">Import raw data first (one row per twin pair).</div>;
  const codes = o.zygosity ? codesOf(d, o.zygosity) : [];
  const nameOf = (k: number) => {
    const n = categoryName(d, ctx.info, o.zygosity, String(k));
    return n === String(k) ? n : `${k}: ${n}`;
  };
  const traitCols = o.traits.flatMap((t) => [t.twin1, t.twin2]).filter(Boolean);
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  const setTrait = (i: number, t: TwinTrait) =>
    set({ ...o, traits: o.traits.map((x, j) => (j === i ? t : x)) });
  return (
    <fieldset className="card-options" disabled={disabled}>
      <ColumnSelect
        id="twin-zygosity"
        label="Zygosity"
        value={o.zygosity}
        columns={d.names}
        exclude={[...traitCols, ...o.covariates]}
        onChange={(zygosity) => set({ ...o, zygosity, mz: [], dz: [] })}
      />
      {codes === null ? (
        <div className="hint warn">
          {o.zygosity} has more than {MAX_ZYGOSITY_CODES} different values: choose the column that
          codes each pair’s zygosity.
        </div>
      ) : codes.length > 0 ? (
        <div className="row2">
          <CodePicker
            label="MZ pairs"
            codes={codes}
            value={o.mz}
            other={o.dz}
            nameOf={nameOf}
            onChange={(mz) => set({ ...o, mz })}
          />
          <CodePicker
            label="DZ pairs"
            codes={codes}
            value={o.dz}
            other={o.mz}
            nameOf={nameOf}
            onChange={(dz) => set({ ...o, dz })}
          />
        </div>
      ) : null}
      {o.traits.map((t, i) => (
        <TraitRow
          key={i}
          index={i}
          trait={t}
          columns={numeric.filter((n) => n !== o.zygosity && !o.covariates.includes(n))}
          used={traitCols.filter((n) => n !== t.twin1 && n !== t.twin2)}
          onChange={(x) => setTrait(i, x)}
          onRemove={() => set({ ...o, traits: o.traits.filter((_, j) => j !== i) })}
        />
      ))}
      {o.traits.length < MAX_TWIN_TRAITS && (
        <button
          className="btn sm"
          onClick={() => set({ ...o, traits: [...o.traits, { name: '', twin1: '', twin2: '' }] })}
        >
          Add a trait
        </button>
      )}
      <Choice
        label="Model"
        value={o.model}
        options={MODELS}
        onChange={(model) => set({ ...o, model })}
        hint="ACE: genes, common and unique environment. ADE (dominance instead of common environment) when MZ pairs are more than twice as alike as DZ pairs: C and D cannot both be estimated from twins reared together."
      />
      <OrderedPicker
        label="Covariates of the means (e.g. age, sex; optional)"
        columns={numeric.filter((n) => n !== o.zygosity && !traitCols.includes(n))}
        value={o.covariates}
        onChange={(covariates) => set({ ...o, covariates })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={o.intervals}
          onChange={(e) => set({ ...o, intervals: e.target.checked })}
        />
        <span>Likelihood-based confidence intervals (two extra fits per quantity)</span>
      </label>
      {o.intervals && (
        <Choice
          label="Confidence level"
          value={String(o.level) as (typeof LEVELS)[number][0]}
          options={LEVELS}
          onChange={(v) => set({ ...o, level: Number(v) })}
        />
      )}
      <div className="hint">
        One row per pair. Pairs with other zygosity codes are left out; a missing trait value is
        left out of its pair’s likelihood (FIML); pairs with a missing covariate are left out.
      </div>
    </fieldset>
  );
}

const pct = (x: number | null) => (x === null ? '—' : `${(100 * x).toFixed(1)}%`);
const fix = (x: number | null, d = 3) => (x === null ? '—' : x.toFixed(d));

/** An estimate with its interval, e.g. "78.1% [71.0, 81.0]" or "−0.31 [−0.38, −0.23]". */
export function withInterval(e: TwinEstimate | undefined, intervals: boolean): string {
  if (!e || e.est === null) return '—';
  const percent = e.kind === 'proportion';
  const f = (x: number) => (percent ? (100 * x).toFixed(1) : x.toFixed(2));
  const main = percent ? pct(e.est) : fix(e.est, 2);
  if (!intervals) return main;
  const lo = e.lower === null ? '?' : f(e.lower);
  const hi = e.upper === null ? '?' : f(e.upper);
  return `${main} [${lo}, ${hi}]`;
}

/** An estimate of the result. */
export function findEstimate(
  r: TwinResult,
  kind: TwinEstimate['kind'],
  component: TwinComponent,
  a: string,
  b = a,
): TwinEstimate | undefined {
  return r.estimates.find(
    (e) =>
      e.kind === kind &&
      e.component === component &&
      ((e.traits[0] === a && e.traits[1] === b) || (e.traits[0] === b && e.traits[1] === a)),
  );
}

function TwinTables({ r }: { r: TwinResult }) {
  const comps = r.model.split('') as TwinComponent[];
  const lvl = `${Math.round(100 * r.level)}%`;
  const corrRows: Row[] = r.twinCorrelations.map((t) => [
    c(t.trait),
    c(fix(t.mz)),
    c(fix(t.dz)),
    c(
      t.mz === null || t.dz === null
        ? ''
        : t.mz > 2 * t.dz
          ? 'rMZ > 2 rDZ: dominance (ADE)'
          : t.mz > t.dz
            ? 'rDZ ≥ rMZ / 2: common environment possible (ACE)'
            : 'rMZ ≤ rDZ: no genetic signal',
    ),
  ]);
  const full = r.fits[0];
  const fitRows: Row[] = r.fits.map((f) => [
    c(f.model),
    c(-2 * f.logLik),
    c(f.npar, '', 0),
    c(f.aic),
    c(f.chisq === null ? '' : f.chisq),
    c(f.df === null ? '' : f.df, '', 0),
    c(f.p === null ? '' : f.p, f.p !== null && f.p < 0.05 ? 'warn' : ''),
  ]);
  const best = [...r.fits].sort((a, b) => a.aic - b.aic)[0];
  const propRows: Row[] = r.traits.map((t) => [
    c(t),
    ...comps.map((k) => c(withInterval(findEstimate(r, 'proportion', k, t), r.intervals))),
  ]);
  const pairs: [string, string][] = [];
  for (let i = 0; i < r.traits.length; i++)
    for (let j = i + 1; j < r.traits.length; j++) pairs.push([r.traits[i], r.traits[j]]);
  const rgRows: Row[] = pairs.map(([a, b]) => [
    c(`${a} ↔ ${b}`),
    ...comps.map((k) => c(withInterval(findEstimate(r, 'correlation', k, a, b), r.intervals))),
  ]);
  const compRows: Row[] = r.traits.flatMap((t, i) =>
    r.traits
      .slice(0, i + 1)
      .map((u, j) => [
        c(i === j ? t : `${t} ↔ ${u}`),
        ...comps.map((k) => c(r.components[k]?.[i]?.[j] ?? null)),
      ]),
  );
  const meanRows: Row[] = r.traits.map((t, i) => [
    c(t),
    c(r.means[i]),
    ...r.beta.map((b) => c(b.weights[i])),
  ]);
  const first = r.traits[0];
  const h2 = findEstimate(r, 'proportion', 'A', first);
  const e2 = findEstimate(r, 'proportion', 'E', first);
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        {r.n.mz} MZ and {r.n.dz} DZ pairs; Cholesky {r.model} model by full-information ML (base R{' '}
        {r.engine.version}).
      </p>
      {h2 && h2.est !== null && (
        <p className="hint">
          In words: {pct(h2.est)} of the differences in {first} between people are due to additive
          genetic differences (heritability, a²)
          {r.intervals && h2.lower !== null && h2.upper !== null
            ? `, ${lvl} CI ${pct(h2.lower)} to ${pct(h2.upper)}`
            : ''}
          ; {pct(e2?.est ?? null)} to environments the twins do not share (and measurement error).
          {best.model !== r.model ? ` By AIC the simpler ${best.model} model fits best.` : ''}
        </p>
      )}
      <Table
        title="Twin correlations"
        file="twin-correlations"
        columns={['Trait', 'MZ', 'DZ', 'Pattern']}
        rows={corrRows}
        note="Pearson correlations of twin 1 with twin 2 in pairs with both values. MZ twins share all their genes, DZ twins half on average: A predicts rDZ = rMZ / 2, C raises both alike, D lowers rDZ to rMZ / 4."
      />
      <Table
        title="Models"
        file="twin-models"
        columns={['Model', '−2 log L', 'Parameters', 'AIC', `Δχ² vs ${full.model}`, 'df', 'p']}
        rows={fitRows}
        note={`Each nested model drops components of the ${full.model} model; a small p says the dropped components are needed. The variances tested lie on the boundary of their range (0), so these p-values are conservative (the correct one is about half for one component).`}
      />
      <Table
        title={`Standardised components${r.intervals ? ` (${lvl} likelihood-based CIs)` : ''}`}
        file="twin-proportions"
        columns={['Trait', ...comps.map((k) => `${k.toLowerCase()}² (${COMPONENT_NAMES[k]})`)]}
        rows={propRows}
        note="Each component’s share of the trait’s variance; they add to 100%. a² is the (narrow-sense) heritability. Likelihood-based (profile) intervals, as OpenMx’s mxCI: unlike ± 1.96 SE they stay within 0 and 1."
      />
      {rgRows.length > 0 && (
        <Table
          title={`Genetic and environmental correlations${r.intervals ? ` (${lvl} CIs)` : ''}`}
          file="twin-correlations-components"
          columns={['Traits', ...comps.map((k) => `r${k}`)]}
          rows={rgRows}
          note="rA: how much the genes affecting one trait also affect the other; rE: the same for unique environments. — where a component explains (almost) none of a trait’s variance."
        />
      )}
      <Table
        title="Variance components"
        file="twin-components"
        columns={['', ...comps]}
        rows={compRows}
        note="The full model’s unstandardised variances and covariances (A = Xa Xa′, …, lower-triangular Cholesky paths)."
      />
      <Table
        title="Means"
        file="twin-means"
        columns={['Trait', r.beta.length ? 'Intercept' : 'Mean', ...r.beta.map((b) => b.covariate)]}
        rows={meanRows}
        note={
          r.beta.length
            ? 'Equal for both twins and both zygosities; the intercept is the mean where the covariates are 0.'
            : 'Equal for both twins and both zygosities.'
        }
      />
    </div>
  );
}

function twinBlocked(o: TwinOptions, ctx: AnalysisCtx): string | null {
  if (!o.zygosity) return 'Choose the zygosity column.';
  if (!o.mz.length || !o.dz.length) return 'Choose the zygosity codes of the MZ and the DZ pairs.';
  if (o.mz.some((k) => o.dz.includes(k))) return 'A zygosity code cannot be both MZ and DZ.';
  if (!o.traits.length) return 'Add a trait: its column for twin 1 and for twin 2.';
  if (o.traits.length > MAX_TWIN_TRAITS) return `At most ${MAX_TWIN_TRAITS} traits.`;
  if (o.traits.some((t) => !t.twin1 || !t.twin2))
    return 'Choose both columns (twin 1 and twin 2) of every trait.';
  const cols = o.traits.flatMap((t) => [t.twin1, t.twin2]);
  if (new Set(cols).size !== cols.length) return 'Each column may be one trait of one twin only.';
  if (cols.includes(o.zygosity) || o.covariates.some((k) => cols.includes(k) || k === o.zygosity))
    return 'The zygosity column and the covariates cannot also be traits.';
  const missing = missingColumns(ctx, [o.zygosity, ...o.covariates, ...cols], 'Twin models');
  if (missing) return missing;
  const d = rawData(ctx);
  if (d && codesOf(d, o.zygosity) === null)
    return `${o.zygosity} has more than ${MAX_ZYGOSITY_CODES} different values: choose the zygosity column.`;
  return null;
}

const codes = (v: unknown): number[] =>
  Array.isArray(v) ? v.map(Number).filter((x) => Number.isFinite(x)) : [];

function parseTraits(v: unknown): TwinTrait[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((t) => {
    const twin1 = name(t.twin1) ?? '';
    const twin2 = name(t.twin2) ?? '';
    return {
      twin1,
      twin2,
      name: name(t.name) || (twin1 && twin2 ? traitName(twin1, twin2) : twin1),
    };
  });
}

export const twinAnalysis: AnalysisType<TwinOptions, TwinResult> = {
  id: 'twin',
  title: 'Twin models (ACE, ADE)',
  sub: 'heritability and environment from MZ and DZ pairs: Cholesky ACE/ADE, nested models, profile CIs',
  group: 'Behaviour genetics',
  defaults: () => ({
    traits: [{ name: '', twin1: '', twin2: '' }],
    zygosity: '',
    mz: [],
    dz: [],
    model: 'ACE',
    covariates: [],
    level: 0.95,
    intervals: true,
  }),
  parseOptions: (raw) => {
    if (!isObj(raw)) return null;
    const level = Number(raw.level);
    return {
      traits: parseTraits(raw.traits),
      zygosity: name(raw.zygosity) ?? '',
      mz: codes(raw.mz),
      dz: codes(raw.dz),
      model: oneOf<TwinOptions['model']>(raw.model, ['ACE', 'ADE'], 'ACE'),
      covariates: names(raw.covariates),
      level: [0.9, 0.95, 0.99].includes(level) ? level : 0.95,
      intervals: raw.intervals !== false,
    };
  },
  Options: TwinForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={twinPicture(options)}
      idPrefix="twin"
      empty="Choose a trait’s two twin columns."
      shapes="Circles: the latent components A (additive genetic), C (shared environment) or D (dominance) and E (unique environment) of each twin; boxes: the observed scores. Two-headed arrows: the components’ correlations between twins."
    />
  ),
  View: ({ result }) => (
    <>
      <TwinCharts r={result} />
      <TwinTables r={result} />
    </>
  ),
  blocked: twinBlocked,
  fingerprint: (o, ctx) =>
    columnsFingerprint(
      ctx,
      [o.zygosity, ...o.covariates, ...o.traits.flatMap((t) => [t.twin1, t.twin2])],
      [o.model, o.mz.join(','), o.dz.join(','), String(o.level), String(o.intervals)],
    ),
  run: async (o, ctx) => (await import('../rengine/twin')).twinR(rawData(ctx)!, o),
  script: async (o, ctx) => (await import('../rengine/twin')).twinScriptR(rawData(ctx)!, o),
  summary: (o) =>
    `${o.model} of ${o.traits.map((t) => t.name || '…').join(', ') || '…'}${o.covariates.length ? ` · means on ${o.covariates.join(', ')}` : ''}`,
};
