// The composite specifications card (analyses/cbModel.tsx, R ps_cb_composites) on its example (packages.ts:
// burgoyne-composites), run as the app opens it, against the same specifications written out by hand in desktop
// lavaan and against Henseler, Yu, Schamberger, Hancock & Schuberth's (2025) Tables 1 and 2
// (scripts/validation/composites.R → src/engine/__fixtures__/composites/reference.json). The data are downloaded
// from OSF, not kept in the repository: npm run data:fetch first. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { compositesAnalysis } from '../../analyses/cbModel';
import { mulberry32 } from '../../engine/stats';
import { DEFAULT_SETTINGS, type ModelState } from '../../model/project';
import type { CompositesResult, SamEstimate } from '../../rengine/cbExtras';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near, same } from '../../validation/record';
import { open } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

interface Est {
  est: number;
  se?: number | null;
}
interface Fit {
  chisq: number;
  df: number;
  rmsea: number;
  srmr: number;
  aic: number;
  bic: number;
}
interface Spec {
  paths: Est[];
  covariances?: Est[];
  weights?: Est[];
  fit: Fit;
  r2?: { Gf: number };
}
type Pair = [number, number | null];
const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'composites', 'reference.json'),
    'utf8',
  ),
) as {
  lavaan: string;
  n: number;
  equal: Record<'twostep' | 'onestep' | 'pseudo' | 'refined' | 'phantom' | 'blended', Spec>;
  free: Record<'refined' | 'phantom' | 'blended', Spec>;
  printed: {
    equal: {
      paths: Pair[];
      onestepPaths: Pair[];
      covariances: Pair[];
      twostep: Partial<Fit> & { r2: number };
      onestep: Fit;
      saturated: Partial<Fit> & { r2: number };
    };
    free: {
      refinedWeights: Pair[];
      phantomWeights: Pair[];
      blendedWeights: Pair[];
      paths: Pair[];
      correlations: Pair[];
      fit: Fit & { r2: number };
    };
  };
};

const FIT = ['chisq', 'df', 'rmsea', 'srmr', 'aic', 'bic'] as const;
const both = (label: string, got: SamEstimate, want: Est, tol: number) => {
  near(label, got.est!, want.est, tol);
  if (want.se !== undefined && want.se !== null) near(`SE of ${label}`, got.se!, want.se, tol);
  else same(`${label}: SE`, got.se ?? 'none (a fixed weight)', 'none (a fixed weight)');
};

