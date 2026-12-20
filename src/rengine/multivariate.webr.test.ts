// The classical multivariate cards (R/multivariate.R) against the output Tabachnick & Fidell (2013) print: chapter 9,
// discriminant function analysis, the small-sample example (Table 9.1; SPSS DISCRIMINANT, Table 9.3, and SAS DISCRIM,
// Table 9.4) and the large example (section 9.7, the book's SPSS file without its two outliers; SAS DISCRIM, Tables 9.6
// and 9.8); chapter 12, canonical correlation, the small-sample example (Table 12.1; SPSS CANCORR, Table 12.5) and the
// large example (section 12.6, the book's SPSS file with its log transforms; SAS CANCORR, Tables 12.10 to 12.13).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { TABACHNICK_CANON, TABACHNICK_DISCRIM } from '../examples/remote/source';
import { exampleTestData } from '../examples/testData';
import { PACKAGE_EXAMPLES, panelPreset } from '../examples/packages';
import { against, example as exampleCheck, near, same } from '../validation/record';
import {
  cancorrR,
  cancorrScriptR,
  discrimR,
  discrimScriptR,
  type CancorrInput,
  type DiscrimInput,
} from './multivariate';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** Half a unit of the last printed decimal. */
const tol = (decimals: number) => 0.5 * 10 ** -decimals + 1e-9;

