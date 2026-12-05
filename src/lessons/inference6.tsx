// Statistical inference, lesson 6: confidence intervals, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 7. What 95% means (many simulated intervals), the link with p-values, the interval for a mean and the
// prediction interval, overlapping intervals, capture percentages, intervals around a standard deviation and what they
// do to a power analysis, and intervals around Cohen's d.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import {
  capture,
  dInterval,
  meanInterval,
  predictionInterval,
  sampleIntervals,
  sdInterval,
  tCrit,
  tTestSampleSize,
} from './inference';
import { tTestP } from '../engine/stats';
import { Formula, Intervals, MultipleChoice, Slider, Source, type IntervalRow } from './widgets';

const MU = 100;
const SIGMA = 15;
const SHOWN = 50;
const LONG_RUN = 20000;

// Lakens's forest plots, recomputed with his chunks (metafor::escalc and rma, Hedges's g): set.seed(2238) for the
// text's plot, set.seed(229) for question 3
const FOREST_TEXT: IntervalRow[] = [
  { label: 'Study 1', est: 0.5314, lo: 0.12, hi: 0.9428 },
  { label: 'Study 2', est: 0.2984, lo: -0.0645, hi: 0.6613 },
  { label: 'Study 3', est: 0.6409, lo: 0.2075, hi: 1.0743 },
  { label: 'Study 4', est: 0.3528, lo: -0.0309, hi: 0.7365 },
  { label: 'FE model', est: 0.4377, lo: 0.2402, hi: 0.6353, kind: 'summary' },
];
const FOREST_Q3: IntervalRow[] = [
  { label: 'Study 1', est: 0.3532, lo: 0.0285, hi: 0.678 },
  { label: 'Study 2', est: 0.5453, lo: 0.1044, hi: 0.9862 },
  { label: 'Study 3', est: 0.1656, lo: -0.2022, hi: 0.5334 },
  { label: 'Study 4', est: 0.376, lo: 0.0264, hi: 0.7255 },
  { label: 'FE model', est: 0.3462, lo: 0.1642, hi: 0.5281, kind: 'summary' },
];

// Lakens's question 8 sample (set.seed(1000)): mean 94.265, interval [89.194, 99.335], so SD = half-width · √20 / t
const SEED_1000 = { m: 94.26496, sd: (5.07048 * Math.sqrt(20)) / 2.093024 };

const asRows = (ints: { mean: number; lo: number; hi: number }[], truth: number): IntervalRow[] =>
  ints.map((c) => ({
    est: c.mean,
    lo: c.lo,
    hi: c.hi,
    kind: c.lo < truth && c.hi > truth ? undefined : 'miss',
  }));

