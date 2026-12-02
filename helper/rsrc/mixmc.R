# Class enumeration Monte Carlo (Nylund, Asparouhov & Muthén 2007): data from a latent class population, models
# with a range of numbers of classes fitted to each sample, and what each criterion picks: the information criteria
# (AIC, BIC, sample-size adjusted BIC, CAIC), the naive chi-square difference test, the Vuong-Lo-Mendell-Rubin test
# (Mplus TECH11 and Vuong's original weights; Vermunt 2024), the adjusted Lo-Mendell-Rubin test and the bootstrap
# likelihood ratio test (Mplus TECH14 with its sequential stopping rule; Nylund et al. 2007, Appendix).
#
# Three model families, each fitted with s random starts run briefly and the f best continued (Mplus's STARTS = s f):
#   latent class models by EM: binary items (class-specific probabilities, Mplus's logit thresholds held within ±15)
#     or continuous items (class-specific means, variances equal across classes, no covariances: Mplus's default
#     latent profile model);
#   growth mixtures (linear growth over fixed time scores; growth factor means by class, their variances, covariance
#     and the residual variances equal across classes or not), by quasi-Newton on the log-likelihood;
#   factor mixtures of binary items (one normal factor, loadings and factor variance equal across classes, factor
#     mean 0, thresholds by class; Nylund et al.'s FMA), by EM over 31 rectangular integration points.

MIXMC_BOUND <- 15

mixmc_lse <- function(L) {
  m <- L[cbind(seq_len(nrow(L)), max.col(L, "first"))]
  m + log(rowSums(exp(L - m)))
}

# Per-case, per-class log-densities (n x K) of a fitted or starting model.
mixmc_logdens <- function(type, X, par) {
  if (type == "binary") {
    X %*% log(par$P) + (1 - X) %*% log(1 - par$P)
  } else {
    iv <- 1 / par$s2
    J <- ncol(X)
    const <- -0.5 * (J * log(2 * pi) + sum(log(par$s2)))
    q <- drop((X * X) %*% iv)
    const - 0.5 * (q - 2 * X %*% (par$M * iv) + rep(colSums(par$M * par$M * iv), each = nrow(X)))
  }
}

# (w: case weights, the frequencies of distinct response patterns; NULL: every case once)
mixmc_estep <- function(type, X, par, w = NULL) {
  L <- sweep(mixmc_logdens(type, X, par), 2, log(par$pi), "+")
  l <- mixmc_lse(L)
  list(ll = if (is.null(w)) sum(l) else sum(w * l), post = exp(L - l))
}

mixmc_mstep <- function(type, X, W, w = NULL) {
  if (!is.null(w)) W <- W * w
  n <- if (is.null(w)) nrow(X) else sum(w)
  Nk <- colSums(W)
  pi_k <- pmax(Nk / n, 1e-300)
  if (type == "binary") {
    lo <- stats::plogis(-MIXMC_BOUND)
    P <- sweep(crossprod(X, W), 2, pmax(Nk, 1e-300), "/")
    list(pi = pi_k, P = pmin(pmax(P, lo), 1 - lo))
  } else {
    M <- sweep(crossprod(X, W), 2, pmax(Nk, 1e-300), "/")
    xx <- if (is.null(w)) colSums(X * X) else colSums(X * X * w)
    s2 <- (xx - rowSums(M * M * rep(Nk, each = nrow(M)))) / n
    list(pi = pi_k, M = M, s2 = pmax(s2, 1e-8))
  }
}

mixmc_em <- function(type, X, par, iter, tol = 1e-9, w = NULL) {
  ll_old <- -Inf
  conv <- FALSE
  for (it in seq_len(iter)) {
    e <- mixmc_estep(type, X, par, w)
    if (!is.finite(e$ll)) break
    if (abs(e$ll - ll_old) < tol * (1 + abs(e$ll))) {
      conv <- TRUE
      break
    }
    ll_old <- e$ll
    par <- mixmc_mstep(type, X, e$post, w)
  }
  e <- mixmc_estep(type, X, par, w)
  list(par = par, ll = e$ll, post = e$post, converged = conv)
}

# Binary items: the distinct response patterns and their frequencies (EM on these is the same, and faster).
mixmc_patterns <- function(type, X) {
  if (type != "binary") return(list(X = X, w = NULL))
  key <- drop(X %*% 2^(seq_len(ncol(X)) - 1))
  u <- !duplicated(key)
  list(X = X[u, , drop = FALSE], w = as.numeric(table(factor(key, levels = key[u]))))
}

# A random start: logit thresholds (binary) or means (continuous) of the one-class solution perturbed by up to
# ±scale (Mplus perturbs its starting values; here on the logit scale and in standard deviations), equal classes.
mixmc_start <- function(type, X, K, scale) {
  J <- ncol(X)
  u <- matrix(stats::runif(J * K, -scale, scale), J, K)
  if (type == "binary") {
    m <- pmin(pmax(colMeans(X), 0.01), 0.99)
    list(pi = rep(1 / K, K), P = stats::plogis(stats::qlogis(m) + u))
  } else {
    m <- colMeans(X)
    s <- sqrt(pmax(colMeans(X * X) - m * m, 1e-8))
    list(pi = rep(1 / K, K), M = m + s * u, s2 = s * s)
  }
}

