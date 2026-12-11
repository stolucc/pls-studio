# Reference results for necessary condition analysis on discrete (Likert-type) data with tied cases, from the NCA
# package: X1 has tied corner points (peers), which NCA keeps in the CR-FDH regression; X2 has exactly two distinct
# peers (tied, and untied with Y3), through which NCA still draws the CR-FDH line. CE-FDH and CR-FDH effect sizes, accuracy, the line and the
# bottleneck tables, from NCA 5 (whose treatment of tied peers the card follows).
# The permutation p-values: NCA 5 draws its permutations from a random offset, so they are not reproducible. Here the
# card's (NCA 4.0.2's) reproducible permutations (sample i drawn after set.seed(i), duplicates replaced) are each
# analysed by NCA 5's nca_analysis, and p = (b + 1) / (R + 1), b the permuted effect sizes at least as large as the
# observed one, as NCA 5 counts it.
#   R_LIBS=/path/to/nca5:/path/to/lib Rscript scripts/validation/nca_discrete.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(NCA)
})
set.seed(10)
n <- 50
x1 <- round(runif(n) * 6) + 1
y <- round(pmin(x1, 7) * runif(n) * 1.1 + runif(n) * 2.5) + 1
# (x2: two distinct peers, (1, 3) three times and (5, 7) twice, the other cases below them; x2 = 6 keeps the line's
# top inside the scope, away from the edge where NCA's NA and 100% differ by rounding)
x2 <- rep(1:6, length.out = n)
y2 <- ifelse(x2 < 5, pmin(y, 2), pmin(y, 6))
y2[c(1, 7, 13)] <- 3
y2[c(5, 11)] <- 7
# (y3: the same two peers without ties, one case at each)
y3 <- ifelse(x2 < 5, pmin(y, 2), pmin(y, 6))
y3[1] <- 3
y3[5] <- 7
# (x3, y4: a steep CR-FDH line that leaves the scope at its bottom, left of the smallest x, and at its top, left of the
# largest x: the ceiling zone is cut at both ends)
set.seed(7)
x3 <- round(runif(n) * 9) + 1
y4 <- round(pmin(10, (x3 - 3) * 1.6 + 2) * runif(n)^0.4 + runif(n)) + 1
d <- data.frame(X1 = x1, X2 = x2, Y = y, Y2 = y2, Y3 = y3, X3 = x3, Y4 = y4)
stopifnot(packageVersion("NCA") >= "5.0.0")
rep <- 100
# NCA 4.0.2's permutation samples (p_test): sample i after set.seed(i); with rep <= 720, duplicates replaced
samples <- function(h) {
  s <- lapply(seq_len(rep), function(i) {
    set.seed(i)
    sample(1:h, h, replace = FALSE)
  })
  while (length(unique(s)) < rep) {
    set.seed(length(s))
    s[[length(s) + 1]] <- sample(1:h, h, replace = FALSE)
  }
  unique(s)
}
effect <- function(data, x, outcome) {
  p <- nca_analysis(data, x, outcome, ceilings = c("ce_fdh", "cr_fdh"))$summaries[[1]]$params
  c(ce_fdh = as.numeric(p["Effect size", "ce_fdh"]), cr_fdh = as.numeric(p["Effect size", "cr_fdh"]))
}
permutation_p <- function(x, outcome) {
  observed <- effect(d, x, outcome)
  sims <- t(vapply(samples(nrow(d)), function(sm) {
    permuted <- d
    permuted[[outcome]] <- d[[outcome]][sm]
    effect(permuted, x, outcome)
  }, c(ce_fdh = 0, cr_fdh = 0)))
  vapply(c("ce_fdh", "cr_fdh"), function(k) {
    v <- sims[, k][!is.na(sims[, k])]
    (sum(!(v < observed[[k]])) + 1) / (length(v) + 1)
  }, 0)
}
one <- function(x, outcome) {
  m <- nca_analysis(d, x, outcome, ceilings = c("ce_fdh", "cr_fdh"))
  pp <- permutation_p(x, outcome)
  p <- m$summaries[[1]]$params
  list(
    x = x,
    y = outcome,
    ce = p["Effect size", "ce_fdh"],
    cr = p["Effect size", "cr_fdh"],
    pce = pp[["ce_fdh"]],
    pcr = pp[["cr_fdh"]],
    accuracy = p["Ceiling accuracy", "cr_fdh"],
    slope = p["Slope", "cr_fdh"],
    intercept = p["Intercept", "cr_fdh"],
    peers = nrow(m$peers$cr_fdh[[1]]),
    distinctPeers = nrow(unique(m$peers$cr_fdh[[1]])),
    bottleneckCr = as.character(m$bottlenecks$cr_fdh[[2]]),
    bottleneckCe = as.character(m$bottlenecks$ce_fdh[[2]])
  )
}
out <- list(
  version = as.character(packageVersion("NCA")),
  data = list(names = names(d), cols = unname(lapply(d, unname))),
  conditions = list(one("X1", "Y"), one("X2", "Y2"), one("X2", "Y3"), one("X3", "Y4"))
)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/nca/discrete.json")
cat("written: peers", vapply(out$conditions, `[[`, 0, "peers"), "distinct", vapply(out$conditions, `[[`, 0, "distinctPeers"), "\n")
