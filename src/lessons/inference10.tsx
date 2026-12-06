// Statistical inference, lesson 10: meta-analysis, after Lakens (2022), Improving Your Statistical Inferences,
// chapter 11. Random variation in samples, standard errors, a single-study meta-analysis next to a t-test, forest
// plots of simulated studies, fixed and random effects, odds ratios, heterogeneity (Q, I², τ²) and subgroups, and
// what to report so that a study can enter a future meta-analysis.

import { useMemo, useState } from 'react';
import { fmt } from '../format';
import { tTestP } from '../engine/stats';
import { randomSource } from './inference';
import { hedgesG, logOddsRatio, rma, simulateStudies } from './meta';
import { Formula, Intervals, MultipleChoice, Slider, Source, type IntervalRow } from './widgets';

const RECOMMENDATIONS: [string, string][] = [
  [
    'Facilitate cumulative science',
    'Share every data point: effect sizes, group sizes, test statistics and df, means, SDs, correlations between dependent measures, and quotes showing where each came from.',
  ],
  [
    'Facilitate quality control',
    'Say how each effect size was computed and what was assumed for missing data; have two people code independently.',
  ],
  ['Use reporting guidelines', 'Follow PRISMA (or similar) and add the checklist.'],
  [
    'Preregister',
    'Register the protocol (e.g. PROSPERO); a prospective meta-analysis where possible.',
  ],
  [
    'Facilitate reproducibility',
    'Share data files and scripts in free software so others can change inclusion criteria and rerun.',
  ],
  [
    'Recruit expertise',
    'Ask a librarian about the search and a statistician about the effect sizes.',
  ],
];

/** Mean and SD of n draws from N(100, 15). */
function iqSample(n: number, r: ReturnType<typeof randomSource>) {
  let s = 0;
  let ss = 0;
  for (let i = 0; i < n; i++) {
    const x = 100 + 15 * r.normal();
    s += x;
    ss += x * x;
  }
  const m = s / n;
  return { m, sd: Math.sqrt((ss - n * m * m) / (n - 1)) };
}

/** Forest-plot rows for studies and the pooled estimate. */
function forestRows(
  studies: { yi: number; vi: number }[],
  weights: number[],
  pooled: { b: number; lo: number; hi: number; label: string },
): IntervalRow[] {
  const top = Math.max(...weights);
  return [
    ...studies.map((s, i) => ({
      label: `Study ${i + 1}`,
      est: s.yi,
      lo: s.yi - 1.96 * Math.sqrt(s.vi),
      hi: s.yi + 1.96 * Math.sqrt(s.vi),
      weight: weights[i] / top,
    })),
    { label: pooled.label, est: pooled.b, lo: pooled.lo, hi: pooled.hi, kind: 'summary' as const },
  ];
}

