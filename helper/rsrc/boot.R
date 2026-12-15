# Bootstrapping with the packages' own resampling: cSEM (csem(.resample_method
# = "bootstrap")), seminr (bootstrap_model) and lavaan (bootstrapLavaan). The
# draws are summarised the same way for all (mean, SD, t = original / SD with
# df = draws - 1, percentile interval with boot.ci's limits), keyed like the app's built-in bootstrap.

#' Summarise a draws matrix (rows = bootstrap samples, named columns).
#' Lines of R that define it, so exported scripts carry the same summary.
PS_BOOT_SUMMARY <- c(
  "# An interval limit at level p from the draws, as boot's norm.inter (Davison & Hinkley 1997, eq. 5.8):",
  "# the (B + 1)p-th order statistic, interpolated on the normal scale; below the first rank or past the last,",
  "# the extreme draw (boot.ci's percentile and BCa limits).",
  "boot_quantile <- function(x, p) {",
  "  x <- sort(x[is.finite(x)])",
  "  B <- length(x)",
  "  vapply(p, function(pp) {",
  "    if (B == 0) return(NA_real_)",
  "    rank <- (B + 1) * pp",
  "    k <- trunc(rank)",
  "    if (k <= 0) return(x[1])",
  "    if (k >= B) return(x[B])",
  "    if (k == rank) return(x[k])",
  "    zk <- stats::qnorm(k / (B + 1))",
  "    z_next <- stats::qnorm((k + 1) / (B + 1))",
  "    x[k] + (stats::qnorm(pp) - zk) / (z_next - zk) * (x[k + 1] - x[k])",
  "  }, 0)",
  "}",
  "# Each parameter over the draws where it is defined (e.g. an R\u00b2 can be undefined in an improper draw).",
  "# tails = 1: one-tailed p (half the two-tailed one: the test in the direction of the estimate) and",
  "# intervals [alpha, 1 - alpha]. jack (jackknife estimates, one row per case left out): BCa intervals",
  "# (Efron 1987): the percentile levels shifted by the bias correction z0 and the acceleration a.",
  "boot_summary <- function(draws, original, confidence, tails = 2, jack = NULL) {",
  "  if (nrow(draws) < 2) stop(\"Fewer than two bootstrap draws gave an admissible solution: keep inadmissible draws, or use more samples.\")",
  "  a <- if (tails == 1) 1 - confidence else (1 - confidence) / 2",
  "  one <- function(x, o, j) { x <- x[is.finite(x)]; s <- stats::sd(x); t <- o / s; B <- length(x)",
  "    lv <- c(a, 1 - a)",
  "    if (!is.null(j)) {",
  "      j <- j[is.finite(j)]",
  "      z0 <- stats::qnorm(min(B / (B + 1), max(1 / (B + 1), sum(x < o) / B)))",
  "      d <- mean(j) - j; acc <- if (sum(d^2) > 0) sum(d^3) / (6 * sum(d^2)^1.5) else 0",
  "      z <- stats::qnorm(lv); lv <- stats::pnorm(z0 + (z0 + z) / (1 - acc * (z0 + z)))",
  "    }",
  "    p <- 2 * stats::pt(-abs(t), df = B - 1); if (tails == 1) p <- p / 2",
  "    c(original = o, mean = mean(x), sd = s, t = t, p = p,",
  "      ci_low = boot_quantile(x, lv[1]), ci_high = boot_quantile(x, lv[2]), draws = B) }",
  "  out <- t(vapply(seq_len(ncol(draws)), function(j) one(draws[, j], original[[j]], if (is.null(jack)) NULL else jack[, j]), numeric(8)))",
  "  data.frame(parameter = colnames(draws), out, row.names = NULL, check.names = FALSE)",
  "}"
)

#' Specific indirect effects (Zhao, Lynch & Chen 2010; Nitzl, Roldan & Cepeda 2016): for every chain
#' X -> M1 (-> M2 ...) -> Y of structural paths, the product of its path coefficients, as columns
#' "specific: X -> M1 -> Y" of a draws matrix (rows = bootstrap samples, or the one row of the
#' original estimates). Lines of R, so exported scripts compute them the same way. Re-running it on a
#' matrix that has them already recomputes them (the parallel bootstrap's parts carry them).
PS_SPECIFIC_INDIRECT <- c(
  "# Specific indirect effects: per draw, the product of the path coefficients along every chain",
  "# X -> M (-> M2 ...) -> Y (Zhao, Lynch & Chen 2010; Nitzl, Roldan & Cepeda 2016). cSEM names a",
  "# path \"Y ~ X\", seminr \"X -> Y\". At most 500 chains (a larger model gets the first 500).",
  "specific_indirect <- function(x) {",
  "  x <- x[, !startsWith(colnames(x), \"specific: \"), drop = FALSE]",
  "  pc <- colnames(x)[startsWith(colnames(x), \"path: \")]",
  "  e <- sub(\"^path: \", \"\", pc)",
  "  csem <- grepl(\" ~ \", e, fixed = TRUE)",
  "  from <- ifelse(csem, sub(\".* ~ \", \"\", e), sub(\" -> .*\", \"\", e))",
  "  to <- ifelse(csem, sub(\" ~ .*\", \"\", e), sub(\".* -> \", \"\", e))",
  "  chains <- list()",
  "  grow <- function(nodes, cols) {",
  "    for (k in which(from == nodes[length(nodes)] & !(to %in% nodes))) {",
  "      if (length(chains) >= 500) return(invisible())",
  "      n2 <- c(nodes, to[k])",
  "      c2 <- c(cols, pc[k])",
  "      if (length(n2) > 2) chains[[length(chains) + 1]] <<- list(nodes = n2, cols = c2)",
  "      grow(n2, c2)",
  "    }",
  "  }",
  "  for (s in unique(from)) grow(s, character(0))",
  "  if (!length(chains)) return(x)",
  "  sp <- vapply(chains, function(ch) Reduce(`*`, lapply(ch$cols, function(cl) x[, cl])), numeric(nrow(x)))",
  "  sp <- matrix(sp, nrow = nrow(x))",
  "  colnames(sp) <- vapply(chains, function(ch) paste0(\"specific: \", paste(ch$nodes, collapse = \" -> \")), \"\")",
  "  cbind(x, sp)",
  "}"
)

