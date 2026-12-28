// Sanchez, G. (2013). PLS Path Modeling with R. Trowchez Editions (CC BY-NC-SA 3.0), chapter 9: REBUS-PLS on plspm's
// futbol data (60 European football teams, 2009-10): Attack (GSH GSA SSH SSA) and Defense (CSH CSA NGCH NGCA) on
// Success (WMH WMA), centroid scheme, three classes, stop criterion 0.005, at most 100 iterations. Printed, pp. 190–191:
//   GoF of the global model 0.7998; REBUS: 12 iterations, rate of unit change 0, Group Quality Index 0.8251
//   classes of 18, 22 and 20 teams
//   Attack -> Success   0.5194  0.6402  0.6881
//   Defense -> Success  0.5731  0.5082  0.3654
//   loadings GSH 0.8806 0.8953 0.9167, ..., WMA 0.9039 0.8740 0.9426
//   R² of Success 0.9447 0.9721 0.9882; GoF 0.8210 0.7816 0.9075
// Run with WEBR_TESTS=1 npx vitest run src/rengine/sanchez2013 (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { near, same } from '../validation/record';
import { rCall } from './bridge';
import { rebusR } from './segment';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ATTACK = ['GSH', 'GSA', 'SSH', 'SSA'];
const DEFENSE = ['CSH', 'CSA', 'NGCH', 'NGCA'];
const SUCCESS = ['WMH', 'WMA'];
const SPEC: ModelSpec = {
  constructs: [
    { name: 'Attack', type: 'factor', mode: 'A', indicators: ATTACK },
    { name: 'Defense', type: 'factor', mode: 'A', indicators: DEFENSE },
    { name: 'Success', type: 'factor', mode: 'A', indicators: SUCCESS },
  ],
  paths: [
    { from: 'Attack', to: 'Success' },
    { from: 'Defense', to: 'Success' },
  ],
};

it('Sanchez (2013), chapter 9: REBUS-PLS with three classes on the futbol data, as printed', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'plspm', name: 'futbol', na: [] },
    'plspm',
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
  const r = await rebusR(
    data,
    SPEC,
    {
      scheme: 'centroid' as const,
      consistent: false,
      tolerance: 1e-6,
      maxIter: 100,
      missing: 'casewise' as const,
    },
    { classes: [3], stopCrit: 0.005, iterMax: 100, seed: 1 },
  );
  same('N', r.n, 60);
  near('GoF of the global model', r.globalGof, 0.7998, 5e-5);
  const m = r.models.find((x) => x.k === 3)!;
  near('Group Quality Index', m.gqi, 0.8251, 5e-5);
  same('iterations', m.iterations, 12);
  same('rate of unit change', m.changeRate, 0);
  same('class sizes', m.sizes.join(' '), '18 22 20');
  const path = (from: string) => m.paths.find((p) => p.from === from)!.byClass;
  const printedPaths: [string, number[]][] = [
    ['Attack', [0.5194, 0.6402, 0.6881]],
    ['Defense', [0.5731, 0.5082, 0.3654]],
  ];
  for (const [from, want] of printedPaths)
    want.forEach((v, c) => near(`${from} -> Success, class ${c + 1}`, path(from)[c], v, 5e-5));
  const printedLoadings: [string, number[]][] = [
    ['GSH', [0.8806, 0.8953, 0.9167]],
    ['GSA', [0.9235, 0.8496, 0.953]],
    ['SSH', [0.6509, 0.7881, 0.8269]],
    ['SSA', [0.823, 0.6664, 0.8665]],
    ['CSH', [0.8326, 0.8046, 0.8712]],
    ['CSA', [0.6878, 0.5815, 0.9469]],
    ['NGCH', [0.7975, 0.6153, 0.9375]],
    ['NGCA', [0.8723, 0.7049, 0.847]],
    ['WMH', [0.9045, 0.8844, 0.9454]],
    ['WMA', [0.9039, 0.874, 0.9426]],
  ];
  for (const [ind, want] of printedLoadings) {
    const got = m.loadings.find((l) => l.indicator === ind)!.byClass;
    want.forEach((v, c) => near(`loading ${ind}, class ${c + 1}`, got[c], v, 5e-5));
  }
  [0.9447, 0.9721, 0.9882].forEach((v, c) =>
    near(`R² of Success, class ${c + 1}`, m.r2.Success[c], v, 5e-5),
  );
  [0.821, 0.7816, 0.9075].forEach((v, c) => near(`GoF, class ${c + 1}`, m.gof[c], v, 5e-5));
}, 900_000);
