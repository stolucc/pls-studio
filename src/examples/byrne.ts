// Byrne (2012), Structural Equation Modeling with Mplus: Basic Concepts, Applications, and Programming (Routledge).
// The book's data files are in the publisher's companion archive, which states no licence for redistribution, so
// they are not shipped: opening an example downloads the archive (pinned by size and SHA-256, through the PLS Studio
// server: the host sends no CORS header) and reads the chapter's file with the book's own DATA and VARIABLE commands
// (examples/remote, BYRNE_* in source.ts), as the Mplus User's Guide examples are read. With Mplus's defaults: the
// mean structure and, for ML, standard errors from the observed information. The tests compare each with the Mplus
// output the book prints (byrne.webr.test.ts).

import { CB, f } from './define';
import type { PackageExample } from './packages';
import {
  BYRNE_ALLSEC,
  BYRNE_ASC7,
  BYRNE_BDI,
  BYRNE_ELEMM1,
  BYRNE_HKCANCER,
  BYRNE_MBI_GROUPS,
  BYRNE_SDQ_GROUPS,
  BYRNE_ELEMIND_GROUPS,
  BYRNE_IND7MT,
  BYRNE_FVSCALE,
} from './remote/source';

export const BYRNE_TAG = 'Byrne (2012)';
const BOOK = 'Byrne (2012), Structural Equation Modeling with Mplus';
const links = (chapter: string) => [
  {
    label: `${BOOK}, ${chapter}`,
    url: 'https://doi.org/10.4324/9780203807644',
  },
  {
    label: 'The book’s data files (Routledge, Support Material)',
    url: 'https://www.routledge.com/Structural-Equation-Modeling-with-Mplus-Basic-Concepts-Applications-and-Programming/Byrne/p/book/9781848728394',
  },
];
const sdq = (...n: string[]) => n.map((k) => `SDQ2N${k}`);
const item = (...n: number[]) => n.map((k) => `ITEM${k}`);