#' Fit a K-class model: `starts` random starts of 10 iterations, the `final` best continued to convergence (or,
#' with `init`, from those values alone). Returns the best solution and the log-likelihoods of the final runs.
mixmc_fit <- function(type, X, K, starts = 70L, final = 7L, init = NULL, maxit = 5000L) {
  n <- nrow(X)
  if (K == 1L) {
    par <- mixmc_mstep(type, X, matrix(1, n, 1))
    e <- mixmc_estep(type, X, par)
    return(list(K = 1L, par = par, ll = e$ll, post = e$post, converged = TRUE, lls = e$ll))
  }
  pt <- mixmc_patterns(type, X)
  cands <- if (!is.null(init)) {
    list(init)
  } else {
    stage <- lapply(seq_len(starts), function(s) mixmc_em(type, pt$X, mixmc_start(type, X, K, if (type == "binary") 2.5 else 1.5), 10L, w = pt$w))
    lls <- vapply(stage, function(r) if (is.finite(r$ll)) r$ll else -Inf, 0)
    lapply(stage[order(-lls)[seq_len(min(final, starts))]], function(r) r$par)
  }
  runs <- lapply(cands, function(p) mixmc_em(type, pt$X, p, maxit, w = pt$w))
  lls <- vapply(runs, function(r) if (is.finite(r$ll)) r$ll else -Inf, 0)
  ok <- vapply(runs, function(r) r$converged, TRUE)
  if (!any(ok)) {
    best <- runs[[which.max(lls)]]
    return(list(par = best$par, ll = best$ll, post = mixmc_estep(type, X, best$par)$post, K = K, converged = FALSE, lls = lls))
  }
  best <- runs[[which(ok)[which.max(lls[ok])]]]
  # (the posteriors of every case, for the scores)
  post <- mixmc_estep(type, X, best$par)$post
  list(par = best$par, ll = best$ll, post = post, K = K, converged = TRUE, lls = sort(lls[ok], decreasing = TRUE))
}

mixmc_npar <- function(type, J, K) if (type == "binary") J * K + K - 1 else J * K + J + K - 1

#' Per-case scores (n x q) of the free parameters: logit thresholds (binary, those held at ±15 left out) or means
#' and log variances (continuous), and the class logits against the last class.
mixmc_scores <- function(type, X, fit) {
  W <- fit$post
  K <- fit$K
  par <- fit$par
  cls <- if (K > 1) sweep(W[, -K, drop = FALSE], 2, par$pi[-K], "-") else NULL
  if (type == "binary") {
    free <- abs(stats::qlogis(par$P)) < MIXMC_BOUND - 1e-6
    S <- do.call(cbind, lapply(seq_len(K), function(k) W[, k] * sweep(X, 2, par$P[, k], "-")))
    cbind(S[, as.vector(free), drop = FALSE], cls)
  } else {
    iv <- 1 / par$s2
    S <- do.call(cbind, lapply(seq_len(K), function(k) W[, k] * sweep(sweep(X, 2, par$M[, k], "-"), 2, iv, "*")))
    V <- Reduce(`+`, lapply(seq_len(K), function(k) W[, k] * (sweep(sweep(X, 2, par$M[, k], "-")^2, 2, iv, "*") - 1) / 2))
    cbind(S, V, cls)
  }
}

# The free parameters as one vector and back (the parameterization of mixmc_scores).
mixmc_theta <- function(type, fit) {
  par <- fit$par
  K <- fit$K
  a <- if (K > 1) log(par$pi[-K] / par$pi[K]) else NULL
  if (type == "binary") {
    tau <- stats::qlogis(par$P)
    free <- abs(tau) < MIXMC_BOUND - 1e-6
    list(theta = c(tau[free], a), free = free)
  } else {
    list(theta = c(par$M, log(par$s2), a))
  }
}

mixmc_unpack <- function(type, fit, theta, free) {
  par <- fit$par
  K <- fit$K
  J <- nrow(if (type == "binary") par$P else par$M)
  if (type == "binary") {
    tau <- stats::qlogis(par$P)
    nf <- sum(free)
    tau[free] <- theta[seq_len(nf)]
    a <- theta[nf + seq_len(K - 1)]
    p <- list(P = stats::plogis(tau))
  } else {
    p <- list(M = matrix(theta[seq_len(J * K)], J, K), s2 = exp(theta[J * K + seq_len(J)]))
    a <- theta[J * K + J + seq_len(K - 1)]
  }
  e <- exp(c(a, 0))
  c(p, list(pi = e / sum(e)))
}

#' The Hessian (q x q) of the log-likelihood: central differences of the summed scores.
mixmc_hessian <- function(type, X, fit) {
  th <- mixmc_theta(type, fit)
  q <- length(th$theta)
  H <- matrix(0, q, q)
  grad <- function(t) {
    par <- mixmc_unpack(type, fit, t, th$free)
    e <- mixmc_estep(type, X, par)
    colSums(mixmc_scores(type, X, list(K = fit$K, par = par, post = e$post)))
  }
  for (j in seq_len(q)) {
    h <- 1e-4 * max(1, abs(th$theta[j]))
    tp <- th$theta
    tm <- th$theta
    tp[j] <- tp[j] + h
    tm[j] <- tm[j] - h
    H[, j] <- (grad(tp) - grad(tm)) / (2 * h)
  }
  (H + t(H)) / 2
}

#' P(Q > x) for Q a weighted sum of independent chi-square(1) variables (weights lambda, possibly negative): Imhof
#' (1961).
mixmc_imhof <- function(x, lambda) {
  lambda <- lambda[abs(lambda) > 1e-9 * max(abs(lambda))]
  if (!length(lambda)) return(as.numeric(x < 0))
  f <- function(u) {
    th <- 0.5 * colSums(atan(outer(lambda, u))) - 0.5 * x * u
    rho <- exp(colSums(log1p(outer(lambda^2, u^2))) / 4)
    v <- sin(th) / (u * rho)
    v[u == 0] <- 0.5 * (sum(lambda) - x)
    v
  }
  r <- tryCatch(stats::integrate(f, 0, Inf, subdivisions = 10000L, rel.tol = 1e-7)$value, error = function(e) NA_real_)
  min(max(0.5 + r / pi, 0), 1)
}

