// The APIM (R/apim.R) against the reference run natively (scripts/validation/apim.R →
// src/engine/__fixtures__/apim.json): the latent APIM as dySEM 1.4.1 writes it (scriptAPIM) on its
// commitmentM couples, distinguishable and indistinguishable, with their LR test of distinguishability;
// and the observed APIM on the partners' mean scores, written out by hand as Kenny, Kashy & Cook (2006)
// give it, with the bootstrap interval of k.
// No published numbers with open data were found, so the references are dySEM's syntax and hand-written
// lavaan syntax fitted natively. Estimates come from lavaan's optimiser: webR's floating point moves them
// by ~1e-6 relative, hence 1e-5 (relative). Run with WEBR_TESTS=1.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { apimR, apimScriptR, type ApimInput, type ApimResult } from './apim';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const REF = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'apim.json'), 'utf8'),
);
const CSV = join(__dirname, '..', '..', 'public', 'examples', 'dyadic', 'commitmentM.csv');

/** dySEM's commitmentM as shipped with the example (empty cells are missing values). */
function commitment(): Dataset {
  const lines = readFileSync(CSV, 'utf8').trim().split('\n');
  const names = lines[0].split(',').map((n) => n.replace(/"/g, ''));
  const rows = lines.slice(1).map((l) => l.split(',').map((v) => (v === '' ? NaN : Number(v))));
  return { names, cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])) };
}

/** The data with each partner's mean scores added (NaN when an item is missing, as rowMeans). */
function withMeans(d: Dataset): Dataset {
  const col = (n: string) => d.cols[d.names.indexOf(n)];
  const mean = (stem: string, who: string) => {
    const items = [1, 2, 3, 4, 5].map((i) => col(`${stem}${i}_${who}`));
    return Float64Array.from(items[0], (_, r) => items.reduce((s, c) => s + c[r], 0) / 5);
  };
  return {
    names: [...d.names, 'sat_f', 'sat_m', 'com_f', 'com_m'],
    cols: [...d.cols, mean('sat.g', 'f'), mean('sat.g', 'm'), mean('com', 'f'), mean('com', 'm')],
  };
}

const items = (stem: string, who: string) => [1, 2, 3, 4, 5].map((i) => `${stem}${i}_${who}`);
const LATENT: ApimInput = {
  x1: items('sat.g', 'f'),
  x2: items('sat.g', 'm'),
  y1: items('com', 'f'),
  y2: items('com', 'm'),
  dyads: 'distinguishable',
  estimator: 'ML',
  missing: 'casewise',
};
const OBSERVED: ApimInput = {
  ...LATENT,
  x1: ['sat_f'],
  x2: ['sat_m'],
  y1: ['com_f'],
  y2: ['com_m'],
};

/**
 * Recorded, relative to the size of the value. The default 1e-4 is for the estimates: the reference fits the
 * same model from dySEM's syntax, whose different order of the parameters leaves lavaan's optimiser at a
 * point that agrees to about 1e-5 relative (the χ² to far less); webR adds ~1e-6.
 */
const rel = (what: string, got: number | null, want: number, tol = 1e-4) => {
  near(what, got ?? NaN, want, tol * Math.max(1, Math.abs(want)));
};

type RefModel = {
  fit: { chisq: number; df: number; cfi: number; rmsea: number };
  n: number;
  params: Record<string, { est: number; se: number; std: number; low: number; high: number }>;
  xCor: number;
  yCor: number;
};

function sameModel(r: ApimResult, ref: RefModel, what: string) {
  same(`${what}: N`, r.n, ref.n);
  rel(`${what}: χ²`, r.fit.chisq, ref.fit.chisq);
  same(`${what}: df`, r.fit.df ?? NaN, ref.fit.df);
  if (ref.fit.df > 0) {
    rel(`${what}: CFI`, r.fit.cfi, ref.fit.cfi);
    rel(`${what}: RMSEA`, r.fit.rmsea, ref.fit.rmsea);
  }
  for (const e of [...r.effects, ...r.k]) {
    const p = ref.params[e.label];
    rel(`${what}: ${e.label}`, e.est, p.est);
    rel(`${what}: SE of ${e.label}`, e.se, p.se);
    rel(`${what}: CI of ${e.label} (lower)`, e.low, p.low);
    if (e.std !== null) rel(`${what}: standardised ${e.label}`, e.std, p.std);
  }
  rel(`${what}: X correlation`, r.xCor.std, ref.xCor);
  rel(`${what}: Y residual correlation`, r.yCor.std, ref.yCor);
}

