# Classical twin models (Neale & Cardon 1992; Neale & Maes 2004), the Cholesky ACE/ADE decomposition as OpenMx and
# classic Mx fit it, by full-information maximum likelihood. One row per twin pair: trait t of twin 1 and of twin 2,
# and the pair's zygosity. With p traits and lower-triangular p x p path matrices Xa, Xc (or Xd) and Xe:
#   A = Xa Xa'   C = Xc Xc'   D = Xd Xd'   E = Xe Xe'            (additive genetic, common environment, dominance,
#                                                                  unique environment; each positive semidefinite)
#   within a twin      V = A + C + D + E
#   MZ pair           [ V        A + C + D ]      DZ pair  [ V                    A/2 + C + D/4 ]
#                     [ A + C + D        V ]               [ A/2 + C + D/4                    V ]
# The means are equal for both twins and both zygosities (mu_t), plus regressions on pair-level covariates (age, sex)
# when given. A pair's missing trait values are left out of its likelihood. The gradient is analytic.
# Confidence intervals of the standardised components (a2 = A_tt / V_tt, ...) and of the genetic and environmental
# correlations are likelihood-based (profile) intervals, as OpenMx's mxCI: the smallest and largest value of the
# quantity among parameter values whose -2 log-likelihood is within qchisq(level, 1) of the minimum. Each bound
# solves that constrained problem by an augmented Lagrangian (Nocedal & Wright 2006, ch. 17) around nlminb.

#' Index of the lower triangle (column-major) of a p x p matrix.
ps_twin_lower <- function(p) which(lower.tri(diag(p), diag = TRUE))

#' The parameter vector as matrices: path matrices of the components in the model, means and covariate weights.
ps_twin_unpack <- function(theta, m) {
  p <- m$p
  low <- ps_twin_lower(p)
  out <- list()
  at <- 0
  for (k in m$comp) {
    X <- matrix(0, p, p)
    X[low] <- theta[at + seq_along(low)]
    out[[k]] <- X
    at <- at + length(low)
  }
  out$mu <- theta[at + seq_len(p)]
  at <- at + p
  out$beta <- matrix(theta[at + seq_len(p * m$q)], p, m$q)
  out
}

#' Number of parameters of a model.
ps_twin_npar <- function(m) length(m$comp) * length(ps_twin_lower(m$p)) + m$p * (1 + m$q)

#' The variance components (p x p) of the components in the model: A, C, D, E (zero when absent).
ps_twin_components <- function(par, p) {
  sapply(c("A", "C", "D", "E"), function(k) {
    if (is.null(par[[k]])) matrix(0, p, p) else par[[k]] %*% t(par[[k]])
  }, simplify = FALSE)
}

#' Rows of each zygosity grouped by their pattern of observed values (indices into the 2p columns).
ps_twin_groups <- function(d) {
  out <- list()
  for (z in c("mz", "dz")) {
    Y <- d[[z]]$Y
    if (!nrow(Y)) next
    key <- apply(!is.na(Y), 1, function(r) paste(as.integer(r), collapse = ""))
    for (k in unique(key)) {
      rows <- which(key == k)
      obs <- which(!is.na(Y[rows[1], ]))
      out[[length(out) + 1]] <- list(zyg = z, rows = rows, obs = obs)
    }
  }
  out
}

