// Svetina, Rutkowski & Rutkowski (2020), "Multiple-group invariance with categorical outcomes using updated
// guidelines: an illustration using Mplus and the lavaan/semTools packages", Structural Equation Modeling 27(1),
// 111–130: TIMSS 2011 grade 4, four bullying items (R09A–R09D, 0–3) in Azerbaijan, Austria and Finland
// (n = 3808, 4457, 4520), one factor, WLSMV, delta parameterization, Wu & Estabrook (2016) identification:
// baseline, equal thresholds (their Proposition 4), equal thresholds and loadings (Proposition 7).
// The data (BULLY.dat) and the authors' Mplus outputs are from the paper's figshare item; the data carry no licence,
// so they stay in .cache/svetina2020 (the test is skipped without them).
// Today's lavaan/semTools reproduce the paper's Mplus 7.2 column of Table 3 (the scaled χ² to 0.05, RMSEA, CFI and
// TLI to their 3 decimals, and Mplus's DIFFTEST). The paper's lavaan column (111.98 and 210.64) came from an older
// lavaan/semTools and no longer reproduces.
// Run with WEBR_TESTS=1 (add PS_NATIVE_R=1 for desktop R).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  guidedInvarianceAnalysis,
  type GuidedInvarianceOptions,
} from '../analyses/guidedInvariance';
import type { AnalysisCtx } from '../analyses/types';
import type { Dataset } from '../engine/types';
import { DEFAULT_SETTINGS, type ModelState } from '../model/project';
import { cite, near, same } from '../validation/record';
import type { GuidedInvarianceResult } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

const FILE = join(__dirname, '..', '..', '.cache', 'svetina2020', 'BULLY.dat');
const ITEMS = ['R09A', 'R09B', 'R09C', 'R09D'];

function bully(): Dataset {
  const rows = readFileSync(FILE, 'utf8')
    .trim()
    .split('\n')
    .map((l) => l.trim().split(/\s+/).map(Number));
  const names = ['IDCNTRY', ...ITEMS];
  return { names, cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])) };
}

function context(data: Dataset): AnalysisCtx {
  const model = {
    constructs: [
      {
        id: 'F1',
        name: 'F1',
        type: 'factor',
        mode: 'A',
        indicators: ITEMS,
        x: 0,
        y: 0,
        side: 'left',
      },
    ],
    paths: [],
    moderations: [],
    ordered: ITEMS,
  } as unknown as ModelState;
  return {
    data,
    info: null,
    settings: { ...DEFAULT_SETTINGS, method: 'cbsem', missing: 'casewise' },
    pls: null,
    projectName: 'p',
    model,
  };
}

describe.skipIf(!process.env.WEBR_TESTS || !existsSync(FILE))(
  'Svetina, Rutkowski & Rutkowski (2020): TIMSS bullying items in three countries',
  () => {
    beforeAll(startTestRuntime);
    afterAll(stopTestRuntime);

    it('baseline, equal thresholds, equal thresholds and loadings: Mplus 7.2’s fit (Table 3)', async () => {
      cite({
        label:
          'Svetina, Rutkowski & Rutkowski (2020), Structural Equation Modeling 27(1), 111–130: Table 3 (Mplus 7.2) and the authors’ Mplus outputs',
        url: 'https://doi.org/10.1080/10705511.2019.1602776',
      });
      const data = bully();
      same('N', data.cols[0].length, 12785);
      const ctx = context(data);
      const o: GuidedInvarianceOptions = {
        ...guidedInvarianceAnalysis.defaults(ctx),
        group: 'IDCNTRY',
        parameterization: 'delta',
      };
      expect(guidedInvarianceAnalysis.blocked(o, ctx)).toBeNull();
      const r = (await guidedInvarianceAnalysis.run(o, ctx, () => {})) as GuidedInvarianceResult;
      same('estimator', r.estimator, 'WLSMV');
      // Mplus outputs: baseline_revise, prop4_revise, prop7_revise (χ² and DIFFTEST to 3 decimals)
      const want = [
        { step: 'configural', chisq: 50.956, df: 6, rmsea: 0.042, cfi: 0.997, tli: 0.991 },
        {
          step: 'thresholds',
          chisq: 107.868,
          df: 14,
          rmsea: 0.04,
          cfi: 0.994,
          tli: 0.992,
          diff: 61.03,
          ddf: 8,
        },
        {
          step: 'metric',
          chisq: 186.588,
          df: 20,
          rmsea: 0.044,
          cfi: 0.989,
          tli: 0.99,
          diff: 73.724,
          ddf: 6,
        },
      ];
      want.forEach((w, i) => {
        const s = r.steps[i];
        same(`step ${i + 1}`, s.step, w.step);
        // Mplus and lavaan adjust the WLSMV statistic slightly differently: 0.05 on χ² of 50 to 190
        near(`${w.step}: scaled χ²`, s.chisq!, w.chisq, 0.06);
        same(`${w.step}: df`, s.df!, w.df);
        near(`${w.step}: RMSEA`, s.rmsea!, w.rmsea, 6e-4);
        near(`${w.step}: CFI`, s.cfi!, w.cfi, 6e-4);
        near(`${w.step}: TLI`, s.tli!, w.tli, 6e-4);
        if (w.diff !== undefined) {
          // Mplus's DIFFTEST against lavTestLRT (satorra.2000)
          near(`${w.step}: Δχ²`, s.chisqDiff!, w.diff, 0.06);
          same(`${w.step}: Δdf`, s.dfDiff!, w.ddf!);
        }
      });
    }, 900_000);
  },
);
