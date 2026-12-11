# NCA robustness checks on data with ties at the scope's edge and tied corner points whose removal changes nothing,
# against nca_outliers() (NCA 5): the cases each ceiling lists, in order, with the effect size without the case,
# the change in percent, and whether the case is a corner point or sets the scope. The app's card runs without
# permutations here, so it also reaches the branch that skips the permutation test without the case.
# (A zero effect size, where the app reports an infinite change as NCA's code describes, cannot be compared:
# nca_outliers() 5.0.2 stops there with "argument must be coercible to non-negative integer".)
#   R_LIBS=<library with NCA >= 5, jsonlite> Rscript scripts/validation/nca_outliers_edge.R

suppressPackageStartupMessages({
  library(NCA)
  library(jsonlite)
})
stopifnot(packageVersion("NCA") >= "5.0.0")
set.seed(3)
n <- 30
x <- round(runif(n) * 6) + 2
y <- round(x * runif(n)) + 2
x[1] <- 1 # (alone at the smallest x)
y[1] <- 2
x[2:3] <- max(x) # (ties at the largest x)
d <- data.frame(X = x, Y = y)
lists <- lapply(c(ce_fdh = "ce_fdh", cr_fdh = "cr_fdh"), function(ceiling) {
  o <- suppressMessages(nca_outliers(d, 1, 2, ceiling = ceiling, k = 1))
  lapply(seq_len(nrow(o)), function(i) list(
    case = as.integer(trimws(o$outliers[i])),
    d = as.numeric(o$eff.nw[i]),
    percent = as.numeric(o$dif.rel[i]),
    ceiling = trimws(o$ceiling[i]) == "X",
    scope = trimws(o$scope[i]) == "X"
  ))
})
out <- list(data = list(names = names(d), cols = unname(lapply(d, unname))), lists = lists)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/nca/outliersEdge.json")
cat("written:", vapply(lists, length, 0L), "cases\n")
