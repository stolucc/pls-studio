# Reference results for the NCA power analysis card from the NCA package's nca_power (Dul 2027, "Advanced
# functions"): the book's case (set.seed(123); nca_power(n = 50, effect = 0.2): power 0.98) and a grid of sample
# sizes, effect sizes, slopes and all three ceilings (set.seed(7), 30 samples of 100 permutations). nca_power
# takes one slope at a time (it stops for a vector, though it loops over them), so the grid runs once per slope.
# The power does not depend on the NCA 5 version (each sample sets its own seed); the script stores the results
# under the version it ran with. A permuted effect size can equal the observed one exactly (a permutation that
# leaves the ceiling zone unchanged), and NCA's floating-point sums can put it just below, so that NCA does not
# count it. The script therefore reruns nca_power's samples with nca_analysis and recomputes each sample's p from
# NCA's own permuted effect sizes: with NCA's comparison ("strict", whose power must be nca_power's) and with
# the ties counted ("tieAware"):
#   R_LIBS=/lib/with/NCA Rscript scripts/validation/nca-power.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(NCA)
})
out <- "src/engine/__fixtures__/nca/power.json"
version <- as.character(packageVersion("NCA"))
key <- if (packageVersion("NCA") >= "5.1.0") "nca5.1" else "nca5.0"
# nca_power's samples again (its batch order: ceiling, n, effect, slope; sample r of batch k after
# set.seed(k * rep + r + offset)), each tested with nca_analysis (purity metrics skipped, as nca_power does).
recount <- function(seed, n, effect, slope, ceilings, rep, test.rep) {
  Sys.setenv(NCA_SKIP_PURITY = "TRUE")
  on.exit(Sys.unsetenv("NCA_SKIP_PURITY"))
  set.seed(seed)
  offset <- sample.int(2^24, 1)
  out <- list()
  batch <- 0
  for (ceil in ceilings) for (size in n) for (d in effect) for (b in slope) {
    a <- NCA:::p_intercept(b, 1, d)
    p <- parallel::mclapply(seq_len(rep), function(r) {
      set.seed(batch * rep + r + offset)
      df <- nca_random(size, a, b)
      capture.output(m <- nca_analysis(df, 1, 2, ceilings = ceil, test.rep = test.rep, scope = c(0, 1, 0, 1)))
      t <- m$tests[[1]][[ceil]]
      count <- function(hits) max((sum(hits) + 1) / (length(hits) + 1), 1 / test.rep)
      c(strict = count(t$data >= t$observed), tieAware = count(t$data >= t$observed - 1e-9))
    }, mc.cores = 8)
    p <- do.call(rbind, p)
    out[[paste(ceil, size, d, b)]] <- c(strict = mean(p[, "strict"] <= 0.05), tieAware = mean(p[, "tieAware"] <= 0.05))
    batch <- batch + 1
  }
  out
}
rows <- function(p, ref) lapply(seq_len(nrow(p)), function(i) {
  k <- ref[[paste(p$ceiling[i], p$n[i], p$ES[i], p$slope[i])]]
  list(n = p$n[i], effect = p$ES[i], slope = p$slope[i], ceiling = as.character(p$ceiling[i]), power = p$power[i],
    strict = k[["strict"]], tieAware = k[["tieAware"]])
})
quiet <- function(expr) {
  capture.output(v <- suppressWarnings(expr))
  v
}
set.seed(123)
book <- rows(quiet(nca_power(n = 50, effect = 0.2)), recount(123, 50, 0.2, 1, "ce_fdh", 100, 200))
grid <- list()
for (slope in c(1, 2)) {
  set.seed(7)
  p <- quiet(nca_power(n = c(20, 40), effect = c(0.1, 0.3), slope = slope, ceiling = c("ce_fdh", "cr_fdh", "c_lp"),
    rep = 30, test.rep = 100))
  grid <- c(grid, rows(p, recount(7, c(20, 40), c(0.1, 0.3), slope, c("ce_fdh", "cr_fdh", "c_lp"), 30, 100)))
}
previous <- if (file.exists(out)) fromJSON(out, simplifyVector = FALSE) else list()
fixture <- list(
  source = "NCA package nca_power (Dul 2027, Advanced functions)",
  book = list(request = list(n = 50, effect = 0.2, seed = 123, replications = 100, permutations = 200)),
  grid = list(request = list(n = c(20, 40), effect = c(0.1, 0.3), slopes = c(1, 2),
    ceilings = c("ce_fdh", "cr_fdh", "c_lp"), seed = 7, replications = 30, permutations = 100)),
  results = previous$results
)
fixture$results[[key]] <- list(version = version, book = book, grid = grid)
writeLines(toJSON(fixture, auto_unbox = TRUE, digits = NA, pretty = TRUE), out)
cat("wrote", out, "for NCA", version, "\n")
