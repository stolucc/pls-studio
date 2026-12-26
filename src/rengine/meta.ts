// Univariate meta-analysis (R/meta.R): metafor's rma (equal- and random-effects models, meta-regression) and rma.mv
// (three-level models), effect sizes given or computed by escalc, publication bias and influence diagnostics.

import type { Dataset } from '../engine/types';
import { rCall, rScript, rStrings } from './bridge';
import { rColumns, rList } from './rjson';
import type { REngineInfo } from './lavaan';

/** escalc's measures (GEN: effect sizes given) with the summary data each needs. */
export const META_MEASURES = {
  GEN: { label: 'Effect sizes given', roles: ['yi'] },
  SMD: {
    label: 'Standardised mean difference (Hedges’ g)',
    roles: ['m1i', 'sd1i', 'n1i', 'm2i', 'sd2i', 'n2i'],
  },
  MD: { label: 'Mean difference', roles: ['m1i', 'sd1i', 'n1i', 'm2i', 'sd2i', 'n2i'] },
  OR: { label: 'Log odds ratio', roles: ['ai', 'bi', 'ci', 'di'] },
  RR: { label: 'Log risk ratio', roles: ['ai', 'bi', 'ci', 'di'] },
  RD: { label: 'Risk difference', roles: ['ai', 'bi', 'ci', 'di'] },
  ZCOR: { label: 'Correlation (Fisher’s z)', roles: ['ri', 'ni'] },
  PLO: { label: 'Proportion (logit)', roles: ['xi', 'ni'] },
  PR: { label: 'Proportion (raw)', roles: ['xi', 'ni'] },
} as const;
export type MetaMeasure = keyof typeof META_MEASURES;

/** What each summary-data column holds. */
export const META_ROLE_LABELS: Record<string, string> = {
  yi: 'Effect size',
  vi: 'Sampling variance',
  sei: 'Standard error',
  m1i: 'Mean, group 1',
  sd1i: 'SD, group 1',
  n1i: 'n, group 1',
  m2i: 'Mean, group 2',
  sd2i: 'SD, group 2',
  n2i: 'n, group 2',
  ai: 'Events, group 1',
  bi: 'Non-events, group 1',
  ci: 'Events, group 2',
  di: 'Non-events, group 2',
  ri: 'Correlation',
  ni: 'Sample size',
  xi: 'Events',
};

/** metafor's estimators: FE (equal effects) and the tau² estimators of random-effects models. */
export const META_METHODS = [
  ['FE', 'Equal effects (fixed)'],
  ['REML', 'REML'],
  ['ML', 'ML'],
  ['DL', 'DerSimonian–Laird'],
  ['PM', 'Paule–Mandel'],
  ['HE', 'Hedges'],
  ['SJ', 'Sidik–Jonkman'],
  ['EB', 'Empirical Bayes'],
  ['HS', 'Hunter–Schmidt'],
] as const;
export type MetaMethod = (typeof META_METHODS)[number][0];

/** Back-transformations of the pooled estimate. */
export type MetaTransf = 'none' | 'exp' | 'ztor' | 'ilogit';

/** The back-transformation a measure implies (GEN: the user's choice). */
export function measureTransf(measure: MetaMeasure, given: MetaTransf): MetaTransf {
  if (measure === 'OR' || measure === 'RR') return 'exp';
  if (measure === 'ZCOR') return 'ztor';
  if (measure === 'PLO') return 'ilogit';
  if (measure === 'GEN') return given;
  return 'none';
}

