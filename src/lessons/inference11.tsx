// Statistical inference, lesson 11: bias detection, after Lakens (2022), Improving Your Statistical Inferences, chapter
// 12. Reporting errors (statcheck) and impossible means (GRIM), publication bias and the test of excessive
// significance, funnel plots of literatures simulated with and without publication bias, trim-and-fill, PET-PEESE,
// p-curve, and the observed discovery rate that z-curve compares with its expected discovery rate.

import { useMemo, useState } from 'react';
import { fmt, pIs } from '../format';
import { qnorm, tTestP } from '../engine/stats';
import {
  allSignificant,
  discoveryRate,
  grim,
  pCurve,
  pCurveBins,
  petPeese,
  simulateLiterature,
  statcheck,
  testsFromEffects,
  trimFill,
} from './bias';
import { LAKENS_Q2, LAKENS_SEED5 } from './bias-data';
import { rma, type EffectSize } from './meta';
import {
  Curves,
  Formula,
  Funnel,
  Histogram,
  Intervals,
  MultipleChoice,
  Slider,
  Source,
  type FunnelLine,
  type FunnelPoint,
} from './widgets';

type Literature = 'seed5' | 'q2' | 'own';

const toStudies = (data: { yi: number[]; vi: number[] }): EffectSize[] =>
  data.yi.map((yi, i) => ({ yi, vi: data.vi[i] }));

const Z_BIN = 1.96 / 8;

/** A p-value for the table: four decimals, or "< 0.0001". */
/** Number of decimals in a reported p-value such as 0.03 or 0.031. */
const decimalsOf = (p: number) => (String(p).split('.')[1] ?? '').length;

