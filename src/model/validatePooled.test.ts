// A single-group model on several groups' covariance matrices is fitted to the pooled within-group matrix by ML with
// N − G degrees of freedom (Muthén 1994): other estimators and the "matrix as given" convention are refused, and a
// multiple-group model (each group's own matrix) is not affected.

import { describe, expect, it } from 'vitest';
import { momentsOfGroups } from '../data/moments';
import type { Dataset } from '../engine/types';
import { DEFAULT_SETTINGS, type ModelState, type Settings } from './project';
import { validateModel } from './validate';

const I = [
  [1, 0.3],
  [0.3, 1],
];
const pooled: Dataset = {
  names: ['x1', 'x2'],
  cols: [],
  moments: momentsOfGroups([
    { label: 'A', S: I, n: 50 },
    { label: 'B', S: I, n: 60 },
  ]),
};
const single: Dataset = { names: ['x1', 'x2'], cols: [], moments: { S: I, n: 110 } };
const model = {
  constructs: [
    {
      id: 'f',
      name: 'F',
      type: 'factor',
      mode: 'A',
      indicators: ['x1', 'x2'],
      x: 0,
      y: 0,
      side: 'left',
    },
  ],
  paths: [],
  moderations: [],
} as unknown as ModelState;
const cb = (s: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, method: 'cbsem', ...s });
const messages = (m: ModelState, d: Dataset, s: Partial<Settings>) =>
  validateModel(m, d, cb(s)).map((i) => i.message);
const POOLED = /pools 2 groups’ matrices|pools several groups’ matrices/;

describe('a pooled within-group matrix', () => {
  it('is fitted by ML', () => {
    expect(messages(model, pooled, { estimator: 'ML' }).filter((m) => POOLED.test(m))).toEqual([]);
  });

  it('refuses other estimators, pointing to a multiple-group model', () => {
    const gls = messages(model, pooled, { estimator: 'GLS' }).filter((m) => POOLED.test(m));
    expect(gls).toEqual([
      'This dataset pools 2 groups’ matrices: a single-group model is fitted to the pooled within-group matrix by ML with N − G degrees of freedom (Muthén 1994). For GLS, fit a multiple-group model (one matrix per group).',
    ]);
  });

  it('refuses the matrix as given with N', () => {
    const m = { ...model, sampleCovRescale: false } as ModelState;
    expect(messages(m, pooled, {}).filter((x) => POOLED.test(x))).toEqual([
      'This dataset pools several groups’ matrices: the pooled within-group matrix is fitted with N − G degrees of freedom (Wishart likelihood), not as given with N.',
    ]);
  });

  it('leaves a single matrix and a multiple-group model alone', () => {
    expect(messages(model, single, { estimator: 'GLS' }).filter((m) => POOLED.test(m))).toEqual([]);
    const mg = {
      ...model,
      multigroup: { column: '', invariance: 'configural', free: [] },
    } as ModelState;
    expect(messages(mg, pooled, { estimator: 'GLS' }).filter((m) => POOLED.test(m))).toEqual([]);
  });
});
