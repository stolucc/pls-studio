// Howell (2010), Fundamental Statistics for the Behavioral Sciences, 7th ed.: worked examples whose data the book
// prints. The paired t-test of ch. 13 (Everitt's family-therapy group, MASS's anorexia, Table 13.1 and the SPSS output
// of Figure 13.3), Wilcoxon's matched-pairs signed-ranks test of ch. 20 (Ramsey & Schafer's twins, Table 20.3) and the
// χ² goodness-of-fit test of ch. 19 (Table 19.1). Run with npm run test:webr.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { freqTestR, ttestR, type TTestInput } from '../rengine/tests';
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