describe('Tabachnick & Fidell (2013), chapter 9: discriminant function analysis, Table 9.1', () => {
  // Three groups of three children (1 = memory, 2 = perception, 3 = communication problems) and four predictors.
  const data: Dataset = {
    names: ['GROUP', 'PERF', 'INFO', 'VERBEXP', 'AGE'],
    cols: [
      Float64Array.from([1, 1, 1, 2, 2, 2, 3, 3, 3]),
      Float64Array.from([87, 97, 112, 102, 85, 76, 120, 85, 99]),
      Float64Array.from([5, 7, 9, 16, 10, 9, 12, 8, 9]),
      Float64Array.from([31, 36, 42, 45, 38, 32, 30, 28, 27]),
      Float64Array.from([6.4, 8.3, 7.2, 7.0, 7.6, 6.2, 8.4, 6.3, 8.2]),
    ],
    categories: { GROUP: ['Memory', 'Perception', 'Communication'] },
  };
  const input = {
    group: 'GROUP',
    predictors: ['PERF', 'INFO', 'VERBEXP', 'AGE'],
    priors: 'equal' as const,
    rule: 'linear' as const,
    crossValidate: true,
  };

  it('Table 9.3 (SPSS): eigenvalues, canonical correlations, peel-off tests, coefficients, structure, centroids, classification', async () => {
    const r = await discrimR(data, input);
    same('N', r.n, 9);
    expect(r.groups).toEqual(['Memory', 'Perception', 'Communication']);
    // Eigenvalues 13.486 and 5.589 (70.7% and 29.3%), canonical correlations .965 and .921.
    near('eigenvalue 1', r.functions[0].eigen, 13.486, tol(3));
    near('eigenvalue 2', r.functions[1].eigen, 5.589, tol(3));
    near('% of variance 1', (100 * r.functions[0].eigen) / (13.486 + 5.589), 70.7, 0.06);
    near('canonical r 1', r.functions[0].canr, 0.965, tol(3));
    near('canonical r 2', r.functions[1].canr, 0.921, tol(3));
    // Wilks' lambda: 1 through 2 .010, chi-square 20.514 on 8 df, p .009; 2: .152, 8.484 on 3 df, p .037.
    const T = [
      [0.01, 20.514, 8, 0.009],
      [0.152, 8.484, 3, 0.037],
    ];
    T.forEach(([lambda, chisq, df, p], m) => {
      near(`lambda ${m + 1}`, r.tests[m].lambda, lambda, tol(3));
      near(`chi-square ${m + 1}`, r.tests[m].chisq, chisq, tol(3));
      same(`df ${m + 1}`, r.tests[m].df, df);
      near(`p ${m + 1}`, r.tests[m].p, p, tol(3));
    });
    // Standardized coefficients, structure matrix (PERF, INFO, VERBEXP, AGE) and centroids.
    const STD = [
      [-2.504, -1.474],
      [3.49, -0.284],
      [-1.325, 1.789],
      [0.503, 0.236],
    ];
    const STRUCT = [
      [-0.075, -0.173],
      [0.228, 0.066],
      [-0.022, 0.446],
      [-0.028, -0.149],
    ];
    const CENT = [
      [-4.102, 0.691],
      [2.981, 1.942],
      [1.122, -2.633],
    ];
    STD.forEach((row, i) =>
      row.forEach((v, j) => near(`standardized ${i},${j}`, r.standardized[i][j], v, tol(3))),
    );
    STRUCT.forEach((row, i) =>
      row.forEach((v, j) => near(`structure ${i},${j}`, r.structure[i][j], v, tol(3))),
    );
    CENT.forEach((row, i) =>
      row.forEach((v, j) => near(`centroid ${i},${j}`, r.centroids[i][j], v, tol(3))),
    );
    // Every case classified into its own group.
    expect(r.resubstitution, 'resubstitution').toEqual([
      [3, 0, 0],
      [0, 3, 0],
      [0, 0, 3],
    ]);
  });

  it('Table 9.4 (SAS): adjusted canonical correlation, its standard error, Rao’s F and the classification functions', async () => {
    const r = await discrimR(data, input);
    // Canonical correlations 0.964867 and 0.920998; adjusted 0.944813 (the second not printed); SE 0.024407, 0.053656.
    near('canonical r 1', r.functions[0].canr, 0.964867, tol(6));
    near('canonical r 2', r.functions[1].canr, 0.920998, tol(6));
    near('adjusted 1', r.functions[0].adjusted!, 0.944813, tol(6));
    expect(r.functions[1].adjusted, 'adjusted 2 (not printed)').toBeUndefined();
    near('SE 1', r.functions[0].se, 0.024407, tol(6));
    near('SE 2', r.functions[1].se, 0.053656, tol(6));
    // Likelihood ratio of function 2: 0.15176290, F 7.45 on 3 and 4 df, p 0.0409.
    near('lambda 2', r.tests[1].lambda, 0.1517629, tol(8));
    near('F 2', r.tests[1].f, 7.45, tol(2));
    same('df1 2', r.tests[1].df1, 3);
    same('df2 2', r.tests[1].df2, 4);
    near('p (F) 2', r.tests[1].pf, 0.0409, tol(4));
    // Linear discriminant functions (columns: groups 1 to 3; rows PERF, INFO, VERBEXP, AGE, constant).
    const CF = [
      [1.9242, 0.58704, 1.36552],
      [-17.56221, -8.69921, -10.587],
      [5.54585, 4.11679, 2.97278],
      [0.98723, 5.01749, 2.91135],
      [-137.81247, -71.28575, -71.2417],
    ];
    CF.forEach((row, i) =>
      row.forEach((v, j) => near(`classification ${i},${j}`, r.classification[i][j], v, tol(5))),
    );
    // (Box's test is not defined: each group has fewer cases than predictors plus one)
    expect(r.box, 'Box').toBeUndefined();
  });

  it('refuses, in words, what the analysis cannot do', async () => {
    const one: Dataset = {
      ...data,
      cols: [Float64Array.from({ length: 9 }, () => 1), ...data.cols.slice(1)],
    };
    await expect(discrimR(one, input)).rejects.toThrow('at least two groups');
    // (three cases per group and four predictors: each group's own covariance matrix is singular)
    await expect(discrimR(data, { ...input, rule: 'quadratic' })).rejects.toThrow('quadratic rule');
    const twice: Dataset = {
      ...data,
      names: [...data.names, 'PERF2'],
      cols: [...data.cols, Float64Array.from(data.cols[1], (x) => 2 * x)],
    };
    await expect(
      discrimR(twice, { ...input, predictors: [...input.predictors, 'PERF2'] }),
    ).rejects.toThrow('linearly dependent');
  });

  it('writes a script that runs on its own', async () => {
    const s = await discrimScriptR(data, input);
    expect(s).toContain('discrim <- function(X, g, priors, rule, loo)');
    expect(s).toContain('priors = "equal", rule = "linear", loo = TRUE');
  });
});

