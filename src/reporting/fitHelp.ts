// The hover help of the fit tables (CB-SEM's Model fit tab and PLS-SEM's Model fit tab): for each
// index, what it measures, which direction is better, the commonly cited cutoff with its source,
// and a caveat where one matters. One entry per index, with its sources as citation keys of
// reporting/citations.ts, so the text can be tested and stays in step with the fit guidance under
// the CB-SEM table (components/results/FitGuide.tsx): cutoffs are guidance, the robust indices are
// the ones to report, the scaled ones are naive, and RMSEA misleads with few df.

/** The indices that have help. */
export type FitHelpId =
  | 'chisq'
  | 'groupChisq'
  | 'df'
  | 'p'
  | 'scalingFactor'
  | 'shiftParameter'
  | 'baselineChisq'
  | 'baselineDf'
  | 'cfi'
  | 'tli'
  | 'nfi'
  | 'rfi'
  | 'ifi'
  | 'pnfi'
  | 'rmsea'
  | 'rmseaCi'
  | 'rmseaP'
  | 'scaledIncremental'
  | 'rmseaScaled'
  | 'srmr'
  | 'srmrNoMean'
  | 'rls'
  | 'tsRes'
  | 'gscaFit'
  | 'gscaGfi'
  | 'eqsIc'
  | 'lisrelC2'
  | 'amosCmin'
  | 'gfi'
  | 'agfi'
  | 'hoelter'
  | 'logl'
  | 'aic'
  | 'bic'
  | 'plsSrmr'
  | 'plsDuls'
  | 'plsDg'
  | 'plsTest';

/** The help of one fit index. */
export interface FitHelp {
  /** The index's name as the tooltip heads it. */
  title: string;
  /** What it measures, in one sentence. */
  measures: string;
  /** How to read it: which direction is better. */
  read: string;
  /** The commonly cited cutoff, naming its source; absent when there is none. */
  cutoff?: string;
  /** A caveat where one matters. */
  caveat?: string;
  /** Citation keys (reporting/citations.ts) of every work the text names. */
  sources: string[];
  /** Dynamic fit cutoffs (McNeish & Wolf 2023) exist for this index: the tooltip points to them. */
  dynamic?: boolean;
}

/** The tooltip's pointer to the dynamic fit cutoffs, for the indices that have them. */
export const DYNAMIC_TEXT =
  'Dynamic fit cutoffs, simulated for this model and sample size (McNeish & Wolf 2023), are one ' +
  'click away: “Dynamic cutoffs for this model…” under the table.';

const GUIDANCE =
  'Cutoffs are guidance, not rules: they come from simulations of a few model types and can be too strict or ' +
  'too lenient for other models, estimators and sample sizes (Marsh, Hau & Wen 2004).';

const PLS_NOT_ESTABLISHED =
  'Hair et al. (2021) caution that fit thresholds for PLS-SEM are not established and that ' +
  'PLS-SEM aims at explanation and prediction; treat fit values as rough guidance only.';

