// Confirmatory composite analysis with the Henseler-Ogasawara specification (Schuberth, 2023, Psychological Methods
// 28(4)), as the University of Twente's lavaan tutorial runs it (https://www.utwente.nl/en/et/dpm/chair/pmr/CCA/
// tutorialfiles/ccatutoriallavaan.html, printed with lavaan 0.6-20): four emergent variables of IT flexibility, four
// items each (IT-Flex.xlsx, N = 100). The app's composites (lavaan <~) are another specification of the same model,
// so the fit and every scale-free number equal the tutorial's: χ²(78) = 130.326, the correlations between the
// composites (Std.all of their covariances) and ITCOMP's standardised weights (w1std ... w4std).
// The data carry no licence, so they are kept in .cache/twente2026 (it_flex.csv, converted from the xlsx).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/twente2026cca (add PS_NATIVE_R=1 for desktop R).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DATA_CACHE } from '../examples/testData';
import { toSpec, type ModelState } from '../model/project';
import { near, same } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const FILE = join(DATA_CACHE, 'twente2026', 'it_flex.csv');
const BLOCKS = ['ITCOMP', 'ITCONN', 'MOD', 'ITPSF'];

it.skipIf(!existsSync(FILE))(
  'Twente CCA tutorial (IT flexibility): χ²(78) 130.326, composite correlations and weights as printed',
  async () => {
    const lines = readFileSync(FILE, 'utf8').trim().split('\n');
    const names = lines[0].split(',').map((x) => x.replace(/"/g, ''));
    const rows = lines.slice(1).map((l) => l.split(',').map(Number));
    const data: Dataset = {
      names,
      cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])),
    };
    const composite = (b: string) => ({
      id: b,
      name: b,
      type: 'composite' as const,
      mode: 'B' as const,
      indicators: [1, 2, 3, 4].map((i) => `${b}${i}`),
      x: 0,
      y: 0,
      side: 'left' as const,
    });
    const cca: ModelState = {
      constructs: BLOCKS.map(composite),
      paths: [],
      moderations: [],
      // (every pair of composites covaries, as in the tutorial's model)
      correlations: BLOCKS.flatMap((a, i) =>
        BLOCKS.slice(i + 1).map((b) => ({ id: `${a}-${b}`, kind: 'construct' as const, a, b })),
      ),
    };
    const r = await estimateCbLavaan(data, toSpec(cca), 'casewise', 'ML');
    near('χ²', r.fit.chisq, 130.326, 0.0005);
    same('df', r.fit.df, 78);
    const corr = (a: string, b: string) =>
      r.estimates.find(
        (e) => e.op === '~~' && ((e.lhs === a && e.rhs === b) || (e.lhs === b && e.rhs === a)),
      )!.std!;
    const printed: [string, string, number][] = [
      ['ITCOMP', 'ITCONN', 0.635],
      ['ITCOMP', 'MOD', 0.591],
      ['ITCOMP', 'ITPSF', 0.39],
      ['ITCONN', 'MOD', 0.592],
      ['ITCONN', 'ITPSF', 0.496],
      ['MOD', 'ITPSF', 0.593],
    ];
    for (const [a, b, v] of printed) near(`correlation ${a} ↔ ${b}`, corr(a, b), v, 0.0006);
    // The standardised weights (w1std ... w4std, printed to three decimals; w1 .2415 rounds either way).
    const weights: [string, number][] = [
      ['ITCOMP1', 0.241],
      ['ITCOMP2', 0.019],
      ['ITCOMP3', 0.752],
      ['ITCOMP4', 0.193],
    ];
    for (const [x, v] of weights) {
      const w = r.estimates.find((e) => e.op === '<~' && e.lhs === 'ITCOMP' && e.rhs === x)!;
      near(`standardised weight ${x}`, w.std!, v, 0.0011);
    }
  },
  600_000,
);
