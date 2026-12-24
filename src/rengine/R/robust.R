# Robust, bootstrap and permutation alternatives on the basic-statistics and regression cards
# (JASP's robust t-tests and ANOVA, SPSS's Bootstrapping and STATS PERM):
# - trimmed means (WRS2, Mair & Wilcox): Yuen's test for two independent groups (yuen) and
#   for paired samples (yuend), the one-sample trimmed-mean t-test (Tukey & McLaughlin; its
#   standard error by WRS2::trimse), robust one-way (t1way) and two-way (t2way) ANOVA, with
#   WRS2's explanatory effect size;
# - bootstrap confidence intervals, percentile and BCa (boot, Canty & Ripley): mean
#   differences, correlations, regression coefficients (cases resampled);
# - permutation tests (coin, Hothorn et al.), Monte Carlo resampling: two-sample and k-sample
#   (oneway_test), paired and one-sample (symmetry_test: signs of the differences flipped),
#   Pearson (independence_test) and Spearman (spearman_test) correlations.
# All are two-sided. Each card adds the lines below to the script it runs and exports; the
# random draws are seeded by the project's seed.

#' The request's resampling options (`req$resampling`), or NULL when none is asked for.
#' `allow`: the options the card offers ("trimmed", "bootstrap", "permutation").
ps_rs_options <- function(req, allow) {
  o <- req$resampling
  if (is.null(o)) {
    return(NULL)
  }
  if (!is.list(o)) stop("Invalid resampling options in the request.")
  pick <- function(k) isTRUE(o[[k]]) && k %in% allow
  out <- list(
    trimmed = pick("trimmed"),
    bootstrap = pick("bootstrap"),
    permutation = pick("permutation")
  )
  if (!out$trimmed && !out$bootstrap && !out$permutation) {
    return(NULL)
  }
  # The permutation p-value by enumerating every arrangement instead of Monte Carlo (t-test card only).
  out$exact <- out$permutation && isTRUE(o[["exact", exact = TRUE]]) && "exact" %in% allow
  # Regression: resample the residuals instead of the cases (Efron & Tibshirani 1993, sec. 9.4).
  out$residuals <- out$bootstrap && isTRUE(o[["residuals", exact = TRUE]]) && "residuals" %in% allow
  trim <- ps_number(o$trim %||% 0.2, "trimming proportion")
  if (trim < 0 || trim >= 0.5) stop("The trimming proportion must be at least 0 and below 0.5.")
  resamples <- ps_number(o$resamples %||% 5000, "number of resamples")
  if (resamples < 100 || resamples > 1e5 || resamples != round(resamples)) {
    stop("The number of resamples must be a whole number from 100 to 100000.")
  }
  seed <- ps_number(o$seed %||% 1234, "seed")
  if (seed < 0 || seed > 2^31 || seed != round(seed)) stop("Invalid seed in the request.")
  c(out, list(trim = trim, resamples = as.integer(resamples), seed = as.integer(seed)))
}

#' A number as R code (all digits kept).
ps_rs_num <- function(x) format(x, digits = 15)

#' The R packages a script with these options loads.
ps_rs_packages <- function(o) {
  if (is.null(o)) {
    return(character(0))
  }
  c(if (o$trimmed) "WRS2", if (o$bootstrap) "boot", if (o$permutation && !isTRUE(o$exact)) "coin")
}

