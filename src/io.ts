import type { RPackage } from './rengine/bridge';
import { dataSource } from './model/dataSource';
import { bootOptionsOf, plsOptionsOf } from './runOptions';
import { MAX_FILE_BYTES, parseCsv } from './engine/dataset';
import { choiceDialog, confirmDialog, numberDialog } from './components/Overlays';
import { parseCovMatrixCsv, parseNacovCsv } from './examples/matrix';
import { dataFileFormat, readDataFile, readPackageFile } from './data/readFile';
import { safeFileName, downloadBlob, downloadText } from './format';
import {
  parseProject,
  serializeProject,
  toSpec,
  type DataInfo,
  type ModelState,
  type Settings,
} from './model/project';
import { validateModel } from './model/validate';
import { covarianceDataset } from './data/covariance';
import { datasetCsv } from './data/datasetCsv';
import { withExampleCategories } from './data/columns';
import type { Dataset } from './engine/types';
import { makeSample } from './sample';
import { addAnalysis, loadCards, useAnalyses } from './analyses/store';
import { parseCards, withLegacySimulation } from './analyses/persist';
import { analysisType } from './analyses/registry';
import {
  getRecent,
  migrateLegacyAutosave,
  recentPersistent,
  saveRecent,
  type RecentEntry,
} from './recent';
import type { BuiltinExample } from './examples/textbook';
import type { RemoteData } from './examples/remote/source';
import type { ChosenFile } from './examples/remote/load';
import type { PackageDataset } from './examples/bundledData';
import { useStore } from './store';
import type { CbEstimator } from './engine/cbsem';
import type { IpmaOptions } from './engine/ipma';
import { processInput } from './process/input';
import { switchMethod } from './methodSwitch';

/**
 * The file dialog's filter per kind of file. AMOS models get none: browsers on macOS
 * (Safari) map an extension to a system file type, and .amw has none, so every file
 * would be greyed out; the file is checked after it is chosen instead.
 */
export const FILE_FILTERS = { amos: '' } as const;

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * Before replacing the current project. Projects are kept in Recent projects,
 * so normally the current one is just flushed there; only when browser storage
 * is unavailable, or the flush fails (storage full), do we ask before
 * discarding unsaved changes.
 */
async function confirmDiscard(action: string): Promise<boolean> {
  const s = useStore.getState();
  if (s.model.constructs.length === 0 && !s.data) return true;
  const persistent = await recentPersistent();
  if (persistent && (await autosave())) return true;
  if (!s.dirty) return true;
  const why = persistent
    ? 'the current model could not be kept in Recent projects (the browser’s storage is full or blocked)'
    : 'this browser cannot keep the current model in Recent projects';
  return confirmDialog({
    title: 'Discard unsaved changes?',
    body: `${action} will replace the current model, and ${why}. Save it to a file first if you want to keep it.`,
    confirmLabel: 'Discard changes',
    danger: true,
  });
}

/** Start a fresh project and import a data file into it (from the home screen). */
export async function newProjectFromData() {
  const f = await pickFile(DATA_FILES);
  if (!f) return;
  if (!(await confirmDiscard('Starting a new project'))) return;
  useStore.getState().newProject();
  loadCards([]);
  await importCsv(f);
}

/** The data files the import accepts: delimited text, SPSS, Stata and Excel. */
const DATA_FILES = '.csv,.tsv,.txt,text/csv,.sav,.zsav,.dta,.xlsx,.xls';

/** SPSS, Stata and Excel files, read by R; Excel asks for the sheet when there are several. */
async function importDataFile(f: File) {
  const s = useStore.getState();
  s.toast('info', `Reading ${f.name} in R…`);
  try {
    let r = await readDataFile(f);
    if (r.sheets.length > 1) {
      const k = await numberDialog({
        title: 'Which sheet?',
        body: `${f.name} has ${r.sheets.length} sheets: ${r.sheets.map((x, i) => `${i + 1}. ${x}`).join(', ')}. The data must be one table with the variable names in the first row.`,
        confirmLabel: 'Import',
        field: { label: 'Sheet number', min: 1, max: r.sheets.length, integer: true, initial: '1' },
      });
      if (k === null) return;
      if (k > 1) r = await readDataFile(f, r.sheets[k - 1]);
    }
    s.setData(r.data, r.info);
    const missingInds = s.model.constructs
      .flatMap((c) => c.indicators)
      .filter((i) => !r.data.names.includes(i));
    const excluded = r.info.excluded;
    let skipped = '';
    if (excluded.length) {
      const firstNames = excluded
        .slice(0, 3)
        .map((x) => x.name)
        .join(', ');
      const more = excluded.length > 3 ? ', …' : '';
      skipped = ` ${excluded.length} column(s) skipped (${firstNames}${more}).`;
    }
    s.toast(
      missingInds.length ? 'error' : 'success',
      missingInds.length
        ? `Loaded ${f.name}, but ${missingInds.length} indicator(s) in the model are not in this file.`
        : `Loaded ${r.info.rows} rows × ${r.data.names.length} variables.${skipped}`,
    );
  } catch (err) {
    const { rMessage } = await import('./rengine/bridge');
    s.toast('error', `Could not read ${f.name}: ${rMessage(err)}`);
  }
}

