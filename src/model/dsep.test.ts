// The basis set of a path model (dsep.ts): which pairs make claims, what each is conditioned on, and which models
// have no basis set of this kind. The tests in the data: examples/cards/dsep.webr.test.ts against piecewiseSEM.

import { describe, expect, it } from 'vitest';
import { basisSet, dsepProblem } from './dsep';
import type { ModelState } from './project';

const obs = (name: string) => ({
  id: name,
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: [name],
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model = (names: string[], paths: [string, string][], over: Partial<ModelState> = {}) =>
  ({
    constructs: names.map(obs),
    paths: paths.map(([from, to], i) => ({ id: `p${i}`, from, to })),
    moderations: [],
    ...over,
  }) as ModelState;

// Bollen's union sentiment model (packages.ts: bollen-union-dsep)
const union = model(
  ['age', 'yrsmill', 'deferenc', 'laboract', 'unionsen'],
  [
    ['age', 'deferenc'],
    ['age', 'laboract'],
    ['deferenc', 'laboract'],
    ['deferenc', 'unionsen'],
    ['laboract', 'unionsen'],
    ['yrsmill', 'unionsen'],
  ],
);

describe('the basis set of a path model', () => {
  it('claims one independence per unjoined pair, given the parents of both', () => {
    expect(dsepProblem(union)).toBeNull();
    expect(basisSet(union)).toEqual([
      { x: 'age', y: 'unionsen', given: ['yrsmill', 'deferenc', 'laboract'] },
      { x: 'yrsmill', y: 'deferenc', given: ['age'] },
      { x: 'yrsmill', y: 'laboract', given: ['age', 'deferenc'] },
    ]);
  });

  it('orders each pair causally, whatever the drawing’s order', () => {
    const chain = model(
      ['c', 'b', 'a'],
      [
        ['a', 'b'],
        ['b', 'c'],
      ],
    );
    expect(basisSet(chain)).toEqual([{ x: 'a', y: 'c', given: ['b'] }]);
  });

  it('two exogenous variables make a claim only when their covariance is fixed at zero', () => {
    const fork = model(
      ['x1', 'x2', 'y'],
      [
        ['x1', 'y'],
        ['x2', 'y'],
      ],
    );
    expect(basisSet(fork)).toEqual([]);
    const zero = {
      ...fork,
      correlations: [{ id: 'r', kind: 'construct' as const, a: 'x1', b: 'x2', zero: true }],
    };
    expect(basisSet(zero)).toEqual([{ x: 'x1', y: 'x2', given: [] }]);
  });

  it('has none for latent factors, correlated disturbances, cycles, moderation or groups', () => {
    const latent = { ...union, constructs: [{ ...obs('f'), indicators: ['a', 'b'] }] };
    expect(dsepProblem(latent)).toMatch(/single observed variable/);
    const disturbances = {
      ...union,
      correlations: [{ id: 'r', kind: 'construct' as const, a: 'laboract', b: 'unionsen' }],
    };
    expect(dsepProblem(disturbances)).toMatch(/correlated disturbances/);
    const cycle = model(
      ['a', 'b'],
      [
        ['a', 'b'],
        ['b', 'a'],
      ],
    );
    expect(dsepProblem(cycle)).toMatch(/cycle/);
    expect(basisSet(cycle)).toEqual([]);
    expect(dsepProblem({ ...union, moderations: [{} as never] })).toMatch(/moderation/);
    expect(dsepProblem({ ...union, multigroup: {} as never })).toMatch(/groups/);
    // (exogenous covariances are no problem)
    const exo = {
      ...union,
      correlations: [{ id: 'r', kind: 'construct' as const, a: 'age', b: 'yrsmill' }],
    };
    expect(dsepProblem(exo)).toBeNull();
  });
});

// Shipley (2009), Ecology 90(2), 363-368, https://dx.doi.org/10.1890/08-1034.1: the basis sets printed in Tables 2
// and 3 for his Fig. 3 (X1 latitude -> X2 degree days -> X3 date of bud burst -> X4 growth -> X5 survival) and the
// incorrect Fig. 4 (degree days, not bud burst, causes growth). Each claim is "X, Y independent given the parents of
// both", the set this file builds.
describe('the basis sets of Shipley (2009), Tables 2 and 3', () => {
  const names = ['lat', 'DD', 'Date', 'Growth', 'Live'];

  it('Table 2 (Fig. 3, the correct model): all six claims and their conditioning sets', () => {
    const fig3 = model(names, [
      ['lat', 'DD'],
      ['DD', 'Date'],
      ['Date', 'Growth'],
      ['Growth', 'Live'],
    ]);
    expect(dsepProblem(fig3)).toBeNull();
    expect(basisSet(fig3)).toEqual([
      { x: 'lat', y: 'Date', given: ['DD'] }, // (X1, X3) | {X2}
      { x: 'lat', y: 'Growth', given: ['Date'] }, // (X1, X4) | {X3}
      { x: 'lat', y: 'Live', given: ['Growth'] }, // (X1, X5) | {X4}
      { x: 'DD', y: 'Growth', given: ['lat', 'Date'] }, // (X2, X4) | {X1, X3}
      { x: 'DD', y: 'Live', given: ['lat', 'Growth'] }, // (X2, X5) | {X1, X4}
      { x: 'Date', y: 'Live', given: ['DD', 'Growth'] }, // (X3, X5) | {X2, X4}
    ]);
  });

  it('Table 3 (Fig. 4, the incorrect model): its five claims, and the sixth the table leaves out', () => {
    const fig4 = model(names, [
      ['lat', 'DD'],
      ['DD', 'Date'],
      ['DD', 'Growth'],
      ['Growth', 'Live'],
    ]);
    const claims = basisSet(fig4);
    // the five claims Table 3 prints
    expect(claims).toEqual(
      expect.arrayContaining([
        { x: 'lat', y: 'Date', given: ['DD'] }, // (X1, X3) | {X2}
        { x: 'lat', y: 'Growth', given: ['DD'] }, // (X1, X4) | {X2}
        { x: 'lat', y: 'Live', given: ['Growth'] }, // (X1, X5) | {X4}
        { x: 'Date', y: 'Growth', given: ['DD'] }, // (X3, X4) | {X2}
        { x: 'DD', y: 'Live', given: ['lat', 'Growth'] }, // (X2, X5) | {X1, X4}
      ]),
    );
    // Fig. 4 has no arrow between bud burst and survival either, so (X3, X5) | {X2, X4} is a sixth claim: the
    // text's 12 degrees of freedom for C (2k) count six claims, though the table prints five
    expect(claims).toHaveLength(6);
    expect(claims).toContainEqual({ x: 'Date', y: 'Live', given: ['DD', 'Growth'] });
  });
});
