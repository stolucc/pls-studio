// Statistical inference, lesson 12: preregistration and transparency, after Lakens (2022), Improving Your Statistical
// Inferences, chapter 13. Bem's flexible analysis, Bakan's after-the-fact one-sided test, registries and Registered
// Reports, the value of preregistration (severity), JARS, deviations, machine-readable hypotheses, and Lakens's worked
// preregistration of Brad Pitt's against Edward Norton's films. The chapter's assignment is a write-up, so the
// multiple-choice questions here are our own.

import { useState } from 'react';
import { fmt } from '../format';
import { tostPowerUnequal } from './inference';
import { evaluateEquivalence, flexibleOneSided, sensitivityUnequal } from './prereg';
import { Formula, MultipleChoice, Slider, Source } from './widgets';

const JARS_ITEMS: [string, string][] = [
  ['Randomisation', 'The unit of randomisation and how the assignment sequence was generated'],
  ['Inclusion and exclusion', 'Criteria, including demographic restrictions'],
  ['Selecting participants', 'Sampling method, and the share approached who took part'],
  [
    'Sample size, power and precision',
    'Intended n, the power analysis or precision goal, interim analyses and stopping rules',
  ],
  [
    'Data diagnostics',
    'Post-collection exclusions, missing data and imputation, outliers, distributions, transformations',
  ],
  [
    'Analytic strategy',
    'For primary, secondary and exploratory hypotheses, with protection against experiment-wise error',
  ],
];

const DEVIATIONS = [
  'Unforeseen events',
  'Errors in the preregistration',
  'Missing information',
  'Violations of untested assumptions',
  'Falsification of auxiliary hypotheses',
];

// Lakens's films: 62 with Brad Pitt, 39 with Edward Norton (IMDB, March 2023), SD of ratings 0.9, bounds ±0.5
const PITT = 62;
const NORTON = 39;

