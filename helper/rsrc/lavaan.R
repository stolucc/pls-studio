# PLS Studio <-> lavaan. Builds the lavaan script for the diagram (JSON
# request), runs it, and returns what the app's CB-SEM views need, with the
# user's names restored. ps_cb(req, export = TRUE) returns the script instead.
# All estimation is lavaan's; this file only writes code and shapes output.

#' "1*a + b + c": the marker loading fixed to 1, made explicit.
#' Loadings of a factor: the marker fixed to 1 (or to the user's value), other user-fixed loadings as value*name.
#' `free_first`: the first loading estimated as well (NA*), the scale being set elsewhere (a fixed path into the factor).
ps_marked <- function(v, fixed = list(), labels = list(), free_first = FALSE, label_mod = function(l) paste0(ps_label(l), "*"),
                      group_values = list(), group_mod = NULL) {
  # Each loading's prefix: "value*" when fixed, "label*" when labelled, "c(...)*" with a value per group, nothing
  # when free
  loading_prefix <- function(x) {
    if (!is.null(group_values[[x]])) {
      group_mod(group_values[[x]])
    } else if (!is.null(fixed[[x]])) {
      paste0(ps_num(fixed[[x]]), "*")
    } else if (!is.null(labels[[x]])) {
      label_mod(labels[[x]])
    } else {
      ""
    }
  }
  pre <- vapply(v, loading_prefix, "")
  # (a free first loading that is labelled is written twice, NA* frees it and the label names it: lavaan's way)
  if (isTRUE(free_first) && is.null(fixed[[v[1]]]) && nzchar(pre[1])) {
    return(paste(c(paste0("NA*", v[1]), paste0(pre, v)), collapse = " + "))
  }
  # (a labelled marker is written twice too, 1* fixes it and the label names it: other loadings with the same label
  # are then held at its 1, as lavaan reads a*y1 + a*y2 + a*y3 with y1 the marker, and defined parameters can use it)
  if (!isTRUE(free_first) && is.null(fixed[[v[1]]]) && is.null(group_values[[v[1]]]) && !is.null(labels[[v[1]]])) {
    return(paste(c(paste0("1*", v[1]), paste0(pre, v)), collapse = " + "))
  }
  if (!nzchar(pre[1])) {
    pre[1] <- if (isTRUE(free_first)) "NA*" else "1*"
  }
  paste(paste0(pre, v), collapse = " + ")
}

#' Standard errors as Mplus's WLSMV (Muthen, du Toit & Spisic 1997), the script lines that follow the fit:
#' since 0.7-2 lavaan puts the observed information (the Hessian) in the sandwich's bread for DWLS and ULS with
#' categorical data; Mplus, and lavaan up to 0.7-1, the expected one, (Delta' W Delta)^-1 (information.bread =
#' "expected" in the call), and Mplus divides the covariance matrix of the estimates by N where lavaan divides
#' by N - G (G groups). `fits`: the name of a list of fits (EFA) instead of one fit.
ps_mplus_se_lines <- function(fits = NULL) {
  c(
    "# Standard errors as Mplus's WLSMV (Muthen, du Toit & Spisic 1997; lavaan up to 0.7-1): the expected information",
    "# in the sandwich (information.bread = \"expected\" above), and the covariance matrix of the estimates divided by N",
    "# where lavaan divides by N - G (G groups). z, p, intervals, standardised standard errors, defined parameters and",
    "# Wald tests follow from it; estimates and the test statistic are unchanged.",
    "mplus_se <- function(fit) {",
    "  if (is.null(fit@vcov$vcov)) return(fit)",
    "  k <- 1 - lavInspect(fit, \"ngroups\") / lavInspect(fit, \"ntotal\")",
    "  fit@vcov$vcov <- fit@vcov$vcov * k",
    "  fit@ParTable$se <- fit@ParTable$se * sqrt(k)",
    "  fit@Fit@se <- fit@Fit@se * sqrt(k)",
    "  fit",
    "}",
    if (is.null(fits)) "fit <- mplus_se(fit)" else sprintf("%s <- lapply(%s, mplus_se)", fits, fits)
  )
}

#' Robust (MLR) standard errors of a two-level model with groups, the script lines that follow the fit. lavaan 0.7
#' weights each group's first-order (cluster-level) information by its share of the observations; the sandwich
#' over the clusters (Mplus's MLR) weights it by the group's share of the clusters. With one group the two agree.
#' The covariance matrix is rebuilt from lavaan's own information matrices with the clusters' shares.
PS_TWOLEVEL_GROUPS_SE <- c(
  "# Robust standard errors (MLR) with groups and clusters: the sandwich over all clusters, as Mplus. lavaan 0.7",
  "# weights each group's cluster-level first-order information by its share of the observations; here by its share",
  "# of the clusters. z, p, intervals and defined parameters follow; estimates and test statistics are unchanged.",
  "mlr_clusters <- function(fit) {",
  "  if (is.null(fit@vcov$vcov)) return(fit)",
  "  a <- list(lavmodel = fit@Model, lavsamplestats = fit@SampleStats, lavdata = fit@Data, lavcache = fit@Cache, lavimplied = fit@implied, lavh1 = fit@h1, lavoptions = fit@Options)",
  "  e_inv <- do.call(lavaan:::lav_model_info, c(a, list(extra = FALSE, augmented = TRUE, inverted = TRUE)))",
  "  b0 <- attr(do.call(lavaan:::lav_model_info_firstorder, c(a, list(extra = TRUE))), \"B0.group\")",
  "  J <- vapply(fit@Data@Lp, function(l) as.numeric(l$nclusters[[2]]), 0)",
  "  V <- e_inv %*% Reduce(`+`, lapply(seq_along(b0), function(g) b0[[g]] * J[g] / sum(J))) %*% e_inv / sum(J)",
  "  V <- V[seq_len(nrow(fit@vcov$vcov)), seq_len(ncol(fit@vcov$vcov)), drop = FALSE]",
  "  free <- fit@ParTable$free > 0",
  "  fit@vcov$vcov[] <- V",
  "  fit@ParTable$se[free] <- sqrt(diag(V))[fit@ParTable$free[free]]",
  "  fit@Fit@se[free] <- fit@ParTable$se[free]",
  "  fit",
  "}",
  "fit <- mlr_clusters(fit)"
)

#' Strata of a survey design with Mplus's TYPE = COMPLEX and STRATIFICATION (model$strataMethod = "sandwich"): the MLR
#' sandwich over the strata, the script lines that follow the fit. The bread is the inverse of the observed information
#' of all cases (Mplus's MLR); the meat sums, within each stratum h, n_h / (n_h - 1) times the cross-products of the
#' sampling units' score totals centred at the stratum's mean (each case its own unit without clusters; the clusters
#' nested in the strata otherwise). The scaled test is Mplus's Yuan-Bentler T2*: T / c with
#' c = [tr(A1^-1 B1) - tr(A0^-1 B0)] / df, the saturated model's trace (A1, B1) and the model's (A0, B0) both with this
#' meat; the baseline's likewise. With one stratum this is lavaan's MLR but for the factor n / (n - 1).
#' Keith (2019), Figure 22.28 (strataSandwich.webr.test.ts / keith2019.webr.test.ts).
PS_STRATA_SANDWICH <- c(
  "# Strata of the survey design (Mplus TYPE = COMPLEX with STRATIFICATION): the MLR sandwich over the strata.",
  "# Within each stratum the sampling units' score totals are centred at the stratum's mean and weighted n_h / (n_h - 1);",
  "# the scaled test (Mplus's Yuan-Bentler T2*) uses the same meat for the model, the saturated and the baseline models.",
  "strata_units <- function(f, data, strata, clusters) {",
  "  rows <- f@Data@case.idx[[1]]",
  "  h <- data[[strata]][rows]",
  "  k <- if (is.null(clusters)) seq_along(rows) else data[[clusters]][rows]",
  "  units <- tapply(k, h, function(x) length(unique(x)))",
  "  if (any(units < 2)) {",
  "    stop(sprintf(\"Stratum %s has one sampling unit: the sandwich over the strata needs two or more in each.\", names(units)[units < 2][1]))",
  "  }",
  "  list(h = h, k = k)",
  "}",
  "# casewise scores of every free parameter, equal ones too: with equality labels lavScores() drops the duplicates",
  "# by default, which leaves fewer columns than the information matrix has (lavaan 0.7 renamed the argument)",
  "strata_scores <- function(f) {",
  "  arg <- if (\"remove_duplicated\" %in% names(formals(lavScores))) \"remove_duplicated\" else \"remove.duplicated\"",
  "  do.call(lavScores, setNames(list(f, FALSE), c(\"object\", arg)))",
  "}",
  "strata_meat <- function(scores, units) {",
  "  parts <- lapply(split(seq_len(nrow(scores)), units$h), function(i) {",
  "    totals <- rowsum(scores[i, , drop = FALSE], units$k[i])",
  "    m <- nrow(totals)",
  "    centred <- sweep(totals, 2, colMeans(totals))",
  "    m / (m - 1) * crossprod(centred)",
  "  })",
  "  Reduce(`+`, parts)",
  "}",
  "# the inverse of the observed information of all cases (Mplus's MLR), equality constraints included",
  "strata_bread <- function(f) {",
  "  a <- list(lavmodel = f@Model, lavsamplestats = f@SampleStats, lavdata = f@Data, lavcache = f@Cache,",
  "            lavimplied = f@implied, lavh1 = f@h1, lavoptions = f@Options)",
  "  a$lavoptions$information <- c(\"observed\", \"observed\")",
  "  e_inv <- do.call(lavaan:::lav_model_info, c(a, list(extra = FALSE, augmented = TRUE, inverted = TRUE)))",
  "  p <- f@Model@nx.free",
  "  e_inv[seq_len(p), seq_len(p), drop = FALSE] / lavInspect(f, \"ntotal\")",
  "}",
  "strata_trace <- function(f, data, strata, clusters) {",
  "  sum(diag(strata_bread(f) %*% strata_meat(strata_scores(f), strata_units(f, data, strata, clusters))))",
  "}",
  "# the scaled test of a fit (its test slot) with the saturated model's trace t1",
  "strata_test <- function(f, t1, data, strata, clusters) {",
  "  test <- f@test",
  "  df <- test$standard$df",
  "  if (!isTRUE(df > 0) || is.null(test$yuan.bentler.mplus)) return(test)",
  "  c <- (t1 - strata_trace(f, data, strata, clusters)) / df",
  "  test$yuan.bentler.mplus$scaling.factor <- c",
  "  test$yuan.bentler.mplus$stat <- test$standard$stat / c",
  "  test$yuan.bentler.mplus$pvalue <- pchisq(test$yuan.bentler.mplus$stat, df, lower.tail = FALSE)",
  "  test",
  "}",
  "strata_sandwich <- function(fit, data, strata, clusters = NULL) {",
  "  # standard errors: V = A^-1 B A^-1",
  "  A <- strata_bread(fit)",
  "  V <- A %*% strata_meat(strata_scores(fit), strata_units(fit, data, strata, clusters)) %*% A",
  "  free <- fit@ParTable$free > 0",
  "  fit@vcov$vcov[] <- V",
  "  fit@ParTable$se[free] <- sqrt(diag(V))[fit@ParTable$free[free]]",
  "  fit@Fit@se[free] <- fit@ParTable$se[free]",
  "  # the saturated and the independence models over the same cases",
  "  ov <- lavNames(fit, \"ov\")",
  "  pairs <- outer(ov, ov, paste, sep = \" ~~ \")[upper.tri(diag(length(ov)), diag = TRUE)]",
  "  refit <- function(lines) {",
  "    sem(paste(lines, collapse = \"\\n\"), data = data, estimator = \"MLR\", missing = fit@Options$missing,",
  "        fixed.x = FALSE, meanstructure = TRUE)",
  "  }",
  "  t1 <- strata_trace(refit(c(pairs, paste(ov, \"~ 1\"))), data, strata, clusters)",
  "  fit@external$strata_h1_trace <- t1",
  "  fit@test <- strata_test(fit, t1, data, strata, clusters)",
  "  if (length(fit@baseline) && !is.null(fit@baseline$test)) {",
  "    independence <- refit(c(paste(ov, \"~~\", ov), paste(ov, \"~ 1\")))",
  "    fit@baseline$test <- strata_test(independence, t1, data, strata, clusters)",
  "  }",
  "  fit",
  "}"
)

#' Whether the request asks for Mplus 5's WLSMV test statistic (model$wlsmvTest = "meanVariance").
ps_wlsmv_old_test <- function(req) {
  t <- req$model$wlsmvTest
  if (!is.null(t) && !identical(t, "meanVariance")) stop("Invalid WLSMV test statistic in the request.")
  !is.null(t) && isTRUE(req$estimator %in% c("WLSMV", "ULSMV"))
}

#' fitMeasures' choice of scaled test: lavaan reports its first robust test, the scaled and shifted one WLSMV always
#' computes; with Mplus 5's statistic requested the mean- and variance-adjusted one.
#' Each group's contribution to the χ² (Mplus's "Chi-Square Contributions From Each Group"): lavaan's stat.group of
#' the standard test and, with a robust estimator, of the test the fit measures report (the scaled test's group
#' contributions are the standard ones divided by the scaling factor). NULL when lavaan gives none.
ps_cb_group_chisq <- function(fit, req) {
  ts <- lavaan::lavInspect(fit, "test")
  standard <- ts$standard$stat.group
  if (is.null(standard)) {
    return(NULL)
  }
  robust <- setdiff(names(ts), "standard")
  if (ps_wlsmv_old_test(req) && "mean.var.adjusted" %in% robust) robust <- "mean.var.adjusted"
  scaled <- if (length(robust)) ts[[robust[1]]]$stat.group else NULL
  list(standard = as.numeric(standard), scaled = if (!is.null(scaled)) as.numeric(scaled))
}

#' The fit measures the CB-SEM results read: lavaan's fitMeasures names, mapped to the app's in lavaan.ts
#' (LAVAAN_FIT). A fit has only those its estimator gives (lavaan leaves out the others without a word), and the app
#' computes PS_CB_FIT_ADDED itself. fitMeasureNames.webr.test.ts fits every estimator and checks that each name is one
#' lavaan or the app gives: a misspelt or retired name fails that test instead of disappearing from the results.
PS_CB_FIT_MEASURES <- c(
  "npar",
  "chisq",
  "df",
  "pvalue",
  "chisq.scaled",
  "df.scaled",
  "pvalue.scaled",
  "chisq.scaling.factor",
  "chisq.shift.parameter",
  "baseline.chisq",
  "baseline.df",
  "baseline.chisq.scaled",
  "cfi",
  "tli",
  "cfi.scaled",
  "tli.scaled",
  "cfi.robust",
  "tli.robust",
  "rmsea",
  "rmsea.ci.lower",
  "rmsea.ci.upper",
  "rmsea.pvalue",
  "rmsea.scaled",
  "rmsea.ci.lower.scaled",
  "rmsea.ci.upper.scaled",
  "rmsea.pvalue.scaled",
  "rmsea.robust",
  "srmr",
  "srmr.nomean",
  "rls.chisq",
  "eqs.aic",
  "eqs.caic",
  "eqs.baseline.aic",
  "eqs.baseline.caic",
  "rls.pvalue",
  "ts.res.chisq",
  "ts.res.pvalue",
  "rmr",
  "logl",
  "aic",
  "bic"
)
PS_CB_FIT_ADDED <- c(
  "chisq.shift.parameter", # ps_cb_shift (lavaan keeps it in lavInspect(fit, "test"))
  "srmr.nomean", # ps_cb_srmr_nomean
  "rls.chisq", "rls.pvalue", # ps_cb_rls
  "ts.res.chisq", "ts.res.pvalue", # ps_cb_ts_residual
  "eqs.aic", "eqs.caic", "eqs.baseline.aic", "eqs.baseline.caic" # ps_cb_eqs_ic
)

#' The shift parameter of the scaled-and-shifted test (MLMV, WLSMV; Asparouhov & Muthen 2010), from the test the fit
#' measures report: fitMeasures has no entry for it (lavaan keeps it in lavInspect(fit, "test")). NULL when that
#' test has no shift (the Satorra-Bentler or mean- and variance-adjusted statistics).
ps_cb_shift <- function(fit, req) {
  ts <- lavaan::lavInspect(fit, "test")
  robust <- setdiff(names(ts), "standard")
  if (ps_wlsmv_old_test(req) && "mean.var.adjusted" %in% robust) robust <- "mean.var.adjusted"
  shift <- if (length(robust)) ts[[robust[1]]]$shift.parameter else NULL
  if (length(shift) == 1 && is.finite(shift)) shift else NULL
}

ps_cb_fm_args <- function(req) {
  if (ps_wlsmv_old_test(req)) list(scaled.test = "mean.var.adjusted") else list()
}

#' The WLSMV conventions of a CB-SEM request: `args` for the lavaan call, `lines` after it.
#' Standard errors as Mplus's unless model$wlsmvSe is "lavaan" (lavaan 0.7's observed information in the sandwich);
#' with sampling clusters or weights lavaan's own (design-based) standard errors are kept. model$mimic = "Mplus":
#' Mplus's test statistic as well (lavaan's mimic = "Mplus", with gamma.vcov.mplus = FALSE). With groups mimic =
#' "Mplus" would also hold loadings and thresholds equal whenever group.equal is empty (a configural model), so
#' there the options it sets for the test statistic are written out instead (the same statistic, the model unchanged:
#' gamma.wls.mplus, gls.v11.mplus, information.expected.mplus, rmsea.scaled.mplus), the equalities being the request's.
#' With MLM or MLMV and continuous indicators model$mimic = "Mplus" is Mplus's scaled statistic: h1.information =
#' "unstructured".
ps_wlsmv_se <- function(req, ordinal, groups, design) {
  se <- req$model$wlsmvSe
  mimic <- req$model$mimic
  if (!is.null(se) && !identical(se, "lavaan")) {
    stop("Invalid WLSMV standard errors in the request.")
  }
  if (!is.null(mimic) && !identical(mimic, "Mplus")) stop("Invalid test statistic in the request.")
  wlsmv <- ordinal && isTRUE(req$estimator %in% c("WLSMV", "ULSMV"))
  # Mplus 5's test statistic (model$wlsmvTest = "meanVariance"): the mean- and variance-adjusted chi-square with its
  # degrees of freedom estimated and rounded to the nearest integer (Asparouhov & Muthen 2010, eqs. 2-3), which lavaan
  # gives with test = "mean.var.adjusted" under mimic = "Mplus" (ps_cb_scaled_test picks it for the fit measures).
  old_test <- ps_wlsmv_old_test(req)
  if (old_test) {
    if (!wlsmv) stop("Mplus 5's WLSMV test statistic is for WLSMV with ordinal indicators.")
    if (groups) stop("Mplus 5's WLSMV test statistic is available for one group.")
    mimic <- "Mplus"
  }
  args <- if (old_test) ", test = \"mean.var.adjusted\"" else ""
  # (both apply to WLSMV with ordinal indicators only; with another estimator they are kept for when it comes back)
  if (!is.null(mimic) && wlsmv) {
    args <- paste0(args, if (groups) {
      ", gamma.wls.mplus = TRUE, gls.v11.mplus = TRUE, information.expected.mplus = TRUE, rmsea.scaled.mplus = TRUE, gamma.vcov.mplus = FALSE"
    } else {
      ", mimic = \"Mplus\", gamma.vcov.mplus = FALSE"
    })
  }
  # MLM / MLMV with continuous indicators as Mplus: the Satorra-Bentler trace (and the expected information) at the
  # sample moments, not the model-implied ones (lavaan's default and EQS's; Brown 2015, Tables 9.6-9.7)
  if (!is.null(mimic) && !ordinal && isTRUE(req$estimator %in% c("MLM", "MLMV"))) {
    args <- paste0(args, ", h1.information = \"unstructured\"")
  }
  # Robust ML as Mplus (MLM, MLMV or MLR with continuous indicators): the RMSEA interval and test of close fit
  # from the scaled chi-square as if it were an ordinary one, as Mplus prints them (Byrne 2012, Tables 11.3 and
  # 11.7: .072-.138 and .000-.067); lavaan's own robust interval differs. The SRMR is picked after the fit
  # (ps_cb_mplus_srmr).
  if (!is.null(mimic) && !ordinal && isTRUE(req$estimator %in% c("MLM", "MLMV", "MLR"))) {
    args <- paste0(args, ", rmsea.scaled.mplus = TRUE")
  }
  mplus <- wlsmv && is.null(se) && !design
  if (mplus) {
    list(args = paste0(args, ", information.bread = \"expected\""), lines = ps_mplus_se_lines())
  } else {
    list(args = args, lines = character(0))
  }
}

#' Standard errors as Amos's, the script lines that follow the fit (model$amosSe): Amos fits the maximum-likelihood
#' covariance matrix, as lavaan's normal likelihood, but minimises C = (N - G) F (IBM SPSS Amos User Guide,
#' Appendix B), so its covariance matrix of the estimates is lavaan's times N / (N - G). With it the User Guide's
#' Example 6 (Wheaton, Model B) reproduces: the standard errors and all 120 critical ratios for differences.
ps_amos_se_lines <- function() {
  c(
    "# Standard errors as Amos's (Amos User Guide, Appendix B): the same ML estimates, the covariance matrix of the",
    "# estimates on N - G (G groups) where lavaan's normal likelihood has N. z, p, intervals, standardised standard",
    "# errors, defined parameters and Wald tests follow from it; estimates and the test statistic are unchanged.",
    "amos_se <- function(fit) {",
    "  opt <- lavInspect(fit, \"options\")",
    "  if (!identical(opt$estimator, \"ML\") || !identical(opt$se, \"standard\") || identical(opt$likelihood, \"wishart\") ||",
    "      !(opt$missing %in% c(\"listwise\", \"default\")) || lavInspect(fit, \"nlevels\") > 1L) {",
    "    stop(\"Amos's standard errors are for ML with N, standard errors, complete data (no FIML) and one level.\")",
    "  }",
    "  if (is.null(fit@vcov$vcov)) return(fit)",
    "  k <- lavInspect(fit, \"ntotal\") / (lavInspect(fit, \"ntotal\") - lavInspect(fit, \"ngroups\"))",
    "  fit@vcov$vcov <- fit@vcov$vcov * k",
    "  fit@ParTable$se <- fit@ParTable$se * sqrt(k)",
    "  fit@Fit@se <- fit@Fit@se * sqrt(k)",
    "  fit",
    "}",
    "fit <- amos_se(fit)"
  )
}

#' The SRMR as Mplus prints it, with model$mimic = "Mplus" and continuous indicators. Mplus computes it two ways:
#' with the expected information (MLM, MLMV) Bentler's, the residual covariances divided by the observed standard
#' deviations; with the observed information (MLR, and ML with missing data) the differences between the observed
#' and the model-implied correlations, plus the variances and the means as proportions. lavaan's mimic = "Mplus"
#' chooses the same way (lavaan's srmr_bentler and srmr_mplus); the app writes mimic's options out for several
#' groups, so the choice is made here. Byrne (2012): ch. 9, MLM, SRMR .058 (Bentler's; Mplus's way .060);
#' ch. 8, MLR with missing data, .093 (Mplus's way; Bentler's .097). Without the option, lavaan's SRMR is kept.
#' A fit measure by name, NA when lavaan did not compute it (fitMeasures is a named vector, so [[ on a name it
#' lacks is an error; two-level fits, for one, have no srmr_bentler, srmr_mplus or srmr_bentler_nomean).
ps_fm <- function(fm, name) {
  if (name %in% names(fm)) fm[[name]] else NA
}

ps_cb_mplus_srmr <- function(fm, fit, req) {
  if (is.null(req$model$mimic) || isTRUE(lavaan::lavInspect(fit, "categorical"))) {
    return(fm)
  }
  info <- lavaan::lavInspect(fit, "options")$information[1]
  if (identical(info, "expected")) {
    if (is.finite(ps_fm(fm, "srmr_bentler"))) fm[["srmr"]] <- fm[["srmr_bentler"]]
    return(fm)
  }
  if (!is.finite(ps_fm(fm, "srmr_mplus"))) {
    return(fm)
  }
  fm[["srmr"]] <- fm[["srmr_mplus"]]
  # Mplus estimates the means of raw data always: without a mean structure here the p mean residuals are zero but
  # still counted, as lavaan's mimic = "Mplus" (which adds the means) gives.
  if (!isTRUE(lavaan::lavInspect(fit, "meanstructure")) && !is.null(fit@Data@X[[1]])) {
    p <- length(lavaan::lavNames(fit, "ov"))
    fm[["srmr"]] <- fm[["srmr_mplus"]] * sqrt((p * (p + 1) / 2) / (p * (p + 1) / 2 + p))
  }
  fm
}

#' EQS's normal-theory RLS chi-square (Browne 1974; Bentler's EQS): the GLS fit function evaluated at the ML
#' estimates, its weight the model-implied matrix: n [1/2 tr(((S - Sigma) Sigma^-1)^2) + (m - mu)' Sigma^-1 (m - mu)]
#' summed over the groups, n each group's chi-square multiplier (N - 1 with the Wishart likelihood, N otherwise).
#' Raykov & Marcoulides (2006), EQS output: 18.891, 48.276, 10.724 (with means). For ML on complete continuous data.
ps_cb_rls <- function(fm, fit, req) {
  opt <- lavaan::lavInspect(fit, "options")
  # (not for two-level fits: EQS's RLS statistic is defined for one level, and their sample statistics come
  # per level, so the single-level formula below has no matrix to work on)
  if (!identical(opt$estimator, "ML") || isTRUE(lavaan::lavInspect(fit, "categorical")) ||
    !(opt$missing %in% c("listwise", "default")) || lavaan::lavInspect(fit, "nlevels") > 1L) {
    return(fm)
  }
  ss <- lavaan::lavInspect(fit, "sampstat")
  im <- lavaan::lavInspect(fit, "implied")
  ng <- lavaan::lavInspect(fit, "ngroups")
  if (ng == 1) {
    ss <- list(ss)
    im <- list(im)
  }
  n <- unlist(lavaan::lavInspect(fit, "nobs"))
  k <- if (identical(opt$likelihood, "wishart")) n - 1 else n
  t <- 0
  for (g in seq_len(ng)) {
    S <- ss[[g]]$cov
    Sig <- im[[g]]$cov[rownames(S), colnames(S)]
    Si <- solve(Sig)
    R <- (S - Sig) %*% Si
    v <- 0.5 * sum(diag(R %*% R))
    if (!is.null(ss[[g]]$mean) && !is.null(im[[g]]$mean)) {
      d <- ss[[g]]$mean - im[[g]]$mean[names(ss[[g]]$mean)]
      v <- v + as.numeric(t(d) %*% Si %*% d)
    }
    t <- t + k[g] * v
  }
  df <- fm[["df"]] %||% NA
  if (is.finite(t) && is.finite(df) && df > 0) {
    fm[["rls.chisq"]] <- t
    fm[["rls.pvalue"]] <- stats::pchisq(t, df, lower.tail = FALSE)
  }
  fm
}

#' Savalei & Bentler's (2009) residual-based statistic for the two-stage approach to missing values (their
#' Eq. 8; with auxiliary variables Eq. 14): T = e' (W - W D (D' W D)^-1 D' W) e, e the residuals of the
#' first-stage EM means and covariances from the model's, D their derivatives (lavInspect delta) and W the inverse
#' of the covariance matrix of the EM estimates (observed information). That matrix comes from a saturated FIML
#' fit to the model's variables and the auxiliary ones, its block for the model's variables (their Eq. 12):
#' lavInspect(fit, "gamma") leaves the auxiliary variables out of the information. Normal theory: plain ML
#' two-stage only (not the robust variant), one level, continuous indicators, every mean and covariance modelled.
ps_cb_ts_residual <- function(fm, fit, data) {
  opt <- lavaan::lavInspect(fit, "options")
  if (!identical(opt$missing, "two.stage") || !identical(opt$estimator, "ML") || is.null(data) ||
    isTRUE(lavaan::lavInspect(fit, "categorical")) || lavaan::lavInspect(fit, "nlevels") > 1L) {
    return(fm)
  }
  df <- fm[["df"]] %||% NA
  if (!is.finite(df) || df <= 0) {
    return(fm)
  }
  # (the auxiliary variables' names, a character vector the app wrote into the call)
  aux <- as.character(eval(fit@call[["aux"]], baseenv()) %||% character(0))
  ov <- lavaan::lavNames(fit, "ov")
  if (length(ov) + length(aux) > 40) {
    return(fm)
  }
  ng <- lavaan::lavInspect(fit, "ngroups")
  wrap <- function(x) if (ng == 1) list(x) else x
  D <- wrap(lavaan::lavInspect(fit, "delta"))
  ss <- wrap(lavaan::lavInspect(fit, "sampstat"))
  im <- wrap(lavaan::lavInspect(fit, "implied"))
  gvar <- lavaan::lavInspect(fit, "group")
  glab <- lavaan::lavInspect(fit, "group.label")
  key <- function(r) {
    if (!grepl("~~", r, fixed = TRUE)) {
      return(r)
    }
    paste(sort(strsplit(r, "~~", fixed = TRUE)[[1]]), collapse = "~~")
  }
  e <- NULL
  Wg <- list()
  for (g in seq_len(ng)) {
    dn <- rownames(D[[g]])
    # (every mean and covariance of the model's variables must be modelled: with fixed.x the covariates' are not)
    p <- length(ov)
    if (length(dn) != p + p * (p + 1) / 2) {
      return(fm)
    }
    rows <- if (ng == 1) seq_len(nrow(data)) else which(as.character(data[[gvar]]) == glab[g])
    X <- data[rows, c(ov, aux), drop = FALSE]
    allv <- c(ov, aux)
    sat <- c(
      vapply(seq_along(allv), function(i) paste0(allv[i], " ~~ ", paste(allv[i:length(allv)], collapse = " + ")), ""),
      paste0(allv, " ~ 1")
    )
    fs <- lavaan::lavaan(paste(sat, collapse = "\n"), data = X, missing = "ml", meanstructure = TRUE)
    V <- lavaan::vcov(fs)
    at <- match(vapply(dn, key, ""), vapply(rownames(V), key, ""))
    if (anyNA(at)) {
      return(fm)
    }
    Wg[[g]] <- solve(V[at, at])
    e <- c(e, vapply(dn, function(r) {
      if (grepl("~~", r, fixed = TRUE)) {
        s <- strsplit(r, "~~", fixed = TRUE)[[1]]
        ss[[g]]$cov[s[1], s[2]] - im[[g]]$cov[s[1], s[2]]
      } else {
        v <- sub("~1$", "", r)
        ss[[g]]$mean[[v]] - im[[g]]$mean[[v]]
      }
    }, 0))
  }
  # (groups are independent: W is block-diagonal)
  m <- vapply(Wg, nrow, 0L)
  W <- matrix(0, sum(m), sum(m))
  end <- cumsum(m)
  for (g in seq_len(ng)) {
    i <- (end[g] - m[g] + 1):end[g]
    W[i, i] <- Wg[[g]]
  }
  Dall <- do.call(rbind, D)
  WD <- W %*% Dall
  t <- as.numeric(t(e) %*% (W - WD %*% solve(t(Dall) %*% WD, t(WD))) %*% e)
  if (is.finite(t)) {
    fm[["ts.res.chisq"]] <- t
    fm[["ts.res.pvalue"]] <- stats::pchisq(t, df, lower.tail = FALSE)
  }
  fm
}

#' EQS's information criteria (Akaike 1987; Bozdogan 1987), as EQS prints them for the model and the independence
#' model: AIC = chi-square - 2 df and CAIC = chi-square - (ln N + 1) df, N the total sample size. They rank models as
#' lavaan's AIC does (the difference is a constant for the same data). Raykov & Marcoulides (2006), EQS output of
#' ch. 4: model AIC -13.41865, CAIC -90.28348; independence AIC 745.05883, CAIC 618.45792 (N = 250).
ps_cb_eqs_ic <- function(fm, fit) {
  N <- sum(unlist(lavaan::lavInspect(fit, "nobs")))
  pen <- log(N) + 1
  add <- function(fm, chisq, df, aic, caic) {
    x <- fm[[chisq]] %||% NA
    d <- fm[[df]] %||% NA
    if (is.finite(x) && is.finite(d) && d > 0) {
      fm[[aic]] <- x - 2 * d
      fm[[caic]] <- x - pen * d
    }
    fm
  }
  fm <- add(fm, "chisq", "df", "eqs.aic", "eqs.caic")
  add(fm, "baseline.chisq", "baseline.df", "eqs.baseline.aic", "eqs.baseline.caic")
}

#' Bentler's SRMR over the covariances only, as EQS and LISREL print it, for a model with a mean structure (lavaan's
#' srmr_bentler_nomean); lavaan's SRMR there counts the mean residuals too. Hancock, Harring & Lawrence (2013,
#' p. 317), linear growth model fitted in EQS: SRMR .010 (lavaan's with the means .012). Not with Mplus's SRMR
#' (model$mimic), nor for ordinal indicators.
ps_cb_srmr_nomean <- function(fm, fit, req) {
  if (!is.null(req$model$mimic) || isTRUE(lavaan::lavInspect(fit, "categorical"))) {
    return(fm)
  }
  if (!isTRUE(lavaan::lavInspect(fit, "meanstructure"))) {
    return(fm)
  }
  v <- ps_fm(fm, "srmr_bentler_nomean")
  if (is.finite(v)) fm[["srmr.nomean"]] <- v
  fm
}

