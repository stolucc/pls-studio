// Statistical inference, lesson 7: sample size justification, after Lakens (2022), Improving Your Statistical
// Inferences, chapter 8. Six ways to justify a sample size, a-priori power (analytic and by simulation), the
// distributions behind power and the minimal statistically detectable effect, planning for precision, effect sizes
// from earlier studies and their bias (η²_p, BUCSS), the width of the interval around d, sensitivity, compromise and
// post-hoc power, and within-participant designs.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import {
  anovaSampleSize,
  bucssSampleSize,
  compromiseAlpha,
  correlationInterval,
  correlationSampleSize,
  criticalDifference,
  dDensity,
  dInterval,
  etaDensity,
  etaFromF,
  fFromEta,
  observedPower,
  oneSamplePower,
  pfNoncentral,
  precisionN,
  qf,
  sensitivityD,
  simulatedPower,
  tTestPower,
  tTestSampleSize,
} from './inference';
import { Curves, Formula, MultipleChoice, Slider, Source } from './widgets';

const JUSTIFICATIONS: [string, string][] = [
  ['Measure the entire population', 'All of a (finite) population is measured: nothing to infer.'],
  [
    'Resource constraints',
    'Time and money limit the sample; say what the data can still tell you.',
  ],
  [
    'A-priori power analysis',
    'Enough data to control the error rates for an effect size of interest.',
  ],
  ['Accuracy', 'Enough data for a confidence interval of a desired width.'],
  ['Heuristics', 'A rule, norm or convention, ideally one with a stated logic.'],
  ['No justification', 'No reason for the number, said honestly.'],
];

const grid = (lo: number, hi: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps);

