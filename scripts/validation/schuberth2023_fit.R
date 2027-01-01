# Reference values for src/examples/schuberth2023.test.ts and src/rengine/plsFitIndices.webr.test.ts: cSEM's
# SRMR, d_G (log10), NFI and GFI (ML, ULS, GLS) of the chain eta1 -> eta2 -> eta3 on data with exactly the population
# correlation matrices of Schuberth, Rademaker & Henseler (2023), Figure 1. Printed only (the tests pin the values).
#   R_LIBS=<library with cSEM and MASS> Rscript scripts/validation/schuberth2023_fit.R
suppressPackageStartupMessages({ library(cSEM); library(MASS) })
R <- list(matrix(c(1,.5,.5,.5,1,.5,.5,.5,1),3), matrix(c(1,.25,.4,.25,1,.16,.4,.16,1),3), matrix(c(1,.2,0,.2,1,.4,0,.4,1),3))
W <- list(c(.6,.4,.2), c(.4,.5,.5), c(.3,.5,.6))
sigma <- function(eta) {
  S <- matrix(0, 9, 9)
  for (a in 1:3) for (b in 1:3) {
    ia <- (a - 1) * 3 + 1:3; ib <- (b - 1) * 3 + 1:3
    S[ia, ib] <- if (a == b) R[[a]] else (R[[a]] %*% W[[a]]) %*% t(R[[b]] %*% W[[b]]) * eta[a, b]
  }
  S
}
scen <- list(s1 = matrix(c(1,.5,.3,.5,1,.6,.3,.6,1),3), s2 = matrix(c(1,.5,.7,.5,1,.8,.7,.8,1),3), s3 = matrix(c(1,.5,.6,.5,1,.3,.6,.3,1),3))
nm <- c(paste0("x1", 1:3), paste0("x2", 1:3), paste0("x3", 1:3))
model <- "eta1 <~ x11 + x12 + x13\neta2 <~ x21 + x22 + x23\neta3 <~ x31 + x32 + x33\neta2 ~ eta1\neta3 ~ eta2"
set.seed(1)
for (k in names(scen)) {
  S <- sigma(scen[[k]]); dimnames(S) <- list(nm, nm)
  d <- as.data.frame(mvrnorm(2000, rep(0, 9), S, empirical = TRUE))
  f <- csem(d, model)
  cat(k, "SRMR", round(calculateSRMR(f), 4), "dG", round(calculateDG(f), 4), "NFI", round(calculateNFI(f), 4),
      "GFI(ML)", round(calculateGFI(f), 4), "GFI(ULS)", round(calculateGFI(f, .type_gfi = "ULS"), 4),
      "GFI(GLS)", round(calculateGFI(f, .type_gfi = "GLS"), 4), "DML", round(calculateDML(f), 4), "\n")
}
cat(as.character(packageVersion("cSEM")), "\n")
