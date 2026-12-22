// Meta-analytic SEM in desktop R equals metaSEM called directly (scripts/validation/metasem.R): ?Digman97's two-stage
// SEM by random and fixed effects, and random effects with a study that did not measure one variable. metaSEM runs
// on OpenMx, desktop R only: these run with PS_NATIVE_R (the helper's R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { toSpec, type ModelState } from '../model/project';
import { metaSemR, metaSemScriptR, type MetaSemResult } from './metasem';
import { execFileSync } from 'node:child_process';
import { helperLibrary } from './nativeR';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';
import { near } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ROOT = join(__dirname, '..', '..');
const ref = JSON.parse(
  readFileSync(join(ROOT, 'src', 'engine', '__fixtures__', 'metasem', 'reference.json'), 'utf8'),
);
const data = parseCsv(
  readFileSync(join(ROOT, 'public', 'examples', 'metasem', 'digman97.csv'), 'utf8'),
).dataset;
const F = (name: string, indicators: string[]) => ({
  id: name,
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const model: ModelState = {
  constructs: [F('Alpha', ['A', 'C', 'ES']), F('Beta', ['E', 'I'])],
  paths: [],
  moderations: [],
  correlations: [{ id: 'k', kind: 'construct', a: 'Alpha', b: 'Beta' }],
};
const LABEL: Record<string, string> = {
  AONAlpha: 'Alpha → A',
  CONAlpha: 'Alpha → C',
  ESONAlpha: 'Alpha → ES',
  EONBeta: 'Beta → E',
  IONBeta: 'Beta → I',
  AlphaWITHBeta: 'Alpha ↔ Beta',
};
const name = (p: MetaSemResult['stage2']['params'][number]) =>
  p.kind === 'covariance' ? `${p.from} ↔ ${p.to}` : `${p.from} → ${p.to}`;

function same(
  r: MetaSemResult,
  x: {
    pooled: number[];
    est: Record<string, number>;
    se: Record<string, number>;
    chisq: number;
    df: number;
    rmsea: number;
    srmr: number;
    cfi: number;
    q?: unknown;
  },
) {
  r.stage1.pooled.forEach((p, k) =>
    expect(p.r, `pooled ${p.a}–${p.b}`).toBeCloseTo(x.pooled[k], 6),
  );
  expect(r.stage2.params).toHaveLength(6);
  for (const [l, v] of Object.entries(x.est)) {
    const p = r.stage2.params.find((q) => name(q) === LABEL[l])!;
    expect(p.est, l).toBeCloseTo(v, 6);
    expect(p.se, `SE ${l}`).toBeCloseTo(x.se[l], 6);
  }
  expect(r.stage2.fit.chisq).toBeCloseTo(x.chisq, 5);
  expect(r.stage2.fit.df).toBe(x.df);
  expect(r.stage2.fit.rmsea).toBeCloseTo(x.rmsea, 6);
  expect(r.stage2.fit.srmr).toBeCloseTo(x.srmr, 6);
  expect(r.stage2.fit.cfi).toBeCloseTo(x.cfi, 6);
  if (typeof x.q === 'number') expect(r.stage1.q).toBeCloseTo(x.q, 4);
}

describe('meta-analytic SEM (metaSEM, desktop R)', () => {
  it('reproduces ?Digman97: random effects (diagonal), the two-factor model', async () => {
    const r = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'weighted',
    });
    expect(r.stage1).toMatchObject({ method: 'REM', studies: 14, totalN: 4496, qDf: 130 });
    same(r, ref.rem);
    expect(r.stage1.pooled[0]).toMatchObject({ a: 'A', b: 'C' });
    expect(r.stage1.pooled.every((p) => p.tau2! > 0 && p.i2! > 0 && p.i2! < 1)).toBe(true);
    expect(r.variables).toEqual(['A', 'C', 'ES', 'E', 'I']);
    const script = await metaSemScriptR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'weighted',
    });
    expect(script).toContain(
      'stage1 <- tssem1(R, n, method = "REM", RE.type = "Diag", acov = "weighted")',
    );
    expect(script).toContain(
      'RAM <- lavaan2RAM(model, obs.variables = c("A", "C", "ES", "E", "I"))',
    );
  }, 600_000);

  it('random effects without heterogeneity variances (RE.type Zero) equal tssem1 run directly; Symm reaches the script', async () => {
    const r = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Zero',
      acov: 'weighted',
    });
    expect(r.stage1.reType).toBe('Zero');
    // (metaSEM runs in desktop R only: tssem1 run directly by Rscript with the helper's library)
    const out = execFileSync(
      'Rscript',
      [
        '--vanilla',
        '-e',
        'suppressPackageStartupMessages(library(metaSEM)); data(Digman97); s1 <- tssem1(Digman97$data, Digman97$n, method = "REM", RE.type = "Zero"); cat(jsonlite::toJSON(list(pooled = unname(coef(s1, select = "fixed"))), digits = NA))',
      ],
      { env: { ...process.env, R_LIBS: helperLibrary() }, encoding: 'utf8' },
    );
    const direct = JSON.parse(out) as { pooled: number[] };
    r.stage1.pooled.forEach((p, k) =>
      expect(p.r, `${p.a}–${p.b}`).toBeCloseTo(direct.pooled[k], 6),
    );
    // (the random-effects type changes the pooled correlations)
    const diag = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'weighted',
    });
    const gap = Math.max(...r.stage1.pooled.map((p, k) => Math.abs(p.r - diag.stage1.pooled[k].r)));
    expect(gap).toBeGreaterThan(0.001);
    const script = await metaSemScriptR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Symm',
      acov: 'weighted',
    });
    expect(script).toContain('stage1 <- tssem1(R, n, method = "REM", RE.type = "Symm", acov = "weighted")');
  }, 900_000);

  it('fixed effects: the homogeneity test and the stage-2 fit', async () => {
    const r = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'FEM',
      reType: 'Diag',
      acov: 'weighted',
    });
    same(r, ref.fem);
    expect(r.stage1.df).toBe(130);
    expect(r.stage1.chisq).toBeGreaterThan(1000);
  }, 600_000);

  it('a study that did not measure a variable (its correlations empty), and strict checks of the studies', async () => {
    const I = ['A_I', 'C_I', 'ES_I', 'E_I'].map((c) => data.names.indexOf(c));
    const miss = {
      ...data,
      cols: data.cols.map((col, k) =>
        I.includes(k) ? Float64Array.from(col, (v, row) => (row === 0 ? NaN : v)) : col,
      ),
    };
    same(
      await metaSemR(miss, toSpec(model), {
        n: 'N',
        method: 'REM',
        reType: 'Diag',
        acov: 'weighted',
      }),
      ref.missingI,
    );
    const bad = {
      ...data,
      cols: data.cols.map((col, k) =>
        data.names[k] === 'A_C' ? Float64Array.from(col, (v, row) => (row === 2 ? 1.2 : v)) : col,
      ),
    };
    await expect(
      metaSemR(bad, toSpec(model), { n: 'N', method: 'REM', reType: 'Diag', acov: 'weighted' }),
    ).rejects.toThrow(/Study 3: a correlation is not between -1 and 1/);
    const noN = {
      ...data,
      cols: data.cols.map((col, k) =>
        data.names[k] === 'N' ? Float64Array.from(col, (v, row) => (row === 4 ? 10.5 : v)) : col,
      ),
    };
    await expect(
      metaSemR(noN, toSpec(model), { n: 'N', method: 'REM', reType: 'Diag', acov: 'weighted' }),
    ).rejects.toThrow(/Study 5: N must be a whole number/);
    // a sampling-covariance choice outside metaSEM's three is refused by R itself, not passed on
    await expect(
      metaSemR(data, toSpec(model), {
        n: 'N',
        method: 'REM',
        reType: 'Diag',
        acov: 'pooled' as never,
      }),
    ).rejects.toThrow(/Invalid sampling covariances \(acov\)/);
  }, 600_000);

  it('fixed effects refuse a missing correlation of two measured variables up front; random effects take it', async () => {
    const lone = {
      ...data,
      cols: data.cols.map((col, k) =>
        data.names[k] === 'A_C' ? Float64Array.from(col, (v, row) => (row === 1 ? NaN : v)) : col,
      ),
    };
    await expect(
      metaSemR(lone, toSpec(model), { n: 'N', method: 'FEM', reType: 'Diag', acov: 'weighted' }),
    ).rejects.toThrow(/Study 2 lacks a correlation between two variables it reports others for/);
    const r = await metaSemR(lone, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'weighted',
    });
    expect(r.stage1.studies).toBe(14);
    // (a variable missing as a whole, its row and column empty, is what the fixed-effects model takes)
    const I = ['A_I', 'C_I', 'ES_I', 'E_I'].map((c) => data.names.indexOf(c));
    const miss = {
      ...data,
      cols: data.cols.map((col, k) =>
        I.includes(k) ? Float64Array.from(col, (v, row) => (row === 0 ? NaN : v)) : col,
      ),
    };
    const fem = await metaSemR(miss, toSpec(model), {
      n: 'N',
      method: 'FEM',
      reType: 'Diag',
      acov: 'weighted',
    });
    expect(fem.stage1.method).toBe('FEM');
  }, 600_000);

  // Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, ch. 7, Digman (1997): 14 studies,
  // N = 4496, Alpha (A, C, ES) and Beta (E, I). Fixed effects (pp. 246–251): stage 1 pooled r(A, C) .3631 …
  // r(E, I) .4245, χ²(130) 1499.73, RMSEA .18, SRMR .16, CFI .68; stage 2 χ²(4) 65.0609, CFI .9802,
  // RMSEA .0583, SRMR .0284. Random effects, diagonal (pp. 254–257): pooled .395 … .444, Q(130) 2381.0001,
  // stage 2 loadings .5726 … .6401 with SEs, factor correlation .3937 (.0476), χ²(4) 8.5118, CFI .9911,
  // RMSEA .0158, SRMR .0463.
  // Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach (Wiley), section 7.5: Digman's (1997) five
  // factor correlations, a two-factor model by TSSEM. The book ran metaSEM before version 1.2, whose random-effects
  // stage 1 took each study's sampling covariances from its own correlations (acov = "individual"); metaSEM's default
  // has since become "weighted", which does not give the printed numbers. Where metaSEM itself now differs slightly
  // from the book (its optimiser; the same differences when metaSEM is called directly), the test bounds the
  // difference and says so.
  it('Cheung (2015): Digman97 by fixed- and random-effects TSSEM, as printed', async () => {
    const fem = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'FEM',
      reType: 'Diag',
      acov: 'weighted',
    });
    const femPooled = [
      0.3631, 0.3902, 0.1038, 0.0922, 0.416, 0.1352, 0.1412, 0.2445, 0.1382, 0.4245,
    ];
    // metaSEM 1.5 vs the book: up to 2.1e-4 on the pooled correlations
    fem.stage1.pooled.forEach((p, k) =>
      near(`Cheung FEM pooled r ${p.a}–${p.b}`, p.r, femPooled[k], 3e-4),
    );
    near('Cheung FEM SE r A–C', fem.stage1.pooled[0].se, 0.0134, 5e-5);
    near('Cheung FEM stage 1 df', fem.stage1.df!, 130, 0);
    near('Cheung FEM stage 1 RMSEA', fem.stage1.rmsea!, 0.18, 0.005);
    near('Cheung FEM stage 1 SRMR', fem.stage1.srmr!, 0.16, 0.005);
    near('Cheung FEM stage 1 CFI', fem.stage1.cfi!, 0.68, 0.005);
    near('Cheung FEM stage 2 df', fem.stage2.fit.df!, 4, 0);
    near('Cheung FEM stage 2 CFI', fem.stage2.fit.cfi!, 0.9802, 5e-5);
    near('Cheung FEM stage 2 SRMR', fem.stage2.fit.srmr!, 0.0284, 5e-5);
    // the χ² values: 1505.44 for the printed 1499.73 (0.4%), 65.45 for 65.06 (0.6%)
    near('Cheung FEM stage 1 χ²', fem.stage1.chisq!, 1499.73, 0.005 * 1499.73);
    near('Cheung FEM stage 2 χ²', fem.stage2.fit.chisq!, 65.0609, 0.008 * 65.0609);
    near('Cheung FEM stage 2 RMSEA', fem.stage2.fit.rmsea!, 0.0583, 3e-4);

    const rem = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'individual',
    });
    expect(rem.stage1.acov).toBe('individual');
    const remPooled = [0.395, 0.44, 0.0545, 0.0987, 0.43, 0.129, 0.205, 0.24, 0.189, 0.444];
    const remTau2 = [
      0.0372, 0.0203, 0.0482, 0.0246, 0.0187, 0.0183, 0.0294, 0.00965, 0.0209, 0.0112,
    ];
    rem.stage1.pooled.forEach((p, k) => {
      // printed to three significant digits
      near(
        `Cheung REM pooled r ${p.a}–${p.b}`,
        p.r,
        remPooled[k],
        0.0006 * Math.max(1, 10 * Math.abs(remPooled[k])),
      );
      near(`Cheung REM τ² ${p.a}–${p.b}`, p.tau2!, remTau2[k], 0.01 * remTau2[k]);
    });
    near('Cheung REM Q df', rem.stage1.qDf!, 130, 0);
    // Q: 2390.1 for the printed 2381 (0.4%)
    near('Cheung REM Q', rem.stage1.q!, 2381, 0.005 * 2381);
    const est: Record<string, [number, number]> = {
      'Alpha → A': [0.5726, 0.0516],
      'Alpha → C': [0.5901, 0.0518],
      'Alpha → ES': [0.7705, 0.061],
      'Beta → E': [0.6934, 0.0748],
      'Beta → I': [0.6401, 0.0689],
      'Alpha ↔ Beta': [0.3937, 0.0476],
    };
    // metaSEM 1.5 vs the book: up to 2e-4 on an estimate, 1e-4 on a standard error
    for (const p of rem.stage2.params) {
      const [b, se] = est[name(p)];
      near(`Cheung REM ${name(p)}`, p.est, b, 3e-4);
      near(`Cheung REM SE ${name(p)}`, p.se, se, 1.5e-4);
    }
    near('Cheung REM stage 2 CFI', rem.stage2.fit.cfi!, 0.9911, 5e-5);
    near('Cheung REM stage 2 RMSEA', rem.stage2.fit.rmsea!, 0.0158, 5e-5);
    near('Cheung REM stage 2 SRMR', rem.stage2.fit.srmr!, 0.0463, 5e-5);
    // χ²: 8.507 for the printed 8.512
    near('Cheung REM stage 2 χ²', rem.stage2.fit.chisq!, 8.5118, 0.01);

    // metaSEM's current default does not give the book's random-effects numbers: the option is what reproduces them.
    const now = await metaSemR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'weighted',
    });
    expect(Math.abs(now.stage1.q! - 2381)).toBeGreaterThan(1000);
    expect(Math.abs(now.stage2.fit.chisq! - 8.5118)).toBeGreaterThan(0.5);
    const script = await metaSemScriptR(data, toSpec(model), {
      n: 'N',
      method: 'REM',
      reType: 'Diag',
      acov: 'individual',
    });
    expect(script).toContain('tssem1(R, n, method = "REM", RE.type = "Diag", acov = "individual")');
  }, 900_000);
});
