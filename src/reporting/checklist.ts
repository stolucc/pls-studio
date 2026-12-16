// The checks reviewers ask for, per method, each marked from the results: done
// (with the evidence), an issue (with what fails), not applicable, or one the
// author has to answer (nothing in the results can show it). Based on Hair et
// al. (2019) for PLS-SEM, Jackson, Gillaspy & Purc-Stephenson (2009) for CFA and
// CB-SEM, and the JARS-Quant SEM standards (Appelbaum et al., 2018, Table 7);
// Hayes (2022) for conditional process analysis.

import { MI_SIGNIFICANT, miAtLeast } from './modindices';
import {
  describeModification,
  removalStreak,
  STREAK_WARNING,
  type PostHocModification,
} from '../model/posthoc';
import type { Issue } from '../model/project';
import { hocChecklistItems, hocHtmtExclusions, type HocInput } from './hoc';
import { mediationCheck } from './mediationCheck';
import { ran, type ReportInput } from './methods';
import { deletedItemsCheck, htmtCutOf } from '../measurement/report';
import { checkAdmissibility } from '../engine/admissibility';
import {
  aveMeets,
  HTMT_DISTINCT,
  htmtFails,
  htmtText,
  AVE_RULES,
  CB_LOADING_RULES,
  FIT_RULES,
  PLS_SRMR_RULES,
  LOADING_RULES,
  RELIABILITY_RULES,
  VIF_RULES,
  verdictText,
  LOADING_DELETE,
  loadingMeets,
  reliabilityOutside,
  reliabilityTooHigh,
  reliabilityTooLow,
  rhoADefined,
} from './thresholds';
import type { CbResult } from '../engine/cbsem';
import {
  cbNegativeLoadingFlags,
  flagText,
  plsNegativeLoadingFlags,
  type NegativeLoadingFlag,
} from '../measurement/negativeLoadings';

export type CheckStatus = 'done' | 'issue' | 'na' | 'author';
/** Where the user can address an item: a tab of the Model tab's results, or an analysis card to add. */
export type CheckLink =
  | { kind: 'tab'; label: string }
  | { kind: 'card'; type: string; label: string }
  | { kind: 'model'; label: string };
export interface CheckItem {
  id: string;
  section:
    | 'Specification'
    | 'Data'
    | 'Estimation'
    | 'Measurement model'
    | 'Structural model'
    | 'Model fit'
    | 'Groups'
    | 'Reporting';
  label: string;
  status: CheckStatus;
  evidence: string;
  /** Citation keys (reporting/citations.ts) of the guideline behind the item. */
  sources: string[];
  link?: CheckLink;
}

const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '—');
const f3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : '—');
/** p as APA writes it: no leading zero, < .001. */
function pv(p: number): string {
  if (!Number.isFinite(p)) return '—';
  if (p < 0.001) return '< .001';
  return `= ${p.toFixed(3).replace(/^0/, '')}`;
}
/** A list of names, cut after `max` with "and N more". */
function join(xs: string[], max = 8): string {
  if (xs.length <= max) return xs.join(', ');
  return `${xs.slice(0, max).join(', ')} and ${xs.length - max} more`;
}

const tab = (label: string): CheckLink => ({ kind: 'tab', label });
const card = (type: string, label: string): CheckLink => ({ kind: 'card', type, label });
const head = (id: string, section: CheckItem['section'], label: string) => ({ id, section, label });
/** Items whose cases differ only in status and evidence. */
const HEAD = {
  missing: head('missing', 'Data', 'Missing data and their treatment reported'),
  cmb: head('cmb', 'Data', 'Common method variance addressed'),
  invariance: head(
    'invariance',
    'Groups',
    'Measurement invariance established before comparing groups',
  ),
  predict: head(
    'predict',
    'Structural model',
    'Predictive power: PLSpredict (Q²predict, RMSE/MAE against the LM benchmark)',
  ),
  micom: head('micom', 'Groups', 'Measurement invariance (MICOM) before comparing groups'),
  hc: head('hc', 'Estimation', 'Heteroskedasticity-consistent standard errors (HC3 or HC4)'),
  indirectBoot: head(
    'bootstrap',
    'Estimation',
    'Indirect effects tested with bootstrap confidence intervals (at least 5,000 resamples)',
  ),
  probing: head(
    'probing',
    'Structural model',
    'Interactions probed (conditional effects, Johnson–Neyman)',
  ),
  index: head('index', 'Structural model', 'Index of moderated mediation reported'),
  scales: head('scales', 'Measurement model', 'Reliability of the multi-item scales reported'),
};

/**
 * Loadings whose sign suggests a forgotten reverse-coding (measurement/negativeLoadings.ts); only
 * when there are some, so a model without them has no extra item.
 */
function negativeLoadingItem(
  flags: NegativeLoadingFlag[],
  sources: string[],
  tabLabel: string,
): CheckItem | null {
  if (!flags.length) return null;
  return {
    id: 'negativeloadings',
    section: 'Measurement model',
    label: 'Negative loadings checked for negatively worded (reverse-coded) items',
    sources,
    status: 'issue',
    evidence:
      `${flags.map(flagText).join(' ')} Reverse-code such items in the Data tab and estimate again, ` +
      `or dismiss the note on the ${tabLabel} tab if the item is not reverse-coded.`,
    link: tab(tabLabel),
  };
}

/** A chain X → M → Y in the diagram (an indirect effect to test). */
function hasMediation(input: ReportInput): boolean {
  const { paths } = input.model;
  return paths.some((p) => paths.some((q) => q.from === p.to));
}

