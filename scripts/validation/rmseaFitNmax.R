# Reference for two power card analyses computed from their formulas (independent of PLS Studio's code):
#   - power for the RMSEA tests of close fit (H0 RMSEA <= e0) and not-close fit (H0 RMSEA >= e0) (MacCallum, Browne &
#     Sugawara 1996; Hancock & Freeman 2001): semTools::findRMSEApower at the card's N and at N - 1 (the N needed is
#     the smallest with the target power)
#   - n_max (Hancock & Feng 2026, Psychological Methods 31(1), eq. 6): the paper's Table 2 as printed (alpha .05, power
#     .80), and the text's examples (gamma .30 with |rho| <= .70: 169; gamma .30 with rho_C = .60: 133.30, so 134)
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/rmseaFitNmax.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(semTools)
})
p <- function(e0, ea, df, n) findRMSEApower(e0, ea, df, n, .05)
fit <- list(
  close = list(e0 = .05, ea = .08, df = 10, n = 782, power = p(.05, .08, 10, 782), powerBelow = p(.05, .08, 10, 781)),
  notclose = list(e0 = .05, ea = .01, df = 10, n = 750, power = p(.05, .01, 10, 750), powerBelow = p(.05, .01, 10, 749)),
  posthoc = list(e0 = .05, ea = .02, df = 10, n = 997, power = p(.05, .02, 10, 997))
)

out <- list(
  semTools = as.character(packageVersion("semTools")),
  R = R.version.string,
  rmseaFit = fit,
  nmax = list(
    # Table 2, |gamma| = .1 to .9 (rows) by |rho| <= .9, ..., .1 and rho = 0 (columns), as printed. The printed 783
    # (gamma .1, rho 0) is 782 by eq. 6 (780.96 + 1 = 781.96, rounded up); every other cell agrees.
    rho = c(.9, .8, .7, .6, .5, .4, .3, .2, .1, 0),
    printed = list(
      c(4129, 2178, 1537, 1224, 1044, 932, 860, 815, 790, 783),
      c(1030, 543, 382, 304, 259, 231, 213, 202, 196, 194),
      c(457, 240, 169, 134, 114, 101, 93, 88, 86, 85),
      c(256, 134, 94, 74, 63, 56, 51, 49, 47, 47),
      c(163, 85, 59, 47, 39, 35, 32, 30, 29, 29),
      c(112, 58, 40, 31, 26, 23, 21, 20, 19, 19),
      c(82, 42, 29, 22, 19, 16, 15, 14, 13, 13),
      c(62, 31, 21, 16, 14, 12, 10, 10, 9, 9),
      c(48, 24, 16, 12, 10, 8, 7, 7, 6, 6)
    ),
    lambda = 7.848861,
    covariateExample = list(gamma = .3, rho = .6, nExact = 133.30, n = 134)
  )
)
dir.create("src/engine/__fixtures__/power", showWarnings = FALSE, recursive = TRUE)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/power/fit-nmax.json")
str(fit)
