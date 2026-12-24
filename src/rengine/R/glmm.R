# Generalized linear mixed models by adaptive Gauss-Hermite quadrature with GLMMadaptive
# (Rizopoulos): Poisson, negative binomial, their zero-inflated forms (with their own fixed and random
# effects in the zero part) and binomial outcomes, with random intercepts and slopes for one grouping
# (clusters, or the person in repeated measures). Data are long (one row per observation) or wide (one
# column per occasion, with time scores: Mplus's growth models for counts, i s | u1@0 u2@1 ...). In long data
# lme4's glmer (binomial and Poisson) and glmmTMB (every family, and a model for the negative binomial's dispersion)
# fit by the Laplace approximation instead.

PS_GLMM_FAMILIES <- c(
  poisson = "poisson()", negbin = "GLMMadaptive::negative.binomial()", zip = "zi.poisson()",
  zinb = "zi.negative.binomial()", binomial = "binomial()"
)

# glmmTMB's families (zero inflation is its ziformula; nbinom2: variance mu + mu^2 / theta, as GLMMadaptive's;
# nbinom1: variance mu (1 + alpha); compois: Conway-Maxwell-Poisson, dispersion 1 / nu; these two glmmTMB only).
PS_GLMM_TMB_FAMILIES <- c(
  poisson = "poisson()", negbin = "nbinom2()", zip = "poisson()", zinb = "nbinom2()", binomial = "binomial()",
  nbinom1 = "nbinom1()", compois = "compois()"
)
# The families with a dispersion parameter glmmTMB models on the log scale (its dispformula).
PS_GLMM_DISP <- c("negbin", "zinb", "nbinom1", "compois")

PS_GLMM_DELTA <- c(
  "# Variances and covariances of the random effects with standard errors by the delta method: GLMMadaptive",
  "# estimates the log-Cholesky factor of their covariance matrix (the log variances when it is diagonal).",
  "re_table <- function(fit, V) {",
  "  D <- fit$D; q <- ncol(D); at <- grep(\"^D_\", colnames(V)); th <- if (length(at) == q * (q + 1) / 2) GLMMadaptive:::chol_transf(D) else log(diag(D))",
  "  toD <- function(th) if (length(th) == q * (q + 1) / 2) unclass(GLMMadaptive:::chol_transf(th))[seq_len(q), seq_len(q), drop = FALSE] else diag(exp(th), q)",
  "  low <- which(lower.tri(D, diag = TRUE), arr.ind = TRUE)",
  "  vec <- function(th) { M <- toD(th); M[low] }",
  "  J <- sapply(seq_along(th), function(i) { h <- 1e-6 * max(1, abs(th[i])); e <- replace(numeric(length(th)), i, h); (vec(th + e) - vec(th - e)) / (2 * h) })",
  "  Vd <- matrix(J, ncol = length(th)) %*% V[at, at, drop = FALSE] %*% t(matrix(J, ncol = length(th)))",
  "  data.frame(a = colnames(D)[low[, 2]], b = rownames(D)[low[, 1]], est = D[low], se = sqrt(pmax(diag(Vd), 0)))",
  "}"
)

