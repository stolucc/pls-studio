// Statistical inference, lesson 1: p-values, after Lakens (2022), Improving Your Statistical Inferences, chapter 1.
// What a p-value is (computed by hand on his two groups of friends), which p-values a study gives (a simulation of
// many studies: uniform without an effect, skewed by power with one), Lindley's paradox, how large an effect must be
// to be significant, and the five misconceptions.

import { useMemo, useState } from 'react';
import { tTestP } from '../engine/stats';
import { fmt } from '../format';
import { criticalDifference, histogram, shareBelow, simulatePValues } from './inference';
import { mean, variance } from './math';
import { Formula, Histogram, MultipleChoice, Slider, Source } from './widgets';

/** Lakens's Table 1.1: ratings (1–10) of the director's cut of Lord of the Rings by two groups of friends. */
export const FRIENDS = {
  daniel: [9, 7, 8, 9, 8, 9, 9, 10, 9, 9],
  kyra: [9, 6, 7, 8, 7, 9, 8, 8, 8, 7],
};

/** Student's t-test of two independent groups (pooled variance): t, df, two-sided p. */
export function studentT(a: number[], b: number[]) {
  const na = a.length;
  const nb = b.length;
  const df = na + nb - 2;
  const pooled = ((na - 1) * variance(a, 'N-1') + (nb - 1) * variance(b, 'N-1')) / df;
  const se = Math.sqrt(pooled * (1 / na + 1 / nb));
  const t = (mean(a) - mean(b)) / se;
  return { t, df, se, p: tTestP(t, df) };
}

const SIMS = 20000;

