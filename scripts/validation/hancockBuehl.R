# Reference for the second-order latent growth example (packages.ts: hancock-buehl-second-order-growth), Hancock &
# Buehl (2008), Journal of Modern Applied Statistical Methods 7(1), Example 2: self-concept of 228 girls in the
# NELS:88 study at grades 8, 10 and 12, four items (A, D, H, J) a grade, a first-order factor a grade and an intercept
# and a linear slope over the three factors. The model of the article's Appendix B (EQS): J the factors' scaling
# indicator (loading 1, intercept 0), the other loadings, intercepts and error variances equal over time, the
# first-order disturbance variances equal, each item's errors correlated over time.
#  1. Fitted to the article's correlations, standard deviations and means (Appendix B), as EQS fits them (N - 1),
#     against the article's Table 1 (full model).
#  2. The example's data: 228 cases drawn so that their means and covariance matrix are the article's exactly
#     (MASS::mvrnorm, empirical = TRUE), the same model fitted to the written file by ML (N), as the app fits it.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/hancockBuehl.R
# Writes public/examples/hancockbuehl/nels-self-concept.csv and src/engine/__fixtures__/hancockbuehl/reference.json.

suppressPackageStartupMessages({
  library(lavaan)
  library(jsonlite)
})

v <- c("a8", "d8", "h8", "j8", "a10", "d10", "h10", "j10", "a12", "d12", "h12", "j12")
# Appendix B: the lower triangle, row by row
lower <- c(
  1,
  .347, 1,
  .564, .291, 1,
  .245, .277, .188, 1,
  .375, .209, .223, .187, 1,
  .146, .228, .133, .126, .457, 1,
  .189, .182, .220, .108, .568, .450, 1,
  .240, .137, .111, .378, .432, .317, .311, 1,
  .284, .135, .190, .156, .331, .204, .280, .223, 1,
  .137, .237, .104, .089, .242, .245, .190, .164, .360, 1,
  .192, .125, .229, .066, .249, .193, .354, .168, .595, .479, 1,
  .138, .097, .109, .164, .088, .124, .178, .334, .428, .226, .338, 1
)
sds <- c(.57, .63, .64, .88, .59, .60, .66, .87, .61, .70, .68, .76)
means <- setNames(c(3.20, 3.30, 3.21, 2.67, 3.21, 3.28, 3.08, 2.71, 3.24, 3.32, 3.16, 2.88), v)
S <- lav_cor2cov(lav_getcov(lower, names = v), sds)

model <- "
SC8 =~ 1*j8 + la*a8 + ld*d8 + lh*h8
SC10 =~ 1*j10 + la*a10 + ld*d10 + lh*h10
SC12 =~ 1*j12 + la*a12 + ld*d12 + lh*h12
a8 ~ ta*1
a10 ~ ta*1
a12 ~ ta*1
d8 ~ td*1
d10 ~ td*1
d12 ~ td*1
h8 ~ th*1
h10 ~ th*1
h12 ~ th*1
j8 ~ 0*1
j10 ~ 0*1
j12 ~ 0*1
a8 ~~ ea*a8
a10 ~~ ea*a10
a12 ~~ ea*a12
d8 ~~ ed*d8
d10 ~~ ed*d10
d12 ~~ ed*d12
h8 ~~ eh*h8
h10 ~~ eh*h10
h12 ~~ eh*h12
j8 ~~ ej*j8
j10 ~~ ej*j10
j12 ~~ ej*j12
a8 ~~ a10 + a12
a10 ~~ a12
d8 ~~ d10 + d12
d10 ~~ d12
h8 ~~ h10 + h12
h10 ~~ h12
j8 ~~ j10 + j12
j10 ~~ j12
SC8 ~~ dz*SC8
SC10 ~~ dz*SC10
SC12 ~~ dz*SC12
SC8 ~ 0*1
SC10 ~ 0*1
SC12 ~ 0*1
Intercept =~ 1*SC8 + 1*SC10 + 1*SC12
Slope =~ 0*SC8 + 1*SC10 + 2*SC12
Intercept ~ 1
Slope ~ 1
Intercept ~~ Slope
"
summary_of <- function(fit) {
  pe <- parameterEstimates(fit)
  at <- function(lhs, op, rhs) pe[pe$lhs == lhs & pe$op == op & pe$rhs == rhs, ]
  one <- function(r) list(est = r$est, se = r$se, p = r$pvalue)
  c(
    as.list(fitMeasures(fit, c("chisq", "df", "cfi", "rmsea"))),
    list(
      kappaAlpha = one(at("Intercept", "~1", "")),
      kappaBeta = one(at("Slope", "~1", "")),
      psiAlpha = one(at("Intercept", "~~", "Intercept")),
      psiBeta = one(at("Slope", "~~", "Slope")),
      psiAlphaBeta = one(at("Intercept", "~~", "Slope"))
    )
  )
}

# 1. The article's moments, as EQS (N - 1)
article <- summary_of(sem(model, sample.cov = S, sample.mean = means, sample.nobs = 228, likelihood = "wishart"))

# 2. The example's data
set.seed(20080501)
x <- MASS::mvrnorm(228, means, S, empirical = TRUE)
d <- as.data.frame(round(x, 6))
dir.create("public/examples/hancockbuehl", showWarnings = FALSE)
write.csv(d, "public/examples/hancockbuehl/nels-self-concept.csv", row.names = FALSE)
d <- read.csv("public/examples/hancockbuehl/nels-self-concept.csv")
example <- summary_of(sem(model, data = d))

dir.create("src/engine/__fixtures__/hancockbuehl", showWarnings = FALSE)
out <- list(
  generated = format(Sys.time(), "%Y-%m-%d %H:%M:%S"),
  R = R.version.string,
  lavaan = as.character(packageVersion("lavaan")),
  # Hancock & Buehl (2008), Table 1, full model, as printed (* p < .05 for kappaAlpha and psiAlpha)
  printed = list(
    cfi = .969, rmsea = .039, kappaAlpha = 2.746, kappaBeta = .011, psiAlpha = .044, psiBeta = .006,
    psiAlphaBeta = .002
  ),
  article = article,
  example = example
)
write_json(out, "src/engine/__fixtures__/hancockbuehl/reference.json", digits = NA, auto_unbox = TRUE, pretty = TRUE)
show <- function(r) {
  cat(sprintf(
    "chisq %.3f df %d CFI %.3f RMSEA %.3f  kA %.3f (p %.3f) kB %.3f psiA %.3f (p %.3f) psiB %.3f psiAB %.3f\n",
    r$chisq, as.integer(r$df), r$cfi, r$rmsea, r$kappaAlpha$est, r$kappaAlpha$p, r$kappaBeta$est,
    r$psiAlpha$est, r$psiAlpha$p, r$psiBeta$est, r$psiAlphaBeta$est
  ))
}
show(article)
show(example)