#' The Vuong-Lo-Mendell-Rubin test of the K-1 class model (h0) against the K class model (h1): the weights of the
#' weighted chi-square distribution of LR = 2 (ll1 - ll0) are the eigenvalues of Vuong's (1989) W, or of Mplus's,
#' which replaces minus the inverse Hessians by the robust (sandwich) covariance matrices (Vermunt 2024). The
#' adjusted test divides LR by 1 + 1 / ((p1 - p0) ln n) (Lo, Mendell & Rubin 2001) and uses the same distribution.
mixmc_vlmr <- function(model, X, h0, h1) {
  n <- nrow(X)
  S1 <- mixmc_scores_any(model, X, h1)
  S0 <- mixmc_scores_any(model, X, h0)
  A1 <- mixmc_hessian_any(model, X, h1)
  A0 <- mixmc_hessian_any(model, X, h0)
  B1 <- crossprod(S1)
  B0 <- crossprod(S0)
  B10 <- crossprod(S1, S0)
  ok <- all(is.finite(c(S1, S0, A1, A0)))
  A1i <- if (ok) tryCatch(solve(A1), error = function(e) NULL)
  A0i <- if (ok) tryCatch(solve(A0), error = function(e) NULL)
  lr <- 2 * (h1$ll - h0$ll)
  dp <- mixmc_npar_any(model, ncol(X), h1$K) - mixmc_npar_any(model, ncol(X), h0$K)
  adj <- lr / (1 + 1 / (dp * log(n)))
  if (is.null(A1i) || is.null(A0i)) {
    return(list(lr = lr, p = NA_real_, p_adj = NA_real_, p_vuong = NA_real_, mean = NA_real_, sd = NA_real_))
  }
  V1 <- A1i %*% B1 %*% A1i
  V0 <- A0i %*% B0 %*% A0i
  Wm <- rbind(cbind(B1 %*% V1, B10 %*% V0), cbind(-t(B10) %*% V1, -B0 %*% V0))
  Wv <- rbind(cbind(-B1 %*% A1i, -B10 %*% A0i), cbind(t(B10) %*% A1i, B0 %*% A0i))
  lm <- Re(eigen(Wm, only.values = TRUE)$values)
  lv <- Re(eigen(Wv, only.values = TRUE)$values)
  list(
    lr = lr,
    p = mixmc_imhof(lr, lm),
    p_adj = mixmc_imhof(adj, lm),
    p_vuong = mixmc_imhof(lr, lv),
    mean = sum(lm),
    sd = sqrt(2 * sum(lm^2))
  )
}

#' Data from a latent class population: class shares `pi`, and per item and class a probability (binary) or a
#' mean (continuous, variances `s2`).
mixmc_draw <- function(type, n, pop) {
  K <- length(pop$pi)
  cls <- sample.int(K, n, replace = TRUE, prob = pop$pi)
  if (type == "binary") {
    P <- t(pop$P[, cls, drop = FALSE])
    (matrix(stats::runif(length(P)), n) < P) * 1
  } else {
    M <- t(pop$M[, cls, drop = FALSE])
    M + matrix(stats::rnorm(length(M)), n) * rep(sqrt(pop$s2), each = n)
  }
}

# Mplus's sequential stopping rule (Nylund et al. 2007, Appendix): after b draws, stop when the estimated p value
# (draws with an LRT at least the observed, over b) reaches the upper point, or is at most the lower point (also
# when the observed LRT is s standard deviations above the draws' mean).
mixmc_blrt_upper <- function(b) {
  if (b >= 100) return(0)
  if (b <= 1) return(Inf)
  (if (b <= 3) 2 else if (b <= 9) 3 else if (b <= 17) 4 else if (b <= 26) 5 else 6) / b
}

#' The bootstrap likelihood ratio test of h0 (K-1 classes) against h1 (K): samples from the fitted h0, each fitted
#' with K-1 classes from h0's estimates and with K classes from `starts` random starts (Mplus's LRTSTARTS 0 0 20 5).
mixmc_blrt <- function(model, X, h0, h1, starts = 20L, final = 5L, max_draws = 100L) {
  obs <- 2 * (h1$ll - h0$ll)
  pop <- h0$par
  lrt <- numeric(0)
  repeat {
    Xb <- mixmc_draw_any(model, nrow(X), pop)
    f0 <- mixmc_fit_any(model, Xb, h0$K, init = if (h0$K > 1L) h0$par else NULL)
    f1 <- mixmc_fit_any(model, Xb, h1$K, starts, final)
    lrt <- c(lrt, max(2 * (f1$ll - f0$ll), 0))
    b <- length(lrt)
    p <- sum(lrt >= obs) / b
    if (p >= mixmc_blrt_upper(b) || b >= max_draws) break
    if ((b == 49 && p <= 0) || (b == 78 && p <= 1 / 78)) break
    if (b %in% c(5, 10, 20) && p <= 0) {
      s <- c(`5` = 20, `10` = 10, `20` = 5)[[as.character(b)]]
      sdv <- stats::sd(lrt)
      if (is.finite(sdv) && sdv > 0 && (obs - mean(lrt)) / sdv > s) break
    }
  }
  list(p = p, draws = b)
}

mixmc_entropy <- function(post) {
  K <- ncol(post)
  if (K == 1) return(NA_real_)
  1 + sum(post * log(pmax(post, 1e-300))) / (nrow(post) * log(K))
}

#' One replication: the models with classes in `ks` (each with its log-likelihood, number of parameters, entropy,
#' convergence); for each k whose k - 1 is fitted too, the tests of k-1 against k (naive chi-square, VLMR, adjusted LMR) and, while
#' `blrt_until` says so, the BLRT.
mixmc_replication <- function(model, X, ks, starts, final, blrt, blrt_min) {
  fits <- list()
  for (k in sort(unique(ks))) fits[[as.character(k)]] <- mixmc_fit_any(model, X, k, starts, final)
  J <- ncol(X)
  out <- lapply(ks, function(k) {
    f <- fits[[as.character(k)]]
    r <- list(
      k = k, ll = f$ll, npar = mixmc_npar_any(model, J, k), entropy = mixmc_entropy(f$post),
      en = -sum(f$post * log(pmax(f$post, 1e-300))), converged = f$converged, proper = if (is.null(f$proper)) TRUE else f$proper
    )
    if (!is.null(fits[[as.character(k - 1)]])) {
      h0 <- fits[[as.character(k - 1)]]
      v <- if (f$converged && h0$converged) tryCatch(mixmc_vlmr(model, X, h0, f), error = function(e) NULL)
      r$lr <- 2 * (f$ll - h0$ll)
      r$ncs <- stats::pchisq(max(r$lr, 0), r$npar - mixmc_npar_any(model, J, k - 1), lower.tail = FALSE)
      if (is.null(v)) v <- list(p = NA_real_, p_adj = NA_real_, p_vuong = NA_real_)
      r$lmr <- v$p
      r$almr <- v$p_adj
      r$vuong <- v$p_vuong
    }
    r
  })
  # The BLRT, k = 2, 3, ...: through blrt_min, then on until the first non-significant one
  if (blrt) {
    for (i in seq_along(out)) {
      k <- out[[i]]$k
      if (is.null(fits[[as.character(k - 1)]])) next
      b <- mixmc_blrt(model, X, fits[[as.character(k - 1)]], fits[[as.character(k)]])
      out[[i]]$blrt <- b$p
      out[[i]]$blrt_draws <- b$draws
      if (k >= blrt_min && b$p > 0.05) break
    }
  }
  out
}

