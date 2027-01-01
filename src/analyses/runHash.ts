// Model versions for the run log: a run is identified by what determines its
// estimates (the model as the engines see it, the estimation settings and the
// data), so calculating an unchanged model again updates its card instead of
// adding one, and any change to one of the three starts a new version.
// Also the plain-language list of what changed between two versions.

import type { Dataset } from '../engine/types';
import {
  HOC_APPROACH_NAMES,
  toSpec,
  type DataInfo,
  type ModelState,
  type Settings,
} from '../model/project';
import { fingerprint } from './codec';
import type { AnalysisCard, Card } from './types';

export interface RunOptions {
  label: string;
  version: number;
  /** runHash of model, estimation settings and data: the version's identity. */
  hash: string;
  model: ModelState;
  settings: Settings;
  data: RunData;
  /** The version this one was edited from, when not the one before it (opened from the log). */
  from?: number;
  /** What changed from the previous version, in words. */
  changes: string[];
}
export type RunCard = AnalysisCard & { options: RunOptions };
export const runCards = (cards: Card[]): RunCard[] =>
  cards.filter((c): c is RunCard => c.kind === 'analysis' && c.type === 'run');
export const latestRun = (runs: RunCard[]) =>
  runs.reduce<RunCard | null>(
    (a, c) => (!a || c.options.version > a.options.version ? c : a),
    null,
  );

/** The version last opened from the log (runs.tsx sets it): the next new version notes it came from there. */
let openedFrom: number | null = null;
export const openedFromVersion = () => openedFrom;
export const setOpenedFrom = (v: number | null) => {
  openedFrom = v;
};

/**
 * Every setting by what it changes (the object must name every key of Settings, so a new setting cannot be left out):
 * - estimation: the estimates, always;
 * - imputation: the estimates when the missing values are imputed (missing: 'mi');
 * - inference: the bootstrap and intervals, added to a run, not part of its identity; except in conditional process
 *   analysis, whose bootstrap is part of its estimation (as resultsKey in the store);
 * - display: neither (styles, panels, the auto-calculate switch).
 * The seed is an inference option that also draws the imputations.
 */
export const SETTING_ROLES = {
  // (in this order: a run's identity lists its settings in it, so the ids of logged runs stay as they were)
  method: 'estimation',
  estimator: 'estimation',
  engine: 'estimation',
  plsPackage: 'estimation',
  plsApproach: 'estimation',
  hocApproach: 'estimation',
  consistent: 'estimation',
  scheme: 'estimation',
  maxIter: 'estimation',
  stopExp: 'estimation',
  missing: 'estimation',
  miImputations: 'estimation',
  interaction: 'estimation',
  probe: 'estimation',
  hc: 'estimation',
  counterfactual: 'estimation',
  plsFSquare: 'estimation',
  plscMoments: 'estimation',
  plsDG: 'estimation',
  plsGfi: 'estimation',
  miMethod: 'imputation',
  miAuxiliary: 'imputation',
  miNominal: 'imputation',
  bootSamples: 'inference',
  seed: 'inference',
  confidence: 'inference',
  bootTails: 'inference',
  bootInterval: 'inference',
  bootInadmissible: 'inference',
  autoCalculate: 'display',
  figure: 'display',
  efa: 'display',
  charts: 'display',
} as const satisfies Record<keyof Settings, 'estimation' | 'imputation' | 'inference' | 'display'>;

type Role = (typeof SETTING_ROLES)[keyof Settings];
const withRole = (role: Role) =>
  (Object.keys(SETTING_ROLES) as (keyof Settings)[]).filter((k) => SETTING_ROLES[k] === role);

/** Settings that change the estimates (as resultsKey in the store): inference options and styles are left out. */
export const ESTIMATION_KEYS = withRole('estimation');
/** Settings that change the estimates when the missing values are imputed. */
export const IMPUTATION_KEYS = withRole('imputation');
/** Inference options: kept with a run and listed when they change, but not part of its identity (a bootstrap is added to the run). */
export const INFERENCE_KEYS = withRole('inference');
/** Every setting a run keeps and restores: estimation, imputation and inference. */
export const RUN_KEYS = [...ESTIMATION_KEYS, ...IMPUTATION_KEYS, ...INFERENCE_KEYS];

