// The sum-score benchmark (sumScores.ts) against cSEM on the mobi model (scripts/validation/sum_score_benchmark.R): PLS Mode A
// and unit weights, paths, R² and the PLS scores' correlation with the sum scores.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './dataset';
import { estimatePls } from './pls';
import { sumScoreBenchmark } from './sumScores';
import type { ModelSpec } from './types';

const fixture = (...p: string[]) => readFileSync(join(__dirname, '__fixtures__', ...p), 'utf8');
const data = parseCsv(fixture('mobi.csv')).dataset;
const k = (name: string, p: string, n: number) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators: Array.from({ length: n }, (_, i) => `${p}${i + 1}`),
});
const spec: ModelSpec = {
  constructs: [
    k('IMAG', 'IMAG', 5),
    k('EXPE', 'CUEX', 3),
    k('QUAL', 'PERQ', 7),
    k('VAL', 'PERV', 2),
    k('SAT', 'CUSA', 3),
    k('LOY', 'CUSL', 3),
  ],
  paths: [
    ['IMAG', 'EXPE'],
    ['EXPE', 'QUAL'],
    ['EXPE', 'VAL'],
    ['QUAL', 'VAL'],
    ['IMAG', 'SAT'],
    ['EXPE', 'SAT'],
    ['QUAL', 'SAT'],
    ['VAL', 'SAT'],
    ['IMAG', 'LOY'],
    ['SAT', 'LOY'],
  ].map(([from, to]) => ({ from, to })),
};

describe('the sum-score benchmark', () => {
  it('equals cSEM’s PLS and unit-weight fits: paths, R² and the scores’ agreement', () => {
    const ref = JSON.parse(fixture('sumScores', 'reference.json'));
    const pls = estimatePls(data, spec, { missing: 'casewise' });
    const b = sumScoreBenchmark(data, spec, { missing: 'casewise' }, pls);
    expect(b.paths).toHaveLength(ref.paths.length);
    for (const w of ref.paths) {
      const mine = b.paths.find((p) => p.from === w.from && p.to === w.to)!;
      expect(mine.pls, `${w.from} → ${w.to}`).toBeCloseTo(w.pls, 6);
      expect(mine.sum, `${w.from} → ${w.to}`).toBeCloseTo(w.sum, 6);
    }
    for (const w of ref.r2.filter((x: { pls: number }) => x.pls > 0)) {
      const mine = b.r2.find((x) => x.construct === w.construct)!;
      expect(mine.pls, w.construct).toBeCloseTo(w.pls, 6);
      expect(mine.sum, w.construct).toBeCloseTo(w.sum, 6);
    }
    for (const w of ref.agreement) {
      expect(b.agreement.find((x) => x.construct === w.construct)!.r, w.construct).toBeCloseTo(
        w.r,
        6,
      );
    }
    // LOY's sum score parts from its PLS score (CUSL2 weighs little in PLS)
    expect(b.agreement.find((x) => x.construct === 'LOY')!.r).toBeLessThan(0.95);
  });

  it('compares with plain sum scores even when the result is consistent PLS', () => {
    const plsc = estimatePls(data, spec, { missing: 'casewise', consistent: true });
    const a = sumScoreBenchmark(data, spec, { missing: 'casewise', consistent: true }, plsc);
    const pls = estimatePls(data, spec, { missing: 'casewise' });
    const b = sumScoreBenchmark(data, spec, { missing: 'casewise' }, pls);
    a.paths.forEach((p, i) => expect(p.sum).toBeCloseTo(b.paths[i].sum, 12));
  });
});
