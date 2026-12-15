// What one bootstrap draw is, recomputed independently of runRange: the estimate on the cases the
// draw's seed picks (PLS, CB-SEM with its estimator, the test of exact fit), each parameter under
// its own key and label; the studentized draw's inner standard error; progress and cancellation;
// and the edges of summarise() and mergeBootstrap() (ties at the estimate, clamped bias correction,
// no acceleration, too few draws). Cases the core mutation run (stryker.engine-core) showed no
// test would notice.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bootstrapCb,
  fitTestPls,
  KEEP_INADMISSIBLE_NOTE,
  mergeBootstrap,
  pathChains,
  rotateToImplied,
  runRange,
  sampleIndices,
  sampleSeed,
  summarise,
  type RangePart,
} from './bootstrap';
import { estimateCb, type CbEstimator } from './cbsem';
import { parseCsv } from './dataset';
import { estimatePls } from './pls';
import { bootQuantile, pnorm, qnorm } from './stats';
import type { Dataset, ModelSpec } from './types';

const mobi = parseCsv(readFileSync(join(__dirname, '__fixtures__', 'mobi.csv'), 'utf8')).dataset;
const hs = parseCsv(
  readFileSync(
    join(__dirname, '__fixtures__', 'validation', 'data', 'holzinger_swineford.csv'),
    'utf8',
  ),
).dataset;

const plsSpec: ModelSpec = {
  constructs: [
    { name: 'Image', mode: 'A', indicators: ['IMAG1', 'IMAG2', 'IMAG3'] },
    { name: 'Satisfaction', mode: 'A', indicators: ['CUSA1', 'CUSA2'] },
    { name: 'Loyalty', mode: 'A', indicators: ['CUSL1', 'CUSL2'] },
  ],
  paths: [
    { from: 'Image', to: 'Satisfaction' },
    { from: 'Satisfaction', to: 'Loyalty' },
    { from: 'Image', to: 'Loyalty' },
  ],
};
const cbSpec: ModelSpec = {
  constructs: [
    { name: 'visual', type: 'factor', mode: 'A', indicators: ['x1', 'x2', 'x3'] },
    { name: 'textual', type: 'factor', mode: 'A', indicators: ['x4', 'x5', 'x6'] },
    { name: 'speed', type: 'factor', mode: 'A', indicators: ['x7', 'x8', 'x9'] },
  ],
  paths: [
    { from: 'visual', to: 'textual' },
    { from: 'textual', to: 'speed' },
    { from: 'visual', to: 'speed' },
  ],
};

/** The data set of the cases idx picks (only the variables the model uses, none missing). */
const casesOf = (data: Dataset, idx: ArrayLike<number>): Dataset => ({
  names: data.names,
  cols: data.cols.map((c) => Float64Array.from(idx, (r) => c[r])),
});

/** Every PLS bootstrap parameter of `r`, in the job's order. */
function plsValues(r: ReturnType<typeof estimatePls>) {
  const [img, sat, loy] = [0, 1, 2];
  return [
    r.pathCoef[img][sat],
    r.pathCoef[img][loy],
    r.pathCoef[sat][loy],
    r.totalEffects[img][loy],
    r.totalEffects[img][loy] - r.pathCoef[img][loy],
    r.pathCoef[img][sat] * r.pathCoef[sat][loy],
    ...r.indicators.flatMap((_, k) => [r.loadings[k], r.weights[k]]),
    r.rSquared[sat]!,
    r.rSquared[loy]!,
  ];
}

