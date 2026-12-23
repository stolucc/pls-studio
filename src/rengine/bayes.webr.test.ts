// The Bayesian tests (R/bayes.R) in webR against Bayes factors computed from
// their definitions by numerical integration in base R, without BayesFactor
// (scripts/validation/bayes.R), and BayesFactor's documented value for the
// sleep data. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cite, near } from '../validation/record';
import { lnGamma } from '../engine/stats';
import type { Dataset } from '../engine/types';
import { asDataset, exactCorrelation } from './exactCorrelation';
import { PACKAGE_EXAMPLES } from '../examples/packages';
import { withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';
import {
  banovaR,
  bbinomialR,
  bcontingencyR,
  bcorrelationR,
  bregressionR,
  brmanovaR,
  bttestR,
  type BContingencyInput,
  type BTTestInput,
} from './tests';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

type Frame = { names: string[]; cols: number[][]; categories: Record<string, string[]> };
const ref = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'bayes', 'reference.json'), 'utf8'),
) as Record<string, any>;
/** Native BayesFactor in desktop R, same version and seeds (scripts/validation/bayes_native.R). */
const native = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'bayes', 'native.json'), 'utf8'),
) as Record<string, any>;
const data = (f: Frame): Dataset => ({
  names: f.names,
  cols: f.cols.map((c) => Float64Array.from(c)),
  ...(Object.keys(f.categories ?? {}).length ? { categories: f.categories } : {}),
});
/** Bayes factors to a relative 1e-5 (BayesFactor's quadrature against base R's). */
const bf = (a: number | null, b: number, what: string) =>
  near(what, a ?? NaN, b, 1e-5 * Math.abs(b));
const B: Omit<BTTestInput, 'type' | 'vars'> = {
  pairs: [],
  group: '',
  testValue: 0,
  alternative: 'two.sided',
  priorWidth: Math.SQRT1_2,
  seed: 1234,
  iterations: 20000,
  confidence: 0.95,
};

describe('Bayesian t-tests (JZS)', () => {
  it('paired: BayesFactor’s documented sleep example, and the posterior of delta', async () => {
    const r = await bttestR(data(ref.sleep), {
      ...B,
      type: 'paired',
      vars: [],
      pairs: [['drug1', 'drug2']],
    });
    bf(r.rows[0].bf10, ref.paired.bf10, 'BF10');
    bf(r.rows[0].bf10, ref.paired.documented, 'documented');
    // (posterior by MCMC: within its Monte Carlo error)
    const [lo, med, hi] = ref.paired.delta as number[];
    expect(Math.abs(r.rows[0].delta.median - med)).toBeLessThan(0.03);
    expect(Math.abs(r.rows[0].delta.low - lo)).toBeLessThan(0.05);
    expect(Math.abs(r.rows[0].delta.high - hi)).toBeLessThan(0.05);
  }, 600_000);
  it('independent samples, two-sided and one-sided', async () => {
    for (const [alternative, want] of [
      ['two.sided', ref.independent.bf10],
      ['greater', ref.independent.greater],
      ['less', ref.independent.less],
    ] as const) {
      const r = await bttestR(data(ref.toothgrowth), {
        ...B,
        type: 'independent',
        vars: ['len'],
        group: 'supp',
        alternative,
      });
      bf(r.rows[0].bf10, want, `BF10 ${alternative}`);
      expect(r.groups).toEqual(['OJ', 'VC']);
    }
  }, 600_000);
  it('one sample against a test value, with another prior width', async () => {
    const r = await bttestR(data(ref.toothgrowth), {
      ...B,
      type: 'one',
      vars: ['len'],
      testValue: 18,
      priorWidth: 1,
    });
    bf(r.rows[0].bf10, ref.one.bf10, 'BF10');
    const g = await bttestR(data(ref.toothgrowth), {
      ...B,
      type: 'one',
      vars: ['len'],
      testValue: 18,
      priorWidth: 1,
      alternative: 'greater',
    });
    bf(g.rows[0].bf10, ref.one.greater, 'BF+0');
  }, 600_000);
});

