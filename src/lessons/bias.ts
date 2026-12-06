// Bias detection for the statistical-inference lessons (after Lakens, Improving Your Statistical Inferences, chapter
// 12): the GRIM test, the test of excessive significance, a literature simulated with publication bias as Lakens
// simulates it, PET-PEESE meta-regression and trim-and-fill as metafor computes them, and the two p-curve tests.

import { pnorm, qnorm, tTestP } from '../engine/stats';
import { hedgesJ, ptNoncentral, randomSource, tCrit } from './inference';
import { hedgesG, rma, type EffectSize } from './meta';

/**
 * Brown and Heathers's GRIM test: can n whole-number answers (on `items` items) average to the reported mean, given
 * its decimals? The nearest achievable means are k / (n · items).
 */
export function grim(mean: number, n: number, decimals: number, items = 1): boolean {
  const total = n * items;
  const k = Math.round(mean * total);
  const tol = 0.5 * 10 ** -decimals + 1e-12;
  return [k - 1, k, k + 1].some((v) => Math.abs(v / total - mean) <= tol);
}

/** The probability that k studies with the given power are all significant (Ioannidis and Trikalinos; Francis). */
export const allSignificant = (power: number, k: number) => power ** k;

export interface PublishedStudy extends EffectSize {
  n: number;
  t: number;
  df: number;
  /** Two-sided p of the Student t-test. */
  p: number;
}

/**
 * k two-group studies of true effect d, a share `pubBias` of them significant in the predicted direction (one-sided p
 * < .025) and the rest non-significant (two-sided p ≥ .05), each redrawn until it qualifies, as in Lakens's script.
 * n per group is a truncated normal (mean 100, SD 100, between 20 and 1000), rounded.
 */
export function simulateLiterature(
  k: number,
  d: number,
  pubBias: number,
  seed: number,
): PublishedStudy[] {
  const r = randomSource(seed);
  const nSig = Math.round(k * pubBias);
  const out: PublishedStudy[] = [];
  for (let i = 0; i < k; i++) {
    let n = 0;
    while (n < 20 || n > 1000) n = 100 + 100 * r.normal();
    n = Math.round(n);
    const df = 2 * n - 2;
    const wantSig = i < nSig;
    for (let tries = 0; tries < 100000; tries++) {
      const m1 = d + r.normal() / Math.sqrt(n);
      const m2 = r.normal() / Math.sqrt(n);
      const sd1 = Math.sqrt((2 * r.gamma((n - 1) / 2)) / (n - 1));
      const sd2 = Math.sqrt((2 * r.gamma((n - 1) / 2)) / (n - 1));
      const sp = Math.sqrt((sd1 * sd1 + sd2 * sd2) / 2);
      const t = (m1 - m2) / (sp * Math.sqrt(2 / n));
      const p = tTestP(t, df);
      const ok = wantSig ? t > 0 && p / 2 < 0.025 : p >= 0.05;
      if (ok) {
        out.push({ ...hedgesG(m1, sd1, n, m2, sd2, n), n, t, df, p });
        break;
      }
    }
  }
  return out;
}

export interface PetPeese {
  pet: { b: number; ci: [number, number]; slope: number };
  peese: { b: number; slope: number };
}

/** PET (effect on standard error) and PEESE (effect on variance), fixed-effect meta-regressions weighted by 1 / v. */
export function petPeese(studies: EffectSize[]): PetPeese {
  const pet = rma(
    studies,
    'FE',
    studies.map((s) => [Math.sqrt(s.vi)]),
  );
  const peese = rma(
    studies,
    'FE',
    studies.map((s) => [s.vi]),
  );
  return {
    pet: { b: pet.b[0], ci: pet.ci[0], slope: pet.b[1] },
    peese: { b: peese.b[0], slope: peese.b[1] },
  };
}

export interface TrimFill {
  /** Number of studies estimated missing, and on which side. */
  k0: number;
  side: 'left' | 'right';
  /** The filled-in (mirrored) studies. */
  filled: EffectSize[];
  b: number;
  se: number;
}

/**
 * Duval and Tweedie's trim-and-fill with the L0 estimator, as metafor's trimfill: the side is the opposite of the sign
 * of the slope on √v; the k0 most extreme studies on the other side are trimmed until k0 is stable, then mirrored
 * around the trimmed estimate and the model is refitted with them.
 */
export function trimFill(studies: EffectSize[], method: 'REML' | 'FE' = 'REML'): TrimFill {
  const slope = rma(
    studies,
    method,
    studies.map((s) => [Math.sqrt(s.vi)]),
  ).b[1];
  const side = slope < 0 ? 'right' : 'left';
  const flip = side === 'right' ? -1 : 1;
  // on the flipped scale missing studies are on the left, so the largest are trimmed
  const sorted = studies.map((s) => ({ yi: flip * s.yi, vi: s.vi })).sort((a, b) => a.yi - b.yi);
  const k = sorted.length;
  let k0 = 0;
  let previous = -1;
  let b = 0;
  for (let iter = 0; iter < 100 && k0 !== previous; iter++) {
    previous = k0;
    b = rma(sorted.slice(0, k - k0), method).b[0];
    const dev = sorted.map((s) => s.yi - b);
    // ranks of |deviation|, ties in order of appearance (R's ties.method = "first")
    const order = dev.map((v, i) => ({ a: Math.abs(v), i })).sort((x, y) => x.a - y.a || x.i - y.i);
    const rank = new Array<number>(k);
    order.forEach((o, r) => (rank[o.i] = r + 1));
    const Sr = dev.reduce((s, v, i) => (v > 0 ? s + rank[i] : s), 0);
    k0 = Math.max(0, Math.round((4 * Sr - k * (k + 1)) / (2 * k - 1)));
  }
  const filled = sorted.slice(k - k0).map((s) => ({ yi: flip * (2 * b - s.yi), vi: s.vi }));
  const fit = rma([...studies, ...filled], method);
  return { k0, side, filled, b: fit.b[0], se: fit.se[0] };
}

