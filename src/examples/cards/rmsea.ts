// Example that opens the RMSEA-with-few-df card: Kenny, Kaniskan & McCoach's (2015) theoretical rates, checked in
// src/engine/rmseaSmallDf.test.ts against their Tables 1 and 2 and their simulation re-run in lavaan.

import { CB } from '../define';
import type { PackageExample } from '../packages';

export const CARD_RMSEA: PackageExample[] = [
  {
    id: 'kenny-rmsea-small-df',
    package: 'stats',
    title: 'RMSEA with few degrees of freedom: Kenny, Kaniskan & McCoach',
    source:
      'Kenny, Kaniskan & McCoach (2015), Sociological Methods & Research 44(3), Tables 1 and 2',
    links: [
      {
        label: 'Kenny, Kaniskan & McCoach (2015), Sociological Methods & Research 44(3)',
        url: 'https://doi.org/10.1177/0049124114543236',
      },
    ],
    description:
      'How often does a model that is exactly right have an RMSEA above .10, .08 or .05? Kenny, Kaniskan & McCoach (2015) answer from the χ² distribution alone: the RMSEA exceeds c when χ² > df [(N − 1) c² + 1] (their Equation 2). The card is set to their opening example, a path model with one df and N = 150 like Jane Miller’s, whose χ²(1) = 2.70 (p = .10) gives RMSEA = .107: a correct model with these df and N exceeds .10 about 12% of the time, .05 about 25%. The grid repeats their Tables 1 and 2: at N = 400 and one df, a correct model still exceeds .05 16% of the time, and at N = 50 between 29% and 44%, whatever the df. Their simulation of correct growth models, re-run here natively in lavaan, agrees with the theoretical rates and with theirs. No data are needed (the sleep data only open the project). Opens its card on the Analyses tab.',
    shows:
      'Correct models judged poor. With one df and N = 150 the RMSEA of a correct model exceeds .10 in about one case in eight and .05 in one in four. The grid shows the rates fall with both df and N but stay high for one to three df even at N = 400, which is why Kenny et al. advise against the RMSEA for small-df models.',
    data: { package: 'datasets', name: 'sleep' },
    constructs: [],
    paths: [],
    panel: {
      kind: 'rmseasmalldf',
      source: 'manual',
      df: 1,
      n: 150,
      cutoffs: [0.1, 0.08, 0.05],
      divisor: 'n-1',
    },
    settings: CB('ML'),
  },
];
