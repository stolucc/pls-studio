// CB-SEM (lavaan): items of a higher-order factor's components that load on it directly (G =~ F1 + F2 + y7;
// Reynolds & Keith's WISC-V model in McNeish & Manapat 2024): kept in the spec, pruned when the item leaves its
// component, refused where lavaan does not estimate them, read from and written to syntax, drawn as an arrow.

import { describe, expect, it } from 'vitest';
import { covarianceLayout } from '../components/CovarianceLayer';
import { placeModel } from '../placement';
import {
  DEFAULT_SETTINGS,
  directItemCandidates,
  pruneDirectItems,
  toSpec,
  type Construct,
  type ModelState,
  type Settings,
} from './project';
import { parseLavaanSyntax, toMplus } from './syntax';
import { validateModel } from './validate';

const K = (
  id: string,
  indicators: string[],
  y: number,
  more: Partial<Construct> = {},
): Construct => ({
  id,
  name: id,
  type: 'factor',
  mode: 'A',
  indicators,
  x: 0,
  y,
  side: 'left',
  ...more,
});
const model = (direct: string[] = ['b3']): ModelState => ({
  constructs: [
    K('A', ['a1', 'a2', 'a3'], 0),
    K('B', ['b1', 'b2', 'b3'], 200),
    K('C', ['c1', 'c2', 'c3'], 400),
    K('G', [], 200, { x: 400, components: ['A', 'B', 'C'], directItems: direct }),
  ],
  paths: [],
  moderations: [],
});
const CB: Settings = { ...DEFAULT_SETTINGS, method: 'cbsem', engine: 'r' };
const errors = (m: ModelState, s: Partial<Settings> = {}) =>
  validateModel(m, null, { ...CB, ...s })
    .filter((e) => e.level === 'error' && /directly/.test(e.message))
    .map((e) => e.message);

describe('items loading directly on a higher-order factor', () => {
  it('are the items of its components, and go into the spec', () => {
    const m = model();
    expect(directItemCandidates(m, m.constructs[3])).toEqual([
      'a1',
      'a2',
      'a3',
      'b1',
      'b2',
      'b3',
      'c1',
      'c2',
      'c3',
    ]);
    const g = toSpec(m).constructs.find((c) => c.name === 'G')!;
    expect(g.components).toEqual(['A', 'B', 'C']);
    expect(g.directItems).toEqual(['b3']);
    expect(toSpec(model([])).constructs.find((c) => c.name === 'G')!.directItems).toBeUndefined();
  });

  it('are dropped when the item is no longer an indicator of a component', () => {
    const m = model(['b3', 'a1']);
    expect(pruneDirectItems(m)).toBe(m);
    const moved: ModelState = {
      ...m,
      constructs: m.constructs.map((c) => (c.id === 'B' ? { ...c, indicators: ['b1', 'b2'] } : c)),
    };
    expect(pruneDirectItems(moved).constructs[3].directItems).toEqual(['a1']);
    const none: ModelState = {
      ...moved,
      constructs: moved.constructs.map((c) => (c.id === 'G' ? { ...c, directItems: ['b3'] } : c)),
    };
    expect('directItems' in pruneDirectItems(none).constructs[3]).toBe(false);
  });

  it('are estimated by lavaan only, and only for its components’ items', () => {
    expect(errors(model())).toEqual([]);
    expect(errors(model(), { engine: 'builtin' })[0]).toMatch(
      /estimated by lavaan\. Choose “R packages”/,
    );
    expect(errors(model(), { method: 'pls' })[0]).toMatch(/are a CB-SEM option/);
    expect(errors(model(['zz']))[0]).toMatch(/“zz” is not an indicator of its components/);
  });

  it('are read from a mixed =~ line of syntax, and other observed variables there are reported', () => {
    const p = parseLavaanSyntax(`A =~ a1 + a2 + a3
      B =~ b1 + b2 + b3
      C =~ c1 + c2 + c3
      G =~ A + B + C + b3 + x9`);
    const g = p.model.constructs.find((c) => c.name === 'G')!;
    expect(g.components!.length).toBe(3);
    expect(g.directItems).toEqual(['b3']);
    expect(g.indicators).toEqual([]);
    expect(p.warnings.join(' ')).toMatch(/only the factors and their own items/);
    const plain = parseLavaanSyntax('A =~ a1 + a2 + a3\nB =~ b1 + b2 + b3\nG =~ A + B + b3');
    expect(plain.warnings.join(' ')).not.toMatch(/mixes factors/);
  });

  it('are written to Mplus as free loadings on the higher-order factor', () => {
    const { inp } = toMplus(model(), CB, null, null, 'p');
    expect(inp).toMatch(/G BY A B C b3\*;/);
  });

  it('reach their box on the canvas by an arrow from the higher-order factor (CB-SEM)', () => {
    const placed = placeModel(model(), false);
    const arrows = covarianceLayout(placed, true, false).sharedLoadings;
    expect(arrows.map((a) => [a.construct, a.indicator])).toEqual([['G', 'b3']]);
    expect(covarianceLayout(placed, false, false).sharedLoadings).toEqual([]);
  });
});
