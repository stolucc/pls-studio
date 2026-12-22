// Bollen (1989) by ML, GLS and ULS under lavaan in webR: the union sentiment estimates of Table 4.3, the
// democracy panel's estimates and overall fit of Tables 8.3 and 8.4 (GFI, AGFI, NFI, RFI, IFI, TLI), and
// the MIMIC model's GFI and AGFI (ch. 9), against the book and the built-in engine.
// Run with npm run test:webr.

import { afterAll, beforeAll, expect, it } from 'vitest';
import { hoelterCn, incrementalIndices } from '../components/results/CbTabs';
import { estimateCb, type CbResult } from '../engine/cbsem';
import type { Dataset, ModelSpec } from '../engine/types';
import { DEFAULT_SETTINGS, toSpec, type ModelState } from '../model/project';
import { rCall, type RPackage } from '../rengine/bridge';
import { estimateCbLavaan } from '../rengine/lavaan';
import { compareModelsR } from '../rengine/cbDiag';
import { bollenStineR } from '../rengine/cbExtras';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { against, example, near, same } from '../validation/record';
import { builtinDefinition } from '../validation/textbook';
import { makeCauseExample, makeDemocracyPanelExample, makeUnionExample } from './bollen1989';
import { exampleModel, PACKAGE_EXAMPLES } from './packages';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const BOOK = {
  label: 'Bollen (1989), Structural Equations with Latent Variables: printed results',
  level: 'published' as const,
};

/** The least-squares estimators use N − 1 themselves: the Wishart likelihood is an ML option. */
function lsSpec(model: ModelState, uls = false): ModelSpec {
  const { likelihood: _l, ...rest } = model;
  return { ...toSpec(rest), ...(uls ? { ulsWeights: 'lisrel' as const } : {}) };
}
function est(r: CbResult, lhs: string, op: string, rhs: string) {
  const e = r.estimates.find(
    (x) =>
      x.op === op &&
      ((x.lhs === lhs && x.rhs === rhs) || (op === '~~' && x.lhs === rhs && x.rhs === lhs)),
  );
  expect(e, `${lhs} ${op} ${rhs}`).toBeTruthy();
  return e!;
}

it('union sentiment: ML, GLS and ULS as LISREL reproduce Table 4.3', async () => {
  const ex = makeUnionExample(DEFAULT_SETTINGS);
  example('bollen-union-estimators', {
    title: 'Union sentiment by ML, GLS and ULS (Bollen 1989, Table 4.3)',
    method: 'CB-SEM',
    packages: ['lavaan'],
    definition: builtinDefinition(ex),
  });
  const KEYS: Record<string, [string, string, string]> = {
    g12: ['deference', '~', 'age'],
    g22: ['activism', '~', 'age'],
    g31: ['sentiment', '~', 'years'],
    b21: ['activism', '~', 'deference'],
    b31: ['sentiment', '~', 'deference'],
    b32: ['sentiment', '~', 'activism'],
    psi11: ['deference', '~~', 'deference'],
    psi22: ['activism', '~~', 'activism'],
    psi33: ['sentiment', '~~', 'sentiment'],
    phi11: ['years', '~~', 'years'],
    phi21: ['years', '~~', 'age'],
  };
  const PRINTED: Record<'GLS' | 'ML' | 'ULS', Record<string, number>> = {
    GLS: {
      g12: -0.088,
      g22: 0.058,
      g31: 0.861,
      b21: -0.288,
      b31: -0.214,
      b32: 0.853,
      psi11: 12.904,
      psi22: 8.444,
      psi33: 19.343,
      phi11: 1.014,
      phi21: 7.139,
    },
    ML: {
      g12: -0.087,
      g22: 0.058,
      g31: 0.86,
      b21: -0.285,
      b31: -0.218,
      b32: 0.85,
      psi11: 12.961,
      psi22: 8.489,
      psi33: 19.454,
      phi11: 1.021,
      phi21: 7.139,
    },
    ULS: {
      g12: -0.087,
      g22: 0.058,
      g31: 1.332,
      b21: -0.284,
      b31: -0.192,
      b32: 0.846,
      psi11: 12.959,
      psi22: 8.475,
      psi33: 18.838,
      phi11: 0.774,
      phi21: 7.139,
    },
  };
  for (const e of ['ML', 'GLS', 'ULS'] as const) {
    const spec = e === 'ML' ? toSpec(ex.model) : lsSpec(ex.model, e === 'ULS');
    const r = await estimateCbLavaan(ex.data, spec, 'casewise', e);
    expect(r.converged, e).toBe(true);
    against(BOOK);
    for (const [k, v] of Object.entries(PRINTED[e])) {
      const [l, op, rr] = KEYS[k];
      // Three printed decimals of a fit to a matrix printed to three decimals (LISREL VI's convergence: ULS ψ22
      // 8.479 against 8.475).
      const tol = e === 'ULS' && k === 'psi22' ? 0.005 : Math.max(0.0015, Math.abs(v) * 0.0006);
      near(`${e} ${k} (Bollen)`, est(r, l, op, rr).est, v, tol);
    }
    if (e !== 'ULS') {
      same(`${e} df (Bollen)`, r.fit.df, 3);
      near(`${e} χ² (Bollen)`, r.fit.chisq, e === 'GLS' ? 1.25 : 1.26, 0.015);
    }
    // The built-in engine on the same matrix (not recorded as evidence: a cross-check of the two engines).
    const b = estimateCb(ex.data, spec, 'casewise', e);
    for (const [k] of Object.entries(PRINTED[e])) {
      const [l, op, rr] = KEYS[k];
      expect(Math.abs(est(r, l, op, rr).est - est(b, l, op, rr).est), `${e} ${k}`).toBeLessThan(
        1e-4,
      );
    }
    expect(Math.abs(r.fit.gfi! - b.fit.gfi!), `${e} GFI`).toBeLessThan(1e-5);
    expect(r.fit.chisq, `${e} χ²`).toBeCloseTo(b.fit.chisq, 4);
    const se = (x: CbResult) => est(x, 'sentiment', '~', 'years').se!;
    expect(Math.abs(se(r) - se(b)), `${e} se γ31`).toBeLessThan(1e-4);
  }
}, 600_000);

