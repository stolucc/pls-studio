// Statistical inference, lesson 9: sequential analysis, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 10. Looks at accumulating data with a corrected alpha: the Pocock, O'Brien–Fleming, Haybittle–Peto and
// Wang–Tsiatis corrections, Lan and DeMets's alpha spending functions and how they absorb looks at other times, the
// sample size of a sequential design (inflation factor and expected sample size), stopping for futility with beta
// spending, and reporting.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import { tTestSampleSizeExact } from './inference';
import {
  characteristics,
  combineStages,
  equalRates,
  futilityDesign,
  sequentialDesign,
  sequentialPower,
  stopProbabilities,
  type Design,
} from './sequential';
import { Curves, Formula, MultipleChoice, Slider, Source } from './widgets';

const DESIGNS: [Design, string][] = [
  ['P', 'Pocock'],
  ['OF', 'O’Brien–Fleming'],
  ['HP', 'Haybittle–Peto'],
  ['WT', 'Wang–Tsiatis (Δ = 0.25)'],
  ['asP', 'Pocock-like spending'],
  ['asOF', 'O’Brien–Fleming-like spending'],
];

const STAGES = [
  { n1: 48, n2: 48, m1: 1.12, m2: 1.03, sd1: 0.98, sd2: 1.06 },
  { n1: 47, n2: 47, m1: 1.51, m2: 1.01, sd1: 1.03, sd2: 0.96 },
];

const grid = (lo: number, hi: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps);

/** Overall Type 1 error rate of K equally spaced looks, each tested at an uncorrected two-sided .05. */
function uncorrected(K: number): number {
  const rates = equalRates(K);
  const c = rates.map(() => 1.959964);
  const p = stopProbabilities(
    rates,
    c,
    c.map((v) => -v),
    0,
  );
  return p.upper.reduce((a, b) => a + b, 0) + p.lower.reduce((a, b) => a + b, 0);
}

