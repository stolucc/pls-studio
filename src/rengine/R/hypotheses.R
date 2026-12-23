# Informative hypotheses on the labelled parameters of the CB-SEM model on the canvas: order-restricted hypotheses
# ("b1 > b2 > 0", "b1 = b2") evaluated by the GORICA (Altinisik, Van Lissa, Hoijtink, Oldehinkel & Kuiper 2021;
# restriktor::goric on the lavaan fit, its estimates and their covariance matrix) and by approximate adjusted
# fractional Bayes factors (Gu, Mulder & Hoijtink 2018; bain::bain on the lavaan fit).

#' One constraint as the app prints it (model/hypothesis.ts constraintText): one comparison of two linear sides of
#' labels, numbers, + - * and abs(label); anything else is refused. Returns the labels it names.
ps_hyp_constraint <- function(x) {
  ok <- is.character(x) && length(x) == 1 && nchar(x) <= 1000 && grepl("^[A-Za-z0-9_ .+*<>=()-]+$", x) &&
    lengths(regmatches(x, gregexpr("[<>=]", x))) == 1
  # (parentheses only around one label after abs: abs(b1))
  if (ok) ok <- !grepl("[()]", gsub("abs\\([A-Za-z][A-Za-z0-9_]{0,30}\\)", "", x))
  if (!ok) stop("Invalid hypothesis in the request.")
  names <- setdiff(regmatches(x, gregexpr("[A-Za-z][A-Za-z0-9_]*", x))[[1]], "abs")
  for (n in names) ps_label(n)
  names
}

#' The hypotheses of the request: each a list of constraints (at most 10 hypotheses).
ps_hyp_list <- function(hs) {
  if (!is.list(hs) || !length(hs) || length(hs) > 10) stop("Invalid hypotheses in the request.")
  lapply(hs, function(h) {
    cs <- unlist(h$constraints)
    if (!is.character(cs) || !length(cs) || length(cs) > 50) {
      stop("Invalid hypothesis in the request.")
    }
    cs
  })
}