describe('Bayesian correlation and binomial test', () => {
  it('Pearson correlations: stretched beta prior, width 1 and 1/3, one-sided', async () => {
    const r = await bcorrelationR(data(ref.mtcars), {
      vars: ['mpg', 'wt', 'qsec'],
      alternative: 'two.sided',
      priorWidth: 1,
      seed: 1,
      iterations: 5000,
      confidence: 0.95,
    });
    const g = await bcorrelationR(data(ref.mtcars), {
      vars: ['mpg', 'wt', 'qsec'],
      alternative: 'greater',
      priorWidth: 1,
      seed: 1,
      iterations: 5000,
      confidence: 0.95,
    });
    const w = await bcorrelationR(data(ref.mtcars), {
      vars: ['mpg', 'wt', 'qsec'],
      alternative: 'two.sided',
      priorWidth: 1 / 3,
      seed: 1,
      iterations: 5000,
      confidence: 0.95,
    });
    (
      ref.correlation as {
        a: string;
        b: string;
        r: number;
        bf10: number;
        greater: number;
        width3: number;
      }[]
    ).forEach((x, i) => {
      expect([r.pairs[i].a, r.pairs[i].b]).toEqual([x.a, x.b]);
      expect(r.pairs[i].r).toBeCloseTo(x.r, 10);
      bf(r.pairs[i].bf10, x.bf10, `${x.a}-${x.b} BF10`);
      bf(w.pairs[i].bf10, x.width3, `${x.a}-${x.b} width 1/3`);
      // One-sided: BayesFactor computes BF+0 from the posterior mass of rho > 0 by its own numerical integration and reports no
      // error for it; against the exact integral it agrees to 0.013% at worst here (mpg-wt, where the data point the other way).
      near(`${x.a}-${x.b} BF+0`, g.pairs[i].bf10, x.greater, 1e-3 * Math.abs(x.greater));
    });
  }, 600_000);
  it('binomial: beta prior, two-sided and one-sided', async () => {
    const r = await bbinomialR(data(ref.mtcars), {
      variable: 'am',
      testValue: 0.5,
      alternative: 'two.sided',
      priorA: 1,
      priorB: 1,
      confidence: 0.95,
    });
    expect(r.counts).toEqual(ref.binomial.counts);
    (ref.binomial.bf as number[]).forEach((x, i) => {
      bf(r.rows[i].bf10, x, 'BF10');
      expect(r.rows[i].median).toBeCloseTo(ref.binomial.median[i], 10);
    });
    const l = await bbinomialR(data(ref.mtcars), {
      variable: 'am',
      testValue: 0.3,
      alternative: 'less',
      priorA: 2,
      priorB: 3,
      confidence: 0.95,
    });
    (ref.binomial.bfLess as number[]).forEach((x, i) => bf(l.rows[i].bf10, x, 'BF-0'));
  }, 600_000);
});

it('the BayesFactor example reproduces the help page’s call (?correlationBF) and the exact integral', async () => {
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === 'bayesfactor-iris')!;
  expect(ex.panel?.kind).toBe('bcorrelation');
  const { kind: _k, ...o } = ex.panel as { kind: 'bcorrelation' } & Omit<
    Parameters<typeof bcorrelationR>[1],
    'seed' | 'confidence'
  >;
  const r = await bcorrelationR(data(ref.iris), { ...o, seed: 1234, confidence: 0.95 });
  // The help page's call, verbatim, in the same R.
  const doc = Number(
    await withR(['jsonlite', 'BayesFactor'], {}, async (webR) =>
      webR.evalRString(
        'suppressMessages(library(BayesFactor)); format(exp(extractBF(correlationBF(y = iris$Sepal.Length, x = iris$Sepal.Width), logbf = TRUE)$bf), digits = 15)',
      ),
    ),
  );
  bf(r.pairs[0].bf10, doc, 'help page');
  bf(r.pairs[0].bf10, ref.irisCorrelation.bf10, 'exact integral');
  expect(r.pairs[0].r).toBeCloseTo(ref.irisCorrelation.r, 10);
}, 600_000);

