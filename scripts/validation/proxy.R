# Native reference for the score proxies (src/engine/proxy.ts, src/engine/proxy.lavaan.test.ts): lavaan's factor
# score determinacies (lavInspect "fs.determinacy") and the sum score's correlation with each factor, from lavaan's
# own matrices, for the mobi satisfaction model with a correlated error (the glass box's test model).
# Run: R_LIBS=$HOME/.pls-studio-helper/library Rscript scripts/validation/proxy.R
suppressPackageStartupMessages({
  library(lavaan)
  library(jsonlite)
})
mobi <- read.csv("src/engine/__fixtures__/mobi.csv")
model <- "
Image =~ IMAG1 + IMAG2 + IMAG3 + IMAG4
Quality =~ PERQ1 + PERQ2 + PERQ3
Satisfaction =~ CUSA1 + CUSA2 + CUSA3
Satisfaction ~ Image + Quality
IMAG1 ~~ IMAG2
"
fit <- sem(model, data = mobi, estimator = "ML")
L <- lavInspect(fit, "est")$lambda
Phi <- lavInspect(fit, "cov.lv")
Sigma <- lavInspect(fit, "implied")$cov
Sigma <- Sigma[rownames(L), rownames(L)]
det <- lavInspect(fit, "fs.determinacy")
sum_score <- sapply(colnames(L), function(f) {
  w <- ifelse(L[, f] != 0, 1 / sqrt(diag(Sigma)), 0)
  sum(w * (L %*% Phi)[, f]) / sqrt(drop(t(w) %*% Sigma %*% w) * Phi[f, f])
})
out <- list(
  versions = list(lavaan = as.character(packageVersion("lavaan")), R = R.version.string),
  factors = colnames(L),
  determinacy = unname(det[colnames(L)]),
  sumScore = unname(sum_score)
)
writeLines(
  toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE),
  "src/engine/__fixtures__/proxy/reference.json"
)
print(out)