#' A complex survey design with strata (Mplus TYPE = COMPLEX with STRATIFICATION): the lines that compute the
#' design-based means and covariances and their covariance matrix (survey package), and the fit call that fits the
#' model to them. This is lavaan.survey's method (Oberski 2014): Gamma = the design-based covariance matrix of the
#' means and the non-redundant covariances, times n, given to lavaan as NACOV with the MLM (or MLMV) estimator, so
#' the standard errors are design-based and the test is Satorra-Bentler scaled. The observed exogenous variables are
#' random (fixed.x = FALSE), as in a survey sample; with lavaan's fixed.x = TRUE the standard errors of their
#' effects would ignore that Gamma treats them as random (they then exceed svyglm's).
#' Without strata (`strata` NULL; model$designBased) the same for sampling clusters and weights alone: Oberski's
#' LISS and stream examples (sections 4.3 and 4.4), the clusters the primary sampling units of an unstratified design.
#' `refuse`: named flags of model features the design cannot be combined with. `labels`: the columns' own names.
ps_survey_call <- function(req, strata, cluster, weights, vars, extra, refuse, labels) {
  stratified <- !is.null(strata)
  # (the messages: a stratified design, or the design-based fit of clusters and weights without strata)
  what <- if (stratified) {
    "a stratified survey design"
  } else {
    "a design-based fit of the sampling clusters and weights"
  }
  What <- paste0(toupper(substr(what, 1, 1)), substring(what, 2))
  why <- c(
    groups = "multiple groups",
    ordinal = "ordinal indicators",
    imputation = "multiple imputation",
    robust = "robust ML (rsem)",
    matrix = "covariance-matrix input"
  )
  hit <- names(refuse)[refuse]
  if (length(hit)) {
    stop(sprintf(
      "%s cannot be combined with %s here.",
      What,
      paste(why[hit], collapse = ", ")
    ))
  }
  if (!is.null(req$missing) && !req$missing %in% c("casewise", "mean")) {
    stop(sprintf("With %s choose casewise deletion or mean replacement for missing values.", what))
  }
  if (!req$estimator %in% c("ML", "MLR", "MLM", "MLMV")) {
    stop(sprintf("%s is fitted by ML with design-based standard errors: choose ML, MLR, MLM or MLMV.", What))
  }
  estimator <- if (identical(req$estimator, "MLMV")) "MLMV" else "MLM"
  # lavaan.survey's options (Oberski 2014, Table 3): the design variance by Taylor linearisation (default) or the
  # stratified jackknife (survey's JKn replicates); ML with design-based standard errors (default) or WLS with the
  # generalised inverse of Gamma as the weight matrix; Gamma as estimated, or smoothed by the model (Yuan & Bentler:
  # plus the outer product of the residuals of the model fitted to the raw data).
  variance <- req$model$surveyVariance %||% "taylor"
  survey_est <- req$model$surveyEstimator %||% "ml"
  gamma_rule <- req$model$surveyGamma %||% "design"
  if (!variance %in% c("taylor", "jackknife")) stop("Unknown survey variance method.")
  if (!survey_est %in% c("ml", "wls")) stop("Unknown survey estimator.")
  if (!gamma_rule %in% c("design", "yuan-bentler")) stop("Unknown survey Gamma rule.")
  wls <- identical(survey_est, "wls")
  if (wls) estimator <- "WLS"
  # The raw-data fit (Yuan-Bentler) and the WLS fit need the means: drop any meanstructure setting from `extra`.
  extra_means <- gsub(", meanstructure = (TRUE|FALSE)", "", extra)
  ids <- if (is.null(cluster)) "~1" else paste0("~", cluster)
  design_weights <- if (is.null(weights)) "" else sprintf(", weights = ~%s", weights)
  parts <- c(
    if (stratified) sprintf("strata: %s", ps_comment(labels[["strata"]])),
    if (!is.null(cluster)) sprintf("primary sampling units: %s", ps_comment(labels[["cluster"]])),
    if (!is.null(weights)) sprintf("weights: %s", ps_comment(labels[["weights"]]))
  )
  prepare <- c(
    if (stratified) {
      sprintf("# Complex survey design (%s; Mplus TYPE = COMPLEX with STRATIFICATION).", paste(parts, collapse = "; "))
    } else {
      sprintf("# Survey design without strata (%s), fitted to its design-based moments.", paste(parts, collapse = "; "))
    },
    "# The model is fitted to design-based means and covariances, with their covariance matrix from the design",
    "# (NACOV): design-based standard errors and a Satorra-Bentler scaled test (Oberski 2014, lavaan.survey's method).",
    "# A stratum with a single primary sampling unit contributes around the grand mean (survey.lonely.psu = \"adjust\").",
    "options(survey.lonely.psu = \"adjust\")",
    if (stratified) {
      sprintf(
        "design <- svydesign(ids = %s, strata = ~%s%s, nest = TRUE, data = data)",
        ids,
        strata,
        design_weights
      )
    } else {
      sprintf("design <- svydesign(ids = %s%s, data = data)", ids, design_weights)
    },
    if (identical(variance, "jackknife") && !stratified) {
      c(
        "# The design variance by the delete-one-cluster jackknife (survey's JK1 replicates) instead of Taylor linearisation",
        "design <- as.svrepdesign(design, type = \"JK1\")"
      )
    },
    if (identical(variance, "jackknife") && stratified) {
      c(
        "# The design variance by the stratified jackknife (survey's JKn replicates) instead of Taylor linearisation",
        "design <- as.svrepdesign(design, type = \"JKn\")"
      )
    },
    sprintf("ov <- %s", ps_q(vars)),
    "survey_cov <- svyvar(stats::reformulate(ov), design, na.rm = TRUE)",
    "survey_mean <- svymean(stats::reformulate(ov), design, na.rm = TRUE)",
    "Dplus <- lav_matrix_duplication_ginv(length(ov))",
    "NACOV <- lav_matrix_bdiag(",
    "  attr(survey_mean, \"var\"),",
    "  Dplus %*% attr(survey_cov, \"var\") %*% t(Dplus)",
    ") * nrow(data)",
    "S <- as.matrix(survey_cov)",
    "attr(S, \"var\") <- NULL",
    "M <- setNames(as.vector(survey_mean), names(survey_mean))",
    "N <- nrow(data)",
    "# (the observed exogenous variables are random in a survey sample: fixed.x = FALSE)"
  )
  # (after the model is written: the smoothing fits it to the raw data first)
  smooth <- if (identical(gamma_rule, "yuan-bentler")) {
    c(
      "# Gamma smoothed by the model (Yuan & Bentler; lavaan.survey's estimator.gamma = \"Yuan-Bentler\"): plus the",
      "# outer product of the residual means and covariances of the model fitted to the raw data",
      sprintf("raw_fit <- sem(model, data = data, meanstructure = TRUE, fixed.x = FALSE%s)", extra_means),
      "raw_res <- residuals(raw_fit)",
      "r <- c(raw_res$mean, lav_matrix_vech(raw_res$cov))",
      "NACOV <- NACOV + (N / (N - 1)) * (r %*% t(r))"
    )
  }
  if (wls) {
    ps_note(paste(
      "The survey design is taken into account by WLS: the weight matrix is the generalised inverse of the design's",
      "Gamma (lavaan.survey's estimator = \"WLS\"). Oberski (2014) warns this can be unstable; the Yuan-Bentler",
      "smoothed Gamma is the usual remedy."
    ))
  } else if (!identical(req$estimator, estimator)) {
    ps_note(sprintf(
      "The survey design is taken into account by %s: estimates from the design-based moments, standard errors and the scaled test from the design (as lavaan.survey).",
      estimator
    ))
  }
  call <- if (wls) {
    sprintf(
      "fit <- sem(model, sample.cov = S, sample.mean = M, sample.nobs = N, WLS.V = MASS::ginv(NACOV), estimator = \"WLS\", meanstructure = TRUE, fixed.x = FALSE%s)",
      extra_means
    )
  } else {
    sprintf(
      "fit <- sem(model, sample.cov = S, sample.mean = M, sample.nobs = N, NACOV = NACOV, estimator = \"%s\", fixed.x = FALSE%s)",
      estimator,
      extra
    )
  }
  list(prepare = prepare, call = call, after_model = smooth)
}

#' ESEM blocks with invariant loadings, rotated jointly (Mplus ex. 5.26: the same two factors measured at two times, the
#' loadings equal across the blocks). lavaan rotates each efa() block on its own, so the rotated solution is written out
#' instead: each block's factors load on all the block's indicators, the k-th indicators of every block alike (labels),
#' the first block's factors with variance 1 and free correlations, the later blocks' variances and covariances free,
#' and the oblique geomin rotation of the stacked loadings as constraints, its stationarity conditions (Jennrich 2002:
#' the rotated loadings L, the gradient G of the criterion and the factor correlations Phi satisfy L'G = D Phi, D
#' diagonal; for the factors j and k, (L'G)_jk = (L'G)_jj Phi_jk). The maximum is the unrotated model's, and the
#' estimates and standard errors are the rotated solution's (the constrained information: the delta method through the
#' rotation). Mplus's geomin epsilon by default: 0.0001 for two factors, 0.001 for three, 0.01 for more.
ps_esem_invariant <- function(esem, n, lname) {
  rot <- esem$rotation %||% "geomin"
  if (!identical(rot, "geomin") || isTRUE(esem$orthogonal)) {
    stop("Invariant ESEM blocks are rotated jointly by oblique geomin.")
  }
  blocks <- lapply(esem$blocks, function(b) as.character(unlist(b)))
  if (length(blocks) < 2) stop("Invariant loadings need two or more ESEM blocks.")
  m <- length(blocks[[1]])
  if (any(lengths(blocks) != m) || m < 2) {
    stop("Invariant ESEM blocks need the same number of factors (two or more).")
  }
  if (any(!unlist(blocks) %in% n$cname) || anyDuplicated(unlist(blocks))) {
    stop("Invalid ESEM block in the request.")
  }
  inds <- lapply(blocks, function(fs) unique(unname(n$iv[unlist(n$inds[match(fs, n$cname)])])))
  p <- length(inds[[1]])
  if (any(lengths(inds) != p) || anyDuplicated(unlist(inds))) {
    stop("Invariant ESEM blocks need the same number of indicators, each in one block (the k-th indicators of the blocks correspond).")
  }
  eps <- esem$epsilon %||% (if (m == 2) 1e-4 else if (m == 3) 1e-3 else 1e-2)
  if (!(is.numeric(eps) && length(eps) == 1 && eps > 0 && eps <= 1)) {
    stop("Invalid geomin epsilon in the request.")
  }
  lab <- function(k, i) sprintf("lam%d_%d", k, i)
  lines <- "# ESEM blocks with invariant loadings (labels alike), rotated jointly: oblique geomin on the stacked loadings"
  # (the unrotated model, fitted first for the rotation: the first block's factors uncorrelated, the k-th factor's loadings
  #  on the first k - 1 indicators at 0)
  unrot <- "# the same blocks unrotated: the factors of the first block uncorrelated with variance 1, the loadings in echelon form"
  pairs <- utils::combn(m, 2)
  for (bi in seq_along(blocks)) {
    js <- match(blocks[[bi]], n$cname)
    for (k in seq_len(m)) {
      factor_k <- lname[[js[k]]]
      block_inds <- inds[[bi]]
      labelled <- sprintf("%s*%s", lab(k, seq_len(p)), block_inds)
      lines <- c(lines, sprintf("%s =~ NA*%s + %s", factor_k, block_inds[1], paste(labelled, collapse = " + ")))
      # Echelon form: 0 before the k-th indicator, the k-th freed (NA*), the rest labelled
      echelon <- ifelse(
        seq_len(p) < k,
        sprintf("0*%s", block_inds),
        sprintf("%s%s*%s", ifelse(seq_len(p) == k, "NA*", ""), lab(k, seq_len(p)), block_inds)
      )
      unrot <- c(unrot, sprintf("%s =~ %s", factor_k, paste(echelon, collapse = " + ")))
    }
    unrot <- sub("NA\\*(lam[0-9_]+)\\*", "NA*\\1*", unrot)
    first_of_pair <- lname[js[pairs[1, ]]]
    second_of_pair <- lname[js[pairs[2, ]]]
    if (bi == 1) {
      unit_variances <- sprintf("%s ~~ 1*%s", lname[js], lname[js])
      lines <- c(
        lines, unit_variances,
        sprintf("%s ~~ phi%d_%d*%s", first_of_pair, pairs[1, ], pairs[2, ], second_of_pair)
      )
      unrot <- c(unrot, unit_variances, sprintf("%s ~~ 0*%s", first_of_pair, second_of_pair))
    } else {
      cov_lines <- c(sprintf("%s ~~ %s", lname[js], lname[js]), sprintf("%s ~~ %s", first_of_pair, second_of_pair))
      lines <- c(lines, cov_lines)
      unrot <- c(unrot, cov_lines)
    }
  }
  # Geomin (m factors): Q = sum_i prod_k (l_ik^2 + eps)^(1/m); dQ/dl_ik is proportional to l_ik P_i^(1/m) / (l_ik^2 + eps).
  P <- vapply(seq_len(p), function(i) {
    terms <- sprintf("(%s^2 + %s)", lab(seq_len(m), i), format(eps))
    sprintf("(%s)^(1/%d)", paste(terms, collapse = "*"), m)
  }, "")
  g <- function(k, i) sprintf("%s*%s/(%s^2 + %s)", lab(k, i), P[i], lab(k, i), format(eps))
  LG <- function(j, k) {
    gradients <- vapply(seq_len(p), function(i) g(k, i), "")
    paste(sprintf("%s*%s", lab(j, seq_len(p)), gradients), collapse = " + ")
  }
  phi <- function(j, k) sprintf("phi%d_%d", min(j, k), max(j, k))
  stationarity <- function(j, k) sprintf("0 == %s - %s*(%s)", LG(j, k), phi(j, k), LG(j, j))
  cons <- unlist(lapply(seq_len(m), function(j) lapply(setdiff(seq_len(m), j), function(k) stationarity(j, k))))
  within <- unlist(lapply(blocks, function(fs) {
    js <- match(fs, n$cname)
    first_of_pair <- lname[js[pairs[1, ]]]
    second_of_pair <- lname[js[pairs[2, ]]]
    c(sprintf("%s ~~ %s", first_of_pair, second_of_pair), sprintf("%s ~~ %s", second_of_pair, first_of_pair))
  }))
  cons_header <- sprintf(
    "# the stationarity conditions of geomin (epsilon %s): (t(L) G)_jk = (t(L) G)_jj Phi_jk for every pair of factors j, k",
    format(eps)
  )
  list(
    lines = c(lines, cons_header, cons),
    unrotated = unrot, within = within, in_block = unlist(blocks),
    # (lavaan names of the blocks' factors and indicators, for the rotation's script lines)
    factors = lapply(blocks, function(fs) unname(lname[match(fs, n$cname)])), indicators = inds, eps = eps, m = m,
    # (each factor of the first block's own indicators on the diagram: they set the order of the rotated factors)
    own = lapply(match(blocks[[1]], n$cname), function(j) unname(n$iv[n$inds[[j]]]))
  )
}

#' Script lines between the unrotated fit and the rotated one: the joint geomin rotation of the stacked loadings (GPArotation,
#' oblique; the identity and 30 random starts, Mplus's number; the lowest criterion kept; each factor's loadings made to sum
#' to a positive number), and the rotated values as start values for the rotated model, from which it converges at once.
ps_esem_invariant_rotate <- function(inv) {
  q <- function(x) sprintf("c(%s)", paste(sprintf("\"%s\"", x), collapse = ", "))
  c(
    "# The joint rotation: oblique geomin of the stacked loadings of every block (GPArotation), the best of 31 starts",
    sprintf("blocks_f <- list(%s)", paste(vapply(inv$factors, q, ""), collapse = ", ")),
    sprintf("blocks_y <- list(%s)", paste(vapply(inv$indicators, q, ""), collapse = ", ")),
    "E <- lavInspect(fit_unrotated, \"est\")",
    "A <- E$lambda[blocks_y[[1]], blocks_f[[1]], drop = FALSE]",
    "rot <- NULL",
    "for (k in 0:30) {",
    "  T0 <- if (k == 0) diag(ncol(A)) else { set.seed(k); qr.Q(qr(matrix(rnorm(ncol(A)^2), ncol(A)))) }",
    sprintf(
      "  r <- GPArotation::GPFoblq(do.call(rbind, rep(list(A), length(blocks_f))), Tmat = T0, method = \"geomin\", methodArgs = list(delta = %s), eps = 1e-12, maxit = 10000)",
      format(inv$eps)
    ),
    "  if (is.null(rot) || min(r$Table[, 2]) < min(rot$Table[, 2])) rot <- r",
    "}",
    "# The factors in the order of the diagram (each with its own indicators' loadings largest), the loadings summing positive",
    sprintf("own <- list(%s)", paste(vapply(inv$own, q, ""), collapse = ", ")),
    "L0 <- abs(A %*% t(solve(rot$Th)))",
    "perms <- function(v) if (length(v) <= 1) list(v) else unlist(lapply(seq_along(v), function(i) lapply(perms(v[-i]), function(p) c(v[i], p))), recursive = FALSE)",
    "fit_order <- function(o) sum(vapply(seq_along(o), function(k) sum(L0[rownames(L0) %in% own[[k]], o[k]]), 0))",
    "best_order <- Reduce(function(a, b) if (fit_order(b) > fit_order(a)) b else a, perms(seq_len(ncol(A))))",
    "Tm <- rot$Th[, best_order, drop = FALSE]",
    "Tm <- Tm %*% diag(sign(colSums(A %*% t(solve(Tm)))), ncol(A))",
    "L_rot <- A %*% t(solve(Tm))",
    "allf <- unlist(blocks_f); Tb <- kronecker(diag(length(blocks_f)), Tm)",
    "P_rot <- t(Tb) %*% E$psi[allf, allf] %*% Tb; dimnames(P_rot) <- list(allf, allf)",
    "start_rot <- parTable(fit_unrotated)[, c(\"lhs\", \"op\", \"rhs\", \"est\")]",
    "set_start <- function(lhs, op, rhs, v) {",
    "  i <- which(start_rot$lhs == lhs & start_rot$op == op & start_rot$rhs == rhs)",
    "  if (!length(i)) i <- which(start_rot$lhs == rhs & start_rot$op == op & start_rot$rhs == lhs)",
    "  if (length(i)) start_rot$est[i] <<- v else start_rot <<- rbind(start_rot, data.frame(lhs = lhs, op = op, rhs = rhs, est = v))",
    "}",
    "for (b in seq_along(blocks_f)) for (k in seq_along(blocks_f[[b]])) for (i in seq_along(blocks_y[[b]])) set_start(blocks_f[[b]][k], \"=~\", blocks_y[[b]][i], L_rot[i, k])",
    "for (a in seq_along(allf)) for (b in seq_len(a)) set_start(allf[a], \"~~\", allf[b], P_rot[a, b])"
  )
}

