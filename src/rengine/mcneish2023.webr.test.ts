// McNeish (2023), "Dynamic fit index cutoffs for categorical factor analysis with Likert-type, ordinal, or binary
// responses", American Psychologist 78(9): catOne (dynamic) checked on the design of the paper's simulation, Table 1.
// The paper has no worked example; Table 1 is the share of 200 replications per cell in which a one-factor model,
// fitted by WLSMV to 8 ordinal items generated from two factors, is classified as misfitting by its DFI cutoffs.
//
// Three skewed cells (the paper does not print the response proportions of its balanced cells):
//   A: 5 categories, loading .90, N = 1000; B: 3 categories, loading .90, N = 400; C: 3 categories, loading .60, N = 400.
// Population: items x1–x6 load on F1 at the cell's loading, x7 and x8 on F2 at .60, F1–F2 correlation .50; the
// skewed items are cut at 10/20/70 (3 categories) or 10/10/10/20/50 (5).
//
// Three layers of evidence:
// 1. the card itself (catOne, the McNeish & Wolf rule) on one replication of each cell generated here: its Level 1
//    cutoffs fall inside the range of the paper's own per-replication cutoffs (OSF), and in cell C there is none, as
//    Table 1 prints;
// 2. the 200-replication rerun of each cell with the card's steps (fixture __fixtures__/mcneish2023-rerun.json):
//    mean cutoffs equal the OSF means, the availability pattern is the paper's under the McNeish & Wolf rule and not
//    under dynamic 1.1's own rule;
// 3. when the paper's per-replication results are in the test cache (.cache/mcneish2023, from https://osf.io/2t4zh/,
//    licence not stated, so not in the repository): they give Table 1, with the Hu–Bentler CFI criterion at .96, not
//    the .95 the text names, and with the SRMR and CFI cutoff columns swapped.
// Run with npm run test:webr.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cholesky, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import { qnorm } from '../engine/stats';
import type { Dataset, ModelSpec } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { cite, near } from '../validation/record';
import type { CbCall } from './cbExtras';
import { dfiR, type DfiArgs, type DfiResult } from './dfi';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Ix = 'srmr' | 'rmsea' | 'cfi';
const INDICES: Ix[] = ['srmr', 'rmsea', 'cfi'];
type CellKey = 'A' | 'B' | 'C';

interface Cell {
  /** The OSF file of the cell. */
  osf: string;
  categories: 3 | 5;
  loading: number;
  n: number;
}
const CELLS: Record<CellKey, Cell> = {
  A: { osf: 'Skewed5CatL90N1000', categories: 5, loading: 0.9, n: 1000 },
  B: { osf: 'Skewed3CatL90N400', categories: 3, loading: 0.9, n: 400 },
  C: { osf: 'Skewed3CatL60N400', categories: 3, loading: 0.6, n: 400 },
};
const PROPORTIONS: Record<3 | 5, number[]> = {
  3: [0.1, 0.2, 0.7],
  5: [0.1, 0.1, 0.1, 0.2, 0.5],
};
const ITEMS = Array.from({ length: 8 }, (_, i) => `x${i + 1}`);

/** The OSF results per cell (200 replications): range and mean of the Level 1 cutoffs, the share that has one. */
const OSF: Record<
  'A' | 'B',
  Record<Ix, { min: number; max: number; mean: number; available: number }>
> = {
  A: {
    srmr: { min: 0.034, max: 0.038, mean: 0.0361, available: 100 },
    rmsea: { min: 0.06, max: 0.067, mean: 0.064, available: 100 },
    cfi: { min: 0.995, max: 0.997, mean: 0.996, available: 100 },
  },
  B: {
    srmr: { min: 0.033, max: 0.041, mean: 0.0369, available: 99 },
    rmsea: { min: 0.03, max: 0.04, mean: 0.0336, available: 73.5 },
    cfi: { min: 0.997, max: 0.999, mean: 0.9984, available: 62 },
  },
};

/** Table 1 as printed (8 items, skewed): DFI and Hu–Bentler percentages correctly classified; null = "(0)". */
const TABLE1: Record<CellKey, { dfi: (number | null)[]; available: number[]; hb: number[] }> = {
  A: { dfi: [97, 96, 97], available: [100, 100, 100], hb: [0, 99, 0] },
  B: { dfi: [91, 91, 92], available: [100, 73, 62], hb: [0, 57, 0] },
  C: { dfi: [null, null, null], available: [0, 0, 0], hb: [4, 17, 55] },
};