# --- The model families: fit, number of parameters, per-case scores, Hessian and data, by model$type

mixmc_lca <- function(model) model$type %in% c("binary", "continuous")

mixmc_fit_any <- function(model, X, K, starts = 70L, final = 7L, init = NULL) {
  switch(model$type,
    growth = gmm_fit(model, X, K, starts, final, init),
    factor = fma_fit(model, X, K, starts, final, init),
    mixmc_fit(model$type, X, K, starts, final, init)
  )
}

mixmc_npar_any <- function(model, J, K) {
  switch(model$type,
    growth = length(gmm_layout(model, K)$names),
    factor = J * K + J + K - 1,
    mixmc_npar(model$type, J, K)
  )
}

mixmc_scores_any <- function(model, X, fit) {
  switch(model$type,
    growth = gmm_scores(model, X, fit$K, fit$theta),
    factor = fma_scores(model, X, fit$K, fit$theta),
    mixmc_scores(model$type, X, fit)
  )
}

# (the growth and factor mixtures: central differences of the summed analytic scores)
mixmc_hessian_any <- function(model, X, fit) {
  if (mixmc_lca(model)) return(mixmc_hessian(model$type, X, fit))
  sc <- if (model$type == "growth") gmm_scores else fma_scores
  th <- fit$theta
  q <- length(th)
  H <- matrix(0, q, q)
  for (j in seq_len(q)) {
    h <- 1e-5 * max(1, abs(th[j]))
    tp <- th
    tm <- th
    tp[j] <- tp[j] + h
    tm[j] <- tm[j] - h
    H[, j] <- (colSums(sc(model, X, fit$K, tp)) - colSums(sc(model, X, fit$K, tm))) / (2 * h)
  }
  (H + t(H)) / 2
}

mixmc_draw_any <- function(model, n, pop) {
  switch(model$type,
    growth = gmm_draw(model, n, pop),
    factor = fma_draw(model, n, pop),
    mixmc_draw(model$type, n, pop)
  )
}

# --- Growth mixtures: y = Λ η + ε, Λ = [1, t]; in class k, η ~ N(α_k, Ψ_k), ε ~ N(0, Θ_k) diagonal. model$times,
# model$psiVar, model$psiCov and model$theta ("invariant" or "varying" across classes).

gmm_layout <- function(model, K) {
  Tn <- length(model$times)
  per <- function(what) if (identical(model[[what]], "varying")) K else 1L
  nm <- c(
    sprintf("alpha%d_%d", rep(1:2, K), rep(seq_len(K), each = 2)),
    sprintf("psi11_%d", seq_len(per("psiVar"))),
    sprintf("psi22_%d", seq_len(per("psiVar"))),
    sprintf("psi12_%d", seq_len(per("psiCov"))),
    sprintf("theta%d_%d", rep(seq_len(Tn), per("theta")), rep(seq_len(per("theta")), each = Tn)),
    if (K > 1) sprintf("logit_%d", seq_len(K - 1))
  )
  list(names = nm, Tn = Tn, nv = per("psiVar"), nc = per("psiCov"), nt = per("theta"))
}

gmm_unpack <- function(model, K, th) {
  L <- gmm_layout(model, K)
  Lam <- cbind(1, model$times)
  i <- 0
  take <- function(m) {
    r <- th[i + seq_len(m)]
    i <<- i + m
    r
  }
  A <- matrix(take(2 * K), 2, K)
  v1 <- take(L$nv)
  v2 <- take(L$nv)
  cv <- take(L$nc)
  Th <- matrix(take(L$Tn * L$nt), L$Tn, L$nt)
  e <- exp(c(take(K - 1), 0))
  pick <- function(v, k) v[min(k, length(v))]
  cls <- lapply(seq_len(K), function(k) {
    Psi <- matrix(c(pick(v1, k), pick(cv, k), pick(cv, k), pick(v2, k)), 2)
    theta <- Th[, min(k, ncol(Th))]
    list(alpha = A[, k], Psi = Psi, theta = theta, mu = drop(Lam %*% A[, k]), Sigma = Lam %*% Psi %*% t(Lam) + diag(theta, L$Tn))
  })
  list(pi = e / sum(e), classes = cls)
}

# Per-case log-densities (n x K, log class shares added); NULL when a class's covariance matrix is not positive definite.
gmm_logdens <- function(X, par) {
  out <- matrix(0, nrow(X), length(par$pi))
  for (k in seq_along(par$pi)) {
    cl <- par$classes[[k]]
    R <- tryCatch(chol(cl$Sigma), error = function(e) NULL)
    if (is.null(R)) return(NULL)
    z <- backsolve(R, t(X) - cl$mu, transpose = TRUE)
    out[, k] <- log(par$pi[k]) - sum(log(diag(R))) - 0.5 * ncol(X) * log(2 * pi) - 0.5 * colSums(z * z)
  }
  out
}

gmm_ll <- function(model, X, K, th) {
  L <- gmm_logdens(X, gmm_unpack(model, K, th))
  if (is.null(L)) return(-Inf)
  sum(mixmc_lse(L))
}

