# Reference results for the MNLFA card for continuous items (analyses/mnlfaContinuous.tsx, R ps_mnlfa_continuous) on
# its example (cards/invariance.ts: kolbe2024-ds14-mnlfa), by another engine: OpenMx with definition variables, the
# models of Kolbe, Molenaar, Jak & Jorgensen (2024) written out as their OpenMx script writes them (moderated
# intercepts, loadings and residual variances; factor means, variances and the correlation by Fisher's z). Kolbe et
# al.'s steps: configural and scalar, the 14 all-but-one models, the anchors-only model and its 10 anchors-plus-one
# models, the final model with its standard errors. DS14 (mokken) as the app ships it, Si1 and Si3 reversed, Age
# standardised. Needs OpenMx (in the desktop helper's library); about 20 minutes:
#   R_LIBS=~/.pls-studio-helper/library Rscript scripts/validation/mnlfa_continuous.R
# Writes src/engine/__fixtures__/mnlfacont/reference.json.

suppressPackageStartupMessages({
  library(OpenMx)
  library(jsonlite)
})
d <- read.csv("public/examples/mnlfa/ds14.csv")
d$Si1 <- 4 - d$Si1raw
d$Si3 <- 4 - d$Si3raw
d$Age <- (d$Age - mean(d$Age)) / sd(d$Age)
items <- c("Si1", "Si3", "Si6", "Si8", "Si10", "Si11", "Si14", "Na2", "Na4", "Na5", "Na7", "Na9", "Na12", "Na13")
d <- d[, c("Male", "Age", items)]
nv <- length(items)
fac <- rep(1:2, each = 7)

