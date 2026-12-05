// Statistical inference, lesson 4: Bayesian statistics, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 4. Prior odds times the Bayes factor, beta priors of a coin updated by data (the four buyers of the street
// merchant's coin), the Savage–Dickey density ratio, the misconceptions about Bayes factors, and credible intervals.

import { useState } from 'react';
import { fmt } from '../format';
import { betaUpdate, dbeta, posteriorProbability } from './inference';
import { showRatio, sig } from './inference3';
import { Curves, Formula, MultipleChoice, Slider, Source } from './widgets';

const PRIORS = [
  { label: 'Newborn', a: 1, b: 1, n: 20, x: 10 },
  { label: 'True believer', a: 1, b: 0.5, n: 20, x: 10 },
  { label: 'Slight skeptic', a: 4, b: 4, n: 20, x: 10 },
  { label: 'Extreme skeptic', a: 100, b: 100, n: 20, x: 10 },
  { label: 'Extreme skeptic, 90 of 100', a: 100, b: 100, n: 100, x: 90 },
];

const PRIOR_PROBABILITIES = [0.001, 0.1, 0.5, 0.9];
const BAYES_FACTORS = [1 / 10, 1 / 3, 1, 3, 10, 14, 100];

/** Jeffreys's (1939) labels for a Bayes factor, either way round. */
export function jeffreys(bf: number): string {
  const r = bf >= 1 ? bf : 1 / bf;
  if (r >= 10) return 'strong';
  if (r >= 3) return 'substantial';
  return 'not worth more than a bare mention';
}

const grid = Array.from({ length: 801 }, (_, i) => i / 800);

