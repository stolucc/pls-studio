# Longitudinal models with lavaan: latent growth curves (lavaan::growth) and
# the random-intercept cross-lagged panel model (RI-CLPM; Hamaker, Kuiper &
# Grasman 2015, lavaan code after Mulder & Hamaker 2021), compared with the
# traditional cross-lagged panel model.

#' Data frame of the requested columns under syntactic names; the map back.
ps_long_frame <- function(req, cols) {
  at <- match(cols, req$data$names)
  if (anyNA(at)) stop("Column(s) not in the dataset: ", paste(cols[is.na(at)], collapse = ", "))
  df <- as.data.frame(lapply(at, function(i) ps_col(req$data$cols, i)))
  v <- ps_ident(cols)
  names(df) <- v
  ps_remember_names(setNames(cols, v))
  list(data = df, v = setNames(v, cols), back = setNames(cols, v))
}

#' lavaan options for the estimator and missing values. `what`: the analysis, for the refusal.
ps_long_options <- function(req, what = "Longitudinal models") {
  est <- req$estimator %||% "ML"
  if (!est %in% c("ML", "MLR")) stop(sprintf("%s use the ML or MLR estimator.", what))
  # (fiml: lavaan handles the missing values (FIML, pairwise, two-stage), so no rows are dropped beforehand)
  info <- req$information
  if (!is.null(info) && !(info %in% c("observed", "expected") && est == "ML")) {
    stop("Invalid information in the request: the observed or expected information is an option for ML.")
  }
  # (`extra`: the further lavaan arguments of the call: standard errors from the information chosen (observed: as
  # Mplus); absent: lavaan's default, the observed with FIML)
  list(
    est = est,
    fiml = !is.null(PS_LAVAAN_MISSING[[req$missing %||% ""]]),
    extra = if (!is.null(info)) sprintf(", information = \"%s\"", info) else ""
  )
}

ps_long_fit <- function(fit) {
  if (!isTRUE(lavaan::lavInspect(fit, "converged"))) {
    stop("The model did not converge, so it has no fit to report (a small sample, or a model the data do not identify).")
  }
  fm <- lavaan::fitMeasures(fit)
  keep <- intersect(c(
    "npar",
    "chisq",
    "df",
    "pvalue",
    "chisq.scaled",
    "df.scaled",
    "pvalue.scaled",
    "cfi",
    "tli",
    "cfi.robust",
    "tli.robust",
    "rmsea",
    "rmsea.ci.lower",
    "rmsea.ci.upper",
    "rmsea.robust",
    "srmr",
    "logl",
    "aic",
    "bic"
  ), names(fm))
  lapply(as.list(fm[keep]), as.numeric)
}

#' `also`: further rows to keep (ops and lhs), e.g. the occasions' residual variances and their regressions on time-varying covariates.
ps_long_estimates <- function(fit, back, lvs, also = NULL) {
  pe <- lavaan::parameterEstimates(fit, standardized = TRUE)
  keep <- pe$op %in% c("~1", "~~", "~", "=~") & pe$lhs %in% lvs
  for (a in also) keep <- keep | (pe$op == a$op & pe$lhs %in% a$lhs & (a$op != "~~" | pe$lhs == pe$rhs))
  pe <- pe[keep, ]
  # (several groups: each row gives its group's number, 1, 2, … in the order of lavaan's group labels)
  several <- lavaan::lavInspect(fit, "ngroups") > 1
  lapply(seq_len(nrow(pe)), function(i) {
    c(
      list(
        lhs = ps_back(pe$lhs[i], back), op = pe$op[i], rhs = ps_back(pe$rhs[i], back), est = pe$est[i],
        se = if (is.na(pe$se[i]) || pe$se[i] == 0) NULL else pe$se[i], z = if (is.na(pe$z[i])) NULL else pe$z[i],
        p = if (is.na(pe$pvalue[i])) NULL else pe$pvalue[i], std = pe$std.all[i]
      ),
      if (several) list(group = pe$group[i])
    )
  })
}

#' The model syntax of a growth model as written: lavaan syntax with variable names, numbers, operators and the
#' modifiers c() and start() only. lavaan evaluates modifiers and turns constraints (==, <, >, :=) into R code, so
#' every statement is checked on its parse tree (no function can be called in any spelling, (f)(x) included):
#' formulas (=~ ~ ~~ ~*~ <~ |) whose terms are a variable (or 1, or a:b) after modifiers that are numbers, NA,
#' labels or c() / start() of those; constraints whose sides are arithmetic over labels (ps_expr). Comments are
#' dropped; the statements are returned one per line, as checked.
ps_growth_syntax_text <- function(x) {
  if (!is.character(x) || length(x) != 1 || is.na(x) || nchar(x) > 20000) {
    stop("Invalid model syntax in the request.")
  }
  body <- gsub("[#!][^\n]*", "", x)
  if (!grepl("^[-A-Za-z0-9_ .+*/^()=~|:,;<>\n\r\t]*$", body)) {
    stop("The model syntax may contain only variable names, numbers, lavaan operators and the modifiers c() and start().")
  }
  statements <- ps_growth_statements(body)
  if (!length(statements)) stop("The model syntax is empty.")
  for (k in seq_along(statements)) {
    if (!ps_growth_statement_ok(statements[k])) {
      stop(sprintf(
        "Statement %d of the model syntax (%s) cannot be used: write formulas of variables with numbers, labels, c() and start() as modifiers, and constraints as arithmetic of labels and numbers (no other function).",
        k, substr(statements[k], 1, 80)
      ))
    }
  }
  paste(statements, collapse = "\n")
}

#' The statements of model syntax (comments already dropped): split at line ends and ;, a line that ends with an
#' operator (or a line that starts with one) joined to the next, as lavaan reads them.
ps_growth_statements <- function(body) {
  pieces <- trimws(gsub("[\t\r]", " ", strsplit(body, "[\n;]")[[1]]))
  pieces <- pieces[nzchar(pieces)]
  out <- character(0)
  for (p in pieces) {
    joins <- length(out) && (grepl("[-+*/^~=<>|:,(]$", out[length(out)]) || grepl("^[+*/^~=<>|:,)]", p))
    if (joins) {
      out[length(out)] <- paste(out[length(out)], p)
    } else {
      out <- c(out, p)
    }
  }
  out
}

#' A variable name in growth model syntax (lavaan reads it as a name, never evaluates it).
PS_GROWTH_NAME <- "^[A-Za-z][A-Za-z0-9_.]{0,99}$"

#' Whether one statement of growth model syntax is a formula or constraint of the allowed shape (see
#' ps_growth_syntax_text).
ps_growth_statement_ok <- function(st) {
  arith <- function(side) !inherits(try(ps_expr(trimws(side)), silent = TRUE), "try-error")
  sides <- function(op) strsplit(st, op, fixed = TRUE)[[1]]
  if (grepl(":=", st, fixed = TRUE)) {
    s <- sides(":=")
    return(length(s) == 2 && grepl("^[A-Za-z][A-Za-z0-9_]{0,30}$", trimws(s[1])) && arith(s[2]))
  }
  if (grepl("==", st, fixed = TRUE)) {
    s <- sides("==")
    return(length(s) == 2 && arith(s[1]) && arith(s[2]))
  }
  at <- regexpr("=~|~~|~\\*~|<~|~|\\|", st)
  if (at < 0) {
    # an inequality constraint
    for (op in c("<", ">")) {
      if (grepl(op, st, fixed = TRUE)) {
        s <- sides(op)
        return(length(s) == 2 && arith(s[1]) && arith(s[2]))
      }
    }
    return(FALSE)
  }
  lhs <- trimws(strsplit(substr(st, 1, at - 1), "+", fixed = TRUE)[[1]])
  rhs <- trimws(substr(st, at + attr(at, "match.length"), nchar(st)))
  if (!length(lhs) || !all(grepl(PS_GROWTH_NAME, lhs)) || !nzchar(rhs)) {
    return(FALSE)
  }
  e <- tryCatch(str2lang(rhs), error = function(err) NULL)
  !is.null(e) && all(vapply(ps_growth_split(e, "+"), ps_growth_term_ok, TRUE))
}

