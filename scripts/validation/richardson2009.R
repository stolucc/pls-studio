# Richardson, Simmering & Sturman (2009), "A tale of three perspectives", Organizational Research Methods 12(4),
# 762-800: the data with no common method variance, re-simulated and run through the app's own method-variance
# code (ps_method_variance in src/rengine/R/validity.R): the correlational marker (Lindell & Whitney 2001) and the
# CFA marker (Williams et al.). The output has the layout of the paper's Table 1 (no-CMV data: each rate for true
# r = 0 and r > 0, all markers, ideal, nonideal), which the test (src/analyses/methodVariance.test.ts) compares
# with the published cells. Set RICHARDSON_ROWS to a path to keep the per-replication rows.
#
# Their design: an independent, a dependent and a marker construct of four items each; coefficient alpha .7, .8 or
# .9 for every construct (so each item's reliability is alpha / (4 - 3 alpha)); N = 100, 300, 1000; true
# correlation .0, .2, .4, .6 between independent and dependent; .0 (ideal), .2 or .4 (nonideal) between the marker
# and both; 100 replications per cell (108 cells). Accuracy as they define it:
#  - 95% confidence interval accuracy: the interval around a (corrected or uncorrected) correlation includes the
#    true correlation (Fisher z, N - 3);
#  - absolute error: |correlation - true correlation|;
#  - CMV detected: correlational marker, the smallest positive marker correlation rS is above zero (the correction
#    alters the correlation); CFA marker, Method-C fits better than Baseline (p < .05);
#  - bias detected: correlational marker, a correlation significant before the correction and not after; CFA
#    marker, Method-R fits worse than Method-C/U (p < .05). With no CMV, bias is always absent.
# The CFA marker's corrected correlation is the construct correlation of Method-C or Method-U, whichever fits better.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/richardson2009.R
# Writes src/engine/__fixtures__/methodVariance/richardson2009.json. About 10 minutes on 8 cores.

for (f in list.files("src/rengine/R", full.names = TRUE)) source(f)
suppressPackageStartupMessages(library(lavaan))

simulate <- function(n, r, m, alpha) {
  rho <- alpha / (4 - 3 * alpha)
  phi <- matrix(c(1, r, m, r, 1, m, m, m, 1), 3)
  t <- MASS::mvrnorm(n, rep(0, 3), phi)
  items <- function(k) sapply(1:4, function(i) sqrt(rho) * t[, k] + rnorm(n, sd = sqrt(1 - rho)))
  d <- as.data.frame(cbind(items(1), items(2), items(3)))
  names(d) <- c(paste0("x", 1:4), paste0("y", 1:4), paste0("m", 1:4))
  d
}
request <- function(d, technique) jsonlite::toJSON(list(
  technique = technique,
  data = list(names = names(d), cols = unname(as.list(d))),
  constructs = list(
    list(name = "X", indicators = paste0("x", 1:4)),
    list(name = "Y", indicators = paste0("y", 1:4)),
    list(name = "Marker", indicators = paste0("m", 1:4))
  ),
  marker = "Marker"
), auto_unbox = TRUE, digits = NA)
covers <- function(est, truth, n) {
  z <- atanh(est); h <- qnorm(0.975) / sqrt(n - 3)
  truth >= tanh(z - h) & truth <= tanh(z + h)
}

one <- function(n, r, m, alpha) {
  d <- simulate(n, r, m, alpha)
  mk <- jsonlite::fromJSON(ps_method_variance(request(d, "marker")))
  cf <- jsonlite::fromJSON(ps_method_variance(request(d, "cfamarker")))
  pair <- mk$pairs[mk$pairs$a == "X" & mk$pairs$b == "Y", ]
  corrected <- cf$pairs$corrected[cf$pairs$a == "X" & cf$pairs$b == "Y"]
  tests <- setNames(cf$tests$p, cf$tests$test)
  c(
    none_cover = covers(pair$r, r, n), none_error = abs(pair$r - r),
    marker_cover = covers(pair$corrected, r, n), marker_error = abs(pair$corrected - r),
    marker_cmv = mk$rS > 0, marker_bias = pair$p < .05 & pair$pCorrected >= .05,
    cfa_cover = covers(corrected, r, n), cfa_error = abs(corrected - r),
    cfa_cmv = isTRUE(tests[["cmv"]] < .05), cfa_bias = isTRUE(tests[["bias"]] < .05),
    cfa_converged = all(cf$fits$converged)
  )
}

cells <- expand.grid(n = c(100, 300, 1000), r = c(0, .2, .4, .6), m = c(0, .2, .4), alpha = c(.7, .8, .9))
RNGkind("L'Ecuyer-CMRG")
set.seed(2009)
runs <- parallel::mclapply(seq_len(nrow(cells)), function(i) {
  cl <- cells[i, ]
  t(replicate(100, one(cl$n, cl$r, cl$m, cl$alpha)))
}, mc.cores = 8, mc.set.seed = TRUE)
rows <- do.call(rbind, lapply(seq_along(runs), function(i) cbind(cells[rep(i, nrow(runs[[i]])), ], runs[[i]])))

saveRDS(rows, Sys.getenv("RICHARDSON_ROWS", tempfile(fileext = ".rds")))
rate <- function(col, keep) mean(rows[keep & rows$cfa_converged == 1, col])
zero <- rows$r == 0
# Table 1's cells: each rate for true r = 0 and r > 0, over all markers, the ideal marker (m = 0) and the nonideal
# ones (m > 0)
pair <- function(col, keep, flip = FALSE) {
  v <- c(rate(col, keep & zero), rate(col, keep & !zero))
  if (flip) 1 - v else v
}
cells_of <- function(prefix, keep) list(
  cmv = pair(paste0(prefix, "_cmv"), keep),
  noBias = pair(paste0(prefix, "_bias"), keep, flip = TRUE),
  cover = pair(paste0(prefix, "_cover"), keep),
  error = pair(paste0(prefix, "_error"), keep)
)
all <- rep(TRUE, nrow(rows)); ideal <- rows$m == 0
summary <- list(
  replications = nrow(rows),
  converged = mean(rows$cfa_converged),
  none = list(cover = pair("none_cover", all), error = pair("none_error", all)),
  marker = list(all = cells_of("marker", all), ideal = cells_of("marker", ideal), nonideal = cells_of("marker", !ideal)),
  cfa = list(all = cells_of("cfa", all), ideal = cells_of("cfa", ideal), nonideal = cells_of("cfa", !ideal))
)
dir.create("src/engine/__fixtures__/methodVariance", showWarnings = FALSE)
writeLines(
  jsonlite::toJSON(summary, auto_unbox = TRUE, digits = 4, pretty = TRUE),
  "src/engine/__fixtures__/methodVariance/richardson2009.json"
)
str(summary)
