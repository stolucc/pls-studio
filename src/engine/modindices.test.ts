// The built-in engine's modification indices (modindices.ts) against lavaan's modindices() on the same ML fit: a
// structural model with regressions, a residual covariance and the full candidate set (lavaan 0.6, sem(), N; the
// candidates whose score test is singular, such as a path whose reverse is in the model, are left out by both).
// Byrne's printed Mplus indices are compared in examples/byrne.webr.test.ts.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb } from './cbsem';
import { parseCsv } from './dataset';
import type { ModelSpec } from './types';

const data = parseCsv(readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8')).dataset;
const factor = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
});
const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const spec: ModelSpec = {
  constructs: [
    factor('Image', items('IMAG', 5)),
    factor('Expectation', items('CUEX', 3)),
    factor('Satisfaction', items('CUSA', 3)),
    factor('Loyalty', items('CUSL', 3)),
  ],
  paths: [
    { from: 'Image', to: 'Expectation' },
    { from: 'Image', to: 'Satisfaction' },
    { from: 'Expectation', to: 'Satisfaction' },
    { from: 'Satisfaction', to: 'Loyalty' },
  ],
  covariances: [{ kind: 'indicator', a: 'IMAG1', b: 'IMAG2' }],
};

// lavaan: lhs, op, rhs, mi, epc, sepc.all
const LAVAAN: [string, string, string, number, number, number][] = [
  ['Expectation', '=~', 'CUSA1', 11.964609, 0.81507, 0.559805],
  ['Loyalty', '=~', 'CUSA3', 6.530096, 0.419717, 0.399973],
  ['Loyalty', '~', 'Expectation', 1.420143, -0.422178, -0.214855],
  ['Satisfaction', '~', 'Loyalty', 1.282669, 0.116341, 0.222999],
  ['Image', '~', 'Loyalty', 1.083842, -0.657731, -1.001191],
  ['Satisfaction', '~~', 'Loyalty', 1.28266, 0.089388, 0.272266],
  ['Image', '~~', 'Loyalty', 1.083739, -0.505333, -0.528141],
  ['Expectation', '~~', 'Loyalty', 0.558171, -0.072563, -0.17489],
  ['CUSA1', '~~', 'CUSA3', 13.681531, -0.304585, -0.330635],
  ['IMAG2', '~~', 'CUEX3', 7.745053, 0.527718, 0.182998],
];

describe('modification indices of the built-in engine', () => {
  const r = estimateCb(data, spec, 'casewise', 'ML');

  it('reproduces lavaan’s indices, expected changes and standardised changes', () => {
    expect(r.fit.chisq).toBeCloseTo(114.0104, 3);
    for (const [lhs, op, rhs, mi, epc, sepc] of LAVAAN) {
      const m = r.modindices!.find(
        (x) =>
          x.op === op &&
          ((x.lhs === lhs && x.rhs === rhs) || (op === '~~' && x.lhs === rhs && x.rhs === lhs)),
      );
      expect(m, `${lhs} ${op} ${rhs}`).toBeDefined();
      // (the two optimisers stop at slightly different points: within 2e-4 relative)
      expect(Math.abs(m!.mi - mi)).toBeLessThan(2e-4 * mi + 1e-6);
      expect(Math.abs(m!.epc - epc)).toBeLessThan(2e-4 * Math.abs(epc) + 1e-5);
      expect(Math.abs(m!.sepc - sepc)).toBeLessThan(2e-4 * Math.abs(sepc) + 1e-5);
    }
  });

  it('lists lavaan’s candidates: 42 cross-loadings, 5 regressions, 93 covariances, largest first', () => {
    const count = (op: string) => r.modindices!.filter((m) => m.op === op).length;
    expect([count('=~'), count('~'), count('~~')]).toEqual([42, 5, 93]);
    const mis = r.modindices!.map((m) => m.mi);
    expect(mis).toEqual([...mis].sort((a, b) => b - a));
    // (nothing the model estimates: the drawn residual covariance and the paths are not candidates)
    expect(r.modindices!.some((m) => m.lhs === 'IMAG1' && m.rhs === 'IMAG2')).toBe(false);
    expect(
      r.modindices!.some((m) => m.op === '~' && m.lhs === 'Expectation' && m.rhs === 'Image'),
    ).toBe(false);
  });

  it('leaves the robust estimators to lavaan, except MLM with the scaled χ² as Mplus', () => {
    const mlr = estimateCb(data, spec, 'casewise', 'MLR');
    expect(mlr.modindices).toBeUndefined();
    expect(mlr.modindicesError).toMatch(/with MLR choose “R packages”/);
    const mlm = estimateCb(data, { ...spec, mimic: 'Mplus' }, 'casewise', 'MLM');
    const c = mlm.fit.scalingFactor!;
    const top = r.modindices![0];
    const same = mlm.modindices!.find(
      (m) => m.lhs === top.lhs && m.op === top.op && m.rhs === top.rhs,
    )!;
    expect(same.mi).toBeCloseTo(top.mi / c, 8);
    expect(same.epc).toBeCloseTo(top.epc, 8);
    expect(mlm.modindicesNote).toContain(`(${c.toFixed(3)})`);
  });
});