export function Inference9() {
  const [looks, setLooks] = useState(5);
  const [bound, setBound] = useState({ design: 'P' as Design, K: 3 });
  const [late, setLate] = useState({ first: 76, final: 206 });
  const [plan, setPlan] = useState({ design: 'asP' as Design, K: 2, d: 0.5, power: 0.9 });

  const inflated = useMemo(() => uncorrected(looks), [looks]);

  const design = useMemo(
    () => sequentialDesign({ design: bound.design, rates: equalRates(bound.K) }),
    [bound.design, bound.K],
  );
  const comparison = useMemo(
    () =>
      (['OF', 'P', 'HP', 'WT'] as Design[]).map((d) => ({
        d,
        critical: sequentialDesign({ design: d, rates: equalRates(3) }).critical,
      })),
    [],
  );

  // a planned three-look Pocock-like design whose first look came late, and whose last look overshot
  const updated = useMemo(
    () => sequentialDesign({ design: 'asP', rates: [late.first / 198, 2 / 3, 1] }),
    [late.first],
  );
  const overshoot = useMemo(
    () =>
      sequentialDesign({
        design: 'asUser',
        rates: [late.first / late.final, 132 / late.final, 1],
        userSpending: [updated.alphaSpent[0], updated.alphaSpent[1], 0.05],
      }),
    [late.first, late.final, updated],
  );

  // sample size of a two-group sequential t-test
  const sized = useMemo(() => {
    const seq = sequentialDesign({ design: plan.design, rates: equalRates(plan.K) });
    const ch = characteristics(seq, plan.power);
    const fixed = tTestSampleSizeExact(plan.d, plan.power);
    return { seq, ch, fixed, max: fixed * ch.inflation };
  }, [plan.design, plan.K, plan.d, plan.power]);
  const maxN = Math.ceil(sized.max);

  // power and expected sample size across true effects, for the maximum n per group (normal approximation)
  const curves = useMemo(() => {
    const ds = grid(0, 1, 40);
    const res = ds.map((d) => sequentialPower(sized.seq, d * Math.sqrt(maxN / 2)));
    return {
      x: ds,
      power: res.map((r) => r.power),
      expected: res.map((r) => 2 * maxN * r.expectedShare),
    };
  }, [sized.seq, maxN]);

  const futility = useMemo(() => futilityDesign(equalRates(3), 0.05, 0.05), []);
  const stage1 = combineStages(STAGES.slice(0, 1));
  const stage2 = combineStages(STAGES);
  const reported = sequentialDesign({ design: 'asP', rates: equalRates(2) });

  return (
    <>
      <p>
        Analysing data while they come in lets a study stop as soon as the question is answered: an
        effect is found, effects of interest are rejected, or something is wrong with the study.
        Participants’ time and public money are not wasted on data that are no longer needed. The
        difference with the optional stopping of lesson 2 is that the alpha is <em>corrected</em>:
        lowered at each look so that the Type 1 error rate over all looks stays at the level chosen.
      </p>
      <p>
        A <strong>look</strong> (or stage) analyses all data so far; looks before the last are{' '}
        <strong>interim analyses</strong>, the last is the <strong>final analysis</strong>. A study
        can stop to reject H0, to reject H1 (an equivalence test), or for <strong>futility</strong>,
        when a significant final result is impossible or very unlikely. Sequential tests go back to
        Dodge and Romig (1929) and Wald (1945), whose work was kept secret during the war for the
        observations it saved; the Pfizer–BioNTech vaccine trial planned five analyses with a
        lowered alpha at each.
      </p>

      <h3>Why the alpha must be corrected</h3>
      <p>
        Testing every look at .05 inflates the error rate, but less than independent tests would,
        because each look reuses the earlier data.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Equally spaced looks"
          value={looks}
          min={1}
          max={100}
          step={1}
          digits={0}
          onChange={setLooks}
        />
      </div>
      <Formula>
        {looks} {looks === 1 ? 'look' : 'looks'} at an uncorrected .05: overall Type 1 error rate{' '}
        {fmt(inflated, 3)}
      </Formula>
      <p>
        Armitage et al. found 0.142 for 5 looks, 0.374 for 100, 0.530 for 1000. With two looks the
        critical values c₁ and c₂ must satisfy, for a one-sided test,
      </p>
      <Formula>
        P(Z<sub>n</sub> ≥ c₁) + P(Z<sub>n</sub> &lt; c₁, Z<sub>N</sub> ≥ c₂) = α
      </Formula>
      <p>
        and so on for more looks. Because only the alpha changes, any test can be used at each look;
        the corrections assume normally distributed data and independent groups of observations.
      </p>

      <h3>Four corrections</h3>
      <p>
        <strong>Pocock</strong> uses the same critical value at every look, like a Bonferroni
        correction but less strict because the looks are dependent (two looks: .0294 each instead of
        .025). <strong>O’Brien–Fleming</strong> is very strict early and close to 1.96 at the end.{' '}
        <strong>Haybittle–Peto</strong> uses z = 3 at every interim look.{' '}
        <strong>Wang–Tsiatis</strong> has a parameter Δ between the two (0 is O’Brien–Fleming, 0.5
        is Pocock).
      </p>
      <div className="lesson-controls">
        <Slider
          label="Looks"
          value={bound.K}
          min={2}
          max={6}
          step={1}
          digits={0}
          onChange={(v) => setBound((b) => ({ ...b, K: v }))}
        />
        {DESIGNS.map(([d, name]) => (
          <label key={d} className="check">
            <input
              type="radio"
              name="sequential-design"
              checked={bound.design === d}
              onChange={() => setBound((b) => ({ ...b, design: d }))}
            />
            <span>{name}</span>
          </label>
        ))}
      </div>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Look</th>
              <th>Information</th>
              <th>Critical z</th>
              <th>Alpha at this look</th>
              <th>Alpha spent so far</th>
            </tr>
          </thead>
          <tbody>
            {design.critical.map((c, k) => (
              <tr key={k}>
                <td>{k + 1}</td>
                <td>{fmt(design.rates[k], 3)}</td>
                <td>{fmt(c, 4)}</td>
                <td>{fmt(design.levels[k], 4)}</td>
                <td>{fmt(design.alphaSpent[k], 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Curves
        series={[
          ...comparison.map(({ d, critical }) => ({
            label: d,
            x: equalRates(3),
            y: critical,
            pattern: (d === 'P' ? 'solid' : d === 'OF' ? 'dash' : 'dot') as
              | 'solid'
              | 'dash'
              | 'dot',
          })),
        ]}
        lo={1 / 3}
        hi={1}
        xLabel="information rate (three looks)"
        yLabel="critical z"
        title="O’Brien–Fleming (OF), Pocock (P), Haybittle–Peto (HP) and Wang–Tsiatis (WT), two-sided .05; a fixed design uses 1.96"
      />
      <p>
        Being strict early suits monitoring for surprises; Pocock suits uncertainty about whether
        and how large the effect is, as it stops large effects early most often. The price of a
        lower alpha at the last look is a larger maximum sample size, which early stopping has to
        earn back. Don’t over-read the digits: .0194, .019 and .02 make no practical difference.
      </p>

      <h3>Alpha spending</h3>
      <p>
        The corrections above need the number and timing of the looks fixed in advance. Lan and
        DeMets (1983) instead fix how much alpha has been <em>spent</em> as a function of the share
        of data collected (the information rate). Then neither the number nor the timing of looks
        has to be fixed, as long as the decision to look does not depend on the data. Pocock-like
        spending gives almost, not exactly, the same alpha at each look.
      </p>
      <p>
        Lakens’s example: three looks planned at 66, 132 and 198 participants (Pocock-like spending,
        alphas .0226, .0217, .0217). The first look happens at 76. The alphas are recomputed from
        the information actually reached; and if the final sample overshoots 198, the alpha already
        spent is kept and the last look gets what is left.
      </p>
      <div className="lesson-controls">
        <Slider
          label="First look at N ="
          value={late.first}
          min={40}
          max={120}
          step={1}
          digits={0}
          onChange={(v) => setLate((l) => ({ ...l, first: v }))}
        />
        <Slider
          label="Final N ="
          value={late.final}
          min={198}
          max={260}
          step={1}
          digits={0}
          onChange={(v) => setLate((l) => ({ ...l, final: v }))}
        />
      </div>
      <Formula>
        alphas {updated.levels.map((v) => fmt(v, 4)).join(', ')}; spent{' '}
        {fmt(updated.alphaSpent[0], 4)} and {fmt(updated.alphaSpent[1], 4)}; last look at N ={' '}
        {late.final}: alpha {fmt(overshoot.levels[2], 4)}
      </Formula>
      <p>
        At 76 the first look may use .0253 instead of .0226 and the second .0204. With 206 at the
        end, the last alpha is .0210 instead of .0216 (Lakens’s text says .0208, but the rpact
        output he prints, and this calculator, give 0.02097). Either way: a formal way to analyse
        all the data when you collect more than you preregistered.
      </p>

      <h3>Sample size</h3>
      <p>
        At the last look a sequential design needs a bit more data than a fixed design, because its
        alpha is lower: the <strong>inflation factor</strong>, which depends on the design, not on
        the effect size. Multiply the n from any power analysis by it. Because studies can stop
        early, the <em>expected</em> sample size is usually smaller.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Effect size d"
          value={plan.d}
          min={0.2}
          max={1.2}
          step={0.01}
          onChange={(v) => setPlan((p) => ({ ...p, d: v }))}
        />
        <Slider
          label="Power"
          value={plan.power}
          min={0.5}
          max={0.99}
          step={0.01}
          onChange={(v) => setPlan((p) => ({ ...p, power: v }))}
        />
        <Slider
          label="Looks"
          value={plan.K}
          min={1}
          max={6}
          step={1}
          digits={0}
          onChange={(v) => setPlan((p) => ({ ...p, K: v }))}
        />
        {(['asP', 'asOF', 'P', 'OF'] as Design[]).map((d) => (
          <label key={d} className="check">
            <input
              type="radio"
              name="sequential-plan"
              checked={plan.design === d}
              onChange={() => setPlan((p) => ({ ...p, design: d }))}
            />
            <span>{DESIGNS.find(([k]) => k === d)?.[1]}</span>
          </label>
        ))}
      </div>
      <Formula>
        fixed design {fmt(sized.fixed, 2)} per group ({2 * Math.ceil(sized.fixed)} in total);
        inflation factor {fmt(sized.ch.inflation, 4)}: looks at{' '}
        {sized.seq.rates.map((t) => fmt(t * sized.max, 2)).join(', ')} per group, at most {2 * maxN}{' '}
        in total; expected under H1 {fmt(2 * sized.fixed * sized.ch.expectedH1, 1)}
      </Formula>
      <p>
        Two looks with Pocock-like spending, d = 0.5 and 90% power: 47.24 and 94.47 per group, so
        190 instead of 172. Under d = 0.5 the study stops at the first look 60% of the time, so it
        needs 132 on average. With O’Brien–Fleming-like spending the second look is almost free: 172
        at most, 149 on average.
      </p>
      <Curves
        series={[{ label: 'power', x: curves.x, y: curves.power }]}
        lo={0}
        hi={1}
        yMax={1}
        xLabel="true d"
        yLabel="power"
        title={`Power over all looks with at most ${maxN} per group`}
      />
      <Curves
        series={[{ label: 'expected N', x: curves.x, y: curves.expected }]}
        lo={0}
        hi={1}
        xLabel="true d"
        yLabel="expected total N"
        title={`Expected total sample size (maximum ${2 * maxN}); normal approximation`}
      />
      <p>
        With no effect the study almost always runs to the end (it stops only for a Type 1 error);
        with d = 1 it almost always stops at the first look.
      </p>

      <h3>Stopping for futility</h3>
      <p>
        So far a study stops only to reject H0. It can also stop when the effect of interest can be
        rejected. In the extreme case even the most favourable remaining data cannot make the final
        test significant (<em>non-stochastic curtailment</em>). More often a significant result is
        possible but unlikely: the <strong>conditional power</strong> is low (with a Bayesian update
        of the expected effect, the <em>predictive power</em>). A simple rule stops when the interim
        z is 0 or negative (futility bounds of 0). Better is to spend the Type 2 error across looks
        with a <strong>beta-spending function</strong>: controlling the Type 2 error for d = 0.5 is
        controlling the Type 1 error of an equivalence test against 0.5. Non-binding futility bounds
        (you may continue anyway) are usually recommended.
      </p>
      <Curves
        series={[
          { label: 'reject H0', x: equalRates(3), y: futility.critical },
          {
            label: 'reject H1 (futility)',
            x: equalRates(3),
            y: [...futility.futility, futility.critical[2]],
            pattern: 'dash',
          },
        ]}
        markers={[{ x: 2 / 3, y: 2, label: 'z = 2 at look 2' }]}
        yMin={-2}
        lo={1 / 3}
        hi={1}
        xLabel="information rate"
        yLabel="z"
        title={`O’Brien–Fleming-like alpha and beta spending, one-sided α = β = .05: futility ${futility.futility.map((v) => fmt(v, 2)).join(', ')}`}
      />
      <p>
        Futility bounds cost some power, so the maximum sample size grows (here an inflation factor
        of {fmt(futility.inflation, 3)}), but when H0 is true the study now stops early too.
      </p>

      <h3>Reporting</h3>
      <p>
        Group sequential designs serve decisions with controlled error rates, not estimation. A
        study that stops early because the effect happened to look large overestimates it; a
        meta-analysis evens this out (early stoppers are small and weigh less), but a single report
        should give the unadjusted estimate and, where software allows, an adjusted (median
        unbiased) one. Adjusted p values order outcomes by the look at which the study stopped (
        <em>stagewise ordering</em>); if evidence is the goal, likelihoods or Bayes factors are
        better.
      </p>
      <p>Lakens’s example: two looks, Pocock-like spending, 48 then 47 more per group.</p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Look</th>
              <th>Difference so far</th>
              <th>t</th>
              <th>two-sided p</th>
              <th>alpha at the look</th>
            </tr>
          </thead>
          <tbody>
            {[stage1, stage2].map((s, k) => (
              <tr key={k}>
                <td>{k + 1}</td>
                <td>{fmt(s.diff, 3)}</td>
                <td>{fmt(s.t, 3)}</td>
                <td>{fmt(2 * s.p, 4)}</td>
                <td>{fmt(reported.levels[k], 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        At the second look p = .0477 is above the alpha of .0277: H0 is <em>not</em> rejected. rpact
        agrees (its actions: “continue, accept”; final p .0666, median unbiased estimate 0.281, 95%
        CI [−0.020, 0.573], which includes 0). Lakens’s text says H0 can be rejected at look 2; his
        printed output and this table say otherwise.
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="Researchers stop only if H0 can be rejected (no futility rule). Which is true?"
        options={[
          'Sequential analyses reduce the sample size of every study',
          'Sequential analyses on average reduce the sample size',
          'Sequential analyses on average reduce the sample size, as long as there is a true effect',
          'Sequential analyses need the same sample size on average, but are more flexible',
        ]}
        correct={2}
        explanation="Without an effect the study usually runs to its (larger) maximum."
      />
      <MultipleChoice
        n={2}
        question="What is the difference between sequential analysis and optional stopping?"
        options={[
          'Only that sequential analysis is reported transparently',
          'In sequential analysis the Type 1 error rate is controlled; in optional stopping it is inflated',
          'Optional stopping stops only for significance; sequential analysis can also stop for absence of an effect',
          'Sequential analysis cannot look after every participant',
        ]}
        correct={1}
        explanation="The corrected alpha is the whole difference."
      />
      <MultipleChoice
        n={3}
        question="What defines the Pocock correction?"
        options={[
          'Very strict early, close to the fixed alpha at the end',
          'The same alpha at each look (almost the same, with Pocock-like spending)',
          'z = 3 at each interim look, the rest at the end',
          'A parameter that makes early spending stricter or more liberal',
        ]}
        correct={1}
        explanation="The others are O’Brien–Fleming, Haybittle–Peto and Wang–Tsiatis."
      />
      <MultipleChoice
        n={4}
        question="Why is it a benefit that O’Brien–Fleming’s last alpha is close to the fixed alpha?"
        options={[
          'The sample size from a power analysis is close to that of a fixed design, while allowing extra looks',
          'The Type 1 error rate is inflated only a little',
          'The Type 1 error rate is only a bit more conservative',
          'The sample size is always identical to a fixed design',
        ]}
        correct={0}
        explanation="Close, not identical: the inflation factor is a little above 1."
      />
      <MultipleChoice
        n={5}
        question="Five looks, two-sided .05, Pocock correction. At the third look p = .011. Which is true?"
        options={['Reject H0 and stop', 'Do not reject H0 and continue']}
        correct={0}
        explanation={`The Pocock alpha is ${fmt(sequentialDesign({ design: 'P', rates: equalRates(5) }).levels[2], 4)} at every look.`}
      />
      <MultipleChoice
        n={6}
        question="The same with an O’Brien–Fleming correction?"
        options={['Reject H0 and stop', 'Do not reject H0 and continue']}
        correct={1}
        explanation={`The third look’s alpha is ${fmt(sequentialDesign({ design: 'OF', rates: equalRates(5) }).levels[2], 4)}.`}
      />
      <MultipleChoice
        n={7}
        question="For the Pocock design of question 5, the total sample size for 80% power at d = 0.5?"
        options={[
          '64 (32 per group)',
          '128 (64 per group)',
          '154 (77 per group)',
          '158 (79 per group)',
        ]}
        correct={3}
        explanation="78.3 per group, rounded up to 79. Try it in the calculator: 5 looks, Pocock, 80%."
      />
      <MultipleChoice
        n={8}
        question="And for a fixed design with one look?"
        options={[
          '64 (32 per group)',
          '128 (64 per group)',
          '154 (77 per group)',
          '158 (79 per group)',
        ]}
        correct={1}
        explanation="63.77 per group, so 64."
      />
      <MultipleChoice
        n={9}
        question="The inflation factor of the five-look Pocock design?"
        options={['1', '1.0284', '1.2286', '1.2536']}
        correct={2}
        explanation="rpact reports 1.2286. The calculator shows 1.2284: rpact’s numerical integration is a little coarser (its Pocock constant 2.4131803 spends 0.0499995 by mvtnorm, the exact 2.4131762 spends 0.05)."
      />
      <MultipleChoice
        n={10}
        question="Its expected number of subjects under H1 (d = 0.5)?"
        options={['101.9', '104.3', '125.3', '152.8']}
        correct={0}
        explanation="Fewer than the 128 of a fixed design, on average."
      />
      <MultipleChoice
        n={11}
        question="The inflation factor for five looks with O’Brien–Fleming?"
        options={['1', '1.0284', '1.2286', '1.2536']}
        correct={1}
        explanation="Almost no extra data for four extra looks."
      />
      <MultipleChoice
        n={12}
        question="A result is significant at an interim look, but the researcher continues to collect data anyway. The consequences?"
        options={[
          'Type 1 and Type 2 error rates inflate',
          'Type 1 inflates, Type 2 does not',
          'Type 1 does not inflate, Type 2 does',
          'Neither inflates',
        ]}
        correct={2}
        explanation="Not stopping at a rejection can only lose rejections."
      />
      <MultipleChoice
        n={13}
        question="In the futility figure above, at the second look you observe z = 2. Your decision?"
        options={[
          'Reject H0 and stop',
          'Reject H1 and stop',
          'Reject both and stop',
          'Reject neither and continue',
        ]}
        correct={3}
        explanation={`2 lies between the futility bound ${fmt(futility.futility[1], 2)} and the critical value ${fmt(futility.critical[1], 2)}.`}
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        10, “Sequential analysis” (
        <a
          href="https://lakens.github.io/statistical_inferences/10-sequential.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; boundaries, spending and sample
        sizes are our own computation, checked against rpact.
      </Source>
    </>
  );
}