it('ULS from a covariance matrix (lavaan’s weighting) runs and agrees with the built-in engine', async () => {
  // (lavaan 0.7's ULS standard errors from a matrix need the asymptotic covariance of the (co)variances: the app
  // passes the normal-theory one; before, every ULS fit to a matrix stopped with an error)
  const ex = makeUnionExample(DEFAULT_SETTINGS);
  const r = await estimateCbLavaan(ex.data, lsSpec(ex.model), 'casewise', 'ULS');
  const b = estimateCb(ex.data, lsSpec(ex.model), 'casewise', 'ULS');
  expect(r.converged).toBe(true);
  for (const e of b.estimates) {
    const x = est(r, e.lhs, e.op, e.rhs);
    expect(Math.abs(x.est - e.est), `${e.lhs} ${e.op} ${e.rhs}`).toBeLessThan(1e-4);
    if (e.se) expect(Math.abs(x.se! - e.se), `se ${e.lhs} ${e.op} ${e.rhs}`).toBeLessThan(1e-4);
  }
  expect(r.fit.chisq).toBeCloseTo(b.fit.chisq, 4);
  expect(r.fit.chisq).toBeCloseTo(1.4904, 4);
}, 600_000);

it('the democracy panel: Tables 8.3 and 8.4 by ML, GLS and ULS as LISREL', async () => {
  const ex = makeDemocracyPanelExample(DEFAULT_SETTINGS);
  example('bollen-democracy-panel', {
    title:
      'Industrialisation and political democracy, loadings equal over time (Bollen 1989, ch. 8)',
    method: 'CB-SEM',
    packages: ['lavaan'],
    definition: builtinDefinition(ex),
  });
  against(BOOK);
  const ml = await estimateCbLavaan(ex.data, toSpec(ex.model), 'casewise', 'ML');
  same('ML df (Bollen)', ml.fit.df, 38);
  near('ML χ² (Bollen 39.6)', ml.fit.chisq, 39.6, 0.05);
  const idx = incrementalIndices(ml.fit)!;
  // Table 8.4, ML column, to two decimals: Δ1 .95, Δ2 1.00, ρ1 .92, ρ2 1.00, GFI .92, AGFI .86
  near('ML NFI, Δ1 (Bollen)', idx.nfi, 0.95, 0.005);
  near('ML IFI, Δ2 (Bollen)', idx.ifi, 1.0, 0.005);
  near('ML RFI, ρ1 (Bollen)', idx.rfi, 0.92, 0.005);
  near('ML TLI, ρ2 (Bollen)', ml.fit.tli, 1.0, 0.005);
  near('ML GFI (Bollen)', ml.fit.gfi!, 0.92, 0.005);
  near('ML AGFI (Bollen)', ml.fit.agfi!, 0.86, 0.005);
  // Table 8.3, ML column: γ11 1.47 (.40), γ21 .60 (.23), β21 .87 (.08), λ6 2.18 (.14), λ7 1.82 (.15)
  near('ML γ11 (Bollen)', est(ml, 'dem60', '~', 'ind60').est, 1.47, 0.006);
  near('ML γ21 (Bollen)', est(ml, 'dem65', '~', 'ind60').est, 0.6, 0.006);
  near('ML β21 (Bollen)', est(ml, 'dem65', '~', 'dem60').est, 0.87, 0.006);
  near('ML λ6 (Bollen)', est(ml, 'ind60', '=~', 'x2').est, 2.18, 0.006);
  near('ML λ7 (Bollen)', est(ml, 'ind60', '=~', 'x3').est, 1.82, 0.006);
  near('ML se γ11 (Bollen)', est(ml, 'dem60', '~', 'ind60').se!, 0.4, 0.006);

  const gls = await estimateCbLavaan(ex.data, lsSpec(ex.model), 'casewise', 'GLS');
  // GLS: χ² 38.6, γ11 1.81 (.45), γ21 .72 (.28), β21 .80 (.08), λ6 2.24 (.16), λ7 1.89 (.18), GFI .91
  near('GLS χ² (Bollen)', gls.fit.chisq, 38.6, 0.05);
  near('GLS γ11 (Bollen)', est(gls, 'dem60', '~', 'ind60').est, 1.81, 0.006);
  near('GLS se γ11 (Bollen)', est(gls, 'dem60', '~', 'ind60').se!, 0.45, 0.006);
  near('GLS γ21 (Bollen)', est(gls, 'dem65', '~', 'ind60').est, 0.72, 0.006);
  near('GLS β21 (Bollen)', est(gls, 'dem65', '~', 'dem60').est, 0.8, 0.006);
  near('GLS λ6 (Bollen)', est(gls, 'ind60', '=~', 'x2').est, 2.24, 0.006);
  near('GLS λ7 (Bollen)', est(gls, 'ind60', '=~', 'x3').est, 1.89, 0.006);
  near('GLS GFI (Bollen)', gls.fit.gfi!, 0.91, 0.005);

  const uls = await estimateCbLavaan(ex.data, lsSpec(ex.model, true), 'casewise', 'ULS');
  // ULS: λ6 2.06, λ7 1.62, γ11 1.32, γ21 .41, β21 .92; GFI .99, AGFI .99
  near('ULS λ6 (Bollen)', est(uls, 'ind60', '=~', 'x2').est, 2.06, 0.006);
  near('ULS λ7 (Bollen)', est(uls, 'ind60', '=~', 'x3').est, 1.62, 0.006);
  near('ULS γ11 (Bollen)', est(uls, 'dem60', '~', 'ind60').est, 1.32, 0.006);
  near('ULS γ21 (Bollen)', est(uls, 'dem65', '~', 'ind60').est, 0.41, 0.006);
  near('ULS β21 (Bollen)', est(uls, 'dem65', '~', 'dem60').est, 0.92, 0.006);
  near('ULS GFI (Bollen)', uls.fit.gfi!, 0.99, 0.005);
  near('ULS AGFI (Bollen)', uls.fit.agfi!, 0.99, 0.005);
}, 600_000);