export function Inference6() {
  const [n, setN] = useState(5);
  const [level, setLevel] = useState(0.95);
  const [seed, setSeed] = useState(1);
  const [calc, setCalc] = useState({ m: 7.5, sd: 6.3, n: 20 });
  // (Lakens's 3 and 5.6 are rounded: his interval [0.49, 4.68] is centred on a difference of 2.585)
  const [yMean, setYMean] = useState(5.585);
  const [sdOv, setSdOv] = useState(5.28);
  const [sample, setSample] = useState(SEED_1000);
  const [pilot, setPilot] = useState({ n: 50, sd: 1.2 });
  const [smd, setSmd] = useState({ m1: 1.7, m2: 2.1, s1: 1.01, s2: 0.96, n1: 77, n2: 78 });

  const shown = sampleIntervals(n, MU, SIGMA, SHOWN, seed, level);
  const hits = shown.filter((c) => c.lo < MU && c.hi > MU).length;
  const longRun = useMemo(() => {
    const all = sampleIntervals(n, MU, SIGMA, LONG_RUN, 777, level);
    return all.filter((c) => c.lo < MU && c.hi > MU).length / LONG_RUN;
  }, [n, level]);
  const spread = (SIGMA / Math.sqrt(n)) * 6;

  const ci = meanInterval(calc.m, calc.sd, calc.n);
  const pi = predictionInterval(calc.m, calc.sd, calc.n);

  // two groups of 50, X = 3
  const nOv = 50;
  const ciX = meanInterval(3, sdOv, nOv);
  const ciY = meanInterval(yMean, sdOv, nOv);
  const diff = yMean - 3;
  const seDiff = sdOv * Math.sqrt(2 / nOv);
  const tDiff = diff / seDiff;
  const hwDiff = tCrit(0.05, 2 * nOv - 2) * seDiff;
  const pDiff = tTestP(tDiff, 2 * nOv - 2);
  const margin = ciX[1] - 3;
  const overlapShare = (ciX[1] - ciY[0]) / margin;

  const sampleCi = meanInterval(sample.m, sample.sd, 20);
  const captured = capture(sampleCi[0], sampleCi[1], MU, SIGMA, 20);

  const [sdLo, sdHi] = sdInterval(pilot.sd, pilot.n);
  const effect = 0.5;

  const sp = Math.sqrt(
    ((smd.n1 - 1) * smd.s1 ** 2 + (smd.n2 - 1) * smd.s2 ** 2) / (smd.n1 + smd.n2 - 2),
  );
  const d = (smd.m1 - smd.m2) / sp;
  const [dLo, dHi] = dInterval(d, smd.n1, smd.n2);

  return (
    <>
      <p>
        An estimate without its uncertainty is half a result. A confidence interval reports a range
        built so that, if all assumptions hold, 95% of such ranges contain the true value. Note who
        the 95% belongs to: the procedure, not your one interval.
      </p>

      <h3>Population and sample</h3>
      <p>
        A parameter describes the population, a statistic the sample. The twelve people who walked
        on the moon are a whole population: their average height is known, nothing to infer. When a
        sample covers much of a finite population, the standard error shrinks by the finite
        population correction √((N − n) / (N − 1)): 0.81 for 35 of 100 top athletes, 0 when everyone
        is measured.
      </p>

      <h3>What 95% means</h3>
      <p>
        Below are {SHOWN} samples of n people from a population with mean {MU} and SD {SIGMA}, each
        with its confidence interval. Intervals that miss the true mean are dashed.
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per sample"
          value={n}
          min={3}
          max={100}
          step={1}
          digits={0}
          onChange={setN}
        />
        <Slider
          label="Confidence"
          value={level}
          min={0.8}
          max={0.99}
          step={0.01}
          onChange={setLevel}
        />
        <button className="btn ghost" onClick={() => setSeed((s) => s + 1)}>
          New samples
        </button>
      </div>
      <Intervals
        rows={asRows(shown, MU)}
        reference={MU}
        lo={MU - spread}
        hi={MU + spread}
        rowHeight={6}
        xLabel="sample mean with its confidence interval"
        title={`${hits} of ${SHOWN} intervals contain ${MU}; of ${LONG_RUN.toLocaleString('en-US')} samples, ${fmt(100 * longRun, 1)}%`}
      />
      <p>
        In the long run {fmt(100 * level, 0)}% of the intervals contain the true mean, whatever n.
        Raise the confidence to 99%: the intervals get wider, but the means scatter just as much as
        before. Raise n from 5 to 50: the intervals narrow and the means cluster closer to {MU}.
      </p>

      <h3>One interval</h3>
      <p>
        Another study would give another interval. “We can be 95% confident our interval includes μ”
        is not right (Morey et al. 2016): a friend guesses 61 of 100 coin flips correctly, 95% CI
        [0.507, 0.706], and you are still more than 5% sure they were lucky and the true rate is
        0.5. After the data, a frequentist can only say this interval contains the parameter or does
        not. What an interval does show is <em>resolution</em>: M = 0.52 [0.49, 0.55] is precise
        enough if nobody cares about 0.05; [0.09, 0.95] is not if differences near 1 matter. Louis
        and Zeger suggest subscripts for tables: <sub>0.09</sub>0.52<sub>0.95</sub>.
      </p>

      <h3>Intervals and p-values</h3>
      <p>
        A two-sided test at alpha .05 is significant exactly when the 95% interval excludes the null
        value. Adjust the alpha and you must adjust the interval: with a correction to 0.05/3,
        report 98.33% intervals. A one-sided test has a one-sided interval. For F-tests, which are
        one-sided, report a 90% interval for η² (starting at 0 when not significant). The interval
        also tests other values: does it exclude 0.5, or lie wholly below it? That is the step to
        equivalence tests (lesson 8). In a forest plot, a study is significant when its line misses
        0:
      </p>
      <Intervals
        rows={FOREST_TEXT}
        reference={0}
        lo={-0.4}
        hi={1.4}
        rowHeight={24}
        xLabel="Hedges’s g with 95% CI"
        title="Lakens’s simulated meta-analysis of four studies (fixed effect)"
      />
      <p>
        Studies 1 and 3 are significant; the fixed-effect estimate (the diamond) combines all four,
        and its interval is narrower than any study’s.
      </p>

      <h3>The interval for a mean, and for one person</h3>
      <p>
        The standard error, SD / √n, describes how sample means vary; the SD describes how people
        vary, and does not shrink with n. A 95% interval for a mean is M ± t<sub>df, .975</sub> ·
        SE, with t = 2.093 for df = 19 (1.96 for the normal). A <em>prediction interval</em> for one
        future person replaces √(1/n) by √(1 + 1/n), and is much wider: individuals are hard to
        predict.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Mean"
          value={calc.m}
          min={0}
          max={20}
          step={0.1}
          digits={1}
          onChange={(v) => setCalc((c) => ({ ...c, m: v }))}
        />
        <Slider
          label="SD"
          value={calc.sd}
          min={0.5}
          max={20}
          step={0.1}
          digits={1}
          onChange={(v) => setCalc((c) => ({ ...c, sd: v }))}
        />
        <Slider
          label="n"
          value={calc.n}
          min={2}
          max={200}
          step={1}
          digits={0}
          onChange={(v) => setCalc((c) => ({ ...c, n: v }))}
        />
      </div>
      <Formula>
        95% CI [{fmt(ci[0], 2)}, {fmt(ci[1], 2)}]; 95% prediction interval [{fmt(pi[0], 2)},{' '}
        {fmt(pi[1], 2)}]
      </Formula>

      <h3>Overlapping intervals</h3>
      <p>
        Two independent groups of {nOv}, X with mean 3. Does a significant difference need
        non-overlapping intervals?
      </p>
      <div className="lesson-controls">
        <Slider
          label="Mean of Y"
          value={yMean}
          min={3}
          max={8}
          step={0.005}
          digits={3}
          onChange={setYMean}
        />
        <Slider label="SD" value={sdOv} min={1} max={10} step={0.01} onChange={setSdOv} />
      </div>
      <Intervals
        rows={[
          { label: 'X', est: 3, lo: ciX[0], hi: ciX[1] },
          { label: 'Y', est: yMean, lo: ciY[0], hi: ciY[1] },
        ]}
        lo={0}
        hi={10}
        rowHeight={26}
        xLabel="group means with 95% CIs"
        title={`Intervals overlap by ${fmt(Math.max(0, 100 * overlapShare), 0)}% of an arm`}
      />
      <Intervals
        rows={[{ label: 'Y − X', est: diff, lo: diff - hwDiff, hi: diff + hwDiff }]}
        reference={0}
        lo={-3}
        hi={6}
        rowHeight={26}
        xLabel="mean difference with 95% CI"
        title={`Difference ${fmt(diff, 2)}, 95% CI [${fmt(diff - hwDiff, 2)}, ${fmt(diff + hwDiff, 2)}], p = ${fmt(pDiff, 3)}`}
      />
      <p>
        Lakens’s example: X = 3, Y = 5.6, difference 2.6 (2.585 before rounding), 95% CI [0.49,
        4.68], p = 0.016, and yet the two groups’ intervals overlap. What decides significance is
        the interval around the <em>difference</em>. Move Y until p is about .05: the intervals then
        still overlap by about 60% of an arm, the upper limit of one reaching into the lower quarter
        of the other interval (Cumming’s rule of thumb says half an arm). That rule holds only for
        independent groups.
      </p>

      <h3>Capture percentages</h3>
      <p>
        A 95% interval does not contain 95% of future means. How many it captures depends on where
        it happens to lie: only if your sample mean equals the true mean does it capture 95%. Here
        is one sample of 20 from the population above (μ = {MU}, σ = {SIGMA}):
      </p>
      <div className="lesson-controls">
        <Slider
          label="Sample mean"
          value={sample.m}
          min={85}
          max={115}
          step={0.05}
          onChange={(v) => setSample((s) => ({ ...s, m: v }))}
        />
        <Slider
          label="Sample SD"
          value={sample.sd}
          min={5}
          max={30}
          step={0.1}
          digits={1}
          onChange={(v) => setSample((s) => ({ ...s, sd: v }))}
        />
        <button className="btn ghost" onClick={() => setSample(SEED_1000)}>
          Lakens’s set.seed(1000) sample
        </button>
      </div>
      <Formula>
        95% CI [{fmt(sampleCi[0], 2)}, {fmt(sampleCi[1], 2)}] captures {fmt(100 * captured, 1)}% of
        future means
      </Formula>
      <p>
        Lakens’s sample with set.seed(1000) has mean 94.3 and interval [89.19, 99.34]: it captures
        only 42.1% of future means. The further the mean from the truth, the lower the capture. On
        average a 95% interval captures 83.4% (Cumming and Maillardet 2006; for samples as small as
        20, about 84.5%).
      </p>

      <h3>An interval around a standard deviation</h3>
      <p>
        A standard deviation from a sample is an estimate too, with an asymmetric interval from the
        chi-square distribution. This matters when a pilot study’s SD feeds a power analysis: the
        smallest effect of interest in raw units (here half a scale point) becomes d = 0.5 / SD.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Observations"
          value={pilot.n}
          min={5}
          max={1000}
          step={1}
          digits={0}
          onChange={(v) => setPilot((p) => ({ ...p, n: v }))}
        />
        <Slider
          label="Standard deviation"
          value={pilot.sd}
          min={0.5}
          max={3}
          step={0.01}
          onChange={(v) => setPilot((p) => ({ ...p, sd: v }))}
        />
      </div>
      <div className="lesson-table-wrap">
        <table className="lesson-table lesson-outcomes">
          <thead>
            <tr>
              <th>SD used</th>
              <th>d = 0.5 / SD</th>
              <th>n per group for 90% power</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['lower 95% limit', sdLo],
              ['the SD itself', pilot.sd],
              ['upper 95% limit', sdHi],
            ].map(([label, s]) => (
              <tr key={label as string}>
                <td>
                  {label} ({fmt(s as number, 3)})
                </td>
                <td>{fmt(effect / (s as number), 3)}</td>
                <td>{tTestSampleSize(effect / (s as number), 0.9)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        With 50 observations and a true SD of 1.2, the interval runs from 1.002 to 1.495. Plan with
        the lower limit and you think d = 0.50 and need 86 per group; with the upper limit, d = 0.33
        and 189; the truth needs 123. A pilot’s SD is too uncertain for planning; use a validated
        measure whose SD in your population is well known.
      </p>

      <h3>An interval around an effect size</h3>
      <p>
        “I suspect that the main reason they are not reported is that they are so embarrassingly
        large!” (Cohen 1994). The interval for Cohen’s d comes from the noncentral t distribution.
        MOTE, MBESS and the effectsize package in R compute it, as do jamovi (ESCI) and JASP.
        Lakens’s MOTE example:
      </p>
      <div className="lesson-controls">
        <Slider
          label="Mean 1"
          value={smd.m1}
          min={0}
          max={5}
          step={0.05}
          onChange={(v) => setSmd((x) => ({ ...x, m1: v }))}
        />
        <Slider
          label="Mean 2"
          value={smd.m2}
          min={0}
          max={5}
          step={0.05}
          onChange={(v) => setSmd((x) => ({ ...x, m2: v }))}
        />
        <Slider
          label="n per group"
          value={smd.n1}
          min={5}
          max={500}
          step={1}
          digits={0}
          onChange={(v) => setSmd((x) => ({ ...x, n1: v, n2: v + 1 }))}
        />
      </div>
      <Formula>
        d<sub>s</sub> = {fmt(d, 2)}, 95% CI [{fmt(dLo, 2)}, {fmt(dHi, 2)}] (SDs {smd.s1} and{' '}
        {smd.s2}, n = {smd.n1} and {smd.n2})
      </Formula>
      <p>
        For means 1.7 and 2.1 with 77 and 78 people: d<sub>s</sub> = −0.41, 95% CI [−0.72, −0.09],
        as MOTE’s <code>d_ind_t</code> reports. Even with over 150 people, the interval spans
        effects from small to medium-large.
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="You change 95% intervals to 99% intervals. Which is true?"
        options={[
          'The intervals are larger, and the sample means fall closer to the true mean',
          'The intervals are smaller, and the sample means fall closer to the true mean',
          'The intervals are larger, and the sample means fall as close to the true mean as before',
          'The intervals are smaller, and the sample means fall as close to the true mean as before',
        ]}
        correct={2}
        explanation="The confidence level changes the width, not the samples."
      />
      <MultipleChoice
        n={2}
        question="You increase the sample size from 5 to 50. Which is true?"
        options={[
          'Larger intervals; the sample size does not change how the means vary',
          'Smaller intervals; the sample size does not change how the means vary',
          'Larger intervals, and the means closer to the true mean',
          'Smaller intervals, and the means closer to the true mean',
        ]}
        correct={3}
        explanation="The standard error, σ / √n, shrinks: means vary less, and intervals narrow."
      />
      <MultipleChoice
        n={3}
        question={
          <>
            Which studies in this forest plot are statistically significant?
            <Intervals
              rows={FOREST_Q3}
              reference={0}
              lo={-0.4}
              hi={1.4}
              rowHeight={24}
              xLabel="Hedges’s g with 95% CI"
              title="Lakens’s question 3 meta-analysis (set.seed(229))"
            />
          </>
        }
        options={[
          'Studies 1, 2, 3 and 4',
          'Only study 3',
          'None of the four',
          'Studies 1, 2 and 4',
        ]}
        correct={3}
        explanation="Only study 3’s interval includes 0."
      />
      <MultipleChoice
        n={4}
        question="Compared with a single study, the interval of a fixed-effect meta-analytic estimate is …"
        options={[
          'Always wider, because of the variation between studies',
          'Always narrower, because it combines the samples of all studies',
          'Neither wider nor narrower, just closer to the true value',
        ]}
        correct={1}
        explanation="It pools all the observations."
      />
      <MultipleChoice
        n={5}
        question="Mean 7.5, SD 6.3, n = 20, t(19) = 2.093. What is the upper limit of the 95% interval?"
        options={['1.40', '2.95', '8.91', '10.45']}
        correct={3}
        explanation="7.5 + 2.093 · 6.3 / √20 = 10.45. Check it in the calculator above."
      />
      <MultipleChoice
        n={6}
        question="Two independent groups differ at p ≈ .05. How do their 95% intervals relate?"
        options={[
          'When one interval does not contain the other group’s mean, the groups always differ significantly',
          'When the intervals do not overlap, the groups always differ significantly',
          'They overlap a little: one interval’s upper limit reaches into the lower quarter of the other',
          'Overlap has no relation to the p-value',
        ]}
        correct={2}
        explanation="Try it with the overlap sliders. (Not overlapping does imply p < .05, but the threshold itself is at partial overlap; and this holds for independent groups only.)"
      />
      <MultipleChoice
        n={7}
        question="How does a single interval’s capture percentage relate to where its mean lies?"
        options={[
          'The further the sample mean from the true mean, the lower the capture percentage',
          'The further the sample mean from the true mean, the higher the capture percentage',
        ]}
        correct={0}
        explanation="Move the sample mean away from 100 and watch the capture fall."
      />
      <MultipleChoice
        n={8}
        question="Lakens’s set.seed(1000) sample has mean 94. What is its interval’s capture percentage?"
        options={['95%', '42.1%', '84.3%', '89.2%']}
        correct={1}
        explanation="Press the button above: [89.19, 99.34] captures 42.1% of future means."
      />
      <MultipleChoice
        n={9}
        question="100 observations, true SD 2. What is the 95% interval around the SD?"
        options={['[1.38, 3.65]', '[1.76, 2.32]', '[1.82, 2.22]', '[1.84, 2.20]']}
        correct={1}
        explanation="Twice the interval for SD 1, [0.88, 1.16]."
      />
      <MultipleChoice
        n={10}
        question="A pilot of 20 observations, true SD 1. What is the 95% interval around the SD?"
        options={['[0.91, 1.11]', '[0.82, 1.28]', '[0.76, 1.46]', '[1.52, 2.92]']}
        correct={2}
        explanation="A pilot this small says little about the SD."
      />
      <MultipleChoice
        n={11}
        question="How many observations until the upper 95% limit around an SD of 1 is below 1.05?"
        options={['489', '498', '849', '948']}
        correct={2}
        explanation="At 848 the upper limit is still just above 1.05; at 849 it is 1.04998."
      />
      <MultipleChoice
        n={12}
        question="50 observations, SD 1.2: the interval is [1.002, 1.495]. What is d for an effect of 0.5 at the two limits?"
        options={['0.33 and 0.50', '0.40 and 0.60', '0.43 and 0.57', '0.29 and 0.55']}
        correct={0}
        explanation="0.5 / 1.495 = 0.33 and 0.5 / 1.002 = 0.50."
      />
      <MultipleChoice
        n={13}
        question="A power analysis uses d based on the lower limit of the SD’s interval. Which is true?"
        options={[
          'The lower SD makes d smaller, and the planned sample smaller than needed',
          'The lower SD makes d larger, and the planned sample larger than needed',
          'The lower SD makes d smaller, and the planned sample larger than needed',
          'The lower SD makes d larger, and the planned sample smaller than needed',
        ]}
        correct={3}
        explanation="A smaller SD inflates d, so too few people seem enough."
      />
      <MultipleChoice
        n={14}
        question="And the sample sizes per group (90% power, alpha .05) from the two limits?"
        options={['68 and 86', '68 and 123', '86 and 123', '86 and 189']}
        correct={3}
        explanation="The table above: 86 from the lower limit, 189 from the upper; the true SD needs 123."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        7, “Confidence intervals” (
        <a
          href="https://lakens.github.io/statistical_inferences/07-CI.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the forest plots are recomputed
        from his code, the other figures and simulations are our own.
      </Source>
    </>
  );
}
