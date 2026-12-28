// Lai's pinsearch vignette "Confidence Intervals for dMACS" (CRAN, pinsearch 0.1.7): Holzinger & Swineford's three
// factors in the Pasteur and Grant-White schools under strict invariance (loadings, intercepts and residual
// variances equal), with the intercepts of x3 and x7 freed by pinSearch(type = "residuals"). The vignette prints
// the partial model's chi-square (147.260 on 67 df) and dMACS for x3 (0.4866004) and x7 (0.4161171).
//
// pinsearch is an implementation independent of the app's (its own code, by another author). Two conventions
// differ and are converted, not tolerated:
// - The pooled item SD: pinsearch weights the groups' ML variances (divisor n) by n, sum n_g S_g / N, which is
//   sum (n_g - 1) s_g^2 / N; Nye & Drasgow's equation 3, the app's, divides by N - 2. So the app's SD is
//   pinsearch's times sqrt(N / (N - 2)) and its dMACS pinsearch's times sqrt((N - 2) / N).
// - The latent distribution: pinsearch integrates over the first group's (Pasteur's), the app over the focal
//   group's. With the loadings held equal the integrand is the intercepts' squared difference, the same for any
//   latent distribution, so no conversion is needed here.

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { categoriesOf } from '../io';
import type { CbCall } from './cbExtras';
import { rCall } from './bridge';
import { dmacsR } from './invariance';
import { estimateCbLavaan } from './lavaan';
import { near, same } from '../validation/record';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const F = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});

let hs: Dataset;
beforeAll(async () => {
  const raw = await rCall<{
    names: string[];
    cols: (number | null)[][];
    levels?: Record<string, string[]>;
  }>('ps_dataset', { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] }, 'lavaan');
  hs = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    ...categoriesOf(raw.levels),
  };
}, 900_000);

describe('Lai (pinsearch vignette): dMACS of the partial strict-invariance model of Holzinger & Swineford by school', () => {
  it('x3 and x7 intercepts free: chi-square 147.260 on 67 df, dMACS 0.4866004 and 0.4161171 (pinsearch’s pooled SD)', async () => {
    const spec: ModelSpec = {
      constructs: [
        F('visual', ['x1', 'x2', 'x3']),
        F('textual', ['x4', 'x5', 'x6']),
        F('speed', ['x7', 'x8', 'x9']),
      ],
      paths: [],
      multigroup: {
        column: 'school',
        invariance: 'strict',
        free: [
          { kind: 'intercept', indicator: 'x3' },
          { kind: 'intercept', indicator: 'x7' },
        ],
      },
    };
    const call: CbCall = {
      data: hs,
      spec,
      missing: 'casewise',
      estimator: 'ML',
      interaction: 'product',
    };

    const fit = await estimateCbLavaan(hs, spec, 'casewise', 'ML');
    near('χ² of the partial strict model', fit.fit!.chisq, 147.26, 5e-4);
    same('df', fit.fit!.df, 67);

    const r = await dmacsR(call, { reference: null, sd: 'pooled' });
    same('warnings', r.warnings.join(' | '), '');
    same('reference group (the first, as in pinsearch)', r.reference, 'Pasteur');
    same('groups', r.groups.join(' '), 'Pasteur Grant-White');
    same('n', r.n.join(' '), '156 145');
    same(
      'items with an effect',
      r.items
        .filter((x) => x.dmacs > 1e-8)
        .map((x) => x.item)
        .join(' '),
      'x3 x7',
    );
    const N = 156 + 145;
    const toPinsearch = Math.sqrt(N / (N - 2));
    const printed: Record<string, number> = { x3: 0.4866004, x7: 0.4161171 };
    for (const [item, value] of Object.entries(printed)) {
      const got = r.items.find((x) => x.item === item)!;
      // (printed to 7 decimals; webR's optimiser agrees with desktop R to ~1e-6)
      near(`${item}: dMACS on pinsearch’s pooled SD`, got.dmacs * toPinsearch, value, 2e-6);
    }
  }, 900_000);
});
