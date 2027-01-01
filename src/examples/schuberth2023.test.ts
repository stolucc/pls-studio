// Schuberth, Rademaker & Henseler (2023), European Journal of Marketing 57(6), 1678–1702, Figure 1: the population
// correlation matrices of the three scenarios and the population fit of the estimated chain η1 → η2 → η3 (composites
// by Mode B). The examples carry data with exactly the population correlations, so the built-in engine's SRMR, d_G
// (base 10, as cSEM and ADANCO, the paper's software), NFI and GFI (ULS) must be the printed values, to their two
// decimals. cSEM 0.7.1 gives the same on these data (scripts/validation: calculateSRMR, calculateDG, calculateNFI,
// calculateGFI(.type_gfi = "ULS"): .0747, .0895, .8589, .9728 and .1121, .0762, .8141, .9260); its default ML GFI
// (.8428, .9244) is not what the figure prints.
import { describe, expect, it } from 'vitest';
import { estimatePls } from '../engine/pls';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { plsOptionsOf } from '../runOptions';
import { against, example, near } from '../validation/record';
import { builtinDefinition } from '../validation/textbook';
import {
  makeSchuberthExample,
  schuberthPopulation,
  SCHUBERTH_N,
  SCHUBERTH_NAMES,
  type SchuberthScenario,
} from './schuberth2023';

// Figure 1: rows x31 and x32 of each correlation matrix (their correlations with x11 … x23), as printed
const PRINTED_ROWS: Record<SchuberthScenario, { x31: number[]; x32: number[] }> = {
  1: {
    x31: [0.108, 0.096, 0.084, 0.174, 0.163, 0.178],
    x32: [0.216, 0.192, 0.168, 0.348, 0.326, 0.355],
  },
  2: {
    x31: [0.252, 0.224, 0.196, 0.232, 0.218, 0.237],
    x32: [0.504, 0.448, 0.392, 0.464, 0.435, 0.474],
  },
  // (the third matrix is cut at the page's edge: its first two columns)
  3: {
    x31: [0.216, 0.192],
    x32: [0.432, 0.384],
  },
};
// and the block of x11 … x23, the same in every scenario
const PRINTED_X21 = [0.326, 0.29, 0.254];
const PRINTED_X23 = [0.333, 0.296, 0.259, 0.4, 0.16];

// Figure 1: the population fit of the estimated model
const PRINTED_FIT: Record<
  SchuberthScenario,
  { srmr: number; dG: number; nfi: number; gfi: number }
> = {
  1: { srmr: 0, dG: 0, nfi: 1, gfi: 1 },
  2: { srmr: 0.07, dG: 0.09, nfi: 0.86, gfi: 0.97 },
  3: { srmr: 0.11, dG: 0.08, nfi: 0.81, gfi: 0.93 },
};

const scenarios: SchuberthScenario[] = [1, 2, 3];

describe('Schuberth, Rademaker & Henseler (2023), Figure 1', () => {
  it.each(scenarios)('scenario %i: the population matrix is the printed one', (k) => {
    const S = schuberthPopulation(k);
    const at = (name: string) => SCHUBERTH_NAMES.indexOf(name);
    for (const row of ['x31', 'x32'] as const)
      PRINTED_ROWS[k][row].forEach((v, j) =>
        expect(S[at(row)][j], `${row} with ${SCHUBERTH_NAMES[j]}`).toBeCloseTo(v, 3),
      );
    PRINTED_X21.forEach((v, j) => expect(S[at('x21')][j]).toBeCloseTo(v, 3));
    PRINTED_X23.forEach((v, j) => expect(S[at('x23')][j]).toBeCloseTo(v, 3));
  });

  it.each(scenarios)(
    'scenario %i: the example’s data have exactly that correlation matrix',
    (k) => {
      const ex = makeSchuberthExample(k)(DEFAULT_SETTINGS);
      expect(ex.data.cols[0].length).toBe(SCHUBERTH_N);
      const cols = ex.data.cols;
      const z = cols.map((c) => {
        const m = c.reduce((t, v) => t + v, 0) / c.length;
        const sd = Math.sqrt(c.reduce((t, v) => t + (v - m) ** 2, 0) / (c.length - 1));
        return Array.from(c, (v) => (v - m) / sd);
      });
      const R = z.map((a) => z.map((b) => a.reduce((t, v, i) => t + v * b[i], 0) / (a.length - 1)));
      const S = schuberthPopulation(k);
      R.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(S[i][j], 10)));
    },
  );

  it.each(scenarios)(
    'scenario %i: SRMR, d_G, NFI and GFI of the estimated chain as printed',
    (k) => {
      const ex = makeSchuberthExample(k)(DEFAULT_SETTINGS);
      example(`schuberth-${k}`, {
        title: `Schuberth, Rademaker & Henseler (2023), scenario ${k}`,
        method: 'PLS-SEM',
        packages: [],
        definition: builtinDefinition(ex),
      });
      against({
        label:
          'Schuberth, Rademaker & Henseler (2023), European Journal of Marketing 57(6), Figure 1: population fit of the estimated model',
        level: 'published',
      });
      const r = estimatePls(ex.data, toSpec(ex.model), plsOptionsOf(ex.settings));
      const f = r.fit.estimated;
      const ix = r.fit.indices!;
      const p = PRINTED_FIT[k];
      // (to the printed two decimals)
      near('SRMR', f.srmr, p.srmr, 0.005);
      near('d_G (base 10)', f.dG, p.dG, 0.005);
      expect(ix.gfiType).toBe('ULS');
      near('NFI', ix.estimated.nfi, p.nfi, 0.005);
      near('GFI (ULS)', ix.estimated.gfi, p.gfi, 0.005);
      // and cSEM's four decimals on the same population
      if (k === 2) {
        expect(f.srmr).toBeCloseTo(0.0747, 4);
        expect(f.dG).toBeCloseTo(0.0895, 4);
        expect(ix.estimated.nfi).toBeCloseTo(0.8589, 4);
        expect(ix.estimated.gfi).toBeCloseTo(0.9728, 4);
      }
      if (k === 3) {
        expect(f.srmr).toBeCloseTo(0.1121, 4);
        expect(f.dG).toBeCloseTo(0.0762, 4);
        expect(ix.estimated.nfi).toBeCloseTo(0.8141, 4);
        expect(ix.estimated.gfi).toBeCloseTo(0.926, 4);
      }
      // the saturated model fits exactly in every scenario: only the structural model can be wrong
      expect(r.fit.saturated.srmr).toBeCloseTo(0, 8);
      expect(ix.saturated.nfi).toBeCloseTo(1, 8);
      expect(ix.saturated.gfi).toBeCloseTo(1, 8);
    },
  );

  it('gives cSEM’s ML and GLS GFI when asked (scenario 2: .8428 and .5927)', () => {
    const ex = makeSchuberthExample(2)(DEFAULT_SETTINGS);
    const spec = toSpec(ex.model);
    const gfi = (type: 'ML' | 'GLS') =>
      estimatePls(ex.data, spec, { ...plsOptionsOf(ex.settings), gfi: type }).fit.indices!.estimated
        .gfi;
    expect(gfi('ML')).toBeCloseTo(0.8428, 4);
    expect(gfi('GLS')).toBeCloseTo(0.5927, 4);
  });
});