export const BYRNE_EXAMPLES: PackageExample[] = [
  {
    id: 'byrne-ch3-asc',
    package: 'lavaan',
    title: 'Academic self-concept of grade 7 students: four-factor CFA (Byrne ch. 3)',
    source: `${BOOK}, chapter 3, Tables 3.5 and 3.6`,
    links: links('chapter 3'),
    description:
      '265 grade 7 students answered 16 items of the Self Description Questionnaire II (SDQ-II): four items each for general (F1), academic (F2), English (F3) and mathematics (F4) self-concept. Four correlated factors, the first loading of each fixed at 1, by maximum likelihood with Mplus’s defaults: intercepts estimated and standard errors from the observed information. The data are not distributed with the app (the publisher states no licence): they are downloaded from Routledge’s companion archive when the example opens and read with the book’s FORMAT statement.',
    shows:
      'Tables 3.5 and 3.6 to every printed digit: χ² = 159.112 on 98 df, CFI .961, TLI .953, RMSEA .049 (90% CI .034 to .062), SRMR .045, log-likelihood −6562.678, AIC 13233.356, BIC 13426.661; every loading and factor covariance with its standard error (the F1 loading of SDQ2N13 is 1.083, SE 0.156). The model fits well.',
    data: { package: 'lavaan', name: 'Byrne (2012), chapter 3 (asc7indm.dat)', remote: BYRNE_ASC7 },
    tags: [BYRNE_TAG],
    constructs: [
      f('F1', sdq('01', '13', '25', '37')),
      f('F2', sdq('04', '16', '28', '40')),
      f('F3', sdq('10', '22', '34', '46')),
      f('F4', sdq('07', '19', '31', '43')),
    ],
    paths: [],
    constant: true,
    information: 'observed',
    settings: CB('ML'),
  },
  {
    id: 'byrne-ch4-mbi',
    package: 'lavaan',
    title: 'Burnout of male elementary teachers: three-factor CFA, robust ML (Byrne ch. 4)',
    source: `${BOOK}, chapter 4, Figure 4.3`,
    links: links('chapter 4'),
    description:
      '372 male elementary school teachers (the calibration group) answered the 22 items of the Maslach Burnout Inventory: emotional exhaustion (F1, nine items), depersonalisation (F2, five) and personal accomplishment (F3, eight). Three correlated factors, by maximum likelihood with the Satorra–Bentler scaled χ² (Mplus’s MLM), its scaling as Mplus computes it, and intercepts estimated (Mplus’s default; SRMR then counts the means too, as Mplus’s does). The data are not distributed with the app (the publisher states no licence): they are downloaded from Routledge’s companion archive when the example opens and read with the book’s FORMAT statement.',
    shows:
      'Figure 4.3: the scaled χ² = 588.869 on 206 df with scaling correction factor 1.181, CFI .858, TLI .841, RMSEA .071, SRMR .070 (ML: χ² = 695.719, CFI .848, TLI .830, RMSEA .080). The initial model fits poorly, as Byrne concludes before modifying it.',
    data: { package: 'lavaan', name: 'Byrne (2012), chapter 4 (elemm1.dat)', remote: BYRNE_ELEMM1 },
    tags: [BYRNE_TAG],
    constructs: [
      f('F1', item(1, 2, 3, 6, 8, 13, 14, 16, 20)),
      f('F2', item(5, 10, 11, 15, 22)),
      f('F3', item(4, 7, 9, 12, 17, 18, 19, 21)),
    ],
    paths: [],
    constant: true,
    mimic: 'Mplus',
    settings: CB('MLM'),
  },
  {
    id: 'byrne-ch5-bdi',
    package: 'lavaan',
    title:
      'Depression in Hong Kong adolescents: second-order CFA of ordinal items, WLSMV (Byrne ch. 5)',
    source: `${BOOK}, chapter 5, Tables 5.3 and 5.4`,
    links: links('chapter 5'),
    description:
      '486 Hong Kong adolescents answered the 20 items of the Chinese Beck Depression Inventory II, each scored 0 to 3 and treated as ordered categorical. Three first-order factors (negative attitude, F1; performance difficulty, F2; somatic elements, F3) and a general depression factor F4 above them, with variance 1; one loading of each first-order factor fixed at 1, as Byrne’s Mplus input does, and the residual variances of F1 and F3 held equal. Estimated by WLSMV with the test statistic Byrne’s Mplus printed: the mean- and variance-adjusted χ² with estimated degrees of freedom of Mplus 5 and earlier, and Mplus’s standard errors. The data are not distributed with the app (the publisher states no licence): they are downloaded from Routledge’s companion archive when the example opens.',
    shows:
      'Table 5.3: χ² = 200.504 on 82 estimated df, CFI .958, TLI .987, RMSEA .055; Table 5.4: the loadings with their standard errors (CBDI2_1 1.173, SE .063; CBDI2_4 0.884, SE .042). With Mplus 6’s scaled and shifted statistic (the default) the same model gives χ² = 337.457 on its 168 df.',
    data: { package: 'lavaan', name: 'Byrne (2012), chapter 5 (bdihk2c2.dat)', remote: BYRNE_BDI },
    tags: [BYRNE_TAG],
    constructs: [],
    paths: [],
    syntax: [
      'F1 =~ NA*CBDI2_1 + CBDI2_2 + 1*CBDI2_3 + CBDI2_5 + CBDI2_6 + CBDI2_7 + CBDI2_8 + CBDI2_9 + CBDI2_10 + CBDI2_14',
      'F2 =~ NA*CBDI2_4 + CBDI2_11 + 1*CBDI2_12 + CBDI2_13 + CBDI2_17 + CBDI2_19',
      'F3 =~ NA*CBDI2_15 + 1*CBDI2_16 + CBDI2_18 + CBDI2_20',
      'F4 =~ NA*F1 + F2 + F3',
      'F4 ~~ 1*F4',
      'F1 ~~ e*F1',
      'F3 ~~ e*F3',
    ].join('\n'),
    ordered: Array.from({ length: 20 }, (_, i) => `CBDI2_${i + 1}`),
    mimic: 'Mplus',
    wlsmvTest: 'meanVariance',
    settings: CB('WLSMV'),
  },
  {
    id: 'byrne-ch6-burnout',
    package: 'lavaan',
    title: 'Causes of burnout in secondary teachers: full SEM, robust ML (Byrne ch. 6)',
    source: `${BOOK}, chapter 6, Tables 6.2 and 6.3`,
    links: links('chapter 6'),
    expectedMessages: [
      {
        pattern: 'some estimated lv variances are negative',
        level: 'warning',
        why: 'Byrne’s hypothesised model has a negative residual variance for emotional exhaustion (F10); Mplus warns of the same non-positive-definite Ψ, and her post hoc model removes it (chapter 6, p. 163).',
      },
    ],
    description:
      '1,430 secondary school teachers: 32 indicators of 12 constructs, role ambiguity (F1), role conflict (F2), work overload (F3), classroom climate (F4), decision making (F5), superior support (F6), peer support (F7), self-esteem (F8), external locus of control (F9), emotional exhaustion (F10), depersonalisation (F11) and personal accomplishment (F12); DEC2 loads on F1, F5 and F6. Byrne’s hypothesised causal structure, by maximum likelihood with the Satorra–Bentler scaled χ² as Mplus computes it, intercepts estimated. The data are downloaded from Routledge’s companion archive when the example opens (the publisher states no licence for redistribution).',
    shows:
      'Table 6.2: the scaled χ² = 1554.942 on 427 df, scaling correction factor 1.117, CFI .945, TLI .936, RMSEA .043, SRMR .051. Table 6.3’s modification indices as Mplus prints them under MLM (the ML index divided by 1.117): F4 ON F11 is 81.295, the largest, with expected change −0.141.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 6 (allsecondary.dat)',
      remote: BYRNE_ALLSEC,
    },
    tags: [BYRNE_TAG],
    constructs: [
      f('F1', ['ROLEA1', 'ROLEA2', 'DEC2']),
      f('F2', ['ROLEC1', 'ROLEC2']),
      f('F3', ['WORK1', 'WORK2']),
      f('F4', ['CCLIM1', 'CCLIM2', 'CCLIM3', 'CCLIM4']),
      f('F5', ['DEC1', 'DEC2']),
      f('F6', ['SSUP1', 'SSUP2', 'DEC2']),
      f('F7', ['PSUP1', 'PSUP2']),
      f('F8', ['SELF1', 'SELF2', 'SELF3']),
      f('F9', ['ELC1', 'ELC2', 'ELC3', 'ELC4', 'ELC5']),
      f('F10', ['EE1', 'EE2', 'EE3']),
      f('F11', ['DP1', 'DP2']),
      f('F12', ['PA1', 'PA2', 'PA3']),
    ],
    paths: [
      ['F5', 'F8'],
      ['F6', 'F8'],
      ['F7', 'F8'],
      ['F5', 'F9'],
      ['F2', 'F10'],
      ['F3', 'F10'],
      ['F4', 'F10'],
      ['F2', 'F11'],
      ['F10', 'F11'],
      ['F1', 'F12'],
      ['F8', 'F12'],
      ['F9', 'F12'],
      ['F10', 'F12'],
      ['F11', 'F12'],
    ],
    constant: true,
    mimic: 'Mplus',
    settings: CB('MLM'),
  },
  {
    id: 'byrne-ch11-growth',
    package: 'lavaan',
    title:
      'Mood and social adjustment after breast cancer surgery: parallel growth curves, MLR with missing data (Byrne ch. 11)',
    source: `${BOOK}, chapter 11, Figure 11.8 and Table 11.7`,
    links: links('chapter 11'),
    expectedMessages: [
      {
        pattern: 'some cases are empty and will be ignored',
        level: 'warning',
        why: '19 of the 405 women have no scores on any occasion; like Mplus, the analysis leaves out cases missing on every variable.',
      },
    ],
    description:
      '405 Hong Kong women after breast cancer surgery, assessed 1, 4 and 8 months later on mood (MOOD2–MOOD4) and social adjustment (SOCADJ2–SOCADJ4); 19 have no scores and some miss an occasion. Two linear growth processes with time scores 0, 1 and 2.33 (the months scaled to the first interval), intercept I and slope S of each; the residuals of MOOD3 and SOCADJ3 covary, and the four growth-factor covariances Byrne found non-significant are held at 0 (her final model). Robust ML (Mplus’s MLR, the Yuan–Bentler χ²) with full-information ML for the missing scores, and the fit as Mplus prints it: the RMSEA interval from the scaled χ² and Mplus’s SRMR. The data are downloaded from Routledge’s companion archive when the example opens (the publisher states no licence for redistribution).',
    shows:
      'Table 11.7: the scaled χ² = 13.530 on 10 df (p .1955), scaling correction factor 1.247, CFI .993, TLI .990, RMSEA .030 with 90% interval .000 to .067 and probability of close fit .778, SRMR .040. lavaan’s own robust interval for the same fit is .000 to .063: tick “Fit as Mplus” off to see it.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 11 (hkcancer_red2.dat)',
      remote: BYRNE_HKCANCER,
    },
    tags: [BYRNE_TAG],
    constructs: [],
    paths: [],
    syntax: [
      'I1 =~ 1*MOOD2 + 1*MOOD3 + 1*MOOD4',
      'S1 =~ 0*MOOD2 + 1*MOOD3 + 2.33*MOOD4',
      'I2 =~ 1*SOCADJ2 + 1*SOCADJ3 + 1*SOCADJ4',
      'S2 =~ 0*SOCADJ2 + 1*SOCADJ3 + 2.33*SOCADJ4',
      'I1 ~~ 0*S1',
      'I2 ~~ 0*S1',
      'I1 ~~ 0*S2',
      'S1 ~~ 0*S2',
      'I1 ~~ I2',
      'I2 ~~ S2',
      'MOOD3 ~~ SOCADJ3',
      'I1 ~ 1',
      'S1 ~ 1',
      'I2 ~ 1',
      'S2 ~ 1',
      'MOOD2 ~ 0*1',
      'MOOD3 ~ 0*1',
      'MOOD4 ~ 0*1',
      'SOCADJ2 ~ 0*1',
      'SOCADJ3 ~ 0*1',
      'SOCADJ4 ~ 0*1',
    ].join('\n'),
    mimic: 'Mplus',
    settings: { ...CB('MLR'), missing: 'fiml' },
  },
  {
    id: 'byrne-ch7-mbi-groups',
    package: 'lavaan',
    title:
      'Burnout of elementary and secondary teachers: invariance across two groups, robust ML (Byrne ch. 7)',
    source: `${BOOK}, chapter 7, Figure 7.2 and Table 7.8`,
    links: links('chapter 7'),
    description:
      'The Maslach Burnout Inventory in 580 elementary (school 1) and 692 secondary teachers (school 2): the configural model of Byrne’s Figure 7.2. Both groups share the three factors, item 12’s cross-loading on F1 and three residual covariances (items 6 and 16, 1 and 2, 10 and 11); the elementary teachers add the residual covariance of items 7 and 4, the secondary teachers item 11’s loading on F1 and the residual covariance of items 9 and 19: values per group, c(NA, 0) and c(0, NA). Maximum likelihood with the Satorra–Bentler scaled χ² as Mplus computes it, intercepts free in each group. Raise the invariance level under Groups to test equal loadings (Byrne’s InvModel.2 to 4). The data are downloaded from Routledge’s companion archive when the example opens.',
    shows:
      'Table 7.8: the configural model gives the scaled χ² = 958.341 on 401 df, scaling correction 1.242, CFI .939, RMSEA .047, SRMR .051 (ML χ² 1189.811, the sum of the two groups’ baseline models). Equal loadings cost χ² 1015.228 on 421 df; freeing items 11 and 15 on F2 brings it to 981.189 on 419.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 7 (mbielm1.dat, mbisec1.dat)',
      remote: BYRNE_MBI_GROUPS,
    },
    tags: [BYRNE_TAG],
    constructs: [],
    paths: [],
    syntax: [
      'F1 =~ ITEM1 + ITEM2 + ITEM3 + ITEM6 + ITEM8 + ITEM13 + ITEM14 + ITEM16 + ITEM20 + ITEM12 + c(0, NA)*ITEM11',
      'F2 =~ ITEM5 + ITEM10 + ITEM11 + ITEM15 + ITEM22',
      'F3 =~ ITEM4 + ITEM7 + ITEM9 + ITEM12 + ITEM17 + ITEM18 + ITEM19 + ITEM21',
      'ITEM6 ~~ ITEM16',
      'ITEM1 ~~ ITEM2',
      'ITEM10 ~~ ITEM11',
      'ITEM7 ~~ c(NA, 0)*ITEM4',
      'ITEM9 ~~ c(0, NA)*ITEM19',
    ].join('\n'),
    multigroup: { column: 'school', invariance: 'configural', free: [] },
    constant: true,
    mimic: 'Mplus',
    settings: CB('MLM'),
  },
  {
    id: 'byrne-ch8-sdq-means',
    package: 'lavaan',
    title:
      'Self-concept of Australian and Nigerian adolescents: latent mean differences with partial invariance, MLR with missing data (Byrne ch. 8)',
    source: `${BOOK}, chapter 8, Figure 8.8 and Table 8.5`,
    links: links('chapter 8'),
    description:
      'Four nonacademic self-concept factors of the SDQ-I (F1 physical appearance, F2 physical ability, F3 peer relations, F4 parent relations) in 497 Australian (country 1) and 463 Nigerian adolescents (country 2), eight items each, with two cross-loadings (item 32 on F1, item 38 on F3). Each factor is scaled by its variance: 1 in the Australian group, the reference group, whose factor means are 0; the Nigerian variances and means are estimated. Byrne’s final model of partial invariance: seven loadings and nine intercepts differ between the groups, c(NA, NA), every other loading and intercept is held equal (scalar invariance), the residual covariance of items 26 and 19 is equal in both groups (label r) and items 40 and 24 covary in the Australian group only. Robust ML (Mplus’s MLR) with full-information ML for the Nigerian group’s missing answers. The data are downloaded from Routledge’s companion archive when the example opens (the publisher states no licence for redistribution).',
    shows:
      'p. 253 and Table 8.5: the scaled χ² = 1699.564 on 952 df, CFI .915, RMSEA .040, SRMR .057. The Nigerian factor means, against the Australian 0: F1 0.970 (SE .062), F2 −0.097 (.072, z −1.350), F3 0.383 (.070), F4 −0.167 (.066). Freeing all 27 of Byrne’s non-invariant intercepts leaves the means of F1 and F3 without an anchor (every one of their intercepts free): the model check says so.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 8 (austr32.dat, niger32.dat)',
      remote: BYRNE_SDQ_GROUPS,
    },
    tags: [BYRNE_TAG],
    constructs: [],
    paths: [],
    syntax: [
      'F1 =~ NA*SDQ1 + SDQ8 + SDQ15 + c(NA, NA)*SDQ22 + c(NA, NA)*SDQ38 + SDQ46 + SDQ54 + SDQ62 + SDQ32',
      'F2 =~ NA*SDQ3 + SDQ10 + c(NA, NA)*SDQ24 + SDQ32 + c(NA, NA)*SDQ40 + SDQ48 + SDQ56 + SDQ64',
      'F3 =~ NA*SDQ7 + SDQ14 + SDQ28 + SDQ36 + SDQ44 + c(NA, NA)*SDQ52 + SDQ60 + SDQ69 + SDQ38',
      'F4 =~ NA*SDQ5 + c(NA, NA)*SDQ19 + c(NA, NA)*SDQ26 + SDQ34 + SDQ42 + SDQ50 + SDQ58 + SDQ66',
      'SDQ26 ~~ r*SDQ19',
      'SDQ40 ~~ c(NA, 0)*SDQ24',
      'F1 ~~ c(1, NA)*F1',
      'F2 ~~ c(1, NA)*F2',
      'F3 ~~ c(1, NA)*F3',
      'F4 ~~ c(1, NA)*F4',
      'F1 ~ c(0, NA)*1',
      'F2 ~ c(0, NA)*1',
      'F3 ~ c(0, NA)*1',
      'F4 ~ c(0, NA)*1',
      ...['SDQ7', 'SDQ10', 'SDQ24', 'SDQ36', 'SDQ64', 'SDQ28', 'SDQ38', 'SDQ40', 'SDQ46'].map(
        (i) => `${i} ~ c(NA, NA)*1`,
      ),
    ].join('\n'),
    multigroup: { column: 'country', invariance: 'scalar', free: [] },
    constant: true,
    mimic: 'Mplus',
    settings: { ...CB('MLR'), missing: 'fiml' },
  },
  {
    id: 'byrne-ch9-causal-groups',
    package: 'lavaan',
    title:
      'Burnout of elementary teachers: the same causal structure in a calibration and a validation sample, robust ML (Byrne ch. 9)',
    source: `${BOOK}, chapter 9, Figure 9.9 and Table 9.6`,
    links: links('chapter 9'),
    description:
      '1,203 elementary teachers split at random into a calibration sample (602, sample 1) and a validation sample (601, sample 2): Byrne’s revised model of burnout and its organisational causes, nine factors (role conflict and work overload combined as F1, classroom climate, decision making, superior support, self-esteem, external locus of control, emotional exhaustion, depersonalisation, personal accomplishment) with nine structural paths and the residual covariance of EE1 and EE2. Cross-validation as invariance: loadings, intercepts and structural paths held equal across the two samples (scalar invariance with equal regressions under Groups), the factor means 0 in both (F ~ 0*1) (the disturbances of F6 and F9 uncorrelated, as in Byrne’s input, which the app does by default: disturbances covary only where drawn). Maximum likelihood with the Satorra–Bentler scaled χ² as Mplus computes it. Set the invariance level to configural to see Byrne’s configural model. The data are downloaded from Routledge’s companion archive when the example opens (the publisher states no licence for redistribution).',
    shows:
      'Table 9.6: the scaled χ² = 1554.974 on 724 df, scaling correction 1.082, from the calibration 758.470 and the validation sample 796.504; CFI .948, RMSEA .044, SRMR .058. The configural model (Table 9.5): 1497.972 on 668 df (729.143 and 768.829), CFI .948, RMSEA .045, SRMR .056.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 9 (elemind1.dat, elemind2.dat)',
      remote: BYRNE_ELEMIND_GROUPS,
    },
    tags: [BYRNE_TAG],
    constructs: [],
    paths: [],
    syntax: [
      'F1 =~ ROLEC1 + ROLEC2 + WORK1 + WORK2',
      'F2 =~ CCLIM1 + CCLIM2 + CCLIM3 + CCLIM4',
      'F3 =~ DEC1 + DEC2',
      'F4 =~ SSUP1 + SSUP2',
      'F5 =~ SELF1 + SELF2 + SELF3',
      'F6 =~ ELC1 + ELC2 + ELC3 + ELC4 + ELC5',
      'F7 =~ EE1 + EE2 + EE3',
      'F8 =~ DP1 + DP2',
      'F9 =~ PA1 + PA2 + PA3',
      'F5 ~ F3 + F4',
      'F6 ~ F1',
      'F7 ~ F1 + F2',
      'F8 ~ F7',
      'F9 ~ F5 + F7 + F8',
      'EE1 ~~ EE2',
      ...['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9'].map((f) => `${f} ~ 0*1`),
    ].join('\n'),
    multigroup: {
      column: 'sample',
      invariance: 'scalar',
      free: [],
      structural: ['regressions'],
    },
    constant: true,
    mimic: 'Mplus',
    settings: CB('MLM'),
  },
  {
    id: 'byrne-ch10-mtmm',
    package: 'lavaan',
    title:
      'Self-concept rated by students, teachers, parents and peers: Widaman’s MTMM model comparisons (Byrne ch. 10)',
    source: `${BOOK}, chapter 10, Tables 10.3 and 10.4`,
    links: links('chapter 10'),
    description:
      '193 grade-7 students: social, academic, English and mathematics self-concept (SC, AC, EC, MC), each rated by the student, a teacher, a parent and a peer (SELF, TCH, PAR, PEER). The multitrait-multimethod card fits Widaman’s (1985) general CFA models: correlated traits with correlated methods (Byrne’s Model 1), no traits (Model 2), perfectly correlated traits (Model 3) and uncorrelated methods (Model 4), with the residual variance of ACSELF held at 0 in every model, as Byrne does after it came out negative. The fit is as Mplus reports it (Mplus’s SRMR); ML. The data are downloaded from Routledge’s companion archive when the example opens (the publisher states no licence for redistribution). Opens its card on the Analyses tab.',
    shows:
      'Table 10.3: χ² 77.164 on 77 df (CFI 1.000, RMSEA .003, SRMR .042) with traits and methods; 335.635 on 99 without traits; 216.164 on 83 with perfectly correlated traits; 111.117 on 83 with uncorrelated methods. Table 10.4: convergent validity Δχ²(22) = 258.471, ΔCFI .171; discriminant validity of the traits Δχ²(6) = 139.000, ΔCFI .096, and of the methods Δχ²(6) = 33.953, ΔCFI .020.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 10 (ind7mt.dat)',
      remote: BYRNE_IND7MT,
    },
    tags: [BYRNE_TAG],
    constructs: [
      f('SC', ['SCSELF', 'SCTCH', 'SCPAR', 'SCPEER']),
      f('AC', ['ACSELF', 'ACTCH', 'ACPAR', 'ACPEER']),
      f('EC', ['ECSELF', 'ECTCH', 'ECPAR', 'ECPEER']),
      f('MC', ['MCSELF', 'MCTCH', 'MCPAR', 'MCPEER']),
    ],
    paths: [],
    panel: {
      kind: 'mtmm',
      traits: [],
      methods: [],
      reference: 'SELF',
      methodLoadings: 'free',
      zeroResiduals: ['ACSELF'],
      fitAs: 'mplus',
    },
    settings: CB('ML'),
  },
  {
    id: 'byrne-ch12-muml',
    package: 'lavaan',
    title: 'Family values within and between 27 countries: a two-level CFA by MUML (Byrne ch. 12)',
    source: `${BOOK}, chapter 12, Tables 12.3 to 12.6`,
    links: links('chapter 12'),
    description:
      '5,482 respondents in 27 countries answer 14 items of the Family Values Scale. Two factors hold within countries, with FV9 and FV14 loading on both; between countries the same two factors, FV9 and FV14 on the second only. The two-level CFA card fits it by Muthén’s (1994) MUML estimator, Byrne’s final analysis: the pooled within-country and the between-country covariance matrices fitted together, the fit as Mplus reports it. The data are downloaded from Routledge’s companion archive when the example opens (the publisher states no licence for redistribution). Opens its card on the Analyses tab.',
    shows:
      'Table 12.4: χ² 1245.684 on 150 df, CFI .940, TLI .928, RMSEA .037 (90% interval .035 to .038), SRMR .036 within and .112 between. Tables 12.5 and 12.6: the loadings, variances and residual variances of each level with their standard errors and standardised values (e.g. FV3 on F1: 0.957 (0.026) within, 0.864 (0.108) between; the between factors covary 0.331, correlation .816). The ICCs (Table 12.3) are Muthén’s estimates and differ from Mplus’s in the third decimal.',
    data: {
      package: 'lavaan',
      name: 'Byrne (2012), chapter 12 (FVScale.dat)',
      remote: BYRNE_FVSCALE,
    },
    tags: [BYRNE_TAG],
    constructs: [
      f('F1', ['FV1', 'FV3', 'FV4', 'FV6', 'FV15', 'FV18', 'FV9', 'FV14']),
      f('F2', ['FV2', 'FV5', 'FV8', 'FV9', 'FV10', 'FV11', 'FV12', 'FV14']),
    ],
    paths: [],
    panel: {
      kind: 'muml',
      factors: [],
      cluster: 'COUNTRY',
      between: 'factors',
      betweenOf: { FV9: 'F2', FV14: 'F2' },
    },
    settings: CB('ML'),
  },
];
