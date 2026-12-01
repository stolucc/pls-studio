# Kenny, Kaniskan & McCoach (2015), Sociological Methods & Research 44(3), the simulation study: correctly
# specified linear growth models with 1, 2, 3, 5, 10, 20 and 50 df, N = 50, 100, 200, 400, 600, 1000, 1,000
# replications a condition, ML (they used Mplus 5; here lavaan). Population: intercept mean .5, variance 1; slope
# mean 1, variance .2; their covariance .1; error variances .5; slope loadings 0, 1, 2, ... The models:
#  df 1: 3 waves; df 2: 3 waves, equal error variances, the wave-3 slope loading free; df 3: 3 waves, equal error
#  variances; df 5: 4 waves; df 10: 5 waves; df 20: 7 waves, the last three slope loadings free; df 50: 10 waves.
# The rate at which the RMSEA exceeds .10, .08 and .05, both as lavaan computes it (dividing by N, as Mplus) and
# with N - 1 (Kenny et al.'s Equation 1), compared in src/engine/rmseaSmallDf.test.ts with their Tables 1 and 2.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/kenny2015.R
# Writes src/engine/__fixtures__/rmseaSmallDf/kenny2015.json. About 10 minutes on 8 cores.

suppressPackageStartupMessages(library(lavaan))

design <- list(
  "1" = list(waves = 3, equal = FALSE, free = integer(0)),
  "2" = list(waves = 3, equal = TRUE, free = 3L),
  "3" = list(waves = 3, equal = TRUE, free = integer(0)),
  "5" = list(waves = 4, equal = FALSE, free = integer(0)),
  "10" = list(waves = 5, equal = FALSE, free = integer(0)),
  "20" = list(waves = 7, equal = FALSE, free = 5:7),
  "50" = list(waves = 10, equal = FALSE, free = integer(0))
)
syntax <- function(d) {
  t <- seq_len(d$waves) - 1
  x <- paste0("x", seq_len(d$waves))
  slope <- ifelse(seq_along(x) %in% d$free, paste0("NA*", x), paste0(t, "*", x))
  c(
    sprintf("i =~ %s", paste(paste0("1*", x), collapse = " + ")),
    sprintf("s =~ %s", paste(slope, collapse = " + ")),
    if (d$equal) sprintf("%s ~~ e*%s", x, x)
  )
}
moments <- function(d) {
  t <- seq_len(d$waves) - 1
  L <- cbind(1, t)
  phi <- matrix(c(1, .1, .1, .2), 2)
  list(mu = drop(L %*% c(.5, 1)), sigma = L %*% phi %*% t(L) + diag(.5, d$waves))
}
cutoffs <- c(.10, .08, .05)
cells <- expand.grid(df = names(design), n = c(50, 100, 200, 400, 600, 1000), stringsAsFactors = FALSE)
RNGkind("L'Ecuyer-CMRG")
set.seed(2015)
runs <- parallel::mclapply(seq_len(nrow(cells)), function(k) {
  d <- design[[cells$df[k]]]
  n <- cells$n[k]
  m <- moments(d)
  model <- paste(syntax(d), collapse = "\n")
  reps <- t(replicate(1000, {
    x <- as.data.frame(MASS::mvrnorm(n, m$mu, m$sigma))
    names(x) <- paste0("x", seq_len(d$waves))
    fit <- suppressWarnings(growth(model, data = x))
    fm <- fitMeasures(fit, c("chisq", "df", "rmsea"))
    c(fm, proper = isTRUE(suppressWarnings(lavInspect(fit, "post.check"))))
  }))
  stopifnot(all(reps[, "df"] == as.numeric(cells$df[k])))
  df <- reps[1, "df"]
  rmsea_n1 <- sqrt(pmax(reps[, "chisq"] - df, 0) / (df * (n - 1)))
  list(
    df = df, n = n,
    lavaan = sapply(cutoffs, function(c) mean(reps[, "rmsea"] > c)),
    n1 = sapply(cutoffs, function(c) mean(rmsea_n1 > c)),
    improper = mean(reps[, "proper"] == 0)
  )
}, mc.cores = 8, mc.set.seed = TRUE)
dir.create("src/engine/__fixtures__/rmseaSmallDf", showWarnings = FALSE)
writeLines(
  jsonlite::toJSON(list(cutoffs = cutoffs, replications = 1000, cells = runs, lavaan = as.character(packageVersion("lavaan"))),
    auto_unbox = TRUE, digits = NA, pretty = TRUE),
  "src/engine/__fixtures__/rmseaSmallDf/kenny2015.json"
)
for (r in runs) cat(sprintf("N %4d df %2d  lavaan %s  N-1 %s  improper %.3f\n", r$n, r$df,
  paste(sprintf("%.3f", r$lavaan), collapse = " "), paste(sprintf("%.3f", r$n1), collapse = " "), r$improper))
