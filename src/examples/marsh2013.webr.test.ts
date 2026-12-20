// Marsh, Wen, Hau & Nagengast (2013), "Structural equation models of latent interaction and quadratic effects", in
// Hancock & Mueller (eds.), Structural Equation Modeling: A Second Course, 2nd ed., ch. 7: the unconstrained
// product-indicator models fitted from the chapter's covariance matrices (Appendix A: interaction, 12 centred
// indicators and matched-pair products, N = 500; Appendix C: quadratic, 9 indicators and squares, N = 852), LISREL ML
// (N − 1: the Wishart likelihood). The printed estimates (pp. 287–288 and 296) and the appropriately standardised
// interaction of Eq. 7.17 (Wen, Marsh & Hau 2010), which the app shows under a latent interaction
// (CbTabs.appropriateStd). The chapter's quadratic fit (χ² 79.4 on 37 df, p. 296) is not that of Appendix C's model,
// which has 24 df: it is not checked. Run with npm run test:webr.

import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { appropriateStd } from '../components/results/CbTabs';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

function full(lower: number[], p: number): number[][] {
  const S = Array.from({ length: p }, () => Array<number>(p).fill(0));
  let k = 0;
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      S[i][j] = lower[k];
      S[j][i] = lower[k];
      k++;
    }
  return S;
}

// Appendix A (the LISREL CM, y1–y3 then x1–x9; x7–x9 are the products x1x4, x2x5, x3x6)
const INTERACTION = full(
  [
    1.9362, 0.6664, 0.9363, 0.5991, 0.4335, 0.9684, 0.5106, 0.2877, 0.3067, 1.8971, 0.4827, 0.2608,
    0.256, 0.6728, 1.0402, 0.8178, 0.5522, 0.4922, 1.4394, 0.9241, 4.0012, 0.4873, 0.3966, 0.2746,
    0.366, 0.3398, 0.6222, 2.0911, 1.0671, 0.7344, 0.4734, 0.7716, 0.7487, 1.1362, 2.3343, 9.2078,
    0.3688, 0.2843, 0.1974, 0.2153, 0.1965, 0.3602, 0.7304, 1.555, 0.9738, 0.0988, 0.037, 0.1454,
    0.1564, 0.0298, 0.1404, -0.226, -0.4774, -0.1191, 4.3955, 0.2236, 0.1683, 0.2383, 0.0668,
    0.1214, 0.3113, -0.0831, -0.2714, -0.0833, 1.731, 10.3695, 0.2675, 0.1306, 0.0688, -0.0493,
    -0.0973, -0.0883, -0.0241, 0.1225, -0.0009, 1.492, 2.1844, 5.0454,
  ],
  12,
);
// Appendix C
const QUADRATIC = full(
  [
    0.693, 0.472, 0.661, 0.418, 0.43, 0.695, 0.335, 0.352, 0.339, 1.075, 0.299, 0.328, 0.318, 0.74,
    0.925, 0.301, 0.313, 0.311, 0.749, 0.662, 0.98, -0.269, -0.265, -0.275, -0.117, -0.125, -0.131,
    2.187, -0.181, -0.191, -0.186, -0.109, -0.1, -0.066, 1.002, 1.729, -0.224, -0.24, -0.196,
    -0.122, -0.069, -0.123, 0.993, 0.74, 1.805,
  ],
  9,
);

const factor = (name: string, indicators: string[]) => ({
  name,
  mode: 'A' as const,
  type: 'factor' as const,
  indicators,
});

it('interaction: the unconstrained approach’s estimates and the appropriately standardised interaction (pp. 287–288)', async () => {
  const names = ['y1', 'y2', 'y3', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x1x4', 'x2x5', 'x3x6'];
  const data: Dataset = { names, cols: [], moments: { S: INTERACTION, n: 500 } };
  const spec: ModelSpec = {
    constructs: [
      factor('eta', ['y1', 'y2', 'y3']),
      factor('k1', ['x1', 'x2', 'x3']),
      factor('k2', ['x4', 'x5', 'x6']),
      factor('k1k2', ['x1x4', 'x2x5', 'x3x6']),
    ],
    paths: [
      { from: 'k1', to: 'eta' },
      { from: 'k2', to: 'eta' },
      { from: 'k1k2', to: 'eta' },
    ],
    likelihood: 'wishart',
  };
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  const at = (lhs: string, op: string, rhs: string) =>
    r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;
  same('df', r.fit.df, 48);
  const T = 0.0005 + 1e-9;
  near('γ1', at('eta', '~', 'k1').est, 0.429, T);
  near('γ2', at('eta', '~', 'k2').est, 0.319, T);
  near('γ3', at('eta', '~', 'k1k2').est, 0.137, T);
  near('φ11', at('k1', '~~', 'k1').est, 0.951, T);
  near('φ22', at('k2', '~~', 'k2').est, 1.106, T);
  near('φ33', at('k1k2', '~~', 'k1k2').est, 1.223, T);
  near('γ′1 (standardised)', at('eta', '~', 'k1').std, 0.423, T);
  near('γ′2 (standardised)', at('eta', '~', 'k2').std, 0.338, T);
  near('γ′3 (standardised)', at('eta', '~', 'k1k2').std, 0.153, T);
  const g3 = appropriateStd(
    { estimates: r.estimates, constructs: ['k1k2'], interaction: undefined },
    { construct: 0, from: 'k1', moderator: 'k2', to: 'eta' },
  );
  near('γ″3 (Eq. 7.17)', g3!, 0.142, T);
}, 300_000);

it('quadratic: the linear and quadratic effects, their z values and R² (p. 296)', async () => {
  const names = ['y1', 'y2', 'y3', 'x1', 'x2', 'x3', 'x1x1', 'x2x2', 'x3x3'];
  const data: Dataset = { names, cols: [], moments: { S: QUADRATIC, n: 852 } };
  const spec: ModelSpec = {
    constructs: [
      factor('eta', ['y1', 'y2', 'y3']),
      factor('k', ['x1', 'x2', 'x3']),
      factor('kk', ['x1x1', 'x2x2', 'x3x3']),
    ],
    paths: [
      { from: 'k', to: 'eta' },
      { from: 'kk', to: 'eta' },
    ],
    likelihood: 'wishart',
  };
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  const at = (lhs: string, op: string, rhs: string) =>
    r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;
  same('df', r.fit.df, 24);
  near('γ1', at('eta', '~', 'k').est, 0.391, 0.0005 + 1e-9);
  near('SE of γ1', at('eta', '~', 'k').se!, 0.028, 0.0005 + 1e-9);
  near('z of γ1', at('eta', '~', 'k').z!, 14.2, 0.005 + 1e-9);
  near('γ2', at('eta', '~', 'kk').est, -0.164, 0.0005 + 1e-9);
  near('SE of γ2', at('eta', '~', 'kk').se!, 0.023, 0.0005 + 1e-9);
  near('z of γ2', at('eta', '~', 'kk').z!, -7.21, 0.005 + 1e-9);
  near('R² of eta', r.r2Constructs[r.constructs.indexOf('eta')]!, 0.399, 0.0005 + 1e-9);
}, 300_000);
