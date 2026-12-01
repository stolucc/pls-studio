# Data for the Lindell & Whitney (2001) example (cards/validity.ts: lindell-whitney-marker): Table 2 of their
# Journal of Applied Psychology 86(1) article, hypothetical correlations of four climate scales (leader, role, team
# and job characteristics), a marker (marital satisfaction) and self-reported participation, N = 87, with the
# scales' reliabilities on the diagonal. Item-level data are drawn so that, exactly in the sample, each scale's
# four items have coefficient alpha equal to its printed reliability and the item means correlate as printed:
# within a scale every pair of items correlates rho = alpha / (k - (k - 1) alpha) (variance 1), and between two
# scales every pair of items covaries r_ab sd_a sd_b, sd the item mean's standard deviation (MASS::mvrnorm,
# empirical = TRUE, seed 2001).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/lindellWhitneySample.R
# Writes public/examples/tests/lindell-whitney.csv.

scales <- c("leader", "role", "team", "job", "marital", "particip")
rel <- c(.93, .89, .83, .87, .84, .82)
R <- matrix(c(
  1, .22, .28, .15, .14, .19,
  .22, 1, .12, .15, .09, .14,
  .28, .12, 1, .40, .15, .42,
  .15, .15, .40, 1, .12, .34,
  .14, .09, .15, .12, 1, .08,
  .19, .14, .42, .34, .08, 1
), 6, dimnames = list(scales, scales))
k <- 4
rho <- rel / (k - (k - 1) * rel)
sd_mean <- sqrt((1 + (k - 1) * rho) / k)
p <- length(scales) * k
S <- matrix(0, p, p)
which_scale <- rep(seq_along(scales), each = k)
for (i in seq_len(p)) for (j in seq_len(p)) {
  a <- which_scale[i]; b <- which_scale[j]
  S[i, j] <- if (i == j) 1 else if (a == b) rho[a] else R[a, b] * sd_mean[a] * sd_mean[b]
}
stopifnot(min(eigen(S, only.values = TRUE)$values) > 0)
set.seed(2001)
d <- as.data.frame(MASS::mvrnorm(87, rep(0, p), S, empirical = TRUE))
names(d) <- paste0(rep(scales, each = k), rep(seq_len(k), length(scales)))
write.csv(round(d, 6), "public/examples/tests/lindell-whitney.csv", row.names = FALSE)

# check: the scale means' correlations and alphas are the printed ones
m <- sapply(scales, function(s) rowMeans(d[, paste0(s, 1:k)]))
alpha <- sapply(scales, function(s) { v <- d[, paste0(s, 1:k)]; k / (k - 1) * (1 - sum(apply(v, 2, var)) / var(rowSums(v))) })
stopifnot(max(abs(cor(m) - R)) < 1e-5, max(abs(alpha - rel)) < 1e-5)
