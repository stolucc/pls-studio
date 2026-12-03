// Score proxies (proxy.ts) against published numbers: Mplus's factor determinacies printed in UCLA's annotated EFA
// output, and the sum score's correlation with the true factor in Henseler et al. (2014), Table 2.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb } from './cbsem';
import { parseCsv } from './dataset';
import { scoreProxies } from './proxy';
import type { Mat } from './linalg';
import type { ModelSpec } from './types';

const fixture = (...p: string[]) => readFileSync(join(__dirname, '__fixtures__', ...p), 'utf8');

/** Σ = ΛΦΛᵀ + Θ with Θ making a correlation matrix (standardised indicators, uncorrelated errors). */
function implied(L: Mat, Phi: Mat): Mat {
  const LP = L.map((r) => Phi[0].map((_, j) => r.reduce((s, v, a) => s + v * Phi[a][j], 0)));
  return L.map((_, i) =>
    L.map((__, j) => {
      const c = LP[i].reduce((s, v, a) => s + v * L[j][a], 0);
      return i === j ? 1 : c;
    }),
  );
}

describe('how well scores stand in for a factor', () => {
  it('gives Mplus’s factor determinacies for UCLA’s annotated EFA (12 items, N = 1427, geomin)', () => {
    // the printed geomin loadings and factor correlations
    const L = [
      [0.858, -0.087, 0.01],
      [0.832, -0.022, -0.021],
      [0.724, 0.085, 0.007],
      [0.645, 0.129, -0.069],
      [0.515, 0.276, 0.084],
      [0.091, 0.755, 0.012],
      [-0.015, 0.842, -0.095],
      [0.099, 0.559, -0.011],
      [0.221, 0.408, 0.199],
      [0.0, 0.508, 0.205],
      [0.123, 0.011, 0.795],
      [-0.009, -0.008, 0.804],
    ];
    const Phi = [
      [1, 0.591, 0.743],
      [0.591, 1, 0.704],
      [0.743, 0.704, 1],
    ];
    const r = scoreProxies(L, Phi, implied(L, Phi), [
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9],
      [10, 11],
    ]);
    // FACTOR DETERMINACIES 0.945 0.926 0.935
    expect(r.map((x) => Number(x.determinacy.toFixed(3)))).toEqual([0.945, 0.926, 0.935]);
    for (const x of r) expect(x.guttman).toBeCloseTo(2 * x.determinacy ** 2 - 1, 12);
  });

  it('gives the sum score’s correlation with the true factor of Henseler et al. (2014), Table 2', () => {
    // one factor, standardised loadings .6/.7/.8 and .5/.7/.9: the sum score's "reliability" .863 and .867
    for (const [l, want] of [
      [[0.6, 0.7, 0.8], 0.863],
      [[0.5, 0.7, 0.9], 0.867],
    ] as const) {
      const L = l.map((v) => [v]);
      const r = scoreProxies(L, [[1]], implied(L, [[1]]), [[0, 1, 2]])[0];
      // (2.1 / √5.86 = 0.86750 for the second, on the rounding edge of the printed .867)
      expect(Math.abs(r.sumScore - want)).toBeLessThanOrEqual(0.0006);
      // Σλ / √((Σλ)² + Σ(1 − λ²)), and never above the determinacy
      const s = l.reduce((a, b) => a + b, 0);
      const e = l.reduce((a, b) => a + 1 - b * b, 0);
      expect(r.sumScore).toBeCloseTo(s / Math.sqrt(s * s + e), 12);
      expect(r.sumScore).toBeLessThanOrEqual(r.determinacy + 1e-12);
      // one factor: ρ² = q / (1 + q), q = Σ λ²/θ
      const q = l.reduce((a, b) => a + (b * b) / (1 - b * b), 0);
      expect(r.determinacy ** 2).toBeCloseTo(q / (1 + q), 12);
    }
  });

  it('does not depend on the indicators’ scale', () => {
    const L = [[0.8], [0.7], [0.6]];
    const S = implied(L, [[1]]);
    const scale = [2, 5, 0.5];
    const Ls = L.map((r, i) => [r[0] * scale[i]]);
    const Ss = S.map((r, i) => r.map((v, j) => v * scale[i] * scale[j]));
    const a = scoreProxies(L, [[1]], S, [[0, 1, 2]])[0];
    const b = scoreProxies(Ls, [[1]], Ss, [[0, 1, 2]])[0];
    expect(b.determinacy).toBeCloseTo(a.determinacy, 12);
    expect(b.sumScore).toBeCloseTo(a.sumScore, 12);
  });

  it('equals lavaan’s fs.determinacy and the sum score from lavaan’s matrices, for a model with paths and a correlated error', () => {
    // scripts/validation/proxy.R
    const ref = JSON.parse(fixture('proxy', 'reference.json'));
    const data = parseCsv(fixture('mobi.csv')).dataset;
    const factor = (name: string, p: string, k: number) => ({
      name,
      mode: 'A' as const,
      type: 'factor' as const,
      indicators: Array.from({ length: k }, (_, i) => `${p}${i + 1}`),
    });
    const spec: ModelSpec = {
      constructs: [
        factor('Image', 'IMAG', 4),
        factor('Quality', 'PERQ', 3),
        factor('Satisfaction', 'CUSA', 3),
      ],
      paths: [
        { from: 'Image', to: 'Satisfaction' },
        { from: 'Quality', to: 'Satisfaction' },
      ],
      covariances: [{ kind: 'indicator', a: 'IMAG1', b: 'IMAG2' }],
    };
    const r = estimateCb(data, spec, 'casewise', 'ML');
    ref.factors.forEach((f: string, k: number) => {
      const j = r.constructs.indexOf(f);
      expect(r.proxies![j]!.determinacy, f).toBeCloseTo(ref.determinacy[k], 5);
      expect(r.proxies![j]!.sumScore, f).toBeCloseTo(ref.sumScore[k], 5);
    });
  });
});
