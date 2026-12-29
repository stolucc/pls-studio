// Dul (2027), Necessary Condition Analysis (NCA): Principles and Application, Chapman & Hall/CRC (online version
// 2.0.1; https://www.routledge.com/Necessary-Condition-Analysis-NCA-Principles-and-Application/Dul/p/book/9781032554471),
// chapter 9: the illustrative example, the NCA package's nca.example (28 countries: individualism and risk taking
// as conditions for innovation performance), analysed step by step with nca_analysis. The NCA card reproduces the
// printed results with its options: the C-LP ceiling, Japan (row 14) left out, the theoretical scope, and the
// bottleneck table in percentages of the range, actual values or percentiles, with chosen steps.
//
// The p-values are Monte Carlo (10,000 permutations): the book's come from NCA's parallel permutations after
// set.seed(123), the card's from its reproducible ones (permutation i after set.seed(i)), so they agree within the
// printed p-accuracy (.004 for the final model) or two standard errors of a proportion.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/dul2027 (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { ceilingFit } from '../analyses/nca';
import { near, same } from '../validation/record';
import { bottleneckText, ncaR, type NcaCondition, type NcaResult } from './nca';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const data = parseCsv(
  readFileSync(join(__dirname, '..', '..', 'public', 'examples', 'nca', 'nca_example.csv'), 'utf8'),
).dataset;
const X = 'Individualism';
const Y = 'Innovation performance';
// (row 14 is Japan, the outlier the book takes out)
const WITHOUT_JAPAN = { exclude: [14] };

/** The C-LP column of a bottleneck table as NCA prints it, with the cases in brackets for percentiles. */
const column = (r: NcaResult, k: NcaCondition) =>
  k.bottleneck.map((b) => {
    const text = bottleneckText(b.cLp, r.bottleneckX);
    const cases = r.bottleneckX === 'percentile' ? b.cases?.c_lp : undefined;
    return cases === undefined ? text : `${text} (${cases})`;
  });

/** |p − printed| within two standard errors of a proportion over R permutations (at least `floor`). */
const nearP = (label: string, p: number, printed: number, R: number, floor = 0) => {
  const tol = Math.max(floor, 2 * Math.sqrt((printed * (1 - printed)) / R) + 0.0005);
  near(label, p, printed, tol);
};

