// Every option of the discriminant, canonical correlation, loglinear and ARIMA cards reaches R and changes what it
// computes: each option is flipped on its own and the result, without the fields that only echo the options back,
// must differ from the base run's. An option the R function silently ignored would leave the result unchanged.
// Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import {
  cancorrR,
  discrimR,
  loglinearR,
  type DiscrimInput,
  type LoglinearInput,
} from './multivariate';
import { arimaR, type ArimaInput } from './timeseries';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** The result as JSON without the echoed options and the bookkeeping. */
function computed(r: object, echoed: string[]): string {
  const drop = new Set([...echoed, 'engine', 'warnings']);
  return JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !drop.has(k))));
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
});