describe('a PLS bootstrap draw', () => {
  it('lists every parameter under its key, group and label', () => {
    const part = runRange({
      job: 'pls',
      data: mobi,
      spec: plsSpec,
      options: {},
      seed: 1,
      start: 0,
      end: 0,
    });
    const indicator = (name: string, c: string) => [
      { key: `loading:${name}`, group: 'loading', label: `${c} → ${name}` },
      { key: `weight:${name}`, group: 'weight', label: `${name} → ${c}` },
    ];
    expect(part.params).toStrictEqual([
      { key: 'path:Image:Satisfaction', group: 'path', label: 'Image → Satisfaction' },
      { key: 'path:Image:Loyalty', group: 'path', label: 'Image → Loyalty' },
      { key: 'path:Satisfaction:Loyalty', group: 'path', label: 'Satisfaction → Loyalty' },
      { key: 'total:Image:Loyalty', group: 'total', label: 'Image → Loyalty' },
      { key: 'indirect:Image:Loyalty', group: 'indirect', label: 'Image → Loyalty' },
      {
        key: 'specific:Image:Satisfaction:Loyalty',
        group: 'specific',
        label: 'Image → Satisfaction → Loyalty',
      },
      ...indicator('IMAG1', 'Image'),
      ...indicator('IMAG2', 'Image'),
      ...indicator('IMAG3', 'Image'),
      ...indicator('CUSA1', 'Satisfaction'),
      ...indicator('CUSA2', 'Satisfaction'),
      ...indicator('CUSL1', 'Loyalty'),
      ...indicator('CUSL2', 'Loyalty'),
      { key: 'r2:Satisfaction', group: 'r2', label: 'Satisfaction' },
      { key: 'r2:Loyalty', group: 'r2', label: 'Loyalty' },
    ]);
    plsValues(estimatePls(mobi, plsSpec)).forEach((v, p) =>
      expect(part.originals[p], part.params[p].key).toBeCloseTo(v, 12),
    );
  });

  it('is the estimate on the cases its seed picks', () => {
    const part = runRange({
      job: 'pls',
      data: mobi,
      spec: plsSpec,
      options: {},
      seed: 5,
      start: 3,
      end: 5,
    });
    for (let k = 0; k < 2; k++) {
      const idx = sampleIndices(5, 3 + k, mobi.cols[0].length);
      plsValues(estimatePls(casesOf(mobi, idx), plsSpec)).forEach((v, p) =>
        expect(part.draws[p][k], `${part.params[p].key} draw ${k}`).toBeCloseTo(v, 10),
      );
    }
  });

  it('studentized: its distance from the estimate over the SD of its own inner resamples', () => {
    const inner = 3;
    const part = runRange({
      job: 'pls',
      data: mobi,
      spec: plsSpec,
      options: {},
      seed: 9,
      start: 2,
      end: 4,
      innerSamples: inner,
    });
    const n = mobi.cols[0].length;
    for (let k = 0; k < 2; k++) {
      const outer = sampleIndices(9, 2 + k, n);
      const draw = plsValues(estimatePls(casesOf(mobi, outer), plsSpec));
      const inners = Array.from({ length: inner }, (_, b) => {
        const idx = sampleIndices(sampleSeed(9, 2 + k + 1), b, n);
        return plsValues(
          estimatePls(
            casesOf(
              mobi,
              Array.from(idx, (i) => outer[i]),
            ),
            plsSpec,
          ),
        );
      });
      draw.forEach((v, p) => {
        const u = inners.map((x) => x[p]);
        const m = u.reduce((s, x) => s + x, 0) / u.length;
        const se = Math.sqrt(u.reduce((s, x) => s + (x - m) ** 2, 0) / (u.length - 1));
        expect(part.studentized![p][k], `${part.params[p].key} draw ${k}`).toBeCloseTo(
          (v - part.originals[p]) / se,
          8,
        );
      });
    }
    // two inner resamples are enough for a standard error; one is not
    const two = runRange({
      job: 'pls',
      data: mobi,
      spec: plsSpec,
      options: {},
      seed: 9,
      start: 2,
      end: 3,
      innerSamples: 2,
    });
    expect(two.studentized![0][0]).toEqual(expect.any(Number));
    expect(Number.isFinite(two.studentized![0][0])).toBe(true);
    const one = runRange({
      job: 'pls',
      data: mobi,
      spec: plsSpec,
      options: {},
      seed: 9,
      start: 2,
      end: 3,
      innerSamples: 1,
    });
    expect(one.studentized).toBeUndefined();
  });

  it('progress every tenth draw and at the end; cancellation in the draws and in the jackknife', () => {
    const calls: [number, number][] = [];
    runRange(
      { job: 'pls', data: mobi, spec: plsSpec, options: {}, seed: 1, start: 0, end: 25 },
      { onProgress: (done, total) => calls.push([done, total]) },
    );
    expect(calls).toEqual([
      [10, 25],
      [20, 25],
      [25, 25],
    ]);
    const nine: [number, number][] = [];
    runRange(
      { job: 'pls', data: mobi, spec: plsSpec, options: {}, seed: 1, start: 0, end: 9 },
      { onProgress: (done, total) => nine.push([done, total]) },
    );
    expect(nine).toEqual([[9, 9]]);
    // asked once per draw, then once per case of the jackknife
    let asked = 0;
    expect(() =>
      runRange(
        {
          job: 'pls',
          data: mobi,
          spec: plsSpec,
          options: {},
          seed: 1,
          start: 0,
          end: 3,
          jackknife: true,
        },
        { shouldCancel: () => ++asked > 5 },
      ),
    ).toThrow('Bootstrapping cancelled.');
    expect(asked).toBe(6);
  });

  it('the note on kept inadmissible draws says what keeping them does', () => {
    expect(KEEP_INADMISSIBLE_NOTE).toBe(
      'Kept: every bootstrap draw counts, including draws with a loading or reliability above 1. ' +
        'Where a draw’s reliability ρA comes out negative, the PLSc correction (which divides by √ρA) uses |ρA|, ' +
        'as cSEM and matrixpls do (seminr refuses such samples). ' +
        'Only bootstrap draws are treated this way: the estimate itself stops with an error when a ρA is negative. ' +
        'Intervals can become very wide.',
    );
  });
});

