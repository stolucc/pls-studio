// Discriminant function analysis (R/multivariate.R, base R), as SPSS DISCRIMINANT and SAS DISCRIM / CANDISC print it
// (Tabachnick & Fidell 2013, ch. 9): the canonical discriminant functions with their peel-off tests, the
// coefficients, structure matrix and centroids, Fisher's classification functions, the classification of the cases
// (resubstitution and leave-one-out) and Box's test of equal covariance matrices.

import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import { withLabelledCategories } from '../data/columns';
import type { DiscrimInput, DiscrimResult } from '../rengine/multivariate';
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
import { DiscrimCharts } from './cardCharts';

export type DiscrimOptions = DiscrimInput;

const PRIORS: [DiscrimInput['priors'], string][] = [
  ['equal', 'Equal (SPSS’s default)'],
  ['proportional', 'Proportional to the group sizes'],
];
const RULES: [DiscrimInput['rule'], string][] = [
  ['linear', 'Linear: the pooled covariance matrix'],
  ['quadratic', 'Quadratic: each group’s own covariance matrix'],
];

function DiscrimForm({ options: o, set, ctx, disabled }: OptionsProps<DiscrimOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <ColumnSelect
        id="discrim-group"
        label="Grouping variable"
        value={o.group}
        columns={d.names}
        exclude={o.predictors}
        onChange={(group) => set({ ...o, group })}
      />
      <OrderedPicker
        label="Predictors"
        columns={numeric.filter((n) => n !== o.group)}
        value={o.predictors}
        onChange={(predictors) => set({ ...o, predictors })}
      />
      <div className="row2">
        <Choice
          label="Prior probabilities"
          value={o.priors}
          onChange={(priors) => set({ ...o, priors })}
          options={PRIORS}
        />
        <Choice
          label="Classification rule"
          value={o.rule}
          onChange={(rule) => set({ ...o, rule })}
          options={RULES}
        />
      </div>
      <div className="field">
        <label className="check">
          <input
            type="checkbox"
            checked={o.crossValidate}
            onChange={(e) => set({ ...o, crossValidate: e.target.checked })}
          />{' '}
          Also classify each case by the functions computed without it (leave-one-out)
        </label>
      </div>
      <div className="hint">
        Direct entry of every predictor (stepwise selection is not offered). The quadratic rule
        needs each group to have more cases than predictors; Box’s test (below the results) says
        whether the groups’ covariance matrices differ.
      </div>
    </fieldset>
  );
}

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

/** A classification table: counts by actual (rows) and predicted (columns) group, with the hit rates. */
function ClassTable(props: { title: string; file: string; r: DiscrimResult; t: number[][] }) {
  const { r, t } = props;
  const total = t.flat().reduce((a, b) => a + b, 0);
  const hits = t.reduce((a, row, i) => a + row[i], 0);
  const rate = t.map((row, i) => 1 - row[i] / row.reduce((a, b) => a + b, 0));
  const weighted = rate.reduce((a, e, i) => a + r.prior[i] * e, 0);
  const rows: Row[] = t.map((row, i) => [
    c(r.groups[i]),
    ...row.map((x) => c(x, undefined, 0)),
    c(
      row.reduce((a, b) => a + b, 0),
      undefined,
      0,
    ),
    c(pct(1 - rate[i])),
  ]);
  return (
    <Table
      title={props.title}
      file={props.file}
      columns={['Actual group', ...r.groups, 'Total', 'Correct']}
      rows={rows}
      note={`${pct(hits / total)} of the cases classified correctly. Error rate weighted by the priors (as SAS prints it): ${weighted.toFixed(4)}.`}
    />
  );
}