#' Script lines for one t-test (`r`: the list the results go in). The data are in the script
#' variables of the t-test card: one sample `y` (test value `mu`); paired `x1`, `x2`, `dif`;
#' independent `y1`, `y2`, `y`, `gg`.
ps_rs_ttest_lines <- function(o, type, r, mu, conf, alt = "two.sided") {
  if (is.null(o)) {
    return(character(0))
  }
  tr <- ps_rs_num(o$trim)
  cl <- ps_rs_num(conf)
  B <- o$resamples
  out <- character(0)
  if (o$trimmed) {
    out <- c(out, switch(type,
      one = c(
        sprintf("# Trimmed mean (%s trimmed from each end) against %s: the Tukey-McLaughlin t-test", tr, ps_rs_num(mu)),
        "tm <- list(n = length(y))",
        sprintf("tm$estimate <- mean(y, trim = %s)", tr),
        sprintf("tm$se <- WRS2::trimse(y, tr = %s)", tr),
        sprintf("tm$df <- tm$n - 2 * floor(%s * tm$n) - 1", tr),
        sprintf("tm$t <- (tm$estimate - %s) / tm$se", ps_rs_num(mu)),
        "tm$p <- 2 * pt(-abs(tm$t), tm$df)",
        sprintf("tm$ci <- tm$estimate + c(-1, 1) * qt((1 + %s) / 2, tm$df) * tm$se", cl),
        sprintf("%s$trimmed <- tm", r)
      ),
      paired = c(
        sprintf("# Yuen's test for paired samples on trimmed means (%s trimmed)", tr),
        sprintf("%s$trimmed <- WRS2::yuend(x1, x2, tr = %s, alpha = %s)", r, tr, ps_rs_num(1 - conf))
      ),
      independent = c(
        sprintf("# Yuen's test on trimmed means (%s trimmed), unequal variances", tr),
        sprintf(
          "%s$trimmed <- WRS2::yuen(y ~ gg, data = data.frame(y = y, gg = gg), tr = %s, alpha = %s)",
          r,
          tr,
          ps_rs_num(1 - conf)
        )
      )
    ))
  }
  if (o$bootstrap) {
    out <- c(
      out,
      sprintf("# Bootstrap interval of the %s (%d resamples; percentile and BCa)", switch(type,
        one = "mean",
        paired = "mean difference",
        independent = "difference of the means"
      ), B),
      sprintf("set.seed(%d)", o$seed),
      switch(type,
        one = sprintf("bt <- boot::boot(y, function(d, i) mean(d[i]), R = %d)", B),
        paired = sprintf("bt <- boot::boot(dif, function(d, i) mean(d[i]), R = %d)", B),
        independent = c(
          "# (cases resampled within each group)",
          "bd <- data.frame(y = y, g = gg)",
          "mean_diff <- function(d, i) {",
          "  m <- tapply(d$y[i], d$g[i], mean)",
          "  m[[1]] - m[[2]]",
          "}",
          sprintf("bt <- boot::boot(bd, mean_diff, R = %d, strata = bd$g)", B)
        )
      ),
      sprintf("%s$boot <- list(t0 = bt$t0, sd = sd(bt$t), ci = boot::boot.ci(bt, conf = %s, type = c(\"perc\", \"bca\")))", r, cl)
    )
  }
  if (o$permutation && o$exact) {
    # The p-value of the observed sum among all of them, in the direction of the alternative (two-sided: as far from
    # its expectation in either direction); a small tolerance keeps ties in floating point as ties.
    p_expr <- switch(alt,
      two.sided = "mean(abs(s - E) >= abs(obs - E) - tol)",
      greater = "mean(s >= obs - tol)",
      less = "mean(s <= obs + tol)"
    )
    out <- c(out, switch(type,
      one = ,
      paired = c(
        if (type == "one") {
          sprintf("# Exact permutation test (Fisher; Siegel 1956, ch. 5): the differences from %s with every one of the 2^n sign patterns", ps_rs_num(mu))
        } else {
          "# Exact permutation test for matched pairs (Fisher; Siegel 1956, ch. 5): the differences with every one of the 2^n sign patterns"
        },
        if (type == "one") sprintf("d <- y - %s", ps_rs_num(mu)) else "d <- x1 - x2",
        "if (length(d) > 20) stop(\"The exact permutation test takes at most 20 differences (2^20 sign patterns); use Monte Carlo resamples.\")",
        "s <- 0",
        "for (di in d) s <- c(s + di, s - di)  # the sums of the signed differences",
        "obs <- sum(d); E <- 0",
        "tol <- sqrt(.Machine$double.eps) * max(1, sum(abs(d)))",
        sprintf("%s$perm <- list(z = obs / sqrt(sum(d^2)), p = %s, arrangements = length(s))", r, p_expr)
      ),
      independent = c(
        "# Exact permutation test for two independent samples (Pitman 1937; Siegel 1956, ch. 6): the sum of the first",
        "# group over every way of choosing its members from all the values",
        "n1 <- sum(gg == levels(gg)[1]); N <- length(y)",
        "if (choose(N, n1) > 2e5) stop(sprintf(\"The exact permutation test would need %.0f arrangements (at most 200000); use Monte Carlo resamples.\", choose(N, n1)))",
        "s <- utils::combn(y, n1, FUN = sum)",
        "obs <- sum(y[gg == levels(gg)[1]]); E <- n1 * mean(y)",
        "V <- n1 * (N - n1) / (N * (N - 1)) * sum((y - mean(y))^2)",
        "tol <- sqrt(.Machine$double.eps) * max(1, sum(abs(y)))",
        sprintf("%s$perm <- list(z = (obs - E) / sqrt(V), p = %s, arrangements = length(s))", r, p_expr)
      )
    ))
  } else if (o$permutation) {
    out <- c(
      out,
      sprintf("# Permutation test (%d Monte Carlo resamples), %s", B, if (alt == "two.sided") "two-sided" else sprintf("one-sided (%s)", alt)),
      sprintf("set.seed(%d)", o$seed),
      switch(type,
        one = c(
          "# (one sample: the signs of the differences from the test value flipped at random)",
          sprintf(
            "pd <- data.frame(d = c(y - %s, rep(0, length(y))), side = factor(rep(1:2, each = length(y))), id = factor(rep(seq_along(y), 2)))",
            ps_rs_num(mu)
          ),
          sprintf("ptest <- coin::symmetry_test(d ~ side | id, data = pd, alternative = \"%s\", distribution = coin::approximate(nresample = %d))", alt, B)
        ),
        paired = c(
          "# (paired: the two values of each pair swapped at random)",
          "pd <- data.frame(d = c(x1, x2), side = factor(rep(1:2, each = length(x1))), id = factor(rep(seq_along(x1), 2)))",
          sprintf("ptest <- coin::symmetry_test(d ~ side | id, data = pd, alternative = \"%s\", distribution = coin::approximate(nresample = %d))", alt, B)
        ),
        independent = sprintf(
          "ptest <- coin::oneway_test(y ~ gg, data = data.frame(y = y, gg = gg), alternative = \"%s\", distribution = coin::approximate(nresample = %d))",
          alt,
          B
        )
      ),
      sprintf("%s$perm <- list(z = as.numeric(coin::statistic(ptest)), p = as.numeric(coin::pvalue(ptest)))", r)
    )
  }
  out
}

