// The class enumeration Monte Carlo in R (R/mixmc.R ps_mixmc): chunks of replications spread over the R sessions,
// each replication with its own seed (so the results do not depend on which session runs it).

import { replicationSeed } from '../engine/montecarlo';
import {
  fittedClasses,
  trueClasses,
  type ClassEnumDesign,
  type ClassEnumRep,
} from '../engine/classEnum';
import { rCallParallel, rScript } from './bridge';
import { rList } from './rjson';

/** The population as ps_mixmc reads it. */
function populationOf(d: ClassEnumDesign) {
  if (d.model === 'growth')
    return { pi: d.shares, classes: d.growth, skew: d.skew, kurtosis: d.kurtosis };
  if (d.model === 'factor')
    return { pi: d.shares, P: d.items, loadings: d.loadings, factorVariance: d.factorVariance };
  return d.scale === 'binary'
    ? { pi: d.shares, P: d.items }
    : { pi: d.shares, M: d.items, s2: d.variances };
}

/** The request for replications start..end-1 at sample size n. */
export function classEnumRequest(d: ClassEnumDesign, n: number, start: number, end: number) {
  const reps = Array.from({ length: end - start }, (_, i) => start + i);
  return {
    model:
      d.model === 'growth'
        ? {
            type: 'growth',
            times: d.times,
            psiVar: d.psiVar,
            psiCov: d.psiCov,
            theta: d.thetaAcross,
            nonnegative: d.nonnegative,
          }
        : { type: d.model === 'factor' ? 'factor' : d.scale },
    population: populationOf(d),
    classes: fittedClasses(d),
    starts: d.starts,
    final: d.final,
    blrt: d.blrt,
    // (the BLRT runs through the true K + 1 classes, then on to the first non-significant test)
    blrtMin: trueClasses(d) + 1,
    reps: {
      n: reps.map(() => n),
      seed: reps.map((r) => replicationSeed(d.seed, n, r) % 2147483647),
    },
  };
}

const nums = (v: unknown) => rList<unknown>(v).map((x) => (typeof x === 'number' ? x : NaN));

/** ps_mixmc's answer: one ClassEnumRep per replication. */
export function parseClassEnum(raw: Record<string, unknown>): ClassEnumRep[] {
  return rList<Record<string, unknown>>(raw.reps).map((r) => ({
    ll: nums(r.ll),
    npar: nums(r.npar),
    entropy: nums(r.entropy),
    en: nums(r.en),
    converged: nums(r.converged),
    proper: nums(r.proper),
    ncs: nums(r.ncs),
    lmr: nums(r.lmr),
    almr: nums(r.almr),
    vuong: nums(r.vuong),
    blrt: nums(r.blrt),
  }));
}

/** Replications per R call: few, so progress is prompt and a cancel quick (a BLRT replication takes seconds). */
export const CLASS_ENUM_CHUNK = 5;

/** Every replication of the design, by sample size (in replication order). */
export async function runClassEnum(
  d: ClassEnumDesign,
  progress?: (done: number, total: number) => void,
): Promise<Map<number, ClassEnumRep[]>> {
  const chunks = d.sampleSizes.flatMap((n) =>
    Array.from({ length: Math.ceil(d.replications / CLASS_ENUM_CHUNK) }, (_, c) => ({
      n,
      start: c * CLASS_ENUM_CHUNK,
      end: Math.min(d.replications, (c + 1) * CLASS_ENUM_CHUNK),
    })),
  );
  const raw = await rCallParallel<Record<string, unknown>>(
    'ps_mixmc',
    chunks.map((c) => classEnumRequest(d, c.n, c.start, c.end)),
    'stats',
    (done) => progress?.(done, chunks.length),
  );
  const parts = raw.map(parseClassEnum);
  const out = new Map<number, ClassEnumRep[]>();
  chunks.forEach((c, i) => out.set(c.n, [...(out.get(c.n) ?? []), ...parts[i]]));
  return out;
}

/** The R script of the first sample size's replications. */
export const classEnumScriptR = (d: ClassEnumDesign) =>
  rScript('ps_mixmc', classEnumRequest(d, d.sampleSizes[0], 0, d.replications), 'stats');
