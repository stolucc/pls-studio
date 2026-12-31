# Propensity score matching and related methods with MatchIt (Ho, Imai, King &
# Stuart 2011), balance by cobalt (Greifer), and the treatment effect as in
# MatchIt's vignette "Estimating effects after matching": a regression of the
# outcome on treatment in the matched data, weighted by the matching weights,
# with cluster-robust standard errors by matched set (subclass) where the method
# forms matched sets of a few units (nearest-neighbour and optimal pair matching
# without replacement, full matching), and HC3 robust standard errors otherwise:
# matching with replacement (no unique sets), and exact matching, coarsened exact
# matching and subclassification, whose few large strata are no clusters for a
# cluster-robust estimator (the vignette's "Adjustments to the Standard Case").

ps_match <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  treat <- req$treatment
  covs <- unlist(req$covariates)
  outcome <- req$outcome %||% ""
  if (!length(treat) || !length(covs)) stop("Choose the treatment and at least one covariate.")
  method <- req$method %||% "nearest"
  if (!method %in% c("nearest", "optimal", "full", "exact", "cem", "subclass", "weighting", "nnmatch")) {
    stop("Invalid matching method in the request.")
  }
  if (method == "weighting") {
    return(ps_weight(req, export))
  }
  if (method == "nnmatch") {
    return(ps_nnmatch(req, export))
  }
  distance <- req$distance %||% "glm"
  if (!distance %in% c("glm", "mahalanobis")) stop("Invalid distance in the request.")
  link <- req$link %||% "logit"
  if (!link %in% c("logit", "probit")) stop("Invalid link in the request.")
  # The effect: the outcome on treatment in the matched data, or (dr) the outcome model with the covariates and their
  # interactions with treatment, averaged over the target group by g-computation (MatchIt's "Getting started" vignette).
  match_effect <- req$matchEffect %||% "difference"
  if (!match_effect %in% c("difference", "dr")) stop("Invalid effect model in the request.")
  estimand <- req$estimand %||% "ATT"
  if (!estimand %in% c("ATT", "ATE", "ATC")) stop("Invalid estimand in the request.")
  if (method %in% c("nearest", "optimal") && estimand == "ATE") {
    stop("Nearest-neighbour and optimal pair matching estimate the ATT (or ATC); use full matching or subclassification for the ATE.")
  }
  ratio <- as.integer(req$ratio %||% 1)
  caliper <- req$caliper
  if (ratio < 1 || ratio > 10) stop("Invalid matching ratio.")
  if (!is.null(caliper) && (!is.numeric(caliper) || caliper <= 0 || caliper > 5)) {
    stop("Invalid caliper.")
  }
  if (!is.null(caliper) && method == "nearest" && distance == "mahalanobis") {
    stop("A caliper is in standard deviations of the propensity score: choose the propensity score (glm) distance, or no caliper.")
  }
  replace <- isTRUE(req$replace) && method == "nearest"
  # Matched sets of a few units (pairs, k:1 sets, full matching's subclasses): cluster-robust standard errors by set.
  paired <- method %in% c("nearest", "optimal", "full") && !replace
  seed <- as.integer(req$seed %||% 1)
  conf <- as.numeric(req$confidence %||% 0.95)
  cols <- unique(c(treat, covs, if (nzchar(outcome)) outcome))
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  T <- v[[treat]]
  X <- unname(v[covs])
  Y <- if (nzchar(outcome)) v[[outcome]] else NULL
  cats <- req$categories %||% list()
  fac <- unlist(lapply(covs, function(cv) {
    l <- cats[[cv]]
    if (is.null(l)) {
      NULL
    } else {
      sprintf(
        "data$%s <- factor(data$%s, levels = seq_len(%d), labels = %s)",
        v[[cv]],
        v[[cv]],
        length(unlist(l)),
        ps_q(unlist(l))
      )
    }
  }))
  glm_ps <- method %in% c("nearest", "optimal", "full", "subclass") && distance == "glm"
  args <- c(
    sprintf("method = \"%s\"", method),
    if (method %in% c("nearest", "optimal", "full", "subclass")) sprintf("distance = \"%s\"", distance),
    if (glm_ps && link == "probit") "link = \"probit\"",
    sprintf("estimand = \"%s\"", estimand),
    if (method %in% c("nearest", "optimal") && ratio > 1) sprintf("ratio = %d", ratio),
    if (method == "nearest" && !is.null(caliper)) sprintf("caliper = %s", format(caliper)),
    if (replace) "replace = TRUE"
  )
  dr <- !is.null(Y) && match_effect == "dr"
  se_text <- if (paired) {
    "standard errors clustered by matched set"
  } else if (replace) {
    "HC3 robust standard errors (matching with replacement: no unique matched sets)"
  } else {
    "HC3 robust standard errors (strata, not matched sets: too few clusters for cluster-robust errors)"
  }
  focal <- c(ATT = "md[md$%s == 1, ]", ATC = "md[md$%s == 0, ]", ATE = "md")[[estimand]]
  body <- c(
    sprintf(
      "suppressPackageStartupMessages({ library(MatchIt); library(cobalt); library(sandwich); library(lmtest)%s })",
      if (dr) "; library(marginaleffects)" else ""
    ),
    "# Cases with the treatment, the covariates and the outcome (a case without the outcome would be matched and",
    "# then dropped from the outcome model, breaking its matched set)",
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(T, X, Y))),
    sprintf("# Treatment: the higher of the two values of %s is \"treated\".", ps_comment(treat)),
    sprintf(
      "vals <- sort(unique(data$%s)); if (length(vals) != 2) stop(\"The treatment must have exactly two values.\")",
      T
    ),
    sprintf("data$%s <- as.integer(data$%s == vals[2])", T, T),
    if (length(fac)) c("# Text (categorical) covariates as factors.", fac),
    sprintf("set.seed(%d)", seed),
    sprintf("m <- matchit(%s ~ %s, data = data, %s)", T, paste(X, collapse = " + "), paste(args, collapse = ", ")),
    "# Balance before and after: standardised mean differences (|d| < .1 is the usual target) and variance ratios.",
    "bal <- bal.tab(m, un = TRUE, stats = c(\"mean.diffs\", \"variance.ratios\"), binary = \"std\", continuous = \"std\")",
    "md <- match.data(m)",
    if (dr) {
      c(
        sprintf(
          "# Treatment effect (%s): the weighted outcome model with the covariates and their interactions with treatment,",
          estimand
        ),
        sprintf(
          "# averaged over the %s by g-computation; %s.",
          c(ATT = "treated", ATC = "controls", ATE = "whole matched sample")[[estimand]],
          se_text
        ),
        sprintf("fit <- lm(%s ~ %s * (%s), data = md, weights = weights)", Y, T, paste(X, collapse = " + ")),
        sprintf(
          "est <- avg_comparisons(fit, variables = \"%s\", vcov = %s, newdata = %s, conf_level = %s)",
          T,
          if (paired) "~subclass" else "\"HC3\"",
          sprintf(focal, T),
          format(conf)
        ),
        "effect_dr <- as.data.frame(est)"
      )
    } else if (!is.null(Y)) {
      c(
        sprintf(
          "# Treatment effect (%s): weighted regression on the matched data; %s.",
          estimand,
          se_text
        ),
        sprintf("fit <- lm(%s ~ %s, data = md, weights = weights)", Y, T),
        sprintf(
          "vc <- %s",
          if (paired) "vcovCL(fit, cluster = ~subclass)" else "vcovHC(fit, type = \"HC3\")"
        ),
        "effect <- coeftest(fit, vcov. = vc)",
        sprintf("effect_ci <- coefci(fit, vcov. = vc, level = %s)", format(conf))
      )
    }
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      sprintf("Matching (MatchIt, %s)", method), c("MatchIt", "cobalt", "sandwich", "lmtest"), inputs, body,
      c(
        "summary(m)",
        "bal",
        "love.plot(bal, abs = TRUE, thresholds = c(m = .1))",
        if (dr) "est" else if (!is.null(Y)) c("effect", "effect_ci")
      )
    ))
  }
  env <- ps_run(body, inputs)
  b <- env$bal[["Balance"]] %||% env$bal[["Balance.Across.Subclass"]] # (subclassification: balance across the subclasses)
  nn <- summary(env$m)$nn
  nm <- function(x) ps_back_names(x, fr$back, prefix = TRUE)
  ps_json(list(
    method = method, estimand = estimand,
    counts = lapply(seq_len(nrow(nn)), function(i) list(row = rownames(nn)[i], control = nn[i, 1], treated = nn[i, 2])),
    balance = lapply(seq_len(nrow(b)), function(i) {
      list(
        variable = if (rownames(b)[i] == "distance") "Propensity score" else nm(rownames(b)[i]),
        type = b$Type[i],
        diffBefore = b$Diff.Un[i],
        diffAfter = b$Diff.Adj[i],
        ratioBefore = if (is.null(b$V.Ratio.Un)) NULL else b$V.Ratio.Un[i],
        ratioAfter = if (is.null(b$V.Ratio.Adj)) NULL else b$V.Ratio.Adj[i]
      )
    }),
    effect = if (is.null(Y)) {
      NULL
    } else if (dr) {
      e <- env$effect_dr
      list(
        est = e$estimate[1], se = e$std.error[1], t = e$statistic[1], p = e$p.value[1],
        ciLow = e$conf.low[1], ciHigh = e$conf.high[1], n = nrow(env$md)
      )
    } else {
      list(
        est = env$effect[2, 1], se = env$effect[2, 2], t = env$effect[2, 3], p = env$effect[2, 4],
        ciLow = env$effect_ci[2, 1], ciHigh = env$effect_ci[2, 2], n = nrow(env$md)
      )
    },
    matchEffect = match_effect, link = link,
    # (how the effect's standard errors were computed: clustered by matched set, or HC3)
    standardErrors = if (paired) "cluster" else "HC3",
    warnings = env$.warnings, engine = ps_engine("MatchIt")
  ))
}

