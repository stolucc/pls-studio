# Univariate meta-analysis with metafor (Viechtbauer 2010): one row per study (or per effect size in a three-level
# model). The effect sizes are given (with their variances or standard errors) or computed from summary data by
# escalc(); the model is an equal-effects (FE) or random-effects model (rma, with the chosen tau² estimator), a
# meta-regression on moderators, or a three-level model (rma.mv with effects nested in clusters). Optional parts:
# publication bias (Egger's regression test, rank correlation, trim-and-fill, PET-PEESE) and influence diagnostics
# (influence(), leave1out()). Estimation is metafor's; this file writes the script and shapes the output.

#' The summary-data columns escalc() takes for each measure (GEN: effect sizes given, with vi or sei).
PS_META_ROLES <- list(
  GEN = c("yi"),
  SMD = c("m1i", "sd1i", "n1i", "m2i", "sd2i", "n2i"),
  MD = c("m1i", "sd1i", "n1i", "m2i", "sd2i", "n2i"),
  OR = c("ai", "bi", "ci", "di"),
  RR = c("ai", "bi", "ci", "di"),
  RD = c("ai", "bi", "ci", "di"),
  ZCOR = c("ri", "ni"),
  PLO = c("xi", "ni"),
  PR = c("xi", "ni")
)
PS_META_METHODS <- c("FE", "REML", "ML", "DL", "PM", "HE", "SJ", "EB", "HS")
#' Back-transformations of the pooled estimate (metafor's transf functions).
PS_META_TRANSF <- c(none = "", exp = "exp", ztor = "transf.ztor", ilogit = "transf.ilogit")

#' The rows of a coefficient table (coef(summary(fit)) of rma or lm) as a list; terms in the user's names.
ps_meta_coefs <- function(cs, back) {
  cs <- as.data.frame(cs)
  stat <- if ("tval" %in% names(cs)) cs$tval else cs$zval
  lapply(seq_len(nrow(cs)), function(i) {
    list(
      term = ps_back_names(rownames(cs)[i], back),
      est = cs$estimate[i],
      se = cs$se[i],
      stat = stat[i],
      df = if ("df" %in% names(cs)) cs$df[i] else NULL,
      p = cs$pval[i],
      ciLow = cs$ci.lb[i],
      ciHigh = cs$ci.ub[i]
    )
  })
}

#' A regtest() result: the test of funnel asymmetry and the limit estimate (the effect as the SE goes to 0).
ps_meta_regtest <- function(r) {
  fit <- r$fit
  intercept <- if (inherits(fit, "lm")) {
    cs <- stats::coef(summary(fit))
    list(se = cs[1, 2], p = cs[1, 4], b = cs[2, 1], b_se = cs[2, 2])
  } else {
    list(se = fit$se[1], p = fit$pval[1], b = fit$beta[2], b_se = fit$se[2])
  }
  list(
    stat = r$zval,
    df = r$dfs,
    p = r$pval,
    est = unname(r$est),
    estSe = intercept$se,
    estP = intercept$p,
    # The coefficient of the predictor (Egger's test: of the standard error), the asymmetry that the test tests:
    # "Egger's intercept" in the classic regression of z on precision (Egger et al. 1997; Borenstein et al. 2021, ch. 35).
    slope = unname(intercept$b),
    slopeSe = unname(intercept$b_se),
    ciLow = unname(r$ci.lb),
    ciHigh = unname(r$ci.ub)
  )
}

