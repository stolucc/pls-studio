// Pek & MacCallum (2011), Multivariate Behavioral Research 46(2): 202–228, https://dx.doi.org/10.1080/00273171.2011.561068,
// the industrialization and democracy example (Bollen's 75 countries, lavaan's PoliticalDemocracy). Model C: ind60
// affects dem60 and dem65, dem60 affects dem65, the three later loadings equal over the years, each democracy
// indicator's errors covarying over time and the two common-source pairs (y2–y4, y6–y8) covarying; Model D drops the
// two common-source covariances. Case influence on χ² is χ² minus χ² without the case (positive: removing the case
// improves fit). Printed to three decimals; the authors used Mplus, R and SAS.
// Two slips in the paper, settled by its own figures and page images: the text gives MD45 = 21.229 and MD68 = 21.766,
// but Figure 6 plots case 45 at about 21.8 and case 68 at about 21.2 (the values below); and it calls case 14 a "good"
// case for Model D although its Δχ² is +4.741, a bad case by the paper's own rule. Model C's χ² is 40.170 in the paper
// (Mplus) and 40.179 in lavaan; the paper's C–D difference, 13.704, is 53.874 − 40.170.
// The paper counts nine cases with Δχ² ≤ −1.884 for Model D; lavaan finds ten, two of them just past the cutoff
// (−1.894 and −1.900), so the count is not checked.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { near, same } from '../validation/record';
import { rCall } from './bridge';
import { estimateCbLavaan } from './lavaan';
import { influenceR } from './screen';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const F = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const cov = (a: string, b: string) => ({ kind: 'indicator' as const, a, b });

const modelD: ModelSpec = {
  constructs: [
    F('ind60', ['x1', 'x2', 'x3']),
    { ...F('dem60', ['y1', 'y2', 'y3', 'y4']), loadingLabels: { y2: 'a', y3: 'b', y4: 'c' } },
    { ...F('dem65', ['y5', 'y6', 'y7', 'y8']), loadingLabels: { y6: 'a', y7: 'b', y8: 'c' } },
  ],
  paths: [
    { from: 'ind60', to: 'dem60' },
    { from: 'ind60', to: 'dem65' },
    { from: 'dem60', to: 'dem65' },
  ],
  covariances: [cov('y1', 'y5'), cov('y2', 'y6'), cov('y3', 'y7'), cov('y4', 'y8')],
};
const modelC: ModelSpec = {
  ...modelD,
  covariances: [...modelD.covariances!, cov('y2', 'y4'), cov('y6', 'y8')],
};

let pd: Dataset;
beforeAll(async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'PoliticalDemocracy', na: [] },
    'lavaan',
  );
  pd = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
});

describe('Pek & MacCallum (2011), industrialization and democracy', () => {
  it('fits Models C and D as printed', async () => {
    const c = await estimateCbLavaan(pd, modelC, 'casewise', 'ML');
    const d = await estimateCbLavaan(pd, modelD, 'casewise', 'ML');
    same('Model C df', c.fit.df, 38);
    near('Model C χ² (Mplus 40.170, lavaan 40.179)', c.fit.chisq, 40.17, 0.01);
    same('Model D df', d.fit.df, 40);
    near('Model D χ²', d.fit.chisq, 53.874, 0.0005);
  }, 600_000);

  it('gives the cases’ Mahalanobis distances and influence on χ²', async () => {
    const c = await influenceR(pd, modelC, 'casewise', 'ML', 'exact');
    const d = await influenceR(pd, modelD, 'casewise', 'ML', 'exact');
    same('cases', c.rows.length, 75);
    const at = (r: typeof c, row: number) => r.rows.indexOf(row);
    // Mahalanobis distances (Figure 6 and the text)
    near('MD of case 45', c.md[at(c, 45)], 21.766, 0.0005);
    near('MD of case 68', c.md[at(c, 68)], 21.229, 0.0005);
    near('MD of case 74', c.md[at(c, 74)], 10.868, 0.0005);
    near('MD of case 14', c.md[at(c, 14)], 15.783, 0.0005);
    // Model C: case 74 the largest absolute influence, −4.282; case 14 −0.384
    const largest = (r: typeof c) =>
      r.rows[r.chisq.reduce((k, v, i) => (Math.abs(v) > Math.abs(r.chisq[k]) ? i : k), 0)];
    same('Model C: most influential case', largest(c), 74);
    near('Model C: Δχ² of case 74', c.chisq[at(c, 74)], -4.282, 0.0005);
    near('Model C: Δχ² of case 14', c.chisq[at(c, 14)], -0.384, 0.0005);
    // Model D: case 14 the largest, +4.741; removing case 45 gives χ²(39) = 58.549
    same('Model D: most influential case', largest(d), 14);
    near('Model D: Δχ² of case 14', d.chisq[at(d, 14)], 4.741, 0.0005);
    near('Model D: χ² without case 45', 53.874 - d.chisq[at(d, 45)], 58.549, 0.001);
    expect(d.chisq[at(d, 45)]).toBeLessThan(-1.884);
  }, 900_000);
});