#' `variance_starts`: start the variance of an error-free single-indicator construct at the variable's variance
#' (lavaan's fits, through ps_cb_build_fit). Off for the Bayesian card, where a start() would become the chains'
#' initial value: blavaan's draws for Mplus ex3.18 then failed (a non-positive-definite covariance matrix).
ps_cb_build <- function(req, variance_starts = FALSE) {
  cons <- req$model$constructs
  # Identification of the factors: a marker indicator (the default), or unit factor variances (the first
  # loading free; the caller then fits with std.lv = TRUE: Bayesian SEM, whose chains mix better that way).
  unit_id <- identical(req$model$identification, "unit")
  n <- ps_names(cons)
  k0 <- length(cons)
  comps <- lapply(cons, function(c) as.character(unlist(c$components)))
  is_cov <- vapply(cons, function(c) isTRUE(c$covariate), TRUE)
  # lavaan name of each construct: an observed covariate is its own indicator.
  lname <- unname(n$cv)
  lname[is_cov] <- unname(n$iv[vapply(n$inds[is_cov], `[`, "", 1)])
  names(lname) <- n$cname
  matrix_input <- !is.null(req$data$moments)
  mods <- req$model$moderations
  if (matrix_input && length(mods)) {
    stop("Latent interactions need raw data (product indicators); this dataset is a covariance matrix.")
  }
  if (matrix_input && req$estimator == "MLR") {
    stop("MLR needs raw data; with a covariance matrix use MLM or MLMV (with NACOV), ML, GLS or ULS.")
  }

  body <- "suppressPackageStartupMessages(library(lavaan))"
  inputs <- list()
  group_var <- NULL
  cluster_var <- NULL
  weight_var <- NULL
  complex_var <- NULL
  strata_var <- NULL
  mg <- req$model$multigroup
  ml <- req$model$multilevel
  matrix_groups <- matrix_input && !is.null(mg) && !is.null(req$data$moments$groups)
  if (matrix_input && !is.null(mg) && !matrix_groups) {
    stop("Multiple-group analysis needs raw data with a grouping column, or one covariance matrix per group.")
  }
  if (matrix_input) {
    mo <- req$data$moments
    if (!all(n$all_inds %in% req$data$names)) {
      stop("Indicator(s) not in the covariance matrix: ", paste(setdiff(n$all_inds, req$data$names), collapse = ", "))
    }
    pick <- function(S) {
      dimnames(S) <- list(req$data$names, req$data$names)
      S <- S[n$all_inds, n$all_inds, drop = FALSE]
      dimnames(S) <- list(unname(n$iv[n$all_inds]), unname(n$iv[n$all_inds]))
      S
    }
    # The variables' means, when the matrix carries them (a mean structure can then be estimated: lavaan's sample.mean).
    pick_m <- function(m) {
      m <- as.numeric(unlist(m))
      names(m) <- req$data$names
      m <- m[n$all_inds]
      names(m) <- unname(n$iv[n$all_inds])
      m
    }
    if (matrix_groups) {
      # A stacked model: one matrix per group (lavaan takes a named list, the names as group labels).
      if (!is.null(mo$nacov)) stop("A NACOV matrix is not available with several groups.")
      labels <- vapply(mo$groups, function(g) as.character(g$label), "")
      inputs$S <- setNames(lapply(mo$groups, function(g) pick(g$S)), labels)
      inputs$N <- vapply(mo$groups, function(g) as.numeric(g$n), 0)
      if (all(vapply(mo$groups, function(g) !is.null(g$means), TRUE))) {
        inputs$M <- setNames(lapply(mo$groups, function(g) pick_m(g$means)), labels)
      }
    } else {
      inputs$S <- pick(mo$S)
      inputs$N <- mo$n
      if (!is.null(mo$means)) inputs$M <- pick_m(mo$means)
      # Several groups' matrices, one model: S is the pooled within-group matrix (divisor N - G), fitted with N - G
      # degrees of freedom (Muthen 1994): G is the number of groups (the call below). N stays the number of cases.
      if (length(mo$groups) >= 2) {
        if (!identical(req$estimator, "ML")) {
          stop("A pooled within-group matrix is fitted by ML (N - G degrees of freedom); for other estimators fit a multiple-group model.")
        }
        if (identical(req$model$sampleCovRescale, FALSE)) {
          stop("A pooled within-group matrix is fitted with N - G degrees of freedom (Wishart likelihood), not as given with N.")
        }
        inputs$G <- length(mo$groups)
        # (the same text as the built-in engine's, src/data/moments.ts pooledNote)
        ps_note(sprintf(
          "Pooled within %d groups (N = %s): \u03c7\u00b2 and standard errors use N \u2212 G = %s degrees of freedom with the Wishart likelihood, as each group's mean used one (Muth\u00e9n 1994).",
          inputs$G, format(mo$n), format(mo$n - inputs$G)
        ))
      }
    }
    robust_nacov <- req$estimator %in% c("MLM", "MLMV", "WLS") && !is.null(mo$nacov)
    if (robust_nacov) {
      # NACOV arrives in the file's column-major vech order; keep the model's variables, in vech order.
      p0 <- length(req$data$names)
      pos <- function(i, j) {
        hi <- max(i, j)
        lo <- min(i, j)
        (lo - 1) * p0 - (lo - 1) * (lo - 2) / 2 + (hi - lo) + 1
      }
      idx <- match(n$all_inds, req$data$names)
      pk <- length(idx)
      pr <- do.call(rbind, lapply(seq_len(pk), function(j) cbind(j:pk, j)))
      at <- apply(pr, 1, function(r) pos(idx[r[1]], idx[r[2]]))
      inputs$NACOV <- unname(mo$nacov[at, at, drop = FALSE])
    }
  } else {
    inputs$data <- ps_frame(req, n)
    # Multiple groups: the grouping column travels with the data under a name no indicator has.
    if (!is.null(mg)) {
      at <- match(mg$column, req$data$names)
      if (is.na(at)) stop("The grouping column is not in the dataset.")
      cols <- req$data$cols
      gcol <- ps_col(cols, at)
      group_var <- ps_ident(c(unname(n$iv), mg$column))[length(n$iv) + 1]
      inputs$data[[group_var]] <- gcol
    }
    # Two-level models: the cluster column, likewise.
    if (!is.null(ml)) {
      at <- match(ml$column, req$data$names)
      if (is.na(at)) stop("The cluster column is not in the dataset.")
      cols <- req$data$cols
      ccol <- ps_col(cols, at)
      cluster_var <- ps_ident(c(unname(n$iv), ml$column))[length(n$iv) + 1]
      inputs$data[[cluster_var]] <- ccol
    }
    # Sampling clusters of a complex design (lavaan's cluster = in a single-level model): likewise.
    kcol <- req$model$cluster
    if (!is.null(kcol)) {
      if (!is.null(ml)) {
        stop("Sampling clusters (cluster-robust standard errors) and a two-level model are alternatives.")
      }
      at <- match(kcol, req$data$names)
      if (is.na(at)) stop("The cluster column is not in the dataset.")
      cols <- req$data$cols
      kv <- ps_col(cols, at)
      if (length(unique(kv[is.finite(kv)])) < 2) {
        stop("The cluster column needs at least two clusters.")
      }
      complex_var <- ps_ident(c(unname(n$iv), kcol))[length(n$iv) + 1]
      inputs$data[[complex_var]] <- kv
    }
    # Sampling (survey) weights: the column, likewise (lavaan's sampling.weights).
    wcol <- req$model$weights
    if (!is.null(wcol)) {
      at <- match(wcol, req$data$names)
      if (is.na(at)) stop("The sampling-weights column is not in the dataset.")
      cols <- req$data$cols
      wv <- ps_col(cols, at)
      if (any(!is.finite(wv) | wv < 0)) {
        stop("Sampling weights must be non-negative numbers without missing values.")
      }
      weight_var <- ps_ident(c(unname(n$iv), wcol))[length(n$iv) + 1]
      inputs$data[[weight_var]] <- wv
    }
    # Strata of a complex survey design: the column, likewise. With strata the model is fitted to design-based
    # moments (the survey package), with the sampling clusters and weights as parts of the design.
    scol <- req$model$strata
    if (!is.null(scol)) {
      if (!is.null(ml)) {
        stop("Strata of a survey design cannot be combined with a two-level model.")
      }
      at <- match(scol, req$data$names)
      if (is.na(at)) stop("The strata column is not in the dataset.")
      cols <- req$data$cols
      sv <- ps_col(cols, at)
      if (any(!is.finite(sv))) {
        stop("The strata column must not have missing values.")
      }
      if (length(unique(sv)) < 2) {
        stop("The strata column needs at least two strata.")
      }
      taken <- c(unname(n$iv), names(inputs$data))
      strata_var <- ps_ident(c(taken, scol))[length(taken) + 1]
      inputs$data[[strata_var]] <- sv
    }
    body <- c(body, ps_cb_missing_code(req$missing))
    # (one group left, by a filter, a small sample or casewise deletion: lavaan would fit one group and stop later
    # on per-group syntax or comparisons; checked in the script, so an exported script refuses alike)
    if (!is.null(group_var)) {
      body <- c(body, sprintf(
        "if (length(unique(na.omit(data$%s))) < 2) stop(\"The grouping column has one group: a multigroup model needs two or more.\")",
        group_var
      ))
    }
  }

  # The design-based fit (the survey package's moments; lavaan.survey's method): always with strata; without strata
  # when model$designBased asks for it for the sampling clusters and weights (Oberski 2014, sections 4.3 and 4.4).
  # Otherwise clusters and weights go to lavaan's own cluster = and sampling.weights (Mplus TYPE = COMPLEX's MLR).
  # With model$strataMethod = "sandwich" the strata go to Mplus's TYPE = COMPLEX sandwich instead (PS_STRATA_SANDWICH).
  if (!is.null(req$model$strataMethod) && !identical(req$model$strataMethod, "sandwich")) {
    stop("Invalid strata method in the request.")
  }
  strata_sandwich <- !is.null(strata_var) && identical(req$model$strataMethod, "sandwich")
  if (strata_sandwich && isTRUE(req$model$designBased)) {
    stop("Choose either the sandwich over the strata or the design-based fit.")
  }
  design_based <- (!is.null(strata_var) && !strata_sandwich) ||
    (isTRUE(req$model$designBased) && (!is.null(complex_var) || !is.null(weight_var)))

  lines <- character(0)
  # ESEM blocks: every factor of a block loads on all the block's indicators (lavaan efa()), rotated.
  esem <- req$model$esem
  # jsonlite turns equal-length blocks into a matrix (one row per block).
  if (is.matrix(esem$blocks)) {
    esem$blocks <- lapply(seq_len(nrow(esem$blocks)), function(i) esem$blocks[i, ])
  }
  in_block <- character(0)
  target <- NULL
  # Blocks with invariant loadings (Mplus ex. 5.26: f1-f2 BY y1-y6 (*t1 1); f3-f4 BY y7-y12 (*t2 1)): ps_esem_invariant writes
  # them out as factors whose loadings are labelled alike, rotated jointly by geomin's stationarity conditions.
  inv <- NULL
  if (isTRUE(esem$invariant)) {
    inv <- ps_esem_invariant(esem, n, lname)
    lines <- c(lines, inv$lines)
    in_block <- inv$in_block
    esem$blocks <- list()
    touches_block <- any(vapply(req$model$paths, function(p) any(c(p$from, p$to) %in% in_block), TRUE))
    if (touches_block || length(mods) || !is.null(req$model$multigroup) || !is.null(req$model$multilevel)) {
      stop("Invariant ESEM blocks are available for a measurement model in one group: no paths to or from their factors, no groups or clusters.")
    }
  }
  for (bi in seq_along(esem$blocks)) {
    fs <- unlist(esem$blocks[[bi]])
    if (length(fs) < 2 || any(!fs %in% n$cname)) stop("Invalid ESEM block in the request.")
    js <- match(fs, n$cname)
    inds <- unique(unname(n$iv[unlist(n$inds[js])]))
    lines <- c(
      lines,
      sprintf(
        "%s =~ %s",
        paste(sprintf("efa(\"b%d\")*%s", bi, lname[js]), collapse = " + "),
        paste(inds, collapse = " + ")
      )
    )
    in_block <- c(in_block, fs)
    if (identical(esem$rotation, "target")) {
      # Target: each factor's own indicators free (NA), the others towards 0.
      target <- matrix(0, length(inds), length(js), dimnames = list(inds, unname(lname[js])))
      for (k in seq_along(js)) target[unname(n$iv[n$inds[[js[k]]]]), k] <- NA
    }
  }
  if (length(esem$blocks)) {
    rot <- esem$rotation %||% "geomin"
    if (!rot %in% c("geomin", "oblimin", "quartimin", "varimax", "target", "bigeomin", "biquartimin")) {
      stop("Invalid rotation in the request.")
    }
    # Bifactor rotations (Jennrich & Bentler 2011, 2012; Mplus BI-GEOMIN, BI-QUARTIMIN): a general factor,
    # the block's first, and specific factors; oblique by default (the specific factors correlate, the
    # general factor with none of them), or orthogonal (Mplus's BI-GEOMIN(ORTHOGONAL)).
    bifactor <- rot %in% c("bigeomin", "biquartimin")
    if (bifactor && any(lengths(lapply(esem$blocks, unlist)) < 3)) {
      stop("A bifactor rotation needs a general and at least two specific factors in each ESEM block.")
    }
    orth <- isTRUE(esem$orthogonal)
    if (orth && rot %in% c("varimax", "target")) {
      stop("Invalid orthogonal option for this rotation in the request.")
    }
    # geomin's epsilon (lavaan 0.001; Mplus 0.0001 for two factors, 0.001 for three, 0.01 for four or more)
    eps <- esem$epsilon
    if (!is.null(eps) && !(is.numeric(eps) && length(eps) == 1 && eps > 0 && eps <= 1)) {
      stop("Invalid geomin epsilon in the request.")
    }
    if (!is.null(target)) inputs$TARGET <- target
  }
  rel_inds <- character(0)
  free_err_inds <- character(0)
  composites <- character(0)
  # Composites of common factors (emergent variables made of latent variables): their lavaan names
  composite_hocs <- character(0)
  # Ordinal indicators (lavaan names), the parameterisation, and the constructs whose variance is given (parameters).
  ord_iv <- unname(n$iv[intersect(unlist(req$model$ordered), n$all_inds)])
  if (!is.null(req$model$parameterization) && !identical(req$model$parameterization, "theta")) {
    stop("Invalid parameterization in the request.")
  }
  theta <- identical(req$model$parameterization, "theta")
  var_set <- unlist(lapply(req$model$parameters, function(t) {
    if (identical(t$kind, "variance") && !isTRUE(t$indicator)) t$target
  }))
  # Indicators whose (error) variance the parameters hold or label (lavaan names; checked below with the rest)
  ind_var_set <- unlist(lapply(req$model$parameters, function(t) {
    if (identical(t$kind, "variance") && isTRUE(t$indicator) && t$target %in% n$all_inds) {
      unname(n$iv[[t$target]])
    }
  }))
  # Values per group (lavaan c(...)): a number holds the parameter, a name labels it, null (NA) leaves it free.
  n_groups <- if (matrix_groups) {
    length(inputs$S)
  } else if (!is.null(group_var)) {
    length(unique(inputs$data[[group_var]][is.finite(inputs$data[[group_var]])]))
  } else {
    1
  }
  # The app gives values per group in the order of the group codes (for a text column, of its categories: heldValue.ts
  # groupOrder); lavaan numbers the groups in the order they first appear in the data. lavaan_order[k]: the app's
  # position of lavaan's group k, so sorting the rows never changes which group gets which value. Values still in
  # lavaan's order (valueOrder "appearance": lavaan syntax, older projects, not yet converted) are written as given.
  lavaan_order <- if (!matrix_groups && !is.null(group_var) && !identical(mg$valueOrder, "appearance")) {
    g <- inputs$data[[group_var]]
    g <- g[is.finite(g)]
    match(unique(g), sort(unique(g)))
  } else {
    seq_len(n_groups)
  }
  ps_mod <- function(t) {
    if (!is.null(t$byGroup)) {
      vals <- t$byGroup
      if (n_groups < 2 && (!is.null(group_var) || matrix_groups)) {
        stop("The grouping column has one group: a multigroup model needs two or more.")
      }
      if (n_groups < 2 || length(vals) != n_groups) stop("Values per group need one value per group.")
      vals <- vals[lavaan_order]
      group_value <- function(x) {
        if (is.null(x) || (length(x) == 1 && is.na(x))) {
          "NA"
        } else if (is.character(x)) {
          ps_label(x)
        } else {
          ps_num(x)
        }
      }
      return(sprintf("c(%s)*", paste(vapply(vals, group_value, ""), collapse = ", ")))
    }
    # (one label for every group, written once per group: lavaan's way to say "equal across the groups")
    if (!is.null(t$fixed)) {
      paste0(ps_num(t$fixed), "*")
    } else if (!is.null(t$label)) {
      ps_group_label(t$label)
    } else {
      ""
    }
  }
  # Parameters given a value per group (lavaan c(...)): their lavaan names, freed from the group equalities of the
  # invariance level (group.partial), so that the values given per group hold, as Mplus's group-specific MODEL
  # commands override its defaults. Without it lavaan would hold, say, c(0, NA)*y equal across the groups too:
  # fixed at 0 in every group (Byrne 2012, ch. 7: a cross-loading in one group only). A covariance under both
  # orders, as lavaan may store either.
  by_group_partial <- character(0)
  by_group_free <- function(lhs, op, rhs) {
    names <- paste0(lhs, op, rhs)
    if (identical(op, "~~") && !identical(lhs, rhs)) names <- c(names, paste0(rhs, op, lhs))
    by_group_partial <<- c(by_group_partial, names)
  }
  # (not in a two-level model with groups: it is written once per "group:" block, where a label is a plain label)
  ps_group_label <- function(l) {
    if (n_groups > 1 && is.null(req$model$multilevel)) {
      sprintf("c(%s)*", paste(rep(ps_label(l), n_groups), collapse = ", "))
    } else {
      paste0(ps_label(l), "*")
    }
  }
  # Indicators that load on several factors outside ESEM blocks (Mplus ex. 5.18, 5.19: twin A, C and E factors). A factor
  # of one such indicator is a factor of its own, not the variable: its residual variance is the model's to set.
  is_reflective <- vapply(seq_len(k0), function(j) !length(comps[[j]]) && !identical(cons[[j]]$type, "composite"), TRUE)
  fac_j <- which(!is_cov & !(n$cname %in% in_block) & is_reflective)
  fac_iv <- unlist(lapply(fac_j, function(j) unname(n$iv[n$inds[[j]]])))
  shared_iv <- unique(fac_iv[duplicated(fac_iv)])
  # An ordinal mediator whose predictors include another outcome, in the delta parameterisation (Mplus: u2 ON u1 x1;
  # u3 ON u2, the u's categorical): its construct is the whole latent response, whose variance given the covariates
  # is 1, so the disturbance would be 1 minus the variance of what the other outcomes explain, a non-linear
  # function of the model. lavaan imposes exactly that for an ordinal variable regressed in the syntax, so the
  # variable stands for itself there (the construct's lavaan name is the variable's, as an observed covariate's).
  ord_self <- vapply(seq_len(k0), function(j) {
    # Only a single-indicator factor, outside ESEM blocks and composites, in the delta parameterisation
    single_indicator <- length(n$inds[[j]]) == 1 && !length(comps[[j]]) && !identical(cons[[j]]$type, "composite")
    if (is_cov[j] || theta || length(mods) || !single_indicator || n$cname[j] %in% in_block) {
      return(FALSE)
    }
    v <- unname(n$iv[[n$inds[[j]][1]]])
    # ... whose indicator is ordinal and its own, with nothing given about its error or the construct's variance
    error_given <- !is.null(cons[[j]]$reliability) || isTRUE(cons[[j]]$freeError) || v %in% ind_var_set
    if (!(v %in% ord_iv) || v %in% shared_iv || error_given || n$cname[j] %in% var_set) {
      return(FALSE)
    }
    from <- vapply(req$model$paths, function(p) if (identical(p$to, n$cname[j])) p$from else NA_character_, "")
    from <- from[!is.na(from)]
    # ... and a mediator: predicted by at least one construct that is not a covariate, and predicting others
    is_predictor <- n$cname[j] %in% vapply(req$model$paths, function(p) p$from, "")
    length(from) > 0 && is_predictor && any(!is_cov[match(from, n$cname)] %in% TRUE)
  }, TRUE)
  lname[ord_self] <- unname(n$iv[vapply(n$inds[ord_self], `[`, "", 1)])
  for (j in seq_len(k0)) {
    if (is_cov[j] || ord_self[j] || n$cname[j] %in% in_block) next
    # The first loading of each factor is fixed to 1 (marker / scaling indicator); written explicitly.
    if (length(comps[[j]]) && identical(cons[[j]]$type, "composite")) {
      # A composite of common factors (an emergent variable made of latent variables: Henseler 2021, ch. 10, type
      # II; Yu, Schuberth & Henseler 2023). lavaan's <~ takes observed variables only, so the one-step approach,
      # which Yu et al. show gives the same estimates and fit as the Henseler-Ogasawara specifications: a latent
      # variable without indicators, regressed on its components with the first weight fixed at 1 (its scale) and
      # no disturbance, so that it is exactly their weighted sum.
      if (length(comps[[j]]) < 2) stop("A composite of constructs needs at least two components.")
      if (length(n$inds[[j]]) || length(cons[[j]]$directItems)) {
        stop("A composite of constructs is made of its components only: it cannot have indicators of its own.")
      }
      if (length(cons[[j]]$componentLoadings)) stop("Composite weights cannot be fixed or labelled.")
      if (any(vapply(req$model$paths, function(q) identical(as.character(q$to), n$cname[j]), TRUE))) {
        stop("A composite of constructs is the weighted sum of its components: it cannot have incoming paths.")
      }
      lines <- c(
        lines,
        paste(lname[[j]], "=~ 0   # a composite of constructs: no indicators of its own"),
        paste(lname[[j]], "~", ps_marked(unname(lname[comps[[j]]]))),
        paste0(lname[[j]], " ~~ 0*", lname[[j]], "   # no disturbance: exactly the weighted sum of its components")
      )
      composite_hocs <- c(composite_hocs, lname[[j]])
      next
    }
    if (length(comps[[j]])) {
      ho_variance <- identical(cons[[j]]$scaling, "variance")
      if (!is.null(cons[[j]]$scaling) && !ho_variance) stop("Invalid factor scaling in the request.")
      # Component loadings held at values (a latent curve: 1, 1, 1 and 0, 1, 2), keyed by the components' lavaan names.
      cl <- cons[[j]]$componentLoadings %||% list()
      fixed_c <- setNames(cl, unname(lname[names(cl)]))
      # Items of its components that load on it directly besides their own factor (G =~ F1 + F2 + y7), estimated.
      direct <- as.character(unlist(cons[[j]]$directItems))
      own_items <- unlist(lapply(match(comps[[j]], n$cname), function(k) n$inds[[k]]))
      if (!all(direct %in% own_items)) {
        stop("An item loading directly on a higher-order factor must be an indicator of one of its components.")
      }
      lines <- c(
        lines,
        paste(
          lname[[j]],
          "=~",
          paste(c(
            ps_marked(lname[comps[[j]]], fixed_c, free_first = isTRUE(cons[[j]]$markerFree) || unit_id || ho_variance),
            unname(n$iv[direct])
          ), collapse = " + ")
        )
      )
      if (ho_variance && !unit_id && !(n$cname[j] %in% var_set)) {
        lines <- c(
          lines,
          paste0(lname[[j]], " ~~ 1*", lname[[j]], "   # scale: the variance fixed at 1, every component loading estimated")
        )
      }
    } else {
      v <- unname(n$iv[n$inds[[j]]])
      fl <- cons[[j]]$fixedLoadings %||% list()
      fixed <- setNames(fl, unname(n$iv[names(fl)]))
      ll <- cons[[j]]$loadingLabels %||% list()
      # Loadings with a value per group (lavaan c(...)*y): not on the marker, whose 1 sets the scale in every group.
      lg <- cons[[j]]$loadingsByGroup %||% list()
      if (length(lg)) {
        if (!all(names(lg) %in% n$inds[[j]])) stop("Unknown indicator in loadings per group.")
        marker_fixed <- !identical(cons[[j]]$scaling, "variance") && !isTRUE(cons[[j]]$markerFree)
        if (marker_fixed && n$inds[[j]][1] %in% names(lg)) {
          stop("The marker loading's 1 sets the factor's scale in every group: give values per group to other loadings.")
        }
        if (any(names(lg) %in% c(names(cons[[j]]$fixedLoadings), names(ll)))) {
          stop("A loading has both a value per group and a fixed value or label.")
        }
      }
      # With the scale from the variance there is no marker; a label on the marker names its 1 (ps_marked).
      by_variance <- identical(cons[[j]]$scaling, "variance")
      if (!is.null(cons[[j]]$scaling) && !by_variance) {
        stop("Invalid factor scaling in the request.")
      }
      labels <- setNames(ll, unname(n$iv[names(ll)]))
      group_values <- setNames(lg, unname(n$iv[names(lg)]))
      for (iv in names(group_values)) by_group_free(lname[[j]], "=~", iv)
      if (identical(cons[[j]]$type, "composite")) {
        # A composite (emergent variable): an exact weighted sum of its indicators, which covary freely
        # (lavaan >= 0.6-20 composites; the first weight fixed to 1, the composite has no disturbance).
        if (length(v) < 2) stop("A composite needs at least two indicators.")
        if (length(fl) || length(ll) || length(lg)) stop("Composite weights cannot be fixed or labelled.")
        lines <- c(lines, paste(lname[[j]], "<~", ps_marked(v)))
        composites <- c(composites, n$cname[j])
        next
      }
      # (a label written once per group: lavaan's way to hold a loading equal across groups, without its warning)
      lines <- c(
        lines,
        paste(
          lname[[j]],
          "=~",
          ps_marked(
            v,
            fixed,
            labels,
            free_first = unit_id || by_variance || isTRUE(cons[[j]]$markerFree),
            label_mod = ps_group_label,
            group_values = group_values,
            group_mod = function(vals) ps_mod(list(byGroup = vals))
          )
        )
      )
      # The factor's scale from its variance (Mplus f BY y1* …; f@1): every loading estimated, the variance 1.
      if (by_variance && !unit_id && !(n$cname[j] %in% var_set)) {
        lines <- c(
          lines,
          paste0(lname[[j]], " ~~ 1*", lname[[j]], "   # scale: the variance fixed at 1, every loading estimated")
        )
      }
      # Known reliability (Bollen 1989; Hayduk 1987): error variance fixed at (1 - reliability) x the indicator's variance.
      # With several groups, each group's own variance (Hayduk 1987, ch. 9: the stacked model fixes each group's error variance).
      fix_theta <- function(vi, rel, what) {
        rel <- ps_number(rel, "reliability")
        if (rel <= 0 || rel > 1) stop("A reliability must be above 0 and at most 1.")
        s2 <- if (matrix_groups) {
          vapply(inputs$S, function(M) M[vi, vi], 0)
        } else if (matrix_input) {
          inputs$S[vi, vi]
        } else if (!is.null(group_var)) {
          vapply(split(inputs$data[[vi]], inputs$data[[group_var]]), stats::var, 0, na.rm = TRUE)
        } else {
          stats::var(inputs$data[[vi]], na.rm = TRUE)
        }
        if (!all(is.finite(s2))) stop("The variance of ", vi, " cannot be computed.")
        rel_inds <<- c(rel_inds, vi)
        theta <- if (length(s2) > 1) {
          sprintf("c(%s)", paste(vapply((1 - rel) * s2, ps_num, ""), collapse = ", "))
        } else {
          ps_num((1 - rel) * s2)
        }
        sprintf(
          "%s ~~ %s*%s   # %s, reliability %s: (1 - %s) x variance %s",
          vi,
          theta,
          vi,
          what,
          format(rel),
          format(rel),
          paste(format(signif(s2, 6)), collapse = " / ")
        )
      }
      if (length(v) == 1 && !(v %in% shared_iv)) {
        rel <- cons[[j]]$reliability
        if (v %in% ind_var_set) {
          # The error variance is held or labelled in the parameters (lavaan syntax x ~~ vare*x, as in a
          # quasi-simplex with equal error variances): it is written there, not fixed at 0 here.
          if (!is.null(rel) || isTRUE(cons[[j]]$freeError)) {
            stop(sprintf(
              "%s: its error variance is given twice, as a held or labelled parameter and as a reliability or estimated error.",
              n$cname[j]
            ))
          }
        } else if (isTRUE(cons[[j]]$freeError)) {
          free_err_inds <- c(free_err_inds, v)
          lines <- c(
            lines,
            paste0(v, " ~~ NA*", v, "   # single indicator: error variance estimated (identified by the model)")
          )
        } else if (is.null(rel) && v %in% ord_iv) {
          is_outcome <- n$cname[j] %in% vapply(req$model$paths, function(p) p$to, "")
          is_predictor <- n$cname[j] %in% vapply(req$model$paths, function(p) p$from, "")
          variance_given <- n$cname[j] %in% var_set
          # (theta, or delta with covariates as the only predictors: see the third case)
          only_covariates_predict <- all(vapply(
            req$model$paths,
            function(p) !identical(p$to, n$cname[j]) || isTRUE(is_cov[match(p$from, n$cname)]),
            TRUE
          ))
          if (!is_outcome && !theta && !variance_given) {
            # An ordinal variable on its own: the construct is its latent response, whose variance is 1 (delta
            # parameterisation; lavaan has no residual variance to fix for it). Explained, or with theta: lavaan's own.
            lines <- c(
              lines,
              paste0(lname[[j]], " ~~ 1*", lname[[j]], "   # an ordinal variable: its latent response has variance 1")
            )
          } else if (is_outcome && !is_predictor && !length(req$model$moderations) && !variance_given) {
            # An ordinal outcome that predicts nothing (a probit regression, Mplus's u ON x): the construct is the systematic
            # part of the latent response, its disturbance fixed at 0 (the response's residual variance is set by the
            # parameterisation, 1 given the predictors); left free it is not identified (one parameter too many).
            lines <- c(
              lines,
              paste0(
                lname[[j]],
                " ~~ 0*",
                lname[[j]],
                "   # an ordinal outcome: the systematic part of its latent response (probit regression)"
              )
            )
          } else if (is_outcome && !length(req$model$moderations) && !variance_given && (theta || only_covariates_predict)) {
            # An ordinal outcome that predicts others (Mplus ex. 3.12: u3 ON u1 u2 x2): the construct is the whole latent
            # response, which the others regress on, so the indicator has no residual of its own and the construct's
            # disturbance is the response's residual variance given its predictors, 1 (theta; delta with covariates
            # as the only predictors, whose conditional variance the delta parameterisation sets to 1).
            lines <- c(
              lines,
              if (theta) paste0(v, " ~~ 0*", v, "   # an ordinal outcome that predicts others: the construct is its whole latent response"),
              paste0(
                lname[[j]],
                " ~~ 1*",
                lname[[j]],
                "   # an ordinal outcome that predicts others: the residual variance of its latent response, 1 given its predictors"
              )
            )
          }
        } else if (is.null(rel)) {
          lines <- c(lines, paste0(v, " ~~ 0*", v, "   # single indicator: no measurement error"))
          # The construct is the variable itself, so its (residual) variance starts at the variable's variance:
          # lavaan's default start for a latent variance, 0.05, can stop at an improper local solution when the
          # variable is on a large scale (an endogenous single indicator, e.g. test scores in the hundreds).
          start_free <- variance_starts && !unit_id && !by_variance &&
            !(n$cname[j] %in% var_set) && !is_cov[j]
          if (start_free && n_groups == 1 && !matrix_groups && is.null(ml)) {
            s2 <- if (matrix_input) inputs$S[v, v] else stats::var(inputs$data[[v]], na.rm = TRUE)
            if (is.finite(s2) && s2 > 0) {
              lines <- c(
                lines,
                paste0(
                  lname[[j]], " ~~ start(", ps_num(s2), ")*", lname[[j]],
                  "   # starting value: the variance of the variable"
                )
              )
            }
          }
        } else {
          lines <- c(lines, fix_theta(v, rel, "single indicator"))
        }
      } else {
        rels <- cons[[j]]$reliabilities %||% list()
        for (ind in names(rels)) {
          if (ind %in% n$inds[[j]]) {
            lines <- c(lines, fix_theta(unname(n$iv[[ind]]), rels[[ind]], "known reliability"))
          }
        }
      }
    }
  }
  # A composite of common factors is allowed (above); composites as components, of a composite or a factor, are not.
  composite_names <- n$cname[vapply(cons, function(c) identical(c$type, "composite"), TRUE)]
  if (any(unlist(comps) %in% composite_names)) {
    stop("Composites cannot be components of higher-order constructs in CB-SEM.")
  }
  if (any(vapply(cons, function(c) identical(c$type, "composite"), TRUE) & n$cname %in% in_block)) {
    stop("Composites cannot be in an ESEM block.")
  }
  if (length(composites) || length(composite_hocs)) {
    if (!is.null(mg) || !is.null(ml)) {
      stop("Composites are not available in multiple-group or two-level models.")
    }
    if (length(mods)) stop("Composites are not available with latent interactions.")
    if (identical(req$missing, "mi") || identical(req$estimator, "RML")) {
      stop("Composites are not available with multiple imputation or robust ML (rsem).")
    }
    if (any(unlist(req$model$ordered) %in% unlist(n$inds[match(composites, n$cname)]))) {
      stop("Composite indicators cannot be ordinal.")
    }
  }
  paths <- req$model$paths
  int_names <- character(0)
  int_l <- character(0)
  prod <- list()
  # Latent interactions: product indicators (lavaan), or LMS / QML (modsem), which model X:Z directly.
  method <- req$interaction %||% "product"
  use_modsem <- length(mods) > 0 && method %in% c("lms", "qml")
  if (use_modsem && (matrix_input || !is.null(mg) || length(esem$blocks))) {
    stop("LMS and QML need raw data and a single-group model without ESEM blocks.")
  }
  if (use_modsem && !is.null(complex_var)) {
    stop("Cluster-robust standard errors are not available with LMS / QML; use product indicators.")
  }
  if (length(mods) && !use_modsem) {
    body <- c(body, "# Latent interactions: matched-pair products of mean-centred indicators (Marsh, Wen & Hau 2004)")
  }
  for (q in seq_along(mods)) {
    m <- mods[[q]]
    # (the same pair moderating paths to several outcomes: one interaction factor with a path to each; its product
    #  indicators built twice made the indicator covariance matrix singular)
    nm <- ps_int_name(m$from, m$moderator)
    if (nm %in% int_names) {
      paths <- c(paths, list(list(from = nm, to = m$to)))
      next
    }
    if (use_modsem) {
      lname[[nm]] <- paste0(lname[[m$from]], ":", lname[[m$moderator]])
      paths <- c(paths, list(list(from = nm, to = m$to)))
      int_names <- c(int_names, nm)
      int_l <- c(int_l, lname[[nm]])
      next
    }
    xi <- unname(n$iv[n$inds[[match(m$from, n$cname)]]])
    mi <- unname(n$iv[n$inds[[match(m$moderator, n$cname)]]])
    pn <- character(0)
    for (i in seq_len(min(length(xi), length(mi)))) {
      v <- paste0(xi[i], "_x_", mi[i])
      body <- c(
        body,
        sprintf("data$%s <- (data$%s - mean(data$%s)) * (data$%s - mean(data$%s))", v, xi[i], xi[i], mi[i], mi[i])
      )
      pn <- c(pn, v)
      prod[[v]] <- paste0(n$inds[[match(m$from, n$cname)]][i], "×", n$inds[[match(m$moderator, n$cname)]][i])
    }
    il <- paste0(lname[[m$from]], "_x_", lname[[m$moderator]])
    lines <- c(lines, paste(il, "=~", ps_marked(pn)))
    paths <- c(paths, list(list(from = nm, to = m$to)))
    lname[[nm]] <- il
    int_names <- c(int_names, nm)
    int_l <- c(int_l, il)
  }
  to <- unique(vapply(paths, `[[`, "", "to"))
  # A coefficient's prefix: "value*" when fixed (lavaan holds it at that value), "label*" when labelled, else nothing.
  coef_prefix <- function(p, label_mod = function(l) paste0(ps_label(l), "*")) {
    if (!is.null(p$fixed)) {
      paste0(ps_num(p$fixed), "*")
    } else if (!is.null(p$label)) {
      label_mod(p$label)
    } else {
      ""
    }
  }
  for (t in to) {
    ps <- Filter(function(p) p$to == t, paths)
    rhs <- vapply(ps, function(p) paste0(coef_prefix(p), lname[[p$from]]), "")
    lines <- c(lines, paste(lname[[t]], "~", paste(rhs, collapse = " + ")))
  }
  # Direct effects on indicators (Mplus y1 ON x1), beside their loadings.
  for (ip in req$model$indicatorPaths) {
    if (!(ip$to %in% n$all_inds) || !(ip$from %in% n$cname)) {
      stop("Unknown construct or indicator in a direct effect.")
    }
    predictor <- paste0(coef_prefix(ip, label_mod = ps_group_label), lname[[ip$from]])
    lines <- c(lines, paste(n$iv[[ip$to]], "~", predictor))
  }
  seen <- character(0)
  for (cv in req$model$covariances) {
    a <- if (cv$kind == "construct") lname[[cv$a]] else n$iv[[cv$a]]
    b <- if (cv$kind == "construct") lname[[cv$b]] else n$iv[[cv$b]]
    key <- paste(sort(c(a, b)), collapse = "~~")
    if (key %in% seen) next # lavaan rejects a covariance listed twice (in either order)
    seen <- c(seen, key)
    # A fixed zero makes two exogenous factors uncorrelated (lavaan frees them by default).
    rhs <- if (isTRUE(cv$zero)) {
      paste0("0*", b)
    } else if (!is.null(cv$byGroup)) {
      by_group_free(a, "~~", b)
      paste0(ps_mod(cv), b)
    } else if (!is.null(cv$fixed)) {
      paste0(ps_num(cv$fixed), "*", b)
    } else if (!is.null(cv$label)) {
      paste0(ps_label(cv$label), "*", b)
    } else {
      b
    }
    lines <- c(lines, paste(a, "~~", rhs))
  }
  # Variances, intercepts of indicators, thresholds and scale factors held at values or labelled (Mplus f1@1;
  # y1-y3 (ve1-ve3); [y1a y1b y1c] (1); [u1$1] (t); {u1@1}), per group when given so; `free`: written out (NA*),
  # which frees what lavaan fixes by default (an ordinal indicator's scale factor, or its residual variance with theta).
  for (t in req$model$parameters) {
    valid_kind <- is.character(t$kind) && length(t$kind) == 1 && t$kind %in% c("variance", "intercept", "threshold", "scale")
    if (!valid_kind) {
      stop("Invalid parameter in the request.")
    }
    tgt <- if (isTRUE(t$indicator)) {
      if (!t$target %in% n$all_inds) stop("Unknown indicator in a parameter.")
      unname(n$iv[[t$target]])
    } else {
      if (!identical(t$kind, "variance") || !t$target %in% n$cname) {
        stop("Unknown construct in a parameter.")
      }
      lname[[t$target]]
    }
    mod <- ps_mod(t)
    if (!is.null(t$byGroup)) {
      switch(t$kind,
        variance = by_group_free(tgt, "~~", tgt),
        intercept = by_group_free(tgt, "~", "1"),
        threshold = by_group_free(tgt, "|", paste0("t", t$threshold %||% 1)),
        scale = by_group_free(tgt, "~*~", tgt)
      )
    }
    if (!nzchar(mod) && isTRUE(t$free)) mod <- "NA*"
    if (!nzchar(mod)) next
    if (identical(t$kind, "scale") && (!tgt %in% ord_iv || theta)) {
      stop("A scale factor belongs to an ordinal indicator in the delta parameterisation.")
    }
    lines <- c(lines, switch(t$kind,
      variance = paste0(tgt, " ~~ ", mod, tgt),
      scale = paste0(tgt, " ~*~ ", mod, tgt),
      intercept = paste0(tgt, " ~ ", mod, "1"),
      threshold = {
        k <- t$threshold %||% 1
        if (!(is.numeric(k) && length(k) == 1 && k >= 1 && k == round(k))) {
          stop("Invalid threshold number in the request.")
        }
        if (!tgt %in% ord_iv) stop("A threshold belongs to an ordinal indicator.")
        paste0(tgt, " | ", mod, "t", k)
      }
    ))
  }
  # The mean structure (the constant on the canvas): every indicator intercept is free (lavaan's default
  # under meanstructure = TRUE). A drawn arrow is a latent mean, identified by fixing the marker
  # indicator's intercept at 0 (the latent mean is then in the marker's units), or an observed
  # variable's intercept; fixed at a value or labelled when asked.
  means_on <- isTRUE(req$model$meanStructure)
  if (means_on) {
    if (matrix_input && is.null(inputs$M)) {
      stop("Means and intercepts need the variables' means: this covariance matrix carries none.")
    }
    if (!is.null(ml)) stop("Means and intercepts are not available in a two-level model here.")
    n_groups <- if (matrix_groups) {
      length(inputs$S)
    } else if (!is.null(group_var)) {
      length(unique(inputs$data[[group_var]][is.finite(inputs$data[[group_var]])]))
    } else {
      1
    }
    for (mt in req$model$means) {
      j <- match(mt$construct, n$cname)
      if (is.na(j)) stop("Unknown construct in a mean term.")
      lv <- lname[[mt$construct]]
      # (values per group: c(NA, 0)*1 holds the mean in a reference group, which identifies it; no marker rule then)
      term <- if (!is.null(mt$byGroup)) {
        by_group_free(lv, "~", "1")
        paste0(ps_mod(mt), "1")
      } else if (!is.null(mt$fixed)) {
        paste0(ps_num(mt$fixed), "*1")
      } else if (!is.null(mt$label)) {
        paste0(ps_group_label(mt$label), "1")
      } else {
        "1"
      }
      lines <- c(lines, paste(lv, "~", term))
      # (a higher-order factor's mean is identified by its components' fixed intercepts: no marker rule here)
      has_marker <- !is_cov[j] && !ord_self[j] && length(n$inds[[j]]) && !length(comps[[j]])
      if (is.null(mt$fixed) && is.null(mt$byGroup) && has_marker) {
        # The marker's intercept: 0 identifies the latent mean in the marker's units; a known measurement bias instead
        # (Hayduk 1987, ch. 9: the indicator reads the concept plus this much), one value per group when given so.
        bias <- unlist(mt$bias)
        if (is.null(bias)) {
          at <- "0"
        } else {
          bias <- vapply(bias, ps_number, 0, "bias")
          if (length(bias) > 1 && length(bias) != n_groups) {
            stop("A marker intercept per group needs one value per group.")
          }
          at <- if (length(bias) > 1) {
            sprintf("c(%s)", paste(vapply(bias[lavaan_order], ps_num, ""), collapse = ", "))
          } else {
            ps_num(bias)
          }
        }
        # (two factors with the same marker, e.g. a growth model's intercept and slope: its intercept is fixed once)
        marker <- n$iv[[n$inds[[j]][1]]]
        if (!any(startsWith(lines, paste0(marker, " ~ ", at, "*1")))) {
          fixed_at <- if (is.null(bias)) " at 0: identifies" else " at a known bias: identifies"
          lines <- c(lines, paste0(marker, " ~ ", at, "*1   # marker intercept fixed", fixed_at, " the latent mean of ", lv))
        }
      }
    }
  }
  # An observed variable drawn as an error-free single indicator stands for itself: its intercept belongs to
  # the construct (the indicator's fixed at 0), so the construct equals the variable and the intercept of an
  # equation that it predicts is that of the observed regression (as lavaan and Mplus give for observed
  # variables). Equivalent fit. (One group only: with groups, equal intercepts across groups are the indicators'.)
  obs_single <- character(0)
  if (means_on && is.null(group_var) && !matrix_groups) {
    drawn <- vapply(req$model$means, function(mt) mt$construct, "")
    for (j in seq_len(k0)) {
      if (is_cov[j] || length(n$inds[[j]]) != 1 || length(comps[[j]]) || n$cname[j] %in% drawn) next
      ov <- unname(n$iv[[n$inds[[j]][1]]])
      if (ov %in% shared_iv) next
      # (an ordinal variable's location is its thresholds: no intercept of its own)
      if (ov %in% rel_inds || ov %in% free_err_inds || ov %in% ord_iv) next
      lines <- c(
        lines,
        paste0(lname[[j]], " ~ 1"),
        paste0(ov, " ~ 0*1   # the intercept of ", lname[[j]], " (an observed variable)")
      )
      obs_single[unname(lname[[j]])] <- ov
    }
  }
  # Defined parameters (functions of labelled parameters, with delta-method standard errors).
  defs <- vapply(req$model$defined, function(d) paste(ps_label(d$name), ":=", ps_expr(d$expr)), "")
  # Inequality constraints on labelled parameters (each side checked as an expression).
  # Equality constraints on labelled and defined parameters (lavaan ==; Mplus MODEL CONSTRAINT: rel5 = rel2).
  defs <- c(defs, vapply(unlist(req$model$equalities), function(h) {
    parts <- strsplit(h, "==", fixed = TRUE)[[1]]
    if (length(parts) != 2) stop("Invalid equality constraint in the request.")
    paste(ps_expr(trimws(parts[1])), "==", ps_expr(trimws(parts[2])))
  }, ""))
  defs <- c(defs, vapply(unlist(req$model$inequalities), function(h) {
    op <- regmatches(h, regexpr("[<>]", h))
    parts <- strsplit(h, "[<>]")[[1]]
    if (length(op) != 1 || length(parts) != 2 || grepl("=", h, fixed = TRUE)) {
      stop("Invalid inequality in the request.")
    }
    paste(ps_expr(trimws(parts[1])), op, ps_expr(trimws(parts[2])))
  }, ""))
  # New parameters (Mplus MODEL CONSTRAINT: NEW), used only in constraints, e.g. gamma in L1 == gamma*exp(gamma*1).
  # lavaan has no free parameter outside the model, so each is the loading of a factor with variance 0 whose
  # covariances (and mean) are 0: it changes no implied moment, and only the constraints determine it.
  new_lines <- ps_new_parameter_lines(
    req$model$newParameters, lines,
    carrier = unname(n$iv[n$all_inds[1]]),
    two_level = !is.null(cluster_var),
    fix_mean = means_on || ((!is.null(group_var) || matrix_groups) && !identical(mg$meanStructure, FALSE))
  )
  lines <- c(lines, new_lines)
  # (In a two-level model they follow the level blocks: defined once, not per level.)
  if (is.null(cluster_var)) lines <- c(lines, defs)
  between_cov <- character(0)
  between_lv <- character(0)
  # Two-level: the model within clusters; between clusters the same structure (factors named *_b),
  # a saturated model (all variances and covariances of the observed variables free), or the factors
  # (same indicators, *_b) regressed on cluster-level covariates (lavaan's tutorial: fb =~ y1 + y2 + y3; fb ~ w1 + w2).
  if (!is.null(cluster_var)) {
    if (!(ml$between %||% "saturated") %in% c("same", "saturated", "factors", "model")) {
      stop("Invalid between-level model in the request.")
    }
    if (identical(ml$between, "model")) {
      # The between level as written (two-level syntax, lavaan's level: 2 block; Mplus %BETWEEN%): its variables are
      # the diagram's observed variables, other data columns (cluster-level ones join the data under their own names)
      # and the between-level factors defined there (=~), under names no other variable has.
      sts <- ml$betweenModel
      if (!length(sts)) stop("The between-level model has no statements.")
      ok_name <- function(x) is.character(x) && length(x) == 1 && grepl("^[A-Za-z_.][A-Za-z0-9_.]*$", x)
      fac_b <- unique(unlist(lapply(sts, function(st) if (identical(st$op, "=~")) st$lhs)))
      bmap <- character(0)
      bname <- function(x) {
        if (!ok_name(x)) stop("Invalid name in the between-level model.")
        if (x %in% names(bmap)) {
          return(unname(bmap[[x]]))
        }
        taken <- c(unname(n$iv), names(inputs$data), unname(lname), unname(bmap))
        fresh <- function() ps_ident(c(taken, x))[length(taken) + 1]
        id <- if (x %in% fac_b) {
          id <- fresh()
          between_lv <<- c(between_lv, id)
          between_cov[id] <<- x
          id
        } else if (x %in% names(n$iv)) {
          unname(n$iv[[x]])
        } else {
          at <- match(x, req$data$names)
          if (is.na(at)) {
            stop(sprintf("%s in the between-level model is neither a column of the dataset nor a between-level factor.", x))
          }
          cols <- req$data$cols
          id <- fresh()
          inputs$data[[id]] <<- ps_col(cols, at)
          between_cov[id] <<- x
          id
        }
        bmap[x] <<- id
        id
      }
      term <- function(t) {
        variable <- if (identical(t$name, "1")) "1" else bname(t$name)
        paste0(coef_prefix(t), variable)
      }
      between <- vapply(sts, function(st) {
        op <- st$op
        if (!(is.character(op) && length(op) == 1 && op %in% c("=~", "~", "~~", "~1"))) {
          stop("Invalid operator in the between-level model.")
        }
        if (!length(st$rhs)) stop("A between-level statement has no right-hand side.")
        lhs <- bname(st$lhs)
        if (op == "~1") {
          t <- st$rhs[[1]]
          if (!identical(t$name, "1")) stop("Invalid intercept in the between-level model.")
          return(paste(lhs, "~", term(t)))
        }
        if (any(vapply(st$rhs, function(t) identical(t$name, "1"), TRUE))) {
          stop("Invalid term in the between-level model.")
        }
        paste(lhs, op, paste(vapply(st$rhs, term, ""), collapse = " + "))
      }, "")
    } else if (identical(ml$between, "factors")) {
      ws <- character(0)
      for (w in as.character(unlist(ml$betweenCovariates))) {
        at <- match(w, req$data$names)
        if (is.na(at)) stop("A cluster-level covariate is not in the dataset.")
        cols <- req$data$cols
        id <- ps_ident(c(unname(n$iv), names(inputs$data), w))[length(n$iv) + ncol(inputs$data) + 1]
        inputs$data[[id]] <- ps_col(cols, at)
        ws <- c(ws, id)
        between_cov[id] <- w
      }
      has_indicators <- vapply(seq_len(k0), function(j) length(n$inds[[j]]) > 0 && !length(comps[[j]]), TRUE)
      fac <- which(!is_cov[seq_len(k0)] & has_indicators)
      if (!length(fac)) stop("A between-level factor model needs factors with indicators.")
      between_factor <- function(j) paste(paste0(lname[[j]], "_b"), "=~", ps_marked(unname(n$iv[n$inds[[j]]])))
      between <- c(
        vapply(fac, between_factor, ""),
        if (length(ws)) {
          sprintf("%s ~ %s", paste0(unname(lname[fac]), "_b"), paste(ws, collapse = " + "))
        }
      )
    } else if (identical(ml$between, "same")) {
      between <- lines
      # The same lines, each latent variable renamed to its between-level twin (lv -> lv_b)
      for (lv in unname(lname[n$cname[!is_cov]])) {
        between <- gsub(sprintf("\\b%s\\b", lv), paste0(lv, "_b"), between, perl = TRUE)
      }
    } else {
      ov <- unique(c(unname(n$iv[n$all_inds])))
      between <- vapply(seq_along(ov), function(i) paste(ov[i], "~~", paste(ov[i:length(ov)], collapse = " + ")), "")
    }
    lv_block <- c("level: 1", paste0("  ", lines), "level: 2", paste0("  ", between))
    # With groups as well, lavaan wants the level blocks once per group (group: <value>).
    lines <- if (!is.null(group_var)) {
      gv <- sort(unique(inputs$data[[group_var]][!is.na(inputs$data[[group_var]])]))
      # Intercepts held equal (scalar or strict invariance): the between-level factors' means are free after the first
      # group, as lavaan frees the factor means in a one-level model and Mplus at the between level (unless the means
      # are held equal too).
      equal_intercepts <- (mg$invariance %||% "configural") %in% c("scalar", "strict")
      bfree <- if (equal_intercepts && !"means" %in% unlist(mg$structural)) {
        between_lv
      } else {
        character(0)
      }
      unlist(lapply(seq_along(gv), function(i) {
        c(
          sprintf("group: %s", format(gv[i])), paste0("  ", lv_block),
          if (i > 1 && length(bfree)) sprintf("    %s ~ NA*1", bfree)
        )
      }))
    } else {
      lv_block
    }
    lines <- c(lines, defs)
  }
  # Ordered categorical indicators (thresholds, polychoric correlations) and FIML.
  ordered <- unname(n$iv[intersect(unlist(req$model$ordered), n$all_inds)])
  # (WLSMV with continuous indicators, which the app allows with a warning: lavaan 0.7 fits it by DWLS only when
  # told the data are not ordinal, and otherwise stops)
  extra <- paste0(
    if (length(ordered)) {
      sprintf(", ordered = %s", ps_q(ordered))
    } else if (isTRUE(req$estimator %in% c("WLSMV", "ULSMV"))) {
      ", ordered = FALSE"
    } else {
      ""
    },
    ps_lavaan_missing(req$missing, req$estimator)
  )
  if (!is.null(cluster_var)) extra <- paste0(extra, sprintf(", cluster = \"%s\"", cluster_var))
  # Sampling clusters: lavaan then reports cluster-robust (sandwich) standard errors and, with MLR, a scaled test (Mplus TYPE = COMPLEX).
  # (With strata the clusters are the primary sampling units of the survey design instead: below.)
  if (!is.null(complex_var) && !design_based && !strata_sandwich) {
    if (!req$estimator %in% c("ML", "MLR", "MLM", "MLMV", "WLSMV", "ULS", "GLS")) {
      stop("Cluster-robust standard errors: choose ML or MLR.")
    }
    extra <- paste0(extra, sprintf(", cluster = \"%s\"", complex_var))
    body <- c(
      body,
      sprintf(
        "# Sampling clusters (%s): cluster-robust standard errors (lavaan cluster = in a single-level model; Mplus TYPE = COMPLEX).",
        ps_comment(kcol)
      )
    )
    test_note <- if (identical(req$estimator, "MLR")) {
      " The scaled chi-square and the robust fit measures account for it too."
    } else {
      " With MLR the chi-square test would be adjusted as well."
    }
    ps_note(sprintf(
      "Standard errors are robust to the clustering of cases by %s (lavaan cluster =, se = \"robust.cluster\"; as Mplus TYPE = COMPLEX).%s",
      kcol,
      test_note
    ))
  }
  # Variances kept non-negative (lavaan's bounds; a guard against Heywood cases).
  bounds <- if (isTRUE(req$model$positiveVariances)) ", bounds = \"pos.var\"" else ""
  if (!is.null(weight_var) && !design_based) {
    if (!is.null(cluster_var)) {
      stop("Sampling weights cannot be combined with a two-level model here.")
    }
    if (!req$estimator %in% c("ML", "MLR", "MLM", "WLSMV")) {
      stop("With sampling weights choose ML, MLR or MLM (or WLSMV for ordinal indicators).")
    }
    # (lavaan then reports robust, design-based standard errors)
    extra <- paste0(extra, sprintf(", sampling.weights = \"%s\"", weight_var))
  }
  if (matrix_input && nzchar(extra)) stop("Ordinal indicators and FIML need raw data.")
  if (!is.null(group_var) || matrix_groups) {
    # Measurement invariance: what is held equal across groups, and what is freed (partial invariance);
    # structural equalities (a stacked model: the paths, the exogenous variances and covariances) likewise.
    lev <- mg$invariance %||% "configural"
    if (!lev %in% c("configural", "metric", "scalar", "strict")) {
      stop("Invalid invariance level in the request.")
    }
    # Strict invariance holds the residual variances equal; an ordinal indicator has one only under the theta
    # parameterisation (Millsap & Yun-Tein 2004; Wu & Estabrook 2016): under delta lavaan's "residuals" constrains nothing,
    # so the model would silently equal the scalar one.
    if (lev == "strict" && length(ordered) && !theta) {
      stop("Equal residual variances of ordinal indicators can be tested only with the theta parameterisation: choose it under Ordinal indicators, or stay with scalar invariance.")
    }
    structural <- unlist(mg$structural)
    if (!all(structural %in% c("regressions", "lv.variances", "lv.covariances", "means"))) {
      stop("Invalid structural equality in the request.")
    }
    if ("means" %in% structural && !means_on) structural <- setdiff(structural, "means")
    equal <- c(
      if (lev != "configural") "loadings",
      if (lev %in% c("scalar", "strict")) c("intercepts", if (length(ordered)) "thresholds"),
      if (lev == "strict") "residuals",
      structural
    )
    partial <- unlist(lapply(mg$free, function(f) {
      if (identical(f$kind, "loading")) {
        paste0(lname[[f$construct]], "=~", n$iv[[f$indicator]])
      } else if (identical(f$kind, "intercept")) {
        iv <- n$iv[[f$indicator]]
        # An ordinal indicator's "intercept" is its thresholds: all of them freed.
        if (iv %in% ordered && !matrix_input) {
          n_categories <- length(unique(inputs$data[[iv]][!is.na(inputs$data[[iv]])]))
          c(paste0(iv, "|t", seq_len(max(1, n_categories - 1))))
        } else {
          paste0(iv, "~1")
        }
      } else if (identical(f$kind, "regression")) {
        paste0(lname[[f$to]], "~", lname[[f$from]])
      } else if (identical(f$kind, "mean")) {
        paste0(lname[[f$construct]], "~1")
      }
    }))
    # Construct means held equal with some freed (partial): lavaan's group.equal = "means" fixes every latent mean
    # and intercept at 0 in all groups and ignores group.partial (and c(0, NA)*1 syntax) for them, so the freed
    # mean would stay equal. With equal intercepts (scalar, strict) the means are relative to the first group,
    # where lavaan fixes them at 0: the means held equal are then fixed at 0 in every group, and the freed ones
    # left to lavaan's default (free after the first group). Thompson & Green (2013), Hancock & Mueller ch. 5.
    freed_means <- unlist(lapply(mg$free, function(f) if (identical(f$kind, "mean")) f$construct))
    if ("means" %in% equal && length(freed_means) && lev %in% c("scalar", "strict")) {
      equal <- setdiff(equal, "means")
      held <- setdiff(names(lname)[!is_cov], freed_means)
      zeros <- paste(rep("0", n_groups), collapse = ", ")
      lines <- c(lines, vapply(held, function(cn) {
        sprintf("%s ~ c(%s)*1   # mean equal across groups (0, as in the first)", lname[[cn]], zeros)
      }, ""))
      partial <- setdiff(partial, paste0(lname[freed_means], "~1"))
    }
    # Mplus's default with equal thresholds: the ordinal indicators' scale factors (delta) or residual variances
    # (theta) free after the first group; an indicator whose thresholds are freed keeps 1 in every group ({u3@1}).
    if (!is.null(mg$ordinalScales)) {
      if (!identical(mg$ordinalScales, "free")) stop("Invalid ordinal scales in the request.")
      if (!length(ordered) || !lev %in% c("scalar", "strict")) {
        stop("Free scale factors need ordinal indicators with equal thresholds (scalar invariance).")
      }
      freed <- unlist(lapply(mg$free, function(f) if (identical(f$kind, "intercept")) n$iv[[f$indicator]]))
      op <- if (theta) " ~~ " else " ~*~ "
      lines <- c(lines, vapply(ordered, function(u) {
        # 1 in the first group; in the others free (NA), or 1 again when the indicator's thresholds are freed
        later_groups <- rep(if (u %in% freed) "1" else "NA", n_groups - 1)
        per_group <- sprintf("c(%s)*", paste(c("1", later_groups), collapse = ", "))
        note <- if (u %in% freed) "   # thresholds free across groups: scale fixed at 1" else ""
        paste0(u, op, per_group, u, note)
      }, ""))
    }
    # (values per group override the equalities: by_group_free above)
    if (length(equal)) partial <- unique(c(partial, by_group_partial))
    extra <- paste0(
      extra,
      if (!is.null(group_var)) sprintf(", group = \"%s\"", group_var) else "",
      if (length(equal)) sprintf(", group.equal = %s", ps_q(equal)) else "",
      if (length(partial)) sprintf(", group.partial = %s", ps_q(partial)) else ""
    )
  }
  if (means_on) extra <- paste0(extra, ", meanstructure = TRUE")
  if (theta) {
    if (!length(ordered)) stop("The theta parameterisation applies to ordinal indicators.")
    extra <- paste0(extra, ", parameterization = \"theta\"")
  }
  # Groups without means and intercepts (Mplus MODEL = NOMEANSTRUCTURE; lavaan adds them to every multiple-group model).
  if ((!is.null(group_var) || matrix_groups) && identical(mg$meanStructure, FALSE)) {
    if (means_on) {
      stop("Groups without a mean structure cannot have means or intercepts (remove the constant).")
    }
    if ((mg$invariance %||% "configural") %in% c("scalar", "strict")) {
      stop("Scalar and strict invariance hold intercepts equal: they need the mean structure.")
    }
    extra <- paste0(extra, ", meanstructure = FALSE")
  }
  # Groups from matrices that carry means behave as groups from raw data: lavaan gets the means, so every group
  # has its intercepts (held equal under scalar invariance, the latent means then free after the first group).
  pass_m <- means_on || (matrix_groups && !is.null(inputs$M) && !identical(mg$meanStructure, FALSE))
  if (matrix_groups && is.null(inputs$M) && (mg$invariance %||% "configural") %in% c("scalar", "strict")) {
    stop("Scalar and strict invariance hold intercepts equal: they need the variables' means, and these matrices carry none.")
  }
  # The sample-size convention: the Wishart likelihood (N - 1, the matrix as given; LISREL, EQS, the sem package),
  # or a covariance matrix fitted as given with N (sample.cov.rescale = FALSE, as Kline's scripts).
  if (!is.null(req$model$likelihood)) {
    if (!identical(req$model$likelihood, "wishart")) stop("Invalid likelihood in the request.")
  }
  # (a pooled within-group matrix: always the Wishart likelihood, with N - G + 1 as the sample size)
  if (!is.null(req$model$likelihood) || !is.null(inputs$G)) {
    extra <- paste0(extra, ", likelihood = \"wishart\"")
  }
  if (identical(req$model$sampleCovRescale, FALSE)) {
    if (!matrix_input) stop("sample.cov.rescale applies to covariance-matrix input.")
    extra <- paste0(extra, ", sample.cov.rescale = FALSE")
  }
  # Standard errors from the observed information (the Hessian; Mplus's default for ML) or the expected, as chosen;
  # absent: lavaan's default (the expected, the observed with missing = "ml").
  if (!is.null(req$model$information)) {
    if (!req$model$information %in% c("observed", "expected")) stop("Invalid information in the request.")
    extra <- paste0(extra, sprintf(", information = \"%s\"", req$model$information))
  }
  # WLSMV standard errors as Mplus computes them (the default; wlsmvSe = "lavaan" keeps lavaan 0.7's), and the
  # test statistic as Mplus (mimic = "Mplus"): ps_wlsmv_se.
  wse <- ps_wlsmv_se(
    req,
    length(ordered) > 0,
    !is.null(group_var) || matrix_groups,
    !is.null(complex_var) || !is.null(weight_var)
  )
  extra <- paste0(extra, wse$args)
  # The diagram is the model: the disturbances of two endogenous constructs covary only when drawn
  # (lavaan's sem() would otherwise free every such covariance, auto.cov.y).
  # Exception: explained factors of an ESEM block. Their residual covariance comes with the rotation (lavaan
  # frees it after rotating, which keeps the count of parameters and df right); written as a covariance it would be
  # estimated before the rotation as well, one parameter too many. When every explained construct is in an ESEM
  # block, lavaan's default is kept and a drawn covariance within a block is left to the rotation (Mplus ex. 5.24).
  endo_names <- unique(vapply(req$model$paths, function(p) p$to, ""))
  esem_endo <- length(esem$blocks) && length(endo_names) && all(endo_names %in% in_block)
  if (esem_endo) {
    same_block <- function(a, b) {
      any(vapply(esem$blocks, function(bl) all(c(a, b) %in% unname(lname[unlist(bl)])), TRUE))
    }
    keep <- vapply(lines, function(l) {
      m <- regmatches(l, regexec("^(\\S+) ~~ (\\S+)$", l))[[1]]
      !(length(m) == 3 && m[2] != m[3] && same_block(m[2], m[3]))
    }, TRUE)
    lines <- lines[keep]
  }
  extra <- paste0(extra, if (esem_endo) "" else ", auto.cov.y = FALSE", bounds)
  if (length(esem$blocks)) {
    invariant_groups <- (!is.null(group_var) || matrix_groups) && (mg$invariance %||% "configural") != "configural"
    rargs <- c(
      if (!is.null(target)) "target = TARGET",
      if (!is.null(eps) && rot %in% c("geomin", "bigeomin")) sprintf("geomin.epsilon = %s", format(eps, scientific = FALSE)),
      if (orth) "orthogonal = TRUE",
      # Loadings held equal across groups (invariant ESEM): the unstandardised loadings are rotated, as Mplus does
      # (Mplus ex. 5.27 b-e); lavaan's default standardises them by the observed SDs, which differ between groups.
      if (invariant_groups) "std.ov = FALSE",
      # (the bifactor criteria are flat: at lavaan's default tolerance, 1e-5, the loadings vary in the third
      #  decimal with the random starts; at 1e-8 they are reproducible)
      if (bifactor) "gpa.tol = 1e-8"
    )
    extra <- paste0(
      extra,
      sprintf(", rotation = \"%s\"", rot),
      if (length(rargs)) sprintf(", rotation.args = list(%s)", paste(rargs, collapse = ", ")) else ""
    )
  }
  if (use_modsem) {
    if (!is.null(strata_var)) {
      stop("A stratified survey design cannot be combined with LMS / QML latent interactions; use product indicators.")
    }
    if (!is.null(weight_var)) {
      stop("Sampling weights cannot be combined with LMS / QML latent interactions; use product indicators.")
    }
    if (means_on) {
      stop("Means and intercepts are not available with LMS / QML; use product indicators.")
    }
    body[1] <- "suppressPackageStartupMessages({ library(lavaan); library(modsem) })"
    body <- c(
      body,
      sprintf("# Latent interaction by %s (modsem; Klein & Moosbrugger 2000 / Klein & Muthen 2007)", toupper(method)),
      "model <- '",
      paste0("  ", lines),
      "'",
      sprintf("fit <- modsem(model, data = data, method = \"%s\")", method)
    )
    return(list(
      n = n, k0 = k0, comps = comps, is_cov = is_cov, lname = lname, mods = mods, int_names = int_names, prod = prod,
      inputs = inputs, body = body, matrix_input = matrix_input, group_var = NULL, modsem = method
    ))
  }
  # Auxiliary variables of FIML or the two-stage approach (lavaan aux =): columns not in the model, saturated
  # correlates with FIML (Graham 2003), part of the first-stage EM with the two-stage approach; they travel with the data.
  aux_cols <- as.character(unlist(req$model$auxiliary))
  # (their names in the script, for robust ML's first-stage EM)
  em_aux <- character(0)
  if (length(aux_cols)) {
    if (!isTRUE(req$missing %in% c("fiml", "twostage", "robusttwostage"))) {
      stop("Auxiliary variables work with FIML or the two-stage approach to missing values.")
    }
    if (matrix_input) stop("Auxiliary variables need raw data.")
    if (length(ordered)) {
      stop("Auxiliary variables are available for continuous indicators (lavaan); this model has ordinal ones.")
    }
    if (!is.null(cluster_var) || !is.null(complex_var)) {
      stop("Auxiliary variables are not available with clusters.")
    }
    if (length(aux_cols) > 200) stop("Too many auxiliary variables.")
    aux_id <- character(0)
    for (a in unique(aux_cols)) {
      if (a %in% n$all_inds) stop("An auxiliary variable is an indicator of the model.")
      at <- match(a, req$data$names)
      if (is.na(at)) stop("An auxiliary variable is not in the dataset.")
      cols <- req$data$cols
      id <- ps_ident(c(unname(n$iv), names(inputs$data), a))[length(n$iv) + ncol(inputs$data) + 1]
      inputs$data[[id]] <- ps_col(cols, at)
      aux_id[a] <- id
    }
    extra <- paste0(extra, sprintf(", aux = %s", ps_q(unname(aux_id))))
    em_aux <- unname(aux_id)
  }
  # ULS as LISREL and EQS define it, F = 1/2 tr[(S - Sigma)^2], each covariance counted twice (Bollen 1989, p. 111);
  # lavaan's ULS weights the variances and the covariances alike. lavaan's ULS does not follow a WLS.V of its own
  # (it diverges), so the estimates come from its WLS with those weights; a second ULS pass at those estimates,
  # without iterations, gives the standard errors (the sandwich with the weights) and Browne's residual test.
  uls_lisrel <- identical(req$model$ulsWeights, "lisrel")
  uls_lines <- NULL
  if (uls_lisrel) {
    if (!identical(req$estimator, "ULS")) stop("LISREL's ULS weighting is an option of the ULS estimator.")
    refused <- !is.null(group_var) || matrix_groups || !is.null(inputs$G) || means_on || length(ordered) ||
      !is.null(ml) || !is.null(req$model$mimic) || !is.null(strata_var) || !is.null(complex_var) ||
      !is.null(weight_var) || !is.null(cluster_var)
    if (refused) {
      stop("LISREL's ULS weighting is available for one group of continuous indicators without a mean structure.")
    }
    uls_lines <- c(
      "# ULS as LISREL and EQS: 1/2 tr[(S - Sigma)^2], each covariance weighted twice against a variance",
      "ov <- lavNames(lavaanify(model), \"ov\")",
      "k <- which(lower.tri(diag(length(ov)), diag = TRUE), arr.ind = TRUE)",
      "W_ULS <- diag(ifelse(k[, 1] == k[, 2], 1, 2))"
    )
    extra <- paste0(extra, ", WLS.V = W_ULS")
  }
  # From a matrix lavaan's ULS standard errors (the sandwich) need the asymptotic covariance of the (co)variances:
  # the normal-theory one, Gamma[ij, ml] = s_im s_jl + s_il s_jm, as the built-in engine uses.
  if (matrix_input && identical(req$estimator, "ULS") && is.null(inputs$NACOV)) {
    if (!uls_lisrel) {
      uls_lines <- c(
        "ov <- lavNames(lavaanify(model), \"ov\")",
        "k <- which(lower.tri(diag(length(ov)), diag = TRUE), arr.ind = TRUE)"
      )
    }
    uls_lines <- c(
      uls_lines,
      "# The normal-theory asymptotic covariance of the (co)variances, for the standard errors",
      "S_ov <- S[ov, ov]",
      "NACOV <- matrix(0, nrow(k), nrow(k))",
      "for (r in seq_len(nrow(k))) {",
      "  for (q in seq_len(nrow(k))) {",
      "    NACOV[r, q] <- S_ov[k[r, 1], k[q, 1]] * S_ov[k[r, 2], k[q, 2]] +",
      "      S_ov[k[r, 1], k[q, 2]] * S_ov[k[r, 2], k[q, 1]]",
      "  }",
      "}"
    )
    extra <- paste0(extra, ", NACOV = NACOV")
  }
  # (with matrices, extra holds the group equalities of a stacked model and the bounds only: the rest was refused above)
  call <- if (matrix_input) {
    sprintf(
      "fit <- sem(model, sample.cov = S, sample.nobs = %s%s%s, estimator = \"%s\"%s)",
      if (is.null(inputs$G)) "N" else "N - G + 1",
      if (!is.null(inputs$NACOV)) ", NACOV = NACOV" else "",
      if (pass_m) ", sample.mean = M" else "",
      req$estimator,
      extra
    )
  } else {
    sprintf("fit <- sem(model, data = data, estimator = \"%s\"%s)", req$estimator, extra)
  }
  if (uls_lisrel) {
    prefit <- sub("^fit <- sem\\(", "fit_lisrel <- sem(", call)
    prefit <- sub("estimator = \"ULS\"", "estimator = \"WLS\"", prefit, fixed = TRUE)
    prefit <- sub(", NACOV = NACOV", "", prefit, fixed = TRUE)
    prefit <- sub("\\)$", ", se = \"none\", test = \"none\")", prefit)
    uls_lines <- c(uls_lines, "# The estimates: lavaan's WLS with these weights", prefit, "# Standard errors and test at those estimates")
    call <- sub("\\)$", ", start = fit_lisrel, optim.method = \"none\")", call)
  }
  # Multiple imputation (mice, then lavaan.mi's Rubin pooling); a lavaan fit to the first imputed data set
  # serves as the template for the model's structure, every reported number is pooled.
  mi <- identical(req$missing, "mi")
  if (mi) {
    if (matrix_input) stop("Multiple imputation needs raw data.")
    design <- !is.null(cluster_var) || !is.null(complex_var) || !is.null(weight_var)
    if (design || length(ordered) || length(esem$blocks)) {
      stop("Multiple imputation is available for continuous indicators: no clusters, sampling weights, ordinal indicators or ESEM blocks.")
    }
    if (!req$estimator %in% c("ML", "MLR")) {
      stop("With multiple imputation choose the ML or MLR estimator.")
    }
    ms <- ps_mi_settings(req)
    # Auxiliary variables: columns that inform the imputation without being in the model (they travel with the data).
    model_cols <- intersect(names(n$iv), req$data$names)
    aux_id <- character(0)
    for (a in setdiff(ms$auxiliary, model_cols)) {
      at <- match(a, req$data$names)
      if (is.na(at)) stop("An auxiliary variable for the imputation is not in the dataset.")
      cols <- req$data$cols
      av <- ps_col(cols, at)
      id <- ps_ident(c(unname(n$iv), names(inputs$data), a))[length(n$iv) + ncol(inputs$data) + 1]
      inputs$data[[id]] <- av
      aux_id[a] <- id
    }
    # A nominal variable's name in the script: an auxiliary column's, or the model variable's
    ident_of <- function(x) {
      if (x %in% names(aux_id)) {
        unname(aux_id[x])
      } else if (x %in% names(n$iv)) {
        unname(n$iv[[x]])
      } else {
        stop("A nominal variable for the imputation is not among its variables.")
      }
    }
    noms <- vapply(ms$nominal, ident_of, "")
    amelia <- identical(ms$method, "amelia")
    imputation_library <- if (amelia) {
      "library(Amelia); "
    } else if (identical(ms$method, "joint")) {
      ""
    } else {
      "library(mice); "
    }
    body[1] <- sprintf("suppressPackageStartupMessages({ library(lavaan); %slibrary(lavaan.mi) })", imputation_library)
    group_as_factor <- if (!is.null(group_var)) {
      c(
        "# The grouping column is categorical: mice uses it as a factor.",
        sprintf("data$%s <- factor(data$%s)", group_var, group_var)
      )
    }
    call <- c(
      if (length(aux_id)) {
        sprintf(
          "# Auxiliary variables of the imputation (not in the model): %s",
          paste(ps_comment(names(aux_id)), collapse = ", ")
        )
      },
      if (amelia) {
        c(
          sprintf(
            "# Multiple imputation by Amelia (EM with bootstrapping; Honaker, King & Blackwell), %d imputed data sets.",
            ms$m
          ),
          sprintf("set.seed(%d)", ms$seed),
          sprintf(
            "imp <- amelia(data, m = %d%s, p2s = 0)$imputations",
            ms$m,
            if (length(noms)) sprintf(", noms = %s", ps_q(unname(noms))) else ""
          ),
          "imp <- lapply(seq_along(imp), function(k) as.data.frame(imp[[k]]))"
        )
      } else if (identical(ms$method, "joint")) {
        c(
          sprintf(
            "# Multiple imputation as Mplus's DATA IMPUTATION, %d imputed data sets: a draw every 100 iterations of the data",
            ms$m
          ),
          "# augmentation for the unrestricted (H1) multivariate normal model, the categorical columns through latent responses.",
          ps_joint_impute_lines(),
          if (!is.null(group_var)) "# (the grouping column is complete: a variable of the imputation model)",
          sprintf(
            "imp <- ps_joint_impute(data, m = %d, seed = %d%s)",
            ms$m,
            ms$seed,
            if (length(noms)) sprintf(", categorical = %s", ps_q(unname(noms))) else ""
          )
        )
      } else if (identical(ms$method, "micenorm")) {
        c(
          group_as_factor,
          sprintf(
            "# Multiple imputation by chained equations (mice), %d imputed data sets: Bayesian linear regression (norm) for",
            ms$m
          ),
          "# continuous variables, a draw from the posterior of a normal model as Mplus's H1 imputation; logistic or multinomial",
          "# regression for the nominal ones, which return to their codes for the model.",
          if (length(noms)) sprintf("for (v in %s) data[[v]] <- factor(data[[v]])", ps_q(unname(noms))),
          sprintf(
            "imp <- mice(data, m = %d, seed = %d, printFlag = FALSE, defaultMethod = c(\"norm\", \"logreg\", \"polyreg\", \"polr\"))",
            ms$m,
            ms$seed
          ),
          sprintf(
            "imp <- lapply(seq_len(%d), function(k) { d <- complete(imp, k)%s; d })",
            ms$m,
            if (length(noms)) {
              sprintf("; for (v in %s) d[[v]] <- as.numeric(as.character(d[[v]]))", ps_q(unname(noms)))
            } else {
              ""
            }
          )
        )
      } else {
        c(
          group_as_factor,
          sprintf(
            "# Multiple imputation by chained equations (mice, predictive mean matching), %d imputed data sets.",
            ms$m
          ),
          sprintf("imp <- mice(data, m = %d, seed = %d, printFlag = FALSE)", ms$m, ms$seed),
          sprintf("imp <- lapply(seq_len(%d), function(k) complete(imp, k))", ms$m)
        )
      },
      "# The model in every imputed data set, pooled by Rubin's rules (lavaan.mi).",
      sprintf("fit_mi <- sem.mi(model, data = imp, estimator = \"%s\"%s)", req$estimator, extra),
      "# Pooled covariance matrix of the estimates (lavaan.mi: (1 + ARIV) times the mean within-imputation matrix, which its SEs use).",
      "# Where lavaan.mi's S4 vcov method is not dispatched (R in the browser), the same matrix from the per-imputation fits.",
      "vcov_mi <- tryCatch(vcov(fit_mi), error = function(e) {",
      sprintf("  fits <- lapply(imp, function(d) sem(model, data = d, estimator = \"%s\"%s))", req$estimator, extra),
      "  # (as lavaan.mi's vcov: equality constraints counted out, a generalised inverse when there are any)",
      "  pt <- lavaan::parTable(fits[[1]]); ncon <- sum(pt$op == \"==\"); npar <- max(pt$free) - ncon",
      "  keep <- pt$free > 0L & !duplicated(pt$free)",
      "  B <- stats::cov(do.call(rbind, lapply(fits, function(x) lavaan::parTable(x)$est[keep])))",
      "  W <- Reduce(`+`, lapply(fits, function(x) unclass(lavaan::lavInspect(x, \"vcov\")))) / length(imp)",
      "  inv <- if (ncon == 0) tryCatch(solve(W), error = function(e) MASS::ginv(W)) else MASS::ginv(W)",
      "  (1 + (1 + 1 / length(imp)) / npar * sum(diag(B %*% inv))) * W",
      "})",
      "# (The model fitted to the first imputed data set: only its structure is used.)",
      sprintf("fit <- sem(model, data = imp[[1]], estimator = \"%s\"%s)", req$estimator, extra)
    )
  }
  robust <- identical(req$estimator, "RML")
  if (robust) {
    if (mi) {
      stop("Robust ML (rsem) uses the missing values itself (EM); choose FIML or casewise instead of multiple imputation.")
    }
    if (matrix_input) stop("Robust ML (rsem) needs raw data.")
    design <- !is.null(cluster_var) || !is.null(complex_var) || !is.null(weight_var)
    if (!is.null(group_var) || design || length(ordered) || length(esem$blocks)) {
      stop("Robust ML (rsem) handles one group of continuous indicators: no groups, clusters, sampling weights, ordinal indicators or ESEM blocks.")
    }
    body[1] <- "suppressPackageStartupMessages({ library(lavaan); library(rsem) })"
    vars <- unname(n$iv[n$all_inds])
    call <- c(
      "# Robust ML (Yuan & Zhang 2012; rsem): Huber-type case weights (varphi = 0.1) give robust means and",
      "# covariances (by EM, so missing values are used); the model is fitted to them by ML (EQS conventions),",
      "# with robust standard errors and the rescaled test statistic TRML.",
      if (length(em_aux)) {
        "# The auxiliary variables join the EM (and the case weights) but not the model (Yuan & Zhang 2012, section 4)."
      },
      sprintf("X <- data.matrix(data[, %s])", ps_q(c(vars, em_aux))),
      "pattern <- rsem.pattern(X)",
      "musig <- rsem.emmusig(pattern, varphi = 0.1)",
      "fit <- sem(model, sample.cov = musig$sigma, sample.mean = musig$mu, sample.nobs = nrow(X), mimic = \"EQS\")",
      "ascov <- rsem.Ascov(pattern, musig, varphi = 0.1)",
      "robust_se <- rsem.se(fit, ascov$Gamma)",
      "robust_fit <- rsem.fit(fit, ascov$Gamma, musig)",
      "# Each case's weight (1 = full weight; rsem sorts the cases by missing-data pattern, so they are put back in order)",
      "case_weight <- numeric(nrow(X)); case_weight[order(as.vector(is.na(X) %*% 2^(seq_len(ncol(X)) - 1)))] <- musig$weight$w1",
      "case_row <- as.integer(rownames(data))"
    )
  }
  survey <- design_based
  survey_after_model <- NULL
  strata_lines <- NULL
  if (strata_sandwich) {
    if (!identical(req$estimator, "MLR")) {
      stop("The sandwich over the strata (Mplus TYPE = COMPLEX) is MLR's: choose MLR.")
    }
    refused <- c(
      "sampling weights (choose the design-based fit)" = !is.null(weight_var),
      "groups" = !is.null(group_var) || matrix_groups,
      "ordinal indicators" = length(ordered) > 0,
      "multiple imputation" = mi,
      "auxiliary variables" = length(aux_cols) > 0,
      "a correlation or covariance matrix" = matrix_input,
      "a small-sample correction of the sandwich" = !is.null(req$model$meatHc),
      "ESEM blocks" = length(esem$blocks) > 0
    )
    if (any(refused)) {
      stop(sprintf("The sandwich over the strata cannot be combined with %s.", names(refused)[refused][1]))
    }
    strata_lines <- c(
      PS_STRATA_SANDWICH,
      sprintf(
        "fit <- strata_sandwich(fit, data, \"%s\"%s)",
        strata_var,
        if (is.null(complex_var)) "" else sprintf(", clusters = \"%s\"", complex_var)
      )
    )
    ps_note(sprintf(
      "Standard errors and the scaled chi-square use the sandwich over the strata of %s%s (Mplus TYPE = COMPLEX with STRATIFICATION, MLR).",
      scol,
      if (is.null(complex_var)) ", each case its own sampling unit" else sprintf(", with the clusters of %s nested in them", kcol)
    ))
  }
  if (survey) {
    sv <- ps_survey_call(
      req,
      strata = strata_var,
      cluster = complex_var,
      weights = weight_var,
      vars = unname(n$iv[n$all_inds]),
      extra = extra,
      refuse = c(
        groups = !is.null(group_var) || matrix_groups,
        ordinal = length(ordered) > 0,
        imputation = mi,
        robust = robust,
        matrix = matrix_input
      ),
      labels = c(strata = scol %||% "", cluster = kcol %||% "", weights = wcol %||% "")
    )
    body[1] <- "suppressPackageStartupMessages({ library(lavaan); library(survey) })"
    body <- c(body, sv$prepare)
    call <- sv$call
    survey_after_model <- sv$after_model
  }
  tests <- req$model$waldTests
  wald <- if (length(tests)) {
    # One lavTestWald call per test, its constraints ("a == b") one per line
    constraint_line <- function(h) {
      parts <- strsplit(h, "==", fixed = TRUE)[[1]]
      if (length(parts) != 2) stop("Invalid hypothesis in the request.")
      paste(ps_expr(trimws(parts[1])), "==", ps_expr(trimws(parts[2])))
    }
    wald_call <- function(test) {
      constraints <- vapply(unlist(test$constraints), constraint_line, "")
      sprintf("lavTestWald(fit, constraints = '%s')", paste(constraints, collapse = "\n"))
    }
    wald_calls <- vapply(seq_along(tests), function(i) wald_call(tests[[i]]), "")
    c(
      "# Wald tests of the hypotheses (lavaan::lavTestWald)",
      sprintf("wald <- list(%s)", paste(wald_calls, collapse = ",\n  "))
    )
  }
  # CFI and TLI compare the model with a baseline of uncorrelated variables. lavaan leaves the covariances
  # among exogenous *observed* variables free in that baseline (as Mplus); an observed variable drawn as a
  # single error-free indicator of its own exogenous construct would lose that, so the baseline is written
  # out when there are two or more of them, and fitMeasures() is told to use it. (A component of a
  # higher-order factor, such as a wave of a latent curve, is not exogenous.) `baseline = "independence"`:
  # every variable uncorrelated instead (LISREL's null model; lavaan's when the exogenous covariances are
  # written out in the syntax, as on some help pages).
  to_ids <- vapply(req$model$paths, function(p) p$to, "")
  in_hoc <- unlist(lapply(seq_len(k0), function(j) unlist(cons[[j]]$components)))
  # The observed variables that act as exogenous observed variables: the error-free single indicator (its own)
  # of an exogenous construct that is no higher-order factor, no component of one and in no ESEM block
  xlike <- unlist(lapply(seq_len(k0), function(j) {
    if (is_cov[j] || length(n$inds[[j]]) != 1) {
      return(NULL)
    }
    indicator <- unname(n$iv[[n$inds[[j]][1]]])
    own_error_free <- !(indicator %in% shared_iv) && is.null(cons[[j]]$reliability)
    exogenous <- !(n$cname[j] %in% to_ids) && !(n$cname[j] %in% in_hoc)
    if (own_error_free && exogenous && !length(comps[[j]]) && !(n$cname[j] %in% in_block)) indicator else NULL
  }))
  if (!is.null(req$model$baseline) && !identical(req$model$baseline, "independence")) {
    stop("Invalid baseline in the request.")
  }
  baseline <- character(0)
  baseline_supported <- !mi && !length(ordered) && !length(esem$blocks) && is.null(cluster_var) && !matrix_groups_nacov(inputs)
  if (length(xlike) >= 2 && !identical(req$model$baseline, "independence") && baseline_supported) {
    ov <- unname(n$iv[n$all_inds])
    pairs <- combn(xlike, 2)
    bmodel <- c(paste(ov, "~~", ov), paste(pairs[1, ], "~~", pairs[2, ]), if (means_on) paste(ov, "~ 1"))
    bcall <- sub("^fit <- sem\\(model", "fit_baseline <- sem(baseline_model", call)
    # (the baseline has no group equalities or bounds)
    # (nor LISREL's ULS weights: the baseline fits the variances exactly whatever the weights)
    for (drop in c(", start = fit_lisrel", ", optim\\.method = \"none\"", ", WLS\\.V = W_ULS")) {
      bcall <- gsub(drop, "", bcall)
    }
    for (drop in c(", group\\.equal = c\\([^)]*\\)", ", group\\.partial = c\\([^)]*\\)", ", bounds = \"pos\\.var\"")) {
      bcall <- gsub(drop, "", bcall)
    }
    baseline <- c(
      "# The baseline model for CFI and TLI: as lavaan's for observed variables, the covariances among the",
      "# exogenous observed variables stay free",
      "baseline_model <- '",
      paste0("  ", bmodel),
      "'",
      bcall,
      # (the sandwich over the strata: the baseline's scaled test likewise)
      if (strata_sandwich) {
        sprintf(
          "fit_baseline@test <- strata_test(fit_baseline, fit@external$strata_h1_trace, data, \"%s\", %s)",
          strata_var,
          if (is.null(complex_var)) "NULL" else sprintf("\"%s\"", complex_var)
        )
      }
    )
  }
  # Invariant ESEM blocks: the unrotated model first, rotated jointly; its values start the rotated model.
  if (!is.null(inv)) {
    other <- lines[-seq_along(inv$lines)]
    other <- other[!other %in% inv$within]
    body <- c(
      body,
      "model_unrotated <- '",
      paste0("  ", c(inv$unrotated, other)),
      "'",
      sub("^fit <- sem\\(model,", "fit_unrotated <- sem(model_unrotated,", call),
      ps_esem_invariant_rotate(inv)
    )
    start_args <- if (identical(req$estimator, "ML")) ", start = start_rot, test = \"standard\")" else ", start = start_rot)"
    call <- sub("\\)$", start_args, call)
  }
  # New parameters with starting values (nonlinear constraints need starts near the answer): the model with each held
  # at its starting value first, its constraints then fixing the loadings they set (a model lavaan fits from its
  # own starts); the full model starts from that solution.
  staged <- ps_new_parameter_staging(req$model$newParameters, lines, call)
  if (!is.null(staged)) {
    body <- c(body, staged$lines)
    call <- staged$call
  }
  # (MLR with groups and clusters: Mplus's robust standard errors, lavaan's pieces weighted by the groups' clusters)
  twolevel_groups_se <- if (!is.null(cluster_var) && !is.null(group_var) && identical(req$estimator, "MLR")) {
    PS_TWOLEVEL_GROUPS_SE
  }
  # (the baseline lines travel separately: every other user of this body expects the fit call last)
  pooled_lines <- if (!is.null(inputs$G)) {
    c(
      "# S pools the G groups' matrices within groups (divisor N - G): each group's mean used one degree of freedom.",
      "# The Wishart likelihood with sample.nobs = N - G + 1 gives chi-square and standard errors on N - G (Muthen 1994);",
      "# N is still the number of cases."
    )
  }
  body <- c(
    body,
    "model <- '",
    paste0("  ", lines),
    "'",
    survey_after_model,
    pooled_lines,
    uls_lines,
    call,
    wse$lines,
    if (isTRUE(req$model$amosSe)) ps_amos_se_lines(),
    twolevel_groups_se,
    strata_lines,
    wald
  )
  list(
    n = n, k0 = k0, comps = comps, is_cov = is_cov, ord_self = ord_self, lname = lname, mods = mods, means = means_on,
    int_names = int_names, prod = prod, inputs = inputs, body = body, baseline = baseline, matrix_input = matrix_input,
    group_var = group_var, cluster_var = cluster_var, call = call, robust = robust, mi = mi, rel_inds = rel_inds,
    survey = survey, strata_sandwich = strata_sandwich,
    composites = composites, composite_hocs = composite_hocs, obs_single = obs_single, between_cov = between_cov, between_lv = between_lv,
    esem_blocks = lapply(esem$blocks, function(x) as.character(unlist(x))),
    bifactor = length(esem$blocks) > 0 && bifactor
  )
}