function DiscrimView({ r }: { r: DiscrimResult }) {
  const q = r.functions.length;
  const fn = Array.from({ length: q }, (_, j) => `Function ${j + 1}`);
  const totalEigen = r.functions.reduce((a, f) => a + f.eigen, 0);
  let cumulative = 0;
  const functions: Row[] = r.functions.map((f, j) => {
    cumulative += f.eigen;
    return [
      c(j + 1, undefined, 0),
      c(f.eigen),
      c(pct(f.eigen / totalEigen)),
      c(pct(cumulative / totalEigen)),
      c(f.canr),
      c(f.adjusted ?? null),
      c(f.se),
      c(f.canr ** 2),
    ];
  });
  const tests: Row[] = r.tests.map((t, m) => [
    c(m + 1 === q ? `${m + 1}` : `${m + 1} through ${q}`),
    c(t.lambda),
    c(t.chisq, undefined, 3),
    c(t.df, undefined, 0),
    pCell(t.p),
    c(t.f, undefined, 3),
    c(t.df1, undefined, 0),
    c(t.df2, undefined, 2),
    pCell(t.pf),
  ]);
  const byPredictor = (m: number[][]): Row[] =>
    r.predictors.map((p, i) => [c(p), ...m[i].map((x) => c(x))]);
  const univariate: Row[] = r.predictors.map((p, i) => {
    const u = r.univariate[i];
    return [
      c(p),
      c(u.lambda),
      c(u.f, undefined, 3),
      c(u.df1, undefined, 0),
      c(u.df2, undefined, 0),
      pCell(u.p),
    ];
  });
  const groups: Row[] = r.groups.map((g, i) => [
    c(g),
    c(r.groupN[i], undefined, 0),
    c(r.prior[i]),
    ...r.means[i].map((x) => c(x)),
  ]);
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        {r.predictors.join(', ')} by {r.group}, N = {r.n} (cases with a missing value left out);{' '}
        {r.priors} priors, {r.rule} classification; R {r.engine.version}.
      </p>
      <Table
        title="Groups"
        file="discrim-groups"
        columns={['Group', 'N', 'Prior', ...r.predictors]}
        rows={groups}
        note="Group sizes, prior probabilities and the group means of the predictors."
      />
      <Table
        title="Tests of equality of group means"
        file="discrim-univariate"
        columns={['Predictor', 'Wilks’ λ', 'F', 'df1', 'df2', 'p']}
        rows={univariate}
        note="Each predictor on its own (one-way ANOVA), as SPSS prints it."
      />
      <Table
        title="Canonical discriminant functions"
        file="discrim-functions"
        columns={[
          'Function',
          'Eigenvalue',
          '% of variance',
          'Cumulative %',
          'Canonical r',
          'Adjusted r',
          'SE',
          'r²',
        ]}
        rows={functions}
        note="Eigenvalues of W⁻¹B (within- and between-group SSCP matrices). Adjusted r: Lawley’s bias correction, as SAS prints it, left blank where it fails (above the unadjusted value or the previous adjusted one); SE: (1 − r²)/√(N − 1)."
      />
      <Table
        title="Tests of the functions (peel-off)"
        file="discrim-tests"
        columns={['Functions', 'Wilks’ λ', 'χ²', 'df', 'p', 'F', 'df1', 'df2', 'p (F)']}
        rows={tests}
        note="Each row tests the functions from that one on together. Bartlett’s χ² (SPSS) and Rao’s F (SAS) approximations of Wilks’ λ; the first row is the MANOVA of the predictors by group."
      />
      <Table
        title="Standardized canonical discriminant function coefficients"
        file="discrim-standardized"
        columns={['Predictor', ...fn]}
        rows={byPredictor(r.standardized)}
        note="Coefficients for the predictors standardized by their pooled within-group standard deviations. Each function is turned so that its coefficients sum to a positive number, as SPSS and SAS print them (a function’s sign is arbitrary)."
      />
      <Table
        title="Structure matrix"
        file="discrim-structure"
        columns={['Predictor', ...fn]}
        rows={byPredictor(r.structure)}
        note="Pooled within-group correlations of the predictors with the functions (loadings)."
      />
      <Table
        title="Unstandardized coefficients"
        file="discrim-raw"
        columns={['', ...fn]}
        rows={[
          ...byPredictor(r.raw),
          [c('(Constant)'), ...r.raw[r.predictors.length].map((x) => c(x))],
        ]}
        note="Raw coefficients and the constant that gives the functions a mean of 0 over all cases."
      />
      <Table
        title="Functions at group centroids"
        file="discrim-centroids"
        columns={['Group', ...fn]}
        rows={r.groups.map((g, i) => [c(g), ...r.centroids[i].map((x) => c(x))])}
      />
      <Table
        title="Classification function coefficients (Fisher’s linear discriminant functions)"
        file="discrim-classification"
        columns={['', ...r.groups]}
        rows={[
          ...byPredictor(r.classification),
          [c('(Constant)'), ...r.classification[r.predictors.length].map((x) => c(x))],
        ]}
        note="Constant −½ m′S⁻¹m, as SAS prints it; classification adds the log of the group’s prior probability. With equal priors that changes no assignment."
      />
      <ClassTable
        title="Classification of the cases (resubstitution)"
        file="discrim-resubstitution"
        r={r}
        t={r.resubstitution}
      />
      {r.crossValidated && (
        <ClassTable
          title="Classification of the cases (leave-one-out)"
          file="discrim-crossvalidated"
          r={r}
          t={r.crossValidated}
        />
      )}
      {r.box ? (
        <Table
          title="Box’s test of equal covariance matrices"
          file="discrim-box"
          columns={['M', 'χ²', 'df', 'p']}
          rows={[
            [
              c(r.box.M, undefined, 3),
              c(r.box.chisq, undefined, 3),
              c(r.box.df, undefined, 0),
              pCell(r.box.p),
            ],
          ]}
          note="The χ² approximation, as SAS prints it (POOL = TEST). Box’s test is sensitive to non-normality; with large samples a small p is common."
        />
      ) : (
        <p className="hint">
          Box’s test is not computed: a group has no more cases than predictors, so its covariance
          matrix is singular.
        </p>
      )}
    </div>
  );
}