export function Inference11() {
  const [check, setCheck] = useState({ t: 2.2, df: 28, p: 0.03 });
  const [mean, setMean] = useState({ m: 1.08, n: 20, items: 1 });
  const [tes, setTes] = useState({ power: 0.8, k: 4 });
  const [source, setSource] = useState<Literature>('seed5');
  const [own, setOwn] = useState({ k: 100, d: 0, bias: 0.96, seed: 1 });
  const [showFill, setShowFill] = useState(false);
  const [showPet, setShowPet] = useState(true);

  // statcheck: recompute p from t and df, and compare at the reported precision
  const checked = statcheck(check.t, check.df, check.p, 2, decimalsOf(check.p));

  const grimOk = grim(mean.m, mean.n, 2, mean.items);
  const step = 1 / (mean.n * mean.items);

  const lit = useMemo(() => {
    if (source === 'seed5') {
      const studies = toStudies(LAKENS_SEED5);
      return { studies, tests: testsFromEffects(studies), missing: 0 };
    }
    if (source === 'q2') {
      const studies = toStudies(LAKENS_Q2);
      return { studies, tests: testsFromEffects(studies), missing: 0 };
    }
    const sim = simulateLiterature(own.k, own.d, own.bias, own.seed);
    return {
      studies: sim.studies as EffectSize[],
      tests: sim.studies.map((s) => ({ t: s.t, df: s.df })),
      missing: sim.missing,
    };
  }, [source, own.k, own.d, own.bias, own.seed]);

  const analysis = useMemo(() => {
    const { studies, tests } = lit;
    const p = tests.map((s) => tTestP(s.t, s.df));
    const significant = p.filter((v) => v < 0.05).length;
    const z = p.map((v) => qnorm(1 - v / 2));
    // bins of 1.96 / 8, so that the eighth edge is the critical value
    const zCounts = new Array<number>(24).fill(0);
    for (const v of z) zCounts[Math.min(23, Math.floor(v / Z_BIN))]++;
    return {
      re: rma(studies),
      pp: petPeese(studies),
      tf: trimFill(studies),
      pc: significant > 0 ? pCurve(tests) : undefined,
      bins: significant > 0 ? pCurveBins(tests) : undefined,
      odr: discoveryRate(significant, studies.length),
      significant,
      zCounts,
    };
  }, [lit]);

  const { re, pp, tf, pc, bins, odr } = analysis;
  const points: FunnelPoint[] = [
    ...lit.studies.map((s) => ({ yi: s.yi, se: Math.sqrt(s.vi) })),
    ...(showFill ? tf.filled.map((s) => ({ yi: s.yi, se: Math.sqrt(s.vi), imputed: true })) : []),
  ];
  const lines: FunnelLine[] = showPet
    ? [
        { label: 'PET', b0: pp.pet.b, b1: pp.pet.slope, power: 1, pattern: 'solid' },
        { label: 'PEESE', b0: pp.peese.b, b1: pp.peese.slope, power: 2, pattern: 'dash' },
      ]
    : [];
  const petRejects = pp.pet.ci[0] > 0 || pp.pet.ci[1] < 0;

  // the test-yourself set, for questions 2 and 4
  const q2 = useMemo(() => {
    const studies = toStudies(LAKENS_Q2);
    const fit = rma(studies);
    return { studies, fit, pp: petPeese(studies), tf: trimFill(studies) };
  }, []);

  return (
    <>
      <blockquote>
        Diagoras, who is called the atheist, being at Samothrace, one of his friends showed him
        several pictures of people who had endured very dangerous storms; “See,” says he, “you who
        deny a providence, how many have been saved by their prayers to the Gods.” “Ay,” says
        Diagoras, “I see those who were saved, but where are those painted who were shipwrecked?”
        <br />— Cicero, <em>Tusculanae Disputationes</em>
      </blockquote>
      <p>
        Bias enters research at every step, and it pays to prevent it and to detect it. At the
        extreme is <strong>research misconduct</strong>: making up data or results, or changing or
        omitting them so that the record is wrong (Wakefield’s retracted MMR paper; Vicary’s
        invented “EAT POPCORN” study). Much more common are honest mistakes, and the selective
        reporting of results that “worked”.
      </p>

      <h3>Reporting errors</h3>
      <p>
        Statcheck extracts APA-style results from articles and recomputes the p-value from the test
        statistic and its degrees of freedom. An inconsistency is not proof of an error (and a
        consistent result can still be wrong), but it is a reason to check. Try it:
      </p>
      <div className="lesson-controls">
        <Slider
          label="t"
          value={check.t}
          min={0}
          max={5}
          step={0.01}
          onChange={(v) => setCheck((c) => ({ ...c, t: v }))}
        />
        <Slider
          label="df"
          value={check.df}
          min={2}
          max={200}
          step={1}
          onChange={(v) => setCheck((c) => ({ ...c, df: v }))}
        />
        <Slider
          label="Reported p"
          value={check.p}
          min={0.001}
          max={0.1}
          step={0.001}
          onChange={(v) => setCheck((c) => ({ ...c, p: v }))}
        />
      </div>
      <Formula>
        t({check.df}) = {fmt(check.t, 2)}, reported p = {check.p}: recomputed p ={' '}
        {fmt(checked.p, 4)} (from {fmt(checked.range[0], 4)} to {fmt(checked.range[1], 4)} for the t
        values that round to {fmt(check.t, 2)}) —{' '}
        {checked.consistent
          ? 'consistent'
          : checked.decisionError
            ? 'a decision error: the recomputed p is on the other side of .05'
            : 'inconsistent'}
      </Formula>

      <h3>Impossible means: GRIM</h3>
      <p>
        Brown and Heathers’s GRIM test asks whether a mean is possible at all. n whole-number
        answers sum to a whole number, so their mean is a multiple of 1/n. Matti Heino noticed that
        three means in Festinger and Carlsmith’s classic table, with 20 people per condition on a
        scale from −5 to 5, end in .x8 or .x2: impossible, because every mean must be a multiple of
        1/20 = 0.05. (Missing answers could explain such means, but then they should be reported.)
      </p>
      <div className="lesson-controls">
        <Slider
          label="Reported mean"
          value={mean.m}
          min={-5}
          max={5}
          step={0.01}
          onChange={(v) => setMean((s) => ({ ...s, m: v }))}
        />
        <Slider
          label="n"
          value={mean.n}
          min={5}
          max={60}
          step={1}
          onChange={(v) => setMean((s) => ({ ...s, n: v }))}
        />
        <Slider
          label="Items averaged"
          value={mean.items}
          min={1}
          max={4}
          step={1}
          onChange={(v) => setMean((s) => ({ ...s, items: v }))}
        />
      </div>
      <Formula>
        Possible means are multiples of 1 / ({mean.n} × {mean.items}) = {fmt(step, 4)}; nearest to{' '}
        {fmt(mean.m, 2)}: {fmt(Math.round(mean.m / step) * step, 4)} —{' '}
        {grimOk ? 'consistent' : 'impossible with these whole-number answers'}
      </Formula>

      <h3>Publication bias</h3>
      <p>
        <strong>Publication bias</strong> is selectively submitting and publishing research
        depending on whether the results are significant. Sterling counted 286 of 294 articles (97%)
        in four psychology journals rejecting the null hypothesis in 1959; Bozarth and Roberts found
        94%. Scheel and colleagues found 96% positive results in standard reports, against 44% (31
        of 71) in Registered Reports, which journals accept before the data are in. Results that are
        not significant end up in the <strong>file drawer</strong>; at the extreme, a literature
        full of significant results can rest on no true effect at all.
      </p>
      <p>
        Mixed results are what real studies produce. Only significant results, especially with
        modest power, is surprising: the chance that all of k studies with power 1 − β are
        significant is (1 − β)<sup>k</sup>. Francis used this{' '}
        <em>test of excessive significance</em> (Ioannidis and Trikalinos) on 44 articles in
        Psychological Science with four or more studies: for 36 of them, the probability of so many
        significant results was below his alpha of .10. One was co-authored by Lakens, who agrees
        the criticism was correct.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Power of each study"
          value={tes.power}
          min={0.3}
          max={0.99}
          step={0.01}
          onChange={(v) => setTes((s) => ({ ...s, power: v }))}
        />
        <Slider
          label="Studies, all significant"
          value={tes.k}
          min={1}
          max={10}
          step={1}
          onChange={(v) => setTes((s) => ({ ...s, k: v }))}
        />
      </div>
      <Formula>
        P(all {tes.k} significant) = {fmt(tes.power, 2)}
        <sup>{tes.k}</sup> = {fmt(allSignificant(tes.power, tes.k), 3)}
        {allSignificant(tes.power, tes.k) < 0.1
          ? ' — below .10: too good to be true by Francis’s criterion'
          : ''}
      </Formula>

      <h3>Funnel plots</h3>
      <p>
        <strong>Fail-safe N</strong> (how many null results in file drawers would make the pooled
        effect non-significant) is outdated; today it mainly marks a meta-analysis as not state of
        the art. Begin instead with a <strong>funnel plot</strong>: each study’s effect size against
        its standard error, precise studies at the top. Inside the grey triangle a study is not
        significant: its confidence interval contains 0. Without bias, about 95% of studies fall
        within a funnel centred on the true effect.
      </p>
      <p>
        The data below come from Lakens’s simulation: two groups of n (a truncated normal between 20
        and 1000, mean and SD 100), no true effect, and a share of the studies forced to be
        significant in the predicted direction (redrawn until p &lt; .05) while the rest are redrawn
        until they are not. His seed-5 literature has 96% significant results, as Scheel found; the
        test-yourself set has ten studies, all significant. Simulate your own as well.
      </p>
      <div className="lesson-controls">
        <button
          className={source === 'seed5' ? 'btn' : 'btn ghost'}
          onClick={() => setSource('seed5')}
        >
          Lakens: 100 studies, 96% significant
        </button>
        <button className={source === 'q2' ? 'btn' : 'btn ghost'} onClick={() => setSource('q2')}>
          Lakens: test-yourself set (10)
        </button>
        <button className={source === 'own' ? 'btn' : 'btn ghost'} onClick={() => setSource('own')}>
          Simulate your own
        </button>
      </div>
      {source === 'own' && (
        <div className="lesson-controls">
          <Slider
            label="Studies"
            value={own.k}
            min={10}
            max={200}
            step={10}
            onChange={(v) => setOwn((s) => ({ ...s, k: v }))}
          />
          <Slider
            label="True effect (d)"
            value={own.d}
            min={0}
            max={0.8}
            step={0.05}
            onChange={(v) => setOwn((s) => ({ ...s, d: v }))}
          />
          <Slider
            label="Share significant"
            value={own.bias}
            min={0.05}
            max={1}
            step={0.01}
            onChange={(v) => setOwn((s) => ({ ...s, bias: v }))}
          />
          <button className="btn ghost" onClick={() => setOwn((s) => ({ ...s, seed: s.seed + 1 }))}>
            New literature
          </button>
        </div>
      )}
      {lit.missing > 0 && (
        <p className="lesson-report">
          {lit.missing} of the {own.k} studies could not be drawn: with a true effect of {own.d}, a
          non-significant result is practically impossible at these sample sizes, so the literature
          below has {lit.studies.length} studies. Lower the effect or raise the share significant.
        </p>
      )}
      <div className="lesson-controls">
        <label className="check">
          <input type="checkbox" checked={showPet} onChange={(e) => setShowPet(e.target.checked)} />
          <span>PET-PEESE lines</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={showFill}
            onChange={(e) => setShowFill(e.target.checked)}
          />
          <span>Trim-and-fill studies</span>
        </label>
      </div>
      <Funnel
        points={points}
        estimate={{ value: re.b[0], label: `Random effects ${fmt(re.b[0], 2)}` }}
        lines={lines}
        title={`${lit.studies.length} studies, ${analysis.significant} significant`}
      />
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>Method</th>
              <th>Estimate</th>
              <th>What it says</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Random effects (REML)</td>
              <td>
                {fmt(re.b[0], 3)} [{fmt(re.ci[0][0], 3)}, {fmt(re.ci[0][1], 3)}]
              </td>
              <td>p {pIs(re.p[0])}; uncorrected for bias</td>
            </tr>
            <tr>
              <td>PET</td>
              <td>
                {fmt(pp.pet.b, 3)} [{fmt(pp.pet.ci[0], 3)}, {fmt(pp.pet.ci[1], 3)}]
              </td>
              <td>
                {petRejects
                  ? 'rejects 0, so PEESE is the estimate to use'
                  : 'cannot reject 0, so PET is the estimate'}
              </td>
            </tr>
            <tr>
              <td>PEESE</td>
              <td>{fmt(pp.peese.b, 3)}</td>
              <td>{petRejects ? 'the conditional estimate' : 'only used when PET rejects 0'}</td>
            </tr>
            <tr>
              <td>Trim-and-fill</td>
              <td>
                {fmt(tf.b, 3)}, {tf.k0} filled on the {tf.side}
                {tf.converged ? '' : ' (did not converge: metafor would stop with an error)'}
              </td>
              <td>a sensitivity analysis, not a corrected estimate</td>
            </tr>
            <tr>
              <td>Observed discovery rate</td>
              <td>
                {fmt(odr.odr, 2)} [{fmt(odr.ci[0], 2)}, {fmt(odr.ci[1], 2)}]
              </td>
              <td>share significant, with prop.test’s interval</td>
            </tr>
            {pc && (
              <tr>
                <td>p-curve</td>
                <td>
                  right skew p {pIs(pc.rightP)}; flatness p {pIs(pc.flatP)}
                </td>
                <td>
                  {pc.rightP < 0.05
                    ? 'more small p-values than H0 gives: evidential value'
                    : 'cannot reject a uniform (H0) p-curve'}
                  {pc.flatP < 0.05 ? '; flatter than 33% power' : ''}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p>
        With 5% significant results the funnel is symmetric around 0 and the pooled estimate is
        close to 0. With 96% the pattern is peculiar: four null results, and 96 studies hugging the
        edge of the triangle. Under H0 p-values are uniform, so most Type 1 errors have p between
        .02 and .05, just outside the triangle; the larger the study, the smaller the effect that is
        just significant. Effects that shrink as precision grows are the signature of publication
        bias. Lakens’s random-effects estimate is d = 0.27 (0.2667 here, as in metafor), highly
        significant, with no true effect at all. Carter and McCullough’s funnel of 198 ego-depletion
        studies looked just like this: d = 0.62 uncorrected, PET d = −0.1; the large registered
        replication that followed found nothing. In a forest plot the same bias shows as interval
        after interval that just excludes 0.
      </p>

      <h3>Trim-and-fill</h3>
      <p>
        Trim-and-fill trims the small studies that make the funnel asymmetric, re-estimates the
        effect, and fills in mirror images of them, around that estimate, on the empty side (the
        hollow circles). For the seed-5 literature it adds 37 studies and lowers the estimate to
        0.23: it signals bias but corrects far too little. It assumes a symmetric funnel and
        performs badly when selection depends on p, the main kind of publication bias. Use it, if at
        all, as a <strong>sensitivity analysis</strong>, and never report its estimate as the
        unbiased effect.
      </p>

      <h3>PET-PEESE</h3>
      <p>
        Meta-regression puts a line through the studies. The precision-effect test (PET) regresses
        effect sizes on their standard errors with weights 1/SE²; its intercept is the effect of a
        study with SE = 0, an infinitely large one:
      </p>
      <Formula>
        PET: d<sub>i</sub> = β<sub>0</sub> + β<sub>1</sub> SE<sub>i</sub> + u<sub>i</sub> PEESE: d
        <sub>i</sub> = β<sub>0</sub> + β<sub>1</sub> SE<sub>i</sub>
        <sup>2</sup> + u<sub>i</sub>
      </Formula>
      <p>
        PET underestimates a true effect, so when its 95% interval excludes 0 the PEESE intercept
        (on the variance) is used instead. For the seed-5 literature PET is 0.0034 [−0.081, 0.088]:
        it cannot reject 0. PET-PEESE works poorly with few studies, with only small studies
        (recommendations ask for 15 to 200 per group), and with heterogeneity; a correlation between
        effect size and sample size can also arise without bias, when power analyses use accurate
        effect sizes.
      </p>
      <p>
        Note: Lakens’s text gives PET d = 0.02 and PEESE d = 0.17 for this literature, but his own
        figure title, rendered from the same code, reads PET 0 and PEESE 0.16, as metafor gives here
        (0.0034 and 0.157).
      </p>

      <h3>p-curve</h3>
      <p>
        A meta-analysis of p-values (Fisher’s method is the oldest) can use a{' '}
        <em>selection model</em>: a model of how the results arose plus a model of which got
        published. p-curve assumes every significant result is published and looks only at those.
        Under H0 significant p-values are uniform (20% in each bin of .01); with a true effect there
        are more small ones. It runs two tests: <em>right skew</em> (more small p-values than H0
        gives, “evidential value”) and <em>flatness</em> (flatter than if the studies had 33%
        power). Both use Stouffer’s Z of each result’s pp-value, the probability, given
        significance, of a result at least as extreme.
      </p>
      {bins && (
        <Curves
          series={[
            {
              label: 'Observed',
              x: [0.01, 0.02, 0.03, 0.04, 0.05],
              y: bins.observed,
            },
            {
              label: '33% power',
              x: [0.01, 0.02, 0.03, 0.04, 0.05],
              y: bins.power33,
              pattern: 'dash',
            },
            {
              label: 'No effect (uniform)',
              x: [0.01, 0.02, 0.03, 0.04, 0.05],
              y: [20, 20, 20, 20, 20],
              pattern: 'dot',
            },
          ]}
          lo={0.01}
          hi={0.05}
          xLabel="p-value (upper end of each bin of .01)"
          yLabel="Percentage of significant results"
          title={`p-curve of ${analysis.significant} significant results`}
        />
      )}
      <p>
        For the seed-5 literature the curve is flat, as it should be with only Type 1 errors: the
        right-skew test is not significant, and the flatness test rejects 33% power. A right-skewed
        curve does not prove there is no bias or that the theory is true; a flat curve does not
        prove the theory wrong. It shows that the studies look like selected Type 1 errors.{' '}
        <em>p-uniform*</em> also uses non-significant results and estimates a corrected effect: d =
        0.0126, p = .3857 in Lakens’s analysis.
      </p>

      <h3>z-curve and the discovery rate</h3>
      <p>
        z-curve turns p-values into absolute z-scores and fits a mixture of normal distributions
        (means 0 to 6) to the significant ones. The <em>observed discovery rate</em> (ODR) is the
        share of significant results; the <em>expected discovery rate</em> (EDR) is the area beyond
        1.96 under the fitted curve, extended to the unpublished results; the{' '}
        <em>expected replication rate</em> (ERR) is the share of significant studies that would be
        significant again. An ODR far above the EDR signals bias. Below are the z-scores, with those
        beyond 1.96 highlighted:
      </p>
      <Histogram
        counts={analysis.zCounts}
        hot={analysis.zCounts.map((_, i) => i >= 8)}
        lo={0}
        hi={24 * Z_BIN}
        xLabel="|z| of each result"
        title={`ODR ${fmt(odr.odr, 2)} [${fmt(odr.ci[0], 2)}, ${fmt(odr.ci[1], 2)}]`}
        labelPeak={false}
      />
      <p>
        For the seed-5 literature the z-scores between 0 and 1.96 are missing. The ODR is 0.96
        [0.89, 0.99]; Lakens’s z-curve gives an EDR of only 0.053 and an ERR of 0.052, the 5% that
        Type 1 errors replicate at (zcurve 2.6 gives 0.053 and 0.054 here; the EM fit varies
        slightly between versions). The EDR interval does not reach the ODR: clear selection bias.
        We do not refit z-curve on this page; the ODR and its interval are computed here.
      </p>

      <h3>Conclusion</h3>
      <p>
        Publication bias affects almost every meta-analysis of the main hypothesis tests in
        articles. Uncorrected estimates overestimate the effect, and corrected ones can still
        mislead; the true effect can turn out to be zero. Check the assumptions of each test (most
        fail with heterogeneity), use several, and code test statistics as well as effect sizes so
        that p-curve and z-curve can be run. None is a silver bullet; all beat taking the pooled
        estimate at face value.
      </p>

      <h3>Test yourself</h3>
      <MultipleChoice
        n={1}
        question="Researchers publish only significant results. What happens to the meta-analytic effect size estimate?"
        options={[
          'It is identical whether or not there is publication bias',
          'It is closer to the true effect size with publication bias',
          'It is inflated with publication bias',
          'It is lower with publication bias',
        ]}
        correct={2}
        explanation="Bias filters out the smaller, non-significant effects."
      />
      <Intervals
        rows={[
          ...q2.studies.map((s, i) => ({
            label: `Study ${i + 1}`,
            est: s.yi,
            lo: s.yi - 1.96 * Math.sqrt(s.vi),
            hi: s.yi + 1.96 * Math.sqrt(s.vi),
          })),
          {
            label: 'RE model',
            est: q2.fit.b[0],
            lo: q2.fit.ci[0][0],
            hi: q2.fit.ci[0][1],
            kind: 'summary' as const,
          },
        ]}
        reference={0}
        lo={-0.2}
        hi={1.4}
        xLabel="Hedges’ g"
        title="The test-yourself set (Lakens, seed 27988)"
      />
      <MultipleChoice
        n={2}
        question="This forest plot looks peculiar. What do you notice?"
        options={[
          'All effect sizes are similar, suggesting large samples and accurate estimates',
          'The studies look designed with perfect a-priori power analyses, all just significant',
          'The intervals only just exclude 0: most studies are just significant, which suggests publication bias',
          'All effects are in the same direction, suggesting unregistered one-sided tests',
        ]}
        correct={2}
        explanation="Every lower limit sits just above 0."
      />
      <MultipleChoice
        n={3}
        question="Which statement is true?"
        options={[
          'With extreme publication bias every study can be significant, but the standard errors make the pooled estimate non-significant',
          'With extreme publication bias every study can be significant, and the pooled estimate is severely inflated, suggesting overwhelming support for H1 when the true effect is small or 0',
          'Most packages correct pooled estimates for publication bias automatically, so they are quite reliable',
          'Whatever the bias, a pooled estimate is severely biased and never reliable',
        ]}
        correct={1}
        explanation={`Here ${fmt(q2.fit.b[0], 2)} [${fmt(q2.fit.ci[0][0], 2)}, ${fmt(q2.fit.ci[0][1], 2)}], with a true effect of 0.`}
      />
      <Funnel
        points={q2.studies.map((s) => ({ yi: s.yi, se: Math.sqrt(s.vi) }))}
        estimate={{ value: q2.fit.b[0], label: `Random effects ${fmt(q2.fit.b[0], 2)}` }}
        lines={[
          { label: 'PET', b0: q2.pp.pet.b, b1: q2.pp.pet.slope, power: 1, pattern: 'solid' },
          {
            label: 'PEESE',
            b0: q2.pp.peese.b,
            b1: q2.pp.peese.slope,
            power: 2,
            pattern: 'dash',
          },
        ]}
        title={`PET ${fmt(q2.pp.pet.b, 2)} [${fmt(q2.pp.pet.ci[0], 2)}, ${fmt(q2.pp.pet.ci[1], 2)}], PEESE ${fmt(q2.pp.peese.b, 2)}`}
      />
      <MultipleChoice
        n={4}
        question="Which statement is true, based on this PET-PEESE meta-regression?"
        options={[
          'PET shows that the true effect is d = 0',
          `PEESE shows that the true effect is d = ${fmt(q2.pp.peese.b, 2)}`,
          `The meta-analysis shows that the true effect is d = ${fmt(q2.fit.b[0], 2)}`,
          'With 10 studies PET has very low power to reject the null, so it is not a reliable indicator of bias, but there may be reason to worry',
        ]}
        correct={3}
        explanation="No method shows the true effect; PET’s interval here runs from −0.27 to 0.43."
      />
      <MultipleChoice
        n={5}
        question="The p-curve of the same ten studies: right skew p = .71, flatness (33% power) p = .012. Which interpretation is correct?"
        options={[
          'We cannot reject the p-value distribution expected under H0, and we can reject the one expected with 33% power',
          'The distribution is not skewed enough to show a true effect, so the theory is incorrect',
          'The distribution is skewed as expected if H1 is true with 33% power',
          'The distribution is flatter than 33% power, so the data were fabricated',
        ]}
        correct={0}
        explanation="Computed here: Z = 0.56, p = .713, and Z = −2.24, p = .012 (the app’s two-sided 33% power). A flat curve says nothing about the theory or about fraud."
      />
      <MultipleChoice
        n={6}
        question="The true effect in these studies is 0. Which statement about their z-curve (ODR 1 [0.66, 1]) is true?"
        options={[
          'The EDR and ERR are both significant, so the effects will replicate',
          'Although the observed discovery rate is 100%, z-curve correctly predicts an expected replication rate of 5%, as only Type 1 errors are significant',
          'z-curve finds no bias, as the EDR and ERR do not differ',
          'The ODR interval runs from 0.66 to 1, so 100% significant results could have happened by chance',
        ]}
        correct={1}
        explanation="zcurve 2.6 gives an EDR of 0.050 and an ERR of 0.025 to 0.055 for these ten p-values (it warns that ten is far too few)."
      />
      <MultipleChoice
        n={7}
        question="Given the analyses above, what would a trim-and-fill analysis add?"
        options={[
          'It would most likely find no missing studies to fill',
          'It has low power and would contradict the p-curve and z-curve',
          'It would indicate bias, as p-curve and z-curve did, but its adjusted estimate does not correct adequately, so it adds nothing',
          'It gives a reliable estimate of the true effect that no other method gives',
        ]}
        correct={2}
        explanation={`Here it fills ${q2.tf.k0} studies and still estimates ${fmt(q2.tf.b, 2)}.`}
      />
      <p>
        <strong>Q8</strong> (open). Can you think of a research question where researchers might
        prefer to publish only <em>non-significant</em> results? (Think of safety studies, or tests
        of a rival’s claim.)
      </p>
      <p>
        <strong>Open questions.</strong> What is the idea behind GRIM? What is publication bias, and
        what is the file-drawer problem? What is true of studies inside a funnel centred on 0? How
        well does trim-and-fill detect and correct bias? What matters for PET-PEESE with few
        studies? What can be concluded from the two p-curve tests?
      </p>

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        12, “Bias detection” (
        <a
          href="https://lakens.github.io/statistical_inferences/12-bias.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; the two literatures are his
        simulations rerun in R with his seeds, and every analysis is checked against metafor,
        prop.test and zcurve.
      </Source>
    </>
  );
}
