# Reference results for matching, from plain package calls (independent of PLS
# Studio's code): MatchIt's vignettes on lalonde (?matchit): 1:1 nearest-
# neighbour propensity score matching (ATT) and full matching (ATT and ATE);
# balance by cobalt; the effect by marginaleffects::avg_comparisons as in the
# vignette "Estimating effects after matching" (outcome model without
# covariates; cluster-robust by subclass for pair and full matching, HC3 for
# exact matching and subclassification, its "Adjustments to the Standard
# Case"; with covariates, g-computation over the treated); and 1:1 matching of
# the cases with an outcome when some outcomes are missing.
#   R_LIBS=/path/to/lib Rscript scripts/validation/match.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(MatchIt)
  library(cobalt)
  library(marginaleffects)
})
data("lalonde", package = "MatchIt")
f <- treat ~ age + educ + race + married + nodegree + re74 + re75
one <- function(m, vc, att = TRUE, covariates = FALSE) {
  md <- match.data(m)
  fit <- if (covariates) {
    lm(re78 ~ treat * (age + educ + race + married + nodegree + re74 + re75), data = md, weights = weights)
  } else {
    lm(re78 ~ treat, data = md, weights = weights)
  }
  ac <- avg_comparisons(
    fit,
    variables = "treat",
    vcov = vc,
    newdata = if (att) subset(md, treat == 1) else md,
    wts = if (covariates) FALSE else "weights"
  )
  b <- bal.tab(m, un = TRUE, stats = c("mean.diffs", "variance.ratios"), binary = "std", continuous = "std")$Balance
  list(
    nn = unname(summary(m)$nn[, 2]),
    diffAfter = setNames(as.list(b$Diff.Adj), rownames(b)),
    effect = list(est = ac$estimate, se = ac$std.error)
  )
}
set.seed(1)
out <- list(
  versions = c(MatchIt = as.character(packageVersion("MatchIt")), cobalt = as.character(packageVersion("cobalt"))),
  nearest = one(matchit(f, data = lalonde, method = "nearest", distance = "glm"), ~subclass),
  full = one(matchit(f, data = lalonde, method = "full", distance = "glm", estimand = "ATT"), ~subclass),
  fullATE = one(matchit(f, data = lalonde, method = "full", distance = "glm", estimand = "ATE"), ~subclass, att = FALSE),
  subclass = one(matchit(f, data = lalonde, method = "subclass", distance = "glm", estimand = "ATT"), "HC3"),
  subclassDr = one(
    matchit(f, data = lalonde, method = "subclass", distance = "glm", estimand = "ATT"),
    "HC3",
    covariates = TRUE
  ),
  exact = one(matchit(f, data = lalonde, method = "exact", estimand = "ATT"), "HC3")
)
# Every tenth case (the 5th, 15th, ...) without an outcome: only the cases with one are matched.
partial <- lalonde
partial$re78[seq(5, nrow(partial), by = 10)] <- NA
set.seed(1)
out$nearestMissingOutcome <- one(
  matchit(f, data = partial[!is.na(partial$re78), ], method = "nearest", distance = "glm"),
  ~subclass
)
out$nearestMissingOutcome$n <- nrow(match.data(matchit(f, data = partial[!is.na(partial$re78), ], method = "nearest")))
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/match/reference.json")
cat(toJSON(out[c("nearest")], auto_unbox = TRUE, digits = 6), "\n")