describe('specific indirect effects', () => {
  it('every chain depth first, at most 500', () => {
    /** Every path i → j with i < j among J constructs. */
    const complete = (J: number) =>
      Array.from({ length: J }, (_, i) => Array.from({ length: J }, (_, j) => i < j));
    expect(pathChains(complete(4))).toEqual([
      [0, 1, 2],
      [0, 1, 2, 3],
      [0, 1, 3],
      [0, 2, 3],
      [1, 2, 3],
    ]);
    // 2^10 − 1 − 10 − 45 = 968 chains of ten constructs: the first 500 of them
    const chains = pathChains(complete(10));
    expect(chains).toHaveLength(500);
    expect(chains[0]).toEqual([0, 1, 2]);
  });
});

describe('a CB-SEM bootstrap draw', () => {
  const n = hs.cols[0].length;
  it('lists every standardised parameter under its key, group and label', () => {
    const part = runRange({
      job: 'cb',
      data: hs,
      spec: cbSpec,
      options: {},
      seed: 1,
      start: 0,
      end: 0,
    });
    const loadings = [
      ['visual', ['x1', 'x2', 'x3']],
      ['textual', ['x4', 'x5', 'x6']],
      ['speed', ['x7', 'x8', 'x9']],
    ].flatMap(([c, xs]) =>
      (xs as string[]).map((x) => ({
        key: `loading:${x}`,
        group: 'loading',
        label: `${c} → ${x}`,
      })),
    );
    expect(part.params).toStrictEqual([
      { key: 'path:visual:textual', group: 'path', label: 'visual → textual' },
      { key: 'path:visual:speed', group: 'path', label: 'visual → speed' },
      { key: 'path:textual:speed', group: 'path', label: 'textual → speed' },
      { key: 'total:visual:speed', group: 'total', label: 'visual → speed' },
      { key: 'indirect:visual:speed', group: 'indirect', label: 'visual → speed' },
      ...loadings,
      { key: 'r2:textual', group: 'r2', label: 'textual' },
      { key: 'r2:speed', group: 'r2', label: 'speed' },
    ]);
  });

  it.each(['ML', 'GLS'] as CbEstimator[])(
    '%s: the standardised estimate on the cases its seed picks',
    (estimator) => {
      const part = runRange({
        job: 'cb',
        data: hs,
        spec: cbSpec,
        options: {},
        estimator,
        seed: 4,
        start: 7,
        end: 8,
      });
      const values = (r: ReturnType<typeof estimateCb>) => [
        r.stdPaths[0][1],
        r.stdPaths[0][2],
        r.stdPaths[1][2],
        r.stdTotal[0][2],
        r.stdIndirect[0][2],
        ...r.stdLoadings,
        r.r2Constructs[1]!,
        r.r2Constructs[2]!,
      ];
      values(estimateCb(hs, cbSpec, 'casewise', estimator)).forEach((v, p) =>
        expect(part.originals[p], part.params[p].key).toBeCloseTo(v, 5),
      );
      const draw = estimateCb(casesOf(hs, sampleIndices(4, 7, n)), cbSpec, 'casewise', estimator);
      values(draw).forEach((v, p) =>
        expect(part.draws[p][0], part.params[p].key).toBeCloseTo(v, 5),
      );
    },
  );

  it('bootstrapCb: ML unless told otherwise', () => {
    const bopts = { samples: 4, seed: 2, confidence: 0.9 };
    const deflt = bootstrapCb(hs, cbSpec, 'casewise', bopts);
    const ml = bootstrapCb(hs, cbSpec, 'casewise', bopts, {}, 'ML');
    const gls = bootstrapCb(hs, cbSpec, 'casewise', bopts, {}, 'GLS');
    expect(deflt).toStrictEqual(ml);
    expect(gls.stats[0].mean).not.toBeCloseTo(ml.stats[0].mean, 6);
  });

  it('needs raw data', () => {
    const cols = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9'].map(
      (x) => hs.cols[hs.names.indexOf(x)],
    );
    const S = cols.map((a) => {
      const ma = a.reduce((s, v) => s + v, 0) / n;
      return cols.map((b) => {
        const mb = b.reduce((s, v) => s + v, 0) / n;
        return a.reduce((s, v, r) => s + (v - ma) * (b[r] - mb), 0) / (n - 1);
      });
    });
    const matrix: Dataset = {
      names: ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9'],
      cols: [],
      moments: { S, n },
    };
    expect(() =>
      runRange({ job: 'cb', data: matrix, spec: cbSpec, options: {}, seed: 1, start: 0, end: 1 }),
    ).toThrow('Bootstrapping needs raw data; this dataset is a covariance matrix.');
  });
});

