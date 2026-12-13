# Monte Carlo simulation with the R packages. Data: lavaan::simulateData from
# the population covariance matrix of the indicators (Vale-Maurelli for
# non-normal data). Estimation: cSEM (PLS / PLSc, bootstrap percentile CIs) and
# lavaan (CB-SEM, Wald CIs in the marker metric, Monte Carlo CIs for indirect
# effects, the model chi-square test). Per-replication seeds come from the app
# so results do not depend on how replications are split into chunks.

#' The script for one sample size and a set of replications (seeds given).
ps_mc_body <- function(req) {
  spec <- req$spec
  # Missing values (checked by ps_validate); none: rate 0.
  nr <- req$nonresponse
  miss <- list(
    rate = if (is.null(nr)) 0 else ps_number(nr$rate, "missing-value rate"),
    mar = identical(nr$mechanism, "MAR"),
    # The planned designs (missing completely at random by design, so mechanism MCAR). Three-form: each indicator's
    # block, 0 (X, on every form) or 1 to 3 (A, B, C). Wave-missing: each indicator's wave, 0 (the first, measured
    # on every case) to W - 1, and skip, the waves each case misses.
    design = if (is.null(nr$design)) {
      "none"
    } else if (identical(nr$design, "three-form") || identical(nr$design, "wave-missing")) {
      nr$design
    } else {
      stop("Unknown planned missing design.")
    },
    blocks = if (identical(nr$design, "three-form")) {
      b <- vapply(unlist(nr$blocks), function(x) ps_number(x, "three-form block"), 0)
      if (!length(b) || any(!b %in% 0:3)) stop("Each three-form block must be 0, 1, 2 or 3.")
      b
    } else if (identical(nr$design, "wave-missing")) {
      b <- vapply(unlist(nr$blocks), function(x) ps_number(x, "wave"), 0)
      if (!length(b) || any(b != round(b)) || any(b < 0) || !all(seq(0, max(b)) %in% b)) {
        stop("Each indicator's wave must be 0, 1, 2, ... with every wave present.")
      }
      b
    } else {
      NULL
    },
    skip = if (identical(nr$design, "wave-missing")) {
      k <- ps_number(nr$skip %||% 1, "number of waves missed")
      waves <- max(vapply(unlist(nr$blocks), function(x) ps_number(x, "wave"), 0)) + 1
      # (every pair of waves measured together on some cases: two later waves left on each case)
      if (k != round(k) || k < 1 || k > waves - 3) {
        stop("Every pair of waves must be measured together on some cases: each case keeps the first wave and at least two later waves.")
      }
      as.integer(k)
    } else {
      NULL
    },
    pls = c(mean = "mean", casewise = "casewise")[[nr$pls %||% "mean"]],
    cb = c(casewise = "listwise", fiml = "ml")[[nr$cb %||% "casewise"]]
  )
  # Bootstrap inference (checked by ps_validate): cSEM's sign-change option and the interval reported.
  # (individual is applied to the draws in pls_stats: cSEM 0.7.1's own fails on a model without indirect effects,
  # sign() of its empty indirect-effect estimates)
  sign_change <- c(none = "none", individual = "none", construct = "construct_reestimate")[[req$inference$signChange %||% "none"]]
  individual <- identical(req$inference$signChange, "individual")
  # Inadmissible PLSc bootstrap draws: dropped (cSEM's default) or kept (as matrixpls keeps them).
  keep_inadmissible <- identical(req$inference$inadmissible, "keep")
  interval <- c(percentile = "percentile", normal = "normal", basic = "basic", bca = "bca")[[req$inference$interval %||% "percentile"]]
  # Ordinal indicators: the thresholds to cut at (from the app), none: continuous.
  cuts <- vapply(req$ordinal$thresholds %||% list(), function(t) ps_number(t, "threshold"), 0)
  # (indicators cut at thresholds of their own: every indicator's, in the population's order, none for one left
  # continuous; a matrix when all have as many)
  pi_cuts <- req$ordinal$perIndicator
  cut_list <- if (length(pi_cuts)) {
    rows <- if (is.matrix(pi_cuts)) lapply(seq_len(nrow(pi_cuts)), function(i) pi_cuts[i, ]) else as.list(pi_cuts)
    lapply(rows, function(r) vapply(r, function(t) ps_number(t, "threshold"), 0))
  } else {
    NULL
  }
  categorised <- length(cuts) > 0 || length(cut_list) > 0
  # (alternating: the odd-numbered indicators cut at the mirrored thresholds, Rhemtulla et al. 2012)
  alternate <- isTRUE(req$ordinal$alternate)
  std_lv <- isTRUE(req$stdLv)
  n <- ps_names(spec$constructs)
  cv <- n$cv
  vars <- unname(n$iv[req$population$names])
  S <- req$population$Sigma
  # Fleishman's polynomial per indicator (a, b, c, d rows), applied to normal data: none for Vale-Maurelli.
  fl <- req$population$fleishman
  fleishman <- NULL
  if (length(fl)) {
    # (jsonlite reads the rows as a matrix; a list of rows is bound into one)
    m <- if (is.matrix(fl)) fl else do.call(rbind, fl)
    if (ncol(m) != 4) stop("Fleishman coefficients come in rows of four")
    fleishman <- matrix(vapply(m, function(v) ps_number(v, "Fleishman coefficient"), 0), nrow(m))
  }
  # Latent interactions (population.ts latent): the constructs' scores are drawn, then the indicators; each
  # interaction term is estimated by PLS as a construct of product indicators (Chin et al. 2003: every product of
  # a standardised indicator of a with one of b) and by regression as the product of standardised sum scores.
  lat <- req$population$latent
  num_mat <- function(m, what) {
    m <- if (is.matrix(m)) m else do.call(rbind, m)
    matrix(vapply(m, function(v) ps_number(v, what), 0), nrow(m))
  }
  terms <- list()
  pair_terms <- list()
  if (!is.null(lat)) {
    lat_names <- as.character(unlist(lat$constructs))
    if (!identical(lat_names, n$cname)) stop("The latent constructs do not match the model.")
    J <- length(lat_names)
    num_vec <- function(v, what) vapply(unlist(v), function(x) ps_number(x, what), 0)
    lat_L <- num_mat(lat$Lambda, "loading")
    lat_B <- num_mat(lat$B, "path")
    lat_phi <- num_mat(lat$Phi, "construct correlation")
    lat_theta <- num_vec(lat$theta, "error variance")
    lat_psi <- num_vec(lat$psi, "residual variance")
    lat_order <- as.integer(num_vec(lat$order, "construct order")) + 1L
    lat_exo <- which(vapply(unlist(lat$exogenous), isTRUE, TRUE))
    if (nrow(lat_L) != length(vars) || ncol(lat_L) != J || any(dim(lat_B) != J) || any(dim(lat_phi) != J)) {
      stop("The latent model does not match the constructs and indicators.")
    }
    if (length(lat_theta) != length(vars) || length(lat_psi) != J || !identical(sort(lat_order), seq_len(J))) {
      stop("The latent model does not match the constructs and indicators.")
    }
    dep <- function(x) paste(deparse(x), collapse = "")
    lat_code <- c(
      "# Latent interactions: exogenous factors drawn multivariate normal, each other construct from its predictors,",
      "# the centred products and its residual (variance psi, so it has variance 1), then x = Lambda eta + e.",
      sprintf("lat_L <- %s; lat_theta <- %s", dep(lat_L), dep(lat_theta)),
      sprintf("lat_B <- %s; lat_phi <- %s; lat_psi <- %s", dep(lat_B), dep(lat_phi), dep(lat_psi)),
      sprintf("lat_order <- %s; lat_exo <- %s", dep(lat_order), dep(lat_exo))
    )
    construct_at <- function(x) {
      j <- match(as.character(x), n$cname)
      if (length(j) != 1 || is.na(j)) stop("An interaction names an unknown construct.")
      j
    }
    # One product construct per pair of constructs, shared by every construct the pair acts on (X x Z -> Y and
    # X x Z -> W); a square (X x X) keeps each distinct product of two indicators once.
    terms <- list()
    pairs <- list()
    taken <- c(cv, n$iv)
    for (x in lat$interactions) {
      a <- construct_at(x$a); b <- construct_at(x$b); to <- construct_at(x$to)
      key <- paste(sort(c(a, b)), collapse = ":")
      if (is.null(pairs[[key]])) {
        term <- paste0(cv[[a]], "_x_", cv[[b]])
        while (term %in% taken) term <- paste0(term, "_")
        ka <- length(n$inds[[a]]); kb <- length(n$inds[[b]])
        pa <- rep(seq_len(ka), times = kb); pb <- rep(seq_len(kb), each = ka)
        if (a == b) {
          keep <- pa <= pb
          pa <- pa[keep]
          pb <- pb[keep]
        }
        prods <- paste(unname(n$iv[n$inds[[a]]])[pa], unname(n$iv[n$inds[[b]]])[pb], sep = "_x_")
        for (i in seq_along(prods)) while (prods[i] %in% c(taken, term, prods[-i])) prods[i] <- paste0(prods[i], "_")
        taken <- c(taken, term, prods)
        pairs[[key]] <- list(a = a, b = b, term = term, prods = prods, pa = pa, pb = pb)
      }
      if (any(vapply(terms, function(y) y$term == pairs[[key]]$term && y$to == to, TRUE))) {
        stop("An interaction is listed twice.")
      }
      terms[[length(terms) + 1]] <- c(
        list(to = to, value = ps_number(x$value, "interaction"), mean = ps_number(x$mean, "interaction mean")),
        pairs[[key]]
      )
    }
    # (each product construct once: its indicators, its regression score)
    pair_terms <- unname(pairs)
    lat_code <- c(
      lat_code,
      sprintf(
        "lat_int <- data.frame(a = %s, b = %s, to = %s, value = %s, mean = %s)",
        paste(deparse(vapply(terms, `[[`, 0L, "a")), collapse = ""),
        paste(deparse(vapply(terms, `[[`, 0L, "b")), collapse = ""),
        paste(deparse(vapply(terms, `[[`, 0L, "to")), collapse = ""),
        paste(deparse(vapply(terms, `[[`, 0, "value")), collapse = ""),
        paste(deparse(vapply(terms, `[[`, 0, "mean")), collapse = "")
      ),
      "generate_latent <- function(n) {",
      "  eta <- matrix(0, n, ncol(lat_L))",
      "  eta[, lat_exo] <- MASS::mvrnorm(n, rep(0, length(lat_exo)), lat_phi[lat_exo, lat_exo, drop = FALSE])",
      "  for (t in setdiff(lat_order, lat_exo)) {",
      "    v <- drop(eta %*% lat_B[t, ]) + stats::rnorm(n, 0, sqrt(lat_psi[t]))",
      "    for (k in which(lat_int$to == t)) v <- v + lat_int$value[k] * (eta[, lat_int$a[k]] * eta[, lat_int$b[k]] - lat_int$mean[k])",
      "    eta[, t] <- v",
      "  }",
      "  x <- eta %*% t(lat_L) + sweep(matrix(stats::rnorm(n * nrow(lat_L)), n), 2, sqrt(lat_theta), `*`)",
      "  colnames(x) <- vars",
      "  as.data.frame(x)",
      "}",
      # Product indicators: the indicators of a and b standardised, every pair multiplied.
      "add_products <- function(data) {",
      unlist(lapply(pair_terms, function(x) {
        ia <- unname(n$iv[n$inds[[x$a]]]); ib <- unname(n$iv[n$inds[[x$b]]])
        sprintf(
          "  za <- scale(data[%s]); zb <- scale(data[%s]); data[%s] <- as.data.frame(za[, %s, drop = FALSE] * zb[, %s, drop = FALSE])",
          ps_q(ia), ps_q(ib), ps_q(x$prods), dep(x$pa), dep(x$pb)
        )
      })),
      "  data",
      "}"
    )
    if (any(vapply(req$estimators, function(e) e$method == "cb" || isTRUE(e$consistent) || !is.null(e$approach) || isTRUE(e$dr), TRUE))) {
      stop("Latent interactions are estimated by PLS with product indicators or by regression on sum scores only.")
    }
  }
  # Estimation models: PLS keeps factors (=~) and composites (<~), unless the design estimates every construct as a
  # common factor (factorModel); CB-SEM treats every construct as a common factor.
  ind <- function(j) unname(n$iv[n$inds[[j]]])
  ends <- unique(vapply(spec$paths, `[[`, "", "to"))
  term_of <- function(t) vapply(Filter(function(x) n$cname[x$to] == t, terms), `[[`, "", "term")
  reg <- vapply(
    ends,
    function(t) paste(cv[[t]], "~", paste(c(cv[vapply(Filter(function(p) p$to == t, spec$paths), `[[`, "", "from")], term_of(t)), collapse = " + ")),
    ""
  )
  plsm <- c(
    vapply(
      seq_along(spec$constructs),
      function(j) paste(cv[[j]], if (identical(spec$constructs[[j]]$type, "composite") && !isTRUE(req$factorModel)) "<~" else "=~", paste(ind(j), collapse = " + ")),
      ""
    ),
    vapply(pair_terms, function(x) paste(x$term, "=~", paste(x$prods, collapse = " + ")), ""),
    reg,
    # (cSEM needs the construct correlations spelled out when there is no structural model)
    if (!length(spec$paths) && length(cv) > 1) utils::combn(unname(unlist(cv)), 2, function(x) paste(x[1], "~~", x[2]))
  )
  # Correlations of exogenous constructs fixed at 0 in the estimated model (population.ts: an omitted exoCor, a
  # misspecification when the population's is not 0; CB-SEM only, PLS estimates no such parameter)
  zero_cov <- vapply(
    Filter(function(k) isTRUE(k$zero) && identical(k$kind, "construct"), spec$covariances %||% list()),
    function(k) {
      ab <- c(as.character(k$a), as.character(k$b))
      if (length(ab) != 2 || !all(ab %in% n$cname)) stop("A correlation fixed at 0 names an unknown construct.")
      paste(cv[[ab[1]]], "~~ 0*", cv[[ab[2]]], sep = " ")
    },
    ""
  )
  # Cross-loadings CB-SEM estimates (population.ts crossLoadings estimated): the indicator also loads, freely, on
  # another construct (PLS and sum scores leave them out)
  cross_free <- vapply(req$cbCrossLoadings %||% list(), function(x) {
    i <- as.character(x$indicator); k <- as.character(x$construct)
    if (length(i) != 1 || length(k) != 1 || !k %in% n$cname || !i %in% names(n$iv)) stop("An estimated cross-loading names an unknown indicator or construct.")
    if (i %in% n$inds[[match(k, n$cname)]]) stop("An estimated cross-loading must be on another construct than the indicator's own.")
    paste(cv[[k]], "=~ NA*", n$iv[[i]], sep = " ")
  }, "")
  # (std.lv: every loading free, the factor variances fixed at 1 instead)
  cbm <- c(vapply(seq_along(spec$constructs), function(j) paste(cv[[j]], "=~", ps_marked(ind(j), free_first = std_lv)), ""), cross_free, reg, zero_cov)
  ordinal_est <- function(e) categorised && (isTRUE(e$ordinal) || (is.null(e$ordinal) && identical(e$estimator, "WLSMV")))
  if (miss$rate > 0 && identical(miss$cb, "ml") && any(vapply(req$estimators, function(e) identical(e$estimator, "WLSMV"), TRUE))) {
    stop("lavaan has no FIML for WLSMV: choose casewise deletion for CB-SEM.")
  }
  # Parcels (Bandalos 2002): a CB-SEM run on a parceling estimates the model with each parceled construct measured
  # by its parcels, the means of groups of its items (pc1, pc2, ...); estimated cross-loadings of items left as
  # items are kept. (jsonlite reads groups of equal size as a matrix, one group a row.)
  as_groups <- function(g) if (is.matrix(g)) lapply(seq_len(nrow(g)), function(i) g[i, ]) else as.list(g)
  parcel_runs <- lapply(req$estimators, function(e) {
    if (is.null(e$parcels) || !length(e$parcels)) return(NULL)
    if (e$method != "cb") stop("Only CB-SEM estimates parcels.")
    if (ordinal_est(e)) stop("Parcels are means of items: they are analysed as continuous.")
    groups <- list()
    measured <- list()
    for (p in e$parcels) {
      k <- match(as.character(p$construct), n$cname)
      if (length(k) != 1 || is.na(k)) stop("A parceling names an unknown construct.")
      for (g in as_groups(p$groups)) {
        items <- as.character(g)
        if (!length(items) || !all(items %in% n$inds[[k]])) stop("A parcel must hold items of its own construct.")
        name <- sprintf("pc%d", length(groups) + 1)
        groups[[name]] <- unname(n$iv[items])
        measured[[cv[[k]]]] <- c(measured[[cv[[k]]]], name)
      }
    }
    if (anyDuplicated(unlist(groups))) stop("An item can be in one parcel only.")
    kept <- vapply(req$cbCrossLoadings %||% list(), function(x) !(n$iv[[as.character(x$indicator)]] %in% unlist(groups)), TRUE)
    list(
      groups = groups,
      model = c(
        vapply(seq_along(spec$constructs), function(j) {
          own <- measured[[cv[[j]]]]
          paste(cv[[j]], "=~", ps_marked(if (is.null(own)) ind(j) else own, free_first = std_lv))
        }, ""),
        cross_free[kept], reg, zero_cov
      )
    )
  })
  req$params <- lapply(req$params, function(p) {
    # (fit tests and GoF are of the model, named 'model', not a construct)
    if (!is.null(p$interaction)) {
      ab <- match(as.character(unlist(p$interaction)), n$cname)
      hit <- Filter(function(x) identical(sort(c(x$a, x$b)), sort(ab)) && n$cname[x$to] == p$to, terms)
      if (length(hit) != 1) stop("A parameter names an unknown interaction.")
      p$from <- hit[[1]]$term
      p$to <- cv[[p$to]]
    } else if (p$kind == "loading") {
      # (a loading: from a construct to one of its indicators)
      p$from <- cv[[p$from]]
      p$to <- n$iv[[p$to]]
    } else if (p$kind != "fit" && p$from != "model") {
      p$from <- cv[[p$from]]
      p$to <- cv[[p$to]]
    }
    p
  })
  # A PLS measurement check: one of these (mcValidity.ts), '' for any other parameter.
  one_rule <- function(r) {
    if (!r %in% c("", "cr", "ave", "fl", "xl", "htmt", "htmt90", "htmtci", "gof", "cicfa", "cicfa90", "cicfa85", "chi1")) stop("Unknown measurement check.")
    r
  }
  # Composite reliabilities: per construct, its block's covariances with the construct (a) and covariance
  # matrix (S) in the population, in the order of the block's indicators (the app's blockMoments).
  rel_lines <- unlist(lapply(Filter(function(p) p$kind == "reliability", req$params), function(p) {
    a <- vapply(unlist(p$a), function(v) ps_number(v, "reliability moment"), 0)
    # (S is symmetric: the order the JSON matrix is read in does not matter)
    S <- vapply(unlist(p$S), function(v) ps_number(v, "reliability moment"), 0)
    if (length(S) != length(a)^2) stop("A reliability's covariance matrix does not match its block.")
    sprintf(
      "rel_truth[[%s]] <- list(a = %s, S = matrix(%s, %d))",
      ps_q(p$from),
      paste(deparse(unname(a)), collapse = ""),
      paste(deparse(unname(as.numeric(S))), collapse = ""),
      length(a)
    )
  }))
  # Population model: every indicator (co)variance fixed at its population value.
  pop <- c()
  for (i in seq_along(vars)) for (j in i:length(vars)) pop <- c(pop, sprintf("%s ~~ %s*%s", vars[i], format(S[i, j], digits = 15), vars[j]))
  # Two groups (Qureshi & Compeau 2009): the second group's indicator covariance matrix, n cases from each; every
  # estimator tests each path's difference (PLS: pooled-SE t on bootstrap SEs; CB-SEM: 1-df chi2 difference).
  mg <- !is.null(req$groups)
  pop2 <- c()
  mg_paths <- data.frame(from = character(0), to = character(0), label = character(0))
  if (mg) {
    S2 <- num_mat(req$groups$Sigma, "covariance")
    if (any(dim(S2) != length(vars))) stop("The second group's covariance matrix does not match the indicators.")
    for (i in seq_along(vars)) for (j in i:length(vars)) pop2 <- c(pop2, sprintf("%s ~~ %s*%s", vars[i], format(S2[i, j], digits = 15), vars[j]))
    if (!is.null(lat) || categorised || miss$rate > 0) stop("Two groups are drawn with continuous complete data and no interaction.")
    if (any(vapply(req$estimators, function(e) e$method == "regression", TRUE))) stop("Two groups are compared by PLS or CB-SEM.")
    if (any(vapply(req$estimators, function(e) e$method == "pls", TRUE)) && (req$bootSamples < 2 || interval == "bca")) {
      stop("Two groups: PLS compares the groups by bootstrap standard errors (no BCa).")
    }
    mg_paths <- data.frame(
      from = unname(cv[vapply(spec$paths, `[[`, "", "from")]),
      to = unname(cv[vapply(spec$paths, `[[`, "", "to")]),
      label = paste0("mg", seq_along(spec$paths))
    )
  }
  # The CB-SEM multigroup model: loadings equal across groups, each path labelled per group, its difference defined.
  cb_mg <- c(
    vapply(seq_along(spec$constructs), function(j) paste(cv[[j]], "=~", ps_marked(ind(j))), ""),
    vapply(unique(mg_paths$to), function(t) {
      k <- which(mg_paths$to == t)
      paste(t, "~", paste(sprintf("c(%s_1, %s_2)*%s", mg_paths$label[k], mg_paths$label[k], mg_paths$from[k]), collapse = " + "))
    }, ""),
    sprintf("d_%s := %s_2 - %s_1", mg_paths$label, mg_paths$label, mg_paths$label),
    cross_free,
    zero_cov
  )
  est_lines <- unlist(lapply(seq_along(req$estimators), function(ei) {
    e <- req$estimators[[ei]]
    if (e$method == "regression") {
      return(sprintf(
        "  res[%d] <- list(tryCatch(reg_stats(data_pls, dr = %s), error = function(e) { mc_errors <<- c(mc_errors, conditionMessage(e)); NULL }))",
        ei,
        if (isTRUE(e$dr)) "TRUE" else "FALSE"
      ))
    }
    if (e$method == "pls") {
      # Bootstrap draws (pls_boot) for every interval; BCa adds the jackknife (pls_jack) in pls_stats.
      own_boot <- if (req$bootSamples > 0) sprintf(", boot = %d, seed = boot_seed", as.integer(req$bootSamples)) else ""
      # Every construct in one outer mode (unit: sum scores), else cSEM's default (=~ mode A, <~ mode B).
      modes <- c(A = "modeA", B = "modeB", unit = "unit")
      # (mode and scheme are checked by ps_validate; the lookups only ever give these fixed strings)
      mode <- if (is.null(e$mode)) "" else sprintf(", .PLS_modes = \"%s\"", modes[[e$mode]])
      schemes <- c(path = "path", factor = "factorial", centroid = "centroid")
      scheme <- schemes[[e$scheme %||% "path"]]
      # (no structural model: cSEM cannot weight by paths; factorial is what a single path between two would give)
      if (!length(spec$paths) && scheme == "path") scheme <- "factorial"
      # (GSCA: cSEM's alternating least squares; the only other approach is none, PLS)
      if (!is.null(e$approach) && !identical(e$approach, "GSCA")) stop("Invalid weighting approach in the request.")
      approach <- if (identical(e$approach, "GSCA")) ", .approach_weights = \"GSCA\"" else ""
      if (mg) {
        fit_on <- function(d) {
          sprintf(
            "csem(%s, pls_model, .disattenuate = %s, .PLS_weight_scheme_inner = \"%s\"%s%s)",
            d, if (isTRUE(e$consistent)) "TRUE" else "FALSE", scheme, approach, mode
          )
        }
        return(sprintf(
          "  res[%d] <- list(tryCatch(pls_mg_stats(%s, %s, %d, boot_seed), error = function(e) { mc_errors <<- c(mc_errors, conditionMessage(e)); NULL }))",
          ei, fit_on("data_pls"), fit_on("data_pls2"), as.integer(req$bootSamples)
        ))
      }
      sprintf(
        "  res[%d] <- list(tryCatch(pls_stats(csem(data_pls, pls_model, .disattenuate = %s, .PLS_weight_scheme_inner = \"%s\"%s%s)%s), error = function(e) { mc_errors <<- c(mc_errors, conditionMessage(e)); NULL }))",
        ei,
        if (isTRUE(e$consistent)) "TRUE" else "FALSE",
        scheme,
        approach,
        mode,
        own_boot
      )
    } else if (mg) {
      sprintf(
        "  res[%d] <- list(tryCatch(cb_mg_stats(data, data2, \"%s\"), error = function(e) { mc_errors <<- c(mc_errors, conditionMessage(e)); NULL }))",
        ei,
        e$estimator
      )
    } else {
      on_parcels <- !is.null(parcel_runs[[ei]])
      sprintf(
        "  res[%d] <- list(tryCatch(cb_stats(lavaan::sem(%s, data = %s, estimator = \"%s\", missing = cb_missing%s), mc_seed, boot_seed), error = function(e) { mc_errors <<- c(mc_errors, conditionMessage(e)); NULL }))",
        ei,
        if (on_parcels) sprintf("cb_model_%d", ei) else "cb_model",
        if (on_parcels) sprintf("parcel_data(data, parcels_%d)", ei) else "data",
        # (ULS on categories analysed as ordinal: lavaan's ULSMV, robust standard errors and a mean-and-variance
        # adjusted test, Rhemtulla et al.'s cat-LS)
        if (ordinal_est(e) && identical(e$estimator, "ULS")) "ULSMV" else e$estimator,
        # Ordinal indicators analysed as ordinal: polychoric correlations (WLSMV by default; else the categories as numbers).
        # (WLSMV on continuous data: lavaan 0.7 fits it by DWLS only when told the data are not ordinal, else stops)
        paste0(
          if (ordinal_est(e)) ", ordered = vars" else if (identical(e$estimator, "WLSMV")) ", ordered = FALSE" else "",
          if (std_lv) ", std.lv = TRUE" else ""
        )
      )
    }
  }))
  c(
    "suppressPackageStartupMessages({ library(lavaan); library(cSEM) })",
    sprintf("vars <- %s", ps_q(vars)),
    "pop_model <- '", paste0("  ", pop), "'",
    sprintf(
      "skew <- %s; kurt <- %s",
      paste(deparse(as.numeric(req$population$skew)), collapse = ""),
      paste(deparse(as.numeric(req$population$kurtosis)), collapse = "")
    ),
    sprintf("fleishman <- %s", paste(deparse(fleishman), collapse = "")),
    "pls_model <- '",
    paste0("  ", plsm),
    "'",
    "cb_model <- '",
    paste0("  ", cbm),
    "'",
    unlist(lapply(seq_along(parcel_runs), function(ei) {
      r <- parcel_runs[[ei]]
      if (is.null(r)) return(NULL)
      c(
        sprintf("cb_model_%d <- '", ei), paste0("  ", r$model), "'",
        sprintf("parcels_%d <- list(%s)", ei, paste(sprintf("%s = %s", names(r$groups), vapply(r$groups, ps_q, "")), collapse = ", "))
      )
    })),
    "# Parcels: the items replaced by the means of their groups.",
    "parcel_data <- function(data, groups) {",
    "  out <- data[, setdiff(names(data), unlist(groups)), drop = FALSE]",
    "  for (g in names(groups)) out[[g]] <- rowMeans(data[, groups[[g]], drop = FALSE])",
    "  out",
    "}",
    if (mg) c("pop_model2 <- '", paste0("  ", pop2), "'", "cb_mg_model <- '", paste0("  ", cb_mg), "'"),
    if (mg) sprintf("mg_paths <- data.frame(from = %s, to = %s, label = %s)", ps_q(mg_paths$from), ps_q(mg_paths$to), ps_q(mg_paths$label)),
    sprintf("alpha <- %s; mc_draws <- %d", format(ps_number(req$alpha, "significance level")), as.integer(req$mcDraws)),
    sprintf("cb_checks <- %s; req_boot <- %d", if (isTRUE(req$cbChecks)) "TRUE" else "FALSE", as.integer(req$bootSamples)),
    sprintf(
      "reg_from <- %s; reg_to <- %s",
      ps_q(c(cv[vapply(spec$paths, `[[`, "", "from")], vapply(terms, `[[`, "", "term"))),
      ps_q(c(cv[vapply(spec$paths, `[[`, "", "to")], unname(cv[vapply(terms, `[[`, 0L, "to")])))
    ),
    sprintf(
      "reg_terms <- list(%s)",
      paste(vapply(pair_terms, function(x) sprintf("%s = %s", x$term, ps_q(c(cv[[x$a]], cv[[x$b]]))), ""), collapse = ", ")
    ),
    if (!is.null(lat)) lat_code,
    "# Parameters to evaluate: standardised paths, indirect effects and correlations of exogenous constructs.",
    "params <- data.frame(kind = ",
    ps_q(vapply(req$params, `[[`, "", "kind")),
    ", from = ",
    ps_q(vapply(req$params, `[[`, "", "from")),
    ", to = ",
    ps_q(vapply(req$params, `[[`, "", "to")),
    ", index = ",
    ps_q(vapply(req$params, function(p) p$index %||% "", "")),
    ", rule = ",
    ps_q(vapply(req$params, function(p) one_rule(p$rule %||% ""), "")),
    ", cutoff = ",
    paste(deparse(vapply(req$params, function(p) if (is.null(p$cutoff)) NA_real_ else ps_number(p$cutoff, "cutoff"), 0)), collapse = ""),
    ", poor_below = ",
    paste(deparse(vapply(req$params, function(p) isTRUE(p$poorBelow), TRUE)), collapse = ""),
    ")",
    "# Regression on unit-weighted composites (sum of standardised indicators); DR: correlations of common factors",
    "# disattenuated by omega of the composite from a one-factor MINRES solution; OLS t tests on n - k - 1 df.",
    paste0("blocks <- list(", paste(vapply(seq_along(spec$constructs), function(j) sprintf("%s = %s", cv[[j]], ps_q(ind(j))), ""), collapse = ", "), ")"),
    sprintf("factor_block <- %s", paste(deparse(vapply(spec$constructs, function(c) !identical(c$type, "composite"), TRUE)), collapse = "")),
    "minres1 <- function(R) {",
    "  if (nrow(R) == 1) return(1)",
    "  h <- tryCatch(1 - 1 / diag(solve(R)), error = function(e) rep(0.5, nrow(R)))",
    "  for (iter in 1:1000) {",
    "    Rr <- R; diag(Rr) <- h; e <- eigen(Rr, symmetric = TRUE)",
    "    l <- e$vectors[, 1] * sqrt(max(e$values[1], 0)); if (sum(l) < 0) l <- -l",
    "    change <- max(abs(l^2 - h)); h <- l^2",
    "    if (change < 1e-10) break",
    "  }",
    "  l",
    "}",
    "omega_unit <- function(l) sum(l)^2 / (sum(l)^2 + sum(1 - l^2))",
    "# Reliability of a composite with weights w: its squared correlation with the construct in the population.",
    "rel_truth <- list()",
    rel_lines,
    "true_rel <- function(f, w) { m <- rel_truth[[f]]; sum(w * m$a)^2 / drop(t(w) %*% m$S %*% w) }",
    "# PLS measurement checks (as mcValidity.ts): rho_c, AVE, Fornell-Larcker margin, HTMT, GoF; and failing the cutoff.",
    "htmt_of <- function(R, a, b) {",
    "  mono <- function(x) { r <- abs(R[x, x]); mean(r[upper.tri(r)]) }",
    "  mean(abs(R[a, b])) / sqrt(mono(a) * mono(b))",
    "}",
    "# HTMT inference (Henseler et al. 2015): the upper bound of boot's 90% normal interval, cases resampled.",
    "htmt_upper <- function(D, a, b, B, seed) {",
    "  set.seed(seed)",
    "  t0 <- htmt_of(stats::cor(D), a, b)",
    "  d <- replicate(B, { i <- sample.int(nrow(D), nrow(D), TRUE); suppressWarnings(htmt_of(stats::cor(D[i, c(a, b)]), a, b)) })",
    "  d <- d[is.finite(d)]",
    "  if (length(d) < 2) return(NA_real_)",
    "  2 * t0 - mean(d) + stats::qnorm(0.95) * stats::sd(d)",
    "}",
    "validity_value <- function(fit, R, k, B = 0, seed = NULL) {",
    "  L <- fit$Estimates$Loading_estimates; C <- fit$Estimates$Construct_VCV",
    "  checked <- names(blocks)[factor_block & lengths(blocks) >= 2]",
    "  lam <- function(f) L[f, blocks[[f]]]",
    "  ave <- function(f) mean(lam(f)^2)",
    "  f <- params$from[k]; t <- params$to[k]",
    "  switch(params$rule[k],",
    "    cr = { l <- lam(f); sum(l)^2 / (sum(l)^2 + sum(1 - l^2)) },",
    "    ave = ave(f),",
    "    fl = sqrt(ave(f)) - max(abs(C[f, colnames(C) != f])),",
    "    htmt = , htmt90 = htmt_of(R, blocks[[f]], blocks[[t]]),",
    "    htmtci = htmt_upper(fit$Information$Data, blocks[[f]], blocks[[t]], B, seed + 5L),",
    "    xl = {",
    "      X <- stats::cor(fit$Information$Data, fit$Estimates$Construct_scores)",
    "      min(vapply(blocks[[f]], function(i) abs(X[i, f]) - max(abs(X[i, colnames(X) != f])), 0))",
    "    },",
    "    gof = sqrt(mean(vapply(checked, ave, 0)) * mean(fit$Estimates$R2))",
    "  )",
    "}",
    "fails_cutoff <- function(v, k) if (!is.finite(v)) NA else as.numeric(if (params$poor_below[k]) v < params$cutoff[k] else v > params$cutoff[k])",
    "reg_stats <- function(data, dr) {",
    "  z <- scale(data)",
    "  comp <- sapply(blocks, function(b) rowSums(z[, b, drop = FALSE]))",
    "  C <- stats::cor(comp)",
    "  rel <- vapply(seq_along(blocks), function(j) {",
    "    if (!dr || !factor_block[j] || length(blocks[[j]]) < 2) return(1)",
    "    omega_unit(minres1(stats::cor(z[, blocks[[j]], drop = FALSE])))",
    "  }, 0)",
    "  ok <- all(rel > 0 & rel <= 1 + 1e-10)",
    "  C <- C / sqrt(outer(rel, rel)); diag(C) <- 1",
    "  # Interaction terms: the product of the two standardised sum scores (Chin et al. 2003, Table 9).",
    "  if (length(reg_terms)) {",
    "    zc <- scale(comp)",
    "    comp <- cbind(comp, sapply(reg_terms, function(ab) zc[, ab[1]] * zc[, ab[2]]))",
    "    C <- stats::cor(comp)",
    "  }",
    "  if (any(abs(C) > 1 + 1e-10)) ok <- FALSE",
    "  lv <- c(names(blocks), names(reg_terms)); B <- matrix(0, length(lv), length(lv), dimnames = list(lv, lv)); SE <- B * NA; df <- setNames(rep(NA, length(lv)), lv)",
    "  for (t in lv) {",
    "    P <- reg_from[reg_to == t]",
    "    if (!length(P)) next",
    "    beta <- solve(C[P, P, drop = FALSE], C[P, t]); r2 <- sum(beta * C[P, t])",
    "    df[t] <- nrow(data) - length(P) - 1",
    "    B[P, t] <- beta; SE[P, t] <- sqrt(max(0, 1 - r2) / df[t] * diag(solve(C[P, P, drop = FALSE])))",
    "  }",
    "  E <- effects(B)",
    "  out <- lapply(seq_len(nrow(params)), function(k) {",
    "    f <- params$from[k]; t <- params$to[k]",
    "    if (params$kind[k] %in% c('fit', 'loading')) return(c(NA, NA, NA, NA))",
    "    if (params$kind[k] == 'validity') return(c(NA, NA, NA, NA))",
    "    if (params$kind[k] == 'reliability') return(c(true_rel(f, rep(1, length(blocks[[f]]))), NA, NA, NA))",
    "    if (params$kind[k] == 'covariance') return(c(C[f, t], NA, NA, NA))",
    "    if (params$kind[k] == 'indirect') return(c(E$indirect[f, t], NA, NA, NA))",
    "    crit <- stats::qt(1 - alpha / 2, df[t]); b <- B[f, t]; s <- SE[f, t]",
    "    c(b, b - crit * s, b + crit * s, as.numeric(2 * stats::pt(-abs(b / s), df[t]) < alpha))",
    "  })",
    "  list(values = do.call(rbind, out), proper = as.numeric(ok))",
    "}",
    "# The path estimates; a model without paths (cSEM gives none): all zero.",
    "path_matrix <- function(fit) {",
    "  P <- fit$Estimates$Path_estimates",
    "  if (is.matrix(P)) return(P)",
    "  cn <- rownames(fit$Estimates$Construct_VCV)",
    "  matrix(0, length(cn), length(cn), dimnames = list(cn, cn))",
    "}",
    "effects <- function(B) { Tm <- solve(diag(nrow(B)) - B) - diag(nrow(B)); dimnames(Tm) <- dimnames(B); list(direct = B, indirect = Tm - B) }",
    "# An interval limit at level p from the draws, as boot's norm.inter (Davison & Hinkley 1997, eq. 5.8):",
    "# the (B + 1)p-th order statistic, interpolated on the normal scale; below the first rank or past the last,",
    "# the extreme draw (boot.ci's limits; as boot.R).",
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
    "# PLS: path and indirect estimates; with bootstrap draws, percentile CIs and a t test.",
    "# Bootstrap tests of H0: theta = 0 from the draws (after cSEM's sign-change correction): t on n - 1 df,",
    "# normal (bias-corrected), basic, percentile and BCa (bca_interval) intervals, limits as boot.ci;",
    "# an interval rejects when it excludes 0.",
    "tests_names <- c('t', 'normal', 'basic', 'percentile', 'bca')",
    "boot_tests <- function(x, v, n_cases, bca) {",
    "  se <- stats::sd(x); q <- boot_quantile(x, c(alpha / 2, 1 - alpha / 2))",
    "  z <- stats::qnorm(1 - alpha / 2); b <- mean(x) - v",
    "  ci <- list(normal = c(v - b - z * se, v - b + z * se), basic = c(2 * v - q[2], 2 * v - q[1]), percentile = q, bca = if (is.null(bca)) c(NA, NA) else bca)",
    "  ex0 <- function(i) if (length(i) == 2 && all(is.finite(i))) as.numeric(i[1] > 0 || i[2] < 0) else NA",
    "  t <- if (se > 0) as.numeric(2 * stats::pt(-abs(v / se), n_cases - 1) < alpha) else NA",
    "  list(ci = ci, reject = c(t = t, normal = ex0(ci$normal), basic = ex0(ci$basic), percentile = ex0(ci$percentile), bca = ex0(ci$bca)))",
    "}",
    "# The bootstrap of a PLS fit as cSEM's resampling does it: cSEM's estimation (cSEM:::foreman, which csem()",
    "# runs for each draw) on each resample with the fit's own arguments; inadmissible draws dropped (cSEM's",
    "# default; kept with keep_inadmissible, as matrixpls); with the construct sign change, a draw whose construct's loadings flip is estimated again with",
    "# that construct's weights reversed (cSEM's construct_reestimate). Without cSEM's summaries of every draw it",
    "# takes about two thirds of the time. The draws: each one's direct and indirect effects.",
    "pls_boot <- function(fit, R, seed) {",
    "  args <- fit$Information$Arguments",
    "  args <- args[intersect(names(args), names(formals(cSEM:::foreman)))]",
    "  X <- args$.data",
    "  n <- nrow(X)",
    "  est0 <- fit$Estimates",
    "  estimate <- function(a) tryCatch(do.call(cSEM:::foreman, a), error = function(e) NULL)",
    "  set.seed(seed)",
    "  draws <- lapply(seq_len(R), function(b) {",
    "    a <- args",
    "    a$.data <- X[sample.int(n, n, replace = TRUE), , drop = FALSE]",
    "    est <- estimate(a)",
    "    if (is.null(est)) return(NULL)",
    "    if (!keep_inadmissible && sum(unlist(cSEM::verify(est))) != 0) return(NULL)",
    "    W <- est$Estimates$Weight_estimates",
    "    if (sign_change == 'construct_reestimate' && any(sign(est0$Weight_estimates) != sign(W))) {",
    "      L0 <- est0$Loading_estimates",
    "      L <- est$Estimates$Loading_estimates",
    "      flip <- abs(rowSums(L0 - L)) > abs(rowSums(L0 + L))",
    "      W[flip, ] <- -W[flip, ]",
    "      a$.PLS_modes <- setNames(lapply(seq_len(nrow(W)), function(i) W[i, W[i, ] != 0]), rownames(W))",
    "      est <- estimate(a)",
    "      if (is.null(est)) return(NULL)",
    "    }",
    "    effects(t(path_matrix(est)))",
    "  })",
    "  Filter(Negate(is.null), draws)",
    "}",
    "# The jackknife of a PLS fit for BCa: each case left out once, every finite estimate kept (as boot's BCa with",
    "# jackknife influence values, Aguirre-Urreta & Ronkko 2018, and the built-in engine), not only admissible ones:",
    "# a borderline sample leaves almost every case-deleted fit inadmissible, and the acceleration needs them all.",
    "pls_jack <- function(fit) {",
    "  args <- fit$Information$Arguments",
    "  args <- args[intersect(names(args), names(formals(cSEM:::foreman)))]",
    "  X <- args$.data",
    "  jack <- lapply(seq_len(nrow(X)), function(i) {",
    "    a <- args",
    "    a$.data <- X[-i, , drop = FALSE]",
    "    est <- tryCatch(do.call(cSEM:::foreman, a), error = function(e) NULL)",
    "    if (is.null(est)) NULL else effects(t(path_matrix(est)))",
    "  })",
    "  Filter(Negate(is.null), jack)",
    "}",
    "# BCa: percentile levels shifted by the bias z0 (share of draws below the estimate) and the acceleration a",
    "# (skewness of the jackknife estimates), as bootstrap.ts summarise.",
    "bca_interval <- function(x, v, jx) {",
    "  jx <- jx[is.finite(jx)]",
    "  if (length(jx) < 2) return(c(NA, NA))",
    "  B <- length(x)",
    "  z0 <- stats::qnorm(min(B / (B + 1), max(1 / (B + 1), mean(x < v))))",
    "  d <- mean(jx) - jx",
    "  acc <- if (sum(d^2) > 0) sum(d^3) / (6 * sum(d^2)^1.5) else 0",
    "  adj <- function(z) stats::pnorm(z0 + (z0 + z) / (1 - acc * (z0 + z)))",
    "  boot_quantile(x, c(adj(stats::qnorm(alpha / 2)), adj(stats::qnorm(1 - alpha / 2))))",
    "}",
    "# PLS: path and indirect estimates; with bootstrap draws (pls_boot, or cSEM's own for BCa), the tests and the",
    "# chosen interval.",
    "pls_stats <- function(fit, boot = 0, seed = NULL, htmt_boot = boot) {",
    "  if (!isTRUE(fit$Information$Weight_info$Convergence_status)) stop('not converged')",
    "  P <- t(path_matrix(fit)); E <- effects(P)",
    "  # (no path or indirect effect to test, as in a model without paths: no bootstrap of the estimates)",
    "  draws <- if (boot > 0 && any(params$kind %in% c('path', 'indirect'))) pls_boot(fit, boot, seed) else NULL",
    "  jack <- if (!is.null(draws) && interval == 'bca') pls_jack(fit) else NULL",
    "  n_cases <- nrow(fit$Information$Data)",
    "  R_ind <- if (any(params$kind == 'validity')) stats::cor(fit$Information$Data) else NULL",
    "  rows <- lapply(seq_len(nrow(params)), function(k) {",
    "    none <- list(values = c(NA, NA, NA, NA), tests = rep(NA_real_, 5))",
    "    if (params$kind[k] %in% c('fit', 'loading')) return(none)",
    "    if (params$kind[k] == 'validity') {",
    "      v <- validity_value(fit, R_ind, k, htmt_boot, seed)",
    "      return(list(values = c(v, NA, NA, fails_cutoff(v, k)), tests = none$tests))",
    "    }",
    "    if (params$kind[k] == 'reliability') {",
    "      w <- fit$Estimates$Weight_estimates[params$from[k], blocks[[params$from[k]]]]",
    "      return(list(values = c(true_rel(params$from[k], w), NA, NA, NA), tests = none$tests))",
    "    }",
    "    # (a covariance: the correlation of the two exogenous constructs, disattenuated with PLSc; no resampled draws)",
    "    if (params$kind[k] == 'covariance') return(list(values = c(fit$Estimates$Construct_VCV[params$from[k], params$to[k]], NA, NA, NA), tests = none$tests))",
    "    path <- params$kind[k] == 'path'",
    "    v <- if (path) E$direct[params$from[k], params$to[k]] else E$indirect[params$from[k], params$to[k]]",
    "    if (is.null(draws)) return(list(values = c(v, NA, NA, NA), tests = none$tests))",
    "    effect <- if (path) 'direct' else 'indirect'",
    "    x <- vapply(draws, function(D) D[[effect]][params$from[k], params$to[k]], 0)",
    "    if (individual) x <- abs(x) * sign(v)",
    "    x <- x[is.finite(x)]",
    "    if (length(x) < 2) return(list(values = c(v, NA, NA, NA), tests = none$tests))",
    "    b <- if (is.null(jack)) NULL else bca_interval(x, v, vapply(jack, function(D) D[[effect]][params$from[k], params$to[k]], 0))",
    "    res <- boot_tests(x, v, n_cases, b)",
    "    # (se: the bootstrap SE, set against the Monte Carlo SD of the estimates in the summary)",
    "    list(values = c(v, res$ci[[interval]], res$reject[[interval]]), tests = unname(res$reject), se = stats::sd(x))",
    "  })",
    "  # PLSc: admissible as cSEM's verify() defines it (loadings, reliabilities, construct correlations); composites always are.",
    "  ok <- !isTRUE(fit$Information$Arguments$.disattenuate) || sum(cSEM::verify(fit)) == 0",
    "  se <- vapply(rows, function(x) if (is.null(x$se)) NA_real_ else x$se, 0)",
    "  # (kept: the admissible bootstrap draws, flagged in the summary when few)",
    "  kept <- if (is.null(draws)) NA_real_ else length(draws)",
    "  list(values = do.call(rbind, lapply(rows, `[[`, 'values')), tests = do.call(rbind, lapply(rows, `[[`, 'tests')), proper = as.numeric(ok), se = se, kept = kept)",
    "}",
    "# Two groups, PLS: each group estimated on its own, the difference tested by the pooled-SE t test on the",
    "# bootstrap SEs of the two groups (Chin 2000; Keil et al. 2000), n1 + n2 - 2 df; the interval is its t interval.",
    "pls_mg_stats <- function(fit1, fit2, boot, seed) {",
    "  for (fit in list(fit1, fit2)) if (!isTRUE(fit$Information$Weight_info$Convergence_status)) stop('not converged')",
    "  P <- list(t(path_matrix(fit1)), t(path_matrix(fit2)))",
    "  draws <- list(pls_boot(fit1, boot, seed), pls_boot(fit2, boot, seed + 1L))",
    "  n <- c(nrow(fit1$Information$Data), nrow(fit2$Information$Data)); df <- sum(n) - 2",
    "  crit <- stats::qt(1 - alpha / 2, df)",
    "  rows <- lapply(seq_len(nrow(params)), function(k) {",
    "    f <- params$from[k]; t <- params$to[k]",
    "    # (individual sign change as in pls_stats: each draw takes the sign of its group's estimate)",
    "    se <- vapply(1:2, function(g) {",
    "      x <- vapply(draws[[g]], function(D) D$direct[f, t], 0)",
    "      if (individual) x <- abs(x) * sign(P[[g]][f, t])",
    "      stats::sd(x[is.finite(x)])",
    "    }, 0)",
    "    d <- P[[2]][f, t] - P[[1]][f, t]",
    "    s <- sqrt(sum((n - 1)^2 / df * se^2)) * sqrt(sum(1 / n))",
    "    if (!is.finite(s) || s <= 0) return(c(d, NA, NA, NA, NA))",
    "    c(d, d - crit * s, d + crit * s, as.numeric(abs(d / s) > crit), s)",
    "  })",
    "  ok <- all(vapply(list(fit1, fit2), function(fit) !isTRUE(fit$Information$Arguments$.disattenuate) || sum(cSEM::verify(fit)) == 0, TRUE))",
    "  # (se: the pooled SE of the difference)",
    "  values <- do.call(rbind, rows)",
    "  # (kept: the admissible draws of the group with fewer)",
    "  list(values = values[, 1:4, drop = FALSE], proper = as.numeric(ok), se = values[, 5], kept = min(lengths(draws)))",
    "}",
    "# Two groups, CB-SEM: a lavaan multigroup model with equal loadings; the estimate is the difference of the",
    "# groups' standardised paths, the interval the Wald interval of the unstandardised difference (marker metric),",
    "# the test the 1-df chi2 difference against the model with that path held equal.",
    "cb_mg_stats <- function(d1, d2, est) {",
    "  D <- rbind(d1, d2); D$.g <- rep(c('g1', 'g2'), c(nrow(d1), nrow(d2)))",
    "  fit_mg <- function(extra = NULL) sem(paste(c(cb_mg_model, extra), collapse = '\\n'), data = D, group = '.g', group.equal = 'loadings', estimator = est)",
    "  free <- fit_mg()",
    "  if (!lavInspect(free, 'converged')) stop('not converged')",
    "  std <- standardizedSolution(free)",
    "  pe <- parameterEstimates(free, level = 1 - alpha)",
    "  rows <- lapply(seq_len(nrow(params)), function(k) {",
    "    lab <- mg_paths$label[mg_paths$from == params$from[k] & mg_paths$to == params$to[k]]",
    "    b <- vapply(1:2, function(g) std$est.std[std$label == paste0(lab, '_', g)][1], 0)",
    "    ci <- unlist(pe[pe$label == paste0('d_', lab), c('ci.lower', 'ci.upper')])",
    "    held <- tryCatch(fit_mg(sprintf('%s_1 == %s_2', lab, lab)), error = function(e) NULL)",
    "    # (a constrained fit that did not converge gives no test)",
    "    if (!is.null(held) && !isTRUE(lavInspect(held, 'converged'))) held <- NULL",
    "    p <- if (is.null(held)) NA else suppressWarnings(lavTestLRT(free, held))[['Pr(>Chisq)']][2]",
    "    c(b[2] - b[1], ci, as.numeric(p < alpha))",
    "  })",
    "  list(values = do.call(rbind, rows), proper = as.numeric(isTRUE(suppressWarnings(lavInspect(free, 'post.check')))))",
    "}",
    "# CB-SEM: standardised estimates; Wald CIs (marker metric) for paths, Monte Carlo CIs for indirect effects.",
    "# CB-SEM measurement checks (as mcValidity.ts cbValidity): from the standardised loadings and factor",
    "# correlations, HTMT from the complete cases; per pair of exogenous factors the upper bound of the factor",
    "# correlation's 1 - alpha interval (standardizedSolution, delta method) and chi2(1), the chi2 difference against the",
    "# model with the correlation fixed at 1 (std.lv; Ronkko & Cho 2022).",
    "cb_validity_value <- function(fit, k, D, R, boot_seed) {",
    "  ss <- standardizedSolution(fit, level = 1 - alpha)",
    "  f <- params$from[k]; t <- params$to[k]",
    "  lam <- function(g) vapply(blocks[[g]], function(i) ss$est.std[ss$op == '=~' & ss$lhs == g & ss$rhs == i], 0)",
    "  C <- lavInspect(fit, 'cor.lv')",
    "  endo <- unique(ss$lhs[ss$op == '~'])",
    "  pair <- function() ss[ss$op == '~~' & ((ss$lhs == f & ss$rhs == t) | (ss$lhs == t & ss$rhs == f)), ]",
    "  switch(params$rule[k],",
    "    cr = { l <- lam(f); sum(l)^2 / (sum(l)^2 + sum(1 - l^2)) },",
    "    ave = mean(lam(f)^2),",
    "    fl = sqrt(mean(lam(f)^2)) - max(abs(C[f, colnames(C) != f])),",
    "    htmt = , htmt90 = htmt_of(R, blocks[[f]], blocks[[t]]),",
    "    htmtci = htmt_upper(D, blocks[[f]], blocks[[t]], req_boot, boot_seed + 5L),",
    "    cicfa = , cicfa90 = , cicfa85 = if (f %in% endo || t %in% endo) NA_real_ else pair()$ci.upper[1],",
    "    chi1 = {",
    "      if (f %in% endo || t %in% endo) return(NA_real_)",
    "      # (the model refitted with std.lv on the analysed data, the correlation fixed at 1; not for ordinal indicators)",
    "      if (length(lavNames(fit, 'ov.ord'))) return(NA_real_)",
    "      o <- lavInspect(fit, 'options')",
    "      # (the marker loadings, 1*, freed: std.lv fixes the factor variances instead)",
    "      std_model <- gsub('=~ 1*', '=~ NA*', cb_model, fixed = TRUE)",
    "      con <- sem(paste(std_model, sprintf('%s ~~ 1*%s', f, t), sep = '\\n'), data = as.data.frame(lavInspect(fit, 'data')),",
    "        estimator = o$estimator, se = o$se, test = o$test, missing = o$missing, std.lv = TRUE)",
    "      if (!lavInspect(con, 'converged')) return(NA_real_)",
    "      lavTestLRT(con, fit)[['Chisq diff']][2]",
    "    },",
    "    NA_real_",
    "  )",
    "}",
    "cb_stats <- function(fit, mc_seed, boot_seed = NULL) {",
    "  if (!lavInspect(fit, 'converged')) stop('not converged')",
    "  ss <- standardizedSolution(fit, se = FALSE); pe <- parameterEstimates(fit, level = 1 - alpha)",
    "  lv <- lavNames(fit, 'lv')",
    "  # std.lv leaves each factor's sign open: a factor whose loadings sum below 0 is reflected (its loadings, correlations",
    "  # and paths change sign), so that a reflected solution does not count as a negative estimate.",
    "  if (std_lv) for (f in lv) if (sum(ss$est.std[ss$op == '=~' & ss$lhs == f]) < 0) {",
    "    flip <- (ss$op == '=~' & ss$lhs == f) | (ss$op %in% c('~~', '~') & xor(ss$lhs == f, ss$rhs == f) & ss$lhs %in% lv & ss$rhs %in% lv)",
    "    ss$est.std[flip] <- -ss$est.std[flip]",
    "    flip <- (pe$op == '=~' & pe$lhs == f) | (pe$op %in% c('~~', '~') & xor(pe$lhs == f, pe$rhs == f) & pe$lhs %in% lv & pe$rhs %in% lv)",
    "    pe[flip, c('est', 'ci.lower', 'ci.upper')] <- -pe[flip, c('est', 'ci.upper', 'ci.lower')]",
    "  }",
    "  reg <- pe[pe$op == '~', ]",
    "  Bs <- matrix(0, length(lv), length(lv), dimnames = list(lv, lv)); Bu <- Bs",
    "  for (i in seq_len(nrow(reg))) { Bu[reg$rhs[i], reg$lhs[i]] <- reg$est[i]; Bs[reg$rhs[i], reg$lhs[i]] <- ss$est.std[ss$op == '~' & ss$lhs == reg$lhs[i] & ss$rhs == reg$rhs[i]] }",
    "  E <- effects(Bs)",
    "  mc <- NULL",
    "  if (mc_draws > 0 && any(params$kind == 'indirect')) {",
    "    free <- lavInspect(fit, 'free')$beta; V <- lavInspect(fit, 'vcov'); co <- coef(fit)",
    "    idx <- which(free != 0, arr.ind = TRUE)  # beta[to, from]",
    "    set.seed(mc_seed); D <- MASS::mvrnorm(mc_draws, co[free[idx]], V[free[idx], free[idx], drop = FALSE])",
    "    mc <- lapply(seq_len(mc_draws), function(d) { B <- matrix(0, length(lv), length(lv), dimnames = list(lv, lv)); B[cbind(idx[, 2], idx[, 1])] <- D[d, ]; effects(B)$indirect })",
    "  }",
    "  fm <- fitMeasures(fit); scaled <- 'chisq.scaled' %in% names(fm)",
    "  D_cb <- if (cb_checks && any(params$kind == 'validity')) stats::na.omit(as.data.frame(lavInspect(fit, 'data'))) else NULL",
    "  R_cb <- if (is.null(D_cb)) NULL else stats::cor(D_cb)",
    "  out <- lapply(seq_len(nrow(params)), function(k) {",
    "    if (params$index[k] != '') {",
    "      # A fit index against its cutoff (Hu & Bentler 1999); the robust index where the estimator has one.",
    "      id <- params$index[k]; robust <- paste0(id, '.robust')",
    "      v <- if (robust %in% names(fm) && is.finite(fm[[robust]])) fm[[robust]] else fm[[id]]",
    "      poor <- if (params$poor_below[k]) v < params$cutoff[k] else v > params$cutoff[k]",
    "      return(c(v, NA, NA, if (is.finite(v)) as.numeric(poor) else NA))",
    "    }",
    "    if (params$kind[k] == 'reliability') return(c(NA, NA, NA, NA))  # (PLS composites)",
    "    # A standardised loading: the estimate alone",
    "    if (params$kind[k] == 'loading') return(c(ss$est.std[ss$op == '=~' & ss$lhs == params$from[k] & ss$rhs == params$to[k]][1], NA, NA, NA))",
    "    if (params$kind[k] == 'validity') {",
    "      if (!cb_checks) return(c(NA, NA, NA, NA))",
    "      v <- tryCatch(cb_validity_value(fit, k, D_cb, R_cb, boot_seed), error = function(e) NA_real_)",
    "      return(c(v, NA, NA, fails_cutoff(v, k)))",
    "    }",
    "    if (params$kind[k] == 'fit') {",
    "      pv <- if (scaled) fm[['pvalue.scaled']] else fm[['pvalue']]",
    "      return(c(if (scaled) fm[['chisq.scaled']] else fm[['chisq']], NA, NA, if (is.finite(pv)) as.numeric(pv < alpha) else NA))",
    "    }",
    "    f <- params$from[k]; t <- params$to[k]",
    "    if (params$kind[k] == 'covariance') {",
    "      # The factors' correlation (standardised); its Wald CI and test in the marker metric.",
    "      r <- pe[pe$op == '~~' & ((pe$lhs == f & pe$rhs == t) | (pe$lhs == t & pe$rhs == f)), ]",
    "      s <- ss[ss$op == '~~' & ((ss$lhs == f & ss$rhs == t) | (ss$lhs == t & ss$rhs == f)), ]",
    "      return(c(s$est.std[1], r$ci.lower[1], r$ci.upper[1], as.numeric(r$pvalue[1] < alpha)))",
    "    }",
    "    if (params$kind[k] == 'path') {",
    "      r <- reg[reg$lhs == t & reg$rhs == f, ]",
    "      return(c(E$direct[f, t], r$ci.lower, r$ci.upper, as.numeric(r$pvalue < alpha)))",
    "    }",
    "    if (is.null(mc)) return(c(E$indirect[f, t], NA, NA, NA))",
    "    x <- vapply(mc, function(m) m[f, t], 0); q <- stats::quantile(x, c(alpha / 2, 1 - alpha / 2))",
    "    c(E$indirect[f, t], q[[1]], q[[2]], as.numeric(q[[1]] > 0 || q[[2]] < 0))",
    "  })",
    "  list(values = do.call(rbind, out), proper = as.numeric(isTRUE(suppressWarnings(lavInspect(fit, 'post.check')))))",
    "}",
    "if (all(c(skew, kurt) == 0) || !is.null(fleishman)) skew <- kurt <- NULL  # multivariate normal",
    "# Goodhue et al. (2012): Fleishman's polynomial applied to each normal indicator, correlations not corrected.",
    "to_fleishman <- function(data) {",
    "  for (j in seq_along(data)) {",
    "    f <- fleishman[j, ]; x <- data[[j]]",
    "    data[[j]] <- f[1] + f[2] * x + f[3] * x^2 + f[4] * x^3",
    "  }",
    "  data",
    "}",
    sprintf(
      "miss_rate <- %s; miss_mar <- %s; pls_missing <- %s; cb_missing <- %s",
      format(miss$rate), if (miss$mar) "TRUE" else "FALSE", ps_q(miss$pls), ps_q(miss$cb)
    ),
    sprintf("miss_blocks <- %s", if (is.null(miss$blocks)) "NULL" else paste(deparse(as.integer(miss$blocks)), collapse = "")),
    sprintf("miss_design <- %s; miss_skip <- %s", ps_q(miss$design), if (is.null(miss$skip)) "NULL" else miss$skip),
    sprintf("cuts <- %s", paste(deparse(unname(cuts)), collapse = "")),
    sprintf("cut_list <- %s", paste(deparse(cut_list), collapse = "")),
    sprintf("alternate <- %s; std_lv <- %s", if (alternate) "TRUE" else "FALSE", if (std_lv) "TRUE" else "FALSE"),
    sprintf("interval <- %s", ps_q(interval)),
    sprintf("individual <- %s", if (individual) "TRUE" else "FALSE"),
    sprintf("keep_inadmissible <- %s", if (keep_inadmissible) "TRUE" else "FALSE"),
    sprintf("sign_change <- %s", ps_q(sign_change)),
    "# Missing values: MCAR, or MAR on the first indicator (kept complete): chance 2 * rate * rank / n;",
    "# or the three-form design: each case gets one of three forms at random, form f leaves out block f;",
    "# or the wave-missing design: each case misses a set of miss_skip later waves, drawn at random.",
    "add_missing <- function(data, seed) {",
    "  set.seed(seed)",
    "  n <- nrow(data)",
    "  if (miss_design == 'wave-missing') {",
    "    if (length(miss_blocks) != ncol(data)) stop('The wave-missing design needs a wave for every indicator.')",
    "    # (each case's set: the miss_skip later waves with the smallest of uniform draws, a set drawn at random)",
    "    later <- max(miss_blocks)",
    "    missed <- t(apply(matrix(stats::runif(n * later), n, later), 1, rank)) <= miss_skip",
    "    for (j in seq_along(data)) if (miss_blocks[j] > 0) data[[j]][missed[, miss_blocks[j]]] <- NA",
    "    return(data)",
    "  }",
    "  if (!is.null(miss_blocks)) {",
    "    if (length(miss_blocks) != ncol(data)) stop('The three-form design needs a block for every indicator.')",
    "    form <- sample.int(3, n, replace = TRUE)",
    "    for (j in seq_along(data)) if (miss_blocks[j] > 0) data[[j]][form == miss_blocks[j]] <- NA",
    "    return(data)",
    "  }",
    "  chance <- if (miss_mar) pmin(1, 2 * miss_rate * (rank(data[[1]], ties.method = 'first') - 0.5) / n) else rep(miss_rate, n)",
    "  for (j in seq_along(data)) if (!(miss_mar && j == 1)) data[[j]][stats::runif(n) < chance] <- NA",
    "  data",
    "}",
    "one_replication <- function(n, seed, boot_seed, mc_seed, miss_seed) {",
    "  set.seed(seed)",
    if (is.null(lat)) {
      "  data <- simulateData(pop_model, sample.nobs = n, skewness = skew, kurtosis = kurt)[, vars]"
    } else {
      "  data <- generate_latent(n)"
    },
    if (mg) "  data2 <- simulateData(pop_model2, sample.nobs = n, skewness = skew, kurtosis = kurt)[, vars]",
    "  if (!is.null(fleishman)) data <- to_fleishman(data)",
    if (mg) "  if (!is.null(fleishman)) data2 <- to_fleishman(data2)",
    "  # categories 1..k (alternating: the odd-numbered indicators at the mirrored thresholds)",
    "  if (length(cut_list)) {",
    "    if (length(cut_list) != ncol(data)) stop('Thresholds of their own are needed for every indicator.')",
    "    # (an indicator without thresholds is left continuous)",
    "    data[] <- lapply(seq_along(data), function(j) if (length(cut_list[[j]])) findInterval(data[[j]], cut_list[[j]]) + 1 else data[[j]])",
    "  } else if (length(cuts)) data[] <- lapply(seq_along(data), function(j) findInterval(data[[j]], if (alternate && j %% 2 == 1) -rev(cuts) else cuts) + 1)",
    "  if (miss_rate > 0) data <- add_missing(data, miss_seed)",
    "  # PLS (cSEM) needs complete data: mean replacement or casewise deletion.",
    "  data_pls <- if (pls_missing == 'mean') as.data.frame(lapply(data, function(x) { x[is.na(x)] <- mean(x, na.rm = TRUE); x })) else stats::na.omit(data)",
    if (!is.null(lat)) "  data_pls <- add_products(data_pls)",
    if (mg) "  data_pls2 <- data2",
    "  res <- list()",
    est_lines,
    "  res",
    "}"
  )
}