it('burgoyne-composites: every specification as desktop lavaan fits it, and the paper’s Tables 1 and 2', async () => {
  const { run } = await open('burgoyne-composites', 'CB-SEM', ['lavaan']);
  const r = await run<CompositesResult>();
  const paths = r.paths.map((p) => `${p.from} → ${p.to}`);
  const covs = r.covariances.map((p) => `${p.a} ↔ ${p.b}`);
  const weights = r.free.refined.weights.map((w) => `w ${w.component}`);

  against({
    label: `scripts/validation/composites.R: the specifications written out by hand, desktop lavaan ${REF.lavaan}`,
    level: 'native',
  });
  same('N (complete cases)', r.n, REF.n);
  for (const k of Object.keys(REF.equal) as (keyof typeof REF.equal)[]) {
    const got = r.equal[k]!,
      want = REF.equal[k];
    paths.forEach((p, i) => both(`equal weights, ${k}: ${p}`, got.paths[i], want.paths[i], 1e-4));
    want.covariances?.forEach((c, i) =>
      both(`equal weights, ${k}: ${covs[i]}`, got.covariances[i], c, 1e-4),
    );
    for (const f of FIT) near(`equal weights, ${k}: ${f}`, got.fit[f]!, want.fit[f], 1e-3);
    if (want.r2) near(`equal weights, ${k}: R² Gf`, got.r2!.Gf!, want.r2.Gf, 1e-5);
  }
  for (const k of Object.keys(REF.free) as (keyof typeof REF.free)[]) {
    const got = r.free[k],
      want = REF.free[k];
    weights.forEach((w, i) =>
      both(`free weights, ${k}: ${w}`, got.weights[i], want.weights![i], 1e-4),
    );
    paths.forEach((p, i) =>
      both(`free weights, ${k}: ${p} (standardised)`, got.paths[i], want.paths[i], 1e-4),
    );
    covs.forEach((c, i) =>
      both(
        `free weights, ${k}: ${c} (correlation)`,
        got.covariances[i],
        want.covariances![i],
        1e-4,
      ),
    );
    for (const f of FIT) near(`free weights, ${k}: ${f}`, got.fit[f]!, want.fit[f], 1e-3);
    near(`free weights, ${k}: R² Gf`, got.r2!.Gf!, want.r2!.Gf, 1e-5);
  }

  // The printed values, to the printed digit (0.0005). One exception: the phantom-variable H–O's SE of the UNRAVEL
  // response-time weight, printed .000, which the paper puts down to the delta method; lavaan 0.7 gives .176, the
  // blended H–O's printed value for the same weight.
  against({
    label:
      'Henseler, Yu, Schamberger, Hancock & Schuberth (2025), arXiv 2509.01292, Tables 1 and 2',
    level: 'published',
  });
  const P = REF.printed;
  const printed = (label: string, got: SamEstimate, [est, se]: Pair) => {
    near(label, got.est!, est, 0.0005);
    if (se !== null) near(`SE of ${label}`, got.se!, se, 0.0005);
  };
  for (const k of ['twostep', 'pseudo', 'refined', 'phantom', 'blended'] as const) {
    const fit = k === 'twostep' ? P.equal.twostep : P.equal.saturated;
    paths.forEach((p, i) => printed(`Table 1, ${k}: ${p}`, r.equal[k].paths[i], P.equal.paths[i]));
    covs.forEach((c, i) =>
      printed(`Table 1, ${k}: ${c}`, r.equal[k].covariances[i], P.equal.covariances[i]),
    );
    for (const f of ['chisq', 'df', 'aic', 'bic'] as const)
      near(`Table 1, ${k}: ${f}`, r.equal[k].fit[f]!, fit[f]!, 0.0005);
    near(`Table 1, ${k}: R² Gf`, r.equal[k].r2!.Gf!, fit.r2, 0.0005);
  }
  paths.forEach((p, i) =>
    printed(`Table 1, one-step: ${p}`, r.equal.onestep!.paths[i], P.equal.onestepPaths[i]),
  );
  for (const f of FIT)
    near(`Table 1, one-step: ${f}`, r.equal.onestep!.fit[f]!, P.equal.onestep[f], 0.0005);
  for (const k of ['refined', 'phantom', 'blended'] as const) {
    const pw = P.free[`${k}Weights`];
    weights.forEach((w, i) => {
      const [est, se] = pw[i];
      const skip = k === 'phantom' && w === 'w uRT_UNRAVELResponseTime';
      printed(`Table 2, ${k}: ${w}`, r.free[k].weights[i], [est, skip ? null : se]);
    });
    paths.forEach((p, i) => printed(`Table 2, ${k}: ${p}`, r.free[k].paths[i], P.free.paths[i]));
    covs.forEach((c, i) =>
      printed(`Table 2, ${k}: ${c}`, r.free[k].covariances[i], P.free.correlations[i]),
    );
    for (const f of FIT) near(`Table 2, ${k}: ${f}`, r.free[k].fit[f]!, P.free.fit[f], 0.0005);
    near(`Table 2, ${k}: R² Gf`, r.free[k].r2!.Gf!, P.free.fit.r2, 0.0005);
  }
}, 600_000);

// Simulated composites (seeded) for what the paper's example does not reach: a component with a weight near zero
// last (the phantom-variable and blended H–O then fix another component's weight at 1, and all three free
// specifications must agree), names whose one-step labels would collide (A, A_b; b_y1, y1), a mediator, a component
// in two composites.
const normal = (u: () => number) => () =>
  Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
