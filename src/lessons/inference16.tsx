// Statistical inference, lesson 16: replication studies, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 17. The Reproducibility Project, direct and conceptual replications, testing an original against a
// replication (the difference test, significance, small telescopes), Fisher's two correlations, one study at 0.0025
// against two at 0.05, hidden moderators and Many Labs 5. The chapter has no test-yourself section, so the questions
// here are our own.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import { pnorm } from '../engine/stats';
import { smallTelescopeD } from './inference';
import {
  ALPHA_RATIOS,
  RATIO_D,
  correlationDifference,
  correlationDifferenceN,
  effectDifference,
  interval,
  oneOrTwoStudies,
  sampleSizePerGroup,
  smallTelescopes,
  smdFromD,
} from './replication';
import { Curves, Formula, Intervals, MultipleChoice, Slider, Source } from './widgets';

const pText = (p: number) => (p < 0.001 ? 'p < .001' : `p = ${fmt(p, 3)}`);

const POWERS = ['70', '80', '90', '95'] as const;
type PowerKey = (typeof POWERS)[number];

/** Lakens's two-test reading of a replication: significance against 0 and the difference from the original. */
function verdict(replicationSignificant: boolean, differs: boolean): string {
  if (replicationSignificant && !differs)
    return 'replicated: significant, and not different from the original';
  if (!replicationSignificant && differs)
    return 'not replicated: not significant, and smaller than the original';
  if (!replicationSignificant) return 'inconclusive: neither test is significant';
  return 'significant, but smaller than the original: replicated or not?';
}