export function Inference4() {
  const [prior, setPrior] = useState({ a: 1, b: 1 });
  const [data, setData] = useState({ n: 20, x: 10 });
  const [p0, setP0] = useState(0.5);
  const [priorH1, setPriorH1] = useState(0.5);
  const [bf10, setBf10] = useState(3);

  const { a, b } = prior;
  const { n, x } = data;
  const post = betaUpdate(a, b, n, x, p0);
  const priorY = grid.map((p) => dbeta(p, a, b));
  const likY = grid.map((p) => dbeta(p, x + 1, n - x + 1));
  const postY = grid.map((p) => dbeta(p, post.a, post.b));
  const finiteMax = (ys: number[]) => Math.max(...ys.filter(Number.isFinite));
  const cap = Math.max(finiteMax(postY), finiteMax(likY));
  const atPrior = dbeta(p0, a, b);
  const atPost = dbeta(p0, post.a, post.b);
  const preset = PRIORS.find((p) => p.a === a && p.b === b && p.n === n && p.x === x);

  return (
    <>
      <p>
        Lucy says she found a country called Narnia at the back of a wardrobe; Edmund says she is
        pretending. Long-run frequencies do not help with a unique question like this. The Professor
        in C. S. Lewis’s story reasons instead from what Peter and Susan already believe (Lucy has
        always been the truthful one) and from what they now hear. Quantifying how plausible each
        hypothesis is, and updating that in the light of data, is Bayesian inference. A researcher
        too usually starts with some belief in a hypothesis; Bayes’ rule says how data should change
        it:
      </p>
      <Formula>
        P(H1 | D) / P(H0 | D) = P(D | H1) / P(D | H0) × P(H1) / P(H0)
        <br />
        posterior odds = Bayes factor × prior odds
      </Formula>
      <p>
        The Bayes factor is a ratio of <em>marginal likelihoods</em>: the likelihood of the data
        averaged over each model’s parameter values, weighted by their prior probability. A model
        whose parameter is X with prior probability 0.4 or Y with 0.6, with likelihoods P(D | X) =
        0.02 and P(D | Y) = 0.08, has marginal likelihood 0.4 × 0.02 + 0.6 × 0.08 = 0.056. Where the
        likelihood ratio of lesson 3 compares two points, a Bayes factor compares two models that
        may each spread their bets. BF₁₀ is the factor for H1 over H0, and BF₀₁ = 1 / BF₁₀.
      </p>

      <h3>A prior for a coin</h3>
      <p>
        A street merchant sells a coin that, he says, almost always lands heads. A belief about the
        coin’s probability of heads p is a distribution over 0 to 1, usually a beta distribution
        with two shapes, α and β (no relation to the error rates; statisticians ran out of letters).
        The newborn, who has no idea, has Beta(1, 1): every p equally likely. The true believer, who
        trusts the merchant, has Beta(1, ½), piled up at heads. The slight skeptic, Beta(4, 4),
        expects a fair coin but allows a wide range; the extreme skeptic, Beta(100, 100), is sure it
        lies between 0.4 and 0.6. All four buy the coin and get 10 heads in 20 flips.
      </p>
      <p>
        The beta prior has a convenient property: with x heads in n flips the posterior is again a
        beta, Beta(α + x, β + n − x). The prior counts as α − 1 heads and β − 1 tails seen before.
        The newborn’s posterior is Beta(11, 11), the shape of the likelihood itself: with a uniform
        prior the posterior is the likelihood.
      </p>
      <div className="lesson-controls" role="group" aria-label="Priors">
        <span>Who:</span>
        {PRIORS.map((p) => (
          <button
            key={p.label}
            className={preset === p ? 'btn' : 'btn ghost'}
            aria-pressed={preset === p}
            onClick={() => {
              setPrior({ a: p.a, b: p.b });
              setData({ n: p.n, x: p.x });
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="lesson-controls">
        <Slider
          label="Prior α"
          value={a}
          min={0.5}
          max={200}
          step={0.5}
          digits={1}
          onChange={(v) => setPrior((q) => ({ ...q, a: v }))}
        />
        <Slider
          label="Prior β"
          value={b}
          min={0.5}
          max={200}
          step={0.5}
          digits={1}
          onChange={(v) => setPrior((q) => ({ ...q, b: v }))}
        />
        <Slider
          label="Flips (n)"
          value={n}
          min={1}
          max={200}
          step={1}
          digits={0}
          onChange={(v) => setData((d) => ({ n: v, x: Math.min(d.x, v) }))}
        />
        <Slider
          label="Heads (x)"
          value={x}
          min={0}
          max={n}
          step={1}
          digits={0}
          onChange={(v) => setData((d) => ({ ...d, x: v }))}
        />
        <Slider
          label="Hypothesis: p ="
          value={p0}
          min={0.01}
          max={0.99}
          step={0.005}
          digits={3}
          onChange={setP0}
        />
      </div>
      <Curves
        series={[
          {
            label: `posterior Beta(${fmt(post.a, 1)}, ${fmt(post.b, 1)})`,
            x: grid,
            y: postY,
          },
          { label: 'likelihood', x: grid, y: likY, pattern: 'dash' },
          { label: `prior Beta(${fmt(a, 1)}, ${fmt(b, 1)})`, x: grid, y: priorY, pattern: 'dot' },
        ]}
        markers={[
          { x: p0, y: atPrior, label: `prior ${sig(atPrior)}` },
          { x: p0, y: atPost, label: `posterior ${sig(atPost)}` },
        ]}
        lo={0}
        hi={1}
        yCap={cap}
        xLabel="p (probability of heads)"
        yLabel="density"
        title={`Posterior mean ${fmt(post.mean, 3)}, 95% credible interval [${fmt(post.lower, 3)}, ${fmt(post.upper, 3)}]`}
      />
      <Formula>
        posterior / prior at p = {fmt(p0, 3)}: {sig(atPost)} / {sig(atPrior)} ={' '}
        {showRatio(post.bf01)} (BF₀₁; BF₁₀ = {showRatio(1 / post.bf01)}, {jeffreys(post.bf01)})
      </Formula>
      <p>
        Where the posterior is above the prior, belief in that value of p has grown; where it is
        below, it has shrunk. The ratio of the two at one point is a Bayes factor, the Savage–Dickey
        density ratio: of the point hypothesis p = 0.5 against the model the prior describes. For
        the newborn the data make p = 0.5 3.70 times as credible as before. (Lakens writes this
        ratio as BF₁₀; as a factor for H0, p = 0.5, over the newborn’s H1 it is BF₀₁, the convention
        used here.) The believer, who thought a fair coin unlikely, updates more: 5.14. The extreme
        skeptic hardly updates at all, 1.05: the data agree with what they already believed. And
        when the extreme skeptic sees 90 heads in 100, belief in a fair coin all but vanishes (BF₁₀
        above 41,000), yet their posterior mean is 0.63, where the newborn’s would be 0.89: a strong
        prior takes a lot of data to move.
      </p>
      <p>
        Jeffreys (1939) called a Bayes factor between 1 and 3 “not worth more than a bare mention”,
        above 3 “substantial” and above 10 “strong” (and the same below 1/3 and 1/10). These labels
        describe how much belief changes, not how much one ends up believing.
      </p>

      <h3>Five misunderstandings</h3>
      <p>
        Bayes factors are often offered as the cure for misunderstood p-values; yet in one review
        92% of articles using them showed at least one misconception (Wong et al. 2022; Tendeiro et
        al. 2024).
      </p>
      <p>
        <strong>1. A Bayes factor is not the posterior odds.</strong> It says how much to update,
        not what to end up believing. Only with prior odds of 1 are the two the same. Try it:
      </p>
      <div className="lesson-controls" role="group" aria-label="Prior probability of H1">
        <span>Prior P(H1):</span>
        {PRIOR_PROBABILITIES.map((p) => (
          <button
            key={p}
            className={p === priorH1 ? 'btn' : 'btn ghost'}
            aria-pressed={p === priorH1}
            onClick={() => setPriorH1(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="lesson-controls" role="group" aria-label="Bayes factor">
        <span>BF₁₀:</span>
        {BAYES_FACTORS.map((f) => (
          <button
            key={f}
            className={f === bf10 ? 'btn' : 'btn ghost'}
            aria-pressed={f === bf10}
            onClick={() => setBf10(f)}
          >
            {f < 1 ? `1/${Math.round(1 / f)}` : f}
          </button>
        ))}
      </div>
      <Formula>posterior P(H1 | D) = {fmt(100 * posteriorProbability(priorH1, bf10), 1)}%</Formula>
      <p>
        Someone who gives telepathy a 1 in 1000 chance and reads a study with BF₁₀ = 14 should now
        give it 1.4%: more than before, still very unlikely. A BF of 10 does not mean H1 is now more
        likely than H0; with prior P(H1) = 0.1 it is about a coin toss (53%).
      </p>
      <p>
        <strong>2. A Bayes factor is relative evidence.</strong> As with likelihood ratios, it
        compares two models, and both may be wrong. A Bayes factor favouring H0 does not show there
        is no effect, only that the data fit H0 better than this H1; with another H1 the answer can
        flip. Wagenmakers et al. (2011) found Bem’s precognition studies mostly anecdotal or
        favouring H0; Bem, Utts and Johnson (2011), with an H1 expecting small effects, found them
        convincing.
      </p>
      <p>
        <strong>3. Specify the models.</strong> The null is often a point, but the alternative is
        one of countless possible priors, and the Bayes factor depends on it. Defaults answer a
        question nobody asked unless they fit the study; a third of Bayesian psychology papers did
        not say which priors they used (van de Schoot et al. 2017). Report and justify the priors.
      </p>
      <p>
        <strong>4. Claims still need error control.</strong> Updating beliefs is unaffected by
        optional stopping (Rouder 2014). But a claim (“there is an effect”, made when BF &gt; 10)
        can be wrong, and how often depends on the prior, the threshold and the stopping rule. With
        the usual priors and a threshold of 3, the Type 1 error rate is somewhat lower than a
        t-test’s, the Type 2 error rate considerably higher (Kelter 2021).
      </p>
      <p>
        <strong>5. A Bayes factor is not an effect size.</strong> The same factor can come with
        large or small effects, depending on the models. Report effect sizes separately (lesson 5).
      </p>

      <h3>Bayesian estimation</h3>
      <p>
        The posterior also estimates p. The posterior mean of Beta(α, β) is α / (α + β), and a 95%
        credible interval runs from its 2.5% to its 97.5% quantile: given this prior and these data,
        p lies inside with 95% probability. A confidence interval makes no such claim about one
        interval (lesson 6). For the newborn and 10 of 20 heads: mean 0.5, interval [0.298, 0.702],
        as R’s <code>binom::binom.bayes</code> gives. With a uniform prior the posterior has the
        shape of the likelihood, so the credible interval is close to a confidence interval (the
        exact binomial one is [0.272, 0.728]), though the two answer different questions. With an
        informed prior they differ more: the posterior is pulled towards the prior. A credible
        interval is always a correct summary of your beliefs, but only as good as the prior.
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="The true believer’s prior is Beta(1, ½). After 10 heads in 20 flips, what is the posterior?"
        options={['Beta(10, 10)', 'Beta(11, 10.5)', 'Beta(10, 20)', 'Beta(11, 20.5)']}
        correct={1}
        explanation="α + x = 1 + 10 and β + n − x = 0.5 + 10."
      />
      <MultipleChoice
        n={2}
        question="The extreme skeptic’s prior is Beta(100, 100). After 50 heads in 100 flips, what is the posterior?"
        options={['Beta(50, 50)', 'Beta(51, 51)', 'Beta(150, 150)', 'Beta(11, 20.5)']}
        correct={2}
        explanation="100 + 50 and 100 + 50."
      />
      <MultipleChoice
        n={3}
        question="The newborn, 10 heads in 20 flips. Set the hypothesis to p = 0.675. What happened to the belief that the coin lands heads 67.5% of the time?"
        options={['It decreased', 'It stayed about the same', 'It increased a lot']}
        correct={1}
        explanation="Posterior and prior cross there: the ratio is 1.002."
      />
      <MultipleChoice
        n={4}
        question="The extreme skeptic, 10 heads in 20 flips, p = 0.5. Compared with the newborn’s 3.70, which is true?"
        options={[
          'Belief in p = 0.5 increased for the skeptic, but less than for the newborn',
          'Belief in p = 0.5 increased exactly as much as for the newborn',
          'Belief in p = 0.5 increased much more than for the newborn',
          'Belief in p = 0.5 decreased for the skeptic',
        ]}
        correct={0}
        explanation="1.05: the skeptic already believed in a fair coin, so the data change little."
      />
      <MultipleChoice
        n={5}
        question="18 heads in 20 flips with the newborn’s uniform prior (mean 0.5). The observed proportion is 0.9. Which is true?"
        options={[
          'The posterior mean is lower than 0.9: combining prior and data pulls it towards the prior’s mean',
          'The posterior mean is higher than 0.9: combining prior and data pulls it towards the prior’s mean',
          'The posterior mean is lower than 0.9: combining prior and data pushes it away from the prior’s mean',
          'The posterior mean is higher than 0.9: combining prior and data pushes it away from the prior’s mean',
        ]}
        correct={0}
        explanation="19 / 22 = 0.864. The uniform prior counts as one head and one tail seen before."
      />
      <MultipleChoice
        n={6}
        question="Born with a uniform prior, you have seen the sun rise every day for 30 years (10,950 days). What is your posterior mean for the probability it rises tomorrow?"
        options={['Exactly 1', '0.99991', '0.95', '0.5']}
        correct={1}
        explanation="Laplace’s rule of succession: (10,950 + 1) / (10,950 + 2) = 0.99991. The frequentist estimate, 10,950 / 10,950, is exactly 1."
      />
      <MultipleChoice
        n={7}
        question="A study reports BF₁₀ = 8. Which statement is right?"
        options={[
          'The alternative hypothesis is now more likely than the null',
          'The alternative hypothesis is 8 times as likely as the null',
          'Whatever one believed before, the odds for H1 over H0 should be multiplied by 8',
          'The effect is large',
        ]}
        correct={2}
        explanation="A Bayes factor is an update, not a posterior (misunderstanding 1), and not an effect size (5)."
      />
      <MultipleChoice
        n={8}
        question="“The Bayes factor of 0.2 showed there was no effect.” What is wrong?"
        options={[
          'Nothing: 0.2 is below 1/3',
          'A Bayes factor is relative evidence: the data fit H0 five times better than this H1, and a small effect is still possible',
          'Bayes factors cannot support the null hypothesis',
          '0.2 is only anecdotal evidence',
        ]}
        correct={1}
        explanation="Misunderstanding 2. With another alternative the factor changes; an equivalence test (lesson 8) addresses “no effect worth caring about” directly."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        4, “Bayesian statistics” (
        <a
          href="https://lakens.github.io/statistical_inferences/04-bayes.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the figures are our own.
      </Source>
    </>
  );
}