#' Inverse probability weighting with WeightIt (Greifer): propensity scores by
#' logistic regression, weights for the estimand, balance by cobalt, and the
#' effect as in WeightIt's vignette "Estimating effects after weighting":
#' lm_weightit (standard errors that account for estimating the weights), either
#' the outcome on treatment (IPW) or with the covariates and their interactions
#' with treatment, averaged by g-computation (marginaleffects::avg_comparisons):
#' doubly robust, consistent if either the propensity or the outcome model is right.
ps_weight <- function(req, export = FALSE) {
  treat <- req$treatment
  covs <- unlist(req$covariates)
  outcome <- req$outcome %||% ""
  estimand <- req$estimand %||% "ATT"
  if (!estimand %in% c("ATT", "ATE", "ATC")) stop("Invalid estimand in the request.")
  effect_model <- req$effectModel %||% "dr"
  if (!effect_model %in% c("ipw", "dr")) stop("Invalid effect model in the request.")
  # The weights: from a logistic propensity score (glm), or entropy balancing (ebal; Hainmueller 2012).
  wmethod <- req$weightMethod %||% "glm"
  if (!wmethod %in% c("glm", "ebal")) stop("Invalid weighting method in the request.")
  # The propensity score's link: logit (WeightIt's default) or probit (Stata's teffects ipw).
  link <- req$link %||% "logit"
  if (!link %in% c("logit", "probit")) stop("Invalid link in the request.")
  if (wmethod == "ebal" && link != "logit") stop("Entropy balancing has no propensity score, so no link.")
  conf <- as.numeric(req$confidence %||% 0.95)
  cols <- unique(c(treat, covs, if (nzchar(outcome)) outcome))
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  T <- v[[treat]]
  X <- unname(v[covs])
  Y <- if (nzchar(outcome)) v[[outcome]] else NULL
  cats <- req$categories %||% list()
  fac <- unlist(lapply(covs, function(cv) {
    l <- cats[[cv]]
    if (is.null(l)) {
      NULL
    } else {
      sprintf(
        "data$%s <- factor(data$%s, levels = seq_len(%d), labels = %s)",
        v[[cv]],
        v[[cv]],
        length(unlist(l)),
        ps_q(unlist(l))
      )
    }
  }))
  focal <- c(ATT = "data[data$%s == 1, ]", ATC = "data[data$%s == 0, ]", ATE = "data")[[estimand]]
  body <- c(
    "suppressPackageStartupMessages({ library(WeightIt); library(cobalt); library(marginaleffects) })",
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(T, X, Y))),
    sprintf("# Treatment: the higher of the two values of %s is \"treated\".", ps_comment(treat)),
    sprintf(
      "vals <- sort(unique(data$%s)); if (length(vals) != 2) stop(\"The treatment must have exactly two values.\")",
      T
    ),
    sprintf("data$%s <- as.integer(data$%s == vals[2])", T, T),
    if (length(fac)) c("# Text (categorical) covariates as factors.", fac),
    if (wmethod == "ebal") {
      sprintf(
        "# Entropy balancing (Hainmueller 2012): weights that balance the covariates' means exactly, for the %s.",
        estimand
      )
    } else {
      sprintf(
        "# Propensity scores by %s regression; weights for the %s.",
        if (link == "probit") "probit" else "logistic",
        estimand
      )
    },
    sprintf(
      "W <- weightit(%s ~ %s, data = data, method = \"%s\", estimand = \"%s\"%s)",
      T,
      paste(X, collapse = " + "),
      wmethod,
      estimand,
      if (link == "probit") ", link = \"probit\"" else ""
    ),
    "ess <- summary(W)$effective.sample.size",
    "# Balance before and after weighting: standardised mean differences (|d| < .1) and variance ratios.",
    "bal <- bal.tab(W, un = TRUE, stats = c(\"mean.diffs\", \"variance.ratios\"), binary = \"std\", continuous = \"std\")",
    if (!is.null(Y)) {
      c(
        if (effect_model == "ipw") {
          c(
            "# Effect (IPW): the weighted regression of the outcome on treatment; SEs account for the estimated weights.",
            sprintf("fit <- lm_weightit(%s ~ %s, data = data, weightit = W)", Y, T),
            sprintf("est <- avg_comparisons(fit, variables = \"%s\", conf_level = %s)", T, format(conf))
          )
        } else {
          c(
            "# Effect (doubly robust): the weighted outcome model with the covariates and their interactions with",
            "# treatment, averaged over the target population by g-computation; SEs account for the estimated weights.",
            sprintf("fit <- lm_weightit(%s ~ %s * (%s), data = data, weightit = W)", Y, T, paste(X, collapse = " + ")),
            sprintf(
              "est <- avg_comparisons(fit, variables = \"%s\", newdata = %s, conf_level = %s)",
              T,
              sprintf(focal, T),
              format(conf)
            )
          )
        },
        "effect <- as.data.frame(est)"
      )
    }
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      sprintf("Inverse probability weighting (WeightIt, %s)", if (effect_model == "dr") "doubly robust" else "IPW"),
      c("WeightIt", "cobalt", "marginaleffects"),
      inputs,
      body,
      c("summary(W)", "bal", "love.plot(bal, abs = TRUE, thresholds = c(m = .1))", if (!is.null(Y)) "est")
    ))
  }
  env <- ps_run(body, inputs)
  b <- env$bal[["Balance"]]
  nm <- function(x) ps_back_names(x, fr$back, prefix = TRUE)
  ess <- env$ess
  e <- env$effect
  ps_json(list(
    method = "weighting", estimand = estimand, effectModel = effect_model, weightMethod = wmethod, link = link,
    counts = lapply(
      seq_len(nrow(ess)),
      function(i) list(row = if (rownames(ess)[i] == "Weighted") "Effective sample size" else rownames(ess)[i], control = ess[i, "Control"], treated = ess[i, "Treated"])
    ),
    balance = lapply(seq_len(nrow(b)), function(i) {
      list(
        variable = if (rownames(b)[i] == "prop.score") "Propensity score" else nm(rownames(b)[i]),
        type = b$Type[i],
        diffBefore = b$Diff.Un[i],
        diffAfter = b$Diff.Adj[i],
        ratioBefore = if (is.null(b$V.Ratio.Un)) NULL else b$V.Ratio.Un[i],
        ratioAfter = if (is.null(b$V.Ratio.Adj)) NULL else b$V.Ratio.Adj[i]
      )
    }),
    weights = list(
      max = max(env$W$weights),
      treatedRange = range(env$W$weights[env$data[[T]] == 1]),
      controlRange = range(env$W$weights[env$data[[T]] == 0])
    ),
    effect = if (is.null(Y)) {
      NULL
    } else {
      list(
        est = e$estimate[1], se = e$std.error[1], t = e$statistic[1], p = e$p.value[1],
        ciLow = e$conf.low[1], ciHigh = e$conf.high[1], n = nrow(env$data)
      )
    },
    warnings = env$.warnings, engine = ps_engine("WeightIt")
  ))
}