#' The summary's options from the request: tails (1 or 2) and the jackknife for BCa.
ps_boot_tails <- function(req) if (identical(as.integer(req$boot$tails %||% 2L), 1L)) 1L else 2L
ps_boot_bca <- function(req) identical(req$boot$interval, "bca")

# Cores for bootstrapping in desktop R. The browser's R has one core (cores
# <- 1); through the desktop helper the request asks for the helper's cores.
#' cSEM's parallel plan with req$cores processes (1 to 64; 1 = sequential).
#' cSEM draws every sample from its own seed, so the results are identical
#' for any number of cores.
ps_cores_csem <- function(req) {
  n <- suppressWarnings(as.integer(req$cores %||% 1L))
  if (length(n) != 1 || is.na(n) || n < 1) n <- 1L
  n <- min(n, 64L)
  c(
    "# Parallel resampling in desktop R: cores > 1. cSEM's results are identical for any number of cores.",
    sprintf("cores <- %d", n),
    "plan <- if (cores == 1) \"sequential\" else if (.Platform$OS.type == \"windows\") \"multisession\" else \"multicore\"",
    "options(mc.cores = cores)  # (the number of processes of cSEM's parallel plan)"
  )
}
#' seminr's bootstrap with req$cores processes (its results are identical for any number of cores).
ps_cores_seminr <- function(req) {
  c(
    "# Parallel bootstrapping in desktop R: cores > 1 (seminr's results are identical for any number of cores).",
    ps_cores_csem(req)[2]
  )
}
PS_CORES_LAVAAN <- c(
  "# Parallel bootstrapping in desktop R (macOS / Linux): cores > 1 is much faster, but lavaan's draws then",
  "# depend on the number of cores, so the results differ from PLS Studio's (which uses cores <- 1).",
  "cores <- 1"
)

#' Parallel bootstrap (PLS Studio's "parallel workers" option): the samples are
#' drawn in chunks (req$boot$chunkR samples with seed req$boot$chunkSeed each),
#' so the draws do not depend on how many R sessions share the work. `chunk_fn`
#' is the R code of `draw_chunk(R, seed)`, which returns list(draws, original).
#' In the app, one call draws one chunk (req$boot$part = k, returning its draws)
#' and a last call summarises all of them (req$boot$draws); the exported script
#' draws every chunk in turn.
ps_boot_chunked <- function(req) !is.null(req$boot$chunkR)
ps_boot_draw_lines <- function(req, chunk_fn) {
  R <- as.integer(req$boot$chunkR)
  seeds <- as.integer(req$boot$chunkSeed)
  if (!length(R) || length(R) != length(seeds) || anyNA(R) || anyNA(seeds) || any(R < 1)) {
    stop("Invalid bootstrap chunks in the request.")
  }
  part <- req$boot$part
  if (!is.null(req$boot$draws)) {
    return(c(
      "# The draws of all chunks (computed in parallel R sessions).",
      "draws <- boot_draws; original <- boot_original"
    ))
  }
  if (!is.null(part)) {
    part <- as.integer(part)
    if (is.na(part) || part < 1 || part > length(R)) stop("Invalid bootstrap chunk.")
    R <- R[part]
    seeds <- seeds[part]
  }
  c(
    chunk_fn,
    sprintf(
      "# Parallel bootstrap: the samples in %d chunk%s, chunk k drawn with its own seed, so the draws",
      length(R),
      if (length(R) > 1) "s" else ""
    ),
    "# do not depend on the number of R sessions; the chunks can run in parallel (e.g. parallel::mclapply).",
    sprintf("chunks <- data.frame(R = c(%s), seed = c(%s))", paste(R, collapse = ", "), paste(seeds, collapse = ", ")),
    "parts <- lapply(seq_len(nrow(chunks)), function(k) draw_chunk(chunks$R[k], chunks$seed[k]))",
    "draws <- do.call(rbind, lapply(parts, `[[`, \"draws\")); original <- parts[[1]]$original"
  )
}
#' A numeric matrix as base64 of its doubles, row by row (little-endian IEEE 754): exact (NA, NaN and Inf included),
#' and about half the size of the same numbers as JSON text, which also reads and writes far faster.
ps_doubles_b64 <- function(m) {
  gsub("[\r\n]", "", jsonlite::base64_enc(writeBin(as.double(t(m)), raw(), size = 8, endian = "little")))
}
#' The matrix of `rows` rows and `cols` columns from ps_doubles_b64's text (refused unless the sizes agree).
ps_b64_doubles <- function(text, rows, cols) {
  rows <- suppressWarnings(as.integer(rows))
  bytes <- if (is.character(text) && length(text) == 1) jsonlite::base64_dec(text) else raw(0)
  if (length(rows) != 1 || is.na(rows) || rows < 0 || length(bytes) != rows * cols * 8) {
    stop("Invalid bootstrap draws in the request.")
  }
  matrix(readBin(bytes, "double", n = rows * cols, size = 8, endian = "little"), nrow = rows, ncol = cols, byrow = TRUE)
}
#' Inputs of the summarising call: the draws of all chunks (req$boot$draws: {names, parts: [{rows, values}], original},
#' the values and the originals as ps_doubles_b64 gave them).
ps_boot_inputs <- function(req, inputs) {
  d <- req$boot$draws
  if (is.null(d)) {
    return(inputs)
  }
  nms <- as.character(unlist(d$names))
  blocks <- lapply(d$parts, function(p) ps_b64_doubles(p$values, p$rows, length(nms)))
  m <- do.call(rbind, blocks)
  colnames(m) <- nms
  original <- setNames(as.numeric(ps_b64_doubles(d$original, 1, length(nms))), nms)
  c(inputs, list(boot_draws = m, boot_original = original))
}
#' The draws of one chunk as JSON (in-app parallel calls): the draws as base64 (ps_doubles_b64), sent back unchanged
#' with the summarising call.
ps_boot_part_json <- function(env) {
  D <- env$draws
  ps_json(list(
    names = I(colnames(D)),
    rows = nrow(D),
    values = ps_doubles_b64(D),
    original = ps_doubles_b64(matrix(env$original[colnames(D)], nrow = 1)),
    warnings = ps_quiet_2ndorder(env$.warnings)
  ))
}