function specItem(issues: Issue[] | undefined, sources: string[]): CheckItem {
  const errors = (issues ?? []).filter((i) => i.level === 'error');
  const warnings = (issues ?? []).filter((i) => i.level === 'warning');
  const problems = [...errors, ...warnings];
  return {
    id: 'specification',
    section: 'Specification',
    label: 'Model specified and identified without problems',
    sources,
    status: problems.length ? 'issue' : 'done',
    evidence: problems.length
      ? problems.map((i) => i.message).join(' ')
      : 'The model check on the Model tab finds no problems.',
    link: { kind: 'model', label: 'Model tab' },
  };
}

function missingItem(input: ReportInput, dropped: number, sources: string[]): CheckItem {
  const { info, settings: s } = input;
  const how: Record<string, string> = {
    mean: 'mean replacement',
    casewise: 'listwise deletion',
    pairwise: 'pairwise deletion',
    fiml: 'FIML',
    mi: 'multiple imputation',
    twostage: 'the two-stage approach',
    robusttwostage: 'the robust two-stage approach',
  };
  if (info?.kind === 'matrix')
    return { ...HEAD.missing, status: 'na', evidence: 'Covariance-matrix input.', sources };
  if (info && info.missingCells === 0)
    return { ...HEAD.missing, status: 'done', evidence: 'No missing values in the data.', sources };
  const meanReplacement = s.missing === 'mean';
  const cells = info ? `${info.missingCells} missing cells; ` : '';
  const droppedNote = dropped ? ` (${dropped} cases dropped)` : '';
  const meanWarning = meanReplacement
    ? ' Mean replacement shrinks variances and correlations; reviewers prefer FIML or multiple imputation where the method allows.'
    : '';
  return {
    ...HEAD.missing,
    sources,
    status: meanReplacement ? 'issue' : 'done',
    evidence:
      `${cells}treated by ${how[s.missing] ?? s.missing}${droppedNote}.${meanWarning}` +
      ' Report the amount and pattern of missingness.',
    link: card('missingdata', 'Add Missing data'),
  };
}

function bootItem(
  input: ReportInput,
  needed: boolean,
  label: string,
  sources: string[],
): CheckItem {
  const b = input.boot;
  if (!needed)
    return {
      id: 'bootstrap',
      section: 'Estimation',
      label,
      status: 'na',
      evidence: 'No effect in the model that needs resampling.',
      sources,
    };
  if (!b)
    return {
      id: 'bootstrap',
      section: 'Estimation',
      label,
      status: 'issue',
      evidence: 'Not bootstrapped yet: run Bootstrap on the Model tab.',
      sources,
      link: tab('Bootstrapping'),
    };
  const resamples = b.samples.toLocaleString('en-US');
  const level = Math.round(b.confidence * 100);
  const failed = b.failed ? ` (${b.failed} failed)` : '';
  return {
    id: 'bootstrap',
    section: 'Estimation',
    label,
    status: 'done',
    evidence: `${resamples} bootstrap resamples, ${level}% ${intervalName(b.interval)} intervals${failed}.`,
    sources,
    link: tab('Bootstrapping'),
  };
}

function intervalName(interval: string | undefined): string {
  if (interval === 'bca') return 'BCa';
  if (interval === 'studentized') return 'studentized';
  return 'percentile';
}

const cmbItem = (input: ReportInput, sources: string[]): CheckItem =>
  ran(input, 'cmb')
    ? {
        ...HEAD.cmb,
        status: 'done',
        evidence: 'A common method bias card has run (see the log).',
        sources,
        link: card('cmb', 'Add Common method bias'),
      }
    : {
        ...HEAD.cmb,
        status: 'author',
        evidence:
          'Not checked in the log. With self-reported data from one source, reviewers expect procedural remedies and a statistical check.',
        sources,
        link: card('cmb', 'Add Common method bias'),
      };

const softwareItem = (
  engine: { package: string; version: string } | undefined,
  sources: string[],
): CheckItem => ({
  id: 'software',
  section: 'Reporting',
  label: 'Software, version and estimation settings reported',
  sources,
  status: 'author',
  evidence: `Computed by ${engine ? `${engine.package} ${engine.version}` : 'PLS Studio’s built-in engine'}: name it with its version, the estimator and the settings (the Methods text card drafts the paragraph).`,
  link: card('methodstext', 'Add Methods text'),
});

// ---------------------------------------------------------------- CB-SEM

type CbFit = NonNullable<ReportInput['cb']>['fit'];

/** The χ² test, the scaled one when the estimator is robust. */
function chisqItem(fit: CbFit, sources: string[]): CheckItem {
  const item = (status: CheckStatus, evidence: string): CheckItem => ({
    id: 'chisq',
    section: 'Model fit',
    label: 'χ² test reported with df and p',
    sources,
    status,
    evidence,
    link: tab('Model fit'),
  });
  if (!Number.isFinite(fit.chisq)) return item('issue', 'No χ² statistic in the results.');
  const robust = fit.chisqScaled !== undefined;
  const df = robust ? (fit.dfScaled ?? fit.df) : fit.df;
  if (df === 0)
    return item('na', 'The model is just-identified (df = 0): its fit cannot be tested.');
  const name = robust ? 'Scaled χ²' : 'χ²';
  const chisq = robust ? fit.chisqScaled! : fit.chisq;
  const p = robust ? (fit.pvalueScaled ?? fit.pvalue) : fit.pvalue;
  const rejected =
    p < 0.05
      ? ': exact fit rejected; discuss the misfit (residuals, modification indices) rather than relying on approximate indices alone'
      : '';
  return item('done', `${name}(${df}) = ${f2(chisq)}, p ${pv(p)}${rejected}.`);
}

