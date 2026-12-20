// Tabachnick & Fidell, Using Multivariate Statistics (Pearson). The book's data files are not shipped: they are
// Pearson's, with no licence for redistribution. Opening an example downloads the archive of the SPSS files (pinned by
// size and SHA-256, through the PLS Studio server) and reads the chapter's file with R (haven), as the OSF files are
// read (examples/remote, TABACHNICK_* in source.ts). The tests compare each with the output the book prints
// (tabachnick.webr.test.ts).

import { CB } from './define';
import type { PackageExample } from './packages';
import {
  TABACHNICK_CANON,
  TABACHNICK_DISCRIM,
  TABACHNICK_FACTOR,
  TABACHNICK_MFA,
  TABACHNICK_MLM,
  TABACHNICK_REGRESS,
  TABACHNICK_WISC,
  TABACHNICK_ZIP,
} from './remote/source';

export const TABACHNICK_TAG = 'Tabachnick & Fidell';
const BOOK = 'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed.';
const links = (chapter: string) => [
  {
    label: `${BOOK}, ${chapter}`,
    url: 'https://www.pearson.com/en-gb/subject-catalog/p/using-multivariate-statistics-pearson-new-international-edition/P200000005532/9781292034546',
  },
  {
    label: 'The book’s SPSS data files (copy linked by the user)',
    url: TABACHNICK_ZIP.page,
  },
];

