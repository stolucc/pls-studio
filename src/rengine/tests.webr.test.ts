// The basic tests (R/tests.R) in webR against direct base-R calls on the same
// data (scripts/validation/tests.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';
import { slowIt } from './webrSlow';
import { rCall } from './bridge';
import { regressionR } from './regression';
import {
  anovaR,
  contingencyR,
  correlationR,
  freqTestR,
  manovaR,
  reliabilityR,
  rmAnovaR,
  ttestR,
  type TTestInput,
} from './tests';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Frame = { names: string[]; cols: number[][]; categories: Record<string, string[]> };
const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'tests', 'reference.json'), 'utf8'),
) as Record<string, any>;
const data = (f: Frame): Dataset => ({
  names: f.names,
  cols: f.cols.map((c) => Float64Array.from(c)),
  ...(Object.keys(f.categories ?? {}).length ? { categories: f.categories } : {}),
});
const close = (a: number | null | undefined, b: number, what: string) =>
  near(what, a ?? NaN, b, 1e-8 * Math.max(1, Math.abs(b)));
const T: Omit<TTestInput, 'type' | 'vars'> = {
  pairs: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: true,
  alternative: 'two.sided',
  confidence: 0.95,
};

describe('t-tests', () => {
  it('independent samples: Student, Welch, Mann-Whitney, Cohen’s d, Levene', async () => {
    const r = await ttestR(data(ref.toothgrowth), {
      ...T,
      type: 'independent',
      vars: ['len'],
      group: 'supp',
      welch: true,
    });
    const w = ref.ttestIndependent,
      row = r.rows[0];
    expect(r.groups).toEqual(['OJ', 'VC']);
    close(row.student!.stat, w.student.stat, 'Student t');
    close(row.student!.p, w.student.p, 'Student p');
    close(row.student!.ciLow, w.student.ciLow, 'CI');
    close(row.welch!.stat, w.welch.stat, 'Welch t');
    close(row.welch!.df as number, w.welch.df, 'Welch df');
    close(row.rank!.stat, w.rank.stat, 'W');
    close(row.rank!.p, w.rank.p, 'Mann-Whitney p');
    close(row.d, w.d, 'd');
    close(row.levene!.stat, w.levene.stat, 'Levene F');
    close(row.levene!.p, w.levene.p, 'Levene p');
    expect(row.descriptives.map((x) => x.n)).toEqual([30, 30]);
  }, 600_000);
  it('one sample against a test value, one-sided', async () => {
    const r = await ttestR(data(ref.toothgrowth), {
      ...T,
      type: 'one',
      vars: ['len'],
      testValue: 18,
      alternative: 'greater',
    });
    const w = ref.ttestOne,
      row = r.rows[0];
    close(row.student!.stat, w.student.stat, 't');
    close(row.student!.p, w.student.p, 'p');
    close(row.rank!.p, w.rank.p, 'Wilcoxon p');
    close(row.d, w.d, 'd');
    close(row.shapiro[0]!.stat, w.shapiro.stat, 'Shapiro W');
  }, 600_000);
  it('paired samples', async () => {
    const r = await ttestR(data(ref.sleep), {
      ...T,
      type: 'paired',
      vars: [],
      pairs: [['drug1', 'drug2']],
    });
    const w = ref.ttestPaired,
      row = r.rows[0];
    expect(row.label).toBe('drug1 - drug2');
    close(row.student!.stat, w.student.stat, 't');
    close(row.student!.p, w.student.p, 'p');
    close(row.rank!.p, w.rank.p, 'Wilcoxon p');
    close(row.d, w.d, 'd');
  }, 600_000);
});

