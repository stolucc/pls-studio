// Hollander, Wolfe & Chicken (2014), Nonparametric Statistical Methods, 3rd ed.: the worked examples whose data the
// book prints. Ch. 2, the binomial test and interval: 6 of 7 gaps at p0 = .15 (Example 2.1, exact P .000069), 25 of
// 50 tasters at p0 = 1/3 (Example 2.2, B* = 2.5, P .0062; exact .0108) and 18 of 20 (Example 2.4, Wilson's 95%
// interval (.699, .972), exact one-sided P .0002). Ch. 8: Kendall's τ on the canned tuna data (Example 8.1, Table 8.1: K = 16, τ = 16/36, exact
// one-sided P .060, the large-sample K* = 1.67) and Spearman's rs with ties on the cirrhosis data (Example 8.5,
// Table 8.9: rs = .700 by the ties-corrected formula, rs* = √6 · .700 = 1.71, P .0436; cor.test's t approximation
// prints P = 0.03996). Run with npm run test:webr.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import {
  correlationR,
  correlationScriptR,
  freqTestR,
  freqTestScriptR,
  type CorrelationInput,
  type FreqTestInput,
} from '../rengine/tests';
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
