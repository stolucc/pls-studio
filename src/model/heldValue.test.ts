import { describe, expect, it } from 'vitest';
import { groupOrder, heldText, parseHeldValue } from './heldValue';

describe('held and labelled parameter values typed in the dialogs', () => {
  it('reads free, a value, a label and values per group', () => {
    expect(parseHeldValue('', { groups: false })).toBeNull();
    expect(parseHeldValue('  NA ', { groups: false })).toBeNull();
    expect(parseHeldValue('1', { groups: false })).toEqual({ fixed: 1 });
    expect(parseHeldValue('-0.5e1', { groups: false })).toEqual({ fixed: -5 });
    expect(parseHeldValue('ve1', { groups: false })).toEqual({ label: 've1' });
    expect(parseHeldValue('1, NA, a', { groups: true })).toEqual({ byGroup: [1, null, 'a'] });
    expect(parseHeldValue('c(1, *, b2)', { groups: true })).toEqual({ byGroup: [1, null, 'b2'] });
  });

  it('refuses what lavaan could not take', () => {
    expect(parseHeldValue('1, 2', { groups: false })).toHaveProperty('error');
    expect(parseHeldValue('1 + 2', { groups: false })).toHaveProperty('error');
    expect(parseHeldValue('a; system("x")', { groups: false })).toHaveProperty('error');
    expect(parseHeldValue('1, "a"', { groups: true })).toHaveProperty('error');
    expect(parseHeldValue('1e9', { groups: false })).toHaveProperty('error');
    expect(parseHeldValue('y1', { groups: false, reserved: new Set(['y1']) })).toHaveProperty(
      'error',
    );
    expect(parseHeldValue('1, y1', { groups: true, reserved: new Set(['y1']) })).toHaveProperty(
      'error',
    );
  });

  it('writes the current state back as the dialog shows it', () => {
    expect(heldText(undefined)).toBe('');
    expect(heldText({ fixed: 1 })).toBe('1');
    expect(heldText({ label: 'a' })).toBe('a');
    expect(heldText({ byGroup: [1, null, 'a'] })).toBe('1, NA, a');
    for (const t of ['2', 'lab', '1, NA, a'])
      expect(heldText(parseHeldValue(t, { groups: true }) as never)).toBe(t);
  });
});

describe('values per group in the model check', () => {
  it('need groups, and one entry per group', async () => {
    const { DEFAULT_SETTINGS } = await import('./project');
    const { validateModel } = await import('./validate');
    const { parseLavaanSyntax } = await import('./syntax');
    const { model } = parseLavaanSyntax('f =~ y1 + y2 + y3');
    const f = model.constructs[0].id;
    const data = {
      names: ['y1', 'y2', 'y3', 'g'],
      cols: [0, 1, 2]
        .map(() => Float64Array.from({ length: 80 }, (_, i) => Math.sin(i)))
        .concat([Float64Array.from({ length: 80 }, (_, i) => (i < 40 ? 1 : 2))]),
    };
    const settings = { ...DEFAULT_SETTINGS, method: 'cbsem' as const, engine: 'r' as const };
    const errors = (m: typeof model) =>
      validateModel(m, data, settings)
        .filter((i) => i.level === 'error')
        .map((i) => i.message);
    const perGroup = {
      ...model,
      parameters: [{ id: 'v', kind: 'variance' as const, target: f, byGroup: [1, null, 2] }],
    };
    expect(errors(perGroup)).toEqual([expect.stringMatching(/no groups/)]);
    const grouped = {
      ...perGroup,
      multigroup: { column: 'g', invariance: 'configural' as const, free: [] },
    };
    expect(errors(grouped)).toEqual([expect.stringMatching(/one entry for each of the 2 groups/)]);
    expect(
      errors({
        ...grouped,
        parameters: [{ id: 'v', kind: 'variance' as const, target: f, byGroup: [1, null] }],
      }),
    ).toEqual([]);
  });
});

