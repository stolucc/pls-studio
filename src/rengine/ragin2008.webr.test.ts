// Ragin, C. C. (2008). Redesigning Social Inquiry: Fuzzy Sets and Beyond. University of Chicago Press.
// https://dx.doi.org/10.7208/chicago/9780226702797.001.0001
//
// Table 5.2: the direct method of calibration on 24 of 136 countries' national income per capita (US$), membership
// in the set of developed countries with full non-membership at $2,500, the crossover at $5,000 and full membership
// at $20,000. Ragin ties the outer anchors to log odds of ±3 (Table 5.1: membership 0.953 and 0.047), the scalars
// 3/15,000 and 3/2,500; QCA's calibrate() puts them at 0.95 and 0.05 by default (log odds ±2.944). With Ragin's
// convention the card reproduces all 24 printed memberships; with QCA's default six differ by .01 in the second
// decimal.
//
// Chapter 3: consistency and coverage of a sufficient condition.
//   - Table 3.1 (fuzzy, twelve countries): strong left parties as a subset of generous welfare states, consistency
//     4.7/4.7 = 1.0; with the first case's condition at 1.0, the refined (fsQCA) measure 4.9/5 = .98.
//   - Tables 3.2 and 3.3 (crisp, 5,200 individuals): high education as sufficient for avoiding poverty,
//     consistency .964 and .967, coverage .326 and .0325 (147/4,520).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/ragin2008 (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { qcaR, type QcaSpec } from './qca';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// country, national income (US$), printed degree of membership
const TABLE_5_2: [string, number, number][] = [
  ['Switzerland', 40110, 1.0],
  ['United States', 34400, 1.0],
  ['Netherlands', 25200, 0.98],
  ['Finland', 24920, 0.98],
  ['Australia', 20060, 0.95],
  ['Israel', 17090, 0.92],
  ['Spain', 15320, 0.89],
  ['New Zealand', 13680, 0.85],
  ['Cyprus', 11720, 0.79],
  ['Greece', 11290, 0.78],
  ['Portugal', 10940, 0.77],
  ['Korea, Rep.', 9800, 0.72],
  ['Argentina', 7470, 0.62],
  ['Hungary', 4670, 0.4],
  ['Venezuela', 4100, 0.25],
  ['Estonia', 4070, 0.25],
  ['Panama', 3740, 0.18],
  ['Mauritius', 3690, 0.17],
  ['Brazil', 3590, 0.16],
  ['Turkey', 2980, 0.08],
  ['Bolivia', 1000, 0.01],
  ["Cote d'Ivoire", 650, 0.01],
  ['Senegal', 450, 0.0],
  ['Burundi', 110, 0.0],
];

// The card needs an outcome; any crisp set will do, the calibration does not depend on it.
const data: Dataset = {
  names: ['income', 'other'],
  cols: [Float64Array.from(TABLE_5_2, (r) => r[1]), Float64Array.from(TABLE_5_2, (_, k) => k % 2)],
};
const spec = (anchors: QcaSpec['anchors']): QcaSpec => ({
  outcome: 'other',
  conditions: ['income'],
  negate: false,
  calibration: {
    income: { method: 'direct', e: 2500, c: 5000, i: 20000 },
    other: { method: 'none' },
  },
  anchors,
  nCut: 1,
  inclCut: 0.8,
  priCut: 0,
  sortBy: 'OUT, incl',
  dirExp: ['-'],
});
const round2 = (x: number) => Math.round(x * 100) / 100;

