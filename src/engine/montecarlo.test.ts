import { describe, expect, it } from 'vitest';
import { estimateCb } from './cbsem';
import { mulberry32 } from './stats';
import {
  DENSITY_POINTS,
  ciTruth,
  designParameters,
  estimatorRuns,
  kernelDensity,
  parcelingError,
  mcParameters,
  mcTasks,
  replicationSeed,
  runMcTask,
  summariseMc,
  THIN_BOOT,
  thinBootstrap,
  categorise,
  indicatorThresholds,
  ordinalThresholds,
  type McPart,
  withMissing,
  type McDesign,
  threeFormBlocks,
  threeFormShare,
  waveBlocks,
  waveMaxSkip,
  drawWaves,
  waveShare,
  missingBlocks,
  type McMissing,
  type McOrdinal,
} from './montecarlo';
import {
  buildPopulation,
  generateData,
  specFromPopulation,
  type PopulationSpec,
} from './population';
import { bandwidthNrd0 } from './stats';

const pop: PopulationSpec = {
  constructs: [
    { name: 'X', type: 'factor', indicators: ['x1', 'x2', 'x3'], loadings: [0.8, 0.75, 0.7] },
    { name: 'M', type: 'factor', indicators: ['m1', 'm2', 'm3'], loadings: [0.8, 0.7, 0.75] },
    { name: 'Y', type: 'factor', indicators: ['y1', 'y2', 'y3'], loadings: [0.75, 0.8, 0.7] },
  ],
  // X → Y is truly zero: its rejection rate is the Type I error rate.
  paths: [
    { from: 'X', to: 'M', value: 0.4 },
    { from: 'M', to: 'Y', value: 0.3 },
    { from: 'X', to: 'Y', value: 0 },
  ],
  exoCor: [],
};
const run = (design: McDesign, chunks: number) =>
  summariseMc(
    design,
    mcTasks(design, chunks).map((t) => runMcTask(t)),
  );
const row = (rows: ReturnType<typeof summariseMc>, est: string, key: string, n?: number) =>
  rows.find((r) => r.estimator === est && r.param.key === key && (n === undefined || r.n === n))!;

describe('Monte Carlo simulation', () => {
  it('gives identical results however replications are split', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [120],
      replications: 12,
      seed: 5,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 200,
    };
    expect(run(design, 3)).toEqual(run(design, 1));
  });

  it('CB-ML: unbiased, nominal coverage, high power, Type I ≈ α', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [400],
      replications: 200,
      seed: 11,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 500,
    };
    const rows = run(design, 1);
    const xm = row(rows, 'ML', 'path:X:M');
    expect(xm.reps).toBe(200);
    expect(Math.abs(xm.relBias!)).toBeLessThan(0.03);
    expect(xm.coverage!).toBeGreaterThan(0.9);
    expect(xm.coverage!).toBeLessThan(0.99);
    expect(xm.rejection!).toBeGreaterThan(0.99);
    const xy = row(rows, 'ML', 'path:X:Y');
    expect(xy.param.value).toBe(0);
    expect(xy.relBias).toBeNull();
    expect(xy.rejection!).toBeGreaterThan(0.01);
    expect(xy.rejection!).toBeLessThan(0.1);
    // Monte Carlo CI for the indirect effect.
    const ind = row(rows, 'ML', 'indirect:X:Y');
    expect(ind.param.value).toBeCloseTo(0.12, 12);
    expect(ind.coverage!).toBeGreaterThan(0.88);
    expect(ind.rejection!).toBeGreaterThan(0.9);
  });

  it('PLS is attenuated on common-factor data, PLSc is not (estimator comparison)', () => {
    const design: McDesign = {
      population: pop,
      estimators: [
        { id: 'PLS', method: 'pls', consistent: false },
        { id: 'PLSc', method: 'pls', consistent: true },
      ],
      sampleSizes: [500],
      replications: 80,
      seed: 3,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 2);
    expect(row(rows, 'PLS', 'path:X:M').relBias!).toBeLessThan(-0.1);
    expect(Math.abs(row(rows, 'PLSc', 'path:X:M').relBias!)).toBeLessThan(0.04);
    expect(row(rows, 'PLS', 'path:X:M').coverage).toBeNull();
  });

  it('power grows with sample size (PLS with bootstrap inference)', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'PLS', method: 'pls', consistent: false }],
      sampleSizes: [40, 200],
      replications: 40,
      seed: 9,
      alpha: 0.05,
      bootSamples: 60,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    expect(row(rows, 'PLS', 'path:M:Y', 200).rejection!).toBeGreaterThan(
      row(rows, 'PLS', 'path:M:Y', 40).rejection!,
    );
  });

  it('sets the mean bootstrap SE against the SD of the estimates (PLS with bootstrap only)', () => {
    const design: McDesign = {
      population: pop,
      estimators: [
        { id: 'PLS', method: 'pls', consistent: false },
        { id: 'ML', method: 'cb', estimator: 'ML' },
      ],
      sampleSizes: [300],
      replications: 40,
      seed: 4,
      alpha: 0.05,
      bootSamples: 100,
      mcDraws: 0,
    };
    const parts = mcTasks(design, 1).map((t) => runMcTask(t));
    const rows = summariseMc(design, parts);
    const pls = row(rows, 'PLS', 'path:X:M');
    // (every replication of a bootstrapped path has its bootstrap SE)
    const pi = designParameters(design, buildPopulation(pop)).findIndex(
      (p) => p.key === 'path:X:M',
    );
    expect(Array.from(parts[0].se![0][pi]).every(Number.isFinite)).toBe(true);
    // At N = 300 with loadings .7 to .8 the bootstrap gets the sampling variability about right.
    expect(pls.seRatio!).toBeGreaterThan(0.75);
    expect(pls.seRatio!).toBeLessThan(1.3);
    // CB-SEM has no bootstrap draws here: no ratio.
    expect(row(rows, 'ML', 'path:X:M').seRatio).toBeUndefined();
    // PLS composites are always admissible: every draw kept, no thin bootstrap; CB-SEM has no count.
    expect(Array.from(parts[0].kept![0]).every((c) => c === 100)).toBe(true);
    expect(Array.from(parts[0].kept![1]).every(Number.isNaN)).toBe(true);
    expect(pls.thinBoot).toBe(0);
    expect(pls.keptMedian).toBe(100);
    expect(row(rows, 'ML', 'path:X:M').thinBoot).toBeUndefined();
    // Without bootstrap samples, PLS has none either.
    const plain = summariseMc(
      { ...design, bootSamples: 0 },
      mcTasks({ ...design, bootSamples: 0 }, 1).map((t) => runMcTask(t)),
    );
    expect(row(plain, 'PLS', 'path:X:M').seRatio).toBeUndefined();
  });

  it('computes the ratio from the parts: mean SE over the SD of the estimates', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'PLS', method: 'pls', consistent: false }],
      sampleSizes: [100],
      replications: 4,
      seed: 1,
      alpha: 0.05,
      bootSamples: 50,
      mcDraws: 0,
    };
    const keys = designParameters(design, buildPopulation(pop)).map((p) => p.key);
    const of = (values: number[]) => [
      keys.map((k) =>
        k === 'path:X:M' ? Float64Array.from(values) : new Float64Array(4).fill(NaN),
      ),
    ];
    const part = {
      n: 100,
      start: 0,
      est: of([0.3, 0.4, 0.5, 0.4]),
      lo: of([NaN, NaN, NaN, NaN]),
      hi: of([NaN, NaN, NaN, NaN]),
      sig: of([NaN, NaN, NaN, NaN]),
      se: of([0.1, 0.1, 0.12, NaN]),
      truthCI: [keys.map(() => NaN)],
      proper: [new Float64Array([1, 1, 1, 1])],
      kept: [new Float64Array([50, 12, 49, 3])],
    };
    // Thin: fewer than THIN_BOOT draws kept, or below that many samples fewer than all (50 here): 3 of 4.
    const thin = row(summariseMc(design, [part]), 'PLS', 'path:X:M');
    expect(thin.thinBoot).toBeCloseTo(0.75, 12);
    expect(thin.keptMedian).toBe(30.5);
    const sd = Math.sqrt(((0.3 - 0.4) ** 2 + (0.5 - 0.4) ** 2) / 3);
    expect(row(summariseMc(design, [part]), 'PLS', 'path:X:M').seRatio).toBeCloseTo(
      0.32 / 3 / sd,
      12,
    );
  });
});