ps_glmm <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  family <- req$family %||% "poisson"
  if (!family %in% names(PS_GLMM_TMB_FAMILIES)) stop("Invalid family in the request.")
  zi <- family %in% c("zip", "zinb")
  layout <- req$layout %||% "long"
  if (!layout %in% c("long", "wide")) stop("Invalid data layout in the request.")
  predictors <- unlist(req$predictors) %||% character(0)
  categorical <- unlist(req$categorical) %||% character(0)
  slopes <- unlist(req$slopes) %||% character(0)
  zif <- unlist(req$ziPredictors) %||% character(0)
  zir <- isTRUE(req$ziRandom)
  # Interaction terms of predictors (long data): each a set of two or more predictors, entered as a:b in R (the product
  # of numeric ones; with a categorical one, a product per dummy).
  # (terms of equal length arrive from JSON as a matrix, one row per term; otherwise as a list)
  ints <- ps_string_rows(req$interactions)
  # Interaction terms of the zero part's predictors (long data, zero-inflated families).
  zints <- ps_string_rows(req[["ziInteractions", exact = TRUE]])
  # Uncorrelated random effects: a diagonal covariance matrix (GLMMadaptive's ||), only variances estimated.
  uncorrelated <- isTRUE(req$uncorrelated)
  # The engine: GLMMadaptive (adaptive quadrature), or lme4's glmer (the Laplace approximation) for binary, binomial
  # and Poisson outcomes in long data.
  engine <- req[["engine", exact = TRUE]]
  if (!is.null(engine) && !(is.character(engine) && length(engine) == 1 && engine %in% c("glmer", "glmmTMB"))) {
    stop("Invalid engine in the request.")
  }
  glmer <- identical(engine, "glmer")
  tmb <- identical(engine, "glmmTMB")
  if (glmer && (!family %in% c("binomial", "poisson") || layout != "long" || isTRUE(req$robust))) {
    stop("lme4's Laplace approximation is available for binomial and Poisson outcomes in long data, without robust standard errors.")
  }
  if (family %in% c("nbinom1", "compois") && !tmb) {
    stop("The nbinom1 and Conway-Maxwell-Poisson families are available with glmmTMB.")
  }
  if (tmb && (layout != "long" || isTRUE(req$robust))) {
    stop("glmmTMB is available with long data, without robust standard errors.")
  }
  # glmmTMB: predictors of the negative binomial's dispersion (log theta; glmmTMB's dispformula).
  dispersion <- unlist(req[["dispPredictors", exact = TRUE]]) %||% character(0)
  if (length(dispersion) && !(tmb && family %in% PS_GLMM_DISP)) {
    stop("A model for the dispersion is available with glmmTMB and a negative binomial or Conway-Maxwell-Poisson family.")
  }
  if (!zi && (length(zif) || zir || length(zints))) stop("Zero-part effects need a zero-inflated family.")
  k <- req$quadrature %||% 11
  if (!(is.numeric(k) && length(k) == 1 && k == round(k) && k >= 1 && k <= 51)) {
    stop("Choose between 1 and 51 quadrature points.")
  }
  # glmer: lme4's nAGQ, 1 (the Laplace approximation) or adaptive Gauss-Hermite points, which lme4 allows for one
  # random intercept only (SAS PROC NLMIXED's adaptive quadrature gives the same values at the same points).
  gq <- req[["glmerPoints", exact = TRUE]] %||% 1
  if (!(is.numeric(gq) && length(gq) == 1 && gq == round(gq) && gq >= 1 && gq <= 25)) {
    stop("Choose between 1 and 25 quadrature points for lme4's glmer.")
  }
  if (gq > 1 && !glmer) stop("Quadrature points for glmer apply to the glmer engine.")
  if (gq > 1 && length(unlist(req$slopes))) {
    stop("lme4's adaptive quadrature (more than 1 point) is for a random intercept only; with random slopes choose 1 point (Laplace) or GLMMadaptive.")
  }
  robust <- isTRUE(req$robust)
  trials <- req$trials
  if (!is.null(trials) && (family != "binomial" || layout != "long")) {
    stop("Trials apply to a binomial outcome in long data.")
  }
  if (layout == "wide") {
    occ <- unlist(req$occasions)
    times <- as.numeric(unlist(req$times))
    if (length(occ) < 2 || length(times) != length(occ) || any(!is.finite(times))) {
      stop("Give at least two occasions, each with a time score.")
    }
    if (length(categorical)) stop("Categorical covariates are available with long data.")
    if (length(ints) || length(zints)) stop("Interaction terms are available with long data.")
    fr <- ps_long_frame(req, c(occ, predictors))
    vo <- unname(fr$v[occ])
    vp <- unname(fr$v[predictors])
    if (any(vp %in% c("id", "time", "y"))) {
      stop("In wide data a covariate cannot be named id, time or y (the long data's columns).")
    }
    # (in wide data the predictors are time and time-invariant covariates; "time" names the time scores)
    nm <- c(time = "time", setNames(vp, predictors))
    fixed <- c("time", vp)
    rs <- unname(nm[slopes])
    zf <- unname(nm[zif])
    if (anyNA(rs) || anyNA(zf)) {
      stop("Random slopes and zero-part predictors must be among the predictors.")
    }
    prep <- c(
      "# Wide data (one column per occasion) to long: one row per person and occasion.",
      sprintf("y_wide <- as.matrix(data[, %s]); times <- %s", ps_q(vo), paste(deparse(times), collapse = "")),
      "d <- data.frame(id = rep(seq_len(nrow(data)), each = ncol(y_wide)), time = rep(times, nrow(data)), y = as.vector(t(y_wide)))",
      if (length(vp)) sprintf("d[%s] <- data[rep(seq_len(nrow(data)), each = ncol(y_wide)), %s]", ps_q(vp), ps_q(vp)),
      "d <- d[complete.cases(d), , drop = FALSE]  # (a missing occasion is left out of that person's likelihood)"
    )
    yv <- "y"
    idv <- "id"
  } else {
    outcome <- req$outcome
    cluster <- req$cluster
    if (!is.character(outcome) || !is.character(cluster) || outcome == cluster || any(c(outcome, cluster) %in% predictors)) {
      stop("Choose the outcome, the cluster column and different predictors.")
    }
    if (!all(categorical %in% predictors) || !all(slopes %in% setdiff(predictors, categorical)) || !all(zif %in% predictors)) {
      stop("Invalid predictors in the request.")
    }
    for (t in ints) {
      if (length(t) < 2 || !all(t %in% predictors) || anyDuplicated(t)) {
        stop("An interaction term combines two or more different predictors.")
      }
    }
    for (t in zints) {
      if (length(t) < 2 || !all(t %in% zif) || anyDuplicated(t)) {
        stop("An interaction term of the zero part combines two or more different predictors of the zero part.")
      }
    }
    if (any(dispersion %in% c(outcome, cluster, categorical)) || anyDuplicated(dispersion)) {
      stop("The dispersion's predictors are numeric columns other than the outcome and the clusters.")
    }
    fr <- ps_long_frame(req, unique(c(outcome, cluster, predictors, trials, dispersion)))
    yv <- unname(fr$v[outcome])
    idv <- unname(fr$v[cluster])
    vp <- unname(fr$v[predictors])
    fixed <- c(vp, vapply(ints, function(t) paste(fr$v[t], collapse = ":"), ""))
    rs <- unname(fr$v[slopes])
    zf <- c(unname(fr$v[zif]), vapply(zints, function(t) paste(fr$v[t], collapse = ":"), ""))
    dv <- unname(fr$v[dispersion])
    prep <- c(
      if (length(categorical)) {
        c(
          "# Categorical predictors: factors with their category names, dummies against the first category",
          vapply(categorical, function(n) ps_bt_factor_line(req, fr, n), "", USE.NAMES = FALSE)
        )
      },
      "d <- data[complete.cases(data), , drop = FALSE]  # cases with every variable",
      if (length(categorical)) "d <- droplevels(d)  # (a category no complete case has gets no dummy)"
    )
  }
  # (lme4 stops with "grouping factors must have > 1 sampled level", GLMMadaptive with a singular matrix)
  prep <- c(
    prep,
    sprintf(
      "if (length(unique(d[[\"%s\"]])) < 2) stop(\"A mixed model needs two or more clusters (persons in wide data); the analysed cases have one.\")",
      idv
    )
  )
  if (family %in% c("poisson", "negbin", "zip", "zinb", "nbinom1", "compois")) {
    prep <- c(
      prep,
      sprintf(
        "if (any(d[[\"%s\"]] < 0 | d[[\"%s\"]] != round(d[[\"%s\"]]))) stop(\"A count outcome takes the values 0, 1, 2, ...\")",
        yv,
        yv,
        yv
      )
    )
  }
  if (family == "binomial" && is.null(trials)) {
    prep <- c(
      prep,
      sprintf(
        "u <- sort(unique(d[[\"%s\"]])); if (length(u) != 2) stop(\"A binomial outcome without trials must be binary.\"); d[[\"%s\"]] <- as.integer(d[[\"%s\"]] == u[2])",
        yv,
        yv,
        yv
      )
    )
  }
  lhs <- if (!is.null(trials)) sprintf("cbind(%s, %s - %s)", yv, fr$v[[trials]], yv) else yv
  rhs <- function(v) if (length(v)) paste(v, collapse = " + ") else "1"
  call <- if (family %in% names(PS_GLMM_FAMILIES)) sprintf(
    "fit <- mixed_model(fixed = %s ~ %s, random = ~ %s %s %s, data = d, family = %s%s, nAGQ = %d, control = list(tol1 = 1e-8, tol2 = 1e-8, tol3 = 1e-12))",
    lhs,
    rhs(fixed),
    rhs(rs),
    if (uncorrelated && length(rs)) "||" else "|",
    idv,
    PS_GLMM_FAMILIES[[family]],
    if (zi) sprintf(", zi_fixed = ~ %s%s", rhs(zf), if (zir) sprintf(", zi_random = ~ 1 | %s", idv) else "") else "",
    as.integer(k)
  ) else ""
  # (lme4's random-effect terms, glmmTMB's too: one term with the intercept and the slopes, or one each when uncorrelated)
  rand <- if (uncorrelated && length(rs)) {
    paste(c(sprintf("(1 | %s)", idv), sprintf("(0 + %s | %s)", rs, idv)), collapse = " + ")
  } else {
    sprintf("(%s | %s)", paste(c("1", rs), collapse = " + "), idv)
  }
  if (tmb) {
    call <- sprintf(
      "fit <- glmmTMB(%s ~ %s + %s, data = d, family = %s%s%s)",
      lhs,
      rhs(fixed),
      rand,
      PS_GLMM_TMB_FAMILIES[[family]],
      if (zi) sprintf(", ziformula = ~ %s%s", rhs(zf), if (zir) sprintf(" + (1 | %s)", idv) else "") else "",
      if (length(dispersion)) sprintf(", dispformula = ~ %s", rhs(dv)) else ""
    )
  }
  if (glmer) {
    call <- sprintf(
      "fit <- glmer(%s ~ %s + %s, data = d, family = %s, nAGQ = %d, control = glmerControl(optimizer = \"bobyqa\", optCtrl = list(maxfun = 1e5, rhoend = 1e-10)))",
      lhs,
      rhs(fixed),
      rand,
      family,
      as.integer(gq)
    )
  }
  body <- if (tmb) {
    c(
      "suppressPackageStartupMessages(library(glmmTMB))", prep,
      "# Maximum likelihood with the Laplace approximation (glmmTMB: TMB's automatic differentiation, nlminb).",
      call,
      "V <- vcov(fit, full = TRUE)  # standard errors from the inverse Hessian",
      "cf <- summary(fit)$coefficients",
      "# The random effects' variances and covariances (glmmTMB gives no standard errors for them); the zero part's",
      "# are marked zi_.",
      "re <- do.call(rbind, lapply(c(\"cond\", \"zi\"), function(part) {",
      "  vc <- VarCorr(fit)[[part]]",
      "  if (is.null(vc)) return(NULL)",
      "  do.call(rbind, lapply(vc, function(M) {",
      "    low <- which(lower.tri(M, diag = TRUE), arr.ind = TRUE)",
      "    pre <- if (part == \"zi\") \"zi_\" else \"\"",
      "    data.frame(a = paste0(pre, colnames(M)[low[, 2]]), b = paste0(pre, rownames(M)[low[, 1]]), est = M[low], se = NA_real_)",
      "  }))",
      "}))",
      "# Convergence: the optimiser's code and a positive-definite Hessian (glmmTMB's own warning otherwise).",
      "converged <- identical(as.integer(fit$fit$convergence), 0L) && isTRUE(fit$sdr$pdHess)"
    )
  } else if (glmer) {
    c(
      "suppressPackageStartupMessages(library(lme4))", prep,
      if (gq == 1) {
        "# Maximum likelihood with the Laplace approximation (lme4's glmer, nAGQ = 1; the bobyqa optimizer)."
      } else {
        sprintf("# Maximum likelihood by adaptive Gauss-Hermite quadrature, %d points (lme4's glmer, nAGQ; the bobyqa optimizer).", as.integer(gq))
      },
      call,
      "V <- as.matrix(vcov(fit))  # standard errors from the inverse Hessian",
      "# The random effects' variances (and covariances): lme4 gives no standard errors for them.",
      "vc <- as.data.frame(VarCorr(fit))",
      "re <- data.frame(a = vc$var1, b = ifelse(is.na(vc$var2), vc$var1, vc$var2), est = vc$vcov, se = NA_real_)",
      "# Convergence: the optimiser's code and lme4's convergence checks (a gradient or Hessian warning). A singular",
      "# fit (a variance at 0, or a correlation of +-1) is a maximum on the boundary, reported apart (isSingular).",
      "conv <- fit@optinfo$conv",
      "conv_messages <- grep(\"singular\", conv$lme4$messages, value = TRUE, invert = TRUE)",
      "converged <- identical(as.integer(conv$opt), 0L) && is.null(conv$lme4$code) && !length(conv_messages)",
      "singular <- isSingular(fit)"
    )
  } else c(
    "suppressPackageStartupMessages(library(GLMMadaptive))", prep,
    sprintf(
      "# Adaptive Gauss-Hermite quadrature with %d points per random effect; maximum likelihood (with tighter",
      as.integer(k)
    ),
    "# convergence criteria than GLMMadaptive's defaults, which stop up to 0.001 short of the maximum on flat likelihoods).",
    call,
    sprintf(
      "V <- vcov(fit%s)  # %s",
      if (robust) ", sandwich = TRUE" else "",
      if (robust) "robust (sandwich) standard errors, as Mplus's MLR" else "standard errors from the inverse Hessian"
    ),
    PS_GLMM_DELTA,
    "re <- re_table(fit, V)",
    if (uncorrelated && length(rs)) "re <- re[re$a == re$b, , drop = FALSE]  # (uncorrelated: the covariances are 0 by design)"
  )
  inputs <- list(data = fr$data)
  pkg <- if (tmb) "glmmTMB" else if (glmer) "lme4" else "GLMMadaptive"
  if (export) {
    return(ps_script(
      sprintf("Generalized linear mixed model (%s, %s)", family, pkg), pkg, inputs, body,
      c("summary(fit)", "re", "logLik(fit)")
    ))
  }
  env <- ps_run(body, inputs)
  fit <- env$fit
  V <- env$V
  one <- function(b) {
    if (b == "(Intercept)") {
      "Intercept"
    } else if (b %in% names(fr$back)) {
      unname(fr$back[b])
    } else {
      d <- ps_dummy_term(b, env$d)
      if (is.null(d)) b else paste0(fr$back[[d$variable]], " = ", d$level)
    }
  }
  # (an interaction: its parts' names, a dummy as "variable = level", joined by ×)
  term <- function(x) {
    parts <- strsplit(sub("^zi_", "", x), ":", fixed = TRUE)[[1]]
    paste(vapply(parts, one, "", USE.NAMES = FALSE), collapse = " × ")
  }
  tab <- function(beta, at) {
    lapply(seq_along(beta), function(i) {
      se <- sqrt(max(V[at[i], at[i]], 0))
      z <- unname(beta[i]) / se
      list(term = term(names(beta)[i]), est = unname(beta[i]), se = se, z = z, p = 2 * stats::pnorm(-abs(z)))
    })
  }
  # glmmTMB: the summary's coefficient tables (conditional, zero-inflation and dispersion models).
  tmbTab <- function(m) {
    lapply(seq_len(nrow(m)), function(i) {
      se <- unname(m[i, "Std. Error"])
      z <- unname(m[i, "Estimate"]) / se
      list(term = term(rownames(m)[i]), est = unname(m[i, "Estimate"]), se = se, z = z, p = 2 * stats::pnorm(-abs(z)))
    })
  }
  if (tmb) {
    fixedTab <- tmbTab(env$cf$cond)
    zeroTab <- if (zi) tmbTab(env$cf$zi) else NULL
  } else {
    b <- if (glmer) lme4::fixef(fit) else fixef(fit)
    fixedTab <- tab(b, match(names(b), colnames(V)))
    zeroTab <- if (zi) {
      g <- fixef(fit, sub_model = "zero_part")
      tab(g, match(paste0("zi_", names(g)), colnames(V)))
    } else {
      NULL
    }
  }
  re <- env$re
  random <- lapply(seq_len(nrow(re)), function(i) {
    list(
      a = term(re$a[i]), b = if (re$a[i] == re$b[i]) NULL else term(re$b[i]),
      zeroA = startsWith(re$a[i], "zi_"), zeroB = startsWith(re$b[i], "zi_"), est = re$est[i],
      se = if (is.na(re$se[i])) NULL else re$se[i]
    )
  })
  phi <- if (tmb) {
    # (without a dispersion model: one log dispersion, the dispersion model's intercept: log theta for nbinom2,
    # log alpha for nbinom1, log (1 / nu) for compois)
    if (family %in% PS_GLMM_DISP && !length(dispersion)) {
      at <- "disp~(Intercept)"
      list(est = unname(glmmTMB::fixef(fit)$disp[1]), se = sqrt(max(V[at, at], 0)))
    } else {
      NULL
    }
  } else if (!glmer && !is.null(fit$phis)) {
    at <- grep("^phi_", colnames(V))
    list(est = unname(fit$phis[1]), se = sqrt(max(V[at[1], at[1]], 0)))
  } else {
    NULL
  }
  dispTab <- if (tmb && length(dispersion)) tmbTab(env$cf$disp) else NULL
  ll <- logLik(fit)
  ps_json(list(
    family = family,
    layout = layout,
    n = nrow(env$d),
    clusters = length(unique(env$d[[idv]])),
    quadrature = if (glmer) as.integer(gq) else if (tmb) 1L else as.integer(k),
    robust = robust,
    laplace = glmer || tmb,
    tmb = tmb,
    fixed = fixedTab,
    zero = zeroTab,
    random = random,
    logPhi = phi,
    dispersion = dispTab,
    logLik = as.numeric(ll),
    npar = attr(ll, "df"),
    aic = stats::AIC(fit),
    bic = stats::BIC(fit),
    converged = if (glmer || tmb) isTRUE(env$converged) else isTRUE(fit$converged),
    singular = if (glmer) isTRUE(env$singular) else NULL,
    warnings = env$.warnings,
    engine = ps_engine(pkg)
  ))
}
