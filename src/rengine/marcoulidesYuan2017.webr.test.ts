// Marcoulides & Yuan (2017), "New ways to evaluate goodness of fit: a note on using equivalence testing to assess
// structural equation models", Structural Equation Modeling 24(1), 148–153: the illustrative example. A one-factor
// and a two-factor CFA of 12 variables (N = 600; Table 1's covariance matrix), and the T-size RMSEA and CFI of
// equivalence testing (Yuan et al. 2016) with their adjusted cutoffs, as the authors' R programs print them.
// The dynamic fit card's equivTest (dynamic::equivTest) gives them to the 3 decimals it reports. Table 1 is printed
// to 3 decimals, so χ² comes out 140.103 and 58.410 where Mplus on the raw data gave 140.089 and 58.374; at 3
// decimals the T-size indices and cutoffs are the same.
// Paper slip: for the one-factor model the program's output prints CFI_e92 = 0.8904456 but the summary line under it
// reads "–mediocre– 0.891" (0.8904456 rounds to 0.890; the two-factor model's 0.8905432 is the 0.891).
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near, same } from '../validation/record';
import type { CbCall } from './cbExtras';
import { dfiR } from './dfi';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

// Table 1, lower triangle by rows
const LOWER = [
  [1.321],
  [0.443, 1.41],
  [0.283, 0.507, 1.485],
  [0.379, 0.526, 0.542, 1.547],
  [0.462, 0.466, 0.411, 0.527, 1.524],
  [0.316, 0.392, 0.37, 0.418, 0.496, 1.441],
  [0.392, 0.404, 0.352, 0.481, 0.478, 0.387, 1.422],
  [0.404, 0.342, 0.389, 0.449, 0.426, 0.391, 0.405, 1.566],
  [0.398, 0.493, 0.437, 0.45, 0.447, 0.48, 0.412, 0.657, 1.646],
  [0.313, 0.423, 0.372, 0.379, 0.398, 0.3, 0.351, 0.538, 0.599, 1.675],
  [0.374, 0.448, 0.359, 0.368, 0.348, 0.404, 0.335, 0.591, 0.608, 0.659, 1.63],
  [0.381, 0.486, 0.387, 0.359, 0.37, 0.438, 0.371, 0.556, 0.69, 0.529, 0.64, 1.673],
];
const S = LOWER.map((_, i) => LOWER.map((__, j) => (j <= i ? LOWER[i][j] : LOWER[j][i])));
const names = LOWER.map((_, i) => `y${i + 1}`);
const data: Dataset = { names, cols: [], moments: { S, n: 600 } };

const F = (name: string, inds: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
});
const call = (spec: ModelSpec): CbCall => ({
  data,
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const run = (spec: ModelSpec) =>
  dfiR(call(spec), {
    fn: 'equivTest',
    reps: 500, // unused by equivTest (no simulations)
    estimator: '',
    scale: 'normal',
    mad: [],
    rule: 'package',
  });
const num = (s: string) => Number(s.replace(/^(-?)\./, '$10.'));
const bins = (lines: string[]) => lines.flatMap((l) => (l.match(/-?\d*\.\d+/g) ?? []).map(num));

describe('Marcoulides & Yuan (2017): equivalence testing of a one- and a two-factor CFA', () => {
  const paper = () =>
    cite({
      label:
        'Marcoulides, K. M., & Yuan, K.-H. (2017). New ways to evaluate goodness of fit: a note on using equivalence testing to assess structural equation models. Structural Equation Modeling, 24(1), 148–153: the illustrative example (Tables 1–3 and the R output)',
      url: 'https://dx.doi.org/10.1080/10705511.2016.1225260',
    });

  it('the one-factor model: T-size RMSEA .06215945, T-size CFI .8995516', async () => {
    paper();
    const r = await run({ constructs: [F('f', names)], paths: [] });
    const e = r.equiv!;
    near('T-size RMSEA', num(e.rmsea), 0.06215945, 6e-4);
    near('T-size CFI', num(e.cfi), 0.8995516, 6e-4);
    // the adjusted cutoffs: RMSEA_e01, e05, e08, e10 and CFI_e90, e92, e95, e99 as the R programs print them
    const rm = [...new Set(bins(e.rmseaBins))].sort((a, b) => a - b);
    const cf = [...new Set(bins(e.cfiBins))].sort((a, b) => a - b);
    [0.02828466, 0.06034854, 0.08933914, 0.1090103].forEach((v, i) =>
      near(`RMSEA cutoff ${i + 1}`, rm[i], v, 6e-4),
    );
    [0.8665537, 0.8904456, 0.9270826, 0.9776777].forEach((v, i) =>
      near(`CFI cutoff ${i + 1}`, cf[i], v, 6e-4),
    );
    expect(rm).toHaveLength(4);
    expect(cf).toHaveLength(4);
  }, 600_000);

  it('the two-factor model: T-size RMSEA .02979863, T-size CFI .9749579', async () => {
    paper();
    const r = await run({
      constructs: [F('f1', names.slice(0, 7)), F('f2', names.slice(7))],
      paths: [],
    });
    const e = r.equiv!;
    near('T-size RMSEA', num(e.rmsea), 0.02979863, 6e-4);
    near('T-size CFI', num(e.cfi), 0.9749579, 6e-4);
    const rm = [...new Set(bins(e.rmseaBins))].sort((a, b) => a - b);
    const cf = [...new Set(bins(e.cfiBins))].sort((a, b) => a - b);
    [0.02841816, 0.06045401, 0.08943186, 0.1090959].forEach((v, i) =>
      near(`RMSEA cutoff ${i + 1}`, rm[i], v, 6e-4),
    );
    [0.8666568, 0.8905432, 0.9271362, 0.9777262].forEach((v, i) =>
      near(`CFI cutoff ${i + 1}`, cf[i], v, 6e-4),
    );
    same('bins', rm.length + cf.length, 8);
  }, 600_000);
});