ps_meta <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  measure <- req$measure %||% "GEN"
  if (!(is.character(measure) && length(measure) == 1 && measure %in% names(PS_META_ROLES))) {
    stop("Invalid effect size measure in the request.")
  }
  method <- req$method %||% "REML"
  if (!(is.character(method) && length(method) == 1 && method %in% PS_META_METHODS)) {
    stop("Invalid estimator in the request.")
  }
  knha <- isTRUE(req$knha)
  # t tests on k - p df with the standard errors not adjusted (metafor's test = "t"; SAS PROC MIXED's)
  t_test <- isTRUE(req$tTest)
  if (knha && t_test) {
    stop("Choose either the Knapp-Hartung adjustment or t tests without it.")
  }
  transf <- req$transf %||% "none"
  if (!(is.character(transf) && length(transf) == 1 && transf %in% names(PS_META_TRANSF))) {
    stop("Invalid back-transformation in the request.")
  }
  var_type <- req$varType %||% "vi"
  if (!var_type %in% c("vi", "sei")) stop("Invalid variance type in the request.")
  roles <- PS_META_ROLES[[measure]]
  if (measure == "GEN") roles <- c(roles, var_type)
  columns <- req$columns
  role_cols <- vapply(roles, function(r) {
    x <- columns[[r, exact = TRUE]]
    if (!(is.character(x) && length(x) == 1 && nzchar(x))) {
      stop(sprintf("Choose the column for %s.", r))
    }
    x
  }, "")
  moderators <- as.character(unlist(req$moderators))
  categorical <- as.character(unlist(req$categorical))
  if (!all(categorical %in% moderators)) stop("Invalid categorical moderators in the request.")
  cluster <- req$cluster
  three_level <- !is.null(cluster)
  if (three_level) {
    if (!(is.character(cluster) && length(cluster) == 1 && nzchar(cluster))) {
      stop("Invalid cluster column in the request.")
    }
    if (!method %in% c("REML", "ML")) {
      stop("A three-level model is estimated by REML or ML.")
    }
  }
  se_type <- req$seType %||% "conditional"
  if (!(is.character(se_type) && length(se_type) == 1 && se_type %in% c("conditional", "full"))) {
    stop("Invalid standard-error type in the request.")
  }
  # Standard errors from the observed information of all parameters, variance components included, as metaSEM's
  # meta() and meta3L() give them (Cheung 2015); metafor's own take the variance components as known.
  full_se <- se_type == "full"
  if (full_se && method != "ML") {
    stop("Standard errors from the full observed information are those of metaSEM's ML models: choose ML.")
  }
  # The intervals of tau², tau, I² and H² of a two-level model: Q-profile (metafor's default) or profile likelihood
  # (metaSEM's likelihood-based intervals, Cheung 2015), Satterthwaite's (SAS PROC MIXED) or, for the Sidik-Jonkman
  # estimator, Sidik & Jonkman's own (2005): (k - p) tau² / chi²(k - p) at the two tail probabilities.
  het_ci <- req$heterogeneityCi %||% "QP"
  if (!(is.character(het_ci) && length(het_ci) == 1 && het_ci %in% c("QP", "PL", "SATT", "SJ"))) {
    stop("Invalid heterogeneity interval type in the request.")
  }
  het_ci_used <- !three_level && method != "FE"
  # The prediction interval of a two-level random-effects model: metafor's (normal quantile, or t with the tests' df)
  # or Riley, Higgins & Deeks's (2011; Higgins et al. 2009): t with k - 2 df (k - p - 1 with moderators), or the
  # range of the true effects alone, mu +- z * tau (Raudenbush 2009; metafor's predtype "simple").
  pi_type <- req$predictionInterval %||% "default"
  if (!(is.character(pi_type) && length(pi_type) == 1 && pi_type %in% c("default", "riley", "simple"))) {
    stop("Invalid prediction interval type in the request.")
  }
  if (pi_type != "default" && !het_ci_used) {
    stop("This prediction interval is for a two-level random-effects model.")
  }
  if (pi_type == "riley" && full_se) {
    stop("Riley et al.'s prediction interval uses metafor's standard error: choose the conditional standard errors.")
  }
  pred_args <- switch(pi_type, riley = ", predtype = \"Riley\"", simple = ", predtype = \"simple\"", "")
  if (het_ci_used && het_ci == "PL" && !(method %in% c("ML", "REML"))) {
    stop("Profile-likelihood intervals of the heterogeneity need a likelihood: choose ML or REML.")
  }
  if (full_se && (knha || t_test)) {
    stop("Standard errors from the full observed information come with z tests: turn the Knapp-Hartung adjustment and t tests off.")
  }
  if (three_level && knha) {
    stop("The Knapp-Hartung adjustment is not available for three-level models (experimental in metafor): choose t tests.")
  }
  if (het_ci_used && het_ci == "SATT" && !(method %in% c("ML", "REML"))) {
    stop("Satterthwaite intervals of the heterogeneity need the standard error of tau² by ML or REML: choose one of them.")
  }
  if (het_ci_used && het_ci == "SJ" && method != "SJ") {
    stop("Sidik & Jonkman's interval of the heterogeneity is for their estimator: choose the Sidik-Jonkman (SJ) estimator.")
  }
  # The Sidik-Jonkman estimator's starting value: metafor's crude one, var(yi) (k - 1) / k (Sidik & Jonkman's MV), or
  # Hedges' (HE) estimate (their MVvc, Sidik & Jonkman 2007, Statistics in Medicine 26, 1964-1981).
  sj_start <- req$sjStart %||% "crude"
  if (!(is.character(sj_start) && length(sj_start) == 1 && sj_start %in% c("crude", "HE"))) {
    stop("Invalid Sidik-Jonkman starting value in the request.")
  }
  if (sj_start == "HE" && method != "SJ") {
    stop("The starting value from Hedges' estimator is for the Sidik-Jonkman (SJ) estimator: choose SJ.")
  }
  sj_from_he <- sj_start == "HE"
  if (any(c(moderators, cluster) %in% role_cols)) {
    stop("Moderators and the cluster must be other columns than the effect size data.")
  }
  conf <- ps_number(req$confidence %||% 0.95, "confidence level")
  level <- ps_num(100 * conf)
  bias <- isTRUE(req$bias) && !length(moderators) && !three_level
  # Egger's test as metafor's default meta-regression on the standard error ("rma"), or as Egger et al. (1997) ran
  # it, a weighted least squares regression ("lm"); trim-and-fill's estimator of the number of missing studies
  # (Duval & Tweedie 2000: L0, R0 or Q0).
  egger_model <- req$eggerModel %||% "rma"
  if (!(is.character(egger_model) && length(egger_model) == 1 && egger_model %in% c("rma", "lm"))) {
    stop("Invalid Egger test model in the request.")
  }
  smd_vtype <- req$smdVariance %||% "LS"
  if (!(is.character(smd_vtype) && length(smd_vtype) == 1 && smd_vtype %in% c("LS", "LS2"))) {
    stop("Invalid variance of the standardised mean difference in the request.")
  }
  if (smd_vtype == "LS2" && measure != "SMD") {
    stop("Borenstein et al.'s variance is for the standardised mean difference (SMD): choose SMD.")
  }
  tf_estimator <- req$trimfillEstimator %||% "L0"
  if (!(is.character(tf_estimator) && length(tf_estimator) == 1 && tf_estimator %in% c("L0", "R0", "Q0"))) {
    stop("Invalid trim-and-fill estimator in the request.")
  }
  influence <- isTRUE(req$influence) && !three_level
  # Subgroups: one categorical moderator in a two-level model (Borenstein et al. 2021, ch. 21). With "pooled" the
  # subgroups share the model's tau² (the meta-regression); with "separate" each subgroup is fitted on its own, with
  # its own tau², and the subgroup means are then compared by a fixed-effect meta-regression on them.
  subgroup_tau2 <- req$subgroupTau2 %||% "pooled"
  if (!(is.character(subgroup_tau2) && length(subgroup_tau2) == 1 && subgroup_tau2 %in% c("pooled", "separate"))) {
    stop("Invalid subgroup tau² in the request.")
  }
  subgroup_col <- NULL
  if (!three_level && length(moderators) == 1 && moderators %in% categorical) subgroup_col <- moderators
  separate <- subgroup_tau2 == "separate"
  if (separate) {
    if (is.null(subgroup_col)) {
      stop("A separate tau² per subgroup needs exactly one moderator, categorical, and no cluster.")
    }
    if (method == "FE") stop("A separate tau² per subgroup is for a random-effects estimator: choose one.")
    if (knha || t_test || full_se) {
      stop("With a separate tau² per subgroup the subgroups are compared by z tests: turn the Knapp-Hartung adjustment, t tests and full-information standard errors off.")
    }
    if (influence) {
      stop("Influence diagnostics are for one model of all studies: turn them off, or pool tau² over the subgroups.")
    }
  }

  # The weights of the pooled estimate: inverse variances (metafor's default) or the studies' sample sizes, the
  # "weighted average" of Zhou, Brizendine & Pritz (1999) for rates (metafor's weights = ni with the equal-effects
  # model; the standard error then sqrt(sum(n^2 v)) / sum(n)).
  weighting <- req$weighting %||% "inverse"
  if (!(is.character(weighting) && length(weighting) == 1 && weighting %in% c("inverse", "n"))) {
    stop("Invalid weights in the request.")
  }
  n_weights <- weighting == "n"
  # Studies with a zero cell (no events, or all events): metafor's default adds 1/2 to their cells; "none" uses the
  # counts as they are (Zhou et al. 1999: the raw proportions), a two-group study with a zero cell then left out.
  zero_cells <- req$zeroCells %||% "half"
  if (!(is.character(zero_cells) && length(zero_cells) == 1 && zero_cells %in% c("half", "none"))) {
    stop("Invalid zero-cell correction in the request.")
  }
  no_add <- zero_cells == "none"
  if (no_add && !measure %in% c("OR", "RR", "RD", "PLO", "PR")) {
    stop("The zero-cell correction is for counts: choose OR, RR, RD, PLO or PR.")
  }
  if (n_weights) {
    if (!"ni" %in% roles) {
      stop("Sample-size weights need the studies' sample sizes: choose proportions (PR or PLO) or correlations (ZCOR).")
    }
    if (three_level || separate) {
      stop("Sample-size weights are for a two-level model of all studies: remove the cluster and pool tau² over the subgroups.")
    }
    if (full_se) stop("Sample-size weights come with metafor's standard errors: choose the conditional standard errors.")
    if (isTRUE(req$bias)) {
      stop("The publication-bias tests use inverse-variance weights: turn them off, or use inverse-variance weights.")
    }
  }

  fr <- ps_long_frame(req, unique(c(role_cols, moderators, cluster)))
  v <- fr$v
  data <- fr$data
  labels <- req$labels
  if (!is.null(labels)) {
    labels <- as.character(unlist(labels))
    if (length(labels) != nrow(data)) stop("Invalid study labels in the request.")
    data$.label <- labels
  }
  used <- unname(v[unique(c(role_cols, moderators, cluster))])

  # escalc()'s arguments: role = column
  args <- paste(sprintf("%s = %s", roles, unname(v[role_cols])), collapse = ", ")
  slab <- if (is.null(labels)) "" else ", slab = .label"
  mod_terms <- vapply(moderators, function(m) {
    if (m %in% categorical) sprintf("factor(%s)", v[[m]]) else v[[m]]
  }, "")
  mods <- if (length(moderators)) {
    sprintf(", mods = ~ %s", paste(mod_terms, collapse = " + "))
  } else {
    ""
  }
  if (three_level) {
    fit_line <- sprintf(
      "res <- rma.mv(yi, vi%s, random = ~ 1 | %s/.effect, data = dat, method = \"%s\"%s, level = %s)",
      mods,
      v[[cluster]],
      method,
      if (t_test) ", test = \"t\"" else "",
      level
    )
  } else if (separate) {
    g <- v[[subgroup_col]]
    fit_line <- c(
      sprintf("groups <- split(dat, factor(dat[[%s]]))  # the subgroups", ps_q(g)),
      "if (any(vapply(groups, nrow, 1L) < 2)) stop(\"Each subgroup needs at least two studies for its own tau².\")",
      sprintf(
        "own <- lapply(groups, function(d) rma(yi, vi, data = d, method = \"%s\", level = %s))  # each with its own tau²",
        method,
        level
      ),
      "summ <- data.frame(",
      sprintf("  %s = names(own),", g),
      "  est = vapply(own, function(f) as.numeric(stats::coef(f)), 0),",
      "  se = vapply(own, function(f) f$se, 0)",
      ")",
      "# The subgroup means compared: a fixed-effect meta-regression on them (Q between, and z tests of the differences)",
      sprintf("res <- rma(est, sei = se, mods = ~ factor(%s), data = summ, method = \"FE\", level = %s)", g, level),
      "# The combined effect: the subgroup means pooled with fixed-effect weights",
      sprintf("overall <- rma(est, sei = se, data = summ, method = \"FE\", level = %s)", level)
    )
  } else {
    fit_line <- sprintf(
      "res <- rma(yi, vi%s%s, data = dat, method = \"%s\"%s%s, level = %s)",
      if (n_weights) sprintf(", weights = %s", v[[role_cols[["ni"]]]]) else "",
      mods,
      method,
      if (knha) ", test = \"knha\"" else if (t_test) ", test = \"t\"" else "",
      if (sj_from_he) ", control = list(tau2.init = tau2_he)" else "",
      level
    )
    if (sj_from_he) {
      fit_line <- c(
        sprintf("tau2_he <- rma(yi, vi%s, data = dat, method = \"HE\")$tau2  # Sidik-Jonkman start from Hedges' estimate", mods),
        fit_line
      )
    }
  }
  tf <- PS_META_TRANSF[[transf]]
  body <- c(
    "suppressPackageStartupMessages(library(metafor))",
    sprintf("data <- data[complete.cases(data[, %s]), , drop = FALSE]", ps_q(used)),
    if (measure == "GEN") {
      "# Effect sizes as given, with their sampling variances"
    } else {
      sprintf("# Effect sizes from the summary data: measure \"%s\" (escalc)", measure)
    },
    if (smd_vtype == "LS2") {
      "# Variance of g: J^2 * (1/n1 + 1/n2 + d^2 / (2 (n1 + n2))), Borenstein et al. (2009, 2021), eq. 4.24"
    },
    sprintf(
      "dat <- escalc(measure = \"%s\", %s, data = data%s%s%s)",
      measure, args, slab, if (smd_vtype == "LS2") ", vtype = \"LS2\"" else "",
      if (no_add) ", add = 0" else ""
    ),
    "# (a study without an effect size, e.g. no events in either group, is left out)",
    "dat <- dat[is.finite(dat$yi) & is.finite(dat$vi), ]",
    if (method == "FE" && !n_weights && measure %in% c("PR", "GEN")) {
      zero_msg <- if (measure == "PR") {
        paste(
          "A study has a sampling variance of 0 (a proportion of 0 or 1), so inverse-variance weights are undefined:",
          "choose logit-transformed proportions (PLO), or weight the studies by sample size (Zhou et al. 1999)."
        )
      } else {
        "A study has a sampling variance of 0, so inverse-variance weights are undefined: check the variances."
      }
      sprintf("if (any(dat$vi <= 0)) stop(%s)", ps_q(zero_msg))
    },
    if (three_level) "dat$.effect <- seq_len(nrow(dat))  # one id per effect size (the inner level)",
    if (three_level) {
      sprintf(
        "# Three-level model: effect sizes (.effect) nested in %s",
        ps_comment(cluster)
      )
    } else if (separate) {
      "# Subgroups, each with its own tau² (Borenstein et al. 2021, ch. 21, \"separate estimates of tau²\")"
    } else if (length(moderators)) {
      "# Meta-regression (mixed-effects model) on the moderators"
    } else {
      "# The meta-analytic model"
    },
    fit_line,
    if (full_se && !three_level) {
      c(
        "# Standard errors from the observed information of all the parameters (the coefficients and tau²), as",
        "# metaSEM's meta() gives them (Cheung 2015, ch. 4). metafor's own treat tau² as known.",
        "full_information_se <- function(res, q) {  # q: the normal quantile of the confidence level",
        "  X <- stats::model.matrix(res); y <- as.numeric(res$yi); v <- as.numeric(res$vi); p <- ncol(X)",
        "  if (res$tau2 < 1e-8) stop(\"tau² is estimated at 0: its information is not defined, so these standard errors are not either.\")",
        "  nll <- function(th) {",
        "    w <- v + th[p + 1]",
        "    r <- y - X %*% th[seq_len(p)]",
        "    0.5 * (sum(log(w)) + sum(r^2 / w) + length(y) * log(2 * pi))",
        "  }",
        "  # (steps of 1e-5: tau² can be small, and optimHess's default 1e-3 is too coarse for it)",
        "  th <- c(as.numeric(stats::coef(res)), res$tau2)",
        "  H <- stats::optimHess(th, nll, control = list(ndeps = rep(1e-5, length(th))))",
        "  se <- sqrt(diag(solve(H)))",
        "  b <- as.numeric(stats::coef(res)); s <- se[seq_len(p)]; z <- b / s",
        "  list(",
        "    coefs = data.frame(estimate = b, se = s, zval = z, pval = 2 * stats::pnorm(-abs(z)), ci.lb = b - q * s, ci.ub = b + q * s,",
        "      row.names = rownames(stats::coef(summary(res)))),",
        "    tau2_se = se[p + 1]",
        "  )",
        "}",
        sprintf("q <- stats::qnorm(1 - (1 - %s) / 2)", format(conf, digits = 17)),
        "full <- full_information_se(res, q)"
      )
    },
    if (full_se && three_level) {
      c(
        "# Standard errors from the observed information of all parameters (the coefficients and both variance",
        "# components), as metaSEM's three-level model gives them (Cheung 2015, ch. 6). metafor's own treat the",
        "# variance components as known.",
        "full_information_se <- function(res, cluster, q) {  # q: the normal quantile of the confidence level",
        "  X <- stats::model.matrix(res); y <- as.numeric(res$yi); v <- as.numeric(res$vi); p <- ncol(X)",
        "  if (any(res$sigma2 < 1e-8)) stop(\"A variance component is estimated at 0: its information is not defined, so these standard errors are not either.\")",
        "  same <- outer(cluster, cluster, \"==\") * 1",
        "  nll <- function(th) {",
        "    V <- diag(v + th[p + 2], length(v)) + th[p + 1] * same  # sigma2[1]: between clusters, sigma2[2]: within",
        "    r <- y - X %*% th[seq_len(p)]",
        "    0.5 * (as.numeric(determinant(V)$modulus) + sum(r * solve(V, r)) + length(y) * log(2 * pi))",
        "  }",
        "  # (steps of 1e-5: the variance components are small, and optimHess's default 1e-3 is too coarse for them)",
        "  th <- c(as.numeric(stats::coef(res)), res$sigma2)",
        "  H <- stats::optimHess(th, nll, control = list(ndeps = rep(1e-5, length(th))))",
        "  se <- sqrt(diag(solve(H)))",
        "  b <- as.numeric(stats::coef(res)); s <- se[seq_len(p)]; z <- b / s",
        "  list(",
        "    coefs = data.frame(estimate = b, se = s, zval = z, pval = 2 * stats::pnorm(-abs(z)), ci.lb = b - q * s, ci.ub = b + q * s,",
        "      row.names = rownames(stats::coef(summary(res)))),",
        "    sigma2_se = se[p + 1:2]",
        "  )",
        "}",
        sprintf("q <- stats::qnorm(1 - (1 - %s) / 2)", format(conf, digits = 17)),
        sprintf("full <- full_information_se(res, as.integer(factor(dat[[%s]])), q)", ps_q(v[[cluster]]))
      )
    },
    if (!length(moderators)) {
      c(
        sprintf("pooled <- stats::predict(res%s)  # the pooled estimate with its confidence and prediction intervals", pred_args),
        if (pi_type == "riley") "# (prediction interval: t with k - 2 df, Riley, Higgins & Deeks 2011)",
        if (pi_type == "simple") "# (prediction interval: mu +- z * tau, the true effects' range; Raudenbush 2009)",
        if (full_se) {
          c(
            "# ... with the full-information standard error",
            "pooled$se <- full$coefs$se[1]",
            "pooled$ci.lb <- pooled$pred - q * pooled$se; pooled$ci.ub <- pooled$pred + q * pooled$se",
            sprintf("pooled$pi.lb <- pooled$pred - q * sqrt(pooled$se^2 + %s)", if (three_level) "sum(res$sigma2)" else "res$tau2"),
            sprintf("pooled$pi.ub <- pooled$pred + q * sqrt(pooled$se^2 + %s)", if (three_level) "sum(res$sigma2)" else "res$tau2")
          )
        },
        if (nzchar(tf)) sprintf("pooled_back <- stats::predict(res, transf = %s%s)  # on the original scale", tf, pred_args),
        if (nzchar(tf) && full_se) {
          sprintf(
            "for (k in c(\"ci.lb\", \"ci.ub\", \"pi.lb\", \"pi.ub\")) pooled_back[[k]] <- (%s)(pooled[[k]])",
            tf
          )
        }
      )
    },
    if (!three_level && method != "FE" && !separate) {
      het_lines <- if (het_ci == "PL") {
        "heterogeneity <- confint(res, type = \"PL\")  # confidence intervals of tau², tau, I² and H² (profile likelihood)"
      } else if (het_ci == "SATT") {
        c(
          "# Satterthwaite interval of tau² (SAS PROC MIXED's covtest; Konstantopoulos 2011): nu = 2 (tau² / SE)², and",
          "# tau, I² and H² at its bounds (metafor's typical within-study variance s2)",
          sprintf("tau2_se <- %s", if (full_se) "full$tau2_se" else "res$se.tau2"),
          "nu <- 2 * (res$tau2 / tau2_se)^2",
          sprintf("t2 <- c(res$tau2, nu * res$tau2 / stats::qchisq(c(%s, %s), nu))", format(1 - (1 - conf) / 2, digits = 17), format((1 - conf) / 2, digits = 17)),
          "s2 <- res$tau2 * (100 - res$I2) / res$I2",
          "heterogeneity <- if (res$tau2 > 0) list(random = rbind(tau2 = t2, tau = sqrt(t2), I2 = 100 * t2 / (t2 + s2), H2 = (t2 + s2) / s2))"
        )
      } else if (het_ci == "SJ") {
        c(
          "# Sidik & Jonkman's (2005) interval of their estimate: (k - p) tau² / chi²(k - p) at the two tail probabilities,",
          "# and tau, I² and H² at its bounds (metafor's typical within-study variance s2)",
          "dfr <- res$k - res$p",
          sprintf("t2 <- c(res$tau2, dfr * res$tau2 / stats::qchisq(c(%s, %s), dfr))", format(1 - (1 - conf) / 2, digits = 17), format((1 - conf) / 2, digits = 17)),
          "s2 <- res$tau2 * (100 - res$I2) / res$I2",
          "heterogeneity <- if (res$tau2 > 0) list(random = rbind(tau2 = t2, tau = sqrt(t2), I2 = 100 * t2 / (t2 + s2), H2 = (t2 + s2) / s2))"
        )
      } else {
        "heterogeneity <- confint(res)  # confidence intervals of tau², tau, I² and H² (Q-profile)"
      }
      # Raw proportions without correction and given variances can have a sampling variance of 0, and then metafor
      # computes no Q, I² or their intervals.
      if ((measure == "PR" && no_add) || measure == "GEN") {
        c(
          "if (all(dat$vi > 0)) {  # (metafor gives no intervals when a study's sampling variance is 0)",
          paste0("  ", het_lines),
          "}"
        )
      } else {
        het_lines
      }
    }
  )
  bias_lines <- if (bias) {
    c(
      "# Publication bias",
      if (egger_model == "rma") {
        "egger <- regtest(res)  # Egger's regression test (the standard error as moderator)"
      } else {
        "egger <- regtest(res, model = \"lm\")  # Egger et al.'s (1997) test: weighted least squares on the standard error"
      },
      "rank <- ranktest(res)  # Begg and Mazumdar's rank correlation test",
      if (tf_estimator == "L0") {
        "filled <- trimfill(res)  # Duval and Tweedie's trim-and-fill"
      } else {
        sprintf("filled <- trimfill(res, estimator = \"%s\")  # Duval and Tweedie's trim-and-fill", tf_estimator)
      },
      "pet <- regtest(res, model = \"lm\", predictor = \"sei\")  # PET (weighted least squares)",
      "peese <- regtest(res, model = \"lm\", predictor = \"vi\")  # PEESE (weighted least squares)"
    )
  }
  subgroup_lines <- if (!is.null(subgroup_col) && !separate) {
    c(
      "# Each subgroup: its mean with the model's tau², its own Q (fixed-effect weights) and tau²",
      "# (Borenstein et al. 2021, ch. 21)",
      sprintf("groups <- split(dat, factor(dat[[%s]]))", ps_q(v[[subgroup_col]])),
      if (method == "FE") {
        sprintf("common <- lapply(groups, function(d) rma(yi, vi, data = d, method = \"FE\", level = %s))", level)
      } else {
        sprintf("common <- lapply(groups, function(d) rma(yi, vi, data = d, tau2 = res$tau2, level = %s))", level)
      },
      "own <- lapply(groups, function(d) {",
      sprintf("  if (nrow(d) > 1) rma(yi, vi, data = d, method = \"%s\", level = %s)", method, level),
      "})"
    )
  }
  influence_lines <- if (influence) {
    c(
      "# Influence diagnostics",
      "inf <- influence(res)",
      if (!length(moderators)) "loo <- leave1out(res)  # the model refitted without each study in turn"
    )
  }
  report <- c(
    "summary(res)",
    if (!length(moderators)) c("pooled", if (nzchar(tf)) "pooled_back"),
    if (!three_level && method != "FE" && !separate) "heterogeneity",
    if (!is.null(subgroup_col)) if (separate) c("own", "overall") else c("common", "own"),
    "forest(res)",
    if (bias) c("egger", "rank", "filled", "funnel(filled)", "pet", "peese"),
    if (influence) c("inf", if (!length(moderators)) "loo")
  )
  inputs <- list(data = data)
  if (export) {
    return(ps_script(
      "Meta-analysis (metafor)",
      "metafor",
      inputs,
      c(body, subgroup_lines, bias_lines, influence_lines),
      report
    ))
  }
  env <- ps_run(body, inputs)
  # Optional parts in the same environment: a failure is reported, the rest of the results kept.
  more <- function(lines, what) {
    if (!length(lines)) {
      return(invisible(NULL))
    }
    ps_try(eval(parse(text = paste(lines, collapse = "\n")), envir = env), what)
  }
  more(subgroup_lines, "Subgroups")
  more(bias_lines, "Publication bias")
  more(influence_lines, "Influence diagnostics")

  res <- env$res
  dat <- env$dat
  z <- stats::qnorm(1 - (1 - conf) / 2)
  yi <- as.numeric(dat$yi)
  vi <- as.numeric(dat$vi)
  study_labels <- if (is.null(labels)) rownames(dat) else as.character(dat$.label)
  w <- if (separate) {
    # each study's weight with its own subgroup's tau², as a share of all studies
    tau2_g <- vapply(env$own, function(f) f$tau2, 0)
    raw <- 1 / (vi + tau2_g[as.character(factor(dat[[v[[subgroup_col]]]]))])
    100 * raw / sum(raw)
  } else {
    as.numeric(stats::weights(res))
  }
  studies <- lapply(seq_along(yi), function(i) {
    list(
      label = study_labels[i],
      yi = yi[i],
      vi = vi[i],
      ciLow = yi[i] - z * sqrt(vi[i]),
      ciHigh = yi[i] + z * sqrt(vi[i]),
      weight = w[i]
    )
  })
  interval <- function(p) {
    if (is.null(p)) {
      return(NULL)
    }
    list(
      est = as.numeric(p$pred),
      se = if (is.null(p$se)) NULL else as.numeric(p$se),
      ciLow = as.numeric(p$ci.lb),
      ciHigh = as.numeric(p$ci.ub),
      piLow = as.numeric(p$pi.lb %||% p$ci.lb),
      piHigh = as.numeric(p$pi.ub %||% p$ci.ub)
    )
  }
  het <- if (three_level) {
    # Multilevel I² per level (Cheung 2014; the metafor FAQ): each variance component over the total variance
    W <- diag(1 / res$vi)
    X <- stats::model.matrix(res)
    P <- W - W %*% X %*% solve(t(X) %*% W %*% X) %*% t(X) %*% W
    typical <- (res$k - res$p) / sum(diag(P))
    list(
      sigma2 = res$sigma2,
      sigma2se = if (full_se) env$full$sigma2_se else NULL,
      I2 = 100 * res$sigma2 / (sum(res$sigma2) + typical),
      levels = I(c(cluster, "effect size")),
      clusters = res$s.nlevels[1]
    )
  } else if (separate) {
    structure(list(), names = character(0))  # each subgroup has its own: see the subgroups
  } else {
    ci <- env$heterogeneity$random
    row <- function(r) {
      if (is.null(ci)) {
        return(NULL)
      }
      list(est = ci[r, 1], ciLow = ci[r, 2], ciHigh = ci[r, 3])
    }
    list(
      tau2 = res$tau2,
      tau2se = if (full_se) env$full$tau2_se else res$se.tau2,
      I2 = res$I2,
      H2 = res$H2,
      R2 = res$R2,
      ci = list(tau2 = row(1), tau = row(2), I2 = row(3), H2 = row(4))
    )
  }
  fit_col <- if (method == "REML") "REML" else "ML"
  fs <- res$fit.stats[, fit_col]
  subgroups <- NULL
  if (!is.null(subgroup_col) && !is.null(env$own)) {
    means <- if (separate) env$own else env$common
    rows <- lapply(names(means), function(lev) {
      m <- means[[lev]]
      o <- env$own[[lev]]
      list(
        level = lev,
        k = m$k,
        est = as.numeric(stats::coef(m)),
        se = m$se,
        z = m$zval,
        p = m$pval,
        ciLow = m$ci.lb,
        ciHigh = m$ci.ub,
        Q = if (is.null(o)) NULL else o$QE,
        Qdf = if (is.null(o)) NULL else o$k - 1,
        Qp = if (is.null(o)) NULL else o$QEp,
        tau2 = if (is.null(o) || method == "FE") NULL else o$tau2,
        I2 = if (is.null(o)) NULL else o$I2
      )
    })
    q_within <- if (separate) sum(vapply(env$own, function(f) f$QE, 0)) else res$QE
    df_within <- if (separate) sum(vapply(env$own, function(f) f$k - 1, 0)) else res$k - res$p
    ov <- env$overall
    subgroups <- list(
      tau2 = subgroup_tau2,
      rows = rows,
      Qwithin = q_within,
      QwithinDf = df_within,
      QwithinP = stats::pchisq(q_within, df_within, lower.tail = FALSE),
      Qbetween = res$QM,
      QbetweenDf = res$QMdf[1],
      QbetweenP = res$QMp,
      overall = if (is.null(ov)) {
        NULL
      } else {
        list(est = as.numeric(stats::coef(ov)), se = ov$se, ciLow = ov$ci.lb, ciHigh = ov$ci.ub)
      }
    )
  }
  out <- list(
    measure = measure,
    method = method,
    knha = knha,
    tTest = t_test,
    threeLevel = three_level,
    k = if (separate) nrow(dat) else res$k,
    studies = studies,
    coefs = ps_meta_coefs(if (full_se) env$full$coefs else stats::coef(summary(res)), fr$back),
    seType = if (three_level || full_se) se_type else NULL,
    heterogeneityCi = if (!three_level && method != "FE") het_ci else NULL,
    sjStart = if (method == "SJ") sj_start else NULL,
    smdVariance = if (measure == "SMD") smd_vtype else NULL,
    predictionInterval = if (pi_type != "default") pi_type else NULL,
    weighting = if (n_weights) "n" else NULL,
    zeroCells = if (no_add) "none" else NULL,
    pooled = interval(env$pooled),
    pooledBack = interval(env$pooled_back),
    Q = if (separate) subgroups$Qwithin else res$QE,
    Qdf = if (separate) subgroups$QwithinDf else res$k - res$p,
    Qp = if (separate) subgroups$QwithinP else res$QEp,
    QM = if (length(moderators)) res$QM else NULL,
    QMdf = if (length(moderators)) I(res$QMdf[!is.na(res$QMdf)]) else NULL,
    QMp = if (length(moderators)) res$QMp else NULL,
    heterogeneity = het,
    subgroups = subgroups,
    fit = if (separate) NULL else list(logLik = fs[1], deviance = fs[2], AIC = fs[3], BIC = fs[4], AICc = fs[5]),
    warnings = env$.warnings,
    engine = ps_engine("metafor")
  )
  if (bias && !is.null(env$egger)) {
    tfl <- env$filled
    fill <- tfl$fill
    out$bias <- list(
      egger = c(ps_meta_regtest(env$egger), list(model = egger_model)),
      rank = list(tau = unname(env$rank$tau), p = unname(env$rank$pval)),
      trimfill = list(
        estimator = tf_estimator,
        k0 = tfl$k0,
        k0Se = tfl$se.k0,
        side = tfl$side,
        est = as.numeric(tfl$beta),
        se = tfl$se,
        p = tfl$pval,
        ciLow = tfl$ci.lb,
        ciHigh = tfl$ci.ub,
        tau2 = tfl$tau2,
        filled = lapply(which(fill), function(i) list(yi = tfl$yi[i], vi = tfl$vi[i]))
      ),
      pet = ps_meta_regtest(env$pet),
      peese = ps_meta_regtest(env$peese)
    )
  }
  if (influence && !is.null(env$inf)) {
    inf <- env$inf$inf
    # (metafor's dfbs is a list.rma, one column per coefficient)
    dfb <- as.matrix(as.data.frame(env$inf$dfbs))
    out$influence <- lapply(seq_along(inf$rstudent), function(i) {
      list(
        label = study_labels[i],
        rstudent = inf$rstudent[i],
        dffits = inf$dffits[i],
        cook = inf$cook.d[i],
        covr = inf$cov.r[i],
        tau2del = inf$tau2.del[i],
        QEdel = inf$QE.del[i],
        hat = inf$hat[i],
        weight = inf$weight[i],
        influential = isTRUE(env$inf$is.infl[i]),
        # DFBETAS: the change in each coefficient when the study is left out, in standard errors (Viechtbauer &
        # Cheung 2010, Eq. 20), in the order of the coefficients table
        dfbetas = I(unname(as.numeric(dfb[i, ])))
      )
    })
    loo <- env$loo
    if (!is.null(loo)) {
      out$leaveOneOut <- lapply(seq_along(loo$estimate), function(i) {
        list(
          label = study_labels[i],
          est = loo$estimate[i],
          se = loo$se[i],
          p = loo$pval[i],
          ciLow = loo$ci.lb[i],
          ciHigh = loo$ci.ub[i],
          Q = loo$Q[i],
          Qp = loo$Qp[i],
          tau2 = loo$tau2[i],
          I2 = loo$I2[i]
        )
      })
    }
  }
  ps_json(out)
}