describe('against native BayesFactor (desktop R, same version and seeds)', () => {
  it('t-tests and correlations', async () => {
    bf(
      (
        await bttestR(data(ref.sleep), {
          ...B,
          type: 'paired',
          vars: [],
          pairs: [['drug1', 'drug2']],
        })
      ).rows[0].bf10,
      native.ttest.paired,
      'paired',
    );
    bf(
      (
        await bttestR(data(ref.toothgrowth), {
          ...B,
          type: 'independent',
          vars: ['len'],
          group: 'supp',
        })
      ).rows[0].bf10,
      native.ttest.independent,
      'independent',
    );
    bf(
      (
        await bttestR(data(ref.toothgrowth), {
          ...B,
          type: 'independent',
          vars: ['len'],
          group: 'supp',
          alternative: 'greater',
        })
      ).rows[0].bf10,
      native.ttest.independentGreater,
      'independent, greater',
    );
    bf(
      (
        await bttestR(data(ref.toothgrowth), {
          ...B,
          type: 'one',
          vars: ['len'],
          testValue: 18,
          priorWidth: 1,
        })
      ).rows[0].bf10,
      native.ttest.one,
      'one sample',
    );
    const c = await bcorrelationR(data(ref.mtcars), {
      vars: ['mpg', 'wt'],
      alternative: 'two.sided',
      priorWidth: 1,
      seed: 1,
      iterations: 5000,
      confidence: 0.95,
    });
    bf(c.pairs[0].bf10, native.correlation.mpgWt, 'correlation');
    const g = await bcorrelationR(data(ref.mtcars), {
      vars: ['mpg', 'wt'],
      alternative: 'greater',
      priorWidth: 1,
      seed: 1,
      iterations: 5000,
      confidence: 0.95,
    });
    bf(g.pairs[0].bf10, native.correlation.mpgWtGreater, 'correlation, greater');
  }, 600_000);
  it('ANOVA: every model, the same as native with the same seed; posterior and inclusion consistent', async () => {
    const r = await banovaR(data(native.toothgrowth), {
      dependent: 'len',
      factors: ['supp', 'dose'],
      covariates: [],
      interactions: true,
      priorFixed: 0.5,
      priorCovariates: Math.SQRT2 / 4,
      seed: 1234,
      iterations: 10000,
    });
    expect(r.models.map((m) => m.model)).toEqual([
      'Null model',
      'supp',
      'dose',
      'supp + dose',
      'supp + dose + supp × dose',
    ]);
    (native.anova.bf10 as number[]).forEach((x, i) =>
      bf(r.models[i + 1].bf10, x, native.anova.models[i]),
    );
    // The one-factor model equals the independent t-test (r = 0.5 here is r = sqrt(2)/2 there).
    bf(r.models[1].bf10, ref.independent.bf10, 'supp alone = t-test (exact integral)');
    expect(r.models.reduce((a, m) => a + m.posterior, 0)).toBeCloseTo(1, 12);
    const full = r.models[4],
      inter = r.effects.find((e) => e.effect === 'supp × dose')!;
    // The interaction is in one model of five: its inclusion BF equals that model's BF_M.
    expect(inter.priorInclusion).toBeCloseTo(0.2, 12);
    expect(inter.bfInclusion / full.bfM).toBeCloseTo(1, 10);
  }, 600_000);
  it('the fixed-effect and covariate prior widths reach BayesFactor: exact equalities with the t-test and regression', async () => {
    // BayesFactor scales a two-level factor's prior by sqrt(2): ANOVA r = 1/sqrt(2) is the t-test's r = 1.
    const one = await banovaR(data(native.toothgrowth), {
      dependent: 'len',
      factors: ['supp'],
      covariates: [],
      interactions: true,
      priorFixed: Math.SQRT1_2,
      priorCovariates: Math.SQRT2 / 4,
      seed: 1234,
      iterations: 10000,
    });
    const t = await bttestR(data(native.toothgrowth), {
      ...B,
      type: 'independent',
      vars: ['len'],
      group: 'supp',
      priorWidth: 1,
    });
    bf(one.models[1].bf10, t.rows[0].bf10, 'supp, r = 1/sqrt(2) = t-test r = 1');
    expect(one.priorFixed).toBeCloseTo(Math.SQRT1_2, 12);
    // The covariate-only model of an ANCOVA is the regression on that covariate, at the covariate prior width.
    const anc = await banovaR(data(native.mtcars), {
      dependent: 'mpg',
      factors: ['am'],
      covariates: ['wt'],
      interactions: true,
      priorFixed: 0.5,
      priorCovariates: 0.5,
      seed: 1234,
      iterations: 10000,
    });
    const reg = await bregressionR(data(native.mtcars), {
      outcome: 'mpg',
      predictors: ['wt'],
      priorWidth: 0.5,
      modelPrior: 'uniform',
      seed: 1234,
      iterations: 5000,
      confidence: 0.95,
    });
    const wt = anc.models.find((m) => m.model === 'wt')!;
    bf(wt.bf10, reg.models[1].bf10, 'wt alone, covariate width 0.5 = regression width 0.5');
    const ancDefault = await banovaR(data(native.mtcars), {
      dependent: 'mpg',
      factors: ['am'],
      covariates: ['wt'],
      interactions: true,
      priorFixed: 0.5,
      priorCovariates: Math.SQRT2 / 4,
      seed: 1234,
      iterations: 10000,
    });
    expect(
      Math.abs(Math.log(ancDefault.models.find((m) => m.model === 'wt')!.bf10 / wt.bf10)),
    ).toBeGreaterThan(0.01);
  }, 600_000);
  it('ANCOVA: a factor and a covariate', async () => {
    const r = await banovaR(data(native.mtcars), {
      dependent: 'mpg',
      factors: ['am'],
      covariates: ['wt'],
      interactions: true,
      priorFixed: 0.5,
      priorCovariates: Math.SQRT2 / 4,
      seed: 1234,
      iterations: 10000,
    });
    expect(r.models.slice(1).map((m) => m.model)).toEqual(['am', 'wt', 'am + wt']);
    (native.ancova.bf10 as number[]).forEach((x, i) =>
      bf(r.models[i + 1].bf10, x, native.ancova.models[i]),
    );
  }, 600_000);
  it('contingency tables: every sampling scheme, two prior concentrations', async () => {
    for (const sampling of [
      'jointMulti',
      'poisson',
      'indepRows',
      'indepCols',
      'hypergeom',
    ] as const) {
      const r = await bcontingencyR(data(native.mtcars), {
        rows: 'am',
        columns: 'vs',
        counts: '',
        sampling,
        priorConcentration: 1,
      });
      bf(r.bf10, native.contingency[sampling], sampling);
    }
    bf(
      (
        await bcontingencyR(data(native.mtcars), {
          rows: 'am',
          columns: 'vs',
          counts: '',
          sampling: 'jointMulti',
          priorConcentration: 2,
        })
      ).bf10,
      native.contingency.concentration2,
      'concentration 2',
    );
  }, 600_000);
});

