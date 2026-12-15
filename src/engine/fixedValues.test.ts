// Parameters fixed at values (lavaan's value*name) in the built-in engine,
// against lavaan 0.6-16 (ML, Holzinger & Swineford 1939):
//   visual =~ x1 + 0.6*x2 + x3; textual =~ x4 + x5 + x6; speed =~ 0.9*x7 + x8 + x9
//   speed ~ 0.3*visual + textual; visual ~~ 0.2*textual; x7 ~~ 0.1*x8

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb } from './cbsem';
import { parseCsv } from './dataset';
import { FIXED_CHISQ, FIXED_DF, FIXED_SPEC } from './__fixtures__/fixedValues';

const data = parseCsv(
  readFileSync(
    join(__dirname, '__fixtures__', 'validation', 'data', 'holzinger_swineford.csv'),
    'utf8',
  ),
).dataset;
describe('parameters fixed at values', () => {
  it('match lavaan', () => {
    const r = estimateCb(data, FIXED_SPEC);
    expect(r.fit.chisq).toBeCloseTo(FIXED_CHISQ, 3);
    expect(r.fit.df).toBe(FIXED_DF);
    const est = (lhs: string, op: string, rhs: string) =>
      r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;
    expect(est('visual', '=~', 'x3').est).toBeCloseTo(0.845, 3);
    expect(est('textual', '=~', 'x5').est).toBeCloseTo(1.144, 3);
    expect(est('speed', '~', 'textual').est).toBeCloseTo(0.068, 3);
    // Fixed values are reported as they are, without standard errors.
    expect(est('speed', '~', 'visual')).toMatchObject({ est: 0.3, se: null, kind: 'fixed' });
    expect(est('visual', '=~', 'x2')).toMatchObject({ est: 0.6, se: null });
    expect(est('speed', '=~', 'x7')).toMatchObject({ est: 0.9, se: null });
    expect(r.estimates.some((e) => e.lhs === 'speed' && e.rhs === 'x7' && e.est === 1)).toBe(false);
    expect(est('x7', '~~', 'x8')).toMatchObject({ est: 0.1, se: null });
  });

  it('report their standardised values as lavaan (std.all, 0.7.3), once each, sorted with their kind', () => {
    const r = estimateCb(data, FIXED_SPEC);
    const fixedRows: [string, string, string, number][] = [
      ['visual', '=~', 'x1', 0.7149336978],
      ['visual', '=~', 'x2', 0.4207343615],
      ['textual', '=~', 'x4', 0.8356204897],
      ['speed', '=~', 'x7', 0.4322380495],
      ['speed', '~', 'visual', 0.483974025],
      ['visual', '~~', 'textual', 0.2601669753],
      ['x7', '~~', 'x8', 0.1330283636],
    ];
    for (const [lhs, op, rhs, std] of fixedRows) {
      const rows = r.estimates.filter((e) => e.lhs === lhs && e.op === op && e.rhs === rhs);
      expect(rows, `${lhs} ${op} ${rhs}`).toHaveLength(1);
      expect(rows[0].se).toBeNull();
      expect(rows[0].std, `${lhs} ${op} ${rhs}`).toBeCloseTo(std, 4);
    }
    // the markers and the loadings fixed by the user are what the canvas draws as fixed
    for (const [lhs, rhs] of [
      ['visual', 'x1'],
      ['visual', 'x2'],
      ['textual', 'x4'],
      ['speed', 'x7'],
    ]) {
      expect(r.estimates.find((e) => e.lhs === lhs && e.op === '=~' && e.rhs === rhs)!.kind).toBe(
        'fixed-loading',
      );
    }
    // loadings, then regressions (the fixed one among them), then (co)variances
    const ops: string[] = r.estimates.map((e) => e.op);
    const last = (op: string) => ops.lastIndexOf(op);
    const first = (op: string) => ops.indexOf(op);
    expect(last('=~')).toBeLessThan(first('~'));
    expect(last('~')).toBeLessThan(first('~~'));
  });
});
