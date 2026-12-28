// Edwards, J. R. (1994). The study of congruence in organizational behavior research: Critique and a proposed
// alternative. Organizational Behavior and Human Decision Processes, 58(1), 51–100.
// https://dx.doi.org/10.1006/obhd.1994.1029
//
// Table 4, "Squared difference" block, MBA sample (N = 172): for each of five job attributes, satisfaction Z on the
// actual (X) and preferred (Y) amount (both scale-centred by the author), the full quadratic model's coefficients,
// its multiple R, the F test of the four constraints that reduce it to the squared-difference model
// (b1 = b2 = 0, b3 = b5, b3 + b4 + b5 = 0) and the F test of the higher-order (cubic) terms. SYSTAT.
//
// The data are the author's files posted with the paper (EDWARDS94.zip, archived by the Wayback Machine from his
// UNC page): MBA.SYS, the SYSTAT system file. Its text twin MBA.DAT differs in one value pair (case 34 of planning
// and coordinating: 3.5 and 1.5 for 30.5 and 10.5, a dropped leading digit); the system file reproduces the
// author's own SYSTAT output (MBADEMO.OUT) and Table 4. No licence, so the data stay in .cache.
//
// Every printed value matches but one: the higher-order F of exchanging information is printed 1.502; the data give
// 1.052 (two digits swapped, the other 49 values agree).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/edwards1994 (add PS_NATIVE_R=1 for desktop R).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { DATA_CACHE } from '../examples/testData';
import { near } from '../validation/record';
import { rsaR, type RsaInput, type RsaResult } from './rsa';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'edwards1994', 'mba.csv');

// Table 4, squared difference: b1 (X), b2 (Y), b3 (X²), b4 (XY), b5 (Y²), R, all constraints F, higher-order F
const TABLE4: Record<string, number[]> = {
  PC: [0.083, 0.259, -0.032, 0.043, -0.006, 0.651, 9.874, 2.313],
  DM: [0.709, 0.058, -0.036, 0.032, 0.004, 0.691, 27.609, 2.473],
  PP: [0.09, -0.095, -0.012, 0.042, -0.034, 0.251, 0.854, 1.406],
  EI: [0.194, 0.03, -0.028, 0.066, -0.047, 0.376, 3.662, 1.052],
  MR: [0.155, 0.139, -0.024, 0.036, 0.0, 0.635, 10.78, 0.746],
};
const TERMS = ['X', 'Y', 'X²', 'X × Y', 'Y²'];

const input = (p: string, estimation: RsaInput['estimation'] = 'OLS'): RsaInput => ({
  outcome: `${p}SAT`,
  x: `${p}ACT`,
  y: `${p}PRE`,
  controls: [],
  estimation,
  center: 'none',
  midpoint: 0,
  confidence: 0.95,
});
const test = (r: RsaResult, name: 'congruence' | 'higherOrder') => {
  const t = r.tests.find((x) => x.test === name);
  expect(t, name).toBeDefined();
  return t!;
};

describe.skipIf(!existsSync(FILE))(
  'Edwards (1994), Table 4: polynomial regression and the congruence constraints',
  () => {
    const data = () => parseCsv(readFileSync(FILE, 'utf8')).dataset;

    it('the card reproduces the squared-difference block for all five MBA attributes (OLS)', async () => {
      const d = data();
      expect(d.cols[0].length).toBe(172);
      for (const [p, book] of Object.entries(TABLE4)) {
        const r = await rsaR(d, input(p));
        expect(r.fit.n).toBe(172);
        TERMS.forEach((term, k) => {
          const name = term.replace('X', `${p}ACT`).replace('Y', `${p}PRE`);
          const row = r.coefficients.find((c) => c.term === name);
          expect(
            row,
            `${p}: ${name} in ${r.coefficients.map((c) => c.term).join(', ')}`,
          ).toBeDefined();
          near(`${p}: b${k + 1}`, row!.est, book[k], 0.0005);
        });
        near(`${p}: R`, Math.sqrt(r.fit.r2), book[5], 0.0005);
        const cong = test(r, 'congruence');
        expect(cong.kind).toBe('F');
        expect([cong.df1, cong.df2]).toEqual([4, 166]);
        near(`${p}: all constraints F`, cong.stat!, book[6], 0.0005);
        const higher = test(r, 'higherOrder');
        expect([higher.df1, higher.df2]).toEqual([4, 162]);
        near(`${p}: higher-order F`, higher.stat!, book[7], 0.0005);
      }
    }, 900_000);

    it('with ML and MLR the same two hypotheses are Wald χ² tests on 4 df', async () => {
      const d = data();
      const ml = await rsaR(d, input('PC', 'ML'));
      const mlr = await rsaR(d, input('PC', 'MLR'));
      for (const r of [ml, mlr]) {
        for (const name of ['congruence', 'higherOrder'] as const) {
          const t = test(r, name);
          expect(t.kind).toBe('chisq');
          expect(t.df1).toBe(4);
          expect(t.df2).toBeNull();
          expect(t.stat!).toBeGreaterThan(0);
        }
      }
      // the ML Wald statistic of linear constraints on OLS-equal estimates: 4 F × N / (N − 6) for the constraints
      near('ML Wald vs OLS F', test(ml, 'congruence').stat!, 4 * 9.874 * (172 / 166), 0.01);
      // MLR's robust covariance changes the statistic
      expect(
        Math.abs(test(mlr, 'congruence').stat! - test(ml, 'congruence').stat!),
      ).toBeGreaterThan(0.01);
    }, 900_000);
  },
);
