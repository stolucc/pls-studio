// Bakk & Kuha (2018), "Two-step estimation of models between latent classes and external variables",
// Psychometrika 83(4): the latent class card's three-step analysis (R/items.R) checked on the designs of the paper's
// simulations (Latent GOLD 5.1): Table 1, a covariate of class membership (ML and BCH three-step), and Table 3, a
// distal outcome (BCH class means). The paper's evidence is a simulation; it has no worked example with public data
// whose three-step estimates it prints.
//
// Design (section 3): 3 classes, 6 binary items; the more likely response is 1 on all items in class 1, on items
// 1–3 in class 2 and on none in class 3, with probability .7, .8 or .9 (low, medium, high separation); a covariate Z
// uniform on 1–5; a multinomial logit of class on Z with class 1 the reference and slopes −1 (class 2) and 1 (class
// 3); intercepts giving equal class sizes on average. Table 1 prints the mean bias and RMSE of the slope of class 3
// (true value 1) over 500 samples for the naive, BCH and ML three-step estimators with modal assignment; samples in
// which a bias-adjusted method had inadmissible estimates (11 at low separation and n 500, 4 at n 1000) are left out.
// Table 3: the same measurement model, a distal outcome normal with variance 1 and class means −1, 1 and 0; the mean
// of class 2 (true value 1).
//
// Two layers of evidence:
// 1. the card itself on two replications of the design (data in __fixtures__/bakk-kuha2018, generated as in the
//    rerun): at medium separation both methods give the rerun's estimates; at low separation the ML logit has no
//    finite estimate (its likelihood keeps rising as a slope grows), and the card says so instead of returning one;
// 2. the 500-replication rerun of every cell with the card's own R (fixture __fixtures__/bakk-kuha2018-rerun.json):
//    mean bias within simulation error of Table 1 in every cell, RMSE at medium and high separation, and
//    inadmissible samples only at low separation; for Table 3, the BCH mean bias at medium and high separation and
//    the RMSE where the classes are found reliably. At low separation the card's BCH bias is larger than Table 3's
//    (−.47 against −.38 at n 500): poLCA started at the true values stops at a lower local maximum in 15% of the
//    samples, and with the highest class mean taken gives Table 3's −.38; the card finds the higher likelihood, so
//    those cells are not compared.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { cite, near } from '../validation/record';
import { lcaR, type LcaAuxMethod, type LcaResult } from './items';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const TABLE3_CITATION = {
  label:
    'Bakk, Z., & Kuha, J. (2018). Two-step estimation of models between latent classes and external variables. Psychometrika, 83(4), 871-892: Table 3 (the distal outcome simulation, BCH three-step)',
  url: 'https://dx.doi.org/10.1007/s11336-017-9592-7',
};

const TABLE1_CITATION = {
  label:
    'Bakk, Z., & Kuha, J. (2018). Two-step estimation of models between latent classes and external variables. Psychometrika, 83(4), 871-892: Table 1 (the covariate simulation, BCH and ML three-step)',
  url: 'https://dx.doi.org/10.1007/s11336-017-9592-7',
};

const DIR = join(__dirname, '..', 'engine', '__fixtures__');
const ITEMS = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
const replication = (file: string) =>
  parseCsv(readFileSync(join(DIR, 'bakk-kuha2018', file), 'utf8')).dataset;

const run = (file: string, method: LcaAuxMethod, seed: number) =>
  lcaR(replication(file), ITEMS, [3], 10, seed, {
    aux: { distal: [], covariates: ['Z'], method, classes: 3, reference: 1 },
  });

/**
 * The true class of each fitted class (fitted classes are numbered by size): the one whose item profile — the mean
 * probability of a 1 on items 1–3 and on items 4–6 — is nearest, over the six ways of matching three classes.
 */
function trueClasses(r: LcaResult, g: number): number[] {
  const truth = [
    [g, g],
    [g, 1 - g],
    [1 - g, 1 - g],
  ];
  const probOne = (item: number, c: number) => {
    const p = r.models[0].probs[item];
    return p.byClass[c][p.categories.indexOf('1')];
  };
  const profile = [0, 1, 2].map((c) => [
    (probOne(0, c) + probOne(1, c) + probOne(2, c)) / 3,
    (probOne(3, c) + probOne(4, c) + probOne(5, c)) / 3,
  ]);
  const perms = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  const cost = (pm: number[]) =>
    pm.reduce(
      (s, t, c) => s + (profile[c][0] - truth[t][0]) ** 2 + (profile[c][1] - truth[t][1]) ** 2,
      0,
    );
  const best = perms.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return best.map((t) => t + 1);
}

