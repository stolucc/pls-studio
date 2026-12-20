// @vitest-environment happy-dom
// The loglinear card: options from files, the model-term syntax, what blocks a run, the fingerprint and the view
// (numbers from Tabachnick & Fidell's small-sample example, Table 16.10; the computation itself is checked in
// rengine/multivariate.webr.test.ts).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../model/project';
import type { LoglinearResult } from '../rengine/multivariate';
import { parseTerms, printTerms, loglinearAnalysis as t } from './loglinear';
import type { AnalysisCtx } from './types';

const data = {
  names: ['a', 'b', 'c', 'n'],
  cols: [0, 1, 2, 3].map((k) => Float64Array.from({ length: 8 }, (_, i) => 1 + ((i >> k) % 2))),
};
const ctx = { data, info: null, settings: DEFAULT_SETTINGS, pls: null } as unknown as AnalysisCtx;
const base = t.defaults(ctx);
const ok = { ...base, factors: ['a', 'b', 'c'], count: 'n' };

const test = (k: number, df: number, lr: number, pearson: number) => ({
  k,
  df,
  lr,
  pearson,
  plr: 0.01,
  ppearson: 0.02,
});
const param = (parameter: string, estimate: number, se: number) => ({
  parameter,
  estimate,
  se,
  z: estimate / se,
  p: 0.05,
});
const result: LoglinearResult = {
  factors: ['profess', 'sex', 'readtyp'],
  count: 'freq',
  coding: 'effect',
  delta: 0.5,
  n: 155,
  levels: { profess: ['1', '2', '3'], sex: ['1', '2'], readtyp: ['1', '2'] },
  higher: [test(1, 11, 48.089, 52.097), test(2, 7, 33.353, 32.994), test(3, 2, 1.852, 1.917)],
  kway: [test(1, 4, 14.737, 19.103), test(2, 5, 31.5, 31.077), test(3, 2, 1.852, 1.917)],
  partial: [{ effect: 'profess × sex', df: 2, chisq: 18.248, p: 0.0001 }],
  saturated: [param('profess = 1', 0.1095, 0.137)],
  model: {
    terms: [['profess', 'sex'], ['readtyp']],
    lr: 3.704,
    pearson: 3.74,
    df: 5,
    plr: 0.59,
    ppearson: 0.59,
    parameters: [param('profess = 1 × sex = 1', 0.21, 0.13)],
    cells: [
      { categories: ['1', '1', '1'], observed: 15, expected: 10.645, residual: 4.355, std: 1.335 },
    ],
  },
  warnings: [],
  engine: { package: 'stats', version: '4.5.1' },
};

describe('loglinear card', () => {
  it('parses options from untrusted files', () => {
    expect(t.parseOptions(null)).toBeNull();
    expect(
      t.parseOptions({
        factors: ['a', 2, 'b'],
        count: 3,
        model: [['a', 'b'], 'c', [1, 'b']],
        coding: 'nope',
        delta: '0.3',
      }),
    ).toEqual({
      factors: ['a', 'b'],
      count: '',
      model: [['a', 'b'], ['b']],
      coding: 'effect',
      delta: 0.5,
    });
    expect(t.parseOptions({ delta: 7, coding: 'dummy' })).toMatchObject({
      delta: 1,
      coding: 'dummy',
    });
  });

  it('reads model terms as typed, and refuses unknown or repeated factors', () => {
    expect(parseTerms('a*b, b * c\nc', ['a', 'b', 'c'])).toEqual([['a', 'b'], ['b', 'c'], ['c']]);
    expect(parseTerms('  ', ['a'])).toEqual([]);
    expect(() => parseTerms('a*d', ['a', 'b'])).toThrow('“d” is not one of the chosen factors');
    expect(() => parseTerms('a*a', ['a', 'b'])).toThrow('names a factor twice');
    expect(() => parseTerms('a*', ['a', 'b'])).toThrow('empty factor');
    expect(printTerms([['a', 'b'], ['c']])).toBe('a*b, c');
  });

  it('needs two to eight existing factors, a counts column that is not a factor, and a model of those factors', () => {
    expect(t.blocked(base, ctx)).toMatch(/two to eight/);
    expect(t.blocked({ ...ok, count: 'a' }, ctx)).toMatch(/cannot be a factor/);
    expect(t.blocked({ ...ok, model: [['a', 'n']] }, ctx)).toMatch(/“n”/);
    expect(t.blocked({ ...ok, factors: ['a', 'zz'] }, ctx)).toMatch(/zz/);
    expect(t.blocked(ok, ctx)).toBeNull();
    expect(t.blocked({ ...ok, model: [['a', 'b'], ['c']] }, ctx)).toBeNull();
  });

  it('changes its fingerprint with every setting that reaches R', () => {
    const fp = t.fingerprint(ok, ctx);
    for (const o of [
      { ...ok, model: [['a', 'b']] },
      { ...ok, coding: 'dummy' as const },
      { ...ok, delta: 0 },
      { ...ok, count: '' },
      { ...ok, factors: ['a', 'b'] },
    ])
      expect(t.fingerprint(o, ctx)).not.toBe(fp);
  });

  it('shows the screening tests, partial associations, parameters with CIs, and the model’s fit and cells', () => {
    const html = renderToStaticMarkup(<t.View result={result} options={base} current />);
    for (const title of [
      'Tests that the K-way and higher-order effects are zero',
      'Tests that the K-way effects are zero',
      'Partial associations',
      'Saturated model: parameters',
      'Model profess*sex, readtyp: fit',
      'Model: parameters',
      'Model: observed and expected counts',
    ])
      expect(html).toContain(title);
    expect(html).toContain('48.089');
    expect(html).toContain('profess × sex');
    // (CI lower .1095 − 1.96 × .137 = −.159)
    expect(html).toContain('-0.159');
    expect(html).toContain('10.645');
  });
});