#' The remedies the user chose on the Troubleshoot tab (model$startValues, model$optimizer, model$bounds,
#' model$meatHc), added to the fit calls of a built model: lavaan's simple starting values (start = "simple"), the BFGS
#' optimiser (optim.method = "BFGS"), bounded estimation (bounds = "standard" / "wide"; De Jonckere & Rosseel 2022) and,
#' with MLR, the small-sample correction of the sandwich standard errors (information.meat.hc, lavaan 0.7-3). Kept out
#' of ps_cb_build so that the Bayesian card, which shares the build but not these options, is unchanged (its recorded
#' runs hash the R code it reaches).
ps_cb_remedies <- function(b, req) {
  args <- character(0)
  if (!is.null(req$model$startValues)) {
    if (!identical(req$model$startValues, "simple")) stop("Invalid starting values in the request.")
    if (length(b$esem_blocks)) stop("Simple starting values are not available with ESEM blocks (their rotation sets the start).")
    args <- c(args, "start = \"simple\"")
  }
  if (!is.null(req$model$optimizer)) {
    if (!identical(req$model$optimizer, "BFGS")) stop("Invalid optimizer in the request.")
    args <- c(args, "optim.method = \"BFGS\"")
  }
  if (!is.null(req$model$bounds)) {
    if (!isTRUE(req$model$bounds %in% c("standard", "wide"))) stop("Invalid bounds in the request.")
    if (!is.null(req$model$optimizer)) stop("Bounded estimation needs lavaan's default optimiser (nlminb): turn off BFGS.")
    if (isTRUE(req$model$positiveVariances)) {
      stop("Bounded estimation already bounds the variances: turn off keeping variances >= 0.")
    }
    args <- c(args, sprintf("bounds = \"%s\"", req$model$bounds))
  }
  if (!is.null(req$model$meatHc)) {
    if (!isTRUE(req$model$meatHc %in% c("HC1", "HC2", "HC3"))) stop("Invalid standard-error correction in the request.")
    if (!identical(req$estimator, "MLR")) {
      stop("The small-sample correction is for MLR's sandwich standard errors: choose MLR, or turn the correction off.")
    }
    if (!is.null(b$cluster_var) || !is.null(req$model$cluster)) {
      stop("The small-sample corrections are for independent observations (lavaan): not with clusters.")
    }
    args <- c(args, sprintf("information.meat.hc = \"%s\"", req$model$meatHc))
  }
  if (!length(args)) {
    return(b)
  }
  add <- paste0(", ", paste(args, collapse = ", "), ")")
  fits <- "^fit(_\\w+)? <- (lavaan\\.mi::)?sem(\\.mi)?\\(.*\\)$"
  at <- function(x) ifelse(grepl(fits, x), sub("\\)$", add, x), x)
  b$call <- at(b$call)
  b$body <- at(b$body)
  b
}