#' GORICA values and weights (restriktor) and/or Bayes factors and posterior model probabilities (bain) of the
#' hypotheses, on the model's estimates (unstandardised, or standardised: standardizedSolution and its covariance).
ps_cb_hypotheses <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "Informative hypothesis evaluation", raw = FALSE)
  if (identical(req$estimator, "2SLS")) {
    stop("Informative hypotheses need the covariance matrix of all estimates; MIIV-2SLS estimates the model equation by equation.")
  }
  o <- req$hyp
  hs <- ps_hyp_list(o$hypotheses)
  labels <- unique(unlist(lapply(unlist(hs), ps_hyp_constraint)))
  method <- o[["method", exact = TRUE]]
  if (!(is.character(method) && length(method) == 1 && method %in% c("gorica", "bain", "both"))) {
    stop("Invalid method in the request.")
  }
  gorica <- method != "bain"
  bf <- method != "gorica"
  comparison <- o[["comparison", exact = TRUE]] %||% "complement"
  if (!(is.character(comparison) && length(comparison) == 1 && comparison %in% c("complement", "unconstrained", "none"))) {
    stop("Invalid comparison in the request.")
  }
  if (gorica && comparison == "complement" && length(hs) != 1) {
    stop("The comparison with the complement is for one hypothesis; with several, compare them with the unconstrained hypothesis or with each other.")
  }
  if (gorica && comparison == "none" && length(hs) < 2) {
    stop("With one hypothesis, compare it with its complement or with the unconstrained hypothesis.")
  }
  if (bf && any(grepl("abs(", unlist(hs), fixed = TRUE))) {
    stop("bain has no abs(): compare signed parameters, or use the GORICA alone.")
  }
  if (bf && !is.null(b$group_var)) {
    stop("Bayes factors (bain) are available for one group here; use the GORICA with groups.")
  }
  std <- isTRUE(o$standardized)
  fraction <- as.integer(ps_number(o$fraction %||% 1, "fraction"))
  if (is.na(fraction) || fraction < 1 || fraction > 3) stop("The fraction must be 1, 2 or 3.")
  seed <- as.integer(ps_number(o$seed %||% 100, "seed"))
  q <- function(x) encodeString(x, quote = '"')
  hnames <- paste0("H", seq_along(hs))
  body <- c(
    b$body, "",
    "# ---- Informative hypotheses on the labelled parameters ----",
    "# One hypothesis per element, its constraints joined by ; (restriktor) or & (bain).",
    sprintf(
      "hypotheses <- list(%s)",
      paste(sprintf("%s = %s", hnames, vapply(hs, function(cs) q(paste(cs, collapse = "; ")), "")), collapse = ",\n  ")
    ),
    sprintf("labels <- %s", ps_q(labels)),
    "unknown <- setdiff(labels, names(coef(fit)))",
    "if (length(unknown)) stop(\"Not free labelled parameters of the model: \", paste(unknown, collapse = \", \"))",
    sprintf(
      "estimates <- subset(%s, label %%in%% labels & !duplicated(label))",
      if (std) "standardizedSolution(fit)" else "parameterEstimates(fit)"
    ),
    if (gorica) {
      c(
        "",
        "# GORICA (Altinisik et al. 2021): the order-restricted fit (log-likelihood of the estimates under the constraints,",
        "# from their asymptotic normal distribution) minus a penalty for the hypothesis's complexity (from chi-bar-square",
        "# level probabilities); lower is better, and the weights are the relative support.",
        "suppressPackageStartupMessages(library(restriktor))",
        sprintf("set.seed(%d)", seed),
        sprintf(
          "gorica <- goric(fit, hypotheses = hypotheses, comparison = %s, type = \"gorica\", standardized = %s)",
          q(comparison),
          if (std) "TRUE" else "FALSE"
        )
      )
    },
    if (bf) {
      c(
        "",
        "# Approximate adjusted fractional Bayes factors (Gu, Mulder & Hoijtink 2018): each hypothesis against the",
        "# unconstrained (BF.u) and against its complement (BF.c), and the posterior model probabilities.",
        "suppressPackageStartupMessages(library(bain))",
        sprintf("set.seed(%d)", seed),
        sprintf(
          "bf <- bain(fit, %s, fraction = %d, standardize = %s)",
          q(paste(vapply(hs, function(cs) paste(cs, collapse = " & "), ""), collapse = "; ")),
          fraction,
          if (std) "TRUE" else "FALSE"
        )
      )
    }
  )
  pkgs <- c("lavaan", if (gorica) "restriktor", if (bf) "bain")
  if (export) {
    return(ps_script(
      sprintf("Informative hypotheses: %s", c(gorica = "GORICA (restriktor)", bain = "Bayes factors (bain)", both = "GORICA (restriktor) and Bayes factors (bain)")[[method]]),
      pkgs,
      b$inputs,
      body,
      c(
        "print(estimates)",
        if (gorica) c("print(gorica)", "summary(gorica)"),
        if (bf) c("print(bf)", "print(bf$BFmatrix)", "summary(bf)")
      )
    ))
  }
  env <- ps_run(body, b$inputs)
  back <- ps_cb_back(ps_esem_align(b, env$fit))
  nm <- function(x) ps_back(x, back)
  e <- env$estimates
  # Each estimate described by its kind: a path, a loading, a mean, a variance or a covariance
  path_label <- paste(nm(e$rhs), "→", nm(e$lhs))
  loading_label <- paste(nm(e$lhs), "→", nm(e$rhs))
  mean_label <- paste("Mean of", nm(e$lhs))
  variance_label <- paste("Variance of", nm(e$lhs))
  covariance_label <- paste(nm(e$lhs), "↔", nm(e$rhs))
  what <- ifelse(e$op == "~", path_label,
    ifelse(e$op == "=~", loading_label,
      ifelse(e$op == "~1", mean_label,
        ifelse(e$lhs == e$rhs, variance_label, covariance_label)
      )
    )
  )
  est <- if (std) e$est.std else e$est
  num <- function(x) I(unname(as.numeric(x)))
  out_g <- NULL
  if (gorica) {
    g <- env$gorica
    r <- g$result
    out_g <- list(
      models = I(as.character(r$model)),
      loglik = num(r$loglik),
      penalty = num(r$penalty),
      gorica = num(r$gorica),
      weights = num(r$gorica.weights),
      ratio = lapply(seq_len(nrow(g$ratio.gw)), function(i) num(g$ratio.gw[i, ])),
      comparison = comparison
    )
  }
  out_b <- NULL
  if (bf) {
    f <- env$bf$fit
    col <- function(k) num(if (is.null(f[[k]])) rep(NA_real_, nrow(f)) else f[[k]])
    out_b <- list(
      rows = I(rownames(f)),
      fit = col("Fit"),
      com = col("Com"),
      bfu = col("BF.u"),
      bfc = col("BF.c"),
      pmpa = col("PMPa"),
      pmpb = col("PMPb"),
      pmpc = col("PMPc"),
      matrix = lapply(seq_len(nrow(env$bf$BFmatrix)), function(i) num(env$bf$BFmatrix[i, ])),
      fraction = fraction
    )
  }
  ps_json(list(
    hypotheses = I(vapply(hs, function(cs) paste(cs, collapse = " & "), "")),
    estimates = list(label = I(e$label), what = I(what), est = num(est), se = num(e$se)),
    standardized = std,
    n = sum(lavInspect(env$fit, "ntotal")),
    gorica = out_g,
    bain = out_b,
    warnings = env$.warnings,
    engine = do.call(
      ps_engine,
      c(
        list(if (gorica) "restriktor" else "bain"),
        as.list(setNames(setdiff(pkgs, if (gorica) "restriktor" else "bain"), setdiff(pkgs, if (gorica) "restriktor" else "bain")))
      )
    )
  ))
}