#' The operands of a chain of binary `op` calls (a + b + c, a*b*x), left to right.
ps_growth_split <- function(e, op) {
  if (is.call(e) && identical(e[[1]], as.name(op)) && length(e) == 3) {
    return(c(ps_growth_split(e[[2]], op), list(e[[3]])))
  }
  list(e)
}

#' One term of a formula's right-hand side: modifiers * ... * a variable (or a number: 1 for intercepts, or a:b).
ps_growth_term_ok <- function(e) {
  factors <- ps_growth_split(e, "*")
  last <- factors[[length(factors)]]
  name_ok <- function(z) is.name(z) && grepl(PS_GROWTH_NAME, as.character(z))
  last_ok <- name_ok(last) ||
    (is.numeric(last) && length(last) == 1 && is.finite(last)) ||
    (is.call(last) && identical(last[[1]], as.name(":")) && length(last) == 3 && name_ok(last[[2]]) && name_ok(last[[3]]))
  last_ok && all(vapply(factors[-length(factors)], ps_growth_modifier_ok, TRUE))
}

#' A modifier: a number, NA, a label, c() of those (one per group) or start() of numbers, called by their own
#' name. (`inner`: inside c() or start(); `labels`: whether a label may stand there.)
ps_growth_modifier_ok <- function(e, inner = FALSE, labels = TRUE) {
  if (is.numeric(e)) {
    return(length(e) == 1 && is.finite(e))
  }
  if (is.logical(e)) {
    return(length(e) == 1 && is.na(e))
  }
  if (is.name(e)) {
    return(labels && grepl(PS_GROWTH_NAME, as.character(e)))
  }
  if (!is.call(e) || !is.name(e[[1]])) {
    return(FALSE)
  }
  f <- as.character(e[[1]])
  args <- as.list(e)[-1]
  if (f == "-") {
    return(length(args) == 1 && is.numeric(args[[1]]) && length(args[[1]]) == 1 && is.finite(args[[1]]))
  }
  if (inner || !f %in% c("c", "start") || !length(args) || !is.null(names(args))) {
    return(FALSE)
  }
  all(vapply(args, ps_growth_modifier_ok, TRUE, inner = TRUE, labels = f == "c"))
}

#' A growth model written as lavaan syntax, estimated by lavaan::growth() (growth factor means free, the
#' occasions' intercepts fixed at 0): piecewise or parallel processes, multiple indicators per occasion,
#' equality and nonlinear constraints, labels, and (`group`) several groups with c() modifiers per group.
ps_growth_syntax <- function(req, export) {
  model <- ps_growth_syntax_text(req$syntax)
  group <- req$group %||% ""
  cols <- unlist(req$data$names)
  fr <- ps_long_frame(req, cols)
  if (!identical(unname(fr$v), cols)) {
    stop("The variables of a growth model written as syntax must be column names of letters, digits and _.")
  }
  o <- ps_long_options(req)
  if (nzchar(group) && !group %in% cols) stop("The group column is not in the request.")
  measures <- unlist(req$measures)
  times <- as.numeric(unlist(req$times))
  body <- c(
    "suppressPackageStartupMessages(library(lavaan))",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    if (nzchar(group)) {
      sprintf(
        "if (length(unique(na.omit(data[[%s]]))) < 2) stop(\"The grouping column has one group: a multigroup model needs two or more.\")",
        encodeString(group, quote = '"')
      )
    },
    "# Latent growth model as written (lavaan syntax in `model`)",
    sprintf(
      "fit <- growth(model, data = data, estimator = \"%s\"%s%s%s)", o$est, ps_lavaan_missing(req$missing),
      if (nzchar(group)) sprintf(", group = %s", encodeString(group, quote = '"')) else "", o$extra
    )
  )
  inputs <- list(data = fr$data, model = model)
  if (export) {
    return(ps_script(
      "Latent growth model (lavaan)", "lavaan", inputs, body,
      "summary(fit, fit.measures = TRUE, standardized = TRUE, rsquare = TRUE)"
    ))
  }
  env <- ps_run(body, inputs)
  fit <- env$fit
  pe <- lavaan::parameterEstimates(fit, standardized = TRUE)
  pe <- pe[pe$op %in% c("=~", "~", "~~", "~1", "|", "~*~", ":="), ]
  num <- function(x) if (is.null(x) || is.na(x)) NULL else x
  est <- lapply(seq_len(nrow(pe)), function(i) {
    list(
      lhs = pe$lhs[i],
      op = pe$op[i],
      rhs = pe$rhs[i],
      est = pe$est[i],
      se = if (is.na(pe$se[i]) || pe$se[i] == 0) NULL else pe$se[i],
      z = num(pe$z[i]),
      p = num(pe$pvalue[i]),
      std = num(pe$std.all[i]),
      group = if (is.null(pe$group)) 1L else pe$group[i],
      label = if (is.null(pe$label) || !nzchar(pe$label[i])) NULL else pe$label[i]
    )
  })
  groups <- lavaan::lavInspect(fit, "ngroups")
  # (the trajectory chart: the model-implied and observed means of the occasions listed, one group only)
  plot <- groups == 1 && length(measures) >= 2 && length(times) == length(measures) && all(measures %in% cols)
  ps_json(list(
    n = sum(unlist(lavaan::lavInspect(fit, "nobs"))), fit = ps_long_fit(fit), estimates = est, r2 = list(),
    impliedMeans = if (plot) unname(lavaan::fitted(fit)$mean[measures]) else list(),
    observedMeans = if (plot) unname(colMeans(env$data[, measures, drop = FALSE], na.rm = TRUE)) else list(),
    measures = if (plot) measures else list(), times = if (plot) times else list(),
    groups = if (groups > 1) as.list(lavaan::lavInspect(fit, "group.label")) else list(),
    warnings = env$.warnings, engine = ps_engine("lavaan")
  ))
}

