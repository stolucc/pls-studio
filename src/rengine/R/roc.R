# ROC analysis with pROC (Robin et al. 2011): the ROC curve of a predictor (a data column, or the fitted probabilities
# of a logistic regression on chosen predictors) for a binary outcome, its AUC with a DeLong or bootstrap confidence
# interval, the optimal cut-point (Youden's J or the point closest to the top-left corner) with sensitivity,
# specificity, PPV and NPV, the partial AUC over a range of specificity or sensitivity, and the comparison of two ROC
# curves by DeLong's test: two predictors on the same cases (paired) or one predictor in two groups (unpaired).
# Estimation is pROC's; this file writes the script and shapes the output.

#' One ROC curve's points (1 - specificity, sensitivity), from the curve's start to its end.
ps_roc_points <- function(r) {
  list(fpr = I(1 - r$specificities), tpr = I(r$sensitivities))
}

#' The cut-points coords() returns (several rows when tied).
ps_roc_cuts <- function(cut) {
  cut <- as.data.frame(cut)
  lapply(seq_len(nrow(cut)), function(i) {
    list(
      threshold = cut$threshold[i],
      sensitivity = cut$sensitivity[i],
      specificity = cut$specificity[i],
      ppv = cut$ppv[i],
      npv = cut$npv[i],
      accuracy = cut$accuracy[i],
      # (coords' youden is sensitivity + specificity: Youden's J is that minus 1)
      youden = cut$sensitivity[i] + cut$specificity[i] - 1
    )
  })
}

