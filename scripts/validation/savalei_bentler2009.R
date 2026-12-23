# Savalei & Bentler (2009), "A two-stage approach to missing data: Theory and application to auxiliary
# variables", Structural Equation Modeling 16, 477-497, computed from the paper's equations without lavaan:
#   Stage 1: saturated ML means and covariances by EM (their Eq. 1), with any auxiliary variables;
#   A: observed information of the saturated model (Eq. 5; here the numerical Hessian of Eq. 1), and with
#      auxiliary variables the block for the model's variables, A_beta.gamma (Eqs. 11-12);
#   Stage 2: the CFA fitted to the EM moments by the ML fit function (Eq. 2);
#   standard errors by the sandwich of Eq. 6 / Eq. 13, scaled statistic Eq. 9, residual-based statistic
#   Eq. 8 / Eq. 14.
# The complete-data information H of Eq. 7 is evaluated at the EM (saturated) covariance matrix, as lavaan
# does; the paper does not say where (the model-implied matrix gives standard errors about 2% larger here).
# Data: the Holzinger-Swineford CFA with 30 values per item removed (seed 1; as missing_twostage.R), and age
# (ageyr + agemo / 12) as an auxiliary variable.
# Writes src/engine/__fixtures__/missing/savalei2009.json for src/rengine/missingTwoStage.webr.test.ts.
# Run: Rscript scripts/validation/savalei_bentler2009.R (needs lavaan for the data only, numDeriv, matrixcalc).
suppressPackageStartupMessages(library(jsonlite))
hs <- lavaan::HolzingerSwineford1939
d <- hs[paste0("x", 1:9)]
set.seed(1)
for (v in names(d)) d[[v]][sample(nrow(d), 30)] <- NA
age <- hs$ageyr + hs$agemo / 12

