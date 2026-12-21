// Tabachnick & Fidell (2013), section 13.4.6: the small-sample example (Tables 13.2, 13.5, 13.6: four variables, two
// principal factors, varimax), and section 13.7: principal factor extraction of five factors from the 44 Bem Sex Role
// Inventory items of 340 women, varimax rotation, against the SAS FACTOR output of Tables 13.12, 13.15 and 13.16.
// The book's data file is downloaded at use (examples/remote); the 11 outliers it deletes are coded in its DUMMY.
//
// SAS iterates the communalities until the largest change is below .001; the card does so with the SAS and SPSS
// convention, and the communalities match to every printed digit. The varimax criterion is very flat for these
// data: SAS stops by its own rule a little before the maximum, so the converged loadings the card gives are within
// .00014 of the printed ones and the factors' variances within .0012. psych's default stops varimax at a relative
// improvement of 1e-5 (stats::varimax), here after a few iterations: factor variances 5.93, 4.77, 2.25, 2.23, 1.49
// against the converged 4.93, 3.99, 2.98, 2.47, 2.29, which the second test shows.
//
// The promax solution (Table 13.14, power = 2) is not checked: SAS's promax target is not psych's, and its exact
// definition is not reproduced here.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TABACHNICK_FACTOR } from '../examples/remote/source';
import { exampleTestData } from '../examples/testData';
import { PACKAGE_EXAMPLES, panelPreset } from '../examples/packages';
import type { Dataset } from '../engine/types';
import { DEFAULT_EFA, type EfaDesign } from '../model/efa';
import { against, example as exampleCheck, near, same } from '../validation/record';
import { efaR } from './efa';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// Table 13.16: rotated factor pattern (5 decimals).
const LOADINGS: Record<string, number[]> = {
  compass: [0.81668, -0.01671, 0.04398, 0.08225, -0.02214],
  undstand: [0.73038, -0.00708, -0.00988, 0.146, -0.00042],
  sympathy: [0.64913, -0.10789, 0.01231, 0.0174, -0.0046],
  sensitiv: [0.64054, 0.0252, 0.02927, 0.07249, -0.05949],
  warm: [0.60918, 0.16824, -0.04652, -0.12163, 0.45664],
  soothe: [0.60373, 0.02882, -0.00896, -0.02478, 0.17122],
  gentle: [0.58373, 0.19188, -0.25101, -0.10604, 0.3269],
  tender: [0.56803, 0.19266, -0.11069, -0.12432, 0.35817],
  affect: [0.489, 0.14585, 0.24264, -0.22048, 0.3431],
  loyal: [0.45093, 0.11644, 0.13102, 0.01516, 0.25124],
  truthful: [0.32812, 0.01592, 0.11448, 0.19525, 0.12681],
  helpful: [0.32381, 0.23344, 0.13844, 0.21628, 0.23369],
  lovchil: [0.26709, 0.09035, -0.08345, -0.13418, 0.17588],
  analyt: [0.22253, 0.21688, 0.17446, 0.12667, -0.10826],
  compete: [-0.02619, 0.65931, 0.1025, -0.10947, 0.08433],
  ambitiou: [0.07739, 0.64616, 0.00664, 0.06766, 0.0479],
  leaderab: [0.11055, 0.59325, 0.41303, 0.21812, 0.0843],
  leadact: [-0.01292, 0.58378, 0.40237, 0.17552, 0.10897],
  risk: [0.1485, 0.54482, 0.07787, -0.01907, 0.03592],
  decide: [0.11026, 0.46168, 0.15703, 0.37565, 0.07143],
  individ: [0.10359, 0.40925, 0.17666, 0.18416, 0.05797],
  athlet: [-0.05591, 0.34809, 0.08364, -0.04645, 0.22584],
  masculin: [-0.20901, 0.2963, 0.14796, -0.04085, -0.22525],
  strpers: [0.10866, 0.38036, 0.63953, 0.03088, 0.08566],
  forceful: [0.01823, 0.33443, 0.59767, 0.07952, -0.07078],
  assert: [0.13242, 0.34642, 0.56971, 0.11351, 0.02987],
  dominant: [-0.11815, 0.47366, 0.51036, 0.09073, -0.14282],
  stand: [0.25559, 0.3594, 0.41605, 0.2286, 0.07238],
  defbel: [0.27631, 0.20395, 0.38164, 0.10563, 0.02054],
  foullang: [0.08549, 0.1106, -0.1658, 0.00139, 0.07832],
  shy: [-0.06372, -0.12686, -0.4286, -0.10852, -0.19741],
  softspok: [0.24469, -0.00175, -0.48667, 0.10792, 0.15907],
  selfsuff: [0.11528, 0.38461, 0.12977, 0.69376, 0.0585],
  reliant: [0.10525, 0.3095, 0.16698, 0.5059, 0.1121],
  indpt: [0.03392, 0.41769, 0.17277, 0.4974, -0.02752],
  conscien: [0.32354, 0.19952, 0.02069, 0.43232, 0.11426],
  flatter: [0.14775, 0.06476, 0.19752, -0.29752, 0.24232],
  childlik: [-0.04596, 0.05458, 0.03482, -0.43488, -0.11072],
  gullible: [0.16064, 0.10022, -0.15872, -0.46645, 0.01086],
  happy: [0.18789, 0.11322, -0.01725, 0.1267, 0.66988],
  cheerful: [0.17664, 0.08527, 0.06174, 0.13179, 0.63968],
  feminine: [0.26994, 0.02034, 0.00163, 0.14409, 0.27082],
  yielding: [0.19451, -0.02065, -0.22552, -0.02952, 0.24008],
  moody: [0.04974, 0.02232, 0.08758, -0.34425, -0.42799],
};
const COMMUNALITY: Record<string, number> = {
  helpful: 0.27989969,
  reliant: 0.40324796,
  defbel: 0.27517026,
  yielding: 0.14762865,
  cheerful: 0.46884461,
  indpt: 0.45362663,
  athlet: 0.1844519,
  shy: 0.25460045,
  assert: 0.47588701,
  strpers: 0.57377345,
  forceful: 0.48071231,
  affect: 0.48559859,
  flatter: 0.21227516,
  loyal: 0.29741719,
  analyt: 0.15475733,
  feminine: 0.1673889,
  sympathy: 0.43347916,
  moody: 0.31232603,
  sensitiv: 0.42057011,
  undstand: 0.55491827,
  compass: 0.67643224,
  leaderab: 0.58944801,
  soothe: 0.39532766,
  risk: 0.32659884,
  decide: 0.39618,
  selfsuff: 0.66277946,
  conscien: 0.34487215,
  dominant: 0.52740913,
  masculin: 0.20577933,
  stand: 0.42509594,
  happy: 0.51320831,
  softspok: 0.33367049,
  warm: 0.62488952,
  truthful: 0.1752256,
  tender: 0.51576382,
  gullible: 0.27873614,
  leadact: 0.54555466,
  childlik: 0.20768568,
  individ: 0.24669893,
  foullang: 0.05316525,
  lovchil: 0.13540009,
  compete: 0.46497719,
  ambitiou: 0.43043228,
  gentle: 0.55866996,
};
// Table 13.16: variance explained by each factor; Table 13.12: the first eigenvalues of the correlation matrix.
const VARIANCE = [4.9338827, 3.9884412, 2.981218, 2.4732606, 2.2937718];
const EIGEN = [8.13953452, 5.18262033, 2.49839956, 2.10506498, 1.65679964];

