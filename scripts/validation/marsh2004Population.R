# Population fit of Marsh, Hau & Wen's (2004) misspecified models (cards/model.ts: marsh-golden-m1/m2,
# marsh-complex-m1/m2): lavaan's ML fit to Hu & Bentler's population covariance matrices (N = 500,000, as the paper's
# estimated population values), with RMSEA, Mc and Gamma hat computed from three statistics: the ML χ², the
# reweighted least-squares χ² at the ML estimates (normal-theory WLS, LISREL's C2: N/2 tr[((S − Σ̂) Σ̂⁻¹)²]) and the
# GLS χ². The printed RMSEA (.046, .053, .068, .092) is the RLS one; the printed Mc and Gamma hat of the simple models
# are the ML ones; those of the complex models (.810/.950, .680/.910) match neither. Fan & Sivo (2005, Figure 2)
# give the complex models' population noncentrality at N = 100, 99 F0 = 40.68 and 75.11: the ML F0 here.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/marsh2004Population.R
suppressPackageStartupMessages(library(lavaan))
pop <- function(complex) {
  L <- matrix(0, 15, 3); L[1:5,1] <- L[6:10,2] <- L[11:15,3] <- c(.7,.7,.75,.8,.8)
  if (complex) { L[1,3] <- .7; L[4,2] <- .7; L[9,3] <- .7 }
  Phi <- matrix(c(1,.5,.4,.5,1,.3,.4,.3,1),3); C <- L %*% Phi %*% t(L)
  th <- 1 - diag(C); if (complex) th[c(1,4,9)] <- c(.51,.36,.36)
  S <- C + diag(th); nm <- paste0("x",1:15); dimnames(S) <- list(nm,nm); S }
base <- "F1 =~ x1+x2+x3+x4+x5\nF2 =~ x6+x7+x8+x9+x10\nF3 =~ x11+x12+x13+x14+x15"
models <- list(
  "simple M1"  = list(FALSE, paste(base, "F1 ~~ 0*F2", sep="\n"), c(rmsea=.046, mc=.900, gh=.973)),
  "simple M2"  = list(FALSE, paste(base, "F1 ~~ 0*F2\nF1 ~~ 0*F3", sep="\n"), c(rmsea=.053, mc=.867, gh=.963)),
  "complex M1" = list(TRUE, paste(base, "F2 =~ x4\nF3 =~ x9", sep="\n"), c(rmsea=.068, mc=.810, gh=.950)),
  "complex M2" = list(TRUE, paste(base, "F3 =~ x9", sep="\n"), c(rmsea=.092, mc=.680, gh=.910)))
N <- 500000; p <- 15
idx <- function(T, df) { d <- (T - df)/N; c(rmsea = sqrt(max(d,0)/df), mc = exp(-d/2), gh = p/(p + 2*d)) }
for (k in names(models)) {
  m <- models[[k]]; S <- pop(m[[1]])
  f <- cfa(m[[2]], sample.cov = S, sample.nobs = N); df <- fitMeasures(f, "df")
  Sig <- fitted(f)$cov; R <- S - Sig
  T_ml <- fitMeasures(f, "chisq")
  T_rls <- N/2 * sum(diag((R %*% solve(Sig)) %*% (R %*% solve(Sig))))   # RLS / NTWLS weight: model-implied

  g <- cfa(m[[2]], sample.cov = S, sample.nobs = N, estimator = "GLS"); T_gls <- fitMeasures(g, "chisq")
  cat(sprintf("%-10s printed  rmsea %.3f mc %.3f gh %.3f   99 F0 (ML) %.2f\n", k, m[[3]][1], m[[3]][2], m[[3]][3], 99 * T_ml / N))
  for (t in list(c("ML", T_ml), c("RLS/NTWLS", T_rls), c("GLS fit", T_gls))) {
    v <- idx(as.numeric(t[2]), df); cat(sprintf("   %-9s       rmsea %.4f mc %.4f gh %.4f\n", t[1], v[1], v[2], v[3])) }
}
