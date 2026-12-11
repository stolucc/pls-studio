import type { CbEstimator } from '../engine/cbsem';
import { clampStrict, isObj, oneOf } from '../parse';
import type { McDesign, McEstimator, McParceling } from '../engine/montecarlo';
import type { PopulationSpec } from '../engine/population';
import type { CbResult } from '../engine/cbsem';
import type { PlsResult } from '../engine/types';
import { impliedMainEffects } from './impliedMainEffects';
import type { ModelState } from './project';

export const ESTIMATOR_CHOICES: McEstimator[] = [
  // PLS with each construct in its model mode (factors mode A, composites mode B), path weighting.
  { id: 'PLS', method: 'pls', consistent: false },
  { id: 'PLSc', method: 'pls', consistent: true },
  // The variants simulation studies of PLS compare (Rönkkö & Evermann 2013; Evermann & Tate 2016).
  { id: 'PLS mode A', method: 'pls', consistent: false, mode: 'A' },
  { id: 'PLS mode B', method: 'pls', consistent: false, mode: 'B' },
  { id: 'PLS centroid', method: 'pls', consistent: false, scheme: 'centroid' },
  { id: 'PLS factorial', method: 'pls', consistent: false, scheme: 'factor' },
  // plspm's defaults, as Rönkkö & Evermann (2013) estimated PLS: centroid weighting with mode A or mode B.
  { id: 'PLS mode A, centroid', method: 'pls', consistent: false, mode: 'A', scheme: 'centroid' },
  { id: 'PLS mode B, centroid', method: 'pls', consistent: false, mode: 'B', scheme: 'centroid' },
  // Generalized structured component analysis (Hwang & Takane 2004; Hair et al. 2017), by cSEM.
  { id: 'GSCA', method: 'pls', consistent: false, approach: 'GSCA' },
  // Regression on summed scales, plain and disattenuated (Goodhue et al. 2012; Aguirre-Urreta et al. 2024).
  { id: 'Sum scores', method: 'regression', dr: false },
  { id: 'DR', method: 'regression', dr: true },
  ...(['ML', 'MLM', 'MLMV', 'MLR', 'GLS', 'ULS', 'WLSMV'] as CbEstimator[]).map(
    (e): McEstimator => ({ id: `CB-${e}`, method: 'cb', estimator: e }),
  ),
  // Ordinal categories analysed through their polychoric correlations (R engine): ULS with robust standard errors
  // and the adjusted χ² (Rhemtulla et al. 2012's cat-LS, lavaan's ULSMV) and full WLS (Flora & Curran 2004).
  // CB-WLSMV analyses ordinal categories this way too.
  { id: 'cat-LS', method: 'cb', estimator: 'ULS', ordinal: true },
  { id: 'Full WLS', method: 'cb', estimator: 'WLS', ordinal: true },
];

/**
 * Population for the current model: values from fresh estimates when
 * available (PLSc / CB standardised values are consistent for common factors),
 * otherwise neutral defaults (loadings .75, weights equal, paths .3).
 */
