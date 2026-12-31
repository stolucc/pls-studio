// Every option of the discriminant, canonical correlation, loglinear and ARIMA cards reaches R and changes what it
// computes: each option is flipped on its own and the result, without the fields that only echo the options back,
// must differ from the base run's. An option the R function silently ignored would leave the result unchanged.
// Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from '../engine/dataset';
import { materialise, template } from '../process/templates';
import { estimateCpaR, type CpaInput } from './cpa';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import {
  cancorrR,
  discrimR,
  loglinearR,
  type DiscrimInput,
  type LoglinearInput,
} from './multivariate';
import { arimaR, type ArimaInput } from './timeseries';
import { regressionR, type RegressionInput } from './regression';
import { rocR, type RocInput } from './roc';
import { efaR } from './efa';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { growthR, riclpmR, type RiclpmInput, type RiclpmResult } from './longitudinal';
import {
  alignmentR,
  longInvarianceR,
  mimicDifR,
  mnlfaR,
  type AlignmentInput,
  type LongInvarianceInput,
  type MimicDifInput,
  type MnlfaInput,
} from './invariance';
import { exactData } from '../engine/exactData';
import { estimatePlsR, type PlsResultR } from './pls';
import { bootstrapR } from './analyses';
import { exampleModel, PACKAGE_EXAMPLES } from '../examples/packages';
import { DEFAULT_OPTIONS, type BootstrapOptions, type PlsOptions } from '../engine/types';
import { DEFAULT_SETTINGS, toSpec } from '../model/project';
import { DEM_NAMES, makeDemocracyCfaExample } from '../examples/bollen1989';
import {
  anovaR,
  contingencyR,
  correlationR,
  manovaR,
  reliabilityR,
  ttestR,
  type AnovaInput,
  type CorrelationInput,
  type ReliabilityInput,
  rmAnovaR,
  type RmAnovaInput,
  type TTestInput,
  banovaR,
  bbinomialR,
  type BAnovaResult,
  type BBinomialInput,
} from './tests';
import { RESAMPLING_DEFAULTS } from './resampling';
import { medsensR, type MedsensInput } from './sensitivity';
import { matchR, type MatchInput } from './match';
import { rCall } from './bridge';
import { lmmR, type LmmInput } from './mixed';
import { glmmR, type GlmmInput } from './glmm';
import { predictR, type PredictResult, type PredictSettings } from './plsx';
import { callJson, withR } from './runtime';
import { ivR } from './cbExtras';
import { qcaR, type QcaSpec } from './qca';
import { parseLavaanSyntax } from '../model/syntax';
import commonR from './R/common.R?raw';
import { mtmmR, type MtmmInput } from './validity';
import { mumlR, type MumlInput } from './muml';
import { META_METHODS, metaR, type MetaInput } from './meta';
import {
  irtR,
  irtScriptR,
  lcaR,
  lcaScriptR,
  type IrtFit,
  type IrtModel,
  type IrtResult,
  type LcaAux,
  type LcaResult,
} from './items';
import type { EmmOptions } from './emm';
import { DEFAULT_EFA, type EfaDesign } from '../model/efa';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** The result as JSON without the echoed options and the bookkeeping. */
function computed(r: object, echoed: string[]): string {
  const drop = new Set([...echoed, 'engine', 'warnings']);
  return JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !drop.has(k))));
}

/** The run, with the option that failed named in its error. */
async function labelled<T>(label: unknown, p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    throw new Error(`${JSON.stringify(label)}: ${(e as Error).message}`, { cause: e });
  }
}

/** A seeded uniform generator (mulberry32), so the data are the same in every run. */
function uniform(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (u: () => number) => () =>
  Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());

// Three groups of unequal size and unequal spread, three predictors.
function groupsData(): Dataset {
  const z = normal(uniform(11));
  const g: number[] = [],
    x: number[][] = [[], [], []];
  [30, 50, 70].forEach((n, k) => {
    for (let i = 0; i < n; i++) {
      g.push(k + 1);
      x[0].push(k * 0.8 + (1 + k * 0.5) * z());
      x[1].push(-k * 0.5 + z());
      x[2].push(k * 0.3 + (1 + k) * z() + 0.4 * x[0][x[0].length - 1]);
    }
  });
  return { names: ['g', 'x1', 'x2', 'x3'], cols: [g, ...x].map((c) => Float64Array.from(c)) };
}