#' Log-likelihood of all pairs and its gradient.
ps_twin_ll <- function(theta, m, d, gradient = TRUE) {
  p <- m$p
  par <- ps_twin_unpack(theta, m)
  V <- ps_twin_components(par, p)
  W <- V$A + V$C + V$D + V$E
  B <- list(mz = V$A + V$C + V$D, dz = 0.5 * V$A + V$C + 0.25 * V$D)
  ll <- 0
  # dLL/dSigma per zygosity (2p x 2p), dLL/dmean per pair and position (n x 2p)
  G <- list(mz = matrix(0, 2 * p, 2 * p), dz = matrix(0, 2 * p, 2 * p))
  Gmu <- list(mz = matrix(0, nrow(d$mz$Y), 2 * p), dz = matrix(0, nrow(d$dz$Y), 2 * p))
  for (g in d$groups) {
    z <- g$zyg
    S <- rbind(cbind(W, B[[z]]), cbind(B[[z]], W))[g$obs, g$obs, drop = FALSE]
    L <- tryCatch(chol(S), error = function(e) NULL)
    if (is.null(L)) return(list(ll = -Inf, gradient = rep(NA_real_, length(theta))))
    Si <- chol2inv(L)
    mu <- d[[z]]$M[g$rows, , drop = FALSE] %*% t(cbind(par$mu, par$beta))
    mu2 <- cbind(mu, mu)[, g$obs, drop = FALSE]
    R <- d[[z]]$Y[g$rows, g$obs, drop = FALSE] - mu2
    RS <- R %*% Si
    n <- length(g$rows)
    ll <- ll - 0.5 * (n * length(g$obs) * log(2 * pi) + 2 * n * sum(log(diag(L))) + sum(RS * R))
    if (gradient) {
      G[[z]][g$obs, g$obs] <- G[[z]][g$obs, g$obs] + 0.5 * (t(RS) %*% RS - n * Si)
      Gmu[[z]][g$rows, g$obs] <- RS
    }
  }
  if (!gradient) return(list(ll = ll))
  # Chain rule to the components (A, C, D, E), then to their path matrices (dLL/dX = 2 (dLL/dA) X, symmetric)
  i1 <- seq_len(p)
  i2 <- p + i1
  dW <- 0
  dB <- list()
  for (z in c("mz", "dz")) {
    dW <- dW + G[[z]][i1, i1] + G[[z]][i2, i2]
    dB[[z]] <- G[[z]][i1, i2] + G[[z]][i2, i1]
  }
  dV <- list(
    A = dW + dB$mz + 0.5 * dB$dz,
    C = dW + dB$mz + dB$dz,
    D = dW + dB$mz + 0.25 * dB$dz,
    E = dW
  )
  low <- ps_twin_lower(p)
  grad <- unlist(lapply(m$comp, function(k) {
    S <- (dV[[k]] + t(dV[[k]])) / 2
    (2 * S %*% par[[k]])[low]
  }))
  # Means and covariate weights: each pair's residual weight at both positions, times its covariates (1, x)
  gw <- 0
  for (z in c("mz", "dz")) {
    if (nrow(d[[z]]$Y)) gw <- gw + t(Gmu[[z]][, i1, drop = FALSE] + Gmu[[z]][, i2, drop = FALSE]) %*% d[[z]]$M
  }
  list(ll = ll, gradient = c(grad, gw[, 1], gw[, -1]))
}

#' A model: its components and sizes.
ps_twin_model <- function(comp, p, q) list(comp = comp, p = p, q = q)

#' Starting values: equal thirds (quarters) of each trait's variance, diagonal paths; the observed means.
ps_twin_start <- function(m, d) {
  Y <- rbind(d$mz$Y, d$dz$Y)
  p <- m$p
  v <- vapply(seq_len(p), function(t) stats::var(c(Y[, t], Y[, p + t]), na.rm = TRUE), 0)
  mu <- vapply(seq_len(p), function(t) mean(c(Y[, t], Y[, p + t]), na.rm = TRUE), 0)
  low <- ps_twin_lower(p)
  paths <- unlist(lapply(m$comp, function(k) {
    X <- diag(sqrt(v / length(m$comp)), p)
    X[low]
  }))
  c(paths, mu, rep(0, p * m$q))
}

#' Maximum-likelihood fit (nlminb on -log-likelihood with the analytic gradient).
ps_twin_fit <- function(m, d, start = NULL) {
  if (is.null(start)) start <- ps_twin_start(m, d)
  f <- function(t) {
    r <- ps_twin_ll(t, m, d, gradient = FALSE)$ll
    if (is.finite(r)) -r else 1e10
  }
  g <- function(t) -ps_twin_ll(t, m, d)$gradient
  # (scaled by the starting values' sizes: traits in metres and in kilograms are then optimised alike)
  sc <- 1 / pmax(abs(start), 1e-2 * max(abs(start)))
  o <- stats::nlminb(start, f, g, scale = sc, control = list(eval.max = 5000, iter.max = 3000, rel.tol = 1e-10))
  r <- ps_twin_ll(o$par, m, d)
  list(
    model = m,
    theta = o$par,
    ll = r$ll,
    npar = length(o$par),
    converged = o$convergence == 0,
    gradient = max(abs(r$gradient))
  )
}

