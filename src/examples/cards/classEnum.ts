// Examples that open the class enumeration Monte Carlo card: the latent class populations of Nylund, Asparouhov &
// Muthén (2007), Table 2, with binary and continuous items, checked in src/examples/cards/model.nylund.webr.test.ts
// against their Tables 5 to 8.

import { CB } from '../define';
import type { PackageExample } from '../packages';
import { CLASS_ENUM_DEFAULTS, type ClassEnumDesign } from '../../engine/classEnum';

const HI = 0.85;
const LO = [0.1, 0.2];

/** Simple structure (Table 2's 8 items): J items, K classes, each class with J / K items of probability .85; the rest .10 and .20. */
function simple(J: number, K: number): number[][] {
  const per = J / K;
  return Array.from({ length: J }, (_, j) =>
    Array.from({ length: K }, (_, k) => (Math.floor(j / per) === k ? HI : LO[j % 2])),
  );
}

/** The 15-item simple structure, as Table 2 prints it (the low probabilities do not simply alternate by item). */
const SIMPLE_15: number[][] = [
  [HI, 0.1, 0.1],
  [HI, 0.2, 0.2],
  [HI, 0.1, 0.1],
  [HI, 0.2, 0.2],
  [HI, 0.1, 0.1],
  [0.1, HI, 0.2],
  [0.2, HI, 0.1],
  [0.1, HI, 0.2],
  [0.2, HI, 0.1],
  [0.1, HI, 0.2],
  [0.2, 0.2, HI],
  [0.1, 0.1, HI],
  [0.2, 0.2, HI],
  [0.1, 0.1, HI],
  [0.2, 0.2, HI],
];

/** The 10-item complex structure (from an ADHD example): class 1 high on all, 2 on items 1-5, 3 on 6-10, 4 none. */
const COMPLEX_10: number[][] = Array.from({ length: 10 }, (_, j) => [
  HI,
  j < 5 ? HI : LO[j % 2],
  j >= 5 ? HI : LO[j % 2],
  LO[j % 2],
]);

/** Continuous items: the class means are 2 where the probability is .85, 0 elsewhere; variances 1. */
const means = (items: number[][]) => items.map((row) => row.map((p) => (p === HI ? 2 : 0)));

export interface NylundPopulation {
  key: string;
  title: string;
  design: ClassEnumDesign;
}

const EQUAL4 = [0.25, 0.25, 0.25, 0.25];
// Table 1 prints 5%, 10%, 15% and 75%, which add up to 105%. Taken as proportions (as Mplus takes class logits) they
// are 4.8%, 9.5%, 14.3% and 71.4%, which keeps the text's "only 10 (5% of 200)" (p. 553) to rounding; it reproduces
// Tables 5-8 slightly better than 5/10/15/70.
const UNEQUAL4 = [0.05, 0.1, 0.15, 0.75].map((x) => x / 1.05);
const EQUAL3 = [1 / 3, 1 / 3, 1 / 3];

/** A latent class population as the card's design: N = 200, 500, 1000; 500 replications (binary) or 100 (continuous). */
const lca = (
  scale: ClassEnumDesign['scale'],
  shares: number[],
  items: number[][],
): ClassEnumDesign => ({
  ...CLASS_ENUM_DEFAULTS,
  scale,
  shares,
  items,
  variances: items.map(() => 1),
  sampleSizes: [200, 500, 1000],
  replications: scale === 'binary' ? 500 : 100,
  from: 2,
  to: 6,
  starts: 70,
  final: 7,
  blrt: true,
  seed: 2007,
});

/**
 * The factor mixture (Table 3): eight binary items, two equal classes with item probabilities .1 and .9 (reversed
 * in the other class) at a factor score of 0, loadings 1 and factor variance 3 in both; models with 1 to 4 classes,
 * the loadings, factor variance and factor mean (0) the same in every class. 100 replications.
 */
const FMA: ClassEnumDesign = {
  ...lca(
    'binary',
    [0.5, 0.5],
    Array.from({ length: 8 }, (_, j) => (j < 4 ? [0.1, 0.9] : [0.9, 0.1])),
  ),
  model: 'factor',
  loadings: Array.from({ length: 8 }, () => 1),
  factorVariance: 3,
  replications: 100,
  from: 1,
  to: 4,
  nonconverged: 'fewer',
};

/**
 * The growth mixture (Table 4): four times, a 75% class growing well (intercept 2, slope .5) and a 25% class
 * developing slowly (1, 0), growth factor variances .25 and .04 and residual variances .15, .20, .20, .35 in both;
 * models with 1 to 4 classes, class-specific growth factor means and variances, the covariance and the residual
 * variances the same in every class, every variance kept positive. 100 replications.
 */
