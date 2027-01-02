// Hollander, Wolfe & Chicken (2014), Nonparametric Statistical Methods, 3rd ed.: the worked examples whose data the
// book prints. Ch. 2, the binomial test and interval: 6 of 7 gaps at p0 = .15 (Example 2.1, exact P .000069), 25 of
// 50 tasters at p0 = 1/3 (Example 2.2, B* = 2.5, P .0062; exact .0108) and 18 of 20 (Example 2.4, Wilson's 95%
// interval (.699, .972), exact one-sided P .0002). Ch. 3, Wilcoxon's signed-rank test of the Hamilton scale
// (Examples 3.1, 3.3, 3.4: T+ = 5, exact P .02, T* = −2.07 with P .0192, Hodges–Lehmann −.460, exact 96% interval
// (−.786, −.010)); ch. 4, the rank-sum test of the chorioamnion data (Examples 4.1, 4.3, 4.4: two-sided exact P .2544,
// one-sided .127, W* = −1.225 with P .110, Hodges–Lehmann −.305, exact 96% interval (−.76, .15)). Ch. 6,
// Kruskal–Wallis on the mucociliary clearance data (Example 6.1: H = .771, χ² P .68, exact P .7108) and the
// Jonckheere–Terpstra test on Hundal's data (Example 6.2: J = 79, var 150.29, J* = 2.04, P .0207, exact P .0231); ch. 7,
// Friedman's test with ties on the rounding-first-base times (Example 7.1: S = 11.1, P .0039) and Page's test on the
// cotton strength data (Example 7.2: L = 158, L* = 2.66, P .0039; exact critical value 155 at .0097). Ch. 8: Kendall's τ on the canned tuna data (Example 8.1, Table 8.1: K = 16, τ = 16/36, exact
// one-sided P .060, the large-sample K* = 1.67) and Spearman's rs with ties on the cirrhosis data (Example 8.5,
// Table 8.9: rs = .700 by the ties-corrected formula, rs* = √6 · .700 = 1.71, P .0436; cor.test's t approximation
// prints P = 0.03996). Run with npm run test:webr.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import {
  anovaR,
  anovaScriptR,
  correlationR,
  correlationScriptR,
  freqTestR,
  freqTestScriptR,
  reliabilityR,
  rmAnovaR,
  ttestR,
  ttestScriptR,
  type CorrelationInput,
  type FreqTestInput,
  type TTestInput,
} from '../rengine/tests';
import { pcorR } from '../rengine/pcor';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const C: Omit<CorrelationInput, 'method'> = {
  vars: ['x', 'y'],
  alternative: 'greater',
  deletion: 'pairwise',
  confidence: 0.95,
};

const twoCols = (x: number[], y: number[]): Dataset => ({
  names: ['x', 'y'],
  cols: [Float64Array.from(x), Float64Array.from(y)],
});

// Table 8.1: Hunter L lightness and consumer panel score of nine lots of canned tuna.
const TUNA = twoCols(
  [44.4, 45.9, 41.9, 53.3, 44.7, 44.1, 50.7, 45.2, 60.1],
  [2.6, 3.1, 2.5, 5.0, 3.6, 4.0, 5.2, 2.8, 3.8],
);
// Table 8.9: total collagen and free proline of seven cirrhotic livers (one tie in each).
const CIRRHOSIS = twoCols(
  [7.1, 7.1, 7.2, 8.3, 9.4, 10.5, 11.4],
  [2.8, 2.9, 2.8, 2.6, 3.5, 4.6, 5.0],
);

it('Example 8.1: Kendall’s τ of the tuna data, exact and large-sample', async () => {
  const exact = await correlationR(TUNA, { ...C, method: 'kendall', exact: true });
  const e = exact.pairs[0];
  near('τ = 16/36', e.r, 16 / 36, 1e-12);
  expect(e.exact).toBe(true);
  // R's T counts the concordant pairs: 26 (K = 2T − 36 = 16).
  same('T', e.stat, 26);
  near('exact one-sided P (pKendall .060; cor.test 0.05972)', e.p, 0.05972, 0.000005 + 1e-9);
  const approx = await correlationR(TUNA, { ...C, method: 'kendall' });
  const a = approx.pairs[0];
  // K* = 16 / {9 · 8 · 23 / 18}^½ = 1.67, P .0475 (from z rounded to 1.67).
  near('K*', a.stat, 1.67, 0.005 + 1e-9);
  near('large-sample P', a.p, 0.0475, 0.0005 + 1e-9);
}, 300_000);