#' The parameter vector of a full model reduced to the components of a nested one (start values for it).
ps_twin_reduce <- function(theta, from, to) {
  low <- length(ps_twin_lower(from$p))
  keep <- unlist(lapply(seq_along(from$comp), function(i) {
    if (from$comp[i] %in% to$comp) (i - 1) * low + seq_len(low)
  }))
  rest <- length(from$comp) * low + seq_len(from$p * (1 + from$q))
  theta[c(keep, rest)]
}

#' The fit's parameters with each component's (near-)zero diagonal paths set to a quarter of the trait's SD: a
#' Cholesky path at 0 has zero gradient (d x^2 / dx = 0), so a search starting there could never let that component
#' take over variance from another, which is what a bound often needs (a2's lower bound: C takes A's place).
ps_twin_kick <- function(fit) {
  m <- fit$model
  par <- ps_twin_unpack(fit$theta, m)
  V <- ps_twin_components(par, m$p)
  sd <- sqrt(diag(V$A + V$C + V$D + V$E))
  low <- ps_twin_lower(m$p)
  paths <- unlist(lapply(m$comp, function(k) {
    X <- par[[k]]
    small <- abs(diag(X)) < 0.1 * sd
    diag(X)[small] <- 0.25 * sd[small]
    X[low]
  }))
  c(paths, fit$theta[-seq_along(paths)])
}

#' Likelihood-based confidence interval of f(theta) at a fit: the smallest and largest f with
#' -2LL <= -2LL(fit) + qchisq(level, 1), each searched from the estimates and from ps_twin_kick's start (the more
#' extreme feasible one is kept). NA where both searches fail.
ps_twin_profile <- function(fit, d, f, level) {
  m <- fit$model
  target <- -2 * fit$ll + stats::qchisq(level, 1)
  dfun <- function(t) {
    h <- 1e-6 * pmax(1, abs(t))
    vapply(seq_along(t), function(i) {
      e <- replace(numeric(length(t)), i, h[i])
      (f(t + e) - f(t - e)) / (2 * h[i])
    }, 0)
  }
  sc <- 1 / pmax(abs(fit$theta), 1e-2 * max(abs(fit$theta)))
  search <- function(sign, th) {
    lam <- 0
    rho <- 10
    last <- NA_real_
    for (it in seq_len(60)) {
      obj <- function(t) {
        r <- ps_twin_ll(t, m, d, gradient = FALSE)$ll
        if (!is.finite(r)) return(1e10)
        gap <- -2 * r - target
        sign * f(t) + (max(0, lam + rho * gap)^2 - lam^2) / (2 * rho)
      }
      grad <- function(t) {
        r <- ps_twin_ll(t, m, d)
        gap <- -2 * r$ll - target
        sign * dfun(t) + max(0, lam + rho * gap) * (-2 * r$gradient)
      }
      o <- stats::nlminb(th, obj, grad, scale = sc,
        control = list(eval.max = 3000, iter.max = 2000, rel.tol = 1e-12)
      )
      th <- o$par
      gap <- -2 * ps_twin_ll(th, m, d, gradient = FALSE)$ll - target
      val <- f(th)
      lam <- max(0, lam + rho * gap)
      if (gap > 1e-4) rho <- min(rho * 4, 1e6)
      if (!is.na(last) && abs(val - last) < 1e-8 && gap < 1e-4) break
      last <- val
    }
    if (!is.finite(val) || gap > 1e-3) NA_real_ else val
  }
  starts <- list(fit$theta, ps_twin_kick(fit))
  bound <- function(sign) {
    found <- vapply(starts, function(th) search(sign, th), 0)
    found <- found[is.finite(found)]
    if (!length(found)) NA_real_ else sign * min(sign * found)
  }
  c(lower = bound(1), upper = bound(-1))
}

#' Standardised components and correlations of a fit, as functions of the parameter vector.
ps_twin_quantities <- function(m) {
  p <- m$p
  comps <- intersect(c("A", "C", "D", "E"), m$comp)
  out <- list()
  for (t in seq_len(p)) {
    for (k in comps) {
      out[[length(out) + 1]] <- list(
        kind = "proportion", component = k, traits = c(t, t),
        f = local({
          k <- k
          t <- t
          function(theta) {
            V <- ps_twin_components(ps_twin_unpack(theta, m), p)
            V[[k]][t, t] / (V$A[t, t] + V$C[t, t] + V$D[t, t] + V$E[t, t])
          }
        })
      )
    }
  }
  if (p > 1) {
    for (pr in utils::combn(p, 2, simplify = FALSE)) {
      for (k in comps) {
        out[[length(out) + 1]] <- list(
          kind = "correlation", component = k, traits = pr,
          f = local({
            k <- k
            i <- pr[1]
            j <- pr[2]
            function(theta) {
              V <- ps_twin_components(ps_twin_unpack(theta, m), p)
              X <- V[[k]]
              # (no correlation of a component that explains (almost) none of a trait's variance)
              total <- V$A + V$C + V$D + V$E
              if (min(X[i, i] / total[i, i], X[j, j] / total[j, j]) < 1e-6) return(NA_real_)
              X[i, j] / sqrt(X[i, i] * X[j, j])
            }
          })
        )
      }
    }
  }
  out
}

