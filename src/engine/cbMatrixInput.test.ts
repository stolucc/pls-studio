// The built-in CB-SEM engine on a covariance-matrix dataset (S with divisor N − 1, N, and
// optionally lavaan's NACOV): the same fit as on the raw data it summarises, whatever order the
// file lists its variables in and whatever extra variables it holds; and what it refuses.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb, type CbEstimator } from './cbsem';
import { parseCsv } from './dataset';
import { mean } from './stats';
import type { Dataset, ModelSpec } from './types';
import { gammaADF, vechPairs } from './vech';

const hs = parseCsv(
  readFileSync(
    join(__dirname, '__fixtures__', 'validation', 'data', 'holzinger_swineford.csv'),
    'utf8',
  ),
).dataset;
// with a variable the model does not use
const col = (name: string) => hs.cols[hs.names.indexOf(name)];
const raw: Dataset = {
  names: [...hs.names, 'extra'],
  cols: [...hs.cols, Float64Array.from(col('x1'), (v, r) => v * col('x2')[r])],
};
const f = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const spec: ModelSpec = {
  constructs: [
    f('visual', ['x1', 'x2', 'x3']),
    f('textual', ['x4', 'x5', 'x6']),
    f('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [
    { from: 'visual', to: 'speed' },
    { from: 'textual', to: 'speed' },
  ],
};

/** The matrix file of these variables, in this order: S (N − 1), N and, if asked, NACOV. */
function matrixOf(names: string[], nacov: boolean): Dataset {
  const cols = names.map((nm) => raw.cols[raw.names.indexOf(nm)]);
  const n = cols[0].length;
  const centred = cols.map((c) => {
    const m = mean(c);
    return c.map((v) => v - m);
  });
  const S = centred.map((a) =>
    centred.map((b) => a.reduce((s, v, r) => s + v * b[r], 0) / (n - 1)),
  );
  return {
    names,
    cols: [],
    moments: {
      S,
      n,
      ...(nacov ? { nacov: gammaADF(centred, vechPairs(names.length)).Gamma } : {}),
    },
  };
}
// the file's order differs from the model's, and it holds a variable the model does not use
const fileOrder = ['extra', 'x9', 'x8', 'x7', 'x6', 'x5', 'x4', 'x3', 'x2', 'x1'];

describe('a covariance-matrix dataset', () => {
  it.each([
    ['ML', false],
    ['GLS', false],
    ['ULS', false],
    ['MLM', true],
    ['MLMV', true],
  ] as [CbEstimator, boolean][])('%s: the fit of the raw data', (estimator, nacov) => {
    const fromRaw = estimateCb(raw, spec, 'casewise', estimator);
    const fromMatrix = estimateCb(matrixOf(fileOrder, nacov), spec, 'casewise', estimator);
    expect(fromMatrix.n).toBe(fromRaw.n);
    expect(fromMatrix.fit.chisq).toBeCloseTo(fromRaw.fit.chisq, 6);
    expect(fromMatrix.fit.df).toBe(fromRaw.fit.df);
    if (fromRaw.fit.chisqScaled !== undefined)
      expect(fromMatrix.fit.chisqScaled).toBeCloseTo(fromRaw.fit.chisqScaled, 6);
    fromRaw.estimates.forEach((e, k) => {
      const m = fromMatrix.estimates[k];
      expect([m.lhs, m.op, m.rhs]).toEqual([e.lhs, e.op, e.rhs]);
      expect(m.est, `${e.lhs} ${e.op} ${e.rhs}`).toBeCloseTo(e.est, 6);
      if (e.se !== null) expect(m.se!, `se ${e.lhs} ${e.op} ${e.rhs}`).toBeCloseTo(e.se, 6);
    });
  });

  it('raw data that also carries its moments is fitted from the raw data (MLR works)', () => {
    const both: Dataset = { ...raw, moments: matrixOf(fileOrder, false).moments };
    const r = estimateCb(both, spec, 'casewise', 'MLR');
    expect(r.fit.chisqScaled).toBeCloseTo(
      estimateCb(raw, spec, 'casewise', 'MLR').fit.chisqScaled!,
      10,
    );
  });

  it('refuses what needs raw data or more than the matrix gives', () => {
    const m = matrixOf(fileOrder, false);
    expect(() => estimateCb(m, spec, 'casewise', 'MLM')).toThrow(
      'MLM needs raw data or a NACOV (asymptotic covariance) matrix.',
    );
    expect(() => estimateCb(m, spec, 'casewise', 'MLR')).toThrow(
      /^MLR needs raw data; with a covariance matrix use MLM or MLMV \(with NACOV\), ML,/,
    );
    expect(() =>
      estimateCb(
        m,
        { ...spec, constructs: [...spec.constructs.slice(0, 2), f('speed', ['x7', 'x8', 'nope'])] },
        'casewise',
      ),
    ).toThrow('Indicator "nope" is not in the covariance matrix.');
    for (const n of [0, 2, NaN]) {
      expect(() => estimateCb({ ...m, moments: { ...m.moments!, n } }, spec, 'casewise')).toThrow(
        'The covariance matrix needs a sample size N.',
      );
    }
    expect(() =>
      estimateCb(
        m,
        { ...spec, moderations: [{ from: 'visual', moderator: 'textual', to: 'speed' }] },
        'casewise',
      ),
    ).toThrow(
      'Latent interactions need raw data (product indicators); this dataset is a covariance matrix.',
    );
  });
});
