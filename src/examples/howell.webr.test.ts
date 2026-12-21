// Howell (2010), Fundamental Statistics for the Behavioral Sciences, 7th ed.: worked examples whose data the book
// prints. The paired t-test of ch. 13 (Everitt's family-therapy group, MASS's anorexia, Table 13.1 and the SPSS output
// of Figure 13.3), Wilcoxon's matched-pairs signed-ranks test of ch. 20 (Ramsey & Schafer's twins, Table 20.3) and the
// χ² goodness-of-fit test of ch. 19 (Table 19.1), and the one-way ANOVA of Table 16.6 with SPSS's t-tests and their
// mean-centred Levene test (p. 434). Run with npm run test:webr.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import type { EmmOptions } from '../rengine/emm';
import { anovaR, freqTestR, ttestR, type TTestInput } from '../rengine/tests';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const T: Omit<TTestInput, 'pairs'> = {
  type: 'paired',
  vars: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: true,
  alternative: 'two.sided',
  confidence: 0.95,
};

it('ch. 13: the paired t-test of weight before and after family therapy (Figure 13.3)', async () => {
  const before = [
    83.8, 83.3, 86.0, 82.5, 86.7, 79.6, 76.9, 94.2, 73.4, 80.5, 81.6, 82.1, 77.6, 83.5, 89.9, 86.0,
    87.3,
  ];
  const after = [
    95.2, 94.3, 91.5, 91.9, 100.3, 76.7, 76.8, 101.6, 94.9, 75.2, 77.8, 95.5, 90.7, 92.5, 93.8,
    91.7, 98.0,
  ];
  const data: Dataset = {
    names: ['BEFORE', 'AFTER'],
    cols: [Float64Array.from(before), Float64Array.from(after)],
  };
  const r = await ttestR(data, { ...T, pairs: [['BEFORE', 'AFTER']] });
  const row = r.rows[0];
  const t = row.student!;
  // SPSS: BEFORE − AFTER, mean −7.2647, t −4.185 on 16 df, p .001, 95% CI −10.9447 to −3.5847
  near('t', t.stat, -4.185, 0.0005 + 1e-9);
  same('df', t.df as number, 16);
  near('p (2-tailed)', t.p, 0.001, 0.0005 + 1e-9);
  near('mean difference', t.estimate!, -7.2647, 0.00005 + 1e-9);
  near('CI lower', t.ciLow!, -10.9447, 0.00005 + 1e-9);
  near('CI upper', t.ciHigh!, -3.5847, 0.00005 + 1e-9);
  // Paired Samples Statistics
  near('BEFORE mean', row.descriptives[0].mean, 83.2294, 0.00005 + 1e-9);
  near('BEFORE SD', row.descriptives[0].sd!, 5.01669, 0.000005 + 1e-9);
  near('BEFORE SE', row.descriptives[0].se!, 1.21673, 0.000005 + 1e-9);
  near('AFTER mean', row.descriptives[1].mean, 90.4941, 0.00005 + 1e-9);
  near('AFTER SD', row.descriptives[1].sd!, 8.47507, 0.000005 + 1e-9);
  near('AFTER SE', row.descriptives[1].se!, 2.05551, 0.000005 + 1e-9);
}, 300_000);

it('ch. 20: Wilcoxon’s matched-pairs signed-ranks test of the twins’ hippocampus volumes (Table 20.3)', async () => {
  const normal = [
    1.94, 1.44, 1.56, 1.58, 2.06, 1.66, 1.75, 1.77, 1.78, 1.92, 1.25, 1.93, 2.04, 1.62, 2.08,
  ];
  const schizophrenic = [
    1.27, 1.63, 1.47, 1.39, 1.93, 1.26, 1.71, 1.67, 1.28, 1.85, 1.02, 1.34, 2.02, 1.59, 1.97,
  ];
  const data: Dataset = {
    names: ['Normal', 'Schizophrenic'],
    cols: [Float64Array.from(normal), Float64Array.from(schizophrenic)],
  };
  const r = await ttestR(data, { ...T, pairs: [['Normal', 'Schizophrenic']] });
  const w = r.rows[0].rank!;
  // T+ = 111 (the sum of the positive ranks, R's V), T− = 9 = n(n + 1)/2 − T+; Howell's T is the smaller, 9, below
  // the two-tailed .05 critical value 25 (Table E.7)
  same('T+ (V)', w.stat, 111);
  same('T−', (15 * 16) / 2 - w.stat, 9);
  expect(w.p).toBeLessThan(0.05);
}, 300_000);

