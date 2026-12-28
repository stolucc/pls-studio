import { describe, expect, it } from 'vitest';
import {
  FORMULA_MAX,
  fittedText,
  formulaLabelSpace,
  formulaText,
  indicatorLabels,
  labelRoom,
  withFormulas,
  type LabelSource,
} from './diagramLabels';
import { LABEL_CLEARANCE } from './geometry';

const factor = { indicators: ['x1', 'x2', 'x3'], type: 'factor' as const };

describe('indicator labels', () => {
  it('CB-SEM shows the marker loading fixed to 1 before any results', () => {
    expect(indicatorLabels(factor, 'cbsem', null)).toEqual([
      { text: '1', level: 'ok', fixed: true },
      null,
      null,
    ]);
    expect(indicatorLabels({ ...factor, covariate: true }, 'cbsem', null)).toBeNull();
    expect(indicatorLabels(factor, 'pls', null)).toBeNull();
  });
  it('unstandardised: the marker reads 1, others their estimates', () => {
    const src: LabelSource = {
      indicator: (n) => ({ x1: 1, x2: 1.234, x3: 0.9 })[n] ?? null,
      fixed: (n) => n === 'x1',
      reflectiveThresholds: () => false,
    };
    expect(indicatorLabels(factor, 'cbsem', src)!.map((l) => l?.text)).toEqual([
      '1',
      '1.234',
      '0.900',
    ]);
    expect(indicatorLabels(factor, 'cbsem', src)![0]!.fixed).toBe(true);
  });
  it('standardised: the marker keeps its fixed mark; weak loadings are flagged', () => {
    const src: LabelSource = {
      indicator: (n) => ({ x1: 0.85, x2: 0.35, x3: 0.6 })[n] ?? null,
      fixed: (n) => n === 'x1',
      reflectiveThresholds: () => true,
    };
    const l = indicatorLabels(factor, 'cbsem', src)!;
    expect(l.map((x) => [x!.text, x!.level, !!x!.fixed])).toEqual([
      ['0.850', 'ok', true],
      ['0.350', 'low', false],
      ['0.600', 'mid', false],
    ]);
  });
});

describe('loading labels a constraint sets', () => {
  // b3's loadings in the Jenss-Bayley model: L2 is set by a formula, L3 by nothing.
  const b3 = {
    indicators: ['h1', 'h2', 'h3'],
    loadingLabels: { h2: 'L2', h3: 'L3' },
  };
  const formulas = new Map([['L2', '-gamma * exp(gamma*2)  + 1']]);

  it('draws the formula on the arrow when there is no estimate', () => {
    const before = [{ text: '1', level: 'ok' as const, fixed: true }, null, null];
    expect(withFormulas(before, b3, 'cbsem', formulas)).toEqual([
      { text: '1', level: 'ok', fixed: true },
      {
        text: '-gamma·exp(gamma·2) + 1',
        level: 'ok',
        formula: 'L2 = -gamma * exp(gamma*2) + 1',
        name: 'L2',
      },
      null,
    ]);
    // (no labels at all yet: the formula still appears)
    expect(withFormulas(null, b3, 'cbsem', formulas)?.[1]?.text).toBe('-gamma·exp(gamma·2) + 1');
  });

  it('keeps the estimate on the arrow and puts the formula on hover', () => {
    const est = [
      null,
      { text: '0.412', level: 'ok' as const },
      { text: '0.9', level: 'ok' as const },
    ];
    expect(withFormulas(est, b3, 'cbsem', formulas)).toEqual([
      null,
      { text: '0.412', level: 'ok', formula: 'L2 = -gamma * exp(gamma*2) + 1' },
      { text: '0.9', level: 'ok' },
    ]);
  });

  it('only in CB-SEM, and only for labels a constraint sets', () => {
    expect(withFormulas(null, b3, 'pls', formulas)).toBeNull();
    expect(withFormulas(null, b3, 'cbsem', new Map())).toBeNull();
    expect(withFormulas(null, { indicators: ['h1'] }, 'cbsem', formulas)).toBeNull();
  });

  it('draws the label name when the formula is wider than its arrow leaves room for', () => {
    const lab = {
      text: '-gamma·exp(gamma·2)',
      level: 'ok' as const,
      formula: 'L2 = …',
      name: 'L2',
    };
    expect(fittedText(lab, 200)).toBe('-gamma·exp(gamma·2)');
    expect(fittedText(lab, 40)).toBe('L2');
    // (an estimate is always drawn, whatever the room)
    expect(fittedText({ text: '0.412', level: 'ok', formula: 'L2 = …' }, 10)).toBe('0.412');
  });

  it('measures the room between neighbouring arrows', () => {
    const g = (ex: number, ey: number, ax: number, ay: number) =>
      ({ ex, ey, ax, ay, x: 0, y: 0, w: 60, h: 26, name: '' }) as never;
    // Hanging down: label centres 60 px apart leave 56 px.
    const down = [g(-40, 40, -80, 116), g(0, 40, 0, 116), g(40, 40, 80, 116)];
    expect(labelRoom(down, 1)).toBe(56);
    expect(labelRoom(down, 0)).toBe(56);
    // Sideways: the arrow's horizontal extent, less the clearance for the arrowhead and the curved edge.
    expect(labelRoom([g(-50, 0, -150, 0)], 0)).toBe(100 - LABEL_CLEARANCE);
  });

  it('measures the widest formula drawn beside a construct', () => {
    const side = { indicators: ['h1', 'h2', 'h3'], loadingLabels: { h2: 'L2', h3: 'L3' } };
    const text = 'L2 == exp(2*r)\nL3 == 2*r\nL2 > 0';
    // exp(2·r): 8 characters, 53 px.
    expect(formulaLabelSpace({ ...side, side: 'left' }, text)).toBe(53);
    // (written the other way round too)
    expect(formulaLabelSpace({ ...side, side: 'right' }, 'exp(2*r) == L2')).toBe(53);
    // Below or above the construct longer arrows would not help; no constraints, no room.
    expect(formulaLabelSpace({ ...side, side: 'bottom' }, text)).toBe(0);
    expect(formulaLabelSpace({ ...side, side: 'left' }, undefined)).toBe(0);
    // A fixed loading has no formula; a formula too long to draw needs no room.
    expect(formulaLabelSpace({ ...side, side: 'left', fixedLoadings: { h2: 1 } }, text)).toBe(38);
    const long = `L2 == ${'gamma*'.repeat(10)}1`;
    expect(formulaLabelSpace({ ...side, side: 'left' }, long)).toBe(0);
  });

  it('cuts a long formula and keeps the whole one for hover', () => {
    const long = '-gamma*exp(gamma*0.25)*0.0833 + (exp(gamma*0.0833) - 1)';
    const t = formulaText(long);
    expect(t).toHaveLength(FORMULA_MAX);
    expect(t.endsWith('…')).toBe(true);
    const out = withFormulas(null, b3, 'cbsem', new Map([['L2', long]]));
    expect(out?.[1]?.formula).toBe(`L2 = ${long}`);
  });
});
