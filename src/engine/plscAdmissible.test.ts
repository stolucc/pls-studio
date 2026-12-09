// PLSc solutions outside the admissible region, by cSEM's verify(): a loading
// beyond ±1, a construct correlation matrix that is not positive semi-definite
// (e.g. a disattenuated correlation beyond ±1), ρA not in (0, 1], a model-
// implied indicator correlation matrix that is not positive semi-definite. The
// main estimate stops (ρA ≤ 0, where the corrections do not exist) or warns;
// the bootstrap drops such draws, as cSEM does by default, and reports them
// among the failed ones. References: cSEM 0.7.1 (scripts/validation/pls_checks.R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootstrapPls } from './bootstrap';
import { parseCsv } from './dataset';
import { estimatePls } from './pls';
import { mulberry32 } from './stats';
import type { Dataset, ModelSpec } from './types';

const CHECKS = join(__dirname, '__fixtures__', 'plsChecks');
const mobiCc = parseCsv(readFileSync(join(CHECKS, 'mobi_cc.csv'), 'utf8')).dataset;
const verifyRef = JSON.parse(readFileSync(join(CHECKS, 'csem_verify.json'), 'utf8'));
const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const mobiFactors: ModelSpec = {
  constructs: [
    { name: 'Image', mode: 'A', type: 'factor', indicators: items('IMAG', 5) },
    { name: 'Expectation', mode: 'A', type: 'factor', indicators: items('CUEX', 3) },
    { name: 'Quality', mode: 'A', type: 'factor', indicators: items('PERQ', 7) },
    { name: 'Satisfaction', mode: 'A', type: 'factor', indicators: items('CUSA', 3) },
    { name: 'Loyalty', mode: 'A', type: 'factor', indicators: items('CUSL', 3) },
  ],
  paths: [
    ['Image', 'Expectation'],
    ['Expectation', 'Quality'],
    ['Image', 'Satisfaction'],
    ['Expectation', 'Satisfaction'],
    ['Quality', 'Satisfaction'],
    ['Image', 'Loyalty'],
    ['Satisfaction', 'Loyalty'],
  ].map(([from, to]) => ({ from, to })),
};
const SCHEME = { path: 'path', factorial: 'factor', centroid: 'centroid' } as const;

