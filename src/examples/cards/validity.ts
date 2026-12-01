// Examples that open the validity cards: common method bias on the corporate reputation PLS model (Kock's
// full-collinearity VIFs from the construct scores, Harman's single-factor test on its indicators) and the content
// validity index of Polit & Beck's (2006) worked table, checked in cards/validity.webr.test.ts against seminr and
// psych run natively (scripts/validation/validity_cards.R) and the values the paper prints; and the method-variance
// techniques on a simulated single-source survey (scripts/validation/methodVarianceSample.R), checked against the
// same models written out by hand in lavaan (scripts/validation/method_variance.R).
//
// Polit & Beck's Table 1 marks only whether each expert found an item relevant (a rating of 3 or 4): the shipped CSV
// (public/examples/tests/polit2006.csv) codes a relevant rating as 4 and the dissent as 2.

import { c, CB, f, fan, items } from '../define';
import type { PackageExample } from '../packages';
import type { Settings } from '../../model/project';

/** seminr's estimate_pls() defaults (path weighting, mean replacement, 300 iterations, 1e-07), as the seminr examples in packages.ts. */
const SEMINR = (more: Partial<Settings> = {}): Partial<Settings> => ({
  method: 'pls',
  plsPackage: 'seminr',
  consistent: false,
  scheme: 'path',
  missing: 'mean',
  ...more,
});

/** Hair et al. (2021): the extended corporate reputation model (as seminr-corprep in packages.ts). */
const CORP_REP = {
  data: { package: 'seminr' as const, name: 'corp_rep_data', na: [-99] },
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
  ] as [string, string][],
};
const HAIR = [
  { label: '?corp_rep_data', url: 'https://rdrr.io/cran/seminr/man/corp_rep_data.html' },
  {
    label: 'Hair et al. (2021), PLS-SEM using R (open access)',
    url: 'https://doi.org/10.1007/978-3-030-80519-7',
  },
];

