// Multiway frequency analysis (R/multivariate.R, base R): hierarchical loglinear models of a table of two to eight
// factors, as SPSS HILOGLINEAR, LOGLINEAR and GENLOG print them (Tabachnick & Fidell 2013, ch. 16). The screening
// tests of the k-way effects and every partial association, the saturated model's parameters, and the fit,
// parameters and cells of a chosen model.

import { useState } from 'react';
import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { withLabelledCategories } from '../data/columns';
import { clampStrict } from '../parse';
import type {
  LoglinearInput,
  LoglinearParameter,
  LoglinearResult,
  LoglinearTest,
} from '../rengine/multivariate';
import {
  Choice,
  ColumnSelect,
  columnsFingerprint,
  isObj,
  missingColumns,
  name,
  names,
  NumField,
  oneOf,
  rawData,
} from './common';
import type { AnalysisCtx, AnalysisType, OptionsProps } from './types';

export type LoglinearOptions = LoglinearInput;

const CODINGS: [LoglinearInput['coding'], string][] = [
  ['effect', 'Effect (deviation): HILOGLINEAR, LOGLINEAR'],
  ['dummy', 'Dummy, against the last category: GENLOG'],
];

/** A model's terms as typed: "a*b, b*c, d". */
export const printTerms = (model: string[][]) => model.map((t) => t.join('*')).join(', ');

/** The terms of "a*b, b*c, d" (commas or new lines between terms, * between a term's factors). */
export function parseTerms(text: string, factors: string[]): string[][] {
  const terms = text
    .split(/[,\n]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => t.split('*').map((f) => f.trim()));
  for (const t of terms) {
    const bad = t.find((f) => !factors.includes(f));
    if (bad !== undefined) {
      throw new Error(
        bad ? `“${bad}” is not one of the chosen factors.` : 'A term has an empty factor.',
      );
    }
    if (new Set(t).size !== t.length) throw new Error(`“${t.join('*')}” names a factor twice.`);
  }
  return terms;
}

function TermsBox(props: {
  value: string[][];
  factors: string[];
  onChange: (v: string[][]) => void;
}) {
  const [text, setText] = useState(printTerms(props.value));
  const [err, setErr] = useState<string | null>(null);
  const commit = (t: string) => {
    try {
      props.onChange(parseTerms(t, props.factors));
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="field">
      <label htmlFor="ll-model">Model to fit (its highest-order terms)</label>
      <textarea
        id="ll-model"
        className="input"
        rows={2}
        value={text}
        placeholder="aware*benefit, harm*discomf"
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
      />
      <div className="hint">
        {err ??
          'The generating class of a hierarchical model: each term with every lower-order term inside it. Empty: screening only. A factor in no term is left out of the model (uniform over its categories).'}
      </div>
    </div>
  );
}

function LoglinearForm({ options: o, set, ctx, disabled }: OptionsProps<LoglinearOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <OrderedPicker
        label="Factors (two to eight)"
        columns={d.names.filter((n) => n !== o.count)}
        value={o.factors}
        onChange={(factors) => set({ ...o, factors })}
      />
      <ColumnSelect
        id="ll-count"
        label="Cell counts"
        value={o.count}
        columns={numeric}
        exclude={o.factors}
        optional="None: one row per case"
        onChange={(count) => set({ ...o, count })}
      />
      <TermsBox
        key={o.factors.join('|')}
        value={o.model}
        factors={o.factors}
        onChange={(model) => set({ ...o, model })}
      />
      <div className="row2">
        <Choice
          label="Parameter coding"
          value={o.coding}
          onChange={(coding) => set({ ...o, coding })}
          options={CODINGS}
        />
        <NumField
          id="ll-delta"
          label="Added to every cell (saturated parameters)"
          value={o.delta}
          lo={0}
          hi={1}
          step={0.1}
          onChange={(delta) => set({ ...o, delta })}
        />
      </div>
      <div className="hint">
        Models are fitted to convergence (iterative proportional fitting and Poisson maximum
        likelihood). SPSS HILOGLINEAR stops its fitting early by default, so on sparse tables its
        printed tests of the highest-order effects can differ in the second or third decimal.
      </div>
    </fieldset>
  );
}

const testRows = (ts: LoglinearTest[]): Row[] =>
  ts.map((t) => [
    c(t.k, undefined, 0),
    c(t.df, undefined, 0),
    c(t.lr, undefined, 3),
    pCell(t.plr),
    c(t.pearson, undefined, 3),
    pCell(t.ppearson),
  ]);
const TEST_COLUMNS = ['K', 'df', 'Likelihood-ratio χ²', 'p', 'Pearson χ²', 'p'];

const paramRows = (ps: LoglinearParameter[]): Row[] =>
  ps.map((p) => [
    c(p.parameter),
    c(p.estimate),
    c(p.se),
    c(p.z, undefined, 3),
    pCell(p.p),
    c(p.estimate - 1.96 * p.se),
    c(p.estimate + 1.96 * p.se),
  ]);
const PARAM_COLUMNS = ['Parameter', 'Estimate', 'SE', 'z', 'p', '95% CI lower', 'upper'];

function codingNote(r: LoglinearResult): string {
  return r.coding === 'effect'
    ? 'Effect coding: each factor’s parameters sum to zero over its categories, so the last category’s is minus the sum of those shown.'
    : 'Dummy coding: each parameter compares a category with the factor’s last category.';
}

