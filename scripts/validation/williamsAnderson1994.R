# Williams & Anderson (1994), Journal of Applied Psychology 79(3): their Models 1-9 fitted by hand in lavaan to the
# covariance matrix of Table 1 (N = 232; LISREL's chi-square, (N - 1) F: likelihood = "wishart"), independent of the
# card (cards/validity.ts: williams-anderson-measured, R ps_method_variance technique "measured"). Prints:
#   - each model's chi-square and df against Table 2;
#   - the spread of the chi-squares when the two-decimal correlations are perturbed by up to +-.005 (200 draws): every
#     printed value but Model 7's lies inside it;
#   - Model 7 (relative null with method effects) from 150 random start values: the minimum is 229.8; the paper's
#     283.44 is a local minimum (one start reaches 283.8);
#   - Model 8 with the method factors' covariance fixed at 0 (104 df, as printed) and free (103 df, the printed
#     chi-square).
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/williamsAnderson1994.R
suppressPackageStartupMessages(library(lavaan))
X <- read.csv("public/examples/tests/williams-anderson-1994.csv")  # exactly the moments of Table 1
S <- cov(X)
sd <- sqrt(diag(S))
nm <- names(X)
meas <- "SAT =~ sat1+sat2+sat3\nCOM =~ com1+com2+com3\nLCR =~ lcr1+lcr2+lcr3\nJC =~ jc1+jc2+jc3\nPOS =~ posemo1+posemo2\nNEG =~ negemo1+negemo2\n"
iso <- "POS ~~ NEG\nPOS ~~ 0*LCR + 0*JC\nNEG ~~ 0*LCR + 0*JC\n"
struct <- paste0("SAT ~ LCR + JC\nCOM ~ LCR + JC + SAT\nLCR ~~ JC\n", iso)
null <- paste0("SAT ~ 0*LCR + 0*JC\nCOM ~ 0*LCR + 0*JC + 0*SAT\nLCR ~~ 0*JC\n", iso)
grp <- list(c("sat1", "sat2", "sat3"), c("com1", "com2", "com3"), c("lcr1", "lcr2", "lcr3"), c("jc1", "jc2", "jc3"))
sub <- unlist(grp)
free <- function(f) sprintf("%s =~ %s\n", f, paste(sub, collapse = " + "))
within <- function(f) sprintf("%s =~ %s\n", f, paste(unlist(lapply(1:4, function(g) paste0(f, "w", g, "*", grp[[g]]))), collapse = " + "))
across <- function(f) sprintf("%s =~ %s\n", f, paste(paste0(f, "a*", sub), collapse = " + "))
fit <- function(m, S, start = NULL) {
  if (is.null(start)) sem(m, sample.cov = S, sample.nobs = 232, likelihood = "wishart")
  else sem(m, sample.cov = S, sample.nobs = 232, likelihood = "wishart", start = start)
}
chi <- function(f) unname(fitMeasures(f, "chisq"))
models <- function(S) {
  f2 <- fit(paste0(meas, struct), S)
  f3 <- fit(paste0(meas, struct, within("POS"), free("NEG")), S)
  f1 <- fit(paste0(meas, struct, free("POS"), free("NEG")), S, f3)  # (from lavaan's start values: a local minimum, 167.7)
  f4 <- fit(paste0(meas, struct, within("POS"), within("NEG")), S)
  f5 <- fit(paste0(meas, struct, across("POS"), free("NEG")), S)
  pe <- parameterEstimates(f2)
  g <- function(l, o, r) pe$est[pe$lhs == l & pe$op == o & pe$rhs == r]
  struct6 <- sprintf("SAT ~ %.17g*LCR + %.17g*JC\nCOM ~ %.17g*LCR + %.17g*JC + %.17g*SAT\nLCR ~~ %.17g*JC\nSAT ~~ %.17g*SAT\nCOM ~~ %.17g*COM\n%s",
    g("SAT", "~", "LCR"), g("SAT", "~", "JC"), g("COM", "~", "LCR"), g("COM", "~", "JC"), g("COM", "~", "SAT"),
    g("LCR", "~~", "JC"), g("SAT", "~~", "SAT"), g("COM", "~~", "COM"), iso)
  f6 <- fit(paste0(meas, struct6, across("POS"), free("NEG")), S, f5)
  f7 <- fit(paste0(meas, null, across("POS"), free("NEG")), S)
  f8 <- fit(paste0(meas, null), S)
  f8z <- fit(paste0(meas, sub("POS ~~ NEG", "POS ~~ 0*NEG", null, fixed = TRUE)), S)
  list(M1 = f1, M2 = f2, M3 = f3, M4 = f4, M5 = f5, M6 = f6, M7 = f7, M8 = f8, M8z = f8z)
}
printed <- c(M1 = 95.59, M2 = 156.70, M3 = 103.58, M4 = 124.28, M5 = 104.36, M6 = 106.07, M7 = 283.44, M8 = 422.21, M8z = 422.21)
fits <- models(S)
cat("Model  chi2 (N-1)  df   printed\n")
for (k in names(fits)) cat(sprintf("%-4s %10.2f %4d %9.2f\n", k, chi(fits[[k]]), as.integer(fitMeasures(fits[[k]], "df")), printed[[k]]))
cat(sprintf("M9   %10.2f %4d   2469.94  (independence model)\n", fitMeasures(fits$M2, "baseline.chisq"), as.integer(fitMeasures(fits$M2, "baseline.df"))))
# rounding: correlations perturbed by up to +-.005
set.seed(7)
R0 <- cov2cor(S)
spread <- t(replicate(200, {
  E <- matrix(0, 16, 16)
  E[lower.tri(E)] <- runif(120, -.005, .005)
  Sp <- diag(sd) %*% (R0 + E + t(E)) %*% diag(sd)
  dimnames(Sp) <- dimnames(S)
  f <- suppressWarnings(models(Sp))
  c(sapply(f[c("M1", "M2", "M3", "M4", "M5", "M6", "M8")], chi), M9 = unname(fitMeasures(f$M2, "baseline.chisq")))
}))
cat("\nRange over 200 perturbations of the correlations by up to +-.005:\n")
print(round(apply(spread, 2, range), 2))
# Model 7 from random start values
f0 <- sem(paste0(meas, null, across("POS"), free("NEG")), sample.cov = S, sample.nobs = 232, likelihood = "wishart", do.fit = FALSE)
pt <- parTable(f0)
set.seed(1)
minima <- c()
for (r in 1:150) {
  st <- pt
  st$est <- st$start
  ld <- st$free > 0 & st$op == "=~"
  st$est[ld] <- runif(sum(ld), -1.5, 1.5)
  vv <- st$free > 0 & st$op == "~~" & st$lhs == st$rhs
  st$est[vv] <- st$start[vv] * runif(sum(vv), .5, 1.5)
  f <- try(suppressWarnings(fit(paste0(meas, null, across("POS"), free("NEG")), S, st)), silent = TRUE)
  if (!inherits(f, "try-error") && lavInspect(f, "converged")) minima <- c(minima, round(chi(f), 2))
}
cat("\nModel 7 from 150 random starts (converged), chi-square: count\n")
print(table(minima))