#' The full model, its nested models (likelihood-ratio tests against it), the standardised components and the
#' genetic and environmental correlations with profile intervals.
ps_twin_run <- function(d, full, nested, level, intervals) {
  m <- ps_twin_model(full, d$p, d$q)
  fit <- ps_twin_fit(m, d)
  fits <- list(fit)
  for (comp in nested) {
    mm <- ps_twin_model(comp, d$p, d$q)
    fits[[length(fits) + 1]] <- ps_twin_fit(mm, d, ps_twin_reduce(fit$theta, m, mm))
  }
  q <- ps_twin_quantities(m)
  est <- lapply(q, function(x) {
    v <- x$f(fit$theta)
    ci <- if (intervals && is.finite(v)) ps_twin_profile(fit, d, x$f, level) else c(lower = NA, upper = NA)
    list(kind = x$kind, component = x$component, traits = x$traits, est = v, lower = ci[[1]], upper = ci[[2]])
  })
  list(fit = fit, fits = fits, estimates = est)
}

PS_TWIN_FUNCTIONS <- c(
  "ps_twin_lower", "ps_twin_unpack", "ps_twin_npar", "ps_twin_components", "ps_twin_groups", "ps_twin_ll",
  "ps_twin_model", "ps_twin_start", "ps_twin_fit", "ps_twin_reduce", "ps_twin_kick", "ps_twin_profile", "ps_twin_quantities",
  "ps_twin_run"
)

#' Numbers as R code.
ps_twin_num <- function(v) sprintf("c(%s)", paste(format(as.numeric(v), digits = 17), collapse = ", "))

