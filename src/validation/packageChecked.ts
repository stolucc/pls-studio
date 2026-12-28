// The weaker status beside the independent verification (verified.ts): entries of the evidence manifest (cards.ts)
// that no textbook or other published result covers (searched for in the verification, 2026-12-19 on; the entry's
// note in cards.ts says what was looked for), checked instead against the R package's own documented example: its
// help page's or vignette's example, run directly, gives what the app gives. This is not an independent check: it
// repeats the package's conventions and the example's input. The Validation report and the cards show it apart from
// "independently verified", and verificationProgress.test.ts counts it separately. An entry found in a published
// source later moves to verified.ts and leaves this file (cards.test.ts allows one status per entry).

import type { VerifiedBy } from './cards';

export const PACKAGE_CHECKED: Record<string, VerifiedBy[]> = {
  // ---- 2026-12-28: CB-SEM discriminant validity
  cbdiscriminant: [
    {
      citation:
        'semTools’s ?discriminantValidity example: the three Holzinger–Swineford factors, discriminantValidity(fit) and discriminantValidity(fit, merge = TRUE) — the correlations, their CIs, χ²(cut) at .8, .9 and 1 and χ²(merge) as semTools gives them',
      test: 'src/rengine/cbDiag.webr.test.ts',
      url: 'https://rdrr.io/cran/semTools/man/discriminantValidity.html',
    },
  ],
  // ---- 2026-12-28: the chart card
  'chart:histogram': [
    {
      citation:
        'R’s ?hist example hist(islands), and hist() on faithful, precip, rivers and airquality’s Ozone: the “As R’s hist()” bins give its breaks (pretty()) and counts exactly',
      test: 'src/analyses/charts.test.tsx',
      url: 'https://stat.ethz.ch/R-manual/R-devel/library/graphics/html/hist.html',
    },
  ],
  'chart:box': [
    {
      citation:
        'R’s ?boxplot examples boxplot(count ~ spray, data = InsectSprays) and boxplot(decrease ~ treatment, data = OrchardSprays): Tukey’s hinges, whiskers and outliers of boxplot.stats exactly, in all 14 groups',
      test: 'src/analyses/charts.test.tsx',
      url: 'https://stat.ethz.ch/R-manual/R-devel/library/graphics/html/boxplot.html',
    },
  ],
  'chart:bar': [
    {
      citation:
        'R’s ?table examples: the counts of warpbreaks’ tension and of state.region, as table()',
      test: 'src/analyses/charts.test.tsx',
      url: 'https://stat.ethz.ch/R-manual/R-devel/library/base/html/table.html',
    },
  ],
};
