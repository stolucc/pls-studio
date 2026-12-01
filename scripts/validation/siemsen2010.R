# Simulation check of the common method bias calculator (engine/cmvBias.ts) against Siemsen, Roth & Oliveira
# (2010), Organizational Research Methods 13(3): the paper's model simulated directly (latent variables and one
# method factor M standardised and uncorrelated; each measure its latent variable plus b M) with 2,000,000 cases a
# case, and the OLS estimates from the measures compared, in the test (src/engine/cmvBias.test.ts), with the
# probability limits the card computes. The cases are the paper's worked examples:
#  - bivariate, a1 = .3: b_Z = b_X = .69 (32% method variance); b_X = 1/3; b_Z = 1/3;
#  - two predictors, b = .69: C[X,Z] = C[Y,Z] = C[X,Y] = .3; C[X,Z] = .3, C[Y,Z] = C[X,Y] = .5;
#  - five uncorrelated predictors with r = .2 each, b = .69 (the K* = 1/r heuristic: no bias at K = 5);
#  - quadratic, b_X = .69: Z = .3 X + .2 X^2 + e;
#  - interaction, b_X = b_Y = .69, C[X,Y] = .3: Z = .3 X + .3 Y + .2 XY + e.
#   Rscript scripts/validation/siemsen2010.R
# Writes src/engine/__fixtures__/cmvBias/siemsen2010.json.

set.seed(2010)
n <- 2e6
latent <- function(sigma) MASS::mvrnorm(n, rep(0, ncol(sigma)), sigma)
# slopes of the true and of the measured regression for a linear model given the latent correlations
linear_case <- function(sigma, rz, b, bz) {
  k <- length(rz)
  beta <- solve(sigma, rz)
  x <- latent(sigma)
  z <- drop(x %*% beta) + rnorm(n, sd = sqrt(1 - sum(rz * beta)))
  m <- rnorm(n)
  xm <- x + outer(m, b)
  zm <- z + bz * m
  list(true = unname(coef(lm(z ~ x))[-1]), observed = unname(coef(lm(zm ~ xm))[-1]),
    r = if (k == 1) cor(xm[, 1], zm) else NULL)
}
b <- .69
one <- matrix(1)
eq <- function(k, r) { s <- matrix(r, k, k); diag(s) <- 1; s }
out <- list(
  n = n,
  bivariate = linear_case(one, .3, b, b),
  bivariate_bx = linear_case(one, .3, 1 / 3, b),
  bivariate_bz = linear_case(one, .3, b, 1 / 3),
  trivariate = linear_case(eq(2, .3), c(.3, .3), c(b, b), b),
  trivariate_unequal = linear_case(eq(2, .5), c(.3, .5), c(b, b), b),
  five = linear_case(diag(5), rep(.2, 5), rep(b, 5), b)
)

x <- rnorm(n); m <- rnorm(n)
z <- .3 * x + .2 * x^2 + rnorm(n)
xm <- x + b * m; zm <- z + b * m
out$quadratic <- list(true = unname(coef(lm(z ~ x + I(x^2)))[3]), observed = unname(coef(lm(zm ~ xm + I(xm^2)))[3]))

xy <- latent(eq(2, .3)); m <- rnorm(n)
z <- .3 * xy[, 1] + .3 * xy[, 2] + .2 * xy[, 1] * xy[, 2] + rnorm(n)
xm <- xy[, 1] + b * m; ym <- xy[, 2] + b * m; zm <- z + b * m
out$interaction <- list(
  true = unname(coef(lm(z ~ xy[, 1] * xy[, 2]))[4]),
  observed = unname(coef(lm(zm ~ xm * ym))[4])
)

dir.create("src/engine/__fixtures__/cmvBias", showWarnings = FALSE)
writeLines(
  jsonlite::toJSON(c(out, list(R = as.character(getRversion()))), auto_unbox = TRUE, digits = NA, pretty = TRUE),
  "src/engine/__fixtures__/cmvBias/siemsen2010.json"
)
str(out)
