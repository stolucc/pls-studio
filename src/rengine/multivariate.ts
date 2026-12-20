// Classical multivariate analyses (R/multivariate.R, base R): discriminant function analysis, canonical
// correlation and multiway frequency analysis (loglinear models). Checked against the
// SPSS and SAS output Tabachnick & Fidell (2013) print (multivariate.webr.test.ts).

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import type { REngineInfo } from './lavaan';
import { rList, rNum } from './rjson';
import { testRequest } from './tests';

export interface DiscrimInput {
  /** The grouping variable (its categories, or its distinct values, are the groups). */
  group: string;
  predictors: string[];
  /** Prior probabilities of the groups: equal (SPSS's default) or proportional to the group sizes. */
  priors: 'equal' | 'proportional';
  /** Classification by the pooled covariance matrix (linear) or each group's own (quadratic). */
  rule: 'linear' | 'quadratic';
  /** Also classify each case by the functions computed without it (leave-one-out). */
  crossValidate: boolean;
}

/** A peel-off test of the discriminant functions m to q together. */
export interface DiscrimTest {
  lambda: number;
  /** Bartlett's chi-square (SPSS). */
  chisq: number;
  df: number;
  p: number;
  /** Rao's F (SAS). */
  f: number;
  df1: number;
  df2: number;
  pf: number;
}

export interface DiscrimResult {
  group: string;
  predictors: string[];
  priors: DiscrimInput['priors'];
  rule: DiscrimInput['rule'];
  n: number;
  groups: string[];
  groupN: number[];
  prior: number[];
  /** Group means, a row per group. */
  means: number[][];
  functions: {
    eigen: number;
    canr: number;
    /** Lawley's adjusted canonical correlation (SAS); absent where the adjustment fails. */
    adjusted?: number;
    se: number;
  }[];
  tests: DiscrimTest[];
  /** Tests of equality of group means, a predictor at a time. */
  univariate: { lambda: number; f: number; df1: number; df2: number; p: number }[];
  /** Raw coefficients, a row per predictor, then the constant. */
  raw: number[][];
  standardized: number[][];
  structure: number[][];
  centroids: number[][];
  /** Fisher's classification functions, a column per group: a row per predictor, then the constant. */
  classification: number[][];
  /** Classification counts, a row per actual group, a column per predicted group. */
  resubstitution: number[][];
  crossValidated?: number[][];
  /** Box's test of equal covariance matrices; absent when a group's covariance matrix is singular. */
  box?: { M: number; chisq: number; df: number; p: number };
  warnings: string[];
  engine: REngineInfo;
}

const discrimColumns = (i: DiscrimInput) => [i.group, ...i.predictors];

export const discrimRequest = (d: Dataset, i: DiscrimInput) =>
  testRequest(d, 'discrim', discrimColumns(i), i);

const rows = (v: unknown) => rList<unknown>(v).map((r) => rList<number>(r));

export async function discrimR(d: Dataset, i: DiscrimInput): Promise<DiscrimResult> {
  const r = await rCall<Record<string, any>>('ps_discrim', discrimRequest(d, i), 'stats');
  return {
    ...r,
    predictors: rList<string>(r.predictors),
    groups: rList<string>(r.groups),
    groupN: rList<number>(r.groupN),
    prior: rList<number>(r.prior),
    means: rows(r.means),
    functions: rList<Record<string, any>>(r.functions).map((f) => ({
      eigen: f.eigen,
      canr: f.canr,
      ...(rNum(f.adjusted) !== null ? { adjusted: f.adjusted } : {}),
      se: f.se,
    })),
    tests: rList(r.tests),
    univariate: rList(r.univariate),
    raw: rows(r.raw),
    standardized: rows(r.standardized),
    structure: rows(r.structure),
    centroids: rows(r.centroids),
    classification: rows(r.classification),
    resubstitution: rows(r.resubstitution),
    crossValidated: r.crossValidated ? rows(r.crossValidated) : undefined,
    box: r.box ?? undefined,
    warnings: rStrings(r.warnings),
  } as DiscrimResult;
}

export const discrimScriptR = (d: Dataset, i: DiscrimInput) =>
  rScript('ps_discrim', discrimRequest(d, i), 'stats');

export interface CancorrInput {
  set1: string[];
  set2: string[];
}

/** A peel-off test of the canonical correlations m to s together. */
export type CancorrTest = DiscrimTest;

export interface CancorrResult {
  set1: string[];
  set2: string[];
  n: number;
  correlations: {
    r: number;
    /** Lawley's adjusted canonical correlation (SAS); absent where the adjustment fails. */
    adjusted?: number;
    se: number;
  }[];
  tests: CancorrTest[];
  /** Correlations between the sets: a row per variable of set 1, a column per variable of set 2. */
  between: number[][];
  /** Coefficients and loadings: a row per variable of the set, a column per canonical variate. */
  standardized1: number[][];
  standardized2: number[][];
  raw1: number[][];
  raw2: number[][];
  loadings1: number[][];
  loadings2: number[][];
  cross1: number[][];
  cross2: number[][];
  /** Redundancy: the proportion of each set's variance its own variates, and the other set's, explain. */
  own1: number[];
  opposite1: number[];
  own2: number[];
  opposite2: number[];
  warnings: string[];
  engine: REngineInfo;
}