describe('Tabachnick & Fidell (2013), section 9.7: discriminant analysis of work status by attitudes (SAS DISCRIM, Tables 9.6 and 9.8)', () => {
  it('canonical correlations, Rao’s F, structure, centroids, Box’s test, and the quadratic classification with leave-one-out', async () => {
    // (the home-screen example: its card's options from the example, its data from the book's file)
    const id = 'tabachnick-ch9-discrim';
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
    exampleCheck(id, {
      title: ex.title,
      method: 'Basic statistics',
      packages: ['stats'],
      definition: ex,
    });
    against({
      label:
        'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 9.7, Tables 9.6 and 9.8: the SAS DISCRIM output printed in the book',
      url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
      level: 'published',
    });
    const input = panelPreset(ex.panel!) as unknown as DiscrimInput;
    expect(input).toEqual({
      group: 'WORKSTAT',
      predictors: ['CONTROL', 'ATTMAR', 'ATTROLE', 'ATTHOUSE'],
      priors: 'proportional',
      rule: 'quadratic',
      crossValidate: true,
    });
    expect(ex.data.remote).toBe(TABACHNICK_DISCRIM);
    const r = await discrimR(exampleTestData(ex)!, input);
    same('N', r.n, 456);
    expect(r.groupN, 'group sizes').toEqual([239, 136, 81]);
    near('prior 1', r.prior[0], 0.52412, tol(5));
    // Canonical correlations, adjusted, approximate standard errors.
    const F = [
      [0.266987, 0.245497, 0.043539],
      [0.184365, 0.182794, 0.045287],
    ];
    F.forEach(([canr, adjusted, se], j) => {
      near(`canonical r ${j + 1}`, r.functions[j].canr, canr, tol(6));
      near(`adjusted ${j + 1}`, r.functions[j].adjusted!, adjusted, tol(6));
      near(`SE ${j + 1}`, r.functions[j].se, se, tol(6));
    });
    // Likelihood ratios 0.89715033 and 0.96600937; F 6.27 on 8 and 900, 5.29 on 3 and 451.
    near('lambda 1', r.tests[0].lambda, 0.89715033, tol(8));
    near('lambda 2', r.tests[1].lambda, 0.96600937, tol(8));
    near('F 1', r.tests[0].f, 6.27, tol(2));
    near('F 2', r.tests[1].f, 5.29, tol(2));
    same('df1 1', r.tests[0].df1, 8);
    same('df2 1', r.tests[0].df2, 900);
    same('df1 2', r.tests[1].df1, 3);
    same('df2 2', r.tests[1].df2, 451);
    near('p (F) 2', r.tests[1].pf, 0.0014, tol(4));
    // Univariate F (2 and 453 df): 2.96, 9.81, 11.26, 8.91.
    [2.96, 9.81, 11.26, 8.91].forEach((f, j) =>
      near(`univariate F ${j}`, r.univariate[j].f, f, tol(2)),
    );
    // Pooled within canonical structure.
    const S = [
      [0.281678, 0.444939],
      [0.718461, 0.322992],
      [-0.639249, 0.722228],
      [0.679447, 0.333315],
    ];
    S.forEach((row, i) =>
      row.forEach((v, j) => near(`structure ${i},${j}`, r.structure[i][j], v, tol(6))),
    );
    // Class means on canonical variables.
    const C = [
      [0.1407162321, -0.1505321835],
      [-0.4160079128, 0.0539321812],
      [0.283282675, 0.3536100644],
    ];
    C.forEach((row, i) =>
      row.forEach((v, j) => near(`centroid ${i},${j}`, r.centroids[i][j], v, 1e-9)),
    );
    // Table 9.6: Box's chi-square 50.753826 on 20 df, p 0.0002.
    near('Box chi-square', r.box!.chisq, 50.753826, tol(6));
    same('Box df', r.box!.df, 20);
    near('Box p', r.box!.p, 0.0002, tol(4));
    // Quadratic rule, proportional priors: resubstitution and cross-validation (leave-one-out) counts.
    expect(r.resubstitution, 'resubstitution').toEqual([
      [184, 48, 7],
      [73, 59, 4],
      [59, 12, 10],
    ]);
    expect(r.crossValidated, 'cross-validated').toEqual([
      [179, 50, 10],
      [78, 53, 5],
      [60, 13, 8],
    ]);
  });
});

/** Every cell of a printed matrix (rows of the printed table) against the result's, to the printed decimals. */
const matrix = (what: string, got: number[][], want: number[][], decimals: number) =>
  want.forEach((row, i) =>
    row.forEach((v, j) => near(`${what} ${i + 1},${j + 1}`, got[i][j], v, tol(decimals))),
  );