it('Example 8.5: Spearman’s rs with ties, by t (Siegel; cor.test) or z (Hollander, Wolfe & Chicken)', async () => {
  const t = await correlationR(CIRRHOSIS, { ...C, method: 'spearman' });
  near('rs (ties-corrected, 231/330)', t.pairs[0].r, 0.7, 1e-12);
  // cor.test's output in the book: S = 16.8, p-value = 0.03996.
  near('S', t.pairs[0].stat, 16.8, 1e-9);
  near('P by t on n − 2 df', t.pairs[0].p, 0.03996, 0.000005 + 1e-9);
  expect(t.spearmanZ ?? false).toBe(false);
  const z = await correlationR(CIRRHOSIS, { ...C, method: 'spearman', spearmanZ: true });
  expect(z.spearmanZ).toBe(true);
  near('rs* = √6 · .700', z.pairs[0].stat, 1.71, 0.005 + 1e-9);
  near('P by z (z.0436 = 1.71)', z.pairs[0].p, 0.0436, 0.0005 + 1e-9);
  near('rs unchanged', z.pairs[0].r, 0.7, 1e-12);
  // Two-sided and the other direction follow the same z.
  const two = await correlationR(CIRRHOSIS, {
    ...C,
    method: 'spearman',
    spearmanZ: true,
    alternative: 'two.sided',
  });
  near('two-sided P by z', two.pairs[0].p, 2 * z.pairs[0].p, 1e-12);
  const less = await correlationR(CIRRHOSIS, {
    ...C,
    method: 'spearman',
    spearmanZ: true,
    alternative: 'less',
  });
  near('P (less) by z', less.pairs[0].p, 1 - z.pairs[0].p, 1e-12);
  // The exported script carries the z lines.
  const script = await correlationScriptR(CIRRHOSIS, { ...C, method: 'spearman', spearmanZ: true });
  expect(script).toContain('z <- unname(h$estimate) * sqrt(n[i] - 1)');
  expect(script).toContain('h$p.value <- pnorm(z, lower.tail = FALSE)');
}, 300_000);

it('the z option keeps exact p-values where they exist, and applies to Spearman only', async () => {
  // No ties: the exact p is kept with z chosen.
  const ex = await correlationR(TUNA, { ...C, method: 'spearman', exact: true });
  const exz = await correlationR(TUNA, { ...C, method: 'spearman', exact: true, spearmanZ: true });
  expect(exz.pairs[0].exact).toBe(true);
  near('exact p kept', exz.pairs[0].p, ex.pairs[0].p, 1e-15);
  // With ties the pair falls back to the large-sample p: by z when chosen.
  const tie = await correlationR(CIRRHOSIS, {
    ...C,
    method: 'spearman',
    exact: true,
    spearmanZ: true,
  });
  expect(tie.pairs[0].exact).toBe(false);
  near('tied pair by z', tie.pairs[0].p, 0.0436, 0.0005 + 1e-9);
  // Kendall ignores it (the request carries it only for Spearman from the card; R checks the method too).
  const k = await correlationR(TUNA, { ...C, method: 'kendall', spearmanZ: true });
  expect(k.spearmanZ ?? false).toBe(false);
  near('Kendall large-sample P unchanged', k.pairs[0].p, 0.0475, 0.0005 + 1e-9);
}, 300_000);

// B successes of n as a 0/1 column: the binomial test's second category ("1") is the success.
const successes = (b: number, n: number): Dataset => ({
  names: ['s'],
  cols: [Float64Array.from({ length: n }, (_, i) => (i < b ? 1 : 0))],
});
const B: FreqTestInput = {
  type: 'binomial',
  variable: 's',
  testValue: 0.5,
  proportions: [],
  alternative: 'greater',
  confidence: 0.95,
};