ps_pls_boot <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_pls_build(req, allow_hoc = TRUE, allow_mi = TRUE, allow_ord = TRUE) # (ordinal: cSEM resamples the ordered factors)
  mi <- identical(req$missing, "mi")
  if (mi && ps_boot_chunked(req)) {
    stop("With multiple imputation the bootstrap runs in one piece per imputed data set.")
  }
  B <- as.integer(req$boot$samples)
  seed <- as.integer(req$boot$seed)
  conf <- ps_number(req$boot$confidence, "confidence level")
  body <- b$body
  # seminr's bootstrap always starts a PSOCK cluster (worker processes), which
  # R in the browser (webR) cannot do. The exported script runs in desktop R.
  if (b$pkg == "seminr" && !export && ps_in_browser()) {
    stop("seminr's bootstrap needs worker processes, which R in the browser cannot start. Bootstrap with cSEM, or export the seminr bootstrap script and run it in R.")
  }
  bca <- ps_boot_bca(req)
  if (bca && (mi || b$pkg != "cSEM")) {
    stop("BCa intervals need a jackknife, available here with cSEM (not with seminr or multiple imputation); choose percentile intervals.")
  }
  if (b$pkg == "cSEM") {
    # Same call with cSEM's resampling; R² per draw via a user function.
    body <- c(ps_cores_csem(req), body)
    extract <- c(
      if (isTRUE(b$two)) {
        "res <- fit$Second_stage$Information$Resamples$Estimates$Estimates1  # (two-stage: both stages are resampled together)"
      } else {
        "res <- fit$Estimates$Estimates_resample$Estimates1"
      },
      "groups <- c(path = \"Path_estimates\", total = \"Total_effect\", indirect = \"Indirect_effect\", loading = \"Loading_estimates\", weight = \"Weight_estimates\", r2 = \"R2\")",
      "# (a model without indirect effects has none to resample)",
      "groups <- groups[vapply(groups, function(k) length(res[[k]]$Original) > 0, TRUE)]",
      "draws <- do.call(cbind, lapply(names(groups), function(g) { x <- as.matrix(res[[groups[[g]]]]$Resampled); colnames(x) <- paste0(g, \": \", names(res[[groups[[g]]]]$Original)); x }))",
      "original <- unlist(lapply(names(groups), function(g) setNames(res[[groups[[g]]]]$Original, paste0(g, \": \", names(res[[groups[[g]]]]$Original)))))"
    )
    resample <- if (isTRUE(b$two)) {
      ", .resample_method = \"bootstrap\", .R = %s, .seed = %s, .eval_plan = plan, .user_funs = list(R2 = function(.object) { r <- .object$Second_stage$Estimates$R2; setNames(r, sub(\"_temp$\", \"\", names(r))) }))"
    } else {
      ", .resample_method = \"bootstrap\", .R = %s, .seed = %s, .eval_plan = plan, .user_funs = list(R2 = function(.object) .object$Estimates$R2))"
    }
    # Inadmissible PLSc draws: dropped (cSEM's default) or kept (as matrixpls keeps them).
    if (identical(req$boot$inadmissible, "keep")) {
      resample <- sub(".resample_method = \"bootstrap\"", ".resample_method = \"bootstrap\", .handle_inadmissibles = \"ignore\"", resample, fixed = TRUE)
    }
    if (ps_boot_chunked(req)) {
      call <- sub("^fit <- ", "", body[length(body)])
      fit_lines <- sprintf("  fit <- %s", sub(")$", sprintf(resample, "R", "seed"), call))
      if (!identical(req$boot$inadmissible, "keep")) {
        # cSEM refuses a chunk with fewer than two admissible draws (common for PLSc in small samples): the
        # chunk's draws count as failed (at most one admissible draw lost), the refit keeping them gives the originals.
        ignore <- sub(".resample_method = \"bootstrap\"", ".resample_method = \"bootstrap\", .handle_inadmissibles = \"ignore\"", resample, fixed = TRUE)
        fit_lines <- c(
          sprintf("  fit <- tryCatch(%s,", sub(")$", sprintf(resample, "R", "seed"), call)),
          "    error = function(e) if (grepl(\"Less than 2 admissible\", conditionMessage(e), fixed = TRUE)) NULL else stop(e))",
          "  # (cSEM refuses a chunk with fewer than two admissible draws: its draws count as failed)",
          "  none <- is.null(fit)",
          sprintf("  if (none) fit <- %s", sub(")$", sprintf(ignore, "R", "seed"), call))
        )
      }
      body <- c(body, ps_boot_draw_lines(req, c(
        "draw_chunk <- function(R, seed) {",
        fit_lines,
        paste0("  ", extract),
        if (!identical(req$boot$inadmissible, "keep")) "  if (none) draws <- draws[0, , drop = FALSE]",
        "  list(draws = draws, original = original)", "}"
      )))
    } else {
      call <- body[length(body)]
      body[length(body)] <- sub(")$", sprintf(resample, B, seed), call)
      body <- c(body, extract)
      if (bca) {
        # BCa: cSEM's jackknife (each observation left out once) gives the acceleration.
        jk <- sub(
          ", .R = %s, .seed = %s",
          "",
          sub("\"bootstrap\"", "\"jackknife\"", resample, fixed = TRUE),
          fixed = TRUE
        )
        jx <- gsub("fit$", "fit_jack$", extract, fixed = TRUE)
        jx <- sub("^draws <- ", "jack <- ", jx[!grepl("^original <- ", jx)])
        body <- c(
          body, "# Jackknife for the BCa intervals' acceleration (cSEM, .resample_method = \"jackknife\").",
          sub("^fit <- ", "fit_jack <- ", sub(")$", jk, call)), jx, "jack <- jack[, colnames(draws), drop = FALSE]"
        )
      }
    }
  } else {
    body <- c(
      body,
      ps_cores_seminr(req),
      sprintf("boot <- bootstrap_model(fit, nboot = %d, seed = %d, cores = cores)", B, seed),
      "# Draws as columns \"group: row -> column\" (paths: from -> to; loadings/weights: indicator -> construct).",
      "flat <- function(a, g, keep) { d <- dim(a); out <- t(matrix(a, nrow = d[1] * d[2])); colnames(out) <- paste0(g, \": \", as.vector(outer(dimnames(a)[[1]], dimnames(a)[[2]], paste, sep = \" -> \"))); out[, as.vector(keep), drop = FALSE] }",
      "orig <- function(m, g, keep) setNames(as.vector(m)[as.vector(keep)], paste0(g, \": \", as.vector(outer(rownames(m), colnames(m), paste, sep = \" -> \")))[as.vector(keep)])",
      "P <- fit$path_coef; TE <- summary(fit)$total_effects[rownames(P), colnames(P)]",
      "kp <- P != 0; kt <- abs(TE) > 1e-12; ki <- abs(TE - P) > 1e-12; kl <- fit$outer_loadings != 0; kw <- fit$outer_weights != 0",
      "draws <- cbind(flat(boot$boot_paths, \"path\", kp), flat(boot$boot_total_paths, \"total\", kt), flat(boot$boot_total_paths - boot$boot_paths, \"indirect\", ki),",
      "  flat(boot$boot_loadings, \"loading\", kl), flat(boot$boot_weights, \"weight\", kw))",
      "original <- c(orig(P, \"path\", kp), orig(TE, \"total\", kt), orig(TE - P, \"indirect\", ki), orig(fit$outer_loadings, \"loading\", kl), orig(fit$outer_weights, \"weight\", kw))"
    )
  }
  body <- c(
    body,
    PS_SPECIFIC_INDIRECT,
    "draws <- specific_indirect(draws)",
    "original <- specific_indirect(t(original))[1, ]",
    if (bca) "jack <- specific_indirect(jack)",
    PS_BOOT_SUMMARY,
    sprintf(
      "result <- boot_summary(draws, original[colnames(draws)], confidence = %s, tails = %d%s)",
      format(conf),
      ps_boot_tails(req),
      if (bca) ", jack = jack" else ""
    )
  )
  title <- sprintf("Bootstrap, %d samples (%s)", B, b$pkg)
  if (mi) {
    # Multiple imputation: the bootstrap in every imputed data set (same seed), pooled by Rubin's rules.
    if (export) {
      stop("The bootstrap with multiple imputation runs per imputed data set and is not exported as one script; export the estimation script.")
    }
    mi <- ps_impute(req, b$inputs)
    imp <- mi$imp
    envs <- lapply(seq_len(imp$m), function(k) ps_run(body, list(data = mice::complete(imp, k))))
    pooled <- ps_rubin(lapply(envs, function(e) e$result), conf)
    return(ps_json(list(
      stats = ps_boot_keys(pooled, b, req), samples = B, imputations = imp$m, imputationMethod = mi$method,
      failed = max(vapply(envs, function(e) B - sum(rowSums(is.finite(e$draws)) > 0), 0)),
      confidence = conf,
      warnings = unique(c(mi$warnings, unlist(lapply(envs, function(e) ps_quiet_2ndorder(e$.warnings)))))
    )))
  }
  if (export) {
    return(ps_script(title, b$pkg, b$inputs, body, "print(result, digits = 4)"))
  }
  if (ps_boot_chunked(req) && !is.null(req$boot$part)) {
    return(ps_boot_part_json(ps_run(body[seq_len(grep("^result <- boot_summary", body) - 1)], b$inputs)))
  }
  env <- ps_run(body, ps_boot_inputs(req, b$inputs))
  ps_json(list(
    stats = ps_boot_keys(env$result, b, req),
    samples = B,
    failed = B - sum(rowSums(is.finite(env$draws)) > 0),
    tails = ps_boot_tails(req),
    interval = if (bca) "bca" else "percentile",
    confidence = conf,
    warnings = ps_quiet_2ndorder(env$.warnings)
  ))
}