function simulated(n: number) {
  const z = normal(mulberry32(20261130));
  const cols: Record<string, number[]> = {};
  const put = (k: string, v: number) => (cols[k] ??= []).push(v);
  for (let i = 0; i < n; i++) {
    const a = [z(), z(), z()];
    a[1] += 0.5 * a[0];
    a[2] += 0.4 * a[0] + 0.3 * a[1];
    const b = [z(), z(), z()];
    b[1] += 0.4 * b[0];
    b[2] += 0.5 * b[1];
    // (the last components' weights are zero: a3 and b3 only correlate with the others)
    const ca = 0.6 * a[0] + 0.4 * a[1];
    const cb = 0.3 * b[0] + 0.7 * b[1];
    const y = 0.4 * ca + 0.3 * cb + z();
    a.forEach((v, k) => put(`a${k + 1}`, v));
    b.forEach((v, k) => put(`b${k + 1}`, v));
    put('b_y1', y + 0.6 * z());
    put('y1', y + 0.8 * z());
  }
  return {
    names: Object.keys(cols),
    cols: Object.values(cols).map((c) => Float64Array.from(c)),
  };
}
const composite = (name: string, indicators: string[]) => ({
  id: name,
  name,
  type: 'composite' as const,
  mode: 'B' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const runComposites = (model: ModelState, data = simulated(500)) =>
  compositesAnalysis.run(
    { standardize: true },
    {
      data,
      info: null,
      settings: {
        ...DEFAULT_SETTINGS,
        method: 'cbsem',
        engine: 'r',
        estimator: 'ML',
        missing: 'casewise',
      },
      pls: null,
      projectName: 'composites',
      model,
    },
    () => {},
  ) as Promise<CompositesResult>;

it('simulated composites: the three free specifications agree when a last weight is near zero; one-step labels never collide', async () => {
  const model: ModelState = {
    constructs: [
      composite('A', ['a1', 'a2', 'a3']),
      composite('A_b', ['b1', 'b2', 'b3']),
      composite('Y', ['b_y1', 'y1']),
    ],
    paths: [
      { id: 'p', from: 'A', to: 'Y' },
      { id: 'q', from: 'A_b', to: 'Y' },
    ],
    moderations: [],
  };
  const r = await runComposites(model);
  // (no example here: the refined H–O on the same data is the reference, as the specifications are equivalent)
  for (const k of ['phantom', 'blended'] as const) {
    same(`${k}: fitted`, r.free[k].failed ?? 'fitted', 'fitted');
    near(`${k}: χ²`, r.free[k].fit.chisq!, r.free.refined.fit.chisq!, 1e-3);
    r.paths.forEach((p, i) =>
      near(
        `${k}: ${p.from} → ${p.to}`,
        r.free[k].paths[i].est!,
        r.free.refined.paths[i].est!,
        1e-3,
      ),
    );
    // (the weights up to scale: each against its composite's refined weights, scaled to the component fixed at 1)
    for (const cn of ['A', 'A_b', 'Y']) {
      const mine = r.free[k].weights.filter((w) => w.composite === cn);
      const ref = r.free.refined.weights.filter((w) => w.composite === cn);
      const fixed = mine.findIndex((w) => w.se === null);
      mine.forEach((w, i) =>
        near(`${k}: weight of ${w.component}`, w.est!, ref[i].est! / ref[fixed].est!, 1e-3),
      );
    }
  }
  // (a3 and b3, near zero, do not carry the scale: the largest weight does)
  const fixedIn = (cn: string) =>
    r.free.phantom.weights.find((w) => w.composite === cn && w.se === null)!.component;
  same('A scaled by', fixedIn('A'), 'a1');
  same('A_b scaled by', fixedIn('A_b'), 'b2');
  // One-step: the averages of the outcome components' effects are the two-step paths (equal weights)
  r.paths.forEach((p, i) =>
    near(
      `one-step ${p.from} → ${p.to}`,
      r.equal.onestep!.paths[i].est!,
      r.equal.twostep.paths[i].est!,
      1e-4,
    ),
  );
  await expect(
    runComposites({
      ...model,
      constructs: [
        composite('A', ['a1', 'b1']),
        composite('A_b', ['b1', 'b2']),
        model.constructs[2],
      ],
    }),
  ).rejects.toThrow(/one composite only|Fix the model first/);
}, 600_000);