it('ch. 2: the binomial test, exact and large-sample, and Wilson’s interval', async () => {
  // Example 2.1: P.15(B ≥ 6) for n = 7.
  const e1 = await freqTestR(successes(6, 7), { ...B, testValue: 0.15 });
  expect(e1.levels).toEqual(['0', '1']);
  near('Example 2.1: exact P', e1.binomial![1].p, 0.000069, 0.0000005 + 1e-12);
  // Example 2.2: B* = (25 − 50/3) / (50 · 1/3 · 2/3)^½ = 2.5, P .0062; exact .0108.
  const e2 = await freqTestR(successes(25, 50), { ...B, testValue: 1 / 3, binomTest: 'z' });
  expect(e2.binomTest).toBe('z');
  near('Example 2.2: B*', e2.binomial![1].stat, 2.5, 1e-12);
  near('Example 2.2: large-sample P', e2.binomial![1].p, 0.0062, 0.00005 + 1e-9);
  const e2x = await freqTestR(successes(25, 50), { ...B, testValue: 1 / 3 });
  near('Example 2.2: exact P', e2x.binomial![1].p, 0.0108, 0.00005 + 1e-9);
  // Example 2.4: Wilson's 95% interval (.699, .972) and the exact one-sided P(B ≥ 18) = .0002.
  const e4 = await freqTestR(successes(18, 20), {
    ...B,
    alternative: 'two.sided',
    binomInterval: 'wilson',
  });
  expect(e4.binomInterval).toBe('wilson');
  near('Example 2.4: Wilson lower', e4.binomial![1].ciLow!, 0.699, 0.0005 + 1e-9);
  near('Example 2.4: Wilson upper', e4.binomial![1].ciHigh!, 0.972, 0.0005 + 1e-9);
  near('Example 2.4: estimate', e4.binomial![1].proportion, 0.9, 1e-12);
  const e4p = await freqTestR(successes(18, 20), B);
  near('Example 2.4: exact one-sided P', e4p.binomial![1].p, 0.0002, 0.00005 + 1e-9);
}, 300_000);

it('ch. 2: the other intervals follow their formulas (Comments 19–21), one-sided bounds as binom.test', async () => {
  const d = successes(18, 20);
  const two = { ...B, alternative: 'two.sided' as const };
  const z = 1.959963984540054;
  const [cp, ac, wd] = await Promise.all([
    freqTestR(d, two),
    freqTestR(d, { ...two, binomInterval: 'agresti' }),
    freqTestR(d, { ...two, binomInterval: 'wald' }),
  ]);
  expect(cp.binomInterval).toBe('clopper');
  // Clopper–Pearson (binom.test): (.683, .988).
  near('Clopper–Pearson lower', cp.binomial![1].ciLow!, 0.683, 0.0005 + 1e-9);
  near('Clopper–Pearson upper', cp.binomial![1].ciHigh!, 0.9877, 0.00005 + 1e-9);
  const nt = 20 + z * z;
  const pt = (18 + (z * z) / 2) / nt;
  near(
    'Agresti–Coull lower',
    ac.binomial![1].ciLow!,
    pt - z * Math.sqrt((pt * (1 - pt)) / nt),
    1e-12,
  );
  near(
    'Agresti–Coull upper',
    ac.binomial![1].ciHigh!,
    pt + z * Math.sqrt((pt * (1 - pt)) / nt),
    1e-12,
  );
  // Laplace–Wald is not truncated: its upper end passes 1 here.
  near('Wald lower', wd.binomial![1].ciLow!, 0.9 - z * Math.sqrt(0.09 / 20), 1e-12);
  near('Wald upper', wd.binomial![1].ciHigh!, 0.9 + z * Math.sqrt(0.09 / 20), 1e-12);
  // Clipped on request: the upper end becomes 1, the lower end stays; Clopper-Pearson ignores the option.
  const [wc, cpc] = await Promise.all([
    freqTestR(d, { ...two, binomInterval: 'wald', binomClip: true }),
    freqTestR(d, { ...two, binomClip: true }),
  ]);
  expect(wc.binomClip).toBe(true);
  same('Wald clipped upper', wc.binomial![1].ciHigh!, 1);
  near('Wald clipped lower', wc.binomial![1].ciLow!, 0.9 - z * Math.sqrt(0.09 / 20), 1e-12);
  near('the other category, clipped lower', wc.binomial![0].ciLow!, 0, 1e-15);
  expect(cpc.binomClip ?? null).toBeNull();
  near('Clopper–Pearson, clip ignored', cpc.binomial![1].ciHigh!, 0.9877, 0.00005 + 1e-9);
  // One-sided: Wilson's lower bound at z.05, upper end 1; the other category of the same table gets its own.
  const g = await freqTestR(d, { ...B, binomInterval: 'wilson' });
  const z1 = 1.6448536269514722;
  const wl =
    (0.9 + (z1 * z1) / 40 - z1 * Math.sqrt(0.09 / 20 + (z1 * z1) / 1600)) / (1 + (z1 * z1) / 20);
  near('Wilson one-sided lower', g.binomial![1].ciLow!, wl, 1e-12);
  same('Wilson one-sided upper', g.binomial![1].ciHigh!, 1);
  near('the other category’s estimate', g.binomial![0].proportion, 0.1, 1e-12);
  // The exported script carries the formulas.
  const script = await freqTestScriptR(d, { ...two, binomTest: 'z', binomInterval: 'wilson' });
  expect(script).toContain('z <- (B - n * 0.5) / sqrt(n * 0.5 * (1 - 0.5))');
  expect(script).toContain('Wilson (score) interval');
}, 300_000);

