// Group sequential designs for the statistical-inference lessons (after Lakens, Improving Your Statistical
// Inferences, chapter 10), computed as rpact computes them. The z statistic at a look with information rate t is
// Z = S / √t, where S is a Brownian motion with drift θ: from one look to the next S gains a normal increment with
// mean θ·Δt and variance Δt. The probabilities of stopping at each look are integrals over the region where the study
// continued, carried from look to look on a grid (Jennison and Turnbull, 2000, chapter 19), by Simpson's rule.

import { bisect, pnorm, qnorm } from '../engine/stats';
import { tUpper } from './inference';

export type Design = 'P' | 'OF' | 'HP' | 'WT' | 'asP' | 'asOF' | 'asUser';

const phi = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** Grid intervals per look; Simpson's rule needs an even number. */
const STEPS = 160;
/** Where an unbounded side of the continuation region is cut, in z. */
const FAR = 12;

export interface StopProbs {
  /** Probability of stopping at each look by crossing the upper (rejection) bound. */
  upper: number[];
  /** Probability of stopping at each look below the lower bound (the mirrored bound, or a futility bound). */
  lower: number[];
  /** Probability of reaching each look. */
  reach: number[];
}

/**
 * Stopping probabilities at each look, for z-boundaries `upper` (stop when Z ≥ upper) and `lower` (stop when Z ≤
 * lower; −Infinity for none), information rates `rates` and drift θ (the expected z at full information).
 */
export function stopProbabilities(
  rates: number[],
  upper: number[],
  lower: number[],
  theta: number,
): StopProbs {
  const K = rates.length;
  const up: number[] = [];
  const down: number[] = [];
  const reach: number[] = [];
  // the sub-density of S at the previous look on its continuation grid: points s, weights w (density · Simpson weight)
  let s: number[] = [];
  let w: number[] = [];
  for (let k = 0; k < K; k++) {
    const t = rates[k];
    const dt = k === 0 ? t : t - rates[k - 1];
    const sd = Math.sqrt(dt);
    const hi = Math.min(upper[k], FAR + Math.max(0, theta * Math.sqrt(t))) * Math.sqrt(t);
    const lo = Math.max(lower[k], -FAR + Math.min(0, theta * Math.sqrt(t))) * Math.sqrt(t);
    // P(S_k ≥ b) and P(S_k ≤ a), and the density of S_k on the new grid, given the earlier mass
    const tailUp = (b: number) =>
      k === 0
        ? 1 - pnorm((b - theta * t) / sd)
        : sumOver(s, w, (u) => 1 - pnorm((b - u - theta * dt) / sd));
    const tailDown = (a: number) =>
      k === 0
        ? pnorm((a - theta * t) / sd)
        : sumOver(s, w, (u) => pnorm((a - u - theta * dt) / sd));
    reach.push(k === 0 ? 1 : w.reduce((a, b) => a + b, 0));
    up.push(Number.isFinite(upper[k]) ? tailUp(hi) : 0);
    down.push(Number.isFinite(lower[k]) ? tailDown(lo) : 0);
    if (k === K - 1 || hi <= lo) break;
    const h = (hi - lo) / STEPS;
    const ns: number[] = [];
    const nw: number[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const x = lo + i * h;
      const dens =
        k === 0
          ? phi((x - theta * t) / sd) / sd
          : sumOver(s, w, (u) => phi((x - u - theta * dt) / sd) / sd);
      const simpson = i === 0 || i === STEPS ? 1 : i % 2 ? 4 : 2;
      ns.push(x);
      nw.push((dens * simpson * h) / 3);
    }
    s = ns;
    w = nw;
  }
  while (up.length < K) {
    up.push(0);
    down.push(0);
    reach.push(0);
  }
  return { upper: up, lower: down, reach };
}

function sumOver(s: number[], w: number[], f: (u: number) => number): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) total += w[i] * f(s[i]);
  return total;
}

/** Lan–DeMets spending of a one-sided alpha by information rate t: Pocock-like and O'Brien–Fleming-like. */
export function spent(design: 'asP' | 'asOF', alpha: number, t: number): number {
  if (t >= 1) return alpha;
  return design === 'asP'
    ? alpha * Math.log(1 + (Math.E - 1) * t)
    : 2 * (1 - pnorm(qnorm(1 - alpha / 2) / Math.sqrt(t)));
}

