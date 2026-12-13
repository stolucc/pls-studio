// Metamorphic tests: change the input in a way whose effect on the result is known, and check the result changes
// exactly so (or not at all). They need no reference package, so they cover inputs no validation run recorded:
// - the order of the data rows, of the constructs and of their indicators carries no information;
// - PLS standardises every indicator, so units and origins do not matter, and reversing an item reverses its loading;
// - every row twice gives the same covariance matrix (N divisor): ML estimates stay, χ² doubles, SEs shrink by √2;
// - MLR and MLM change the standard errors and the test, never the ML estimates.
// The CB-SEM optimiser stops when F no longer improves in double precision (scaleInvariance.test.ts), so its
// estimates are compared to 7 digits; PLS's to 8 or 10.
// Order bugs of this kind were real: the Monte Carlo population once followed the constructs' index (808dfde).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCb, type CbResult } from './cbsem';
import { parseCsv } from './dataset';
import { estimatePls } from './pls';
import type { Dataset, ModelSpec, PlsResult } from './types';

const data = parseCsv(readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8')).dataset;
const items = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`);
const block = (name: string, indicators: string[], type: 'factor' | 'composite' = 'composite') => ({
  name,
  mode: 'A' as const,
  type,
  indicators,
});

const PLS_MODEL: ModelSpec = {
  constructs: [
    block('Image', items('IMAG', 5)),
    block('Expectation', items('CUEX', 3)),
    block('Quality', items('PERQ', 7)),
    block('Value', items('PERV', 2)),
    block('Satisfaction', items('CUSA', 3)),
    block('Loyalty', items('CUSL', 3)),
  ],
  paths: [
    { from: 'Image', to: 'Expectation' },
    { from: 'Expectation', to: 'Quality' },
    { from: 'Quality', to: 'Value' },
    { from: 'Image', to: 'Satisfaction' },
    { from: 'Quality', to: 'Satisfaction' },
    { from: 'Value', to: 'Satisfaction' },
    { from: 'Satisfaction', to: 'Loyalty' },
    { from: 'Image', to: 'Loyalty' },
  ],
};
// (CB-SEM on Holzinger & Swineford's three factors: on mobi a CB model has paths with standardised values near 2,
// whose standard errors the optimiser's precision moves in the fifth digit)
const hs = parseCsv(
  readFileSync(
    join(__dirname, '__fixtures__', 'validation', 'data', 'holzinger_swineford.csv'),
    'utf8',
  ),
).dataset;
const CB_MODEL: ModelSpec = {
  constructs: [
    block('visual', ['x1', 'x2', 'x3'], 'factor'),
    block('textual', ['x4', 'x5', 'x6'], 'factor'),
    block('speed', ['x7', 'x8', 'x9'], 'factor'),
  ],
  paths: [
    { from: 'visual', to: 'textual' },
    { from: 'visual', to: 'speed' },
    { from: 'textual', to: 'speed' },
  ],
};

/** The data with its rows in another order (a fixed pseudo-random permutation). */
function shuffled(d: Dataset): Dataset {
  const n = d.cols[0].length;
  const order = Array.from({ length: n }, (_, i) => i);
  let s = 12345;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...d, cols: d.cols.map((c) => Float64Array.from(order, (i) => c[i])) };
}

/** The data with every row twice. */
function doubled(d: Dataset): Dataset {
  return {
    ...d,
    cols: d.cols.map((c) => {
      const out = new Float64Array(2 * c.length);
      out.set(c);
      out.set(c, c.length);
      return out;
    }),
  };
}

/** The data with one column transformed. */
function mapColumn(d: Dataset, name: string, f: (v: number) => number): Dataset {
  return { ...d, cols: d.cols.map((c, i) => (d.names[i] === name ? Float64Array.from(c, f) : c)) };
}

/** The model with its constructs, their indicators and its paths in reverse order. */
function reversed(spec: ModelSpec): ModelSpec {
  return {
    ...spec,
    constructs: [...spec.constructs].reverse().map((c) => ({
      ...c,
      indicators: [...c.indicators].reverse(),
    })),
    paths: [...spec.paths].reverse(),
  };
}

/** A PLS result's numbers by name, so results of reordered models can be compared. */
function plsByName(r: PlsResult): Record<string, number> {
  const out: Record<string, number> = {};
  r.indicators.forEach((ind, k) => {
    out[`w ${ind.name}`] = r.weights[k];
    out[`l ${ind.name}`] = r.loadings[k];
  });
  r.constructs.forEach((from, i) =>
    r.constructs.forEach((to, j) => {
      if (r.hasPath[i][j]) out[`b ${from} → ${to}`] = r.pathCoef[i][j];
      if (i !== j) out[`total ${from} → ${to}`] = r.totalEffects[i][j];
    }),
  );
  r.constructs.forEach((c, i) => {
    if (r.rSquared[i] !== null) out[`R² ${c}`] = r.rSquared[i]!;
  });
  return out;
}

/** A CB-SEM result's estimates by parameter. */
function cbByName(r: CbResult, field: 'est' | 'se' | 'std'): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of r.estimates) {
    const v = e[field];
    if (v !== null) out[`${e.lhs} ${e.op} ${e.rhs}`] = v;
  }
  return out;
}

function expectClose(a: Record<string, number>, b: Record<string, number>, digits: number) {
  expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  for (const k of Object.keys(a)) expect(a[k], k).toBeCloseTo(b[k], digits);
}

describe('PLS', () => {
  for (const consistent of [false, true]) {
    const name = consistent ? 'PLSc' : 'PLS';
    const base = estimatePls(data, PLS_MODEL, { consistent });

    it(`${name}: the order of the rows does not matter`, () => {
      expectClose(
        plsByName(estimatePls(shuffled(data), PLS_MODEL, { consistent })),
        plsByName(base),
        10,
      );
    });

    it(`${name}: neither does the order of the constructs, indicators and paths`, () => {
      expectClose(
        plsByName(estimatePls(data, reversed(PLS_MODEL), { consistent })),
        plsByName(base),
        8,
      );
    });

    it(`${name}: an indicator's units and origin do not matter`, () => {
      const r = estimatePls(
        mapColumn(data, 'PERQ3', (v) => 1000 * v - 42),
        PLS_MODEL,
        { consistent },
      );
      expectClose(plsByName(r), plsByName(base), 10);
    });

    it(`${name}: every row twice gives the same estimates`, () => {
      expectClose(
        plsByName(estimatePls(doubled(data), PLS_MODEL, { consistent })),
        plsByName(base),
        10,
      );
    });
  }

  it('reversing an item reverses its weight and loading, and nothing else', () => {
    const base = plsByName(estimatePls(data, PLS_MODEL));
    const r = plsByName(
      estimatePls(
        mapColumn(data, 'PERQ3', (v) => 11 - v),
        PLS_MODEL,
      ),
    );
    for (const k of Object.keys(base)) {
      const sign = k === 'w PERQ3' || k === 'l PERQ3' ? -1 : 1;
      expect(r[k], k).toBeCloseTo(sign * base[k], 8);
    }
  });
});