it('Siegel (1956), Table 7.1: Cochran’s Q from the printed margins', async () => {
  // Q depends on the data only through the column totals (G = 13, 13, 3), the row totals' sum (ΣL = 29) and sum of
  // squares (ΣL² = 63) and N = 18 (Siegel's eq. 7.2), which Siegel prints; his table's rows are rebuilt to match:
  // 3 rows 1 1 1, 8 rows 1 1 0, 2 rows 1 0 0, 2 rows 0 1 0, 3 rows 0 0 0.
  const rows = [
    ...Array<number[]>(3).fill([1, 1, 1]),
    ...Array<number[]>(8).fill([1, 1, 0]),
    ...Array<number[]>(2).fill([1, 0, 0]),
    ...Array<number[]>(2).fill([0, 1, 0]),
    ...Array<number[]>(3).fill([0, 0, 0]),
  ];
  const data: Dataset = {
    names: ['i1', 'i2', 'i3'],
    cols: [0, 1, 2].map((j) => Float64Array.from(rows.map((r) => r[j]))),
  };
  const r = await freqTestR(data, {
    type: 'cochran',
    variable: '',
    testValue: 0.5,
    proportions: [],
    alternative: 'two.sided',
    confidence: 0.95,
    vars: ['i1', 'i2', 'i3'],
  });
  same('N', r.n, 18);
  // Q = (3 − 1)[3(13² + 13² + 3²) − 29²] / (3 · 29 − 63) = 400/24 = 16.7, df 2, p < .001.
  near('Q', r.cochran!.stat, 16.7, 0.05 + 1e-9);
  near('Q (exactly 400/24)', r.cochran!.stat, 400 / 24, 1e-9);
  same('df', r.cochran!.df, 2);
  expect(r.cochran!.p).toBeLessThan(0.001);
  near('shares of “yes”', r.proportions![2], 3 / 18, 1e-12);
}, 300_000);

const TT: TTestInput = {
  type: 'independent',
  vars: [],
  pairs: [],
  group: '',
  testValue: 0,
  student: false,
  welch: false,
  rank: true,
  alternative: 'two.sided',
  confidence: 0.95,
};

it('ch. 4: the rank-sum test, exact and large-sample, with the Hodges–Lehmann estimate and interval', async () => {
  // Table 4.1: term (X, first group) and 12–26 weeks (Y, second group).
  const term = [0.8, 0.83, 1.89, 1.04, 1.45, 1.38, 1.91, 1.64, 0.73, 1.46];
  const weeks = [1.15, 0.88, 0.9, 0.74, 1.21];
  const data: Dataset = {
    names: ['pd', 'age'],
    cols: [
      Float64Array.from([...term, ...weeks]),
      Float64Array.from([...term.map(() => 1), ...weeks.map(() => 2)]),
    ],
  };
  const two = { ...TT, vars: ['pd'], group: 'age' };
  const ex = await ttestR(data, { ...two, rankP: 'exact', rankCi: true, confidence: 0.96 });
  expect(ex.rankP).toBe('exact');
  expect(ex.rows[0].rankExact).toBe(true);
  const h = ex.rows[0].rank!;
  // R's W is U' = mn − U = 50 − 15 = 35 (the book's W = 30 is the second group's rank sum).
  same('W (R)', h.stat, 35);
  near('Example 4.1: two-sided exact P', h.p, 0.2544, 0.00005 + 1e-9);
  // Hodges–Lehmann: the book's Y − X estimate −.305 and interval (−.76, .15); the app gives X − Y.
  near('Example 4.3: Hodges–Lehmann', h.estimate!, 0.305, 1e-9);
  near('Example 4.4: 96% interval, lower', h.ciLow!, -0.15, 1e-9);
  near('Example 4.4: 96% interval, upper', h.ciHigh!, 0.76, 1e-9);
  const g = { ...two, alternative: 'greater' as const };
  const exG = await ttestR(data, { ...g, rankP: 'exact' });
  near('Example 4.1: one-sided exact P', exG.rows[0].rank!.p, 0.127, 0.0005 + 1e-9);
  const nG = await ttestR(data, { ...g, rankP: 'normal' });
  near('Example 4.1: W* = −1.225, one-sided P .110', nG.rows[0].rank!.p, 0.11, 0.0005 + 1e-9);
  // The default (R's exact = FALSE, corrected) is neither: .1223.
  const cG = await ttestR(data, g);
  expect(cG.rankP).toBe('corrected');
  near('continuity-corrected one-sided P', cG.rows[0].rank!.p, 0.1223118, 0.0000005 + 1e-9);
  expect(cG.rows[0].rank!.ciLow ?? null).toBeNull();
}, 300_000);