export async function importCsv(file?: File | null) {
  const f = file ?? (await pickFile(DATA_FILES));
  if (!f) return;
  const s = useStore.getState();
  if (f.size > MAX_FILE_BYTES) {
    s.toast('error', 'File is larger than 50 MB.');
    return;
  }
  if (dataFileFormat(f.name)) {
    await importDataFile(f);
    return;
  }
  try {
    const text = await f.text();
    const matrix = parseCovMatrixCsv(text);
    if (matrix) {
      await importMatrix(f.name, matrix);
      return;
    }
    const parsed = parseCsv(text);
    if (parsed.dataset.names.length === 0) throw new Error('No numeric columns were found.');
    s.setData(parsed.dataset, {
      fileName: f.name.slice(0, 200),
      rows: parsed.rows,
      missingCells: parsed.missingCells,
      excluded: parsed.excludedColumns,
    });
    const missingInds = s.model.constructs
      .flatMap((c) => c.indicators)
      .filter((i) => !parsed.dataset.names.includes(i));
    const excluded = parsed.excludedColumns.length
      ? ` ${parsed.excludedColumns.length} non-numeric column(s) skipped.`
      : '';
    for (const w of parsed.warnings) s.logMessage('warning', w, 'CSV import');
    const stray = parsed.warnings.length
      ? ` Non-numeric cells in ${parsed.warnings.length} numeric column(s) were read as missing (see Messages).`
      : '';
    s.toast(
      missingInds.length ? 'error' : 'success',
      missingInds.length
        ? `Loaded ${f.name}, but ${missingInds.length} indicator(s) in the model are not in this file.`
        : `Loaded ${parsed.rows} rows × ${parsed.dataset.names.length} variables.${excluded}${stray}`,
    );
  } catch (err) {
    s.toast(
      'error',
      `Could not read ${f.name}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/** A labelled square covariance matrix: ask for N and optionally a NACOV file (for MLM/MLMV). */
async function importMatrix(
  fileName: string,
  m: { names: string[]; S: number[][]; means?: number[] },
) {
  const s = useStore.getState();
  const n = await numberDialog({
    title: 'Covariance matrix detected',
    body:
      `${fileName} is a ${m.names.length} × ${m.names.length} covariance matrix${m.means ? ' with the variables’ means' : ''}. ` +
      `CB-SEM can be estimated from it (ML, GLS, ULS; MLM/MLMV with a NACOV file${m.means ? '; means and intercepts too' : ''}). ` +
      'PLS and bootstrapping need raw data.',
    confirmLabel: 'Use matrix',
    field: { label: 'Sample size N', min: 3, max: 1e8, integer: true },
  });
  if (n === null) return;
  let nacov: number[][] | undefined;
  if (
    await confirmDialog({
      title: 'Add a NACOV matrix?',
      body: 'An asymptotic covariance matrix of the sample covariances (e.g. lavaan’s NACOV) enables robust MLM and MLMV estimation. You can skip this.',
      confirmLabel: 'Choose NACOV file',
    })
  ) {
    const nf = await pickFile('.csv,.txt,text/csv');
    if (nf) {
      try {
        nacov = parseNacovCsv(await nf.text(), m.names.length);
      } catch (err) {
        s.toast('error', err instanceof Error ? err.message : String(err));
      }
    }
  }
  s.setData(
    {
      names: m.names,
      cols: [],
      moments: { S: m.S, n, ...(nacov ? { nacov } : {}), ...(m.means ? { means: m.means } : {}) },
    },
    {
      fileName: fileName.slice(0, 200),
      rows: n,
      missingCells: 0,
      excluded: [],
      kind: 'matrix',
      hasNacov: !!nacov,
    },
  );
  // A matrix is estimated by CB-SEM only; the switch follows the method rules (main-effect paths
  // when leaving process analysis, composites converted after confirmation).
  const was = useStore.getState().settings.method;
  const switched = was !== 'cbsem' && (await switchMethod('cbsem'));
  let method = '';
  if (switched) method = ' Switched to CB-SEM.';
  else if (useStore.getState().settings.method !== 'cbsem')
    method = ' Switch the method to CB-SEM to estimate the model from it.';
  useStore
    .getState()
    .toast(
      'success',
      `Loaded a ${m.names.length}-variable covariance matrix (N = ${n})${nacov ? ' with NACOV' : ''}.${method}`,
    );
}

/** A project file's cards; the models kept in them are migrated from the file's format with its data. */
export function projectCards(p: ReturnType<typeof parseProject>) {
  const origin = { version: p.version, data: p.data };
  return withLegacySimulation(parseCards(p.analyses, origin), p.simulation);
}

export async function openProject() {
  if (!(await confirmDiscard('Opening a project'))) return;
  const f = await pickFile('.json,.plsproj,application/json');
  if (!f) return;
  const s = useStore.getState();
  if (f.size > MAX_FILE_BYTES * 2) {
    s.toast('error', 'Project file is too large.');
    return;
  }
  try {
    const p = parseProject(await f.text());
    s.loadProject({
      name: f.name.replace(/\.(plsproj\.)?json$|\.plsproj$/i, '').slice(0, 100) || 'Untitled model',
      ...p,
    });
    loadCards(projectCards(p));
    void autosave();
    s.toast('success', `Opened ${f.name}.`);
  } catch (err) {
    s.toast('error', err instanceof Error ? err.message : String(err));
  }
}

export type ScriptTarget = 'model' | 'bootstrap' | 'fittest' | 'invariance' | { ipma: IpmaOptions };

/**
 * Download the self-contained R script for the current model: exactly the code
 * the R engine runs for that analysis (lavaan / MIIVsem for CB-SEM, cSEM /
 * seminr for PLS, cSEM for the fit test and IPMA), with the data embedded.
 */
export async function exportRScript(what: ScriptTarget = 'model') {
  const s = useStore.getState();
  try {
    s.toast('info', 'Preparing the R script…');
    const r = await buildRScript(what);
    downloadText(r.file, r.text, 'text/x-r-source');
    s.toast(
      'success',
      `R script saved: open it in R or RStudio to reproduce the calculation with ${r.pkg}.`,
    );
  } catch (e) {
    s.toast('error', `Could not create the R script: ${(e as Error).message}`);
  }
}

/**
 * The built-in engine's f² definition is a setting; in R it follows the package (cSEM regresses on the
 * full model's scores, seminr re-estimates the model without the path). When they differ the script
 * says so, so its f² are not taken for the app's.
 */
function fSquareNote(st: { plsFSquare: 'reestimate' | 'regression'; plsPackage: string }): string {
  const pkgRegression = st.plsPackage === 'cSEM';
  if (pkgRegression === (st.plsFSquare === 'regression')) return '';
  const app =
    st.plsFSquare === 'regression'
      ? 'by regression on the full model’s construct scores'
      : 'by re-estimating the model without each path';
  const pkg = pkgRegression
    ? 'cSEM takes them by regression on the full model’s scores'
    : 'seminr re-estimates the model without each path';
  return `# Note: the app's built-in engine takes the effect sizes f² ${app};\n# ${pkg}, so the f² below can differ from the app's.\n\n`;
}

/**
 * The R script for the current model and settings, as text: exactly what the R
 * engine runs for that analysis, data embedded. Throws with a readable message.
 */
export async function buildRScript(
  what: ScriptTarget = 'model',
  opts: { data?: Dataset; model?: ModelState } = {},
): Promise<{ text: string; file: string; pkg: string }> {
  const st0 = useStore.getState();
  // (a replication package without the raw data: the model's covariance matrix stands in for the dataset)
  const s = { ...st0, data: opts.data ?? st0.data, model: opts.model ?? st0.model };
  const errors = validateModel(s.model, s.data, s.settings).filter((i) => i.level === 'error');
  if (errors.length || !s.data) throw new Error(errors[0]?.message ?? 'Import a dataset first.');
  const { rMessage } = await import('./rengine/bridge');
  const name = safeFileName(s.projectName);
  try {
    if (s.settings.method === 'process') {
      const input = processInput(s.model, s.settings, s.data);
      if (!input) throw new Error('The diagram is not a conditional process model yet.');
      const { cpaScriptR } = await import('./rengine/cpa');
      return { text: await cpaScriptR(s.data, input), file: `${name}-manymome.R`, pkg: 'manymome' };
    }
    const spec = toSpec(s.model);
    const st = s.settings;
    const cb = st.method === 'cbsem';
    if (what === 'invariance') {
      const { invarianceScriptR } = await import('./rengine/lavaan');
      return {
        text: await invarianceScriptR(s.data, spec, st.missing, st.estimator as CbEstimator),
        file: `${name}-lavaan-invariance.R`,
        pkg: 'lavaan',
      };
    }
    // (the same options as the calculation: runOptions.ts)
    const options = plsOptionsOf(st);
    const boot = bootOptionsOf(st);
    // The fit test and IPMA are cSEM's; otherwise the package that estimates the model.
    let pkg: string;
    if (what === 'fittest' || typeof what === 'object') pkg = 'cSEM';
    else if (cb) pkg = st.estimator === '2SLS' ? 'MIIVsem' : 'lavaan';
    else pkg = st.plsPackage;
    let suffix: string;
    if (typeof what === 'object') suffix = 'ipma';
    else suffix = what === 'model' ? '' : what;
    const [{ analysisScript }, { cbScriptLavaan }, { plsScriptR }] = await Promise.all([
      import('./rengine/analyses'),
      import('./rengine/lavaan'),
      import('./rengine/pls'),
    ]);
    let text: string;
    if (typeof what === 'object')
      text = await analysisScript(s.data, spec, { kind: 'ipma', options, ipma: what.ipma });
    else if (what === 'fittest')
      text = await analysisScript(s.data, spec, { kind: 'fitTest', options, boot });
    else if (cb && st.estimator === '2SLS') {
      if (what === 'bootstrap')
        throw new Error('MIIV-2SLS has no bootstrap; its standard errors are analytic.');
      text = await analysisScript(s.data, spec, { kind: 'miiv', missing: st.missing });
    } else if (what === 'bootstrap') {
      text = await analysisScript(
        s.data,
        spec,
        cb
          ? {
              kind: 'cbBoot',
              estimator: st.estimator as CbEstimator,
              missing: st.missing,
              boot,
              interaction: st.interaction,
            }
          : { kind: 'plsBoot', pkg: st.plsPackage, options, boot },
      );
    } else
      text = cb
        ? await cbScriptLavaan(
            s.data,
            spec,
            st.missing,
            st.estimator as CbEstimator,
            st.interaction,
            {
              m: st.miImputations,
              seed: st.seed,
              method: st.miMethod,
              auxiliary: st.miAuxiliary,
              nominal: st.miNominal,
            },
          )
        : await plsScriptR(s.data, spec, options, st.plsPackage);
    if (!cb && what === 'model' && st.engine === 'builtin') text = fSquareNote(st) + text;
    return { text, file: `${name}-${pkg}${suffix ? `-${suffix}` : ''}.R`, pkg };
  } catch (e) {
    throw new Error(rMessage(e), { cause: e });
  }
}

/**
 * The current CB-SEM model's data reduced to its covariance matrix (listwise, N − 1; one matrix per group
 * with a grouping column), with the model adjusted to it: for sharing an analysis without the raw data.
 */
export function covarianceOnly(): { data: Dataset; info: DataInfo; model: ModelState } {
  const s = useStore.getState();
  if (!s.data) throw new Error('Import a dataset first.');
  const names = [...new Set(s.model.constructs.flatMap((c) => c.indicators))];
  if (!names.length) throw new Error('The model has no indicators yet.');
  const mg = s.model.multigroup;
  const data = covarianceDataset(s.data, names, mg?.column || undefined);
  const model: ModelState = mg ? { ...s.model, multigroup: { ...mg, column: '' } } : s.model;
  const info: DataInfo = {
    fileName: `${(s.dataInfo?.fileName ?? 'data').replace(/\.[A-Za-z]+$/, '')}-covariances.csv`,
    rows: data.moments!.n,
    missingCells: 0,
    excluded: [],
    kind: 'matrix',
  };
  return { data, info, model };
}

/** Why the current analysis cannot be shared as a covariance matrix instead of the raw data (null: it can). */
export function covarianceOnlyBlocked(): string | null {
  const s = useStore.getState();
  if (!s.data) return 'Import a dataset first.';
  if (s.data.moments && s.data.cols.length === 0)
    return 'The dataset already is a covariance matrix.';
  if (s.settings.method !== 'cbsem')
    return 'A covariance matrix reproduces CB-SEM only; PLS-SEM and conditional process analysis need the raw data.';
  if (!s.model.constructs.length) return 'Draw the model first: the matrix covers its indicators.';
  try {
    const { data, model } = covarianceOnly();
    const errors = validateModel(model, data, s.settings).filter((i) => i.level === 'error');
    return errors.length ? `With the covariance matrix: ${errors[0].message}` : null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Download the model's covariance matrix (CSV; N in the file name) instead of the raw data. */
export function exportCovarianceCsv() {
  const s = useStore.getState();
  const why = covarianceOnlyBlocked();
  if (why) {
    s.toast('error', why);
    return;
  }
  const { data } = covarianceOnly();
  const m = data.moments!;
  downloadText(
    `${safeFileName(s.projectName)}-covariances-N${m.n}.csv`,
    datasetCsv(data),
    'text/csv',
  );
  s.toast(
    'success',
    `Covariance matrix of ${data.names.length} variables saved (${m.groups ? m.groups.map((g) => `${g.label}: N = ${g.n}`).join(', ') : `N = ${m.n}`}, listwise). lavaan refits the model from it; share it with N instead of the raw data.`,
  );
}

/** Why the model's data summary for secondary analysis cannot be made (null: it can). */
export function dataSummaryBlocked(): string | null {
  const s = useStore.getState();
  if (!s.data) return 'Import a dataset first.';
  if (s.data.moments && s.data.cols.length === 0)
    return 'The dataset already is a covariance matrix.';
  if (s.settings.method !== 'cbsem')
    return 'The data summary reproduces CB-SEM models (lavaan); switch the method to CB-SEM.';
  if (!s.model.constructs.length) return 'Draw the model first: the summary covers its indicators.';
  return null;
}

/**
 * Download the data summary for secondary analysis (APA JARS-Quant): a zip with N, means, SDs and
 * correlations (for ordinal indicators polychorics, thresholds and NACOV), the lavaan syntax, a
 * refit script, the raw-data estimates and a README. No case-level data.
 */
export async function exportDataSummary() {
  const s = useStore.getState();
  const why = dataSummaryBlocked();
  if (why) {
    s.toast('error', why);
    return;
  }
  try {
    const { dataSummaryR } = await import('./rengine/cbExtras');
    const { dataSummaryFiles } = await import('./replication/dataSummary');
    const { makeZip } = await import('./replication/zip');
    const call = {
      data: s.data!,
      spec: toSpec(s.model),
      missing: s.settings.missing,
      estimator: s.settings.estimator as CbEstimator,
      interaction: s.settings.interaction,
    };
    const r = await dataSummaryR(call);
    const zip = await makeZip(dataSummaryFiles(r, s.projectName));
    downloadBlob(`${safeFileName(s.projectName)}-data-summary.zip`, zip);
    const n = r.groups.map((g) => g.n).reduce((a, b) => a + b, 0);
    s.toast(
      'success',
      `Data summary of ${r.groups[0]?.variables.length ?? 0} variables saved (N = ${n}): ` +
        'the statistics lavaan fits, a refit script and a README; no raw data.',
    );
  } catch (e) {
    const { rMessage } = await import('./rengine/bridge');
    s.toast('error', rMessage(e));
  }
}

export function saveProject() {
  const s = useStore.getState();
  downloadText(
    `${safeFileName(s.projectName)}.plsproj.json`,
    serializeProject(s.model, s.settings, s.data, s.dataInfo, null, useAnalyses.getState().cards),
    'application/json',
  );
  s.markSaved();
}

export async function newProject() {
  if (!(await confirmDiscard('Starting a new project'))) return;
  useStore.getState().newProject();
  loadCards([]);
}

/** Reopen a project from Recent projects. */
export async function openRecent(id: string) {
  const s = useStore.getState();
  if (id === s.projectId) {
    s.setView('editor');
    return;
  }
  if (!(await confirmDiscard('Opening a project'))) return;
  const entry = await getRecent(id);
  if (!entry) {
    s.toast('error', 'That project is no longer in Recent projects.');
    return;
  }
  try {
    const p = parseProject(entry.text);
    s.loadProject({ name: entry.name, ...p, id: entry.id });
    loadCards(projectCards(p));
  } catch (err) {
    s.toast(
      'error',
      `Could not open “${entry.name}”: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export type ExampleId =
  | 'customer'
  | 'emse'
  | 'poldem'
  | 'mimic'
  | 'wheaton'
  | 'thurstone'
  | 'kerckhoff'
  | 'hayduk'
  | 'hayduk-stacked'
  | 'hayduk-revised'
  | 'hayduk-means'
  | 'hayduk-stacked-means'
  | 'dhp'
  | 'kline-roth'
  | 'kline-kabc'
  | 'kline-sabatelli'
  | 'kline-worland'
  | 'kline-romney-somatic'
  | 'kline-romney-medical'
  | 'kline-lynam'
  | 'kline-robbins'
  | 'kline-sauve'
  | 'brown-ne'
  | 'brown-tau'
  | 'brown-mtmm'
  | 'brown-coping'
  | 'brown-reliability'
  | 'brown-stress'
  | 'bollen-curran-lcm'
  | 'bollen-curran-alt'
  | 'bollen-ses'
  | 'bollen-ses-error'
  | 'bollen-ses-groups'
  | 'bollen-morale'
  | 'bollen-democracy-cfa'
  | 'bollen-democracy-cfa-errors'
  | 'bollen-air'
  | 'bollen-union-estimators'
  | 'bollen-democracy-panel'
  | 'bollen-cause-mimic'
  | 'bollen-cause-index'
  | 'bollen-cause-reflective'
  | 'eqs-bagozzi'
  | 'eqs-werts'
  | 'eqs-headstart'
  | 'eqs-headstart-groups'
  | 'eqs-olsson'
  | 'schuberth-1'
  | 'schuberth-2'
  | 'schuberth-3';

/** The built-in examples other than the synthetic survey: each a module loaded on demand, and what the toast says. */
export const BUILTIN: Record<
  Exclude<ExampleId, 'customer'>,
  { make: () => Promise<(s: Settings) => BuiltinExample>; toast: string }
> = {
  emse: {
    make: () => import('./examples/emse').then((m) => m.makeEmseExample),
    toast:
      'Stol, Schaarschmidt & Goldblit (2022), EMSE 27:35. Covariance + NACOV matrices (N = 155), estimated with MLM as in the paper. Press Calculate.',
  },
  mimic: {
    make: () => import('./examples/mimic').then((m) => m.makeMimicExample),
    toast:
      'MIMIC model of social participation (Jöreskog & Sörbom; Schumacker & Lomax): correlation matrix, N = 530, maximum likelihood. Press Calculate.',
  },
  poldem: {
    make: () => import('./examples/poldem').then((m) => m.makePoldemExample),
    toast:
      'Bollen (1989): industrialisation and political democracy, N = 75, with six correlated measurement errors. Press Calculate.',
  },
  wheaton: {
    make: () => import('./examples/textbook').then((m) => m.makeWheatonExample),
    toast:
      'Wheaton et al. (1977), stability of alienation: covariance matrix, N = 932, maximum likelihood, with two correlated errors across the waves (lavaan’s ?getCov example). Press Calculate.',
  },
  thurstone: {
    make: () => import('./examples/textbook').then((m) => m.makeThurstoneExample),
    toast:
      'Thurstone mental tests: second-order confirmatory factor analysis of nine tests, correlation matrix, N = 213 (SAS/STAT PROC CALIS manual). Press Calculate.',
  },
  hayduk: {
    make: () => import('./examples/textbook').then((m) => m.makeHaydukExample),
    toast:
      'Hayduk (1987), Structural Equation Modeling with LISREL, ch. 4: smoking behaviour and antismoking acts, N = 432; seven single indicators with error variances fixed from their assessed reliabilities, maximum likelihood (R engine). Press Calculate.',
  },
  'hayduk-stacked': {
    make: () => import('./examples/textbook').then((m) => m.makeHaydukStackedExample),
    toast:
      'Hayduk (1987), ch. 9: the smoking model stacked over younger (N = 213) and older (N = 219) respondents, one covariance matrix each; coefficients equal across the groups except the heavy arrows of Figure 9.1 (R engine). Press Calculate.',
  },
  'hayduk-revised': {
    make: () => import('./examples/textbook').then((m) => m.makeHaydukRevisedExample),
    toast:
      'Hayduk (1987), Figure 8.6: smoking and antismoking views cause each other (non-recursive), identified by dropping sex -> smoking and religion -> views; N = 432, maximum likelihood (R engine). Press Calculate.',
  },
  dhp: {
    make: () => import('./examples/textbook').then((m) => m.makeDhpExample),
    toast:
      'Duncan, Haller & Portes (1968): peer influences on aspirations, a non-recursive model with reciprocal effects and correlated disturbances; correlation matrix, N = 329, maximum likelihood. Press Calculate.',
  },
  'hayduk-means': {
    make: () => import('./examples/textbook').then((m) => m.makeHaydukMeansExample),
    toast:
      'Hayduk (1987), Figure 9.8: the smoking model with means and intercepts from the matrix and its means, the marker intercepts fixed at his measurement biases (R engine). Press Calculate.',
  },
  'hayduk-stacked-means': {
    make: () => import('./examples/textbook').then((m) => m.makeHaydukStackedMeansExample),
    toast:
      'Hayduk (1987), Figures 9.9 to 9.11: the stacked smoking model with means, two indicators of smoking and of religion, means and coefficients equal across the age groups except those freed (R engine). Press Calculate.',
  },
  'kline-roth': {
    make: () => import('./examples/kline').then((m) => m.makeRothExample),
    toast:
      'Roth et al. (1989), Kline ch. 9: a path model of exercise, hardiness, fitness, stress and illness (N = 373) with labelled paths and the indirect effects ab and cd as defined parameters. Press Calculate.',
  },
  'kline-kabc': {
    make: () => import('./examples/kline').then((m) => m.makeKabcExample),
    toast:
      'KABC-I (Kaufman & Kaufman 1983), Kline ch. 14: two-factor CFA of eight subtests, N = 200, chi-square 38.33 on 19 df. Press Calculate.',
  },
  'kline-sabatelli': {
    make: () => import('./examples/kline').then((m) => m.makeSabatelliExample),
    toast:
      'Sabatelli & Bartle-Haring (2003), Kline ch. 14: a two-factor model whose ML solution has a negative error variance (a Heywood case), N = 103. Press Calculate and read the warning.',
  },
  'kline-worland': {
    make: () => import('./examples/kline').then((m) => m.makeWorlandExample),
    toast:
      'Worland et al. (1984), Kline ch. 15: a four-factor structural regression model, N = 158, chi-square 37.32 on 39 df. Press Calculate.',
  },
  'kline-romney-somatic': {
    make: () =>
      import('./examples/kline').then((m) => (s: Settings) => m.makeRomneyExample(s, 'somatic')),
    toast:
      'Romney et al. (1992), Kline ch. 11: the psychosomatic model of quality of life after heart surgery, N = 469 (chi-square 40.49 on 5 df); compare with the medical model. Press Calculate.',
  },
  'kline-romney-medical': {
    make: () =>
      import('./examples/kline').then((m) => (s: Settings) => m.makeRomneyExample(s, 'medical')),
    toast:
      'Romney et al. (1992), Kline ch. 11: the conventional medical model, N = 469 (chi-square 3.25 on 3 df), the better of two non-nested models. Press Calculate.',
  },
  'kline-lynam': {
    make: () => import('./examples/kline').then((m) => m.makeLynamExample),
    toast:
      'Lynam et al. (1993), Kline ch. 12: achievement and delinquency in two groups with means (N = 214 and 181), coefficients equal across the groups except achievement -> delinquency (R engine). Press Calculate.',
  },
  'kline-robbins': {
    make: () => import('./examples/kline').then((m) => m.makeRobbinsExample),
    toast:
      'Robbins (2012), Kline ch. 19: institutional quality and trust cause each other (a causal loop with correlated disturbances), 64 countries, chi-square 5.90 on 5 df. Press Calculate.',
  },
  'kline-sauve': {
    make: () => import('./examples/kline').then((m) => m.makeSauveExample),
    toast:
      'Sauve et al., Kline ch. 15: cognitive ability predicting a single-indicator outcome with reliability .76 (error variance fixed), two correlated errors, N = 193 (R engine). Press Calculate.',
  },
  'brown-ne': {
    make: () => import('./examples/brown').then((m) => m.makeBrownNeExample),
    toast:
      'Brown (2015), Figure 4.1: a two-factor CFA of neuroticism and extraversion, N = 250 (chi-square 13.29 on 19 df). Press Calculate.',
  },
  'brown-tau': {
    make: () => import('./examples/brown').then((m) => m.makeBrownTauExample),
    toast:
      'Brown (2015), Table 7.2: tau-equivalent auditory indicators, the three loadings held equal, N = 200; compare with the free model (chi-square 5.66 on 10 df versus 4.88 on 8). Press Calculate.',
  },
  'brown-mtmm': {
    make: () => import('./examples/brown').then((m) => m.makeBrownMtmmExample),
    toast:
      'Brown (2015), Table 6.3: the correlated-uniqueness MTMM model of three personality disorders by three methods, N = 500 (chi-square 14.37 on 15 df). Press Calculate.',
  },
  'brown-coping': {
    make: () => import('./examples/brown').then((m) => m.makeBrownCopingExample),
    toast:
      'Brown (2015), Table 8.2: four coping factors under two second-order factors, N = 275 (chi-square 83.00 on 49 df). Press Calculate.',
  },
  'brown-reliability': {
    make: () => import('./examples/brown').then((m) => m.makeBrownReliabilityExample),
    toast:
      'Brown (2015), Table 8.8: intrusions and avoidance with one error covariance, N = 500; the Reliability tab gives the omegas his MODEL CONSTRAINT computes. Press Calculate.',
  },
  'brown-stress': {
    make: () => import('./examples/brown').then((m) => m.makeBrownStressExample),
    toast:
      'Brown (2015), Table 8.12: life stress as a formative construct caused by three stressors, identified by satisfaction and optimism as its reflective second-order indicators, N = 500 (chi-square 2.17 on 22 df). Press Calculate.',
  },
  'bollen-curran-lcm': {
    make: () => import('./examples/bollencurran').then((m) => m.makeBollenCurranLcmExample),
    toast:
      'Bollen & Curran (2004): a latent curve model drawn as a diagram, the five waves as single-indicator constructs and intercept and slope as higher-order factors with loadings held at 1, 1, 1, 1, 1 and 0, 1, 2, 3, 4; artificial covariance matrix, N = 500. Press Calculate.',
  },
  'bollen-curran-alt': {
    make: () => import('./examples/bollencurran').then((m) => m.makeBollenCurranAltExample),
    toast:
      'Bollen & Curran (2004): the autoregressive latent trajectory model, the first wave predetermined and each wave predicting the next on top of the curve (R engine). Press Calculate.',
  },
  'bollen-ses': {
    make: () => import('./examples/bollen1989').then((m) => m.makeSesExample),
    toast:
      'Bollen (1989), ch. 4: objective and subjective status of whites (Kluegel et al. 1977), N = 432; subjective income and prestige cause each other, an exactly identified model (R engine, N − 1 as LISREL). Press Calculate.',
  },
  'bollen-cause-mimic': {
    make: () => import('./examples/bollen1989').then((m) => m.makeCauseMimicExample),
    toast:
      'Bollen (1989), Figure 9.1a: income and occupational prestige as cause indicators of subjective status, measured by three ratings (Kluegel et al. 1977), N = 432 (R engine, N − 1 as LISREL). Press Calculate.',
  },
  'bollen-cause-index': {
    make: () => import('./examples/bollen1989').then((m) => m.makeCauseIndexExample),
    toast:
      'Bollen (1989), Figure 7.6b: objective status as a weighted index of income and prestige (cause indicators with ψ = 0, a composite), affecting subjective status, N = 432 (R engine). Press Calculate.',
  },
  'bollen-cause-reflective': {
    make: () => import('./examples/bollen1989').then((m) => m.makeCauseReflectiveExample),
    toast:
      'Bollen (1989), Figure 7.6a: income and prestige as effect indicators of objective status, affecting subjective status: the same fit as the cause-indicator models, N = 432 (R engine). Press Calculate.',
  },
  'bollen-ses-error': {
    make: () => import('./examples/bollen1989').then((m) => m.makeSesErrorExample),
    toast:
      'Bollen (1989), ch. 5: the status model with measurement error in subjective income and prestige, their error variances estimated, N = 432 (R engine). Press Calculate.',
  },
  'bollen-ses-groups': {
    make: () => import('./examples/bollen1989').then((m) => m.makeSesGroupsExample),
    toast:
      'Bollen (1989), ch. 8: the status model in blacks (N = 368) and whites (N = 432), all coefficients equal across the groups (R engine). Press Calculate.',
  },
  'bollen-morale': {
    make: () => import('./examples/bollen1989').then((m) => m.makeMoraleExample),
    toast:
      'Bollen (1989), ch. 8: morale and sense of belonging of female (N = 49) and male (N = 57) students, loadings and intercepts equal, latent means compared (R engine). Press Calculate.',
  },
  'bollen-democracy-cfa': {
    make: () =>
      import('./examples/bollen1989').then(
        (m) => (s: Settings) => m.makeDemocracyCfaExample(s, 'uncorrelated'),
      ),
    toast:
      'Bollen (1989), ch. 7: political democracy in 1960 and 1965 as two factors, loadings equal over time, errors uncorrelated, N = 75 (R engine). Press Calculate.',
  },
  'bollen-democracy-cfa-errors': {
    make: () =>
      import('./examples/bollen1989').then(
        (m) => (s: Settings) => m.makeDemocracyCfaExample(s, 'correlated'),
      ),
    toast:
      'Bollen (1989), ch. 7: the two-wave democracy CFA with six correlated errors, N = 75 (R engine). Press Calculate.',
  },
  'bollen-union-estimators': {
    make: () => import('./examples/bollen1989').then((m) => m.makeUnionExample),
    toast:
      'Bollen (1989), ch. 4: union sentiment of 173 textile workers, a path model on observed variables (R engine). Press Calculate; then try GLS and ULS (with “ULS as LISREL and EQS”) under Estimator.',
  },
  'bollen-democracy-panel': {
    make: () => import('./examples/bollen1989').then((m) => m.makeDemocracyPanelExample),
    toast:
      'Bollen (1989), ch. 8: industrialisation and political democracy, loadings equal over time, N = 75 (R engine). Press Calculate; the fit table adds GFI, AGFI, NFI, RFI and IFI as Table 8.4.',
  },
  'bollen-air': {
    make: () => import('./examples/bollen1989').then((m) => m.makeAirQualityExample),
    toast:
      'Bollen (1989), ch. 7: perceived air quality, one factor for four ratings, N = 57; a poor fit (R engine). Press Calculate and see the modification indices.',
  },
  'eqs-bagozzi': {
    make: () => import('./examples/eqs').then((m) => m.makeBagozziExample),
    toast:
      'EQS 6 manual: Bagozzi (1980), performance and job satisfaction of 122 salespeople, with verbal IQ as an observed predictor (R engine, N − 1 as EQS). Press Calculate.',
  },
  'eqs-werts': {
    make: () => import('./examples/eqs').then((m) => m.makeWertsExample),
    toast:
      'EQS 6 manual: Werts et al. (1976), two factors in two groups (N = 865 and 900), loadings, factor variances and covariance equal (R engine). Press Calculate.',
  },
  'eqs-headstart': {
    make: () => import('./examples/eqs').then((m) => m.makeHeadStartExample),
    toast:
      'EQS 6 manual: SES predicting cognitive ability in 148 Head Start children (R engine). Press Calculate.',
  },
  'eqs-headstart-groups': {
    make: () => import('./examples/eqs').then((m) => m.makeHeadStartGroupsExample),
    toast:
      'EQS 6 manual: Head Start (N = 148) and control (N = 155) children with means; intercepts, loadings and the SES -> ability path equal (R engine). Press Calculate.',
  },
  'eqs-olsson': {
    make: () => import('./examples/eqs').then((m) => m.makeOlssonExample),
    toast:
      'EQS 6 manual: verbal ability before and after training, controls (N = 105) and experimentals (N = 108), with means (R engine). Press Calculate.',
  },
  'schuberth-1': {
    make: () => import('./examples/schuberth2023').then((m) => m.makeSchuberthExample(1)),
    toast:
      'Schuberth, Rademaker & Henseler (2023), Figure 1, scenario 1: the chain of three composites fits its population exactly. Press Calculate, then see Model fit; press Implied to draw the correlations among each composite’s indicators.',
  },
  'schuberth-2': {
    make: () => import('./examples/schuberth2023').then((m) => m.makeSchuberthExample(2)),
    toast:
      'Schuberth, Rademaker & Henseler (2023), Figure 1, scenario 2: the population has a direct effect η1 → η3 the chain leaves out. Press Calculate, then see Model fit (SRMR .07, d_G .09, NFI .86, GFI .97).',
  },
  'schuberth-3': {
    make: () => import('./examples/schuberth2023').then((m) => m.makeSchuberthExample(3)),
    toast:
      'Schuberth, Rademaker & Henseler (2023), Figure 1, scenario 3: η1 and η2 are in reversed order in the population. Press Calculate, then see Model fit (SRMR .11, d_G .08, NFI .81, GFI .93).',
  },
  kerckhoff: {
    make: () => import('./examples/textbook').then((m) => m.makeKerckhoffExample),
    toast:
      'Kerckhoff (1974), ambition and attainment: observed-variable path analysis from the LISREL manual, correlation matrix, N = 737. Press Calculate.',
  },
};

export async function loadSample(which: ExampleId = 'customer') {
  if (!(await confirmDiscard('Loading the example'))) return;
  const s = useStore.getState();
  // The built-in examples open with their documented settings too (see exampleSettings).
  const { exampleSettings } = await import('./examples/packages');
  const fresh = exampleSettings(s.settings);
  if (which !== 'customer') {
    const b = BUILTIN[which];
    const ex = (await b.make())(fresh);
    s.loadProject({
      name: ex.name,
      model: ex.model,
      settings: ex.settings,
      data: ex.data,
      info: ex.info,
      example: which,
    });
    loadCards([]);
    s.toast('info', b.toast);
    return;
  }
  const { data, info, model } = makeSample();
  s.loadProject({
    name: 'Customer experience example',
    model,
    settings: { ...fresh, method: 'pls' },
    data,
    info,
    example: 'customer',
  });
  loadCards([]);
  s.toast('info', 'Example loaded. Press Calculate to estimate the model.');
}

/**
 * R factors arrive as their codes 1, 2, ... (in level order): which code is
 * which, columns with the same levels listed together. Empty when none.
 */
export function factorCodes(
  levels: Record<string, string[] | string> | unknown[] | undefined,
): string {
  if (!levels || Array.isArray(levels)) return '';
  const byLevels = new Map<string, string[]>();
  for (const [col, l] of Object.entries(levels)) {
    const key = (Array.isArray(l) ? l : [l]).map((x, i) => `${i + 1} = ${x}`).join(', ');
    byLevels.set(key, [...(byLevels.get(key) ?? []), col]);
  }
  return byLevels.size
    ? ` Coded ${[...byLevels].map(([key, cols]) => `${cols.join(', ')}: ${key}`).join('; ')}.`
    : '';
}

/** A dataset shipped with the app (public/), for packages that cannot run in the browser's R. */
async function bundledDataset(
  file: string,
): Promise<{ names: string[]; cols: (number | null)[][]; n: number; levels?: undefined }> {
  const res = await fetch(new URL(`${import.meta.env.BASE_URL}${file}`, window.location.href));
  if (!res.ok) throw new Error(`Could not load ${file} (${res.status}).`);
  const { parseCsv } = await import('./engine/dataset');
  const d = parseCsv(await res.text()).dataset;
  return {
    names: d.names,
    cols: d.cols.map((c) => Array.from(c, (v) => (Number.isNaN(v) ? null : v))),
    n: d.cols[0]?.length ?? 0,
  };
}

/** Thrown when a person closes the import dialog: the example is not opened, without an error. */
class ImportCancelled extends Error {}

/** Files the person picks (the browser's file chooser), read into memory; null when nothing is chosen. */
export function pickFiles(accept: string): Promise<ChosenFile[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = accept;
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const list = [...(input.files ?? [])];
      if (!list.length) {
        resolve(null);
        return;
      }
      void Promise.all(
        list.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
      ).then(resolve);
    });
    input.click();
  });
}
/** What the file chooser offers for an example's own data files. */
export const EXAMPLE_FILES_ACCEPT = '.inp,.dat,.zip,.txt,.csv';

/**
 * Data PLS Studio may not distribute (examples/remote; nothing is stored): the files the person chose, or downloaded
 * from their source now. When the download fails, the person can import the files they downloaded themselves.
 */
async function downloadedDataset(
  r: RemoteData,
  files?: ChosenFile[],
): Promise<{
  names: string[];
  cols: (number | null)[][];
  n: number;
  levels?: undefined;
  fileName: string;
}> {
  const { remoteDataset, importedDataset, downloadLinks } = await import('./examples/remote/load');
  const out = (d: { data: Dataset; fileName: string }) => ({
    names: d.data.names,
    cols: d.data.cols.map((c) => Array.from(c, (v) => (Number.isNaN(v) ? null : v))),
    n: d.data.cols[0]?.length ?? 0,
    fileName: d.fileName,
  });
  if (files) return out(await importedDataset(r, files));
  try {
    return out(await remoteDataset(r));
  } catch (e) {
    const links = downloadLinks(r);
    for (;;) {
      const choice = await choiceDialog({
        title: 'The example’s data could not be downloaded',
        body: `${(e as Error).message.replace(/ You can get them from \S+\.$/, '')}\n\nYou can download the files yourself and import them: ${links.map((l) => `${l.label}: ${l.url}`).join('; ')}.`,
        choices: [
          { id: 'import', label: 'Import downloaded files…', primary: true },
          { id: 'page', label: 'Open the download page' },
        ],
      });
      if (choice === 'page') {
        window.open(links[0].url, '_blank', 'noopener');
        continue;
      }
      if (choice !== 'import') throw new ImportCancelled();
      const chosen = await pickFiles(EXAMPLE_FILES_ACCEPT);
      if (!chosen) throw new ImportCancelled();
      return out(await importedDataset(r, chosen));
    }
  }
}

/** R factor levels as the dataset's category labels (codes 1, 2, ... in level order). */
export function categoriesOf(levels: Record<string, string[] | string> | unknown[] | undefined): {
  categories?: Record<string, string[]>;
} {
  if (!levels || Array.isArray(levels) || !Object.keys(levels).length) return {};
  return {
    categories: Object.fromEntries(
      Object.entries(levels).map(([k, l]) => [k, (Array.isArray(l) ? l : [l]).map(String)]),
    ),
  };
}

/**
 * Open an example from an R package's documentation: its dataset is loaded
 * from the package (in the browser's R) and the model laid out automatically.
 */
export async function loadPackageExample(id: string, opts: { files?: ChosenFile[] } = {}) {
  const [
    { PACKAGE_EXAMPLES, exampleModel, exampleSettings, examplePanels, panelPreset },
    { autoLayout },
  ] = await Promise.all([import('./examples/packages'), import('./model/layout')]);
  const ex = PACKAGE_EXAMPLES.find((e) => e.id === id);
  if (!ex) return;
  if (!(await confirmDiscard('Loading the example'))) return;
  const s = useStore.getState();
  let loading: string;
  if (ex.data.remote)
    loading = opts.files ? `Reading ${ex.data.name}…` : `Downloading ${ex.data.name}…`;
  else if (ex.data.file) loading = `Loading ${ex.data.name}…`;
  else loading = `Loading ${ex.data.package}::${ex.data.name}…`;
  s.toast('info', loading);
  try {
    const [{ rCall, rMessage }, { bundledDataFile, fetchBundledDataset }] = await Promise.all([
      import('./rengine/bridge'),
      import('./examples/bundledData'),
    ]);
    const pf = ex.data.packageFile;
    // An SPSS / Stata / Excel file shipped in the package: read as a user's file would be.
    const fromFile = pf
      ? await readPackageFile(ex.data.package, pf.path, pf.format, pf.sheet).catch((e) => {
          throw new Error(rMessage(e));
        })
      : null;
    const downloaded =
      !fromFile && ex.data.remote ? await downloadedDataset(ex.data.remote, opts.files) : null;
    // The example's columns: from the package's file, the download, the bundled copy, or R.
    const loadRaw = async () => {
      if (fromFile)
        return {
          names: fromFile.data.names,
          cols: [] as (number | null)[][],
          n: fromFile.info.rows,
          levels: undefined,
        };
      if (downloaded) return downloaded;
      if (ex.data.file) return await bundledDataset(ex.data.file);
      // The package's dataset as ps_dataset returns it: the copy bundled with the app, without starting R; R reads
      // it from the package when there is no copy, or the copy cannot be loaded.
      const copy = bundledDataFile(ex.data);
      if (copy) {
        const bundled = await fetchBundledDataset(copy).catch(() => null);
        if (bundled) return bundled;
      }
      return await rCall<PackageDataset>(
        'ps_dataset',
        { package: ex.data.package, name: ex.data.name, na: ex.data.na ?? [] },
        ex.data.package as RPackage,
      ).catch((e) => {
        throw new Error(rMessage(e));
      });
    };
    const raw = await loadRaw();
    const cols = fromFile
      ? fromFile.data.cols
      : raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN)));
    const missingCells = cols.reduce((n, c) => n + c.filter(Number.isNaN).length, 0);
    const model = exampleModel(ex);
    model.constructs = autoLayout(model);
    let exData = fromFile ? fromFile.data : { names: raw.names, cols, ...categoriesOf(raw.levels) };
    let sourceName = `${ex.data.package}::${ex.data.name}`;
    if (downloaded) sourceName = downloaded.fileName;
    else if (ex.data.file) sourceName = ex.data.file.split('/').pop()!;
    let exInfo = fromFile
      ? fromFile.info
      : { fileName: sourceName, rows: raw.n, missingCells, excluded: [] };
    // The help page's recodes: computed columns, then category labels for coded columns.
    if (ex.computed?.length) {
      const { computeColumn } = await import('./data/compute');
      for (const k of ex.computed)
        ({ data: exData, info: exInfo } = computeColumn(exData, exInfo, k.name, k.expr));
    }
    if (ex.labels) exData = withExampleCategories(exData, ex.labels);
    s.loadProject({
      name: ex.title,
      model,
      settings: exampleSettings(useStore.getState().settings, ex.settings),
      data: exData,
      info: exInfo,
      example: ex.id,
    });
    loadCards([]);
    const coded = factorCodes(raw.levels);
    if (ex.panel) {
      const p = ex.panel;
      if (analysisType(p.kind)) {
        // Analyses that live as cards: the example adds its card (or cards), set up.
        for (const q of examplePanels(ex))
          if (analysisType(q.kind)) addAnalysis(q.kind, panelPreset(q));
        useStore.getState().setWorkspace('analyses');
      }
      useStore
        .getState()
        .toast(
          'success',
          `${ex.title} (${ex.source}).${coded} ${analysisType(p.kind) ? 'Press Run on the card.' : 'Press Estimate.'}`,
        );
      return;
    }
    if (ex.assessment) {
      const { assessmentCard } = await import('./analyses/plsAssessment');
      addAnalysis(...assessmentCard(ex.assessment));
      useStore.getState().setWorkspace('analyses');
      useStore
        .getState()
        .toast('success', `${ex.title} (${ex.source}).${coded} Press Run on the card.`);
      return;
    }
    if (ex.screening) {
      if (ex.screening.tab === 'influence')
        addAnalysis('influence', { approach: ex.screening.approach ?? 'exact' });
      else
        addAnalysis('screen', {
          vars: [...new Set(ex.constructs.flatMap((k) => k.indicators ?? []))],
        });
      useStore.getState().setWorkspace('analyses');
      useStore
        .getState()
        .toast('success', `${ex.title} (${ex.source}).${coded} Press Run on the card.`);
      return;
    }
    if (ex.segmentation) {
      const seg = ex.segmentation;
      // PATHMOX: segmentation variables with their category names; ordered ones in the example's order.
      const cats = categoriesOf(raw.levels).categories ?? {};
      const segments = (seg.segments ?? []).map((s) => ({
        column: s.column,
        labels: cats[s.column] ?? [],
        ordered: !!s.order,
        ...(s.order ? { order: s.order.map((l) => (cats[s.column] ?? []).indexOf(l) + 1) } : {}),
      }));
      const { segmentationCard } = await import('./analyses/segmentation');
      addAnalysis(...segmentationCard(seg, segments));
      useStore.getState().setWorkspace('analyses');
      useStore
        .getState()
        .toast('success', `${ex.title} (${ex.source}).${coded} Press Run on the card.`);
      return;
    }
    useStore.getState().toast('success', `${ex.title} (${ex.source}).${coded} Press Calculate.`);
  } catch (e) {
    if (e instanceof ImportCancelled) return;
    useStore.getState().toast('error', `Could not load the example: ${(e as Error).message}`);
  }
}

// ---------- autosave into Recent projects (per-browser convenience) ----------

function dataLabel(s: ReturnType<typeof useStore.getState>): string {
  if (!s.data || !s.dataInfo) return 'no data';
  const source = dataSource(s.dataInfo)!;
  return `${source.label} · ${source.detail}`;
}

/** Recent-projects entry for the current project, or null for an empty one. */
export function currentEntry(): RecentEntry | null {
  const s = useStore.getState();
  // Shared projects live on the server; keeping a local copy would store their
  // (server-side encrypted) data unencrypted in the browser.
  if (s.cloud || s.projectId.startsWith('cloud:')) return null;
  // Examples are not kept: reopening one gives the original ("Keep as my project" makes a copy).
  if (s.example) return null;
  if (s.model.constructs.length === 0 && !s.data) return null;
  return {
    id: s.projectId,
    name: s.projectName,
    method: s.settings.method,
    updated: Date.now(),
    constructs: s.model.constructs.length,
    dataLabel: dataLabel(s),
    text: serializeProject(
      s.model,
      s.settings,
      s.data,
      s.dataInfo,
      null,
      useAnalyses.getState().cards,
    ),
  };
}

/**
 * Keep the current project in Recent projects. Resolves false when it could not be stored;
 * true when it was, or when it is not kept locally (empty, an example, a shared project).
 */
export async function autosave(): Promise<boolean> {
  const e = currentEntry();
  const saved = e ? await saveRecent(e) : true;
  // Signed in: the project belongs in the account (cloud/keep.ts decides whether this one does, now).
  void import('./cloud/keep').then((m) => m.keepInAccount());
  return saved;
}

/** Move a pre-home-screen localStorage autosave into Recent projects. */
export function migrateAutosave() {
  return migrateLegacyAutosave((name, text) => {
    try {
      const p = parseProject(text);
      if (p.model.constructs.length === 0 && !p.data) return null;
      return {
        id: `proj-legacy-${Date.now().toString(36)}`,
        name: name.slice(0, 100),
        method: p.settings.method,
        updated: Date.now(),
        constructs: p.model.constructs.length,
        dataLabel: p.info ? p.info.fileName : 'no data',
        text,
      };
    } catch {
      return null;
    }
  });
}

/** Replace the diagram with one from lavaan syntax, or Mplus MODEL syntax (converted by lavaan in R). */
export async function importModelSyntax() {
  const { formDialog, confirmDialog } = await import('./components/Overlays');
  const { looksLikeMplus, parseLavaanSyntax } = await import('./model/syntax');
  const values = await formDialog({
    title: 'Import model syntax',
    body: 'Paste lavaan syntax (=~ factors, ~ regressions, ~~ covariances, ~ 1 means, := defined parameters) or Mplus MODEL syntax (BY, ON, WITH). The diagram is built from it; what it cannot hold is listed.',
    confirmLabel: 'Build the diagram',
    fields: [
      {
        label: 'Syntax',
        multiline: true,
        placeholder: 'visual =~ x1 + x2 + x3\ntextual =~ x4 + x5 + x6\ntextual ~ visual',
        check: (t) => (t.trim() ? null : 'Paste the model syntax.'),
      },
    ],
  });
  if (!values) return;
  const s = useStore.getState();
  try {
    let text = values[0];
    if (looksLikeMplus(text)) {
      const { rCall } = await import('./rengine/bridge');
      text = (await rCall<{ syntax: string }>('ps_mplus_syntax', { syntax: text }, 'lavaan'))
        .syntax;
    }
    const { model, warnings } = parseLavaanSyntax(text);
    if (
      s.model.constructs.length &&
      !(await confirmDialog({
        title: 'Replace the diagram?',
        body: 'The current diagram is replaced by the imported model (undo brings it back). The data and the analyses stay.',
        confirmLabel: 'Replace',
      }))
    )
      return;
    useStore.getState().commit(() => model);
    // Syntax describes a SEM: leave process analysis by the method rules (main-effect paths drawn,
    // composites converted after confirmation).
    if (useStore.getState().settings.method === 'process') await switchMethod('cbsem');
    const missing = s.data
      ? [...new Set(model.constructs.flatMap((c) => c.indicators))].filter(
          (i) => !s.data!.names.includes(i),
        )
      : [];
    useStore
      .getState()
      .toast(
        warnings.length || missing.length ? 'info' : 'success',
        `${model.constructs.length} constructs and ${model.paths.length} paths imported.${missing.length ? ` Not in the data: ${missing.join(', ')}.` : ''}${warnings.length ? ` ${warnings.join(' ')}` : ''}`,
      );
  } catch (e) {
    useStore
      .getState()
      .toast('error', `Could not import the syntax: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Replace the diagram with an AMOS Graphics model (.amw): its variables, arrows, positions and analysis properties. */
export async function importAmos() {
  const file = await pickFile(FILE_FILTERS.amos);
  if (!file) return;
  const s = useStore.getState();
  try {
    if (!/\.amw$/i.test(file.name))
      throw new Error(`“${file.name}” is not an AMOS Graphics model: choose an .amw file.`);
    if (file.size > 5_000_000) throw new Error('The file is too large for an AMOS model.');
    const { decodeAmw, parseAmw, amosDiagram } = await import('./model/amos');
    const { parseLavaanSyntax } = await import('./model/syntax');
    const amos = parseAmw(decodeAmw(new Uint8Array(await file.arrayBuffer())));
    const parsed = parseLavaanSyntax(amos.syntax);
    const model = amosDiagram(parsed.model, amos);
    if (
      s.model.constructs.length &&
      !(await (
        await import('./components/Overlays')
      ).confirmDialog({
        title: 'Replace the diagram?',
        body: 'The current diagram is replaced by the AMOS model (undo brings it back). The data and the analyses stay.',
        confirmLabel: 'Replace',
      }))
    )
      return;
    useStore.getState().commit(() => model);
    const st = amos.settings;
    useStore.getState().setSettings({
      method: 'cbsem',
      ...(st.estimator ? { estimator: st.estimator } : {}),
      ...(st.bootSamples ? { bootSamples: st.bootSamples } : {}),
      ...(st.confidence ? { confidence: st.confidence } : {}),
      ...(st.seed !== undefined ? { seed: st.seed } : {}),
    });
    // (AMOS fitting its unbiased covariance matrix as given is the Wishart convention)
    if (st.unbiasedAnalysis) useStore.getState().setConvention('wishart');
    const data = useStore.getState().data;
    const missing = data
      ? [...new Set(model.constructs.flatMap((c) => c.indicators))].filter(
          (i) => !data.names.includes(i),
        )
      : [];
    const notes = [...amos.warnings, ...parsed.warnings.filter((w) => !/fixed\.x/.test(w))];
    useStore
      .getState()
      .toast(
        notes.length || missing.length || !data ? 'info' : 'success',
        `AMOS model imported: ${model.constructs.length} constructs, ${model.paths.length} paths (${st.estimator ?? 'ML'}${st.bootSamples ? `, bootstrap ${st.bootSamples}` : ''}${st.confidence ? `, ${Math.round(st.confidence * 100)}% intervals` : ''}).` +
          (amos.dataFile && (!data || missing.length)
            ? ` It was fitted to ${amos.dataFile}: import that file (Data panel) to estimate it.`
            : '') +
          (data && missing.length ? ` Not in the current data: ${missing.join(', ')}.` : '') +
          (st.means
            ? ' AMOS estimated means and intercepts: add the constant to the diagram for them.'
            : '') +
          (notes.length ? ` ${notes.join(' ')}` : ''),
      );
  } catch (e) {
    useStore
      .getState()
      .toast(
        'error',
        `Could not import the AMOS file: ${e instanceof Error ? e.message : String(e)}`,
      );
  }
}

/** The model as an Mplus input file (with the data as a .dat file). */
export async function exportMplus() {
  const s = useStore.getState();
  if (!s.model.constructs.length) {
    s.toast('error', 'Draw a model first.');
    return;
  }
  const { toMplus } = await import('./model/syntax');
  const { downloadText, safeFileName } = await import('./format');
  const { inp, dat, warnings } = toMplus(s.model, s.settings, s.data, s.dataInfo, s.projectName);
  const stem = safeFileName(s.projectName);
  downloadText(`${stem}.inp`, inp, 'text/plain');
  if (dat) downloadText(`${stem.replace(/[^A-Za-z0-9_-]+/g, '_')}.dat`, dat, 'text/plain');
  else if (s.dataInfo?.kind === 'matrix')
    s.toast(
      'info',
      'Covariance-matrix data: save the matrix as the .dat file Mplus expects (TYPE = COVARIANCE, lower triangle).',
    );
  s.toast(
    warnings.length ? 'info' : 'success',
    `Mplus input written${dat ? ' with the data' : ''}.${warnings.length ? ` ${warnings.join(' ')}` : ''}`,
  );
}