ps_growth <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  # (a model written as lavaan syntax instead of the shape and covariates)
  if (nzchar(req$syntax %||% "")) {
    return(ps_growth_syntax(req, export))
  }
  measures <- unlist(req$measures)
  covs <- unlist(req$covariates)
  tvc <- unlist(req$timeVarying)
  distal <- unlist(req$distal)
  times <- as.numeric(unlist(req$times))
  if (length(measures) < 3) stop("A growth model needs at least three measurement occasions.")
  if (length(tvc) && length(tvc) != length(measures)) {
    stop("Give one time-varying covariate per measurement occasion (or none).")
  }
  if (length(times) != length(measures) || any(!is.finite(times))) {
    stop("Give one time score per measurement occasion.")
  }
  shape <- req$shape %||% "linear"
  if (!shape %in% c("linear", "quadratic", "basis")) stop("Invalid growth shape in the request.")
  if (shape == "quadratic" && length(measures) < 4) {
    stop("A quadratic growth model needs at least four occasions.")
  }
  if (any(distal %in% c(measures, covs, tvc))) {
    stop("A distal outcome cannot also be a repeated measure or a covariate.")
  }
  fr <- ps_long_frame(req, c(measures, covs, tvc, distal))
  o <- ps_long_options(req)
  y <- unname(fr$v[measures])
  z <- unname(fr$v[distal])
  factors <- c("i", "s", if (shape == "quadratic") "q")
  slope <- if (shape == "basis") {
    c(paste0("0*", y[1]), paste0("1*", y[2]), y[-(1:2)])
  } else {
    paste0(format(times), "*", y)
  }
  lines <- c(
    paste("i =~", paste0("1*", y, collapse = " + ")),
    paste("s =~", paste(trimws(slope), collapse = " + ")),
    if (shape == "quadratic") paste("q =~", paste0(format(times^2), "*", y, collapse = " + ")),
    if (length(covs)) sprintf("%s ~ %s", paste(factors, collapse = " + "), paste(unname(fr$v[covs]), collapse = " + ")),
    # Time-varying covariates: each occasion regressed on its own covariate (lavaan tutorial, growth curve models).
    if (length(tvc)) c("# time-varying covariates", sprintf("%s ~ %s", y, unname(fr$v[tvc]))),
    # Distal outcomes on the growth factors, each with its own intercept (McCormick, Curran & Hancock 2026).
    if (length(z)) c("# distal outcomes", sprintf("%s ~ 1 + %s", z, paste(factors, collapse = " + ")))
  )
  body <- c(
    "suppressPackageStartupMessages(library(lavaan))",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    sprintf("# Latent growth curve (%s), time scores %s", shape, paste(format(times), collapse = ", ")),
    "model <- '", paste0("  ", lines), "'",
    sprintf("fit <- growth(model, data = data, estimator = \"%s\"%s%s)", o$est, ps_lavaan_missing(req$missing), o$extra)
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Latent growth curve (lavaan)", "lavaan", inputs, body,
      "summary(fit, fit.measures = TRUE, standardized = TRUE, rsquare = TRUE)"
    ))
  }
  env <- ps_run(body, inputs)
  fit <- env$fit
  implied <- lavaan::fitted(fit)$mean[y]
  ps_json(list(
    n = lavaan::lavInspect(fit, "nobs"), fit = ps_long_fit(fit),
    # (with the occasions' residual variances, as lavaan's and Mplus's output list them)
    estimates = ps_long_estimates(
      fit,
      fr$back,
      c("i", "s", "q"),
      also = c(
        list(list(op = "~~", lhs = y)),
        if (length(tvc)) list(list(op = "~", lhs = y)),
        if (length(z)) list(list(op = "~", lhs = z), list(op = "~1", lhs = z), list(op = "~~", lhs = z))
      )
    ),
    r2 = local({
      r2 <- lavaan::lavInspect(fit, "r2")
      r2 <- r2[intersect(c("i", "s", "q", z), names(r2))]
      stats::setNames(as.list(unname(r2)), ps_back(names(r2), fr$back))
    }),
    impliedMeans = unname(implied), observedMeans = unname(colMeans(env$data[, y, drop = FALSE], na.rm = TRUE)),
    measures = measures, times = times,
    warnings = env$.warnings, engine = ps_engine("lavaan")
  ))
}