it('ch. 3: the signed-rank test of paired data, exact and large-sample, with Hodges–Lehmann', async () => {
  // Table 3.1: pre (X) and post (Y); the app tests pre − post, the book Z = post − pre.
  const pre = [1.83, 0.5, 1.62, 2.48, 1.68, 1.88, 1.55, 3.06, 1.3];
  const post = [0.878, 0.647, 0.598, 2.05, 1.06, 1.29, 1.06, 3.14, 1.29];
  const data: Dataset = {
    names: ['pre', 'post'],
    cols: [Float64Array.from(pre), Float64Array.from(post)],
  };
  const paired = { ...TT, type: 'paired' as const, pairs: [['pre', 'post']] as [string, string][] };
  const ex = await ttestR(data, { ...paired, alternative: 'greater', rankP: 'exact' });
  // V = 45 − T+ = 40 (T+ = 5 for post − pre).
  same('V', ex.rows[0].rank!.stat, 40);
  near('Example 3.1: exact P (.02)', ex.rows[0].rank!.p, 0.01953125, 1e-9);
  const nz = await ttestR(data, { ...paired, alternative: 'greater', rankP: 'normal' });
  near('Example 3.1: T* = −2.07, P .0192', nz.rows[0].rank!.p, 0.0192, 0.0002 + 1e-9);
  const hl = await ttestR(data, { ...paired, rankP: 'exact', rankCi: true, confidence: 0.96 });
  near('Example 3.3: Hodges–Lehmann (−.460)', hl.rows[0].rank!.estimate!, 0.46, 1e-9);
  near('Example 3.4: 96% interval (−.786, −.010), lower', hl.rows[0].rank!.ciLow!, 0.01, 1e-9);
  near('Example 3.4: 96% interval, upper', hl.rows[0].rank!.ciHigh!, 0.786, 1e-9);
  // One sample: the differences against 0 give the same test.
  const one = await ttestR(
    { names: ['z'], cols: [Float64Array.from(pre.map((x, i) => x - post[i]))] },
    { ...TT, type: 'one', vars: ['z'], rankP: 'exact', rankCi: true, confidence: 0.96 },
  );
  near('one sample: Hodges–Lehmann', one.rows[0].rank!.estimate!, 0.46, 1e-9);
  near('one sample: P', one.rows[0].rank!.p, 2 * 0.01953125, 1e-9);
  // Each row says whether R's p is exact (R 4.6 computes it with ties and zeros too: 2/64 here).
  const tied = await ttestR(
    { names: ['z'], cols: [Float64Array.from([1, 1, 2, 3, -1, 4, 5, 2])] },
    { ...TT, type: 'one', vars: ['z'], rankP: 'exact' },
  );
  expect(tied.rows[0].rankExact).toBe(true);
  near('exact p with ties', tied.rows[0].rank!.p, 0.03125, 1e-12);
  const corrected = await ttestR(
    { names: ['z'], cols: [Float64Array.from([1, 1, 2, 3, -1, 4, 5, 2])] },
    { ...TT, type: 'one', vars: ['z'] },
  );
  expect(corrected.rows[0].rankExact ?? null).toBeNull();
  const script = await ttestScriptR(data, { ...paired, rankP: 'normal', rankCi: true });
  expect(script).toContain('exact = FALSE, correct = FALSE, conf.int = TRUE, conf.level = 0.95');
}, 300_000);

it('ch. 6: Kruskal–Wallis, by χ² and exactly (Example 6.1)', async () => {
  // Table 6.1: normal subjects, obstructive airway disease, asbestosis.
  const y = [2.9, 3.0, 2.5, 2.6, 3.2, 3.8, 2.7, 4.0, 2.4, 2.8, 3.4, 3.7, 2.2, 2.0];
  const g = [1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3];
  const data: Dataset = { names: ['y', 'g'], cols: [Float64Array.from(y), Float64Array.from(g)] };
  const input = {
    dependent: 'y',
    factors: ['g'],
    covariates: [],
    ssType: 'III' as const,
    interactions: true,
    confidence: 0.95,
  };
  const r = await anovaR(data, { ...input, kruskalExact: true });
  near('H', r.kruskal!.stat, 0.771, 0.0005 + 1e-9);
  near('large-sample P (.68)', r.kruskal!.p, 0.68, 0.005 + 1e-9);
  near('exact P (pKW .7108)', r.kruskalExact!.p!, 0.7108, 0.00005 + 1e-9);
  same('assignments 14!/(5! 4! 5!)', r.kruskalExact!.arrangements, 252252);
  const plain = await anovaR(data, input);
  expect(plain.kruskalExact ?? null).toBeNull();
  const script = await anovaScriptR(data, { ...input, kruskalExact: true });
  expect(script).toContain('kruskalExact <- local({');
  // Above a million assignments the exact p is not computed, and the count says why.
  const big = await anovaR(
    {
      names: ['y', 'g'],
      cols: [
        Float64Array.from({ length: 30 }, (_, i) => (i * 7) % 30),
        Float64Array.from({ length: 30 }, (_, i) => (i % 3) + 1),
      ],
    },
    { ...input, kruskalExact: true },
  );
  expect(big.kruskalExact!.p ?? null).toBeNull();
  expect(big.kruskalExact!.arrangements).toBeGreaterThan(1e6);
}, 300_000);