describe('the bootstrap test of exact fit', () => {
  it('draws each discrepancy of both models under its key; the observed ones as originals', () => {
    const part = runRange({
      job: 'fittest',
      data: mobi,
      spec: plsSpec,
      options: {},
      seed: 1,
      start: 0,
      end: 1,
    });
    const keys = ['saturated', 'estimated'].flatMap((w) =>
      ['srmr', 'dULS', 'dG'].map((d) => ({ key: `${w}:${d}`, group: 'r2', label: `${w} ${d}` })),
    );
    expect(part.params).toStrictEqual(keys);
    const o = part.observed!;
    expect(part.originals).toEqual([
      o.saturated.srmr,
      o.saturated.dULS,
      o.saturated.dG,
      o.estimated.srmr,
      o.estimated.dULS,
      o.estimated.dG,
    ]);
    const fit = fitTestPls(mobi, plsSpec, {}, { samples: 3, seed: 1 });
    expect(fit.samples).toBe(3);
    expect(fit.observed).toStrictEqual(o);
  });

  it('refuses sampling weights, and names the matrix that is not positive definite', () => {
    expect(() =>
      runRange({
        job: 'fittest',
        data: mobi,
        spec: { ...plsSpec, weights: 'CUSL3' },
        options: {},
        seed: 1,
        start: 0,
        end: 1,
      }),
    ).toThrow(
      'The test of exact fit is not available with sampling weights (its bootstrap is unweighted).',
    );
    const I = [
      [1, 0],
      [0, 1],
    ];
    const Z = [Float64Array.from([1, -1, 0]), Float64Array.from([0, 1, -1])];
    expect(() =>
      rotateToImplied(Z, I, [
        [1, 1],
        [1, 1],
      ]),
    ).toThrow(
      'The model model-implied correlation matrix is not positive definite; the fit test is unavailable.',
    );
  });
});

