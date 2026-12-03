// The Mathematics tab of CB-SEM results: the ML fit laid open (engine/glassBox.ts), from the sample covariance matrix
// to the standard errors, each step with its formula, its numbers for this model, and what it means. For learning
// SEM from the inside, on one's own model; every number ties to one in the other tabs.

import { useMemo, useState, type ReactNode } from 'react';
import {
  explainEntry,
  glassBox,
  glassBoxBlocked,
  type GlassBox,
  type GlassMatrix,
} from '../../engine/glassBox';
import { toSpec } from '../../model/project';
import { useStore } from '../../store';
import { fmt } from '../../format';
import { c, Table, type Row } from './Table';
import './glassbox.css';

const STARTS: Record<GlassBox['start'], string> = {
  fabin:
    'FABIN3 starting values (Hägglund 1982, lavaan’s default): each loading from an instrumental-variable regression on the factor’s other indicators (ratios of covariances for a factor with fewer than three)',
  covratio:
    'loadings from ratios of the average covariances within each factor (tried because FABIN3’s starts did not lead to a converged, proper solution)',
  simple:
    'lavaan’s “simple” starting values: loadings 1, small factor variances and half the observed variances as error variances (tried last, after the other two)',
};

/** A square or rectangular matrix as a table: row names, then the columns. */
function matrixRows(
  rows: string[],
  values: (i: number, j: number) => number | null,
  cols: number,
  d = 3,
): Row[] {
  return rows.map((name, i) => [
    c(name),
    ...Array.from({ length: cols }, (_, j) => {
      const x = values(i, j);
      return x === null ? c('') : c(x, undefined, d);
    }),
  ]);
}

/** A model matrix: free entries show their symbol and estimate, fixed ones their value, dimmed. */
function modelMatrixRows(m: GlassMatrix, g: GlassBox, lowerOnly = false): Row[] {
  return m.rows.map((name, i) => [
    c(name),
    ...m.cols.map((_, j) => {
      if (lowerOnly && j > i) return c('');
      const cell = m.cells[i][j];
      return cell.free === null
        ? c(cell.value === 0 ? '0' : fmt(cell.value, 3), 'dim')
        : c(`${g.params[cell.free].symbol} = ${fmt(cell.value, 3)}`, 'glass-free');
    }),
  ]);
}