/** The help of every index, by id. */
export const FIT_HELP: Record<FitHelpId, FitHelp> = {
  chisq: {
    title: 'χ² (model test)',
    measures:
      'Tests exact fit: whether the covariances the model implies equal those in the population.',
    read: 'Smaller is better. A χ² near its df, with p above .05, means the model is not rejected.',
    cutoff:
      'p ≥ .05, the usual significance level. Always report χ², df and p (Jackson et al. 2009).',
    caveat:
      'With large samples, trivial misfit is significant; with small samples, real misfit can pass. ' +
      'With non-normal data, use the scaled χ² of a robust estimator (Satorra & Bentler 1994).',
    sources: ['jackson2009', 'satorra1994'],
  },
  df: {
    title: 'Degrees of freedom (df)',
    measures:
      'The number of observed variances and covariances (and means) minus the number of free parameters.',
    read: 'Neither direction is better. df = 0: the model reproduces the data exactly and fit cannot be tested.',
    caveat:
      'With few df the RMSEA is often large even for a well-fitting model (Kenny, Kaniskan & McCoach 2015).',
    sources: ['kenny2015'],
  },
  p: {
    title: 'p of the χ² test',
    measures:
      'The probability of a χ² at least this large if the model fitted the population exactly.',
    read: 'Higher is better. Below .05, exact fit is rejected.',
    cutoff: 'p ≥ .05 (the conventional significance level).',
    caveat:
      'A non-significant p does not prove the model right (small samples have little power), and with ' +
      'large samples almost every model is rejected. Read it with the approximate fit indices and the residuals.',
    sources: [],
  },
  groupChisq: {
    title: 'χ² contribution of a group',
    measures:
      'With several groups, the share of the χ² that comes from each group: the contributions add up to the χ² (the scaled ones to the scaled χ²). Mplus prints them as the contributions from each group.',
    read: 'Not a test of its own. A group whose share is much larger than its share of the cases fits the model less well.',
    sources: [],
  },
  scalingFactor: {
    title: 'Scaling factor',
    measures:
      'The factor by which the robust estimator divides the normal-theory χ² to correct it for non-normal data (Satorra & Bentler 1994).',
    read: 'Not good or bad. Near 1: the data are close to normal; well above 1: heavy tails (kurtosis).',
    caveat:
      'Scaled χ² values cannot be subtracted to compare models; the scaled difference test uses this factor.',
    sources: ['satorra1994'],
  },
  shiftParameter: {
    title: 'Shift parameter',
    measures:
      'For a mean- and variance-adjusted test (such as WLSMV or MLMV), the constant added after scaling, so ' +
      'that the statistic has the mean and variance of a χ² distribution.',
    read: 'Not good or bad: part of how the scaled χ² is computed.',
    sources: [],
  },
  baselineChisq: {
    title: 'χ² of the baseline model',
    measures:
      'The χ² of the baseline (null) model, in which the variables are uncorrelated. CFI and TLI compare the model with it (Bentler 1990).',
    read: 'Not a fit index of your model. Large is usual. Small: the variables barely correlate, so CFI and TLI cannot be high whatever the model.',
    sources: ['bentler1990'],
  },
  baselineDf: {
    title: 'df of the baseline model',
    measures: 'The degrees of freedom of the baseline (null) model, which CFI and TLI use.',
    read: 'Not good or bad: an input of CFI and TLI.',
    sources: [],
  },
  cfi: {
    title: 'CFI (comparative fit index)',
    measures:
      'How much better the model fits than the baseline model of uncorrelated variables, from their χ² minus df (Bentler 1990).',
    read: 'Higher is better; it runs from 0 to 1.',
    cutoff: '≥ .95 (Hu & Bentler 1999). The older ≥ .90 is more lenient.',
    caveat:
      `When the variables barely correlate, CFI is low whatever the model. In the robust column, the robust CFI ` +
      `(Brosseau-Liard & Savalei 2014) is the one to report. ${GUIDANCE}`,
    sources: ['bentler1990', 'hu1999', 'brosseau2014', 'marsh2004rules', 'mcneish2023'],
    dynamic: true,
  },
  tli: {
    title: 'TLI (Tucker–Lewis index)',
    measures:
      'Like CFI, but compares χ²/df of the model and the baseline, so it penalises free parameters (Tucker & Lewis 1973).',
    read: 'Higher is better. It can exceed 1 when χ² is below its df; that is not an error.',
    cutoff: '≥ .95 (Hu & Bentler 1999).',
    caveat: `In the robust column, the robust TLI (Brosseau-Liard & Savalei 2014) is the one to report. ${GUIDANCE}`,
    sources: ['tucker1973', 'hu1999', 'brosseau2014', 'marsh2004rules'],
  },
  nfi: {
    title: 'NFI (normed fit index, Bentler–Bonett Δ1)',
    measures:
      'The share of the baseline model’s χ² that the model removes: (χ²_baseline − χ²) / χ²_baseline (Bentler & Bonett 1980; Bollen 1989, p. 270).',
    read: 'Higher is better, at most 1.',
    cutoff: 'Older work used ≥ .90; it rises with sample size, so CFI is preferred.',
    caveat: `It is biased downwards in small samples and does not reward parsimony. ${GUIDANCE}`,
    sources: ['bentler1980', 'bollen1989book'],
  },
  rfi: {
    title: 'RFI (relative fit index, Bollen’s ρ1)',
    measures:
      'Like NFI, but compares χ²/df of the model and the baseline: 1 − (χ²/df) / (χ²_baseline/df_baseline) (Bollen 1986).',
    read: 'Higher is better, at most 1.',
    cutoff: 'No widely accepted cutoff; older work used ≥ .90.',
    caveat: `Its mean still depends on sample size. ${GUIDANCE}`,
    sources: ['bollen1986', 'bollen1989book'],
  },
  ifi: {
    title: 'IFI (incremental fit index, Bollen’s Δ2)',
    measures:
      'NFI with the model’s expected χ² (its df) taken out of the denominator: (χ²_baseline − χ²) / (χ²_baseline − df) (Bollen 1989).',
    read: 'Higher is better. It can exceed 1 when χ² is below its df.',
    cutoff: '≥ .95, as for CFI.',
    caveat: GUIDANCE,
    sources: ['bollen1989ifi', 'bollen1989book'],
  },
  pnfi: {
    title: 'PNFI (parsimony normed fit index)',
    measures:
      'NFI times the share of the baseline’s degrees of freedom the model keeps: (df / df_baseline) · NFI (Mulaik et al. 1989), as LISREL prints it.',
    read: 'Higher is better, at most 1. It falls as free parameters are added, so it rewards simpler models.',
    cutoff: 'None widely accepted: only for comparing models.',
    caveat: `It mixes fit and parsimony in one number, so it is low for any model with few df. ${GUIDANCE}`,
    sources: ['mulaik1989'],
  },
  rmsea: {
    title: 'RMSEA (root mean square error of approximation)',
    measures:
      'The misfit per degree of freedom expected in the population, so simpler models are rewarded (Browne & Cudeck 1993).',
    read: 'Lower is better; it is 0 when χ² is at or below its df.',
    cutoff:
      '≤ .06 (Hu & Bentler 1999). Browne & Cudeck (1993): ≤ .05 close fit, up to .08 reasonable. ' +
      'MacCallum, Browne & Sugawara (1996): .08 to .10 mediocre, above .10 poor.',
    caveat:
      'With few df, and more so with small samples, RMSEA is often large for a well-fitting model ' +
      '(Kenny, Kaniskan & McCoach 2015). In the robust column, the robust RMSEA (Brosseau-Liard, Savalei & Li 2012) ' +
      `is the one to report. ${GUIDANCE}`,
    sources: [
      'browne1993',
      'hu1999',
      'maccallum1996',
      'kenny2015',
      'brosseau2012',
      'marsh2004rules',
      'mcneish2023',
    ],
    dynamic: true,
  },
  rmseaCi: {
    title: 'RMSEA 90% confidence interval',
    measures: 'The range in which the population RMSEA lies with 90% confidence.',
    read: 'Lower is better. A lower bound at or below .05 is consistent with close fit; an upper bound at or above .10 means poor fit cannot be ruled out.',
    cutoff:
      '.05 for close fit (Browne & Cudeck 1993) and .10 for poor fit (MacCallum, Browne & Sugawara 1996).',
    caveat: 'A wide interval means the sample says little about fit; report it with the RMSEA.',
    sources: ['browne1993', 'maccallum1996'],
  },
  rmseaP: {
    title: 'p of close fit (p-close)',
    measures:
      'Tests close fit: the probability of this result if the population RMSEA were at most .05.',
    read: 'Higher is better. Below .05, close fit is rejected.',
    cutoff: 'p ≥ .05; the test of close fit is Browne & Cudeck’s (1993).',
    caveat: 'With few df or small samples, the test has little power either way.',
    sources: ['browne1993'],
  },
  scaledIncremental: {
    title: 'CFI and TLI (scaled)',
    measures: 'The naive versions: the scaled χ² put into the usual CFI and TLI formulas.',
    read: 'Higher is better, but they estimate a different population value than the standard indices.',
    caveat:
      'The usual cutoffs do not apply to them. Report the robust CFI and TLI (the CFI and TLI rows of this ' +
      'column) instead (Brosseau-Liard & Savalei 2014).',
    sources: ['brosseau2014'],
  },
  rmseaScaled: {
    title: 'RMSEA (scaled)',
    measures: 'The naive version: the scaled χ² put into the usual RMSEA formula.',
    read: 'Lower is better, but it estimates a different population value than the standard RMSEA.',
    caveat:
      'The usual cutoffs do not apply to it. Report the robust RMSEA (the RMSEA row of this column) ' +
      'instead (Brosseau-Liard, Savalei & Li 2012).',
    sources: ['brosseau2012'],
  },
  srmr: {
    title: 'SRMR (standardised root mean square residual)',
    measures:
      'The average difference between the observed correlations and those the model implies.',
    read: 'Lower is better; 0 is perfect fit.',
    cutoff: '≤ .08 (Hu & Bentler 1999).',
    caveat:
      'SRMR has no robust version. ' +
      `Look at the largest residuals (Residuals tab) to see where the misfit is. ${GUIDANCE}`,
    sources: ['hu1999', 'marsh2004rules', 'mcneish2023'],
    dynamic: true,
  },
  srmrNoMean: {
    title: 'SRMR over the covariances only',
    measures:
      'Bentler’s SRMR without the means: the average standardised residual of the variances and covariances alone, as EQS and LISREL print it for a model with means (Hancock, Harring & Lawrence 2013, p. 317). The SRMR row above counts the mean residuals too, as lavaan does.',
    read: 'Lower is better; 0 is perfect fit.',
    cutoff: '≤ .08 (Hu & Bentler 1999).',
    caveat: `Shown for models with a mean structure, to compare with EQS or LISREL output. ${GUIDANCE}`,
    sources: ['hu1999', 'hancock2013growth'],
  },
  eqsIc: {
    title: 'AIC and CAIC as EQS prints them',
    measures:
      'Akaike’s AIC = χ² − 2 df and Bozdogan’s consistent AIC = χ² − (ln N + 1) df, for the model and for the independence model (Raykov & Marcoulides 2006).',
    read: 'Smaller is better when comparing models fitted to the same data. They differ from the AIC above by a constant, so they rank models the same way; CAIC penalises parameters more.',
    cutoff: 'None: only for comparing models.',
    caveat: `Compare only models fitted to the same variables and cases. ${GUIDANCE}`,
    sources: ['raykov2006first'],
  },
  amosCmin: {
    title: 'Amos’s minimum discrepancy (CMIN) and the indices from it',
    measures:
      'Amos fits the maximum-likelihood covariance matrix, as here, and reports C = (N − G)·F, where the χ² above is N·F. From C, with n = N − G, d degrees of freedom and q free parameters: CMIN/DF, NCP = max(C − d, 0) and its 90% interval, F0 = NCP / n, RMSEA = √(F0 / d) with its interval and PCLOSE (the test of RMSEA ≤ .05), CFI = 1 − NCP / NCP_b and TLI from the baseline model’s C_b, and AIC = C + 2q (Arbuckle 2024, Appendices B–C).',
    read: 'As the χ², RMSEA, CFI and TLI above; the values differ from them by the factor (N − G) / N, which matters only in small samples.',
    cutoff: 'As above.',
    caveat: `Shown to compare with Amos output. The estimates and standard errors are those of ML with N. ${GUIDANCE}`,
    sources: ['arbuckle2024amos'],
  },
  lisrelC2: {
    title: 'LISREL 8’s fit statistics from C2',
    measures:
      'C2 is the normal-theory weighted least squares χ²: the fit of the ML estimates judged by the GLS weights. LISREL 8 computes RMSEA, the noncentrality parameter NCP = C2 − df (0 if negative), F0 = NCP / n, AIC = C2 + 2q, CAIC = C2 + q(1 + ln N) and ECVI = (NCP + df + 2q) / n from it, with n = N − 1 and q free parameters; the independence and saturated models get the same AIC, CAIC and ECVI (Raykov & Marcoulides 2006; Browne & Cudeck 1993).',
    read: 'For RMSEA, NCP and F0, lower is better. AIC, CAIC and ECVI are for comparing models: a model whose value is below the saturated and independence models’ is preferred to them.',
    cutoff: 'RMSEA as above; none for the others.',
    caveat: `Shown to compare with LISREL output. With C2 below its df, the ECVI equals its interval’s lower end, as LISREL prints it. ${GUIDANCE}`,
    sources: ['raykov2006first', 'browne1993'],
  },
  rls: {
    title: 'Normal-theory RLS χ² (EQS)',
    measures:
      'The generalised least squares fit function evaluated at the maximum likelihood estimates, weighted by the model-implied covariance matrix (reweighted least squares; Browne 1974), times the same multiplier as the χ² above. EQS prints it with every ML solution (Raykov & Marcoulides 2006).',
    read: 'Close to the ML χ² when the model fits; a large gap between the two is a sign of misfit or of a small sample. Same degrees of freedom as the χ² above.',
    cutoff: 'As the χ²: p above .05.',
    caveat: `For ML with complete continuous data. ${GUIDANCE}`,
    sources: ['raykov2006first'],
  },
  tsRes: {
    title: 'Residual-based χ² of the two-stage approach (Savalei & Bentler 2009)',
    measures:
      'The misfit of the model to the first-stage (EM) means and covariances, weighted by the inverse of their sampling covariance matrix (observed information, with any auxiliary variables), in the residual-based form of Browne (1984). Savalei & Bentler (2009) propose it for the two-stage approach; it has an asymptotic χ² distribution with normal data missing at random.',
    read: 'Same degrees of freedom as the χ² above. Savalei & Bentler found it kept its Type I error rate in smaller samples better than the scaled statistic and the FIML χ².',
    cutoff: 'As the χ²: p above .05.',
    caveat: `For the plain two-stage approach with continuous normal data; the robust two-stage approach reports the scaled statistic only. ${GUIDANCE}`,
    sources: ['savalei2009'],
  },
  gscaFit: {
    title: 'FIT, AFIT, FITM and FITS (GSCA)',
    measures:
      'The share of the total variance of all indicators and components that the model explains: GSCA’s least-squares criterion turned into a proportion (Hwang & Takane 2014, Eq. 2.20). FITM counts the measurement model alone, FITS the structural model alone; AFIT adjusts FIT for the number of free parameters, as adjusted R² does.',
    read: 'Larger is better. Like R², FIT has no cutoff; it serves to compare models of the same indicators (AFIT for models with different numbers of parameters).',
    cutoff: 'None.',
    caveat: `GSCA only. ${GUIDANCE}`,
    sources: ['hwang2014'],
  },
  gscaGfi: {
    title: 'GFI and SRMR of GSCA',
    measures:
      'How closely the covariance matrix the GSCA estimates imply (residuals taken as uncorrelated) reproduces the sample one: the unweighted least-squares GFI, and the root mean square of the correlation residuals (Hwang & Takane 2014, Eq. 2.22). These are not the SRMR of the discrepancy table above, which compares composite-model-implied correlations (Dijkstra & Henseler 2015).',
    read: 'GFI near 1 and SRMR near 0 indicate close fit.',
    cutoff:
      'Hwang & Takane mention GFI above .90 and SRMR below .08 from factor-based SEM, and note that whether these suit GSCA is not known.',
    caveat: `GSCA only. ${GUIDANCE}`,
    sources: ['hwang2014'],
  },
  gfi: {
    title: 'GFI (goodness-of-fit index, Jöreskog & Sörbom)',
    measures:
      'The share of the observed (co)variances the model reproduces, by the estimator’s own fit function: ML, GLS or ULS (Bollen 1989, pp. 276–277).',
    read: 'Higher is better, at most 1.',
    cutoff: 'Older work used ≥ .90; it rises with sample size and the number of variables.',
    caveat: `Reported for comparison with LISREL output; most guidance now prefers CFI, RMSEA and SRMR. ${GUIDANCE}`,
    sources: ['bollen1989book'],
  },
  agfi: {
    title: 'AGFI (adjusted goodness-of-fit index)',
    measures:
      'GFI adjusted for degrees of freedom: 1 − p(p + 1) / (2 df) · (1 − GFI) (Bollen 1989, p. 277).',
    read: 'Higher is better; it can be negative for badly fitting models with few df.',
    cutoff: 'Older work used ≥ .90.',
    caveat: `As GFI, it depends on sample size. ${GUIDANCE}`,
    sources: ['bollen1989book'],
  },
  hoelter: {
    title: 'Hoelter’s critical N',
    measures:
      'The sample size at which the model’s χ² would just reach significance at α: (N − 1) χ²_crit / χ² + 1 (Hoelter 1983; Bollen 1989, p. 277). LISREL 8’s “Critical N (CN)” is the α = .01 row (Raykov & Marcoulides 2006).',
    read: 'Higher is better: the χ² test would reject the model only in samples larger than this.',
    cutoff: 'Hoelter suggested ≥ 200.',
    caveat: `It depends on N and on χ², so it inherits the χ² test’s sensitivity to sample size; it is not a test of fit on its own. ${GUIDANCE}`,
    sources: ['hoelter1983', 'bollen1989book', 'raykov2006first'],
  },
  logl: {
    title: 'Log-likelihood',
    measures:
      'The log-likelihood of the data under the model at the estimates (maximum likelihood).',
    read: 'Higher (closer to 0) is better, but only between models fitted to the same data and variables.',
    caveat:
      'Its size alone means nothing: it depends on the sample size and the number of variables.',
    sources: [],
  },
  aic: {
    title: 'AIC (Akaike information criterion)',
    measures:
      '−2 × log-likelihood + 2 × free parameters: fit penalised for complexity (Akaike 1974).',
    read: 'Lower is better, for comparing models fitted to the same data and variables (also non-nested ones).',
    caveat: 'There is no cutoff: only differences between models count.',
    sources: ['akaike1974'],
  },
  bic: {
    title: 'BIC (Bayesian information criterion)',
    measures:
      '−2 × log-likelihood + ln(N) × free parameters: penalises complexity more than AIC (Schwarz 1978).',
    read: 'Lower is better, for comparing models fitted to the same data and variables.',
    caveat:
      'There is no cutoff: only differences between models count. BIC favours simpler models than AIC.',
    sources: ['schwarz1978'],
  },
  plsSrmr: {
    title: 'SRMR (PLS-SEM)',
    measures:
      'The average difference between the observed indicator correlations and those the model implies.',
    read: 'Lower is better; 0 is perfect fit.',
    cutoff:
      'Below 0.08 (Henseler et al. 2014, borrowing Hu & Bentler’s 1999 CB-SEM value); for the bootstrap ' +
      'test, below its HI95 (Henseler, Hubona & Ray 2016).',
    caveat: PLS_NOT_ESTABLISHED,
    sources: ['henseler2014', 'hu1999', 'henseler2016imds', 'hair2021'],
  },
  plsDuls: {
    title: 'd_ULS (unweighted least squares discrepancy)',
    measures:
      'The squared Euclidean distance between the observed and the model-implied indicator correlation matrices (Dijkstra & Henseler 2015).',
    read: 'Lower is better; 0 is perfect fit.',
    cutoff:
      'No fixed value: it grows with the number of indicators. Judge it against the bootstrap HI95: at or ' +
      'below it, the model is not rejected at the 5% level (Dijkstra & Henseler 2015; Henseler, Hubona & Ray 2016).',
    caveat: PLS_NOT_ESTABLISHED,
    sources: ['dijkstra2015', 'henseler2016imds', 'hair2021'],
  },
  plsDg: {
    title: 'd_G (geodesic discrepancy)',
    measures:
      'A distance between the observed and the model-implied indicator correlation matrices computed from their eigenvalues (Dijkstra & Henseler 2015).',
    read: 'Lower is better; 0 is perfect fit.',
    cutoff:
      'No fixed value. Judge it against the bootstrap HI95: at or below it, the model is not rejected at the ' +
      '5% level (Dijkstra & Henseler 2015; Henseler, Hubona & Ray 2016).',
    caveat:
      'Shown with natural logarithms, as Dijkstra & Henseler define it; cSEM prints it with base-10 ' +
      `logarithms, about 5.30 times smaller. ${PLS_NOT_ESTABLISHED}`,
    sources: ['dijkstra2015', 'henseler2016imds', 'hair2021'],
  },
  plsTest: {
    title: 'Bootstrap test of exact fit (HI95, HI99)',
    measures:
      'The data are transformed so that the model holds exactly, then bootstrapped; HI95 and HI99 are the ' +
      '95% and 99% quantiles of each discrepancy under that exact fit (Dijkstra & Henseler 2015).',
    read:
      'A discrepancy at or below HI95: the model is not rejected at 5%. Above HI99: rejected at 1%. ' +
      'Henseler, Hubona & Ray (2016) suggest reporting d_ULS and d_G against their HI95.',
    caveat:
      'Like the χ² test, it rejects small misfit in large samples and can miss misfit in small ones. ' +
      PLS_NOT_ESTABLISHED,
    sources: ['dijkstra2015', 'henseler2016imds', 'hair2021'],
  },
};