export function populationFromModel(
  model: ModelState,
  pls: PlsResult | null,
  cb: CbResult | null,
): PopulationSpec {
  const name = new Map(model.constructs.map((c) => [c.id, c.name]));
  const constructs = model.constructs.map((c) => {
    const base = { name: c.name, type: c.type, indicators: c.indicators };
    if (c.type === 'factor') {
      const loadings = c.indicators.map((ind) => {
        const kc = cb ? cb.indicators.findIndex((x) => x.name === ind) : -1;
        if (cb && kc >= 0) return clampLoading(cb.stdLoadings[kc]);
        const kp = pls ? pls.indicators.findIndex((x) => x.name === ind) : -1;
        return pls && kp >= 0 ? clampLoading(pls.loadings[kp]) : 0.75;
      });
      return { ...base, loadings };
    }
    const weights = c.indicators.map((ind) => {
      const kp = pls ? pls.indicators.findIndex((x) => x.name === ind) : -1;
      return pls && kp >= 0 ? round(pls.weights[kp]) : 1;
    });
    return { ...base, weights, withinCor: 0.5 };
  });
  // The full structural model: the drawn paths and the moderators' main effects the diagram leaves implicit
  // (estimated either way: modelSpec adds them too).
  const structural = [...model.paths, ...impliedMainEffects(model)];
  const paths = structural.map((p) => {
    const f = name.get(p.from)!,
      t = name.get(p.to)!;
    let value = 0.3;
    if (cb) {
      const i = cb.constructs.indexOf(f),
        j = cb.constructs.indexOf(t);
      if (i >= 0 && j >= 0) value = cb.stdPaths[i][j];
    } else if (pls) {
      const i = pls.constructs.indexOf(f),
        j = pls.constructs.indexOf(t);
      if (i >= 0 && j >= 0) value = pls.pathCoef[i][j];
    }
    return { from: f, to: t, value: round(value) };
  });
  const exo = model.constructs
    .filter((c) => !structural.some((p) => p.to === c.id))
    .map((c) => c.name);
  const exoCor: PopulationSpec['exoCor'] = [];
  for (let a = 0; a < exo.length; a++)
    for (let b = a + 1; b < exo.length; b++) {
      let value = 0.3;
      const src = cb ?? pls;
      if (src) {
        const C = src.constructs,
          i = C.indexOf(exo[a]),
          j = C.indexOf(exo[b]);
        const m = cb ? cb.lvCor : pls!.constructCor;
        if (i >= 0 && j >= 0) value = round(m[i][j]);
      }
      exoCor.push({ a: exo[a], b: exo[b], value });
    }
  return { constructs, paths, exoCor, skew: 0, kurtosis: 0 };
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const clampLoading = (v: number) => round(Math.max(-0.95, Math.min(0.95, v)));

export const defaultDesign = (population: PopulationSpec): McDesign => ({
  population,
  estimators: ESTIMATOR_CHOICES.filter(
    (e) => e.id === 'PLS' || e.id === 'PLSc' || e.id === 'CB-ML',
  ),
  sampleSizes: [100, 200, 300, 500],
  replications: 200,
  seed: 2026,
  alpha: 0.05,
  bootSamples: 200,
  mcDraws: 1000,
});

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');

/**
 * A composite's indicator correlation matrix from a project file: kept when it is square with a row per
 * indicator, symmetrised from its lower triangle, 1 on the diagonal; population.ts checks the rest.
 */
function withinMatrixOf(c: Record<string, unknown>): { withinMatrix?: number[][] } {
  const m = c.withinMatrix;
  const k = Array.isArray(c.indicators) ? c.indicators.length : 0;
  if (!Array.isArray(m) || m.length !== k || k > 100) return {};
  if (!m.every((row) => Array.isArray(row) && row.length === k)) return {};
  const lower = (a: number, d: number) =>
    clampStrict((m[Math.max(a, d)] as unknown[])[Math.min(a, d)], -0.99, 0.99, 0);
  const withinMatrix = m.map((_, a) => m.map((__, d) => (a === d ? 1 : lower(a, d))));
  return { withinMatrix };
}

/** Indicators' own thresholds from a project file: kept when increasing (at most nine each; none: continuous). */
function ownCuts(o: Record<string, unknown>): {
  byIndicator?: { indicator: string; cuts: number[] }[];
} {
  if (!Array.isArray(o.byIndicator)) return {};
  const byIndicator = o.byIndicator
    .filter(isObj)
    .slice(0, 1000)
    .map((x) => ({
      indicator: str(x.indicator),
      cuts: Array.isArray(x.cuts)
        ? x.cuts.slice(0, 9).map((v) => clampStrict(v, -10, 10, NaN))
        : [NaN],
    }))
    .filter((x) => x.cuts.every((v, i) => Number.isFinite(v) && (i === 0 || v > x.cuts[i - 1])));
  return byIndicator.length ? { byIndicator } : {};
}

/** Parcelings from a project file: named, each with groups of item names per construct (parcelingError checks them). */
function parcelingsOf(raw: Record<string, unknown>): { parcelings?: McParceling[] } {
  if (!Array.isArray(raw.parcelings)) return {};
  const parcelings = raw.parcelings
    .filter(isObj)
    .slice(0, 20)
    .map((p) => ({
      label: str(p.label).slice(0, 60),
      parcels: (Array.isArray(p.parcels) ? p.parcels : [])
        .filter(isObj)
        .slice(0, 100)
        .map((x) => ({
          construct: str(x.construct),
          groups: (Array.isArray(x.groups) ? x.groups : [])
            .filter(Array.isArray)
            .slice(0, 1000)
            .map((g: unknown[]) => g.slice(0, 1000).map(str)),
        })),
    }))
    .filter((p) => p.label && p.parcels.length);
  return parcelings.length ? { parcelings } : {};
}

/** Printed thresholds from a project file: kept when they are one fewer than the categories and increasing. */
function ordinalCuts(o: Record<string, unknown>): { cuts?: number[] } {
  const k = Math.round(clampStrict(o.categories, 2, 10, 5));
  if (!Array.isArray(o.cuts) || o.cuts.length !== k - 1) return {};
  const cuts = o.cuts.map((v) => clampStrict(v, -10, 10, NaN));
  return cuts.every((v, i) => Number.isFinite(v) && (i === 0 || v > cuts[i - 1])) ? { cuts } : {};
}

/** Validate an untrusted design from a project file; null if unusable. */
export function parseDesign(raw: unknown): McDesign | null {
  if (!isObj(raw) || !isObj(raw.population)) return null;
  const p = raw.population;
  if (!Array.isArray(p.constructs) || !Array.isArray(p.paths) || p.constructs.length > 500)
    return null;
  const nums = (a: unknown, lo: number, hi: number) =>
    Array.isArray(a) ? a.slice(0, 1000).map((v) => clampStrict(v, lo, hi, 0)) : undefined;
  const population: PopulationSpec = {
    constructs: p.constructs.filter(isObj).map((c) => ({
      name: str(c.name),
      type: c.type === 'composite' ? 'composite' : 'factor',
      indicators: Array.isArray(c.indicators) ? c.indicators.slice(0, 1000).map(str) : [],
      loadings: nums(c.loadings, -0.999, 0.999),
      weights: nums(c.weights, -100, 100),
      withinCor: c.withinCor === undefined ? undefined : clampStrict(c.withinCor, -0.99, 0.99, 0.5),
      ...withinMatrixOf(c),
      ...(c.skew !== undefined ? { skew: clampStrict(c.skew, -5, 5, 0) } : {}),
      ...(c.kurtosis !== undefined ? { kurtosis: clampStrict(c.kurtosis, -1.2, 60, 0) } : {}),
      ...(c.omitted === true ? { omitted: true } : {}),
    })),
    paths: p.paths
      .filter(isObj)
      .slice(0, 5000)
      .map((x) => ({
        from: str(x.from),
        to: str(x.to),
        value: clampStrict(x.value, -0.999, 0.999, 0),
        ...(x.omitted === true ? { omitted: true } : {}),
      })),
    exoCor: Array.isArray(p.exoCor)
      ? p.exoCor
          .filter(isObj)
          .slice(0, 5000)
          // (a correlation of 1 is allowed: one factor split in two, as in Henseler et al. 2015)
          .map((x) => ({
            a: str(x.a),
            b: str(x.b),
            value: clampStrict(x.value, -1, 1, 0),
            ...(x.omitted === true ? { omitted: true } : {}),
          }))
      : [],
    skew: clampStrict(p.skew, -5, 5, 0),
    kurtosis: clampStrict(p.kurtosis, -1.2, 60, 0),
    ...(p.nonnormal === 'fleishman' ? { nonnormal: 'fleishman' as const } : {}),
    ...(Array.isArray(p.crossLoadings) && p.crossLoadings.length
      ? {
          crossLoadings: p.crossLoadings
            .filter(isObj)
            .slice(0, 5000)
            .map((x) => ({
              indicator: str(x.indicator),
              construct: str(x.construct),
              value: clampStrict(x.value, -0.999, 0.999, 0),
              ...(x.estimated === true ? { estimated: true } : {}),
            })),
        }
      : {}),
    ...(Array.isArray(p.errorCors) && p.errorCors.length
      ? {
          errorCors: p.errorCors
            .filter(isObj)
            .slice(0, 5000)
            .map((x) => ({
              a: str(x.a),
              b: str(x.b),
              value: clampStrict(x.value, -0.999, 0.999, 0),
            })),
        }
      : {}),
    ...(Array.isArray(p.interactions) && p.interactions.length
      ? {
          interactions: p.interactions
            .filter(isObj)
            .slice(0, 100)
            .map((x) => ({
              a: str(x.a),
              b: str(x.b),
              to: str(x.to),
              value: clampStrict(x.value, -0.999, 0.999, 0),
            })),
        }
      : {}),
  };
  const ids = Array.isArray(raw.estimators) ? raw.estimators.filter(isObj).map((e) => e.id) : [];
  const estimators = ESTIMATOR_CHOICES.filter((e) => ids.includes(e.id));
  const sizes = Array.isArray(raw.sampleSizes)
    ? raw.sampleSizes
        .map((v) => Math.round(clampStrict(v, 10, 100000, 0)))
        .filter((v) => v >= 10)
        .slice(0, 20)
    : [];
  return {
    population,
    estimators: estimators.length ? estimators : ESTIMATOR_CHOICES.slice(0, 1),
    sampleSizes: sizes.length ? sizes : [100, 200],
    replications: Math.round(clampStrict(raw.replications, 2, 100000, 200)),
    seed: Math.round(clampStrict(raw.seed, 0, 2 ** 31, 2026)),
    alpha: clampStrict(raw.alpha, 0.001, 0.2, 0.05),
    bootSamples: Math.round(clampStrict(raw.bootSamples, 0, 10000, 200)),
    mcDraws: Math.round(clampStrict(raw.mcDraws, 0, 1000000, 1000)),
    ...(raw.cbChecks === true ? { cbChecks: true } : {}),
    ...(raw.factorModel === true ? { factorModel: true } : {}),
    ...(raw.loadings === true ? { loadings: true } : {}),
    ...(raw.rmseaTests === true ? { rmseaTests: true } : {}),
    ...(raw.stdLv === true ? { stdLv: true } : {}),
    ...(raw.excludeImproper === true ? { excludeImproper: true } : {}),
    ...parcelingsOf(raw),
    ...(isObj(raw.ordinal)
      ? {
          ordinal: {
            categories: Math.round(clampStrict(raw.ordinal.categories, 2, 10, 5)),
            thresholds: raw.ordinal.thresholds === 'asymmetric' ? 'asymmetric' : 'symmetric',
            // printed thresholds (z-scores, one fewer than the categories, increasing), mirrored on every other
            // indicator when `alternate`
            ...ordinalCuts(raw.ordinal),
            ...(raw.ordinal.alternate === true ? { alternate: true } : {}),
            ...ownCuts(raw.ordinal),
          },
        }
      : {}),
    ...(isObj(raw.inference)
      ? {
          inference: {
            signChange: oneOf(
              raw.inference.signChange,
              ['none', 'individual', 'construct'] as const,
              'none',
            ),
            interval: oneOf(
              raw.inference.interval,
              ['percentile', 'normal', 'basic', 'bca'] as const,
              'percentile',
            ),
            ...(raw.inference.inadmissible === 'keep' ? { inadmissible: 'keep' as const } : {}),
          },
        }
      : {}),
    ...(isObj(raw.missing) && clampStrict(raw.missing.rate, 0, 0.5, 0) > 0
      ? {
          missing: {
            rate: clampStrict(raw.missing.rate, 0, 0.5, 0),
            mechanism:
              raw.missing.mechanism === 'MAR' ||
              raw.missing.mechanism === 'three-form' ||
              raw.missing.mechanism === 'wave-missing'
                ? raw.missing.mechanism
                : 'MCAR',
            ...(raw.missing.mechanism === 'wave-missing'
              ? { skip: Math.round(clampStrict(raw.missing.skip, 1, 20, 1)) }
              : {}),
            pls: raw.missing.pls === 'casewise' ? 'casewise' : 'mean',
            cb: raw.missing.cb === 'fiml' ? 'fiml' : 'casewise',
          },
        }
      : {}),
    ...(isObj(raw.plan) && Array.isArray(raw.plan.focal)
      ? {
          plan: {
            focal: raw.plan.focal.slice(0, 1000).map(str).filter(Boolean),
            target: clampStrict(raw.plan.target, 0.5, 0.99, 0.8),
            search: raw.plan.search === 'fixed' ? ('fixed' as const) : ('auto' as const),
            minN: Math.round(clampStrict(raw.plan.minN, 10, 100000, 50)),
            maxN: Math.round(clampStrict(raw.plan.maxN, 20, 100000, 1000)),
          },
        }
      : {}),
    ...(isObj(raw.groups) && Array.isArray(raw.groups.paths)
      ? {
          groups: {
            paths: raw.groups.paths
              .filter(isObj)
              .slice(0, 5000)
              .map((x) => ({
                from: str(x.from),
                to: str(x.to),
                value: clampStrict(x.value, -0.999, 0.999, 0),
              })),
          },
        }
      : {}),
  };
}