describe('loadings per group in the model check', () => {
  it('need groups and one entry per group, not on the marker, and not with a fixed value or label', async () => {
    const { DEFAULT_SETTINGS } = await import('./project');
    const { validateModel } = await import('./validate');
    const { parseLavaanSyntax } = await import('./syntax');
    const { model } = parseLavaanSyntax('f =~ y1 + y2 + y3');
    const data = {
      names: ['y1', 'y2', 'y3', 'g'],
      cols: [0, 1, 2]
        .map((k) => Float64Array.from({ length: 80 }, (_, i) => Math.sin(i + k)))
        .concat([Float64Array.from({ length: 80 }, (_, i) => (i < 40 ? 1 : 2))]),
    };
    const settings = { ...DEFAULT_SETTINGS, method: 'cbsem' as const, engine: 'r' as const };
    const errors = (m: typeof model) =>
      validateModel(m, data, settings)
        .filter((i) => i.level === 'error')
        .map((i) => i.message);
    const withLoadings = (l: Record<string, (number | string | null)[]>, more = {}) => ({
      ...model,
      constructs: [{ ...model.constructs[0], loadingsByGroup: l, ...more }],
    });
    expect(errors(withLoadings({ y2: [0, null] }))).toEqual([expect.stringMatching(/no groups/)]);
    const mg = { multigroup: { column: 'g', invariance: 'metric' as const, free: [] } };
    expect(errors({ ...withLoadings({ y2: [0, null] }), ...mg })).toEqual([]);
    expect(errors({ ...withLoadings({ y2: [0, null, 1] }), ...mg })).toEqual([
      expect.stringMatching(/one entry for each of the 2 groups/),
    ]);
    expect(errors({ ...withLoadings({ y1: [1, null] }), ...mg })).toEqual([
      expect.stringMatching(/marker loading \(y1\) is 1 in every group/),
    ]);
    expect(
      errors({ ...withLoadings({ y1: [1, null] }, { scaling: 'variance' as const }), ...mg }),
    ).toEqual([]);
    expect(
      errors({ ...withLoadings({ y2: [0, null] }, { loadingLabels: { y2: 'a' } }), ...mg }),
    ).toEqual([expect.stringMatching(/values per group and a fixed value or label/)]);
  });
});

describe('the order of the values per group', () => {
  it('is the order of the group codes (a text column: its categories), not the order of the rows', () => {
    const data = {
      names: ['x', 'g'],
      cols: [Float64Array.from([1, 2, 3, 4]), Float64Array.from([3, 1, NaN, 2])],
    };
    expect(groupOrder(data, 'g')).toEqual(['1', '2', '3']);
    expect(groupOrder({ ...data, categories: { g: ['old', 'young', 'mid'] } }, 'g')).toEqual([
      'old',
      'young',
      'mid',
    ]);
    const stacked = {
      names: ['x'],
      cols: [],
      moments: {
        S: [[1]],
        n: 10,
        groups: [
          { label: 'B', S: [[1]], n: 5 },
          { label: 'A', S: [[1]], n: 5 },
        ],
      },
    };
    expect(groupOrder(stacked as never, 'g')).toEqual(['B', 'A']);
    expect(groupOrder(null, 'g')).toEqual([]);
  });
});

describe('labels follow the R bridge’s rule (ps_label)', () => {
  it('refuses a dot, which R would refuse only after running', () => {
    expect(parseHeldValue('a.b', { groups: false })).toEqual({
      error: expect.stringMatching(/letters, digits and _ only/),
    });
    expect(parseHeldValue('1, a.b', { groups: true })).toEqual({
      error: expect.stringMatching(
        /“a\.b” is not a number, NA or a label \(a label starts with a letter/,
      ),
    });
    expect(parseHeldValue('a_b2', { groups: false })).toEqual({ label: 'a_b2' });
  });
});
