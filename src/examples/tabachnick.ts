// Tabachnick & Fidell, Using Multivariate Statistics (Pearson). The book's data files are not shipped: they are
// Pearson's, with no licence for redistribution. Opening an example downloads the archive of the SPSS files (pinned by
// size and SHA-256, through the PLS Studio server) and reads the chapter's file with R (haven), as the OSF files are
// read (examples/remote, TABACHNICK_* in source.ts). The tests compare each with the output the book prints
// (tabachnick.webr.test.ts).

import { CB } from './define';
import type { PackageExample } from './packages';
import { TABACHNICK_WISC, TABACHNICK_ZIP } from './remote/source';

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
];