describe('summarise', () => {
  // R: boot.ci-style BCa by hand (as R/boot.R boot_summary) on these draws, with L = mean(jack) − jack
  const v = [0.1, 0.3, 0.2, 0.5, 0.4, 0.3, 0.35, 0.15, 0.3, 0.45];
  const jack = [0.28, 0.31, 0.29, 0.32, 0.3, 0.27, 0.33, 0.3, 0.26, 0.34];

  it('draws equal to the estimate are not below it; p from t with draws − 1 df (R)', () => {
    const s = summarise(v, 0.3, 0.9, 2, jack);
    expect(s.sd).toBeCloseTo(0.127910559028999, 14);
    expect(s.t).toBeCloseTo(2.345388858256693, 13);
    expect(s.p).toBeCloseTo(4.363343253800916e-2, 14);
    expect(s.ciLow).toBeCloseTo(0.1, 14);
    expect(s.ciHigh).toBeCloseTo(0.398332338528336, 14);
    expect(summarise(v, 0.3, 0.9, 1, jack).p).toBeCloseTo(2.181671626900458e-2, 14);
    const perc = summarise(v, 0.3, 0.9);
    expect([perc.ciLow, perc.ciHigh]).toEqual([0.1, 0.5]);
    // failed jackknife fits (NaN) are left out: a skewed jackknife accelerates with or without them
    const skewed = [...jack.slice(0, 9), 0.45];
    const accelerated = summarise(v, 0.3, 0.9, 2, skewed);
    expect(accelerated.ciHigh).not.toBeCloseTo(s.ciHigh, 6);
    const withFailed = summarise(v, 0.3, 0.9, 2, [...skewed, NaN]);
    expect([withFailed.ciLow, withFailed.ciHigh]).toEqual([accelerated.ciLow, accelerated.ciHigh]);
  });

  it('every draw on one side: the bias correction stops at n/(n + 1) (1/(n + 1))', () => {
    const draws = [1, 2, 3, 4];
    const flat = [1, 1, 1, 1]; // no acceleration: the jackknife does not vary
    const level = (p: number) => {
      const z0 = qnorm(p);
      return [pnorm(2 * z0 + qnorm(0.05)), pnorm(2 * z0 + qnorm(0.95))];
    };
    const at = (p: number) => bootQuantile(Float64Array.from(draws), p);
    const above = summarise(draws, 10, 0.9, 2, flat);
    const [aLo, aHi] = level(4 / 5);
    expect(above.ciLow).toBeCloseTo(at(aLo), 12);
    expect(above.ciHigh).toBeCloseTo(at(aHi), 12);
    const below = summarise(draws, 0, 0.9, 2, flat);
    const [bLo, bHi] = level(1 / 5);
    expect(below.ciLow).toBeCloseTo(at(bLo), 12);
    expect(below.ciHigh).toBeCloseTo(at(bHi), 12);
    expect(Number.isFinite(above.ciLow) && Number.isFinite(below.ciHigh)).toBe(true);
  });

  it('draws that hardly vary around a large mean have no test', () => {
    const s = summarise([1e6, 1e6 + 1e-7, 1e6 - 1e-7, 1e6], 1e6, 0.95);
    expect(s.sd).toBeGreaterThan(0);
    expect(s.t).toBeNaN();
    expect(s.p).toBeNaN();
    expect(summarise([0, 0, 0], 0.5, 0.95).t).toBeNaN();
  });
});

