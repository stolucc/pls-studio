// Lesson 1: variance and covariance computed by hand on six people, the two numbers everything in SEM is built from.

import { useState } from 'react';
import { fmt } from '../format';
import { correlation, covariance, mean, variance } from './math';
import { Exercise, Formula } from './widgets';

const START = {
  x: [1, 2, 4, 5, 7, 9],
  y: [50, 56, 60, 66, 70, 80],
};

export function Lesson1() {
  const [x, setX] = useState(START.x);
  const [y, setY] = useState(START.y);
  const mx = mean(x);
  const my = mean(y);
  const n = x.length;
  const dx = x.map((v) => v - mx);
  const dy = y.map((v) => v - my);
  const vx = variance(x);
  const vy = variance(y);
  const cxy = covariance(x, y);
  const set = (which: 'x' | 'y', i: number, text: string) => {
    const v = Number(text);
    if (!Number.isFinite(v)) return;
    const f = which === 'x' ? setX : setY;
    f((old) => old.map((o, k) => (k === i ? v : o)));
  };
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  // (the distances add up to 0 up to rounding, which would print as −0.00)
  const zero = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  return (
    <>
      <p>
        Everything a structural equation model works with comes down to two kinds of number: how
        much each variable <em>varies</em>, and how much two variables <em>vary together</em>. This
        lesson computes both by hand, for six people: X is hours of study, Y an exam score. Change
        any number in the white cells and watch everything else follow.
      </p>

      <h3>Distances from the mean</h3>
      <p>
        The mean of X is {fmt(mx, 2)} and the mean of Y is {fmt(my, 2)}. What matters is not the
        scores themselves but how far each person is from the mean: the columns X − x̄ and Y − ȳ.
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>X</th>
              <th>Y</th>
              <th>X − x̄</th>
              <th>Y − ȳ</th>
              <th>(X − x̄)²</th>
              <th>(Y − ȳ)²</th>
              <th>(X − x̄)(Y − ȳ)</th>
            </tr>
          </thead>
          <tbody>
            {x.map((_, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  <input
                    aria-label={`X of person ${i + 1}`}
                    inputMode="decimal"
                    defaultValue={x[i]}
                    onChange={(e) => set('x', i, e.target.value)}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Y of person ${i + 1}`}
                    inputMode="decimal"
                    defaultValue={y[i]}
                    onChange={(e) => set('y', i, e.target.value)}
                  />
                </td>
                <td>{fmt(dx[i], 2)}</td>
                <td>{fmt(dy[i], 2)}</td>
                <td>{fmt(dx[i] ** 2, 2)}</td>
                <td>{fmt(dy[i] ** 2, 2)}</td>
                <td>{fmt(dx[i] * dy[i], 2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>Sum</td>
              <td>{fmt(zero(sum(dx)), 2)}</td>
              <td>{fmt(zero(sum(dy)), 2)}</td>
              <td>{fmt(sum(dx.map((d) => d * d)), 2)}</td>
              <td>{fmt(sum(dy.map((d) => d * d)), 2)}</td>
              <td>{fmt(sum(dx.map((d, i) => d * dy[i])), 2)}</td>
            </tr>
            <tr>
              <td colSpan={3}>Sum ÷ N (N = {n})</td>
              <td colSpan={2}></td>
              <td className="lesson-key">{fmt(vx, 2)}</td>
              <td className="lesson-key">{fmt(vy, 2)}</td>
              <td className="lesson-key">{fmt(cxy, 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p>
        The distances always add up to 0: the people above the mean balance those below. So their
        sum says nothing; their <em>squares</em> do.
      </p>

      <h3>Variance: the average squared distance</h3>
      <Formula>Var(X) = Σ (X − x̄)² / N</Formula>
      <p>
        Here Var(X) = {fmt(vx, 2)} and Var(Y) = {fmt(vy, 2)}. Squaring makes every distance count as
        positive and makes large distances count more. Its unit is the square of the variable’s
        (hours², points²); its square root, the <em>standard deviation</em> ({fmt(Math.sqrt(vx), 2)}{' '}
        hours), is back in the original unit.
      </p>

      <h3>Covariance: the average product of distances</h3>
      <Formula>Cov(X, Y) = Σ (X − x̄)(Y − ȳ) / N</Formula>
      <p>
        A person above average on both, or below on both, adds a positive product; a person above on
        one and below on the other adds a negative one. Here Cov(X, Y) = {fmt(cxy, 2)}:{' '}
        {cxy > 0
          ? 'positive, so more hours go with higher scores.'
          : cxy < 0
            ? 'negative, so more hours go with lower scores.'
            : 'zero: no linear relation.'}{' '}
        Try making person 6’s score low and watch the covariance drop. And note that Cov(X, X) is
        Var(X): a variable’s variance is its covariance with itself.
      </p>

      <h3>Correlation: covariance without units</h3>
      <Formula>r = Cov(X, Y) / √(Var(X) · Var(Y))</Formula>
      <p>
        A covariance’s size depends on the units (minutes instead of hours would multiply it by 60).
        Dividing by both standard deviations removes them: r = {fmt(cxy, 2)} / √(
        {fmt(vx, 2)} × {fmt(vy, 2)}) = {fmt(correlation(x, y), 3)}, always between −1 and 1.
      </p>

      <h3>The covariance matrix S</h3>
      <p>
        Put the variances on the diagonal and the covariance off it, and you have the sample
        covariance matrix, S. The upper right repeats the lower left, because Cov(X, Y) = Cov(Y, X).
      </p>
      <table className="lesson-table lesson-matrix">
        <thead>
          <tr>
            <th></th>
            <th>X</th>
            <th>Y</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>X</th>
            <td className="lesson-key">{fmt(vx, 2)}</td>
            <td>{fmt(cxy, 2)}</td>
          </tr>
          <tr>
            <th>Y</th>
            <td>{fmt(cxy, 2)}</td>
            <td className="lesson-key">{fmt(vy, 2)}</td>
          </tr>
        </tbody>
      </table>
      <p>
        That is all a structural equation model sees of the data (with means, when the model has
        them). Step 1 of the Mathematics tab is this table for every variable in your model. A model
        is judged by how well it can reproduce S.
      </p>
      <p className="lesson-aside">
        N or N − 1? Most software divides by N − 1 for the “sample variance”, which corrects a
        slight underestimate of the population’s variance. Maximum likelihood divides by N. With six
        people the difference is large ({fmt(variance(x, 'N-1'), 2)} against {fmt(vx, 2)}); with 301
        it is a third of a percent.
      </p>

      <h3>Exercises</h3>
      <Exercise
        n={1}
        question="Three people score 2, 4 and 6. What is the variance (dividing by N)?"
        answer={8 / 3}
        tol={0.01}
        hint="The mean is 4. Square each distance from 4, add them up, divide by 3."
        worked={<>Distances −2, 0, 2; squares 4, 0, 4; sum 8; 8 / 3 = 2.667.</>}
      />
      <Exercise
        n={2}
        question="X is 1, 2, 3 and Y is 2, 2, 5 for the same three people. What is Cov(X, Y)?"
        answer={1}
        tol={0.01}
        hint="The means are 2 and 3. Multiply each person’s two distances, then average."
        worked={
          <>X − x̄: −1, 0, 1. Y − ȳ: −1, −1, 2. Products: 1, 0, 2. Sum 3, divided by 3: Cov = 1.</>
        }
      />
      <Exercise
        n={3}
        question="Var(X) = 4, Var(Y) = 9 and Cov(X, Y) = 3. What is the correlation?"
        answer={0.5}
        tol={0.005}
        hint="Divide the covariance by the two standard deviations, √4 and √9."
        worked={<>r = 3 / (2 × 3) = 0.5.</>}
      />
    </>
  );
}