#' Nearest-neighbour matching with replacement (Abadie & Imbens 2006, 2011), as Stata's teffects nnmatch: every
#' unit of the target group is matched to its M nearest units of the other group (ties all kept), on a quadratic
#' distance (Mahalanobis, inverse variance or Euclidean), optionally only within cells of exactly matched covariates;
#' the effect is the mean of the imputed differences, optionally bias-adjusted by a linear regression of the outcome
#' on chosen covariates in each group (weighted by how often a unit is used as a match), with Abadie and Imbens's
#' robust standard error from h within-group matches. The function goes into the script verbatim.
PS_NNMATCH_FUNCTION <- c(
  "nn_match <- function(y, t, X, exact = NULL, Z = NULL, M = 1, h = 2,",
  "                     estimand = \"ATE\", metric = \"mahalanobis\") {",
  "  N <- length(y)",
  "  X <- as.matrix(X)",
  "  # (no distance covariates: only exact matching, every unit of the cell tied at distance 0)",
  "  S <- if (ncol(X) == 0) {",
  "    matrix(0, 0, 0)",
  "  } else {",
  "    switch(metric,",
  "      mahalanobis = solve(cov(X)),",
  "      ivariance = diag(1 / apply(X, 2, var), ncol(X)),",
  "      euclidean = diag(ncol(X))",
  "    )",
  "  }",
  "  cell <- if (is.null(exact)) rep(1L, N) else as.integer(interaction(as.data.frame(exact), drop = TRUE))",
  "  # The k nearest units among J (all units tied at the k-th distance kept), on the distance matrix S.",
  "  nearest <- function(i, J, k) {",
  "    if (!length(J)) return(integer(0))",
  "    D <- sweep(X[J, , drop = FALSE], 2, X[i, ])",
  "    d <- rowSums((D %*% S) * D)",
  "    cut <- sort(d)[min(k, length(d))]",
  "    J[d <= cut + 1e-9 * (1 + abs(cut))]",
  "  }",
  "  target <- switch(estimand, ATE = rep(TRUE, N), ATT = t == 1, ATC = t == 0)",
  "  matches <- vector(\"list\", N)",
  "  within <- vector(\"list\", N)",
  "  for (i in seq_len(N)) {",
  "    if (target[i]) {",
  "      matches[[i]] <- nearest(i, which(t != t[i] & cell == cell[i]), M)",
  "      if (!length(matches[[i]])) stop(\"Case \", i, \" has no case of the other group with the same exactly matched values.\")",
  "    }",
  "    within[[i]] <- nearest(i, setdiff(which(t == t[i] & cell == cell[i]), i), h)",
  "  }",
  "  # K: how often each unit is used as a match (ties share one match); K2: the same with squared shares.",
  "  K <- numeric(N)",
  "  K2 <- numeric(N)",
  "  for (i in which(target)) {",
  "    j <- matches[[i]]",
  "    K[j] <- K[j] + 1 / length(j)",
  "    K2[j] <- K2[j] + 1 / length(j)^2",
  "  }",
  "  # Bias adjustment: the outcome regressed on Z in each group, weighted by K (Abadie & Imbens 2011).",
  "  mu <- list(NULL, NULL)",
  "  if (!is.null(Z)) {",
  "    Z <- as.matrix(Z)",
  "    for (g in 0:1) {",
  "      s <- t == g & K > 0",
  "      if (!any(s)) next",
  "      fit <- lm.wfit(cbind(1, Z[s, , drop = FALSE]), y[s], K[s])",
  "      if (fit$rank < ncol(Z) + 1) stop(\"The bias-adjustment regression is rank deficient: use fewer bias-adjustment covariates.\")",
  "      mu[[g + 1]] <- fit$coefficients",
  "    }",
  "  }",
  "  predict_mu <- function(g, rows) {",
  "    b <- mu[[g + 1]]",
  "    if (is.null(b)) return(rep(0, length(rows)))",
  "    drop(cbind(1, Z[rows, , drop = FALSE]) %*% b)",
  "  }",
  "  y1 <- y0 <- rep(NA_real_, N)",
  "  for (i in which(target)) {",
  "    j <- matches[[i]]",
  "    other <- mean(y[j] + predict_mu(1 - t[i], i) - predict_mu(1 - t[i], j))",
  "    if (t[i] == 1) { y1[i] <- y[i]; y0[i] <- other } else { y0[i] <- y[i]; y1[i] <- other }",
  "  }",
  "  tau <- mean((y1 - y0)[target])",
  "  # The conditional outcome variance of each unit: the sample variance of its outcome and its h within-group matches.",
  "  xi2 <- vapply(seq_len(N), function(i) {",
  "    j <- within[[i]]",
  "    if (!length(j)) NA_real_ else var(c(y[i], y[j]))",
  "  }, numeric(1))",
  "  needed <- if (estimand == \"ATE\") rep(TRUE, N) else !target & K > 0",
  "  if (anyNA(xi2[needed])) stop(\"A case has no other case of its own group (in its exactly matched cell) to estimate its outcome variance.\")",
  "  if (estimand == \"ATE\") {",
  "    v <- sum((y1 - y0 - tau)^2) + sum((K^2 + 2 * K - K2) * xi2)",
  "  } else {",
  "    v <- sum(((y1 - y0 - tau)^2)[target]) + sum(((K^2 - K2) * xi2)[!target])",
  "  }",
  "  n_target <- sum(target)",
  "  list(",
  "    est = tau, se = sqrt(v) / n_target, n = n_target, K = K, target = target,",
  "    matchesMin = min(lengths(matches[target])), matchesMax = max(lengths(matches[target]))",
  "  )",
  "}"
)

