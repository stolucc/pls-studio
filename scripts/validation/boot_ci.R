# Reference bootstrap intervals from boot::boot.ci (percentile and BCa) on
# fixed bootstrap draws, for the built-in engine's interval code (read by
# bootstrapCi.test.ts). Each case keeps the draws t, the estimate t0 and the
# jackknife estimates, so the engine works on exactly the numbers boot did.
# BCa twice: with boot's L = empinf(type = "jack"), which centres the jackknife
# values at t0 ((n - 1)(t0 - t_(i))), and with L centred at their mean
# ((n - 1)(mean - t_(i))), Efron & Tibshirani's (1993, eq. 14.15) acceleration
# that cSEM (BcaCIResample) and the app's R bridge use. They coincide when the
# jackknife mean equals t0 (a mean, the unbiased variance). Run from the repo root:
#   Rscript scripts/validation/boot_ci.R
suppressMessages({
  library(boot)
  library(jsonlite)
})
out <- "src/engine/__fixtures__/bootci"
dir.create(out, showWarnings = FALSE)
one <- function(name, x, statistic, R, seed) {
  set.seed(seed)
  b <- boot(x, statistic, R = R)
  n <- NROW(x)
  jack <- sapply(seq_len(n), function(i) statistic(x, seq_len(n)[-i]))
  L <- empinf(b, type = "jack")
  Lmean <- (n - 1) * (mean(jack) - jack)
  ci <- lapply(c(0.8, 0.9, 0.95, 0.99), function(conf) {
    r <- boot.ci(b, conf = conf, type = c("perc", "bca"), L = L)
    rm <- boot.ci(b, conf = conf, type = "bca", L = Lmean)
    list(conf = conf, perc = r$percent[4:5], bca = r$bca[4:5], bcaJackMean = rm$bca[4:5])
  })
  list(name = name, t0 = b$t0, t = as.numeric(b$t), jack = jack, ci = ci)
}
x1 <- { set.seed(9); rexp(40)^1.5 }
x2 <- { set.seed(4); rlnorm(60) }
x3 <- { set.seed(11); z <- rnorm(50); cbind(z, 0.6 * z + rnorm(50, sd = 0.8)^2) }
cases <- list(
  one("variance_skewed", x1, function(d, i) var(d[i]), 999, 9),
  one("mean_lognormal", x2, function(d, i) mean(d[i]), 1999, 4),
  one("correlation", x3, function(d, i) cor(d[i, 1], d[i, 2]), 1000, 11)
)
write_json(
  list(cases = cases, versions = list(boot = as.character(packageVersion("boot")), R = paste(R.version$major, R.version$minor, sep = "."))),
  file.path(out, "boot_ci.json"),
  digits = NA, auto_unbox = TRUE
)
cat("wrote", length(cases), "cases\n")