#' Per-case scores (n x q) of a growth mixture's parameters (gmm_layout order).
gmm_scores <- function(model, X, K, th) {
  par <- gmm_unpack(model, K, th)
  L <- gmm_logdens(X, par)
  lay <- gmm_layout(model, K)
  n <- nrow(X)
  S <- matrix(0, n, length(th))
  if (is.null(L)) return(S)
  post <- exp(L - mixmc_lse(L))
  Lam <- cbind(1, model$times)
  col <- function(prefix, k) match(sprintf("%s_%d", prefix, k), lay$names)
  for (k in seq_len(K)) {
    cl <- par$classes[[k]]
    # (from the Cholesky factor gmm_logdens accepted: solve() can refuse a nearly singular Sigma that chol() took)
    Si <- chol2inv(chol(cl$Sigma))
    tau <- post[, k]
    u <- sweep(X, 2, cl$mu) %*% Si
    v <- u %*% Lam
    M <- t(Lam) %*% Si %*% Lam
    S[, col("alpha1", k)] <- tau * v[, 1]
    S[, col("alpha2", k)] <- tau * v[, 2]
    kv <- min(k, lay$nv)
    kc <- min(k, lay$nc)
    kt <- min(k, lay$nt)
    S[, col("psi11", kv)] <- S[, col("psi11", kv)] + tau * 0.5 * (v[, 1]^2 - M[1, 1])
    S[, col("psi22", kv)] <- S[, col("psi22", kv)] + tau * 0.5 * (v[, 2]^2 - M[2, 2])
    S[, col("psi12", kc)] <- S[, col("psi12", kc)] + tau * (v[, 1] * v[, 2] - M[1, 2])
    for (t in seq_len(lay$Tn)) {
      j <- match(sprintf("theta%d_%d", t, kt), lay$names)
      S[, j] <- S[, j] + tau * 0.5 * (u[, t]^2 - Si[t, t])
    }
    if (k < K) S[, col("logit", k)] <- tau - par$pi[k]
  }
  S
}

# A solution is proper when every variance is positive and the growth factors' correlation within (-1, 1).
gmm_proper <- function(par) {
  all(vapply(par$classes, function(cl) {
    cl$Psi[1, 1] > 0 && cl$Psi[2, 2] > 0 && all(cl$theta > 0) && abs(cl$Psi[1, 2]) < sqrt(cl$Psi[1, 1] * cl$Psi[2, 2])
  }, TRUE))
}

# With model$bounded the variances (growth factors' and residuals') are searched on the log scale, so they stay
# positive, as an EM algorithm's M-step keeps them (Mplus 4); a variance heading for zero converges at the boundary.
# Without it any value goes that keeps each class's covariance matrix positive definite (Mplus 2's improper solutions).
gmm_optim <- function(model, X, K, th, maxit) {
  v <- if (isTRUE(model$bounded)) grep("^(psi11|psi22|theta)", gmm_layout(model, K)$names) else integer(0)
  from <- function(u) {
    u[v] <- exp(u[v])
    u
  }
  f <- function(u) {
    val <- -gmm_ll(model, X, K, from(u))
    if (is.finite(val)) val else 1e300
  }
  g <- function(u) {
    gr <- -colSums(gmm_scores(model, X, K, from(u)))
    gr[v] <- gr[v] * exp(u[v])
    gr
  }
  u0 <- th
  u0[v] <- log(pmax(th[v], 1e-8))
  o <- tryCatch(stats::optim(u0, f, g, method = "BFGS", control = list(maxit = maxit, reltol = 1e-12)), error = function(e) NULL)
  if (is.null(o)) return(list(theta = th, ll = -Inf, converged = FALSE))
  gr <- g(o$par)
  list(theta = from(o$par), ll = -o$value, converged = o$convergence == 0 && is.finite(o$value) && o$value < 1e299 && max(abs(gr)) < 1e-3 * nrow(X))
}

# The one-class model from the moments (start: OLS of the means on the time scores, half of each variance as residual).
gmm_start1 <- function(model, X) {
  Lam <- cbind(1, model$times)
  a <- drop(solve(crossprod(Lam), crossprod(Lam, colMeans(X))))
  v <- apply(X, 2, stats::var)
  lay <- gmm_layout(model, 1L)
  th <- c(a, v[1] / 2, max(stats::var(diff(t(X))[1, ]) / 4, 0.05), 0, rep(v / 2, lay$nt))
  th
}

#' Fit a K-class growth mixture: starts perturb the one-class growth factor means by up to ±1.5 standard deviations
#' (variances and residuals at the one-class values, equal classes), run 20 iterations; the `final` best continue to
#' convergence (1,000 iterations, as Bauer & Curran allowed). With `init` (a solution's parameter list), from there.
gmm_fit <- function(model, X, K, starts = 20L, final = 5L, init = NULL) {
  one <- gmm_optim(model, X, 1L, gmm_start1(model, X), 1000L)
  expand <- function(th1, a) {
    p1 <- gmm_unpack(model, 1L, th1)$classes[[1]]
    lay <- gmm_layout(model, K)
    c(
      as.vector(a),
      rep(p1$Psi[1, 1], lay$nv), rep(p1$Psi[2, 2], lay$nv), rep(p1$Psi[1, 2], lay$nc),
      rep(p1$theta, lay$nt), rep(0, K - 1)
    )
  }
  if (K == 1L) {
    cands <- list(one$theta)
  } else if (!is.null(init)) {
    cands <- list(init$theta)
  } else {
    p1 <- gmm_unpack(model, 1L, one$theta)$classes[[1]]
    sd <- sqrt(pmax(diag(p1$Psi), 1e-4))
    stage <- lapply(seq_len(starts), function(s) {
      a <- p1$alpha + matrix(stats::runif(2 * K, -1.5, 1.5), 2, K) * sd
      gmm_optim(model, X, K, expand(one$theta, a), 20L)
    })
    lls <- vapply(stage, function(r) if (is.finite(r$ll)) r$ll else -Inf, 0)
    cands <- lapply(stage[order(-lls)[seq_len(min(final, starts))]], function(r) r$theta)
  }
  runs <- lapply(cands, function(t) gmm_optim(model, X, K, t, 1000L))
  lls <- vapply(runs, function(r) if (is.finite(r$ll)) r$ll else -Inf, 0)
  ok <- vapply(runs, function(r) r$converged, TRUE)
  best <- runs[[if (any(ok)) which(ok)[which.max(lls[ok])] else which.max(lls)]]
  par <- gmm_unpack(model, K, best$theta)
  L <- gmm_logdens(X, par)
  post <- if (is.null(L)) matrix(1 / K, nrow(X), K) else exp(L - mixmc_lse(L))
  list(
    K = K, theta = best$theta, par = c(par, list(theta = best$theta)), ll = best$ll, post = post,
    converged = any(ok), proper = any(ok) && gmm_proper(par), lls = sort(lls[ok], decreasing = TRUE)
  )
}