it('ch. 19: the χ² goodness-of-fit test of 123 and 157 against 140 each (Table 19.1)', async () => {
  const codes = [...Array<number>(123).fill(1), ...Array<number>(157).fill(2)];
  const data: Dataset = {
    names: ['choice'],
    cols: [Float64Array.from(codes)],
    categories: { choice: ['correct', 'incorrect'] },
  };
  const r = await freqTestR(data, {
    type: 'multinomial',
    variable: 'choice',
    testValue: 0.5,
    proportions: [],
    alternative: 'two.sided',
    confidence: 0.95,
  });
  const m = r.multinomial!;
  // Howell computes 4.129 (p. 506); the text a page later says 6.125, a slip
  near('χ²', m.stat, 4.129, 0.0005 + 1e-9);
  same('df', m.df as number, 1);
  near('expected, correct', m.expected[0], 140, 1e-9);
  near('expected, incorrect', m.expected[1], 140, 1e-9);
}, 300_000);

const EMM: EmmOptions = {
  terms: [],
  posthoc: [],
  adjust: ['none'],
  gamesHowell: false,
  simple: null,
  contrasts: [],
  plot: null,
  df: 'kenward-roger',
};

/** Columns of a one-way or two-way layout: the scores and each factor's codes (1, 2, ...). */
function layout(cells: { codes: number[]; scores: number[] }[], factors: string[]): Dataset {
  const y: number[] = [];
  const codes: number[][] = factors.map(() => []);
  for (const c of cells) {
    for (const v of c.scores) {
      y.push(v);
      c.codes.forEach((k, j) => codes[j].push(k));
    }
  }
  return {
    names: ['y', ...factors],
    cols: [Float64Array.from(y), ...codes.map((c) => Float64Array.from(c))],
  };
}

it('ch. 16: one-way ANOVA of the THC doses and the two planned t tests on MS error (Table 16.8)', async () => {
  const groups = [
    [30, 27, 52, 38, 20, 26, 8, 41, 49, 49],
    [60, 42, 48, 52, 28, 93, 32, 46, 63, 44],
    [71, 50, 38, 59, 65, 58, 74, 67, 61],
    [33, 78, 71, 58, 35, 35, 46, 32],
    [36, 27, 60, 51, 29, 34, 24, 17, 50, 53],
  ];
  const data: Dataset = {
    ...layout(
      groups.map((scores, i) => ({ codes: [i + 1], scores })),
      ['dose'],
    ),
    categories: { dose: ['Placebo', '0.1mg', '0.5mg', '1mg', '2mg'] },
  };
  const r = await anovaR(data, {
    dependent: 'y',
    factors: ['dose'],
    covariates: [],
    ssType: 'III',
    interactions: true,
    confidence: 0.95,
    emm: { ...EMM, posthoc: [['dose']] },
  });
  const g = r.table.find((x) => x.term === 'dose')!;
  near('SS groups', g.ss, 4193.41, 0.005 + 1e-9);
  same('df groups', g.df, 4);
  near('MS groups', g.ms, 1048.35, 0.005 + 1e-9);
  near('F', g.f, 4.36, 0.005 + 1e-9);
  near('SS error', r.residual.ss, 10094.5, 0.005 + 1e-9);
  same('df error', r.residual.df, 42);
  near('MS error', r.residual.ms, 240.35, 0.005 + 1e-9);
  const rows = r.emm!.posthoc[0].rows;
  const t = (a: string, b: string) => {
    const row = rows.find((x) => x.contrast === `${a} - ${b}` || x.contrast === `${b} - ${a}`)!;
    return Math.abs(row.t);
  };
  // (Howell's t on MS error; he then reads them on 17 and 18 df, the two groups' own, where MS error has 42)
  near('t, 0.5 mg vs placebo', t('0.5mg', 'Placebo'), 3.7, 0.005 + 1e-9);
  near('t, 0.5 mg vs 2 mg', t('0.5mg', '2mg'), 3.12, 0.005 + 1e-9);
}, 300_000);

