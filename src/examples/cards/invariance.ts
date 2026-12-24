// Examples that open the measurement invariance cards: sirt's alignment help-page example (four groups of
// data.inv4gr), mnlfa's model 4 (data.mnlfa01), Kolbe et al.'s (2024) MNLFA of DS14 (cards/mnlfaContinuous.webr.test.ts), sirt's local SEM example (data.lsem01), and dMACS of the lavaan
// tutorial's partial invariance model (HolzingerSwineford1939), checked against the packages run natively in
// cards/invariance.webr.test.ts (scripts/validation/invariance_cards.R, lsem.R, dmacs.R).

import { CB, f, type ExConstruct } from '../define';
import type { PackageExample } from '../packages';
import { ALIGNMENT_ESS } from '../remote/source';

const I11 = Array.from({ length: 11 }, (_, i) => `I${String(i + 1).padStart(2, '0')}`);
const INV4GR: ExConstruct[] = [f('F', I11)];
const HS: ExConstruct[] = [
  f('visual', ['x1', 'x2', 'x3']),
  f('textual', ['x4', 'x5', 'x6']),
  f('speed', ['x7', 'x8', 'x9']),
];
const SIRT_ALIGN = {
  label: '?invariance.alignment (sirt)',
  url: 'https://rdrr.io/cran/sirt/man/invariance.alignment.html',
};
const AM2014 = {
  label: 'Asparouhov & Muthén (2014), SEM 21(4)',
  url: 'https://doi.org/10.1080/10705511.2014.919210',
};