#' A boot.ci result as numbers: the estimate, bootstrap SE, percentile and BCa limits.
ps_rs_boot_out <- function(b) {
  if (is.null(b)) {
    return(NULL)
  }
  list(
    estimate = unname(b$t0),
    se = b$sd,
    percLow = b$ci$percent[4],
    percHigh = b$ci$percent[5],
    bcaLow = b$ci$bca[4],
    bcaHigh = b$ci$bca[5]
  )
}

#' The t-test row's robust, bootstrap and permutation results (each NULL when not run).
ps_rs_ttest_out <- function(r, type) {
  tm <- r$trimmed
  trimmed <- if (is.null(tm)) {
    NULL
  } else if (type == "one") {
    list(estimate = tm$estimate, se = tm$se, t = tm$t, df = tm$df, p = tm$p, ciLow = tm$ci[1], ciHigh = tm$ci[2])
  } else {
    list(
      estimate = tm$diff,
      se = if (is.null(tm$se)) abs(tm$diff / tm$test) else tm$se,
      t = tm$test,
      df = tm$df,
      p = tm$p.value,
      ciLow = tm$conf.int[1],
      ciHigh = tm$conf.int[2],
      effsize = tm$effsize
    )
  }
  list(
    trimmed = trimmed,
    bootstrap = ps_rs_boot_out(r$boot),
    permutation = r$perm
  )
}