/** The population correlations of the eight latent responses. */
function population(loading: number): Mat {
  const lam = ITEMS.map((_, i) => (i < 6 ? [loading, 0] : [0, 0.6]));
  const phi = [
    [1, 0.5],
    [0.5, 1],
  ];
  return lam.map((a, i) =>
    lam.map((b, j) => {
      if (i === j) return 1;
      let s = 0;
      for (let p = 0; p < 2; p++) for (let q = 0; q < 2; q++) s += a[p] * phi[p][q] * b[q];
      return s;
    }),
  );
}

/** One replication of a cell: multivariate normal responses cut into the skewed categories (codes 1..k). */
function replication(cell: Cell, seed: number): Dataset {
  const L = cholesky(population(cell.loading))!;
  const props = PROPORTIONS[cell.categories];
  const cuts: number[] = [];
  let cum = 0;
  for (const p of props.slice(0, -1)) {
    cum += p;
    cuts.push(qnorm(cum));
  }
  const rnd = normalRng(seed);
  const cols = ITEMS.map(() => new Float64Array(cell.n));
  for (let r = 0; r < cell.n; r++) {
    const e = ITEMS.map(() => rnd());
    ITEMS.forEach((_, i) => {
      let z = 0;
      for (let k = 0; k <= i; k++) z += L[i][k] * e[k];
      cols[i][r] = 1 + cuts.filter((c) => c < z).length;
    });
  }
  return { names: ITEMS, cols };
}

const spec: ModelSpec = {
  constructs: [{ name: 'F', type: 'factor', mode: 'A', indicators: ITEMS }],
  paths: [],
  ordered: ITEMS,
};
const call = (key: CellKey): CbCall => ({
  data: replication(CELLS[key], 2023 + key.charCodeAt(0)),
  spec,
  missing: 'casewise',
  estimator: 'WLSMV',
  interaction: 'product',
});
const args: DfiArgs = {
  fn: 'catOne',
  reps: 500,
  estimator: '',
  scale: 'normal',
  mad: [],
  rule: 'mw2023',
};

const COLUMN: Record<Ix, string> = { srmr: 'SRMR', rmsea: 'RMSEA', cfi: 'CFI' };
const cell = (r: DfiResult, row: string, col: string) => {
  const t = r.cutoffs!;
  return t.cells[t.rows.indexOf(row)]?.[t.columns.indexOf(col)];
};
/** The Level 1 cutoff under the McNeish & Wolf rule: 95/5, else 90/10, else none. */
function level1(r: DfiResult, ix: Ix): number | null {
  for (const row of ['Level 1: 95/5', 'Level 1: 90/10']) {
    const v = Number(cell(r, row, COLUMN[ix]));
    if (Number.isFinite(v)) return v;
  }
  return null;
}

const TABLE1_CITATION = {
  label:
    'McNeish, D. (2023). Dynamic fit index cutoffs for categorical factor analysis with Likert-type, ordinal, or binary responses. American Psychologist, 78(9), 1061-1075: Table 1 (8 items, skewed cells)',
  url: 'https://dx.doi.org/10.1037/amp0001213',
};

describe('McNeish (2023): the card’s catOne on replications of Table 1’s design', () => {
  beforeEach(() => cite(TABLE1_CITATION));

  // Cutoffs are printed to three decimals: half a unit of the last digit either side of the OSF range.
  const ROUNDED = 0.0005;

  it('cell C (3 categories, loading .60, N 400): no Level 1 cutoff for any index, as Table 1’s (0) (0) (0)', async () => {
    const r = await dfiR(call('C'), args);
    expect(r.fn).toBe('catOne');
    expect(r.rule).toBe('mw2023');
    expect(r.n).toBe(400);
    for (const ix of INDICES) {
      expect(cell(r, 'Level 1: 95/5', COLUMN[ix]), ix).toBe('NONE');
      expect(cell(r, 'Level 1: 90/10', COLUMN[ix]), ix).toBe('NONE');
    }
  }, 3_600_000);

  for (const key of ['A', 'B'] as const) {
    const c = CELLS[key];
    it(`cell ${key} (${c.categories} categories, loading ${c.loading}, N ${c.n}): the Level 1 cutoffs lie in the paper’s per-replication range`, async () => {
      const r = await dfiR(call(key), args);
      expect(r.n).toBe(c.n);
      // SRMR has a cutoff in (nearly) every replication of both cells; RMSEA and CFI in cell A in all.
      const required: Ix[] = key === 'A' ? INDICES : ['srmr'];
      for (const ix of INDICES) {
        const v = level1(r, ix);
        if (required.includes(ix)) expect(v, `${key} ${ix} has a Level 1 cutoff`).not.toBeNull();
        if (v === null) continue;
        const o = OSF[key][ix];
        expect(v, `${key} ${ix} ≥ ${o.min}`).toBeGreaterThanOrEqual(o.min - ROUNDED);
        expect(v, `${key} ${ix} ≤ ${o.max}`).toBeLessThanOrEqual(o.max + ROUNDED);
      }
    }, 3_600_000);
  }
});

