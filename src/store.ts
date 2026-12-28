import { create, type StoreApi } from 'zustand';
import { constructGeometry } from './geometry';
import { circlesFor, placeModel, type PlacedModel } from './placement';
import { factorName } from './model/efa';
import { appendModifications, removalEntries, removalWarning } from './model/posthoc';
import type { FitTestResult } from './engine/bootstrap';
import type { CbResult } from './engine/cbsem';
import type { MiivResult } from './engine/miiv';
import type { BootstrapResult, Dataset, PlsResult } from './engine/types';
import type { CpaResult } from './rengine/cpa';
import type { InvarianceResult } from './rengine/lavaan';
import { setWarningSink } from './rengine/notices';
import { estimationKey } from './validation/exampleState';
import { autoLayout, suggestName } from './model/layout';
import { graphToModel, isSlotName, templateModel, templatePositions } from './process/canvas';
import { processGraph } from './process/fromModel';
import { materialise, mediatorRange, template } from './process/templates';
import {
  type InteractionMethod,
  createsCycle,
  DEFAULT_SETTINGS,
  newId,
  pruneCorrelations,
  pruneFixedLoadings,
  pruneDirectItems,
  pruneIndicatorPaths,
  toSpec,
  unconfirmedUncorrelated,
  type Construct,
  type Correlation,
  type CountKind,
  type Path,
  type DataInfo,
  type DefinedParameter,
  type NewParameter,
  type ModelState,
  type ParameterTerm,
  type Settings,
  type Side,
  type WaldTest,
  pruneMeans,
} from './model/project';
import type { HeldValue } from './model/heldValue';

export type Tool = 'select' | 'construct' | 'connect' | 'correlate';
export interface Selection {
  nodes: string[];
  edges: string[];
  moderations?: string[];
  correlations?: string[];
}
export const NO_SELECTION: Selection = { nodes: [], edges: [], moderations: [], correlations: [] };

export interface Toast {
  id: number;
  kind: 'error' | 'info' | 'success';
  text: string;
}

/** A warning or error kept for the session (Messages tab): package warnings, failed runs, refused actions. */
export interface Message {
  id: number;
  at: number;
  level: 'error' | 'warning' | 'info';
  text: string;
  source?: string;
}
const MAX_MESSAGES = 300;

export interface Results {
  pls: PlsResult | null;
  cb: CbResult | null;
  miiv: MiivResult | null;
  /** Bootstrap for whichever method the key describes. */
  boot: BootstrapResult | null;
  fitTest: FitTestResult | null;
  /** Conditional process analysis (estimates and bootstrap in one run). */
  process?: CpaResult | null;
  /** CB-SEM measurement invariance across groups (lavaan). */
  invariance?: InvarianceResult | null;
  /** Fingerprint of the model/settings/data the results were computed for. */
  key: string;
}

export type JobKind = 'estimate' | 'boot' | 'fittest';
export interface Job {
  kind: JobKind;
  done: number;
  total: number;
  workers?: number;
  /** Set for R calculations (no step count): what is running. */ label?: string;
}

/** `validation`: the record of what the examples and methods were checked against (components/validation). */
export type View = 'home' | 'editor' | 'validation';
/** The editor's workspace tabs: the dataset itself, the diagram with its results, or the analysis log. */
export type Workspace = 'data' | 'model' | 'analyses';

export interface CloudState {
  projectId: string;
  role: 'owner' | 'editor' | 'viewer';
  status: 'connecting' | 'online' | 'offline';
}

/** Collaborative undo (Y.UndoManager, own changes only) replaces the local history. */
export interface HistoryOverride {
  undo(): void;
  redo(): void;
}

export interface State {
  /** Identifies the project in the recent-projects store. */
  projectId: string;
  /** Set while the open project is a shared (server) project. */
  cloud: CloudState | null;
  /**
   * Set while the open project is an example: changes are allowed but never
   * kept (not autosaved), so reopening it gives the original.
   */
  example: string | null;
  /** The example's estimationKey (validation/exampleState.ts) when it opened: its results carry its validation while it is unchanged. */
  exampleBaseline: string | null;
  history: HistoryOverride | null;
  /** Undo/redo availability when `history` is set. */
  historyCounts: { undo: number; redo: number };
  view: View;
  /** The validation page: the example it opened at, and the view its back button returns to. */
  validationFocus: string | null;
  validationReturn: 'home' | 'editor';
  workspace: Workspace;
  projectName: string;
  model: ModelState;
  past: ModelState[];
  future: ModelState[];
  settings: Settings;
  data: Dataset | null;
  dataInfo: DataInfo | null;
  dataVersion: number;
  selection: Selection;
  selectedVars: string[];
  tool: Tool;
  results: Results | null;
  job: Job | null;
  toasts: Toast[];
  messages: Message[];
  dirty: boolean;
  showResultsOnDiagram: boolean;
  /** CB-SEM diagrams: draw error terms (ε) and disturbances (ζ). */
  showErrorTerms: boolean;
  /** Show the moderators' implied main effects (estimated, not drawn) as dashed arrows. */
  showImpliedEffects: boolean;
  /** The intercepts a mean structure implies: estimated either way; published diagrams usually leave them out. */
  showIntercepts: boolean;
  /** CB-SEM diagrams: standardised (std.all) or unstandardised estimates. */
  estimateScale: 'std' | 'unstd';
  resultsOpen: boolean;
  /** Multiple groups: every result tab shows the groups side by side instead of one group. */
  compareGroups: boolean;
  /** Incremented whenever the canvas should re-fit the view (project load, layout). */
  fitRequest: number;

  commit: (fn: (m: ModelState) => ModelState) => void;
  /**
   * A model edit and a settings change as one step: undo restores both, redo applies both (a
   * method switch that converts the model). In a collaborative session the settings change is
   * not part of the shared history.
   */
  commitWithSettings: (fn: (m: ModelState) => ModelState, patch: Partial<Settings>) => void;
  undo: () => void;
  redo: () => void;
  checkpoint: () => void;