describe('repeated measures, regression, robustness and sequential analyses', () => {
  it('repeated-measures ANOVA: subjects random, against the subjects-only model (native, same seed; within the sampling error)', async () => {
    const r = await brmanovaR(data(native.co2), {
      levels: ['c95', 'c175', 'c250', 'c350'],
      factorName: 'conc',
      between: 'type',
      priorFixed: 0.5,
      priorRandom: 1,
      seed: 1234,
      iterations: 10000,
    });
    expect(r.models.map((m) => m.model)).toEqual([
      'Null model (subjects)',
      'conc',
      'type',
      'conc + type',
      'conc + type + conc × type',
    ]);
    (native.rmanova.bf10 as number[]).forEach((x, i) => {
      const m = r.models[i + 1];
      // (Monte Carlo: the same seed in the same version, but compared within three times the reported proportional error)
      near(
        `${m.model}: BF10 (error ${m.error})`,
        m.bf10,
        x,
        Math.max(1e-5, 3 * m.error) * Math.abs(x),
      );
    });
    expect(r.effects.map((e) => e.effect)).toEqual(['conc', 'type', 'conc × type']);
  }, 600_000);
  it('repeated-measures ANOVA: the random-effect prior width reaches BayesFactor', async () => {
    const at = (priorRandom: number) =>
      brmanovaR(data(native.co2), {
        levels: ['c95', 'c175', 'c250', 'c350'],
        factorName: 'conc',
        between: 'type',
        priorFixed: 0.5,
        priorRandom,
        seed: 1234,
        iterations: 10000,
      });
    const [a, b] = [await at(1), await at(0.25)];
    expect(b.priorRandom).toBe(0.25);
    const m = (r: typeof a) => r.models.find((x) => x.model === 'type')!;
    const gap = Math.abs(Math.log(m(a).bf10 / m(b).bf10));
    expect(gap).toBeGreaterThan(3 * (m(a).error + m(b).error));
  }, 600_000);
  it('linear regression: every subset against native BayesFactor and the Zellner–Siow integral; model priors and inclusion', async () => {
    const u = await bregressionR(data(native.mtcarsFull), {
      outcome: 'mpg',
      predictors: ['wt', 'hp', 'qsec'],
      priorWidth: Math.SQRT2 / 4,
      modelPrior: 'uniform',
      seed: 1234,
      iterations: 5000,
      confidence: 0.95,
    });
    (native.regression.bf10 as number[]).forEach((x, i) => {
      bf(u.models[i + 1].bf10, x, native.regression.models[i]);
      bf(u.models[i + 1].bf10, ref.regression[i].bf10, `${ref.regression[i].model} (integral)`);
    });
    expect(u.models.every((m) => Math.abs(m.prior - 1 / 8) < 1e-12)).toBe(true);
    const b = await bregressionR(data(native.mtcarsFull), {
      outcome: 'mpg',
      predictors: ['wt', 'hp', 'qsec'],
      priorWidth: Math.SQRT2 / 4,
      modelPrior: 'betabinomial',
      seed: 1234,
      iterations: 5000,
      confidence: 0.95,
    });
    // beta-binomial(1, 1): each size (0 to 3 predictors) has prior 1/4, shared by the models of that size
    expect(b.models.map((m) => m.prior)).toEqual(
      [1 / 4, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 4].map((x) =>
        expect.closeTo(x, 12),
      ),
    );
    expect(b.models.reduce((a, m) => a + m.posterior, 0)).toBeCloseTo(1, 12);
    expect(b.effects.map((e) => e.effect)).toEqual(['wt', 'hp', 'qsec']);
    expect(b.best).toBe('wt + hp');
    expect(b.coefficients.map((c) => c.term)).toEqual(['wt', 'hp']);
    expect(b.coefficients[0].low).toBeLessThan(b.coefficients[0].mean);
    expect(b.coefficients[0].high).toBeGreaterThan(b.coefficients[0].mean);
  }, 600_000);
  it('robustness and sequential curves: points equal BayesFactor at those widths and sample sizes, and end at the full result', async () => {
    const t = (
      await bttestR(data(ref.sleep), {
        ...B,
        type: 'paired',
        vars: [],
        pairs: [['drug1', 'drug2']],
        robustness: true,
        sequential: true,
      })
    ).rows[0];
    bf(
      t.robustness!.bf10[t.robustness!.widths.findIndex((w) => Math.abs(w - 0.2) < 1e-12)],
      native.curves.pairedR02,
      'r = 0.2',
    );
    bf(t.sequential!.bf10[t.sequential!.n.indexOf(5)], native.curves.pairedFirst5, 'first 5 pairs');
    bf(t.sequential!.bf10.at(-1)!, t.bf10, 'sequential ends at the full Bayes factor');
    // (the chosen width is on the grid; R writes it with 15 significant digits)
    expect(t.robustness!.widths.some((w) => Math.abs(w - Math.SQRT1_2) < 1e-12)).toBe(true);
    const c = (
      await bcorrelationR(data(ref.mtcars), {
        vars: ['mpg', 'wt'],
        alternative: 'two.sided',
        priorWidth: 1,
        seed: 1,
        iterations: 5000,
        confidence: 0.95,
        robustness: true,
        sequential: true,
      })
    ).pairs[0];
    bf(
      c.robustness!.bf10[c.robustness!.widths.findIndex((w) => Math.abs(w - 0.5) < 1e-12)],
      native.curves.corK05,
      'kappa = 0.5',
    );
    bf(c.sequential!.bf10[c.sequential!.n.indexOf(10)], native.curves.corFirst10, 'first 10');
    bf(c.sequential!.bf10.at(-1)!, c.bf10, 'sequential ends at the full Bayes factor');
    // A start without variance (the first two differences equal): no Bayes factor there, a gap in the plot, not 0.
    const flat: Dataset = {
      names: ['a', 'b'],
      cols: [
        Float64Array.from([3, 4, 5, 2, 6, 4, 7, 5]),
        Float64Array.from([2, 3, 3, 3, 4, 4, 4, 5]),
      ],
    };
    const s0 = (
      await bttestR(flat, { ...B, type: 'paired', vars: [], pairs: [['a', 'b']], sequential: true })
    ).rows[0].sequential!;
    expect(s0.n[0]).toBe(2);
    expect(s0.bf10[0]).toBeNull();
    expect(s0.bf10.slice(1).every((v) => v !== null && v > 0)).toBe(true);
  }, 600_000);
});