#' `between`: "intercepts", the RI-CLPM (compared with the traditional CLPM); "growth", the latent curve model with
#' structured residuals (LCM-SR; Curran, Howard, Bainter, Lane & McGinley 2014): a linear intercept and slope per
#' variable (time scores 0 ... T-1, means and covariances free, observed intercepts zero) in place of the random
#' intercepts, and the same within-person lagged effects among the deviations from each person's own trajectory. The
#' LCM-SR is compared with the RI-CLPM on the same data by information criteria: the RI-CLPM's free occasion means
#' are not a restriction of the growth factors' means, so the two are not nested and no likelihood-ratio test applies.
#' The multiple-indicator RI-CLPM (Mulder & Hamaker 2021, Extension 3): `k` indicators of X and of Y at each wave,
#' listed wave by wave (x11, x12, …, x21, …). A random intercept per indicator, a factor per wave for the within-person
#' part, lagged effects among those factors. `invariance`: the model whose estimates are reported, one of the steps
#' configural (loadings free over waves), weak (loadings equal), strong (and the indicators' intercepts equal, the
#' factors' means free from wave 2) and latent (strong, with one random intercept per variable at the latent level:
#' the indicator-specific intercepts loading on it with the within-person loadings). Every step is fitted and each
#' compared with the one before.
ps_riclpm_mi <- function(req, export, k) {
  xs <- unlist(req$x)
  ys <- unlist(req$y)
  if (length(xs) %% k != 0 || length(ys) != length(xs)) {
    stop(sprintf("Give X and Y with %d indicators at each wave, wave by wave.", k))
  }
  T <- length(xs) %/% k
  if (T < 3) stop("The RI-CLPM needs both variables at the same three or more waves.")
  if (!identical(req$between %||% "intercepts", "intercepts") || length(unlist(req$predictors)) ||
    length(unlist(req$outcomes)) || !is.null(req$group)) {
    stop("Several indicators per wave are for the RI-CLPM alone: no linear growth, predictors, outcomes or groups.")
  }
  level <- req$invariance %||% "strong"
  levels <- c("configural", "weak", "strong", "latent")
  if (!level %in% levels) stop("Invalid invariance level in the request.")
  if (anyDuplicated(c(xs, ys))) stop("A column can play only one role: repeated measure, predictor, outcome or group.")
  fr <- ps_long_frame(req, c(xs, ys))
  o <- ps_long_options(req)
  x <- matrix(unname(fr$v[xs]), nrow = k) # (row j: indicator j, column t: wave t)
  y <- matrix(unname(fr$v[ys]), nrow = k)
  equal <- isTRUE(req$equal)
  spec <- function(step) {
    eqload <- step != "configural"
    strong <- step %in% c("strong", "latent")
    load <- function(v, t, lab) {
      paste0(if (eqload) paste0(lab, 1:k, "*") else "", v[, t], collapse = " + ")
    }
    lag <- function(par, t) if (equal) paste0(par, "*") else ""
    c(
      "# Between: a random intercept for each indicator",
      sprintf("RIx%d =~ %s", 1:k, apply(x, 1, function(r) paste0("1*", r, collapse = " + "))),
      sprintf("RIy%d =~ %s", 1:k, apply(y, 1, function(r) paste0("1*", r, collapse = " + "))),
      if (step == "latent") c(
        "# One random intercept per variable at the latent level, with the within-person loadings",
        sprintf("RIx =~ %s", paste0("lx", 1:k, "*RIx", 1:k, collapse = " + ")),
        sprintf("RIy =~ %s", paste0("ly", 1:k, "*RIy", 1:k, collapse = " + ")),
        "RIx ~~ RIx", "RIy ~~ RIy", "RIx ~~ RIy",
        sprintf("RIx%d ~~ 0*RIx%d", 1:k, 1:k), sprintf("RIy%d ~~ 0*RIy%d", 1:k, 1:k)
      ),
      "# Within: a factor per wave",
      sprintf("wx%d =~ %s", 1:T, vapply(1:T, function(t) load(x, t, "lx"), "")),
      sprintf("wy%d =~ %s", 1:T, vapply(1:T, function(t) load(y, t, "ly"), "")),
      if (strong) c(
        "# Strong invariance: each indicator intercept equal over waves, the factor means free from wave 2",
        sprintf("%s ~ ix%d*1", apply(x, 1, paste, collapse = " + "), 1:k),
        sprintf("%s ~ iy%d*1", apply(y, 1, paste, collapse = " + "), 1:k),
        sprintf("%s ~ 1", paste(c(sprintf("wx%d", 2:T), sprintf("wy%d", 2:T)), collapse = " + "))
      ),
      sprintf("wx%d ~ %swx%d + %swy%d", 2:T, lag("a"), 1:(T - 1), lag("b"), 1:(T - 1)),
      sprintf("wy%d ~ %swx%d + %swy%d", 2:T, lag("c"), 1:(T - 1), lag("d"), 1:(T - 1)),
      sprintf("wx%d ~~ wy%d", 1:T, 1:T),
      sprintf(
        "%s ~~ 0*wx1 + 0*wy1",
        paste(c(if (step == "latent") c("RIx", "RIy"), sprintf("RIx%d", 1:k), sprintf("RIy%d", 1:k)), collapse = " + ")
      )
    )
  }
  call <- function(name, model) {
    sprintf(
      "%s <- cfa(%s, data = data, meanstructure = TRUE, estimator = \"%s\"%s%s)",
      name, model, o$est, ps_lavaan_missing(req$missing), o$extra
    )
  }
  labels <- c(
    configural = "Configural: loadings free over waves",
    weak = "Weak: loadings equal over waves",
    strong = "Strong: and intercepts equal over waves",
    latent = "Strong, one random intercept per variable at the latent level"
  )
  body <- c(
    "suppressPackageStartupMessages(library(lavaan))",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    "# The multiple-indicator RI-CLPM (Mulder & Hamaker 2021, Extension 3), fitted at each step of measurement",
    "# invariance over time; each step is nested in the one before.",
    unlist(lapply(levels, function(l) c(sprintf("%s <- '", l), paste0("  ", spec(l)), "'"))),
    vapply(levels, function(l) call(paste0("fit_", l), l), ""),
    ps_converged_code(sprintf("list(%s)", paste(sprintf("`%s` = fit_%s", levels, levels), collapse = ", "))),
    sprintf("fit <- fit_%s", level),
    sprintf("test_%s <- lavTestLRT(fit_%s, fit_%s)", levels[-1], levels[-4], levels[-1])
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Multiple-indicator RI-CLPM (lavaan)", "lavaan", inputs, body,
      c("summary(fit, fit.measures = TRUE, standardized = TRUE)", sprintf("test_%s", levels[-1]))
    ))
  }
  env <- ps_run(body, inputs)
  lvs <- c(
    if (level == "latent") c("RIx", "RIy"), sprintf("RIx%d", 1:k), sprintf("RIy%d", 1:k),
    sprintf("wx%d", 1:T), sprintf("wy%d", 1:T)
  )
  steps <- lapply(seq_along(levels), function(i) {
    l <- levels[i]
    t <- if (i > 1) env[[paste0("test_", l)]]
    c(
      list(level = l, label = unname(labels[l]), fit = ps_long_fit(env[[paste0("fit_", l)]])),
      if (!is.null(t)) list(
        chisqDiff = unname(t[["Chisq diff"]][2]),
        dfDiff = unname(t[["Df diff"]][2]),
        p = unname(t[["Pr(>Chisq)"]][2])
      )
    )
  })
  ps_json(list(
    n = lavaan::lavInspect(env$fit, "nobs"),
    waves = T,
    indicators = k,
    invariance = level,
    equal = equal,
    between = "intercepts",
    fit = ps_long_fit(env$fit),
    steps = steps,
    estimates = ps_long_estimates(env$fit, fr$back, lvs),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

ps_riclpm <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  k <- req$indicators %||% 1
  if (!is.numeric(k) || length(k) != 1 || k != round(k) || k < 1 || k > 10) {
    stop("Invalid number of indicators per wave in the request.")
  }
  if (k > 1) return(ps_riclpm_mi(req, export, as.integer(k)))
  xs <- unlist(req$x)
  ys <- unlist(req$y)
  T <- length(xs)
  if (T < 3 || length(ys) != T) {
    stop("The RI-CLPM needs both variables at the same three or more waves.")
  }
  between <- req$between %||% "intercepts"
  if (!identical(between, "intercepts") && !identical(between, "growth")) {
    stop("Invalid between-person part in the request.")
  }
  growth <- between == "growth"
  if (growth && T < 4) {
    stop("The latent curve model with structured residuals needs both variables at four or more waves.")
  }
  # Mulder & Hamaker (2021)'s extensions: time-invariant predictors and outcomes, and groups
  zs <- unlist(req$predictors %||% list())
  zs_on <- req$predictorOn %||% "observed"
  if (!zs_on %in% c("observed", "observedEqual", "intercepts")) stop("Invalid predictor placement in the request.")
  os <- unlist(req$outcomes %||% list())
  os_on <- req$outcomeOn %||% "intercepts"
  if (!os_on %in% c("intercepts", "within")) stop("Invalid outcome placement in the request.")
  gcol <- req$group %||% NULL
  if (!is.null(gcol) && (!is.character(gcol) || length(gcol) != 1)) stop("Invalid group in the request.")
  group_equal <- isTRUE(req$groupEqual)
  extended <- length(zs) || length(os) || !is.null(gcol)
  if (growth && extended) {
    stop("Predictors, outcomes and groups are for the RI-CLPM (random intercepts), not the LCM-SR.")
  }
  used <- c(xs, ys, zs, os, gcol)
  if (anyDuplicated(used)) stop("A column can play only one role: repeated measure, predictor, outcome or group.")
  fr <- ps_long_frame(req, used)
  o <- ps_long_options(req)
  x <- unname(fr$v[xs])
  y <- unname(fr$v[ys])
  z <- unname(fr$v[zs])
  out <- unname(fr$v[os])
  g <- if (!is.null(gcol)) unname(fr$v[[gcol]]) else NULL
  dropped <- 0L
  if (!is.null(g)) {
    keep <- !is.na(fr$data[[g]])
    dropped <- sum(!keep)
    fr$data <- fr$data[keep, , drop = FALSE]
    G <- length(unique(fr$data[[g]]))
    if (G < 2) stop("The grouping column needs two or more groups.")
  }
  if (length(z) && anyNA(fr$data[z])) {
    stop("The time-invariant predictors have missing values: they are conditioned on, so give them complete.")
  }
  equal <- isTRUE(req$equal)
  # Labels: one per group (c(a.g1, a.g2)) where the groups are to differ, one shared label where equal.
  per_group <- function(name) sprintf("c(%s)*", paste0(name, ".g", seq_len(G), collapse = ", "))
  lag_lab <- function(par, t) {
    name <- if (equal) par else paste0(par, t)
    if (is.null(g)) return(if (equal) paste0(name, "*") else "")
    if (group_equal) return(paste0(name, "*"))
    if (equal) per_group(name) else ""
  }
  eq_lab <- function(name) if (is.null(g)) paste0(name, "*") else per_group(name)
  extras <- function(random) {
    zl <- if (!length(z)) NULL else if (zs_on == "intercepts") {
      if (random) sprintf("%s ~ %s", c("RIx", "RIy"), paste(z, collapse = " + "))
    } else if (zs_on == "observedEqual") {
      c(
        sprintf("%s ~ %s", paste(x, collapse = " + "), paste0(eq_lab(paste0("zx", seq_along(z))), z, collapse = " + ")),
        sprintf("%s ~ %s", paste(y, collapse = " + "), paste0(eq_lab(paste0("zy", seq_along(z))), z, collapse = " + "))
      )
    } else {
      sprintf("%s ~ %s", c(x, y), paste(z, collapse = " + "))
    }
    ol <- if (!length(out)) NULL else if (os_on == "intercepts") {
      if (random) c(sprintf("%s ~ RIx + RIy", out), sprintf("%s ~~ %s", out, out))
    } else {
      c(
        sprintf("%s ~ %s", out, paste(c(sprintf("wx%d", 1:T), sprintf("wy%d", 1:T)), collapse = " + ")),
        sprintf("%s ~~ %s", out, out)
      )
    }
    if (length(out) > 1) ol <- c(ol, unlist(lapply(seq_along(out)[-1], function(i) sprintf("%s ~~ %s", out[i], out[1:(i - 1)]))))
    c(zl, ol)
  }
  factors <- c("Ix", "Sx", "Iy", "Sy")
  trajectories <- c(
    sprintf("Ix =~ %s", paste0("1*", x, collapse = " + ")),
    sprintf("Sx =~ %s", paste0(0:(T - 1), "*", x, collapse = " + ")),
    sprintf("Iy =~ %s", paste0("1*", y, collapse = " + ")),
    sprintf("Sy =~ %s", paste0(0:(T - 1), "*", y, collapse = " + ")),
    sprintf("%s ~ 1", factors),
    sprintf("%s ~ 0*1", c(x, y)),
    unlist(lapply(1:4, function(i) sprintf("%s ~~ %s", factors[i], factors[i:4]))),
    sprintf("%s ~~ 0*wx1 + 0*wy1", factors)
  )
  spec <- function(random) {
    c(
      if (random) c(sprintf("RIx =~ %s", paste0("1*", x, collapse = " + ")), sprintf("RIy =~ %s", paste0("1*", y, collapse = " + "))),
      sprintf("wx%d =~ 1*%s", 1:T, x),
      sprintf("wy%d =~ 1*%s", 1:T, y),
      sprintf("wx%d ~ %swx%d + %swy%d", 2:T, vapply(1:(T - 1), function(t) lag_lab("a", t), ""), 1:(T - 1), vapply(1:(T - 1), function(t) lag_lab("b", t), ""), 1:(T - 1)),
      sprintf("wy%d ~ %swx%d + %swy%d", 2:T, vapply(1:(T - 1), function(t) lag_lab("c", t), ""), 1:(T - 1), vapply(1:(T - 1), function(t) lag_lab("d", t), ""), 1:(T - 1)),
      sprintf("wx%d ~~ wy%d", 1:T, 1:T),
      sprintf("wx%d ~~ wx%d", 1:T, 1:T),
      sprintf("wy%d ~~ wy%d", 1:T, 1:T),
      if (random) c("RIx ~~ RIx", "RIy ~~ RIy", "RIx ~~ RIy", "RIx ~~ 0*wx1", "RIx ~~ 0*wy1", "RIy ~~ 0*wx1", "RIy ~~ 0*wy1"),
      sprintf("%s ~~ 0*%s", c(x, y), c(x, y)),
      extras(random)
    )
  }
  call <- function(name, model, intercepts = TRUE) {
    sprintf(
      "%s <- lavaan(%s, data = data, meanstructure = TRUE, int.ov.free = %s, estimator = \"%s\"%s%s%s)",
      name, model, intercepts, o$est, ps_lavaan_missing(req$missing), o$extra,
      if (is.null(g)) "" else sprintf(", group = %s", encodeString(g, quote = '"'))
    )
  }
  # The CLPM has no random intercepts, so no comparison when a predictor or an outcome works through them.
  clpm_ok <- !(length(z) && zs_on == "intercepts") && !(length(out) && os_on == "intercepts")
  # Nested tests of the paper: the predictor's effects equal over waves; the lagged effects equal across groups.
  # (spec() reads the settings when called, so each alternative sets one, writes its model, and restores it)
  alts <- list()
  if (length(z) && zs_on == "observed") {
    zs_on <- "observedEqual"
    alts$predictor <- list(
      name = "fit_zequal", model = "riclpm_zequal", spec = spec(TRUE),
      label = "Predictor effects equal over waves",
      comment = "# The predictors' effects held equal over waves (the same as their effects on the random intercepts)."
    )
    zs_on <- "observed"
  }
  if (!is.null(g)) {
    group_equal <- !group_equal
    alts$group <- list(
      name = "fit_groups", model = "riclpm_groups", spec = spec(TRUE),
      label = if (group_equal) "Lagged effects equal across groups" else "Lagged effects free across groups",
      comment = "# The lagged effects held equal across groups, or left free: the other model of the comparison."
    )
    group_equal <- !group_equal
  }
  ri_lines <- c(
    "# RI-CLPM: stable between-person differences (random intercepts RIx, RIy) separated from",
    "# within-person fluctuations (wx, wy), which carry the autoregressive and cross-lagged effects.",
    "riclpm <- '", paste0("  ", spec(TRUE)), "'"
  )
  body <- if (growth) {
    c(
      "suppressPackageStartupMessages(library(lavaan))",
      if (!o$fiml) ps_cb_missing_code(req$missing),
      "# LCM-SR (Curran et al. 2014): each person's linear trajectory on both variables (growth factors Ix, Sx, Iy, Sy)",
      "# separated from the deviations from it (wx, wy), which carry the autoregressive and cross-lagged effects.",
      "lcmsr <- '", paste0("  ", c(trajectories, spec(FALSE))), "'",
      ri_lines,
      call("fit", "lcmsr", FALSE), call("fit_riclpm", "riclpm"),
      ps_converged_code("list(`LCM-SR` = fit, `RI-CLPM` = fit_riclpm)"),
      "# Not nested (the RI-CLPM's occasion means are free): compare by information criteria.",
      "compare <- fitMeasures(fit_riclpm, c(\"aic\", \"bic\")) - fitMeasures(fit, c(\"aic\", \"bic\"))"
    )
  } else {
    c(
      "suppressPackageStartupMessages(library(lavaan))",
      if (!o$fiml) ps_cb_missing_code(req$missing),
      ri_lines,
      if (clpm_ok) c(
        "# The traditional cross-lagged panel model: the same without random intercepts.",
        "clpm <- '", paste0("  ", spec(FALSE)), "'"
      ),
      unlist(lapply(alts, function(a) c(a$comment, sprintf("%s <- '", a$model), paste0("  ", a$spec), "'"))),
      call("fit", "riclpm"),
      if (clpm_ok) call("fit_clpm", "clpm"),
      unlist(lapply(alts, function(a) call(a$name, a$model))),
      ps_converged_code(sprintf(
        "list(%s)",
        paste(c("`RI-CLPM` = fit", if (clpm_ok) "CLPM = fit_clpm", vapply(alts, function(a) sprintf("`%s` = %s", a$label, a$name), "")), collapse = ", ")
      )),
      if (clpm_ok) c(
        "# Do the random intercepts improve fit? (Their variances lie on the boundary: conservative test.)",
        "compare <- lavTestLRT(fit_clpm, fit)"
      ),
      unlist(lapply(names(alts), function(k) sprintf("test_%s <- lavTestLRT(fit, %s)", k, alts[[k]]$name)))
    )
  }
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      if (growth) "LCM-SR (lavaan)" else "RI-CLPM (lavaan)", "lavaan", inputs, body,
      c(
        "summary(fit, fit.measures = TRUE, standardized = TRUE)",
        if (growth || clpm_ok) "compare",
        sprintf("test_%s", names(alts))
      )
    ))
  }
  env <- ps_run(body, inputs)
  lvs <- c(if (growth) factors else c("RIx", "RIy"), sprintf("wx%d", 1:T), sprintf("wy%d", 1:T), out)
  also <- if (length(z) && zs_on != "intercepts") list(list(op = "~", lhs = c(x, y)))
  cmp <- env$compare
  lrt <- function(t) {
    list(
      chisqDiff = unname(t[["Chisq diff"]][2]),
      dfDiff = unname(t[["Df diff"]][2]),
      p = unname(t[["Pr(>Chisq)"]][2])
    )
  }
  tests <- lapply(names(alts), function(k) {
    other <- env[[alts[[k]]$name]]
    c(list(key = k, label = alts[[k]]$label, fit = ps_long_fit(other)), lrt(env[[paste0("test_", k)]]))
  })
  ps_json(c(
    list(
      n = lavaan::lavInspect(env$fit, "nobs"),
      waves = T,
      equal = equal,
      between = between,
      fit = ps_long_fit(env$fit),
      estimates = ps_long_estimates(env$fit, fr$back, lvs, also)
    ),
    if (length(tests)) list(tests = tests),
    if (!is.null(g)) list(groups = as.character(lavaan::lavInspect(env$fit, "group.label")), groupDropped = dropped),
    if (growth) {
      list(riclpmFit = ps_long_fit(env$fit_riclpm))
    } else if (clpm_ok) {
      list(clpmFit = ps_long_fit(env$fit_clpm), comparison = lrt(cmp))
    },
    list(warnings = env$.warnings, engine = ps_engine("lavaan"))
  ))
}