it('ch. 17: the Eysenck factorial ANOVA and its simple effects (Tables 17.3 and 17.4)', async () => {
  const old = [
    [9, 8, 6, 8, 10, 4, 6, 5, 7, 7],
    [7, 9, 6, 6, 6, 11, 6, 3, 8, 7],
    [11, 13, 8, 6, 14, 11, 13, 13, 10, 11],
    [12, 11, 16, 11, 9, 23, 12, 10, 19, 11],
    [10, 19, 14, 5, 10, 11, 14, 15, 11, 11],
  ];
  const young = [
    [8, 6, 4, 6, 7, 6, 5, 7, 9, 7],
    [10, 7, 8, 10, 4, 7, 10, 6, 7, 7],
    [14, 11, 18, 14, 13, 22, 17, 16, 12, 11],
    [20, 16, 16, 15, 18, 16, 20, 22, 14, 19],
    [21, 19, 17, 15, 22, 16, 22, 22, 18, 21],
  ];
  const cells = [
    ...old.map((scores, j) => ({ codes: [1, j + 1], scores })),
    ...young.map((scores, j) => ({ codes: [2, j + 1], scores })),
  ];
  const data: Dataset = {
    ...layout(cells, ['Age', 'Condition']),
    categories: {
      Age: ['Old', 'Young'],
      Condition: ['Counting', 'Rhyming', 'Adjective', 'Imagery', 'Intentional'],
    },
  };
  const base = {
    dependent: 'y',
    factors: ['Age', 'Condition'],
    covariates: [],
    ssType: 'III' as const,
    interactions: true,
    confidence: 0.95,
  };
  const r1 = await anovaR(data, {
    ...base,
    emm: { ...EMM, simple: { factor: 'Condition', by: 'Age' } },
  });
  const row = (term: string) => r1.table.find((x) => x.term === term)!;
  near('SS Age', row('Age').ss, 240.25, 0.005 + 1e-9);
  near('F Age', row('Age').f, 29.94, 0.005 + 1e-9);
  near('SS Condition', row('Condition').ss, 1514.94, 0.005 + 1e-9);
  near('F Condition', row('Condition').f, 47.19, 0.005 + 1e-9);
  near('SS Age × Condition', row('Age × Condition').ss, 190.3, 0.005 + 1e-9);
  near('F Age × Condition', row('Age × Condition').f, 5.93, 0.005 + 1e-9);
  near('SS error', r1.residual.ss, 722.3, 0.005 + 1e-9);
  near('MS error', r1.residual.ms, 8.026, 0.0005 + 1e-9);
  const s1 = r1.emm!.simple!.rows;
  near('C at Old', s1.find((x) => x.level === 'Old')!.f, 10.95, 0.005 + 1e-9);
  near('C at Young', s1.find((x) => x.level === 'Young')!.f, 42.17, 0.005 + 1e-9);
  same('df error of the simple effects', s1[0].df2!, 90);
  const r2 = await anovaR(data, {
    ...base,
    emm: { ...EMM, simple: { factor: 'Age', by: 'Condition' } },
  });
  const s2 = r2.emm!.simple!.rows;
  const f = (level: string) => s2.find((x) => x.level === level)!.f;
  // (printed “< 1” for Counting and Rhyming: 1.25 / 8.026 and 2.45 / 8.026)
  expect(f('Counting')).toBeLessThan(1);
  expect(f('Rhyming')).toBeLessThan(1);
  near('A at Adjective', f('Adjective'), 9.0, 0.005 + 1e-9);
  near('A at Imagery', f('Imagery'), 10.99, 0.005 + 1e-9);
  near('A at Intentional', f('Intentional'), 33.2, 0.005 + 1e-9);
}, 300_000);