interface Rerun {
  cells: Record<
    CellKey,
    {
      replications: number;
      errors: number;
      fitMeans: Record<Ix, number>;
      mw2023: {
        available: Record<Ix, number>;
        meanCutoff: Record<Ix, number | null>;
        correct: Record<Ix, number | null>;
      };
      package90: { available: Record<Ix, number> };
    }
  >;
}
const rerun = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'mcneish2023-rerun.json'), 'utf8'),
) as Rerun;

describe('McNeish (2023): the 200-replication rerun of the three cells with the card’s steps', () => {
  beforeEach(() => cite(TABLE1_CITATION));

  it('every replication ran', () => {
    for (const key of ['A', 'B', 'C'] as const) {
      expect(rerun.cells[key].replications, key).toBe(200);
      expect(rerun.cells[key].errors, key).toBe(0);
    }
  });

  it('the mean Level 1 cutoffs equal the paper’s (OSF) means', () => {
    for (const key of ['A', 'B'] as const)
      for (const ix of INDICES)
        near(
          `${key} mean ${ix} cutoff`,
          rerun.cells[key].mw2023.meanCutoff[ix]!,
          OSF[key][ix].mean,
          0.0005,
        );
  });

  it('the availability pattern is the paper’s under the McNeish & Wolf rule, not under dynamic 1.1’s own rule', () => {
    const mw = (k: CellKey) => rerun.cells[k].mw2023.available;
    const pkg = (k: CellKey) => rerun.cells[k].package90.available;
    expect(mw('A')).toEqual({ srmr: 100, rmsea: 100, cfi: 100 });
    expect(mw('C')).toEqual({ srmr: 0, rmsea: 0, cfi: 0 });
    // Cell B: SRMR nearly always (paper 99%), RMSEA and CFI often not (paper 73.5% and 62%); the generated data
    // misfit slightly less than the paper's (mean RMSEA .0588 against .0606), which separates fewer levels.
    near('B SRMR available', mw('B').srmr, OSF.B.srmr.available, 2);
    near('B RMSEA available', mw('B').rmsea, OSF.B.rmsea.available, 10);
    near('B CFI available', mw('B').cfi, OSF.B.cfi.available, 10);
    expect(mw('B').rmsea).toBeLessThan(mw('B').srmr);
    expect(mw('B').cfi).toBeLessThan(mw('B').srmr);
    // dynamic 1.1's rule (95% specificity, a cutoff only if its sensitivity reaches 90%) gives far fewer.
    expect(pkg('B').srmr).toBeLessThan(50);
    expect(pkg('B').rmsea).toBeLessThan(10);
    expect(pkg('B').cfi).toBeLessThan(10);
  });

  it('classification rates within a few points of Table 1 (the cutoffs agree; the fit of the generated data differs)', () => {
    for (const key of ['A', 'B'] as const)
      INDICES.forEach((ix, i) =>
        near(`${key} ${ix} correct`, rerun.cells[key].mw2023.correct[ix]!, TABLE1[key].dfi[i]!, 5),
      );
  });
});

const CACHE = join(DATA_CACHE, 'mcneish2023');
const haveOsf = Object.values(CELLS).every((c) => existsSync(join(CACHE, `${c.osf}.csv`)));

function readOsf(cell: Cell): Record<string, string>[] {
  const [head, ...lines] = readFileSync(join(CACHE, `${cell.osf}.csv`), 'utf8')
    .trim()
    .split(/\r?\n/);
  const names = head.split(',');
  return lines.map((l) => {
    const v = l.split(',');
    return Object.fromEntries(names.map((n, i) => [n, v[i] ?? '']));
  });
}
const num = (s: string) => (s === '' || s === 'NA' ? null : Number(s));