ps_roc <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  response <- req$response
  if (!(is.character(response) && length(response) == 1 && nzchar(response))) {
    stop("Choose the outcome column.")
  }
  source <- req$source %||% "column"
  if (!source %in% c("column", "logistic")) stop("Invalid predictor source in the request.")
  predictor <- req$predictor %||% ""
  predictors <- as.character(unlist(req$predictors))
  if (source == "column" && !nzchar(predictor)) stop("Choose the predictor column.")
  if (source == "logistic" && !length(predictors)) {
    stop("Choose the predictors of the logistic regression.")
  }
  # Interaction terms of the logistic regression: products of two or more of its predictors (a:b in R)
  # (terms of equal length arrive from JSON as a matrix, one row per term)
  interactions <- ps_string_rows(req$interactions %||% list())
  if (length(interactions) && source != "logistic") {
    stop("Interaction terms are for the logistic regression's predictors.")
  }
  for (t in interactions) {
    if (length(t) < 2 || anyDuplicated(t) || !all(t %in% predictors)) {
      stop("Each interaction term needs two or more different predictors of the logistic regression.")
    }
  }
  direction <- req$direction %||% "auto"
  if (!direction %in% c("auto", "<", ">")) stop("Invalid direction in the request.")
  ci_method <- req$ciMethod %||% "delong"
  if (!ci_method %in% c("delong", "bootstrap", "hanley")) stop("Invalid interval method in the request.")
  boot_n <- as.integer(ps_number(req$bootN %||% 2000, "number of bootstrap samples"))
  if (boot_n < 100 || boot_n > 1e5) stop("Invalid number of bootstrap samples in the request.")
  seed <- as.integer(ps_number(req$seed %||% 1, "seed"))
  best_method <- req$cutpoint %||% "youden"
  if (!best_method %in% c("youden", "closest.topleft")) stop("Invalid cut-point method in the request.")
  compare <- req$compare %||% "none"
  if (!compare %in% c("none", "paired", "groups")) stop("Invalid comparison in the request.")
  predictor2 <- req$predictor2 %||% ""
  group <- req$group %||% ""
  if (compare == "paired" && !nzchar(predictor2)) stop("Choose the second predictor.")
  if (compare == "groups" && !nzchar(group)) stop("Choose the grouping column.")
  compare_method <- req$compareMethod %||% "delong"
  if (!compare_method %in% c("delong", "bootstrap", "venkatraman")) stop("Invalid comparison test in the request.")
  # DeLong's unpaired test: its statistic against the normal distribution (Hanley & McNeil 1983; DeLong et al. 1988;
  # Stata's roccomp, by()), or against pROC's t with Welch-type degrees of freedom.
  unpaired_ref <- req$unpairedReference %||% "normal"
  if (!unpaired_ref %in% c("normal", "t")) stop("Invalid reference distribution in the request.")
  pauc <- req$pauc
  conf <- ps_number(req$confidence %||% 0.95, "confidence level")
  positive <- req$positive
  if (!is.null(positive)) positive <- ps_number(positive, "positive outcome value")

  cols <- unique(c(
    response,
    if (source == "column") predictor else predictors,
    if (compare == "paired") predictor2,
    if (compare == "groups") group
  ))
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  y <- v[[response]]
  x <- if (source == "column") v[[predictor]] else ".predicted"
  # The outcome's two values: controls first, cases (the positive value) second.
  levels_line <- if (is.null(positive)) {
    "lv <- values  # controls: the lower value; cases: the higher"
  } else {
    sprintf("lv <- c(values[values != %s], %s)  # controls, then cases", ps_num(positive), ps_num(positive))
  }
  # (`dir`: R code for the direction, a quoted choice or the main curve's `curve$direction`)
  roc_call <- function(rows, pred, dir, extra = "") {
    sprintf(
      "roc(data$%s%s, data$%s%s, levels = lv, direction = %s%s, quiet = TRUE)",
      y,
      rows,
      pred,
      rows,
      dir,
      extra
    )
  }
  # The comparisons' curves take the main curve's direction: with "auto" each would pick the direction giving an
  # AUC above 0.5, so a predictor working the other way in one group (or a second predictor working the other way)
  # would be reported with a flipped AUC, and DeLong's test would compare curves of different directions.
  same_dir <- "curve$direction"
  ci_line <- if (ci_method == "delong") {
    sprintf("auc_ci <- ci.auc(curve, conf.level = %s, method = \"delong\")", ps_num(conf))
  } else if (ci_method == "hanley") {
    c(
      "# Hanley & McNeil (1982): the AUC's standard error, with Q1 and Q2 counted from the data as in their",
      "# Table II (tied pairs counted as there), and the asymptotic normal interval",
      "A <- as.numeric(curve$auc)",
      "n_cases <- length(curve$cases)",
      "n_controls <- length(curve$controls)",
      "# Scores turned so that cases score higher than controls",
      "turn <- if (curve$direction == \">\") -1 else 1",
      "case_scores <- turn * curve$cases",
      "control_scores <- turn * curve$controls",
      "# Q1: the chance that two random cases both score above one random control",
      "cases_above <- vapply(control_scores, function(s) sum(case_scores > s), numeric(1))",
      "cases_tied <- vapply(control_scores, function(s) sum(case_scores == s), numeric(1))",
      "Q1 <- sum(cases_above^2 + cases_above * cases_tied + cases_tied^2 / 3) / (n_cases^2 * n_controls)",
      "# Q2: the chance that one random case scores above two random controls",
      "controls_below <- vapply(case_scores, function(s) sum(control_scores < s), numeric(1))",
      "controls_tied <- vapply(case_scores, function(s) sum(control_scores == s), numeric(1))",
      "Q2 <- sum(controls_below^2 + controls_below * controls_tied + controls_tied^2 / 3) / (n_controls^2 * n_cases)",
      "hanley_se <- sqrt((A * (1 - A) + (n_cases - 1) * (Q1 - A^2) + (n_controls - 1) * (Q2 - A^2)) / (n_cases * n_controls))",
      sprintf("auc_ci <- A + c(-1, 0, 1) * qnorm(1 - (1 - %s) / 2) * hanley_se", ps_num(conf))
    )
  } else {
    c(
      sprintf("set.seed(%d)", seed),
      sprintf(
        "auc_ci <- ci.auc(curve, conf.level = %s, method = \"bootstrap\", boot.n = %d, boot.stratified = TRUE)",
        ps_num(conf),
        boot_n
      )
    )
  }
  pauc_lines <- NULL
  if (!is.null(pauc)) {
    focus <- pauc$focus %||% "specificity"
    if (!focus %in% c("specificity", "sensitivity")) stop("Invalid partial AUC focus in the request.")
    from <- ps_number(pauc$from, "partial AUC range")
    to <- ps_number(pauc$to, "partial AUC range")
    if (from < 0 || to > 1 || from >= to) stop("Invalid partial AUC range in the request.")
    correct <- isTRUE(pauc$correct)
    # The estimator: pROC's trapezoidal area under the empirical curve, or the empirical (placement value) estimator
    # of Dodd & Pepe (2003; Pepe 2003, section 5.2; Stata's rocreg, pauc()), over a range of false-positive rates.
    pauc_method <- pauc$method %||% "trapezoid"
    if (!pauc_method %in% c("trapezoid", "empirical")) stop("Invalid partial AUC estimator in the request.")
    empirical <- pauc_method == "empirical"
    if (empirical && focus != "specificity") {
      stop("The empirical partial AUC is offered over a range of specificity (false-positive rates).")
    }
    if (empirical && compare_method == "venkatraman") {
      stop("Venkatraman's test compares whole curves; choose the trapezoidal partial AUC or another test.")
    }
    pauc_args <- sprintf(
      "partial.auc = c(%s, %s), partial.auc.focus = \"%s\", partial.auc.correct = %s",
      ps_num(to),
      ps_num(from),
      focus,
      if (correct) "TRUE" else "FALSE"
    )
    emp_lines <- if (empirical) {
      c(
        "# Partial AUC by the empirical estimator (Dodd & Pepe 2003; Stata's rocreg, pauc()): each case's placement",
        "# value is the share of controls at or beyond its value; the partial area over the false-positive rates",
        "# t0 to t1 is the mean over the cases of max(0, t1 - max(t0, placement value)).",
        "pauc_emp <- function(cases, controls, direction) {",
        "  if (direction == \">\") {",
        "    cases <- -cases",
        "    controls <- -controls",
        "  }",
        "  placement <- vapply(cases, function(a) mean(controls >= a), 0)",
        sprintf("  t0 <- %s", ps_num(1 - to)),
        sprintf("  t1 <- %s", ps_num(1 - from)),
        "  area <- mean(pmax(0, t1 - pmax(t0, placement)))",
        if (correct) {
          c(
            "  # McClish's (1989) standardisation: 0.5 for the diagonal, 1 for a perfect test",
            "  lowest <- (t1^2 - t0^2) / 2",
            "  area <- (1 + (area - lowest) / (t1 - t0 - lowest)) / 2"
          )
        },
        "  area",
        "}"
      )
    }
    pauc_lines <- c(
      sprintf("# Partial AUC: %s from %s to %s", focus, ps_num(from), ps_num(to)),
      emp_lines,
      if (empirical) {
        "partial <- pauc_emp(curve$cases, curve$controls, curve$direction)"
      } else {
        sprintf("partial <- auc(curve, %s)", pauc_args)
      },
      if (ci_method == "bootstrap" && empirical) {
        c(
          sprintf("set.seed(%d)", seed),
          "# The bootstrap resamples the cases and the controls separately (stratified), as pROC's ci.auc",
          sprintf(
            "boots <- replicate(%d, pauc_emp(sample(curve$cases, replace = TRUE), sample(curve$controls, replace = TRUE), curve$direction))",
            boot_n
          ),
          sprintf(
            "partial_ci <- c(quantile(boots, %s, names = FALSE), partial, quantile(boots, %s, names = FALSE))",
            ps_num((1 - conf) / 2),
            ps_num(1 - (1 - conf) / 2)
          )
        )
      } else if (ci_method == "bootstrap") {
        c(
          sprintf("set.seed(%d)", seed),
          sprintf(
            "partial_ci <- ci.auc(partial, conf.level = %s, method = \"bootstrap\", boot.n = %d, boot.stratified = TRUE)",
            ps_num(conf),
            boot_n
          )
        )
      }
    )
  }
  compare_lines <- NULL
  if (compare != "none") {
    # The test's curves: with the bootstrap test and a partial AUC chosen, the curves carry the partial AUC, so the
    # test compares the partial AUCs (pROC's roc.test; Robin et al. 2011). DeLong's test compares full AUCs, and
    # Venkatraman's the whole curves.
    partial_test <- compare_method == "bootstrap" && !is.null(pauc)
    empirical_test <- partial_test && empirical
    extra <- if (partial_test && !empirical) paste0(", ", pauc_args) else ""
    paired <- compare == "paired"
    test_call <- function(a, b) {
      if (empirical_test) {
        resample <- if (paired) {
          c(
            "  # the same cases and controls for both predictors (paired)",
            sprintf("  i1 <- sample(length(%s$cases), replace = TRUE)", a),
            sprintf("  i0 <- sample(length(%s$controls), replace = TRUE)", a),
            sprintf("  pauc_emp(%s$cases[i1], %s$controls[i0], %s$direction) -", a, a, a),
            sprintf("    pauc_emp(%s$cases[i1], %s$controls[i0], %s$direction)", b, b, b)
          )
        } else {
          c(
            sprintf("  pauc_emp(sample(%s$cases, replace = TRUE), sample(%s$controls, replace = TRUE), %s$direction) -", a, a, a),
            sprintf("    pauc_emp(sample(%s$cases, replace = TRUE), sample(%s$controls, replace = TRUE), %s$direction)", b, b, b)
          )
        }
        return(c(
          sprintf("partial_a <- pauc_emp(%s$cases, %s$controls, %s$direction)", a, a, a),
          sprintf("partial_b <- pauc_emp(%s$cases, %s$controls, %s$direction)", b, b, b),
          sprintf("set.seed(%d)", seed),
          "# The bootstrap test of the two partial AUCs (as pROC's roc.test, stratified): D = difference / its",
          "# bootstrap standard deviation, against the normal distribution",
          sprintf("differences <- replicate(%d, {", boot_n),
          resample,
          "})",
          "test <- list(statistic = c(D = (partial_a - partial_b) / sd(differences)))",
          "test$p.value <- 2 * pnorm(-abs(unname(test$statistic)))"
        ))
      }
      if (compare_method == "delong" && paired) {
        sprintf("test <- roc.test(%s, %s, method = \"delong\", paired = TRUE, conf.level = %s)", a, b, ps_num(conf))
      } else if (compare_method == "delong" && unpaired_ref == "normal") {
        c(
          sprintf("test <- roc.test(%s, %s, method = \"delong\", paired = FALSE)", a, b),
          "# The statistic D = (AUC1 - AUC2) / sqrt(var1 + var2) against the normal distribution (Hanley & McNeil 1983;",
          "# Stata's roccomp), not pROC's t with Welch-type degrees of freedom",
          "test$p.value <- 2 * pnorm(-abs(unname(test$statistic)))",
          "test$parameter <- NULL"
        )
      } else if (compare_method == "delong") {
        sprintf("test <- roc.test(%s, %s, method = \"delong\", paired = FALSE)", a, b)
      } else {
        c(
          sprintf("set.seed(%d)", seed),
          sprintf(
            "test <- roc.test(%s, %s, method = \"%s\", paired = %s, boot.n = %d%s)",
            a,
            b,
            compare_method,
            if (paired) "TRUE" else "FALSE",
            boot_n,
            if (compare_method == "bootstrap") ", boot.stratified = TRUE" else ""
          )
        )
      }
    }
    what <- c(
      delong = "DeLong's test of the two AUCs",
      bootstrap = if (partial_test) "the bootstrap test of the two partial AUCs" else "the bootstrap test of the two AUCs",
      venkatraman = "Venkatraman's permutation test of the two whole curves"
    )[[compare_method]]
    if (paired) {
      compare_lines <- c(
        sprintf("# The second predictor on the same cases (paired): %s", what),
        sprintf("curve_a <- %s", roc_call("", x, same_dir, extra)),
        sprintf("curve_b <- %s", roc_call("", v[[predictor2]], same_dir, extra)),
        test_call("curve_a", "curve_b")
      )
    } else {
      compare_lines <- c(
        sprintf("# The predictor in each group of %s (unpaired): %s", ps_comment(group), what),
        sprintf("groups <- sort(unique(data$%s))", v[[group]]),
        "if (length(groups) != 2) stop(\"The grouping column must have exactly two values.\")",
        sprintf("in_1 <- data$%s == groups[1]", v[[group]]),
        sprintf("curve_a <- %s", roc_call("[in_1]", x, same_dir, extra)),
        sprintf("curve_b <- %s", roc_call("[!in_1]", x, same_dir, extra)),
        test_call("curve_a", "curve_b")
      )
    }
  }
  body <- c(
    "suppressPackageStartupMessages(library(pROC))",
    sprintf("data <- data[complete.cases(data[, %s]), , drop = FALSE]", ps_q(unname(v[cols]))),
    sprintf("values <- sort(unique(data$%s))", y),
    "if (length(values) != 2) stop(\"The outcome must have exactly two values.\")",
    levels_line,
    if (source == "logistic") {
      c(
        "# The predictor: the fitted probabilities of a logistic regression",
        sprintf(
          "fit <- glm(I(%s == lv[2]) ~ %s, family = binomial, data = data)",
          y,
          paste(c(
            unname(v[predictors]),
            vapply(interactions, function(t) paste(unname(v[t]), collapse = ":"), "")
          ), collapse = " + ")
        ),
        "data$.predicted <- fitted(fit)"
      )
    },
    "# The ROC curve",
    sprintf("curve <- %s", roc_call("", x, encodeString(if (source == "logistic") "<" else direction, quote = '"'))),
    ci_line,
    if (ci_method == "hanley") {
      "auc_se <- hanley_se"
    } else {
      "auc_se <- sqrt(pROC::var(curve))  # DeLong's standard error of the AUC"
    },
    sprintf(
      "best <- coords(curve, \"best\", best.method = \"%s\", ret = c(\"threshold\", \"sensitivity\", \"specificity\", \"ppv\", \"npv\", \"accuracy\"), transpose = FALSE)",
      best_method
    )
  )
  report <- c(
    "curve",
    "auc_ci",
    "best",
    if (!is.null(pauc)) c("partial", if (ci_method == "bootstrap") "partial_ci"),
    if (compare != "none") "test",
    "plot(curve, print.auc = TRUE)"
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script("ROC analysis (pROC)", "pROC", inputs, c(body, pauc_lines, compare_lines), report))
  }
  env <- ps_run(c(body, pauc_lines, compare_lines), inputs)
  curve <- env$curve
  ci <- as.numeric(env$auc_ci)
  out <- list(
    n = nrow(env$data),
    cases = length(curve$cases),
    controls = length(curve$controls),
    levels = I(as.numeric(env$lv)),
    direction = curve$direction,
    auc = as.numeric(curve$auc),
    aucSe = env$auc_se,
    aucCi = list(low = ci[1], high = ci[3]),
    ciMethod = ci_method,
    curve = ps_roc_points(curve),
    best = ps_roc_cuts(env$best),
    cutpoint = best_method,
    warnings = env$.warnings,
    engine = ps_engine("pROC")
  )
  if (source == "logistic") {
    cs <- stats::coef(summary(env$fit))
    out$logistic <- lapply(seq_len(nrow(cs)), function(i) {
      list(
        term = ps_back_names(rownames(cs)[i], fr$back),
        est = cs[i, 1],
        se = cs[i, 2],
        z = cs[i, 3],
        p = cs[i, 4]
      )
    })
  }
  if (!is.null(pauc)) {
    pci <- if (is.null(env$partial_ci)) NULL else as.numeric(env$partial_ci)
    out$partial <- list(
      method = pauc$method %||% "trapezoid",
      value = as.numeric(env$partial),
      ciLow = if (is.null(pci)) NULL else pci[1],
      ciHigh = if (is.null(pci)) NULL else pci[3]
    )
  }
  if (compare != "none") {
    test <- env$test
    second <- if (compare == "paired") list(env$curve_b) else list(env$curve_a, env$curve_b)
    out$comparison <- list(
      type = compare,
      method = compare_method,
      reference = if (compare == "groups" && compare_method == "delong") unpaired_ref else NULL,
      partial = compare_method == "bootstrap" && !is.null(pauc),
      statistic = unname(test$statistic),
      # (DeLong's unpaired test and the bootstrap test print df; the bootstrap's is not a count of samples)
      df = if (is.null(test$parameter) || compare_method != "delong") NULL else unname(test$parameter),
      p = test$p.value,
      # the AUCs the test compares: partial ones when the curves carry a partial AUC
      aucs = if (!is.null(env$partial_a)) {
        I(c(env$partial_a, env$partial_b))
      } else {
        I(c(as.numeric(env$curve_a$auc), as.numeric(env$curve_b$auc)))
      },
      ciLow = if (is.null(test$conf.int)) NULL else test$conf.int[1],
      ciHigh = if (is.null(test$conf.int)) NULL else test$conf.int[2],
      groups = if (compare == "groups") I(as.numeric(env$groups)) else NULL,
      curves = lapply(second, ps_roc_points)
    )
  }
  ps_json(out)
}