/** The symbols the steps use, in words. */
function Notation() {
  const rows: [string, string][] = [
    ['S', 'the variances and covariances computed from your data'],
    ['Σ (sigma)', 'the variances and covariances the model says there should be'],
    [
      'θ (small theta)',
      'all the free parameters (loadings, paths, variances) in one list; Σ(θ) is “Σ worked out from θ”. Not Θ (capital theta), the matrix of error variances',
    ],
    ['θ̂, Σ̂ (a hat)', 'estimated: the values at the parameters that fit the data best'],
    ['matrix', 'a table of numbers; an entry is named by its row and column'],
    ['Aᵀ (transpose)', 'the table flipped over its diagonal: rows become columns'],
    ['I', 'the identity matrix: 1 on the diagonal, 0 elsewhere; it plays the part of the number 1'],
    ['A⁻¹ (inverse)', 'the matrix version of 1/a: A times A⁻¹ gives I'],
    [
      '|A| (determinant)',
      'one number for the overall spread of a covariance matrix (the “generalised variance”); log is the natural logarithm',
    ],
    ['tr(A) (trace)', 'the sum of the diagonal entries'],
    ['p, N', 'the number of observed variables, and of cases'],
  ];
  return (
    <details className="glass-more glass-notation" open>
      <summary>The symbols, in words</summary>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const corr = (cov: number, va: number, vb: number) => cov / Math.sqrt(va * vb);

/** How to read Λ, B, Ψ and Θ, each with one entry of this model said in words. */
function ReadMatrices({ g }: { g: GlassBox }) {
  const { indicators: obs, constructs: lv, matrices: m } = g;
  const freeLoading = g.params.find((q) => q.matrix === 'Λ');
  const loadingAt = (() => {
    for (let i = 0; i < obs.length; i++)
      for (let j = 0; j < lv.length; j++) if (m.Lambda.cells[i][j].free !== null) return [i, j];
    return null;
  })();
  const markerAt = (() => {
    for (let i = 0; i < obs.length; i++)
      for (let j = 0; j < lv.length; j++)
        if (m.Lambda.cells[i][j].free === null && m.Lambda.cells[i][j].value === 1) return [i, j];
    return null;
  })();
  const pathAt = (() => {
    for (let i = 0; i < lv.length; i++)
      for (let j = 0; j < lv.length; j++) if (m.B.cells[i][j].free !== null) return [i, j];
    return null;
  })();
  const covAt = (() => {
    for (let i = 0; i < lv.length; i++)
      for (let j = 0; j < i; j++) if (m.Psi.cells[i][j].free !== null) return [i, j];
    return null;
  })();
  const errorCovAt = (() => {
    for (let i = 0; i < obs.length; i++)
      for (let j = 0; j < i; j++) if (m.Theta.cells[i][j].free !== null) return [i, j];
    return null;
  })();
  const v = (x: number) => fmt(x, 3);
  return (
    <ul className="glass-read">
      <li>
        <b>Λ, loadings.</b> Each row is an indicator, each column a factor.{' '}
        {loadingAt && freeLoading && (
          <>
            Row {obs[loadingAt[0]]}, column {lv[loadingAt[1]]}:{' '}
            {v(m.Lambda.cells[loadingAt[0]][loadingAt[1]].value)}. If {lv[loadingAt[1]]} were one
            unit higher, {obs[loadingAt[0]]} would be expected to be{' '}
            {v(m.Lambda.cells[loadingAt[0]][loadingAt[1]].value)} units higher.{' '}
          </>
        )}
        {markerAt && (
          <>
            The 1 for {obs[markerAt[0]]} is fixed, not estimated: a factor has no unit of its own,
            so it borrows {obs[markerAt[0]]}’s.{' '}
          </>
        )}
        The zeros are loadings the diagram does not draw. They are fixed at 0 too: fixing them is
        what makes the model confirmatory, and what lets the data test it.
      </li>
      <li>
        <b>B, paths between factors.</b> Row = the factor an arrow points to, column = the factor it
        comes from.{' '}
        {pathAt ? (
          <>
            Row {lv[pathAt[0]]}, column {lv[pathAt[1]]}: {v(m.B.cells[pathAt[0]][pathAt[1]].value)}.
            One unit more {lv[pathAt[1]]} goes with {v(m.B.cells[pathAt[0]][pathAt[1]].value)} more{' '}
            {lv[pathAt[0]]}, the other factors held equal.
          </>
        ) : (
          <>
            This model draws no arrows between factors, so B is all zeros: the factors only covary.
          </>
        )}
      </li>
      <li>
        <b>Ψ, factor variances and covariances.</b> The diagonal holds each factor’s variance; for a
        factor with arrows into it, the variance of its <em>disturbance</em>, the part the arrows do
        not explain. Below the diagonal are covariances (the upper half would repeat them).{' '}
        {covAt && (
          <>
            {lv[covAt[0]]} with {lv[covAt[1]]}: {v(m.Psi.cells[covAt[0]][covAt[1]].value)}, a
            correlation of{' '}
            {fmt(
              corr(
                m.Psi.cells[covAt[0]][covAt[1]].value,
                m.Psi.cells[covAt[0]][covAt[0]].value,
                m.Psi.cells[covAt[1]][covAt[1]].value,
              ),
              2,
            )}{' '}
            (covariance ÷ √(variance × variance)).
          </>
        )}
      </li>
      <li>
        <b>Θ, error variances.</b> The diagonal holds the part of each indicator’s variance that its
        factors do not explain. {obs[0]}: {v(m.Theta.cells[0][0].value)} of an implied variance of{' '}
        {v(g.Sigma[0][0])}, so its factors explain 1 − {v(m.Theta.cells[0][0].value)} /{' '}
        {v(g.Sigma[0][0])} = {fmt(1 - m.Theta.cells[0][0].value / g.Sigma[0][0], 2)} of it (its R²).{' '}
        {errorCovAt ? (
          <>
            Off the diagonal: the errors of {obs[errorCovAt[0]]} and {obs[errorCovAt[1]]} covary (
            {v(m.Theta.cells[errorCovAt[0]][errorCovAt[1]].value)}), the curve between them in the
            diagram: they share something the factors do not.
          </>
        ) : (
          <>The zeros off the diagonal say no two errors are related.</>
        )}
      </li>
    </ul>
  );
}

/** One entry of Σ̂ worked out from the diagram, for two indicators the reader picks. */
function EntryExplainer({ g }: { g: GlassBox }) {
  const { indicators: obs, constructs: lv } = g;
  const L = g.matrices.Lambda.cells;
  const factorOf = (i: number) => L[i].findIndex((c) => c.value !== 0);
  const other = obs.findIndex((_, j) => factorOf(j) !== factorOf(0));
  const [i, setI] = useState(0);
  const [j, setJ] = useState(other >= 0 ? other : Math.min(1, obs.length - 1));
  const e = explainEntry(g, i, j);
  const v = (x: number) => fmt(x, 3);
  const covName = (a: number, b: number) => (a === b ? `Var(${lv[a]})` : `Cov(${lv[a]}, ${lv[b]})`);
  const what =
    i === j
      ? `${obs[i]}’s variance is the part its factor brings (loading × factor variance × loading) plus its error variance.`
      : e.terms.every((t) => t.rowFactor === t.colFactor)
        ? `${obs[i]} and ${obs[j]} covary because both reflect ${lv[e.terms[0]?.rowFactor ?? 0]}: its variance, scaled by the two loadings.`
        : `${obs[i]} and ${obs[j]} covary only through their factors: the covariance of the factors, scaled by each indicator’s loading.`;
  return (
    <div className="glass-explain">
      <div className="glass-explain-pick">
        Explain the entry for{' '}
        <select aria-label="row variable" value={i} onChange={(x) => setI(Number(x.target.value))}>
          {obs.map((o, k) => (
            <option key={o} value={k}>
              {o}
            </option>
          ))}
        </select>{' '}
        and{' '}
        <select
          aria-label="column variable"
          value={j}
          onChange={(x) => setJ(Number(x.target.value))}
        >
          {obs.map((o, k) => (
            <option key={o} value={k}>
              {o}
            </option>
          ))}
        </select>
      </div>
      <p>{what}</p>
      <ul className="glass-terms">
        {e.terms.map((t) => (
          <li key={`${t.rowFactor} ${t.colFactor}`}>
            loading {obs[i]} ← {lv[t.rowFactor]} ({v(t.rowLoading)}) ×{' '}
            {covName(t.rowFactor, t.colFactor)} ({v(t.factorCov)}) × loading {obs[j]} ←{' '}
            {lv[t.colFactor]} ({v(t.colLoading)}) = {v(t.value)}
          </li>
        ))}
        {e.error !== 0 && (
          <li>
            +{' '}
            {i === j
              ? `error variance of ${obs[i]}`
              : `error covariance of ${obs[i]} and ${obs[j]}`}{' '}
            = {v(e.error)}
          </li>
        )}
      </ul>
      <p className="glass-total">
        The model says {v(e.implied)}; the data say {v(e.sample)}; the residual is {v(e.residual)}
        {e.residual > 0
          ? ' (the data covary more than the model allows).'
          : e.residual < 0
            ? ' (the data covary less than the model says).'
            : '.'}
      </p>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="glass-step">
      <h3>
        <span className="glass-n">{n}</span> {title}
      </h3>
      {children}
    </section>
  );
}

const Formula = ({ children }: { children: ReactNode }) => (
  <div className="glass-formula">{children}</div>
);

export function GlassBoxView() {
  const model = useStore((s) => s.model);
  const data = useStore((s) => s.data);
  const settings = useStore((s) => s.settings);
  const out = useMemo(() => {
    if (!data) return { error: 'Load data to see the mathematics of the fit.' };
    const spec = toSpec(model);
    const blocked = glassBoxBlocked(settings.estimator, spec);
    if (blocked) return { error: blocked };
    try {
      return { g: glassBox(data, spec, settings.missing) };
    } catch (e) {
      return {
        error: `The mathematics are shown for models the built-in engine fits: ${(e as Error).message}`,
      };
    }
  }, [model, data, settings.estimator, settings.missing]);
  if (!out.g) return <div className="empty-results">{out.error}</div>;
  const g = out.g;
  const { indicators: obs, constructs: lv } = g;
  const free = (sym: string) => <span className="glass-free">{sym}</span>;
  const lastIt = g.trace.length - 1;

  return (
    <div className="tables glass">
      <p className="hint">
        How maximum likelihood fitted this model, step by step (Bollen 1989, chapters 4 and 8): the
        numbers are those of the built-in engine, which the other tabs report. Free parameters are{' '}
        {free('highlighted')} with their symbols; fixed entries are dimmed.
      </p>
      <Notation />

      <Step n={1} title="The data: the sample covariance matrix S">
        <p>
          Everything ML uses from the data is in S, the {g.p} × {g.p} covariance matrix of the
          observed variables (N = {g.n}, divided by N rather than N − 1, as maximum likelihood
          estimates it). It has p(p + 1)/2 = {g.moments} distinct elements, the <em>moments</em> the
          model has to reproduce.
        </p>
        <p>
          How to read it: the diagonal holds variances ({obs[0]}: {fmt(g.S[0][0], 3)}), everything
          else covariances ({obs[0]} with {obs[1]}: {fmt(g.S[0][1], 3)}). The table is symmetric:
          row {obs[1]}, column {obs[0]} holds the same number. A covariance divided by the square
          root of the two variances is a correlation: here{' '}
          {fmt(corr(g.S[0][1], g.S[0][0], g.S[1][1]), 2)}.
        </p>
        <Table
          title="S"
          file="glass-S"
          columns={['', ...obs]}
          rows={matrixRows(obs, (i, j) => g.S[i][j], g.p)}
        />
      </Step>

      <Step n={2} title="The model as four matrices">
        <p>
          The diagram is written in LISREL’s all-y notation: Λ (lambda) holds the loadings of the
          indicators on the factors, B (beta) the paths among factors (row ← column), Ψ (psi) the
          variances and covariances of the exogenous factors and of the endogenous factors’
          disturbances, Θ (theta) the error variances and covariances of the indicators. Each
          factor’s first loading is fixed at 1 to give the factor a scale (its marker).
        </p>
        <Table
          title="Λ (loadings)"
          file="glass-lambda"
          columns={['', ...lv]}
          rows={modelMatrixRows(g.matrices.Lambda, g)}
        />
        <Table
          title="B (paths, row ← column)"
          file="glass-B"
          columns={['', ...lv]}
          rows={modelMatrixRows(g.matrices.B, g)}
        />
        <Table
          title="Ψ (factor variances and covariances)"
          file="glass-psi"
          columns={['', ...lv]}
          rows={modelMatrixRows(g.matrices.Psi, g, true)}
        />
        <Table
          title="Θ (error variances and covariances)"
          file="glass-theta"
          columns={['', ...obs]}
          rows={modelMatrixRows(g.matrices.Theta, g, true)}
        />
        <ReadMatrices g={g} />
        <p>
          The model has t = {g.t} free parameters. A model can only be identified when t is at most
          the number of moments (the t-rule, a necessary condition): here {g.moments} − {g.t} ={' '}
          {g.df} degrees of freedom are left over to test it.
        </p>
      </Step>

      <Step n={3} title="What the model implies: Σ(θ)">
        <Formula>Σ(θ) = Λ (I − B)⁻¹ Ψ (I − B)⁻ᵀ Λᵀ + Θ</Formula>
        <p>
          Every covariance the model implies follows from the parameters θ by this formula, the
          matrix form of tracing paths in the diagram. At the estimates it gives Σ̂; where it differs
          from S the model does not reproduce the data, and S − Σ̂ are the residuals (the Residuals
          tab shows them standardised).
        </p>
        <p>
          Multiplying matrices works like tracing paths: entry [row i, column j] of a product takes
          row i of the first matrix and column j of the second, multiplies them entry by entry and
          adds up. The formula does it in two moves. First the factors: their variances and
          covariances. For a factor with no arrows into it these are Ψ’s own; for one with arrows
          in, its variance is what the arrows carry in plus its disturbance, and (I − B)⁻¹ keeps
          that bookkeeping, through chains of arrows too:
        </p>
        <Table
          title="The factors’ variances and covariances, (I − B)⁻¹ Ψ (I − B)⁻ᵀ"
          file="glass-factor-cov"
          columns={['', ...lv]}
          rows={matrixRows(lv, (i, j) => (j > i ? null : g.factorCov[i][j]), lv.length)}
        />
        <p>
          Then each pair of indicators: their covariance is what their factors share, scaled by
          their loadings, plus any error covariance. Pick a pair to see one entry worked out:
        </p>
        <EntryExplainer g={g} />
        <Table
          title="Σ̂ = Σ(θ̂)"
          file="glass-sigma"
          columns={['', ...obs]}
          rows={matrixRows(obs, (i, j) => g.Sigma[i][j], g.p)}
        />
        <Table
          title="Residuals S − Σ̂"
          file="glass-residual"
          columns={['', ...obs]}
          rows={matrixRows(obs, (i, j) => g.residual[i][j], g.p)}
        />
      </Step>

      <Step n={4} title="How far Σ(θ) is from S: the fitting function F_ML">
        <Formula>F_ML(θ) = log|Σ(θ)| + tr(S Σ(θ)⁻¹) − log|S| − p</Formula>
        <p>
          Minimising F_ML is maximising the multivariate normal likelihood of the data: the two
          differ by constants and a factor −N/2. F_ML is 0 exactly when Σ(θ) = S and positive
          otherwise. At the estimates:
        </p>
        <Table
          title="F_ML at θ̂, term by term"
          file="glass-fml"
          columns={['Term', 'Value']}
          rows={[
            [c('log|Σ̂|'), c(g.fml.logDetSigma, undefined, 6)],
            [c('+ tr(S Σ̂⁻¹)'), c(g.fml.trace, undefined, 6)],
            [c('− log|S|'), c(-g.fml.logDetS, undefined, 6)],
            [c('− p'), c(-g.fml.p, undefined, 0)],
            [c('= F_ML', 'glass-total'), c(g.fml.F, 'glass-total', 6)],
          ]}
          note="tr(S Σ̂⁻¹) equals p when the model reproduces S exactly; log|Σ̂| − log|S| then is 0 as well."
        />
      </Step>

      <Step n={5} title="Finding θ̂: Fisher scoring from starting values">
        <p>
          F_ML has no closed-form minimum, so it is found by iterating. The fit started from{' '}
          {STARTS[g.start]}. Each iteration takes the gradient g of F_ML and the expected
          information matrix (step 7) and moves θ by the Fisher scoring step −I⁻¹g, halved until
          F_ML decreases. It stops when every gradient component, in its parameter’s own scale, is
          below 10⁻⁹.
        </p>
        <Table
          title="Iterations"
          file="glass-iterations"
          columns={['Iteration', 'F_ML', 'N · F_ML', 'Largest scaled gradient', 'Step taken']}
          rows={g.trace.map((it, i) => [
            c(i, undefined, 0),
            c(it.F, undefined, 8),
            c(g.n * it.F, undefined, 4),
            c(Number.isNaN(it.gradient) ? null : it.gradient.toExponential(2)),
            c(
              it.step === null
                ? i === lastIt
                  ? 'stopped'
                  : '—'
                : it.step === 1
                  ? 'full'
                  : `${it.step}`,
            ),
          ])}
          note={g.converged ? 'Converged.' : 'The fit did not report convergence.'}
        />
      </Step>

      <Step n={6} title="Testing the model: χ² and the fit indices">
        <Formula>
          χ² = N · F_ML(θ̂) = {g.n} × {fmt(g.fml.F, 6)} = {fmt(g.chisq, 3)} on df = {g.moments} −{' '}
          {g.t} = {g.df}
        </Formula>
        <p>
          If the model is right and the data multivariate normal, N · F_ML follows a χ² distribution
          with df degrees of freedom: p = {Number.isNaN(g.pValue) ? '—' : fmt(g.pValue, 4)}. (Bollen
          1989 and LISREL use N − 1; lavaan and this app use N for ML.) The fit indices compare χ²
          with its df, and with the independence model, which fits only the variances (χ²_b ={' '}
          {fmt(g.baseline.chisq, 3)} on {g.baseline.df} df):
        </p>
        <Table
          title="Fit indices from χ²"
          file="glass-fit"
          columns={['Index', 'Formula', 'Value']}
          rows={[
            [c('RMSEA'), c('√ max((χ² − df) / (N · df), 0)'), c(g.rmsea)],
            [c('CFI'), c('1 − max(χ² − df, 0) / max(χ² − df, χ²_b − df_b, 0)'), c(g.cfi)],
            [c('TLI'), c('1 − ((χ² − df) / df) / ((χ²_b − df_b) / df_b)'), c(g.tli)],
          ]}
          note="χ² − df estimates the noncentrality: how much misfit there is beyond chance."
        />
      </Step>

      <Step n={7} title="Standard errors from the information matrix">
        <Formula>Var(θ̂) = I(θ̂)⁻¹ / N, with I = Δᵀ W Δ</Formula>
        <p>
          Δ holds the derivatives of the implied moments with respect to each parameter, and W = ½
          Dᵀ(Σ̂⁻¹ ⊗ Σ̂⁻¹)D weights them. The flatter F_ML is in a parameter’s direction, the smaller I
          and the larger the standard error. z = estimate / SE is tested against the normal
          distribution.
        </p>
        <Table
          title="Parameters: start, estimate, standard error"
          file="glass-params"
          columns={['Parameter', 'What it is', 'Start', 'Estimate', 'SE', 'z']}
          rows={g.params.map((q) => [
            c(q.symbol, 'glass-free'),
            c(q.label),
            c(q.start),
            c(q.est),
            c(q.se),
            c(q.se ? q.est / q.se : null, undefined, 2),
          ])}
        />
        <details className="glass-more">
          <summary>
            The information matrix I ({g.t} × {g.t})
          </summary>
          <Table
            title="I(θ̂) per observation"
            file="glass-information"
            columns={['', ...g.params.map((q) => q.symbol)]}
            rows={matrixRows(
              g.params.map((q) => q.symbol),
              (i, j) => g.information[i][j],
              g.t,
              4,
            )}
          />
        </details>
      </Step>
    </div>
  );
}
