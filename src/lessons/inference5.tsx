// Statistical inference, lesson 5: effect sizes, after Lakens (2022), Improving Your Statistical Inferences, chapter 6.
// What a standardised difference looks like (probability of superiority, overlap, number needed to treat), the d family
// from t, Hedges's correction, the r family from F, effect sizes of interactions, and how a significance filter
// inflates the effect sizes that get published.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import {
  cohenU3,
  dFromT,
  epsilonPartial,
  etaPartial,
  hedgesJ,
  histogram,
  interactionF,
  numberNeeded,
  omegaPartial,
  overlap,
  rToD,
  simulateEffects,
  superiority,
  tCrit,
} from './inference';
import { Curves, Formula, Histogram, MultipleChoice, Slider, Source } from './widgets';

const SIMS = 20000;
const BARS = 40;

const D_PRESETS = [
  { label: 'Facebook, 0.001', d: 0.001 },
  { label: 'Median in psychology, 0.43', d: 0.43 },
  { label: 'Personality stability, 1.76', d: 1.76 },
  { label: 'Dutch heights, 2', d: 2 },
];

// The four results of Kramer et al. (2014), as printed; the second pair reports t without df (those of its experiment)
const FACEBOOK = [
  { what: 'Fewer positive posts: positive words', t: -5.63, df: 310044, d: '0.02', p: '< 0.001' },
  { what: 'Fewer positive posts: negative words', t: 2.71, df: 310044, d: '0.001', p: '0.007' },
  { what: 'Fewer negative posts: negative words', t: -5.51, df: 310541, d: '0.02', p: '< 0.001' },
  { what: 'Fewer negative posts: positive words', t: 2.19, df: 310541, d: '0.008', p: '< 0.003' },
];

const normal = (x: number, m: number) => Math.exp(-0.5 * (x - m) ** 2) / Math.sqrt(2 * Math.PI);

