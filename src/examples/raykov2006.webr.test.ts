// Raykov & Marcoulides (2006), A First Course in Structural Equation Modeling, 2nd ed.: EQS prints, next to the ML χ²,
// the normal-theory reweighted least squares χ² (RLS: Browne 1974), which the app shows as a CB-SEM fit row. Three
// models from the book's printed covariance matrices, fitted by ML with EQS's N − 1 (the Wishart likelihood):
// the 8-variable CFA of ch. 4 (N = 250), the structural regression model of ch. 5 (N = 220) and the latent change
// model with means of ch. 13 (N = 161). Run with npm run test:webr.
import { hoelterCn, incrementalIndices } from '../components/results/CbTabs';
import { afterAll, beforeAll, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { estimateCbLavaan } from '../rengine/lavaan';
import { reliabilityR } from '../rengine/tests';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** The full matrix from a lower triangle given row by row. */
function full(lower: number[], p: number): number[][] {
  const S = Array.from({ length: p }, () => Array<number>(p).fill(0));
  let k = 0;
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      S[i][j] = lower[k];
      S[j][i] = lower[k];
      k++;
    }
  }
  return S;
}

// Ch. 4's covariance matrix (lower triangle) of A1–A3, M1–M3, S1–S2.
const CH4 = [
  0.45, 0.32, 0.56, 0.27, 0.32, 0.45, 0.17, 0.2, 0.19, 0.55, 0.2, 0.21, 0.18, 0.3, 0.66, 0.19, 0.25,
  0.2, 0.3, 0.36, 0.61, 0.08, 0.12, 0.09, 0.23, 0.27, 0.22, 0.58, 0.11, 0.1, 0.07, 0.21, 0.25, 0.27,
  0.39, 0.62,
];

// Ch. 5's covariance matrix (lower triangle): IND1–IND3, FR11–FR13, FR21–FR23 (here i, a, b).
const CH5 = [
  56.21, 31.55, 75.55, 23.27, 28.3, 44.45, 24.48, 32.24, 22.56, 84.64, 22.51, 29.54, 20.61, 57.61,
  78.93, 22.65, 27.56, 15.33, 53.57, 49.27, 73.76, 33.24, 46.49, 31.44, 67.81, 54.76, 54.58, 141.77,
  32.56, 40.37, 25.58, 55.82, 52.33, 47.74, 98.62, 117.33, 30.32, 40.44, 27.69, 54.78, 53.44, 59.52,
  96.95, 84.87, 106.35,
];
const CH5_NAMES = ['i1', 'i2', 'i3', 'a1', 'a2', 'a3', 'b1', 'b2', 'b3'];

function specOf(syntax: string): ModelSpec {
  const spec = toSpec(makeCovariancesExplicit(parseLavaanSyntax(syntax).model));
  return { ...spec, likelihood: 'wishart' };
}

it('ch. 4 CFA: ML χ² 20.581 on 17 df, RLS χ² 18.891 and EQS’s AIC and CAIC', async () => {
  const names = ['A1', 'A2', 'A3', 'M1', 'M2', 'M3', 'S1', 'S2'];
  const data: Dataset = { names, cols: [], moments: { S: full(CH4, 8), n: 250 } };
  const spec = specOf(['F1 =~ A1 + A2 + A3', 'F2 =~ M1 + M2 + M3', 'F3 =~ S1 + S2'].join('\n'));
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  same('df', r.fit.df, 17);
  near('ML χ²', r.fit.chisq!, 20.581, 0.0005 + 1e-9);
  // Printed 18.891; S is printed to 2 decimals, so the RLS χ² is reproduced to about .002.
  near('RLS χ²', r.fit.rlsChisq!, 18.891, 0.003);
  near('ML p', r.fit.pvalue, 0.24558, 0.000005 + 1e-9);
  // EQS prints no p for the RLS χ²: the app's is its upper tail on the model's df.
  near('RLS p (as RLS χ² on 17 df)', r.fit.rlsP!, 0.3347, 0.002);
  // EQS's information criteria, printed to 5 decimals; χ² is reproduced to about .002 from the 2-decimal matrix.
  near('model AIC', r.fit.eqsAic!, -13.41865, 0.003);
  near('model CAIC', r.fit.eqsCaic!, -90.28348, 0.003);
  near('independence AIC', r.fit.eqsBaselineAic!, 745.05883, 0.05);
  near('independence CAIC', r.fit.eqsBaselineCaic!, 618.45792, 0.05);
}, 300_000);