export const CARD_VALIDITY: PackageExample[] = [
  {
    id: 'seminr-corprep-cmb',
    package: 'seminr',
    title: 'Common method bias: full-collinearity VIFs and Harman’s test',
    source: 'Kock (2015); Podsakoff et al. (2003); seminr, corp_rep_data (Hair et al. 2021)',
    links: [
      { label: 'Kock (2015), IJeC 11(4)', url: 'https://doi.org/10.4018/ijec.2015100101' },
      {
        label: 'Podsakoff et al. (2003), J Appl Psych 88(5)',
        url: 'https://doi.org/10.1037/0021-9010.88.5.879',
      },
      ...HAIR,
    ],
    description:
      'Does one method behind all the measures inflate the corporate reputation model? Two cards: Kock’s (2015) full-collinearity test regresses each of the eight constructs on all the others from the PLS construct scores (N = 344, mean replacement as in the book); every VIF is below Kock’s 3.3 (the largest is quality’s, 4.28 — above it, so the test flags quality: QUAL, a Mode B composite of eight items, is the one construct the others predict closely). Harman’s single-factor test extracts one unrotated principal component from the 31 indicators (336 complete cases): it accounts for 40.7% of their variance, under the 50% convention, and four eigenvalues exceed 1 — a weak test, as Podsakoff et al. note. Press Calculate, then Run on the cards; the VIFs reproduce diag(solve(cor(scores))) of seminr’s construct scores and the test psych::principal, run natively.',
    shows:
      'Seven of the eight full-collinearity VIFs lie between 2.02 and 3.15, under Kock’s 3.3; quality’s is 4.28, so the test flags that one construct, a Mode B composite of eight items the others predict closely. Harman’s single component explains 40.7% of the indicators’ variance, under 50%, with four eigenvalues above 1: no sign of one method factor.',
    ...CORP_REP,
    panel: { kind: 'cmb', type: 'vif', source: 'model', vars: [], extraction: 'pca' },
    morePanels: [{ kind: 'cmb', type: 'harman', source: 'model', vars: [], extraction: 'pca' }],
    settings: SEMINR({ seed: 123 }),
  },
  {
    id: 'polit-cvi',
    package: 'stats',
    title: 'Content validity index: Polit & Beck’s worked table',
    source: 'Polit & Beck (2006), Table 1; Polit, Beck & Owen (2007)',
    links: [
      {
        label: 'Polit & Beck (2006), Research in Nursing & Health 29(5)',
        url: 'https://doi.org/10.1002/nur.20147',
      },
      {
        label: 'Polit, Beck & Owen (2007), Research in Nursing & Health 30(4)',
        url: 'https://doi.org/10.1002/nur.20199',
      },
      {
        label: 'Lynn (1986), Nursing Research 35(6)',
        url: 'https://doi.org/10.1097/00006199-198611000-00017',
      },
    ],
    description:
      'Polit & Beck’s (2006) fictitious ratings of a 10-item scale by three experts: all three found items 1–7 relevant (I-CVI = 1.00) and one expert dissented on each of items 8–10 (I-CVI = .67), so S-CVI/UA = .70 (universal agreement on 7 of 10 items) while S-CVI/Ave = .90 — the paper’s point that the two scale indices can differ widely and the one computed should be named. The card adds Polit, Beck & Owen’s (2007) modified kappa: with three experts, two agreeing by chance has probability pc = .375, so an I-CVI of .67 is k* = .47 (fair), and unanimity k* = 1.00 (excellent). The table marks relevance only (a rating of 3 or 4); the shipped file codes it 4 and the dissent 2. Opens its card on the Analyses tab.',
    shows:
      'Two scale indices from one table: S-CVI/UA is .70 (universal agreement on 7 of 10 items) while S-CVI/Ave is .90, so the index used must be named. In the item table, an I-CVI of .67 becomes k* = .47 (fair) once chance agreement of three experts (pc = .375) is removed; unanimity stays k* = 1.00 (excellent).',
    data: {
      package: 'stats',
      name: 'Polit & Beck (2006), Table 1',
      file: 'examples/tests/polit2006.csv',
    },
    constructs: [],
    paths: [],
    panel: { kind: 'cvi', raters: ['expert1', 'expert2', 'expert3'], item: 'item', threshold: 3 },
    settings: CB('ML'),
  },
  {
    id: 'cmv-survey',
    package: 'lavaan',
    title: 'Common method variance: marker variable and unmeasured method factor',
    source:
      'Lindell & Whitney (2001); Williams, Hartman & Cavazotte (2010); Williams, Cote & Buckley (1989); simulated survey',
    links: [
      {
        label: 'Lindell & Whitney (2001), J Appl Psych 86(1)',
        url: 'https://doi.org/10.1037/0021-9010.86.1.114',
      },
      {
        label: 'Williams, Hartman & Cavazotte (2010), Organizational Research Methods 13(3)',
        url: 'https://doi.org/10.1177/1094428110366036',
      },
      {
        label: 'Williams, Cote & Buckley (1989), J Appl Psych 74(3)',
        url: 'https://doi.org/10.1037/0021-9010.74.3.462',
      },
      {
        label: 'Richardson, Simmering & Sturman (2009), Organizational Research Methods 12(4)',
        url: 'https://doi.org/10.1177/1094428109332834',
      },
    ],
    description:
      'A simulated single-source survey (N = 300): satisfaction, commitment and turnover intention, four items each, truly correlated .4, .3 and .1, plus a marker answered on the same form and unrelated to all three. A response style adds the same method loading, .4, to every item, so the observed correlations are inflated. Three cards. The correlational marker (Lindell & Whitney 2001) takes the marker’s smallest positive correlation, rS = .19, as the method variance and partials it out of the scale-score correlations: .49, .43 and .32 become .37, .29 and .16, all still significant. The CFA marker (Williams, Hartman & Cavazotte 2010) detects the method variance (Method-C against Baseline, Δχ² = 27.2, df = 1, p < .001), finds equal method effects (Method-U no better, p = .84) and no bias (Method-R, p = .79); its corrected latent correlations move only from .52, .46 and .34 to .49, .43 and .30, because the marker carries only part of the method factor. The unmeasured method factor with equal loadings (Williams, Cote & Buckley 1989) brings them to .43, .36 and .22 (true .4, .3 and .1) with a method loading of about .34 on every item, yet its χ² test does not reach significance (Δχ² = 1.2, p = .26). With one free loading per item the trait/method model is improper in these data, and the card says so instead of reporting it. Each card reproduces the same models written out by hand in lavaan.',
    shows:
      'Three corrections, three answers. The correlational marker lowers the scale correlations by about .12 (rS = .19). The CFA marker flags method variance strongly (p < .001) yet corrects the latent correlations by only about .03. The equal-loading method factor moves them closest to the truth (.43, .36, .22 against .4, .3, .1) while its own test fails to detect it (p = .26).',
    data: {
      package: 'stats',
      name: 'Simulated survey with a response style',
      file: 'examples/tests/cmv-survey.csv',
    },
    constructs: [
      f('Satisfaction', items('sat', 4)),
      f('Commitment', items('com', 4)),
      f('Turnover intention', items('tov', 4)),
      f('Marker', items('blue', 4)),
    ],
    paths: [],
    panel: {
      kind: 'methodvariance',
      technique: 'marker',
      constructs: [],
      marker: 'Marker',
      methodLoadings: 'free',
    },
    morePanels: [
      {
        kind: 'methodvariance',
        technique: 'cfamarker',
        constructs: [],
        marker: 'Marker',
        methodLoadings: 'free',
      },
      {
        kind: 'methodvariance',
        technique: 'ulmc',
        constructs: ['Satisfaction', 'Commitment', 'Turnover intention'],
        marker: '',
        methodLoadings: 'equal',
      },
    ],
    settings: CB('ML'),
  },
  {
    id: 'brown-cluster-a-mtmm',
    package: 'lavaan',
    title: 'Multitrait-multimethod CFA: Brown’s Cluster A personality disorders',
    source:
      'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., ch. 6, Table 6.1',
    links: [
      {
        label: 'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., Guilford',
        url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
      },
      {
        label: 'Kenny & Kashy (1992), Psychological Bulletin 112(1)',
        url: 'https://doi.org/10.1037/0033-2909.112.1.165',
      },
      {
        label: 'Eid (2000), Psychometrika 65(2)',
        url: 'https://doi.org/10.1007/BF02294377',
      },
    ],
    description:
      'Brown’s 3 × 3 MTMM matrix: paranoid, schizotypal and schizoid personality disorder in 500 patients, each measured by a self-report inventory, a structured clinical interview and observer ratings (cases drawn to have the book’s correlations and standard deviations exactly). The card fits five models. Traits only fits badly: χ²(24) = 455.32, RMSEA = .190 (.175–.205), SRMR = .063, as Brown reports. Correlated uniqueness, with the errors of each method’s three indicators correlated, fits: χ²(15) = 14.37, SRMR = .025. Its loadings (.71 to .87) and trait correlations (.38, .36, .31) are Brown’s Table 6.4, and so are the correlated errors (.09 to .29 for the inventory, −.04 to −.11 for the interview, .11 to .14 for the observers), taken over the implied variances as LISREL reports them. The models with a factor per method do not give a usable solution: correlated methods is improper, uncorrelated methods does not converge, and CT-C(M−1) is improper with the inventory as reference (and with free loadings for any reference). The card reports their fit and flags them instead of showing their estimates. Brown’s CFI and TLI for traits only (.843, .765) are higher than lavaan’s (.825, .738) because LISREL’s baseline χ² is a normal-theory weighted least squares one. Opens its card on the Analyses tab.',
    shows:
      'Method effects in an MTMM matrix. Without them the traits-only model is rejected (χ²(24) = 455.32). Correlating each method’s errors fixes the fit (χ²(15) = 14.37) and gives trait correlations of .31 to .38, so discriminant validity holds; the inventory carries the largest method effects (correlated errors .09 to .29). The method-factor models are improper or do not converge, the usual fate of CTCM models that Kenny & Kashy (1992) describe, and the card flags them rather than reporting their estimates.',
    data: {
      package: 'stats',
      name: 'Brown (2015), Table 6.1',
      file: 'examples/mtmm/brown-cluster-a.csv',
    },
    constructs: [
      f('Paranoid', ['PARI', 'PARC', 'PARO']),
      f('Schizotypal', ['SZTI', 'SZTC', 'SZTO']),
      f('Schizoid', ['SZDI', 'SZDC', 'SZDO']),
    ],
    paths: [],
    panel: {
      kind: 'mtmm',
      traits: [],
      methods: [
        { name: 'Inventory', indicators: ['PARI', 'SZTI', 'SZDI'] },
        { name: 'Interview', indicators: ['PARC', 'SZTC', 'SZDC'] },
        { name: 'Observer', indicators: ['PARO', 'SZTO', 'SZDO'] },
      ],
      reference: 'Inventory',
      methodLoadings: 'free',
    },
    settings: CB('ML'),
  },
  {
    id: 'green-mood-mtmm',
    package: 'lavaan',
    title: 'Multitrait-multimethod CFA: happy and sad mood (Green, Goldman & Salovey)',
    source: 'Green, Goldman & Salovey (1993), Table 7, as in Brown (2015), Figure 6.3',
    links: [
      {
        label: 'Green, Goldman & Salovey (1993), J Pers Soc Psych 64(6)',
        url: 'https://doi.org/10.1037/0022-3514.64.6.1029',
      },
      {
        label: 'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., Guilford',
        url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
      },
    ],
    description:
      'Happy and sad mood in 304 undergraduates, each measured in four response formats: an adjective checklist, agree–disagree items, self-descriptions and a semantic differential Likert scale (cases drawn to have the correlations Brown prints exactly). The methods come from the indicators’ positions in their factors, named by their common suffix (HACL, SACL → ACL). The checklist indicators of happy and sad correlate only −.10, which looks like two separate dimensions. Correlated uniqueness, with the errors of each format’s two indicators correlated, fits: χ²(15) = 26.21, RMSEA = .050 (.013–.080), SRMR = .026, as Brown reports. The trait correlation is −.87: once random and format-specific error are modelled, happy and sad are close to opposite ends of one dimension. Uncorrelated methods reaches the same χ² on 11 df, so it fits no better and costs four parameters (larger CAIC). Correlated methods does not converge, and CT-C(M−1) is improper whichever format is the reference. Brown’s TLI and CFI (.993, .996) are lavaan’s .987 and .993 with LISREL’s larger baseline χ². Opens its card on the Analyses tab.',
    shows:
      'Measurement error hides bipolarity. Raw correlations between happy and sad run from −.10 to −.66, but the correlated-uniqueness model puts the latent correlation at −.87 with good fit (χ²(15) = 26.21, RMSEA = .050), which seriously challenges their discriminant validity.',
    data: {
      package: 'stats',
      name: 'Green, Goldman & Salovey (1993), Table 7',
      file: 'examples/mtmm/green-mood.csv',
    },
    constructs: [
      f('Happy', ['HACL', 'HAD', 'HDESC', 'HLKRT']),
      f('Sad', ['SACL', 'SAD', 'SDESC', 'SLKRT']),
    ],
    paths: [],
    panel: { kind: 'mtmm', traits: [], methods: [], reference: '', methodLoadings: 'free' },
    settings: CB('ML'),
  },
  {
    id: 'eid-sun-mtmm',
    package: 'lavaan',
    title: 'CT-C(M−1): Eid’s sun-seeking behaviour and intention',
    source: 'Eid (2000), Psychometrika 65(2), Application II, Tables 3 and 4',
    links: [
      {
        label: 'Eid (2000), Psychometrika 65(2)',
        url: 'https://doi.org/10.1007/BF02294377',
      },
    ],
    description:
      'Eid’s second application: sun-seeking behaviour and intention of 515 people, each measured by three items, a suntan item, a sun-avoidance item (recoded) and a sunbathing item. Here the items are the methods: the CT-C(M−1) model takes the suntan item as the reference and gives the two others a method factor each, with loadings fixed at 1 as in Eid’s analyses. Cases are drawn to have Eid’s covariance matrix (Table 3, printed to two decimals) exactly. The fit is χ²(5) = 6.83 and CAIC = 122.74, against Eid’s 6.59 and 122.50. Correlated uniqueness gives 9.75 and 125.65 (Eid 9.06 and 124.97), so CT-C(M−1) has the smaller CAIC, as in the paper. Correlated methods is not identified with two traits, and Eid reports it improper. These χ² gaps are within the spread that rounding the printed matrix to two decimals produces (perturbing it within ±.005 gives χ² from 5.8 to 8.3, median 6.9). The variance components match Table 4 within .01: reliability .62 and .58 for the avoidance items, .77 and .82 for sunbathing; consistency .19, .21, .58 and .61; method specificity .43, .37, .20 and .21. Trait correlation .90, method correlation .34 (Eid .90 and .33). Opens its card on the Analyses tab.',
    shows:
      'What an item shares with the reference. The sunbathing items are mostly consistent with the suntan motive (consistency .58 and .61, method specificity .20), while the avoidance items are mostly specific (consistency .19 and .21, specificity .43 and .37). Behaviour and intention correlate .90, and the two behaviour items’ method factors correlate .34: they share something the suntan motive does not explain.',
    data: {
      package: 'stats',
      name: 'Eid (2000), Table 3',
      file: 'examples/mtmm/eid-sun.csv',
    },
    constructs: [
      f('Behaviour', ['beh_suntan', 'beh_avoidance', 'beh_sunbathing']),
      f('Intention', ['int_suntan', 'int_avoidance', 'int_sunbathing']),
    ],
    paths: [],
    panel: { kind: 'mtmm', traits: [], methods: [], reference: 'suntan', methodLoadings: 'fixed' },
    settings: CB('ML'),
  },
  {
    id: 'siemsen-cmv-bias',
    package: 'stats',
    title: 'Common method bias in regression estimates: Siemsen, Roth & Oliveira’s worked cases',
    source: 'Siemsen, Roth & Oliveira (2010), Organizational Research Methods 13(3)',
    links: [
      {
        label: 'Siemsen, Roth & Oliveira (2010), Organizational Research Methods 13(3)',
        url: 'https://doi.org/10.1177/1094428109351241',
      },
      {
        label: 'Doty & Glick (1998), Organizational Research Methods 1(4)',
        url: 'https://doi.org/10.1177/109442819814002',
      },
    ],
    description:
      'Does common method variance inflate a regression estimate, or deflate it? Siemsen, Roth & Oliveira (2010) derive the answer for one method factor shared by every measure. Five calculator cards follow the paper’s worked cases, each with the method loading b = .69 that the paper uses for the average 32% method variance (Doty & Glick 1998). (1) One predictor, true slope .3, equal method variance in X and Z: the observed slope is .524, inflated by .224. (2) The same with only 10% method variance in X (b = 1/3): .48. (The paper’s third case, b_Z = 1/3, gives .36; change the outcome’s loading on the first card to see it.) (3) Two predictors, all latent correlations .3: the true slope .23 is observed as .34, a smaller relative bias because the second predictor partials out some method variance. (4) A quadratic term: the true effect is 2.18 times the observed one (the paper: 2.17). (5) An interaction with C[X, Y] = .3: 2.55 times. Method variance cannot create quadratic or interaction effects, only attenuate them. The calculator needs no data (the survey file only opens the project). Every number is checked against the paper and against the model simulated with 2,000,000 cases (scripts/validation/siemsen2010.R). Opens its cards on the Analyses tab.',
    shows:
      'Inflation and deflation from one method factor: with equal method variance in X and Z the slope .3 is observed as .524, and two predictors partial some of it out (.23 becomes .34). Method variance mostly in the outcome inflates a slope, mostly in the predictor it attenuates it. Quadratic and interaction effects are only ever deflated, by factors of 2.18 and 2.55 at average method variance.',
    data: {
      package: 'stats',
      name: 'Simulated survey with a response style (not used by the calculator)',
      file: 'examples/tests/cmv-survey.csv',
    },
    constructs: [],
    paths: [],
    panel: {
      kind: 'cmvbias',
      model: 'linear',
      entry: 'loading',
      outcome: 0.69,
      predictors: [{ name: 'X', method: 0.69, rz: 0.3 }],
      rxx: 0,
    },
    morePanels: [
      {
        kind: 'cmvbias',
        model: 'linear',
        entry: 'loading',
        outcome: 0.69,
        predictors: [{ name: 'X', method: 0.3333, rz: 0.3 }],
        rxx: 0,
      },
      {
        kind: 'cmvbias',
        model: 'linear',
        entry: 'loading',
        outcome: 0.69,
        predictors: [
          { name: 'X', method: 0.69, rz: 0.3 },
          { name: 'Y', method: 0.69, rz: 0.3 },
        ],
        rxx: 0.3,
      },
      {
        kind: 'cmvbias',
        model: 'quadratic',
        entry: 'loading',
        outcome: 0.69,
        predictors: [{ name: 'X', method: 0.69, rz: 0.3 }],
        rxx: 0,
      },
      {
        kind: 'cmvbias',
        model: 'interaction',
        entry: 'loading',
        outcome: 0.69,
        predictors: [
          { name: 'X', method: 0.69, rz: 0.3 },
          { name: 'Y', method: 0.69, rz: 0.3 },
        ],
        rxx: 0.3,
      },
    ],
    settings: CB('ML'),
  },
  {
    id: 'lindell-whitney-marker',
    package: 'stats',
    title: 'Correlational marker: Lindell & Whitney’s worked example',
    source: 'Lindell & Whitney (2001), Journal of Applied Psychology 86(1), Tables 2 and 3',
    links: [
      {
        label: 'Lindell & Whitney (2001), J Appl Psych 86(1)',
        url: 'https://doi.org/10.1037/0021-9010.86.1.114',
      },
    ],
    description:
      'Lindell & Whitney’s hypothetical study of 87 members: four organizational-climate scales (leader, role, team and job characteristics), marital satisfaction as the marker (theoretically unrelated, placed between the predictors and the criterion) and self-reported participation. Four items a scale are drawn so that the scale correlations and coefficient alphas are exactly those of their Table 2. The marker’s smallest correlation, .08 with participation, is rS. Corrected (Equation 4) the correlations with participation become .12, .07, .37 and .28 (Table 2): team and job characteristics stay significant at .01, leader and role characteristics do not. Disattenuated by the alphas as well (Equation 6) they are .134, .075, .457 and .339; the paper prints .13, .07, .45 and .33, truncated. The sensitivity table replaces rS by upper limits of its confidence interval (Equation 2). At N = 87 these come out as .20, .29 and .35 for α = .25, .05 and .01, not the .19, .22 and .27 of Table 3 (whose partials do follow from its own printed values). The paper also stars r = .19 as significant, which holds at N = 87 only one-tailed. The card’s test is two-tailed. Opens its card on the Analyses tab.',
    shows:
      'What survives the marker correction. With rS = .08 the team and job correlations with participation stay significant (.37 and .28, p < .01), while leader characteristics’ .19 drops to .12. The sensitivity table shows team and job still above zero when rS is raised to the upper end of its 99% interval.',
    data: {
      package: 'stats',
      name: 'Lindell & Whitney (2001), Table 2',
      file: 'examples/tests/lindell-whitney.csv',
    },
    constructs: [
      f('Leader', items('leader', 4)),
      f('Role', items('role', 4)),
      f('Team', items('team', 4)),
      f('Job', items('job', 4)),
      f('Participation', items('particip', 4)),
      f('Marital satisfaction', items('marital', 4)),
    ],
    paths: [],
    panel: {
      kind: 'methodvariance',
      technique: 'marker',
      constructs: [],
      marker: 'Marital satisfaction',
      methodLoadings: 'free',
    },
    settings: CB('ML'),
  },
  {
    id: 'williams-cfa-marker',
    package: 'lavaan',
    title: 'CFA marker technique: Williams, Hartman & Cavazotte’s worked example',
    source:
      'Williams, Hartman & Cavazotte (2010), Organizational Research Methods 13(3), Tables 3–6',
    links: [
      {
        label: 'Williams, Hartman & Cavazotte (2010), Organ Res Methods 13(3)',
        url: 'https://doi.org/10.1177/1094428110366036',
      },
    ],
    description:
      'Williams, Hartman & Cavazotte’s comprehensive CFA marker technique on their study of 148 library employees: leader–member exchange (eight items), role ambiguity and job complexity (six each), with benefit administration (three items) as the marker. The study’s data are not published, so the sample is drawn from the population of their Method-U Model: the standardised loadings of Table 4 and the Method-U correlations .64, .59 and .48. Phase I chooses Method-U over Method-C, finds method variance (Baseline against Method-C) but no bias in the correlations (Method-U against Method-R), as the paper does. Phase II decomposes each construct’s reliability: total .96, .83, .76 and .87, substantive .84, .72 and .62, method .12, .11 and .15 (Table 5). Phase III fixes the method loadings at the upper limits of their 95% and 99% confidence intervals: the correlations become .65, .60, .50 and .66, .61, .51 (Table 6: .65, .59, .50 and .66, .60, .52; the standard errors come from the drawn sample). The χ² of Table 3 and the Baseline correlations need the study’s own data and are not reproduced. Opens its card on the Analyses tab.',
    shows:
      'How much of each construct’s reliability is the marker’s: 12–20% here. Raising the method loadings to the top of their confidence intervals barely moves the construct correlations, so the conclusions do not hinge on sampling error in the method effects.',
    data: {
      package: 'lavaan',
      name: 'Williams, Hartman & Cavazotte (2010), Method-U population',
      file: 'examples/tests/williams-marker.csv',
    },
    constructs: [
      f('LMX', items('lmx', 8)),
      f('Role ambiguity', items('ra', 6)),
      f('Job complexity', items('jc', 6)),
      f('Benefit administration', items('b', 3)),
    ],
    paths: [],
    panel: {
      kind: 'methodvariance',
      technique: 'cfamarker',
      constructs: [],
      marker: 'Benefit administration',
      methodLoadings: 'free',
    },
    settings: CB('ML'),
  },
  {
    id: 'williams-anderson-measured',
    package: 'lavaan',
    title: 'Measured method factors: Williams & Anderson’s positive and negative emotionality',
    source: 'Williams & Anderson (1994), Journal of Applied Psychology 79(3), Tables 1–3',
    links: [
      {
        label: 'Williams & Anderson (1994), J Appl Psychol 79(3)',
        url: 'https://doi.org/10.1037/0021-9010.79.3.323',
      },
    ],
    description:
      'Williams & Anderson’s study of 232 employees: leader-contingent reward behavior and job complexity predict job satisfaction, and all three organizational commitment, a saturated structural model; positive and negative emotionality (two indicators each) are measured method factors, correlated with each other, uncorrelated with the substantive constructs and loading on all twelve of their indicators. The sample has exactly the means, standard deviations and correlations of Table 1. The card runs the paper’s sequence: method effects present (Model 1 against Model 2, Δχ² 60.7 on 24 df; the paper 61.11), positive emotionality’s loadings equal within constructs (7.1 on 8, the paper 7.99) and across them (0.66 on 3, the paper 0.78), negative emotionality’s not equal within constructs (21.1 on 8, the paper 20.7), and no impact on the substantive estimates (Restricted against Model 5, 1.73 on 8, the paper 1.71). lavaan’s χ² uses N, LISREL’s N − 1: times 231/232 the models give 95.98, 156.46, 103.06, 124.05, 103.72 and 105.44 for the paper’s 95.59, 156.70, 103.58, 124.28, 104.36 and 106.07, gaps that two-decimal correlations explain (perturbing them by ±.005 moves each χ² by about ±7). Not reproduced: Model 7, the relative null with method effects, whose minimum χ² is 229.8 (the paper’s 283.44 is a local minimum, which random start values also reach), so its test of the substantive relations is 126 rather than 179.08; and Model 8’s df, 103 with the covariance of the two method factors free, which gives the paper’s χ² (422.05; it prints 104 df). Opens its card on the Analyses tab.',
    shows:
      'Negative emotionality affects the indicators of each construct differently, positive emotionality all of them alike; together they add significant method variance, but holding the paths at their values without method effects costs almost nothing, so the substantive conclusions stand.',
    data: {
      package: 'lavaan',
      name: 'Williams & Anderson (1994), Table 1',
      file: 'examples/tests/williams-anderson-1994.csv',
    },
    constructs: [
      f('Satisfaction', items('sat', 3)),
      f('Commitment', items('com', 3)),
      f('Contingent reward', items('lcr', 3)),
      f('Job complexity', items('jc', 3)),
      f('Positive emotionality', items('posemo', 2)),
      f('Negative emotionality', items('negemo', 2)),
    ],
    paths: [
      ...fan(['Contingent reward', 'Job complexity'], ['Satisfaction', 'Commitment']),
      ...fan(['Satisfaction'], ['Commitment']),
    ],
    panel: {
      kind: 'methodvariance',
      technique: 'measured',
      constructs: [],
      marker: '',
      methodLoadings: 'free',
      methods: ['Positive emotionality', 'Negative emotionality'],
    },
    settings: CB('ML'),
  },
];