export interface SequentialDesign {
  rates: number[];
  /** Critical z at each look (two-sided designs reject when |Z| exceeds it). */
  critical: number[];
  /** The nominal alpha at each look: two-sided for two-sided designs, as rpact's stageLevels × 2. */
  levels: number[];
  /** Cumulative alpha spent through each look (two-sided total for two-sided designs). */
  alphaSpent: number[];
  sided: 1 | 2;
}

export interface DesignOptions {
  design: Design;
  rates: number[];
  alpha?: number;
  sided?: 1 | 2;
  /** Wang–Tsiatis Δ (0 is O'Brien–Fleming, 0.5 is Pocock). */
  deltaWT?: number;
  /** Cumulative (total) alpha to spend at each look, for 'asUser'. */
  userSpending?: number[];
}

/** The critical values of a group sequential design, as rpact's getDesignGroupSequential. */
export function sequentialDesign({
  design,
  rates,
  alpha = 0.05,
  sided = 2,
  deltaWT = 0.25,
  userSpending,
}: DesignOptions): SequentialDesign {
  const K = rates.length;
  const lowerOf = (c: number[]) => c.map((v) => (sided === 2 ? -v : -Infinity));
  // total alpha spent by the looks that have critical values so far
  const total = (c: number[]) => {
    const p = stopProbabilities(rates.slice(0, c.length), c, lowerOf(c), 0);
    return p.upper.reduce((a, b) => a + b, 0) + p.lower.reduce((a, b) => a + b, 0);
  };
  // the critical value at the last look of `fixed` that spends the cumulative `target`
  const nextCritical = (fixed: number[], target: number, already: number) =>
    target - already <= 1e-15
      ? Infinity
      : bisect((c) => total([...fixed, c]) - target, 0, 40, 1e-10);

  let critical: number[];
  if (design === 'P' || design === 'OF' || design === 'WT') {
    const shape = (t: number) =>
      design === 'P' ? 1 : design === 'OF' ? 1 / Math.sqrt(t) : t ** (deltaWT - 0.5);
    const C = bisect((C) => alpha - total(rates.map((t) => C * shape(t))), 0, 40, 1e-11);
    critical = rates.map((t) => C * shape(t));
  } else if (design === 'HP') {
    // Haybittle–Peto: z = 3 at every interim look, the rest of alpha at the last
    const fixed = rates.slice(0, -1).map(() => 3);
    critical = [...fixed, nextCritical(fixed, alpha, total(fixed))];
  } else {
    // spending: each look spends what the function allows by then (two-sided: per side alpha / 2, mirrored)
    const cumulative = rates.map((t, k) =>
      design === 'asUser'
        ? (userSpending ?? [])[k]
        : sided === 2
          ? 2 * spent(design, alpha / 2, t)
          : spent(design, alpha, t),
    );
    critical = [];
    let already = 0;
    for (let k = 0; k < K; k++) {
      const c = nextCritical(critical, cumulative[k], already);
      critical.push(c);
      already = total(critical);
    }
  }
  const probs = stopProbabilities(rates, critical, lowerOf(critical), 0);
  let sum = 0;
  const alphaSpent = probs.upper.map((u, k) => (sum += u + probs.lower[k]));
  const levels = critical.map((c) => (Number.isFinite(c) ? sided * (1 - pnorm(c)) : 0));
  return { rates, critical, levels, alphaSpent, sided };
}

/** Equally spaced information rates for K looks. */
export const equalRates = (K: number) => Array.from({ length: K }, (_, k) => (k + 1) / K);

export interface SequentialPower {
  /** Probability of rejecting H0 at each look. */
  reject: number[];
  power: number;
  /** Expected sample size as a share of the maximum. */
  expectedShare: number;
}

/** Rejection probabilities and expected sample share of a design when the expected z at full information is θ. */
export function sequentialPower(d: SequentialDesign, theta: number): SequentialPower {
  const lower = d.critical.map((c) => (d.sided === 2 ? -c : -Infinity));
  const p = stopProbabilities(d.rates, d.critical, lower, theta);
  const reject = p.upper.map((u, k) => u + p.lower[k]);
  const K = d.rates.length;
  let expected = 0;
  for (let k = 0; k < K - 1; k++) expected += d.rates[k] * reject[k];
  expected += p.reach[K - 1];
  return { reject, power: reject.reduce((a, b) => a + b, 0), expectedShare: expected };
}