it('ch. 6: the Jonckheere–Terpstra test of ordered alternatives, with ties (Example 6.2)', async () => {
  // Table 6.6: pieces processed with no, rough and accurate information about one's output.
  const y = [40, 35, 38, 43, 44, 41, 38, 40, 47, 44, 40, 42, 48, 40, 45, 43, 46, 44];
  const g = y.map((_, i) => Math.floor(i / 6) + 1);
  const data: Dataset = { names: ['y', 'g'], cols: [Float64Array.from(y), Float64Array.from(g)] };
  const input = {
    dependent: 'y',
    factors: ['g'],
    covariates: [],
    ssType: 'III' as const,
    interactions: true,
    confidence: 0.95,
  };
  const r = await anovaR(data, { ...input, jonckheere: 'increasing' });
  const j = r.jonckheere!;
  expect(j.direction).toBe('increasing');
  same('J = 22 + 30.5 + 26.5', j.J, 79);
  same('E0(J)', j.mean, 54);
  near('ties-corrected var0(J)', j.var, 150.29, 0.005 + 1e-9);
  near('J*', j.z, 2.04, 0.005 + 1e-9);
  near('large-sample P', j.p, 0.0207, 0.00005 + 1e-9);
  // The book's exact P .0231 (pJCK) is read from the null distribution of untied data (as its critical value
  // cJCK(.0490) = 75 is); the exact P given the ties is .0210 (the recursion is checked against every assignment in
  // the next test; 200,000 random assignments gave .0212).
  near('exact P, untied tables (pJCK)', j.pExactUntied!, 0.0231, 0.00005 + 1e-9);
  near('exact P given the ties', j.pExact!, 0.021, 0.0005 + 1e-9);
  // Decreasing: the levels reversed, J = 108 − 79.
  const d = await anovaR(data, { ...input, jonckheere: 'decreasing' });
  same('J, decreasing', d.jonckheere!.J, 29);
  near('J*, decreasing', d.jonckheere!.z, -2.04, 0.005 + 1e-9);
  expect((await anovaR(data, input)).jonckheere ?? null).toBeNull();
  const script = await anovaScriptR(data, { ...input, jonckheere: 'increasing' });
  expect(script).toContain('jonckheere <- local({');
}, 300_000);

it('the Jonckheere–Terpstra exact p without ties matches every assignment', async () => {
  // 3, 2 and 3 cases: 8!/(3! 2! 3!) = 560 assignments, enumerated in R: 17 reach the observed J.
  const y = [1.2, 3.4, 2.2, 5.1, 4.4, 6.3, 2.9, 7.7];
  const g = [1, 1, 1, 2, 2, 3, 3, 3];
  const data: Dataset = { names: ['y', 'g'], cols: [Float64Array.from(y), Float64Array.from(g)] };
  const r = await anovaR(data, {
    dependent: 'y',
    factors: ['g'],
    covariates: [],
    ssType: 'III',
    interactions: true,
    confidence: 0.95,
    jonckheere: 'increasing',
  });
  near('exact P', r.jonckheere!.pExact!, 17 / 560, 1e-12);
  expect(r.jonckheere!.pExactUntied ?? null).toBeNull();
}, 300_000);

