// RMSEA_D on the guided invariance card (cards/invariance.ts: beribisky-hancock-rmsead): the population of Beribisky &
// Hancock (2024), Table 2, pattern 1 with twelve indicators, drawn with each group's covariance matrix exactly the
// population's, run as the app opens it; the metric step's Δχ², ΔRMSEA and RMSEA_D against desktop lavaan
// (scripts/validation/rmseaD.R → src/engine/__fixtures__/rmsead). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { chenFlags, rmseaD } from '../../analyses/guidedInvarianceLogic';
import type { GuidedInvarianceResult } from '../../rengine/invariance';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near, same } from '../../validation/record';
import { open } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'rmsead', 'reference.json'),
    'utf8',
  ),
).example;

it('beribisky-hancock-rmsead: one loading of twelve noninvariant; ΔRMSEA within Chen’s cut-off, RMSEA_D not', async () => {
  const { run } = await open('beribisky-hancock-rmsead', 'CB-SEM', ['lavaan', 'semTools']);
  const r = await run<GuidedInvarianceResult>();
  against({
    label: 'scripts/validation/rmseaD.R: lavaan 0.7-3 cfa(group.equal = "loadings") and lavTestLRT',
    level: 'native',
  });
  same(
    'cases per group',
    r.n.reduce((a, b) => a + b, 0),
    REF.n.reference + REF.n.focal,
  );
  const metric = r.steps.find((s) => s.step === 'metric')!;
  near('metric step: Δχ²', metric.chisqDiff!, REF.chisqDiff, 1e-4);
  same('metric step: Δdf', metric.dfDiff!, REF.dfDiff);
  near('metric step: ΔRMSEA', metric.rmseaChange!, REF.rmseaChange, 1e-6);
  near('metric step: RMSEA_D', rmseaD(metric, r.n)!, REF.rmseaD, 1e-6);
  // (Chen's cut-offs do not flag the step; the Δχ² test and RMSEA_D do)
  expect(chenFlags(metric).chen).toBe(false);
  expect(metric.p!).toBeLessThan(0.001);
}, 600_000);