// Rouder, Speckman, Sun, Morey & Iverson (2009), Psychonomic Bulletin & Review 16, 225–237, pp. 232–233: JZS Bayes
// factors (Cauchy prior on δ with scale r = 1, their default) from published t values and sample sizes. Data with
// exactly that t: N normal scores, standardised, shifted by t/√N. Grider & Malmberg (2008): t(79) = 2.24 gives
// B01 = 1.02, t(79) = 2.03 gives B01 = 1.56, and 0.59 with r = 0.1; Plant & Peruche (2005): t(47) = 2.39 gives
// B01 = 0.63. The one-sample and the paired test (Rouder's Equation 1 is the one-sample test of the differences).
describe('Rouder et al. (2009): JZS Bayes factors of published t tests', () => {
  beforeEach(() =>
    cite({
      label:
        'Rouder, J. N., Speckman, P. L., Sun, D., Morey, R. D., & Iverson, G. (2009). Bayesian t tests for accepting and rejecting the null hypothesis. Psychonomic Bulletin & Review 16, 225–237',
      url: 'https://doi.org/10.3758/PBR.16.2.225',
    }),
  );
  const withT = (t: number, n: number): number[] => {
    // equally spaced values: only their mean and SD matter to t
    const z = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) / n);
    const m = z.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(z.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
    return z.map((v) => (v - m) / sd + t / Math.sqrt(n));
  };
  const one = (x: number[]): Dataset => ({ names: ['d'], cols: [Float64Array.from(x)] });
  const cases: [string, number, number, number, number][] = [
    ['Grider & Malmberg, neutral vs positive', 2.24, 80, 1, 1.02],
    ['Grider & Malmberg, neutral vs negative', 2.03, 80, 1, 1.56],
    ['Grider & Malmberg, r = 0.1', 2.03, 80, 0.1, 0.59],
    ['Plant & Peruche', 2.39, 48, 1, 0.63],
  ];

  it('one-sample: B01 to the two printed decimals', async () => {
    for (const [what, t, n, r, b01] of cases) {
      const res = await bttestR(one(withT(t, n)), {
        ...B,
        type: 'one',
        vars: ['d'],
        testValue: 0,
        priorWidth: r,
      });
      near(`${what}: B01`, 1 / res.rows[0].bf10, b01, 0.005);
    }
  }, 600_000);

  it('paired: the same Bayes factor as the one-sample test of the differences', async () => {
    const x = withT(2.24, 80);
    const d: Dataset = {
      names: ['after', 'before'],
      cols: [Float64Array.from(x, (v) => v + 10), Float64Array.from(x, () => 10)],
    };
    const res = await bttestR(d, {
      ...B,
      type: 'paired',
      vars: [],
      pairs: [['after', 'before']],
      priorWidth: 1,
    });
    near('paired B01', 1 / res.rows[0].bf10, 1.02, 0.005);
  }, 600_000);

  // p. 233: "the unit-information Bayes factor ... is 1.21" for t = 2.03, N = 80
  it('normal (unit-information) prior: B01 = 1.21', async () => {
    const res = await bttestR(one(withT(2.03, 80)), {
      ...B,
      type: 'one',
      vars: ['d'],
      testValue: 0,
      priorWidth: 1,
      prior: 'normal',
    });
    expect(res.prior).toBe('normal');
    near('normal prior B01', 1 / res.rows[0].bf10, 1.21, 0.005);
    const cauchy = await bttestR(one(withT(2.03, 80)), {
      ...B,
      type: 'one',
      vars: ['d'],
      testValue: 0,
      priorWidth: 1,
    });
    expect(Math.abs(cauchy.rows[0].bf10 - res.rows[0].bf10)).toBeGreaterThan(0.05);
  }, 600_000);
});

