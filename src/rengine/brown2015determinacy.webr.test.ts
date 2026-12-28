// Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.), chapter 2, Table 2.2: one factor
// (depression) of four indicators, N = 300, from the printed correlation matrix. Mplus (OUTPUT: FSDETERMINACY)
// prints the factor determinacy .940, and the standardised loadings are .828, .841, .788 and .752. ML depends on the
// data through their moments alone, so the card runs on 300 rows with that correlation matrix exactly; lavaan's
// results through the app and the built-in engine both give the printed values.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/brown2015determinacy (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import type { ModelSpec } from '../engine/types';
import { near } from '../validation/record';
import { asDataset, exactCorrelation } from './exactCorrelation';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

it('Brown (2015) Table 2.2: factor determinacy .940 and the loadings as Mplus prints them', async () => {
  const names = ['O1', 'O2', 'O3', 'O4'];
  const R = [
    [1, 0.7, 0.65, 0.62],
    [0.7, 1, 0.66, 0.63],
    [0.65, 0.66, 1, 0.6],
    [0.62, 0.63, 0.6, 1],
  ];
  const data = asDataset(names, exactCorrelation(R, 300));
  const spec: ModelSpec = {
    constructs: [{ name: 'Depression', mode: 'A', type: 'factor', indicators: names }],
    paths: [],
  };
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  near('factor determinacy (lavaan)', r.proxies![0]!.determinacy, 0.94, 0.0005);
  const own = estimateCb(data, spec, 'casewise', 'ML');
  near('factor determinacy (built-in engine)', own.proxies![0]!.determinacy, 0.94, 0.0005);
  [0.828, 0.841, 0.788, 0.752].forEach((v, i) =>
    near(`standardised loading O${i + 1}`, r.stdLoadings[i], v, 0.0005),
  );
}, 300_000);
