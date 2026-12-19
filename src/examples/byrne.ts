// Byrne (2012), Structural Equation Modeling with Mplus: Basic Concepts, Applications, and Programming (Routledge).
// The book's data files are in the publisher's companion archive, which states no licence for redistribution, so
// they are not shipped: opening an example downloads the archive (pinned by size and SHA-256, through the PLS Studio
// server: the host sends no CORS header) and reads the chapter's file with the book's own DATA and VARIABLE commands
// (examples/remote, BYRNE_* in source.ts), as the Mplus User's Guide examples are read. With Mplus's defaults: the
// mean structure and, for ML, standard errors from the observed information. The tests compare each with the Mplus
// output the book prints (byrne.webr.test.ts).

import { CB, f } from './define';
import type { PackageExample } from './packages';
import { BYRNE_ASC7, BYRNE_ELEMM1 } from './remote/source';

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
];