  addConstruct: (x: number, y: number, indicators?: string[]) => string;
  /** Factors from an exploratory factor analysis, as common factors (one undo step); `correlate`: draw their correlations. */
  addFactors: (groups: string[][], correlate: boolean, names?: string[]) => string[];
  updateConstruct: (
    id: string,
    patch: Partial<
      Pick<
        Construct,
        | 'indicators'
        | 'shape'
        | 'color'
        | 'predefinedWeights'
        | 'name'
        | 'type'
        | 'mode'
        | 'side'
        | 'covariate'
        | 'components'
        | 'latent'
        | 'categorical'
        | 'dominant'
        | 'reliability'
        | 'freeError'
        | 'reliabilities'
        | 'componentLoadings'
        | 'directItems'
        | 'markerFree'
        | 'scaling'
        | 'hocDirection'
      >
    >,
  ) => void;
  /** CB-SEM: label a path coefficient, loading or drawn covariance (null removes it); equal labels = equal values. */
  setLabel: (
    target:
      | { kind: 'path'; id: string }
      | { kind: 'loading'; construct: string; indicator: string }
      | { kind: 'correlation'; id: string },
    label: string | null,
  ) => void;
  setDefined: (defined: DefinedParameter[]) => void;
  /** CB-SEM: parameters used only in constraints (Mplus NEW). */
  setNewParameters: (parameters: NewParameter[]) => void;
  setWaldTests: (tests: WaldTest[]) => void;
  setInequalities: (text: string) => void;
  setPositiveVariances: (on: boolean) => void;
  /** CB-SEM: hold, label or free (null) a variance, an indicator's intercept or a threshold; values per group with groups. */
  setHeldParameter: (
    key: Pick<ParameterTerm, 'kind' | 'target' | 'indicator' | 'threshold'>,
    value: HeldValue,
  ) => void;
  /** CB-SEM: a drawn covariance held, labelled, given values per group, or free (null). */
  setCorrelationValue: (id: string, value: HeldValue) => void;
  /** A loading's values per group (null or a single value: none; a single number or label goes to fixed / label). */
  setLoadingByGroup: (construct: string, indicator: string, value: HeldValue) => void;
  /** CB-SEM with ordinal indicators: the theta parameterisation (residual variances) instead of delta (scale factors). */
  setParameterization: (p: 'theta' | null) => void;
  /** CB-SEM: standard errors from the observed information, or lavaan's default (null). */
  setInformation: (information: 'observed' | 'expected' | null) => void;
  /** CB-SEM, WLSMV: lavaan 0.7's standard errors ('lavaan'), or Mplus's (null, the default). */
  setWlsmvSe: (se: 'lavaan' | null) => void;
  /** CB-SEM, WLSMV: Mplus 5's mean- and variance-adjusted test with estimated df, or the default (null). */
  setWlsmvTest: (test: 'meanVariance' | null) => void;
  /** CB-SEM, WLSMV, MLM and MLMV: Mplus's test statistic (WLSMV: lavaan mimic = "Mplus"; MLM / MLMV: h1.information = "unstructured"), or lavaan's (null). */
  setMimic: (mimic: 'Mplus' | null) => void;
  /** CB-SEM, ML: also report LISREL 8's indices from the normal-theory WLS χ² (C2). */
  setLisrelC2: (on: boolean) => void;
  setAmosCmin: (on: boolean) => void;
  setAmosSe: (on: boolean) => void;
  /** CB-SEM, ULS: weight each covariance twice, as LISREL and EQS do (on), or lavaan's equal weights (off). */
  setUlsWeights: (on: boolean) => void;
  /** CB-SEM: the CFI/TLI baseline of uncorrelated variables, or the default (null). */
  setBaseline: (baseline: 'independence' | null) => void;
  /** CB-SEM: the sample-size convention of χ²: lavaan's (N), Wishart (N − 1), or the matrix as given with N. */
  setConvention: (c: 'lavaan' | 'wishart' | 'asGiven') => void;
  /** Multiple-group CB-SEM results: show group `index` (diagram and tables). */
  showGroup: (index: number) => void;
  setCompareGroups: (on: boolean) => void;
  /** CB-SEM: exploratory SEM blocks and rotation (null removes them all). */
  setEsem: (esem: ModelState['esem'] | null) => void;
  /** CB-SEM: set or clear the two-level model. */
  setMultilevel: (ml: ModelState['multilevel'] | null) => void;
  /** CB-SEM sampling weights column (null: none). */
  setWeights: (column: string | null) => void;
  /** CB-SEM: the sampling clusters of a complex design (cluster-robust standard errors); null removes them. */
  setCluster: (column: string | null) => void;
  setStrata: (column: string | null) => void;
  /** CB-SEM sampling clusters and weights without strata: design-based moments (true) or lavaan's own (false). */
  setDesignBased: (on: boolean) => void;
  /** CB-SEM strata: Mplus's TYPE = COMPLEX sandwich (true) or the design-based moments (false, the default). */
  setStrataSandwich: (on: boolean) => void;
  /** CB-SEM survey design with strata: lavaan.survey's variance, estimator and Gamma options (undefined: the default). */
  setSurveyOptions: (o: {
    surveyVariance?: 'jackknife' | undefined;
    surveyEstimator?: 'wls' | undefined;
    surveyGamma?: 'yuan-bentler' | undefined;
  }) => void;
  /** CB-SEM: set or clear the multiple-group analysis. */
  setMultigroup: (mg: ModelState['multigroup'] | null) => void;
  /** Treat these indicators as ordered categorical (CB-SEM WLSMV; PLS-SEM OrdPLS), or as continuous again. */
  setOrdered: (names: string[], ordinal: boolean) => void;
  /** CB-SEM: declare these indicators counts of a kind (no longer ordinal), or continuous again (null). */
  setCount: (names: string[], kind: CountKind | null) => void;
  /** CB-SEM: hold a path coefficient, loading or drawn covariance at `value`, or free it (null). */
  fixParameter: (
    target:
      | { kind: 'path'; id: string }
      | { kind: 'loading'; construct: string; indicator: string }
      | { kind: 'correlation'; id: string },
    value: number | null,
  ) => void;
  moveConstruct: (id: string, x: number, y: number) => void;
  removeConstructs: (ids: string[]) => void;
  assignIndicators: (id: string, names: string[]) => void;
  removeIndicator: (id: string, name: string) => void;
  addPath: (from: string, to: string) => boolean;
  removePaths: (ids: string[]) => void;
  /** CB-SEM: remove direct effects on indicators (model.indicatorPaths) by id. */
  removeIndicatorPaths: (ids: string[]) => void;
  /** The constant (triangle) for means and intercepts, placed left of the model; `addMean` draws its arrow to a construct. */
  addConstant: () => void;
  moveConstant: (x: number, y: number) => void;
  addMean: (constructId: string) => boolean;
  setMean: (
    id: string,
    patch: { fixed?: number | null; label?: string | null; bias?: number | number[] | null },
  ) => void;
  deleteItems: (
    constructIds: string[],
    pathIds: string[],
    moderationIds?: string[],
    correlationIds?: string[],
  ) => void;
  addModeration: (moderatorId: string, pathId: string) => boolean;
  /** PLS-SEM (seminr): how the moderation's interaction term is built (undefined: two-stage). */
  setModerationMethod: (id: string, method: InteractionMethod | undefined) => void;
  /** Moderated moderation (conditional process analysis): `moderatorId` moderates the moderation `moderationId`. */
  addThreeWay: (moderatorId: string, moderationId: string) => boolean;
  /** Quadratic effect of a path's predictor (X² → Y). */
  addQuadratic: (pathId: string) => boolean;
  /** PLS-SEM: add or remove the Gaussian copula term of a path's predictor. */
  toggleCopula: (pathId: string) => void;
  /** How a path is drawn. */
  updatePath: (id: string, patch: Partial<Pick<Path, 'line' | 'curved'>>) => void;
  addNote: (x: number, y: number) => void;
  updateNote: (id: string, text: string) => void;
  moveNote: (id: string, x: number, y: number) => void;
  /** `zero`: fix two exogenous constructs as uncorrelated instead of adding a free covariance. */
  addCorrelation: (kind: Correlation['kind'], a: string, b: string, zero?: boolean) => boolean;
  /** Exogenous constructs without a drawn correlation: draw them all (`correlate`), or confirm them as uncorrelated. */
  resolveExogenousCorrelations: (correlate: boolean) => void;
  reversePath: (id: string) => void;
  /** Replace the model by PROCESS model `model` with `k` mediators (empty slots; covariates kept). */
  applyTemplate: (model: number, k: number) => boolean;
  /** Change the number of mediators of the recognised PROCESS model, keeping its variables. */
  setMediatorCount: (k: number) => boolean;
  layout: () => void;

  setSelection: (s: Selection) => void;
  select: (kind: 'construct' | 'path', id: string) => void;
  setSelectedVars: (v: string[]) => void;
  setTool: (t: Tool) => void;
  setSettings: (p: Partial<Settings>) => void;
  setData: (data: Dataset, info: DataInfo) => void;
  loadProject: (p: {
    name: string;
    model: ModelState;
    settings: Settings;
    data: Dataset | null;
    info: DataInfo | null;
    id?: string;
    example?: string;
  }) => void;
  /** Turn the open example into an ordinary project of one's own (kept from now on). */
  keepExample: () => void;
  setView: (v: View) => void;
  /** Open the validation page (at an example); its back button returns to the current view. */
  openValidation: (focus?: string) => void;
  closeValidation: () => void;
  setWorkspace: (w: Workspace) => void;
  newProject: () => void;
  setProjectName: (name: string) => void;
  markSaved: () => void;