it('ch. 7: Friedman’s test with ties (Example 7.1)', async () => {
  // Table 7.1: round out, narrow angle, wide angle; 22 players.
  const out = [
    5.4, 5.85, 5.2, 5.55, 5.9, 5.45, 5.4, 5.45, 5.25, 5.85, 5.25, 5.65, 5.6, 5.05, 5.5, 5.45, 5.55,
    5.45, 5.5, 5.65, 5.7, 6.3,
  ];
  const narrow = [
    5.5, 5.7, 5.6, 5.5, 5.85, 5.55, 5.4, 5.5, 5.15, 5.8, 5.2, 5.55, 5.35, 5.0, 5.5, 5.55, 5.55, 5.5,
    5.45, 5.6, 5.65, 6.3,
  ];
  const wide = [
    5.55, 5.75, 5.5, 5.4, 5.7, 5.6, 5.35, 5.35, 5.0, 5.7, 5.1, 5.45, 5.45, 4.95, 5.4, 5.5, 5.35,
    5.55, 5.25, 5.4, 5.55, 6.25,
  ];
  const data: Dataset = {
    names: ['out', 'narrow', 'wide'],
    cols: [Float64Array.from(out), Float64Array.from(narrow), Float64Array.from(wide)],
  };
  const r = await rmAnovaR(data, {
    levels: ['out', 'narrow', 'wide'],
    factorName: 'method',
    between: '',
  });
  // S = 12[(53 − 44)² + (47 − 44)² + (32 − 44)²] / [22 · 3 · 4 − (6 + 6 + 6 + 6)/2] = 11.1, P .0039
  near('S (ties-corrected)', r.friedman!.stat, 11.1, 0.05 + 1e-9);
  near('S exactly 2808/252', r.friedman!.stat, 2808 / 252, 1e-9);
  // The book's .0039 is 1 − pchisq(11.1, 2), from S rounded to 11.1; S = 11.143 gives .0038.
  near('P (.0039 from the rounded S)', r.friedman!.p, 0.0039, 0.0001 + 1e-9);
  near('P from S = 11.143', r.friedman!.p, 0.0038, 0.00005 + 1e-9);
}, 300_000);

it('ch. 7: Page’s test of ordered alternatives (Example 7.2)', async () => {
  // Table 7.5: strength index of cotton at 144, 108, 72, 54 and 36 lb of potash per acre; three blocks.
  const cols = [
    [7.46, 7.68, 7.21],
    [7.17, 7.57, 7.8],
    [7.76, 7.73, 7.74],
    [8.14, 8.15, 7.87],
    [7.63, 8.0, 7.93],
  ];
  const levels = ['k144', 'k108', 'k72', 'k54', 'k36'];
  const data: Dataset = { names: levels, cols: cols.map((x) => Float64Array.from(x)) };
  const input = { levels, factorName: 'potash', between: '' };
  const r = await rmAnovaR(data, { ...input, page: 'increasing' });
  const p = r.page!;
  expect(p.direction).toBe('increasing');
  // Three subjects and five levels: too few for Mauchly's test and the multivariate tests, which are left out
  // (with a warning saying why); the univariate and rank tests remain.
  expect(r.sphericity).toBeNull();
  expect(r.warnings.join(' ')).toContain('too few subjects for Mauchly');
  expect(r.friedman).not.toBeNull();
  same('L = 5 + 2(5) + 3(9) + 4(14) + 5(12)', p.L, 158);
  same('E0(L)', p.mean, 135);
  same('var0(L)', p.var, 75);
  near('L* = 23 / √75', p.z, 2.66, 0.005 + 1e-9);
  // The book's .0039 is 1 − pnorm(2.66), from L* rounded; L* = 23/√75 = 2.6558 gives .00396.
  near('large-sample P (.0039 from the rounded L*)', p.p, 0.0039, 0.0001 + 1e-9);
  near('large-sample P from L* = 2.6558', p.p, 0.003956, 0.0000005 + 1e-9);
  // The book prints the exact critical value, cPage(.0097, 5, 3) = 155: P0(L ≥ 155) = .0097. Swapping the first
  // block's values at 108 and 72 lb (ranks 1 and 4) gives L = 158 − 3 = 155 and so that P. L = 158 itself has
  // P .002492 (counted over all 120³ orders in R).
  near('exact P(L ≥ 158)', p.pExact!, 0.002492477, 1e-9);
  const swappedCols = cols.map((x) => [...x]);
  [swappedCols[1][0], swappedCols[2][0]] = [swappedCols[2][0], swappedCols[1][0]];
  const swapped = await rmAnovaR(
    { names: levels, cols: swappedCols.map((x) => Float64Array.from(x)) },
    { ...input, page: 'increasing' },
  );
  same('L with the swap', swapped.page!.L, 155);
  near('exact P(L ≥ 155) = .0097', swapped.page!.pExact!, 0.0097, 0.00005 + 1e-9);
  const d = await rmAnovaR(data, { ...input, page: 'decreasing' });
  same('L, decreasing', d.page!.L, 112);
  expect((await rmAnovaR(data, input)).page ?? null).toBeNull();
}, 300_000);