export function Inference12() {
  const [tests, setTests] = useState(5);
  const [plan, setPlan] = useState({ alpha: 0.15, delta: 0.1 });
  const [result, setResult] = useState({ tost: 0.02, nhst: 0.6 });

  const bonferroni = 0.05 / tests;
  const flexible = flexibleOneSided();
  const sensitivity = sensitivityUnequal(PITT, NORTON, 0.5, plan.alpha);
  const power = tostPowerUnequal(PITT, NORTON, plan.delta, 0.9, -0.5, 0.5, plan.alpha);
  const evaluation = evaluateEquivalence(result.tost, result.nhst, plan.alpha);

  return (
    <>
      <p>
        People have always presented data selectively. In 2011 Daryl Bem published nine studies
        claiming that people can feel the future. In one, participants guessed behind which of two
        curtains a picture would appear, before the computer had even decided. He reported five
        tests against chance (erotic, neutral, negative, positive and romantic pictures), and the
        main claim rested on the erotic pictures, p = .013. With a Bonferroni correction for five
        tests that is not significant:
      </p>
      <Slider label="Tests reported" value={tests} min={1} max={10} step={1} onChange={setTests} />
      <Formula>
        α = 0.05 / {tests} = {fmt(bonferroni, 4)}: p = .013 is{' '}
        {0.013 < bonferroni ? 'significant' : 'not significant'}
      </Formula>
      <p>
        Did Bem predict an effect for erotic pictures only, before seeing the data? Without a record
        of the plan, readers cannot tell cooking (making many observations and selecting the
        significant one) and HARKing (hypothesising after the results are known) from a real
        prediction.
      </p>

      <h3>Preregistering the analysis plan</h3>
      <p>
        Bakan (1966) described a researcher who chooses a one-sided test only after a two-sided test
        gives p between .05 and .10, and reports p = .08 as .04, one-sided. He asked whether there
        should be “some central registry in which one registers one’s decision” before collecting
        data, or a letter to oneself with a postmark.
      </p>
      <Formula>
        Claims under H0: direction chosen after seeing the data {fmt(flexible.anyDirection, 3)};
        only in the predicted direction {fmt(flexible.predicted, 3)} (planned: 0.050)
      </Formula>
      <p>
        De Groot asked researchers to work out the design “on paper to the fullest possible extent”,
        with the confirmation criteria, tests and significance level, each with its rationale.
        Online registries now time-stamp a study’s design, sample plan and analysis plan; OpenSafely
        logs every analysis run. A hypothesis cannot be <em>tested</em> on the data that suggested
        it: when exploring you can perform a hypothesis test, but you cannot test a hypothesis.
      </p>
      <p>
        Medical journals (ICMJE) require trials to be registered before the first patient is
        enrolled. After ClinicalTrials.gov required primary outcomes to be registered, Kaplan and
        Irvin found that significant results in large trials of cardiovascular drugs and supplements
        fell from 17 of 30 ({fmt((100 * 17) / 30, 0)}%) to 2 of 25 (8%). Correlation is not
        causation, but which cure would you pick? <strong>Registered Reports</strong> go a step
        further: journals review the introduction, method and analysis plan, and accept the paper
        before the results exist. Reviewers can then still improve the study.
      </p>

      <h3>The value of preregistration</h3>
      <p>
        A preregistration is a time-stamped plan that lets others judge how{' '}
        <strong>severely</strong> a prediction was tested: how likely it was to be proven wrong if
        wrong (and right if right). Bem’s choice to focus on erotic pictures was justified only by
        its p-value; equally, someone who wants a non-significant result can lower the power.
        Preregistration does not make a study better; it makes severity visible, and adds value for
        those who trust severe tests. It adds nothing when theory allows only one rational analysis,
        which is rare. Deviations can even make a test more severe (an unforeseen drunk participant,
        a forgotten plan for non-normal data), as long as they are reported and justified. Use it as
        a tool for a goal, not a norm; outside severe tests, transparency (data, materials, lab
        notebooks) is what helps. Researchers also report that preregistering improved their design
        and analysis, as Bakan advised in 1967: write the paper, tables and discussions before
        collecting any data.
      </p>

      <h3>How to preregister: JARS</h3>
      <p>
        Templates (AsPredicted, van ’t Veer and Giner-Sorolla) and Wicherts and colleagues’
        checklist are a start; the APA’s Journal Article Reporting Standards (JARS) raise the bar.
        For an experiment with random assignment, these items matter most:
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-compare">
          <thead>
            <tr>
              <th>Item</th>
              <th>Specify</th>
            </tr>
          </thead>
          <tbody>
            {JARS_ITEMS.map(([item, text]) => (
              <tr key={item}>
                <td>{item}</td>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        A stated sample size rules out optional stopping; justify it (Lakens’s Shiny app walks
        through population, effects of interest, inferential goal and informational value). Lakens
        distinguishes a <strong>primary</strong> hypothesis (both error rates as low as affordable),{' '}
        <strong>secondary</strong> hypotheses (Type 1 error controlled, Type 2 not, so a
        non-significant result is uninformative), and <strong>exploratory results</strong> (thought
        of during analysis, not severely tested, reported with their uncontrolled error rates).
      </p>

      <h3>Deviating from a preregistration</h3>
      <p>
        Most studies deviate: a different sample size, unplanned exclusions, another test, errors in
        data collection. A test aims at claims that are both severely tested (a property of the
        test) and valid (the approximate truth of the inference); a deviation may lower severity to
        gain validity, and a deviating preregistered test is usually still more severe than a test
        never preregistered. Lakens (2024) lists five reasons to deviate:
      </p>
      <ol>
        {DEVIATIONS.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ol>
      <p>
        For each deviation, say when, where and why, and evaluate its effect on severity (and
        validity).
      </p>

      <h3>A formalised analytic strategy</h3>
      <p>
        A prediction exists at a <em>conceptual</em> level, an <em>operationalised</em> level and a{' '}
        <em>statistical</em> level; preregister the statistical level and link it to the other two.
        Words leave the alpha level and the test (Student or Welch) open, and p &gt; .05 does not
        falsify anything: an equivalence test can. Make the hypothesis machine readable: a{' '}
        <em>hypothesis</em> is tested by an <em>analysis</em> of <em>data</em> giving{' '}
        <em>results</em>, compared with <em>criteria</em> in an <em>evaluation</em>. Best of all,
        preregister analysis code run on simulated data, and say how the results will be evaluated,
        including what happens when only one of two predicted effects appears.
      </p>

      <h3>Lakens’s preregistration: Brad Pitt against Edward Norton</h3>
      <p>
        Conceptually, both are great actors, so their films are equally good; operationally, their
        films get the same average IMDB rating. All {PITT} and {NORTON} films are available, so the
        sample is fixed and the alpha level is chosen to balance the errors. The smallest effect of
        interest is half a point on the 10-point scale, the SD of ratings about 0.9 (pilot data).
        Lakens chooses alpha = .15 and an equivalence test (Welch, bounds ±0.5):
      </p>
      <div className="lesson-controls">
        <Slider
          label="Alpha"
          value={plan.alpha}
          min={0.01}
          max={0.3}
          step={0.01}
          onChange={(v) => setPlan((p) => ({ ...p, alpha: v }))}
        />
        <Slider
          label="True difference"
          value={plan.delta}
          min={0}
          max={0.4}
          step={0.05}
          onChange={(v) => setPlan((p) => ({ ...p, delta: v }))}
        />
      </div>
      <Formula>
        Detectable with 50% power (G*Power sensitivity): d = {fmt(sensitivity.d, 4)}, δ ={' '}
        {fmt(sensitivity.ncp, 4)}, t<sub>crit</sub> = {fmt(sensitivity.tCrit, 4)}
      </Formula>
      <Formula>
        Equivalence-test power {fmt(100 * power, 1)}%; combined error (1 − power) + α ={' '}
        {fmt(100 * (1 - power + plan.alpha), 1)}%
      </Formula>
      <p>
        At alpha = .15 the minimal detectable effect is d = 0.295, and the power is 91% for no
        difference and 86% for a difference of 0.1. At alpha = .05 power for 0.1 would be 64%, a
        combined error of 36 + 5 = 41% against 14 + 15 = 29% (all reproduced here with TOSTER’s
        power_t_TOST). The evaluation rule completes the plan:
      </p>
      <div className="lesson-controls">
        <Slider
          label="Equivalence test p"
          value={result.tost}
          min={0.001}
          max={0.5}
          step={0.001}
          onChange={(v) => setResult((r) => ({ ...r, tost: v }))}
        />
        <Slider
          label="Null hypothesis test p"
          value={result.nhst}
          min={0.001}
          max={1}
          step={0.001}
          onChange={(v) => setResult((r) => ({ ...r, nhst: v }))}
        />
      </div>
      <Formula>
        At α = {fmt(plan.alpha, 2)}: the prediction is {evaluation}
      </Formula>
      <p>
        Corroborated when the equivalence test is significant (the{' '}
        {fmt(100 * (1 - 2 * plan.alpha), 0)}% interval lies within ±0.5) and the null hypothesis
        test is not; falsified when the null hypothesis test is significant, even if the equivalence
        test is too (an effect too small to matter still contradicts “equally good”); inconclusive
        otherwise.
      </p>
      <p>
        Note: Lakens’s formal rule reads “TOST p &lt; 0.015 &amp; NHST p &gt; 0.015 … falsified if
        NHST p &lt; 0.015”, but the sentence before it, and the plan, use alpha = .15; 0.015 is a
        slip for 0.15.
      </p>
      <p>
        If you cannot make these choices, you may not be ready to preregister a test: early in a
        research line experiments feed theory building (“experimentation is the continuation of
        theory construction by other means”, van Fraassen), auxiliary hypotheses need testing, and
        describing or exploring without testing is fine. Register only real studies: AsPredicted
        (short, academic e-mail), the OSF (public after four years) and PsychArchives (manual checks
        of files and metadata) archive them for good.
      </p>

      <h3>Test yourself</h3>
      <p>
        Lakens’s assignment is to write a preregistration: (1) the hypothesis at a conceptual level,
        saying whether the data exist and whether you know them; (2) at an operationalised level,
        with every variable; (3) a sample size justification; (4) the statistical level, with
        analysis code, criteria and evaluation. The questions below are our own.
      </p>
      <MultipleChoice
        n={1}
        question="What is the primary goal of preregistration?"
        options={[
          'To make a study better',
          'To let others evaluate how severely a prediction was tested',
          'To guarantee a significant result',
          'To replace peer review',
        ]}
        correct={1}
        explanation="It makes visible whether choices could have been influenced by the data."
      />
      <MultipleChoice
        n={2}
        question="A researcher decides on a one-sided test after seeing a two-sided p of .08, in whichever direction the data went. The Type 1 error rate of this procedure is…"
        options={['0.05', '0.075', '0.10', '0.025']}
        correct={2}
        explanation="Every two-sided p below .10 becomes a claim. If only the predicted direction could be reported it would be .075."
      />
      <MultipleChoice
        n={3}
        question="For which hypotheses is the Type 1 error rate controlled but not the Type 2 error rate?"
        options={['Primary', 'Secondary', 'Exploratory results']}
        correct={1}
        explanation="A non-significant secondary result is not informative; exploratory results control neither."
      />
      <MultipleChoice
        n={4}
        question="After data collection you find that some participants were too drunk to do the task, and you exclude them, which the preregistration did not foresee. Which is true?"
        options={[
          'The study can no longer be called preregistered',
          'Report and justify the deviation; it may even make the test more severe or more valid',
          'Keep them in, as the plan must never change',
          'Do not mention it, as it is a minor change',
        ]}
        correct={1}
        explanation="Deviations are common; transparency lets readers judge their effect."
      />
      <MultipleChoice
        n={5}
        question="Which preregistration is most clearly specified?"
        options={[
          '“Group A will score higher than group B”',
          '“We will test the difference with a t-test”',
          'Analysis code run on simulated data, with alpha, test, and how results corroborate or falsify the prediction',
          '“We expect a significant effect”',
        ]}
        correct={2}
        explanation="Machine-readable: no room for flexibility."
      />
      <MultipleChoice
        n={6}
        question="In the Pitt and Norton study, both the equivalence test and the null hypothesis test are significant at .15. The prediction is…"
        options={['corroborated', 'falsified', 'inconclusive']}
        correct={1}
        explanation={`There is a difference, too small to matter, but the prediction was that the films are equally good: ${evaluateEquivalence(0.01, 0.1, 0.15)}.`}
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        13, “Preregistration and transparency” (
        <a
          href="https://lakens.github.io/statistical_inferences/13-prereg.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the calculations (checked
        against G*Power’s output and TOSTER) and the multiple-choice questions are our own.
      </Source>
    </>
  );
}