it('ch. 16: the maternal-adaptation ANOVA and SPSS’s t-tests with the mean-centred Levene test (Table 16.6)', async () => {
  // Table 16.6 (a): LBW-Experimental, LBW-Control and Full-Term mothers.
  const lbwExp = [
    24, 10, 16, 13, 11, 15, 29, 13, 12, 12, 19, 16, 14, 11, 12, 11, 11, 12, 12, 27, 22, 13, 13, 16,
    13, 13, 17, 13, 14,
  ];
  const lbwControl = [
    21, 17, 13, 19, 18, 25, 10, 18, 16, 24, 13, 18, 17, 21, 11, 25, 27, 16, 16, 29, 11, 26, 14, 21,
    19, 17, 13,
  ];
  const fullTerm = [
    12, 12, 12, 25, 17, 20, 14, 18, 14, 16, 18, 14, 13, 18, 12, 10, 15, 20, 13, 13, 12, 11, 15, 17,
    20, 13, 15, 23, 13, 11, 16, 10, 13, 20, 12, 11, 11,
  ];
  const all = layout(
    [lbwExp, lbwControl, fullTerm].map((scores, i) => ({ codes: [i + 1], scores })),
    ['group'],
  );
  const a = await anovaR(all, {
    dependent: 'y',
    factors: ['group'],
    covariates: [],
    ssType: 'I',
    interactions: false,
    confidence: 0.95,
  });
  // Table 16.6 (c)
  near('SS group', a.table[0].ss, 226.932, 0.0005 + 1e-9);
  near('SS error', a.residual.ss, 1845.993, 0.0005 + 1e-9);
  near('MS error', a.residual.ms, 20.511, 0.0005 + 1e-9);
  near('F', a.table[0].f, 5.53, 0.005 + 1e-9);
  // The SPSS t-tests of p. 434, each on two of the groups.
  const pair = (x: number[], y: number[]) =>
    layout(
      [x, y].map((scores, i) => ({ codes: [i + 1], scores })),
      ['group'],
    );
  const T2: TTestInput = {
    type: 'independent',
    vars: ['y'],
    pairs: [],
    group: 'group',
    testValue: 0,
    student: true,
    welch: true,
    rank: false,
    alternative: 'two.sided',
    confidence: 0.95,
    leveneCenter: 'mean',
  };
  const r12 = await ttestR(pair(lbwExp, lbwControl), T2);
  expect(r12.leveneCenter).toBe('mean');
  const x12 = r12.rows[0];
  near('1 vs 2: Levene F', x12.levene!.stat, 0.44, 0.0005 + 1e-9);
  near('1 vs 2: Levene p', x12.levene!.p, 0.51, 0.0005 + 1e-9);
  near('1 vs 2: t', x12.student!.stat, -2.518, 0.0005 + 1e-9);
  near('1 vs 2: p', x12.student!.p, 0.015, 0.0005 + 1e-9);
  near('1 vs 2: Welch t', x12.welch!.stat, -2.512, 0.0005 + 1e-9);
  near('1 vs 2: Welch df', x12.welch!.df as number, 53.005, 0.0005 + 1e-9);
  const r23 = await ttestR(pair(lbwControl, fullTerm), T2);
  const x23 = r23.rows[0];
  near('2 vs 3: Levene F', x23.levene!.stat, 2.885, 0.0005 + 1e-9);
  near('2 vs 3: Levene p', x23.levene!.p, 0.094, 0.0005 + 1e-9);
  near('2 vs 3: t', x23.student!.stat, 3.154, 0.0005 + 1e-9);
  near('2 vs 3: p', x23.student!.p, 0.002, 0.0005 + 1e-9);
  near('2 vs 3: Welch t', x23.welch!.stat, 2.997, 0.0005 + 1e-9);
  near('2 vs 3: Welch df', x23.welch!.df as number, 44.664, 0.0005 + 1e-9);
  // The default, median-centred (Brown–Forsythe), is not SPSS's test: F .940 where SPSS prints .440.
  const med = await ttestR(pair(lbwExp, lbwControl), { ...T2, leveneCenter: undefined });
  expect(med.leveneCenter).toBe('median');
  near('1 vs 2: median-centred Levene F', med.rows[0].levene!.stat, 0.9399, 0.00005 + 1e-9);
  // The ANOVA card's Levene test takes the same choice.
  const am = await anovaR(pair(lbwControl, fullTerm), {
    dependent: 'y',
    factors: ['group'],
    covariates: [],
    ssType: 'I',
    interactions: false,
    confidence: 0.95,
    leveneCenter: 'mean',
  });
  expect(am.leveneCenter).toBe('mean');
  near('ANOVA card: mean-centred Levene F', am.levene.stat, 2.885, 0.0005 + 1e-9);
}, 300_000);