export interface PCurve {
  /** Significant results used. */
  k: number;
  /** Right skew: Stouffer's Z of the pp-values p / .05 and its p (small: more small p-values than uniform). */
  rightZ: number;
  rightP: number;
  /** Flatness: Stouffer's Z of the pp-values under 33% power and its p (small: flatter than 33% power). */
  flatZ: number;
  flatP: number;
}

/**
 * Simonsohn, Nelson and Simmons's p-curve on two-sided t-tests (full p-curve, continuous Stouffer tests). Under H0 a
 * significant p is uniform on (0, .05), so p / .05 is uniform; under 33% power, the chance of a result at least as
 * extreme, given significance, is uniform too.
 */
export function pCurve(tests: { t: number; df: number }[]): PCurve {
  const sig = tests.filter((s) => tTestP(s.t, s.df) < 0.05);
  const clamp = (v: number) => Math.min(1 - 1e-12, Math.max(1e-12, v));
  const right = sig.map((s) => clamp(tTestP(s.t, s.df) / 0.05));
  const flat = sig.map((s) => {
    const tc = tCrit(0.05, s.df);
    const ncp = ncpForPower(s.df, tc, 1 / 3);
    // P(T ≥ |t| | 33% power) / P(T ≥ t_crit | 33% power)
    return clamp((1 - ptNoncentral(Math.abs(s.t), s.df, ncp)) / (1 / 3));
  });
  const stouffer = (pp: number[]) => pp.reduce((a, v) => a + qnorm(v), 0) / Math.sqrt(pp.length);
  const rightZ = stouffer(right);
  // under 33% power the flat-test pp-values are uniform; a flat curve has large pp (results not extreme enough)
  const flatZ = stouffer(flat.map((v) => 1 - v));
  return { k: sig.length, rightZ, rightP: pnorm(rightZ), flatZ, flatP: pnorm(flatZ) };
}

const ncpCache = new Map<string, number>();

/** Noncentrality at which a t-test with critical value tc has the given (upper-tail) power. */
function ncpForPower(df: number, tc: number, power: number): number {
  const key = `${df}:${power}`;
  const cached = ncpCache.get(key);
  if (cached !== undefined) return cached;
  let lo = 0;
  let hi = 20;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (1 - ptNoncentral(tc, df, mid) < power) lo = mid;
    else hi = mid;
  }
  ncpCache.set(key, (lo + hi) / 2);
  return (lo + hi) / 2;
}

/**
 * Observed discovery rate with the interval z-curve reports: R's prop.test, the Wilson score interval with continuity
 * correction (Newcombe, 1998).
 */
export function discoveryRate(
  significant: number,
  k: number,
): { odr: number; ci: [number, number] } {
  const p = significant / k;
  const z = qnorm(0.975);
  const z2 = z * z;
  const denom = 2 * (k + z2);
  const lower =
    significant === 0
      ? 0
      : (2 * k * p + z2 - 1 - z * Math.sqrt(z2 - 2 - 1 / k + 4 * p * (k * (1 - p) + 1))) / denom;
  const upper =
    significant === k
      ? 1
      : (2 * k * p + z2 + 1 + z * Math.sqrt(z2 + 2 - 1 / k + 4 * p * (k * (1 - p) - 1))) / denom;
  return { odr: p, ci: [Math.max(0, lower), Math.min(1, upper)] };
}

export interface PCurveBins {
  /** Percentage of the significant p-values in (0, .01], (.01, .02], …, (.04, .05). */
  observed: number[];
  /** Expected percentages if every study had 33% power (uniform under H0 is 20% each). */
  power33: number[];
}

/** The p-curve plot: observed and expected shares of significant two-sided p-values in steps of .01. */
export function pCurveBins(tests: { t: number; df: number }[]): PCurveBins {
  const edges = [0, 0.01, 0.02, 0.03, 0.04, 0.05];
  const sig = tests.filter((s) => tTestP(s.t, s.df) < 0.05);
  const observed = edges.slice(1).map((_, b) => {
    const inBin = sig.filter((s) => {
      const p = tTestP(s.t, s.df);
      return p > edges[b] && p <= edges[b + 1];
    }).length;
    return (100 * inBin) / sig.length;
  });
  const power33 = edges.slice(1).map((_, b) => {
    const share = sig.map((s) => {
      const ncp = ncpForPower(s.df, tCrit(0.05, s.df), 1 / 3);
      // |t| beyond the critical value of a two-sided p, in the predicted direction
      const above = (p: number) => (p === 0 ? 0 : 1 - ptNoncentral(tCrit(p, s.df), s.df, ncp));
      return (above(edges[b + 1]) - above(edges[b])) / (1 / 3);
    });
    return (100 * share.reduce((a, v) => a + v, 0)) / share.length;
  });
  return { observed, power33 };
}

/**
 * Recover each study's two-group t-test from Hedges' g and metafor's variance 2/n + g² / (4n) (equal groups of n):
 * n = (2 + g²/4) / v, d = g / J(2n − 2), t = d √(n/2).
 */
export function testsFromEffects(studies: EffectSize[]): { t: number; df: number }[] {
  return studies.map((s) => {
    const n = Math.round((2 + (s.yi * s.yi) / 4) / s.vi);
    const df = 2 * n - 2;
    return { t: (s.yi / hedgesJ(df)) * Math.sqrt(n / 2), df };
  });
}
