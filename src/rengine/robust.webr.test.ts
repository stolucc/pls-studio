// The robust, bootstrap and permutation alternatives (R/robust.R) of the t-test, ANOVA,
// correlation and regression cards against direct calls to WRS2, boot and coin with the same seed
// (scripts/validation/robust.R). Run natively with
//   WEBR_TESTS=1 PS_NATIVE_R=1 npx vitest run --dir src src/rengine/robust.webr.test.ts

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { regressionR } from './regression';
import type { BootInterval, ResamplingOptions } from './resampling';
import { anovaR, correlationR, ttestR, type TTestInput } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Frame = { names: string[]; cols: number[][]; categories: Record<string, string[]> };
const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'robust', 'reference.json'), 'utf8'),
) as Record<string, any>;
const data = (f: Frame): Dataset => ({
  names: f.names,
  cols: f.cols.map((c) => Float64Array.from(c)),
  ...(Object.keys(f.categories ?? {}).length ? { categories: f.categories } : {}),
});
// The same draws as desktop R (same seed and generator): closed forms and resampled statistics agree to
// WebAssembly's floating-point differences, ~1e-12; 1e-6 relative leaves room.
const close = (what: string, a: number | null | undefined, b: number) =>
  near(what, a ?? NaN, b, 1e-6 * Math.max(1, Math.abs(b)));
function boot(
  what: string,
  got: BootInterval | null | undefined,
  want: BootInterval,
  bcaTolerance?: number,
) {
  close(`${what} estimate`, got?.estimate, want.estimate);
  close(`${what} bootstrap SE`, got?.se, want.se);
  close(`${what} percentile low`, got?.percLow, want.percLow);
  close(`${what} percentile high`, got?.percHigh, want.percHigh);
  const bca = (q: string, a: number | null | undefined, b: number) =>
    bcaTolerance === undefined ? close(q, a, b) : near(q, a ?? NaN, b, bcaTolerance);
  bca(`${what} BCa low`, got?.bcaLow, want.bcaLow);
  bca(`${what} BCa high`, got?.bcaHigh, want.bcaHigh);
}
/** A Monte Carlo p-value against the exact one: within four standard errors of the resampling. */
function monteCarlo(what: string, p: number, exact: number, resamples: number) {
  const se = Math.sqrt((exact * (1 - exact)) / resamples);
  near(`${what} (Monte Carlo against exact)`, p, exact, 4 * se);
}
const ALL: ResamplingOptions = {
  trimmed: true,
  trim: 0.2,
  bootstrap: true,
  permutation: true,
  resamples: ref.resamples,
};
const T: Omit<TTestInput, 'type' | 'vars'> = {
  pairs: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: false,
  alternative: 'two.sided',
  confidence: 0.95,
  resampling: ALL,
  seed: ref.seed,
};

describe('robust and resampling t-tests', () => {
  it('independent samples: Yuen, bootstrap of the mean difference, permutation', async () => {
    const r = await ttestR(data(ref.toothgrowth), {
      ...T,
      type: 'independent',
      vars: ['len'],
      group: 'supp',
    });
    const x = r.rows[0].resampling!;
    const w = ref.independent;
    close('Yuen difference', x.trimmed!.estimate, w.trimmed.estimate);
    close('Yuen t', x.trimmed!.t, w.trimmed.t);
    close('Yuen df', x.trimmed!.df, w.trimmed.df);
    close('Yuen p', x.trimmed!.p, w.trimmed.p);
    close('Yuen CI low', x.trimmed!.ciLow, w.trimmed.ciLow);
    close('Yuen CI high', x.trimmed!.ciHigh, w.trimmed.ciHigh);
    close('Yuen effect size', x.trimmed!.effsize, w.trimmed.effsize);
    boot('mean difference', x.bootstrap, w.bootstrap);
    close('permutation z', x.permutation!.z, w.permutation.z);
    close('permutation p', x.permutation!.p, w.permutation.p);
    expect(r.resampling).toMatchObject({ resamples: ref.resamples, seed: ref.seed });
  }, 600_000);

  it('paired samples: Yuen (yuend), bootstrap, sign-flip permutation', async () => {
    const r = await ttestR(data(ref.sleep), {
      ...T,
      type: 'paired',
      vars: [],
      pairs: [['extra.1', 'extra.2']],
    });
    const x = r.rows[0].resampling!;
    const w = ref.paired;
    close('yuend difference', x.trimmed!.estimate, w.trimmed.estimate);
    close('yuend SE', x.trimmed!.se, w.trimmed.se);
    close('yuend t', x.trimmed!.t, w.trimmed.t);
    close('yuend p', x.trimmed!.p, w.trimmed.p);
    close('yuend CI low', x.trimmed!.ciLow, w.trimmed.ciLow);
    boot('mean difference', x.bootstrap, w.bootstrap);
    close('permutation p', x.permutation!.p, w.permutation.p);
    monteCarlo('permutation p', x.permutation!.p, w.permutation.exact, ref.resamples);
  }, 600_000);

  it('one sample: trimmed-mean t-test, bootstrap of the mean, sign-flip permutation', async () => {
    const r = await ttestR(data(ref.sleep), {
      ...T,
      type: 'one',
      vars: ['extra.1'],
      testValue: 0.5,
    });
    const x = r.rows[0].resampling!;
    const w = ref.one;
    close('trimmed mean', x.trimmed!.estimate, w.trimmed.estimate);
    close('trimmed SE', x.trimmed!.se, w.trimmed.se);
    close('trimmed t', x.trimmed!.t, w.trimmed.t);
    close('trimmed df', x.trimmed!.df, w.trimmed.df);
    close('trimmed p', x.trimmed!.p, w.trimmed.p);
    close('trimmed CI high', x.trimmed!.ciHigh, w.trimmed.ciHigh);
    // BCa's bias correction counts the resampled means strictly below the sample mean (boot 1.3.32, boot.ci). With
    // ten values recorded to 0.1, many resampled means equal the sample mean, 0.75, exactly, and whether each counts
    // as below it is decided by the last bit of mean(): R accumulates in long double, which is 64 bits in desktop R
    // 4.6.2 on Apple silicon and 128 bits in webR 0.6.0 (R 4.6.0, WebAssembly), so desktop R counts 1031 below and
    // webR 1028 on the same 2,000 draws. The endpoints then move by up to one step of the resampled means' grid (0.01).
    boot('mean', x.bootstrap, w.bootstrap, 0.01);
    close('permutation p', x.permutation!.p, w.permutation.p);
    monteCarlo('permutation p', x.permutation!.p, w.permutation.exact, ref.resamples);
  }, 600_000);
});

