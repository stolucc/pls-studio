#' Two-level confirmatory factor analysis by Muthén's (1994) MUML estimator (Mplus ESTIMATOR = MUML; Byrne 2012,
#' ch. 12): the pooled within-cluster covariance matrix S_PW (divisor N - G) and the between-cluster matrix S_B
#' (divisor G - 1) are fitted as two groups. The within model holds in both groups; the second group adds c times
#' the between model, c = (N^2 - sum n_g^2) / (N (G - 1)) (the "quasi-average cluster size"). lavaan has no MUML
#' estimator, so the between part is written with phantom variables scaled by sqrt(c):
#'   P_k =~ 1*y1 + l2*y2 + ...  (the between loadings, P_k without variance of its own)
#'   B_k =~ sqrt(c)*P_k         (B_k's variance: the between factor variance; 0 in the first group)
#'   E_y =~ sqrt(c)*y           (E_y's variance: the between residual variance; 0 in the first group)
#' The estimates minimise (N - G) F_W + (G - 1) F_B (Wishart likelihood, as Mplus). Mplus reports the test
#' statistic as (N - G) F_W + G F_B, RMSEA with N, the baseline model diagonal at both levels, and SRMR at each
#' level from the correlation residuals of S_PW and S_B. ICCs: Muthén's (1994) estimates,
#' sigma_B = (S_B - S_PW) / c and ICC = sigma_B / (sigma_B + S_PW).

