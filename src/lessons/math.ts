// The arithmetic the lessons (Lessons.tsx) do in front of the reader: means, variances and covariances computed the
// long way, and normal draws from a fixed seed for the simulated samples, so that a lesson shows the same sample on
// every visit.

export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Covariance of two equally long lists, dividing by N (as maximum likelihood does) or by N − 1. */
export function covariance(xs: number[], ys: number[], divisor: 'N' | 'N-1' = 'N'): number {
  const mx = mean(xs);
  const my = mean(ys);
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += (xs[i] - mx) * (ys[i] - my);
  return s / (divisor === 'N' ? xs.length : xs.length - 1);
}

export const variance = (xs: number[], divisor: 'N' | 'N-1' = 'N') => covariance(xs, xs, divisor);

export const correlation = (xs: number[], ys: number[]) =>
  covariance(xs, ys) / Math.sqrt(variance(xs) * variance(ys));

/** A seeded uniform generator on (0, 1): mulberry32. */
export function uniforms(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 1) / 4294967297;
  };
}

/** n standard normal draws from a seed (Box–Muller). */
export function normals(n: number, seed: number): number[] {
  const u = uniforms(seed);
  const out: number[] = [];
  while (out.length < n) {
    const r = Math.sqrt(-2 * Math.log(u()));
    const a = 2 * Math.PI * u();
    out.push(r * Math.cos(a), r * Math.sin(a));
  }
  return out.slice(0, n);
}

/**
 * A sample from Y = β·X + e with Var(X) and Var(e) given, built from fixed standard normal draws: moving β or a
 * variance rescales the same people, so a slider moves the scatter smoothly instead of drawing a new sample.
 */
export function regressionSample(
  z: { x: number[]; e: number[] },
  beta: number,
  varX: number,
  varE: number,
): { x: number[]; y: number[] } {
  const x = z.x.map((v) => v * Math.sqrt(varX));
  const y = x.map((v, i) => beta * v + z.e[i] * Math.sqrt(varE));
  return { x, y };
}
