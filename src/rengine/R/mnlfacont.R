# Moderated nonlinear factor analysis of continuous items (Bauer & Hussong 2009; Bauer 2017), by maximum likelihood
# with the steps of Kolbe, Molenaar, Jak & Jorgensen (2024, Psychological Methods 29(2), 388-406). Person i,
# moderators x_i (e.g. gender and standardised age), item j on factor k (simple structure):
#   intercept       nu_ij  = nu0_j + nu1_j' x_i              (uniform DIF)
#   loading         lam_ij = lam0_j + lam1_j' x_i            (non-uniform DIF)
#   residual var.   th_ij  = th0_j exp(del_j' x_i)
#   factor mean     a_ik   = gam_k' x_i                      (0 where x = 0)
#   factor variance psi_ik = exp(bet_k' x_i)                 (1 where x = 0)
#   correlation     r_ikl  = tanh(rho0_kl + zet_kl' x_i)     (Fisher's z, as Kolbe et al.)
# Each person's items are normal with mean nu_i + Lam_i a_i and covariance Lam_i Psi_i Lam_i' + Theta_i, so the
# likelihood needs no integration. It is computed for all people at once with the Woodbury identity, which only
# inverts each person's K x K matrix Psi_i^-1 + Lam_i' W_i Lam_i (W_i = Theta_i^-1); a missing item gets precision 0,
# which leaves it out of that person's likelihood (full-information ML). The gradient is analytic; standard errors
# come from the observed information (the Hessian of the log-likelihood, differenced from the gradient), as Mplus's ML.
# Kolbe et al.'s steps: configural (every intercept and loading moderated, no impact) against scalar (none moderated,
# impact free); each item moderated alone against the scalar model (all-but-one: the anchors are the items with the
# smallest statistics, two per factor); each non-anchor item made invariant in the anchors-only model (its intercept
# and loading moderated by every moderator: 2Q df), with Bonferroni and Benjamini-Hochberg p-values; the final model
# moderates the items whose adjusted p is below alpha. Residual variances are moderated in every model.

#' Cholesky of each person's K x K matrix (A: N x K x K): its inverse and log-determinant, or NULL when one is not
#' positive definite.
ps_mnlfac_inv <- function(A) {
  K <- dim(A)[2]
  L <- array(0, dim(A))
  for (j in seq_len(K)) {
    s <- A[, j, j]
    if (j > 1) s <- s - rowSums(L[, j, seq_len(j - 1), drop = FALSE]^2)
    if (any(!is.finite(s)) || any(s <= 0)) return(NULL)
    L[, j, j] <- sqrt(s)
    if (j < K) {
      for (i in (j + 1):K) {
        s <- A[, i, j]
        if (j > 1) {
          s <- s - rowSums(L[, i, seq_len(j - 1), drop = FALSE] * L[, j, seq_len(j - 1), drop = FALSE])
        }
        L[, i, j] <- s / L[, j, j]
      }
    }
  }
  Li <- array(0, dim(A))
  for (i in seq_len(K)) {
    Li[, i, i] <- 1 / L[, i, i]
    if (i > 1) {
      for (j in seq_len(i - 1)) {
        s <- 0
        for (m in j:(i - 1)) s <- s + L[, i, m] * Li[, m, j]
        Li[, i, j] <- -s / L[, i, i]
      }
    }
  }
  inv <- array(0, dim(A))
  for (k in seq_len(K)) {
    for (l in k:K) {
      s <- 0
      for (m in l:K) s <- s + Li[, m, k] * Li[, m, l]
      inv[, k, l] <- s
      inv[, l, k] <- s
    }
  }
  logdet <- 0
  for (k in seq_len(K)) logdet <- logdet + 2 * log(L[, k, k])
  list(inv = inv, logdet = logdet)
}

