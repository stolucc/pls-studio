# Reference for the GLMM card's nbinom1 family (src/rengine/glmmNb1.webr.test.ts), independent of glmmTMB: the
# random-intercept negative binomial with linear variance mu (1 + alpha) (NB1; glmmTMB's nbinom1, gamlss's NBII)
# fitted by maximum likelihood with its marginal likelihood integrated numerically, by adaptive Gauss-Hermite
# quadrature with 60 points per cluster (centred at each cluster's mode, scaled by its curvature), maximised by
# BFGS from glmmTMB's solution. Data: Thall & Vail's epilepsy counts (MASS::epil, 59 patients, 4 visits), the
# predictors of Breslow & Clayton's (1993) model II: lbase, treatment, their product, lage and V4. glmmTMB uses
# the Laplace approximation, so its estimates differ from these by the approximation's error (about .005).
# gamlss.mx's gamlssNP(family = NBII, mixture = "gq"), the other implementation of this model, is no reference:
# archived on CRAN, it stops at a lower log-likelihood (-635.61 against -634.43 here) with warnings, and fails with
# 40 points. Writes the data (epil.csv) and the estimates (nb1Exact.json).
#   R_LIBS_USER=~/.pls-studio-helper/library Rscript scripts/validation/glmmNb1Exact.R
suppressPackageStartupMessages({
  library(MASS)
  library(glmmTMB)
  library(jsonlite)
})
out <- file.path("src", "engine", "__fixtures__", "glmm")
data(epil, package = "MASS")
d <- data.frame(
  y = epil$y,
  subject = epil$subject,
  lbase = epil$lbase,
  treat = as.integer(epil$trt == "progabide"),
  lage = epil$lage,
  V4 = epil$V4
)
d$lbase_treat <- d$lbase * d$treat
write.csv(d, file.path(out, "epil.csv"), row.names = FALSE)

X <- model.matrix(~ lbase + treat + lbase_treat + lage + V4, d)
y <- d$y
groups <- split(seq_len(nrow(d)), d$subject)

# Gauss-Hermite nodes and weights for the weight function exp(-x^2) (Golub-Welsch).
gauss_hermite <- function(n) {
  J <- matrix(0, n, n)
  off <- sqrt(seq_len(n - 1) / 2)
  J[cbind(1:(n - 1), 2:n)] <- off
  J[cbind(2:n, 1:(n - 1))] <- off
  e <- eigen(J, symmetric = TRUE)
  list(nodes = e$values, weights = sqrt(pi) * e$vectors[1, ]^2)
}
gh <- gauss_hermite(60)

# NB1 log density: size mu / alpha gives variance mu (1 + alpha).
dnb1 <- function(y, mu, alpha) dnbinom(y, size = mu / alpha, mu = mu, log = TRUE)

# Minus the marginal log-likelihood; par = (beta, log alpha, log sd of the random intercept).
negll <- function(par) {
  p <- ncol(X)
  b <- par[1:p]
  alpha <- exp(par[p + 1])
  s <- exp(par[p + 2])
  eta <- drop(X %*% b)
  total <- 0
  for (g in groups) {
    h <- function(u) sum(dnb1(y[g], exp(eta[g] + u), alpha)) + dnorm(u, 0, s, log = TRUE)
    mode <- optimize(h, c(-6 * s - 3, 6 * s + 3), maximum = TRUE)$maximum
    e <- 1e-4
    curvature <- -(h(mode + e) - 2 * h(mode) + h(mode - e)) / e^2
    scale <- 1 / sqrt(max(curvature, 1e-8))
    u <- mode + sqrt(2) * scale * gh$nodes
    v <- vapply(u, h, numeric(1)) + gh$nodes^2
    top <- max(v)
    total <- total + log(sqrt(2) * scale) + top + log(sum(gh$weights * exp(v - top)))
  }
  -total
}

tmb <- glmmTMB(y ~ lbase + treat + lbase_treat + lage + V4 + (1 | subject), data = d, family = nbinom1())
start <- c(fixef(tmb)$cond, log(sigma(tmb)), log(sqrt(VarCorr(tmb)$cond$subject[1])))
fit <- optim(start, negll, method = "BFGS", control = list(reltol = 1e-12, maxit = 500))
stopifnot(fit$convergence == 0)
p <- ncol(X)
ref <- list(
  names = colnames(X),
  beta = unname(fit$par[1:p]),
  alpha = exp(fit$par[p + 1]),
  sd = exp(fit$par[p + 2]),
  logLik = -fit$value,
  glmmTMB = list(beta = unname(fixef(tmb)$cond), alpha = sigma(tmb), logLik = as.numeric(logLik(tmb)))
)
writeLines(toJSON(ref, digits = NA, auto_unbox = TRUE, pretty = TRUE), file.path(out, "nb1Exact.json"))
