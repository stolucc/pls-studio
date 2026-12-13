// The PATHMOX request (no R): how segmentation variables reach the bridge.

import { describe, expect, it } from 'vitest';
import { cases, loadData, toSpec } from '../engine/validationHarness';
import { pathmoxRequest } from './segment';

const opts = {
  scheme: 'path' as const,
  consistent: false,
  missing: 'casewise' as const,
  tolerance: 1e-7,
  maxIter: 300,
};

describe('PATHMOX request', () => {
  const c = cases.find((k) => k.name === 'pls_csem_threecommonfactors')!;
  const base = loadData(c);
  const n = base.cols[0].length;
  const dummy = Float64Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 1 : 0));
  const coded = Float64Array.from({ length: n }, (_, i) => [2, 5, 7][i % 3]);
  const region = Float64Array.from({ length: n }, (_, i) => 1 + (i % 2));
  const data = {
    ...base,
    names: [...base.names, 'dummy', 'coded', 'region'],
    cols: [...base.cols, dummy, coded, region],
    categories: { region: ['north', 'south'] },
  };

  it('sends the values of a numeric column, which its labels name, and none for a categorical one', () => {
    const req = pathmoxRequest(data, toSpec(c), opts, {
      segments: [
        { column: 'dummy', labels: ['0', '1'], ordered: false },
        { column: 'coded', labels: ['2', '5', '7'], ordered: true, order: [3, 1, 2] },
        { column: 'region', labels: ['north', 'south'], ordered: false },
      ],
      alpha: 0.05,
      depth: 2,
      size: 0.1,
    });
    expect(req.segments).toEqual([
      { column: 'dummy', labels: ['0', '1'], ordered: false, values: [0, 1] },
      {
        column: 'coded',
        labels: ['2', '5', '7'],
        ordered: true,
        order: [3, 1, 2],
        values: [2, 5, 7],
      },
      { column: 'region', labels: ['north', 'south'], ordered: false },
    ]);
    expect(req.data.names).toEqual(expect.arrayContaining(['dummy', 'coded', 'region']));
  });

  it('names a numeric column by its current values when they changed since the card was set up', () => {
    const req = pathmoxRequest(data, toSpec(c), opts, {
      segments: [{ column: 'coded', labels: ['2', '5'], ordered: true, order: [2, 1] }],
      alpha: 0.05,
      depth: 2,
      size: 0.1,
    });
    expect(req.segments).toEqual([
      { column: 'coded', labels: ['2', '5', '7'], ordered: true, values: [2, 5, 7] },
    ]);
  });
});