#' Latent change score (LCS) models (McArdle 2009; Kievit et al. 2018): the univariate and bivariate dual change score
#' models of lcsm's specify_uni_lcsm / specify_bi_lcsm (Wiedemann), written here with the same latent names and
#' parameter labels: a latent true score per occasion (lx1 ... lxT, one observed score each, residual variances equal
#' over time), latent changes dx2 ... dxT between consecutive true scores, and the change components: constant change
#' (a factor g2 loading 1 on every change: its mean alpha and variance), proportional change (beta: each change on the
#' previous true score), autoregression of the changes (phi: each change on the previous change), and between two
#' variables the coupling (delta: a change on the other variable's previous true score; xi: on the other's previous
#' change). The observed columns are renamed x1 ... xT and y1 ... yT, as lcsm renames them, and fitted with lavaan() as
#' lcsm::fit_uni_lcsm / fit_bi_lcsm fit them (mean structure, fixed.x = FALSE), with the estimator and missing-value
#' treatment of the Model settings.
ps_lcs_uni_lines <- function(T, v, m, g) {
  t <- seq_len(T)
  t2 <- t[-1]
  t3 <- t[-(1:2)]
  lv <- function(i) sprintf("l%s%d", v, i)
  d <- function(i) sprintf("d%s%d", v, i)
  c(
    "# Latent true scores",
    sprintf("%s =~ 1 * %s%d", lv(t), v, t),
    "# Means and variances of the latent true scores: the first free, the others defined by the changes",
    sprintf("%s ~ gamma_%s * 1", lv(1), lv(1)),
    sprintf("%s ~ 0 * 1", lv(t2)),
    sprintf("%s ~~ sigma2_%s * %s", lv(1), lv(1), lv(1)),
    sprintf("%s ~~ 0 * %s", lv(t2), lv(t2)),
    "# Observed scores: intercepts 0, residual variances equal over time",
    sprintf("%s%d ~ 0 * 1", v, t),
    sprintf("%s%d ~~ sigma2_u%s * %s%d", v, t, v, v, t),
    "# Each true score is the previous one plus the latent change",
    sprintf("%s ~ 1 * %s", lv(t2), lv(t2 - 1)),
    sprintf("%s =~ 1 * %s", d(t2), lv(t2)),
    sprintf("%s ~ 0 * 1", d(t2)),
    sprintf("%s ~~ 0 * %s", d(t2), d(t2)),
    if (isTRUE(m$constant)) {
      c(
        "# Constant change: a factor loading 1 on every change; its mean, variance and covariance with the initial true score",
        sprintf("%s2 =~ %s", g, paste(sprintf("1 * %s", d(t2)), collapse = " + ")),
        sprintf("%s2 ~ alpha_%s2 * 1", g, g),
        sprintf("%s2 ~~ sigma2_%s2 * %s2", g, g, g),
        sprintf("%s2 ~~ sigma_%s2%s * %s", g, g, lv(1), lv(1))
      )
    },
    if (isTRUE(m$proportional)) c("# Proportional change: each change depends on the previous true score", sprintf("%s ~ beta_%s * %s", d(t2), v, lv(t2 - 1))),
    if (isTRUE(m$autoregressive)) {
      c(
        "# Autoregression of the changes: each change depends on the previous change",
        sprintf("%s ~ phi_%s * %s", d(t3), v, d(t3 - 1))
      )
    }
  )
}