#' Which parameters a model frees: dif (items whose intercept and loading are moderated), resid (items whose residual
#' variance is), impact (the factor means and variances moderated). The correlations are moderated in every model.
ps_mnlfac_masks <- function(J, K, Q, dif, resid, impact) {
  npair <- K * (K - 1) / 2
  list(
    nu0 = rep(TRUE, J),
    lam0 = rep(TRUE, J),
    lth0 = rep(TRUE, J),
    nu1 = matrix(dif, J, Q),
    lam1 = matrix(dif, J, Q),
    del = matrix(resid, J, Q),
    gam = matrix(impact, K, Q),
    bet = matrix(impact, K, Q),
    rho0 = rep(TRUE, npair),
    zet = matrix(TRUE, npair, Q)
  )
}

#' The free parameters of a model as a vector, from the full set (fixed ones at 0).
ps_mnlfac_pack <- function(full, masks) unlist(lapply(names(masks), function(n) full[[n]][masks[[n]]]))

#' The full set of parameters from a model's vector (fixed ones 0).
ps_mnlfac_unpack <- function(theta, masks) {
  at <- 0
  out <- list()
  for (n in names(masks)) {
    m <- masks[[n]]
    v <- if (is.matrix(m)) matrix(0, nrow(m), ncol(m)) else numeric(length(m))
    k <- sum(m)
    v[m] <- theta[at + seq_len(k)]
    at <- at + k
    out[[n]] <- v
  }
  out
}

#' The log-likelihood of every person and, with grad = TRUE, the gradient in the full set of parameters.
#' d: Y (N x J, NA missing), X (N x Q moderators), fac (factor of each item).
ps_mnlfac_ll <- function(p, d, grad = FALSE) {
  Y <- d$Y
  X <- d$X
  fac <- d$fac
  N <- nrow(Y)
  J <- ncol(Y)
  K <- max(fac)
  obs <- !is.na(Y)
  Xo <- cbind(1, X)
  nu <- Xo %*% t(cbind(p$nu0, p$nu1))
  lam <- Xo %*% t(cbind(p$lam0, p$lam1))
  th <- exp(Xo %*% t(cbind(p$lth0, p$del)))
  alpha <- X %*% t(p$gam)
  psid <- exp(X %*% t(p$bet))
  pairs <- if (K > 1) t(utils::combn(K, 2)) else matrix(0L, 0, 2)
  Psi <- array(0, c(N, K, K))
  for (k in seq_len(K)) Psi[, k, k] <- psid[, k]
  r <- matrix(0, N, nrow(pairs))
  for (q in seq_len(nrow(pairs))) {
    k <- pairs[q, 1]
    l <- pairs[q, 2]
    r[, q] <- tanh(p$rho0[q] + X %*% p$zet[q, ])
    Psi[, k, l] <- Psi[, l, k] <- r[, q] * sqrt(psid[, k] * psid[, l])
  }
  ip <- ps_mnlfac_inv(Psi)
  if (is.null(ip)) return(NULL)
  e <- ifelse(obs, Y - nu - lam * alpha[, fac, drop = FALSE], 0)
  w <- obs / th
  M <- ip$inv
  lwl <- lam^2 * w
  for (k in seq_len(K)) M[, k, k] <- M[, k, k] + rowSums(lwl[, fac == k, drop = FALSE])
  im <- ps_mnlfac_inv(M)
  if (is.null(im)) return(NULL)
  lwe <- lam * w * e
  b <- sapply(seq_len(K), function(k) rowSums(lwe[, fac == k, drop = FALSE]))
  b <- matrix(b, N, K)
  cc <- matrix(0, N, K)
  for (k in seq_len(K)) for (l in seq_len(K)) cc[, k] <- cc[, k] + im$inv[, k, l] * b[, l]
  quad <- rowSums(w * e^2) - rowSums(b * cc)
  logdet <- rowSums(ifelse(obs, log(th), 0)) + ip$logdet + im$logdet
  ll <- -0.5 * (rowSums(obs) * log(2 * pi) + logdet + quad)
  if (!grad) return(list(ll = ll))
  # d ll / d mu (g), d ll / d Sigma's diagonal (G), d ll / d alpha (a), d ll / d Psi (D)
  g <- w * (e - lam * cc[, fac, drop = FALSE])
  mff <- sapply(seq_len(J), function(j) im$inv[, fac[j], fac[j]])
  mff <- matrix(mff, N, J)
  G <- 0.5 * (g^2 - (w - w^2 * lam^2 * mff))
  lg <- lam * g
  a <- matrix(sapply(seq_len(K), function(k) rowSums(lg[, fac == k, drop = FALSE])), N, K)
  aPsi <- matrix(0, N, K)
  for (k in seq_len(K)) for (l in seq_len(K)) aPsi[, k] <- aPsi[, k] + a[, l] * Psi[, l, k]
  dlam <- g * (alpha[, fac, drop = FALSE] + aPsi[, fac, drop = FALSE]) - w * lam * mff
  Pi <- ip$inv
  PMP <- array(0, c(N, K, K))
  for (k in seq_len(K)) {
    for (l in seq_len(K)) {
      s <- 0
      for (m in seq_len(K)) for (n in seq_len(K)) s <- s + Pi[, k, m] * im$inv[, m, n] * Pi[, n, l]
      PMP[, k, l] <- s
    }
  }
  D <- array(0, c(N, K, K))
  for (k in seq_len(K)) for (l in seq_len(K)) D[, k, l] <- 0.5 * (a[, k] * a[, l] - Pi[, k, l] + PMP[, k, l])
  dlpsi <- matrix(0, N, K)
  for (k in seq_len(K)) {
    dlpsi[, k] <- D[, k, k] * psid[, k]
    for (l in seq_len(K)[-k]) dlpsi[, k] <- dlpsi[, k] + D[, k, l] * Psi[, k, l]
  }
  dz <- matrix(0, N, nrow(pairs))
  for (q in seq_len(nrow(pairs))) {
    k <- pairs[q, 1]
    l <- pairs[q, 2]
    dz[, q] <- 2 * D[, k, l] * sqrt(psid[, k] * psid[, l]) * (1 - r[, q]^2)
  }
  dth <- G * th
  list(
    ll = ll,
    grad = list(
      nu0 = colSums(g),
      lam0 = colSums(dlam),
      lth0 = colSums(dth),
      nu1 = t(g) %*% X,
      lam1 = t(dlam) %*% X,
      del = t(dth) %*% X,
      gam = t(a) %*% X,
      bet = t(dlpsi) %*% X,
      rho0 = colSums(dz),
      zet = t(dz) %*% X
    )
  )
}