/** Groups: invariance tested before comparing them. */
function cbInvarianceItem(input: ReportInput): CheckItem {
  const mg = input.model.multigroup;
  const sources = ['appelbaum2018'];
  if (!mg) return { ...HEAD.invariance, status: 'na', evidence: 'One group.', sources };
  const link = tab('Measurement invariance');
  if (!input.invariance)
    return {
      ...HEAD.invariance,
      status: 'issue',
      evidence: `The groups are fitted at the ${mg.invariance} level without the sequence of invariance tests in the results.`,
      sources,
      link,
    };
  const levels = input.invariance.levels.map((l) => {
    const cfiChange = l.cfiChange !== undefined ? `, ΔCFI ${f3(l.cfiChange)}` : '';
    const p = l.p !== undefined ? `, Δχ² p ${pv(l.p)}` : '';
    return `${l.level} (CFI ${f3(l.cfi)}${cfiChange}${p})`;
  });
  return {
    ...HEAD.invariance,
    status: 'done',
    evidence: `Tested: ${levels.join('; ')}.`,
    sources,
    link,
  };
}

/** Normality: needed by ML-type estimators unless the data were screened. */
function distributionItem(input: ReportInput, estimator: string, sources: string[]): CheckItem {
  const nonnormal = ['MLR', 'MLM', 'MLMV', 'WLSMV', 'WLS'].includes(estimator);
  const screened = ran(input, 'screen');
  let evidence: string;
  if (nonnormal)
    evidence = `${estimator} does not assume multivariate normality.${screened ? ' The data were screened.' : ''}`;
  else if (screened)
    evidence = `${estimator}; the data screening card reports univariate and multivariate normality.`;
  else
    evidence = `${estimator} assumes multivariate normality: report a normality check, or use a robust estimator (MLR).`;
  return {
    id: 'distribution',
    section: 'Estimation',
    label: 'Distributional assumptions checked; estimator justified',
    sources,
    status: nonnormal || screened ? 'done' : 'author',
    evidence,
    link: card('screen', 'Add Data screening'),
  };
}

/** The admissibility findings beyond negative variances and standardised loadings, one sentence each (serious ones). */
function admissibilityExtras(cb: CbResult): string[] {
  const kinds = new Set(['correlation', 'matrix', 'vcov']);
  return checkAdmissibility(cb)
    .findings.filter((f) => kinds.has(f.kind) && f.severity === 'serious')
    .map((f) => `${f.title}${f.block ? ` (${f.block})` : ''}.`);
}