  setJob: (j: Job | null) => void;
  setResults: (r: Partial<Omit<Results, 'key'>>, key: string) => void;
  /** Errors are also kept in Messages, unless `log` is false (the message is logged elsewhere). */
  toast: (kind: Toast['kind'], text: string, opts?: { log?: boolean }) => void;
  logMessage: (level: Message['level'], text: string, source?: string) => void;
  clearMessages: () => void;
  dismissToast: (id: number) => void;
  setShowResultsOnDiagram: (v: boolean) => void;
  setShowErrorTerms: (v: boolean) => void;
  setShowImpliedEffects: (v: boolean) => void;
  setShowIntercepts: (v: boolean) => void;
  setEstimateScale: (v: 'std' | 'unstd') => void;
  setResultsOpen: (v: boolean) => void;
}

const HISTORY = 100;

/**
 * Settings changed together with a model edit (commitWithSettings), keyed by the model the edit
 * produced: undoing that model restores `before`, redoing it applies `after`.
 */
const linkedSettings = new WeakMap<
  ModelState,
  { before: Partial<Settings>; after: Partial<Settings> }
>();

let lastReadOnlyToast = 0;
/** Viewers of shared projects cannot edit; tell them (at most every few seconds). */
function readOnly(s: State): boolean {
  if (s.cloud?.role !== 'viewer') return false;
  if (Date.now() - lastReadOnlyToast > 4000) {
    lastReadOnlyToast = Date.now();
    s.toast(
      'info',
      'You have view access to this shared project. Ask the owner for edit access to make changes.',
    );
  }
  return true;
}
let toastId = 0;
let messageId = 0;

/** A warning already logged in the last few seconds (the bridge logs R warnings as they arrive; results log them again). */
const RECENT_MS = 10_000;
const loggedRecently = (messages: Message[], text: string, now: number) =>
  messages.some((m) => m.text === text && now - m.at < RECENT_MS);

/** Every warning a new result carries (R packages or the built-in engine), added to the session's messages. */
function withWarnings(messages: Message[], r: Partial<Omit<Results, 'key'>>): Message[] {
  const added: Message[] = [];
  const now = Date.now();
  for (const v of Object.values(r)) {
    const res = v as {
      warnings?: unknown;
      notes?: unknown;
      engine?: { package?: string; version?: string };
    } | null;
    if (!res) continue;
    const source = res.engine?.package
      ? `${res.engine.package}${res.engine.version ? ` ${res.engine.version}` : ''}`
      : 'built-in engine';
    for (const [level, raw] of [
      ['warning', res.warnings],
      ['info', res.notes],
    ] as const) {
      let list: unknown[] = [];
      if (Array.isArray(raw)) list = raw;
      else if (raw != null) list = [raw];
      for (const w of list)
        if (typeof w === 'string' && w.trim() && !loggedRecently(messages, w, now))
          added.push({ id: ++messageId, at: now, level, text: w, source });
    }
  }
  return added.length ? [...messages, ...added].slice(-MAX_MESSAGES) : messages;
}

export const emptyModel = (): ModelState => ({ constructs: [], paths: [], moderations: [] });

/** Fingerprint used to tell whether results still describe the current model. */
export function resultsKey(s: Pick<State, 'model' | 'settings' | 'dataVersion'>): string {
  // Inference options and the figure style do not change the estimates.
  const {
    autoCalculate: _a,
    bootSamples: _b,
    seed: _s,
    confidence: _c,
    bootTails: _t,
    bootInterval: _v,
    bootInadmissible: _i,
    figure: _f,
    charts: _h,
    ...plsSettings
  } = s.settings;
  // Conditional process analysis bootstraps as part of estimation; it also depends on
  // moderated moderations and covariate flags, and nothing in it reads correlations.
  if (s.settings.method === 'process') {
    const { autoCalculate: _j, figure: _g, charts: _i, ...settings } = s.settings;
    const { covariances: _k, ...spec } = toSpec(s.model);
    const three = (s.model.threeWay ?? []).map((t) => [t.moderation, t.moderator]);
    return JSON.stringify([spec, three, settings, s.dataVersion]);
  }
  // Correlations only enter CB-SEM, so drawing one does not make PLS results stale.
  const { covariances: _k, ...plsSpec } = toSpec(s.model);
  // (the seed also draws the imputations: with imputed missing values it changes the estimates)
  const imputationSeed = s.settings.missing === 'mi' ? [s.settings.seed] : [];
  return JSON.stringify([
    s.settings.method === 'pls' ? plsSpec : toSpec(s.model),
    plsSettings,
    s.dataVersion,
    ...imputationSeed,
  ]);
}

type SetState = StoreApi<State>['setState'];
type GetState = StoreApi<State>['getState'];

/** Undo and redo of model edits (local history; a collaborative session brings its own). */
export function historySlice(set: SetState, get: GetState) {
  return {
    commit: (fn) => {
      if (readOnly(get())) return;
      // What a change leaves dangling (correlations, direct effects, means of removed constructs) goes with it.
      const prune = (m: ModelState) =>
        pruneMeans(pruneCorrelations(pruneIndicatorPaths(pruneDirectItems(pruneFixedLoadings(m)))));
      set((s) =>
        s.history
          ? { model: prune(fn(s.model)), dirty: true }
          : {
              model: prune(fn(s.model)),
              past: [...s.past.slice(-HISTORY + 1), s.model],
              future: [],
              dirty: true,
            },
      );
    },
    commitWithSettings: (fn, patch) => {
      if (readOnly(get())) return;
      if (get().history) {
        get().commit(fn);
        get().setSettings(patch);
        return;
      }
      const current = get().settings;
      const before = Object.fromEntries(
        Object.keys(patch).map((k) => [k, current[k as keyof Settings]]),
      ) as Partial<Settings>;
      // (a fresh object, so that the link belongs to this step only)
      get().commit((m) => ({ ...fn(m) }));
      linkedSettings.set(get().model, { before, after: patch });
      set((s) => ({ settings: { ...s.settings, ...patch } }));
    },
    checkpoint: () => set((s) => ({ past: [...s.past.slice(-HISTORY + 1), s.model], future: [] })),
    undo: () => {
      if (get().history) {
        get().history!.undo();
        return;
      }
      set((s) => {
        const prev = s.past.at(-1);
        if (!prev) return s;
        const link = linkedSettings.get(s.model);
        return {
          ...(link ? { settings: { ...s.settings, ...link.before } } : {}),
          model: prev,
          past: s.past.slice(0, -1),
          future: [s.model, ...s.future],
          dirty: true,
          selection: NO_SELECTION,
        };
      });
    },
    redo: () => {
      if (get().history) {
        get().history!.redo();
        return;
      }
      set((s) => {
        const next = s.future[0];
        if (!next) return s;
        const link = linkedSettings.get(next);
        return {
          ...(link ? { settings: { ...s.settings, ...link.after } } : {}),
          model: next,
          past: [...s.past, s.model],
          future: s.future.slice(1),
          dirty: true,
          selection: NO_SELECTION,
        };
      });
    },
  } satisfies Partial<State>;
}

