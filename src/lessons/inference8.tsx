// Statistical inference, lesson 8: equivalence tests and interval hypotheses, after Lakens (2022), Improving Your
// Statistical Inferences, chapter 9. Nil and non-nil null hypotheses; the two one-sided tests (TOST) and the minimum
// effect test, with Welch's t as TOSTER computes them; the 90% interval against the bounds; power for equivalence;
// the Bayesian ROPE; and five ways to set the smallest effect size of interest (theory, anchors, cost–benefit, the
// small telescopes and the minimal statistically detectable effect).

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import {
  correlationPower,
  criticalDifference,
  dtCentral,
  etaFromF,
  metaTost,
  qf,
  smallTelescopeD,
  smallTelescopeR,
  tCrit,
  tostPower,
  tostSampleSize,
  tTestPower,
  welchTost,
} from './inference';
import { Curves, Formula, Intervals, MultipleChoice, Slider, Source } from './widgets';

interface Summary {
  label: string;
  m1: number;
  sd1: number;
  m2: number;
  sd2: number;
  n: number;
  bound: number;
  met: boolean;
}

const PRESETS: Summary[] = [
  {
    label: 'Mood, 15 per group',
    m1: 4.55,
    sd1: 1.05,
    m2: 4.87,
    sd2: 1.11,
    n: 15,
    bound: 0.5,
    met: false,
  },
  {
    label: 'Mood, 200 per group',
    m1: 4.55,
    sd1: 1.05,
    m2: 4.87,
    sd2: 1.11,
    n: 200,
    bound: 0.5,
    met: false,
  },
  {
    label: 'Textbooks, 50 per group',
    m1: 7.35,
    sd1: 1.15,
    m2: 7.13,
    sd2: 1.21,
    n: 50,
    bound: 0.5,
    met: false,
  },
  {
    label: 'Minimum effect test',
    m1: 5.73,
    sd1: 1.05,
    m2: 4.87,
    sd2: 1.11,
    n: 200,
    bound: 0.5,
    met: true,
  },
];

const KINDS: [string, string, string][] = [
  ['Null hypothesis significance test', 'the difference is 0', 'any other difference'],
  ['Interval hypothesis test', 'outside a predicted range (say 0.5 to 2.5)', 'inside the range'],
  [
    'Equivalence test',
    'outside −Δ to Δ (large enough to matter)',
    'inside −Δ to Δ (too small to matter)',
  ],
  ['Minimum effect test', 'inside −Δ to Δ (too small to matter)', 'outside −Δ to Δ'],
];

const pText = (p: number) => (p < 0.001 ? '< .001' : fmt(p, 3));

const grid = (lo: number, hi: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps);

/** The four outcomes of a null hypothesis test combined with an equivalence test. */
function verdict(nhst: boolean, equivalent: boolean): string {
  if (nhst && equivalent) return 'Statistically different from zero, but too small to matter.';
  if (nhst)
    return 'Statistically different from zero; effects as large as the bounds are not rejected.';
  if (equivalent)
    return 'Not different from zero, and effects as large as the bounds are rejected.';
  return 'Inconclusive: neither zero nor effects as large as the bounds can be rejected.';
}