const GMM: ClassEnumDesign = {
  ...lca('continuous', [0.75, 0.25], []),
  model: 'growth',
  times: [0, 1, 2, 3],
  growth: [
    { alpha: [2, 0.5], psi: [0.25, 0, 0.04], theta: [0.15, 0.2, 0.2, 0.35] },
    { alpha: [1, 0], psi: [0.25, 0, 0.04], theta: [0.15, 0.2, 0.2, 0.35] },
  ],
  psiVar: 'varying',
  psiCov: 'invariant',
  thetaAcross: 'invariant',
  // (Mplus 4's EM keeps variances positive: a model that would need a negative one does not converge, p. 551)
  nonnegative: true,
  replications: 100,
  from: 1,
  to: 4,
  nonconverged: 'fewer',
};

export const NYLUND_POPULATIONS: NylundPopulation[] = [
  {
    key: 'lca8-equal',
    title: '8 binary items, 4 equal classes',
    design: lca('binary', EQUAL4, simple(8, 4)),
  },
  {
    key: 'lca8-unequal',
    title: '8 binary items, 4 unequal classes',
    design: lca('binary', UNEQUAL4, simple(8, 4)),
  },
  {
    key: 'lca15',
    title: '15 binary items, 3 equal classes',
    design: lca('binary', EQUAL3, SIMPLE_15),
  },
  {
    key: 'lca10-complex',
    title: '10 binary items, 4 unequal classes, complex structure',
    design: lca('binary', UNEQUAL4, COMPLEX_10),
  },
  {
    key: 'lpa8',
    title: '8 continuous items, 4 equal classes',
    design: lca('continuous', EQUAL4, means(simple(8, 4))),
  },
  {
    key: 'lpa15',
    title: '15 continuous items, 3 equal classes',
    design: lca('continuous', EQUAL3, means(SIMPLE_15)),
  },
  {
    key: 'lpa10-complex',
    title: '10 continuous items, 4 unequal classes, complex structure',
    design: lca('continuous', UNEQUAL4, means(COMPLEX_10)),
  },
  { key: 'fma', title: 'factor mixture, 8 binary items, 2 classes', design: FMA },
  { key: 'gmm', title: 'growth mixture, 4 times, 2 classes', design: GMM },
];

const SOURCE =
  'Nylund, Asparouhov & Muthén (2007), Structural Equation Modeling 14(4), Tables 2, 5, 6, 7 and 8';
const LINKS = [
  {
    label: 'Nylund, Asparouhov & Muthén (2007), Structural Equation Modeling 14(4)',
    url: 'https://doi.org/10.1080/10705510701575396',
  },
  {
    label: 'Vermunt (2024), Methodology 20(1): how Mplus computes the VLMR test',
    url: 'https://doi.org/10.5964/meth.12467',
  },
];

const DESCRIPTION: Record<string, string> = {
  'lca8-equal':
    'Nylund, Asparouhov & Muthén’s (2007) first population: four equal classes, each with two of eight binary items endorsed with probability .85 (the others .10 or .20). Samples of 200, 500 and 1,000, 500 replications each, are fitted with two to six classes (70 random starts, the 7 best continued, as their Mplus runs), and the card counts how often each criterion picks each number of classes.',
  'lca8-unequal':
    'The same eight items with unequal classes of 5%, 10%, 15% and 75% as printed, which add up to 105%, so taken as proportions: 4.8%, 9.5%, 14.3% and 71.4%. The smallest class has ten members at N = 200, and every criterion struggles to find it.',
  lca15:
    'Three equal classes, each with five of fifteen binary items endorsed with probability .85: well separated classes.',
  'lca10-complex':
    'The complex structure from an ADHD example: a large normative class (71%) endorsing nothing, two classes (14% and 10%) high on half of the ten items each, and a small class (5%) high on all of them. No item singles out one class.',
  lpa8: 'The eight-item population with continuous items: class means of 2 where the binary population had .85, 0 elsewhere, variance 1. Fitted with Mplus’s default latent profile model (variances equal across classes, no covariances); 100 replications.',
  lpa15:
    'The fifteen-item population with continuous items (means 2 and 0, variance 1); 100 replications.',
  'lpa10-complex':
    'The ten-item complex structure with continuous items (means 2 and 0, variance 1); 100 replications.',
  fma: 'Nylund et al.’s factor mixture (their Table 3): eight binary items with probabilities .1 and .9, reversed between two equal classes, and a normal factor (loadings 1, variance 3) within both. Models with one to four classes hold the loadings, the factor variance and its mean (0) equal across classes; a model that fails to converge counts for one class fewer, as theirs did. 100 replications.',
  gmm: 'Nylund et al.’s growth mixture (their Table 4): four occasions, a 75% class developing well (intercept 2, slope .5) and a 25% class developing slowly (1, 0). Models with one to four classes let the growth factor means and variances differ by class and hold the covariance and residual variances equal; a model that fails to converge counts for one class fewer. 100 replications.',
};

const SHOWS =
  'BIC and the BLRT find the true number of classes most often; the AIC overestimates it, more so as N grows; the naive χ² difference test rejects true models far too often, and the VLMR test (as Mplus computes it) somewhat too often with binary items. The tables are Nylund et al.’s Tables 7 (lowest information criterion), 8 (first non-significant test) and 5 and 6 (Type I error and power).';

