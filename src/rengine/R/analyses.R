# Further analyses by the R packages, each built as a script that is run and
# can be exported: the bootstrap test of overall model fit (cSEM::testOMF),
# importance-performance map analysis (cSEM::doIPMA) and MIIV-2SLS
# (MIIVsem::miive).

ps_fittest <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  if (req$package != "cSEM") {
    stop("The bootstrap test of overall model fit is a cSEM analysis; choose cSEM as the PLS package.")
  }
  b <- ps_pls_build(req)
  B <- as.integer(req$boot$samples)
  seed <- as.integer(req$boot$seed)
  # Inadmissible PLSc draws: dropped (cSEM's default) or kept, as the app's setting says.
  handle <- if (identical(req$boot$inadmissible, "keep")) "ignore" else "drop"
  body <- c(
    b$body,
    "# Bootstrap test of exact overall fit (Dijkstra & Henseler 2015): HI95 / HI99 are the 95% / 99% quantiles",
    "# of each discrepancy under the null of exact fit. d_G is reported by cSEM with log10 (as ADANCO).",
    if (!identical(b$o$dG, "log10")) "# (The app shows d_G with the natural logarithm, Dijkstra & Henseler 2015: (ln 10)^2 = 5.30 times larger.)",
    sprintf("set.seed(%d)", seed),
    sprintf("test_estimated <- testOMF(fit, .R = %d, .seed = %d, .alpha = c(0.05, 0.01), .handle_inadmissibles = \"%s\")", B, seed, handle),
    sprintf("test_saturated <- testOMF(fit, .R = %d, .seed = %d, .alpha = c(0.05, 0.01), .saturated = TRUE, .handle_inadmissibles = \"%s\")", B, seed, handle)
  )
  if (export) {
    return(ps_script(
      sprintf("Test of overall model fit, %d samples (cSEM)", B), "cSEM", b$inputs, body,
      c("test_saturated", "test_estimated")
    ))
  }
  env <- ps_run(body, b$inputs)
  # d_G with the natural logarithm (Dijkstra & Henseler 2015; the default) or base 10 (ADANCO, cSEM), as asked.
  dg_scale <- if (identical(b$o$dG, "log10")) 1 else log(10)^2
  disc <- function(v) list(srmr = unname(v[["SRMR"]]), dULS = unname(v[["dL"]]), dG = unname(v[["dG"]]) * dg_scale)
  part <- function(t) {
    list(
      obs = disc(t$Test_statistic), hi95 = disc(t$Critical_value[, "95%"]), hi99 = disc(t$Critical_value[, "99%"]),
      ok = t$Information$Number_admissibles %||% B
    )
  }
  s <- part(env$test_saturated)
  e <- part(env$test_estimated)
  ps_json(list(
    # (as the built-in engine: samples = draws both models used, the smaller count; used = each model's own)
    samples = min(s$ok, e$ok), failed = B - min(s$ok, e$ok), used = list(saturated = s$ok, estimated = e$ok),
    observed = list(saturated = s$obs, estimated = e$obs), hi95 = list(saturated = s$hi95, estimated = e$hi95),
    hi99 = list(saturated = s$hi99, estimated = e$hi99), warnings = env$.warnings
  ))
}

ps_ipma <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  if (req$package != "cSEM") stop("IPMA is a cSEM analysis; choose cSEM as the PLS package.")
  io <- req$ipma
  b <- ps_pls_build(req)
  tl <- b$n$cv[[io$target]]
  vars <- unname(b$n$iv[b$n$all_inds])
  resc <- if (isTRUE(io$rescale)) {
    c(
      "# Rescale every indicator to 0-100 (Ringle & Sarstedt 2016) before estimating.",
      sprintf(
        "lo <- %s; hi <- %s",
        if (is.null(io$min)) "NULL" else format(ps_number(io$min, "scale minimum")),
        if (is.null(io$max)) "NULL" else format(ps_number(io$max, "scale maximum"))
      ),
      sprintf(
        "for (v in %s) { a <- if (is.null(lo)) min(data[[v]]) else lo; z <- if (is.null(hi)) max(data[[v]]) else hi; data[[v]] <- (data[[v]] - a) / (z - a) * 100 }",
        ps_q(vars)
      )
    )
  }
  fitline <- length(b$body)
  body <- c(b$body[-fitline], resc, b$body[fitline], "ipma <- doIPMA(fit)")
  if (export) {
    return(ps_script(
      sprintf("Importance-performance map analysis for %s (cSEM)", io$target), "cSEM", b$inputs, body,
      c(
        sprintf("ipma$Construct$Importance[\"%s\", ]", tl),
        "ipma$Construct$Performance",
        sprintf("ipma$Indicator$Importance[\"%s\", ]", tl),
        "ipma$Indicator$Performance"
      )
    ))
  }
  env <- ps_run(body, b$inputs)
  ip <- env$ipma
  cn <- setNames(b$n$cname, b$cv)
  inm <- setNames(b$n$all_inds, vars)
  W <- env$fit$Estimates$Weight_estimates
  owner <- vapply(vars, function(v) b$cv[which(vapply(b$n$inds, function(x) inm[[v]] %in% x, TRUE))[1]], "")
  ps_json(list(
    target = io$target, targetPerformance = unname(ip$Construct$Performance[[tl]]),
    constructs = lapply(
      setdiff(colnames(ip$Construct$Importance), tl),
      function(k) list(name = cn[[k]], importance = ip$Construct$Importance[tl, k], performance = unname(ip$Construct$Performance[[k]]))
    ),
    indicators = lapply(colnames(ip$Indicator$Importance), function(v) {
      list(
        name = inm[[v]], construct = cn[[owner[[v]]]], weight = W[owner[[v]], v],
        importance = ip$Indicator$Importance[tl, v], performance = unname(ip$Indicator$Performance[[v]])
      )
    }),
    negativeWeights = unname(inm[vars[vapply(vars, function(v) W[owner[[v]], v] < 0, TRUE)]]),
    warnings = env$.warnings
  ))
}