/**
 * The settings that determine a run's estimates: the estimation settings; with imputed missing values, the
 * imputation settings and the seed that draws the imputations; in conditional process analysis, whose bootstrap is
 * part of the estimation, the inference options too. (Settings that do not apply are left out, so a run keeps its
 * identity when they change.)
 */
export function estimationSettings(s: Settings): Partial<Settings> {
  const keys: (keyof Settings)[] = [...ESTIMATION_KEYS];
  if (s.missing === 'mi') keys.push(...IMPUTATION_KEYS, 'seed');
  if (s.method === 'process') keys.push(...INFERENCE_KEYS);
  // (f²'s definition, added later: only when it is not the default, so runs logged before keep their ids, and
  // only for the built-in PLS engine, the one it applies to)
  const fSquareApplies =
    s.plsFSquare !== 'reestimate' && s.engine === 'builtin' && s.method === 'pls';
  // (likewise d_G's logarithm, which both PLS engines report)
  const dGApplies = s.plsDG !== 'ln' && s.method === 'pls';
  // (and the GFI's definition and PLSc's moments with interaction terms, added later still)
  const gfiApplies = s.plsGfi !== 'ULS' && s.method === 'pls';
  const momentsApplies = s.plscMoments !== 'estimated' && s.method === 'pls';
  const unique = [...new Set(keys)].filter(
    (k) =>
      (k !== 'plsFSquare' || fSquareApplies) &&
      (k !== 'plsDG' || dGApplies) &&
      (k !== 'plsGfi' || gfiApplies) &&
      (k !== 'plscMoments' || momentsApplies),
  );
  return Object.fromEntries(unique.map((k) => [k, s[k]])) as Partial<Settings>;
}

/** Identity of the data a run used: its columns and values, not the file name. */
export function dataFingerprint(data: Dataset | null): string {
  if (!data) return 'none';
  return fingerprint([
    JSON.stringify(data.names),
    ...(data.moments ? [JSON.stringify(data.moments)] : data.cols),
  ]);
}

export interface RunData {
  fingerprint: string;
  name: string;
  rows: number;
}
export const runData = (data: Dataset | null, info: DataInfo | null): RunData => ({
  fingerprint: dataFingerprint(data),
  name: info?.fileName ?? '',
  rows: info?.rows ?? 0,
});

/** The version id of a run: model specification + estimation settings + data. */
export function runHash(
  model: ModelState,
  settings: Settings,
  data: RunData | Dataset | null,
): string {
  const fp =
    data && 'fingerprint' in data ? data.fingerprint : dataFingerprint(data as Dataset | null);
  return fingerprint([
    JSON.stringify(toSpec(model)),
    JSON.stringify(estimationSettings(settings)),
    fp,
  ]);
}

