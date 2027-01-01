// NFI and GFI of a PLS model with the R engine (cSEM): R/pls.R computes them from cSEM's indicator correlations and
// the implied matrices of cSEM::fit(), with cSEM's calculateNFI and calculateGFI formulas. On the population data of
// Schuberth, Rademaker & Henseler (2023), Figure 1, scenario 2, cSEM 0.7.1 itself gives NFI .8589 and GFI .9728
// (ULS), .8428 (ML) and .5927 (GLS) (calculateNFI, calculateGFI), and the built-in engine the same. seminr reports
// no overall fit, so no indices. Run with npm run test:webr.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimatePls } from '../engine/pls';
import { makeSchuberthExample } from '../examples/schuberth2023';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { plsOptionsOf } from '../runOptions';
import { estimatePlsR } from './pls';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

describe('NFI and GFI with the R engine (cSEM)', () => {
  it('equal cSEM’s calculateNFI and calculateGFI, and the built-in engine, for each GFI definition', async () => {
    const ex = makeSchuberthExample(2)(DEFAULT_SETTINGS);
    const spec = toSpec(ex.model);
    const base = plsOptionsOf(ex.settings);
    const printed = { ULS: 0.9728, ML: 0.8428, GLS: 0.5927 } as const;
    for (const gfi of ['ULS', 'ML', 'GLS'] as const) {
      const r = await estimatePlsR(ex.data, spec, { ...base, gfi }, 'cSEM');
      const ix = r.fit.indices!;
      expect(ix.gfiType).toBe(gfi);
      expect(ix.estimated.nfi, 'NFI').toBeCloseTo(0.8589, 4);
      expect(ix.estimated.gfi, `GFI (${gfi})`).toBeCloseTo(printed[gfi], 4);
      const b = estimatePls(ex.data, spec, { ...base, gfi }).fit.indices!;
      for (const which of ['saturated', 'estimated'] as const) {
        expect(ix[which].nfi, `${which} NFI`).toBeCloseTo(b[which].nfi, 8);
        expect(ix[which].gfi, `${which} GFI`).toBeCloseTo(b[which].gfi, 8);
      }
    }
    const s = await estimatePlsR(ex.data, spec, base, 'seminr');
    expect(s.fit.indices).toBeUndefined();
  }, 900_000);
});