#' Script lines of the ANOVA card's alternatives: robust one-way (t1way) or two-way (t2way)
#' ANOVA on trimmed means, and the k-sample permutation test of one factor. `y`, `fac`: the
#' R names of the outcome and the factors (columns of `data`, already factors).
ps_rs_anova_lines <- function(o, y, fac, conf) {
  if (is.null(o)) {
    return(character(0))
  }
  tr <- ps_rs_num(o$trim)
  out <- character(0)
  if (o$trimmed) {
    out <- c(
      out,
      if (length(fac) == 1) {
        c(
          sprintf("# Robust one-way ANOVA on trimmed means (%s trimmed; Welch-type, WRS2::t1way)", tr),
          "# (its effect size's interval is a bootstrap: seeded)",
          sprintf("set.seed(%d)", o$seed),
          sprintf(
            "robust <- WRS2::t1way(%s ~ %s, data = data, tr = %s, alpha = %s, nboot = 100)",
            y,
            fac,
            tr,
            ps_rs_num(1 - conf)
          )
        )
      } else {
        c(
          sprintf("# Robust two-way ANOVA on trimmed means (%s trimmed; WRS2::t2way)", tr),
          sprintf("robust <- WRS2::t2way(%s ~ %s * %s, data = data, tr = %s)", y, fac[1], fac[2], tr)
        )
      }
    )
  }
  if (o$permutation) {
    out <- c(
      out,
      sprintf("# Permutation test of %s (%d Monte Carlo resamples)", fac[1], o$resamples),
      sprintf("set.seed(%d)", o$seed),
      sprintf(
        "perm <- coin::oneway_test(%s ~ %s, data = data, distribution = coin::approximate(nresample = %d))",
        y,
        fac[1],
        o$resamples
      ),
      "perm <- list(stat = as.numeric(coin::statistic(perm)), p = as.numeric(coin::pvalue(perm)))"
    )
  }
  out
}

#' The ANOVA card's robust and permutation results. `fac`: the factors' names as the user sees them.
ps_rs_anova_out <- function(env, o, fac) {
  if (is.null(o)) {
    return(NULL)
  }
  rb <- env$robust
  robust <- if (is.null(rb)) {
    NULL
  } else if (length(fac) == 1) {
    list(list(
      term = fac[1],
      stat = rb$test,
      df1 = rb$df1,
      df2 = rb$df2,
      p = rb$p.value,
      effsize = rb$effsize,
      effsizeLow = rb$effsize_ci[1],
      effsizeHigh = rb$effsize_ci[2]
    ))
  } else {
    list(
      list(term = fac[1], stat = rb$Qa, p = rb$A.p.value),
      list(term = fac[2], stat = rb$Qb, p = rb$B.p.value),
      list(term = paste(fac[1], "×", fac[2]), stat = rb$Qab, p = rb$AB.p.value)
    )
  }
  list(
    trim = o$trim,
    resamples = o$resamples,
    seed = o$seed,
    robust = robust,
    permutation = if (is.null(env$perm)) NULL else c(list(term = fac[1]), env$perm)
  )
}