/** The slope of Z for true class 3 against true class 1, from the card's logit (reference: fitted class 1). */
function slope31(r: LcaResult, g: number): number {
  const cv = r.aux!.covariates!;
  const at = cv.terms.indexOf('Z');
  const b = [0, 0, 0];
  for (const k of cv.coefs) b[k.class - 1] = k.est[at];
  const truth = trueClasses(r, g);
  return b[truth.indexOf(3)] - b[truth.indexOf(1)];
}

describe('Bakk & Kuha (2018): the card’s three-step covariate logit on replications of Table 1’s design', () => {
  beforeEach(() => cite(TABLE1_CITATION));

  // The rerun's estimates (desktop R) of these replications; the card fits the same classes from the same seed.
  const TOL = 1e-6;

  it('medium separation, n 500, replication 1: ML and BCH slopes equal the rerun’s', async () => {
    const ml = await run('medium-500-rep1.csv', 'ml', 1);
    expect(ml.aux!.n).toBe(500);
    near('ML slope, class 3 vs class 1', slope31(ml, 0.8), 0.660659819576557, TOL);
    const bch = await run('medium-500-rep1.csv', 'bch', 1);
    near('BCH slope, class 3 vs class 1', slope31(bch, 0.8), 0.624609568600218, TOL);
  }, 600_000);

  it('low separation, n 500, replication 7: no finite ML estimate, and the card says so; BCH is finite', async () => {
    await expect(run('low-500-rep7.csv', 'ml', 7)).rejects.toThrow(
      /multinomial logit has no finite estimate/,
    );
    const bch = await run('low-500-rep7.csv', 'bch', 7);
    near('BCH slope, class 3 vs class 1', slope31(bch, 0.7), 0.676809123213359, TOL);
  }, 600_000);
});

const rerun = JSON.parse(readFileSync(join(DIR, 'bakk-kuha2018-rerun.json'), 'utf8'));
type Stat = { bias: number; rmse: number };
type Cell = {
  separation: number;
  n: number;
  replications: number;
  inadmissible: number;
  ml: Stat;
  bch: Stat;
};

// Table 1 of the paper: mean bias and RMSE of the class-3 slope (true value 1), 3-step BCH and ML columns.
const TABLE1: Record<string, { bch: Stat; ml: Stat }> = {
  'low/500': { bch: { bias: -0.25, rmse: 0.48 }, ml: { bias: -0.27, rmse: 0.42 } },
  'low/1000': { bch: { bias: -0.16, rmse: 0.45 }, ml: { bias: -0.2, rmse: 0.35 } },
  'low/2000': { bch: { bias: -0.11, rmse: 0.36 }, ml: { bias: -0.12, rmse: 0.24 } },
  'medium/500': { bch: { bias: -0.03, rmse: 0.3 }, ml: { bias: -0.06, rmse: 0.22 } },
  'medium/1000': { bch: { bias: 0.02, rmse: 0.24 }, ml: { bias: -0.02, rmse: 0.14 } },
  'medium/2000': { bch: { bias: 0.01, rmse: 0.15 }, ml: { bias: -0.01, rmse: 0.1 } },
  'high/500': { bch: { bias: 0.02, rmse: 0.16 }, ml: { bias: 0.01, rmse: 0.14 } },
  'high/1000': { bch: { bias: 0.01, rmse: 0.1 }, ml: { bias: 0.01, rmse: 0.1 } },
  'high/2000': { bch: { bias: 0.01, rmse: 0.07 }, ml: { bias: 0.0, rmse: 0.07 } },
};