ps_lcs_bi_lines <- function(T, mx, my, cp) {
  t2 <- seq_len(T)[-1]
  t3 <- seq_len(T)[-(1:2)]
  c(
    ps_lcs_uni_lines(T, "x", mx, "g"),
    ps_lcs_uni_lines(T, "y", my, "j"),
    "# Residual covariances of the two observed scores at each occasion, equal over time",
    sprintf("x%d ~~ sigma_su * y%d", seq_len(T), seq_len(T)),
    "# Covariances of the initial true scores and the constant changes between the variables",
    "lx1 ~~ sigma_ly1lx1 * ly1",
    if (isTRUE(mx$constant)) "ly1 ~~ sigma_g2ly1 * g2",
    if (isTRUE(my$constant)) "lx1 ~~ sigma_j2lx1 * j2",
    if (isTRUE(mx$constant) && isTRUE(my$constant)) "g2 ~~ sigma_j2g2 * j2",
    if (isTRUE(cp$deltaXY)) c("# Coupling: the change in x depends on the previous true score of y", sprintf("dx%d ~ delta_lag_xy * ly%d", t2, t2 - 1)),
    if (isTRUE(cp$deltaYX)) c("# Coupling: the change in y depends on the previous true score of x", sprintf("dy%d ~ delta_lag_yx * lx%d", t2, t2 - 1)),
    if (isTRUE(cp$xiXY)) c("# Coupling: the change in x depends on the previous change in y", sprintf("dx%d ~ xi_lag_xy * dy%d", t3, t3 - 1)),
    if (isTRUE(cp$xiYX)) {
      c(
        "# Coupling: the change in y depends on the previous change in x",
        sprintf("dy%d ~ xi_lag_yx * dx%d", t3, t3 - 1)
      )
    }
  )
}