export function Inference8() {
  const [data, setData] = useState<Summary>(PRESETS[0]);
  const [pow, setPow] = useState({ bound: 0.5, delta: 0, sd: 1, power: 0.9, oneSided: false });
  const [tel, setTel] = useState({ n: 20, design: 'one' as 'one' | 'two' | 'r' });
  const [msde, setMsde] = useState({ n: 50, alpha: 0.05 });

  const res = welchTost(
    data.m1,
    data.sd1,
    data.n,
    data.m2,
    data.sd2,
    data.n,
    -data.bound,
    data.bound,
    0.05,
    data.met ? 'MET' : 'equivalence',
  );
  const span = Math.max(Math.abs(res.ci[0]), Math.abs(res.ci[1]), data.bound) * 1.25;

  // the two t distributions of the mean difference, centred on the bounds (TOSTER's "tnull" plot)
  const tnull = useMemo(() => {
    const xs = grid(-span - data.bound, span + data.bound, 200);
    const dens = (center: number) =>
      xs.map((x) => dtCentral((x - center) / res.se, res.df) / res.se);
    return { x: xs, lower: dens(-data.bound), upper: dens(data.bound) };
  }, [span, data.bound, res.se, res.df]);
  const tc = tCrit(0.1, res.df);

  const low = pow.oneSided ? -5 : -pow.bound;
  const needed = tostSampleSize(pow.power, pow.delta, pow.sd, low, pow.bound);
  const maxN = Math.max(20, Math.ceil(needed * 1.6));
  const powerCurve = useMemo(() => {
    const ns = grid(3, maxN, 60);
    return { x: ns, y: ns.map((v) => tostPower(v, pow.delta, pow.sd, low, pow.bound)) };
  }, [pow.delta, pow.sd, pow.bound, low, maxN]);

  const sesoi =
    tel.design === 'r' ? smallTelescopeR(tel.n, 0.33) : smallTelescopeD(tel.n, 0.33, tel.design);
  const replication = Math.ceil(2.5 * tel.n);
  // the one-sided test of the replication against the SESOI when the true effect is 0
  const replicationPower =
    tel.design === 'r' ? null : tostPower(replication, 0, 1, -100, sesoi, 0.05, tel.design);

  const crit = criticalDifference(msde.n, msde.alpha);
  const hyde = metaTost(0.06, 0.003, -0.1, 0.1, 0.01);

  return (
    <>
      <p>
        A non-significant result says only that the null hypothesis could not be rejected.
        Concluding “no effect” from p &gt; .05 forgets that{' '}
        <em>absence of evidence is not evidence of absence</em>. Yet there are good reasons to want
        to show that an effect is absent: a manipulation should not change mood, a cheaper therapy
        should work as well as the expensive one, a replication should show that an earlier finding
        was a false positive.
      </p>
      <p>
        An effect is never exactly zero in a finite sample. What can be shown is that it is too
        small to matter: inside an <strong>equivalence range</strong> (or region of practical
        equivalence), set in advance from the smallest effect size of interest. The null hypothesis
        is then no longer the <em>nil</em> hypothesis of an effect of 0, but a <em>non-nil</em> one:
        all effects large enough to matter.
      </p>

      <h3>Four kinds of test</h3>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Test</th>
              <th>Null hypothesis (rejected)</th>
              <th>Alternative</th>
            </tr>
          </thead>
          <tbody>
            {KINDS.map(([test, h0, h1]) => (
              <tr key={test}>
                <td>{test}</td>
                <td>{h0}</td>
                <td>{h1}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        A minimum effect test needs more data than a test against 0 for the same effect, because its
        interval has to exclude a value closer to the estimate. In return, a significant result is
        both statistically and practically significant. With large correlational data sets, where
        everything correlates a little with everything (Meehl’s <em>crud factor</em>), rejecting r =
        0 is no severe test; testing against r = 0.1 is. One-sided versions need only one bound; the{' '}
        <em>non-inferiority</em> test asks whether a new treatment is not worse than the old one by
        more than the lower bound.
      </p>

      <h3>Two one-sided tests</h3>
      <p>
        The TOST procedure runs two ordinary t-tests, not against 0 but against the lower bound Δ
        <sub>L</sub> and the upper bound Δ<sub>U</sub>:
      </p>
      <Formula>
        t<sub>L</sub> = (M₁ − M₂ − Δ<sub>L</sub>) / SE &nbsp;&nbsp; t<sub>U</sub> = (M₁ − M₂ − Δ
        <sub>U</sub>) / SE
      </Formula>
      <p>
        If the difference is significantly above the lower bound <em>and</em> significantly below
        the upper bound, effects large enough to matter are rejected. Equivalently: the 90% interval
        (for one-sided tests at 5%) lies entirely inside the bounds. Lakens’s example: carrying
        heavy boxes should make people tired, not change their mood. Positive mood was 4.55 (SD
        1.05) in the fatigue condition and 4.87 (SD 1.11) in the control condition, 15 people each.
        “Mood did not differ, t = −0.81, p = .42” is the wrong conclusion: mood did differ, by
        −0.32. The question is whether it differed by less than half a scale point.
      </p>
      <div className="lesson-controls">
        {PRESETS.map((p) => (
          <button key={p.label} className="btn ghost" onClick={() => setData(p)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={data.n}
          min={5}
          max={600}
          step={1}
          digits={0}
          onChange={(v) => setData((d) => ({ ...d, n: v }))}
        />
        <Slider
          label="Equivalence bound Δ"
          value={data.bound}
          min={0.05}
          max={1.5}
          step={0.05}
          onChange={(v) => setData((d) => ({ ...d, bound: v }))}
        />
      </div>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Welch test</th>
              <th>t</th>
              <th>df</th>
              <th>p</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>against 0 (two-sided)</td>
              <td>{fmt(res.nhst.t, 2)}</td>
              <td>{fmt(res.df, 1)}</td>
              <td>{pText(res.nhst.p)}</td>
            </tr>
            <tr>
              <td>
                {data.met ? 'below' : 'above'} the lower bound {fmt(-data.bound, 2)}
              </td>
              <td>{fmt(res.lower.t, 2)}</td>
              <td>{fmt(res.df, 1)}</td>
              <td>{pText(res.lower.p)}</td>
            </tr>
            <tr>
              <td>
                {data.met ? 'above' : 'below'} the upper bound {fmt(data.bound, 2)}
              </td>
              <td>{fmt(res.upper.t, 2)}</td>
              <td>{fmt(res.df, 1)}</td>
              <td>{pText(res.upper.p)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Intervals
        rows={[{ label: '90% CI', est: res.diff, lo: res.ci[0], hi: res.ci[1] }]}
        reference={0}
        bounds={[-data.bound, data.bound]}
        lo={-span}
        hi={span}
        rowHeight={34}
        xLabel="mean difference M₁ − M₂"
        title={`Difference ${fmt(res.diff, 2)}, 90% CI [${fmt(res.ci[0], 2)}, ${fmt(res.ci[1], 2)}]`}
      />
      <Formula>
        {data.met
          ? res.significant
            ? 'Minimum effect test significant: effects smaller than the bounds are rejected.'
            : 'Minimum effect test not significant.'
          : verdict(res.nhst.p < 0.05, res.significant)}
      </Formula>
      <p>
        With 15 per group the test against the upper bound is significant (p = .023) but the one
        against −0.5 is not (p = .33): a difference of −0.6 is still possible, even though the
        estimate, −0.32, is closer to 0 than to −0.5. The result is inconclusive: a Type 2 error and
        a true negative cannot be told apart. With 200 per group and the same means, the interval
        [−0.50, −0.14] just excludes −0.5 (p = .048) and also excludes 0: an effect, but one too
        small to matter. Like R’s t.test, TOSTER uses Welch’s test by default.
      </p>
      <Curves
        series={[
          {
            label: `difference = ${fmt(-data.bound, 2)}`,
            x: tnull.x,
            y: tnull.lower,
            pattern: 'dash',
          },
          { label: `difference = ${fmt(data.bound, 2)}`, x: tnull.x, y: tnull.upper },
        ]}
        markers={[
          {
            x: -data.bound + tc * res.se,
            y: 0,
            label: 'critical',
          },
          {
            x: res.diff,
            y: dtCentral((res.diff - data.bound) / res.se, res.df) / res.se,
            label: 'observed',
          },
        ]}
        lo={tnull.x[0]}
        hi={tnull.x[tnull.x.length - 1]}
        xLabel="mean difference"
        yLabel="density"
        title="The t distributions behind the two one-sided tests, centred on the bounds"
      />

      <h3>Reporting</h3>
      <p>
        Report the one-sided test with the larger p-value: if it rejects its bound, so does the
        other. Always give the equivalence range: “no meaningful effect” means something different
        for bounds of d = ±0.9 than for d = ±0.2. Avoid “no effect”, “absent”, “similar” or
        “comparable”: smaller effects than the bounds have not been rejected. A neutral wording: “we
        rejected effects more extreme than −0.2 and 0.2, so we can act (with error rate alpha) as if
        the effect, if any, is less extreme.” Set bounds in raw units where you can: bounds in d
        have to be translated with the <em>observed</em> SD, which biases the test (TOSTER warns
        about it).
      </p>

      <h3>Minimum effect tests</h3>
      <p>
        The fourth preset (difference 0.86, 200 per group) has its whole 90% interval, [0.68, 1.04],
        above 0.5: effects smaller than the smallest effect of interest are rejected (p = .0005), so
        the effect is large enough to matter. Combining a minimum effect test with an equivalence
        test always gives an informative answer, with enough data: either the effects too small to
        matter or the effects large enough to matter are rejected. If the true effect sits exactly
        on the bound, neither can (correctly) be rejected.
      </p>

      <h3>Power for an equivalence test</h3>
      <p>
        Power depends on alpha, n, the bounds and the true effect. It is usual to assume a true
        effect of 0, but if a small effect is expected, assume it: the n will be larger, and honest.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Bound Δ"
          value={pow.bound}
          min={0.1}
          max={1.5}
          step={0.05}
          onChange={(v) => setPow((p) => ({ ...p, bound: v, delta: Math.min(p.delta, v * 0.9) }))}
        />
        <Slider
          label="True difference δ"
          value={pow.delta}
          min={0}
          max={pow.bound * 0.9}
          step={0.01}
          onChange={(v) => setPow((p) => ({ ...p, delta: v }))}
        />
        <Slider
          label="SD"
          value={pow.sd}
          min={0.5}
          max={2}
          step={0.05}
          onChange={(v) => setPow((p) => ({ ...p, sd: v }))}
        />
        <Slider
          label="Desired power"
          value={pow.power}
          min={0.5}
          max={0.99}
          step={0.01}
          onChange={(v) => setPow((p) => ({ ...p, power: v }))}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={pow.oneSided}
            onChange={(e) => setPow((p) => ({ ...p, oneSided: e.target.checked }))}
          />
          <span>One-sided (lower bound at −5)</span>
        </label>
      </div>
      <Curves
        series={[{ label: 'power', ...powerCurve }]}
        markers={[
          {
            x: Math.ceil(needed),
            y: tostPower(Math.ceil(needed), pow.delta, pow.sd, low, pow.bound),
            label: `n = ${Math.ceil(needed)}`,
          },
        ]}
        lo={3}
        hi={maxN}
        yMax={1}
        xLabel="n per group (two one-sided Student t-tests, alpha .05)"
        yLabel="power"
        title={`n = ${fmt(needed, 1)} per group, so ${Math.ceil(needed)}`}
      />
      <p>
        For bounds of ±0.5 (SD 1) and a true difference of 0, 90% power needs 88 per group; a true
        difference of 0.1 needs 109; a one-sided test, 70. TOSTER’s power_t_TOST computes this
        exactly (Owen’s Q); here the same probability is one integral over the sample SD. Power for
        TOST can fall below alpha, even to 0: with small samples the interval is wider than the
        range and can never fit inside it.
      </p>

      <h3>The Bayesian ROPE, and which interval</h3>
      <p>
        Kruschke’s <em>region of practical equivalence</em> procedure checks whether the highest
        density interval of the posterior lies inside the equivalence range. With a uniform prior
        and the same interval width it gives the same answer as TOST; with the broad default prior
        of the BEST package the answers are very close (Lakens’s example: 90% HDI −0.06 to 0.39 vs
        95% CI −0.07 to 0.36). Its real advantage is that it can use prior information.
      </p>
      <p>
        For TOST the width follows from alpha: a 100 − 2α% interval (90% for α = .05). Both tests
        must be significant (intersection–union), so no correction for two tests is needed. For an
        HDI there is no such principle (95%? McElreath’s 89% because it is prime?); either compute
        its error rates, or show the whole posterior and make no claim.
      </p>

      <h3>The smallest effect size of interest</h3>
      <p>
        An equivalence test needs a SESOI, and so does a falsifiable prediction: if an effect of d =
        0.001 still “supports” a theory, no study can ever contradict it. Five ways to set it:
      </p>
      <ul>
        <li>
          <strong>Theory.</strong> Burriss et al. predicted that men see the redder skin of women in
          their fertile phase. The skin did get redder, but by less than the just-noticeable
          difference: the hypothesis was falsified.
        </li>
        <li>
          <strong>Anchors.</strong> Ask people at the second measurement whether they changed a
          little. On the PANAS that was 0.26 to 0.28 scale points (Anvari and Lakens), so a SESOI of
          0.3; on the Beck Depression Inventory, a 17.5% reduction.
        </li>
        <li>
          <strong>Cost–benefit.</strong> Training for drivers over 75 ($247.50) pays off as long as
          it cuts collisions by 25%. An intervention costing $20 a year against eye irritation
          valued at $40 a day must save at least 0.5 days.
        </li>
        <li>
          <strong>Small telescopes</strong> (Simonsohn): the effect the original study had 33% power
          to detect. Planets visible through a small telescope should be visible through a bigger
          one.
        </li>
        <li>
          <strong>The minimal statistically detectable effect</strong> of the original study: an
          effect that could not have been significant there was presumably not what the authors were
          looking for.
        </li>
      </ul>

      <h3>Small telescopes</h3>
      <p>
        Twenty people guess the coins in a jar holding 500: mean 550, SD 100, t(19) = 2.24, p =
        .0375, d = 0.5. For a replication, the SESOI is the d that a two-sided one-sample test of 20
        had 33% power for: 0.358. All effects below it, including large effects in the opposite
        direction, count as a failure to replicate: a one-sided equivalence (inferiority) test. With
        2.5 times the original n and a true effect of 0, that test has about 80% power.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Original n (per group)"
          value={tel.n}
          min={5}
          max={500}
          step={1}
          digits={0}
          onChange={(v) => setTel((t) => ({ ...t, n: v }))}
        />
        {(['one', 'two', 'r'] as const).map((d) => (
          <label key={d} className="check">
            <input
              type="radio"
              name="telescope-design"
              checked={tel.design === d}
              onChange={() => setTel((t) => ({ ...t, design: d }))}
            />
            <span>{d === 'one' ? 'one sample' : d === 'two' ? 'two groups' : 'correlation'}</span>
          </label>
        ))}
      </div>
      <Formula>
        SESOI {tel.design === 'r' ? 'r' : 'd'}
        <sub>33%</sub> = {fmt(sesoi, 3)}
        {replicationPower !== null &&
          `; a replication of ${replication} has ${fmt(100 * replicationPower, 1)}% power to reject it when the true effect is 0`}
      </Formula>
      <p>
        Zhong and Liljenquist’s original study (30 per group, d = 0.53) had 33% power for d = 0.401.
        Simonsohn’s plot shows a first replication too small to say anything, and a second, larger
        one that rejects 0.401. Don’t make 2.5 × n a habit: for a huge original study, d₃₃ is tiny
        and not interesting.
      </p>

      <h3>The minimal statistically detectable effect</h3>
      <p>
        With n per group and alpha fixed, only observed effects beyond the critical d are
        significant (lesson 7). With 86 per group the critical t is 1.974; with 50 per group the
        critical d is 0.40. A true d = 0.2 still gives an observed d above 0.40 in{' '}
        {fmt(100 * tTestPower(50, 0.2), 2)}% of studies, which, published selectively, overestimate
        the effect. As a SESOI for a replication, the critical d of the original study is close to
        the effect it had 50% power for, a bit larger than the small telescopes’ d₃₃.
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={msde.n}
          min={5}
          max={200}
          step={1}
          digits={0}
          onChange={(v) => setMsde((m) => ({ ...m, n: v }))}
        />
        <Slider
          label="Alpha"
          value={msde.alpha}
          min={0.005}
          max={0.1}
          step={0.005}
          digits={3}
          onChange={(v) => setMsde((m) => ({ ...m, alpha: v }))}
        />
      </div>
      <Formula>
        critical d = {fmt(crit, 3)}; for three groups of {msde.n}, critical η²p ={' '}
        {fmt(etaFromF(qf(1 - msde.alpha, 2, 3 * (msde.n - 1)), 2, 3 * (msde.n - 1)), 3)}
      </Formula>
      <p>
        The same idea answers a resource question: if a research line always uses one-sample tests
        of at most 100, which have 80% power for d = 0.28, then rejecting d = 0.28 shows that the
        field needs bigger samples, without testing any theory.
      </p>

      <h3>Equivalence for any test</h3>
      <p>
        Any 1 − 2α interval can be compared with the bounds. Hyde et al. found grade 2 gender
        differences in mathematics of d = 0.06 (SE 0.003) across 7 million students. Against bounds
        of ±0.1 at alpha .01 the 98% interval is [{fmt(hyde.ci[0], 3)}, {fmt(hyde.ci[1], 3)}]:
        inside the bounds, and away from 0. Different from zero, too small to matter.
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="The 90% CI around a mean difference falls just within bounds of −0.4 to 0.4. If the bounds become −0.3 to 0.3 (same estimate and SD), what does the equivalence test need to be significant?"
        options={[
          'A larger effect size',
          'A lower alpha level',
          'A larger sample size',
          'Lower power',
        ]}
        correct={2}
        explanation="A narrower range needs a narrower interval: more data."
      />
      <MultipleChoice
        n={2}
        question="Why is it wrong to conclude there is no effect when an equivalence test is significant?"
        options={[
          'An equivalence test is about the data, not about the presence of an effect',
          'It could be a Type 1 error, so conclude no effect or a Type 1 error',
          'It rejects effects as large as the SESOI or larger; a small non-zero effect is not rejected',
          'We conclude no effect when the equivalence test is non-significant',
        ]}
        correct={2}
        explanation="Effects smaller than the bounds remain possible."
      />
      <MultipleChoice
        n={3}
        question="Paper textbook m = 7.35 (SD 1.15, n = 50), online m = 7.13 (SD 1.21, n = 50), bounds ±0.5, alpha .05. Use the calculator’s ‘Textbooks’ preset. What do the authors conclude?"
        options={[
          'Reject 0 and reject effects as large as the SESOI',
          'Not reject 0, reject effects as large as the SESOI',
          'Reject 0, not reject effects as large as the SESOI',
          'Not reject 0, not reject effects as large as the SESOI',
        ]}
        correct={3}
        explanation="t-test p = .35; the test against 0.5 has p = .12. Inconclusive."
      />
      <MultipleChoice
        n={4}
        question="The same means and SDs with 150 per group?"
        options={[
          'Reject 0 and reject effects as large as the SESOI',
          'Not reject 0, reject effects as large as the SESOI',
          'Reject 0, not reject effects as large as the SESOI',
          'Not reject 0, not reject effects as large as the SESOI',
        ]}
        correct={1}
        explanation="t-test p = .11; the larger one-sided p is .020."
      />
      <MultipleChoice
        n={5}
        question="And with 500 per group?"
        options={[
          'Reject 0 and reject effects as large as the SESOI',
          'Not reject 0, reject effects as large as the SESOI',
          'Reject 0, not reject effects as large as the SESOI',
          'Not reject 0, not reject effects as large as the SESOI',
        ]}
        correct={0}
        explanation="t-test p = .003, the larger one-sided p < .001: statistically different from 0, practically insignificant."
      />
      <MultipleChoice
        n={6}
        question="Power of the test in question 3 if the true difference is 0 and the true SD is 1.2 (50 per group, bounds ±0.5)?"
        options={['0.00', '0.05', '0.33', '0.40']}
        correct={2}
        explanation={`power_t_TOST: ${fmt(tostPower(50, 0, 1.2, -0.5, 0.5), 4)}.`}
      />
      <MultipleChoice
        n={7}
        question="And with 15 per group?"
        options={['0.00', '0.05', '0.33', '0.40']}
        correct={0}
        explanation={`${fmt(tostPower(15, 0, 1.2, -0.5, 0.5), 5)}: the interval is almost never narrow enough.`}
      />
      <MultipleChoice
        n={8}
        question="Power of a null hypothesis test is never below 5%. Why can power of a two-sided equivalence test be lower than alpha?"
        options={[
          'Its Type 1 error rate is not bounded at 5%',
          'The hypotheses are reversed, so the Type 2 error rate has no lower bound',
          'The interval must fall between the bounds, and with small samples it is too wide to fit',
          'It is based on an interval, not a p-value',
        ]}
        correct={2}
        explanation="If the interval is wider than the range, equivalence is impossible."
      />
      <MultipleChoice
        n={9}
        question="n per group for 90% power, true difference 0, SD 1.2, bounds ±0.5?"
        options={['100', '126', '200', '252']}
        correct={1}
        explanation={`${fmt(tostSampleSize(0.9, 0, 1.2, -0.5, 0.5), 2)}, rounded up.`}
      />
      <MultipleChoice
        n={10}
        question="The same, but a true difference of 0.1 expected?"
        options={['117', '157', '314', '3118']}
        correct={1}
        explanation={`${fmt(tostSampleSize(0.9, 0.1, 1.2, -0.5, 0.5), 2)}, rounded up.`}
      />
      <MultipleChoice
        n={11}
        question="Bounds of ±0.1 (true difference 0, SD 1.2, 90% power)?"
        options={['117', '157', '314', '3118']}
        correct={3}
        explanation="Rejecting tiny effects takes as much data as detecting them."
      />
      <MultipleChoice
        n={12}
        question="Grade 2 in Hyde et al.: d = 0.06, SE 0.003, bounds ±0.1, alpha .01. Conclusion?"
        options={[
          'Reject 0 and reject effects as large as the SESOI',
          'Not reject 0, reject effects as large as the SESOI',
          'Reject 0, not reject effects as large as the SESOI',
          'Not reject 0, not reject effects as large as the SESOI',
        ]}
        correct={0}
        explanation="The 98% interval [0.053, 0.067] excludes 0 and lies inside ±0.1."
      />
      <MultipleChoice
        n={13}
        question="Small telescopes SESOI for an original independent t-test with 20 per group, alpha .05?"
        options={[
          'd = 0.25 (power .33) or 0.26 (1/3)',
          'd = 0.33 or 0.34',
          'd = 0.49 or 0.50',
          'd = 0.71 or 0.72',
        ]}
        correct={2}
        explanation={`${fmt(smallTelescopeD(20, 0.33), 4)} and ${fmt(smallTelescopeD(20, 1 / 3), 4)}.`}
      />
      <MultipleChoice
        n={14}
        question="An original correlation study had 150 participants. Small telescopes SESOI (two-sided, alpha .05)?"
        options={[
          'r = 0.124 or 0.125',
          'r = 0.224 or 0.225',
          'r = 0.226 or 0.227',
          'r = 0.402 or 0.403',
        ]}
        correct={0}
        explanation={`${fmt(smallTelescopeR(150, 0.33), 4)} and ${fmt(smallTelescopeR(150, 1 / 3), 4)} (power check: ${fmt(correlationPower(150, smallTelescopeR(150, 1 / 3)), 3)}).`}
      />
      <MultipleChoice
        n={15}
        question="And with 15,000 participants?"
        options={[
          'r = 0.0124 or 0.0125',
          'r = 0.0224 or 0.0225',
          'r = 0.0226 or 0.0227',
          'r = 0.0402 or 0.0403',
        ]}
        correct={0}
        explanation="Hardly a theoretically interesting correlation: here the small telescopes are not much use."
      />
      <MultipleChoice
        n={16}
        question="A well-powered replication with a small-telescopes SESOI of d = 0.35 finds no significant effect and rejects d ≥ 0.35. The correct interpretation?"
        options={[
          'There is no effect',
          'We reject effects anyone would find theoretically meaningful',
          'We cannot reject effects anyone would find practically relevant',
          'We reject effects the original study had 33% power to detect',
        ]}
        correct={3}
        explanation="That is all the small telescopes SESOI means."
      />
      <MultipleChoice
        n={17}
        question="Which statement about the critical d is true? (Try the slider above, or lesson 7.)"
        options={[
          'It depends on n per group and the true effect, not on alpha',
          'It depends on n per group and alpha, not on the true effect',
          'It depends on alpha and the true effect, not on n',
          'It depends on n, alpha and the true effect',
        ]}
        correct={1}
        explanation="The critical value is fixed before any data, by the design."
      />
      <MultipleChoice
        n={18}
        question="18 per group, alpha .01: the smallest effect that could have been significant?"
        options={['d = 0.47', 'd = 0.56', 'd = 0.91', 'd = 1']}
        correct={2}
        explanation={`critical d = ${fmt(criticalDifference(18, 0.01), 3)}.`}
      />
      <MultipleChoice
        n={19}
        question="You expect d = 0.5, use alpha .05 and collect 30 per group. Which is true?"
        options={[
          'You have low power for all possible effect sizes',
          'Observed effects of d = 0.5 are significant 5% of the time',
          'Observed effects of d = 0.5 are never significant',
          'Observed effects of d = 0.5 are significant',
        ]}
        correct={2}
        explanation={`The critical d is ${fmt(criticalDifference(30, 0.05), 3)}, above 0.5.`}
      />
      <MultipleChoice
        n={20}
        question="Three groups of 14, alpha .05: which observed η²p can be significant?"
        options={['Only above 0.11', 'Only above 0.13', 'Only above 0.14', 'Only above 0.16']}
        correct={2}
        explanation={`F(2, 39) at .05 is ${fmt(qf(0.95, 2, 39), 3)}, so the critical η²p is ${fmt(etaFromF(qf(0.95, 2, 39), 2, 39), 4)}, and Lakens’s own app prints “> 0.14”. His answer key says 0.13, which is what 15 per group give.`}
      />
      <MultipleChoice
        n={21}
        question="With the minimal statistically detectable effect as SESOI (d = 0.35), a well-powered replication rejects d ≥ 0.35. The correct interpretation?"
        options={[
          'There is no effect',
          'We reject effects anyone would find theoretically meaningful',
          'We reject effects anyone would find practically relevant',
          'We reject effects that could have been significant in the original study',
        ]}
        correct={3}
        explanation="Again, only what the SESOI was defined as."
      />
      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        9, “Equivalence testing and interval hypotheses” (
        <a
          href="https://lakens.github.io/statistical_inferences/09-equivalencetest.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the calculators are our own,
        recomputed to match TOSTER and pwr.
      </Source>
    </>
  );
}