function gaussian(seed: number) {
  const rnd = mulberry32(seed);
  return () => {
    const u = rnd() || 1e-9;
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
}

const spec: ModelSpec = {
  constructs: [
    { name: 'A', mode: 'A', indicators: ['a0', 'a1', 'a2'] },
    { name: 'B', mode: 'A', indicators: ['b0', 'b1', 'b2'] },
  ],
  paths: [{ from: 'A', to: 'B' }],
};

/** Two factors correlated .95, three items each, n = 60. */
function nearlyCollinear(seed: number): Dataset {
  const g = gaussian(seed);
  const n = 60;
  const f1 = Array.from({ length: n }, g);
  const f2 = f1.map((x) => 0.95 * x + Math.sqrt(1 - 0.95 ** 2) * g());
  const items = (f: number[]) =>
    [0, 1, 2].map(() => Float64Array.from(f, (x) => 0.7 * x + 0.71 * g()));
  return { names: ['a0', 'a1', 'a2', 'b0', 'b1', 'b2'], cols: [...items(f1), ...items(f2)] };
}

describe('PLSc admissibility', () => {
  it('stops with a clear message when a ρA is not positive', () => {
    const g = gaussian(3);
    const n = 200;
    const f1 = Array.from({ length: n }, g);
    const f3 = Array.from({ length: n }, g);
    const f2 = f3.map((x) => 0.7 * x + 0.5 * g());
    const data: Dataset = {
      names: ['a0', 'a1', 'b0', 'b1', 'b2'],
      cols: [
        Float64Array.from(f1, (x, i) => 0.4 * f3[i] + 0.6 * x + 0.5 * g()),
        Float64Array.from(f1, (x, i) => 0.4 * f3[i] - 0.6 * x + 0.5 * g()),
        ...[0, 1, 2].map(() => Float64Array.from(f2, (x) => 0.8 * x + 0.6 * g())),
      ],
    };
    const twoItems: ModelSpec = {
      ...spec,
      constructs: [{ name: 'A', mode: 'A', indicators: ['a0', 'a1'] }, spec.constructs[1]],
    };
    expect(() => estimatePls(data, twoItems, { consistent: true })).toThrow(
      /ρA of A is -0\.\d+, not positive/,
    );
    // Without the correction the model is estimated as before.
    expect(Number.isFinite(estimatePls(data, twoItems).pathCoef[0][1])).toBe(true);
  });

  it('warns when a disattenuated correlation exceeds 1', () => {
    const r = estimatePls(nearlyCollinear(2), spec, { consistent: true });
    expect(r.pathCoef[0][1]).toBeGreaterThan(1);
    expect(r.warnings?.[0]).toMatch(/correlation of A and B is 1\.0\d+, beyond ±1/);
    expect(estimatePls(nearlyCollinear(4), spec, { consistent: true }).warnings).toBeUndefined();
  });

  it('drops inadmissible bootstrap draws and counts them as failed', () => {
    const data = nearlyCollinear(4);
    const boot = bootstrapPls(
      data,
      spec,
      { consistent: true },
      { samples: 200, seed: 1, confidence: 0.95 },
    );
    expect(boot.failed).toBeGreaterThan(0);
    expect(boot.samples + boot.failed).toBe(200);
    const path = boot.stats.find((s) => s.group === 'path')!;
    expect(path.original).toBeLessThan(1);
    // Every kept draw is admissible, so the upper percentile bound stays at or below 1.
    expect(path.ciHigh).toBeLessThanOrEqual(1);
    // Without PLSc nothing is dropped.
    expect(bootstrapPls(data, spec, {}, { samples: 200, seed: 1, confidence: 0.95 }).failed).toBe(
      0,
    );
  });

  it('flags what cSEM verify() flags on mobi, for every scheme, with and without PLSc', () => {
    for (const c of verifyRef.cases as {
      scheme: keyof typeof SCHEME;
      disattenuate: boolean;
      verify: boolean[];
    }[]) {
      const r = estimatePls(mobiCc, mobiFactors, {
        scheme: SCHEME[c.scheme],
        consistent: c.disattenuate,
        tolerance: 1e-10,
        maxIter: 1000,
      });
      const text = (r.warnings ?? []).join(' ');
      const label = `${c.scheme} ${c.disattenuate ? 'PLSc' : 'PLS'}`;
      // [1] convergence, [2] |loading| > 1, [3] construct VCV not PSD, [4] reliability > 1, [5] implied indicator VCV not PSD
      expect(!r.converged, `${label} convergence`).toBe(c.verify[0]);
      expect(/loading of .* beyond ±1/.test(text), `${label} loading`).toBe(c.verify[1]);
      expect(
        /construct correlation matrix is not positive|correlation of .* beyond ±1/.test(text),
        `${label} constructs`,
      ).toBe(c.verify[2]);
      expect(/ρA of .* above 1/.test(text), `${label} reliability`).toBe(c.verify[3]);
      expect(
        /model-implied indicator correlation matrix is not positive/.test(text),
        `${label} implied`,
      ).toBe(c.verify[4]);
    }
    // (the mobi PLSc solutions: a construct correlation matrix and an implied indicator matrix with negative eigenvalues)
    expect(verifyRef.cases[0].verify).toEqual([false, false, true, false, true]);
    expect(verifyRef.cases[0].minEigenConstructVCV).toBeLessThan(-1e-8);
  });

  it('drops bootstrap draws whose matrices are not positive semi-definite, as cSEM does', () => {
    const boot = bootstrapPls(
      mobiCc,
      mobiFactors,
      { consistent: true },
      { samples: 40, seed: 3, confidence: 0.95 },
    );
    // 38 of these 40 draws are inadmissible by cSEM's rules; checking only ρA and the correlations
    // within ±1 (before cSEM's PSD checks were added) dropped 25.
    expect(boot.failed).toBe(38);
    expect(boot.samples + boot.failed).toBe(40);
  });
});
