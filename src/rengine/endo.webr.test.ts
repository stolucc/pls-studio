// Endogeneity methods in webR against native R (scripts/validation/endo.R):
// REndo's copula control function, hetErrorsIV and higherMomentsIV on REndo's
// example data (written out here, since REndo cannot load in the browser's R),
// ivreg on Kmenta and sampleSelection (two-step) on Mroz87.
// Run with npm run test:webr.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { rCall } from './bridge';
import { endoR, endoScriptR, type EndoInput } from './endo';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'endo', 'reference.json'), 'utf8'),
);
const rendo = (n: string) =>
  parseCsv(
    readFileSync(join(__dirname, '..', '..', 'public', 'examples', 'rendo', `${n}.csv`), 'utf8'),
  ).dataset;
const pkgData = async (pkg: 'ivreg' | 'sampleSelection', name: string) => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: pkg, name, na: [] },
    pkg,
  );
  return {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
};
const base: EndoInput = {
  method: 'iv',
  outcome: 'y',
  exogenous: ['X1', 'X2'],
  endogenous: ['P'],
  instruments: [],
  hetRegressors: ['X1', 'X2'],
  hmTypes: [],
  selection: { outcome: '', regressors: [] },
  heckmanMethod: '2step',
  boot: { samples: 200, seed: 1, confidence: 0.95 },
};
const term = (t: string) =>
  t === '(Intercept)' ? 'Intercept' : t.replace(/^PStar\.(.*)$/, 'P* ($1)');

