# Reference for principal axis factoring (src/rengine/efa.webr.test.ts): psych::fa(fm = "pa") on the 25 Big Five
# items (bfi, 5 factors, promax), called directly; loadings, communalities, factor correlations and fit.
#   R_LIBS_USER=~/.pls-studio-helper/library Rscript scripts/validation/efa_pa.R
suppressPackageStartupMessages({
  library(jsonlite)
  library(psych)
  library(GPArotation)
})
# (bfi has missing values: the fit statistics take the harmonic mean of the pairwise sample sizes as N, as the
# app does with pairwise deletion, rather than psych's default of all rows; the solution does not depend on N)
b <- bfi[, 1:25]
np <- pairwiseCount(b)
pa <- fa(cor(b, use = "pairwise.complete.obs"), 5, n.obs = 1 / mean(1 / np[lower.tri(np)]), np.obs = np, fm = "pa", rotate = "promax")
out <- list(
  psych = as.character(packageVersion("psych")),
  loadings = unname(unclass(pa$loadings)),
  communality = unname(pa$communality),
  phi = unname(pa$Phi),
  rmsea = unname(pa$RMSEA[1]),
  tli = pa$TLI
)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/efa/pa.json")
cat("written\n")
