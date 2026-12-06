// Statistical inference: asking statistical questions, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 5. Description, prediction and explanation; loosening and tightening; three statistical philosophies;
// falsification, severe tests and risky predictions; directional tests; the crud factor; inconsistent results and
// Type S errors; verisimilitude. The chapter has no test-yourself questions, so the questions here are our own.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import { correlationPower, dbinom, qf, tCrit } from './inference';
import { directionalRatio, luckyHits, oneSampleN, typeS } from './questions';
import { Curves, Formula, MultipleChoice, Slider, Source } from './widgets';

/** Lakens's three circles: the share of possible outcomes a prediction forbids. */
const PREDICTIONS = [
  {
    label: 'Two-sided nil null test',
    forbidden: 0.002,
    text: 'Forbids only an effect of exactly zero: almost any outcome corroborates it.',
  },
  {
    label: 'One-sided test',
    forbidden: 0.5,
    text: 'Forbids zero and every effect in the other direction: half of all outcomes.',
  },
  {
    label: 'Range prediction',
    forbidden: 0.95,
    text: 'Forbids everything outside a narrow range: 95% of outcomes could prove it wrong.',
  },
];

/** A circle of possible outcomes, the forbidden share dark, with the observed outcome as a line from the centre. */
function OutcomeCircle({ forbidden, observed }: { forbidden: number; observed: number }) {
  const r = 46;
  const c = 50;
  // the allowed (white) sector runs clockwise from the top
  const angle = (1 - forbidden) * 2 * Math.PI;
  const point = (a: number) => [c + r * Math.sin(a), c - r * Math.cos(a)];
  const [ax, ay] = point(angle);
  const large = forbidden > 0.5 ? 1 : 0;
  const [ox, oy] = point(observed * 2 * Math.PI);
  return (
    <svg viewBox="0 0 100 100" width="120" height="120" role="img" aria-label="Possible outcomes">
      <circle className="forbidden" cx={c} cy={c} r={r} />
      <path
        className="allowed"
        d={`M${c},${c} L${c},${c - r} A${r},${r} 0 ${1 - large},1 ${ax.toFixed(2)},${ay.toFixed(2)} Z`}
      />
      <circle className="rim" cx={c} cy={c} r={r} />
      <line className="observed" x1={c} y1={c} x2={ox} y2={oy} />
    </svg>
  );
}

const DS = Array.from({ length: 15 }, (_, i) => 0.1 + (i * 2.9) / 14);