# dif: items whose intercept and loading are moderated; impact: factor means and variances moderated
build <- function(name, dif, impact) {
  Lfree <- matrix(FALSE, nv, 2)
  Lfree[cbind(1:nv, fac)] <- TRUE
  CL <- matrix(FALSE, nv, 2)
  CL[cbind(1:nv, fac)] <- dif
  Lval <- matrix(0, nv, 2)
  Lval[cbind(1:nv, fac)] <- 1
  Hfree <- if (impact) c(TRUE, TRUE, TRUE, TRUE) else c(FALSE, TRUE, TRUE, FALSE)
  mxModel(
    name,
    mxMatrix("Full", 1, nv, free = TRUE, values = 1, name = "T0"),
    mxMatrix("Full", 1, nv, free = dif, values = 0, name = "B1"),
    mxMatrix("Full", 1, nv, free = dif, values = 0, name = "B2"),
    mxMatrix("Full", nv, 2, free = Lfree, values = Lval, name = "L0"),
    mxMatrix("Full", nv, 2, free = CL, values = 0, name = "C1"),
    mxMatrix("Full", nv, 2, free = CL, values = 0, name = "C2"),
    mxMatrix("Diag", nv, nv, free = TRUE, values = 1, name = "E0"),
    mxMatrix("Diag", nv, nv, free = TRUE, values = 0, name = "D1"),
    mxMatrix("Diag", nv, nv, free = TRUE, values = 0, name = "D2"),
    mxMatrix("Symm", 2, 2, free = c(FALSE, TRUE, TRUE, FALSE), values = c(1, 0, 0, 1), name = "P0"),
    mxMatrix("Symm", 2, 2, free = Hfree, values = 0, name = "H1"),
    mxMatrix("Symm", 2, 2, free = Hfree, values = 0, name = "H2"),
    mxMatrix("Full", 2, 1, free = FALSE, values = 0, name = "A0"),
    mxMatrix("Full", 2, 1, free = impact, values = 0, name = "G1"),
    mxMatrix("Full", 2, 1, free = impact, values = 0, name = "G2"),
    mxMatrix("Full", 1, 1, free = FALSE, labels = "data.Male", name = "Male"),
    mxMatrix("Full", 1, 1, free = FALSE, labels = "data.Age", name = "Age"),
    mxMatrix("Diag", 2, 2, free = FALSE, values = 1, name = "Ia"),
    mxMatrix("Full", 2, 2, free = FALSE, values = c(0, 1, 1, 0), name = "Ib"),
    mxAlgebra(T0 + B1 * Male + B2 * Age, name = "Tau"),
    mxAlgebra(L0 + C1 * Male + C2 * Age, name = "Lam"),
    mxAlgebra(E0 * exp(D1 * Male + D2 * Age), name = "Theta"),
    mxAlgebra(A0 + G1 * Male + G2 * Age, name = "Alpha"),
    mxAlgebra(P0 * exp(H1 * Male + H2 * Age), name = "Var"),
    mxAlgebra(tanh(P0 + H1 * Male + H2 * Age), name = "R"),
    mxAlgebra((Ia * sqrt(Var)) %*% R %*% (Ia * sqrt(Var)), name = "Cv"),
    mxAlgebra(Ia * Var + Ib * Cv, name = "Psi"),
    mxAlgebra(Lam %*% Psi %*% t(Lam) + Theta, name = "Sig"),
    mxAlgebra(Tau + t(Lam %*% Alpha), name = "Mu"),
    mxExpectationNormal(covariance = "Sig", means = "Mu", dimnames = items),
    mxFitFunctionML(),
    mxData(d, type = "raw")
  )
}
# (mxTryHard's random restarts can all error on a model; try again from new ones until one fit is valid)
set.seed(20241)
fit <- function(dif, impact, name = "m") {
  for (round in 1:5) {
    f <- mxTryHard(build(name, seq_len(nv) %in% dif, impact), silent = TRUE, extraTries = 5)
    if (is.numeric(f$output$minimum)) return(f)
  }
  stop("OpenMx found no valid fit for DIF in ", paste(dif, collapse = ", "))
}
ll <- function(f) -f$output$minimum / 2
npar <- function(f) length(omxGetParameters(f))
scalar <- fit(integer(0), TRUE)
configural <- fit(seq_len(nv), FALSE)
abo <- lapply(seq_len(nv), function(j) fit(j, TRUE))
anchors <- c(5, 6, 8, 9)
rest <- setdiff(seq_len(nv), anchors)
only <- fit(rest, TRUE)
apo <- lapply(rest, function(j) fit(setdiff(rest, j), TRUE))
final <- fit(c(7, 13), TRUE)
pe <- summary(final)$parameters
get <- function(m, i, j = 1) {
  # (a symmetric matrix's free entry is listed under one triangle: either)
  r <- pe[pe$matrix == m & ((pe$row == i & pe$col == j) | (pe$row == j & pe$col == i)), ]
  if (!nrow(r)) return(c(NA, NA))
  c(r$Estimate, r$Std.Error)
}
# The final model's parameters in the card's terms (lth0 = log E0; E0's SE kept on its own scale)
out <- list(
  OpenMx = as.character(packageVersion("OpenMx")),
  n = nrow(d),
  scalar = list(logLik = ll(scalar), npar = npar(scalar)),
  configural = list(logLik = ll(configural), npar = npar(configural)),
  allButOne = vapply(abo, function(f) 2 * (ll(f) - ll(scalar)), 0),
  anchorsOnly = list(logLik = ll(only), npar = npar(only)),
  anchorsPlusOne = vapply(apo, function(f) 2 * (ll(only) - ll(f)), 0),
  final = list(
    logLik = ll(final),
    npar = npar(final),
    intercept = t(sapply(1:nv, function(j) get("T0", 1, j))),
    loading = t(sapply(1:nv, function(j) get("L0", j, fac[j]))),
    residual = t(sapply(1:nv, function(j) get("E0", j, j))),
    residualMale = t(sapply(1:nv, function(j) get("D1", j, j))),
    residualAge = t(sapply(1:nv, function(j) get("D2", j, j))),
    difIntercept = rbind(get("B1", 1, 7), get("B2", 1, 7), get("B1", 1, 13), get("B2", 1, 13)),
    difLoading = rbind(get("C1", 7, 1), get("C2", 7, 1), get("C1", 13, 2), get("C2", 13, 2)),
    mean = rbind(get("G1", 1), get("G2", 1), get("G1", 2), get("G2", 2)),
    variance = rbind(get("H1", 1, 1), get("H2", 1, 1), get("H1", 2, 2), get("H2", 2, 2)),
    correlation = rbind(get("P0", 2, 1), get("H1", 2, 1), get("H2", 2, 1))
  )
)
write_json(out, "src/engine/__fixtures__/mnlfacont/reference.json", digits = NA, auto_unbox = TRUE, pretty = TRUE,
  na = "null")
cat("written\n")
