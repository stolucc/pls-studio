// The composite specifications card (analyses/cbModel.tsx, R ps_cb_composites) on its example (packages.ts:
// burgoyne-composites), run as the app opens it, against the same specifications written out by hand in desktop
// lavaan and against Henseler, Yu, Schamberger, Hancock & Schuberth's (2025) Tables 1 and 2
// (scripts/validation/composites.R → src/engine/__fixtures__/composites/reference.json). The data are downloaded
// from OSF, not kept in the repository: npm run data:fetch first. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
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
