// Hollander, Wolfe & Chicken (2014), Nonparametric Statistical Methods, 3rd ed., ch. 8: the worked examples whose
// data the book prints. Kendall's τ on the canned tuna data (Example 8.1, Table 8.1: K = 16, τ = 16/36, exact
// one-sided P .060, the large-sample K* = 1.67) and Spearman's rs with ties on the cirrhosis data (Example 8.5,
// Table 8.9: rs = .700 by the ties-corrected formula, rs* = √6 · .700 = 1.71, P .0436; cor.test's t approximation
// prints P = 0.03996). Run with npm run test:webr.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { correlationR, correlationScriptR, type CorrelationInput } from '../rengine/tests';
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