describe('CB-SEM', () => {
  const base = estimateCb(hs, CB_MODEL);

  it('converges on the model', () => {
    expect(base.converged).toBe(true);
  });

  it('the order of the rows does not matter, robust estimators included', () => {
    for (const estimator of ['ML', 'MLR'] as const) {
      const a = estimateCb(hs, CB_MODEL, 'casewise', estimator);
      const b = estimateCb(shuffled(hs), CB_MODEL, 'casewise', estimator);
      expectClose(cbByName(b, 'est'), cbByName(a, 'est'), 7);
      expectClose(cbByName(b, 'se'), cbByName(a, 'se'), 7);
      expect(b.fit.chisq).toBeCloseTo(a.fit.chisq, 6);
      if (estimator === 'MLR') expect(b.fit.chisqScaled!).toBeCloseTo(a.fit.chisqScaled!, 6);
    }
  });

  it('neither does the order of the constructs, indicators and paths, for the standardised solution', () => {
    // (the first indicator is each factor's marker: reversing them changes the unstandardised scale only)
    const r = estimateCb(hs, reversed(CB_MODEL));
    expect(r.converged).toBe(true);
    expect(r.fit.chisq).toBeCloseTo(base.fit.chisq, 6);
    expect(r.fit.df).toBe(base.fit.df);
    expectClose(cbByName(r, 'std'), cbByName(base, 'std'), 7);
  });

  it('every row twice: the same estimates, χ² doubled, standard errors divided by √2', () => {
    const r = estimateCb(doubled(hs), CB_MODEL);
    expectClose(cbByName(r, 'est'), cbByName(base, 'est'), 7);
    expect(r.fit.chisq).toBeCloseTo(2 * base.fit.chisq, 5);
    const se = cbByName(r, 'se');
    const seBase = cbByName(base, 'se');
    for (const k of Object.keys(seBase)) expect(se[k] * Math.SQRT2, k).toBeCloseTo(seBase[k], 7);
  });

  it('MLR and MLM keep the ML estimates and change only the standard errors and the test', () => {
    for (const estimator of ['MLR', 'MLM'] as const) {
      const r = estimateCb(hs, CB_MODEL, 'casewise', estimator);
      expectClose(cbByName(r, 'est'), cbByName(base, 'est'), 7);
      expect(r.fit.chisq).toBeCloseTo(base.fit.chisq, 5);
      expect(r.fit.chisqScaled).toBeDefined();
      expect(r.fit.chisqScaled).not.toBeCloseTo(base.fit.chisq, 2);
    }
  });
});