describe('Bakk & Kuha (2018): the 500-replication rerun of Table 1 with the card’s steps', () => {
  beforeEach(() => cite(TABLE1_CITATION));

  const cells = Object.entries(rerun.cells as Record<string, Cell>);

  it('every cell has 500 replications; inadmissible ones only at low separation, as in the paper', () => {
    expect(cells.map(([k]) => k).sort()).toEqual(Object.keys(TABLE1).sort());
    for (const [key, c] of cells) {
      expect(c.replications, key).toBe(500);
      if (c.separation > 0.7) expect(c.inadmissible, key).toBe(0);
    }
    expect(rerun.cells['low/500'].inadmissible).toBeGreaterThan(
      rerun.cells['low/1000'].inadmissible,
    );
  });

  // Simulation error of a mean bias over 500 samples: RMSE / √500, so three standard errors are 3 · RMSE / √500
  // (about .06 at low separation, .01–.04 above); at least .03, plus half a unit of the printed two decimals.
  it('the mean bias of BCH and ML is within simulation error of Table 1 in every cell', () => {
    for (const [key, c] of cells)
      for (const m of ['bch', 'ml'] as const) {
        const tol = Math.max(0.03, (3 * TABLE1[key][m].rmse) / Math.sqrt(500)) + 0.005;
        near(`${key} ${m.toUpperCase()}: mean bias`, c[m].bias, TABLE1[key][m].bias, tol);
      }
  });

  // At low separation the RMSE hangs on a few near-inadmissible samples (an ML slope of 12.5 in one at n 1000),
  // which the paper's rule and Latent GOLD's may treat differently; it is compared at medium and high separation,
  // within 15% (the simulation error of an RMSE over 500 samples with heavy-tailed estimates).
  it('the RMSE of BCH and ML at medium and high separation is that of Table 1 within 15%', () => {
    for (const [key, c] of cells) {
      if (c.separation === 0.7) continue;
      for (const m of ['bch', 'ml'] as const)
        near(
          `${key} ${m.toUpperCase()}: RMSE`,
          c[m].rmse,
          TABLE1[key][m].rmse,
          0.15 * TABLE1[key][m].rmse + 0.005,
        );
    }
  });
});

// Table 3 of the paper: mean bias and RMSE of class 2's mean (true value 1), 3-step BCH column.
const TABLE3: Record<string, Stat> = {
  'low/500': { bias: -0.38, rmse: 0.5 },
  'low/1000': { bias: -0.22, rmse: 0.37 },
  'low/2000': { bias: -0.12, rmse: 0.27 },
  'medium/500': { bias: -0.03, rmse: 0.16 },
  'medium/1000': { bias: 0.01, rmse: 0.12 },
  'medium/2000': { bias: 0.0, rmse: 0.09 },
  'high/500': { bias: 0.0, rmse: 0.09 },
  'high/1000': { bias: 0.01, rmse: 0.07 },
  'high/2000': { bias: 0.0, rmse: 0.05 },
};

describe('Bakk & Kuha (2018): the card’s BCH distal means on Table 3’s design', () => {
  beforeEach(() => cite(TABLE3_CITATION));

  type DistalCell = {
    separation: number;
    n: number;
    replications: number;
    inadmissible: number;
    bch: Stat;
  };
  const cells = Object.entries(rerun.distal as Record<string, DistalCell>);

  it('medium separation, n 500, replication 1: the card’s BCH mean of class 2 equals the rerun’s', async () => {
    const r = await lcaR(replication('distal-medium-500-rep1.csv'), ITEMS, [3], 10, 1, {
      aux: { distal: ['Zo'], covariates: [], method: 'bch', classes: 3 },
    });
    const truth = trueClasses(r, 0.8);
    near('BCH mean of class 2', r.aux!.distal![0].means[truth.indexOf(2)], 0.911728328066549, 1e-6);
  }, 600_000);

  it('every cell of the rerun has 500 admissible replications', () => {
    expect(cells.map(([k]) => k).sort()).toEqual(Object.keys(TABLE3).sort());
    for (const [key, c] of cells) {
      expect(c.replications, key).toBe(500);
      expect(c.inadmissible, key).toBe(0);
    }
  });

  // The same simulation-error allowance as for Table 1.
  it('the BCH mean bias at medium and high separation is within simulation error of Table 3', () => {
    for (const [key, c] of cells) {
      if (c.separation === 0.7) continue;
      const tol = Math.max(0.03, (3 * TABLE3[key].rmse) / Math.sqrt(500)) + 0.005;
      near(`${key} BCH: mean bias`, c.bch.bias, TABLE3[key].bias, tol);
    }
  });

  // medium/500 (RMSE .20 against .16) has the low-separation cells' local maxima in a few samples; it is left out.
  it('the BCH RMSE at high separation and medium separation from n 1000 is that of Table 3 within 15%', () => {
    for (const [key, c] of cells) {
      if (c.separation === 0.7 || key === 'medium/500') continue;
      near(`${key} BCH: RMSE`, c.bch.rmse, TABLE3[key].rmse, 0.15 * TABLE3[key].rmse + 0.005);
    }
  });

  it('at low separation the card’s bias is larger than Table 3’s, as the local maxima explain', () => {
    for (const key of ['low/500', 'low/1000', 'low/2000'])
      expect(rerun.distal[key].bch.bias, key).toBeLessThan(TABLE3[key].bias);
  });
});