ps_twin <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  traits <- req$traits
  if (!length(traits)) stop("Choose at least one trait (its column for twin 1 and for twin 2).")
  if (length(traits) > 4) stop("At most four traits.")
  tnames <- vapply(traits, function(t) as.character(t$name), "")
  t1 <- vapply(traits, function(t) as.character(t$twin1), "")
  t2 <- vapply(traits, function(t) as.character(t$twin2), "")
  if (anyDuplicated(c(t1, t2))) stop("Each column may be one trait of one twin only.")
  zygosity <- as.character(req$zygosity %||% "")
  if (!nzchar(zygosity)) stop("Choose the zygosity column.")
  mz <- as.numeric(unlist(req$mz))
  dz <- as.numeric(unlist(req$dz))
  if (!length(mz) || !length(dz)) stop("Choose the zygosity codes of the MZ and of the DZ pairs.")
  if (length(intersect(mz, dz))) stop("A zygosity code cannot be both MZ and DZ.")
  covs <- unique(as.character(unlist(req$covariates)))
  if (length(intersect(covs, c(t1, t2, zygosity)))) stop("A covariate cannot be a trait or the zygosity column.")
  model <- as.character(req$model %||% "ACE")
  if (!model %in% c("ACE", "ADE")) stop("Invalid model in the request.")
  level <- as.numeric(req$level %||% 0.95)
  if (!is.finite(level) || level <= 0.5 || level >= 1) stop("Invalid confidence level in the request.")
  intervals <- !identical(req$intervals, FALSE)
  full <- strsplit(model, "")[[1]]
  nested <- if (model == "ACE") list(c("A", "E"), c("C", "E"), "E") else list(c("A", "E"), "E")
  fr <- ps_long_frame(req, unique(c(zygosity, covs, t1, t2)))
  v <- fr$v
  deparse_list <- function(x) paste(deparse(x, width.cutoff = 500L), collapse = "")
  body <- c(
    unlist(lapply(PS_TWIN_FUNCTIONS, function(f) {
      c(sprintf("%s <- %s", f, paste(deparse(get(f), width.cutoff = 100L), collapse = "\n")), "")
    })),
    sprintf("twin1 <- %s", ps_q(unname(v[t1]))),
    sprintf("twin2 <- %s", ps_q(unname(v[t2]))),
    sprintf("covariates <- %s", if (length(covs)) ps_q(unname(v[covs])) else "character(0)"),
    sprintf("zygosity <- data[[%s]]", encodeString(unname(v[zygosity]), quote = '"')),
    "# Pairs with at least one trait value (missing ones are left out of the pair's likelihood) and every covariate",
    "keep <- rowSums(!is.na(data[c(twin1, twin2)])) > 0 & complete.cases(data[covariates])",
    "pairs <- function(rows) {",
    "  Y <- as.matrix(data[rows, c(twin1, twin2), drop = FALSE])",
    "  list(Y = Y, M = cbind(1, as.matrix(data[rows, covariates, drop = FALSE])))",
    "}",
    sprintf("mz <- keep & zygosity %%in%% %s", ps_twin_num(mz)),
    sprintf("dz <- keep & zygosity %%in%% %s", ps_twin_num(dz)),
    "d <- list(mz = pairs(which(mz)), dz = pairs(which(dz)), p = length(twin1), q = length(covariates))",
    "d$groups <- ps_twin_groups(d)",
    sprintf(
      "res <- ps_twin_run(d, %s, %s, level = %s, intervals = %s)",
      deparse_list(full), deparse_list(nested), format(level), if (intervals) "TRUE" else "FALSE"
    )
  )
  inputs <- list(data = fr$data)
  if (export) {
    report <- c(
      "sapply(res$fits, function(f) c(logLik = f$ll, npar = f$npar))",
      "ps_twin_components(ps_twin_unpack(res$fit$theta, res$fit$model), d$p)",
      "do.call(rbind, lapply(res$estimates, as.data.frame))"
    )
    return(ps_script("Twin model (Cholesky decomposition)", "stats", inputs, body, report))
  }
  env <- ps_run(body, inputs)
  res <- env$res
  d <- env$d
  if (nrow(d$mz$Y) < 2 || nrow(d$dz$Y) < 2) stop("At least two MZ and two DZ pairs are needed.")
  n <- nrow(d$mz$Y) + nrow(d$dz$Y)
  full_fit <- res$fits[[1]]
  fits <- lapply(res$fits, function(f) {
    test <- if (identical(f, full_fit)) NULL else {
      chisq <- max(0, 2 * (full_fit$ll - f$ll))
      df <- full_fit$npar - f$npar
      list(chisq = chisq, df = df, p = stats::pchisq(chisq, df, lower.tail = FALSE))
    }
    c(
      list(
        model = paste(f$model$comp, collapse = ""),
        logLik = f$ll,
        npar = f$npar,
        aic = -2 * f$ll + 2 * f$npar,
        bic = -2 * f$ll + log(n) * f$npar,
        converged = isTRUE(f$converged),
        gradient = f$gradient
      ),
      test
    )
  })
  # Observed twin correlations (pairs with both values) per zygosity
  cors <- lapply(seq_along(tnames), function(t) {
    r <- function(Y) {
      ok <- stats::complete.cases(Y[, c(t, d$p + t)])
      if (sum(ok) < 3) NA_real_ else stats::cor(Y[ok, t], Y[ok, d$p + t])
    }
    list(trait = tnames[t], mz = r(d$mz$Y), dz = r(d$dz$Y))
  })
  par <- ps_twin_unpack(full_fit$theta, full_fit$model)
  comps <- ps_twin_components(par, d$p)
  est <- lapply(res$estimates, function(e) {
    list(
      kind = e$kind, component = e$component, traits = I(tnames[e$traits]),
      est = e$est, lower = e$lower, upper = e$upper
    )
  })
  ps_json(list(
    n = list(mz = nrow(d$mz$Y), dz = nrow(d$dz$Y)),
    traits = I(tnames),
    covariates = I(covs),
    model = model,
    level = level,
    intervals = intervals,
    fits = fits,
    twinCorrelations = cors,
    components = lapply(comps[full], function(m) I(lapply(seq_len(d$p), function(i) I(m[i, ])))),
    means = I(par$mu),
    beta = lapply(seq_along(covs), function(k) list(covariate = covs[k], weights = I(par$beta[, k]))),
    estimates = est,
    warnings = env$.warnings,
    engine = ps_engine("stats")
  ))
}