#' A parameter name the hypothesis syntax accepts (a letter, then letters, digits or _), unique within `taken`.
ps_hyp_ident <- function(x) {
  s <- gsub("_+", "_", gsub("[^A-Za-z0-9_]", "_", x))
  s <- ifelse(grepl("^[A-Za-z]", s), s, paste0("m", s))
  make.unique(s, sep = "_")
}

#' The names of the group means: one factor, its name and level ("group1"); two, both joined by _ ("sexf_condA"),
#' in the order of the levels (the first factor's slowest). `labs`: the level names of each factor.
ps_hyp_mean_names <- function(fac, labs) {
  if (length(fac) == 1) {
    return(ps_hyp_ident(paste0(fac[1], labs[[1]])))
  }
  g <- expand.grid(b = labs[[2]], a = labs[[1]], stringsAsFactors = FALSE)
  ps_hyp_ident(paste0(fac[1], g$a, "_", fac[2], g$b))
}

#' The GORIC(A) table of a restriktor::goric result (`type`: "goric" or "gorica"; their columns are so named).
ps_hyp_goric_out <- function(g, type, comparison) {
  num <- function(x) I(unname(as.numeric(x)))
  r <- g$result
  list(
    models = I(as.character(r[["model"]])),
    loglik = num(r[["loglik"]]),
    penalty = num(r[["penalty"]]),
    gorica = num(r[[type]]),
    weights = num(r[[paste0(type, ".weights")]]),
    ratio = lapply(seq_len(nrow(g$ratio.gw)), function(i) num(g$ratio.gw[i, ])),
    comparison = comparison,
    type = type
  )
}

#' The tables of a bain result.
ps_hyp_bain_out <- function(b, fraction) {
  num <- function(x) I(unname(as.numeric(x)))
  f <- b$fit
  col <- function(k) num(if (is.null(f[[k]])) rep(NA_real_, nrow(f)) else f[[k]])
  list(
    rows = I(rownames(f)),
    fit = col("Fit"),
    com = col("Com"),
    bfu = col("BF.u"),
    bfc = col("BF.c"),
    pmpa = col("PMPa"),
    pmpb = col("PMPb"),
    pmpc = col("PMPc"),
    matrix = lapply(seq_len(nrow(b$BFmatrix)), function(i) num(b$BFmatrix[i, ])),
    fraction = fraction
  )
}

