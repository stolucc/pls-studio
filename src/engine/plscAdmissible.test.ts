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
import { compileModel, estimatePls, plscProblems } from './pls';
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
      /^Consistent PLS cannot correct this model: ρA of A is -0\.\d+, not positive/,
    );
    // Without the correction the model is estimated as before.
    expect(Number.isFinite(estimatePls(data, twoItems).pathCoef[0][1])).toBe(true);
  });

  it('warns when a disattenuated correlation exceeds 1', () => {
    const r = estimatePls(nearlyCollinear(2), spec, { consistent: true });
    expect(r.pathCoef[0][1]).toBeGreaterThan(1);
    expect(r.warnings?.[0]).toMatch(
      /^The PLSc solution is not admissible: The disattenuated correlation of A and B is 1\.0\d+, beyond ±1\. .*cSEM drops such solutions from its bootstrap\.$/,
    );
    expect(estimatePls(nearlyCollinear(4), spec, { consistent: true }).warnings).toBeUndefined();
  });

  it('lists every problem, each a sentence of its own', () => {
    // two two-item constructs whose items pull in opposite directions: both ρA negative
    const g = gaussian(9);
    const n = 200;
    const contrary = () => {
      const f = Array.from({ length: n }, g);
      const h = Array.from({ length: n }, g);
      return [
        Float64Array.from(f, (x, i) => 0.4 * h[i] + 0.6 * x + 0.5 * g()),
        Float64Array.from(f, (x, i) => 0.4 * h[i] - 0.6 * x + 0.5 * g()),
      ];
    };
    const twoNegative: Dataset = {
      names: ['a0', 'a1', 'b0', 'b1'],
      cols: [...contrary(), ...contrary()],
    };
    const pairs: ModelSpec = {
      constructs: [
        { name: 'A', mode: 'A', indicators: ['a0', 'a1'] },
        { name: 'B', mode: 'A', indicators: ['b0', 'b1'] },
      ],
      paths: [{ from: 'A', to: 'B' }],
    };
    const why = 'its items do not measure one common factor (check for reverse-coded items).';
    expect(() => estimatePls(twoNegative, pairs, { consistent: true })).toThrow(
      new RegExp(
        `^Consistent PLS cannot correct this model: ρA of A is -1\\.023, not positive: ${why.replace(/[().]/g, '\\$&')} ρA of B is -0\\.726, not positive: `,
      ),
    );

    // A correlated .95 with B and with C: both disattenuated correlations beyond 1
    const h = gaussian(2);
    const f1 = Array.from({ length: 60 }, h);
    const near = () => f1.map((x) => 0.95 * x + Math.sqrt(1 - 0.95 ** 2) * h());
    const three = (f: number[]) =>
      [0, 1, 2].map(() => Float64Array.from(f, (x) => 0.7 * x + 0.71 * h()));
    const collinear: Dataset = {
      names: ['a0', 'a1', 'a2', 'b0', 'b1', 'b2', 'c0', 'c1', 'c2'],
      cols: [...three(f1), ...three(near()), ...three(near())],
    };
    const withC: ModelSpec = {
      constructs: [...spec.constructs, { name: 'C', mode: 'A', indicators: ['c0', 'c1', 'c2'] }],
      paths: [...spec.paths, { from: 'A', to: 'C' }],
    };
    expect(estimatePls(collinear, withC, { consistent: true }).warnings?.[0]).toBe(
      'The PLSc solution is not admissible: The disattenuated correlation of A and B is 1.026, beyond ±1. ' +
        'The disattenuated correlation of A and C is 1.047, beyond ±1. cSEM drops such solutions from its bootstrap.',
    );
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
      { samples: 200, seed: 3, confidence: 0.95 },
    );
    // Over 90% of these draws are inadmissible by cSEM's rules (197 of 200 here); checking only ρA and the
    // correlations within ±1 (before cSEM's PSD checks were added) dropped about 60%.
    expect(boot.failed / 200).toBeGreaterThan(0.9);
    expect(boot.samples).toBeGreaterThanOrEqual(2);
    expect(boot.samples + boot.failed).toBe(200);
  });
});

describe('plscProblems, case by case', () => {
  const m = compileModel({
    constructs: ['A', 'B', 'C'].map((name) => ({
      name,
      mode: 'A' as const,
      type: 'factor' as const,
      indicators: [1, 2].map((i) => `${name.toLowerCase()}${i}`),
    })),
    paths: [],
  });
  const I = [
    [1, 0.3, 0.2],
    [0.3, 1, 0.4],
    [0.2, 0.4, 1],
  ];
  it('names a ρA above 1, and not one of exactly 1', () => {
    expect(plscProblems(m, { rhoA: [0.8, 1.2, 1], C: I }).problems).toEqual([
      'ρA of B is 1.200, above 1.',
    ]);
  });
  it('says when a ρA is not defined, and stops there', () => {
    const r = plscProblems(m, { rhoA: [NaN, 0.8, 0.9], C: I, loadings: [2, 1, 1, 1, 1, 1] });
    expect(r.undefined).toBe(true);
    expect(r.problems).toEqual([
      'ρA of A is not defined, not positive: its items do not measure one common factor (check for reverse-coded items).',
    ]);
  });
  it('names each loading beyond ±1, and not one of exactly ±1', () => {
    const r = plscProblems(m, {
      rhoA: [0.8, 0.8, 0.8],
      C: I,
      loadings: [0.5, 1.01, -1.2, 1, -1, 0.7],
    });
    expect(r.problems).toEqual([
      'The loading of a2 on A is 1.010, beyond ±1.',
      'The loading of b1 on B is -1.200, beyond ±1.',
    ]);
  });
  it('names only the construct pairs whose correlation is beyond ±1, once each', () => {
    const C = [
      [1, 1, 1.3],
      [1, 1, -1.1],
      [1.3, -1.1, 1],
    ];
    expect(plscProblems(m, { rhoA: [0.8, 0.8, 0.8], C }).problems).toEqual([
      'The disattenuated correlation of A and C is 1.300, beyond ±1.',
      'The disattenuated correlation of B and C is -1.100, beyond ±1.',
    ]);
  });
});