export function Inference10() {
  const [iq, setIq] = useState({ n: 10, seed: 1 });
  const [single, setSingle] = useState({ m1: 5.6, sd1: 1.2, m2: 4.9, sd2: 1.3, n: 50 });
  const [sim, setSim] = useState({ k: 12, d: 0.4, tau: 0, seed: 94 });
  const [table, setTable] = useState({ a: 80, c: 70, n: 100 });
  const [het, setHet] = useState(3);

  const samples = useMemo(() => {
    const r = randomSource(iq.seed);
    return [0, 1, 2, 3].map(() => iqSample(iq.n, r));
  }, [iq.n, iq.seed]);

  const g = hedgesG(single.m1, single.sd1, single.n, single.m2, single.sd2, single.n);
  const one = rma([g]);
  const sp = Math.sqrt((single.sd1 ** 2 + single.sd2 ** 2) / 2);
  const t = (single.m1 - single.m2) / (sp * Math.sqrt(2 / single.n));
  const tp = tTestP(t, 2 * single.n - 2);

  const studies = useMemo(
    () => simulateStudies(sim.k, sim.d, sim.tau, sim.seed),
    [sim.k, sim.d, sim.tau, sim.seed],
  );
  const fe = rma(studies, 'FE');
  const re = rma(studies);

  const or = logOddsRatio(table.a, table.n - table.a, table.c, table.n - table.c);

  // fifteen studies of d = 0.5 (manipulation A) and fifteen of d = 0.2 (B)
  const sub = useMemo(() => {
    const a = simulateStudies(15, 0.5, 0, het);
    const b = simulateStudies(15, 0.2, 0, het + 1000);
    const all = [...a, ...b];
    return {
      all: rma(all),
      mods: rma(
        all,
        'REML',
        all.map((_, i) => [i < 15 ? 0 : 1]),
      ),
      a: rma(a),
      b: rma(b),
    };
  }, [het]);

  return (
    <>
      <p>
        Every study is a data point in a future meta-analysis. Small samples give imprecise
        estimates with embarrassingly wide intervals (Cohen); combining studies gives a precise one.
        A meta-analysis can pool the studies in one paper (an <em>internal</em> meta-analysis) or
        everything in the literature. Use open software (metafor in R, or this page’s code) so that
        the analysis can be checked and reproduced.
      </p>

      <h3>Random variation</h3>
      <p>
        IQ has mean 100 and SD 15 in the population. Ten people, 91, 87, 76, 116, 96, 105, 87, 101,
        83 and 106, have mean 94.8; the squared deviations sum to 1347.6, so the SD is √(1347.6 / 9)
        = 12.24. (Lakens writes “approximately 1356” and 12.3; the scores give 1347.6 and 12.24.)
        Draw four samples and see how much they vary:
      </p>
      <div className="lesson-controls">
        {[10, 100, 1000].map((n) => (
          <button key={n} className="btn ghost" onClick={() => setIq((q) => ({ ...q, n }))}>
            n = {n}
          </button>
        ))}
        <button className="btn ghost" onClick={() => setIq((q) => ({ ...q, seed: q.seed + 1 }))}>
          New samples
        </button>
      </div>
      <Formula>
        n = {iq.n}: {samples.map((s) => `M = ${fmt(s.m, 1)}, SD = ${fmt(s.sd, 1)}`).join('; ')}
      </Formula>
      <p>
        The SD of the scores stays near 15 whatever n, only estimated more accurately. The SD of the{' '}
        <em>mean</em>, the <strong>standard error</strong> SE = σ / √n, shrinks: 4.74 for n = 10,
        0.95 for n = 250. A correlation has SE = (1 − r²) / √(n − 2). Studies with smaller standard
        errors get more weight in a meta-analysis.
      </p>

      <h3>A meta-analysis of one study</h3>
      <p>
        A meta-analysis works on effect sizes and their variances. For two groups: Hedges’ g, d
        times the small-sample correction J, with variance ≈ 1/n₁ + 1/n₂ + g² / (2(n₁ + n₂))
        (metafor’s default; Borenstein’s version multiplies by J²). The test of the pooled effect is
        a z-test, not a t-test, so the results differ slightly.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Mean 1"
          value={single.m1}
          min={4}
          max={7}
          step={0.05}
          onChange={(v) => setSingle((s) => ({ ...s, m1: v }))}
        />
        <Slider
          label="n per group"
          value={single.n}
          min={5}
          max={200}
          step={1}
          digits={0}
          onChange={(v) => setSingle((s) => ({ ...s, n: v }))}
        />
      </div>
      <Formula>
        g = {fmt(g.yi, 4)}, variance {fmt(g.vi, 4)}: z = {fmt(one.z[0], 3)}, p = {fmt(one.p[0], 4)},
        95% CI [{fmt(one.ci[0][0], 2)}, {fmt(one.ci[0][1], 2)}]; t-test t = {fmt(t, 3)}, p ={' '}
        {fmt(tp, 4)}
      </Formula>
      <p>
        For 5.6 (SD 1.2) against 4.9 (SD 1.3), 50 per group: g = 0.56 [0.16, 0.95], p = .006; the
        t-test gives t = 2.80, p = .006. (Lakens compares with t = 2.835 from MOTE, but his MOTE
        call has 53 in the second group; with 50 it is 2.798.)
      </p>

      <h3>Many studies: the forest plot</h3>
      <p>
        Effect sizes are not averaged but weighted by their precision, 1 / variance. Each row shows
        a study’s estimate and 95% interval, the square sized by its weight; the diamond is the
        pooled estimate. Freiman et al. (1978) drew the first one to show that many “negative”
        trials had not ruled out a useful effect.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Studies"
          value={sim.k}
          min={2}
          max={30}
          step={1}
          digits={0}
          onChange={(v) => setSim((s) => ({ ...s, k: v }))}
        />
        <Slider
          label="True d"
          value={sim.d}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => setSim((s) => ({ ...s, d: v }))}
        />
        <Slider
          label="Heterogeneity τ"
          value={sim.tau}
          min={0}
          max={0.5}
          step={0.05}
          onChange={(v) => setSim((s) => ({ ...s, tau: v }))}
        />
        <button className="btn ghost" onClick={() => setSim((s) => ({ ...s, seed: s.seed + 1 }))}>
          New studies
        </button>
      </div>
      <Intervals
        rows={forestRows(studies, fe.weights, {
          b: fe.b[0],
          lo: fe.ci[0][0],
          hi: fe.ci[0][1],
          label: 'FE model',
        }).concat([
          { label: 'RE model', est: re.b[0], lo: re.ci[0][0], hi: re.ci[0][1], kind: 'summary' },
        ])}
        reference={0}
        lo={-0.6}
        hi={1.6}
        rowHeight={16}
        xLabel="Hedges’ g (studies of 30 to 100 per group)"
        title={`Fixed effect ${fmt(fe.b[0], 2)} [${fmt(fe.ci[0][0], 2)}, ${fmt(fe.ci[0][1], 2)}]; random effects ${fmt(re.b[0], 2)} [${fmt(re.ci[0][0], 2)}, ${fmt(re.ci[0][1], 2)}]`}
      />
      <Formula>
        Q({fe.df}) = {fmt(fe.Q, 2)}, p = {fmt(fe.Qp, 3)}; τ² = {fmt(re.tau2, 4)}, I² ={' '}
        {fmt(re.I2, 1)}%; {studies.filter((s) => s.yi / Math.sqrt(s.vi) < 1.96).length} of {sim.k}{' '}
        studies not significant on their own
      </Formula>
      <p>
        Even with a true d = 0.4 a research line often starts with one or two non-significant
        studies: think meta-analytically (lesson 3’s mixed results). In a meta-analysis a much lower
        alpha than 5% is sensible.
      </p>

      <h3>Fixed effect or random effects</h3>
      <p>
        A <strong>fixed (equal) effect</strong> model assumes one true effect behind all studies, as
        in a simulation with τ = 0. A <strong>random effects</strong> model lets the true effects
        vary around a mean with SD τ. Borenstein et al. use the fixed model only when the studies
        are functionally identical and you don’t want to generalise; otherwise random effects
        (metafor’s default). Raise τ above: the random-effects interval widens, because it carries
        the uncertainty about the spread of true effects.
      </p>

      <h3>Odds ratios</h3>
      <p>
        For a success–failure outcome the effect size is often the odds ratio OR = AD / BC, analysed
        on the log scale with variance 1/A + 1/B + 1/C + 1/D. Spaced learning: 80 of 100 pass with
        training, 70 of 100 without.
      </p>
      <div className="lesson-controls">
        <Slider
          label="Pass, trained"
          value={table.a}
          min={1}
          max={99}
          step={1}
          digits={0}
          onChange={(v) => setTable((s) => ({ ...s, a: v }))}
        />
        <Slider
          label="Pass, control"
          value={table.c}
          min={1}
          max={99}
          step={1}
          digits={0}
          onChange={(v) => setTable((s) => ({ ...s, c: v }))}
        />
      </div>
      <Formula>
        OR = ({table.a} × {table.n - table.c}) / ({table.n - table.a} × {table.c}) ={' '}
        {fmt(Math.exp(or.yi), 3)}; log OR = {fmt(or.yi, 3)}, variance {fmt(or.vi, 4)}
      </Formula>

      <h3>Heterogeneity</h3>
      <p>
        Explaining why studies differ is arguably the more important use of a meta-analysis.{' '}
        <strong>Cochran’s Q</strong> is the weighted sum of squared deviations from the pooled
        estimate; compared with its df (k − 1) it tests for heterogeneity, with low power when there
        are few studies. <strong>I²</strong> = (Q − (k − 1)) / Q estimates the share of variation
        due to true differences (25, 50, 75%: low, medium, high); Lakens prints the numerator as Q −
        k − 1, a slip for Q − (k − 1). <strong>τ²</strong> is the variance of the true effects, on
        the effect size scale, and does not grow with study precision as I² does. metafor’s I² is τ²
        / (τ² + typical sampling variance), close to the Q version.
      </p>
      <p>
        Lakens’s example: 15 studies of a strong manipulation (d = 0.5) and 15 of a subtle one (d =
        0.2), shuffled. With his seed metafor gives Q(29) = 52.30, p = .005, I² = 45%, τ² = 0.027;
        the manipulation explains it (QM(1) = 17.2, residual QE(28) = 31.6, p = .29).
      </p>
      <div className="lesson-controls">
        <button className="btn ghost" onClick={() => setHet((h) => h + 1)}>
          New set of 30 studies
        </button>
      </div>
      <Formula>
        all 30: {fmt(sub.all.b[0], 3)}, Q(29) = {fmt(sub.all.Q, 2)}, p = {fmt(sub.all.Qp, 4)}, I² ={' '}
        {fmt(sub.all.I2, 1)}%; manipulation as moderator: QM(1) = {fmt(sub.mods.QM ?? 0, 2)}, p ={' '}
        {fmt(sub.mods.QMp ?? 1, 4)}; residual QE(28) = {fmt(sub.mods.Q, 2)}, p ={' '}
        {fmt(sub.mods.Qp, 3)}; A {fmt(sub.a.b[0], 2)}, B {fmt(sub.b.b[0], 2)}
      </Formula>
      <p>
        With few studies the Q test often misses real heterogeneity; with very many it always finds
        some, and I² says how much. Heterogeneity is low in direct replications but high in most
        meta-analyses, which may reflect how little we understand the effects; it also lowers the
        power of the next study.
      </p>

      <h3>Strengths and weaknesses</h3>
      <p>
        “Garbage in, garbage out” (Eysenck, who, ironically, was later found to have published
        fraudulent work): a meta-analysis cannot turn poor studies into a good estimate, which
        studies to include is contested, and meta-analyses inherit the biases of the studies (lesson
        11). On the other hand, pooling similar studies raises power and precision, and an internal
        meta-analysis lets mixed results be published, although selecting which studies to pool adds
        flexibility to p-hack.
      </p>

      <h3>Report for the next meta-analysis</h3>
      <p>
        Best: share the (anonymised) data and code. Otherwise: the n in each group and test, full
        test results for significant and non-significant findings (never “F &lt; 1, ns”), effect
        sizes and how they were computed, exact p values, means and SDs per group, and for
        within-subject designs the correlation between measures. For meta-analyses themselves (only
        1 of 150 in Psychological Bulletin shared code):
      </p>
      <div className="lesson-table-wrap">
        <table className="lesson-table">
          <thead>
            <tr>
              <th>What</th>
              <th>How</th>
            </tr>
          </thead>
          <tbody>
            {RECOMMENDATIONS.map(([what, how]) => (
              <tr key={what}>
                <td>{what}</td>
                <td>{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Questions</h3>
      <MultipleChoice
        n={1}
        question="What is true about the standard deviation of the sample and the standard error as n grows?"
        options={[
          'The SD becomes smaller, the standard error becomes smaller',
          'The SD becomes more accurate, the standard error becomes smaller',
          'The SD becomes smaller, the standard error becomes more accurate',
          'The SD becomes more accurate, the standard error becomes more accurate',
        ]}
        correct={1}
        explanation="σ stays 15; σ / √n shrinks."
      />
      <MultipleChoice
        n={2}
        question="Averaging would let d = 0.7 from 20 people count as much as d = 0.3 from 2000. How is the pooled estimate computed instead?"
        options={[
          'Small studies get a small-study correction',
          'Small studies are ignored',
          'Effect sizes are weighted by their precision, from the standard error',
          'Effect sizes are weighted by their closeness to the pooled estimate',
        ]}
        correct={2}
        explanation="Inverse-variance weights."
      />
      <MultipleChoice
        n={3}
        question="The size of the squares in a forest plot varies with the…"
        options={['power of the study', 'size of the effect', 'sample size', 'Type 1 error rate']}
        correct={2}
        explanation="Through the weight, which depends on the variance and so on n."
      />
      <MultipleChoice
        n={4}
        question="Fixed or random effects for studies from the literature?"
        options={[
          'Fixed, because not all studies are functionally similar',
          'Random, because not all studies are functionally similar',
          'Fixed, as it reduces heterogeneity',
          'Random, as it reduces heterogeneity',
        ]}
        correct={1}
        explanation="Neither model changes the heterogeneity; the random model accounts for it."
      />
      <MultipleChoice
        n={5}
        question="The same five heterogeneous studies analysed with a random effects and a fixed effect model. The difference?"
        options={[
          'None, as every estimate is identical',
          'The same estimate, but a wider interval for random effects',
          'The same estimate, but a narrower interval for random effects',
          'A larger estimate for random effects, as it includes uncertainty about bias',
        ]}
        correct={1}
        explanation="In Lakens’s example 0.30 [0.12, 0.48] against 0.30 [0.15, 0.45]: the estimates differ only in the third decimal. In general the weights change too, so the estimates can differ more."
      />
      <MultipleChoice
        n={6}
        question="Which is true about Cochran’s Q and I²?"
        options={[
          'Q is a test, with low power when there are few studies; I² is an estimate, very uncertain when there are few studies',
          'Q is an estimate, uncertain with few studies; I² is a test, with low power with few studies',
        ]}
        correct={0}
        explanation="metafor’s confint gives I² from 12% to 69% in the 30-study example."
      />
      <MultipleChoice
        n={7}
        question="A strength and a risk of an internal meta-analysis of all studies in a research line?"
        options={[
          'It reduces the Type 1 error rate; selective inclusion adds flexibility to p-hack',
          'It reduces the Type 1 error rate; the estimate may be biased with heterogeneity',
          'It counters publication bias by reporting all results; selective inclusion adds flexibility to p-hack',
          'It counters publication bias; the estimate may be biased with heterogeneity',
        ]}
        correct={2}
        explanation="Report all well-designed studies, not a chosen subset."
      />
      <MultipleChoice
        n={8}
        question="The best way to make a meta-analysis computationally reproducible?"
        options={[
          'Open source software, shared data and shared code',
          'Commercial software that exports only a picture of the forest plot',
        ]}
        correct={0}
        explanation="Anyone can rerun the code on the data."
      />

      <Source>
        Adapted from Daniël Lakens (2022), <em>Improving Your Statistical Inferences</em>, chapter
        11, “Meta-analysis” (
        <a
          href="https://lakens.github.io/statistical_inferences/11-meta.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          lakens.github.io/statistical_inferences
        </a>
        , doi:10.5281/zenodo.6409077), shared under CC BY-NC-SA 4.0; simulations and analyses are
        our own, checked against metafor.
      </Source>
    </>
  );
}