#' Informative hypotheses on group means (Hoijtink, Mulder, van Lissa & Gu 2019; Kuiper & Hoijtink 2010): the
#' means of an outcome in the groups of one factor, or in the cells of two, estimated by lm without an intercept
#' (a common residual variance, as ANOVA); bain's approximate adjusted fractional Bayes factors and restriktor's
#' GORIC (the order-restricted likelihood) on them.
ps_hyp_means <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  y <- req$outcome %||% ""
  if (!(is.character(y) && length(y) == 1 && nzchar(y))) stop("Choose the outcome.")
  fac <- as.character(unlist(req$factors))
  if (length(fac) < 1 || length(fac) > 2) stop("Choose one or two grouping factors.")
  if (y %in% fac || anyDuplicated(fac)) stop("The outcome and the grouping factors must be different columns.")
  o <- req$hyp
  hs <- ps_hyp_list(o$hypotheses)
  labels <- unique(unlist(lapply(unlist(hs), ps_hyp_constraint)))
  method <- o[["method", exact = TRUE]]
  if (!(is.character(method) && length(method) == 1 && method %in% c("gorica", "bain", "both"))) {
    stop("Invalid method in the request.")
  }
  gorica <- method != "bain"
  bf <- method != "gorica"
  comparison <- o[["comparison", exact = TRUE]] %||% "complement"
  if (!(is.character(comparison) && length(comparison) == 1 && comparison %in% c("complement", "unconstrained", "none"))) {
    stop("Invalid comparison in the request.")
  }
  if (gorica && comparison == "complement" && length(hs) != 1) {
    stop("The comparison with the complement is for one hypothesis; with several, compare them with the unconstrained hypothesis or with each other.")
  }
  if (gorica && comparison == "none" && length(hs) < 2) {
    stop("With one hypothesis, compare it with its complement or with the unconstrained hypothesis.")
  }
  if (bf && any(grepl("abs(", unlist(hs), fixed = TRUE))) {
    stop("bain has no abs(): compare signed parameters, or use the GORIC alone.")
  }
  fraction <- as.integer(ps_number(o$fraction %||% 1, "fraction"))
  if (is.na(fraction) || fraction < 1 || fraction > 3) stop("The fraction must be 1, 2 or 3.")
  seed <- as.integer(ps_number(o$seed %||% 100, "seed"))
  fr <- ps_long_frame(req, c(y, fac))
  v <- fr$v
  vf <- unname(v[fac])
  labs <- lapply(fac, function(f) ps_bt_labels(req, fr, f))
  names_m <- ps_hyp_mean_names(fac, labs)
  q <- function(x) encodeString(x, quote = '"')
  hnames <- paste0("H", seq_along(hs))
  cell <- if (length(fac) == 1) {
    sprintf("data$%s", vf[1])
  } else {
    sprintf("interaction(data$%s, data$%s, sep = \"_\", lex.order = TRUE)", vf[1], vf[2])
  }
  body <- c(
    "# ---- Group means ----",
    sprintf("data <- data[complete.cases(data[, %s]), , drop = FALSE]", ps_q(c(v[[y]], vf))),
    vapply(fac, function(f) ps_bt_factor_line(req, fr, f), ""),
    sprintf("cell <- %s", cell),
    sprintf("means <- %s  # the parameters the hypotheses name, one per %s", ps_q(names_m), if (length(fac) == 1) "group" else "cell"),
    "n_cell <- as.vector(table(cell))",
    "if (any(n_cell == 0)) stop(\"Some combinations of the two factors have no cases: every cell needs at least two values.\")",
    "if (any(n_cell < 2)) stop(\"Every group needs at least two values.\")",
    "# The means by lm without an intercept: one column per group, the residual variance pooled over the groups",
    "dd <- as.data.frame(model.matrix(~ 0 + cell))",
    "names(dd) <- means",
    sprintf("dd$.y <- data$%s", v[[y]]),
    "fit <- lm(.y ~ 0 + ., data = dd)",
    "",
    "# ---- Informative hypotheses on the means ----",
    sprintf(
      "hypotheses <- list(%s)",
      paste(sprintf("%s = %s", hnames, vapply(hs, function(cs) q(paste(cs, collapse = "; ")), "")), collapse = ",\n  ")
    ),
    sprintf("labels <- %s", ps_q(labels)),
    "unknown <- setdiff(labels, means)",
    "if (length(unknown)) stop(\"Not group means of the analysis: \", paste(unknown, collapse = \", \"), \" (the means are \", paste(means, collapse = \", \"), \")\")",
    if (gorica) {
      c(
        "",
        "# GORIC (Kuiper, Hoijtink & Silvapulle 2011): the order-restricted log-likelihood minus a penalty for the",
        "# hypothesis's complexity (from chi-bar-square level probabilities); lower is better, the weights are the",
        "# relative support.",
        "suppressPackageStartupMessages(library(restriktor))",
        sprintf("set.seed(%d)", seed),
        sprintf("goric_out <- goric(fit, hypotheses = hypotheses, comparison = %s, type = \"goric\")", q(comparison))
      )
    },
    if (bf) {
      c(
        "",
        "# Approximate adjusted fractional Bayes factors (Gu, Mulder & Hoijtink 2018; the tutorial: Hoijtink, Mulder,",
        "# van Lissa & Gu 2019): each hypothesis against the unconstrained (BF.u) and its complement (BF.c), and the",
        "# posterior model probabilities. As bain does for lm(y ~ group - 1): each mean with its own variance",
        "# sigma^2 / n_j (sigma pooled over the groups), and the prior from a fraction of each group's own data",
        "# (group_parameters = 1; Hoijtink, Gu & Mulder 2019).",
        "suppressPackageStartupMessages(library(bain))",
        "est <- setNames(coef(fit), means)",
        "Sigma_g <- lapply(summary(fit)$sigma^2 / n_cell, matrix)",
        sprintf("set.seed(%d)", seed),
        sprintf(
          "bf <- bain(est, %s, n = n_cell, Sigma = Sigma_g, group_parameters = 1, joint_parameters = 0, fraction = %d)",
          q(paste(vapply(hs, function(cs) paste(cs, collapse = " & "), ""), collapse = "; ")),
          fraction
        )
      )
    }
  )
  pkgs <- c(if (gorica) "restriktor", if (bf) "bain")
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      sprintf("Informative hypotheses on group means: %s", c(gorica = "GORIC (restriktor)", bain = "Bayes factors (bain)", both = "GORIC (restriktor) and Bayes factors (bain)")[[method]]),
      pkgs, inputs, body,
      c("print(coef(summary(fit)))", if (gorica) c("print(goric_out)", "summary(goric_out)"), if (bf) c("print(bf)", "print(bf$BFmatrix)", "summary(bf)"))
    ))
  }
  env <- ps_run(body, inputs)
  cf <- stats::coef(summary(env$fit))
  cell_names <- if (length(fac) == 1) {
    paste0(fac[1], " = ", labs[[1]])
  } else {
    g <- expand.grid(b = labs[[2]], a = labs[[1]], stringsAsFactors = FALSE)
    paste0(fac[1], " = ", g$a, ", ", fac[2], " = ", g$b)
  }
  num <- function(x) I(unname(as.numeric(x)))
  ps_json(list(
    hypotheses = I(vapply(hs, function(cs) paste(cs, collapse = " & "), "")),
    estimates = list(
      label = I(env$means),
      what = I(sprintf("Mean of %s, %s (n = %d)", y, cell_names, env$n_cell)),
      est = num(cf[env$means, "Estimate"]),
      se = num(cf[env$means, "Std. Error"])
    ),
    standardized = FALSE,
    n = nrow(env$dd),
    sigma = summary(env$fit)$sigma,
    gorica = if (gorica) ps_hyp_goric_out(env$goric_out, "goric", comparison) else NULL,
    bain = if (bf) ps_hyp_bain_out(env$bf, fraction) else NULL,
    warnings = env$.warnings,
    engine = do.call(ps_engine, c(list(if (gorica) "restriktor" else "bain"), as.list(setNames(setdiff(pkgs, if (gorica) "restriktor" else "bain"), setdiff(pkgs, if (gorica) "restriktor" else "bain")))))
  ))
}