export type MetaSeType = 'conditional' | 'full';
/** The intervals of τ², τ, I² and H²: Q-profile (metafor's default) or profile likelihood (metaSEM; Cheung 2015). */
export type MetaHeterogeneityCi = 'QP' | 'PL' | 'SATT' | 'SJ';
/** The Sidik–Jonkman estimator's starting value: metafor's crude one (their MV) or Hedges' (HE; their MVvc). */
export type MetaSjStart = 'crude' | 'HE';
export interface MetaInput {
  measure: MetaMeasure;
  /** role → data column (escalc's argument names). */
  columns: Record<string, string>;
  /** GEN: whether the second column holds variances or standard errors. */
  varType: 'vi' | 'sei';
  method: MetaMethod;
  knha: boolean;
  /** t tests on k − p df, the standard errors not adjusted (metafor's test = "t"; SAS PROC MIXED's). */
  tTest: boolean;
  transf: MetaTransf;
  moderators: string[];
  /** The moderators entered as factors. */
  categorical: string[];
  /** A three-level model: the column of the clusters the effect sizes are nested in. */
  cluster: string;
  /**
   * Standard errors: metafor's, the variance components taken as known ('conditional'), or from
   * the observed information of all parameters, as metaSEM gives them (Cheung 2015; 'full', ML only).
   */
  seType: MetaSeType;
  /** A two-level random-effects model: how the heterogeneity intervals are computed. */
  heterogeneityCi: MetaHeterogeneityCi;
  /** The SJ estimator: start from metafor's crude value or Hedges' estimate (Sidik & Jonkman 2007). */
  sjStart: MetaSjStart;
  /** The column of study labels (text columns show their text). */
  label: string;
  bias: boolean;
  /** Egger's test as metafor's meta-regression ('rma') or Egger et al.'s (1997) weighted regression ('lm'). */
  eggerModel: MetaEggerModel;
  /** Trim-and-fill's estimator of the number of missing studies (Duval & Tweedie 2000). */
  trimfillEstimator: MetaTrimfillEstimator;
  /** SMD: the variance of g, Hedges' large-sample form ('LS', metafor) or J²·V_d ('LS2', Borenstein et al.). */
  smdVariance?: MetaSmdVariance;
  /** Two-level random effects: metafor's prediction interval or Riley et al.'s (t, k − 2 df). */
  predictionInterval?: MetaPredictionInterval;
  /**
   * One categorical moderator: the subgroups share the model's τ² ('pooled', the meta-regression) or each has its
   * own, the subgroup means then compared by a fixed-effect meta-regression ('separate'; Borenstein et al. 2021,
   * ch. 21).
   */
  subgroupTau2?: MetaSubgroupTau2;
  /**
   * The weights of the pooled estimate: inverse variances ('inverse', metafor's default) or the sample sizes ('n',
   * Zhou, Brizendine & Pritz's 1999 weighted average; measures with sample sizes only).
   */
  weighting?: MetaWeighting;
  /** Counts: metafor's ½ added to the cells of a study with a zero cell ('half') or none (Zhou et al. 1999). */
  zeroCells?: MetaZeroCells;
  influence: boolean;
  confidence: number;
}
export type MetaZeroCells = 'half' | 'none';
export const COUNT_MEASURES: readonly MetaMeasure[] = ['OR', 'RR', 'RD', 'PLO', 'PR'];
export type MetaWeighting = 'inverse' | 'n';
/** Sample-size weights apply: a measure with sample sizes, two levels, τ² pooled, metafor's standard errors. */
export const sampleSizeWeights = (
  i: Pick<MetaInput, 'measure' | 'cluster' | 'seType' | 'subgroupTau2' | 'weighting'>,
) =>
  i.weighting === 'n' &&
  (i.measure === 'PR' || i.measure === 'PLO' || i.measure === 'ZCOR') &&
  !i.cluster &&
  i.seType !== 'full' &&
  i.subgroupTau2 !== 'separate';
export type MetaEggerModel = 'rma' | 'lm';
export type MetaTrimfillEstimator = 'L0' | 'R0' | 'Q0';
export type MetaSmdVariance = 'LS' | 'LS2';
export type MetaPredictionInterval = 'default' | 'riley' | 'simple';
export type MetaSubgroupTau2 = 'pooled' | 'separate';
/** One subgroup: its mean (with the model's τ², or its own), its own Q (fixed-effect weights), τ² and I². */
export interface MetaSubgroup {
  level: string;
  k: number;
  est: number;
  se: number;
  z: number;
  p: number;
  ciLow: number;
  ciHigh: number;
  Q?: number;
  Qdf?: number;
  Qp?: number;
  tau2?: number;
  I2?: number;
}

