// ps_mc's answer as an McPart (the R side runs in mc.webr.test.ts).

import { describe, expect, it } from 'vitest';
import { threeFormBlocks, waveBlocks, type McDesign } from '../engine/montecarlo';
import { mcChunkSize, mcRequest, parseMcChunk } from './mc';

const design: McDesign = {
  population: {
    constructs: [
      { name: 'A', type: 'factor', indicators: ['a1', 'a2', 'a3'], loadings: [0.8, 0.7, 0.75] },
      { name: 'B', type: 'factor', indicators: ['b1', 'b2', 'b3'], loadings: [0.8, 0.7, 0.75] },
    ],
    paths: [{ from: 'A', to: 'B', value: 0.4 }],
    exoCor: [],
  },
  estimators: [{ id: 'CB-ML', method: 'cb', estimator: 'ML' }],
  sampleSizes: [300],
  replications: 1,
  seed: 5,
  alpha: 0.05,
  bootSamples: 0,
  mcDraws: 500,
};

it('a chunk of one replication (each vector unboxed to a scalar by R) parses', () => {
  const part = parseMcChunk(design, 300, 0, {
    est: [[0.41, 0.2]],
    lo: [[0.3, 0.1]],
    hi: [[0.5, 0.3]],
    sig: [[1, 0]],
    proper: [1],
  });
  expect(Array.from(part.est[0][0])).toEqual([0.41]);
  expect(Array.from(part.sig[0][1])).toEqual([0]);
  expect(Array.from(part.proper[0])).toEqual([1]);
});

describe('replications per R call', () => {
  const design = (replications: number, sampleSizes: number[]) =>
    ({ replications, sampleSizes }) as unknown as McDesign;
  it('leaves the fewest sessions idle in the last round, the largest such chunk, 1 to 10', () => {
    // (500 replications on 11 sessions: 2 per call, 46 on the busiest session against 50 with 10 per call)
    expect(mcChunkSize(design(500, [100]), 11)).toBe(2);
    // (4 sessions: 10 per call already fills every round)
    expect(mcChunkSize(design(500, [100, 200, 300, 500]), 4)).toBe(10);
    expect(mcChunkSize(design(3, [100]), 8)).toBe(1);
    expect(mcChunkSize(design(1000, [100]), 0)).toBe(10);
  });
});

describe('missing values in the request', () => {
  const reps = [{ n: 300, rep: 0 }];
  const missing = {
    rate: 0.2,
    pls: 'mean' as const,
    cb: 'fiml' as const,
  };
  const nonresponse = (m: McDesign['missing']) =>
    (mcRequest({ ...design, missing: m }, reps) as { nonresponse?: unknown }).nonresponse;

  it('sends none without missing values, the mechanism as given for MCAR and MAR', () => {
    expect(nonresponse(undefined)).toBeUndefined();
    expect(nonresponse({ ...missing, rate: 0, mechanism: 'MAR' })).toBeUndefined();
    expect(nonresponse({ ...missing, mechanism: 'MAR' })).toEqual({ ...missing, mechanism: 'MAR' });
  });

  it('a planned design goes to R as MCAR with its blocks; the wave-missing design with the waves a case misses', () => {
    expect(waveBlocks(design.population)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(nonresponse({ ...missing, mechanism: 'wave-missing', skip: 2 })).toEqual({
      ...missing,
      mechanism: 'MCAR',
      design: 'wave-missing',
      blocks: [0, 0, 0, 1, 1, 1],
      skip: 2,
    });
    // (no skip stored: one wave)
    expect(nonresponse({ ...missing, mechanism: 'wave-missing' })).toEqual({
      ...missing,
      mechanism: 'MCAR',
      design: 'wave-missing',
      blocks: [0, 0, 0, 1, 1, 1],
      skip: 1,
    });
    expect(nonresponse({ ...missing, mechanism: 'three-form' })).toEqual({
      ...missing,
      mechanism: 'MCAR',
      design: 'three-form',
      blocks: threeFormBlocks(design.population),
    });
  });
});

describe('ordinal options in the request', () => {
  const reps = [{ n: 300, rep: 0 }];
  const req = (d: Partial<McDesign>) =>
    mcRequest({ ...design, ...d }, reps) as Record<string, unknown>;

  it('sends printed thresholds as they are, alternation only when set, and std.lv only when set', () => {
    expect(req({}).ordinal).toBeUndefined();
    expect(req({}).stdLv).toBeUndefined();
    const printed = {
      categories: 5,
      thresholds: 'symmetric' as const,
      cuts: [0.05, 0.44, 0.84, 1.34],
    };
    expect(req({ ordinal: printed }).ordinal).toEqual({ thresholds: [0.05, 0.44, 0.84, 1.34] });
    expect(req({ ordinal: { ...printed, alternate: true } }).ordinal).toEqual({
      thresholds: [0.05, 0.44, 0.84, 1.34],
      alternate: true,
    });
    expect(req({ ordinal: { ...printed, alternate: false } }).ordinal).toEqual({
      thresholds: [0.05, 0.44, 0.84, 1.34],
    });
    expect(req({ stdLv: true }).stdLv).toBe(true);
    expect(req({ stdLv: false }).stdLv).toBeUndefined();
  });

  it('sends every indicator’s thresholds when some have their own, and each CB-SEM run on a parceling', () => {
    const ordinal = {
      categories: 3,
      thresholds: 'symmetric' as const,
      cuts: [-1, 1],
      byIndicator: [
        { indicator: 'b2', cuts: [1.5] },
        { indicator: 'b3', cuts: [] },
      ],
    };
    expect(req({ ordinal }).ordinal).toEqual({
      thresholds: [-1, 1],
      perIndicator: [[-1, 1], [-1, 1], [-1, 1], [-1, 1], [1.5], []],
    });
    const parcels = [{ construct: 'A', groups: [['a1', 'a2'], ['a3']] }];
    expect(req({ parcelings: [{ label: 'pairs', parcels }] }).estimators).toEqual([
      { id: 'CB-ML', method: 'cb', estimator: 'ML' },
      { id: 'CB-ML · pairs', method: 'cb', estimator: 'ML', parcels },
    ]);
  });

  it('sends the cross-loadings CB-SEM estimates, none otherwise', () => {
    expect(req({}).cbCrossLoadings).toEqual([]);
    const population = {
      ...design.population,
      crossLoadings: [
        { indicator: 'b1', construct: 'A', value: 0.3, estimated: true },
        { indicator: 'b2', construct: 'A', value: 0.2 },
      ],
    };
    expect(req({ population }).cbCrossLoadings).toEqual([{ indicator: 'b1', construct: 'A' }]);
  });

  it('asks R for each indicator’s loading with loadings, from the construct to the indicator', () => {
    const params = (d: Partial<McDesign>) =>
      (req(d).params as { kind: string; from: string; to: string; value: number }[]).filter(
        (p) => p.kind === 'loading',
      );
    expect(params({})).toEqual([]);
    expect(params({ loadings: true })).toEqual([
      expect.objectContaining({ from: 'A', to: 'a1', value: 0.8 }),
      expect.objectContaining({ from: 'A', to: 'a2', value: 0.7 }),
      expect.objectContaining({ from: 'A', to: 'a3', value: 0.75 }),
      expect.objectContaining({ from: 'B', to: 'b1', value: 0.8 }),
      expect.objectContaining({ from: 'B', to: 'b2', value: 0.7 }),
      expect.objectContaining({ from: 'B', to: 'b3', value: 0.75 }),
    ]);
  });
});