describe('Tabachnick & Fidell (2013), chapter 12: canonical correlation, Table 12.1', () => {
  // Eight belly dancers: top shimmies (TS) and circles (TC), bottom shimmies (BS) and circles (BC).
  const data: Dataset = {
    names: ['TS', 'TC', 'BS', 'BC'],
    cols: [
      Float64Array.from([1, 7, 4.6, 1, 7, 7, 7, 7]),
      Float64Array.from([1, 1, 5.6, 6.6, 4.9, 7, 1, 1]),
      Float64Array.from([1, 7, 7, 1, 7, 6.4, 7, 2.4]),
      Float64Array.from([1, 1, 7, 5.9, 2.9, 3.8, 1, 1]),
    ],
  };
  const input: CancorrInput = { set1: ['TS', 'TC'], set2: ['BS', 'BC'] };

  it('Table 12.5 (SPSS CANCORR): correlations, tests, coefficients, loadings, cross loadings and redundancy', async () => {
    const r = await cancorrR(data, input);
    same('N', r.n, 8);
    matrix(
      'between-set correlation',
      r.between,
      [
        [0.758, -0.3408],
        [0.1096, 0.857],
      ],
      4,
    );
    near('canonical r 1', r.correlations[0].r, 0.914, tol(3));
    near('canonical r 2', r.correlations[1].r, 0.762, tol(3));
    const T = [
      [0.069, 12.045, 4, 0.017],
      [0.419, 3.918, 1, 0.048],
    ];
    T.forEach(([lambda, chisq, df, p], m) => {
      near(`Wilks ${m + 1}`, r.tests[m].lambda, lambda, tol(3));
      near(`chi-square ${m + 1}`, r.tests[m].chisq, chisq, tol(3));
      same(`df ${m + 1}`, r.tests[m].df, df);
      near(`p ${m + 1}`, r.tests[m].p, p, tol(3));
    });
    matrix(
      'standardized set 1',
      r.standardized1,
      [
        [-0.625, 0.797],
        [0.686, 0.746],
      ],
      3,
    );
    matrix(
      'raw set 1',
      r.raw1,
      [
        [-0.23, 0.293],
        [0.249, 0.27],
      ],
      3,
    );
    matrix(
      'standardized set 2',
      r.standardized2,
      [
        [-0.482, 0.878],
        [0.901, 0.437],
      ],
      3,
    );
    matrix(
      'raw set 2',
      r.raw2,
      [
        [-0.17, 0.309],
        [0.372, 0.18],
      ],
      3,
    );
    matrix(
      'loadings set 1',
      r.loadings1,
      [
        [-0.736, 0.677],
        [0.787, 0.617],
      ],
      3,
    );
    matrix(
      'cross loadings set 1',
      r.cross1,
      [
        [-0.673, 0.516],
        [0.719, 0.471],
      ],
      3,
    );
    matrix(
      'loadings set 2',
      r.loadings2,
      [
        [-0.436, 0.9],
        [0.876, 0.482],
      ],
      3,
    );
    matrix(
      'cross loadings set 2',
      r.cross2,
      [
        [-0.399, 0.686],
        [0.801, 0.367],
      ],
      3,
    );
    // Redundancy: each set's variance explained by its own and by the opposite variates.
    matrix(
      'redundancy',
      [r.own1, r.opposite1, r.own2, r.opposite2],
      [
        [0.58, 0.42],
        [0.485, 0.244],
        [0.479, 0.521],
        [0.4, 0.303],
      ],
      3,
    );
  });

  it('writes a script that runs on its own', async () => {
    const s = await cancorrScriptR(data, input);
    expect(s).toContain('cancorr <- function(X, Y)');
  });

  it('refuses, in words, what the analysis cannot do', async () => {
    await expect(cancorrR(data, { set1: ['TS'], set2: ['TS', 'BC'] })).rejects.toThrow('both sets');
    const twice: Dataset = {
      names: [...data.names, 'TS2'],
      cols: [...data.cols, Float64Array.from(data.cols[0], (x) => 2 * x)],
    };
    await expect(cancorrR(twice, { set1: ['TS', 'TS2'], set2: ['BS', 'BC'] })).rejects.toThrow(
      'linearly dependent',
    );
  });
});

