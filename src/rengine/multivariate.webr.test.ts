// The classical multivariate cards (R/multivariate.R) against the output Tabachnick & Fidell (2013) print: chapter 9,
// discriminant function analysis, the small-sample example (Table 9.1; SPSS DISCRIMINANT, Table 9.3, and SAS DISCRIM,
// Table 9.4) and the large example (section 9.7, the book's SPSS file without its two outliers; SAS DISCRIM, Tables 9.6
// and 9.8).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { TABACHNICK_DISCRIM } from '../examples/remote/source';
import { exampleTestData } from '../examples/testData';
import { PACKAGE_EXAMPLES, panelPreset } from '../examples/packages';
import { against, example as exampleCheck, near, same } from '../validation/record';
import { discrimR, discrimScriptR, type DiscrimInput } from './multivariate';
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