# Fleishman's (1978) polynomial a + b z + c z^2 + d z^3 (a = -c) for a skew and an excess kurtosis.
mixmc_fleishman <- function(skew, kurt) {
  if (abs(skew) < 1e-12 && abs(kurt) < 1e-12) return(c(0, 1, 0, 0))
  eq <- function(p) {
    b <- p[1]
    cc <- p[2]
    d <- p[3]
    c(
      b^2 + 6 * b * d + 2 * cc^2 + 15 * d^2 - 1,
      2 * cc * (b^2 + 24 * b * d + 105 * d^2 + 2) - skew,
      24 * (b * d + cc^2 * (1 + b^2 + 28 * b * d) + d^2 * (12 + 48 * b * d + 141 * cc^2 + 225 * d^2)) - kurt
    )
  }
  # (from a few starts: from one alone the search can stall, as from (1, .1, 0) at skew 1, kurtosis 1)
  starts <- list(c(1, 0.1, 0), c(0.9, 0.15, 0.02), c(0.8, 0.2, 0.05), c(0.95, 0.1, -0.01))
  fits <- lapply(starts, function(st) stats::nlminb(st, function(p) sum(eq(p)^2)))
  o <- fits[[which.min(vapply(fits, function(f) f$objective, 0))]]
  if (o$objective > 1e-12) stop("No Fleishman polynomial for this skew and kurtosis.")
  c(-o$par[2], o$par)
}

# Vale & Maurelli (1983): the correlation of two normal variables whose Fleishman transforms correlate r.
mixmc_vm_r <- function(r, f1, f2) {
  b1 <- f1[2]; c1 <- f1[3]; d1 <- f1[4]
  b2 <- f2[2]; c2 <- f2[3]; d2 <- f2[4]
  g <- function(x) x * (b1 * b2 + 3 * b1 * d2 + 3 * d1 * b2 + 9 * d1 * d2) + x^2 * 2 * c1 * c2 + x^3 * 6 * d1 * d2 - r
  stats::uniroot(g, c(-1, 1), tol = 1e-12)$root
}

#' Data from a growth mixture (pop: pi and the classes' mu and Sigma). One class with pop$skew and pop$kurtosis: the
#' repeated measures made nonnormal by Vale & Maurelli's method (Bauer & Curran 2003).
gmm_draw <- function(model, n, pop) {
  K <- length(pop$pi)
  cls <- sample.int(K, n, replace = TRUE, prob = pop$pi)
  Tn <- length(model$times)
  X <- matrix(0, n, Tn)
  for (k in seq_len(K)) {
    idx <- which(cls == k)
    if (!length(idx)) next
    cl <- pop$classes[[k]]
    sk <- pop$skew %||% 0
    ku <- pop$kurtosis %||% 0
    if (K == 1L && (sk != 0 || ku != 0)) {
      f <- mixmc_fleishman(sk, ku)
      sdv <- sqrt(diag(cl$Sigma))
      R <- stats::cov2cor(cl$Sigma)
      Ri <- R
      for (i in seq_len(Tn)) for (j in seq_len(Tn)) if (i < j) Ri[i, j] <- Ri[j, i] <- mixmc_vm_r(R[i, j], f, f)
      Z <- matrix(stats::rnorm(length(idx) * Tn), length(idx)) %*% chol(Ri)
      Y <- f[1] + f[2] * Z + f[3] * Z^2 + f[4] * Z^3
      X[idx, ] <- sweep(sweep(Y, 2, sdv, "*"), 2, cl$mu, "+")
    } else {
      X[idx, ] <- sweep(matrix(stats::rnorm(length(idx) * Tn), length(idx)) %*% chol(cl$Sigma), 2, cl$mu, "+")
    }
  }
  X
}

# --- Factor mixtures of binary items: P(u_j = 1 | eta, c) = logistic(lambda_j eta - tau_jc), eta ~ N(0, 1) in every
# class (Mplus's first loading 1 and a free factor variance psi: the same model, lambda_j = loading_j sqrt(psi)).

# Rectangular integration over ±5, weighted by the standard normal density. Mplus's default is 15 points made
# adaptive (centred and scaled on each case's posterior); 31 fixed points reach the same log-likelihood within
# about 0.001 here, where 15 fixed ones fall 0.04 short.
mixmc_quad <- function(q = 31L) {
  z <- seq(-5, 5, length.out = q)
  w <- stats::dnorm(z)
  list(z = z, w = w / sum(w))
}

fma_unpack <- function(J, K, th) {
  tau <- matrix(th[seq_len(J * K)], J, K)
  lam <- th[J * K + seq_len(J)]
  e <- exp(c(th[J * K + J + seq_len(K - 1)], 0))
  list(tau = tau, lam = lam, pi = e / sum(e))
}

# log f(u_i | c, node q) as an n x K x Q array, and the posteriors over (c, q).
fma_post <- function(X, par, gh) {
  n <- nrow(X)
  K <- length(par$pi)
  Q <- length(gh$z)
  lf <- array(0, c(n, K, Q))
  for (k in seq_len(K)) for (q in seq_len(Q)) {
    eta <- par$lam * gh$z[q] - par$tau[, k]
    lf[, k, q] <- X %*% eta - sum(log1p(exp(eta)))
  }
  lw <- sweep(sweep(lf, 2, log(par$pi), "+"), 3, log(gh$w), "+")
  m <- apply(lw, 1, max)
  ex <- exp(lw - m)
  tot <- apply(ex, 1, sum)
  list(ll = m + log(tot), post = ex / tot)
}

