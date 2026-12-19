// The app against NIST's Statistical Reference Datasets (StRD): data and certified results computed by NIST in
// multiple precision, independent of any statistics package. The files are NIST's own, unchanged
// (src/engine/__fixtures__/nist, from https://www.itl.nist.gov/div898/strd/; US government work, public domain): the
// data and the certified values are read from them here.
// - Longley (linear least squares, higher difficulty: near-collinear predictors): the regression card's OLS
//   estimates, their standard errors (divisor N − p − 1), the residual standard deviation and R².
// - SiRstv (lower difficulty) and AtmWtAg (average difficulty: 7 constant leading digits): the ANOVA card's
//   between- and within-group sums of squares, mean squares, F, R² and residual standard deviation.
// - Michelso, Mavro, Lew, PiDigits and NumAcc4 (univariate summary statistics; NumAcc4: 1001 values near 10^7 whose
//   standard deviation is exactly 0.1, against cancellation): the Descriptives card's mean and standard deviation.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { regressionR } from './regression';
import { anovaR } from './tests';
import { exploreR } from './explore';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** A NIST StRD file: its lines, and the data rows its header places ("Data (lines a to b)"). */
function nist(name: string) {
  const lines = readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'nist', name),
    'utf8',
  ).split(/\r?\n/);
  // ("Data (lines 61 to 76)" in the regression and ANOVA files, "Data : lines 61 to 160" in the univariate ones)
  const [, from, to] = /Data\s*:?\s*\(?lines\s+(\d+)\s+to\s+(\d+)/.exec(lines.join('\n'))!;
  const rows = lines
    .slice(Number(from) - 1, Number(to))
    .map((l) => l.trim().split(/\s+/).map(Number));
  /** The numbers on the certified line that starts with `label`. */
  const certified = (label: string) => {
    // (the first such line that carries numbers: "Standard Deviation" also heads a column)
    const after = (l: string) =>
      l
        .slice(l.indexOf(label) + label.length)
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(Number);
    return lines
      .filter((l) => l.trim().startsWith(label))
      .map(after)
      .find((v) => v.length && v.every(Number.isFinite))!;
  };
  return { rows, certified, lines };
}

/** Within `digits` significant digits of the certified value. */
const rel = (v: number, digits: number) => Math.abs(v) * 10 ** -digits;

describe('NIST StRD Longley: linear least squares', () => {
  it('reproduces the certified estimates, standard errors, residual SD and R²', async () => {
    const { rows, certified } = nist('Longley.dat');
    const names = ['y', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6'];
    const data: Dataset = {
      names,
      cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])),
    };
    const r = await regressionR(data, {
      outcome: 'y',
      predictors: names.slice(1),
      categorical: [],
      interactions: [],
      family: 'gaussian',
      link: 'identity',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      confidence: 0.95,
    });
    for (let k = 0; k <= 6; k++) {
      const [est, se] = certified(`B${k}`);
      const c = r.coefficients.find((x) => x.term === (k === 0 ? '(Intercept)' : `x${k}`))!;
      near(`B${k}`, c.est, est, rel(est, 7));
      near(`SE of B${k}`, c.se, se, rel(se, 7));
    }
    const [sd] = certified('Standard Deviation');
    const [r2] = certified('R-Squared');
    near('residual standard deviation', r.fit.sigma!, sd, rel(sd, 7));
    near('R²', r.fit.r2!, r2, rel(r2, 7));
  }, 300_000);
});

describe.each([
  ['SiRstv.dat', 'Resistance'],
  ['AtmWtAg.dat', 'AgWt'],
])('NIST StRD %s: one-way analysis of variance', (file, outcome) => {
  it('reproduces the certified ANOVA table, R² and residual standard deviation', async () => {
    const { rows, certified } = nist(file);
    const groups = [...new Set(rows.map((r) => r[0]))];
    const data: Dataset = {
      names: ['Instrument', outcome],
      cols: [Float64Array.from(rows, (r) => r[0]), Float64Array.from(rows, (r) => r[1])],
      categories: { Instrument: groups.map(String) },
    };
    const r = await anovaR(data, {
      dependent: outcome,
      factors: ['Instrument'],
      covariates: [],
      ssType: 'I',
      interactions: false,
      confidence: 0.95,
    });
    const between = r.table.find((t) => t.term === 'Instrument')!;
    const within = r.residual;
    const [dfB, ssB, msB, f] = certified('Between Instrument');
    const [dfW, ssW, msW] = certified('Within Instrument');
    same('df between', between.df, dfB);
    same('df within', within.df, dfW);
    near('SS between', between.ss, ssB, rel(ssB, 7));
    near('MS between', between.ms, msB, rel(msB, 7));
    near('SS within', within.ss, ssW, rel(ssW, 7));
    near('MS within', within.ms, msW, rel(msW, 7));
    near('F', between.f, f, rel(f, 7));
    const [r2] = certified('Certified R-Squared');
    near('R² (η²)', between.eta2, r2, rel(r2, 7));
    const [sd] = certified('Standard Deviation');
    near('residual standard deviation', Math.sqrt(within.ms), sd, rel(sd, 7));
  }, 300_000);
});

describe.each(['Michelso.dat', 'Mavro.dat', 'Lew.dat', 'PiDigits.dat', 'NumAcc4.dat'])(
  'NIST StRD %s: univariate summary statistics',
  (file) => {
    it('reproduces the certified mean and standard deviation (divisor n − 1)', async () => {
      const { rows, lines } = nist(file);
      const data: Dataset = { names: ['y'], cols: [Float64Array.from(rows, (r) => r[0])] };
      const r = await exploreR(data, {
        vars: ['y'],
        frequencies: [],
        group: '',
        percentiles: [],
        quantileType: 7,
        normality: false,
        confidence: 0.95,
      });
      /** The certified number on the line that starts with `label` (the first number after the colon). */
      const value = (label: string) => {
        const l = lines.find((x) => x.trim().startsWith(label))!;
        return Number(/:\s*(-?[\d.]+(?:[eE][-+]?\d+)?)/.exec(l.slice(l.indexOf(label)))![1]);
      };
      const mean = value('Sample Mean');
      const sd = value('Sample Standard Deviation');
      const s = r.stats[0];
      same('n', s.n, rows.length);
      near('mean', s.mean!, mean, rel(mean, 12));
      // NumAcc4's values (10000000.2 etc.) are not exact in binary, so even exact arithmetic on the stored doubles
      // gives 0.100000000558793 (as R's sd() does): 8 correct digits is the most any double-precision program gets.
      const digits = file === 'NumAcc4.dat' ? 8 : 9;
      near('standard deviation', s.sd!, sd, rel(sd, digits));
    }, 300_000);
  },
);
