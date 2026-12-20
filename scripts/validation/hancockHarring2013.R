# Data for Hancock, Harring & Lawrence (2013), "Using latent growth modeling to evaluate longitudinal change", in
# Hancock & Mueller (eds.), Structural Equation Modeling: A Second Course, 2nd ed., ch. 8: math proficiency of the
# same 1,000 girls in grades 9 to 12 (hypothetical data). The chapter prints the covariance matrix and the means
# (p. 317); public/examples/hancockharring/math-proficiency.csv holds 1,000 cases drawn so that these are the sample
# moments exactly (MASS::mvrnorm, empirical = TRUE), so a fit to the file is the fit to the printed moments.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/hancockHarring2013.R

suppressPackageStartupMessages(library(lavaan))
vars <- c("math9", "math10", "math11", "math12")
S <- lav_matrix_lower2full(c(
  204.11,
  139.20, 190.05,
  136.64, 135.19, 166.53,
  124.86, 130.32, 134.78, 159.87
))
dimnames(S) <- list(vars, vars)
m <- c(32.97, 36.14, 40.42, 43.75)
set.seed(2013)
d <- as.data.frame(MASS::mvrnorm(1000, m, S, empirical = TRUE))
names(d) <- vars
write.csv(round(d, 6), "public/examples/hancockharring/math-proficiency.csv", row.names = FALSE)
