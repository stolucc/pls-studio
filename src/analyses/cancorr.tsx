// Canonical correlation analysis (R/multivariate.R, base R), as SPSS CANCORR and SAS CANCORR print it (Tabachnick &
// Fidell 2013, ch. 12): the canonical correlations with Lawley's adjusted values, the peel-off tests, coefficients,
// loadings and cross loadings, and the redundancy analysis.

import { OrderedPicker } from '../components/OrderedPicker';
import { c, pCell, Table, type Row } from '../components/results/Table';
import type { CancorrInput, CancorrResult } from '../rengine/multivariate';
import { columnsFingerprint, isObj, missingColumns, names, rawData } from './common';
import type { AnalysisType, OptionsProps } from './types';
import { cancorrPicture } from './cardPictures';
import { CardPictureView } from './CardPictureView';
import { CancorrCharts } from './cardCharts';

export type CancorrOptions = CancorrInput;

function CancorrForm({ options: o, set, ctx, disabled }: OptionsProps<CancorrOptions>) {
  const d = rawData(ctx);
  if (!d) return <div className="empty-results">Import raw data first.</div>;
  const numeric = d.names.filter((n) => !d.categories?.[n]);
  return (
    <fieldset className="card-options" disabled={disabled}>
      <OrderedPicker
        label="First set of variables"
        columns={numeric.filter((n) => !o.set2.includes(n))}
        value={o.set1}
        onChange={(set1) => set({ ...o, set1 })}
      />
      <OrderedPicker
        label="Second set of variables"
        columns={numeric.filter((n) => !o.set1.includes(n))}
        value={o.set2}
        onChange={(set2) => set({ ...o, set2 })}
      />
      <div className="hint">
        The canonical variates are the weighted sums of each set that correlate most with each
        other, then most among what is left, and so on: as many pairs as the smaller set has
        variables.
      </div>
    </fieldset>
  );
}

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