it('the direct method with Ragin’s anchors (log odds ±3) reproduces Table 5.2’s memberships', async () => {
  const r = await qcaR(data, spec('ragin'));
  expect(r.anchors).toBe('ragin');
  const income = r.calibration.find((k) => k.variable === 'income')!;
  expect(income.method).toBe('direct');
  expect(income.scores).toHaveLength(24);
  TABLE_5_2.forEach(([country, gnp, book], k) => {
    // the printed products (column 4) are the log odds: 3/15,000 above the crossover, 3/2,500 below
    const logOdds = (gnp - 5000) * (gnp >= 5000 ? 3 / 15000 : 3 / 2500);
    near(`${country}: membership`, income.scores[k], 1 / (1 + Math.exp(-logOdds)), 1e-9);
    expect(round2(income.scores[k]), country).toBeCloseTo(book, 10);
  });
}, 600_000);

it('with QCA’s default anchors (0.95, 0.05) six countries differ by .01', async () => {
  const r = await qcaR(data, spec('qca'));
  expect(r.anchors).toBe('qca');
  const income = r.calibration.find((k) => k.variable === 'income')!;
  const off = TABLE_5_2.filter(([, , book], k) => round2(income.scores[k]) !== book).map(
    (x) => x[0],
  );
  expect(off).toEqual(['Israel', 'Spain', 'Greece', 'Portugal', 'Venezuela', 'Mauritius']);
}, 600_000);

const tt1 = (left: number[], welfare: number[], cut = 0.8) =>
  qcaR(
    {
      names: ['left', 'welfare'],
      cols: [Float64Array.from(left), Float64Array.from(welfare)],
    },
    {
      outcome: 'welfare',
      conditions: ['left'],
      negate: false,
      calibration: { left: { method: 'none' }, welfare: { method: 'none' } },
      anchors: 'qca',
      nCut: 1,
      inclCut: cut,
      priCut: 0,
      sortBy: 'OUT, incl',
      dirExp: ['-'],
    },
  );
const LEFT = [0.7, 0.1, 0.1, 0.3, 0.9, 0.7, 0.3, 0.3, 0.3, 0.1, 0.0, 0.9];
const WELFARE = [0.9, 0.9, 0.1, 0.3, 0.9, 0.7, 0.9, 0.7, 0.7, 0.1, 0.0, 1.0];

it('Table 3.1: the consistency of a fuzzy subset relation, 1.0 and, with one near miss, .98', async () => {
  const row = async (left: number[]) =>
    (await tt1(left, WELFARE)).truthTable.rows.find((x) => x.values[0] === 1)!;
  near('consistency (Table 3.1)', (await row(LEFT)).incl!, 4.7 / 4.7, 1e-9);
  near('consistency (first case at 1.0)', (await row([1, ...LEFT.slice(1)])).incl!, 4.9 / 5, 1e-9);
}, 600_000);

it('Tables 3.2 and 3.3: consistency and coverage of a crisp sufficient condition', async () => {
  // a: low/average education, not in poverty; b: high, not in poverty; c: low/average, in poverty; d: high, in poverty
  const crisp = (a: number, b: number, c: number, d: number) => {
    const high: number[] = [];
    const notPoor: number[] = [];
    const add = (n: number, h: number, y: number) => {
      for (let k = 0; k < n; k++) {
        high.push(h);
        notPoor.push(y);
      }
    };
    add(a, 0, 1);
    add(b, 1, 1);
    add(c, 0, 0);
    add(d, 1, 0);
    return tt1(high, notPoor, 0.9);
  };
  for (const [label, cells, incl, cov] of [
    ['Table 3.2', [3046, 1474, 625, 55], 0.964, 0.326],
    ['Table 3.3', [4373, 147, 675, 5], 0.967, 0.0325],
  ] as const) {
    const r = await crisp(cells[0], cells[1], cells[2], cells[3]);
    expect(r.n).toBe(5200);
    const sol = r.solutions.parsimonious!.models[0];
    expect(sol.terms.map((t) => t.term)).toEqual(['left']);
    near(`${label}: consistency`, sol.inclS, incl, 0.0005);
    near(`${label}: coverage`, sol.covS, cov, label === 'Table 3.3' ? 0.00005 : 0.0005);
  }
}, 600_000);

