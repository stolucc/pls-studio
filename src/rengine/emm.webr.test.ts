// The estimated marginal means section (R/emm.R) of the ANOVA, repeated-measures ANOVA and
// multilevel regression cards against direct calls to emmeans, afex, rstatix and lmerTest on
// the same data (scripts/validation/emm.R). Run natively with
//   WEBR_TESTS=1 PS_NATIVE_R=1 npx vitest run --dir src src/rengine/emm.webr.test.ts

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import type { EmmContrastRow, EmmMeanRow, EmmOptions } from './emm';
import { lmmR } from './mixed';
import { anovaR, rmAnovaR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Frame = { names: string[]; cols: number[][]; categories: Record<string, string[]> };
interface Tab {
  estimate: number[];
  se: number[];
  df: (number | string)[];
  t?: number[];
  p?: number[];
  lower?: number[];
  upper?: number[];
}
const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'emm', 'reference.json'), 'utf8'),
) as Record<string, any>;
const data = (f: Frame): Dataset => ({
  names: f.names,
  cols: f.cols.map((c) => Float64Array.from(c)),
  ...(Object.keys(f.categories ?? {}).length ? { categories: f.categories } : {}),
});
// Closed forms on the same fit: webR's WebAssembly arithmetic differs from desktop R's by ~1e-12, Kenward-Roger's
// numerical derivatives by more; 1e-6 relative leaves room for both.
const close = (what: string, a: number | null | undefined, b: number) =>
  near(what, a ?? NaN, b, 1e-6 * Math.max(1, Math.abs(b)));
/** An infinite reference df ("Inf") is null in the app. */
const closeDf = (what: string, a: number | null, b: number | string) => {
  if (b === 'Inf') expect(a, what).toBeNull();
  else close(what, a, b as number);
};
function means(what: string, rows: EmmMeanRow[], want: Tab) {
  expect(rows.length, `${what}: rows`).toBe(want.estimate.length);
  rows.forEach((r, i) => {
    close(`${what} mean ${i + 1}`, r.emmean, want.estimate[i]);
    close(`${what} SE ${i + 1}`, r.se, want.se[i]);
    closeDf(`${what} df ${i + 1}`, r.df, want.df[i]);
    close(`${what} CI low ${i + 1}`, r.lower, want.lower![i]);
    close(`${what} CI high ${i + 1}`, r.upper, want.upper![i]);
  });
}
function contrasts(what: string, rows: EmmContrastRow[], want: Tab, p = true) {
  expect(rows.length, `${what}: rows`).toBe(want.estimate.length);
  rows.forEach((r, i) => {
    close(`${what} estimate ${i + 1}`, r.estimate, want.estimate[i]);
    close(`${what} SE ${i + 1}`, r.se, want.se[i]);
    closeDf(`${what} df ${i + 1}`, r.df, want.df[i]);
    close(`${what} t ${i + 1}`, r.t, want.t![i]);
    if (p) close(`${what} p ${i + 1}`, r.p, want.p![i]);
    close(`${what} CI low ${i + 1}`, r.lower, want.lower![i]);
    close(`${what} CI high ${i + 1}`, r.upper, want.upper![i]);
  });
}
const EMM: EmmOptions = {
  terms: [],
  posthoc: [],
  adjust: ['tukey'],
  gamesHowell: false,
  simple: null,
  contrasts: [],
  plot: null,
  df: 'kenward-roger',
};
const ANOVA = { covariates: [], ssType: 'III' as const, interactions: true, confidence: 0.95 };