function CancorrView({ r }: { r: CancorrResult }) {
  const s = r.correlations.length;
  const variates = (prefix: string) => Array.from({ length: s }, (_, j) => `${prefix}${j + 1}`);
  const eigen = r.correlations.map((x) => x.r ** 2 / (1 - x.r ** 2));
  const totalEigen = eigen.reduce((a, b) => a + b, 0);
  let cumulative = 0;
  const correlations: Row[] = r.correlations.map((x, j) => {
    cumulative += eigen[j];
    return [
      c(j + 1, undefined, 0),
      c(x.r),
      c(x.adjusted ?? null),
      c(x.se),
      c(x.r ** 2),
      c(eigen[j]),
      c(pct(eigen[j] / totalEigen)),
      c(pct(cumulative / totalEigen)),
    ];
  });
  const tests: Row[] = r.tests.map((t, m) => [
    c(m + 1 === s ? `${m + 1}` : `${m + 1} through ${s}`),
    c(t.lambda),
    c(t.chisq, undefined, 3),
    c(t.df, undefined, 0),
    pCell(t.p),
    c(t.f, undefined, 3),
    c(t.df1, undefined, 0),
    c(t.df2, undefined, 1),
    pCell(t.pf),
  ]);
  const byVariable = (vars: string[], m: number[][]): Row[] =>
    vars.map((v, i) => [c(v), ...m[i].map((x) => c(x))]);
  const redundancy = (own: number[], opposite: number[]): Row[] => {
    let ownCum = 0;
    let oppCum = 0;
    return own.map((x, j) => {
      ownCum += x;
      oppCum += opposite[j];
      return [
        c(j + 1, undefined, 0),
        c(x),
        c(ownCum),
        c(r.correlations[j].r ** 2),
        c(opposite[j]),
        c(oppCum),
      ];
    });
  };
  const redundancyColumns = [
    'Variate',
    'Own variates',
    'Cumulative',
    'Canonical r²',
    'Opposite variates',
    'Cumulative',
  ];
  return (
    <div className="tables">
      <p className="hint" style={{ marginTop: 0 }}>
        First set {r.set1.join(', ')}; second set {r.set2.join(', ')}; N = {r.n} (cases with a
        missing value left out); R {r.engine.version}.
      </p>
      <Table
        title="Correlations between the sets"
        file="cancorr-between"
        columns={['', ...r.set2]}
        rows={byVariable(r.set1, r.between)}
      />
      <Table
        title="Canonical correlations"
        file="cancorr-correlations"
        columns={[
          'Pair',
          'Canonical r',
          'Adjusted r',
          'SE',
          'r²',
          'Eigenvalue',
          '% of variance',
          'Cumulative %',
        ]}
        rows={correlations}
        note="Adjusted r: Lawley’s bias correction, as SAS prints it, left blank where it fails (above the unadjusted value or the previous adjusted one); SAS also leaves some small correlations blank by a rule it does not document. SE: (1 − r²)/√(N − 1). Eigenvalue r²/(1 − r²)."
      />
      <Table
        title="Tests of the canonical correlations (peel-off)"
        file="cancorr-tests"
        columns={['Pairs', 'Wilks’ λ', 'χ²', 'df', 'p', 'F', 'df1', 'df2', 'p (F)']}
        rows={tests}
        note="Each row tests the correlations from that pair on together; the first row tests whether the two sets are related at all. Bartlett’s χ² (SPSS) and Rao’s F (SAS) approximations of Wilks’ λ."
      />
      <Table
        title="Standardized canonical coefficients: first set"
        file="cancorr-standardized-1"
        columns={['', ...variates('V')]}
        rows={byVariable(r.set1, r.standardized1)}
        note="Each pair of variates is turned so that the first set’s coefficients sum to a positive number, as SPSS and SAS print them (a pair’s sign is arbitrary)."
      />
      <Table
        title="Standardized canonical coefficients: second set"
        file="cancorr-standardized-2"
        columns={['', ...variates('W')]}
        rows={byVariable(r.set2, r.standardized2)}
      />
      <Table
        title="Raw canonical coefficients: first set"
        file="cancorr-raw-1"
        columns={['', ...variates('V')]}
        rows={byVariable(r.set1, r.raw1)}
      />
      <Table
        title="Raw canonical coefficients: second set"
        file="cancorr-raw-2"
        columns={['', ...variates('W')]}
        rows={byVariable(r.set2, r.raw2)}
      />
      <Table
        title="Loadings: first set"
        file="cancorr-loadings-1"
        columns={['', ...variates('V')]}
        rows={byVariable(r.set1, r.loadings1)}
        note="Correlations of the variables with their own set’s variates (canonical structure)."
      />
      <Table
        title="Loadings: second set"
        file="cancorr-loadings-2"
        columns={['', ...variates('W')]}
        rows={byVariable(r.set2, r.loadings2)}
      />
      <Table
        title="Cross loadings: first set"
        file="cancorr-cross-1"
        columns={['', ...variates('W')]}
        rows={byVariable(r.set1, r.cross1)}
        note="Correlations of the variables with the other set’s variates."
      />
      <Table
        title="Cross loadings: second set"
        file="cancorr-cross-2"
        columns={['', ...variates('V')]}
        rows={byVariable(r.set2, r.cross2)}
      />
      <Table
        title="Redundancy: variance of the first set"
        file="cancorr-redundancy-1"
        columns={redundancyColumns}
        rows={redundancy(r.own1, r.opposite1)}
        note="The proportion of the set’s standardized variance its own variates explain (mean squared loading), and the other set’s variates explain (that times r²: the redundancy)."
      />
      <Table
        title="Redundancy: variance of the second set"
        file="cancorr-redundancy-2"
        columns={redundancyColumns}
        rows={redundancy(r.own2, r.opposite2)}
      />
    </div>
  );
}

const cancorrColumns = (o: CancorrOptions) => [...o.set1, ...o.set2];

export const cancorrAnalysis: AnalysisType<CancorrOptions, CancorrResult> = {
  id: 'cancorr',
  title: 'Canonical correlation',
  sub: 'two sets of variables: canonical correlations, tests, coefficients, loadings, redundancy',
  group: 'Basic statistics',
  cardTitle: () => 'Canonical correlation',
  defaults: () => ({ set1: [], set2: [] }),
  parseOptions: (raw) => (isObj(raw) ? { set1: names(raw.set1), set2: names(raw.set2) } : null),
  Options: CancorrForm,
  ModelView: ({ options }) => (
    <CardPictureView
      pic={cancorrPicture(options)}
      idPrefix="cancorr"
      empty="Choose the variables of both sets."
      shapes="Circles: the first canonical variates U1 and V1 (weighted sums of each set); boxes: the variables."
    />
  ),
  View: ({ result }) => (
    <>
      <CancorrCharts r={result} />
      <CancorrView r={result} />
    </>
  ),
  blocked: (o, ctx) => {
    if (!o.set1.length || !o.set2.length) return 'Choose the variables of both sets.';
    if (o.set1.some((v) => o.set2.includes(v))) return 'A variable cannot be in both sets.';
    return missingColumns(ctx, cancorrColumns(o), 'Canonical correlation');
  },
  fingerprint: (o, ctx) => columnsFingerprint(ctx, cancorrColumns(o), [String(o.set1.length)]),
  run: async (o, ctx) => (await import('../rengine/multivariate')).cancorrR(rawData(ctx)!, o),
  script: async (o, ctx) =>
    (await import('../rengine/multivariate')).cancorrScriptR(rawData(ctx)!, o),
  summary: (o) => `${o.set1.join(', ') || '…'} with ${o.set2.join(', ') || '…'}`,
};