describe('Dul (2027), chapter 9: the illustrative example by the NCA card', () => {
  it('the final model: C-LP without Japan (section 9.10): scope, ceiling zone, line, effect size, p', async () => {
    const r = await ncaR(data, [X], Y, 10000, false, WITHOUT_JAPAN);
    same('warnings', r.warnings.join(' | '), '');
    same('rows left out', r.excluded!.join(), '14');
    const k = r.conditions[0];
    same('number of observations', k.n, 27);
    near('scope (area)', (k.scope[1] - k.scope[0]) * (k.scope[3] - k.scope[2]), 15563.6, 0.05);
    near('X min', k.scope[0], 18, 0);
    near('X max', k.scope[1], 91, 0);
    near('Y min', k.scope[2], 1.2, 1e-9);
    near('Y max', k.scope[3], 214.4, 1e-9);
    near('C-LP ceiling zone', k.cLp! * 15563.6, 5094.91, 0.0005);
    near('C-LP effect size', k.cLp!, 0.327, 0.0005);
    near('C-LP slope', k.lpSlope!, 2.907, 0.0005);
    near('C-LP intercept', k.lpIntercept!, -10.02, 0.0005);
    near('C-LP fit (%)', ceilingFit(k.cLp, k.ceFdh)!, 59.4, 0.05);
    // (printed p .034, p-accuracy .004)
    near('C-LP p', k.p!.c_lp!, 0.034, 0.004);
  }, 900_000);

  it('its bottleneck table (section 9.11) in percentages of the range, actual values and percentiles', async () => {
    const pr = await ncaR(data, [X], Y, 0, false, WITHOUT_JAPAN);
    same(
      'percentage of range (Y 0, 10, …, 100)',
      column(pr, pr.conditions[0]).join(' '),
      'NN NN 0.7 10.8 20.8 30.9 40.9 51.0 61.0 71.1 81.1',
    );
    const actual = await ncaR(data, [X], Y, 0, false, {
      ...WITHOUT_JAPAN,
      bottleneckX: 'actual',
      bottleneckY: 'actual',
    });
    same(
      'Y levels in actual values',
      actual.conditions[0].bottleneck.map((b) => b.y.toFixed(2)).join(' '),
      '1.20 22.52 43.84 65.16 86.48 107.80 129.12 150.44 171.76 193.08 214.40',
    );
    same(
      'X needed in actual values',
      column(actual, actual.conditions[0]).join(' '),
      'NN NN 18.530 25.865 33.200 40.534 47.869 55.204 62.539 69.874 77.209',
    );
    const tens = [1.2, ...Array.from({ length: 21 }, (_, i) => 10 * (i + 1)), 214.4];
    const steps = await ncaR(data, [X], Y, 0, false, {
      ...WITHOUT_JAPAN,
      bottleneckX: 'actual',
      bottleneckY: 'actual',
      steps: tens,
    });
    same(
      'X needed at Y = 1.2, 10, 20, …, 210, 214.4',
      column(steps, steps.conditions[0]).join(' '),
      'NN NN NN NN NN 20.649 24.089 27.530 30.970 34.411 37.851 41.291 44.732 48.172 51.612 55.053 58.493 ' +
        '61.933 65.374 68.814 72.255 75.695 77.209',
    );
    const pct = await ncaR(data, [X], Y, 0, false, {
      ...WITHOUT_JAPAN,
      bottleneckX: 'actual',
      bottleneckY: 'percentile',
      steps: [0, 90],
    });
    same(
      'X needed (actual) at Y percentiles 0 and 90',
      column(pct, pct.conditions[0]).join(' '),
      'NN 58.170',
    );
    const cases = await ncaR(data, [X], Y, 0, false, {
      ...WITHOUT_JAPAN,
      bottleneckX: 'percentile',
      bottleneckY: 'actual',
    });
    same(
      'X needed in percentiles (cases below it)',
      column(cases, cases.conditions[0]).join(' | '),
      'NN (0) | NN (0) | 3.7 (1) | 3.7 (1) | 11.1 (3) | 18.5 (5) | 18.5 (5) | 29.6 (8) | 37.0 (10) | 51.9 (14) | 74.1 (20)',
    );
  }, 900_000);

  it('two necessary conditions (section 9.11.3): effect sizes, p and their bottleneck table', async () => {
    const tens = [1.2, ...Array.from({ length: 21 }, (_, i) => 10 * (i + 1)), 214.4];
    const r = await ncaR(data, [X, 'Risk taking'], Y, 10000, false, {
      ...WITHOUT_JAPAN,
      bottleneckX: 'percentile',
      bottleneckY: 'actual',
      steps: tens,
    });
    const [ind, risk] = r.conditions;
    near('Individualism C-LP d (two decimals)', ind.cLp!, 0.33, 0.005);
    near('Risk taking C-LP d (two decimals)', risk.cLp!, 0.33, 0.005);
    nearP('Individualism C-LP p', ind.p!.c_lp!, 0.034, 10000);
    nearP('Risk taking C-LP p', risk.p!.c_lp!, 0.003, 10000);
    same(
      'Individualism (percentiles)',
      column(r, ind).join(' | '),
      'NN (0) | NN (0) | NN (0) | NN (0) | NN (0) | 3.7 (1) | 3.7 (1) | 7.4 (2) | 11.1 (3) | 11.1 (3) | 18.5 (5) | ' +
        '18.5 (5) | 18.5 (5) | 18.5 (5) | 22.2 (6) | 29.6 (8) | 33.3 (9) | 37.0 (10) | 40.7 (11) | 48.1 (13) | ' +
        '63.0 (17) | 70.4 (19) | 74.1 (20)',
    );
    same(
      'Risk taking (percentiles)',
      column(r, risk).join(' | '),
      'NN (0) | NN (0) | NN (0) | 3.7 (1) | 3.7 (1) | 7.4 (2) | 7.4 (2) | 7.4 (2) | 14.8 (4) | 14.8 (4) | 22.2 (6) | ' +
        '37.0 (10) | 37.0 (10) | 37.0 (10) | 44.4 (12) | 48.1 (13) | 51.9 (14) | 51.9 (14) | 59.3 (16) | 59.3 (16) | ' +
        '70.4 (19) | 81.5 (22) | 81.5 (22)',
    );
  }, 900_000);

  it('the robustness checks (section 9.12): theoretical scope, and Japan included again', async () => {
    const theo = await ncaR(data, [X], Y, 10000, false, {
      ...WITHOUT_JAPAN,
      scope: [6, 91, 0, 258],
    });
    expect(theo.theoretical).toBe(true);
    const t = theo.conditions[0];
    near('theoretical scope: C-LP d (two decimals)', t.cLp!, 0.49, 0.005);
    nearP('theoretical scope: C-LP p', t.p!.c_lp!, 0.031, 10000);
    // (the theoretical scope widens the empirical one: X from 6, Y from 0 to 258)
    same('theoretical scope', t.scope.join(), '6,91,0,258');
    same('empirical scope', t.empiricalScope!.join(), '18,91,1.2,214.4');

    const all = await ncaR(data, [X], Y, 10000);
    const a = all.conditions[0];
    same('all 28 countries', a.n, 28);
    near('with Japan: C-LP d (two decimals)', a.cLp!, 0.16, 0.005);
    nearP('with Japan: C-LP p', a.p!.c_lp!, 0.319, 10000);
    const top = await ncaR(data, [X], Y, 0, false, {
      bottleneckX: 'percentile',
      bottleneckY: 'percentile',
      steps: [85, 90, 95],
    });
    same(
      'with Japan: X needed (percentiles) at Y percentiles 85, 90, 95',
      column(top, top.conditions[0]).join(' | '),
      '3.6 (1) | 21.4 (6) | 32.1 (9)',
    );
  }, 900_000);
});