function cbChecks(input: ReportInput, issues: Issue[] | undefined): CheckItem[] {
  const cb = input.cb!;
  const JA = ['jackson2009'];
  const JARS = ['appelbaum2018'];
  const BOTH = ['jackson2009', 'appelbaum2018'];
  const out: CheckItem[] = [specItem(issues, JARS)];
  const fit = cb.fit;
  const warnings = cb.warnings.length ? `; warnings: ${cb.warnings.join(' ')}` : '';
  out.push({
    id: 'convergence',
    section: 'Estimation',
    label: 'Estimation converged to an admissible solution',
    sources: JA,
    status: cb.converged ? 'done' : 'issue',
    evidence: cb.converged
      ? `Converged after ${cb.iterations} iterations${warnings}.`
      : 'The estimation did not converge.',
    link: tab('Model fit'),
  });
  // Heywood cases: negative variances, standardised loadings beyond ±1.
  const negative = cb.estimates
    .filter((e) => e.op === '~~' && e.lhs === e.rhs && e.est < 0)
    .map((e) => e.lhs);
  const beyond = cb.indicators.filter((_, i) => Math.abs(cb.stdLoadings[i]) > 1).map((x) => x.name);
  const negativeText = negative.length ? `Negative variance: ${join(negative)}. ` : '';
  const beyondText = beyond.length ? `Standardised loading beyond ±1: ${join(beyond)}.` : '';
  // The admissibility check (engine/admissibility.ts) adds what the Heywood check does not cover:
  // correlations beyond ±1, model matrices and vcov that are not positive definite.
  const further = admissibilityExtras(cb);
  const heywood = negative.length || beyond.length || further.length;
  out.push({
    id: 'heywood',
    section: 'Estimation',
    label:
      'No Heywood cases or other improper values (negative variances, standardised loadings or correlations beyond ±1, matrices not positive definite)',
    sources: further.length ? [...JA, 'chen2001'] : JA,
    status: heywood ? 'issue' : 'done',
    evidence: heywood
      ? `${negativeText}${beyondText}${further.length ? ` ${further.join(' ')}` : ''}`.trim()
      : 'Every variance is non-negative and every standardised loading within ±1.',
    link: tab(further.length ? 'Model fit' : 'Variances & covariances'),
  });
  out.push(chisqItem(fit, BOTH));
  const robust = fit.chisqScaled !== undefined;
  const df = robust ? (fit.dfScaled ?? fit.df) : fit.df;
  if (df !== 0 && Number.isFinite(fit.chisq)) {
    const cfi = fit.cfiRobust ?? fit.cfi;
    const tli = fit.tliRobust ?? fit.tli;
    const rmsea = fit.rmseaRobust ?? fit.rmsea;
    const miss = [
      cfi < 0.95 && `CFI ${verdictText(cfi, 3, FIT_RULES.cfi)} < .95`,
      tli < 0.95 && `TLI ${verdictText(tli, 3, FIT_RULES.cfi)} < .95`,
      rmsea > 0.06 && `RMSEA ${verdictText(rmsea, 3, FIT_RULES.rmsea)} > .06`,
      fit.srmr > 0.08 && `SRMR ${verdictText(fit.srmr, 3, FIT_RULES.srmr)} > .08`,
    ].filter(Boolean) as string[];
    const robustPrefix = fit.cfiRobust !== undefined ? 'Robust ' : '';
    const rmseaCi =
      fit.rmseaRobust === undefined ? ` [90% CI ${f3(fit.rmseaLow)}, ${f3(fit.rmseaHigh)}]` : '';
    const misses = miss.length ? ` Misses: ${miss.join('; ')}.` : '';
    out.push({
      id: 'indices',
      section: 'Model fit',
      label: 'CFI, TLI, RMSEA with its 90% CI, and SRMR reported (Hu & Bentler, 1999 cut-offs)',
      sources: ['hu1999', ...BOTH],
      status: miss.length ? 'issue' : 'done',
      evidence:
        `${robustPrefix}CFI = ${f3(cfi)}, TLI = ${f3(tli)}, RMSEA = ${f3(rmsea)}${rmseaCi}, SRMR = ${f3(fit.srmr)}.` +
        `${misses} The cut-offs are guidelines; dynamic fit index cut-offs tailor them to the model.`,
      link: card('dynamicfit', 'Add Dynamic fit cutoffs'),
    });
  }
  // The model's factors only: a latent interaction the estimation generated (its product
  // indicators) is in the results' constructs but is no construct to grade.
  const generated = new Set((cb.moderations ?? []).map((mo) => mo.construct));
  const factorIdx = cb.constructs
    .map((_, j) => j)
    .filter((j) => {
      const k = input.model.constructs.find((x) => x.name === cb.constructs[j]);
      return (
        !!k &&
        !generated.has(j) &&
        k.type !== 'composite' &&
        cb.indicators.filter((x) => x.construct === j).length > 1
      );
    });
  const negativeCb = negativeLoadingItem(
    cbNegativeLoadingFlags(input.model, input.info, cb),
    JA,
    'Loadings',
  );
  if (negativeCb) out.push(negativeCb);
  if (factorIdx.length) {
    const low = cb.indicators.flatMap((x, i) =>
      factorIdx.includes(x.construct) && Math.abs(cb.stdLoadings[i]) < 0.5
        ? [`${x.name} (${verdictText(cb.stdLoadings[i], 2, CB_LOADING_RULES)})`]
        : [],
    );
    out.push({
      id: 'loadings',
      section: 'Measurement model',
      label: 'Standardised loadings of at least .50',
      sources: JA,
      status: low.length ? 'issue' : 'done',
      evidence: low.length
        ? `Below .50: ${join(low)}.`
        : 'Every standardised loading is at least .50.',
      link: tab('Loadings'),
    });
    const rel = factorIdx
      .map((j) => ({ name: cb.constructs[j], ...cb.reliability[j] }))
      .filter((r) => r.cr !== undefined);
    const bad = rel
      .filter((r) => r.cr < 0.7 || r.ave < 0.5)
      .map(
        (r) =>
          `${r.name} (CR ${verdictText(r.cr, 2, RELIABILITY_RULES)}, AVE ${verdictText(r.ave, 2, AVE_RULES)})`,
      );
    out.push({
      id: 'reliability',
      section: 'Measurement model',
      label: 'Composite reliability ≥ .70 and AVE ≥ .50',
      sources: ['fornell1981', ...JA],
      status: bad.length ? 'issue' : 'done',
      evidence: bad.length
        ? `Below the thresholds: ${join(bad)}.`
        : `Met by every factor (${join(rel.map((r) => `${r.name}: CR ${verdictText(r.cr, 2, RELIABILITY_RULES)}, AVE ${verdictText(r.ave, 2, AVE_RULES)}`))}).`,
      link: tab('Reliability'),
    });
    const htmt = cb.htmt.map((row, i) =>
      row.map((v, j) => (generated.has(i) || generated.has(j) ? null : v)),
    );
    out.push(htmtItem(cb.constructs, htmt, HTMT_DISTINCT, ['henseler2015']));
  }
  // Groups: invariance before comparing them.
  out.push(cbInvarianceItem(input));
  // Sample size against free parameters (N:q).
  const q = fit.npar;
  if (q > 0) {
    const ratio = cb.n / q;
    let ratioNote = '';
    if (ratio < 10) ratioNote = ', below 10:1';
    else if (ratio < 20) ratioNote = ' (10:1 is often taken as a minimum; 20:1 is recommended)';
    out.push({
      id: 'samplesize',
      section: 'Data',
      label: 'Sample size adequate for the number of free parameters',
      sources: JA,
      status: ratio < 10 ? 'issue' : 'done',
      evidence:
        `N = ${cb.n}, q = ${q} free parameters: N:q = ${ratio.toFixed(1)}${ratioNote}.` +
        ' Justify the sample size, ideally by a power analysis.',
      link: card('mc', 'Add Monte Carlo simulation'),
    });
  }
  out.push(missingItem(input, cb.droppedRows, BOTH));
  out.push(distributionItem(input, cb.estimator, BOTH));
  out.push(
    bootItem(
      input,
      hasMediation(input),
      'Indirect effects tested with bootstrap confidence intervals',
      JARS,
    ),
  );
  const mediation = mediationCheck(input, cb.constructs, cb.hasPath, ['zhao2010']);
  if (mediation) out.push(mediation);
  if (input.model.paths.length) {
    const r2 = cb.constructs.flatMap((name, j) => {
      const value = cb.r2Constructs[j];
      return value !== null && value !== undefined ? [`${name}: ${f2(value)}`] : [];
    });
    out.push({
      id: 'r2',
      section: 'Structural model',
      label: 'Variance explained (R²) of the endogenous constructs reported',
      sources: JARS,
      status: 'done',
      evidence: `${r2.join(', ')}.`,
      link: tab('Regressions'),
    });
  }
  const significantMi = miAtLeast(cb.modindices ?? [], MI_SIGNIFICANT).length;
  const modindices = significantMi
    ? `${significantMi} modification indices ≥ 3.84 in the results. `
    : '';
  out.push({
    id: 'modifications',
    section: 'Specification',
    label: 'Post hoc modifications reported and justified',
    sources: BOTH,
    status: 'author',
    evidence: `${modindices}${postHocEvidence(input.model.modifications)}Report every change made after seeing the data, with its theoretical justification.`,
    link: tab('Modification indices'),
  });
  out.push({
    id: 'equivalent',
    section: 'Specification',
    label: 'Equivalent and alternative models considered',
    sources: BOTH,
    status: 'author',
    evidence:
      'Not something the results can show: name the equivalent models (e.g. reversed paths) and why yours is preferred.',
  });
  out.push(cmbItem(input, ['appelbaum2018']));
  out.push(softwareItem(cb.engine, JARS));
  return out;
}