#' Fit one model by nlminb from the full set `start`: estimates, log-likelihood, and with se = TRUE the observed
#' information's standard errors.
ps_mnlfac_fit <- function(d, masks, start, se = FALSE) {
  f <- function(theta) {
    r <- ps_mnlfac_ll(ps_mnlfac_unpack(theta, masks), d)
    if (is.null(r)) Inf else -sum(r$ll)
  }
  gr <- function(theta) {
    r <- ps_mnlfac_ll(ps_mnlfac_unpack(theta, masks), d, grad = TRUE)
    -ps_mnlfac_pack(r$grad, masks)
  }
  theta0 <- ps_mnlfac_pack(start, masks)
  opt <- stats::nlminb(theta0, f, gr, control = list(iter.max = 5000, eval.max = 10000, rel.tol = 1e-13))
  out <- list(
    full = ps_mnlfac_unpack(opt$par, masks),
    theta = opt$par,
    ll = -opt$objective,
    npar = length(opt$par),
    converged = opt$convergence == 0,
    message = opt$message,
    gradient = max(abs(gr(opt$par)))
  )
  if (se) {
    k <- length(opt$par)
    H <- matrix(0, k, k)
    for (i in seq_len(k)) {
      h <- 1e-5 * max(1, abs(opt$par[i]))
      up <- replace(opt$par, i, opt$par[i] + h)
      dn <- replace(opt$par, i, opt$par[i] - h)
      H[, i] <- (gr(up) - gr(dn)) / (2 * h)
    }
    H <- (H + t(H)) / 2
    V <- tryCatch(solve(H), error = function(e) NULL)
    out$se <- if (is.null(V)) rep(NA_real_, k) else sqrt(pmax(diag(V), 0))
    out$seFull <- ps_mnlfac_unpack(out$se, masks)
  }
  out
}