#' Effects coding (Little, Slegers & Card 2006) of the factors the model scales that way: every loading estimated and
#' constrained to average 1. Kept out of ps_cb_build, as the remedies are: each such factor goes to the build scaled by
#' its variance with every loading labelled (efc<j>_<i>, j the construct's place in the model), and ps_cb_effects then
#' writes the constraint on the labels in place of the variance fixed at 1. The labels hold in every group, so a model
#' with groups is refused, as are loadings the user holds or labels.
ps_cb_effects_req <- function(req) {
  scaled <- integer(0)
  for (j in seq_along(req$model$constructs)) {
    k <- req$model$constructs[[j]]
    if (!identical(k$scaling, "effects")) next
    if (!is.null(req$model$multigroup)) stop("Effects coding is available for a model without groups: ", k$name, ".")
    if (identical(req$model$identification, "unit")) {
      stop("Effects coding and unit-variance identification are alternatives: ", k$name, ".")
    }
    if (length(k$fixedLoadings) || length(k$loadingLabels)) {
      stop("The loadings of ", k$name, " are scaled by effects coding: they cannot also be held or labelled.")
    }
    if (!identical(k$type, "factor") || length(k$components)) stop("Effects coding is for factors: ", k$name, ".")
    inds <- as.character(unlist(k$indicators))
    k$scaling <- "variance"
    k$loadingLabels <- setNames(as.list(sprintf("efc%d_%d", j, seq_along(inds))), inds)
    req$model$constructs[[j]] <- k
    scaled <- c(scaled, j)
  }
  list(req = req, scaled = scaled)
}

ps_cb_effects <- function(b, scaled) {
  for (j in scaled) {
    load_at <- grep(sprintf("[ +]efc%d_1\\*", j), b$body)[1]
    if (is.na(load_at)) stop("Effects coding: the loadings of a factor were not written.")
    lv <- sub("^\\s*(\\S+) =~.*$", "\\1", b$body[load_at])
    k <- length(gregexpr(sprintf("efc%d_\\d+\\*", j), b$body[load_at])[[1]])
    constraint <- sprintf(
      "  efc%d_1 == %d%s   # scale: effects coding, the loadings average 1",
      j, k, paste0(sprintf(" - efc%d_", j), seq_len(k)[-1], collapse = "")
    )
    variance <- paste0("  ", lv, " ~~ 1*", lv, "   # scale: the variance fixed at 1, every loading estimated")
    at <- match(variance, b$body)
    # (the variance held by the user instead: the constraint goes after the loadings)
    if (is.na(at)) {
      b$body <- append(b$body, constraint, after = load_at)
    } else {
      b$body[at] <- constraint
    }
  }
  b
}

#' ps_cb_build with effects coding (ps_cb_effects) and the user's remedies (ps_cb_remedies): the build every
#' frequentist CB-SEM fit uses.
#' `survey_ok`: the caller uses only the fit's estimates and their covariance matrix, which a stratified survey
#' design gives (from design-based moments). Every other analysis refits the model to raw data or resamples
#' cases, which would ignore the design, and is refused for such a design.
ps_cb_build_fit <- function(req, survey_ok = FALSE) {
  e <- ps_cb_effects_req(req)
  b <- ps_cb_remedies(ps_cb_effects(ps_cb_build(e$req, variance_starts = TRUE), e$scaled), req)
  if (isTRUE(b$survey) && !survey_ok) ps_refuse_survey()
  b
}

#' The refusal of an analysis that would ignore a stratified survey design.
ps_refuse_survey <- function() {
  stop(paste(
    "This analysis is not available with a stratified survey design: it would refit the model to the raw data",
    "or resample cases, ignoring the strata. Clear the strata to use it."
  ))
}

ps_cb <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req, survey_ok = TRUE)
  if (!is.null(b$modsem)) {
    r <- ps_cb_modsem(req, b, export)
    return(if (export) r else ps_json(r))
  }
  body <- c(b$body, b$baseline)
  if (export) {
    return(ps_script(
      "CB-SEM (lavaan)", "lavaan", b$inputs, body,
      # (multiple imputation: the results pooled over the imputed data sets, fit_mi, as the app reports them; fit is one imputation)
      c(if (isTRUE(b$mi)) {
        "summary(fit_mi, fit.measures = TRUE, standardized = TRUE, rsquare = TRUE)"
      } else if (length(b$baseline)) "summary(fit, standardized = TRUE, rsquare = TRUE); fitMeasures(fit, baseline.model = fit_baseline)" else "summary(fit, fit.measures = TRUE, standardized = TRUE, rsquare = TRUE)",
      # Mplus 5's WLSMV statistic: the fit measures from the mean- and variance-adjusted test (summary prints both)
      if (ps_wlsmv_old_test(req)) "fitMeasures(fit, fm.args = list(scaled.test = \"mean.var.adjusted\"))",
      # LISREL 8's normal-theory WLS chi-square (C2), from which the app derives RMSEA, NCP, AIC, CAIC and ECVI as LISREL 8
      if (isTRUE(req$model$lisrelC2)) "lavTest(fit, test = \"browne.residual.nt.model\")  # LISREL 8's C2",
      # Amos's minimum discrepancy: the same ML fit, the chi-square on N - G (IBM SPSS Amos User Guide, Appendix B)
      if (isTRUE(req$model$amosCmin)) {
        "fitMeasures(fit, \"chisq\") * (sum(lavInspect(fit, \"nobs\")) - lavInspect(fit, \"ngroups\")) / sum(lavInspect(fit, \"nobs\"))  # Amos's CMIN"
      }
    )))
  }
  env <- ps_run(body, b$inputs)
  fit <- env$fit
  b <- ps_esem_align(b, fit)
  n <- b$n
  k0 <- b$k0
  comps <- b$comps
  mods <- b$mods

  # ---- names back
  constructs <- c(n$cname, b$int_names)
  lv_lname <- unname(b$lname[constructs])
  indicators <- c(n$all_inds, unname(unlist(b$prod)))
  ind_v <- c(unname(n$iv[n$all_inds]), names(b$prod))
  owner <- function(i) which(vapply(n$inds, function(x) i %in% x, TRUE))[1]
  # Product indicators belong to their interaction factor (one per term), in moderation order.
  terms <- mods[!duplicated(vapply(mods, function(m) ps_int_name(m$from, m$moderator), ""))]
  counts <- vapply(
    terms,
    function(m) min(length(n$inds[[match(m$from, n$cname)]]), length(n$inds[[match(m$moderator, n$cname)]])),
    1L
  )
  ind_con <- c(unname(vapply(n$all_inds, owner, 1L)) - 1L, rep(k0 - 1L + seq_along(terms), counts))
  # Between-level factors of a two-level model carry the suffix _b.
  # (cluster-level covariates of a between-level factor model: their own names)
  back <- c(
    setNames(constructs, lv_lname),
    setNames(constructs, paste0(lv_lname, "_b")),
    setNames(indicators, ind_v),
    setNames(unname(b$between_cov), names(b$between_cov))
  )
  is_lv <- function(x) x %in% c(lv_lname, paste0(lv_lname, "_b"), b$between_lv)
  # (an observed covariate is its own lavaan name: its "~1" is an intercept, not a latent mean)
  latent_names <- {
    lv <- unname(b$lname[!(b$is_cov | (b$ord_self %||% FALSE))])
    c(lv, paste0(lv, "_b"), b$between_lv)
  }
  nm <- function(x) ps_back(x, back, FALSE)

  levels2 <- !is.null(b$cluster_var)
  glab <- lavaan::lavInspect(fit, "group.label")
  # Blocks: groups, levels, or both (block = (group - 1) * 2 + level, as lavaan numbers them).
  groups <- if (levels2 && length(glab) > 1) {
    as.vector(t(outer(glab, c("Within", "Between"), paste, sep = " · ")))
  } else if (levels2) c("Within", "Between") else glab
  between_block <- function(g) levels2 && !is.null(g) && g %% 2 == 0
  group_of <- function(g) if (levels2) (g + 1) %/% 2 else g
  # Mplus TECH4: the model-implied means, covariances and correlations of the latent variables, per block.
  # (Not with multiple imputation, whose estimates are pooled; robust ML (rsem) has no lavaan covariance matrix.)
  tech4 <- if (isTRUE(b$mi)) {
    NULL
  } else {
    ps_try(ps_tech4(fit, se = !isTRUE(b$robust)), "The model-implied latent means and covariances (TECH4)")
  }
  # Ordinal indicators: the sample polychoric (and polyserial) correlations and thresholds the model is fitted
  # to (Mplus SAMPSTAT), and each pair's bivariate fit (Mplus TECH10). (Not pooled over imputations.)
  ordinal <- length(unlist(req$model$ordered)) > 0 && !isTRUE(b$mi)
  sampstat <- if (ordinal) {
    ps_try(ps_sampstat(fit), "The sample polychoric correlations (SAMPSTAT)")
  } else {
    NULL
  }
  # (TECH10 needs pairs: not with a single ordinal variable)
  tech10 <- if (ordinal && length(lavaan::lavNames(fit, "ov.ord")) >= 2) {
    ps_try(ps_tech10(fit), "The bivariate fit of the ordinal indicators (TECH10)")
  } else {
    NULL
  }
  map_group <- function(g) {
    pt <- lavaan::parTable(fit)
    pe <- lavaan::parameterEstimates(fit, standardized = TRUE, remove.nonfree = FALSE)
    multi <- "block" %in% names(pe) || "group" %in% names(pe)
    blk <- function(t) if ("block" %in% names(t)) t$block else if ("group" %in% names(t)) t$group else 1
    key <- function(t) paste(t$lhs, t$op, t$rhs, if (multi) blk(t) else 1)
    pe$free <- pt$free[match(key(pe), key(pt))]
    # Multiple imputation: pooled estimates, SEs and tests (Rubin; t with Barnard-Rubin df) and the pooled
    # standardised solution replace those of the template fit.
    if (isTRUE(b$mi)) {
      pp <- lavaan.mi::parameterEstimates.mi(env$fit_mi)
      ps <- lavaan.mi::standardizedSolution.mi(env$fit_mi)
      k3 <- function(t) paste(t$lhs, t$op, t$rhs, if ("group" %in% names(t)) t$group else 1)
      i <- match(k3(pe), k3(pp))
      j <- match(k3(pe), k3(ps))
      pe$est <- pp$est[i]
      pe$se <- pp$se[i]
      pe$z <- pp$t[i]
      pe$pvalue <- pp$pvalue[i]
      pe$std.all <- ps$est.std[j]
    }
    # Robust ML (rsem): its robust standard errors (one per free parameter, in lavaan's order) replace ML's.
    if (isTRUE(b$robust)) {
      rse <- env$robust_se$se[[1]]
      on <- !is.na(pe$free) & pe$free > 0
      pe$se[on] <- rse[pe$free[on]]
      pe$z[on] <- pe$est[on] / pe$se[on]
      pe$pvalue[on] <- 2 * stats::pnorm(-abs(pe$z[on]))
    }
    # Defined parameters (block 0) belong to the whole model: shown with every group or level.
    if (!is.null(g)) pe <- pe[blk(pe) == g | pe$op == ":=", ]
    # New parameters (Mplus NEW): their carriers' loadings, reported by name; nothing else of the carriers is shown.
    new_rows <- pe[pe$op == "=~" & ps_is_new_carrier(pe$lhs), ]
    pe <- pe[!ps_is_new_carrier(pe$lhs) & !ps_is_new_carrier(pe$rhs), ]
    # Means and intercepts: all of them with the mean structure on (a fixed marker intercept
    # included); otherwise the latent means estimated in groups after the first under scalar invariance.
    # (A two-level model always has its mean structure: the free intercepts and means are listed.)
    is_free <- !is.na(pe$free) & pe$free > 0
    reported_op <- pe$op %in% c("=~", "<~", "~", "~~", "|", ":=")
    free_scale <- pe$op == "~*~" & is_free
    shown_mean <- pe$op == "~1" & (isTRUE(b$means) | ((pe$lhs %in% lv_lname | levels2) & is_free))
    pe <- pe[reported_op | free_scale | shown_mean, ]
    est <- lapply(seq_len(nrow(pe)), function(i) {
      r <- pe[i, ]
      free <- r$free > 0
      # A composite of constructs is regressed on its components (the one-step approach): those regressions are
      # its weights, reported as a composite's are (<~; std.all the standardised weight).
      if (r$op == "~" && r$lhs %in% b$composite_hocs) r$op <- "<~"
      # (an observed variable's intercept is its construct's: the indicator's, fixed at 0, is not listed)
      if (r$op == "~1" && r$lhs %in% unname(b$obs_single)) {
        return(NULL)
      }
      kind <- if (r$op == "~*~") {
        "scale"
      } else if (r$op == "~1") {
        if (r$lhs %in% latent_names && !r$lhs %in% names(b$obs_single)) "mean" else "intercept"
      } else if (r$op == ":=") {
        "defined"
      } else if (r$op == "|") {
        "threshold"
      } else if (r$op == "<~") {
        if (free) "weight" else "fixed-weight"
      } else if (r$op == "=~") {
        if (!free) "fixed-loading" else if (is_lv(r$rhs)) "hoLoading" else "loading"
      } else if (r$op == "~") {
        "regression"
      } else if (is_lv(r$lhs) && is_lv(r$rhs)) {
        if (free) "lvcov" else "fixed"
      }
      # Fixed error variances are reported for single indicators with a known reliability only (others are 0).
      else if (!free) {
        if (r$op == "~~" && r$lhs == r$rhs && r$lhs %in% b$rel_inds) "residual" else NA_character_
      } else if (r$lhs == r$rhs) "residual" else "rescov"
      if (is.na(kind)) {
        return(NULL)
      }
      if (r$op == ":=") {
        return(list(
          kind = kind, lhs = r$lhs, op = r$op, rhs = r$rhs, est = r$est, se = if (is.na(r$se)) NULL else r$se,
          z = if (is.na(r$z)) NULL else r$z, p = if (is.na(r$pvalue)) NULL else r$pvalue, std = r$std.all
        ))
      }
      # (a threshold is the variable's, also where the variable stands for its construct: an ordinal mediator)
      list(
        kind = kind,
        lhs = if (r$op == "|" && r$lhs %in% ind_v) indicators[match(r$lhs, ind_v)] else nm(r$lhs),
        op = r$op,
        rhs = if (r$op %in% c("|", "~1")) r$rhs else nm(r$rhs),
        est = r$est,
        label = if (isTRUE(nzchar(r$label)) && !startsWith(r$label, ".")) r$label else NULL,
        se = if (!free || is.na(r$se)) NULL else r$se,
        z = if (!free || is.na(r$z)) NULL else r$z,
        p = if (!free || is.na(r$pvalue)) NULL else r$pvalue,
        std = r$std.all,
        index = if (free) r$free - 1L else NULL
      )
    })
    est <- Filter(Negate(is.null), est)
    est <- c(est, lapply(seq_len(nrow(new_rows)), function(i) {
      r <- new_rows[i, ]
      list(
        kind = "new", lhs = r$label, op = ":=", rhs = "", est = r$est, se = if (is.na(r$se)) NULL else r$se,
        z = if (is.na(r$z)) NULL else r$z, p = if (is.na(r$pvalue)) NULL else r$pvalue, std = NULL
      )
    }))

    K <- length(constructs)
    stdB <- matrix(0, K, K)
    has <- matrix(FALSE, K, K)
    for (e in est) {
      if (e$kind == "regression") {
        f <- match(e$rhs, constructs)
        t <- match(e$lhs, constructs)
        stdB[f, t] <- e$std
        has[f, t] <- TRUE
      }
    }
    total <- solve(diag(K) - stdB) - diag(K)
    std_load <- vapply(seq_along(indicators), function(i) {
      e <- Filter(function(x) x$op == "=~" && x$rhs == indicators[i] && x$lhs == constructs[ind_con[i] + 1], est)
      if (length(e)) e[[1]]$std else 1
    }, 0)
    # Composites: the loading of an indicator is its correlation with the composite, from the implied
    # covariance matrix (lavaan's cor.all leaves these out): (Sigma w)_i / sqrt(Sigma_ii w'Sigma w).
    if (length(b$composites)) {
      sig <- lavaan::lavInspect(fit, "cov.ov")
      if (!is.null(g) && is.list(sig)) sig <- sig[[g]]
      for (cn in b$composites) {
        j <- match(cn, constructs)
        at <- which(ind_con == j - 1)
        w <- vapply(at, function(i) {
          e <- Filter(function(x) x$op == "<~" && x$lhs == cn && x$rhs == indicators[i], est)
          e[[1]]$est
        }, 0)
        S <- sig[ind_v[at], ind_v[at], drop = FALSE]
        std_load[at] <- as.vector(S %*% w) / sqrt(diag(S) * as.numeric(t(w) %*% S %*% w))
      }
    }
    r2 <- lavaan::lavInspect(fit, "r2")
    if (!is.null(g)) r2 <- r2[[g]]
    # Multiple imputation: R² = 1 - the pooled standardised residual variance.
    if (isTRUE(b$mi)) {
      rv <- pe[pe$op == "~~" & pe$lhs == pe$rhs & pe$lhs %in% names(r2), ]
      r2[rv$lhs] <- 1 - rv$std.all
    }
    comp_ind <- ind_con %in% (match(b$composites, constructs) - 1L)
    # Composite indicators have no error term (their R² is undefined).
    r2_ind <- vapply(
      seq_along(ind_v),
      function(i) if (comp_ind[i]) NA_real_ else if (ind_v[i] %in% names(r2)) unname(r2[[ind_v[i]]]) else 1,
      0
    )
    endo <- vapply(
      seq_len(K),
      function(j) any(has[, j]) || any(vapply(comps, function(cc) constructs[j] %in% cc, TRUE)),
      TRUE
    )
    # Between clusters the factors are *_b (or absent in a saturated between model).
    lvn <- if (between_block(g)) paste0(lv_lname, "_b") else lv_lname
    r2_con <- lapply(seq_len(K), function(j) if (endo[j] && lvn[j] %in% names(r2)) unname(r2[[lvn[j]]]) else NULL)
    call <- ps_cor_without_carriers(fit, "cor.all")
    if (!is.null(g)) call <- call[[g]]
    lvcor <- matrix(NA_real_, K, K, dimnames = list(lvn, lvn))
    have <- intersect(lvn, rownames(call))
    lvcor[have, have] <- call[have, have]
    if (isTRUE(b$mi)) {
      # The pooled standardised factor covariances (correlations).
      cv <- pe[pe$op == "~~" & pe$lhs != pe$rhs & pe$lhs %in% have & pe$rhs %in% have, ]
      for (r in seq_len(nrow(cv))) lvcor[cv$lhs[r], cv$rhs[r]] <- lvcor[cv$rhs[r], cv$lhs[r]] <- cv$std.all[r]
    }
    # semTools::compRelSEM: model-based omega (correlated errors and ordinal indicators accounted for)
    # and coefficient alpha, of each first-order factor's indicator sum; one value per group.
    # (Not for two-level models, whose reliability is level-specific.)
    # (Multiple imputation: semTools pools them over the imputed data sets.)
    rfit <- if (isTRUE(b$mi)) env$fit_mi else fit
    # (Not with composites in the model: compRelSEM then misreads the factors' true-score variance.)
    no_rel <- levels2 || length(b$composites) > 0
    # (Reliability is of factors with two or more indicators: none, as in a path model of observed variables, then none.)
    pt_rel <- lavaan::parTable(fit)
    if (!any(table(pt_rel$lhs[pt_rel$op == "=~" & pt_rel$lhs %in% unname(b$lname[!b$is_cov])]) >= 2)) {
      no_rel <- TRUE
    }
    # (a growth curve: every factor measured by two or more observed variables has all its loadings fixed, its
    #  intercept and slope; they measure nothing, and semTools fails on them, e.g. with multiple imputation)
    ld_rel <- pt_rel[pt_rel$op == "=~" & !(pt_rel$rhs %in% pt_rel$lhs[pt_rel$op == "=~"]), ]
    measured <- names(which(table(ld_rel$lhs) >= 2))
    if (length(measured) && !any(ld_rel$free[ld_rel$lhs %in% measured] > 0)) no_rel <- TRUE
    # semTools's compRelSEM fails on models with observed covariates (lavaan's fixed.x): omega and alpha
    # then come from the factors' measurement model alone (their CFA on the same data, estimator and
    # options, through update()), which is where reliability is assessed anyway.
    if (!no_rel && any(b$is_cov) && !isTRUE(b$mi)) {
      rfit <- ps_try(
        {
          pt <- lavaan::parTable(fit)
          if ("group" %in% names(pt)) pt <- pt[pt$group <= 1, ]
          # (first-order factors only: a higher-order factor measured by them is not identified on its own)
          facs <- unique(pt$lhs[pt$op == "=~" & pt$lhs %in% unname(b$lname[!b$is_cov]) & !(pt$rhs %in% lv_lname)])
          term <- function(r) if (r$free == 0 && !is.na(r$ustart)) sprintf("%s*%s", format(r$ustart), r$rhs) else r$rhs
          lines <- vapply(facs, function(f) {
            rows <- pt[pt$op == "=~" & pt$lhs == f, ]
            paste(f, "=~", paste(vapply(seq_len(nrow(rows)), function(i) term(rows[i, ]), ""), collapse = " + "))
          }, "")
          # (factors of an ESEM block stay a rotated block: written out as plain factors their cross-loadings are not identified)
          for (bi in seq_along(b$esem_blocks)) {
            bf <- intersect(unname(b$lname[b$esem_blocks[[bi]]]), facs)
            if (!length(bf)) next
            lines <- c(
              lines[!facs %in% bf],
              sprintf(
                "%s =~ %s",
                paste(sprintf("efa(\"b%d\")*%s", bi, bf), collapse = " + "),
                paste(unique(pt$rhs[pt$op == "=~" & pt$lhs %in% bf]), collapse = " + ")
              )
            )
            facs <- c(facs[!facs %in% bf], bf)
          }
          inds <- pt$rhs[pt$op == "=~" & pt$lhs %in% facs]
          fixed <- pt[pt$op == "~~" & pt$lhs == pt$rhs & pt$free == 0 & !is.na(pt$ustart) & pt$lhs %in% inds, ]
          # (an ordinal indicator's residual variance is not a parameter under the delta parameterisation)
          if (!identical(lavaan::lavInspect(fit, "options")$parameterization, "theta")) {
            fixed <- fixed[!fixed$lhs %in% lavaan::lavNames(fit, "ov.ord"), ]
          }
          if (nrow(fixed)) {
            lines <- c(lines, sprintf("%s ~~ %s*%s", fixed$lhs, format(fixed$ustart), fixed$rhs))
          }
          # (the original call with the measurement model only, evaluated where its data live; a NACOV
          #  matrix covers the full model's variables, and omega needs point estimates only: plain ML then)
          cl <- fit@call
          cl$model <- paste(lines, collapse = "\n")
          if (!is.null(cl$NACOV)) {
            cl$NACOV <- NULL
            cl$estimator <- "ML"
          }
          eval(cl, envir = env)
        },
        "The factors' measurement model, for omega and alpha (lavaan)"
      )
      if (is.null(rfit)) no_rel <- TRUE
    }
    omega <- if (no_rel) {
      NULL
    } else {
      ps_try(semTools::compRelSEM(rfit), "Model-based reliability (omega, semTools::compRelSEM)")
    }
    # (Ordinal indicators: semTools puts omega on the observed ordinal scale (Green & Yang 2009) but refuses
    #  alpha there; alpha then comes from the polychoric correlations, on the latent-response scale: the
    #  ordinal alpha of Zumbo, Gadermann & Zeisser 2007.)
    alpha <- if (no_rel) {
      NULL
    } else {
      ps_try(
        semTools::compRelSEM(rfit, tau.eq = TRUE, ord.scale = !length(unlist(req$model$ordered))),
        "Coefficient alpha (semTools::compRelSEM)"
      )
    }
    # The reliability of the sum of all the factors' indicators under the model (EQS's "reliability coefficient
    # rho", Raykov & Marcoulides 2006, ch. 4): semTools's total omega, with two or more factors.
    # (semTools has no total score of categorical and continuous indicators together: none then)
    mixed_scales <- !no_rel && local({
      ord <- lavaan::lavNames(rfit, "ov.ord")
      length(ord) > 0 && length(setdiff(lavaan::lavNames(rfit, "ov.ind"), ord)) > 0
    })
    omega_total <- if (no_rel || length(measured) < 2 || mixed_scales) {
      NULL
    } else {
      ps_try(
        semTools::compRelSEM(rfit, return.total = TRUE),
        "Reliability of the total score (omega, semTools::compRelSEM)"
      )
    }
    per_group <- function(x, name) {
      # (semTools returns a list per group, or for one group a named vector: a lavaan.vector in semTools 0.5-7)
      v <- if (is.list(x)) {
        x[[name]]
      } else if (is.numeric(x) && !is.null(names(x)) && name %in% names(x)) {
        x[[name]]
      } else {
        NULL
      }
      if (is.null(v)) {
        return(NULL)
      }
      v <- as.numeric(unclass(v))
      if (length(v) > 1) v[if (is.null(g)) 1 else group_of(g)] else v
    }
    rel <- lapply(seq_len(K), function(j) {
      l <- std_load[ind_con == j - 1]
      if (!length(l) || (j <= k0 && length(comps[[j]])) || constructs[j] %in% b$composites) {
        return(list(cr = NULL, ave = NULL))
      }
      list(
        cr = sum(l)^2 / (sum(l)^2 + sum(1 - l^2)),
        ave = mean(l^2),
        omega = per_group(omega, lv_lname[j]),
        alpha = per_group(alpha, lv_lname[j])
      )
    })
    # How well scores stand in for each factor (src/engine/proxy.ts; one group, one level, no imputations).
    proxies <- if (is.null(g) && !levels2 && !isTRUE(b$mi)) {
      ps_try(ps_cb_proxies(fit, lv_lname), "Factor determinacy")
    }
    bifactor <- if (isTRUE(b$bifactor)) lapply(b$esem_blocks, function(fs) ps_try(ps_bifactor(fit, g, b, fs), "Bifactor indices (ECV, omega hierarchical)"))
    rr <- if (isTRUE(b$mi)) {
      lavaan.mi::lavResiduals.mi(env$fit_mi, type = "cor.bollen")
    } else if (isTRUE(req$missing %in% c("twostage", "robusttwostage"))) {
      ps_cor_residuals(fit)
    } else {
      lavaan::lavResiduals(fit, type = "cor.bollen", summary = FALSE)
    }
    # (a two-level model's between level lacks the within-only variables: their rows stay NA)
    r0 <- if (is.null(g)) rr$cov else rr[[g]]$cov
    res <- matrix(NA_real_, length(ind_v), length(ind_v), dimnames = list(ind_v, ind_v))
    have_r <- intersect(ind_v, rownames(r0))
    res[have_r, have_r] <- r0[have_r, have_r]
    gdata <- if (is.null(g) || b$matrix_input || is.null(b$group_var)) {
      env$data
    } else {
      env$data[as.character(env$data[[b$group_var]]) == glab[group_of(g)], , drop = FALSE]
    }
    # HTMT on the measurement blocks (semTools), classic and HTMT2.
    htmt <- function(two) {
      out <- matrix(NA_real_, K, K)
      # (constructs with two or more indicators, other than covariates and composites)
      in_htmt <- function(j) sum(ind_con == j - 1) >= 2 && !(j <= k0 && b$is_cov[j]) && !constructs[j] %in% b$composites
      blocks <- which(vapply(seq_len(K), in_htmt, TRUE))
      if (length(blocks) < 2) {
        return(out)
      }
      if (!requireNamespace("semTools", quietly = TRUE)) {
        ps_note("HTMT could not be computed: the R package semTools is not installed.")
        return(out)
      }
      hm <- paste(
        vapply(blocks, function(j) paste(lv_lname[j], "=~", paste(ind_v[ind_con == j - 1], collapse = " + ")), ""),
        collapse = "\n"
      )
      h <- ps_try((if (isTRUE(b$survey)) {
        # A survey design: the design-based covariance matrix the model was fitted to
        semTools::htmt(hm, sample.cov = env$S, htmt2 = two)
      } else if (b$matrix_input) {
        group_cov <- if (is.list(b$inputs$S)) b$inputs$S[[group_of(g)]] else b$inputs$S
        semTools::htmt(hm, sample.cov = group_cov, htmt2 = two)
      } else if (isTRUE(b$mi)) {
        # Multiple imputation: the average over the imputed data sets.
        Reduce(`+`, lapply(seq_along(env$imp), function(k) {
          dk <- env$imp[[k]]
          if (!is.null(g) && !is.null(b$group_var)) {
            dk <- dk[as.character(dk[[b$group_var]]) == glab[group_of(g)], , drop = FALSE]
          }
          semTools::htmt(hm, data = dk, htmt2 = two)
        })) / length(env$imp)
      } else {
        semTools::htmt(hm, data = gdata, htmt2 = two)
      }), if (two) "HTMT2 (semTools::htmt)" else "HTMT (semTools::htmt)")
      if (is.null(h)) {
        return(out)
      }
      for (a in seq_along(blocks)) for (c in seq_along(blocks)) out[blocks[a], blocks[c]] <- h[lv_lname[blocks[a]], lv_lname[blocks[c]]]
      out
    }
    fm <- if (isTRUE(b$mi)) {
      lavaan::fitMeasures(env$fit_mi)
    } else if (exists("fit_baseline", envir = env, inherits = FALSE)) {
      lavaan::fitMeasures(fit, baseline.model = env$fit_baseline, fm.args = ps_cb_fm_args(req))
    } else {
      lavaan::fitMeasures(fit, fm.args = ps_cb_fm_args(req))
    }
    if (!isTRUE(b$mi)) fm <- ps_cb_mplus_srmr(fm, fit, req)
    fm <- ps_cb_srmr_nomean(fm, fit, req)
    if (!isTRUE(b$mi)) fm <- ps_cb_rls(fm, fit, req)
    if (!isTRUE(b$mi)) fm <- ps_try(ps_cb_ts_residual(fm, fit, env$data), "Residual-based statistic of the two-stage approach") %||% fm
    if (!isTRUE(b$mi)) fm <- ps_cb_eqs_ic(fm, fit)
    # The sandwich over the strata with FIML: lavaan's robust CFI, TLI and RMSEA (Savalei's FIML correction) are
    # computed afresh from unstratified pieces, so they are left out; the scaled ones (Mplus's) use the strata.
    if (isTRUE(b$strata_sandwich) && isTRUE(fit@Options$missing %in% c("ml", "ml.x"))) {
      unstratified <- grep("\\.robust$", names(fm), value = TRUE)
      if (length(unstratified)) {
        fm <- fm[setdiff(names(fm), unstratified)]
        ps_note("With FIML and the sandwich over the strata the robust CFI, TLI and RMSEA are not given (lavaan computes them without the strata); the scaled ones, as Mplus reports them, use the strata.")
      }
    }
    # Robust ML (rsem): the rescaled statistic TRML takes the place of the scaled chi-square.
    if (isTRUE(b$robust)) {
      t <- env$robust_fit$TRML[[1]]
      fm[c("chisq.scaled", "df.scaled", "pvalue.scaled")] <- c(t[["Statistic"]], t[["df"]], t[["p-value"]])
    }
    if (!isTRUE(b$mi) && !isTRUE(b$robust)) {
      shift <- ps_try(ps_cb_shift(fit, req), "The shift parameter of the scaled test")
      if (!is.null(shift)) fm["chisq.shift.parameter"] <- shift
    }
    fmv <- as.list(fm[intersect(PS_CB_FIT_MEASURES, names(fm))])
    vc <- if (isTRUE(b$robust)) {
      unname(env$robust_se$vcov[[1]])
    } else if (isTRUE(b$mi)) {
      if (is.null(env$vcov_mi)) NULL else unname(unclass(env$vcov_mi))
    } else {
      ps_try(
        unclass(lavaan::lavInspect(fit, "vcov")),
        "The covariance matrix of the estimates (lavInspect vcov; used for Monte Carlo intervals)"
      )
    }
    n_in <- if (b$matrix_input) sum(b$inputs$N) else nrow(b$inputs$data)

    list(
      estimator = req$estimator,
      # How the standard errors were computed (lavaan's se option): standard, robust, cluster-robust, bootstrap.
      seType = as.character(fit@Options$se %||% "standard"),
      # Between clusters, n is the number of clusters.
      # (a pooled within-group matrix: the number of cases, not the N - G + 1 lavaan was given)
      n = if (!is.null(b$inputs$G)) {
        b$inputs$N
      } else if (is.null(g)) {
        lavaan::lavInspect(fit, "nobs")
      } else if (between_block(g)) {
        ps_per_group(lavaan::lavInspect(fit, "nclusters"), group_of(g))
      } else {
        lavaan::lavInspect(fit, "nobs")[group_of(g)]
      },
      iterations = lavaan::lavInspect(fit, "iterations"), converged = lavaan::lavInspect(fit, "converged"),
      constructs = I(constructs),
      indicators = lapply(seq_along(indicators), function(i) list(name = indicators[i], construct = ind_con[i])),
      estimates = est, fit = lapply(fmv, as.numeric),
      r2Indicators = unname(r2_ind), r2Constructs = r2_con, stdLoadings = std_load,
      stdPaths = stdB, hasPath = has, stdTotal = total, stdIndirect = total - stdB,
      lvCor = unname(lvcor), reliability = rel, omegaTotal = per_group(omega_total, ".TOTAL."),
      proxies = proxies, residualCor = unname(res),
      bifactor = Filter(Negate(is.null), bifactor),
      tech4 = if (!is.null(tech4)) {
        t4 <- tech4[[g %||% 1]]
        t4$names <- nm(t4$names)
        t4
      },
      sampleCor = if (!is.null(sampstat)) {
        s <- sampstat[[g %||% 1]]
        s$names <- nm(s$names)
        s$thresholds$variable <- nm(s$thresholds$variable)
        s
      },
      tech10 = if (!is.null(tech10)) {
        t <- tech10[[g %||% 1]]
        t$lhs <- nm(t$lhs)
        t$rhs <- nm(t$rhs)
        t
      },
      htmt = htmt(FALSE), htmt2 = htmt(TRUE), vcov = if (is.null(vc)) NULL else unname(vc),
      moderations = lapply(
        seq_along(mods),
        function(q) list(from = mods[[q]]$from, moderator = mods[[q]]$moderator, to = mods[[q]]$to, construct = k0 + match(ps_int_name(mods[[q]]$from, mods[[q]]$moderator), b$int_names) - 1L)
      ),
      wald = lapply(seq_along(env$wald), function(i) {
        list(
          name = req$model$waldTests[[i]]$name, stat = unname(env$wald[[i]]$stat),
          df = unname(env$wald[[i]]$df), p = unname(env$wald[[i]]$p.value)
        )
      }),
      warnings = env$.warnings, droppedRows = n_in - sum(lavaan::lavInspect(fit, "nobs")),
      c2 = if (isTRUE(req$model$lisrelC2)) ps_cb_c2(fit),
      amos = if (isTRUE(req$model$amosCmin)) ps_cb_amos(fit),
      gfi = ps_try(ps_cb_gfi(fit, if (!is.null(g)) group_of(g)), "Jöreskog and Sörbom's GFI and AGFI"),
      engine = ps_engine("lavaan")
    )
  }
  out <- if (length(groups) > 1) {
    per <- lapply(seq_along(groups), map_group)
    # ICCs: of the (first) group's data when there are groups as well.
    icc <- if (levels2) {
      x <- lavaan::lavInspect(fit, "icc")
      if (is.list(x)) x[[1]] else x
    } else {
      NULL
    }
    c(per[[1]], list(groups = list(
      labels = as.character(groups),
      results = per,
      score = if (levels2 || isTRUE(b$mi)) list() else ps_cb_score(fit, back),
      chisq = if (levels2 || isTRUE(b$mi)) NULL else ps_cb_group_chisq(fit, req),
      levels = levels2,
      icc = if (levels2) as.list(setNames(as.numeric(icc), nm(names(icc)))) else NULL
    )))
  } else {
    map_group(NULL)
  }
  # (MLM with the test statistic as Mplus's: Mplus's modification indices, ps_cb_modindices)
  mplus_mi <- !isTRUE(b$mi) && identical(req$model$mimic, "Mplus") && identical(req$estimator, "MLM") &&
    !ordinal
  mi <- ps_cb_modindices(if (isTRUE(b$mi)) env$fit_mi else fit, back, groups, mplus_scaled = mplus_mi)
  out$modindices <- mi$items
  out$modindicesError <- mi$error
  out$modindicesNote <- mi$note
  # The "Diagnose misfit" panel (misfit.R): one lavaan fit of a single-level model, ML-type or WLS-type.
  misfit_ok <- !isTRUE(b$mi) && !levels2 && !isTRUE(b$robust) && !isTRUE(req$missing %in% c("twostage", "robusttwostage"))
  if (misfit_ok) out$misfit <- ps_cb_misfit(fit, back, groups, mi_all = mi$full, mi_error = mi$error)
  # The admissibility check's matrices (R/admissibility.R); not for pooled imputations, whose template fit
  # is one imputed data set.
  if (!isTRUE(b$mi)) {
    out$admissibility <- ps_try(ps_cb_admissibility(fit, back, groups), "The admissibility check")
  }
  if (isTRUE(b$mi)) out$imputations <- length(env$imp)
  # Robust ML (rsem): each analysed case's weight (below 1: down-weighted as atypical).
  if (isTRUE(b$robust)) out$caseWeights <- list(rows = env$case_row, weights = env$case_weight)
  ps_json(out)
}