export function Inference1() {
  const [daniel, setDaniel] = useState(FRIENDS.daniel);
  const [kyra, setKyra] = useState(FRIENDS.kyra);
  const [n, setN] = useState(49);
  const [d, setD] = useState(0.4);
  const [alpha, setAlpha] = useState(0.05);
  const [zoom, setZoom] = useState(false);
  const [nCrit, setNCrit] = useState(50);
  const test = studentT(daniel, kyra);
  const ps = useMemo(() => simulatePValues(n, d, SIMS, 2022), [n, d]);
  const power = shareBelow(ps, alpha);
  const counts = zoom ? histogram(ps, 5, 0, 0.05) : histogram(ps, 20);
  const set = (which: 'd' | 'k', i: number, text: string) => {
    const v = Number(text);
    if (!Number.isFinite(v)) return;
    const f = which === 'd' ? setDaniel : setKyra;
    f((old) => old.map((o, k) => (k === i ? v : o)));
  };
  return (
    <>
      <p>
        Most research questions end in an <em>ordinal claim</em>: scores are higher in one condition
        than in another, or not. A hypothesis test decides whether the data allow that claim. Its
        main tool, the p-value, is, in Benjamini’s words, a first line of defence against being
        fooled by randomness: it separates signal from noise. It is also the most misunderstood
        number in science. This lesson shows what it is, and what it is not.
      </p>

      <h3>A p-value, by hand</h3>
      <p>
        Two groups of ten friends rate the extended director’s cut of <em>The Lord of the Rings</em>{' '}
        from 1 to 10 (Lakens’s own example). Daniel’s friends give it {fmt(mean(daniel), 1)} on
        average, Kyra’s {fmt(mean(kyra), 1)}. Is a difference of {fmt(mean(daniel) - mean(kyra), 1)}{' '}
        a real difference, or what two groups of ten people would differ by anyway? Change any
        rating and follow the test.
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Friend</th>
              <th>Daniel’s friends</th>
              <th>Kyra’s friends</th>
            </tr>
          </thead>
          <tbody>
            {daniel.map((_, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                {(
                  [
                    ['Daniel’s', daniel, 'd'],
                    ['Kyra’s', kyra, 'k'],
                  ] as const
                ).map(([label, xs, key]) => (
                  <td key={key}>
                    <input
                      aria-label={`${label} friend ${i + 1}`}
                      inputMode="decimal"
                      defaultValue={xs[i]}
                      onChange={(e) => set(key, i, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Mean</td>
              <td className="lesson-key">{fmt(mean(daniel), 2)}</td>
              <td className="lesson-key">{fmt(mean(kyra), 2)}</td>
            </tr>
            <tr>
              <td>SD</td>
              <td>{fmt(Math.sqrt(variance(daniel, 'N-1')), 2)}</td>
              <td>{fmt(Math.sqrt(variance(kyra, 'N-1')), 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p>
        The test compares the difference with how much such differences vary by chance, its{' '}
        <em>standard error</em> (from the two groups’ spread and sizes):
      </p>
      <Formula>
        t = (x̄₁ − x̄₂) / SE = {fmt(mean(daniel) - mean(kyra), 2)} / {fmt(test.se, 4)} ={' '}
        {fmt(test.t, 4)}, with N − 2 = {test.df} degrees of freedom
      </Formula>
      <p>
        If there were no difference between the groups (the <em>null hypothesis</em>), t would
        follow a known distribution around 0, the t-distribution with {test.df} degrees of freedom:
        the <em>null model</em>. The p-value is the share of that distribution at least as far from
        0 as the t we observed, in either direction: p = {fmt(test.p, 5)}.
      </p>
      <Formula>p = P(data at least as extreme as observed | the null hypothesis is true)</Formula>
      <p>
        Note the “at least as extreme”: under a continuous distribution any single value has
        probability 0, so the p-value is the probability of an interval. And note what it is
        conditional on: the null hypothesis being true. It is a statement about data, assuming a
        hypothesis; never the probability of a hypothesis.
      </p>
      <p className="lesson-aside">
        Fisher and Neyman–Pearson read a p-value differently. For Fisher it is a continuous measure
        of how surprising the data are under the null model. Neyman and Pearson only compare it with
        an alpha level set beforehand, to decide how to act: with alpha = 0.01, p = 0.006 and p =
        0.000001 lead to the same decision. What psychology and most applied fields use is a hybrid
        of the two. The “t-tests” card (Analyses → Basic statistics) gives this t, df and p, and the
        equivalence test of lesson 8.
      </p>

      <h3>Which p-values can you expect?</h3>
      <p>
        Before reading on: if you ran the same study 20,000 times, which p-values would you get when
        there is a true effect? And when there is none? Here are 20,000 simulated studies with two
        groups of n people, a true difference of d standard deviations, and a t-test each. Lakens’s
        example: reaction times with SD 75 ms, means 100 and 130 ms (d = 0.4), 49 per group.
      </p>
      <div className="lesson-controls">
        <Slider
          label="People per group (n)"
          value={n}
          min={5}
          max={200}
          step={1}
          digits={0}
          onChange={setN}
        />
        <Slider label="True difference (d)" value={d} min={0} max={1} step={0.05} onChange={setD} />
        <Slider label="Alpha" value={alpha} min={0.01} max={0.1} step={0.01} onChange={setAlpha} />
        <label className="check">
          <input type="checkbox" checked={zoom} onChange={(e) => setZoom(e.target.checked)} />
          <span>Zoom in on p below 0.05</span>
        </label>
      </div>
      <Histogram
        counts={counts}
        reference={zoom ? SIMS * 0.01 : SIMS / 20}
        highlight={zoom ? Math.round(alpha / 0.01) : Math.round(alpha / 0.05)}
        title={`p-values of ${SIMS.toLocaleString()} studies, d = ${fmt(d, 2)}, n = ${n} per group: ${fmt(100 * power, 1)}% below ${fmt(alpha, 2)}`}
        xLabel={zoom ? 'p (0 to 0.05, bars of 0.01)' : 'p (bars of 0.05)'}
        hi={zoom ? 0.05 : 1}
      />
      <p>
        The share of studies with p below alpha is the study’s <em>power</em>, here{' '}
        {fmt(100 * power, 1)}%. Which p-values you can expect is determined by power alone. Set d to
        0: the bars become flat, around the dashed line. Without a true effect every p-value is
        equally likely: p = 0.08 as likely as p = 0.98, and exactly alpha of them fall below alpha,
        whatever alpha you choose. That is what alpha means. (This holds for continuous test
        statistics like t; a discrete one, such as a χ² test of a small table, is lumpier.) With a
        true effect, more power piles the p-values up near 0.
      </p>

      <h3>Lindley’s paradox</h3>
      <p>
        Now zoom in on p below 0.05 and give the study high power (n = 150, d = 0.5: 99%). Without
        an effect, 1% of p-values fall between 0.04 and 0.05: the dashed line. With high power,
        fewer than that do: almost all p-values are far smaller. So a p of 0.045 is more likely if
        there is <em>no</em> effect than if there is one, although it is “significant”. This is
        Lindley’s (1957) paradox. A p-value is not a measure of evidence on its own: what a p of
        0.04 says depends on the power. One remedy is to lower alpha as the sample grows (lesson 2).
      </p>
      <p>
        At most, a p-value between 0.04 and 0.05 is almost four times (3.8) more likely under an
        alternative than under the null; that best case is when the power is just right to put the
        alternative’s peak there. Most of the time it is much less.
      </p>

      <h3>When is a difference significant?</h3>
      <p>
        With SD 1, a difference is significant when it is larger than a critical difference, which
        depends only on n and alpha, not on the true effect:
      </p>
      <div className="lesson-controls" role="group" aria-label="People per group">
        <span>People per group:</span>
        {[2, 10, 50, 500, 5000, 50000].map((k) => (
          <button
            key={k}
            className={k === nCrit ? 'btn' : 'btn ghost'}
            aria-pressed={k === nCrit}
            onClick={() => setNCrit(k)}
          >
            {k.toLocaleString()}
          </button>
        ))}
      </div>
      <Formula>
        critical difference = t<sub>crit</sub> · √(2 / n) ={' '}
        {fmt(criticalDifference(nCrit, 0.05), 4)} (alpha 0.05)
      </Formula>
      <p>
        With 50 per group only differences beyond 0.40 are significant; with 5,000 per group,
        anything beyond 0.04; with 50,000, anything beyond 0.012. A large sample makes tiny
        differences “significant”. Whether such a difference matters is another question entirely.
      </p>

      <h3>Five misconceptions</h3>
      <ol>
        <li>
          <strong>A non-significant p means the null hypothesis is true.</strong> No: it means the
          data were not surprising enough under the null hypothesis. With 50 per group and a true d
          of 0.5, an observed difference of 0.35 is not significant, yet those data are 3.5 times
          more likely under d = 0.5 than under d = 0. Say “the difference was not statistically
          significant”, not “there was no difference”. To show that an effect is absent you need an
          equivalence test or a Bayes factor (lessons 4 and 8).
        </li>
        <li>
          <strong>A significant p means the null hypothesis is false.</strong> No: draw 50 numbers
          from a normal distribution with mean 0 and now and then their mean is 0.5 and p is below
          .05. The null hypothesis is true; the result is a Type 1 error. What a significant result
          allows is to act as if the null hypothesis is false, being wrong at most 5% of the time in
          the long run.
        </li>
        <li>
          <strong>A significant p means the effect is important.</strong> No: whether an effect
          differs from zero and whether it matters are separate questions. “Surprising” would be a
          better word than “significant”. Whether an effect matters takes a cost–benefit judgement,
          and the effect size.
        </li>
        <li>
          <strong>
            After a significant result, the probability that it is a false positive is 5%.
          </strong>{' '}
          No: alpha is a long-run rate before the data. If the null hypothesis is true, every
          significant result is a false positive (100%). How likely a significant result is to be
          true depends on how often the hypotheses you test are true (lesson 2).
        </li>
        <li>
          <strong>1 − p is the probability that the effect replicates.</strong> No: a replication is
          significant with probability equal to its power if there is a true effect, and alpha if
          there is none. With 50 per group and a true d of 0.5, that is 69.7%, whatever p the first
          study had.
        </li>
      </ol>

      <h3>Reporting</h3>
      <p>
        Give the exact p-value (p = 0.022, not p &lt; .05), so readers can use their own alpha.
        After a significant result: “p = 0.022, which corroborates our prediction at an alpha level
        of 5%”. After a non-significant one: “p = 0.34, which does not corroborate our prediction,
        at a power of 90% for the smallest effect we care about”. Rejection is not refutation, and
        one study proves nothing: replications make a finding solid.
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="Where is a study’s power in the histogram of its simulated p-values?"
        options={[
          'The share of p-values above 0.5',
          'The share of p-values below alpha (the bars left of alpha)',
          'The difference between the shares above and below 0.5',
          'The height of the dashed line',
        ]}
        correct={1}
        explanation="Power is the probability of a significant result when there is a true effect: the share of studies with p below alpha."
      />
      <MultipleChoice
        n={2}
        question="Set d to 0. What does the distribution of p-values look like?"
        options={[
          'Bell-shaped around 0.5',
          'Piled up near 0',
          'Flat: every p-value is equally likely',
          'Piled up near 1',
        ]}
        correct={2}
        explanation="Without a true effect p-values are uniform: 5% fall below 0.05, 10% below 0.10, and so on."
      />
      <MultipleChoice
        n={3}
        question="With d = 0, what are the studies in the bars left of alpha called?"
        options={[
          'True positives (power)',
          'True negatives',
          'Type 1 errors (false positives)',
          'Type 2 errors (false negatives)',
        ]}
        correct={2}
        explanation="With no true effect, every significant result is a false positive; their long-run share is alpha."
      />
      <MultipleChoice
        n={4}
        question="You have 98% power for the smallest effect you care about and observe p = 0.045. What can you conclude?"
        options={[
          'The effect is significant and strongly supports the alternative',
          'The effect is significant but certainly a Type 1 error',
          'The effect is significant, but the data are more likely under the null hypothesis than under the alternative',
          'The effect cannot be significant with this much power',
        ]}
        correct={2}
        explanation="Lindley’s paradox: with very high power, p-values just below 0.05 are rarer under the alternative than under the null (the zoomed histogram)."
      />
      <MultipleChoice
        n={5}
        question="A study gives p = 0.65. Does that mean the null hypothesis is true?"
        options={[
          'Yes, it is a true negative',
          'Yes, a p-value above alpha means the null hypothesis is true',
          'No, the result could be a Type 2 error (a false negative)',
          'No, you need two non-significant results to conclude that',
        ]}
        correct={2}
        explanation="p-values are statements about data, not hypotheses. A real effect can give a non-significant result; how often depends on power."
      />
      <MultipleChoice
        n={6}
        question="Which is the correct definition of a p-value?"
        options={[
          'The probability that the null hypothesis is true, given data as extreme as observed or more',
          'The probability that the alternative is true, given data as extreme as observed or more',
          'The probability of data as extreme as observed or more, assuming the alternative is true',
          'The probability of data as extreme as observed or more, assuming the null hypothesis is true',
        ]}
        correct={3}
        explanation="It conditions on the null hypothesis and is about the data."
      />
      <MultipleChoice
        n={7}
        question="A replication of a study that found p = 0.03: with which probability will it be significant?"
        options={[
          '97% (1 − p)',
          'Its power if there is a true effect, its alpha if there is none',
          '1 − p times the probability that the null hypothesis is true',
          'Its power plus its alpha',
        ]}
        correct={1}
        explanation="The first study’s p does not carry over; the replication’s own power (or alpha) decides."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        1, “Using p-values to test a hypothesis” (
        <a
          href="https://lakens.github.io/statistical_inferences/01-pvalue.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the simulations are our own.
      </Source>
    </>
  );
}