describe('marginal means after ANOVA (emmeans on the lm fit)', () => {
  it('means, post hoc adjustments, simple effects, Games–Howell, contrasts, profile plot', async () => {
    const r = await anovaR(data(ref.warpbreaks), {
      ...ANOVA,
      dependent: 'breaks',
      factors: ['wool', 'tension'],
      emm: {
        ...EMM,
        terms: [['tension'], ['wool', 'tension']],
        posthoc: [['tension']],
        adjust: ['tukey', 'bonferroni', 'holm', 'scheffe', 'none'],
        gamesHowell: true,
        simple: { factor: 'tension', by: 'wool' },
        contrasts: [
          { factor: 'tension', type: 'deviation', reference: 'first', weights: [] },
          { factor: 'wool', type: 'simple', reference: 'last', weights: [] },
        ],
        plot: { x: 'tension', lines: 'wool' },
      },
    });
    const e = r.emm!;
    const a = ref.anova;
    means('tension', e.means[0].rows, a.tension);
    expect(e.means[0].rows.map((x) => x.levels[0])).toEqual(['L', 'M', 'H']);
    // (emmeans orders cells with the first factor fastest: wool within tension)
    means('wool × tension', e.means[1].rows, a.cells);
    const ph = e.posthoc[0];
    contrasts('post hoc', ph.rows, a.posthoc.tukey, false);
    for (const adj of ['tukey', 'bonferroni', 'holm', 'scheffe', 'none'] as const)
      ph.rows.forEach((x, i) => close(`p ${adj} ${i + 1}`, x.pAdjusted[adj], a.posthoc[adj].p[i]));
    e.simple!.rows.forEach((x, i) => {
      close(`simple F ${i + 1}`, x.f, a.simple.f[i]);
      close(`simple df2 ${i + 1}`, x.df2, a.simple.df2[i]);
      close(`simple p ${i + 1}`, x.p, a.simple.p[i]);
    });
    e.gamesHowell[0].rows.forEach((x, i) => {
      close(`Games–Howell estimate ${i + 1}`, x.estimate, a.gamesHowell.estimate[i]);
      close(`Games–Howell CI low ${i + 1}`, x.lower, a.gamesHowell.lower[i]);
      close(`Games–Howell CI high ${i + 1}`, x.upper, a.gamesHowell.upper[i]);
      // (rstatix rounds its adjusted p-values to three significant digits)
      near(`Games–Howell p ${i + 1}`, x.p!, a.gamesHowell.p[i], 5e-3 * a.gamesHowell.p[i]);
    });
    contrasts('deviation', e.contrasts[0].rows, a.deviation);
    // A two-level factor against its last level: a single difference.
    expect(e.contrasts[1].rows.length).toBe(1);
    expect(e.plot!.rows.length).toBe(6);
    close('plot mean', e.plot!.rows[0].emmean, a.cells.estimate[0]);
  }, 600_000);

  it('simple (last level), Helmert, polynomial and custom contrasts', async () => {
    const r = await anovaR(data(ref.warpbreaks), {
      ...ANOVA,
      dependent: 'breaks',
      factors: ['wool', 'tension'],
      emm: {
        ...EMM,
        contrasts: [
          { factor: 'tension', type: 'simple', reference: 'last', weights: [] },
          { factor: 'wool', type: 'polynomial', reference: 'first', weights: [] },
        ],
      },
    });
    contrasts('simple', r.emm!.contrasts[0].rows, ref.anova.simpleLast);
    const h = await anovaR(data(ref.warpbreaks), {
      ...ANOVA,
      dependent: 'breaks',
      factors: ['tension'],
      emm: {
        ...EMM,
        contrasts: [{ factor: 'tension', type: 'helmert', reference: 'first', weights: [] }],
      },
    });
    h.emm!.contrasts[0].rows.forEach((x, i) =>
      close(`Helmert ${i + 1}`, x.estimate, ref.anova.helmert[i]),
    );
    const p = await anovaR(data(ref.warpbreaks), {
      ...ANOVA,
      dependent: 'breaks',
      factors: ['wool', 'tension'],
      emm: {
        ...EMM,
        contrasts: [
          { factor: 'tension', type: 'polynomial', reference: 'first', weights: [] },
          {
            factor: 'wool',
            type: 'custom',
            reference: 'first',
            weights: [[1, -1]],
          },
        ],
      },
    });
    contrasts('polynomial', p.emm!.contrasts[0].rows, ref.anova.polynomial);
    const c = await anovaR(data(ref.warpbreaks), {
      ...ANOVA,
      dependent: 'breaks',
      factors: ['wool', 'tension'],
      emm: {
        ...EMM,
        contrasts: [
          {
            factor: 'tension',
            type: 'custom',
            reference: 'first',
            weights: [
              [1, -0.5, -0.5],
              [0, 1, -1],
            ],
          },
        ],
      },
    });
    contrasts('custom', c.emm!.contrasts[0].rows, ref.anova.custom);
  }, 600_000);

  it('ANCOVA: means at the mean of the covariate', async () => {
    const r = await anovaR(data(ref.mtcars), {
      ...ANOVA,
      dependent: 'mpg',
      factors: ['cyl'],
      covariates: ['wt'],
      emm: { ...EMM, terms: [['cyl']], posthoc: [['cyl']] },
    });
    means('cyl', r.emm!.means[0].rows, ref.ancova.cyl);
    contrasts('cyl pairs', r.emm!.posthoc[0].rows, ref.ancova.posthoc, false);
    r.emm!.posthoc[0].rows.forEach((x, i) =>
      close(`cyl Tukey p ${i + 1}`, x.pAdjusted.tukey, ref.ancova.posthoc.p[i]),
    );
  }, 600_000);
});