export interface Characteristics {
  /** Maximum sample size relative to a fixed design with the same alpha and power (rpact's inflation factor). */
  inflation: number;
  /** Drift θ (expected z at full information) that gives the power. */
  theta: number;
  /** Expected sample size under H1 relative to the fixed design (rpact's averageSampleNumber1). */
  expectedH1: number;
  /** Probability of rejecting at each look under H1. */
  reject: number[];
}

/** rpact's getDesignCharacteristics: the drift giving power 1 − β, the inflation factor and expected sample size. */
export function characteristics(d: SequentialDesign, power: number, alpha = 0.05): Characteristics {
  const theta = bisect((th) => sequentialPower(d, th).power - power, 0, 20, 1e-10);
  const fixed = qnorm(1 - alpha / d.sided) + qnorm(power);
  const inflation = (theta / fixed) ** 2;
  const sp = sequentialPower(d, theta);
  return { inflation, theta, expectedH1: inflation * sp.expectedShare, reject: sp.reject };
}

export interface FutilityDesign {
  rates: number[];
  critical: number[];
  /** Futility bounds in z at the interim looks (the last look's bound is its critical value). */
  futility: number[];
  theta: number;
  inflation: number;
}

/**
 * A one-sided design with O'Brien–Fleming-like alpha spending and non-binding O'Brien–Fleming-like beta spending
 * (rpact's typeOfDesign = "asOF", typeBetaSpending = "bsOF", bindingFutility = FALSE): the critical values ignore the
 * futility bounds; the futility bounds spend β under the drift θ at which the last look's bounds meet.
 */
export function futilityDesign(rates: number[], alpha: number, beta: number): FutilityDesign {
  const { critical } = sequentialDesign({ design: 'asOF', rates, alpha, sided: 1 });
  const K = rates.length;
  const bounds = (theta: number) => {
    const futility: number[] = [];
    for (let k = 0; k < K - 1; k++) {
      const target = spent('asOF', beta, rates[k]);
      const below = (f: number) => {
        const p = stopProbabilities(
          rates.slice(0, k + 1),
          critical.slice(0, k + 1),
          [...futility, f],
          theta,
        );
        return p.lower.reduce((a, b) => a + b, 0);
      };
      futility.push(bisect((f) => below(f) - target, -FAR, critical[k], 1e-10));
    }
    return futility;
  };
  // the total Type 2 error (futility stops plus no rejection at the end) must equal β
  const typeTwo = (theta: number) => {
    const futility = bounds(theta);
    const p = stopProbabilities(rates, critical, [...futility, -Infinity], theta);
    return 1 - p.upper.reduce((a, b) => a + b, 0) - beta;
  };
  const theta = bisect((th) => -typeTwo(th), 0, 20, 1e-9);
  const fixed = qnorm(1 - alpha) + qnorm(1 - beta);
  return { rates, critical, futility: bounds(theta), theta, inflation: (theta / fixed) ** 2 };
}

export interface StageData {
  n1: number;
  n2: number;
  m1: number;
  m2: number;
  sd1: number;
  sd2: number;
}

export interface Cumulative {
  diff: number;
  sd: number;
  t: number;
  df: number;
  /** One-sided p of the cumulative Student t-test (rpact's overall p-value). */
  p: number;
}

/**
 * The Student t-test on all data collected up to the last stage given, from per-stage summaries (rpact's overall test
 * statistic): pooled means, and a pooled SD whose sums of squares include the spread of the stage means.
 */
export function combineStages(stages: StageData[]): Cumulative {
  const group = (n: number[], m: number[], sd: number[]) => {
    const N = n.reduce((a, b) => a + b, 0);
    const mean = n.reduce((a, v, i) => a + v * m[i], 0) / N;
    const ss = n.reduce((a, v, i) => a + (v - 1) * sd[i] ** 2 + v * (m[i] - mean) ** 2, 0);
    return { N, mean, ss };
  };
  const g1 = group(
    stages.map((s) => s.n1),
    stages.map((s) => s.m1),
    stages.map((s) => s.sd1),
  );
  const g2 = group(
    stages.map((s) => s.n2),
    stages.map((s) => s.m2),
    stages.map((s) => s.sd2),
  );
  const df = g1.N + g2.N - 2;
  const sd = Math.sqrt((g1.ss + g2.ss) / df);
  const diff = g1.mean - g2.mean;
  const t = diff / (sd * Math.sqrt(1 / g1.N + 1 / g2.N));
  return { diff, sd, t, df, p: tUpper(t, df) };
}