describe('robust and permutation ANOVA', () => {
  const A = {
    dependent: 'len',
    covariates: [],
    ssType: 'III' as const,
    interactions: true,
    confidence: 0.95,
    seed: ref.seed,
  };
  it('one way: t1way with its effect size, permutation test', async () => {
    const r = await anovaR(data(ref.toothgrowth), {
      ...A,
      factors: ['dose'],
      resampling: { ...ALL, bootstrap: false },
    });
    const x = r.resampling as any;
    const w = ref.anova;
    close('t1way F', x.robust[0].stat, w.t1way.stat);
    close('t1way df2', x.robust[0].df2, w.t1way.df2);
    close('t1way p', x.robust[0].p, w.t1way.p);
    close('t1way effect size', x.robust[0].effsize, w.t1way.effsize);
    close('t1way effect size CI low', x.robust[0].effsizeLow, w.t1way.effsizeLow);
    close('permutation statistic', x.permutation.stat, w.permutation.stat);
    close('permutation p', x.permutation.p, w.permutation.p);
  }, 600_000);

  it('two way: t2way', async () => {
    const r = await anovaR(data(ref.toothgrowth), {
      ...A,
      factors: ['supp', 'dose'],
      resampling: { ...ALL, bootstrap: false, permutation: false },
    });
    const x = (r.resampling as any).robust as { term: string; stat: number; p: number }[];
    expect(x.map((t) => t.term)).toEqual(['supp', 'dose', 'supp × dose']);
    x.forEach((t, i) => {
      close(`t2way Q ${t.term}`, t.stat, ref.anova.t2way.stat[i]);
      close(`t2way p ${t.term}`, t.p, ref.anova.t2way.p[i]);
    });
  }, 600_000);

  it('a permutation p-value near the asymptotic one (PlantGrowth)', async () => {
    const r = await anovaR(data(ref.plantgrowth), {
      ...A,
      dependent: 'weight',
      factors: ['group'],
      resampling: { ...ALL, trimmed: false, bootstrap: false },
    });
    const x = (r.resampling as any).permutation;
    close('permutation p', x.p, ref.plantPermutation.p);
    // (no exact distribution for three groups of ten: the asymptotic p, within the Monte Carlo error)
    monteCarlo('permutation p', x.p, ref.plantPermutation.asymptotic, ref.resamples);
  }, 600_000);
});