export interface MetaCoef {
  term: string;
  est: number;
  se: number;
  stat: number;
  df: number | null;
  p: number;
  ciLow: number;
  ciHigh: number;
}
export interface MetaInterval {
  est: number;
  se: number | null;
  ciLow: number;
  ciHigh: number;
  piLow: number;
  piHigh: number;
}
export interface MetaStudy {
  label: string;
  yi: number;
  vi: number;
  ciLow: number;
  ciHigh: number;
  weight: number;
}
export interface MetaRegtest {
  stat: number;
  df: number | null;
  p: number;
  /** The limit estimate (the effect as the standard error goes to zero) and its test. */
  est: number;
  estSe: number;
  estP: number;
  /** The coefficient of the predictor (Egger: of the standard error, the classic "Egger's intercept") and its SE. */
  slope?: number;
  slopeSe?: number;
  ciLow: number;
  ciHigh: number;
}
interface Bounds {
  est: number;
  ciLow: number;
  ciHigh: number;
}
export interface MetaResult {
  measure: MetaMeasure;
  method: MetaMethod;
  knha: boolean;
  tTest?: boolean;
  threeLevel: boolean;
  seType?: MetaSeType;
  heterogeneityCi?: MetaHeterogeneityCi;
  sjStart?: MetaSjStart;
  /** SMD only: which variance of g was used. */
  smdVariance?: MetaSmdVariance;
  predictionInterval?: MetaPredictionInterval;
  /** 'n': the studies weighted by sample size (Zhou et al. 1999). */
  weighting?: MetaWeighting;
  /** 'none': no correction for zero cells. */
  zeroCells?: MetaZeroCells;
  k: number;
  studies: MetaStudy[];
  coefs: MetaCoef[];
  pooled: MetaInterval | null;
  pooledBack: MetaInterval | null;
  Q: number;
  Qdf: number;
  Qp: number;
  QM: number | null;
  QMdf: number[];
  QMp: number | null;
  heterogeneity: {
    tau2?: number;
    tau2se?: number | null;
    I2?: number | number[];
    H2?: number;
    R2?: number | null;
    ci?: { tau2: Bounds | null; tau: Bounds | null; I2: Bounds | null; H2: Bounds | null };
    sigma2?: number[];
    /** Their standard errors (full observed information only). */
    sigma2se?: number[];
    levels?: string[];
    clusters?: number;
  };
  /** Separate τ² per subgroup: no likelihood of one model. */
  fit: { logLik: number; deviance: number; AIC: number; BIC: number; AICc: number } | null;
  /** One categorical moderator in a two-level model: the subgroups (Borenstein et al. 2021, ch. 21). */
  subgroups?: {
    tau2: MetaSubgroupTau2;
    rows: MetaSubgroup[];
    Qwithin: number;
    QwithinDf: number;
    QwithinP: number;
    Qbetween: number;
    QbetweenDf: number;
    QbetweenP: number;
    /** Separate τ²: the subgroup means pooled with fixed-effect weights. */
    overall?: { est: number; se: number; ciLow: number; ciHigh: number } | null;
  };
  bias?: {
    egger: MetaRegtest & { model?: MetaEggerModel };
    rank: { tau: number; p: number };
    trimfill: {
      estimator?: MetaTrimfillEstimator;
      k0: number;
      /** The standard error of k0 (Duval & Tweedie 2000, eq. 4 and 5). */
      k0Se?: number;
      side: string;
      est: number;
      se: number;
      p: number;
      ciLow: number;
      ciHigh: number;
      tau2: number;
      filled: { yi: number; vi: number }[];
    };
    pet: MetaRegtest;
    peese: MetaRegtest;
  };
  influence?: {
    label: string;
    rstudent: number;
    dffits: number;
    cook: number;
    covr: number;
    tau2del: number;
    QEdel: number;
    hat: number;
    weight: number;
    influential: boolean;
    /** DFBETAS of each coefficient (the order of `coefs`). */
    dfbetas?: number[];
  }[];
  leaveOneOut?: {
    label: string;
    est: number;
    se: number;
    p: number;
    ciLow: number;
    ciHigh: number;
    Q: number;
    Qp: number;
    tau2: number;
    I2: number;
  }[];
  warnings: string[];
  engine: REngineInfo;
}

/** The roles a measure needs: its summary data, and for given effect sizes the variance or SE column. */
export function metaRoles(i: Pick<MetaInput, 'measure' | 'varType'>): string[] {
  const roles: string[] = [...META_MEASURES[i.measure].roles];
  if (i.measure === 'GEN') roles.push(i.varType);
  return roles;
}

/** Every data column the analysis reads. */
export function metaColumns(i: MetaInput): string[] {
  const roles = metaRoles(i).map((r) => i.columns[r] ?? '');
  return [...new Set([...roles, ...i.moderators, i.cluster, i.label].filter(Boolean))];
}