function htmtItem(
  names: string[],
  htmt: (number | null)[][],
  cut: number,
  sources: string[],
  /** A pair's own threshold (0.90 for pairs marked conceptually similar); `cut` otherwise. */
  cutOf?: (i: number, j: number) => number,
): CheckItem {
  const pairs: string[] = [];
  let max = 0;
  htmt.forEach((row, i) =>
    row.forEach((v, j) => {
      if (v !== null && Number.isFinite(v) && i !== j) {
        max = Math.max(max, v);
        if (htmtFails(v, cutOf ? cutOf(i, j) : cut))
          pairs.push(`${names[i]}–${names[j]} (${htmtText(v, 2)})`);
      }
    }),
  );
  const threshold = cut === HTMT_DISTINCT ? '.85 (.90 for conceptually similar constructs)' : cut;
  return {
    id: 'htmt',
    section: 'Measurement model',
    label: `Discriminant validity: HTMT not above ${threshold}`,
    sources,
    status: pairs.length ? 'issue' : 'done',
    evidence: pairs.length
      ? `Above ${cutOf ? 'the threshold (.90 for pairs marked similar)' : '.85'}: ${join(pairs)}.`
      : `Largest HTMT ${htmtText(max, 2)}.`,
    link: { kind: 'tab', label: 'Discriminant validity' },
  };
}

// ---------------------------------------------------------------- PLS-SEM

/** The guided higher-order construct check's input (reporting/hoc.ts). */
const hocInput = (input: ReportInput): HocInput => ({
  model: input.model,
  pls: input.pls!,
  boot: input.boot ?? null,
  approach: input.settings.hocApproach,
  plsPackage: input.settings.plsPackage,
});