/** The CB-SEM fit table's row labels (components/results/CbTabs.tsx FitBody) and their help. */
export const CB_FIT_ROWS: Record<string, FitHelpId> = {
  'χ²': 'chisq',
  df: 'df',
  p: 'p',
  'Scaling factor': 'scalingFactor',
  'Shift parameter': 'shiftParameter',
  'χ² (baseline)': 'baselineChisq',
  'df (baseline)': 'baselineDf',
  CFI: 'cfi',
  TLI: 'tli',
  NFI: 'nfi',
  RFI: 'rfi',
  IFI: 'ifi',
  PNFI: 'pnfi',
  RMSEA: 'rmsea',
  'RMSEA 90% CI': 'rmseaCi',
  'p (RMSEA ≤ .05)': 'rmseaP',
  'CFI / TLI (scaled)': 'scaledIncremental',
  'RMSEA (scaled)': 'rmseaScaled',
  SRMR: 'srmr',
  'SRMR (covariances only)': 'srmrNoMean',
  'χ² (normal-theory RLS; EQS)': 'rls',
  'p (RLS χ²)': 'rls',
  'χ² (residual-based, two-stage)': 'tsRes',
  'p (residual-based χ²)': 'tsRes',
  'AIC / CAIC (EQS, model)': 'eqsIc',
  'AIC / CAIC (EQS, independence model)': 'eqsIc',
  'CMIN (Amos: χ² on N − G)': 'amosCmin',
  'p (CMIN)': 'amosCmin',
  'CMIN / DF': 'amosCmin',
  'NCP (Amos)': 'amosCmin',
  'F0 (Amos)': 'amosCmin',
  'RMSEA (Amos)': 'amosCmin',
  'RMSEA 90% CI (Amos)': 'amosCmin',
  'PCLOSE (Amos)': 'amosCmin',
  'CFI / TLI (Amos)': 'amosCmin',
  'AIC (Amos)': 'amosCmin',
  'χ² (normal-theory WLS, C2; LISREL 8)': 'lisrelC2',
  'p (C2)': 'lisrelC2',
  'RMSEA from C2': 'lisrelC2',
  'RMSEA 90% CI (C2)': 'lisrelC2',
  'p (RMSEA ≤ .05) (C2)': 'lisrelC2',
  'NCP (C2)': 'lisrelC2',
  'F0 (C2)': 'lisrelC2',
  'AIC / CAIC (C2)': 'lisrelC2',
  'ECVI (C2)': 'lisrelC2',
  'AIC / CAIC / ECVI (LISREL, independence model)': 'lisrelC2',
  'AIC / CAIC / ECVI (LISREL, saturated model)': 'lisrelC2',
  GFI: 'gfi',
  AGFI: 'agfi',
  'Hoelter’s CN (α = .05)': 'hoelter',
  'Hoelter’s CN (α = .01)': 'hoelter',
  'Log-likelihood': 'logl',
  AIC: 'aic',
  BIC: 'bic',
};

/** The rows of the CB-SEM fit table that describe the run, not the fit: no help. */
export const CB_RUN_ROWS = [
  'Estimator',
  'Observations',
  'Imputed data sets',
  'Free parameters',
  'Iterations',
];

/** The PLS-SEM fit tables' row labels (components/results/PlsTabs.tsx Fit) and their help. */
export const GSCA_FIT_ROWS: Record<string, FitHelpId> = {
  FIT: 'gscaFit',
  AFIT: 'gscaFit',
  FITM: 'gscaFit',
  FITS: 'gscaFit',
  'GFI (ULS)': 'gscaGfi',
  'SRMR (correlation residuals)': 'gscaGfi',
};

export const PLS_FIT_ROWS: Record<string, FitHelpId> = {
  SRMR: 'plsSrmr',
  d_ULS: 'plsDuls',
  d_G: 'plsDg',
};