it('ch. 5 structural regression model: RLS χ² 48.276', async () => {
  const names = ['i1', 'i2', 'i3', 'a1', 'a2', 'a3', 'b1', 'b2', 'b3'];
  const lower = CH5;
  const data: Dataset = { names, cols: [], moments: { S: full(lower, 9), n: 220 } };
  const spec = specOf(
    [
      'F1 =~ i1 + i2 + i3',
      'F2 =~ a1 + a2 + a3',
      'F3 =~ b1 + b2 + b3',
      'F2 ~ F1',
      'F3 ~ F1 + F2',
    ].join('\n'),
  );
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  same('df', r.fit.df, 24);
  near('RLS χ²', r.fit.rlsChisq!, 48.276, 0.0005 + 1e-9);
}, 300_000);

it('ch. 13 latent change model with means: RLS χ² 10.724, the mean term included', async () => {
  const names = ['t1', 't2', 't3', 't4'];
  const lower = [307.46, 296.52, 377.21, 295.02, 365.1, 392.47, 291.02, 355.88, 358.25, 376.84];
  const data: Dataset = {
    names,
    cols: [],
    moments: { S: full(lower, 4), n: 161, means: [37.48, 53.3, 54.82, 52.63] },
  };
  const spec = specOf(['F =~ 1*t1 + t2 + t3 + t4', 'F ~ 1', 't1 + t2 + t3 + t4 ~ 0*1'].join('\n'));
  const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  near('RLS χ²', r.fit.rlsChisq!, 10.724, 0.0005 + 1e-9);
}, 300_000);

/** Lower Cholesky factor of a positive definite matrix. */
function cholesky(A: number[][]): number[][] {
  const p = A.length;
  const L = Array.from({ length: p }, () => Array<number>(p).fill(0));
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) {
        s -= L[i][k] * L[j][k];
      }
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
    }
  }
  return L;
}

/** n cases whose sample covariance matrix (divisor n − 1) is exactly S: fixed scores, centred and whitened. */
function casesWithCovariance(S: number[][], n: number): number[][] {
  const p = S.length;
  // deterministic scores (a simple congruential sequence), then centred
  let seed = 12345;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648 - 0.5;
  };
  const Z = Array.from({ length: n }, () => Array.from({ length: p }, next));
  for (let j = 0; j < p; j++) {
    const m = Z.reduce((a, r) => a + r[j], 0) / n;
    Z.forEach((r) => (r[j] -= m));
  }
  const C = Array.from({ length: p }, (_, i) =>
    Array.from({ length: p }, (_, j) => Z.reduce((a, r) => a + r[i] * r[j], 0) / (n - 1)),
  );
  // whiten: W = Z (L_C^-1)', so cov(W) = I; then X = W L_S'
  const Lc = cholesky(C);
  const W = Z.map((r) => {
    const w = Array<number>(p).fill(0);
    for (let i = 0; i < p; i++) {
      let s = r[i];
      for (let k = 0; k < i; k++) {
        s -= Lc[i][k] * w[k];
      }
      w[i] = s / Lc[i][i];
    }
    return w;
  });
  const Ls = cholesky(S);
  return W.map((w) => Ls.map((row) => row.reduce((a, v, k) => a + v * w[k], 0)));
}

it('ch. 4: Cronbach’s α .835 of the eight items (EQS), from data with the printed covariance matrix', async () => {
  const names = ['A1', 'A2', 'A3', 'M1', 'M2', 'M3', 'S1', 'S2'];
  const X = casesWithCovariance(full(CH4, 8), 250);
  const data: Dataset = {
    names,
    cols: names.map((_, j) => Float64Array.from(X, (r) => r[j])),
  };
  const r = await reliabilityR(data, { type: 'scale', vars: names, confidence: 0.95 });
  near('α', r.alpha!, 0.835, 0.0005 + 1e-9);
}, 300_000);

// Ch. 4's EQS output of the three-factor model (p. 127): “RELIABILITY COEFFICIENT RHO = .891”, the model-based
// reliability of the sum of all eight indicators (semTools's total ω), next to Cronbach's α .835 (checked above).
it('ch. 4: EQS’s reliability coefficient ρ .891 of the total score (the model’s total ω)', async () => {
  const names = ['A1', 'A2', 'A3', 'M1', 'M2', 'M3', 'S1', 'S2'];
  const data: Dataset = { names, cols: [], moments: { S: full(CH4, 8), n: 250 } };
  const r = await estimateCbLavaan(
    data,
    specOf(['F1 =~ A1 + A2 + A3', 'F2 =~ M1 + M2 + M3', 'F3 =~ S1 + S2'].join('\n')),
    'casewise',
    'ML',
  );
  near('total ω (EQS ρ)', r.omegaTotal!, 0.891, 0.0005 + 1e-9);
}, 300_000);

const ABILITY_TAU = 'F1 =~ a*A1 + a*A2 + a*A3';
const MOTIVATION_TAU = 'F2 =~ b*M1 + b*M2 + b*M3';
const ASPIRATION_TAU = 'F3 =~ c*S1 + c*S2';