function plsChecks(input: ReportInput, issues: Issue[] | undefined): CheckItem[] {
  const pls = input.pls!;
  const H = ['hair2019'];
  const out: CheckItem[] = [specItem(issues, H)];
  out.push({
    id: 'convergence',
    section: 'Estimation',
    label: 'The PLS algorithm converged',
    sources: H,
    status: pls.converged ? 'done' : 'issue',
    evidence: pls.converged
      ? `Converged after ${pls.iterations} iterations (at most ${input.settings.maxIter}).`
      : `Did not converge within ${pls.iterations} iterations.`,
    link: tab('Overview'),
  });
  const m = input.model;
  const block = (j: number) =>
    pls.indicators.map((x, i) => ({ ...x, i })).filter((x) => x.construct === j);
  const at = (name: string) => pls.constructs.indexOf(name);
  const modeA = m.constructs
    .filter(
      (k) =>
        !k.components?.length && k.indicators.length > 1 && (k.type === 'factor' || k.mode === 'A'),
    )
    .map((k) => at(k.name))
    .filter((j) => j >= 0);
  const modeB = m.constructs
    .filter((k) => !k.components?.length && k.indicators.length > 1 && k.mode === 'B')
    .map((k) => at(k.name))
    .filter((j) => j >= 0);
  const negativePls = negativeLoadingItem(
    plsNegativeLoadingFlags(m, input.info, pls),
    H,
    'Loadings & weights',
  );
  if (negativePls) out.push(negativePls);
  if (modeA.length) {
    const quality = (j: number) => pls.quality[j];
    // A loading below .708 can stay when it is above .40 and its construct is reliable.
    const low = modeA.flatMap((j) =>
      block(j)
        .filter((x) => !loadingMeets(pls.loadings[x.i]))
        .map((x) => ({
          text: `${x.name} (${verdictText(pls.loadings[x.i], 3, LOADING_RULES)})`,
          ok:
            pls.loadings[x.i] >= LOADING_DELETE &&
            aveMeets(quality(j).ave) &&
            !reliabilityTooLow(quality(j).rhoC),
        })),
    );
    const lowAdvice = low.every((x) => x.ok)
      ? ' Kept: each is above .40 and its construct meets the reliability and AVE thresholds.'
      : ' Consider removing indicators below .40, or below .708 where that raises ρC or AVE above the threshold.';
    out.push({
      id: 'indicatorreliability',
      section: 'Measurement model',
      label: 'Indicator reliability: loadings of at least .708',
      sources: H,
      status: low.some((x) => !x.ok) ? 'issue' : 'done',
      evidence: low.length
        ? `Below .708: ${join(low.map((x) => x.text))}.${lowAdvice}`
        : 'Every Mode A loading is at least .708.',
      link: tab('Loadings & weights'),
    });
    // ρA where it applies (estimated Mode A weights, thresholds.ts rhoADefined); else n/a.
    const rhoAOf = (j: number) => {
      const k = m.constructs.find((x) => x.name === pls.constructs[j]);
      return k && rhoADefined(k) ? quality(j).rhoA : NaN;
    };
    const rel = modeA.map((j) => ({ name: pls.constructs[j], ...quality(j), rhoA: rhoAOf(j) }));
    const rhoAText = (v: number) =>
      Number.isFinite(v) ? verdictText(v, 2, RELIABILITY_RULES) : 'n/a';
    const badRel = rel.filter((r) => reliabilityOutside(r.rhoC) || reliabilityOutside(r.rhoA));
    const redundant = badRel.some((r) => reliabilityTooHigh(r.rhoC) || reliabilityTooHigh(r.rhoA))
      ? ' (above .95: redundant items)'
      : '';
    const outside = badRel.length
      ? ` Outside .70–.95: ${join(badRel.map((r) => r.name))}${redundant}.`
      : '';
    out.push({
      id: 'reliability',
      section: 'Measurement model',
      label: 'Internal consistency: ρA and ρC between .70 and .95',
      sources: ['dijkstra2015', ...H],
      status: badRel.length ? 'issue' : 'done',
      evidence: `${join(rel.map((r) => `${r.name}: ρA ${rhoAText(r.rhoA)}, ρC ${verdictText(r.rhoC, 2, RELIABILITY_RULES)}`))}.${outside}`,
      link: tab('Reliability'),
    });
    const badAve = rel.filter((r) => !aveMeets(r.ave));
    const belowAve = badAve.length ? ` Below .50: ${join(badAve.map((r) => r.name))}.` : '';
    out.push({
      id: 'ave',
      section: 'Measurement model',
      label: 'Convergent validity: AVE of at least .50',
      sources: ['fornell1981', ...H],
      status: badAve.length ? 'issue' : 'done',
      evidence: `${join(rel.map((r) => `${r.name}: ${verdictText(r.ave, 2, AVE_RULES)}`))}.${belowAve}`,
      link: tab('Reliability'),
    });
    // (a higher-order construct's HTMT with its own dimensions, or on repeated indicators, is no criterion: its own item below)
    const skip = hocHtmtExclusions(hocInput(input));
    const htmt = pls.htmt.map((row, i) => row.map((v, j) => (skip(i, j) ? null : v)));
    // Pairs marked conceptually similar are held to 0.90 (Henseler et al. 2015).
    const cutOf = m.measurement?.similarPairs?.length ? htmtCutOf(m, pls) : undefined;
    out.push(htmtItem(pls.constructs, htmt, HTMT_DISTINCT, ['henseler2015', ...H], cutOf));
    const deleted = deletedItemsCheck(m);
    if (deleted) out.push(deleted);
  }
  out.push(...hocChecklistItems(hocInput(input)));
  if (modeB.length) {
    const vifs = modeB.flatMap((j) =>
      block(j).map((x) => ({ name: x.name, v: pls.vifOuter[x.i] })),
    );
    const high = vifs.filter((x) => x.v >= 5);
    const mid = vifs.filter((x) => x.v >= 3 && x.v < 5);
    const listVifs = (xs: typeof vifs) =>
      join(xs.map((x) => `${x.name} (${verdictText(x.v, 2, VIF_RULES)})`));
    const largest = verdictText(Math.max(...vifs.map((x) => x.v)), 2, VIF_RULES);
    const highText = high.length ? ` At least 5: ${listVifs(high)}.` : '';
    const midText = mid.length ? ` Between 3 and 5: ${listVifs(mid)}.` : '';
    out.push({
      id: 'outervif',
      section: 'Measurement model',
      label: 'Formative indicators: collinearity (VIF below 3; 5 or above is critical)',
      sources: H,
      status: high.length ? 'issue' : 'done',
      evidence: `Largest VIF ${largest}.${highText}${midText}`,
      link: tab('Loadings & weights'),
    });
    const weights = input.boot?.stats.some((s) => s.group === 'weight');
    out.push({
      id: 'weights',
      section: 'Measurement model',
      label: 'Formative indicators: significance and relevance of the outer weights',
      sources: H,
      status: weights ? 'done' : 'issue',
      evidence: weights
        ? 'Bootstrap intervals of the outer weights are in the results; non-significant weights with loadings of at least .50 can be kept.'
        : 'Bootstrap the model to test the outer weights.',
      link: tab('Bootstrapping'),
    });
  }
  if (m.paths.length) {
    const inner = pls.vifInner.flatMap((row, i) =>
      row.flatMap((v, j) =>
        v === null ? [] : [{ path: `${pls.constructs[i]} → ${pls.constructs[j]}`, v }],
      ),
    );
    const maxV = Math.max(0, ...inner.map((x) => x.v));
    const collinear =
      maxV >= 3 ? ` (${join(inner.filter((x) => x.v >= 3).map((x) => x.path))})` : '';
    out.push({
      id: 'innervif',
      section: 'Structural model',
      label: 'Collinearity among predictors: inner VIF below 3',
      sources: H,
      status: maxV >= 5 ? 'issue' : 'done',
      evidence: `Largest inner VIF ${verdictText(maxV, 2, VIF_RULES)}${collinear}.`,
      link: tab('Path coefficients'),
    });
    const r2 = pls.constructs.flatMap((name, j) => {
      const value = pls.rSquared[j];
      return value !== null ? [`${name}: ${f2(value)}`] : [];
    });
    out.push({
      id: 'r2',
      section: 'Structural model',
      label: 'R² of the endogenous constructs reported',
      sources: H,
      status: 'done',
      evidence: r2.join(', ') + ' (.25 / .50 / .75 weak / moderate / substantial).',
      link: tab('Overview'),
    });
    const hasF2 = pls.fSquare.some((row) => row.some((v) => v !== null));
    out.push({
      id: 'f2',
      section: 'Structural model',
      label: 'Effect sizes f² reported',
      sources: ['cohen1988', ...H],
      status: hasF2 ? 'done' : 'issue',
      evidence: hasF2
        ? 'f² of every path is in the results (.02 / .15 / .35 small / medium / large).'
        : 'No f² in the results.',
      link: tab('Path coefficients'),
    });
    out.push(
      bootItem(input, true, 'Path coefficients tested with bootstrap confidence intervals', H),
    );
    const mediation = mediationCheck(input, pls.constructs, pls.hasPath, [
      'zhao2010',
      'nitzl2016',
      'hair2021',
    ]);
    if (mediation) out.push(mediation);
    if (ran(input, 'plspredict'))
      out.push({
        ...HEAD.predict,
        status: 'done',
        evidence: 'A PLSpredict card has run.',
        sources: ['shmueli2019', ...H],
        link: card('plspredict', 'Add PLSpredict'),
      });
    else {
      const blindfold = ran(input, 'blindfold')
        ? 'Only blindfolding Q² has run, which mixes in-sample explanation and prediction. '
        : '';
      out.push({
        ...HEAD.predict,
        status: 'issue',
        evidence: `${blindfold}Not assessed yet.`,
        sources: ['shmueli2019', ...H],
        link: card('plspredict', 'Add PLSpredict'),
      });
    }
  }
  const srmr = pls.fit.estimated.srmr;
  let srmrStatus: CheckStatus = 'na';
  if (Number.isFinite(srmr)) srmrStatus = srmr < 0.08 ? 'done' : 'issue';
  out.push({
    id: 'srmr',
    section: 'Model fit',
    label: 'Approximate fit (SRMR below .08), reported with caution',
    sources: ['henseler2014', ...H],
    status: srmrStatus,
    evidence: Number.isFinite(srmr)
      ? `SRMR of the estimated model ${verdictText(srmr, 3, PLS_SRMR_RULES)}. Hair et al. (2019) advise against relying on fit measures in PLS-SEM.`
      : 'No SRMR in the results.',
    link: tab('Model fit'),
  });
  out.push(
    ran(input, 'mga')
      ? {
          ...HEAD.micom,
          status: 'done',
          evidence: 'A MICOM and multigroup card has run.',
          sources: ['henseler2016'],
          link: card('mga', 'Add MICOM and multigroup analysis'),
        }
      : {
          ...HEAD.micom,
          status: 'na',
          evidence: 'No group comparison in the log.',
          sources: ['henseler2016'],
          link: card('mga', 'Add MICOM and multigroup analysis'),
        },
  );
  const minSampleRan = ran(input, 'minsample');
  const sampleNote = minSampleRan
    ? ' The minimum sample size card has run.'
    : ' Justify it, e.g. by the inverse square root method.';
  out.push({
    id: 'samplesize',
    section: 'Data',
    label: 'Sample size justified (minimum sample size)',
    sources: H,
    status: minSampleRan ? 'done' : 'author',
    evidence: `N = ${pls.n}.${sampleNote}`,
    link: card('minsample', 'Add Minimum sample size'),
  });
  out.push(missingItem(input, pls.droppedRows, H));
  out.push(cmbItem(input, H));
  out.push(softwareItem(pls.engine, ['appelbaum2018']));
  return out;
}

