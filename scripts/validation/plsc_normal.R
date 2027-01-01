# Reference results for PLSc with interaction and quadratic terms under normal latent moments, from plain cSEM calls
# (independent of PLS Studio's code), on seminr's mobi data: csem(.disattenuate = TRUE, .normality = TRUE), the
# explanatory terms' covariances from the latent correlations (Dijkstra & Schermelleh-Engel 2014). Models whose
# explanatory constructs are all exogenous (cSEM's sequential approach requires it under normality).
#   Rscript scripts/validation/plsc_normal.R
suppressPackageStartupMessages({
  library(cSEM)
  library(jsonlite)
})
d <- read.csv("src/engine/__fixtures__/mobi.csv")
M <- c(
  EXPE = "EXPE =~ CUEX1 + CUEX2 + CUEX3", QUAL = "QUAL =~ PERQ1 + PERQ2 + PERQ3 + PERQ4 + PERQ5 + PERQ6 + PERQ7",
  VAL = "VAL =~ PERV1 + PERV2", SAT = "SAT =~ CUSA1 + CUSA2 + CUSA3"
)
fit <- function(structural) {
  used <- names(M)[vapply(names(M), function(k) grepl(k, structural), TRUE)]
  f <- csem(
    d,
    paste(c(M[used], structural), collapse = "\n"),
    .disattenuate = TRUE,
    .normality = TRUE,
    .PLS_weight_scheme_inner = "path",
    .tolerance = 1e-7,
    .iter_max = 300
  )
  P <- f$Estimates$Path_estimates
  list(
    paths = lapply(setNames(seq_len(nrow(P)), rownames(P)), function(i) as.list(P[i, ])),
    r2 = as.list(f$Estimates$R2)
  )
}
out <- list(
  moderation = fit("SAT ~ EXPE + QUAL + EXPE.QUAL"),
  twoMod = fit("SAT ~ EXPE + QUAL + VAL + EXPE.QUAL + EXPE.VAL"),
  quadratic = fit("SAT ~ QUAL + QUAL.QUAL"),
  threeWay = fit("SAT ~ EXPE + QUAL + VAL + EXPE.QUAL + EXPE.VAL + QUAL.VAL + EXPE.QUAL.VAL"),
  cSEM = as.character(packageVersion("cSEM"))
)
writeLines(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/plsc_nonlinear/normal.json")