it('ch. 4: tau-equivalence by equality constraints, EQS’s χ² 25.74 and 28.56 and Mplus’s final model', async () => {
  const names = ['A1', 'A2', 'A3', 'M1', 'M2', 'M3', 'S1', 'S2'];
  const data: Dataset = { names, cols: [], moments: { S: full(CH4, 8), n: 250 } };
  // (equal loadings with the factor's variance free: the same fit as equal loadings with the variance at 1)
  const m1 = await estimateCbLavaan(
    data,
    specOf([ABILITY_TAU, 'F2 =~ M1 + M2 + M3', 'F3 =~ S1 + S2'].join('\n')),
    'casewise',
    'ML',
  );
  same('Ability tau-equivalent: df', m1.fit.df, 19);
  near('Ability tau-equivalent: χ² (EQS)', m1.fit.chisq, 25.74, 0.005 + 0.003);
  const m2 = await estimateCbLavaan(
    data,
    specOf([ABILITY_TAU, MOTIVATION_TAU, 'F3 =~ S1 + S2'].join('\n')),
    'casewise',
    'ML',
  );
  same('and Motivation: df', m2.fit.df, 21);
  near('and Motivation: χ² (EQS)', m2.fit.chisq, 28.56, 0.005 + 0.003);
  // The last model in Mplus (ML with N): χ² 28.713 on 22 df
  const syntax = [ABILITY_TAU, MOTIVATION_TAU, ASPIRATION_TAU].join('\n');
  const spec = toSpec(makeCovariancesExplicit(parseLavaanSyntax(syntax).model));
  const m3 = await estimateCbLavaan(data, spec, 'casewise', 'ML');
  same('all three: df', m3.fit.df, 22);
  near('all three: χ² (Mplus)', m3.fit.chisq, 28.713, 0.003);
  near('baseline χ²', m3.fit.baselineChisq!, 804.276, 0.05);
  near('log-likelihood H0', m3.fit.logl!, -1857.682, 0.01);
  near('AIC', m3.fit.aic!, 3743.364, 0.02);
  near('BIC', m3.fit.bic!, 3792.664, 0.02);
  near('RMSEA', m3.fit.rmsea, 0.035, 0.0005 + 1e-9);
  const at = (lhs: string, op: string, rhs: string) =>
    m3.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)!;
  // the common loading (variance at 1) = the factor's SD (loadings at 1)
  near('Ability loading', Math.sqrt(at('F1', '~~', 'F1').est), 0.546, 0.0005 + 0.0005);
  near('Motivation loading', Math.sqrt(at('F2', '~~', 'F2').est), 0.563, 0.0005 + 0.0005);
  near('Aspiration loading', Math.sqrt(at('F3', '~~', 'F3').est), 0.623, 0.0005 + 0.0005);
  near('F1 with F2', at('F1', '~~', 'F2').std!, 0.64, 0.0005 + 0.0005);
  near('F1 with F3', at('F1', '~~', 'F3').std!, 0.275, 0.0005 + 0.0005);
  near('F2 with F3', at('F2', '~~', 'F3').std!, 0.683, 0.0005 + 0.0005);
  near('residual A1', at('A1', '~~', 'A1').est, 0.172, 0.0005 + 0.0005);
  near('residual S2', at('S2', '~~', 'S2').est, 0.226, 0.0005 + 0.0005);
  // Mplus's standard errors from a covariance matrix: the expected information (the app's default)
  const T2 = 0.0005 + 0.0005;
  near('SE of residual A1', at('A1', '~~', 'A1').se!, 0.021, T2);
  near('SE of residual A2', at('A2', '~~', 'A2').se!, 0.024, T2);
  near('SE of residual M2', at('M2', '~~', 'M2').se!, 0.035, T2);
  near('SE of residual S1', at('S1', '~~', 'S1').se!, 0.03, T2);
  near('SE of residual S2', at('S2', '~~', 'S2').se!, 0.032, T2);
}, 300_000);