#' Map package parameter names to the app's bootstrap keys (path:from:to, loading:indicator, …).
ps_boot_keys <- function(r, b, req) {
  n <- b$n
  lv <- c(setNames(n$cname, b$cv), setNames(vapply(b$terms, function(m) ps_int_name(m$from, m$moderator), ""), b$int_l))
  ind <- setNames(n$all_inds, unname(n$iv[n$all_inds]))
  out <- list()
  for (i in seq_len(nrow(r))) {
    g <- sub(":.*", "", r$parameter[i])
    x <- sub("^[a-z0-9]+: ", "", r$parameter[i])
    if (b$pkg == "cSEM") {
      parts <- strsplit(x, " (~|=~|<~) ")[[1]]
      lhs <- parts[1]
      rhs <- parts[2]
      if (g == "r2") {
        lhs <- x
        rhs <- NA
      }
    } else {
      parts <- strsplit(x, " -> ")[[1]]
      # seminr: [from, to] for paths; [indicator, construct] for loadings/weights.
      if (g %in% c("loading", "weight")) {
        lhs <- parts[2]
        rhs <- parts[1]
      } else {
        lhs <- parts[2]
        rhs <- parts[1]
      }
    }
    if (g == "specific") {
      sk <- ps_boot_specific_key(x, lv)
      if (!is.null(sk)) out[[length(out) + 1]] <- c(sk, ps_boot_row(r, i, g))
      next
    }
    # Skip package-internal entries (e.g. seminr's "X*M_intxn" pseudo-indicator).
    if (!(lhs %in% names(lv)) || (!is.na(rhs) && !(rhs %in% c(names(lv), names(ind))))) next
    # A second-order construct's loading / weight on a component (cSEM: "H =~ C", "H <~ C").
    if (g %in% c("loading", "weight") && !is.na(rhs) && rhs %in% names(lv)) {
      out[[length(out) + 1]] <- c(
        list(
          key = sprintf("%s:%s:%s", if (g == "loading") "hoLoading" else "hoWeight", lv[[lhs]], lv[[rhs]]),
          label = if (g == "loading") sprintf("%s → %s", lv[[lhs]], lv[[rhs]]) else sprintf("%s → %s", lv[[rhs]], lv[[lhs]])
        ),
        list(
          group = g,
          original = r$original[i],
          mean = r$mean[i],
          sd = r$sd[i],
          t = r$t[i],
          p = r$p[i],
          ciLow = r$ci_low[i],
          ciHigh = r$ci_high[i]
        )
      )
      next
    }
    key <- switch(g,
      path = ,
      total = ,
      indirect = {
        f <- lv[[rhs]]
        t <- lv[[lhs]]
        list(key = sprintf("%s:%s:%s", g, f, t), label = sprintf("%s → %s", f, t))
      },
      loading = list(key = sprintf("loading:%s", ind[[rhs]]), label = sprintf("%s → %s", lv[[lhs]], ind[[rhs]])),
      weight = list(key = sprintf("weight:%s", ind[[rhs]]), label = sprintf("%s → %s", ind[[rhs]], lv[[lhs]])),
      r2 = list(key = sprintf("r2:%s", lv[[lhs]]), label = lv[[lhs]])
    )
    out[[length(out) + 1]] <- c(key, list(
      group = g,
      original = r$original[i],
      mean = r$mean[i],
      sd = r$sd[i],
      t = r$t[i],
      p = r$p[i],
      ciLow = r$ci_low[i],
      ciHigh = r$ci_high[i]
    ))
  }
  out
}

