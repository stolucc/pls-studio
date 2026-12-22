// The invariance comparison's order with ordinal indicators (Model tab, Invariance): thresholds first (Wu & Estabrook
// 2016, through the guided card's R function) unless the classic order is chosen; the input it builds from the model,
// and the models it refuses with the reason.

import { describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { thresholdsFirstInput } from './lavaan';

const data: Dataset = {
  names: ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'g'],
  cols: Array.from({ length: 7 }, () => Float64Array.from([1, 2, 3, 1])),
};
const f = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const spec: ModelSpec = {
  constructs: [f('A', ['a1', 'a2', 'a3']), f('B', ['b1', 'b2', 'b3'])],
  paths: [],
  ordered: ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'],
  multigroup: { column: 'g', invariance: 'configural', free: [] },
};
const input = (s: ModelSpec, estimator: 'WLSMV' | 'ML' = 'WLSMV') =>
  thresholdsFirstInput(data, s, 'casewise', estimator);

describe('the invariance comparison’s order with ordinal indicators', () => {
  it('thresholds first by default: the guided sequence’s input, strict only under theta', () => {
    expect(input(spec)).toEqual({
      factors: [
        { name: 'A', indicators: ['a1', 'a2', 'a3'] },
        { name: 'B', indicators: ['b1', 'b2', 'b3'] },
      ],
      group: 'g',
      ordered: spec.ordered,
      estimator: 'WLSMV',
      missing: 'casewise',
      parameterization: 'delta',
      strict: false,
      free: [],
    });
    expect(input({ ...spec, parameterization: 'theta' })).toMatchObject({
      parameterization: 'theta',
      strict: true,
    });
  });

  it('the classic order, continuous indicators and models without groups use the classic comparison', () => {
    expect(input({ ...spec, multigroup: { ...spec.multigroup!, order: 'classic' } })).toBeNull();
    expect(input({ ...spec, ordered: [] })).toBeNull();
    // (an ordinal column that is not an indicator does not count)
    expect(input({ ...spec, ordered: ['g'] })).toBeNull();
    expect(input({ ...spec, multigroup: undefined })).toBeNull();
  });

  it('refuses models the sequence does not apply to, saying why and what to do', () => {
    const why = /choose the classic order under the comparison, or use the guided invariance card/;
    expect(() => input({ ...spec, paths: [{ from: 'A', to: 'B' }] })).toThrow(
      /The model has paths between constructs\..*/,
    );
    expect(() => input({ ...spec, paths: [{ from: 'A', to: 'B' }] })).toThrow(why);
    expect(() =>
      input({
        ...spec,
        constructs: [spec.constructs[0], { ...spec.constructs[1], type: 'composite' }],
      }),
    ).toThrow(/constructs that are not factors/);
    expect(() =>
      input({
        ...spec,
        multigroup: { ...spec.multigroup!, free: [{ kind: 'intercept', indicator: 'a2' }] },
      }),
    ).toThrow(/Partial invariance or structural equalities/);
    expect(() =>
      input({ ...spec, multigroup: { ...spec.multigroup!, structural: ['regressions'] } }),
    ).toThrow(/Partial invariance or structural equalities/);
    expect(() => input(spec, 'ML')).toThrow(/WLSMV/);
    const matrices = { names: data.names, cols: [], moments: { n: 10 } } as unknown as Dataset;
    expect(() => thresholdsFirstInput(matrices, spec, 'casewise', 'WLSMV')).toThrow(
      /covariance matrices/,
    );
  });
});