#' Script lines of the correlation card's alternatives, for every pair (`pairs`, `data` and
#' `method` as the card's script has them): bootstrap intervals of r, permutation tests.
ps_rs_cor_lines <- function(o, method, conf, alt = "two.sided") {
  if (is.null(o)) {
    return(character(0))
  }
  B <- o$resamples
  out <- c("pair_data <- function(p) { ok <- complete.cases(data[[p[1]]], data[[p[2]]]); data.frame(x = data[[p[1]]][ok], y = data[[p[2]]][ok]) }")
  if (o$bootstrap) {
    out <- c(
      out,
      sprintf("# Bootstrap intervals of each correlation (%d resamples of the cases; percentile and BCa)", B),
      sprintf("set.seed(%d)", o$seed),
      "boots <- lapply(pairs, function(p) {",
      "  d <- pair_data(p)",
      sprintf("  bt <- boot::boot(d, function(d, i) cor(d$x[i], d$y[i], method = \"%s\"), R = %d)", method, B),
      sprintf("  list(t0 = bt$t0, sd = sd(bt$t), ci = boot::boot.ci(bt, conf = %s, type = c(\"perc\", \"bca\")))", ps_rs_num(conf)),
      "})"
    )
  }
  if (o$permutation) {
    test <- if (method == "spearman") "spearman_test" else "independence_test"
    out <- c(
      out,
      sprintf("# Permutation tests of each correlation (coin::%s, %d Monte Carlo resamples), %s", test, B, if (alt == "two.sided") "two-sided" else sprintf("one-sided (%s)", alt)),
      sprintf("set.seed(%d)", o$seed),
      "perms <- lapply(pairs, function(p) {",
      sprintf("  ptest <- coin::%s(x ~ y, data = pair_data(p), alternative = \"%s\", distribution = coin::approximate(nresample = %d))", test, alt, B),
      "  list(z = as.numeric(coin::statistic(ptest)), p = as.numeric(coin::pvalue(ptest)))",
      "})"
    )
  }
  out
}

#' Script lines of the regression card's bootstrap: every coefficient of the linear model
#' `fml` refitted on resampled cases (percentile and BCa intervals).
ps_rs_regression_lines <- function(o, fml, conf, yv = NULL) {
  if (is.null(o) || !o$bootstrap) {
    return(character(0))
  }
  residuals <- isTRUE(o$residuals) && !is.null(yv)
  c(
    sprintf(
      "# Bootstrap intervals of the coefficients (%d resamples of the %s; percentile and BCa)",
      o$resamples, if (residuals) "residuals, the predictors fixed" else "cases"
    ),
    sprintf("set.seed(%d)", o$seed),
    if (residuals) {
      c(
        "# (Efron & Tibshirani 1993, sec. 9.4: y* = fitted value + a residual drawn with replacement, refitted on the",
        "# same predictors; the rows the model used)",
        sprintf("fit0 <- lm(%s, data = data)", fml),
        "data <- data[rownames(model.frame(fit0)), , drop = FALSE]",
        "fitted0 <- fitted(fit0)",
        "resid0 <- residuals(fit0)"
      )
    },
    "# (a resample without some level of a categorical predictor has no coefficient for it: NA there, so every",
    "# resample returns the full model's coefficients in their order; boot.ci uses the resamples that have it)",
    sprintf("full_terms <- names(coef(lm(%s, data = data)))", fml),
    "boot_coef <- function(d, i) {",
    if (residuals) {
      c(
        sprintf("  d$%s <- fitted0 + resid0[i]", yv),
        sprintf("  b <- coef(lm(%s, data = d))", fml)
      )
    } else {
      sprintf("  b <- coef(lm(%s, data = d[i, ]))", fml)
    },
    "  unname(b[full_terms])",
    "}",
    sprintf("bt <- boot::boot(data, boot_coef, R = %d)", o$resamples),
    "names(bt$t0) <- full_terms",
    "lacking <- colSums(is.na(bt$t))",
    "if (any(lacking > 0)) {",
    "  warning(sprintf(",
    "    \"Bootstrap: %s missing from some resamples (a level of a categorical predictor not drawn); its interval uses the others.\",",
    "    paste(sprintf(\"%s (%d of %d)\", full_terms[lacking > 0], lacking[lacking > 0], nrow(bt$t)), collapse = \", \")",
    "  ))",
    "}",
    "boots <- lapply(seq_along(bt$t0), function(j) {",
    sprintf(
      "  list(t0 = bt$t0[j], sd = sd(bt$t[, j], na.rm = TRUE), ci = boot::boot.ci(bt, conf = %s, type = c(\"perc\", \"bca\"), index = j))",
      ps_rs_num(conf)
    ),
    "})",
    "names(boots) <- names(bt$t0)"
  )
}