export const CARD_INVARIANCE: PackageExample[] = [
  {
    id: 'sirt-inv4gr-alignment',
    package: 'sirt',
    title: 'Alignment optimisation: one factor in four groups',
    source: 'sirt, ?invariance.alignment, example 2 (data.inv4gr)',
    links: [
      SIRT_ALIGN,
      { label: '?data.inv4gr (sirt)', url: 'https://rdrr.io/cran/sirt/man/data.invariance.html' },
      AM2014,
    ],
    description:
      'The help page’s example 2: eleven items of one factor F in four groups of 1000 simulated cases (data.inv4gr). The configural model is fitted in each group with the factor standardised (lavaan, as the help page does with semTools; χ² = 162.084 on 176 df, the value the help page prints), and invariance.alignment() aligns the group-wise loadings and intercepts with its defaults (power 0.5, scale 1, no weights). Group 3’s factor mean is about half an SD below group 1’s, the other groups close to it, and the SDs range from 1 to 1.33. The help page’s printed means and SDs come from an older sirt release (sirt notes changes of parametrisation since): the values here are those of the installed sirt. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'Approximate invariance holds well: R² is .975 for the loadings and .996 for the intercepts. Group 3’s aligned mean is −0.56 (group 1 = 0), while groups 2 and 4 stay within 0.06 of group 1; the SDs are 1.26, 1.33 and 1.11 times group 1’s. Within the help page’s tolerances (.2 for loadings, .4 for intercepts) no parameter counts as non-invariant: lower them on the card to see which items depart (at .05 for the loadings, I08 and I09 differ in all four groups).',
    data: { package: 'sirt', name: 'data.inv4gr' },
    constructs: INV4GR,
    paths: [],
    panel: {
      kind: 'alignment',
      constructs: ['F'],
      group: 'group',
      // sirt's own help-page example: sirt's alignment, not the Mplus method
      method: 'sirt',
      reference: '',
      groupWeights: 'equal',
      powerLambda: 0.5,
      powerNu: 0.5,
      scaleLambda: 1,
      scaleNu: 1,
      tolLambda: 0.2,
      tolNu: 0.4,
    },
    settings: CB('ML'),
  },
  {
    id: 'am2014-ess-alignment',
    package: 'sirt',
    title: 'Alignment in 26 countries: tradition and conformity (Asparouhov & Muthén 2014)',
    source:
      'Asparouhov & Muthén (2014), Multiple-group factor analysis alignment: the European Social Survey example (Mplus web note 18)',
    links: [
      AM2014,
      {
        label: 'Mplus web note 18: data and outputs',
        url: 'https://www.statmodel.com/Alignment.shtml',
      },
    ],
    description:
      'The paper’s example: four items on tradition and conformity (modesty, tradition, following rules, proper behaviour) answered by 49,894 people in 26 countries of the European Social Survey. Scalar invariance fails across so many countries, so the factor means are compared by alignment: the configural model is fitted in each country (FIML, as Mplus fits it), and the means and variances are chosen so that the loadings and intercepts are as nearly equal as possible. The card uses Asparouhov & Muthén’s method as Mplus computes it, ALIGNMENT = FIXED with country 25 as the reference, as in the authors’ input. The data are the authors’, downloaded from statmodel.com when the example opens. Opens its card on the Analyses tab.',
    shows:
      'Country 26 has the highest mean (0.92 above the reference) and country 5 the lowest (−0.47); the variances range from 0.71 to 1.63. The loss is 1115.73, as Mplus prints it. Among the items, proper behaviour (ipbhprp) is the most nearly invariant: its share of the loss is about a fifth of each other item’s. Change the reference group, or choose None for ALIGNMENT = FREE (loss 1115.50), to compare with Mplus’s second output.',
    data: {
      package: 'sirt',
      name: 'ESS tradition–conformity (Asparouhov & Muthén 2014)',
      remote: ALIGNMENT_ESS,
    },
    constructs: [f('traco', ['ipmodst', 'imptrad', 'ipfrule', 'ipbhprp'])],
    paths: [],
    panel: {
      kind: 'alignment',
      constructs: ['traco'],
      group: 'country',
      method: 'mplus',
      reference: '25',
      groupWeights: 'sqrtN',
      powerLambda: 0.5,
      powerNu: 0.5,
      scaleLambda: 1,
      scaleNu: 1,
      tolLambda: 0.2,
      tolNu: 0.4,
    },
    settings: { ...CB('ML'), missing: 'fiml' },
  },
  {
    id: 'mnlfa-mnlfa01-dif',
    package: 'mnlfa',
    title: 'Moderated nonlinear factor analysis: DIF by gender and age',
    source: 'mnlfa, ?mnlfa, example 1, model 4 (data.mnlfa01)',
    links: [
      { label: '?mnlfa', url: 'https://rdrr.io/cran/mnlfa/man/mnlfa.html' },
      { label: '?data.mnlfa01', url: 'https://rdrr.io/cran/mnlfa/man/data.mnlfa.html' },
      {
        label: 'Curran et al. (2014), MBR 49(3)',
        url: 'https://doi.org/10.1080/00273171.2014.889594',
      },
    ],
    description:
      'The help page’s model 4: twelve binary items I1–I12 of 1000 simulated persons under the 1PL, with the intercepts of items I4–I7 moderated by female (coded −0.5 / 0.5) and age (centred), the other eight items anchors, and the factor mean regressed on female and age (0 where both are 0; the SD free). The card writes the help page’s formulas: mnlfa_expand_to_list() for the intercepts, ~0 + female + age for the mean, ~1 for the SD. mnlfa estimates by EM and gives no standard errors: compare against the model without item moderation (untick the intercepts) by AIC and BIC. Opens its card on the Analyses tab.',
    shows:
      'Uniform DIF in the four moderated items: I5’s intercept rises by 0.74 from men to women and I6’s falls by 0.47, while age moves I4 (−0.47) and I5 (0.42). Net of that DIF, women score 0.21 and each unit of age 0.33 higher on the factor. Deviance 14107.56 with 23 parameters (AIC 14154, BIC 14266), as the help page’s summary prints.',
    data: { package: 'mnlfa', name: 'data.mnlfa01' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'mnlfa',
      items: Array.from({ length: 12 }, (_, i) => `I${i + 1}`),
      itemType: '1PL',
      covariates: ['female', 'age'],
      categorical: [],
      intercept: ['female', 'age'],
      slope: [],
      mean: ['female', 'age'],
      sd: [],
      moderated: ['I4', 'I5', 'I6', 'I7'],
    },
    settings: CB('ML'),
  },
  {
    id: 'kolbe2024-ds14-mnlfa',
    package: 'stats',
    title: 'MNLFA of the Type D Scale-14 by gender and age: finding the items with DIF',
    source:
      'Kolbe, Molenaar, Jak & Jorgensen (2024), Psychological Methods 29(2), Tables 1–2 and the final model (Mplus output on OSF); DS14 data of the mokken package',
    links: [
      {
        label: 'Kolbe, Molenaar, Jak & Jorgensen (2024), Psychological Methods 29(2)',
        url: 'https://doi.org/10.1037/met0000501',
      },
      { label: 'Their materials (OSF)', url: 'https://osf.io/6cyxt/' },
      { label: '?DS14 (mokken)', url: 'https://rdrr.io/cran/mokken/man/DS14.html' },
      {
        label: 'Bauer (2017), Psychological Methods 22(3)',
        url: 'https://doi.org/10.1037/met0000077',
      },
    ],
    description:
      'The Type D Scale-14 of 541 Dutch cardiac patients: seven items of social inhibition (Si) and seven of negative affectivity (Na), answered 0–4 and treated as continuous, moderated by gender (Male, 0/1) and standardised age (Age_z). Si1 and Si3 are reverse-worded: the example reverses them (Si1 = reverse(Si1raw, 0, 4)), as Kolbe et al. do. Every item’s intercept and loading may depend on both moderators (DIF), every residual variance does, and so do the factors’ means, variances and correlation (impact). The card runs Kolbe et al.’s steps: configural against scalar, each item moderated alone to choose two anchors per factor, each other item tested against the anchors-only model with Benjamini–Hochberg p-values, and the final model. DS14 is from mokken (GPL ≥ 2), shipped with the app. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'DIF overall: χ²(48) = 112.52. The anchors are Si10 and Si11, Na2 and Na4 (Table 1’s smallest statistics); against them Si14 (χ² = 14.44) and Na12 (15.27) keep a BH-adjusted p below .05 (Table 2). In the final model men score 0.40 SD lower on negative affectivity (SE 0.13) with a smaller variance (log ratio −0.55), and Na falls with age (−0.12 per SD); Si14’s loading grows with age (0.143, SE 0.047), as Mplus gives them.',
    data: { package: 'stats', name: 'DS14 (mokken)', file: 'examples/mnlfa/ds14.csv' },
    computed: [
      { name: 'Si1', expr: 'reverse(Si1raw, 0, 4)' },
      { name: 'Si3', expr: 'reverse(Si3raw, 0, 4)' },
      { name: 'Age_z', expr: 'z(Age)' },
    ],
    constructs: [
      f('Si', ['Si1', 'Si3', 'Si6', 'Si8', 'Si10', 'Si11', 'Si14']),
      f('Na', ['Na2', 'Na4', 'Na5', 'Na7', 'Na9', 'Na12', 'Na13']),
    ],
    paths: [],
    panel: {
      kind: 'mnlfacont',
      constructs: [],
      moderators: ['Male', 'Age_z'],
      procedure: 'steps',
      anchors: [],
      dif: [],
      adjust: 'BH',
      alpha: 0.05,
    },
    settings: CB('ML'),
  },
  {
    id: 'sirt-lsem01-age',
    package: 'sirt',
    title: 'Local SEM: age differentiation of one factor',
    source: 'sirt, ?lsem.estimate, example 1, model 1 (data.lsem01)',
    links: [
      { label: '?lsem.estimate (sirt)', url: 'https://rdrr.io/cran/sirt/man/lsem.estimate.html' },
      {
        label: '?lsem.permutationTest (sirt)',
        url: 'https://rdrr.io/cran/sirt/man/lsem.permutationTest.html',
      },
      {
        label: 'Hildebrandt et al. (2016), MBR 51(2–3)',
        url: 'https://doi.org/10.1080/00273171.2016.1142856',
      },
    ],
    description:
      'The help page’s example 1, model 1: five tests v1–v5 of one factor F, scaled by its variance (F ~~ 1*F, every loading free), in 989 simulated persons aged 4 to 23 (data.lsem01, sirt’s age-differentiation data). The model is fitted at the 20 focal ages 4, 5, …, 23, each time to all persons weighted by a Gaussian kernel around that age with h = 2 (bandwidth 2.63 years), and the permutation test permutes age 10 times, as the help page does “only for illustrative purposes”: raise the permutations (and tick the bootstrap) for real use. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'The loadings of v1, v3 and v4 climb to a peak around age 15 (v4 from 1.21 at age 4 to 1.77) and fall steeply into the early twenties (v3 to 0.96 at 23), while v2’s and v5’s move less (0.70–0.99 and 0.52–0.64). With the help page’s 10 permutations the p values are multiples of .1: the SD of v1’s and v4’s loadings along age exceeds that of every permutation (p = 0), v3’s p is .1, v2’s .3 and v5’s .4; the residual variances vary beyond the permutations too. Switch the chart to Residual variances or Fit to see them.',
    data: { package: 'sirt', name: 'data.lsem01' },
    syntax: 'F =~ NA*v1 + v2 + v3 + v4 + v5\nF ~~ 1*F',
    constructs: [],
    paths: [],
    panel: {
      kind: 'lsem',
      moderator: 'age',
      from: 4,
      to: 23,
      points: 20,
      h: 2,
      kernel: 'gaussian',
      bootstrap: false,
      bootR: 100,
      permutation: true,
      permB: 10,
    },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-dmacs',
    package: 'lavaan',
    title: 'Effect sizes of partial non-invariance across two schools (dMACS)',
    source: 'lavaan tutorial: multiple groups (group.partial); Nye & Drasgow (2011)',
    links: [
      {
        label: 'lavaan tutorial: multiple groups',
        url: 'https://lavaan.ugent.be/tutorial/groups.html',
      },
      {
        label: 'Nye & Drasgow (2011), J. Appl. Psychol. 96(5)',
        url: 'https://doi.org/10.1037/a0022955',
      },
      {
        label: 'dmacs (Dueber), the reference implementation',
        url: 'https://github.com/ddueber/dmacs',
      },
    ],
    description:
      'Holzinger & Swineford’s three factors in the Pasteur and Grant-White schools with the lavaan tutorial’s partial invariance: loadings and intercepts equal across the schools except visual =~ x2 and the intercept of x7 (group.partial = c("visual=~x2", "x7~1")). The dMACS card compares, item by item, the expected scores under Grant-White’s and Pasteur’s (the reference group’s) parameters over Grant-White’s factor distribution, in pooled SD units. Parameters held equal give no effect, so only x2 and x7 show one. Set the invariance level to configural under Groups to see every item’s difference. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'x7 carries the non-invariance that matters: dMACS 0.41, and Grant-White pupils score 0.44 points lower on it than Pasteur pupils at the same speed (signed dMACS −0.41), which lowers the speed sum score by the same 0.44. x2’s different loading is small (dMACS 0.09) but raises the variance of the visual sum score by 0.40.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    multigroup: {
      column: 'school',
      invariance: 'scalar',
      free: [
        { kind: 'loading', construct: 'visual', indicator: 'x2' },
        { kind: 'intercept', indicator: 'x7' },
      ],
    },
    panel: { kind: 'dmacs', reference: 'Pasteur', sd: 'pooled' },
    settings: CB('ML'),
  },
  {
    id: 'lavaan-hs-guided-means',
    package: 'lavaan',
    title:
      'Latent mean differences between two schools: effect size and sample size (Hancock 2001)',
    source:
      'lavaan tutorial: multiple groups (HolzingerSwineford1939); Hancock (2001), effect size and sample size for latent means',
    links: [
      {
        label: 'lavaan tutorial: multiple groups',
        url: 'https://lavaan.ugent.be/tutorial/groups.html',
      },
      { label: 'Hancock (2001), Psychometrika 66(3)', url: 'https://doi.org/10.1007/BF02294440' },
      {
        label: 'Quantitude S3E18: Latent means models',
        url: 'https://quantitude.org/episodes/',
      },
    ],
    description:
      'Holzinger & Swineford’s three factors in the Pasteur and Grant-White schools, through the guided invariance card: equal loadings hold, equal intercepts do not until the intercepts of x3 and then x7 are freed (the largest score tests in turn), and the latent means are compared in the partial scalar model. Each difference is also given as Hancock’s (2001) d over the pooled factor SD, and as the total N a replication would need for 80% power. Checked in desktop lavaan with plain group.equal and group.partial. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'Grant-White pupils score higher on textual ability: d = 0.62 [0.36, 0.87], z = 4.7, and about 105 pupils in these proportions would detect it with 80% power. The visual (d = 0.06) and speed (d = −0.11) differences are small: detecting them reliably would take some 15,000 and 3,700 pupils.',
    data: { package: 'lavaan', name: 'HolzingerSwineford1939' },
    constructs: HS,
    paths: [],
    panel: {
      kind: 'guidedinvariance',
      constructs: [],
      group: 'school',
      parameterization: 'delta',
      strict: false,
      free: [
        {
          step: 'scalar',
          kind: 'intercept',
          item: 'x3',
          why: 'The largest score test at the scalar step (χ² = 19.2): x3 is easier in one school at the same visual ability.',
        },
        {
          step: 'scalar',
          kind: 'intercept',
          item: 'x7',
          why: 'With x3 freed, the largest remaining score test (χ² = 15.0): x7 is easier in one school at the same speed.',
        },
      ],
    },
    settings: CB('ML'),
  },
  {
    id: 'beribisky-hancock-rmsead',
    package: 'lavaan',
    title: 'One noninvariant loading: RMSEA_D sees it, ΔRMSEA does not (Beribisky & Hancock 2024)',
    source:
      'Beribisky & Hancock (2024), Comparing RMSEA-based indices for assessing measurement invariance in confirmatory factor models: the population of Table 2 (pattern 1, p = 12)',
    links: [
      {
        label: 'Beribisky & Hancock (2024), Educational and Psychological Measurement 84(4)',
        url: 'https://doi.org/10.1177/00131644231202949',
      },
      {
        label: 'Savalei, Brace & Fouladi (2024), Psychological Methods 29(3)',
        url: 'https://doi.org/10.1037/met0000537',
      },
    ],
    description:
      'The paper’s population: one factor with twelve indicators, standardised loadings .5 in the reference group, the same in the focal group except the last, .2, and residual variances .75 in both. 5,000 cases per group were drawn so that each group’s covariance matrix is exactly the population’s (MASS::mvrnorm with empirical = TRUE; scripts/validation/rmseaD.R), so the sample values are the population values up to the −Δdf of the sample estimator. Through the guided invariance card. Checked in desktop lavaan, which also reproduces the paper’s Table 2. Opens its card on the Analyses tab beside the diagram.',
    shows:
      'At the metric step ΔCFI is −.006 and ΔRMSEA .013, both inside Chen’s (2007) cut-offs, although one loading in twelve is .2 instead of .5. RMSEA_D, the RMSEA of the Δχ² test itself (220 on 11 df), is .062: the misfit the equal loadings add, not diluted over the model’s other 108 degrees of freedom (the paper’s population value: .063).',
    data: {
      package: 'lavaan',
      name: 'Beribisky & Hancock (2024) population, 5,000 cases per group',
      file: 'examples/rmsead/beribisky-hancock.csv',
    },
    constructs: [
      f(
        'f',
        Array.from({ length: 12 }, (_, i) => `y${i + 1}`),
      ),
    ],
    paths: [],
    panel: {
      kind: 'guidedinvariance',
      constructs: [],
      group: 'group',
      parameterization: 'delta',
      strict: false,
      free: [],
    },
    settings: CB('ML'),
  },
];