describe('mergeBootstrap', () => {
  const meta = [
    { key: 'a', group: 'path' as const, label: 'a' },
    { key: 'b', group: 'path' as const, label: 'b' },
  ];
  const part = (start: number, a: number[], b: number[], extra: Partial<RangePart> = {}) => ({
    start,
    params: meta,
    originals: [0.5, 0.2],
    draws: [Float64Array.from(a), Float64Array.from(b)],
    ...extra,
  });

  it('a draw that failed for one parameter is left out for all; two usable draws are needed', () => {
    const res = mergeBootstrap([part(0, [0.4, 0.6, 0.5, NaN], [0.1, NaN, 0.3, 0.2])], 0.9);
    expect(res.samples).toBe(2);
    expect(res.failed).toBe(2);
    expect(res.stats[0].mean).toBeCloseTo(0.45, 14);
    expect(res.stats[1].mean).toBeCloseTo(0.2, 14);
    expect('tails' in res).toBe(false);
    expect(mergeBootstrap([part(0, [0.4, 0.6], [0.1, 0.3])], 0.9, { tails: 1 }).tails).toBe(1);
    expect(() => mergeBootstrap([part(0, [0.4, NaN], [0.1, 0.3])], 0.9)).toThrow(
      'Too few bootstrap samples could be estimated.',
    );
  });

  it('studentized only when every range has its studentized draws, each parameter with two or more', () => {
    const t = (a: number[], b: number[]) => ({
      studentized: [Float64Array.from(a), Float64Array.from(b)],
    });
    const draws = [0.4, 0.6, 0.5, 0.45];
    const both = mergeBootstrap(
      [
        part(0, draws.slice(0, 2), draws.slice(0, 2), t([1, -1], [NaN, NaN])),
        part(2, draws.slice(2), draws.slice(2), t([0.5, -0.5], [0.3, NaN])),
      ],
      0.9,
    );
    expect(both.interval).toBe('studentized');
    // a: four finite t; b: one, so b keeps its percentile interval
    const perc = summarise(draws, 0.2, 0.9);
    expect([both.stats[1].ciLow, both.stats[1].ciHigh]).toEqual([perc.ciLow, perc.ciHigh]);
    expect(both.stats[0].ciLow).not.toBe(summarise(draws, 0.5, 0.9).ciLow);
    // exactly two finite t are enough
    const two = mergeBootstrap(
      [part(0, draws, draws, t([1, -1, NaN, NaN], [0.2, -0.2, NaN, NaN]))],
      0.9,
    );
    const sd = summarise(draws, 0.2, 0.9).sd;
    expect(two.stats[1].ciLow).toBeCloseTo(0.2 - 0.2 * sd, 12);
    expect(two.stats[1].ciHigh).toBeCloseTo(0.2 + 0.2 * sd, 12);
    const mixed = mergeBootstrap(
      [
        part(0, draws.slice(0, 2), draws.slice(0, 2), t([1, -1], [1, -1])),
        part(2, draws.slice(2), draws.slice(2)),
      ],
      0.9,
    );
    expect(mixed.interval).toBeUndefined();
    expect(mixed.stats[0].ciLow).toBe(summarise(draws, 0.5, 0.9).ciLow);
  });
});

// Cases the core mutation hand-check (scripts/mutation/staticMutants.mjs) showed no test would notice.
describe('bootstrap jobs: missing data and draws that do not converge', () => {
  // (Holzinger–Swineford with three values of x1 missing)
  const holes: Dataset = {
    ...hs,
    cols: hs.cols.map((c, j) =>
      hs.names[j] === 'x1' ? c.map((v, r) => (r % 100 === 5 ? NaN : v)) : c,
    ),
  };
  const cbDraw = (options: object) =>
    runRange({ job: 'cb', data: holes, spec: cbSpec, options, seed: 3, start: 0, end: 2 });

  it('CB-SEM: incomplete cases are deleted by default (mean replacement is not used), as in the estimate', () => {
    const deflt = cbDraw({});
    expect(deflt.draws).toStrictEqual(cbDraw({ missing: 'casewise' }).draws);
    expect(deflt.draws).toStrictEqual(cbDraw({ missing: 'mean' }).draws);
    expect(deflt.originals[0]).toBeCloseTo(
      estimateCb(holes, cbSpec, 'casewise', 'ML').stdPaths[0][1],
      10,
    );
  });

  it('a draw whose estimation does not converge fails (PLS and the test of exact fit)', () => {
    for (const job of ['pls', 'fittest'] as const) {
      const part = runRange({
        job,
        data: mobi,
        spec: plsSpec,
        options: { maxIter: 1 },
        seed: 1,
        start: 0,
        end: 2,
      });
      expect(part.draws.flatMap((d) => [...d]).every(Number.isNaN), job).toBe(true);
    }
  });
});