export function Inference7() {
  const [plan, setPlan] = useState({ d: 0.5, alpha: 0.05, power: 0.9 });
  const [sim, setSim] = useState<number | null>(null);
  const [dist, setDist] = useState({ n: 15, delta: 0.5 });
  const [prec, setPrec] = useState({ sd: 15, error: 2 });
  const [cor, setCor] = useState({ r: 0.3, n: 50, width: 0.2 });
  const [eta, setEta] = useState({ n: 25, eta: 0.0588 });
  const [pub, setPub] = useState({ F: 4.5, N: 45 });
  const [moe, setMoe] = useState({ n: 15, d: 0 });
  const [sens, setSens] = useState(15);
  const [comp, setComp] = useState({ n: 50, d: 0.5, ratio: 1 });
  const [within, setWithin] = useState({ nb: 128, rho: 0 });

  // a-priori power: the power curve for n per group
  const needed = tTestSampleSize(plan.d, plan.power, plan.alpha);
  const maxN = Math.max(20, Math.ceil(needed * 1.6));
  const powerCurve = useMemo(() => {
    const ns = grid(2, maxN, 60);
    return { x: ns, y: ns.map((v) => tTestPower(v, plan.d, plan.alpha)) };
  }, [plan.d, plan.alpha, maxN]);

  // the distributions of d under the null and the alternative
  const crit = criticalDifference(dist.n, 0.05);
  const dCurves = useMemo(() => {
    const xs = grid(-1 - crit, dist.delta + 1 + crit, 160);
    return {
      x: xs,
      h0: xs.map((v) => dDensity(v, dist.n, 0)),
      h1: xs.map((v) => dDensity(v, dist.n, dist.delta)),
    };
  }, [dist.n, dist.delta, crit]);
  const distPower = tTestPower(dist.n, dist.delta);

  const precN = precisionN(prec.sd, prec.error);
  const corCi = correlationInterval(cor.r, cor.n);
  const corN = correlationSampleSize(cor.r, cor.width);
  const corNCi = correlationInterval(cor.r, corN);

  // η²_p of a one-way ANOVA with 3 groups of n
  const k = 3;
  const df1 = k - 1;
  const df2 = k * (eta.n - 1);
  const ncp = (k * eta.n) / (1 / eta.eta - 1);
  const etaCrit = etaFromF(qf(0.95, df1, df2), df1, df2);
  const etaCurves = useMemo(() => {
    const xs = grid(0.002, 0.4, 150);
    return {
      x: xs,
      h0: xs.map((v) => etaDensity(v, df1, df2, 0)),
      h1: xs.map((v) => etaDensity(v, df1, df2, ncp)),
    };
  }, [df1, df2, ncp]);
  const etaPower = 1 - pfNoncentral(fFromEta(etaCrit, df1, df2), df1, df2, ncp);
  const belowTrue = pfNoncentral(fFromEta(eta.eta, df1, df2), df1, df2, ncp);

  // a published F(2, N − 3), taken at face value and corrected for publication bias
  const pubEta = etaFromF(pub.F, df1, pub.N - k);
  const pubF = Math.sqrt(pubEta / (1 - pubEta));
  const naive = anovaSampleSize(k, pubF, 0.8);
  const corrected = useMemo(() => bucssSampleSize(pub.F, pub.N, k, 0.8), [pub.F, pub.N]);

  const [moeLo, moeHi] = dInterval(moe.d, moe.n, moe.n);
  const moeCrit = criticalDifference(moe.n, 0.05);

  const sensCurve = useMemo(() => {
    const ds = grid(0, 2, 60);
    return { x: ds, y: ds.map((v) => tTestPower(sens, v)) };
  }, [sens]);
  const sens90 = sensitivityD(sens, 0.9);
  const sens50 = sensitivityD(sens, 0.5);

  const compAlpha = compromiseAlpha(comp.d, comp.n, comp.ratio);
  const compBeta = comp.ratio * compAlpha;
  const conventional = tTestPower(comp.n, comp.d);

  const postHoc = useMemo(() => {
    const ps = grid(0.002, 0.998, 90);
    return { x: ps, y: ps.map((p) => observedPower(p, 10)) };
  }, []);

  const nw = (within.nb * (1 - within.rho)) / 2;
  const sdDiff = 15 * Math.sqrt(2 * (1 - within.rho));

  return (
    <>
      <p>
        Before collecting data, ask what the data are for, and how many observations make the study
        worth doing. A sample size justification answers that question, given the inferential goal.
        Lakens frames it as the <em>value of information</em>: collect data until another
        observation is not worth what it costs.
      </p>

      <h3>Six ways to justify a sample size</h3>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Justification</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {JUSTIFICATIONS.map(([what, when]) => (
              <tr key={what}>
                <td>{what}</td>
                <td>{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Unless the whole population is measured, resources are always at least a secondary
        justification. If they are the main one, also say which effects the design could detect, how
        wide the interval will be, and what decision the data will inform.
      </p>

      <h3>A-priori power analysis</h3>
      <p>
        Fix the alpha, the desired power and the effect size you want to detect, and solve for n.
        The power is not the power for the <em>true</em> effect, which is unknown, but for the
        effect size you assume. Each test planned needs its own power analysis, at its corrected
        alpha (0.0125 for four tests with Bonferroni), and the study is as large as the largest
        answer.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Effect size d"
          value={plan.d}
          min={0.1}
          max={1.5}
          step={0.01}
          onChange={(v) => setPlan((p) => ({ ...p, d: v }))}
        />
        <Slider
          label="Alpha"
          value={plan.alpha}
          min={0.001}
          max={0.2}
          step={0.0005}
          digits={4}
          onChange={(v) => setPlan((p) => ({ ...p, alpha: v }))}
        />
        <Slider
          label="Desired power"
          value={plan.power}
          min={0.5}
          max={0.99}
          step={0.01}
          onChange={(v) => setPlan((p) => ({ ...p, power: v }))}
        />
      </div>
      <Curves
        series={[{ label: 'power', ...powerCurve }]}
        markers={[
          {
            x: needed,
            y: tTestPower(needed, plan.d, plan.alpha),
            label: `n = ${needed}`,
          },
        ]}
        lo={2}
        hi={maxN}
        xLabel="n per group (independent t-test, two-sided)"
        yLabel="power"
        yMax={1}
        title={`${needed} per group give d = ${fmt(plan.d, 2)} at least ${fmt(100 * plan.power, 0)}% power`}
      />
      <p>
        For d = 0.5 at alpha .05, 90 per group give more than 90% power (91.6%). To detect{' '}
        <em>or reject</em> d = 0.4 with 90% power, the t-test needs 133 per group, the equivalence
        test of lesson 8 needs 136: collect 136 per group, 272 in total, so both tests are
        informative.
      </p>
      <p>
        Any design can be powered by simulation: generate data as you expect them, run the test,
        repeat, and count the significant results. Lakens’s example: 10,000 one-sample t-tests of 20
        observations from a normal distribution with mean 0.5 and SD 1.
      </p>
      <div className="lesson-controls">
        <button
          className="btn ghost"
          onClick={() => setSim(simulatedPower(20, 0.5, 10000, Date.now() % 1e6))}
        >
          Simulate 10,000 studies
        </button>
      </div>
      <Formula>
        {sim === null ? 'Simulated power: press the button' : `Simulated power ${fmt(sim, 3)}`};
        analytic power {fmt(oneSamplePower(20, 0.5), 3)}
      </Formula>

      <h3>Two distributions</h3>
      <p>
        Behind every power analysis are two distributions of the effect you will observe: one if the
        null is true (d = 0), one if the effect is as assumed. Observed effects beyond the{' '}
        <em>critical d</em>, the minimal statistically detectable effect, are significant. Under the
        null those are Type I errors; under the alternative, effects short of it are Type II errors.
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={dist.n}
          min={5}
          max={200}
          step={1}
          digits={0}
          onChange={(v) => setDist((s) => ({ ...s, n: v }))}
        />
        <Slider
          label="True d"
          value={dist.delta}
          min={0.1}
          max={1.2}
          step={0.01}
          onChange={(v) => setDist((s) => ({ ...s, delta: v }))}
        />
      </div>
      <Curves
        series={[
          { label: 'null, d = 0', x: dCurves.x, y: dCurves.h0, pattern: 'dash' },
          { label: `alternative, d = ${fmt(dist.delta, 2)}`, x: dCurves.x, y: dCurves.h1 },
        ]}
        markers={[
          {
            x: crit,
            y: dDensity(crit, dist.n, dist.delta),
            label: `critical d = ${fmt(crit, 2)}`,
          },
        ]}
        lo={dCurves.x[0]}
        hi={dCurves.x[dCurves.x.length - 1]}
        xLabel="observed Cohen’s d"
        yLabel="density"
        title={`n = ${dist.n} per group, alpha .05: power ${fmt(100 * distPower, 1)}%`}
      />
      <p>
        With 15 per group only observed effects beyond d = 0.75 are significant. Ask whether such
        effects are realistic. If not, significant results from designs like this one will mostly be
        inflated estimates. Even an optimistic power analysis has a lesson: plan for d = 0.57 and
        you collect 50 per group, where effects below d = 0.40 are not significant, so a true d of
        0.35 would rarely give a significant result.
      </p>

      <h3>Planning for precision</h3>
      <p>
        Instead of power, aim for an interval of a desired width. For a mean within ± error with 95%
        confidence, N = (z · SD / error)². Measure IQ (SD 15) to within 2 points: (1.96 · 15 / 2)² =
        216.1, so 217; with the t distribution, since the SD is estimated, 219.
      </p>
      <div className="lesson-controls">
        <Slider
          label="SD"
          value={prec.sd}
          min={1}
          max={30}
          step={0.5}
          digits={1}
          onChange={(v) => setPrec((p) => ({ ...p, sd: v }))}
        />
        <Slider
          label="Error (half-width)"
          value={prec.error}
          min={0.5}
          max={10}
          step={0.1}
          digits={1}
          onChange={(v) => setPrec((p) => ({ ...p, error: v }))}
        />
      </div>
      <Formula>
        N = {fmt(precN.z, 1)} with z, so {Math.ceil(precN.z)}; with t: {precN.t}
      </Formula>
      <p>
        For a correlation, how wide an interval would teach you something? With r = 0.3 and 50
        observations it runs from 0.024 to 0.534, likely what everyone believed already.
      </p>
      <div className="lesson-controls">
        <Slider
          label="r"
          value={cor.r}
          min={-0.95}
          max={0.95}
          step={0.01}
          onChange={(v) => setCor((c) => ({ ...c, r: v }))}
        />
        <Slider
          label="n"
          value={cor.n}
          min={5}
          max={2000}
          step={1}
          digits={0}
          onChange={(v) => setCor((c) => ({ ...c, n: v }))}
        />
        <Slider
          label="Desired width"
          value={cor.width}
          min={0.05}
          max={0.8}
          step={0.01}
          onChange={(v) => setCor((c) => ({ ...c, width: v }))}
        />
      </div>
      <Formula>
        n = {cor.n}: 95% CI [{fmt(corCi[0], 3)}, {fmt(corCi[1], 3)}]; a width of {fmt(cor.width, 2)}{' '}
        needs n = {corN}: [{fmt(corNCi[0], 3)}, {fmt(corNCi[1], 3)}]
      </Formula>
      <p>
        A width of 0.2 around r = 0.3 needs 320 observations, [0.197, 0.397]. Few papers justify a
        width. Morey argues that most uses of precision really ask whether an effect differs from
        other values, a hypothesis test, which then needs power.
      </p>

      <h3>Heuristics, and no justification</h3>
      <p>
        “15 per condition”, “at least 20 per cell”, “50 + 8 per predictor”: rules of thumb often
        come from mis-citations, and Green, whose 50 + 8 is cited, concluded that no minimum was
        supported. Ask why a heuristic exists. A valid one has a stated logic, such as Simonsohn’s
        small-telescopes rule: replicate with 2.5 times the original sample. If there was no
        justification, say so, and still report what the design could and could not detect.
      </p>

      <h3>Which effect sizes matter?</h3>
      <p>
        Three effect sizes frame a design: the <em>smallest effect size of interest</em>, the{' '}
        <em>minimal statistically detectable effect</em> (critical d, above), and the{' '}
        <em>expected effect</em>. A smallest effect of interest, justified by theory or practice, is
        the strongest basis: a study powered for it has a known Type II error rate for every effect
        that matters. An expected effect comes from a meta-analysis (ask: similar studies?
        homogeneous? unbiased?), a previous study (similar? biased? how uncertain?) or a
        computational model.
      </p>

      <h3>Effect sizes from earlier studies</h3>
      <p>
        Lakens’s example: a one-way ANOVA with three groups of 25 and a true η²<sub>p</sub> of
        0.0588, a “medium” effect. Here is the distribution of the η²<sub>p</sub> such studies
        observe:
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={eta.n}
          min={5}
          max={150}
          step={1}
          digits={0}
          onChange={(v) => setEta((e) => ({ ...e, n: v }))}
        />
        <Slider
          label="True η²p"
          value={eta.eta}
          min={0.005}
          max={0.25}
          step={0.0001}
          digits={4}
          onChange={(v) => setEta((e) => ({ ...e, eta: v }))}
        />
      </div>
      <Curves
        series={[
          { label: 'null', x: etaCurves.x, y: etaCurves.h0, pattern: 'dash' },
          { label: `true η²p = ${fmt(eta.eta, 4)}`, x: etaCurves.x, y: etaCurves.h1 },
        ]}
        markers={[
          {
            x: etaCrit,
            y: etaDensity(etaCrit, df1, df2, ncp),
            label: `critical η²p = ${fmt(etaCrit, 3)}`,
          },
        ]}
        lo={0}
        hi={0.4}
        yCap={Math.min(40, 2.5 * etaDensity(0.05, df1, df2, ncp))}
        xLabel="observed η²p (3 groups)"
        yLabel="density"
        title={`Power ${fmt(100 * etaPower, 1)}%; ${fmt(100 * belowTrue, 0)}% of studies observe less than the true effect`}
      />
      <p>
        With 25 per group, only η²<sub>p</sub> above 0.08 is significant, so every significant
        estimate exceeds the true 0.0588, and power is only 46%. If significant results are what get
        published, published effects are inflated. And a small pilot can easily show a tiny effect:
        plan on η²<sub>p</sub> = 0.01 and you need 957 people (319 per group).
      </p>
      <p>
        Taking only significant results means the effect sizes come from a <em>truncated</em> F
        distribution. Anderson, Kelley and Maxwell’s BUCSS package corrects for this: it finds the
        noncentrality at which the observed F is the median of the truncated distribution. Lakens’s
        example is F(2, 42) = 4.5, η²<sub>p</sub> = 0.176:
      </p>
      <div className="lesson-controls">
        <Slider
          label="Observed F"
          value={pub.F}
          min={3.3}
          max={15}
          step={0.1}
          digits={1}
          onChange={(v) => setPub((x) => ({ ...x, F: v }))}
        />
        <Slider
          label="Total N (3 groups)"
          value={pub.N}
          min={15}
          max={300}
          step={3}
          digits={0}
          onChange={(v) => setPub((x) => ({ ...x, N: v }))}
        />
      </div>
      <Formula>
        F(2, {pub.N - k}) = {fmt(pub.F, 1)}, η²p = {fmt(pubEta, 3)}: at face value {naive} per group
        for 80% power; corrected for publication bias{' '}
        {corrected === null
          ? 'no correction possible (the corrected effect is zero)'
          : `${corrected} per group`}
      </Formula>
      <p>
        17 per group at face value, 73 corrected. With a barely significant F the corrected
        noncentrality is zero, and the method cannot help. A simpler conservative choice is{' '}
        <em>safeguard power</em> (Perugini et al.): power for the lower limit of a 60% interval
        around the earlier estimate. Neither is accurate, only more cautious. An effect size from a
        small or possibly biased study cannot give an accurate power analysis.
      </p>

      <h3>The width of the interval around d</h3>
      <p>
        Before collecting data you can work out how wide the interval around d will be. If the true
        effect is 0, the interval shows which effects you could reject.
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={moe.n}
          min={5}
          max={500}
          step={1}
          digits={0}
          onChange={(v) => setMoe((m) => ({ ...m, n: v }))}
        />
        <Slider
          label="Observed d"
          value={moe.d}
          min={-1}
          max={1.5}
          step={0.01}
          onChange={(v) => setMoe((m) => ({ ...m, d: v }))}
        />
        <button className="btn ghost" onClick={() => setMoe((m) => ({ ...m, d: moeCrit }))}>
          Set d to the critical d
        </button>
      </div>
      <Formula>
        d = {fmt(moe.d, 3)}, 95% CI [{fmt(moeLo, 3)}, {fmt(moeHi, 3)}]; margin of error{' '}
        {fmt((moeHi - moeLo) / 2, 3)}; critical d {fmt(moeCrit, 3)}
      </Formula>
      <p>
        With 15 per group and d = 0 the interval is [−0.716, 0.716]: you could only reject effects
        as large as “people become aggressive when provoked” (about d = 0.7), effects you would have
        noticed anyway. The margin of error, 0.716, is close to but not exactly the critical d,
        0.748. Away from 0 the interval comes from the noncentral t and is asymmetric: d = 0.5 gives
        [−0.23, 1.22]; at the critical d the interval starts at exactly 0 ([0.00, 1.48]).
      </p>

      <h3>Sensitivity power analysis</h3>
      <p>
        When n is fixed (the data exist, or resources cap them), plot power against the effect size
        and compare it with the effects you care about.
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={sens}
          min={5}
          max={300}
          step={1}
          digits={0}
          onChange={setSens}
        />
      </div>
      <Curves
        series={[{ label: 'power', ...sensCurve }]}
        markers={[
          { x: sens50, y: 0.5, label: `50%: d = ${fmt(sens50, 2)}` },
          { x: sens90, y: 0.9, label: `90%: d = ${fmt(sens90, 2)}` },
        ]}
        lo={0}
        hi={2}
        xLabel="true effect size d"
        yLabel="power"
        yMax={1}
        title={`Sensitivity curve, n = ${sens} per group, alpha .05`}
      />
      <p>
        With 15 per group, 90% power needs d = 1.23, and even 50% needs d = 0.74. With 150 per group
        50% power is reached at d = 0.23. There is no cut-off: weigh which effects are plausible and
        interesting against their power.
      </p>

      <h3>Compromise power analysis</h3>
      <p>
        Fix n and the effect size, and choose alpha and beta in a desired ratio. Cohen’s 80% power
        assumes a Type I error is four times as serious as a Type II error (.20 / .05). If the
        errors are equally costly, set them equal.
      </p>
      <div className="lesson-controls">
        <Slider
          label="n per group"
          value={comp.n}
          min={5}
          max={2000}
          step={1}
          digits={0}
          onChange={(v) => setComp((c) => ({ ...c, n: v }))}
        />
        <Slider
          label="d"
          value={comp.d}
          min={0.05}
          max={1.5}
          step={0.01}
          onChange={(v) => setComp((c) => ({ ...c, d: v }))}
        />
        <Slider
          label="β / α"
          value={comp.ratio}
          min={0.25}
          max={8}
          step={0.25}
          onChange={(v) => setComp((c) => ({ ...c, ratio: v }))}
        />
        <button className="btn ghost" onClick={() => setComp({ n: 1000, d: 0.2, ratio: 1 })}>
          2000 employees, d = 0.2
        </button>
      </div>
      <Formula>
        α = {fmt(compAlpha, 4)}, β = {fmt(compBeta, 4)}, power {fmt(100 * (1 - compBeta), 2)}%; at α
        = .05 the power would be {fmt(100 * conventional, 1)}%
      </Formula>
      <p>
        With at most 50 per group and d = 0.5, alpha .05 gives 70% power; equal error rates give α =
        β = 0.149 and 85.1% power. With 1000 per group and d = 0.2, α = .05 gives power 0.994, so a
        Type I error is 8.3 times as likely as a Type II error. Equal rates are 0.0179 each.
        Lowering alpha in very large samples also prevents Lindley’s paradox (lesson 4).
      </p>

      <h3>Post-hoc power</h3>
      <p>
        Observed (post-hoc) power plugs the observed effect into a power analysis. It adds nothing
        to the p-value, because it is a function of it. For a z-test, p = .05 always means 50%
        observed power; for a t-test with 10 per group:
      </p>
      <Curves
        series={[{ label: 'observed power', ...postHoc }]}
        markers={[{ x: 0.05, y: observedPower(0.05, 10), label: 'p = .05: 51.1%' }]}
        lo={0}
        hi={1}
        xLabel="p-value"
        yLabel="observed power"
        yMax={1}
        title="Observed power is a function of p (independent t-test, n = 10 per group)"
      />
      <p>
        A non-significant result always has low observed power, so it cannot tell a true negative
        from a false negative. If an editor asks for it, give a sensitivity analysis, or an
        equivalence test against the smallest effect of interest.
      </p>

      <h3>Sequential designs</h3>
      <p>
        When there is real uncertainty about the effect size, sequential designs (lesson 9) look at
        the data at planned points with controlled error rates, and stop early for an effect or for
        futility. On average they need fewer observations.
      </p>

      <h3>More power without more people</h3>
      <p>
        Use a one-sided test where the prediction is directional; raise alpha where a compromise
        analysis justifies it; reduce variance (reliable measures, preregistered covariates, better
        screening); and use within-participant designs. Maxwell, Delaney and Kelley: N<sub>W</sub> =
        N<sub>B</sub>(1 − ρ) / 2.
      </p>
      <div className="lesson-controls">
        <Slider
          label="N between"
          value={within.nb}
          min={10}
          max={500}
          step={2}
          digits={0}
          onChange={(v) => setWithin((w) => ({ ...w, nb: v }))}
        />
        <Slider
          label="Correlation ρ"
          value={within.rho}
          min={-0.9}
          max={0.95}
          step={0.01}
          onChange={(v) => setWithin((w) => ({ ...w, rho: v }))}
        />
      </div>
      <Formula>
        N within = {fmt(nw, 1)}; with SD 15 per measure the difference scores have SD{' '}
        {fmt(sdDiff, 2)}
      </Formula>
      <p>
        Two measures of SD 15 that do not correlate give difference scores with SD 15 · √2 = 21.21,
        and 64 people instead of 128. At ρ = 0.7 the SD of the differences is 11.6 (Lakens’s
        simulated sample of 10,000 gives 11.5, shown as 11), and the standardised effect d
        <sub>z</sub> grows. Report the correlation, e.g. feet (M = 390, SD = 44) versus hands (M =
        371, SD = 44, r = .953): t(17) = 5.98, M<sub>diff</sub> = 19, 95% CI [12; 26]. Weigh order
        and carry-over effects.
      </p>

      <h3>Know your measure</h3>
      <p>
        Planning needs the SD of your measure (lesson 6 showed how uncertain a pilot’s SD is), the
        correlations between repeated measures, variance components for multilevel models, and the
        reliability. Validated measures used across a field make all of this known. An{' '}
        <em>internal pilot</em> updates the variance at a blinded interim look without inflating the
        Type I error.
      </p>
      <p>
        Conventions such as alpha .05 and 80% power work as minimum standards that peers accept
        without justification. They are not laws: Nature Human Behaviour asks Registered Reports for
        95% power, physics uses 5 sigma. In qualitative research the analogue is <em>saturation</em>
        : stop when new interviews add no new codes (Fugard and Potts give a binomial calculation).
      </p>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="A student has two months and €250 to pay participants, and collects as many as both allow. What justification is this?"
        options={[
          'Collecting the entire population',
          'A resource justification',
          'A heuristic',
          'No justification',
        ]}
        correct={1}
        explanation="Time and money set the number."
      />
      <MultipleChoice
        n={2}
        question="What is the goal of an a-priori power analysis?"
        options={[
          'A desired power for the true effect size, controlling the Type 1 error rate',
          'A desired power for an effect size of interest, controlling the Type 1 error rate',
          'A desired power for the true effect size, controlling the Type 2 error rate',
          'A desired power for an effect size of interest, controlling the Type 2 error rate',
        ]}
        correct={3}
        explanation="The true effect is unknown; power is the complement of the Type 2 error rate for an assumed effect."
      />
      <MultipleChoice
        n={3}
        question="The sample size is known; the researcher computes equal Type 1 and Type 2 error rates for an effect size of interest. This is …"
        options={[
          'An a-priori power analysis',
          'A sensitivity power analysis',
          'A post-hoc power analysis',
          'A compromise power analysis',
        ]}
        correct={3}
        explanation="Set β / α = 1 in the compromise calculator."
      />
      <MultipleChoice
        n={4}
        question="By N_W = N_B(1 − ρ) / 2, which two factors give within designs more power with the same people?"
        options={[
          'Each participant contributes several observations, and effects within people are typically larger than between people',
          'Each participant contributes several observations, and the correlation between measurements',
          'Order effects increase the effect size, and the correlation between measurements',
          'Order effects increase the effect size, and effects within people are typically larger',
        ]}
        correct={1}
        explanation="The 2 is the two observations per person; (1 − ρ) is the correlation."
      />
      <MultipleChoice
        n={5}
        question="Which factors determine the minimal statistically detectable effect?"
        options={[
          'The power of the study',
          'The true effect size in the study',
          'The sample size and alpha level',
          'The observed effect size in the sample',
        ]}
        correct={2}
        explanation={
          <>
            The critical d is t<sub>crit</sub>(alpha, df) · √(2 / n): move the true d in “Two
            distributions” and it stays put; move n and it changes. (Lakens’s online answer key
            marks “the true effect size”; his own formula and figure show the sample size and
            alpha.)
          </>
        }
      />
      <MultipleChoice
        n={6}
        question="All else equal, which way of specifying the effect size gives the highest informational value?"
        options={[
          'Specify a smallest effect size of interest',
          'Compute the minimal statistically detectable effect',
          'Use an effect size estimate from a meta-analysis',
          'Perform a sensitivity power analysis',
        ]}
        correct={0}
        explanation="A study powered for it controls the error rates for every effect that matters."
      />
      <MultipleChoice
        n={7}
        question="Which two issues matter both for a meta-analytic and a single-study estimate?"
        options={[
          'The risk of bias, and the uncertainty in the estimate',
          'The heterogeneity, and the similarity of the studies to yours',
          'The risk of bias, and the similarity of the studies to yours',
          'The heterogeneity, and the uncertainty in the estimate',
        ]}
        correct={2}
        explanation="Heterogeneity is the meta-analysis's issue, uncertainty the single study's; similarity and bias are shared."
      />
      <MultipleChoice
        n={8}
        question="Reviewers ask for a sample size justification the authors never had. How can they still evaluate the study's informational value?"
        options={[
          'Perform an a-priori power analysis',
          'Perform a compromise power analysis',
          'Perform a sensitivity power analysis',
          'Perform a post-hoc or retrospective power analysis',
        ]}
        correct={2}
        explanation="Plot power against the effect sizes of interest for the n they have."
      />
      <MultipleChoice
        n={9}
        question="Why consider the distribution of effect sizes in your research area?"
        options={[
          'If your study can only reject effects so large they are very unlikely there, collecting the data teaches nothing new',
          'To power the study for the smallest effect in that literature',
          'To power the study to detect the median effect in that literature',
          'To power the study to reject the median effect in that literature',
        ]}
        correct={0}
        explanation="It tells you whether the interval you can expect is informative."
      />
      <MultipleChoice
        n={10}
        question="Why is a post-hoc power analysis after a non-significant result nonsensical?"
        options={[
          'Post-hoc power rests on assumptions, which may be wrong',
          'Observed power is a function of the p-value: a non-significant result always has low observed power, so it adds nothing',
          'It is identical to a sensitivity analysis for one effect size',
          'Error rates should be controlled in advance, not after the data',
        ]}
        correct={1}
        explanation="See the post-hoc power curve: p > .05 means observed power below about 50%."
      />
      <MultipleChoice
        n={11}
        question="Which solution can be used once the data are in?"
        options={[
          'Evaluate the accuracy of the effect size estimate, or perform a sensitivity power analysis',
          'Plan high power for an equivalence test, or perform a sensitivity power analysis',
          'Evaluate the accuracy of the effect size estimate, or perform a compromise power analysis',
          'Plan high power for an equivalence test, or perform a compromise power analysis',
        ]}
        correct={0}
        explanation="Planning belongs before the data; accuracy and sensitivity can be judged after."
      />
      <MultipleChoice
        n={12}
        question="What is a way to increase power without increasing the sample size?"
        options={[
          'Perform a one-sided test instead of a two-sided test',
          'Increase the alpha level of the test',
          'Use measures with higher error variance',
          'All of the other options',
        ]}
        correct={[0, 1]}
        explanation="Both a one-sided test and a higher alpha lower the critical value. (Lakens’s key accepts only the alpha level, but his text recommends one-sided tests for this very reason.) Higher error variance lowers power, so “all” is wrong."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        8, “Sample size justification” (
        <a
          href="https://lakens.github.io/statistical_inferences/08-samplesizejustification.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the figures and calculators are
        our own, recomputed to match his numbers.
      </Source>
    </>
  );
}