// ---------------------------------------------------------------- conditional process analysis

function processChecks(input: ReportInput, issues: Issue[] | undefined): CheckItem[] {
  const r = input.process!;
  const HY = ['hayes2022'];
  const JARS = ['appelbaum2018'];
  const out: CheckItem[] = [specItem(issues, HY)];
  const latent = r.latent.length > 0;
  if (latent)
    out.push({
      ...HEAD.hc,
      status: 'na',
      evidence: 'Latent-variable model (lavaan::sam): no OLS standard errors.',
      sources: ['hayes2007'],
    });
  else {
    const ols = r.hc === 'none';
    out.push({
      ...HEAD.hc,
      sources: ['hayes2007', 'long2000'],
      status: ols ? 'author' : 'done',
      evidence: ols
        ? 'OLS standard errors assume homoskedasticity: check the residuals, or choose HC3 / HC4 in the settings.'
        : `${r.hc} standard errors.`,
      link: { kind: 'model', label: 'Model tab (settings)' },
    });
  }
  out.push({
    id: 'assumptions',
    section: 'Data',
    label: 'Regression assumptions and influential cases checked',
    sources: HY,
    status: ran(input, 'screen') ? 'done' : 'author',
    evidence: ran(input, 'screen')
      ? 'The data screening card has run.'
      : 'Report checks of linearity, the residuals’ distribution and influential cases.',
    link: card('screen', 'Add Data screening'),
  });
  const indirect = r.indirect.length > 0;
  const monteCarlo = r.inference === 'montecarlo';
  if (!indirect) {
    out.push({
      ...HEAD.indirectBoot,
      status: 'na',
      evidence: 'No indirect effect in the model.',
      sources: HY,
    });
  } else {
    const draws = monteCarlo ? 'Monte Carlo draws' : 'bootstrap resamples';
    const tooFew =
      r.boot.samples < 5000 ? ': increase to at least 5,000 for stable interval limits' : '';
    out.push({
      ...HEAD.indirectBoot,
      sources: monteCarlo ? ['preacher2012', ...HY] : HY,
      status: r.boot.samples >= 5000 ? 'done' : 'issue',
      evidence: `${r.boot.samples.toLocaleString('en-US')} ${draws}${tooFew}.`,
      link: tab('Direct & indirect effects'),
    });
  }
  const moderated = r.moderators.length > 0;
  if (!moderated) {
    out.push({ ...HEAD.probing, status: 'na', evidence: 'No moderator.', sources: HY });
  } else {
    const probedAt = r.moderators
      .map((x) => `${x.name} = ${x.values.map((v) => f2(v)).join(' / ')}`)
      .join('; ');
    const jn = r.jn.length ? '; Johnson–Neyman regions in the results' : '';
    out.push({
      ...HEAD.probing,
      status: 'done',
      sources: HY,
      evidence: `Conditional effects at ${probedAt}${jn}.`,
      link: tab(r.jn.length ? 'Johnson–Neyman' : 'Direct & indirect effects'),
    });
  }
  out.push(moderatedMediationIndexItem(r, moderated && indirect, HY));
  out.push(scalesItem(input, latent, JARS));
  const directText = r.direct ? 'Direct' : '';
  const indirectText = indirect ? `${r.direct ? ', ' : ''}${r.indirect.length} indirect` : '';
  const totalText = r.total ? ' and total' : '';
  out.push({
    id: 'effects',
    section: 'Structural model',
    label: 'Direct, indirect and total effects reported with intervals',
    sources: HY,
    status: 'done',
    evidence: `${directText}${indirectText}${totalText} effects in the results.`,
    link: tab('Direct & indirect effects'),
  });
  out.push({
    id: 'causal',
    section: 'Specification',
    label: 'Causal ordering and design justified',
    sources: ['hayes2022', 'appelbaum2018'],
    status: 'author',
    evidence:
      'The results cannot show it: justify the order of X, M and Y (design, timing) and discuss confounders.',
  });
  out.push(missingItem(input, 0, JARS));
  out.push(softwareItem(r.engine, JARS));
  return out;
}