#' Start values: item means, loadings 0.7 SD, residual variances half the item variances, everything else 0.
ps_mnlfac_start <- function(d) {
  J <- ncol(d$Y)
  K <- max(d$fac)
  Q <- ncol(d$X)
  sdv <- apply(d$Y, 2, stats::sd, na.rm = TRUE)
  npair <- K * (K - 1) / 2
  list(
    nu0 = colMeans(d$Y, na.rm = TRUE),
    lam0 = 0.7 * sdv,
    lth0 = log(0.5 * sdv^2),
    nu1 = matrix(0, J, Q),
    lam1 = matrix(0, J, Q),
    del = matrix(0, J, Q),
    gam = matrix(0, K, Q),
    bet = matrix(0, K, Q),
    rho0 = rep(0, npair),
    zet = matrix(0, npair, Q)
  )
}

#' Likelihood-ratio test of a restricted model against a larger one.
ps_mnlfac_lrt <- function(small, large) {
  chisq <- 2 * (large$ll - small$ll)
  df <- large$npar - small$npar
  c(chisq = chisq, df = df, p = stats::pchisq(chisq, df, lower.tail = FALSE))
}

#' Kolbe et al.'s steps on data d, as one function so that the exported script runs them too. Returns every fit and
#' test; `anchors` (item indices) or NULL for the two items per factor with the smallest all-but-one statistics;
#' `dif` (item indices) or NULL for the items flagged by `adjust` at `alpha`; steps = FALSE fits the final model only.
ps_mnlfac_steps <- function(d, anchors = NULL, dif = NULL, adjust = "BH", alpha = 0.05, steps = TRUE) {
  J <- ncol(d$Y)
  K <- max(d$fac)
  Q <- ncol(d$X)
  model <- function(difs, impact) ps_mnlfac_masks(J, K, Q, seq_len(J) %in% difs, rep(TRUE, J), impact)
  start <- ps_mnlfac_start(d)
  scalar <- ps_mnlfac_fit(d, model(integer(0), TRUE), start)
  from <- scalar$full
  out <- list(scalar = scalar)
  if (steps) {
    noimpact <- from
    noimpact$gam[] <- 0
    noimpact$bet[] <- 0
    configural <- ps_mnlfac_fit(d, model(seq_len(J), FALSE), noimpact)
    out$configural <- configural
    out$omnibus <- ps_mnlfac_lrt(scalar, configural)
    abo <- lapply(seq_len(J), function(j) ps_mnlfac_fit(d, model(j, TRUE), from))
    out$allButOne <- t(sapply(abo, function(f) ps_mnlfac_lrt(scalar, f)))
    if (is.null(anchors)) {
      anchors <- unlist(lapply(seq_len(K), function(k) {
        its <- which(d$fac == k)
        its[order(out$allButOne[its, "chisq"])][seq_len(min(2, length(its)))]
      }))
    }
    rest <- setdiff(seq_len(J), anchors)
    only <- ps_mnlfac_fit(d, model(rest, TRUE), from)
    out$anchorsOnly <- only
    apo <- lapply(rest, function(j) ps_mnlfac_fit(d, model(setdiff(rest, j), TRUE), only$full))
    tab <- t(sapply(apo, function(f) ps_mnlfac_lrt(f, only)))
    tab <- cbind(
      tab,
      bonferroni = stats::p.adjust(tab[, "p"], "bonferroni"),
      BH = stats::p.adjust(tab[, "p"], "BH")
    )
    out$anchorsPlusOne <- data.frame(item = rest, tab)
    if (is.null(dif)) {
      use <- switch(adjust, bonferroni = tab[, "bonferroni"], BH = tab[, "BH"], tab[, "p"])
      dif <- rest[use < alpha]
    }
  }
  out$anchors <- anchors
  out$dif <- if (is.null(dif)) integer(0) else dif
  out$final <- ps_mnlfac_fit(d, model(out$dif, TRUE), from, se = TRUE)
  out
}