const ID = 'tabachnick-ch13-factor';
const design = (over: Partial<EfaDesign> = {}): EfaDesign => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === ID)!;
  const { kind: _k, ...preset } = panelPreset(ex.panel!) as Record<string, unknown>;
  return { ...DEFAULT_EFA, ...preset, ...over } as EfaDesign;
};

describe('Tabachnick & Fidell (2013), section 13.7: principal factors and varimax (SAS FACTOR, Tables 13.12, 13.15, 13.16)', () => {
  it('eigenvalues, the communalities, the variance of each factor and every rotated loading', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === ID)!;
    exampleCheck(ID, {
      title: ex.title,
      method: 'Measurement',
      packages: ['psych'],
      definition: ex,
    });
    against({
      label:
        'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 13.7, Tables 13.12, 13.15 and 13.16: the SAS FACTOR output printed in the book',
      url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
      level: 'published',
    });
    expect(ex.data.remote).toBe(TABACHNICK_FACTOR);
    const r = await efaR(exampleTestData(ex)!, design(), 1);
    same('cases', r.rows!, 340);
    EIGEN.forEach((e, i) => near(`eigenvalue ${i + 1}`, r.eigenvalues[i], e, 5e-8));
    const idx = (v: string) => r.variables.indexOf(v);
    near(
      'total communality',
      r.communality.reduce((a, b) => a + b, 0),
      16.670574,
      5e-7,
    );
    for (const [v, h] of Object.entries(COMMUNALITY))
      near(`communality ${v}`, r.communality[idx(v)], h, 5e-8);
    VARIANCE.forEach((s, j) => near(`variance of factor ${j + 1}`, r.ssLoadings![j], s, 1.5e-3));
    // (each factor's sign as the book prints it)
    const sign = VARIANCE.map((_, j) =>
      Math.sign(
        Object.entries(LOADINGS).reduce((a, [v, l]) => a + l[j] * r.loadings[idx(v)][j], 0),
      ),
    );
    for (const [v, l] of Object.entries(LOADINGS))
      l.forEach((x, j) =>
        near(`${v} on factor ${j + 1}`, sign[j] * r.loadings[idx(v)][j], x, 2e-4),
      );
  }, 600_000);

  it('psych’s defaults: varimax stopped far from the maximum (factor variances 5.93 … 1.49)', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === ID)!;
    const r = await efaR(exampleTestData(ex)!, design({ convention: undefined }), 1);
    const idx = (v: string) => r.variables.indexOf(v);
    // (the communalities still agree to .001: psych's own stop on their sum)
    for (const [v, h] of Object.entries(COMMUNALITY))
      near(`communality ${v}`, r.communality[idx(v)], h, 1e-3);
    expect(r.ssLoadings![0]).toBeGreaterThan(5.9);
    expect(r.ssLoadings![0] - VARIANCE[0]).toBeGreaterThan(0.9);
  }, 600_000);

  it('refuses the convention with another extraction or an oblique rotation', async () => {
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === ID)!;
    await expect(efaR(exampleTestData(ex)!, design({ rotation: 'promax' }), 1)).rejects.toThrow(
      'The SAS and SPSS convention is for principal axis factoring with varimax or no rotation.',
    );
  }, 300_000);
});