type ProcessResult = NonNullable<ReportInput['process']>;

function moderatedMediationIndexItem(
  r: ProcessResult,
  moderatedMediation: boolean,
  sources: string[],
): CheckItem {
  if (!moderatedMediation)
    return { ...HEAD.index, status: 'na', evidence: 'Not a moderated mediation model.', sources };
  const count = r.indices.length;
  const noun = count === 1 ? 'index' : 'indices';
  const intervals = r.inference === 'montecarlo' ? 'Monte Carlo' : 'bootstrap';
  return {
    ...HEAD.index,
    status: count ? 'done' : 'issue',
    sources,
    evidence: count
      ? `${count} ${noun} with ${intervals} intervals.`
      : 'The model has no linear index for this moderation: compare conditional indirect effects instead.',
    link: tab('Direct & indirect effects'),
  };
}

/** Multi-item scales entered as mean scores need their reliability reported. */
function scalesItem(input: ReportInput, latent: boolean, sources: string[]): CheckItem {
  const scales = input.model.constructs.filter((k) => k.indicators.length > 1 && !k.latent);
  if (!scales.length)
    return {
      ...HEAD.scales,
      status: 'na',
      evidence: latent ? 'The scales are latent variables.' : 'Single-item measures.',
      sources,
    };
  const reliabilityRan = ran(input, 'reliability');
  const names = scales.map((k) => k.name).join(', ');
  const verb = scales.length === 1 ? 'is a mean score' : 'are mean scores';
  const advice = reliabilityRan ? '; a reliability card has run' : ': report α or ω';
  return {
    ...HEAD.scales,
    sources,
    status: reliabilityRan ? 'done' : 'issue',
    evidence: `${names} ${verb}, which ignores measurement error${advice}.`,
    link: card('reliability', 'Add Reliability and agreement'),
  };
}

/** Why there is no checklist yet; null when the results for the method are there. */
export function checklistBlocked(input: ReportInput): string | null {
  const s = input.settings;
  if (s.method === 'cbsem' && s.estimator === '2SLS')
    return 'The checklist covers PLS-SEM, CB-SEM estimated by lavaan or the built-in engine, and conditional process analysis; not MIIV-2SLS.';
  let have: unknown;
  if (s.method === 'pls') have = input.pls;
  else if (s.method === 'process') have = input.process;
  else have = input.cb;
  return have ? null : 'Calculate the model first (Model tab): the checklist reads its results.';
}

/** The reviewer checklist for the model with its results; `issues`: the model check (validateModel). */
export function reviewerChecklist(input: ReportInput, issues?: Issue[]): CheckItem[] {
  const why = checklistBlocked(input);
  if (why) throw new Error(why);
  const s = input.settings;
  if (s.method === 'pls') return plsChecks(input, issues);
  if (s.method === 'process') return processChecks(input, issues);
  return cbChecks(input, issues);
}

export const statusCounts = (items: CheckItem[]) => ({
  done: items.filter((i) => i.status === 'done').length,
  issue: items.filter((i) => i.status === 'issue').length,
  author: items.filter((i) => i.status === 'author').length,
  na: items.filter((i) => i.status === 'na').length,
});

/** The project's logged post hoc modifications (model/posthoc.ts) for the checklist's evidence; '' without any. */
export function postHocEvidence(log: readonly PostHocModification[] | undefined): string {
  if (!log?.length) return '';
  const items = log.map(describeModification).join('; ');
  const streak = removalStreak(log);
  const trimmed =
    streak >= STREAK_WARNING
      ? ` The last ${streak} were deletions of non-significant paths: trimming by p-values capitalises on chance (MacCallum, Roznowski & Necowitz 1992).`
      : '';
  return `Logged post hoc modifications (${log.length}): ${items}.${trimmed} `;
}
