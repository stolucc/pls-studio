// Statistical inference, lesson 3: likelihoods, after Lakens (2022), Improving Your Statistical Inferences, chapter 3.
// The binomial likelihood of a coin and the ratio of two hypotheses (with Royall's benchmarks), combining
// likelihoods and how they narrow with more data, why a ratio is only relative evidence, mixed results in a set of
// studies (Lakens & Etz 2017), and the likelihood of a true difference given an observed t.

import { useMemo, useState } from 'react';
import { tTestP } from '../engine/stats';
import { fmt } from '../format';
import { dbinom, mixedResults, royall, tLikelihood } from './inference';
import { Curves, Formula, MultipleChoice, Slider, Source, type CurveSeries } from './widgets';

/** n + 1 equally spaced points from lo to hi. */
const grid = (lo: number, hi: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);

/** Three significant digits: 0.0439, 0.302, 1.23e-7. */
export const sig = (v: number) =>
  v !== 0 && Math.abs(v) < 1e-4 ? v.toExponential(2) : String(Number(v.toPrecision(3)));

/** A likelihood ratio for reading: 6.87, 53.9, 803,462, 7.32e+8. */
export function showRatio(v: number): string {
  if (!Number.isFinite(v)) return '∞';
  if (v >= 1e7) return v.toExponential(2);
  if (v >= 1000) return Math.round(v).toLocaleString('en-US');
  return sig(v);
}

/** A likelihood curve divided by its maximum, so curves of different data compare (Lakens's figures 3.3 and 3.4). */
function standardised(label: string, k: number, n: number, pattern: CurveSeries['pattern']) {
  const x = grid(0, 1, 800);
  const top = dbinom(k, n, k / n);
  return { label, x, y: x.map((p) => dbinom(k, n, p) / top), pattern };
}

const COIN_PRESETS = [
  { label: '8 of 10', n: 10, k: 8, h0: 0.5, h1: 0.8 },
  { label: '4 of 10', n: 10, k: 4, h0: 0.5, h1: 0.8 },
  { label: '0 of 10', n: 10, k: 0, h0: 0.5, h1: 0.2 },
  { label: '50 of 100', n: 100, k: 50, h0: 0.3, h1: 0.8 },
];