ps_mc <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  body <- ps_mc_body(req)
  seeds <- req$seeds # list of {n, rep, data, boot, mc, miss}
  fields <- c("n", "rep", "data", "boot", "mc", "miss")
  ok_seed <- function(s) all(vapply(fields, function(f) is.numeric(s[[f]]) && length(s[[f]]) == 1 && is.finite(s[[f]]), TRUE))
  if (!length(seeds) || !all(vapply(seeds, ok_seed, TRUE))) stop("Invalid replication seeds in the request.")
  run <- c(
    "mc_errors <- character(0)",
    "results <- lapply(seq_len(nrow(seeds)), function(i) one_replication(seeds$n[i], seeds$data[i], seeds$boot[i], seeds$mc[i], seeds$miss[i]))",
    "# Estimations that failed count as not converged; how many, and why, is reported.",
    "if (length(mc_errors)) warning(sprintf(\"%d estimations failed or did not converge (counted as not converged); most common: %s\", length(mc_errors), names(sort(table(mc_errors), decreasing = TRUE))[1]))"
  )
  sd <- data.frame(
    n = vapply(seeds, `[[`, 0, "n"), rep = vapply(seeds, `[[`, 0, "rep"), data = vapply(seeds, `[[`, 0, "data"),
    boot = vapply(seeds, `[[`, 0, "boot"), mc = vapply(seeds, `[[`, 0, "mc"), miss = vapply(seeds, `[[`, 0, "miss")
  )
  if (export) {
    est_ids <- vapply(req$estimators, `[[`, "", "id")
    report <- c(
      sprintf("estimators <- %s", ps_q(est_ids)),
      "truth <- c(",
      paste0("  ", vapply(req$params, function(p) ps_num(p$value), ""), c(rep(",", length(req$params) - 1), "")),
      ")",
      "# Summary: mean, bias, SD, RMSE (standardised); rejection rate (power, or Type I error when the truth is 0);",
      "# mean CI width (in the CI metric: unstandardised, marker metric, for CB-SEM); share of inadmissible solutions.",
      "summary_rows <- do.call(rbind, lapply(sort(unique(seeds$n)), function(n) do.call(rbind, lapply(seq_along(estimators), function(e) do.call(rbind, lapply(seq_len(nrow(params)), function(k) {",
      "  vals <- do.call(rbind, lapply(results[seeds$n == n], function(r) if (is.null(r[[e]])) c(NA, NA, NA, NA) else r[[e]]$values[k, ]))",
      "  ok <- is.finite(vals[, 1]); x <- vals[ok, 1]",
      "  proper <- vapply(results[seeds$n == n], function(r) if (is.null(r[[e]])) NA_real_ else r[[e]]$proper, 0)",
      "  data.frame(n = n, estimator = estimators[e], parameter = paste(params$kind[k], params$from[k], params$to[k]), reps = sum(ok),",
      "    mean = mean(x), bias = if (params$kind[k] == 'fit') NA else mean(x) - truth[k], sd = stats::sd(x),",
      "    rmse = if (params$kind[k] == 'fit') NA else sqrt(mean((x - truth[k])^2)), rejection = mean(vals[ok, 4], na.rm = TRUE),",
      "    ci_width = mean(vals[ok, 3] - vals[ok, 2], na.rm = TRUE), inadmissible = mean(proper[ok] == 0))",
      "}))))))",
      "print(summary_rows, digits = 3)"
    )
    return(ps_script("Monte Carlo simulation (lavaan::simulateData; cSEM / lavaan)", c("lavaan", "cSEM"), list(seeds = sd), c(body, run), report))
  }
  env <- ps_run(c(body, run), list(seeds = sd))
  E <- length(req$estimators)
  K <- length(req$params)
  # One column of the results (est, lo, hi, sig) per estimator e and parameter k, over the replications (NA where
  # an estimator failed); I(): a chunk of one replication stays a one-element array
  pick <- function(col) {
    over_replications <- function(e, k) {
      I(vapply(env$results, function(r) if (is.null(r[[e]])) NA_real_ else r[[e]]$values[k, col], 0))
    }
    lapply(seq_len(E), function(e) lapply(seq_len(K), function(k) over_replications(e, k)))
  }
  ps_json(list(
    est = pick(1), lo = pick(2), hi = pick(3), sig = pick(4),
    # bootstrap SEs (PLS; NA for the other estimators and the parameters without draws)
    se = lapply(seq_len(E), function(e) lapply(seq_len(K), function(k) {
      I(vapply(env$results, function(r) if (is.null(r[[e]]$se)) NA_real_ else r[[e]]$se[k], 0))
    })),
    tests = lapply(seq_len(5), function(ti) {
      lapply(seq_len(E), function(e) {
        lapply(seq_len(K), function(k) {
          I(vapply(env$results, function(r) if (is.null(r[[e]]$tests)) NA_real_ else r[[e]]$tests[k, ti], 0))
        })
      })
    }),
    proper = lapply(
      seq_len(E),
      function(e) I(vapply(env$results, function(r) if (is.null(r[[e]])) NA_real_ else r[[e]]$proper, 0))
    ),
    # admissible bootstrap draws per replication (PLS with a bootstrap; NA otherwise)
    kept = lapply(seq_len(E), function(e) {
      I(vapply(env$results, function(r) if (is.null(r[[e]]$kept)) NA_real_ else r[[e]]$kept, 0))
    }),
    warnings = env$.warnings
  ))
}