it('the MIMIC model of chapter 9: GFI .98, AGFI .91 in lavaan and the built-in engine', async () => {
  const ex = makeCauseExample(DEFAULT_SETTINGS, 'mimic');
  const r = await estimateCbLavaan(ex.data, toSpec(ex.model), 'casewise', 'ML');
  const b = estimateCb(ex.data, toSpec(ex.model), 'casewise', 'ML');
  expect(r.fit.gfi).toBeCloseTo(b.fit.gfi!, 5);
  expect(r.fit.agfi).toBeCloseTo(b.fit.agfi!, 5);
  expect(r.fit.gfi).toBeCloseTo(0.9756, 4);
}, 600_000);

it('sympathy and anger (ch. 7): every overall fit measure Bollen lists, with Hoelter’s critical N', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'bollen-sympathy-anger')!;
  example(ex.id, { title: ex.title, method: 'CB-SEM', packages: [ex.package], definition: ex });
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: ex.data.package, name: ex.data.name, na: [] },
    ex.data.package as RPackage,
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
  const model = exampleModel(ex);
  expect(model.likelihood).toBe('wishart');
  const r = await estimateCbLavaan(data, toSpec(model), 'casewise', 'ML');
  expect(r.n).toBe(138);
  against(BOOK);
  // Bollen (1989), p. 282: χ² 9.6 (df 8), Δ1 .98, Δ2 1.00, ρ1 .96, ρ2 .99, GFI .98, AGFI .94, CN 222 (α = .05),
  // χ²/df 1.2, standardised χ² 0.4
  same('df (Bollen)', r.fit.df, 8);
  near('χ² (Bollen)', r.fit.chisq, 9.6, 0.05);
  const idx = incrementalIndices(r.fit)!;
  near('Δ1, NFI (Bollen)', idx.nfi, 0.98, 0.005);
  near('Δ2, IFI (Bollen)', idx.ifi, 1.0, 0.005);
  near('ρ1, RFI (Bollen)', idx.rfi, 0.96, 0.005);
  near('ρ2, TLI (Bollen)', r.fit.tli, 0.99, 0.005);
  near('GFI (Bollen)', r.fit.gfi!, 0.98, 0.005);
  near('AGFI (Bollen)', r.fit.agfi!, 0.94, 0.005);
  // (Bollen prints the critical N as a whole number of cases: 222.70 truncated)
  near('Hoelter’s CN, α = .05 (Bollen)', hoelterCn(r.fit.chisq, r.fit.df, r.n, 0.05)!, 222.5, 0.5);
  near('χ²/df (Bollen)', r.fit.chisq / r.fit.df, 1.2, 0.05);
  near('standardised χ² (Bollen)', (r.fit.chisq - r.fit.df) / Math.sqrt(2 * r.fit.df), 0.4, 0.05);
  // the built-in engine on the same data
  const b = estimateCb(data, toSpec(model), 'casewise', 'ML');
  expect(b.fit.gfi).toBeCloseTo(r.fit.gfi!, 5);
  expect(b.fit.agfi).toBeCloseTo(r.fit.agfi!, 5);
}, 600_000);