export function Inference3() {
  const [coin, setCoin] = useState({ n: 10, k: 8, h0: 0.5, h1: 0.8 });
  const [view, setView] = useState<'combine' | 'grow'>('combine');
  const [studies, setStudies] = useState(3);
  const [sigK, setSigK] = useState(2);
  const [alpha, setAlpha] = useState(0.05);
  const [power, setPower] = useState(0.8);
  const [nT, setNT] = useState(20);
  const [tObs, setTObs] = useState(1.5);
  const [d1, setD1] = useState(0.5);

  const { n, k, h0, h1 } = coin;
  const l0 = dbinom(k, n, h0);
  const l1 = dbinom(k, n, h1);
  const coinX = grid(0, 1, 400);

  const curves =
    view === 'combine'
      ? [
          standardised('4 of 10', 4, 10, 'dash'),
          standardised('8 of 10', 8, 10, 'dot'),
          standardised('12 of 20', 12, 20, 'solid'),
        ]
      : [
          standardised('5 of 10', 5, 10, 'dash'),
          standardised('50 of 100', 50, 100, 'dot'),
          standardised('500 of 1000', 500, 1000, 'solid'),
        ];

  const k3 = Math.min(sigK, studies);
  const mixed = mixedResults(studies, k3, alpha, power);
  const outcomes = grid(0, studies, studies).map((j) => ({
    j,
    h0: dbinom(j, studies, alpha),
    h1: dbinom(j, studies, power),
  }));

  const se = Math.sqrt(2 / nT);
  const dObs = tObs * se;
  const tLo = Math.min(0, d1, dObs - 4 * se) - 0.1;
  const tHi = Math.max(0, d1, dObs + 4 * se) + 0.1;
  const tCurve = useMemo(() => {
    const x = grid(tLo, tHi, 160);
    return { label: 'likelihood', x, y: x.map((d) => tLikelihood(tObs, nT, d)) };
  }, [tLo, tHi, tObs, nT]);
  const lt0 = tLikelihood(tObs, nT, 0);
  const lt1 = tLikelihood(tObs, nT, d1);
  const pT = tTestP(tObs, 2 * nT - 2);

  const setN = (v: number) => setCoin((c) => ({ ...c, n: v, k: Math.min(c.k, v) }));
  const evidence = (lr: number) => {
    const r = royall(lr);
    return r === 'no' ? 'no evidence either way' : `${r} evidence`;
  };

  return (
    <>
      <p>
        Next to the frequentist and the Bayesian approach there is a third: likelihoods. Like a
        Bayesian, a likelihoodist wants a measure of evidence, comparing two hypotheses. Unlike a
        Bayesian, a likelihoodist leaves out prior beliefs. In the words of Taper and Lele (2011):
        “We do not care what you believe, we barely care what we believe, what we are interested in
        is what you can show.” Likelihoods are also at the heart of the other two approaches: the
        most powerful test of one hypothesis against another is a likelihood ratio test (the
        Neyman–Pearson lemma), and Bayes’ rule multiplies the likelihood by a prior. And every model
        in this app that is estimated by maximum likelihood rests on the idea of this lesson.
      </p>

      <h3>Probability or likelihood</h3>
      <p>
        You flip a coin 10 times and get 8 heads. The binomial formula gives the probability of k
        heads in n flips when the coin lands heads with probability p:
      </p>
      <Formula>
        Pr(k; n, p) = n! / (k! (n − k)!) · p<sup>k</sup> (1 − p)<sup>n − k</sup>
      </Formula>
      <p>
        For a fair coin, Pr(8; 10, 0.5) = 45 · 0.5<sup>8</sup> · 0.5<sup>2</sup> = 0.044 (R:{' '}
        <code>dbinom(8, 10, 0.5)</code>). That is a <em>probability</em>: the model is fixed (p =
        0.5) and the data vary. Turn it round: the data are fixed (8 of 10) and p varies. The same
        formula, read as a function of p, is the <em>likelihood</em>. Its highest point is the
        maximum likelihood estimate, here p = 0.8 with likelihood 0.30: Fisher’s idea, published in
        1912 when he was 22. A likelihood on its own means little; it is not a probability (the
        curve need not have area 1). What means something is how two of its values compare.
      </p>
      <div className="lesson-controls" role="group" aria-label="Examples">
        <span>Examples:</span>
        {COIN_PRESETS.map((p) => (
          <button
            key={p.label}
            className={p.n === n && p.k === k && p.h0 === h0 && p.h1 === h1 ? 'btn' : 'btn ghost'}
            onClick={() => setCoin({ n: p.n, k: p.k, h0: p.h0, h1: p.h1 })}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="lesson-controls">
        <Slider label="Flips (n)" value={n} min={1} max={200} step={1} digits={0} onChange={setN} />
        <Slider
          label="Heads (k)"
          value={k}
          min={0}
          max={n}
          step={1}
          digits={0}
          onChange={(v) => setCoin((c) => ({ ...c, k: v }))}
        />
        <Slider
          label="Hypothesis H0: p ="
          value={h0}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => setCoin((c) => ({ ...c, h0: v }))}
        />
        <Slider
          label="Hypothesis H1: p ="
          value={h1}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => setCoin((c) => ({ ...c, h1: v }))}
        />
      </div>
      <Curves
        series={[{ label: 'likelihood', x: coinX, y: coinX.map((p) => dbinom(k, n, p)) }]}
        markers={[
          { x: h0, y: l0, label: `H0 ${fmt(h0, 2)}: ${sig(l0)}` },
          { x: h1, y: l1, label: `H1 ${fmt(h1, 2)}: ${sig(l1)}` },
        ]}
        lo={0}
        hi={1}
        xLabel="p (probability of heads)"
        yLabel="likelihood"
        title={`Likelihood of p for ${k} heads in ${n} flips; maximum at p = ${fmt(k / n, 2)}`}
      />
      <Formula>
        L(H1) / L(H0) = {sig(l1)} / {sig(l0)} = {showRatio(l1 / l0)}; L(H0) / L(H1) ={' '}
        {showRatio(l0 / l1)} ({evidence(l1 / l0)})
      </Formula>
      <p>
        With 8 heads the data are 6.87 times as likely if the coin lands heads 80% of the time as if
        it is fair. How convincing is 7? Picture two bags of seven marbles: one all blue, one with
        the seven colours of the rainbow. Someone picks a bag at random and draws a blue marble.
        That marble is seven times as likely from the blue bag: about as convincing as 8 heads in 10
        are against a fair coin. Royall (1997) called a ratio of 8 moderately strong evidence and 32
        strong evidence. With 4 heads the ratio turns: 37 times as likely for the fair coin. A ratio
        reads either way round: 37.25 for H0 is 1 / 37.25 = 0.027 for H1. And with no heads at all
        the curve has no peak in the middle: it is highest at p = 0 and falls from there.
      </p>

      <h3>Combining likelihoods, and more data</h3>
      <p>
        Two people flip the same coin: one gets 8 heads in 10, the other 4 in 10. Multiplying their
        likelihood curves gives exactly the curve of one person with 12 heads in 20 flips. Below the
        curves are divided by their maximum, so that all peak at 1 and can be compared.
      </p>
      <div className="lesson-controls" role="group" aria-label="Curves">
        <button
          className={view === 'combine' ? 'btn' : 'btn ghost'}
          aria-pressed={view === 'combine'}
          onClick={() => setView('combine')}
        >
          Two people
        </button>
        <button
          className={view === 'grow' ? 'btn' : 'btn ghost'}
          aria-pressed={view === 'grow'}
          onClick={() => setView('grow')}
        >
          More flips
        </button>
      </div>
      <Curves
        series={curves}
        lo={0}
        hi={1}
        xLabel="p (probability of heads)"
        yLabel="likelihood / maximum"
        title={
          view === 'combine'
            ? '4 of 10 times 8 of 10 is the curve of 12 of 20'
            : 'Half heads in 10, 100 and 1000 flips'
        }
      />
      <p>
        With more flips the curve narrows: half heads in 1000 flips makes values of p far from 0.5
        very unlikely. Compare p = 0.5 with p = 0.4 at half heads: the ratio is 1.23 for 10 flips,
        7.70 for 100, and 731,784,961 for 1000. The more data, the stronger the evidence.
      </p>

      <h3>Relative evidence</h3>
      <p>
        A likelihood ratio compares two hypotheses, and only those two. Pick the example “50 of
        100”: the data are 803,462 times as likely under p = 0.3 as under p = 0.8. That sounds
        conclusive for 0.3, but the curve peaks at 0.5: both hypotheses are poor, one is just far
        worse. A large ratio does not make either hypothesis true.
      </p>

      <h3>Mixed results in a set of studies</h3>
      <p>
        Most published papers with several studies report only significant results. With realistic
        power that is too good to be true: some studies should miss. Lakens and Etz (2017) used the
        binomial likelihood to ask how much a set of mixed results says. Under H0 each study is
        significant with probability alpha; under H1, with probability equal to the power. Three
        studies at 80% power and alpha 5%, two of them significant:
      </p>
      <div className="lesson-controls">
        <Slider
          label="Studies"
          value={studies}
          min={1}
          max={10}
          step={1}
          digits={0}
          onChange={(v) => {
            setStudies(v);
            setSigK((s) => Math.min(s, v));
          }}
        />
        <Slider
          label="Significant"
          value={k3}
          min={0}
          max={studies}
          step={1}
          digits={0}
          onChange={setSigK}
        />
        <Slider label="Alpha" value={alpha} min={0.01} max={0.25} step={0.01} onChange={setAlpha} />
        <Slider label="Power" value={power} min={0.05} max={0.99} step={0.01} onChange={setPower} />
      </div>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-outcomes">
          <thead>
            <tr>
              <th>Significant results</th>
              {outcomes.map((o) => (
                <th key={o.j}>{o.j}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Probability under H0</td>
              {outcomes.map((o) => (
                <td key={o.j} className={o.j === k3 ? 'lesson-key' : ''}>
                  {fmt(o.h0, 3)}
                </td>
              ))}
            </tr>
            <tr>
              <td>Probability under H1</td>
              {outcomes.map((o) => (
                <td key={o.j} className={o.j === k3 ? 'lesson-key' : ''}>
                  {fmt(o.h1, 3)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <Formula>
        L(H1) / L(H0) = {sig(mixed.h1)} / {sig(mixed.h0)} = {showRatio(mixed.lr)} (
        {evidence(mixed.lr)})
      </Formula>
      <p>
        Two of three is 53.9 times as likely under H1: strong evidence for an effect, although one
        study “failed”. With 80% power, all three significant happens only 51% of the time; one or
        more misses, 49%. Six studies with three significant still give 38 to 1 for H1. Mixed
        results are what true effects look like. But these numbers hold only if alpha is really 5%.
        Set alpha to 0.20, a modest amount of p-hacking, and try every power: two of three never
        gets beyond 4.6. Inflated error rates destroy the evidence in the data.
      </p>

      <h3>The likelihood of a t-value</h3>
      <p>
        Likelihoods work for any model. For a t-test of two groups of n, the likelihood of a true
        difference d (in standard deviations) is the density of the observed t when d is the truth:
        a noncentral t distribution. Twenty per group and t = 1.5 is not significant (p = 0.14), and
        yet the data are three times as likely if d = 0.5 as if d = 0. A nonsignificant result is
        not evidence of no effect (misconception 1 of lesson 1): it can favour the effect you were
        looking for.
      </p>
      <div className="lesson-controls">
        <Slider
          label="People per group (n)"
          value={nT}
          min={5}
          max={200}
          step={1}
          digits={0}
          onChange={setNT}
        />
        <Slider label="Observed t" value={tObs} min={-1} max={5} step={0.05} onChange={setTObs} />
        <Slider label="H1: d =" value={d1} min={0} max={1.5} step={0.05} onChange={setD1} />
      </div>
      <Curves
        series={[tCurve]}
        markers={[
          { x: 0, y: lt0, label: `H0 0: ${sig(lt0)}` },
          { x: d1, y: lt1, label: `H1 ${fmt(d1, 2)}: ${sig(lt1)}` },
        ]}
        lo={tLo}
        hi={tHi}
        xLabel="true difference d"
        yLabel="likelihood"
        title={`t = ${fmt(tObs, 2)} with ${nT} per group (observed d = ${fmt(dObs, 2)}, p = ${fmt(pT, 3)})`}
      />
      <Formula>
        L(d = {fmt(d1, 2)}) / L(d = 0) = {showRatio(lt1 / lt0)} ({evidence(lt1 / lt0)})
      </Formula>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="You flip a coin you believe is fair. What is the probability of 8 heads in 10 flips?"
        options={['0.044', '0.05', '0.5', '0.8']}
        correct={0}
        explanation="dbinom(8, 10, 0.5) = 45 · 0.5¹⁰ = 0.044. (0.8 is the maximum likelihood estimate of p, not a probability.)"
      />
      <MultipleChoice
        n={2}
        question="What does the likelihood curve look like for 0 heads in 10 flips?"
        options={[
          'A horizontal line',
          'It cannot be drawn for 0 heads',
          'Highest at p = 0, falling as p increases',
          'Lowest at p = 0, rising as p increases',
        ]}
        correct={2}
        explanation="Pick the example “0 of 10”: L(p) = (1 − p)¹⁰, highest at p = 0."
      />
      <MultipleChoice
        n={3}
        question="50 heads in 100 flips. What is the likelihood ratio of p = 0.5 over p = 0.4?"
        options={['1.23', '7.70', '37.25', '731,784,961']}
        correct={1}
        explanation="7.70. The same half heads give 1.23 in 10 flips and 731,784,961 in 1000: more data, stronger evidence."
      />
      <MultipleChoice
        n={4}
        question="Comparing p = X with p = Y, a likelihood ratio of …"
        options={[
          '0.02 means there is not enough evidence for either hypothesis',
          '5493 means p = X is the hypothesis best supported by the data',
          '5493 means p = X is much more supported by the data than p = Y',
          '0.02 means the data are 2% more likely under p = X than under p = Y',
        ]}
        correct={2}
        explanation="A ratio compares the two hypotheses only. Another value of p may be better than both; and 0.02 is 1/50: strong evidence for p = Y."
      />
      <MultipleChoice
        n={5}
        question="Three studies, alpha 0.05, power 0.80. Which is true?"
        options={[
          'If H1 is true, one or more nonsignificant results (48.8%) is almost as likely as only significant ones (51.2%)',
          'Three significant results are extremely rare (0.0125%), whether H0 or H1 is true',
          'Two of three significant is the most likely outcome when H1 is true (38.4%)',
          'If H0 is true, the probability of at least one false positive in three studies is 5%',
        ]}
        correct={0}
        explanation="Set studies to 3: under H1 three of three has 0.512, so 0.488 for one or more misses. Two of three (0.384) is second. At least one false positive under H0: 1 − 0.95³ = 14.3%."
      />
      <MultipleChoice
        n={6}
        question="One of three studies is significant. Alpha 5%, power 80%. Which is true?"
        options={[
          'Exactly one Type 1 error has probability 5% under H0; exactly one significant result, 80% under H1',
          'Exactly one Type 1 error has probability 13.5% under H0; exactly one significant result, 9.6% under H1: somewhat, not much, less likely',
          'Exactly one Type 1 error has probability 85.7% under H0; exactly one significant result, 0.8% under H1',
          'The probability of a Type 1 error in three studies cannot be known',
        ]}
        correct={1}
        explanation="dbinom(1, 3, 0.05) = 0.135 and dbinom(1, 3, 0.80) = 0.096: the ratio is 0.71, weak evidence for H0. Try 50% or 30% power."
      />
      <MultipleChoice
        n={7}
        question="Four studies at 50% power, all four significant. How likely is that if there is a true effect?"
        options={['6.25%', '12.5%', '25%', '37.5%']}
        correct={0}
        explanation="0.5⁴ = 0.0625. At 50% power, five of five happens 3.1% of the time: a paper of five significant studies is surprising."
      />
      <MultipleChoice
        n={8}
        question="Three of four studies are significant (alpha 5%). How low can the power be for the ratio to stay above 32 for H1?"
        options={['5%', '17%', '34%', '44%']}
        correct={1}
        explanation="At 50% power the ratio is 526; it falls to 32 at a power of 0.166 (R: uniroot)."
      />
      <MultipleChoice
        n={9}
        question="Two of three studies significant, but alpha inflated to 20% by p-hacking. What is the largest ratio for H1 over all powers?"
        options={['About 1', 'About 4.63', 'About 6.70', 'About 62.37']}
        correct={1}
        explanation="The maximum is 4.63, at a power of 2/3: weak evidence at best, where honest alpha gave 53.9 at 80% power."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        3, “Likelihoods” (
        <a
          href="https://lakens.github.io/statistical_inferences/03-likelihoods.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0, and from Lakens and Etz (2017),
        “Too true to be bad”; the figures are our own.
      </Source>
    </>
  );
}
