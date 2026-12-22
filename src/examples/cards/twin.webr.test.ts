// The twin-model card (analyses/twin.tsx, R ps_twin) on its example (packages.ts: openmx-twindata-ace), its three
// cards run as the app opens them, against the classic Mx answers that OpenMx's demos hold (demo/
// UnivariateTwinAnalysis_MatrixRaw.R; models/passing/TwinAnalysis_Multivariate_Matrix_Raw.R) and against OpenMx in
// desktop R (scripts/validation/twin_ace.R → src/engine/__fixtures__/twin/reference.json): the models, the nested
// models, and the likelihood-based intervals. For one trait the intervals are checked against OpenMx's exact profile
// (the model rewritten with the share held fixed); for two traits against mxCI, which can stop a little past its
// target -2LL: where it does, the card's bound must lie just inside OpenMx's. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, it } from 'vitest';
import { findEstimate } from '../../analyses/twin';
import { examplePanels, panelPreset, type ExamplePanel } from '../packages';
import type { TwinComponent, TwinResult } from '../../rengine/twin';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, near, same } from '../../validation/record';
import { open } from './modelHarness';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

interface RefCi {
  name: string;
  lower: number | 'NA';
  est: number;
  upper: number;
  lowerFit: number;
  upperFit: number;
  profileLower?: number;
  profileUpper?: number;
}
interface RefModel {
  traits: string[];
  model: string;
  m2ll: number;
  A: number[][];
  C: number[][];
  D: number[][];
  E: number[][];
  mu: number[];
  b: number[];
  nested: { model: string; m2ll: number; npar: number }[];
  npar: number;
  target: number;
  ci: RefCi[];
}
const REF = JSON.parse(
  readFileSync(
    join(__dirname, '..', '..', 'engine', '__fixtures__', 'twin', 'reference.json'),
    'utf8',
  ),
) as { OpenMx: string; uni: RefModel; biv: RefModel; ade: RefModel };

const COMPONENTS: TwinComponent[] = ['A', 'C', 'D', 'E'];

/** The quantity an OpenMx interval is of: top.prop[i, k p + i] (component k of trait i), or top.rX[2,1]. */
function quantity(r: TwinResult, name: string) {
  const p = r.traits.length;
  const corr = name.match(/^top\.r([ACDE])\[2,1\]$/);
  if (corr)
    return findEstimate(r, 'correlation', corr[1] as TwinComponent, r.traits[0], r.traits[1])!;
  const m = name.match(/^top\.prop\[(\d+),(\d+)\]$/)!;
  const i = Number(m[1]) - 1;
  const k = Math.floor((Number(m[2]) - 1) / p);
  return findEstimate(r, 'proportion', COMPONENTS[k], r.traits[i])!;
}

/** The card's models, components, means and intervals against OpenMx's. */
function againstOpenMx(r: TwinResult, ref: RefModel) {
  against({
    label: `scripts/validation/twin_ace.R: OpenMx ${REF.OpenMx}, the ${ref.model} model in matrix form (mxRun), its nested models and its intervals`,
    level: 'native',
  });
  same('warnings', r.warnings.join('; '), '');
  same(
    'models',
    r.fits.map((f) => f.model).join(' '),
    [ref.model, ...ref.nested.map((n) => n.model)].join(' '),
  );
  near(`${ref.model}: −2 log-likelihood`, -2 * r.fits[0].logLik, ref.m2ll, 1e-5);
  same(`${ref.model}: parameters`, r.fits[0].npar, ref.npar);
  same(`${ref.model}: converged`, String(r.fits[0].converged), 'true');
  ref.nested.forEach((n, i) => {
    const f = r.fits[i + 1];
    near(`${n.model}: −2 log-likelihood`, -2 * f.logLik, n.m2ll, 1e-5);
    same(`${n.model}: parameters`, f.npar, n.npar);
  });
  for (const k of ref.model.split('') as TwinComponent[]) {
    ref[k].forEach((row, i) =>
      row.forEach((v, j) => near(`${k}[${i + 1},${j + 1}]`, r.components[k]![i][j], v, 1e-5)),
    );
  }
  ref.mu.forEach((m, i) => near(`mean of ${r.traits[i]}`, r.means[i], m, 1e-4));
  r.beta.forEach((b) =>
    b.weights.forEach((w, i) => near(`${b.covariate} → ${r.traits[i]}`, w, ref.b[i], 1e-5)),
  );
  for (const ci of ref.ci) {
    const e = quantity(r, ci.name);
    const label = `${e.kind === 'correlation' ? 'r' : ''}${e.component} of ${e.traits[0] === e.traits[1] ? e.traits[0] : e.traits.join(' ↔ ')}`;
    near(`${label}: estimate`, e.est!, ci.est, 1e-5);
    if (ci.profileLower !== undefined && ci.profileUpper !== undefined) {
      // (OpenMx's exact profile: the model rewritten with the share held at each value)
      near(`${label}: lower limit (OpenMx's exact profile)`, e.lower!, ci.profileLower, 2e-5);
      near(`${label}: upper limit (OpenMx's exact profile)`, e.upper!, ci.profileUpper, 2e-5);
      continue;
    }
    for (const side of ['lower', 'upper'] as const) {
      const bound = ci[side] as number;
      const fit = side === 'lower' ? ci.lowerFit : ci.upperFit;
      const got = e[side]!;
      if (Math.abs(fit - ref.target) < 0.002) {
        near(`${label}: ${side} limit (mxCI, on its target)`, got, bound, 5e-4);
      } else {
        // (mxCI stopped past its target -2LL, so its bound is a little too far out: the card's lies just inside)
        const inside = side === 'lower' ? got - bound : bound - got;
        same(
          `${label}: ${side} limit inside mxCI’s (which ends ${(fit - ref.target).toFixed(3)} past its target)`,
          String(inside > -1e-6 && inside < 0.01),
          'true',
        );
      }
    }
  }
}