const SETTING_NAMES: Partial<Record<keyof Settings, string>> = {
  method: 'method',
  estimator: 'estimator',
  engine: 'engine',
  plsPackage: 'PLS package',
  plsApproach: 'weighting approach',
  hocApproach: 'second-order approach',
  plsFSquare: 'f² definition',
  plsDG: 'd_G logarithm',
  plsGfi: 'GFI definition',
  plscMoments: 'PLSc latent moments',
  consistent: 'PLSc',
  scheme: 'weighting scheme',
  maxIter: 'max. iterations',
  stopExp: 'stop criterion (10^-k)',
  missing: 'missing values',
  miImputations: 'imputations',
  miMethod: 'imputation method',
  miAuxiliary: 'auxiliary variables',
  miNominal: 'nominal variables',
  interaction: 'latent interactions',
  probe: 'probing',
  hc: 'robust SEs',
  counterfactual: 'counterfactual',
  bootSamples: 'bootstrap subsamples',
  seed: 'seed',
  confidence: 'confidence level',
  bootTails: 'tests',
  bootInterval: 'bootstrap intervals',
  bootInadmissible: 'inadmissible bootstrap draws',
};
const METHOD_NAMES: Record<string, string> = {
  pls: 'PLS-SEM',
  cbsem: 'CB-SEM',
  process: 'conditional process analysis',
};
const show = (k: keyof Settings, v: unknown): string => {
  if (k === 'method') return METHOD_NAMES[String(v)] ?? String(v);
  if (k === 'consistent') return v ? 'on' : 'off';
  if (k === 'hocApproach')
    return HOC_APPROACH_NAMES[String(v) as keyof typeof HOC_APPROACH_NAMES] ?? String(v);
  if (k === 'confidence') return `${Math.round(Number(v) * 100)}%`;
  if (k === 'bootSamples' || k === 'seed') return Number(v).toLocaleString();
  if (v === null) return 'none';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
};

/** Settings that differ, as "estimator ML → MLM". */
export function settingChanges(
  a: Settings,
  b: Settings,
  keys: readonly (keyof Settings)[] = RUN_KEYS,
): string[] {
  return keys
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => `${SETTING_NAMES[k] ?? k} ${show(k, a[k])} → ${show(k, b[k])}`);
}

/** Model fields compared as a whole, in the order their changes are listed, with how a change is named. */
const MODEL_FIELD_NAMES = [
  ['ordered', 'ordered indicators'],
  ['count', 'count indicators'],
  ['defined', 'defined parameters'],
  ['newParameters', 'new parameters'],
  ['waldTests', 'Wald tests'],
  ['inequalities', 'inequalities'],
  ['positiveVariances', 'variance bounds'],
  ['bounds', 'bounded estimation'],
  ['meatHc', 'small-sample standard errors'],
  ['information', 'standard errors (information)'],
  ['wlsmvSe', 'WLSMV standard errors'],
  ['mimic', 'test statistic (Mplus)'],
  ['baseline', 'CFI/TLI baseline'],
  ['likelihood', 'sample-size convention'],
  ['sampleCovRescale', 'sample-size convention'],
  ['multigroup', 'groups'],
  ['multilevel', 'levels'],
  ['esem', 'ESEM blocks'],
  ['weights', 'weights'],
  ['cluster', 'sampling clusters'],
  ['threeWay', 'moderated moderations'],
] as const;

const nameOf = (m: ModelState) => new Map(m.constructs.map((c) => [c.id, c.name]));
const pathLabel = (m: ModelState, p: { from: string; to: string }) => {
  const n = nameOf(m);
  return `${n.get(p.from) ?? p.from} → ${n.get(p.to) ?? p.to}`;
};
const diffList = (before: string[], after: string[], what: string): string[] => {
  const b = new Set(before);
  const a = new Set(after);
  const out: string[] = [];
  const added = after.filter((x) => !b.has(x));
  const removed = before.filter((x) => !a.has(x));
  if (added.length) out.push(`+ ${what} ${added.join(', ')}`);
  if (removed.length) out.push(`− ${what} ${removed.join(', ')}`);
  return out;
};

/**
 * What changed from one version to the next, in words: constructs, their
 * indicators, modes and types, paths, moderations, correlations, the other
 * model fields, the settings and the data.
 */