#' A specific indirect effect's key and label: "specific:X:M:Y", "X → M → Y" (NULL when a construct
#' on the chain is not one of the model's, e.g. a package-internal name).
ps_boot_specific_key <- function(x, lv) {
  nodes <- strsplit(x, " -> ", fixed = TRUE)[[1]]
  if (length(nodes) < 3 || !all(nodes %in% names(lv))) {
    return(NULL)
  }
  names_app <- vapply(nodes, function(v) lv[[v]], "")
  list(
    key = paste0("specific:", paste(names_app, collapse = ":")),
    label = paste(names_app, collapse = " → ")
  )
}
#' One summary row's statistics, as the app's bootstrap statistics carry them.
ps_boot_row <- function(r, i, g) {
  list(
    group = g,
    original = r$original[i],
    mean = r$mean[i],
    sd = r$sd[i],
    t = r$t[i],
    p = r$p[i],
    ciLow = r$ci_low[i],
    ciHigh = r$ci_high[i]
  )
}

#' The draws of a lavaan / modsem bootstrap: `draw` is the R code of one run of
#' R samples from seed `seed` (a matrix, a row per sample); all B at once, or in
#' chunks (parallel option).
ps_cb_draws <- function(req, setup, expr, B, seed) {
  if (ps_boot_chunked(req)) {
    return(ps_boot_draw_lines(req, c(
      "draw_chunk <- function(R, seed) {", paste0("  ", setup),
      paste0(c("  draws <- ", rep("  ", length(expr) - 1)), expr), "  list(draws = draws, original = original)", "}"
    )))
  }
  c(sprintf("R <- %d; seed <- %d", B, seed), setup, paste0(c("draws <- ", rep("", length(expr) - 1)), expr))
}

