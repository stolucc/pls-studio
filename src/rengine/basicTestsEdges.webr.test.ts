// Boundary cases of the basic tests (R/tests.R, R/nonparametric.R): small data on which a test cannot run as usual
// (a group with one case, a variable without a second group, a category lost to missing values, no discordant
// pair), each against base R on the same data. The reference values come from these base R calls in desktop R:
//   anova(lm(y ~ factor(g))), kruskal.test(y ~ factor(g)), t.test(..., var.equal = TRUE),
//   chisq.test(table(rows, columns), correct = FALSE) on the complete cases, Dunn's z from the mean ranks,
//   anova(lm(y ~ x + factor(a))) (type I, the covariate first).
// Run with npm run test:webr (natively: WEBR_TESTS=1 PS_NATIVE_R=1).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { anovaR, contingencyR, rmAnovaR, ttestR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** A dataset of named columns (NaN: missing). */
const frame = (cols: Record<string, number[]>): Dataset => ({
  names: Object.keys(cols),
  cols: Object.values(cols).map((c) => Float64Array.from(c)),
});
const close = (what: string, a: number | null | undefined, b: number) =>
  near(what, a ?? NaN, b, 1e-8 * Math.max(1, Math.abs(b)));

describe('one-way ANOVA with a group of one case', () => {
  const data = frame({
    y: [
      0.409, 1.027, -0.517, -0.363, 2.178, 0.066, 2.324, 1.625, 1.954, 0.996, 1.172, 1.652, 0.462,
      1.744, 0.85, 2.012, 2.777,
    ],
    g: [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3],
  });
  it('keeps the ANOVA table and Kruskal–Wallis, and says why Welch’s ANOVA is not given', async () => {
    const r = await anovaR(data, {
      dependent: 'y',
      factors: ['g'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    close('F (anova(lm))', r.table[0].f, 2.3599908157353124);
    close('p (anova(lm))', r.table[0].p, 0.13084535864230853);
    close('Kruskal–Wallis p', r.kruskal!.p, 0.17721490030208781);
    expect(r.welch).toBeNull();
    expect(r.welchUnavailable).toBe(
      "Welch's ANOVA needs at least two cases in every group (fewer in: 3).",
    );
  }, 600_000);
});

describe('Dunn’s test after Kruskal–Wallis with a group whose values are all missing', () => {
  it('compares the groups that have cases (no comparison with the empty one)', async () => {
    const data = frame({
      y: [0.485, -0.186, 1.546, -0.611, -0.348, -1.637, 0.02, 0.892, -0.873, 0.89, NaN, NaN],
      g: [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3],
    });
    const r = await anovaR(data, {
      dependent: 'y',
      factors: ['g'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    expect(r.dunn).toHaveLength(1);
    expect(r.dunn![0].comparison).toBe('1 - 2');
    close('Dunn z', r.dunn![0].z, 0.31333978072025592);
    close('Dunn p', r.dunn![0].p, 0.75402253006207487);
  }, 600_000);
});

describe('t-tests of several variables, one of which cannot be tested', () => {
  it('tests the others and reports R’s reason for that one', async () => {
    const data = frame({
      a: [
        0.888, -0.592, -0.656, -0.683, -0.016, -0.443, 0.353, 0.073, 0.007, -0.188, -0.766, -0.221,
      ],
      b: [-0.984, -1.104, -0.938, 0.679, -1.577, -0.87, NaN, NaN, NaN, NaN, NaN, NaN],
      g: [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2],
    });
    const r = await ttestR(data, {
      type: 'independent',
      vars: ['a', 'b'],
      pairs: [],
      group: 'g',
      testValue: 0,
      student: true,
      welch: true,
      rank: false,
      alternative: 'two.sided',
      confidence: 0.95,
      effectSizes: true,
    });
    const [a, b] = r.rows;
    expect(a.error ?? null).toBeNull();
    close('Student t (t.test)', a.student!.stat, -0.43314825065960633);
    close('Student p (t.test)', a.student!.p, 0.67410085443260148);
    expect(b.error).toBe("not enough 'y' observations");
    expect(b.student).toBeNull();
  }, 600_000);
  it('a constant variable in a one-sample test', async () => {
    const data = frame({ a: [1, 2, 4, 3, 5], c: [3, 3, 3, 3, 3] });
    const r = await ttestR(data, {
      type: 'one',
      vars: ['a', 'c'],
      pairs: [],
      group: '',
      testValue: 0,
      student: true,
      welch: false,
      rank: false,
      alternative: 'two.sided',
      confidence: 0.95,
    });
    expect(r.rows[0].student!.df).toBe(4);
    expect(r.rows[1].error).toBe('data are essentially constant');
  }, 600_000);
});

describe('contingency tables', () => {
  it('leave out a category whose cases all miss the other variable', async () => {
    const data = frame({
      r: [1, 1, 1, 2, 2, 2, 1, 2, 2, 1, 3, 3, 1, 2],
      c: [1, 1, 2, 2, 2, 1, 1, 2, 2, 1, NaN, NaN, 2, 2],
    });
    const r = await contingencyR(data, { rows: 'r', columns: 'c', counts: '', confidence: 0.95 });
    expect(r.rowLevels).toEqual(['1', '2']);
    close('χ² (chisq.test)', r.chisq!.stat, 3.0857142857142859);
    close('p (chisq.test)', r.chisq!.p, 0.078982579263783034);
    expect(r.likelihoodRatio.df).toBe(1);
  }, 600_000);
  it('refuse a table with a single row instead of testing goodness of fit', async () => {
    const data = frame({ r: [1, 1, 1, 1, 1, 1], c: [1, 2, 1, 2, 1, 2] });
    await expect(
      contingencyR(data, { rows: 'r', columns: 'c', counts: '', confidence: 0.95 }),
    ).rejects.toThrow('The table needs at least two rows and two columns with counts.');
  }, 600_000);
  it('McNemar’s tests of a paired table without discordant pairs: statistic 0, p = 1', async () => {
    const data = frame({ a: [1, 1, 2, 2, 1, 2, 1, 2], b: [1, 1, 2, 2, 1, 2, 1, 2] });
    const r = await contingencyR(data, {
      rows: 'a',
      columns: 'b',
      counts: '',
      confidence: 0.95,
      paired: true,
    });
    const p = r.paired!;
    expect([p.mcnemar!.stat, p.mcnemar!.p]).toEqual([0, 1]);
    expect([p.mcnemarCorrected!.stat, p.mcnemarCorrected!.p]).toEqual([0, 1]);
    expect([p.exact!.p, p.exact!.b, p.exact!.c]).toEqual([1, 0, 0]);
  }, 600_000);
});

describe('ANCOVA with type I sums of squares', () => {
  it('enters the covariate first, so that the factor is tested adjusted for it', async () => {
    const data = frame({
      y: [
        0.192, 3.688, 0.128, 2.746, 0.661, 2.675, 1.963, 2.112, 1.783, 2.714, 1.918, 0.232, 2.391,
        3.253, 3.136, 1.452, 2.326, 0.283, 3.961, 2.815, 3.319, -0.052, -0.592, -0.485, 0.433,
        2.881, 3.088, 1.42, 3.565, 0.75, 4.449, -0.676, 3.541, 1.37, 3.336, 3.283, 0.005, 1.733,
        3.141, 2.212,
      ],
      a: [
        1, 3, 1, 2, 1, 3, 3, 2, 2, 3, 3, 1, 1, 1, 2, 2, 2, 2, 3, 1, 3, 1, 1, 1, 1, 2, 1, 1, 2, 2, 2,
        1, 3, 1, 3, 2, 2, 2, 2, 3,
      ],
      x: [
        0.133, 0.804, -0.057, 0.504, 1.086, -0.691, -1.285, 0.047, -0.236, -0.543, -0.433, -0.649,
        0.727, 1.152, 0.992, -0.43, 1.238, -0.279, 1.758, 0.561, -0.453, -0.832, -1.167, -1.066,
        -1.564, 1.157, 0.832, -0.227, 0.266, -0.377, 2.441, -0.795, -0.055, 0.25, 0.618, -0.173,
        -2.224, -1.264, 0.359, -0.011,
      ],
    });
    const r = await anovaR(data, {
      dependent: 'y',
      factors: ['a'],
      covariates: ['x'],
      ssType: 'I',
      interactions: true,
      confidence: 0.95,
    });
    expect(r.table.map((t) => t.term)).toEqual(['x', 'a']);
    close('SS of x (first)', r.table[0].ss, 33.49109028199161);
    close('SS of a, adjusted for x', r.table[1].ss, 22.793886198976775);
    close('F of a', r.table[1].f, 17.926206936253969);
  }, 600_000);
});

describe('repeated-measures ANOVA, one within factor', () => {
  it('refuses subject or y as the factor’s name with a clear message', async () => {
    const data = frame({ a: [1, 2, 3, 4, 5], b: [2, 3, 5, 5, 7], c: [3, 5, 6, 7, 9] });
    for (const factorName of ['y', 'subject']) {
      await expect(
        rmAnovaR(data, { levels: ['a', 'b', 'c'], factorName, between: '' }),
      ).rejects.toThrow('and not subject or y');
    }
  }, 600_000);
});