ps_lcs <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  xs <- unlist(req$x)
  ys <- unlist(req$y)
  T <- length(xs)
  bi <- length(ys) > 0
  if (T < 3) stop("A latent change score model needs at least three occasions.")
  if (T > 50) stop("A latent change score model takes at most 50 occasions.")
  if (bi && length(ys) != T) stop("Choose the second variable at the same number of occasions.")
  if (anyDuplicated(c(xs, ys))) stop("An occasion is chosen twice.")
  flags <- function(m, keys) {
    m <- if (is.list(m)) m else list()
    for (k in keys) if (!is.null(m[[k]]) && !(is.logical(m[[k]]) && length(m[[k]]) == 1 && !is.na(m[[k]]))) stop("Invalid model option in the request.")
    m
  }
  mx <- flags(req$modelX, c("constant", "proportional", "autoregressive"))
  my <- flags(req$modelY, c("constant", "proportional", "autoregressive"))
  cp <- flags(req$coupling, c("deltaXY", "deltaYX", "xiXY", "xiYX"))
  fr <- ps_long_frame(req, c(xs, ys))
  o <- ps_long_options(req)
  # (the columns renamed as lcsm renames them: x1 ... xT, y1 ... yT)
  names(fr$data) <- c(sprintf("x%d", seq_len(T)), if (bi) sprintf("y%d", seq_len(T)))
  lines <- if (bi) ps_lcs_bi_lines(T, mx, my, cp) else ps_lcs_uni_lines(T, "x", mx, "g")
  body <- c(
    "suppressPackageStartupMessages(library(lavaan))",
    sprintf("# The occasions as x1 ... x%d: %s", T, ps_comment(paste(xs, collapse = ", "))),
    if (bi) sprintf("# and y1 ... y%d: %s", T, ps_comment(paste(ys, collapse = ", "))),
    if (!o$fiml) ps_cb_missing_code(req$missing),
    sprintf(
      "# %s latent change score model (McArdle; the specification of lcsm::specify_%s_lcsm)",
      if (bi) "Bivariate" else "Univariate",
      if (bi) "bi" else "uni"
    ),
    "model <- '", paste0("  ", lines), "'",
    sprintf(
      "fit <- lavaan(model, data = data, meanstructure = TRUE, fixed.x = FALSE, control = list(iter.max = 10000), estimator = \"%s\"%s%s)",
      o$est,
      ps_lavaan_missing(req$missing),
      o$extra
    )
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      sprintf("%s latent change score model (lavaan)", if (bi) "Bivariate" else "Univariate"), "lavaan", inputs, body,
      "summary(fit, fit.measures = TRUE, standardized = TRUE)"
    ))
  }
  env <- ps_run(body, inputs)
  fit <- env$fit
  pe <- lavaan::parameterEstimates(fit, standardized = TRUE)
  # (each labelled parameter once: equal labels are one parameter)
  pe <- pe[nzchar(pe$label) & !duplicated(pe$label), ]
  num <- function(x) if (is.null(x) || is.na(x)) NULL else x
  est <- lapply(seq_len(nrow(pe)), function(i) {
    list(
      label = pe$label[i],
      lhs = pe$lhs[i],
      op = pe$op[i],
      rhs = pe$rhs[i],
      est = pe$est[i],
      se = if (is.na(pe$se[i]) || pe$se[i] == 0) NULL else pe$se[i],
      z = num(pe$z[i]),
      p = num(pe$pvalue[i]),
      std = num(pe$std.all[i])
    )
  })
  occ <- function(v) sprintf("%s%d", v, seq_len(T))
  obs <- function(v) if (bi || v == "x") I(unname(colMeans(env$data[, occ(v), drop = FALSE], na.rm = TRUE))) else I(numeric(0))
  imp <- function(v) if (bi || v == "x") I(unname(lavaan::fitted(fit)$mean[occ(v)])) else I(numeric(0))
  ps_json(list(
    n = lavaan::lavInspect(fit, "nobs"),
    occasions = T,
    bivariate = bi,
    x = I(as.character(xs)),
    y = I(as.character(ys)),
    fit = ps_long_fit(fit),
    estimates = est,
    impliedMeans = list(x = imp("x"), y = imp("y")),
    observedMeans = list(x = obs("x"), y = obs("y")),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

# Time-varying effect model (TVEM; Tan, Shiyko, Li, Li & Dierker 2012): an intercept and the effects of the chosen
# predictors that change smoothly with time, specified as the tvem package does: penalised cubic B-splines with
# `knots` interior knots (mgcv "ps", fitted by bam with fast REML), each effect a linear term plus a varying
# coefficient smooth fixed at 0 at time 0, and standard errors from a sandwich clustered by subject (working
# independence: the repeated measures of a subject are not modelled, the sandwich allows for them). Without a
# subject column each row is its own cluster.
ps_tvem <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  outcome <- as.character(unlist(req$outcome))
  time <- as.character(unlist(req$time))
  subject <- as.character(unlist(req$subject %||% character(0)))
  subject <- subject[nzchar(subject)]
  preds <- unique(as.character(unlist(req$varying)))
  knots <- as.integer(req$knots %||% 20L)
  if (length(outcome) != 1 || length(time) != 1) stop("Choose the outcome and the time variable.")
  if (!length(preds)) stop("Choose at least one predictor whose effect varies with time.")
  if (!(length(knots) == 1 && !is.na(knots) && knots >= 3 && knots <= 50)) stop("Invalid number of knots.")
  if (any(c(outcome, subject) %in% c(time, preds)) || time %in% preds || outcome %in% subject) {
    stop("The outcome, time, subject and predictors must be different columns.")
  }
  cols <- c(outcome, time, preds, subject)
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  y <- unname(v[[outcome]])
  tt <- unname(v[[time]])
  x <- unname(unlist(v[preds]))
  k <- knots + 3 + 1
  body <- c(
    "suppressPackageStartupMessages(library(mgcv))",
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(unname(unlist(v[cols])))),
    if (length(subject)) sprintf("cluster <- data[[%s]]", ps_q(v[[subject]])) else "cluster <- seq_len(nrow(data))",
    sprintf("# Varying effects: penalised cubic B-splines (%d interior knots), each smooth fixed at 0 at time 0", knots),
    "model <- ", sprintf("  %s ~ %s +", y, paste(x, collapse = " + ")),
    sprintf("    s(%s, bs = \"ps\", pc = 0, k = %d) +", tt, k),
    paste0(
      sprintf("    s(%s, bs = \"ps\", by = %s, pc = 0, m = c(2, 1), k = %d)", tt, x, k),
      c(rep(" +", length(x) - 1), "")
    ),
    "fit <- bam(model, data = data, method = \"fREML\")",
    "# Standard errors: sandwich clustered by subject around the smoothing-corrected covariance (Vc), as the tvem",
    "# package computes them: the working variance of the scores is var() of the residuals (tvem's working_sigsqd),",
    "# not mgcv's scale estimate (RSS / (n - edf)), which makes them larger by about (n - 1) / (n - edf).",
    "X <- stats::predict(fit, type = \"lpmatrix\")",
    "e <- fit$y - fitted(fit)",
    "scores <- rowsum(X * (e / var(e)), cluster)",
    "V <- fit$Vc %*% crossprod(scores) %*% fit$Vc",
    "# Each coefficient over a grid of 100 times: the intercept, and each predictor's effect",
    sprintf("grid <- seq(min(data[[%s]]), max(data[[%s]]), length.out = 100)", ps_q(tt), ps_q(tt)),
    "at <- data[rep(1, 100), ]",
    sprintf("at[[%s]] <- grid", ps_q(tt)),
    sprintf("at[, %s] <- 1", ps_q(x)),
    "G <- stats::predict(fit, newdata = at, type = \"lpmatrix\")",
    "term <- sub(\"[.][0-9]+$\", \"\", colnames(G))",
    "curve <- function(cols) {",
    "  est <- drop(G[, cols, drop = FALSE] %*% coef(fit)[cols])",
    "  se <- sqrt(rowSums((G[, cols, drop = FALSE] %*% V[cols, cols]) * G[, cols, drop = FALSE]))",
    "  data.frame(time = grid, estimate = est, se = se, lower = est - qnorm(0.975) * se, upper = est + qnorm(0.975) * se)",
    "}",
    sprintf("curves <- c(list(intercept = curve(term %%in%% c(\"(Intercept)\", \"s(%s)\"))),", tt),
    sprintf("  setNames(lapply(%s, function(p) curve(term %%in%% c(p, sprintf(\"s(%s):%%s\", p)))), %s))", ps_q(x), tt, ps_q(x))
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Time-varying effect model (mgcv)", "mgcv", inputs, body,
      c("summary(fit)", "lapply(curves, function(d) d[seq(1, 100, by = 11), ])")
    ))
  }
  env <- ps_run(body, inputs)
  curves <- lapply(names(env$curves), function(nm) {
    d <- env$curves[[nm]]
    list(
      name = if (nm == "intercept") "(Intercept)" else fr$back[[nm]],
      estimate = I(d$estimate), se = I(d$se), lower = I(d$lower), upper = I(d$upper)
    )
  })
  ps_json(list(
    n = nrow(env$data),
    clusters = length(unique(env$cluster)),
    knots = knots,
    grid = I(env$grid),
    curves = curves,
    edf = sum(env$fit$edf),
    warnings = env$.warnings,
    engine = ps_engine("mgcv")
  ))
}