describe.skipIf(!haveOsf)(
  'McNeish (2023): the paper’s per-replication results (OSF) against Table 1',
  () => {
    beforeEach(() => cite(TABLE1_CITATION));

    // The OSF files store the CFI cutoff under SRMR_LEVEL_1 and the SRMR cutoff under CFI_LEVEL_1.
    const cutoffs = (rows: Record<string, string>[]): Record<Ix, (number | null)[]> => ({
      srmr: rows.map((r) => num(r.CFI_LEVEL_1)),
      rmsea: rows.map((r) => num(r.RMSEA_LEVEL_1)),
      cfi: rows.map((r) => num(r.SRMR_LEVEL_1)),
    });
    const fit = (r: Record<string, string>): Record<Ix, number> => ({
      srmr: Number(r.srmr),
      rmsea: Number(r.rmsea_WLSMV),
      cfi: Number(r.cfi_WLSMV),
    });
    const misfit = (ix: Ix, f: number, cut: number) => (ix === 'cfi' ? f < cut : f > cut);
    const HB: Record<Ix, number> = { srmr: 0.08, rmsea: 0.06, cfi: 0.96 };

    it('the SRMR and CFI cutoff columns are swapped: SRMR_LEVEL_1 holds values near 1', () => {
      for (const key of ['A', 'B'] as const) {
        const rows = readOsf(CELLS[key]);
        const s = rows.map((r) => num(r.SRMR_LEVEL_1)).filter((v): v is number => v !== null);
        const c = rows.map((r) => num(r.CFI_LEVEL_1)).filter((v): v is number => v !== null);
        expect(Math.min(...s), key).toBeGreaterThan(0.99);
        expect(Math.max(...c), key).toBeLessThan(0.05);
      }
    });

    it('the files give Table 1 (whole percentages: within a point, the table’s rounding is not consistent)', () => {
      for (const key of ['A', 'B', 'C'] as const) {
        const rows = readOsf(CELLS[key]);
        const cuts = cutoffs(rows);
        INDICES.forEach((ix, i) => {
          const pairs = rows
            .map((r, k) => [fit(r)[ix], cuts[ix][k]] as const)
            .filter((p): p is readonly [number, number] => p[1] !== null);
          near(
            `${key} ${ix} available`,
            (100 * pairs.length) / rows.length,
            TABLE1[key].available[i],
            1,
          );
          const printed = TABLE1[key].dfi[i];
          if (printed === null) expect(pairs.length, `${key} ${ix}`).toBe(0);
          else
            near(
              `${key} ${ix} DFI correct`,
              (100 * pairs.filter(([f, c]) => misfit(ix, f, c)).length) / pairs.length,
              printed,
              1,
            );
          const hb =
            (100 * rows.filter((r) => misfit(ix, fit(r)[ix], HB[ix])).length) / rows.length;
          near(`${key} ${ix} HB correct`, hb, TABLE1[key].hb[i], 0.51);
        });
      }
    });

    it('slip: Table 1’s Hu–Bentler CFI column uses CFI ≥ .96; the text’s .95 gives 38.5% in cell C, not the printed 55', () => {
      const rows = readOsf(CELLS.C);
      const share = (k: number) => (100 * rows.filter((r) => fit(r).cfi < k).length) / rows.length;
      expect(share(0.95)).toBeCloseTo(38.5, 9);
      expect(share(0.96)).toBeCloseTo(55, 9);
    });

    it('the cutoff ranges and means used above are the files’', () => {
      for (const key of ['A', 'B'] as const) {
        const cuts = cutoffs(readOsf(CELLS[key]));
        for (const ix of INDICES) {
          const v = cuts[ix].filter((x): x is number => x !== null);
          const o = OSF[key][ix];
          expect(Math.min(...v), `${key} ${ix} min`).toBeCloseTo(o.min, 9);
          expect(Math.max(...v), `${key} ${ix} max`).toBeCloseTo(o.max, 9);
          near(`${key} ${ix} mean`, v.reduce((s, x) => s + x, 0) / v.length, o.mean, 0.00005);
          near(`${key} ${ix} available`, (100 * v.length) / cuts[ix].length, o.available, 1e-9);
        }
      }
    });
  },
);