export const cancorrRequest = (d: Dataset, i: CancorrInput) =>
  testRequest(d, 'cancorr', [...i.set1, ...i.set2], i);

export async function cancorrR(d: Dataset, i: CancorrInput): Promise<CancorrResult> {
  const r = await rCall<Record<string, any>>('ps_cancorr', cancorrRequest(d, i), 'stats');
  return {
    ...r,
    set1: rList<string>(r.set1),
    set2: rList<string>(r.set2),
    correlations: rList<Record<string, any>>(r.correlations).map((f) => ({
      r: f.r,
      ...(rNum(f.adjusted) !== null ? { adjusted: f.adjusted } : {}),
      se: f.se,
    })),
    tests: rList(r.tests),
    between: rows(r.between),
    standardized1: rows(r.standardized1),
    standardized2: rows(r.standardized2),
    raw1: rows(r.raw1),
    raw2: rows(r.raw2),
    loadings1: rows(r.loadings1),
    loadings2: rows(r.loadings2),
    cross1: rows(r.cross1),
    cross2: rows(r.cross2),
    own1: rList<number>(r.own1),
    opposite1: rList<number>(r.opposite1),
    own2: rList<number>(r.own2),
    opposite2: rList<number>(r.opposite2),
    warnings: rStrings(r.warnings),
  } as CancorrResult;
}

export const cancorrScriptR = (d: Dataset, i: CancorrInput) =>
  rScript('ps_cancorr', cancorrRequest(d, i), 'stats');

export interface LoglinearInput {
  /** The factors of the table (two to eight). */
  factors: string[];
  /** A column of cell counts (a table entered as one row per cell); empty: one row per case. */
  count: string;
  /** The terms of a hierarchical model to fit (its generating class: each term's factors); empty: screening only. */
  model: string[][];
  /** Parameter coding: effect (SPSS HILOGLINEAR, LOGLINEAR) or dummy against the last category (GENLOG). */
  coding: 'effect' | 'dummy';
  /** Added to every cell for the saturated model's parameters (SPSS's default .5). */
  delta: number;
}

export interface LoglinearTest {
  k: number;
  df: number;
  lr: number;
  pearson: number;
  plr: number;
  ppearson: number;
}

export interface LoglinearParameter {
  parameter: string;
  estimate: number;
  se: number;
  z: number;
  p: number;
}

export interface LoglinearResult {
  factors: string[];
  count: string;
  coding: LoglinearInput['coding'];
  delta: number;
  n: number;
  levels: Record<string, string[]>;
  /** Tests that the k-way and higher-order effects are zero. */
  higher: LoglinearTest[];
  /** Tests that the k-way effects are zero. */
  kway: LoglinearTest[];
  partial: { effect: string; df: number; chisq: number; p: number }[];
  /** The saturated model's parameters, with delta added to every cell. */
  saturated: LoglinearParameter[];
  model?: {
    terms: string[][];
    lr: number;
    pearson: number;
    df: number;
    plr: number;
    ppearson: number;
    parameters: LoglinearParameter[];
    cells: {
      categories: string[];
      observed: number;
      expected: number;
      residual: number;
      std: number;
    }[];
  };
  warnings: string[];
  engine: REngineInfo;
}

export const loglinearRequest = (d: Dataset, i: LoglinearInput) =>
  testRequest(d, 'loglinear', [...i.factors, i.count], i);

export async function loglinearR(d: Dataset, i: LoglinearInput): Promise<LoglinearResult> {
  const r = await rCall<Record<string, any>>('ps_loglinear', loglinearRequest(d, i), 'stats');
  const model = r.model
    ? {
        ...r.model,
        terms: rList<unknown>(r.model.terms).map((t) => rList<string>(t)),
        parameters: rList<LoglinearParameter>(r.model.parameters),
        cells: rList<Record<string, any>>(r.model.cells).map((c) => ({
          ...c,
          categories: rList<string>(c.categories),
        })),
      }
    : undefined;
  return {
    ...r,
    factors: rList<string>(r.factors),
    levels: Object.fromEntries(
      Object.entries((r.levels ?? {}) as Record<string, unknown>).map(([k, v]) => [
        k,
        rList<string>(v),
      ]),
    ),
    higher: rList(r.higher),
    kway: rList(r.kway),
    partial: rList(r.partial),
    saturated: rList(r.saturated),
    model,
    warnings: rStrings(r.warnings),
  } as LoglinearResult;
}

export const loglinearScriptR = (d: Dataset, i: LoglinearInput) =>
  rScript('ps_loglinear', loglinearRequest(d, i), 'stats');