#' (a placeholder guard: the baseline is not refitted with a NACOV matrix of several groups, which cannot arise)
matrix_groups_nacov <- function(inputs) is.list(inputs$S) && !is.null(inputs$NACOV)

#' One group's value of a per-group lavInspect result (a plain number with one group).
#' How well scores stand in for each factor (src/engine/proxy.ts): the factor score determinacy
#' rho = sqrt([Phi Lambda' Sigma^-1 Lambda Phi]_kk / Phi_kk) (what lavaan's fs.determinacy gives, here from the
#' model-implied Sigma, so a fit to summary statistics has it too), Guttman's minimum correlation 2 rho^2 - 1, and the
#' correlation of the sum of the factor's standardised indicators (divided by their model-implied standard deviations)
#' with the factor. One entry per construct (lavaan names `lv`), NULL for one with fewer than two indicators or that
#' is not a factor of lavaan's Lambda (an observed variable in the structural part).
ps_cb_proxies <- function(fit, lv) {
  L <- lavaan::lavInspect(fit, "est")[["lambda"]]
  Phi <- lavaan::lavInspect(fit, "cov.lv")
  Sigma <- lavaan::lavInspect(fit, "implied")[["cov"]]
  # (under conditional.x lavaan's implied moments are given the covariates: no cov, and $cov matched cov.x, the
  # covariates' own matrix, so the factors had no indicators and no determinacy. The model-implied covariance matrix
  # of the indicators and factors together, cov.all, has both blocks as without conditional.x.)
  if (is.null(Sigma)) {
    Phi <- Sigma <- lavaan::lavInspect(fit, "cov.all")
  }
  if (!is.matrix(L) || !is.matrix(Phi) || !is.matrix(Sigma)) return(lapply(lv, function(f) NULL))
  # (only the factors and indicators all three matrices name)
  lvs <- intersect(colnames(L), rownames(Phi))
  ov <- intersect(rownames(L), rownames(Sigma))
  L <- L[ov, lvs, drop = FALSE]
  Phi <- Phi[lvs, lvs, drop = FALSE]
  Sigma <- Sigma[ov, ov, drop = FALSE]
  Si <- tryCatch(solve(Sigma), error = function(e) NULL)
  LP <- L %*% Phi
  lapply(lv, function(f) {
    if (is.null(Si) || !(f %in% lvs) || sum(L[, f] != 0) < 2 || !(Phi[f, f] > 0)) {
      return(NULL)
    }
    rho <- sqrt(drop(t(LP[, f]) %*% Si %*% LP[, f]) / Phi[f, f])
    w <- ifelse(L[, f] != 0, 1 / sqrt(diag(Sigma)), 0)
    list(
      determinacy = rho,
      guttman = 2 * rho^2 - 1,
      sumScore = sum(w * LP[, f]) / sqrt(drop(t(w) %*% Sigma %*% w) * Phi[f, f])
    )
  })
}

ps_per_group <- function(x, g) if (is.list(x)) x[[g]] else if (length(x) >= g) x[[g]] else x[[1]]

#' Every modification index (lavaan::modindices), largest first, in the app's names:
#' list(items, error), where error says why lavaan could not compute them (not the same as an empty list).
#' `mplus_scaled`: MLM with the test statistic as Mplus's (model$mimic = "Mplus"). Mplus prints the ML score test
#' divided by the model's scaling correction factor, with the ML expected parameter changes (Byrne 2012, Table 6.3:
#' 40.137 / 1.117 = 35.930); lavaan's modindices() of the MLM fit is neither. The table is then computed so; `full`
#' (the Diagnose misfit panel's table) stays lavaan's.
# LISREL 8's normal-theory weighted least squares chi-square, C2 = n/2 tr[((S - Sigma) Sigma^-1)^2] (Browne 1974;
# lavaan's test = "browne.residual.nt.model"), with n the chi-square's multiplier (N - 1 with the Wishart likelihood);
# the indices from it are derived in TypeScript (lisrelC2Indices), as for the built-in engine.
ps_cb_c2 <- function(fit) {
  if (lavaan::lavInspect(fit, "ngroups") != 1L || lavaan::lavInspect(fit, "meanstructure")) {
    stop("LISREL's normal-theory WLS chi-square (C2) is reported for a single group without a mean structure.")
  }
  S <- lavaan::lavInspect(fit, "sampstat")$cov
  Sigma <- lavaan::lavInspect(fit, "implied")$cov
  nobs <- lavaan::lavInspect(fit, "nobs")
  n <- if (identical(fit@Options$likelihood, "wishart")) nobs - 1 else nobs
  R <- (S - Sigma) %*% solve(Sigma)
  list(stat = n / 2 * sum(diag(R %*% R)), n = n)
}

#' Amos's minimum discrepancy (IBM SPSS Amos User Guide, Example 16 and Appendix B): Amos fits the maximum-likelihood
#' covariance matrix, as lavaan's normal likelihood, and reports C = (N - G) F where lavaan's chi-square is N F. The
#' cases and groups; the indices are derived in TypeScript (amosCminIndices), as for the built-in engine.
ps_cb_amos <- function(fit) {
  opt <- lavaan::lavInspect(fit, "options")
  scaled <- c("satorra.bentler", "yuan.bentler", "yuan.bentler.mplus", "mean.var.adjusted", "scaled.shifted", "bollen.stine")
  if (!identical(opt$estimator, "ML") || !("standard" %in% opt$test) || any(opt$test %in% scaled)) {
    stop("Amos's minimum discrepancy (CMIN) is reported with ML and its standard test.")
  }
  if (identical(opt$likelihood, "wishart")) {
    stop("Amos's CMIN is for the maximum-likelihood fit with N: choose \"N (lavaan, Mplus)\" under Sample size in chi-square.")
  }
  if (!(opt$missing %in% c("listwise", "default")) || lavaan::lavInspect(fit, "nlevels") > 1L) {
    stop("Amos's CMIN is reported for complete data (no FIML) and one level.")
  }
  list(cases = sum(unlist(lavaan::lavInspect(fit, "nobs"))), groups = lavaan::lavInspect(fit, "ngroups"))
}

#' Jöreskog and Sörbom's goodness-of-fit index as LISREL computes it for each group (Bollen 1989, pp. 276-277;
#' Table 8.4), from the sample covariance matrix S and the model-implied one: ML 1 - tr[(Sigma^-1 S - I)^2] /
#' tr[(Sigma^-1 S)^2]; GLS 1 - tr[(I - S^-1 Sigma)^2] / p; ULS 1 - tr[(S - Sigma)^2] / tr(S^2). AGFI (one group)
#' 1 - p (p + 1) / (2 df) (1 - GFI). Covariance structures only: none with a mean structure, ordinal indicators
#' or two levels. (lavaan 0.7.3's own gfi is 1 for models with residual covariances, so it is not used.)
#' `g`: with groups, the group whose GFI is reported (LISREL gives each group's; AGFI only for one group).
ps_cb_gfi <- function(fit, g = NULL) {
  if (isTRUE(lavaan::lavInspect(fit, "categorical")) || isTRUE(lavaan::lavInspect(fit, "meanstructure")) ||
    lavaan::lavInspect(fit, "nlevels") > 1L || !isTRUE(lavaan::lavInspect(fit, "converged"))) {
    return(NULL)
  }
  est <- lavaan::lavInspect(fit, "options")$estimator
  if (!est %in% c("ML", "GLS", "ULS")) {
    return(NULL)
  }
  S <- lavaan::lavTech(fit, "sampstat")
  Sig <- lavaan::lavTech(fit, "implied")
  tr <- function(A) sum(diag(A))
  gfi <- vapply(seq_along(S), function(g) {
    s <- S[[g]]$cov
    m <- Sig[[g]]$cov
    p <- nrow(s)
    I <- diag(p)
    switch(est,
      ML = {
        A <- solve(m, s)
        1 - tr((A - I) %*% (A - I)) / tr(A %*% A)
      },
      GLS = {
        A <- I - solve(s, m)
        1 - tr(A %*% A) / p
      },
      ULS = 1 - tr((s - m) %*% (s - m)) / tr(s %*% s)
    )
  }, 0)
  if (length(gfi) > 1) {
    return(if (is.null(g)) NULL else list(gfi = unname(gfi[[g]])))
  }
  df <- unname(lavaan::fitMeasures(fit, "df"))
  p <- nrow(S[[1]]$cov)
  list(gfi = unname(gfi[[1]]), agfi = if (df > 0) 1 - p * (p + 1) / (2 * df) * (1 - gfi[[1]]))
}

ps_cb_modindices <- function(fit, back, groups, mplus_scaled = FALSE) {
  err <- NULL
  # (the whole table of a lavaan fit, for the Diagnose misfit panel)
  full <- NULL
  # lavaan's modindices() ignores equality constraints and warns about it on every call: the table's
  # footnote says so instead (the score test under Groups covers the constraints themselves).
  constrained <- !inherits(fit, "lavaan.mi") && any(lavaan::parTable(fit)$op == "==")
  note <- if (constrained) {
    "lavaan computes these ignoring the model's equality constraints (equal labels or invariance): read them with that in mind; the score test under Groups assesses releasing a constraint."
  } else {
    NULL
  }
  # (lavaan.mi's pooled modification indices for multiply imputed data)
  mi <- tryCatch(
    if (inherits(fit, "lavaan.mi")) {
      x <- lavaan.mi::modindices.mi(fit)
      x <- x[!is.na(x$mi), ]
      x[order(-x$mi), ]
    } else {
      # Every fixed parameter's index (lavaan's default, minimum 0), largest first: the
      # results table filters them by the minimum the user sets (3.84 by default).
      mod <- function(f) {
        withCallingHandlers(lavaan::modindices(f),
          warning = function(w) if (grepl("ignores equality constraints", conditionMessage(w))) invokeRestart("muffleWarning")
        )
      }
      full <- tryCatch(mod(fit), error = function(e) {
        # lavaan 0.7's modindices() rebuilds the data without the NACOV a covariance-matrix fit was given
        # (MLM / MLMV), and stops. The indices are score tests of the ML estimates, the same with
        # standard errors: computed so, from the same fit.
        if (!grepl("requires full data or a user-provided NACOV", conditionMessage(e))) stop(e)
        plain <- fit
        plain@Options$se <- "standard"
        plain@Options$test <- "standard"
        mod(plain)
      })
      x <- full
      if (mplus_scaled) {
        # (the ML estimates' score tests: the same fit with standard errors, the standard test and the
        # model-implied h1 information; then each divided by the scaling correction factor)
        plain <- fit
        plain@Options$se <- "standard"
        plain@Options$test <- "standard"
        plain@Options$h1.information <- c("structured", "structured")
        c0 <- unname(lavaan::fitMeasures(fit, "chisq.scaling.factor"))
        if (!is.finite(c0) || c0 <= 0) stop("The scaling correction factor is not available.")
        x <- mod(plain)
        x$mi <- x$mi / c0
        note <- paste(c(note, sprintf(
          "As Mplus with MLM: each index is the maximum-likelihood one divided by the model's scaling correction factor (%.3f), and the expected parameter changes are the maximum-likelihood ones.", c0
        )), collapse = " ")
      }
      x <- x[order(x$mi, decreasing = TRUE), ]
      x[!is.na(x$mi), ]
    },
    error = function(e) {
      err <<- ps_comment(trimws(gsub("\\s+", " ", sub("^lavaan->modindices\\(\\):", "", conditionMessage(e)))))
      NULL
    }
  )
  if (!is.null(err)) {
    return(list(items = list(), error = err))
  }
  # (the factors that carry new parameters are no part of the model as drawn: none of their indices)
  drop_carriers <- function(x) if (is.null(x)) x else x[!ps_is_new_carrier(x$lhs) & !ps_is_new_carrier(x$rhs), ]
  mi <- drop_carriers(mi)
  full <- drop_carriers(full)
  if (is.null(mi) || !nrow(mi)) {
    return(list(items = list(), error = NULL, note = note, full = full))
  }
  mi <- mi[mi$op %in% c("=~", "~", "~~"), ]
  list(items = lapply(seq_len(nrow(mi)), function(i) {
    list(
      lhs = ps_back(mi$lhs[i], back), op = mi$op[i], rhs = ps_back(mi$rhs[i], back), mi = mi$mi[i], epc = mi$epc[i],
      sepc = mi$sepc.all[i], group = if (length(groups) > 1 && "block" %in% names(mi)) {
        as.character(groups[mi$block[i]])
      } else if (length(groups) > 1 && "group" %in% names(mi)) as.character(groups[mi$group[i]]) else NULL
    )
  }), error = NULL, note = note, full = full)
}

#' Score tests of releasing each equality constraint (lavaan::lavTestScore): which across-group
#' equality is worst (partial invariance).
ps_cb_score <- function(fit, back) {
  # (Only with equality constraints across groups: without them there is nothing to release.)
  if (!any(lavaan::parTable(fit)$op == "==")) {
    return(list())
  }
  st <- ps_try(lavaan::lavTestScore(fit)$uni, "Score tests of the equality constraints (lavaan::lavTestScore)")
  if (is.null(st) || !nrow(st)) {
    return(list())
  }
  pt <- lavaan::parTable(fit)
  groups <- lavaan::lavInspect(fit, "group.label")
  # The parameter a side of a constraint names (its plabel, or the user's label), NULL when the side is an
  # expression (a non-linear constraint, e.g. v == a^2 + c^2 + e^2 setting a parameter from new parameters) or
  # names none: such constraints are not equalities of two parameters, and their score test is left out.
  what <- function(side) {
    hit <- which(pt$plabel == side & pt$op != "==")
    if (!length(hit)) hit <- which(nzchar(pt$label) & pt$label == side & pt$op != "==" & pt$op != ":=")
    if (!length(hit)) {
      return(NULL)
    }
    r <- pt[hit[1], ]
    if (ps_is_new_carrier(r$lhs)) {
      return(NULL)
    }
    list(
      param = paste(ps_back(r$lhs, back), r$op, if (r$op == "~1") "" else ps_back(r$rhs, back)),
      group = as.character(groups[r$group])
    )
  }
  out <- lapply(seq_len(nrow(st)), function(i) {
    a <- what(st$lhs[i])
    z <- what(st$rhs[i])
    if (is.null(a) || is.null(z)) {
      return(NULL)
    }
    list(param = a$param, groups = c(a$group, z$group), x2 = st$X2[i], df = st$df[i], p = st$p.value[i])
  })
  Filter(Negate(is.null), out)
}

#' Measurement invariance across groups: the model at each level (configural,
#' metric, scalar, strict), with fit and chi-square difference tests between
#' successive levels (lavaan::lavTestLRT, scaled for robust estimators).
ps_invariance <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  if (is.null(req$model$multigroup)) stop("Choose a grouping column first.")
  if (identical(req$missing, "mi")) {
    stop("The comparison of invariance levels is not available with multiple imputation; estimate each level in turn, or use FIML.")
  }
  levels <- c("configural", "metric", "scalar", "strict")
  # (ordinal indicators under delta have no residual variances to hold equal: no strict level)
  ordinal_delta <- length(intersect(unlist(req$model$ordered), unlist(lapply(req$model$constructs, function(c) c$indicators)))) &&
    !identical(req$model$parameterization, "theta")
  if (ordinal_delta) levels <- levels[1:3]
  builds <- lapply(levels, function(l) {
    r <- req
    r$model$multigroup$invariance <- l
    r$model$waldTests <- NULL
    ps_cb_build_fit(r)
  })
  b <- builds[[1]]
  call_of <- function(x) grep("^fit <- sem\\(", x$body, value = TRUE)[1]
  pre <- b$body[seq_len(match(call_of(b), b$body) - 1)]
  body <- c(
    pre, "# The model at each level of measurement invariance",
    vapply(seq_along(levels), function(i) sub("^fit <- ", sprintf("fit_%s <- ", levels[i]), call_of(builds[[i]])), ""),
    ps_converged_code(sprintf("list(%s)", paste(sprintf("%s = fit_%s", levels, levels), collapse = ", "))),
    "# Chi-square difference tests between successive levels",
    sprintf("lrt <- lavTestLRT(%s)", paste0("fit_", levels, collapse = ", "))
  )
  if (export) {
    return(ps_script(
      "Measurement invariance (lavaan)", "lavaan", b$inputs, body,
      c(
        "lrt",
        sprintf(
          "sapply(list(%s), fitMeasures, fit.measures = c(\"chisq\", \"df\", \"cfi\", \"rmsea\", \"srmr\"))",
          paste(sprintf("%s = fit_%s", levels, levels), collapse = ", ")
        )
      )
    ))
  }
  env <- ps_run(body, b$inputs)
  fits <- lapply(levels, function(l) env[[paste0("fit_", l)]])
  robust <- any(c("chisq.scaled") %in% names(lavaan::fitMeasures(fits[[1]])))
  fm <- lapply(fits, function(f) {
    m <- lavaan::fitMeasures(f)
    pick <- function(a, b) unname(if (robust && !is.na(m[b])) m[b] else m[a])
    list(
      chisq = pick("chisq", "chisq.scaled"),
      df = unname(m["df"]),
      cfi = pick("cfi", "cfi.robust"),
      rmsea = pick("rmsea", "rmsea.robust"),
      srmr = unname(m["srmr"])
    )
  })
  lrt <- env$lrt
  ps_json(list(
    robust = robust, levels = lapply(seq_along(levels), function(i) {
      c(
        list(level = levels[i]), fm[[i]],
        if (i > 1) {
          list(
            chisqDiff = unname(lrt[["Chisq diff"]][i]),
            dfDiff = unname(lrt[["Df diff"]][i]),
            p = unname(lrt[["Pr(>Chisq)"]][i]),
            cfiChange = fm[[i]]$cfi - fm[[i - 1]]$cfi,
            rmseaChange = fm[[i]]$rmsea - fm[[i - 1]]$rmsea
          )
        }
      )
    }),
    warnings = c(
      env$.warnings,
      if (ordinal_delta) {
        "No strict level: equal residual variances of ordinal indicators can be tested only with the theta parameterisation."
      }
    )
  ))
}

#' The interaction terms of a modsem model's syntax (" + a:b"), removed for the baseline model whose chi-square-based
#' fit measures are reported (the run and the exported script use the same pattern).
PS_MODSEM_INTERACTION_TERMS <- "\\s*\\+\\s*[A-Za-z0-9_.]+:[A-Za-z0-9_.]+"

#' CB-SEM with latent interactions estimated by LMS or QML (modsem): the same
#' result shape as ps_cb. LMS / QML have no chi-square for the full model; the
#' fit statistics reported are those of the model without interaction terms.
ps_cb_modsem <- function(req, b, export) {
  title <- sprintf("CB-SEM with latent interactions by %s (modsem)", toupper(b$modsem))
  if (export) {
    return(ps_script(
      title, c("modsem", "lavaan"), b$inputs, b$body,
      c(
        "summary(fit, standardized = TRUE)", "standardized_estimates(fit)",
        "# Likelihood-ratio test of the interaction terms: the model against the same model without them",
        "h0 <- estimate_h0(fit, calc.se = FALSE)", "compare_fit(est_h1 = fit, est_h0 = h0)",
        "# The fit measures PLS Studio reports: chi-square, CFI, TLI, RMSEA and SRMR of the baseline model without the",
        "# interaction terms, refitted with lavaan (as modsem advises); AIC and BIC of the interaction model itself.",
        sprintf(
          "base <- lavaan::sem(gsub(%s, \"\", model), data = data)",
          encodeString(PS_MODSEM_INTERACTION_TERMS, quote = '"')
        ),
        "fitMeasures(base, c(\"chisq\", \"df\", \"pvalue\", \"cfi\", \"tli\", \"rmsea\", \"rmsea.ci.lower\", \"rmsea.ci.upper\", \"srmr\"))",
        "fit_modsem_da(fit, chisq = FALSE)[c(\"AIC\", \"BIC\")]"
      )
    ))
  }
  env <- ps_run(b$body, b$inputs)
  fit <- env$fit
  n <- b$n
  k0 <- b$k0
  mods <- b$mods
  constructs <- c(n$cname, b$int_names)
  lv_lname <- unname(b$lname[constructs])
  indicators <- n$all_inds
  ind_v <- unname(n$iv[n$all_inds])
  owner <- function(i) which(vapply(n$inds, function(x) i %in% x, TRUE))[1]
  ind_con <- unname(vapply(n$all_inds, owner, 1L)) - 1L
  back <- ps_back_map(b, constructs)
  nm <- function(x) ps_back(x, back, FALSE)
  is_lv <- function(x) x %in% lv_lname
  pe <- modsem::parameter_estimates(fit)
  st <- modsem::standardized_estimates(fit)
  key <- function(t) paste(t$lhs, t$op, t$rhs)
  pe$std <- st$est[match(key(pe), key(st))]
  V <- ps_try(vcov(fit), "The covariance matrix of the estimates (modsem vcov)")
  vn <- if (is.null(V)) character(0) else colnames(V)
  pe <- pe[pe$op %in% c("=~", "~", "~~"), ]
  est <- lapply(seq_len(nrow(pe)), function(i) {
    r <- pe[i, ]
    free <- !is.na(r$std.error) && r$std.error > 0
    kind <- if (r$op == "=~") {
      if (free) "loading" else "fixed-loading"
    } else if (r$op == "~") {
      "regression"
    } else if (is_lv(r$lhs) && is_lv(r$rhs)) "lvcov" else if (r$lhs == r$rhs) "residual" else "rescov"
    if (r$op == "~~" && !free) {
      return(NULL)
    }
    at <- match(paste0(r$lhs, r$op, r$rhs), vn)
    list(
      kind = kind, lhs = nm(r$lhs), op = r$op, rhs = nm(r$rhs), est = r$est,
      se = if (free) r$std.error else NULL, z = if (free) r$z.value else NULL, p = if (free) r$p.value else NULL,
      std = r$std, index = if (free && !is.na(at)) at - 1L else NULL
    )
  })
  est <- Filter(Negate(is.null), est)
  K <- length(constructs)
  stdB <- matrix(0, K, K)
  has <- matrix(FALSE, K, K)
  for (e in est) {
    if (e$kind == "regression") {
      f <- match(e$rhs, constructs)
      t <- match(e$lhs, constructs)
      stdB[f, t] <- e$std
      has[f, t] <- TRUE
    }
  }
  total <- solve(diag(K) - stdB) - diag(K)
  std_load <- vapply(seq_along(indicators), function(i) {
    e <- Filter(function(x) x$op == "=~" && x$rhs == indicators[i] && x$lhs == constructs[ind_con[i] + 1], est)
    if (length(e)) e[[1]]$std else 1
  }, 0)
  # R-squared: one minus the standardised residual variance.
  std_res <- function(v) {
    r <- st[st$op == "~~" & st$lhs == v & st$rhs == v, ]
    if (nrow(r)) 1 - r$est[1] else NA_real_
  }
  r2_ind <- vapply(ind_v, std_res, 0)
  endo <- vapply(seq_len(K), function(j) any(has[, j]), TRUE)
  r2_con <- lapply(seq_len(K), function(j) if (endo[j]) std_res(lv_lname[j]) else NULL)
  lvcor <- diag(K)
  for (a in seq_len(K)) {
    for (c in seq_len(K)) {
      if (a != c) {
        r <- st[st$op == "~~" & ((st$lhs == lv_lname[a] & st$rhs == lv_lname[c]) | (st$lhs == lv_lname[c] & st$rhs == lv_lname[a])), ]
        lvcor[a, c] <- if (nrow(r)) r$est[1] else NA_real_
      }
    }
  }
  rel <- lapply(seq_len(K), function(j) {
    l <- std_load[ind_con == j - 1]
    if (!length(l)) {
      return(list(cr = NULL, ave = NULL))
    }
    list(cr = sum(l)^2 / (sum(l)^2 + sum(1 - l^2)), ave = mean(l^2))
  })
  # modsem's chi-square-based fit measures of an LMS / QML model are not meaningful (the package warns
  # so on every call): as it advises, they are those of the baseline model without the interaction,
  # refitted with lavaan; AIC and BIC are the interaction model's own.
  fm <- ps_try(modsem::fit_modsem_da(fit, chisq = FALSE), "Fit measures (modsem::fit_modsem_da)")
  # The likelihood-ratio test of the interaction terms (modsem::compare_fit): the model against the
  # same model without them, refitted by the same method (modsem::estimate_h0).
  lrt <- ps_try(
    {
      h0 <- modsem::estimate_h0(fit, calc.se = FALSE)
      modsem::compare_fit(est_h1 = fit, est_h0 = h0)
    },
    "Likelihood-ratio test of the interaction (modsem::compare_fit)"
  )
  base <- ps_try(
    lavaan::fitMeasures(lavaan::sem(gsub(PS_MODSEM_INTERACTION_TERMS, "", env$model), data = env$data)),
    "Fit of the baseline model without the interaction (lavaan)"
  )
  num1 <- function(x) if (is.null(x) || !length(x) || is.na(x[1])) NULL else as.numeric(x[1])
  fitv <- c(
    if (is.null(base)) {
      list()
    } else {
      list(
        npar = num1(base["npar"]),
        chisq = num1(base["chisq"]),
        df = num1(base["df"]),
        pvalue = num1(base["pvalue"]),
        cfi = num1(base["cfi"]),
        tli = num1(base["tli"]),
        rmsea = num1(base["rmsea"]),
        rmsea.ci.lower = num1(base["rmsea.ci.lower"]),
        rmsea.ci.upper = num1(base["rmsea.ci.upper"]),
        srmr = num1(base["srmr"])
      )
    },
    if (is.null(fm)) list() else list(aic = num1(fm$AIC), bic = num1(fm$BIC))
  )
  NAmat <- matrix(NA_real_, K, K)
  list(
    estimator = "ML",
    interaction = b$modsem,
    n = nrow(env$data),
    # (modsem's own count and flag: an LMS / QML fit that stopped at max.iter has not converged)
    iterations = as.integer(fit$iterations %||% NA_integer_),
    converged = isTRUE(fit$convergence),
    constructs = I(constructs),
    indicators = lapply(seq_along(indicators), function(i) list(name = indicators[i], construct = ind_con[i])),
    estimates = est,
    fit = fitv,
    r2Indicators = unname(r2_ind),
    r2Constructs = r2_con,
    stdLoadings = std_load,
    stdPaths = stdB,
    hasPath = has,
    stdTotal = total,
    stdIndirect = total - stdB,
    lvCor = unname(lvcor),
    reliability = rel,
    residualCor = matrix(NA_real_, length(ind_v), length(ind_v)),
    htmt = NAmat,
    htmt2 = NAmat,
    vcov = if (is.null(V)) NULL else unname(V),
    moderations = lapply(
      seq_along(mods),
      function(q) list(from = mods[[q]]$from, moderator = mods[[q]]$moderator, to = mods[[q]]$to, construct = k0 + match(ps_int_name(mods[[q]]$from, mods[[q]]$moderator), b$int_names) - 1L)
    ),
    wald = list(),
    modindices = list(),
    modindicesError = "lavaan's modification indices are not available for LMS / QML (modsem) models.",
    lrt = if (is.list(lrt) && !is.null(lrt$D)) list(D = num1(lrt$D), df = num1(lrt$df), p = num1(lrt$p), llChange = num1(lrt$llChange)) else NULL,
    fitNote = "Chi-square-based fit measures (chi-square, CFI, TLI, RMSEA, SRMR) are those of the baseline model without the interaction term, refitted with lavaan, as modsem advises; AIC and BIC are the interaction model's.",
    warnings = env$.warnings,
    droppedRows = 0L,
    engine = ps_engine("modsem")
  )
}

#' Factor scores of the latent constructs (lavaan::lavPredict): regression
#' (Thurstone; what AMOS's factor-score imputation gives) or Bartlett, with the
#' data row of each score (rows dropped for missing values get none); with
#' scoreSe, each score's standard error (lavPredict se = "standard": for
#' regression scores the posterior SD, for Bartlett scores the SD of the error).
#' scoreMethod "plausible": plausible values (semTools::plausibleValues; Mplus
#' SAVEDATA FACTORS / PLAUSIBLE), draws from each case's distribution of the
#' factors given its data and the estimates (Asparouhov & Muthen 2010), for
#' secondary analyses that keep the scores' uncertainty.
ps_cb_scores <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  method <- req$scoreMethod %||% "regression"
  if (!method %in% c("regression", "Bartlett", "plausible")) {
    stop("Invalid factor score method in the request.")
  }
  b <- ps_cb_build_fit(req)
  if (b$matrix_input) stop("Factor scores need raw data; this dataset is a covariance matrix.")
  if (isTRUE(b$robust)) {
    stop("Factor scores are not available with robust ML (rsem), which fits robust moments; use ML or MLR.")
  }
  if (isTRUE(b$mi)) {
    stop("Factor scores are not available with multiple imputation (they would differ per imputed data set); use FIML.")
  }
  if (!is.null(b$modsem)) {
    stop("Factor scores are not available for LMS / QML models; use product indicators.")
  }
  if (!is.null(b$cluster_var)) stop("Factor scores are not available for two-level models.")
  common <- c(
    "idx <- lavInspect(fit, \"case.idx\")",
    "if (!is.list(idx)) idx <- list(idx)",
    "rows <- unlist(lapply(idx, function(i) as.integer(rownames(data))[i]))"
  )
  if (method == "plausible") {
    # (semTools draws them for complete data and continuous indicators only)
    if (!is.null(PS_LAVAAN_MISSING[[req$missing %||% ""]])) {
      stop("Plausible values need complete cases: choose casewise deletion or mean replacement (semTools does not draw them with FIML, pairwise or two-stage missing data).")
    }
    if (length(unlist(req$model$ordered))) {
      stop("Plausible values are available for continuous indicators only (semTools); with ordinal indicators save the factor scores.")
    }
    draws <- as.integer(ps_number(req$plausibleDraws %||% 5, "number of plausible values"))
    if (draws < 1 || draws > 100) stop("The number of plausible values must be between 1 and 100.")
    seed <- as.integer(ps_number(req$seed %||% 1234, "seed"))
    body <- c(
      b$body,
      sprintf("# %d plausible values of each factor per case (semTools::plausibleValues): draws from the", draws),
      "# distribution of the factors given the case's data and the estimates; case.idx gives each case's row in data.",
      "suppressPackageStartupMessages(library(semTools))",
      sprintf("pv <- plausibleValues(fit, nDraws = %d, seed = %d)", draws, seed),
      "rows <- as.integer(rownames(data))[pv[[1]]$case.idx]",
      "factors <- setdiff(names(pv[[1]]), c(\"case.idx\", lavInspect(fit, \"group\")))"
    )
    if (export) {
      return(ps_script(sprintf("Plausible values (semTools, %d draws)", draws), c("lavaan", "semTools"), b$inputs, body, "head(cbind(row = rows, pv[[1]][factors]))"))
    }
    env <- ps_run(body, b$inputs)
    b <- ps_esem_align(b, env$fit)
    cons <- c(b$n$cname, b$int_names)
    back <- setNames(cons, unname(b$lname[cons]))
    f <- env$factors
    return(ps_json(list(
      method = method, names = ps_back(f, back, FALSE), rows = env$rows,
      draws = lapply(env$pv, function(d) lapply(f, function(k) unname(d[[k]]))),
      warnings = env$.warnings, engine = ps_engine("semTools")
    )))
  }
  se <- isTRUE(req$scoreSe)
  body <- c(
    b$body,
    sprintf(
      "# Factor scores (%s method) for the analysed cases%s; case.idx gives each case's row in data.",
      method,
      if (se) ", with their standard errors" else ""
    ),
    sprintf("scores <- lavPredict(fit, method = \"%s\"%s)", method, if (se) ", se = \"standard\"" else ""),
    common,
    if (se) {
      c(
        "# (one row of standard errors per group when every case has the same pattern of observed values)",
        "se <- attr(scores, \"se\")",
        "se <- do.call(rbind, lapply(seq_along(idx), function(g) { s <- se[[g]]; if (nrow(s) == 1) s[rep(1, length(idx[[g]])), , drop = FALSE] else s }))"
      )
    },
    "if (!is.list(scores) || is.data.frame(scores)) scores <- list(scores)",
    "scores <- do.call(rbind, scores)"
  )
  inputs <- b$inputs
  if (export) {
    return(ps_script(sprintf("Factor scores (lavaan, %s)", method), "lavaan", inputs, body, if (se) "head(cbind(row = rows, scores, se = se))" else "head(cbind(row = rows, scores))"))
  }
  env <- ps_run(body, inputs)
  b <- ps_esem_align(b, env$fit)
  cons <- c(b$n$cname, b$int_names)
  back <- setNames(cons, unname(b$lname[cons]))
  sc <- env$scores
  ps_json(c(
    list(
      method = method, names = ps_back(colnames(sc), back, FALSE), rows = env$rows,
      scores = lapply(seq_len(ncol(sc)), function(j) unname(sc[, j]))
    ),
    if (se) list(se = lapply(colnames(sc), function(k) unname(env$se[, k]))),
    list(warnings = env$.warnings, engine = ps_engine("lavaan"))
  ))
}

#' Mplus TECH4: the model-implied means (with a mean structure), covariances and correlations of the
#' latent variables in each block (group or level), endogenous ones included (their total variance, not
#' the disturbance), with delta-method standard errors: the numerical Jacobian of the moments in the
#' free parameters (lavaan's own functions for the implied moments) and lavaan's covariance matrix of
#' the estimates, as lavaan computes the standard errors of defined (:=) parameters.
ps_tech4 <- function(fit, se = TRUE) {
  ns <- asNamespace("lavaan")
  M <- fit@Model
  means <- isTRUE(M@meanstructure)
  lv <- lavaan::lavInspect(fit, "cov.lv")
  if (!is.list(lv)) lv <- list(lv)
  # (the factors that carry new parameters, their variance 0 by design, are left out)
  keep <- lapply(lv, function(m) !ps_is_new_carrier(rownames(m)))
  names_b <- Map(function(m, k) rownames(m)[k], lv, keep)
  if (!sum(lengths(names_b))) {
    return(NULL)
  }
  low <- function(m) m[lower.tri(m, diag = TRUE)]
  moments <- function(x) {
    M2 <- ns$lav_model_set_parameters(M, x)
    V <- ns$lav_model_veta(M2, remove_dummy_lv = TRUE)
    E <- if (means) ns$lav_model_eeta(M2, NULL, fit@SampleStats, remove_dummy_lv = TRUE) else NULL
    unlist(lapply(seq_along(V), function(b) {
      v <- V[[b]][keep[[b]], keep[[b]], drop = FALSE]
      r <- stats::cov2cor(v)
      c(if (means) as.numeric(E[[b]])[keep[[b]]], low(v), low(r))
    }))
  }
  x <- ns$lav_model_get_parameters(M, type = "free")
  est <- moments(x)
  k <- lengths(names_b)
  if (length(est) != sum((if (means) k else 0) + k * (k + 1))) {
    stop("the latent variables could not be matched to lavaan's")
  }
  ses <- if (se) {
    V <- lavaan::lavInspect(fit, "vcov")
    J <- numDeriv::jacobian(moments, x)
    sqrt(pmax(diag(J %*% V %*% t(J)), 0))
  } else {
    NULL
  }
  # (moments held fixed, such as a reference group's latent means or a correlation's diagonal, get no standard error)
  if (!is.null(ses)) ses[ses < 1e-10] <- NA
  at <- 0
  take <- function(n) {
    i <- at + seq_len(n)
    at <<- at + n
    list(est = est[i], se = if (is.null(ses)) NULL else ses[i])
  }
  full <- function(v, kb) {
    if (is.null(v)) {
      return(NULL)
    }
    m <- matrix(NA_real_, kb, kb)
    m[lower.tri(m, diag = TRUE)] <- v
    m[upper.tri(m)] <- t(m)[upper.tri(m)]
    m
  }
  lapply(seq_along(names_b), function(b) {
    kb <- k[b]
    mu <- if (means) take(kb) else NULL
    cv <- take(kb * (kb + 1) / 2)
    cr <- take(kb * (kb + 1) / 2)
    list(
      names = names_b[[b]],
      mean = mu$est,
      meanSe = mu$se,
      cov = full(cv$est, kb),
      covSe = full(cv$se, kb),
      cor = full(cr$est, kb),
      corSe = full(cr$se, kb)
    )
  })
}

