// The Mathematics tab of CB-SEM results: the ML fit laid open (engine/glassBox.ts), from the sample covariance matrix
// to the standard errors, each step with its formula, its numbers for this model, and what it means. For learning
// SEM from the inside, on one's own model; every number ties to one in the other tabs.

import { useMemo, type ReactNode } from 'react';
import { glassBox, glassBoxBlocked, type GlassBox, type GlassMatrix } from '../../engine/glassBox';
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
  values: (i: number, j: number) => number,
  cols: number,
  d = 3,
): Row[] {
  return rows.map((name, i) => [
    c(name),
    ...Array.from({ length: cols }, (_, j) => c(values(i, j), undefined, d)),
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

      <Step n={1} title="The data: the sample covariance matrix S">
        <p>
          Everything ML uses from the data is in S, the {g.p} × {g.p} covariance matrix of the
          observed variables (N = {g.n}, divided by N rather than N − 1, as maximum likelihood
          estimates it). It has p(p + 1)/2 = {g.moments} distinct elements, the <em>moments</em> the
          model has to reproduce.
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