two_stage <- function(X, pm) {
  X <- as.matrix(X)
  n <- nrow(X)
  p <- ncol(X)
  vech <- function(M) M[lower.tri(M, diag = TRUE)]
  unvech <- function(v, k) {
    M <- matrix(0, k, k)
    M[lower.tri(M, diag = TRUE)] <- v
    M + t(M) - diag(diag(M))
  }
  pats <- split(seq_len(n), apply(is.na(X), 1, paste, collapse = ""))
  # ---- Stage 1: EM
  mu <- colMeans(X, na.rm = TRUE)
  S <- diag(apply(X, 2, var, na.rm = TRUE))
  for (it in 1:10000) {
    T1 <- rep(0, p)
    T2 <- matrix(0, p, p)
    for (rows in pats) {
      o <- !is.na(X[rows[1], ])
      m <- !o
      Xo <- X[rows, o, drop = FALSE]
      if (any(m)) {
        B <- S[m, o, drop = FALSE] %*% solve(S[o, o])
        C <- S[m, m] - B %*% S[o, m]
        for (r in seq_along(rows)) {
          x <- numeric(p)
          x[o] <- Xo[r, ]
          x[m] <- mu[m] + B %*% (Xo[r, ] - mu[o])
          cc <- matrix(0, p, p)
          cc[m, m] <- C
          T1 <- T1 + x
          T2 <- T2 + x %o% x + cc
        }
      } else {
        T1 <- T1 + colSums(Xo)
        T2 <- T2 + crossprod(Xo)
      }
    }
    mu1 <- T1 / n
    S1 <- T2 / n - mu1 %o% mu1
    done <- max(abs(mu1 - mu), abs(S1 - S)) < 1e-13
    mu <- mu1
    S <- S1
    if (done) break
  }
  loglik <- function(beta) {
    Sg <- unvech(beta[seq_len(p * (p + 1) / 2)], p)
    mm <- tail(beta, p)
    ll <- 0
    for (rows in pats) {
      o <- !is.na(X[rows[1], ])
      So <- Sg[o, o, drop = FALSE]
      R <- sweep(X[rows, o, drop = FALSE], 2, mm[o])
      ll <- ll - 0.5 * length(rows) * as.numeric(determinant(So)$modulus) - 0.5 * sum((R %*% solve(So)) * R)
    }
    ll
  }
  Abig <- -numDeriv::hessian(loglik, c(vech(S), mu)) / n
  idx <- matrix(0, p, p)
  idx[lower.tri(idx, diag = TRUE)] <- seq_len(p * (p + 1) / 2)
  idx <- idx + t(idx) - diag(diag(idx))
  keep <- c(idx[1:pm, 1:pm][lower.tri(diag(pm), diag = TRUE)], p * (p + 1) / 2 + 1:pm)
  A <- solve(solve(Abig)[keep, keep]) # Eq. 12 (A itself without auxiliary variables)
  mu <- mu[1:pm]
  S <- S[1:pm, 1:pm]
  p <- pm
  beta_hat <- c(vech(S), mu)
  # ---- Stage 2: three-factor CFA, first loadings fixed at 1, free intercepts
  fac <- rep(1:3, each = 3)
  implied <- function(th) {
    L <- matrix(0, p, 3)
    L[cbind(1:p, fac)] <- c(1, th[1:2], 1, th[3:4], 1, th[5:6])
    Phi <- matrix(c(th[7], th[10], th[11], th[10], th[8], th[12], th[11], th[12], th[9]), 3)
    c(vech(L %*% Phi %*% t(L) + diag(th[13:21])), th[22:30])
  }
  Fml <- function(th) {
    b <- implied(th)
    Sg <- unvech(b[1:45], p)
    if (any(eigen(Sg, TRUE, TRUE)$values <= 0)) {
      return(1e10)
    }
    Si <- solve(Sg)
    dm <- mu - b[46:54]
    sum(diag(S %*% Si)) - as.numeric(determinant(S %*% Si)$modulus) + as.numeric(t(dm) %*% Si %*% dm) - p
  }
  th <- c(rep(1, 6), diag(S)[c(1, 4, 7)] / 2, 0.1, 0.1, 0.1, diag(S) / 2, mu)
  for (k in 1:3) th <- optim(th, Fml, method = "BFGS", control = list(maxit = 10000, reltol = 1e-16))$par
  Fmin <- Fml(th)
  D <- numDeriv::jacobian(implied, th)
  Si <- solve(S) # H of Eq. 7 at the EM covariance matrix
  dup <- matrixcalc::duplication.matrix(p)
  H <- matrix(0, 54, 54)
  H[1:45, 1:45] <- 0.5 * t(dup) %*% (Si %x% Si) %*% dup
  H[46:54, 46:54] <- Si
  DHD <- solve(t(D) %*% H %*% D)
  acov <- DHD %*% t(D) %*% H %*% solve(A) %*% H %*% D %*% DHD # Eq. 6 / 13
  df <- 54 - length(th)
  U <- H - H %*% D %*% DHD %*% t(D) %*% H
  cfac <- df / sum(diag(solve(A) %*% U)) # Eq. 9
  e <- beta_hat - implied(th)
  Tres <- n * as.numeric(t(e) %*% (A - A %*% D %*% solve(t(D) %*% A %*% D) %*% t(D) %*% A) %*% e) # Eq. 8 / 14
  list(
    iterations = it, chisq = n * Fmin, df = df, scaled = cfac * n * Fmin, tres = Tres,
    # the free loadings (x2, x3, x5, x6, x8, x9) and their standard errors
    loadings = th[1:6], se = sqrt(diag(acov) / n)[1:6]
  )
}
out <- list(
  versions = list(R = R.version.string, numDeriv = as.character(packageVersion("numDeriv"))),
  age = age,
  twostage = two_stage(d, 9),
  aux = two_stage(cbind(d, age = age), 9)
)
writeLines(toJSON(out, auto_unbox = TRUE, digits = NA), "src/engine/__fixtures__/missing/savalei2009.json")
str(out[c("twostage", "aux")])