/** Drawing constructs and their indicators, the constant and its means, and notes; deleting items. */
export function constructSlice(set: SetState, get: GetState) {
  return {
    addConstruct: (x, y, indicators = []) => {
      const id = newId('c');
      get().commit((m) => {
        const name = suggestName(
          indicators,
          m.constructs.map((c) => c.name),
          m.constructs.length + 1,
        );
        const constructs = m.constructs.map((c) => ({
          ...c,
          indicators: c.indicators.filter((i) => !indicators.includes(i)),
        }));
        return {
          ...m,
          constructs: [
            ...constructs,
            { id, name, type: 'factor', mode: 'A', indicators, x, y, side: 'left' as Side },
          ],
        };
      });
      set({ selection: { nodes: [id], edges: [] }, tool: 'select' });
      return id;
    },
    addFactors: (groups, correlate, names) => {
      const ids = groups.map(() => newId('c'));
      get().commit((m) => {
        const all = groups.flat();
        let constructs = m.constructs.map((c) => ({
          ...c,
          indicators: c.indicators.filter((i) => !all.includes(i)),
        }));
        const top = constructs.length ? Math.max(...constructs.map((c) => c.y)) + 300 : 0;
        groups.forEach((indicators, k) => {
          const taken = constructs.map((c) => c.name);
          const name = names?.[k]
            ? factorName(indicators, names[k], taken)
            : suggestName(indicators, taken, constructs.length + 1);
          constructs = [
            ...constructs,
            {
              id: ids[k],
              name,
              type: 'factor',
              mode: 'A',
              indicators,
              x: (k % 4) * 320,
              y: top + Math.floor(k / 4) * 260,
              side: 'left' as Side,
            },
          ];
        });
        const pairs = correlate
          ? ids.flatMap((a, i) =>
              ids.slice(i + 1).map((b) => ({ id: newId('k'), kind: 'construct' as const, a, b })),
            )
          : [];
        return { ...m, constructs, correlations: [...(m.correlations ?? []), ...pairs] };
      });
      set({ selection: { nodes: ids, edges: [] }, tool: 'select' });
      return ids;
    },
    updateConstruct: (id, patch) =>
      get().commit((m) => ({
        ...m,
        constructs: m.constructs.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      })),
    moveConstruct: (id, x, y) =>
      readOnly(get())
        ? undefined
        : set((s) => ({
            dirty: true,
            model: {
              ...s.model,
              constructs: s.model.constructs.map((c) => (c.id === id ? { ...c, x, y } : c)),
            },
          })),
    // Delegates to deleteItems so dangling paths and moderations go too.
    removeConstructs: (ids) => get().deleteItems(ids, []),
    assignIndicators: (id, names) =>
      get().commit((m) => {
        // Conditional process slots (X, M1, W, …) take the name of the single variable dropped on them.
        const slot = m.constructs.find((c) => c.id === id);
        const rename =
          get().settings.method === 'process' &&
          slot &&
          slot.indicators.length === 0 &&
          isSlotName(slot.name) &&
          names.length === 1 &&
          !m.constructs.some((c) => c.name === names[0]);
        return {
          ...m,
          constructs: m.constructs.map((c) =>
            c.id === id
              ? {
                  ...c,
                  ...(rename ? { name: names[0] } : {}),
                  indicators: [...c.indicators, ...names.filter((n) => !c.indicators.includes(n))],
                }
              : { ...c, indicators: c.indicators.filter((i) => !names.includes(i)) },
          ),
        };
      }),
    removeIndicator: (id, name) =>
      get().commit((m) => ({
        ...m,
        constructs: m.constructs.map((c) =>
          c.id === id ? { ...c, indicators: c.indicators.filter((i) => i !== name) } : c,
        ),
      })),
    addConstant: () => {
      const { model } = get();
      if (model.constant) return;
      const left = Math.min(
        0,
        ...selectPlacedModel(get()).constructs.map((c) => c.x - constructGeometry(c).rx),
      );
      const top = model.constructs.length
        ? model.constructs.reduce((a, c) => a + c.y, 0) / model.constructs.length
        : 0;
      get().commit((m) => ({ ...m, constant: { x: left - 160, y: top } }));
      // (the triangle is drawn only with an arrow on show: a new one has none but its intercepts)
      set({ showIntercepts: true });
    },
    moveConstant: (x, y) =>
      readOnly(get())
        ? undefined
        : set((s) =>
            s.model.constant ? { dirty: true, model: { ...s.model, constant: { x, y } } } : {},
          ),
    addMean: (constructId) => {
      const { model, toast } = get();
      if (!model.constant || !model.constructs.some((c) => c.id === constructId)) return false;
      if (model.means?.some((t) => t.target === constructId)) {
        toast('info', 'That construct already has a mean arrow.');
        return false;
      }
      const id = newId('m');
      get().commit((m) => ({ ...m, means: [...(m.means ?? []), { id, target: constructId }] }));
      return true;
    },
    setMean: (id, patch) =>
      get().commit((m) => ({
        ...m,
        means: (m.means ?? []).map((t) => {
          if (t.id !== id) return t;
          const { fixed: _f, label: _l, bias: _b, ...rest } = t;
          const fixed = patch.fixed === undefined ? t.fixed : (patch.fixed ?? undefined);
          const label = patch.label === undefined ? t.label : (patch.label ?? undefined);
          const bias = patch.bias === undefined ? t.bias : (patch.bias ?? undefined);
          return {
            ...rest,
            ...(fixed !== undefined ? { fixed } : {}),
            ...(label && fixed === undefined ? { label } : {}),
            ...(bias !== undefined ? { bias } : {}),
          };
        }),
      })),
    addNote: (x, y) => {
      const id = `note-${newId('n')}`;
      get().commit((m) => ({ ...m, notes: [...(m.notes ?? []), { id, x, y, text: '' }] }));
      set({ selection: { ...NO_SELECTION, nodes: [id] } });
    },
    updateNote: (id, text) =>
      get().commit((m) => ({
        ...m,
        notes: (m.notes ?? []).map((k) => (k.id === id ? { ...k, text } : k)),
      })),
    moveNote: (id, x, y) =>
      readOnly(get())
        ? undefined
        : set((s) => ({
            dirty: true,
            model: {
              ...s.model,
              notes: (s.model.notes ?? []).map((k) => (k.id === id ? { ...k, x, y } : k)),
            },
          })),
    deleteItems: (constructIds, pathIds, moderationIds = [], correlationIds = []) => {
      if (
        constructIds.length === 0 &&
        pathIds.length === 0 &&
        moderationIds.length === 0 &&
        correlationIds.length === 0
      )
        return;
      // CB-SEM: deleted paths go in the post hoc modification log with their p in the last result.
      const st = get();
      const lastCb = st.settings.method === 'cbsem' ? st.results?.cb : null;
      const removals = removalEntries(st.model, pathIds, lastCb, Date.now());
      get().commit((m) => {
        const paths = m.paths.filter(
          (p) =>
            !pathIds.includes(p.id) &&
            !constructIds.includes(p.from) &&
            !constructIds.includes(p.to),
        );
        const keep = new Set(paths.map((p) => p.id));
        const moderations = m.moderations.filter(
          (mo) =>
            !moderationIds.includes(mo.id) &&
            keep.has(mo.path) &&
            !constructIds.includes(mo.moderator),
        );
        const keptMods = new Set(moderations.map((mo) => mo.id));
        // The constant travels with the nodes ('constant'), its arrows with the edges (their ids); pruneMeans drops the rest.
        const { constant, means, ...others } = m;
        const dropConstant = constructIds.includes('constant');
        return {
          ...others,
          ...(constant && !dropConstant ? { constant } : {}),
          ...(means && !dropConstant
            ? { means: means.filter((t) => !pathIds.includes(t.id)) }
            : {}),
          constructs: m.constructs
            .filter((c) => !constructIds.includes(c.id))
            .map((c) =>
              c.components?.some((x) => constructIds.includes(x))
                ? { ...c, components: c.components.filter((x) => !constructIds.includes(x)) }
                : c,
            ),
          paths,
          moderations,
          ...(m.copulas ? { copulas: m.copulas.filter((k) => keep.has(k.path)) } : {}),
          ...(m.notes ? { notes: m.notes.filter((k) => !constructIds.includes(k.id)) } : {}),
          ...(m.correlations
            ? { correlations: m.correlations.filter((k) => !correlationIds.includes(k.id)) }
            : {}),
          ...(m.threeWay
            ? {
                threeWay: m.threeWay.filter(
                  (t) =>
                    !moderationIds.includes(t.id) &&
                    keptMods.has(t.moderation) &&
                    !constructIds.includes(t.moderator),
                ),
              }
            : {}),
          ...(removals.length ? appendModifications(m.modifications, removals) : {}),
        };
      });
      set({ selection: NO_SELECTION });
      const streak = removals.length ? removalWarning(get().model.modifications) : null;
      if (streak) get().toast('info', streak);
    },
  } satisfies Partial<State>;
}

