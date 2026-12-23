# Endogeneity in regression models: instrumental variables (ivreg; Fox,
# Kleiber & Zeileis), instrument-free corrections after REndo (Gui, Meierer,
# Algesheimer & Schilter): the Gaussian copula control function (Park & Gupta
# 2012), heteroskedasticity-based instruments (Lewbel 2012) and higher-moment
# instruments (Lewbel 1997); and the Heckman selection model (sampleSelection).
# REndo cannot be loaded in the browser's R (its dependency mclust is not
# built for WebAssembly), so its estimators are written out here, line for
# line as in REndo, and checked against REndo in desktop R.

#' The data frame of the columns the method reads: a field of another method (instruments chosen for 2SLS, the
#' selection equation of a Heckman model) is neither looked up nor used, so a choice left over from a method the
#' card used before cannot make the request fail or drop rows.
ps_endo_frame <- function(req) {
  method <- req$method %||% "iv"
  heckman <- identical(method, "heckman")
  endogenous <- if (heckman) NULL else unlist(req$endogenous)
  instruments <- if (identical(method, "iv")) unlist(req$instruments) else NULL
  internal <- if (method %in% c("het", "hm")) unlist(req$hetRegressors) else NULL
  selection <- if (heckman) c(req$selection$outcome, unlist(req$selection$regressors)) else NULL
  cols <- unique(c(req$outcome, unlist(req$exogenous), endogenous, instruments, internal, selection))
  cols <- cols[nzchar(cols)]
  fr <- ps_long_frame(req, cols)
  v <- function(x) ps_lookup(fr$v, x)
  list(fr = fr, y = v(req$outcome), x = v(req$exogenous), p = v(endogenous), z = v(instruments), v = v)
}

#' Coefficient table rows from a matrix with estimate, SE, statistic, p.
#' Intervals by position when they line up with the rows (Heckman repeats "(Intercept)"), else by name.
ps_coef_rows <- function(m, back, ci = NULL, equation = NULL) {
  at <- function(i) if (is.null(ci)) NA else if (nrow(ci) == nrow(m)) i else match(rownames(m)[i], rownames(ci))
  lapply(seq_len(nrow(m)), function(i) {
    term <- rownames(m)[i]
    j <- at(i)
    list(
      term = if (term == "(Intercept)") "Intercept" else ps_back(term, back),
      equation = if (is.null(equation)) NULL else equation[i],
      est = m[i, 1], se = m[i, 2], stat = m[i, 3], p = m[i, 4],
      ciLow = if (is.na(j)) NULL else ci[j, 1], ciHigh = if (is.na(j)) NULL else ci[j, 2]
    )
  })
}

ps_endo_pkg <- function(method) {
  switch(method,
    heckman = "sampleSelection",
    liv = "optimx",
    "ivreg"
  )
}