describe('bootstrap and permutation correlations and regression', () => {
  for (const method of ['pearson', 'spearman'] as const)
    it(`${method}: bootstrap interval and permutation test of every pair`, async () => {
      const r = await correlationR(data(ref.mtcars), {
        vars: ['mpg', 'wt', 'qsec'],
        method,
        alternative: 'two.sided',
        deletion: 'pairwise',
        confidence: 0.95,
        resampling: { ...ALL, trimmed: false },
        seed: ref.seed,
      });
      const w = ref.correlation[method];
      r.pairs.forEach((p, i) => {
        boot(`${method} ${p.a}–${p.b}`, p.bootstrap, w.bootstrap[i]);
        close(`${method} ${p.a}–${p.b} permutation z`, p.permutation!.z, w.permutation[i].z);
        close(`${method} ${p.a}–${p.b} permutation p`, p.permutation!.p, w.permutation[i].p);
      });
    }, 600_000);

  it('linear regression: bootstrap intervals of the coefficients', async () => {
    const r = await regressionR(data(ref.mtcars2), {
      outcome: 'mpg',
      predictors: ['wt', 'hp'],
      categorical: [],
      interactions: [],
      family: 'gaussian',
      link: 'logit',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      confidence: 0.95,
      resampling: { ...ALL, trimmed: false, permutation: false },
      seed: ref.seed,
    });
    const rows = r.bootstrap!.rows;
    expect(rows.map((b) => b.term)).toEqual(['(Intercept)', 'wt', 'hp']);
    rows.forEach((b, i) => boot(`β ${b.term}`, b, ref.regression[i]));
  }, 600_000);

  // scripts/validation/robust_levels.R: carb 6 and 8 (one car each) are missing from many resamples
  it('linear regression: a rare level missing from some resamples, as boot on the aligned coefficients', async () => {
    const levels = JSON.parse(
      readFileSync(
        join(__dirname, '..', 'engine', '__fixtures__', 'robust', 'levels.json'),
        'utf8',
      ),
    );
    const r = await regressionR(data(levels.data), {
      outcome: 'mpg',
      predictors: ['wt', 'carb'],
      categorical: ['carb'],
      interactions: [],
      family: 'gaussian',
      link: 'logit',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      confidence: 0.95,
      resampling: { ...ALL, trimmed: false, permutation: false, resamples: levels.resamples },
      seed: levels.seed,
    });
    const rows = r.bootstrap!.rows;
    expect(rows.map((b) => b.term)).toEqual([
      '(Intercept)',
      'wt',
      'carb2',
      'carb3',
      'carb4',
      'carb6',
      'carb8',
    ]);
    rows.forEach((b, i) => boot(`β ${b.term}`, b, levels.rows[i]));
    expect(r.warnings.some((w) => /missing from some resamples/.test(w))).toBe(true);
  }, 600_000);

  it('runs no permutation test it would mislabel: none for Kendall’s τ, none for the first of two factors', async () => {
    // (coin's independence_test tests the linear association, not τ: ps_correlation does not offer it for Kendall)
    const k = await correlationR(data(ref.mtcars), {
      vars: ['mpg', 'wt'],
      method: 'kendall',
      alternative: 'two.sided',
      deletion: 'pairwise',
      confidence: 0.95,
      resampling: { ...ALL, trimmed: false },
      seed: ref.seed,
    });
    expect(k.pairs[0].permutation ?? null).toBeNull();
    expect(k.pairs[0].bootstrap).toBeTruthy();
    await expect(
      anovaR(data(ref.toothgrowth), {
        dependent: 'len',
        covariates: [],
        ssType: 'III' as const,
        interactions: true,
        confidence: 0.95,
        seed: ref.seed,
        factors: ['supp', 'dose'],
        resampling: { ...ALL, trimmed: false, bootstrap: false },
      }),
    ).rejects.toThrow(/permutation test for one factor/);
  }, 600_000);
});