/** Drawing arrows: paths, moderations (quadratic and three-way too), copula terms and correlations. */
export function arrowSlice(set: SetState, get: GetState) {
  return {
    addPath: (from, to) => {
      const { model, toast } = get();
      if (model.paths.some((p) => p.from === from && p.to === to)) return false;
      // CB-SEM estimates non-recursive models (reciprocal paths, loops); PLS-SEM and process analysis need recursive ones.
      const cb = get().settings.method === 'cbsem';
      if (model.paths.some((p) => p.from === to && p.to === from) && !cb) {
        toast(
          'error',
          'A path already runs the other way. Use "Reverse" on it instead, or switch to CB-SEM for a reciprocal effect.',
        );
        return false;
      }
      if (createsCycle(model.paths, from, to)) {
        if (!cb) {
          toast(
            'error',
            'That path would create a cycle. PLS-SEM models must be recursive; CB-SEM estimates non-recursive models.',
          );
          return false;
        }
        toast(
          'info',
          'Non-recursive model: each construct in the loop needs a predictor the other lacks (an instrument) to be identified.',
        );
      }
      const id = newId('p');
      get().commit((m) => ({ ...m, paths: [...m.paths, { id, from, to }] }));
      return true;
    },
    removePaths: (ids) => get().deleteItems([], ids),
    removeIndicatorPaths: (ids) => {
      if (!get().model.indicatorPaths?.some((p) => ids.includes(p.id))) return;
      get().commit((m) => {
        const kept = (m.indicatorPaths ?? []).filter((p) => !ids.includes(p.id));
        const { indicatorPaths: _p, ...rest } = m;
        return kept.length ? { ...rest, indicatorPaths: kept } : rest;
      });
    },
    updatePath: (id, patch) =>
      get().commit((m) => ({
        ...m,
        paths: m.paths.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      })),
    reversePath: (id) => {
      const { model, toast } = get();
      const p = model.paths.find((q) => q.id === id);
      if (!p) return;
      const others = model.paths.filter((q) => q.id !== id);
      if (others.some((q) => q.from === p.to && q.to === p.from)) {
        toast('error', 'A path already runs that way.');
        return;
      }
      if (createsCycle(others, p.to, p.from) && get().settings.method !== 'cbsem') {
        toast(
          'error',
          'Reversing this path would create a cycle. PLS-SEM models must be recursive; CB-SEM estimates non-recursive models.',
        );
        return;
      }
      get().commit((m) => ({
        ...m,
        paths: m.paths.map((q) => (q.id === id ? { ...q, from: q.to, to: q.from } : q)),
      }));
    },
    toggleCopula: (pathId) => {
      get().commit((m) => {
        if (!m.paths.some((p) => p.id === pathId)) return m;
        const has = m.copulas?.some((k) => k.path === pathId);
        const copulas = has
          ? m.copulas!.filter((k) => k.path !== pathId)
          : [...(m.copulas ?? []), { id: `gc-${pathId}`, path: pathId }];
        const { copulas: _old, ...rest } = m;
        return copulas.length ? { ...rest, copulas } : rest;
      });
    },
    addQuadratic: (pathId) => {
      const p = get().model.paths.find((q) => q.id === pathId);
      return p ? get().addModeration(p.from, pathId) : false;
    },
    addModeration: (moderatorId, pathId) => {
      const { model, toast } = get();
      const p = model.paths.find((q) => q.id === pathId);
      if (!p) return false;
      // The predictor "moderating" its own path is its quadratic effect (X²).
      if (moderatorId === p.to) {
        toast('error', 'The outcome of a path cannot moderate it.');
        return false;
      }
      if (model.moderations.some((mo) => mo.moderator === moderatorId && mo.path === pathId))
        return false;
      // The moderation implies the moderator's main effect on the outcome (as in PROCESS): it is
      // estimated without being drawn (toSpec), so it must not close a cycle.
      const drawn = model.paths.some((q) => q.from === moderatorId && q.to === p.to);
      if (!drawn && createsCycle(model.paths, moderatorId, p.to)) {
        toast(
          'error',
          'This moderator lies downstream of the outcome; moderating would create a cycle.',
        );
        return false;
      }
      const id = newId('m');
      get().commit((m) => ({
        ...m,
        moderations: [...m.moderations, { id, moderator: moderatorId, path: pathId }],
      }));
      set({ selection: { nodes: [], edges: [], moderations: [id] } });
      return true;
    },
    setModerationMethod: (id, method) =>
      get().commit((m) => ({
        ...m,
        moderations: m.moderations.map((mo) => {
          if (mo.id !== id) return mo;
          const { method: _old, ...rest } = mo;
          return method ? { ...rest, method } : rest;
        }),
      })),
    addThreeWay: (moderatorId, moderationId) => {
      const { model, toast } = get();
      const mo = model.moderations.find((x) => x.id === moderationId);
      const p = mo && model.paths.find((q) => q.id === mo.path);
      if (!mo || !p) return false;
      if ([p.from, p.to, mo.moderator].includes(moderatorId)) {
        toast(
          'error',
          'A moderated moderation needs a third variable: not the predictor, outcome or first moderator.',
        );
        return false;
      }
      if ((model.threeWay ?? []).some((t) => t.moderation === moderationId)) {
        toast(
          'error',
          'This moderation is already moderated; at most a three-way interaction is available.',
        );
        return false;
      }
      const id = newId('t');
      get().commit((m) => ({
        ...m,
        threeWay: [...(m.threeWay ?? []), { id, moderation: moderationId, moderator: moderatorId }],
      }));
      set({ selection: { nodes: [], edges: [], moderations: [id] } });
      return true;
    },
    addCorrelation: (kind, a, b, zero = false) => {
      const { model, toast } = get();
      if (a === b) return false;
      // Drawing a correlation between two constructs fixed at zero replaces the zero: now estimated.
      const fixed =
        !zero &&
        (model.correlations ?? []).find(
          (k) =>
            k.zero && k.kind === kind && ((k.a === a && k.b === b) || (k.a === b && k.b === a)),
        );
      if (fixed) {
        const id = newId('k');
        get().commit((m) => ({
          ...m,
          correlations: [
            ...(m.correlations ?? []).filter((k) => k.id !== fixed.id),
            { id, kind, a, b },
          ],
        }));
        set({ selection: { nodes: [], edges: [], moderations: [], correlations: [id] } });
        const name = (id: string) => model.constructs.find((c) => c.id === id)?.name ?? id;
        toast('info', `${name(a)} and ${name(b)} are correlated now (no longer fixed at zero).`);
        return true;
      }
      if (
        (model.correlations ?? []).some(
          (k) => k.kind === kind && ((k.a === a && k.b === b) || (k.a === b && k.b === a)),
        )
      ) {
        toast('info', 'These two are already correlated.');
        return false;
      }
      if (kind === 'construct') {
        const covariate = model.constructs.find((c) => (c.id === a || c.id === b) && c.covariate);
        if (covariate) {
          toast(
            'error',
            `${covariate.name} is an observed covariate; its covariances are fixed at the sample values.`,
          );
          return false;
        }
      } else {
        const single = model.constructs.find(
          (c) =>
            c.indicators.length === 1 && (c.indicators.includes(a) || c.indicators.includes(b)),
        );
        if (single) {
          toast(
            'error',
            `${single.name} has a single indicator, which has no measurement error to correlate.`,
          );
          return false;
        }
      }
      const id = newId('k');
      get().commit((m) => ({
        ...m,
        correlations: [
          ...(m.correlations ?? []),
          { id, kind, a, b, ...(zero ? { zero: true } : {}) },
        ],
      }));
      set({ selection: { nodes: [], edges: [], moderations: [], correlations: [id] } });
      return true;
    },
    resolveExogenousCorrelations: (correlate) => {
      const pairs = unconfirmedUncorrelated(get().model);
      if (!pairs.length) return;
      get().commit((m) => ({
        ...m,
        correlations: [
          ...(m.correlations ?? []),
          ...pairs.map(([a, b]) => ({
            id: newId('k'),
            kind: 'construct' as const,
            a: a.id,
            b: b.id,
            ...(correlate ? {} : { zero: true }),
          })),
        ],
      }));
      const plural = pairs.length > 1 ? 's' : '';
      get().toast(
        'info',
        correlate
          ? `Drew ${pairs.length} correlation${plural} between exogenous constructs.`
          : `Kept ${pairs.length} pair${plural} of exogenous constructs uncorrelated (fixed at zero; right-click a construct pair’s correlation to change it).`,
      );
    },
  } satisfies Partial<State>;
}

