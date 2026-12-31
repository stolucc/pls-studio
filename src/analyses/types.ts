import type { ComponentType } from 'react';
import type { CbResult } from '../engine/cbsem';
import type { BootstrapResult, Dataset, PlsResult } from '../engine/types';
import type { MiivResult } from '../engine/miiv';
import type { CpaResult } from '../rengine/cpa';
import type { InvarianceResult } from '../rengine/lavaan';
import type { DataInfo, ModelState, Settings } from '../model/project';

/** What an analysis can read from the open project. */
export interface AnalysisCtx {
  data: Dataset | null;
  info: DataInfo | null;
  settings: Settings;
  /** The PLS-SEM results, when they are current for the model and data. */
  pls: PlsResult | null;
  /** The CB-SEM results, when they are current for the model and data. */
  cb?: CbResult | null;
  projectName: string;
  /** The diagram (for analyses that offer its indicators, or build constructs). */
  model?: ModelState;
  /** The bootstrap, conditional process and invariance results, when current (the reporting cards describe them). */
  boot?: BootstrapResult | null;
  process?: CpaResult | null;
  invariance?: InvarianceResult | null;
  miiv?: MiivResult | null;
  /** The key of the current results (null when there are none): changes whenever the model, settings or data do. */
  resultsKey?: string | null;
}

/** The last completed run of an analysis card. */
export interface CardRun {
  at: number;
  /** Fingerprint of the inputs the run used (data columns, construct scores). */
  fingerprint: string;
  /** The options it ran with (JSON), to tell when they have changed since. */
  options: string;
  /** The packed result (codec.ts); absent when too large to keep, and never sent to shared projects. */
  packed?: string;
}

export type Card =
  | {
      id: string;
      kind: 'analysis';
      type: string;
      options: unknown;
      run?: CardRun;
      /** The user's own title (shown on the card, in the outline and the report instead of the analysis name). */ title?: string;
    }
  | { id: string; kind: 'heading' | 'note'; text: string };
export type AnalysisCard = Extract<Card, { kind: 'analysis' }>;

export type AnalysisGroup =
  | 'Model runs'
  | 'Data'
  | 'Basic statistics'
  | 'Measurement'
  | 'CB-SEM model'
  | 'PLS-SEM model'
  | 'Regression and causal inference'
  | 'Longitudinal'
  | 'Behaviour genetics'
  | 'Networks'
  | 'Necessary conditions'
  | 'Set-theoretic methods'
  | 'Reporting';

export interface OptionsProps<O> {
  options: O;
  set: (o: O) => void;
  ctx: AnalysisCtx;
  disabled: boolean;
}

/** One kind of analysis that lives as a card on the Analyses tab. */
// The registry holds analyses with different option and result types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface AnalysisType<O = any, R = any> {
  id: string;
  title: string;
  /** One line for the Add menu. */
  sub: string;
  /** Several Add-menu entries for one analysis, each with its starting options (e.g. factor analysis and PCA). */
  entries?: { title: string; sub: string; options: (defaults: O, ctx?: AnalysisCtx) => O }[];
  /** The card's title when it depends on the options. */
  cardTitle?: (o: O) => string;
  /** The card offers the built-in engine as well as R: its side panel shows the engine choice above Run. */
  engineChoice?: boolean;
  /** A frozen card (a snapshot): created with its result, never run, never stale. */
  frozen?: boolean;
  /** Options that only change how the result is shown: changing them does not make it stale. */
  display?: (keyof O & string)[];
  group: AnalysisGroup;
  defaults: (ctx: AnalysisCtx) => O;
  /** Validate options from a project file or a collaborator; null when unusable. */
  parseOptions: (raw: unknown) => O | null;
  Options: ComponentType<OptionsProps<O>>;
  /** `current`: the result still matches the options and data (actions that write into the data need it). */
  View: ComponentType<{ result: R; options: O; current: boolean }>;
  /**
   * The card works on the model on the canvas (it fits it, or reads its results or construct scores): when the Model
   * tab has no current results for the model, Run calculates the model first, so the Model tab and the card agree
   * (a function: only with these options, e.g. when the source is the construct scores).
   */
  fitsModel?: boolean | ((o: O) => boolean);
  /**
   * The card's own model (a model it defines itself, not the canvas's), drawn on the Model tab when the canvas has no
   * model: a diagram and a description; null when the options do not define one yet.
   */
  ModelView?: ComponentType<{ options: O; ctx: AnalysisCtx }>;
  /** Why the analysis cannot run with these options and inputs; null when it can. */
  blocked: (o: O, ctx: AnalysisCtx) => string | null;
  /** Fingerprint of the inputs it reads (null when they are not available). */
  fingerprint: (o: O, ctx: AnalysisCtx) => string | null;
  /** Run it; long runs may report progress (done of total). */
  run: (o: O, ctx: AnalysisCtx, progress: (done: number, total: number) => void) => Promise<R>;
  /** Stop a run beyond interrupting R (e.g. terminate worker threads). */
  cancel?: () => void;
  /** The R script for this run, when there is one. */
  script?: (o: O, ctx: AnalysisCtx) => Promise<string>;
  /** Short description of the options for the card header. */
  summary: (o: O) => string;
}