export function Inference5() {
  const [d, setD] = useState(0.43);
  const [cer, setCer] = useState(0.2);
  const [t, setT] = useState(2.14);
  const [n1, setN1] = useState(19);
  const [n2, setN2] = useState(19);
  const [r, setR] = useState(0.21);
  const [anova, setAnova] = useState({ F: 4.13, df1: 2, df2: 122 });
  const [cells, setCells] = useState([
    [1, 0],
    [0, 1],
  ]);
  const [delta, setDelta] = useState(0.5);
  const [nInf, setNInf] = useState(50);

  const xs = Array.from({ length: 241 }, (_, i) => -4 + ((d + 8) * i) / 240);
  const dS = dFromT(t, n1, n2);
  const J = hedgesJ(n1 + n2 - 2);
  const { F, df1, df2 } = anova;
  const fInt = interactionF(cells, 2);

  const se = Math.sqrt(2 / nInf);
  const dCrit = tCrit(0.05, 2 * nInf - 2) * se;
  const lo = delta - 4.5 * se;
  const hi = delta + 4.5 * se;
  const effects = useMemo(() => simulateEffects(nInf, delta, SIMS, 6), [nInf, delta]);
  let all = 0;
  let sig = 0;
  let k = 0;
  for (const v of effects) {
    all += v;
    if (v > dCrit) {
      sig += v;
      k++;
    }
  }
  const counts = histogram(effects, BARS, lo, hi);
  const hot = counts.map((_, i) => lo + ((i + 0.5) * (hi - lo)) / BARS > dCrit);
  const rCrit30 = tCrit(0.05, 28) / Math.sqrt(tCrit(0.05, 28) ** 2 + 28);

  const setCell = (a: number, b: number, text: string) => {
    const v = Number(text);
    if (!Number.isFinite(v)) return;
    setCells((old) => old.map((row, i) => row.map((c, j) => (i === a && j === b ? v : c))));
  };

  return (
    <>
      <p>
        A p-value says whether you may claim an effect; an effect size says how large it is.
        Children grow about 6 cm a year between the age of 2 and puberty: that number tells you how
        soon new clothes will be too small, which “p &lt; .001” never could. Nineteen-year-olds may
        still grow 1 cm a year, significant in a large sample and irrelevant when buying clothes.
        “The primary product of a research inquiry is one or more measures of effect size, not
        p-values” (Cohen 1990).
      </p>
      <p>
        An <em>unstandardised</em> effect size is in the units of the measure: centimetres,
        milliseconds, points on a scale. Use it whenever people understand the units. A{' '}
        <em>standardised</em> effect size divides by a standard deviation, so that studies with
        different measures can be compared and combined. The price: it mixes the difference and the
        variability. The same 0.5 points on a 7-point scale is d = 0.25 where the SD is 2 and d =
        0.5 where it is 1. Standardised effect sizes come in two families: the d family of
        standardised mean differences and the r family of explained variance.
      </p>

      <h3>The Facebook experiment</h3>
      <p>
        In 2014 Facebook reduced the emotional posts in users’ news feeds, without their consent, to
        see whether moods spread, and analysed over 3 million of their posts. Critics feared harm,
        even suicides. How large were the effects? The paper reports, with over 310,000 users per
        comparison:
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Result</th>
              <th>t</th>
              <th>p printed</th>
              <th>d printed</th>
              <th>d = 2t / √df</th>
            </tr>
          </thead>
          <tbody>
            {FACEBOOK.map((row) => (
              <tr key={row.what}>
                <td>{row.what}</td>
                <td>{fmt(row.t, 2)}</td>
                <td>{row.p}</td>
                <td>{row.d}</td>
                <td>{fmt((2 * Math.abs(row.t)) / Math.sqrt(row.df), 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Every effect is below d = 0.02. (Two printed numbers cannot be right, as the last column
        shows: t = 2.71 with this many users gives d = 0.0097, not 0.001, and t = 2.19 gives p =
        0.029, not below 0.003. Lakens works with the printed d = 0.001; the point stands either
        way.) With samples this large, effects far too small to matter in anyone’s life are
        “significant”.
      </p>

      <h3>What a difference of d looks like</h3>
      <p>
        Cohen’s d for two independent groups, d<sub>s</sub>, is the mean difference divided by the
        pooled standard deviation. Below are two groups d standard deviations apart, with four ways
        to say how far that is. The probability of superiority (McGraw and Wong’s common language
        effect size) is the chance that a random person from one group scores higher than a random
        person from the other.
      </p>
      <div className="lesson-controls" role="group" aria-label="Examples of d">
        {D_PRESETS.map((p) => (
          <button
            key={p.label}
            className={p.d === d ? 'btn' : 'btn ghost'}
            aria-pressed={p.d === d}
            onClick={() => setD(p.d)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="lesson-controls">
        <Slider label="Cohen’s d" value={d} min={0} max={3} step={0.01} onChange={setD} />
        <Slider
          label="Control event rate"
          value={cer}
          min={0.01}
          max={0.5}
          step={0.01}
          onChange={setCer}
        />
      </div>
      <Curves
        series={[
          { label: 'control', x: xs, y: xs.map((x) => normal(x, 0)), pattern: 'dash' },
          { label: 'treatment', x: xs, y: xs.map((x) => normal(x, d)) },
        ]}
        lo={-4}
        hi={d + 4}
        xLabel="score (in standard deviations)"
        yLabel="density"
        title={`Two groups d = ${fmt(d, 3)} apart`}
      />
      <table className="lesson-table lesson-outcomes">
        <tbody>
          <tr>
            <td>Probability of superiority, Φ(d / √2)</td>
            <td className="lesson-key">{fmt(100 * superiority(d), 2)}%</td>
          </tr>
          <tr>
            <td>Treated above the control mean (Cohen’s U3), Φ(d)</td>
            <td>{fmt(100 * cohenU3(d), 1)}%</td>
          </tr>
          <tr>
            <td>Overlap of the two distributions</td>
            <td>{fmt(100 * overlap(d), 1)}%</td>
          </tr>
          <tr>
            <td>Number needed to treat at a control event rate of {fmt(100 * cer, 0)}%</td>
            <td>{Math.round(numberNeeded(d, cer)).toLocaleString('en-US')}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Facebook’s d = 0.001: a probability of superiority of 50.03%, and, counting a negative word
        as the event with the visualisation’s default control rate of 20%, 3,570 words typed for one
        extra negative word; at the observed rate of about 2%, 20,632. The median effect in
        meta-analyses in psychology, d = 0.43 (social loafing, for instance), is 61.9%: noticeable,
        yet the groups overlap greatly. Dutch men and women differ by about 13 cm, d = 2: a random
        man is taller than a random woman 92.1% of the time, and still many women are taller than
        many men. An effect on average is not an effect for everyone, which is why your aunt’s “I
        never experience that” is no counter-argument.
      </p>
      <p>
        Effects that large are rare in psychology. The “hungry judges” study found parole decisions
        falling from 65% to nearly zero between breaks, three times a day: about d = 2 (Glöckner
        2016). Effects of that size in Richard and colleagues’ (2003) meta-meta-analysis are
        near-tautologies, like personality being stable over time (d = 1.76). An effect too large
        for its proposed mechanism points to a confound: here, cases that deserve parole tend to be
        heard first.
      </p>

      <h3>d from t, within subjects, and Hedges’s g</h3>
      <p>
        The t statistic is d multiplied by a function of the sample size, so t grows with n, but d
        only becomes more accurate. When a paper gives only t, recover d:
      </p>
      <Formula>
        d<sub>s</sub> = t · √(1/n<sub>1</sub> + 1/n<sub>2</sub>), d<sub>z</sub> = t / √n (paired), d
        <sub>av</sub> = M<sub>diff</sub> / ((SD<sub>1</sub> + SD<sub>2</sub>) / 2)
      </Formula>
      <p>
        For a within-subjects comparison the usual standardiser is the SD of the difference scores,
        giving d<sub>z</sub>; it depends on the correlation between the measures, so it is not
        comparable with d<sub>s</sub>. d<sub>av</sub> divides by the average SD instead. And d
        overestimates the population δ a little in small samples; Hedges’s g multiplies it by J,
        which is just below 1 (exactly, J = Γ(df/2) / (√(df/2) Γ((df − 1)/2)), about 1 − 3 / (4 df −
        1)). Report g.
      </p>
      <div className="lesson-controls">
        <Slider label="t" value={t} min={0} max={6} step={0.01} onChange={setT} />
        <Slider label="n₁" value={n1} min={2} max={200} step={1} digits={0} onChange={setN1} />
        <Slider label="n₂" value={n2} min={2} max={200} step={1} digits={0} onChange={setN2} />
      </div>
      <Formula>
        d<sub>s</sub> = {fmt(t, 2)} · √(1/{n1} + 1/{n2}) = {fmt(dS, 3)}; J = {fmt(J, 4)}; g ={' '}
        {fmt(J * dS, 3)}
      </Formula>
      <p>
        The default is question 7’s t(36) = 2.14 with 19 per group: d<sub>s</sub> = 0.694. The MOTE
        app and the effectsize package’s <code>t_to_d</code> give 0.71, from the approximation d =
        2t / √df, which is close for equal groups and large samples.
      </p>

      <h3>Interpreting effect sizes</h3>
      <p>
        Cohen’s small (0.2), medium (0.5) and large (0.8) are arbitrary, and using them is circular:
        the effect is small because it is 0.2, and 0.2 is small. A reduction in suicides of d = 0.1
        matters a great deal; a difference of 0.1 below what anyone can notice does not.
        Standardised effects can even mislead: in children’s number comparisons the raw effect
        shrinks over the school years, but the variability shrinks faster, so the standardised
        effect grows (Lyons et al. 2015). Effects also tend to be smaller than published: the 100
        replications of the Reproducibility Project found effects half the size of the originals. To
        argue an effect matters, compare it with other effects, or with a smallest effect size of
        interest.
      </p>

      <h3>The r family</h3>
      <p>
        A correlation r says how strongly two variables go together, from −1 to 1; r² is the share
        of variance one explains in the other. For two groups, d converts to r and back (with equal
        groups):
      </p>
      <Formula>r = d / √(d² + 4), d = 2r / √(1 − r²)</Formula>
      <div className="lesson-controls">
        <Slider label="r" value={r} min={-0.95} max={0.95} step={0.01} onChange={setR} />
      </div>
      <Formula>
        r = {fmt(r, 2)}: d = {fmt(rToD(r), 3)}, r² = {fmt(100 * r * r, 1)}% of variance
      </Formula>
      <p>
        Richard and colleagues reported the median effect in social psychology as r = 0.21: d =
        0.43, and only 4.4% of the variance. A small share of variance can still matter (Funder and
        Ozer 2019 call squaring the correlation “actively misleading”). Country music airtime and
        white suicide rates correlated r = 0.54 across 49 cities, as large as charismatic leaders
        being effective: hard to believe, and others could not reproduce it.
      </p>
      <p>
        For ANOVA, η² is the effect’s sum of squares over the total; partial η² sets it against the
        effect plus its error, and for fixed factors follows from F. Like d, η² is biased upwards;
        ε² and ω² correct for that about equally well (Albers and Lakens 2018):
      </p>
      <Formula>
        η<sub>p</sub>² = F·df₁ / (F·df₁ + df₂), ε<sub>p</sub>² = (F − 1) / (F + df₂/df₁), ω
        <sub>p</sub>² = (F − 1) / (F + (df₂ + 1)/df₁)
      </Formula>
      <div className="lesson-controls" role="group" aria-label="F tests">
        <button
          className={F === 4.13 ? 'btn' : 'btn ghost'}
          onClick={() => setAnova({ F: 4.13, df1: 2, df2: 122 })}
        >
          F(2, 122) = 4.13
        </button>
        <button
          className={F === 7.21 ? 'btn' : 'btn ghost'}
          onClick={() => setAnova({ F: 7.21, df1: 1, df2: 38 })}
        >
          F(1, 38) = 7.21
        </button>
      </div>
      <div className="lesson-controls">
        <Slider
          label="F"
          value={F}
          min={0}
          max={30}
          step={0.01}
          onChange={(v) => setAnova((a) => ({ ...a, F: v }))}
        />
        <Slider
          label="df₁"
          value={df1}
          min={1}
          max={10}
          step={1}
          digits={0}
          onChange={(v) => setAnova((a) => ({ ...a, df1: v }))}
        />
        <Slider
          label="df₂"
          value={df2}
          min={2}
          max={500}
          step={1}
          digits={0}
          onChange={(v) => setAnova((a) => ({ ...a, df2: v }))}
        />
      </div>
      <Formula>
        F({df1}, {df2}) = {fmt(F, 2)}: η<sub>p</sub>² = {fmt(etaPartial(F, df1, df2), 3)}, ε
        <sub>p</sub>² = {fmt(epsilonPartial(F, df1, df2), 3)}, ω<sub>p</sub>² ={' '}
        {fmt(omegaPartial(F, df1, df2), 3)}
      </Formula>
      <p>
        Partial effect sizes depend on the design and do not generalise across designs; generalised
        η² and ω² (Olejnik and Algina 2003) try to.
      </p>

      <h3>Interactions</h3>
      <p>
        Power analysis for ANOVA uses Cohen’s f: the SD of the population means over the SD of the
        observations. For two groups f = d / 2, and f² = η² / (1 − η²). For an interaction, f is the
        SD of the cells’ interaction effects (each cell mean minus the grand mean and the two main
        effects) over σ. Edit the cell means (σ = 2):
      </p>
      <div className="lesson-controls" role="group" aria-label="Patterns">
        <button
          className="btn ghost"
          onClick={() =>
            setCells([
              [1, 0],
              [0, 1],
            ])
          }
        >
          Cross-over
        </button>
        <button
          className="btn ghost"
          onClick={() =>
            setCells([
              [1, 0],
              [0, 0],
            ])
          }
        >
          Ordinal
        </button>
      </div>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th />
              <th>B1</th>
              <th>B2</th>
            </tr>
          </thead>
          <tbody>
            {[0, 1].map((a) => (
              <tr key={a}>
                <td>A{a + 1}</td>
                {[0, 1].map((b) => (
                  <td key={b}>
                    <input
                      aria-label={`Mean A${a + 1} B${b + 1}`}
                      value={cells[a][b]}
                      inputMode="decimal"
                      onChange={(e) => setCell(a, b, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Formula>Cohen’s f of the interaction = {fmt(fInt, 3)}</Formula>
      <p>
        The cross-over interaction (means 1, 0 / 0, 1) has f = 0.25; the ordinal one, where the
        effect only disappears (1, 0 / 0, 0), has f = 0.125, half as large. As a contrast, the
        cross-over compares (1 + 1)/2 with (0 + 0)/2, a difference of 1; the ordinal (1 + 0)/2 with
        0, a difference of 0.5. Saying you expect a “medium f” for an interaction says little: start
        from the pattern of means and SDs, or simulate (the Superpower package).
      </p>

      <h3>Why effect sizes selected for significance are inflated</h3>
      <p>
        Measure only the people on a ride for those at least 150 cm tall, and you overestimate the
        average height. The literature does the same with effect sizes: significant results get
        published, and significance requires a large enough observed effect. Below are 20,000
        studies of a true effect δ with n per group; the dark bars are the significant ones in the
        expected direction.
      </p>
      <div className="lesson-controls">
        <Slider label="True δ" value={delta} min={0} max={1} step={0.05} onChange={setDelta} />
        <Slider
          label="People per group (n)"
          value={nInf}
          min={10}
          max={200}
          step={1}
          digits={0}
          onChange={setNInf}
        />
      </div>
      <Histogram
        counts={counts}
        hot={hot}
        labelPeak={false}
        lo={lo}
        hi={hi}
        title={`Observed d of ${SIMS.toLocaleString('en-US')} studies, δ = ${fmt(delta, 2)}, n = ${nInf}: ${fmt(100 * (k / SIMS), 1)}% significant`}
        xLabel={`observed d (significant beyond ${fmt(dCrit, 3)})`}
      />
      <Formula>
        mean observed d: all studies {fmt(all / SIMS, 3)}, significant ones only{' '}
        {k > 0 ? fmt(sig / k, 3) : '—'}
      </Formula>
      <p>
        With δ = 0.5 and 50 per group, only observed effects beyond 0.40 are significant, whatever
        the true effect; the significant ones average 0.61 (all studies: 0.50, d’s small upward
        bias). The smaller the sample or the true effect, the larger the inflation: 20 per group and
        δ = 0.3 give 0.82. And with δ = 0, if only significant effects in the predicted direction
        are published, the literature reports an effect that does not exist, as happened with ego
        depletion. A single estimate is not inflated or not; the procedure that produced it is.
        Taylor and Muller’s (1996) truncated estimator can correct for the filter; the real remedy
        is to publish everything, for instance as Registered Reports.
      </p>

      <h3>The minimal statistically detectable effect</h3>
      <p>For a given alpha and sample size, the smallest effect that can be significant is</p>
      <Formula>
        d<sub>crit</sub> = t<sub>crit</sub> · √(1/n<sub>1</sub> + 1/n<sub>2</sub>)
      </Formula>
      <p>
        0.40 for 50 per group (lesson 1); for a correlation with N = 30, only r beyond{' '}
        {fmt(rCrit30, 3)} can be significant. If the effects you care about cannot even reach
        significance, the study cannot answer its question: worth computing when justifying the
        sample size (lesson 7).
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="Personality traits are stable over time: r = .66, d = 1.76. What is the probability of superiority?"
        options={['70.5%', '88.1%', '89.3%', '92.1%']}
        correct={2}
        explanation="Φ(1.76 / √2) = 0.893. Pick “Personality stability” above."
      />
      <MultipleChoice
        n={2}
        question="Cohen’s d is to ______ as eta squared is to ______."
        options={[
          'r; epsilon squared',
          'Hedges’s g; omega squared',
          'Cohen’s dₛ; generalised eta squared',
        ]}
        correct={1}
        explanation="g and ω² (or ε²) are the bias-corrected versions of d and η²."
      />
      <MultipleChoice
        n={3}
        question="A correlation of r = 1.2 is …"
        options={[
          'Impossible',
          'Implausibly large for the social sciences',
          'In line with the median effect in psychology',
        ]}
        correct={0}
        explanation="r lies between −1 and 1."
      />
      <MultipleChoice
        n={4}
        question="True mean difference 1, SD 1. As the sample size grows, what happens on average to t and d?"
        options={[
          't becomes larger, d becomes larger',
          't gets closer to the true value, d becomes larger',
          't becomes larger, d gets closer to the true value',
          'Both get closer to the true value',
        ]}
        correct={2}
        explanation="t = d times a function of n; d does not depend on n but gets more accurate."
      />
      <MultipleChoice
        n={5}
        question="The median effect in psychology is r = 0.21. How much variance is that?"
        options={['2%', '21%', '4%', '44%']}
        correct={2}
        explanation="0.21² = 0.044."
      />
      <MultipleChoice
        n={6}
        question="You draw a sample of 500 instead of 50 from the same population. What happens to the proportion of explained variance?"
        options={[
          'It becomes 5 times as large',
          'It becomes 5 times as small',
          'It becomes 52 times as large',
          'It stays the same',
        ]}
        correct={3}
        explanation="An effect size does not depend on the sample size; only its accuracy does."
      />
      <MultipleChoice
        n={7}
        question="An old paper reports t(36) = 2.14 for an independent t-test, 19 per group. Using MOTE (or effectsize::t_to_d), what is Cohen’s d?"
        options={['0.38', '0.41', '0.71', '0.75']}
        correct={2}
        explanation="2t / √df = 4.28 / 6 = 0.71. The exact pooled-SD formula t √(2/19) gives 0.69, close."
      />
      <MultipleChoice
        n={8}
        question="A 2 × 3 between-subjects ANOVA reports F(2, 122) = 4.13. What is partial eta squared?"
        options={['0.06', '1.00', '0.032', '0.049']}
        correct={0}
        explanation="4.13 · 2 / (4.13 · 2 + 122) = 0.063."
      />
      <MultipleChoice
        n={9}
        question="And partial omega squared, for the same F(2, 122) = 4.13?"
        options={['0.05', '0.75', '0.032', '0.024']}
        correct={0}
        explanation="(F − 1) / (F + (df₂ + 1) / df₁) = 3.13 / 65.63 = 0.048 (MOTE’s version, with N = 128: 0.047)."
      />
      <MultipleChoice
        n={10}
        question="Which Cohen’s d corresponds to r = 0.1 (equal groups)?"
        options={['0.05', '0.10', '0.20', '0.30']}
        correct={2}
        explanation="2 · 0.1 / √0.99 = 0.201."
      />
      <MultipleChoice
        n={11}
        question="What does d = 0.8 correspond to as r (equal groups)?"
        options={['0.30', '0.37', '0.50', '0.57']}
        correct={1}
        explanation="0.8 / √(0.64 + 4) = 0.371. Cohen’s “large” d is not his “large” r of 0.5: the benchmarks do not even agree with each other (McGrath and Meyer 2006)."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        6, “Effect sizes” (
        <a
          href="https://lakens.github.io/statistical_inferences/06-effectsize.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the figures and simulations are
        our own.
      </Source>
    </>
  );
}
