// The independent verification ledger: the analyses and options of the evidence manifest (cards.ts) that reproduce a
// textbook's worked example or another independently documented result (a published table, another program's printed
// output, the textbook author's own program, a published simulation study within its Monte Carlo error), in the order
// they were checked. Agreeing with the R package the app calls, on the same input, does not count: it repeats the
// package's conventions and the app's choice of input. cards.ts merges these into CARD_EVIDENCE; cards.test.ts requires
// a published check among each entry's evidence and the test to exist. Progress: src/validation/verificationProgress.test.ts.
// An entry with no tick here is not verified yet (its note in cards.ts says what is missing, where known).

import type { VerifiedBy } from './cards';

export interface Tick {
  verified: VerifiedBy[];
  /** Approaches textbooks differ on, and which of them the app offers as options. */
  alternatives?: string;
}

export const VERIFIED: Record<string, Tick> = {
  // ---- 2026-12-19: CB-SEM maximum likelihood and its conventions; the regression card
  'regression:gaussian': {
    verified: [
      {
        citation:
          'Anscombe (1973), all four datasets: y = 3 + 0.5x, SE of the slope 0.118, R² 0.667, residual SS 13.75, to 3 significant digits',
        test: 'src/rengine/anscombe.webr.test.ts',
      },
      {
        citation:
          'NIST Statistical Reference Datasets, Longley (certified): every estimate and standard error (OLS, divisor N − p − 1), the residual SD and R², within 1e-7',
        test: 'src/rengine/nist.webr.test.ts',
      },
      {
        citation:
          'Mplus User’s Guide, example 3.1 (printed output): coefficients and log-likelihood',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 5.17 and 5.20 (SPSS REGRESSION, 465 women, the book’s regress.sav with its log and square-root transforms): R², adjusted R², the SE of the estimate, every B, SE, t and 95% interval, β, zero-order, partial and part correlations, and the sequential blocks’ R², R² change and F change, to the printed digits (added 2026-12-20)',
        test: 'src/rengine/regression.webr.test.ts',
      },
    ],
    alternatives:
      'Standard errors: model-based (OLS), HC0 (White; Mplus MLR), HC3 (small samples) or cluster-robust, all offered.',
  },
  'regression:collinearity': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 4.2.1, Table 4.8: collinearity diagnostics (printed, SPSS REGRESSION COLLIN) (added 2026-12-21)',
        test: 'src/rengine/regression.webr.test.ts',
      },
    ],
  },
  screen: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., section 4.2.1, Table 4.8: the ten largest Mahalanobis distances (printed, SPSS REGRESSION OUTLIERS(MAHAL)) (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'regression:commonality': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), section 5.6.1.3, Tables 5.1, 5.10 and 5.11 (the six-case small example): the R² of every subset (Table 5.10) and the unique and common parts by Table 5.11’s equations. The book substitutes R for R² in Table 5.11 (MOTIV’s unique part .838 − .786 = .052; with R², .702 − .618 = .084): the app gives the parts of R², which add up to R² (added 2026-12-20)',
        test: 'src/rengine/regression.webr.test.ts',
      },
    ],
  },
  'regression:binomial': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 3.5 (printed output): coefficients, standard errors and log-likelihood (ML)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 10.1 and 10.6 (SPSS LOGISTIC REGRESSION): B, SE and Exp(B) with a three-level categorical predictor, −2 log L 17.481, model χ² 2.710 on 3 df, Cox & Snell R² .165, Nagelkerke R² .223, every printed digit',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'Pseudo R²: McFadden’s, Cox & Snell’s and Nagelkerke’s (SPSS; added 2026-12-19, binary outcomes on unweighted cases). A categorical predictor’s reference is its first category (R); SPSS’s indicator coding uses the last, so reorder the categories to match. Not offered: the classification table (SPSS) and Hosmer–Lemeshow test.',
  },
  'regression:poisson': {
    verified: [
      {
        citation:
          'Zeileis, Kleiber & Jackman (2008), J. Statistical Software 27(8), NMES1988 (4406 people): summary(fm_pois): every coefficient and SE to six decimals, the sandwich (HC0) SEs to six decimals, log L, AIC, BIC (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Mplus User’s Guide, example 3.7 (printed output): coefficients, standard errors and log-likelihood (ML)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
    ],
  },
  'regression:negbin': {
    verified: [
      {
        citation:
          'Zeileis, Kleiber & Jackman (2008), J. Statistical Software 27(8), NMES1988 (4406 people): Table 2, fm_nbin: coefficients and SEs (three decimals), log L, AIC, BIC (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Mplus User’s Guide, example 3.8 part 2 (printed output): coefficients, standard errors, dispersion and log-likelihood (ML)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
    ],
  },
  'regression:multinomial': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 3.6 (printed output): coefficients, standard errors and log-likelihood (ML, the last category as reference)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
    ],
    alternatives: 'Reference category: the first (R) or the last (Mplus), both offered.',
  },
  'regression:censored': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, examples 3.2 and 3.3 (printed output): coefficients, standard errors, residual variance and log-likelihood (ML)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
    ],
  },
  'regression:survival': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 6.20 (printed output): the Cox coefficient and its standard error',
        test: 'src/examples/mplus/ch6surv.webr.test.ts',
      },
      {
        citation:
          'Mplus User’s Guide, example 6.21 (printed output): the piecewise exponential model, coefficients, standard errors and log-likelihood',
        test: 'src/examples/mplus/ch6surv.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 11.1 and 11.6 (SAS PHREG, Breslow ties): age −0.22989 (SE 0.08945), treatment −2.54137 (SE 1.54632), hazard ratios .795 and .079, −2 log L 21.417, likelihood-ratio χ² 19.3233 on 2 df (estimates to 1e-4: SAS’s convergence criterion)',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'Tied event times: Efron (R’s default), Breslow (SAS, SPSS, Stata, Mplus) and the exact partial likelihood all offered, added 2026-12-19; Tabachnick & Fidell’s tied times tell Efron and Breslow apart.',
  },
  'model:cbsem:estimator:ML': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 5.1 (printed output): χ², df, log-likelihood, AIC, BIC, every estimate and standard error',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, on the book’s data files: Tables 3.5–3.6 (N = 265, χ² 159.112 on 98 df, baseline 1703.155, CFI .961, TLI .953, RMSEA .049 with CI and p-close, every loading and factor covariance) and Figure 4.3 (N = 372, χ² 695.719 on 206 df, CFI .848, RMSEA .080 with CI), every printed digit, in lavaan and the built-in engine',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'χ² with N (lavaan, Mplus), N − 1 (the Wishart likelihood of LISREL, EQS and Amos) or the matrix as given (Kline’s scripts): model:cbsem:convention:…; standard errors from the expected (lavaan) or observed information (Mplus): model:cbsem:information:…; a pooled within-group matrix with N − G (model:cbsem:pooledWithin).',
  },
  'model:cbsem:convention:wishart': {
    verified: [
      {
        citation:
          'Bollen (1989), Structural Equations with Latent Variables, Table 4.2 and Figure 5.4 (LISREL): χ², df, coefficients and variances',
        test: 'src/examples/bollen1989.webr.test.ts',
      },
      {
        citation: 'EQS 6 Structural Equations Program Manual (Bentler), printed output: χ² and df',
        test: 'src/examples/eqs.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Tables 14.13 and 14.15 (LISREL, on the book’s wiscsem.sav): the minimum fit χ² 70.236 on 43 df, the independence χ² 516.237, every loading and standard error, in lavaan and the built-in engine (whose Wishart likelihood was added 2026-12-20, and gives every fit measure as lavaan’s: src/engine/cbConventions.test.ts)',
        test: 'src/examples/tabachnick.webr.test.ts',
      },
    ],
  },
  'model:cbsem:convention:asGiven': {
    verified: [
      {
        citation:
          'Kline (2023), Principles and Practice of SEM, 5th ed., chs. 9 and 11 (the book’s lavaan output): χ²',
        test: 'src/examples/kline.webr.test.ts',
      },
    ],
  },
  'model:cbsem:information:observed': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 5.1 (printed output): every standard error',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Table 3.6 (Mplus): the standard error of every loading and factor covariance, to the printed digit (the expected information misses 12 of the 18 by up to .010)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
  },
  // ---- 2026-12-19: entries whose recorded evidence already reproduces published results (reviewed: each source is
  // a document or another program's printed output, the comparisons estimates, not only counts). Verified for the
  // configuration the published example uses; the entry's other options and the textbook alternatives it may lack are
  // a second pass (an entry gets `alternatives` when that pass is done).
  missingdata: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 11.2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch11.webr.test.ts',
      },
    ],
  },
  reliability: {
    verified: [
      {
        citation: 'Shrout & Fleiss (1979), table 4',
        test: 'src/examples/cards/basic.webr.test.ts',
      },
    ],
  },
  'reliability:icc': {
    verified: [
      {
        citation: 'Shrout & Fleiss (1979), table 4',
        test: 'src/examples/cards/basic.webr.test.ts',
      },
    ],
  },
  regression: {
    verified: [
      {
        citation:
          'McNeish, Stapleton & Silverman (2017), Psychological Methods 22(1), Table 7 (printed, SAS: PROC GENMOD and GLIMMIX)',
        test: 'src/examples/mcneish2017.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 3.1: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 3.15: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
    ],
  },
  maihda: {
    verified: [
      {
        citation:
          'Evans, Leckie, Subramanian, Bell & Merlo (2024), SSM - Population Health 26, 101664, Tables 2–4 (Stata)',
        test: 'src/examples/cards/maihda.webr.test.ts',
      },
    ],
  },
  customml: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 3.10: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.23: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.28: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
    ],
  },
  'customml:normal': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 5.23: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
    ],
  },
  'customml:nominal': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 3.10: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch3.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.28: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
    ],
  },
  'customml:probit': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 7.28: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
    ],
  },
  bmvreg: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 6.25: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6.webr.test.ts',
      },
    ],
  },
  efa: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 4.1part1: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 4.2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 4.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Tables 13.12, 13.15, 13.16: principal factors with varimax (printed, SAS FACTOR)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
    ],
  },
  'efa:pa': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 13.15: communalities of principal factor extraction (printed, SAS FACTOR)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 13.2, 13.5 and 13.6 (the five skiers, four variables, two factors): the eigenvalues of the correlation matrix (SPSS, 2.016 … .004), the iterated communalities .96982841 … .9957417, the rotated factors’ variances 1.9946455 and 1.9194235 and every varimax loading (SAS FACTOR, 5 decimals) (added 2026-12-21)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
    ],
  },
  'efa:ml': {
    verified: [
      {
        citation:
          'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., Tables 2.1–2.2 (N = 300): SPSS FACTOR /EXTRACTION ML, loadings .82822, .84090, .78766, .75228, communalities, eigenvalues 2.93118 … 0.29919, SS loadings 2.57939 and χ² .2031 on 2 df, p .9035 (added 2026-12-21)',
        test: 'src/examples/brownEfa.webr.test.ts',
      },
    ],
    alternatives:
      'The χ² is Bartlett’s corrected one as SPSS (and psych) print it; Mplus’s N·F is .206, which the lavaan extraction gives.',
  },
  'hypotheses:gorica': {
    verified: [
      {
        citation:
          'Altinisik, Van Lissa, Hoijtink, Oldehinkel & Kuiper (2021), Psychological Methods, Example 3, Tables 11–13 (the real Sesame Street data of Stevens 1999, N = 240): standardised effects .29 / .59 / .18 / .51, loadings .79 … .86, log likelihoods 9.209 / 0.470 / 9.209, penalties 3.186 / 3.185 / 4.000, GORICA −12.047 / 5.429 / −10.419, weights .693 / .000 / .307',
        test: 'src/rengine/hypotheses.webr.test.ts',
      },
    ],
    alternatives:
      'The penalty of an order-restricted hypothesis is a Monte Carlo estimate (H2: 3.186 here, 3.185 printed). The paper fitted lavaan’s sem(), which frees the factors’ residual covariance by default; on the canvas it is drawn (pre ~~ post), otherwise the effects differ in the third decimal (.585 for .586). The data come on the disc of Stevens’s book and are not in this repository (the check runs when they are in .cache/stevens/sesame.csv); bain’s sesamesim is simulated and gives other numbers.',
  },
  'hypotheses:bain': {
    verified: [
      {
        citation:
          'Van Lissa et al. (2021), Structural Equation Modeling 28(2), Example 2, Table 3 (sesamesim latent regression, set.seed(748)): H1 (equalities only, exact) fit 69.90, complexity .46, BF 150.87; H2 and H3 (inequalities, from random draws) within the 95% range of 60 seeds, as are the printed 2.96, 33.16 and 6.01 (added 2026-12-25)',
        test: 'src/examples/cards/hypotheses.webr.test.ts',
      },
    ],
    alternatives:
      'Inequality hypotheses are evaluated from random draws: the printed values of 2021 come from an older sampler and are matched within Monte Carlo error, not digit for digit.',
  },
  'efa:minres': {
    verified: [
      {
        citation:
          'Harman & Jones (1966), Psychometrika 31, Tables 1–2 (eight physical variables, N = 305, two factors): the minimised sum of squared off-diagonal residuals .01205390, all 28 residuals of Table 1, and the loadings, communalities and factor variances 4.449 and 1.510 of Table 2 (added 2026-12-25)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'efa:matrix': {
    verified: [
      {
        citation:
          'Brown (2015), Table 2.2: the same correlation matrix as SPSS’s MATRIX DATA and Mplus’s TYPE = CORRELATION; psych’s ML gives SPSS’s output, lavaan’s Mplus’s χ² .206, p .9023, CFI 1.000, TLI 1.009, SRMR .003 and residual variances (added 2026-12-21)',
        test: 'src/examples/brownEfa.webr.test.ts',
      },
    ],
  },
  'efa:schmid': {
    verified: [
      {
        citation:
          'Wolff & Preising (2005), Behavior Research Methods 37, Tables 3 and 4: the second-order loadings .616, .732, .695 and the Schmid–Leiman loadings of items 1–8 on G1 and the group factors to ±.003, from the SPSS principal axis and promax solution (rows 3 and 8 against what the paper’s Tables 2–3 imply: its printed values there are slips) (added 2026-12-23)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
    ],
  },
  'efa:sas': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Tables 13.15 and 13.16: communalities and rotated loadings (printed, SAS FACTOR)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Table 13.6: the small-sample example’s communalities and varimax loadings, every printed digit (SAS FACTOR, method = prinit) (added 2026-12-21)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Table 13.14: the factor correlations after promax with power 2 (SAS FACTOR, rotate = promax power = 2), every one within 1e-4 (added 2026-12-23)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
      {
        citation:
          'Wolff & Preising (2005), Behavior Research Methods 37, Table 2: principal axis with promax (SPSS, kappa 4) of the nine items of Table 1 (N = 193), eigenvalues, every pattern loading and the factor correlations .451, .427, .509 to ±.002 (added 2026-12-23)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
    ],
  },
  'efa:pca': {
    verified: [
      {
        citation:
          'SAS/STAT 9.3 User’s Guide, PROC FACTOR, Example 34.1: Harman’s socioeconomic data, the eigenvalues (8 decimals), the unrotated component pattern, final communalities and the variance of each component, every printed digit; two components kept by the eigenvalues-above-one rule (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'efa:lavaan': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 4.1part1: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 4.2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 4.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
    ],
  },
  efa2l: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 4.5: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch4.webr.test.ts',
      },
    ],
  },
  muml: {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 12, Tables 12.3–12.6 (Mplus, ESTIMATOR = MUML): χ² 1245.684 on 150 df, CFI, TLI, RMSEA and its interval, SRMR within and between, every estimate, SE and standardised value of both levels, the quasi-average cluster size 201.354',
        test: 'src/examples/cards/muml.webr.test.ts',
      },
    ],
    alternatives:
      'lavaan has no MUML estimator: the card fits Muthén’s (1994) two-group form (S_PW and S_B, the between part through phantom variables scaled by √c), Wishart likelihood, and reports χ² as Mplus does, (N − G) F_W + G F_B (Mplus’s convention, found by reproducing Table 12.4; Muthén 1994 gives the fitting function only). z values differ from Byrne’s in the third decimal (e.g. 36.369 against 36.372): Mplus’s standard errors differ in the fifth significant digit by a convention not documented. Between FV18 on F1 is 1.0915 here, printed 1.092 (a rounding boundary). The ICCs are Muthén’s (1994) estimates, (S_B − S_PW) / c over the total; Mplus’s Table 12.3 values are .003 to .030 higher (FV1 .405 against .412), and neither these, the two-level ML ICCs (lavaan, .396) nor ten other variants reproduce them: not ticked.',
  },
  methodvariance: {
    verified: [
      {
        citation:
          'Lindell & Whitney (2001), Journal of Applied Psychology 86(1), Tables 2 and 3 (the disattenuated values printed truncated to two decimals)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
      {
        citation:
          'Williams & Anderson (1994), Journal of Applied Psychology 79(3), Tables 2–3 (LISREL 7; the data have exactly the means, SDs and correlations of Table 1)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
      {
        citation:
          'Williams, Hartman & Cavazotte (2010), Organizational Research Methods 13(3), Tables 3–6 (data drawn from the Method-U Model of Table 4; the study’s data are not published)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
    ],
  },
  'methodvariance:marker': {
    verified: [
      {
        citation:
          'Lindell & Whitney (2001), Journal of Applied Psychology 86(1), Tables 2 and 3 (the disattenuated values printed truncated to two decimals)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
      {
        citation:
          'Richardson, Simmering & Sturman (2009), Organizational Research Methods 12(4): the rates quoted for the data with no CMV',
        test: 'src/analyses/methodVariance.test.ts',
      },
    ],
  },
  'methodvariance:cfamarker': {
    verified: [
      {
        citation:
          'Williams, Hartman & Cavazotte (2010), Organizational Research Methods 13(3), Tables 3–6 (data drawn from the Method-U Model of Table 4; the study’s data are not published)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
      {
        citation:
          'Richardson, Simmering & Sturman (2009), Organizational Research Methods 12(4): the rates quoted for the data with no CMV',
        test: 'src/analyses/methodVariance.test.ts',
      },
    ],
  },
  'methodvariance:measured': {
    verified: [
      {
        citation:
          'Williams & Anderson (1994), Journal of Applied Psychology 79(3), Tables 2–3 (LISREL 7; the data have exactly the means, SDs and correlations of Table 1)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
    ],
  },
  classenum: {
    verified: [
      {
        citation:
          'Bauer & Curran (2003), Psychological Methods 8(3), Tables 1 to 3: normal, class-invariant variances, 500 samples at each N',
        test: 'src/examples/packages.webr.test.ts',
      },
      {
        citation:
          'Bauer & Curran (2003), Psychological Methods 8(3), Tables 1 to 3: normal, class-varying variances, 500 samples at each N',
        test: 'src/examples/packages.webr.test.ts',
      },
      {
        citation:
          'Bauer & Curran (2003), Psychological Methods 8(3), Tables 1 to 3: skew 1, kurtosis 1, class-invariant variances, 500 samples at each N',
        test: 'src/examples/packages.webr.test.ts',
      },
    ],
  },
  rmseasmalldf: {
    verified: [
      {
        citation:
          'Kenny, Kaniskan & McCoach (2015), Equation 2 and Tables 1 and 2 (theoretical columns)',
        test: 'src/engine/rmseaSmallDf.test.ts',
      },
      {
        citation:
          'Kenny, Kaniskan & McCoach (2015), Sociological Methods & Research 44(3), Tables 1 and 2: theoretical and simulated rates',
        test: 'src/engine/rmseaSmallDf.test.ts',
      },
    ],
  },
  cmvbias: {
    verified: [
      {
        citation:
          'Siemsen, Roth & Oliveira (2010), Organizational Research Methods 13(3): the worked numbers in the text (b = .69 for 32% method variance)',
        test: 'src/engine/cmvBias.test.ts',
      },
      {
        citation:
          'Siemsen, Roth & Oliveira (2010), Organizational Research Methods 13(3): the worked numbers of the bivariate, multivariate, quadratic and interaction cases',
        test: 'src/engine/cmvBias.test.ts',
      },
    ],
  },
  mtmm: {
    verified: [
      {
        citation:
          'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., ch. 6: the fits in the text and Table 6.4 (LISREL)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
      {
        citation:
          'Eid (2000), Psychometrika 65(2), Application II: the fits in the text and Table 4 (LISREL 8); the covariance matrix is printed to two decimals, so χ² differs within the rounding (±.005 on each entry moves it from 5.8 to 8.3)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
      {
        citation:
          'Brown (2015), ch. 6: the correlated-uniqueness fit of Green et al.’s (1993) matrix (LISREL)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
    ],
  },
  cvi: {
    verified: [
      {
        citation:
          'Polit & Beck (2006), Table 1: the printed I-CVIs, S-CVI/UA and S-CVI/Ave (two decimals)',
        test: 'src/examples/cards/validity.webr.test.ts',
      },
    ],
  },
  mnlfacont: {
    verified: [
      {
        citation:
          'Kolbe, Molenaar, Jak & Jorgensen (2024), Psychological Methods 29(2), Tables 1 and 2',
        test: 'src/examples/cards/mnlfaContinuous.webr.test.ts',
      },
      {
        citation: 'Kolbe et al. (2024), the final model in Mplus 7.31 (OSF: Mplus/modpartial.out)',
        test: 'src/examples/cards/mnlfaContinuous.webr.test.ts',
      },
    ],
  },
  twin: {
    verified: [
      {
        citation:
          'Classic Mx, as hard-coded in OpenMx’s demo/UnivariateTwinAnalysis_MatrixRaw.R (omxCheckCloseEnough, ±0.001)',
        test: 'src/examples/cards/twin.webr.test.ts',
      },
      {
        citation:
          'Classic Mx, as printed in OpenMx’s models/passing/TwinAnalysis_Multivariate_Matrix_Raw.R (3 decimals)',
        test: 'src/examples/cards/twin.webr.test.ts',
      },
    ],
  },
  irt: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 5.5: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.5part2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.5part3: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5irt.webr.test.ts',
      },
    ],
  },
  'irt:rasch': {
    verified: [
      {
        citation:
          'Rizopoulos (2006), J. Statistical Software 17(5): LSAT Rasch model with a common discrimination, log-likelihood −2466.938 and discrimination .7551',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'irt:rasch:fixed': {
    verified: [
      {
        citation:
          'Rizopoulos (2006), J. Statistical Software 17(5): LSAT Rasch model with the discrimination held at 1, log-likelihood −2473.054, difficulties and the LRT 12.23 against the free model',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'irt:grm': {
    verified: [
      {
        citation:
          'Rizopoulos (2006), J. Statistical Software 17(5): Environment graded response model, log-likelihood −1091.232 and the discriminations',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'irt:grm:equal': {
    verified: [
      {
        citation:
          'Rizopoulos (2006), J. Statistical Software 17(5): Environment graded response model with equal discriminations, log-likelihood −1106.334, thresholds and discrimination 2.233',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'irt:twopl': {
    verified: [
      {
        citation:
          'Rizopoulos (2006), J. Statistical Software 17(5): LSAT 2PL log-likelihood −2466.65',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.5part2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
    ],
  },
  'irt:gpcm': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 5.5: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
    ],
  },
  'irt:threepl': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 5.5part3: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5irt.webr.test.ts',
      },
    ],
  },
  'irt:fourpl': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 5.5part4: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch5irt.webr.test.ts',
      },
    ],
  },
  'irt:mixture': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 7.27: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7int.webr.test.ts',
      },
    ],
  },
  lca: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 10.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch10.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.10: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.22: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
    ],
  },
  'lca:lca': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 7.3: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.4: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.5: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
    ],
  },
  'lca:lpa': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 7.10: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.22: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 7.9: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch7.webr.test.ts',
      },
    ],
  },
  'lca:lcga': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 8.10: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch8.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 8.9: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch8.webr.test.ts',
      },
    ],
  },
  'lca:mlca': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 10.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch10.webr.test.ts',
      },
    ],
  },
  mixture: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 10.11: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch10mix.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 10.13: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch10mix.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 10.2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch10mix.webr.test.ts',
      },
    ],
  },
  quadml: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 11.3: the printed output (statmodel.com)',
        test: 'src/examples/mplus/quadml.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 3.17: the printed output (statmodel.com)',
        test: 'src/examples/mplus/quadml.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.4: the printed output (statmodel.com)',
        test: 'src/examples/mplus/quadml.webr.test.ts',
      },
    ],
  },
  'quadml:syntax': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 11.3: the printed output (statmodel.com)',
        test: 'src/examples/mplus/quadml.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 3.17: the printed output (statmodel.com)',
        test: 'src/examples/mplus/quadml.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.4: the printed output (statmodel.com)',
        test: 'src/examples/mplus/quadml.webr.test.ts',
      },
    ],
  },
  'quadml:model': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 6.6 drawn on the canvas: the printed output (statmodel.com)',
        test: 'src/rengine/quadmlCount.webr.test.ts',
      },
    ],
  },
  cbcomposites: {
    verified: [
      {
        citation:
          'Henseler, Yu, Schamberger, Hancock & Schuberth (2025), arXiv 2509.01292, Tables 1 and 2',
        test: 'src/examples/cards/composites.webr.test.ts',
      },
    ],
  },
  bsem: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 11.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/bsem.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 3.18: the printed output (statmodel.com)',
        test: 'src/examples/mplus/bsem.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.31: the printed output (statmodel.com)',
        test: 'src/examples/mplus/bsem.test.ts',
      },
    ],
  },
  'bsem:blavaan': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 11.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/bsem.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 3.18: the printed output (statmodel.com)',
        test: 'src/examples/mplus/bsem.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.31: the printed output (statmodel.com)',
        test: 'src/examples/mplus/bsem.test.ts',
      },
    ],
  },
  minsample: {
    verified: [
      {
        citation: 'Kock & Hadaya (2018): z(0.95) + z(0.80) = 2.486, n_min > (z / |β_min|)²',
        test: 'src/examples/cards/model.webr.test.ts',
      },
    ],
  },
  mc: {
    verified: [
      {
        citation:
          'Flora & Curran (2004): full WLS, mean loading and factor correlation, and χ² rejection of the true model, Models 3 and 4, normal y*',
        test: 'src/examples/packages.webr.test.ts',
      },
      {
        citation:
          'Franke & Sarstedt (2019), Tables I and II, loadings .71, φ = .85, three items, N = 100 / 500: PHI.85 .04 / .04, PHI.90 .13 / .45, PHI1 .73 / 1; HTMT.85 (heuristic) .46 / .47, HTMT.90 .74 / .94; FL1 .06 / 0',
        test: 'src/examples/packages.webr.test.ts',
      },
      {
        citation:
          'Franke & Sarstedt (2019), Tables I and II, loadings .85 / .71, φ = .9, three items, N = 100 / 500: PHI1 .67 / 1, PHI.90 .03 / .05; FL1 (heuristic) .17 / .03, FL2 0 / 0; HTMT.90 .48 / .49',
        test: 'src/examples/packages.webr.test.ts',
      },
    ],
  },
  lmm: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 6.12: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6random.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 9.14: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch9random.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 9.16: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch9.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 15.25: three-level intercept-only model (printed, SPSS MIXED)',
        test: 'src/rengine/tabachnickMultilevel.webr.test.ts',
      },
    ],
  },
  'lmm:waldVariances': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 15.25: estimates of covariance parameters (printed, SPSS MIXED)',
        test: 'src/rengine/tabachnickMultilevel.webr.test.ts',
      },
    ],
  },
  glmm: {
    verified: [
      {
        citation:
          'McNeish, Stapleton & Silverman (2017), Psychological Methods 22(1), Table 7 (printed, SAS: PROC GENMOD and GLIMMIX)',
        test: 'src/examples/mcneish2017.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 6.6: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6glmm.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 6.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6glmm.webr.test.ts',
      },
    ],
  },
  'glmm:negbin': {
    verified: [
      {
        citation:
          'Brooks et al. (2017), The R Journal 9(2), 378–400: the AICtab of the salamander models fitted by the card’s glmmTMB engine: df 8, 16, 17 and 30 of pm0 (Poisson), nbm2 (negative binomial, species × mining), nbdm2 (with a dispersion model) and zinbm3 (zero-inflated, species × mining in both parts), and their AIC differences (nbm2 0.48, nbdm2 1.99, zinbm3 6.80, pm0 330 against the best model) (added 2026-12-24)',
        test: 'src/rengine/glmm.webr.test.ts',
      },
    ],
    alternatives:
      'nbinom2 (variance μ + μ²/θ; glmmTMB, GLMMadaptive) or nbinom1 (variance μ(1 + α); glmmTMB only).',
  },
  'glmm:compois': {
    verified: [
      {
        citation:
          'Brooks et al. (2017), The R Journal 9(2), 378–400: cmpm2, glmmTMB(count ~ spp * mined + (1|site), family = compois), the best model of their AICtab (16 df), fitted by the card’s glmmTMB engine, with the other models’ AIC differences against it (nbm2 0.48, nbdm2 1.99, zinbm3 6.80, pm0 330) (added 2026-12-24)',
        test: 'src/rengine/glmm.webr.test.ts',
      },
    ],
  },
  'glmm:zinb': {
    verified: [
      {
        citation:
          'Brooks et al. (2017), The R Journal 9(2), the summary of glmmTMB(count ~ mined + (1|site), zi = ~mined, disp = ~DOY, Salamanders, family = nbinom2): AIC, BIC, log-likelihood, residual df, the site variance and every coefficient and SE of the count, zero-inflation and dispersion models to the printed digits (glmmTMB engine) (added 2026-12-23)',
        test: 'src/rengine/glmm.webr.test.ts',
      },
    ],
  },
  'glmm:glmmTMB': {
    verified: [
      {
        citation:
          'Brooks et al. (2017), The R Journal 9(2): the salamander model’s printed summary, fitted by the card’s glmmTMB engine (added 2026-12-23)',
        test: 'src/rengine/glmm.webr.test.ts',
      },
    ],
  },
  'glmm:dispersion': {
    verified: [
      {
        citation:
          'Brooks et al. (2017), The R Journal 9(2): the dispersion model of the salamander counts, log θ = 0.0278 (SE 0.3177) − 0.3947 (SE 0.1537) DOY, as printed (added 2026-12-23)',
        test: 'src/rengine/glmm.webr.test.ts',
      },
    ],
  },
  'glmm:poisson': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 6.6: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6glmm.webr.test.ts',
      },
    ],
  },
  'glmm:zip': {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 6.7: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6glmm.webr.test.ts',
      },
    ],
  },
  growth: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 11.1: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch11.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 11.4: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch11.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 6.1: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch6.webr.test.ts',
      },
      {
        citation:
          'Hancock, Harring & Lawrence (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., ch. 8, p. 317 (linear growth of 1,000 girls’ math proficiency, EQS/LISREL with N − 1, on data with the printed moments exactly): the growth factors’ means, variances and covariance and all five z values (variances within 1 part in 2,000, a convergence difference; z ±.002), SRMR .010 over the covariances, the RMSEA interval .000 to .056. The printed RMSEA .027 is not reproduced (.026 by every convention) (added 2026-12-20)',
        test: 'src/examples/hancockHarring2013.webr.test.ts',
      },
    ],
  },
  gmm: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 8.1: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch8.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 8.2: the printed output (statmodel.com)',
        test: 'src/examples/mplus/ch8.webr.test.ts',
      },
    ],
  },
  dsem: {
    verified: [
      {
        citation: 'Mplus User’s Guide, example 6.26: the printed output (statmodel.com)',
        test: 'src/examples/mplus/dsem.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 6.26b: the printed output (statmodel.com)',
        test: 'src/examples/mplus/dsem.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 6.27: the printed output (statmodel.com)',
        test: 'src/examples/mplus/dsem.test.ts',
      },
    ],
  },
  'model:pls': {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R, chapter 6 (printed)',
        test: 'src/examples/packages.webr.test.ts',
      },
      {
        citation: 'Hair et al. (2021), PLS-SEM Using R, chapters 4 and 6',
        test: 'src/rengine/published.webr.test.ts',
      },
      {
        citation: 'Monecke & Leisch (2012), Journal of Statistical Software 48(3)',
        test: 'src/rengine/published.webr.test.ts',
      },
      {
        citation:
          'Rigdon (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., Tables 3.3 to 3.5 (SmartPLS 2, path weighting, on data with Table 3.2’s moments exactly): Mode A and Mode B R², the four paths, each construct’s communality, the proxy correlations, every Mode B weight and every Mode A loading and weight, to the printed three decimals ±.0015 (the matrix is printed to three decimals); the built-in engine. The chapter’s PLS redundancies (.207, .312; .229, .281) are not its stated product of communality and R² and are not reproduced',
        test: 'src/examples/rigdon2013.webr.test.ts',
      },
    ],
  },
  'model:plsApproach:PLS-PM': {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R, chapters 4 and 6, and Monecke & Leisch (2012), JSS 48(3): the default PLS path modelling approach (seminr, semPLS)',
        test: 'src/rengine/published.webr.test.ts',
      },
      {
        citation:
          'Rigdon (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., Tables 3.3 to 3.5 (SmartPLS 2, path weighting): Mode A and Mode B weights, loadings, paths and R², the built-in engine (linked 2026-12-21: the same checks as model:pls)',
        test: 'src/examples/rigdon2013.webr.test.ts',
      },
    ],
  },
  'model:miiv': {
    verified: [
      {
        citation: 'Bollen (1989), Structural Equations with Latent Variables, Table 4.3',
        test: 'src/examples/bollen.webr.test.ts',
      },
    ],
  },
  'model:process': {
    verified: [
      { citation: 'Hayes’s PROCESS for R, every model', test: 'src/rengine/cpa.webr.test.ts' },
      {
        citation: 'manymome’s SAM article: printed values',
        test: 'src/rengine/cpaSam.webr.test.ts',
      },
    ],
  },
  'builtin:pls': {
    verified: [
      {
        citation: 'Hair et al. (2021), PLS-SEM Using R, chapters 4 and 6',
        test: 'src/rengine/published.webr.test.ts',
      },
      {
        citation: 'Monecke & Leisch (2012), Journal of Statistical Software 48(3)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  // ---- 2026-12-19: Model-tab entries with published Mplus examples (linked to the entries in cards.ts)
  'model:cbsem:proxies': {
    verified: [
      {
        citation:
          'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., ch. 2, Table 2.2 (one factor of four indicators, N = 300, the printed correlation matrix): Mplus’s factor determinacy .940 and the standardised loadings .828, .841, .788, .752, on data with that correlation matrix exactly',
        test: 'src/rengine/brown2015determinacy.webr.test.ts',
      },
    ],
  },
  'model:cbsem:composites': {
    verified: [
      {
        citation:
          'Schuberth (2023), Psychological Methods 28(4), the Henseler–Ogasawara specification, in the University of Twente’s lavaan tutorial for confirmatory composite analysis (four composites of IT flexibility, IT-Flex.xlsx, N = 100, printed with lavaan 0.6-20): the app’s composites (lavaan <~) give the same fit, χ²(78) = 130.326, the six correlations between the composites (.635, .591, .390, .592, .496, .593) and ITCOMP’s standardised weights (.241, .019, .752, .193) to the printed digits',
        test: 'src/rengine/twente2026cca.webr.test.ts',
      },
    ],
  },
  'model:cbsem:estimator:WLSMV': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 5.2 (printed output): χ² (as Mplus computes it), df, every estimate and standard error',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation:
          'Mplus User’s Guide, example 5.16 (printed output): two groups, thresholds, scale factors, estimates and standard errors',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
    ],
    alternatives:
      'The test statistic as Mplus computes it or lavaan’s scaled-shifted one; standard errors as Mplus or lavaan 0.7; delta or theta parameterisation: all offered.',
  },
  'model:cbsem:estimator:MLR': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 9.6 (printed output, two-level): χ² scaled and unscaled, log-likelihood, every estimate and robust standard error',
        test: 'src/examples/mplus/ch9.webr.test.ts',
      },
      {
        citation:
          'Mplus User’s Guide, example 9.1a (printed output, two-level): estimates, robust standard errors, log-likelihood',
        test: 'src/examples/mplus/ch9.webr.test.ts',
      },
    ],
  },
  'model:cbsem:twolevel': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 9.6 (printed output): χ², log-likelihood, AIC, BIC, every estimate and standard error',
        test: 'src/examples/mplus/ch9.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 9.1a and 9.12 (printed output)',
        test: 'src/examples/mplus/ch9.webr.test.ts',
      },
    ],
  },
  'model:cbsem:multigroup': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 5.14 (printed output): χ², log-likelihood, AIC, BIC, every estimate and standard error in both groups',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 5.15 and 5.18 (printed output)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation:
          'Thompson & Green (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., ch. 5, Table 5.1 (day care vs home care, N = 200 each): χ² of each group’s CFA (10.78, 15.27), configural (26.05), strong invariance (37.10) and strong invariance with the F1 or F2 mean equal (48.68, 44.42), to the printed 2 decimals',
        test: 'src/examples/thompsonGreen.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 9, Tables 9.5 and 9.6 and p. 275 (calibration N = 602, validation N = 601, MLM): the configural model and loadings, intercepts and structural paths equal, χ², df, scaling factor, each group’s χ² contribution, CFI, RMSEA and SRMR, and the calibration baseline',
        test: 'src/examples/byrne.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 8, pp. 242–253 and Table 8.5 (SDQ-I, Australian N = 497 vs Nigerian N = 463 with missing answers, MLR and FIML): the eight models of the invariance sequence (χ², df, CFI, RMSEA to the printed digits) and the Nigerian latent means (estimate, SE, z)',
        test: 'src/examples/byrne.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 7, Table 7.8 (MBI, elementary N = 580 vs secondary N = 692, MLM): InvModel.1–6 (configural; loadings equal with the group-specific cross-loading and residual covariances kept free; equal residual covariances; equal structural variances and covariances): χ², df, CFI, RMSEA, SRMR and scaling factors to the printed digits',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'Found by Byrne ch. 7 (fixed 2026-12-20): a value given per group (c(0, NA)) under an invariance level was silently equated by lavaan, e.g. a cross-loading estimated in one group only became 0 in both under equal loadings (422 df instead of 421); per-group values now override the invariance level, and loadings can be given per group. Byrne’s scaled Δχ² column is not reproduced: exact Satorra–Bentler (2001) gives 57.308, 30.307, 21.626, 10.637, 12.124 where Table 7.8 prints 59.052, 30.595, 21.975, 5.356, 12.165; only two rows follow from the rounded scaling factors, and p. 217 computes 30.294 for the row the table prints as 30.595. Added for Byrne ch. 9 (2026-12-20): each group’s contribution to the χ² (Mplus’s contributions from each group), standard and scaled, in the fit table. Byrne’s scaled Δχ²(56) = 56.172 is not exact: the Satorra–Bentler (2001) difference from the printed models is 56.193. Found by Byrne ch. 8 (fixed 2026-12-20): (1) a latent mean free in a group while every intercept of its indicators is free there is unidentified, and lavaan fits it without a warning; the model check now refuses it (Byrne’s own explanation, more free intercepts than loadings, is not the cause: all of F1’s and F3’s intercepts were freed); (2) F ~ 0*1 in imported syntax was dropped as lavaan’s default, so with equal intercepts lavaan freed the means after the first group (965 df instead of Byrne’s 969); it is now kept. Not reproduced in ch. 8: SRMR of the equal-intercepts models (.124, book .128) and of the seven-released model (.0834, book .084); CFI of the 27-released model (.9198, book .919); Table 8.5 gives z −1.350 for F2, the text −1.372. Found by Thompson & Green (fixed 2026-12-19): a construct mean freed while the others are held equal was silently held equal too (lavaan ignores group.partial for latent means under group.equal = "means"). CFI uses lavaan’s baseline; the chapter recommends a null model with zero loadings and equal intercepts (Widaman & Thompson 2003), not offered.',
  },
  'model:cbsem:esem': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 5.24 (printed output): χ², log-likelihood, rotated loadings and their standard errors',
        test: 'src/examples/mplus/ch5efa.webr.test.ts',
      },
      {
        citation: 'Mplus User’s Guide, example 4.1 part 2 and 5.25 (printed output)',
        test: 'src/examples/mplus/ch5efa.webr.test.ts',
      },
    ],
  },
  'model:missing:mi': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 11.5 and 11.6 (printed output): the pooled estimates, within Monte Carlo error of the imputations',
        test: 'src/examples/mplus/ch11.webr.test.ts',
      },
    ],
  },
  equivalent: {
    verified: [
      {
        citation:
          'Hershberger & Marcoulides (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., ch. 1, pp. 6–8 and Figure 1.1: from the chain V1 → V2 → V3 the replacing rules give the chapter’s Models 2 and 3 (and no collider), and each model’s printed ML estimates (.470, .361, 2.000, 1.358, 1.265; .522, .433, 1.509, 1.518; .522, .361, 1.800, 1.509, 1.265) and the implied covariance .339 are reproduced by the built-in engine (added 2026-12-20)',
        test: 'src/model/hershberger2013.test.ts',
      },
    ],
  },
  'model:interaction:product': {
    verified: [
      {
        citation:
          'Marsh, Wen, Hau & Nagengast (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., ch. 7: the unconstrained product-indicator models from Appendices A and C (LISREL, N − 1): interaction γ .429, .319, .137, φ .951, 1.106, 1.223, standardised .423, .338, .153 and Wen, Marsh & Hau’s appropriately standardised interaction .142 (Eq. 7.17, shown under each product-indicator interaction); quadratic γ .391 (SE .028, z 14.20) and −.164 (SE .023, z −7.21), R² .399. The chapter’s quadratic fit (χ² 79.4 on 37 df) belongs to another model than Appendix C’s (24 df) and is not checked (added 2026-12-20)',
        test: 'src/examples/marsh2013.webr.test.ts',
      },
    ],
    alternatives:
      'The usual standardised interaction (the Std. column) standardises the product factor itself; the appropriately standardised one (Wen, Marsh & Hau 2010) is the effect of the product of the standardised factors. Both are shown.',
  },
  'model:interaction:lms': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 5.13 (printed output): the estimates of the latent interaction model (LMS)',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
    ],
  },
  'model:cbsem:means': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 3.11 and 5.1 (printed output): intercepts, means and their standard errors',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Table 3.5 and Figure 4.3 (Mplus, intercepts free): 54 free parameters, log-likelihood −6562.678, AIC 13233.356, BIC 13426.661, and SRMR with the means (.045; .070 where it is .073 without them)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
  },
  // ---- 2026-12-19: NIST Statistical Reference Datasets (certified, computed in multiple precision)
  anova: {
    verified: [
      {
        citation:
          'NIST StRD, SiRstv and AtmWtAg (certified ANOVA tables): one-way sums of squares, mean squares, F, R² and residual SD to 7 significant digits',
        test: 'src/rengine/nist.webr.test.ts',
      },
      {
        citation:
          'NIST/SEMATECH e-Handbook 1.3.5.10 (GEAR): Levene’s test based on the median, W = 1.70591 on 9 and 90 df (5 significant digits; the handbook’s 6th differs from car::leveneTest too)',
        test: 'src/rengine/nistHandbook.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 6.1, 6.4 and 6.5: ANCOVA with a pretest covariate (SPSS GLM, type III): treatment SS 366.201, F 6.126; covariate SS 137.895; error SS 149.439 on 5 df; and the ANOVA without it (SS 432.889, F 4.52), every printed digit',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Example 6.1 and Table 6.1: Kruskal–Wallis H = .771, large-sample p .68 and exact p .7108 over 252,252 rank splits, every printed digit',
        test: 'src/examples/hollander.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Example 6.2 and Table 6.6 (Hundal’s output data, with ties): the Jonckheere–Terpstra J = 79, E0(J) = 54, the ties-corrected variance 150.29, J* = 2.04 with P .0207, and the exact P .0231 of the untied null distribution (pJCK); the exact P given the ties (.0210) checked against complete enumeration on smaller data (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
      {
        citation:
          'NIST/SEMATECH e-Handbook 1.3.5.7 (GEAR): Bartlett’s T = 20.78580 on 9 df (6 significant digits; R’s bartlett.test gives 20.785873)',
        test: 'src/rengine/nistHandbook.webr.test.ts',
      },
      {
        citation:
          'Howell (2010), Table 16.6 (maternal adaptation, three groups): SS group 226.932, SS error 1845.993, MS error 20.511, F 5.53; the mean-centred Levene test as SPSS prints it (p. 434)',
        test: 'src/examples/howell.webr.test.ts',
      },
    ],
    alternatives:
      'Levene: median-centred (Brown–Forsythe; NIST, car default) or mean-centred (Levene 1960; SPSS) (option added 2026-12-21); Bartlett’s test (NIST 1.3.5.7) next to it when every cell has two cases (added 2026-12-21). Kruskal–Wallis: χ² p always, exact p on request (one factor; enumerated up to a million rank splits, added 2026-12-21). Jonckheere–Terpstra test of ordered alternatives on request (one factor; added 2026-12-21): J* with the ties-corrected variance, the exact p given the ties, and with ties also the exact p of the untied tables, which Hollander, Wolfe & Chicken’s pJCK and printed tables use.',
  },
  manova: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 7.1, 7.4 and 7.5: two-way MANOVA (treatment × disability, three per cell): Pillai, Wilks, Hotelling–Lawley and Roy for every term to SAS’s 8 decimals, F, df and p as SPSS GLM prints them; type III and type I (equal cell sizes: the same)',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'Type III (SPSS and SAS GLM’s default; car::Anova SSCP matrices, own test statistics checked against summary.manova and car) and type I (summary.manova) both offered, added 2026-12-19; earlier cards stay type I. Not offered: McKeon’s F for the Hotelling–Lawley trace (SAS; the app gives SPSS’s and R’s), stepdown analysis (Roy–Bargmann).',
  },
  fimix: {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 5: FIMIX-PLS of the extended corporate reputation model on the 336 complete cases, the one-segment solution of Exhibit 5.10 (LnL −1,406.86, 17 parameters, AIC 2,847.72, AIC3 2,864.72, AIC4 2,881.72, BIC 2,912.61, CAIC 2,929.61, MDL5 3,308.18) with the card’s SmartPLS conventions, and Exhibit 5.15’s full-data paths (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'Conventions: flexmix (default; scores standardised with n − 1, error variances Σwr² / mean(w) / (n − p)) or as SmartPLS 3 (scores standardised with n, the weighted ML error variance Σwr² / Σw of Hahn et al.’s M-step); flexmix’s give LnL −1,404.89 for the printed −1,406.86. Solutions with two or more segments start at random (the book says readers’ values will differ) and are not compared; their criteria use the same formulas, which reproduce every value of Exhibit 5.10 from its LnL with (K − 1) + 17K parameters.',
  },
  mga: {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 4: SmartPLS 3’s MICOM and permutation test of the extended corporate reputation model by service type, Exhibit 4.11 (c, e.g. QUAL .961, PERF .979), Exhibit 4.12 (mean differences, e.g. ATTR −.064; log variance ratios, e.g. CSOR −.106) and Exhibit 4.14 (both groups’ 13 path coefficients, e.g. CUSA → CUSL .599 and .440), with the card’s “as SmartPLS 3” conventions (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'Conventions: cSEM (default; missing values replaced by the overall means, each group standardised separately for MICOM step 2, variances divided by n − 1) or as SmartPLS 3 (missing values replaced by each group’s means, step 2 on the pooled data standardised as a whole, step 3 variances divided by n). The book does not state these conventions; they are the ones that reproduce its printed output (cSEM’s give LIKE → CUSL .204 and .425 for the printed .205 and .424, and variance differences .0035 larger). Permutation p-values are random and not compared.',
  },
  cta: {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 3, Exhibit 3.8: SmartPLS 3’s CTA-PLS of CSOR, PERF and QUAL on the corporate reputation data, the tetrad values (e.g. CSOR τ1234 −.148, QUAL τ1235 .483) with the covariances divided by N, and its intervals as the bootstrap mean ± z(1 − α/2m)·SE (z 2.327 for 5 tetrads, 2.808 for 20 at α = .10) (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'Covariances divided by N − 1 (default) or N (as SmartPLS 3); intervals bias-corrected percentile (Efron 1987, default) or the bootstrap mean ± z·SE (as SmartPLS 3, which centres on the estimate plus the bias, the opposite of a bias correction). SmartPLS chooses its non-redundant tetrads by an undocumented rule (Exhibit 3.8 lists τ1243 and τ1352 for five indicators where a rank-based choice keeps others), so the test compares the tetrads both lists contain; seminrExtras’ assess_cta keeps two tetrads of every four indicators with percentile intervals and BH-adjusted p-values instead.',
  },
  discrim: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 9.1, 9.3 and 9.4: small-sample discriminant analysis (three groups, four predictors): eigenvalues, canonical correlations, adjusted canonical correlation and its standard error, Wilks’ λ with Bartlett’s χ² (SPSS) and Rao’s F (SAS), standardized coefficients, structure matrix, centroids, Fisher’s classification functions and the classification table, every printed digit',
        test: 'src/rengine/multivariate.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), section 9.7, Tables 9.6 and 9.8 (SAS DISCRIM, 456 women): canonical and adjusted canonical correlations with standard errors, likelihood ratios and Rao’s F, univariate F, pooled within canonical structure, class means on the canonical variables, Box’s χ² 50.753826 on 20 df, and the quadratic classification with proportional priors, resubstitution and leave-one-out, every count',
        test: 'src/rengine/multivariate.webr.test.ts',
      },
    ],
    alternatives:
      'Priors equal (SPSS’s default) or proportional; classification linear (pooled covariance matrix) or quadratic (SAS POOL = NO); resubstitution and leave-one-out. Bartlett’s χ² (SPSS) and Rao’s F (SAS) both shown. Not offered: stepwise entry (SPSS’s Wilks’ λ, Mahalanobis or Rao’s V criteria), Box’s F approximation (SPSS prints F; SAS and the app χ²), separate-groups covariance in SPSS’s sense (it changes only the classification, which the quadratic rule covers).',
  },
  cancorr: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 12.1 and 12.5 (SPSS CANCORR, eight cases): the correlations between the sets, canonical correlations, Wilks’ λ with Bartlett’s χ², standardized and raw coefficients, loadings, cross loadings and the redundancy analysis, every printed digit',
        test: 'src/rengine/multivariate.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), section 12.6, Tables 12.10 to 12.13 (SAS CANCORR, 459 women, the book’s log transforms): canonical correlations, Lawley’s adjusted correlations (the two SAS prints), standard errors, likelihood ratios with Rao’s F and its df, the canonical structure of both sets, the redundancy analysis, and the raw coefficients to SAS’s 10 digits',
        test: 'src/rengine/multivariate.webr.test.ts',
      },
    ],
    alternatives:
      'Bartlett’s χ² (SPSS) and Rao’s F (SAS) both shown. Adjusted canonical correlations: Lawley’s one-step correction, blank where it exceeds the unadjusted or previous adjusted value (SAS’s documented rule); SAS also leaves T&F’s third and fourth correlations (.089, .034) blank by an undocumented rule, where the app shows Lawley’s values. Not offered: tests of each pair by itself (no standard test exists; T&F 12.5.1), rotation of the canonical variates.',
  },
  arima: {
    verified: [
      {
        citation:
          'NIST/SEMATECH e-Handbook of Statistical Methods, section 6.4.4.10 (Box–Jenkins analysis of seasonal data, Series G, the airline model ARIMA(0,1,1)(0,1,1)12 of log passengers): MA −0.4018 (SE .0896), seasonal MA −0.5569 (.0731), residual SD .0367, log-likelihood 244.7, AIC −483.4, Box–Ljung Q 29.4935 on 28 df, every printed digit; the first forecast 450.7261 and all 24 forecast limits (rebuilt with NIST’s z = 1.645, within one unit of the last printed digit)',
        test: 'src/rengine/timeseries.webr.test.ts',
      },
    ],
    alternatives:
      'Estimation: exact ML started from conditional sums of squares (R’s default), ML, or CSS. Forecasts of a logged series: median exp(μ) or mean exp(μ + SE²/2) with each step’s own forecast variance; NIST’s later point forecasts add half the one-step variance at every horizon (reproduced in the test, not offered), and its limits use z = 1.645 where the card uses the exact quantile. Not reproduced: NIST 6.4.4.9 (Series F, AR(2), Dataplot, method unstated): R’s CSS, ML and CSS-ML give φ1 −.340 to −.341 against the printed −.3198. Tabachnick & Fidell’s chapter 18 (time series) is an online chapter not available here, so its examples are not checked. Not offered: automatic order selection, transfer-function (dynamic regression) models with lags of the input, forecasts with interventions (they need the interventions’ future values).',
  },
  loglinear: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 16.1, 16.10 and 16.11 (SPSS HILOGLINEAR and GENLOG, 3 × 2 × 2 table of 155): tests of the K-way and higher-order effects and of the K-way effects, the partial associations, and the saturated model’s parameters in effect coding (HILOGLINEAR) and dummy coding (GENLOG), to the printed digits; the iterated rows within .006 (see alternatives)',
        test: 'src/rengine/multivariate.webr.test.ts',
      },
      {
        citation:
          'Tabachnick & Fidell (2013), section 16.6, Tables 16.14, 16.17 and 16.18 (SPSS HILOGLINEAR and LOGLINEAR, five yes/no items, 434 therapists): K-way and higher-order tests for K ≤ 3, the K-way tests, the 25 partial associations within .0025, the selected model of eight two-way terms (LR χ² 24.549 on 18 df), and its LOGLINEAR parameters to 10 digits',
        test: 'src/rengine/multivariate.webr.test.ts',
      },
    ],
    alternatives:
      'Fitted to convergence only. SPSS HILOGLINEAR stops its iterative proportional fitting early by default (CONVERGE .25 and a cycle limit), so its printed tests of models without a closed form differ: by up to .006 in the small example, and in the large example for the four- and five-way rows and four-way partials (.295 printed against a converged .001), and in Table 16.17’s expected counts and Pearson χ² (22.014 printed, 21.987 converged); SPSS’s stopping rule could not be reproduced exactly, so no “as SPSS” option. Parameter coding: effect (HILOGLINEAR, LOGLINEAR) or dummy against the last category (GENLOG). Delta added to the cells for the saturated parameters: 0.5 (SPSS’s default) or any value 0–1. Not offered: stepwise backward elimination (T&F show it; the screening and partial tests give the same information), logit models with a response factor, structural zeros.',
  },
  'rmanova:emmeans': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), section 8.5.2 (profile analysis of Table 8.1, SPSS MANOVA, SPSS GLM and SAS GLM): the single contrasts against their own error on 12 df, DANCE belly dancers against the others F 144.00 (SS 120.000, error MS .83333) and active against sedentary activities for belly dancers F 16.98, as SPSS MANOVA prints them',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'The multivariate model (each contrast its own error) is afex’s default and SPSS MANOVA’s for single contrasts; the univariate model (pooled error, sphericity assumed) is offered as the error term. SPSS and SAS GLM fitted to one group at a time give the one-group values (simple effect F 7.66, contrast F 15.365), which the card does not offer: they discard the other groups’ information.',
  },
  'rmanova:emmeans:univariate': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), section 8.5.2 (profile analysis of Table 8.1, SPSS MANOVA, SPSS GLM and SAS GLM), section 8.5.2.2: activity at each occupation against the pooled subject-by-activity error, belly dancers F 10.71 on 3 and 36 df (SPSS MANOVA’s averaged test)',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'The multivariate (Wald) test of the same simple effect is F 17.17 on 3 and 12 df; the book does not print it.',
  },
  'rmanova:emmeans:contrastsBy': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), section 8.5.2 (profile analysis of Table 8.1, SPSS MANOVA, SPSS GLM and SAS GLM), sections 8.5.2.1–8.5.2.2: belly dancers against the others at each activity (DANCE: F 144.00, error MS .83333 on 12 df) and active against sedentary at each occupation (belly dancers: F 16.98 on 1 and 12 df)',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
  },
  'rmanova:emmeans:interaction': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), section 8.5.2 (profile analysis of Table 8.1, SPSS MANOVA, SPSS GLM and SAS GLM), section 8.5.2.3 and Table 8.11: belly dancers against the others by active against sedentary, F 15.21 on 1 and 12 df (SPSS MANOVA)',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'The book gives 15.37 for SPSS and SAS GLM, the value of the belly dancers’ one-group contrast (15.365) repeated: the interaction contrast of the multivariate model is t² = 3.900² = 15.21 in every program.',
  },
  rmanova: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 8.1, 8.4 and 8.5 (SPSS MANOVA and GLM): profile analysis of three groups × four activities: levels test SS 172.900, F 44.145, error SS 23.500 on 12 df; flatness and parallelism by Pillai, Wilks, Hotelling–Lawley and Roy, every printed digit',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Example 7.1 and Table 7.1: Friedman’s S with tied ranks (2808/252 = 11.14) and p .0039; the book’s p comes from S rounded to 11.1 (.0038 from the exact S)',
        test: 'src/examples/hollander.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Example 7.2 and Table 7.5 (cotton strength, 5 levels in 3 blocks): Page’s L = 158, E0(L) = 135, var0(L) = 75, L* = 2.66 with P .0039 (from L* rounded; .00396 from 23/√75), and the exact critical value P0(L ≥ 155) = .0097 (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Within effects: univariate tests with Greenhouse–Geisser and Huynh–Feldt corrections, and the multivariate approach (profile analysis; one within factor, added 2026-12-19) side by side, as SPSS and SAS print them. Page’s test of ordered alternatives on request (one within factor, no between factor; normal and exact p, added 2026-12-21). With fewer subjects than levels Mauchly’s test, the corrections and the multivariate tests are left out with a warning (before 2026-12-21 the card failed). Not yet: multivariate tests with several within or between factors; the univariate within tests themselves are not printed in the book (checked against R only).',
  },
  km: {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Tables 11.1 and 11.5 (SPSS KM): survival and its Greenwood standard error at every event time in both groups, events, medians 3 and 10, log-rank χ² 3.747 (p .053), every printed digit',
        test: 'src/rengine/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'Median CI: from the pointwise interval of the curve (Brookmeyer–Crowley, survfit); SPSS prints median ± 1.96·SE instead (control 0.434 to 5.566), not offered. The restricted mean survival time (SPSS’s Mean) is not offered.',
  },
  sempower: {
    verified: [
      {
        citation:
          'Hancock & French (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., Table 4.1: the N the α = .05 test of not-close fit (ε0 = .05) needs for power .70, .80 and .90 at ε1 = .00, .02 and .04, and Table 4.2’s df = 1 column (the noncentrality for power .10 to .95: 7.85 at .80), every printed N for df 5 to 250 (eleven rows) except the column ε1 = .04, power .90 from df 70 on, where the book is wrong (df 70: 1,236 printed, 1,436 by MacCallum, Browne & Sugawara’s formula; df 250: 450 for 511)',
        test: 'src/rengine/power.webr.test.ts',
      },
    ],
    alternatives:
      'The test of close fit (H0: ε ≤ ε0) or of not-close fit (H0: ε ≥ ε0, Hancock & Freeman 2001); N from the noncentral χ² with (N − 1) df ε², as MacCallum et al. (1996) and semTools; Preacher & Coffman’s online utility gives one more case in some settings (df 8, ε1 .02, power .80: 1,182 against 1,181).',
  },
  explore: {
    verified: [
      {
        citation:
          'NIST StRD univariate summary statistics (Michelso, Mavro, Lew, PiDigits, NumAcc4; certified): n, mean to 12 digits and SD (divisor n − 1) to 9 digits, 8 for NumAcc4 where the inputs themselves are not exact in binary',
        test: 'src/rengine/nist.webr.test.ts',
      },
      {
        citation:
          'Finney & DiStefano (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., Table 11.1 (two self-esteem items, N = 120, cases from Table 11.3): skewness −.812 and −.514, kurtosis .154 and −.726, every printed digit (SPSS’s G1 and G2, psych type 2)',
        test: 'src/rengine/finneyDistefano.webr.test.ts',
      },
    ],
    alternatives:
      'Verified: n, mean, SD, and skewness and kurtosis (psych type 2 = SPSS’s and SAS’s G1 and G2; types 1 and 3, the moment and MINITAB/BMDP forms, differ: −.802 and −.792 for the same item). Quantiles (types 6 and 7) are checked against R only.',
  },
  ttest: {
    verified: [
      {
        citation:
          'NIST/SEMATECH e-Handbook 1.3.5.3 (AUTO83B): Student two-sample T = −12.62059 on 326 df, pooled SD 6.34260, each sample’s n, mean, SD and SE, to every printed digit',
        test: 'src/rengine/nistHandbook.webr.test.ts',
      },
    ],
  },
  'ttest:independent': {
    verified: [
      {
        citation:
          'NIST/SEMATECH e-Handbook 1.3.5.3 (AUTO83B): Student two-sample T = −12.62059 on 326 df, pooled SD 6.34260, to every printed digit',
        test: 'src/rengine/nistHandbook.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Examples 4.1, 4.3 and 4.4 (Table 4.1, chorioamnion permeability, 10 and 5 tissues): the rank-sum test’s exact P .2544 two-sided and .127 one-sided, the large-sample W* = −1.225 with P .110 (no continuity correction), the Hodges–Lehmann estimate −.305 and the exact 96% interval (−.76, .15) (sign as the book’s Y − X) (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
      {
        citation:
          'Howell (2010), Table 16.6 and the SPSS output on p. 434 (maternal adaptation, two pairs of groups): the mean-centred Levene F .440 (p .510) and 2.885 (.094), Student t −2.518 and 3.154, Welch t −2.512 and 2.997 on 53.005 and 44.664 df, every printed digit (added 2026-12-21)',
        test: 'src/examples/howell.webr.test.ts',
      },
    ],
    alternatives:
      'Student and Welch both offered (textbook choice). Verified independently: Student, Welch (statistic and df), Levene mean-centred (SPSS) and Mann–Whitney (exact and large-sample, Hodges–Lehmann); Cohen’s d and the median-centred Levene (its two-sample form) still against R only. Levene: median-centred (Brown–Forsythe, default) or mean-centred (SPSS) (option added 2026-12-21). Rank test p: continuity-corrected normal (R’s exact = FALSE, the default), uncorrected (Hollander, Wolfe & Chicken; SPSS) or exact (options added 2026-12-21).',
  },
  'ttest:one': {
    verified: [
      {
        citation:
          'NIST/SEMATECH e-Handbook 1.3.5.2 (ZARR13): T against 5 (2611.284, 6 significant digits; the handbook’s 7th digit differs from R’s too), 194 df, 95% CI (9.258242, 9.264679) to every printed digit',
        test: 'src/rengine/nistHandbook.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Examples 3.1, 3.3 and 3.4 (Table 3.1, Hamilton scale, 9 patients; the differences against 0): Wilcoxon’s signed-rank test, exact one-sided P .02 (two-sided twice that), the Hodges–Lehmann estimate −.460 and the exact 96% interval (−.786, −.010) (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Verified independently: Student t and CI, and Wilcoxon’s signed-rank test with the Hodges–Lehmann estimate. Cohen’s d still against R only.',
  },
  pwr: {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): the N per group or in all, as the card reports it, for six of the nine tests (below)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
    alternatives:
      'Verified: two means, ANOVA, two proportions, r, χ², f². One-sample and paired t and one proportion still against pwr only.',
  },
  'pwr:t2': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): N per group for d = .2, .5, .8 (393, 64, 26) within 1',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:anova': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): N per group for f = .10, .25, .40 with 2–7 groups, within 1',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:p2': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): N per group for h = .2, .5, .8 (392, 63, 25) within 1',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'model:hocApproach:repeated': {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 2: corporate reputation (REPU) as a reflective-reflective higher-order construct of COMP and LIKE by repeated indicators, REPU → LIKE .914 and → COMP .891, QUAL → REPU .444, REPU → CUSA .527, R² REPU .715, CUSL .543; and as a formed construct by the extended repeated-indicators approach, total effects COMP .522, LIKE .583, VIFs COMP 2.719, LIKE 2.296 (seminr and cSEM) (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
      {
        citation:
          'Sarstedt, Hair, Cheah, Becker & Ringle (2019), Australasian Marketing Journal 27(3), 197–211: the reputation model on the Malaysian sample (N = 347), reflective-reflective by repeated indicators (Fig. 6, Tables 3–4, A2: paths, R², REPU loadings .897/.927, eq. 7 weights .503/.592, REPU α .799, ρA .814, ρC .908, AVE .832 and HTMT .613/.722 from the dimensions’ scores) and reflective-formative by extended repeated indicators (Fig. 8, Table A2: weights LIKE .867, COMP .157, total effects, REPU → CUSL .355; the text’s .320 is a slip), seminr and cSEM (added 2026-12-24)',
        test: 'src/rengine/sarstedt2019.webr.test.ts',
      },
    ],
    alternatives:
      'The construct either forms from its dimensions (dimensions → construct, the default) or is reflected in them (construct → dimensions); the inspector offers both under repeated indicators. Paths into the dimensions (the extended approach) are allowed; dimensions as predictors of other constructs are refused. The two-stage approaches (disjoint, embedded) are separate options.',
  },
  'guidedinvariance:continuous': {
    verified: [
      {
        citation:
          'Brown (2015), Confirmatory Factor Analysis for Applied Research (2nd ed.), ch. 7, Table 7.11: DSM-5 major depression in women and men (n = 375 each), one factor of nine items with the M1–M2 residual covariance, ML with the Wishart likelihood: configural χ²(52) 98.91, RMSEA .049 (.034–.064), close-fit p .52, CFI .96, TLI .95; metric 102.84 (Δχ²(8) 3.93); scalar 115.31 (Δ 12.47); strict 125.02 (Δχ²(9) 9.71); equal factor variances 116.44 (Δ 1.13) and latent means 118.35 (Δ 1.91), on data rebuilt to the book’s moments (added 2026-12-24)',
        test: 'src/rengine/brownInvariance.webr.test.ts',
      },
    ],
    alternatives:
      'χ² from N (lavaan’s default) or from N − 1 (the Wishart likelihood, as LISREL, EQS and Amos, and Brown’s printed values); population heterogeneity (equal factor variances, then equal latent means) on the scalar model, or latent means compared by Wald tests only. The scalar model’s printed RMSEA (.046) does not follow from its own χ²(68) 115.31 (it gives .043). SRMR is not compared: Mplus defines the multigroup SRMR differently from lavaan.',
  },
  'model:hocApproach:two_stage': {
    verified: [
      {
        citation:
          'Sarstedt, Hair, Cheah, Becker & Ringle (2019), Australasian Marketing Journal 27(3), 197–211: the disjoint two-stage approach (Figs. 7 and 9, Table A2): reflective-reflective REPU loadings .904/.923, α .802, ρA .808, ρC .910, AVE .834 and the structural estimates; reflective-formative weights COMP .386, LIKE .700 and the structural estimates (seminr) (added 2026-12-24)',
        test: 'src/rengine/sarstedt2019.webr.test.ts',
      },
    ],
    alternatives:
      'Disjoint two-stage (seminr, cSEM), embedded two-stage (cSEM) or repeated indicators. cSEM weights a composite second-order construct by Mode B in its second stage whatever its mode, so a Mode A or sum-score one is refused there (choose seminr). Under repeated indicators a reflective second-order construct’s reliability, AVE and HTMT come from its dimensions’ scores (Sarstedt et al. 2019), not from the repeated items.',
  },
  'model:ipma': {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 3, Exhibits 3.28 and 3.30: IPMA of the extended corporate reputation model for CUSL (SmartPLS 3, indicators rescaled from 1-7): construct performances PERF 63.616 to CUSA 74.004 and CUSL 72.377, QUAL’s indicator importances .051 to .091 and performances 56.202 to 68.023, qual_4’s negative weight flagged (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'Rescaling bounds: the theoretical scale minimum and maximum (as SmartPLS and the book), or each indicator’s observed range. The book prints QUAL’s performance as 64.228; the converged estimate is 64.226 (cSEM at every tolerance, and from the book’s own printed weights and indicator performances).',
  },
  'builtin:ipma': {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 3, Exhibits 3.28 and 3.30: IPMA of the extended corporate reputation model for CUSL (SmartPLS 3, indicators rescaled from 1-7): construct performances PERF 63.616 to CUSA 74.004 and CUSL 72.377, QUAL’s indicator importances .051 to .091 and performances 56.202 to 68.023, qual_4’s negative weight flagged (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  'model:pls:interaction': {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R, section 8.7: switching costs moderating CUSA → CUSL by the two-stage approach, CUSA → CUSL .467 and CUSA × SC → CUSL −.071, SC’s HTMT with COMP .850 and LIKE .802 (seminr) (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'seminr’s two-stage (the default), orthogonalising and product-indicator terms. cSEM has no two-stage approach: it forms the product of the construct scores within its own estimation (.approach_nl = "sequential"), giving .465 and −.0715 on the same example; the app labels its terms "cSEM (products of scores)" and the methods text says it is not the two-stage approach.',
  },
  'builtin:interaction': {
    verified: [
      {
        citation:
          'Hair et al. (2021), PLS-SEM Using R, section 8.7: the two-stage interaction CUSA × SC → CUSL −.071 and CUSA → CUSL .467, the built-in engine (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  'model:cbsem:reliability': {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in SEM, 2nd ed., ch. 4, EQS output p. 127: “reliability coefficient rho” .891 of the sum of all eight indicators under the three-factor model, the app’s total ω (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'Each factor’s ω and α (semTools::compRelSEM) and the total ω (new: EQS’s ρ). The per-factor values are checked against semTools only. EQS’s greatest lower bound (.913) is the exact one; psych’s factor-analytic glb (the scale-reliability card) gives .898 on the same matrix, and the exact one needs Rcsdp, which the app does not carry.',
  },
  'builtin:cbsem': {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, Tables 3.5–3.6 (ML: χ² 159.112, baseline 1703.155, CFI .961, TLI .953, RMSEA .049 and its interval and close-fit p, every estimate), Figure 4.3 (ML χ² 695.719; MLM, Satorra–Bentler as Mplus 588.869, scaling factor 1.181) and Table 6.2, the built-in engine on the book’s data (added 2026-12-21)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'This source covers ML and MLM. The built-in MLMV, MLR, GLS and ULS are checked against lavaan only. The built-in engine estimates no mean structure and gives expected-information standard errors (Byrne prints the observed), as the app says when it is chosen.',
  },
  'endo:iv': {
    verified: [
      {
        citation:
          'Heiss (2020), Using R for Introductory Econometrics, 2nd ed., chapter 15, the printed output of Wooldridge’s Examples 15.1, 15.5 and 15.8 (MROZ, 428 working women): educ instrumented by fatheduc .0592 (SE .035), constant .441 (.446); 2SLS with motheduc and fatheduc, exper and exper² exogenous, every coefficient and SE to 7 digits; Sargan n·R² .3780714 (p .5386372) (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'regression:binomial:cloglog': {
    verified: [
      {
        citation:
          'SAS/STAT User’s Guide, PROC LOGISTIC, Example 39.11 (complementary log-log model for interval-censored survival times; Prentice & Gloeckler 1978, Allison 1982): flour beetles by day, sex and concentration as frequency-weighted beetle-days; every estimate (day1 −3.9314, sex −.5651, conc 3.0918, days 2–13) and, with observed-information standard errors, every printed SE (.2934, .1141, .2288) (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Standard errors from the expected information (glm’s, the default) or the observed (“Observed information (as SAS)”; SAS’s Newton–Raphson). They agree for the logit link and differ for probit and cloglog: conc .2312 against .2288 here.',
  },
  'regression:binomial:probit': {
    verified: [
      {
        citation:
          'SAS/STAT 12.3 User’s Guide, PROC PROBIT, Example 75.1 (dosage levels: seven doses, probit of log10 dose): with observed-information standard errors, intercept −1.8127 (.4493; 95% −2.6934 to −.9320), log10(dose) 3.4181 (.7455; 1.9569 to 4.8794), log-likelihood −37.28038802 and the tolerance mean .53032254 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Standard errors from the expected information (glm’s, the default; SAS PROC LOGISTIC’s Fisher scoring) or the observed (“Observed information (as SAS)”; PROC PROBIT’s Newton–Raphson): .7644 against .7455 for the slope here.',
  },
  'regression:ordinal': {
    verified: [
      {
        citation:
          'SAS/STAT 14.1 User’s Guide, PROC LOGISTIC, Example 72.3 (cheese tasting; McCullagh & Nelder 1989, p. 175): with expected-information standard errors, the three additive effects (1.6128, 4.9645, 3.3227, signs turned as polr writes the model) and their SEs (.3778, .4741, .4251), all eight intercepts and SEs, −2 log L 711.348 and AIC 733.348 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Agresti (2010), Analysis of Ordinal Categorical Data, 2nd ed., Tables 3.3–3.4 (mental impairment, N = 40, SAS PROC LOGISTIC): the coefficients of life events and SES (−0.3189, 1.1112, signs turned as polr writes the model), all five standard errors and the three intercepts to 4 decimals (added 2026-12-25)',
        test: 'src/rengine/agresti2010.webr.test.ts',
      },
    ],
    alternatives:
      'Standard errors from the observed information (polr’s Hessian, the default) or the expected (“Expected information (as SAS)”; SAS PROC LOGISTIC’s Fisher scoring): .3805 against .3778 for additive 1 here. Wald or profile-likelihood intervals (the thresholds keep Wald ones: polr profiles the coefficients only).',
  },
  'regression:ordinal:profile': {
    verified: [
      {
        citation:
          'Agresti (2010), Table 3.4: the profile-likelihood 95% limits of the life-events and SES coefficients (−0.5718, −0.0920; −0.0641, 2.3471, signs turned), from MASS’s confint (added 2026-12-25)',
        test: 'src/rengine/agresti2010.webr.test.ts',
      },
    ],
    alternatives:
      'SAS also profiles the intercepts (−1.5615 … 3.7123 in Table 3.4); polr does not, so the card’s thresholds keep Wald limits and say so.',
  },
  'regression:ordinal:termLR': {
    verified: [
      {
        citation:
          'Agresti (2010), Table 3.4, LR Statistics: life events χ²(1) 7.78, p .0053; SES 3.43, p .0641 (each term dropped and the model refitted) (added 2026-12-25)',
        test: 'src/rengine/agresti2010.webr.test.ts',
      },
    ],
  },
  'regression:ordinal:equalSlopes': {
    verified: [
      {
        citation:
          'Agresti (2010), Table 3.4: Score Test for the Proportional Odds Assumption χ²(4) = 2.3255, p .6761 (added 2026-12-25)',
        test: 'src/rengine/agresti2010.webr.test.ts',
      },
      {
        citation:
          'SAS/STAT User’s Guide, PROC LOGISTIC, Example 72.3 (cheese tasting): χ²(21) = 17.2866, p .6936; 17.2869 here, with four cumulative-specific slopes that no rating informs (a generalised inverse, as SAS counts them in the df) (added 2026-12-25)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'The score test uses the observed information of the separate-slopes model at the proportional-odds estimates, which gives SAS’s value (the expected information gives 1.955 in Agresti’s example, not the printed 2.3255). Not offered: Brant’s Wald test and the likelihood-ratio test against a fitted separate-slopes model.',
  },
  pcor: {
    verified: [
      {
        citation:
          'Kim (2015), CSAM 22(6), pp. 670–672 (ppcor’s own paper), the yeast-protein example printed there: every pair’s partial correlation given the other variables, and the semi-partial correlations in both directions, estimates, statistics and p values; Keith (2019), Appendix C, for chosen control variables (added 2026-12-23)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'pcor:spearman': {
    verified: [
      {
        citation:
          'Kim (2015), CSAM 22(6), pp. 670–672: the yeast-protein example (10 samples), Spearman partial correlations of all six pairs given the other two (e.g. hl, disp −.7647345, t −2.90715, p .02708081) and the semi-partial matrix (hl with disp adjusted −.4254609, p .2933025; disp with hl adjusted −.59319449) (added 2026-12-23)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'pcor:pearson': {
    verified: [
      {
        citation:
          'Keith (2019), Multiple Regression and Beyond, 3rd ed., Appendix C, Figures C.1 and C.6 (SPSS; data from the author’s site): 801 NELS students, the partial correlation of Optimism and Locus of Control controlling for Parent Involvement, SES and Grades .284, and the semipartial correlation with the controls removed from Optimism only .271 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'model:cbsem:estimator:2SLS': {
    verified: [
      {
        citation:
          'Bollen (1989), Structural Equations with Latent Variables, section 9.4, eqs. 9.54–9.55 and 9.68: Cermak’s perceived air quality (one factor, overall as the marker, N = 57), each loading by 2SLS with the other indicators as instruments (Hägglund’s FABIN3): 1.703, 1.683, .726; 1.7028, 1.6836, .7270 on the printed matrix (Bollen rounds intermediate values) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Bollen, Fisher, Giordano, Lilly, Luo & Ye (2022), Psychological Methods 27(5), An introduction to MIIV-2SLS in SEMs: Reisenzein’s (1986) helping model (N = 138, MIIVsem’s reisenzein1986), Table 3 estimates and SEs (two decimals) and Table 4 Sargan statistics of the 11 overidentified equations; the Table 4 p-values are Holm-adjusted (unlabelled in the paper) (added 2026-12-28)',
        test: 'src/rengine/bollen2022miiv.webr.test.ts',
      },
    ],
    alternatives:
      'Not offered: Hägglund’s (1982) least-squares variances and standard errors that Bollen prints with this example (LISREL’s starting values: SEs .204, .163, .108 against MIIV-2SLS’s .229, .191, .109).',
  },
  'builtin:miiv': {
    verified: [
      {
        citation:
          'Bollen (1989), Structural Equations with Latent Variables, section 9.4, eqs. 9.54–9.55 and 9.68: Cermak’s perceived air quality (one factor, overall as the marker, N = 57), each loading by 2SLS with the other indicators as instruments (Hägglund’s FABIN3): 1.703, 1.683, .726; 1.7028, 1.6836, .7270 on the printed matrix (Bollen rounds intermediate values) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Not offered: Hägglund’s (1982) least-squares variances and standard errors that Bollen prints with this example (LISREL’s starting values: SEs .204, .163, .108 against MIIV-2SLS’s .229, .191, .109).',
  },
  'model:cbsem:estimator:WLS': {
    verified: [
      {
        citation:
          'Bollen (1989), Structural Equations with Latent Variables, Table 9.4 (WLS in its ADF form, LISREL VI; the eight democracy indicators of 1960 and 1965 on lavaan’s PoliticalDemocracy, loadings equal over the years, correlated errors): χ² 25.53 on 16 df, the three loadings (1.11, 1.05, 1.16) and eight error variances with their SEs to the printed two decimals; one SE differs in the third decimal (VAR(ε5) .564 against .57) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'The weight matrix from fourth-order moments with divisor N (lavaan’s default, which reproduces Bollen’s χ²); Browne’s (1984) unbiased estimator gives 25.36 here and is not offered.',
  },
  'regression:gamma': {
    verified: [
      {
        citation:
          'SAS/STAT 9.3 User’s Guide, PROC GENMOD, “Gamma Distribution Applied to Life Data” (201 machine-part lifetimes, two manufacturers, log link): with the dispersion by maximum likelihood, both estimates, SEs, Wald limits and p (.8985), the scale .8275 (.0714), log-likelihood −1432.4177, AIC 2870.8353, BIC 2880.7453, deviance 287.0591 and the likelihood-ratio p (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'McCullagh & Nelder (1989), Generalized Linear Models (2nd ed.), Section 8.4.1, car insurance claims (Baxter et al. 1980; 123 cells weighted by the number of claims, reciprocal link): Table 8.2’s deviances of all seven models (649.9 to 65.6) and Table 8.3’s 14 main-effect estimates and 13 standard errors (x 10^6) with the Pearson dispersion 1.21; Section 8.4.2, the clotting times’ deviances 7.709, 1.018, 0.300 and 0.0294 (added 2026-12-26)',
        test: 'src/rengine/mccullagh1989.webr.test.ts',
      },
    ],
    alternatives:
      'Links: inverse (glm’s default), log or identity. Dispersion from the Pearson residuals (glm’s, the default, and McCullagh & Nelder’s preferred estimator, Section 8.3.6), by maximum likelihood (“Maximum likelihood (as SAS)”, MASS::gamma.shape): SEs .1463 against .1559 for the manufacturer here, or from the deviance (“Deviance / df”, SAS’s SCALE=DEVIANCE), which the book’s clotting and Drosophila examples use. Not offered: SAS’s profile-likelihood interval of the scale (.6959 to .9762); the bias-corrected ML dispersion of McCullagh & Nelder’s (8.2). Book slips: Table 8.3 prints 336 for vehicle age 4–7, where the data that reproduce all seven deviances give 366; the fused model (PA 1–4, 6–8; CG A–B) gives 129.0 on 115 df, the book 129.8 on 116.',
  },
  'regression:ordinal:probit': {
    verified: [
      {
        citation:
          'SAS/STAT 9.3 User’s Guide, PROC PROBIT, Example 74.2 (multilevel response, parallel lines): both slopes and SEs, the first intercept and its SE, Intercept2 (the gap between the intercepts) to the printed digit; log likelihood −346.306141 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'builtin:stats': {
    verified: [
      {
        citation:
          'NIST/SEMATECH e-Handbook, Tables 1.3.6.7.1, 1.3.6.7.2 and 1.3.6.7.4: t and χ² critical values (upper and lower tails) and normal areas, every printed digit (added 2026-12-22)',
        test: 'src/engine/statsTables.test.ts',
      },
    ],
  },
  'regression:hurdle': {
    verified: [
      {
        citation:
          'Zeileis, Kleiber & Jackman (2008), J. Statistical Software 27(8), NMES1988 (4406 people): summary(fm_hurdle0): both parts to six decimals, log(theta) .333255 (.042754), theta 1.3955; Table 2, fm_hurdle (chosen zero predictors): both parts, log L, AIC, BIC, expected zeros 683 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'regression:quasi': {
    verified: [
      {
        citation:
          'Zeileis, Kleiber & Jackman (2008), J. Statistical Software 27(8), NMES1988 (4406 people): fm_qpois: the dispersion 6.706 and Table 2’s quasi-Poisson standard errors (three decimals); no likelihood (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'regression:zeroinfl': {
    verified: [
      {
        citation:
          'Zeileis, Kleiber & Jackman (2008), J. Statistical Software 27(8), NMES1988 (4406 people): Table 2, fm_zinb (zero part on hosp, numchron, privins, school, gender): both parts (three decimals), 15 parameters, log L, AIC, BIC, expected zeros 709 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'SAS/ETS 14.1 User’s Guide, PROC COUNTREG, Example 12.2 (Long 1997, 915 biochemists): zero-inflated Poisson, every coefficient and SE of both parts to the printed digit (the last digit of a few rows: 1.5e-6), log likelihood, AIC, SBC; zero-inflated negative binomial: count part to 5e-6, α = 1/θ; its zero part within 6e-5, SAS stopping with a gradient of .004 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'regression:gamma:identity': {
    verified: [
      {
        citation:
          'McCullagh & Nelder (1989), Generalized Linear Models (2nd ed.), Section 8.4.4, Drosophila’s embryonic period (Powsner 1935, Table 8.8; 23 batches weighted by batch size): the rational model b0 + b1 T + b−1 / T has deviance 0.473 under the identity link against 2.77 (log) and 5.97 (reciprocal; 5.9649 here); the log-rational model at delta = 58.644: 3.201, −0.265, −217.08, deviance 0.32, minimum at 30.01 °C (added 2026-12-26)',
        test: 'src/rengine/mccullagh1989.webr.test.ts',
      },
    ],
    alternatives:
      'The book also estimates delta (the temperature origin) by maximum likelihood, with standard errors that include it; the card fits a fixed delta (a computed column), so those standard errors are not reproduced.',
  },
  'regression:gamma:dispersion:ml': {
    verified: [
      {
        citation:
          'SAS/STAT 9.3 User’s Guide, PROC GENMOD, “Gamma Distribution Applied to Life Data”: the scale .8275 (.0714), the standard errors and the log-likelihood −1432.4177 with the dispersion by maximum likelihood (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'regression:negbin:nb1': {
    verified: [
      {
        citation:
          'Cameron & Trivedi (2013), Regression Analysis of Count Data (2nd ed.), Table 3.4, doctor visits (AER::DoctorVisits, 5,190 adults): the NB1 maximum likelihood estimates, robust standard errors (.228 … .107), α .455 (SE .057) and −ln L 3226.8; the NB2 column (α 1.077, −ln L 3198.7) as a second check of glm.nb (added 2026-12-28)',
        test: 'src/rengine/cameronTrivedi2013.webr.test.ts',
      },
    ],
  },
  'regression:gamma:dispersion:deviance': {
    verified: [
      {
        citation:
          'McCullagh & Nelder (1989), Generalized Linear Models (2nd ed.), Section 8.4.2, clotting times of blood (Hurn et al. 1945, Table 8.4; inverse link on log u, two lots): both lots’ intercepts and slopes and their standard errors .00086, .00038, .00143 and .00062 with the dispersion from the deviance (mean deviance 0.0294 / 14, square root 0.0458); glm’s Pearson dispersion gives .00087, .00039, .00144 and .00063 (added 2026-12-26)',
        test: 'src/rengine/mccullagh1989.webr.test.ts',
      },
    ],
    alternatives:
      'Book slip: it prints the standard errors of lot 1’s slope (.00038) and lot 2’s intercept (.00143) under each other’s coefficients. The card tests by t on the residual df, as glm’s Pearson-scaled standard errors; SAS’s SCALE=DEVIANCE prints Wald chi-squares.',
  },
  'regression:gamma:log': {
    verified: [
      {
        citation:
          'SAS/STAT 9.3 User’s Guide, PROC GENMOD, “Gamma Distribution Applied to Life Data” (LINK=LOG): every printed estimate, SE and fit statistic, with the dispersion by maximum likelihood (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'roc:compare:paired': {
    verified: [
      {
        citation:
          'SAS/STAT 13.2 User’s Guide, PROC LOGISTIC, “Comparing Receiver Operating Characteristic Curves” (DeLong, DeLong & Clarke-Pearson 1988: 43 ovarian cancer patients, event popind = 0): the ROCCONTRAST against the K-G score, albumin − K-G .0108 (Wald −.1761 to .1976, χ² .0127, p .9102) and total protein − K-G −.0780 (−.2830 to .1271, χ² .5554, p .4561), with each area and its DeLong SE (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'roc:direction': {
    verified: [
      {
        citation:
          'SAS/STAT 13.2 User’s Guide, PROC LOGISTIC, “Comparing Receiver Operating Characteristic Curves” (DeLong, DeLong & Clarke-Pearson 1988: 43 ovarian cancer patients, event popind = 0): low albumin, total protein and K-G values marking the event: the areas .7366, .6478, .7258 and their SEs (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'roc:positive': {
    verified: [
      {
        citation:
          'SAS/STAT 13.2 User’s Guide, PROC LOGISTIC, “Comparing Receiver Operating Characteristic Curves” (DeLong, DeLong & Clarke-Pearson 1988: 43 ovarian cancer patients, event popind = 0): the outcome value 0 chosen as the event (SAS’s EVENT = 0): the areas .7366, .6478, .7258 and their SEs (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:copula': {
    verified: [
      {
        citation:
          'Gui, Meierer, Schilter & Algesheimer (2023), J. Statistical Software 107(3): section 4.2 case 1, dataCopCont: the copula likelihood with REndo 2.4.9’s P* (estimates within 4e-4: REndo’s Nelder–Mead stops short of the maximum; bootstrap SEs and intervals of the same 50 resamples within 6e-4 and 2.5e-3) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:copula:ml': {
    verified: [
      {
        citation:
          'Gui, Meierer, Schilter & Algesheimer (2023), J. Statistical Software 107(3): section 4.2 case 1: coefficients, rho .3522, sigma .9855, the log-likelihood (REndo prints its negative, and AIC and BIC from that) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:copula:legacy': {
    verified: [
      {
        citation:
          'Gui, Meierer, Schilter & Algesheimer (2023), J. Statistical Software 107(3): section 4.2 case 1, computed with REndo 2.4.9: P* at 1 − 1e-7; REndo 2.4.10’s n / (n + 1) moves P from −1.012 to −0.999 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:hm': {
    verified: [
      {
        citation:
          'Gui, Meierer, Schilter & Algesheimer (2023), J. Statistical Software 107(3): section 5.3, dataHigherMoments, IIV(iiv = yp): coefficients, SEs, t, the weak-instrument and Wu–Hausman tests, the OLS estimate (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:het': {
    verified: [
      {
        citation:
          'Gui, Meierer, Schilter & Algesheimer (2023), J. Statistical Software 107(3): section 5.4, dataHetIV, IIV(X2): coefficients (to the printed last digit: X1 is printed 1.3609 where REndo 2.5.0 gives 1.360965), SEs, t, the weak-instrument and Wu–Hausman tests with their df, the OLS estimate',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:liv': {
    verified: [
      {
        citation:
          'Gui, Meierer, Schilter & Algesheimer (2023), J. Statistical Software 107(3): section 5.1, dataLatentIV: intercept and P with SEs, the mixture parameters pi1, pi2 and theta5–theta8, the OLS starting value of P',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'endo:heckman': {
    verified: [
      {
        citation:
          'Heiss (2020), Using R for Introductory Econometrics, 2nd ed., section 17.5 (Wooldridge’s Example 17.5, MROZ, on sampleSelection’s Mroz87): the two-step heckit, every printed estimate and SE of the probit selection equation and the log(wage) equation (educ .1090655, .0155230), the inverse Mills ratio .03226 (.13362), σ .66363 and ρ .04861 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Two-step (heckit, as Wooldridge) or maximum likelihood (the default). Only the two-step estimates are checked against a printed source here.',
  },
  'reliability:kappa': {
    verified: [
      {
        citation:
          'Wikipedia, “Cohen’s kappa” (retrieved 2026-12-21): the three 2 × 2 tables worked by hand, κ .4 (20, 5, 10, 15), .1304 (45, 15, 25, 15) and .2593 (25, 35, 5, 35) (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Weighted κ with squared (psych’s default) or linear distances, or a weight matrix. The weighted κ has no independent worked example here yet.',
  },
  'reliability:fleiss': {
    verified: [
      {
        citation:
          'Wikipedia, “Fleiss’ kappa”, worked example (retrieved 2026-12-21): 10 subjects rated by 14 raters into 5 categories, κ .210 (P̄ .378, P̄e .213). Conger’s exact κ is not checked: the example gives counts, not which rater gave which rating (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'roc:ci:delong': {
    verified: [
      {
        citation:
          'Hanley & McNeil (1982), Radiology 143: 29–36, Table I (109 CT images rated 1–5), as Stata’s roctab manual prints it for hanley.dta: ROC area .8932, DeLong’s standard error .0307 and 95% interval .83295–.95339 (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'psem:mixed:nlme': {
    verified: [
      {
        citation:
          'Lefcheck (2016), Methods in Ecology and Evolution 7, 573–579, p. 576: the kelp-forest model of Byrnes et al. (2011) with a random intercept per site by nlme’s lme, C(10) = 15.64, P = 0.11 (n = 253), from the article’s Supporting Information data; lme4 (Kenward–Roger degrees of freedom) gives 15.567 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Shipley (2009), Ecology 90(2), 363-368, Tables 2 and 3 (the simulated data of Fig. 3, piecewiseSEM’s shipley; trees nested in sites, lme for the normal variables and glmer for survival): the null probabilities .9373 and .3837 of the correct model’s normal claims and .4026 and .000014 of the incorrect model’s (added 2026-12-23)',
        test: 'src/rengine/shipley2009.webr.test.ts',
      },
    ],
    alternatives:
      'lme4 (lmer / glmer, the default) or nlme (lme for normal outcomes; binary and count outcomes by glmer). Two options were missing and were added: a grouping column nested in the first (random intercepts site/tree), and nlme together with binary or count outcomes (fitted by glmer, as Shipley does; the card used to refuse). The binomial claims (printed .2800, .9839, .1890) and Fisher’s C (9.53, p .66; 31.75 for the incorrect model) are not reproduced: today’s glmer gives .304, .316, .117 and C 11.56 (32.60), most likely the 2009 lme4 approximation. The paper prints .9839 for (X2, X4) | {X1, X3} as well, the value of the next row; the claim’s test gives .767.',
  },
  'apim:indistinguishable': {
    verified: [
      {
        citation:
          'Kenny, Kashy & Cook (2006), Dyadic Data Analysis, pp. 168–169 and Figure 7.2 (SEM with the members’ parameters equal, fitted in Amos) for the roommates of Table 7.1: actor −.59, partner .89, X covariance .42, residual covariance .81 (ML with N); χ²(6) = 10.83 and, with actor = partner, χ²(7) = 22.97, which are Amos’s (N − 1)·F (the card’s χ² is N·F: 11.40) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'The χ² on N (lavaan) here; Amos’s on N − 1 from the CB-SEM card’s “Also Amos’s CMIN”.',
  },
  'model:cbsem:survey': {
    verified: [
      {
        citation:
          'Oberski (2014), Journal of Statistical Software 57(1), section 4.2 and Table 3: the ESS 2008 UK welfare-state factors (lavaan.survey’s ess4.gb; strata, primary sampling units and weights), every printed estimate and standard error of VAR(range), VAR(goals) and COV(range, goals) by naive ML, Taylor linearisation, the stratified jackknife, WLS and Yuan–Bentler WLS, and the chi-squares 483.564/379.983, 513.094/333.119 and the jackknife 332.248 (jackknife, WLS and Yuan–Bentler options added 2026-12-23)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Taylor linearisation or the stratified jackknife for the design variance; ML with design-based standard errors and the Satorra–Bentler test, or WLS with the inverse of Gamma (Oberski warns it is unstable); Gamma as estimated or smoothed by the model (Yuan & Bentler).',
  },
  'anova:permutation': {
    verified: [
      {
        citation:
          'Manly & Navarro Alberto (2020), Randomization, Bootstrap and Monte Carlo Methods in Biology, 4th ed., Example 7.1 (Table 7.1, ants eaten by 24 lizards in four months): F = 1.64 on 3 and 20 df (p .211), Levene L = 1.51 (p .243), randomization p of F .189 from 5000 values; the card’s p from 20000 resamples within four standard errors. The book’s Bartlett B = 44.69 multiplies the statistic by C instead of dividing (correct: 36.122) (added 2026-12-27)',
        test: 'src/rengine/manly.webr.test.ts',
      },
    ],
  },
  'correlation:permutation': {
    verified: [
      {
        citation:
          'Manly & Navarro Alberto (2020), Example 8.1 (Table 8.1, Hk 1.00 frequencies of 18 E. editha colonies against 1/altitude): b/SE(b) = 29.15/6.04 = 4.83 on 16 df, randomization p .0004 from 5000 values; the permutation test of Pearson’s r is the same test (b/SE(b) is monotone in r) (added 2026-12-27)',
        test: 'src/rengine/manly.webr.test.ts',
      },
    ],
  },
  'ega:glasso': {
    verified: [
      {
        citation:
          'Christensen & Golino (2021), Psych 3(3), section 7, Figure 4 and Tables 2 and 4: EGA (EBICglasso, Walktrap) of the BAPQ correlation matrix (36 items, n = 5659; the authors’ OSF data, CC BY 4.0) finds the four dimensions item for item; the parametric bootEGA of 500 samples finds four in .702 and three in .298 of them, and each item’s stability (.702, .574, .958, .93; 1 for the rest), within four Monte Carlo standard errors',
        test: 'src/rengine/christensenGolino2021.webr.test.ts',
      },
    ],
  },
  'ega:input:matrix': {
    verified: [
      {
        citation:
          'Christensen & Golino (2021), Psych 3(3), section 7: EGA of the BAPQ correlation matrix with n = 5659, the four published dimensions item for item',
        test: 'src/rengine/christensenGolino2021.webr.test.ts',
      },
    ],
  },
  'did:staggered:control:notyettreated': {
    verified: [
      {
        citation:
          'Callaway & Sant’Anna (2021), supplementary appendix, Table SB.2(a), on the authors’ county panel: with the not-yet-treated as controls, the simple ATT −0.050, by group −0.093 / −0.042 / −0.028 (overall −0.038), the event study −0.025 / −0.073 / −0.118 / −0.136 (overall −0.088), balanced −0.020 / −0.073 (overall −0.047), TWFE −0.037 (the calendar row not: see the note)',
        test: 'src/rengine/callawaySantAnna2021.webr.test.ts',
      },
    ],
  },
  'did:staggered:anticipation': {
    verified: [
      {
        citation:
          'Callaway & Sant’Anna (2021), supplementary appendix, Table SB.3(a), on the authors’ county panel: one year of anticipation, the simple ATT −0.057, by group −0.072 / −0.030 / −0.067 (overall −0.058), the event study −0.046 / −0.053 / −0.106 / −0.117 (overall −0.080), balanced −0.009 / −0.053 (overall −0.031) (the calendar row not: see the note)',
        test: 'src/rengine/callawaySantAnna2021.webr.test.ts',
      },
    ],
  },
  'network:estimator:EBICglasso': {
    verified: [
      {
        citation:
          'Fried et al. (2018), Clinical Psychological Science 6(3), supplementary R-files: the four PTSD samples’ EBICglasso networks (16 symptoms; N 526, 365, 926, 965; 77, 73, 77 and 77 edges), re-estimated from the published polychoric correlation matrices as the authors’ analysis.R (section 11) does, equal to the published networks (networks_individual.RData) edge for edge (to 1e-6, the same absent edges)',
        test: 'src/rengine/fried2018.webr.test.ts',
      },
    ],
  },
  'model:cbsem:strata:sandwich': {
    verified: [
      {
        citation:
          'Keith (2019), Multiple Regression and Beyond (3rd ed.), Figure 22.28: the homework model with the schools as strata (Mplus TYPE = COMPLEX, STRATIFICATION IS sch_id), MLR with FIML: all estimates (Homework 2.212 at Mplus’s convergence), the standard errors .053, .015, .015, .014, .196, .180, .025 and the STDYX solution; the naive ML standard error .179 (added 2026-12-28)',
        test: 'src/rengine/keith2019.webr.test.ts',
      },
    ],
  },
  'roc:compare:groups': {
    verified: [
      {
        citation:
          'Hanley & McNeil (1983) CT data as Stata’s [R] roccomp example 2 treats it (two independent samples): areas .8828 and .9302, standard errors .0317 and .0256, the 95% intervals, χ²(1) = 1.35, p = .2447 (added 2026-12-28)',
        test: 'src/rengine/hanleyMcNeil1983.webr.test.ts',
      },
    ],
  },
  'model:cbsem:nonrecursive': {
    verified: [
      {
        citation:
          'Bowen & Guo (2012), Structural Equation Modeling, companion-website handout “Running a Non-Recursive Model with the General SEM” (AMOS): Bagozzi’s (1980) salespeople (N = 122), single indicators of reliability .85; the measurement model’s R² (.335, .398) and n1–n2 correlation (.553), and the p-values of steps 2–4 and the reciprocal model of step 6 (.026, .017, .016, .564, .108 exact; .975 and .668 within .006) (added 2026-12-29)',
        test: 'src/rengine/bowenGuo2012.webr.test.ts',
      },
    ],
  },
  epcequiv: {
    verified: [
      {
        citation:
          'Saris, Satorra & van der Veld (2009), Structural Equation Modeling 16(4), Table 4: the omitted disturbance correlation of the population model (N = 400, γ22 = .1 to .9): MI on LISREL’s (N − 1)/N scale, EPC .2, σ = EPC/√MI, ncp for δ = .1 and the MI test’s power; the γ22 = .5 row is a slip (MI 4.20 printed, 4.28 computed) (added 2026-12-29)',
        test: 'src/rengine/saris2009.webr.test.ts',
      },
    ],
  },
  'network:estimator:pcor': {
    verified: [
      {
        citation:
          'Edwards (2000), Introduction to Graphical Modelling (2nd ed.), section 3.1.6, mathematics marks of 88 students (Mardia, Kent & Bibby 1979): from MIM’s printed covariance matrix, the partial-correlation network equals MIM’s printed partial correlations to three decimals (added 2026-12-29)',
        test: 'src/rengine/edwards2000.webr.test.ts',
      },
    ],
  },
  'psem:gaussian': {
    verified: [
      {
        citation:
          'Grace, SEM 05: The test of mediation (USGS structural equation modeling tutorials), on Grace & Keeley’s (2006) post-fire data (N = 90): the partial mediation model’s estimates (−0.067, −0.005, 0.060), standardised estimates (−0.350, −0.191, 0.454) and R² (.220, .206) as Grace’s lavaan prints them (slide 16), and the complete mediation model’s d-separation claim gives slide 11’s likelihood-ratio χ² 3.2974 as n·ln(1 + t²/df) (added 2026-12-30)',
        test: 'src/rengine/grace2006.webr.test.ts',
      },
    ],
  },
  'hypmeans:gorica': {
    verified: [
      {
        citation:
          'Kuiper, Hoijtink & Silvapulle (2011), Biometrika 98(2), Table 1: the four hypotheses on the mean walking age of Zelazo, Zelazo & Kolb’s (1972) groups give the printed log-likelihoods (−43.36, −40.01), penalties (2.00, 3.10, 3.61, 5.00) and GORICs (90.73, 86.23, 87.25, 90.03), the simulated penalties within Monte Carlo error. H2 needs restriktor 0.7: 0.6-50 dropped its linearly dependent fourth inequality (penalty 3.82) (added 2026-12-30)',
        test: 'src/rengine/kuiper2011.webr.test.ts',
      },
    ],
  },
  'network:cor:cor': {
    verified: [
      {
        citation:
          'Epskamp (2017), Network Psychometrics (dissertation, University of Amsterdam), section 2.5, p. 25: the unregularised partial-correlation network of psych’s bfi items (2,800 people) from Pearson correlations with pairwise deletion has 125 of 300 edges with absolute weight at or above 0.05, as printed (listwise deletion would give 118) (added 2026-12-29)',
        test: 'src/rengine/epskamp2017.webr.test.ts',
      },
    ],
  },
  'network:estimator:cor': {
    verified: [
      {
        citation:
          'Edwards (2000), Introduction to Graphical Modelling (2nd ed.), section 3.1.6, mathematics marks of 88 students (Mardia, Kent & Bibby 1979): from MIM’s printed covariance matrix, the correlation network equals MIM’s printed correlations to three decimals (added 2026-12-29)',
        test: 'src/rengine/edwards2000.webr.test.ts',
      },
    ],
  },
  'network:input:matrix': {
    verified: [
      {
        citation:
          'Fried et al. (2018), Clinical Psychological Science 6(3), supplementary R-files: the four published PTSD networks from their correlation matrices and N (analysis.R, section 11), equal edge for edge',
        test: 'src/rengine/fried2018.webr.test.ts',
      },
    ],
  },
  'model:cbsem:estimator:MLMV': {
    verified: [
      {
        citation:
          'Savalei (2018), Multivariate Behavioral Research 53(3), Appendix A: Holzinger & Swineford’s three-factor CFA under MLMV, χ² 75.853 (ML 85.306) on 24 df, scaling 1.157, shift 2.118, baseline 401.858, CFI .858, TLI .787, RMSEA .085 (.064, .107); the corrected robust RMSEA .091 and CFI .932 of equations (7)–(9); and the MLM run (80.872, scaling 1.055, robust CFI .932, robust RMSEA .091) (added 2026-12-27)',
        test: 'src/rengine/savalei2018.webr.test.ts',
      },
    ],
  },
  'model:cbsem:designBased': {
    verified: [
      {
        citation:
          'Oberski (2014), Journal of Statistical Software 57(1), sections 4.3 and 4.4 (lavaan.survey’s liss and cardinale): the LISS quasi-simplex clustered in households, N 3374, χ² 2.496 and 1.836 on 2 df (scaling 1.360), reliability ratio .622 (.017), 95% CI .589 to .654; Cardinale et al.’s streams as clusters, Satorra–Bentler χ² 3.88 on 7 df (scaling 1.52, p .793), the log(Nutrient)² effect p .005 (iid: 6.18, scaling .95, p .519; the effect p .051)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'lavaan’s cluster = and sampling.weights (the default; the sandwich and MLR’s scaled test, as Mplus TYPE = COMPLEX) or the design-based moments of the survey package (lavaan.survey): the same estimates, a little different standard errors and test.',
  },
  'model:cbsem:weights': {
    verified: [
      {
        citation:
          'Oberski (2014), Table 3 and section 4.2, the ESS 2008 UK factors with the design weights dweight alone: the design’s estimates (VAR(range) 1.893, VAR(goals) .186, COV −.115) and ML χ² 513.094, which depend on the weights only. The weights-only standard errors are not printed: lavaan’s sampling.weights (robust) gives its own.',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'model:cbsem:amosCmin': {
    verified: [
      {
        citation:
          'Kenny, Kashy & Cook (2006), Dyadic Data Analysis, p. 169 (Amos): the roommates’ indistinguishable-dyad SEM written as lavaan syntax, CMIN(6) = 10.83 and CMIN(7) = 22.97 with actor = partner, at the ML estimates of Figure 7.2; the definition C = (N − G)·F, NCP, F0, RMSEA, CFI, TLI and AIC from the IBM SPSS Amos 30 User’s Guide, Appendices B–C (option added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'lavaan’s χ² on N (default), the Wishart likelihood (the unbiased matrix and N − 1: LISREL, EQS), or Amos’s CMIN beside lavaan’s.',
  },
  'apim:mlm': {
    verified: [
      {
        citation:
          'Kenny, Kashy & Cook (2006), Dyadic Data Analysis, Table 7.3 (SPSS MIXED, COVTYPE(CS)) for the roommates of Table 7.1: intercept 4.7909782 (SE .6386893, df 18), actor −.5908267 and partner .8877726 (SE .2493903, Satterthwaite df 36.998, t −2.369 and 3.560, 95% CIs), CS .9476986, residual 1.6529797; −2 RLL 148.4 (Table 7.2), pseudo R² .196 and partial ICC .36 (p. 160) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'SEM with the members’ parameters held equal (Olsen & Kenny 2006; the default) or the multilevel model of the pairwise data.',
  },
  'apim:distinguishable': {
    verified: [
      {
        citation:
          'Kenny, Kashy & Cook (2006), Dyadic Data Analysis, p. 178 and Figure 7.3 (Amos), the 98 dating couples of Campbell et al. (2005; Kenny’s campbell.sav): actor and partner effects a1 .3845, p2 .1396 as the two-intercept model; the actor effects held equal .407, χ²(1) = 0.107; the partner effects held equal, χ²(1) = 7.311, p = .007 (Amos’s CMIN on N − 1; equal-actor and equal-partner tests added 2026-12-23)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'SEM with the dyad as the unit (the default), or the two-intercept multilevel model; χ² on N (lavaan) or N − 1 (Amos).',
  },
  'apim:mlm:distinguishable': {
    verified: [
      {
        citation:
          'Kenny, Kashy & Cook (2006), Dyadic Data Analysis, Tables 7.6–7.7 (SAS PROC MIXED, TYPE=CSH, DDFM=SATTERTH), Campbell et al.’s 98 couples: the four effects, SEs and 95 df; Var .6503 and .4211, CSH correlation .6735; −2RLL 383.4; the averages .4079 (.07438, 128 df) and .3432 (.07692, 123 df) and half-differences −.0234 (.07241, 133 df, t −0.32) and .2036 (.07502, 127 df, t 2.71) of the gender-interaction form. Not reproduced: Table 7.6’s intercept and gender rows (3.6474, −.03541; the posted data give 3.6594, −.0325, as does the book’s own pooled regression) (option added 2026-12-23)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'The two-intercept form (each member’s effects) or the gender-interaction form (averages and differences): the same fit, both shown.',
  },
  'ttest:trimmed': {
    verified: [
      {
        citation:
          'Wilcox (2012), Introduction to Robust Estimation and Hypothesis Testing, 3rd ed.: the LSAT scores of Table 4.3, 20% trimmed mean 596.2, SE 14.92, 8 df, 0.95 CI (561.8, 630.6) (p. 113); the ozone experiment of Table 5.3, Yuen’s test with 20% trimming Ty = 3.4, p = .0037, CI (5.3, 22.85), and with none (Welch) Ty = 2.46, p = .019, CI (1.96, 20.8) (p. 160) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'anova:trimmed': {
    verified: [
      {
        citation:
          'Wilcox (2012), pp. 296–297: three groups 1–10, 2–11, 5–14, t1way with no trimming Ft = 4.558442 on 2 and 18 df, p = .02502042; with the largest value raised to 40, p = .17 (printed truncated; R’s oneway.test and the card: .176981) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:hetci:SJ': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2005), JRSS C 54, Table 1: Efron’s (1996) ulcer trials 1–39, τ² by DL .665, REML .618, Hedges–Olkin 1.305 and Sidik–Jonkman 1.328 with its interval (0.887, 2.206), the pooled log odds ratios and standard errors, Q = 82.19 on 38 df (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Q-profile (default), profile likelihood, Satterthwaite, or Sidik & Jonkman’s for their estimator.',
  },
  'cmb:harman': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics (6th ed.), Table 13.12 (SAS FACTOR, principal components of the 44 Bem Sex Role Inventory items of 340 women): the first unrotated component, eigenvalue 8.13953452, carries .1850 of the total variance, as the card’s Harman test gives it; the next four eigenvalues and their proportions too',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
    ],
  },
  'model:missing:pairwise': {
    verified: [
      {
        citation:
          'Kline (2011), Principles and Practice of SEM (3rd ed.), Table 3.3 and the answer to exercise 4 (p. 370): the pairwise covariances of X and Y (86.400, −26.333, 10.000) and of X and W (86.400, 15.900, 5.200), as lavaan’s pairwise ML gives them times N/(N − 1), and the three-variable matrix refused as not positive definite, as Kline says',
        test: 'src/rengine/kline2011.webr.test.ts',
      },
    ],
  },
  roc: {
    verified: [
      {
        citation:
          'The card’s defaults (DeLong’s interval, Youden’s cut-point) on Hanley & McNeil (1982), Table I, as Stata’s roctab manual prints it: ROC area .8932, DeLong standard error .0307 and interval .83295–.95339, every cut-point’s sensitivity and specificity, Youden’s J largest at rating ≥ 4 (as roc:ci:delong and roc:cutpoint:youden)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  apim: {
    verified: [
      {
        citation:
          'The card’s default (distinguishable dyads, SEM) on Kenny, Kashy & Cook (2006), Dyadic Data Analysis, p. 178 and Figure 7.3 (Amos, the 98 dating couples of Campbell et al. 2005): actor and partner effects, the equal-actor test χ²(1) = 0.107 and the equal-partner test (as apim:distinguishable)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  hypotheses: {
    verified: [
      {
        citation:
          'The card runs both methods: the GORICA as Altinisik et al. (2021), Psychological Methods, Example 3, Tables 11–13 print it (as hypotheses:gorica), and bain as Van Lissa et al. (2021), Structural Equation Modeling 28(2), Example 2, Table 3 prints it (as hypotheses:bain)',
        test: 'src/rengine/hypotheses.webr.test.ts',
      },
      {
        citation:
          'Van Lissa et al. (2021), Example 2, Table 3 (sesamesim latent regression): bain’s fit, complexity and Bayes factors (as hypotheses:bain)',
        test: 'src/examples/cards/hypotheses.webr.test.ts',
      },
    ],
  },
  cbmodels: {
    verified: [
      {
        citation:
          'Kline (2011), Principles and Practice of SEM (3rd ed.), Table 8.4 (Roth et al.’s path model, Table 3.4 data, N = 373, EQS): χ²D(1) for each of six omitted paths added and the model refitted, 5.410, 5.157, 2.943, 2.471, 1.275 and .577, from the model’s χ² of 11.078; the card, with the original on the diagram and the larger model as the alternative (N − 1 as EQS), finds the original nested in it and gives each difference within .001',
        test: 'src/rengine/kline2011.webr.test.ts',
      },
    ],
  },
  specsearch: {
    verified: [
      {
        citation:
          'Kline (2011), Principles and Practice of SEM (3rd ed.), Table 8.4 (Roth et al.’s path model, N = 373, EQS): with four of its omitted paths on the diagram and all four optional, the search’s model without them has χ² 11.078 on 5 df, and each model with one of them χ² = 11.078 − χ²D(1) (2.943, 2.471, 1.275, .577) on 4 df, within .001',
        test: 'src/rengine/kline2011.webr.test.ts',
      },
    ],
  },
  dmacs: {
    verified: [
      {
        citation:
          'Lai, pinsearch vignette “Confidence Intervals for dMACS” (CRAN, pinsearch 0.1.7): Holzinger & Swineford’s three factors by school under strict invariance with the intercepts of x3 and x7 freed: χ² 147.260 on 67 df and dMACS 0.4866004 (x3) and 0.4161171 (x7), an implementation independent of the app’s. pinsearch’s pooled SD divides by N where Nye & Drasgow’s equation 3 (the app’s) divides by N − 2; the test converts by √(N/(N − 2)) and matches to 2·10⁻⁶',
        test: 'src/rengine/laiDmacs.webr.test.ts',
      },
    ],
  },
  freqtest: {
    verified: [
      {
        citation:
          'The card’s default (the exact binomial test with Clopper–Pearson interval) on Hollander, Wolfe & Chicken (2014), Nonparametric Statistical Methods (3rd ed.), Examples 2.1, 2.2 and 2.4: exact P .000069, .0108 and .0002 (as freqtest:binomial)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
  },
  did: {
    verified: [
      {
        citation:
          'The card’s default (the two-way fixed effects design, standard errors clustered by unit) on Card & Krueger (1994), American Economic Review 84(4), Table 3 row 4, on the authors’ public data: the difference in differences 2.75 (SE 1.34) (as did:twfe)',
        test: 'src/rengine/cardKrueger1994.webr.test.ts',
      },
    ],
  },
  cmb: {
    verified: [
      {
        citation:
          'The card’s default (Harman’s single-factor test, principal components) on Tabachnick & Fidell (2013), Using Multivariate Statistics (6th ed.), Table 13.12: the first unrotated component of the 44 Bem Sex Role Inventory items carries .1850 of the variance (as cmb:harman)',
        test: 'src/rengine/tabachnickFactor.webr.test.ts',
      },
    ],
  },
  endo: {
    verified: [
      {
        citation:
          'The card’s default (the Gaussian copula) on Gui, Meierer, Schilter & Algesheimer (2023), Journal of Statistical Software 107(3), section 4.2 case 1 (dataCopCont) (as endo:copula)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  guidedinvariance: {
    verified: [
      {
        citation:
          'The card’s default for continuous items (ML, the classic order configural, metric, scalar, strict) on Brown (2015), Confirmatory Factor Analysis for Applied Research (2nd ed.), Table 7.11: the four models’ χ², RMSEA, CFI and TLI and the χ² differences (as guidedinvariance:continuous; ordinal items, delta, as guidedinvariance:delta on Svetina et al. 2020)',
        test: 'src/rengine/brownInvariance.webr.test.ts',
      },
    ],
  },
  network: {
    verified: [
      {
        citation:
          'The card’s default (EBICglasso, γ .5, cor_auto’s polychoric correlations for ordinal items) on Fried et al. (2018), Clinical Psychological Science 6(3): the four PTSD samples’ networks re-estimated from the published polychoric matrices equal the published networks edge for edge (as network:estimator:EBICglasso)',
        test: 'src/rengine/fried2018.webr.test.ts',
      },
    ],
  },
  ega: {
    verified: [
      {
        citation:
          'The card’s default (EBICglasso, Walktrap) on Christensen & Golino (2021), Psych 3(3), section 7: EGA of the BAPQ correlation matrix (36 items, n = 5659) finds the four dimensions item for item (as ega:glasso)',
        test: 'src/rengine/christensenGolino2021.webr.test.ts',
      },
    ],
  },
  metasem: {
    verified: [
      {
        citation:
          'The card’s default (random-effects TSSEM) on Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, section 7.5 (Digman97): pooled correlations, τ², stage-2 loadings, CFI, RMSEA and SRMR as printed (as metasem:REM)',
        test: 'src/rengine/cheung.webr.test.ts',
      },
    ],
  },
  'chart:box': {
    verified: [
      {
        citation:
          'Kline (2011), Principles and Practice of SEM (3rd ed.), Figure 3.2 (p. 61): the 64 scores of the printed stem-and-leaf plot (M 12.73, SD 2.51) give the printed box plot with the quartiles at (n + 1)p: 25th and 75th percentiles 11 and 13.75, median 12, the lowest and highest scores not extreme 10 and 17, the outlier 27 (type-6 option added 2026-12-28; the default, Tukey’s hinges, gives the upper edge 13.5)',
        test: 'src/rengine/kline2011.webr.test.ts',
      },
    ],
    alternatives:
      'Box edges: Tukey’s hinges (the default, R’s boxplot()), type-7 quartiles (ggplot2) or quartiles at (n + 1)p, type 6 (Minitab, SPSS’s percentiles, Kline 2011).',
  },
  nca: {
    verified: [
      {
        citation:
          'van der Valk, Sumo, Dul & Schroeder (2016), Journal of Purchasing and Supply Management 22, Table 3 (48 buyer-supplier relations, the NCA package’s nca.example2): CE-FDH effect sizes .24, .31 and .32 and CR-FDH accuracies 96%, 92% and 94% for contractual detail, goodwill trust and competence trust, CR-FDH d .19 and .26 for the first two (competence trust .208 for the printed .22: the package data round the scores to two decimals); Dul, van der Laan & Kuik (2020), Organizational Research Methods 23(2), pp. 388–389: goodwill trust d .31 with the permutation p within Monte Carlo error of the printed .0017 (10,000 permutations) (added 2026-12-29)',
        test: 'src/rengine/vanDerValk2016.webr.test.ts',
      },
    ],
  },
  'nca:ceiling:clp': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), chapter 9, the illustrative example (nca.example): the final model, C-LP without Japan, n 27, scope 15563.6 (X 18–91, Y 1.2–214.4), ceiling zone 5094.910, d .327, slope 2.907, intercept −10.020, fit 59.4%, p .034 (p-accuracy .004); with Risk taking, d .33 and .33, p .034 and .003; also every C-LP effect size, line and bottleneck table of the NCA package on its two examples (added 2026-12-29)',
        test: 'src/rengine/dul2027.webr.test.ts',
      },
    ],
  },
  'nca:scope:theoretical': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), chapter 9, the illustrative example (nca.example), section 9.12.2: the scope robustness check with the theoretical scope 6–91 × 0–258, C-LP d .49, p .031 (added 2026-12-29)',
        test: 'src/rengine/dul2027.webr.test.ts',
      },
    ],
  },
  'nca:bottleneck:units': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), chapter 9, the illustrative example (nca.example), section 9.11: the C-LP bottleneck table in percentages of the range, in actual values (10 steps and Y = 1.2, 10, …, 210, 214.4), at Y percentiles 0 and 90, with X in percentiles and the cases below it, for one and two conditions, and at Y percentiles 85, 90, 95 with Japan (added 2026-12-29)',
        test: 'src/rengine/dul2027.webr.test.ts',
      },
    ],
  },
  'nca:exclude': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), chapter 9, the illustrative example (nca.example): the final model with Japan (row 14) left out, as nca.example[-14, ] (added 2026-12-29)',
        test: 'src/rengine/dul2027.webr.test.ts',
      },
    ],
  },
  ncadiff: {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), “Advanced functions”: nca_difference on nca.example2 after set.seed(123), the contrast, independent and paired tests (effect sizes, difference, p) (added 2026-12-29)',
        test: 'src/rengine/ncaDifference.webr.test.ts',
      },
    ],
  },
  'ncadiff:contrast': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), “Advanced functions”: nca_difference on nca.example2 after set.seed(123), the contrast test of goodwill and competence trust (normalised): 0.31, 0.32, difference 0.01, p .128 (added 2026-12-29)',
        test: 'src/rengine/ncaDifference.webr.test.ts',
      },
    ],
  },
  'ncadiff:independent': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), “Advanced functions”: nca_difference on nca.example2 after set.seed(123), the independent test of rows 1–24 and 25–48: 0.27, 0.37, difference 0.10, p .331 (added 2026-12-29)',
        test: 'src/rengine/ncaDifference.webr.test.ts',
      },
    ],
  },
  'ncadiff:paired': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), “Advanced functions”: nca_difference on nca.example2 after set.seed(123), the paired test with the simulated second measurement: 0.34, 0.33, difference −0.01, p .887 (added 2026-12-29)',
        test: 'src/rengine/ncaDifference.webr.test.ts',
      },
    ],
  },
  medsens: {
    verified: [
      {
        citation:
          'Tingley, Yamamoto, Hirose, Keele & Imai (2014), mediation: R package for causal mediation analysis, J Stat Softw 59(5), section 3.4: medsens on the framing data with a probit outcome and robust SEs, ρ = 0.3 where the ACME is zero in both arms, R²*_M R²*_Y .09 and R²~_M R²~_Y .0493 there, and the ρ = 0.4 row (added 2026-12-29)',
        test: 'src/examples/cards/sensitivity.webr.test.ts',
      },
    ],
  },
  ncapower: {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), “Advanced functions”: nca_power after set.seed(123), n = 50, effect size 0.2, slope 1, CE-FDH, power 0.98 (added 2026-12-29)',
        test: 'src/rengine/ncaPower.webr.test.ts',
      },
    ],
  },
  'nca:outliers:pairs': {
    verified: [
      {
        citation:
          'Dul (2027), Necessary Condition Analysis (NCA): Principles and Application (Chapman & Hall/CRC; online version 2.0.1), chapter 9, the illustrative example (nca.example): nca_outliers with k = 2 and condensed = TRUE for CR-FDH (section 9.9, 24 entries) and C-LP (section 9.12, 16 entries) (added 2026-12-29)',
        test: 'src/rengine/dul2027.webr.test.ts',
      },
    ],
  },
  influence: {
    verified: [
      {
        citation:
          'Pek & MacCallum (2011), Multivariate Behavioral Research 46(2), the industrialization and democracy example (Bollen’s 75 countries): Models C and D (χ² 40.170 on 38 df within .01, 53.874 on 40 df), Mahalanobis distances of cases 45, 68, 74 and 14 (21.766, 21.229, 10.868, 15.783; the text swaps 45 and 68, its Figure 6 does not), the case influence on χ² by refits: case 74 largest for Model C (−4.282), case 14 −0.384 there and largest for Model D (+4.741), and Model D’s χ² without case 45, 58.549 (added 2026-12-29)',
        test: 'src/rengine/pekMacCallum2011.webr.test.ts',
      },
    ],
  },
  'roc:compare:venkatraman': {
    verified: [
      {
        citation:
          'Venkatraman & Begg (1996), Biometrika 83(4), Example 4.1 and Table 4 (72 skin lesions, clinical against dermoscopic score, paired): statistic E = 64 exactly, and the permutation P within Monte Carlo error of the printed 0.88 from 1000 permutations (the paper counts permuted statistics above E, pROC those at or above it: 0.884 and 0.903 in 20,000 permutations) (added 2026-12-29)',
        test: 'src/rengine/venkatraman1996.webr.test.ts',
      },
    ],
  },
  localfit: {
    verified: [
      {
        citation:
          'Kline (2011), Principles and Practice of SEM (3rd ed.), Table 8.3 (Roth et al.’s recursive path model of illness, Table 3.4 data, N = 373): every correlation residual EQS prints (−.133 for fitness and stress, .082, −.092, −.057, .033, .015, −.041, illness’s .020 and the zeros), as the card’s residual correlations (cor.bentler)',
        test: 'src/rengine/kline2011.webr.test.ts',
      },
    ],
  },
  'model:cbsem:admissibility': {
    verified: [
      {
        citation:
          'Kline (2011), Principles and Practice of SEM (3rd ed.), Table 9.8 and the answer to exercise 6 of chapter 9 (p. 382): the wives’ solution of the configural model of Figure 9.8 is inadmissible, a Heywood case in the intimacy indicator’s error variance, −40.282 in LISREL; the card, fitted as LISREL fits (N − 1), gives −40.2826 and reports that negative variance on intimacy',
        test: 'src/rengine/kline2011.webr.test.ts',
      },
    ],
  },
  'roc:ci:bootstrap': {
    verified: [
      {
        citation:
          'Stata 19 manual, [R] rocreg, example 1 (Hanley & McNeil’s CT ratings, hanley.dta, 1,000 stratified bootstrap replications): AUC .8931711 exactly and the percentile interval .8224 to .9475 within the Monte Carlo error of Stata’s 1,000 replications (the card: 20,000; lower limit within .007, upper within .003)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'roc:ci:hanley': {
    verified: [
      {
        citation:
          'Hanley & McNeil (1982), the worked example of Table I: standard error .032; Stata’s roctab, option hanley: .0320. Q1 and Q2 are counted from the data as in the paper’s Table II (tied ratings as there), giving .031990; the paper’s approximations Q1 = A/(2 − A), Q2 = 2A²/(1 + A) give .0325 and are not used (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives: 'DeLong (the default), Hanley & McNeil, or a stratified bootstrap.',
  },
  'dynamicfit:cfaOne': {
    verified: [
      {
        citation:
          'McNeish & Wolf (2023), Behavior Research Methods 55, Table 1 (Catalino & Boulton’s one-factor model, loadings .67 .72 .63 .77 .66 .51, N = 240): on data whose correlations are exactly those the loadings imply, the card with the paper’s rule gives SRMR / RMSEA / CFI .032 / .057 / .985 at Level 1 (90/10: no 95/5 cutoff), .037 / .083 / .972 at Level 2 and .050 / .125 / .938 at Level 3, all three rows as printed to two decimals; the fitted model gives the same table as dynamic::cfaOne on the loadings typed in (added 2026-12-23)',
        test: 'src/rengine/mcneishWolf2023.webr.test.ts',
      },
    ],
    alternatives:
      'Cutoff rule: dynamic 1.1’s (95% specificity kept, the lower sensitivity reached reported; the default) or McNeish & Wolf’s (2023: 95/5, relaxed to 90/10, otherwise none). They differ only where a level overlaps the correct model: here Level 1 CFI .982 against .99.',
  },
  'dynamicfit:catOne': {
    verified: [
      {
        citation:
          'McNeish (2023), American Psychologist 78(9), Table 1 (one factor fitted by WLSMV to 8 ordinal items from two factors; the skewed cells 5 categories / loading .90 / N 1000, 3 / .90 / 400 and 3 / .60 / 400). The paper has no worked example, so the design was rerun: on one replication of each cell the card (McNeish & Wolf rule) gives Level 1 cutoffs inside the range of the paper’s own 200 per-replication cutoffs (OSF), and none at all in the third cell, as Table 1 prints (0). Over 200 replications per cell with the card’s steps the mean cutoffs equal the OSF means (SRMR / RMSEA / CFI .0361 / .0641 / .9961 against .0361 / .0640 / .9960; .0367 / .0338 / .9985 against .0369 / .0336 / .9984), the availability pattern is the paper’s (98.5 / 65 / 56.5% against 99 / 73.5 / 62; 0% in the third cell), and dynamic 1.1’s own rule would give far fewer (45.5 / 7 / 3%), so Table 1 used the McNeish & Wolf rule. Classification rates are 1–4 points below Table 1 because the generated data misfit slightly less. The OSF files give Table 1 with the Hu–Bentler CFI criterion at .96, not the .95 the text names, and with the SRMR and CFI cutoff columns swapped (added 2026-12-30)',
        test: 'src/rengine/mcneish2023.webr.test.ts',
      },
    ],
  },
  'dynamicfit:likertHB': {
    verified: [
      {
        citation:
          'McNeish (2024), Psychological Methods, Simulation 1 (three factors, four 5-point items each, fitted by ML; correct, or misspecified by four omitted methods factors at .30; balanced or skewed responses; N 400). The paper has no worked example, so the design was rerun: on one replication of the correct balanced cell the card’s likertHB gives Level-1 cutoffs inside the range of the paper’s own 200 per-replication Likert cutoffs (OSF, columns SRMR_NN, RMSEA_NN, CFI_NN); over 60 replications per cell with the card’s steps the mean cutoffs equal the OSF means in all four cells within two standard errors (correct balanced: SRMR / RMSEA / CFI .0436 / .0602 / .9609 against .0435 / .0596 / .9610). The OSF columns SRMR_HB, RMSEA_HB, CFI_HB are the multivariate-normal cutoffs (cfaHB), not likertHB (added 2027-01-01)',
        test: 'src/rengine/mcneish2024.webr.test.ts',
      },
    ],
  },
  'model:cbsem:tech4': {
    verified: [
      {
        citation:
          'Geiser (2013), Data analysis with Mplus, companion materials, chapter 3, 2_cfa_3_factors.out (Mplus 6.1): the three-factor CFA of the six KFT subtests (KFT.dat, listwise N = 455), ML: χ² 7.093 on 6 df and the TECH4 latent covariances (10.424; 5.247, 4.659; 11.088, 7.123, 14.953), correlations (.753, .888, .853) and means (0). Two covariances are .001 from lavaan’s optimum (5.2463, 7.1221), Mplus’s looser convergence. The factors are exogenous, so this checks the TECH4 table, not the implied moments of endogenous factors.',
        test: 'src/rengine/geiser2013.webr.test.ts',
      },
    ],
  },
  'chart:bar': {
    verified: [
      {
        citation:
          'Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.), Table 1.2: the CHDAGE data (100 subjects, aplore3), the count of each of the eight age groups (10, 15, 12, 15, 13, 8, 17, 10) and of CHD absent and present (57, 43) as printed. aplore3 labels the first group “20-39”; its ages are 20 to 29, as the book prints it (added 2027-01-01)',
        test: 'src/analyses/hosmer2013.test.ts',
      },
    ],
  },
  'match:matchit': {
    verified: [
      {
        citation:
          'Ho, Imai, King & Stuart (2011), Journal of Statistical Software 42(8), section 3, lalonde: exact matching on educ, black and hispan, the weighted difference in means of re78 807 (807.013; intercept 5524.47 against the printed 5524), the same with the covariates in the outcome model; the paper’s covariate-adjusted coefficients (314, −1882, 258, 657) follow from the same fit with white as the reference race (added 2027-01-01). The paper prints no balance tables; those are checked against MatchIt and cobalt in R.',
        test: 'src/rengine/match.webr.test.ts',
      },
    ],
  },
  'bsem:inlavaan': {
    verified: [
      {
        citation:
          'Jamil & Rue (2026), “INLAvaan: fast approximate Bayesian SEM in R”, arXiv:2604.00671, section 2: summary() of Bollen’s Political Democracy model (six residual covariances, INLAvaan 0.3.3 defaults). Every loading, regression and variance (posterior mean, SD, 2.5% and 97.5%) from the skew-normal marginals as printed, with the card’s INLAvaan 0.3.2; the six residual covariances, summarised from 1,000 copula draws with no seed printed, within Monte Carlo error. The marginal log-likelihood changed between versions (0.3.2: −1665.39; printed with 0.3.3: −1649.52) and is not compared (added 2027-01-01)',
        test: 'src/rengine/inlavaan.webr.test.ts',
      },
    ],
  },
  'model:cbsem:newParameters': {
    verified: [
      {
        citation:
          'Mplus User’s Guide, example 5.21 (printed output): the two-group twin ACE model written as Mplus writes it, MODEL CONSTRAINT: NEW(a c e h) with var = a² + c² + e², covmz = a² + c², covdz = 0.5a² + c². With a, c and e as new parameters (free, set by the three == constraints) and h defined, the log-likelihood −5216.004, χ² = 5.161 on 6 df, every estimate and standard error, and a = 0.801 (SE 0.035), c = 0.333 (0.078), e = 0.515 (0.011), h = 0.631 (0.053) as printed (added 2027-01-01). The exp() constraints are checked against OpenMx on the Jenss–Bayley model of Grimm et al. (2017), whose data are not public.',
        test: 'src/examples/mplus/ch5.webr.test.ts',
      },
    ],
  },
  'model:cbsem:inequality': {
    verified: [
      {
        citation:
          'Rindskopf (1983), Psychometrika 48(1), 73–83, hypothetical correlation matrices with N = 101, maximum likelihood with N − 1. Table 2 (two factors, error variances at least .49, .64, .49 and .25): unconstrained the exact fit (loadings .8 / .6 / .7 / .9, error variances .36 / .64 / .51 / .19); constrained every bound binds, the loadings .730 / .621 / .720 / .868, the factor correlation .535 and χ² = .755 on 1 df as printed. The table prints the third fixed part as .714 (√.51) where the text and the printed estimates need .49 (√.49 = .700), a slip. Table 3 (one factor, e1 ≥ e2 ≥ e3, unconstrained in the opposite order): with non-negative variances, as Rindskopf’s squared coefficients imply, the three error variances equal (.760²), the loadings .665 / .651 / .632 and χ² = .422 on 0 df as printed; without them the ordering lets lavaan’s constrained optimiser run off (a negative error variance), which the card reports (added 2026-12-31)',
        test: 'src/rengine/rindskopf1983.webr.test.ts',
      },
      {
        citation:
          'Dillon, Kumar & Mulani (1987), Psychological Bulletin 101(1), 126–135, Tables 1–2: Fishbein & Ajzen’s five attitude measures (N = 62), two factors with their correlation fixed at .50. Unconstrained the semantic differential’s error variance is −.248; held non-negative it binds at 0 with χ²(5) = 17.58, GFI .912, AGFI .737, loadings .726, .908, .777, .842, .777 and unique coefficients .600, .517, .373, .517 as printed; fixed at 0, χ²(6) = 17.58 and AGFI .781. Table 2 prints the second loading as .902, where the optimum is .908 (LISREL stopped short on a flat likelihood; χ² 17.577 against 17.584).',
        test: 'src/rengine/rindskopf1983.webr.test.ts',
      },
    ],
  },
  'model:pls:fitIndices': {
    verified: [
      {
        citation:
          'Schuberth, Rademaker & Henseler (2023), European Journal of Marketing 57(6), 1678–1702, Figure 1: three composites in a chain (weights .6/.4/.2, .4/.5/.5, .3/.5/.6, paths .5 and .6), on data with exactly each scenario’s population correlation matrix (the printed matrices reproduced from the weights and paths). The estimated chain’s SRMR, d_G (base 10), NFI and GFI are the printed 0/0/1/1; .07/.09/.86/.97 with the direct effect left out (ours .0747, .0895, .859, .973); and .11/.08/.81/.93 with the composites in reversed order (.1121, .0762, .814, .926), as cSEM 0.7.1 gives on the same data. The printed GFI is the ULS form: cSEM’s default ML GFI gives .843 and .924 (added 2027-01-01)',
        test: 'src/examples/schuberth2023.test.ts',
      },
    ],
  },
  'builtin:wpls': {
    verified: [
      {
        citation:
          'Becker & Ismail (2016), European Management Journal 34(6), 606–617, Table 2: the ECSI model of Tenenhaus et al. (2005) on its 250 customers (mobi), path weighting, with a weight of 1 for the first 100 customers and 0 for the rest. WPLS gives exactly the estimates on the first 100 customers, as the paper’s columns 2 and 3 agree, and both the original PLS and the WPLS columns match the printed two decimals in 21 of 24 cells; three round the other way within .0053 (.1948 printed .20, .5049 printed .51, .4547 printed .46), where seminr gives our values to four decimals (the paper used SmartPLS 3). The copied text of the PDF loses the minus of the WPLS Expectation → Satisfaction path (−.01; ours −.0145). Also: integer weights equal the unweighted estimates on rows repeated by them (added 2027-01-01)',
        test: 'src/engine/becker2016.test.ts',
      },
    ],
  },
  'builtin:plscNonlinear': {
    verified: [
      {
        citation:
          'Dijkstra & Schermelleh-Engel (2014), Psychometrika 79(4), 585–604, Table 1: two exogenous factors correlated −.3, an outcome with effects .5 and −.3, an interaction −.2 and quadratic terms .1 and −.15, three indicators per factor loading .8, n = 400, 10,000 replications. Our rerun with the new “normal latent moments” option (the paper’s estimator, cSEM’s .normality = TRUE) gives means .499, −.301, −.199, .098, −.148, ρ −.298 and R² .540 with standard deviations .050, .055, .087, .062, .057, .055 and .072, against the printed .500/.050, −.300/.055, −.198/.086, .099/.061, −.148/.058, −.300/.054 and .541/.073. The default, moments estimated from the data (cSEM’s default), is consistent too but has smaller standard deviations for the nonlinear terms (.071, .047, .047), so it does not reproduce the table (added 2027-01-01)',
        test: 'src/engine/dijkstra2014.test.ts',
      },
    ],
  },
  'psem:poisson': {
    verified: [
      {
        citation:
          'Lefcheck, Structural Equation Modeling in R for Ecology and Evolution (online book), chapter 3, section 3.7: two Poisson regressions (y1, y2 on x1), a linear regression of y3 on both, and a correlated error of the counts, on data the book simulates in R (set.seed(87), n 50). The card reproduces the printed summary(): the claim y3 ⫫ x1 (critical value −0.7187, P .476), Fisher’s C 1.485 on 2 df (P .476), the log-likelihood χ² 0.558 on 1 df (P .455), the AIC 609.236, the four coefficients with their SEs, critical values, P and latent-linear standardised values to four decimals, the correlated error .3155 (P .0136) and the Nagelkerke R² .01 / .00 (y3 .08). The log-likelihood χ² (Shipley & Douma 2020) was added to the card for this check (added 2026-12-30)',
        test: 'src/rengine/lefcheckBook.webr.test.ts',
      },
    ],
  },
  'model:pls:ordinal': {
    verified: [
      {
        citation:
          'Cantaluppi, G. (2012). A partial least squares algorithm handling ordinal variables also in presence of a small number of categories. arXiv:1212.5049, section 7.1, Table 1: ordinal PLS (OPLS, PLS on the polychoric correlations) of the ECSI model on the mobile phone data (mobi, N = 250). With every item ordered and centroid inner weighting, the card’s OrdPLS (cSEM) reproduces all twelve OPLS path coefficients to three decimals (.584, .612, .037, .596, .199, .035, .517, .198, .563, .261, .493, .043). OrdPLSc adds the disattenuation of the same weights, checked against cSEM run natively (rengine/ordinalPls). The paper’s PLS column was computed on another version of the data (Expectation ← Image .491 against today’s .505)',
        test: 'src/rengine/cantaluppi2012.webr.test.ts',
      },
    ],
  },
  'model:pls:htmtInference': {
    verified: [
      {
        citation:
          'Hair, J. F., Hult, G. T. M., Ringle, C. M., Sarstedt, M., Danks, N. P., & Ray, S. (2021). Partial least squares structural equation modeling (PLS-SEM) using R. Springer, section 4.6, Fig. 4.10: the HTMT of the simple corporate reputation model (COMP, LIKE, CUSA, CUSL; corp_rep_data) and its 90% percentile bootstrap interval from seminr’s 1,000 resamples. The helper’s HTMT of all six pairs reproduces the printed values (.780, .465, .532, .577, .737, .755); its upper bound (the 95th percentile, 10,000 resamples) is within the Monte Carlo error of both bootstraps of every printed 95% CI end (.843, .554, .627, .647, .801, .803; largest difference .004). The resamples are the app’s own, so the bounds agree in distribution, not draw for draw',
        test: 'src/measurement/hair2021Htmt.test.ts',
      },
    ],
  },
  'model:missing:twostage': {
    verified: [
      {
        citation:
          'Cai, L., & Lee, T. (2009). Covariance structure model fit testing under missing data: An application of the supplemented EM algorithm. Multivariate Behavioral Research, 44(2), 281–304, pp. 297–299 and Table 6: the correlated two-factor model of Mardia, Kent & Bibby’s open-book/closed-book scores (N = 88) with the last three scores missing when the first two sum to less than 80 (28 cases). The card’s two-stage approach gives their naive statistic T_F = 11.92 (with N − 1), the residual-based T_B = 5.82 (p = .21; Savalei & Bentler’s statistic, which the card reports) and the loadings 11.79, 10.67, 10.47, 13.67, 14.44; complete data T_F = 2.07. Their Supplemented EM standard errors, a numerical approximation, differ by 1–4% on the three loadings with missing values and are not compared (checked 2027-01-01)',
        test: 'src/rengine/caiLee2009.webr.test.ts',
      },
    ],
  },
  'roc:compare:bootstrap': {
    verified: [
      {
        citation:
          'Pepe, M. S. (2003). The statistical evaluation of medical tests for classification and prediction. Oxford University Press, Example 5.2 (pp. 109–110) and p. 125: the pancreatic cancer markers of Wieand et al. (1989), partial AUCs for false-positive fractions up to 0.2 of 0.14 (CA 19-9) and 0.05 (CA 125), their paired difference significant on 5000 bootstrap samples (p < 0.001). The card’s paired bootstrap test of the two partial AUCs (specificity 0.8 to 1, 5000 samples) gives 0.1427 and 0.0452 and p < 0.001; the full AUCs 0.86 and 0.71 are as printed (checked 2027-01-01)',
        test: 'src/rengine/wieand1989.webr.test.ts',
      },
    ],
  },
  'roc:pauc': {
    verified: [
      {
        citation:
          'Zhou, X.-H., Obuchowski, N. A., & McClish, D. K. (2011). Statistical methods in diagnostic medicine (2nd ed.). Wiley, section 4.2.6.1 (Case Study 3, Table 4.6): the nonparametric partial area of radiologist 4’s MRA ratings up to the false-positive rate of the rating 4 cutoff (23/101), by summed trapezoids (equation 4.83). The card, with the specificity range 78/101 to 1, gives 1015/6262 = 0.16209, the printed 0.162; its full area 0.913 and DeLong variance 0.000514 are also as printed. Robin et al. (2011, pROC) print partial AUCs for aSAH that no released pROC gives (3.1% and 3.0% against 3.34% and 3.28% in pROC 1.4.3 and 1.19.1; checked 2027-01-01)',
        test: 'src/rengine/zhou2011.webr.test.ts',
      },
    ],
  },
  'psem:phylo': {
    verified: [
      {
        citation:
          'Paradis, E. (2012). Analysis of phylogenetics and evolution with R (2nd ed.). Springer, section 6.1, pp. 221–222: gls of longevity on body mass for five primates with a Brownian-motion correlation (corBrownian), fitted by REML. The card reproduces the printed slope 0.4319328 (SE 0.2864904, t 1.507669, p 0.2288) and AIC 17.48072 (checked 2027-01-01)',
        test: 'src/rengine/psem.webr.test.ts',
      },
    ],
  },
  'psem:phylo:lambda': {
    verified: [
      {
        citation:
          'Gonzalez-Voyer, A., & von Hardenberg, A. (2014). An introduction to phylogenetic path analysis. In L. Z. Garamszegi (Ed.), Modern phylogenetic comparative methods and their application in evolutionary biology (pp. 201–229). Springer, Table 8.1: nine path models of five traits of 100 simulated Rhinogradentia, each claim by PGLS with Pagel’s λ by maximum likelihood (caper). With the Pagel’s-λ option and the claim responses of the chapter’s tutorial (litter size against nose length and dispersal distance, range size against litter size and dispersal distance), the card reproduces models 1–6: C 63.809, 62.769, 28.973, 6.582, 5.258, 6.439 with their k and p. Models 7–9 are not reproducible from a correct basis set: the tutorial tests them with model 1’s conditioning sets, which miss nose length’s new parent (range size); its own claims give the printed 6.018, 7.699 and 7.362. The Pagel’s-λ option and the choice of each claim’s response were added to the card for this check (added 2026-12-31)',
        test: 'src/rengine/gonzalezVoyer2014.webr.test.ts',
      },
    ],
  },
  'psem:binomial': {
    verified: [
      {
        citation:
          'Grace, Johnson, Lefcheck & Byrnes (2018), Ecosphere 9(6), e02283, Example 5, Table 7 (prairie resilience to Chinese tallow; USGS data release doi:10.5066/P9MOHC0C, N 377): two logistic regressions, resilience on tree size, burn completeness and season, and burn completeness on season and herbaceous biomass. The raw coefficients 2.738, 1.493, 1.364, 0.524 and their standard errors .337, .298, .234, .148 as printed, the latent-theoretical standardized coefficients .40 / .54 / .30 / .34 / .22 and the observed-empirical ones .36 / .48 / .27 / .30 / .20 as printed. Two slips: b1 is printed .570 for 0.5692, and its standard error .349 is the intercept’s (b1’s is 0.0855) (added 2026-12-30)',
        test: 'src/rengine/grace2018.webr.test.ts',
      },
    ],
  },
  'lca:aux:ml': {
    verified: [
      {
        citation:
          'Bakk & Kuha (2018), Psychometrika 83(4), Tables 1 and 3 (Latent GOLD 5.1: 3 classes, 6 binary items at separation .7 / .8 / .9, n 500 / 1000 / 2000, modal assignment). Its simulations were rerun with the card’s own R, 500 replications per cell. Table 1 (a covariate uniform on 1–5, the class-3 slope with true value 1): the ML three-step mean bias is within simulation error in all nine cells (−.31 / −.17 / −.11 against −.27 / −.20 / −.12 at low separation, −.06 / −.01 / −.02 against −.06 / −.02 / −.01 at medium, .00 / .01 / .00 against .01 / .01 / .00 at high), the RMSE at medium and high separation within 15%. Table 3 (a distal outcome with class means −1, 1, 0): the BCH means’ bias at medium and high separation within simulation error (−.05 / .00 / .00 against −.03 / .01 / .00; −.01 / .00 / .00 against .00 / .01 / .00), the RMSE within 15% from n 1000. At low separation the card’s BCH bias is larger (−.47 / −.31 / −.15 against −.38 / −.22 / −.12): poLCA started at the true values stops at a lower local maximum in 15% of samples, and with the highest class mean taken gives Table 3’s −.38; the card finds the higher likelihood. On three replications the card gives the rerun’s estimates (added 2026-12-30)',
        test: 'src/rengine/bakkKuha2018.webr.test.ts',
      },
      {
        citation:
          'Bakk & Kuha (2018), Psychometrika 83(4), section 4.1, Tables 6–7 (Latent GOLD 5.1): four tolerance classes of the GSS 1976–77 (N 2689; data of Bakk, Oberski & Vermunt 2014, Harvard Dataverse, doi:10.7910/DVN/24497) and the multinomial logit of class on education and cohort. With step 1 under Latent GOLD’s default priors (the card’s option), the ML three-step estimates of Table 7 within .007 and their SEs within .01 (High school, College, Cohort: “Intolerant” −.72 / −2.22 / .96, “Intolerant of Right” −.08 / −1.29 / −.04, “Intolerant of Left” −.41 / −1.75 / .43 against .42), the cohort Wald test p < .001. With plain ML the “Intolerant of Left” cohort slope is .28 instead of .42 (added 2026-12-30)',
        test: 'src/rengine/bakkKuha2018gss.webr.test.ts',
      },
    ],
  },
  'lca:aux:bch': {
    verified: [
      {
        citation:
          'Bakk & Kuha (2018), Psychometrika 83(4), Table 1 (Latent GOLD 5.1: 3 classes, 6 binary items at separation .7 / .8 / .9, a covariate uniform on 1–5, the class-3 slope with true value 1, n 500 / 1000 / 2000, modal assignment). The simulation was rerun with the card’s own R, 500 replications per cell: the BCH three-step mean bias is within simulation error of Table 1 in all nine cells (−.30 / −.17 / −.10 against −.25 / −.16 / −.11 at low separation, −.04 / .02 / .00 against −.03 / .02 / .01 at medium, .01 / .01 / .00 against .02 / .01 / .01 at high), the RMSE at medium and high separation within 15% (.29 / .21 / .14 against .30 / .24 / .15; .15 / .11 / .07 against .16 / .10 / .07), and inadmissible samples only at low separation (26 / 8 / 2 here, 11 / 4 / 0 in the paper). On two replications the card gives the rerun’s estimates (added 2026-12-30)',
        test: 'src/rengine/bakkKuha2018.webr.test.ts',
      },
      {
        citation:
          'Bakk & Kuha (2018), Psychometrika 83(4), section 4.1, Tables 6–7 (Latent GOLD 5.1): four tolerance classes of the GSS 1976–77 (N 2689; data of Bakk, Oberski & Vermunt 2014, Harvard Dataverse, doi:10.7910/DVN/24497) and the multinomial logit of class on education and cohort. With step 1 under Latent GOLD’s default priors (the card’s option), the BCH three-step estimates of Table 7 within .007 and their SEs within .01 (“Intolerant” −.76 / −2.25 / .96, “Intolerant of Right” −.04 / −1.31 / −.01, “Intolerant of Left” −.53 / −1.80 / .44), the cohort Wald test p < .001 (added 2026-12-30)',
        test: 'src/rengine/bakkKuha2018gss.webr.test.ts',
      },
    ],
  },
  'lca:prior:latentgold': {
    verified: [
      {
        citation:
          'Bakk & Kuha (2018), Psychometrika 83(4), section 4.1, Tables 6–7 (Latent GOLD 5.1): four tolerance classes of the GSS 1976–77 (N 2689; data of Bakk, Oberski & Vermunt 2014, Harvard Dataverse, doi:10.7910/DVN/24497) and the multinomial logit of class on education and cohort. Step 1 at the posterior mode under Latent GOLD’s default priors (Bayes constants 1; Technical Guide for Latent GOLD 5.1, section 7.3) gives Table 6’s class sizes (.56 / .23 / .11 / .10) and its twenty item probabilities within .006, and with them Table 7’s three-step estimates; plain ML differs for the weakly identified “Intolerant of Left” class (cohort .28 against .42) (added 2026-12-30)',
        test: 'src/rengine/bakkKuha2018gss.webr.test.ts',
      },
    ],
  },
  'builtin:bootstrap': {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle & Sarstedt (2022), A Primer on PLS-SEM, 3rd ed. (SmartPLS 4), Exhibits 6.18 and 6.19: the built-in engine’s bootstrap of the extended corporate reputation model (10,000 samples, mean replacement) gives the 13 path coefficients and 7 total effects as printed, and their t values and 95% percentile limits within the Monte Carlo error of both runs (added 2026-12-23)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  'model:bootInadmissible:keep': {
    verified: [
      {
        citation:
          'Aguirre-Urreta & Rönkkö (2018), MIS Quarterly 42(3), Figure C1 (read off): the simple model at N = 50, matrixpls keeping inadmissible bootstrap draws as it does by default; PLSc γ1 percentile coverage about .99 and normal about .998. The Aguirre-Urreta & Rönkkö cards with Inadmissible PLSc draws set to Keep give .990 and .994 (500 samples, 1,000 bootstrap draws each), in desktop R and the browser’s R (added 2026-12-27)',
        test: 'src/examples/cards/model.aguirreRonkko.webr.test.ts',
      },
    ],
  },
  'model:bootInterval:bca': {
    verified: [
      {
        citation:
          'Efron & Tibshirani (1993), An Introduction to the Bootstrap, section 14.3 and Table 14.2: the spatial test data (26 children’s A scores), θ = var(A) = 171.5; the jackknife acceleration .061 and, with 1116 of 2000 draws below θ̂ (ẑ0 = .146), the 90% BCa levels .110 and .985 (the book rounds .9845 up), through the summary every built-in and R BCa interval uses; the R summary equals it on the same draws, and both equal boot::boot.ci (added 2026-12-28)',
        test: 'src/engine/efron1993bca.test.ts',
      },
    ],
    alternatives:
      'Offered: percentile (the default), BCa and studentized (bootstrap-t) intervals; BCa with the R engine needs cSEM (its jackknife).',
  },
  'model:bootInterval:percentile': {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle & Sarstedt (2022), A Primer on PLS-SEM, 3rd ed. (SmartPLS 4), Exhibits 6.18 and 6.19: the extended corporate reputation model (N = 344, mean replacement), 10,000 bootstrap samples, percentile intervals: the card (seminr) and the built-in engine, each with its own draws, give all 13 path coefficients and 7 total effects as printed, and their t values and 95% percentile limits within the Monte Carlo error of both runs (desktop R and the browser’s R) (added 2026-12-23)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  'correlation:bootstrap': {
    verified: [
      {
        citation:
          'Efron & Tibshirani (1993), An Introduction to the Bootstrap, law school data (Table 3.1, n = 15): the card gives r = .776 with bootstrap SE .1326 from 20,000 resampled pairs, against Table 6.1’s .132 (B = 3200), within the Monte Carlo error of both (desktop R and the browser’s R) (added 2026-12-23)',
        test: 'src/rengine/efronTibshirani.webr.test.ts',
      },
    ],
  },
  'ttest:bootstrap': {
    verified: [
      {
        citation:
          'Efron & Tibshirani (1993), An Introduction to the Bootstrap, mouse data (Table 2.1): with 20,000 resamples the card gives the difference of the means 30.63 with bootstrap SE 26.97 (book, eq. 8.11, B = 1400: 26.85; ideal bootstrap SE 26.90), resampling the two groups separately as the book does, and for the treated mice the mean 86.86 with percentile limits 44.1 / 134.4 (95%) and 50.1 / 126.7 (90%) against Table 13.1’s 45.9 / 135.4 and 49.7 / 126.7 from 1000 resamples: within the Monte Carlo error of both (desktop R and the browser’s R) (added 2026-12-23)',
        test: 'src/rengine/efronTibshirani.webr.test.ts',
      },
    ],
    alternatives:
      'BCa’s acceleration: the card (boot::boot.ci) estimates it from regression on the resamples; Efron & Tibshirani (eq. 14.15, bcanon) use the jackknife. On their spatial-test example the two give a = 0.0606 and 0.0612, a negligible difference in the limits.',
  },
  'dynamicfit:DDDFI': {
    verified: [
      {
        citation:
          'McNeish & Wolf (2024), Structural Equation Modeling 31(5), Example 1 (Table 2, Supplemental Chapter F: seven items of Field’s anxiety questionnaire, N = 2571, as two equivalent models): both fit as printed (χ²(13) = 66.77, RMSEA .040, CFI .986) and the card gives the Close, Fair and Mediocre CFI / RMSEA cutoffs .990 / .035, .979 / .050, .972 / .059 (Model 1a) and .988 / .035, .980 / .048, .970 / .058 (Model 1b), within the paper’s .002 Monte Carlo error of Table 2; on data with the file’s covariance matrix, cell for cell the table of dynamic::DDDFI on SAQ8.sav itself (desktop R) (added 2026-12-23)',
        test: 'src/rengine/mcneishWolf2024.webr.test.ts',
      },
      {
        citation:
          'McNeish & Wolf (2024), Structural Equation Modeling 31(5), Example 2 (Table 3: the BDI-II, 21 items, N = 1040, García-Batista et al. 2018 data, MLR with non-normal simulation, the package default of 250 replications): one- and two-factor models fit as printed (robust RMSEA .058 / .050, CFI .886 / .915) and the card gives the three levels’ RMSEA / CFI cutoffs within .006 of Table 3, cell for cell the table of dynamic::DDDFI on the same data (desktop R) (added 2026-12-23)',
        test: 'src/rengine/mcneishWolf2024.webr.test.ts',
      },
    ],
  },
  'dynamicfit:hier1HB': {
    verified: [
      {
        citation:
          'McNeish & Manapat (2024), Structural Equation Modeling 31(1), Table 1 (Reynolds & Keith’s WISC-V model: a general factor over five first-order factors, item 7 loading directly on it, N = 2200): on data whose correlations are exactly those the published standardised estimates imply, the card gives the four measurement levels SRMR / RMSEA / CFI .032 / .034 / .985, .036 / .045 / .978, .038 / .054 / .974, .039 / .066 / .968 (printed .032 / .035 / .984, .036 / .045 / .979, .038 / .054 / .974, .039 / .066 / .967: within the Monte Carlo error of 500 replications) and cross-loadings .41, .486, .413, .34 (printed .41, .49, .41, .34), the same table as dynamic::hier1HB on the hand-written lavaan fit, in desktop R. The model needed items loading directly on a higher-order factor, added for it (added 2026-12-23)',
        test: 'src/rengine/mcneishManapat2024.webr.test.ts',
      },
    ],
  },
  'dynamicfit:hier2': {
    verified: [
      {
        citation:
          'McNeish & Manapat (2024), Structural Equation Modeling 31(1), Table 1 (Reynolds & Keith’s WISC-V model: a general factor over five first-order factors, item 7 loading directly on it, N = 2200): on data whose correlations are exactly those the published standardised estimates imply, the card gives the two structural levels .024 / .024 / .992 and .030 / .032 / .986 (printed .024 / .023 / .992 and .030 / .033 / .986), the same table as dynamic::hier2 on the hand-written lavaan fit, in desktop R (added 2026-12-23)',
        test: 'src/rengine/mcneishManapat2024.webr.test.ts',
      },
    ],
  },
  'dynamicfit:cfaHB': {
    verified: [
      {
        citation:
          'McNeish & Wolf (2023), Psychological Methods 28(1), worked example (three factors, 15 items, N = 500, Tables 3–5): on data whose covariance equals the Table 3 standardized model exactly, the card gives the cross-loading magnitude .445, Level-1 SRMR .035 and RMSEA .023 as printed and CFI .985 (printed .987, within the 500-replication Monte Carlo error), and the paper’s verdict that only SRMR keeps both error rates at 5% (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  bollenstine: {
    verified: [
      {
        citation:
          'Bollen & Stine (1992), Sociological Methods & Research 21(2), p. 220: model B of the industrialization and political democracy example, T_B 73.6 on 44 df with bootstrap p .055 from 250 replications; the card gives T_B 73.62 and p within the Monte Carlo error of 250 draws (20 seeds in desktop R: .020 to .068, mean .047) (added 2026-12-22)',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
    ],
  },
  'cbmodels:bollenstine': {
    verified: [
      {
        citation:
          'Bollen & Stine (1992), Sociological Methods & Research 21(2), pp. 218–220: models A and B (T_A 39.6 on 38 df, T_B 73.6 on 44 df), the difference 34 on 6 df, and the modified bootstrap of the difference under model B, which none of 250 bootstrap differences reached; the card gives 39.64, 73.62, 33.98 on 6 df and a bootstrap p below .01 (added 2026-12-22)',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
    ],
    alternatives: 'The χ² difference test with its asymptotic p, or its Bollen–Stine bootstrap p.',
  },
  'meta:threelevel': {
    verified: [
      {
        citation:
          'Cheung (2015), Meta-Analysis: A Structural Equation Modeling Approach, ch. 6, Bornmann et al. (2007) data, ML: the intercept −0.10078, τ²(2) 0.00380 and τ²(3) 0.01414, Q 221.3 on 65 df, I²(2) 15.68% and I²(3) 58.39%, −2LL 25.8, and with the fellowship moderator −0.00661, −0.19559, τ² 0.00353 and 0.00291, as printed (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'REML or ML; standard errors with the variance components taken as known (metafor) or from the full observed information (metaSEM).',
  },
  'meta:fullse': {
    verified: [
      {
        citation:
          'Cheung (2015), ch. 5 (BCG log odds ratios): −0.74197 (SE 0.17863), τ² 0.30246 (SE 0.15663), Q 163.2; ch. 4.7 (Jaramillo05): 0.18662 (SE 0.01933), τ² 0.01703 (SE 0.00414), and with the centred individualism index 0.185963 (0.019030), −0.001321 (0.000977), τ² 0.016341 (0.004020), as metaSEM’s meta() prints them; metafor’s own SEs differ (0.17795, 0.15486) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:ttest': {
    verified: [
      {
        citation:
          'Konstantopoulos (2011), Research Synthesis Methods 2, Table 4 (two-level, REML): 0.128 (SE 0.044), 95% CI 0.040–0.216 by t on 55 df, as printed (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:hetci:SATT': {
    verified: [
      {
        citation:
          'Konstantopoulos (2011), Table 4: τ² 0.088 (SE 0.020), Satterthwaite 95% CI 0.059–0.146, as printed (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:hetci:PL': {
    verified: [
      {
        citation:
          'Cheung (2015), ch. 4.7 (Jaramillo05): likelihood-based 95% intervals τ² (0.0106, 0.0276) and I² (0.732, 0.877), as printed; the Q-profile ones differ (added 2026-12-22)',
        test: 'src/rengine/cheung.webr.test.ts',
      },
    ],
  },
  'meta:knha': {
    verified: [
      {
        citation:
          'Knapp & Hartung (2003), Statistics in Medicine 22, section 5 (BCG trials, latitude centred, their within-trial variances): method-of-moments τ² 0.0622, y = −0.708 − 0.029x, usual t −7.08 and −4.30, adjusted t −6.00 and −3.64; empirical Bayes τ² 0.1388, −0.720 − 0.028x, both tests equal, as printed. Their REML τ² (0.0614) is not metafor’s (0.0755): not checked (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:bias': {
    verified: [
      {
        citation:
          'Duval & Tweedie (2000), Biometrics 56, Example 1 (teacher expectancy, DerSimonian–Laird): random-effects estimate 0.089 (−0.020, 0.199), L0 = 3 missing studies on the left (SE 2.9), filled estimate 0.027 (−0.100, 0.155), Begg’s p .07, as printed (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., chapter 35 (passive smoking and lung cancer, 37 studies, random effects): mean 0.213 (risk ratio 1.238), rank correlation 0.14 with one-tailed p 0.107, Egger one-tailed p 0.012, trim-and-fill 0.173 (1.189); Egger’s intercept 0.902 against the printed 0.89 (added 2026-12-24)',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
  },
  'regression:bootstrap': {
    verified: [
      {
        citation:
          'Efron & Tibshirani (1993), An Introduction to the Bootstrap, chapter 9 (hormone data, Tables 9.1–9.3): least-squares fits 34.17, −.0574 (se .87, .0045) and with lots 32.13/36.11/35.60, −.0601; bootstrapping pairs (B = 800) se .77, .0045 (eq. 9.33) within Monte Carlo error; resampling residuals reaches the ideal se-hat with divisor n, .83, .0043 (eq. 9.30) (added 2026-12-24)',
        test: 'src/rengine/efronTibshirani.webr.test.ts',
      },
    ],
    alternatives:
      'Cases resampled (pairs, the default; valid without assuming the model’s errors, Efron & Tibshirani §9.5) or residuals resampled with the predictors fixed (§9.4); percentile and BCa intervals.',
  },
  'meta:bias:egger:lm': {
    verified: [
      {
        citation:
          'Duval & Tweedie (2000), Example 1: Egger et al.’s test p = .06, as quoted; metafor’s default form (the standard error as a moderator of the random-effects model) gives .013 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:bias:trimfill:R0': {
    verified: [
      {
        citation:
          'Duval & Tweedie (2000), Example 1: R0 = 2 missing studies, SE 2.4, as printed (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'metasem:REM': {
    verified: [
      {
        citation:
          'Cheung (2015), section 7.5, Digman97 by random-effects TSSEM with acov = "individual": pooled correlations and τ² to the printed three digits, stage-2 loadings within 2e-4 and SEs within 1e-4, CFI .9911, RMSEA .0158, SRMR .0463 as printed, χ² 8.507 for 8.512, Q 2390 for 2381 (metaSEM 1.5 vs the book’s version) (added 2026-12-22)',
        test: 'src/rengine/cheung.webr.test.ts',
      },
    ],
  },
  'metasem:FEM': {
    verified: [
      {
        citation:
          'Cheung (2015), section 7.5, Digman97 by fixed-effects TSSEM with the card’s N − 1 (Wishart) sample sizes: pooled correlations and their SEs to the printed four digits, stage 2 χ² 65.060 for 65.0609, CFI .9802, RMSEA .0583, SRMR .0284 as printed; stage 1 χ² 1499.50 for the printed exact Wishart 1499.734 (current OpenMx sits 0.23 below the exact χ² with N too) (added 2026-12-29)',
        test: 'src/rengine/cheung.webr.test.ts',
      },
    ],
  },
  'meta:threelevel:fullse': {
    verified: [
      {
        citation:
          'Cheung (2015), ch. 6: metaSEM’s standard errors, intercept 0.04013, τ²(2) 0.00272, τ²(3) 0.00914, and with the moderator 0.03711 and 0.05416, with their Wald intervals, as printed; metafor’s, which take the variance components as known, differ (0.03442 and 0.05194) (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'chart:scatter': {
    verified: [
      {
        citation:
          'Anscombe (1973), all four datasets: the scatterplot’s least-squares line y = 3 + 0.5x and r = 0.816, to 3 significant digits (added 2026-12-28)',
        test: 'src/rengine/anscombe.webr.test.ts',
      },
    ],
  },
  'match:nnmatch': {
    verified: [
      {
        citation:
          'Stata Treatment-Effects Reference Manual (Release 14), teffects nnmatch, examples 1–4 on cattaneo3 (N = 4,642): ATE −240.3306 (28.43006) with 1 to 139 matches (Mahalanobis on mage, prenatal1, mmarried, fbaby; the same with exact matching on the binaries and Euclidean on mage), −223.8389 (26.19973) with at most 25 matches (exact cells, Mahalanobis on mage and fage, bias-adjusted on both) and −241.5264 (24.39661) with 11 to 1,310 matches (exact matching only), all to the printed digits, also from the exported script; ATT and ATC equal the Matching package’s. Imbens (2015), Table 15: full-sample matching on the experimental Lalonde data, ATE 2.21 (his conditional SE .82; the card’s population SE .83).',
        test: 'src/rengine/nnmatch.webr.test.ts',
      },
    ],
  },
  'match:weighting': {
    verified: [
      {
        citation:
          'Stata [CAUSAL] teffects ipw manual (Cattaneo 2010 birthweight data, 4,642 births): inverse-probability weights from a probit propensity score, ATE −230.6886 (SE 25.81524) and ATET −225.1773 (SE 23.66458), reproduced to the printed digits (added 2026-12-28)',
        test: 'src/rengine/cattaneo2010.webr.test.ts',
      },
    ],
  },
  'roc:pauc:empirical': {
    verified: [
      {
        citation:
          'Stata [R] rocreg manual, example 3 (Wieand et al. 1989 pancreatic cancer markers, 90 cases and 51 controls): the nonparametric partial AUCs up to a false-positive rate of .5, .3932462 (CA 19-9) and .2496732 (CA 125), reproduced exactly; the case–control bootstrap percentile intervals (.3489–.4338, .1838–.3225) and the paired test (p .001) within Monte Carlo error (added 2026-12-28)',
        test: 'src/rengine/wieand1989.webr.test.ts',
      },
    ],
  },
  'roc:pauc:correct': {
    verified: [
      {
        citation:
          'McClish (1989), Medical Decision Making 9, p. 191: the standardization ½ (1 + (A − min) / (max − min)), her worked example (A = 0.18 between false-positive rates 0.7 and 0.9 gives 0.75, between 0.3 and 0.5 gives 0.92), and the card’s corrected partial AUC equal to it over both ranges on Hanley & McNeil’s CT ratings, to 1e-10 (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives: 'Uncorrected partial area, or McClish’s standardized one.',
  },
  'roc:cutpoint:youden': {
    verified: [
      {
        citation:
          'Stata’s roctab detail table for Hanley & McNeil’s Table I: every cut-point’s sensitivity and specificity; Youden’s J is largest at rating ≥ 4 (86.27%, 77.59%) (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'roc:cutpoint:closest.topleft': {
    verified: [
      {
        citation:
          'Stata’s roctab detail table for Hanley & McNeil’s Table I: the point closest to the top-left corner is rating ≥ 4 (86.27%, 77.59%), from the printed sensitivities and specificities (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'reliability:blandaltman': {
    verified: [
      {
        citation:
          'Bland & Altman (1986), Lancet i: 307–310, Table 1 (PEFR, 17 subjects, first readings): mean difference −2.1, s 38.8, limits at 2 SD −79.7 and 75.5, the bias’s 95% interval −22.0 to 17.8 (t 2.12 on 16 df), and the limits’ intervals −114.3 to −45.1 and 40.9 to 110.1 (SE √(3s²/n) = 16.3). The paper rounds −2.1 and 38.8 before the limits, so those sit up to .17 from the unrounded values (added 2026-12-21)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Limits at 1.96 SD (the default; Bland & Altman 1999) or 2 SD (Bland & Altman 1986). Not offered: the exact intervals of the limits (Carkeet 2015, tolerance factors), limits for repeated measurements per subject, and limits that change with the magnitude (regression of the differences on the means, Bland & Altman 1999).',
  },
  'model:missing:mean': {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R, chapters 4 to 8: corp_rep_data with its −99 codes replaced by the item means (seminr’s mean_replacement); every printed loading, reliability, path, R², total effect and f² reproduced in seminr, cSEM and the built-in engine (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'Mean replacement as seminr and SmartPLS do it: each item’s mean over the non-missing cases. In multigroup analyses SmartPLS replaces with each group’s means (the MGA card’s SmartPLS convention).',
  },
  'model:missing:casewise': {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 5, Exhibit 5.15: casewise deletion of corp_rep_data leaves 336 cases, and all 13 full-data paths are reproduced (cSEM) (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  'model:pls:quadratic': {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 2, nonlinear effects: the quadratic effect of CUSA on CUSL, two-stage, path weighting, mean replacement, CUSL = 0.467 · CUSA − 0.046 · CUSA² (Exhibit 2.23) (seminr) (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
    alternatives:
      'Two-stage (the default), orthogonalising and product-indicator terms, as for interactions. cSEM squares the construct scores within its own estimation: .4654 and −.0462 on the same model. The book’s bootstrap p (.055) and BCa interval (−.093, .001) come from random resamples and are not checked.',
  },
  'builtin:quadratic': {
    verified: [
      {
        citation:
          'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 2: CUSA → CUSL .467 and CUSA² → CUSL −.046, two-stage, the built-in engine (added 2026-12-21)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  'reliability:kripp': {
    verified: [
      {
        citation:
          'Krippendorff (2011), Computing Krippendorff’s Alpha-Reliability, examples A–D: α = .095 (binary, two observers), .692 (nominal, two observers), and for four observers by twelve units with 7 values missing .743 nominal, .815 ordinal, .849 interval, .797 ratio (added 2026-12-21)',
        test: 'src/examples/krippendorff.webr.test.ts',
      },
    ],
  },
  'reliability:kendallw': {
    verified: [
      {
        citation:
          'Siegel (1956), Tables 9.11 and 9.13 (pp. 230–235): W = .16 for three executives’ rankings of six applicants (s = 25.5); Kendall’s (1948) example with ties, W = .796 uncorrected and .828 corrected (s = 591, ΣT = 9.5) (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Both W and the tie-corrected W are reported (Siegel 9.15 and 9.16), each with Friedman’s χ² = k(N − 1)W. Siegel’s Table 9.12 (13 judges, 20 mothers, W = .577) is not used: two of its judges’ rows are not rankings (E gives 11 twice and no 20, I gives 9 twice and no 20), so re-ranking them changes s.',
  },
  'pcor:kendall': {
    verified: [
      {
        citation:
          'Siegel (1956), pp. 224–228: τxy.z = .63 for four subjects (eq. 9.12, A = 4, B = 0, C = 1, D = 1); Table 9.10’s twelve subjects with τxy = .67, τxz = .39, τyz = .36 (ties corrected) and τxy.z by eq. 9.13 (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Siegel prints τxy.z = .62 for Table 9.10, from the two-decimal τs; the unrounded τb give .614, which the card reports. Siegel (p. 228) notes that the sampling distribution of τxy.z was not known; the card’s z and p are ppcor’s large-sample approximation (Kim 2015), not a test from Siegel.',
  },
  'pwr:t1': {
    verified: [
      {
        citation:
          'G*Power 3.1 manual, ch. 20 (exact noncentral t): d = .625, one-tailed, α .05, power .95 → N 30, actual power .955144; d = .1, two-tailed, α .01, power .90 → N 1492, actual power .900169 (Cohen 1969 tabled 1490) (added 2026-12-21)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:paired': {
    verified: [
      {
        citation:
          'G*Power 3.1 manual, ch. 19 (Cohen 1969, p. 48, matched pairs): dz = .421637 with 50 pairs, power .832114; dz = .2828427, power .500352 (added 2026-12-21)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:q': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2, test 3 (α = .05, power .80): N per group for q = .1, .3, .5 (1573, 177, 66) within 1 (added 2026-12-21, with the test)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
      {
        citation:
          'G*Power 3.1 manual, ch. 27 (Cohen 1988, Example 4.3: r1 = .75, r2 = .88, q = −.4028126): equal groups need 84 each for power .726352 (added 2026-12-21)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:p1': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2, test 4 (the sign test, α = .05, power .80): N for g = .05, .15, .25 (783, 85, 30) within 1, through one proportion’s h (added 2026-12-21)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
    alternatives:
      'Cohen tabled the sign test from the binomial; the card uses the arcsine (h) normal approximation of pwr.p.test, which needs 782, 85 and 29.',
  },
  'pwr:r': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): total N for r = .1, .3, .5 (783, 85, 28) within 1',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:chisq': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): total N for w = .1, .3, .5 with 1–6 df within 1 (two misprinted cells checked against their rows: 1 df large 26 → 32, 5 df small 1293 → 1287)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  'pwr:f2': {
    verified: [
      {
        citation:
          'Cohen (1992), A power primer, Table 2 (α = .05, power .80): total N for f² = .02, .15, .35 with 2–8 predictors, within 5% (Cohen’s λ assumes infinite error df)',
        test: 'src/rengine/cohenPower.webr.test.ts',
      },
    ],
  },
  correlation: {
    verified: [
      {
        citation:
          'Anscombe (1973), all four datasets: r = 0.816 on 11 cases, to 3 significant digits (the precision Anscombe built the data to)',
        test: 'src/rengine/anscombe.webr.test.ts',
      },
    ],
  },
  'correlation:polychoric': {
    verified: [
      {
        citation:
          'Finney & DiStefano (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., p. 458 (Table 11.3’s two self-esteem items, N = 120): the polychoric correlation .649, beside the Pearson .551, to the printed digits',
        test: 'src/rengine/finneyDistefano.webr.test.ts',
      },
    ],
    alternatives:
      'The two-step estimate (thresholds from each item’s margins, then the correlation: lavaan’s lavCor, Olsson 1979), as the chapter; the joint maximum likelihood estimate differs slightly.',
  },
  'correlation:pearson': {
    verified: [
      {
        citation:
          'Anscombe (1973), all four datasets: r = 0.816 on 11 cases, to 3 significant digits (the precision Anscombe built the data to)',
        test: 'src/rengine/anscombe.webr.test.ts',
      },
    ],
    alternatives:
      'Verified independently: r (and the polychoric correlation: correlation:polychoric). The t-test of r, the Fisher-z interval and Spearman/Kendall still against R only.',
  },
  contingency: {
    verified: [
      {
        citation:
          'Agresti, Categorical Data Analysis (2nd ed.), party identification by gender (Agresti’s companion page): X² = 7.0095 on 2 df, p = 0.0301, G² = 7.002594 and the six expected frequencies, to every printed digit',
        test: 'src/rengine/agresti.webr.test.ts',
      },
    ],
    alternatives:
      'Verified: X², G², expected counts. Not offered: cell residuals (Agresti recommends standardized residuals to follow up a significant test). Fisher, Yates, Cramér’s V, odds ratio and McNemar/Bowker still against R only.',
  },
  meta: {
    verified: [
      {
        citation:
          'Raudenbush (2009), Handbook of Research Synthesis, Table 16.2 (19 teacher-expectancy studies): fixed-effect, REML random-effects and mixed-effects models to every printed digit',
        test: 'src/rengine/raudenbush.webr.test.ts',
      },
    ],
    alternatives:
      'Prediction interval, offered as an option: metafor’s μ ± z·√(τ² + SE²) (default), Higgins et al. (2009) and Riley et al. (2011) with t on k − 2 df, or Raudenbush’s μ ± 1.96τ. Mean differences: variance with separate group SDs only; Normand (1999) and Borenstein et al. (2009) also give the pooled-SD (equal variances) version (metafor vtype = "HO"). Proportions: no Freeman–Tukey transform (Miller 1978; Viechtbauer advises against it).',
  },
  'meta:measure:GEN': {
    verified: [
      {
        citation:
          'Raudenbush (2009), Handbook of Research Synthesis, Table 16.2 (19 teacher-expectancy studies): effect sizes given with their variances, every model of the table',
        test: 'src/rengine/raudenbush.webr.test.ts',
      },
    ],
  },
  'meta:method:FE': {
    verified: [
      {
        citation:
          'Raudenbush (2009), Handbook of Research Synthesis, Table 16.2 (19 teacher-expectancy studies): θ = .060, SE .036, z 1.66, CI (−.011, .132), Q(18) = 35.83, p = .007',
        test: 'src/rengine/raudenbush.webr.test.ts',
      },
    ],
  },
  'meta:method:REML': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, τ² = .598, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Raudenbush (2009), Handbook of Research Synthesis, Table 16.2 (19 teacher-expectancy studies): τ² = .019, μ = .084, SE .052, z 1.62',
        test: 'src/rengine/raudenbush.webr.test.ts',
      },
    ],
  },
  'meta:moderators': {
    verified: [
      {
        citation:
          'Raudenbush (2009), Handbook of Research Synthesis, Table 16.2 (19 teacher-expectancy studies): mixed-effects model with prior contact weeks, b0 = .407 (SE .087), b1 = −.157 (SE .036), Q_E(17) = 16.57 (the book’s z −4.90 for b1 is a misprint; −4.39 follows from b1 and its SE)',
        test: 'src/rengine/raudenbush.webr.test.ts',
      },
    ],
  },
  'meta:measure:RD': {
    verified: [
      {
        citation:
          'Normand (1999), Table VII, lidocaine trials: pooled risk difference 2.94 percentage points, 95% CI 0.4 to 5.5 (FE; REML and DL give τ² = 0 and the same)',
        test: 'src/rengine/normand.webr.test.ts',
      },
    ],
  },
  'meta:measure:OR': {
    verified: [
      {
        citation:
          'DerSimonian & Kacker (2007), Tables 3–4, CLASP trials: log odds ratios pooled with three τ² estimators, τ, μ and SE to 4 decimals',
        test: 'src/rengine/dersimonian.webr.test.ts',
      },
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 14, dataset 2 (Tables 14.4–14.6): Saint log OR −0.366, V 0.1851; fixed effect −0.7241 (−1.0257, −0.4226), OR limits 0.3586–0.6553, Q 10.5512; DerSimonian–Laird T² 0.1729, −0.5663, OR limits 0.3554–0.9065, p 0.0177, to 1e-3',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
    alternatives:
      'Pooling: inverse variance only. Not offered: Mantel–Haenszel (Rothman et al. 2008, ch. 15) and Peto’s odds ratio (Yusuf et al. 1985).',
  },
  'meta:method:DL': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, τ² (MM) = .429, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'DerSimonian & Kacker (2007), Tables 3–4, CLASP trials: τ = 0.2323, μ = −0.3240, SE 0.1540',
        test: 'src/rengine/dersimonian.webr.test.ts',
      },
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 14: T² by the method of moments for g, log odds ratios and Fisher’s z (0.0373, 0.1729, 0.0819) and the random-effects summaries of all three worked examples',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
  },
  'meta:method:HE': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, τ² (VC) = .841, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'DerSimonian & Kacker (2007), Tables 3–4, CLASP trials (Cochran’s estimator): τ = 0.4410, μ = −0.4035, SE 0.2327',
        test: 'src/rengine/dersimonian.webr.test.ts',
      },
    ],
  },
  'meta:method:PM': {
    verified: [
      {
        citation:
          'DerSimonian & Kacker (2007), Tables 3–4, CLASP trials: τ = 0.3681, μ = −0.3811, SE 0.2060',
        test: 'src/rengine/dersimonian.webr.test.ts',
      },
    ],
  },
  'meta:method:ML': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, τ² = .562, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Viechtbauer (2005), pp. 271–272: τ² = 0.197 (creativity) and 0.013 (self-concept), 3 decimals',
        test: 'src/rengine/viechtbauer2005.webr.test.ts',
      },
    ],
  },
  'meta:method:HS': {
    verified: [
      {
        citation:
          'Viechtbauer (2005), pp. 271–272: Hunter–Schmidt τ² = 0.228 (creativity) and 0.010 (self-concept), 3 decimals',
        test: 'src/rengine/viechtbauer2005.webr.test.ts',
      },
    ],
  },
  'meta:method:SJ': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2005), JRSS C 54, Table 1: Efron’s (1996) ulcer trials 1–39, τ² = 1.328, pooled log odds ratio −1.017 (SE 0.231)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, τ² (MV) = .818, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
  },
  'meta:sjstart:HE': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, Sidik–Jonkman τ² from Hedges’ start (MVvc) = .747, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'metafor’s crude start, var(y)·(k − 1)/k (default; their MV), or Hedges’ estimate (their MVvc).',
  },
  'meta:method:EB': {
    verified: [
      {
        citation:
          'Sidik & Jonkman (2007), Statistics in Medicine 26, Table I: Memon et al.’s (2003) 29 hernia trials, τ² = .703, the pooled log odds ratio, its SE and 95% limits (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
      {
        citation:
          'Berkey et al. (1995), p. 408, BCG trials with smoothed variances: τ² = 0.268, μ = −0.5429, SE 0.1842; with latitude: τ² = 0.157, b0 = −0.6303 (0.1591), b1 = −0.0268 (0.0110)',
        test: 'src/rengine/berkey.webr.test.ts',
      },
    ],
  },
  'meta:measure:RR': {
    verified: [
      {
        citation:
          'Viechtbauer (2007), Table 2, St John’s wort trials as log risk ratios from the 2×2 counts: DL meta-regression coefficients and SEs, residual τ² = 0.0475, Q_E(13) = 27.99, Q_M(3) = 10.13, to 3 decimals',
        test: 'src/rengine/viechtbauer2007.webr.test.ts',
      },
    ],
  },
  'meta:measure:MD': {
    verified: [
      {
        citation:
          'Borenstein et al. (2009), ch. 4: D = X̄1 − X̄2 and V_D = S1²/n1 + S2²/n2, computed by the textbook formulas for three studies, to 1e-10',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
    alternatives:
      'Not offered: V_D with the pooled SD (equal variances), which Borenstein et al. (2009) and Normand (1999) also give (metafor vtype = "HO").',
  },
  'hypmeans:bain': {
    verified: [
      {
        citation:
          'Hoijtink, Mulder, van Lissa & Gu (2019), A tutorial on testing hypotheses using the Bayes factor, Psychological Methods 24(5), Tables 2–6, the Monin data (rebuilt from Table 1): H0 BF0u .001 and PMPb .001; Table 3 fit, complexity, BF, PMPa and PMPb of all four equality hypotheses, H1 (μ1 = μ2) BF 3.216, PMPb .754, Hu .235; Table 4 (two outliers) BF0u .921; Table 5 H2 BF.c .00147, H3 6.433, BF32 4378.36, PMPb H3 .769 (H1’s pure inequalities sampled: within bain’s seed-to-seed spread); Table 6 the fraction does not change H1, to the printed digits',
        test: 'src/rengine/hypotheses.webr.test.ts',
      },
    ],
    alternatives:
      'The fraction of the data for the prior: 1 (default, minimal training sample), 2 or 3 as the tutorial’s sensitivity check (Table 6); for hypotheses with equalities the Bayes factors depend on it. Each hypothesis is compared with the unconstrained hypothesis and its complement; bain’s pure-inequality parts are proportions of draws (seeded).',
  },
  'meta:measure:SMD': {
    verified: [
      {
        citation:
          'Borenstein et al. (2009), ch. 4: Hedges’ g = J·d with the pooled within-group SD and J = 1 − 3/(4df − 1), three studies, to 1e-5 (the app uses the exact J)',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 14, dataset 1 (Tables 14.1–14.3): Carroll g 0.0945, V 0.0329; fixed effect 0.4143 (0.2889, 0.5397), Z 6.4739, Q 12.0033; DerSimonian–Laird T² 0.0373, 0.3582 (0.1520, 0.5645), Z 3.4038, all to the book’s 4-decimal working (1e-3), with the book’s variance of g',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
    alternatives:
      'The variance of g, offered as an option: Hedges’ large-sample form 1/n1 + 1/n2 + g²/(2(n1 + n2)) (default, metafor) or Borenstein et al.’s J²·V_d (eq. 4.24, metafor vtype = "LS2"). Not offered: RevMan’s version and Hedges’ (1983) unbiased variance (vtype "LS3", "UB").',
  },
  'anova:gameshowell': {
    verified: [
      {
        citation:
          'Games & Howell (1976), Journal of Educational Statistics 1, Tables IV–V: four groups with unequal n and one zero variance (data reproducing Table IV exactly), the six pairs’ differences and v statistics to every printed digit, Welch df 6.937, simultaneous 95% intervals to 0.01 (the paper uses integer df and tabled q); the one interval containing zero',
        test: 'src/rengine/emm.webr.test.ts',
      },
    ],
    alternatives:
      'The app uses exact Welch df and the exact studentized-range quantile; the paper rounds df to an integer and reads q from a table.',
  },
  'meta:pi:simple': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 17, p. 121 and Figure 17.1: the interval from the parameters, M ± 1.96T, −0.02 to 0.74 for the worked example of Hedges’ g (M 0.358, T² 0.037), to the printed 2 decimals (added 2026-12-23)',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
  },
  'meta:pi:riley': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 18 (pp. 130, 134, 137): the 95% prediction intervals of the three worked examples with t(4) = 2.7764, Hedges’ g (−0.2525, 0.9690), log odds ratio (−1.8977, 0.7651), Fisher’s z (−0.3396, 1.4051) and r (−0.3271, 0.8865), to 1e-3',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
    alternatives:
      'metafor’s default uses the normal quantile; Raudenbush’s range μ ± 1.96τ leaves out the uncertainty of μ. All three are offered.',
  },
  'roc:source:logistic': {
    verified: [
      {
        citation:
          'Hosmer, Lemeshow & Sturdivant (2013), Applied Logistic Regression (3rd ed.), the GLOW Study (n = 500): the logistic regression of Table 4.16 (six predictors and the interactions age × prior fracture and mother’s fracture × arm assistance), its coefficients and standard errors as printed, and the area under its ROC curve, 0.7286 (section 5.2.4)',
        test: 'src/rengine/hosmerLemeshow2013.webr.test.ts',
      },
    ],
    alternatives:
      'The fitted probabilities of the same data are optimistic about discrimination in new cases; Hosmer et al. (section 5.2.4) and the cross-validated or bootstrap-corrected AUC address that.',
  },
  'dynamicfit:equivTest': {
    verified: [
      {
        citation:
          'Marcoulides & Yuan (2017), Structural Equation Modeling 24, the illustrative example (Table 1’s covariance matrix, N = 600): one-factor T-size RMSEA .062 and CFI .900 (printed .06215945, .8995516), two-factor .030 and .975 (.02979863, .9749579), and both models’ adjusted RMSEA and CFI cutoffs, to the 3 decimals the card reports',
        test: 'src/rengine/marcoulidesYuan2017.webr.test.ts',
      },
    ],
    alternatives:
      'The T-size indices answer how large the misfit could be (95% confidence); conventional RMSEA and CFI with fixed cutoffs, and the dynamic fit cutoffs of the other functions, answer different questions.',
  },
  'guidedinvariance:delta': {
    verified: [
      {
        citation:
          'Svetina, Rutkowski & Rutkowski (2020), Structural Equation Modeling 27(1), Table 3 and the authors’ Mplus 7.2 outputs: TIMSS 2011 bullying items in three countries (N 12,785), WLSMV, delta, Wu & Estabrook identification; baseline, equal thresholds and equal thresholds and loadings: scaled χ² 50.956, 107.868, 186.588 (df 6, 14, 20) to 0.06, RMSEA, CFI and TLI to their 3 decimals, DIFFTEST 61.030 (8) and 73.724 (6) to 0.06 (added 2026-12-25)',
        test: 'src/rengine/svetina2020.webr.test.ts',
      },
    ],
    alternatives:
      'The paper’s lavaan column (χ² 111.98 and 210.64) came from an older lavaan/semTools: today’s give Mplus’s values (107.84 and 186.54). Mplus and lavaan adjust the WLSMV statistic slightly differently (0.05 here). The theta parameterization has no printed source yet.',
  },
  'reliability:scale:bayes': {
    verified: [
      {
        citation:
          'Pfadt, van den Bergh, Sijtsma, Moshagen & Wagenmakers (2022), Multivariate Behavioral Research 57(4), Appendix D: strel(cavalini) with set.seed(1234); posterior means of α .7774, λ2 .7843, glb .8473 and ω .7803 to 5e-4, their 95% credible limits to 1e-3 (ω 2e-3: Bayesrel 0.8’s factor-model sampler differs from the paper’s 0.7), with the exact glb of each posterior draw (added 2026-12-25)',
        test: 'src/rengine/pfadt2022.webr.test.ts',
      },
    ],
    alternatives:
      'Bayesrel 0.8 computes the glb of each draw with psych::glb.fa, which overestimates it (posterior mean about .865 against the paper’s .847 here); the card’s “psych’s estimate” choice reproduces that, “Exact” the paper.',
  },
  'meta:measure:PR': {
    verified: [
      {
        citation:
          'Zhou, Brizendine & Pritz (1999), Statistics in Medicine 18, 557–566, Table IV: the weighted average of the success rates of hyperdynamic therapy in 14 studies (dat.pritz1997), .754 (SD .0224), normal CI lower limit .710; the card gives .7546 (.0224) [.7106, .7986], equal to the closed form sum(n p) / sum(n), sqrt(sum(n² v)) / sum(n) of metadat’s help page to 1e-8',
        test: 'src/rengine/zhou1999.webr.test.ts',
      },
    ],
    alternatives:
      'The paper truncates the estimate (.7546 printed .754) and prints the upper limit as .800 (.754 + 1.96 × .0224 = .798). Its GEE and CIHM estimates (.774, .775) are other models the card does not fit. With inverse-variance weights the study with 12 of 12 has a sampling variance of 0: the equal-effects model then stops with a message, and random-effects models fit without Q, I² or their intervals.',
  },
  'meta:weights:n': {
    verified: [
      {
        citation:
          'Zhou, Brizendine & Pritz (1999), Statistics in Medicine 18, 557–566, Table IV: the weighted average of the success rates of hyperdynamic therapy in 14 studies (dat.pritz1997), .754 (SD .0224), normal CI lower limit .710; the card gives .7546 (.0224) [.7106, .7986], equal to the closed form sum(n p) / sum(n), sqrt(sum(n² v)) / sum(n) of metadat’s help page to 1e-8',
        test: 'src/rengine/zhou1999.webr.test.ts',
      },
    ],
  },
  'meta:zerocells:none': {
    verified: [
      {
        citation:
          'Zhou, Brizendine & Pritz (1999), Statistics in Medicine 18, 557–566, Table IV: the weighted average of the success rates of hyperdynamic therapy in 14 studies (dat.pritz1997), .754 (SD .0224), normal CI lower limit .710; the card gives .7546 (.0224) [.7106, .7986], equal to the closed form sum(n p) / sum(n), sqrt(sum(n² v)) / sum(n) of metadat’s help page to 1e-8; with metafor’s ½ correction instead the average is .7518 (.0226)',
        test: 'src/rengine/zhou1999.webr.test.ts',
      },
    ],
  },
  'meta:measure:PLO': {
    verified: [
      {
        citation:
          'Stijnen, Hamza & Özdemir (2010), Statistics in Medicine 29, Table II: the normal-normal random-effects model (REML) of the logit infection proportions in each arm of Niel-Weise et al.’s (2007) 18 catheter trials; standard arm −3.302 (SE .238), τ² .663, Q(17) 72.166, proportion .036 [.023, .055], prediction interval [.007, .163]; anti-infective arm −4.260 (.259), τ² .393, proportion .014 [.008, .023], all to the 3 decimals of the metafor project’s reproduction',
        test: 'src/rengine/stijnen2010.webr.test.ts',
      },
    ],
    alternatives:
      'Stijnen et al. prefer the exact binomial-normal likelihood for sparse data (metafor’s rma.glmm), which gives smaller proportions here (.029 and .008); the card fits the normal-normal model of the logits, with zero counts corrected by 0.5 (escalc’s default).',
  },
  'builtin:jn': {
    verified: [
      {
        citation:
          'Hayes (2022), Introduction to Mediation, Moderation, and Conditional Process Analysis (3rd ed.), Figure 7.6: PROCESS model 1 on the disaster data (N = 211), frame × skeptic .2012 (SE .0553), Johnson–Neyman boundaries 1.1713 and 3.9339, conditional effects −.2422 (.1495), .0008 (.1166) and .4837 (.1505) at skeptic 1.592, 2.8 and 5.2; the built-in engine’s ML standard errors times sqrt(n / (n − 4)) and t(207) in place of z, PROCESS’s regression conventions, give them all to 4 decimals',
        test: 'src/engine/hayesJohnsonNeyman.test.ts',
      },
    ],
    alternatives:
      'The built-in engine uses the SEM conventions (ML standard errors, the normal critical value), which put the boundaries slightly further apart than PROCESS’s regression ones (OLS standard errors, t on n − k df); for observed variables the regression-based conditional process card gives Hayes’s.',
  },
  'builtin:nonnormal': {
    verified: [
      {
        citation:
          'Fleishman (1978), Psychometrika 43, Table 1: the power method weights b, c, d of all 106 rows that satisfy Fleishman’s own moment equations, to 1e-8 (the row skewness 1.75, kurtosis 3.75, whose printed weights give kurtosis 3.7499995, to 1e-6)',
        test: 'src/engine/fleishmanValeMaurelli.test.ts',
      },
      {
        citation:
          'Vale & Maurelli (1983), Psychometrika 48, the numerical example: the three word-analogy tests’ power constants (Table 2, e.g. easy a .1148, b 1.0899, c −.1148, d −.0357) and intermediate correlations .8279, .6802, .7212 (Table 3), to 4 decimals',
        test: 'src/engine/fleishmanValeMaurelli.test.ts',
      },
    ],
    alternatives:
      'Vale & Maurelli’s method controls skewness, kurtosis and correlations, not the whole distribution: other generators with the same moments (e.g. Headrick’s fifth-order polynomials, or copulas) give different shapes.',
  },
  'glmm:binomial': {
    verified: [
      {
        citation:
          'SAS/STAT 14.1 User’s Guide, PROC NLMIXED, “Logistic-Normal Model with Binomial Data” (Beitler & Landis 1985: cures out of patients in 8 clinics, treatment fixed, clinic random): with lme4’s glmer and 5 adaptive Gauss-Hermite points, NLMIXED’s choice, −log-likelihood 37.0222466, β0 −1.1974 (SE .5561), β1 0.7385 (.3004), σ²u 1.9591, as printed',
        test: 'src/rengine/sasNlmixed.webr.test.ts',
      },
    ],
    alternatives:
      'Adaptive Gauss-Hermite quadrature (GLMMadaptive, any number of points), lme4’s glmer with the Laplace approximation or with adaptive quadrature for one random intercept (nAGQ), or glmmTMB’s Laplace approximation. NLMIXED’s 5 points stop 0.003 short of the maximum (−log-likelihood 37.0191 with 21 or more points, which GLMMadaptive and glmer agree on).',
  },
  'regression:ordinal:cloglog': {
    verified: [
      {
        citation:
          'Christensen (2019), the ordinal package’s article “Cumulative link models for ordinal regression with the R package ordinal”, section 4.4: the soup data’s sureness (1–6, n = 1,847) on the product with a complementary log-log link, 10 parameters, log-likelihood −2677.4 and AIC 5374.8, fitted there by ordinal::clm and here by MASS::polr (an independent implementation)',
        test: 'src/rengine/christensenClm.webr.test.ts',
      },
    ],
    alternatives:
      'Logistic, probit or complementary log-log cumulative links (MASS::polr). Not offered: the log-log and Cauchy links, scale effects and nominal effects (ordinal::clm).',
  },
  'lmm:emmeans': {
    verified: [
      {
        citation:
          'Lenth (2016), Journal of Statistical Software 69(1), section 5, on nlme’s Oats (a split plot): log(yield) ~ Variety × factor(nitro) with random intercepts for blocks and plots, the polynomial contrasts of the nitrogen levels’ marginal means, linear 1.50565129 (SE 0.1440469), quadratic −0.14510997 (0.0644197), cubic 0.00273198, Kenward–Roger df 45, to the printed digits',
        test: 'src/rengine/lenth2016.webr.test.ts',
      },
    ],
    alternatives:
      'Kenward–Roger (pbkrtest), Satterthwaite or asymptotic df; post hoc comparisons with Tukey, Bonferroni, Holm, Scheffé or no adjustment; deviation, simple, Helmert, polynomial or custom contrasts; simple effects. Categorical predictors go with interaction terms and further cluster levels (lme4), not with several outcomes, uncorrelated slopes, robust standard errors or Wald tests of the variances (nlme or the sandwich fit).',
  },
  'did:twfe': {
    verified: [
      {
        citation:
          'Card & Krueger (1994), American Economic Review 84(4), 772–793, Table 3 row 4, on the authors’ public data (public.dat; 384 stores with FTE employment in both waves): the difference in differences 2.75 (standard error 1.34) as the two-way fixed effects coefficient with its standard error clustered by store',
        test: 'src/rengine/cardKrueger1994.webr.test.ts',
      },
    ],
    alternatives:
      'The clustered standard error (1.338) equals the paper’s two-sample one to the printed 2 decimals; the ordinary (i.i.d.) one would be 1.15. Sheet number 407 is used by two stores in the public file: as the unit it would give them one shared effect (2.76).',
  },
  'did:staggered': {
    verified: [
      {
        citation:
          'Callaway & Sant’Anna (2021), Journal of Econometrics 225, 200–230, Table 3(a), on the authors’ county panel (2,284 counties, 2001–2007; replication repository, MIT): with never-treated controls and unconditional parallel trends, the simple ATT −0.052; by group −0.091, −0.047, −0.028 (overall −0.039); the event study −0.027, −0.071, −0.125, −0.136 (overall −0.090); by calendar year −0.034, −0.071, −0.055, −0.050 (overall −0.052); balanced on e ≤ 1 −0.027, −0.071 (overall −0.049); and two-way fixed effects −0.037 (0.006), all to the printed 3 decimals. The estimator, base period and not-yet-treated controls against att_gt and aggte called directly',
        test: 'src/rengine/callawaySantAnna2021.webr.test.ts',
      },
    ],
    alternatives:
      'did’s estimators of each ATT(g, t) with covariates (doubly robust, the paper’s; inverse probability weighting; outcome regression), varying or universal base period, never- or not-yet-treated controls, and the aggregations simple, by group, event study, calendar time and balanced event study, with the two-way fixed effects coefficient for comparison. Not reproduced: Table 3(b), conditional on region and the other covariates: did 2.5.1 with DRDID 1.4.0 refuses the propensity score of the 2004 group (all its counties are in one region: “the propensity score design matrix is singular”), while did 2.1.2 with DRDID 1.0.7 gives the printed simple, group, event-study and balanced values (calendar 2006–2007 and its overall differ). The bootstrap standard errors depend on the draws. Not offered: anticipation periods, the paper’s TWFE with covariates.',
  },
  alignment: {
    verified: [
      {
        citation:
          'Asparouhov & Muthén (2014), Structural Equation Modeling 21, 495–508, on the authors’ data for 26 ESS countries (tradition–conformity, N = 49,894; Mplus web note 18): against their Mplus output, ALIGNMENT = FIXED(22) and FREE, all 26 aligned factor means and variances to the printed 3 decimals, the best loss (1115.733 and 1115.502) and the 8 item contributions',
        test: 'src/rengine/asparouhovMuthen2014.webr.test.ts',
      },
    ],
    alternatives:
      'Asparouhov & Muthén’s alignment as Mplus computes it (FIXED with a chosen reference group, or FREE) or sirt’s invariance.alignment (its own loss: power and scale; the scale set by the first group’s SD for up to 6 groups, the product of the SDs otherwise, as sirt documents it). Not offered: Mplus’s final MODEL RESULTS, which refit the model with the approximately invariant parameters held equal (standard errors, and means that can differ in the second decimal), and Mplus’s significance-based list of invariant groups per parameter; the card uses sirt’s tolerances for that list.',
  },
  riclpm: {
    verified: [
      {
        citation:
          'Mulder & Hamaker (2021), Structural Equation Modeling 28, 638–648, on the paper’s simulated data: the basic RI-CLPM χ²(21) = 25.81, the twelve standardised lagged effects and the random intercepts’ correlation .59; equal over time χ²(33) = 90.97, Δχ²(12) = 65.16; Extension 1, a time-invariant predictor’s effects equal over waves Δχ²(8) = 8.91, p = .350, on the random intercepts .27 and .24; Extension 2, two groups χ²(42) = 45.64, lagged effects equal across them χ²(58) = 54.80, Δχ²(16) = 9.162, p = .907; Extension 3, three indicators per wave, weak invariance Δχ²(16) = 10.12, p = .861, strong Δχ²(16) = 21.64, p = .155, random intercepts at the latent level Δχ²(18) = 17.23, p = .508. The time-invariant outcome (not printed) against the tutorial’s lavaan code',
        test: 'src/rengine/mulderHamaker2021.webr.test.ts',
      },
    ],
    alternatives:
      'A time-invariant predictor on each wave’s scores (free or equal over waves) or on the random intercepts; an outcome predicted from the random intercepts or from the within-person parts (Mulder & Hamaker 2021, Extension 1). All are offered.',
  },
  cbsam: {
    verified: [
      {
        citation:
          'Rosseel & Loh (2024), Psychological Methods 29, 561–588, Appendix C (the five-factor model with the observed covariate Age, data simulated to the population exactly): the five regressions and their standard errors by full SEM, local SAM and global SAM to the printed three decimals; global SAM’s SE of M ~ X2 is 0.176 in lavaan 0.7-3 where lavaan 0.6-9 printed 0.177',
        test: 'src/rengine/rosseelLoh2024.webr.test.ts',
      },
    ],
  },
  bttest: {
    verified: [
      {
        citation:
          'Wagenmakers, Love, Marsman, Jamil, Ly et al. (2018), Psychonomic Bulletin & Review 25, 58–76, example 2 (kitchen rolls, N = 54 + 48): BF01 3.710 with r = √2/2; one-sided BF0+ 7.73, 10.75 and 15.04 at r = √2/2, 1 and √2',
        test: 'src/rengine/wagenmakers2018.webr.test.ts',
      },
    ],
  },
  'bttest:independent': {
    verified: [
      {
        citation:
          'Wagenmakers, Love, Marsman, Jamil, Ly et al. (2018), Psychonomic Bulletin & Review 25, 58–76, example 2 (kitchen rolls): BF01 3.710 (r = √2/2), and the one-sided robustness values BF0+ 7.73, 10.75, 15.04, to the printed digits',
        test: 'src/rengine/wagenmakers2018.webr.test.ts',
      },
    ],
  },
  banova: {
    verified: [
      {
        citation:
          'Wagenmakers, Love, Marsman, Jamil, Ly et al. (2018), Psychonomic Bulletin & Review 25, 58–76, examples 3 and 4: pain thresholds by hair colour, BF10 11.969, P(M|data) 0.923; singers 2 × 4, Gender 3.807e+37 exactly, Gender + Pitch 8.192e+39, with the interaction 8.864e+38 and the interaction against the main effects 0.108 within Monte Carlo error (log within 0.1)',
        test: 'src/rengine/wagenmakers2018.webr.test.ts',
      },
    ],
  },
  brmanova: {
    verified: [
      {
        citation:
          'Wagenmakers, Love, Marsman, Jamil, Ly et al. (2018), Psychonomic Bulletin & Review 25, 58–76, example 5 (arthropods, 2 × 2 within, 88 complete participants; the authors’ .jasp result table): Disgust 20.458, Fright 6.408e+7, Disgust + Fright 3.240e+9, with the interaction 1.245e+9, against subjects only, within Monte Carlo error (log within 0.1)',
        test: 'src/rengine/wagenmakers2018.webr.test.ts',
      },
    ],
  },
  bcorrelation: {
    verified: [
      {
        citation:
          'Wagenmakers, Love, Marsman, Jamil, Ly et al. (2018), Psychonomic Bulletin & Review 25, 58–76, example 1 (presidents, n = 46): r 0.393, BF10 6.332 with the stretched beta prior of width 1; the posterior of ρ against its exact integral (median 0.3751 [0.1034, 0.5946]); JASP 2017 printed an approximation, 0.373 [0.110, 0.601]',
        test: 'src/rengine/wagenmakers2018.webr.test.ts',
      },
    ],
  },
  'bttest:one': {
    verified: [
      {
        citation:
          'Rouder, Speckman, Sun, Morey & Iverson (2009), Psychonomic Bulletin & Review 16, pp. 232–233: JZS Bayes factors (r = 1) of published t tests, B01 = 1.02 (t(79) = 2.24), 1.56 (t(79) = 2.03), 0.59 with r = 0.1, and 0.63 (t(47) = 2.39), to the printed two decimals, from data built to give each t',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
    alternatives:
      'The prior scale r is a setting (JASP’s default √2/2; Rouder et al.’s 1). The prior on δ is a setting: Cauchy (JZS; JASP, BayesFactor) or normal (Rouder et al.’s scaled-information prior, which BayesFactor does not provide; computed from its closed form).',
  },
  'reliability:gwet': {
    verified: [
      {
        citation:
          'Gwet (2008), British Journal of Mathematical and Statistical Psychology 61, p. 44: Table 3 (two raters, 125 participants), AC1 94.08 (SE 2.30), to the printed two decimals (%), with the variance’s n (eqs. 43–46); irrCAC’s n − 1 (eq. 39) gives SE 2.31',
        test: 'src/rengine/agreement.webr.test.ts',
      },
    ],
    alternatives:
      'The variance’s divisor is a setting: n − 1 (Gwet’s general eq. 39, as irrCAC) or n (his two-rater eqs. 43–46, which his worked example uses).',
  },
  'reliability:gwet:conger': {
    verified: [
      {
        citation:
          'Gwet (2008), British Journal of Mathematical and Statistical Psychology 61, p. 44: Table 3 (two raters, 125 participants), Cohen’s κ −2.34 (SE 1.23), to the printed two decimals (%), with the variance’s n (eqs. 43–46)',
        test: 'src/rengine/agreement.webr.test.ts',
      },
    ],
  },
  'reliability:gwet:fleiss': {
    verified: [
      {
        citation:
          'Gwet (2008), British Journal of Mathematical and Statistical Psychology 61, p. 44: Table 3 (two raters, 125 participants), Scott’s π −2.88 (SE 1.09), to the printed two decimals (%), with the variance’s n (eqs. 43–46)',
        test: 'src/rengine/agreement.webr.test.ts',
      },
    ],
  },
  'reliability:gwet:bp': {
    verified: [
      {
        citation:
          'Gwet (2008), British Journal of Mathematical and Statistical Psychology 61, p. 44: Table 3 (two raters, 125 participants), the G-index 88.80 (SE 4.11), to the printed two decimals (%), with the variance’s n (eqs. 43–46)',
        test: 'src/rengine/agreement.webr.test.ts',
      },
    ],
  },
  'reliability:gwet:variance:n': {
    verified: [
      {
        citation:
          'Gwet (2008), British Journal of Mathematical and Statistical Psychology 61, p. 44: Table 3 (two raters, 125 participants), all four standard errors, to the printed two decimals (%), with the variance’s n (eqs. 43–46)',
        test: 'src/rengine/agreement.webr.test.ts',
      },
    ],
  },
  dominance: {
    verified: [
      {
        citation:
          'Azen & Budescu (2003), Psychological Methods 8, Tables 1–3: the hypothetical four-predictor example; the full R² .584, every general and conditional dominance value and β to the printed three decimals, and complete dominance as the text states (X1 over X2, X3, X4; the other pairs undetermined), from data with Table 1’s correlation matrix. β4 is 0.1295: the table prints 0.130',
        test: 'src/rengine/dominance.webr.test.ts',
      },
    ],
  },
  'ttest:permutation': {
    verified: [
      {
        citation:
          'Siegel (1956), Nonparametric Statistics for the Behavioral Sciences, ch. 5: the randomization test for matched pairs, differences +19, +27, −1, +6, +7, +13, −4, +3, two-sided p = 12/256 = .047; ch. 6: the randomization test for two independent samples on Pitman’s (1937) data, one-sided p = 3/126 = .024; the z statistics as coin’s exact tests',
        test: 'src/rengine/siegelPermutation.webr.test.ts',
      },
    ],
    alternatives:
      'The p-value by Monte Carlo resamples (coin, the default) or exactly, over every arrangement (Fisher; Pitman; Siegel), for small samples. Both follow the card’s alternative; the trimmed-means tests stay two-sided.',
  },
  bbinomial: {
    verified: [
      {
        citation:
          'Lee & Wagenmakers (2013), Bayesian Cognitive Modeling, section 7.2: 9 of 10 questions correct, guessing (θ = 0.5) against a uniform Beta(1, 1) prior, BF = 0.107 (the closed form 110/1024)',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
    alternatives:
      'The prior under H1 is a setting: a beta prior on θ (JASP; Lee & Wagenmakers use the uniform Beta(1, 1)) or BayesFactor’s logistic prior on the log odds.',
  },
  bcontingency: {
    verified: [
      {
        citation:
          'Gûnel & Dickey (1974), Biometrika 61, Table 2: Bayes factors against no association in the Fisher–Lange twins data for the Poisson, joint multinomial, independent multinomial (rows or columns fixed) and hypergeometric models, prior concentration a = 1 and 2, to the printed digits (which truncate: 506.874 is printed 506); the hypergeometric Bayes factor is sampled, within 2%',
        test: 'src/rengine/bayes.webr.test.ts',
      },
      {
        citation:
          'Lee & Wagenmakers (2013), Bayesian Cognitive Modeling, section 9.1 and exercise 9.1.3: pledgers’ and non-pledgers’ condom use (424 of 777, 5416 of 9072), independent uniform priors on the two rates against one common rate, BF10 = 2.22 from the book’s closed form (“approximately 2”): the independent multinomial model with rows fixed, a = 1',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
    alternatives:
      'The sampling model is a setting: its Bayes factor depends on which margins the design fixed (Gûnel & Dickey). The paper also tabulates a = 0.8, which BayesFactor does not allow (a ≥ 1).',
  },
  bregression: {
    verified: [
      {
        citation:
          'Rouder & Morey (2012), Multivariate Behavioral Research 47, Table 1: Bayes factors (r = 1) of the 15 regression models of hominid cranial capacity (N = 175); 14 reproduce to the printed three digits, from data built with the printed R² (the paper’s data are not published). The fifteenth (parasite load alone) prints 1.28e8, but its printed R² .2221, which fits the other fourteen, gives 1.45e8',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
    alternatives:
      'The prior scale r on the slopes is a setting (BayesFactor’s default √2/4, “medium”; Rouder & Morey’s applet uses 1).',
  },
  'bcorrelation:prior:jzs': {
    verified: [
      {
        citation:
          'Wetzels & Wagenmakers (2012), Psychonomic Bulletin & Review 19, pp. 1061–1062: meditation (r = −.36, n = 54, BF10 3.86) and Facebook (r = .48, n = 40, BF10 17.87); each printed Bayes factor lies between those at the ends of the rounding interval of the printed r (they come from the unrounded r: .3617 and .4844)',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
    alternatives:
      'The prior on ρ is a setting: BayesFactor’s stretched beta (JASP; with a posterior of ρ) or the JZS prior on the standardised slope (Wetzels & Wagenmakers; a Bayes factor only). They give different Bayes factors for the same data.',
  },
  'bcorrelation:partial': {
    verified: [
      {
        citation:
          'Wetzels & Wagenmakers (2012), Psychonomic Bulletin & Review 19, p. 1062: rapid resumption, partial correlation −.01 controlling for age, BF10 0.13, from the printed R² (.6084 and .6084408, n = 40)',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
    alternatives:
      'With controls, the JZS Bayes factor depends on which variable is regressed (the later of each pair, as in the paper’s example).',
  },
  'bttest:prior:normal': {
    verified: [
      {
        citation:
          'Rouder, Speckman, Sun, Morey & Iverson (2009), Psychonomic Bulletin & Review 16, p. 233: the unit-information Bayes factor of t(79) = 2.03 is B01 = 1.21, to the printed two decimals',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
  },
  'bttest:paired': {
    verified: [
      {
        citation:
          'Rouder, Speckman, Sun, Morey & Iverson (2009), Psychonomic Bulletin & Review 16, pp. 232–233: the paired test is their one-sample test of the differences; t(79) = 2.24 gives B01 = 1.02, to two decimals',
        test: 'src/rengine/bayes.webr.test.ts',
      },
    ],
  },
  'meta:smdvariance:LS2': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 14, dataset 1: the per-study variances (Carroll 0.0329) and every fixed- and random-effects summary of Tables 14.2–14.3 to 1e-3; the default variance differs (0.0334)',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
    alternatives: 'The app’s default is Hedges’ large-sample variance (metafor’s default).',
  },
  'meta:categorical': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 21, the tutoring studies (Tables 21.2–21.4, 21.9–21.11): fixed effect, subgroup means 0.3241 and 0.6111, Z for B − A 3.6691, Q between 13.4626, Q within 12.9745 (df 8); τ² pooled over the subgroups (DerSimonian–Laird) 0.0097, means 0.3247 and 0.6083, Z* 2.7986, Q* between 7.8324, R² 67%, to 1e-4',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
    alternatives:
      'τ² pooled over the subgroups (the meta-regression, metafor’s default and Borenstein et al.’s recommendation with few studies per subgroup) or a separate τ² in each subgroup (Borenstein et al. 2021, ch. 21): both offered.',
  },
  'meta:subgroupTau2:separate': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 21, Tables 21.5–21.7: τ² 0.0164 and 0.0022, subgroup means 0.3245 (SE 0.0799) and 0.6100 (0.0611), Z* for B − A 2.8381 (p 0.0045), Q* between 8.0547, combined 0.5047 (SE 0.0485), each study weighted with its subgroup’s τ², to 1e-4',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
  },
  'meta:measure:GEN:sei': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 21: the tutoring studies entered as Hedges’ g with the standard error √V (Figure 21.1), reproducing the book’s fixed-effect and random-effects subgroup results to 1e-4',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
  },
  'meta:measure:ZCOR': {
    verified: [
      {
        citation:
          'Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis, 2nd ed., ch. 14, dataset 3 (Tables 14.7–14.9): Fonda z 0.5493, V 0.0270; fixed effect z 0.3750 (0.2980, 0.4521), r 0.3584 (0.2895, 0.4236), Q 36.1437; DerSimonian–Laird T² 0.0819, r 0.4875 (0.2714, 0.6568), Z 4.10, to 1e-3',
        test: 'src/rengine/borenstein.webr.test.ts',
      },
    ],
  },
  'model:cbsem:pooledWithin': {
    verified: [
      {
        citation:
          'Stapleton (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., ch. 13, Table 13.3 and p. 534: the pooled within-school matrix (N = 1,410, G = 100) fitted with N − G = 1,310: χ² 1.562 on 2 df, TV → ability −2.568 (SE .180), standardised −.476, in lavaan and the built-in engine',
        test: 'src/examples/stapleton.webr.test.ts',
      },
    ],
    alternatives:
      'Pooled within groups with N − G (Muthén 1994; Stapleton 2013), the textbook convention, chosen 2026-12-19. Not offered: the total (between + within) matrix, and N with the divisor N − 1 (exact for fixed group means); the multiple-group model fits each group’s own matrix instead.',
  },
  'model:cbsem:estimator:MLM': {
    verified: [
      {
        citation:
          'Brown (2015), Table 9.6, EQS 6.2 robust ML on NONML.DAT (N = 870), with the Wishart (N − 1) convention: ML χ² 25.883, Satorra–Bentler χ² 10.1364 (5 significant digits), loadings with ML and robust SEs to every printed digit',
        test: 'src/examples/brownRobust.webr.test.ts',
      },
      {
        citation:
          'Brown (2015), Table 9.7, Mplus 7.11: ML χ² 25.913 and 87.578 with N; with “Scaled χ² as Mplus” the Satorra–Bentler χ² 10.356 and 34.406, in lavaan and the built-in engine',
        test: 'src/examples/brownRobust.webr.test.ts',
      },
      {
        citation:
          'Byrne (2012), Figure 4.3, Mplus MLM on the MBI data (N = 372): Satorra–Bentler χ² 588.869 on 206 df, scaling correction factor 1.181, CFI .858, TLI .841, RMSEA .071, every printed digit, in lavaan and the built-in engine',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'Both textbook conventions of the Satorra–Bentler scaling are offered: at the model-implied moments (lavaan’s default, EQS) and, with “Scaled χ² as Mplus”, at the sample moments (Mplus; lavaan h1.information = "unstructured"), added 2026-12-19.',
  },
  // ---- 2026-12-19: modification indices (Byrne 2012); the built-in engine's added the same day
  'model:cbsem:modindices': {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, on the book’s data files: Table 3.9 (ML) and Table 4.1 (MLM), every index, expected change and StdYX change, within Mplus’s convergence (0.005), in lavaan and the built-in engine; Table 6.3 (MLM, 17 indices of a full SEM with paths, DEC2 loading on three factors) in both engines, two of them (reverse paths of the model’s own, a nearly singular score test) within 2%',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'Under MLM two conventions: Mplus’s (the ML index divided by the scaling correction factor, the ML expected changes; with “Scaled χ² as Mplus”, added 2026-12-19, both engines) and lavaan’s (modindices() of the robust fit). MLMV and MLR: lavaan’s only. The built-in engine computes them for ML and MLM as Mplus (added 2026-12-19), the same candidates as lavaan.',
  },
  // ---- 2026-12-20: Tabachnick & Fidell's data files (SPSS, downloaded at use)
  'model:cbsem:wlsmvTest:meanVariance': {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, Tables 5.3 and 5.4 (C-BDI-II, 20 ordinal items, WLSMV, on the book’s bdihk2c2.dat): χ² 200.504 on 82 estimated df, CFI .958, TLI .987, RMSEA .055, every first-order loading and standard error (option added 2026-12-20; the df rule from Asparouhov & Muthén 2010, eqs. 2–3)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'Mplus 6 and later and lavaan’s WLSMV: the scaled and shifted χ² on the model’s df (the default; 337.457 on 168 df for Byrne’s model). Mplus 5 and earlier: the mean- and variance-adjusted χ² on estimated df, rounded to the nearest integer (lavaan’s own mean.var.adjusted keeps the unrounded df unless mimic = "Mplus").',
  },
  'model:cbsem:markerFree': {
    verified: [
      {
        citation:
          'Byrne (2012), Table 5.4 (Mplus: F1 BY CBDI2_1* … CBDI2_3@1 …, the second-order F4 BY F1* F2 F3 with F4@1): the first-order loadings and standard errors, in lavaan (the built-in engine’s first-order case against lavaan: src/engine/cbConventions.test.ts; added 2026-12-20, the import had fixed the first loading too and dropped the second-order scaling)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'The marker is the first indicator (the default), another indicator (its loading held at 1, the first estimated), or none (the variance at 1). A higher-order factor: its first component, or its variance at 1 (lavaan only), or a path into it held at a value.',
  },
  'model:cbsem:mimic:fit': {
    verified: [
      {
        citation:
          'Byrne (2012), Table 11.7 (parallel growth curves, MLR with full-information ML, on the book’s hkcancer_red2.dat): χ² 13.530 on 10 df, scaling factor 1.247, CFI .993, TLI .990, RMSEA .030 with 90% interval .000 to .067 and p-close .778, SRMR .040 (option extended to MLR 2026-12-20; lavaan’s own robust interval is .000 to .063 and Bentler’s SRMR .030); the built-in engine against lavaan’s mimic = "Mplus" on raw data: src/engine/cbConventions.test.ts',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'The RMSEA interval of a robust χ²: Mplus’s (the scaled χ² taken as an ordinary noncentral χ²) or lavaan’s robust one (Savalei). The SRMR: Bentler’s (residual covariances over the observed standard deviations; lavaan, EQS, and Mplus with the expected information) or Mplus’s with the observed information (correlation residuals, means counted).',
  },
  'model:cbsem:estimator:GLS': {
    verified: [
      {
        citation:
          'Bollen (1989), Structural Equations with Latent Variables, Table 4.3 (union sentiment, LISREL VI on the printed matrix): every GLS estimate to the printed three decimals (φ11 1.014, ψ33 19.343), χ² 1.25 on 3 df; Table 8.3 (the democracy panel, on lavaan’s PoliticalDemocracy): γ11 1.81 (.45), γ21 .72, β21 .80, λ6 2.24, λ7 1.89, χ² 38.6 on 38 df, in lavaan and the built-in engine',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
      {
        citation:
          'Bollen (1989), Table 9.4 (the eight democracy indicators of 1960 and 1965 on lavaan’s PoliticalDemocracy, loadings equal over the years, correlated errors): χ² 14.31 on 16 df, the three loadings and eight error variances with their SEs to the printed two decimals (added 2026-12-22)',
        test: 'src/rengine/textbook.webr.test.ts',
      },
    ],
    alternatives:
      'Bollen’s GLS AGFI (.85 printed) is not reproduced: the LISREL formula gives .835 from GLS .905 (GFI printed .91); his GLS normed and nonnormed indices (Δ1 1.00, ρ1 .99) are not reproduced from the GLS χ² against the GLS baseline either (unrecorded baseline).',
  },
  'model:cbsem:estimator:ULS': {
    verified: [
      {
        citation:
          'Bollen (1989), Table 4.3 and Table 8.3: ULS estimates as LISREL computes them (see model:cbsem:ulsWeights); with lavaan’s equal weights the same models give γ31 1.326 and φ11 .821 (the book 1.332 and .774). From a covariance matrix lavaan 0.7 needs the asymptotic covariance of the moments for ULS standard errors: the app passes the normal-theory one (before 2026-12-20 every ULS fit to a matrix stopped with an error); the standard errors and Browne’s residual χ² agree with the built-in engine',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
    ],
    alternatives:
      'ULS weighting: lavaan’s (variances and covariances alike) or LISREL’s and EQS’s ½ tr[(S − Σ)²] (each covariance twice): model:cbsem:ulsWeights. Standard errors: the normal-theory sandwich (lavaan robust.sem.nt, the built-in engine); LISREL prints none for ULS in Bollen’s tables.',
  },
  'model:cbsem:ulsWeights': {
    verified: [
      {
        citation:
          'Bollen (1989), Table 4.3 (union sentiment, ULS column): γ12 −.087, γ22 .058, γ31 1.332, β21 −.284, β31 −.192, β32 .846, ψ11 12.959, ψ33 18.838, φ11 .774, φ21 7.139 to the printed three decimals (ψ22 8.479 against 8.475, LISREL VI’s convergence); Table 8.3 (democracy panel, ULS): λ6 2.06, λ7 1.62, γ11 1.32, γ21 .41, β21 .92; in lavaan (WLS with the weights, then ULS’s standard errors and test at those estimates) and the built-in engine (option added 2026-12-20)',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
    ],
    alternatives:
      'lavaan’s ULS (all moments weighted alike, the default) or LISREL’s and EQS’s (Bollen 1989, p. 111). They agree when the model fits the variances exactly.',
  },
  'model:cbsem:gfi': {
    verified: [
      {
        citation:
          'Bollen (1989), Table 8.4 (democracy panel): ML GFI .92, AGFI .86; GLS GFI .91; ULS GFI .99, AGFI .99; ch. 9 (the MIMIC model of subjective status): GFI .98, AGFI .91; in lavaan and the built-in engine (added 2026-12-20). lavaan 0.7.3’s own fitMeasures() gfi gives 1.000 for models with residual covariances (its AGFI is right): the app computes both from the fitted matrices',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
    ],
    alternatives:
      'Bollen’s GLS AGFI .85 is not reproduced (.835 by the LISREL formula from GFI .905).',
  },
  'model:cbsem:srmrNoMean': {
    verified: [
      {
        citation:
          'Hancock, Harring & Lawrence (2013), in Hancock & Mueller (eds.), SEM: A Second Course, 2nd ed., ch. 8, p. 317: SRMR .010 for the linear growth model (EQS); lavaan’s SRMR with the means is .012 (added 2026-12-20)',
        test: 'src/examples/hancockHarring2013.webr.test.ts',
      },
    ],
    alternatives:
      'lavaan’s SRMR (the row above) counts the mean residuals too (srmr_bentler); Mplus’s SRMR is a third version (“Fit as Mplus”).',
  },
  'model:cbsem:information:expected': {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in SEM, 2nd ed., ch. 4: Mplus’s standard errors of the tau-equivalent model fitted to a covariance matrix (the expected information, Mplus’s default for matrix input): residual SEs .021, .024, .035, .030, .032 (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'Expected information (lavaan’s default for ML, and Mplus’s for a covariance matrix) or observed (Mplus’s default for raw data; Byrne’s tables, the “Standard errors” setting).',
  },
  'model:cbsem:rls': {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in SEM, 2nd ed., EQS output: RLS χ² 18.891 for the ch. 4 CFA (N = 250, ML χ² 20.581 on 17 df; the app 18.893 from the 2-decimal matrix), 48.276 for the ch. 5 structural regression model (N = 220) and 10.724 for the ch. 13 latent change model, the mean residuals included (N = 161) (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'EQS prints no p for the RLS χ²; the app gives its upper tail on the model’s df. Not given for categorical, FIML or robust-only fits.',
  },
  'model:cbsem:constraints': {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in SEM, 2nd ed., ch. 4 (N = 250): tau-equivalence by equal loadings, EQS χ² 25.74 on 19 df (Ability) and 28.56 on 21 df (and Motivation); the last model in Mplus, χ² 28.713 on 22 df, log-likelihood −1857.682, AIC 3743.364, BIC 3792.664, RMSEA .035, common loadings .546, .563, .623, factor correlations .640, .275, .683 and residual variances (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'Defined parameters (:=) are not yet checked against a book. Found by this check: a label on the marker loading was dropped, so a*y1 + a*y2 + a*y3 held only y2 and y3 equal (fixed 2026-12-21).',
  },
  'cmb:vif': {
    verified: [
      {
        citation:
          'Kock (2015), International Journal of e-Collaboration 11(4), 1-10, Tables 3 and 4 (two simulated datasets of 300 cases, without and with common method bias): the full-collinearity VIFs 1.541, 1.472, 1.739 and 2.619, 2.347, 3.720, from data with the latent-variable correlations of Table 3 (the paper’s data are not published) (added 2026-12-23)',
        test: 'src/rengine/kock2015.webr.test.ts',
      },
    ],
    alternatives:
      'Kock’s threshold 3.3 is the card’s (red; amber above 3). The check covers the VIF computation from the scores; the paper’s own scores come from WarpPLS, whose algorithms the card does not reproduce.',
  },
  'meta:influence': {
    verified: [
      {
        citation:
          'Viechtbauer & Cheung (2010), Research Synthesis Methods 1(2), 112-125, sec. 5.1 (the BCG trials of Table I, log relative risk, latitude and year centred, DerSimonian-Laird τ²): τ² .0790, QE 28.33, the coefficients and their intervals; h, studentized deleted residual and Cook’s distance of studies 4, 7 and 13 (.82, -1.51, 9.64; .07, -2.65, .41; .15, 2.06, .59), their τ² reductions 14.50%, 43.24%, 26.18%, and DFBETAS of study 4 (-0.87, -2.86, -2.47) (added 2026-12-23)',
        test: 'src/rengine/viechtbauerCheung.webr.test.ts',
      },
    ],
    alternatives:
      'The paper uses the DerSimonian-Laird estimator (the card’s default is REML, which gives τ² .1108 here and different diagnostics); DFBETAS were missing from the card and were added. The paper prints the year coefficient’s interval as -0.03 to 0.03; it is -0.0247 to 0.0262.',
  },
  lmwald: {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in Structural Equation Modeling (2nd ed.), ch. 4, the EQS CFA of ability, motivation and aspiration (N = 250): all 16 univariate LM statistics with their parameter and standardised changes, in EQS’s order, Hancock’s (1999) p on the model’s 17 df, χ² 20.581 on 17 df; the LM statistics on N − 1 under the Wishart likelihood (added 2026-12-28)',
        test: 'src/rengine/raykov2006lm.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: the likelihood (normal, N: lavaan and Mplus; Wishart, N − 1: EQS and LISREL) moves the χ², the Wald tests and now the LM statistics together; lavaan’s own score tests stay on N.',
  },
  cbcompare: {
    verified: [
      {
        citation:
          'Arbuckle (2014), IBM SPSS Amos 23 User’s Guide, Example 6, Model B (Wheaton et al., 932 persons): all 120 critical ratios for differences between parameters (Crdiff), the 16 estimates and standard errors and CMIN 6.383 on 5 df, with Amos’s standard errors on N − G (added 2026-12-28)',
        test: 'src/rengine/arbuckle2014amos.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: standard errors of ML with N (lavaan, Mplus; the default) or Amos’s, × √(N / (N − G)); the same choice for the χ² (Amos’s CMIN on N − G).',
  },
  dpm: {
    verified: [
      {
        citation:
          'Allison, Williams & Moral-Benito (2017), Socius 3, Table 1 (ML-SEM) and the fit in the text: Cornwell & Rupert’s 595 household heads, weeks worked on its lag, union (predetermined) and log wage, education constant, fixed effects, equal error variances — the four estimates, SEs and z, χ² 138.48 on 76 df, CFI .995, TLI .987, RMSEA .037, with observed information (expected gives union’s SE .523 against .522) (added 2026-12-28)',
        test: 'src/rengine/allison2017dpm.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: observed (as CALIS and xtdpdml) or expected information; ML or MLR; equal or free error variances.',
  },
  mnlfa: {
    verified: [
      {
        citation:
          'Gottfredson et al. (2019), Addictive Behaviors 94, 65–73, and the Mplus 8.3 output of its aMNLFA package (1.1.2, inst/extdata/round3calibration.out): the final calibration model of the simulated example (12 binary items, 2PL, mean on age and study, intercept DIF of four items and loading DIF of one, items with their own moderators) — all 32 item parameters and both mean effects within .01 at 61 quadrature points, the 34 free parameters; the remaining gap is Mplus’s Monte Carlo integration (added 2026-12-28)',
        test: 'src/rengine/gottfredson2019.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: moderators shared by the moderated items (default) or per item (aMNLFA’s final models); the quadrature points (mnlfa’s default 15, up to 201).',
  },
  'qca:calibration': {
    verified: [
      {
        citation:
          'Ragin (2008), Redesigning Social Inquiry: Fuzzy Sets and Beyond (University of Chicago Press), Table 5.2: the direct method on 24 countries’ national income (anchors $2,500, $5,000, $20,000); with QCA’s outer anchors at 0.95 and 0.05 eighteen printed memberships agree and six differ by .01, as the anchors’ log odds (±2.944 against Ragin’s ±3) predict (added 2026-12-28)',
        test: 'src/rengine/ragin2008.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: the outer anchors at QCA’s 0.95 / 0.05 (default) or at Ragin’s log odds ±3 (qca:anchors:ragin).',
  },
  'qca:minimise': {
    verified: [
      {
        citation:
          'Ragin (2008), Redesigning Social Inquiry, chapter 7 (Tables 7.1-7.3, weak class voting in twelve countries, fuzzy sets): the eight observed rows’ consistencies (1.00, 1.00, .87, .84, .82, .79, .78, .72) and case counts, 8 remainders, the complex solution A·~M·~U (consistency 1.0, coverage .636) and the parsimonious ~U (coverage .727); chapter 9 (Table 9.2, Stokke’s crisp shaming data): the complex A·S·I·R + A·C·S·~I·~R + A·~C·~S·~I·~R, the parsimonious ~I + S·R and, with the directional expectations, the intermediate A·S·R + A·~I (added 2026-12-28)',
        test: 'src/rengine/ragin2008.webr.test.ts',
      },
    ],
  },
  qca: {
    verified: [
      {
        citation:
          'The card’s default (no calibration, QCA’s anchors, frequency cut-off 1) on Ragin (2008), chapter 7: Table 7.1’s fuzzy memberships give Table 7.3’s truth table and the complex and parsimonious solutions on pp. 135-136 (as qca:minimise)',
        test: 'src/rengine/ragin2008.webr.test.ts',
      },
    ],
  },
  'qca:anchors:ragin': {
    verified: [
      {
        citation:
          'Ragin (2008), Redesigning Social Inquiry: Fuzzy Sets and Beyond (University of Chicago Press), Tables 5.1 and 5.2: the outer anchors at log odds ±3 (0.953 and 0.047), all 24 printed memberships of the developed-countries set (added 2026-12-28)',
        test: 'src/rengine/ragin2008.webr.test.ts',
      },
    ],
  },
  'qca:consistency': {
    verified: [
      {
        citation:
          'Ragin (2008), Redesigning Social Inquiry: Fuzzy Sets and Beyond (University of Chicago Press), chapter 3: Table 3.1’s fuzzy consistency (4.7/4.7 = 1.0; 4.9/5 = .98 with one near miss) and Tables 3.2–3.3’s crisp consistency (.964, .967) and coverage (.326, .0325) (added 2026-12-28)',
        test: 'src/rengine/ragin2008.webr.test.ts',
      },
    ],
  },
  rsa: {
    verified: [
      {
        citation:
          'Edwards (1994), Organizational Behavior and Human Decision Processes 58(1), The study of congruence in organizational behavior research, Table 4 (squared-difference block, MBA sample, N = 172, SYSTAT): the full quadratic coefficients, R, the F test of the squared-difference constraints and the F test of the cubic terms for all five job attributes, on the author’s posted MBA.SYS; one printed value has two digits swapped (exchanging information, higher-order F 1.502 for 1.052) (added 2026-12-28)',
        test: 'src/rengine/edwards1994.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: OLS with F tests (Edwards 1994; Shanock et al. 2010) or lavaan ML / MLR as the RSA package (Schönbrodt & Humberg), where Edwards’ two hypotheses become Wald χ² tests.',
  },
  cbiv: {
    verified: [
      {
        citation:
          'Bollen, Fisher, Giordano, Lilly, Luo & Ye (2022), Psychological Methods 27(5), An introduction to MIIV-2SLS in SEMs: Reisenzein’s (1986) helping model (N = 138, MIIVsem’s reisenzein1986), Table 3 estimates and SEs (two decimals) and Table 4 Sargan statistics of the 11 overidentified equations; the Table 4 p-values are Holm-adjusted (unlabelled in the paper): the card’s 2SLS column with the N divisor (lavaan’s iv_mimic_ml) and Holm’s adjustment (added 2026-12-28)',
        test: 'src/rengine/bollen2022miiv.webr.test.ts',
      },
    ],
    alternatives:
      'Offered: the divisor (N, as MIIVsem and the paper; or lavaan’s default, residual variance over N − P, which scales Sargan by (N − P) / N) and the adjustment of Sargan’s p-values over the equations (none, Holm, Bonferroni, Benjamini–Hochberg).',
  },
  'model:plsApproach:MAXVAR': {
    verified: [
      {
        citation:
          'Henseler (2021), Composite-Based Structural Equation Modeling, ch. 8 tutorial: confirmatory composite analysis of the IT infrastructure flexibility data (ITFlex), the ADANCO weights of Table 8.5 and cSEM’s MAXVAR weights, loadings and test statistics (dG .2762, SRMR .0651, dL .5763) (added 2026-12-28)',
        test: 'src/rengine/henseler2021cca.webr.test.ts',
      },
    ],
  },
  cca: {
    verified: [
      {
        citation:
          'Henseler (2021), Composite-Based Structural Equation Modeling, ch. 8 tutorial: confirmatory composite analysis of the IT infrastructure flexibility data (ITFlex), the ADANCO weights of Table 8.5 and cSEM’s MAXVAR weights, loadings and test statistics (dG .2762, SRMR .0651, dL .5763) (added 2026-12-28)',
        test: 'src/rengine/henseler2021cca.webr.test.ts',
      },
    ],
  },
  'model:plsApproach:GSCA': {
    verified: [
      {
        citation:
          'Hwang & Takane (2014), Generalized Structured Component Analysis, sec. 2.4 (the ACSI model, N = 774, from the correlations of Table 2.1): every weight and loading of Table 2.2, the nine paths of Table 2.4, R² of Table 2.3, and FIT .67, AFIT .67, FITM .80, FITS .38, GFI .99, SRMR .07, within 0.015 (the printed correlations have two decimals) (added 2026-12-23)',
        test: 'src/rengine/hwangTakane.webr.test.ts',
      },
    ],
    alternatives:
      'The book’s FIT, AFIT, FITM, FITS, GFI and SRMR were missing from the app and were added from its sec. 2.3 (GSCA runs only). Its GFI and SRMR use the covariance matrix GSCA implies with uncorrelated residuals and the correlation residuals; they differ from the composite-model SRMR, d_ULS and d_G (Dijkstra & Henseler) the app shows for every PLS approach, and from cSEM’s assess() GFI (0.69 here against the book’s 0.99).',
  },
  'builtin:mcci': {
    verified: [
      {
        citation:
          'Preacher & Selig (2012), Communication Methods and Measures 6(2), 77-98, Tables 2 and 3 (Tal-Or et al., 2010, Study 2): 20,000 draws; a1b1 95% CI [0.004, 0.423] and the total indirect effect a1b1 + a2b2 [0.109, 0.716], within Monte Carlo error (added 2026-12-23)',
        test: 'src/engine/preacherSelig.test.ts',
      },
    ],
    alternatives:
      'The paper draws the coefficients independently (their covariances were negligible); the app draws them jointly from the full covariance matrix, which reduces to the same computation when it is diagonal.',
  },
  'model:missing:fiml': {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 11, Table 11.7 (405 women, 19 with no scores and others missing an occasion): full-information ML with MLR for the missing scores; χ² 13.53 on 10 df, scaling factor 1.247, CFI .993, TLI .990, RMSEA .030 [.000, .067], SRMR .040 (added 2026-12-21)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
    alternatives:
      'Checked under MLR (Yuan–Bentler); plain ML with FIML is not checked against a book.',
  },
  'model:cbsem:fixedValues': {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 11, Table 11.7 (405 women, 19 with no scores and others missing an occasion): the growth loadings held at the time scores 0, 1 and 2.33 and the intercepts at 0; χ² 13.53 on 10 df, scaling factor 1.247, CFI .993, TLI .990, RMSEA .030 [.000, .067], SRMR .040 (added 2026-12-21)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
  },
  'model:cbsem:zeroCovariance': {
    verified: [
      {
        citation:
          'Byrne (2012), Structural Equation Modeling with Mplus, ch. 11, Table 11.7 (405 women, 19 with no scores and others missing an occasion): the four growth-factor covariances held at 0 (her final model); χ² 13.53 on 10 df, scaling factor 1.247, CFI .993, TLI .990, RMSEA .030 [.000, .067], SRMR .040 (added 2026-12-21)',
        test: 'src/examples/byrne.webr.test.ts',
      },
    ],
  },
  'freqtest:binomial': {
    verified: [
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Nonparametric Statistical Methods, 3rd ed., ch. 2: Example 2.1 (6 of 7, p0 = .15) exact P .000069; Example 2.2 (25 of 50, p0 = 1/3) the large-sample B* = 2.5 with P .0062 and the exact P .0108; Example 2.4 (18 of 20) Wilson’s 95% interval (.699, .972) and the exact one-sided P .0002 (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Test: exact (binom.test, the default) or the large-sample z without a continuity correction (Hollander, Wolfe & Chicken eq. 2.9). Interval: Clopper–Pearson (default), Wilson (score), Agresti–Coull or Laplace–Wald (options added 2026-12-21).',
  },
  'freqtest:cochran': {
    verified: [
      {
        citation:
          'Siegel (1956), Nonparametric Statistics for the Behavioral Sciences, Table 7.1 and eq. 7.2 (18 matched sets of housewives, 3 interview styles): Q = 16.7 on 2 df, p < .001. Q depends on the data only through the margins Siegel prints (G = 13, 13, 3; ΣL = 29; ΣL² = 63), so the rows are rebuilt to match them; the app gives exactly 400/24 (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Q against χ² on k − 1 df (Cochran 1950; Siegel); the pairs by McNemar’s test with the continuity correction and the exact binomial test, both adjusted.',
  },
  'correlation:spearman': {
    verified: [
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Nonparametric Statistical Methods, 3rd ed., Example 8.5 (Table 8.9, 7 cirrhotic livers, one tie in each variable): rs .700 by the ties-corrected formula (231/330), the large-sample rs* = √6 · .700 = 1.71 with one-sided P .0436, and cor.test’s S = 16.8, P 0.03996 by t; Siegel (1956), eq. 9.8, the t form (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Large-sample p by t = rs √((n − 2)/(1 − rs²)) on n − 2 df (Siegel 1956; R’s cor.test; the default) or by z = rs √(n − 1) (Hollander, Wolfe & Chicken; option added 2026-12-21); exact p-values without ties.',
  },
  'correlation:kendall': {
    verified: [
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Example 8.1 (Table 8.1, 9 lots of canned tuna): τ = 16/36, R’s T = 26, exact one-sided P .060 (cor.test 0.05972), the large-sample K* = 1.67 with P .0475; Siegel (1956) uses the same z, 3.03 for τ = .67 and N = 12 (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'τ-b with ties; the large-sample z uses the tie-corrected variance without a continuity correction (R’s default), the exact p only without ties and up to 200 cases.',
  },
  'ttest:paired': {
    verified: [
      {
        citation:
          'Howell (2010), Fundamental Statistics for the Behavioral Sciences, 7th ed., Table 13.1 and SPSS Figure 13.3 (Everitt’s family therapy group, N = 17): t −4.185 on 16 df, p .001, mean −7.2647 with 95% CI −10.9447 to −3.5847, and the means, SDs and standard errors of both measures; Table 20.3 (15 twin pairs): Wilcoxon’s T+ 111 and T− 9 (added 2026-12-21)',
        test: 'src/examples/howell.webr.test.ts',
      },
      {
        citation:
          'Hollander, Wolfe & Chicken (2014), Examples 3.1, 3.3 and 3.4 (Table 3.1, pre and post, 9 patients): T+ = 5 (R’s V = 40 for pre − post), exact one-sided P .02, the large-sample T* = −2.07 with P .0192, the Hodges–Lehmann estimate −.460 and the exact 96% interval (−.786, −.010) (sign as the book’s post − pre) (added 2026-12-21)',
        test: 'src/examples/hollander.webr.test.ts',
      },
    ],
    alternatives:
      'Howell judges Wilcoxon’s T against a table of critical values; the app gives R’s exact p (or the normal approximation with ties).',
  },
  'anova:emmeans': {
    verified: [
      {
        citation:
          'Howell (2010), Fundamental Statistics for the Behavioral Sciences, 7th ed.: Table 16.8 (Conti & Musty’s THC doses, N = 47), F 4.36 on 4 and 42 df and the comparisons on MS error 240.35, t 3.70 (0.5 mg vs placebo) and 3.12 (0.5 mg vs 2 mg); Tables 17.3–17.4 (Eysenck’s recall, 2 × 5, n = 10), the ANOVA table and every simple effect, C at Old 10.95, C at Young 42.17, A at Adjective 9.00, Imagery 10.99, Intentional 33.20 on 90 error df (added 2026-12-21)',
        test: 'src/examples/howell.webr.test.ts',
      },
    ],
    alternatives:
      'Howell reads his two t tests on the two groups’ own df (17 and 18) though they use MS error, with 42 df; the app uses 42.',
  },
  'freqtest:multinomial': {
    verified: [
      {
        citation:
          'Howell (2010), Fundamental Statistics for the Behavioral Sciences, 7th ed., Table 19.1: χ² 4.129 on 1 df for 123 and 157 against 140 each (the text a page later says 6.125, a slip) (added 2026-12-21)',
        test: 'src/examples/howell.webr.test.ts',
      },
    ],
  },
  'reliability:scale': {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in SEM, 2nd ed., ch. 4 EQS output: Cronbach’s α .835 of the eight items (from 250 cases built to have the printed covariance matrix exactly; α depends on that matrix alone) (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
      {
        citation:
          'Pfadt, van den Bergh, Sijtsma, Moshagen & Wagenmakers (2022), Multivariate Behavioral Research 57(4), Appendix D: the Cavalini (1992) eight items, n = 828; frequentist α .7783201 and the exact glb .8448238 of the covariance matrix, both to 6e-8 (added 2026-12-25)',
        test: 'src/rengine/pfadt2022.webr.test.ts',
      },
    ],
    alternatives:
      'ω is not checked against a book (EQS’s “GLB for an optimal short scale” is a different quantity). The glb is exact by default (the largest error variances that leave the covariance matrix positive semidefinite, solved by an interior-point method and checked against psych::glb.algebraic with Rcsdp to 3e-8 over 300 random matrices); psych’s factor-analytic glb.fa of the correlation matrix, which saved cards keep, can exceed it: .8656 for the Cavalini data.',
  },
  'model:cbsem:eqsIc': {
    verified: [
      {
        citation:
          'Raykov & Marcoulides (2006), A First Course in SEM, 2nd ed., EQS output of the ch. 4 CFA (N = 250): model AIC −13.41865 and CAIC −90.28348, independence AIC 745.05883 and CAIC 618.45792 (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'lavaan’s AIC (−2 log L + 2q) and LISREL’s C2 AIC/CAIC are also shown; all rank models fitted to the same data alike.',
  },
  'model:cbsem:hoelter': {
    verified: [
      {
        citation:
          'Bollen (1989), p. 282 (Reisenzein’s sympathy and anger CFA, N = 138, MIIVsem’s reisenzein1986): CN 222 at α = .05 (the app 222.7, (N − 1) χ²_crit / χ² + 1 from the Wishart χ² 9.58), with Δ1 .98, Δ2 1.00, ρ1 .96, ρ2 .99, GFI .98, AGFI .94, χ²/df 1.2 and the standardised χ² 0.4 (added 2026-12-20)',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
      {
        citation:
          'LISREL 8’s “Critical N (CN)” is the α = .01 value: Raykov & Marcoulides (2006), ch. 5 invariance over time (N = 220): 464.534; Tabachnick & Fidell (2013), Table 14.13: 168.123 (added 2026-12-21)',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'From the χ² shown and N − 1 (LISREL’s χ² = (N − 1) F); with lavaan’s default χ² (N F) the same model gives 221.1. Bollen prints whole cases (222 for 222.7).',
  },
  'model:cbsem:incremental': {
    verified: [
      {
        citation:
          'Bollen (1989), Table 8.4 (democracy panel, ML): Δ1 (NFI) .95, Δ2 (IFI) 1.00, ρ1 (RFI) .92, ρ2 (TLI) 1.00; ch. 9 (MIMIC): Δ1 .93, Δ2 .94, ρ1 .83, ρ2 .85, with the baseline’s exogenous covariance free (356.34 on 9 df against the book’s 355.59 from the printed matrix)',
        test: 'src/examples/bollenFit.webr.test.ts',
      },
      {
        citation:
          'Raykov & Marcoulides (2006), ch. 5 invariance over time (LISREL, N = 220): NFI .982, PNFI .682, IFI 1.004, RFI .974; Tabachnick & Fidell (2013), Table 14.13: NFI .864, PNFI .675, IFI .942, RFI .826, in lavaan and the built-in engine (PNFI added 2026-12-21)',
        test: 'src/examples/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'From the minimum fit χ² and the baseline of uncorrelated variables (exogenous observed covariances free, as lavaan and Bollen ch. 9); not from a robust χ².',
  },
  'model:cbsem:lisrelC2': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 14.13 (LISREL 8, on the book’s wiscsem.sav): the normal-theory WLS χ² 71.045 (p .00454), RMSEA .0612 (.0342, .0859), p-close .221, NCP 28.045 (8.745, 55.235), AIC 117.045, CAIC 212.835, ECVI .673 (.562, .829), every printed digit, in lavaan and the built-in engine (option added 2026-12-20); the exported script reports C2 with lavaan’s lavTest(test = "browne.residual.nt.model")',
        test: 'src/examples/tabachnick.webr.test.ts',
      },
      {
        citation:
          'Raykov & Marcoulides (2006), ch. 5 invariance over time (LISREL 8, N = 220): C2 20.310 (p .730), NCP 0 (0, 9.101), F0 0 (0, .0416), RMSEA 0 (0, .0408), p-close .981, ECVI .297 (.297, .338), model AIC 60.310 and CAIC 148.182, independence AIC 1195.363, CAIC 1234.905 and ECVI 5.458, saturated AIC 90, CAIC 287.713 and ECVI .411; with C2 below df LISREL’s ECVI truncates the NCP at 0 (the app had given (C2 + 2q)/n = .275; fixed 2026-12-21). Tabachnick & Fidell Table 14.13 adds F0 .161 (.0503, .317) and the independence and saturated rows',
        test: 'src/examples/raykov2006.webr.test.ts',
      },
    ],
    alternatives:
      'LISREL 8 computes RMSEA, NCP, AIC and ECVI from C2 and CFI/NNFI from the minimum fit χ²; lavaan, Mplus, EQS and LISREL 9 use the minimum fit (ML) χ² throughout (the default here).',
  },
  'model:cbsem:rmr': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 14.13 (LISREL, on the book’s wiscsem.sav): RMR .468, in lavaan and the built-in engine (added 2026-12-20)',
        test: 'src/examples/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'With a mean structure lavaan’s RMR averages the mean residuals too (as its SRMR does, and Mplus’s SRMR); LISREL’s and the built-in engine’s use the covariances only. The residuals are those of the fitted matrix, so the RMR depends on the sample-size convention (N or N − 1).',
  },
  'model:cbsem:scaling:variance': {
    verified: [
      {
        citation:
          'Tabachnick & Fidell (2013), Using Multivariate Statistics, 6th ed., Table 14.15 (LISREL, factor variances fixed at 1, every loading free, on the book’s wiscsem.sav): every loading and standard error, in lavaan and the built-in engine (added 2026-12-20: it had used the marker scaling whatever was chosen; an endogenous factor’s residual variance at 1 as lavaan: src/engine/cbConventions.test.ts)',
        test: 'src/examples/tabachnick.webr.test.ts',
      },
    ],
    alternatives:
      'A marker indicator (loading 1; the default), the factor’s variance at 1 (here), or effects coding (loadings averaging 1, lavaan only). χ² is the same under each; the unstandardised estimates and their Wald tests are not.',
  },
  // ---- 2026-12-22: consistent PLS against ADANCO (Henseler 2021)
  'model:plsc': {
    verified: [
      {
        citation:
          'Henseler (2021), Composite-Based Structural Equation Modeling, ch. 7, Figures 7.5 and 7.7 to 7.9 (ADANCO 2.3.1, PLSc, factorial scheme; Bergami & Bagozzi 2000, N = 305, cSEM’s copy of the data): every AVE, ρA, ρC and Cronbach’s α, R² and adjusted R², path, indirect and total effect, f², construct correlation and the largest HTMT, to the printed four decimals; with cSEM, and with seminr apart from f² (its re-estimate definition). Found that the seminr bridge reported the attenuated score correlations under PLSc (OrgIden–OrgPres .3604 against .4042): now divided by √(ρA·ρA), as seminr’s own paths use (added 2026-12-22)',
        test: 'src/examples/henseler2021.webr.test.ts',
      },
    ],
    alternatives:
      'f²: ADANCO and cSEM take R² without the path from a regression on the full model’s construct scores; seminr (Hair et al.) re-estimates the model without the path, which differs (OrgPres → AffLove .0968 against .0909). The built-in engine offers both (Model tab, “Effect size f²”; re-estimating is the default).',
  },
  'builtin:plsc': {
    verified: [
      {
        citation:
          'Henseler (2021), Composite-Based Structural Equation Modeling, ch. 7, Figures 7.5 and 7.7 to 7.9 (ADANCO 2.3.1, PLSc, factorial scheme; Bergami & Bagozzi 2000, N = 305, cSEM’s copy of the data): every AVE, ρA, ρC and Cronbach’s α, R² and adjusted R², path, indirect and total effect, f², construct correlation and the largest HTMT, to the printed four decimals; the built-in engine with f² by regression (added 2026-12-22)',
        test: 'src/examples/henseler2021.webr.test.ts',
      },
    ],
    alternatives:
      'f²: ADANCO and cSEM take R² without the path from a regression on the full model’s construct scores; seminr (Hair et al.) re-estimates the model without the path, which differs (OrgPres → AffLove .0968 against .0909). The built-in engine offers both (Model tab, “Effect size f²”; re-estimating is the default).',
  },
  // ---- 2026-12-28: DIF by MIMIC; longitudinal invariance; latent change scores; score-based tests; REBUS
  compare: {
    verified: [
      {
        citation:
          'Hair, Hult, Ringle, Sarstedt, Danks & Ray (2021), PLS-SEM Using R, ch. 6, section 6.6: the BIC of CUSA for the extended corporate reputation model and two alternatives (−102.206, −93.965, −97.401) and their BIC-based Akaike weights (.904, .015, .082) (added 2026-12-28)',
        test: 'src/rengine/published.webr.test.ts',
      },
    ],
  },
  rebus: {
    verified: [
      {
        citation:
          'Sanchez (2013), PLS Path Modeling with R, ch. 9, pp. 190–191: REBUS-PLS with three classes on the futbol data (plspm), the Group Quality Index, class sizes, path coefficients, loadings, R² and GoF of each class (added 2026-12-28)',
        test: 'src/rengine/sanchez2013.webr.test.ts',
      },
    ],
  },
  scoretest: {
    verified: [
      {
        citation:
          'Wang, Merkle & Zeileis (2014), Frontiers in Psychology 5, 438, section 3: the six score-based tests of the GQ-6 loadings along age group (printed p-values, seed 1090), with the ordinal statistics of Merkle, Fan & Zeileis (2014) (added 2026-12-28)',
        test: 'src/rengine/wang2014.webr.test.ts',
      },
    ],
  },
  lcs: {
    verified: [
      {
        citation:
          'Grimm, Ram & Estabrook (2017), Growth Modeling, ch. 16, Script 16.1 and Outputs 16.1–16.2: the dual change model of the NLSY mathematics data by full-information ML (Mplus and OpenMx), estimates, SEs, log-likelihood, AIC, BIC, RMSEA, CFI, TLI; Mplus’s χ² differs by 0.5 from its saturated model (added 2026-12-28)',
        test: 'src/rengine/grimm2017.webr.test.ts',
      },
    ],
  },
  longinvariance: {
    verified: [
      {
        citation:
          'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., ch. 7, Figure 7.2 and Table 7.7: longitudinal invariance of Job Satisfaction over two occasions (Mplus), χ², df, Δχ², RMSEA, SRMR and CFI from equal form to equal error variances (added 2026-12-28)',
        test: 'src/rengine/brown2015longitudinal.webr.test.ts',
      },
    ],
  },
  mimicdif: {
    verified: [
      {
        citation:
          'Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., ch. 7, Figure 7.5 and Table 7.18: the MIMIC model of Social Phobia and Agoraphobia by Sex (Mplus), the modification indices and E.P.C.s of the direct effects (pp. 282–283) and the model with A3’s direct effect freed (added 2026-12-28)',
        test: 'src/rengine/brown2015mimic.webr.test.ts',
      },
    ],
    alternatives:
      'Brown frees the direct effect with the largest modification index and refits until none exceeds 4.0 (Jöreskog 1993); Woods (2009) frees every item the likelihood-ratio tests flag. The card offers both (default: the flagged items at once).',
  },
};
