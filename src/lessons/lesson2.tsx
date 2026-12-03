// Lesson 2: the rules for variances and covariances of sums, and what they make of the simplest model, Y = βX + e:
// a model implies variances and covariances, and a sample scatters around them.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import { covariance, normals, regressionSample, variance } from './math';
import { Exercise, Formula, Scatter, Slider } from './widgets';

const N = 300;

export function Lesson2() {
  const [beta, setBeta] = useState(0.6);
  const [varX, setVarX] = useState(1);
  const [varE, setVarE] = useState(0.6);
  const z = useMemo(() => ({ x: normals(N, 11), e: normals(N, 12) }), []);
  const { x, y } = regressionSample(z, beta, varX, varE);
  const impliedCov = beta * varX;
  const impliedVarY = beta * beta * varX + varE;
  const sampleCov = covariance(x, y);
  const sampleVarX = variance(x);
  const sampleVarY = variance(y);
  const v = (a: number) => fmt(a, 2);
  return (
    <>
      <p>
        Lesson 1 computed variances and covariances from data. A model runs the other way: from a
        few parameters it says what the variances and covariances <em>should</em> be. Five rules are
        all it takes. In them a and b are fixed numbers, X, Y and Z variables.
      </p>

      <h3>Five rules</h3>
      <ol className="lesson-rules">
        <li>
          <Formula>Var(a·X) = a² · Var(X)</Formula>
          Doubling every score doubles every distance from the mean, and so quadruples their
          squares.
        </li>
        <li>
          <Formula>Cov(a·X, Y) = a · Cov(X, Y)</Formula>
          Only one of the two distances in each product is doubled.
        </li>
        <li>
          <Formula>Cov(X + Y, Z) = Cov(X, Z) + Cov(Y, Z)</Formula>
          Covariances of a sum split into pieces.
        </li>
        <li>
          <Formula>Var(X + Y) = Var(X) + Var(Y) + 2 · Cov(X, Y)</Formula>
          The same rule, used on Cov(X + Y, X + Y). When X and Y are unrelated, variances simply
          add.
        </li>
        <li>
          <Formula>Cov(X, a) = 0</Formula>A constant does not vary, so it covaries with nothing.
        </li>
      </ol>

      <h3>The simplest model</h3>
      <p>
        A regression says Y is β times X plus an error e, which stands for everything else that
        moves Y and is unrelated to X. As a diagram: X → Y ← e, with β on the arrow.
      </p>
      <Formula>Y = β · X + e, with Cov(X, e) = 0</Formula>
      <p>The rules turn this into the variances and covariances the model implies:</p>
      <Formula>
        Cov(X, Y) = Cov(X, β·X + e) = β·Var(X) + Cov(X, e) = β · Var(X)
        <br />
        Var(Y) = Var(β·X + e) = β²·Var(X) + Var(e)
      </Formula>
      <p>
        Read the first line backwards and you have the regression coefficient: β = Cov(X, Y) /
        Var(X). The second splits Y’s variance into the part X explains, β²·Var(X), and the part it
        does not, Var(e); the explained share is R².
      </p>
      <p>
        This is the whole idea of SEM in miniature. Three parameters, Var(X), β and Var(e), imply a
        2 × 2 covariance matrix, which the Mathematics tab calls Σ(θ): θ is the list of parameters
        and Σ what they imply. Move the sliders:
      </p>

      <div className="lesson-widget">
        <div className="lesson-controls">
          <Slider label="β" value={beta} min={-1} max={1.5} step={0.05} onChange={setBeta} />
          <Slider label="Var(X)" value={varX} min={0.2} max={3} step={0.1} onChange={setVarX} />
          <Slider label="Var(e)" value={varE} min={0.05} max={3} step={0.05} onChange={setVarE} />
          <table className="lesson-table lesson-compare">
            <thead>
              <tr>
                <th></th>
                <th>The model implies</th>
                <th>A sample of {N} shows</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Var(X)</th>
                <td>{v(varX)}</td>
                <td>{v(sampleVarX)}</td>
              </tr>
              <tr>
                <th>Cov(X, Y)</th>
                <td>
                  β · Var(X) = {v(beta)} × {v(varX)} = {v(impliedCov)}
                </td>
                <td>{v(sampleCov)}</td>
              </tr>
              <tr>
                <th>Var(Y)</th>
                <td>
                  β² · Var(X) + Var(e) = {v(beta * beta * varX)} + {v(varE)} = {v(impliedVarY)}
                </td>
                <td>{v(sampleVarY)}</td>
              </tr>
              <tr>
                <th>R²</th>
                <td>{fmt((beta * beta * varX) / impliedVarY, 2)}</td>
                <td>{fmt((sampleCov * sampleCov) / (sampleVarX * sampleVarY), 2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Scatter
          x={x}
          y={y}
          xLabel="X"
          yLabel="Y"
          title={`${N} simulated people from Y = ${v(beta)}·X + e`}
        />
      </div>
      <p>
        The sample never matches the model exactly: {N} people are a sample, not the population.
        Fitting a model means turning this around. Given the sample’s numbers (S), find the
        parameters whose implied numbers (Σ) come closest; then ask whether the remaining gap is
        small enough to be sampling error. Lesson 5 does that; the χ² test is the “small enough”.
      </p>

      <h3>Tracing paths</h3>
      <p>
        The diagram gives the same answers without algebra. The covariance of two variables is the
        product of the arrows along the path that connects them, times the variance where the path
        starts: from X to Y, one arrow β, starting at X, so Cov(X, Y) = β · Var(X). A variable’s
        variance traces out and back: β · Var(X) · β, plus the variance of its error. Lesson 3 uses
        this on a factor.
      </p>

      <h3>Exercises</h3>
      <Exercise
        n={1}
        question="Var(X) = 2. What is Var(3·X)?"
        answer={18}
        tol={0.01}
        hint="Rule 1: the constant comes out squared."
        worked={<>3² × 2 = 9 × 2 = 18.</>}
      />
      <Exercise
        n={2}
        question="Var(X) = 1, Var(Y) = 4 and Cov(X, Y) = 1.5. What is Var(X + Y)?"
        answer={8}
        tol={0.01}
        hint="Rule 4: both variances plus twice the covariance."
        worked={<>1 + 4 + 2 × 1.5 = 1 + 4 + 3 = 8.</>}
      />
      <Exercise
        n={3}
        question="Y = 0.5·X + e, with Var(X) = 4 and Var(e) = 3. What variance does the model imply for Y?"
        answer={4}
        tol={0.01}
        hint="β² · Var(X) + Var(e)."
        worked={<>0.5² × 4 + 3 = 0.25 × 4 + 3 = 1 + 3 = 4.</>}
      />
      <Exercise
        n={4}
        question="In a sample, Cov(X, Y) = 6 and Var(X) = 4. What is the regression coefficient β of Y on X?"
        answer={1.5}
        tol={0.005}
        hint="Read Cov(X, Y) = β · Var(X) backwards."
        worked={<>β = Cov(X, Y) / Var(X) = 6 / 4 = 1.5.</>}
      />
    </>
  );
}