export const TABACHNICK_EXAMPLES: PackageExample[] = [
  {
    id: 'tabachnick-ch5-commonality',
    package: 'stats',
    title: 'Reading comprehension: commonality analysis of R² (Tabachnick & Fidell ch. 5)',
    source: `${BOOK}, section 5.6.1.3, Tables 5.1, 5.10 and 5.11`,
    links: links('chapter 5'),
    description:
      'The book’s small hypothetical example (Table 5.1, six students): reading comprehension (COMPR) predicted from motivation (MOTIV), qualifications (QUAL) and grade (GRADE). The regression card with commonality analysis splits R² = .702 into the part each predictor explains alone and the parts sets of them explain together, from the R² of every subset of the predictors. The six cases are printed in the book. Opens its card on the Analyses tab.',
    shows:
      'Unique parts: MOTIV .084, QUAL .031, GRADE .061 (with R²; Table 5.11 subtracts R values instead and prints .052, .019, .038). Most of R² is shared: QUAL and GRADE together .266, all three .216, so with six cases no predictor stands out on its own.',
    data: {
      package: 'stats',
      name: 'Tabachnick & Fidell, Table 5.1 (six cases, printed in the book)',
      file: 'examples/tabachnick/small-regression.csv',
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'COMPR',
      predictors: ['MOTIV', 'QUAL', 'GRADE'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      commonality: true,
    },
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch5-regression',
    package: 'stats',
    title:
      'Visits to health professionals: sequential multiple regression (Tabachnick & Fidell ch. 5)',
    source: `${BOOK}, sections 5.7.2 and 5.7.3, Tables 5.17 and 5.20 (SPSS REGRESSION)`,
    links: links('chapter 5'),
    description:
      'The number of visits to health professionals of 465 women predicted from physical health symptoms, mental health symptoms and stress from life changes. As the book, visits and physical symptoms are log-transformed and stress square-rooted (computed columns), and the woman with missing values is left out. The predictors are entered in three blocks, physical symptoms first, then stress, then mental health symptoms (Table 5.20); the full model is the standard regression of Table 5.17. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens. Opens its card on the Analyses tab.',
    shows:
      'R² .377 (F(3, 461) = 92.90): physical symptoms explain .343, stress adds .033 (F change 24.77), mental health symptoms nothing (.000, p = .669). In the full model physical symptoms (B 1.040, β .516) and stress (B .016, β .188) are significant; their squared part correlations, .439² and .172², are the variance each explains uniquely.',
    data: {
      package: 'stats',
      name: 'Tabachnick & Fidell, chapter 5 (regress.sav)',
      remote: TABACHNICK_REGRESS,
    },
    computed: [
      { name: 'ltimedrs', expr: 'log10(timedrs + 1)' },
      { name: 'lphyheal', expr: 'log10(phyheal)' },
      { name: 'sstress', expr: 'sqrt(stress)' },
    ],
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'regression',
      family: 'gaussian',
      link: 'identity',
      outcome: 'ltimedrs',
      predictors: ['lphyheal'],
      categorical: [],
      interactions: [],
      trials: '',
      weights: '',
      se: 'model',
      cluster: '',
      blocks: [['sstress'], ['menheal']],
    },
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch14-wisc',
    package: 'lavaan',
    title:
      'WISC subtests of learning-disabled children: two-factor CFA (Tabachnick & Fidell ch. 14)',
    source: `${BOOK}, section 14.6.1, Tables 14.12 to 14.15 (LISREL)`,
    links: links('chapter 14'),
    description:
      '175 children referred for learning disabilities took the 11 subtests of the Wechsler Intelligence Scale for Children (WISC): verbal (information, comprehension, arithmetic, similarities, vocabulary, digit span) and performance (picture completion, picture arrangement, block design, object assembly, coding). Two correlated factors with their variances fixed at 1 and every loading free, by maximum likelihood with LISREL’s Wishart likelihood (N − 1 in the fit function), and LISREL 8’s second χ², the normal-theory weighted least squares C2, from which it computes RMSEA, NCP, AIC and ECVI. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens.',
    shows:
      'Table 14.13: the minimum fit χ² = 70.236 on 43 df, the independence model’s χ² = 516.237 on 55 df, RMR .468; C2 = 71.045 with RMSEA .0612 (90% CI .0342 to .0859, p-close .221), NCP 28.045 (8.745 to 55.235), AIC 117.045, CAIC 212.835, ECVI .673 (.562 to .829); Table 14.15: every loading with its standard error (information 2.212, SE .201; coding 0.208, SE .256, the one loading that is not significant).',
    data: {
      package: 'lavaan',
      name: 'Tabachnick & Fidell, chapter 14 (wiscsem.sav)',
      remote: TABACHNICK_WISC,
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    syntax: [
      'VERBAL =~ NA*INFO + COMP + ARITH + SIMIL + VOCAB + DIGIT',
      'PERFORM =~ NA*PICTCOMP + PARANG + BLOCK + OBJECT + CODING',
      'VERBAL ~~ 1*VERBAL',
      'PERFORM ~~ 1*PERFORM',
    ].join('\n'),
    likelihood: 'wishart',
    lisrelC2: true,
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch9-discrim',
    package: 'stats',
    title:
      'Work status from attitudes: discriminant analysis with quadratic classification (Tabachnick & Fidell ch. 9)',
    source: `${BOOK}, section 9.7, Tables 9.6 and 9.8 (SAS DISCRIM)`,
    links: links('chapter 9'),
    description:
      '465 women in three groups of work status (working, happy housewife, unhappy housewife) answered four attitude scales: locus of control, attitude to current marital status, to the role of women and to housework. As the book, the two multivariate outliers (cases 346 and 407) are left out, leaving 456 women with complete data. The discriminant analysis enters all four attitudes; the groups’ covariance matrices differ (Box’s test), so the cases are classified by the quadratic rule with priors proportional to the group sizes, and again leaving each case out. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens. Opens its card on the Analyses tab.',
    shows:
      'Two discriminant functions, canonical correlations .267 and .184 (Wilks’ λ .897, F(8, 900) = 6.27; the second alone F(3, 451) = 5.29). The first separates the happy housewives from the others, mainly by attitudes to marital status, housework and the role of women. Box’s χ² = 50.75 on 20 df, so the quadratic rule. Left out one at a time, 52.6% of the women are classified correctly.',
    data: {
      package: 'stats',
      name: 'Tabachnick & Fidell, chapter 9 (discrim.sav)',
      remote: TABACHNICK_DISCRIM,
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'discrim',
      group: 'WORKSTAT',
      predictors: ['CONTROL', 'ATTMAR', 'ATTROLE', 'ATTHOUSE'],
      priors: 'proportional',
      rule: 'quadratic',
      crossValidate: true,
    },
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch12-cancorr',
    package: 'stats',
    title: 'Attitudes and health: canonical correlation (Tabachnick & Fidell ch. 12)',
    source: `${BOOK}, section 12.6, Tables 12.10 to 12.13 (SAS CANCORR)`,
    links: links('chapter 12'),
    description:
      'Two sets of variables measured on 465 women: four attitudes (self-esteem, locus of control, attitude to current marital status, attitude to the role of women) and five health measures (visits to health professionals, attitude to medication, physical and mental health symptoms, drug use). As the book, attitude to marital status, visits, physical symptoms and drug use are log-transformed (log10, adding 1 where a count can be 0), and the women with a missing value are left out, leaving 459. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens. Opens its card on the Analyses tab.',
    shows:
      'Four pairs of canonical variates; the first two are significant (r = .379 and .268; Rao’s F(20, 1493.4) = 5.58 for all four, F(12, 1193.5) = 3.20 from the second on), the last two are not. The first pair links locus of control, marital attitude and self-esteem with mental health symptoms; the second links attitudes to the role of women with less drug use and more favourable attitudes to medication. Redundancies are small: the health variates explain 7% of the attitudes’ variance.',
    data: {
      package: 'stats',
      name: 'Tabachnick & Fidell, chapter 12 (canon.sav)',
      remote: TABACHNICK_CANON,
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'cancorr',
      set1: ['esteem', 'control', 'lattmar', 'attrole'],
      set2: ['ltimedrs', 'attdrug', 'lphyheal', 'menheal', 'ldruguse'],
    },
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch16-loglinear',
    package: 'stats',
    title:
      'Therapists’ attraction to clients: multiway frequency analysis (Tabachnick & Fidell ch. 16)',
    source: `${BOOK}, section 16.6, Tables 16.14, 16.17 and 16.18 (SPSS HILOGLINEAR and LOGLINEAR)`,
    links: links('chapter 16'),
    description:
      '434 therapists who had felt attracted to a client answered five yes/no questions: was the client aware of it, was it beneficial to the therapy, harmful to it, did they seek consultation, and did it cause them discomfort. The card screens the 2 × 2 × 2 × 2 × 2 table (tests of the k-way effects and every partial association) and fits the model the book selects: the eight two-way associations that matter, with every one-way effect. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens. Opens its card on the Analyses tab.',
    shows:
      'The two-way and lower effects are needed (χ² 253.5 on 26 df for two-way and higher), the three-way and higher are not (24.1 on 16 df). The selected model of eight two-way associations fits (likelihood-ratio χ² 24.55 on 18 df, p = .14). Its largest associations: awareness with benefit (λ .43), harm with discomfort (.30) and discomfort with consultation (.26).',
    data: {
      package: 'stats',
      name: 'Tabachnick & Fidell, chapter 16 (mfa.sav)',
      remote: TABACHNICK_MFA,
    },
    // (the value labels of the book's SPSS file)
    labels: {
      aware: ['PROB_NOT', 'YES'],
      benefit: ['NEVER', 'YES'],
      harm: ['NEVER', 'YES'],
      consult: ['NEVER', 'YES'],
      discomf: ['NEVER', 'YES'],
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'loglinear',
      factors: ['aware', 'benefit', 'harm', 'consult', 'discomf'],
      count: '',
      model: [
        ['aware', 'benefit'],
        ['aware', 'consult'],
        ['aware', 'harm'],
        ['benefit', 'consult'],
        ['benefit', 'harm'],
        ['consult', 'discomf'],
        ['harm', 'consult'],
        ['harm', 'discomf'],
      ],
      coding: 'effect',
      delta: 0.5,
    },
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch15-multilevel',
    package: 'lme4',
    title:
      'Annoyance by aircraft noise: a three-level intercept-only model (Tabachnick & Fidell ch. 15)',
    source: `${BOOK}, section 15.7, Table 15.25 (SPSS MIXED)`,
    links: links('chapter 15'),
    description:
      'For about 15 nights each, 50 people living in 24 houses near an airport rated how much the aircraft noise annoyed them (0 to 5): nights nested in people, people in houses. The intercept-only model splits the variance of the ratings into the three levels, the first step of the book’s multilevel analysis. Fitted by maximum likelihood with Wald tests of the variances, as SPSS MIXED prints them. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens. Opens its card on the Analyses tab.',
    shows:
      'Of the variance in annoyance, 1.12 lies between nights of the same person, 0.29 between people of the same house and 0.41 between houses: every level matters (Wald z 18.7, 2.7 and 2.3). −2 log-likelihood 2307.764, as the book’s baseline for the models with predictors.',
    data: {
      package: 'lme4',
      name: 'Tabachnick & Fidell, chapter 15 (mlm.sav)',
      remote: TABACHNICK_MLM,
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'lmm',
      outcome: 'ANNOY',
      predictors: [],
      cluster: 'SUBNO',
      slopes: [],
      levels: [{ cluster: 'HOUSE', slopes: [] }],
      center: 'none',
      estimation: 'ML',
      varianceTests: true,
    },
    settings: CB('ML'),
  },
  {
    id: 'tabachnick-ch13-factor',
    package: 'psych',
    title: 'Bem Sex Role Inventory: principal factors with varimax (Tabachnick & Fidell ch. 13)',
    source: `${BOOK}, section 13.7, Tables 13.11, 13.12, 13.15 and 13.16 (SAS FACTOR)`,
    links: links('chapter 13'),
    description:
      '340 women rated themselves on the 44 adjectives of the Bem Sex Role Inventory. Principal factor extraction of five factors, iterated from the squared multiple correlations as SAS and SPSS iterate it, with varimax rotation, as in the book. The 11 multivariate outliers the book deletes are left out. The data are not distributed with the app: they are downloaded from the book’s SPSS files when the example opens. Opens its card on the Analyses tab.',
    shows:
      'Five factors carry 16.67 of the 44 variances (communalities). After varimax the largest is empathy (compassionate .82, understanding .73, sympathetic .65), with 4.93 of the variance; the second gathers the leadership and dominance items (3.99).',
    data: {
      package: 'psych',
      name: 'Tabachnick & Fidell, chapter 13 (factorlev.sav)',
      remote: TABACHNICK_FACTOR,
    },
    tags: [TABACHNICK_TAG],
    constructs: [],
    paths: [],
    panel: {
      kind: 'efa',
      vars: [
        'helpful',
        'reliant',
        'defbel',
        'yielding',
        'cheerful',
        'indpt',
        'athlet',
        'shy',
        'assert',
        'strpers',
        'forceful',
        'affect',
        'flatter',
        'loyal',
        'analyt',
        'feminine',
        'sympathy',
        'moody',
        'sensitiv',
        'undstand',
        'compass',
        'leaderab',
        'soothe',
        'risk',
        'decide',
        'selfsuff',
        'conscien',
        'dominant',
        'masculin',
        'stand',
        'happy',
        'softspok',
        'warm',
        'truthful',
        'tender',
        'gullible',
        'leadact',
        'childlik',
        'individ',
        'foullang',
        'lovchil',
        'compete',
        'ambitiou',
        'gentle',
      ],
      method: 'pa',
      criterion: 'fixed',
      nfactors: 5,
      rotation: 'varimax',
      missing: 'listwise',
      parallel: 0,
      convention: 'SAS',
    },
    settings: CB('ML'),
  },
];
