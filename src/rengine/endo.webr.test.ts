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
import { near } from '../validation/record';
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

// Heiss (2020), Using R for Introductory Econometrics, 2nd ed., chapter 15 (Wooldridge's Examples 15.1, 15.5 and
// 15.8, MROZ): married women in the labour force (428 with a wage), log(wage) on education instrumented by the
// father's education alone, and by both parents' education with experience and its square as exogenous regressors;
// Sargan's overidentification test n·R² = .378 (p .539). Mroz87 (sampleSelection) holds the same 753 women, wage 0
// for those not working.
it('2SLS reproduces Wooldridge’s Examples 15.1, 15.5 and 15.8 as Heiss prints them', async () => {
  const raw = await pkgData('sampleSelection', 'Mroz87');
  const col = (n: string) => raw.cols[raw.names.indexOf(n)];
  const keep = [...col('wage').keys()].filter((i) => col('wage')[i] > 0);
  const pick = (c: Float64Array) => Float64Array.from(keep, (i) => c[i]);
  const exper = pick(col('exper'));
  const d = {
    names: ['lwage', 'educ', 'exper', 'expersq', 'motheduc', 'fatheduc'],
    cols: [
      Float64Array.from(pick(col('wage')), Math.log),
      pick(col('educ')),
      exper,
      Float64Array.from(exper, (x) => x * x),
      pick(col('motheduc')),
      pick(col('fatheduc')),
    ],
  };
  expect(keep).toHaveLength(428);
  const coef = (r: Awaited<ReturnType<typeof endoR>>, t: string) =>
    r.coefficients.find((x) => x.term === t)!;
  // Example 15.1: educ .059 (.035), constant .441 (.446).
  const simple = await endoR(d, {
    ...base,
    outcome: 'lwage',
    exogenous: [],
    endogenous: ['educ'],
    instruments: ['fatheduc'],
  });
  near('15.1 educ', coef(simple, 'educ').est, 0.05917348, 5e-9);
  near('15.1 educ SE', coef(simple, 'educ').se!, 0.035, 0.0005);
  near('15.1 constant', coef(simple, 'Intercept').est, 0.441, 0.0005);
  near('15.1 constant SE', coef(simple, 'Intercept').se!, 0.446, 0.0005);
  // Example 15.5/15.8: summary(ivreg) as printed.
  const tsls = await endoR(d, {
    ...base,
    outcome: 'lwage',
    exogenous: ['exper', 'expersq'],
    endogenous: ['educ'],
    instruments: ['motheduc', 'fatheduc'],
  });
  const printed: [string, number, number][] = [
    ['Intercept', 0.0481003, 0.4003281],
    ['educ', 0.0613966, 0.0314367],
    ['exper', 0.0441704, 0.0134325],
    ['expersq', -0.000899, 0.0004017],
  ];
  for (const [t, est, se] of printed) {
    near(`${t}`, coef(tsls, t).est, est, 5e-8);
    near(`${t} SE`, coef(tsls, t).se!, se, 5e-8);
  }
  const sargan = tsls.diagnostics.find((g) => /Sargan/.test(g.test))!;
  near('Sargan', sargan.stat, 0.3780714, 1e-7);
  near('Sargan p', sargan.p!, 0.5386372, 1e-7);
}, 900_000);