it('Siegel (1956), Tables 9.11 and 9.13: Kendall’s W, and with Kendall’s (1948) ties corrected', async () => {
  const raters = (cols: number[][]): Dataset => ({
    names: ['X', 'Y', 'Z'],
    cols: cols.map((x) => Float64Array.from(x)),
  });
  const input = { type: 'kendallw' as const, vars: ['X', 'Y', 'Z'], confidence: 0.95 };
  // Table 9.11: three executives rank six applicants; s = 25.5, W = 25.5 / 157.5 = .16.
  const jobs = await reliabilityR(
    raters([
      [1, 6, 3, 2, 5, 4],
      [1, 5, 6, 4, 2, 3],
      [6, 3, 2, 5, 4, 1],
    ]),
    input,
  );
  near('Table 9.11: W (.16)', jobs.kendall![0].w, 0.16, 0.005 + 1e-9);
  near('Table 9.11: W = 25.5 / 157.5', jobs.kendall![0].w, 25.5 / 157.5, 1e-12);
  // Table 9.13: ten entities ranked on three variables, with ties (Kendall 1948a, p. 83): s = 591, ΣT = 9.5.
  const tied = await reliabilityR(
    raters([
      [1, 4.5, 2, 4.5, 3, 7.5, 6, 9, 7.5, 10],
      [2.5, 1, 2.5, 4.5, 4.5, 8, 9, 6.5, 10, 6.5],
      [2, 1, 4.5, 4.5, 4.5, 4.5, 8, 8, 8, 10],
    ]),
    input,
  );
  const [plain, corrected] = tied.kendall!;
  near('Table 9.13: W uncorrected (.796)', plain.w, 0.796, 0.0005 + 1e-9);
  near('Table 9.13: W corrected for ties (.828)', corrected.w, 0.828, 0.0005 + 1e-9);
  near('Table 9.13: W corrected = 591 / (742.5 − 3 · 9.5)', corrected.w, 591 / 714, 1e-12);
}, 300_000);

it('Siegel (1956), pp. 224–228: Kendall’s partial rank correlation τxy.z', async () => {
  const ranks = (x: number[], y: number[], z: number[]): Dataset => ({
    names: ['X', 'Y', 'Z'],
    cols: [x, y, z].map((c) => Float64Array.from(c)),
  });
  const input = { vars: ['X', 'Y'], controls: ['Z'], method: 'kendall' as const };
  // p. 224: four subjects; Table 9.8 gives A = 4, B = 0, C = 1, D = 1, so τxy.z = 4 / √40 = .63 (eq. 9.12).
  const four = await pcorR(ranks([3, 1, 2, 4], [2, 1, 3, 4], [1, 2, 3, 4]), input);
  near('p. 226: τxy.z (.63)', four.pairs[0].partial.r, 0.63, 0.005 + 1e-9);
  near(
    'p. 226: τxy.z = (AD − BC) / √((A+B)(C+D)(A+C)(B+D))',
    four.pairs[0].partial.r,
    4 / Math.sqrt(40),
    1e-12,
  );
  // Table 9.10: twelve subjects' ranks on social status striving (X), authoritarianism (Y) and
  // conformity (Z, with ties). Siegel's τxy = .67, τxz = .39 and τyz = .36 (ties corrected, eq. 9.10).
  const data = ranks(
    [3, 4, 2, 1, 8, 11, 10, 6, 7, 12, 5, 9],
    [2, 6, 5, 1, 10, 9, 8, 3, 4, 12, 7, 11],
    [1.5, 1.5, 3.5, 3.5, 5, 6, 7, 8, 9, 10.5, 10.5, 12],
  );
  const r = await pcorR(data, input);
  // His .62 comes from the two-decimal τs in eq. 9.13; the unrounded τs give .614.
  const rounded = (0.67 - 0.36 * 0.39) / Math.sqrt((1 - 0.36 ** 2) * (1 - 0.39 ** 2));
  near('p. 228: eq. 9.13 with the printed τs (.62)', rounded, 0.62, 0.005 + 1e-9);
  // (Kendall τb of the table, as R's cor(method = "kendall") gives them)
  const txy = 2 / 3;
  const txz = 0.38770175;
  const tyz = 0.35668561;
  near(
    'τxy.z by eq. 9.13 from the unrounded τs',
    r.pairs[0].partial.r,
    (txy - txz * tyz) / Math.sqrt((1 - txz ** 2) * (1 - tyz ** 2)),
    1e-5,
  );
  near('τxy.z (.614)', r.pairs[0].partial.r, 0.6135709, 1e-6);
}, 300_000);