describe('marginal means after repeated measures (afex’s multivariate model)', () => {
  const cells = ref.obk.names.slice(2, 17) as string[];
  const factors = [
    { name: 'phase', levels: ['pre', 'post', 'fup'] },
    { name: 'hour', levels: ['1', '2', '3', '4', '5'] },
  ];
  it('two within and two between factors (the car path)', async () => {
    const r = await rmAnovaR(data(ref.obk), {
      levels: [],
      factorName: 'condition',
      factors,
      cells,
      between: 'treatment',
      moreBetween: ['gender'],
      confidence: 0.95,
      emm: {
        ...EMM,
        terms: [['phase'], ['treatment', 'phase']],
        posthoc: [['phase']],
        adjust: ['bonferroni'],
        simple: { factor: 'phase', by: 'treatment' },
        contrasts: [{ factor: 'phase', type: 'polynomial', reference: 'first', weights: [] }],
      },
    });
    const e = r.emm!;
    const w = ref.rm.car;
    means('phase', e.means[0].rows, w.phase);
    means('treatment × phase', e.means[1].rows, w.treatmentPhase);
    contrasts('phase pairs', e.posthoc[0].rows, w.posthoc, false);
    e.posthoc[0].rows.forEach((x, i) =>
      close(`phase Bonferroni p ${i + 1}`, x.pAdjusted.bonferroni, w.posthoc.p[i]),
    );
    e.simple!.rows.forEach((x, i) => {
      close(`simple F ${i + 1}`, x.f, w.simple.f[i]);
      close(`simple p ${i + 1}`, x.p, w.simple.p[i]);
    });
    contrasts('phase polynomial', e.contrasts[0].rows, w.polynomial);
  }, 600_000);

  it('two within factors without a between factor', async () => {
    const r = await rmAnovaR(data(ref.obk), {
      levels: [],
      factorName: 'condition',
      factors,
      cells,
      between: '',
      emm: { ...EMM, terms: [['hour']], posthoc: [['phase']], adjust: ['holm'] },
    });
    means('hour', r.emm!.means[0].rows, ref.rm.multi.hour);
    r.emm!.posthoc[0].rows.forEach((x, i) =>
      close(`phase Holm p ${i + 1}`, x.pAdjusted.holm, ref.rm.multi.posthoc.p[i]),
    );
  }, 600_000);

  it('one within factor and a between factor', async () => {
    const r = await rmAnovaR(data(ref.obk), {
      levels: cells.slice(0, 5),
      factorName: 'hour',
      between: 'treatment',
      emm: {
        ...EMM,
        terms: [['hour'], ['hour', 'treatment']],
        posthoc: [['treatment']],
      },
    });
    means('hour', r.emm!.means[0].rows, ref.rm.single.hour);
    means('hour × treatment', r.emm!.means[1].rows, ref.rm.single.cells);
    contrasts('treatment pairs', r.emm!.posthoc[0].rows, ref.rm.single.posthoc, false);
  }, 600_000);
});

describe('marginal means after a multilevel regression (emmeans on lmer)', () => {
  it('Kenward–Roger, Satterthwaite and asymptotic degrees of freedom', async () => {
    const base = {
      outcome: 'yield',
      predictors: ['Variety', 'nitro'],
      factors: ['Variety'],
      cluster: 'Block',
      slopes: [],
      center: 'none' as const,
      estimation: 'REML' as const,
      confidence: 0.95,
    };
    const kr = await lmmR(data(ref.oats), {
      ...base,
      emm: { ...EMM, terms: [['Variety']], posthoc: [['Variety']], df: 'kenward-roger' },
    });
    means('Kenward–Roger', kr.emm!.means[0].rows, ref.lmm.kr);
    contrasts('Kenward–Roger pairs', kr.emm!.posthoc[0].rows, ref.lmm.posthoc, false);
    expect(kr.fixed.map((f) => f.term)).toContain('Variety [Victory]');
    for (const df of ['satterthwaite', 'asymptotic'] as const) {
      const r = await lmmR(data(ref.oats), { ...base, emm: { ...EMM, terms: [['Variety']], df } });
      means(df, r.emm!.means[0].rows, ref.lmm[df]);
    }
  }, 600_000);
});