#' Mplus SAMPSTAT for ordinal indicators: the sample statistics the model is fitted to, per group: the
#' correlation matrix of the indicators (polychoric between ordinal ones, polyserial between an ordinal and
#' a continuous one, Pearson between continuous ones) and the thresholds, in standard-normal units.
# lavaan's sample statistics, one list per group with cov, th and mean of the observed variables. Under
# conditional.x (lavaan's default for ordinal indicators with exogenous covariates) lavaan keeps no cov: only the
# statistics given the covariates (res.cov, res.th, res.int) and the covariates' own cov.x, which s$cov would match
# by partial name. The statistics given the covariates are used then. (Elements are read by [[ ]]: exact names.)
# what = "implied": the model-implied statistics, in the same form.
ps_lav_sampstat <- function(fit, what = "sampstat") {
  s <- lavaan::lavInspect(fit, what)
  single <- !is.null(s[["cov"]]) || !is.null(s[["res.cov"]])
  lapply(if (single) list(s) else s, function(x) {
    if (is.null(x[["cov"]]) && !is.null(x[["res.cov"]])) {
      x[["cov"]] <- x[["res.cov"]]
      x[["th"]] <- x[["res.th"]]
      x[["mean"]] <- x[["res.int"]]
    }
    x
  })
}
ps_sampstat <- function(fit) {
  s <- ps_lav_sampstat(fit)
  ord <- lavaan::lavNames(fit, "ov.ord")
  lapply(s, function(x) {
    R <- stats::cov2cor(unclass(x[["cov"]]))
    th <- unclass(x[["th"]])
    list(
      names = rownames(R), ordinal = rownames(R) %in% ord, cor = unname(R),
      thresholds = list(
        variable = sub("\\|t[0-9]+$", "", names(th)),
        index = as.integer(sub(".*\\|t", "", names(th))),
        value = unname(as.numeric(th))
      )
    )
  })
}

#' Mplus TECH10 (bivariate part): for each pair of ordinal indicators, the observed against the
#' model-implied two-way table of their categories (lavaan::lavTables), as Pearson X2 and likelihood-ratio
#' G2 with their df and p. A large value points to a pair the model does not reproduce: a local
#' dependency, a missing cross-loading or error correlation, or categories that do not follow the
#' bivariate normal distribution the polychoric correlation assumes. One list per group.
ps_tech10 <- function(fit) {
  tb <- lavaan::lavTables(fit, dimension = 2L, type = "table", statistic = c("X2", "G2"), p_value = TRUE)
  if (is.null(tb) || !nrow(tb)) {
    return(NULL)
  }
  lapply(seq_len(lavaan::lavInspect(fit, "ngroups")), function(g) {
    t <- if ("group" %in% names(tb)) tb[tb$group == g, , drop = FALSE] else tb
    list(
      lhs = as.character(t$lhs),
      rhs = as.character(t$rhs),
      df = as.numeric(t$df),
      x2 = as.numeric(t$X2),
      x2p = as.numeric(t$X2.pval),
      g2 = as.numeric(t$G2),
      g2p = as.numeric(t$G2.pval)
    )
  })
}

#' ESEM blocks: lavaan orders a block's rotated factors by its own rule (order.lv.by), and a bifactor
#' rotation's general factor need not come first, so each of the app's factors is matched to the rotated
#' column that carries it, and the app's names follow the columns (b$lname permuted within the block).
#' A bifactor block's general factor (its first) takes the column with the largest sum of squared
#' loadings; every other factor the column on which its own (drawn) indicators load most: the
#' permutation with the largest total, lavaan's order on a tie.
ps_esem_align <- function(b, fit) {
  if (!length(b$esem_blocks)) {
    return(b)
  }
  std <- lavaan::lavInspect(fit, "std")
  L <- if (is.matrix(std$lambda)) std$lambda else std[[1]]$lambda
  for (fs in b$esem_blocks) {
    k <- length(fs)
    if (k > 8) next
    js <- match(fs, b$n$cname)
    ln <- unname(b$lname[fs])
    own <- lapply(js, function(j) unname(b$n$iv[b$n$inds[[j]]]))
    A <- L[unique(unlist(own)), ln, drop = FALSE]^2
    # score[f, c]: the squared loadings of factor f's own indicators on column c
    score <- t(vapply(own, function(ii) colSums(A[ii, , drop = FALSE]), numeric(k)))
    # The general factor: the column without near-zero loadings (the largest product of squared loadings; the
    # largest sum would pick a strong specific factor, as in Mplus's example 5.29).
    if (isTRUE(b$bifactor)) score[1, ] <- 1e6 * rank(colSums(log(pmax(A, 1e-12))))
    P <- ps_perms(k)
    best <- P[which.max(apply(P, 1, function(p) sum(score[cbind(seq_len(k), p)]))), ]
    b$lname[fs] <- ln[best]
  }
  b
}

#' All permutations of 1..n, one per row, the identity first.
ps_perms <- function(n) {
  if (n <= 1) {
    return(matrix(seq_len(n), 1))
  }
  do.call(rbind, lapply(seq_len(n), function(i) {
    r <- setdiff(seq_len(n), i)
    cbind(i, matrix(r[ps_perms(n - 1)], ncol = n - 1))
  }))
}

#' Bifactor indices of an ESEM block (fs: the app's factors, general first) from the standardised
#' solution (Rodriguez, Reise & Haviland 2016): ECV, the general factor's share of the common variance;
#' omega and omega hierarchical of the total score of the block's indicators; for each specific factor,
#' omega and omega hierarchical subscale (omegaHS) of the sum of its own (drawn) indicators. The total
#' variance is the model-implied one (residual covariances included); a specific factor's omegaHS counts
#' its own variance only, also when the specific factors correlate (oblique bifactor rotation).
ps_bifactor <- function(fit, g, b, fs) {
  std <- lavaan::lavInspect(fit, "std")
  if (!is.matrix(std$lambda)) std <- std[[g %||% 1]]
  P <- ps_cor_without_carriers(fit, "cor.lv")
  if (is.list(P)) P <- P[[g %||% 1]]
  lv <- unname(b$lname[fs])
  own <- lapply(match(fs, b$n$cname), function(j) unname(b$n$iv[b$n$inds[[j]]]))
  inds <- unique(unlist(own))
  L <- std$lambda[inds, lv, drop = FALSE]
  P <- P[lv, lv]
  C <- L %*% P %*% t(L)
  S <- C + std$theta[inds, inds, drop = FALSE]
  part <- function(ii, k) {
    tot <- sum(S[ii, ii])
    list(omega = sum(C[ii, ii]) / tot, omegaH = sum(L[ii, k])^2 * P[k, k] / tot)
  }
  all <- part(inds, 1)
  list(
    general = fs[1], items = length(inds), ecv = sum(L[, 1]^2) / sum(L^2), omega = all$omega, omegaH = all$omegaH,
    specific = lapply(seq_along(fs)[-1], function(k) {
      s <- part(own[[k]], k)
      list(factor = fs[k], omega = s$omega, omegaHS = s$omegaH, items = length(own[[k]]))
    })
  )
}

#' Correlation residuals (lavaan's "cor.bollen": each matrix standardised by its own
#' variances) from the saturated and the model-implied moments, per group. For the
#' two-stage approach, where lavResiduals needs an h1 ACOV that lavaan does not have.
ps_cor_residuals <- function(fit) {
  S <- ps_lav_sampstat(fit)
  I <- ps_lav_sampstat(fit, "implied")
  one <- function(s, i) {
    sc <- s[["cov"]]
    list(cov = stats::cov2cor(sc) - stats::cov2cor(i[["cov"]][rownames(sc), colnames(sc)]))
  }
  out <- Map(one, S, I)
  if (length(out) == 1) out[[1]] else out
}

# ---------- CB-SEM extras: Bollen-Stine p, pairwise parameter comparisons, factor score weights ----------

#' lavaan names back to the app's (constructs, interaction terms, indicators).
ps_cb_back <- function(b) ps_back_map(b, c(b$n$cname, b$int_names))

#' Where a built model's syntax is in its script: the lines model <- ' and ' (their positions).
ps_model_span <- function(b) {
  at <- match("model <- '", b$body)
  close <- if (is.na(at)) NA else at + match("'", b$body[-seq_len(at)])
  if (is.na(close)) stop("The model syntax could not be built.")
  c(at, close)
}

#' The model syntax lines of a built model (between model <- ' and ').
ps_model_lines <- function(b) {
  s <- ps_model_span(b)
  b$body[seq_len(s[2] - s[1] - 1) + s[1]]
}

#' Models these analyses cannot use (each says why).
ps_cb_plain <- function(b, what, raw = TRUE) {
  if (raw && b$matrix_input) {
    stop(sprintf("%s needs raw data; this dataset is a covariance matrix.", what))
  }
  if (isTRUE(b$mi)) {
    stop(sprintf("%s is not available with multiple imputation; use FIML or casewise deletion.", what))
  }
  if (isTRUE(b$robust)) {
    stop(sprintf("%s is not available with robust ML (rsem); choose ML or MLR.", what))
  }
  if (!is.null(b$modsem)) stop(sprintf("%s is not available for LMS / QML models.", what))
  if (!is.null(b$cluster_var)) stop(sprintf("%s is not available for two-level models.", what))
}