describe('Tabachnick & Fidell (2013), section 13.4.6: the small-sample example (SPSS and SAS FACTOR, Tables 13.5 and 13.6)', () => {
  // Table 13.2: five skiers' ratings of cost, lift lines, snow depth and powder.
  const data: Dataset = {
    names: ['COST', 'LIFT', 'DEPTH', 'POWDER'],
    cols: [
      [32, 61, 59, 36, 62],
      [64, 37, 40, 62, 46],
      [65, 62, 45, 34, 43],
      [67, 65, 43, 35, 40],
    ].map((x) => Float64Array.from(x)),
  };
  const small: EfaDesign = {
    ...DEFAULT_EFA,
    vars: ['COST', 'LIFT', 'DEPTH', 'POWDER'],
    method: 'pa',
    criterion: 'fixed',
    nfactors: 2,
    rotation: 'varimax',
    missing: 'listwise',
    parallel: 0,
    threshold: 0,
    convention: 'SAS',
  };
  it('principal axis factoring with varimax: communalities, unrotated and rotated loadings, every printed digit', async () => {
    const r = await efaR(data, small, 1);
    // Table 13.5, Initial Eigenvalues (of the correlation matrix): 2.016, 1.942, .038, .004
    [2.016, 1.942, 0.038, 0.004].forEach((e, i) =>
      near(`eigenvalue ${i + 1}`, r.eigenvalues[i], e, 0.0005 + 1e-9),
    );
    // Table 13.6: final communalities (SAS, 8 digits) and the variance of each rotated factor.
    [0.96982841, 0.95972502, 0.98877384, 0.9957417].forEach((h, i) =>
      near(`communality ${data.names[i]}`, r.communality[i], h, 5e-8),
    );
    near('variance of rotated factor 1', r.ssLoadings[0], 1.9946455, 5e-7);
    near('variance of rotated factor 2', r.ssLoadings[1], 1.9194235, 5e-7);
    // Table 13.6, Rotated Factor Pattern (each factor's sign as printed).
    const rotated = [
      [-0.08591, 0.98104],
      [-0.071, -0.97708],
      [0.99403, 0.02588],
      [0.99706, -0.04028],
    ];
    const sign = [0, 1].map((j) =>
      Math.sign(rotated.reduce((a, row, i) => a + row[j] * r.loadings[i][j], 0)),
    );
    rotated.forEach((row, i) =>
      row.forEach((x, j) =>
        near(`${data.names[i]} on factor ${j + 1}`, sign[j] * r.loadings[i][j], x, 5e-6),
      ),
    );
  }, 300_000);
});