export function describeChanges(
  prev: { model: ModelState; settings: Settings; data: RunData } | null,
  next: { model: ModelState; settings: Settings; data: RunData },
): string[] {
  if (!prev) return [];
  const out: string[] = [];
  const pm = prev.model;
  const nm = next.model;
  out.push(
    ...diffList(
      pm.constructs.map((c) => c.name),
      nm.constructs.map((c) => c.name),
      nm.constructs.length - pm.constructs.length === 1 && pm.constructs.length
        ? 'construct'
        : 'constructs',
    ),
  );
  for (const c of nm.constructs) {
    const p =
      pm.constructs.find((x) => x.id === c.id) ?? pm.constructs.find((x) => x.name === c.name);
    if (!p) continue;
    const ind = diffList(p.indicators, c.indicators, `indicators of ${c.name}:`);
    out.push(...ind.map((s) => s.replace(`indicators of ${c.name}: `, `${c.name}: `)));
    if (p.type !== c.type) out.push(`${c.name}: ${p.type} → ${c.type}`);
    if (p.mode !== c.mode) out.push(`${c.name}: Mode ${p.mode} → Mode ${c.mode}`);
    if (JSON.stringify(p.components ?? []) !== JSON.stringify(c.components ?? []))
      out.push(`${c.name}: components changed`);
    if (!!p.covariate !== !!c.covariate)
      out.push(`${c.name}: ${c.covariate ? 'now a covariate' : 'no longer a covariate'}`);
  }
  out.push(
    ...diffList(
      pm.paths.map((p) => pathLabel(pm, p)),
      nm.paths.map((p) => pathLabel(nm, p)),
      'path',
    ),
  );
  const modLabel = (m: ModelState, mo: { moderator: string; path: string; method?: string }) => {
    const p = m.paths.find((x) => x.id === mo.path);
    const moderator = nameOf(m).get(mo.moderator) ?? mo.moderator;
    const path = p ? pathLabel(m, p) : mo.path;
    let method = '';
    if (mo.method)
      method = ` (${mo.method === 'orthogonal' ? 'orthogonalising' : 'product indicators'})`;
    return `${moderator} on ${path}${method}`;
  };
  out.push(
    ...diffList(
      pm.moderations.map((x) => modLabel(pm, x)),
      nm.moderations.map((x) => modLabel(nm, x)),
      'moderation',
    ),
  );
  const corrLabel = (m: ModelState, k: { a: string; b: string; kind: string }) =>
    k.kind === 'construct'
      ? `${nameOf(m).get(k.a) ?? k.a} ↔ ${nameOf(m).get(k.b) ?? k.b}`
      : `${k.a} ↔ ${k.b}`;
  out.push(
    ...diffList(
      (pm.correlations ?? []).map((k) => corrLabel(pm, k)),
      (nm.correlations ?? []).map((k) => corrLabel(nm, k)),
      'correlation',
    ),
  );
  for (const [k, what] of MODEL_FIELD_NAMES) {
    if (JSON.stringify(pm[k] ?? null) !== JSON.stringify(nm[k] ?? null))
      out.push(`${what} changed`);
  }
  if (!!pm.constant !== !!nm.constant)
    out.push(nm.constant ? '+ mean structure (the constant)' : '− mean structure (the constant)');
  else if (nm.constant) {
    const label = (m: ModelState, t: { target: string; fixed?: number; label?: string }) => {
      let suffix = '';
      if (t.fixed !== undefined) suffix = ` = ${t.fixed}`;
      else if (t.label) suffix = ` (${t.label})`;
      return `${nameOf(m).get(t.target) ?? t.target}${suffix}`;
    };
    out.push(
      ...diffList(
        (pm.means ?? []).map((t) => label(pm, t)),
        (nm.means ?? []).map((t) => label(nm, t)),
        'mean',
      ),
    );
  }
  // Paths with fixed values or labels, and the like, count as model changes through the spec even when nothing above caught them.
  if (!out.length && JSON.stringify(toSpec(pm)) !== JSON.stringify(toSpec(nm)))
    out.push('model parameters changed');
  out.push(...settingChanges(prev.settings, next.settings));
  if (prev.data.fingerprint !== next.data.fingerprint) {
    const dataName = (d: typeof prev.data) => {
      const rows = d.rows ? ` (${d.rows.toLocaleString()} rows)` : '';
      return `${d.name || 'none'}${rows}`;
    };
    out.push(`data: ${dataName(prev.data)} → ${dataName(next.data)}`);
  }
  return out;
}