ps_cb_boot <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_cb_build_fit(req)
  if (isTRUE(b$robust)) {
    stop("Robust ML (rsem) has its own robust standard errors; the bootstrap resamples the raw data with ML or MLR.")
  }
  if (isTRUE(b$mi)) {
    stop("With multiple imputation the standard errors are pooled by Rubin's rules; the bootstrap is not combined with it.")
  }
  if (b$matrix_input) stop("Bootstrapping needs raw data; this dataset is a covariance matrix.")
  # (lavaan refits a bifactor rotation in each sample without aligning it to the original: the specific
  #  factors swap and flip between samples, and many refits fail, so the intervals would mean nothing)
  if (isTRUE(b$bifactor)) {
    stop("A bifactor rotation cannot be bootstrapped: lavaan does not align the rotated factors across samples. Use the standard errors of the estimates.")
  }
  B <- as.integer(req$boot$samples)
  seed <- as.integer(req$boot$seed)
  conf <- ps_number(req$boot$confidence, "confidence level")
  bca <- ps_boot_bca(req)
  if (bca && (!is.null(b$modsem) || !is.null(b$cluster_var))) {
    stop("BCa intervals need a jackknife, which is not available here for LMS / QML or two-level models; choose percentile intervals.")
  }
  if (!is.null(b$modsem)) {
    return(ps_cb_boot_modsem(b, B, seed, conf, export, req))
  }
  body <- c(
    b$body,
    "# Standardised paths, total and indirect effects, loadings and R² of one fitted model;",
    "# with several groups or levels (blocks) each statistic is named \"... @block\".",
    "std_stats <- function(f, keep = NULL) {",
    "  # parameterEstimates keeps the group / level columns (standardizedSolution drops them for two-level models).",
    "  ss_all <- parameterEstimates(f, se = FALSE, standardized = TRUE); ss_all$est.std <- ss_all$std.all",
    "  nb <- lavInspect(f, \"ngroups\") * lavInspect(f, \"nlevels\"); r2_all <- lavInspect(f, \"r2\")",
    "  v <- unlist(lapply(seq_len(nb), function(bk) {",
    "  # The block of each row: its group or its level (standardizedSolution names whichever applies).",
    "  blk <- if (\"block\" %in% names(ss_all)) ss_all$block else if (\"group\" %in% names(ss_all) && max(ss_all$group) > 1) ss_all$group else if (\"level\" %in% names(ss_all)) ss_all$level else rep(1L, nrow(ss_all))",
    "  ss <- if (nb > 1) ss_all[blk == bk, ] else ss_all",
    "  lv <- lavNames(f, \"lv\"); reg <- ss[ss$op == \"~\", ]",
    "  vars <- unique(c(lv, reg$lhs, reg$rhs))",
    "  Bm <- matrix(0, length(vars), length(vars), dimnames = list(vars, vars))  # [from, to]",
    "  for (i in seq_len(nrow(reg))) Bm[reg$rhs[i], reg$lhs[i]] <- reg$est.std[i]",
    "  Tm <- solve(diag(length(vars)) - Bm) - diag(length(vars)); dimnames(Tm) <- dimnames(Bm)",
    "  tot <- which(abs(Tm) > 1e-12, arr.ind = TRUE); ind <- which(abs(Tm - Bm) > 1e-12, arr.ind = TRUE)",
    "  ld <- ss[ss$op == \"=~\" & !(ss$rhs %in% lv), ]; wt <- ss[ss$op == \"<~\", ]  # loadings; composite weights",
    "  r2 <- if (nb > 1) r2_all[[bk]] else r2_all; r2 <- r2[names(r2) %in% unique(reg$lhs)]",
    "  # (paste0 turns an empty vector into one empty string: name only non-empty groups)",
    "  lab <- function(g, a, b = NULL) if (length(a)) paste0(g, \": \", a, if (!is.null(b)) paste0(\" -> \", b)) else character(0)",
    "  v <- c(setNames(reg$est.std, lab(\"path\", reg$rhs, reg$lhs)),",
    "    setNames(Tm[tot], lab(\"total\", vars[tot[, 1]], vars[tot[, 2]])),",
    "    setNames((Tm - Bm)[ind], lab(\"indirect\", vars[ind[, 1]], vars[ind[, 2]])),",
    "    setNames(ld$est.std, lab(\"loading\", ld$lhs, ld$rhs)),",
    "    setNames(wt$est.std, lab(\"weight\", wt$lhs, wt$rhs)),",
    "    setNames(unname(r2), lab(\"r2\", names(r2))))",
    "  # Unstandardised: every free parameter and defined parameter (:=), as the estimates table lists them",
    "  # (Mplus BOOTSTRAP: bootstrap standard errors of the model results and of MODEL INDIRECT / NEW).",
    "  pt <- parTable(f); pt <- pt[pt$free > 0 | pt$op == \":=\", ]",
    "  if (nb > 1) pt <- pt[pt$block == bk | (bk == 1 & pt$op == \":=\"), ]",
    "  v <- c(v, setNames(pt$est, paste0(\"estimate: \", pt$lhs, \"|\", pt$op, \"|\", pt$rhs)))",
    "  if (nb > 1 && length(v)) names(v) <- paste0(names(v), \" @\", bk)",
    "  v",
    "  }))",
    "  # Every draw reports the original's parameters, in the same order.",
    "  if (is.null(keep)) v else setNames(v[keep], keep)",
    "}",
    "original <- std_stats(fit)",
    if (!is.null(b$cluster_var)) {
      c(
        "# Two-level model: lavaan does not bootstrap multilevel models, so whole clusters are resampled",
        "# with replacement (each drawn cluster gets a new id) and the model is refitted.",
        sprintf("refit <- function(d) %s", sub("data = data", "data = d", sub("^fit <- ", "", b$call), fixed = TRUE)),
        sprintf("cl <- data[[\"%s\"]]; boot_errors <- character(0)", b$cluster_var),
        if (!is.null(b$group_var)) {
          c(
            "# With groups, clusters are resampled within their group (so every group keeps its number of clusters).",
            sprintf("strata <- split(unique(cl), data[[\"%s\"]][match(unique(cl), cl)])", b$group_var)
          )
        } else {
          "strata <- list(unique(cl))"
        },
        ps_cb_draws(req, "set.seed(seed)", c(
          "t(vapply(seq_len(R), function(r) {",
          "  s <- unlist(lapply(strata, function(ids) ids[sample.int(length(ids), replace = TRUE)]), use.names = FALSE)",
          sprintf(
            "  d <- do.call(rbind, lapply(seq_along(s), function(k) { x <- data[cl == s[k], , drop = FALSE]; x[[\"%s\"]] <- k; x }))",
            b$cluster_var
          ),
          "  tryCatch(std_stats(refit(d), names(original)),",
          "    error = function(e) { boot_errors <<- c(boot_errors, conditionMessage(e)); rep(NA_real_, length(original)) })",
          "}, numeric(length(original))))"
        ), B, seed),
        sprintf(
          "if (length(boot_errors)) warning(sprintf(\"%%d of %d cluster resamples failed, e.g.: %%s\", length(boot_errors), boot_errors[1]))",
          B
        )
      )
    } else {
      c(
        PS_CORES_LAVAAN,
        ps_cb_draws(req, NULL, c(
          "bootstrapLavaan(fit, R = R, FUN = function(f) std_stats(f, names(original)), iseed = seed,",
          "  parallel = if (cores > 1) \"multicore\" else \"no\", ncpus = cores)"
        ), B, seed)
      )
    },
    "colnames(draws) <- names(original)",
    if (bca) {
      c(
        "# Jackknife for the BCa intervals' acceleration: the model refitted with each case left out.",
        sprintf("refit <- function(d) %s", sub("data = data", "data = d", sub("^fit <- ", "", b$call), fixed = TRUE)),
        "jack <- t(vapply(seq_len(nrow(data)), function(i) tryCatch(std_stats(refit(data[-i, , drop = FALSE]), names(original)),",
        "  error = function(e) rep(NA_real_, length(original))), numeric(length(original))))",
        "colnames(jack) <- names(original)"
      )
    },
    PS_BOOT_SUMMARY,
    sprintf(
      "result <- boot_summary(draws, original, confidence = %s, tails = %d%s)",
      format(conf),
      ps_boot_tails(req),
      if (bca) ", jack = jack" else ""
    )
  )
  if (export) {
    return(ps_script(sprintf("Bootstrap, %d samples (lavaan)", B), "lavaan", b$inputs, body, "print(result, digits = 4)"))
  }
  if (ps_boot_chunked(req) && !is.null(req$boot$part)) {
    return(ps_boot_part_json(ps_run(body[seq_len(grep("^result <- boot_summary", body) - 1)], b$inputs)))
  }
  env <- ps_run(body, ps_boot_inputs(req, b$inputs))
  b <- ps_esem_align(b, env$fit)
  constructs <- c(b$n$cname, b$int_names)
  back <- ps_back_map(b, constructs)
  r <- env$result
  # Several groups or levels: statistics per block ("... @2"), between-level factors named *_b.
  back <- c(back, setNames(constructs, paste0(unname(b$lname[constructs]), "_b")))
  blocks <- if (!is.null(b$cluster_var) && is.null(b$group_var)) c("Within", "Between") else NULL
  stats <- lapply(seq_len(nrow(r)), function(i) {
    par <- r$parameter[i]
    block <- if (grepl(" @[0-9]+$", par)) as.integer(sub(".* @", "", par)) else NULL
    par <- sub(" @[0-9]+$", "", par)
    g <- sub(":.*", "", par)
    parts <- strsplit(sub("^[a-z0-9]+: ", "", par), " -> ")[[1]]
    a <- ps_back(parts[1], back, FALSE)
    z <- if (length(parts) > 1) ps_back(parts[2], back, FALSE) else NA
    # (an unstandardised parameter: "estimate: lhs|op|rhs" in lavaan's names, shown in the app's)
    est <- if (g == "estimate") {
      strsplit(sub("^estimate: ", "", par), "|", fixed = TRUE)[[1]]
    } else {
      NULL
    }
    if (length(est) == 2) est <- c(est, "")
    k <- switch(g,
      path = ,
      total = ,
      indirect = list(key = sprintf("%s:%s:%s", g, a, z), label = sprintf("%s → %s", a, z)),
      estimate = if (est[2] == ":=") {
        list(key = sprintf("estimate:%s", est[1]), label = sprintf("%s := %s", est[1], est[3]))
      } else {
        list(
          key = sprintf("estimate:%s %s %s", ps_back(est[1], back), est[2], ps_back(est[3], back)),
          label = trimws(sprintf("%s %s %s", ps_back(est[1], back), est[2], ps_back(est[3], back)))
        )
      },
      loading = list(key = sprintf("loading:%s", z), label = sprintf("%s → %s", a, z)),
      weight = list(key = sprintf("weight:%s", z), label = sprintf("%s → %s", z, a)),
      r2 = list(key = sprintf("r2:%s", a), label = a)
    )
    c(
      k,
      list(
        group = g,
        block = block,
        original = r$original[i],
        mean = r$mean[i],
        sd = r$sd[i],
        t = r$t[i],
        p = r$p[i],
        ciLow = r$ci_low[i],
        ciHigh = r$ci_high[i]
      )
    )
  })
  ps_json(list(stats = stats, samples = B, blocks = blocks, failed = B - sum(rowSums(is.finite(env$draws)) > 0), confidence = conf, tails = ps_boot_tails(req), interval = if (bca) "bca" else "percentile", warnings = ps_quiet_2ndorder(env$.warnings)))
}

