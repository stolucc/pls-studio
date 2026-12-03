# Native reference for the sum-score benchmark (src/engine/sumScores.ts): the mobi model fitted by cSEM with PLS
# (Mode A, path weighting) and with unit weights (.approach_weights = "unit": the sum of the
# standardised indicators, rescaled to unit variance), neither disattenuated, its paths, R² and the correlation of each construct's PLS
# score with its sum score.
# Run: R_LIBS=$HOME/.pls-studio-helper/library Rscript scripts/validation/sum_score_benchmark.R
suppressPackageStartupMessages({
  library(cSEM)
  library(jsonlite)
})
mobi <- read.csv("src/engine/__fixtures__/mobi.csv")
model <- "
EXPE ~ IMAG
QUAL ~ EXPE
VAL  ~ EXPE + QUAL
SAT  ~ IMAG + EXPE + QUAL + VAL
LOY  ~ IMAG + SAT
IMAG =~ IMAG1 + IMAG2 + IMAG3 + IMAG4 + IMAG5
EXPE =~ CUEX1 + CUEX2 + CUEX3
QUAL =~ PERQ1 + PERQ2 + PERQ3 + PERQ4 + PERQ5 + PERQ6 + PERQ7
VAL  =~ PERV1 + PERV2
SAT  =~ CUSA1 + CUSA2 + CUSA3
LOY  =~ CUSL1 + CUSL2 + CUSL3
"
pls <- csem(mobi, model, .disattenuate = FALSE)
unit <- csem(mobi, model, .approach_weights = "unit", .disattenuate = FALSE)
stopifnot(all(verify(pls) == FALSE), all(verify(unit) == FALSE))
paths <- function(fit) {
  P <- fit$Estimates$Path_estimates
  w <- which(P != 0, arr.ind = TRUE)
  data.frame(from = colnames(P)[w[, 2]], to = rownames(P)[w[, 1]], est = P[w])
}
pp <- paths(pls)
pu <- paths(unit)
stopifnot(identical(pp[, 1:2], pu[, 1:2]))
cons <- colnames(pls$Estimates$Construct_scores)
out <- list(
  versions = list(cSEM = as.character(packageVersion("cSEM")), R = R.version.string),
  paths = lapply(seq_len(nrow(pp)), function(i) list(from = pp$from[i], to = pp$to[i], pls = pp$est[i], sum = pu$est[i])),
  r2 = lapply(names(pls$Estimates$R2), function(k) list(construct = k, pls = unname(pls$Estimates$R2[k]), sum = unname(unit$Estimates$R2[k]))),
  agreement = lapply(cons, function(k) list(
    construct = k,
    r = cor(pls$Estimates$Construct_scores[, k], unit$Estimates$Construct_scores[, k])
  ))
)
writeLines(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/sumScores/reference.json")
print(pp); print(pu); print(sapply(out$agreement, function(a) round(a$r, 4)))