/** The label of each row: a text column's categories, a number as written, or nothing. */
function rowLabels(data: Dataset, column: string): string[] | undefined {
  const k = data.names.indexOf(column);
  if (!column || k < 0) return undefined;
  const cats = data.categories?.[column];
  return Array.from(data.cols[k], (v) => {
    if (Number.isNaN(v)) return '';
    if (cats && Number.isInteger(v) && v >= 1 && v <= cats.length) return cats[v - 1];
    return String(v);
  });
}

export function metaRequest(data: Dataset, i: MetaInput) {
  if (data.moments && data.cols.length === 0)
    throw new Error('Meta-analysis needs one row per study; this dataset is a covariance matrix.');
  const roles = metaRoles(i);
  const columns = Object.fromEntries(roles.map((r) => [r, i.columns[r] ?? '']));
  const used = [
    ...new Set([...Object.values(columns), ...i.moderators, i.cluster].filter(Boolean)),
  ];
  const labels = rowLabels(data, i.label);
  return {
    kind: 'meta',
    measure: i.measure,
    columns,
    varType: i.varType,
    method: i.method,
    knha: i.knha,
    tTest: i.tTest,
    transf: measureTransf(i.measure, i.transf),
    moderators: i.moderators,
    categorical: i.categorical.filter((m) => i.moderators.includes(m)),
    ...(i.cluster ? { cluster: i.cluster } : {}),
    ...(i.cluster || i.seType === 'full' ? { seType: i.seType } : {}),
    ...(!i.cluster && i.method !== 'FE' ? { heterogeneityCi: i.heterogeneityCi } : {}),
    ...(!i.cluster && i.method === 'SJ' ? { sjStart: i.sjStart } : {}),
    ...(i.measure === 'SMD' && i.smdVariance === 'LS2' ? { smdVariance: 'LS2' } : {}),
    ...(!i.cluster &&
    i.method !== 'FE' &&
    i.predictionInterval &&
    i.predictionInterval !== 'default'
      ? { predictionInterval: i.predictionInterval }
      : {}),
    ...(i.subgroupTau2 === 'separate' ? { subgroupTau2: 'separate' } : {}),
    ...(sampleSizeWeights(i) ? { weighting: 'n' } : {}),
    ...(i.zeroCells === 'none' && COUNT_MEASURES.includes(i.measure) ? { zeroCells: 'none' } : {}),
    ...(labels ? { labels } : {}),
    bias: i.bias && !sampleSizeWeights(i),
    ...(i.bias && !sampleSizeWeights(i)
      ? { eggerModel: i.eggerModel, trimfillEstimator: i.trimfillEstimator }
      : {}),
    influence: i.influence,
    confidence: i.confidence,
    data: rColumns(data, used),
  };
}

export async function metaR(data: Dataset, input: MetaInput): Promise<MetaResult> {
  const raw = await rCall<Record<string, any>>('ps_meta', metaRequest(data, input), 'metafor');
  const bias = raw.bias
    ? {
        ...raw.bias,
        trimfill: { ...raw.bias.trimfill, filled: rList(raw.bias.trimfill.filled) },
      }
    : undefined;
  return {
    ...raw,
    studies: rList(raw.studies),
    coefs: rList(raw.coefs),
    pooled: raw.pooled ?? null,
    pooledBack: raw.pooledBack ?? null,
    QM: raw.QM ?? null,
    QMdf: rList(raw.QMdf),
    QMp: raw.QMp ?? null,
    heterogeneity: {
      ...raw.heterogeneity,
      ...(raw.heterogeneity.sigma2 !== undefined
        ? {
            sigma2: rList(raw.heterogeneity.sigma2),
            ...(raw.heterogeneity.sigma2se !== undefined
              ? { sigma2se: rList(raw.heterogeneity.sigma2se) }
              : {}),
            I2: rList(raw.heterogeneity.I2),
            levels: rList(raw.heterogeneity.levels),
          }
        : {}),
    },
    ...(bias ? { bias } : {}),
    fit: raw.fit ?? null,
    ...(raw.subgroups ? { subgroups: { ...raw.subgroups, rows: rList(raw.subgroups.rows) } } : {}),
    ...(raw.influence ? { influence: rList(raw.influence) } : {}),
    ...(raw.leaveOneOut ? { leaveOneOut: rList(raw.leaveOneOut) } : {}),
    warnings: rStrings(raw.warnings),
  } as MetaResult;
}

export const metaScriptR = (data: Dataset, input: MetaInput) =>
  rScript('ps_meta', metaRequest(data, input), 'metafor');
