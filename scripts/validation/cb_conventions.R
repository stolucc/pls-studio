# Reference for the built-in CB-SEM engine's identification and sample-size options, against lavaan, on the
# covariance matrix of Bollen's political democracy data (lavaan's PoliticalDemocracy, N = 75):
#   unitVariance: every factor scaled by its variance (NA* and F ~~ 1*F; for the endogenous dem60 its residual
#                 variance), lavaan's normal likelihood with N;
#   wishart:      the same model with likelihood = "wishart" (N - 1, as LISREL, EQS and Amos);
#   asGiven:      marker scaling, the matrix fitted as given with N (sample.cov.rescale = FALSE, Kline's scripts);
#   markerFree:   the first loadings estimated, each factor's scale from its second loading held at 1
#                 (F =~ NA*y1 + 1*y2 + ..., as Byrne's Mplus inputs in chapter 5).
#   mlrMplus:     the raw data, marker scaling, MLR with the fit as Mplus prints it: lavaan's mimic = "Mplus" (which
#                 adds the saturated means), for the SRMR (srmr_mplus) and the RMSEA interval and test of close fit
#                 from the scaled chi-square (rmsea.scaled.mplus); mlr: the same without mimic (lavaan's SRMR and robust
#                 interval), for the contrast.
#   R_LIBS=/path/to/lib Rscript scripts/validation/cb_conventions.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lavaan)
})
vars <- c("x1", "x2", "x3", "y1", "y2", "y3", "y4")
S <- cov(PoliticalDemocracy[, vars])
N <- nrow(PoliticalDemocracy)
unitVar <- "ind60 =~ NA*x1 + x2 + x3
dem60 =~ NA*y1 + y2 + y3 + y4
ind60 ~~ 1*ind60
dem60 ~~ 1*dem60
dem60 ~ ind60"
marker <- "ind60 =~ x1 + x2 + x3
dem60 =~ y1 + y2 + y3 + y4
dem60 ~ ind60"
measures <- c("chisq", "df", "pvalue", "baseline.chisq", "cfi", "tli", "rmsea", "rmsea.ci.lower",
              "rmsea.ci.upper", "srmr", "rmr", "logl", "aic", "bic")
one <- function(fit) {
  pe <- standardizedSolution(fit, se = FALSE)
  est <- parameterEstimates(fit)
  free <- est$se > 0
  list(
    fit = as.list(fitMeasures(fit, measures)),
    estimates = lapply(which(free), function(i) list(
      lhs = est$lhs[i], op = est$op[i], rhs = est$rhs[i], est = est$est[i], se = est$se[i],
      std = pe$est.std[i]
    ))
  )
}
robust <- c("chisq", "chisq.scaled", "df", "rmsea.scaled", "rmsea.ci.lower.scaled", "rmsea.ci.upper.scaled",
            "rmsea.pvalue.scaled", "srmr", "srmr_bentler", "srmr_mplus")
markerFree <- "ind60 =~ NA*x1 + 1*x2 + x3
dem60 =~ NA*y1 + 1*y2 + y3 + y4
dem60 ~ ind60"
out <- list(
  lavaan = as.character(packageVersion("lavaan")),
  names = vars,
  n = N,
  S = unname(S),
  unitVariance = one(sem(unitVar, sample.cov = S, sample.nobs = N)),
  wishart = one(sem(unitVar, sample.cov = S, sample.nobs = N, likelihood = "wishart")),
  asGiven = one(sem(marker, sample.cov = S, sample.nobs = N, sample.cov.rescale = FALSE)),
  markerFree = one(sem(markerFree, sample.cov = S, sample.nobs = N)),
  raw = unname(lapply(vars, function(v) PoliticalDemocracy[[v]])),
  mlrMplus = as.list(fitMeasures(sem(marker, PoliticalDemocracy, estimator = "MLR", mimic = "Mplus"), robust)),
  mlr = as.list(fitMeasures(sem(marker, PoliticalDemocracy, estimator = "MLR"), robust))
)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/cbConventions/reference.json")
cat("written\n")
