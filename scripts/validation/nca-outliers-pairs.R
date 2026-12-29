# Reference lists for the NCA card's potential outliers, from the NCA package's
# nca_outliers() (Dul; NCA 5): single cases (k = 1) and pairs of cases (k = 2),
# condensed or not, for the three ceilings (CE-FDH, CR-FDH, C-LP).
#
# Data: the package's example (nca.example: both conditions, and Individualism
# with Dul's theoretical scope), and random datasets with continuous X and Y
# (no ties: with tied effect sizes nca_outliers orders entries by arithmetic
# noise, and with tied X and Y its lpSolve C-LP picks one of several equal
# lines). Where nca_outliers stops with an error (some random datasets; C-LP
# with a theoretical scope, whose scope flag it compares as NA) the list holds
# the error message instead.
#
#   R_LIBS=/path/to/lib Rscript scripts/validation/nca-outliers-pairs.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(NCA)
})

lists <- function(x, y, scope) {
  d <- data.frame(x = x, y = y)
  rownames(d) <- as.character(seq_along(x))
  one <- function(ceiling, k, condensed) {
    o <- tryCatch(
      suppressMessages(suppressWarnings(nca_outliers(d, 1, 2, ceiling = ceiling, k = k, condensed = condensed, scope = scope))),
      error = function(e) structure(conditionMessage(e), class = "failed")
    )
    if (inherits(o, "failed")) {
      return(list(error = unclass(o)))
    }
    if (is.null(o)) {
      return(list())
    }
    lapply(seq_len(nrow(o)), function(i) {
      list(
        name = trimws(o$outliers[i]),
        d = if (is.na(o$eff.nw[i])) NULL else o$eff.nw[i],
        percent = if (is.finite(o$dif.rel[i])) o$dif.rel[i] else NULL,
        ceiling = o$ceiling[i] == "X",
        scope = if (is.null(o$scope)) NULL else o$scope[i] == "X"
      )
    })
  }
  out <- list()
  for (cl in c("ce_fdh", "cr_fdh", "c_lp")) {
    out[[cl]] <- list(k1 = one(cl, 1, FALSE), k2 = one(cl, 2, FALSE), k2c = one(cl, 2, TRUE))
  }
  out
}

data(nca.example)
sets <- list(
  list(label = "nca.example: Individualism", x = nca.example[[1]], y = nca.example[[3]], scope = NULL),
  list(label = "nca.example: Risk taking", x = nca.example[[2]], y = nca.example[[3]], scope = NULL),
  list(label = "nca.example: Individualism, theoretical scope", x = nca.example[[1]], y = nca.example[[3]], scope = c(6, 91, 0, 258))
)
set.seed(20261229)
while (length(sets) < 3 + 24) {
  n <- sample(8:25, 1)
  x <- round(runif(n, 0, 10), 2)
  y <- round(x * runif(n), 2)
  if (anyDuplicated(x) || anyDuplicated(y)) next
  scope <- if (length(sets) %% 4 == 0) c(-1, 11, -1, 11) else NULL
  sets[[length(sets) + 1]] <- list(label = sprintf("random %d", length(sets) - 2), x = x, y = y, scope = scope)
}
for (j in seq_along(sets)) {
  s <- sets[[j]]
  sets[[j]]$lists <- lists(s$x, s$y, s$scope)
}
out <- list(
  nca = as.character(packageVersion("NCA")),
  sets = sets
)
path <- file.path("src", "engine", "__fixtures__", "nca", "outliersPairs.json")
writeLines(toJSON(out, auto_unbox = TRUE, digits = NA, null = "null"), path)
errors <- sum(unlist(lapply(sets, function(s) lapply(s$lists, function(l) sapply(l, function(v) !is.null(v$error))))))
cat("wrote", path, "with", length(sets), "datasets;", errors, "lists where nca_outliers stopped\n")