async function cards() {
  const opened = await open('openmx-twindata-ace', 'Twin models (ACE, ADE)', ['stats']);
  const runPanel = async (p: ExamplePanel, more: Record<string, unknown> = {}) => {
    const options = opened.t.parseOptions({
      ...opened.t.defaults(opened.ctx),
      ...panelPreset(p),
      ...more,
    })!;
    return (await opened.t.run(options as never, opened.ctx, () => {})) as TwinResult;
  };
  return { opened, runPanel };
}

it('openmx-twindata-ace: the ACE model of BMI as classic Mx and OpenMx give it, with exact profile intervals', async () => {
  const { opened } = await cards();
  const r = await opened.run<TwinResult>();
  against({
    label:
      'Classic Mx, as hard-coded in OpenMx’s demo/UnivariateTwinAnalysis_MatrixRaw.R (omxCheckCloseEnough, ±0.001)',
    level: 'published',
  });
  same('MZ pairs (with a BMI value)', r.n.mz, 566);
  same('DZ pairs (with a BMI value)', r.n.dz, 349);
  near('−2 log-likelihood', -2 * r.fits[0].logLik, 4067.663, 0.001);
  near('A', r.components.A![0][0], 0.6173023, 0.001);
  near('C', r.components.C![0][0], 5.595822e-14, 0.001);
  near('E', r.components.E![0][0], 0.1730462, 0.001);
  near('mean', r.means[0], 21.39293, 0.001);
  near('AE: −2 log-likelihood (C = 0 costs nothing)', -2 * r.fits[1].logLik, 4067.663, 0.001);
  againstOpenMx(r, REF.uni);
}, 600_000);

it('openmx-twindata-ace: height and BMI, the Cholesky ACE model, as classic Mx and OpenMx give it', async () => {
  const { opened, runPanel } = await cards();
  const r = await runPanel(opened.ex.morePanels![0]);
  against({
    label:
      'Classic Mx, as printed in OpenMx’s models/passing/TwinAnalysis_Multivariate_Matrix_Raw.R (3 decimals)',
    level: 'published',
  });
  near('−2 log-likelihood', -2 * r.fits[0].logLik, -1500.46, 0.001);
  // The standardised Cholesky paths SD⁻¹ X (X the lower-triangular Cholesky factor of A and of E, positive diagonal)
  const V = r.components.A!.map((row, i) =>
    row.map((a, j) => a + r.components.C![i][j] + r.components.E![i][j]),
  );
  const sd = [Math.sqrt(V[0][0]), Math.sqrt(V[1][1])];
  const chol = (m: number[][]) => {
    const l11 = Math.sqrt(m[0][0]);
    const l21 = m[1][0] / l11;
    return [l11, l21, Math.sqrt(m[1][1] - l21 * l21)];
  };
  const [a11, a21, a22] = chol(r.components.A!);
  const [e11, e21, e22] = chol(r.components.E!);
  const printed: [string, number, number][] = [
    ['a: ht on A1', a11 / sd[0], 0.938],
    ['a: bmi on A1', a21 / sd[1], -0.03],
    ['a: bmi on A2', a22 / sd[1], 0.883],
    ['e: ht on E1', e11 / sd[0], 0.345],
    ['e: bmi on E1', e21 / sd[1], -0.145],
    ['e: bmi on E2', e22 / sd[1], 0.445],
  ];
  for (const [label, got, want] of printed) near(`standardised path, ${label}`, got, want, 0.0005);
  againstOpenMx(r, REF.biv);
}, 600_000);

it('openmx-twindata-ace: the ADE model of BMI with age on the means, as OpenMx gives it', async () => {
  const { opened, runPanel } = await cards();
  const r = await runPanel(opened.ex.morePanels![1]);
  againstOpenMx(r, REF.ade);
}, 600_000);

it('openmx-twindata-ace: the interval level and the intervals switch reach the profile intervals', async () => {
  const { opened, runPanel } = await cards();
  const [panel] = examplePanels(opened.ex);
  const at95 = await runPanel(panel, { level: 0.95 });
  const at90 = await runPanel(panel, { level: 0.9 });
  const none = await runPanel(panel, { intervals: false });
  const a = (r: TwinResult) => findEstimate(r, 'proportion', 'A', r.traits[0])!;
  same('A of BMI: the same estimate at both levels', a(at90).est!, a(at95).est!);
  same('90% lower limit above the 95% one', String(a(at90).lower! > a(at95).lower!), 'true');
  same('90% upper limit below the 95% one', String(a(at90).upper! < a(at95).upper!), 'true');
  same(
    'no intervals when switched off',
    String(a(none).lower === null && a(none).upper === null),
    'true',
  );
  same('estimate without intervals', a(none).est!, a(at95).est!);
}, 900_000);
