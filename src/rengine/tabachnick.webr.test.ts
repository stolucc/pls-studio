// Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Pearson: the small-sample examples that
// the book works by hand and then runs through IBM SPSS and SAS. Each test enters the book's data table and
// compares with the program output the book prints, to the digits printed (half a unit in the last digit).
//
// Chapter 6, ANCOVA: Table 6.1 (three groups of three, pretest as covariate), Table 6.5 (SPSS GLM, type III
// sums of squares) and Table 6.4 (the ANOVA without the covariate).
// Chapter 7, MANOVA: Table 7.1 (treatment × disability, WRAT-R and WRAT-A, three per cell), Table 7.4 (SPSS
// GLM) and Table 7.5 (SAS GLM, statistics to 8 digits). The Hotelling–Lawley F is SPSS's (df2 = 20, as R's
// summary.manova); SAS prints McKeon's approximation (F 7.79 on 4 and 12.235 df), not offered.
// Chapter 8, profile analysis: Table 8.1 (three occupations × four activities, five per group), Table 8.4 (SPSS
// MANOVA) and Table 8.5 (SPSS GLM): the levels test (between groups) and the multivariate tests of flatness and
// parallelism.
// Chapter 10, logistic regression: Table 10.1 (15 skiers) and Table 10.6 (SPSS LOGISTIC REGRESSION): B, SE,
// Exp(B), −2 log L, the model χ², Cox & Snell's and Nagelkerke's R².
// Chapter 11, survival: Table 11.1 (12 belly dancers, months until dropping out, one censored), Table 11.5 (SPSS
// KM: survival, its standard error, medians, log-rank test) and Table 11.6 (SAS PHREG Cox regression, Breslow
// ties, SAS's default). SAS stops iterating at its own convergence criterion, so its estimates agree with the
// converged ones to about 1e-4 (relative); those are compared to that.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { kmR } from './km';
import { regressionR } from './regression';
import type { EmmOptions } from './emm';
import { anovaR, manovaR, rmAnovaR, rmAnovaScriptR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

/** Half a unit in the last printed digit (plus rounding slack). */
const printed = (decimals: number) => 0.5 * 10 ** -decimals + 1e-9;

describe('Tabachnick & Fidell (2013), chapter 6: ANCOVA, Table 6.1', () => {
  // Groups: 1 = Treatment 1, 2 = Treatment 2, 3 = Control.
  const data: Dataset = {
    names: ['group', 'pre', 'post'],
    cols: [
      Float64Array.from([1, 1, 1, 2, 2, 2, 3, 3, 3]),
      Float64Array.from([85, 80, 92, 86, 82, 95, 90, 87, 78]),
      Float64Array.from([100, 98, 105, 92, 99, 108, 95, 80, 82]),
    ],
    categories: { group: ['Treatment 1', 'Treatment 2', 'Control'] },
  };

  it('Table 6.5 (SPSS GLM, type III): treatment SS 366.201, F 6.126; pretest SS 137.895, F 4.614', async () => {
    const r = await anovaR(data, {
      dependent: 'post',
      factors: ['group'],
      covariates: ['pre'],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    const row = (t: string) => r.table.find((x) => x.term === t)!;
    same('n', r.n, 9);
    near('treatment SS', row('group').ss, 366.201, printed(3));
    same('treatment df', row('group').df, 2);
    near('treatment MS', row('group').ms, 183.101, printed(3));
    near('treatment F', row('group').f, 6.126, printed(3));
    near('treatment p', row('group').p, 0.045, printed(3));
    near('pretest SS', row('pre').ss, 137.895, printed(3));
    near('pretest F', row('pre').f, 4.614, printed(3));
    near('pretest p', row('pre').p, 0.084, printed(3));
    near('error SS', r.residual.ss, 149.439, printed(3));
    same('error df', r.residual.df, 5);
    near('error MS', r.residual.ms, 29.888, printed(3));
  }, 300_000);

  it('Table 6.4 (ANOVA without the covariate): SS 432.889 and 287.333, F 4.52', async () => {
    const r = await anovaR(data, {
      dependent: 'post',
      factors: ['group'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    near('between SS', r.table[0].ss, 432.889, printed(3));
    near('between MS', r.table[0].ms, 216.444, printed(3));
    near('F', r.table[0].f, 4.52, printed(2));
    near('within SS', r.residual.ss, 287.333, printed(3));
    same('within df', r.residual.df, 6);
    near('within MS', r.residual.ms, 47.889, printed(3));
  }, 300_000);
});

describe('Tabachnick & Fidell (2013), chapter 7: MANOVA, Table 7.1', () => {
  // Treatment: 1 = Treatment, 2 = Control; disability: 1 = Mild, 2 = Moderate, 3 = Severe.
  const data: Dataset = {
    names: ['treatment', 'disability', 'wratr', 'wrata'],
    cols: [
      Float64Array.from([1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2]),
      Float64Array.from([1, 1, 1, 2, 2, 2, 3, 3, 3, 1, 1, 1, 2, 2, 2, 3, 3, 3]),
      Float64Array.from([
        115, 98, 107, 100, 105, 95, 89, 100, 90, 90, 85, 80, 70, 85, 78, 65, 80, 72,
      ]),
      Float64Array.from([
        108, 105, 98, 105, 95, 98, 78, 85, 95, 92, 95, 81, 80, 68, 82, 62, 70, 73,
      ]),
    ],
    categories: { treatment: ['Treatment', 'Control'], disability: ['Mild', 'Moderate', 'Severe'] },
  };
  // Table 7.5 (SAS GLM): value to 8 decimals; F, df and p from Table 7.4 (SPSS GLM, 3 decimals).
  const BOOK: Record<string, Record<string, [number, number, number, number, number]>> = {
    treatment: {
      Pillai: [0.86227861, 34.436, 2, 11, 0.0],
      Wilks: [0.13772139, 34.436, 2, 11, 0.0],
      'Hotelling-Lawley': [6.26103637, 34.436, 2, 11, 0.0],
      Roy: [6.26103637, 34.436, 2, 11, 0.0],
    },
    disability: {
      Pillai: [0.75048108, 3.604, 4, 24, 0.019],
      Wilks: [0.25526256, 5.386, 4, 22, 0.004],
      'Hotelling-Lawley': [2.89503407, 7.238, 4, 20, 0.001],
      Roy: [2.88724085, 17.323, 2, 12, 0.0],
    },
    'treatment × disability': {
      Pillai: [0.09219163, 0.29, 4, 24, 0.882],
      Wilks: [0.90806786, 0.272, 4, 22, 0.893],
      'Hotelling-Lawley': [0.10095353, 0.252, 4, 20, 0.905],
      Roy: [0.09803883, 0.588, 2, 12, 0.571],
    },
  };

  it.each(['III', 'I'] as const)(
    'Tables 7.4 and 7.5: the four multivariate tests of every term (type %s; equal cell sizes)',
    async (ssType) => {
      const r = await manovaR(data, {
        dependents: ['wratr', 'wrata'],
        factors: ['treatment', 'disability'],
        interactions: true,
        ssType,
      });
      same('n', r.n, 18);
      expect(r.ssType).toBe(ssType);
      for (const t of r.tests) {
        expect(t.rows.map((x) => x.term)).toEqual(Object.keys(BOOK));
        for (const x of t.rows) {
          const [value, f, df1, df2, p] = BOOK[x.term][t.test];
          const what = `${x.term} ${t.test}`;
          near(`${what} value`, x.value, value, printed(8));
          near(`${what} F`, x.f, f, printed(3));
          same(`${what} df1`, x.df1, df1);
          same(`${what} df2`, x.df2, df2);
          near(`${what} p`, x.p, p, printed(3));
        }
      }
    },
    300_000,
  );
});

describe('Tabachnick & Fidell (2013), chapter 8: profile analysis, Table 8.1', () => {
  // occupation: 1 = belly dancer, 2 = politician, 3 = administrator.
  const data: Dataset = {
    names: ['occupation', 'read', 'dance', 'tv', 'ski'],
    cols: [
      [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3],
      [7, 8, 5, 6, 7, 4, 6, 5, 6, 4, 3, 5, 4, 7, 6],
      [10, 9, 10, 10, 8, 4, 4, 5, 6, 5, 1, 3, 2, 1, 3],
      [6, 5, 5, 6, 7, 4, 5, 5, 6, 6, 1, 1, 2, 2, 3],
      [5, 7, 8, 8, 9, 4, 3, 6, 7, 5, 2, 5, 5, 4, 3],
    ].map((c) => Float64Array.from(c)),
    categories: { occupation: ['Belly dancer', 'Politician', 'Administrator'] },
  };
  // Table 8.5 (SPSS GLM): value, F, df1, df2, p (3 decimals).
  const BOOK: Record<string, Record<string, [number, number, number, number, number]>> = {
    activity: {
      Pillai: [0.721, 8.608, 3, 10, 0.004],
      Wilks: [0.279, 8.608, 3, 10, 0.004],
      'Hotelling-Lawley': [2.582, 8.608, 3, 10, 0.004],
      Roy: [2.582, 8.608, 3, 10, 0.004],
    },
    'activity × occupation': {
      Pillai: [1.433, 9.276, 6, 22, 0.0],
      Wilks: [0.076, 8.736, 6, 20, 0.0],
      'Hotelling-Lawley': [5.428, 8.142, 6, 18, 0.0],
      Roy: [3.541, 12.982, 3, 11, 0.001],
    },
  };

  it('Tables 8.4 and 8.5: levels SS 172.900 (F 44.145), flatness and parallelism by all four multivariate tests', async () => {
    const r = await rmAnovaR(data, {
      levels: ['read', 'dance', 'tv', 'ski'],
      factorName: 'activity',
      between: 'occupation',
    });
    const occ = r.betweenTable.find((x) => x.term === 'occupation')!;
    near('levels SS', occ.ss, 172.9, printed(3));
    same('levels df', occ.df, 2);
    near('levels MS', occ.ms, 86.45, printed(3));
    near('levels F', occ.f!, 44.145, printed(3));
    const err = r.betweenTable.find((x) => x.term === 'Residuals')!;
    near('error SS', err.ss, 23.5, printed(3));
    same('error df', err.df, 12);
    expect(r.multivariate!.map((t) => t.test)).toEqual([
      'Pillai',
      'Wilks',
      'Hotelling-Lawley',
      'Roy',
    ]);
    for (const t of r.multivariate!) {
      expect(t.rows.map((x) => x.term)).toEqual(Object.keys(BOOK));
      for (const x of t.rows) {
        const [value, f, df1, df2, p] = BOOK[x.term][t.test];
        const what = `${x.term} ${t.test}`;
        near(`${what} value`, x.value, value, printed(3));
        near(`${what} F`, x.f, f, printed(3));
        same(`${what} df1`, x.df1, df1);
        same(`${what} df2`, x.df2, df2);
        near(`${what} p`, x.p, p, printed(3));
      }
    }
  }, 300_000);

  // Section 8.5.2: simple effects, simple contrasts and an interaction contrast. Belly dancers against the others
  // (2 −1 −1) and the active against the sedentary activities (−1 1 −1 1). The single contrasts as SPSS MANOVA
  // and the multivariate model give them (each against its own error on 12 df): DANCE, belly dancers against the
  // others, SS 120.000 on error MS .83333, F 144.00 (t 12.00); active against sedentary for belly dancers,
  // F 16.98; the interaction contrast, F 15.21 (SPSS MANOVA; the book's 15.37 for SPSS and SAS GLM repeats the
  // 15.365 of the belly dancers' one-group contrast, a slip). Activity at each occupation in the univariate model,
  // against the pooled subject-by-activity error: belly dancers F 10.71 on (3, 36) df.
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
  const BD = { type: 'custom' as const, reference: 'first' as const, weights: [[2, -1, -1]] };
  const ACT = { type: 'custom' as const, reference: 'first' as const, weights: [[-1, 1, -1, 1]] };
  const RM = {
    levels: ['read', 'dance', 'tv', 'ski'],
    factorName: 'activity',
    between: 'occupation',
  };

  it('section 8.5.2: simple contrasts (F 144.00, 16.98) and the interaction contrast (F 15.21), multivariate', async () => {
    const a = await rmAnovaR(data, {
      ...RM,
      emm: {
        ...EMM,
        contrasts: [
          { factor: 'occupation', ...BD, by: 'activity' },
          { factor: 'activity', ...ACT, by: 'occupation' },
        ],
      },
    });
    const occ = a.emm!.contrasts.find((k) => k.factor === 'occupation')!;
    expect(occ.rows.map((r) => r.at)).toEqual(['read', 'dance', 'tv', 'ski']);
    const dance = occ.rows.find((r) => r.at === 'dance')!;
    near('DANCE: belly dancers − others', dance.estimate, 12, printed(3));
    near('DANCE: its F (t²)', dance.t ** 2, 144, printed(2));
    same('DANCE: error df', dance.df ?? -1, 12);
    // SS of the contrast 120 = 12² / (4/5 + 1/5 + 1/5) and the error MS .83333 = SE² × 6/5
    near('DANCE: error MS', dance.se ** 2 / (6 / 5), 0.83333, printed(5));
    const act = a.emm!.contrasts.find((k) => k.factor === 'activity')!;
    expect(act.rows.map((r) => r.at)).toEqual(['Belly dancer', 'Politician', 'Administrator']);
    const bd = act.rows[0];
    near('belly dancers: active − sedentary F', bd.t ** 2, 16.98, printed(2));
    same('belly dancers: error df', bd.df ?? -1, 12);

    const b = await rmAnovaR(data, {
      ...RM,
      emm: {
        ...EMM,
        contrasts: [
          { factor: 'activity', ...ACT, with: 'occupation' },
          { factor: 'occupation', ...BD },
        ],
      },
    });
    const ic = b.emm!.contrasts.find((k) => k.factor === 'activity')!;
    expect(ic.with).toBe('occupation');
    expect(ic.rows).toHaveLength(1);
    near('interaction contrast F', ic.rows[0].t ** 2, 15.21, printed(2));
    same('interaction contrast df', ic.rows[0].df ?? -1, 12);
  }, 300_000);

  it('section 8.5.2.2: activity at each occupation, univariate error term (belly dancers F 10.71 on 3 and 36 df)', async () => {
    const r = await rmAnovaR(data, {
      ...RM,
      emm: { ...EMM, rmError: 'univariate', simple: { factor: 'activity', by: 'occupation' } },
    });
    expect(r.emm!.rmError).toBe('univariate');
    const script = await rmAnovaScriptR(data, {
      ...RM,
      emm: { ...EMM, rmError: 'univariate', simple: { factor: 'activity', by: 'occupation' } },
    });
    expect(script).toContain(
      'aov(y ~ occupation * activity + Error(subject / activity), data = long)',
    );
    const s = r.emm!.simple!.rows;
    expect(s.map((x) => x.level)).toEqual(['Belly dancer', 'Politician', 'Administrator']);
    near('belly dancers F', s[0].f, 10.71, printed(2));
    same('df1', s[0].df1, 3);
    same('df2', s[0].df2 ?? -1, 36);
    // and the multivariate (Wald) test of the same simple effect differs: F 17.17 on (3, 12)
    const m = await rmAnovaR(data, {
      ...RM,
      emm: { ...EMM, simple: { factor: 'activity', by: 'occupation' } },
    });
    expect(m.emm!.rmError).toBe('multivariate');
    same('multivariate df2', m.emm!.simple!.rows[0].df2 ?? -1, 12);
    expect(Math.abs(m.emm!.simple!.rows[0].f - 10.71)).toBeGreaterThan(1);
  }, 300_000);
});

describe('Tabachnick & Fidell (2013), chapter 11: survival, Table 11.1', () => {
  // dancing: 1 = dropped out (the event), 0 = still dancing; treatment: 0 = control, 1 = treated.
  const data: Dataset = {
    names: ['months', 'dancing', 'treatment', 'age', 'group'],
    cols: [
      Float64Array.from([1, 2, 2, 3, 4, 5, 7, 8, 10, 10, 11, 12]),
      Float64Array.from([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]),
      Float64Array.from([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1]),
      Float64Array.from([16, 24, 18, 27, 25, 21, 26, 36, 38, 45, 55, 47]),
      Float64Array.from([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 1, 2]),
    ],
    categories: { group: ['control', 'treated'] },
  };

  it('Table 11.5 (SPSS KM): survival and its standard error at every event time, medians, log-rank 3.747', async () => {
    const r = await kmR(data, {
      time: 'months',
      status: 'dancing',
      group: 'group',
      confidence: 0.95,
      confType: 'plain',
      riskTimes: [],
    });
    const z = 1.959963984540054;
    // [time, survival, SE]: the book's rows at the last of tied events.
    const BOOK: Record<string, [number, number, number][]> = {
      control: [
        [1, 0.857, 0.132],
        [2, 0.571, 0.187],
        [3, 0.429, 0.187],
        [4, 0.286, 0.171],
        [5, 0.143, 0.132],
        [11, 0.0, 0.0],
      ],
      treated: [
        [7, 0.8, 0.179],
        [8, 0.6, 0.219],
        [10, 0.2, 0.179],
      ],
    };
    expect(r.strata.map((s) => s.name)).toEqual(['control', 'treated']);
    for (const s of r.strata) {
      for (const [time, surv, se] of BOOK[s.name]) {
        const k = s.time.indexOf(time);
        near(`${s.name} S(${time})`, s.surv[k], surv, printed(3));
        // The plain interval is S ± z·SE, cut at 0 and 1: the SE from the side that is not cut.
        const lo = s.lower[k] ?? 0;
        const hi = s.upper[k] ?? 1;
        const fromInterval = hi < 1 ? (hi - s.surv[k]) / z : lo > 0 ? (s.surv[k] - lo) / z : 0;
        near(`${s.name} SE(${time})`, fromInterval, se, printed(3));
      }
    }
    same('control events', r.strata[0].events, 7);
    same('treated events', r.strata[1].events, 4);
    near('control median', r.strata[0].median!, 3, 1e-9);
    near('treated median', r.strata[1].median!, 10, 1e-9);
    near('log-rank χ²', r.logrank!.chisq, 3.747, printed(3));
    same('log-rank df', r.logrank!.df, 1);
    near('log-rank p', r.logrank!.p, 0.053, printed(3));
  }, 300_000);

  const cox = (ties?: 'breslow') =>
    regressionR(data, {
      outcome: 'months',
      predictors: ['age', 'treatment'],
      categorical: [],
      interactions: [],
      family: 'survival',
      link: '',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      confidence: 0.95,
      status: 'dancing',
      ...(ties ? { ties } : {}),
    });

  it('Table 11.6 (SAS PHREG, Breslow ties): age −0.22989 (SE 0.08945), treatment −2.54137 (SE 1.54632), LR 19.3233', async () => {
    const r = await cox('breslow');
    expect(r.ties).toBe('breslow');
    const row = (t: string) => r.coefficients.find((c) => c.term === t)!;
    const sas = (v: number) => Math.abs(v) * 1e-4;
    near('age', row('age').est, -0.22989, sas(0.22989));
    near('age SE', row('age').se, 0.08945, sas(0.08945));
    near('age hazard ratio', row('age').ratio!, 0.795, printed(3));
    near('treatment', row('treatment').est, -2.54137, sas(2.54137));
    near('treatment SE', row('treatment').se, 1.54632, sas(1.54632));
    near('treatment hazard ratio', row('treatment').ratio!, 0.079, printed(3));
    near('−2 log L with covariates', -2 * r.fit.logLik, 21.417, printed(3));
    near('likelihood-ratio χ²', r.lrt!.stat, 19.3233, printed(4));
    same('likelihood-ratio df', r.lrt!.df, 2);
  }, 300_000);

  it('Efron ties (R’s default) differ from the book’s Breslow on these tied times', async () => {
    const r = await cox();
    expect(r.ties).toBe('efron');
    const age = r.coefficients.find((c) => c.term === 'age')!;
    expect(Math.abs(age.est - -0.22989)).toBeGreaterThan(0.01);
  }, 300_000);
});

describe('Tabachnick & Fidell (2013), chapter 10: logistic regression, Table 10.1', () => {
  // 15 skiers: fall (1 = fell), difficulty, season (1, 2, 3). SPSS's indicator coding makes the last season the
  // reference; the app takes a factor's first level, so season 3 is listed first.
  const season = [1, 1, 3, 3, 2, 2, 2, 1, 3, 1, 2, 3, 2, 2, 1];
  const data: Dataset = {
    names: ['fall', 'difficulty', 'season'],
    cols: [
      Float64Array.from([1, 1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0]),
      Float64Array.from([3, 1, 1, 2, 3, 2, 1, 3, 2, 2, 2, 2, 3, 2, 3]),
      Float64Array.from(season.map((s) => (s === 3 ? 1 : s + 1))),
    ],
    categories: { season: ['3', '1', '2'] },
  };

  it('Table 10.6 (SPSS LOGISTIC REGRESSION): B, SE and Exp(B), −2 log L 17.481, χ² 2.710, Cox & Snell .165, Nagelkerke .223', async () => {
    const r = await regressionR(data, {
      outcome: 'fall',
      predictors: ['difficulty', 'season'],
      categorical: [],
      interactions: [],
      family: 'binomial',
      link: 'logit',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      confidence: 0.95,
    });
    const row = (t: string) => {
      const x = r.coefficients.find((c) => c.term === t);
      if (!x) throw new Error(`no ${t} in ${r.coefficients.map((c) => c.term).join(', ')}`);
      return x;
    };
    // [term, B, SE, Exp(B)]
    const BOOK: [string, number, number, number | null][] = [
      ['(Intercept)', -1.777, 1.89, null],
      ['difficulty', 1.011, 0.896, 2.748],
      ['season1', 0.928, 1.589, 2.528],
      ['season2', -0.418, 1.387, 0.658],
    ];
    for (const [term, b, se, ratio] of BOOK) {
      near(`${term} B`, row(term).est, b, printed(3));
      near(`${term} SE`, row(term).se, se, printed(3));
      if (ratio !== null) near(`${term} Exp(B)`, row(term).ratio!, ratio, printed(3));
    }
    near('−2 log L', -2 * r.fit.logLik, 17.481, printed(3));
    near('model χ²', r.lrt!.stat, 2.71, printed(3));
    same('model df', r.lrt!.df, 3);
    near('model p', r.lrt!.p, 0.439, printed(3));
    near('Cox & Snell R²', r.lrt!.coxSnellR2!, 0.165, printed(3));
    near('Nagelkerke R²', r.lrt!.nagelkerkeR2!, 0.223, printed(3));
  }, 300_000);
});
