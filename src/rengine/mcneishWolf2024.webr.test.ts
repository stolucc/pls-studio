// McNeish & Wolf (2024), "Direct discrepancy dynamic fit index cutoffs for arbitrary covariance structure models",
// Structural Equation Modeling 31(5): Example 1 (Table 2, Supplemental Chapter F). Seven items of Field's anxiety
// questionnaire (the SAQ-8 file of the UCLA IDRE factor analysis seminar, items 1, 3–8; N = 2571) fitted as two
// equivalent models, a two-factor CFA (Model 1a) and one factor with a residual covariance (Model 1b), whose 3DFI
// cutoffs should agree. With normal-theory simulations (scale = "normal") the cutoffs depend on the data only through
// their covariance matrix and N, so the test builds 2571 cases with exactly the file's covariance matrix and means
// (computed from SAQ8.sav, sha256 28d201ae…09bb1); the data themselves are not part of the repository.
// Example 2 (Table 3, Supplemental Chapter G): competing factor structures of the BDI-II responses of García-Batista
// et al. (2018; CC BY 4.0, src/engine/__fixtures__/dfi), MLR with non-normal simulations, which need the raw data.
// Run with npm run test:webr.

import bdiCsv from '../engine/__fixtures__/dfi/bdi-garcia-batista-2018.csv?raw';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cholesky, invert, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import type { CbCall } from './cbExtras';
import { dfiR, type DfiArgs, type DfiResult } from './dfi';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ITEMS = ['y1', 'y3', 'y4', 'y5', 'y6', 'y7', 'y8'];
const MEANS = [
  2.37417347336, 2.58537534033, 2.78607545702, 2.72228704784, 2.22714896927, 2.92376507196,
  2.23687281214,
];
/** The items' covariance matrix (lower triangle), from SAQ8.sav. */
const LOWER = [
  [0.685620668728],
  [-0.299661897822, 1.15564595829],
  [0.342332844493, -0.387954693703, 0.899743774849],
  [0.321462980536, -0.321806228405, 0.366637305958, 0.930627607844],
  [0.201355132903, -0.273486069555, 0.296082464241, 0.278670958778, 1.25888910582],
  [0.278730739602, -0.452632853422, 0.427264898668, 0.360921502481, 0.635222256022, 1.21519764751],
  [
    0.23896044931, -0.242604506717, 0.289214025943, 0.226119528352, 0.218158084713, 0.286158393455,
    0.761379166307,
  ],
];
const S: Mat = ITEMS.map((_, i) => ITEMS.map((_, j) => (j <= i ? LOWER[i][j] : LOWER[j][i])));

/** n cases whose sample means and covariance matrix are exactly `means` and `cov` (seeded normals, whitened, coloured). */
function withMoments(names: string[], means: number[], cov: Mat, n: number, seed: number): Dataset {
  const p = names.length;
  const rnd = normalRng(seed);
  const X: Mat = Array.from({ length: n }, () => Array.from({ length: p }, () => rnd()));
  const mean = names.map((_, j) => X.reduce((s, r) => s + r[j], 0) / n);
  X.forEach((r) => r.forEach((_, j) => (r[j] -= mean[j])));
  const S0: Mat = names.map((_, a) =>
    names.map((_, b) => X.reduce((s, r) => s + r[a] * r[b], 0) / (n - 1)),
  );
  const L0i = invert(cholesky(S0)!);
  const L = cholesky(cov)!;
  const Y = X.map((x) => {
    const w = L0i.map((row) => row.reduce((s, v, k) => s + v * x[k], 0));
    return L.map((row, i) => means[i] + row.reduce((s, v, k) => s + v * w[k], 0));
  });
  return { names, cols: names.map((_, j) => Float64Array.from(Y, (r) => r[j])) };
}

const factor = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
/** Model 1a: f1 =~ y1 + y3 + y4 + y5 + y8; f2 =~ y6 + y7 (the factors correlated). */
const model1a: ModelSpec = {
  constructs: [factor('f1', ['y1', 'y3', 'y4', 'y5', 'y8']), factor('f2', ['y6', 'y7'])],
  paths: [],
};
/** Model 1b: one factor, the residuals of y6 and y7 correlated. */
const model1b: ModelSpec = {
  constructs: [factor('f1', ['y1', 'y3', 'y4', 'y5', 'y8', 'y6', 'y7'])],
  paths: [],
  covariances: [{ kind: 'indicator', a: 'y6', b: 'y7' }],
};