// Siegel (1956), Nonparametric Statistics for the Behavioral Sciences, chapters 5 and 6: the randomization (exact
// permutation) tests. Matched pairs: the differences +19, +27, −1, +6, +7, +13, −4, +3 (sum 70) among the 2^8 = 256
// sign patterns, two-sided p = 12/256 = .047 (6 patterns at least as extreme in each tail). Two independent samples
// (Pitman 1937): A = 0, 11, 12, 20 and B = 16, 19, 22, 24, 29, one-sided (A smaller) p = 3/126 = .024 among the
// 126 ways to choose A. The card enumerates the arrangements; the Monte Carlo test follows the same alternative.
describe('Siegel (1956): exact randomization tests', () => {
  const EXACT: ResamplingOptions = { ...ALL, trimmed: false, bootstrap: false, exact: true };
  const pitman: Dataset = {
    names: ['score', 'group'],
    cols: [
      Float64Array.from([0, 11, 12, 20, 16, 19, 22, 24, 29]),
      Float64Array.from([1, 1, 1, 1, 2, 2, 2, 2, 2]),
    ],
    categories: { group: ['A', 'B'] },
  };
  const d = [19, 27, -1, 6, 7, 13, -4, 3];
  const twins: Dataset = {
    names: ['school', 'home'],
    cols: [Float64Array.from(d.map((x) => x + 50)), Float64Array.from(d.map(() => 50))],
  };
  it('two independent samples: p = 3/126 one-sided, 5/126 two-sided, as coin’s exact test', async () => {
    const run = (alternative: TTestInput['alternative']) =>
      ttestR(pitman, {
        ...T,
        type: 'independent',
        vars: ['score'],
        group: 'group',
        alternative,
        resampling: EXACT,
      });
    const less = await run('less');
    expect(less.resampling!.exact).toBe(true);
    expect(less.rows[0].resampling!.permutation!.arrangements).toBe(126);
    close('one-sided p', less.rows[0].resampling!.permutation!.p, 3 / 126);
    expect(Math.round(less.rows[0].resampling!.permutation!.p * 1000) / 1000).toBe(0.024);
    // coin::oneway_test(distribution = "exact"): z = −1.966209, two-sided p = 0.03968254
    close('z', less.rows[0].resampling!.permutation!.z, -1.966209);
    const two = await run('two.sided');
    close('two-sided p', two.rows[0].resampling!.permutation!.p, 5 / 126);
    const greater = await run('greater');
    close('greater p', greater.rows[0].resampling!.permutation!.p, 124 / 126);
  }, 600_000);
  it('matched pairs: p = 12/256 two-sided and 6/256 one-sided; one sample against a test value the same', async () => {
    const paired = (alternative: TTestInput['alternative']) =>
      ttestR(twins, {
        ...T,
        type: 'paired',
        vars: [],
        pairs: [['school', 'home']],
        alternative,
        resampling: EXACT,
      });
    const two = await paired('two.sided');
    expect(two.rows[0].resampling!.permutation!.arrangements).toBe(256);
    close('two-sided p', two.rows[0].resampling!.permutation!.p, 12 / 256);
    expect(Math.round(two.rows[0].resampling!.permutation!.p * 1000) / 1000).toBe(0.047);
    close('z', two.rows[0].resampling!.permutation!.z, 1.891201);
    close('greater p', (await paired('greater')).rows[0].resampling!.permutation!.p, 6 / 256);
    const one = await ttestR(
      { names: ['d'], cols: [Float64Array.from(d.map((x) => x + 5))] },
      { ...T, type: 'one', vars: ['d'], testValue: 5, alternative: 'two.sided', resampling: EXACT },
    );
    close('one sample p', one.rows[0].resampling!.permutation!.p, 12 / 256);
  }, 600_000);
  it('the Monte Carlo test follows a one-sided alternative', async () => {
    const r = await ttestR(pitman, {
      ...T,
      type: 'independent',
      vars: ['score'],
      group: 'group',
      alternative: 'less',
      resampling: { ...EXACT, exact: false },
    });
    expect(r.resampling!.exact).toBe(false);
    monteCarlo(
      'one-sided permutation p',
      r.rows[0].resampling!.permutation!.p,
      3 / 126,
      ref.resamples,
    );
  }, 600_000);
  it('refuses an exact test too large to enumerate, with the reason', async () => {
    const big: Dataset = {
      names: ['a', 'b'],
      cols: [
        Float64Array.from({ length: 21 }, (_, i) => i * 1.5 + 1),
        Float64Array.from({ length: 21 }, (_, i) => i),
      ],
    };
    const r = await ttestR(big, {
      ...T,
      type: 'paired',
      vars: [],
      pairs: [['a', 'b']],
      resampling: EXACT,
    });
    expect(r.rows[0].error).toMatch(/at most 20 differences/);
  }, 600_000);
});

describe('the correlation card’s permutation test follows the alternative', () => {
  it('one-sided p near cor.test’s, two-sided about double', async () => {
    // x and y with r = .3 exactly (n = 40): cor.test's one-sided p is the Monte Carlo test's target.
    const x = Array.from({ length: 40 }, (_, i) => Math.sin(i * 1.7) + i / 40);
    const y = x.map((v, i) => 0.4 * v + Math.cos(i * 2.3));
    const d: Dataset = { names: ['x', 'y'], cols: [Float64Array.from(x), Float64Array.from(y)] };
    const run = (alternative: 'two.sided' | 'greater') =>
      correlationR(d, {
        vars: ['x', 'y'],
        method: 'pearson',
        alternative,
        deletion: 'pairwise',
        confidence: 0.95,
        resampling: { ...ALL, trimmed: false, bootstrap: false },
        seed: ref.seed,
      } as Parameters<typeof correlationR>[1]);
    const g = await run('greater');
    const t = await run('two.sided');
    const pg = g.pairs[0].permutation!.p;
    const pt = t.pairs[0].permutation!.p;
    monteCarlo('one-sided permutation p', pg, g.pairs[0].p, ref.resamples);
    monteCarlo('two-sided permutation p', pt, t.pairs[0].p, ref.resamples);
    expect(pg).toBeLessThan(pt);
  }, 600_000);
});