ps_nnmatch <- function(req, export = FALSE) {
  treat <- req$treatment
  covs <- unlist(req$covariates)
  outcome <- req$outcome %||% ""
  if (!nzchar(outcome)) stop("Nearest-neighbour matching (Abadie-Imbens) estimates an effect: choose the outcome.")
  estimand <- req$estimand %||% "ATE"
  if (!estimand %in% c("ATT", "ATE", "ATC")) stop("Invalid estimand in the request.")
  metric <- req$metric %||% "mahalanobis"
  if (!metric %in% c("mahalanobis", "ivariance", "euclidean")) stop("Invalid distance metric in the request.")
  M <- as.integer(req$ratio %||% 1)
  if (is.na(M) || M < 1 || M > 10) stop("Invalid number of matches.")
  h <- as.integer(req$varianceMatches %||% 2)
  if (is.na(h) || h < 1 || h > 10) stop("Invalid number of matches for the variance.")
  exact <- unlist(req$exact)
  bias <- unlist(req$biasAdjust)
  if (length(setdiff(c(exact, bias), covs))) stop("Exact-match and bias-adjustment variables must be covariates.")
  dist_covs <- setdiff(covs, exact)
  conf <- as.numeric(req$confidence %||% 0.95)
  cols <- unique(c(treat, covs, outcome))
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  T <- v[[treat]]
  X <- unname(v[dist_covs])
  E <- unname(v[exact])
  B <- unname(v[bias])
  XA <- unname(v[covs])
  Y <- v[[outcome]]
  cats <- req$categories %||% list()
  if (length(intersect(c(dist_covs, bias), names(cats)))) {
    stop("Text (categorical) covariates can be matched exactly only: put them under exact matching, or code them as numbers.")
  }
  fac <- unlist(lapply(covs, function(cv) {
    l <- cats[[cv]]
    if (is.null(l)) {
      NULL
    } else {
      sprintf(
        "data$%s <- factor(data$%s, levels = seq_len(%d), labels = %s)",
        v[[cv]],
        v[[cv]],
        length(unlist(l)),
        ps_q(unlist(l))
      )
    }
  }))
  frame <- function(cols) sprintf("data[, %s, drop = FALSE]", ps_q(cols))
  balance_weights <- c(
    ATE = "w <- 1 + nn$K",
    ATT = sprintf("w <- ifelse(data$%s == 1, 1, nn$K)", T),
    ATC = sprintf("w <- ifelse(data$%s == 0, 1, nn$K)", T)
  )[[estimand]]
  body <- c(
    "suppressPackageStartupMessages(library(cobalt))",
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(T, XA, Y))),
    sprintf("# Treatment: the higher of the two values of %s is \"treated\".", ps_comment(treat)),
    sprintf(
      "vals <- sort(unique(data$%s)); if (length(vals) != 2) stop(\"The treatment must have exactly two values.\")",
      T
    ),
    sprintf("data$%s <- as.integer(data$%s == vals[2])", T, T),
    if (length(fac)) c("# Text (categorical) covariates as factors.", fac),
    "# Nearest-neighbour matching with replacement (Abadie & Imbens 2006, 2011; Stata's teffects nnmatch).",
    PS_NNMATCH_FUNCTION,
    sprintf(
      "nn <- nn_match(data$%s, data$%s, %s, exact = %s, Z = %s, M = %d, h = %d, estimand = \"%s\", metric = \"%s\")",
      Y,
      T,
      frame(X),
      if (length(E)) frame(E) else "NULL",
      if (length(B)) frame(B) else "NULL",
      M,
      h,
      estimand,
      metric
    ),
    sprintf("z <- nn$est / nn$se"),
    "p <- 2 * pnorm(-abs(z))",
    sprintf("ci <- nn$est + c(-1, 1) * qnorm(1 - (1 - %s) / 2) * nn$se", format(conf)),
    "# Balance in the matched sample: each case weighted by how often it stands in the matched sample (cobalt).",
    balance_weights,
    sprintf(
      "bal <- bal.tab(%s, treat = data$%s, weights = w, method = \"matching\", estimand = \"%s\", un = TRUE, stats = c(\"mean.diffs\", \"variance.ratios\"), binary = \"std\", continuous = \"std\")",
      frame(XA),
      T,
      estimand
    )
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Nearest-neighbour matching (Abadie-Imbens)", "cobalt", inputs, body,
      c("c(estimate = nn$est, se = nn$se, z = z, p = p, ci = ci)", "bal")
    ))
  }
  env <- ps_run(body, inputs)
  nn <- env$nn
  b <- env$bal[["Balance"]]
  nm <- function(x) ps_back_names(x, fr$back, prefix = TRUE)
  t1 <- env$data[[T]] == 1
  ps_json(list(
    method = "nnmatch", estimand = estimand, metric = metric,
    counts = list(
      list(row = "All", control = sum(!t1), treated = sum(t1)),
      list(row = "Used as a match", control = sum(nn$K[!t1] > 0), treated = sum(nn$K[t1] > 0))
    ),
    matches = list(requested = M, min = nn$matchesMin, max = nn$matchesMax),
    balance = lapply(seq_len(nrow(b)), function(i) {
      list(
        variable = nm(rownames(b)[i]),
        type = b$Type[i],
        diffBefore = b$Diff.Un[i],
        diffAfter = b$Diff.Adj[i],
        ratioBefore = if (is.null(b$V.Ratio.Un)) NULL else b$V.Ratio.Un[i],
        ratioAfter = if (is.null(b$V.Ratio.Adj)) NULL else b$V.Ratio.Adj[i]
      )
    }),
    effect = list(
      est = nn$est, se = nn$se, t = env$z, p = env$p, ciLow = env$ci[1], ciHigh = env$ci[2], n = nrow(env$data)
    ),
    biasAdjusted = length(B) > 0,
    standardErrors = "abadieImbens",
    warnings = env$.warnings, engine = ps_engine("cobalt")
  ))
}