let data: Dataset;
beforeAll(() => {
  data = withMoments(ITEMS, MEANS, S, 2571, 2005);
});
const call = (spec: ModelSpec): CbCall => ({
  data,
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const ARGS: DfiArgs = {
  fn: 'DDDFI',
  reps: 500,
  estimator: 'ML',
  scale: 'normal',
  mad: [0.038, 0.05, 0.06],
  rule: 'package',
};
const cell = (r: DfiResult, row: string, col: string) => {
  const t = r.cutoffs!;
  return t.cells[t.rows.findIndex((x) => x.trim() === row)]?.[
    t.columns.findIndex((x) => x.trim() === col)
  ];
};

describe('McNeish & Wolf (2024): 3DFI cutoffs of two equivalent models (Example 1, Table 2)', () => {
  beforeEach(() =>
    cite({
      label:
        'McNeish, D., & Wolf, M. G. (2024). Direct discrepancy dynamic fit index cutoffs for arbitrary covariance structure models. Structural Equation Modeling, 31(5), 835-862: Table 2 and Supplemental Chapter F',
      url: 'https://dx.doi.org/10.1080/10705511.2024.2308005',
    }),
  );

  it('both models fit as printed: χ²(13) = 66.77, RMSEA .040, CFI .986', async () => {
    for (const spec of [model1a, model1b]) {
      const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
      near('χ²', r.fit.chisq, 66.77, 0.005);
      expect(r.fit.df).toBe(13);
      near('RMSEA', r.fit.rmsea!, 0.04, 0.0005);
      near('CFI', r.fit.cfi!, 0.986, 0.0005);
    }
  }, 600_000);

  // Table 2: 500 replications, "the same for both models within a small 0.002 Monte Carlo error" (and floating point).
  const MC = 0.0021;
  const TABLE: [string, ModelSpec, [string, number, number][]][] = [
    [
      'Model 1a',
      model1a,
      [
        ['Close', 0.99, 0.034],
        ['Fair', 0.981, 0.049],
        ['Mediocre', 0.972, 0.06],
      ],
    ],
    [
      'Model 1b',
      model1b,
      [
        ['Close', 0.988, 0.035],
        ['Fair', 0.979, 0.049],
        ['Mediocre', 0.97, 0.059],
      ],
    ],
  ];
  for (const [label, spec, rows] of TABLE) {
    it(`${label}: the Close, Fair and Mediocre cutoffs`, async () => {
      const r = await dfiR(call(spec), ARGS);
      for (const [level, cfi, rmsea] of rows) {
        near(`${label} ${level} CFI`, Number(cell(r, level, 'CFI')), cfi, MC, {
          monteCarlo: true,
        });
        near(`${label} ${level} RMSEA`, Number(cell(r, level, 'RMSEA')), rmsea, MC, {
          monteCarlo: true,
        });
      }
    }, 1_800_000);
  }

  // The card against dynamic::DDDFI(fit, reps = 500, estimator = "ML", scale = "normal") on lavaan's fit of the model
  // as Supplemental Chapter F writes it, to SAQ8.sav itself, in desktop R (dynamic 1.1.0, lavaan 0.7; mimic = "mplus"
  // or not, the same): the same fit, so the same simulations and table.
  it.runIf(!!process.env.PS_NATIVE_R)(
    'equals dynamic::DDDFI on the file itself (desktop R)',
    async () => {
      const values = async (spec: ModelSpec) => {
        const r = await dfiR(call(spec), ARGS);
        return ['Consistent', 'Close', 'Fair', 'Mediocre'].map((row) =>
          ['CFI', 'RMSEA', '90% CI'].map((col) => cell(r, row, col)?.trim()),
        );
      };
      expect(await values(model1a)).toEqual([
        ['0.997', '0.018', '0.029'],
        ['0.99', '0.035', '0.045'],
        ['0.979', '0.05', '0.059'],
        ['0.972', '0.059', '0.068'],
      ]);
      expect(await values(model1b)).toEqual([
        ['0.997', '0.017', '0.028'],
        ['0.988', '0.035', '0.045'],
        ['0.98', '0.048', '0.058'],
        ['0.97', '0.058', '0.067'],
      ]);
    },
    1_800_000,
  );
});

/** The BDI-II responses: 21 items, 1040 respondents. */
function bdiData(): Dataset {
  const [head, ...rows] = bdiCsv.trim().split(/\r?\n/);
  const names = head.split(',').map((x) => x.replace(/"/g, ''));
  const values = rows.map((r) => r.split(',').map(Number));
  return { names, cols: names.map((_, j) => Float64Array.from(values, (r) => r[j])) };
}
const bdiItems = (...ks: number[]) => ks.map((k) => `BDI${k}`);
/** Supplemental Chapter G's one-factor and two-factor models (item order as there). */
const BDI_MODELS: [string, ModelSpec][] = [
  [
    'One-factor CFA',
    {
      constructs: [
        factor(
          'F1',
          bdiItems(1, 2, 3, 5, 6, 7, 8, 9, 10, 14, 4, 11, 12, 13, 17, 19, 21, 15, 16, 18, 20),
        ),
      ],
      paths: [],
    },
  ],
  [
    'Two-factor CFA',
    {
      constructs: [
        factor('F1', bdiItems(1, 2, 3, 5, 6, 7, 8, 9, 14)),
        factor('F2', bdiItems(4, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21)),
      ],
      paths: [],
    },
  ],
];

describe('McNeish & Wolf (2024): 3DFI cutoffs with MLR and non-normal simulations (Example 2, Table 3)', () => {
  beforeEach(() =>
    cite({
      label:
        'McNeish, D., & Wolf, M. G. (2024). Direct discrepancy dynamic fit index cutoffs for arbitrary covariance structure models. Structural Equation Modeling, 31(5), 835-862: Table 3 and Supplemental Chapter G',
      url: 'https://dx.doi.org/10.1080/10705511.2024.2308005',
    }),
  );
  const bdi = bdiData();
  const bdiCall = (spec: ModelSpec): CbCall => ({
    data: bdi,
    spec,
    missing: 'casewise',
    estimator: 'MLR',
    interaction: 'product',
  });
  // (Supplemental Chapter G calls DDDFI without reps: the package's default, 250 replications)
  const NONNORMAL: DfiArgs = { ...ARGS, reps: 250, estimator: 'MLR', scale: 'nonnormal' };

  // Table 3 (df, robust RMSEA and CFI; the cutoffs Close / Fair / Mediocre). Its one-factor cutoffs and those printed
  // in Supplemental Chapter G for the same model differ by up to .005 (CFI Mediocre .837 and .832; the non-normal
  // simulations resample the data): within .006 of Table 3.
  const TABLE3: Record<
    string,
    { df: number; rmsea: number; cfi: number; cut: [number, number][] }
  > = {
    'One-factor CFA': {
      df: 189,
      rmsea: 0.058,
      cfi: 0.886,
      cut: [
        [0.032, 0.963],
        [0.055, 0.896],
        [0.073, 0.837],
      ],
    },
    'Two-factor CFA': {
      df: 188,
      rmsea: 0.05,
      cfi: 0.915,
      cut: [
        [0.033, 0.961],
        [0.056, 0.894],
        [0.074, 0.836],
      ],
    },
  };
  for (const [label, spec] of BDI_MODELS) {
    it(`${label}: fit and cutoffs`, async () => {
      const want = TABLE3[label];
      const fit = await estimateCbLavaan(bdi, spec, 'casewise', 'MLR');
      expect(fit.fit.df).toBe(want.df);
      near(`${label} robust RMSEA`, fit.fit.rmseaRobust ?? fit.fit.rmsea!, want.rmsea, 0.0005);
      near(`${label} robust CFI`, fit.fit.cfiRobust ?? fit.fit.cfi!, want.cfi, 0.0005);
      const r = await dfiR(bdiCall(spec), NONNORMAL);
      ['Close', 'Fair', 'Mediocre'].forEach((level, k) => {
        const [rmsea, cfi] = want.cut[k];
        near(`${label} ${level} RMSEA`, Number(cell(r, level, 'RMSEA')), rmsea, 0.006, {
          monteCarlo: true,
        });
        near(`${label} ${level} CFI`, Number(cell(r, level, 'CFI')), cfi, 0.006, {
          monteCarlo: true,
        });
      });
    }, 3_600_000);
  }

  // dynamic::DDDFI(model = fit, data = BDI, estimator = "MLR", scale = "nonnormal") (250 replications, the default) on
  // the hand-written one-factor fit
  // (estimator = "MLR"), in desktop R (dynamic 1.1.0, lavaan 0.7): the card gives the same table.
  it.runIf(!!process.env.PS_NATIVE_R)(
    'one-factor: equals dynamic::DDDFI called directly (desktop R)',
    async () => {
      const r = await dfiR(bdiCall(BDI_MODELS[0][1]), NONNORMAL);
      const values = ['Consistent', 'Close', 'Fair', 'Mediocre'].map((row) =>
        ['CFI', 'RMSEA', '90% CI'].map((col) => cell(r, row, col)?.trim()),
      );
      expect(values).toEqual([
        ['0.985', '0.02', '0.028'],
        ['0.96', '0.033', '0.039'],
        ['0.895', '0.057', '0.062'],
        ['0.832', '0.074', '0.079'],
      ]);
    },
    3_600_000,
  );
});
