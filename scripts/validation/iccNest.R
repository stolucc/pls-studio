# Reference for the negligible-effect (equivalence) test of the ICC on the multilevel regression card (Lee & Hancock
# 2026, Journal of Educational and Behavioral Statistics; preprint arXiv 2608.02535), independent of PLS Studio's code:
#   1. the paper's sample application from its printed summaries (ECLS-K:2011, "I like reading", grade 3): F = 1.186,
#      N = 12,823, J = 2,471, n0 = 5.19, DEFF 1.1: lower F point .9488, upper 90% limit .046, bound .0239. The text
#      gives the F's df as 2,470 and 12,822 (N - 1), but its .9488 is the point of F(2470, 10352), N - J as eq. 4.4
#      and Appendix C use; on 12,822 df the point would be .9497 (the upper limit .046 either way).
#   2. the paper's Appendix C code, steps 1 and 3-6 as printed (aov on the cluster factor, qf, eq. 4.4), on open data:
#      nlme::MathAchieve (High School and Beyond, MathAch by School; clustered) and lavaan::Demo.twolevel (x1 by
#      cluster, a within-level variable: negligible clustering)
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/iccNest.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lme4)
})
upper <- function(f, fl, n0) (f - fl) / (f + (n0 - 1) * fl)
printed <- list(F = 1.186, N = 12823, J = 2471, df1 = 2470, df2 = 12823 - 2471, n0 = 5.19, deff = 1.1)
paper <- list(
  printed = printed,
  fLower = qf(.05, printed$df1, printed$df2),
  upper = upper(printed$F, qf(.05, printed$df1, printed$df2), printed$n0),
  bound = (printed$deff - 1) / (printed$n0 - 1),
  printedResults = list(fLower = .9488, upper = .046, bound = .0239)
)

appendix_c <- function(my_data, cluster, y, DEFF = 1.1) {
  ## 1. Descriptive statistics (N, J)
  num_individuals <- nrow(my_data)
  num_groups <- length(unique(my_data[[cluster]]))
  avg_group_size <- (1 / (num_groups - 1)) * (num_individuals - (sum(table(my_data[[cluster]])^2)) / num_individuals)
  ## 2. The ICC (empty model, REML)
  null_model <- lmer(as.formula(sprintf("%s ~ 1 + (1 | %s)", y, cluster)), data = my_data)
  variances <- as.data.frame(VarCorr(null_model))
  icc <- variances[1, "vcov"] / (variances[1, "vcov"] + variances[2, "vcov"])
  ## 3. MS_W, MS_B and F
  anova_data <- na.omit(my_data[, c(cluster, y)])
  anova_data[[cluster]] <- as.factor(anova_data[[cluster]])
  aov_summary <- summary(aov(as.formula(sprintf("%s ~ %s", y, cluster)), data = anova_data))
  ms_between <- aov_summary[[1]]["Mean Sq"][1, ]
  ms_within <- aov_summary[[1]]["Mean Sq"][2, ]
  f_statistic <- ms_between / ms_within
  ## 4. EB from the DEFF
  EB <- (DEFF - 1) / (avg_group_size - 1)
  ## 5. The lower 100(alpha)% point of F
  f_lower <- qf(0.05, df1 = num_groups - 1, df2 = num_individuals - num_groups)
  ## 6. The upper bound of the 90% CI
  rho_upper <- (f_statistic - f_lower) / (f_statistic + (avg_group_size - 1) * f_lower)
  list(
    N = num_individuals, J = num_groups, n0 = avg_group_size, icc = icc, msb = ms_between, msw = ms_within,
    f = f_statistic, fLower = f_lower, upper = rho_upper, deff = DEFF, bound = EB, negligible = rho_upper < EB
  )
}
hsb <- as.data.frame(nlme::MathAchieve)
hsb$School <- as.character(hsb$School)
tl <- lavaan::Demo.twolevel

out <- list(
  R = R.version.string,
  lme4 = as.character(packageVersion("lme4")),
  paper = paper,
  hsb = appendix_c(hsb, "School", "MathAch"),
  twolevel = appendix_c(tl, "cluster", "x1")
)
dir.create("src/engine/__fixtures__/mixed", showWarnings = FALSE, recursive = TRUE)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/mixed/icc-nest.json")
str(out[c("paper", "hsb", "twolevel")])