#' Bollen-Stine bootstrap p-value of the chi-square test (lavaan, test = "bollen.stine"):
#' the data are transformed so that the model holds exactly, resampled, and the model
#' refitted to each sample; p is the share of bootstrap chi-squares at least as large as the observed.
ps_cb_bollen_stine <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "The Bollen-Stine bootstrap")
  if (!grepl("^fit <- sem\\(.*\\)$", b$call)) {
    stop("The Bollen-Stine bootstrap is not available for this model.")
  }
  if (length(unlist(req$model$ordered))) {
    stop("The Bollen-Stine bootstrap is for continuous indicators; with ordinal indicators (WLSMV) use the robust chi-square test.")
  }
  B <- as.integer(ps_number(req$boot$samples, "bootstrap samples"))
  seed <- as.integer(ps_number(req$boot$seed, "seed"))
  if (is.na(B) || B < 10L || B > 100000L) {
    stop("The number of bootstrap samples must be between 10 and 100000.")
  }
  body <- c(
    b$body,
    "# Bollen-Stine bootstrap of the chi-square test (Bollen & Stine 1992): the data are transformed so",
    "# that the model fits exactly, resampled, and the model refitted to each sample.",
    sprintf("set.seed(%d)", seed),
    sprintf(
      "fit_bs <- %s",
      sub("\\)$", sprintf(", test = \"bollen.stine\", bootstrap = %d)", B), sub("^fit <- ", "", b$call))
    ),
    "bs <- lavInspect(fit_bs, \"test\")$bollen.stine",
    "boot_chisq <- attr(bs, \"boot.T\") %||% bs$boot.T"
  )
  if (export) {
    return(ps_script(sprintf("Bollen-Stine bootstrap, %d samples (lavaan)", B), "lavaan", b$inputs, body, "print(bs[c(\"stat\", \"df\", \"pvalue\")])"))
  }
  env <- ps_run(body, b$inputs)
  bs <- env$bs
  boot <- env$boot_chisq
  ps_json(list(
    chisq = bs$stat,
    df = bs$df,
    p = bs$pvalue,
    samples = B,
    valid = if (is.null(boot)) NULL else sum(is.finite(boot)),
    boot = if (is.null(boot)) NULL else I(unname(as.numeric(boot))),
    mlChisq = unname(fitMeasures(env$fit, "chisq")),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Pairwise comparisons of free parameters (AMOS's critical ratios for differences):
#' z = (a - b) / sqrt(var(a) + var(b) - 2 cov(a, b)) from the covariance matrix of the estimates.
ps_cb_compare_params <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req, survey_ok = TRUE)
  ps_cb_plain(b, "Comparing parameters", raw = FALSE)
  kinds <- intersect(unlist(req$kinds), c("paths", "loadings", "variances", "covariances"))
  if (!length(kinds)) stop("Choose which parameters to compare.")
  ops <- c(paths = "~", loadings = "=~")
  body <- c(
    b$body,
    "# Free parameters of the chosen kinds and the covariance matrix of their estimates.",
    "pt <- parTable(fit)",
    sprintf("kinds <- %s", ps_q(kinds)),
    "keep <- pt$free > 0 & ((\"paths\" %in% kinds & pt$op == \"~\") | (\"loadings\" %in% kinds & pt$op == \"=~\") |",
    "  (\"variances\" %in% kinds & pt$op == \"~~\" & pt$lhs == pt$rhs) | (\"covariances\" %in% kinds & pt$op == \"~~\" & pt$lhs != pt$rhs))",
    "sel <- pt[keep, ]",
    "# Parameters held equal share one free parameter: keep the first.",
    "sel <- sel[!duplicated(sel$free), ]",
    sprintf(
      "if (nrow(sel) < 2) stop(sprintf(\"%%d free parameter%%s of the chosen kinds (%s): a comparison needs at least two. Choose more kinds, or free or draw more parameters.\", nrow(sel), if (nrow(sel) == 1) \"\" else \"s\"))",
      paste(kinds, collapse = ", ")
    ),
    "V <- vcov(fit)[sel$free, sel$free, drop = FALSE]",
    "d <- outer(sel$est, sel$est, \"-\")",
    "se <- sqrt(pmax(outer(diag(V), diag(V), \"+\") - 2 * V, 0))",
    "z <- d / se; diag(z) <- NA",
    "rownames(z) <- colnames(z) <- paste(sel$lhs, sel$op, sel$rhs, if (max(sel$group) > 1) paste0(\"@\", sel$group) else \"\")"
  )
  if (export) {
    return(ps_script("Pairwise parameter comparisons (critical ratios for differences)", "lavaan", b$inputs, body, "print(round(z, 3))"))
  }
  env <- ps_run(body, b$inputs)
  sel <- env$sel
  back <- ps_cb_back(ps_esem_align(b, env$fit))
  nm <- function(x) ps_back(x, back)
  label <- ifelse(sel$op == "~", paste(nm(sel$rhs), "→", nm(sel$lhs)),
    ifelse(sel$op == "=~", paste(nm(sel$lhs), "→", nm(sel$rhs)),
      ifelse(sel$lhs == sel$rhs, paste("Variance of", nm(sel$lhs)), paste(nm(sel$lhs), "↔", nm(sel$rhs)))
    )
  )
  if (max(sel$group) > 1) label <- paste0(label, " (group ", sel$group, ")")
  z <- env$z
  ps_json(list(
    params = lapply(seq_len(nrow(sel)), function(i) {
      list(label = label[i], est = sel$est[i], kind = switch(sel$op[i],
        "~" = "path",
        "=~" = "loading",
        if (sel$lhs[i] == sel$rhs[i]) "variance" else "covariance"
      ))
    }),
    z = if (length(z)) lapply(seq_len(nrow(z)), function(i) I(unname(z[i, ]))) else list(), warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Structural after measurement (Rosseel & Loh 2024) against the full SEM and factor-score regression, for the paths
#' among the model's factors: the full SEM (the model as fitted), local and global SAM (lavaan::sam, the measurement
#' part fitted first, then the structural part from it), and regressions on factor scores of the measurement model
#' alone (the model without its structural regressions, every factor covarying): regression scores, Bartlett scores,
#' and Skrondal & Laake's (2001) rule, regression scores for the predictors and Bartlett scores for the outcome, which
#' gives consistent estimates. The score regressions' standard errors are lm's, which ignore that the scores are
#' estimated. And consistent factor score regression (lavaan::sam, sam.method = "cfsr"; Bogaert, Loh & Rosseel 2026),
#' the structural regressions on correlation-preserving factor scores, with SAM's standard errors.
ps_cb_sam <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  if (length(req$model$moderations)) {
    return(ps_cb_sam_interaction(req, export))
  }
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "Structural after measurement")
  if (!is.null(b$group_var)) stop("Structural after measurement is available for a model without groups.")
  if (length(b$esem_blocks)) stop("Structural after measurement is not available with ESEM blocks.")
  if (!grepl("^fit <- sem\\(model, ", b$call)) stop("Structural after measurement needs a model lavaan fits with sem().")
  lines <- ps_model_lines(b)
  # (the measurement model: the model without its regressions and defined parameters)
  regression <- grepl("^\\s*[^=~<>:]+[^=~<>:\\s]\\s+~\\s", lines) & !grepl("~\\s*1\\s*(#.*)?$", lines)
  measurement <- lines[!regression & !grepl(":=", lines)]
  body <- c(
    b$body,
    "# The paths into the factors: from other factors and from observed variables (covariates such as age).",
    "lvs <- lavNames(fit, \"lv\")",
    "pe <- parameterEstimates(fit)",
    "paths <- pe[pe$op == \"~\" & pe$lhs %in% lvs, c(\"lhs\", \"rhs\", \"est\", \"se\")]",
    "if (!nrow(paths)) stop(\"The model has no paths into factors: draw regressions between factors measured by indicators.\")",
    "observed <- setdiff(unique(paths$rhs), lvs)  # observed predictors, entered as they are in the score regressions",
    "# Structural after measurement: the measurement blocks first, then the structural part (local: from their moments).",
    sub("^fit <- sem\\(model, ", "fit_local <- sam(model, sam.method = \"local\", ", b$call),
    sub("^fit <- sem\\(model, ", "fit_global <- sam(model, sam.method = \"global\", ", b$call),
    "# Consistent factor score regression: the structural part from the corrected factor-score (co)variances.",
    sub("^fit <- sem\\(model, ", "fit_cfsr <- sam(model, sam.method = \"cfsr\", ", b$call),
    "# Factor scores from the measurement model alone, and the structural regressions on them.",
    "model_m <- '", paste0("  ", sub("^\\s+", "", measurement)), "'",
    sub("^fit <- sem\\(model, ", "fit_m <- sem(model_m, ", b$call),
    "# (the observed predictors of the cases the measurement model used, beside the scores)",
    "with_observed <- function(fs) cbind(fs, data[lavInspect(fit_m, \"case.idx\"), observed, drop = FALSE])",
    "fs_reg <- with_observed(as.data.frame(lavPredict(fit_m, method = \"regression\")))",
    "fs_bart <- with_observed(as.data.frame(lavPredict(fit_m, method = \"Bartlett\")))",
    "score_reg <- function(y, xs, outcome, predictors) {",
    "  d <- data.frame(y = outcome[[y]], predictors[, xs, drop = FALSE])",
    "  co <- summary(lm(y ~ ., data = d))$coefficients",
    "  data.frame(lhs = y, rhs = xs, est = co[xs, 1], se = co[xs, 2])",
    "}",
    "fsr <- function(outcome, predictors) do.call(rbind, lapply(unique(paths$lhs), function(y)",
    "  score_reg(y, paths$rhs[paths$lhs == y], outcome, predictors)))",
    "fsr_reg <- fsr(fs_reg, fs_reg)",
    "fsr_bart <- fsr(fs_bart, fs_bart)",
    "fsr_sl <- fsr(fs_bart, fs_reg)  # Skrondal & Laake: Bartlett scores for the outcome, regression scores for the predictors"
  )
  if (export) {
    return(ps_script(
      "Structural after measurement and factor-score regression (lavaan)", "lavaan", b$inputs, body,
      c("paths", "summary(fit_local)", "summary(fit_global)", "summary(fit_cfsr)", "fsr_reg", "fsr_bart", "fsr_sl")
    ))
  }
  env <- ps_run(body, b$inputs)
  back <- ps_cb_back(b)
  nm <- function(x) ps_back(x, back)
  pick <- function(tab, lhs, rhs) {
    hit <- tab$lhs == lhs & tab$rhs == rhs
    if (!any(hit)) return(list(est = NULL, se = NULL))
    list(est = tab$est[hit][1], se = if (is.finite(tab$se[hit][1])) tab$se[hit][1] else NULL)
  }
  sam_paths <- function(f) {
    p <- parameterEstimates(f)
    p[p$op == "~", c("lhs", "rhs", "est", "se")]
  }
  local <- sam_paths(env$fit_local)
  global <- sam_paths(env$fit_global)
  cfsr <- sam_paths(env$fit_cfsr)
  pa <- env$paths
  ps_json(list(
    paths = lapply(seq_len(nrow(pa)), function(i) {
      l <- pa$lhs[i]
      r <- pa$rhs[i]
      list(
        from = nm(r), to = nm(l),
        sem = list(est = pa$est[i], se = pa$se[i]),
        local = pick(local, l, r), global = pick(global, l, r),
        regression = pick(env$fsr_reg, l, r), bartlett = pick(env$fsr_bart, l, r),
        skrondalLaake = pick(env$fsr_sl, l, r), cfsr = pick(cfsr, l, r)
      )
    }),
    n = lavaan::lavInspect(env$fit, "nobs"),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Latent interactions by local SAM (lavaan's sam with X:Z terms; Rosseel, Burghgraeve, Loh & Schermelleh-Engel 2025):
#' the measurement blocks first, then the structural model with the interaction from the factors' first- and
#' second-order moments, next to LMS and QML (modsem), which estimate the interaction in one step.
ps_cb_sam_interaction <- function(req, export) {
  req$interaction <- "lms"
  b <- ps_cb_build_fit(req)
  if (is.null(b$modsem)) stop("Structural after measurement with latent interactions needs raw data and one group.")
  # (the other checks; this card fits the LMS model itself)
  ps_cb_plain(modifyList(b, list(modsem = NULL)), "Structural after measurement")
  body <- c(
    b$body,
    "fit_qml <- modsem(model, data = data, method = \"qml\")",
    "# Local structural after measurement: the measurement blocks first, then the structural model, interaction included,",
    "# from the factors' moments (Rosseel, Burghgraeve, Loh & Schermelleh-Engel 2025).",
    "fit_local <- sam(model, data = data, sam.method = \"local\")"
  )
  if (export) {
    return(ps_script(
      "Latent interactions: local structural after measurement, LMS and QML", c("lavaan", "modsem"), b$inputs, body,
      c("summary(fit_local)", "summary(fit)", "summary(fit_qml)")
    ))
  }
  env <- ps_run(body, b$inputs)
  back <- ps_cb_back(b)
  nm <- function(x) ps_back(x, back)
  lvs <- unname(c(b$lname[b$n$cname], b$lname[b$int_names]))
  # (modsem names the standard error std.error, lavaan se)
  paths_of <- function(p) {
    if (!is.null(p$std.error)) p$se <- p$std.error
    p[p$op == "~" & p$lhs %in% lvs & p$rhs %in% lvs, ]
  }
  lms <- paths_of(modsem::parameter_estimates(env$fit))
  qml <- paths_of(modsem::parameter_estimates(env$fit_qml))
  local <- paths_of(parameterEstimates(env$fit_local))
  pick <- function(tab, lhs, rhs) {
    hit <- tab$lhs == lhs & tab$rhs == rhs
    if (!any(hit)) return(list(est = NULL, se = NULL))
    list(est = tab$est[hit][1], se = if (is.finite(tab$se[hit][1])) tab$se[hit][1] else NULL)
  }
  if (!nrow(local)) stop("The model has no paths among factors: draw regressions between factors measured by indicators.")
  ps_json(list(
    interaction = TRUE,
    paths = lapply(seq_len(nrow(local)), function(i) {
      l <- local$lhs[i]
      r <- local$rhs[i]
      list(from = nm(r), to = nm(l), local = pick(local, l, r), lms = pick(lms, l, r), qml = pick(qml, l, r))
    }),
    n = nrow(env$data),
    warnings = env$.warnings,
    engine = ps_engine("lavaan", "modsem")
  ))
}

#' lavaan's equation-by-equation, non-iterative estimators next to the ML fit of the same model: model-implied
#' instrumental variables (estimator = "IV"; Bollen 1996) by two-stage least squares, LIML and Fuller's modified LIML
#' (c = 1), and the James-Stein estimators (estimator = "JS" / "JSA"; Burghgraeve, De Neve & Rosseel 2021); each IV
#' equation's instruments with Sargan's test (2SLS), and Browne's residual-based test of the model for each.
ps_cb_iv <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "Equation-by-equation estimation")
  if (!is.null(b$group_var)) stop("Equation-by-equation estimation is shown for a model without groups.")
  if (length(b$esem_blocks)) stop("Equation-by-equation estimation is not available with ESEM blocks.")
  if (length(unlist(req$model$ordered))) {
    stop("Equation-by-equation estimation is shown for continuous indicators; this model has ordinal ones.")
  }
  if (length(b$composites)) stop("Equation-by-equation estimation is for common-factor models; the model has composites (<~).")
  if (!grepl("^fit <- sem\\(model, data = data, ", b$call)) {
    stop("Equation-by-equation estimation needs a model lavaan fits with sem() on raw data.")
  }
  # Divisors: "ml" uses N throughout (lavaan's iv_mimic_ml = TRUE), as MIIVsem and Bollen et al. (2022): Sargan's
  # statistic is N R^2 (Sargan 1958). "unbiased" is lavaan's default: the covariances by N - 1 and each equation's
  # residual variance by N - P, which scales the Sargan statistic by (N - P) / N and widens the standard errors.
  divisor <- req$divisor %||% "ml"
  if (!divisor %in% c("ml", "unbiased")) stop("Invalid divisor for the IV estimators.")
  adjust <- req$sarganAdjust %||% "none"
  if (!adjust %in% c("none", "holm", "bonferroni", "BH")) stop("Invalid adjustment of the Sargan p-values.")
  iv_call <- function(name, method) {
    args <- sprintf("iv_method = \"%s\"", method)
    if (divisor == "ml") args <- paste0(args, ", iv_mimic_ml = TRUE")
    if (method == "2SLS" && adjust != "none") args <- paste0(args, sprintf(", iv_sargan_adjust = \"%s\"", adjust))
    sprintf("%s <- sem(model, data = data, estimator = \"IV\", estimator.args = list(%s))", name, args)
  }
  body <- c(
    b$body,
    "# Model-implied instrumental variables (Bollen 1996) by lavaan's IV estimator: each equation of the model with its",
    if (divisor == "ml") {
      "# (iv_mimic_ml = TRUE: divisor N throughout, as MIIVsem; Sargan's statistic is N R^2 of the residuals on the instruments)"
    } else {
      "# (lavaan's default divisors: covariances by N - 1, each equation's residual variance by N - P, also in Sargan's statistic)"
    },
    "# scaling indicators substituted for the factors, estimated by two-stage least squares, by LIML and by Fuller's",
    "# modified LIML (c = 1), which are less biased with weak instruments; complete cases.",
    iv_call("fit_2sls", "2SLS"),
    iv_call("fit_liml", "LIML"),
    iv_call("fit_fuller", "FULLER"),
    "# James-Stein estimators: each factor replaced by its conditional expectation given its scaling indicator (JS) or",
    "# a reliability-weighted aggregate of its indicators (JSA), then least squares; also non-iterative.",
    "fit_js <- sem(model, data = data, estimator = \"JS\")",
    "fit_jsa <- sem(model, data = data, estimator = \"JSA\")",
    "# Each equation's instruments, and Sargan's test of them (2SLS).",
    "eqs <- lavInspect(fit_2sls, \"iv\")",
    "sargan <- lavInspect(fit_2sls, \"sargan\")"
  )
  if (export) {
    return(ps_script(
      "Equation-by-equation estimators (lavaan: 2SLS, LIML, Fuller, JS, JSA)", "lavaan", b$inputs, body,
      c("summary(fit_2sls)", "summary(fit_liml)", "summary(fit_fuller)", "summary(fit_js)", "summary(fit_jsa)", "eqs", "sargan")
    ))
  }
  env <- ps_run(body, b$inputs)
  back <- ps_cb_back(b)
  nm <- function(x) ps_back(x, back)
  est_of <- function(f) {
    p <- parameterEstimates(f)
    p[p$op %in% c("=~", "~"), c("lhs", "op", "rhs", "est", "se")]
  }
  ml <- est_of(env$fit)
  ml <- ml[is.finite(ml$se) & ml$se > 0, ]
  fits <- list(tsls = env$fit_2sls, liml = env$fit_liml, fuller = env$fit_fuller, js = env$fit_js, jsa = env$fit_jsa)
  tabs <- lapply(fits, est_of)
  pick <- function(tab, l, o, r) {
    hit <- tab$lhs == l & tab$op == o & tab$rhs == r
    if (!any(hit)) return(list(est = NULL, se = NULL))
    list(est = tab$est[hit][1], se = if (is.finite(tab$se[hit][1])) tab$se[hit][1] else NULL)
  }
  eqs <- env$eqs
  sg <- env$sargan
  test_of <- function(f) {
    fm <- fitMeasures(f, c("chisq", "df", "pvalue"))
    list(chisq = unname(fm[["chisq"]]), df = unname(fm[["df"]]), p = unname(fm[["pvalue"]]))
  }
  ps_json(list(
    n = lavaan::lavInspect(env$fit_2sls, "nobs"),
    divisor = divisor,
    sarganAdjust = adjust,
    parameters = lapply(seq_len(nrow(ml)), function(i) {
      l <- ml$lhs[i]
      o <- ml$op[i]
      r <- ml$rhs[i]
      list(
        lhs = nm(l), op = o, rhs = nm(r),
        ml = list(est = ml$est[i], se = ml$se[i]),
        tsls = pick(tabs$tsls, l, o, r), liml = pick(tabs$liml, l, o, r), fuller = pick(tabs$fuller, l, o, r),
        js = pick(tabs$js, l, o, r), jsa = pick(tabs$jsa, l, o, r)
      )
    }),
    equations = lapply(seq_len(nrow(eqs)), function(i) {
      split <- function(x, by) I(nm(trimws(strsplit(x, by, fixed = TRUE)[[1]])))
      # (Sargan's test exists for an overidentified equation only)
      k <- which(sg$lhs == eqs$lhs[i] & sg$rhs == eqs$rhs[i])[1]
      list(
        lhs = nm(eqs$lhs[i]),
        rhs = split(eqs$rhs[i], "+"),
        dv = nm(eqs$lhs.new[i]),
        regressors = split(eqs$rhs.new[i], "+"),
        instruments = split(eqs$instruments[i], ","),
        sargan = if (is.na(k)) NULL else sg$sargan.stat[k],
        sarganDf = if (is.na(k)) NULL else as.integer(sg$df[k]),
        sarganP = if (is.na(k)) NULL else sg$sargan.pval[k],
        sarganPAdj = if (is.na(k) || is.null(sg$sargan.pval.adj)) NULL else sg$sargan.pval.adj[k]
      )
    }),
    tests = lapply(fits, test_of),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Factor score weights: how each latent variable's score is computed from the observed
#' variables. Regression (Thurstone; AMOS's factor score weights): Phi Lambda' Sigma^-1;
#' Bartlett: (Lambda' Theta^-1 Lambda)^-1 Lambda' Theta^-1. Model-implied matrices.
ps_cb_score_weights <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "Factor score weights", raw = FALSE)
  if (!is.null(b$group_var)) {
    stop("Factor score weights are shown for one group: remove the grouping (or analyse each group's data).")
  }
  if (length(unlist(req$model$ordered))) stop("Factor score weights are for continuous indicators.")
  if (length(b$composites)) {
    stop("Factor score weights are for common factors; the model has composites (<~).")
  }
  method <- req[["method", exact = TRUE]]
  if (!identical(method, "Bartlett")) method <- "regression"
  body <- c(
    b$body,
    "L <- lavInspect(fit, \"est\")$lambda          # loadings (observed x latent)",
    "Sigma <- lavInspect(fit, \"cov.ov\")[rownames(L), rownames(L)]  # model-implied covariances",
    if (method == "regression") {
      c(
        "# Regression (Thurstone) weights: latent covariances x loadings' x inverse implied covariances.",
        "Phi <- lavInspect(fit, \"cov.lv\")[colnames(L), colnames(L)]",
        "W <- Phi %*% t(L) %*% solve(Sigma)"
      )
    } else {
      c(
        "# Bartlett weights: (L' Theta^-1 L)^-1 L' Theta^-1.",
        "Ti <- solve(lavInspect(fit, \"est\")$theta[rownames(L), rownames(L)])",
        "W <- solve(t(L) %*% Ti %*% L) %*% t(L) %*% Ti"
      )
    },
    "dimnames(W) <- list(colnames(L), rownames(L))"
  )
  if (export) {
    return(ps_script(sprintf("Factor score weights (%s)", method), "lavaan", b$inputs, body, "print(round(W, 4))"))
  }
  env <- ps_run(body, b$inputs)
  W <- env$W
  back <- ps_cb_back(ps_esem_align(b, env$fit))
  ps_json(list(
    method = method, factors = I(ps_back(rownames(W), back)), variables = I(ps_back(colnames(W), back)),
    weights = lapply(seq_len(nrow(W)), function(i) I(unname(W[i, ]))), warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Mplus MODEL syntax converted to lavaan syntax (lavaan::mplus2lavaan.modelSyntax):
#' text in, text out; nothing is evaluated.
ps_mplus_syntax <- function(req_json) {
  req <- ps_parse(req_json)
  syntax <- req$syntax
  if (!is.character(syntax) || length(syntax) != 1 || nchar(syntax) > 20000) {
    stop("Invalid Mplus syntax in the request.")
  }
  # (only the MODEL section is converted: keep what follows MODEL: when the whole input file was pasted)
  m <- regmatches(
    syntax,
    regexpr(
      "(?is)MODEL\\s*:(.*?)(?=\\n\\s*(MODEL\\s+(CONSTRAINT|TEST|INDIRECT|PRIORS)|OUTPUT|SAVEDATA|PLOT|MONTECARLO)\\s*:|$)",
      syntax,
      perl = TRUE
    )
  )
  if (length(m)) syntax <- sub("(?is)^MODEL\\s*:", "", m, perl = TRUE)
  out <- lavaan::mplus2lavaan.modelSyntax(syntax)
  ps_json(list(syntax = paste(out, collapse = "\n")))
}

# ---------- Data summary for secondary analysis (APA JARS-Quant) ----------

#' Script lines: the sample statistics the fitted model was estimated from, one list per group,
#' and the raw-data estimates to check a refit against. No case-level data leave R.
PS_DATA_SUMMARY_LINES <- c(
  "# Data summary for secondary analysis (APA JARS-Quant, SEM): the sample statistics lavaan fitted",
  "# the model to, per group, and the estimates, so that others can refit the model without the data.",
  "ss <- lavInspect(fit, \"sampstat\")",
  "if (!is.null(ss$cov)) ss <- list(ss)",
  "nobs <- lavInspect(fit, \"nobs\")",
  "idx <- lavInspect(fit, \"case.idx\")",
  "if (!is.list(idx)) idx <- list(idx)",
  "ordinal <- lavNames(fit, \"ov.ord\")",
  "# N times the asymptotic covariance matrix of the statistics (NACOV) and the weight matrix: ordinal only",
  "per_group <- function(x) if (is.list(x)) x else list(x)",
  "nacov <- if (length(ordinal)) per_group(lavInspect(fit, \"gamma\"))",
  "wls_v <- if (length(ordinal)) per_group(lavInspect(fit, \"wls.v\"))",
  "summary_of <- function(g) {",
  "  x <- ss[[g]]",
  "  n <- nobs[[g]]",
  "  vars <- rownames(x$cov)",
  "  # Descriptives on the variables' own scale (category codes for ordinal ones), the analysed cases",
  "  raw <- sapply(vars, function(v) as.numeric(data[idx[[g]], v]))",
  "  out <- list(",
  "    n = n,",
  "    variables = vars,",
  "    ordinal = vars %in% ordinal,",
  "    valid = colSums(!is.na(raw)),",
  "    mean = colMeans(raw, na.rm = TRUE),",
  "    sd = apply(raw, 2, sd, na.rm = TRUE)",
  "  )",
  "  if (length(ordinal)) {",
  "    # Polychoric (ordinal pairs) and polyserial (ordinal and continuous) correlations, thresholds",
  "    out$cor <- unclass(x$cov)",
  "    out$th <- unclass(x$th)",
  "    out$nacov <- unclass(nacov[[g]])",
  "    out$wls_v <- unclass(wls_v[[g]])",
  "  } else {",
  "    # Means and covariances (divisor N - 1); lavaan rescales them by (N - 1) / N when refitting",
  "    out$cov <- unclass(x$cov) * n / (n - 1)",
  "    out$cor <- cov2cor(unclass(x$cov))",
  "    out$means <- if (is.null(x$mean)) colMeans(raw, na.rm = TRUE) else unclass(x$mean)",
  "  }",
  "  out",
  "}",
  "summaries <- lapply(seq_along(ss), summary_of)",
  "labels <- lavInspect(fit, \"group.label\")",
  "names(summaries) <- if (length(labels)) labels else \"\"",
  "estimates <- parameterEstimates(fit, ci = FALSE)"
)

#' The data summary of the CB-SEM model on the canvas: sample statistics (N, means, SDs, correlations;
#' for ordinal indicators the polychoric correlations, thresholds, NACOV and weight matrix), the lavaan
#' model syntax and the estimates from the raw data. The TypeScript side writes the files.
ps_cb_data_summary <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  what <- "A data summary for secondary analysis"
  ps_cb_plain(b, what)
  if (!is.null(req$model$weights) || !is.null(req$model$cluster)) {
    stop("A data summary cannot reproduce a model with sampling weights or clusters: share the raw data.")
  }
  if (length(b$esem_blocks)) {
    stop("A data summary is not available for ESEM blocks; share the raw data.")
  }
  body <- c(b$body, PS_DATA_SUMMARY_LINES)
  if (export) {
    report <- c(
      "summaries",
      "estimates[, intersect(c(\"lhs\", \"op\", \"rhs\", \"group\", \"est\", \"se\"), names(estimates))]"
    )
    return(ps_script("Data summary for secondary analysis (lavaan sample statistics)", "lavaan", b$inputs, body, report))
  }
  env <- ps_run(body, b$inputs)
  fit <- env$fit
  if (length(env$ordinal) && length(lavaan::lavNames(fit, "ov.x")) && isTRUE(lavaan::lavInspect(fit, "options")$conditional.x)) {
    stop("A data summary with ordinal indicators and observed exogenous covariates (conditional.x) is not available; share the raw data.")
  }
  mat <- function(m) lapply(seq_len(nrow(m)), function(i) I(unname(as.numeric(m[i, ]))))
  # (by position: a single group's label is "", which [[ ]] cannot look up)
  groups <- lapply(seq_along(env$summaries), function(k) {
    s <- env$summaries[[k]]
    th <- s$th
    list(
      label = names(env$summaries)[k],
      n = s$n,
      variables = I(s$variables),
      ordinal = I(s$ordinal),
      valid = I(unname(as.numeric(s$valid))),
      mean = I(unname(as.numeric(s$mean))),
      sd = I(unname(as.numeric(s$sd))),
      cor = mat(s$cor),
      cov = if (!is.null(s$cov)) mat(s$cov),
      means = if (!is.null(s$means)) I(unname(as.numeric(s$means))),
      thresholds = if (!is.null(th)) {
        list(
          variable = I(sub("\\|t[0-9]+$", "", names(th))),
          index = I(as.integer(sub(".*\\|t", "", names(th)))),
          value = I(unname(as.numeric(th)))
        )
      },
      nacovNames = if (!is.null(s$nacov)) I(rownames(s$nacov)),
      nacov = if (!is.null(s$nacov)) mat(s$nacov),
      wlsV = if (!is.null(s$wls_v)) mat(s$wls_v)
    )
  })
  pe <- env$estimates
  opts <- lavaan::lavInspect(fit, "options")
  refit <- ps_data_summary_refit_call(b$call, length(env$ordinal) > 0, isTRUE(opts$meanstructure))
  fm <- lavaan::fitMeasures(fit, c("chisq", "df"))
  ps_json(list(
    groups = groups,
    groupVar = b$group_var,
    names = list(lavaan = I(names(ps_cb_back(b))), app = I(unname(ps_cb_back(b)))),
    syntax = I(ps_model_lines(b)),
    refitCall = refit$call,
    # (the app's WLSMV standard errors as Mplus's: the same correction after the refit)
    refitAfter = I(c(
      character(0),
      if ("fit <- mplus_se(fit)" %in% b$body) ps_mplus_se_lines(),
      if ("fit <- amos_se(fit)" %in% b$body) ps_amos_se_lines()
    )),
    refitEstimator = refit$estimator,
    requestedEstimator = req$estimator,
    estimator = opts$estimator,
    test = opts$test,
    missing = opts$missing,
    meanstructure = isTRUE(opts$meanstructure),
    estimates = list(
      lhs = I(pe$lhs), op = I(pe$op), rhs = I(pe$rhs),
      group = I(if (is.null(pe$group)) rep(1L, nrow(pe)) else pe$group),
      est = I(pe$est), se = I(pe$se)
    ),
    chisq = unname(fm[["chisq"]]),
    df = unname(fm[["df"]]),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' The lavaan call that refits the model from the summary: the data replaced by the sample statistics
#' (S, M, N; for ordinal indicators R, TH, NACOV and WLS_V), without the missing-data treatment, the
#' grouping column and auxiliary variables (the groups are the statistics' lists). Robust ML
#' estimators need the raw data, so the refit uses ML (same estimates and chi-square).
ps_data_summary_refit_call <- function(call, ordinal, meanstructure) {
  if (length(call) != 1 || !startsWith(call, "fit <- sem(model, data = data,")) {
    stop("A data summary is not available for this model.")
  }
  stats <- if (ordinal) {
    "sample.cov = R, sample.th = TH, sample.mean = M, sample.nobs = N, NACOV = NACOV, WLS.V = WLS_V,"
  } else {
    "sample.cov = S, sample.mean = M, sample.nobs = N,"
  }
  out <- sub("data = data,", stats, call, fixed = TRUE)
  for (drop in c(", missing = \"[^\"]*\"", ", group = \"[^\"]*\"", ", aux = c\\([^)]*\\)")) {
    out <- gsub(drop, "", out)
  }
  estimator <- regmatches(out, regexpr("estimator = \"[A-Za-z]+\"", out))
  estimator <- sub("estimator = \"([A-Za-z]+)\"", "\\1", estimator)
  if (!ordinal && estimator %in% c("MLR", "MLM", "MLMV", "MLF")) {
    out <- sub(sprintf("estimator = \"%s\"", estimator), "estimator = \"ML\"", out, fixed = TRUE)
    estimator <- "ML"
  }
  # (FIML and groups imply a mean structure, which moments without data do not)
  if (meanstructure && !grepl("meanstructure = TRUE", out, fixed = TRUE)) {
    out <- sub("\\)$", ", meanstructure = TRUE)", out)
  }
  list(call = out, estimator = estimator)
}

#' Composite specifications (Henseler, Yu, Schamberger, Hancock & Schuberth, arXiv 2509.01292): a model whose
#' constructs are all composites of observed components, estimated by the ways the paper compares. With equal
#' weights (each composite the average of its components): the two-step approach (scores, then the paths), the
#' paper's modified one-step approach (after Grace & Bollen 2008: the predictor composites formative, the outcomes'
#' components regressed on them), the pseudo-indicator approach (Rose, Wagner, Mayer & Nagengast 2019), the refined
#' Henseler-Ogasawara (H-O) specification (Yu, Schuberth & Henseler 2023; the H-O specification: Schuberth 2023) and
#' the paper's phantom-variable and blended H-O specifications, which mimic the two-step approach at the components
#' (saturated). With free weights, the three H-O specifications, under which the
#' composites carry every covariance of their components with the rest of the model. Each specification's syntax is
#' built here from the model (ps_cc_* below), written into the script.
ps_cb_composites <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "Composite specifications")
  if (!is.null(b$group_var)) stop("Composite specifications are shown for a model without groups.")
  if (length(b$esem_blocks) || length(b$int_names) || any(b$is_cov) || any(lengths(b$comps) > 0)) {
    stop("Composite specifications need a model of composites and the paths among them only (no covariates, interactions, ESEM or higher-order constructs).")
  }
  if (length(unlist(req$model$ordered))) stop("Composite specifications are shown for continuous components.")
  cons <- req$model$constructs
  if (!length(b$composites) || length(b$composites) != length(cons)) {
    stop("Composite specifications need every construct to be a composite (an emergent variable, hexagon).")
  }
  ln <- b$n$cv
  comps <- setNames(lapply(seq_along(cons), function(j) unname(b$n$iv[b$n$inds[[j]]])), unname(ln))
  if (any(lengths(comps) < 2)) stop("Every composite needs at least two components.")
  paths <- lapply(req$model$paths, function(p) c(unname(ln[[p$from]]), unname(ln[[p$to]])))
  if (!length(paths)) stop("Draw at least one path between composites.")
  outcomes <- unique(vapply(paths, `[`, "", 2))
  predictors <- unique(vapply(paths, `[`, "", 1))
  if (length(setdiff(names(comps), c(outcomes, predictors)))) stop("Every composite must be on a path: a composite with free weights cannot be isolated.")
  standardize <- !identical(req$standardizeComponents, FALSE)
  vars <- unname(unlist(comps))
  if (anyDuplicated(vars)) stop("Each component can belong to one composite only.")
  used <- c(names(comps), vars)
  # (names for the excrescent and phantom variables, distinct from the model's)
  fresh <- function(x) {
    while (x %in% used) x <- paste0(x, "_")
    used <<- c(used, x)
    x
  }
  aux <- list()
  for (cn in names(comps)) {
    x <- comps[[cn]]
    aux[[cn]] <- list(
      nu = vapply(seq_len(length(x) - 1), function(j) fresh(paste0("nu_", cn, "_", j)), ""),
      p = vapply(x, function(v) fresh(paste0("p_", v)), ""),
      pb = fresh(paste0("pb_", cn)),
      score = fresh(paste0("s_", cn))
    )
  }
  structural <- vapply(outcomes, function(o) {
    paste(o, "~", paste(vapply(Filter(function(p) p[2] == o, paths), `[`, "", 1), collapse = " + "))
  }, "")
  mediating <- intersect(outcomes, predictors)
  q <- function(lines) c("'", paste0("  ", lines), "'")
  fit_lines <- function(sp) {
    unlist(lapply(names(sp), function(k) {
      c(
        sprintf("model_%s <- %s", k, q(sp[[k]])[1]), q(sp[[k]])[-1],
        sprintf(
          "fit_%s <- sem(model_%s, data = z, fixed.x = FALSE%s)", k, k,
          if (k == "onestep_eq") ", composites = FALSE" else ""
        )
      )
    }))
  }
  spec <- list(
    refined_eq = ps_cc_refined(comps, aux, structural, outcomes, free = FALSE),
    phantom_eq = ps_cc_phantom(comps, aux, structural, outcomes, free = FALSE),
    blended_eq = ps_cc_blended(comps, aux, structural, outcomes, free = FALSE),
    pseudo_eq = ps_cc_pseudo(comps, structural, outcomes),
    refined_free = ps_cc_refined(comps, aux, structural, outcomes, free = TRUE)
  )
  onestep <- if (!length(mediating)) ps_cc_onestep(comps, paths, outcomes, fresh)
  if (!is.null(onestep)) spec$onestep_eq <- onestep$lines
  span <- ps_model_span(b)
  scores <- vapply(names(comps), function(cn) {
    sprintf("%s = rowMeans(z[, %s, drop = FALSE])", cn, paste(deparse(comps[[cn]]), collapse = ""))
  }, "")
  body <- c(
    b$body[seq_len(span[1] - 1)],
    "# The components, complete cases; each standardised (z-scores) when the composites are averages of standardised",
    "# components, as in the paper.",
    sprintf("z <- stats::na.omit(data[, %s, drop = FALSE])", paste(deparse(vars), collapse = "")),
    if (standardize) "z[] <- lapply(z, function(v) as.numeric(scale(v)))",
    "# Equal weights. The two-step approach: the composites' scores (averages of their components), then the paths.",
    sprintf("scores <- data.frame(%s)", paste(scores, collapse = ", ")),
    sprintf("fit_twostep <- sem(%s, data = scores, fixed.x = FALSE)", paste(deparse(paste(structural, collapse = "\n")), collapse = "")),
    fit_lines(spec)
  )
  # The phantom-variable and blended H-O specifications with free weights fix one weight per composite at 1: the
  # last component's, as the paper, unless the refined H-O puts its weight near zero (below half the largest in
  # size), where that scaling is ill-conditioned and the fit can stall or stop elsewhere: then the component with
  # the largest weight. So the refined H-O is fitted first, and these two are built from its weights.
  env <- ps_run(body, b$inputs)
  refined_w <- ps_cc_refined_weights(env$fit_refined_free, comps, aux)
  scaled <- lapply(setNames(names(comps), names(comps)), function(cn) {
    x <- comps[[cn]]
    w <- abs(vapply(x, function(v) refined_w[[cn]][[v]]$est, 0))
    s0 <- if (w[length(x)] >= 0.5 * max(w)) x[length(x)] else x[which.max(w)]
    c(setdiff(x, s0), s0)
  })
  aux_s <- lapply(setNames(names(comps), names(comps)), function(cn) {
    a <- aux[[cn]]
    a$p <- a$p[scaled[[cn]]]
    a
  })
  # Starting values that are the refined H-O's solution in these scalings: with r = w / w_s (the scaling
  # component's weight 1), the phantom loadings L = 1 / r and the composite's loadings on the phantom variables
  # lam = w * (the refined composite loading), and the blended effects r.
  lam_r <- lavInspect(env$fit_refined_free, "est")$lambda
  start <- lapply(setNames(names(comps), names(comps)), function(cn) {
    x <- scaled[[cn]]
    w <- vapply(x, function(v) refined_w[[cn]][[v]]$est, 0)
    r <- w / w[length(x)]
    list(L = 1 / r, lam = w * lam_r[x, cn], w = r)
  })
  spec2 <- list(
    phantom_free = ps_cc_phantom(scaled, aux_s, structural, outcomes, free = TRUE, start = start),
    blended_free = ps_cc_blended(scaled, aux_s, structural, outcomes, free = TRUE, start = start)
  )
  if (export) {
    return(ps_script(
      "Composite specifications (Henseler, Yu, Schamberger, Hancock & Schuberth)", "lavaan", b$inputs,
      c(body, fit_lines(spec2)),
      c("summary(fit_twostep)", paste0("summary(fit_", c(names(spec), names(spec2)), ", fit.measures = TRUE)"))
    ))
  }
  # (each in its own run: one that fails or stops elsewhere is reported as such, the others are kept)
  for (k in names(spec2)) {
    run <- tryCatch(ps_run(fit_lines(spec2[k]), as.list(env, all.names = TRUE)), error = function(e) e)
    if (inherits(run, "error")) {
      env$.warnings <- c(env$.warnings, paste0(k, ": ", conditionMessage(run)))
    } else {
      env[[paste0("fit_", k)]] <- run[[paste0("fit_", k)]]
      env$.warnings <- unique(c(env$.warnings, run$.warnings))
    }
  }
  back <- ps_cb_back(b)
  nm <- function(x) ps_back(x, back)
  exo <- setdiff(names(comps), outcomes)
  pairs <- if (length(exo) > 1) utils::combn(exo, 2, simplify = FALSE) else list()
  num <- function(v) if (length(v) && is.finite(v[1])) unname(v[1]) else NULL
  fitm <- function(f) {
    fm <- fitMeasures(f, c("chisq", "df", "rmsea", "srmr", "aic", "bic"))
    lapply(as.list(fm), num)
  }
  r2_of <- function(f) {
    r2 <- lavInspect(f, "r2")
    lapply(setNames(outcomes, nm(outcomes)), function(o) num(r2[o]))
  }
  est_of <- function(pe, lhs, op, rhs) {
    # (a defined parameter by its name only: its rhs is the expression)
    if (is.null(rhs)) {
      hit <- pe$lhs == lhs & pe$op == op
    } else {
      hit <- pe$lhs == lhs & pe$op == op & pe$rhs == rhs
      if (!any(hit)) hit <- pe$lhs == rhs & pe$op == op & pe$rhs == lhs
    }
    if (!any(hit)) return(list(est = NULL, se = NULL))
    list(est = num(pe$est[hit]), se = num(pe$se[hit]))
  }
  equal_of <- function(f, derived = FALSE) {
    pe <- parameterEstimates(f)
    list(
      paths = lapply(paths, function(p) {
        if (derived) est_of(pe, onestep$gamma[[paste(p, collapse = " ")]], ":=", NULL) else est_of(pe, p[2], "~", p[1])
      }),
      covariances = if (derived) lapply(pairs, function(x) list(est = NULL, se = NULL)) else lapply(pairs, function(x) est_of(pe, x[1], "~~", x[2])),
      fit = fitm(f),
      r2 = if (derived) NULL else r2_of(f)
    )
  }
  equal <- list(twostep = equal_of(env$fit_twostep))
  if (!is.null(spec$onestep_eq)) equal$onestep <- equal_of(env$fit_onestep_eq, derived = TRUE)
  for (k in c("pseudo", "refined", "phantom", "blended")) equal[[k]] <- equal_of(env[[paste0("fit_", k, "_eq")]])
  free_of <- function(f, weights) {
    ss <- standardizedSolution(f)
    std_of <- function(lhs, op, rhs) {
      hit <- (ss$lhs == lhs & ss$op == op & ss$rhs == rhs) | (op == "~~" & ss$lhs == rhs & ss$op == op & ss$rhs == lhs)
      if (!any(hit)) return(list(est = NULL, se = NULL))
      list(est = num(ss$est.std[hit]), se = num(ss$se[hit]))
    }
    list(
      weights = weights,
      paths = lapply(paths, function(p) std_of(p[2], "~", p[1])),
      covariances = lapply(pairs, function(x) std_of(x[1], "~~", x[2])),
      fit = fitm(f),
      r2 = r2_of(f)
    )
  }
  # Weights: the refined H-O's from the inverse of its loadings (delta method); the phantom-variable H-O's as the
  # inverted phantom loadings (:=); the blended H-O's as the components' effects on its phantom variable.
  wt <- function(pe, label) {
    hit <- pe$label == label & pe$op %in% c("~", ":=")
    if (!any(hit)) return(list(est = 1, se = NULL))
    list(est = num(pe$est[hit]), se = num(pe$se[hit]))
  }
  weight_rows <- function(src) {
    unlist(lapply(names(comps), function(cn) {
      lapply(comps[[cn]], function(v) c(list(composite = nm(cn), component = nm(v)), src(cn, v)))
    }), recursive = FALSE)
  }
  free <- list(refined = free_of(env$fit_refined_free, weight_rows(function(cn, v) refined_w[[cn]][[v]])))
  chisq_refined <- unname(fitMeasures(env$fit_refined_free, "chisq"))
  for (k in c("phantom", "blended")) {
    f <- env[[paste0("fit_", k, "_free")]]
    # (equivalent to the refined H-O: the same chi-square when it reached the same solution)
    ok <- !is.null(f) && isTRUE(lavInspect(f, "converged")) &&
      abs(unname(fitMeasures(f, "chisq")) - chisq_refined) <= 1e-3 * max(1, chisq_refined)
    free[[k]] <- if (ok) {
      pe <- parameterEstimates(f)
      free_of(f, weight_rows(function(cn, v) wt(pe, paste0("w_", v))))
    } else {
      list(failed = "lavaan did not reach the refined H-O's solution (the three specifications are equivalent): its estimates are not shown.")
    }
  }
  ps_json(list(
    paths = lapply(paths, function(p) list(from = nm(p[1]), to = nm(p[2]))),
    covariances = lapply(pairs, function(x) list(a = nm(x[1]), b = nm(x[2]))),
    outcomes = as.list(nm(outcomes)),
    standardized = standardize,
    onestep = if (length(mediating)) "A composite is both predicted and predicting: the one-step approach has no way to model it." else NULL,
    equal = equal,
    free = free,
    n = nrow(env$z),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Covariances that make the equal-weight H-O and pseudo-indicator models saturated (the two-step approach at the
#' components): among the exogenous composites and all excrescent variables, and of the outcomes' disturbances with
#' the excrescent variables. With free weights the excrescent variables covary within their composite only.
ps_cc_covariances <- function(comps, aux, outcomes, free) {
  nus <- unlist(lapply(aux, `[[`, "nu"), use.names = FALSE)
  exo <- setdiff(names(comps), outcomes)
  out <- character(0)
  pair <- function(a, b, fixed = "") paste0(a, " ~~ ", fixed, b)
  if (!free) {
    all <- c(exo, nus)
    for (i in seq_along(all)) for (j in seq_along(all)) if (i < j) out <- c(out, pair(all[i], all[j]))
    for (o in outcomes) for (v in nus) out <- c(out, pair(o, v))
    return(out)
  }
  for (cn in names(comps)) {
    own <- aux[[cn]]$nu
    others <- c(setdiff(nus, own), names(comps))
    for (a in own) for (b in others) out <- c(out, pair(a, b, "0*"))
    if (length(own) > 1) for (i in seq_along(own)) for (j in seq_along(own)) if (i < j) out <- c(out, pair(own[i], own[j]))
  }
  # (each pair once)
  key <- vapply(strsplit(sub(" ~~ (0\\*)?", " ", out), " "), function(x) paste(sort(x), collapse = " "), "")
  out[!duplicated(key)]
}

#' The refined H-O specification: the composite loads on its components; excrescent variable j on components j
#' (free, or -1) and j + 1 (1). Equal weights: every composite loading 1 (the average); free: the last fixed at 1.
ps_cc_refined <- function(comps, aux, structural, outcomes, free) {
  l <- character(0)
  for (cn in names(comps)) {
    x <- comps[[cn]]
    k <- length(x)
    l <- c(l, if (free) {
      paste0(cn, " =~ 1*", x[k], paste0(" + start(1)*", x[-k], collapse = ""))
    } else {
      paste0(cn, " =~ ", paste0("1*", x, collapse = " + "))
    })
    for (j in seq_len(k - 1)) {
      l <- c(l, paste0(aux[[cn]]$nu[j], " =~ 1*", x[j + 1], " + ", if (free) "start(-1)*" else "-1*", x[j]))
    }
  }
  c(l, structural, paste0(unlist(comps), " ~~ 0*", unlist(comps)), ps_cc_covariances(comps, aux, outcomes, free))
}

#' The phantom-variable H-O specification: each component x_i the sole indicator of a phantom variable p_i (x = L p,
#' no residual), the composite the sum of its phantom variables' loadings constrained to 1, so that its weights are
#' 1 / L; excrescent variables on the phantom variables with -1 and 1. Equal weights: L = k; free: the last L at 1.
ps_cc_phantom <- function(comps, aux, structural, outcomes, free, start = NULL) {
  l <- character(0)
  cons <- character(0)
  for (cn in names(comps)) {
    x <- comps[[cn]]
    k <- length(x)
    p <- aux[[cn]]$p
    lab <- paste0("L_", x)
    lam <- paste0("lam_", x)
    # (starting values: the refined H-O's solution, when given; otherwise lavaan's and equal shares)
    st_L <- if (is.null(start)) rep("", k) else paste0("start(", ps_cc_num(start[[cn]]$L[x]), ")*")
    st_lam <- if (is.null(start)) rep(paste0("start(", 1 / k, ")*"), k) else paste0("start(", ps_cc_num(start[[cn]]$lam[x]), ")*")
    for (i in seq_len(k)) {
      l <- c(l, paste0(p[i], " =~ ", if (!free) {
        paste0(k, "*", x[i])
      } else if (i == k) {
        paste0("1*", x[i])
      } else {
        paste0("NA*", x[i], " + ", st_L[i], lab[i], "*", x[i])
      }))
    }
    l <- c(l, paste0(cn, " =~ ", if (free) {
      paste0("NA*", p[1], " + ", paste0(st_lam, lam, "*", p, collapse = " + "))
    } else {
      paste0(1 / k, "*", p, collapse = " + ")
    }))
    if (free) cons <- c(cons, paste(paste(lam, collapse = " + "), "== 1"))
    for (j in seq_len(k - 1)) l <- c(l, paste0(aux[[cn]]$nu[j], " =~ 1*", p[j + 1], " + -1*", p[j]))
    l <- c(l, paste0(p, " ~~ 0*", p))
    if (free) l <- c(l, paste0("w_", x[-k], " := 1/", lab[-k]))
  }
  c(l, structural, paste0(unlist(comps), " ~~ 0*", unlist(comps)), cons, ps_cc_covariances(comps, aux, outcomes, free))
}

#' The blended H-O specification: the last component the pseudo indicator, x_k = (1/w_k) eta - p, with the phantom
#' variable p = sum_j (w_j / w_k) x_j (no disturbance); one excrescent variable on each other component. Equal
#' weights: 1/w_k = k and the effects 1; free: w_k = 1, the effects are the other weights.
ps_cc_blended <- function(comps, aux, structural, outcomes, free, start = NULL) {
  l <- character(0)
  for (cn in names(comps)) {
    x <- comps[[cn]]
    k <- length(x)
    ps <- x[k]
    rest <- x[-k]
    pb <- aux[[cn]]$pb
    l <- c(
      l,
      paste0(cn, " =~ ", if (free) "1*" else paste0(k, "*"), ps, paste0(if (free) " + start(1)*" else " + 1*", rest, collapse = "")),
      paste0(pb, " =~ -1*", ps),
      paste0(pb, " ~~ 0*", pb),
      paste0(pb, " ~ ", paste0(if (free) paste0(if (is.null(start)) "" else paste0("start(", ps_cc_num(start[[cn]]$w[rest]), ")*"), "w_", rest, "*") else "1*", rest, collapse = " + ")),
      paste0(aux[[cn]]$nu, " =~ 1*", rest)
    )
  }
  # (the phantom variables have no disturbance: nothing covaries with them)
  pbs <- vapply(aux, `[[`, "", "pb")
  others <- c(pbs, outcomes)
  for (i in seq_along(pbs)) for (o in setdiff(others, pbs[seq_len(i)])) l <- c(l, paste0(pbs[i], " ~~ 0*", o))
  c(l, structural, paste0(unlist(comps), " ~~ 0*", unlist(comps)), ps_cc_covariances(comps, aux, outcomes, free))
}

#' A number for lavaan syntax (start values): finite, six significant digits.
ps_cc_num <- function(v) {
  v <- as.numeric(v)
  if (any(!is.finite(v))) stop("The refined H-O solution has a weight of zero or no estimate: the composite cannot be scaled.")
  format(signif(v, 6), scientific = FALSE, trim = TRUE)
}

#' The pseudo-indicator approach with equal weights: the first component x_1 = k eta - sum of the others; the other
#' components and the exogenous composites covary freely, and the outcomes' disturbances with the other components.
ps_cc_pseudo <- function(comps, structural, outcomes) {
  l <- character(0)
  others <- character(0)
  for (cn in names(comps)) {
    x <- comps[[cn]]
    k <- length(x)
    l <- c(
      l,
      paste0(cn, " =~ ", k, "*", x[1]),
      paste0(x[1], " ~ ", paste0("-1*", x[-1], collapse = " + ")),
      paste0(x[1], " ~~ 0*", x[1])
    )
    others <- c(others, x[-1])
  }
  exo <- c(setdiff(names(comps), outcomes), others)
  cov <- character(0)
  for (i in seq_along(exo)) for (j in seq_along(exo)) if (i < j) cov <- c(cov, paste(exo[i], "~~", exo[j]))
  for (o in outcomes) for (v in others) cov <- c(cov, paste(o, "~~", v))
  c(l, structural, cov)
}

#' The modified one-step approach with equal weights: each predictor composite formative (its average, no
#' disturbance), the outcomes' components regressed on the predictor composites with uncorrelated residuals, and
#' the composite paths derived as the averages of those effects (:=).
ps_cc_onestep <- function(comps, paths, outcomes, fresh) {
  l <- character(0)
  defs <- character(0)
  gamma <- list()
  for (cn in setdiff(names(comps), outcomes)) {
    x <- comps[[cn]]
    l <- c(l, paste0(cn, " <~ ", paste0(1 / length(x), "*", x, collapse = " + ")))
  }
  # (labels by position, from fresh: built from names they could collide, A_b and b_y1 against A and b_y1_)
  for (o in outcomes) {
    x <- comps[[o]]
    k <- length(x)
    srcs <- vapply(Filter(function(p) p[2] == o, paths), `[`, "", 1)
    g <- matrix(vapply(seq_len(length(srcs) * k), function(i) fresh(paste0("g", i, "_", o)), ""), length(srcs), k)
    for (j in seq_len(k)) l <- c(l, paste0(x[j], " ~ ", paste0(g[, j], "*", srcs, collapse = " + ")))
    for (i in seq_len(k - 1)) for (j in (i + 1):k) l <- c(l, paste0(x[i], " ~~ 0*", x[j]))
    for (si in seq_along(srcs)) {
      gamma[[paste(srcs[si], o)]] <- fresh(paste0("gamma_", srcs[si], "_", o))
      defs <- c(defs, paste0(gamma[[paste(srcs[si], o)]], " := ", paste0(1 / k, "*", g[si, ], collapse = " + ")))
    }
  }
  list(lines = c(l, defs), gamma = gamma)
}

#' The refined H-O weights: the composite's row of the inverse of its loading matrix (components by composite and
#' excrescent variables), with delta-method standard errors from the loadings' covariance matrix.
ps_cc_refined_weights <- function(fit, comps, aux) {
  pt <- parTable(fit)
  V <- lavInspect(fit, "vcov")
  est <- lavInspect(fit, "est")$lambda
  lapply(setNames(names(comps), names(comps)), function(cn) {
    x <- comps[[cn]]
    cols <- c(cn, aux[[cn]]$nu)
    Lam <- est[x, cols, drop = FALSE]
    free <- pt[pt$op == "=~" & pt$lhs %in% cols & pt$rhs %in% x & pt$free > 0, ]
    w_of <- function(theta) {
      L <- Lam
      for (i in seq_len(nrow(free))) L[free$rhs[i], free$lhs[i]] <- theta[i]
      solve(L)[1, ]
    }
    theta <- vapply(seq_len(nrow(free)), function(i) Lam[free$rhs[i], free$lhs[i]], 0)
    J <- vapply(seq_along(theta), function(i) {
      h <- 1e-6 * max(1, abs(theta[i]))
      up <- theta
      dn <- theta
      up[i] <- up[i] + h
      dn[i] <- dn[i] - h
      (w_of(up) - w_of(dn)) / (2 * h)
    }, numeric(length(x)))
    J <- matrix(J, nrow = length(x))
    idx <- match(paste0(free$lhs, "=~", free$rhs), rownames(V))
    S <- V[idx, idx, drop = FALSE]
    w <- w_of(theta)
    se <- sqrt(pmax(0, diag(J %*% S %*% t(J))))
    setNames(lapply(seq_along(x), function(i) list(est = unname(w[i]), se = unname(se[i]))), x)
  })
}

#' The prefix of the factors that carry new parameters (Mplus NEW) in lavaan syntax; kept out of every result.
PS_NEW_PREFIX <- "ps_new_"

#' Whether a lavaan name is a factor carrying a new parameter.
ps_is_new_carrier <- function(x) startsWith(as.character(x), PS_NEW_PREFIX)

#' lavaan lines for new parameters (Mplus MODEL CONSTRAINT: NEW): each the loading of a factor with variance 0 on
#' `carrier` (an observed variable of the model), with its covariances with every factor of `lines` (and with the
#' other carriers) fixed at 0, and its mean at 0 when the model has a mean structure (`fix_mean`). The loading's
#' label is the parameter's name, so constraints can use it; its starting value is the one given (lavaan's own
#' start of a loading otherwise).
ps_new_parameter_lines <- function(pars, lines, carrier, two_level, fix_mean) {
  if (!length(pars)) {
    return(character(0))
  }
  if (two_level) stop("New parameters are not available in two-level models.")
  if (length(pars) > 100) stop("Too many new parameters in the request.")
  names_new <- vapply(pars, function(q) ps_label(q$name), "")
  if (anyDuplicated(names_new)) stop("Duplicate new parameter in the request.")
  # (the factors of the model so far: the left-hand side of its =~ and <~ statements)
  lhs <- sub("^\\s*([A-Za-z.][A-Za-z0-9_.]*)\\s*(=~|<~).*$", "\\1", lines[grepl("^\\s*[A-Za-z.][A-Za-z0-9_.]*\\s*(=~|<~)", lines)])
  factors <- unique(lhs)
  carriers <- paste0(PS_NEW_PREFIX, names_new)
  out <- character(0)
  for (i in seq_along(pars)) {
    q <- pars[[i]]
    start <- if (!is.null(q$start)) {
      if (!(is.numeric(q$start) && length(q$start) == 1 && is.finite(q$start))) {
        stop("Invalid starting value of a new parameter in the request.")
      }
      sprintf(" + start(%s)*%s", format(q$start, digits = 15), carrier)
    } else {
      ""
    }
    ph <- carriers[i]
    others <- c(factors, carriers[-seq_len(i)])
    out <- c(
      out,
      sprintf(
        "%s =~ NA*%s + %s*%s%s   # the new parameter %s (Mplus NEW): a loading of a factor with variance 0",
        ph, carrier, names_new[i], carrier, start, names_new[i]
      ),
      sprintf("%s ~~ 0*%s", ph, ph),
      if (length(others)) sprintf("%s ~~ %s", ph, paste0("0*", others, collapse = " + ")),
      if (fix_mean) sprintf("%s ~ 0*1", ph)
    )
  }
  out
}

#' The staged start of a model with new parameters (Mplus NEW): when every new parameter has a starting value and the
#' fit is a single sem() call, the model with each new parameter replaced by its starting value in the constraints
#' and defined parameters (and its carrier factor left out) is fitted first, and the full model starts from its
#' estimates, bar the parameters a constraint sets from a new parameter (label == f(gamma)): those start at lavaan's
#' own values, as from a point that satisfies the constraints already lavaan's constrained optimiser stops at once.
#' NULL otherwise. Returns the lines to put before the fit and the fit call with its start.
ps_new_parameter_staging <- function(pars, lines, call) {
  if (!length(pars) || length(call) != 1 || !startsWith(call, "fit <- sem(model,")) {
    return(NULL)
  }
  if (!all(vapply(pars, function(q) is.numeric(q$start) && length(q$start) == 1 && is.finite(q$start), TRUE))) {
    return(NULL)
  }
  names_new <- vapply(pars, function(q) ps_label(q$name), "")
  held <- lines[!ps_is_new_carrier(sub("^\\s*([A-Za-z_.][A-Za-z0-9_.]*).*$", "\\1", lines))]
  rule <- grepl("==|:=|[<>]", held)
  # (the labels set from a new parameter: alone on one side of an == constraint whose other side uses one)
  uses_new <- function(x) any(vapply(names_new, function(nm) grepl(paste0("\\b", nm, "\\b"), x), TRUE))
  set_labels <- character(0)
  for (h in held[grepl("==", held, fixed = TRUE)]) {
    sides <- trimws(strsplit(h, "==", fixed = TRUE)[[1]])
    if (length(sides) != 2) next
    for (k in 1:2) {
      if (grepl("^[A-Za-z][A-Za-z0-9_]*$", sides[k]) && uses_new(sides[3 - k])) set_labels <- c(set_labels, sides[k])
    }
  }
  for (i in seq_along(pars)) {
    held[rule] <- gsub(
      paste0("\\b", names_new[i], "\\b"), sprintf("(%s)", format(pars[[i]]$start, digits = 15)), held[rule]
    )
  }
  held_values <- paste(
    vapply(pars, function(q) sprintf("%s = %s", q$name, format(q$start, digits = 15)), ""),
    collapse = ", "
  )
  list(
    lines = c(
      sprintf("# Starting values: the model with the new parameters at their starting values (%s), whose", held_values),
      "# constraints then fix the loadings they set; the full model starts from its estimates, bar those loadings",
      "# (from a point that satisfies the constraints already, lavaan's constrained optimiser would stop at once).",
      "model_start <- '",
      paste0("  ", held),
      "'",
      sub("^fit <- sem\\(model,", "fit_start <- sem(model_start,", call),
      "start_values <- parTable(fit_start)",
      if (length(set_labels)) {
        sprintf("start_values <- start_values[!start_values$label %%in%% %s, ]", ps_q(unique(set_labels)))
      }
    ),
    call = sub("\\)$", ", start = start_values)", call)
  )
}

#' lavInspect(fit, "cor.all") or "cor.lv" (the implied correlations, per block) without the factors that carry new
#' parameters: their variance is 0 by design, their correlations undefined (cov2cor would warn of them).
ps_cor_without_carriers <- function(fit, what) {
  if (!what %in% c("cor.all", "cor.lv")) stop("Invalid correlation matrix requested.")
  covs <- lavaan::lavInspect(fit, if (what == "cor.all") "cov.all" else "cov.lv")
  one <- function(m) {
    m <- unclass(m)
    keep <- !ps_is_new_carrier(rownames(m))
    stats::cov2cor(m[keep, keep, drop = FALSE])
  }
  if (is.matrix(covs)) one(covs) else lapply(covs, one)
}
