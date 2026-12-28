// The weaker status beside the independent verification (verified.ts): entries of the evidence manifest (cards.ts)
// that no textbook or other published result covers (searched for in the verification, 2026-12-19 on; the entry's
// note in cards.ts says what was looked for), checked instead against the R package's own documented example: its
// help page's or vignette's example, run directly, gives what the app gives. This is not an independent check: it
// repeats the package's conventions and the example's input. The Validation report and the cards show it apart from
// "independently verified", and verificationProgress.test.ts counts it separately. An entry found in a published
// source later moves to verified.ts and leaves this file (cards.test.ts allows one status per entry).

import type { VerifiedBy } from './cards';

export const PACKAGE_CHECKED: Record<string, VerifiedBy[]> = {
  // ---- 2026-12-28: cards whose published sources were searched and are not usable (cards.ts notes)
  medsens: [
    {
      citation:
        'mediation’s ?medsens Example 1 (jobs): the ρ at which the ACME is 0 and the sensitivity curve, as medsens() gives them',
      test: 'src/examples/cards/sensitivity.webr.test.ts',
      url: 'https://rdrr.io/cran/mediation/man/medsens.html',
    },
  ],
  scoreweights: [
    {
      citation:
        'lavaan’s ?lavPredict example (Holzinger & Swineford): the regression factor scores, as lavPredict() gives them',
      test: 'src/examples/cards/model.webr.test.ts',
      url: 'https://rdrr.io/cran/lavaan/man/lavPredict.html',
    },
  ],
  regsem: [
    {
      citation:
        'lslx’s ?lslx semi-confirmatory factor analysis example and vignette("factor-analysis") (Holzinger & Swineford): the selected λ and δ, the selected model’s χ², RMSEA and CFI, a penalised cross-loading and the count of non-zero cross-loadings, as lslx gives them',
      test: 'src/examples/cards/model.webr.test.ts',
      url: 'https://rdrr.io/cran/lslx/man/lslx.html',
    },
  ],
  plspredict: [
    {
      citation:
        'seminr’s ?predict_pls example (corp_rep_data): the PLS and LM benchmark prediction errors, as predict_pls() gives them',
      test: 'src/examples/cards/model.webr.test.ts',
      url: 'https://rdrr.io/cran/seminr/man/predict_pls.html',
    },
  ],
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