// Chapter 7: Table 7.1's fuzzy memberships of twelve countries (weak class voting W; affluent A, income inequality
// I, manufacturing M, strong unions U). Table 7.2: eight of the sixteen combinations have a case with membership
// above 0.5 (frequency threshold 1), the other eight are remainders. Table 7.3: their consistencies, 1.00 and 1.00
// for A·~I·~M·~U and A·I·~M·~U (outcome 1), .87, .84, .82, .79, .78 and .72 for the rest (outcome 0; Ragin cuts at
// the gap between .87 and 1.00). Pp. 135–136: with the remainders false, the complex solution A·~M·~U, consistency
// 1.0 and coverage 0.636; with fsQCA's simplifying assumptions, the parsimonious ~U, consistency 1.0, coverage 0.727.
const TABLE_7_1: [string, number, number, number, number, number][] = [
  // country, W, A, I, M, U
  ['Australia', 0.6, 0.8, 0.6, 0.4, 0.6],
  ['Belgium', 0.6, 0.6, 0.2, 0.2, 0.8],
  ['Denmark', 0.2, 0.6, 0.4, 0.2, 0.8],
  ['France', 0.8, 0.6, 0.8, 0.2, 0.2],
  ['Germany', 0.6, 0.6, 0.8, 0.4, 0.4],
  ['Ireland', 0.8, 0.2, 0.6, 0.8, 0.8],
  ['Italy', 0.6, 0.4, 0.8, 0.2, 0.6],
  ['Netherlands', 0.8, 0.6, 0.4, 0.2, 0.4],
  ['Norway', 0.2, 0.6, 0.4, 0.6, 0.8],
  ['Sweden', 0.0, 0.8, 0.4, 0.8, 1.0],
  ['United Kingdom', 0.4, 0.6, 0.6, 0.8, 0.6],
  ['United States', 1.0, 1.0, 0.8, 0.4, 0.2],
];
// Table 7.3 (A, I, M, U): consistency as printed and as the exact ratio sum min(X, W) / sum X of Table 7.1's
// memberships (a·I·M·U is 2.8 / 3.2 = .875 exactly, printed .87: rounded down from 0.8749999 in floating point),
// outcome; Table 7.2: cases with membership above 0.5
const TABLE_7_3: [string, number, number, '1' | '0', number][] = [
  ['1000', 1.0, 2.8 / 2.8, '1', 1],
  ['1100', 1.0, 4.0 / 4.0, '1', 3],
  ['0111', 0.87, 2.8 / 3.2, '0', 1],
  ['1101', 0.84, 3.2 / 3.8, '0', 1],
  ['0101', 0.82, 2.8 / 3.4, '0', 1],
  ['1001', 0.79, 3.0 / 3.8, '0', 2],
  ['1111', 0.78, 2.8 / 3.6, '0', 1],
  ['1011', 0.72, 2.6 / 3.6, '0', 2],
];

