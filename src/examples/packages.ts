// Examples from the R packages' own documentation: the dataset ships with the
// package (loaded in the browser's R at open time) and the model follows the
// package's help page, demo or tutorial. Models the editor cannot represent
// faithfully (PLS higher-order composites, ignored structural models) are left
// out or noted. Every R package the app calculates with has examples here.

import type { MixtureOptions } from '../analyses/mixture';
import { mixtureColumns } from '../analyses/mixtureSyntax';
import type { DsemOptions } from '../analyses/dsem';
import { dsemColumns } from '../analyses/dsemSyntax';
import type { QuadOptions } from '../analyses/quadml';
import { quadColumns } from '../analyses/quadmlSyntax';
import type { EsemRotation, MultigroupSpec } from '../engine/types';
import type { Correlation, ModelState, Settings } from '../model/project';
import {
  DEFAULT_SETTINGS,
  makeCovariancesExplicit,
  newId,
  indicatorsDrawnElsewhere,
  renameFreedParameters,
} from '../model/project';
import type { GrowthInput } from '../rengine/longitudinal';
import type { LmmInput } from '../rengine/mixed';
import type { GmmOptions } from '../analyses/longitudinal';
import type { IrtOptions, LcaOptions } from '../analyses/items';
import type { GlmmOptions } from '../analyses/glmm';
import { glmmColumns } from '../rengine/glmm';
import type { EndoPreset } from '../analyses/endo';
import type { MatchPreset } from '../analyses/match';
import type { DidOptions } from '../analyses/did';
import type { RegressionOptions } from '../analyses/regression';
import type { RsaPreset } from '../analyses/rsa';
import type { EfaPreset } from '../analyses/efa';
import type { DataFileFormat } from '../data/readFile';
import type { EgaOptions, NetworkOptions } from '../analyses/network';
import type { BCorrelationOptions } from '../analyses/bayes';
import type { BsemOptions } from '../rengine/bsem';
import type { AssessmentPreset } from '../analyses/plsAssessment';
import type { NcaPreset } from '../analyses/nca';
import type { QcaPreset } from '../analyses/qca';
import { c, CB, type ExConstruct, f, fan, items, v } from './define';
import { MPLUS_EXAMPLES } from './mplus';
import { BYRNE_EXAMPLES } from './byrne';
import { TABACHNICK_EXAMPLES } from './tabachnick';
import { CARD_EXAMPLES } from './cards';
import { parseLavaanSyntax } from '../model/syntax';
import { namesIn, parseExpr } from '../model/expr';
import { BURGOYNE_DATA, EVANS_MAIHDA_DATA, RELIGION_DATA, type RemoteData } from './remote/source';

export type ExamplePackage =
  | 'lavaan'
  | 'did'
  | 'fixest'
  | 'stats'
  | 'datasets'
  | 'carData'
  | 'faraway'
  | 'MASS'
  | 'nnet'
  | 'psych'
  | 'semfindr'
  | 'rsem'
  | 'mice'
  | 'lavaan.mi'
  | 'WeightIt'
  | 'MIIVsem'
  | 'modsem'
  | 'manymome'
  | 'cSEM'
  | 'seminr'
  | 'ltm'
  | 'poLCA'
  | 'lme4'
  | 'nlme'
  | 'lcmm'
  | 'plspm'
  | 'ivreg'
  | 'REndo'
  | 'sampleSelection'
  | 'MatchIt'
  | 'RSA'
  | 'NCA'
  | 'genpathmox'
  | 'haven'
  | 'readxl'
  | 'bootnet'
  | 'EGAnet'
  | 'BayesFactor'
  | 'blavaan'
  | 'INLAvaan'
  | 'mirt'
  | 'GLMMadaptive'
  | 'glca'
  | 'rstan'
  | 'dynamic'
  | 'QCA'
  | 'nonnest2'
  | 'strucchange'
  | 'psychotools'
  | 'misty'
  | 'SEMsens'
  | 'mediation'
  | 'lslx'
  | 'semPower'
  | 'pwr'
  | 'ppcor'
  | 'survival'
  | 'metaSEM'
  | 'semtree'
  | 'sirt'
  | 'mnlfa'
  | 'pscl'
  | 'plssem'
  | 'restriktor'
  | 'bain'
  | 'piecewiseSEM'
  | 'ape'
  | 'glmmTMB'
  | 'mgcv'
  | 'Bayesrel'
  | 'nortest'
  | 'effectsize'
  | 'TOSTER'
  | 'metafor'
  | 'metadat'
  | 'pROC'
  | 'irr'
  | 'irrCAC'
  | 'emmeans'
  | 'WRS2'
  | 'coin'
  | 'survey';
export const EXAMPLE_PACKAGES: ExamplePackage[] = [
  'lavaan',
  'did',
  'fixest',
  'stats',
  'datasets',
  'carData',
  'faraway',
  'MASS',
  'nnet',
  'psych',
  'semfindr',
  'rsem',
  'mice',
  'lavaan.mi',
  'WeightIt',
  'MIIVsem',
  'modsem',
  'manymome',
  'cSEM',
  'seminr',
  'plspm',
  'ltm',
  'poLCA',
  'lme4',
  'nlme',
  'lcmm',
  'ivreg',
  'REndo',
  'sampleSelection',
  'MatchIt',
  'RSA',
  'NCA',
  'genpathmox',
  'haven',
  'readxl',
  'bootnet',
  'EGAnet',
  'BayesFactor',
  'blavaan',
  'INLAvaan',
  'mirt',
  'GLMMadaptive',
  'glca',
  'rstan',
  'dynamic',
  'QCA',
  'nonnest2',
  'strucchange',
  'misty',
  'SEMsens',
  'mediation',
  'lslx',
  'semPower',
  'pwr',
  'ppcor',
  'survival',
  'metaSEM',
  'semtree',
  'sirt',
  'mnlfa',
  'pscl',
  'plssem',
  'restriktor',
  'bain',
  'piecewiseSEM',
  'ape',
  'glmmTMB',
  'mgcv',
  'Bayesrel',
  'nortest',
  'effectsize',
  'TOSTER',
  'metafor',
  'pROC',
  'irr',
  'irrCAC',
  'emmeans',
  'WRS2',
  'coin',
  'survey',
];

/** Analyses that open as a card on the Analyses tab, preset with the example's columns. */
export type ExamplePanel =
  | {
      kind: 'growth';
      measures: string[];
      times: number[];
      shape: GrowthInput['shape'];
      covariates: string[];
      timeVarying?: string[];
      distal?: string[];
      syntax?: string;
      group?: string;
    }
  | ({ kind: 'irt' } & IrtOptions)
  | ({ kind: 'glmm' } & GlmmOptions)
  | ({ kind: 'lca' } & LcaOptions)
  | ({ kind: 'mixture' } & MixtureOptions)
  | ({ kind: 'dsem' } & DsemOptions)
  | ({ kind: 'quadml' } & QuadOptions)
  | ({ kind: 'lmm' } & LmmInput)
  | ({ kind: 'gmm' } & GmmOptions)
  | ({ kind: 'endo' } & EndoPreset)
  | ({ kind: 'match' } & MatchPreset)
  | ({ kind: 'rsa' } & RsaPreset)
  | ({ kind: 'nca' } & NcaPreset)
  | ({ kind: 'qca' } & QcaPreset)
  | ({ kind: 'efa' } & EfaPreset)
  | ({ kind: 'did' } & DidOptions)
  | ({ kind: 'regression' } & Omit<RegressionOptions, 'plot'> & { plot?: string })
  | { kind: 'screen'; vars: string[] }
  | ({ kind: 'network' } & Partial<NetworkOptions>)
  | ({ kind: 'ega' } & Partial<EgaOptions>)
  | ({ kind: 'bcorrelation' } & BCorrelationOptions)
  | ({ kind: 'bsem' } & BsemOptions)
  | ({ kind: CardPanelKind } & Record<string, unknown>)
  /** The card's options as an object of their own, for a card with an option of the same name as `kind` (the chart type). */
  | { kind: CardPanelKind; options: Record<string, unknown> };

/** The options an example's panel gives its card: `options` when given, otherwise the panel's fields but `kind`. */
export function panelPreset(p: ExamplePanel): Record<string, unknown> {
  if ('options' in p && p.options && typeof p.options === 'object' && !Array.isArray(p.options))
    return p.options as Record<string, unknown>;
  const { kind: _k, ...rest } = p as { kind: string } & Record<string, unknown>;
  return rest;
}

/**
 * Further cards an example can open, with their options as the card stores them (analyses/presets.test.ts checks
 * the card takes them unchanged). Cards about the model (Bollen–Stine, PLSpredict, …) open beside the example's diagram.
 */
export type CardPanelKind =
  | 'explore'
  | 'ttest'
  | 'anova'
  | 'rmanova'
  | 'manova'
  | 'discrim'
  | 'cancorr'
  | 'loglinear'
  | 'arima'
  | 'correlation'
  | 'contingency'
  | 'freqtest'
  | 'reliability'
  | 'bttest'
  | 'banova'
  | 'brmanova'
  | 'bregression'
  | 'bcontingency'
  | 'bbinomial'
  | 'chart'
  | 'methodcompare'
  | 'parcelallocation'
  | 'bollenstine'
  | 'cbcompare'
  | 'cbsam'
  | 'cbcomposites'
  | 'cbiv'
  | 'scoreweights'
  | 'plspredict'
  | 'compare'
  | 'cta'
  | 'minsample'
  | 'pos'
  | 'mc'
  | 'riclpm'
  | 'customml'
  | 'bmvreg'
  | 'efa2l'
  | 'missingdata'
  | 'dynamicfit'
  | 'cmb'
  | 'cvi'
  | 'methodvariance'
  | 'mtmm'
  | 'muml'
  | 'cmvbias'
  | 'rmseasmalldf'
  | 'classenum'
  | 'cbmodels'
  | 'scoretest'
  | 'lcs'
  | 'semsens'
  | 'medsens'
  | 'regsem'
  | 'sempower'
  | 'pwr'
  | 'pcor'
  | 'km'
  | 'metasem'
  | 'semtree'
  | 'alignment'
  | 'mnlfa'
  | 'mnlfacont'
  | 'lsem'
  | 'dmacs'
  | 'guidedinvariance'
  | 'dominance'
  | 'maihda'
  | 'twin'
  | 'dsep'
  | 'tvem'
  | 'dpm'
  | 'plsmultilevel'
  | 'hypotheses'
  | 'apim'
  | 'psem'
  | 'meta'
  | 'roc'
  | 'ncadiff'
  | 'ncapower';

/** A message an example is expected to raise (see PackageExample.expectedMessages). */
export interface ExpectedMessage {
  pattern: string;
  why: string;
  level?: 'warning' | 'note';
}

export interface PackageExample {
  id: string;
  package: ExamplePackage;
  title: string;
  /** Where the model comes from (help page, demo, publication). */
  source: string;
  /** The original documentation (R help pages, demos, tutorials, publications). */
  links: { label: string; url: string }[];
  description: string;
  /**
   * What this example shows: what to look at, the expected outcome and how to read it, in one to three plain sentences
   * (numbers where the source gives them; a poor fit or a failed test stated as such). Shown in the app's Example
   * banner while the example is open and unchanged, and on the home-screen card. Every example has one (packages.test.ts).
   */
  shows?: string;
  /**
   * Warnings and notes R is expected to raise while this example runs as documented, each with the reason: the test
   * suite allows exactly these (examples/expectedMessages.ts), and the Messages panel marks them as expected in this
   * example instead of as problems. `pattern` is a regular expression source matched against the message text;
   * `level` restricts it to warnings or to notes (either when absent).
   */
  expectedMessages?: ExpectedMessage[];
  /** The dataset in the package; `file`: shipped with the app instead (packages that cannot run in the browser's R). */
  /** file: a CSV shipped with the app; packageFile: an SPSS, Stata or Excel file shipped in the R package, read by R. */
  /** remote: data PLS Studio may not distribute, downloaded from their source each time the example is opened (examples/remote). */
  data: {
    package: ExamplePackage;
    name: string;
    na?: number[];
    file?: string;
    packageFile?: { path: string; format: DataFileFormat; sheet?: string };
    remote?: RemoteData;
  };
  constructs: ExConstruct[];
  paths: [string, string][];
  /**
   * CB-SEM: the model as lavaan syntax, read by the app's syntax import (model/syntax.ts) instead of `constructs` and
   * `paths` (leave those empty). The import must keep every line (the tests require no warnings); the fields below
   * (groups, ordered indicators, levels, ESEM blocks, information, the constant) apply on top, by construct name.
   */
  syntax?: string;
  /** CB-SEM new parameters (Mplus MODEL CONSTRAINT NEW), each determined by an == constraint in the syntax. */
  newParameters?: { name: string; start?: number }[];
  correlations?: [string, string, Correlation['kind']][];
  /** [predictor, moderator, outcome, method?]: the method is seminr's interaction_term(method = …); absent = two_stage. */
  moderations?: (
    | [string, string, string]
    | [string, string, string, 'orthogonal' | 'product_indicator']
  )[];
  /** PLS-SEM: Gaussian copula terms, [predictor, outcome]. */
  copulas?: [string, string][];
  /** CB-SEM: multiple groups; `free` names constructs by name (mapped to ids when the model is built). */
  multigroup?: MultigroupSpec;
  /** Indicators treated as ordered categorical: WLSMV in CB-SEM, OrdPLS/OrdPLSc (cSEM) in PLS-SEM. */
  ordered?: string[];
  /** CB-SEM: standard errors from the observed information (Mplus's ML default). */
  information?: 'observed';
  /** Wishart likelihood (LISREL/EQS: the fit function uses N − 1). */
  likelihood?: 'wishart';
  /** CB-SEM, ML: also LISREL 8's indices from the normal-theory WLS χ² (C2). */
  lisrelC2?: true;
  /** CB-SEM, ULS: LISREL's weighting of the covariances (each twice). */
  ulsWeights?: 'lisrel';
  /** CB-SEM, WLSMV: Mplus 5's mean- and variance-adjusted test with estimated df. */
  wlsmvTest?: 'meanVariance';
  /** CB-SEM, WLSMV: Mplus's test statistic (lavaan mimic = "Mplus"), where the example compares Mplus's χ². */
  mimic?: 'Mplus';
  /** CB-SEM, ordinal indicators: the theta parameterisation (Mplus PARAMETERIZATION = THETA). */
  parameterization?: 'theta';
  /** CB-SEM: (residual) variances kept non-negative (lavaan's bounds = "pos.var"; Mplus: MODEL CONSTRAINT v > 0). */
  positiveVariances?: boolean;
  /** CB-SEM: the CFI/TLI baseline of uncorrelated variables (the source's syntax writes the exogenous covariances out). */
  baseline?: 'independence';
  multilevel?: ModelState['multilevel'];
  /** CB-SEM: the columns of a complex survey design (strata, sampling clusters, sampling weights). */
  design?: { strata?: string; cluster?: string; weights?: string };
  /** CB-SEM: exploratory SEM blocks of construct names. */
  esem?: {
    blocks: string[][];
    rotation: EsemRotation;
    epsilon?: number;
    orthogonal?: boolean;
    invariant?: boolean;
  };
  /** Columns computed from the loaded data before anything else (as a help page recodes its data), and category labels for coded columns. */
  computed?: { name: string; expr: string }[];
  labels?: Record<string, string[]>;
  /** CB-SEM: the constant (triangle) on the canvas: meanstructure = TRUE, every indicator intercept free. */
  constant?: boolean;
  /** CB-SEM: arrows from the constant: latent means (or an observed variable's intercept), free, fixed or labelled. Implies `constant`. */
  means?: { construct: string; fixed?: number; label?: string }[];
  /** Conditional process analysis: the PROCESS model number the diagram is recognised as. */
  processModel?: number;
  /** Adds this analysis card instead of a diagram (constructs and paths are empty). */
  panel?: ExamplePanel;
  /** Further cards opened after `panel`, in order (an example whose model is several analyses, e.g. a path model whose likelihood factorises into regressions). */
  morePanels?: ExamplePanel[];
  /** Adds a segmentation card for the example's diagram: REBUS (numbers of classes) or PATHMOX (segmentation variables; ordered ones with their categories in order). */
  segmentation?: {
    method?: 'rebus' | 'pathmox' | 'fimix' | 'pos';
    from?: number;
    to?: number;
    segments?: { column: string; order?: string[] }[];
  };
  /** Adds the PLS-SEM assessment card for the example's diagram (which one, and the grouping column or omission distance). */
  assessment?: AssessmentPreset;
  /** Adds a Data screening card on the example's indicators, or (influence) an Influential cases card. */
  screening?: {
    tab: 'univariate' | 'normality' | 'outliers' | 'influence';
    approach?: 'exact' | 'approximate';
  };
  settings: Partial<Settings>;
  /** Further topics the home screen shows (most are derived from the definition: examples/tags.ts). */
  tags?: string[];
}

const BOLLEN = {
  constructs: [f('ind60', items('x', 3)), f('dem60', items('y', 4)), f('dem65', items('y', 4, 5))],
  paths: [
    ['ind60', 'dem60'],
    ['ind60', 'dem65'],
    ['dem60', 'dem65'],
  ] as [string, string][],
  correlations: [
    ['y1', 'y5', 'indicator'],
    ['y2', 'y4', 'indicator'],
    ['y2', 'y6', 'indicator'],
    ['y3', 'y7', 'indicator'],
    ['y4', 'y8', 'indicator'],
    ['y6', 'y8', 'indicator'],
  ] as [string, string, 'indicator'][],
};
/** semtree's linear latent growth curve of the lgcm data (its documentation's model), as lavaan syntax. */
const LGCM_SYNTAX =
  'i =~ 1*o1 + 1*o2 + 1*o3 + 1*o4 + 1*o5\ns =~ 0*o1 + 1*o2 + 2*o3 + 3*o4 + 4*o5\ni ~ 1\ns ~ 1\no2 ~ 0*1\no3 ~ 0*1\no4 ~ 0*1\no5 ~ 0*1\no1 ~~ e*o1\no2 ~~ e*o2\no3 ~~ e*o3\no4 ~~ e*o4\no5 ~~ e*o5\ni ~~ s';
const HS = [
  f('visual', items('x', 3)),
  f('textual', items('x', 3, 4)),
  f('speed', items('x', 3, 7)),
];
const MOBI = [
  c('Image', items('IMAG', 5), 'A'),
  c('Expectation', items('CUEX', 3), 'A'),
  c('Quality', items('PERQ', 7), 'A'),
  c('Value', items('PERV', 2), 'A'),
  c('Satisfaction', items('CUSA', 3), 'A'),
  c('Complaints', ['CUSCO'], 'A'),
  c('Loyalty', items('CUSL', 3), 'A'),
];
const CPA: Partial<Settings> = {
  method: 'process',
  missing: 'casewise',
  probe: 'percentiles',
  hc: 'none',
};
const PLS = (
  plsPackage: 'cSEM' | 'seminr',
  consistent: boolean,
  scheme: Settings['scheme'] = 'path',
): Partial<Settings> => ({ method: 'pls', plsPackage, consistent, scheme, missing: 'mean' });
/**
 * A cSEM help-page example: csem()'s defaults are consistent PLS, the path
 * scheme, .tolerance = 1e-05, .iter_max = 100 and .R = 499 resamples; the
 * Henseler (2021) examples set the factorial scheme and 1e-06.
 */
const CSEM = (
  consistent = true,
  scheme: Settings['scheme'] = 'path',
  stopExp = 5,
): Partial<Settings> => ({
  ...PLS('cSEM', consistent, scheme),
  stopExp,
  maxIter: 100,
  bootSamples: 499,
});
/** A seminr example: estimate_pls()'s defaults match the app's (path weighting, mean replacement, 300 iterations, 1e-07); bootstrap_model() resamples as the demo does. */
const SEMINR = (nboot: number, more: Partial<Settings> = {}): Partial<Settings> => ({
  ...PLS('seminr', false),
  bootSamples: nboot,
  ...more,
});

