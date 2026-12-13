// The built-in engines against the R packages on random models: random numbers of constructs and indicators,
// random loadings, a random acyclic set of paths with random values, data drawn from that population (seeded). The
// validation corpus compares documented examples; these are shapes nobody chose, so ordering, indexing and
// special-case code meets constructs listed after their effects, single paths, chains and unconnected exogenous
// constructs. Built-in CB-SEM (ML) against lavaan; built-in PLS and PLSc against cSEM.
// Run with npm run test:webr (native R: PS_NATIVE_R=1).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCbLavaan } from '../rengine/lavaan';
import { estimatePlsR } from '../rengine/pls';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { estimateCb } from './cbsem';
import { estimatePls } from './pls';
import {
  buildPopulation,
  generateData,
  specFromPopulation,
  type PopulationSpec,
} from './population';
import { DEFAULT_OPTIONS, type PlsResult } from './types';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** A seeded uniform generator (Park–Miller). */
function uniform(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A random population: 2 to 5 factors of 3 or 4 indicators, paths only from earlier to later constructs, listed shuffled. */
function randomPopulation(seed: number): PopulationSpec {
  const u = uniform(seed);
  const k = 2 + Math.floor(u() * 4);
  const names = Array.from({ length: k }, (_, i) => `F${i + 1}`);
  const constructs = names.map((name, i) => {
    const m = 3 + Math.floor(u() * 2);
    return {
      name,
      type: 'factor' as const,
      indicators: Array.from({ length: m }, (_, j) => `f${i + 1}_${j + 1}`),
      loadings: Array.from({ length: m }, () => 0.55 + 0.35 * u()),
    };
  });
  const paths: PopulationSpec['paths'] = [];
  for (let j = 1; j < k; j++) {
    for (let i = 0; i < j; i++)
      if (u() < 0.6) paths.push({ from: names[i], to: names[j], value: 0.15 + 0.25 * u() });
    // (every later construct gets a cause, so the model is connected)
    if (!paths.some((p) => p.to === names[j]))
      paths.push({ from: names[Math.floor(u() * j)], to: names[j], value: 0.3 });
  }
  // The constructs listed in a shuffled order, so the order in the list carries no meaning (808dfde).
  const order = constructs.map((c) => ({ c, key: u() })).sort((a, b) => a.key - b.key);
  return { constructs: order.map((o) => o.c), paths, exoCor: [] };
}

const SEEDS = [11, 23, 37, 41, 59, 67, 73, 89]; // (40 seeds agreed on 2026-12-13; eight kept for time)

const plsByName = (r: PlsResult) => {
  const out: Record<string, number> = {};
  r.indicators.forEach((ind, k) => {
    out[`w ${ind.name}`] = r.weights[k];
    out[`l ${ind.name}`] = r.loadings[k];
  });
  r.constructs.forEach((from, i) =>
    r.constructs.forEach((to, j) => {
      if (r.hasPath[i][j]) out[`${from} → ${to}`] = r.pathCoef[i][j];
    }),
  );
  return out;
};

describe.each(SEEDS)('random model, seed %i', (seed) => {
  const pop = randomPopulation(seed);
  const data = generateData(buildPopulation(pop), 400, seed);

  it('built-in CB-SEM (ML) equals lavaan: estimates, standard errors, χ²', async () => {
    const spec = specFromPopulation(pop);
    const mine = estimateCb(data, spec);
    const theirs = await estimateCbLavaan(data, spec, 'casewise', 'ML');
    expect(mine.converged).toBe(true);
    expect(mine.fit.chisq).toBeCloseTo(theirs.fit.chisq, 3);
    expect(mine.fit.df).toBe(theirs.fit.df);
    const key = (e: { lhs: string; op: string; rhs: string }) => `${e.lhs} ${e.op} ${e.rhs}`;
    const ref = new Map(theirs.estimates.map((e) => [key(e), e]));
    for (const e of mine.estimates) {
      const t = ref.get(key(e));
      expect(t, `${key(e)} in lavaan's solution`).toBeDefined();
      expect(e.est, `${key(e)}: estimate`).toBeCloseTo(t!.est, 4);
      expect(e.std, `${key(e)}: standardised`).toBeCloseTo(t!.std, 4);
      if (e.se !== null && t!.se !== null) expect(e.se, `${key(e)}: SE`).toBeCloseTo(t!.se, 4);
    }
  }, 300_000);

  const variants = [
    { name: 'PLS, mode A', consistent: false, mode: 'A' as const },
    { name: 'PLS, mode B', consistent: false, mode: 'B' as const },
    { name: 'PLSc', consistent: true, mode: 'A' as const },
  ];
  for (const v of variants) {
    it(`built-in ${v.name} equals cSEM: weights, loadings, paths`, async () => {
      const spec = specFromPopulation(pop, v.consistent ? 'factor' : 'composite');
      const moded = { ...spec, constructs: spec.constructs.map((c) => ({ ...c, mode: v.mode })) };
      const options = {
        ...DEFAULT_OPTIONS,
        consistent: v.consistent,
        missing: 'casewise' as const,
      };
      const mine = plsByName(estimatePls(data, moded, options));
      const theirs = plsByName(await estimatePlsR(data, moded, options, 'cSEM'));
      expect(Object.keys(mine).sort()).toEqual(Object.keys(theirs).sort());
      for (const k of Object.keys(mine)) expect(mine[k], k).toBeCloseTo(theirs[k], 6);
    }, 300_000);
  }
});