#' Bootstrap of a latent-interaction model estimated by LMS or QML (modsem).
#' modsem has no bootstrap of its own, so cases are resampled with replacement
#' and the model refitted; the statistics are modsem's standardised estimates.
ps_cb_boot_modsem <- function(b, B, seed, conf, export, req) {
  fit_line <- b$body[length(b$body)]
  body <- c(
    b$body,
    "# Standardised paths (the interaction X:Z included), total and indirect effects, loadings",
    "# and R\u00b2 of one fitted model, from modsem's standardized_estimates().",
    "std_stats <- function(f, keep = NULL) {",
    "  ss <- standardized_estimates(f)",
    "  reg <- ss[ss$op == \"~\", ]; ld <- ss[ss$op == \"=~\", ]",
    "  vars <- unique(c(ld$lhs, reg$lhs, reg$rhs))",
    "  Bm <- matrix(0, length(vars), length(vars), dimnames = list(vars, vars))  # [from, to]",
    "  for (i in seq_len(nrow(reg))) Bm[reg$rhs[i], reg$lhs[i]] <- reg$est[i]",
    "  Tm <- solve(diag(length(vars)) - Bm) - diag(length(vars)); dimnames(Tm) <- dimnames(Bm)",
    "  tot <- which(abs(Tm) > 1e-12, arr.ind = TRUE); ind <- which(abs(Tm - Bm) > 1e-12, arr.ind = TRUE)",
    "  # R\u00b2: one minus the standardised residual variance of each outcome.",
    "  en <- unique(reg$lhs)",
    "  r2 <- vapply(en, function(v) { r <- ss[ss$op == \"~~\" & ss$lhs == v & ss$rhs == v, ]; if (nrow(r)) 1 - r$est[1] else NA_real_ }, 0)",
    "  lab <- function(g, a, b = NULL) if (length(a)) paste0(g, \": \", a, if (!is.null(b)) paste0(\" -> \", b)) else character(0)",
    "  v <- c(setNames(reg$est, lab(\"path\", reg$rhs, reg$lhs)),",
    "    setNames(Tm[tot], lab(\"total\", vars[tot[, 1]], vars[tot[, 2]])),",
    "    setNames((Tm - Bm)[ind], lab(\"indirect\", vars[ind[, 1]], vars[ind[, 2]])),",
    "    setNames(ld$est, lab(\"loading\", ld$lhs, ld$rhs)),",
    "    setNames(unname(r2), lab(\"r2\", en)))",
    "  if (is.null(keep)) v else setNames(v[keep], keep)",
    "}",
    "original <- std_stats(fit)",
    "# modsem has no bootstrap of its own: cases are resampled with replacement and the model refitted.",
    "# (LMS refits are slow: expect seconds per sample.)",
    sprintf("refit <- function(d) %s", sub("data = data", "data = d", sub("^fit <- ", "", fit_line), fixed = TRUE)),
    "boot_errors <- character(0); boot_warnings <- character(0)",
    ps_cb_draws(req, "set.seed(seed)", c(
      "t(vapply(seq_len(R), function(r) {",
      "  d <- data[sample.int(nrow(data), replace = TRUE), , drop = FALSE]",
      "  # Warnings of single refits are counted, not repeated for every sample.",
      "  withCallingHandlers(tryCatch(std_stats(refit(d), names(original)),",
      "    error = function(e) { boot_errors <<- c(boot_errors, conditionMessage(e)); rep(NA_real_, length(original)) }),",
      "    warning = function(w) { boot_warnings <<- c(boot_warnings, conditionMessage(w)); invokeRestart(\"muffleWarning\") })",
      "}, numeric(length(original))))"
    ), B, seed),
    sprintf(
      "if (length(boot_errors)) warning(sprintf(\"%%d of %d bootstrap refits failed, e.g.: %%s\", length(boot_errors), boot_errors[1]))",
      B
    ),
    "if (length(boot_warnings)) warning(sprintf(\"%d warnings in the bootstrap refits, e.g.: %s\", length(boot_warnings), boot_warnings[1]))",
    "colnames(draws) <- names(original)",
    PS_BOOT_SUMMARY,
    sprintf("result <- boot_summary(draws, original, confidence = %s, tails = %d)", format(conf), ps_boot_tails(req))
  )
  title <- sprintf("Bootstrap, %d samples (%s, modsem)", B, toupper(b$modsem))
  if (export) {
    return(ps_script(title, c("modsem", "lavaan"), b$inputs, body, "print(result, digits = 4)"))
  }
  if (ps_boot_chunked(req) && !is.null(req$boot$part)) {
    return(ps_boot_part_json(ps_run(body[seq_len(grep("^result <- boot_summary", body) - 1)], b$inputs)))
  }
  env <- ps_run(body, ps_boot_inputs(req, b$inputs))
  constructs <- c(b$n$cname, b$int_names)
  back <- ps_back_map(b, constructs)
  r <- env$result
  stats <- lapply(seq_len(nrow(r)), function(i) {
    par <- r$parameter[i]
    g <- sub(":.*", "", par)
    parts <- strsplit(sub("^[a-z0-9]+: ", "", par), " -> ")[[1]]
    a <- ps_back(parts[1], back, FALSE)
    z <- if (length(parts) > 1) ps_back(parts[2], back, FALSE) else NA
    if (is.na(a) || (length(parts) > 1 && is.na(z))) {
      return(NULL)
    }
    k <- switch(g,
      path = ,
      total = ,
      indirect = list(key = sprintf("%s:%s:%s", g, a, z), label = sprintf("%s → %s", a, z)),
      loading = list(key = sprintf("loading:%s", z), label = sprintf("%s → %s", a, z)),
      r2 = list(key = sprintf("r2:%s", a), label = a)
    )
    c(
      k,
      list(
        group = g,
        original = r$original[i],
        mean = r$mean[i],
        sd = r$sd[i],
        t = r$t[i],
        p = r$p[i],
        ciLow = r$ci_low[i],
        ciHigh = r$ci_high[i]
      )
    )
  })
  ps_json(list(
    stats = Filter(Negate(is.null), stats),
    samples = B,
    failed = B - sum(rowSums(is.finite(env$draws)) > 0),
    tails = ps_boot_tails(req),
    interval = "percentile",
    confidence = conf,
    warnings = ps_quiet_2ndorder(env$.warnings)
  ))
}

