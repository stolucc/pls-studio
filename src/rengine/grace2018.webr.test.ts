// Grace, Johnson, Lefcheck & Byrnes (2018), "Quantifying relative importance: computing standardized effects in
// models with binary outcomes", Ecosphere 9(6), e02283: Example 5, the resilience of coastal prairie to invasion by
// Chinese tallow (Grace et al. 2005), Table 7. Two logistic regressions: resilience (did the tree get shorter after
// the burn?) on the tree's height before the burn (b1), whether the plot burned completely (b2) and the season of the
// burn (b3); burn completeness on the season (b4) and the herbaceous biomass that fuels the fire (b5). The data are
// the U.S. Geological Survey's release (doi:10.5066/P9MOHC0C, public domain; N = 377), in
// __fixtures__/grace2018/brazoria.csv.
//
// Table 7 prints the raw coefficients as magnitudes (the tree-size and season-on-burn effects are negative) to three
// decimals, their standard errors, and the latent-theoretical and observed-empirical standardized coefficients to
// two decimals; the Piecewise SEM card's two standardizations are piecewiseSEM's latent.linear and Menard.OE. One
// printed standard error is not b1's: .349 is the intercept's (0.3486); b1's is 0.0855, and with .349 its p-value
// could not be the printed < .001 (z = 1.6). b1 itself is printed .570 for 0.5692.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { cite, near } from '../validation/record';
import { psemR, type PsemResult, type PsemStandardize, type PsemStructure } from './psem';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const data = parseCsv(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'grace2018', 'brazoria.csv'),
    'utf8',
  ),
).dataset;

const MODEL: PsemStructure = {
  equations: [
    { y: 'Resil', x: ['InitTreeSize', 'CompleteFire', 'Season'] },
    { y: 'CompleteFire', x: ['HerbCommBiom', 'Season'] },
  ],
  isolated: [],
  correlations: [],
};

const run = (standardize: PsemStandardize) =>
  psemR(data, MODEL, { families: { Resil: 'binomial', CompleteFire: 'binomial' }, standardize });

const coef = (r: PsemResult, y: string, x: string) =>
  r.coefs.find((k) => !k.correlation && k.response === y && k.predictor === x)!;

// Table 7: [label, response, predictor, raw estimate (magnitude), SE, latent-theoretical, observed-empirical]
const TABLE7: [string, string, string, number, number, number, number][] = [
  ['b1', 'Resil', 'InitTreeSize', 0.57, 0.349, 0.4, 0.36],
  ['b2', 'Resil', 'CompleteFire', 2.738, 0.337, 0.54, 0.48],
  ['b3', 'Resil', 'Season', 1.493, 0.298, 0.3, 0.27],
  ['b4', 'CompleteFire', 'Season', 1.364, 0.234, 0.34, 0.3],
  ['b5', 'CompleteFire', 'HerbCommBiom', 0.524, 0.148, 0.22, 0.2],
];

// Printed to three decimals (raw) and two (standardized): half a unit of the last digit.
const RAW = 0.0005;
const STD = 0.005;

describe('Grace et al. (2018): prairie resilience to Chinese tallow, binary outcomes (Table 7)', () => {
  beforeEach(() =>
    cite({
      label:
        'Grace, J. B., Johnson, D. J., Lefcheck, J. S., & Byrnes, J. E. K. (2018). Quantifying relative importance: computing standardized effects in models with binary outcomes. Ecosphere, 9(6), e02283: Example 5, Table 7 (data: USGS release doi:10.5066/P9MOHC0C)',
      url: 'https://dx.doi.org/10.1002/ecs2.2283',
    }),
  );

  it('raw coefficients and standard errors as printed; b1’s printed SE is the intercept’s', async () => {
    const r = await run('latent.linear');
    expect(r.n).toBe(377);
    for (const [b, y, x, est, se] of TABLE7) {
      const k = coef(r, y, x);
      // b1 is printed .570 for 0.5692 (which rounds to .569): one unit in the last digit.
      const tol = b === 'b1' ? 2 * RAW : RAW;
      near(`${b} (${y} ← ${x}): |estimate|`, Math.abs(k.est!), est, tol);
      if (b === 'b1') near(`${b}: standard error (printed .349)`, k.se!, 0.0855, RAW);
      else near(`${b} (${y} ← ${x}): standard error`, k.se!, se, RAW);
    }
    expect(coef(r, 'Resil', 'InitTreeSize').est!).toBeLessThan(0);
    expect(coef(r, 'CompleteFire', 'Season').est!).toBeLessThan(0);
    for (const k of r.coefs) expect(k.p!, `${k.response} ← ${k.predictor}`).toBeLessThan(0.001);
  }, 600_000);

  it('latent-theoretical standardized coefficients as printed', async () => {
    const r = await run('latent.linear');
    for (const [b, y, x, , , lt] of TABLE7)
      near(`${b} (${y} ← ${x}): latent-theoretical`, Math.abs(coef(r, y, x).std!), lt, STD);
  }, 600_000);

  it('observed-empirical standardized coefficients as printed', async () => {
    const r = await run('Menard.OE');
    for (const [b, y, x, , , , oe] of TABLE7)
      near(`${b} (${y} ← ${x}): observed-empirical`, Math.abs(coef(r, y, x).std!), oe, STD);
  }, 600_000);
});