#' Per-case scores (n x q) of a factor mixture: thresholds (J x K), loadings, class logits.
fma_scores <- function(model, X, K, th) {
  J <- ncol(X)
  gh <- mixmc_quad()
  par <- fma_unpack(J, K, th)
  r <- fma_post(X, par, gh)$post
  n <- nrow(X)
  Q <- length(gh$z)
  St <- matrix(0, n, J * K)
  Sl <- matrix(0, n, J)
  for (k in seq_len(K)) for (q in seq_len(Q)) {
    p <- stats::plogis(par$lam * gh$z[q] - par$tau[, k])
    res <- r[, k, q] * sweep(X, 2, p)
    St[, (k - 1) * J + seq_len(J)] <- St[, (k - 1) * J + seq_len(J)] - res
    Sl <- Sl + gh$z[q] * res
  }
  rc <- apply(r, c(1, 2), sum)
  cbind(St, Sl, if (K > 1) sweep(rc[, -K, drop = FALSE], 2, par$pi[-K]))
}

# EM: expected counts per class and node, then Newton steps for each item's thresholds and loading.
fma_em <- function(X, w, K, par, gh, iter, tol = 1e-9) {
  J <- ncol(X)
  Q <- length(gh$z)
  ll_old <- -Inf
  conv <- FALSE
  for (it in seq_len(iter)) {
    e <- fma_post(X, par, gh)
    ll <- sum(w * e$ll)
    if (!is.finite(ll)) break
    if (abs(ll - ll_old) < tol * (1 + abs(ll))) {
      conv <- TRUE
      break
    }
    ll_old <- ll
    rw <- e$post * w
    Nkq <- apply(rw, c(2, 3), sum)
    Rjkq <- array(0, c(J, K, Q))
    for (k in seq_len(K)) for (q in seq_len(Q)) Rjkq[, k, q] <- crossprod(X, rw[, k, q])
    par$pi <- pmax(rowSums(Nkq) / sum(w), 1e-300)
    for (j in seq_len(J)) {
      b <- c(par$tau[j, ], par$lam[j])
      for (s in 1:3) {
        g <- numeric(K + 1)
        H <- matrix(0, K + 1, K + 1)
        for (k in seq_len(K)) {
          p <- stats::plogis(b[K + 1] * gh$z - b[k])
          res <- Rjkq[j, k, ] - Nkq[k, ] * p
          v <- Nkq[k, ] * p * (1 - p)
          g[k] <- -sum(res)
          g[K + 1] <- g[K + 1] + sum(res * gh$z)
          H[k, k] <- -sum(v)
          H[k, K + 1] <- H[K + 1, k] <- sum(v * gh$z)
          H[K + 1, K + 1] <- H[K + 1, K + 1] - sum(v * gh$z^2)
        }
        step <- tryCatch(solve(H, g), error = function(err) rep(0, K + 1))
        b <- b - pmax(pmin(step, 5), -5)
      }
      par$tau[j, ] <- pmin(pmax(b[seq_len(K)], -MIXMC_BOUND), MIXMC_BOUND)
      par$lam[j] <- b[K + 1]
    }
  }
  e <- fma_post(X, par, gh)
  list(par = par, ll = sum(w * e$ll), converged = conv)
}

fma_theta <- function(par) c(par$tau, par$lam, if (length(par$pi) > 1) log(par$pi[-length(par$pi)] / par$pi[length(par$pi)]))

#' Fit a K-class factor mixture: starts perturb the one-class thresholds by up to ±2.5, loadings at 1 (Mplus's default
#' start; the one-class loadings can carry the classes' differences with the wrong signs), 10 EM iterations; the
#' `final` best continue to convergence. With `init`, from those values.
fma_fit <- function(model, X, K, starts = 20L, final = 5L, init = NULL) {
  gh <- mixmc_quad()
  pt <- mixmc_patterns("binary", X)
  m <- pmin(pmax(colMeans(X), 0.01), 0.99)
  one <- fma_em(pt$X, pt$w, 1L, list(tau = matrix(-stats::qlogis(m), ncol(X), 1), lam = rep(1, ncol(X)), pi = 1), gh, 2000L)
  cands <- if (K == 1L) {
    list(one$par)
  } else if (!is.null(init)) {
    list(init[c("tau", "lam", "pi")])
  } else {
    stage <- lapply(seq_len(starts), function(s) {
      p <- list(
        tau = one$par$tau[, rep(1, K)] + matrix(stats::runif(ncol(X) * K, -2.5, 2.5), ncol(X), K),
        lam = rep(1, ncol(X)), pi = rep(1 / K, K)
      )
      fma_em(pt$X, pt$w, K, p, gh, 10L)
    })
    lls <- vapply(stage, function(r) if (is.finite(r$ll)) r$ll else -Inf, 0)
    lapply(stage[order(-lls)[seq_len(min(final, starts))]], function(r) r$par)
  }
  runs <- lapply(cands, function(p) fma_em(pt$X, pt$w, K, p, gh, 5000L))
  lls <- vapply(runs, function(r) if (is.finite(r$ll)) r$ll else -Inf, 0)
  ok <- vapply(runs, function(r) r$converged, TRUE)
  best <- runs[[if (any(ok)) which(ok)[which.max(lls[ok])] else which.max(lls)]]
  e <- fma_post(X, best$par, gh)
  list(
    K = K, theta = fma_theta(best$par), par = best$par, ll = best$ll, post = apply(e$post, c(1, 2), sum),
    converged = any(ok), lls = sort(lls[ok], decreasing = TRUE)
  )
}

#' Data from a factor mixture (pop: pi, tau J x K, lam).
fma_draw <- function(model, n, pop) {
  K <- length(pop$pi)
  cls <- sample.int(K, n, replace = TRUE, prob = pop$pi)
  eta <- stats::rnorm(n)
  P <- stats::plogis(outer(eta, pop$lam) - t(pop$tau[, cls, drop = FALSE]))
  (matrix(stats::runif(length(P)), n) < P) * 1
}

