// Allison, P. D., Williams, R., & Moral-Benito, E. (2017). Maximum likelihood for cross-lagged panel models with
// fixed effects. Socius, 3, 1–17. https://dx.doi.org/10.1177/2378023117710578
//
// The empirical example (Table 1, ML-SEM columns, with the fit in the text): Cornwell & Rupert's (1988) 595 household
// heads, 1976–1982; weeks worked on the previous year's weeks worked, union status (predetermined: its later waves
// covary with the weeks' errors) and log wage (strictly exogenous), education constant, a fixed effect alpha, and one
// error variance for every wave (PROC CALIS, line 14 of the paper's program). The card reproduces every printed
// estimate, SE and z, the chi-square 138.48 on 76 df, CFI .995, TLI .987 and RMSEA .037, with observed information
// (CALIS's default); with expected information union's SE is .523 against the printed .522.
// Data: panelr::WageData (MIT), the wide file the app ships for the dpm example.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/allison2017dpm (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { dpmR, type DpmInput } from './dpm';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const [header, ...lines] = readFileSync(
  join(__dirname, '../../public/examples/dpm/wages-wide.csv'),
  'utf8',
)
  .trim()
  .split('\n');
const NAMES = header.split(',').map((s) => s.replace(/"/g, ''));
const rows = lines.map((l) => l.split(',').map(Number));
const data: Dataset = {
  names: NAMES,
  cols: NAMES.map((_, k) => Float64Array.from(rows, (r) => r[k])),
};
const waves = (v: string) => Array.from({ length: 7 }, (_, k) => `${v}_${k + 1}`);

const input = (information: DpmInput['information']): DpmInput => ({
  y: waves('wks'),
  x: [
    { waves: waves('union'), predetermined: true },
    { waves: waves('lwage'), predetermined: false },
  ],
  constant: ['ed'],
  equalErrors: true,
  estimator: 'ML',
  missing: 'casewise',
  information,
});

// Table 1, maximum likelihood structural equation modeling: estimate, SE, z
const TABLE_1: [string, number, number, number][] = [
  ['wks (previous wave)', 0.188, 0.02, 9.59],
  ['lwage (previous wave)', 0.588, 0.488, 1.2],
  ['union (previous wave)', -1.206, 0.522, -2.31],
  ['ed', -0.107, 0.056, -1.89],
];

it('the dynamic panel card reproduces Table 1 and the fit of the empirical example', async () => {
  const r = await dpmR(data, input('observed'));
  same('N', r.n, 595);
  for (const [name, est, se, z] of TABLE_1) {
    const c = r.coefficients.find((x) => x.name === name);
    if (!c) throw new Error(`${name} missing`);
    near(`${name}: estimate`, c.est, est, 0.0005);
    near(`${name}: SE`, c.se, se, 0.0005);
    near(`${name}: z`, c.z, z, 0.005);
  }
  near('chi-square', r.fit.chisq!, 138.48, 0.005);
  same('df', r.fit.df!, 76);
  near('CFI', r.fit.cfi!, 0.995, 0.0005);
  near('TLI', r.fit.tli!, 0.987, 0.0005);
  near('RMSEA', r.fit.rmsea!, 0.037, 0.0005);
}, 900_000);

it('with expected information union’s SE is .523, not the printed .522', async () => {
  const r = await dpmR(data, input('expected'));
  const u = r.coefficients.find((x) => x.name === 'union (previous wave)')!;
  near('union: SE (expected information)', u.se, 0.523, 0.0005);
}, 900_000);
