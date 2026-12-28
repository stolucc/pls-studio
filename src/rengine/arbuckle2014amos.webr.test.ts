// Arbuckle, J. L. (2014). IBM SPSS Amos 23 User's Guide. IBM. Example 6 (Exploratory analysis), Model B for the
// Wheaton data, and Appendix B (discrepancy functions).
// https://public.dhe.ibm.com/software/analytics/spss/documentation/amos/23.0/en/Manuals/IBM_SPSS_Amos_User_Guide.pdf
//
// Wheaton, Muthén, Alwin & Summers (1977): 932 persons, anomia and powerlessness in 1967 and 1971, education and
// Duncan's SEI in 1966. Amos reads the correlations and standard deviations of Wheaton.sav (shown in the guide to two
// decimals; those values reproduce Amos's output exactly). Model B: alienation67 and alienation71 measured by anomia
// and powerlessness, ses by education and SEI, alienation67 on ses, alienation71 on alienation67 and ses, and the
// errors of anomia67 and anomia71 correlated.
//
// Amos fits the maximum-likelihood covariance matrix (lavaan's normal likelihood with N) and minimises
// C = (N − G)·F: its χ² is 6.383 on 5 df, and its standard errors are the normal-theory ones × √(N / (N − G)). The
// card's “Amos’s standard errors” option gives all 16 printed SEs and all 120 critical ratios for differences
// between parameters (Crdiff); with N alone they differ in the third decimal (δ2: 18.163 against 18.173).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/arbuckle2014amos (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import type { Dataset, ModelSpec } from '../engine/types';
import { makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { near, same } from '../validation/record';
import { compareParamsR } from './cbExtras';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const NAMES = ['anomia67', 'powles67', 'anomia71', 'powles71', 'education', 'SEI'];
// Wheaton.sav as the guide shows it (Example 6, "About the Data")
const R = [
  [1, 0.66, 0.56, 0.44, -0.36, -0.3],
  [0.66, 1, 0.47, 0.52, -0.41, -0.29],
  [0.56, 0.47, 1, 0.67, -0.35, -0.29],
  [0.44, 0.52, 0.67, 1, -0.37, -0.28],
  [-0.36, -0.41, -0.35, -0.37, 1, 0.54],
  [-0.3, -0.29, -0.29, -0.28, 0.54, 1],
];
const SD = [3.44, 3.06, 3.54, 3.16, 3.1, 21.22];
const data: Dataset = {
  names: NAMES,
  cols: [],
  moments: { S: R.map((r, i) => r.map((v, j) => v * SD[i] * SD[j])), n: 932 },
};

const MODEL = [
  'alien67 =~ anomia67 + par_2*powles67',
  'alien71 =~ anomia71 + par_1*powles71',
  'ses =~ education + par_3*SEI',
  'alien67 ~ par_6*ses',
  'alien71 ~ par_4*alien67 + par_5*ses',
  'anomia67 ~~ par_7*anomia71',
].join('\n');
const spec = (amos: boolean, model = MODEL): ModelSpec => ({
  ...toSpec(makeCovariancesExplicit(parseLavaanSyntax(model).model)),
  ...(amos ? { amosSe: true as const, amosCmin: true as const } : {}),
});

// Model B's estimates and standard errors as Amos prints them, with Amos's parameter names
const PRINTED: [string, string, string, string, number, number][] = [
  ['par_1', 'loading', 'powles71', 'alien71', 0.971, 0.049],
  ['par_2', 'loading', 'powles67', 'alien67', 1.027, 0.053],
  ['par_3', 'loading', 'SEI', 'ses', 5.164, 0.421],
  ['par_4', 'path', 'alien71', 'alien67', 0.617, 0.05],
  ['par_5', 'path', 'alien71', 'ses', -0.212, 0.049],
  ['par_6', 'path', 'alien67', 'ses', -0.55, 0.053],
  ['par_7', 'rescov', 'anomia67', 'anomia71', 1.886, 0.24],
  ['par_8', 'var', 'ses', 'ses', 6.872, 0.657],
  ['par_9', 'var', 'alien67', 'alien67', 4.7, 0.433],
  ['par_10', 'var', 'alien71', 'alien71', 3.862, 0.343],
  ['par_11', 'var', 'anomia67', 'anomia67', 5.059, 0.371],
  ['par_12', 'var', 'powles67', 'powles67', 2.211, 0.317],
  ['par_13', 'var', 'anomia71', 'anomia71', 4.806, 0.395],
  ['par_14', 'var', 'powles71', 'powles71', 2.681, 0.329],
  ['par_15', 'var', 'education', 'education', 2.728, 0.516],
  ['par_16', 'var', 'SEI', 'SEI', 266.567, 18.173],
];

// Critical Ratios for Differences between Parameters: row i, column j = (par_i − par_j) / SE of the difference
const CRDIFF_ROWS: number[][] = [
  [],
  [0.877],
  [9.883, 9.741],
  [-4.429, -5.931, -10.579],
  [-17.943, -16.634, -12.284, -18.098],
  [-22.343, -26.471, -12.661, -17.3, -5.115],
  [3.903, 3.689, -6.762, 5.056, 8.49, 10.124],
  [8.955, 8.866, 1.707, 9.576, 10.995, 11.797, 7.128],
  [8.364, 7.872, -0.714, 9.256, 11.311, 12.047, 5.388, -2.996],
  [7.781, 8.04, -2.362, 9.47, 11.683, 12.629, 4.668, -4.112, -1.624],
  [11.106, 11.705, -0.186, 11.969, 14.039, 15.431, 9.773, -2.402, 0.548, 2.308],
  [3.826, 3.336, -5.599, 4.998, 7.698, 8.253, 0.74, -6.387, -5.254, -3.507, -4.728],
  [10.425, 9.659, -0.621, 10.306, 12.713, 13.575, 8.318, -2.695, 0.169, 1.554, -0.507, 5.042],
  [4.697, 4.906, -4.642, 6.353, 8.554, 9.602, 1.798, -5.701, -3.909, -2.79, -4.735, 0.999, -3.322],
  [
    3.393, 3.283, -7.28, 4.019, 5.508, 5.975, 1.482, -3.787, -2.667, -1.799, -3.672, 0.855, -3.199,
    0.077,
  ],
  [
    14.615, 14.612, 14.192, 14.637, 14.687, 14.712, 14.563, 14.506, 14.439, 14.458, 14.387, 14.544,
    14.4, 14.518, 14.293,
  ],
];

type Est = { op: string; lhs: string; rhs: string; est: number; se: number | null };
const find = (es: Est[], kind: string, a: string, b: string) => {
  const op = kind === 'loading' ? '=~' : kind === 'path' ? '~' : '~~';
  const [lhs, rhs] = kind === 'loading' ? [b, a] : [a, b];
  const e = es.find((x) => x.op === op && x.lhs === lhs && x.rhs === rhs);
  if (!e) throw new Error(`${kind} ${a} ${b} missing`);
  return e;
};

it('the CB-SEM card with Amos’s conventions reproduces Model B: χ² 6.383 and the 16 standard errors', async () => {
  const r = await estimateCbLavaan(data, spec(true), 'casewise', 'ML');
  near('CMIN', r.fit.amos!.chisq, 6.383, 0.0005);
  same('df', r.fit.df!, 5);
  for (const [par, kind, a, b, est, se] of PRINTED) {
    const e = find(r.estimates as Est[], kind, a, b);
    near(`${par}: estimate`, e.est, est, 0.0005);
    near(`${par}: SE (Amos)`, e.se!, se, 0.0005);
  }
  // with N alone the SE of δ2 is 18.163
  const plain = await estimateCbLavaan(data, spec(false), 'casewise', 'ML');
  const d2 = find(plain.estimates as Est[], 'var', 'SEI', 'SEI');
  near('δ2: SE with N', d2.se!, 18.163, 0.0005);
}, 900_000);

it('the pairwise comparison card with Amos’s standard errors gives all 120 critical ratios for differences', async () => {
  const r = await compareParamsR(
    { data, spec: spec(true), missing: 'casewise', estimator: 'ML', interaction: 'product' },
    ['loadings', 'paths', 'covariances', 'variances'],
  );
  // the card's parameters in Amos's order
  const index = PRINTED.map(([par, kind, a, b]) => {
    const k = r.params.findIndex((p) => {
      const pk = p.kind as string;
      const sameKind =
        (kind === 'loading' && pk === 'loading') ||
        (kind === 'path' && pk === 'path') ||
        (kind === 'rescov' && pk === 'covariance') ||
        (kind === 'var' && pk === 'variance');
      return sameKind && p.label.includes(a) && p.label.includes(b);
    });
    if (k < 0)
      throw new Error(
        `${par} not among the card's parameters: ${r.params.map((p) => p.label).join('; ')}`,
      );
    return k;
  });
  let checked = 0;
  CRDIFF_ROWS.forEach((row, i) =>
    row.forEach((cr, j) => {
      const a = index[i];
      const b = index[j];
      const z = a > b ? r.z[a][b] : r.z[b][a];
      // the card's z is (later − earlier) / SE in its own order: sign by the estimates' order
      const sign = a > b ? 1 : -1;
      near(`CR(par_${i + 1}, par_${j + 1})`, sign * z!, cr, 0.0005);
      checked++;
    }),
  );
  same('critical ratios checked', checked, 120);
}, 900_000);

// the built-in engine takes no labels: the same model with them removed
const UNLABELLED = MODEL.replace(/par_\d+\*/g, '');

it('the built-in engine gives Amos’s standard errors too', () => {
  const r = estimateCb(data, spec(true, UNLABELLED), 'casewise', 'ML');
  for (const [par, kind, a, b, , se] of PRINTED) {
    const e = find(r.estimates as unknown as Est[], kind, a, b);
    near(`${par}: SE (Amos, built-in)`, e.se!, se, 0.0005);
  }
  const plain = estimateCb(data, spec(false, UNLABELLED), 'casewise', 'ML');
  const d2 = find(plain.estimates as unknown as Est[], 'var', 'SEI', 'SEI');
  expect(Math.abs(d2.se! - 18.163)).toBeLessThan(0.0005);
});