ps_endo <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  method <- req$method %||% "iv"
  if (!method %in% c("iv", "copula", "het", "hm", "liv", "heckman")) {
    stop("Invalid method in the request.")
  }
  f <- ps_endo_frame(req)
  y <- f$y
  x <- f$x
  p <- f$p
  z <- f$z
  if (method != "heckman" && (!length(y) || !length(p))) {
    stop("Choose the outcome and the endogenous regressor(s).")
  }
  rhs <- function(...) {
    t <- c(...)
    if (length(t)) paste(t, collapse = " + ") else "1"
  }
  conf <- as.numeric(req$boot$confidence %||% 0.95)
  B <- as.integer(req$boot$samples %||% 1000)
  seed <- as.integer(req$boot$seed %||% 1)
  # (the same ranges as the project settings allow)
  if (!is.finite(B) || B < 10 || B > 100000) {
    stop(sprintf("Bootstrap samples must be between 10 and 100,000 (got %s).", req$boot$samples %||% "none"))
  }
  if (!is.finite(conf) || conf < 0.5 || conf >= 1) {
    stop(sprintf("The confidence level must lie between 0.5 and 1 (got %s).", req$boot$confidence %||% "none"))
  }
  ols <- sprintf("ols <- lm(%s ~ %s, data = data)", y, rhs(x, p))
  # Only the instrument methods need packages: the copula correction is base R, so its script runs anywhere.
  needs_ivreg <- method %in% c("iv", "het", "hm")
  body <- c(
    if (needs_ivreg) "suppressPackageStartupMessages({ library(ivreg); library(lmtest) })",
    "data <- data[complete.cases(data), ]",
    ps_constant_code("data", unname(f$fr$v), names(f$fr$v), "These variables have a single value in the complete cases"),
    "# For comparison: ordinary least squares, which assumes the regressors are exogenous.", ols
  )
  pkgs <- if (needs_ivreg) "ivreg" else character(0)
  if (method == "iv") {
    if (!length(z)) {
      stop("Choose at least one instrument (a variable that affects the outcome only through the endogenous regressor).")
    }
    if (length(z) < length(p)) {
      stop("Two-stage least squares needs at least as many instruments as endogenous regressors.")
    }
    body <- c(
      body,
      "# Two-stage least squares: the endogenous regressors replaced by their prediction from the instruments and the exogenous regressors.",
      sprintf("fit <- ivreg(%s ~ %s | %s, data = data)", y, rhs(x, p), rhs(x, z)),
      "res <- summary(fit, diagnostics = TRUE)  # weak instruments, Wu-Hausman, Sargan",
      sprintf("ci <- confint(fit, level = %s)", format(conf))
    )
  } else if (method == "copula") {
    # Two choices where REndo's versions and estimators differ: the fit (augmented OLS, or with a single continuous
    # endogenous regressor the copula likelihood that REndo::copulaCorrection maximises) and the rule that keeps
    # P* finite at the smallest and largest values (REndo 2.4.10 and later, after Qian, Koschmann & Xie 2024:
    # n / (n + 1); up to 2.4.9: 1e-7 from 0 and 1).
    cfit <- req$copulaFit %||% "ols"
    if (!cfit %in% c("ols", "ml")) stop("Invalid copula estimator in the request.")
    crule <- req$copulaPstar %||% "qkx"
    if (!crule %in% c("qkx", "legacy")) stop("Invalid P* rule in the request.")
    if (cfit == "ml" && length(p) != 1) {
      stop("The copula likelihood handles one continuous endogenous regressor; with several, choose augmented OLS.")
    }
    pstar_lines <- if (crule == "qkx") {
      c(
        "# P* exactly as REndo 2.4.10 to 2.5.0 (copulaCorrectionContinuous_pstar, after Qian, Koschmann & Xie 2024):",
        "# the largest value's CDF of 1 is pulled to",
        "# n / (n + 1) so that qnorm stays finite, and a P* of exactly 0 (the median value of an even n) is set to",
        "# 1 / (n + 1), REndo's own guard; it moves one case by less than 1 / n.",
        "pstar <- function(v) {",
        "  H <- stats::ecdf(v); U <- H(v); n <- length(v)",
        "  U[U == 0] <- 1 - n / (n + 1); U[U == 1] <- n / (n + 1)",
        "  s <- stats::qnorm(U); s[s == 0] <- 1 - n / (n + 1)",
        "  s",
        "}"
      )
    } else {
      c(
        "# P* as REndo up to 2.4.9 (copulaCorrectionContinuous_pstar): the largest value's CDF of 1 is pulled to",
        "# 1 - 1e-7 (P* about 5.2, whatever n), and a P* of exactly 0 is set to 1e-7. The published REndo examples",
        "# (Gui et al. 2023, Hult et al. 2018) were computed this way.",
        "pstar <- function(v) {",
        "  H <- stats::ecdf(v); U <- H(v)",
        "  U[U == 0] <- 1e-7; U[U == 1] <- 1 - 1e-7",
        "  s <- stats::qnorm(U); s[s == 0] <- 1e-7",
        "  s",
        "}"
      )
    }
    fit_lines <- if (cfit == "ols") {
      c(
        "# Gaussian copula control function (Park & Gupta 2012; augmented OLS): P* = qnorm(empirical CDF of P) enters",
        "# as an extra regressor; its coefficient tests endogeneity. REndo::copulaCorrection estimates this way with two",
        "# or more continuous endogenous regressors (with one, it maximises the copula likelihood instead).",
        "# Standard errors and intervals by a case bootstrap (the P* are recomputed per sample).",
        pstar_lines,
        sprintf(
          "fit_copula <- function(d) { %s; lm(%s ~ %s, data = d) }",
          paste(sprintf("d$PStar.%s <- pstar(d$%s)", p, p), collapse = "; "), y, rhs(x, p, paste0("PStar.", p))
        ),
        "boot_coef <- function(f) coef(f)"
      )
    } else {
      c(
        "# Gaussian copula maximum likelihood (Park & Gupta 2012), as REndo::copulaCorrection fits a single continuous",
        "# endogenous regressor: the errors are normal, and a Gaussian copula with correlation rho joins them to P",
        "# through P* = qnorm(empirical CDF of P); a rho away from 0 indicates endogeneity. The log-likelihood is REndo's",
        "# (copulaCorrection_LL_rcpp), with its bounds on the errors' normal CDF before qnorm (1e-4 and 0.999998), rho",
        "# as tanh and sigma as exp of free parameters, started from OLS with rho = 0 and sigma = 1. REndo minimises it",
        "# by Nelder-Mead (optimx); here BFGS, which reaches the maximum more closely.",
        "# Standard errors and intervals by a case bootstrap (the P* are recomputed per sample).",
        pstar_lines,
        "copula_nll <- function(par, yv, X, ps) {",
        "  k <- ncol(X); rho <- tanh(par[k + 1]); sigma <- exp(par[k + 2])",
        "  e <- yv - drop(X %*% par[1:k])",
        "  u <- pmin(pmax(stats::pnorm(e, 0, sigma), 1e-4), 0.999998)",
        "  es <- stats::qnorm(u)",
        "  s <- sum(rho^2 * (ps^2 + es^2) / (2 * (1 - rho^2)) - rho * ps * es / (1 - rho^2))",
        "  -(-length(yv) / 2 * log(1 - rho^2) - s + sum(stats::dnorm(e, 0, sigma, log = TRUE)))",
        "}",
        sprintf(
          "fit_copula <- function(d) {\n  X <- model.matrix(~ %s, d); yv <- d$%s\n  start <- c(stats::lm.fit(X, yv)$coefficients, rho = 0, sigma = 0)",
          rhs(x, p), y
        ),
        sprintf(
          "  o <- stats::optim(start, copula_nll, yv = yv, X = X, ps = pstar(d$%s), method = \"BFGS\", control = list(maxit = 10000, reltol = 1e-12))",
          p
        ),
        "  k <- ncol(X)",
        "  list(coefficients = stats::setNames(o$par[1:k], colnames(X)), rho = unname(tanh(o$par[k + 1])), sigma = unname(exp(o$par[k + 2])),",
        "    logLik = -o$value, npar = k + 2, convergence = o$convergence)",
        "}",
        "boot_coef <- function(f) c(f$coefficients, rho = f$rho, sigma = f$sigma)"
      )
    }
    body <- c(
      body,
      fit_lines,
      "fit <- fit_copula(data)",
      sprintf("set.seed(%d)", seed),
      sprintf(
        "boots <- sapply(seq_len(%d), function(i) boot_coef(fit_copula(data[sample.int(nrow(data), replace = TRUE), , drop = FALSE])))",
        B
      ),
      "se <- apply(boots, 1, sd)",
      sprintf(
        "ci <- t(apply(boots, 1, stats::quantile, probs = c(%s, %s)))",
        format((1 - conf) / 2),
        format(1 - (1 - conf) / 2)
      ),
      if (cfit == "ols") "est <- coef(fit)" else "est <- fit$coefficients; se_all <- se; ci_all <- ci; se <- se[names(est)]; ci <- ci[names(est), , drop = FALSE]",
      "z <- est / se",
      "res <- cbind(Estimate = est, `Std. Error` = se, `z value` = z, `Pr(>|z|)` = 2 * stats::pnorm(-abs(z)))",
      if (cfit == "ml") "copula_ml <- c(rho = fit$rho, sigma = fit$sigma, logLik = fit$logLik, AIC = -2 * fit$logLik + 2 * fit$npar, BIC = -2 * fit$logLik + log(nrow(data)) * fit$npar)",
      "# The method needs non-normal endogenous regressors (otherwise P* is collinear with P): Shapiro-Wilk tests.",
      sprintf("normality <- sapply(%s, function(v) stats::shapiro.test(utils::head(data[[v]], 5000))$p.value)", ps_q(p))
    )
  } else if (method == "het") {
    hx <- f$v(req$hetRegressors %||% req$exogenous)
    if (!length(hx)) {
      stop("Choose the exogenous regressors whose heteroskedasticity builds the instruments.")
    }
    if (length(p) != 1) {
      stop("Heteroskedasticity-based instruments need exactly one endogenous regressor.")
    }
    body <- c(
      body,
      "# Heteroskedasticity-based instruments (Lewbel 2012), as REndo::hetErrorsIV: (X - mean X) times the",
      "# residuals of the endogenous regressor on the exogenous ones; they work only if those residuals are heteroskedastic.",
      sprintf("e <- residuals(lm(%s ~ %s, data = data))", p, rhs(x)),
      sprintf("data$IIV.%s <- (data$%s - mean(data$%s)) * e", hx, hx, hx),
      sprintf(
        "bp <- sapply(%s, function(v) lmtest::bptest(stats::reformulate(v, \"%s\"), studentize = TRUE, data = data)$p.value[[1]])",
        ps_q(hx),
        p
      ),
      sprintf("fit <- ivreg(%s ~ %s | %s, data = data)", y, rhs(x, p), rhs(x, paste0("IIV.", hx))),
      "res <- summary(fit, diagnostics = TRUE)",
      sprintf("ci <- confint(fit, level = %s)", format(conf))
    )
  } else if (method == "hm") {
    if (length(p) != 1) stop("Higher-moment instruments need exactly one endogenous regressor.")
    types <- unlist(req$hmTypes)
    if (!length(types) || !all(types %in% c("g", "gp", "gy", "yp", "p2", "y2"))) {
      stop("Choose the internal instruments.")
    }
    hx <- f$v(req$hetRegressors %||% req$exogenous)
    if (any(types %in% c("g", "gp", "gy")) && !length(hx)) {
      stop("These instruments need exogenous regressors.")
    }
    dm <- function(e) sprintf("(%s - mean(%s))", e, e)
    lines <- unlist(lapply(types, function(t) {
      switch(t,
        g = sprintf("data$IIV.isg.gisx2.regis%s <- %s", hx, dm(sprintf("data$%s^2", hx))),
        gp = sprintf(
          "data$IIV.isgp.gisx2.regis%s <- %s * %s",
          hx,
          dm(sprintf("data$%s^2", hx)),
          dm(sprintf("data$%s", p))
        ),
        gy = sprintf(
          "data$IIV.isgy.gisx2.regis%s <- %s * %s",
          hx,
          dm(sprintf("data$%s^2", hx)),
          dm(sprintf("data$%s", y))
        ),
        yp = sprintf("data$IIV.isyp <- %s * %s", dm(sprintf("data$%s", y)), dm(sprintf("data$%s", p))),
        p2 = sprintf("data$IIV.isp2 <- %s^2", dm(sprintf("data$%s", p))),
        y2 = sprintf("data$IIV.isy2 <- %s^2", dm(sprintf("data$%s", y)))
      )
    }))
    inst <- sub("^data\\$", "", sub(" <-.*$", "", lines))
    body <- c(
      body,
      "# Higher-moment instruments (Lewbel 1997), as REndo::higherMomentsIV (g(x) = x^2): products of",
      "# de-meaned variables; they need non-normal, skewed regressors.", lines,
      sprintf("fit <- ivreg(%s ~ %s | %s, data = data)", y, rhs(x, p), rhs(x, inst)),
      "res <- summary(fit, diagnostics = TRUE)",
      sprintf("ci <- confint(fit, level = %s)", format(conf))
    )
  } else if (method == "liv") {
    if (length(p) != 1 || length(x)) {
      stop("Latent instrumental variables take one endogenous regressor and no other regressors (y ~ P).")
    }
    pkgs <- c("optimx", "mvtnorm", "corpcor")
    body <- c(
      body,
      "suppressPackageStartupMessages({ library(optimx); library(mvtnorm) })",
      "# Latent instrumental variables (Ebbes, Wedel, Boeckenholt & Steerneman 2005), as REndo::latentIV: P is split",
      "# into a latent discrete instrument (two groups with means pi1, pi2; probability theta5 of group 1) and an error",
      "# correlated with the outcome's error (variances theta6, theta8; covariance theta7). Maximum likelihood.",
      sprintf("yp <- cbind(data$%s, data$%s)", y, p),
      "liv_ll <- function(par) {",
      "  b0 <- par[1]; a1 <- par[2]; pt <- exp(par[\"theta5\"]); pt <- pt / (1 + pt)",
      "  s2e <- par[\"theta6\"]; s2v <- par[\"theta8\"]; sev <- par[\"theta7\"]",
      "  V <- matrix(c(a1 * a1 * s2v + 2 * a1 * sev + s2e, a1 * s2v + sev, a1 * s2v + sev, s2v), 2, 2)",
      "  l1 <- dmvnorm(yp, mean = c(b0 + a1 * par[\"pi1\"], par[\"pi1\"]), sigma = V, log = TRUE)",
      "  l2 <- dmvnorm(yp, mean = c(b0 + a1 * par[\"pi2\"], par[\"pi2\"]), sigma = V, log = TRUE)",
      "  m <- pmax(log(pt) + l1, log(1 - pt) + l2)",
      "  -sum(m + log(pt * exp(l1 - m) + (1 - pt) * exp(l2 - m)))",
      "}",
      "# Start: the OLS coefficients and REndo's starting values for the mixture.",
      sprintf(
        "start <- c(coef(lm(%s ~ %s, data = data)), pi1 = mean(data$%s), pi2 = mean(data$%s) + sd(data$%s), theta5 = 0.5, theta6 = 1, theta7 = 0.5, theta8 = 1)",
        y,
        p,
        p,
        p,
        p
      ),
      "opt <- optimx(par = start, fn = liv_ll, method = \"Nelder-Mead\", hessian = TRUE, itnmax = 10000, control = list(trace = 0, dowarn = FALSE))",
      "raw <- unlist(coef(opt)[1, ]); est <- raw; est[\"theta5\"] <- exp(raw[\"theta5\"]) / (1 + exp(raw[\"theta5\"]))",
      "H <- attr(opt, \"details\")[, \"nhatend\"][[1]]",
      "# Standard errors: inverse Hessian, with the delta method for the probability theta5.",
      "D <- diag(ifelse(names(est) == \"theta5\", exp(raw[\"theta5\"]) / (exp(raw[\"theta5\"]) + 1)^2, 1))",
      "V <- D %*% corpcor::pseudoinverse(H) %*% D",
      "se <- sqrt(diag(V)); z <- est / se",
      "res <- cbind(Estimate = est, `Std. Error` = se, `z-score` = z, `Pr(>|z|)` = 2 * pt(-abs(z), df = nrow(data) - 1))",
      sprintf(
        "rownames(res) <- c(\"(Intercept)\", \"%s\", \"pi1\", \"pi2\", \"theta5\", \"theta6\", \"theta7\", \"theta8\")",
        p
      ),
      sprintf(
        "ci <- cbind(est - stats::qnorm(%s) * se, est + stats::qnorm(%s) * se)",
        format(1 - (1 - conf) / 2),
        format(1 - (1 - conf) / 2)
      ),
      "converged <- opt$convcode[1] == 0"
    )
  } else {
    s <- f$v(req$selection$outcome)
    w <- f$v(req$selection$regressors)
    if (!length(s) || !length(w) || !length(y)) {
      stop("Choose the selection indicator, its regressors and the outcome.")
    }
    hm <- req$heckmanMethod %||% "ml"
    if (!hm %in% c("ml", "2step")) stop("Invalid Heckman estimation method in the request.")
    pkgs <- "sampleSelection"
    body <- c(
      "suppressPackageStartupMessages(library(sampleSelection))",
      "# Rows with a missing outcome are kept: they are the unselected cases (the outcome is not observed).",
      sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(s, w))),
      sprintf("data$%s <- as.integer(data$%s != 0)", s, s),
      "# Heckman selection model: a probit for being selected, and the outcome equation corrected for selection.",
      sprintf("fit <- selection(%s ~ %s, %s ~ %s, data = data, method = \"%s\")", s, rhs(w), y, rhs(x), hm),
      "res <- summary(fit)$estimate",
      sprintf("ci <- confint(fit, level = %s)", format(conf))
    )
  }
  inputs <- list(data = f$fr$data)
  title <- c(
    iv = "Instrumental variables (ivreg)",
    copula = "Gaussian copula correction",
    het = "Heteroskedasticity-based instruments (Lewbel 2012)",
    hm = "Higher-moment instruments (Lewbel 1997)",
    liv = "Latent instrumental variables (Ebbes et al. 2005)",
    heckman = "Heckman selection model (sampleSelection)"
  )[[method]]
  if (export) {
    return(ps_script(
      title, pkgs, inputs, body,
      c(
        if (method != "heckman") "summary(ols)",
        "res",
        if (method == "copula" && identical(req$copulaFit, "ml")) "copula_ml",
        if (method == "copula") "normality"
      )
    ))
  }
  env <- ps_run(body, inputs)
  back <- f$fr$back
  for (q in p) back[[paste0("PStar.", q)]] <- paste0("P* (", f$fr$back[[q]], ")")
  diag <- list()
  if (method %in% c("iv", "het", "hm")) {
    dg <- env$res$diagnostics
    for (i in seq_len(nrow(dg))) diag[[length(diag) + 1]] <- list(test = rownames(dg)[i], df1 = dg[i, 1], df2 = dg[i, 2], stat = dg[i, 3], p = dg[i, 4])
  }
  coefs <- if (method == "heckman") {
    ix <- env$fit$param$index
    eq <- rep("error terms", nrow(env$res))
    eq[ix$betaS] <- "selection"
    eq[ix$betaO] <- "outcome"
    ps_coef_rows(env$res, back, env$ci, eq)
  } else {
    ps_coef_rows(if (method %in% c("copula", "liv")) env$res else stats::coef(env$res), back, env$ci)
  }
  if (method == "copula" && !is.null(env$copula_ml) && !identical(env$fit$convergence, 0L)) {
    env$.warnings <- c(env$.warnings, "The copula likelihood's optimiser did not report convergence; check the estimates.")
  }
  if (method == "liv") {
    names_liv <- c(
      pi1 = "Mean of P, group 1 (pi1)",
      pi2 = "Mean of P, group 2 (pi2)",
      theta5 = "Probability of group 1 (theta5)",
      theta6 = "Outcome error variance (theta6)",
      theta7 = "Error covariance (theta7)",
      theta8 = "Regressor error variance (theta8)"
    )
    for (i in seq_along(coefs)) if (coefs[[i]]$term %in% names(names_liv)) coefs[[i]]$term <- names_liv[[coefs[[i]]$term]]
    if (!isTRUE(env$converged)) {
      env$.warnings <- c(env$.warnings, "The optimiser did not report convergence; check the estimates.")
    }
  }
  ps_json(list(
    method = method,
    n = if (method %in% c("heckman", "liv") || (method == "copula" && is.list(env$fit) && !inherits(env$fit, "lm"))) nrow(env$data) else stats::nobs(env$fit),
    coefficients = coefs,
    ols = if (method == "heckman") list() else ps_coef_rows(stats::coef(summary(env$ols)), back, stats::confint(env$ols, level = conf)),
    diagnostics = diag,
    normality = if (method == "copula") lapply(names(env$normality), function(k) list(variable = ps_back(k, f$fr$back, FALSE), p = unname(env$normality[[k]]))) else list(),
    heteroskedasticity = if (method == "het") lapply(names(env$bp), function(k) list(variable = ps_back(k, f$fr$back, FALSE), p = unname(env$bp[[k]]))) else list(),
    selection = if (method == "heckman") list(selected = sum(env$data[[f$v(req$selection$outcome)]] == 1), total = nrow(env$data)) else NULL,
    boot = if (method == "copula") list(samples = B, confidence = conf) else NULL,
    copulaFit = if (method == "copula") req$copulaFit %||% "ols" else NULL,
    copulaPstar = if (method == "copula") req$copulaPstar %||% "qkx" else NULL,
    # (copula likelihood: rho and sigma with their bootstrap SEs and intervals, the log-likelihood (REndo prints its
    # negative, the minimised value, as the log-likelihood), AIC and BIC)
    copulaMl = if (method == "copula" && !is.null(env$copula_ml)) {
      list(
        rho = unname(env$copula_ml[["rho"]]),
        rhoSe = unname(env$se_all[["rho"]]),
        rhoCi = unname(env$ci_all["rho", ]),
        sigma = unname(env$copula_ml[["sigma"]]),
        sigmaSe = unname(env$se_all[["sigma"]]),
        sigmaCi = unname(env$ci_all["sigma", ]),
        logLik = unname(env$copula_ml[["logLik"]]),
        aic = unname(env$copula_ml[["AIC"]]),
        bic = unname(env$copula_ml[["BIC"]]),
        converged = identical(env$fit$convergence, 0L)
      )
    },
    warnings = env$.warnings,
    engine = ps_engine(ps_endo_pkg(method))
  ))
}