/** Whole-model edits: PROCESS templates and automatic layout. */
export function layoutSlice(set: SetState, get: GetState) {
  return {
    applyTemplate: (number, k) => {
      const tp = template(number);
      if (!tp) return false;
      get().commit((m) => templateModel(tp, k, m));
      set((s) => ({ selection: NO_SELECTION, fitRequest: s.fitRequest + 1 }));
      return true;
    },
    setMediatorCount: (k) => {
      const { model, toast } = get();
      const found = processGraph(model).recognised;
      const tp = found && template(found.model);
      if (!found || !tp) return false;
      const [lo, hi] = mediatorRange(tp);
      if (k < lo || k > hi) {
        toast(
          'error',
          `PROCESS model ${tp.model} takes ${lo === hi ? lo : `${lo} to ${hi}`} mediators.`,
        );
        return false;
      }
      const taken = new Set(model.constructs.map((c) => c.name));
      const m = found.roles.m.slice(0, k);
      for (let i = 1; m.length < k; i++)
        if (!taken.has(`M${i}`) && !m.includes(`M${i}`)) m.push(`M${i}`);
      const roles = { ...found.roles, m };
      get().commit((prev) =>
        graphToModel(materialise(tp, roles), prev, templatePositions(tp, roles)),
      );
      set((s) => ({ selection: NO_SELECTION, fitRequest: s.fitRequest + 1 }));
      return true;
    },
    layout: () => {
      get().commit((m) => ({ ...m, constructs: autoLayout(m) }));
      set((s) => ({ fitRequest: s.fitRequest + 1 }));
    },
  } satisfies Partial<State>;
}