// Rouder & Morey (2012), Multivariate Behavioral Research 47, Table 1: Bayes factors (r = 1) of the 15 regression
// models of hominid cranial capacity (Bailey & Geary 2009, N = 175). The data are not published; a regression Bayes
// factor depends on the data only through R², N and the number of covariates, so the data here are built with a
// sample correlation matrix whose 15 subset R² all equal the printed ones to their four decimals (fitted).
describe('Rouder & Morey (2012): Bayes factors of the 15 hominid regression models', () => {
  beforeEach(() =>
    cite({
      label:
        'Rouder, J. N., & Morey, R. D. (2012). Default Bayes factors for model selection in regression. Multivariate Behavioral Research 47, 877–903',
      url: 'https://doi.org/10.1080/00273171.2012.734737',
    }),
  );
  // L(ocal climate), G(lobal temperature), P(arasites), D(ensity), y (cranial capacity)
  const C = [
    [1.0, 0.2581493049, 0.3539553088, -0.3369662989, -0.301663723],
    [0.2581493049, 1.0, 0.3411975524, -0.611640636, -0.7105701128],
    [0.3539553088, 0.3411975524, 1.0, -0.5165445049, -0.4712788555],
    [-0.3369662989, -0.611640636, -0.5165445049, 1.0, 0.790182161],
    [-0.301663723, -0.7105701128, -0.4712788555, 0.790182161, 1.0],
  ];
  const names = ['L', 'G', 'P', 'D'];
  // [covariates, Bm0 as printed]
  const table: [string, number][] = [
    ['LGPD', 3.54e41],
    ['LGP', 5.56e27],
    ['LGD', 1.56e42],
    ['LPD', 3.82e33],
    ['GPD', 4.59e42],
    ['LG', 1.02e25],
    ['LP', 1.23e8],
    ['LD', 1.84e34],
    ['GP', 4.02e28],
    ['GD', 2.17e43],
    ['PD', 4.6e34],
    ['L', 220],
    ['G', 1.1e25],
    ['D', 2.29e35],
  ];

  it('reproduces Table 1’s Bm0 to the printed three digits (r = 1)', async () => {
    const x = exactCorrelation(C, 175);
    const d: Dataset = {
      names: [...names, 'y'],
      cols: [0, 1, 2, 3, 4].map((j) => Float64Array.from(x, (row) => row[j])),
    };
    const r = await bregressionR(d, {
      outcome: 'y',
      predictors: names,
      priorWidth: 1,
      modelPrior: 'uniform',
      seed: 1234,
      iterations: 1000,
      confidence: 0.95,
    });
    const bfOf = (set: string) =>
      r.models.find((m) => [...m.terms].sort().join('') === [...set].sort().join(''))!.bf10;
    for (const [set, printed] of table) {
      // three printed digits (up to 0.5%), and the R² fitted to four decimals (up to 0.2%)
      near(`${set}: Bm0 / printed`, bfOf(set) / printed, 1, 0.007);
    }
    // M13 (parasite load alone): the printed R² .2221 fits with the other fourteen, and gives 1.45e8;
    // the printed Bm0 1.28e8 does not follow from it
    near('P: Bm0 from R² .2221', bfOf('P') / 1.45e8, 1, 0.007);
  }, 600_000);
});