describe('Tabachnick & Fidell (2013), section 12.6: canonical correlation of attitudes and health (SAS CANCORR, Tables 12.10 to 12.13)', () => {
  it('canonical and adjusted correlations, Rao’s F, loadings, redundancy and raw coefficients', async () => {
    // (the home-screen example: its card's options from the example, its data from the book's file)
    const id = 'tabachnick-ch12-cancorr';
    const ex = PACKAGE_EXAMPLES.find((e) => e.id === id)!;
    exampleCheck(id, {
      title: ex.title,
      method: 'Basic statistics',
      packages: ['stats'],
      definition: ex,
    });
    against({
      label:
        'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 12.6, Tables 12.10 to 12.13: the SAS CANCORR output printed in the book',
      url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
      level: 'published',
    });
    const input = panelPreset(ex.panel!) as unknown as CancorrInput;
    expect(input).toEqual({
      set1: ['esteem', 'control', 'lattmar', 'attrole'],
      set2: ['ltimedrs', 'attdrug', 'lphyheal', 'menheal', 'ldruguse'],
    });
    expect(ex.data.remote).toBe(TABACHNICK_CANON);
    const r = await cancorrR(exampleTestData(ex)!, input);
    same('N', r.n, 459);
    // Table 12.10: canonical correlations, adjusted (SAS leaves the third and fourth blank), standard errors.
    const C = [
      [0.378924, 0.357472, 0.040018],
      [0.268386, 0.255318, 0.043361],
      [0.088734, NaN, 0.046359],
      [0.034287, NaN, 0.046672],
    ];
    C.forEach(([canr, adjusted, se], j) => {
      near(`canonical r ${j + 1}`, r.correlations[j].r, canr, tol(6));
      if (!Number.isNaN(adjusted))
        near(`adjusted ${j + 1}`, r.correlations[j].adjusted!, adjusted, tol(6));
      near(`SE ${j + 1}`, r.correlations[j].se, se, tol(6));
    });
    // Likelihood ratios and Rao's F with their degrees of freedom.
    const T = [
      [0.7875437, 5.58, 20, 1493.4],
      [0.91957989, 3.2, 12, 1193.5],
      [0.99095995, 0.69, 6, 904],
      [0.99882441, 0.27, 2, 453],
    ];
    T.forEach(([lambda, f, df1, df2], m) => {
      near(`likelihood ratio ${m + 1}`, r.tests[m].lambda, lambda, tol(8));
      near(`F ${m + 1}`, r.tests[m].f, f, tol(2));
      same(`df1 ${m + 1}`, r.tests[m].df1, df1);
      near(`df2 ${m + 1}`, r.tests[m].df2, df2, tol(1));
    });
    near('p (F) 3', r.tests[2].pf, 0.6613, tol(4));
    // Table 12.11: canonical structure.
    matrix(
      'loadings VAR',
      r.loadings1,
      [
        [0.5958, 0.6005, -0.2862, -0.45],
        [0.7836, 0.1478, -0.1771, 0.5769],
        [0.7302, -0.3166, 0.4341, -0.4221],
        [-0.0937, 0.7829, 0.6045, 0.1133],
      ],
      4,
    );
    matrix(
      'loadings WITH',
      r.loadings2,
      [
        [0.1229, -0.3589, -0.8601, 0.249],
        [0.0765, 0.5593, -0.0332, 0.405],
        [0.4082, -0.0479, -0.6397, -0.5047],
        [0.9677, -0.1434, -0.1887, 0.0655],
        [0.2764, -0.5479, 0.0165, -0.0051],
      ],
      4,
    );
    // Table 12.12: standardized variance explained by their own and by the opposite canonical variables.
    matrix(
      'redundancy',
      [r.own1, r.opposite1, r.own2.slice(0, 4), r.opposite2.slice(0, 4)],
      [
        [0.3777, 0.2739, 0.1668, 0.1816],
        [0.0542, 0.0197, 0.0013, 0.0002],
        [0.2401, 0.1529, 0.2372, 0.097],
        [0.0345, 0.011, 0.0019, 0.0001],
      ],
      4,
    );
    // Table 12.13: raw coefficients of the first two variates.
    matrix(
      'raw VAR',
      r.raw1.map((row) => row.slice(0, 2)),
      [
        [0.0619490461, 0.1551478815],
        [0.465185442, 0.0213951395],
        [3.4017147794, -2.916036329],
        [-0.012933183, 0.0919237888],
      ],
      6,
    );
    matrix(
      'raw WITH',
      r.raw2.map((row) => row.slice(0, 2)),
      [
        [-0.64318212, -0.925366063],
        [0.0396639542, 0.6733109169],
        [0.2081929915, 2.1591824353],
        [0.2563584017, 0.0085859621],
        [-0.122004514, -1.693255583],
      ],
      6,
    );
  });
});