PS_MNLFAC_FUNCTIONS <- c(
  "ps_mnlfac_inv", "ps_mnlfac_masks", "ps_mnlfac_pack", "ps_mnlfac_unpack", "ps_mnlfac_ll",
  "ps_mnlfac_fit", "ps_mnlfac_start", "ps_mnlfac_lrt", "ps_mnlfac_steps"
)

#' An integer vector as R code.
ps_mnlfac_int <- function(v) sprintf("c(%s)", paste0(as.integer(v), "L", collapse = ", "))

ps_mnlfa_continuous <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  facs <- req$factors
  if (!length(facs)) stop("Choose the factors (the model's constructs with their items).")
  fnames <- vapply(facs, function(f) as.character(f$name), "")
  items <- unlist(lapply(facs, function(f) as.character(unlist(f$items))))
  fac <- unlist(lapply(seq_along(facs), function(k) rep(k, length(unlist(facs[[k]]$items)))))
  mods <- unique(as.character(unlist(req$moderators)))
  if (length(fnames) > 4) stop("At most four factors.")
  if (any(vapply(facs, function(f) length(unlist(f$items)), 0L) < 2)) stop("Each factor needs at least two items.")
  if (anyDuplicated(items)) stop("An item may load on one factor only.")
  if (!length(mods) || length(mods) > 4) stop("Choose one to four moderators.")
  if (any(mods %in% items)) stop("A moderator cannot also be an item.")
  steps <- !identical(req$procedure, "model")
  adjust <- as.character(req$adjust %||% "BH")
  if (!adjust %in% c("BH", "bonferroni", "none")) stop("Invalid adjustment in the request.")
  alpha <- as.numeric(req$alpha %||% 0.05)
  if (!is.finite(alpha) || alpha <= 0 || alpha >= 1) stop("Invalid alpha in the request.")
  index <- function(v, what) {
    v <- as.character(unlist(v))
    at <- match(v, items)
    if (anyNA(at)) stop(what, " must be items of the factors: ", paste(v[is.na(at)], collapse = ", "))
    at
  }
  anchors <- if (length(unlist(req$anchors))) index(req$anchors, "Anchors") else NULL
  dif <- if (!is.null(req$dif) && (!steps || length(unlist(req$dif)))) index(req$dif, "DIF items") else NULL
  if (!steps && is.null(dif)) dif <- integer(0)
  if (!is.null(anchors) && any(tabulate(fac[anchors], length(fnames)) < 1)) {
    stop("Choose at least one anchor for each factor.")
  }
  if (!is.null(dif) && any(tabulate(fac[setdiff(seq_along(items), dif)], length(fnames)) < 1)) {
    stop("Each factor needs at least one item without DIF (an anchor) to identify its mean and variance.")
  }
  fr <- ps_long_frame(req, c(mods, items))
  v <- fr$v
  body <- c(
    unlist(lapply(PS_MNLFAC_FUNCTIONS, function(f) {
      c(sprintf("%s <- %s", f, paste(deparse(get(f), width.cutoff = 100L), collapse = "\n")), "")
    })),
    sprintf("items <- %s", ps_q(unname(v[items]))),
    sprintf("moderators <- %s", ps_q(unname(v[mods]))),
    sprintf("fac <- %s", ps_mnlfac_int(fac)),
    "# People with a missing moderator are left out; missing items are left out of each person's likelihood (FIML)",
    "data <- data[complete.cases(data[moderators]) & rowSums(!is.na(data[items])) > 0, ]",
    "d <- list(Y = as.matrix(data[items]), X = as.matrix(data[moderators]), fac = fac)",
    sprintf(
      "res <- ps_mnlfac_steps(d, anchors = %s, dif = %s, adjust = %s, alpha = %s, steps = %s)",
      if (is.null(anchors)) "NULL" else ps_mnlfac_int(anchors),
      if (is.null(dif)) "NULL" else ps_mnlfac_int(dif),
      ps_q(adjust),
      format(alpha),
      if (steps) "TRUE" else "FALSE"
    )
  )
  inputs <- list(data = fr$data)
  if (export) {
    report <- c(
      if (steps) c("res$omnibus", "res$allButOne", "res$anchors", "res$anchorsPlusOne"),
      "res$dif",
      "c(logLik = res$final$ll, npar = res$final$npar)",
      "res$final$full"
    )
    return(ps_script("Moderated nonlinear factor analysis, continuous items", "stats", inputs, body, report))
  }
  env <- ps_run(body, inputs)
  res <- env$res
  d <- env$d
  pairs <- if (length(fnames) > 1) t(utils::combn(length(fnames), 2)) else matrix(0L, 0, 2)
  fit_out <- function(f) {
    if (is.null(f)) return(NULL)
    n <- nrow(d$Y)
    list(
      logLik = f$ll,
      npar = f$npar,
      aic = -2 * f$ll + 2 * f$npar,
      bic = -2 * f$ll + log(n) * f$npar,
      converged = isTRUE(f$converged),
      gradient = f$gradient
    )
  }
  test_out <- function(t) list(chisq = unname(t[["chisq"]]), df = unname(t[["df"]]), p = unname(t[["p"]]))
  # The final model's parameters, residual variances on their own scale (th0 = exp(lth0), its SE by the delta method)
  f <- res$final
  est <- f$full
  se <- f$seFull
  par <- list()
  add <- function(kind, est, se, item = NULL, factor = NULL, moderator = NULL) {
    par[[length(par) + 1]] <<- list(kind = kind, item = item, factor = factor, moderator = moderator, est = est, se = se)
  }
  for (j in seq_along(items)) {
    add("intercept", est$nu0[j], se$nu0[j], item = items[j])
    add("loading", est$lam0[j], se$lam0[j], item = items[j], factor = fnames[fac[j]])
    add("residual", exp(est$lth0[j]), exp(est$lth0[j]) * se$lth0[j], item = items[j])
  }
  for (j in res$dif) {
    for (q in seq_along(mods)) add("intercept", est$nu1[j, q], se$nu1[j, q], item = items[j], moderator = mods[q])
    for (q in seq_along(mods)) {
      add("loading", est$lam1[j, q], se$lam1[j, q], item = items[j], factor = fnames[fac[j]], moderator = mods[q])
    }
  }
  for (j in seq_along(items)) {
    for (q in seq_along(mods)) add("residual", est$del[j, q], se$del[j, q], item = items[j], moderator = mods[q])
  }
  for (k in seq_along(fnames)) {
    for (q in seq_along(mods)) add("mean", est$gam[k, q], se$gam[k, q], factor = fnames[k], moderator = mods[q])
    for (q in seq_along(mods)) add("variance", est$bet[k, q], se$bet[k, q], factor = fnames[k], moderator = mods[q])
  }
  for (q in seq_len(nrow(pairs))) {
    pr <- I(fnames[pairs[q, ]])
    add("correlation", est$rho0[q], se$rho0[q], factor = pr)
    for (m in seq_along(mods)) add("correlation", est$zet[q, m], se$zet[q, m], factor = pr, moderator = mods[m])
  }
  item_tests <- function(t, which) {
    lapply(seq_len(nrow(t)), function(i) c(list(item = items[which[i]]), test_out(t[i, ])))
  }
  ps_json(list(
    n = nrow(d$Y),
    items = I(items),
    factors = I(fnames),
    factorOf = I(fac),
    moderators = I(mods),
    steps = steps,
    scalar = fit_out(res$scalar),
    configural = fit_out(res$configural),
    omnibus = if (steps) test_out(res$omnibus),
    allButOne = if (steps) item_tests(res$allButOne, seq_along(items)),
    anchors = I(items[res$anchors]),
    anchorsOnly = fit_out(res$anchorsOnly),
    anchorsPlusOne = if (steps) lapply(seq_len(nrow(res$anchorsPlusOne)), function(i) {
      a <- res$anchorsPlusOne[i, ]
      list(
        item = items[a$item], chisq = a$chisq, df = a$df, p = a$p,
        bonferroni = a$bonferroni, BH = a$BH
      )
    }),
    adjust = adjust,
    alpha = alpha,
    dif = I(items[res$dif]),
    final = c(fit_out(f), list(parameters = par)),
    warnings = env$.warnings,
    engine = ps_engine("stats")
  ))
}