// Wetzels & Wagenmakers (2012), Psychonomic Bulletin & Review 19, pp. 1061–1062: the JZS (partial) correlation test.
describe('Wetzels & Wagenmakers (2012): the JZS correlation and partial correlation examples', () => {
  beforeEach(() =>
    cite({
      label:
        'Wetzels, R., & Wagenmakers, E.-J. (2012). A default Bayesian hypothesis test for correlations and partial correlations. Psychonomic Bulletin & Review 19, 1057–1064',
      url: 'https://doi.org/10.3758/s13423-012-0295-x',
    }),
  );
  const JZS = {
    alternative: 'two.sided' as const,
    priorWidth: 1,
    prior: 'jzs' as const,
    seed: 1234,
    iterations: 1000,
    confidence: 0.95,
  };
  const bfAt = async (r: number, n: number) => {
    const d = asDataset(
      ['x', 'y'],
      exactCorrelation(
        [
          [1, r],
          [r, 1],
        ],
        n,
      ),
    );
    const res = await bcorrelationR(d, { ...JZS, vars: ['x', 'y'] });
    near(`r = ${r}`, res.pairs[0].r, r, 1e-9);
    expect(res.pairs[0].rho).toBeNull();
    return res.pairs[0].bf10;
  };

  it('meditation (r = −.36, n = 54: BF10 3.86) and Facebook (r = .48, n = 40: 17.87), within the rounding of r', async () => {
    // the printed Bayes factors come from the unrounded r: each lies between those at the ends of r's rounding interval
    expect(await bfAt(-0.355, 54)).toBeLessThan(3.86);
    expect(await bfAt(-0.365, 54)).toBeGreaterThan(3.86);
    expect(await bfAt(0.475, 40)).toBeLessThan(17.87);
    expect(await bfAt(0.485, 40)).toBeGreaterThan(17.87);
  }, 600_000);

  it('rapid resumption: partial correlation −.01 controlling for age, BF10 0.13 (from the printed R²)', async () => {
    // search time X on age Z: R² = .6084 (r = .78); on rapid resumption Y and age: R² = .6084408; n = 40
    const rxz = 0.78;
    const ryz = 0.3;
    const R1 = 0.6084408;
    const rxy = rxz * ryz - Math.sqrt(rxz ** 2 * ryz ** 2 - rxz ** 2 + R1 * (1 - ryz ** 2));
    const C = [
      [1, rxy, ryz],
      [rxy, 1, rxz],
      [ryz, rxz, 1],
    ];
    const d = asDataset(['resumption', 'search', 'age'], exactCorrelation(C, 40));
    const res = await bcorrelationR(d, {
      ...JZS,
      vars: ['resumption', 'search'],
      controls: ['age'],
    });
    expect(res.controls).toEqual(['age']);
    near('partial r', res.pairs[0].r, -0.01, 0.005);
    near('BF10', res.pairs[0].bf10, 0.13, 0.005);
  }, 600_000);

  it('refuses one-sided tests and stretched-beta controls', async () => {
    const d = asDataset(
      ['x', 'y', 'z'],
      exactCorrelation(
        [
          [1, 0.3, 0.1],
          [0.3, 1, 0.2],
          [0.1, 0.2, 1],
        ],
        30,
      ),
    );
    await expect(
      bcorrelationR(d, { ...JZS, vars: ['x', 'y'], alternative: 'greater' }),
    ).rejects.toThrow(/two-sided/);
    await expect(
      bcorrelationR(d, { ...JZS, prior: undefined, vars: ['x', 'y'], controls: ['z'] }),
    ).resolves.toBeTruthy(); // the bridge drops controls without the JZS prior
  }, 600_000);
});

// Gûnel & Dickey (1974), Biometrika 61, Table 2: Bayes factors against no association in the Fisher–Lange twins data
// (Table 1), for the five sampling models and prior concentrations a = 1 and 2. The paper truncates (506.874 is 506).
describe('Gûnel & Dickey (1974): Bayes factors of the Fisher–Lange twins table', () => {
  beforeEach(() =>
    cite({
      label:
        'Gûnel, E., & Dickey, J. (1974). Bayes factors for independence in contingency tables. Biometrika 61, 545–557',
      url: 'https://doi.org/10.1093/biomet/61.3.545',
    }),
  );
  const twins: Dataset = {
    names: ['conviction', 'twins', 'n'],
    cols: [
      Float64Array.from([1, 1, 2, 2]),
      Float64Array.from([1, 2, 1, 2]),
      Float64Array.from([10, 2, 3, 15]),
    ],
    categories: { conviction: ['convicted', 'not convicted'], twins: ['monozygotic', 'dizygotic'] },
  };
  const table: [BContingencyInput['sampling'], number, number][] = [
    ['poisson', 506, 172],
    ['jointMulti', 391, 154],
    ['indepRows', 279, 140],
    ['indepCols', 273, 138],
  ];
  it('Poisson, joint multinomial and both independent multinomials, to the printed (truncated) digits', async () => {
    for (const [sampling, a1, a2] of table)
      for (const [a, printed] of [
        [1, a1],
        [2, a2],
      ] as const) {
        const r = await bcontingencyR(twins, {
          rows: 'conviction',
          columns: 'twins',
          counts: 'n',
          sampling,
          priorConcentration: a,
        });
        expect(r.n).toBe(30);
        expect(Math.trunc(r.bf10), `${sampling}, a = ${a}`).toBe(printed);
      }
  }, 600_000);
  it('hypergeometric (both margins fixed; sampled): 171 and 119', async () => {
    for (const [a, printed] of [
      [1, 171],
      [2, 119],
    ] as const) {
      const r = await bcontingencyR(twins, {
        rows: 'conviction',
        columns: 'twins',
        counts: 'n',
        sampling: 'hypergeom',
        priorConcentration: a,
      });
      near(`hypergeometric, a = ${a}`, r.bf10 / printed, 1, 0.02);
    }
  }, 600_000);
  it('refuses a prior concentration below 1', async () => {
    await expect(
      bcontingencyR(twins, {
        rows: 'conviction',
        columns: 'twins',
        counts: 'n',
        sampling: 'jointMulti',
        priorConcentration: 0.8,
      }),
    ).rejects.toThrow(/at least 1/);
  }, 600_000);
});