// Games & Howell (1976), Journal of Educational Statistics 1, 113–125, Tables IV–V: four groups with unequal n and
// one variance of zero. Table IV gives only the means (to 2 decimals), variances and n; the data below reproduce all
// of them exactly (integers, groups 2 and 4 shifted so their means are 29.86 and 32.86 as printed, which is what the
// paper's arithmetic uses: 32.86 − 29.40 = 3.46). Table V's v statistics follow to every printed digit; its intervals
// use integer df and tabled q, so they are compared to 0.01. Not reproduced: the one-way F the text gives, 376.86
// (these data give 378.85; unrounded integer data 378.53).
describe('Games & Howell (1976): the illustration of Table V', () => {
  beforeEach(() =>
    cite({
      label:
        'Games, P. A., & Howell, J. F. (1976). Pairwise multiple comparison procedures with unequal n’s and/or variances: A Monte Carlo study. Journal of Educational Statistics 1(2), 113–125, Table V',
      url: 'https://doi.org/10.3102/10769986001002113',
    }),
  );
  it('v statistics, Welch df and simultaneous 95% intervals of the six pairs', async () => {
    const groups: number[][] = [
      [29, 29, 29, 30, 30],
      [29, 29, 30, 30, 30, 30, 31].map((x) => x + 0.06 / 21),
      Array(10).fill(26),
      [32, 32, 32, ...Array(10).fill(33), 34].map((x) => x + 0.04 / 14),
    ];
    const y = groups.flat();
    const g = groups.flatMap((v, k) => v.map(() => k + 1));
    const d: Dataset = {
      names: ['y', 'g'],
      cols: [Float64Array.from(y), Float64Array.from(g)],
      categories: { g: ['1', '2', '3', '4'] },
    };
    const r = await anovaR(d, {
      ...ANOVA,
      dependent: 'y',
      factors: ['g'],
      emm: { ...EMM, posthoc: [['g']], gamesHowell: true },
    });
    const rows = r.emm!.gamesHowell[0].rows;
    // [i, j, Ȳi − Ȳj, v, df (printed for 4 − 1 only: 6.937), lower, upper]
    const table: [number, number, number, number, number | null, number, number][] = [
      [4, 3, 6.86, 48.021, 13, 6.4408, 7.2792],
      [4, 1, 3.46, 12.202, 6.937, 2.5196, 4.4004],
      [2, 3, 3.86, 14.799, 6, 2.9563, 4.7637],
      [4, 2, 3.0, 10.088, null, 2.0895, 3.9105],
      [2, 1, 0.46, 1.286, null, -0.6355, 1.5555],
      [1, 3, 3.4, 13.88, 4, 2.4023, 4.3977],
    ];
    for (const [i, j, diff, v, df, lo, hi] of table) {
      // the app's rows run i − j with i < j: the paper's pair, or its reverse
      const row = rows.find((x) => x.contrast === `${i} - ${j}` || x.contrast === `${j} - ${i}`)!;
      const s = row.contrast === `${i} - ${j}` ? 1 : -1;
      const tag = `${i} − ${j}`;
      near(`difference ${tag}`, s * row.estimate, diff, 5e-3);
      near(`v ${tag}`, s * row.t, v, 1e-3 * Math.max(1, v / 10));
      if (df !== null) near(`df ${tag}`, row.df!, df, df === Math.round(df) ? 0.5 : 1e-3);
      near(`lower ${tag}`, s > 0 ? row.lower : -row.upper, lo, 0.01);
      near(`upper ${tag}`, s > 0 ? row.upper : -row.lower, hi, 0.01);
    }
    // only the 2 − 1 interval contains zero
    expect(rows.filter((x) => x.lower < 0 && x.upper > 0).map((x) => x.contrast)).toEqual([
      '1 - 2',
    ]);
  }, 600_000);
});
