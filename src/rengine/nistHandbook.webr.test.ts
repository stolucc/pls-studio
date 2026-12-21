// Worked examples of the NIST/SEMATECH e-Handbook of Statistical Methods (public domain), recomputed from the
// handbook's own data files and compared with the numbers it prints:
// - 1.3.5.2 (ZARR13.DAT, heat flow meter): the one-sample t-test against 5 (T = 2611.284, 194 df) and the 95%
//   confidence interval for the mean (9.258242, 9.264679), printed to 7 significant digits.
// - 1.3.5.3 (AUTO83B.DAT, miles per gallon of 249 U.S. and 79 Japanese cars): the two-sample t-test with equal
//   variances (Student: T = -12.62059, 326 df, pooled SD 6.34260) and each sample's n, mean and SD.
// - 1.3.5.10 (GEAR.DAT, 10 batches of 10 gear diameters): Levene's test based on the median (Brown–Forsythe),
//   W = 1.705910 on 9 and 90 df, the test the ANOVA card reports; and 1.3.5.7, Bartlett's test on the same file,
//   T = 20.78580 on 9 df.
// https://www.itl.nist.gov/div898/handbook/eda/section3/eda352.htm, eda353.htm, eda357.htm and eda35a.htm

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { anovaR, ttestR, type TTestInput } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const DIR = join(__dirname, '../engine/__fixtures__/nist/handbook');

/** The numbers under the dashed line of a handbook data file, one array per line. */
function handbook(name: string): number[][] {
  const lines = readFileSync(join(DIR, name), 'utf8').split(/\r?\n/);
  const start = lines.findIndex((l) => /^-{5,}/.test(l.trim())) + 1;
  return lines
    .slice(start)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/\s+/).map(Number));
}

/** Agreement to the digits the handbook prints (half a unit in the last printed place). */
const printed = (decimals: number) => 0.5 * 10 ** -decimals;

const T: TTestInput = {
  type: 'one',
  vars: [],
  pairs: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: false,
  alternative: 'two.sided',
  confidence: 0.95,
};

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

describe('NIST e-Handbook 1.3.5.2: confidence limits for the mean and the one-sample t-test (ZARR13)', () => {
  it('reproduces T, its degrees of freedom and the 95% confidence interval', async () => {
    const y = handbook('ZARR13.DAT').map((r) => r[0]);
    same('n', y.length, 195);
    const data: Dataset = { names: ['flow'], cols: [Float64Array.from(y)] };
    const r = await ttestR(data, { ...T, vars: ['flow'], testValue: 5 });
    const t = r.rows[0].student!;
    // (the handbook prints 2611.284; R's t.test gives 2611.2857 on the same file, and so does the app: they agree to 6
    // significant digits, the 7th differs in the handbook's own printout, likely Dataplot's single precision)
    near('T', t.stat, 2611.284, 2611.284 * 1e-6);
    same('df', t.df as number, 194);
    // (the interval of the one-sample test is the interval of the mean, as the handbook says)
    near('lower limit', t.ciLow!, 9.258242, printed(6));
    near('upper limit', t.ciHigh!, 9.264679, printed(6));
    const d = r.rows[0].descriptives[0];
    // (one unit in the last place: the data's mean is 9.2614608, which the handbook prints truncated as 9.261460)
    near('mean', d.mean, 9.26146, 1e-6);
    near('SD', d.sd!, 0.022789, printed(6));
  }, 300_000);
});

describe('NIST e-Handbook 1.3.5.3: two-sample t-test for equal means (AUTO83B)', () => {
  it('reproduces T with equal variances, its degrees of freedom and each sample’s statistics', async () => {
    const rows = handbook('AUTO83B.DAT');
    // (column 1: U.S. cars, column 2: Japanese cars; -999 pads the shorter column)
    const us = rows.map((r) => r[0]).filter((v) => v !== -999);
    const japan = rows.map((r) => r[1]).filter((v) => v !== -999);
    same('n U.S.', us.length, 249);
    same('n Japan', japan.length, 79);
    const data: Dataset = {
      names: ['mpg', 'origin'],
      cols: [
        Float64Array.from([...us, ...japan]),
        Float64Array.from([...us.map(() => 1), ...japan.map(() => 2)]),
      ],
      categories: { origin: ['U.S.', 'Japan'] },
    };
    const r = await ttestR(data, { ...T, type: 'independent', vars: ['mpg'], group: 'origin' });
    const t = r.rows[0].student!;
    near('T', t.stat, -12.62059, printed(5));
    same('df', t.df as number, 326);
    const [a, b] = r.rows[0].descriptives;
    same('n 1', a.n, 249);
    near('mean 1', a.mean, 20.14458, printed(5));
    near('SD 1', a.sd!, 6.4147, printed(5));
    near('SE 1', a.se!, 0.40652, printed(5));
    same('n 2', b.n, 79);
    near('mean 2', b.mean, 30.48101, printed(5));
    near('SD 2', b.sd!, 6.10771, printed(5));
    near('SE 2', b.se!, 0.68717, printed(5));
    // (the pooled SD, from the two samples’ SDs: sp² = ((n1 − 1)s1² + (n2 − 1)s2²) / (n1 + n2 − 2))
    const sp = Math.sqrt((248 * a.sd! ** 2 + 78 * b.sd! ** 2) / 326);
    near('pooled SD', sp, 6.3426, printed(5));
  }, 300_000);
});

describe('NIST e-Handbook 1.3.5.10: Levene test for equality of variances (GEAR)', () => {
  it('reproduces the median-centred W and its degrees of freedom', async () => {
    const rows = handbook('GEAR.DAT');
    same('N', rows.length, 100);
    const data: Dataset = {
      names: ['diameter', 'batch'],
      cols: [Float64Array.from(rows, (r) => r[0]), Float64Array.from(rows, (r) => r[1])],
      categories: { batch: Array.from({ length: 10 }, (_, i) => String(i + 1)) },
    };
    const r = await anovaR(data, {
      dependent: 'diameter',
      factors: ['batch'],
      covariates: [],
      ssType: 'I',
      interactions: false,
      confidence: 0.95,
    });
    // (the handbook prints 1.705910; car::leveneTest gives 1.705918 on the same file, as the app does: they agree to
    // 5 significant digits, the handbook's Dataplot printout differs from the 6th, as with ZARR13's T)
    near('W', r.levene.stat, 1.70591, 1.70591 * 1e-5);
    same('df 1', r.levene.df1, 9);
    same('df 2', r.levene.df2, 90);
    // 1.3.5.7: Bartlett's test on the same file, T = 20.78580 on 9 df (R's bartlett.test gives 20.785873: they agree to
    // 6 significant digits, the handbook's 7th differs, as with W above)
    near('Bartlett T', r.bartlett!.stat, 20.7858, 20.7858 * 1e-5);
    same('Bartlett df', r.bartlett!.df as number, 9);
  }, 300_000);
});