export const PACKAGE_EXAMPLES: PackageExample[] = [
  {
    id: 'lavaan-hs',
    package: 'lavaan',
    title: 'Holzinger & Swineford: three-factor CFA',
    source: 'lavaan, ?cfa',
    links: [
      { label: '?cfa', url: 'https://rdrr.io/cran/lavaan/man/cfa.html' },
      { label: 'lavaan tutorial: CFA', url: 'https://lavaan.ugent.be/tutorial/cfa.html' },
      {
        label: '?HolzingerSwineford1939',
        url: 'https://rdrr.io/cran/lavaan/man/HolzingerSwineford1939.html',
      },
    ],
    description:
      'Mental ability tests of 301 seventh- and eighth-grade children: visual, textual and speed factors, three tests each. The standard CFA example.',
    shows:
      'The fit the lavaan tutorial prints: χ² = 85.306 on 24 df, a clear rejection, so the three-factor structure is only approximate. Under Loadings, every test loads on its factor; x9 is the weakest, which the ESEM example takes up.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-means',
    package: 'lavaan',
    title: 'Holzinger & Swineford with a mean structure',
    source: 'lavaan tutorial: mean structures; ?lavTestLRT',
    links: [
      {
        label: 'lavaan tutorial: mean structures',
        url: 'https://lavaan.ugent.be/tutorial/means.html',
      },
      { label: '?lavTestLRT', url: 'https://rdrr.io/cran/lavaan/man/lavTestLRT.html' },
      {
        label: '?HolzingerSwineford1939',
        url: 'https://rdrr.io/cran/lavaan/man/HolzingerSwineford1939.html',
      },
    ],
    description:
      'The three-factor CFA fitted with meanstructure = TRUE: the constant (triangle) on the canvas frees the intercept of every test; the latent means stay at zero, so the fit is unchanged (χ² = 85.306, df = 24). Draw an arrow from the constant to a factor to estimate its mean instead.',
    shows:
      'The fit does not move: χ² = 85.306 on 24 df, as without means, because the nine free intercepts use up exactly the nine observed means. Under Estimates, read the intercepts as each test’s mean level (x1 4.936 to x9 5.374); the latent means stay fixed at zero.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    constant: true,
    settings: CB('ML'),
  },
  {
    id: 'lavaan-poldem',
    package: 'lavaan',
    title: 'Industrialisation and political democracy',
    source: 'lavaan, ?sem (Bollen 1989)',
    links: [
      { label: '?sem', url: 'https://rdrr.io/cran/lavaan/man/sem.html' },
      { label: 'lavaan tutorial: SEM', url: 'https://lavaan.ugent.be/tutorial/sem.html' },
      {
        label: '?PoliticalDemocracy',
        url: 'https://rdrr.io/cran/lavaan/man/PoliticalDemocracy.html',
      },
    ],
    description:
      'Bollen’s SEM with six correlated measurement errors and, as on lavaan’s help page, the loadings of democracy held equal across 1960 and 1965 (labels a, b, c; χ²(38) = 40.18). Right-click a loading to change its label.',
    shows:
      'χ² = 40.18 on 38 df, close to its degrees of freedom, so the model is not rejected. Under Loadings, the democracy loadings labelled a, b and c are identical in 1960 and 1965: that is the equality constraint at work.',
    data: { package: 'lavaan', name: 'PoliticalDemocracy' },
    ...BOLLEN,
    constructs: [
      BOLLEN.constructs[0],
      f('dem60', items('y', 4), { y2: 'a', y3: 'b', y4: 'c' }),
      f('dem65', items('y', 4, 5), { y6: 'a', y7: 'b', y8: 'c' }),
    ],
    settings: CB('ML'),
  },
  {
    id: 'lavaan-poldem-sam',
    package: 'lavaan',
    title: 'Structural after measurement and factor-score regression (Bollen’s democracy model)',
    source:
      'lavaan, ?sam; Rosseel & Loh (2024); Skrondal & Laake (2001); Bogaert, Loh & Rosseel (2026); the model of ?sem (Bollen 1989)',
    links: [
      { label: '?sam', url: 'https://rdrr.io/cran/lavaan/man/sam.html' },
      { label: 'Rosseel & Loh (2024)', url: 'https://doi.org/10.1037/met0000503' },
      { label: 'Skrondal & Laake (2001)', url: 'https://doi.org/10.1007/BF02296196' },
      {
        label: 'Bogaert, Loh & Rosseel (2026), Educational and Psychological Measurement 86(4)',
        url: 'https://doi.org/10.1177/00131644251399588',
      },
      {
        label: 'Quantitude S6E07: Structural after measurement',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'The model of the democracy example (industrialisation 1960 → democracy 1960 and 1965, democracy 1960 → 1965, correlated measurement errors, democracy loadings equal over time), its three paths estimated seven ways: the full SEM; structural after measurement, local and global (lavaan’s sam: the measurement blocks first, then the paths); regressions on factor scores of the measurement model alone, with regression scores, Bartlett scores, or Skrondal & Laake’s pairing (regression scores for the predictors, Bartlett for the outcome); and consistent factor score regression on correlation-preserving scores (lavaan’s sam.method = "cfsr"; Bogaert, Loh & Rosseel 2026). Opens its card on the Analyses tab.',
    shows:
      'SAM stays close to the full SEM (democracy 1960 → 1965: 0.865 full, 0.847 local, 0.871 global). Regressions on scores do not: 0.882 with regression scores, 0.762 with Bartlett scores, and 0.979 with Skrondal & Laake’s pairing, which needs uncorrelated measurement errors, while the 1960 and 1965 items share some. Their standard errors are too small: they treat the scores as data. Consistent factor score regression, on scores that keep the factors’ correlations, comes back to SAM: 0.853 (SE 0.078).',
    data: { package: 'lavaan', name: 'PoliticalDemocracy' },
    ...BOLLEN,
    constructs: [
      BOLLEN.constructs[0],
      f('dem60', items('y', 4), { y2: 'a', y3: 'b', y4: 'c' }),
      f('dem65', items('y', 4, 5), { y6: 'a', y7: 'b', y8: 'c' }),
    ],
    panel: { kind: 'cbsam' },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-poldem-iv',
    package: 'lavaan',
    title:
      'Equation by equation: model-implied instruments and James-Stein next to ML (Bollen’s democracy model)',
    source:
      'lavaan’s IV and James-Stein estimators (?estimator_iv, ?estimator_js); Bollen (1996); Burghgraeve, De Neve & Rosseel (2021); the model of ?sem without its equality constraints (Bollen 1989)',
    links: [
      { label: '?estimator_iv', url: 'https://rdrr.io/cran/lavaan/man/estimator_iv.html' },
      { label: '?estimator_js', url: 'https://rdrr.io/cran/lavaan/man/estimator_js.html' },
      { label: 'Bollen (1996), Psychometrika 61(1)', url: 'https://doi.org/10.1007/BF02296961' },
      {
        label: 'Burghgraeve, De Neve & Rosseel (2021), Psychometrika 86(1)',
        url: 'https://doi.org/10.1007/s11336-021-09749-2',
      },
    ],
    description:
      'The democracy model (industrialisation 1960 → democracy 1960 and 1965, democracy 1960 → 1965, six correlated measurement errors), estimated equation by equation, without iteration, by lavaan’s own estimators: with every factor replaced by its scaling indicator and the model-implied instruments (Bollen 1996), by two-stage least squares, LIML and Fuller’s modified LIML; and by the James-Stein estimators, which replace each factor by its conditional expectation given its scaling indicator (JS) or a weighted aggregate of its indicators (JSA). Next to ML. Checked against the same fits in desktop lavaan, and the 2SLS estimates against MIIVsem. Opens its card on the Analyses tab.',
    shows:
      'The three IV estimators agree closely (democracy 1960 → 1965: 0.724, 0.726, 0.724); ML gives 0.837, JS 0.655 and JSA 0.697. On industrialisation → democracy 1965 they part ways: 1.123 by 2SLS, 1.253 by JS, 1.033 by JSA, 0.572 by ML, whose estimate leans on the rest of the model. No equation’s Sargan test rejects its instruments.',
    data: { package: 'lavaan', name: 'PoliticalDemocracy' },
    ...BOLLEN,
    panel: { kind: 'cbiv' },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-groups',
    package: 'lavaan',
    title: 'Measurement invariance across two schools',
    source: 'lavaan tutorial: multiple groups',
    links: [
      {
        label: 'lavaan tutorial: multiple groups',
        url: 'https://lavaan.ugent.be/tutorial/groups.html',
      },
      {
        label: '?HolzingerSwineford1939',
        url: 'https://rdrr.io/cran/lavaan/man/HolzingerSwineford1939.html',
      },
    ],
    description:
      'The three-factor CFA in the Grant-White (1) and Pasteur (2) schools with equal loadings and intercepts (scalar invariance, χ²(60) = 164.10). Compare the invariance levels under Groups.',
    shows:
      'The scalar model gives χ² = 164.10 on 60 df, a clear rejection by the χ² test. Under Groups, compare it with the weaker invariance levels to see how much fit each set of equal loadings and intercepts costs.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    multigroup: { column: 'school', invariance: 'scalar', free: [] },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-esem',
    package: 'lavaan',
    title: 'Exploratory SEM: three rotated factors',
    source: 'lavaan tutorial: EFA (efa blocks)',
    links: [
      { label: 'lavaan tutorial: EFA', url: 'https://lavaan.ugent.be/tutorial/efa.html' },
      { label: '?efa', url: 'https://rdrr.io/cran/lavaan/man/efa.html' },
    ],
    description:
      'The Holzinger & Swineford factors in one efa block: every test loads on all three factors, geomin-rotated. Cross-loadings show where the CFA’s simple structure is too strict (x9 on visual).',
    shows:
      'Letting every test load on every factor drops χ² from 85.3 (the CFA, 24 df) to 22.9 on 12 df. In the rotated loadings, x9 loads on visual as well as speed: the cross-loading the CFA forbids.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    esem: { blocks: [['visual', 'textual', 'speed']], rotation: 'geomin' },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-twolevel-cfa-configural',
    package: 'lavaan',
    title: 'Multilevel CFA (1): loadings free at each level',
    source:
      'lavaan, ?Demo.twolevel; Stapleton, Yang & Hancock (2016) and Jak (2019) on what between-level factors mean',
    links: [
      { label: '?Demo.twolevel', url: 'https://rdrr.io/cran/lavaan/man/Demo.twolevel.html' },
      {
        label: 'Stapleton, Yang & Hancock (2016)',
        url: 'https://doi.org/10.3102/1076998616646200',
      },
      { label: 'Jak (2019)', url: 'https://doi.org/10.1080/10705511.2018.1534205' },
      {
        label: 'Quantitude S5E21: Multilevel factor analysis',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'lavaan’s simulated Demo.twolevel (2,500 people in 200 clusters): two factors of three items each, y1–y3 and y4–y6, within clusters (fw1, fw2) and between them (fb1, fb2, the clusters’ random intercepts of the items), ML. Here the loadings are estimated separately within and between clusters: a between factor may then mean something else than the within factor of the same items (a configural construct). Results: switch Within / Between in the results header.',
    shows:
      'χ² = 12.629 on 16 df: two factors at each level fit. The loadings differ between the levels, most for y6 (0.50 within, 0.77 between), so fb2 is not simply the cluster-level part of fw2 and its variance cannot be compared with fw2’s. The next example tests equal loadings.',
    data: { package: 'lavaan', name: 'Demo.twolevel' },
    tags: ['Clustered data'],
    constructs: [],
    paths: [],
    syntax: [
      'level: 1',
      '  fw1 =~ y1 + y2 + y3',
      '  fw2 =~ y4 + y5 + y6',
      'level: 2',
      '  fb1 =~ y1 + y2 + y3',
      '  fb2 =~ y4 + y5 + y6',
    ].join('\n'),
    multilevel: { column: 'cluster', between: 'model' },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-twolevel-cfa-invariant',
    package: 'lavaan',
    title: 'Multilevel CFA (2): the same loadings within and between clusters',
    source:
      'lavaan, ?Demo.twolevel; Stapleton, Yang & Hancock (2016) and Jak (2019) on what between-level factors mean',
    links: [
      { label: '?Demo.twolevel', url: 'https://rdrr.io/cran/lavaan/man/Demo.twolevel.html' },
      {
        label: 'Stapleton, Yang & Hancock (2016)',
        url: 'https://doi.org/10.3102/1076998616646200',
      },
      { label: 'Jak (2019)', url: 'https://doi.org/10.1080/10705511.2018.1534205' },
      {
        label: 'Quantitude S5E21: Multilevel factor analysis',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'lavaan’s simulated Demo.twolevel (2,500 people in 200 clusters): two factors of three items each, y1–y3 and y4–y6, within clusters (fw1, fw2) and between them (fb1, fb2, the clusters’ random intercepts of the items), ML. Here every loading is held equal across the levels (labels a2 … a6 at both levels): cross-level invariance, under which a between factor is the cluster-level part of the same construct, and its share of the factor’s variance is an ICC of the factor (Jak 2019). Results: switch Within / Between in the results header.',
    shows:
      'χ² = 26.194 on 20 df, 13.57 more than the configural model on 4 df (p = .009): equal loadings across the levels are rejected. The next example frees the loading of y6 only.',
    data: { package: 'lavaan', name: 'Demo.twolevel' },
    tags: ['Clustered data'],
    constructs: [],
    paths: [],
    syntax: [
      'level: 1',
      '  fw1 =~ y1 + a2*y2 + a3*y3',
      '  fw2 =~ y4 + a5*y5 + a6*y6',
      'level: 2',
      '  fb1 =~ y1 + a2*y2 + a3*y3',
      '  fb2 =~ y4 + a5*y5 + a6*y6',
    ].join('\n'),
    multilevel: { column: 'cluster', between: 'model' },
    settings: CB('ML'),
    expectedMessages: [
      {
        pattern: 'level-specific fit measures are not available',
        level: 'warning',
        why: 'The loadings are held equal across the within and between levels, so lavaan cannot split the fit into a part for each level; the overall fit is unaffected.',
      },
    ],
  },
  {
    id: 'lavaan-twolevel-cfa-partial',
    package: 'lavaan',
    title: 'Multilevel CFA (3): partial cross-level invariance (y6 free)',
    source:
      'lavaan, ?Demo.twolevel; Stapleton, Yang & Hancock (2016) and Jak (2019) on what between-level factors mean',
    links: [
      { label: '?Demo.twolevel', url: 'https://rdrr.io/cran/lavaan/man/Demo.twolevel.html' },
      {
        label: 'Stapleton, Yang & Hancock (2016)',
        url: 'https://doi.org/10.3102/1076998616646200',
      },
      { label: 'Jak (2019)', url: 'https://doi.org/10.1080/10705511.2018.1534205' },
      {
        label: 'Quantitude S5E21: Multilevel factor analysis',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'lavaan’s simulated Demo.twolevel (2,500 people in 200 clusters): two factors of three items each, y1–y3 and y4–y6, within clusters (fw1, fw2) and between them (fb1, fb2, the clusters’ random intercepts of the items), ML. Here the loadings are equal across the levels except y6’s, which loads less within clusters than between them. With equal loadings for the other items, the factors’ variances at the two levels are on one scale: the factor ICC is the between variance over the total. Results: switch Within / Between in the results header.',
    shows:
      'χ² = 16.919 on 19 df, only 4.29 more than the configural model on 3 df (p = .23): partial invariance holds. The first factor varies between clusters with 0.828 and within with 1.103, an ICC of .43; the second with 1.012 and 0.263, an ICC of .79: it is mostly a property of the clusters.',
    data: { package: 'lavaan', name: 'Demo.twolevel' },
    tags: ['Clustered data'],
    constructs: [],
    paths: [],
    syntax: [
      'level: 1',
      '  fw1 =~ y1 + a2*y2 + a3*y3',
      '  fw2 =~ y4 + a5*y5 + y6',
      'level: 2',
      '  fb1 =~ y1 + a2*y2 + a3*y3',
      '  fb2 =~ y4 + a5*y5 + y6',
    ].join('\n'),
    multilevel: { column: 'cluster', between: 'model' },
    settings: CB('ML'),
    expectedMessages: [
      {
        pattern: 'level-specific fit measures are not available',
        level: 'warning',
        why: 'The loadings other than y6’s are held equal across the within and between levels, so lavaan cannot split the fit into a part for each level; the overall fit is unaffected.',
      },
    ],
  },
  {
    id: 'lavaan-hs-scale-x1',
    package: 'lavaan',
    title: 'Scaling a latent variable (1): x1 as the marker',
    source:
      'lavaan, ?HolzingerSwineford1939; Gonzalez & Griffin (2001) on the scale of a latent variable',
    links: [
      { label: 'Gonzalez & Griffin (2001)', url: 'https://doi.org/10.1037/1082-989X.6.3.258' },
      { label: 'Little, Slegers & Card (2006)', url: 'https://doi.org/10.1207/s15328007sem1301_3' },
      {
        label: 'Quantitude S8E07: Latent variable scaling',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'Two Holzinger & Swineford factors, textual regressed on visual (N = 301, ML). A latent variable has no scale of its own: one of three examples that set it differently and fit the same model. Here the first indicator of each factor is the marker (loading fixed at 1), lavaan’s default.',
    shows:
      'χ² = 24.361 on 8 df and the standardised effect of visual on textual, 0.461, are the same in all three. The unstandardised effect is 0.503 with z = 5.24 here; with x2 as the marker it is 0.900 with z = 4.74, with effects coding 0.674 with z = 6.16. The Wald z test depends on the scaling, the likelihood-ratio test of fixing the effect at 0 does not (Δχ² = 35.58 on 1 df, whichever the scaling).',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    tags: ['Scaling'],
    constructs: [],
    paths: [],
    syntax: ['visual =~ x1 + x2 + x3', 'textual =~ x4 + x5 + x6', 'textual ~ visual'].join('\n'),
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-scale-x2',
    package: 'lavaan',
    title: 'Scaling a latent variable (2): x2 as the marker',
    source:
      'lavaan, ?HolzingerSwineford1939; Gonzalez & Griffin (2001) on the scale of a latent variable',
    links: [
      { label: 'Gonzalez & Griffin (2001)', url: 'https://doi.org/10.1037/1082-989X.6.3.258' },
      { label: 'Little, Slegers & Card (2006)', url: 'https://doi.org/10.1207/s15328007sem1301_3' },
      {
        label: 'Quantitude S8E07: Latent variable scaling',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'Two Holzinger & Swineford factors, textual regressed on visual (N = 301, ML). A latent variable has no scale of its own: one of three examples that set it differently and fit the same model. Here x2 is the marker of visual: written first, its loading is fixed at 1.',
    shows:
      'The same χ² (24.361 on 8 df) and standardised effect (0.461) as with x1 as the marker, but the unstandardised effect of visual on textual is 0.900, and its z falls from 5.24 to 4.74: x2 is the least reliable test of visual, so the scale it lends the factor is the noisiest (Gonzalez & Griffin 2001).',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    tags: ['Scaling'],
    constructs: [],
    paths: [],
    syntax: ['visual =~ x2 + x1 + x3', 'textual =~ x4 + x5 + x6', 'textual ~ visual'].join('\n'),
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-scale-effects',
    package: 'lavaan',
    title: 'Scaling a latent variable (3): effects coding',
    source:
      'lavaan, ?HolzingerSwineford1939; Gonzalez & Griffin (2001) on the scale of a latent variable',
    links: [
      { label: 'Gonzalez & Griffin (2001)', url: 'https://doi.org/10.1037/1082-989X.6.3.258' },
      { label: 'Little, Slegers & Card (2006)', url: 'https://doi.org/10.1207/s15328007sem1301_3' },
      {
        label: 'Quantitude S8E07: Latent variable scaling',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'Two Holzinger & Swineford factors, textual regressed on visual (N = 301, ML). A latent variable has no scale of its own: one of three examples that set it differently and fit the same model. Here the loadings of each factor are constrained to average 1 (Little, Slegers & Card 2006): the factor is on the average metric of its indicators, and no one indicator is the reference.',
    shows:
      'The same χ² (24.361 on 8 df) and standardised effect (0.461) again. The unstandardised effect of visual on textual is 0.674, with z = 6.16. In the Parameters table, the loadings of visual are 1.32, 0.74 and 0.94, which average 1.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    tags: ['Scaling'],
    constructs: [],
    paths: [],
    syntax: [
      'visual =~ NA*x1 + l1*x1 + l2*x2 + l3*x3',
      'textual =~ NA*x4 + l4*x4 + l5*x5 + l6*x6',
      'l1 == 3 - l2 - l3',
      'l4 == 3 - l5 - l6',
      'textual ~ visual',
    ].join('\n'),
    settings: CB('ML'),
  },
  {
    id: 'lavaan-twolevel',
    package: 'lavaan',
    title: 'Two-level factor model',
    source: 'lavaan tutorial: multilevel SEM, ?Demo.twolevel',
    links: [
      {
        label: 'lavaan tutorial: multilevel SEM',
        url: 'https://lavaan.ugent.be/tutorial/multilevel.html',
      },
      { label: '?Demo.twolevel', url: 'https://rdrr.io/cran/lavaan/man/Demo.twolevel.html' },
    ],
    description:
      'Simulated data, 2500 people in 200 clusters, the tutorial’s model: within clusters a factor of y1–y3 regressed on x1–x3; between clusters a factor of the same items (fb in the tutorial) regressed on the cluster-level w1 and w2. Reproduces the tutorial: χ² = 8.092 on 10 df, 20 parameters; within, fw on x1 0.510, x2 0.407, x3 0.205; between, fb on w1 0.165 and w2 0.131. Results: switch Within / Between in the results header.',
    shows:
      'The tutorial’s numbers come back: χ² = 8.092 on 10 df with 20 parameters. Within clusters, x1 has the largest effect on the factor (0.510, then x2 0.407 and x3 0.205); switch to Between for the cluster-level effects of w1 (0.165) and w2 (0.131).',
    data: { package: 'lavaan', name: 'Demo.twolevel' },
    constructs: [f('fw', items('y', 3)), v('x1', true), v('x2', true), v('x3', true)],
    paths: [
      ['x1', 'fw'],
      ['x2', 'fw'],
      ['x3', 'fw'],
    ],
    multilevel: { column: 'cluster', between: 'factors', betweenCovariates: ['w1', 'w2'] },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-growth',
    package: 'lavaan',
    title: 'Linear latent growth curve',
    source: 'lavaan tutorial: growth curve models (Demo.growth)',
    links: [
      { label: '?growth', url: 'https://rdrr.io/cran/lavaan/man/growth.html' },
      {
        label: 'lavaan tutorial: growth curves',
        url: 'https://lavaan.ugent.be/tutorial/growth.html',
      },
      { label: '?Demo.growth', url: 'https://rdrr.io/cran/lavaan/man/Demo.growth.html' },
    ],
    description:
      'Four repeated measures t1–t4 (N = 400): random intercept and linear slope with time scores 0, 1, 2, 3, the first model of lavaan’s growth tutorial. Reproduces it: χ² = 8.069 on 5 df. Opens its card on the Analyses tab.',
    shows:
      'χ² = 8.069 on 5 df, as the tutorial prints: a straight-line trajectory is not rejected for t1–t4. On the card, the intercept and slope means give the average starting level and change per occasion, their variances how much people differ in both.',
    data: { package: 'lavaan', name: 'Demo.growth' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'growth',
      measures: items('t', 4),
      times: [0, 1, 2, 3],
      shape: 'linear',
      covariates: [],
    },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-growth-conditional',
    package: 'lavaan',
    title: 'Conditional latent curve model with time-varying covariates',
    source: 'lavaan tutorial: growth curve models (Demo.growth)',
    links: [
      {
        label: 'lavaan tutorial: growth curve models',
        url: 'https://lavaan.ugent.be/tutorial/growth.html',
      },
      { label: '?growth', url: 'https://rdrr.io/cran/lavaan/man/growth.html' },
      { label: '?Demo.growth', url: 'https://rdrr.io/cran/lavaan/man/Demo.growth.html' },
    ],
    description:
      'The tutorial’s second model: intercept and linear slope over t1–t4 regressed on x1 and x2, and each occasion on its own time-varying covariate c1–c4 (Bollen & Curran’s conditional latent curve model). Opens its card on the Analyses tab.',
    shows:
      'χ² = 26.059 on 21 df, the tutorial’s model run in desktop lavaan. On the card, read how x1 and x2 shift the intercept and the slope, and each occasion’s own effect of c1–c4 on top of the growth curve.',
    data: { package: 'lavaan', name: 'Demo.growth' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'growth',
      measures: items('t', 4),
      times: [0, 1, 2, 3],
      shape: 'linear',
      covariates: ['x1', 'x2'],
      timeVarying: items('c', 4),
    },
    settings: CB('ML'),
  },
  {
    id: 'hancock-harring-linear-growth',
    package: 'lavaan',
    title:
      'Linear latent growth: math proficiency from grade 9 to 12 (Hancock, Harring & Lawrence 2013)',
    source:
      'Hancock, Harring & Lawrence (2013), in Hancock & Mueller (eds.), Structural Equation Modeling: A Second Course (2nd ed.), ch. 8, pp. 316–318 and Appendix',
    links: [
      {
        label: 'Hancock & Mueller (2013), SEM: A Second Course',
        url: 'https://www.infoagepub.com/products/Structural-Equation-Modeling-2nd-Edition',
      },
      { label: '?growth (lavaan)', url: 'https://rdrr.io/cran/lavaan/man/growth.html' },
    ],
    description:
      'A standardised math test given to the same 1,000 girls in grades 9, 10, 11 and 12 (the chapter’s hypothetical data). A linear growth model: the intercept factor has loadings 1 at every grade, the slope factor 0, 1, 2 and 3, the measures’ intercepts are held at 0 so the two factors’ means carry the average trajectory, and the factors’ variances and covariance describe how girls differ. Fitted with N − 1 (the Wishart likelihood), as EQS and LISREL in the chapter’s appendix. The data are 1,000 cases drawn so that their means and covariance matrix are those the chapter prints (scripts/validation/hancockHarring2013.R).',
    shows:
      'The chapter’s estimates (p. 317): intercept mean 32.863 (z 76.35), slope mean 3.654 (z 34.48), intercept variance 148.71 (z 17.48), slope variance 3.61 (z 4.97) and their covariance −7.21 (z −3.95): girls start at different levels and grow at different rates, and those who start higher grow a little more slowly. SRMR .010 is the row “SRMR (covariances only)”, as EQS prints it; lavaan’s SRMR with the means is .012.',
    data: {
      package: 'lavaan',
      name: 'Hancock, Harring & Lawrence (2013), math proficiency of 1,000 girls (the chapter’s moments)',
      file: 'examples/hancockharring/math-proficiency.csv',
    },
    constructs: [],
    paths: [],
    syntax: [
      'Intercept =~ 1*math9 + 1*math10 + 1*math11 + 1*math12',
      'Slope =~ 0*math9 + 1*math10 + 2*math11 + 3*math12',
      'math9 ~ 0*1',
      'math10 ~ 0*1',
      'math11 ~ 0*1',
      'math12 ~ 0*1',
      'Intercept ~ 1',
      'Slope ~ 1',
      'Intercept ~~ Slope',
    ].join('\n'),
    likelihood: 'wishart',
    settings: CB('ML'),
  },
  {
    id: 'hancock-buehl-second-order-growth',
    package: 'lavaan',
    title:
      'Second-order latent growth: girls’ self-concept from grade 8 to 12 (Hancock & Buehl 2008)',
    source:
      'Hancock & Buehl (2008), Journal of Modern Applied Statistical Methods 7(1), Example 2 and Appendix B (NELS:88)',
    links: [
      {
        label: 'Hancock & Buehl (2008)',
        url: 'https://doi.org/10.22237/jmasm/1209614640',
      },
      {
        label: 'Hancock, Kuo & Lawrence (2001)',
        url: 'https://doi.org/10.1207/s15328007sem0803_7',
      },
      { label: '?growth (lavaan)', url: 'https://rdrr.io/cran/lavaan/man/growth.html' },
    ],
    description:
      'Self-concept of 228 girls in the NELS:88 study at grades 8, 10 and 12, four rating items a grade (A, D, H, J), modelled as a factor a grade with an intercept and a linear slope over the three factors: growth in the construct, not in its items. The article’s full model (Appendix B, EQS): J sets each factor’s scale (loading 1, intercept 0), the other loadings, intercepts and error variances are held equal over time, the factors’ disturbance variances are equal, and each item’s errors correlate over time. The data are 228 cases drawn so that their means and covariance matrix are those the article prints (scripts/validation/hancockBuehl.R); the article’s own data are not public.',
    shows:
      'The article’s Table 1 to the printed digit: CFI .969 and RMSEA .039 (χ² = 83.6 on 62 df); mean self-concept 2.746 at grade 8 with a slope of 0.011 a grade that is not significant, the intercept’s variance .044 (significant), the slope’s .006 and their covariance .002: girls differ in their level of self-concept but not detectably in its change.',
    data: {
      package: 'lavaan',
      name: 'Hancock & Buehl (2008), NELS:88 self-concept of 228 girls (the article’s moments)',
      file: 'examples/hancockbuehl/nels-self-concept.csv',
    },
    constructs: [],
    paths: [],
    syntax: [
      'SC8 =~ 1*j8 + la*a8 + ld*d8 + lh*h8',
      'SC10 =~ 1*j10 + la*a10 + ld*d10 + lh*h10',
      'SC12 =~ 1*j12 + la*a12 + ld*d12 + lh*h12',
      'a8 ~ ta*1',
      'a10 ~ ta*1',
      'a12 ~ ta*1',
      'd8 ~ td*1',
      'd10 ~ td*1',
      'd12 ~ td*1',
      'h8 ~ th*1',
      'h10 ~ th*1',
      'h12 ~ th*1',
      'j8 ~ 0*1',
      'j10 ~ 0*1',
      'j12 ~ 0*1',
      'a8 ~~ ea*a8',
      'a10 ~~ ea*a10',
      'a12 ~~ ea*a12',
      'd8 ~~ ed*d8',
      'd10 ~~ ed*d10',
      'd12 ~~ ed*d12',
      'h8 ~~ eh*h8',
      'h10 ~~ eh*h10',
      'h12 ~~ eh*h12',
      'j8 ~~ ej*j8',
      'j10 ~~ ej*j10',
      'j12 ~~ ej*j12',
      'a8 ~~ a10 + a12',
      'a10 ~~ a12',
      'd8 ~~ d10 + d12',
      'd10 ~~ d12',
      'h8 ~~ h10 + h12',
      'h10 ~~ h12',
      'j8 ~~ j10 + j12',
      'j10 ~~ j12',
      'SC8 ~~ dz*SC8',
      'SC10 ~~ dz*SC10',
      'SC12 ~~ dz*SC12',
      'SC8 ~ 0*1',
      'SC10 ~ 0*1',
      'SC12 ~ 0*1',
      'Intercept =~ 1*SC8 + 1*SC10 + 1*SC12',
      'Slope =~ 0*SC8 + 1*SC10 + 2*SC12',
      'Intercept ~ 1',
      'Slope ~ 1',
      'Intercept ~~ Slope',
    ].join('\n'),
    settings: CB('ML'),
  },
  {
    id: 'did-mpdta',
    package: 'did',
    title: 'Minimum wages and teen employment: staggered difference-in-differences',
    source: 'did, ?att_gt and ?aggte (mpdta)',
    links: [
      { label: '?att_gt', url: 'https://rdrr.io/cran/did/man/att_gt.html' },
      { label: '?aggte', url: 'https://rdrr.io/cran/did/man/aggte.html' },
      { label: '?mpdta', url: 'https://rdrr.io/cran/did/man/mpdta.html' },
    ],
    description:
      'Callaway & Sant’Anna (2021): log teen employment in 500 US counties, 2004–2007, with states raising the minimum wage in 2004, 2006 or 2007 (first.treat; 0 = never). Group-time effects against never-treated counties, aggregated overall (ATT −0.04) and by length of exposure, with the help page’s seed (09152024) for the bootstrap. Opens its card on the Analyses tab.',
    shows:
      'The overall effect is ATT −0.04: teen employment falls after a minimum-wage rise. By length of exposure it grows over the first two years: −0.020 in the year of the rise, −0.137 two years on; the pre-treatment estimates are the check on parallel trends.',
    data: { package: 'did', name: 'mpdta' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'did',
      design: 'staggered',
      outcome: 'lemp',
      unit: 'countyreal',
      time: 'year',
      treated: 'first.treat',
      post: '',
      firstPeriod: null,
      covariates: [],
      control: 'nevertreated',
      eventStudy: true,
      estMethod: 'dr',
      basePeriod: 'varying',
      anticipation: 0,
      byGroup: false,
      byCalendar: false,
      balanceE: null,
      twfeCompare: false,
    },
    settings: { ...CB('ML'), seed: 9152024 },
  },
  {
    id: 'cs2021-minwage',
    package: 'did',
    title: 'Minimum wages and teen employment in 2,284 counties: Callaway & Sant’Anna’s Table 3',
    source:
      'Callaway & Sant’Anna (2021), Journal of Econometrics 225, Table 3(a); data: the authors’ replication repository (MIT)',
    links: [
      {
        label: 'Callaway & Sant’Anna (2021)',
        url: 'https://doi.org/10.1016/j.jeconom.2020.12.001',
      },
      { label: 'Replication repository (MIT)', url: 'https://github.com/pedrohcgs/CS_RR' },
    ],
    description:
      'The paper’s application: log teen employment in 2,284 US counties, 2001–2007, in states that raised the minimum wage in 2004, 2006 or 2007 (first.treat; 0 = never), against never-treated counties with unconditional parallel trends. Group-time effects aggregated five ways (simple, by group, event study, calendar time, and an event study balanced on two years of exposure) beside the two-way fixed effects coefficient. Opens its card on the Analyses tab.',
    shows:
      'Every aggregation is negative: the simple ATT is −0.052, the event study grows from −0.027 in the year of the rise to −0.136 three years on, and the 2004 group’s effect (−0.091) is the largest. Two-way fixed effects gives −0.037, smaller than each of them: under staggered adoption with growing effects it compares later- with earlier-treated counties.',
    data: {
      package: 'did',
      name: 'min_wage (Callaway & Sant’Anna 2021)',
      file: 'examples/did/min_wage_cs.csv',
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'did',
      design: 'staggered',
      outcome: 'lemp',
      unit: 'countyreal',
      time: 'year',
      treated: 'first.treat',
      post: '',
      firstPeriod: null,
      covariates: [],
      control: 'nevertreated',
      eventStudy: true,
      estMethod: 'dr',
      basePeriod: 'varying',
      anticipation: 0,
      byGroup: true,
      byCalendar: true,
      balanceE: 1,
      twfeCompare: true,
    },
    settings: CB('ML'),
  },
  {
    id: 'fixest-base-did',
    package: 'fixest',
    title: 'Two-way fixed effects with an event study',
    source: 'fixest, ?i and ?base_did',
    links: [
      { label: '?i', url: 'https://rdrr.io/cran/fixest/man/i.html' },
      { label: '?base_did', url: 'https://rdrr.io/cran/fixest/man/base_did.html' },
      {
        label: 'fixest: difference-in-differences',
        url: 'https://lrberge.github.io/fixest/articles/fixest_walkthrough.html',
      },
    ],
    description:
      'fixest’s simulated panel: 104 individuals over 10 periods, about half treated from period 6 with a gradual effect on y. The help page’s model, y ~ x1 + i(period, treat, 5) | id + period: the treated group’s deviation in each period relative to period 5, with the overall before–after effect. Opens its card on the Analyses tab.',
    shows:
      'The overall before–after effect is 4.85 (SE 0.455). In the event study, the four pre-treatment periods stay within two standard errors of zero (−1.80 to −0.27, SEs about 1.1), and after treatment the effect grows from 0.78 in period 6 to 6.61 in period 10: the gradual effect the data were built with.',
    data: { package: 'fixest', name: 'base_did' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'did',
      design: 'twfe',
      outcome: 'y',
      unit: 'id',
      time: 'period',
      treated: 'treat',
      post: 'post',
      firstPeriod: 6,
      covariates: ['x1'],
      control: 'nevertreated',
      eventStudy: true,
      estMethod: 'dr',
      basePeriod: 'varying',
      anticipation: 0,
      byGroup: false,
      byCalendar: false,
      balanceE: null,
      twfeCompare: false,
    },
    settings: CB('ML'),
  },
  {
    id: 'stats-dobson',
    package: 'stats',
    title: 'Poisson regression: Dobson’s randomised trial',
    source: 'stats, ?glm (Dobson 1990, p. 93)',
    links: [{ label: '?glm', url: 'https://rdrr.io/r/stats/glm.html' }],
    description:
      'The help page’s first example: counts in a 3 × 3 randomised controlled trial, counts ~ outcome + treatment with a Poisson log link. Opens its card on the Analyses tab.',
    shows:
      'Look at the treatment rows: both estimates are zero to machine precision, so treatment does not change the expected counts. Outcome 2 has fewer counts than outcome 1 (−0.454, SE 0.202); the residual deviance is 5.13.',
    data: { package: 'stats', name: 'Dobson (1990)', file: 'examples/regression/dobson.csv' },
    constructs: [],
    paths: [],
    tags: ['Count data'],
    panel: {
      kind: 'regression',
      family: 'poisson',
      link: 'logit',
      outcome: 'counts',
      predictors: ['outcome', 'treatment'],
      categorical: ['outcome', 'treatment'],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'nist-airline-arima',
    package: 'stats',
    title: 'ARIMA: the airline model of monthly passengers (Box & Jenkins Series G)',
    source:
      'NIST/SEMATECH e-Handbook of Statistical Methods, section 6.4.4.10 (Box & Jenkins 1970, Series G; R’s AirPassengers)',
    links: [
      {
        label: 'NIST e-Handbook 6.4.4.10',
        url: 'https://www.itl.nist.gov/div898/handbook/pmc/section4/pmc44a.htm',
      },
      { label: '?arima', url: 'https://rdrr.io/r/stats/arima.html' },
    ],
    description:
      'International airline passengers, monthly totals 1949–1960 (thousands). The log of the series, differenced once and once seasonally (period 12), is fitted with an MA(1) and a seasonal MA(1) term: Box and Jenkins’s airline model. The card shows the correlograms used to choose it, the estimates, the Ljung–Box test of the residuals and twelve forecasts with 90% limits. Opens its card on the Analyses tab.',
    shows:
      'Both moving-average terms are clearly needed: θ = −0.402 (SE 0.090) and Θ = −0.557 (SE 0.073); residual SD 0.0367, log-likelihood 244.7, AIC −483.4. The residuals look like white noise (Ljung–Box Q = 29.49 on 28 df, p = .39). The forecasts keep the seasonal shape: about 451 thousand for January 1961, 670 thousand for July.',
    data: {
      package: 'stats',
      name: 'AirPassengers (Box & Jenkins Series G)',
      file: 'examples/timeseries/airline.csv',
    },
    constructs: [],
    paths: [],
    tags: ['Time series'],
    panel: {
      kind: 'arima',
      series: 'passengers',
      transform: 'log',
      order: [0, 1, 1],
      seasonal: [0, 1, 1],
      period: 12,
      mean: false,
      method: 'CSS-ML',
      interventions: [],
      h: 12,
      level: 90,
      backtransform: 'mean',
      lags: 30,
    },
    settings: CB('ML'),
  },
  {
    id: 'stats-clotting',
    package: 'stats',
    title: 'Gamma regression: blood clotting times',
    source: 'stats, ?glm (McCullagh & Nelder 1989, pp. 300–302)',
    links: [{ label: '?glm', url: 'https://rdrr.io/r/stats/glm.html' }],
    description:
      'Clotting time of lot 1 against log(plasma concentration), a Gamma model with the inverse link, as on the help page (log(u) is a computed column). Opens its card on the Analyses tab.',
    shows:
      'The slope on log(u) is 0.0153 (SE 0.000415) on the inverse scale: with the inverse link a positive coefficient means clotting is faster at higher plasma concentrations. The residual deviance is 0.0167.',
    data: {
      package: 'stats',
      name: 'clotting (McCullagh & Nelder)',
      file: 'examples/regression/clotting.csv',
    },
    constructs: [],
    paths: [],
    computed: [{ name: 'log_u', expr: 'log(u)' }],
    panel: {
      kind: 'regression',
      family: 'gamma',
      link: 'logit',
      outcome: 'lot1',
      predictors: ['log_u'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'datasets-infert',
    package: 'datasets',
    title: 'Logistic regression: infertility after abortion',
    source: 'datasets, ?infert (model1)',
    links: [{ label: '?infert', url: 'https://rdrr.io/r/datasets/infert.html' }],
    description:
      'Trichopoulos et al. (1976): 248 women, infertility (case) on the numbers of spontaneous and induced abortions, logistic regression as on the help page. Odds ratios, classification accuracy and the Hosmer–Lemeshow test. Opens its card on the Analyses tab.',
    shows:
      'Both kinds of abortion raise the odds of infertility, spontaneous ones more: log-odds 1.197 (SE 0.212) against 0.418 (SE 0.206) per abortion, both more than twice their standard errors. The odds-ratio column gives the same on the odds scale; accuracy and the Hosmer–Lemeshow test judge the fit.',
    data: { package: 'datasets', name: 'infert' },
    constructs: [],
    paths: [],
    tags: ['Logistic regression'],
    panel: {
      kind: 'regression',
      family: 'binomial',
      link: 'logit',
      outcome: 'case',
      predictors: ['spontaneous', 'induced'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'mass-menarche',
    package: 'MASS',
    title: 'Probit regression with binomial counts: age of menarche',
    source: 'MASS, ?menarche',
    links: [{ label: '?menarche', url: 'https://rdrr.io/cran/MASS/man/menarche.html' }],
    description:
      'Milicer & Szczotka (1966): in each age group, how many of the girls had reached menarche. Successes (Menarche) out of trials (Total) on Age, probit link, exactly the help page’s model. Opens its card on the Analyses tab.',
    shows:
      'The probit slope for Age is 0.908 (SE 0.030): the proportion who have reached menarche climbs steeply with age. Compare the fitted S-curve with the observed proportions of the age groups; the residual deviance is 22.89.',
    data: { package: 'MASS', name: 'menarche' },
    constructs: [],
    paths: [],
    tags: ['Binomial counts'],
    panel: {
      kind: 'regression',
      family: 'binomial',
      link: 'probit',
      outcome: 'Menarche',
      predictors: ['Age'],
      categorical: [],
      interactions: [],
      trials: 'Total',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'mass-quine',
    package: 'MASS',
    title: 'Negative binomial regression: days absent from school',
    source: 'MASS, ?glm.nb (quine.nb1)',
    links: [
      { label: '?glm.nb', url: 'https://rdrr.io/cran/MASS/man/glm.nb.html' },
      { label: '?quine', url: 'https://rdrr.io/cran/MASS/man/quine.html' },
    ],
    description:
      'Quine’s 146 Australian schoolchildren: days absent on sex, age group, ethnicity and learner status, over-dispersed counts. The help page’s nested model Days ~ Sex/(Age + Eth*Lrn): sex, and within each sex the effects of age, ethnicity, learner and ethnicity × learner (interaction terms without those main effects). Opens its card on the Analyses tab.',
    shows:
      'θ = 1.598 is the negative binomial’s overdispersion parameter (a Poisson model would need θ without limit). Read the nested terms within each sex; the largest is the ethnicity × learner term for girls, −1.358 (SE 0.377).',
    data: { package: 'MASS', name: 'quine' },
    constructs: [],
    paths: [],
    tags: ['Count data'],
    panel: {
      kind: 'regression',
      family: 'negbin',
      link: 'logit',
      outcome: 'Days',
      predictors: ['Sex'],
      categorical: [],
      interactions: [
        ['Sex', 'Age'],
        ['Sex', 'Eth'],
        ['Sex', 'Lrn'],
        ['Sex', 'Eth', 'Lrn'],
      ],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'pscl-zinb',
    package: 'pscl',
    title: 'Zero-inflated negative binomial regression: articles by biochemistry PhD students',
    source: 'pscl, ?zeroinfl (fm_zinb2)',
    links: [
      { label: '?zeroinfl', url: 'https://rdrr.io/cran/pscl/man/zeroinfl.html' },
      { label: '?bioChemists', url: 'https://rdrr.io/cran/pscl/man/bioChemists.html' },
    ],
    description:
      'Long (1990): articles published in the last three years of the PhD by 915 biochemistry students, on gender, marital status, children under six, the prestige of the PhD department and the mentor’s articles. 30% published nothing. The help page’s zero-inflated negative binomial model art ~ . | .: a negative binomial count part and a logit model for a structural zero, both on all five predictors (pscl, GPL-2; data from Long 1990 as shipped with pscl). Opens its card on the Analyses tab.',
    shows:
      'The count part has θ = 2.655: over-dispersion beyond the zeros. Only the mentor’s articles predict a structural zero (−0.882, SE 0.316): students of productive mentors are rarely never-publishers. Vuong’s raw test favours the zero-inflated model (z = 2.24), the BIC-corrected one the standard negative binomial (z = −1.94); compare the predicted zeros with the 275 observed.',
    data: { package: 'pscl', name: 'bioChemists' },
    constructs: [],
    paths: [],
    tags: ['Count data', 'Zero-inflated'],
    panel: {
      kind: 'regression',
      family: 'negbin',
      link: 'logit',
      outcome: 'art',
      predictors: ['fem', 'mar', 'kid5', 'phd', 'ment'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      zeroModel: 'zeroinfl',
      zeroPart: 'same',
    },
    settings: CB('ML'),
  },
  {
    id: 'pscl-hurdle',
    package: 'pscl',
    title: 'Hurdle negative binomial regression: articles by biochemistry PhD students',
    source: 'pscl, ?hurdle (fm_hnb1)',
    links: [
      { label: '?hurdle', url: 'https://rdrr.io/cran/pscl/man/hurdle.html' },
      { label: '?bioChemists', url: 'https://rdrr.io/cran/pscl/man/bioChemists.html' },
    ],
    description:
      'The same 915 students (Long 1990) as a hurdle model, the help page’s logit-negbin model art ~ .: a logit model for publishing at all (crossing the hurdle) and a zero-truncated negative binomial for how many articles those who publish write, both on all five predictors (pscl, GPL-2). Opens its card on the Analyses tab.',
    shows:
      'Children under six lower the odds of publishing at all (−0.285, SE 0.111) and, among those who publish, the number of articles (−0.153, SE 0.072); the mentor’s articles raise both. θ = 1.829 for the positive counts; log-likelihood −1552.6 on 13 parameters.',
    data: { package: 'pscl', name: 'bioChemists' },
    constructs: [],
    paths: [],
    tags: ['Count data', 'Hurdle model'],
    panel: {
      kind: 'regression',
      family: 'negbin',
      link: 'logit',
      outcome: 'art',
      predictors: ['fem', 'mar', 'kid5', 'phd', 'ment'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      zeroModel: 'hurdle',
      zeroPart: 'same',
    },
    settings: CB('ML'),
  },
  {
    id: 'mass-housing',
    package: 'MASS',
    title: 'Ordinal regression: satisfaction with housing',
    source: 'MASS, ?polr (house.plr)',
    links: [
      { label: '?polr', url: 'https://rdrr.io/cran/MASS/man/polr.html' },
      { label: '?housing', url: 'https://rdrr.io/cran/MASS/man/housing.html' },
    ],
    description:
      'Madsen (1976): satisfaction (low, medium, high) of Copenhagen residents on perceived influence, housing type and contact with neighbours, a proportional-odds model weighted by the frequency of each combination, as on the help page. Opens its card on the Analyses tab.',
    shows:
      'Positive coefficients move residents towards higher satisfaction: high influence 1.289 (SE 0.127) and high contact 0.360, while terraced housing lowers it (−1.091), each against its reference level. The two thresholds, −0.496 and 0.691, cut the latent scale into low, medium and high.',
    data: { package: 'MASS', name: 'housing' },
    constructs: [],
    paths: [],
    tags: ['Ordinal outcome'],
    panel: {
      kind: 'regression',
      family: 'ordinal',
      link: 'logistic',
      outcome: 'Sat',
      predictors: ['Infl', 'Type', 'Cont'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: 'Freq',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'mass-birthwt',
    package: 'MASS',
    title: 'Logistic regression: risk factors for low birth weight',
    source: 'MASS, ?birthwt',
    links: [{ label: '?birthwt', url: 'https://rdrr.io/cran/MASS/man/birthwt.html' }],
    description:
      'Hosmer & Lemeshow’s 189 births at Baystate Medical Center: low birth weight on age, weight, race, smoking, previous premature labours (ptd), hypertension, uterine irritability and physician visits (0, 1, 2+), with the help page’s recodes as computed columns. Opens its card on the Analyses tab.',
    shows:
      'Hypertension (1.913, SE 0.721) and previous premature labours (1.344, SE 0.481) carry the largest log-odds of low birth weight; mother’s weight lowers it (−0.0157, SE 0.0071). The physician-visit categories are within their standard errors of zero.',
    data: { package: 'MASS', name: 'birthwt' },
    constructs: [],
    paths: [],
    tags: ['Logistic regression'],
    computed: [
      { name: 'ptd', expr: 'ptl > 0' },
      { name: 'ftv2', expr: 'min(ftv, 2)' },
    ],
    labels: { race: ['white', 'black', 'other'], ftv2: ['0', '1', '2+'] },
    panel: {
      kind: 'regression',
      family: 'binomial',
      link: 'logit',
      outcome: 'low',
      predictors: ['age', 'lwt', 'race', 'smoke', 'ptd', 'ht', 'ui', 'ftv2'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'nnet-birthwt',
    package: 'nnet',
    title: 'Multinomial logistic regression: low birth weight',
    source: 'nnet, ?multinom (bwt.mu)',
    links: [
      { label: '?multinom', url: 'https://rdrr.io/cran/nnet/man/multinom.html' },
      { label: '?birthwt', url: 'https://rdrr.io/cran/MASS/man/birthwt.html' },
    ],
    description:
      'The help page fits multinom(low ~ ., bwt) on the same recoded birth-weight data: with two outcome levels one equation, equal to the logistic fit. Replace the outcome by a variable with more levels for one equation per level. Opens its card on the Analyses tab.',
    shows:
      'With two outcome levels the multinomial fit is the logistic regression: compare with the low-birth-weight example, hypertension 1.913 in both and the same log-likelihood, −97.738. The card shows one equation, for level 1 against the reference 0.',
    data: { package: 'MASS', name: 'birthwt' },
    constructs: [],
    paths: [],
    tags: ['Multinomial outcome'],
    computed: [
      { name: 'ptd', expr: 'ptl > 0' },
      { name: 'ftv2', expr: 'min(ftv, 2)' },
    ],
    labels: { race: ['white', 'black', 'other'], ftv2: ['0', '1', '2+'] },
    panel: {
      kind: 'regression',
      family: 'multinomial',
      link: 'logit',
      outcome: 'low',
      predictors: ['age', 'lwt', 'race', 'smoke', 'ptd', 'ht', 'ui', 'ftv2'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'datasets-attitude',
    package: 'datasets',
    title: 'Linear regression: the attitude survey',
    source: 'datasets, ?attitude (Chatterjee & Price 1977)',
    links: [{ label: '?attitude', url: 'https://rdrr.io/r/datasets/attitude.html' }],
    description:
      'Chatterjee & Price’s survey of 30 departments of a financial organisation: the overall rating of a department on the proportion of favourable responses to six questions (complaints, privileges, learning, raises, critical, advance), lm(rating ~ .) as on the help page. Opens its card on the Analyses tab.',
    shows:
      'Only complaints is more than twice its standard error: 0.613 (SE 0.161). Learning comes next (0.320, SE 0.169); the other four questions are well below twice their standard errors.',
    data: { package: 'datasets', name: 'attitude' },
    constructs: [],
    paths: [],
    tags: ['Textbook example'],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'rating',
      predictors: ['complaints', 'privileges', 'learning', 'raises', 'critical', 'advance'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'datasets-swiss',
    package: 'datasets',
    title: 'Linear regression: Swiss fertility and socio-economic indicators',
    source: 'datasets, ?swiss (Mosteller & Tukey 1977)',
    links: [{ label: '?swiss', url: 'https://rdrr.io/r/datasets/swiss.html' }],
    description:
      'A standardised fertility measure for 47 French-speaking provinces of Switzerland in 1888 on agriculture, examination, education, Catholic and infant mortality: lm(Fertility ~ .) as on the help page (Mosteller & Tukey, Data Analysis and Regression). Opens its card on the Analyses tab.',
    shows:
      'Education has the strongest effect, −0.871 (SE 0.183): more education, lower fertility. Agriculture is negative too, Catholic (0.104) and infant mortality (1.077) positive; examination (−0.258, SE 0.254) is the only predictor within one standard error of zero.',
    data: { package: 'datasets', name: 'swiss' },
    constructs: [],
    paths: [],
    tags: ['Textbook example'],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'Fertility',
      predictors: ['Agriculture', 'Examination', 'Education', 'Catholic', 'Infant.Mortality'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'cardata-duncan',
    package: 'carData',
    title: 'Linear regression: Duncan’s occupational prestige',
    source: 'carData, ?Duncan; Fox & Weisberg, An R Companion to Applied Regression, ch. 1',
    links: [
      { label: '?Duncan', url: 'https://rdrr.io/cran/carData/man/Duncan.html' },
      { label: 'An R Companion to Applied Regression', url: 'https://www.john-fox.ca/Companion/' },
    ],
    description:
      'Duncan’s (1961) 45 US occupations: prestige (percentage rated good or better) on income and education (percentages of incumbents earning $3,500 or more and with a high-school diploma), the opening regression of Fox & Weisberg’s Companion: lm(prestige ~ income + education). Opens its card on the Analyses tab.',
    shows:
      'Income and education weigh almost equally on prestige: 0.599 (SE 0.120) and 0.546 (SE 0.098) points per percentage point, both clearly different from zero. Read them as the change in the share rating an occupation good or better for each extra percentage point of incumbents.',
    data: { package: 'carData', name: 'Duncan' },
    constructs: [],
    paths: [],
    tags: ['Textbook example'],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'prestige',
      predictors: ['income', 'education'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'cardata-prestige',
    package: 'carData',
    title: 'Linear regression: Canadian occupational prestige',
    source: 'carData, ?Prestige; Fox & Weisberg, An R Companion to Applied Regression, ch. 4',
    links: [
      { label: '?Prestige', url: 'https://rdrr.io/cran/carData/man/Prestige.html' },
      { label: 'An R Companion to Applied Regression', url: 'https://www.john-fox.ca/Companion/' },
    ],
    description:
      'Pineo–Porter prestige of 102 Canadian occupations (1971) on education, log₂ income and percentage of women, as in the Companion: lm(prestige ~ education + log2(income) + women); the log is a computed column. Opens its card on the Analyses tab.',
    shows:
      'Each doubling of income adds 9.31 prestige points (SE 1.33), since the predictor is log₂ income; education adds 3.73 per unit (SE 0.354). The share of women, 0.047 (SE 0.030), is within two standard errors of zero.',
    data: { package: 'carData', name: 'Prestige' },
    constructs: [],
    paths: [],
    tags: ['Textbook example'],
    computed: [{ name: 'log2_income', expr: 'log2(income)' }],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'prestige',
      predictors: ['education', 'log2_income', 'women'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'faraway-gala',
    package: 'faraway',
    title: 'Poisson regression: species on the Galápagos islands',
    source: 'faraway, ?gala; Faraway, Extending the Linear Model with R, ch. 5',
    links: [
      { label: '?gala', url: 'https://rdrr.io/cran/faraway/man/gala.html' },
      {
        label: 'Extending the Linear Model with R',
        url: 'https://julianfaraway.github.io/faraway/ELM/',
      },
    ],
    description:
      'Johnson & Raven’s (1973) counts of plant species on 30 Galápagos islands on area, elevation, distance to the nearest island and to Santa Cruz, and the area of the adjacent island: Faraway’s Poisson log-linear model, glm(Species ~ Area + Elevation + Nearest + Scruz + Adjacent, poisson). The large residual deviance (717 on 24 df) is his point about overdispersion. Opens its card on the Analyses tab.',
    shows:
      'Every coefficient has a tiny standard error, but the residual deviance, 716.85 on 24 df, is far above its degrees of freedom: the counts vary much more than a Poisson model allows, so those standard errors are too small. That overdispersion is Faraway’s point.',
    data: { package: 'faraway', name: 'gala' },
    constructs: [],
    paths: [],
    tags: ['Count data', 'Textbook example'],
    panel: {
      kind: 'regression',
      family: 'poisson',
      link: 'log',
      outcome: 'Species',
      predictors: ['Area', 'Elevation', 'Nearest', 'Scruz', 'Adjacent'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    settings: CB('ML'),
  },
  {
    id: 'miivsem-bollen',
    package: 'MIIVsem',
    title: 'Political democracy by MIIV-2SLS',
    source: 'MIIVsem, bollen1989a',
    links: [
      { label: '?miive', url: 'https://rdrr.io/cran/MIIVsem/man/miive.html' },
      { label: '?bollen1989a', url: 'https://rdrr.io/cran/MIIVsem/man/bollen1989a.html' },
    ],
    description:
      'The same model estimated equation by equation with model-implied instrumental variables (Bollen 1996). Correlated errors remove the instruments they invalidate; Sargan tests check each overidentified equation.',
    shows:
      'Each equation has its own instruments and its own test: read the Sargan test of every overidentified equation, where a rejection points to an invalid instrument. Compare the coefficients with the ML fit of the same model in the Industrialisation and political democracy example.',
    data: { package: 'MIIVsem', name: 'bollen1989a' },
    ...BOLLEN,
    settings: CB('2SLS'),
  },
  ...MPLUS_EXAMPLES,
  ...BYRNE_EXAMPLES,
  ...TABACHNICK_EXAMPLES,
  ...CARD_EXAMPLES,
  {
    id: 'bollen-union',
    package: 'MIIVsem',
    title: 'Union sentiment of textile workers (Bollen 1989, ch. 4)',
    source:
      'MIIVsem, ?bollen1989b; Bollen (1989), Structural Equations with Latent Variables, pp. 82–83',
    links: [{ label: '?bollen1989b', url: 'https://rdrr.io/cran/MIIVsem/man/bollen1989b.html' }],
    description:
      'McDonald & Clelland’s (1984) 173 southern non-union textile workers: age and years in the mill (correlated) explain deference to managers, support for labour activism and union sentiment, a recursive path model of observed variables with free exogenous variances. Reproduces Bollen’s Table 4.3: union sentiment on deference −.218, activism .850, years .861; χ² = 1.26 on 3 df. Switch the estimator to MIIV-2SLS for Bollen’s own instrumental-variable estimates.',
    shows:
      'Bollen’s Table 4.3 comes back: χ² = 1.26 on 3 df, no sign of misfit. Union sentiment rises with activism (.850) and years in the mill (.861) and falls with deference (−.218). Under MIIV-2SLS, none of the three Sargan tests rejects.',
    data: { package: 'MIIVsem', name: 'bollen1989b' },
    tags: ['Path analysis', 'Textbook example'],
    constructs: [v('age'), v('yrsmill'), v('deferenc'), v('laboract'), v('unionsen')],
    // (the help page writes yrsmill ~~ age out: lavaan's baseline for CFI/TLI is then every variable uncorrelated)
    paths: [
      ['age', 'deferenc'],
      ['age', 'laboract'],
      ['deferenc', 'laboract'],
      ['deferenc', 'unionsen'],
      ['laboract', 'unionsen'],
      ['yrsmill', 'unionsen'],
    ],
    baseline: 'independence',
    settings: CB('ML'),
  },
  {
    id: 'bollen-union-dsep',
    package: 'MIIVsem',
    title: 'Union sentiment: testing the independencies a path model implies (d-separation)',
    source:
      'MIIVsem, ?bollen1989b; Thoemmes, Rosseel & Textor (2018), local fit evaluation of SEMs using graphical criteria',
    links: [
      { label: '?bollen1989b', url: 'https://rdrr.io/cran/MIIVsem/man/bollen1989b.html' },
      {
        label: 'Thoemmes, Rosseel & Textor (2018)',
        url: 'https://doi.org/10.1037/met0000147',
      },
      { label: 'Shipley (2000), SEM 7(2)', url: 'https://doi.org/10.1207/S15328007SEM0702_4' },
      {
        label: 'Quantitude S5E20: Local fit',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'Bollen’s union sentiment path model again, now asking which of its missing arrows the data contradict. The model leaves three pairs unjoined (age and union sentiment, years in the mill and deference, years in the mill and activism), so it implies three conditional independencies, each tested on its own by a partial correlation given the parents of both. Checked against piecewiseSEM’s dSep in desktop R. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'None of the three claims is rejected (partial r from .045 to .054, p from .49 to .56), and Fisher’s C = 3.88 on 6 df agrees with the model’s χ² = 1.26 on 3 df: the missing arrows are supported one by one, not just on average.',
    data: { package: 'MIIVsem', name: 'bollen1989b' },
    tags: ['Path analysis', 'Textbook example'],
    constructs: [v('age'), v('yrsmill'), v('deferenc'), v('laboract'), v('unionsen')],
    paths: [
      ['age', 'deferenc'],
      ['age', 'laboract'],
      ['deferenc', 'laboract'],
      ['deferenc', 'unionsen'],
      ['laboract', 'unionsen'],
      ['yrsmill', 'unionsen'],
    ],
    baseline: 'independence',
    panel: { kind: 'dsep' },
    settings: CB('ML'),
  },
  {
    id: 'bollen-felson',
    package: 'MIIVsem',
    title: 'Are the good beautiful? A reciprocal effect (Felson & Bohrnstedt 1979)',
    source: 'MIIVsem, ?felson1979; Bollen (1989), ch. 4',
    links: [{ label: '?felson1979', url: 'https://rdrr.io/cran/MIIVsem/man/felson1979.html' }],
    description:
      'Teenagers’ perceived academic ability and perceived attractiveness cause each other (N = 209): grade point average is the instrument for ability, height, weight and a stranger’s attractiveness rating for attractiveness. A non-recursive path model; χ² = 2.91 on 3 df, attractiveness ← ability 1.53, ability ← attractiveness −.02.',
    shows:
      'χ² = 2.91 on 3 df, no sign of misfit. The reciprocal effect runs one way: perceived ability raises perceived attractiveness (1.53), while attractiveness has almost no effect on ability (−.02). lavaan’s note that the observed variances differ greatly reflects the data’s units; it is not an error.',
    data: { package: 'MIIVsem', name: 'felson1979' },
    tags: ['Non-recursive', 'Path analysis', 'Textbook example'],
    constructs: [v('gpa'), v('height'), v('weight'), v('rating'), v('acad'), v('attract')],
    paths: [
      ['gpa', 'acad'],
      ['attract', 'acad'],
      ['height', 'attract'],
      ['weight', 'attract'],
      ['rating', 'attract'],
      ['acad', 'attract'],
    ],
    settings: CB('ML'),
    expectedMessages: [
      {
        pattern: 'observed variances are \\(at least\\) a factor',
        level: 'note',
        why: 'Bollen’s data put income in dollars and weight in pounds next to ratings on short scales; lavaan’s advice on rescaling changes no estimate.',
      },
    ],
  },
  {
    id: 'bollen-accessibility',
    package: 'MIIVsem',
    title:
      'Perceived accessibility of clinics: his and her informants (Bollen, Speizer & Mroz 1996)',
    source: 'MIIVsem, ?bollen1996',
    links: [{ label: '?bollen1996', url: 'https://rdrr.io/cran/MIIVsem/man/bollen1996.html' }],
    description:
      'Three female and three male informants in each of 220 Tanzanian clusters rated how accessible a family-planning clinic is and how easy it is to reach: the help page’s four factors (female and male accessibility, female and male ease), estimated as MIIVsem does, by MIIV-2SLS. Every Sargan test rejects (χ² 105 to 125 on 9 df, p < .001): each equation’s instruments do not fit the model as written. The variances and covariances estimated afterwards (var.cov) give factor correlations above 1 (female access with female ease 1.12, male 1.08), which R reports as a warning: as written, the four-factor model is misspecified for these data.',
    data: { package: 'MIIVsem', name: 'bollen1996' },
    tags: ['CFA', 'Textbook example'],
    shows:
      'A documented model that fails on its own data: every Sargan test rejects (χ² 105–125 on 9 df) and the factor correlations estimated afterwards exceed 1 (female access with female ease 1.12). Read the warning as the result, not as a fault of the estimation.',
    expectedMessages: [
      {
        pattern: 'not positive definite',
        level: 'warning',
        why: 'The four-factor model as written on ?bollen1996 is misspecified for these data: the variances estimated after MIIV-2SLS give factor correlations above 1 (stated on the card).',
      },
    ],
    constructs: [
      f('femaleAccess', items('access', 3)),
      f('maleAccess', items('access', 3, 4)),
      f('femaleEasy', items('easy', 3)),
      f('maleEasy', items('easy', 3, 4)),
    ],
    paths: [],
    settings: CB('2SLS'),
  },
  {
    id: 'bollen-reisenzein',
    package: 'MIIVsem',
    title: 'Attribution, affect and helping (Reisenzein 1986)',
    source: 'MIIVsem, ?reisenzein1986',
    links: [
      { label: '?reisenzein1986', url: 'https://rdrr.io/cran/MIIVsem/man/reisenzein1986.html' },
      { label: 'Reisenzein (1986)', url: 'https://doi.org/10.1037/0022-3514.50.6.1123' },
    ],
    description:
      'Weiner’s attribution–affect model in a randomised vignette experiment (N = 138): whether a collapsed subway passenger is drunk or ill (the manipulation, an observed covariate) → perceived controllability → sympathy and anger → helping, each a three-indicator factor. The help page gives no model code: this is the model its description states in words (situation → controllability → sympathy and anger → helping), not necessarily Reisenzein’s published specification. χ² = 87.2 on 61 df.',
    shows:
      'χ² = 87.2 on 61 df, CFI 0.98. Follow the chain from the drunk-or-ill manipulation through controllability to sympathy and anger and on to helping, and remember the model is the help page’s description in words, not necessarily Reisenzein’s own.',
    data: { package: 'MIIVsem', name: 'reisenzein1986' },
    tags: ['Mediation', 'Textbook example'],
    constructs: [
      v('Z1', true),
      f('controllability', ['Z2', 'Z3', 'Z4']),
      f('sympathy', ['Z5', 'Z6', 'Z7']),
      f('anger', ['Z8', 'Z9', 'Z10']),
      f('helping', ['Z11', 'Z12', 'Z13']),
    ],
    paths: [
      ['Z1', 'controllability'],
      ['controllability', 'sympathy'],
      ['controllability', 'anger'],
      ['sympathy', 'helping'],
      ['anger', 'helping'],
    ],
    settings: CB('ML'),
  },
  {
    id: 'bollen-sympathy-anger',
    package: 'MIIVsem',
    title: 'Sympathy and anger: Bollen’s overall fit measures (Bollen 1989, ch. 7)',
    source: 'MIIVsem, ?reisenzein1986',
    links: [
      { label: '?reisenzein1986', url: 'https://rdrr.io/cran/MIIVsem/man/reisenzein1986.html' },
      {
        label: 'Bollen (1989), Structural Equations with Latent Variables',
        url: 'https://doi.org/10.1002/9781118619179',
      },
    ],
    description:
      'Reisenzein’s (1986) sympathy and anger items (N = 138), the two-factor CFA Bollen uses in chapter 7 to illustrate the overall fit measures: χ² 9.6 on 8 df, Δ1 .98, Δ2 1.00, ρ1 .96, ρ2 .99, GFI .98, AGFI .94 and Hoelter’s critical N 222. With N − 1 as LISREL (the Wishart likelihood).',
    shows:
      'The fit table gives every measure Bollen lists: χ² 9.58 on 8 df, NFI .98, IFI 1.00, RFI .96, TLI .99, GFI .98, AGFI .94, and Hoelter’s critical N 222.7 at α = .05, an excellent fit for N = 138.',
    data: { package: 'MIIVsem', name: 'reisenzein1986' },
    tags: ['CFA', 'Textbook example'],
    constructs: [f('sympathy', ['Z5', 'Z6', 'Z7']), f('anger', ['Z8', 'Z9', 'Z10'])],
    paths: [],
    likelihood: 'wishart',
    settings: CB('ML'),
  },
  {
    id: 'miivsem-hs',
    package: 'MIIVsem',
    title: 'Holzinger & Swineford CFA by MIIV-2SLS',
    source: 'MIIVsem applied to lavaan’s HolzingerSwineford1939',
    links: [
      { label: '?miive', url: 'https://rdrr.io/cran/MIIVsem/man/miive.html' },
      {
        label: '?HolzingerSwineford1939',
        url: 'https://rdrr.io/cran/lavaan/man/HolzingerSwineford1939.html',
      },
    ],
    description:
      'Each loading estimated by its own 2SLS regression on the marker indicator, with Sargan tests per equation. Compare with the ML CFA.',
    shows:
      'Each loading comes from its own two-stage regression, so an error in one equation does not spread to the others. Read the Sargan test of each equation, where a rejection flags that test’s instruments, and compare the loadings with the ML CFA.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    settings: CB('2SLS'),
  },
  {
    id: 'modsem-oneint',
    package: 'modsem',
    title: 'Latent interaction by LMS',
    source: 'modsem, article “LMS and QML approaches” (oneInt)',
    links: [
      { label: 'modsem: LMS and QML', url: 'https://modsem.org/articles/lms_qml.html' },
      { label: '?modsem', url: 'https://rdrr.io/cran/modsem/man/modsem.html' },
      { label: '?oneInt', url: 'https://rdrr.io/cran/modsem/man/oneInt.html' },
    ],
    description:
      'Simulated data (N = 2000) with one latent interaction: Y on X, Z and X × Z by the latent moderated structural equations method (Klein & Moosbrugger 2000), as modsem’s LMS article runs it: modsem(m1, oneInt, method = "lms"). Reproduces the article: Y on X 0.673, Z 0.569, X:Z 0.718; the likelihood-ratio test against the model without the interaction D = 676.56 on 1 df; the fit measures shown are those of that model (χ² 17.52 on 24 df), as modsem reports them. (?modsem’s first example uses the double-centring approach instead.)',
    shows:
      'The latent interaction is clear: Y on X:Z is 0.718, beside 0.673 for X and 0.569 for Z, and the likelihood-ratio test against the model without it gives D = 676.56 on 1 df. The χ² of 17.52 on 24 df shown is that model’s fit, not the interaction model’s.',
    data: { package: 'modsem', name: 'oneInt' },
    constructs: [f('X', items('x', 3)), f('Z', items('z', 3)), f('Y', items('y', 3))],
    paths: [
      ['X', 'Y'],
      ['Z', 'Y'],
    ],
    moderations: [['X', 'Z', 'Y']],
    settings: { ...CB('ML'), interaction: 'lms' },
  },
  {
    id: 'modsem-oneint-sam',
    package: 'lavaan',
    title: 'Latent interaction by local structural after measurement',
    source:
      'lavaan, ?sam; Rosseel, Burghgraeve, Loh & Schermelleh-Engel (2025); modsem’s oneInt data',
    links: [
      { label: '?sam', url: 'https://rdrr.io/cran/lavaan/man/sam.html' },
      {
        label:
          'Rosseel, Burghgraeve, Loh & Schermelleh-Engel (2025), Behavior Research Methods 57(4)',
        url: 'https://doi.org/10.3758/s13428-024-02532-y',
      },
      { label: '?oneInt', url: 'https://rdrr.io/cran/modsem/man/oneInt.html' },
    ],
    description:
      'The oneInt model (Y on X, Z and X × Z, N = 2000) by local structural after measurement: the measurement blocks first, then the paths, with the interaction term’s mean and variance worked out from the factors’ (Rosseel, Burghgraeve, Loh & Schermelleh-Engel 2025), as sam(m, oneInt, sam.method = "local") runs it in lavaan. The card sets it beside LMS and QML in modsem, which fit the whole model at once. Opens its card on the Analyses tab.',
    shows:
      'The three methods agree: Y on X:Z is 0.715 by local SAM, 0.718 by LMS and 0.719 by QML; X 0.674, 0.673 and 0.673; Z 0.560, 0.569 and 0.569. Local SAM needs no numerical integration over the latent product, so it is quick, and the standard errors are close too (X:Z 0.029 against 0.028).',
    data: { package: 'modsem', name: 'oneInt' },
    constructs: [f('X', items('x', 3)), f('Z', items('z', 3)), f('Y', items('y', 3))],
    paths: [
      ['X', 'Y'],
      ['Z', 'Y'],
    ],
    moderations: [['X', 'Z', 'Y']],
    panel: { kind: 'cbsam' },
    settings: CB('ML'),
  },
  {
    id: 'burgoyne-composites',
    package: 'lavaan',
    title: 'Composites nine ways: placekeeping and fluid intelligence',
    source:
      'Henseler, Yu, Schamberger, Hancock & Schuberth (2025), arXiv 2509.01292, Tables 1 and 2; data of Burgoyne, Hambrick & Altmann (2019), OSF',
    links: [
      {
        label: 'Henseler, Yu, Schamberger, Hancock & Schuberth (2025), arXiv 2509.01292',
        url: 'https://arxiv.org/abs/2509.01292',
      },
      {
        label: 'Burgoyne, Hambrick & Altmann (2019), American Journal of Psychology 132(4)',
        url: 'https://doi.org/10.5406/amerjpsyc.132.4.0439',
      },
      { label: 'The data (OSF)', url: 'https://osf.io/ndquz/' },
      {
        label: 'Yu, Schuberth & Henseler (2023), Statistical Analysis and Data Mining 16(4)',
        url: 'https://doi.org/10.1002/sam.11608',
      },
      {
        label: 'Schuberth (2023), Psychological Methods 28(4)',
        url: 'https://doi.org/10.1037/met0000432',
      },
      {
        label: 'Rose, Wagner, Mayer & Nagengast (2019), Collabra: Psychology 5(1)',
        url: 'https://doi.org/10.1525/collabra.143',
      },
      {
        label: 'Grace & Bollen (2008), Environmental and Ecological Statistics 15(2)',
        url: 'https://doi.org/10.1007/s10651-007-0047-7',
      },
    ],
    description:
      'Fluid intelligence (Gf: letter sets, Raven) predicted by working memory capacity (WMC: operation and symmetry span), placekeeping errors (PE: UNRAVEL and LetterWheel sequence errors) and placekeeping response times (PR: their response times), each a composite of two components (N = 244 complete cases, standardised). Henseler, Yu, Schamberger, Hancock & Schuberth estimate it six ways with equal weights and three with free weights. The data are not distributed with the app (no licence stated): they are downloaded from OSF when the example opens. Opens its card on the Analyses tab.',
    shows:
      'Equal weights: every saturated specification gives the two-step paths, .157, −.261 and −.236; the one-step approach’s χ² = 29.14 on 7 df tests the equal weights. Free weights: the three H–O specifications agree, χ² = 24.44 on 14 df, paths .236, −.209 and −.292. The paper prints a phantom-variable SE of .000 for the UNRAVEL response-time weight; lavaan gives .176.',
    data: { package: 'lavaan', name: 'Burgoyne, Hambrick & Altmann (2019)', remote: BURGOYNE_DATA },
    constructs: [
      c('Gf', ['LetterSetTotal', 'RavenTotal']),
      c('WMC', ['OspanTotal', 'SspanTotal']),
      c('PE', ['uSErr_UNRAVELSequenceErrors', 'lSErr_LetterWheelSequenceErrors']),
      c('PR', ['uRT_UNRAVELResponseTime', 'lRT_LetterWheelResponseTime']),
    ],
    paths: [
      ['WMC', 'Gf'],
      ['PE', 'Gf'],
      ['PR', 'Gf'],
    ],
    panel: { kind: 'cbcomposites' },
    settings: CB('ML'),
  },
  {
    id: 'manymome-med',
    package: 'manymome',
    title: 'Simple mediation with covariates',
    source: 'manymome, ?data_med (PROCESS model 4)',
    links: [{ label: '?data_med', url: 'https://rdrr.io/cran/manymome/man/data_med.html' }],
    description:
      'x → m → y with control variables c1 and c2 (N = 100). The help page fits these equations with lavaan: a = 0.935, b = 0.785, indirect effect 0.733 (delta-method SE 0.236). Conditional process analysis estimates the same equations by least squares, which gives the same coefficients and indirect effect, with a percentile bootstrap interval (manymome) instead of the delta-method standard error.',
    shows:
      'The indirect effect x → m → y is 0.733, the product of a = 0.935 and b = 0.785, the same as the help page’s lavaan fit. Read its percentile bootstrap interval in place of the delta-method standard error (0.236).',
    data: { package: 'manymome', name: 'data_med' },
    constructs: [v('x'), v('m'), v('y'), v('c1', true), v('c2', true)],
    paths: [
      ['x', 'm'],
      ['m', 'y'],
      ['x', 'y'],
    ],
    processModel: 4,
    settings: CPA,
  },
  {
    id: 'manymome-modmed',
    package: 'manymome',
    title: 'First-stage moderated mediation',
    source: 'manymome, vignette “Moderated mediation with lm()” (data_med_mod_a; PROCESS model 7)',
    links: [
      {
        label: 'manymome: moderated mediation with lm()',
        url: 'https://sfcheung.github.io/manymome/articles/mome_lm.html',
      },
      { label: '?data_med_mod_a', url: 'https://rdrr.io/cran/manymome/man/data_med_mod_a.html' },
    ],
    description:
      'w moderates the x → m path, as in manymome’s vignette: lm(m ~ x*w + c1 + c2) and lm(y ~ m + x + c1 + c2), 100 bootstrap samples with seed 54532, w probed at its mean and one SD either side. Reproduces the vignette: conditional indirect effects 3.060, 2.136 and 1.212, index of moderated mediation 0.938 [0.178, 1.732]. (The help page’s lavaan model also regresses y on w.)',
    shows:
      'The indirect effect grows with w: 1.212, 2.136 and 3.060 at one SD below the mean, the mean and one SD above. The index of moderated mediation, 0.938 [0.178, 1.732], excludes zero, so the indirect effect depends on w; at one SD below, its interval [−0.288, 2.564] includes zero.',
    data: { package: 'manymome', name: 'data_med_mod_a' },
    constructs: [v('x'), v('w'), v('m'), v('y'), v('c1', true), v('c2', true)],
    paths: [
      ['x', 'm'],
      ['m', 'y'],
      ['x', 'y'],
    ],
    moderations: [['x', 'w', 'm']],
    processModel: 7,
    settings: { ...CPA, probe: 'meansd', bootSamples: 100, seed: 54532 },
  },
  {
    id: 'manymome-serial',
    package: 'manymome',
    title: 'Serial mediation',
    source: 'manymome, ?data_serial (PROCESS model 6)',
    links: [{ label: '?data_serial', url: 'https://rdrr.io/cran/manymome/man/data_serial.html' }],
    description:
      'x → m1 → m2 → y with covariates c1 and c2 (N = 100). The help page fits these equations with lavaan and prints the serial indirect effect, 0.180 (delta-method SE 0.09); conditional process analysis estimates them by least squares (the same coefficients and indirect effect) with percentile bootstrap intervals, and adds the other two indirect paths and the total.',
    shows:
      'The serial indirect effect x → m1 → m2 → y is 0.180, as the help page’s lavaan fit prints. Read its bootstrap interval beside those of the two other indirect paths and the total.',
    data: { package: 'manymome', name: 'data_serial' },
    constructs: [v('x'), v('m1'), v('m2'), v('y'), v('c1', true), v('c2', true)],
    paths: [
      ['x', 'm1'],
      ['x', 'm2'],
      ['m1', 'm2'],
      ['x', 'y'],
      ['m1', 'y'],
      ['m2', 'y'],
    ],
    processModel: 6,
    settings: CPA,
  },
  {
    id: 'plspm-rebus',
    package: 'plspm',
    title: 'REBUS-PLS: two hidden segments',
    source: 'plspm, ?it.reb (simdata)',
    links: [
      { label: '?it.reb', url: 'https://rdrr.io/cran/plspm/man/it.reb.html' },
      { label: '?rebus.test', url: 'https://rdrr.io/cran/plspm/man/rebus.test.html' },
      { label: '?simdata', url: 'https://rdrr.io/cran/plspm/man/simdata.html' },
    ],
    description:
      'Simulated customers (N = 400) in two segments: for one, satisfaction follows price; for the other, quality. The global model blurs them (GoF .49); REBUS-PLS recovers the segments (GQI .83). Opens its card on the Analyses tab.',
    shows:
      'The global model blurs the segments (GoF .49); REBUS finds two classes of 197 and 203 (GQI .83). In one, satisfaction follows price (path 0.91, quality 0.14); in the other, quality (0.91, price 0.11): the two simulated segments.',
    data: { package: 'plspm', name: 'simdata' },
    constructs: [
      f('Price', items('mv', 5)),
      f('Quality', items('mv', 5, 6)),
      f('Satisfaction', items('mv', 3, 11)),
    ],
    paths: [
      ['Price', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
    ],
    segmentation: { from: 2, to: 3 },
    expectedMessages: [
      {
        pattern: 'items of Price and Quality correlate with mixed signs',
        level: 'note',
        why: 'plspm’s simdata simulates Price and Quality as independent, so their items’ correlations have mixed signs; the note explains a blank HTMT cell, nothing more.',
      },
    ],
    // plspm()'s defaults: centroid scheme, tol = 1e-06, maxiter = 100 (no missing-value handling; simdata is complete).
    settings: { ...PLS('cSEM', false, 'centroid'), missing: 'casewise', stopExp: 6, maxIter: 100 },
  },
  {
    id: 'ivreg-kmenta',
    package: 'ivreg',
    title: 'Supply and demand: two-stage least squares',
    source: 'ivreg, ?ivreg (Kmenta)',
    links: [
      { label: '?ivreg', url: 'https://rdrr.io/cran/ivreg/man/ivreg.html' },
      { label: '?Kmenta', url: 'https://rdrr.io/cran/ivreg/man/Kmenta.html' },
    ],
    description:
      'Kmenta’s food market (20 years): demand Q on price P, which is endogenous (set by supply and demand together), with income D; farm price F and time A instrument the price. Weak-instrument, Wu–Hausman and Sargan tests. Opens its card on the Analyses tab.',
    shows:
      'Demand falls with price, −0.244 (SE 0.096), and rises with income, 0.314. The instruments are strong (weak-instrument test 88.0), Wu–Hausman rejects treating price as exogenous (11.42, p = 0.0038), and Sargan does not reject the overidentifying restriction (2.98, p = 0.084).',
    data: { package: 'ivreg', name: 'Kmenta' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'endo',
      method: 'iv',
      outcome: 'Q',
      endogenous: ['P'],
      exogenous: ['D'],
      instruments: ['F', 'A'],
    },
    settings: CB('ML'),
  },
  {
    id: 'rendo-copula',
    package: 'REndo',
    title: 'Gaussian copula: two endogenous regressors',
    source: 'REndo, ?copulaCorrection (dataCopCont2)',
    links: [
      { label: '?copulaCorrection', url: 'https://rdrr.io/cran/REndo/man/copulaCorrection.html' },
      { label: '?dataCopCont2', url: 'https://rdrr.io/cran/REndo/man/dataCopCont2.html' },
    ],
    description:
      'Simulated data (N = 2500) where P1 and P2 correlate with the error. The copula terms P* reveal the endogeneity without instruments and correct the coefficients (true values: P1 −1, P2 0.8); 10 bootstrap samples for the standard errors, as on the help page (num.boots = 10). REndo cannot run in the browser: its estimator is rewritten in R here and checked against REndo to ten digits. REndo’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'The corrected estimates, P1 −1.002 and P2 0.821, sit close to the true −1 and 0.8. Read the P* rows as the endogeneity terms; with only 10 bootstrap samples, as on the help page, the standard errors are rough.',
    data: { package: 'REndo', name: 'dataCopCont2', file: 'examples/rendo/dataCopCont2.csv' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'endo',
      method: 'copula',
      outcome: 'y',
      endogenous: ['P1', 'P2'],
      exogenous: ['X1', 'X2'],
    },
    settings: { ...CB('ML'), bootSamples: 10 },
  },
  {
    id: 'rendo-het',
    package: 'REndo',
    title: 'Instruments from heteroskedasticity (Lewbel)',
    source: 'REndo, ?hetErrorsIV (dataHetIV)',
    links: [
      { label: '?hetErrorsIV', url: 'https://rdrr.io/cran/REndo/man/hetErrorsIV.html' },
      { label: '?dataHetIV', url: 'https://rdrr.io/cran/REndo/man/dataHetIV.html' },
    ],
    description:
      'Simulated data (N = 2500): P is endogenous and no external instrument exists; the heteroskedastic errors of P on X1 and X2 build internal instruments (Lewbel 2012). REndo cannot run in the browser: its estimator is rewritten in R here and checked against REndo to ten digits. REndo’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'The estimate for P is −1.007 (SE 0.039), from instruments built out of the heteroskedastic errors of P on X1 and X2. The heteroskedasticity tests on the card check the condition the method needs.',
    data: { package: 'REndo', name: 'dataHetIV', file: 'examples/rendo/dataHetIV.csv' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'endo',
      method: 'het',
      outcome: 'y',
      endogenous: ['P'],
      exogenous: ['X1', 'X2'],
      hetRegressors: ['X1', 'X2'],
    },
    settings: CB('ML'),
  },
  {
    id: 'rendo-hm',
    package: 'REndo',
    title: 'Higher-moment instruments (Lewbel)',
    source: 'REndo, ?higherMomentsIV (dataHigherMoments)',
    links: [
      { label: '?higherMomentsIV', url: 'https://rdrr.io/cran/REndo/man/higherMomentsIV.html' },
      { label: '?dataHigherMoments', url: 'https://rdrr.io/cran/REndo/man/dataHigherMoments.html' },
    ],
    description:
      'Simulated data (N = 2500): instruments from products of de-meaned variables, as on the help page (gp with g = x², and yp). REndo cannot run in the browser: its estimator is rewritten in R here and checked against REndo to ten digits. REndo’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'With instruments built from higher moments of the data (gp with g = x², and yp), the estimate for P is −0.966 (SE 0.070): corrected for endogeneity without any external instrument.',
    data: {
      package: 'REndo',
      name: 'dataHigherMoments',
      file: 'examples/rendo/dataHigherMoments.csv',
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'endo',
      method: 'hm',
      outcome: 'y',
      endogenous: ['P'],
      exogenous: ['X1', 'X2'],
      hetRegressors: ['X1', 'X2'],
      hmTypes: ['gp', 'yp'],
    },
    settings: CB('ML'),
  },
  {
    id: 'rendo-liv',
    package: 'REndo',
    title: 'Latent instrumental variables',
    source: 'REndo, ?latentIV (dataLatentIV)',
    links: [
      { label: '?latentIV', url: 'https://rdrr.io/cran/REndo/man/latentIV.html' },
      { label: '?dataLatentIV', url: 'https://rdrr.io/cran/REndo/man/dataLatentIV.html' },
    ],
    description:
      'Simulated data (N = 2500): y on an endogenous P without any instrument. The latent IV model splits P into a hidden two-group instrument and an endogenous part (true slope −1). REndo cannot run in the browser: its estimator is rewritten in R here and checked against REndo (estimates to six digits). REndo’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'The slope of P is −1.046 (SE 0.049), close to the true −1, without any observed instrument. The other rows describe the hidden instrument: its two group means (3.77 and 8.54) and the probability of group 1 (0.19).',
    data: { package: 'REndo', name: 'dataLatentIV', file: 'examples/rendo/dataLatentIV.csv' },
    constructs: [],
    paths: [],
    panel: { kind: 'endo', method: 'liv', outcome: 'y', endogenous: ['P'], exogenous: [] },
    settings: CB('ML'),
  },
  {
    id: 'sampleselection-mroz',
    package: 'sampleSelection',
    title: 'Women’s wages: Heckman selection',
    source: 'sampleSelection, ?selection (Mroz87)',
    links: [
      { label: '?selection', url: 'https://rdrr.io/cran/sampleSelection/man/selection.html' },
      { label: '?Mroz87', url: 'https://rdrr.io/cran/sampleSelection/man/Mroz87.html' },
    ],
    description:
      'Mroz (1987): wages are observed only for the 428 of 753 women in the labour force. As on the help page: kids = any child under 18 (kids5 + kids618 > 0), a probit for participation on age, age², family income, kids and education, and the wage equation on experience, experience², education and city, corrected for selection. Heckman’s two-step estimates (the help page’s heckit()); switch to maximum likelihood for its selection() fit. Opens its card on the Analyses tab.',
    shows:
      'Of 753 women, 428 have an observed wage. Read the participation probit first, then the wage equation corrected for selection; the inverse Mills ratio term carries the correction, and switching to maximum likelihood gives the help page’s selection() estimates.',
    data: { package: 'sampleSelection', name: 'Mroz87' },
    constructs: [],
    paths: [],
    computed: [
      { name: 'kids', expr: 'kids5 + kids618 > 0' },
      { name: 'age2', expr: 'age^2' },
      { name: 'exper2', expr: 'exper^2' },
    ],
    panel: {
      kind: 'endo',
      method: 'heckman',
      outcome: 'wage',
      exogenous: ['exper', 'exper2', 'educ', 'city'],
      selection: { outcome: 'lfp', regressors: ['age', 'age2', 'faminc', 'kids', 'educ'] },
      heckmanMethod: '2step',
    },
    settings: CB('ML'),
  },
  {
    id: 'rsa-motcon',
    package: 'RSA',
    title: 'Motive congruence: response surface',
    source: 'RSA, ?RSA (motcon)',
    links: [
      { label: '?RSA', url: 'https://rdrr.io/cran/RSA/man/RSA.html' },
      { label: '?motcon', url: 'https://rdrr.io/cran/RSA/man/motcon.html' },
      { label: 'Shanock et al. (2010)', url: 'https://doi.org/10.1007/s10869-010-9183-4' },
    ],
    description:
      'Does it matter whether explicit and implicit power motives match (N = 84)? Polynomial regression of positive affect on both motives, read along the lines of congruence and incongruence — the analysis of Schaarschmidt, Stol & Fitzgerald (EJIS 2025) on identification imbalance. RSA’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'Positive affect rises along the line of congruence, where both motives grow together: a1 = 0.555 (SE 0.136). The curvature across the line of incongruence, a4 = −0.294 (SE 0.166), is within two standard errors of zero, so a mismatch of the motives is not clearly harmful here.',
    data: { package: 'RSA', name: 'motcon', file: 'examples/rsa/motcon.csv' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'rsa',
      outcome: 'postVA',
      x: 'ePow',
      y: 'iPow',
      controls: [],
      estimation: 'MLR',
      center: 'none',
    },
    settings: CB('ML'),
  },
  {
    id: 'psych-bfi',
    package: 'psych',
    title: 'Big Five personality items: exploratory factor analysis',
    source: 'psych, ?bfi and ?fa (Revelle)',
    links: [
      { label: '?fa', url: 'https://rdrr.io/cran/psych/man/fa.html' },
      { label: '?fa.parallel', url: 'https://rdrr.io/cran/psych/man/fa.parallel.html' },
      { label: '?bfi', url: 'https://rdrr.io/cran/psych/man/bfi.html' },
    ],
    description:
      '25 self-report items of the Big Five (agreeableness, conscientiousness, extraversion, neuroticism, openness) from 2800 people. Parallel analysis, MAP and a five-factor minimum-residual solution with oblimin rotation; Build model turns it into five correlated factors for a CFA. Opens its card on the Analyses tab.',
    shows:
      'The data suit factor analysis (KMO 0.85), and MAP points to five factors, though six eigenvalues exceed 1. Read the pattern loadings and factor correlations of the five-factor solution (RMSEA 0.056); Build model turns it into a CFA.',
    data: { package: 'psych', name: 'bfi' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'efa',
      vars: [
        'A1',
        'A2',
        'A3',
        'A4',
        'A5',
        'C1',
        'C2',
        'C3',
        'C4',
        'C5',
        'E1',
        'E2',
        'E3',
        'E4',
        'E5',
        'N1',
        'N2',
        'N3',
        'N4',
        'N5',
        'O1',
        'O2',
        'O3',
        'O4',
        'O5',
      ],
      method: 'minres',
      criterion: 'fixed',
      nfactors: 5,
      rotation: 'oblimin',
      parallel: 20,
    },
    settings: CB('ML'),
  },
  {
    id: 'psych-harman5',
    package: 'psych',
    title: 'Socio-economic variables: principal components',
    source: 'psych, ?principal (Harman.5)',
    links: [
      { label: '?principal', url: 'https://rdrr.io/cran/psych/man/principal.html' },
      { label: '?Harman.5', url: 'https://rdrr.io/cran/psych/man/Harman.html' },
    ],
    description:
      'Harman’s five socio-economic variables for 12 census tracts (population, schooling, employment, professional services, house value): two principal components with varimax rotation, as on the help page. Opens its card on the Analyses tab.',
    shows:
      'Two components explain 0.934 of the variance. Schooling (0.94), house value (0.97) and professional services (0.83) load on one, population (0.99) and employment (0.98) on the other; professional services also loads 0.45 on the second.',
    data: { package: 'psych', name: 'Harman.5' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'efa',
      vars: ['population', 'schooling', 'employment', 'professional', 'housevalue'],
      method: 'pca',
      criterion: 'fixed',
      nfactors: 2,
      rotation: 'varimax',
      parallel: 0,
    },
    settings: CB('ML'),
  },
  {
    id: 'nca-example',
    package: 'NCA',
    title: 'Necessary conditions for innovation',
    source: 'NCA, ?nca_analysis (nca.example)',
    links: [
      { label: '?nca_analysis', url: 'https://rdrr.io/cran/NCA/man/nca_analysis.html' },
      { label: '?nca.example', url: 'https://rdrr.io/cran/NCA/man/nca.example.html' },
      { label: 'Dul (2016)', url: 'https://doi.org/10.1177/1094428115584005' },
    ],
    description:
      'Are individualism and risk taking necessary for innovation performance (28 countries)? Ceiling lines, effect sizes and bottleneck tables, as nca_analysis(data, c(1, 2), 3) on the help page (no permutation test; set permutations on the card for one). The card computes the two ceiling envelopment lines, CE-FDH and CR-FDH; nca_analysis’s default also draws an OLS regression line for comparison, which the card does not show. NCA cannot run in the browser: its estimators are rewritten in R here and checked against NCA. NCA’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'In the effect-size table, Individualism’s CE-FDH effect size is 0.4155, the value nca_analysis prints. An effect size is the share of the scatter plot the ceiling line leaves empty: the larger it is, the more high innovation performance requires the condition. The bottleneck table reads the same lines as the level of each condition needed for a given level of innovation.',
    data: { package: 'NCA', name: 'nca.example', file: 'examples/nca/nca_example.csv' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'nca',
      x: ['Individualism', 'Risk taking'],
      y: 'Innovation performance',
      permutations: 0,
    },
    settings: CB('ML'),
  },
  {
    id: 'nca-difference-contrast',
    package: 'NCA',
    title: 'Is goodwill or competence trust more necessary for innovation?',
    source: 'NCA, ?nca_difference; Dul (2027), “Advanced functions” (nca.example2)',
    links: [
      { label: '?nca_difference', url: 'https://rdrr.io/cran/NCA/man/nca_difference.html' },
      { label: '?nca.example2', url: 'https://rdrr.io/cran/NCA/man/nca.example2.html' },
      {
        label: 'Dul (2027)',
        url: 'https://www.routledge.com/Necessary-Condition-Analysis-NCA-Principles-and-Application/Dul/p/book/9781032554471',
      },
    ],
    description:
      'Two conditions for the innovation of 48 buyer-supplier relations: is the CE-FDH effect size of competence trust larger than that of goodwill trust? As the contrast test in Dul (2027): the data min-max normalised to 0–1, so both conditions share the unit square as their scope, then 1000 permutations that swap the two conditions within cases at random, after set.seed(123), drawn as NCA 5.0 (the version of the book’s output; choose NCA 5.1 on the card for the current package). Change Compare to test two groups or two measurements. NCA cannot run in the browser: the test is rewritten in R here and checked against NCA 5.0.2 and 5.1.0. NCA’s data, shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'Goodwill trust 0.31, competence trust 0.32: a difference of 0.01 with p = .128, the values the book prints. A p this large means a difference of this size often appears by chance when the two conditions are swapped at random, so the data do not show one condition to be more necessary than the other.',
    data: { package: 'NCA', name: 'nca.example2', file: 'examples/nca/nca_example2.csv' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'ncadiff',
      type: 'contrast',
      x1: 'Goodwill trust',
      x2: 'Competence trust',
      y1: 'Innovation',
      ceilings: ['ce_fdh'],
      scope: 'normalized',
      permutations: 1000,
      seed: 123,
      seeds: 'nca5.0',
    },
    settings: CB('ML'),
  },
  {
    id: 'nca-power-book',
    package: 'NCA',
    title: 'How likely is NCA to detect a necessary condition with 50 cases?',
    source: 'NCA, ?nca_power; Dul (2027), “Advanced functions”',
    links: [
      { label: '?nca_power', url: 'https://rdrr.io/cran/NCA/man/nca_power.html' },
      {
        label: 'Dul (2027)',
        url: 'https://www.routledge.com/Necessary-Condition-Analysis-NCA-Principles-and-Application/Dul/p/book/9781032554471',
      },
    ],
    description:
      'The power analysis in Dul (2027): 100 simulated samples of 50 cases, each drawn from a population in which X is necessary for Y with effect size 0.2 (a straight ceiling with slope 1 on the unit square), each tested with 200 permutations (CE-FDH, threshold .05), after set.seed(123). Power is the share of samples in which the test finds the condition. No data are needed: nca.example2 is only loaded as the project’s dataset. NCA cannot run in the browser: nca_power is rewritten in R here and checked against NCA 5.0.2 and 5.1.0. Opens its card on the Analyses tab.',
    shows:
      'Power 0.98, the value the book prints: with 50 cases, an effect size of 0.2 is found in 98 of 100 samples. Enter several sample sizes or effect sizes, separated by commas, to see how power changes.',
    data: { package: 'NCA', name: 'nca.example2', file: 'examples/nca/nca_example2.csv' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'ncapower',
      n: '50',
      effect: '0.2',
      slope: '1',
      ceilings: ['ce_fdh'],
      threshold: 0.05,
      replications: 100,
      permutations: 200,
      seed: 123,
    },
    settings: CB('ML'),
  },
  {
    id: 'matchit-lalonde',
    package: 'MatchIt',
    title: 'Job training: propensity score matching',
    source: 'MatchIt, vignette “MatchIt: Getting Started” (lalonde)',
    links: [
      {
        label: 'MatchIt: Getting Started',
        url: 'https://kosukeimai.github.io/MatchIt/articles/MatchIt.html',
      },
      { label: '?matchit', url: 'https://rdrr.io/cran/MatchIt/man/matchit.html' },
      { label: '?lalonde', url: 'https://rdrr.io/cran/MatchIt/man/lalonde.html' },
    ],
    description:
      'Lalonde (1986): did a job-training programme raise 1978 earnings? As in MatchIt’s “Getting started” vignette: the 185 trainees and 429 non-participants fully matched on a probit propensity score from age, education, race, marital status, degree and earlier earnings, then the outcome model with the covariates and their interactions with treatment, averaged over the trainees by g-computation, standard errors clustered by matched set. The vignette’s code gives $1977 (SE 704) with the packages here (MatchIt 4.8.1, optmatch 0.10.8, marginaleffects 1.0.0), which the card reproduces exactly; its text cites $2114 (SE 646), written for earlier versions (it does not print that output). Choose Nearest neighbour to see the vignette’s first attempt, which leaves race imbalanced. Opens its card on the Analyses tab.',
    shows:
      'The effect on the trainees: $1977 (SE 704), the vignette’s code run with these package versions. Read it as the extra 1978 earnings of trainees over comparable non-participants; check the balance table first, since the estimate holds only if the matched groups agree on the covariates (with Nearest neighbour they do not on race).',
    data: { package: 'MatchIt', name: 'lalonde' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'match',
      treatment: 'treat',
      covariates: ['age', 'educ', 'race', 'married', 'nodegree', 're74', 're75'],
      outcome: 're78',
      method: 'full',
      distance: 'glm',
      link: 'probit',
      estimand: 'ATT',
      matchEffect: 'dr',
    },
    settings: CB('ML'),
  },
  {
    id: 'plspm-fimix',
    package: 'plspm',
    title: 'FIMIX-PLS: the same hidden segments',
    source: 'plspm simdata; FIMIX-PLS with flexmix (Sarstedt et al. 2011)',
    links: [
      { label: '?simdata', url: 'https://rdrr.io/cran/plspm/man/simdata.html' },
      { label: 'flexmix', url: 'https://rdrr.io/cran/flexmix/man/flexmix.html' },
      { label: 'Sarstedt et al. (2011)', url: 'https://doi.org/10.1007/BF03396886' },
    ],
    description:
      'The two simulated customer segments again, found by a finite mixture of the structural model (FIMIX-PLS; Sarstedt et al. 2011): no package documents this analysis on simdata, so it is the app’s FIMIX-PLS (flexmix’s mixture of regressions on the cSEM construct scores, ten starts per number of segments), checked against flexmix run directly on the same scores. BIC points to two segments with price-driven and quality-driven satisfaction. Opens its card on the Analyses tab.',
    shows:
      'In the segment table, BIC is lowest at two segments, the number the data were simulated with. Compare the two segments’ path coefficients: in one, satisfaction follows price, in the other, quality.',
    data: { package: 'plspm', name: 'simdata' },
    constructs: [
      f('Price', items('mv', 5)),
      f('Quality', items('mv', 5, 6)),
      f('Satisfaction', items('mv', 3, 11)),
    ],
    paths: [
      ['Price', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
    ],
    segmentation: { method: 'fimix' },
    settings: { ...PLS('cSEM', false, 'path'), missing: 'casewise' },
    expectedMessages: [
      {
        pattern: 'items of Price and Quality correlate with mixed signs',
        level: 'note',
        why: 'plspm’s simdata simulates Price and Quality as independent, so their items’ correlations have mixed signs; the note explains a blank HTMT cell, nothing more.',
      },
    ],
  },
  {
    id: 'ltm-lsat',
    package: 'ltm',
    title: 'LSAT: Rasch model',
    source: 'ltm, ?rasch',
    links: [
      { label: '?rasch', url: 'https://rdrr.io/cran/ltm/man/rasch.html' },
      { label: '?LSAT', url: 'https://rdrr.io/cran/ltm/man/LSAT.html' },
    ],
    description:
      'Five binary items of the Law School Admission Test (N = 1000), Bock & Lieberman (1970): item difficulties and a common discrimination. Opens its card on the Analyses tab.',
    shows:
      'The log-likelihood is −2466.9376, as ltm’s rasch() gives in desktop R. Read the item difficulties: a higher difficulty means an item needs more ability to be answered correctly; all five items share one discrimination, the Rasch model’s defining assumption.',
    data: { package: 'ltm', name: 'LSAT' },
    constructs: [],
    paths: [],
    panel: { kind: 'irt', items: items('Item ', 5), model: 'rasch' },
    settings: CB('ML'),
  },
  {
    id: 'ltm-science',
    package: 'ltm',
    title: 'Attitudes to science: graded response',
    source: 'ltm, ?grm',
    links: [
      { label: '?grm', url: 'https://rdrr.io/cran/ltm/man/grm.html' },
      { label: '?Science', url: 'https://rdrr.io/cran/ltm/man/Science.html' },
    ],
    description:
      'Four four-category Likert items from the 1992 Eurobarometer (N = 392), coded 1 = strongly disagree to 4 = strongly agree: thresholds and discriminations (Samejima). Opens its card on the Analyses tab.',
    shows:
      'Each item gets its own discrimination and three thresholds. A threshold is the point on the attitude scale where a respondent becomes more likely to choose the next higher category; a larger discrimination means the item separates people with different attitudes more sharply.',
    data: { package: 'ltm', name: 'Science' },
    constructs: [],
    paths: [],
    panel: { kind: 'irt', items: ['Comfort', 'Work', 'Future', 'Benefit'], model: 'grm' },
    settings: CB('ML'),
  },
  {
    id: 'polca-carcinoma',
    package: 'poLCA',
    title: 'Pathologists’ ratings: latent classes',
    source: 'poLCA, ?carcinoma',
    links: [
      { label: '?carcinoma', url: 'https://rdrr.io/cran/poLCA/man/carcinoma.html' },
      { label: '?poLCA', url: 'https://rdrr.io/cran/poLCA/man/poLCA.html' },
    ],
    description:
      'Seven pathologists rating 118 slides for carcinoma (Agresti 2002): two to four latent classes compared by BIC and entropy. Reproduces the help page’s log-likelihoods (−317.2568, −293.7050, −289.2858); the card runs every class number from 10 starts with up to 5000 iterations, as the help page does for four classes. Opens its card on the Analyses tab.',
    shows:
      'The log-likelihoods of two, three and four classes are −317.2568, −293.7050 and −289.2858, as on the help page. Choose the number of classes by BIC (the lowest is preferred), then read the class profiles: how likely each pathologist is to rate a slide as carcinoma in each class; entropy says how cleanly slides are assigned.',
    data: { package: 'poLCA', name: 'carcinoma' },
    constructs: [],
    paths: [],
    panel: { kind: 'lca', items: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], from: 2, to: 4 },
    settings: CB('ML'),
  },
  {
    id: 'polca-values',
    package: 'poLCA',
    title: 'Universalistic and particularistic values',
    source: 'poLCA, ?values',
    links: [{ label: '?values', url: 'https://rdrr.io/cran/poLCA/man/values.html' }],
    description:
      'Four dilemmas answered by 216 respondents (Stouffer & Toby 1951): the classic one- to three-class comparison. Reproduces the help page’s log-likelihoods (−543.6498, −504.4677, −503.3011). Opens its card on the Analyses tab.',
    shows:
      'The log-likelihoods of one, two and three classes are −543.6498, −504.4677 and −503.3011, as on the help page. The step from one to two classes improves the fit far more than the step to three; compare BIC to choose, then read each class’s probabilities of answering the four dilemmas universalistically or particularistically.',
    data: { package: 'poLCA', name: 'values' },
    constructs: [],
    paths: [],
    panel: { kind: 'lca', items: ['A', 'B', 'C', 'D'], from: 1, to: 3 },
    settings: CB('ML'),
  },
  {
    id: 'lme4-sleepstudy',
    package: 'lme4',
    title: 'Sleep deprivation: random slopes',
    source: 'lme4, ?lmer (sleepstudy)',
    links: [
      { label: '?lmer', url: 'https://rdrr.io/cran/lme4/man/lmer.html' },
      { label: '?sleepstudy', url: 'https://rdrr.io/cran/lme4/man/sleepstudy.html' },
      { label: 'lmerTest', url: 'https://rdrr.io/cran/lmerTest/man/lmer.html' },
    ],
    description:
      'Reaction times of 18 people over ten days of sleep deprivation (Belenky et al. 2003): each person has their own baseline and their own slowing per day, Reaction ~ Days + (Days | Subject). Opens its card on the Analyses tab.',
    shows:
      'The fixed effect of Days is 10.4673, as ?lmer’s fixef(fm1): on average, reaction time grows by that much per day without sleep, across the 18 people. The random-effect variances show how much people differ in their baseline and in their daily slowing.',
    data: { package: 'lme4', name: 'sleepstudy' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'Reaction',
      predictors: ['Days'],
      cluster: 'Subject',
      slopes: ['Days'],
      center: 'none',
      estimation: 'REML',
    },
    settings: CB('ML'),
  },
  {
    id: 'nlme-hsb-null',
    package: 'nlme',
    title: 'HSB: how much do schools differ? (empty model, ICC)',
    source: 'nlme, ?MathAchieve; Raudenbush & Bryk (2002)',
    links: [
      { label: '?MathAchieve', url: 'https://rdrr.io/cran/nlme/man/MathAchieve.html' },
      {
        label: 'Raudenbush & Bryk (2002)',
        url: 'https://us.sagepub.com/en-us/nam/hierarchical-linear-models/book9230',
      },
    ],
    description:
      'Mathematics achievement of 7,185 students in 160 US high schools (High School and Beyond, as in Raudenbush & Bryk 2002; nlme’s MathAchieve): MathAch by students’ socio-economic status SES, students clustered in schools. The empty model, MathAch ~ 1 + (1 | School) by REML: the first step of a multilevel analysis. Opens its card on the Analyses tab.',
    shows:
      'The grand mean is 12.637, the variance between schools 8.614 and within them 39.148, as Raudenbush & Bryk print: an intraclass correlation of .18, so 18% of the differences in achievement lie between schools. Lee & Hancock’s (2026) test agrees: the ICC’s upper 90% limit, .207, is far above the negligible bound of .002. How to model it depends on the question, the next examples show (McNeish, Stapleton & Silverman 2017).',
    data: { package: 'nlme', name: 'MathAchieve' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'MathAch',
      predictors: [],
      cluster: 'School',
      slopes: [],
      center: 'none',
      estimation: 'REML',
    },
    tags: ['Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'survey-apistrat-strata',
    package: 'survey',
    title: 'A stratified survey sample: California schools (survey’s apistrat)',
    source: 'survey, ?api and ?svyglm; lavaan.survey’s method (Oberski 2014)',
    links: [
      { label: '?api', url: 'https://rdrr.io/cran/survey/man/api.html' },
      { label: '?svyglm', url: 'https://rdrr.io/cran/survey/man/svyglm.html' },
      {
        label: 'Oberski (2014), Journal of Statistical Software',
        url: 'https://doi.org/10.18637/jss.v057.i01',
      },
    ],
    description:
      'The survey package’s stratified random sample of 200 California schools: strata by school type (elementary, middle, high; stype) with sampling weights (pw). Its documented regression, api00 ~ ell + meals + mobility (academic performance on the shares of English-language learners, of pupils on subsidised meals and of new pupils), drawn as a path model with the design set under Survey strata and Sampling weights (Mplus TYPE = COMPLEX with STRATIFICATION). The model is fitted to design-based means and covariances with design-based standard errors, as lavaan.survey does; checked against lavaan.survey and svyglm in desktop R (scripts/validation/survey.R).',
    shows:
      'The coefficients are svyglm’s (ell −0.481, meals −3.142, mobility 0.226) and so are their standard errors up to the factor √(n / (n − 1)) (0.400, 0.290 and 0.405 against svyglm’s 0.398, 0.288 and 0.403): only meals clearly matters. Without the design the same model gives other estimates, the unweighted ones.',
    data: { package: 'survey', name: 'apistrat' },
    constructs: [v('api00'), v('ell'), v('meals'), v('mobility')],
    paths: [
      ['ell', 'api00'],
      ['meals', 'api00'],
      ['mobility', 'api00'],
    ],
    correlations: [
      ['ell', 'meals', 'construct'],
      ['ell', 'mobility', 'construct'],
      ['meals', 'mobility', 'construct'],
    ],
    design: { strata: 'stype', weights: 'pw' },
    tags: ['Survey data'],
    expectedMessages: [
      {
        pattern: 'The survey design is taken into account by MLM',
        level: 'note',
        why: 'The example’s survey design (strata and weights) is used: the note says how, it is not a problem.',
      },
    ],
    settings: CB('ML'),
  },
  {
    id: 'lee-hancock-icc-negligible',
    package: 'lavaan',
    title:
      'Do I even need a multilevel model? The ICC’s negligible-effect test (Lee & Hancock 2026)',
    source:
      'Lee & Hancock (2026), negligible effect significance testing for the ICC, on lavaan’s Demo.twolevel',
    links: [
      {
        label: 'Lee & Hancock (2026), Journal of Educational and Behavioral Statistics',
        url: 'https://doi.org/10.3102/10769986261478956',
      },
      { label: 'Preprint, arXiv 2608.02535', url: 'https://arxiv.org/abs/2608.02535' },
      { label: '?Demo.twolevel', url: 'https://rdrr.io/cran/lavaan/man/Demo.twolevel.html' },
    ],
    description:
      'lavaan’s simulated two-level data: 2,500 cases in 200 clusters. x1 is one of its within-level covariates, so its clusters should hardly differ. The empty model, x1 ~ 1 + (1 | cluster), by REML, with Lee & Hancock’s test that the ICC is negligible: the upper limit of its 90% interval from the one-way ANOVA’s F against the ICC at which ignoring the clusters would raise sampling variances by 10% (a design effect of 1.1). Checked against the paper’s own R code (Appendix C) run in desktop R. Opens its card on the Analyses tab.',
    shows:
      'The ICC is 0 (a singular fit), but a point estimate decides nothing. The test does: F = 0.920 on 199 and 2,300 df, the ICC’s upper 90% limit .0080, below the bound (1.1 − 1) / (12.5 − 1) = .0087, so the clustering is shown to be negligible and single-level analyses of x1 lose little. Compare the High School and Beyond example, whose ICC of .18 needs the multilevel model.',
    data: { package: 'lavaan', name: 'Demo.twolevel' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'x1',
      predictors: [],
      cluster: 'cluster',
      slopes: [],
      center: 'none',
      estimation: 'REML',
    },
    tags: ['Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'nlme-hsb-random',
    package: 'nlme',
    title: 'HSB: a random intercept for schools',
    source: 'nlme, ?MathAchieve; McNeish & Kelley (2019)',
    links: [
      { label: '?MathAchieve', url: 'https://rdrr.io/cran/nlme/man/MathAchieve.html' },
      {
        label: 'Raudenbush & Bryk (2002)',
        url: 'https://us.sagepub.com/en-us/nam/hierarchical-linear-models/book9230',
      },
      { label: 'McNeish & Kelley (2019)', url: 'https://doi.org/10.1037/met0000182' },
    ],
    description:
      'Mathematics achievement of 7,185 students in 160 US high schools (High School and Beyond, as in Raudenbush & Bryk 2002; nlme’s MathAchieve): MathAch by students’ socio-economic status SES, students clustered in schools. MathAch ~ SES + (1 | School) by REML: a random intercept per school, SES uncentred. Compare it with the cluster-robust regression, the fixed-effects regression and the within/between model of the same data. Opens its card on the Analyses tab.',
    shows:
      'The slope of SES is 2.390 (SE 0.106): a blend of the slope within schools (2.191, the fixed-effects and within/between examples) and between them, weighted by how much the schools differ. It answers neither question cleanly; centring SES within schools separates the two (McNeish & Kelley 2019; Curran & Bauer 2011).',
    data: { package: 'nlme', name: 'MathAchieve' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'MathAch',
      predictors: ['SES'],
      cluster: 'School',
      slopes: [],
      center: 'none',
      estimation: 'REML',
    },
    tags: ['Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'nlme-hsb-cluster-robust',
    package: 'nlme',
    title: 'HSB: ordinary regression with cluster-robust standard errors',
    source: 'nlme, ?MathAchieve; McNeish, Stapleton & Silverman (2017)',
    links: [
      { label: '?MathAchieve', url: 'https://rdrr.io/cran/nlme/man/MathAchieve.html' },
      {
        label: 'Raudenbush & Bryk (2002)',
        url: 'https://us.sagepub.com/en-us/nam/hierarchical-linear-models/book9230',
      },
      { label: 'McNeish, Stapleton & Silverman (2017)', url: 'https://doi.org/10.1037/met0000078' },
    ],
    description:
      'Mathematics achievement of 7,185 students in 160 US high schools (High School and Beyond, as in Raudenbush & Bryk 2002; nlme’s MathAchieve): MathAch by students’ socio-economic status SES, students clustered in schools. MathAch ~ SES by least squares, the standard errors clustered by school (sandwich’s vcovCL): the clustering treated as a nuisance for the standard errors, not modelled. Opens its card on the Analyses tab.',
    shows:
      'The slope of SES is 3.184 with a cluster-robust SE of 0.133, against 0.097 if the clustering is ignored: the correction McNeish, Stapleton & Silverman (2017) argue is often all a question about the overall effect needs. The slope itself is the total effect, within and between schools together; the within/between example splits it.',
    data: { package: 'nlme', name: 'MathAchieve' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'MathAch',
      predictors: ['SES'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'cluster',
      cluster: 'School',
    },
    tags: ['Multilevel', 'Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'mcneish2017-religion-gee',
    package: 'stats',
    title:
      'Religious attendance in 59 countries: logistic regression with cluster-robust standard errors',
    source:
      'McNeish, Stapleton & Silverman (2017), Psychological Methods 22(1), Table 7; data of Snijders & Bosker (2012)',
    links: [
      { label: 'McNeish, Stapleton & Silverman (2017)', url: 'https://doi.org/10.1037/met0000078' },
      {
        label: 'Snijders & Bosker (2012), Multilevel Analysis, 2nd ed., Sections 17.2–3 (the data)',
        url: 'https://www.stats.ox.ac.uk/~snijders/mlbook.htm',
      },
      {
        label: 'Ruiter & van Tubergen (2009), American Journal of Sociology 115(3)',
        url: 'https://doi.org/10.1086/603536',
      },
    ],
    description:
      '135,508 people in 59 countries (World Values Survey and European Values Study, as Ruiter & van Tubergen 2009 and Snijders & Bosker 2012 use them; Turkey’s 1,103 left out, as in McNeish et al.’s N): whether a person attends religious services at least weekly, by sex, income, education (the age at which the person left school), marital status and their country’s Gini index, tertiary enrolment and urbanisation, with two interactions of sex. The predictors but sex, income and marital status are grand-mean centred (the _c columns). The data are not distributed with the app (no licence stated): they are downloaded from the book’s site when the example opens. glm(binomial) with the standard errors clustered by country (sandwich’s vcovCL): the estimates of a GEE with an independent working correlation, population-averaged. Opens its card on the Analyses tab.',
    shows:
      'Table 7’s GEE column to its printed decimals: the intercept −1.46 (SE .148 printed, .149 here), female .39, divorced −.63, widowed .29, education −.05 with SE .022; the clustered SEs are 2.5 to 5.5 times the naive ones for the person-level predictors (female .040 against .014). Widowed is .283, printed .29. The coefficients are population-averaged, so they are smaller than the HLM example’s cluster-specific ones (female .39 against .46).',
    data: {
      package: 'stats',
      name: 'Snijders & Bosker (2012), religious attendance',
      remote: RELIGION_DATA,
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'regression',
      family: 'binomial',
      link: 'logit',
      outcome: 'religiousattendance',
      predictors: [
        'FEMALE',
        'gini_c',
        'tertiaryschoolenrollment_c',
        'urbanization_c',
        'educationallevel_c',
        'income',
        'SINGLE',
        'DIVORCED',
        'widowed',
      ],
      categorical: [],
      interactions: [
        ['FEMALE', 'gini_c'],
        ['FEMALE', 'educationallevel_c'],
      ],
      trials: '',
      weights: '',
      se: 'cluster',
      cluster: 'COUNTRY',
    },
    tags: ['Multilevel', 'Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'mcneish2017-religion-hlm',
    package: 'GLMMadaptive',
    title: 'Religious attendance in 59 countries: multilevel logistic regression',
    source:
      'McNeish, Stapleton & Silverman (2017), Psychological Methods 22(1), Table 7; data of Snijders & Bosker (2012)',
    links: [
      { label: 'McNeish, Stapleton & Silverman (2017)', url: 'https://doi.org/10.1037/met0000078' },
      {
        label: 'Snijders & Bosker (2012), Multilevel Analysis, 2nd ed., Sections 17.2–3 (the data)',
        url: 'https://www.stats.ox.ac.uk/~snijders/mlbook.htm',
      },
      {
        label: 'Ruiter & van Tubergen (2009), American Journal of Sociology 115(3)',
        url: 'https://doi.org/10.1086/603536',
      },
    ],
    description:
      '135,508 people in 59 countries (World Values Survey and European Values Study, as Ruiter & van Tubergen 2009 and Snijders & Bosker 2012 use them; Turkey’s 1,103 left out, as in McNeish et al.’s N): whether a person attends religious services at least weekly, by sex, income, education (the age at which the person left school), marital status and their country’s Gini index, tertiary enrolment and urbanisation, with two interactions of sex. The predictors but sex, income and marital status are grand-mean centred (the _c columns). The data are not distributed with the app (no licence stated): they are downloaded from the book’s site when the example opens. A random intercept and random slopes of sex and income per country, uncorrelated (SAS’s TYPE = VC, as McNeish et al. chose), by maximum likelihood with the Laplace approximation (lme4’s glmer): cluster-specific coefficients. Opens its card on the Analyses tab.',
    shows:
      'Table 7’s HLM column by the Laplace approximation: every slope and its SE to the printed decimals (female .46, SE .044; widowed .46; female × education −.04) and the slope variances of sex and income (.088 and .014). Not reproduced: the intercept, −1.73 against −1.81, and its variance, 1.59 against 1.49 (10-point quadrature gives −1.70 and 1.64). The coefficients are cluster-specific, larger than the GEE example’s population-averaged ones.',
    data: {
      package: 'GLMMadaptive',
      name: 'Snijders & Bosker (2012), religious attendance',
      remote: RELIGION_DATA,
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'glmm',
      layout: 'long',
      outcome: 'religiousattendance',
      cluster: 'COUNTRY',
      occasions: [],
      times: [],
      predictors: [
        'FEMALE',
        'gini_c',
        'tertiaryschoolenrollment_c',
        'urbanization_c',
        'educationallevel_c',
        'income',
        'SINGLE',
        'DIVORCED',
        'widowed',
      ],
      categorical: [],
      interactions: [
        ['FEMALE', 'gini_c'],
        ['FEMALE', 'educationallevel_c'],
      ],
      slopes: ['FEMALE', 'income'],
      uncorrelated: true,
      family: 'binomial',
      ziPredictors: [],
      ziRandom: false,
      quadrature: 11,
      robust: false,
      engine: 'glmer',
    },
    tags: ['Multilevel', 'Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'glmmtmb-salamanders',
    package: 'glmmTMB',
    title: 'Salamanders in streams: zero-inflated negative binomial with a dispersion model',
    source: 'glmmTMB, ?Salamanders; Brooks et al. (2017), The R Journal 9(2)',
    links: [
      { label: 'Brooks et al. (2017), The R Journal', url: 'https://doi.org/10.32614/RJ-2017-066' },
      { label: '?Salamanders', url: 'https://rdrr.io/cran/glmmTMB/man/Salamanders.html' },
      { label: '?glmmTMB', url: 'https://rdrr.io/cran/glmmTMB/man/glmmTMB.html' },
    ],
    description:
      'glmmTMB’s Salamanders data (Price et al. 2016): counts of salamanders in 644 surveys of 23 streams in Appalachia, some affected by mountaintop coal mining. The model Brooks et al. (2017) print in their article: a negative binomial count by mining with a random intercept per stream, the probability of an excess zero by mining, and the dispersion (log θ) by the day of the year, by the Laplace approximation (glmmTMB). Opens its card on the Analyses tab.',
    shows:
      'As printed in the article: streams not mined have more salamanders (1.424, SE 0.365, log scale) and fewer excess zeros (−2.244, SE 0.745); overdispersion grows over the season (DOY −0.395, SE 0.154, on log θ); the streams’ variance 0.134; AIC 1735.',
    data: { package: 'glmmTMB', name: 'Salamanders' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'glmm',
      layout: 'long',
      outcome: 'count',
      cluster: 'site',
      occasions: [],
      times: [],
      predictors: ['mined'],
      categorical: ['mined'],
      slopes: [],
      family: 'zinb',
      ziPredictors: ['mined'],
      ziRandom: false,
      quadrature: 11,
      robust: false,
      engine: 'glmmTMB',
      dispPredictors: ['DOY'],
    },
    tags: ['Multilevel', 'Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'nlme-hsb-fixed-effects',
    package: 'nlme',
    title: 'HSB: school fixed effects',
    source: 'nlme, ?MathAchieve; McNeish & Kelley (2019)',
    links: [
      { label: '?MathAchieve', url: 'https://rdrr.io/cran/nlme/man/MathAchieve.html' },
      {
        label: 'Raudenbush & Bryk (2002)',
        url: 'https://us.sagepub.com/en-us/nam/hierarchical-linear-models/book9230',
      },
      { label: 'McNeish & Kelley (2019)', url: 'https://doi.org/10.1037/met0000182' },
    ],
    description:
      'Mathematics achievement of 7,185 students in 160 US high schools (High School and Beyond, as in Raudenbush & Bryk 2002; nlme’s MathAchieve): MathAch by students’ socio-economic status SES, students clustered in schools. MathAch ~ SES + School by least squares, School as 160 categories (fixed effects): every school its own intercept, so only differences within schools inform the slope of SES. Opens its card on the Analyses tab.',
    shows:
      'The slope of SES is 2.191 (SE 0.109): the within-school effect, exactly the within slope of the multilevel model with SES centred at the school means (the within/between example). Fixed effects answer within-cluster questions without any assumption about the schools’ intercepts, but cannot estimate a school-level effect (McNeish & Kelley 2019).',
    data: { package: 'nlme', name: 'MathAchieve' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'MathAch',
      predictors: ['SES', 'School'],
      categorical: ['School'],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
    },
    tags: ['Multilevel', 'Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'nlme-hsb-within-between',
    package: 'nlme',
    title: 'HSB: within- and between-school effects (centring at the school mean)',
    source: 'nlme, ?MathAchieve; Raudenbush & Bryk (2002)',
    links: [
      { label: '?MathAchieve', url: 'https://rdrr.io/cran/nlme/man/MathAchieve.html' },
      {
        label: 'Raudenbush & Bryk (2002)',
        url: 'https://us.sagepub.com/en-us/nam/hierarchical-linear-models/book9230',
      },
      {
        label: 'Curran & Bauer (2011)',
        url: 'https://doi.org/10.1146/annurev.psych.093008.100356',
      },
    ],
    description:
      'Mathematics achievement of 7,185 students in 160 US high schools (High School and Beyond, as in Raudenbush & Bryk 2002; nlme’s MathAchieve): MathAch by students’ socio-economic status SES, students clustered in schools. SES split into each school’s mean SES (between) and the student’s deviation from it (within), MathAch ~ SES_within + SES_cm + (1 | School) by REML. Opens its card on the Analyses tab.',
    shows:
      'The within-school slope is 2.191, as the fixed-effects regression, and the between-school slope of mean SES is 5.866 (intercept 12.683), as Raudenbush & Bryk print: the contextual effect, 5.866 − 2.191 = 3.675, is how much more a school’s mean SES matters than a student’s own (Curran & Bauer 2011).',
    data: { package: 'nlme', name: 'MathAchieve' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'MathAch',
      predictors: ['SES'],
      cluster: 'School',
      slopes: [],
      center: 'cluster',
      estimation: 'REML',
    },
    tags: ['Clustered data'],
    settings: CB('ML'),
  },
  {
    id: 'nls-within-between',
    package: 'lme4',
    title: 'Wages over the years: within- and between-person effects of a time-varying predictor',
    source:
      'National Longitudinal Survey of Young Women, 1968–1988 (sampleSelection::nlswork); Curran & Bauer (2011)',
    links: [
      {
        label: 'Curran & Bauer (2011)',
        url: 'https://doi.org/10.1146/annurev.psych.093008.100356',
      },
      {
        label: '?nlswork (sampleSelection)',
        url: 'https://rdrr.io/cran/sampleSelection/man/nlswork.html',
      },
    ],
    description:
      'Log hourly wage of 4,709 young women interviewed up to fifteen times between 1968 and 1988 (28,443 interviews with wage, hours and age; public NLS data). Hours worked and age change from interview to interview: each is split into the woman’s own mean (between persons) and her deviation from it at that interview (within), ln_wage ~ hours_within + age_within + hours_cm + age_cm + (1 | idcode) by REML, the longitudinal counterpart of the High School and Beyond example (Curran & Bauer 2011). Opens its card on the Analyses tab.',
    shows:
      'Within a woman, an extra weekly hour goes with a wage only 0.0007 log points higher, the slope a fixed-effects regression gives (fixest: the same to seven digits); between women, an hour more on average goes with 0.0095 higher, thirteen times as much. Mixing the two in one slope would answer neither question. Age: 0.018 a year within a woman (her wage growth), 0.023 between (the cohorts).',
    data: {
      package: 'sampleSelection',
      name: 'nlswork (idcode, year, ln_wage, hours, age)',
      file: 'examples/lcmsr/nlswork-long.csv',
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'ln_wage',
      predictors: ['hours', 'age'],
      cluster: 'idcode',
      slopes: [],
      center: 'cluster',
      estimation: 'REML',
    },
    tags: ['Longitudinal'],
    settings: CB('ML'),
  },
  {
    id: 'lme4-dyestuff-reml',
    package: 'lme4',
    title: 'Six batches: REML and small-sample degrees of freedom',
    source: 'lme4, ?Dyestuff; Bates (2010), lme4 book, ch. 1',
    links: [
      { label: '?Dyestuff', url: 'https://rdrr.io/cran/lme4/man/Dyestuff.html' },
      { label: 'McNeish (2017)', url: 'https://doi.org/10.1080/00273171.2017.1344538' },
    ],
    description:
      'Yield of dyestuff from six batches of an intermediate product, five preparations each (Davies & Goldsmith 1972; lme4’s Dyestuff): only six clusters, Yield ~ 1 + (1 | Batch) by REML. Compare it with the ML fit. Opens its card on the Analyses tab.',
    shows:
      'With REML the batches’ standard deviation is 42.00 and the residual one 49.51, as Bates prints; the mean yield 1527.5 has an SE of 19.38 on 5 Satterthwaite degrees of freedom. With six clusters REML and small-sample degrees of freedom matter (McNeish 2017; McNeish & Stapleton 2016): a z test would treat the six batches as if they were many.',
    data: { package: 'lme4', name: 'Dyestuff' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'Yield',
      predictors: [],
      cluster: 'Batch',
      slopes: [],
      center: 'none',
      estimation: 'REML',
    },
    tags: ['Few clusters'],
    settings: CB('ML'),
  },
  {
    id: 'lme4-dyestuff-ml',
    package: 'lme4',
    title: 'Six batches: maximum likelihood underestimates the between-batch variance',
    source: 'lme4, ?Dyestuff; Bates (2010), lme4 book, ch. 1',
    links: [
      { label: '?Dyestuff', url: 'https://rdrr.io/cran/lme4/man/Dyestuff.html' },
      { label: 'McNeish (2017)', url: 'https://doi.org/10.1080/00273171.2017.1344538' },
    ],
    description:
      'The same six batches, Yield ~ 1 + (1 | Batch), by maximum likelihood instead of REML. Opens its card on the Analyses tab.',
    shows:
      'ML puts the batches’ standard deviation at 37.26 against REML’s 42.00 (the residual stays 49.51), and the SE of the mean at 17.69 against 19.38: ML does not allow for the mean estimated from the same six batches, so with few clusters it understates the variance between them (Bates 2010; McNeish 2017).',
    data: { package: 'lme4', name: 'Dyestuff' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'Yield',
      predictors: [],
      cluster: 'Batch',
      slopes: [],
      center: 'none',
      estimation: 'ML',
    },
    tags: ['Few clusters'],
    settings: CB('ML'),
  },
  {
    id: 'nlme-growth-equal',
    package: 'nlme',
    title: 'Growth as a mixed model: equal residual variances',
    source: 'lavaan, ?Demo.growth; McNeish & Matta (2018)',
    links: [
      { label: '?Demo.growth', url: 'https://rdrr.io/cran/lavaan/man/Demo.growth.html' },
      { label: 'McNeish & Matta (2018)', url: 'https://doi.org/10.3758/s13428-017-0976-5' },
    ],
    description:
      'The four repeated measures t1–t4 of lavaan’s growth tutorial (N = 400) as a mixed model: occasions in rows, time 0–3, a random intercept and slope per person by ML, one residual variance for all occasions, a multilevel model’s default. Compare it with the latent growth curve of the same data. Opens its card on the Analyses tab.',
    shows:
      'The mean intercept is 0.617 and the mean slope 1.005, with one residual variance of 0.622: the latent growth curve with its residual variances held equal, exactly. The latent curve model frees them by default, which gives slightly different estimates; the next example frees them here (McNeish & Matta 2018).',
    data: { package: 'lavaan', name: 'Demo.growth' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 't',
      predictors: ['time'],
      cluster: '',
      slopes: ['time'],
      center: 'none',
      estimation: 'ML',
      repeated: { measures: items('t', 4), times: [0, 1, 2, 3], time: 'time', varying: [] },
    },
    tags: ['Longitudinal', 'Growth curve'],
    settings: CB('ML'),
  },
  {
    id: 'nlme-growth-occasion',
    package: 'nlme',
    title: 'Growth as a mixed model: a residual variance per occasion (the latent curve model)',
    source: 'lavaan, ?Demo.growth; McNeish & Matta (2018)',
    links: [
      { label: '?Demo.growth', url: 'https://rdrr.io/cran/lavaan/man/Demo.growth.html' },
      { label: 'McNeish & Matta (2018)', url: 'https://doi.org/10.3758/s13428-017-0976-5' },
    ],
    description:
      'The same growth data as a mixed model with a residual variance for each occasion (nlme’s varIdent), the latent growth curve model’s default. Opens its card on the Analyses tab.',
    shows:
      'The mean intercept 0.615 and slope 1.006, the variances of intercept (1.932) and slope (0.587) and the four residual variances (0.595, 0.676, 0.635, 0.508) are the latent growth curve’s of lavaan’s tutorial, with the same log-likelihood: for balanced data with time as fixed scores the two are one model, written in long or wide format (McNeish & Matta 2018).',
    data: { package: 'lavaan', name: 'Demo.growth' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 't',
      predictors: ['time'],
      cluster: '',
      slopes: ['time'],
      center: 'none',
      estimation: 'ML',
      residuals: 'occasion',
      repeated: { measures: items('t', 4), times: [0, 1, 2, 3], time: 'time', varying: [] },
    },
    tags: ['Longitudinal', 'Growth curve'],
    settings: CB('ML'),
  },
  {
    id: 'lcmm-hlme',
    package: 'lcmm',
    title: 'Growth mixture: latent trajectory classes',
    source: 'lcmm, ?hlme (data_hlme)',
    links: [
      { label: '?hlme', url: 'https://rdrr.io/cran/lcmm/man/hlme.html' },
      { label: '?gridsearch', url: 'https://rdrr.io/cran/lcmm/man/gridsearch.html' },
      { label: '?data_hlme', url: 'https://rdrr.io/cran/lcmm/man/data_hlme.html' },
    ],
    description:
      'Simulated repeated measures of 100 people (long format): one to three classes of linear change with random intercepts and slopes, X1 as a covariate. The help page fits one and two classes (Y ~ Time * X1 with class membership predicted by X2 and X3); this card fits the simpler model without the interaction and the membership predictors, up to three classes, each from 30 random starts (gridsearch, 30 iterations each; the help page’s gridsearch example uses 50 and 10). Opens its card on the Analyses tab.',
    shows:
      'Compare the one-, two- and three-class models of the 100 people by BIC, then read each class’s mean trajectory and share. A class worth keeping has a clearly different line of change, not just a few people split off.',
    data: { package: 'lcmm', name: 'data_hlme' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'gmm',
      format: 'long',
      measures: [],
      times: [],
      subject: 'ID',
      time: 'Time',
      outcome: 'Y',
      covariates: ['X1'],
      shape: 'linear',
      random: 'slope',
      to: 3,
      nrep: 30,
    },
    settings: CB('ML'),
  },
  {
    id: 'csem-threecf',
    package: 'cSEM',
    title: 'Three common factors (PLSc)',
    source: 'cSEM, ?threecommonfactors',
    links: [
      {
        label: '?threecommonfactors',
        url: 'https://rdrr.io/cran/cSEM/man/threecommonfactors.html',
      },
    ],
    description:
      'Simulated data from a known three-factor model (N = 500). Consistent PLS recovers the population values; the help page runs the bootstrap test of overall fit (testOMF).',
    shows:
      'Because the data are simulated from a known model, the path coefficients and loadings should lie close to their population values: consistent PLS corrects the attenuation plain PLS shows for common factors. The help page’s bootstrap test of overall fit (testOMF) asks whether the model-implied correlations match the data.',
    data: { package: 'cSEM', name: 'threecommonfactors' },
    constructs: [
      f('eta1', items('y1', 3, 1)),
      f('eta2', items('y2', 3, 1)),
      f('eta3', items('y3', 3, 1)),
    ],
    paths: [
      ['eta1', 'eta2'],
      ['eta1', 'eta3'],
      ['eta2', 'eta3'],
    ],
    settings: CSEM(),
  },
  {
    id: 'csem-satisfaction',
    package: 'cSEM',
    title: 'Customer satisfaction (ECSI model)',
    source: 'cSEM, ?infer (satisfaction)',
    links: [
      { label: '?infer', url: 'https://rdrr.io/cran/cSEM/man/infer.html' },
      { label: '?satisfaction', url: 'https://rdrr.io/cran/cSEM/man/satisfaction.html' },
    ],
    description:
      'An ECSI-type model on cSEM’s satisfaction data: 250 customers of a Spanish credit institution rate image, expectations, quality, value, satisfaction and loyalty. The model of cSEM’s ?infer help page: six common factors, csem() defaults (consistent PLS, path scheme). Consistent PLS gives some path coefficients beyond ±1 here (quality → value 2.59, expectations → value −1.74): the disattenuation is unstable for these data, which comparing with PLSc switched off shows.',
    shows:
      'Look at the paths into value: quality → value 2.59 and expectations → value −1.74, beyond ±1. Read them as a sign that PLSc’s disattenuation is unstable for these data, not as real effects; switch PLSc off to compare.',
    data: { package: 'cSEM', name: 'satisfaction' },
    constructs: [
      f('IMAG', items('imag', 5)),
      f('EXPE', items('expe', 5)),
      f('QUAL', items('qual', 5)),
      f('VAL', items('val', 4)),
      f('SAT', items('sat', 4)),
      f('LOY', items('loy', 4)),
    ],
    paths: [
      ['IMAG', 'EXPE'],
      ['IMAG', 'SAT'],
      ['IMAG', 'LOY'],
      ['EXPE', 'QUAL'],
      ['EXPE', 'VAL'],
      ['EXPE', 'SAT'],
      ['QUAL', 'VAL'],
      ['QUAL', 'SAT'],
      ['VAL', 'SAT'],
      ['SAT', 'LOY'],
    ],
    settings: CSEM(),
  },
  {
    id: 'csem-gender',
    package: 'cSEM',
    title: 'Customer satisfaction: women and men (MICOM, MGA)',
    source: 'cSEM, ?testMICOM, ?testMGD (satisfaction_gender)',
    links: [
      { label: '?testMICOM', url: 'https://rdrr.io/cran/cSEM/man/testMICOM.html' },
      { label: '?testMGD', url: 'https://rdrr.io/cran/cSEM/man/testMGD.html' },
      {
        label: '?satisfaction_gender',
        url: 'https://rdrr.io/cran/cSEM/man/satisfaction_gender.html',
      },
    ],
    description:
      'The ECSI model as on cSEM’s ?testMGD help page (composites for expectations, image, satisfaction and value; common factors for quality and loyalty, consistent PLS) applied to 148 women and 102 men; the help pages themselves run testMGD on three almost identical subsets of satisfaction and testMICOM on generated data. Is the measurement invariant (MICOM), and do the paths differ (multigroup analysis)? The card permutes 499 times (seed 1234). Opens its card on the Analyses tab.',
    shows:
      'On the groups card, MICOM first: configural invariance, compositional invariance (the correlation c of the two groups’ weights) and equal means and variances decide whether the 148 women and 102 men can be compared. Then the multigroup tests say, path by path, whether the groups differ; read their permutation p-values (499 permutations).',
    data: { package: 'cSEM', name: 'satisfaction_gender' },
    constructs: [
      c('IMAG', items('imag', 5)),
      c('EXPE', items('expe', 5)),
      f('QUAL', items('qual', 5)),
      c('VAL', items('val', 4)),
      c('SAT', items('sat', 4)),
      f('LOY', items('loy', 4)),
    ],
    paths: [
      ['IMAG', 'EXPE'],
      ['EXPE', 'QUAL'],
      ['EXPE', 'VAL'],
      ['QUAL', 'VAL'],
      ['IMAG', 'SAT'],
      ['EXPE', 'SAT'],
      ['QUAL', 'SAT'],
      ['VAL', 'SAT'],
      ['IMAG', 'LOY'],
      ['SAT', 'LOY'],
    ],
    assessment: { tab: 'groups', group: 'gender' },
    settings: CSEM(),
  },
  {
    id: 'csem-itflex',
    package: 'cSEM',
    title: 'IT infrastructure flexibility: confirmatory composite analysis',
    source: 'cSEM, ?ITFlex (Henseler 2021)',
    links: [
      { label: '?ITFlex', url: 'https://rdrr.io/cran/cSEM/man/ITFlex.html' },
      { label: '?testOMF', url: 'https://rdrr.io/cran/cSEM/man/testOMF.html' },
    ],
    description:
      'Benitez, Ray & Henseler (2018): IT compatibility, connectivity, modularity and personnel skills as composites (100 firms), with the saturated structural model and the factorial scheme, as on the help page. Is the composite model supported? Opens its card on the Analyses tab.',
    shows:
      'On the confirmatory composite analysis card, read the overall fit of the composite model first: each discrepancy is compared with its bootstrap distribution, and a value inside the bootstrap quantile supports the composite model. Then the weights, loadings and VIFs of the four IT composites.',
    data: { package: 'cSEM', name: 'ITFlex' },
    constructs: [
      c('ITComp', items('ITCOMP', 4)),
      c('Modul', items('MOD', 4)),
      c('ITConn', items('ITCONN', 4)),
      c('ITPers', items('ITPSF', 4)),
    ],
    paths: [
      ['ITComp', 'ITPers'],
      ['Modul', 'ITPers'],
      ['ITConn', 'ITPers'],
      ['ITComp', 'Modul'],
      ['ITConn', 'Modul'],
      ['ITComp', 'ITConn'],
    ],
    assessment: { tab: 'cca' },
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'csem-2ndorder',
    package: 'cSEM',
    title: 'Second-order construct: a common factor of composites',
    source: 'cSEM, ?csem (dgp_2ndorder_cf_of_c)',
    links: [
      { label: '?csem', url: 'https://rdrr.io/cran/cSEM/man/csem.html' },
      {
        label: '?dgp_2ndorder_cf_of_c',
        url: 'https://rdrr.io/cran/cSEM/man/dgp_2ndorder_cf_of_c.html',
      },
    ],
    description:
      'cSEM’s help example (simulated, N = 500): c4 is a second-order common factor of the composites c1–c3, predicted by eta1 and predicting eta2. Two-stage approach: the first-order constructs first, then c4 from their scores. Consistent PLS, as on the help page.',
    shows:
      'Look at the loadings of c1–c3 on c4 and at the paths eta1 → c4 and c4 → eta2. The estimates and bootstrap standard errors equal desktop cSEM’s two-stage result on the help page’s data.',
    data: { package: 'cSEM', name: 'dgp_2ndorder_cf_of_c' },
    constructs: [
      c('c1', ['y11', 'y12']),
      c('c2', items('y2', 4)),
      c('c3', items('y3', 8)),
      f('eta1', items('y4', 3)),
      f('eta2', items('y5', 3)),
      { name: 'c4', type: 'factor', mode: 'A', components: ['c1', 'c2', 'c3'] },
    ],
    paths: [
      ['eta1', 'c4'],
      ['eta1', 'eta2'],
      ['c4', 'eta2'],
    ],
    settings: CSEM(),
  },
  {
    id: 'csem-2ndorder-embedded',
    package: 'cSEM',
    title: 'Second-order construct: embedded two-stage approach',
    source: 'cSEM, ?csem (res_mixed)',
    links: [
      { label: '?csem', url: 'https://rdrr.io/cran/cSEM/man/csem.html' },
      {
        label: '?dgp_2ndorder_cf_of_c',
        url: 'https://rdrr.io/cran/cSEM/man/dgp_2ndorder_cf_of_c.html',
      },
    ],
    description:
      'The same help example with .approach_2ndorder = "mixed": the first stage uses the repeated indicators, so c4 is in the model from the start; the second stage then measures c4 by the scores of c1–c3 (Ringle, Sarstedt & Straub, 2012). Compare with the two-stage and repeated-indicators variants.',
    shows:
      'Look at eta1 → c4, c4 → eta2 and c4’s loadings on c1–c3, which equal desktop cSEM’s res_mixed. Compare them with the two-stage and repeated-indicators examples on the same data to see what the choice of approach changes.',
    data: { package: 'cSEM', name: 'dgp_2ndorder_cf_of_c' },
    constructs: [
      c('c1', ['y11', 'y12']),
      c('c2', items('y2', 4)),
      c('c3', items('y3', 8)),
      f('eta1', items('y4', 3)),
      f('eta2', items('y5', 3)),
      { name: 'c4', type: 'factor', mode: 'A', components: ['c1', 'c2', 'c3'] },
    ],
    paths: [
      ['eta1', 'c4'],
      ['eta1', 'eta2'],
      ['c4', 'eta2'],
    ],
    settings: { ...CSEM(), hocApproach: 'embedded' },
  },
  {
    id: 'csem-2ndorder-repeated',
    package: 'cSEM',
    title: 'Second-order construct: repeated indicators',
    source: 'cSEM, ?csem (res_RI)',
    links: [
      { label: '?csem', url: 'https://rdrr.io/cran/cSEM/man/csem.html' },
      {
        label: '?dgp_2ndorder_cf_of_c',
        url: 'https://rdrr.io/cran/cSEM/man/dgp_2ndorder_cf_of_c.html',
      },
    ],
    description:
      'The help page’s repeated-indicators respecification: the indicators of c1–c3 are copied to measure c4 as well, and c1–c3 predict c4. Note the artefact the page illustrates: c4 is explained almost entirely by its dimensions, so eta1 → c4 vanishes; with antecedents, prefer a two-stage approach.',
    shows:
      'Look at eta1 → c4: it almost vanishes, because c1–c3 explain c4 nearly entirely. That is the artefact the help page illustrates, not a finding; with antecedents, prefer the two-stage or embedded examples. The estimates equal desktop cSEM’s res_RI.',
    data: { package: 'cSEM', name: 'dgp_2ndorder_cf_of_c' },
    constructs: [
      c('c1', ['y11', 'y12']),
      c('c2', items('y2', 4)),
      c('c3', items('y3', 8)),
      f('eta1', items('y4', 3)),
      f('eta2', items('y5', 3)),
      { name: 'c4', type: 'factor', mode: 'A', components: ['c1', 'c2', 'c3'] },
    ],
    paths: [
      ['eta1', 'c4'],
      ['eta1', 'eta2'],
      ['c4', 'eta2'],
    ],
    settings: { ...CSEM(), hocApproach: 'repeated' },
  },
  {
    id: 'csem-yoo',
    package: 'cSEM',
    title: 'Brand equity: a composite of common factors (second order)',
    source: 'cSEM, ?Yooetal2000 (Henseler 2021)',
    links: [{ label: '?Yooetal2000', url: 'https://rdrr.io/cran/cSEM/man/Yooetal2000.html' }],
    description:
      'Yoo, Donthu & Lee (2000), the example of Henseler’s book (569 consumers): brand equity is a composite of perceived quality, brand loyalty and brand awareness/associations (common factors), driven by price, store image, distribution intensity, advertising spending and deal frequency. Two-stage approach, factorial scheme, consistent PLS, as on the help page.',
    shows:
      'Look at the second-order weights of quality, loyalty and awareness/associations in brand equity, then the five driver paths into it; the estimates equal desktop cSEM’s. A note about items correlating with mixed signs is expected: several drivers are nearly uncorrelated, which only leaves an HTMT cell blank.',
    data: { package: 'cSEM', name: 'Yooetal2000' },
    constructs: [
      f('PR', items('PR', 3)),
      f('IM', items('IM', 3)),
      f('DI', items('DI', 3)),
      f('AD', items('AD', 3)),
      f('DL', items('DL', 3)),
      f('QL', items('QL', 6)),
      f('LO', ['LO1', 'LO3']),
      f('AA', items('AA', 6)),
      { name: 'BR', type: 'composite', mode: 'B', components: ['QL', 'LO', 'AA'] },
    ],
    paths: [
      ['PR', 'BR'],
      ['IM', 'BR'],
      ['DI', 'BR'],
      ['AD', 'BR'],
      ['DL', 'BR'],
    ],
    expectedMessages: [
      {
        pattern: 'correlate with mixed signs',
        level: 'note',
        why: 'In Yoo et al.’s data several of the driver constructs are nearly uncorrelated, so their items’ correlations have mixed signs; the note explains a blank HTMT cell, nothing more.',
      },
    ],
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'seminr-hoc',
    package: 'seminr',
    title: 'Satisfaction as a higher-order composite (two-stage)',
    source: 'seminr, demo(seminr-pls-higher_order)',
    links: [
      {
        label: 'demo source',
        url: 'https://github.com/sem-in-r/seminr/blob/master/demo/seminr-pls-higher_order.R',
      },
      { label: '?higher_composite', url: 'https://rdrr.io/cran/seminr/man/higher_composite.html' },
    ],
    description:
      'seminr’s higher-order demo on the mobi data: satisfaction is a higher-order composite of image and value (two-stage, Mode A), driven by expectation and quality and driving complaints and loyalty. Try Mode B for image and value: the demo’s second variant.',
    shows:
      'Look at the weights of image and value in satisfaction, the paths from expectation and quality into it and from it to complaints and loyalty. Both variants, Mode A as it opens and Mode B for image and value, equal seminr 2.5.0’s demo run in desktop R.',
    data: { package: 'seminr', name: 'mobi' },
    constructs: [
      c('Image', items('IMAG', 5), 'A'),
      c('Expectation', items('CUEX', 3), 'A'),
      c('Quality', items('PERQ', 7), 'A'),
      c('Value', items('PERV', 2), 'A'),
      { name: 'Satisfaction', type: 'composite', mode: 'A', components: ['Image', 'Value'] },
      c('Complaints', ['CUSCO'], 'A'),
      c('Loyalty', items('CUSL', 3), 'A'),
    ],
    paths: [
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
      ['Satisfaction', 'Complaints'],
      ['Satisfaction', 'Loyalty'],
    ],
    settings: SEMINR(1000),
  },
  {
    id: 'semfindr-cfa',
    package: 'semfindr',
    title: 'Influential cases in a CFA',
    source: 'semfindr, ?cfa_dat2',
    links: [
      { label: '?cfa_dat2', url: 'https://rdrr.io/cran/semfindr/man/cfa_dat2.html' },
      { label: '?influence_stat', url: 'https://rdrr.io/cran/semfindr/man/influence_stat.html' },
    ],
    description:
      'semfindr’s two-factor CFA on simulated data (N = 100) with influential cases, as on ?cfa_dat2: influence_stat() on the fitted model, semfindr’s approximate approach (no refits); generalized Cook’s distance shows which cases move the estimates. Switch the card to refitting without each case for the exact values (?influence_stat’s leave-one-out approach). Opens its card on the Analyses tab.',
    shows:
      'In the influence table, sort by generalized Cook’s distance: the cases at the top move the estimates most, the influential cases the simulated data contain. The approximate values only rank cases; refit without each case for the exact changes in the estimates.',
    data: { package: 'semfindr', name: 'cfa_dat2' },
    constructs: [f('f1', ['x1', 'x2', 'x3']), f('f2', ['x4', 'x5', 'x6'])],
    paths: [],
    correlations: [['f1', 'f2', 'construct']],
    screening: { tab: 'influence', approach: 'approximate' },
    settings: CB('ML'),
  },
  {
    id: 'sempower-apriori',
    package: 'semPower',
    title: 'Power analysis: the N for RMSEA misfit, and for a factor covariance',
    source: 'semPower, ?semPower.aPriori and ?semPower.powerLav',
    links: [
      {
        label: '?semPower.aPriori',
        url: 'https://rdrr.io/cran/semPower/man/semPower.aPriori.html',
      },
      {
        label: '?semPower.powerLav',
        url: 'https://rdrr.io/cran/semPower/man/semPower.powerLav.html',
      },
      {
        label: 'Moshagen & Bader (2024), Behavior Research Methods',
        url: 'https://doi.org/10.3758/s13428-023-02254-7',
      },
    ],
    description:
      'Two cards. The first is ?semPower.aPriori’s example: the N needed to reject a model whose misfit amounts to RMSEA = .05 on 200 df, with a power of 95% at α = .05. The second applies ?semPower.powerLav’s idea to the Holzinger & Swineford CFA on the canvas: the model as fitted is the population, and the card finds the N at which a test that the visual and textual factors are uncorrelated has 80% power. Opens its cards on the Analyses tab.',
    shows:
      'The first card gives N = 154, as the help page prints, with a power curve over N. The second takes the fitted covariance of visual and textual (0.408) as the truth and needs only N = 59 to detect it with 80% power: far fewer than the 301 children of the data.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    panel: {
      kind: 'sempower',
      analysis: 'apriori',
      measure: 'RMSEA',
      effect: 0.05,
      dfSource: 'manual',
      df: 200,
      alpha: 0.05,
      power: 0.95,
    },
    morePanels: [
      {
        kind: 'sempower',
        analysis: 'parameter',
        param: { lhs: 'visual', op: '~~', rhs: 'textual' },
        value: 0,
        paramType: 'apriori',
        alpha: 0.05,
        power: 0.8,
      },
    ],
    settings: CB('ML'),
  },
  {
    id: 'hancock-power-planning',
    package: 'stats',
    title: 'Planning N: power to show close fit, and n_max for a slope (Hancock)',
    source:
      'MacCallum, Browne & Sugawara (1996); Hancock & Freeman (2001); Hancock & Feng (2026), Table 2',
    links: [
      {
        label: 'MacCallum, Browne & Sugawara (1996), Psychological Methods 1(2)',
        url: 'https://doi.org/10.1037/1082-989X.1.2.130',
      },
      {
        label: 'Hancock & Freeman (2001), Educational and Psychological Measurement 61(5)',
        url: 'https://doi.org/10.1177/00131640121971491',
      },
      {
        label: 'Hancock & Feng (2026), Psychological Methods 31(1)',
        url: 'https://doi.org/10.1037/met0000776',
      },
    ],
    description:
      'Two cards of the power analysis card, both computed from the papers’ formulas. The first takes the 24 df of the Holzinger & Swineford CFA on the canvas and finds the N at which the test of not-close fit (H0: RMSEA ≥ .05) has 80% power when the model’s RMSEA is .01: rejecting that H0 is the evidence for close fit that a study claims. The second is n_max: the N whose test of a standardized slope of .30 keeps 80% power whatever the covariates, as long as the predictor’s correlation with them stays within .70. Checked against semTools’ findRMSEApower and the paper’s Table 2. Opens its cards on the Analyses tab.',
    shows:
      'Showing close fit on 24 df takes N = 422; the data’s 301 children give a power of only .59 (switch the card to the power at N). n_max is 169, as in the paper’s text; its row of Table 2 shows how fast the N grows as the collinearity bound rises (457 at |ρ| ≤ .9, 85 at ρ = 0).',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    panel: {
      kind: 'sempower',
      analysis: 'rmseafit',
      test: 'notclose',
      e0: 0.05,
      ea: 0.01,
      fitType: 'apriori',
      dfSource: 'model',
      alpha: 0.05,
      power: 0.8,
    },
    morePanels: [
      {
        kind: 'sempower',
        analysis: 'nmax',
        gamma: 0.3,
        rho: 0.7,
        alpha: 0.05,
        power: 0.8,
      },
    ],
    settings: CB('ML'),
  },
  {
    id: 'pwr-cohen',
    package: 'pwr',
    title: 'Power for standard tests: Cohen’s exercises (t-test, ANOVA, correlation, regression)',
    source: 'pwr, ?pwr.t.test, ?pwr.anova.test, ?pwr.r.test and ?pwr.f2.test (Cohen 1988)',
    links: [
      { label: '?pwr.t.test', url: 'https://rdrr.io/cran/pwr/man/pwr.t.test.html' },
      { label: '?pwr.anova.test', url: 'https://rdrr.io/cran/pwr/man/pwr.anova.test.html' },
      { label: '?pwr.r.test', url: 'https://rdrr.io/cran/pwr/man/pwr.r.test.html' },
      { label: '?pwr.f2.test', url: 'https://rdrr.io/cran/pwr/man/pwr.f2.test.html' },
      {
        label: 'pwr vignette',
        url: 'https://cran.r-project.org/web/packages/pwr/vignettes/pwr-vignette.html',
      },
    ],
    description:
      'Four cards with the examples of pwr’s help pages, Cohen’s (1988) exercises: the N per group a one-sided two-sample t-test needs to detect d = 0.3 with 75% power (exercise 2.10), the N per group of a four-group ANOVA for f = 0.28 at 80% power (8.10), the N for a correlation of .3 at 80% power (3.4), and the power of an F test of five predictors explaining R² = .10 with N = 95 (9.1). No data are needed: the sleep data (Student 1908, datasets) are only loaded as the project’s dataset. Opens its cards on the Analyses tab.',
    shows:
      'The N needed: 121 per group for the t-test (120.2 exactly), 36 per group for the ANOVA, 85 for the correlation; the regression’s power is 0.67, as the help pages print. Each card draws the power curve over N.',
    data: { package: 'datasets', name: 'sleep' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'pwr',
      test: 't2',
      solve: 'n',
      alternative: 'greater',
      effect: 0.3,
      power: 0.75,
      alpha: 0.05,
    },
    morePanels: [
      { kind: 'pwr', test: 'anova', solve: 'n', effect: 0.28, k: 4, power: 0.8, alpha: 0.05 },
      { kind: 'pwr', test: 'r', solve: 'n', effect: 0.3, power: 0.8, alpha: 0.05 },
      { kind: 'pwr', test: 'f2', solve: 'power', effect: 0.1 / 0.9, u: 5, n: 95, alpha: 0.05 },
    ],
    settings: CB('ML'),
  },
  {
    id: 'ppcor-help',
    package: 'ppcor',
    title: 'Partial and semi-partial correlations: ppcor’s help-page data',
    source: 'ppcor, ?pcor and ?spcor.test (Kim 2015)',
    links: [
      { label: '?pcor', url: 'https://rdrr.io/cran/ppcor/man/pcor.html' },
      { label: '?spcor.test', url: 'https://rdrr.io/cran/ppcor/man/spcor.test.html' },
      {
        label: 'Kim (2015), Communications for Statistical Applications and Methods',
        url: 'https://doi.org/10.5351/CSAM.2015.22.6.665',
      },
    ],
    description:
      'The ten cases of four variables (hl, disp, deg, BC) that ppcor’s help pages type in: pcor(y.data), each pair’s partial correlation controlling for the other two, and the semi-partial correlations, among them spcor.test(hl, disp, deg + BC). The data are copied from the help page (GPL-2), shipped with the app. Opens its card on the Analyses tab.',
    shows:
      'The partial correlation of hl and disp is −0.672 (p = .068) once deg and BC are held constant; with deg and BC removed from disp only, the semi-partial correlation is −0.579 (p = .13), as the help page prints. With ten cases none of the tests reach .05.',
    data: { package: 'ppcor', name: 'y.data (?pcor)', file: 'examples/ppcor/y-data.csv' },
    constructs: [],
    paths: [],
    panel: { kind: 'pcor', vars: ['hl', 'disp', 'deg', 'BC'], controls: [], method: 'pearson' },
    settings: CB('ML'),
  },
  {
    id: 'swiss-dominance',
    package: 'datasets',
    title: 'Which predictors matter most? Dominance analysis of Swiss fertility, 1888',
    source: 'R datasets, ?swiss; Budescu (1993), Azen & Budescu (2003)',
    links: [
      { label: '?swiss', url: 'https://rdrr.io/r/datasets/swiss.html' },
      { label: 'Budescu (1993)', url: 'https://doi.org/10.1037/0033-2909.114.3.542' },
      { label: 'Azen & Budescu (2003)', url: 'https://doi.org/10.1037/1082-989X.8.2.129' },
      {
        label: 'Waller (2008), fungible weights',
        url: 'https://doi.org/10.1007/s11336-008-9066-z',
      },
      {
        label: 'Waller & Jones (2009), their extremes',
        url: 'https://doi.org/10.1007/s11336-008-9087-7',
      },
      { label: 'Quantitude S6E20: Dominance analysis', url: 'https://quantitude.org/episodes/' },
      { label: 'Quantitude S3E25: Fungible estimates', url: 'https://quantitude.org/episodes/' },
    ],
    description:
      'Fertility in 47 French-speaking Swiss provinces around 1888 regressed on the share of men in agriculture, army draftees’ examination and education results, the share of Catholics and infant mortality. The 32 regressions on every subset of the five predictors split R² = .707 among them, and the fungible weights show how far each coefficient can move if R² may fall by .01 (Waller 2008). Checked against domir, relaimpo’s LMG and fungible in desktop R. Opens its card on the Analyses tab.',
    shows:
      'Education explains the largest share (general dominance 0.260, 37% of R²) and dominates three of the other four completely. Examination comes second (0.171), although it adds only 0.007 to the full model and its coefficient is not significant there: on its own it explains 0.417, most of which it shares with education. Infant mortality dominates agriculture completely. Giving up .01 of R², examination’s weight can take either sign (−0.35 to 0.03).',
    data: { package: 'datasets', name: 'swiss' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'dominance',
      outcome: 'Fertility',
      predictors: ['Agriculture', 'Examination', 'Education', 'Catholic', 'Infant.Mortality'],
    },
    settings: CB('ML'),
  },
  {
    id: 'evans2024-maihda',
    package: 'lme4',
    title: 'Intersectional MAIHDA: HbA1c and diabetes by gender, race, education, income and age',
    source:
      'Evans, Leckie, Subramanian, Bell & Merlo (2024), SSM - Population Health 26, 101664, Tables 2–4; their simulated tutorial data (OSF)',
    links: [
      {
        label:
          'Evans, Leckie, Subramanian, Bell & Merlo (2024), a tutorial for intersectional MAIHDA',
        url: 'https://doi.org/10.1016/j.ssmph.2024.101664',
      },
      { label: 'The data and Stata code (OSF)', url: 'https://osf.io/dtvc3/' },
      {
        label: 'Evans, Williams, Onnela & Subramanian (2018), Social Science & Medicine 203',
        url: 'https://doi.org/10.1016/j.socscimed.2017.11.011',
      },
      {
        label: 'Merlo (2018), Social Science & Medicine 203',
        url: 'https://doi.org/10.1016/j.socscimed.2017.12.026',
      },
      { label: 'Quantitude: MAIHDA', url: 'https://quantitude.org/episodes/' },
    ],
    description:
      '33,000 simulated adults in 384 intersectional strata (2 genders × 3 races × 4 education × 4 income × 4 age groups): HbA1c (continuous) and diabetes (binary). Each stratum is a level-2 unit of a random-intercept model, first alone (the null model), then with the five variables’ main effects. The data are not distributed with the app (no licence stated): they are downloaded from OSF when the example opens. Opens two cards on the Analyses tab: HbA1c (linear, maximum likelihood) and diabetes (logistic, adaptive quadrature), as the tutorial’s Stata mixed and melogit fit them.',
    shows:
      'Table 3 to the printed decimals: 9.4% of the variance in HbA1c lies between strata (VPC), 0.9% once the main effects are in; they explain 91.4% of the between-stratum variance (PCV). For diabetes the VPC is 10.7% and 0.9%, the PCV 92.2%, and the strata discriminate modestly (AUC 0.68, 0.67 with the main effects). Black adults’ odds of diabetes are 2.36 times White adults’. Table 4’s five lowest and highest strata match, e.g. male, White, college-plus, high-income 18–29-year-olds: HbA1c 34.7 [33.4, 36.1].',
    data: {
      package: 'lme4',
      name: 'Evans et al. (2024), MAIHDA tutorial data',
      remote: EVANS_MAIHDA_DATA,
    },
    labels: {
      sex: ['Male', 'Female'],
      race: ['White', 'Black', 'Hispanic'],
      education: ['Less than high school', 'High school', 'Some college', 'College plus'],
      income: ['Low', 'Low-mid', 'Mid-high', 'High'],
      age: ['18-29', '30-44', '45-59', '60+'],
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'maihda',
      outcome: 'HbA1c',
      strata: ['sex', 'race', 'education', 'income', 'age'],
      family: 'gaussian',
    },
    morePanels: [
      {
        kind: 'maihda',
        outcome: 'diabetic',
        strata: ['sex', 'race', 'education', 'income', 'age'],
        family: 'binomial',
      },
    ],
    tags: ['Multilevel', 'Intersectionality'],
    settings: CB('ML'),
  },
  {
    id: 'openmx-twindata-ace',
    package: 'stats',
    title: 'How heritable is BMI? ACE and ADE twin models of Australian twins',
    source:
      'OpenMx’s twinData (Martin & Jardine 1986) and its demos, which hold the classic Mx answers (demo/UnivariateTwinAnalysis_MatrixRaw.R, models/passing/TwinAnalysis_Multivariate_Matrix_Raw.R)',
    links: [
      { label: '?twinData (OpenMx)', url: 'https://rdrr.io/cran/OpenMx/man/twinData.html' },
      { label: 'OpenMx', url: 'https://openmx.ssri.psu.edu/' },
    ],
    description:
      'Height, weight and body mass index of 3,808 Australian twin pairs, one row per pair: bmi1 and bmi2 are 7 × ln(BMI) of twin 1 and twin 2, ht1 and ht2 the heights in metres; zyg codes zygosity and cohort (1 MZ female pairs, 3 DZ female pairs, …). As OpenMx’s demos, the cards use the younger cohort’s female pairs: 566 MZ (zyg 1) against 349 DZ pairs (zyg 3) with a BMI value. Three cards: the ACE model of BMI with its nested models AE, CE and E; height and BMI together (a Cholesky ACE, with the genetic and environmental correlations); and an ADE model of BMI with age regressing the means. twinData is part of OpenMx (Apache-2.0), shipped with the app. Opens its cards on the Analyses tab.',
    shows:
      'The classic Mx answers of OpenMx’s demos: BMI −2 log L = 4067.663, A = 0.6173, C = 0, E = 0.1730; a² = 78.1% [71.0, 81.0] and e² = 21.9% [19.0, 25.2] (likelihood-based 95% CIs); AE fits as well as ACE, CE and E do not. Height and BMI: −2 log L = −1500.460 and the demo’s standardised Cholesky paths; genetic correlation −0.03 [−0.11, 0.05], environmental −0.31 [−0.38, −0.23]. ADE with age: a² = 48.2% [9.1, 79.3], d² = 29.6% [0, 68.8], as OpenMx’s exact profile gives them.',
    data: { package: 'stats', name: 'twinData (OpenMx)', file: 'examples/twin/twinData.csv' },
    labels: {
      zyg: [
        'MZ female (younger)',
        'MZ male (younger)',
        'DZ female (younger)',
        'DZ male (younger)',
        'DZ opposite sex (younger)',
        'MZ female (older)',
        'MZ male (older)',
        'DZ female (older)',
        'DZ male (older)',
        'DZ opposite sex (older)',
      ],
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'twin',
      traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
      zygosity: 'zyg',
      mz: [1],
      dz: [3],
      model: 'ACE',
      covariates: [],
      level: 0.95,
      intervals: true,
    },
    morePanels: [
      {
        kind: 'twin',
        traits: [
          { name: 'ht', twin1: 'ht1', twin2: 'ht2' },
          { name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' },
        ],
        zygosity: 'zyg',
        mz: [1],
        dz: [3],
        model: 'ACE',
        covariates: [],
        level: 0.95,
        intervals: true,
      },
      {
        kind: 'twin',
        traits: [{ name: 'bmi', twin1: 'bmi1', twin2: 'bmi2' }],
        zygosity: 'zyg',
        mz: [1],
        dz: [3],
        model: 'ADE',
        covariates: ['age'],
        level: 0.95,
        intervals: true,
      },
    ],
    tags: ['Behaviour genetics', 'Twins', 'Heritability'],
    settings: CB('ML'),
  },
  {
    id: 'dpm-wages',
    package: 'lavaan',
    title: 'Does union membership change weeks worked? A dynamic panel model with fixed effects',
    source:
      'dpm, ?dpm (Allison, Williams & Moral-Benito 2017), on Cornwell & Rupert’s PSID wage panel (panelr::WageData)',
    links: [
      { label: '?dpm', url: 'https://rdrr.io/cran/dpm/man/dpm.html' },
      {
        label: 'Allison, Williams & Moral-Benito (2017), Socius',
        url: 'https://doi.org/10.1177/2378023117710578',
      },
      { label: '?WageData (panelr)', url: 'https://rdrr.io/cran/panelr/man/WageData.html' },
      {
        label: 'Quantitude S8E03: Fixed effects models with Paul Allison',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'The dpm package’s own example, which replicates Allison, Williams & Moral-Benito (2017): 595 men in the PSID, 1976–1982 (wide format), weeks worked each year on the previous year’s weeks worked, union membership (predetermined: it may respond to earlier weeks worked) and log wage, with education constant, a fixed effect for each man and equal error variances; observed information, as Stata’s xtdpdml. The data come with the panelr package (MIT), shipped with the app. Checked against dpm in desktop R. Opens its card on the Analyses tab.',
    shows:
      'Within men, joining a union is followed by 1.2 fewer weeks worked the next year (−1.206, SE 0.522, p = .02), the estimate of the article; weeks worked carry over (0.188 per week), and last year’s wage has no clear effect (0.588, SE 0.488). χ² = 138.5 on 76 df, CFI .995.',
    data: {
      package: 'lavaan',
      name: 'panelr::WageData (wide)',
      file: 'examples/dpm/wages-wide.csv',
    },
    constructs: [],
    paths: [],
    information: 'observed',
    panel: {
      kind: 'dpm',
      y: ['wks_1', 'wks_2', 'wks_3', 'wks_4', 'wks_5', 'wks_6', 'wks_7'],
      x: [
        {
          waves: ['union_1', 'union_2', 'union_3', 'union_4', 'union_5', 'union_6', 'union_7'],
          predetermined: true,
        },
        {
          waves: ['lwage_1', 'lwage_2', 'lwage_3', 'lwage_4', 'lwage_5', 'lwage_6', 'lwage_7'],
          predetermined: false,
        },
      ],
      constant: ['ed'],
      equalErrors: true,
    },
    settings: CB('ML'),
  },
  {
    id: 'mgcv-gamsim3-tvem',
    package: 'mgcv',
    title: 'A coefficient that changes along another variable: mgcv’s varying-coefficient example',
    source: 'mgcv, ?gam.models (set.seed(10); gamSim(3, n = 400)); tvem’s specification',
    links: [
      { label: '?gam.models', url: 'https://rdrr.io/cran/mgcv/man/gam.models.html' },
      { label: '?gamSim', url: 'https://rdrr.io/cran/mgcv/man/gamSim.html' },
      {
        label: 'Tan, Shiyko, Li, Li & Dierker (2012)',
        url: 'https://doi.org/10.1037/a0025814',
      },
    ],
    description:
      'The data of mgcv’s varying-coefficient example: 400 cases simulated as y = f(x2) · x1 + noise, so the effect of x1 on y is the bump-shaped function f of x2 (column f holds the truth). The time-varying effect model card estimates that effect as a smooth function of x2, each row a case of its own. The data are generated by the help page’s code (GPL), shipped with the app. Checked against the tvem package in desktop R. Opens its card on the Analyses tab.',
    shows:
      'The effect of x1 rises from about 0 to a peak near 9 at x2 ≈ 0.25 and falls back, as the true f does (peak 8.9 at x2 ≈ 0.23); where the band excludes 0, x1 matters at that value of x2.',
    data: { package: 'mgcv', name: 'gamSim(3) (?gam.models)', file: 'examples/mgcv/gamsim3.csv' },
    constructs: [],
    paths: [],
    panel: { kind: 'tvem', outcome: 'y', time: 'x2', subject: '', varying: ['x1'], knots: 20 },
    settings: CB('ML'),
  },
  {
    id: 'nls-tvem',
    package: 'mgcv',
    title: 'Does an extra hour of work pay more with age? A time-varying effect model',
    source:
      'Tan, Shiyko, Li, Li & Dierker (2012), the TVEM, on the National Longitudinal Survey of Young Women, 1968–1988 (sampleSelection::nlswork)',
    links: [
      {
        label: 'Tan, Shiyko, Li, Li & Dierker (2012)',
        url: 'https://doi.org/10.1037/a0025814',
      },
      {
        label: '?nlswork (sampleSelection)',
        url: 'https://rdrr.io/cran/sampleSelection/man/nlswork.html',
      },
      {
        label: 'Quantitude S7E13: Time-varying effect models',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'All interviews of 4,709 young women aged 14 to 46 (28,443 rows, long format): log hourly wage on weekly hours worked, with an intercept and an hours effect that change smoothly with age, and standard errors clustered by woman. Checked against the tvem package in desktop R. Opens its card on the Analyses tab.',
    shows:
      'Up to about age 30 an extra weekly hour goes with 0.1–0.2% higher hourly wages, often not distinguishable from 0; from the early thirties the effect grows to about 0.8% per hour (0.0079 at 35), so 10 more hours a week go with about 8% higher wages.',
    data: {
      package: 'sampleSelection',
      name: 'nlswork (long)',
      file: 'examples/lcmsr/nlswork-long.csv',
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'tvem',
      outcome: 'ln_wage',
      time: 'age',
      subject: 'idcode',
      varying: ['hours'],
      knots: 20,
    },
    settings: CB('ML'),
  },
  {
    id: 'survival-aml',
    package: 'survival',
    title: 'Kaplan–Meier curves: maintenance chemotherapy for acute myelogenous leukaemia',
    source: 'survival, ?survfit.formula and ?aml (Miller 1997; Embury et al. 1977)',
    links: [
      { label: '?survfit.formula', url: 'https://rdrr.io/cran/survival/man/survfit.formula.html' },
      { label: '?aml', url: 'https://rdrr.io/cran/survival/man/aml.html' },
      { label: '?survdiff', url: 'https://rdrr.io/cran/survival/man/survdiff.html' },
    ],
    description:
      'The help page’s first example: survfit(Surv(time, status) ~ x, data = aml), weeks to relapse of 23 patients with acute myelogenous leukaemia, by whether chemotherapy was maintained, with the log-rank and Peto & Peto tests between the groups (survdiff). Opens its card on the Analyses tab.',
    shows:
      'Median remission lasts 31 weeks with maintenance and 23 without; neither upper bound is reached. The log-rank test does not reject equal survival at .05 (χ² = 3.40, df = 1, p = .065), with 7 relapses against 10.7 expected under maintenance.',
    data: { package: 'survival', name: 'aml' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'km',
      time: 'time',
      status: 'status',
      group: 'x',
      confType: 'log',
      riskTimes: [0, 20, 40, 60, 80, 100, 120, 140, 160],
      showCi: true,
    },
    settings: CB('ML'),
  },
  {
    id: 'metasem-digman97',
    package: 'metaSEM',
    title: 'Meta-analytic SEM: the Big Five’s higher-order factors (Digman 1997)',
    source: 'metaSEM, ?Digman97',
    links: [
      { label: '?Digman97', url: 'https://rdrr.io/cran/metaSEM/man/Digman97.html' },
      { label: '?tssem1', url: 'https://rdrr.io/cran/metaSEM/man/tssem1.html' },
      {
        label: 'Cheung & Chan (2005), Psychological Methods',
        url: 'https://doi.org/10.1037/1082-989X.10.1.40',
      },
    ],
    description:
      'Digman’s (1997) 14 studies of the Big Five (N = 4,496), each a correlation matrix of agreeableness (A), conscientiousness (C), emotional stability (ES), extraversion (E) and intellect (I): one row per study with its N and the ten correlations (A_C, A_ES, …). Two-stage SEM as on metaSEM’s help page: random-effects pooling with a diagonal heterogeneity matrix, then the two higher-order factors Alpha (A, C, ES) and Beta (E, I) drawn on the canvas. Runs in desktop R through the PLS Studio Helper (metaSEM needs OpenMx). Opens its card on the Analyses tab.',
    shows:
      'Stage 1 finds large heterogeneity (Q = 1220.33 on 130 df), so random effects are the right choice. Stage 2 fits well, χ² = 7.82 on 4 df with RMSEA 0.015, and Alpha and Beta correlate 0.378, as metaSEM run directly gives.',
    data: { package: 'metaSEM', name: 'Digman97', file: 'examples/metasem/digman97.csv' },
    constructs: [f('Alpha', ['A', 'C', 'ES']), f('Beta', ['E', 'I'])],
    paths: [],
    panel: { kind: 'metasem', n: 'N', method: 'REM', reType: 'Diag', acov: 'weighted' },
    settings: CB('ML'),
  },
  {
    id: 'semtree-lgcm',
    package: 'semtree',
    title: 'SEM tree: who changes differently in a growth curve',
    source: 'semtree, ?lgcm and the getting-started vignette',
    links: [
      { label: '?lgcm', url: 'https://rdrr.io/cran/semtree/man/lgcm.html' },
      {
        label: 'semtree: getting started',
        url: 'https://cran.r-project.org/web/packages/semtree/vignettes/getting-started.html',
      },
      {
        label: 'Brandmaier et al. (2013), Psychological Methods',
        url: 'https://doi.org/10.1037/a0030001',
      },
    ],
    description:
      'semtree’s simulated lgcm data (400 cases, five occasions o1–o5) with the documentation’s linear latent growth curve: intercept and slope with loadings 1 and 0–4, equal residual variances and free latent means. The SEM tree splits it on agegroup (ordered), training (categorical) and noise (numeric), as semtree’s documentation codes them. Runs in desktop R through the PLS Studio Helper (semtree needs OpenMx). Opens its card on the Analyses tab.',
    shows:
      'The first split is agegroup (LR = 1253.3 on 10 df): the younger group starts higher, intercept 5.02 against 1.97. Among the older, training splits again: the trained decline more slowly (slope −0.50 against −1.08). Noise, pure noise by design, is never used.',
    data: { package: 'semtree', name: 'lgcm', file: 'examples/semtree/lgcm.csv' },
    syntax: LGCM_SYNTAX,
    constructs: [],
    paths: [],
    panel: {
      kind: 'semtree',
      covariates: [
        { name: 'agegroup', type: 'ordered' },
        { name: 'training', type: 'categorical' },
        { name: 'noise', type: 'numeric' },
      ],
      method: 'naive',
      alpha: 0.05,
      maxDepth: 3,
      minN: 20,
      forest: false,
      trees: 50,
    },
    settings: CB('ML'),
  },
  {
    id: 'piecewisesem-keeley',
    package: 'piecewiseSEM',
    title: 'Piecewise SEM: fire severity and plant species richness',
    source: 'piecewiseSEM, ?psem',
    links: [
      { label: '?psem', url: 'https://rdrr.io/cran/piecewiseSEM/man/psem.html' },
      { label: '?keeley', url: 'https://rdrr.io/cran/piecewiseSEM/man/keeley.html' },
      {
        label: 'Lefcheck (2016), Methods in Ecology and Evolution',
        url: 'https://doi.org/10.1111/2041-210X.12512',
      },
    ],
    description:
      'Grace & Keeley (2006): 90 plots in California shrublands after wildfire, as shipped with piecewiseSEM (GPL-3). The help page’s model: stand age raises fire severity, severity lowers plant cover, cover raises species richness; each arrow’s equation is a linear model fitted on its own. Opens the Piecewise SEM card on the Analyses tab.',
    shows:
      'The diagram claims three independences (cover and richness of age, richness of severity, each given the variables before it); together they are rejected, Fisher’s C = 17.136 on 6 df (p = 0.009), mostly because age also affects richness (p = 0.047). Standardised paths: age → severity 0.454, severity → cover −0.437, cover → richness 0.329; AIC 1103.49.',
    data: { package: 'piecewiseSEM', name: 'keeley' },
    constructs: [v('age'), v('firesev'), v('cover'), v('rich')],
    paths: [
      ['age', 'firesev'],
      ['firesev', 'cover'],
      ['cover', 'rich'],
    ],
    panel: { kind: 'psem', families: {}, mixed: 'lme4', standardize: 'latent.linear' },
    settings: CB('ML'),
  },
  {
    id: 'ape-corbrownian-primates',
    package: 'ape',
    title: 'Phylogenetic regression: five primates on a tree (Brownian motion)',
    source: 'ape, ?corClasses',
    links: [
      { label: '?corClasses', url: 'https://rdrr.io/cran/ape/man/corClasses.html' },
      { label: '?corBrownian', url: 'https://rdrr.io/cran/ape/man/corBrownian.html' },
      {
        label: 'Lefcheck (2016), Methods in Ecology and Evolution',
        url: 'https://doi.org/10.1111/2041-210X.12512',
      },
    ],
    description:
      'ape’s documented example (GPL-2 | GPL-3): two traits, X and Y, of five primates, and their phylogeny. Related species share their history, so their values are not independent: Y is regressed on X by generalised least squares with the correlation Brownian motion implies (the shared branch length over the root-to-tip length), the species matched to the tree’s tips by name. The Piecewise SEM card fits each equation this way once a species column and a tree are given, as Lefcheck (2016) does for the Synalpheus shrimps. Opens its card on the Analyses tab.',
    shows:
      'Y = 2.500 + 0.432 X, the slope’s SE 0.286 (AIC 17.48), as gls(Y ~ X, correlation = corBrownian(1, tree, form = ~Species)) on the help page. One path between two variables leaves no pair unjoined: no independence claims to test.',
    data: { package: 'ape', name: 'primates', file: 'examples/ape/primates.csv' },
    constructs: [v('X'), v('Y')],
    paths: [['X', 'Y']],
    panel: {
      kind: 'psem',
      families: {},
      mixed: 'lme4',
      standardize: 'latent.linear',
      species: 'Species',
      tree: '((((Homo:0.21,Pongo:0.21):0.28,Macaca:0.49):0.13,Ateles:0.62):0.38,Galago:1.00);',
    },
    settings: CB('ML'),
  },
  {
    id: 'plssem-randomslopes',
    package: 'plssem',
    title: 'Multilevel PLS-SEM with random slopes (MC-PLSc)',
    source: 'plssem, vignette “Multilevel Models with plssem” (randomSlopes)',
    links: [
      {
        label: 'plssem: Multilevel Models with plssem',
        url: 'https://kss2k.github.io/plssem/articles/multilevel-models.html',
      },
      { label: '?randomSlopes', url: 'https://rdrr.io/cran/plssem/man/randomSlopes.html' },
      { label: 'plssem on CRAN', url: 'https://cran.r-project.org/package=plssem' },
    ],
    description:
      'plssem’s simulated randomSlopes data (3000 cases in 200 clusters) with its vignette’s random-slopes model: within clusters a factor fw of y1–y3 regressed on x1–x3, the slopes of x1 and x2 varying across clusters; between clusters a factor of the same items and both random slopes regressed on the cluster-level w1 and w2 (Clusters: Factors). Estimated by plssem’s Monte Carlo consistent PLS (MC-PLSc) with the project’s seed (1): the estimates depend on the seed, by about 0.005. The vignette prints no results, so the reference is plssem 0.2.0 itself, run directly with the same seed (scripts/validation/plssem_multilevel.R), which the card reproduces to 1e-6. Runs in desktop R through the PLS Studio Helper (the browser’s R has an older plssem). Opens its card on the Analyses tab; the Model tab’s PLS-SEM ignores the clustering.',
    shows:
      'Within clusters x1 has the largest effect on fw (0.483, then x2 0.393 and x3 0.190); its slope varies most across clusters (SD 0.190, x2’s 0.139). Between clusters w2 predicts x1’s slope (0.485) and the cluster level of fw only weakly (w1 0.160, w2 0.131). Treat the fit measures as descriptive: plssem says they are under development.',
    data: { package: 'plssem', name: 'randomSlopes', file: 'examples/plssem/randomSlopes.csv' },
    constructs: [f('fw', items('y', 3)), v('x1'), v('x2'), v('x3')],
    paths: [
      ['x1', 'fw'],
      ['x2', 'fw'],
      ['x3', 'fw'],
    ],
    multilevel: { column: 'cluster', between: 'factors', betweenCovariates: ['w1', 'w2'] },
    panel: {
      kind: 'plsmultilevel',
      slopes: [
        { from: 'x1', to: 'fw' },
        { from: 'x2', to: 'fw' },
      ],
      consistent: false,
      scheme: 'path',
      bootstrap: false,
      bootR: 500,
    },
    settings: { ...PLS('cSEM', false), missing: 'casewise', seed: 1 },
  },
  {
    id: 'rsem-mardia',
    package: 'rsem',
    title: 'Robust ML with missing data: exam scores',
    source: 'rsem, ?rsem.lavaan (mardiamv25)',
    links: [
      { label: '?rsem.lavaan', url: 'https://rdrr.io/cran/rsem/man/rsem.lavaan.html' },
      { label: '?mardiamv25', url: 'https://rdrr.io/cran/rsem/man/mardiamv25.html' },
    ],
    description:
      'Mardia, Kent & Bibby’s exam scores of 88 students, with 31 missing values in Vectors and in Statistics: two correlated factors, each of two scores, as on the help page (without its mean structure). Robust ML (Yuan & Zhang): atypical students are down-weighted, and the missing values are used through EM.',
    shows:
      'Look at the loadings and the factor correlation, estimated from all 88 students despite the 31 missing values. Robust ML down-weights atypical students, so its estimates and standard errors can differ from plain ML’s; switch the estimator to see by how much.',
    data: { package: 'rsem', name: 'mardiamv25' },
    constructs: [f('f1', ['Mechanics', 'Vectors']), f('f2', ['Analysis', 'Statistics'])],
    paths: [],
    correlations: [['f1', 'f2', 'construct']],
    settings: { ...CB('RML'), missing: 'fiml' },
  },
  {
    id: 'mice-nhanes',
    package: 'mice',
    title: 'Multiple imputation: cholesterol by age, hypertension and BMI',
    source: 'mice, ?pool.r.squared (nhanes)',
    links: [
      { label: '?pool.r.squared', url: 'https://rdrr.io/cran/mice/man/pool.r.squared.html' },
      { label: '?nhanes', url: 'https://rdrr.io/cran/mice/man/nhanes.html' },
    ],
    description:
      'The NHANES excerpt of mice’s help pages (25 people, a third of the values missing), as on ?pool.r.squared: mice(nhanes, seed = 16117) with its five imputations, then cholesterol regressed on age, hypertension and BMI in every imputed data set, pooled by Rubin’s rules. Here the regression is a path model of observed variables estimated by maximum likelihood (lavaan.mi): the pooled coefficients are those of the help page’s lm(); the standard errors are maximum-likelihood ones (divided by N rather than by the residual degrees of freedom) and so smaller than lm’s.',
    shows:
      'The pooled coefficients of age, hypertension and BMI on cholesterol equal those of the help page’s lm() over the five imputations; their standard errors are smaller than lm’s because maximum likelihood divides by N. A note about very different variances is expected and changes no estimate.',
    data: { package: 'mice', name: 'nhanes' },
    // (in nhanes's column order: mice's imputations depend on it)
    constructs: [v('age'), v('bmi'), v('hyp'), v('chl')],
    paths: [
      ['age', 'chl'],
      ['hyp', 'chl'],
      ['bmi', 'chl'],
    ],
    expectedMessages: [
      {
        pattern: 'observed variances are \\(at least\\) a factor',
        level: 'note',
        why: 'Cholesterol in mg/dL has a variance a thousand times that of age coded 1–3; lavaan’s advice on rescaling changes no estimate.',
      },
    ],
    settings: { ...CB('ML'), missing: 'mi', miImputations: 5, seed: 16117 },
  },
  {
    id: 'lavaanmi-hs',
    package: 'lavaan.mi',
    title: 'CFA with multiply imputed data',
    source: 'lavaan.mi, ?lavaan.mi and ?HS20imps',
    links: [
      { label: '?lavaan.mi', url: 'https://rdrr.io/cran/lavaan.mi/man/lavaan.mi.html' },
      { label: '?HS20imps', url: 'https://rdrr.io/cran/lavaan.mi/man/HS20imps.html' },
    ],
    description:
      'The three-factor CFA of lavaan’s ?cfa on Holzinger & Swineford’s tests with the help page’s missing values (x5: the lowest 30% deleted; x9: the youngest 30%), imputed as ?HS20imps does: Amelia with age and school as auxiliary variables (school nominal), 20 imputations, seed 456, which gives the HS20imps data sets exactly. The CFA in each, pooled by Rubin’s rules (lavaan.mi’s cfa.mi).',
    shows:
      'The pooled loadings and variances of the three-factor CFA, combined over the 20 imputations by Rubin’s rules, equal lavaan.mi’s cfa.mi on HS20imps. Compare with the complete-data lavaan example to see what the deleted values of x5 and x9 change.',
    data: { package: 'lavaan.mi', name: 'HSMiss', file: 'examples/mi/HSMiss.csv' },
    constructs: [
      f('visual', ['x1', 'x2', 'x3']),
      f('textual', ['x4', 'x5', 'x6']),
      f('speed', ['x7', 'x8', 'x9']),
    ],
    paths: [],
    settings: {
      ...CB('ML'),
      missing: 'mi',
      miImputations: 20,
      seed: 456,
      miMethod: 'amelia',
      miAuxiliary: ['ageyr', 'agemo', 'school'],
      miNominal: ['school'],
    },
  },
  {
    id: 'weightit-lalonde',
    package: 'WeightIt',
    title: 'Job training: entropy balancing weights',
    source: 'WeightIt, vignette “Estimate Balancing Weights” (lalonde)',
    links: [
      {
        label: 'WeightIt: Getting started',
        url: 'https://ngreifer.github.io/WeightIt/articles/WeightIt.html',
      },
      { label: '?weightit', url: 'https://rdrr.io/cran/WeightIt/man/weightit.html' },
    ],
    description:
      'Lalonde (1986), as in WeightIt’s introductory vignette: the effect of job training on 1978 earnings for the trainees (ATT) with entropy-balancing weights (method = "ebal"), then lm_weightit() with the covariates and their interactions with treatment, averaged over the trainees by g-computation, with standard errors that account for estimating the weights. Reproduces the vignette: 1273 (SE 770). The vignette starts with logistic propensity-score weights; switch the card’s weights to compare. Opens its card on the Analyses tab.',
    shows:
      'The effect on the trainees: 1273 (SE 770), the vignette’s values. Entropy balancing makes the weighted non-participants’ covariate means equal the trainees’, so the balance table should show no differences; switch to propensity-score weights to see how the estimate moves.',
    data: { package: 'MatchIt', name: 'lalonde' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'match',
      treatment: 'treat',
      covariates: ['age', 'educ', 'race', 'married', 'nodegree', 're74', 're75'],
      outcome: 're78',
      method: 'weighting',
      estimand: 'ATT',
      effectModel: 'dr',
      weightMethod: 'ebal',
    },
    settings: CB('ML'),
  },
  {
    id: 'genpathmox-csibank',
    package: 'genpathmox',
    title: 'Bank customers: PATHMOX segmentation tree',
    source: 'genpathmox, ?pls.pathmox (csibank)',
    links: [
      { label: '?pls.pathmox', url: 'https://rdrr.io/cran/genpathmox/man/pls.pathmox.html' },
      { label: '?csibank', url: 'https://rdrr.io/cran/genpathmox/man/csibank.html' },
    ],
    description:
      'Satisfaction and loyalty of 1707 customers of a Spanish bank: does the model differ by gender, age, education, occupation or region? PATHMOX splits by age and then education and region. Consistent PLS, as on the help page. Opens its card on the Analyses tab.',
    shows:
      'The tree splits first by age, then by education and region: seven nodes, as on the help page. Compare the path coefficients of the terminal segments to see where satisfaction and loyalty are driven differently from the whole sample.',
    data: { package: 'genpathmox', name: 'csibank' },
    constructs: [
      c('QUAL', items('qual', 7)),
      f('IMAG', items('imag', 6)),
      f('VAL', items('val', 4)),
      f('SAT', items('sat', 3)),
      f('LOY', items('loy', 3)),
    ],
    paths: [
      ['QUAL', 'VAL'],
      ['IMAG', 'SAT'],
      ['QUAL', 'SAT'],
      ['VAL', 'SAT'],
      ['IMAG', 'LOY'],
      ['SAT', 'LOY'],
    ],
    segmentation: {
      method: 'pathmox',
      segments: [
        { column: 'Gender' },
        { column: 'Age', order: ['<=25', '26-35', '36-45', '46-55', '56-65', '>=66'] },
        {
          column: 'Education',
          order: ['Unfinished', 'Elementary', 'Highschool', 'Undergrad', 'Graduated'],
        },
        { column: 'Occupation' },
        { column: 'Region' },
      ],
    },
    settings: CSEM(),
  },
  {
    id: 'csem-bergami',
    package: 'cSEM',
    title: 'Organisational identification',
    source: 'cSEM, ?BergamiBagozzi2000 (Henseler 2021)',
    links: [
      {
        label: '?BergamiBagozzi2000',
        url: 'https://rdrr.io/cran/cSEM/man/BergamiBagozzi2000.html',
      },
    ],
    description:
      'Bergami & Bagozzi (2000): organisational prestige and identification predicting affective commitment (love and joy), with gender as a single-indicator composite. Factorial scheme, PLSc.',
    shows:
      'Look at prestige → identification and at identification → love and joy next to the direct paths from prestige: together they say whether identification carries prestige’s effect onto affective commitment. Gender enters as a single-indicator composite, a control for the commitment paths.',
    data: { package: 'cSEM', name: 'BergamiBagozzi2000' },
    constructs: [
      f('OrgPres', items('cei', 8)),
      f('OrgIden', items('ma', 6)),
      f('AffLove', ['orgcmt1', 'orgcmt2', 'orgcmt3', 'orgcmt7']),
      f('AffJoy', ['orgcmt5', 'orgcmt8']),
      c('Gender', ['gender']),
    ],
    paths: [
      ['OrgPres', 'OrgIden'],
      ...fan(['OrgPres', 'OrgIden', 'Gender'], ['AffLove', 'AffJoy']),
    ],
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'csem-ordpls',
    package: 'cSEM',
    title: 'Organisational identification with ordinal items (OrdPLSc)',
    source: 'cSEM, ?predict (OrdPLScPredict example; BergamiBagozzi2000)',
    links: [
      { label: '?predict', url: 'https://rdrr.io/cran/cSEM/man/predict.html' },
      {
        label: '?BergamiBagozzi2000',
        url: 'https://rdrr.io/cran/cSEM/man/BergamiBagozzi2000.html',
      },
      {
        label: '?calculateIndicatorCor',
        url: 'https://rdrr.io/cran/cSEM/man/calculateIndicatorCor.html',
      },
    ],
    description:
      'The OrdPLScPredict example of cSEM’s ?predict help page: the Bergami & Bagozzi (2000) rating-scale items as ordered factors, so csem() estimates ordinal consistent PLS (OrdPLSc; Schuberth, Henseler & Dijkstra 2018) from polychoric correlations, with csem()’s defaults. All 305 respondents (the help page estimates on the first 250 to predict the rest). Every item is marked ordinal (right-click an indicator → Treat as continuous to compare with PLSc).',
    shows:
      'The Algorithm card reads OrdPLSc: weights, loadings and paths come from the polychoric correlations of the ordinal items, so organisational prestige → identification is 0.40 and identification → joy 0.75. Switch PLSc off for OrdPLS, or treat the items as continuous to see how much the Pearson correlations attenuate the estimates.',
    data: { package: 'cSEM', name: 'BergamiBagozzi2000' },
    constructs: [
      f('OrgPres', items('cei', 8)),
      f('OrgIden', items('ma', 6)),
      f('AffJoy', ['orgcmt1', 'orgcmt2', 'orgcmt3', 'orgcmt7']),
      f('AffLove', ['orgcmt5', 'orgcmt6', 'orgcmt8']),
    ],
    paths: [
      ['OrgPres', 'OrgIden'],
      ['OrgIden', 'AffLove'],
      ['OrgIden', 'AffJoy'],
    ],
    ordered: [
      ...items('cei', 8),
      ...items('ma', 6),
      ...['orgcmt1', 'orgcmt2', 'orgcmt3', 'orgcmt7', 'orgcmt5', 'orgcmt6', 'orgcmt8'],
    ],
    expectedMessages: [
      {
        pattern: 'correlate with mixed signs',
        why: 'AffLove’s items (orgcmt5, 6, 8) are worded against prestige, so the HTMT sign check notes OrgPres and AffLove.',
        level: 'note',
      },
    ],
    settings: CSEM(),
  },
  {
    id: 'csem-switching',
    package: 'cSEM',
    title: 'Switching intention: an interaction',
    source: 'cSEM, ?Switching (Henseler 2021)',
    links: [{ label: '?Switching', url: 'https://rdrr.io/cran/cSEM/man/Switching.html' }],
    description:
      'Does investment in a relationship moderate the effect of satisfaction on the intention to switch? cSEM models the interaction term INV.SAT as the product of the construct scores. Factorial scheme, consistent PLS, as on the help page.',
    shows:
      'Look at the path of the interaction term INV.SAT into INT: it says how the effect of satisfaction on switching intention changes with one standard deviation more investment. The paths of INV and SAT are then their effects at average levels of the other.',
    data: { package: 'cSEM', name: 'Switching' },
    constructs: [f('INV', items('INV', 4)), f('SAT', items('SAT', 3)), f('INT', items('INT', 2))],
    paths: [
      ['INV', 'INT'],
      ['SAT', 'INT'],
    ],
    moderations: [['INV', 'SAT', 'INT']],
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'csem-russett',
    package: 'cSEM',
    title: 'Agricultural inequality and political instability',
    source: 'cSEM, ?Russett (Henseler 2021)',
    links: [{ label: '?Russett', url: 'https://rdrr.io/cran/cSEM/man/Russett.html' }],
    description:
      'Russett’s (1964) data on 47 countries: composites of agricultural inequality and industrial development predicting political instability.',
    shows:
      'Look at the two paths into political instability and its R² across the 47 countries: which of agricultural inequality and industrial development goes with more instability. The weights show which indicators shape each composite.',
    data: { package: 'cSEM', name: 'Russett' },
    constructs: [
      c('AgrIneq', ['gini', 'farm', 'rent']),
      c('IndDev', ['gnpr', 'labo']),
      c('PolInst', ['inst', 'ecks', 'deat', 'stab', 'dict']),
    ],
    paths: [
      ['AgrIneq', 'PolInst'],
      ['IndDev', 'PolInst'],
    ],
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'csem-lancelot',
    package: 'cSEM',
    title: 'Privacy, trust and risk: mediation',
    source: 'cSEM, ?LancelotMiltgenetal2016 (Henseler 2021)',
    links: [
      {
        label: '?LancelotMiltgenetal2016',
        url: 'https://rdrr.io/cran/cSEM/man/LancelotMiltgenetal2016.html',
      },
    ],
    description:
      'Privacy concerns affect the intention to provide data directly and through trust and perceived risk (N = 1090). Bootstrap the indirect effects.',
    shows:
      'Bootstrap, then read the indirect effects of privacy concerns on the intention to provide data, through trust and through risk, next to the direct path. An indirect effect whose bootstrap interval excludes zero is evidence of mediation.',
    data: { package: 'cSEM', name: 'LancelotMiltgenetal2016' },
    constructs: [
      f('Trust', ['trust1', 'trust2']),
      f('PrCon', items('privcon', 4)),
      f('Risk', items('risk', 3)),
      f('Int', ['intent1', 'intent2']),
    ],
    paths: [
      ['Trust', 'Int'],
      ['PrCon', 'Int'],
      ['Risk', 'Int'],
      ['Trust', 'Risk'],
      ['PrCon', 'Risk'],
      ['PrCon', 'Trust'],
    ],
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'csem-benitez',
    package: 'cSEM',
    title: 'Social media capability and performance',
    source: 'cSEM, ?Benitezetal2020',
    links: [
      { label: '?Benitezetal2020', url: 'https://rdrr.io/cran/cSEM/man/Benitezetal2020.html' },
    ],
    description:
      'Benitez et al. (2020): firms’ social media capability (a composite) between external and internal social media use and business process performance, with firm size and industry as control composites.',
    shows:
      'Look at SMC → BPP, the effect of social media capability on business process performance with firm size and industry held constant, and at the paths of external and internal use into the capability; the indirect effects carry use through capability to performance.',
    data: { package: 'cSEM', name: 'Benitezetal2020' },
    constructs: [
      f('SEXB', items('SEXB', 4)),
      f('SEMB', items('SEMB', 4)),
      c('SMC', items('SMC', 4)),
      c('BPP', items('BPP', 5)),
      c('FS', ['FirmSize']),
      c('Ind', items('Industry', 3)),
    ],
    paths: [
      ['SEXB', 'SMC'],
      ['SEMB', 'SMC'],
      ['SMC', 'BPP'],
      ['Ind', 'BPP'],
      ['FS', 'BPP'],
    ],
    settings: CSEM(true, 'factor', 6),
  },
  {
    id: 'seminr-mobi',
    package: 'seminr',
    title: 'Mobile phone satisfaction (ECSI)',
    source: 'seminr, demo("seminr-pls-ecsi")',
    links: [
      {
        label: 'demo seminr-pls-ecsi',
        url: 'https://github.com/sem-in-r/seminr/blob/master/demo/seminr-pls-ecsi.R',
      },
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
    ],
    description:
      'The ECSI model on seminr’s mobi data: seven composites (Mode A), complaints as a single item.',
    shows:
      'Look at the paths into satisfaction and loyalty and at their R²; bootstrap (1,000 subsamples, as the demo) for intervals. Complaints is a single item, so its loading is 1 by construction.',
    data: { package: 'seminr', name: 'mobi' },
    constructs: MOBI,
    paths: [
      ...fan(['Image'], ['Expectation', 'Satisfaction', 'Loyalty']),
      ...fan(['Expectation'], ['Quality', 'Value', 'Satisfaction']),
      ...fan(['Quality'], ['Value', 'Satisfaction']),
      ['Value', 'Satisfaction'],
      ['Satisfaction', 'Complaints'],
      ['Satisfaction', 'Loyalty'],
      ['Complaints', 'Loyalty'],
    ],
    settings: SEMINR(1000),
  },
  {
    id: 'rigdon-determinacy',
    package: 'lavaan',
    title: 'Factor indeterminacy: how well can any score stand in for a factor?',
    source:
      'Rigdon, Becker & Sarstedt (2019), Multivariate Behavioral Research 54(3); Guttman (1955); on seminr’s mobi data',
    links: [
      {
        label: 'Rigdon, Becker & Sarstedt (2019), factor indeterminacy as metrological uncertainty',
        url: 'https://doi.org/10.1080/00273171.2018.1535420',
      },
      {
        label: 'Guttman (1955), British Journal of Statistical Psychology 8(2)',
        url: 'https://doi.org/10.1111/j.2044-8317.1955.tb00321.x',
      },
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
    ],
    description:
      'Image (IMAG1–5), satisfaction (CUSA1–3) and loyalty (CUSL1–3) as common factors, satisfaction regressed on image, loyalty on both, ML (χ² = 71.65 on 41 df, CFI .964). A common factor is not determined by its indicators: infinitely many scores fit the model equally well. Rigdon, Becker & Sarstedt read that as uncertainty about what the factor is. The Reliability tab’s table “How well scores stand in for each factor” gives the best score’s correlation with the factor (determinacy), the lowest correlation two equally valid scores can have (Guttman’s 2ρ² − 1), and the plain sum score’s correlation with the factor. Checked against lavaan’s fs.determinacy in desktop R.',
    shows:
      'Determinacy .913 for image, .937 for satisfaction and .918 for loyalty: even the best scores leave some doubt. Two equally valid image scores may correlate only .668 (Guttman’s minimum), so “the” image score is not one thing. The sum scores correlate .854, .881 and .765 with their factors: loyalty’s is lowest because CUSL2 loads weakly (.12 standardised) yet counts as much as the others in the sum.',
    data: { package: 'seminr', name: 'mobi' },
    tags: ['Reliability', 'Factor scores'],
    constructs: [],
    paths: [],
    syntax: [
      'Image =~ IMAG1 + IMAG2 + IMAG3 + IMAG4 + IMAG5',
      'Satisfaction =~ CUSA1 + CUSA2 + CUSA3',
      'Loyalty =~ CUSL1 + CUSL2 + CUSL3',
      'Satisfaction ~ Image',
      'Loyalty ~ Satisfaction + Image',
    ].join('\n'),
    settings: CB('ML'),
  },
  {
    id: 'rigdon-sum-scores',
    package: 'cSEM',
    title: 'Is PLS better than sum scores? A benchmark on the ECSI model',
    source:
      'Rigdon (2012), Long Range Planning 45(5–6); Henseler et al. (2014), Organizational Research Methods 17(2); on seminr’s mobi data',
    links: [
      {
        label: 'Rigdon (2012), rethinking partial least squares path modeling',
        url: 'https://doi.org/10.1016/j.lrp.2012.09.010',
      },
      {
        label:
          'Henseler, Dijkstra, Sarstedt, Ringle, Diamantopoulos, Straub, Ketchen, Hair, Hult & Calantone (2014)',
        url: 'https://doi.org/10.1177/1094428114526928',
      },
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
    ],
    description:
      'The ECSI model without complaints (six composites, Mode A, path scheme). Rigdon (2012) asked PLS users to show that the weights earn their keep: refit the same model with equal (unit) weights, sum scores, and compare. The Sum-score benchmark tab sets the paths and R² of both side by side and gives each construct’s correlation between its PLS score and its sum score. Checked against cSEM with .approach_weights = "unit" in desktop R.',
    shows:
      'The PLS and sum scores correlate above .997 for five of the six constructs, and the paths barely move (quality → satisfaction .513 either way), so for them the weighting adds little. Loyalty is the exception: its scores correlate .924, and its R² drops from .452 to .360 with sum scores (satisfaction → loyalty .508 against .439): there, PLS’s weights do matter.',
    data: { package: 'seminr', name: 'mobi' },
    tags: ['Composites'],
    constructs: [
      c('Image', items('IMAG', 5), 'A'),
      c('Expectation', items('CUEX', 3), 'A'),
      c('Quality', items('PERQ', 7), 'A'),
      c('Value', items('PERV', 2), 'A'),
      c('Satisfaction', items('CUSA', 3), 'A'),
      c('Loyalty', items('CUSL', 3), 'A'),
    ],
    paths: [
      ['Image', 'Expectation'],
      ['Expectation', 'Quality'],
      ['Expectation', 'Value'],
      ['Quality', 'Value'],
      ['Image', 'Satisfaction'],
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
      ['Value', 'Satisfaction'],
      ['Image', 'Loyalty'],
      ['Satisfaction', 'Loyalty'],
    ],
    settings: PLS('cSEM', false),
  },
  {
    id: 'sample-bifactor',
    package: 'lavaan',
    title: 'Bifactor CFA: customer participation behaviour',
    source:
      'Cañizares-Cedeño (2026), Zenodo 10.5281/zenodo.23301690 (CC BY 4.0); the study’s 09_bifactor.R',
    links: [{ label: 'Data and code on Zenodo', url: 'https://doi.org/10.5281/zenodo.23301690' }],
    description:
      'A general factor of all 14 items of the Customer Participation Behavior scale, and four specific factors, on 429 students at six Ecuadorian universities: information seeking (IS), information sharing (ISH), responsible behaviour (RB) and personal interaction (PI). All factors are uncorrelated, with variances of 1; MLR with FIML, the settings of the study’s own code.',
    shows:
      'Robust CFI 0.911, RMSEA 0.070 and SRMR 0.061 on 63 df, χ² 185.359 (198.588 scaled), a proper solution. The general factor dominates: ECV 0.543 and ω 0.867 with ωH 0.752, so most of the reliable variance is general. Specific loadings vary: PI3 keeps 0.84, while PI1 has 0.03 and RB1 −0.26, so those specific factors are not well defined once the general factor is in, and PI3’s residual variance is close to 0 (0.002), near the boundary of a proper solution. Ask whether subscale scores add anything here.',
    data: {
      package: 'lavaan',
      name: 'CPB survey (Cañizares-Cedeño 2026)',
      file: 'examples/samples/bifactor_cpb.csv',
    },
    tags: ['Bifactor'],
    constructs: [],
    paths: [],
    syntax: [
      'GEN =~ NA*IS1 + IS2 + IS3 + ISH1 + ISH2 + ISH3 + ISH4 + RB1 + RB2 + RB3 + RB4 + PI1 + PI3 + PI5',
      'GEN ~~ 1*GEN',
      'IS =~ NA*IS1 + IS2 + IS3',
      'IS ~~ 1*IS',
      'ISH =~ NA*ISH1 + ISH2 + ISH3 + ISH4',
      'ISH ~~ 1*ISH',
      'RB =~ NA*RB1 + RB2 + RB3 + RB4',
      'RB ~~ 1*RB',
      'PI =~ NA*PI1 + PI3 + PI5',
      'PI ~~ 1*PI',
      'GEN ~~ 0*IS',
      'GEN ~~ 0*ISH',
      'GEN ~~ 0*RB',
      'GEN ~~ 0*PI',
      'IS ~~ 0*ISH',
      'IS ~~ 0*RB',
      'IS ~~ 0*PI',
      'ISH ~~ 0*RB',
      'ISH ~~ 0*PI',
      'RB ~~ 0*PI',
    ].join('\n'),
    settings: { ...CB('MLR'), missing: 'fiml' },
  },
  {
    id: 'sample-tam',
    package: 'cSEM',
    title: 'Technology acceptance (TAM): AI design tools',
    source: 'Verisya (2026), Zenodo 10.5281/zenodo.22206708 (CC BY 4.0)',
    links: [{ label: 'Data on Zenodo', url: 'https://doi.org/10.5281/zenodo.22206708' }],
    description:
      'The technology acceptance model on survey data from UI/UX designers using AI design tools: perceived ease of use and usefulness drive the intention to use, with self-efficacy and trust as antecedents. This structure is the classic TAM on the study’s items, not necessarily the study’s own model. N = 273 here (the record speaks of 272 responses).',
    shows:
      'Perceived usefulness is the stronger driver of intention (0.644, against 0.298 for ease of use), and self-efficacy → ease of use is 0.942. The R² values, 0.86 to 0.89, are very high for survey data, as are the correlations between constructs: check discriminant validity (HTMT) before believing them.',
    data: {
      package: 'cSEM',
      name: 'TAM survey (Verisya 2026)',
      file: 'examples/samples/tam_ai_design_tools.csv',
    },
    constructs: [
      c('SE', items('SE', 7), 'A'),
      c('TR', items('TR', 6), 'A'),
      c('PEOU', items('PEOU', 6), 'A'),
      c('PU', items('PU', 6), 'A'),
      c('BI', items('BI', 6), 'A'),
    ],
    paths: [
      ['SE', 'PEOU'],
      ['TR', 'PU'],
      ['PEOU', 'PU'],
      ['PEOU', 'BI'],
      ['PU', 'BI'],
    ],
    settings: PLS('cSEM', false),
  },
  {
    id: 'sample-utaut',
    package: 'cSEM',
    title: 'UTAUT: a digital bank in Medan',
    source: 'Purba (2026), Zenodo 10.5281/zenodo.21942087 (CC BY 4.0)',
    links: [{ label: 'Data on Zenodo', url: 'https://doi.org/10.5281/zenodo.21942087' }],
    description:
      'The unified theory of acceptance and use of technology on survey data about SeaBank: performance expectancy, effort expectancy, social influence and facilitating conditions predicting behavioural intention. The 194 eligible respondents of 200; items only.',
    shows:
      'Effort expectancy and social influence lead (both 0.34), then facilitating conditions (0.18) and performance expectancy (0.125), with R² 0.906. An R² this high with loadings around 0.9 suggests the constructs overlap: look at HTMT and at the inner VIFs before reading the paths apart.',
    data: {
      package: 'cSEM',
      name: 'UTAUT survey (Purba 2026)',
      file: 'examples/samples/utaut_seabank.csv',
    },
    constructs: [
      c('PE', items('PE', 4), 'A'),
      c('EE', items('EE', 4), 'A'),
      c('SI', items('SI', 3), 'A'),
      c('FC', items('FC', 4), 'A'),
      c('BI', items('BI', 4), 'A'),
    ],
    paths: [
      ['PE', 'BI'],
      ['EE', 'BI'],
      ['SI', 'BI'],
      ['FC', 'BI'],
    ],
    settings: PLS('cSEM', false),
  },
  {
    id: 'sample-retention',
    package: 'cSEM',
    title: 'Employee retention: workload and leaving',
    source: 'Inegbedion et al. (2020), Heliyon; data on Dryad, 10.5061/dryad.612jm6434 (CC0)',
    links: [
      { label: 'Data on Dryad', url: 'https://doi.org/10.5061/dryad.612jm6434' },
      { label: 'Paper', url: 'https://doi.org/10.1016/j.heliyon.2020.e03160' },
    ],
    description:
      'Does a heavy workload relative to colleagues push employees to leave? Perceived workload predicts fulfilment in the job and the intention to leave, on a survey of employees of multinationals and universities in Nigeria. Fulfilment and leaving are single items, and this structure is an illustration, not the study’s own model. A second job-satisfaction column is an exact copy of the first in the deposit, and is left out.',
    shows:
      'Workload relative to others goes with the intention to leave (0.7), and fulfilment adds almost nothing (0.043), with R² 0.504. The single items have no measurement model, so their reliabilities are not assessed.',
    data: {
      package: 'cSEM',
      name: 'Workload survey (Inegbedion et al. 2020)',
      file: 'examples/samples/retention_workload.csv',
    },
    constructs: [
      c('Workload', items('WL', 5), 'A'),
      c('Fulfilment', ['FULFIL'], 'A'),
      c('Leaving', ['LEAVE'], 'A'),
    ],
    paths: [
      ['Workload', 'Fulfilment'],
      ['Workload', 'Leaving'],
      ['Fulfilment', 'Leaving'],
    ],
    settings: PLS('cSEM', false),
  },
  {
    id: 'seminr-copula',
    package: 'seminr',
    title: 'Gaussian copulas in a PLS-SEM model',
    source: 'seminr, mobi; Hult et al. (2018); Park & Gupta (2012)',
    links: [
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
      { label: 'Hult et al. 2018', url: 'https://doi.org/10.1509/jim.17.0151' },
    ],
    description:
      'Are customer expectation and perceived quality endogenous in the equation of satisfaction? A Gaussian copula term for each predictor tests it without instruments: right-click a path to add one. Estimated by the built-in engine, whose bootstrap recomputes the terms in every sample; plain seminr calls give the same estimates.',
    shows:
      'The terms are 0.195 (Expectation) and 0.356 (Quality), which move Expectation → Satisfaction to −0.114 and Quality → Satisfaction to 0.404 (R² 0.649). Bootstrap to test them, and read the normality column first: near-normal scores make the term almost collinear with its predictor, which is what these large shifts warn of.',
    // (shipped: the built-in engine estimates it, so opening it needs no R and no package download)
    data: { package: 'seminr', name: 'mobi', file: 'examples/samples/mobi.csv' },
    constructs: MOBI.filter((k) =>
      ['Expectation', 'Quality', 'Satisfaction', 'Loyalty'].includes(k.name),
    ),
    paths: [
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
      ['Satisfaction', 'Loyalty'],
    ],
    copulas: [
      ['Expectation', 'Satisfaction'],
      ['Quality', 'Satisfaction'],
    ],
    settings: SEMINR(1000),
  },
  {
    id: 'sempls-qsquared',
    package: 'cSEM',
    title: 'Mobile phone satisfaction: blindfolding Q²',
    source:
      'semPLS, ?qSquared (ECSImobi on mobi): qSquared(ecsi, d = 4, impfun = meanimp, dlines = FALSE)',
    links: [
      { label: '?qSquared', url: 'https://rdrr.io/cran/semPLS/man/semplsGOF.html' },
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
    ],
    description:
      'The ECSI model of semPLS’s help page (sempls with the centroid scheme), and Stone–Geisser Q² from blindfolding with omission distance 4. The blindfolding card omits single data points and replaces them by the indicator means (Wold’s procedure, as SmartPLS): semPLS’s qSquared with impfun = meanimp and dlines = FALSE, its reference here. The help page calls qSquared with its defaults instead, omitting whole rows of each block and refitting with pairwise correlations, which a cSEM fit on complete data cannot do; its Q² values differ. Estimated with cSEM (semPLS is not available in the browser). Opens its card on the Analyses tab.',
    shows:
      'On the blindfolding card, read Q² for each endogenous construct (omission distance 4): above zero, the model predicts the omitted data points better than their means. The values equal semPLS’s qSquared with mean imputation; the help page’s default call gives different Q².',
    data: { package: 'seminr', name: 'mobi' },
    constructs: MOBI,
    paths: [
      ...fan(['Image'], ['Expectation', 'Satisfaction', 'Loyalty']),
      ...fan(['Expectation'], ['Quality', 'Value', 'Satisfaction']),
      ...fan(['Quality'], ['Value', 'Satisfaction']),
      ['Value', 'Satisfaction'],
      ['Satisfaction', 'Complaints'],
      ['Satisfaction', 'Loyalty'],
      ['Complaints', 'Loyalty'],
    ],
    assessment: { tab: 'blindfold', distance: 4 },
    settings: { ...PLS('cSEM', false, 'centroid'), stopExp: 7, maxIter: 20 },
  },
  {
    id: 'seminr-interaction',
    package: 'seminr',
    title: 'Moderated satisfaction',
    source: 'seminr, demo("seminr-pls-interaction")',
    links: [
      {
        label: 'demo seminr-pls-interaction',
        url: 'https://github.com/sem-in-r/seminr/blob/master/demo/seminr-pls-interaction.R',
      },
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
    ],
    description:
      'Do expectations and value moderate the effect of image on satisfaction? Two-stage interaction terms (the demo also shows the orthogonalising and product-indicator approaches).',
    shows:
      'Look at the two interaction paths into satisfaction, image × expectation and image × value: each says how image’s effect changes with one standard deviation more of the moderator. Bootstrap (500 subsamples, as the demo) to see whether they differ from zero.',
    data: { package: 'seminr', name: 'mobi' },
    constructs: [MOBI[0], MOBI[1], MOBI[3], MOBI[4]],
    paths: [
      ['Image', 'Satisfaction'],
      ['Expectation', 'Satisfaction'],
      ['Value', 'Satisfaction'],
    ],
    moderations: [
      ['Image', 'Expectation', 'Satisfaction'],
      ['Image', 'Value', 'Satisfaction'],
    ],
    settings: SEMINR(500),
  },
  {
    id: 'seminr-interaction-methods',
    package: 'seminr',
    title: 'Orthogonalising and product-indicator interaction terms',
    source: 'seminr, ?interaction_term',
    links: [
      { label: '?interaction_term', url: 'https://rdrr.io/cran/seminr/man/interaction_term.html' },
      { label: '?mobi', url: 'https://rdrr.io/cran/seminr/man/mobi.html' },
    ],
    description:
      'The help-page example: image × expectation as an orthogonalised term and image × value from product indicators, both predicting satisfaction with the main effects. Select a moderation arrow to switch its term between two-stage, orthogonalising and product indicators.',
    shows:
      'The paths on satisfaction equal ?interaction_term in seminr 2.5.0: image 0.4532, expectation 0.1705, value 0.3122, image × expectation −0.1672, image × value 0.0221. Higher expectations weaken image’s effect somewhat, while value hardly changes it.',
    data: { package: 'seminr', name: 'mobi' },
    constructs: [MOBI[0], MOBI[1], MOBI[3], MOBI[4]],
    paths: [
      ['Image', 'Satisfaction'],
      ['Expectation', 'Satisfaction'],
      ['Value', 'Satisfaction'],
    ],
    moderations: [
      ['Image', 'Expectation', 'Satisfaction', 'orthogonal'],
      ['Image', 'Value', 'Satisfaction', 'product_indicator'],
    ],
    settings: SEMINR(500),
  },
  {
    id: 'seminr-corprep',
    package: 'seminr',
    title: 'Corporate reputation (PLS-SEM primer)',
    source: 'seminr, corp_rep_data; Hair et al. (2021), chapter 5',
    links: [
      { label: '?corp_rep_data', url: 'https://rdrr.io/cran/seminr/man/corp_rep_data.html' },
      {
        label: 'Hair et al. (2021), PLS-SEM using R (open access)',
        url: 'https://doi.org/10.1007/978-3-030-80519-7',
      },
    ],
    description:
      'The extended corporate reputation model: quality, performance, CSR and attractiveness (Mode B) driving competence and likeability, satisfaction and loyalty. Missing values (-99) are replaced by indicator means; 1,000 bootstrap subsamples with seed 123, as in the book.',
    shows:
      'Chapter 6 of the book, reproduced: QUAL → COMP 0.430, LIKE → CUSA 0.436, CUSA → CUSL 0.505, with R² 0.631 for COMP and 0.562 for CUSL. QUAL has the strongest total effect on loyalty (0.248), while COMP has no effect on CUSL (f² 0.000).',
    data: { package: 'seminr', name: 'corp_rep_data', na: [-99] },
    constructs: [
      c('QUAL', items('qual_', 8)),
      c('PERF', items('perf_', 5)),
      c('CSOR', items('csor_', 5)),
      c('ATTR', items('attr_', 3)),
      c('COMP', items('comp_', 3), 'A'),
      c('LIKE', items('like_', 3), 'A'),
      c('CUSA', ['cusa'], 'A'),
      c('CUSL', items('cusl_', 3), 'A'),
    ],
    paths: [
      ...fan(['QUAL', 'PERF', 'CSOR', 'ATTR'], ['COMP', 'LIKE']),
      ...fan(['COMP', 'LIKE'], ['CUSA', 'CUSL']),
      ['CUSA', 'CUSL'],
    ],
    settings: SEMINR(1000, { seed: 123 }),
  },
  {
    id: 'seminr-influencer',
    package: 'seminr',
    title: 'Influencer marketing',
    source: 'seminr, demo("seminr-pls-influencer") (Hair et al. 2021)',
    links: [
      {
        label: 'demo seminr-pls-influencer',
        url: 'https://github.com/sem-in-r/seminr/blob/master/demo/seminr-pls-influencer.R',
      },
      { label: '?influencer_data', url: 'https://rdrr.io/cran/seminr/man/influencer_data.html' },
      {
        label: 'Hair et al. (2021), PLS-SEM using R (open access)',
        url: 'https://doi.org/10.1007/978-3-030-80519-7',
      },
    ],
    description:
      'Self-influencer congruence, likeability and quality predicting purchase intention and willingness to pay; perceived influencer credibility moderates the quality effect.',
    shows:
      'Look at the paths into purchase intention and at the moderation PQ × PIC: how the effect of perceived quality on purchase intention changes with the influencer’s credibility. PI → WTP carries intention on to willingness to pay; bootstrap (500 subsamples) for intervals.',
    data: { package: 'seminr', name: 'influencer_data' },
    constructs: [
      c('SIC', items('sic_', 7)),
      c('PL', items('pl_', 4), 'A'),
      c('PQ', items('pq_', 4), 'A'),
      c('PI', items('pi_', 5), 'A'),
      c('WTP', ['wtp'], 'A'),
      c('PIC', items('pic_', 5), 'A'),
    ],
    paths: [
      ...fan(['SIC'], ['PL', 'PQ', 'PI']),
      ...fan(['PL', 'PQ', 'PIC'], ['PI']),
      ['PI', 'WTP'],
    ],
    moderations: [['PQ', 'PIC', 'PI']],
    settings: SEMINR(500),
  },
  {
    id: 'haven-iris',
    package: 'haven',
    title: 'An SPSS file: Fisher’s iris measurements',
    source: 'haven, ?read_sav (iris.sav)',
    links: [
      { label: '?read_sav', url: 'https://haven.tidyverse.org/reference/read_spss.html' },
      { label: 'haven', url: 'https://haven.tidyverse.org/' },
    ],
    description:
      'haven’s example SPSS file (.sav): the four flower measurements of Fisher’s iris data, read as you would read your own SPSS file (value labels dropped, numbers kept), with two principal components of the measurements: an analysis added by this example (the help page only reads the file). Opens its card on the Analyses tab.',
    shows:
      'First the Data tab: the four measurements arrive from the .sav file as numbers, as your own SPSS data would. Then the components card: the variance each of the two components explains and which measurements load on each after varimax rotation.',
    data: {
      package: 'haven',
      name: 'iris.sav',
      packageFile: { path: 'examples/iris.sav', format: 'sav' },
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'efa',
      vars: ['Sepal.Length', 'Sepal.Width', 'Petal.Length', 'Petal.Width'],
      method: 'pca',
      criterion: 'fixed',
      nfactors: 2,
      rotation: 'varimax',
      parallel: 0,
    },
    settings: CB('ML'),
  },
  {
    id: 'readxl-mtcars',
    package: 'readxl',
    title: 'An Excel file: car road tests',
    source: 'readxl, ?read_excel (datasets.xlsx)',
    links: [
      { label: '?read_excel', url: 'https://readxl.tidyverse.org/reference/read_excel.html' },
      { label: 'readxl', url: 'https://readxl.tidyverse.org/' },
    ],
    description:
      'readxl’s example workbook (.xlsx), its first sheet, mtcars (the others are chickwts and quakes): the 1974 Motor Trend road tests of 32 cars, read as you would read your own Excel file, with data screening of six measures (distributions, multivariate normality, outliers): an analysis added by this example (the help page only reads the file). Opens its card on the Analyses tab.',
    shows:
      'The 32 cars arrive from the sheet as numeric columns, as your own workbook would. On the screening card, look at each measure’s distribution, the multivariate normality tests and the flagged outliers: the checks to make before any model.',
    data: {
      package: 'readxl',
      name: 'datasets.xlsx',
      packageFile: { path: 'extdata/datasets.xlsx', format: 'xlsx', sheet: 'mtcars' },
    },
    constructs: [],
    paths: [],
    panel: { kind: 'screen', vars: ['mpg', 'disp', 'hp', 'drat', 'wt', 'qsec'] },
    settings: CB('ML'),
  },
  {
    id: 'bootnet-bfi',
    package: 'bootnet',
    title: 'Big Five items as a network',
    source: 'bootnet, ?estimateNetwork (psych::bfi)',
    links: [
      { label: '?estimateNetwork', url: 'https://rdrr.io/cran/bootnet/man/estimateNetwork.html' },
      {
        label: 'Epskamp, Borsboom & Fried (2018)',
        url: 'https://doi.org/10.3758/s13428-017-0862-1',
      },
    ],
    description:
      'The 25 Big Five items of psych’s bfi (2800 people) as a regularised partial-correlation network (EBICglasso), as on bootnet’s help page: the five traits appear as clusters of items; centrality shows which items are most connected. Opens its card on the Analyses tab.',
    shows:
      'In the network, the items of each Big Five trait form a cluster: edges are partial correlations that remain after all other items are controlled. The centrality plot ranks items by how strongly they connect to the rest.',
    data: { package: 'psych', name: 'bfi' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'network',
      vars: [
        'A1',
        'A2',
        'A3',
        'A4',
        'A5',
        'C1',
        'C2',
        'C3',
        'C4',
        'C5',
        'E1',
        'E2',
        'E3',
        'E4',
        'E5',
        'N1',
        'N2',
        'N3',
        'N4',
        'N5',
        'O1',
        'O2',
        'O3',
        'O4',
        'O5',
      ],
      estimator: 'EBICglasso',
      corMethod: 'cor_auto',
      missing: 'pairwise',
    },
    settings: CB('ML'),
  },
  {
    id: 'eganet-wmt2',
    package: 'EGAnet',
    title: 'Wiener Matrizen-Test: how many dimensions?',
    source: 'EGAnet, ?EGA (wmt2)',
    links: [
      { label: '?EGA', url: 'https://r-ega.net/reference/EGA.html' },
      { label: 'Golino & Epskamp (2017)', url: 'https://doi.org/10.1371/journal.pone.0174035' },
    ],
    description:
      'Eighteen items of the Wiener Matrizen-Test 2 (1019 people), as in EGAnet’s help example: exploratory graph analysis finds the dimensions as communities of the item network, with network loadings. Opens its card on the Analyses tab.',
    shows:
      'Read the number of dimensions EGA finds: the communities of the item network, each item coloured by its community. The network loadings show how strongly each item belongs to its dimension, much like factor loadings.',
    data: { package: 'EGAnet', name: 'wmt2' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'ega',
      vars: [
        'wmt1',
        'wmt2',
        'wmt3',
        'wmt4',
        'wmt5',
        'wmt6',
        'wmt7',
        'wmt8',
        'wmt9',
        'wmt10',
        'wmt11',
        'wmt12',
        'wmt13',
        'wmt14',
        'wmt15',
        'wmt16',
        'wmt17',
        'wmt18',
      ],
      model: 'glasso',
      algorithm: 'walktrap',
      corr: 'auto',
    },
    settings: CB('ML'),
  },
  {
    id: 'bayesfactor-iris',
    package: 'BayesFactor',
    title: 'Bayesian correlation: sepal length and width of irises',
    source: 'BayesFactor, ?correlationBF',
    links: [
      { label: '?correlationBF', url: 'https://rdrr.io/cran/BayesFactor/man/correlationBF.html' },
      {
        label: 'Ly, Verhagen & Wagenmakers (2016)',
        url: 'https://doi.org/10.1016/j.jmp.2015.06.004',
      },
    ],
    description:
      'Anderson’s 150 irises: is sepal length correlated with sepal width? The help page’s call, with BayesFactor’s default prior (rscale “medium”, a stretched beta of width 1/3; JASP’s default would be 1). The Bayes factor and the posterior of ρ. Opens its card on the Analyses tab.',
    shows:
      'Read BF₁₀: above 1 the data favour a correlation, below 1 its absence; the posterior of ρ gives its size and credible interval. The Bayes factor equals the help page’s call and the exact integral; JASP’s wider default prior would give a different value.',
    data: { package: 'datasets', name: 'iris' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'bcorrelation',
      vars: ['Sepal.Length', 'Sepal.Width'],
      alternative: 'two.sided',
      priorWidth: 1 / 3,
      iterations: 10000,
    },
    settings: CB('ML'),
  },
  {
    id: 'blavaan-hs',
    package: 'blavaan',
    title: 'Bayesian CFA: Holzinger & Swineford',
    source: 'blavaan, ?bcfa',
    links: [
      { label: '?bcfa', url: 'https://rdrr.io/cran/blavaan/man/bcfa.html' },
      {
        label: 'Merkle & Rosseel (2018), Journal of Statistical Software',
        url: 'https://doi.org/10.18637/jss.v085.i04',
      },
    ],
    description:
      'The three-factor model of the 301 children’s mental ability tests, fitted by MCMC (Stan) as on blavaan’s help page: blavaan’s defaults (3 chains, 500 burn-in and 1,000 draws each, its default priors, marker indicators). Posterior means and intervals, R-hat, PPP, WAIC and LOO. Runs in desktop R through the PLS Studio Helper (Stan does not run in the browser). Opens its card on the Analyses tab.',
    shows:
      'Check convergence first: R-hat close to one for every parameter. Then the posterior means and intervals of the loadings, and PPP: near one half, the model reproduces the data; near zero, it does not. WAIC and LOO compare this model with others.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    panel: { kind: 'bsem', identification: 'marker', chains: 3, burnin: 500, sample: 1000 },
    settings: CB('ML'),
  },
  {
    id: 'inlavaan-poldem',
    package: 'INLAvaan',
    title: 'Approximate Bayesian SEM: industrialisation and political democracy',
    source: 'INLAvaan, ?asem (Bollen 1989)',
    links: [
      { label: '?asem', url: 'https://rdrr.io/cran/INLAvaan/man/asem.html' },
      { label: 'INLAvaan', url: 'https://inlavaan.haziqj.ml' },
      { label: 'Jamil & Rue (2026), arXiv:2603.25690', url: 'https://arxiv.org/abs/2603.25690' },
      {
        label: '?PoliticalDemocracy',
        url: 'https://rdrr.io/cran/lavaan/man/PoliticalDemocracy.html',
      },
    ],
    description:
      'Bollen’s SEM of industrialisation and democracy in 75 countries (data from lavaan), as on INLAvaan’s help page: six correlated measurement errors and the democracy loadings held equal in 1960 and 1965 (labels a, b, c). Fitted by INLAvaan’s approximate Bayesian inference — a Laplace approximation with skew-normal marginals, no MCMC — in seconds, in the browser. INLAvaan’s default priors, marker indicators, 1,000 posterior draws. Opens its card on the Analyses tab.',
    shows:
      'The posterior means and 95% intervals of the loadings and paths, close to the ML estimates; PPP about one half, so the model reproduces the data. Check the diagnostics of the approximation: every NMAD below 0.1 and VB shift below one SD. Switch the card to blavaan (desktop R) to compare with MCMC.',
    data: { package: 'lavaan', name: 'PoliticalDemocracy' },
    ...BOLLEN,
    constructs: [
      BOLLEN.constructs[0],
      f('dem60', items('y', 4), { y2: 'a', y3: 'b', y4: 'c' }),
      f('dem65', items('y', 4, 5), { y6: 'a', y7: 'b', y8: 'c' }),
    ],
    panel: {
      kind: 'bsem',
      engine: 'inlavaan',
      identification: 'marker',
      chains: 3,
      burnin: 500,
      sample: 1000,
    },
    settings: CB('ML'),
  },
];

/** Every card an example opens: `panel`, then `morePanels`. */
export const examplePanels = (ex: Pick<PackageExample, 'panel' | 'morePanels'>): ExamplePanel[] =>
  ex.panel ? [ex.panel, ...(ex.morePanels ?? [])] : [];

/** The data columns a panel example uses. */
/** `names`: the data's columns when known, for Mplus syntax whose variable ranges run over the NAMES order. */
export function panelColumns(p: ExamplePanel, names?: string[]): string[] {
  switch (p.kind) {
    // (a model written as syntax: the chart's occasions and the group column; the syntax names the rest)
    case 'growth':
      return [
        ...p.measures,
        ...p.covariates,
        ...(p.timeVarying ?? []),
        ...(p.group ? [p.group] : []),
      ];
    case 'did':
      return [p.outcome, p.unit, p.time, p.treated, ...(p.post ? [p.post] : []), ...p.covariates];
    case 'regression':
      return [
        ...new Set(
          [
            p.outcome,
            ...p.predictors,
            ...p.interactions.flat(),
            ...(p.blocks ?? []).flat(),
            p.trials,
            p.weights,
            p.cluster,
          ].filter(Boolean),
        ),
      ];
    case 'irt':
      return [...p.items, ...(p.freq ? [p.freq] : [])];
    case 'lca':
      return [...p.items, ...(p.cluster ? [p.cluster] : [])];
    // (the mixture model: the columns its Mplus syntax names)
    case 'mixture':
      return mixtureColumns(p.syntax, names);
    // (the Bayesian multilevel / DSEM card: the columns its Mplus syntax names)
    case 'dsem':
      return dsemColumns(p.syntax);
    // (the integration card: the columns its Mplus syntax names)
    case 'quadml':
      return quadColumns(p.syntax);
    // (the two-level EFA card: its items and the cluster column; its other options are numbers of factors)
    case 'efa2l': {
      const o = panelPreset(p) as { items?: string[]; cluster?: string };
      return [...(o.items ?? []), ...(o.cluster ? [o.cluster] : [])];
    }
    // (the two-level CFA card: the cluster column; its factors are the diagram's, `between` is a choice)
    case 'muml': {
      const o = panelPreset(p) as { cluster?: string };
      return o.cluster ? [o.cluster] : [];
    }
    case 'glmm':
      return glmmColumns(p);
    // (with repeated measures in columns: the measures and the time-varying covariates' columns, not the names they create)
    case 'lmm': {
      const made = p.repeated
        ? [p.outcome, p.repeated.time, ...p.repeated.varying.map((x) => x.name)]
        : [];
      return [
        ...new Set(
          [
            ...(p.repeated
              ? [...p.repeated.measures, ...p.repeated.varying.flatMap((x) => x.columns)]
              : [p.outcome]),
            ...[...p.predictors, ...(p.interactions ?? []).flat()].filter((x) => !made.includes(x)),
            ...(p.outcomes ?? []).flatMap((x) => [x.outcome, ...x.predictors]),
            p.cluster,
            ...(p.levels ?? []).map((l) => l.cluster),
          ].filter(Boolean),
        ),
      ];
    }
    case 'gmm':
      return [
        ...(p.format === 'wide' ? p.measures : [p.subject, p.time, p.outcome]),
        ...p.covariates,
      ];
    case 'endo':
      return [
        p.outcome ?? '',
        ...(p.exogenous ?? []),
        ...(p.endogenous ?? []),
        ...(p.instruments ?? []),
        ...(p.selection ? [p.selection.outcome, ...p.selection.regressors] : []),
      ].filter(Boolean);
    case 'match':
      return [p.treatment ?? '', ...(p.covariates ?? []), p.outcome ?? ''].filter(Boolean);
    case 'rsa':
      return [p.outcome ?? '', p.x ?? '', p.y ?? '', ...(p.controls ?? [])].filter(Boolean);
    case 'nca':
      return [...p.x, p.y];
    // (Kaplan–Meier: the time, status and group columns)
    case 'km': {
      const o = panelPreset(p) as { time?: string; status?: string; group?: string };
      return [o.time ?? '', o.status ?? '', o.group ?? ''].filter(Boolean);
    }
    // (the APIM: each member's X and Y columns)
    case 'apim': {
      const o = panelPreset(p) as { x1: string[]; x2: string[]; y1: string[]; y2: string[] };
      return [...o.x1, ...o.x2, ...o.y1, ...o.y2];
    }
    case 'qca':
      return [...p.conditions, p.outcome, ...(p.labels ? [p.labels] : [])];
    // (the ROC analysis: the outcome, the predictor or the logistic regression's predictors, the comparison's column)
    case 'dpm': {
      const o = panelPreset(p) as { y: string[]; x: { waves: string[] }[]; constant: string[] };
      return [...o.y, ...o.x.flatMap((q) => q.waves), ...o.constant];
    }
    case 'roc': {
      const o = panelPreset(p) as {
        response: string;
        predictor?: string;
        predictors?: string[];
        predictor2?: string;
        group?: string;
      };
      return [
        ...new Set(
          [o.response, o.predictor, ...(o.predictors ?? []), o.predictor2, o.group].filter(
            (x): x is string => !!x,
          ),
        ),
      ];
    }
    // (the meta-analysis: its summary-data columns, moderators, cluster and labels)
    case 'meta': {
      const o = panelPreset(p) as {
        columns: Record<string, string>;
        moderators?: string[];
        cluster?: string;
        label?: string;
      };
      return [
        ...new Set(
          [...Object.values(o.columns), ...(o.moderators ?? []), o.cluster, o.label].filter(
            (x): x is string => !!x,
          ),
        ),
      ];
    }
    case 'efa':
      return p.vars ?? [];
    case 'screen':
      return p.vars;
    case 'network':
    case 'ega':
      return p.vars ?? [];
    case 'bcorrelation':
      return p.vars;
    // (the Bayesian SEM card fits the diagram: its columns are the constructs' indicators)
    case 'bsem':
      return [];
    // (the score-based invariance test fits the diagram too: its one column of its own is the covariate)
    case 'scoretest':
      return [String(panelPreset(p).covariate ?? '')].filter(Boolean);
    // (local SEM fits the diagram along a moderator: that column)
    case 'lsem':
      return [String(panelPreset(p).moderator ?? '')].filter(Boolean);
    // (MNLFA of continuous items fits the diagram's factors too: its columns of its own are the moderators)
    case 'mnlfacont':
      return (panelPreset(p).moderators as string[] | undefined) ?? [];
    // (twin models: the zygosity, the covariates and both twins' column of each trait)
    case 'twin': {
      const o = panelPreset(p) as {
        zygosity: string;
        covariates: string[];
        traits: { twin1: string; twin2: string }[];
      };
      return [o.zygosity, ...o.covariates, ...o.traits.flatMap((t) => [t.twin1, t.twin2])];
    }
    // (the custom likelihood: the outcomes, and the data columns its expressions use, which are not its parameters)
    case 'customml': {
      const o = panelPreset(p) as {
        outcomes: string[];
        parameters: { name: string }[];
        logits?: string[];
        means?: string[];
        variances?: string[];
        covariances?: string[];
      };
      const pars = new Set(o.parameters.map((q) => q.name));
      const used = [
        ...(o.logits ?? []),
        ...(o.means ?? []),
        ...(o.variances ?? []),
        ...(o.covariances ?? []),
      ]
        .filter((e) => e.trim())
        .flatMap((e) => namesIn(parseExpr(e.replace(/\b(exp|log|sqrt)\s*\(/g, '('))))
        .filter((n) => !pars.has(n) && !['exp', 'log', 'sqrt'].includes(n));
      return [...new Set([...o.outcomes, ...used])];
    }
    // (ARIMA: the series and its intervention columns)
    case 'arima': {
      const o = panelPreset(p) as { series?: string; interventions?: string[] };
      return [o.series ?? '', ...(o.interventions ?? [])].filter(Boolean);
    }
    // (loglinear: its factors and counts; its model's terms name only those factors)
    case 'loglinear': {
      const o = panelPreset(p) as { factors?: string[]; count?: string };
      return [...(o.factors ?? []), o.count ?? ''].filter(Boolean);
    }
    // (the further cards: the string and string-list options that name columns)
    default: {
      // (the column names in an option: one name, or a list of them, nested or not)
      const named = (v: unknown): string[] => {
        if (typeof v === 'string') return [v];
        if (Array.isArray(v)) return v.flatMap(named);
        return [];
      };
      // (kappa of an agreement table: the raters' and the counts' columns)
      const o = { ...panelPreset(p) };
      // (the panel model's between part is a choice, random intercepts or growth, not a column)
      if (p.kind === 'riclpm') delete o.between;
      const kt = o.kappaTable as Record<string, unknown> | undefined;
      return [
        ...new Set([
          ...COLUMN_OPTIONS.flatMap((k) => named(o[k])),
          ...(kt ? ['rows', 'columns', 'counts'].flatMap((k) => named(kt[k])) : []),
        ]),
      ].filter(Boolean);
    }
  }
}
/** Options of the further cards (CardPanelKind) that hold column names. */
const COLUMN_OPTIONS = [
  'vars',
  'controls',
  'outcome',
  'outcomes',
  'cluster',
  'dv',
  'dvs',
  'factors',
  'covariates',
  'group',
  'groups',
  'x',
  'y',
  'a',
  'b',
  'measures',
  'within',
  'between',
  'subject',
  'time',
  'varying',
  'variable',
  'raters',
  'items',
  'row',
  'col',
  'predictors',
  'count',
  'weights',
  'dependent',
  'dependents',
  'levels',
  'pairs',
  'rows',
  'columns',
  'counts',
  'cells',
  'descriptive',
  'moreBetween',
  'strata',
  // (canonical correlation: its two sets of variables)
  'set1',
  'set2',
  // (the NCA difference test: the conditions and outcomes of its two sides)
  'x1',
  'x2',
  'y1',
  'y2',
];

/**
 * The example as an editable model (positions are set by the automatic layout).
 * CB-SEM: exogenous constructs are correlated as in the package examples
 * (lavaan's default), and those correlations are drawn (makeCovariancesExplicit).
 * PLS-SEM and CPA have no such parameters, so nothing is added.
 */
/**
 * The settings an example opens with: its documented settings over the
 * defaults, so it runs as its source describes whatever the previous project
 * used (bootstrap count, missing-value treatment, seed, PLSc, ...). Only the
 * look of the diagram and the charts carries over from the current project.
 */
export function exampleSettings(current: Settings, overrides: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    figure: current.figure,
    charts: current.charts,
    ...overrides,
    engine: 'r',
  };
}

export function exampleModel(ex: PackageExample): ModelState {
  const m = exampleModelAsWritten(ex);
  return ex.settings.method === 'cbsem' ? makeCovariancesExplicit(m) : m;
}

function exampleModelAsWritten(ex: PackageExample): ModelState {
  if (ex.syntax) return fromSyntax(ex);
  const ids = new Map(ex.constructs.map((k) => [k.name, newId('c')]));
  const id = (n: string) => {
    const v = ids.get(n);
    if (!v) throw new Error(`Example ${ex.id}: unknown construct ${n}`);
    return v;
  };
  const paths = ex.paths.map(([a, b]) => ({ id: newId('p'), from: id(a), to: id(b) }));
  return {
    constructs: ex.constructs.map((k, i) => ({
      id: id(k.name),
      name: k.name,
      type: k.type ?? 'factor',
      mode: k.mode ?? 'A',
      indicators: k.indicators ?? [],
      x: (i % 4) * 320,
      y: Math.floor(i / 4) * 260,
      side: 'left' as const,
      ...(k.components ? { components: k.components.map(id) } : {}),
      ...(k.covariate ? { covariate: true } : {}),
      ...(k.labels ? { loadingLabels: k.labels } : {}),
    })),
    paths,
    moderations: (ex.moderations ?? []).map(([from, moderator, to, method]) => ({
      id: newId('m'),
      moderator: id(moderator),
      path: paths.find((p) => p.from === id(from) && p.to === id(to))!.id,
      ...(method ? { method } : {}),
    })),
    ...(ex.copulas?.length
      ? {
          copulas: ex.copulas.map(([from, to]) => {
            const p = paths.find((q) => q.from === id(from) && q.to === id(to))!;
            return { id: newId('g'), path: p.id };
          }),
        }
      : {}),
    ...(ex.correlations?.length
      ? {
          correlations: ex.correlations.map(([a, b, kind]) => ({
            id: newId('k'),
            kind,
            a: kind === 'construct' ? id(a) : a,
            b: kind === 'construct' ? id(b) : b,
          })),
        }
      : {}),
    ...(ex.multigroup
      ? {
          multigroup: {
            ...ex.multigroup,
            free: renameFreedParameters(ex.multigroup.free, id),
          },
        }
      : {}),
    ...(ex.ordered?.length ? { ordered: [...ex.ordered] } : {}),
    ...(ex.multilevel ? { multilevel: ex.multilevel } : {}),
    ...designFields(ex),
    ...(ex.esem
      ? {
          esem: {
            rotation: ex.esem.rotation,
            blocks: ex.esem.blocks.map((b) => ({ id: newId('e'), constructs: b.map(id) })),
            ...(ex.esem.epsilon !== undefined ? { epsilon: ex.esem.epsilon } : {}),
            ...(ex.esem.orthogonal ? { orthogonal: true } : {}),
            ...(ex.esem.invariant ? { invariant: true } : {}),
          },
        }
      : {}),
    ...(ex.information ? { information: ex.information } : {}),
    ...(ex.likelihood ? { likelihood: ex.likelihood } : {}),
    ...(ex.lisrelC2 ? { lisrelC2: true as const } : {}),
    ...(ex.ulsWeights ? { ulsWeights: ex.ulsWeights } : {}),
    ...(ex.wlsmvTest ? { wlsmvTest: ex.wlsmvTest } : {}),
    ...(ex.mimic ? { mimic: ex.mimic } : {}),
    ...(ex.parameterization ? { parameterization: ex.parameterization } : {}),
    ...(ex.positiveVariances ? { positiveVariances: true } : {}),
    ...(ex.baseline ? { baseline: ex.baseline } : {}),
    // The constant sits left of the first column (autoLayout moves only the constructs).
    ...(ex.constant || ex.means?.length ? { constant: { x: -220, y: 120 } } : {}),
    ...(ex.means?.length
      ? {
          means: ex.means.map((t) => ({
            id: newId('mt'),
            target: id(t.construct),
            ...(t.fixed !== undefined ? { fixed: t.fixed } : {}),
            ...(t.label ? { label: t.label } : {}),
          })),
        }
      : {}),
  };
}

/** The model fields of an example's survey design columns. */
function designFields(ex: PackageExample): Partial<ModelState> {
  const d = ex.design;
  if (!d) return {};
  return {
    ...(d.strata ? { strata: d.strata } : {}),
    ...(d.cluster ? { cluster: d.cluster } : {}),
    ...(d.weights ? { weights: d.weights } : {}),
  };
}

/** Where the constant goes: left of the first column, or below the diagram when factors share boxes (their arrows and error terms fill that side). */
function constantPlace(m: ModelState) {
  if (indicatorsDrawnElsewhere(m).size === 0) return { x: -220, y: 120 };
  const owned = m.constructs.filter((c) => !indicatorsDrawnElsewhere(m).has(c.name));
  const bottom = Math.max(...m.constructs.map((c) => c.y + c.indicators.length * 17));
  return {
    x: Math.min(...(owned.length ? owned : m.constructs).map((c) => c.x)) - 110,
    y: bottom + 100,
  };
}

/** An example given as lavaan syntax: the imported diagram, with the example's other settings on top. */
function fromSyntax(ex: PackageExample): ModelState {
  const m = parseLavaanSyntax(ex.syntax!).model;
  const id = (n: string) => {
    const k = m.constructs.find((x) => x.name === n);
    if (!k) throw new Error(`Example ${ex.id}: unknown construct ${n}`);
    return k.id;
  };
  return {
    ...m,
    ...(ex.multigroup
      ? {
          multigroup: {
            ...ex.multigroup,
            free: renameFreedParameters(ex.multigroup.free, id),
          },
        }
      : {}),
    ...(ex.ordered?.length ? { ordered: [...ex.ordered] } : {}),
    ...(ex.newParameters?.length
      ? { newParameters: ex.newParameters.map((q) => ({ id: newId('n'), ...q })) }
      : {}),
    // (two-level syntax brings its between level; the example gives the cluster column)
    ...(ex.multilevel ? { multilevel: { ...m.multilevel, ...ex.multilevel } } : {}),
    ...designFields(ex),
    ...(ex.esem
      ? {
          esem: {
            rotation: ex.esem.rotation,
            blocks: ex.esem.blocks.map((b) => ({ id: newId('e'), constructs: b.map(id) })),
            ...(ex.esem.epsilon !== undefined ? { epsilon: ex.esem.epsilon } : {}),
            ...(ex.esem.orthogonal ? { orthogonal: true } : {}),
            ...(ex.esem.invariant ? { invariant: true } : {}),
          },
        }
      : {}),
    ...(ex.information ? { information: ex.information } : {}),
    ...(ex.likelihood ? { likelihood: ex.likelihood } : {}),
    ...(ex.lisrelC2 ? { lisrelC2: true as const } : {}),
    ...(ex.ulsWeights ? { ulsWeights: ex.ulsWeights } : {}),
    ...(ex.wlsmvTest ? { wlsmvTest: ex.wlsmvTest } : {}),
    ...(ex.mimic ? { mimic: ex.mimic } : {}),
    ...(ex.parameterization ? { parameterization: ex.parameterization } : {}),
    ...(ex.positiveVariances ? { positiveVariances: true } : {}),
    ...(ex.baseline ? { baseline: ex.baseline } : {}),
    ...((ex.constant || ex.means?.length) && !m.constant ? { constant: constantPlace(m) } : {}),
  };
}