const discrimColumns = (o: DiscrimOptions) => [o.group, ...o.predictors].filter(Boolean);

/** The raw data with the grouping column's value labels as its categories. */
const labelled = (ctx: AnalysisCtx, o: DiscrimOptions) =>
  withLabelledCategories(rawData(ctx)!, ctx.info, [o.group]);

export const discrimAnalysis: AnalysisType<DiscrimOptions, DiscrimResult> = {
  id: 'discrim',
  title: 'Discriminant analysis',
  sub: 'canonical discriminant functions, structure, centroids, classification (linear or quadratic, leave-one-out)',
  group: 'Basic statistics',
  cardTitle: (o) => `Discriminant analysis${o.group ? `: ${o.group}` : ''}`,
  defaults: () => ({
    group: '',
    predictors: [],
    priors: 'equal',
    rule: 'linear',
    crossValidate: true,
  }),
  parseOptions: (raw) =>
    isObj(raw)
      ? {
          group: name(raw.group),
          predictors: names(raw.predictors),
          priors: oneOf(
            raw.priors,
            PRIORS.map(([id]) => id),
            'equal',
          ),
          rule: oneOf(
            raw.rule,
            RULES.map(([id]) => id),
            'linear',
          ),
          crossValidate: raw.crossValidate !== false,
        }
      : null,
  Options: DiscrimForm,
  View: ({ result }) => (
    <>
      <DiscrimCharts r={result} />
      <DiscrimView r={result} />
    </>
  ),
  blocked: (o, ctx) => {
    if (!o.group) return 'Choose the grouping variable.';
    if (!o.predictors.length) return 'Choose at least one predictor.';
    if (o.predictors.includes(o.group)) return 'The grouping variable cannot be a predictor.';
    return missingColumns(ctx, discrimColumns(o), 'Discriminant analysis');
  },
  fingerprint: (o, ctx) =>
    columnsFingerprint(ctx, discrimColumns(o), [
      o.priors,
      o.rule,
      o.crossValidate ? 'loo' : 'no-loo',
    ]),
  run: async (o, ctx) => (await import('../rengine/multivariate')).discrimR(labelled(ctx, o), o),
  script: async (o, ctx) =>
    (await import('../rengine/multivariate')).discrimScriptR(labelled(ctx, o), o),
  summary: (o) =>
    `${o.predictors.join(', ') || '…'} by ${o.group || '…'} · ${o.rule}, ${o.priors} priors`,
};