ps_miiv <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  if (length(req$model$moderations)) stop("MIIV-2SLS does not support latent interactions.")
  if (!is.null(req$model$weights)) {
    stop("MIIV-2SLS does not use sampling weights; choose ML, MLR or MLM.")
  }
  req$estimator <- "ML"
  b <- ps_cb_build_fit(req)
  # Same model syntax; single-indicator error variances are implied by MIIVsem's scaling.
  body <- b$body[!grepl("~~ 0\\*", b$body)]
  # An error-free single indicator stands for its construct directly: MIIVsem takes a one-indicator factor
  # as unidentified, even with its error variance fixed. (Covariates already are their own variable.)
  single_ov <- character(0)
  for (j in seq_len(b$k0)) {
    if (b$is_cov[j] || length(b$n$inds[[j]]) != 1 || length(b$comps[[j]])) next
    ov <- unname(b$n$iv[[b$n$inds[[j]][1]]])
    if (ov %in% b$rel_inds) next
    lv <- unname(b$lname[[j]])
    body <- body[!grepl(paste0("^\\s*", lv, " =~ "), body)]
    body <- gsub(paste0("(?<![A-Za-z0-9_])", lv, "(?![A-Za-z0-9_])"), ov, body, perl = TRUE)
    single_ov[ov] <- b$n$cname[j]
  }
  body[length(body)] <- if (b$matrix_input) {
    "fit <- miive(model, sample.cov = S, sample.mean = setNames(rep(0, ncol(S)), colnames(S)), sample.nobs = N, var.cov = TRUE)  # means only affect intercepts"
  } else {
    "fit <- miive(model, data, var.cov = TRUE)"
  }
  # Standardised values from MIIVsem's own estimates, nothing re-estimated: its var.cov = TRUE step holds
  # the 2SLS coefficients fixed and estimates the variances and covariances (fit$v); both go into its
  # parameter table as fixed values and lavaan (do.fit = FALSE) only does the std.all algebra on them.
  std_block <- c(
    "# Standardised values (std.all) from the MIIV-2SLS coefficients and the variances and covariances of",
    "# MIIVsem's var.cov step (fit$v), all held fixed: lavaan does the standardisation algebra, no re-estimation.",
    "pt_std <- fit$v$pt[fit$v$pt$op != \"~1\", ]",
    "vc <- pt_std$op == \"~~\"",
    "pt_std$ustart[vc] <- unname(fit$v$coefficients[paste0(pt_std$lhs, \"~~\", pt_std$rhs)[vc]])",
    "pt_std$free <- 0L; pt_std$user <- 1L; pt_std$est <- pt_std$ustart",
    if (b$matrix_input) {
      "fit_std <- lavaan::lavaan(pt_std, sample.cov = S, sample.nobs = N, do.fit = FALSE, se = \"none\")"
    } else {
      "fit_std <- lavaan::lavaan(pt_std, data = data, do.fit = FALSE, se = \"none\")"
    },
    "std <- lavaan::standardizedSolution(fit_std, se = FALSE)"
  )
  body[1] <- "suppressPackageStartupMessages(library(MIIVsem))"
  if (export) {
    return(ps_script(
      "MIIV-2SLS (MIIVsem)", c("MIIVsem", "lavaan"), b$inputs, c(body, std_block),
      c("summary(fit)", "std[std$op %in% c(\"=~\", \"~\"), c(\"lhs\", \"op\", \"rhs\", \"est.std\")]")
    ))
  }
  # The standardisation can fail (MIIVsem's var.cov step returns NA on an improper solution) without affecting the 2SLS estimates.
  env <- ps_run(body, b$inputs)
  std_ok <- tryCatch(
    {
      eval(parse(text = paste(std_block, collapse = "\n")), envir = env)
      TRUE
    },
    error = function(e) {
      env$.warnings <- c(env$.warnings, paste("Standardised values unavailable:", conditionMessage(e)))
      FALSE
    }
  )
  fit <- env$fit
  constructs <- b$n$cname
  back <- ps_back_map(b, constructs)
  nm <- function(x) ps_back(x, back, FALSE)
  # (a single indicator standing for its construct is reported under the construct's name in the structural rows)
  nmc <- function(x) ifelse(x %in% names(single_ov), unname(single_ov[x]), nm(x))
  et <- MIIVsem::estimatesTable(fit)
  et <- et[et$op %in% c("=~", "~") & et$se > 0, ]
  coef <- function(lhs, op, rhs) {
    r <- et[et$lhs == lhs & et$op == op & et$rhs == rhs, ][1, ]
    s <- if (std_ok) {
      env$std$est.std[env$std$lhs == lhs & env$std$op == op & env$std$rhs == rhs]
    } else {
      numeric(0)
    }
    list(
      lhs = if (op == "~") nmc(lhs) else nm(lhs),
      op = op,
      rhs = if (op == "~") nmc(rhs) else nm(rhs),
      est = r$est,
      se = r$se,
      z = r$z,
      p = r$pvalue,
      std = if (length(s)) s[1] else NULL
    )
  }
  lv <- unname(b$lname[constructs])
  eqs <- lapply(fit$eqn, function(e) {
    measurement <- e$EQmod == "measurement"
    kind <- if (!measurement) {
      "structural"
    } else if (e$DVlat %in% lv) {
      "higher-order"
    } else {
      "measurement"
    }
    cf <- if (measurement) list(coef(e$IVlat, "=~", e$DVlat)) else lapply(e$IVlat, function(iv) coef(e$DVlat, "~", iv))
    list(
      kind = kind,
      dv = nm(e$DVobs),
      regressors = nm(e$IVobs),
      instruments = nm(e$MIIVs),
      coefficients = cf,
      sigma2 = as.numeric(e$sigma),
      sargan = if (is.null(e$sargan)) NULL else as.numeric(e$sargan),
      sarganDf = if (is.null(e$sargan.df)) 0L else as.integer(e$sargan.df),
      sarganP = if (is.null(e$sargan.p)) NULL else as.numeric(e$sargan.p)
    )
  })
  n <- if (b$matrix_input) b$inputs$N else nrow(env$data)
  # Marker loadings (fixed to 1) have no 2SLS estimate, but a standardised value.
  # Markers: the first indicator (or component) of each factor.
  marker_of <- function(j) {
    if (b$is_cov[j]) {
      NULL
    } else if (length(b$comps[[j]])) {
      unname(b$lname[[b$comps[[j]][1]]])
    } else {
      unname(b$n$iv[[b$n$inds[[j]][1]]])
    }
  }
  markers <- unlist(lapply(seq_along(b$comps), marker_of))
  fixed_std <- if (std_ok) {
    s <- env$std[env$std$op == "=~" & env$std$rhs %in% markers, ]
    as.list(setNames(s$est.std, nm(s$rhs)))
  } else {
    list()
  }
  # Variances and covariances from MIIVsem's var.cov step (no standard errors; read back from the fixed table), with std.all.
  variances <- if (std_ok) {
    pe <- lavaan::parameterEstimates(env$fit_std, se = FALSE)
    pe <- pe[pe$op == "~~", ]
    lapply(seq_len(nrow(pe)), function(i) {
      list(
        lhs = nm(pe$lhs[i]),
        rhs = nm(pe$rhs[i]),
        latent = pe$lhs[i] %in% unname(b$lname),
        est = pe$est[i],
        std = env$std$est.std[env$std$op == "~~" & env$std$lhs == pe$lhs[i] & env$std$rhs == pe$rhs[i]][1]
      )
    })
  } else {
    list()
  }
  r2 <- ps_try(env$fit$v$rsquare, "R² (MIIVsem)")
  r2 <- if (is.null(r2)) list() else as.list(setNames(as.numeric(r2), nmc(names(r2))))
  ps_json(list(
    n = n,
    equations = eqs,
    estimates = unlist(lapply(eqs, `[[`, "coefficients"), recursive = FALSE),
    r2 = r2,
    fixedStd = fixed_std,
    variances = variances,
    warnings = env$.warnings,
    engine = ps_engine("MIIVsem")
  ))
}
