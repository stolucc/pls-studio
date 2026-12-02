# Reference for complex survey designs with strata (src/rengine/survey.webr.test.ts): lavaan.survey (Oberski 2014),
# the package whose method the app follows, on the survey package's stratified sample of California schools
# (?api: apistrat, strata stype, weights pw):
#   1. survey's documented regression, api00 ~ ell + meals + mobility (?svyglm), as a path model;
#   2. a factor model with school districts as primary sampling units: strata, clusters and weights together.
# The app fits with fixed.x = FALSE (survey regressors are random), so the lavaan fits given to lavaan.survey do too;
# case 1 then also matches svyglm's coefficients, and its standard errors up to the factor sqrt(n / (n - 1)).
# Also checked, not stored (European Social Survey data, not redistributed): lavaan.survey's own ?ess4.gb example
# (psu, strata and weights) against the app's method written out here.
# lavaan.survey is archived on CRAN: install its last version (1.1.3.1) from the archive in a library of its own.
#   R_LIBS=/path/to/scratch/library Rscript scripts/validation/survey.R [path/to/lavaan.survey/data/ess4.gb.rda]
suppressPackageStartupMessages({
  library(lavaan)
  library(survey)
  library(lavaan.survey)
  library(jsonlite)
})
data(api)

# The app's method, written out as the generated script does (R/lavaan.R ps_survey_call).
app_method <- function(model, data, ov, ids, strata, weights) {
  options(survey.lonely.psu = "adjust")
  design <- svydesign(ids = ids, strata = strata, weights = weights, nest = TRUE, data = data)
  survey_cov <- svyvar(stats::reformulate(ov), design, na.rm = TRUE)
  survey_mean <- svymean(stats::reformulate(ov), design, na.rm = TRUE)
  Dplus <- lav_matrix_duplication_ginv(length(ov))
  NACOV <- lav_matrix_bdiag(
    attr(survey_mean, "var"),
    Dplus %*% attr(survey_cov, "var") %*% t(Dplus)
  ) * nrow(data)
  S <- as.matrix(survey_cov)
  attr(S, "var") <- NULL
  M <- setNames(as.vector(survey_mean), names(survey_mean))
  sem(model, sample.cov = S, sample.mean = M, sample.nobs = nrow(data), NACOV = NACOV, estimator = "MLM", fixed.x = FALSE)
}

summarise <- function(fit) {
  pe <- parameterEstimates(fit)
  pe <- pe[pe$op %in% c("=~", "~", "~~"), ]
  fm <- fitMeasures(fit, c("chisq", "df", "chisq.scaled", "pvalue.scaled", "cfi.robust", "rmsea.robust", "srmr"))
  list(
    estimates = lapply(seq_len(nrow(pe)), function(i) {
      list(lhs = pe$lhs[i], op = pe$op[i], rhs = pe$rhs[i], est = pe$est[i], se = pe$se[i])
    }),
    fit = as.list(fm),
    n = lavInspect(fit, "nobs")
  )
}

agree <- function(a, b, what) {
  pa <- parameterEstimates(a)
  pb <- parameterEstimates(b)
  d <- max(abs(c(pa$est - pb$est, pa$se - pb$se)), na.rm = TRUE)
  if (d > 1e-8) stop(sprintf("%s: the app's method differs from lavaan.survey by %g", what, d))
}

# 1. survey's documented design and regression
regression <- "api00 ~ ell + meals + mobility"
d1 <- svydesign(id = ~1, strata = ~stype, weights = ~pw, data = apistrat)
ref1 <- lavaan.survey(sem(regression, data = apistrat, estimator = "MLM", fixed.x = FALSE), d1)
agree(ref1, app_method(regression, apistrat, c("api00", "ell", "meals", "mobility"), ~1, ~stype, ~pw), "regression")
glm1 <- coef(summary(svyglm(api00 ~ ell + meals + mobility, design = d1)))

# 2. districts as primary sampling units within the strata, with weights
factor_model <- "disadvantage =~ meals + not.hsg + ell\napi00 ~ disadvantage + mobility\ndisadvantage ~~ mobility"
ov2 <- c("meals", "not.hsg", "ell", "api00", "mobility")
d2 <- svydesign(ids = ~dnum, strata = ~stype, weights = ~pw, nest = TRUE, data = apistrat)
ref2 <- lavaan.survey(sem(factor_model, data = apistrat, estimator = "MLM", fixed.x = FALSE), d2)
agree(ref2, app_method(factor_model, apistrat, ov2, ~dnum, ~stype, ~pw), "factor model")
plain2 <- sem(factor_model, data = apistrat, estimator = "MLM", fixed.x = FALSE)

# lavaan.survey's own example (?ess4.gb), when its data file is given
args <- commandArgs(trailingOnly = TRUE)
if (length(args)) {
  load(args[1])
  ess_model <- "range =~ gvjbevn + gvhlthc + gvslvol + gvslvue + gvcldcr + gvpdlwk\ngoals =~ sbprvpv + sbeqsoc + sbcwkfm"
  ess_ov <- c("gvjbevn", "gvhlthc", "gvslvol", "gvslvue", "gvcldcr", "gvpdlwk", "sbprvpv", "sbeqsoc", "sbcwkfm")
  ess_fit <- lavaan(ess_model, data = ess4.gb, estimator = "MLM", meanstructure = TRUE, int.ov.free = TRUE,
    auto.var = TRUE, auto.fix.first = TRUE, auto.cov.lv.x = TRUE)
  ess_ref <- lavaan.survey(ess_fit, svydesign(ids = ~psu, strata = ~stratval, weights = ~dweight, data = ess4.gb))
  complete <- ess4.gb[stats::complete.cases(ess4.gb[, ess_ov]), ]
  agree(ess_ref, app_method(ess_model, complete, ess_ov, ~psu, ~stratval, ~dweight), "ess4.gb")
  cat("ess4.gb: the app's method equals lavaan.survey\n")
}

out <- list(
  versions = list(
    lavaan = as.character(packageVersion("lavaan")),
    survey = as.character(packageVersion("survey")),
    lavaan.survey = as.character(packageVersion("lavaan.survey")),
    R = R.version.string
  ),
  regression = summarise(ref1),
  svyglm = list(
    est = setNames(as.list(glm1[-1, "Estimate"]), rownames(glm1)[-1]),
    se = setNames(as.list(glm1[-1, "Std. Error"]), rownames(glm1)[-1])
  ),
  factor = summarise(ref2),
  factorPlainSE = summarise(plain2)$estimates
)
dir.create("src/engine/__fixtures__/survey", showWarnings = FALSE)
writeLines(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/survey/reference.json")
cat("written\n")