function LoglinearView({ r }: { r: LoglinearResult }) {
  const m = r.model;
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        Factors {r.factors.map((f) => `${f} (${r.levels[f].length})`).join(' × ')}
        {r.count ? `, counts from ${r.count}` : ''}; N = {r.n}; R {r.engine.version}.
      </p>
      <Table
        title="Tests that the K-way and higher-order effects are zero"
        file="loglinear-higher"
        columns={TEST_COLUMNS}
        rows={testRows(r.higher)}
        note="Row K compares the model of every effect below order K with the saturated model."
      />
      <Table
        title="Tests that the K-way effects are zero"
        file="loglinear-kway"
        columns={TEST_COLUMNS}
        rows={testRows(r.kway)}
        note="The differences between consecutive rows above: whether the effects of order K, together, are needed."
      />
      <Table
        title="Partial associations"
        file="loglinear-partial"
        columns={['Effect', 'df', 'Partial χ²', 'p']}
        rows={r.partial.map((x) => [
          c(x.effect),
          c(x.df, undefined, 0),
          c(x.chisq, undefined, 3),
          pCell(x.p),
        ])}
        note="Each effect tested against the model of every effect of its order and lower: the likelihood-ratio χ² when that effect alone is dropped."
      />
      <Table
        title="Saturated model: parameters"
        file="loglinear-saturated"
        columns={PARAM_COLUMNS}
        rows={paramRows(r.saturated)}
        note={`${codingNote(r)} ${r.delta} added to every cell first. z = estimate / SE; the CI is estimate ± 1.96 SE.`}
      />
      {m && (
        <>
          <Table
            title={`Model ${m.terms.map((t) => t.join('*')).join(', ')}: fit`}
            file="loglinear-model-fit"
            columns={['Statistic', 'χ²', 'df', 'p']}
            rows={[
              [c('Likelihood ratio'), c(m.lr, undefined, 3), c(m.df, undefined, 0), pCell(m.plr)],
              [c('Pearson'), c(m.pearson, undefined, 3), c(m.df, undefined, 0), pCell(m.ppearson)],
            ]}
            note="A small χ² (large p) says the model reproduces the table: the effects left out are not needed."
          />
          <Table
            title="Model: parameters"
            file="loglinear-model-parameters"
            columns={PARAM_COLUMNS}
            rows={paramRows(m.parameters)}
            note={`${codingNote(r)} No constant added to the cells.`}
          />
          <Table
            title="Model: observed and expected counts"
            file="loglinear-model-cells"
            columns={[...r.factors, 'Observed', 'Expected', 'Residual', 'Standardized']}
            rows={m.cells.map((x) => [
              ...x.categories.map((k) => c(k)),
              c(x.observed, undefined, 0),
              c(x.expected, undefined, 3),
              c(x.residual, undefined, 3),
              c(x.std, undefined, 3),
            ])}
            note="Standardized residual: (observed − expected)/√expected."
          />
        </>
      )}
    </div>
  );
}

const loglinearColumns = (o: LoglinearOptions) => [...o.factors, o.count].filter(Boolean);

/** The raw data with the factors' value labels as their categories. */
const labelled = (ctx: AnalysisCtx, o: LoglinearOptions) =>
  withLabelledCategories(rawData(ctx)!, ctx.info, o.factors);

export const loglinearAnalysis: AnalysisType<LoglinearOptions, LoglinearResult> = {
  id: 'loglinear',
  title: 'Multiway frequency (loglinear)',
  sub: 'hierarchical loglinear models: k-way tests, partial associations, parameters, a chosen model',
  group: 'Basic statistics',
  cardTitle: (o) => `Loglinear${o.factors.length ? `: ${o.factors.join(' × ')}` : ''}`,
  defaults: () => ({ factors: [], count: '', model: [], coding: 'effect', delta: 0.5 }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          factors: names(raw.factors),
          count: name(raw.count),
          model: Array.isArray(raw.model)
            ? raw.model.filter(Array.isArray).map((t) => names(t))
            : [],
          coding: oneOf(
            raw.coding,
            CODINGS.map(([id]) => id),
            'effect',
          ),
          delta: clampStrict(raw.delta, 0, 1, 0.5),
        }
      : null,
  Options: LoglinearForm,
  View: ({ result }) => <LoglinearView r={result} />,
  blocked: (o, ctx) => {
    if (o.factors.length < 2 || o.factors.length > 8) return 'Choose two to eight factors.';
    if (o.count && o.factors.includes(o.count)) return 'The counts column cannot be a factor.';
    const stray = o.model.flat().find((f) => !o.factors.includes(f));
    if (stray) return `The model names “${stray}”, which is not one of the factors.`;
    return missingColumns(ctx, loglinearColumns(o), 'Loglinear analysis');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, loglinearColumns(o), [
      String(o.factors.length),
      printTerms(o.model),
      o.coding,
      String(o.delta),
    ]),
  run: async (o, ctx) => (await import('../rengine/multivariate')).loglinearR(labelled(ctx, o), o),
  script: async (o, ctx) =>
    (await import('../rengine/multivariate')).loglinearScriptR(labelled(ctx, o), o),
  summary: (o) =>
    `${o.factors.join(' × ') || '…'}${o.model.length ? ` · model ${printTerms(o.model)}` : ''}`,
};