#' cSEM's two-stage approach always corrects a second-order common factor in stage 2
#' and warns that it set .disattenuate; the script says so, the app does not repeat it.
ps_quiet_2ndorder <- function(w) grep("`.disattenuate = FALSE` is set to `TRUE`", w, value = TRUE, invert = TRUE, fixed = TRUE)

#' Rubin's rules for bootstrap results from m imputed data sets (one boot_summary table each):
#' the estimate is the mean of the m estimates; its variance T = W + (1 + 1/m) B, with W the mean
#' bootstrap variance and B the variance of the estimates between imputations; t with Rubin's (1987)
#' degrees of freedom, and the interval estimate +- t quantile * sqrt(T).
ps_rubin <- function(rs, confidence) {
  m <- length(rs)
  params <- Reduce(intersect, lapply(rs, function(r) r$parameter))
  rows <- lapply(params, function(p) {
    q <- vapply(rs, function(r) r$original[r$parameter == p][1], 0)
    u <- vapply(rs, function(r) r$sd[r$parameter == p][1]^2, 0)
    bm <- vapply(rs, function(r) r$mean[r$parameter == p][1], 0)
    qbar <- mean(q)
    W <- mean(u)
    Bv <- stats::var(q)
    Tv <- W + (1 + 1 / m) * Bv
    rr <- (1 + 1 / m) * Bv / W
    df <- if (!is.finite(rr) || rr <= 0) Inf else (m - 1) * (1 + 1 / rr)^2
    t <- qbar / sqrt(Tv)
    h <- stats::qt((1 + confidence) / 2, df) * sqrt(Tv)
    data.frame(
      parameter = p,
      original = qbar,
      mean = mean(bm),
      sd = sqrt(Tv),
      t = t,
      p = 2 * stats::pt(-abs(t), df),
      ci_low = qbar - h,
      ci_high = qbar + h
    )
  })
  do.call(rbind, rows)
}