it('Chapter 7 (Tables 7.1–7.3): the truth table and the complex and parsimonious solutions for weak class voting', async () => {
  const names = ['W', 'A', 'I', 'M', 'U'];
  const data: Dataset = {
    names,
    cols: names.map((_, j) => Float64Array.from(TABLE_7_1, (r) => r[j + 1] as number)),
  };
  const r = await qcaR(data, {
    outcome: 'W',
    conditions: ['A', 'I', 'M', 'U'],
    negate: false,
    calibration: Object.fromEntries(names.map((v) => [v, { method: 'none' as const }])),
    anchors: 'qca',
    nCut: 1,
    // (any cut between .87 and 1.00 gives Table 7.3's outcomes; Ragin's own reading of the gap)
    inclCut: 0.9,
    priCut: 0,
    sortBy: 'OUT, incl',
    dirExp: ['-', '-', '-', '-'],
  });
  expect(r.warnings).toEqual([]);
  expect(r.truthTable.remainders).toBe(8);
  const rows = new Map(r.truthTable.rows.map((x) => [x.values.join(''), x]));
  expect(rows.size).toBe(8);
  for (const [code, printed, exact, out, n] of TABLE_7_3) {
    const row = rows.get(code)!;
    expect(row, `row ${code}`).toBeDefined();
    near(`row ${code}: consistency (exact ratio)`, row.incl!, exact, 1e-9);
    near(`row ${code}: consistency (Table 7.3, two decimals)`, row.incl!, printed, 0.005 + 1e-9);
    expect(row.out, `row ${code}: outcome`).toBe(out);
    expect(row.n, `row ${code}: cases above 0.5 (Table 7.2)`).toBe(n);
  }
  const complex = r.solutions.complex!;
  expect(complex.models.length).toBe(1);
  expect(complex.models[0].terms.map((t) => t.term).join(' + ')).toBe('A*~M*~U');
  near('complex solution: consistency', complex.models[0].inclS, 1.0, 5e-4);
  near('complex solution: coverage (Ragin .636)', complex.models[0].covS, 0.636, 5e-4);
  const parsimonious = r.solutions.parsimonious!;
  expect(parsimonious.models.length).toBe(1);
  expect(parsimonious.models[0].terms.map((t) => t.term).join(' + ')).toBe('~U');
  near('parsimonious solution: consistency', parsimonious.models[0].inclS, 1.0, 5e-4);
  near('parsimonious solution: coverage (Ragin .727)', parsimonious.models[0].covS, 0.727, 5e-4);
});

// Chapter 9, Table 9.2: Stokke's crisp truth table of successful shaming in international regimes (eight observed
// rows, 24 remainders; advice A, commitment C, shadow of the future S, inconvenience I, reverberation R; success Y).
// Pp. 167–170: the complex solution A·S·I·R + A·C·S·~I·~R + A·~C·~S·~I·~R, the parsimonious ~I + S·R and, with the
// easy counterfactuals only (A, C, S and R expected to promote success, I to hinder it), the intermediate A·S·R + A·~I.
const TABLE_9_2: number[][] = [
  // A, C, S, I, R, Y
  [1, 0, 1, 1, 1, 1],
  [1, 0, 0, 1, 0, 0],
  [1, 0, 0, 1, 1, 0],
  [0, 0, 0, 1, 0, 0],
  [1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 0, 0],
  [1, 1, 1, 0, 0, 1],
  [1, 0, 0, 0, 0, 1],
];

it('Chapter 9 (Table 9.2): the complex, parsimonious and intermediate solutions of successful shaming', async () => {
  const names = ['A', 'C', 'S', 'I', 'R', 'Y'];
  const data: Dataset = {
    names,
    cols: names.map((_, j) => Float64Array.from(TABLE_9_2, (r) => r[j])),
  };
  const r = await qcaR(data, {
    outcome: 'Y',
    conditions: ['A', 'C', 'S', 'I', 'R'],
    negate: false,
    calibration: Object.fromEntries(names.map((v) => [v, { method: 'none' as const }])),
    anchors: 'qca',
    nCut: 1,
    inclCut: 1,
    priCut: 0,
    sortBy: 'OUT, incl',
    dirExp: ['1', '1', '1', '0', '1'],
  });
  expect(r.warnings).toEqual([]);
  expect(r.truthTable.rows.length).toBe(8);
  expect(r.truthTable.remainders).toBe(24);
  const formula = (k: 'complex' | 'parsimonious' | 'intermediate') =>
    r.solutions[k]!.models.map((m) =>
      m.terms
        .map((t) => t.term)
        .sort()
        .join(' + '),
    );
  expect(formula('complex')).toEqual([
    ['A*C*S*~I*~R', 'A*S*I*R', 'A*~C*~S*~I*~R'].sort().join(' + '),
  ]);
  expect(formula('parsimonious')).toEqual([['S*R', '~I'].sort().join(' + ')]);
  expect(formula('intermediate')).toEqual([['A*S*R', 'A*~I'].sort().join(' + ')]);
});