# Dynamic panel model with fixed effects by maximum likelihood (ML-SEM; Allison, Williams & Moral-Benito 2017), as
# the dpm package writes it in lavaan: the outcome at each wave on its own previous value and on the previous wave of
# each time-varying predictor (coefficients equal over waves), time-invariant predictors, and a fixed effect alpha
# (loadings 1 on waves 2..T) free to covary with every lagged predictor and the first wave of the outcome. A
# predetermined predictor may also respond to earlier outcomes: its later waves covary with the outcome's errors.
ps_dpm <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  yw <- as.character(unlist(req$y))
  xs <- lapply(req$x %||% list(), function(p) {
    list(waves = as.character(unlist(p$waves)), pre = isTRUE(p$predetermined))
  })
  zs <- as.character(unlist(req$constant %||% character(0)))
  T <- length(yw)
  if (T < 3) stop("Choose the outcome at three or more waves.")
  if (any(vapply(xs, function(p) length(p$waves) != T, TRUE))) {
    stop("Choose each time-varying predictor at the same waves as the outcome.")
  }
  cols <- c(yw, unlist(lapply(xs, `[[`, "waves")), zs)
  if (anyDuplicated(cols)) stop("A column is used twice.")
  fr <- ps_long_frame(req, cols)
  o <- ps_long_options(req)
  v <- fr$v
  y <- unname(v[yw])
  x <- lapply(xs, function(p) list(w = unname(v[p$waves]), pre = p$pre))
  z <- unname(v[zs])
  # (lag 1: the predictors' waves 1..T-1 enter the model)
  lagged <- unlist(lapply(x, function(p) p$w[-T]))
  regress <- vapply(2:T, function(t) {
    rhs <- c(
      vapply(seq_along(x), function(k) sprintf("b%d*%s", k, x[[k]]$w[t - 1]), ""),
      if (length(z)) sprintf("c%d*%s", seq_along(z), z),
      sprintf("p1*%s", y[t - 1])
    )
    sprintf("%s ~ %s", y[t], paste(rhs, collapse = " + "))
  }, "")
  pre <- unlist(lapply(x, function(p) {
    if (!p$pre || T < 4) return(NULL)
    # (the error at wave t with the predictor's waves after t that enter the model)
    unlist(lapply(2:(T - 2), function(t) sprintf("%s ~~ %s", y[t], p$w[(t + 1):(T - 1)])))
  }))
  exo <- c(lagged, z, y[1])
  exo_cov <- if (length(exo) > 1) {
    unlist(lapply(2:length(exo), function(i) sprintf("%s ~~ %s", exo[i], exo[seq_len(i - 1)])))
  }
  lines <- c(
    "# The outcome on its previous value and on the previous wave of each predictor (equal over waves)",
    regress,
    "# The fixed effect: loadings 1 on waves 2..T, free to covary with the lagged predictors and the first wave",
    sprintf("alpha =~ %s", paste0("1*", y[-1], collapse = " + ")),
    sprintf("alpha ~~ %s", paste(c(lagged, y[1]), collapse = " + ")),
    if (length(pre)) c("# Predetermined predictors: later waves covary with the errors of the outcome", pre),
    "# Exogenous variables covary freely",
    exo_cov,
    if (isTRUE(req$equalErrors)) c("# Equal error variances", sprintf("%s ~~ v*%s", y[-1], y[-1])),
    "# Intercepts free at each wave",
    sprintf("%s ~ 1", y[-1])
  )
  body <- c(
    "suppressPackageStartupMessages(library(lavaan))",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    "model <- '", paste0("  ", lines), "'",
    sprintf("fit <- sem(model, data = data, estimator = \"%s\"%s%s)", o$est, ps_lavaan_missing(req$missing), o$extra)
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Dynamic panel model with fixed effects (ML-SEM, lavaan)", "lavaan", inputs, body,
      "summary(fit, fit.measures = TRUE)"
    ))
  }
  env <- ps_run(body, inputs)
  fit <- env$fit
  pe <- lavaan::parameterEstimates(fit)
  coef_row <- function(label, name) {
    r <- pe[!is.na(pe$label) & pe$label == label, ][1, ]
    list(name = name, est = r$est, se = r$se, z = r$z, p = r$pvalue)
  }
  coefs <- c(
    list(coef_row("p1", sprintf("%s (previous wave)", sub("[_.]?[0-9]+$", "", yw[1])))),
    lapply(seq_along(xs), function(k) coef_row(sprintf("b%d", k), sprintf("%s (previous wave)", sub("[_.]?[0-9]+$", "", xs[[k]]$waves[1])))),
    lapply(seq_along(zs), function(k) coef_row(sprintf("c%d", k), zs[k]))
  )
  av <- pe[pe$lhs == "alpha" & pe$op == "~~" & pe$rhs == "alpha", ]
  ps_json(list(
    n = lavaan::lavInspect(fit, "nobs"),
    waves = T,
    fit = ps_long_fit(fit),
    coefficients = coefs,
    alphaVariance = list(est = av$est, se = av$se),
    errorVariance = if (isTRUE(req$equalErrors)) coef_row("v", "error variance") else NULL,
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}
