# Reference output for PLS checks of the built-in engine (read by
# plsMissing.test.ts and plscAdmissible.test.ts). Run from the repo root:
#   Rscript scripts/validation/pls_checks.R
# 1. seminr with missing values: mean replacement (seminr's mean_replacement)
#    on mobi with 15 values deleted in each of five items.
# 2. cSEM's verify() on PLSc estimates of mobi (complete cases) with each
#    inner weighting scheme: [convergence, loading > 1, construct VCV not PSD,
#    reliability > 1, model-implied indicator VCV not PSD].
suppressMessages({
  library(seminr)
  library(cSEM)
  library(jsonlite)
})
out <- "src/engine/__fixtures__/plsChecks"
dir.create(out, showWarnings = FALSE)
versions <- list(
  seminr = as.character(packageVersion("seminr")), cSEM = as.character(packageVersion("cSEM")),
  R = paste(R.version$major, R.version$minor, sep = ".")
)
data(mobi)
set.seed(1)
d <- mobi
for (v in c("IMAG1", "CUEX2", "PERQ3", "CUSA1", "CUSL2")) d[sample(nrow(d), 15), v] <- NA
write.csv(d, file.path(out, "mobi_na.csv"), row.names = FALSE, na = "")

mm <- constructs(
  composite("Image", multi_items("IMAG", 1:5)),
  composite("Expectation", multi_items("CUEX", 1:3)),
  composite("Quality", multi_items("PERQ", 1:7)),
  composite("Satisfaction", multi_items("CUSA", 1:3)),
  composite("Loyalty", multi_items("CUSL", 1:3))
)
sm <- relationships(
  paths(from = "Image", to = c("Expectation", "Satisfaction", "Loyalty")),
  paths(from = "Expectation", to = c("Quality", "Satisfaction")),
  paths(from = "Quality", to = "Satisfaction"),
  paths(from = "Satisfaction", to = "Loyalty")
)
m <- estimate_pls(d, mm, sm, missing = mean_replacement, missing_value = NA)
s <- summary(m)
m2l <- function(M) lapply(seq_len(nrow(M)), function(i) setNames(as.list(unclass(M)[i, ]), colnames(M))) |> setNames(rownames(M))
write_json(
  list(
    paths = m2l(m$path_coef), weights = as.list(rowSums(m$outer_weights)),
    loadings = as.list(rowSums(m$outer_loadings)), rSquared = m2l(m$rSquared),
    reliability = m2l(s$reliability), iterations = m$iterations, n = nrow(d), versions = versions
  ),
  file.path(out, "seminr_mean_replacement.json"),
  digits = NA, auto_unbox = TRUE, pretty = TRUE
)

d2 <- d[complete.cases(d), ]
write.csv(d2, file.path(out, "mobi_cc.csv"), row.names = FALSE)
mod <- "
Image =~ IMAG1 + IMAG2 + IMAG3 + IMAG4 + IMAG5
Expectation =~ CUEX1 + CUEX2 + CUEX3
Quality =~ PERQ1 + PERQ2 + PERQ3 + PERQ4 + PERQ5 + PERQ6 + PERQ7
Satisfaction =~ CUSA1 + CUSA2 + CUSA3
Loyalty =~ CUSL1 + CUSL2 + CUSL3
Expectation ~ Image
Quality ~ Expectation
Satisfaction ~ Image + Expectation + Quality
Loyalty ~ Image + Satisfaction
"
res <- list()
for (sch in c("path", "factorial", "centroid")) {
  for (dis in c(TRUE, FALSE)) {
    r <- csem(d2, mod, .PLS_weight_scheme_inner = sch, .disattenuate = dis, .tolerance = 1e-10, .iter_max = 1000)
    res[[length(res) + 1]] <- list(
      scheme = sch, disattenuate = dis, verify = as.logical(unclass(verify(r))),
      minEigenConstructVCV = min(eigen(r$Estimates$Construct_VCV, symmetric = TRUE, only.values = TRUE)$values),
      minEigenImplied = min(eigen(fit(r, .saturated = FALSE, .type_vcv = "indicator"), symmetric = TRUE, only.values = TRUE)$values),
      maxLoading = max(abs(r$Estimates$Loading_estimates)), maxReliability = max(r$Estimates$Reliabilities)
    )
  }
}
write_json(list(cases = res, n = nrow(d2), versions = versions), file.path(out, "csem_verify.json"),
  digits = NA, auto_unbox = TRUE, pretty = TRUE)
print(t(sapply(res, function(x) c(x$scheme, x$disattenuate, x$verify))))
