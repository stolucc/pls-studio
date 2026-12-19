# Reference output for the built-in CB-SEM engine's estimator defaults that
# follow lavaan >= 0.6.17: ULS (se = "robust.sem.nt", test =
# "browne.residual.nt"), fixed.x = FALSE for GLS / ULS with observed
# covariates, the conditional Gamma of MLM / MLMV / MLR with fixed.x = TRUE,
# and listwise deletion (lavaan has no mean replacement). Run from the repo
# root:  Rscript scripts/validation/cb_estimator_defaults.R
# Writes src/engine/__fixtures__/estimators (read by cbEstimators.test.ts).
suppressMessages({
  library(lavaan)
  library(jsonlite)
})
out <- "src/engine/__fixtures__/estimators"
dir.create(out, showWarnings = FALSE)

# Holzinger & Swineford with age in years (+ months) and grade as covariates,
# and 20 missing values in x2 (so the casewise / mean-replacement cases differ).
d <- HolzingerSwineford1939[, paste0("x", 1:9)]
d$ageyr <- HolzingerSwineford1939$ageyr + HolzingerSwineford1939$agemo / 12
d$grade <- HolzingerSwineford1939$grade
set.seed(3)
d$x2[sample(301, 20)] <- NA
write.csv(d, file.path(out, "hs_cov.csv"), row.names = FALSE, na = "")

base <- "
 visual =~ x1 + x2 + x3
 textual =~ x4 + x5 + x6
 speed =~ x7 + x8 + x9
 textual ~ visual
 speed ~ visual + textual"
models <- list(
  base = base,
  age = paste(base, "\n visual ~ ageyr"),
  agegrade = paste(base, "\n visual ~ ageyr + grade"),
  # a residual covariance held at a non-zero value: Sigma no longer lies in the span of its derivatives
  fixedcov = paste(base, "\n x4 ~~ 0.1*x5"),
  # saturated (df = 0)
  sat = "visual =~ x1 + x2 + x3"
)
fit_names <- c(
  "chisq", "df", "pvalue", "baseline.chisq", "baseline.df", "cfi", "tli", "rmsea",
  "rmsea.ci.lower", "rmsea.ci.upper", "rmsea.pvalue", "srmr", "chisq.scaled", "pvalue.scaled",
  "chisq.scaling.factor", "chisq.shift.parameters", "baseline.chisq.scaled", "cfi.scaled", "tli.scaled",
  "cfi.robust", "tli.robust", "rmsea.scaled", "rmsea.robust"
)
cases <- list(
  list("uls_base", "base", "ULS"),
  list("uls_age", "age", "ULS"),
  list("gls_age", "age", "GLS"),
  list("gls_agegrade", "agegrade", "GLS"),
  list("ml_agegrade", "agegrade", "ML"),
  list("mlm_age", "age", "MLM"),
  list("mlmv_age", "age", "MLMV"),
  list("mlr_age", "age", "MLR"),
  list("mlm_agegrade", "agegrade", "MLM"),
  list("mlr_agegrade", "agegrade", "MLR"),
  list("uls_fixedcov", "fixedcov", "ULS"),
  list("ml_fixedcov", "fixedcov", "ML"),
  list("uls_sat", "sat", "ULS"),
  list("mlm_sat", "sat", "MLM"),
  # Mplus's Satorra-Bentler / mean-and-variance adjusted statistics: the trace (and the expected information)
  # evaluated at the sample moments, h1.information = "unstructured" (the app's "test statistic as Mplus")
  list("mlm_base_mplus", "base", "MLM", list(h1.information = "unstructured")),
  list("mlm_age_mplus", "age", "MLM", list(h1.information = "unstructured")),
  list("mlm_agegrade_mplus", "agegrade", "MLM", list(h1.information = "unstructured")),
  list("mlmv_age_mplus", "age", "MLMV", list(h1.information = "unstructured"))
)
for (k in cases) {
  extra <- if (length(k) > 3) k[[4]] else list()
  fit <- do.call(sem, c(list(models[[k[[2]]]], d, estimator = k[[3]], missing = "listwise"), extra))
  stopifnot(lavInspect(fit, "converged"))
  opt <- lavInspect(fit, "options")
  pe <- parameterEstimates(fit, standardized = TRUE)
  pe <- pe[pe$op %in% c("=~", "~", "~~"), c("lhs", "op", "rhs", "est", "se", "std.all")]
  fm <- fitMeasures(fit)
  write_json(
    list(
      name = k[[1]], model = k[[2]], estimator = k[[3]], n = lavInspect(fit, "nobs"),
      se = opt$se, test = opt$test, fixed.x = opt$fixed.x, h1.information = opt$h1.information[[1]],
      fit = as.list(fm[intersect(fit_names, names(fm))]),
      # ULS: lavaan's "standard" statistic (N - 1) * F_ULS, reported beside Browne's
      uls.standard.chisq = if (k[[3]] == "ULS") {
        fitMeasures(sem(models[[k[[2]]]], d, estimator = "ULS", missing = "listwise", test = "standard"), "chisq")[[1]]
      },
      params = pe,
      versions = list(lavaan = as.character(packageVersion("lavaan")), R = paste(R.version$major, R.version$minor, sep = "."))
    ),
    file.path(out, paste0(k[[1]], ".json")),
    digits = NA, auto_unbox = TRUE, pretty = TRUE, dataframe = "rows", na = "null"
  )
  cat(sprintf("%-14s se=%s test=%s fixed.x=%s chisq=%.4f\n", k[[1]], opt$se, paste(opt$test, collapse = "+"), opt$fixed.x, fm[["chisq"]]))
}