describe('precision and admissibility', () => {
  it('reports the mean CI width, standardised for CB-SEM, shrinking with √n', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [200, 800],
      replications: 100,
      seed: 3,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    const small = row(rows, 'ML', 'path:X:M', 200);
    const large = row(rows, 'ML', 'path:X:M', 800);
    // A Wald interval is about 2 · 1.96 standard errors wide, the SE close to the empirical SD.
    expect(small.width! / (2 * 1.96 * small.sd)).toBeGreaterThan(0.8);
    expect(small.width! / (2 * 1.96 * small.sd)).toBeLessThan(1.25);
    expect(small.width! / large.width!).toBeGreaterThan(1.8);
    expect(small.width! / large.width!).toBeLessThan(2.2);
    // No interval for the χ² test, none without Monte Carlo draws for the indirect effect.
    expect(row(rows, 'ML', 'fit:chisq', 200).width).toBeNull();
    expect(row(rows, 'ML', 'indirect:X:Y', 200).width).toBeNull();
  });

  it('rescales a CB-SEM interval from the marker metric to the standardised one', () => {
    // Markers: X 0.8, M 0.5. The CI of X → M (true 0.4) is for β · 0.5 / 0.8 = 0.25.
    const markers: PopulationSpec = {
      constructs: [
        { name: 'X', type: 'factor', indicators: ['x1', 'x2', 'x3'], loadings: [0.8, 0.7, 0.7] },
        { name: 'M', type: 'factor', indicators: ['m1', 'm2', 'm3'], loadings: [0.5, 0.7, 0.7] },
      ],
      paths: [{ from: 'X', to: 'M', value: 0.4 }],
      exoCor: [],
    };
    const design: McDesign = {
      population: markers,
      estimators: [
        { id: 'ML', method: 'cb', estimator: 'ML' },
        { id: 'PLS', method: 'pls', consistent: false },
      ],
      sampleSizes: [100],
      replications: 2,
      seed: 1,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    // Two replications; the CI of X → M 0.1 and 0.3 wide in its own metric, nothing for the fit tests.
    const keys = designParameters(design, buildPopulation(markers)).map((p) => p.key);
    const perParam = (values: number[]) =>
      keys.map((k) =>
        k === 'path:X:M' ? Float64Array.from(values) : new Float64Array([NaN, NaN]),
      );
    const both = (values: number[]) => [perParam(values), perParam(values)];
    const truth = (v: number) => keys.map((k) => (k === 'path:X:M' ? v : NaN));
    const part = {
      n: 100,
      start: 0,
      est: both([0.4, 0.4]),
      lo: both([0.2, 0.1]),
      hi: both([0.3, 0.4]),
      sig: both([1, 1]),
      truthCI: [truth(0.25), truth(0.4)],
      proper: [new Float64Array([1, 1]), new Float64Array([1, 1])],
    };
    const rows = summariseMc(design, [part]);
    expect(row(rows, 'ML', 'path:X:M').width).toBeCloseTo(0.2 / (0.5 / 0.8), 12);
    expect(row(rows, 'PLS', 'path:X:M').width).toBeCloseTo(0.2, 12);
  });

  it('counts inadmissible PLSc solutions (weak loadings, small n); PLS composites never are', () => {
    const weak: PopulationSpec = {
      constructs: [
        { name: 'X', type: 'factor', indicators: ['x1', 'x2', 'x3'], loadings: [0.45, 0.4, 0.35] },
        { name: 'Y', type: 'factor', indicators: ['y1', 'y2', 'y3'], loadings: [0.45, 0.4, 0.35] },
      ],
      paths: [{ from: 'X', to: 'Y', value: 0.5 }],
      exoCor: [],
    };
    const design: McDesign = {
      population: weak,
      estimators: [
        { id: 'PLS', method: 'pls', consistent: false },
        { id: 'PLSc', method: 'pls', consistent: true },
      ],
      sampleSizes: [40],
      replications: 60,
      seed: 9,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    expect(row(rows, 'PLS', 'path:X:Y').improper).toBe(0);
    expect(row(rows, 'PLSc', 'path:X:Y').improper).toBeGreaterThan(0);
  });
});

describe('non-normal data and the model χ² test', () => {
  it('ML χ² over-rejects under heavy kurtosis; the Satorra–Bentler χ² (MLM) does not', () => {
    const design: McDesign = {
      population: { ...pop, skew: 2, kurtosis: 7 },
      estimators: [
        { id: 'ML', method: 'cb', estimator: 'ML' },
        { id: 'MLM', method: 'cb', estimator: 'MLM' },
      ],
      sampleSizes: [400],
      replications: 150,
      seed: 21,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 2);
    const ml = row(rows, 'ML', 'fit:chisq'),
      mlm = row(rows, 'MLM', 'fit:chisq');
    expect(ml.rejection!).toBeGreaterThan(0.2);
    expect(mlm.rejection!).toBeLessThan(0.12);
    expect(mlm.rejection!).toBeLessThan(ml.rejection!);
    // Point estimates are unaffected: both estimators give the same ML path estimates.
    expect(row(rows, 'ML', 'path:X:M').mean).toBeCloseTo(row(rows, 'MLM', 'path:X:M').mean, 10);
  });

  it('under normal data both χ² tests hold their level', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [400],
      replications: 150,
      seed: 22,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const r = row(run(design, 1), 'ML', 'fit:chisq');
    expect(r.rejection!).toBeLessThan(0.11);
    expect(r.bias).toBeNaN();
  });
});

