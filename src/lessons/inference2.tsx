// Statistical inference, lesson 2: error control, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 2. The four outcomes of 200 studies and the positive predictive value (with Ioannidis's bias), multiple
// comparisons, optional stopping (a simulation, with Pocock's correction), and how to justify alpha and power.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import { histogram, optionalStopping, POCOCK_05, studyOutcomes } from './inference';
import { Formula, Histogram, MultipleChoice, Slider, Source } from './widgets';

const STUDIES = 200;
const SIMS = 20000;

/** Probability of at least one significant result among m independent tests of true null hypotheses. */
export const familywise = (m: number, alpha: number) => 1 - (1 - alpha) ** m;

export function Inference2() {
  const [pH1, setPH1] = useState(0.5);
  const [power, setPower] = useState(0.8);
  const [alpha, setAlpha] = useState(0.05);
  const [bias, setBias] = useState(0);
  const [m, setM] = useState(3);
  const [nMax, setNMax] = useState(100);
  const [looks, setLooks] = useState(5);
  const [pocock, setPocock] = useState(false);
  const o = studyOutcomes(STUDIES, pH1, power, alpha, bias);
  const stopAlpha = pocock ? POCOCK_05[looks] : 0.05;
  const stop = useMemo(
    () => optionalStopping(nMax, looks, stopAlpha, SIMS, 1933),
    [nMax, looks, stopAlpha],
  );
  // (whole numbers of studies without decimals: 80, not 80.0)
  const count = (v: number) => fmt(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1);
  return (
    <>
      <p>
        Frequentist statistics cannot tell you whether one particular hypothesis is true. What it
        offers instead is a procedure: follow it, and in the long run you will not be wrong too
        often. That is how Neyman and Pearson (1933) put it. This lesson is about those long-run
        error rates: how to read them, what breaks them, and how to choose them.
      </p>

      <h3>What 200 studies give</h3>
      <p>
        A study can end in four ways. There is an effect and you find it (a true positive, with
        probability equal to the power), or you miss it (a false negative, Type 2 error, β). There
        is no effect and you correctly find nothing (a true negative), or you find something anyway
        (a false positive, Type 1 error, α). How often each happens depends also on how often the
        hypotheses you test are true. Lakens’s example: 200 studies, half of them of a true effect,
        80% power, alpha 5%.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Share of true hypotheses"
          value={pH1}
          min={0}
          max={1}
          step={0.05}
          onChange={setPH1}
        />
        <Slider label="Power" value={power} min={0.05} max={0.99} step={0.01} onChange={setPower} />
        <Slider
          label="Alpha"
          value={alpha}
          min={0.005}
          max={0.2}
          step={0.005}
          onChange={setAlpha}
        />
        <Slider
          label="Bias (p-hacking)"
          value={bias}
          min={0}
          max={0.5}
          step={0.05}
          onChange={setBias}
        />
      </div>
      <table className="lesson-table lesson-outcomes">
        <thead>
          <tr>
            <th></th>
            <th>Significant</th>
            <th>Not significant</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>True effect ({count(STUDIES * pH1)} studies)</th>
            <td className="lesson-key">{count(o.truePositive)} true positives</td>
            <td>{count(o.falseNegative)} false negatives</td>
          </tr>
          <tr>
            <th>No effect ({count(STUDIES * (1 - pH1))} studies)</th>
            <td>{count(o.falsePositive)} false positives</td>
            <td className="lesson-key">{count(o.trueNegative)} true negatives</td>
          </tr>
        </tbody>
      </table>
      <p>
        With the default settings: 80 true positives, 5 false positives, 95 true negatives and 20
        false negatives. The most likely outcome of a study is a true negative, not the true
        positive the researcher hopes for. To make true positives more likely, raise the power or
        test hypotheses that are more often true (better theories, building on solid findings).
      </p>
      <h4>The positive predictive value</h4>
      <Formula>
        PPV = TP / (TP + FP) = {count(o.truePositive)} / ({count(o.truePositive)} +{' '}
        {count(o.falsePositive)}) = {fmt(o.ppv, 3)}
      </Formula>
      <p>
        The PPV is the share of significant results that are true; 1 − PPV = {fmt(1 - o.ppv, 3)} is
        the share that are false (Wacholder et al.’s false positive report probability). It answers
        a different question from alpha. Alpha is the share of studies of a true null hypothesis
        that come out significant; across all 200 studies the false positives are at most alpha (all
        200 of a true null hypothesis), here {fmt((100 * o.falsePositive) / STUDIES, 1)}%. So “1 in
        20 published findings is a Type 1 error” is wrong both ways: it holds only if every
        hypothesis tested is false and every study is published. When most hypotheses tested are
        false, power is low, or results are p-hacked (the bias slider: Ioannidis 2005), most
        significant findings can be false.
      </p>

      <h3>Many tests</h3>
      <p>
        Test m true null hypotheses at alpha {fmt(alpha, 3)} and the probability that at least one
        comes out significant grows quickly:
      </p>
      <Slider
        label="Number of tests (m)"
        value={m}
        min={1}
        max={45}
        step={1}
        digits={0}
        onChange={setM}
      />
      <Formula>
        P(at least one significant) = 1 − (1 − α)<sup>m</sup> = {fmt(familywise(m, alpha), 3)};
        Bonferroni: test each at α / m = {fmt(alpha / m, 4)}, and it is{' '}
        {fmt(familywise(m, alpha / m), 3)}
      </Formula>
      <p>
        Whether to correct depends on the claim. If you claim the treatment works when <em>any</em>{' '}
        of three outcomes improves (union–intersection), the claim is wrong whenever any test is a
        false positive: correct for three tests. If you claim it only when <em>all</em> three
        improve (intersection–union), no correction is needed. You do not have to correct for every
        test of your career; you control the error rate of each claim. Holm’s method is a slightly
        less conservative Bonferroni, and with many tests the false discovery rate (Benjamini &
        Hochberg 1995) is the usual choice; the multiple-comparison options of the analysis cards
        use these. Informal flexibility inflates errors just the same: choosing hypotheses after
        seeing the data, reporting only the analyses that worked, adding subgroups after a null
        result, or hypothesising after the results are known (HARKing).
      </p>

      <h3>Optional stopping</h3>
      <p>
        A tempting practice: test after every batch of participants, and stop as soon as p drops
        below .05. Below are {SIMS.toLocaleString()} studies with <em>no</em> true effect, each
        growing to {nMax} people per group with {looks} looks at the data, reporting the first
        significant p or else the last.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Maximum per group"
          value={nMax}
          min={20}
          max={200}
          step={10}
          digits={0}
          onChange={setNMax}
        />
        <Slider
          label="Looks"
          value={looks}
          min={2}
          max={5}
          step={1}
          digits={0}
          onChange={setLooks}
        />
        <label className="check">
          <input type="checkbox" checked={pocock} onChange={(e) => setPocock(e.target.checked)} />
          <span>Pocock’s correction (alpha {fmt(POCOCK_05[looks], 4)} at each look)</span>
        </label>
      </div>
      <Histogram
        counts={histogram(stop.reported, 20)}
        reference={SIMS / 20}
        highlight={1}
        title={`Reported p-values, no true effect: ${fmt(100 * stop.overall, 1)}% significant`}
        xLabel="reported p (bars of 0.05)"
      />
      <table className="lesson-table">
        <thead>
          <tr>
            <th>Look</th>
            {stop.perLook.map((_, k) => (
              <th key={k}>{k + 1}</th>
            ))}
            <th>Any look</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Share with p &lt; {fmt(stopAlpha, 4)}</td>
            {stop.perLook.map((r, k) => (
              <td key={k}>{fmt(r, 3)}</td>
            ))}
            <td className="lesson-key">{fmt(stop.overall, 3)}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Each look on its own has a Type 1 error rate of alpha. But a study that stops at the first
        significant look has several chances: with five looks at alpha .05 the error rate is about
        15%, with two about 9%, and with unlimited looks it approaches 100%. (For z-tests the exact
        rates are 14.2% and 8.3%; the t-tests’ heavier tails at the first, small looks add a
        little.) The reported p-values give it away: they pile up just below .05, and the bar just
        above .05 is short. Tick Pocock’s correction: a lower alpha at each look brings the overall
        rate back to about 5% (exactly 5% for z-tests, for which Pocock computed it). Looking at
        data is not wrong; looking without correcting is. Sequential analysis (lesson 9) plans the
        looks and their alphas in advance.
      </p>

      <h3>Choosing alpha and power</h3>
      <p>
        Alpha = .05 and 80% power are conventions. Gosset thought a difference of two standard
        errors rare enough; Cohen (1988) proposed 80% power because he judged Type 1 errors about
        four times as serious as Type 2 errors (.05 × 4 = .20). Conventions are built on
        conventions. Better: choose the error rates for the study, from the relative costs of the
        two errors, for instance to minimise their weighted sum (Maier & Lakens 2022). With a very
        large sample, a lower alpha avoids Lindley’s paradox (lesson 1): the significance level
        should fall as the sample grows (Leamer 1978). And a 20% chance of missing the effect you
        are looking for is a lot; Type 2 errors deserve as much care as Type 1 errors. The “Power
        (standard tests)” card (Analyses → Basic statistics) gives the sample size for the error
        rates you choose; lesson 7 is about justifying it.
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="With alpha 5% and half of the hypotheses true, only 2.5% of all 200 studies are false positives. Why not 5%?"
        options={[
          'Random variation: sometimes it is higher, sometimes lower',
          'False positives are 5% of all studies only when the null hypothesis is true in all of them',
          'It would be 5% only with 50% power',
          'It would be 5% only with 100% power',
        ]}
        correct={1}
        explanation="Alpha applies to the studies of a true null hypothesis; here those are half of the studies, so 5% of half is 2.5%."
      />
      <MultipleChoice
        n={2}
        question="Half of the hypotheses are true, alpha is 5% and there is no bias. At which power is a significant result as likely to be true as false (PPV = 50%)?"
        options={['80%', '50%', '20%', '5%']}
        correct={3}
        explanation="PPV = 0.5 · power / (0.5 · power + 0.5 · 0.05) equals one half only when power = alpha = 5%. Low power alone does not make most findings false."
      />
      <MultipleChoice
        n={3}
        question="When are most published findings false?"
        options={[
          'When few of the hypotheses tested are true, combined with low power or much bias',
          'When most of the hypotheses tested are true, combined with low power or much bias',
          'When alpha is high, combined with low power or much bias',
          'When power is low and p-hacking is common, whatever share of hypotheses is true',
        ]}
        correct={0}
        explanation="Try it with the sliders: the PPV falls below one half when true hypotheses are rare and power is low or bias high."
      />
      <MultipleChoice
        n={4}
        question="None of the hypotheses tested is true, alpha is 5% and there is no bias. Which is true, whatever the power?"
        options={[
          '100% of all studies are false positives',
          'The PPV depends on the power',
          'The PPV equals the share of false positives among all studies',
          '5% of all studies are false positives, and the PPV is 0: every significant result is false',
        ]}
        correct={3}
        explanation="With no true effects there are no true positives: all significant results (5% of the studies) are false."
      />
      <MultipleChoice
        n={5}
        question="Optional stopping with five looks, no true effect, alpha .05 at each look. Which is true?"
        options={[
          'Each look has a Type 1 error rate above .05, and so does the procedure',
          'Each look has about .05, and so does the procedure',
          'Each look has about .05; the procedure, stopping at the first significant look, has more',
        ]}
        correct={2}
        explanation="The table: every look about .05, any look about .15."
      />
      <MultipleChoice
        n={6}
        question="Optional stopping with two looks (one interim analysis) at alpha .05: what is the Type 1 error rate?"
        options={['About .05', 'About .08', 'About .12', 'About .18']}
        correct={1}
        explanation="Set the looks to 2: about .09 here with t-tests (.083 exactly for z-tests); .08 is the closest option."
      />
      <MultipleChoice
        n={7}
        question="With Pocock’s correction for five looks, which is true?"
        options={[
          'About .03 at each look, about .05 overall',
          'About .03 at each look, about .15 overall',
          'About .016 at each look, about .05 overall',
          'About .016 at each look, about .08 overall',
        ]}
        correct={2}
        explanation="Pocock’s alpha for five looks is .0158; the overall rate is back at about .05."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        2, “Error control” (
        <a
          href="https://lakens.github.io/statistical_inferences/02-errorcontrol.html"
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
