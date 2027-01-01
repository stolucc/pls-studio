// Cai, L., & Lee, T. (2009). Covariance structure model fit testing under missing data: An application of the
// supplemented EM algorithm. Multivariate Behavioral Research, 44(2), 281–304, section "Confirmatory Factor Model"
// (pp. 297–299): Mardia, Kent & Bibby's open-book/closed-book scores (N = 88), a correlated two-factor model
// (mechanics and vectors; algebra, analysis and statistics). Following Yuan & Bentler (2000), the last three scores
// are set missing when the first two sum to less than 80 (28 cases). The two-stage (EM then ML) estimator gives the
// naive statistic T_F = 11.92 (p = .02) and their residual-based statistic T_B = 5.82 (p = .21), 4 df; complete
// data: T_F = 2.07. Table 6 prints the loadings 11.79, 10.67, 10.47, 13.67 and 14.44 (factor variances 1).
//
// T_B is Savalei & Bentler's (2009) residual-based statistic, which the app reports for the two-stage approach.
// Their T_F uses N − 1 (the app's ML chi-square, N, times 87/88). Their Supplemented EM standard errors are a
// numerical approximation and are not compared. Data: src/engine/__fixtures__/missing/mkb-openclosed-README.md.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const scores = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'missing', 'mkb-openclosed.json'),
    'utf8',
  ),
) as Record<'mec' | 'vec' | 'alg' | 'ana' | 'sta', number[]>;

/** The scores with algebra, analysis and statistics missing when mechanics + vectors < 80 (complete: all kept). */
function data(withMissing: boolean): Dataset {
  const names = ['mec', 'vec', 'alg', 'ana', 'sta'] as const;
  const gone = scores.mec.map((m, i) => withMissing && m + scores.vec[i] < 80);
  return {
    names: [...names],
    cols: names.map((v) =>
      Float64Array.from(scores[v], (x, i) => (gone[i] && v !== 'mec' && v !== 'vec' ? NaN : x)),
    ),
  };
}

const F = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  scaling: 'variance' as const,
});
const spec: ModelSpec = {
  constructs: [F('closed', ['mec', 'vec']), F('open', ['alg', 'ana', 'sta'])],
  paths: [],
  covariances: [{ a: 'closed', b: 'open', kind: 'construct' }] as ModelSpec['covariances'],
};

describe('Cai & Lee (2009): the two-stage approach on the open-book/closed-book data', () => {
  const source = () =>
    cite({
      label:
        'Cai, L., & Lee, T. (2009). Covariance structure model fit testing under missing data: An application of the supplemented EM algorithm. Multivariate Behavioral Research, 44(2), 281–304, pp. 297–299 and Table 6: the two-factor model of the open-book/closed-book data with 28 cases missing on three scores',
      url: 'https://dx.doi.org/10.1080/00273170902794255',
    });

  it('complete data: T_F = 2.07 with N − 1', async () => {
    source();
    const r = await estimateCbLavaan(data(false), spec, 'casewise', 'ML');
    expect(r.fit.df).toBe(4);
    near('complete-data T_F (N − 1)', (r.fit.chisq * 87) / 88, 2.07, 0.005);
  }, 900_000);

  it('two-stage: T_F 11.92, the residual-based T_B 5.82 (p .21) and the loadings of Table 6', async () => {
    source();
    const d = data(true);
    expect(Array.from(d.cols[2]).filter(Number.isNaN).length).toBe(28);
    const r = await estimateCbLavaan(d, spec, 'twostage', 'ML');
    expect(r.fit.df).toBe(4);
    near('T_F (N − 1)', (r.fit.chisq * 87) / 88, 11.92, 0.005);
    near('T_B, the residual-based statistic', r.fit.tsResChisq!, 5.82, 0.005);
    near('its p value', r.fit.tsResP!, 0.21, 0.005);
    const loading = (ind: string) => r.estimates.find((e) => e.op === '=~' && e.rhs === ind)!.est;
    for (const [ind, want] of [
      ['mec', 11.79],
      ['vec', 10.67],
      ['alg', 10.47],
      ['ana', 13.67],
      ['sta', 14.44],
    ] as const) {
      near(`loading of ${ind}`, loading(ind), want, 0.005);
    }
  }, 900_000);
});
