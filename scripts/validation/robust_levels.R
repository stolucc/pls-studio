# Reference for the regression card's bootstrap with a categorical predictor whose rare levels are missing from
# some resamples (mtcars: mpg on wt and carb as a factor; carb 6 and 8 have one car each): boot::boot with the
# coefficients of every resample aligned to the full model's (NA where a level was not drawn) and boot.ci on them,
# seed 1234, 2000 resamples.
#   R_LIBS=/path/to/lib Rscript scripts/validation/robust_levels.R

suppressPackageStartupMessages({
  library(jsonlite)
  library(boot)
})
SEED <- 1234
B <- 2000
d <- data.frame(mpg = mtcars$mpg, wt = mtcars$wt, carb = mtcars$carb)
fit_data <- transform(d, carb = factor(carb))
full <- names(coef(lm(mpg ~ wt + carb, data = fit_data)))
set.seed(SEED)
bt <- boot(fit_data, function(x, i) unname(coef(lm(mpg ~ wt + carb, data = x[i, ]))[full]), R = B)
rows <- lapply(seq_along(full), function(j) {
  ci <- boot.ci(bt, conf = 0.95, type = c("perc", "bca"), index = j)
  list(
    term = full[j],
    estimate = bt$t0[j],
    se = sd(bt$t[, j], na.rm = TRUE),
    lacking = sum(is.na(bt$t[, j])),
    percLow = ci$percent[4],
    percHigh = ci$percent[5],
    bcaLow = ci$bca[4],
    bcaHigh = ci$bca[5]
  )
})
out <- list(
  resamples = B,
  seed = SEED,
  data = list(names = names(d), cols = unname(lapply(d, as.numeric))),
  rows = rows
)
write(toJSON(out, auto_unbox = TRUE, digits = NA, pretty = TRUE), "src/engine/__fixtures__/robust/levels.json")
cat("written; resamples lacking a level:", vapply(rows, `[[`, 0, "lacking"), "\n")