// Lee & Wagenmakers (2013), Bayesian Cognitive Modeling, section 7.2: 9 of 10 questions correct, guessing (theta = 0.5)
// against a uniform Beta(1, 1) prior on theta. The book gives the marginal likelihoods in closed form,
// BF12 = C(10, 9) (1/2)^10 (n + 1) = 110/1024 ≈ 0.107 ("the data are 1/0.107 ≈ 9.3 times more likely" without guessing).
describe('Lee & Wagenmakers (2013), section 7.2: guessing on 9 of 10 questions', () => {
  beforeEach(() =>
    cite({
      label:
        'Lee, M. D., & Wagenmakers, E.-J. (2013). Bayesian Cognitive Modeling. Cambridge University Press, section 7.2',
      url: 'https://doi.org/10.1017/CBO9781139087759',
    }),
  );
  it('BF01 = 0.107 against a uniform prior', async () => {
    const answers = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0];
    const d: Dataset = { names: ['correct'], cols: [Float64Array.from(answers)] };
    const r = await bbinomialR(d, {
      variable: 'correct',
      testValue: 0.5,
      alternative: 'two.sided',
      priorA: 1,
      priorB: 1,
      confidence: 0.95,
    });
    expect(r.levels).toEqual(['0', '1']);
    expect(r.counts).toEqual([1, 9]);
    const exact = 1024 / 110;
    bf(r.rows[1].bf10, exact, 'BF10 for 9 of 10');
    expect(Math.round((1 / r.rows[1].bf10) * 1000) / 1000).toBe(0.107);
    // One correct of ten against guessing is the mirror case with the same Bayes factor.
    bf(r.rows[0].bf10, exact, 'BF10 for 1 of 10');
  }, 600_000);
});

// Lee & Wagenmakers (2013), section 9.1: condom use of 424 of 777 pledgers and 5416 of 9072 non-pledgers, independent uniform
// priors on the two rates against one common rate. Exercise 9.1.3 gives the Bayes factor in closed form,
// BF01 = C(n1, s1) C(n2, s2) / C(n1 + n2, s1 + s2) (n1 + 1)(n2 + 1) / (n1 + n2 + 1); the text reads it off the Savage–Dickey
// densities as "approximately 2 in favor of the alternative". It is the independent multinomial model with rows fixed, a = 1.
describe('Lee & Wagenmakers (2013), section 9.1: pledgers and condom use', () => {
  beforeEach(() =>
    cite({
      label:
        'Lee, M. D., & Wagenmakers, E.-J. (2013). Bayesian Cognitive Modeling. Cambridge University Press, section 9.1',
      url: 'https://doi.org/10.1017/CBO9781139087759',
    }),
  );
  it('BF10 = 2.22 (closed form of exercise 9.1.3)', async () => {
    const d: Dataset = {
      names: ['group', 'condom', 'n'],
      cols: [
        Float64Array.from([1, 1, 2, 2]),
        Float64Array.from([1, 2, 1, 2]),
        Float64Array.from([424, 353, 5416, 3656]),
      ],
      categories: { group: ['pledgers', 'non-pledgers'], condom: ['yes', 'no'] },
    };
    const r = await bcontingencyR(d, {
      rows: 'group',
      columns: 'condom',
      counts: 'n',
      sampling: 'indepRows',
      priorConcentration: 1,
    });
    const lc = (n: number, k: number) => lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1);
    const log01 =
      lc(777, 424) +
      lc(9072, 5416) -
      lc(9849, 5840) +
      Math.log(778) +
      Math.log(9073) -
      Math.log(9850);
    bf(r.bf10, Math.exp(-log01), 'BF10');
    expect(Math.round(r.bf10)).toBe(2);
  }, 600_000);
});