const NYLUND_CARDS: PackageExample[] = NYLUND_POPULATIONS.map((p) => ({
  id: `nylund2007-${p.key}`,
  package: 'stats',
  title: `Class enumeration: Nylund et al., ${p.title}`,
  source: SOURCE,
  links: LINKS,
  description: `${DESCRIPTION[p.key]} Each replication runs the BLRT through the true number of classes plus one and on to its first non-significant test, which takes seconds: the full design is a long run (desktop R through the helper spreads it over its sessions). No data are needed (the sleep data only open the project). Opens its card on the Analyses tab.`,
  shows: SHOWS,
  data: { package: 'datasets', name: 'sleep' },
  constructs: [],
  paths: [],
  panel: { kind: 'classenum', ...p.design },
  settings: CB('ML'),
}));

// Bauer & Curran (2003): a single homogeneous population of linear growth over five occasions (intercept mean 1,
// slope mean .8, variances 1 and .2, covariance .11, each occasion's variance split equally between trajectory and
// residual), drawn normal or made nonnormal by Vale & Maurelli's method, fitted with one and two classes.

export const BAUER_CURRAN_DISTRIBUTIONS = [
  { key: 'normal', title: 'normal', skew: 0, kurtosis: 0 },
  { key: 'skew1', title: 'skew 1, kurtosis 1', skew: 1, kurtosis: 1 },
  { key: 'skew15', title: 'skew 1.5, kurtosis 6', skew: 1.5, kurtosis: 6 },
] as const;

const BC_TIMES = [0, 1, 2, 3, 4];
/** The trajectory's variance at each occasion (1 + t² .2 + 2t .11): the residual variance, for ρ² = .5. */
const BC_THETA = BC_TIMES.map((t) => 1 + t * t * 0.2 + 2 * t * 0.11);

export function bauerCurranDesign(
  dist: (typeof BAUER_CURRAN_DISTRIBUTIONS)[number],
  across: 'invariant' | 'varying',
): ClassEnumDesign {
  return {
    ...CLASS_ENUM_DEFAULTS,
    model: 'growth',
    shares: [1],
    times: BC_TIMES,
    growth: [{ alpha: [1, 0.8], psi: [1, 0.11, 0.2], theta: BC_THETA }],
    skew: dist.skew,
    kurtosis: dist.kurtosis,
    psiVar: across,
    psiCov: across,
    thetaAcross: across,
    sampleSizes: [200, 600],
    replications: 500,
    from: 1,
    to: 2,
    // (six sets of start values, each run to convergence)
    starts: 6,
    final: 6,
    blrt: false,
    nonconverged: 'drop',
    improper: 'drop',
    seed: 2003,
  };
}

const BC_CARDS: PackageExample[] = BAUER_CURRAN_DISTRIBUTIONS.flatMap((dist) =>
  (['invariant', 'varying'] as const).map(
    (across): PackageExample => ({
      id: `bauer-curran2003-${dist.key}-${across}`,
      package: 'stats',
      title: `Spurious trajectory classes: Bauer & Curran, ${dist.title}, ${across === 'invariant' ? 'class-invariant' : 'class-varying'} variances`,
      source: 'Bauer & Curran (2003), Psychological Methods 8(3), Tables 1 to 3',
      links: [
        {
          label: 'Bauer & Curran (2003), Psychological Methods 8(3)',
          url: 'https://doi.org/10.1037/1082-989X.8.3.338',
        },
      ],
      description: `Bauer & Curran (2003): one homogeneous population of linear growth over five occasions (intercept mean 1, slope mean .8, variances 1 and .2, covariance .11; each occasion’s variance half trajectory, half residual), its repeated measures ${dist.skew === 0 ? 'normal' : `made nonnormal (${dist.title}) by Vale & Maurelli’s method`}. 500 samples of 200 and of 600 are fitted with one and two classes, the growth factor variances, covariance and residual variances ${across === 'invariant' ? 'equal across classes' : 'free in each class'}, from six sets of start values. Two-class solutions that fail to converge or are improper (a negative variance, a correlation beyond ±1) are left out, as theirs were. No data are needed (the sleep data only open the project). Opens its card on the Analyses tab.`,
      shows:
        dist.skew === 0
          ? 'With normal data a two-class model often fails or is improper, and when it is proper the BIC, CAIC and the classification criteria still prefer the one class that exists (only the AIC picks two classes in a quarter of the samples).'
          : 'With mildly nonnormal data the two-class model converges to a proper, well-separated solution in most samples, and nearly every criterion prefers it: a spurious class from nothing but skew.',
      data: { package: 'datasets', name: 'sleep' },
      constructs: [],
      paths: [],
      panel: { kind: 'classenum', ...bauerCurranDesign(dist, across) },
      settings: CB('ML'),
    }),
  ),
);

export const CARD_CLASS_ENUM: PackageExample[] = [...NYLUND_CARDS, ...BC_CARDS];
