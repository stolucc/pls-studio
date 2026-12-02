# The diagram samples of the Chen, Curran, Bollen, Kirby & Paxton (2008) cards (cards/model.ts: chen2008-m1-*,
# chen2008-m2-*, chen2008-m3-*): one sample of 400 from each population model of their Figures 1-3 (the figures'
# unstandardised values; every variable standardised), MASS::mvrnorm, seed 2008. Also prints each population's
# RMSEA under the four specifications (lavaan ML on the population covariance matrix), against Table 1:
#   Model 1 .000 .027 .040 .061, Model 2 .000 .021 .031 .040, Model 3 .000 .049 .084 .097.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/chen2008Sample.R
# Writes public/examples/montecarlo/chen2008-m1.csv, -m2.csv and -m3.csv.
suppressPackageStartupMessages(library(lavaan))
pop <- list(
  m1 = "
F1 =~ 1*y1 + 1*y2 + 1*y3 + 0.3*y4
F2 =~ 1*y4 + 1*y5 + 1*y6 + 0.3*y7
F3 =~ 1*y7 + 1*y8 + 1*y9 + 0.3*y6
F2 ~ 0.6*F1
F3 ~ 0.6*F2
F1 ~~ 0.49*F1; F2 ~~ 0.3136*F2; F3 ~~ 0.3136*F3
y1 ~~ .51*y1; y2 ~~ .51*y2; y3 ~~ .51*y3; y5 ~~ .51*y5; y8 ~~ .51*y8; y9 ~~ .51*y9
y4 ~~ .2895*y4; y6 ~~ .2895*y6; y7 ~~ .2895*y7",
  m2 = "
F1 =~ 1*y1 + 1*y2 + 1*y3 + 1*y4 + 1*y5 + 0.3*y6
F2 =~ 1*y6 + 1*y7 + 1*y8 + 1*y9 + 1*y10 + 0.3*y11
F3 =~ 1*y11 + 1*y12 + 1*y13 + 1*y14 + 1*y15 + 0.3*y10
F2 ~ 0.6*F1
F3 ~ 0.6*F2
F1 ~~ 0.49*F1; F2 ~~ 0.3136*F2; F3 ~~ 0.3136*F3
y1 ~~ .51*y1; y2 ~~ .51*y2; y3 ~~ .51*y3; y4 ~~ .51*y4; y5 ~~ .51*y5; y7 ~~ .51*y7; y8 ~~ .51*y8; y9 ~~ .51*y9
y12 ~~ .51*y12; y13 ~~ .51*y13; y14 ~~ .51*y14; y15 ~~ .51*y15
y6 ~~ .2895*y6; y10 ~~ .2895*y10; y11 ~~ .2895*y11",
  # (the figure's arrows from x1 to F2 and F3 are -.50 and -.60: the assignment whose standardised values, -.55 and
  # -.35, and population RMSEAs match the paper)
  m3 = "
F1 =~ 1*y1 + 1*y2 + 1*y3 + 0.39*y4
F2 =~ 0.91*y4 + 1*y5 + 1.2*y6 + 0.53*y7
F3 =~ 0.95*y7 + 1*y8 + 1*y9 + 0.195*y6
F1 ~ 0.40*x1 + -0.40*x2 + -0.20*x3 + 0.20*x4
F2 ~ 1*F1 + -0.50*x1 + 0.25*x3
F3 ~ 1*F2 + -0.60*x1 + 0.35*x3
F1 ~~ .05*F1; F2 ~~ .11*F2; F3 ~~ .36*F3
x1 ~~ .25*x1; x2 ~~ .2*x2; x3 ~~ 1*x3; x4 ~~ 1*x4
x1 ~~ .11*x2; x1 ~~ .30*x3; x1 ~~ .15*x4; x2 ~~ .18*x3; x2 ~~ .18*x4; x3 ~~ .50*x4
y1 ~~ .11*y1; y2 ~~ .11*y2; y3 ~~ .11*y3; y4 ~~ .11*y4; y5 ~~ .22*y5; y6 ~~ .17*y6; y7 ~~ .36*y7; y8 ~~ .75*y8; y9 ~~ .75*y9"
)
# the estimated models, by specification (Chen et al.'s order of omission)
est <- function(model, level) {
  if (model == "m3") {
    cross <- level %in% c(0, 2); regs <- level %in% c(0, 1)
    return(paste0("F1 =~ y1 + y2 + y3", if (cross) " + y4", "\nF2 =~ y4 + y5 + y6", if (cross) " + y7",
      "\nF3 =~ y7 + y8 + y9", if (cross) " + y6", "\nF1 ~ x1 + x2 + x3 + x4\nF2 ~ F1", if (regs) " + x1 + x3",
      "\nF3 ~ F2", if (regs) " + x1 + x3"))
  }
  k <- if (model == "m1") 3 else 5
  ind <- function(j) paste0("y", (j - 1) * k + 1:k)
  cross <- if (model == "m1") list(c("F2", "y7"), c("F3", "y6"), c("F1", "y4")) else list(c("F2", "y11"), c("F3", "y10"), c("F1", "y6"))
  kept <- cross[seq_along(cross) > level]
  extra <- function(f) paste(vapply(Filter(function(x) x[1] == f, kept), function(x) paste(" +", x[2]), ""), collapse = "")
  paste0(sprintf("F%d =~ %s%s\n", 1:3, vapply(1:3, function(j) paste(ind(j), collapse = " + "), ""), vapply(paste0("F", 1:3), extra, "")), collapse = "") |>
    paste0("F2 ~ F1\nF3 ~ F2")
}
set.seed(2008)
for (m in names(pop)) {
  S <- cov2cor(lavInspect(sem(pop[[m]], do.fit = FALSE), "implied")$cov)
  rmsea <- sapply(0:3, function(l) {
    f <- sem(est(m, l), sample.cov = S, sample.nobs = 1e6, sample.cov.rescale = FALSE)
    sqrt(2 * fitMeasures(f, "fmin") / fitMeasures(f, "df"))
  })
  cat(m, "population RMSEA:", sprintf("%.4f", rmsea), "\n")
  X <- MASS::mvrnorm(400, rep(0, ncol(S)), S)
  write.csv(round(X, 6), sprintf("public/examples/montecarlo/chen2008-%s.csv", m), row.names = FALSE)
}