it('Gaussian copula (two continuous endogenous regressors) equals REndo::copulaCorrection, bootstrap included', async () => {
  const r = await endoR(rendo('dataCopCont2'), {
    ...base,
    method: 'copula',
    endogenous: ['P1', 'P2'],
  });
  for (const c of ref.copula.summary) {
    const m = r.coefficients.find((x) => x.term === term(c.term))!;
    expect(m, c.term).toBeDefined();
    expect(m.est).toBeCloseTo(c.est, 10);
    expect(m.se!).toBeCloseTo(c.se, 10);
    expect(m.ciLow!).toBeCloseTo(c.ciLow, 10);
    expect(m.ciHigh!).toBeCloseTo(c.ciHigh, 10);
  }
  expect(r.normality.map((x) => x.variable)).toEqual(['P1', 'P2']);
  expect(r.ols.length).toBe(5);
  const script = await endoScriptR(rendo('dataCopCont2'), {
    ...base,
    method: 'copula',
    endogenous: ['P1', 'P2'],
  });
  expect(script).toContain('pstar <- function(v)');
  // Base R only: no library() or install.packages() line (the instrument methods load ivreg).
  expect(script).not.toMatch(/library\(|install\.packages/);
  expect(script).toContain('base R only, no packages needed');
  expect(
    await endoScriptR(rendo('dataCopCont2'), { ...base, method: 'het', endogenous: ['P1'] }),
  ).toContain('library(ivreg)');
  // The exported script runs in a plain R installation (the system R here, whatever packages it has).
  const rscript = spawnSync('Rscript', ['--version'], { encoding: 'utf8' });
  if (rscript.status === 0) {
    const dir = mkdtempSync(join(tmpdir(), 'copula-'));
    writeFileSync(join(dir, 'copula.R'), script);
    const run = spawnSync('Rscript', ['copula.R'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 300_000,
    });
    expect(run.status, run.stderr.slice(-2000)).toBe(0);
    expect(run.stdout).toContain('PStar.P1');
  }
  // Out-of-range bootstrap settings are named, not just refused.
  await expect(
    endoR(rendo('dataCopCont2'), {
      ...base,
      method: 'copula',
      endogenous: ['P1', 'P2'],
      boot: { samples: 200_000, seed: 1, confidence: 0.95 },
    }),
  ).rejects.toThrow('between 10 and 100,000 (got 200000)');
}, 900_000);

it('copula: the likelihood and the P* rule reach R and change the fit; the exported likelihood script runs', async () => {
  const one = {
    ...base,
    method: 'copula' as const,
    boot: { samples: 20, seed: 1, confidence: 0.95 },
  };
  const d = rendo('dataCopCont');
  const ols = await endoR(d, one);
  const ml = await endoR(d, { ...one, copulaFit: 'ml' });
  const legacy = await endoR(d, { ...one, copulaPstar: 'legacy' });
  const est = (r: typeof ols) => r.coefficients.find((c) => c.term === 'P')!.est;
  expect(ols.copulaMl).toBeNull();
  expect(ml.copulaFit).toBe('ml');
  expect(ml.coefficients.some((c) => c.term.startsWith('P*'))).toBe(false);
  expect(ml.copulaMl!.rho).toBeGreaterThan(0.2);
  // (with normal errors the copula likelihood factorises into the augmented regression, ε | P* normal with mean
  // ρσP*: the two estimators agree up to REndo's bounds on the errors' CDF; the likelihood adds ρ and σ)
  expect(est(ml)).toBeCloseTo(est(ols), 4);
  expect(ml.copulaMl!.rho * ml.copulaMl!.sigma).toBeCloseTo(
    ols.coefficients.find((c) => c.term === 'P* (P)')!.est,
    3,
  );
  expect(legacy.copulaPstar).toBe('legacy');
  expect(est(legacy)).not.toBeCloseTo(est(ols), 4);
  await expect(
    endoR(rendo('dataCopCont2'), { ...one, endogenous: ['P1', 'P2'], copulaFit: 'ml' }),
  ).rejects.toThrow('The copula likelihood handles one continuous endogenous regressor');
  const script = await endoScriptR(d, { ...one, copulaFit: 'ml', copulaPstar: 'legacy' });
  expect(script).toContain('copula_nll <- function(par, yv, X, ps)');
  expect(script).toContain('U[U == 1] <- 1 - 1e-7');
  const rscript = spawnSync('Rscript', ['--version'], { encoding: 'utf8' });
  if (rscript.status === 0) {
    const dir = mkdtempSync(join(tmpdir(), 'copula-ml-'));
    writeFileSync(join(dir, 'copula.R'), script);
    const run = spawnSync('Rscript', ['copula.R'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 300_000,
    });
    expect(run.status, run.stderr.slice(-2000)).toBe(0);
    expect(run.stdout).toContain('logLik');
  }
}, 900_000);

it('heteroskedasticity-based instruments equal REndo::hetErrorsIV', async () => {
  const r = await endoR(rendo('dataHetIV'), { ...base, method: 'het' });
  for (const c of ref.het.coef) {
    const m = r.coefficients.find((x) => x.term === term(c.term))!;
    expect(m.est, c.term).toBeCloseTo(c.est, 10);
    expect(m.se!).toBeCloseTo(c.se, 10);
  }
  expect(r.heteroskedasticity.map((x) => x.variable)).toEqual(['X1', 'X2']);
}, 900_000);

it('higher-moment instruments equal REndo::higherMomentsIV (gp with g = x², and yp)', async () => {
  const r = await endoR(rendo('dataHigherMoments'), {
    ...base,
    method: 'hm',
    hmTypes: ['gp', 'yp'],
  });
  for (const c of ref.hm.coef) {
    const m = r.coefficients.find((x) => x.term === term(c.term))!;
    expect(m.est, c.term).toBeCloseTo(c.est, 10);
    expect(m.se!).toBeCloseTo(c.se, 10);
  }
}, 900_000);

it('latent instrumental variables equal REndo::latentIV (dataLatentIV)', async () => {
  const r = await endoR(rendo('dataLatentIV'), { ...base, method: 'liv', exogenous: [] });
  expect(r.engine.package).toBe('optimx');
  const names: Record<string, string> = {
    '(Intercept)': 'Intercept',
    P: 'P',
    pi1: 'Mean of P, group 1 (pi1)',
    pi2: 'Mean of P, group 2 (pi2)',
    theta5: 'Probability of group 1 (theta5)',
    theta6: 'Outcome error variance (theta6)',
    theta7: 'Error covariance (theta7)',
    theta8: 'Regressor error variance (theta8)',
  };
  for (const c of ref.liv.coef) {
    const m = r.coefficients.find((x) => x.term === names[c.term])!;
    expect(m, c.term).toBeDefined();
    expect(m.est).toBeCloseTo(c.est, 6);
    expect(m.se!).toBeCloseTo(c.se, 4);
  }
  await expect(
    endoR(rendo('dataLatentIV'), { ...base, method: 'liv', exogenous: ['Z'] }),
  ).rejects.toThrow(/no other regressors/);
}, 900_000);

it('instrumental variables on Kmenta equal ivreg, with its diagnostics', async () => {
  const d = await pkgData('ivreg', 'Kmenta');
  const r = await endoR(d, {
    ...base,
    outcome: 'Q',
    exogenous: ['D'],
    endogenous: ['P'],
    instruments: ['F', 'A'],
  });
  for (const c of ref.iv.coef)
    expect(r.coefficients.find((x) => x.term === term(c.term))!.est).toBeCloseTo(c.est, 10);
  ref.iv.diagnostics.forEach((g: { test: string; stat: number }, i: number) => {
    expect(r.diagnostics[i].test).toBe(g.test);
    expect(r.diagnostics[i].stat).toBeCloseTo(g.stat, 8);
  });
}, 900_000);

it('Heckman two-step on Mroz87 equals sampleSelection', async () => {
  const d = await pkgData('sampleSelection', 'Mroz87');
  const r = await endoR(d, {
    ...base,
    method: 'heckman',
    outcome: 'wage',
    exogenous: ['exper', 'educ', 'city'],
    endogenous: [],
    selection: { outcome: 'lfp', regressors: ['age', 'faminc', 'kids5', 'educ'] },
    heckmanMethod: '2step',
  });
  ref.heckman_2step.coef.forEach((c: { est: number }, i: number) =>
    expect(r.coefficients[i].est).toBeCloseTo(c.est, 8),
  );
  expect(r.coefficients.filter((x) => x.equation === 'selection')).toHaveLength(5);
  expect(r.selection).toEqual({ selected: 428, total: 753 });
}, 900_000);

it('reads only the columns of its own method: fields left from another method neither fail nor drop rows', async () => {
  // The data hold the copula's columns only (endo.ts sends just those); instruments and a selection equation
  // chosen under 2SLS and Heckman are still in the request.
  const d = rendo('dataCopCont2');
  const clean = await endoR(d, { ...base, method: 'copula', endogenous: ['P1', 'P2'] });
  const stale = await endoR(d, {
    ...base,
    method: 'copula',
    endogenous: ['P1', 'P2'],
    instruments: ['Z_gone'],
    selection: { outcome: 'S_gone', regressors: ['W_gone'] },
  });
  expect(stale.n).toBe(clean.n);
  expect(stale.coefficients.map((x) => x.est)).toEqual(clean.coefficients.map((x) => x.est));
}, 900_000);