it('Bollen & Stine (1992): the democracy models A and B, their bootstrap p and the bootstrap of the χ² difference', async () => {
  // Model A: the panel with six error covariances (Figure 3); model B: the same without them.
  const ex = makeDemocracyPanelExample(DEFAULT_SETTINGS);
  const specA = toSpec(ex.model);
  const specB = toSpec({ ...ex.model, correlations: [] });
  example('bollen-democracy-panel', {
    title:
      'Industrialisation and political democracy, loadings equal over time (Bollen 1989, ch. 8)',
    method: 'CB-SEM',
    packages: ['lavaan'],
    definition: builtinDefinition(ex),
  });
  against({
    label:
      'Bollen & Stine (1992), Sociological Methods & Research 21(2), pp. 218–220: the industrialization and political democracy example',
    level: 'published',
  });
  const call = (spec: ModelSpec) => ({
    data: ex.data,
    spec,
    missing: 'casewise' as const,
    estimator: 'ML' as const,
    interaction: 'product' as const,
  });
  const r = await compareModelsR(call(specA), specB, 'auto', { samples: 250, seed: 1 });
  // "T_A is 39.6 with 38 df for model A and T_B is 73.6 with 44 df for model B"
  near('T_A (Bollen & Stine 39.6)', r.fit1.chisq!, 39.6, 0.05);
  same('df of model A (Bollen & Stine)', r.fit1.df!, 38);
  near('T_B (Bollen & Stine 73.6)', r.fit2.chisq!, 73.6, 0.05);
  same('df of model B (Bollen & Stine)', r.fit2.df!, 44);
  // "(T_B − T_A) equal to 34 with 6 df ... (p < 0.001)"
  near('T_B − T_A (Bollen & Stine 34)', r.lrt.chisq!, 34, 0.5);
  same('Δdf (Bollen & Stine)', r.lrt.df!, 6);
  expect(r.lrt.p!).toBeLessThan(0.001);
  // The modified bootstrap under model B: "none of the bootstrapped differences was this large"
  const bs = r.bollenStine!;
  expect(bs.error).toBeFalsy();
  same('data transformed under model B, the more restricted', bs.restricted!, 2);
  near('bootstrapped difference: the observed one', bs.observed!, r.lrt.chisq!, 1e-6);
  same('Δdf of the bootstrapped difference', bs.df!, 6);
  expect(bs.used!).toBeGreaterThanOrEqual(245);
  expect(bs.samples).toBe(250);
  near('Bollen–Stine p of the difference (Bollen & Stine: near zero)', bs.p!, 0, 0.01);
  // Model B alone: "The T_B of 73.6 has a bootstrap p value of 0.055" (250 replications; the Monte Carlo
  // standard error of a p near .05 from 250 draws is about .014).
  const b = await bollenStineR(call(specB), { samples: 250, seed: 1 });
  near('Bollen–Stine p of model B (Bollen & Stine .055, 250 draws)', b.p, 0.055, 0.035);
}, 1_800_000);