/** Parameters and estimation options kept with the model: labels, held and fixed values, constraints, ESEM, levels, groups. */
export function parameterSlice(_set: SetState, get: GetState) {
  return {
    setLabel: (target, label) =>
      get().commit((m) => {
        const set = <T extends { label?: string }>(x: T): T => {
          const { label: _l, ...rest } = x;
          return (label ? { ...rest, label } : rest) as T;
        };
        if (target.kind === 'path')
          return { ...m, paths: m.paths.map((p) => (p.id === target.id ? set(p) : p)) };
        if (target.kind === 'correlation')
          return {
            ...m,
            correlations: (m.correlations ?? []).map((k) => (k.id === target.id ? set(k) : k)),
          };
        return {
          ...m,
          constructs: m.constructs.map((c) => {
            if (c.id !== target.construct) return c;
            const { [target.indicator]: _old, ...rest } = c.loadingLabels ?? {};
            const loadingLabels = label ? { ...rest, [target.indicator]: label } : rest;
            const { loadingLabels: _x, ...base } = c;
            return Object.keys(loadingLabels).length ? { ...base, loadingLabels } : base;
          }),
        };
      }),
    setDefined: (defined) =>
      get().commit((m) => {
        const { defined: _d, ...rest } = m;
        return defined.length ? { ...rest, defined } : rest;
      }),
    setNewParameters: (parameters) =>
      get().commit((m) => {
        const { newParameters: _n, ...rest } = m;
        return parameters.length ? { ...rest, newParameters: parameters } : rest;
      }),
    setWaldTests: (tests) =>
      get().commit((m) => {
        const { waldTests: _w, ...rest } = m;
        return tests.length ? { ...rest, waldTests: tests } : rest;
      }),
    setInequalities: (text) =>
      get().commit((m) => {
        const { inequalities: _i, ...rest } = m;
        return text.trim() ? { ...rest, inequalities: text } : rest;
      }),
    setPositiveVariances: (on) =>
      get().commit((m) => {
        const { positiveVariances: _p, ...rest } = m;
        return on ? { ...rest, positiveVariances: true } : rest;
      }),
    setHeldParameter: (key, value) =>
      get().commit((m) => {
        const same = (t: ParameterTerm) =>
          t.kind === key.kind &&
          t.target === key.target &&
          !!t.indicator === !!key.indicator &&
          (key.kind !== 'threshold' || (t.threshold ?? 1) === (key.threshold ?? 1));
        const kept = (m.parameters ?? []).filter((t) => !same(t));
        const old = (m.parameters ?? []).find(same);
        const parameters =
          value === null
            ? kept
            : [
                ...kept,
                {
                  id: old?.id ?? newId('v'),
                  kind: key.kind,
                  target: key.target,
                  ...(key.indicator ? { indicator: true } : {}),
                  ...(key.kind === 'threshold' ? { threshold: key.threshold ?? 1 } : {}),
                  ...value,
                },
              ];
        const { parameters: _p, ...rest } = m;
        return parameters.length ? { ...rest, parameters } : rest;
      }),
    setLoadingByGroup: (construct, indicator, value) =>
      get().commit((m) => ({
        ...m,
        constructs: m.constructs.map((c) => {
          if (c.id !== construct) return c;
          const { [indicator]: _g, ...groups } = c.loadingsByGroup ?? {};
          const { [indicator]: _f, ...fixed } = c.fixedLoadings ?? {};
          const { [indicator]: _l, ...labels } = c.loadingLabels ?? {};
          const { loadingsByGroup: _a, fixedLoadings: _b, loadingLabels: _c, ...base } = c;
          if (value && 'byGroup' in value) groups[indicator] = value.byGroup;
          if (value && 'fixed' in value) fixed[indicator] = value.fixed;
          if (value && 'label' in value) labels[indicator] = value.label;
          return {
            ...base,
            ...(Object.keys(fixed).length ? { fixedLoadings: fixed } : {}),
            ...(Object.keys(labels).length ? { loadingLabels: labels } : {}),
            ...(Object.keys(groups).length ? { loadingsByGroup: groups } : {}),
          };
        }),
      })),
    setCorrelationValue: (id, value) =>
      get().commit((m) => ({
        ...m,
        correlations: (m.correlations ?? []).map((k) => {
          if (k.id !== id) return k;
          const { fixed: _f, label: _l, byGroup: _g, ...rest } = k;
          return value === null ? rest : { ...rest, ...value };
        }),
      })),
    setParameterization: (p) =>
      get().commit((m) => {
        const { parameterization: _p, ...rest } = m;
        return p ? { ...rest, parameterization: p } : rest;
      }),
    setInformation: (information) =>
      get().commit((m) => {
        const { information: _i, ...rest } = m;
        return information ? { ...rest, information } : rest;
      }),
    setWlsmvSe: (se) =>
      get().commit((m) => {
        const { wlsmvSe: _s, ...rest } = m;
        return se ? { ...rest, wlsmvSe: se } : rest;
      }),
    setWlsmvTest: (test) =>
      get().commit((m) => {
        const { wlsmvTest: _t, ...rest } = m;
        return test ? { ...rest, wlsmvTest: test } : rest;
      }),
    setMimic: (mimic) =>
      get().commit((m) => {
        const { mimic: _m, ...rest } = m;
        return mimic ? { ...rest, mimic } : rest;
      }),
    setLisrelC2: (on) =>
      get().commit((m) => {
        const { lisrelC2: _c, ...rest } = m;
        return on ? { ...rest, lisrelC2: true } : rest;
      }),
    setAmosCmin: (on) =>
      get().commit((m) => {
        const { amosCmin: _a, ...rest } = m;
        return on ? { ...rest, amosCmin: true } : rest;
      }),
    setAmosSe: (on) =>
      get().commit((m) => {
        const { amosSe: _a, ...rest } = m;
        return on ? { ...rest, amosSe: true } : rest;
      }),
    setUlsWeights: (on) =>
      get().commit((m) => {
        const { ulsWeights: _u, ...rest } = m;
        return on ? { ...rest, ulsWeights: 'lisrel' as const } : rest;
      }),
    setBaseline: (baseline) =>
      get().commit((m) => {
        const { baseline: _b, ...rest } = m;
        return baseline ? { ...rest, baseline } : rest;
      }),
    setConvention: (c) =>
      get().commit((m) => {
        const { likelihood: _l, sampleCovRescale: _r, ...rest } = m;
        if (c === 'wishart') return { ...rest, likelihood: 'wishart' };
        if (c === 'asGiven') return { ...rest, sampleCovRescale: false };
        return rest;
      }),
    setEsem: (esem) =>
      get().commit((m) => {
        const { esem: _e, ...rest } = m;
        const blocks = esem?.blocks.filter((b) => b.constructs.length >= 2) ?? [];
        return esem && blocks.length ? { ...rest, esem: { ...esem, blocks } } : rest;
      }),
    setMultilevel: (ml) =>
      get().commit((m) => {
        const { multilevel: _l, ...rest } = m;
        return ml ? { ...rest, multilevel: ml } : rest;
      }),
    setWeights: (column) =>
      get().commit((m) => {
        const { weights: _w, ...rest } = m;
        return column ? { ...rest, weights: column } : rest;
      }),
    setCluster: (column) =>
      get().commit((m) => {
        const { cluster: _c, ...rest } = m;
        return column ? { ...rest, cluster: column } : rest;
      }),
    setStrata: (column) =>
      get().commit((m) => {
        // (without strata the survey options mean nothing unless the clusters and weights are fitted
        // design-based: then they stay)
        const {
          strata: _s,
          strataMethod: _sm,
          surveyVariance: _v,
          surveyEstimator: _e,
          surveyGamma: _g,
          ...rest
        } = m;
        return column || m.designBased
          ? {
              ...rest,
              ...(column ? { strata: column } : {}),
              ...(column && m.strataMethod ? { strataMethod: m.strataMethod } : {}),
              ...(m.surveyVariance ? { surveyVariance: m.surveyVariance } : {}),
              ...(m.surveyEstimator ? { surveyEstimator: m.surveyEstimator } : {}),
              ...(m.surveyGamma ? { surveyGamma: m.surveyGamma } : {}),
            }
          : rest;
      }),
    setDesignBased: (on) =>
      get().commit((m) => {
        if (on) return { ...m, designBased: true };
        const { designBased: _d, ...rest } = m;
        if (rest.strata) return rest;
        // (back to lavaan's cluster = and sampling.weights: the survey options mean nothing then)
        const { surveyVariance: _v, surveyEstimator: _e, surveyGamma: _g, ...plain } = rest;
        return plain;
      }),
    setStrataSandwich: (on) =>
      get().commit((m) => {
        const { strataMethod: _sm, ...rest } = m;
        return on && m.strata ? { ...rest, strataMethod: 'sandwich' } : rest;
      }),
    setSurveyOptions: (o) =>
      get().commit((m) => {
        const next = { ...m };
        for (const key of ['surveyVariance', 'surveyEstimator', 'surveyGamma'] as const) {
          if (!(key in o)) continue;
          if (o[key] === undefined) delete next[key];
          else Object.assign(next, { [key]: o[key] });
        }
        return next;
      }),
    setMultigroup: (mg) =>
      get().commit((m) => {
        const { multigroup: _g, ...rest } = m;
        return mg ? { ...rest, multigroup: mg } : rest;
      }),
    setOrdered: (names, ordinal) =>
      get().commit((m) => {
        const now = new Set(m.ordered ?? []);
        for (const n of names) {
          if (ordinal) now.add(n);
          else now.delete(n);
        }
        // (an ordinal indicator is not a count)
        const count = Object.fromEntries(
          Object.entries(m.count ?? {}).filter(([k]) => !(ordinal && names.includes(k))),
        );
        const { ordered: _o, count: _c, ...rest } = m;
        return {
          ...rest,
          ...(now.size ? { ordered: [...now] } : {}),
          ...(Object.keys(count).length ? { count } : {}),
        };
      }),
    setCount: (names, kind) =>
      get().commit((m) => {
        const count = Object.fromEntries(
          Object.entries(m.count ?? {}).filter(([k]) => !names.includes(k)),
        );
        if (kind) for (const n of names) count[n] = kind;
        const ordered = (m.ordered ?? []).filter((x) => !(kind && names.includes(x)));
        const { ordered: _o, count: _c, ...rest } = m;
        return {
          ...rest,
          ...(ordered.length ? { ordered } : {}),
          ...(Object.keys(count).length ? { count } : {}),
        };
      }),
    fixParameter: (target, value) =>
      get().commit((m) => {
        const set = <T extends { fixed?: number }>(x: T): T => {
          const { fixed: _f, ...rest } = x;
          return (value === null ? rest : { ...rest, fixed: value }) as T;
        };
        if (target.kind === 'path')
          return { ...m, paths: m.paths.map((p) => (p.id === target.id ? set(p) : p)) };
        if (target.kind === 'correlation')
          return {
            ...m,
            correlations: (m.correlations ?? []).map((k) => (k.id === target.id ? set(k) : k)),
          };
        return {
          ...m,
          constructs: m.constructs.map((c) => {
            if (c.id !== target.construct) return c;
            const { [target.indicator]: _old, ...rest } = c.fixedLoadings ?? {};
            const fixedLoadings = value === null ? rest : { ...rest, [target.indicator]: value };
            const { fixedLoadings: _x, ...base } = c;
            return Object.keys(fixedLoadings).length ? { ...base, fixedLoadings } : base;
          }),
        };
      }),
  } satisfies Partial<State>;
}

