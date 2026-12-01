# The common-method-variance example's data (cards/validity.ts, cmv-survey): a simulated single-source survey of
# four constructs, four items each, after the design of Richardson, Simmering & Sturman (2009) but with the method
# acting on the items, as a response style would: every item loads .4 on one method factor (16% of its variance;
# noncongeneric, equal method effects in Williams et al.'s sense). The items differ in reliability (trait variance
# .4, .5, .6, .7). Satisfaction, Commitment and Turnover intention correlate .4, .3 and .1; the marker (Lindell &
# Whitney's ideal marker, a construct unrelated to the others, answered on the same form) correlates 0 with all
# three. 300 respondents, seed 2009.
# (A method factor that scales each construct's true score instead, as in Richardson et al., loads every item in
# proportion to its trait loading: that is indistinguishable from larger construct correlations, and the
# unmeasured-method-factor model has no unique solution.)
#   Rscript scripts/validation/methodVarianceSample.R
# Writes public/examples/tests/cmv-survey.csv.

set.seed(2009)
n <- 300
trait <- c(0.4, 0.5, 0.6, 0.7)  # each item's trait variance
m <- 0.4  # every item's method loading
phi <- matrix(c(
  1, 0.4, 0.3, 0,
  0.4, 1, 0.1, 0,
  0.3, 0.1, 1, 0,
  0, 0, 0, 1
), 4)
traits <- MASS::mvrnorm(n, rep(0, 4), phi)
method <- rnorm(n)
items <- function(k) {
  sapply(1:4, function(i) {
    round(sqrt(trait[i]) * traits[, k] + m * method + rnorm(n, sd = sqrt(1 - trait[i] - m^2)), 3)
  })
}
d <- as.data.frame(do.call(cbind, lapply(1:4, items)))
names(d) <- c(paste0("sat", 1:4), paste0("com", 1:4), paste0("tov", 1:4), paste0("blue", 1:4))
write.csv(d, "public/examples/tests/cmv-survey.csv", row.names = FALSE)