describe('every card option reaches R', () => {
  it('discriminant analysis: priors, rule and leave-one-out', async () => {
    const d = groupsData();
    const base: DiscrimInput = {
      group: 'g',
      predictors: ['x1', 'x2', 'x3'],
      priors: 'equal',
      rule: 'linear',
      crossValidate: false,
    };
    const echoed = ['priors', 'rule', 'crossValidate', 'prior'];
    const b = computed(await discrimR(d, base), echoed);
    for (const over of [
      { priors: 'proportional' },
      { rule: 'quadratic' },
      { crossValidate: true },
    ] as Partial<DiscrimInput>[])
      expect(
        computed(await discrimR(d, { ...base, ...over }), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
  }, 300_000);

  it('canonical correlation: the two sets', async () => {
    const d = groupsData();
    const b = computed(await cancorrR(d, { set1: ['x1'], set2: ['x2', 'x3'] }), ['set1', 'set2']);
    const swapped = computed(await cancorrR(d, { set1: ['x1', 'x2'], set2: ['x3'] }), [
      'set1',
      'set2',
    ]);
    expect(swapped).not.toBe(b);
  }, 300_000);

  it('loglinear: coding, the added constant and the model', async () => {
    // a 2 × 2 × 3 table with an A × B association, as counts
    const counts = [12, 30, 7, 25, 9, 14, 40, 11, 6, 18, 22, 3];
    const rows: number[][] = [];
    let i = 0;
    for (let a = 1; a <= 2; a++)
      for (let b = 1; b <= 2; b++) for (let c = 1; c <= 3; c++) rows.push([a, b, c, counts[i++]]);
    const d: Dataset = {
      names: ['A', 'B', 'C', 'n'],
      cols: [0, 1, 2, 3].map((j) => Float64Array.from(rows.map((r) => r[j]))),
    };
    const base: LoglinearInput = {
      factors: ['A', 'B', 'C'],
      count: 'n',
      model: [['A', 'B'], ['C']],
      coding: 'effect',
      delta: 0.5,
    };
    const echoed = ['coding', 'delta'];
    const b = computed(await loglinearR(d, base), echoed);
    for (const over of [
      { coding: 'dummy' },
      { delta: 0 },
      {
        model: [
          ['A', 'B'],
          ['A', 'C'],
        ],
      },
    ] as Partial<LoglinearInput>[])
      expect(
        computed(await loglinearR(d, { ...base, ...over }), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
  }, 300_000);

  it('ARIMA: every model, forecast and diagnostic option', async () => {
    // a positive, stationary seasonal series (period 4) with a step from t = 60, and the step as an intervention
    const z = normal(uniform(7));
    const n = 96;
    const y: number[] = [],
      step: number[] = [];
    let e = 0;
    for (let t = 0; t < n; t++) {
      e = 0.6 * e + z();
      step.push(t >= 60 ? 1 : 0);
      y.push(50 + 4 * Math.sin((2 * Math.PI * t) / 4) + 3 * step[t] + e);
    }
    const d: Dataset = { names: ['y', 'step'], cols: [y, step].map((c) => Float64Array.from(c)) };
    const base: ArimaInput = {
      series: 'y',
      transform: 'none',
      order: [1, 0, 0],
      seasonal: [0, 0, 0],
      period: 4,
      mean: true,
      method: 'CSS-ML',
      interventions: [],
      h: 8,
      level: 0.95,
      backtransform: 'median',
      lags: 10,
    };
    const echoed = [
      'transform',
      'order',
      'seasonal',
      'period',
      'mean',
      'method',
      'interventions',
      'backtransform',
      'level',
    ];
    const b = computed(await arimaR(d, base), echoed);
    const flips: Partial<ArimaInput>[] = [
      { transform: 'log' },
      { order: [2, 0, 0] },
      { seasonal: [1, 0, 0] },
      { seasonal: [1, 0, 0], period: 8 },
      { mean: false },
      { method: 'CSS' },
      { h: 4 },
      { level: 0.8 },
      { lags: 6 },
    ];
    for (const over of flips) {
      const r = computed(await arimaR(d, { ...base, ...over }), echoed);
      if (over.period) {
        // the period is compared with the seasonal model that uses it
        const seasonal = computed(await arimaR(d, { ...base, seasonal: [1, 0, 0] }), echoed);
        expect(r, 'period').not.toBe(seasonal);
      } else expect(r, JSON.stringify(over)).not.toBe(b);
    }
    // interventions refuse forecasts (their future values are unknown): compared without forecasts
    const noForecast = computed(await arimaR(d, { ...base, h: 0 }), echoed);
    expect(
      computed(await arimaR(d, { ...base, h: 0, interventions: ['step'] }), echoed),
      'interventions',
    ).not.toBe(noForecast);
    // the back-transform matters only for a logged series' forecasts
    const logged = { ...base, transform: 'log' as const };
    const median = computed(await arimaR(d, logged), echoed);
    expect(
      computed(await arimaR(d, { ...logged, backtransform: 'mean' }), echoed),
      'backtransform',
    ).not.toBe(median);
  }, 600_000);

  // One data set for every family: predictors x1, x2 and a three-level cat, 24 clusters, weights, and an outcome per
  // family (continuous, binary, successes of trials, counts with extra zeros, ordinal, positive, censored at 0,
  // survival times with ties and status, three categories).
  function regressionData(): Dataset {
    const u = uniform(5),
      z = normal(uniform(6));
    const n = 240;
    const cols: Record<string, number[]> = {};
    const put = (k: string, v: number) => (cols[k] ??= []).push(v);
    for (let i = 0; i < n; i++) {
      const x1 = z(),
        x2 = z(),
        cat = 1 + (i % 3),
        clu = 1 + (i % 24);
      const eta = 0.5 * x1 - 0.4 * x2 + 0.3 * (cat - 2) + 0.4 * Math.sin(clu);
      put('x1', x1);
      put('x2', x2);
      put('cat', cat);
      put('clu', clu);
      put('w', 0.5 + u());
      put('y', eta + (1 + 0.5 * Math.abs(x1)) * z());
      put('yb', u() < 1 / (1 + Math.exp(-eta)) ? 1 : 0);
      put('ntr', 10);
      put('ysucc', Math.round(10 / (1 + Math.exp(-eta)) + (u() - 0.5)));
      put('ycount', u() < 0.3 ? 0 : Math.floor(Math.exp(0.5 + 0.4 * eta) * (0.5 + u())));
      put('yo', Math.max(1, Math.min(4, Math.round(2.5 + eta + z()))));
      put('yg', Math.exp(1 + 0.3 * eta) * (0.2 - Math.log(u() + 1e-9)));
      put('ycen', Math.max(0, eta + z()));
      put('time', Math.ceil(10 * Math.exp(-0.5 * eta) * -Math.log(u() + 1e-9)));
      put('status', u() < 0.75 ? 1 : 0);
      put('ym', 1 + (Math.floor(u() * 2.999 + (eta > 0 ? 0.4 : 0)) % 3));
    }
    const names = Object.keys(cols);
    return { names, cols: names.map((k) => Float64Array.from(cols[k])) };
  }
  const reg = (over: Partial<RegressionInput>): RegressionInput => ({
    outcome: 'y',
    predictors: ['x1', 'x2', 'cat'],
    categorical: ['cat'],
    interactions: [],
    family: 'gaussian',
    link: 'identity',
    trials: '',
    weights: '',
    se: 'model',
    cluster: '',
    confidence: 0.95,
    ...over,
  });
  const regEchoed = [
    'ciMethod',
    'family',
    'link',
    'dispersion',
    'se',
    'censoring',
    'inflated',
    'reference',
    'ties',
    'zeroModel',
    'zeroPart',
    'confidence',
    'seVcov',
    'seName',
  ];
  /** Each flip against its base, by family. */
  const REG_FLIPS: [string, Partial<RegressionInput>, Partial<RegressionInput>[]][] = [
    [
      'gaussian',
      {},
      [
        { se: 'HC0' },
        { se: 'HC3' },
        { se: 'cluster', cluster: 'clu' },
        { confidence: 0.9 },
        { weights: 'w' },
        { categorical: [] },
        { interactions: [['x1', 'x2']] },
        { blocks: [['clu']] },
        { caseDiagnostics: true },
        { commonality: true },
        { collinearity: true },
        { randomSlope: 'x1' },
      ],
    ],
    [
      'binomial',
      { outcome: 'yb', family: 'binomial', link: 'logit' },
      [{ link: 'probit' }, { link: 'cloglog' }],
    ],
    [
      'binomial trials',
      { outcome: 'ysucc', family: 'binomial', link: 'logit', trials: 'ntr' },
      [{ link: 'probit' }, { quasi: true }],
    ],
    [
      'poisson',
      { outcome: 'ycount', family: 'poisson', link: 'log' },
      [
        { inflated: true },
        { zeroModel: 'zeroinfl', zeroPart: 'same' },
        { zeroModel: 'hurdle', zeroPart: 'same' },
        { quasi: true },
      ],
    ],
    [
      'zero part',
      {
        outcome: 'ycount',
        family: 'poisson',
        link: 'log',
        zeroModel: 'zeroinfl',
        zeroPart: 'same',
      },
      [{ zeroPart: 'intercept' }, { zeroPart: 'chosen', zeroPredictors: ['x1'] }],
    ],
    [
      'negbin',
      { outcome: 'ycount', family: 'negbin', link: 'log' },
      [{ se: 'HC0' }, { nbVariance: 'nb1' }],
    ],
    [
      'gaussian bootstrap',
      { resampling: { ...RESAMPLING_DEFAULTS, bootstrap: true, resamples: 200 }, seed: 7 },
      [
        {
          resampling: { ...RESAMPLING_DEFAULTS, bootstrap: true, resamples: 200, residuals: true },
        },
      ],
    ],
    [
      'gamma',
      { outcome: 'yg', family: 'gamma', link: 'inverse' },
      [{ link: 'log' }, { link: 'identity' }, { dispersion: 'ml' }, { dispersion: 'deviance' }],
    ],
    [
      'ordinal',
      { outcome: 'yo', family: 'ordinal', link: 'logistic', categorical: ['cat'] },
      [{ link: 'probit' }, { link: 'cloglog' }, { se: 'expected' }, { ciMethod: 'profile' }],
    ],
    [
      'multinomial',
      { outcome: 'ym', family: 'multinomial', link: 'logit' },
      [{ reference: 'last' }],
    ],
    [
      'censored',
      { outcome: 'ycen', family: 'censored', link: 'identity' },
      [{ censoring: 'above' }, { inflated: true }],
    ],
    [
      'survival',
      { outcome: 'time', family: 'survival', link: 'identity', status: 'status' },
      [{ ties: 'breslow' }, { ties: 'exact' }, { statusCensored: true }, { cuts: [5, 15] }],
    ],
  ];
  it.each(REG_FLIPS)(
    'regression, %s: each option changes the result',
    async (_name, baseOver, flips) => {
      const d = regressionData();
      const base = reg(baseOver);
      const b = computed(await regressionR(d, base), regEchoed);
      for (const over of flips) {
        const r = await regressionR(d, { ...base, ...over });
        expect(computed(r, regEchoed), JSON.stringify(over)).not.toBe(b);
      }
    },
    900_000,
  );

  it('regression, binomial: counts without their trials are refused with a plain message', async () => {
    const d = regressionData();
    await expect(
      regressionR(d, reg({ outcome: 'ysucc', family: 'binomial', link: 'logit' })),
    ).rejects.toThrow(
      'A logistic model needs a 0/1 outcome: "ysucc" runs from 1 to 9. For counts of successes, choose the column with the number of trials.',
    );
  }, 300_000);

  it('regression, quasi-likelihood: refused with robust standard errors, dropped for other families', async () => {
    const d = regressionData();
    await expect(
      regressionR(
        d,
        reg({ outcome: 'ycount', family: 'poisson', link: 'log', quasi: true, se: 'HC0' }),
      ),
    ).rejects.toThrow('Quasi-likelihood scales the model-based standard errors');
    const nb = reg({ outcome: 'ycount', family: 'negbin', link: 'log' });
    expect(computed(await regressionR(d, { ...nb, quasi: true }), regEchoed)).toBe(
      computed(await regressionR(d, nb), regEchoed),
    );
  }, 300_000);

  it('ROC: direction, positive value, interval, cut-point, comparisons and partial AUC', async () => {
    const d = regressionData();
    const base: RocInput = {
      response: 'yb',
      positive: 1,
      source: 'column',
      predictor: 'x1',
      predictors: ['x1', 'x2'],
      direction: 'auto',
      ciMethod: 'delong',
      bootN: 200,
      cutpoint: 'youden',
      compare: 'none',
      compareMethod: 'delong',
      predictor2: '',
      group: '',
      pauc: null,
      seed: 1,
      confidence: 0.95,
    };
    const echoed = [
      'direction',
      'ciMethod',
      'cutpoint',
      'compare',
      'confidence',
      'positive',
      'source',
    ];
    const b = computed(await rocR(d, base), echoed);
    const flips: Partial<RocInput>[] = [
      { positive: 0 },
      { direction: '>' },
      { ciMethod: 'hanley' },
      { ciMethod: 'bootstrap' },
      { cutpoint: 'closest.topleft' },
      { compare: 'paired', predictor2: 'x2' },
      { compare: 'groups', group: 'status' },
      { source: 'logistic', predictors: ['x1', 'x2'] },
      { source: 'logistic', predictors: ['x1', 'x2'], interactions: [['x1', 'x2']] },
      { pauc: { focus: 'specificity', from: 0.8, to: 1, correct: false } },
      { confidence: 0.9 },
    ];
    for (const over of flips)
      expect(computed(await rocR(d, { ...base, ...over }), echoed), JSON.stringify(over)).not.toBe(
        b,
      );
    // The comparison's test: each method changes the test, against DeLong's on the same pair
    const paired = { ...base, compare: 'paired' as const, predictor2: 'x2' };
    const dl = (await rocR(d, paired)).comparison!;
    for (const compareMethod of ['bootstrap', 'venkatraman'] as const) {
      const k = (await rocR(d, { ...paired, compareMethod })).comparison!;
      expect(k.method).toBe(compareMethod);
      expect(k.p, compareMethod).not.toBe(dl.p);
    }
    // the unpaired DeLong test's reference distribution; the paired test's interval at the card's confidence
    const groups = { ...base, compare: 'groups' as const, group: 'status' };
    expect((await rocR(d, { ...groups, unpairedReference: 't' })).comparison!.p).not.toBe(
      (await rocR(d, groups)).comparison!.p,
    );
    expect((await rocR(d, { ...paired, confidence: 0.9 })).comparison!.ciLow).not.toBe(dl.ciLow);
    const partial = {
      ...base,
      pauc: { focus: 'specificity' as const, from: 0.8, to: 1, correct: false },
    };
    const p = computed(await rocR(d, partial), echoed);
    for (const over of [
      { pauc: { ...partial.pauc, correct: true } },
      { pauc: { ...partial.pauc, focus: 'sensitivity' as const } },
      { pauc: { ...partial.pauc, from: 0.9 } },
    ])
      expect(
        computed(await rocR(d, { ...partial, ...over }), echoed),
        JSON.stringify(over),
      ).not.toBe(p);
    // the partial AUC's estimator: the value itself changes (not only the echoed method)
    expect(
      (await rocR(d, { ...partial, pauc: { ...partial.pauc, method: 'empirical' as const } }))
        .partial!.value,
    ).not.toBe((await rocR(d, partial)).partial!.value);
    // the bootstrap's own settings
    const boot = { ...base, ciMethod: 'bootstrap' as const };
    const bb = computed(await rocR(d, boot), echoed);
    expect(computed(await rocR(d, { ...boot, seed: 2 }), echoed), 'seed').not.toBe(bb);
    expect(computed(await rocR(d, { ...boot, bootN: 300 }), echoed), 'bootN').not.toBe(bb);
  }, 900_000);

  it('EFA: extraction, rotation, retention criterion, missing values, correlations and the extra solutions', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'psych', name: 'bfi', na: [] },
      'psych',
    );
    // the first ten items (agreeableness, conscientiousness), with their missing values
    const items = raw.names.slice(0, 10);
    const d: Dataset = {
      names: items,
      cols: items.map((n) =>
        Float64Array.from(raw.cols[raw.names.indexOf(n)], (v) => (typeof v === 'number' ? v : NaN)),
      ),
    };
    const base: EfaDesign = {
      ...DEFAULT_EFA,
      vars: items,
      criterion: 'fixed',
      nfactors: 3,
      parallel: 0,
    };
    const echoed = ['method', 'rotation', 'oblique', 'criterion', 'correlation', 'estimator'];
    const b = computed(await efaR(d, base, 1), echoed);
    const flips: Partial<EfaDesign>[] = [
      { method: 'ml' },
      { method: 'pa' },
      { method: 'pca' },
      { method: 'lavaan', rotation: 'geominQ' },
      { rotation: 'promax' },
      { rotation: 'geominQ' },
      { rotation: 'varimax' },
      { rotation: 'quartimax' },
      { rotation: 'none' },
      { nfactors: 2 },
      { missing: 'listwise' },
      { correlation: 'polychoric' },
      { parallel: 20 },
      { compare: { method: 'ml', rotation: 'varimax' } },
      { schmid: true },
    ];
    for (const over of flips)
      expect(
        computed(await labelled(over, efaR(d, { ...base, ...over }, 1)), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
    // each retention criterion keeps the number of factors it suggests
    const kaiser = await efaR(d, { ...base, criterion: 'kaiser' }, 1);
    expect(kaiser.k).toBe(kaiser.kaiser);
    const map = await efaR(d, { ...base, criterion: 'map' }, 1);
    expect(map.k).toBe(map.map.suggested);
    const par = await efaR(d, { ...base, criterion: 'parallel', parallel: 20 }, 1);
    expect(par.k).toBe(par.parallel!.suggested);
    // the parallel analysis's seed
    expect(computed(await efaR(d, { ...base, parallel: 20 }, 2), echoed)).not.toBe(
      computed(await efaR(d, { ...base, parallel: 20 }, 1), echoed),
    );
    // the SAS and SPSS convention (principal axis, varimax)
    const pa = { ...base, method: 'pa' as const, rotation: 'varimax' as const };
    expect(computed(await efaR(d, { ...pa, convention: 'SAS' }, 1), echoed), 'convention').not.toBe(
      computed(await efaR(d, pa, 1), echoed),
    );
    // promax with the convention (SPSS's target) and the power of its target
    const pm = { ...base, method: 'pa' as const, rotation: 'promax' as const };
    const pmSas = computed(await efaR(d, { ...pm, convention: 'SAS' }, 1), echoed);
    expect(pmSas, 'promax convention').not.toBe(computed(await efaR(d, pm, 1), echoed));
    expect(
      computed(await efaR(d, { ...pm, convention: 'SAS', power: 2 }, 1), echoed),
      'promax power',
    ).not.toBe(pmSas);
    // the lavaan extraction's own options
    const lav = { ...base, method: 'lavaan' as const, rotation: 'geominQ' as const };
    const lb = computed(await efaR(d, lav, 1), echoed);
    for (const over of [
      { epsilon: 0.01 },
      { information: 'expected' as const },
      { from: 2 },
      { rotation: 'bigeomin' as const, from: 2 },
    ])
      expect(
        computed(await efaR(d, { ...lav, ...over }, 1), echoed),
        JSON.stringify(over),
      ).not.toBe(lb);
    // with missing values fitted by full-information ML, lavaan's default is the observed information
    expect(
      computed(await efaR(d, { ...lav, information: 'observed' }, 1), echoed),
      'observed = default',
    ).toBe(lb);
    // with complete cases, the default is the expected
    const lw = { ...lav, missing: 'listwise' as const };
    const lwb = computed(await efaR(d, lw, 1), echoed);
    expect(
      computed(await efaR(d, { ...lw, information: 'observed' }, 1), echoed),
      'listwise observed',
    ).not.toBe(lwb);
    expect(
      computed(await efaR(d, { ...lw, information: 'expected' }, 1), echoed),
      'listwise expected',
    ).toBe(lwb);
    const wlsmv = { ...lav, correlation: 'polychoric' as const };
    const wb = computed(await efaR(d, wlsmv, 1), echoed);
    for (const over of [{ wlsmvSe: 'lavaan' as const }, { mimic: 'Mplus' as const }])
      expect(
        computed(await efaR(d, { ...wlsmv, ...over }, 1), echoed),
        JSON.stringify(over),
      ).not.toBe(wb);
  }, 1_200_000);

  const RES = { ...RESAMPLING_DEFAULTS, resamples: 199 };

  it('t-tests: every option of the one-sample, paired and independent tests', async () => {
    const d = regressionData();
    const base: TTestInput = {
      type: 'independent',
      vars: ['y', 'x1'],
      pairs: [],
      group: 'status',
      testValue: 0,
      student: true,
      welch: true,
      rank: true,
      alternative: 'two.sided',
      confidence: 0.95,
    };
    const echoed = ['type', 'alternative', 'confidence', 'rankP', 'leveneCenter'];
    const b = computed(await ttestR(d, base), echoed);
    const flips: Partial<TTestInput>[] = [
      { student: false },
      { welch: false },
      { rank: false },
      { rankP: 'normal' },
      { rankP: 'exact' },
      { rankCi: true },
      { leveneCenter: 'mean' },
      { alternative: 'greater' },
      { alternative: 'less' },
      { confidence: 0.9 },
      { effectSizes: true },
      { tost: { low: -0.2, high: 0.2, units: 'smd' } },
      { tost: { low: -0.2, high: 0.2, units: 'raw' } },
      { resampling: { ...RES, trimmed: true } },
      { resampling: { ...RES, bootstrap: true } },
      { resampling: { ...RES, permutation: true } },
    ];
    for (const over of flips)
      expect(
        computed(await labelled(over, ttestR(d, { ...base, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
    const tr = { ...base, resampling: { ...RES, trimmed: true } };
    expect(
      computed(
        await ttestR(d, { ...base, resampling: { ...RES, trimmed: true, trim: 0.1 } }),
        echoed,
      ),
      'trim',
    ).not.toBe(computed(await ttestR(d, tr), echoed));
    const one = { ...base, type: 'one' as const, group: '' };
    expect(computed(await ttestR(d, { ...one, testValue: 0.5 }), echoed), 'testValue').not.toBe(
      computed(await ttestR(d, one), echoed),
    );
    const paired = {
      ...base,
      type: 'paired' as const,
      group: '',
      vars: [],
      pairs: [['y', 'x1']] as [string, string][],
    };
    const pb = computed(await ttestR(d, paired), echoed);
    for (const over of [
      { rankP: 'normal' as const },
      { alternative: 'less' as const },
      { effectSizes: true },
    ])
      expect(
        computed(await labelled(over, ttestR(d, { ...paired, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(pb);
  }, 900_000);

  it('ANOVA: sums of squares, covariates, interactions, adjustments and the tests offered', async () => {
    const d = regressionData();
    const base: AnovaInput = {
      dependent: 'y',
      factors: ['cat', 'status'],
      covariates: [],
      ssType: 'I',
      interactions: true,
      confidence: 0.95,
    };
    const echoed = ['ssType', 'confidence', 'adjust', 'leveneCenter'];
    const b = computed(await anovaR(d, base), echoed);
    const flips: Partial<AnovaInput>[] = [
      { ssType: 'III' },
      { interactions: false },
      { covariates: ['x1'] },
      { effectSizes: true },
      { leveneCenter: 'mean' },
      {
        emm: {
          terms: [['cat']],
          posthoc: [['cat']],
          adjust: ['tukey'],
          gamesHowell: true,
          simple: null,
          contrasts: [],
          plot: null,
          df: 'kenward-roger',
        } as never,
      },
    ];
    for (const over of flips)
      expect(
        computed(await labelled(over, anovaR(d, { ...base, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
    // one factor: the rank tests and the robust and resampling options
    const one = { ...base, factors: ['cat'], interactions: false };
    const ob = computed(await anovaR(d, one), echoed);
    for (const over of [
      // (the level reaches Tukey's intervals, effect sizes and marginal means: Tukey's with one factor)
      { confidence: 0.9 },
      // (Dunn's comparisons, with one factor)
      { adjust: 'bonferroni' },
      { adjust: 'BH' },
      { kruskalExact: true },
      { jonckheere: 'decreasing' as const },
      { resampling: { ...RES, trimmed: true } },
      { resampling: { ...RES, permutation: true } },
    ] as Partial<AnovaInput>[])
      expect(
        computed(await labelled(over, anovaR(d, { ...one, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(ob);
    // the two directions of the ordered alternative
    expect(
      computed(await anovaR(d, { ...one, jonckheere: 'increasing' }), echoed),
      'direction',
    ).not.toBe(computed(await anovaR(d, { ...one, jonckheere: 'decreasing' }), echoed));
    const perm = { ...one, resampling: { ...RES, permutation: true } };
    expect(computed(await anovaR(d, { ...perm, seed: 2 }), echoed), 'seed').not.toBe(
      computed(await anovaR(d, { ...perm, seed: 1 }), echoed),
    );
  }, 900_000);

  it('correlation: method, alternative, deletion, interval and the tests offered', async () => {
    const d = regressionData();
    // a missing value, so that the deletion matters
    const x2 = Float64Array.from(d.cols[d.names.indexOf('x2')]);
    x2[3] = NaN;
    const dm: Dataset = { ...d, cols: d.cols.map((c, j) => (d.names[j] === 'x2' ? x2 : c)) };
    const base: CorrelationInput = {
      vars: ['x1', 'x2', 'y', 'yo'],
      method: 'pearson',
      alternative: 'two.sided',
      deletion: 'pairwise',
      confidence: 0.95,
    };
    const echoed = ['method', 'alternative', 'deletion', 'confidence'];
    const b = computed(await correlationR(dm, base), echoed);
    const flips: Partial<CorrelationInput>[] = [
      { method: 'spearman' },
      { method: 'kendall' },
      { method: 'polychoric', vars: ['yo', 'yb', 'status', 'cat'] },
      { alternative: 'greater' },
      { deletion: 'listwise' },
      { confidence: 0.9 },
      { tostBound: 0.1 },
      { resampling: { ...RES, bootstrap: true } },
      { resampling: { ...RES, permutation: true } },
    ];
    for (const over of flips)
      expect(
        computed(await labelled(over, correlationR(dm, { ...base, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
    const sp = { ...base, method: 'spearman' as const };
    const spb = computed(await correlationR(dm, sp), echoed);
    for (const over of [{ exact: true }, { spearmanZ: true }])
      expect(
        computed(await labelled(over, correlationR(dm, { ...sp, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(spb);
  }, 900_000);

  it('CB-SEM and growth: the standard errors’ information as chosen, lavaan’s default labelled as it is', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'lavaan', name: 'PoliticalDemocracy', na: [] },
      'lavaan',
    );
    const cols = raw.cols.map((c) =>
      Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN)),
    );
    const d: Dataset = {
      names: raw.names.map((n) => (/^y[1-8]$/.test(n) ? DEM_NAMES[Number(n.slice(1)) - 1] : n)),
      cols,
    };
    const spec = toSpec(makeDemocracyCfaExample(DEFAULT_SETTINGS, 'correlated').model);
    const ses = async (missing: 'fiml' | 'casewise', information?: 'observed' | 'expected') =>
      JSON.stringify(
        (
          await estimateCbLavaan(d, information ? { ...spec, information } : spec, missing, 'ML')
        ).estimates.map((e) => e.se),
      );
    // FIML (missing = "ml"; here with complete data): lavaan's default is the observed information
    const fimlDefault = await ses('fiml');
    expect(await ses('fiml', 'observed'), 'FIML: observed = default').toBe(fimlDefault);
    expect(await ses('fiml', 'expected'), 'FIML: expected').not.toBe(fimlDefault);
    // listwise: the expected
    const lwDefault = await ses('casewise');
    expect(await ses('casewise', 'expected'), 'listwise: expected = default').toBe(lwDefault);
    expect(await ses('casewise', 'observed'), 'listwise: observed').not.toBe(lwDefault);
    // the growth card takes the Model settings' choice, both values
    const g = (information?: 'observed' | 'expected') =>
      growthR(d, {
        measures: DEM_NAMES.slice(0, 4),
        times: [0, 1, 2, 3],
        shape: 'linear',
        covariates: [],
        estimator: 'ML',
        missing: 'fiml',
        ...(information ? { information } : {}),
      }).then((r) => JSON.stringify(r.estimates));
    const gDefault = await g();
    expect(await g('observed'), 'growth: observed = default under FIML').toBe(gDefault);
    expect(await g('expected'), 'growth: expected').not.toBe(gDefault);
  }, 900_000);

  /** Three raters' scores 1 to 4 of the same 240 subjects (and two continuous measurements), from the outcome yo. */
  function ratingsData(): Dataset {
    const d = regressionData();
    const yo = d.cols[d.names.indexOf('yo')];
    const u = uniform(9);
    const jitter = (v: number) =>
      Math.max(1, Math.min(4, v + (u() < 0.2 ? (u() < 0.5 ? -1 : 1) : 0)));
    const r1 = Array.from(yo),
      r2 = r1.map(jitter),
      r3 = r1.map(jitter);
    const m1 = Array.from(d.cols[d.names.indexOf('y')]),
      m2 = m1.map((v) => v + 0.3 + 0.5 * (u() - 0.5));
    return {
      names: ['r1', 'r2', 'r3', 'm1', 'm2', 'x1', 'x2', 'y'],
      cols: [
        r1,
        r2,
        r3,
        m1,
        m2,
        ...['x1', 'x2', 'y'].map((n) => Array.from(d.cols[d.names.indexOf(n)])),
      ].map((c) => Float64Array.from(c)),
    };
  }

  it('reliability: each coefficient’s options', async () => {
    const d = ratingsData();
    const echoed = ['type', 'confidence', 'kappaWeights', 'krippLevel', 'gwetWeights', 'glbMethod'];
    const cases: [Partial<ReliabilityInput>, Partial<ReliabilityInput>[]][] = [
      // (the frequentist scale coefficients have no interval: the level reaches the Bayesian ones)
      [
        { type: 'scale', vars: ['r1', 'r2', 'r3', 'y'] },
        [{ vars: ['r1', 'r2', 'r3'] }, { glbMethod: 'exact' }],
      ],
      [{ type: 'icc', vars: ['r1', 'r2', 'r3'] }, [{ confidence: 0.9 }]],
      [
        { type: 'kappa', vars: ['r1', 'r2'] },
        [
          { confidence: 0.9 },
          { kappaWeights: 'linear' },
          {
            kappaWeights: 'custom',
            weightMatrix: [
              [0, 1, 3, 3],
              [1, 0, 1, 3],
              [3, 1, 0, 1],
              [3, 3, 1, 0],
            ],
          },
        ],
      ],
      // (Fleiss' kappa: z test, no interval)
      [{ type: 'fleiss', vars: ['r1', 'r2', 'r3'] }, [{ vars: ['r1', 'r2'] }]],
      [
        { type: 'kripp', vars: ['r1', 'r2', 'r3'], bootstrap: 200, seed: 1 },
        [
          { krippLevel: 'ordinal' },
          { krippLevel: 'interval' },
          { bootstrap: 300 },
          { seed: 2 },
          { confidence: 0.9 },
        ],
      ],
      [{ type: 'kendallw', vars: ['r1', 'r2', 'r3'] }, [{ vars: ['r1', 'r2'] }]],
      [
        { type: 'gwet', vars: ['r1', 'r2', 'r3'] },
        [
          { gwetWeights: 'linear' },
          { gwetWeights: 'quadratic' },
          { gwetWeights: 'ordinal' },
          { confidence: 0.9 },
        ],
      ],
      [{ type: 'blandaltman', vars: ['m1', 'm2'] }, [{ limitMultiplier: 2 }, { confidence: 0.9 }]],
    ];
    for (const [baseOver, flips] of cases) {
      const base = { vars: [], confidence: 0.95, ...baseOver } as ReliabilityInput;
      const b = computed(await labelled(baseOver, reliabilityR(d, base)), echoed);
      for (const over of flips)
        expect(
          computed(
            await labelled([baseOver.type, over], reliabilityR(d, { ...base, ...over })),
            echoed,
          ),
          `${base.type} ${JSON.stringify(over)}`,
        ).not.toBe(b);
    }
  }, 900_000);

  it('contingency and MANOVA: their options', async () => {
    const d = regressionData();
    const base = { rows: 'cat', columns: 'status', counts: '', confidence: 0.95 };
    const echoed = ['confidence'];
    const b = computed(await contingencyR(d, base), echoed);
    expect(
      computed(await contingencyR(d, { ...base, effectSizes: true }), echoed),
      'effect sizes',
    ).not.toBe(b);
    const es = { ...base, effectSizes: true };
    expect(
      computed(await contingencyR(d, { ...es, confidence: 0.9 }), echoed),
      'confidence',
    ).not.toBe(computed(await contingencyR(d, es), echoed));
    const r = ratingsData();
    const paired = { rows: 'r1', columns: 'r2', counts: '', confidence: 0.95 };
    expect(computed(await contingencyR(r, { ...paired, paired: true }), echoed), 'paired').not.toBe(
      computed(await contingencyR(r, paired), echoed),
    );
    const mb = { dependents: ['y', 'x1'], factors: ['cat', 'status'], interactions: true };
    const m = computed(await manovaR(d, mb), ['ssType']);
    for (const over of [{ ssType: 'III' as const }, { interactions: false }])
      expect(
        computed(await manovaR(d, { ...mb, ...over }), ['ssType']),
        JSON.stringify(over),
      ).not.toBe(m);
  }, 900_000);

  it('PLS-SEM: scheme, PLSc, iterations, tolerance, missing values, approach and second-order approach, in both packages', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'seminr', name: 'mobi', na: [] },
      'seminr',
    );
    const full: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    // a few holes, so the missing-value treatments have something to act on
    const holed: Dataset = {
      names: full.names,
      cols: full.cols.map((c, j) =>
        Float64Array.from(c, (v, i) => ((i * 7 + j * 3) % 41 === 0 ? NaN : v)),
      ),
    };
    const result = (r: PlsResultR) =>
      JSON.stringify([r.n, r.weights, r.loadings, r.pathCoef, r.rSquared]);
    const base: PlsOptions = { ...DEFAULT_OPTIONS };
    const flat = toSpec(exampleModel(PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-mobi')!));
    const hoc = toSpec(exampleModel(PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-hoc')!));
    for (const pkg of ['cSEM', 'seminr'] as const) {
      const run = (d: Dataset, over: Partial<PlsOptions>, spec = flat) =>
        labelled({ pkg, ...over }, estimatePlsR(d, spec, { ...base, ...over }, pkg));
      const b = result(await run(full, {}));
      const flips: Partial<PlsOptions>[] = [
        { scheme: 'factor' },
        { maxIter: 2 },
        { tolerance: 1e-2 },
      ];
      if (pkg === 'seminr')
        await expect(
          estimatePlsR(full, flat, { ...base, scheme: 'centroid' }, pkg),
        ).rejects.toThrow(/seminr offers the path and factor weighting schemes only/);
      else flips.push({ scheme: 'centroid' });
      if (pkg === 'cSEM')
        flips.push({ approach: 'GSCA' }, { approach: 'unit' }, { approach: 'MAXVAR' });
      // PLSc corrects common factors only: on the composites it rightly changes nothing, so it is flipped on the
      // same model with its multi-item constructs declared as common factors
      const factors = {
        ...flat,
        constructs: flat.constructs.map((k) =>
          k.indicators.length > 1 ? { ...k, type: 'factor' as const } : k,
        ),
      };
      expect(
        result(await run(full, {}, factors)),
        `${pkg}: composites vs factors, without PLSc`,
      ).toBe(b);
      expect(
        result(await run(full, { consistent: true }, factors)),
        `${pkg}: PLSc on common factors`,
      ).not.toBe(b);
      expect(
        result(await run(full, { consistent: true })),
        `${pkg}: PLSc leaves composites alone`,
      ).toBe(b);
      for (const over of flips)
        expect(result(await run(full, over)), JSON.stringify({ pkg, ...over })).not.toBe(b);
      if (pkg === 'cSEM') {
        // PCA weights: cSEM 0.7.1 cannot weight a one-indicator construct by PCA, so that is refused plainly; without
        // the one-item construct (and its paths) PCA gives its own answer
        await expect(estimatePlsR(full, flat, { ...base, approach: 'PCA' }, pkg)).rejects.toThrow(
          /Principal component weights need at least two indicators per construct: "Complaints" has one/,
        );
        const single = new Set(
          flat.constructs.filter((k) => k.indicators.length === 1).map((k) => k.name),
        );
        const multi = {
          ...flat,
          constructs: flat.constructs.filter((k) => !single.has(k.name)),
          paths: flat.paths.filter((q) => !single.has(q.from) && !single.has(q.to)),
        };
        const pm = result(await run(full, {}, multi));
        expect(result(await run(full, { approach: 'PCA' }, multi)), 'cSEM: PCA').not.toBe(pm);
      }
      // missing values: each treatment the package offers gives its own answer on data with holes
      const mean = result(await run(holed, {}));
      expect(mean, `${pkg}: holes change the mean-replaced result`).not.toBe(b);
      expect(result(await run(holed, { missing: 'casewise' })), `${pkg}: casewise`).not.toBe(mean);
      // second-order approach (cSEM weights a composite second-order construct by Mode B in its two-stage and
      // embedded approaches and refuses Mode A, so it gets the Mode B version of the same model)
      const hocSpec =
        pkg === 'cSEM'
          ? {
              ...hoc,
              constructs: hoc.constructs.map((k) =>
                k.name === 'Satisfaction' ? { ...k, mode: 'B' as const } : k,
              ),
            }
          : hoc;
      const hb = result(await run(full, {}, hocSpec));
      const approaches =
        pkg === 'cSEM' ? (['embedded', 'repeated'] as const) : (['repeated'] as const);
      for (const hocApproach of approaches)
        expect(
          result(await run(full, { hocApproach }, hocSpec)),
          `${pkg}: second order ${hocApproach}`,
        ).not.toBe(hb);
    }
  }, 1_800_000);

  it('PLS-SEM bootstrap: samples, seed, level, tails, interval and the estimation options, in both packages', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'seminr', name: 'mobi', na: [] },
      'seminr',
    );
    const d: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const flat = toSpec(exampleModel(PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-mobi')!));
    const stats = (r: { stats: unknown }) => JSON.stringify(r.stats);
    const boot: BootstrapOptions = { samples: 40, seed: 3, confidence: 0.95 };
    // (seminr bootstraps in worker processes, which R in the browser cannot start: desktop R only)
    const pkgs = process.env.PS_NATIVE_R ? (['cSEM', 'seminr'] as const) : (['cSEM'] as const);
    for (const pkg of pkgs) {
      const run = (b: Partial<BootstrapOptions>, o: Partial<PlsOptions> = {}) =>
        labelled(
          { pkg, ...b, ...o },
          bootstrapR(
            d,
            flat,
            {
              kind: 'plsBoot',
              pkg,
              options: { ...DEFAULT_OPTIONS, ...o },
              boot: { ...boot, ...b },
            },
            () => 'x',
          ),
        );
      const b0 = stats(await run({}));
      expect(stats(await run({})), `${pkg}: same seed, same draws`).toBe(b0);
      const flips: [Partial<BootstrapOptions>, Partial<PlsOptions>][] = [
        [{ samples: 50 }, {}],
        [{ seed: 4 }, {}],
        [{ confidence: 0.9 }, {}],
        [{ tails: 1 }, {}],
        [{}, { scheme: 'factor' }],
      ];
      if (pkg === 'cSEM')
        flips.push([{ interval: 'bca' }, {}], [{ interval: 'studentized', samples: 20 }, {}]);
      else await expect(run({ interval: 'bca' })).rejects.toThrow(/BCa intervals need a jackknife/);
      for (const [b, o] of flips)
        expect(stats(await run(b, o)), JSON.stringify({ pkg, ...b, ...o })).not.toBe(b0);
      // (inadmissible PLSc draws, kept or dropped: bca.webr.test.ts, on a model where many draws are inadmissible)
    }
  }, 2_400_000);

  it('CB-SEM: likelihood, baseline, Mplus conventions, mean structure, sandwich corrections, ULS weights, survey design, WLSMV options and the remedies', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'lavaan', name: 'PoliticalDemocracy', na: [] },
      'lavaan',
    );
    const cols = raw.cols.map((c) =>
      Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN)),
    );
    const n = cols[0].length;
    const u = uniform(21);
    const names = raw.names.map((nm) =>
      /^y[1-8]$/.test(nm) ? DEM_NAMES[Number(nm.slice(1)) - 1] : nm,
    );
    // survey columns: weights, 15 clusters of 5 in 3 strata
    const w = Float64Array.from({ length: n }, () => 0.5 + u());
    const clu = Float64Array.from({ length: n }, (_, i) => Math.floor(i / 5) + 1);
    const str = Float64Array.from({ length: n }, (_, i) => (Math.floor(i / 5) % 3) + 1);
    const d: Dataset = { names: [...names, 'w', 'clu', 'str'], cols: [...cols, w, clu, str] };
    // (the example follows LISREL with the Wishart likelihood: start from lavaan's default, the normal likelihood)
    const { likelihood: _wishart, ...spec } = toSpec(
      makeDemocracyCfaExample(DEFAULT_SETTINGS, 'correlated').model,
    );
    type Est = Parameters<typeof estimateCbLavaan>[3];
    const fit = (over: Partial<ModelSpec>, est: Est = 'ML') =>
      labelled({ est, ...over }, estimateCbLavaan(d, { ...spec, ...over }, 'casewise', est));
    const numbers = (r: Awaited<ReturnType<typeof estimateCbLavaan>>) =>
      JSON.stringify([r.estimates.map((e) => [e.est, e.se]), r.fit]);
    const changes = async (
      est: Est,
      flips: Partial<ModelSpec>[],
      base: Partial<ModelSpec> = {},
    ) => {
      const b = numbers(await fit(base, est));
      for (const over of flips)
        expect(
          numbers(await fit({ ...base, ...over }, est)),
          JSON.stringify({ est, ...over }),
        ).not.toBe(b);
    };
    await changes('ML', [{ likelihood: 'wishart' }, { meanStructure: true }]);
    // the baseline: with exogenous observed variables (error-free single indicators) their covariances stay free
    // in lavaan's baseline unless the independence model is chosen; a CFA has none, so two are added
    const k0 = spec.constructs[0];
    const withX: Partial<ModelSpec> = {
      constructs: [
        ...spec.constructs,
        { ...k0, name: 'X1', indicators: ['x1'] },
        { ...k0, name: 'X2', indicators: ['x2'] },
      ],
      paths: [...spec.paths, { from: 'X1', to: k0.name }, { from: 'X2', to: k0.name }],
    };
    const cfi = async (over: Partial<ModelSpec>) => (await fit({ ...withX, ...over })).fit.cfi;
    expect(await cfi({ baseline: 'independence' }), 'independence baseline').not.toBe(
      await cfi({}),
    );
    // (Mplus's conventions are offered with the robust estimators and WLSMV)
    await changes('MLM', [{ mimic: 'Mplus' }]);
    await changes('MLR', [{ mimic: 'Mplus' }]);
    // (HC2 and HC3 weight by the leverage of the predictors in regression equations: a CFA has none, so they are
    // checked on the model with paths)
    await changes('MLR', [{ meatHc: 'HC1' }]);
    await changes('MLR', [{ meatHc: 'HC1' }, { meatHc: 'HC2' }, { meatHc: 'HC3' }], withX);
    expect(numbers(await fit({ ...withX, meatHc: 'HC2' }, 'MLR')), 'HC2 and HC3 differ').not.toBe(
      numbers(await fit({ ...withX, meatHc: 'HC3' }, 'MLR')),
    );
    await changes('ULS', [{ ulsWeights: 'lisrel' }]);
    await changes('MLR', [{ weights: 'w' }, { cluster: 'clu' }]);
    await changes('MLR', [{ strata: 'str' }], { cluster: 'clu' });
    // the strata by Mplus's sandwich over the strata instead of the design-based moments, with and without clusters
    await changes('MLR', [{ strataMethod: 'sandwich' }], { strata: 'str' });
    await changes('MLR', [{ strataMethod: 'sandwich' }], { strata: 'str', cluster: 'clu' });
    // the remedies reach the fit call (on a well-behaved model they find the same optimum)
    for (const over of [
      { startValues: 'simple' as const },
      { optimizer: 'BFGS' as const },
      { bounds: 'standard' as const },
      { bounds: 'wide' as const },
      { positiveVariances: true },
    ]) {
      const script = await cbScriptLavaan(d, { ...spec, ...over }, 'casewise', 'ML');
      expect(script, JSON.stringify(over)).toMatch(
        /start = "simple"|optim.method = "BFGS"|bounds = "standard"|bounds = "wide"|bounds = "pos.var"/,
      );
      await fit(over);
    }
    // WLSMV on the indicators cut into four ordered categories
    const cut = (c: Float64Array) => {
      const q = [...c].sort((a, b) => a - b);
      const at = (p: number) => q[Math.floor(p * (q.length - 1))];
      const [a, b, e] = [at(0.25), at(0.5), at(0.75)];
      return Float64Array.from(c, (v) => (v <= a ? 1 : v <= b ? 2 : v <= e ? 3 : 4));
    };
    const ind = spec.constructs.flatMap((k) => k.indicators);
    const od: Dataset = {
      names: d.names,
      cols: d.cols.map((c, j) => (ind.includes(d.names[j]) ? cut(c) : c)),
    };
    const ofit = (over: Partial<ModelSpec>) =>
      labelled(
        { WLSMV: true, ...over },
        estimateCbLavaan(od, { ...spec, ordered: ind, ...over }, 'casewise', 'WLSMV'),
      );
    const ob = numbers(await ofit({}));
    for (const over of [
      { wlsmvSe: 'lavaan' as const },
      { wlsmvTest: 'meanVariance' as const },
      { parameterization: 'theta' as const },
    ])
      expect(numbers(await ofit(over)), JSON.stringify(over)).not.toBe(ob);
  }, 1_800_000);

  it('repeated-measures ANOVA: comparisons, Page’s test, marginal means and their options', async () => {
    const z = normal(uniform(31));
    const n = 48;
    const t: number[][] = [[], [], []];
    const g: number[] = [],
      h: number[] = [];
    for (let i = 0; i < n; i++) {
      const person = z();
      g.push((i % 2) + 1);
      h.push((Math.floor(i / 2) % 2) + 1);
      t[0].push(person + z() * 0.8);
      t[1].push(person + 0.3 + (i % 2) * 0.4 + z() * 1.2);
      t[2].push(person + 0.7 + z());
    }
    const d: Dataset = {
      names: ['t1', 't2', 't3', 'g', 'h'],
      cols: [...t, g, h].map((c) => Float64Array.from(c)),
    };
    const one: RmAnovaInput = { levels: ['t1', 't2', 't3'], factorName: 'time', between: '' };
    // (page is the option's name and also the result's key: the result's is kept)
    const res = (r: object) => computed(r, ['adjust', 'confidence']);
    const b = res(await rmAnovaR(d, one));
    for (const over of [
      { adjust: 'bonferroni' as const },
      { adjust: 'BH' as const },
      { page: 'increasing' as const },
    ])
      expect(
        res(await labelled(over, rmAnovaR(d, { ...one, ...over }))),
        JSON.stringify(over),
      ).not.toBe(b);
    expect(res(await rmAnovaR(d, { ...one, page: 'decreasing' })), 'Page decreasing').not.toBe(
      res(await rmAnovaR(d, { ...one, page: 'increasing' })),
    );
    // marginal means: level, adjustment, simple effects and contrasts
    const emm: EmmOptions = {
      terms: [['time'], ['g', 'time']],
      posthoc: [['time']],
      adjust: ['tukey'],
      gamesHowell: false,
      simple: null,
      contrasts: [],
      plot: null,
      df: 'kenward-roger',
    };
    const mixed: RmAnovaInput = { ...one, between: 'g', emm };
    const eb = res(await rmAnovaR(d, mixed));
    for (const over of [
      { confidence: 0.9 },
      { emm: { ...emm, adjust: ['bonferroni' as const] } },
      { emm: { ...emm, adjust: ['none' as const] } },
      { emm: { ...emm, simple: { factor: 'time', by: 'g' } } },
      {
        emm: {
          ...emm,
          contrasts: [
            {
              factor: 'time',
              type: 'polynomial' as const,
              reference: 'first' as const,
              weights: [],
            },
          ],
        },
      },
      { moreBetween: ['h'] },
    ])
      expect(
        res(await labelled(over, rmAnovaR(d, { ...mixed, ...over }))),
        JSON.stringify(over),
      ).not.toBe(eb);
    // the error term reaches the simple effects; a contrast's second factor reaches the contrasts
    const simple = { ...emm, simple: { factor: 'time', by: 'g' } };
    const sm = res(await rmAnovaR(d, { ...mixed, emm: simple }));
    expect(
      res(await rmAnovaR(d, { ...mixed, emm: { ...simple, rmError: 'univariate' as const } })),
      'univariate error term',
    ).not.toBe(sm);
    const poly = {
      factor: 'time',
      type: 'polynomial' as const,
      reference: 'first' as const,
      weights: [],
    };
    const plain = res(await rmAnovaR(d, { ...mixed, emm: { ...emm, contrasts: [poly] } }));
    expect(
      res(await rmAnovaR(d, { ...mixed, emm: { ...emm, contrasts: [{ ...poly, by: 'g' }] } })),
      'contrast at each level of g',
    ).not.toBe(plain);
    const gDev = {
      factor: 'g',
      type: 'deviation' as const,
      reference: 'first' as const,
      weights: [],
    };
    expect(
      res(
        await rmAnovaR(d, {
          ...mixed,
          emm: { ...emm, contrasts: [{ ...poly, with: 'g' }, gDev] },
        }),
      ),
      'interaction contrast with g',
    ).not.toBe(res(await rmAnovaR(d, { ...mixed, emm: { ...emm, contrasts: [poly, gDev] } })));
  }, 900_000);

  it('meta-analysis: estimator, Knapp–Hartung, measure, moderators, three levels, bias, influence, level and given effect sizes', async () => {
    // metafor's dat.bcg (Colditz et al. 1994): BCG vaccine trials, counts by arm and absolute latitude
    const bcg = [
      [4, 119, 11, 128, 44],
      [6, 300, 29, 274, 55],
      [3, 228, 11, 209, 42],
      [62, 13536, 248, 12619, 52],
      [33, 5036, 47, 5761, 13],
      [180, 1361, 372, 1079, 44],
      [8, 2537, 10, 619, 19],
      [505, 87886, 499, 87892, 13],
      [29, 7470, 45, 7232, 27],
      [17, 1699, 65, 1600, 42],
      [186, 50448, 141, 27197, 18],
      [5, 2493, 3, 2338, 33],
      [27, 16886, 29, 17825, 33],
    ];
    const col = (k: number) => Float64Array.from(bcg, (r) => r[k]);
    const d: Dataset = {
      names: ['tpos', 'tneg', 'cpos', 'cneg', 'ablat', 'zone', 'site'],
      cols: [
        col(0),
        col(1),
        col(2),
        col(3),
        col(4),
        Float64Array.from(bcg, (r) => (r[4] > 35 ? 2 : 1)),
        Float64Array.from(bcg, (_, i) => Math.floor(i / 3) + 1),
      ],
    };
    const base: MetaInput = {
      measure: 'OR',
      columns: { ai: 'tpos', bi: 'tneg', ci: 'cpos', di: 'cneg' },
      varType: 'vi',
      method: 'REML',
      knha: false,
      tTest: false,
      transf: 'none',
      moderators: [],
      categorical: [],
      cluster: '',
      seType: 'conditional',
      heterogeneityCi: 'QP',
      sjStart: 'crude',
      label: '',
      bias: false,
      eggerModel: 'rma',
      trimfillEstimator: 'L0',
      influence: false,
      confidence: 0.95,
    };
    const res = (r: object) => computed(r, ['method', 'knha', 'confidence', 'measure']);
    const b = res(await metaR(d, base));
    const flips: Partial<MetaInput>[] = [
      ...META_METHODS.map(([m]) => ({ method: m })).filter((o) => o.method !== 'REML'),
      { knha: true },
      { tTest: true },
      { confidence: 0.9 },
      { measure: 'RR' },
      { measure: 'RD' },
      { moderators: ['ablat'] },
      { moderators: ['zone'], categorical: ['zone'] },
      { cluster: 'site' },
      { bias: true },
      { influence: true },
    ];
    for (const over of flips)
      expect(
        res(await labelled(over, metaR(d, { ...base, ...over }))),
        JSON.stringify(over),
      ).not.toBe(b);
    expect(
      res(await metaR(d, { ...base, moderators: ['zone'], categorical: ['zone'] })),
      'zone as a factor and as a number',
    ).not.toBe(res(await metaR(d, { ...base, moderators: ['zone'] })));
    // the bias options change the numbers they name (not only their echo in the result)
    const bias0 = await metaR(d, { ...base, bias: true });
    const eggerLm = await metaR(d, { ...base, bias: true, eggerModel: 'lm' });
    expect(eggerLm.bias!.egger.p, 'Egger as weighted regression').not.toBeCloseTo(
      bias0.bias!.egger.p,
      6,
    );
    const r0 = await metaR(d, { ...base, bias: true, trimfillEstimator: 'R0' });
    const q0 = await metaR(d, { ...base, bias: true, trimfillEstimator: 'Q0' });
    expect(
      [r0, q0].map((x) => x.bias!.trimfill.k0Se),
      'trim-and-fill estimators R0 and Q0',
    ).not.toContain(bias0.bias!.trimfill.k0Se);
    // metaSEM's standard errors of a two-level ML model; profile-likelihood intervals of the heterogeneity
    const ml = await metaR(d, { ...base, method: 'ML' });
    const mlFull = await metaR(d, { ...base, method: 'ML', seType: 'full' });
    expect(mlFull.coefs[0].se, 'full-information SE').not.toBeCloseTo(ml.coefs[0].se, 6);
    expect(mlFull.heterogeneity.tau2se, 'full-information τ² SE').not.toBeCloseTo(
      ml.heterogeneity.tau2se!,
      6,
    );
    expect(mlFull.coefs[0].est, 'the same estimate').toBeCloseTo(ml.coefs[0].est, 10);
    const pl = await metaR(d, { ...base, heterogeneityCi: 'PL' });
    const qp = await metaR(d, base);
    expect(pl.heterogeneity.ci!.tau2!.ciHigh, 'profile-likelihood τ² interval').not.toBeCloseTo(
      qp.heterogeneity.ci!.tau2!.ciHigh,
      6,
    );
    const satt = await metaR(d, { ...base, heterogeneityCi: 'SATT' });
    expect(satt.heterogeneity.ci!.tau2!.ciHigh, 'Satterthwaite τ² interval').not.toBeCloseTo(
      qp.heterogeneity.ci!.tau2!.ciHigh,
      6,
    );
    const sjQp = await metaR(d, { ...base, method: 'SJ' });
    const sjCi = await metaR(d, { ...base, method: 'SJ', heterogeneityCi: 'SJ' });
    expect(sjCi.heterogeneity.ci!.tau2!.ciHigh, 'Sidik–Jonkman τ² interval').not.toBeCloseTo(
      sjQp.heterogeneity.ci!.tau2!.ciHigh,
      6,
    );
    await expect(metaR(d, { ...base, heterogeneityCi: 'SJ' })).rejects.toThrow(
      /for their estimator/,
    );
    // the Sidik–Jonkman estimator's starting value: Hedges' estimate (MVvc) moves τ²
    const sjHe = await metaR(d, { ...base, method: 'SJ', sjStart: 'HE' });
    expect(sjHe.sjStart).toBe('HE');
    expect(sjHe.heterogeneity.tau2, 'Sidik–Jonkman from Hedges').not.toBeCloseTo(
      sjQp.heterogeneity.tau2!,
      6,
    );
    // proportions (Zhou et al. 1999): sample-size weights, and no correction for the study with 12 of 12
    const pz: Dataset = {
      names: ['xi', 'ni'],
      cols: [
        Float64Array.from([16, 10, 4, 43, 10, 25, 13, 12, 22, 4, 5, 18, 58, 6]),
        Float64Array.from([17, 12, 8, 58, 10, 42, 14, 12, 41, 5, 6, 23, 68, 10]),
      ],
    };
    const prBase: MetaInput = { ...base, measure: 'PR', columns: { xi: 'xi', ni: 'ni' } };
    const prInverse = await metaR(pz, prBase);
    const prN = await metaR(pz, { ...prBase, weighting: 'n' });
    expect(prN.weighting).toBe('n');
    expect(prN.pooled!.est, 'sample-size weights move the estimate').not.toBeCloseTo(
      prInverse.pooled!.est,
      6,
    );
    const prRaw = await metaR(pz, { ...prBase, weighting: 'n', zeroCells: 'none' });
    expect(prRaw.zeroCells).toBe('none');
    expect(prRaw.pooled!.est, 'no zero-cell correction moves the estimate').not.toBeCloseTo(
      prN.pooled!.est,
      6,
    );
    // other estimators: the card hides the choice and the bridge does not send it
    const notSj = await metaR(d, { ...base, sjStart: 'HE' });
    expect(notSj.sjStart ?? null, 'no SJ start without SJ').toBeNull();
    expect(notSj.heterogeneity.tau2, 'REML unchanged by the SJ start').toBe(
      (await metaR(d, base)).heterogeneity.tau2,
    );
    // three-level t tests: the same standard errors as z, t quantiles
    const z3 = await metaR(d, { ...base, cluster: 'site' });
    const t3 = await metaR(d, { ...base, cluster: 'site', tTest: true });
    expect(t3.coefs[0].se, 'three-level t: SE unchanged').toBeCloseTo(z3.coefs[0].se, 10);
    expect(t3.coefs[0].ciLow, 'three-level t: wider interval').toBeLessThan(z3.coefs[0].ciLow);
    await expect(metaR(d, { ...base, cluster: 'site', knha: true })).rejects.toThrow(
      /not available for three-level models/,
    );
    // effect sizes given: variances or standard errors, and the back-transformation
    const lo = bcg.map(([a, bb, c, dd]) => Math.log((a * dd) / (bb * c)));
    const v = bcg.map(([a, bb, c, dd]) => 1 / a + 1 / bb + 1 / c + 1 / dd);
    const g: Dataset = { names: ['yi', 'v'], cols: [Float64Array.from(lo), Float64Array.from(v)] };
    const gen: MetaInput = { ...base, measure: 'GEN', columns: { yi: 'yi', vi: 'v' } };
    const gb = res(await metaR(g, gen));
    // (standard errors: the column under its own role, as the card's picker for it)
    const se: Dataset = { names: ['yi', 's'], cols: [g.cols[0], Float64Array.from(v, Math.sqrt)] };
    const bySe = await metaR(se, { ...gen, varType: 'sei', columns: { yi: 'yi', sei: 's' } });
    const byV = await metaR(g, gen);
    expect(bySe.pooled!.est, 'standard errors = variances: estimate').toBeCloseTo(
      byV.pooled!.est,
      10,
    );
    expect(bySe.pooled!.se!, 'standard errors = variances: its SE').toBeCloseTo(
      byV.pooled!.se!,
      10,
    );
    expect(
      res(await metaR(g, { ...gen, varType: 'sei', columns: { yi: 'yi', sei: 'v' } })),
      'variances read as standard errors',
    ).not.toBe(gb);
    expect(res(await metaR(g, { ...gen, transf: 'exp' })), 'back-transformation').not.toBe(gb);
    // given as log odds ratios with their variances, the same as computed from the counts
    expect((await metaR(g, gen)).pooled?.est ?? null, 'given = computed').toBeCloseTo(
      (await metaR(d, base)).pooled?.est ?? NaN,
      10,
    );
  }, 900_000);

  it('MTMM and MUML: reference method, method loadings, held residuals, fit convention and the between level', async () => {
    // three traits by three methods, 300 cases (trait loadings .6, method loadings .4)
    const z = normal(uniform(41));
    const n = 300;
    const names: string[] = [];
    const cols: number[][] = [];
    const T = Array.from({ length: n }, () => [z(), z(), z()]);
    const M = Array.from({ length: n }, () => [z(), z(), z()]);
    for (let t = 0; t < 3; t++)
      for (let m = 0; m < 3; m++) {
        names.push(`t${t + 1}m${m + 1}`);
        cols.push(
          T.map((tr, i) => 0.6 * (tr[t] + 0.3 * tr[(t + 1) % 3]) + 0.4 * M[i][m] + 0.6 * z()),
        );
      }
    const d: Dataset = { names, cols: cols.map((c) => Float64Array.from(c)) };
    const base: MtmmInput = {
      traits: [0, 1, 2].map((t) => ({
        name: `T${t + 1}`,
        indicators: names.filter((x) => x.startsWith(`t${t + 1}`)),
      })),
      methods: [0, 1, 2].map((m) => ({
        name: `M${m + 1}`,
        indicators: names.filter((x) => x.endsWith(`m${m + 1}`)),
      })),
      reference: 'M1',
      methodLoadings: 'free',
    };
    const res = (r: object) =>
      computed(r, ['reference', 'methodLoadings', 'fitAs', 'zeroResiduals']);
    const b = res(await mtmmR(d, base));
    for (const over of [
      { reference: 'M3' },
      { methodLoadings: 'fixed' as const },
      { zeroResiduals: ['t1m1'] },
      { fitAs: 'mplus' as const },
    ])
      expect(
        res(await labelled(over, mtmmR(d, { ...base, ...over }))),
        JSON.stringify(over),
      ).not.toBe(b);
    // MUML: 60 clusters of 8, two factors within, the between level as factors or saturated
    const zz = normal(uniform(43));
    const rows = 480;
    const cl = Float64Array.from({ length: rows }, (_, i) => Math.floor(i / 8) + 1);
    const cb = Array.from({ length: 60 }, () => [zz(), zz()]);
    const ind = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'];
    const fw = Array.from({ length: rows }, () => [zz(), zz()]);
    const mcols = ind.map((_, k) =>
      Float64Array.from({ length: rows }, (_, i) => {
        const f = k < 3 ? 0 : 1;
        return 0.7 * fw[i][f] + 0.5 * cb[cl[i] - 1][f] + 0.6 * zz();
      }),
    );
    const md: Dataset = { names: [...ind, 'cl'], cols: [...mcols, cl] };
    const mb: MumlInput = {
      factors: [
        { name: 'A', indicators: ['a1', 'a2', 'a3'] },
        { name: 'B', indicators: ['b1', 'b2', 'b3'] },
      ],
      cluster: 'cl',
      between: 'factors',
      betweenOf: {},
    };
    const mres = (r: object) => computed(r, ['between']);
    expect(mres(await mumlR(md, { ...mb, between: 'saturated' })), 'between saturated').not.toBe(
      mres(await mumlR(md, mb)),
    );
  }, 900_000);

  it('PROCESS: probing, HC standard errors, bootstrap, level, covariates, missing values, dichotomous Y and counterfactual effects', async () => {
    const dir = join(__dirname, '..', 'process', '__fixtures__', 'reference');
    const ref = parseCsv(readFileSync(join(dir, 'data.csv'), 'utf8')).dataset;
    const at = (nm: string) => ref.cols[ref.names.indexOf(nm)];
    const roles = { x: 'x', y: 'y', m: ['m1'], w: 'w' };
    const names = ['x', 'y', 'm1', 'w', 'c1'];
    const d: Dataset = { names, cols: names.map(at) };
    const base: CpaInput = {
      graph: materialise(template(7)!, roles),
      model: 7,
      order: ['w', 'z'],
      variables: names.map((name) => ({ name, indicators: [name] })),
      covariates: ['c1'],
      missing: 'casewise',
      probe: 'percentiles',
      boot: { samples: 50, seed: 1 },
      confidence: 0.95,
    };
    const res = (r: object) =>
      computed(r, ['probe', 'hc', 'confidence', 'boot', 'missing', 'covariates']);
    const run = (over: Partial<CpaInput>, data = d) =>
      labelled(over, estimateCpaR(data, { ...base, ...over }));
    const b = res(await run({}));
    for (const over of [
      { probe: 'meansd' as const },
      ...(['HC0', 'HC1', 'HC2', 'HC3', 'HC4'] as const).map((hc) => ({ hc })),
      { boot: { samples: 60, seed: 1 } },
      { boot: { samples: 50, seed: 2 } },
      { confidence: 0.9 },
      { covariates: [] },
    ])
      expect(res(await run(over)), JSON.stringify(over)).not.toBe(b);
    // missing values: casewise against mean replacement on data with holes
    const holed: Dataset = {
      names,
      cols: d.cols.map((c, j) =>
        Float64Array.from(c, (v, i) => (j > 0 && (i * 5 + j) % 37 === 0 ? NaN : v)),
      ),
    };
    const hb = res(await run({}, holed));
    expect(hb, 'holes change the casewise result').not.toBe(b);
    expect(res(await run({ missing: 'mean' }, holed)), 'mean replacement').not.toBe(hb);
    // counterfactual effects (model 4 with an X by M interaction) at two pairs of X values
    const m4 = {
      graph: materialise(template(4)!, { x: 'x', y: 'y', m: ['m1'] }),
      model: 4,
      variables: ['x', 'y', 'm1', 'c1'].map((name) => ({ name, indicators: [name] })),
    };
    const cf1 = res(await run({ ...m4, counterfactual: { xref: 0, xcf: 1 } }));
    expect(
      res(await run({ ...m4, counterfactual: { xref: -1, xcf: 1 } })),
      'counterfactual values',
    ).not.toBe(cf1);
    // a dichotomous Y: logistic regression of y split at its median
    const y = at('y');
    const med = [...y].sort((p, q) => p - q)[Math.floor(y.length / 2)];
    const by: Dataset = {
      names,
      cols: d.cols.map((c, j) =>
        names[j] === 'y' ? Float64Array.from(c, (v) => (v > med ? 1 : 0)) : c,
      ),
    };
    const lin = res(await run({}, by));
    expect(res(await run({ binaryY: true }, by)), 'dichotomous Y').not.toBe(lin);
  }, 1_800_000);

  it('multilevel regression: centring, estimation, slopes, interactions, independence, levels, robust SEs, variance tests, factors and the design effect', async () => {
    const z = normal(uniform(51));
    const rows = 600;
    const school = Float64Array.from({ length: rows }, (_, i) => Math.floor(i / 60) + 1);
    const cls = Float64Array.from({ length: rows }, (_, i) => Math.floor(i / 12) + 1);
    const u0 = Array.from({ length: 50 }, () => z());
    const u1 = Array.from({ length: 50 }, () => 0.4 * z());
    const s0 = Array.from({ length: 10 }, () => 0.6 * z());
    const x1 = Float64Array.from({ length: rows }, (_, i) => z() + 0.3 * u0[cls[i] - 1]);
    const x2 = Float64Array.from({ length: rows }, () => z());
    const grp = Float64Array.from({ length: rows }, (_, i) => (i % 3) + 1);
    const y = Float64Array.from({ length: rows }, (_, i) => {
      const c = cls[i] - 1;
      return (
        u0[c] +
        s0[school[i] - 1] +
        (0.5 + u1[c]) * x1[i] +
        0.3 * x2[i] +
        0.2 * grp[i] +
        z() * (1 + 0.3 * (x2[i] > 0 ? 1 : 0))
      );
    });
    const d: Dataset = {
      names: ['y', 'x1', 'x2', 'grp', 'cls', 'school'],
      cols: [y, x1, x2, grp, cls, school],
    };
    const base: LmmInput = {
      outcome: 'y',
      predictors: ['x1', 'x2'],
      cluster: 'cls',
      slopes: [],
      center: 'none',
      estimation: 'REML',
    };
    const res = (r: object) => computed(r, ['center', 'estimation', 'se', 'confidence', 'deff']);
    const b = res(await lmmR(d, base));
    for (const over of [
      { center: 'grand' as const },
      { center: 'cluster' as const },
      { estimation: 'ML' as const },
      { slopes: ['x1'] },
      { interactions: [['x1', 'x2']] },
      { levels: [{ cluster: 'school', slopes: [] }] },
      { factors: ['grp'], predictors: ['x1', 'x2', 'grp'] },
      { deff: 2 },
    ])
      expect(
        res(await labelled(over, lmmR(d, { ...base, ...over }))),
        JSON.stringify(over),
      ).not.toBe(b);
    const ml = { ...base, estimation: 'ML' as const, slopes: ['x1'] };
    const mb = res(await lmmR(d, ml));
    for (const over of [
      { se: 'robust' as const },
      { varianceTests: true },
      { independent: ['x1'] },
    ])
      expect(res(await labelled(over, lmmR(d, { ...ml, ...over }))), JSON.stringify(over)).not.toBe(
        mb,
      );
  }, 900_000);

  it('a cSEM model first does not break the calculations after it (cSEM’s predict masks the generic)', async () => {
    // (one R session serves every calculation: what cSEM attaches stays attached)
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'seminr', name: 'mobi', na: [] },
      'seminr',
    );
    const mobi: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const flat = toSpec(exampleModel(PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-mobi')!));
    await estimatePlsR(mobi, flat, { ...DEFAULT_OPTIONS }, 'cSEM');
    // meta-analysis: predict(res) for the pooled estimate
    const bcg = [
      [4, 119, 11, 128],
      [6, 300, 29, 274],
      [3, 228, 11, 209],
      [62, 13536, 248, 12619],
      [33, 5036, 47, 5761],
    ];
    const md: Dataset = {
      names: ['a', 'b', 'c', 'd'],
      cols: [0, 1, 2, 3].map((k) => Float64Array.from(bcg, (r) => r[k])),
    };
    const meta = await metaR(md, {
      measure: 'OR',
      columns: { ai: 'a', bi: 'b', ci: 'c', di: 'd' },
      varType: 'vi',
      method: 'REML',
      knha: false,
      tTest: false,
      transf: 'none',
      moderators: [],
      categorical: [],
      cluster: '',
      seType: 'conditional',
      heterogeneityCi: 'QP',
      sjStart: 'crude',
      label: '',
      bias: false,
      eggerModel: 'rma',
      trimfillEstimator: 'L0',
      influence: false,
      confidence: 0.95,
    });
    expect(Number.isFinite(meta.pooled!.est), 'meta-analysis after cSEM').toBe(true);
    // ARIMA forecasts: predict(fit, n.ahead)
    const z = normal(uniform(61));
    let e = 0;
    const y = Float64Array.from({ length: 60 }, () => (e = 0.6 * e + z()) + 10);
    const ar = await arimaR({ names: ['y'], cols: [y] }, {
      series: 'y',
      transform: 'none',
      order: [1, 0, 0],
      seasonal: [0, 0, 0],
      period: 4,
      mean: true,
      method: 'CSS-ML',
      interventions: [],
      h: 4,
      level: 0.95,
      backtransform: 'median',
      lags: 10,
    } as ArimaInput);
    expect(JSON.stringify(ar), 'ARIMA forecasts after cSEM').toContain('forecast');
    // regression: the ordinal model's probability curves and the zero-inflated model's expected zeros
    const d = regressionData();
    await regressionR(d, reg({ outcome: 'yo', family: 'ordinal', link: 'logistic' }));
    await regressionR(
      d,
      reg({
        outcome: 'ycount',
        family: 'poisson',
        link: 'log',
        zeroModel: 'zeroinfl',
        zeroPart: 'same',
      }),
    );
  }, 900_000);

  it('latent classes: class range, starts, seed, profile structure, growth times, classes of clusters and the three-step options', async () => {
    const dir = join(__dirname, '..', 'engine', '__fixtures__', 'lcaaux');
    const full = parseCsv(readFileSync(join(dir, 'election.csv'), 'utf8')).dataset;
    // (the first 600 voters, in 30 made-up clusters of 20 for the multilevel model)
    const n = 600;
    const el: Dataset = {
      names: [...full.names, 'cl'],
      cols: [
        ...full.cols.map((c) => Float64Array.from(c.slice(0, n))),
        Float64Array.from({ length: n }, (_, i) => Math.floor(i / 20) + 1),
      ],
    };
    const items = ['MORALG', 'CARESG', 'KNOWG', 'LEADG'];
    const llik = (r: LcaResult) => r.models.map((m) => m.llik);
    const base = await lcaR(el, items, [2], 5, 1);
    // class range: one model per number of classes
    const range = await lcaR(el, items, [1, 2, 3], 5, 1);
    expect(range.models.map((m) => m.k)).toEqual([1, 2, 3]);
    // starts and seed reach the script poLCA runs
    const sc = await lcaScriptR(el, items, [2], 7, 1234);
    expect(sc).toContain('set.seed(1234)');
    expect(sc).toContain('nrep = 7');
    // profiles: each covariance structure is its own model
    const prof = ['EDUC', 'AGE'];
    const structures = ['EEI', 'VVI', 'EEE', 'VVV'] as const;
    const fits = await Promise.all(
      structures.map((s) => labelled(s, lcaR(el, prof, [2], 5, 1, { model: 'lpa', structure: s }))),
    );
    const npar = fits.map((f) => f.models[0].npar);
    expect(new Set(npar).size, `free parameters of ${structures.join(', ')}: ${npar}`).toBe(4);
    expect(new Set(fits.map((f) => f.models[0].llik.toFixed(6))).size).toBe(4);
    // growth classes: the occasions' times enter the model
    const g1 = await lcaR(el, items, [2], 5, 1, { model: 'lcga', times: [0, 1, 2, 3] });
    const g2 = await lcaR(el, items, [2], 5, 1, { model: 'lcga', times: [0, 1, 2, 5] });
    expect(llik(g1)).not.toEqual(llik(g2));
    // classes of clusters: the cluster column and their number
    const m2 = await lcaR(el, items, [2], 3, 1, {
      model: 'mlca',
      cluster: 'cl',
      clusterClasses: 2,
    });
    const m3 = await lcaR(el, items, [2], 3, 1, {
      model: 'mlca',
      cluster: 'cl',
      clusterClasses: 3,
    });
    expect(m2.models[0].clusters!.shares).toHaveLength(2);
    expect(m3.models[0].clusters!.shares).toHaveLength(3);
    expect(m2.models[0].npar).toBeLessThan(m3.models[0].npar);
    expect(llik(m2)).not.toEqual(llik(base));
    // three-step: method, number of classes, reference class
    const aux = (a: Partial<LcaAux>) =>
      lcaR(el, items, [2, 3], 5, 1, {
        aux: { distal: ['AGE'], covariates: ['PARTY'], method: 'ml', classes: 3, ...a },
      }).then((r) => r.aux!);
    const ml = await aux({});
    const bch = await aux({ method: 'bch' });
    expect(bch.method).toBe('bch');
    expect(JSON.stringify(bch.covariates!.coefs)).not.toBe(JSON.stringify(ml.covariates!.coefs));
    const two = await aux({ classes: 2 });
    expect(two.k).toBe(2);
    expect(two.distal![0].means).toHaveLength(2);
    const ref2 = await aux({ reference: 2 });
    expect(ref2.covariates!.reference).toBe(2);
    expect(ref2.covariates!.coefs.map((k) => k.class)).toEqual([1, 3]);
  }, 1_200_000);

  it('IRT: each model, quadrature, robust standard errors, priors, guessing items, frequency weights and the mixture’s classes', async () => {
    const load = async (pkg: 'ltm', name: string) => {
      const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
        'ps_dataset',
        { package: pkg, name, na: [] },
        pkg,
      );
      return {
        names: raw.names,
        cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
      } as Dataset;
    };
    const lsat = await load('ltm', 'LSAT');
    const items = lsat.names;
    const fit = (model: IrtModel, f: IrtFit = {}) =>
      labelled({ model, ...f }, irtR(lsat, items, model, f));
    // the dichotomous models: each its own number of parameters
    const models: IrtModel[] = ['rasch', 'twopl', 'threepl', 'fourpl'];
    const byModel = await Promise.all(models.map((m) => fit(m)));
    const ll = byModel.map((r) => r.logLik.toFixed(6));
    expect(new Set(ll).size, `log-likelihoods of ${models.join(', ')}: ${ll}`).toBe(4);
    // the polytomous models on ltm's Science items
    const sci = await load('ltm', 'Science');
    const four = sci.names.slice(0, 4);
    const grm = await irtR(sci, four, 'grm');
    const gpcm = await irtR(sci, four, 'gpcm');
    expect(grm.logLik).not.toBeCloseTo(gpcm.logLik, 4);
    // quadrature points: ltm and mirt
    const q = await fit('twopl', { quadrature: 7 });
    expect(q.logLik).not.toBeCloseTo(byModel[1].logLik, 6);
    expect(q.quadrature).toBe(7);
    const q3 = await fit('threepl', { quadrature: 7 });
    expect(q3.logLik).not.toBeCloseTo(byModel[2].logLik, 6);
    // robust (sandwich) standard errors
    const se = (r: IrtResult) => JSON.stringify(r.coefficients!.map((c) => c.se));
    const rob = await fit('twopl', { robust: true });
    expect(rob.robust).toBe(true);
    expect(se(rob)).not.toBe(se(byModel[1]));
    const rob3 = await fit('threepl', { robust: true });
    expect(se(rob3)).not.toBe(se(byModel[2]));
    // priors on the guessing and slipping parameters
    const pg = await fit('threepl', { priorG: [-1.1, 2] });
    expect(pg.logPrior).toBeDefined();
    expect(pg.logLik).not.toBeCloseTo(byModel[2].logLik, 6);
    const pu = await fit('fourpl', { priorU: [1.1, 2] });
    expect(pu.logLik).not.toBeCloseTo(byModel[3].logLik, 6);
    // guessing on chosen items only
    const some = await fit('threepl', { guessItems: items.slice(0, 2) });
    expect(some.npar).toBe(byModel[2].npar! - (items.length - 2));
    // a frequency column: the response patterns with their counts give the full data's estimates
    const key = (i: number) => items.map((_, j) => lsat.cols[j][i]).join();
    const counts = new Map<string, number>();
    for (let i = 0; i < lsat.cols[0].length; i++) counts.set(key(i), (counts.get(key(i)) ?? 0) + 1);
    const pats = [...counts.keys()].map((k) => k.split(',').map(Number));
    const collapsed: Dataset = {
      names: [...items, 'n'],
      cols: [
        ...items.map((_, j) => Float64Array.from(pats, (p) => p[j])),
        Float64Array.from(counts.values()),
      ],
    };
    const weighted = await labelled('freq', irtR(collapsed, items, 'threepl', { freq: 'n' }));
    expect(weighted.logLik).toBeCloseTo(byModel[2].logLik, 3);
    const unweighted = await irtR(collapsed, items, 'threepl');
    expect(unweighted.logLik).not.toBeCloseTo(weighted.logLik, 1);
    // the mixture: number of classes, and the starts and seed in its script
    const m2 = await fit('mixture', { classes: 2, nrep: 3, seed: 1 });
    // (3 classes of a 2PL on 5 items: 32 parameters, but 32 response patterns give 31 degrees of freedom)
    await expect(irtR(lsat, items, 'mixture', { classes: 3, nrep: 2, seed: 1 })).rejects.toThrow(
      /No start of the mixture model converged\. Too few degrees of freedom/,
    );
    expect(m2.classes).toHaveLength(2);
    const sc = await irtScriptR(lsat, items, 'mixture', { classes: 2, nrep: 4, seed: 4321 });
    expect(sc).toContain('set.seed(4321)');
    expect(sc).toContain('mirt_mixture(items, 2, 4,');
  }, 1_200_000);

  it('PLSpredict in seminr: technique (EA, DA), folds, repetitions and seed, equal to seminr’s predict_pls run directly', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'seminr', name: 'mobi', na: [] },
      'seminr',
    );
    const mobi: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const flat = toSpec(exampleModel(PACKAGE_EXAMPLES.find((e) => e.id === 'seminr-mobi')!));
    const opts = { ...DEFAULT_OPTIONS };
    const run = (cv: Partial<PredictSettings>) =>
      labelled(
        cv,
        predictR(mobi, flat, opts, {
          folds: 5,
          repetitions: 1,
          seed: 7,
          engine: 'seminr',
          technique: 'EA',
          ...cv,
        }),
      );
    const q2 = (r: PredictResult) => r.indicators.map((i) => i.q2);
    const ea = await run({});
    expect(ea.predictEngine).toBe('seminr');
    // seminr itself, with the demo's model and the same seed
    const own = (await withR(['jsonlite', 'seminr'], { common: commonR }, (webR) =>
      callJson(
        webR,
        `local({ suppressPackageStartupMessages(library(seminr))
        mm <- constructs(composite("Image", multi_items("IMAG", 1:5)), composite("Expectation", multi_items("CUEX", 1:3)),
          composite("Quality", multi_items("PERQ", 1:7)), composite("Value", multi_items("PERV", 1:2)),
          composite("Satisfaction", multi_items("CUSA", 1:3)), composite("Complaints", single_item("CUSCO")),
          composite("Loyalty", multi_items("CUSL", 1:3)))
        sm <- relationships(paths(from = "Image", to = c("Expectation", "Satisfaction", "Loyalty")),
          paths(from = "Expectation", to = c("Quality", "Value", "Satisfaction")),
          paths(from = "Quality", to = c("Value", "Satisfaction")), paths(from = "Value", to = "Satisfaction"),
          paths(from = "Satisfaction", to = c("Complaints", "Loyalty")), paths(from = "Complaints", to = "Loyalty"))
        fit <- estimate_pls(mobi, mm, sm)
        q <- function(tech, reps = 1) { set.seed(7); p <- predict_pls(fit, technique = tech, noFolds = 5, reps = reps)
          s <- summary(p); it <- colnames(s$PLS_out_of_sample)
          act <- as.matrix(p$items$item_actuals[, it]); res <- as.matrix(p$items$PLS_out_of_sample_residuals[, it])
          list(items = it, q2 = unname(1 - colSums(res^2) / colSums(sweep(act, 2, colMeans(act))^2))) }
        a <- q(predict_EA); d <- q(predict_DA)
        # (seminr 2.5.0, the browser's, repeats the first repetition: its own reps are no reference)
        r2 <- if (packageVersion("seminr") >= "2.6.0") q(predict_EA, 2)$q2
        ps_json(list(items = a$items, EA = a$q2, DA = d$q2, reps2 = r2)) })`,
        null,
      ),
    )) as { EA: number[]; DA: number[]; items: string[]; reps2: number[] | null };
    const da = await run({ technique: 'DA' });
    expect(da.technique).toBe('DA');
    expect(q2(da)).not.toEqual(q2(ea));
    {
      expect(ea.indicators.map((i) => i.indicator)).toEqual(own.items);
      q2(ea).forEach((v, k) => expect(v, `EA Q² of ${own.items[k]}`).toBeCloseTo(own.EA[k], 6));
      q2(da).forEach((v, k) => expect(v, `DA Q² of ${own.items[k]}`).toBeCloseTo(own.DA[k], 6));
    }
    // repetitions: averaged over differently ordered folds (seminr 2.6.0's predict_pls where it is available)
    const twice = await run({ repetitions: 2 });
    expect(q2(twice), 'two repetitions').not.toEqual(q2(ea));
    if (own.reps2)
      q2(twice).forEach((v, k) =>
        expect(v, `Q² of ${own.items[k]}, 2 repetitions`).toBeCloseTo(own.reps2![k], 10),
      );
    // folds and seed reach predict_pls
    for (const cv of [{ folds: 10 }, { seed: 8 }]) {
      const r = await run(cv);
      expect(q2(r), JSON.stringify(cv)).not.toEqual(q2(ea));
    }
  }, 1_200_000);

  it('GLMM: quadrature points, robust standard errors, a random zero-inflation part, binomial trials and wide data', async () => {
    const zd = parseCsv(
      readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'glmm', 'zinb.csv'), 'utf8'),
    ).dataset;
    const col = (n: string) => zd.cols[zd.names.indexOf(n)];
    const base: GlmmInput = {
      layout: 'long',
      outcome: 'nb',
      cluster: 'id',
      occasions: [],
      times: [],
      predictors: ['female', 'time'],
      categorical: [],
      slopes: [],
      family: 'negbin',
      ziPredictors: [],
      ziRandom: false,
      quadrature: 11,
      robust: false,
    };
    const fit = (i: Partial<GlmmInput>, d: Dataset = zd) =>
      labelled(i, glmmR(d, { ...base, ...i }));
    const b = await fit({});
    // quadrature points
    const q = await fit({ quadrature: 3 });
    expect(q.logLik).not.toBeCloseTo(b.logLik, 6);
    // robust standard errors: the same estimates, other standard errors
    const rob = await fit({ robust: true });
    expect(rob.fixed.map((f) => f.est.toFixed(6))).toEqual(b.fixed.map((f) => f.est.toFixed(6)));
    expect(rob.fixed.map((f) => f.se)).not.toEqual(b.fixed.map((f) => f.se));
    // zero inflation, with and without a random intercept in its part
    const zi = await fit({ family: 'zinb', outcome: 'y', ziPredictors: ['female'] });
    const ziR = await fit({
      family: 'zinb',
      outcome: 'y',
      ziPredictors: ['female'],
      ziRandom: true,
    });
    expect(ziR.random.length).toBeGreaterThan(zi.random.length);
    expect(ziR.logLik).not.toBeCloseTo(zi.logLik, 6);
    // binomial with trials: successes out of n
    const nb = col('nb');
    const withTrials: Dataset = {
      names: [...zd.names, 'n5', 'n9'],
      cols: [...zd.cols, nb.map((v) => v + 5), nb.map((v) => v + 9)],
    };
    const t5 = await fit({ family: 'binomial', trials: 'n5' }, withTrials);
    const t9 = await fit({ family: 'binomial', trials: 'n9' }, withTrials);
    expect(t5.fixed[0].est).not.toBeCloseTo(t9.fixed[0].est, 3);
    // lme4's glmer: Laplace (1 point) against adaptive quadrature (5 points)
    const g1 = await fit({ family: 'binomial', trials: 'n5', engine: 'glmer' }, withTrials);
    const g5 = await fit(
      { family: 'binomial', trials: 'n5', engine: 'glmer', glmerPoints: 5 },
      withTrials,
    );
    expect(g5.quadrature).toBe(5);
    expect(g5.logLik).not.toBeCloseTo(g1.logLik, 6);
    // wide data: each person's 8 occasions as columns, at times 0–7, equal the long data with those times
    const ids = col('id');
    const occ = Array.from(ids, (_, r) => r - ids.indexOf(ids[r]));
    const long: Dataset = {
      names: [...zd.names, 'occ'],
      cols: [...zd.cols, Float64Array.from(occ)],
    };
    const people = [...new Set(ids)];
    const k = 8;
    expect(occ.every((o) => o < k)).toBe(true);
    const wide: Dataset = {
      names: ['female', ...Array.from({ length: k }, (_, j) => `nb${j}`)],
      cols: [
        Float64Array.from(people, (p) => col('female')[ids.indexOf(p)]),
        ...Array.from({ length: k }, (_, j) =>
          Float64Array.from(people, (p) => nb[ids.indexOf(p) + j]),
        ),
      ],
    };
    const lf = await fit({ predictors: ['female', 'occ'] }, long);
    const wf = await fit(
      {
        layout: 'wide',
        outcome: '',
        cluster: '',
        occasions: wide.names.slice(1),
        times: Array.from({ length: k }, (_, j) => j),
        predictors: ['female'],
      },
      wide,
    );
    expect(wf.logLik).toBeCloseTo(lf.logLik, 6);
    expect(wf.n).toBe(lf.n);
  }, 1_200_000);

  it('RI-CLPM and longitudinal invariance: between part, estimator, missing values, information and the lagged residual covariances', async () => {
    const panel = parseCsv(
      readFileSync(
        join(__dirname, '..', 'engine', '__fixtures__', 'longitudinal', 'panel.csv'),
        'utf8',
      ),
    ).dataset;
    const x = ['x1', 'x2', 'x3', 'x4'];
    const y = ['y1', 'y2', 'y3', 'y4'];
    const ri = (i: Partial<RiclpmInput>, d: Dataset = panel) =>
      labelled(i, riclpmR(d, { x, y, equal: false, estimator: 'ML', missing: 'casewise', ...i }));
    const b = await ri({});
    const growth = await ri({ between: 'growth' });
    expect(growth.between).toBe('growth');
    expect(growth.fit.df).not.toBe(b.fit.df);
    const mlr = await ri({ estimator: 'MLR' });
    const se = (r: RiclpmResult) => JSON.stringify(r.estimates.map((e) => e.se));
    expect(se(mlr)).not.toBe(se(b));
    const obs = await ri({ information: 'observed' });
    const exp = await ri({ information: 'expected' });
    expect(se(obs)).not.toBe(se(exp));
    // missing values: FIML keeps the cases casewise deletion drops
    const holed: Dataset = {
      ...panel,
      cols: panel.cols.map((c, j) => (j === 2 ? c.map((v, i) => (i % 9 === 0 ? NaN : v)) : c)),
    };
    const cw = await ri({}, holed);
    const fiml = await ri({ missing: 'fiml' }, holed);
    expect(fiml.n).toBeGreaterThan(cw.n);
    // longitudinal invariance over three occasions: residual covariances of each item between adjacent occasions
    // only, or between all of them
    const z = normal(uniform(41));
    const n = 300;
    const f1 = Array.from({ length: n }, () => z());
    const f2 = f1.map((v) => 0.7 * v + 0.7 * z());
    const f3 = f2.map((v) => 0.7 * v + 0.7 * z());
    const u = Array.from({ length: 3 }, () => Array.from({ length: n }, () => z()));
    const waves: Dataset = { names: [], cols: [] };
    [f1, f2, f3].forEach((f, t) =>
      [0.8, 0.7, 0.6].forEach((l, j) => {
        waves.names.push(`i${j + 1}t${t + 1}`);
        waves.cols.push(Float64Array.from(f, (v, i) => l * v + 0.4 * u[j][i] + 0.5 * z()));
      }),
    );
    const occasions = [1, 2, 3].map((t) => [1, 2, 3].map((j) => `i${j}t${t}`));
    const li = (lag: LongInvarianceInput['lag']) =>
      labelled(
        lag,
        longInvarianceR(waves, {
          factor: 'F',
          occasions,
          lag,
          estimator: 'ML',
          missing: 'casewise',
        }),
      );
    const all = await li('all');
    const adj = await li('adjacent');
    // 3 items × 1 pair of non-adjacent occasions (1–3): 3 more degrees of freedom with adjacent only
    expect(adj.levels[0].df - all.levels[0].df).toBe(3);
    expect(all.lag).toBe('all');
  }, 1_200_000);

  it('DIF by MIMIC: one factor or several, and the direct effects freed at once or one at a time', async () => {
    // Two correlated factors with DIF on the third item of the second (moments as Brown 2015, Figure 7.5)
    const sd = [2.26, 2.73, 2.11, 2.32, 2.61, 2.44, 0.5];
    const r = [
      [1],
      [0.705, 1],
      [0.724, 0.646, 1],
      [0.213, 0.195, 0.19, 1],
      [0.149, 0.142, 0.128, 0.521, 1],
      [0.155, 0.162, 0.135, 0.557, 0.479, 1],
      [-0.019, -0.024, -0.029, -0.11, -0.074, -0.291, 1],
    ];
    const names = ['s1', 's2', 's3', 'a1', 'a2', 'a3', 'sex'];
    const cov = names.map((_, a) =>
      names.map((_, b) => (a >= b ? r[a][b] : r[b][a]) * sd[a] * sd[b]),
    );
    const rows = exactData(cov, 730, 9);
    const data: Dataset = {
      names,
      cols: names.map((_, j) => Float64Array.from(rows, (x) => x[j])),
    };
    const social = { name: 'social', indicators: ['s1', 's2', 's3'] };
    const agora = { name: 'agora', indicators: ['a1', 'a2', 'a3'] };
    const run = (p: Partial<MimicDifInput>) =>
      labelled(
        JSON.stringify(p),
        mimicDifR(data, {
          factors: [social, agora],
          covariate: 'sex',
          adjust: 'none',
          alpha: 0.05,
          free: true,
          freeMode: 'flagged',
          estimator: 'ML',
          missing: 'casewise',
          ...p,
        }),
      );
    const flagged = await run({});
    const sequential = await run({ freeMode: 'sequential' });
    const one = await run({ factors: [agora] });
    expect(flagged.items).toHaveLength(6);
    expect(one.items).toHaveLength(3);
    expect(one.effects.map((e) => e.factor)).toEqual(['agora']);
    expect(flagged.effects.map((e) => e.factor)).toEqual(['social', 'agora']);
    // at once: a1, a2 and a3 (each LR test significant); one at a time: a3, after which the others are not
    expect(flagged.final!.freed).toEqual(['a1', 'a2', 'a3']);
    expect(sequential.final!.freed).toEqual(['a3']);
    expect(sequential.final!.fit.df - flagged.final!.fit.df).toBe(2);
    expect(sequential.final!.steps.map((x) => x.item)).toEqual(['a3']);
  }, 1_200_000);

  it('alignment: method (Mplus or sirt), FIXED or FREE, the reference group, the weights and the tolerances', async () => {
    // 8 groups of 150 to 500 (so that √N and equal weights differ), one factor with 4 items; the groups' means and SDs differ, one intercept is non-invariant
    const z = normal(uniform(30));
    const G = 8;
    const lam = [0.8, 0.7, 0.9, 0.6];
    const nu = [0, 0.2, -0.1, 0.3];
    const d: Dataset = { names: ['g', 'y1', 'y2', 'y3', 'y4'], cols: [] };
    const rows: number[][] = [[], [], [], [], []];
    for (let g = 1; g <= G; g++)
      for (let i = 0; i < 100 + 50 * g; i++) {
        const eta = (g - 4.5) / 8 + Math.exp((g - 4.5) / 12) * z();
        rows[0].push(g);
        lam.forEach((l, j) =>
          rows[j + 1].push(l * eta + nu[j] + (j === 1 && g % 3 === 0 ? 0.5 : 0) + 0.6 * z()),
        );
      }
    d.cols = rows.map((r) => Float64Array.from(r));
    const base: AlignmentInput = {
      factors: [{ name: 'F', indicators: ['y1', 'y2', 'y3', 'y4'] }],
      group: 'g',
      power: { lambda: 0.5, nu: 0.5 },
      scale: { lambda: 1, nu: 1 },
      tolerance: { lambda: 0.2, nu: 0.4 },
      weights: 'sqrtN',
      estimator: 'ML',
      missing: 'casewise',
      method: 'mplus',
    };
    const al = (over: Partial<AlignmentInput>) =>
      labelled(over, alignmentR(d, { ...base, ...over }));
    const means = (r: Awaited<ReturnType<typeof alignmentR>>) => JSON.stringify(r.factors[0].mean);
    const free = await al({});
    expect(free.method).toBe('mplus');
    expect(free.reference).toBeNull();
    const fixed3 = await al({ reference: '3' });
    expect(fixed3.reference).toBe('3');
    expect(fixed3.factors[0].mean[fixed3.groups.indexOf('3')]).toBe(0);
    expect(means(fixed3)).not.toBe(means(free));
    const fixed5 = await al({ reference: '5' });
    expect(means(fixed5)).not.toBe(means(fixed3));
    const sirt = await al({ method: undefined });
    expect(sirt.method).toBe('sirt');
    expect(means(sirt)).not.toBe(means(free));
    const equal = await al({ weights: 'equal' });
    expect(means(equal)).not.toBe(means(free));
    const tight = await al({ tolerance: { lambda: 0.2, nu: 0.05 } });
    expect(tight.factors[0].nuConstraints.noninvariant).toBeGreaterThan(
      free.factors[0].nuConstraints.noninvariant,
    );
    // sirt's own loss options reach sirt
    const pow = await al({ method: undefined, power: { lambda: 0.5, nu: 1 } });
    expect(means(pow)).not.toBe(means(sirt));
  }, 1_200_000);

  it('Bayesian binomial and ANCOVA: the logistic prior’s scale, its draws, and the factor × covariate interactions', async () => {
    const u = uniform(77);
    const n = 80;
    const yes = Float64Array.from({ length: n }, () => (u() < 0.38 ? 1 : 0));
    const bin = (i: Partial<BBinomialInput>) =>
      labelled(
        i,
        bbinomialR(
          { names: ['yes'], cols: [yes] },
          {
            variable: 'yes',
            testValue: 0.5,
            alternative: 'two.sided',
            priorA: 1,
            priorB: 1,
            confidence: 0.95,
            prior: 'logistic',
            priorScale: 0.5,
            seed: 1,
            iterations: 4000,
            ...i,
          },
        ),
      );
    const r05 = await bin({});
    const r1 = await bin({ priorScale: 1 });
    expect(r1.priorScale).toBe(1);
    expect(r1.rows[0].bf10).not.toBeCloseTo(r05.rows[0].bf10, 6);
    const other = await bin({ seed: 2 });
    expect(other.rows[0].median).not.toBe(r05.rows[0].median);
    const beta = await bin({ prior: 'beta' });
    expect(beta.rows[0].bf10).not.toBeCloseTo(r05.rows[0].bf10, 6);
    // ANCOVA: the covariate's slope differing by group enters the models when asked
    const d = groupsData();
    const anc = (covariateInteractions: boolean) =>
      banovaR(d, {
        dependent: 'x3',
        factors: ['g'],
        covariates: ['x1'],
        interactions: true,
        priorFixed: 0.5,
        priorCovariates: Math.SQRT2 / 4,
        seed: 1,
        iterations: 2000,
        ...(covariateInteractions ? { covariateInteractions } : {}),
      });
    const without = await anc(false);
    const withI = await anc(true);
    expect(withI.covariateInteractions).toBe(true);
    const names = (r: BAnovaResult) => r.models.map((m) => m.model);
    expect(names(without).some((m) => /g:x1|x1:g|g × x1|x1 × g/.test(m))).toBe(false);
    expect(
      names(withI).some((m) => /g:x1|x1:g|g × x1|x1 × g/.test(m)),
      names(withI).join(' | '),
    ).toBe(true);
  }, 900_000);

  it('equation-by-equation estimators: the divisor and the adjustment of Sargan’s p-values', async () => {
    const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
      'ps_dataset',
      { package: 'MIIVsem', name: 'reisenzein1986', na: [] },
      'MIIVsem',
    );
    const data: Dataset = {
      names: raw.names,
      cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
    };
    const model = [
      'L1 =~ Z2 + Z3 + Z4',
      'L2 =~ Z5 + Z6 + Z7',
      'L3 =~ Z8 + Z9 + Z10',
      'L4 =~ Z11 + Z12 + Z13',
      'L1 ~ Z1',
      'L2 ~ L1',
      'L3 ~ L1',
      'L4 ~ L2 + L3',
    ].join('\n');
    const c = {
      data,
      spec: toSpec(parseLavaanSyntax(model).model),
      missing: 'casewise' as const,
      estimator: 'ML' as const,
      interaction: 'product' as const,
    };
    const base = await ivR(c, { divisor: 'ml', sarganAdjust: 'none' });
    const unbiased = await ivR(c, { divisor: 'unbiased', sarganAdjust: 'none' });
    const sargan = (r: typeof base, dv: string) => r.equations.find((e) => e.dv === dv)!;
    expect(sargan(unbiased, 'Z3').sargan).not.toBeCloseTo(sargan(base, 'Z3').sargan!, 3);
    expect(sargan(base, 'Z3').sarganPAdj).toBeNull();
    for (const adjust of ['holm', 'bonferroni', 'BH'] as const) {
      const r = await ivR(c, { divisor: 'ml', sarganAdjust: adjust });
      expect(r.sarganAdjust).toBe(adjust);
      expect(sargan(r, 'Z7').sarganPAdj, adjust).toBeGreaterThan(sargan(r, 'Z7').sarganP!);
    }
    const holm = await ivR(c, { divisor: 'ml', sarganAdjust: 'holm' });
    const bonf = await ivR(c, { divisor: 'ml', sarganAdjust: 'bonferroni' });
    expect(sargan(holm, 'Z8').sarganPAdj).not.toBeCloseTo(sargan(bonf, 'Z8').sarganPAdj!, 4);
  }, 900_000);

  it('QCA: the membership at the outer anchors of the direct calibration', async () => {
    const income = [40110, 17090, 11290, 7470, 4670, 4100, 2980, 1000];
    const data: Dataset = {
      names: ['income', 'y'],
      cols: [Float64Array.from(income), Float64Array.from(income, (_, k) => k % 2)],
    };
    const spec = (anchors: QcaSpec['anchors']): QcaSpec => ({
      outcome: 'y',
      conditions: ['income'],
      negate: false,
      calibration: {
        income: { method: 'direct', e: 2500, c: 5000, i: 20000 },
        y: { method: 'none' },
      },
      anchors,
      nCut: 1,
      inclCut: 0.8,
      priCut: 0,
      sortBy: 'OUT, incl',
      dirExp: ['-'],
    });
    const scores = async (a: QcaSpec['anchors']) =>
      (await qcaR(data, spec(a))).calibration.find((k) => k.variable === 'income')!.scores;
    const qca = await scores('qca');
    const ragin = await scores('ragin');
    // $17,090: log odds 2.418 (Ragin) against 2.418 × 2.944 / 3 (QCA)
    expect(ragin[1]).toBeCloseTo(1 / (1 + Math.exp(-2.418)), 6);
    expect(qca[1]).toBeCloseTo(1 / (1 + Math.exp((-2.418 * Math.log(19)) / 3)), 6);
  }, 600_000);

  it('MNLFA: the quadrature points, moderators per item, and a 2PL without SD moderators', async () => {
    // eight binary items driven by one factor, the factor mean and item 2's intercept shifted by g
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const norm = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    const n = 300;
    const g = Float64Array.from({ length: n }, (_, i) => i % 2);
    const th = Float64Array.from(g, (x) => 0.5 * x + norm());
    const items = Array.from({ length: 8 }, (_, k) => `u${k + 1}`);
    const cols = items.map((_, k) =>
      Float64Array.from(th, (t, i) => {
        const z = (0.8 + 0.1 * k) * t - (k - 3) * 0.3 + (k === 1 ? 0.8 * g[i] : 0);
        return rnd() < 1 / (1 + Math.exp(-z)) ? 1 : 0;
      }),
    );
    const data: Dataset = { names: [...items, 'g'], cols: [...cols, g] };
    const base: MnlfaInput = {
      items,
      itemType: '2PL',
      covariates: ['g'],
      categorical: [],
      intercept: ['g'],
      slope: [],
      mean: ['g'],
      sd: [],
      moderated: ['u2', 'u3'],
      moderation: 'shared',
      perItem: {},
      quadPoints: 15,
    };
    // shared: u2 and u3 moderated; per item: only u2 (one parameter fewer)
    const shared = await mnlfaR(data, base);
    expect(shared.sdFixed).toBe(true);
    expect(shared.trait.some((t) => t.kind === 'sigma')).toBe(false);
    const own = await mnlfaR(data, {
      ...base,
      moderation: 'perItem',
      perItem: { u2: { intercept: ['g'], slope: [] } },
    });
    expect(own.fit.npar).toBe(shared.fit.npar - 1);
    expect(own.items.filter((p) => p.term === 'g').map((p) => p.item)).toEqual(['u2']);
    // more quadrature points move the deviance
    const fine = await mnlfaR(data, { ...base, quadPoints: 61 });
    expect(fine.quadPoints).toBe(61);
    expect(Math.abs(fine.fit.deviance - shared.fit.deviance)).toBeGreaterThan(1e-4);
  }, 900_000);
  it('mediation sensitivity: robust SEs, simulations, categorical covariates and the models', async () => {
    // X 0/1, M continuous, Y 0/1 from a probit model, a three-category covariate c1 and a continuous c2
    const z = normal(uniform(23));
    const n = 240;
    const cols: number[][] = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      const x = i % 2;
      const c1 = 1 + (i % 3);
      const c2 = z();
      const m = 0.6 * x + 0.5 * (c1 === 2 ? 1 : 0) - 0.7 * (c1 === 3 ? 1 : 0) + 0.3 * c2 + z();
      const y = 0.4 * m + 0.3 * x + 0.6 * (c1 === 3 ? 1 : 0) + z() > 0.5 ? 1 : 0;
      [x, m, y, c1, c2].forEach((v, j) => cols[j].push(v));
    }
    const names = ['x', 'm', 'y', 'c1', 'c2'];
    const d: Dataset = { names, cols: cols.map((c) => Float64Array.from(c)) };
    const base: MedsensInput = {
      variables: names.map((k) => ({ name: k, indicators: [k] })),
      x: 'x',
      m: 'm',
      y: 'y',
      covariates: ['c1', 'c2'],
      rhoBy: 0.1,
      eps: 1e-8,
      confidence: 0.95,
      seed: 5,
      factors: [],
      mediatorModel: 'linear',
      outcomeModel: 'probit',
      robustSE: false,
      sims: 50,
    };
    const echoed = ['factors', 'mediatorModel', 'outcomeModel', 'robustSE', 'sims', 'printed'];
    const b = computed(await medsensR(d, base), echoed);
    for (const over of [
      { robustSE: true },
      { sims: 60 },
      { factors: ['c1'] },
      { outcomeModel: 'linear' },
    ] as Partial<MedsensInput>[])
      expect(
        computed(await labelled(over, medsensR(d, { ...base, ...over })), echoed),
        JSON.stringify(over),
      ).not.toBe(b);
    // a probit mediator needs a 0/1 mediator: here M is continuous, which R refuses
    await expect(
      medsensR(d, { ...base, mediatorModel: 'probit', outcomeModel: 'linear' }),
    ).rejects.toThrow(/coded 0\/1/);
  }, 900_000);

  it('Abadie–Imbens matching: distance, matches, exact matching, bias adjustment, variance matches and estimand', async () => {
    // A 0/1 treatment that depends on two continuous covariates and a binary one; the outcome on all three.
    const z = normal(uniform(31));
    const n = 300;
    const cols: number[][] = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      const b = i % 2;
      const x1 = z();
      const x2 = 2 * z() + 0.5 * x1;
      const t = 0.6 * x1 - 0.3 * x2 + 0.5 * b + z() > 0 ? 1 : 0;
      const y = 1 + 0.8 * t + x1 + 0.4 * x2 * x2 + b + z();
      [t, x1, x2, b, y].forEach((v, j) => cols[j].push(v));
    }
    const d: Dataset = {
      names: ['t', 'x1', 'x2', 'b', 'y'],
      cols: cols.map((c) => Float64Array.from(c)),
    };
    const base: MatchInput = {
      treatment: 't',
      covariates: ['x1', 'x2', 'b'],
      outcome: 'y',
      method: 'nnmatch',
      distance: 'glm',
      estimand: 'ATE',
      ratio: 1,
      caliper: null,
      replace: true,
      seed: 1,
      confidence: 0.95,
      metric: 'mahalanobis',
      exact: [],
      biasAdjust: [],
      varianceMatches: 2,
    };
    const effect = async (over: Partial<MatchInput>) => {
      const r = await labelled(over, matchR(d, { ...base, ...over }));
      return r.effect!;
    };
    const b0 = await effect({});
    const flips: Partial<MatchInput>[] = [
      { metric: 'ivariance' },
      { metric: 'euclidean' },
      { ratio: 3 },
      { biasAdjust: ['x1', 'x2'] },
      { estimand: 'ATT' },
      { estimand: 'ATC' },
    ];
    for (const f of flips) {
      const e = await effect(f);
      expect(e.est, JSON.stringify(f)).not.toBeCloseTo(b0.est, 8);
    }
    // Exact matching on b: under the Mahalanobis distance b's unit difference already keeps the matches within b, so
    // the flip is made under the Euclidean distance, where b counts for little beside x2 (SD about 2).
    const euclid = await effect({ metric: 'euclidean' });
    const exact = await effect({ metric: 'euclidean', exact: ['b'] });
    expect(exact.est).not.toBeCloseTo(euclid.est, 8);
    // The variance's matches change only the standard error.
    const h = await effect({ varianceMatches: 4 });
    expect(h.est).toBeCloseTo(b0.est, 12);
    expect(h.se).not.toBeCloseTo(b0.se, 8);
    const lvl = await effect({ confidence: 0.9 });
    expect(lvl.ciHigh - lvl.ciLow).toBeLessThan(b0.ciHigh - b0.ciLow);
  }, 900_000);
});
