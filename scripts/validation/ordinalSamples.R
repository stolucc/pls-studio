# Diagram samples of the ordinal Monte Carlo cards (cards/model.ts): one sample from each card's population,
# drawn multivariate normal (MASS::mvrnorm) and cut into categories at the card's thresholds, as the card's
# replications are.
#  - Rhemtulla, Brosseau-Liard & Savalei (2012), Model 1: two factors of five indicators (loadings .3 to .7,
#    correlated .3); 600 cases; their symmetric thresholds for 2 and 5 categories, and extreme asymmetry for 5
#    categories, mirrored on the odd-numbered indicators (alternating). Seed 2012.
#  - Flora & Curran (2004), Models 3 and 4: two factors of five or ten indicators (loadings .7, correlated .3);
#    500 cases; 5 categories at -1.645, -.643, .643, 1.645. Seed 2004.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/ordinalSamples.R
# Writes public/examples/montecarlo/rhemtulla2012-*.csv and flora2004-*.csv.

two_factors <- function(loadings, phi) {
  p <- length(loadings)
  L <- rbind(cbind(loadings, 0), cbind(0, loadings))
  S <- L %*% matrix(c(1, phi, phi, 1), 2) %*% t(L)
  diag(S) <- 1
  S
}
cut_at <- function(x, cuts, alternate) {
  for (j in seq_along(x)) {
    t <- if (alternate && j %% 2 == 1) -rev(cuts) else cuts
    x[[j]] <- findInterval(x[[j]], t) + 1
  }
  x
}
draw <- function(file, loadings, phi, n, cuts, alternate, seed) {
  set.seed(seed)
  p <- length(loadings)
  names <- c(paste0("x", seq_len(p)), paste0("y", seq_len(p)))
  d <- as.data.frame(MASS::mvrnorm(n, rep(0, 2 * p), two_factors(loadings, phi)))
  names(d) <- names
  write.csv(cut_at(d, cuts, alternate), file.path("public/examples/montecarlo", file), row.names = FALSE)
}

rhemtulla <- c(0.3, 0.4, 0.5, 0.6, 0.7)
draw("rhemtulla2012-sym2.csv", rhemtulla, 0.3, 600, 0, FALSE, 2012)
draw("rhemtulla2012-sym5.csv", rhemtulla, 0.3, 600, c(-1.5, -0.5, 0.5, 1.5), FALSE, 2012)
draw("rhemtulla2012-extalt5.csv", rhemtulla, 0.3, 600, c(0.05, 0.44, 0.84, 1.34), TRUE, 2012)
flora <- c(-1.645, -0.643, 0.643, 1.645)
draw("flora2004-model3.csv", rep(0.7, 5), 0.3, 500, flora, FALSE, 2004)
draw("flora2004-model4.csv", rep(0.7, 10), 0.3, 500, flora, FALSE, 2004)
