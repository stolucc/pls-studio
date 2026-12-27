// Savalei (2018), On the computation of the RMSEA and CFI from the mean-and-variance corrected test statistic with
// nonnormal data in SEM, Multivariate Behavioral Research 53(3), 419–429, Appendix A: the three-factor CFA of
// Holzinger & Swineford's nine tests (N = 301) under "MLM" and "MLMV" (lavaan 0.5-23.1097 output), and the
// corrected robust RMSEA and CFI of the article's equations (7)–(9): RMSEA_MV × √a = .091 and
// CFI = 1 − (a / a_B)(1 − CFI_MV) = .932, the same under MLM and MLMV.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { toSpec, type ModelState } from '../model/project';
import { near } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const HS_FILE = join(
  __dirname,
  '..',
  'engine',
  '__fixtures__',
  'validation',
  'data',
  'holzinger_swineford.csv',
);
const data = parseCsv(readFileSync(HS_FILE, 'utf8')).dataset;
const factor = (id: string, indicators: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [
    factor('visual', ['x1', 'x2', 'x3']),
    factor('textual', ['x4', 'x5', 'x6']),
    factor('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
  moderations: [],
  // lavaan's cfa() correlates the factors: drawn, as in the app.
  correlations: [
    { id: 'k1', kind: 'construct', a: 'visual', b: 'textual' },
    { id: 'k2', kind: 'construct', a: 'visual', b: 'speed' },
    { id: 'k3', kind: 'construct', a: 'textual', b: 'speed' },
  ],
};
// Printed to three decimals.
const printed = (what: string, got: number | undefined, want: number) =>
  near(what, got ?? NaN, want, 0.0005 + 1e-9);

describe('Savalei (2018), Appendix A: Holzinger & Swineford, MLM and MLMV', () => {
  it('Run 1, MLM: Satorra–Bentler χ², scaled and robust CFI and RMSEA', async () => {
    const { fit } = await estimateCbLavaan(data, toSpec(model), 'casewise', 'MLM');
    printed('χ² (ML)', fit.chisq, 85.306);
    printed('χ² (MLM)', fit.chisqScaled, 80.872);
    printed('scaling correction', fit.scalingFactor, 1.055);
    printed('baseline χ² (MLM)', fit.baselineChisqScaled, 789.298);
    printed('CFI (scaled)', fit.cfiScaled, 0.925);
    printed('TLI (scaled)', fit.tliScaled, 0.887);
    printed('robust CFI', fit.cfiRobust, 0.932);
    printed('robust TLI', fit.tliRobust, 0.897);
    printed('RMSEA (scaled)', fit.rmseaScaled, 0.089);
    printed('robust RMSEA', fit.rmseaRobust, 0.091);
  }, 600_000);

  it('Run 2, MLMV: the mean-and-variance corrected χ², and the corrected robust RMSEA and CFI', async () => {
    const { fit } = await estimateCbLavaan(data, toSpec(model), 'casewise', 'MLMV');
    printed('χ² (ML)', fit.chisq, 85.306);
    printed('χ² (MLMV)', fit.chisqScaled, 75.853);
    printed('scaling correction a', fit.scalingFactor, 1.157);
    printed('shift parameter', fit.shiftParameter, 2.118);
    printed('baseline χ² (MLMV)', fit.baselineChisqScaled, 401.858);
    printed('CFI (MLMV)', fit.cfiScaled, 0.858);
    printed('TLI (MLMV)', fit.tliScaled, 0.787);
    printed('RMSEA (MLMV)', fit.rmseaScaled, 0.085);
    printed('RMSEA (MLMV) 90% low', fit.rmseaScaledLow, 0.064);
    printed('RMSEA (MLMV) 90% high', fit.rmseaScaledHigh, 0.107);
    // Equations (7) and (9): the robust indices do not depend on the test statistic used.
    printed('robust RMSEA, RMSEA_MV √a', fit.rmseaRobust, 0.091);
    printed('robust CFI, 1 − (a / a_B)(1 − CFI_MV)', fit.cfiRobust, 0.932);
  }, 600_000);
});
