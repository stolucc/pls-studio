// The NCA difference test card (R/nca.R, ps_nca_difference) against the NCA package's nca_difference and Dul
// (2027), Necessary Condition Analysis (NCA): Principles and Application, Chapman & Hall/CRC (online version
// 2.0.1), "Advanced functions": the contrast, independent and paired tests on nca.example2, after set.seed(123)
// with 1000 permutations.
//
// The reference (scripts/validation/nca-difference.R → src/engine/__fixtures__/nca/difference.json) holds the
// results of NCA 5.0.2 (the version of the book's output; seeds from 1 … 2¹⁵) and NCA 5.1.0 (seeds from
// 1 … 10⁹) for four tests and all three ceilings. The card draws the same permutations, so its p-values are the
// package's, not just near them. One difference: with these discrete data many permuted differences equal the
// observed one, and NCA's floating-point sums put some of those ties just below it, so NCA does not count them; the
// card does. The reference therefore recomputes each p from NCA's own effect sizes, with NCA's comparison
// ("strict": it equals NCA's p) and with the ties counted ("tieAware": the card's p).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/ncaDifference (add PS_NATIVE_R=1 for desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import type { NcaCeiling } from './nca';
import {
  ncaDifferenceR,
  type NcaDifferenceRequest,
  type NcaDifferenceResult,
  type NcaDifferenceSeeds,
} from './ncaDifference';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

interface Side {
  d1: number;
  d2: number;
  difference: number;
  p: number;
  strict: number;
  tieAware: number;
}
interface Fixture {
  data: { names: string[]; cols: number[][] };
  cases: { name: string; request: Partial<NcaDifferenceRequest> }[];
  results: Record<
    NcaDifferenceSeeds,
    {
      version: string;
      cases: { name: string; ceilings: Record<NcaCeiling, Side> }[];
    }
  >;
}

const fixture: Fixture = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'nca', 'difference.json'), 'utf8'),
);
const data: Dataset = {
  names: fixture.data.names,
  cols: fixture.data.cols.map((v) => Float64Array.from(v)),
};
const CEILINGS: NcaCeiling[] = ['ce_fdh', 'cr_fdh', 'c_lp'];

const run = (
  request: Partial<NcaDifferenceRequest>,
  seeds: NcaDifferenceSeeds,
  ceilings = CEILINGS,
): Promise<NcaDifferenceResult> =>
  ncaDifferenceR(data, {
    type: 'contrast',
    x1: '',
    y1: '',
    scope: 'pooled',
    ...request,
    ceilings,
    permutations: 1000,
    seed: 123,
    seeds,
  } as NcaDifferenceRequest);

const row = (r: NcaDifferenceResult, cl: NcaCeiling) => r.ceilings.find((k) => k.ceiling === cl)!;

// Permutations in which the C-LP line itself is not unique: the peers' mean X falls exactly on a corner of their
// upper hull, so every line through that corner is optimal; lpSolve (NCA) took the right-hand edge, the card the
// left. In the independent test with NCA 5.1's seeds this changes one permutation's side of the observed difference
// (permutation 73; 130 and 267 differ too, on the same side).
const LP_NOT_UNIQUE: Record<string, number> = { 'nca5.1|independent, pooled': 1 };

describe('Dul (2027), "Advanced functions": the three difference tests (CE-FDH) by the card', () => {
  // (the book's printed output: d of both sides and their difference to two decimals, p to three)
  // (label, the reference case, then the printed values and the card's p). The independent test prints .331:
  // its permutation 6 gives exactly the observed difference, which NCA's sums put 5.6e-17 below it, so NCA does not
  // count it; the card does (331 + 1) / 1001 = .332.
  const printed: [string, string, string, string, string, string, string][] = [
    ['the book’s contrast test', 'contrast, normalised', '0.31', '0.32', '0.01', '0.128', '0.128'],
    [
      'the book’s independent test',
      'independent, pooled',
      '0.27',
      '0.37',
      '0.10',
      '0.331',
      '0.332',
    ],
    ['the book’s paired test', 'paired, pooled', '0.34', '0.33', '-0.01', '0.887', '0.887'],
  ];
  for (const [label, name, d1, d2, diff, p, card] of printed) {
    it(`${label} (${name}): ${d1}, ${d2}, difference ${diff}, p ${p}`, async () => {
      const request = fixture.cases.find((c) => c.name === name)!.request;
      const r = await run(request, 'nca5.0', ['ce_fdh']);
      same('warnings', r.warnings.join(' | '), '');
      const k = row(r, 'ce_fdh');
      same('d (side 1)', k.d1!.toFixed(2), d1);
      same('d (side 2)', k.d2!.toFixed(2), d2);
      same('difference', k.difference!.toFixed(2), diff);
      same(`p (printed ${p})`, k.p!.toFixed(3), card);
    }, 900_000);
  }
});

describe('the NCA difference test card equals NCA’s nca_difference', () => {
  for (const seeds of ['nca5.1', 'nca5.0'] as const) {
    const ref = fixture.results[seeds];
    for (const c of fixture.cases) {
      it(`${c.name}, permutations as ${seeds} (NCA ${ref.version}), three ceilings`, async () => {
        const want = ref.cases.find((k) => k.name === c.name)!;
        const r = await run(c.request, seeds);
        same('warnings', r.warnings.join(' | '), '');
        for (const cl of CEILINGS) {
          const k = row(r, cl);
          const w = want.ceilings[cl];
          near(`${cl} d (side 1)`, k.d1!, w.d1, 1e-9);
          near(`${cl} d (side 2)`, k.d2!, w.d2, 1e-9);
          near(`${cl} difference`, k.difference!, w.difference, 1e-9);
          // (the reference's recount with NCA's comparison is NCA's p: the same permutations)
          expect(w.strict, `${cl}: the recount is NCA’s p`).toBeCloseTo(w.p, 12);
          const off = cl === 'c_lp' ? (LP_NOT_UNIQUE[`${seeds}|${c.name}`] ?? 0) : 0;
          near(`${cl} p (ties counted)`, k.p!, w.tieAware, off / 1001 + 1e-12);
        }
      }, 900_000);
    }
  }
});

describe('the NCA difference test card refuses what it cannot test', () => {
  it('a theoretical scope that does not contain the data', async () => {
    await expect(
      run(
        {
          type: 'contrast',
          x1: 'Goodwill trust',
          x2: 'Competence trust',
          y1: 'Innovation',
          scope: [2, 3, 2, 3],
        },
        'nca5.1',
        ['ce_fdh'],
      ),
    ).rejects.toThrow(/common scope must contain the data/);
  }, 300_000);
});