export function Inference16() {
  const [study, setStudy] = useState({ d1: 0.6, n1: 30, d2: 0, n2: 100 });
  const [cor, setCor] = useState({ r1: '0.6', n1: '20', r2: '0.8', n2: '25' });
  const [sides, setSides] = useState<1 | 2>(2);
  const [plan, setPlan] = useState<{ d: number; power: PowerKey }>({ d: 0.5, power: '80' });

  const original = smdFromD(study.d1, study.n1, study.n1);
  const replication = smdFromD(study.d2, study.n2, study.n2);
  const difference = effectDifference(original, replication);
  const repZ = replication.yi / Math.sqrt(replication.vi);
  const repP = 2 * pnorm(-Math.abs(repZ));
  const d33 = smallTelescopeD(study.n1, 0.33);
  const telescope = smallTelescopes(replication, d33);
  const ci1 = interval(original);
  const ci2 = interval(replication);

  const r = [cor.r1, cor.n1, cor.r2, cor.n2].map(Number);
  const corValid =
    r.every((v) => Number.isFinite(v)) &&
    Math.abs(r[0]) < 1 &&
    Math.abs(r[2]) < 1 &&
    r[1] > 3 &&
    r[3] > 3 &&
    r[0] !== r[2];
  const corTest = corValid ? correlationDifference(r[0], r[1], r[2], r[3]) : null;
  const corN = corValid ? correlationDifferenceN(r[0], r[2], 0.9) : NaN;

  const power = Number(plan.power) / 100;
  const sizes = useMemo(() => {
    const low = Math.ceil(sampleSizePerGroup(plan.d, power, 0.0025, sides));
    const high = Math.ceil(sampleSizePerGroup(plan.d, power, 0.05, sides));
    return { one: 2 * low, each: 2 * high, ratio: oneOrTwoStudies(plan.d, power, sides).ratio };
  }, [plan.d, power, sides]);

  return (
    <>
      <blockquote>
        If one knows something to be true, he is in a position to predict; where prediction is
        impossible there is no knowledge.
        <br />— De Groot (1969), <em>Methodology</em>, p. 89
      </blockquote>
      <p>
        In 2015, 270 authors published replications of 100 psychology studies from 2008. Of the
        originals, 97 were significant; with an estimated 92% power, about 97 × 0.92 = 89
        replications should have been significant if the original effects were as large as reported.
        Only 35 of the 97 were, a replication rate of 36%. The authors concluded that they had
        established zero effects as true and zero as false: a single study almost never settles a
        question. (Lakens notes the project replicated studies, so it should have been called the
        Replication Project: Psychology; <strong>reproducibility</strong> means reanalysing the same
        data.)
      </p>
      <p>
        A <strong>direct replication</strong> stays as close to the original as possible; a{' '}
        <strong>conceptual replication</strong> varies it on purpose to test generality. Popper’s
        “practical falsification” needs replication: any single study can show a fluke, but flukes
        are not reproducible at will. A failed direct replication has three readings: a Type 2 error
        in the replication, a Type 1 error in the original, or an auxiliary assumption (left in the
        ceteris paribus clause) that matters after all. A failed conceptual replication is a gamble
        (Sidman): it cannot tell which. Replication-and-extension studies keep the original effect
        as a baseline and add new conditions.
      </p>

      <h3>Did it replicate?</h3>
      <p>
        Lakens’s example: an original study found <em>d</em> = 0.6 with 30 per group; a
        preregistered replication found 0 with 100 per group. The most direct test asks whether the
        two effect sizes differ:
      </p>
      <Formula>
        Z<sub>diff</sub> = (δ₁ − δ₂) / √(V<sub>δ₁</sub> + V<sub>δ₂</sub>)
      </Formula>
      <Slider
        label="Original d"
        value={study.d1}
        min={0}
        max={1.5}
        step={0.05}
        onChange={(v) => setStudy((s) => ({ ...s, d1: v }))}
      />
      <Slider
        label="Original n per group"
        digits={0}
        value={study.n1}
        min={10}
        max={200}
        step={5}
        onChange={(v) => setStudy((s) => ({ ...s, n1: v }))}
      />
      <Slider
        label="Replication d"
        value={study.d2}
        min={-0.5}
        max={1.5}
        step={0.05}
        onChange={(v) => setStudy((s) => ({ ...s, d2: v }))}
      />
      <Slider
        label="Replication n per group"
        digits={0}
        value={study.n2}
        min={10}
        max={1000}
        step={10}
        onChange={(v) => setStudy((s) => ({ ...s, n2: v }))}
      />
      <Intervals
        rows={[
          { label: 'Original', est: original.yi, lo: ci1[0], hi: ci1[1] },
          { label: 'Replication', est: replication.yi, lo: ci2[0], hi: ci2[1] },
        ]}
        reference={0}
        bounds={[d33]}
        lo={-1}
        hi={2}
        xLabel="Hedges’ g (95% CI); the line is d33"
        title="Original and replication effect sizes"
        labelWidth={84}
      />
      <Formula>
        g₁ = {fmt(original.yi, 4)} (V {fmt(original.vi, 4)}), g₂ = {fmt(replication.yi, 4)} (V{' '}
        {fmt(replication.vi, 4)}); Z<sub>diff</sub> = {fmt(difference.z, 3)}, {pText(difference.p)}
      </Formula>
      <p className="lesson-report">
        Difference test: {pText(difference.p)} (metafor’s heterogeneity test, Q ={' '}
        {fmt(difference.z * difference.z, 3)}, gives the same <em>p</em>). Replication against 0:{' '}
        {pText(repP)}. Reading: <strong>{verdict(repP < 0.05, difference.p < 0.05)}</strong>.
      </p>
      <p>
        In the example the difference is only just significant (<em>p</em> = .048) despite a large
        difference and a large replication: the original’s variance is part of the test, so small
        originals give low power. A replication estimate even slightly above 0, which happens half
        the time when the true effect is 0, would leave the difference non-significant. Morey and
        Lakens called this “Why most of psychology is statistically unfalsifiable”. Requiring both
        tests (significant against 0, no significant difference) is coherent, but most failed
        replications end up inconclusive.
      </p>
      <p>
        A large replication can also find a significant but tiny effect: McCarthy and colleagues
        replicated a hostility-priming effect of <em>d</em> = 3.01 and found <em>d</em> = 0.06, 95%
        CI [0.01, 0.12], an effect that would need 4,362 per condition to study with 80% power. Test
        replications against a smallest effect size of interest (an equivalence test), ideally
        agreed with the original authors, as in Morey and colleagues’ 50 ms bound for the
        action-sentence compatibility effect.
      </p>

      <h3>Small telescopes</h3>
      <p>
        Leaving the original’s uncertainty out, an <strong>inferiority test</strong> asks whether
        the replication’s 90% interval excludes a conservative effect. Simonsohn’s small telescopes
        use d33, the effect the original had 33% power to detect: here {fmt(d33, 3)} for {study.n1}{' '}
        per group. The replication’s 95% interval ends at {fmt(ci2[1], 3)} and its 90% interval at{' '}
        {fmt(telescope.upper, 3)}, so d33 is{' '}
        <strong>{telescope.rejected ? 'rejected' : 'not rejected'}</strong>.
      </p>
      <p>
        The smaller the original study, the larger d33 and the easier it is to reject: the opposite
        of the difference test. The 33% is arbitrary; a smallest effect size of interest, or one
        above the crud factor (Ferguson’s <em>r</em> = 0.1), is better. Pooling original and
        replication in a meta-analysis and testing against 0 is no remedy when the original is
        inflated by publication bias.
      </p>

      <h3>Two correlations</h3>
      <p>
        Fisher (1925): is <em>r</em> = 0.6 from 20 pairs different from <em>r</em> = 0.8 from 25
        pairs? Transform both to Fisher’s z and divide the difference by √(1/(n₁ − 3) + 1/(n₂ − 3)).
      </p>
      <div className="lesson-controls">
        {(
          [
            ['r1', 'r₁'],
            ['n1', 'n₁'],
            ['r2', 'r₂'],
            ['n2', 'n₂'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}{' '}
            <input
              aria-label={label}
              className="lesson-text lesson-number"
              inputMode="decimal"
              value={cor[key]}
              onChange={(e) => setCor((c) => ({ ...c, [key]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      {corTest ? (
        <Formula>
          z₁ = {fmt(corTest.z1, 4)}, z₂ = {fmt(corTest.z2, 4)}, σ = {fmt(corTest.se, 4)}; z ={' '}
          {fmt(corTest.z, 3)}, {pText(corTest.p)}; 90% power needs {Math.ceil(corN)} per group
        </Formula>
      ) : (
        <p>Enter correlations between −1 and 1 that differ, and more than 3 pairs each.</p>
      )}
      <p>
        Fisher’s example gives z = −1.256, <em>p</em> = .209; pwrss and G*Power need 131 pairs in
        each study to detect this difference with 90% power.
      </p>

      <h3>One study at 0.0025 or two at 0.05?</h3>
      <p>
        Two studies at 0.05 have the same Type 1 error rate as one at 0.05 × 0.05 = 0.0025. But no
        one can predict how important a claim will become, nor agree on one error rate for everyone:
        replications let the community lower the error rate when a claim turns out to matter.
        Independent replications also check systematic errors (a weighing scale that stops at 150
        kilo, an experimenter’s bias), as CERN does with different detectors. In sample size, the
        answer depends on power and on the direction of the test:
      </p>
      <div className="lesson-controls" role="radiogroup" aria-label="Test">
        {([2, 1] as const).map((s) => (
          <label key={s}>
            <input type="radio" checked={sides === s} onChange={() => setSides(s)} />{' '}
            {s === 2 ? 'Two-sided' : 'One-sided'}
          </label>
        ))}
      </div>
      <Curves
        series={POWERS.map((p, i) => ({
          label: `${p}% power`,
          x: RATIO_D,
          y: ALPHA_RATIOS[sides][p],
          pattern: (['solid', 'dash', 'dot', 'solid'] as const)[i],
        }))}
        markers={[{ x: plan.d, y: sizes.ratio, label: `${fmt(sizes.ratio, 3)}` }]}
        xLabel="Effect size (d)"
        yLabel="Ratio 0.0025 to 2 × 0.05"
        title="Sample size of one study at 0.0025 relative to two at 0.05"
        lo={0}
        hi={3}
        yMin={0.8}
        yMax={1.2}
      />
      <Slider
        label="Effect size d"
        digits={1}
        value={plan.d}
        min={0.1}
        max={3}
        step={0.1}
        onChange={(v) => setPlan((p) => ({ ...p, d: v }))}
      />
      <label className="lesson-controls">
        Power{' '}
        <select
          className="lesson-text"
          value={plan.power}
          onChange={(e) => setPlan((p) => ({ ...p, power: e.target.value as PowerKey }))}
        >
          {POWERS.map((p) => (
            <option key={p} value={p}>
              {p}%
            </option>
          ))}
        </select>
      </label>
      <p className="lesson-report">
        One study at 0.0025: {sizes.one} in total; two at 0.05: 2 × {sizes.each} = {2 * sizes.each}.
        Ratio {fmt(sizes.one / (2 * sizes.each), 2)};{' '}
        {sizes.one <= 2 * sizes.each
          ? `the single study saves ${2 * sizes.each - sizes.one}`
          : `two studies save ${sizes.one - 2 * sizes.each}`}
        .
      </p>
      <p>
        At <em>d</em> = 0.5 and 80% power, two-sided: 244 against 2 × 128 (ratio 0.95, 12 saved by
        one study); one-sided: 218 against 2 × 102 (ratio 1.07, 14 saved by two studies). A
        fixed-effect meta-analysis of two direct replications has the power of one study twice the
        size, so analysed that way the choice does not matter. Since replications should be
        directional and bring independent checks, Lakens leans towards two studies, provided all are
        shared whatever the outcome.
      </p>
      <p>
        Our aside: “the same power” means each study has 80% power. Requiring both studies to be
        significant, the chance that two true-effect studies both succeed is 0.8 × 0.8 = 0.64; the
        meta-analysis avoids that loss.
      </p>
      <p>
        Note: in Lakens’s figure code the column <code>n_05</code> lists <code>n_95_05</code> twice
        and omits <code>n_90_05</code>; the column is not plotted, so the figure is unaffected.
      </p>

      <h3>Hidden moderators and Many Labs 5</h3>
      <p>
        Hidden moderators are easy to propose and hard to test. Galileo, on Babylonians said to cook
        eggs by whirling them in slings: “since we lack nothing except being Babylonians, then being
        Babylonian is the cause of the egg hardening.” Many Labs 5 (Ebersole and colleagues, 172
        researchers) replicated 10 RP:P studies whose authors had raised concerns, both with the
        RP:P protocol and with a protocol revised after their feedback. Six were clear
        non-replications in which the concerns did not matter. Only one protocol difference was
        significant (Payne and colleagues), and there the revision moved the effect further from the
        original:
      </p>
      <Formula>
        r = 0.05 (n = 545) against r = −0.16 (n = 558): Q ={' '}
        {fmt(
          effectDifference(
            { yi: Math.atanh(0.05), vi: 1 / 542 },
            { yi: Math.atanh(-0.16), vi: 1 / 555 },
          ).z ** 2,
          2,
        )}
        , <em>p</em> = .0005
      </Formula>
      <p>
        Original authors had little success predicting which auxiliary hypotheses matter.
        Replications remain rare because novelty is rewarded (Mack, 1951: more thrill in blazing a
        trail than in checking the pioneer’s work); JPSP once desk-rejected Bem replications (“We
        don’t want to be the Journal of Bem Replication”), but Registered Reports, APA reporting
        standards for replications and replication grants now help.
      </p>

      <h3>Test yourself</h3>
      <p>
        The chapter has no test-yourself section; these questions are our own, written from its
        text.
      </p>
      <MultipleChoice
        n={1}
        question="A replication of d = 0.6 (30 per group) finds d = 0.1 with 100 per group. Is the difference significant?"
        options={['Yes', 'No']}
        correct={1}
        explanation={`Z = ${fmt(effectDifference(smdFromD(0.6, 30, 30), smdFromD(0.1, 100, 100)).z, 3)}, ${pText(effectDifference(smdFromD(0.6, 30, 30), smdFromD(0.1, 100, 100)).p)}: the original’s large variance keeps the test weak.`}
      />
      <MultipleChoice
        n={2}
        question="Why does a smaller original study make the small-telescopes test easier to pass?"
        options={[
          'Its d33 is larger, so the replication can reject it more easily',
          'Its variance enters the test',
          'Its p-value is lower',
        ]}
        correct={0}
        explanation={`d33 is ${fmt(smallTelescopeD(20, 0.33), 2)} for 20 per group but ${fmt(smallTelescopeD(100, 0.33), 2)} for 100.`}
      />
      <MultipleChoice
        n={3}
        question="A replication is not significant but also not significantly different from the original. What do we conclude?"
        options={['Replicated', 'Not replicated', 'Inconclusive']}
        correct={2}
        explanation="Neither test is informative; this is the common outcome Morey and Lakens warn about."
      />
      <MultipleChoice
        n={4}
        question="What does an independent replication add over a self-replication?"
        options={[
          'A lower Type 1 error rate only',
          'A check on systematic errors (measures, experimenters) as well as a lower error rate',
          'Nothing',
        ]}
        correct={1}
        explanation="Systematic errors do not average out when the same lab repeats a study."
      />
      <MultipleChoice
        n={5}
        question="With one-sided tests at 80% power, which needs fewer participants in total?"
        options={['One study at 0.0025', 'Two studies at 0.05']}
        correct={1}
        explanation="At d = 0.5: 218 for one study against 204 for two (ratio 1.07)."
      />
      <MultipleChoice
        n={6}
        question="Fisher’s test of r = 0.6 (20 pairs) against r = 0.8 (25 pairs) gives p = .209. What does this show?"
        options={[
          'The correlations are equal',
          'The data cannot show a difference; 131 pairs each would give 90% power',
          'The second correlation is a Type 1 error',
        ]}
        correct={1}
        explanation="A non-significant difference is not evidence of no difference."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        17, “Replication studies” (
        <a
          href="https://lakens.github.io/statistical_inferences/17-replication.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the calculators and questions
        are our own.
      </Source>
    </>
  );
}