describe('the APIM (lavaan)', () => {
  it('latent, distinguishable: dySEM’s scriptAPIM with loadings and intercepts invariant', async () => {
    const r = await apimR(commitment(), LATENT);
    sameModel(r, REF.latent.dist, 'latent distinguishable');
    expect(r.effects.map((e) => e.label)).toEqual(['a1', 'a2', 'p1', 'p2']);
    expect(r.k.map((e) => e.label)).toEqual(['k1', 'k2']);
    expect(r.latent).toEqual({ x: true, y: true });
    rel('test of distinguishability: χ²', r.test.chisqDiff, REF.latent.test.chisqDiff);
    same('test of distinguishability: df', r.test.dfDiff ?? NaN, REF.latent.test.dfDiff);
    rel('test of distinguishability: p', r.test.p, REF.latent.test.p, 1e-4);
  }, 600_000);

  it('latent, indistinguishable: dySEM’s scriptAPIM with its default constraints', async () => {
    const r = await apimR(commitment(), { ...LATENT, dyads: 'indistinguishable' });
    sameModel(r, REF.latent.indist, 'latent indistinguishable');
    expect(r.k.map((e) => e.label)).toEqual(['k']);
    rel('distinguishable fit alongside: χ²', r.distFit.chisq, REF.latent.dist.fit.chisq);
  }, 600_000);

  it('latent, distinguishable, FIML: the couples with missing items kept', async () => {
    const r = await apimR(commitment(), { ...LATENT, missing: 'fiml' });
    sameModel(r, REF.latent.fimlDist, 'latent distinguishable FIML');
  }, 600_000);

  it('observed mean scores: Kenny’s APIM, the test of distinguishability (6 df) and the bootstrap interval of k', async () => {
    const data = withMeans(commitment());
    const d = await apimR(data, OBSERVED);
    sameModel(d, REF.observed.dist, 'observed distinguishable');
    const boot = { samples: 1000, seed: 1234, level: 0.95 };
    const r = await apimR(data, { ...OBSERVED, dyads: 'indistinguishable', boot });
    sameModel(r, REF.observed.indist, 'observed indistinguishable');
    rel('test of distinguishability: χ²', r.test.chisqDiff, REF.observed.test.chisqDiff);
    same('test of distinguishability: df', r.test.dfDiff ?? NaN, 6);
    for (const e of [...r.effects, ...r.k]) {
      // (percentile bounds are order statistics of the resamples: the same draws give the same values)
      rel(`bootstrap CI of ${e.label}, lower`, e.bootLow, REF.observed.boot[e.label].low, 1e-4);
      rel(`bootstrap CI of ${e.label}, upper`, e.bootHigh, REF.observed.boot[e.label].high, 1e-4);
    }
  }, 900_000);

  it('observed mean scores: the test of equal actor and partner effects equals lavaan’s LR test of a = p', async () => {
    const r = await apimR(withMeans(commitment()), { ...OBSERVED, dyads: 'indistinguishable' });
    rel('equal effects: χ²', r.equalTest.chisqDiff, REF.observed.equal.chisqDiff);
    same('equal effects: df', r.equalTest.dfDiff ?? NaN, 1);
    rel('equal effects: p', r.equalTest.p, REF.observed.equal.p);
  }, 600_000);

  it('observed mean scores, multilevel: compound symmetry by REML equals gls and lmerTest’s Satterthwaite df', async () => {
    const r = await apimR(withMeans(commitment()), {
      ...OBSERVED,
      dyads: 'indistinguishable',
      estimation: 'mlm',
    });
    const m = r.mlm!;
    const M = REF.multilevel;
    expect(r.estimation).toBe('mlm');
    same('complete dyads', r.n, M.n);
    const fixed = [m.intercept, ...m.effects];
    fixed.forEach((e, i) => {
      rel(`${e.label} estimate`, e.est, M.est[i], 1e-6);
      rel(`${e.label} SE`, e.se, M.se[i], 1e-5);
      rel(`${e.label} Satterthwaite df`, e.df, M.df[i], 1e-4);
      rel(`${e.label} t`, e.t, M.t[i], 1e-5);
    });
    // (lmer's optimum and gls's differ by ~1e-6 relative; the card polishes gls's on the exact REML likelihood)
    rel('CS covariance', m.cs, M.cs, 1e-5);
    rel('residual variance', m.residual, M.residual, 1e-5);
    rel('pseudo R²', m.pseudoR2, M.pseudoR2, 1e-4);
    rel('−2 REML log-likelihood', m.remlDeviance, M.remlDeviance, 1e-7);
    const script = await apimScriptR(withMeans(commitment()), {
      ...OBSERVED,
      dyads: 'indistinguishable',
      estimation: 'mlm',
    });
    expect(script).toContain('correlation = corCompSymm(form = ~ 1 | dyad)');
  }, 600_000);

  it('the multilevel estimation takes distinguishable dyads (the SEM’s effects) and refuses latent variables and FIML', async () => {
    const mlm = { ...OBSERVED, dyads: 'indistinguishable' as const, estimation: 'mlm' as const };
    // Distinguishable: the two-intercept model with heterogeneous compound symmetry. Each member's equation has
    // the same regressors, so its GLS effects are the SEM's (equation-by-equation OLS = SUR = ML here).
    const data = withMeans(commitment());
    const dist = await apimR(data, { ...mlm, dyads: 'distinguishable' });
    const sem = await apimR(data, { ...OBSERVED, dyads: 'distinguishable' });
    expect(dist.mlmDist!.effects.map((e) => e.label)).toEqual(['a1', 'a2', 'p1', 'p2']);
    for (const e of dist.mlmDist!.effects) {
      const s = sem.effects.find((x) => x.label === e.label)!;
      expect(e.est!, e.label).toBeCloseTo(s.est!, 6);
    }
    expect(sem.memberTests!.actors.dfDiff).toBe(1);
    expect(sem.memberTests!.partners.dfDiff).toBe(1);
    const script = await apimScriptR(data, { ...mlm, dyads: 'distinguishable' });
    expect(script).toContain('weights = varIdent(form = ~ 1 | member)');
    await expect(
      apimR(commitment(), { ...LATENT, dyads: 'indistinguishable', estimation: 'mlm' }),
    ).rejects.toThrow(/observed X and Y/);
    await expect(apimR(withMeans(commitment()), { ...mlm, missing: 'fiml' })).rejects.toThrow(
      /complete dyads/,
    );
  }, 600_000);

  it('MLR: the models’ rows on the scaled basis of the difference test (Satorra–Bentler 2001)', async () => {
    const data = withMeans(commitment());
    const ml = await apimR(data, { ...OBSERVED, dyads: 'indistinguishable' });
    const mlr = await apimR(data, { ...OBSERVED, dyads: 'indistinguishable', estimator: 'MLR' });
    expect(ml.test.scaled).toBe(false);
    expect(mlr.test.scaled).toBe(true);
    // The distinguishable observed APIM is saturated (df 0), so the scaled difference is the indistinguishable
    // model's own scaled χ² (c_d = c_0): the rows and the difference agree, as with ML.
    expect(ml.distFit.df).toBe(0);
    rel(
      'ML: difference = χ² of the indistinguishable model',
      ml.test.chisqDiff,
      ml.indistFit.chisq ?? NaN,
    );
    rel('MLR: difference = scaled χ²', mlr.test.chisqDiff, mlr.indistFit.chisq ?? NaN);
    expect(Math.abs((mlr.indistFit.chisq ?? 0) - (ml.indistFit.chisq ?? 0))).toBeGreaterThan(1e-3);
  }, 900_000);

  it('MLR with bootstrap intervals: the same intervals as ML’s with the same seed (lavaan bootstraps ML fits only)', async () => {
    // (it stopped with lavaan's "use ML estimator for bootstrap"; MLR's estimates are ML's, the bootstrap replaces
    // the standard errors, so the same draws give the same percentile bounds)
    const data = withMeans(commitment());
    const boot = { samples: 200, seed: 99, level: 0.95 };
    const input = { ...OBSERVED, dyads: 'indistinguishable' as const, boot };
    const ml = await apimR(data, input);
    const mlr = await apimR(data, { ...input, estimator: 'MLR' });
    expect(mlr.test.scaled).toBe(true);
    const bounds = (r: typeof ml) => [...r.effects, ...r.k].flatMap((e) => [e.bootLow, e.bootHigh]);
    expect(bounds(mlr).every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
    expect(bounds(mlr)).toEqual(bounds(ml));
  }, 900_000);

  it('the confidence level reaches lavaan: with the same draws, 90% percentile intervals lie inside the 95% ones', async () => {
    const data = withMeans(commitment());
    const input = { ...OBSERVED, dyads: 'indistinguishable' as const };
    const at = (level: number) => apimR(data, { ...input, boot: { samples: 200, seed: 7, level } });
    const [w, n] = [await at(0.95), await at(0.9)];
    expect(n.level).toBe(0.9);
    const rows = (r: typeof w) => [...r.effects, ...r.k];
    rows(n).forEach((e, i) => {
      const wide = rows(w)[i];
      expect(e.bootLow!, e.label).toBeGreaterThan(wide.bootLow!);
      expect(e.bootHigh!, e.label).toBeLessThan(wide.bootHigh!);
    });
  }, 900_000);

  it('exports the script it runs', async () => {
    const script = await apimScriptR(commitment(), { ...LATENT, dyads: 'indistinguishable' });
    expect(script).toContain('distinguishability <- lavTestLRT(fit_indist, fit_dist)');
    expect(script).toContain('k := p/a');
    expect(script).toContain('X1 =~ NA*sat_g1_f + lx1*sat_g1_f');
  }, 300_000);

  it('refuses another estimator (a request from a file) in the APIM’s own name, not “Longitudinal models …”', async () => {
    await expect(
      apimR(commitment(), { ...LATENT, estimator: 'MLM' as ApimInput['estimator'] }),
    ).rejects.toThrow('APIM models use the ML or MLR estimator.');
  }, 300_000);
});
