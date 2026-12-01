// The RMSEA of a correct model with few df (engine/rmseaSmallDf.ts) against Kenny, Kaniskan & McCoach (2015),
// Sociological Methods & Research 44(3), Tables 1 and 2: the theoretical columns (Equation 2) to their three
// decimals, and their simulation (correct growth models, Mplus 5, 1,000 replications) re-run natively in lavaan
// (scripts/validation/kenny2015.R → __fixtures__/rmseaSmallDf), compared with their simulated rates within Monte
// Carlo error (two independent sets of 1,000 replications: SE of the difference up to about .022).

import { describe, expect, it } from 'vitest';
import { rmseaSmallDfAnalysis } from '../analyses/rmseaSmallDf';
import { CARD_RMSEA } from '../examples/cards/rmsea';
import { examplePanels, panelPreset } from '../examples/packages';
import { against, example, near, same } from '../validation/record';
import sim from './__fixtures__/rmseaSmallDf/kenny2015.json';
import { chisqAtRmsea, KENNY_DF, KENNY_N, pRmseaAbove } from './rmseaSmallDf';

// N, df, then theoretical and simulated P(RMSEA > c) for c = .10, .08, .05
const TABLES: [number, number, number, number, number, number, number, number][] = [
  [50, 1, 0.222, 0.238, 0.252, 0.264, 0.289, 0.293],
  [50, 2, 0.225, 0.216, 0.269, 0.268, 0.325, 0.326],
  [50, 3, 0.215, 0.233, 0.268, 0.275, 0.338, 0.354],
  [50, 5, 0.189, 0.203, 0.255, 0.281, 0.346, 0.372],
  [50, 10, 0.136, 0.179, 0.216, 0.274, 0.34, 0.408],
  [50, 20, 0.073, 0.121, 0.157, 0.226, 0.317, 0.411],
  [50, 50, 0.014, 0.041, 0.068, 0.164, 0.256, 0.443],
  [100, 1, 0.158, 0.161, 0.201, 0.204, 0.264, 0.261],
  [100, 2, 0.137, 0.146, 0.195, 0.205, 0.287, 0.305],
  [100, 3, 0.113, 0.128, 0.179, 0.188, 0.291, 0.308],
  [100, 5, 0.077, 0.091, 0.147, 0.172, 0.284, 0.305],
  [100, 10, 0.03, 0.037, 0.09, 0.11, 0.255, 0.3],
  [100, 20, 0.005, 0.009, 0.037, 0.056, 0.203, 0.227],
  [100, 50, 0.0, 0.0, 0.003, 0.005, 0.112, 0.161],
  [200, 1, 0.084, 0.07, 0.132, 0.117, 0.221, 0.2],
  [200, 2, 0.05, 0.056, 0.103, 0.104, 0.224, 0.234],
  [200, 3, 0.03, 0.039, 0.078, 0.091, 0.213, 0.211],
  [200, 5, 0.011, 0.012, 0.045, 0.046, 0.187, 0.187],
  [200, 10, 0.001, 0.002, 0.012, 0.017, 0.133, 0.152],
  [200, 20, 0.0, 0.0, 0.001, 0.001, 0.071, 0.091],
  [200, 50, 0.0, 0.0, 0.0, 0.0, 0.013, 0.021],
  [400, 1, 0.025, 0.025, 0.059, 0.054, 0.158, 0.154],
  [400, 2, 0.007, 0.006, 0.029, 0.027, 0.136, 0.141],
  [400, 3, 0.002, 0.002, 0.014, 0.013, 0.112, 0.127],
  [400, 5, 0.0, 0.0, 0.003, 0.003, 0.076, 0.069],
  [400, 10, 0.0, 0.0, 0.0, 0.0, 0.029, 0.039],
  [400, 20, 0.0, 0.0, 0.0, 0.0, 0.005, 0.004],
  [400, 50, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  [600, 1, 0.008, 0.006, 0.028, 0.028, 0.114, 0.108],
  [600, 2, 0.001, 0.0, 0.008, 0.009, 0.082, 0.089],
  [600, 3, 0.0, 0.0, 0.002, 0.004, 0.058, 0.055],
  [600, 5, 0.0, 0.0, 0.0, 0.0, 0.029, 0.025],
  [600, 10, 0.0, 0.0, 0.0, 0.0, 0.005, 0.012],
  [600, 20, 0.0, 0.0, 0.0, 0.0, 0.0, 0.001],
  [600, 50, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  [1000, 1, 0.001, 0.002, 0.007, 0.007, 0.061, 0.057],
  [1000, 2, 0.0, 0.0, 0.001, 0.0, 0.03, 0.032],
  [1000, 3, 0.0, 0.0, 0.0, 0.0, 0.015, 0.017],
  [1000, 5, 0.0, 0.0, 0.0, 0.0, 0.004, 0.003],
  [1000, 10, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  [1000, 20, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  [1000, 50, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
];
const CUT = [0.1, 0.08, 0.05];

describe('Kenny, Kaniskan & McCoach (2015): the theoretical rates (Equation 2)', () => {
  it('cover the paper’s design', () => {
    same(
      'design',
      TABLES.map((r) => `${r[0]}:${r[1]}`).join(' '),
      KENNY_N.flatMap((n) => KENNY_DF.map((d) => `${n}:${d}`)).join(' '),
    );
  });
  it('reproduce Tables 1 and 2 to their three decimals', () => {
    for (const [n, df, t10, , t08, , t05] of TABLES)
      [t10, t08, t05].forEach((t, k) =>
        near(
          `N = ${n}, df = ${df}: P(RMSEA > ${CUT[k]})`,
          pRmseaAbove(df, n, CUT[k]),
          t,
          0.0005 + 1e-9,
        ),
      );
  });
  it('place the cutoff where the RMSEA equals c (Jane Miller: χ²(1) = 2.70 at N = 150 is RMSEA .107)', () => {
    const rmsea = (x2: number, df: number, n: number) =>
      Math.sqrt(Math.max(x2 - df, 0) / (df * (n - 1)));
    near('RMSEA at χ²(1) = 2.70, N = 150', rmsea(2.7, 1, 150), 0.107, 0.0005);
    near('χ² at the cutoff, inverted', rmsea(chisqAtRmsea(3, 200, 0.08), 3, 200), 0.08, 1e-12);
    // dividing by N instead of N − 1 moves the threshold up a little
    expect(pRmseaAbove(1, 100, 0.1, 'n')).toBeLessThan(pRmseaAbove(1, 100, 0.1));
  });
});

describe('their simulation, re-run in lavaan (correct growth models, 1,000 replications a condition)', () => {
  it('has the design: every condition with its df', () => {
    same('conditions', sim.cells.length, 42);
    for (const c of sim.cells) expect(KENNY_DF).toContain(c.df);
  });
  it('improper solutions where the paper had them: 38.5% at N = 50, df = 1, few elsewhere', () => {
    const at = (n: number, df: number) => sim.cells.find((c) => c.n === n && c.df === df)!;
    near(
      'improper share, N = 50, df = 1',
      at(50, 1).improper,
      0.385,
      3.5 * Math.sqrt((2 * 0.385 * 0.615) / 1000),
    );
    const all = sim.cells.reduce((s, c) => s + c.improper, 0) / sim.cells.length;
    // the paper: 2.3% overall
    near('improper share overall', all, 0.023, 0.01);
  });
  it('rates within Monte Carlo error of the paper’s simulated ones', () => {
    for (const c of sim.cells) {
      const row = TABLES.find((r) => r[0] === c.n && r[1] === c.df)!;
      const paper = [row[3], row[5], row[7]];
      c.lavaan.forEach((v, k) => {
        const p = (v + paper[k]) / 2;
        // 3.5 SEs of the difference of two proportions of 1,000 (at least .01 for rounding)
        const tol = Math.max(0.01, 3.5 * Math.sqrt((2 * p * (1 - p)) / 1000));
        near(`N = ${c.n}, df = ${c.df}: simulated P(RMSEA > ${CUT[k]})`, v, paper[k], tol);
      });
    }
  });
});

// The home screen's example: its card run as the Run button runs it, against the paper's equation and tables.
it('kenny-rmsea-small-df: the card gives Equation 2’s rates for df = 1, N = 150, and Tables 1 and 2', async () => {
  const e = CARD_RMSEA[0];
  example(e.id, { title: e.title, method: 'CB-SEM', packages: [], definition: e });
  against({
    label: 'Kenny, Kaniskan & McCoach (2015), Equation 2 and Tables 1 and 2 (theoretical columns)',
    level: 'published',
  });
  const [p] = examplePanels(e);
  const ctx = {} as never;
  const o = rmseaSmallDfAnalysis.parseOptions({
    ...rmseaSmallDfAnalysis.defaults(ctx),
    ...panelPreset(p),
  })!;
  expect(rmseaSmallDfAnalysis.blocked(o, ctx)).toBeNull();
  const r = await rmseaSmallDfAnalysis.run(o, ctx, () => {});
  same('df, N', `${r.df}, ${r.n}`, '1, 150');
  // the description's "about 12%" and "about 25%"
  near('P(RMSEA > .10), df = 1, N = 150', r.rows[0].p, 0.12, 0.01);
  near('P(RMSEA > .05), df = 1, N = 150', r.rows[2].p, 0.25, 0.01);
  for (const g of r.grid) {
    const row = TABLES.find((t) => t[0] === g.n && t[1] === g.df)!;
    [row[2], row[4], row[6]].forEach((t, k) =>
      near(`grid: N = ${g.n}, df = ${g.df}, > ${CUT[k]}`, g.p[k], t, 0.0005 + 1e-9),
    );
  }
});