describe('PLS variants', () => {
  const twoConstructs: PopulationSpec = {
    constructs: [
      { name: 'X', type: 'factor', indicators: ['x1', 'x2', 'x3'], loadings: [0.9, 0.6, 0.4] },
      { name: 'Y', type: 'factor', indicators: ['y1', 'y2', 'y3'], loadings: [0.9, 0.6, 0.4] },
    ],
    paths: [{ from: 'X', to: 'Y', value: 0.3 }],
    exoCor: [],
  };
  const once = (estimators: McDesign['estimators']) => {
    const design: McDesign = {
      population: twoConstructs,
      estimators,
      sampleSizes: [150],
      replications: 1,
      seed: 7,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const part = runMcTask({ design, n: 150, start: 0, end: 1 });
    const at = mcParameters(buildPopulation(twoConstructs), false).findIndex(
      (p) => p.key === 'path:X:Y',
    );
    return part.est.map((perParam) => perParam[at][0]);
  };

  it('composite reliability: PLS weights fall below the ideal, sum scores give the unit-weight value', () => {
    const design: McDesign = {
      population: twoConstructs,
      estimators: [
        { id: 'PLS', method: 'pls', consistent: false },
        { id: 'Sum scores', method: 'regression', dr: false },
        { id: 'ML', method: 'cb', estimator: 'ML' },
      ],
      sampleSizes: [100],
      replications: 30,
      seed: 3,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = summariseMc(design, [runMcTask({ design, n: 100, start: 0, end: 30 })]);
    const pls = row(rows, 'PLS', 'reliability:X');
    const sum = row(rows, 'Sum scores', 'reliability:X');
    const ideal = pls.param.value;
    expect(pls.param.unit).toBeLessThan(ideal);
    expect(pls.reps).toBe(30);
    expect(pls.mean).toBeLessThan(ideal);
    expect(pls.mean).toBeGreaterThan(pls.param.unit! - 0.1);
    expect(sum.mean).toBeCloseTo(pls.param.unit!, 12);
    expect(sum.sd).toBeCloseTo(0, 12);
    // (CB-SEM estimates no composites)
    expect(row(rows, 'ML', 'reliability:X')).toBeUndefined();
  });

  it('PLS measurement checks: loadings overstate AVE; only PLS estimators get the rows', () => {
    const design: McDesign = {
      population: twoConstructs,
      estimators: [
        { id: 'PLS', method: 'pls', consistent: false },
        { id: 'Sum scores', method: 'regression', dr: false },
      ],
      sampleSizes: [200],
      replications: 20,
      seed: 4,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = summariseMc(design, [runMcTask({ design, n: 200, start: 0, end: 20 })]);
    const ave = row(rows, 'PLS', 'validity:ave:X');
    // (loadings .9, .6, .4: population AVE .443 fails the .50 cutoff; PLS's loadings pass it more often)
    expect(ave.param.value).toBeCloseTo((0.81 + 0.36 + 0.16) / 3, 12);
    expect(ave.mean).toBeGreaterThan(ave.param.value);
    expect(ave.rejection).not.toBeNull();
    const htmt = row(rows, 'PLS', 'validity:htmt:X:Y');
    expect(Math.abs(htmt.mean - htmt.param.value)).toBeLessThan(0.1);
    expect(row(rows, 'PLS', 'validity:gof')).toBeDefined();
    expect(rows.some((r) => r.estimator === 'Sum scores' && r.param.kind === 'validity')).toBe(
      false,
    );
  });

  it('unit weights: the correlation of the two sum scores (regression on summed scales)', () => {
    const [estimate] = once([{ id: 'Sum', method: 'pls', consistent: false, mode: 'unit' }]);
    const data = generateData(buildPopulation(twoConstructs), 150, replicationSeed(7, 150, 0));
    const z = (c: Float64Array) => {
      const m = c.reduce((a, b) => a + b, 0) / c.length;
      const sd = Math.sqrt(c.reduce((a, b) => a + (b - m) ** 2, 0) / (c.length - 1));
      return Array.from(c, (v) => (v - m) / sd);
    };
    const sum = (names: string[]) => {
      const cols = names.map((n) => z(data.cols[data.names.indexOf(n)]));
      return Float64Array.from(cols[0], (_, i) => cols.reduce((a, c) => a + c[i], 0));
    };
    const [x, y] = [z(sum(['x1', 'x2', 'x3'])), z(sum(['y1', 'y2', 'y3']))];
    const r = x.reduce((a, v, i) => a + v * y[i], 0) / (x.length - 1);
    expect(estimate).toBeCloseTo(r, 10);
  });

  it('mode and inner scheme change the estimate; omitted they are mode A and path', () => {
    const [plain, modeA, modeB, centroid] = once([
      { id: 'PLS', method: 'pls', consistent: false },
      { id: 'A', method: 'pls', consistent: false, mode: 'A', scheme: 'path' },
      { id: 'B', method: 'pls', consistent: false, mode: 'B' },
      { id: 'C', method: 'pls', consistent: false, scheme: 'centroid' },
    ]);
    expect(modeA).toBeCloseTo(plain, 12);
    expect(Math.abs(modeB - modeA)).toBeGreaterThan(1e-4);
    // (two constructs: path and centroid weighting give the same inner proxies up to sign)
    expect(centroid).toBeCloseTo(plain, 6);
  });
});

describe('the distribution of the estimates', () => {
  // Rönkkö & Evermann (2013): a null path between two constructs. PLS weights capitalise on chance
  // correlations, which pushes the estimates away from 0 (a dip in the middle); sum scores do not.
  const nullPath: PopulationSpec = {
    constructs: [
      { name: 'A', type: 'factor', indicators: ['a1', 'a2', 'a3'], loadings: [0.8, 0.7, 0.6] },
      { name: 'B', type: 'factor', indicators: ['b1', 'b2', 'b3'], loadings: [0.8, 0.7, 0.6] },
    ],
    paths: [{ from: 'A', to: 'B', value: 0 }],
    exoCor: [],
  };
  const design: McDesign = {
    population: nullPath,
    estimators: [
      { id: 'PLS', method: 'pls', consistent: false },
      { id: 'Sum scores', method: 'pls', consistent: false, mode: 'unit' },
    ],
    sampleSizes: [50, 100],
    replications: 300,
    seed: 13,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
  };
  const rows = run(design, 2);

  it('is a histogram over one range per parameter, holding every estimate', () => {
    const ab = rows.filter((r) => r.param.key === 'path:A:B');
    const hs = ab.map((r) => r.hist!);
    expect(hs).toHaveLength(4);
    for (const [i, h] of hs.entries()) {
      expect(h.lo).toBe(hs[0].lo);
      expect(h.hi).toBe(hs[0].hi);
      // (every replication that gave an estimate)
      expect(h.counts.reduce((a, b) => a + b, 0) + h.below + h.above).toBe(300 - ab[i].failed);
      expect(h.lo).toBeLessThanOrEqual(0); // (the true value is inside)
      expect(h.hi).toBeGreaterThanOrEqual(0);
    }
  });

  it('shows PLS pushing a null effect away from 0, unlike sum scores', () => {
    const nearZero = (est: string) => {
      const h = row(rows, est, 'path:A:B', 50).hist!;
      const width = (h.hi - h.lo) / h.counts.length;
      return h.counts.reduce((a, c, b) => {
        const mid = h.lo + (b + 0.5) * width;
        return Math.abs(mid) < 0.05 ? a + c : a;
      }, 0);
    };
    expect(nearZero('PLS')).toBeLessThan(0.75 * nearZero('Sum scores'));
    // (and so a larger spread: the same data, a different estimator)
    expect(row(rows, 'PLS', 'path:A:B', 50).sd).toBeGreaterThan(
      row(rows, 'Sum scores', 'path:A:B', 50).sd,
    );
  });

  it('carries a kernel density reaching past the range as R draws it, down to 0, its area 1', () => {
    for (const r of rows.filter((x) => x.param.key === 'path:A:B')) {
      const h = r.hist!;
      expect(h.density).toHaveLength(DENSITY_POINTS);
      expect(h.densityLo!).toBeLessThan(h.lo);
      expect(h.densityHi!).toBeGreaterThan(h.hi);
      const step = (h.densityHi! - h.densityLo!) / (DENSITY_POINTS - 1);
      const area =
        h.density!.reduce((s, y, i) => s + (i && i < DENSITY_POINTS - 1 ? y : y / 2), 0) * step;
      expect(area).toBeGreaterThan(0.97);
      expect(area).toBeLessThan(1.01);
      const peak = Math.max(...h.density!);
      expect(h.density![0]).toBeLessThan(0.05 * peak);
      expect(h.density![DENSITY_POINTS - 1]).toBeLessThan(0.05 * peak);
    }
  });
});

describe('the kernel density', () => {
  // R: x <- c(-0.3, -0.12, 0.05, 0.1, 0.22, 0.4, 0.41, 0.9); bw.nrd0(x);
  // sapply(seq(-1, 1.5, length.out = 6), function(t) mean(dnorm(t, x, bw.nrd0(x))))
  const x = [-0.3, -0.12, 0.05, 0.1, 0.22, 0.4, 0.41, 0.9];

  it("uses R's default bandwidth, bw.nrd0", () => {
    expect(bandwidthNrd0(x)).toBeCloseTo(0.1750317397, 9);
  });

  it('matches the Gaussian kernel estimate R computes', () => {
    const d = kernelDensity(x, -1, 1.5);
    const at = (t: number) => d[Math.round((t + 1) / 0.025)];
    expect(at(-1)).toBeCloseTo(0.000097, 6);
    expect(at(-0.5)).toBeCloseTo(0.178211, 5);
    expect(at(0)).toBeCloseTo(0.97491, 5);
    expect(at(0.5)).toBeCloseTo(0.623732, 5);
    expect(at(1)).toBeCloseTo(0.24379, 5);
    expect(at(1.5)).toBeCloseTo(0.0008, 5);
  });

  it('falls back to the SD when the IQR is 0, as R does', () => {
    const tied = [0, 0, 0, 0, 1];
    expect(bandwidthNrd0(tied)).toBeCloseTo(0.9 * Math.sqrt(0.2) * 5 ** -0.2, 12);
  });
});

describe('approximate fit indices', () => {
  it('are reported with their cutoffs; under the correct model they rarely reject at large n', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [80, 1000],
      replications: 60,
      seed: 4,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    for (const id of ['cfi', 'tli', 'rmsea', 'srmr']) {
      const r = row(rows, 'ML', `fit:${id}`, 1000);
      expect(r.param.kind).toBe('fit');
      expect(r.param.value).toBe(0);
      expect(r.reps).toBe(60);
      expect(r.bias).toBeNaN();
      expect(r.rejection!, id).toBeLessThan(0.05);
    }
    expect(row(rows, 'ML', 'fit:cfi', 1000).mean).toBeGreaterThan(0.99);
    expect(row(rows, 'ML', 'fit:rmsea', 1000).mean).toBeLessThan(0.02);
    // SRMR is biased upwards in small samples: it rejects correct models more often at n = 80.
    expect(row(rows, 'ML', 'fit:srmr', 80).mean).toBeGreaterThan(
      row(rows, 'ML', 'fit:srmr', 1000).mean,
    );
  });

  it('uses the robust indices for robust estimators', () => {
    const design: McDesign = {
      population: { ...pop, skew: 1.5, kurtosis: 6 },
      estimators: [{ id: 'MLR', method: 'cb', estimator: 'MLR' }],
      sampleSizes: [300],
      replications: 3,
      seed: 2,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const part = runMcTask({ design, n: 300, start: 0, end: 3 });
    const keys = mcParameters(buildPopulation(design.population), true).map((p) => p.key);
    const cfi = part.est[0][keys.indexOf('fit:cfi')];
    expect(Array.from(cfi).every(Number.isFinite)).toBe(true);
    // (the robust CFI of the first replication, recomputed by the CB-SEM engine directly)
    const data = generateData(buildPopulation(design.population), 300, replicationSeed(2, 300, 0));
    const cb = estimateCb(data, specFromPopulation(design.population, 'factor'), 'casewise', 'MLR');
    expect(cb.fit.cfiRobust).toBeDefined();
    expect(cfi[0]).toBeCloseTo(cb.fit.cfiRobust!, 10);
  });
});

describe('RMSEA tests (Chen et al. 2008)', () => {
  it('adds RMSEA against .05 and .10 and its interval bounds when the design asks, each from the replication’s fit', () => {
    const design: McDesign = {
      population: { ...pop, crossLoadings: [{ indicator: 'y1', construct: 'X', value: 0.3 }] },
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [150],
      replications: 4,
      seed: 8,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
      rmseaTests: true,
    };
    const keys = designParameters(design, buildPopulation(design.population)).map((p) => p.key);
    expect(keys.filter((k) => k.startsWith('fit:'))).toEqual([
      'fit:chisq',
      'fit:cfi',
      'fit:tli',
      'fit:rmsea',
      'fit:srmr',
      'fit:rmsea05',
      'fit:rmsea10',
      'fit:rmseaLow05',
      'fit:rmseaHigh10',
    ]);
    expect(
      designParameters(
        { ...design, rmseaTests: undefined },
        buildPopulation(design.population),
      ).some((p) => p.key === 'fit:rmsea05'),
    ).toBe(false);
    const part = runMcTask({ design, n: 150, start: 0, end: 4 });
    const at = (k: string) => keys.indexOf(k);
    for (let r = 0; r < 4; r++) {
      const data = generateData(
        buildPopulation(design.population),
        150,
        replicationSeed(8, 150, r),
      );
      const fit = estimateCb(
        data,
        specFromPopulation(design.population, 'factor'),
        'casewise',
        'ML',
      ).fit;
      const check = (k: string, v: number, cutoff: number) => {
        expect(part.est[0][at(k)][r]).toBeCloseTo(v, 10);
        expect(part.sig[0][at(k)][r]).toBe(v > cutoff ? 1 : 0);
      };
      check('fit:rmsea05', fit.rmsea, 0.05);
      check('fit:rmsea10', fit.rmsea, 0.1);
      check('fit:rmseaLow05', fit.rmseaLow, 0.05);
      check('fit:rmseaHigh10', fit.rmseaHigh, 0.1);
    }
  });
});

describe('a misspecified population', () => {
  it('turns the fit tests into power, and biases the paths the misspecification touches', () => {
    const design: McDesign = {
      population: { ...pop, crossLoadings: [{ indicator: 'y1', construct: 'X', value: 0.35 }] },
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [500],
      replications: 40,
      seed: 21,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    const chisq = row(rows, 'ML', 'fit:chisq');
    expect(chisq.param.value).toBe(1);
    expect(chisq.rejection!).toBeGreaterThan(0.8);
    // The unmodelled X → y1 loading is absorbed by the X → Y path (true value 0).
    expect(row(rows, 'ML', 'path:X:Y').mean).toBeGreaterThan(0.1);
  });
});

describe('an estimated cross-loading', () => {
  it('needs the R engine for CB-SEM; PLS runs in the built-in engine (it leaves the cross-loading out)', () => {
    const population: PopulationSpec = {
      ...pop,
      crossLoadings: [{ indicator: 'y1', construct: 'X', value: 0.3, estimated: true }],
    };
    const base: McDesign = {
      population,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [200],
      replications: 2,
      seed: 3,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    expect(() => run(base, 1)).toThrow(/Estimated cross-loadings are fitted by lavaan/);
    const pls = run({ ...base, estimators: [{ id: 'PLS', method: 'pls', consistent: false }] }, 1);
    expect(row(pls, 'PLS', 'path:X:M').mean).toBeGreaterThan(0);
  });
});

describe('an exogenous correlation fixed at 0', () => {
  it('is misspecification CB-SEM detects, and the correlation is no longer a parameter', () => {
    const exoPop: PopulationSpec = {
      ...pop,
      constructs: [
        ...pop.constructs,
        { name: 'W', type: 'factor', indicators: ['w1', 'w2', 'w3'], loadings: [0.8, 0.75, 0.7] },
      ],
      paths: [...pop.paths, { from: 'W', to: 'Y', value: 0.2 }],
      exoCor: [{ a: 'X', b: 'W', value: 0.5, omitted: true }],
    };
    const design: McDesign = {
      population: exoPop,
      estimators: [
        { id: 'ML', method: 'cb', estimator: 'ML' },
        { id: 'PLS', method: 'pls', consistent: false },
      ],
      sampleSizes: [300],
      replications: 30,
      seed: 22,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    const chisq = row(rows, 'ML', 'fit:chisq');
    expect(chisq.param.value).toBe(1);
    expect(chisq.rejection!).toBeGreaterThan(0.9);
    expect(rows.some((r) => r.param.key === 'cov:X:W')).toBe(false);
    // PLS still runs (it estimates no such correlation)
    expect(row(rows, 'PLS', 'path:W:Y').mean).toBeGreaterThan(0);
    // freed again: the right model, χ² rejects at about the nominal rate
    const free = run(
      { ...design, population: { ...exoPop, exoCor: [{ a: 'X', b: 'W', value: 0.5 }] } },
      1,
    );
    expect(row(free, 'ML', 'fit:chisq').param.value).toBe(0);
    expect(row(free, 'ML', 'fit:chisq').rejection!).toBeLessThan(0.25);
    expect(row(free, 'ML', 'cov:X:W').mean).toBeGreaterThan(0.4);
  });
});

describe('missing values', () => {
  const complete = generateData(buildPopulation(pop), 4000, 1);
  const share = (c: Float64Array) => Array.from(c).filter(Number.isNaN).length / c.length;

  it('MCAR: the rate in every column, drawn by the seed', () => {
    const m: McMissing = { rate: 0.2, mechanism: 'MCAR', pls: 'mean', cb: 'casewise' };
    const d = withMissing(complete, m, 5);
    for (const c of d.cols) expect(share(c)).toBeCloseTo(0.2, 1);
    expect(withMissing(complete, m, 5).cols[3]).toEqual(d.cols[3]);
    expect(complete.cols.every((c) => share(c) === 0)).toBe(true); // (the complete data are not changed)
  });

  it('MAR: the first indicator stays complete; high values on it make the others missing', () => {
    const d = withMissing(
      complete,
      { rate: 0.2, mechanism: 'MAR', pls: 'mean', cb: 'casewise' },
      5,
    );
    expect(share(d.cols[0])).toBe(0);
    expect(share(d.cols[4])).toBeCloseTo(0.2, 1);
    const x = complete.cols[0];
    const missingAt = (lowHalf: boolean) => {
      const median = [...x].sort((a, b) => a - b)[x.length >> 1];
      const idx = Array.from(x.keys()).filter((i) => x[i] < median === lowHalf);
      return idx.filter((i) => Number.isNaN(d.cols[4][i])).length / idx.length;
    };
    expect(missingAt(false)).toBeGreaterThan(2 * missingAt(true));
  });

  it('casewise deletion costs precision; every estimator still runs', () => {
    const base: McDesign = {
      population: pop,
      estimators: [
        { id: 'PLS', method: 'pls', consistent: false },
        { id: 'ML', method: 'cb', estimator: 'ML' },
      ],
      sampleSizes: [200],
      replications: 80,
      seed: 31,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const none = run(base, 1);
    const lost = run(
      { ...base, missing: { rate: 0.1, mechanism: 'MCAR', pls: 'casewise', cb: 'casewise' } },
      1,
    );
    for (const est of ['PLS', 'ML']) {
      expect(row(lost, est, 'path:X:M').failed).toBe(0);
      // About 1 − .9⁹ ≈ 61% of the cases lose a value: the SD grows by roughly 1/√.39.
      expect(row(lost, est, 'path:X:M').sd).toBeGreaterThan(1.3 * row(none, est, 'path:X:M').sd);
    }
  });
});

describe('the three-form design (planned missing)', () => {
  const complete = generateData(buildPopulation(pop), 3000, 1);
  const blocks = threeFormBlocks(pop);
  const m: McMissing = {
    rate: threeFormShare(blocks),
    mechanism: 'three-form',
    pls: 'mean',
    cb: 'casewise',
  };

  it('puts each construct’s indicators in turn in X, A, B, C; the design leaves out a third of A, B and C', () => {
    expect(blocks).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2]);
    expect(threeFormShare(blocks)).toBeCloseTo(6 / 27, 12);
    const four = {
      ...pop,
      constructs: [{ ...pop.constructs[0], indicators: ['a', 'b', 'c', 'd', 'e'] }],
    };
    expect(threeFormBlocks(four)).toEqual([0, 1, 2, 3, 0]);
    expect(threeFormShare([0, 0])).toBe(0);
  });

  it('each case misses exactly the block of its form: X complete, never two blocks on one case', () => {
    const d = withMissing(complete, m, 7, blocks);
    const na = (j: number, i: number) => Number.isNaN(d.cols[j][i]);
    let missedA = 0;
    for (let i = 0; i < 3000; i++) {
      for (const j of [0, 3, 6]) expect(na(j, i)).toBe(false);
      // (a case's A items are all missing or all present, and the same for B; never both)
      expect(na(1, i)).toBe(na(4, i));
      expect(na(2, i)).toBe(na(8, i));
      expect(na(1, i) && na(2, i)).toBe(false);
      if (na(1, i)) missedA++;
    }
    expect(missedA / 3000).toBeCloseTo(1 / 3, 1);
    expect(withMissing(complete, m, 7, blocks).cols[1]).toEqual(d.cols[1]);
    expect(() => withMissing(complete, m, 7)).toThrow(/block for every indicator/);
  });

  it('with casewise deletion only the form missing C (empty here) is complete: about √3 times the SD', () => {
    const base: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [300],
      replications: 80,
      seed: 41,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const ratio =
      row(run({ ...base, missing: m }, 1), 'ML', 'path:X:M').sd /
      row(run(base, 1), 'ML', 'path:X:M').sd;
    expect(ratio).toBeGreaterThan(1.4);
    expect(ratio).toBeLessThan(2.2);
  });
});

describe('the wave-missing design (planned missing)', () => {
  // Five waves of one construct each (W0 … W4), measured by three indicators.
  const panel: PopulationSpec = {
    constructs: ['W0', 'W1', 'W2', 'W3', 'W4'].map((name, w) => ({
      name,
      type: 'factor' as const,
      indicators: [1, 2, 3].map((k) => `w${w}_${k}`),
      loadings: [0.8, 0.75, 0.7],
    })),
    paths: [
      { from: 'W0', to: 'W1', value: 0.5 },
      { from: 'W1', to: 'W2', value: 0.5 },
      { from: 'W2', to: 'W3', value: 0.5 },
      { from: 'W3', to: 'W4', value: 0.5 },
    ],
    exoCor: [],
  };
  const waves = waveBlocks(panel);
  const complete = generateData(buildPopulation(panel), 6000, 3);
  const m = (skip: number): McMissing => ({
    rate: waveShare(waves, skip),
    mechanism: 'wave-missing',
    skip,
    pls: 'mean',
    cb: 'fiml',
  });

  it('makes each construct a wave; a case can miss at most W − 3 waves (every pair measured together); the share is skip / (W − 1) of the later waves', () => {
    expect(waves).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
    expect(missingBlocks(panel, m(1))).toEqual(waves);
    expect(missingBlocks(panel, { ...m(1), mechanism: 'three-form' })).toEqual(
      threeFormBlocks(panel),
    );
    expect(waveMaxSkip(waves)).toBe(2);
    // (three waves, one missed: the two later waves would never be measured together)
    expect(waveMaxSkip([0, 1, 2])).toBe(0);
    expect(waveMaxSkip([0, 1, 2, 3])).toBe(1);
    // (12 of the 15 values are on later waves; each is missing on 1 / 4 or 2 / 4 of the cases)
    expect(waveShare(waves, 1)).toBeCloseTo(12 / 60, 12);
    expect(waveShare(waves, 2)).toBeCloseTo(24 / 60, 12);
    expect(waveShare(waves, 3)).toBe(0);
    expect(waveShare(waves, 0)).toBe(0);
    expect(waveShare(waves, -1)).toBe(0);
  });

  it('draws a set of skip later waves without listing every set: exact size, never the first wave, any number of waves', () => {
    const u = mulberry32(5);
    for (let i = 0; i < 200; i++) {
      const set = drawWaves(4, 2, u);
      expect(set.size).toBe(2);
      for (const w of set) expect([1, 2, 3]).toContain(w);
    }
    // (35 waves, 16 missed: about 2.2e9 sets, which a list could not hold)
    const big = drawWaves(35, 16, u);
    expect(big.size).toBe(16);
    expect(Math.min(...big)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...big)).toBeLessThanOrEqual(34);
    // (every later wave can be drawn, the last included)
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) for (const w of drawWaves(5, 1, u)) seen.add(w);
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
    // (one uniform draw a wave missed, no more: the cases after it draw the same as before)
    let calls = 0;
    const counted = () => {
      calls++;
      return 0.5;
    };
    drawWaves(5, 2, counted);
    expect(calls).toBe(2);
    calls = 0;
    drawWaves(4, 3, counted);
    expect(calls).toBe(3);
  });

  it('each case keeps the first wave and misses exactly skip later waves, whole; every set equally often', () => {
    for (const skip of [1, 2]) {
      const d = withMissing(complete, m(skip), 11, waves);
      const counts = new Map<string, number>();
      for (let i = 0; i < 6000; i++) {
        const missed: number[] = [];
        for (let w = 0; w < 5; w++) {
          const na = [0, 1, 2].map((k) => Number.isNaN(d.cols[3 * w + k][i]));
          // (a wave's indicators are all missing or all present)
          expect(new Set(na).size).toBe(1);
          if (na[0]) missed.push(w);
        }
        expect(missed).not.toContain(0);
        expect(missed).toHaveLength(skip);
        counts.set(missed.join(','), (counts.get(missed.join(',')) ?? 0) + 1);
      }
      // (4 sets of one later wave, 6 of two)
      expect(counts.size).toBe(skip === 1 ? 4 : 6);
      for (const c of counts.values()) expect(c / 6000).toBeCloseTo(1 / counts.size, 1);
    }
    expect(() => withMissing(complete, m(1), 11)).toThrow(/wave for every indicator/);
    expect(() => withMissing(complete, m(3), 11, waves)).toThrow(/at least two later waves/);
    expect(() => withMissing(complete, m(0), 11, waves)).toThrow(/at least two later waves/);
    expect(() => withMissing(complete, m(1), 11, waves.slice(1))).toThrow(
      /wave for every indicator/,
    );
  });
});

describe('ordinal indicators', () => {
  it('cuts at the normal quantiles: equal shares when symmetric, most cases high when asymmetric', () => {
    expect(ordinalThresholds({ categories: 2, thresholds: 'symmetric' })[0]).toBeCloseTo(0, 12);
    const t = ordinalThresholds({ categories: 4, thresholds: 'symmetric' });
    expect(t.map((x) => +x.toFixed(4))).toEqual([-0.6745, 0, 0.6745]);
    const data = generateData(buildPopulation(pop), 4000, 2);
    const shares = (o: McOrdinal) => {
      const c = categorise(data, o).cols[0];
      return [1, 2, 3, 4].map((k) => Array.from(c).filter((v) => v === k).length / c.length);
    };
    for (const sh of shares({ categories: 4, thresholds: 'symmetric' }))
      expect(sh).toBeCloseTo(0.25, 1);
    // Asymmetric: cumulative shares (k/4)² = 1/16, 4/16, 9/16.
    const asym = shares({ categories: 4, thresholds: 'asymmetric' });
    expect(asym[0]).toBeCloseTo(1 / 16, 1);
    expect(asym[3]).toBeCloseTo(7 / 16, 1);
  });

  it('few categories attenuate estimators that take them as continuous', () => {
    const base: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [500],
      replications: 30,
      seed: 41,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const continuous = row(run(base, 1), 'ML', 'path:X:M').mean;
    const binary = row(
      run({ ...base, ordinal: { categories: 2, thresholds: 'asymmetric' } }, 1),
      'ML',
      'path:X:M',
    );
    expect(binary.failed).toBe(0);
    expect(continuous).toBeCloseTo(0.4, 1);
    // (standardised paths between factors survive coarsening better than loadings, but not untouched)
    expect(Math.abs(binary.mean - 0.4)).toBeGreaterThan(Math.abs(continuous - 0.4));
  });
});

describe('printed thresholds, alternation, loadings and improper solutions', () => {
  const printed: McOrdinal = {
    categories: 5,
    thresholds: 'symmetric',
    cuts: [0.05, 0.44, 0.84, 1.34],
  };

  it('cuts at printed thresholds; alternating mirrors the odd-numbered indicators only', () => {
    expect(ordinalThresholds(printed)).toEqual([0.05, 0.44, 0.84, 1.34]);
    // (a copy: the design's thresholds are not changed by the caller)
    ordinalThresholds(printed).reverse();
    expect(printed.cuts).toEqual([0.05, 0.44, 0.84, 1.34]);
    const alt = { ...printed, alternate: true };
    expect(indicatorThresholds(alt, 0)).toEqual([-1.34, -0.84, -0.44, -0.05]);
    expect(indicatorThresholds(alt, 1)).toEqual([0.05, 0.44, 0.84, 1.34]);
    expect(indicatorThresholds(alt, 2)).toEqual([-1.34, -0.84, -0.44, -0.05]);
    expect(indicatorThresholds(printed, 0)).toEqual([0.05, 0.44, 0.84, 1.34]);
    // (printed thresholds for other categories than the design's are ignored: its own are used)
    expect(ordinalThresholds({ ...printed, categories: 3 })).toHaveLength(2);
    expect(ordinalThresholds({ ...printed, categories: 3 })).not.toContain(0.05);
    const data = {
      names: ['a', 'b', 'c'],
      cols: [0, 1, 2].map(() => Float64Array.from([-1, 0, 0.5, 2, NaN])),
    };
    const cut = categorise(data, alt).cols.map((c) => Array.from(c));
    // a and c mirrored: -1 → 2 (above -1.34 only), 0, .5 and 2 → 5 (above -.05); b as printed: 1, 1, 3, 5
    expect(cut[0].slice(0, 4)).toEqual([2, 5, 5, 5]);
    expect(cut[1].slice(0, 4)).toEqual([1, 1, 3, 5]);
    expect(cut[2].slice(0, 4)).toEqual([2, 5, 5, 5]);
    expect(Number.isNaN(cut[0][4])).toBe(true);
  });

  it('reports CB-SEM loadings only when asked, with the population’s standardised values', () => {
    const p = buildPopulation(pop);
    const keys = (d: Partial<McDesign>) =>
      designParameters({ ...base, ...d }, p)
        .filter((x) => x.kind === 'loading')
        .map((x) => `${x.key}=${x.value}`);
    const base: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [400],
      replications: 20,
      seed: 3,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    expect(keys({})).toEqual([]);
    expect(keys({ loadings: true }).slice(0, 3)).toEqual([
      'loading:X:x1=0.8',
      'loading:X:x2=0.75',
      'loading:X:x3=0.7',
    ]);
    expect(keys({ loadings: true })).toHaveLength(9);
    // (no CB-SEM estimator: nothing to report)
    expect(
      keys({ loadings: true, estimators: [{ id: 'PLS', method: 'pls', consistent: false }] }),
    ).toEqual([]);
    const rows = run(
      {
        ...base,
        loadings: true,
        estimators: [...base.estimators, { id: 'PLS', method: 'pls', consistent: false }],
      },
      1,
    );
    for (const [key, value] of [
      ['loading:X:x1', 0.8],
      ['loading:M:m2', 0.7],
      ['loading:Y:y3', 0.7],
    ] as const) {
      const r = row(rows, 'ML', key);
      expect(r.failed).toBe(0);
      expect(r.mean).toBeCloseTo(value, 1);
      // (the estimate alone: no interval, no test)
      expect(r.coverage).toBeNull();
      expect(r.rejection).toBeNull();
    }
    expect(rows.some((r) => r.estimator === 'PLS' && r.param.kind === 'loading')).toBe(false);
  });

  it('leaves improper solutions out of the summaries with excludeImproper, still counting them', () => {
    const design: McDesign = {
      population: pop,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [100],
      replications: 4,
      seed: 1,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const params = designParameters(design, buildPopulation(pop));
    const P = params.length;
    const filled = (v: number[]) => [params.map(() => Float64Array.from(v))];
    const part: McPart = {
      n: 100,
      start: 0,
      est: filled([0.4, 0.4, 0.4, 1.6]),
      lo: filled([NaN, NaN, NaN, NaN]),
      hi: filled([NaN, NaN, NaN, NaN]),
      truthCI: [params.map(() => 0)],
      sig: filled([0, 0, 0, 1]),
      proper: [Float64Array.from([1, 1, 1, 0])],
      tests: undefined,
      se: undefined,
      kept: undefined,
    } as unknown as McPart;
    expect(P).toBeGreaterThan(0);
    const key = 'path:X:M';
    const kept = row(summariseMc(design, [part]), 'ML', key);
    expect(kept.improper).toBe(1);
    expect(kept.reps).toBe(4);
    expect(kept.mean).toBeCloseTo(0.7, 12);
    const left = row(summariseMc({ ...design, excludeImproper: true }, [part]), 'ML', key);
    expect(left.improper).toBe(1);
    expect(left.reps).toBe(3);
    expect(left.mean).toBeCloseTo(0.4, 12);
    expect(left.rejection).toBe(0);
  });
});

describe('the correlation of two exogenous constructs', () => {
  // Muthén & Muthén's (2002) CFA population: two factors of five indicators (loadings .8), correlated .25.
  const cfa: PopulationSpec = {
    constructs: [
      {
        name: 'F1',
        type: 'factor',
        indicators: ['a1', 'a2', 'a3', 'a4', 'a5'],
        loadings: [0.8, 0.8, 0.8, 0.8, 0.8],
      },
      {
        name: 'F2',
        type: 'factor',
        indicators: ['b1', 'b2', 'b3', 'b4', 'b5'],
        loadings: [0.8, 0.8, 0.8, 0.8, 0.8],
      },
    ],
    paths: [],
    exoCor: [{ a: 'F1', b: 'F2', value: 0.25 }],
  };
  it('is a parameter: unbiased with nominal coverage (CB-ML)', () => {
    const design: McDesign = {
      population: cfa,
      estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
      sampleSizes: [300],
      replications: 150,
      seed: 3,
      alpha: 0.05,
      bootSamples: 0,
      mcDraws: 0,
    };
    const rows = run(design, 1);
    const ml = row(rows, 'ML', 'cov:F1:F2');
    expect(ml.param).toMatchObject({ kind: 'covariance', from: 'F1', to: 'F2', value: 0.25 });
    expect(ml.reps).toBe(150);
    expect(Math.abs(ml.bias)).toBeLessThan(0.02);
    expect(ml.coverage!).toBeGreaterThan(0.88);
    expect(ml.rejection!).toBeGreaterThan(0.8);
  });
});

describe('CB-SEM measurement checks (Rönkkö & Cho 2022)', () => {
  const two = (phi: number): PopulationSpec => ({
    constructs: [
      { name: 'A', type: 'factor', indicators: ['a1', 'a2', 'a3'], loadings: [0.8, 0.8, 0.8] },
      { name: 'B', type: 'factor', indicators: ['b1', 'b2', 'b3'], loadings: [0.8, 0.8, 0.8] },
    ],
    paths: [],
    exoCor: [{ a: 'A', b: 'B', value: phi }],
  });
  const design = (phi: number, cbChecks = true): McDesign => ({
    population: two(phi),
    estimators: [{ id: 'ML', method: 'cb', estimator: 'ML' }],
    sampleSizes: [250],
    replications: 120,
    seed: 22,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
    cbChecks,
  });

  it('are parameters only when asked for, without the PLS-only checks', () => {
    const keys = (d: McDesign) =>
      designParameters(d, buildPopulation(d.population))
        .filter((p) => p.kind === 'validity')
        .map((p) => p.rule);
    expect(keys(design(0.5, false))).toEqual([]);
    const on = keys(design(0.5));
    expect(on).toEqual(
      expect.arrayContaining(['cr', 'ave', 'fl', 'htmt', 'cicfa', 'cicfa90', 'cicfa85', 'chi1']),
    );
    expect(on).not.toContain('xl');
    expect(on).not.toContain('gof');
    expect(on).not.toContain('htmtci'); // (no bootstrap)
  });

  it('the interval of the factor correlation flags a correlation of 1 in about 97.5% of samples, .7 never', () => {
    const one = run(design(1), 1);
    const upper = row(one, 'ML', 'validity:cicfa:A:B');
    expect(upper.param.value).toBe(1);
    expect(upper.rejection!).toBeGreaterThan(0.93);
    // (CI_CFA(1) Table 8, loadings .8: .983 at N = 250; the point estimate is unbiased)
    expect(Math.abs(row(one, 'ML', 'cov:A:B').mean - 1)).toBeLessThan(0.01);
    expect(row(one, 'ML', 'validity:fl:A').rejection!).toBe(1); // AVE/SV_CFA flags it too
    // χ²(1) needs a refit: the R engine's (no value built in)
    expect(row(one, 'ML', 'validity:chi1:A:B').reps).toBe(0);
    const seven = run(design(0.7), 1);
    expect(row(seven, 'ML', 'validity:cicfa:A:B').rejection!).toBe(0);
    near(row(seven, 'ML', 'validity:htmt:A:B').mean, 0.7, 0.02);
    // the delta-method SE is the SD of the estimates (upper − estimate ≈ 1.96 SD)
    const est = row(seven, 'ML', 'cov:A:B');
    near(row(seven, 'ML', 'validity:cicfa:A:B').mean - est.mean, 1.96 * est.sd, 0.015);
    // α = .10: the 90% interval of Franke & Sarstedt's one-tailed 5% test, on the same data sets
    const ninety = run({ ...design(0.7), alpha: 0.1 }, 1);
    near(row(ninety, 'ML', 'validity:cicfa85:A:B').mean - est.mean, 1.645 * est.sd, 0.015);
  });
});

function near(x: number, target: number, tol: number) {
  expect(Math.abs(x - target), `${x} near ${target}`).toBeLessThan(tol);
}

describe('a composite population estimated as common factors (Sarstedt et al. 2016)', () => {
  const block = (name: string, p: string) => ({
    name,
    type: 'composite' as const,
    indicators: [1, 2, 3, 4].map((i) => `${p}${i}`),
    weights: [0.4, 0.4, 0.4, 0.4],
    withinCor: 0.1875,
  });
  const design = (factorModel?: boolean): McDesign => ({
    population: {
      constructs: [block('A', 'a'), block('B', 'b')],
      paths: [{ from: 'A', to: 'B', value: 0.5 }],
      exoCor: [],
    },
    estimators: [
      { id: 'PLS', method: 'pls', consistent: false, mode: 'A' },
      { id: 'PLSc', method: 'pls', consistent: true },
    ],
    sampleSizes: [500],
    replications: 60,
    seed: 16,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
    ...(factorModel ? { factorModel } : {}),
  });

  it('PLSc corrects the composites for attenuation they do not have, PLS mode A estimates the path', () => {
    const asFactors = run(design(true), 1);
    near(row(asFactors, 'PLS', 'path:A:B').mean, 0.5, 0.03);
    // (ρA of a block of weakly correlated indicators is low, so the correction inflates the path)
    expect(row(asFactors, 'PLSc', 'path:A:B').mean).toBeGreaterThan(0.7);
    // As composites (mode B), PLSc leaves them alone: the path is the composites'
    near(row(run(design(), 1), 'PLSc', 'path:A:B').mean, 0.5, 0.03);
  });
});

it('leaves GSCA to the R engine: built in, every replication fails', () => {
  const block = (name: string, p: string) => ({
    name,
    type: 'composite' as const,
    indicators: [1, 2, 3].map((i) => `${p}${i}`),
    weights: [1, 1, 1],
    withinCor: 0.4,
  });
  const design: McDesign = {
    population: {
      constructs: [block('A', 'a'), block('B', 'b')],
      paths: [{ from: 'A', to: 'B', value: 0.4 }],
      exoCor: [],
    },
    estimators: [{ id: 'GSCA', method: 'pls', consistent: false, approach: 'GSCA' }],
    sampleSizes: [100],
    replications: 5,
    seed: 1,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
  };
  expect(row(run(design, 1), 'GSCA', 'path:A:B').failed).toBe(5);
});

it('gives a latent interaction its standardised path, and leaves it to the R engine', () => {
  const factor = (name: string) => ({
    name,
    type: 'factor' as const,
    indicators: [1, 2].map((i) => `${name.toLowerCase()}${i}`),
    loadings: [0.8, 0.8],
  });
  const design: McDesign = {
    population: {
      constructs: [factor('X'), factor('Z'), factor('Y')],
      paths: [
        { from: 'X', to: 'Y', value: 0.3 },
        { from: 'Z', to: 'Y', value: 0.5 },
      ],
      exoCor: [{ a: 'X', b: 'Z', value: 0.3 }],
      interactions: [{ a: 'X', b: 'Z', to: 'Y', value: 0.3 }],
    },
    estimators: [{ id: 'PLS', method: 'pls', consistent: false }],
    sampleSizes: [100],
    replications: 2,
    seed: 1,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
  };
  const param = designParameters(design, buildPopulation(design.population)).find(
    (p) => p.key === 'path:X × Z:Y',
  )!;
  expect(param).toMatchObject({ kind: 'path', from: 'X × Z', to: 'Y', interaction: ['X', 'Z'] });
  expect(param.value).toBeCloseTo(0.3 * Math.sqrt(1.09), 12);
  expect(() => runMcTask({ design, n: 100, start: 0, end: 2 })).toThrow('R engine');
});

it('with two groups, tests each path’s difference only, and leaves it to the R engine', () => {
  const factor = (name: string) => ({
    name,
    type: 'factor' as const,
    indicators: [1, 2].map((i) => `${name.toLowerCase()}${i}`),
    loadings: [0.8, 0.8],
  });
  const design: McDesign = {
    population: {
      constructs: [factor('A'), factor('B'), factor('C')],
      paths: [
        { from: 'A', to: 'C', value: 0.05 },
        { from: 'B', to: 'C', value: 0.2 },
      ],
      exoCor: [],
    },
    groups: { paths: [{ from: 'A', to: 'C', value: 0.4 }] },
    estimators: [{ id: 'CB-ML', method: 'cb', estimator: 'ML' }],
    sampleSizes: [100],
    replications: 2,
    seed: 1,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
  };
  const params = designParameters(design, buildPopulation(design.population));
  expect(params.map((p) => [p.key, p.kind, p.value])).toEqual([
    ['diff:A:C', 'difference', expect.closeTo(0.35, 12)],
    ['diff:B:C', 'difference', 0],
  ]);
  // (CB-SEM's interval is for the unstandardised difference: × λ_marker(C) / λ_marker(A), here 1)
  expect(ciTruth(design, buildPopulation(design.population), params)[0][0]).toBeCloseTo(0.35, 12);
  expect(() => runMcTask({ design, n: 100, start: 0, end: 2 })).toThrow('R engine');
});

describe('thin bootstraps', () => {
  it('count the replications with fewer than THIN_BOOT admissible draws (or fewer than all samples, below it)', () => {
    expect(THIN_BOOT).toBe(100);
    expect(thinBootstrap([1000, 46, 99, 100, 250], 1000)).toEqual({
      thinBoot: 0.4,
      keptMedian: 100,
    });
    expect(thinBootstrap([50, 49], 50)).toEqual({ thinBoot: 0.5, keptMedian: 49.5 });
  });
});

describe('parcels and indicators’ own thresholds (Bandalos 2002)', () => {
  const design: McDesign = {
    population: pop,
    estimators: [
      { id: 'CB-ML', method: 'cb', estimator: 'ML' },
      { id: 'PLS', method: 'pls', consistent: false },
    ],
    sampleSizes: [200],
    replications: 2,
    seed: 3,
    alpha: 0.05,
    bootSamples: 0,
    mcDraws: 0,
    parcelings: [
      {
        label: 'pairs',
        parcels: [{ construct: 'X', groups: [['x1', 'x2'], ['x3']] }],
      },
    ],
  };

  it('runs every estimator on the items, then each CB-SEM estimator on each parceling', () => {
    expect(estimatorRuns(design).map((e) => e.id)).toEqual(['CB-ML', 'PLS', 'CB-ML · pairs']);
    expect(estimatorRuns(design)[2].parcels).toEqual(design.parcelings![0].parcels);
    expect(estimatorRuns({ ...design, parcelings: undefined }).map((e) => e.id)).toEqual([
      'CB-ML',
      'PLS',
    ]);
  });

  it('checks that parcels hold distinct items of their own construct', () => {
    expect(parcelingError(design)).toBeNull();
    const withGroups = (groups: string[][], construct = 'X') => ({
      ...design,
      parcelings: [{ label: 'p', parcels: [{ construct, groups }] }],
    });
    expect(parcelingError(withGroups([['x1'], ['x1', 'x2']]))).toMatch(/distinct items of X/);
    expect(parcelingError(withGroups([['x1', 'm1']]))).toMatch(/distinct items of X/);
    expect(parcelingError(withGroups([['x1'], []]))).toMatch(/every parcel of X needs an item/);
    expect(parcelingError(withGroups([['x1']], 'Q'))).toMatch(/unknown construct “Q”/);
  });

  it('scales a parceled construct’s CIs by its first parcel, the mean of its items’ loadings', () => {
    const p = buildPopulation(pop);
    const params = designParameters(design, p);
    const k = params.findIndex((x) => x.key === 'path:X:M');
    const truth = ciTruth(design, p, params);
    expect(truth).toHaveLength(3);
    // items: β λ_m1 / λ_x1; parcels: β λ_m1 / ((λ_x1 + λ_x2) / 2)
    expect(truth[0][k]).toBeCloseTo((params[k].value * 0.8) / 0.8, 12);
    expect(truth[2][k]).toBeCloseTo((params[k].value * 0.8) / ((0.8 + 0.75) / 2), 12);
  });

  it('cuts an indicator at its own thresholds, the others at the design’s', () => {
    const o: McOrdinal = {
      categories: 3,
      thresholds: 'symmetric',
      byIndicator: [
        { indicator: 'b', cuts: [1.5] },
        { indicator: 'c', cuts: [] },
      ],
    };
    expect(indicatorThresholds(o, 1, 'b')).toEqual([1.5]);
    expect(indicatorThresholds(o, 0, 'a')).toEqual(ordinalThresholds(o));
    const cut = categorise(
      {
        names: ['a', 'b'],
        cols: [Float64Array.from([-1, 0, 2]), Float64Array.from([-1, 1.4, 1.6])],
      },
      o,
    );
    expect([...cut.cols[0]]).toEqual([1, 2, 3]);
    expect([...cut.cols[1]]).toEqual([1, 1, 2]);
    // no thresholds of its own: left continuous
    const kept = categorise({ names: ['c'], cols: [Float64Array.from([-0.3, 0.7])] }, o);
    expect([...kept.cols[0]]).toEqual([-0.3, 0.7]);
  });

  it('leaves parcels to the R engine', () => {
    expect(() => runMcTask({ design, n: 200, start: 0, end: 1 })).toThrow(/R engine/);
  });
});