MIXMC_FUNCTIONS <- c(
  "mixmc_lse", "mixmc_logdens", "mixmc_estep", "mixmc_mstep", "mixmc_em", "mixmc_patterns", "mixmc_start",
  "mixmc_fit", "mixmc_npar", "mixmc_scores", "mixmc_theta", "mixmc_unpack", "mixmc_hessian", "mixmc_imhof",
  "mixmc_vlmr", "mixmc_draw", "mixmc_blrt_upper", "mixmc_blrt", "mixmc_entropy", "mixmc_replication",
  "mixmc_lca", "mixmc_fit_any", "mixmc_npar_any", "mixmc_scores_any", "mixmc_hessian_any", "mixmc_draw_any",
  "gmm_layout", "gmm_unpack", "gmm_logdens", "gmm_ll", "gmm_scores", "gmm_proper", "gmm_optim", "gmm_start1",
  "gmm_fit", "mixmc_fleishman", "mixmc_vm_r", "gmm_draw", "mixmc_quad", "fma_unpack", "fma_post", "fma_scores",
  "fma_em", "fma_theta", "fma_fit", "fma_draw"
)

#' The replications of a request: req$model (type "binary", "continuous", "growth" or "factor"; growth: times,
#' psiVar, psiCov and theta, each "invariant" or "varying", and nonnegative: variances kept positive),
#' req$population (pi; P or M and s2; growth: classes with
#' alpha, psi = c(var_i, cov, var_s) and theta, skew and kurtosis; factor: P at a factor score of 0, loadings and
#' factorVariance), req$classes (the numbers of classes fitted), req$starts and req$final, req$blrt (logical) and
#' req$blrtMin, and req$reps: n and seed per replication. With `export`, the same as a self-contained script.
ps_mixmc <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  m <- req$model %||% list(type = req$type)
  type <- m$type %||% "binary"
  if (!type %in% c("binary", "continuous", "growth", "factor")) stop("Unknown model.")
  model <- list(type = type)
  pop <- req$population
  pi_k <- as.numeric(unlist(pop$pi))
  if (type == "binary") {
    pop <- list(pi = pi_k, P = as.matrix(pop$P))
  } else if (type == "continuous") {
    pop <- list(pi = pi_k, M = as.matrix(pop$M), s2 = as.numeric(unlist(pop$s2)))
  } else if (type == "growth") {
    times <- as.numeric(unlist(m$times))
    if (length(times) < 3 || length(times) > 20) stop("Give 3 to 20 time scores.")
    model <- c(model, list(
      times = times,
      psiVar = if (identical(m$psiVar, "varying")) "varying" else "invariant",
      psiCov = if (identical(m$psiCov, "varying")) "varying" else "invariant",
      theta = if (identical(m$theta, "varying")) "varying" else "invariant",
      bounded = isTRUE(m$nonnegative)
    ))
    Lam <- cbind(1, times)
    cls <- lapply(pop$classes, function(cl) {
      psi <- as.numeric(unlist(cl$psi))
      Psi <- matrix(c(psi[1], psi[2], psi[2], psi[3]), 2)
      theta <- as.numeric(unlist(cl$theta))
      alpha <- as.numeric(unlist(cl$alpha))
      list(mu = drop(Lam %*% alpha), Sigma = Lam %*% Psi %*% t(Lam) + diag(theta, length(times)))
    })
    pop <- list(pi = pi_k, classes = cls, skew = as.numeric(pop$skew %||% 0), kurtosis = as.numeric(pop$kurtosis %||% 0))
  } else {
    P <- as.matrix(pop$P)
    lam <- as.numeric(unlist(pop$loadings)) * sqrt(as.numeric(pop$factorVariance %||% 1))
    pop <- list(pi = pi_k, tau = -stats::qlogis(P), lam = lam)
  }
  ks <- as.integer(unlist(req$classes))
  if (!length(ks) || any(ks < 1) || any(ks > 10)) stop("Fit from 1 to 10 classes.")
  starts <- as.integer(req$starts %||% 70)
  final <- as.integer(req$final %||% 7)
  if (starts < 1 || starts > 1000 || final < 1 || final > starts) stop("Invalid number of starts.")
  n <- as.integer(unlist(req$reps$n))
  seed <- as.integer(unlist(req$reps$seed))
  if (length(n) != length(seed) || any(n < 20) || any(n > 1e5)) stop("Invalid replications.")
  body <- c(
    "`%||%` <- function(a, b) if (is.null(a)) b else a",
    "MIXMC_BOUND <- 15",
    unlist(lapply(MIXMC_FUNCTIONS, function(f) c(sprintf("%s <- %s", f, paste(deparse(get(f)), collapse = "\n")), ""))),
    "res <- lapply(seq_along(n), function(i) {",
    "  set.seed(seed[i])",
    "  X <- mixmc_draw_any(model, n[i], pop)",
    "  rows <- mixmc_replication(model, X, ks, starts, final, blrt, blrt_min)",
    "  field <- function(f) vapply(rows, function(r) as.numeric(if (is.null(r[[f]])) NA_real_ else r[[f]]), 0)",
    "  list(ll = field(\"ll\"), npar = field(\"npar\"), entropy = field(\"entropy\"), en = field(\"en\"),",
    "    converged = field(\"converged\"), proper = field(\"proper\"), ncs = field(\"ncs\"), lmr = field(\"lmr\"),",
    "    almr = field(\"almr\"), vuong = field(\"vuong\"), blrt = field(\"blrt\"), blrtDraws = field(\"blrt_draws\"))",
    "})"
  )
  inputs <- list(
    model = model, pop = pop, ks = ks, starts = starts, final = final, blrt = isTRUE(req$blrt),
    blrt_min = as.integer(req$blrtMin %||% 0), n = n, seed = seed
  )
  if (export) {
    return(ps_script(
      "Class enumeration Monte Carlo (mixture models with 1 to K classes; information criteria, VLMR, adjusted LMR and bootstrap LRT)",
      character(0), inputs, body,
      "do.call(rbind, lapply(seq_along(res), function(i) data.frame(rep = i, k = ks, logLik = res[[i]]$ll, npar = res[[i]]$npar, proper = res[[i]]$proper, LMR = res[[i]]$lmr, BLRT = res[[i]]$blrt)))"
    ))
  }
  env <- ps_run(body, inputs)
  ps_json(list(classes = ks, reps = env$res))
}