/** The open project: settings, data, loading and starting projects, its name and saved state. */
export function projectSlice(set: SetState, get: GetState) {
  return {
    setSettings: (p) => {
      if (!readOnly(get())) set((s) => ({ settings: { ...s.settings, ...p }, dirty: true }));
    },
    setData: (data, dataInfo) =>
      set((s) => ({
        data,
        dataInfo,
        dataVersion: s.dataVersion + 1,
        dirty: true,
        selectedVars: [],
      })),
    loadProject: ({ name, model, settings, data, info, id, example }) =>
      set((s) => ({
        projectId: id ?? newId('proj'),
        view: 'editor',
        workspace: 'model',
        cloud: null,
        example: example ?? null,
        history: null,
        historyCounts: { undo: 0, redo: 0 },
        exampleBaseline: example ? estimationKey(model, settings, s.dataVersion + 1) : null,
        projectName: name,
        model,
        settings,
        data,
        dataInfo: info,
        dataVersion: s.dataVersion + 1,
        past: [],
        future: [],
        selection: NO_SELECTION,
        selectedVars: [],
        results: null,
        dirty: false,
        resultsOpen: false,
        fitRequest: s.fitRequest + 1,
        messages: [],
      })),
    newProject: () =>
      set((s) => ({
        projectId: newId('proj'),
        view: 'editor',
        workspace: 'model',
        cloud: null,
        example: null,
        exampleBaseline: null,
        history: null,
        historyCounts: { undo: 0, redo: 0 },
        projectName: 'Untitled model',
        model: emptyModel(),
        settings: DEFAULT_SETTINGS,
        data: null,
        dataInfo: null,
        dataVersion: s.dataVersion + 1,
        past: [],
        future: [],
        selection: NO_SELECTION,
        selectedVars: [],
        results: null,
        dirty: false,
        resultsOpen: false,
        messages: [],
      })),
    setProjectName: (projectName) => {
      if (!readOnly(get())) set({ projectName: projectName.slice(0, 100), dirty: true });
    },
    markSaved: () => set({ dirty: false }),
    keepExample: () =>
      set((s) =>
        s.example
          ? {
              example: null,
              exampleBaseline: null,
              projectId: newId('proj'),
              projectName: s.projectName.replace(/^Example: /, ''),
              dirty: true,
            }
          : {},
      ),
  } satisfies Partial<State>;
}

/** Running calculations and their results. */
export function resultsSlice(set: SetState, _get: GetState) {
  return {
    setJob: (job) => set({ job }),
    setResults: (r, key) =>
      set((s) => {
        const base =
          s.results && s.results.key === key
            ? s.results
            : { pls: null, cb: null, miiv: null, boot: null, fitTest: null, process: null, key };
        return {
          results: { ...base, ...r, key },
          resultsOpen: true,
          fitRequest: s.resultsOpen ? s.fitRequest : s.fitRequest + 1,
          messages: withWarnings(s.messages, r),
        };
      }),
    setCompareGroups: (compareGroups) => set({ compareGroups }),
    showGroup: (index) =>
      set((s) => {
        const cb = s.results?.cb;
        const g = cb?.groups;
        if (!s.results || !cb || !g || !g.results[index]) return s;
        // The bootstrap follows: each group's (or level's) statistics.
        const boot = s.results.boot?.byBlock?.[index]
          ? { ...s.results.boot, stats: s.results.boot.byBlock[index] }
          : s.results.boot;
        return {
          results: {
            ...s.results,
            boot,
            cb: {
              ...g.results[index],
              groups: g,
              groupIndex: index,
              modindices: cb.modindices,
              wald: cb.wald,
            },
          },
        };
      }),
  } satisfies Partial<State>;
}

/** What is shown: selection, tool, view and workspace, and the diagram's display switches. */
export function viewSlice(set: SetState, _get: GetState) {
  return {
    setSelection: (selection) => set({ selection }),
    select: (kind, id) =>
      set({
        selection: kind === 'construct' ? { nodes: [id], edges: [] } : { nodes: [], edges: [id] },
      }),
    setSelectedVars: (selectedVars) => set({ selectedVars }),
    setTool: (tool) => set({ tool }),
    setView: (view) => set({ view }),
    openValidation: (focus) =>
      set((s) => {
        // Where "back" leads: the editor, wherever the validation page was opened from before, or home.
        let validationReturn: State['validationReturn'] = 'home';
        if (s.view === 'editor') validationReturn = 'editor';
        else if (s.view === 'validation') validationReturn = s.validationReturn;
        return { view: 'validation', validationFocus: focus ?? null, validationReturn };
      }),
    closeValidation: () => set((s) => ({ view: s.validationReturn, validationFocus: null })),
    setWorkspace: (workspace) => set({ workspace }),
    setShowErrorTerms: (showErrorTerms) => set({ showErrorTerms }),
    setShowImpliedEffects: (showImpliedEffects) => set({ showImpliedEffects }),
    setShowIntercepts: (showIntercepts) => set({ showIntercepts }),
    setEstimateScale: (estimateScale) => set({ estimateScale }),
    setShowResultsOnDiagram: (showResultsOnDiagram) => set({ showResultsOnDiagram }),
    setResultsOpen: (resultsOpen) => set({ resultsOpen }),
  } satisfies Partial<State>;
}

/** Toasts and the session's messages. */
export function messageSlice(set: SetState, get: GetState) {
  return {
    toast: (kind, text, opts) => {
      if (kind === 'error' && opts?.log !== false) get().logMessage('error', text);
      const id = ++toastId;
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
      setTimeout(() => get().dismissToast(id), kind === 'error' ? 7000 : 3500);
    },
    logMessage: (level, text, source) =>
      set((s) => ({
        messages: [
          ...s.messages,
          { id: ++messageId, at: Date.now(), level, text, ...(source ? { source } : {}) },
        ].slice(-MAX_MESSAGES),
      })),
    clearMessages: () => set({ messages: [] }),
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  } satisfies Partial<State>;
}

export const useStore = create<State>((set, get) => ({
  projectId: newId('proj'),
  cloud: null,
  example: null,
  exampleBaseline: null,
  history: null,
  historyCounts: { undo: 0, redo: 0 },
  view: 'home',
  validationFocus: null,
  validationReturn: 'home',
  workspace: 'model',
  projectName: 'Untitled model',
  model: emptyModel(),
  past: [],
  future: [],
  settings: DEFAULT_SETTINGS,
  data: null,
  dataInfo: null,
  dataVersion: 0,
  selection: NO_SELECTION,
  selectedVars: [],
  tool: 'select',
  results: null,
  job: null,
  toasts: [],
  messages: [],
  dirty: false,
  showResultsOnDiagram: true,
  showErrorTerms: true,
  showImpliedEffects: true,
  showIntercepts: false,
  estimateScale: 'std',
  resultsOpen: false,
  compareGroups: false,
  fitRequest: 0,
  ...historySlice(set, get),
  ...constructSlice(set, get),
  ...arrowSlice(set, get),
  ...layoutSlice(set, get),
  ...parameterSlice(set, get),
  ...projectSlice(set, get),
  ...resultsSlice(set, get),
  ...viewSlice(set, get),
  ...messageSlice(set, get),
}));

/**
 * The model laid out under the current settings (placement.ts), for everything that draws it: the same object while the
 * model and the circle style are unchanged, and unchanged constructs keep their placed object (memoised arrows key on it).
 */
export const selectPlacedModel = (() => {
  let last: { model: ModelState; circle: boolean; placed: PlacedModel } | null = null;
  return (s: Pick<State, 'model' | 'settings'>): PlacedModel => {
    const circle = circlesFor(s.settings.figure, s.settings.method);
    if (!last || last.model !== s.model || last.circle !== circle)
      last = { model: s.model, circle, placed: placeModel(s.model, circle, last?.placed) };
    return last.placed;
  };
})();

/** Results only when they match the current model; otherwise null. */
export function useFreshResults(): Results | null {
  return useStore((s) => (s.results && s.results.key === resultsKey(s) ? s.results : null));
}

// Warnings of every R call (also panels that keep their results to themselves) go to Messages.
setWarningSink((warnings, source, level = 'warning') =>
  useStore.setState((s) => {
    const now = Date.now();
    const added = [...new Set(warnings)]
      .filter((w) => !loggedRecently(s.messages, w, now))
      .map((text): Message => ({ id: ++messageId, at: now, level, text, source }));
    return added.length ? { messages: [...s.messages, ...added].slice(-MAX_MESSAGES) } : {};
  }),
);
