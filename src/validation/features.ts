// What each webR test file validates (src/validation/setup.ts records its toBeCloseTo and near() comparisons as
// evidence under this entry), or 'examples' (its evidence is recorded per example with verify(),
// record.ts) or 'none' (it tests plumbing: syntax, security, error messages). Every webR test file is
// listed (validation/features.test.ts), so a new one has to say which; so is every plain test file that
// validate:evidence records without R (evidenceRuns.json `fixture`: the built-in engine, recorded desktop runs).
// The webR files of desktop-only packages (evidenceRuns.json `desktop`) are recorded in desktop R instead
// (npm run validate:evidence:desktop), their checks marked as such.

import type { EvidenceLevel, EvidenceSource } from './types';

export interface FeatureEntry {
  title: string;
  method: string;
  level: EvidenceLevel;
  sources: EvidenceSource[];
  packages: string[];
}

const script = (name: string, what: string): EvidenceSource => ({
  label: `${what}, scripts/validation/${name}`,
  script: `scripts/validation/${name}`,
});
const native = (
  title: string,
  method: string,
  packages: string[],
  ...sources: EvidenceSource[]
): FeatureEntry => ({ title, method, level: 'native', sources, packages });

export const FEATURES: Record<string, FeatureEntry | 'examples' | 'none'> = {
  // Examples: graded per example with verify().
  'examples/bollen': 'examples',
  'examples/bollen1989': 'examples',
  'examples/bollenFit': 'examples',
  'examples/bollencurran': 'examples',
  'examples/brown': 'examples',
  'examples/builtin': 'examples',
  'examples/causal': 'examples',
  'examples/cards/basic': 'examples',
  'examples/eqs': 'examples',
  'examples/hancockBuehl': 'examples',
  'examples/imputation': 'examples',
  'examples/kline': 'examples',
  'examples/manymome': 'examples',
  'examples/mlm': 'examples',
  'examples/mcneish2017': 'examples',
  'examples/rigdon': 'examples',
  'examples/multilevelCfa': 'examples',
  'examples/mplus/ch3': 'examples',
  'examples/mplus/ch4': 'examples',
  'examples/mplus/ch5': 'examples',
  'examples/mplus/ch5efa': 'examples',
  'examples/mplus/ch6': 'examples',
  'examples/mplus/ch6surv': 'examples',
  'examples/mplus/ch11': 'examples',
  'examples/mplus/ch7': 'examples',
  'examples/mplus/ch7mix': 'examples',
  'examples/mplus/ch7reg': 'examples',
  'examples/mplus/ch8mix': 'examples',
  'examples/mplus/ch8': 'examples',
  'examples/mplus/ch9': 'examples',
  'examples/mplus/ch9random': 'examples',
  'examples/mplus/ch6random': 'examples',
  'examples/mplus/ch3random': 'examples',
  'examples/packages': 'examples',
  'examples/plsGender': 'examples',
  'examples/scaling': 'examples',
  'examples/selection': 'examples',
  'examples/cards/bayes': 'examples',
  'examples/cards/model': 'examples',
  'examples/cards/model.power': 'examples',
  'examples/cards/model.htmtSplit': 'examples',
  'examples/cards/model.htmtUnequal': 'examples',
  'examples/cards/model.composites': 'examples',
  'examples/cards/model.ronkkoChoOne': 'examples',
  'examples/cards/model.ronkkoChoNine': 'examples',
  'examples/cards/model.ronkkoChoUnequal': 'examples',
  'examples/cards/model.ronkkoChoNineItems50': 'examples',
  'examples/cards/model.ronkkoChoNineItems100': 'examples',
  'examples/cards/model.ronkkoChoNineItems250': 'examples',
  'examples/cards/model.ronkkoChoNineItems1000': 'examples',
  'examples/cards/model.frankeSarstedtCutoff': 'examples',
  'examples/cards/model.frankeSarstedtUnequal': 'examples',
  'examples/cards/model.rhemtulla': 'examples',
  'examples/cards/model.reinartzPower': 'examples',
  'examples/cards/model.reinartzWeak': 'examples',
  'examples/cards/model.henselerSarstedtGof': 'examples',
  'examples/cards/model.goodhue': 'examples',
  'examples/cards/model.kockHadaya100': 'examples',
  'examples/cards/model.kockHadaya300': 'examples',
  'examples/cards/model.kockHadaya400': 'examples',
  'examples/cards/model.fit': 'examples',
  'examples/cards/model.chen': 'examples',
  'examples/cards/model.bandalos': 'examples',
  'examples/cards/model.nylund': 'examples',
  'examples/cards/model.bauerCurran': 'examples',
  'examples/cards/model.marsh': 'examples',
  'examples/cards/model.more': 'examples',
  'examples/cards/model.sarstedt': 'examples',
  'examples/cards/model.hairMirror': 'examples',
  'examples/cards/model.cho': 'examples',
  'examples/cards/model.qureshi': 'examples',
  'examples/cards/model.aguirreRonkko': 'examples',
  'examples/cards/model.ordinal': 'examples',
  'examples/cards/model.flora': 'examples',
  'examples/cards/dfi': 'examples',
  'examples/cards/validity': 'examples',
  'examples/cards/muml': 'examples',
  'examples/cards/scoretest': 'examples',
  'examples/cards/lcs': 'examples',
  'examples/cards/hypotheses': 'examples',
  'examples/cards/apim': 'examples',
  'examples/cards/qca': 'examples',
  'examples/cards/meta': 'examples',
  'examples/cards/panel': 'examples',
  'examples/cards/sam': 'examples',
  'examples/cards/growthDistal': 'examples',
  'examples/cards/latentMeans': 'examples',
  'examples/cards/dominance': 'examples',
  'examples/cards/maihda': 'examples',
  'examples/cards/mnlfaContinuous': 'examples',
  'examples/cards/twin': 'examples',
  'examples/cards/dsep': 'examples',
  'examples/cards/composites': 'examples',
  'examples/cards/tvem': 'examples',
  'examples/cards/dpm': 'examples',
  'examples/cards/growthNonlinear': 'examples',
  'examples/cards/rmseaD': 'examples',
  'examples/cards/iv': 'examples',
  'examples/cards/roc': 'examples',
  'examples/cards/invariance': 'examples',
  'examples/cards/missing': 'examples',
  'examples/cards/sensitivity': 'examples',
  'examples/cards/likelihood': 'examples',
  'examples/cards/items': 'examples',
  'examples/mplus/ch5irt': 'examples',
  'examples/mplus/ch7irt': 'examples',
  'examples/mplus/ch6glmm': 'examples',
  'examples/mplus/ch10': 'examples',
  'examples/mplus/quadml': 'examples',
  'examples/cards/integration': 'examples',
  'examples/mplus/ch7int': 'examples',
  'examples/mplus/ch8int': 'examples',
  'examples/mplus/ch10mix': 'examples',
  'examples/mplus/ch10mix4': 'examples',

  'examples/bifactor': native(
    'Bifactor CFA on open data',
    'CB-SEM',
    ['lavaan'],
    script('bifactor_cpb.R', 'Plain lavaan calls with the settings of the study’s own code'),
  ),

  // CB-SEM (lavaan and friends)
  'rengine/lavaan': native(
    'CB-SEM estimation',
    'CB-SEM',
    ['lavaan'],
    script('generate.R', 'desktop lavaan, the reference corpus'),
  ),
  'rengine/proxy': native(
    'Score proxies (factor determinacy, Guttman’s minimum correlation, sum score–factor correlation)',
    'CB-SEM',
    ['lavaan'],
    script(
      'proxy.R',
      'desktop lavaan, lavInspect(fs.determinacy) and the sum scores’ correlations',
    ),
  ),
  'rengine/adf': native(
    'Distribution-free estimation (ADF / WLS)',
    'CB-SEM',
    ['lavaan'],
    script('adf.R', 'desktop lavaan'),
  ),
  'rengine/categorical': native(
    'Ordinal indicators (WLSMV) and FIML',
    'CB-SEM',
    ['lavaan'],
    script('categorical_fiml.R', 'desktop lavaan'),
  ),
  'rengine/ordinalFit': native(
    'Sample polychoric correlations (SAMPSTAT) and bivariate fit (TECH10)',
    'CB-SEM',
    ['lavaan'],
    script('ordinal_fit.R', 'desktop lavaan, psych::polychoric and a computation by hand'),
  ),
  'rengine/cbComposite': native(
    'Composites in CB-SEM',
    'CB-SEM',
    ['lavaan'],
    script('cb_composite.R', 'desktop lavaan'),
  ),
  'rengine/cbDiag': native(
    'Local fit (residual z-tests, SRMR tests, Browne’s, scaled, Hayakawa and FMG tests), FIML auxiliary variables, discriminant validity (CI-CFA, χ²(cut)), model comparison (NET, LRT, Vuong, icci), EPC-based misspecification (epcEquivFit)',
    'CB-SEM',
    ['lavaan', 'semTools', 'nonnest2'],
    script(
      'cbdiag.R',
      'direct lavaan, semTools and nonnest2 calls (lavResiduals, lavTest, aux =, discriminantValidity, lavTestNET, lavTestLRT, vuongtest, icci, epcEquivFit)',
    ),
  ),
  'rengine/misfit': native(
    'Diagnose misfit: modification indices ranked by the standardised expected change, the decision rule of Saris, Satorra & van der Veld (2009), the largest residual correlations and their z-statistics',
    'CB-SEM',
    ['lavaan', 'semTools'],
    script(
      'misfit.R',
      'direct lavaan and semTools calls (modindices sepc.all, lavResiduals, epcEquivFit decision.pow)',
    ),
  ),
  'rengine/admissibility': native(
    'Admissibility of CB-SEM solutions (model-matrix eigenvalues, negative variances with Wald intervals, latent correlations beyond 1, vcov with equality constraints, empty ordinal cells)',
    'CB-SEM',
    ['lavaan'],
    script(
      'admissibility.R',
      'direct lavaan calls on improper solutions (eigen of lavInspect cov.ov, cov.lv, theta, vcov; parameterEstimates; table())',
    ),
  ),
  'rengine/cbExtras': native(
    'Bollen–Stine bootstrap, Wald tests, factor-score weights',
    'CB-SEM',
    ['lavaan'],
    script('cbextras.R', 'desktop lavaan'),
  ),
  'rengine/search': native(
    'Specification search, equivalent models, multivariate LM and Wald tests, regularised SEM',
    'CB-SEM',
    ['lavaan', 'lslx'],
    script('specsearch.R', 'desktop lavaan, each model written out and fitted on its own'),
    script('equivalent.R', 'desktop lavaan, the equivalent alternatives written out by hand'),
    script(
      'lmwald.R',
      'desktop lavaan, EQS’s stepwise tests with lavTestScore (cumulative) and lavTestWald',
    ),
    script('lslx.R', 'desktop lslx, its documented semi-confirmatory factor analysis'),
  ),
  'rengine/complex': native(
    'Cluster-robust standard errors (TYPE = COMPLEX)',
    'CB-SEM',
    ['lavaan'],
    script('complex.R', 'desktop lavaan'),
  ),
  'rengine/survey': native(
    'Complex survey designs with strata (TYPE = COMPLEX with STRATIFICATION)',
    'CB-SEM',
    ['lavaan', 'survey'],
    script('survey.R', 'desktop lavaan.survey (archived 1.1.3.1), on survey’s apistrat'),
  ),
  'rengine/constraints': native(
    'Equality constraints, defined parameters',
    'CB-SEM',
    ['lavaan'],
    script('categorical_fiml.R', 'desktop lavaan'),
  ),
  'rengine/esem': native(
    'Exploratory SEM and bifactor rotations',
    'CB-SEM',
    ['lavaan'],
    script('esem.R', 'desktop lavaan'),
    script('bifactor.R', 'desktop lavaan and psych::omegaFromSem'),
  ),
  'rengine/hypotheses': native(
    'Informative hypotheses: GORICA (restriktor::goric) and Bayes factors (bain)',
    'CB-SEM',
    ['lavaan', 'restriktor', 'bain'],
    script('hypotheses.R', 'direct restriktor::goric, semTools::goricaSEM and bain::bain calls'),
  ),
  'rengine/alignmentSirt': native(
    'Alignment with sirt and more than 6 groups: the scale set as ?invariance.alignment documents it (product of the SDs 1)',
    'CB-SEM',
    ['sirt', 'lavaan'],
    {
      label:
        'sirt::invariance.alignment(fixed = FALSE) on lavaan configural estimates, called directly in the same R session (sirt issue #30)',
      url: 'https://github.com/alexanderrobitzsch/sirt/issues/30',
    },
  ),
  'rengine/apim': native(
    'Dyadic APIM: distinguishable and indistinguishable dyads, k, tests of distinguishability and equal effects, multilevel',
    'CB-SEM',
    ['lavaan', 'nlme'],
    script(
      'apim.R',
      'dySEM 1.4.1 scriptAPIM syntax and hand-written lavaan syntax (Kenny, Kashy & Cook 2006); gls and lmerTest for the multilevel model',
    ),
  ),
  'rengine/inequality': native(
    'Inequality constraints',
    'CB-SEM',
    ['lavaan'],
    script('inequality.R', 'desktop lavaan'),
  ),
  'rengine/jenssbayley': native(
    'New parameters (Mplus NEW) and nonlinear constraints with exp()',
    'CB-SEM',
    ['lavaan', 'OpenMx'],
    script(
      'jenssbayley.R',
      'desktop OpenMx: Grimm, Ram & Estabrook (2017), Script 18.4 (Jenss-Bayley growth rate model), on data simulated from their Output 18.3',
    ),
  ),
  'rengine/remedies': {
    title: 'Troubleshoot remedies: lavaan’s simple starting values and the BFGS optimiser',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label: 'lavaan tutorial, CFA (Holzinger & Swineford): χ² = 85.306 on 24 df',
        url: 'https://lavaan.ugent.be/tutorial/cfa.html',
      },
    ],
  },
  'rengine/means': native(
    'Mean structures',
    'CB-SEM',
    ['lavaan'],
    script('means.R', 'desktop lavaan'),
  ),
  'rengine/tech4': native(
    'Implied latent moments (TECH4)',
    'CB-SEM',
    ['lavaan'],
    script('tech4.R', 'desktop lavaan, defined parameters (delta method)'),
  ),
  'rengine/mi': native(
    'Multiple imputation',
    'CB-SEM',
    ['lavaan', 'mice', 'lavaan.mi'],
    script('mi.R', 'desktop mice and lavaan.mi'),
  ),
  'rengine/missingTwoStage': native(
    'Pairwise deletion and two-stage missing data',
    'CB-SEM',
    ['lavaan'],
    script('missing_twostage.R', 'desktop lavaan'),
    script(
      'savalei_bentler2009.R',
      'Savalei & Bentler’s (2009) equations computed without lavaan (EM, observed information, Eqs. 6-14)',
    ),
  ),
  'rengine/multigroup': native(
    'Multiple groups and invariance',
    'CB-SEM',
    ['lavaan', 'semTools'],
    script('multigroup.R', 'desktop lavaan'),
  ),
  'rengine/twolevel': native('Two-level SEM', 'CB-SEM', ['lavaan'], {
    label: 'lavaan called directly in the same R',
  }),
  'rengine/pooledWithin': native(
    'A pooled within-group matrix: N − G degrees of freedom (Muthén 1994)',
    'CB-SEM',
    ['lavaan'],
    script('pooled_within.R', 'desktop lavaan, likelihood = "wishart" with N − G + 1'),
  ),
  'rengine/rsem': native('Robust ML (rsem)', 'CB-SEM', ['rsem'], script('rsem.R', 'desktop rsem')),
  'rengine/weights': native(
    'Sampling weights',
    'CB-SEM',
    ['lavaan'],
    script('weights.R', 'desktop lavaan'),
  ),
  'rengine/reliability': native(
    'Reliability (omega, alpha)',
    'CB-SEM',
    ['semTools'],
    script('reliability.R', 'desktop semTools'),
  ),
  'rengine/reliabilitySingle': native(
    'Single indicators with known reliability',
    'CB-SEM',
    ['lavaan'],
    script('reliability_single.R', 'desktop lavaan'),
  ),
  'rengine/scores': native(
    'Factor scores, their standard errors, plausible values',
    'CB-SEM',
    ['lavaan', 'semTools'],
    { label: 'lavPredict and semTools::plausibleValues called directly in the same R' },
  ),
  'rengine/groupBoot': native('Bootstrap with groups', 'CB-SEM', ['lavaan'], {
    label: 'lavaan::bootstrapLavaan in the same R',
  }),
  'rengine/modsem': native(
    'Latent interactions (LMS, QML)',
    'CB-SEM',
    ['modsem'],
    script('modsem.R', 'desktop modsem'),
    { label: 'modsem called directly in the same R' },
  ),
  'rengine/modsemBoot': native('Bootstrap of latent interactions', 'CB-SEM', ['modsem'], {
    label: 'resampling with modsem in the same R',
  }),
  'rengine/metasem': native(
    'Meta-analytic SEM (two-stage SEM)',
    'CB-SEM',
    ['metaSEM'],
    script('metasem.R', 'desktop metaSEM'),
  ),
  'rengine/cheung': {
    title: 'Cheung (2015): printed metaSEM results',
    method: 'Basic statistics',
    level: 'published',
    // (the Meta-analysis card's metafor runs in both engines; metaSEM's data and TSSEM need desktop R)
    packages: ['metaSEM'],
    sources: [
      {
        label:
          'Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, section 7.5, Digman (1997) by TSSEM',
      },
      {
        label:
          'Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, ch. 4.7, Jaramillo05',
      },
    ],
  },
  'rengine/semtree': native(
    'SEM trees and forests',
    'CB-SEM',
    ['semtree'],
    script('semtree.R', 'desktop semtree'),
  ),
  'rengine/plssem': native(
    'Multilevel PLS-SEM (MC-PLSc, random slopes)',
    'PLS-SEM',
    ['plssem'],
    script(
      'plssem_multilevel.R',
      'desktop plssem with the same seed (the vignette prints no numbers)',
    ),
  ),
  'rengine/power': native(
    'Power analysis (a priori, post hoc, compromise, a parameter; RMSEA equivalence test; tests of close and not-close fit; n_max)',
    'CB-SEM',
    ['semPower', 'lavaan'],
    script('sempower.R', 'desktop semPower, dynamic::equivTest and lavaan'),
    script('rmseaFitNmax.R', 'semTools::findRMSEApower and Hancock & Feng (2026), Table 2'),
  ),
  'rengine/pwr': native(
    'Power for standard tests (t-tests, ANOVA, proportions, correlation, chi-square, regression)',
    'Basic statistics',
    ['pwr'],
    script('pwr.R', 'desktop pwr on its help pages’ examples (Cohen 1988)'),
  ),
  'rengine/screen': native(
    'Data screening (outliers, influence)',
    'CB-SEM',
    ['semfindr'],
    script('screen.R', 'desktop semfindr'),
  ),
  'rengine/explore': native(
    'Descriptives: statistics by group, frequency tables, normality tests',
    'Basic statistics',
    ['stats', 'nortest'],
    script('explore.R', 'desktop R: psych::describe(type = 2), quantile, nortest'),
  ),
  'rengine/analyses': native(
    'MIIV-2SLS, IPMA, model fit test',
    'CB-SEM',
    ['MIIVsem', 'cSEM'],
    script('generate.R', 'desktop MIIVsem and cSEM'),
  ),

  // PLS-SEM
  'rengine/pls': native(
    'PLS-SEM and PLSc estimation',
    'PLS-SEM',
    ['cSEM', 'seminr'],
    script('generate.R', 'desktop cSEM and seminr'),
    script('categorical_pls.R', 'desktop cSEM'),
  ),
  'rengine/ordinalPls': native(
    'Ordinal PLS (OrdPLS / OrdPLSc) and its bootstrap',
    'PLS-SEM',
    ['cSEM'],
    script('ordinal_pls.R', 'desktop cSEM on the ?predict help page’s ordinal data'),
  ),
  'rengine/plsFitIndices': native(
    'PLS model fit: NFI and GFI with the R engine (cSEM)',
    'PLS-SEM',
    ['cSEM'],
    script('schuberth2023_fit.R', 'desktop cSEM 0.7.1: calculateNFI and calculateGFI'),
  ),
  'rengine/plsx': native(
    'PLS assessment: MICOM, MGA, PLSpredict, CVPAT, CTA, blindfolding',
    'PLS-SEM',
    ['cSEM', 'seminr'],
    script('plsx.R', 'desktop cSEM and seminr'),
  ),
  'rengine/plsxGroups': native(
    'PLS multigroup analysis: Henseler’s two-sided p-values and group labels',
    'PLS-SEM',
    ['cSEM'],
    script('mga_henseler.R', 'desktop cSEM testMGD on two simulated groups'),
  ),
  'rengine/hoc': native(
    'Higher-order constructs',
    'PLS-SEM',
    ['cSEM', 'seminr'],
    script('hoc-approaches.R', 'desktop cSEM and seminr'),
  ),
  'reporting/hocCheck': native(
    'Higher-order constructs: the guided check’s derived statistics',
    'PLS-SEM',
    ['cSEM', 'seminr'],
    script('hoc-check.R', 'desktop cSEM and seminr'),
  ),
  'rengine/specificIndirect': native(
    'Specific indirect effects (mediation typology)',
    'PLS-SEM',
    ['seminr', 'cSEM'],
    script('specific_indirect.R', 'seminr::specific_effect_significance'),
    { label: 'cSEM’s indirect effects in the same R (sum and single-chain identity)' },
  ),
  'rengine/bca': native('BCa bootstrap intervals', 'PLS-SEM', ['cSEM'], {
    label: 'cSEM::infer in the same R',
  }),
  'rengine/fimix': native(
    'FIMIX segmentation',
    'PLS-SEM',
    ['plspm'],
    script('fimix.R', 'desktop R'),
  ),
  'rengine/segment': native(
    'REBUS segmentation',
    'PLS-SEM',
    ['plspm'],
    script('rebus.R', 'desktop plspm'),
  ),
  'rengine/pathmox': native(
    'PATHMOX segmentation',
    'PLS-SEM',
    ['genpathmox'],
    script('pathmox.R', 'desktop genpathmox'),
  ),
  'rengine/pos': {
    title: 'Prediction-oriented segmentation',
    method: 'PLS-SEM',
    level: 'recovery',
    sources: [{ label: 'simulated segments with known membership' }],
    packages: [],
  },
  'rengine/cta': {
    title: 'Confirmatory tetrad analysis',
    method: 'PLS-SEM',
    level: 'recovery',
    sources: [{ label: 'simulated data with known measurement models' }],
    packages: [],
  },
  'rengine/quadratic': {
    title: 'Quadratic effects',
    method: 'PLS-SEM',
    level: 'recovery',
    sources: [{ label: 'simulated data with a known curvature' }],
    packages: ['cSEM', 'seminr'],
  },
  'rengine/published': {
    title: 'Published PLS-SEM results',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['seminr', 'cSEM'],
    sources: [
      { label: 'Hair et al. (2021), PLS-SEM Using R, chapters 4, 6 and 8' },
      { label: 'Monecke & Leisch (2012), Journal of Statistical Software 48(3)' },
      {
        label:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapters 2 to 5',
      },
    ],
  },
  'rengine/textbook': {
    title: 'Printed textbook and documented worked examples',
    method: 'Basic statistics',
    level: 'published',
    packages: [
      'stats',
      'psych',
      'irr',
      'ivreg',
      'pROC',
      'MASS',
      'ppcor',
      'MIIVsem',
      'lavaan',
      'pscl',
      'dynamic',
      'metafor',
      'metadat',
      'piecewiseSEM',
      'nlme',
      'WRS2',
    ],
    sources: [
      {
        label: 'Sidik & Jonkman (2005), JRSS C 54, Table 1: Efron’s (1996) ulcer trials',
      },
      {
        label:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) hernia trials',
      },
      {
        label:
          'IBM SPSS Amos 30 User’s Guide (Arbuckle 2024), Appendices B–C: CMIN = (N − G)·F and its indices',
      },
      {
        label:
          'Wilcox (2012), Introduction to Robust Estimation and Hypothesis Testing, 3rd ed.: the LSAT (Table 4.3), ozone (Table 5.3) and three-group (p. 296) examples',
      },
      {
        label:
          'Kenny, Kashy & Cook (2006), Dyadic Data Analysis, ch. 7: the roommates of Table 7.1 (Tables 7.2–7.3; pp. 168–169)',
      },
      {
        label:
          'Lefcheck (2016), Methods in Ecology and Evolution 7, 573–579, the kelp-forest piecewise SEM with random intercepts (nlme), Supporting Information Appendix S2',
      },
      {
        label:
          'Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, ch. 6, the Bornmann et al. (2007) three-level example',
      },
      {
        label:
          'McNeish & Wolf (2023), Psychological Methods 28(1), dynamic fit index worked example (Tables 3–5)',
      },
      {
        label:
          'Duval & Tweedie (2000), Biometrics 56, 455–463, Example 1 (teacher expectancy): trim-and-fill',
      },
      {
        label:
          'Knapp & Hartung (2003), Statistics in Medicine 22, 2693–2710, section 5 (BCG meta-regression)',
      },
      {
        label:
          'Konstantopoulos (2011), Research Synthesis Methods 2, 61–76, Table 4 (two-level school-calendar model)',
      },
      { label: 'Bland & Altman (1986), Lancet i: 307–310, Table 1 and the text' },
      {
        label:
          'Wikipedia, “Cohen’s kappa” and “Fleiss’ kappa”, worked examples (retrieved 2026-12-21)',
      },
      { label: 'SAS/STAT User’s Guide, PROC LOGISTIC, Example 39.11 (printed output)' },
      { label: 'SAS/STAT 14.1 User’s Guide, PROC LOGISTIC, Example 72.3 (printed output)' },
      { label: 'SAS/STAT 12.3 User’s Guide, PROC PROBIT, Example 75.1 (printed output)' },
      { label: 'SAS/STAT 9.3 User’s Guide, PROC FACTOR, Example 34.1 (printed output)' },
      { label: 'SAS/STAT 9.3 User’s Guide, PROC PROBIT, Example 74.2 (printed output)' },
      { label: 'SAS/ETS 14.1 User’s Guide, PROC COUNTREG, Example 12.2 (printed output)' },
      {
        label:
          'SAS/STAT 9.3 User’s Guide, PROC GENMOD, Gamma Distribution Applied to Life Data (printed output)',
      },
      {
        label:
          'SAS/STAT 13.2 User’s Guide, PROC LOGISTIC, Comparing Receiver Operating Characteristic Curves (printed output)',
      },
      {
        label:
          'Heiss (2020), Using R for Introductory Econometrics, 2nd ed., section 17.5: Wooldridge’s Example 17.5',
      },
      { label: 'Keith (2019), Multiple Regression and Beyond, 3rd ed., Appendix C' },
      {
        label:
          'Bollen (1989), Structural Equations with Latent Variables, section 9.4 and Table 9.4',
      },
      {
        label:
          'Heiss (2020), Using R for Introductory Econometrics, 2nd ed., ch. 15: Wooldridge’s Examples 15.1, 15.5 and 15.8',
      },
      { label: 'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 4.8' },
      {
        label:
          'Hanley & McNeil (1982), Radiology 143: 29–36, Table I and the worked standard error',
      },
      { label: 'Stata Base Reference Manual, roctab, Examples 1–3 (hanley.dta)' },
    ],
  },
  'rengine/barcomb': {
    title: 'A published PLS-SEM study (Barcomb et al., ICSE 2019)',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['seminr', 'plspm'],
    sources: [{ label: 'Barcomb et al. (2019), ICSE: the paper’s tables' }],
  },
  'rengine/mixmc': {
    title:
      'Class enumeration Monte Carlo: the EM fits, the VLMR test’s Imhof probabilities and the exported script',
    method: 'Measurement',
    level: 'same-r',
    sources: [
      {
        label:
          'the mixture model card’s engine (checked against Mplus’s outputs): the same maximum',
      },
      { label: 'CompQuadForm::imhof: the same probabilities of weighted χ² sums' },
    ],
    packages: ['CompQuadForm'],
  },
  'rengine/mc': {
    title: 'Monte Carlo power simulation',
    method: 'PLS-SEM',
    level: 'recovery',
    sources: [{ label: 'the built-in simulation engine' }],
    packages: ['lavaan'],
  },

  // PROCESS
  'rengine/cpa': {
    title: 'PROCESS models',
    method: 'PROCESS',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label: 'Hayes’s PROCESS for R, every model',
        script: 'scripts/validation/process_reference.R',
      },
    ],
  },
  'rengine/cpaCategorical': native(
    'PROCESS with a categorical X or W',
    'PROCESS',
    ['lavaan'],
    script('process_extensions.R', 'PROCESS for R'),
  ),
  'rengine/cpaGlm': native(
    'PROCESS with a binary outcome',
    'PROCESS',
    ['stats'],
    script('process_extensions.R', 'PROCESS for R'),
  ),
  'rengine/cpaSam': {
    title: 'Mediation with structural-after-measurement (manymome)',
    method: 'PROCESS',
    level: 'published',
    packages: ['manymome'],
    sources: [{ label: 'manymome’s SAM article: printed values' }],
  },

  // Other analyses
  'rengine/efa': native(
    'Exploratory factor analysis and PCA',
    'EFA',
    ['psych'],
    script('efa.R', 'desktop psych'),
    script('efa_polychoric.R', 'desktop psych and lavaan::lavCor'),
    script('efa_pa.R', 'desktop psych, principal axis'),
    script('efa_congruence.R', 'desktop psych, factor.congruence'),
    script('efa_schmid.R', 'desktop psych, omega'),
  ),
  'rengine/items': native(
    'IRT and latent class analysis',
    'Items',
    ['ltm', 'poLCA', 'mirt', 'glca'],
    script('items.R', 'desktop ltm and poLCA'),
  ),
  'rengine/meta': native(
    'Meta-analysis: escalc, equal- and random-effects models, meta-regression, three-level models, bias, influence',
    'Meta-analysis',
    ['metafor'],
    script(
      'meta.R',
      'desktop metafor on metadat’s dat.bcg, normand1999, molloy2014, pritz1997, konstantopoulos2011',
    ),
  ),
  'rengine/roc': native(
    'ROC analysis: AUC intervals, cut-points, partial AUC, DeLong’s paired and unpaired tests',
    'Basic statistics',
    ['pROC'],
    script('roc.R', 'desktop pROC on its aSAH data'),
  ),
  'rengine/psem': native(
    'Piecewise SEM: d-separation tests, Fisher’s C, AIC, standardised coefficients',
    'Regression',
    ['piecewiseSEM', 'lme4', 'nlme', 'ape'],
    script(
      'psem.R',
      'desktop piecewiseSEM on its keeley and shipley data (lme4 and nlme); gls with ape’s corBrownian on ape’s primates example',
    ),
  ),
  'rengine/lcaAux': native(
    'Latent classes’ auxiliary variables: three-step (classification errors, BCH, ML three-step)',
    'Items',
    ['poLCA'],
    {
      label:
        'StepMix 3.0.0 (Python), an independent implementation, on poLCA’s election data; sandwich SEs from numerical derivatives, scripts/validation/lca_aux.py',
      script: 'scripts/validation/lca_aux.py',
    },
  ),
  'rengine/bakkKuha2018': {
    title:
      'Latent classes’ covariates by ML and BCH three-step against the simulation of Bakk & Kuha (2018)',
    method: 'Items',
    level: 'published',
    packages: ['poLCA'],
    sources: [
      {
        label:
          'Bakk & Kuha (2018), Psychometrika 83(4): Table 1, the covariate simulation, and Table 3, the distal outcome simulation (Latent GOLD 5.1)',
        url: 'https://dx.doi.org/10.1007/s11336-017-9592-7',
      },
    ],
  },
  'rengine/nnmatch': {
    title:
      'Nearest-neighbour matching with replacement (Abadie–Imbens) against Stata’s teffects nnmatch examples and Imbens (2015)',
    method: 'Causal inference',
    level: 'published',
    packages: ['cobalt'],
    sources: [
      {
        label:
          'StataCorp (2015). Stata Treatment-Effects Reference Manual, Release 14: teffects nnmatch, examples 1–4',
        url: 'https://www.stata.com/manuals14/teteffectsnnmatch.pdf',
      },
      {
        label:
          'Imbens, G. W. (2015). Matching methods in practice: Three examples. Journal of Human Resources, 50(2), 373–419',
        url: 'https://dx.doi.org/10.3368/jhr.50.2.373',
      },
    ],
  },
  'rengine/geiser2013': {
    title: 'Geiser (2013), Data analysis with Mplus: three-factor CFA with TECH4 (KFT data)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Geiser, C. (2013). Data analysis with Mplus. Guilford Press: companion materials, chapter 3',
        url: 'https://www.guilford.com/geiser-materials',
      },
    ],
  },
  'rengine/rindskopf1983': {
    title:
      'Binding inequality constraints on error variances against Rindskopf (1983), Tables 2 and 3',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Rindskopf (1983), Psychometrika 48(1), 73–83: Tables 2 and 3 (hypothetical correlation matrices, N = 101)',
        url: 'https://dx.doi.org/10.1007/BF02314677',
      },
    ],
  },
  'rengine/lefcheckBook': {
    title:
      'Piecewise SEM with Poisson outcomes and a correlated error against Lefcheck’s online book (section 3.7)',
    method: 'Regression',
    level: 'published',
    packages: ['piecewiseSEM'],
    sources: [
      {
        label:
          'Lefcheck, Structural Equation Modeling in R for Ecology and Evolution (online book), chapter 3, section 3.7 (data simulated in R with set.seed(87))',
        url: 'https://jslefche.github.io/sem_book/local-estimation.html',
      },
    ],
  },
  'rengine/cantaluppi2012': {
    title: 'Ordinal PLS (OrdPLS) against Cantaluppi (2012), Table 1 (mobile phone ECSI model)',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['cSEM'],
    sources: [
      {
        label:
          'Cantaluppi (2012), A partial least squares algorithm handling ordinal variables also in presence of a small number of categories, arXiv:1212.5049, Table 1',
        url: 'https://arxiv.org/abs/1212.5049',
      },
    ],
  },
  'rengine/gonzalezVoyer2014': {
    title:
      'Phylogenetic path analysis with Pagel’s λ against Gonzalez-Voyer & von Hardenberg (2014), Table 8.1 (Rhinogradentia)',
    method: 'Regression',
    level: 'published',
    packages: ['piecewiseSEM', 'nlme', 'ape'],
    sources: [
      {
        label:
          'Gonzalez-Voyer & von Hardenberg (2014), in Garamszegi (ed.), Modern Phylogenetic Comparative Methods (Springer), chapter 8: Table 8.1 and the online practical material (rhino.csv, rhino.tree)',
        url: 'https://dx.doi.org/10.1007/978-3-662-43550-2_8',
      },
    ],
  },
  'rengine/bakkKuha2018gss': {
    title:
      'Latent classes’ covariates by ML and BCH three-step, with Latent GOLD’s priors, against the GSS example of Bakk & Kuha (2018)',
    method: 'Items',
    level: 'published',
    packages: ['poLCA'],
    sources: [
      {
        label:
          'Bakk & Kuha (2018), Psychometrika 83(4): section 4.1, Tables 6–7 (GSS 1976–77 tolerance items, Latent GOLD 5.1)',
        url: 'https://dx.doi.org/10.1007/s11336-017-9592-7',
      },
      {
        label:
          'Bakk, Oberski & Vermunt (2014), replication data, Harvard Dataverse (GSScombined_1977original.RData)',
        url: 'https://dx.doi.org/10.7910/DVN/24497',
      },
    ],
  },
  'rengine/invariance': native(
    'Longitudinal invariance, DIF by MIMIC',
    'CB-SEM',
    ['lavaan', 'semTools'],
    script('invariance_cards.R', 'desktop lavaan, the models written out by hand'),
  ),
  'rengine/guidedInvariance': native(
    'Guided measurement invariance (ordinal: Wu & Estabrook; continuous; binary)',
    'CB-SEM',
    ['lavaan', 'semTools'],
    script(
      'guided_invariance.R',
      'desktop semTools ?measEq.syntax example and plain lavaan group.equal, written independently',
    ),
  ),
  'rengine/longitudinal': native(
    'Growth models, RI-CLPM',
    'Longitudinal',
    ['lavaan'],
    script('longitudinal.R', 'desktop lavaan'),
  ),
  'rengine/mixed': native(
    'Mixed models, growth mixture models',
    'Longitudinal',
    ['lme4', 'lcmm'],
    script('mixed.R', 'desktop lme4 and lcmm'),
  ),
  'rengine/did': native(
    'Difference-in-differences',
    'Causal inference',
    ['did', 'fixest'],
    script('did.R', 'desktop did and fixest'),
  ),
  'rengine/match': native(
    'Matching and weighting',
    'Causal inference',
    ['MatchIt', 'WeightIt'],
    script('match.R', 'desktop MatchIt'),
    script('weightit.R', 'desktop WeightIt'),
  ),
  'rengine/endo': native(
    'Endogeneity: IV, copulas, Heckman',
    'Regression',
    ['ivreg', 'REndo', 'sampleSelection'],
    script('endo.R', 'desktop R'),
  ),
  'examples/brownRobust': {
    title:
      'Brown (2015), CFA for Applied Research, Tables 9.6–9.7: robust ML (EQS 6.2 and Mplus 7.11 output)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.), Table 9.6 (EQS 6.2: ML and Satorra–Bentler χ², loadings, ML and robust SEs) and Table 9.7 (Mplus 7.11: ML and Satorra–Bentler χ²), data NONML.DAT from the book’s companion site, kept as S and Γ',
        url: 'https://sites.bu.edu/tabrown/cfabook/',
      },
    ],
  },
  'examples/thompsonGreen': {
    title:
      'Thompson & Green (2013), in Hancock & Mueller, SEM: A Second Course, ch. 5: invariance and latent mean differences of two groups',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Thompson, M. S., & Green, S. B. (2013). Evaluating between-group differences in latent variable means. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., ch. 5), Table 5.1 and pp. 173, 176–177: χ² of the single-group, configural, strong-invariance and equal-mean models',
      },
    ],
  },
  'examples/byrne': {
    title:
      'Byrne (2012), Structural Equation Modeling with Mplus: the book’s examples on its own data files (Routledge’s companion archive)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Byrne, B. M. (2012). Structural Equation Modeling with Mplus: Basic Concepts, Applications, and Programming. Routledge. Chapter 3, Tables 3.5–3.6 (four-factor CFA, ML: χ² 159.112 on 98 df, every loading and SE); chapter 4, Figure 4.3 (MBI, ML χ² 695.719 and MLM 588.869, scaling factor 1.181); chapter 5, Tables 5.3–5.4 (C-BDI-II, WLSMV with Mplus 5’s test, χ² 200.504 on 82 df, loadings and SEs); chapter 6, Tables 6.2–6.3 (full SEM, MLM χ² 1554.942, modification indices); chapter 7, Figure 7.2 and Table 7.8 (MBI across elementary and secondary teachers, MLM: InvModel.1–6 χ², df, CFI, RMSEA, SRMR and scaling factors, with group-specific cross-loading and residual covariances); chapter 8, pp. 242–253 and Table 8.5 (SDQ-I across Australian and Nigerian adolescents, MLR with missing data: configural, equal loadings, seven released, equal residual covariance, equal intercepts, SDQ7 and 27 released, χ², df, CFI, RMSEA; the latent means model and the four Nigerian means with SEs and z)); chapter 9, Tables 9.5–9.6 and p. 275 (calibration and validation samples of elementary teachers, MLM: the calibration baseline, the configural model and loadings, intercepts and paths equal, χ², df, scaling factor, each sample’s contribution, CFI, RMSEA, SRMR); chapter 11, Table 11.7 (parallel growth, MLR with missing data: χ² 13.530, RMSEA .030 (.000, .067), SRMR .040)',
        url: 'https://doi.org/10.4324/9780203807644',
      },
    ],
  },
  'examples/tabachnick': {
    title:
      'Tabachnick & Fidell, Using Multivariate Statistics: the book’s examples on its own SPSS data files',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Tabachnick, B. G., & Fidell, L. S. (2013). Using Multivariate Statistics (6th ed.). Pearson. Section 14.6.1, Tables 14.13 and 14.15 (two-factor CFA of the WISC, LISREL: χ² 70.236 on 43 df, independence χ² 516.237, RMR .468, every loading and SE; C2 71.045 with RMSEA, NCP, AIC, CAIC, ECVI)',
        url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
      },
    ],
  },
  'examples/stapleton': {
    title:
      'Stapleton (2013), in Hancock & Mueller, SEM: A Second Course, ch. 13: a model fitted to the pooled within-school matrix with N − G',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Stapleton, L. M. (2013). Multilevel structural equation modeling with complex sample data. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., ch. 13), Table 13.3 (S_PW, N = 1,410 in 100 schools) and the fit on p. 534: χ² 1.562 on 2 df, TV → ability −2.568 (SE .180), standardised −.476',
      },
    ],
  },
  'rengine/agresti': {
    title: 'Agresti (2002): party identification by gender, test of independence',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'Agresti, Categorical Data Analysis (2nd ed.), companion page for the party identification table: X² = 7.0095 (2 df, p = 0.0301), G² = 7.002594, expected frequencies (Internet Archive copy)',
        url: 'https://web.archive.org/web/2016/http://users.stat.ufl.edu/~aa/cda2/Splus/partyaffil/partyaffil.html',
      },
    ],
  },
  'rengine/normand': {
    title: 'Normand (1999), Table VII: pooled risk difference of the lidocaine trials',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Normand, S.-L. T. (1999). Meta-analysis: formulating, evaluating, combining, and reporting. Statistics in Medicine, 18(3), 321–359, Tables I and VII (as quoted in Viechtbauer’s reproduction)',
        url: 'https://www.metafor-project.org/doku.php/analyses:normand1999',
      },
    ],
  },
  'rengine/dersimonian': {
    title: 'DerSimonian & Kacker (2007), Tables 3–4: τ² estimators on the CLASP odds ratios',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'DerSimonian, R., & Kacker, R. (2007). Random-effects model for meta-analysis of clinical trials: an update. Contemporary Clinical Trials, 28(2), 105–114, Tables 3–4 (as quoted in Viechtbauer’s reproduction)',
        url: 'https://www.metafor-project.org/doku.php/analyses:dersimonian2007',
      },
    ],
  },
  'rengine/viechtbauer2005': {
    title: 'Viechtbauer (2005): τ² by HS, HE, DL, ML and REML on two Hedges & Olkin datasets',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Viechtbauer, W. (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. Journal of Educational and Behavioral Statistics, 30(3), 261–293, pp. 271–272 (as quoted in the metafor reproduction)',
        url: 'https://www.metafor-project.org/doku.php/analyses:viechtbauer2005',
      },
    ],
  },
  'rengine/berkey': {
    title: 'Berkey et al. (1995): empirical Bayes τ² and meta-regression of the BCG trials',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Berkey, C. S., Hoaglin, D. C., Mosteller, F., & Colditz, G. A. (1995). A random-effects regression model for meta-analysis. Statistics in Medicine, 14(4), 395–411, Table 1 and p. 408 (as quoted in the metafor reproduction)',
        url: 'https://www.metafor-project.org/doku.php/analyses:berkey1995',
      },
    ],
  },
  'rengine/viechtbauer2007': {
    title: 'Viechtbauer (2007), Table 2: DL meta-regression of log risk ratios (St John’s wort)',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Viechtbauer, W. (2007). Accounting for heterogeneity via random-effects models and moderator analyses in meta-analysis. Zeitschrift für Psychologie, 215(2), 104–121, Tables 1–2 (as quoted in the metafor reproduction)',
        url: 'https://www.metafor-project.org/doku.php/analyses:viechtbauer2007b',
      },
    ],
  },
  'rengine/borenstein': {
    title:
      'Borenstein et al. (2009, 2021): Hedges’ g by the textbook formulas (ch. 4), the worked examples (ch. 14) and subgroup analyses under three models (ch. 21)',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Borenstein, Hedges, Higgins & Rothstein (2009). Introduction to Meta-Analysis, ch. 4: D, V_D, d, J and g for independent groups (formulas as set out in Wilson’s lecture notes)',
        url: 'https://wmich.edu/sites/default/files/attachments/u58/2015/Lecture_3.pdf',
      },
    ],
  },
  'rengine/manly': {
    title:
      'Manly & Navarro Alberto (2020): the randomization tests of a one-factor ANOVA (Example 7.1) and of a regression slope (Example 8.1)',
    method: 'Basic statistics',
    level: 'published',
    packages: ['coin'],
    sources: [
      {
        label:
          'Manly & Navarro Alberto (2020), Randomization, Bootstrap and Monte Carlo Methods in Biology, 4th ed., Example 7.1 (lizards) and Example 8.1 (E. editha)',
        url: 'https://dx.doi.org/10.1201/9780429329203',
      },
    ],
  },
  'rengine/keith2019': {
    title:
      'Keith (2019), Figure 22.28: Mplus TYPE = COMPLEX with STRATIFICATION (schools as strata), MLR with FIML: estimates, standard errors and STDYX',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Keith (2019), Multiple Regression and Beyond (3rd ed.), chapter 22, Figures 22.27–22.28 and the companion data (homework smaller 4.dat, tzkeith.com)',
        url: 'https://dx.doi.org/10.4324/9781315162348',
      },
    ],
  },
  'rengine/hanleyMcNeil1983': {
    title:
      'Hanley & McNeil (1983) CT data, Stata’s roccomp example 2: two independent ROC curves, their areas, DeLong standard errors and the χ² test',
    method: 'ROC',
    level: 'published',
    packages: ['pROC'],
    sources: [
      {
        label:
          'Hanley & McNeil (1983), Radiology 148(3), 839–843 (the CT ratings); Stata [R] roccomp, example 2 (independent data, ct3)',
        url: 'https://dx.doi.org/10.1148/radiology.148.3.6878708',
      },
      { label: 'Stata [R] roccomp manual', url: 'https://www.stata.com/manuals/rroccomp.pdf' },
    ],
  },
  'rengine/fried2018': {
    title:
      'Fried et al. (2018): the four PTSD samples’ EBICglasso networks from their polychoric correlation matrices',
    method: 'Network',
    level: 'published',
    packages: ['qgraph'],
    sources: [
      {
        label:
          'Fried et al. (2018), Replicability and generalizability of PTSD networks, Clinical Psychological Science 6(3), supplementary R-files (data_cormatrices.RData, networks_individual.RData)',
        url: 'https://dx.doi.org/10.1177/2167702617745092',
      },
    ],
  },
  'rengine/bowenGuo2012': {
    title:
      'Bowen & Guo (2012), companion handout: Bagozzi’s (1980) nonrecursive model of performance and job satisfaction (AMOS)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Bowen & Guo (2012), Structural Equation Modeling, Oxford University Press; companion website, General_SEM2.doc',
        url: 'https://global.oup.com/us/companion.websites/9780195367621/',
      },
    ],
  },
  'rengine/saris2009': {
    title:
      'Saris, Satorra & van der Veld (2009), Table 4: MI, EPC, its standard error, ncp and power for an omitted disturbance correlation',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan', 'semTools'],
    sources: [
      {
        label:
          'Saris, Satorra & van der Veld (2009), Testing structural equation models or detection of misspecifications?, Structural Equation Modeling 16(4), 561–582',
        url: 'https://dx.doi.org/10.1080/10705510903203433',
      },
    ],
  },
  'rengine/edwards2000': {
    title:
      'Edwards (2000): the mathematics marks’ correlation and partial-correlation networks from MIM’s printed covariances',
    method: 'Network',
    level: 'published',
    packages: ['qgraph'],
    sources: [
      {
        label:
          'Edwards (2000), Introduction to Graphical Modelling (2nd ed.), Springer, section 3.1.6, pp. 45–47',
        url: 'https://dx.doi.org/10.1007/978-1-4612-0493-0',
      },
    ],
  },
  'rengine/epskamp2017': {
    title:
      'Epskamp (2017): the BFI partial-correlation network on Pearson correlations, 125 of 300 edges at or above 0.05',
    method: 'Network',
    level: 'published',
    packages: ['bootnet', 'psych'],
    sources: [
      {
        label:
          'Epskamp (2017), Network Psychometrics, doctoral dissertation, University of Amsterdam, section 2.5, p. 25 (Fig. 2.6)',
        url: 'https://hdl.handle.net/11245.1/a76273c6-6abc-4cc7-a2e9-3b5f1ae3c29e',
      },
    ],
  },
  'rengine/grace2006': {
    title:
      'Grace (USGS SEM 05): mediation of stand age by fire severity on Grace & Keeley’s (2006) post-fire data',
    method: 'Regression',
    level: 'published',
    packages: ['piecewiseSEM'],
    sources: [
      {
        label:
          'Grace, SEM 05: The test of mediation, structural equation modeling tutorial series, U.S. Geological Survey, slides 11 and 16',
        url: 'https://www.usgs.gov/centers/wetland-and-aquatic-research-center/science/quantitative-analysis-using-structural-equation',
      },
    ],
  },
  'rengine/grace2018': {
    title:
      'Grace et al. (2018): logistic path model of prairie resilience to Chinese tallow, raw and standardized coefficients',
    method: 'Regression',
    level: 'published',
    packages: ['piecewiseSEM'],
    sources: [
      {
        label:
          'Grace, Johnson, Lefcheck & Byrnes (2018), Ecosphere 9(6), e02283: Example 5, Table 7',
        url: 'https://dx.doi.org/10.1002/ecs2.2283',
      },
      {
        label: 'Grace (2018), Brazoria NWR prairie resilience data, USGS data release',
        url: 'https://dx.doi.org/10.5066/P9MOHC0C',
      },
    ],
  },
  'rengine/kuiper2011': {
    title:
      'Kuiper, Hoijtink & Silvapulle (2011): GORIC of four hypotheses on the walking-exercise group means (Table 1)',
    method: 'Basic statistics',
    level: 'published',
    packages: ['restriktor'],
    sources: [
      {
        label:
          'Kuiper, Hoijtink & Silvapulle (2011), An Akaike-type information criterion for model selection under inequality constraints, Biometrika 98(2), 495-501, Table 1',
        url: 'https://dx.doi.org/10.1093/biomet/asr002',
      },
    ],
  },
  'rengine/savalei2018': {
    title:
      'Savalei (2018): MLM and MLMV fit of Holzinger & Swineford’s three-factor CFA (Appendix A)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Savalei (2018), On the computation of the RMSEA and CFI from the mean-and-variance corrected test statistic with nonnormal data in SEM, Multivariate Behavioral Research 53(3), Appendix A',
        url: 'https://dx.doi.org/10.1080/00273171.2018.1455142',
      },
    ],
  },
  'rengine/siegelPermutation': {
    title:
      'Siegel (1956), chapters 5 and 6: the exact randomization tests for matched pairs and two independent samples (Pitman)',
    method: 'Basic statistics',
    level: 'published',
    packages: ['coin'],
    sources: [
      {
        label:
          'Siegel, S. (1956). Nonparametric Statistics for the Behavioral Sciences. McGraw-Hill: the randomization test for matched pairs (ch. 5, p = 12/256) and for two independent samples (ch. 6, Pitman 1937, p = 3/126)',
      },
    ],
  },
  'rengine/brown2015longitudinal': {
    title:
      'Brown (2015), Table 7.7: longitudinal measurement invariance of Job Satisfaction over two occasions, residuals correlated over time, equal form to equal error variances (Mplus)',
    method: 'Measurement invariance',
    level: 'published',
    packages: ['lavaan', 'semTools'],
    sources: [
      {
        label:
          'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.). Guilford Press, chapter 7, Figure 7.2 and Tables 7.6–7.8',
        url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
      },
    ],
  },
  'rengine/sanchez2013': {
    title:
      'Sanchez (2013), PLS Path Modeling with R, chapter 9: REBUS-PLS with three classes on plspm’s futbol data, as printed',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['plspm'],
    sources: [
      {
        label:
          'Sanchez, G. (2013). PLS Path Modeling with R. Trowchez Editions (CC BY-NC-SA 3.0), chapter 9',
        url: 'https://www.gastonsanchez.com/PLS_Path_Modeling_with_R.pdf',
      },
    ],
  },
  'rengine/wang2014': {
    title:
      'Wang, Merkle & Zeileis (2014): score-based tests of measurement invariance of the GQ-6 loadings along age group (LMuo, DM, CvM, maxLM, WDMo, maxLMo), as printed',
    method: 'Measurement invariance',
    level: 'published',
    packages: ['strucchange', 'lavaan'],
    sources: [
      {
        label: 'Wang, Merkle & Zeileis (2014), Frontiers in Psychology 5, 438',
        url: 'https://dx.doi.org/10.3389/fpsyg.2014.00438',
      },
      {
        label: 'Merkle, Fan & Zeileis (2014), Psychometrika 79(4), 569–584',
        url: 'https://dx.doi.org/10.1007/s11336-013-9376-7',
      },
    ],
  },
  'rengine/grimm2017': {
    title:
      'Grimm, Ram & Estabrook (2017), Output 16.1: the dual change score model (constant and proportional change) of the NLSY mathematics scores, grades 2–8, by full-information ML (Mplus, OpenMx)',
    method: 'Longitudinal',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Grimm, K. J., Ram, N., & Estabrook, R. (2017). Growth Modeling: Structural Equation and Multilevel Modeling Approaches. Guilford Press, chapter 16',
        url: 'https://sites.google.com/view/growthModeling',
      },
    ],
  },
  'rengine/brown2015determinacy': {
    title:
      'Brown (2015), Table 2.2: factor determinacy of a one-factor model (Mplus FSDETERMINACY) and its standardised loadings',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.). Guilford Press, chapter 2, Table 2.2 (correlation matrix, N = 300) and its Mplus output',
        url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
      },
    ],
  },
  'rengine/pekMacCallum2011': {
    title:
      'Pek & MacCallum (2011): Mahalanobis distances and case influence on χ² for two models of industrialization and democracy (Bollen’s 75 countries)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan', 'semfindr'],
    sources: [
      {
        label:
          'Pek, J., & MacCallum, R. C. (2011). Sensitivity analysis in structural equation models: Cases and their influence. Multivariate Behavioral Research, 46(2), 202–228: the industrialization and democracy example, pp. 218–224',
        url: 'https://dx.doi.org/10.1080/00273171.2011.561068',
      },
    ],
  },
  'rengine/venkatraman1996': {
    title:
      'Venkatraman & Begg (1996), Example 4.1: the permutation test comparing two paired ROC curves (clinical and dermoscopic scores of 72 skin lesions)',
    method: 'ROC',
    level: 'published',
    packages: ['pROC'],
    sources: [
      {
        label:
          'Venkatraman, E. S., & Begg, C. B. (1996). A distribution-free procedure for comparing receiver operating characteristic curves from a paired experiment. Biometrika, 83(4), 835–848: Example 4.1 and Table 4',
        url: 'https://dx.doi.org/10.1093/biomet/83.4.835',
      },
    ],
  },
  'rengine/vanDerValk2016': {
    title:
      'Van der Valk et al. (2016), Table 3: CE-FDH and CR-FDH effect sizes and accuracies of three necessary conditions for innovation, and Dul et al. (2020): the approximate permutation test of goodwill trust, on the NCA package’s nca.example2',
    method: 'Set-theoretic methods',
    level: 'published',
    packages: ['NCA'],
    sources: [
      {
        label:
          'van der Valk, W., Sumo, R., Dul, J., & Schroeder, R. G. (2016). When are contracts and trust necessary for innovation in buyer-supplier relationships? Journal of Purchasing and Supply Management, 22, 266–277: Tables 2 and 3',
        url: 'https://dx.doi.org/10.1016/j.pursup.2016.06.005',
      },
      {
        label:
          'Dul, J., van der Laan, E., & Kuik, R. (2020). A statistical significance test for necessary condition analysis. Organizational Research Methods, 23(2), 385–395: the example on pp. 388–389',
        url: 'https://dx.doi.org/10.1177/1094428118795272',
      },
    ],
  },
  'rengine/dul2027': {
    title:
      'Dul (2027), chapter 9: the illustrative example of necessary condition analysis (individualism and risk taking for innovation performance, the NCA package’s nca.example): the C-LP final model without Japan, its bottleneck tables in several units, two conditions, and the robustness checks (theoretical scope, Japan included again)',
    method: 'Set-theoretic methods',
    level: 'published',
    packages: ['NCA'],
    sources: [
      {
        label:
          'Dul, J. (2027). Necessary Condition Analysis (NCA): Principles and Application. Chapman & Hall/CRC (online version 2.0.1): chapter 9',
        url: 'https://www.routledge.com/Necessary-Condition-Analysis-NCA-Principles-and-Application/Dul/p/book/9781032554471',
      },
    ],
  },
  'rengine/ncaDifference': {
    title:
      'Dul (2027), “Advanced functions”: NCA’s difference test of two effect sizes on nca.example2 (48 buyer-supplier relations), the contrast (goodwill vs competence trust, normalised), independent (rows 1–24 vs 25–48) and paired (the book’s simulated second measurement) tests after set.seed(123), as printed (NCA 5.0); and all three ceilings against NCA 5.0.2 and 5.1.0’s nca_difference',
    method: 'Set-theoretic methods',
    level: 'published',
    packages: ['NCA'],
    sources: [
      {
        label:
          'Dul, J. (2027). Necessary Condition Analysis (NCA): Principles and Application. Chapman & Hall/CRC (online version 2.0.1): “Advanced functions”, nca_difference',
        url: 'https://www.routledge.com/Necessary-Condition-Analysis-NCA-Principles-and-Application/Dul/p/book/9781032554471',
      },
    ],
  },
  'rengine/ncaPower': {
    title:
      'Dul (2027), “Advanced functions”: NCA’s power analysis (nca_power) after set.seed(123), n = 50, effect size 0.2, slope 1, CE-FDH, power 0.98 as printed; and a grid of sample sizes, effect sizes, slopes and all three ceilings against NCA 5.0.2 and 5.1.0’s nca_power',
    method: 'Set-theoretic methods',
    level: 'published',
    packages: ['NCA'],
    sources: [
      {
        label:
          'Dul, J. (2027). Necessary Condition Analysis (NCA): Principles and Application. Chapman & Hall/CRC (online version 2.0.1): “Advanced functions”, nca_power',
        url: 'https://www.routledge.com/Necessary-Condition-Analysis-NCA-Principles-and-Application/Dul/p/book/9781032554471',
      },
    ],
  },
  'rengine/laiDmacs': {
    title:
      'Lai’s pinsearch vignette on dMACS: the partial strict-invariance model of Holzinger & Swineford by school (x3 and x7 intercepts free), its chi-square and both items’ dMACS, converted from pinsearch’s pooled SD (divisor N) to Nye & Drasgow’s (N − 2)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Lai, M. H. C. Confidence Intervals for dMACS, vignette of the R package pinsearch (version 0.1.7, CRAN)',
        url: 'https://cran.r-project.org/web/packages/pinsearch/vignettes/dmacs-ci.html',
      },
    ],
  },
  'rengine/kline2011': {
    title:
      'Kline (2011), answers to exercises: the pairwise-deletion covariances of Table 3.3 (chapter 3, exercise 4) with the refusal of the matrix that is not positive definite, and the Heywood case of the wives in Figure 9.8 (chapter 9, exercise 6; LISREL’s −40.282), the correlation residuals of Roth et al.’s path model (Table 8.3, EQS) and its chi-square differences for six added paths (Table 8.4), also through the specification search, and the box plot of Figure 3.2 (64 scores of its stem-and-leaf plot)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Kline, R. B. (2011). Principles and Practice of Structural Equation Modeling (3rd ed.). Guilford Press: Table 3.3 and the suggested answer to exercise 4 of chapter 3 (p. 370); Table 9.8 and the answer to exercise 6 of chapter 9 (p. 382); Tables 3.4, 8.3 and 8.4',
        url: 'https://www.guilford.com/books/Principles-and-Practice-of-Structural-Equation-Modeling/Rex-Kline/9781462523344',
      },
    ],
  },
  'rengine/twente2026cca': {
    title:
      'Confirmatory composite analysis (Henseler–Ogasawara specification): the University of Twente lavaan tutorial, IT flexibility, N = 100',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Schuberth, F. (2023). The Henseler–Ogasawara specification of composites in structural equation modeling: A tutorial. Psychological Methods 28(4); the University of Twente’s lavaan tutorial for confirmatory composite analysis (printed output, lavaan 0.6-20, IT-Flex.xlsx)',
        url: 'https://www.utwente.nl/en/et/dpm/chair/pmr/CCA/tutorialfiles/ccatutoriallavaan.html',
      },
    ],
  },
  'rengine/brown2015mimic': {
    title:
      'Brown (2015), Table 7.18: DIF by MIMIC with two factors (Social Phobia, Agoraphobia) on Sex, the score tests with their E.P.C.s and the direct effect freed one at a time (Mplus)',
    method: 'Measurement invariance',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.). Guilford Press, chapter 7, Figure 7.5 and Tables 7.17–7.18',
        url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
      },
    ],
  },
  'rengine/brownInvariance': {
    title:
      'Brown (2015), Table 7.11: measurement invariance and population heterogeneity of DSM-5 major depression in women and men, with a residual covariance and the Wishart (N − 1) likelihood',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan', 'semTools'],
    sources: [
      {
        label:
          'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.). Guilford Press, chapter 7, Tables 7.11–7.15',
        url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
      },
    ],
  },
  'rengine/sarstedt2019': {
    title:
      'Sarstedt et al. (2019): higher-order constructs by repeated indicators and the disjoint two-stage approach, reflective-reflective and reflective-formative, with the second-order construct’s reliability and HTMT from its dimensions',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['seminr', 'cSEM'],
    sources: [
      {
        label:
          'Sarstedt, M., Hair, J. F., Cheah, J.-H., Becker, J.-M., & Ringle, C. M. (2019). How to specify, estimate, and validate higher-order constructs in PLS-SEM. Australasian Marketing Journal 27(3), 197–211',
        url: 'https://doi.org/10.1016/j.ausmj.2019.05.003',
      },
    ],
  },
  'rengine/asparouhovMuthen2014': {
    title:
      'Asparouhov & Muthén (2014): alignment of 26 ESS countries, ALIGNMENT = FIXED and FREE, against the authors’ Mplus output',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan', 'sirt'],
    sources: [
      {
        label:
          'Asparouhov, T., & Muthén, B. (2014). Multiple-group factor analysis alignment. Structural Equation Modeling 21(4), 495–508; the authors’ Mplus output of web note 18',
        url: 'https://doi.org/10.1080/10705511.2014.919210',
      },
    ],
  },
  'rengine/sasNlmixed': {
    title:
      'SAS PROC NLMIXED: the logistic-normal model of Beitler & Landis’s (1985) clinical trial, binomial counts with a random clinic intercept (lme4::glmer with adaptive quadrature; GLMMadaptive at the maximum)',
    method: 'Regression',
    level: 'published',
    packages: ['lme4', 'GLMMadaptive'],
    sources: [
      {
        label:
          'SAS/STAT 14.1 User’s Guide, PROC NLMIXED, Logistic-Normal Model with Binomial Data (Figures 82.9–82.10)',
        url: 'https://support.sas.com/documentation/onlinedoc/stat/141/nlmixed.pdf',
      },
    ],
  },
  'rengine/hosmerLemeshow2013': {
    title:
      'ROC curve of a logistic regression with interaction terms against Hosmer, Lemeshow & Sturdivant (2013), the GLOW model of Table 4.16 (pROC)',
    method: 'Basic statistics',
    level: 'published',
    packages: ['pROC'],
    sources: [
      {
        label:
          'Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.): Table 4.16 and section 5.2.4 (GLOW Study, area under the ROC curve 0.7286)',
        url: 'https://dx.doi.org/10.1002/9781118548387',
      },
    ],
  },
  'rengine/marcoulidesYuan2017': {
    title:
      'Equivalence testing (T-size RMSEA and CFI, adjusted cutoffs) against Marcoulides & Yuan (2017), one- and two-factor CFAs (dynamic::equivTest)',
    method: 'Model fit',
    level: 'published',
    packages: ['dynamic', 'lavaan'],
    sources: [
      {
        label:
          'Marcoulides & Yuan (2017), Structural Equation Modeling 24(1), 148–153: the illustrative example (Tables 1–3 and the R output)',
        url: 'https://dx.doi.org/10.1080/10705511.2016.1225260',
      },
    ],
  },
  'rengine/svetina2020': {
    title:
      'Svetina, Rutkowski & Rutkowski (2020), Table 3: invariance of four ordinal TIMSS bullying items across three countries (WLSMV, delta, Wu & Estabrook steps; lavaan/semTools against Mplus 7.2)',
    method: 'Measurement invariance',
    level: 'published',
    packages: ['lavaan', 'semTools'],
    sources: [
      {
        label:
          'Svetina, Rutkowski & Rutkowski (2020), Structural Equation Modeling 27(1), 111–130: Table 3 (Mplus 7.2) and the authors’ Mplus outputs',
        url: 'https://doi.org/10.1080/10705511.2019.1602776',
      },
    ],
  },
  'rengine/agresti2010': {
    title:
      'Agresti (2010), Tables 3.3–3.4: a cumulative logit model for mental impairment, with profile-likelihood limits, each term’s likelihood-ratio test and the score test of proportional odds (MASS::polr)',
    method: 'Regression',
    level: 'published',
    packages: ['MASS'],
    sources: [
      {
        label:
          'Agresti, A. (2010). Analysis of Ordinal Categorical Data (2nd ed.), Section 3.4.4, Tables 3.3–3.4',
        url: 'https://dx.doi.org/10.1002/9780470594001',
      },
    ],
  },
  'rengine/pfadt2022': {
    title:
      'Pfadt et al. (2022), Appendix D: scale reliability of the Cavalini data, frequentist (α, exact glb) and Bayesian (α, λ2, ω, glb with credible intervals; Bayesrel)',
    method: 'Basic statistics',
    level: 'published',
    packages: ['psych', 'Bayesrel'],
    sources: [
      {
        label: 'Pfadt et al. (2022), Appendix D',
        url: 'https://doi.org/10.1080/00273171.2021.1891855',
      },
    ],
  },
  'rengine/stijnen2010': {
    title:
      'Stijnen, Hamza & Özdemir (2010), Table II: random-effects meta-analysis of logit proportions (normal-normal model, REML) in each arm of 18 catheter trials, back-transformed (metafor)',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Stijnen, Hamza & Özdemir (2010), Statistics in Medicine 29, 3046–3067: Table II, normal-normal model of the logit proportions (Niel-Weise et al. 2007 catheter trials)',
        url: 'https://doi.org/10.1002/sim.4040',
      },
    ],
  },
  'rengine/cameronTrivedi2013': {
    title:
      'Cameron & Trivedi (2013), Table 3.4: NB1 and NB2 negative binomial models of doctor visits (Australian Health Survey 1977-78, AER::DoctorVisits), robust standard errors',
    method: 'Regression',
    level: 'published',
    packages: ['stats', 'MASS'],
    sources: [
      {
        label:
          'Cameron & Trivedi (2013), Regression Analysis of Count Data (2nd ed.), Cambridge University Press, Table 3.4',
        url: 'https://dx.doi.org/10.1017/CBO9781139013567',
      },
    ],
  },
  'rengine/cattaneo2010': {
    title:
      'Cattaneo (2010) birthweight data in Stata’s teffects ipw manual: inverse-probability weighting with a probit propensity score, the ATE and the ATET with standard errors',
    method: 'Causal inference',
    level: 'published',
    packages: ['WeightIt', 'marginaleffects'],
    sources: [
      {
        label: 'Cattaneo (2010), Journal of Econometrics 155(2), 138–154',
        url: 'https://dx.doi.org/10.1016/j.jeconom.2009.09.023',
      },
      {
        label: 'Stata [CAUSAL] teffects ipw manual',
        url: 'https://www.stata.com/manuals/causalteffectsipw.pdf',
      },
    ],
  },
  'rengine/caiLee2009': {
    title:
      'Cai & Lee (2009): the two-stage approach on the open-book/closed-book data with MAR missingness: naive and residual-based statistics, loadings',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Cai & Lee (2009), Multivariate Behavioral Research 44(2), 281–304, pp. 297–299 and Table 6',
        url: 'https://dx.doi.org/10.1080/00273170902794255',
      },
    ],
  },
  'rengine/zhou2011': {
    title:
      'Zhou, Obuchowski & McClish (2011), Case Study 3: the nonparametric ROC area, its DeLong variance and the trapezoid partial area of MRA ratings',
    method: 'ROC',
    level: 'published',
    packages: ['pROC'],
    sources: [
      {
        label:
          'Zhou, Obuchowski & McClish (2011), Statistical methods in diagnostic medicine (2nd ed.), Wiley, section 4.2.6.1 and Table 4.6',
        url: 'https://dx.doi.org/10.1002/9780470906514',
      },
    ],
  },
  'rengine/wieand1989': {
    title:
      'Wieand et al. (1989) pancreatic cancer markers in Stata’s rocreg manual (example 3): the nonparametric partial AUC up to a false-positive rate of .5, its case–control bootstrap intervals and the paired test',
    method: 'ROC',
    level: 'published',
    packages: ['pROC'],
    sources: [
      {
        label:
          'Wieand, Gail, James & James (1989), Biometrika 76(3), 585–592; Stata [R] rocreg, example 3',
        url: 'https://dx.doi.org/10.1093/biomet/76.3.585',
      },
      { label: 'Stata [R] rocreg manual', url: 'https://www.stata.com/manuals/rrocreg.pdf' },
      {
        label: 'Pepe (2003), The statistical evaluation of medical tests, Example 5.2',
        url: 'https://dx.doi.org/10.1093/oso/9780198509844.001.0001',
      },
    ],
  },
  'rengine/mccullagh1989': {
    title:
      'McCullagh & Nelder (1989), Chapter 8: gamma regression on the car insurance claims (Tables 8.2, 8.3), the clotting times (both lots, the dispersion from the deviance) and Drosophila’s embryonic period (reciprocal, log and identity links)',
    method: 'Regression',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'McCullagh & Nelder (1989), Generalized Linear Models (2nd ed.), Chapman & Hall, Chapter 8',
        url: 'https://doi.org/10.1007/978-1-4899-3242-6',
      },
    ],
  },
  'rengine/zhou1999': {
    title:
      'Zhou, Brizendine & Pritz (1999), Table IV: the weighted average of 14 studies’ success rates, raw proportions weighted by sample size without zero-cell correction (metafor)',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Zhou, Brizendine & Pritz (1999), Statistics in Medicine 18, 557–566: Table IV, weighted average (hyperdynamic therapy, 14 studies)',
        url: 'https://doi.org/10.1002/(SICI)1097-0258(19990315)18:5<557::AID-SIM53>3.0.CO;2-F',
      },
    ],
  },
  'rengine/christensenClm': {
    title:
      'Christensen (2019): a cumulative link model with a complementary log-log link on the soup data, log-likelihood and AIC (ordinal::clm, against MASS::polr)',
    method: 'Regression',
    level: 'published',
    packages: ['MASS'],
    sources: [
      {
        label:
          'Christensen, R. H. B. (2019). Cumulative link models for ordinal regression with the R package ordinal (the package’s article)',
        url: 'https://cran.r-project.org/package=ordinal/vignettes/clm_article.pdf',
      },
    ],
  },
  'rengine/lenth2016': {
    title:
      'Lenth (2016): marginal means of a split plot (nlme’s Oats) with an interaction of two factors and nested random intercepts, their polynomial contrasts with Kenward–Roger df',
    method: 'Regression',
    level: 'published',
    packages: ['lme4', 'emmeans', 'pbkrtest'],
    sources: [
      {
        label:
          'Lenth, R. V. (2016). Least-squares means: The R package lsmeans. Journal of Statistical Software 69(1), 1–33',
        url: 'https://doi.org/10.18637/jss.v069.i01',
      },
    ],
  },
  'rengine/callawaySantAnna2021': {
    title:
      'Callaway & Sant’Anna (2021): staggered adoption, the simple ATT and its aggregations by group, event time, calendar time and on a balanced set of groups, beside two-way fixed effects (Table 3a)',
    method: 'Causal inference',
    level: 'published',
    packages: ['did', 'fixest'],
    sources: [
      {
        label:
          'Callaway, B., & Sant’Anna, P. H. C. (2021). Difference-in-differences with multiple time periods. Journal of Econometrics 225(2), 200–230',
        url: 'https://doi.org/10.1016/j.jeconom.2020.12.001',
      },
      {
        label:
          'Callaway & Sant’Anna (2021), supplementary appendix, Tables SB.2(a) (not-yet-treated controls) and SB.3(a) (one year of anticipation)',
        url: 'https://dx.doi.org/10.1016/j.jeconom.2020.12.001',
      },
    ],
  },
  'rengine/christensenGolino2021': {
    title:
      'Christensen & Golino (2021): EGA and the parametric bootEGA of the BAPQ correlation matrix (dimensions, frequencies, item stability)',
    method: 'Network',
    level: 'published',
    packages: ['EGAnet'],
    sources: [
      {
        label:
          'Christensen & Golino (2021), Estimating the stability of psychological dimensions via bootstrap exploratory graph analysis, Psych 3(3), 479–500, section 7, Tables 2 and 4 (data: the authors’ OSF, CC BY 4.0)',
        url: 'https://dx.doi.org/10.3390/psych3030032',
      },
    ],
  },
  'rengine/cardKrueger1994': {
    title:
      'Card & Krueger (1994): the New Jersey minimum-wage rise, the balanced-sample difference in differences of FTE employment (Table 3, row 4) by two-way fixed effects',
    method: 'Causal inference',
    level: 'published',
    packages: ['fixest'],
    sources: [
      {
        label:
          'Card, D., & Krueger, A. B. (1994). Minimum wages and employment: A case study of the fast-food industry in New Jersey and Pennsylvania. American Economic Review 84(4), 772–793',
        url: 'https://www.jstor.org/stable/2118030',
      },
    ],
  },
  'rengine/mulderHamaker2021': {
    title:
      'Mulder & Hamaker (2021): the basic RI-CLPM, time-invariant predictors and outcomes (Extension 1), multiple groups (Extension 2) and several indicators per wave with measurement invariance over time (Extension 3)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Mulder, J. D., & Hamaker, E. L. (2021). Three extensions of the random intercept cross-lagged panel model. Structural Equation Modeling 28(4), 638–648',
        url: 'https://doi.org/10.1080/10705511.2020.1784738',
      },
    ],
  },
  'rengine/rosseelLoh2024': {
    title:
      'Rosseel & Loh (2024), Appendix C: full SEM, local and global structural after measurement on the five-factor model',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Rosseel, Y., & Loh, W. W. (2024). A structural after measurement approach to structural equation modeling. Psychological Methods 29, 561–588, Appendix C',
        url: 'https://doi.org/10.1037/met0000503',
      },
    ],
  },
  'rengine/wagenmakers2018': {
    title:
      'Wagenmakers et al. (2018), JASP Part II: the Bayesian correlation, t test, one- and two-way ANOVA and repeated-measures ANOVA examples',
    method: 'Bayesian',
    level: 'published',
    packages: ['BayesFactor'],
    sources: [
      {
        label:
          'Wagenmakers, Love, Marsman, Jamil, Ly et al. (2018). Bayesian inference for psychology. Part II: Example applications with JASP. Psychonomic Bulletin & Review 25, 58–76 (data and .jasp results: https://osf.io/m6bi8/)',
        url: 'https://doi.org/10.3758/s13423-017-1323-7',
      },
    ],
  },
  'rengine/dominance': {
    title:
      'Azen & Budescu (2003), Tables 1–3: general, conditional and complete dominance of the four-predictor example',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'Azen, R., & Budescu, D. V. (2003). The dominance analysis approach for comparing predictors in multiple regression. Psychological Methods, 8, 129–148, Tables 1–3',
        url: 'https://doi.org/10.1037/1082-989X.8.2.129',
      },
    ],
  },
  'rengine/raudenbush': {
    title:
      'Raudenbush (2009), Table 16.2: fixed-effect, REML random-effects and mixed-effects meta-analysis',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Raudenbush, S. W. (2009). Analyzing effect sizes: random-effects models. In The Handbook of Research Synthesis and Meta-Analysis (2nd ed.), Tables 16.1–16.2 (the book’s values as quoted in Viechtbauer’s reproduction)',
        url: 'https://www.metafor-project.org/doku.php/analyses:raudenbush2009',
      },
    ],
  },
  'examples/hancockHarring2013': {
    title:
      'Hancock, Harring & Lawrence (2013), Hancock & Mueller ch. 8: linear latent growth of math proficiency (EQS/LISREL)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Hancock, G. R., Harring, J. R., & Lawrence, F. R. (2013). Using latent growth modeling to evaluate longitudinal change. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., pp. 309–341): p. 317',
      },
    ],
  },
  'examples/marsh2013': {
    title:
      'Marsh, Wen, Hau & Nagengast (2013), Hancock & Mueller ch. 7: latent interaction and quadratic effects by the unconstrained product-indicator approach (LISREL)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Marsh, H. W., Wen, Z., Hau, K.-T., & Nagengast, B. (2013). Structural equation models of latent interaction and quadratic effects. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., pp. 267–308): pp. 287–288 and 296, Appendices A and C',
      },
    ],
  },
  'examples/brownEfa': {
    title:
      'Brown (2015), Tables 2.1–2.2: one-factor ML EFA from a printed correlation matrix, as SPSS and Mplus print it',
    method: 'Measurement',
    level: 'published',
    packages: ['psych', 'lavaan'],
    sources: [
      {
        label:
          'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.). Guilford: Tables 2.1 and 2.2',
      },
    ],
  },
  'examples/howell': {
    title:
      'Howell (2010): the paired t-test, Wilcoxon’s matched-pairs signed-ranks test, the χ² goodness-of-fit test, one-way and factorial ANOVA with planned comparisons and simple effects, and SPSS’s independent-samples t-tests with the mean-centred Levene test, on the book’s printed data',
    method: 'Basic statistics',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Howell, D. C. (2010). Fundamental Statistics for the Behavioral Sciences (7th ed.). Wadsworth: Table 13.1 and Figure 13.3, Tables 16.6, 16.8, 17.3, 17.4, 19.1 and 20.3, the SPSS output on p. 434',
      },
    ],
  },
  'examples/hollander': {
    title:
      'Hollander, Wolfe & Chicken (2014) and Siegel (1956): the binomial test (exact and large-sample) with Wilson’s interval, Wilcoxon’s signed-rank and rank-sum tests (exact and large-sample) with the Hodges–Lehmann estimates and intervals, Kendall’s τ, Spearman’s rs with ties, by t or z, Cochran’s Q, Kendall’s W with and without ties, Kendall’s partial rank correlation, the Kruskal–Wallis test (exact and χ²), the Jonckheere–Terpstra test with ties, Friedman’s test with ties and Page’s test, on the books’ printed data',
    method: 'Basic statistics',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Hollander, M., Wolfe, D. A., & Chicken, E. (2014). Nonparametric Statistical Methods (3rd ed.). Wiley: Examples 2.1, 2.2, 2.4, 3.1, 3.3, 3.4, 4.1, 4.3, 4.4, 6.1, 6.2, 7.1, 7.2, 8.1 and 8.5, Tables 3.1, 4.1, 6.1, 6.6, 7.1, 7.5, 8.1 and 8.9',
      },
      {
        label:
          'Siegel, S. (1956). Nonparametric Statistics for the Behavioral Sciences. McGraw-Hill: Table 7.1 and eq. 7.2 (Cochran’s Q); Tables 9.11 and 9.13, eqs. 9.15 and 9.16 (Kendall’s W); pp. 224–228, Table 9.10, eqs. 9.12 and 9.13 (Kendall’s partial τ)',
      },
    ],
  },
  'examples/krippendorff': {
    title:
      'Krippendorff (2011): Krippendorff’s α for binary and nominal data with two observers, and for four observers with missing values at the nominal, ordinal, interval and ratio levels, on the paper’s printed data',
    method: 'Basic statistics',
    level: 'published',
    packages: ['irr'],
    sources: [
      {
        label:
          'Krippendorff, K. (2011). Computing Krippendorff’s Alpha-Reliability. Annenberg School for Communication, University of Pennsylvania: examples A–D (α = .095, .692; .743, .815, .849, .797)',
        url: 'https://www.asc.upenn.edu/sites/default/files/2021-03/Computing%20Krippendorff%27s%20Alpha-Reliability.pdf',
      },
    ],
  },
  'examples/raykov2006': {
    title:
      'Raykov & Marcoulides (2006): EQS’s normal-theory RLS χ², AIC and CAIC, Cronbach’s α, and tau-equivalence by equality constraints (EQS and Mplus)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Raykov, T., & Marcoulides, G. A. (2006). A First Course in Structural Equation Modeling (2nd ed.). Lawrence Erlbaum: the EQS outputs of chs. 4, 5 and 13',
      },
    ],
  },
  'model/hershberger2013': {
    title:
      'Hershberger & Marcoulides (2013), Hancock & Mueller ch. 1: three equivalent path models from the replacing rules, fitted by the built-in engine',
    method: 'CB-SEM',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Hershberger, S. L., & Marcoulides, G. A. (2013). The problem of equivalent structural models. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., pp. 3–39): pp. 6–8 and Figure 1.1',
      },
    ],
  },
  'examples/rigdon2013': {
    title:
      'Rigdon (2013), Hancock & Mueller ch. 3: PLS Mode A and Mode B (SmartPLS 2) and ML (Mplus 6) on the job satisfaction data',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Rigdon, E. E. (2013). Partial least squares path modeling. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., pp. 81–116): Tables 3.2 to 3.5 and p. 101',
      },
    ],
  },
  'rengine/raykov2006lm': {
    title:
      'Raykov & Marcoulides (2006), ch. 4: EQS’s univariate Lagrange multiplier table (χ², parameter and standardised change, Hancock’s p) on N − 1',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Raykov, T., & Marcoulides, G. A. (2006). A First Course in Structural Equation Modeling (2nd ed.). Lawrence Erlbaum: ch. 4, the EQS output of the ability, motivation and aspiration CFA',
        url: 'https://dx.doi.org/10.4324/9780203930687',
      },
    ],
  },
  'rengine/arbuckle2014amos': {
    title:
      'Arbuckle (2014), Amos 23 User’s Guide, Example 6: Model B, critical ratios for differences and Amos’s standard errors',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Arbuckle, J. L. (2014). IBM SPSS Amos 23 User’s Guide. IBM: Example 6 (Model B) and Appendix B',
        url: 'https://public.dhe.ibm.com/software/analytics/spss/documentation/amos/23.0/en/Manuals/IBM_SPSS_Amos_User_Guide.pdf',
      },
    ],
  },
  'rengine/allison2017dpm': {
    title:
      'Allison, Williams & Moral-Benito (2017), Table 1: the dynamic panel model with fixed effects by ML-SEM (wage panel)',
    method: 'Longitudinal',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Allison, P. D., Williams, R., & Moral-Benito, E. (2017). Maximum likelihood for cross-lagged panel models with fixed effects. Socius, 3, 1–17: Table 1',
        url: 'https://dx.doi.org/10.1177/2378023117710578',
      },
    ],
  },
  'rengine/gottfredson2019': {
    title:
      'Gottfredson et al. (2019): moderated nonlinear factor analysis of the aMNLFA example against its Mplus calibration',
    method: 'Measurement',
    level: 'published',
    packages: ['mnlfa'],
    sources: [
      {
        label:
          'Gottfredson, N. C., Cole, V. T., Giordano, M. L., Bauer, D. J., Hussong, A. M., & Ennett, S. T. (2019). Simplifying the implementation of modern scale scoring methods with an automated R package: Automated moderated nonlinear factor analysis (aMNLFA). Addictive Behaviors, 94, 65–73; aMNLFA 1.1.2 example data and Mplus output',
        url: 'https://dx.doi.org/10.1016/j.addbeh.2018.10.031',
      },
    ],
  },
  'rengine/ragin2008': {
    title:
      'Ragin (2008): direct calibration (Table 5.2), the consistency and coverage of sufficiency (chapter 3), the fuzzy truth table and its complex and parsimonious solutions (chapter 7) and a crisp truth table’s complex, parsimonious and intermediate solutions (chapter 9)',
    method: 'Set-theoretic methods',
    level: 'published',
    packages: ['QCA'],
    sources: [
      {
        label:
          'Ragin, C. C. (2008). Redesigning Social Inquiry: Fuzzy Sets and Beyond. University of Chicago Press: Tables 3.1-3.3, 5.1, 5.2, 7.1-7.3 and 9.2 with the solutions on pp. 135-136 and 167-170',
        url: 'https://dx.doi.org/10.7208/chicago/9780226702797.001.0001',
      },
    ],
  },
  'rengine/edwards1994': {
    title:
      'Edwards (1994), Table 4: polynomial regression, the squared-difference constraints and the higher-order terms (MBA sample)',
    method: 'Regression',
    level: 'published',
    packages: ['stats', 'lavaan'],
    sources: [
      {
        label:
          'Edwards, J. R. (1994). The study of congruence in organizational behavior research: Critique and a proposed alternative. Organizational Behavior and Human Decision Processes, 58(1), 51-100: Table 4; data EDWARDS94.zip from the author',
        url: 'https://dx.doi.org/10.1006/obhd.1994.1029',
      },
    ],
  },
  'rengine/bollen2022miiv': {
    title:
      'Bollen et al. (2022): MIIV-2SLS on Reisenzein’s helping model, Tables 3–4 (lavaan IV card and MIIVsem)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan', 'MIIVsem'],
    sources: [
      {
        label:
          'Bollen, K. A., Fisher, Z. F., Giordano, M. L., Lilly, A. G., Luo, L., & Ye, A. (2022). An introduction to model implied instrumental variables using two stage least squares (MIIV-2SLS) in structural equation models (SEMs). Psychological Methods, 27(5), 752-772: Tables 3 and 4',
        url: 'https://dx.doi.org/10.1037/met0000297',
      },
    ],
  },
  'rengine/henseler2021cca': {
    title:
      'Henseler (2021), ch. 8: confirmatory composite analysis of IT infrastructure flexibility (ADANCO Mode A weights; cSEM MAXVAR)',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['cSEM'],
    sources: [
      {
        label:
          'Henseler, J. (2021). Composite-Based Structural Equation Modeling: Analyzing Latent and Emergent Variables. Guilford: ch. 8 tutorial, Table 8.5 and section 8.6.2 (pp. 192-201)',
      },
    ],
  },
  'examples/henseler2021': {
    title:
      'Henseler (2021), ch. 7: Bergami & Bagozzi (2000) by consistent PLS as ADANCO 2.3.1 reports it (built-in, cSEM, seminr)',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['cSEM', 'seminr'],
    sources: [
      {
        label:
          'Henseler, J. (2021). Composite-Based Structural Equation Modeling: Analyzing Latent and Emergent Variables. Guilford: ch. 7 tutorial, Figures 7.5, 7.7, 7.8 and 7.9 and pp. 165-168 (ADANCO 2.3.1, PLSc, factorial scheme)',
      },
    ],
  },
  'rengine/finneyDistefano': {
    title:
      'Finney & DiStefano (2013), Hancock & Mueller ch. 11: skewness, kurtosis, Pearson and polychoric correlations of two Likert items',
    method: 'Basic statistics',
    level: 'published',
    packages: ['psych', 'lavaan'],
    sources: [
      {
        label:
          'Finney, S. J., & DiStefano, C. (2013). Nonnormal and categorical data in structural equation modeling. In G. R. Hancock & R. O. Mueller (Eds.), Structural Equation Modeling: A Second Course (2nd ed., pp. 439–492): Tables 11.1 and 11.3 and p. 458',
      },
    ],
  },
  'rengine/anscombe': {
    title:
      'Anscombe (1973): r, the regression line, its SE and R² of the four datasets, and the chart card’s scatterplot line',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'Anscombe, F. J. (1973). Graphs in statistical analysis. The American Statistician, 27(1), 17–21: r = 0.816, y = 3 + 0.5x, SE of the slope 0.118, R² = 0.667, residual SS 13.75 for all four datasets (table as reproduced in Dallal’s Duke STA 290 notes)',
        url: 'https://www2.stat.duke.edu/courses/Fall03/sta290/Lectures/Anscombe.html',
      },
    ],
  },
  'rengine/timeseries': {
    title:
      'NIST/SEMATECH e-Handbook of Statistical Methods, section 6.4.4.10: Box–Jenkins analysis of seasonal data, the airline model, against its printed R output and forecasts',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'NIST/SEMATECH e-Handbook of Statistical Methods (2012), section 6.4.4.10, Box-Jenkins Analysis of Seasonal Data (Box & Jenkins 1970, Series G)',
        url: 'https://www.itl.nist.gov/div898/handbook/pmc/section4/pmc44a.htm',
      },
    ],
  },
  'rengine/multivariate': {
    title:
      'Tabachnick & Fidell (2013), chapters 9, 12 and 16: discriminant function analysis, canonical correlation and multiway frequency analysis, the small-sample and the large examples, against their SPSS and SAS output',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'Tabachnick, B. G., & Fidell, L. S. (2013). Using multivariate statistics (6th ed.). Pearson: Tables 9.1, 9.3 (SPSS DISCRIMINANT) and 9.4 (SAS DISCRIM); section 9.7, Tables 9.6 and 9.8 (SAS DISCRIM, quadratic classification with cross-validation); Tables 12.1 and 12.5 (SPSS CANCORR); section 12.6, Tables 12.10 to 12.13 (SAS CANCORR); Tables 16.1, 16.10 (SPSS HILOGLINEAR) and 16.11 (SPSS GENLOG); section 16.6, Tables 16.14, 16.17 and 16.18 (SPSS HILOGLINEAR and LOGLINEAR)',
      },
    ],
  },
  'rengine/tabachnickFactor': {
    title:
      'Tabachnick & Fidell (2013), chapter 13: principal factors with varimax and promax, iterated and rotated as SAS and SPSS, against the SAS FACTOR output: the 44 Bem Sex Role Inventory items (and Harman’s single-factor test on them, Table 13.12) and the small-sample example of four variables; Wolff & Preising (2005): SPSS principal axis with promax and the Schmid–Leiman solution of nine items',
    method: 'Measurement',
    level: 'published',
    packages: ['psych'],
    sources: [
      {
        label:
          'Tabachnick, B. G., & Fidell, L. S. (2013). Using multivariate statistics (6th ed.). Pearson: sections 13.4.6 and 13.7, Tables 13.2, 13.5, 13.6, 13.12, 13.14, 13.15 and 13.16 (IBM SPSS and SAS FACTOR)',
      },
      {
        label:
          'Wolff, H.-G., & Preising, K. (2005). Exploring item and higher order factor structure with the Schmid-Leiman solution: Syntax codes for SPSS and SAS. Behavior Research Methods, 37(1), 48-58: Tables 1-4',
        url: 'https://dx.doi.org/10.3758/BF03206397',
      },
    ],
  },
  'rengine/tabachnickMultilevel': {
    title:
      'Tabachnick & Fidell (2013), chapter 15: the three-level intercept-only model (nights in people in houses) with Wald tests of the variances, against the SPSS MIXED output',
    method: 'Longitudinal',
    level: 'published',
    packages: ['lme4'],
    sources: [
      {
        label:
          'Tabachnick, B. G., & Fidell, L. S. (2013). Using multivariate statistics (6th ed.). Pearson: section 15.7, Table 15.25 (SPSS MIXED)',
      },
    ],
  },
  'rengine/tabachnick': {
    title:
      'Tabachnick & Fidell (2013): small-sample ANCOVA, MANOVA, profile analysis, logistic regression, Kaplan–Meier and Cox examples against their SPSS and SAS output',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats', 'car', 'survival'],
    sources: [
      {
        label:
          'Tabachnick, B. G., & Fidell, L. S. (2013). Using multivariate statistics (6th ed.). Pearson: Tables 6.1, 6.4 and 6.5 (ANCOVA, SPSS GLM type III), 7.1, 7.4 and 7.5 (MANOVA, SPSS GLM and SAS GLM), 8.1, 8.4 and 8.5 (profile analysis, SPSS MANOVA and GLM) and section 8.5.2 (simple effects, simple and interaction contrasts), 10.1 and 10.6 (SPSS LOGISTIC REGRESSION), 11.1, 11.5 and 11.6 (SPSS KM, SAS PHREG)',
      },
    ],
  },
  'rengine/cohenPower': {
    title:
      'Cohen (1992), A power primer, Table 2: N for power .80 (all eight tests); the G*Power 3.1 manual’s paired and one-sample t-tests',
    method: 'Power analysis',
    level: 'published',
    packages: ['pwr'],
    sources: [
      {
        label:
          'Cohen, J. (1992). A power primer. Psychological Bulletin, 112(1), 155–159, Table 2 (α = .05): two means, r, the difference of two rs, the sign test, two proportions, χ² with 1–6 df, one-way ANOVA with 2–7 groups, multiple R with 2–8 predictors',
        url: 'https://doi.org/10.1037/0033-2909.112.1.155',
      },
      {
        label:
          'Faul, F., Erdfelder, E., Buchner, A., & Lang, A.-G. G*Power 3.1 manual, chapters 19 (matched pairs), 20 (one sample) and 27 (two independent correlations): the worked examples’ power and N',
        url: 'https://www.psychologie.hhu.de/fileadmin/redaktion/Fakultaeten/Mathematisch-Naturwissenschaftliche_Fakultaet/Psychologie/AAP/gpower/GPowerManual.pdf',
      },
    ],
  },
  'rengine/nistHandbook': {
    title: 'NIST/SEMATECH e-Handbook worked examples: t-tests, Levene’s and Bartlett’s tests',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'NIST/SEMATECH e-Handbook 1.3.5.2, ZARR13.DAT: one-sample t-test against 5 and the 95% confidence interval of the mean',
        url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda352.htm',
      },
      {
        label:
          'NIST/SEMATECH e-Handbook 1.3.5.3, AUTO83B.DAT: two-sample t-test with equal variances, each sample’s n, mean, SD and SE',
        url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda353.htm',
      },
      {
        label:
          'NIST/SEMATECH e-Handbook 1.3.5.10, GEAR.DAT: Levene’s test based on the median (W on 9 and 90 df)',
        url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda35a.htm',
      },
      {
        label: 'NIST/SEMATECH e-Handbook 1.3.5.7, GEAR.DAT: Bartlett’s test (T on 9 df)',
        url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda357.htm',
      },
    ],
  },
  'rengine/nist': {
    title: 'NIST Statistical Reference Datasets: certified results',
    method: 'Basic statistics',
    level: 'published',
    packages: ['stats'],
    sources: [
      {
        label:
          'NIST StRD, Longley (linear least squares): certified estimates, standard deviations, residual SD and R²',
        url: 'https://www.itl.nist.gov/div898/strd/lls/data/LINKS/DATA/Longley.dat',
      },
      {
        label:
          'NIST StRD, SiRstv and AtmWtAg (one-way analysis of variance): certified ANOVA tables, R² and residual SD',
        url: 'https://www.itl.nist.gov/div898/strd/anova/anova.html',
      },
      {
        label:
          'NIST StRD, Michelso, Mavro, Lew, PiDigits and NumAcc4 (univariate summary statistics): certified means and standard deviations',
        url: 'https://www.itl.nist.gov/div898/strd/univ/homepage.html',
      },
    ],
  },
  'rengine/regression': native(
    'Regression (linear, GLM, ordinal, multinomial, censored, survival, zero-inflated and hurdle counts)',
    'Regression',
    ['stats', 'MASS', 'nnet', 'survival', 'pscl', 'lmtest'],
    script('regression.R', 'desktop R'),
    script('zeroinfl.R', 'desktop pscl (zeroinfl, hurdle, vuong)'),
    script('regression_links.R', 'desktop glm and MASS::polr with the other links'),
    script('durbin_watson.R', 'desktop lmtest::dwtest'),
    script(
      'regression_extras.R',
      'desktop lm, ppcor, car::vif and influence.measures (blocks, part and partial r, case diagnostics)',
    ),
  ),
  'rengine/km': native(
    'Kaplan–Meier curves, median survival, risk table, log-rank and Peto tests',
    'Regression',
    ['survival'],
    script('survival_km.R', 'desktop survival (survfit, survdiff) on its help pages’ data'),
  ),
  'rengine/pcor': native(
    'Partial and semi-partial correlations (Pearson, Spearman, Kendall)',
    'Basic statistics',
    ['ppcor'],
    script('regression_extras.R', 'desktop ppcor on its help page’s data and ?swiss'),
  ),
  'rengine/rsa': native(
    'Response surface analysis',
    'Regression',
    ['RSA'],
    script('rsa.R', 'desktop RSA'),
  ),
  'rengine/dataSummary': native(
    'Data summary for secondary analysis (JARS): refit from the statistics',
    'CB-SEM',
    ['lavaan'],
    { label: 'the package’s refit.R in desktop lavaan, against the raw-data fit' },
  ),
  'rengine/nca': native(
    'Necessary condition analysis',
    'NCA',
    ['NCA'],
    script('nca.R', 'desktop NCA'),
    script('nca-outliers.R', 'desktop NCA: nca_outliers and nca_analysis without each outlier'),
  ),
  'rengine/network': native(
    'Network psychometrics and EGA',
    'Networks',
    ['bootnet', 'EGAnet'],
    script('network.R', 'desktop bootnet and EGAnet'),
    script('network_modes.R', 'desktop bootnet (pcor, cor, Spearman) and EGAnet (TMFG)'),
  ),
  'rengine/emm': native(
    'Estimated marginal means, post hoc tests, simple effects, contrasts',
    'Basic statistics',
    ['emmeans'],
    script('emm.R', 'desktop emmeans, afex (repeated measures), rstatix (Games–Howell), lmerTest'),
  ),
  'rengine/robust': native(
    'Robust (trimmed means), bootstrap and permutation alternatives',
    'Basic statistics',
    ['WRS2', 'boot', 'coin'],
    script('robust.R', 'desktop WRS2, boot and coin with the same seed; coin’s exact p-values'),
  ),
  'rengine/tests': native(
    'Basic statistics: t-tests, ANOVA, correlations, contingency tables',
    'Basic statistics',
    ['stats', 'Bayesrel'],
    script('tests.R', 'desktop R'),
    script('bayesrel.R', 'desktop Bayesrel, same seed'),
  ),
  'rengine/basicTestsEdges': native(
    'Basic statistics on boundary data: a one-case group, an empty group, a lost category, no discordant pair',
    'Basic statistics',
    ['stats'],
    {
      label:
        'desktop R: anova(lm), kruskal.test, t.test, chisq.test on the same data (values in the test file)',
    },
  ),
  'rengine/effects': native(
    'Effect sizes with intervals and equivalence tests of the basic tests',
    'Basic statistics',
    ['effectsize', 'TOSTER'],
    script('effects.R', 'desktop effectsize and TOSTER'),
  ),
  'rengine/agreement': native(
    'Reliability and agreement: standard errors of measurement, multi-rater agreement',
    'Basic statistics',
    ['psych', 'irr', 'irrCAC'],
    script('agreement.R', 'desktop psych, irr and irrCAC'),
  ),
  'rengine/nonparametric': native(
    'Nonparametric tests: McNemar, Bowker, Cochran’s Q, Dunn, Conover',
    'Basic statistics',
    ['stats'],
    script('nonparametric.R', 'desktop R, DescTools, dunn.test and PMCMRplus'),
  ),
  'rengine/correlationPolychoric': native(
    'Polychoric correlations',
    'Basic statistics',
    ['lavaan'],
    script('correlation_polychoric.R', 'desktop lavaan and psych::polychoric'),
  ),
  'rengine/quadmlCount': {
    title: 'Count indicators on the canvas (numerical integration)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['pscl'],
    sources: [
      {
        label:
          'Mplus User’s Guide, example 6.6 drawn on the canvas: the printed output (statmodel.com)',
        url: 'https://www.statmodel.com/ugexcerpts.shtml',
      },
      script('zeroinfl.R', 'desktop pscl::zeroinfl (the engine’s zero-inflated counts)'),
    ],
  },
  'rengine/bayes': native(
    'Bayesian tests',
    'Bayesian',
    ['BayesFactor'],
    script('bayes.R', 'numerical integration'),
    script('bayes_native.R', 'desktop BayesFactor'),
  ),
  'rengine/inlavaan': native(
    'Approximate Bayesian SEM (INLAvaan)',
    'Bayesian',
    ['INLAvaan'],
    script('inlavaan.R', 'direct INLAvaan calls in desktop R, and blavaan’s MCMC'),
  ),
  'analyses/cards': native('Analysis cards end to end', 'Analyses', [], {
    label: 'the native reference fixtures, through each card',
  }),
  'data/readFile': native('Reading SPSS, Stata and Excel files', 'Data', ['haven', 'readxl'], {
    label: 'R’s own iris and mtcars',
  }),

  'rengine/fixedValues': native('Parameters fixed at values', 'CB-SEM', ['lavaan'], {
    label: 'lavaan 0.6-16 in desktop R (the values in the test)',
  }),
  'rengine/dllLimit': 'none',
  'rengine/zeroCovariance': native('Covariances fixed at zero', 'CB-SEM', ['lavaan'], {
    label: 'lavaan 0.6-16 in desktop R (the values in the test)',
  }),
  'rengine/glmmNb1': native(
    'GLMM nbinom1 against the exact random-intercept NB1 likelihood, independent of glmmTMB (epilepsy counts)',
    'Longitudinal',
    ['glmmTMB'],
    script(
      'glmmNb1Exact.R',
      'Maximum likelihood by adaptive Gauss–Hermite quadrature (60 points), independent of glmmTMB',
    ),
  ),
  'rengine/glmm': native(
    'Generalised linear mixed models: negative binomial and zero-inflated negative binomial (GLMMadaptive, lme4); every family and a dispersion model by glmmTMB (Brooks et al. 2017)',
    'Longitudinal',
    ['GLMMadaptive', 'lme4', 'glmmTMB'],
    script('glmm.R', 'desktop GLMMadaptive on its help page’s and vignette’s simulated data'),
  ),

  // Without R (evidenceRuns.json `fixture`): the built-in engine against fixtures from the reference packages, and desktop runs recorded in fixtures.
  'engine/validation': native(
    'Built-in engine: the reference corpus (PLS, PLSc, CB-SEM, MIIV, IPMA, Monte Carlo CIs, HTMT)',
    'Built-in engine',
    [],
    script('generate.R', 'desktop lavaan, seminr, cSEM, plspm, MIIVsem and semTools'),
  ),
  'engine/cbsem': native('Built-in CB-SEM', 'Built-in engine', [], {
    label: 'lavaan 0.6 in desktop R (fixtures mobi_cb.json, small_cb.json)',
  }),
  'engine/pls': native('Built-in PLS-SEM', 'Built-in engine', [], {
    label: 'seminr 2.3.2 in desktop R (fixtures mobi_modeA.json, mobi_modeB.json)',
  }),
  'engine/plsc': native('Built-in PLSc and composite models', 'Built-in engine', [], {
    label: 'cSEM 0.5.0 in desktop R (fixtures csem_plsc_mixed.json, csem_composite.json)',
  }),
  'engine/parcels': native(
    'Parcel allocation variability',
    'CB-SEM',
    [],
    script('parcels.R', 'plain lavaan and semTools::parcelAllocation'),
  ),
  'engine/nonlinear': native(
    'Nonlinear paths and causality assessment',
    'PLS-SEM',
    [],
    script('nonlinear_paths.R', 'lm() on seminr’s construct scores; Kock’s indices by hand'),
  ),
  'engine/copula': native(
    'Gaussian copula terms',
    'Built-in engine',
    [],
    script('copula.R', 'plain seminr and nortest::cvm.test'),
  ),
  'engine/interactionMethods': native(
    'PLS interaction terms (product indicator, orthogonal, two-stage)',
    'Built-in engine',
    [],
    script('pls_interaction_methods.R', 'plain seminr'),
  ),
  'engine/plscNonlinear': native(
    'Nonlinear PLSc (interaction and quadratic terms)',
    'Built-in engine',
    [],
    script('plsc_nonlinear.R', 'plain cSEM'),
  ),
  'engine/wpls': native('Weighted PLS', 'Built-in engine', [], {
    label:
      'the unweighted algorithm on the rows repeated by their integer weights, and a weighted correlation by hand',
  }),
  'engine/studentized': native('Studentized bootstrap intervals', 'Built-in engine', [], {
    label: 'the bootstrap-t interval by hand on known draws (Davison & Hinkley 1997, §5.2)',
  }),
  'engine/bootstrapOptions': native(
    'Bootstrap options (one-tailed, inadmissible draws)',
    'Built-in engine',
    [],
    {
      label:
        'the same resamples with inadmissible PLSc draws dropped and kept, against the draws by hand',
    },
  ),
  'engine/nonnormal': native('Non-normal data (Fleishman, Vale–Maurelli)', 'Built-in engine', [], {
    label:
      'Fleishman’s (1978) table and high-precision solutions in desktop R (vale-maurelli.json)',
  }),
  'engine/stats': native('Distributions (t, χ²)', 'Built-in engine', [], {
    label: 'R’s pt and pchisq (tdist.json, chisq.json)',
  }),
  'engine/quadratic': {
    title: 'Quadratic effects in the built-in engine',
    method: 'Built-in engine',
    level: 'recovery',
    sources: [{ label: 'simulated data with a known curvature' }],
    packages: [],
  },
  'engine/miivVariance': native('Built-in MIIV-2SLS variances', 'Built-in engine', [], {
    label: 'MIIVsem’s var.cov = TRUE with lavaan’s standardisation, recorded through the R bridge',
  }),
  'engine/fixedValues': native(
    'Built-in CB-SEM: parameters fixed at values',
    'Built-in engine',
    [],
    { label: 'lavaan 0.6-16 in desktop R (the values in the test)' },
  ),
  'engine/zeroCovariance': native(
    'Built-in CB-SEM: covariances fixed at zero',
    'Built-in engine',
    [],
    { label: 'lavaan 0.6-16 in desktop R (the values in the test)' },
  ),
  'engine/fit': native(
    'Built-in PLS fit test',
    'Built-in engine',
    [],
    script(
      'fit_test.R',
      'cSEM::testOMF (observed discrepancies; bootstrap quantiles within Monte Carlo error)',
    ),
  ),
  'analyses/charts': native(
    'Chart statistics (histogram bins, hinges and quartiles, whiskers, counts, density, Q-Q plot)',
    'Analyses',
    [],
    script(
      'charts.R',
      'R’s hist, pretty, quantile(type = 7), boxplot.stats, table, bw.nrd0, qqnorm and qqline',
    ),
  ),
  'analyses/methodCompare': 'examples',
  'analyses/hosmer2013': {
    title: 'Bar chart counts against Hosmer, Lemeshow & Sturdivant (2013), Table 1.2 (CHDAGE)',
    method: 'Analyses',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.), Wiley: Table 1.2, the age groups and CHD of the CHDAGE data (aplore3)',
        url: 'https://dx.doi.org/10.1002/9781118548387',
      },
    ],
  },
  'analyses/methodVariance': {
    title: 'Common method variance: correlational and CFA marker against a published simulation',
    method: 'Measurement',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Richardson, Simmering & Sturman (2009), Organizational Research Methods 12(4): the rates quoted for the data with no CMV',
        url: 'https://doi.org/10.1177/1094428109332834',
      },
      script('richardson2009.R', 'their design re-simulated through ps_method_variance'),
    ],
  },
  'examples/schuberth2023': {
    title:
      'Schuberth, Rademaker & Henseler (2023), Figure 1: population SRMR, d_G, NFI and GFI of a chain of three composites in three scenarios',
    method: 'PLS-SEM',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Schuberth, F., Rademaker, M. E., & Henseler, J. (2023). Assessing the overall fit of composite models estimated by partial least squares path modeling. European Journal of Marketing, 57(6), 1678–1702: Figure 1',
        url: 'https://dx.doi.org/10.1108/EJM-08-2020-0586',
      },
    ],
  },
  'engine/becker2016': {
    title:
      'Becker & Ismail (2016), Table 2: WPLS on the ECSI data with weights 1 for the first 100 customers and 0 for the rest',
    method: 'PLS-SEM',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Becker, J.-M., & Ismail, I. R. (2016). Accounting for sampling weights in PLS path modeling: Simulations and empirical examples. European Management Journal, 34(6), 606–617: Table 2',
        url: 'https://dx.doi.org/10.1016/j.emj.2016.06.009',
      },
    ],
  },
  'engine/dijkstra2014': {
    title:
      'Dijkstra & Schermelleh-Engel (2014), Table 1: PLSc with an interaction and two quadratic terms, normal latent moments (10,000 replications, n = 400)',
    method: 'PLS-SEM',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Dijkstra, T. K., & Schermelleh-Engel, K. (2014). Consistent partial least squares for nonlinear structural equation models. Psychometrika, 79(4), 585–604: Table 1 (PLSc column)',
        url: 'https://dx.doi.org/10.1007/s11336-013-9370-0',
      },
    ],
  },
  'engine/efron1993bca': {
    title:
      'Efron & Tibshirani (1993), section 14.3: the BCa interval’s acceleration and levels (spatial test data)',
    method: 'PLS-SEM',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Efron, B., & Tibshirani, R. J. (1993). An Introduction to the Bootstrap. Chapman & Hall: section 14.3, Tables 14.1 and 14.2',
        url: 'https://dx.doi.org/10.1201/9780429246593',
      },
    ],
  },
  'engine/cmvBias': {
    title: 'Common method bias calculator: Siemsen, Roth & Oliveira’s probability limits',
    method: 'Measurement',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Siemsen, Roth & Oliveira (2010), Organizational Research Methods 13(3): the worked numbers of the bivariate, multivariate, quadratic and interaction cases',
        url: 'https://doi.org/10.1177/1094428109351241',
      },
      script('siemsen2010.R', 'the paper’s model simulated with 2,000,000 cases a case'),
    ],
  },
  'engine/hayesJohnsonNeyman': {
    title:
      'Johnson–Neyman regions of a moderation model against Hayes (2022), Figure 7.6 (PROCESS model 1, disaster data)',
    method: 'Built-in engine',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Hayes (2022), Introduction to Mediation, Moderation, and Conditional Process Analysis (3rd ed.), section 7.4, Figure 7.6 (PROCESS model 1; Chapman & Lickel 2016)',
        url: 'https://www.afhayes.com/introduction-to-mediation-moderation-and-conditional-process-analysis.html',
      },
    ],
  },
  'engine/fleishmanValeMaurelli': {
    title:
      'Non-normal data generation against Fleishman (1978), Table 1, and Vale & Maurelli’s (1983) numerical example',
    method: 'Built-in engine',
    level: 'published',
    packages: [],
    sources: [
      {
        label: 'Fleishman (1978), Psychometrika 43(4), 521–532: Table 1 (power method weights)',
        url: 'https://dx.doi.org/10.1007/BF02293811',
      },
      {
        label:
          'Vale & Maurelli (1983), Psychometrika 48(3), 465–471: the numerical example, Tables 1–3',
        url: 'https://dx.doi.org/10.1007/BF02293687',
      },
    ],
  },
  'engine/preacherSelig': {
    title: 'Monte Carlo CIs of indirect effects against Preacher & Selig (2012)',
    method: 'Built-in engine',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Preacher & Selig (2012), Communication Methods and Measures 6(2): the Monte Carlo rows of Tables 2 and 3 (Tal-Or et al., 2010)',
        url: 'https://dx.doi.org/10.1080/19312458.2012.679848',
      },
    ],
  },
  'rengine/hwangTakane': {
    title: 'GSCA against Hwang & Takane (2014), the ACSI example',
    method: 'PLS-SEM',
    level: 'published',
    packages: ['cSEM'],
    sources: [
      {
        label:
          'Hwang & Takane (2014), Generalized Structured Component Analysis, sec. 2.4: weights, loadings, paths, R² and the fit measures of the ACSI model (from the printed correlations)',
        url: 'https://dx.doi.org/10.1201/b17872',
      },
    ],
  },
  'rengine/viechtbauerCheung': {
    title: 'Meta-analysis influence diagnostics against Viechtbauer & Cheung (2010)',
    method: 'Meta-analysis',
    level: 'published',
    packages: ['metafor'],
    sources: [
      {
        label:
          'Viechtbauer & Cheung (2010), Research Synthesis Methods 1(2), sec. 5.1: the BCG mixed-effects model and the diagnostics of studies 4, 7 and 13',
        url: 'https://dx.doi.org/10.1002/jrsm.11',
      },
    ],
  },
  'rengine/shipley2009': {
    title: 'Piecewise SEM with nested random intercepts against Shipley (2009)',
    method: 'Regression',
    level: 'published',
    packages: ['piecewiseSEM', 'nlme', 'lme4'],
    sources: [
      {
        label:
          'Shipley (2009), Ecology 90(2): the null probabilities of the normal d-separation claims in Tables 2 and 3 (piecewiseSEM’s shipley data)',
        url: 'https://dx.doi.org/10.1890/08-1034.1',
      },
    ],
  },
  'rengine/efronTibshirani': {
    title:
      'Bootstrap intervals of the t-test and correlation cards against Efron & Tibshirani (1993)',
    method: 'Basic statistics',
    level: 'published',
    packages: ['boot'],
    sources: [
      {
        label:
          'Efron & Tibshirani (1993), An Introduction to the Bootstrap: the mouse data of Table 2.1 (bootstrap SE of eq. 8.11, percentiles of Table 13.1) and the law school correlation of Tables 3.1 and 6.1',
        url: 'https://dx.doi.org/10.1201/9780429246593',
      },
    ],
  },
  'rengine/mcneishWolf2024': {
    title: 'Direct discrepancy dynamic fit cutoffs against McNeish & Wolf (2024)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['dynamic', 'lavaan'],
    sources: [
      {
        label:
          'McNeish & Wolf (2024), Structural Equation Modeling 31(5): the 3DFI cutoffs of Table 2 for two equivalent models of the SAQ items',
        url: 'https://dx.doi.org/10.1080/10705511.2024.2308005',
      },
    ],
  },
  'rengine/mcneishManapat2024': {
    title: 'Dynamic fit cutoffs of a hierarchical model against McNeish & Manapat (2024)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['dynamic', 'lavaan'],
    sources: [
      {
        label:
          'McNeish & Manapat (2024), Structural Equation Modeling 31(1): the DFI cutoffs of Table 1 for Reynolds & Keith’s hierarchical WISC-V model',
        url: 'https://dx.doi.org/10.1080/10705511.2023.2225132',
      },
    ],
  },
  'rengine/mcneish2023': {
    title:
      'Dynamic fit cutoffs for ordinal items (catOne) against the simulation of McNeish (2023)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['dynamic', 'lavaan'],
    sources: [
      {
        label:
          'McNeish (2023), American Psychologist 78(9): Table 1, 8 items, the skewed cells (the paper has no worked example)',
        url: 'https://dx.doi.org/10.1037/amp0001213',
      },
      {
        label: 'McNeish (2023): per-replication results of the simulation (OSF)',
        url: 'https://osf.io/2t4zh/',
      },
    ],
  },
  'rengine/mcneish2024': {
    title:
      'Dynamic fit cutoffs for Likert items (likertHB) against the simulation of McNeish (2024)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['dynamic', 'lavaan'],
    sources: [
      {
        label:
          'McNeish (2024), Psychological Methods: Simulation 1, the four N = 400 cells (the paper has no worked example)',
        url: 'https://dx.doi.org/10.1037/met0000683',
      },
      {
        label: 'McNeish (2024): per-replication results of the simulation (OSF)',
        url: 'https://osf.io/8bt2m/',
      },
      {
        label:
          'The rerun with the card’s steps, 60 replications per cell (scripts/validation/mcneish2024_likert.R)',
        script: 'scripts/validation/mcneish2024_likert.R',
      },
    ],
  },
  'rengine/mcneishWolf2023': {
    title: 'Dynamic fit cutoffs of a one-factor model against McNeish & Wolf (2023)',
    method: 'CB-SEM',
    level: 'published',
    packages: ['dynamic', 'lavaan'],
    sources: [
      {
        label:
          'McNeish & Wolf (2023), Behavior Research Methods 55: the DFI cutoffs of Table 1 for the one-factor empirical example',
        url: 'https://dx.doi.org/10.3758/s13428-022-01847-y',
      },
    ],
  },
  'rengine/kock2015': {
    title: 'Full-collinearity VIFs against Kock (2015)',
    method: 'Measurement',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Kock (2015), International Journal of e-Collaboration 11(4): the full-collinearity VIFs of Table 4 from the latent-variable correlations of Table 3',
        url: 'https://dx.doi.org/10.4018/ijec.2015100101',
      },
    ],
  },
  'engine/statsTables': {
    title: 'Distributions (t, χ², normal) against printed tables',
    method: 'Built-in engine',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'NIST/SEMATECH e-Handbook of Statistical Methods, section 1.3.6.7: Tables 1.3.6.7.1 (normal), 1.3.6.7.2 (t) and 1.3.6.7.4 (χ²)',
        url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda367.htm',
      },
    ],
  },
  'engine/rmseaSmallDf': {
    title:
      'RMSEA of a correct model with few degrees of freedom: Kenny, Kaniskan & McCoach’s rates',
    method: 'CB-SEM',
    level: 'published',
    packages: ['lavaan'],
    sources: [
      {
        label:
          'Kenny, Kaniskan & McCoach (2015), Sociological Methods & Research 44(3), Tables 1 and 2: theoretical and simulated rates',
        url: 'https://doi.org/10.1177/0049124114543236',
      },
      script('kenny2015.R', 'their growth-model simulation re-run in lavaan'),
    ],
  },
  'examples/mplus/bsem': 'examples',
  'examples/mplus/dsem': 'examples',

  // Measurement-quality helpers (PLS-SEM results): the HTMT bootstrap and the loading triage.
  'measurement/htmtBootstrap': native(
    'HTMT bootstrap (upper bound of the one-sided 95% interval)',
    'PLS-SEM',
    [],
    script(
      'htmt_bootstrap.R',
      'cSEM::calculateHTMT and seminr’s HTMT on the same recorded resamples; the 95th percentile (type 7)',
    ),
  ),
  'measurement/hair2021Htmt': {
    title:
      'HTMT and its bootstrap upper bound against Hair et al. (2021), PLS-SEM Using R, Fig. 4.10 (corporate reputation)',
    method: 'PLS-SEM',
    level: 'published',
    packages: [],
    sources: [
      {
        label:
          'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R (Springer, open access), section 4.6, Fig. 4.10',
        url: 'https://dx.doi.org/10.1007/978-3-030-80519-7',
      },
    ],
  },
  'measurement/loadings': native(
    'Loading triage: the built-in engine without each indicator',
    'PLS-SEM',
    [],
    script('loading_triage.R', 'plain seminr and cSEM calls on the model without the indicator'),
  ),
  'measurement/loadingTriage': native(
    'Loading triage: the R packages without each indicator',
    'PLS-SEM',
    ['seminr', 'cSEM'],
    script('loading_triage.R', 'plain seminr and cSEM calls on the model without the indicator'),
  ),

  // Plumbing: syntax, security, messages, chunking.
  'rengine/common': 'none',
  // (each card option flipped and the result required to change; no estimate to compare)
  'rengine/optionsReach': 'none',
  // (every fit measure name the app reads is one lavaan or the app gives)
  'rengine/fitMeasureNames': 'none',
  'rengine/lavSampstat': 'none',
  // (DDDFI's levels read and ordered, sets the package fails on refused; no estimate to compare)
  'rengine/dfi': 'none',
  'rengine/dsemData': 'none',
  // (untestable claims refused by name; the numbers are in examples/cards/dsep)
  'rengine/dsep': 'none',
  // (charts drawn by ggplot2: the files, the script and the request checks; no estimate to compare)
  'rengine/ggplot': 'none',
  'rengine/htmt2': 'none',
  'rengine/injection': 'none',
  // (one interaction on paths to two outcomes: seminr, cSEM and lavaan against the built-in engines)
  'rengine/interactionOutcomes': 'none',
  // (the audit's sweeps: refusals in words, exact result names, invariances; no estimate to compare)
  'rengine/constantColumn': 'none',
  'rengine/metamorphic': 'none',
  'rengine/oneGroup': 'none',
  'rengine/partialDollar': 'none',
  // (the built-in engines against lavaan and cSEM on random models: a native entry once the evidence is recorded)
  'engine/randomModels': 'none',
  'rengine/mplus': 'none',
  'rengine/parallel': 'none',
  'validation/selfCheck': 'examples',
  'rengine/quoting': 'none',
  // (the R bridge audit's checks: JSON shapes, values per group, chunked bootstraps, exported scripts)
  'rengine/rbridge': 'none',
  'rengine/runtime': 'none',
  'replication/package': 'none',
  // The bundled copies of the examples' R-package datasets equal ps_dataset's result (data, not a method).
  'examples/bundledData': 'none',
};