describe('ANOVA', () => {
  it('two-way, type III and type I sums of squares', async () => {
    for (const ss of ['III', 'I'] as const) {
      const r = await anovaR(data(ref.toothgrowth), {
        dependent: 'len',
        factors: ['supp', 'dose'],
        covariates: [],
        ssType: ss,
        interactions: true,
        confidence: 0.95,
      });
      const want = ref.anova2[ss === 'III' ? 'typeIII' : 'typeI'] as {
        term: string;
        ss: number;
        df: number;
        f: number;
        p: number;
      }[];
      expect(r.table.map((t) => t.term)).toEqual(['supp', 'dose', 'supp × dose']);
      want.forEach((w, i) => {
        close(r.table[i].ss, w.ss, `${ss} ${w.term} SS`);
        close(r.table[i].f, w.f, `${ss} ${w.term} F`);
        close(r.table[i].p, w.p, `${ss} ${w.term} p`);
        expect(r.table[i].df).toBe(w.df);
      });
      close(r.residual.ss, ref.anova2.residualSS, 'residual SS');
      close(
        r.table[0].partialEta2,
        r.table[0].ss / (r.table[0].ss + ref.anova2.residualSS),
        'partial eta²',
      );
    }
  }, 600_000);
  // (the cell descriptives once indexed the analysed data, whose columns carry safe names, by the user's names: a
  // factor named "Dose (mg)" stopped the analysis with "undefined columns selected")
  it('factors with names that are not R names: the same table and cell descriptives', async () => {
    const opts = {
      dependent: 'len',
      factors: ['supp', 'dose'],
      covariates: [],
      ssType: 'III' as const,
      interactions: true,
      confidence: 0.95,
    };
    const plain = await anovaR(data(ref.toothgrowth), opts);
    const rename: Record<string, string> = {
      len: 'Tooth length',
      supp: 'Supplement (type)',
      dose: 'Dose – mg',
    };
    const f = ref.toothgrowth as Frame;
    const odd = await anovaR(
      data({
        ...f,
        names: f.names.map((n) => rename[n] ?? n),
        categories: Object.fromEntries(
          Object.entries(f.categories ?? {}).map(([k, v]) => [rename[k] ?? k, v]),
        ),
      }),
      {
        ...opts,
        dependent: rename.len,
        factors: [rename.supp, rename.dose],
      },
    );
    expect(odd.table.map((t) => t.term)).toEqual([
      'Supplement (type)',
      'Dose – mg',
      'Supplement (type) × Dose – mg',
    ]);
    odd.table.forEach((t, i) => close(t.f, plain.table[i].f!, `${t.term} F`));
    expect(odd.cells.map((c) => c.cell)).toEqual(plain.cells.map((c) => c.cell));
    odd.cells.forEach((c, i) => close(c.mean, plain.cells[i].mean, `${c.cell} mean`));
  }, 600_000);
  it('one-way: Welch, Kruskal-Wallis and Tukey', async () => {
    const r = await anovaR(data(ref.toothgrowth), {
      dependent: 'len',
      factors: ['dose'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    const w = ref.anova1;
    close(r.table[0].f, w.f, 'F');
    close(r.welch!.stat, w.welch.stat, 'Welch F');
    close(r.welch!.p, w.welch.p, 'Welch p');
    close(r.kruskal!.stat, w.kruskal.stat, 'Kruskal-Wallis');
    close(r.kruskal!.p, w.kruskal.p, 'Kruskal-Wallis p');
    (w.tukey as { diff: number; ciLow: number; ciHigh: number; p: number }[]).forEach((t, i) => {
      close(r.tukey![i].diff, t.diff, 'Tukey diff');
      close(r.tukey![i].ciLow, t.ciLow, 'Tukey CI');
      close(r.tukey![i].p, t.p, 'Tukey p');
    });
  }, 600_000);
  it('ANCOVA', async () => {
    const r = await anovaR(data(ref.mtcars), {
      dependent: 'mpg',
      factors: ['am'],
      covariates: ['wt'],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    (ref.ancova as { term: string; ss: number; f: number; p: number }[]).forEach((w, i) => {
      expect(r.table[i].term).toBe(w.term);
      close(r.table[i].ss, w.ss, `${w.term} SS`);
      close(r.table[i].f, w.f, `${w.term} F`);
      close(r.table[i].p, w.p, `${w.term} p`);
    });
    expect(r.tukey).toBeNull();
  }, 600_000);
  // The type III ANOVA's sum-to-zero contrasts stay inside it: a later call in the same R session still codes a
  // factor against its first level (R's default), as it would in a fresh session.
  it('type III contrasts do not reach the next call', async () => {
    const tooth = data(ref.toothgrowth);
    await anovaR(tooth, {
      dependent: 'len',
      factors: ['supp', 'dose'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    const r = await regressionR(tooth, {
      outcome: 'len',
      predictors: ['supp'],
      categorical: [],
      interactions: [],
      family: 'gaussian',
      link: 'logit',
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      confidence: 0.95,
    });
    // supp: 1 = OJ (the reference), 2 = VC; the treatment-coded slope is mean(VC) - mean(OJ)
    const len = ref.toothgrowth.cols[0] as number[],
      supp = ref.toothgrowth.cols[1] as number[];
    const mean = (code: number) => {
      const xs = len.filter((_, i) => supp[i] === code);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    const slopes = r.coefficients.filter((e) => e.term !== '(Intercept)');
    expect(slopes).toHaveLength(1);
    close(slopes[0].est, mean(2) - mean(1), 'treatment-coded supp after a type III ANOVA');
  }, 600_000);
  it('repeated measures with a between factor: univariate tests, Mauchly, Greenhouse-Geisser, Huynh-Feldt', async () => {
    const r = await rmAnovaR(data(ref.co2), {
      levels: ['c95', 'c175', 'c250', 'c350'],
      factorName: 'conc',
      between: 'type',
    });
    const w = ref.rmanova;
    const eff = r.within.filter((x) => x.term !== 'Residuals');
    expect(eff.map((x) => x.term)).toEqual(['conc', 'conc × type']);
    eff.forEach((x, i) => {
      close(x.f, w.withinF[i], `${x.term} F`);
      close(x.p, w.withinP[i], `${x.term} p`);
    });
    close(r.betweenTable[0].f, w.betweenF, 'type F');
    close(r.sphericity!.w, w.mauchly.stat, 'Mauchly W');
    close(r.sphericity!.p, w.mauchly.p, 'Mauchly p');
    r.corrected.forEach((c, i) => {
      close(c.pGG, w.pGG[i], 'G-G p');
      close(c.pHF, w.pHF[i], 'H-F p');
    });
  }, 600_000);
  it('repeated measures without a between factor, with Friedman’s test', async () => {
    const r = await rmAnovaR(data(ref.co2), {
      levels: ['c95', 'c175', 'c250', 'c350'],
      factorName: 'conc',
      between: '',
    });
    const w = ref.rmanova0;
    close(r.within[0].f, w.f, 'F');
    close(r.within[0].p, w.p, 'p');
    close(r.corrected[0].pGG, w.pGG, 'G-G p');
    close(r.friedman!.stat, w.friedman.stat, 'Friedman');
    close(r.friedman!.p, w.friedman.p, 'Friedman p');
  }, 600_000);
  it('MANOVA: the four multivariate tests', async () => {
    const r = await manovaR(data(ref.iris), {
      dependents: ['Sepal.Length', 'Petal.Length'],
      factors: ['Species'],
      interactions: true,
    });
    (ref.manova as { test: string; value: number; f: number; p: number }[]).forEach((w, i) => {
      expect(r.tests[i].test).toBe(w.test);
      close(r.tests[i].rows[0].value, w.value, `${w.test} value`);
      close(r.tests[i].rows[0].f, w.f, `${w.test} F`);
      close(r.tests[i].rows[0].p, w.p, `${w.test} p`);
    });
  }, 600_000);
});

// Type III MANOVA with unequal cell sizes: Tabachnick & Fidell's Table 7.1 without cases 1, 5 and 16 (15 cases).
// The reference is car's own multivariate tests (summary(car::Anova(fit, type = 3), univariate = FALSE), car
// 3.1), which the app's test statistics (computed from car's SSCP matrices) must reproduce; type I must differ.
describe('MANOVA, type III with unequal cell sizes', () => {
  const keep = (x: number[]) => x.filter((_, i) => ![0, 4, 15].includes(i));
  const tf: Dataset = {
    names: ['treatment', 'disability', 'wratr', 'wrata'],
    cols: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2],
      [1, 1, 1, 2, 2, 2, 3, 3, 3, 1, 1, 1, 2, 2, 2, 3, 3, 3],
      [115, 98, 107, 100, 105, 95, 89, 100, 90, 90, 85, 80, 70, 85, 78, 65, 80, 72],
      [108, 105, 98, 105, 95, 98, 78, 85, 95, 92, 95, 81, 80, 68, 82, 62, 70, 73],
    ].map((c) => Float64Array.from(keep(c))),
    categories: { treatment: ['Treatment', 'Control'], disability: ['Mild', 'Moderate', 'Severe'] },
  };
  const CAR: Record<string, Record<string, [number, number, number, number]>> = {
    treatment: {
      Pillai: [0.88052983, 29.48116097, 2, 8],
      Wilks: [0.11947017, 29.48116097, 2, 8],
      'Hotelling-Lawley': [7.370290243, 29.48116097, 2, 8],
      Roy: [7.370290243, 29.48116097, 2, 8],
    },
    disability: {
      Pillai: [0.7649917993, 2.787401002, 4, 18],
      Wilks: [0.2650425649, 3.769662934, 4, 16],
      'Hotelling-Lawley': [2.6596598596, 4.654404754, 4, 14],
      Roy: [2.6163479517, 11.773565782, 2, 9],
    },
    'treatment × disability': {
      Pillai: [0.2335726949, 0.5950299365, 4, 18],
      Wilks: [0.7668130175, 0.5678859591, 4, 16],
      'Hotelling-Lawley': [0.3035958763, 0.5312927835, 4, 14],
      Roy: [0.3019299029, 1.3586845631, 2, 9],
    },
  };
  const input = {
    dependents: ['wratr', 'wrata'],
    factors: ['treatment', 'disability'],
    interactions: true,
  };
  it('type III: every test of every term as car computes it', async () => {
    const r = await manovaR(tf, { ...input, ssType: 'III' });
    expect(r.n).toBe(15);
    for (const t of r.tests) {
      expect(t.rows.map((x) => x.term)).toEqual(Object.keys(CAR));
      for (const x of t.rows) {
        const [value, f, df1, df2] = CAR[x.term][t.test];
        near(`${x.term} ${t.test}`, x.value, value, 1e-8);
        near(`${x.term} ${t.test} F`, x.f, f, 1e-7);
        expect([x.df1, x.df2]).toEqual([df1, df2]);
      }
    }
  }, 600_000);
  it('type I (sequential) differs on these data', async () => {
    const r = await manovaR(tf, { ...input, ssType: 'I' });
    const pillai = r.tests.find((t) => t.test === 'Pillai')!.rows;
    expect(Math.abs(pillai[1].value - CAR.disability.Pillai[0])).toBeGreaterThan(1e-3);
  }, 600_000);
});

describe('correlations and frequencies', () => {
  it.each(['pearson', 'spearman', 'kendall'] as const)(
    '%s correlations, every pair',
    async (method) => {
      const r = await correlationR(data(ref.mtcars), {
        vars: ['mpg', 'wt', 'hp', 'disp'],
        method,
        alternative: 'two.sided',
        deletion: 'pairwise',
        confidence: 0.95,
      });
      (
        ref.correlation[method] as {
          a: string;
          b: string;
          r: number;
          p: number;
          ciLow: number | null;
        }[]
      ).forEach((w, i) => {
        expect([r.pairs[i].a, r.pairs[i].b]).toEqual([w.a, w.b]);
        close(r.pairs[i].r, w.r, `${w.a}-${w.b} r`);
        close(r.pairs[i].p, w.p, `${w.a}-${w.b} p`);
        if (w.ciLow !== null) close(r.pairs[i].ciLow, w.ciLow, 'CI');
      });
    },
    600_000,
  );
  it('contingency tables: 2 × 2 and 2 × 3', async () => {
    const r = await contingencyR(data(ref.mtcars), {
      rows: 'am',
      columns: 'vs',
      counts: '',
      confidence: 0.95,
    });
    const w = ref.contingency22;
    expect(r.rowLevels).toEqual(['automatic', 'manual']);
    close(r.chisq.stat, w.chisq.stat, 'χ²');
    close(r.yates!.stat, w.yates.stat, 'Yates');
    close(r.fisher!.p, w.fisher.p, 'Fisher p');
    close(r.likelihoodRatio.stat, w.g2, 'G²');
    close(r.cramerV, w.cramerV, 'Cramér’s V');
    close(r.oddsRatio!.est, w.oddsRatio, 'odds ratio');
    const r3 = await contingencyR(data(ref.mtcars), {
      rows: 'am',
      columns: 'cyl',
      counts: '',
      confidence: 0.95,
    });
    close(r3.chisq.stat, ref.contingency23.chisq.stat, 'χ² 2×3');
    close(r3.fisher!.p, ref.contingency23.fisher.p, 'Fisher 2×3');
    close(r3.cramerV, ref.contingency23.cramerV, 'V 2×3');
    expect(r3.yates).toBeNull();
    expect(r3.oddsRatio).toBeNull();
  }, 600_000);
  it('contingency table card: value labels of a numeric column name its categories', async () => {
    const { contingencyAnalysis } = await import('../analyses/tests');
    const { setVariableInfo } = await import('../data/columns');
    const { DEFAULT_SETTINGS } = await import('../model/project');
    // cyl as the numbers 4, 6, 8 (the fixture codes it as a text column).
    const base = data(ref.mtcars);
    const k = base.names.indexOf('cyl');
    const cyl = base.cols[k].map((code) => Number(base.categories!.cyl[code - 1]));
    const { cyl: _c, ...categories } = base.categories!;
    const d: Dataset = { ...base, cols: base.cols.map((c, j) => (j === k ? cyl : c)), categories };
    const info = setVariableInfo(
      { fileName: 'mtcars', rows: d.cols[0].length, missingCells: 0, excluded: [] },
      'cyl',
      {
        labels: [
          { value: 4, label: 'four' },
          { value: 8, label: 'eight' },
        ],
      },
    );
    const ctx = { data: d, info, settings: DEFAULT_SETTINGS, pls: null, projectName: '' };
    const o = { rows: 'am', columns: 'cyl', counts: '', effectSizes: false };
    const r = await contingencyAnalysis.run(o, ctx, () => {});
    // Labelled values by their labels, an unlabelled one by its number; the statistics as before.
    expect(r.colLevels).toEqual(['four', '6', 'eight']);
    close(r.chisq.stat, ref.contingency23.chisq.stat, 'χ² 2×3 with value labels');
    const script = await contingencyAnalysis.script!(o, ctx);
    expect(script).toContain('"four"');
  }, 600_000);
  it('split by group: the t-test card per group equals the test on each group’s cases', async () => {
    const { analysisType } = await import('../analyses/registry');
    const { subsetRows, splitGroups } = await import('../analyses/split');
    const { DEFAULT_SETTINGS } = await import('../model/project');
    const d = data(ref.mtcars);
    const ctx = { data: d, info: null, settings: DEFAULT_SETTINGS, pls: null, projectName: '' };
    const card = analysisType('ttest')!;
    const o = { ...T, type: 'independent', vars: ['mpg'], group: 'vs', splitBy: 'am' };
    expect(card.blocked(o, ctx)).toBeNull();
    const r = await card.run(o, ctx, () => {});
    const groups = r.__split.groups;
    expect(groups.map((g: { label: string }) => g.label)).toEqual(['automatic', 'manual']);
    for (const [k, part] of splitGroups(d, null, 'am').entries()) {
      const direct = await ttestR(subsetRows(d, part.rows), {
        ...T,
        type: 'independent',
        vars: ['mpg'],
        group: 'vs',
      });
      expect(groups[k].n).toBe(part.rows.length);
      close(
        groups[k].result.rows[0].student.stat,
        direct.rows[0].student!.stat!,
        `t (${part.label})`,
      );
      close(groups[k].result.rows[0].student.p, direct.rows[0].student!.p!, `p (${part.label})`);
    }
  }, 600_000);
  it('binomial and multinomial tests', async () => {
    const b = await freqTestR(data(ref.mtcars), {
      type: 'binomial',
      variable: 'am',
      testValue: 0.5,
      proportions: [],
      alternative: 'two.sided',
      confidence: 0.95,
    });
    expect(b.levels).toEqual(['automatic', 'manual']);
    (ref.binomial as { p: number; ciLow: number }[]).forEach((w, i) => {
      close(b.binomial![i].p, w.p, 'binomial p');
      close(b.binomial![i].ciLow, w.ciLow, 'Clopper-Pearson');
    });
    const m = await freqTestR(data(ref.mtcars), {
      type: 'multinomial',
      variable: 'cyl',
      testValue: 0.5,
      proportions: [],
      alternative: 'two.sided',
      confidence: 0.95,
    });
    close(m.multinomial!.stat, ref.multinomial.equal.stat, 'χ² equal');
    close(m.multinomial!.p, ref.multinomial.equal.p, 'p equal');
    const g = await freqTestR(data(ref.mtcars), {
      type: 'multinomial',
      variable: 'cyl',
      testValue: 0.5,
      proportions: [1, 1, 2],
      alternative: 'two.sided',
      confidence: 0.95,
    });
    close(g.multinomial!.stat, ref.multinomial.given.stat, 'χ² given');
  }, 600_000);
});

describe('post hoc tests and reliability', () => {
  it('pairwise rank tests after Kruskal-Wallis and paired t-tests after repeated measures, Holm-adjusted', async () => {
    const a = await anovaR(data(ref.toothgrowth), {
      dependent: 'len',
      factors: ['dose'],
      covariates: [],
      ssType: 'III',
      interactions: true,
      confidence: 0.95,
    });
    expect(a.pairwiseRank!.map((x) => x.comparison)).toEqual(['1 - 0.5', '2 - 0.5', '2 - 1']);
    (ref.pairwiseRank as number[]).forEach((p, i) => close(a.pairwiseRank![i].pHolm, p, 'Holm p'));
    const r = await rmAnovaR(data(ref.co2), {
      levels: ['c95', 'c175', 'c250', 'c350'],
      factorName: 'conc',
      between: '',
    });
    (ref.rmPosthoc.p as number[]).forEach((p, i) => {
      close(r.posthoc![i].p, p, 'paired p');
      close(r.posthoc![i].pHolm, ref.rmPosthoc.pHolm[i], 'Holm p');
    });
  }, 600_000);
  it('scale reliability: alpha, omega total, glb, item statistics', async () => {
    const r = await reliabilityR(data(ref.bfi), {
      type: 'scale',
      vars: ['A2', 'A3', 'A4', 'A5'],
      confidence: 0.95,
    });
    close(r.alpha, ref.scale.alpha, 'alpha');
    close(r.omegaTotal, ref.scale.omega, 'omega');
    close(r.glb, ref.scale.glb, 'glb');
    (ref.scale.alphaDrop as number[]).forEach((x, i) => {
      close(r.items![i].alphaIfDropped, x, 'alpha if dropped');
      close(r.items![i].itemRest, ref.scale.itemRest[i], 'item-rest');
    });
    expect(r.warnings).toEqual([]);
  }, 600_000);
  // (slow: one glb per posterior draw, ~20 s in desktop R and minutes in webR; run with WEBR_SLOW)
  slowIt(
    'scale reliability, Bayesian with the glb: strel(asrm) with seed 1 equals desktop Bayesrel',
    async () => {
      const want = JSON.parse(
        readFileSync(
          join(__dirname, '..', 'engine', '__fixtures__', 'bayesrel', 'asrm.json'),
          'utf8',
        ),
      );
      const raw = await rCall<{ names: string[]; cols: number[][] }>(
        'ps_dataset',
        { package: 'Bayesrel', name: 'asrm', na: [] },
        'Bayesrel',
      );
      const asrm: Dataset = { names: raw.names, cols: raw.cols.map((c) => Float64Array.from(c)) };
      const r = await reliabilityR(asrm, {
        type: 'scale',
        vars: raw.names,
        confidence: 0.95,
        bayes: true,
        bayesGlb: true,
        iterations: 1000,
        seed: 1,
      });
      const b = r.bayes!;
      expect(b.estimates.map((x) => x.estimate)).toEqual(['alpha', 'lambda2', 'glb', 'omega']);
      // Same seed, same draws: exact in desktop R; 1e-6 for webR's floating point. The glb of each draw is an
      // optimisation (Bayesrel 0.8.0 calls psych::glb.fa, a minimum-residual factor analysis by optim, psych 2.6.9),
      // whose results WebAssembly's floating point moves by a few 1e-6 (the lower credible limit by 3.5e-6): 1e-5.
      for (const x of b.estimates) {
        const w = want.withGlb[x.estimate],
          tol = x.estimate === 'glb' ? 1e-5 : 1e-6;
        near(`${x.estimate} posterior mean`, x.mean, w.mean, tol);
        near(`${x.estimate} credible interval lower`, x.low, w.low, tol);
        near(`${x.estimate} credible interval upper`, x.high, w.high, tol);
      }
      // Validated in R: too few iterations and fewer than three items are refused.
      await expect(
        reliabilityR(asrm, {
          type: 'scale',
          vars: raw.names,
          confidence: 0.95,
          bayes: true,
          iterations: 10,
          seed: 1,
        }),
      ).rejects.toThrow(/between 100 and 20000/);
      await expect(
        reliabilityR(asrm, {
          type: 'scale',
          vars: raw.names.slice(0, 2),
          confidence: 0.95,
          bayes: true,
          seed: 1,
        }),
      ).rejects.toThrow(/at least three items/);
    },
    1_800_000,
  );
  it('intraclass correlations, Cohen’s kappa and Bland–Altman', async () => {
    const i = await reliabilityR(data(ref.shroutFleiss), {
      type: 'icc',
      vars: ['j1', 'j2', 'j3', 'j4'],
      confidence: 0.95,
    });
    (ref.icc.icc as number[]).forEach((x, k) => {
      close(i.icc![k].icc, x, 'ICC');
      close(i.icc![k].ciLow, ref.icc.lower[k], 'ICC lower');
    });
    const k = await reliabilityR(data(ref.raters), {
      type: 'kappa',
      vars: ['a', 'b'],
      confidence: 0.95,
    });
    close(k.kappa!.est, ref.kappa.kappa, 'kappa');
    close(k.weighted!.est, ref.kappa.weighted, 'weighted kappa');
    close(k.kappa!.ciLow, ref.kappa.lower, 'kappa lower');
    const b = await reliabilityR(data(ref.co2), {
      type: 'blandaltman',
      vars: ['c250', 'c350'],
      confidence: 0.95,
    });
    close(b.bias, ref.blandAltman.bias, 'bias');
    close(b.lower, ref.blandAltman.lower, 'lower limit');
    close(b.upper, ref.blandAltman.upper, 'upper limit');
    close(b.biasCiLow, ref.blandAltman.ciLow, 'bias CI');
    expect(b.points!.diff).toHaveLength(12);
  }, 600_000);
  // Bland & Altman (1986), Lancet i: 307-310, Table 1: peak expiratory flow (l/min) of 17 subjects, first
  // reading on the large Wright meter and on the mini Wright meter. The paper: mean difference −2.1, s 38.8,
  // limits at 2 SD −79.7 and 75.5; t = 2.12 on 16 df; the bias's interval −22.0 to 17.8, the limits' (SE 16.3)
  // −114.3 to −45.1 and 40.9 to 110.1. The paper works from the rounded −2.1 and 38.8, so its limits and
  // their intervals sit up to .17 from the unrounded values: the check allows .2 there.
  // Wikipedia, “Cohen’s kappa” (retrieved 2026-12-21): three 2 × 2 tables worked by hand (rows reader A, columns
  // reader B, Yes then No): κ .4, .1304 and .2593.
  it('Cohen’s kappa of the documented 2 × 2 examples', async () => {
    const raters = (yy: number, yn: number, ny: number, nn: number) => {
      const a: number[] = [];
      const b: number[] = [];
      const add = (k: number, x: number, y: number) => {
        for (let i = 0; i < k; i++) {
          a.push(x);
          b.push(y);
        }
      };
      add(yy, 1, 1);
      add(yn, 1, 0);
      add(ny, 0, 1);
      add(nn, 0, 0);
      return data({ names: ['a', 'b'], cols: [a, b], categories: {} });
    };
    const kappa = async (d: Dataset) =>
      (await reliabilityR(d, { type: 'kappa', vars: ['a', 'b'], confidence: 0.95 })).kappa!.est;
    near('simple example', await kappa(raters(20, 5, 10, 15)), 0.4, 1e-9);
    near('same percentages, table 1', await kappa(raters(45, 15, 25, 15)), 0.1304, 0.00005);
    near('same percentages, table 2', await kappa(raters(25, 35, 5, 35)), 0.2593, 0.00005);
  }, 600_000);

  // Wikipedia, “Fleiss’ kappa”, worked example (retrieved 2026-12-21): 10 subjects, 14 raters each, 5 categories,
  // given as counts per subject; κ = .210 (P̄ .378, P̄e .213). Fleiss’ κ does not depend on which rater gave
  // which rating, so the counts are spread over 14 rater columns in order.
  it('Fleiss’ kappa of the documented worked example', async () => {
    const counts = [
      [0, 0, 0, 0, 14],
      [0, 2, 6, 4, 2],
      [0, 0, 3, 5, 6],
      [0, 3, 9, 2, 0],
      [2, 2, 8, 1, 1],
      [7, 7, 0, 0, 0],
      [3, 2, 6, 3, 0],
      [2, 5, 3, 2, 2],
      [6, 5, 2, 1, 0],
      [0, 2, 2, 3, 7],
    ];
    const names = Array.from({ length: 14 }, (_, r) => `r${r + 1}`);
    const cols = names.map(() => [] as number[]);
    for (const row of counts) {
      const ratings = row.flatMap((k, cat) => Array.from({ length: k }, () => cat + 1));
      ratings.forEach((v, r) => cols[r].push(v));
    }
    const f = await reliabilityR(data({ names, cols, categories: {} }), {
      type: 'fleiss',
      vars: names,
      confidence: 0.95,
    });
    near('Fleiss’ κ', f.fleiss!.kappa, 0.21, 0.0005);
  }, 600_000);

  it('Bland–Altman limits at 2 SD and their intervals, as Bland & Altman (1986)', async () => {
    const wright = [
      494, 395, 516, 434, 476, 557, 413, 442, 650, 433, 417, 656, 267, 478, 178, 423, 427,
    ];
    const mini = [
      512, 430, 520, 428, 500, 600, 364, 380, 658, 445, 432, 626, 260, 477, 259, 350, 451,
    ];
    const pefr = data({ names: ['wright', 'mini'], cols: [wright, mini], categories: {} });
    const b = await reliabilityR(pefr, {
      type: 'blandaltman',
      vars: ['wright', 'mini'],
      confidence: 0.95,
      limitMultiplier: 2,
    });
    expect(b.limitMultiplier).toBe(2);
    near('mean difference', b.bias!, -2.1, 0.05);
    near('s', b.sd!, 38.8, 0.05);
    near('bias CI low', b.biasCiLow!, -22.0, 0.06);
    near('bias CI high', b.biasCiHigh!, 17.8, 0.06);
    near('lower limit', b.lower!, -79.7, 0.2);
    near('upper limit', b.upper!, 75.5, 0.2);
    near('lower limit CI low', b.lowerCi![0], -114.3, 0.2);
    near('lower limit CI high', b.lowerCi![1], -45.1, 0.2);
    near('upper limit CI low', b.upperCi![0], 40.9, 0.2);
    near('upper limit CI high', b.upperCi![1], 110.1, 0.2);
    // Exactly: mean ± 2 s, and the limits' standard error √(3s²/n) = 16.3.
    close(b.lower, b.bias! - 2 * b.sd!, 'lower = mean − 2 s');
    near('limit SE', (b.lowerCi![1] - b.lowerCi![0]) / 2 / 2.119905, 16.3, 0.05);
    // The default: 1.96 SD (Bland & Altman 1999).
    const d = await reliabilityR(pefr, {
      type: 'blandaltman',
      vars: ['wright', 'mini'],
      confidence: 0.95,
    });
    close(d.upper, d.bias! + 1.96 * d.sd!, 'upper = mean + 1.96 s');
    expect(d.limitMultiplier).toBe(1.96);
  }, 600_000);
});