export function InferenceQuestions() {
  const [risk, setRisk] = useState(0);
  const [plan, setPlan] = useState({ d: 0.5, power: 0.8 });
  const [df2, setDf2] = useState(100);
  const [crud, setCrud] = useState({ r: 0.05, n: 1000 });
  const [mixed, setMixed] = useState({ k: 5, power: 0.6 });
  const [sErr, setSErr] = useState({ d: 0.1, n: 20 });

  const ratios = useMemo(
    () =>
      [0.5, 0.8, 0.95].map((power) => ({
        label: `${Math.round(power * 100)}% power`,
        x: DS,
        y: DS.map((d) => directionalRatio(d, power)),
        pattern: (power === 0.5 ? 'dot' : power === 0.8 ? 'solid' : 'dash') as
          | 'dot'
          | 'solid'
          | 'dash',
      })),
    [],
  );
  const two = oneSampleN(plan.d, plan.power, 2);
  const one = oneSampleN(plan.d, plan.power, 1);
  const hits = luckyHits();
  const crudPower = correlationPower(crud.n, crud.r);
  const allSig = dbinom(mixed.k, mixed.k, mixed.power);
  const s = typeS(sErr.d, sErr.n);
  const prediction = PREDICTIONS[risk];

  return (
    <>
      <blockquote>
        Beware of the man of one method or one instrument, either experimental or theoretical. He
        tends to become method-oriented rather than problem-oriented.
        <br />— Platt (1964), <em>Strong Inference</em>
      </blockquote>
      <p>
        Before collecting data, ask what the data are for. The <strong>information quality</strong>{' '}
        of a study (Kenett and Shmueli) is its potential to achieve an analysis goal with a given
        method and utility. A study with low information quality might not be worth doing. Shmueli
        distinguishes three goals of statistical modelling.
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <thead>
            <tr>
              <th>Goal</th>
              <th>Question</th>
              <th>Answered by</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Description</td>
              <td>
                Features of a phenomenon: how long, how many, where (Kinsey’s interviews on
                sexuality)
              </td>
              <td>
                Estimation: precision from many observations, a representative sample against
                selection bias, reliable and valid measures. Variances matter as much as means: they
                feed every sample size justification.
              </td>
            </tr>
            <tr>
              <td>Prediction</td>
              <td>Future observations (the COVID-19 risk models)</td>
              <td>
                Minimising prediction error, trading bias against variance, checked by
                cross-validation on held-out data
              </td>
            </tr>
            <tr>
              <td>Explanation</td>
              <td>Causal claims derived from theories</td>
              <td>
                Tests of statistical hypotheses, which bear on the theory only through auxiliary
                hypotheses and the ceteris paribus clause
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Meehl separates the substantive theory, the statistical hypothesis and the observations:
        statistics speaks only to the statistical hypothesis. Platt’s{' '}
        <strong>strong inference</strong> specifies alternative hypotheses, designs an experiment
        that can falsify some of them, runs it, and repeats; and asks “The Question”: what
        hypothesis does your experiment disprove? A failed prediction can always be blamed on an
        auxiliary hypothesis instead of the theory (Hempel), so these need testing too.
      </p>

      <h3>Loosening and tightening</h3>
      <p>
        Each goal has a <strong>loosening</strong> phase that creates variation (new ideas) and a{' '}
        <strong>tightening</strong> phase that selects among them (Fiedler): unstructured against
        structured interviews, fitting a model on training data against checking it on held-out
        data, exploratory experiments against hypothesis tests. Say which phase you are in;
        exploration that is reported as a test is a premature test. Clinical trials make the phases
        explicit: phase 1 (safety, small and not randomised), phase 2 (dose, boundary conditions),
        phase 3 (a large randomised trial with a prespecified analysis plan and strict error
        control), phase 4 (long-term safety and generalisability, loosening again).
      </p>

      <h3>Three statistical philosophies</h3>
      <p>Royall distinguishes three questions:</p>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <thead>
            <tr>
              <th>Question</th>
              <th>Approach</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>What do I believe, now that I have this observation?</td>
              <td>Bayesian: update a prior belief</td>
            </tr>
            <tr>
              <td>What should I do, now that I have this observation?</td>
              <td>Neyman-Pearson: decide, with error rates controlled in the long run</td>
            </tr>
            <tr>
              <td>What does this observation tell me about A versus B?</td>
              <td>Likelihood: quantify the relative evidence</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Used knowledgeably they often agree (Jeffreys found no disagreement with Fisher “in the
        actual decisions reached”), but each allows different claims: Neyman-Pearson does not
        quantify evidence, and a Bayes factor ignores how often it would mislead. Beware the{' '}
        <strong>statistician’s fallacy</strong>: declaring what researchers “really want to know”
        (Cohen’s “what is the probability that H0 is true?”) without context. Choose the approach
        that answers your question.
      </p>

      <h3>Falsification and severe tests</h3>
      <p>
        <em>Dogmatic</em> falsificationism (facts disprove theories) was criticised by Popper and
        Lakatos themselves: observations are theory-laden, and a failed prediction may be due to the
        ceteris paribus clause. Popper’s <em>methodological</em> falsificationism rejects statements
        by agreed procedures that are never certain (science as a building on piles driven into a
        swamp), which also makes probabilistic theories falsifiable by rejection rules. Lakatos’s{' '}
        <em>sophisticated</em> falsificationism judges series of theories in progressive or
        degenerating research lines: a new theory wins if it predicts novel facts, explains the old
        theory’s successes, and some of its novel predictions are corroborated.
      </p>
      <p>
        Mayo: “a claim is severely tested to the extent it has been subjected to and passed a test
        that probably would have found flaws, were they present.” HARKing (hypothesising after the
        results are known) and p-hacking give tests that could not have proven the claim wrong: bad
        evidence, no test. Preregistration lets readers see how severe a test was. Meehl’s weather
        forecasts show what risk means. As our own illustration, suppose it rains on any day with
        probability 7/30, independently, and compute the chance that each forecast comes true by
        luck:
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Forecast</th>
              <th>Chance of a lucky hit</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>It will rain some time in April</td>
              <td>{fmt(hits.someRain, 4)}</td>
            </tr>
            <tr>
              <td>It will rain on 7 of the 30 days</td>
              <td>{fmt(hits.sevenDays, 3)}</td>
            </tr>
            <tr>
              <td>It will rain on these 7 days (given 7 rainy days)</td>
              <td>1 in {Math.round(1 / hits.namedDays).toLocaleString('en')}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        The riskier the prediction, the more its success says. In each circle below, the dark part
        is the outcomes that would falsify the prediction and the line is the outcome observed; all
        three predictions are corroborated, but not equally impressively:
      </p>
      <div className="lesson-controls">
        {PREDICTIONS.map((p, i) => (
          <button
            key={p.label}
            className={i === risk ? 'btn' : 'btn ghost'}
            onClick={() => setRisk(i)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <figure className="lesson-circles">
        <OutcomeCircle forbidden={prediction.forbidden} observed={(1 - prediction.forbidden) / 2} />
        <figcaption>
          {prediction.label}:{' '}
          {prediction.forbidden < 0.01
            ? 'almost no'
            : `${Math.round(prediction.forbidden * 100)}% of`}{' '}
          outcomes forbidden. {prediction.text}
        </figcaption>
      </figure>
      <p>
        A nil null hypothesis test is a weak test; lowering alpha or narrowing the predicted range
        makes it riskier. Meehl notes that physicists test point predictions, which interval
        (equivalence or minimum effect) tests can do around any value. Still, he defended
        significance tests early in a research line, when theories predict only that rats learn{' '}
        <em>something</em>.
      </p>

      <h3>Do you really want to test a hypothesis?</h3>
      <p>
        A hypothesis test is a methodological procedure to decide, without being wrong too often,
        between two models, like a darts match between two players. It is interesting when both
        models are plausible (a match between the world champion and a beginner is not worth
        watching; nor is a test against an implausible null), and when the procedure can show who is
        better (not from 20 inches, nor blindfolded from 100 feet): error rates make it severe. If
        you do not want to make a decision, describing the data, quantifying beliefs or reporting
        likelihoods may answer your question better.
      </p>

      <h3>One-sided or two-sided?</h3>
      <p>
        A directional test needs about 80% of the sample of a non-directional one for the same power
        (Lakens’s figure, one-sample t-tests computed with pwr):
      </p>
      <Curves
        series={ratios}
        lo={0.1}
        hi={3}
        yMin={0.6}
        yMax={0.9}
        xLabel="Effect size (d)"
        yLabel="n one-sided / n two-sided"
        title="Sample size of a directional test relative to a non-directional test"
      />
      <div className="lesson-controls">
        <Slider
          label="d"
          value={plan.d}
          min={0.1}
          max={1.5}
          step={0.05}
          onChange={(v) => setPlan((p) => ({ ...p, d: v }))}
        />
        <Slider
          label="Power"
          value={plan.power}
          min={0.5}
          max={0.95}
          step={0.05}
          onChange={(v) => setPlan((p) => ({ ...p, power: v }))}
        />
      </div>
      <Formula>
        n two-sided = {fmt(two, 2)}, one-sided = {fmt(one, 2)}: ratio {fmt(one / two, 3)}
      </Formula>
      <p>
        That a smaller sample gives weaker evidence is true but mixes up two philosophies: the
        likelihoodist quantifies evidence, the frequentist controls error rates, and the error rate
        of claims is at most alpha either way. A one-sided test does not forbid describing a
        surprising effect in the other direction; it only cannot confirm the hypothesis, and a new
        hypothesis needs new data. If you want to test both directions, preregister a two-sided
        test.
      </p>
      <p>
        Directional and one-sided are not the same thing: t² = F when df1 = 1, so the critical value
        of a two-sided t-test, squared, is the critical value of the (always one-sided, never
        directional) F-test:
      </p>
      <Slider label="df2" value={df2} min={5} max={200} step={1} onChange={setDf2} />
      <Formula>
        t<sub>crit</sub>({df2}) = {fmt(tCrit(0.05, df2), 4)}, squared{' '}
        {fmt(tCrit(0.05, df2) ** 2, 4)}; F<sub>crit</sub>(1, {df2}) = {fmt(qf(0.95, 1, df2), 4)}
      </Formula>

      <h3>The crud factor</h3>
      <p>
        Meehl called refuting the nil null hypothesis as the standard way to corroborate theories
        “one of the worst things that ever happened in the history of psychology”, yet used
        significance tests himself. His worry was <strong>systematic noise</strong>, or crud: only a
        perfect experiment has a single cause, and in correlational data everything correlates a
        little with everything (men are taller, so they are asked more often to reach a high shelf,
        so they report helping strangers slightly more). With a big enough sample the nil null is
        then rejected for sure:
      </p>
      <div className="lesson-controls">
        <Slider
          label="Crud correlation r"
          value={crud.r}
          min={0.01}
          max={0.2}
          step={0.01}
          onChange={(v) => setCrud((c) => ({ ...c, r: v }))}
        />
        {[100, 1000, 10000, 100000].map((n) => (
          <button
            key={n}
            className={crud.n === n ? 'btn' : 'btn ghost'}
            onClick={() => setCrud((c) => ({ ...c, n }))}
          >
            n = {n.toLocaleString('en')}
          </button>
        ))}
      </div>
      <Formula>
        Power to reject ρ = 0 when ρ = {fmt(crud.r, 2)} with n = {crud.n.toLocaleString('en')}:{' '}
        {fmt(crudPower, 3)}
      </Formula>
      <p>
        Justify why the nil null is worth testing; if it is implausible, a minimum effect test is
        more interesting. Yet large registered replications show the nil is often hard to reject:
        ego depletion d = 0.04 [−0.07, 0.15] in 2141 people, facial feedback 0.03 [−0.11, 0.16]
        scale units in 1894. Others find tiny effects that may be crud, such as a 1.06 ms [0.34,
        1.78] SNARC effect, “too small for any neurally or psychologically plausible mechanism”: the
        answer is a smallest effect size of interest.
      </p>

      <h3>Inconsistent results</h3>
      <p>
        Popper saw agreement on basic statements as essential to science; Kuhn saw paradigms as
        incommensurable; Laudan separates factual, methodological and axiological (aims)
        disagreement. Many factual inconsistencies are expected. With modest power, mixed results
        are the norm:
      </p>
      <div className="lesson-controls">
        <Slider
          label="Studies"
          value={mixed.k}
          min={2}
          max={10}
          step={1}
          onChange={(v) => setMixed((m) => ({ ...m, k: v }))}
        />
        <Slider
          label="Power"
          value={mixed.power}
          min={0.3}
          max={0.95}
          step={0.05}
          onChange={(v) => setMixed((m) => ({ ...m, power: v }))}
        />
      </div>
      <Formula>
        P(all {mixed.k} significant) = {fmt(allSig, 3)}; P(at least one not significant) ={' '}
        {fmt(1 - allSig, 3)}
      </Formula>
      <p>
        Under H0 a two-sided test at 5% gives 2.5% significant results in each direction, so
        significant findings both ways are no contradiction. Even with a true effect, a significant
        result can point the wrong way: an error of the third kind, or <strong>Type S</strong> error
        (Gelman and Carlin), common with tiny effects and small samples, and exactly the
        counter-intuitive finding that makes headlines:
      </p>
      <div className="lesson-controls">
        <Slider
          label="True d"
          value={sErr.d}
          min={0.05}
          max={0.8}
          step={0.05}
          onChange={(v) => setSErr((e) => ({ ...e, d: v }))}
        />
        <Slider
          label="n per group"
          value={sErr.n}
          min={5}
          max={200}
          step={5}
          onChange={(v) => setSErr((e) => ({ ...e, n: v }))}
        />
      </div>
      <Formula>
        Power {fmt(s.power, 3)}; of the significant results, {fmt(100 * s.typeS, 1)}% are in the
        wrong direction
      </Formula>
      <p>
        Publication bias makes it easy to find a study for any viewpoint, so search actively for
        studies that contradict yours and judge the whole literature. When two claims both have
        unbiased support, both are probably true only under some conditions: a{' '}
        <strong>moderator</strong> Z changes the effect of X on Y (McGuire’s perspectivism: in
        psychology, “it depends”). Hidden moderators are easy to invoke and hard to test, like
        Galileo’s Babylonians who cooked eggs by whirling them in slings, so “being Babylonian is
        the cause”. Adversarial collaborations, built on low error rates and no bias, can settle
        such disputes.
      </p>

      <h3>Verisimilitude</h3>
      <p>
        Scientific realism holds that theories making successful novel predictions are at least
        partly true (the no-miracles argument); Laudan’s pessimistic meta-induction and van
        Fraassen’s constructive empiricism disagree. <strong>Verisimilitude</strong>,
        truth-likeness, grows with true predictions and shrinks with false ones; it is about how
        close a theory is to the truth, not how much we believe it. With the Stroop task, a simple
        theory predicts slower incongruent responses when naming colours and when reading words
        (world 1); a salience theory predicts them only when naming colours (world 2):
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>World</th>
              <th>Colour naming</th>
              <th>Word reading</th>
              <th>Predicted by</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>Slower</td>
              <td>Slower</td>
              <td>Automatic processing</td>
            </tr>
            <tr>
              <td>2</td>
              <td>Slower</td>
              <td>Not slower</td>
              <td>Salience</td>
            </tr>
            <tr>
              <td>3</td>
              <td>Not slower</td>
              <td>Slower</td>
              <td>Neither</td>
            </tr>
            <tr>
              <td>4</td>
              <td>Not slower</td>
              <td>Not slower</td>
              <td>Neither</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>Test yourself</h3>
      <p>
        The chapter has no test-yourself section; these questions are our own, written from its
        text.
      </p>
      <MultipleChoice
        n={1}
        question="A study estimates how many hours a week students spend on paid work. Which goal is this?"
        options={['Description', 'Prediction', 'Explanation']}
        correct={0}
        explanation="It asks about a feature (how many) of a phenomenon, answered by estimation."
      />
      <MultipleChoice
        n={2}
        question="Which practice belongs to a tightening phase?"
        options={[
          'An unstructured interview',
          'Fitting a prediction model to a training set',
          'Evaluating the prediction error on a held-out data set',
          'An exploratory experiment to generate hypotheses',
        ]}
        correct={2}
        explanation="Tightening selects among the variants that loosening produced."
      />
      <MultipleChoice
        n={3}
        question="“What should I do, now that I have this observation?” matches which approach?"
        options={['Bayesian statistics', 'Neyman-Pearson statistics', 'Likelihood approaches']}
        correct={1}
        explanation="Decisions about how to act, with long-run error control."
      />
      <MultipleChoice
        n={4}
        question="Why is HARKing a problem, even if the hypothesis is correct?"
        options={[
          'The hypothesis is certainly false',
          'The test could not have proven the claim wrong, so it is not severe',
          'It lowers the power of the test',
          'It changes the effect size',
        ]}
        correct={1}
        explanation="Bad evidence, no test (Mayo)."
      />
      <MultipleChoice
        n={5}
        question="Which prediction is the riskiest?"
        options={[
          'The difference between two groups on a 1 to 7 scale lies between −6 and 6',
          'The difference is not zero',
          'The difference is positive',
          'The difference lies between 0.4 and 0.6 scale points',
        ]}
        correct={3}
        explanation="It forbids the most outcomes; the first forbids none and cannot be falsified."
      />
      <MultipleChoice
        n={6}
        question="Why can you not halve the p-value of an F-test with df1 = 1 to make it directional?"
        options={[
          'F = t², so the F-test already counts both directions in its one upper tail',
          'The F-test has lower power',
          'F-tests are only for more than two groups',
        ]}
        correct={0}
        explanation={`For df2 = 100, F_crit = ${fmt(qf(0.95, 1, 100), 3)} = ${fmt(tCrit(0.05, 100), 3)}²; compare two groups with a one-sided t-test instead.`}
      />
      <MultipleChoice
        n={7}
        question="In a huge correlational data set the nil null hypothesis is rejected. Why may this be uninteresting?"
        options={[
          'Because of the crud factor: tiny real correlations make rejection almost certain',
          'Because large samples inflate the Type 1 error rate',
          'Because correlations cannot be tested',
        ]}
        correct={0}
        explanation={`With r = 0.05 and n = 10,000, power is ${fmt(correlationPower(10000, 0.05), 3)}. The Type 1 error rate stays at alpha.`}
      />
      <MultipleChoice
        n={8}
        question="Five studies at 60% power: what should you expect?"
        options={[
          'All five significant',
          'Most likely at least one non-significant study, so mixed results are no sign of a false claim',
          'Exactly three significant studies',
        ]}
        correct={1}
        explanation={`P(all five significant) = 0.6⁵ = ${fmt(0.6 ** 5, 3)}.`}
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        5, “Asking statistical questions” (
        <a
          href="https://lakens.github.io/statistical_inferences/05-questions.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the calculations (checked
        against pwr and R) and the questions are our own.
      </Source>
    </>
  );
}
