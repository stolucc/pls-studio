# Reference for a single-group model on several groups' covariance matrices: the pooled within-group
# matrix (weights n_g - 1, divisor N - G) fitted with N - G degrees of freedom, as Muthen (1994) and
# Stapleton (in Hancock & Mueller 2013) treat it: lavaan's likelihood = "wishart" with
# sample.nobs = N - G + 1, so that chi-square and standard errors use N - G. The groups' matrices are
# those of src/engine/__fixtures__/pooledWithin.ts (simulated, four groups of 30, 40, 50 and 60, each
# its own means; the matrices rounded to 4 decimals).
#   R_LIBS=/path/to/lib Rscript scripts/validation/pooled_within.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(lavaan)
})
set.seed(11)
ng <- c(30, 40, 50, 60)
G <- length(ng)
N <- sum(ng)
pop <- "f =~ 1*x1 + 0.8*x2 + 0.7*x3 + 0.6*x4; f ~~ 1*f; x1 ~~ 0.5*x1; x2 ~~ 0.6*x2; x3 ~~ 0.7*x3; x4 ~~ 0.8*x4"
S_g <- lapply(ng, function(n) round(cov(simulateData(pop, sample.nobs = n) + rnorm(4)), 4))
Spw <- Reduce(`+`, Map(function(S, n) (n - 1) * S, S_g, ng)) / (N - G)
fit <- cfa("f =~ x1 + x2 + x3 + x4", sample.cov = Spw, sample.nobs = N - G + 1, likelihood = "wishart")
pe <- parameterEstimates(fit)
pe <- pe[pe$se > 0, ]
out <- list(
  lavaan = as.character(packageVersion("lavaan")),
  groups = lapply(seq_len(G), function(g) list(label = paste0("G", g), n = ng[g], S = unname(S_g[[g]]))),
  fit = as.list(fitMeasures(fit, c("chisq", "df", "cfi", "tli", "rmsea", "srmr", "logl", "aic", "bic"))),
  estimates = lapply(seq_len(nrow(pe)), function(i) list(lhs = pe$lhs[i], op = pe$op[i], rhs = pe$rhs[i], est = pe$est[i], se = pe$se[i]))
)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/pooledWithin/reference.json")
cat("written\n")
