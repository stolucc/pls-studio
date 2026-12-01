// Monte Carlo cards of cards/model.ts: Rhemtulla, Brosseau-Liard & Savalei (2012), Model 1 with two, five and
// extremely asymmetric five categories. Each card's design run in R (modelHarness.ts) and compared with the paper's
// supplemental tables (raw bias of the standardised loadings, χ² rejection rates). Slow: run with WEBR_TESTS=1
// WEBR_SLOW=1. Agreement is up to Monte Carlo error: about ±.005 for a loading's bias at N = 600 (1,000 samples,
// two indicators per loading value); at N = 100 the paper's and the app's samples differ more (see the cards).

import { afterAll, beforeAll, expect } from 'vitest';
import { slowIt } from '../../rengine/webrSlow';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near } from '../../validation/record';
import { mcCardRun, type McCardRun } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const SOURCE = {
  label:
    'Rhemtulla, Brosseau-Liard & Savalei (2012), supplemental tables: raw bias of the loadings and χ² rejection rates, Model 1, normal data',
  level: 'published',
  url: 'https://supp.apa.org/psycarticles/supplemental/a0029315/a0029315_supp.html',
} as const;

/** The raw bias of the loadings of value λ (the k-th indicator of each factor), pooled over both factors. */
const bias = (run: McCardRun, estimator: string, k: number, n: number) =>
  (run.row(estimator, `loading:F1:x${k}`, n).bias +
    run.row(estimator, `loading:F2:y${k}`, n).bias) /
  2;
const LAMBDA = [0.3, 0.4, 0.5, 0.6, 0.7];

slowIt(
  'rhemtulla-categories-binary: robust ML underestimates every loading by a fifth, cat-LS does not',
  async () => {
    const run = await mcCardRun('rhemtulla-categories-binary');
    against(SOURCE);
    const paper = [-0.062, -0.082, -0.1, -0.116, -0.13];
    LAMBDA.forEach((l, i) => {
      near(`ML bias, λ = ${l}, N = 600`, bias(run, 'CB-MLMV', i + 1, 600), paper[i], 0.006);
      near(`cat-LS bias, λ = ${l}, N = 600`, bias(run, 'cat-LS', i + 1, 600), 0, 0.006);
    });
    near('ML χ² rejection, N = 600', run.row('CB-MLMV', 'fit:chisq', 600).rejection!, 0.055, 0.02);
    near(
      'cat-LS χ² rejection, N = 600',
      run.row('cat-LS', 'fit:chisq', 600).rejection!,
      0.055,
      0.02,
    );
    near('ML bias, λ = .7, N = 100', bias(run, 'CB-MLMV', 5, 100), -0.12, 0.025);
    // cat-LS's improper solutions at N = 100 outnumber ML's (the paper: 139 and 57 of 1,000)
    const improper = (e: string) => run.row(e, 'loading:F1:x5', 100).improper;
    expect(improper('cat-LS')).toBeGreaterThan(improper('CB-MLMV'));
  },
  7_200_000,
);

slowIt(
  'rhemtulla-categories-five: five symmetric categories cost robust ML about 4% of each loading',
  async () => {
    const run = await mcCardRun('rhemtulla-categories-five');
    against(SOURCE);
    near('ML bias, λ = .7, N = 600', bias(run, 'CB-MLMV', 5, 600), -0.032, 0.006);
    LAMBDA.forEach((l, i) =>
      near(`cat-LS bias, λ = ${l}, N = 600`, bias(run, 'cat-LS', i + 1, 600), 0, 0.006),
    );
    near('ML bias, λ = .7, N = 100', bias(run, 'CB-MLMV', 5, 100), -0.029, 0.02);
  },
  7_200_000,
);

slowIt(
  'rhemtulla-categories-asymmetric: opposite skews cost robust ML 10–16%, cat-LS stays unbiased',
  async () => {
    const run = await mcCardRun('rhemtulla-categories-asymmetric');
    against(SOURCE);
    near('ML bias, λ = .6, N = 600', bias(run, 'CB-MLMV', 4, 600), -0.095, 0.006);
    near('ML bias, λ = .7, N = 600', bias(run, 'CB-MLMV', 5, 600), -0.086, 0.006);
    LAMBDA.forEach((l, i) =>
      near(`cat-LS bias, λ = ${l}, N = 600`, bias(run, 'cat-LS', i + 1, 600), 0, 0.006),
    );
    near('ML bias, λ = .7, N = 100', bias(run, 'CB-MLMV', 5, 100), -0.081, 0.02);
  },
  7_200_000,
);