ps_muml <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  cl <- req$cluster
  factors <- req$factors
  if (!length(factors)) stop("Choose at least one factor.")
  fname <- vapply(factors, function(k) as.character(k$name), "")
  f_items <- lapply(factors, function(k) as.character(unlist(k$indicators)))
  names(f_items) <- fname
  if (anyDuplicated(fname)) stop("The factors need distinct names.")
  short <- fname[lengths(f_items) < 2]
  if (length(short)) stop(sprintf("\"%s\" needs at least two indicators.", short[1]))
  items <- unique(unlist(f_items))
  if (length(items) > 40) stop("At most 40 indicators.")
  if (!(is.character(cl) && length(cl) == 1 && nzchar(cl)) || cl %in% items) {
    stop("Choose the cluster column (not one of the indicators).")
  }
  markers <- vapply(f_items, `[`, "", 1)
  if (anyDuplicated(markers)) stop("Two factors cannot share their first indicator (it sets the factor's scale).")
  saturated <- identical(req$between, "saturated")
  if (!saturated && !identical(req$between, "factors")) stop("Invalid between level in the request.")
  # Each indicator's between-level factor: as set, else the first factor that lists it
  set_of <- unlist(req$betweenOf)
  between_of <- vapply(items, function(i) {
    x <- if (!is.null(set_of) && i %in% names(set_of)) as.character(set_of[[i]]) else ""
    if (nzchar(x)) {
      if (!x %in% fname) stop(sprintf("The between factor of %s is not one of the factors.", i))
      if (!i %in% f_items[[x]]) stop(sprintf("%s is not an indicator of %s.", i, x))
      x
    } else {
      fname[vapply(f_items, function(s) i %in% s, NA)][1]
    }
  }, "")
  if (!saturated) {
    nb <- table(factor(between_of, levels = fname))
    lone <- names(nb)[nb == 1]
    if (length(lone)) {
      stop(sprintf("The between factor of \"%s\" needs at least two indicators (or leave the between level saturated).", lone[1]))
    }
  }
  fr <- ps_long_frame(req, c(items, cl))
  v <- function(x) ps_lookup(fr$v, x)
  cv <- v(cl)
  # factor names: syntactic, distinct from the indicators and from each other (with their _B / _P suffixes)
  fid <- ps_ident(fname)
  taken <- function(j) c(fr$v, fid[-j], paste0(fid[-j], "_B"), paste0(fid[-j], "_P"), paste0(fr$v, "_E"))
  for (j in seq_along(fid)) {
    while (any(c(fid[j], paste0(fid[j], c("_B", "_P"))) %in% taken(j))) fid[j] <- paste0(fid[j], "_lv")
  }
  fid <- setNames(fid, fname)
  lst <- function(x) {
    paste0("list(", paste(sprintf("%s = %s", fid[names(x)], vapply(x, function(i) ps_q(v(i)), "")), collapse = ", "), ")")
  }
  used_between <- if (saturated) character() else fname[fname %in% between_of]
  # (in the order of the factor's own indicators: its first indicator sets the between factor's scale)
  bet_list <- lapply(setNames(used_between, used_between), function(f) f_items[[f]][between_of[f_items[[f]]] == f])
  body <- c(
    sprintf("within <- %s  # the factors within clusters (first indicator: loading 1)", lst(f_items)),
    if (saturated) {
      "between <- list()  # between clusters: saturated (every variance and covariance free)"
    } else {
      sprintf("between <- %s  # the factors between clusters (first indicator: loading 1)", lst(bet_list))
    },
    sprintf("vars <- %s", ps_q(v(items))),
    sprintf("X <- data[complete.cases(data[, c(vars, %s)]), ]", ps_q(cv)),
    sprintf("cluster <- X[[%s]]", ps_q(cv)),
    "Y <- as.matrix(X[, vars])",
    "N <- nrow(Y)",
    "n_g <- as.numeric(table(cluster))",
    "G <- length(n_g)",
    "if (G < 2 || N - G <= length(vars)) stop('Too few observations or clusters for the pooled within-cluster matrix.')",
    "c_q <- (N^2 - sum(n_g^2)) / (N * (G - 1))  # Muthen's c, the quasi-average cluster size",
    "# pooled within-cluster covariance matrix (divisor N - G) and between-cluster matrix (divisor G - 1)",
    "S_PW <- crossprod(Y - apply(Y, 2, function(y) ave(y, cluster))) / (N - G)",
    "means_g <- rowsum(Y, cluster) / n_g",
    "S_B <- crossprod(sweep(means_g, 2, colMeans(Y)) * sqrt(n_g)) / (G - 1)",
    "# ICCs (Muthen 1994): sigma_B = (S_B - S_PW) / c",
    "sigma_B <- (diag(S_B) - diag(S_PW)) / c_q",
    "icc <- sigma_B / (sigma_B + diag(S_PW))",
    "sc <- sprintf('%.12g', sqrt(c_q))",
    "pairs_of <- function(x) if (length(x) > 1) combn(x, 2, simplify = FALSE) else list()",
    "# the within model: the same parameters (labels) in both groups",
    "w_lab <- function(f, i) paste0('w_', f, '_', i)",
    "within_part <- c(",
    "  unlist(lapply(names(within), function(f) sprintf('%s =~ %s', f, paste(c(paste0('1*', within[[f]][1]),",
    "    paste0(w_lab(f, within[[f]][-1]), '*', within[[f]][-1])), collapse = ' + ')))),",
    "  sprintf('%s ~~ t_%s*%s', vars, vars, vars),",
    "  sprintf('%s ~~ p_%s*%s', names(within), names(within), names(within)),",
    "  unlist(lapply(pairs_of(names(within)), function(p) sprintf('%s ~~ p_%s_%s*%s', p[1], p[1], p[2], p[2])))",
    ")",
    "# the between model, times c in the second group: phantom P_k (no variance) carries the loadings,",
    "# B_k = sqrt(c) P_k the factor variance, E_y = sqrt(c) y the residual variance (all 0 in the first group)",
    "b_lab <- function(f, i) paste0('b_', f, '_', i)",
    "between_part <- c(",
    "  unlist(lapply(names(between), function(f) c(",
    "    sprintf('%s_P =~ %s', f, paste(c(paste0('1*', between[[f]][1]), paste0(b_lab(f, between[[f]][-1]), '*', between[[f]][-1])), collapse = ' + ')),",
    "    sprintf('%s_P ~~ 0*%s_P', f, f),",
    "    sprintf('%s_B =~ %s*%s_P', f, sc, f),",
    "    sprintf('%s_B ~~ c(0, NA)*%s_B', f, f)",
    "  ))),",
    "  unlist(lapply(pairs_of(names(between)), function(p) sprintf('%s_B ~~ c(0, NA)*%s_B', p[1], p[2]))),",
    "  sprintf('%s_E =~ %s*%s', vars, sc, vars),",
    "  sprintf('%s_E ~~ c(0, NA)*%s_E', vars, vars)",
    ")",
    "# every other pair of latent variables uncorrelated; a saturated between level: the E_y covary",
    "suffix <- function(x, s) if (length(x)) paste0(x, s) else character()",
    "latents <- c(names(within), suffix(names(between), '_P'), suffix(names(between), '_B'), paste0(vars, '_E'))",
    "free_pair <- function(a, b) (a %in% names(within) && b %in% names(within)) ||",
    "  (endsWith(a, '_B') && endsWith(b, '_B') && sub('_B$', '', a) %in% names(between) && sub('_B$', '', b) %in% names(between))",
    "saturated <- length(between) == 0",
    "pair_line <- function(p) {",
    "  if (free_pair(p[1], p[2])) return(NULL)",
    "  e <- all(c(p[1], p[2]) %in% paste0(vars, '_E'))",
    "  sprintf('%s ~~ %s*%s', p[1], if (saturated && e) 'c(0, NA)' else '0', p[2])",
    "}",
    "zero_part <- unlist(lapply(pairs_of(latents), pair_line))",
    "model <- paste(c(within_part, between_part, zero_part), collapse = '\\n')",
    "# (the labels hold the within parameters equal in the two groups on purpose: lavaan's note on that is dropped)",
    "muml <- function(m) withCallingHandlers(",
    "  sem(m, sample.cov = list(S_PW, S_B), sample.nobs = list(N - G + 1, G), likelihood = 'wishart',",
    "    meanstructure = FALSE, auto.var = FALSE, auto.cov.lv.x = FALSE, auto.cov.y = FALSE),",
    "  warning = function(w) if (grepl('single label per parameter', conditionMessage(w))) invokeRestart('muffleWarning')",
    ")",
    "fit <- muml(model)",
    "# Mplus's test statistic: (N - G) F_W + G F_B (F the ML discrepancy at each level)",
    "F_ml <- function(S, Sig) {",
    "  S <- S[rownames(Sig), colnames(Sig)]",
    "  log(det(Sig)) + sum(diag(solve(Sig, S))) - log(det(S)) - nrow(S)",
    "}",
    "chisq_mplus <- function(f) {",
    "  im <- lavInspect(f, 'implied')",
    "  (N - G) * F_ml(S_PW, im[[1]]$cov) + G * F_ml(S_B, im[[2]]$cov)",
    "}",
    "# baseline: no covariances at either level",
    "baseline <- muml(paste(c(sprintf('%s ~~ t_%s*%s', vars, vars, vars), sprintf('%s_E =~ %s*%s', vars, sc, vars),",
    "  sprintf('%s_E ~~ c(0, NA)*%s_E', vars, vars), unlist(lapply(pairs_of(paste0(vars, '_E')), function(p) sprintf('%s ~~ 0*%s', p[1], p[2])))),",
    "  collapse = '\\n'))",
    "p <- length(vars)",
    "chisq <- chisq_mplus(fit)",
    "df <- unname(fitMeasures(fit, 'df'))  # the parameters held equal across the two groups counted once",
    "chisq_b <- chisq_mplus(baseline)",
    "df_b <- unname(fitMeasures(baseline, 'df'))",
    "srmr <- function(S, Sig) {",
    "  S <- S[rownames(Sig), colnames(Sig)]",
    "  e <- cov2cor(S) - cov2cor(Sig)",
    "  sqrt(mean(e[lower.tri(e, diag = TRUE)]^2))",
    "}",
    "# the RMSEA's 90% interval: the noncentrality at which the statistic is the 95th (5th) percentile",
    "rmsea_at <- function(q) {",
    "  if (pchisq(chisq, df) < q) return(0)",
    "  lam <- uniroot(function(l) pchisq(chisq, df, ncp = l) - q, c(0, max(10 * chisq, 100)), tol = 1e-10)$root",
    "  sqrt(lam / (df * N))",
    "}",
    "im <- lavInspect(fit, 'implied')",
    "fit_mplus <- c(",
    "  chisq = chisq, df = df, pvalue = pchisq(chisq, df, lower.tail = FALSE),",
    "  cfi = 1 - max(chisq - df, 0) / max(chisq_b - df_b, chisq - df, 0),",
    "  tli = (chisq_b / df_b - chisq / df) / (chisq_b / df_b - 1),",
    "  rmsea = sqrt(max(chisq - df, 0) / (df * N)),",
    "  rmsea_lo = rmsea_at(0.95), rmsea_hi = rmsea_at(0.05),",
    "  rmsea_close = 1 - pchisq(chisq, df, ncp = 0.05^2 * df * N),  # probability RMSEA <= .05",
    "  srmr_within = srmr(S_PW, im[[1]]$cov),",
    "  srmr_between = srmr(S_B, im[[2]]$cov),",
    "  baseline_chisq = chisq_b, baseline_df = df_b, npar = p * (p + 1) - df",
    ")",
    "# estimates; standardised by each level's model-implied variances (Sigma_B = (Sigma_2 - Sigma_W) / c)",
    "pe <- parameterEstimates(fit)",
    "Sig_W <- im[[1]]$cov",
    "Sig_B <- (im[[2]]$cov - im[[1]]$cov[rownames(im[[2]]$cov), colnames(im[[2]]$cov)]) / c_q",
    "val <- function(g, l, o, r) pe[pe$group == g & pe$lhs == l & pe$op == o & pe$rhs == r, c('est', 'se')][1, ]",
    "row_of <- function(level, kind, a, b, x, std) {",
    "  se <- if (is.na(x$se) || x$se == 0) NA_real_ else x$se",
    "  data.frame(level = level, kind = kind, lhs = a, rhs = b, est = x$est, se = se, z = x$est / se,",
    "    p = 2 * pnorm(-abs(x$est / se)), std = std)",
    "}",
    "estimates <- rbind(",
    "  do.call(rbind, lapply(names(within), function(f) do.call(rbind, lapply(within[[f]], function(i) {",
    "    x <- val(1, f, '=~', i); psi <- val(1, f, '~~', f)$est",
    "    row_of('within', 'loading', f, i, x, x$est * sqrt(psi) / sqrt(Sig_W[i, i]))",
    "  })))),",
    "  do.call(rbind, lapply(vars, function(i) { x <- val(1, i, '~~', i); row_of('within', 'residual', i, i, x, x$est / Sig_W[i, i]) })),",
    "  do.call(rbind, lapply(names(within), function(f) row_of('within', 'variance', f, f, val(1, f, '~~', f), 1))),",
    "  do.call(rbind, lapply(pairs_of(names(within)), function(q) {",
    "    x <- val(1, q[1], '~~', q[2])",
    "    row_of('within', 'covariance', q[1], q[2], x, x$est / sqrt(val(1, q[1], '~~', q[1])$est * val(1, q[2], '~~', q[2])$est))",
    "  })),",
    "  do.call(rbind, lapply(names(between), function(f) do.call(rbind, lapply(between[[f]], function(i) {",
    "    x <- val(2, paste0(f, '_P'), '=~', i); psi <- val(2, paste0(f, '_B'), '~~', paste0(f, '_B'))$est",
    "    row_of('between', 'loading', f, i, x, x$est * sqrt(psi) / sqrt(Sig_B[i, i]))",
    "  })))),",
    "  do.call(rbind, lapply(vars, function(i) {",
    "    e <- paste0(i, '_E'); x <- val(2, e, '~~', e)",
    "    row_of('between', if (saturated) 'variance' else 'residual', i, i, x, if (saturated) 1 else x$est / Sig_B[i, i])",
    "  })),",
    "  if (saturated) do.call(rbind, lapply(pairs_of(vars), function(q) {",
    "    x <- val(2, paste0(q[1], '_E'), '~~', paste0(q[2], '_E'))",
    "    row_of('between', 'covariance', q[1], q[2], x, x$est / sqrt(Sig_B[q[1], q[1]] * Sig_B[q[2], q[2]]))",
    "  })),",
    "  do.call(rbind, lapply(names(between), function(f) {",
    "    b <- paste0(f, '_B'); row_of('between', 'variance', f, f, val(2, b, '~~', b), 1)",
    "  })),",
    "  do.call(rbind, lapply(pairs_of(names(between)), function(q) {",
    "    a <- paste0(q[1], '_B'); b <- paste0(q[2], '_B'); x <- val(2, a, '~~', b)",
    "    row_of('between', 'covariance', q[1], q[2], x, x$est / sqrt(val(2, a, '~~', a)$est * val(2, b, '~~', b)$est))",
    "  }))",
    ")",
    "rownames(estimates) <- NULL"
  )
  report <- c(
    "c(N = N, clusters = G, c = c_q)",
    "round(icc, 3)",
    "round(fit_mplus, 3)",
    "estimates"
  )
  inputs <- list(data = fr$data)
  pre <- "suppressPackageStartupMessages(library(lavaan))"
  if (export) return(ps_script("Two-level CFA by MUML (Muthén 1994)", "lavaan", inputs, c(pre, body), report))
  env <- ps_run(c(pre, body), inputs)
  if (!isTRUE(lavaan::lavInspect(env$fit, "converged"))) {
    stop("The model did not converge (a small number of clusters, or a model the data do not identify).")
  }
  back_f <- setNames(fname, fid[fname])
  item_name <- function(x) fr$back[[x]]
  side <- function(x, kind) if (x %in% names(back_f) && kind != "residual") back_f[[x]] else item_name(x)
  est <- env$estimates
  rows <- lapply(seq_len(nrow(est)), function(r) {
    e <- est[r, ]
    # loadings: lhs a factor, rhs an indicator; variances and covariances: factors (or indicators: a saturated level)
    lhs_is_factor <- e$kind == "loading" || (e$kind %in% c("variance", "covariance") && e$lhs %in% names(back_f))
    num <- function(x) if (is.na(x) || !is.finite(x)) NULL else unname(x)
    list(
      level = e$level, kind = e$kind,
      lhs = if (lhs_is_factor) back_f[[e$lhs]] else item_name(e$lhs),
      rhs = if (e$kind == "loading") item_name(e$rhs) else side(e$rhs, if (lhs_is_factor) "variance" else "residual"),
      est = num(e$est), se = num(e$se), z = num(e$z), p = num(e$p), std = num(e$std)
    )
  })
  fm <- env$fit_mplus
  ps_json(list(
    n = env$N,
    clusters = env$G,
    c = env$c_q,
    icc = lapply(seq_along(items), function(j) list(item = items[j], icc = unname(env$icc[[v(items[j])]]))),
    fit = lapply(as.list(fm), unname),
    estimates = rows,
    saturated = saturated,
    betweenOf = if (saturated) NULL else as.list(setNames(unname(between_of), items)),
    warnings = env$.warnings,
    engine = list(package = "lavaan (MUML)", version = as.character(utils::packageVersion("lavaan")))
  ))
}