it('ch. 5: the FR13–FR23 error covariance (EQS) and loadings equal over time (LISREL’s full fit list)', async () => {
  const data: Dataset = { names: CH5_NAMES, cols: [], moments: { S: full(CH5, 9), n: 220 } };
  const base = ['F1 =~ i1 + i2 + i3', 'F2 ~ F1', 'F3 ~ F1 + F2', 'a3 ~~ b3'];
  const m1 = await estimateCbLavaan(
    data,
    specOf([...base, 'F2 =~ a1 + a2 + a3', 'F3 =~ b1 + b2 + b3'].join('\n')),
    'casewise',
    'ML',
  );
  // EQS, p. 159
  same('EQS: df', m1.fit.df, 23);
  near('EQS: χ²', m1.fit.chisq, 20.552, 0.0005 + 1e-9);
  near('EQS: p', m1.fit.pvalue, 0.6084, 0.00005 + 1e-9);
  near('EQS: RLS χ²', m1.fit.rlsChisq!, 20.011, 0.0005 + 1e-9);
  near('EQS: independence χ²', m1.fit.baselineChisq, 1177.363, 0.0005 + 1e-9);
  near('EQS: model AIC', m1.fit.eqsAic!, -25.44764, 0.00005);
  near('EQS: model CAIC', m1.fit.eqsCaic!, -126.50107, 0.00005);
  near('EQS: independence AIC', m1.fit.eqsBaselineAic!, 1105.36278, 0.0005);
  near('EQS: independence CAIC', m1.fit.eqsBaselineCaic!, 947.19219, 0.0005);
  near('EQS: NNFI', m1.fit.tli, 1.003, 0.0005 + 1e-9);
  near('EQS: CFI', m1.fit.cfi, 1, 0.0005 + 1e-9);
  // LISREL, pp. 170–171: FR12 = FR22 and FR13 = FR23
  const m2 = await estimateCbLavaan(
    data,
    {
      ...specOf([...base, 'F2 =~ a1 + l2*a2 + l3*a3', 'F3 =~ b1 + l2*b2 + l3*b3'].join('\n')),
      lisrelC2: true,
    },
    'casewise',
    'ML',
  );
  const f = m2.fit;
  same('LISREL: df', f.df, 25);
  near('LISREL: minimum fit function χ²', f.chisq, 20.937, 0.0005 + 1e-9);
  near('LISREL: p', f.pvalue, 0.696, 0.0005 + 1e-9);
  near('LISREL: NT WLS χ² (C2)', f.c2!.chisq, 20.31, 0.0005 + 1e-9);
  near('LISREL: p (C2)', f.c2!.pvalue, 0.73, 0.0005 + 1e-9);
  near('LISREL: NCP', f.c2!.ncp, 0, 1e-9);
  near('LISREL: NCP 90% upper', f.c2!.ncpHigh, 9.101, 0.0005 + 1e-9);
  near('LISREL: RMSEA', f.c2!.rmsea, 0, 1e-9);
  near('LISREL: RMSEA 90% upper', f.c2!.rmseaHigh, 0.0408, 0.00005 + 1e-9);
  near('LISREL: p (close fit)', f.c2!.rmseaP, 0.981, 0.0005 + 1e-9);
  near('LISREL: ECVI', f.c2!.ecvi, 0.297, 0.0005 + 1e-9);
  near('LISREL: ECVI 90% lower', f.c2!.ecviLow, 0.297, 0.0005 + 1e-9);
  near('LISREL: ECVI 90% upper', f.c2!.ecviHigh, 0.338, 0.0005 + 1e-9);
  near('LISREL: model AIC', f.c2!.aic, 60.31, 0.0005 + 1e-9);
  near('LISREL: model CAIC', f.c2!.caic, 148.182, 0.0005 + 1e-9);
  near('LISREL: independence χ²', f.baselineChisq, 1177.363, 0.0005 + 1e-9);
  near('LISREL: F0', f.c2!.f0, 0, 1e-9);
  near('LISREL: F0 90% upper', f.c2!.f0High, 0.0416, 0.00005 + 1e-9);
  near('LISREL: independence AIC', f.c2!.independence!.aic, 1195.363, 0.0005 + 1e-9);
  near('LISREL: independence CAIC', f.c2!.independence!.caic, 1234.905, 0.0005 + 1e-9);
  near('LISREL: independence ECVI', f.c2!.independence!.ecvi, 5.458, 0.0005 + 1e-9);
  near('LISREL: saturated AIC', f.c2!.saturated.aic, 90, 0.0005 + 1e-9);
  near('LISREL: saturated CAIC', f.c2!.saturated.caic, 287.713, 0.0005 + 1e-9);
  near('LISREL: saturated ECVI', f.c2!.saturated.ecvi, 0.411, 0.0005 + 1e-9);
  const idx = incrementalIndices(f)!;
  near('LISREL: NFI', idx.nfi, 0.982, 0.0005 + 1e-9);
  near('LISREL: PNFI', idx.pnfi, 0.682, 0.0005 + 1e-9);
  near('LISREL: IFI', idx.ifi, 1.004, 0.0005 + 1e-9);
  near('LISREL: RFI', idx.rfi, 0.974, 0.0005 + 1e-9);
  // LISREL's "Critical N" is Hoelter's CN at α = .01 (it also matches Tabachnick & Fidell's 141.770 and 168.123).
  near('LISREL: CN', hoelterCn(f.chisq, f.df, 220, 0.01)!, 464.534, 0.05);
  near('LISREL: NNFI', f.tli, 1.005, 0.0005 + 1e-9);
  near('LISREL: CFI', f.cfi, 1, 0.0005 + 1e-9);
}, 300_000);
