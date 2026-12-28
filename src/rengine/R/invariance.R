# Measurement invariance beyond the multigroup sequence of the Model tab: alignment
# optimisation for many groups (sirt). Each function writes the script it runs
# (exported as is); this file shapes the output.

#' Factors of the request as lavaan names: list(name, indicators) -> model names, lines and the map back.
ps_inv_factors <- function(req, extra = character(0)) {
  facs <- req$factors
  if (!length(facs)) stop("Choose a factor.")
  fn <- vapply(facs, function(f) as.character(f$name), "")
  inds <- lapply(facs, function(f) as.character(unlist(f$indicators)))
  if (any(lengths(inds) < 2)) stop("Each factor needs at least two indicators.")
  if (anyDuplicated(unlist(inds))) {
    stop("An indicator belongs to more than one of the chosen factors: alignment needs each indicator on one factor.")
  }
  fr <- ps_long_frame(req, c(unique(unlist(inds)), extra))
  fv <- ps_ident(fn)
  for (j in seq_along(fv)) while (fv[j] %in% fr$v || fv[j] %in% fv[-j]) fv[j] <- paste0(fv[j], "_lv")
  iv <- lapply(inds, function(x) unname(fr$v[x]))
  list(
    fr = fr,
    names = fn,
    fv = fv,
    inds = inds,
    iv = iv,
    lines = sprintf("  %s =~ %s", fv, vapply(iv, paste, "", collapse = " + ")),
    back = c(fr$back, setNames(fn, fv))
  )
}

#' lavaan fit measures shown with the sequences and the configural fit (scaled where the estimator has them).
ps_inv_fit <- function(fit) {
  m <- lavaan::fitMeasures(fit)
  robust <- !is.na(m["chisq.scaled"])
  pick <- function(a, b) unname(if (robust && !is.na(m[b])) m[b] else m[a])
  list(
    chisq = pick("chisq", "chisq.scaled"),
    df = unname(m["df"]),
    cfi = pick("cfi", "cfi.robust"),
    rmsea = pick("rmsea", "rmsea.robust"),
    srmr = unname(m["srmr"])
  )
}

#' Alignment as Asparouhov & Muthen (2014) define it and Mplus computes it (ALIGNMENT = FIXED or FREE), written out
#' so the exported script runs it as the card does. Checked against the authors' Mplus output for the 26 ESS
#' countries (Mplus web note 18): loss, means, variances and each item's contribution.
PS_ALIGN_FUNCTIONS <- strsplit(r"---(# Alignment (Asparouhov & Muthen 2014), as Mplus computes it:
#  - each item's configural loadings and intercepts are divided by the item's mean loading;
#  - the loss of a difference x between two groups is sqrt(sqrt(x^2 + 0.0001));
#  - each pair of groups weighs sqrt(N1 * N2), divided by the mean of these weights;
#  - the groups' factor variances multiply to 1;
#  - FIXED (ref = a group's number): that group's factor mean is 0; FREE (ref = NULL): every mean is estimated.
# The loss is minimised from 30 starting values (the first at 0), with its analytic gradient.
align_mplus <- function(lambda, nu, N, ref = NULL, weights = "sqrtN", starts = 30, seed = 1) {
  G <- nrow(lambda)
  P <- ncol(lambda)
  eps <- 1e-4
  item_scale <- colMeans(lambda)
  l0 <- sweep(lambda, 2, item_scale, "/")
  n0 <- sweep(nu, 2, item_scale, "/")
  pairs <- t(utils::combn(G, 2))
  first <- pairs[, 1]
  second <- pairs[, 2]
  w <- if (weights == "sqrtN") sqrt(N[first] * N[second]) else rep(1, nrow(pairs))
  w <- w / mean(w)
  free_means <- if (is.null(ref)) seq_len(G) else setdiff(seq_len(G), ref)
  n_means <- length(free_means)

  # Parameters: the free means, then G - 1 log variances (the last makes them sum to 0, the variances' product 1)
  unpack <- function(theta) {
    alpha <- numeric(G)
    alpha[free_means] <- theta[seq_len(n_means)]
    log_var <- theta[n_means + seq_len(G - 1)]
    list(alpha = alpha, log_var = c(log_var, -sum(log_var)))
  }
  aligned <- function(p) {
    sd <- exp(p$log_var / 2)
    L <- l0 / sd
    list(L = L, V = n0 - p$alpha * L)
  }
  f <- function(x) sqrt(sqrt(x^2 + eps))
  f_slope <- function(x) 0.5 * x * (x^2 + eps)^(-3 / 4)

  loss <- function(theta) {
    m <- aligned(unpack(theta))
    sum(w * (f(m$L[first, , drop = FALSE] - m$L[second, , drop = FALSE]) +
      f(m$V[first, , drop = FALSE] - m$V[second, , drop = FALSE])))
  }
  gradient <- function(theta) {
    p <- unpack(theta)
    m <- aligned(p)
    dL <- w * f_slope(m$L[first, , drop = FALSE] - m$L[second, , drop = FALSE])
    dV <- w * f_slope(m$V[first, , drop = FALSE] - m$V[second, , drop = FALSE])
    # Each group's share: its differences as the first of a pair, minus those as the second
    gL <- matrix(0, G, P)
    gV <- matrix(0, G, P)
    as_first <- sort(unique(first))
    as_second <- sort(unique(second))
    gL[as_first, ] <- rowsum(dL, first)
    gV[as_first, ] <- rowsum(dV, first)
    gL[as_second, ] <- gL[as_second, ] - rowsum(dL, second)
    gV[as_second, ] <- gV[as_second, ] - rowsum(dV, second)
    g_alpha <- -rowSums(gV * m$L)
    g_log_var <- rowSums(-gL * m$L / 2 + gV * p$alpha * m$L / 2)
    c(g_alpha[free_means], g_log_var[-G] - g_log_var[G])
  }

  set.seed(seed)
  runs <- lapply(seq_len(starts), function(r) {
    theta0 <- if (r == 1) {
      numeric(n_means + G - 1)
    } else {
      c(stats::rnorm(n_means, 0, 0.5), stats::rnorm(G - 1, 0, 0.3))
    }
    stats::optim(theta0, loss, gradient, method = "BFGS", control = list(maxit = 5000, reltol = 1e-14))
  })
  values <- vapply(runs, function(o) o$value, 0)
  best <- runs[[which.min(values)]]
  p <- unpack(best$par)
  m <- aligned(p)
  sd <- exp(p$log_var / 2)

  # Aligned parameters on the items' own scale, and sirt's effect sizes (R2, sqrt(1 - R2), rbar) from them
  lambda.aligned <- lambda / sd
  nu.aligned <- nu - p$alpha * lambda / sd
  dimnames(lambda.aligned) <- dimnames(lambda)
  dimnames(nu.aligned) <- dimnames(nu)
  M_lambda <- matrix(colMeans(lambda.aligned), G, P, byrow = TRUE)
  M_nu <- matrix(colMeans(nu.aligned), G, P, byrow = TRUE)
  r2 <- function(x, explained) 1 - sum((x - explained)^2) / sum(x^2)
  rbar <- function(x) {
    k <- ncol(x)
    (sum(stats::cor(x)) - k) / (k^2 - k)
  }
  R2 <- c(loadings = r2(lambda, sd * M_lambda), intercepts = r2(nu, M_nu + p$alpha * M_lambda))
  es <- rbind(R2 = R2, sqrtU2 = sqrt(1 - R2), rbar = c(rbar(t(lambda.aligned)), rbar(t(nu.aligned))))
  contribution <- function(M) colSums(w * f(M[first, , drop = FALSE] - M[second, , drop = FALSE]))
  wgt <- matrix(sqrt(N), G, P)
  list(
    lambda = lambda,
    nu = nu,
    lambda.aligned = lambda.aligned,
    nu.aligned = nu.aligned,
    pars = data.frame(alpha0 = p$alpha, psi0 = sd, row.names = rownames(lambda)),
    es.invariance = es,
    fopt = best$value,
    values = sort(values),
    contribution = list(lambda = contribution(m$L), nu = contribution(m$V)),
    res_optim = list(converged = best$convergence == 0, message = paste("optim code", best$convergence)),
    wgt = wgt / mean(wgt),
    miss_items = matrix(1, G, P),
    fixed = !is.null(ref)
  )
}
)---", "\n")[[1]]

#' Alignment optimisation (Asparouhov & Muthen 2014) with sirt::invariance.alignment, following sirt's
#' documented workflow (?invariance.alignment, example 2): the configural model is fitted in every group by
#' lavaan with the factors standardised (std.lv = TRUE: mean 0, variance 1 in each group), each chosen factor's
#' group-wise loadings and intercepts (groups x items) are aligned, and invariance_alignment_constraints()
#' finds the parameters that are approximately invariant within the tolerances. Several factors are aligned
#' one at a time (as Mplus does), from one configural fit.
ps_alignment <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  group <- req$group
  if (!(is.character(group) && length(group) == 1 && nzchar(group))) {
    stop("Choose a grouping column.")
  }
  f <- ps_inv_factors(req, group)
  if (group %in% unlist(f$inds)) stop("The grouping column is an indicator of the factor.")
  o <- ps_long_options(req, "Alignment and its configural fits")
  num <- function(x, what, lo, hi) {
    v <- ps_number(x, what)
    if (v < lo || v > hi) stop(sprintf("The %s must be between %s and %s.", what, lo, hi))
    format(v, digits = 15)
  }
  pow <- c(
    num(req$power$lambda %||% 0.5, "alignment power for loadings", 0, 2),
    num(req$power$nu %||% 0.5, "alignment power for intercepts", 0, 2)
  )
  scl <- c(
    num(req$scale$lambda %||% 1, "alignment scale for loadings", 0.01, 10),
    num(req$scale$nu %||% 1, "alignment scale for intercepts", 0.01, 10)
  )
  tol <- c(
    num(req$tolerance$lambda %||% 0.2, "tolerance for loadings", 0.001, 10),
    num(req$tolerance$nu %||% 0.4, "tolerance for intercepts", 0.001, 10)
  )
  weights <- req$weights %||% "sqrtN"
  if (!weights %in% c("sqrtN", "equal")) stop("Invalid group weights in the request.")
  # sirt (saved cards) or Asparouhov & Muthen as Mplus computes it; for the latter a reference group (FIXED) or none (FREE)
  method <- req$method %||% "sirt"
  if (!method %in% c("sirt", "mplus")) stop("Invalid alignment method in the request.")
  if (method == "mplus") {
    # Mplus's loss is fixed: power 0.5 (sqrt(sqrt(x^2 + 0.0001))), each item on the scale of its mean loading
    pow <- c("0.5", "0.5")
    scl <- c("1", "1")
  }
  reference <- req$reference
  if (!is.null(reference) && !(is.character(reference) && length(reference) == 1 && nzchar(reference))) {
    stop("Invalid reference group in the request.")
  }
  gv <- unname(f$fr$v[group])
  body <- c(
    "suppressPackageStartupMessages({ library(lavaan); library(sirt) })",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    sprintf("data <- data[!is.na(data$%s), , drop = FALSE]  # (cases without a group are left out)", gv),
    if (o$fiml) {
      sprintf(
        "data <- data[rowSums(!is.na(data[%s])) > 0, , drop = FALSE]  # (cases without any item answered are left out, as Mplus does)",
        ps_q(unique(unlist(f$iv)))
      )
    },
    "model <- '", f$lines, "'",
    "# Configural model: loadings and intercepts free in every group, each factor standardised within each group",
    "# (std.lv = TRUE: mean 0 and variance 1), as the alignment takes them (sirt, ?invariance.alignment, example 2).",
    sprintf(
      "fit <- cfa(model, data = data, group = \"%s\", std.lv = TRUE, meanstructure = TRUE, estimator = \"%s\"%s%s)",
      gv,
      o$est,
      ps_lavaan_missing(req$missing),
      o$extra
    ),
    "est <- lavInspect(fit, \"est\"); N <- lavInspect(fit, \"nobs\"); groups <- lavInspect(fit, \"group.label\")",
    "if (length(groups) < 2) stop(\"The grouping column has one group: alignment compares two or more.\")"
  )
  if (method == "sirt") {
    body <- c(
      body,
      "# How the factor's scale is set, as ?invariance.alignment documents it: for few groups (up to 6) the first",
      "# group's SD is fixed at 1, otherwise the product of the groups' SDs is 1. (Left at NULL, sirt 4.2 takes the",
      "# first for any number of groups, which can run away with many groups: github.com/alexanderrobitzsch/sirt/issues/30.)",
      "fixed <- length(groups) <= 6"
    )
  } else {
    body <- c(
      body, "",
      PS_ALIGN_FUNCTIONS,
      if (is.null(reference)) {
        "ref <- NULL  # ALIGNMENT = FREE: every group's factor mean estimated"
      } else {
        c(
          sprintf("ref <- match(%s, groups)  # ALIGNMENT = FIXED: this group's factor mean is 0", encodeString(reference, quote = '"')),
          "if (is.na(ref)) stop(\"The reference group is not one of the groups.\")"
        )
      }
    )
  }
  for (k in seq_along(f$fv)) {
    s <- f$fv[k]
    items <- ps_q(f$iv[[k]])
    body <- c(
      body, "",
      sprintf(
        "# Factor %s: its loadings and intercepts in each group (groups x items), aligned",
        ps_comment(f$names[k])
      ),
      sprintf("lambda_%s <- do.call(rbind, lapply(est, function(g) g$lambda[%s, \"%s\"]))", s, items, s),
      sprintf("nu_%s <- do.call(rbind, lapply(est, function(g) g$nu[%s, 1]))", s, items),
      sprintf("rownames(lambda_%s) <- rownames(nu_%s) <- groups", s, s),
      if (method == "mplus") {
        NULL
      } else if (weights == "sqrtN") {
        sprintf(
          "wgt_%s <- matrix(sqrt(N), length(N), ncol(nu_%s))  # each pair of groups weighted by sqrt(N1 * N2) (Asparouhov & Muthen 2014)",
          s,
          s
        )
      } else {
        sprintf("wgt_%s <- NULL  # every group weighted equally", s)
      },
      if (method == "sirt") {
        sprintf(
          "align_%s <- invariance.alignment(lambda_%s, nu_%s, wgt = wgt_%s, align.pow = c(%s, %s), align.scale = c(%s, %s), fixed = fixed)",
          s,
          s,
          s,
          s,
          pow[1],
          pow[2],
          scl[1],
          scl[2]
        )
      } else {
        sprintf(
          "align_%s <- align_mplus(lambda_%s, nu_%s, N, ref = ref, weights = \"%s\")",
          s,
          s,
          s,
          weights
        )
      },
      "# sirt reports neither of these itself:",
      sprintf(
        "if (!isTRUE(align_%s$res_optim$converged)) warning(paste0(%s, \": the alignment optimiser stopped before converging (\", align_%s$res_optim$message, \"), so the aligned values may be off.\"))",
        s,
        encodeString(paste("Factor", f$names[k]), quote = '"'),
        s
      ),
      sprintf(
        "if (max(align_%s$pars$psi0) > 10 * min(align_%s$pars$psi0)) warning(paste0(%s, \": the aligned factor SDs differ more than tenfold between groups; the alignment may have degenerated.\"))",
        s,
        s,
        encodeString(paste("Factor", f$names[k]), quote = '"')
      ),
      sprintf("# Approximately invariant parameters: aligned values within the tolerance of a joint value"),
      sprintf(
        "cons_%s <- invariance_alignment_constraints(align_%s, lambda_parm_tol = %s, nu_parm_tol = %s)",
        s,
        s,
        tol[1],
        tol[2]
      )
    )
  }
  inputs <- list(data = f$fr$data)
  if (export) {
    shown <- function(s) {
      if (method == "sirt") {
        sprintf("summary(align_%s)", s)
      } else {
        c(
          sprintf("align_%s$pars  # aligned factor means (alpha0) and SDs (psi0)", s),
          sprintf("align_%s$fopt  # the loss at its minimum", s),
          sprintf("align_%s$contribution  # each item's share of the loss", s)
        )
      }
    }
    title <- if (method == "sirt") "Alignment optimisation (sirt)" else "Alignment optimisation (Asparouhov & Muthen, as Mplus computes it)"
    return(ps_script(
      title, c("lavaan", "sirt"), inputs, body,
      unlist(lapply(f$fv, function(s) c(shown(s), sprintf("summary(cons_%s)", s))))
    ))
  }
  env <- ps_run(body, inputs)
  fit <- env$fit
  factors <- lapply(seq_along(f$fv), function(k) {
    s <- f$fv[k]
    a <- env[[paste0("align_", s)]]
    cons <- env[[paste0("cons_", s)]]
    es <- a$es.invariance
    side <- function(l) {
      list(
        tolerance = l$parm_tol,
        noninvariant = l$prop_noninvariance / 100,
        joint = I(unname(l$parm_joint)),
        dif = ps_rows(l$parm_dif),
        unique = I(unname(l$N_unique_parm_items)),
        uniqueGroups = I(unname(l$N_unique_parm_groups))
      )
    }
    list(
      name = f$names[k],
      items = I(f$inds[[k]]),
      lambda = ps_rows(a$lambda),
      nu = ps_rows(a$nu),
      lambdaAligned = ps_rows(a$lambda.aligned),
      nuAligned = ps_rows(a$nu.aligned),
      mean = I(unname(a$pars$alpha0)),
      sd = I(unname(a$pars$psi0)),
      r2 = list(lambda = unname(es["R2", 1]), nu = unname(es["R2", 2])),
      sqrtU2 = list(lambda = unname(es["sqrtU2", 1]), nu = unname(es["sqrtU2", 2])),
      rbar = list(lambda = unname(es["rbar", 1]), nu = unname(es["rbar", 2])),
      fopt = a$fopt,
      converged = isTRUE(a$res_optim$converged),
      fixed = isTRUE(a$fixed),
      contribution = if (method == "mplus") {
        list(lambda = I(unname(a$contribution$lambda)), nu = I(unname(a$contribution$nu)))
      },
      startsAtBest = if (method == "mplus") sum(abs(a$values - a$fopt) < 1e-6 * max(1, a$fopt)),
      starts = if (method == "mplus") length(a$values),
      lambdaConstraints = side(cons$lambda_list),
      nuConstraints = side(cons$nu_list)
    )
  })
  ps_json(list(
    groups = I(as.character(env$groups)), n = I(unname(as.numeric(env$N))), fit = ps_inv_fit(fit), factors = factors,
    power = as.numeric(pow), scale = as.numeric(scl), weights = weights, warnings = env$.warnings,
    method = method, reference = reference,
    engine = ps_engine("sirt", lavaan = "lavaan")
  ))
}

#' Moderated nonlinear factor analysis (Curran et al. 2014; Bauer 2017) with mnlfa: one factor of binary items
#' (1PL or 2PL, P(x = 1) = invlogit(a theta - b)) whose item intercepts b and slopes a (2PL), mean and log SD depend
#' on person covariates, continuous or categorical (dummy coded, the first level the reference). The mean is 0 and
#' (2PL) the log SD 0 where every covariate is 0; for 1PL the log SD's intercept is free. mnlfa handles one factor
#' and binary items only, and gives no standard errors. (lavaan 0.7's `:~` data-defined parameters could express
#' such models, but lavaan cannot estimate them yet.)
#' `moderation = "perItem"` gives each item its own intercept and slope moderators (`perItem`: item -> list of
#' intercept, slope), as aMNLFA's final models have them (Gottfredson et al. 2019). `quadPoints`: the number of
#' equally spaced points on [-5, 5] for the factor (mnlfa's default 15). mnlfa 0.3.4 stops with formula_sd = ~0
#' (no SD moderators, its own default), so a 2PL without SD moderators gets a constant zero column as the log SD's
#' design: the SD is then exactly 1, and its dummy coefficient is dropped from the parameter count and the
#' information criteria.
ps_mnlfa <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  items <- as.character(unlist(req$items))
  covs <- as.character(unlist(req$covariates))
  if (length(items) < 3) stop("Choose at least three binary items.")
  if (length(intersect(items, covs))) stop("An item cannot also be a covariate.")
  type <- req$itemType %||% "2PL"
  if (!(is.character(type) && length(type) == 1 && type %in% c("1PL", "2PL"))) {
    stop("Invalid item type in the request.")
  }
  role <- function(k) {
    x <- as.character(unlist(req[[k, exact = TRUE]]))
    if (length(setdiff(x, covs))) stop(sprintf("Unknown covariate in the request (%s).", k))
    x
  }
  int <- role("intercept")
  slo <- if (type == "2PL") role("slope") else character(0)
  mu <- role("mean")
  sdv <- role("sd")
  cats <- intersect(as.character(unlist(req$categorical)), covs)
  moderated <- as.character(unlist(req$moderated))
  if (length(setdiff(moderated, items))) stop("Unknown moderated item in the request.")
  if (!length(moderated)) moderated <- items
  all_mod <- length(moderated) == length(items)
  moderation <- req$moderation %||% "shared"
  if (!(is.character(moderation) && length(moderation) == 1 && moderation %in% c("shared", "perItem"))) {
    stop("Invalid moderation in the request.")
  }
  quad <- req$quadPoints %||% 15
  if (!(is.numeric(quad) && length(quad) == 1 && quad == round(quad) && quad >= 5 && quad <= 201)) {
    stop("The number of quadrature points must be a whole number from 5 to 201.")
  }
  per_item <- NULL
  if (moderation == "perItem") {
    raw <- req$perItem
    if (is.null(raw)) raw <- list()
    if (!is.list(raw) || length(setdiff(names(raw), items))) stop("Unknown item in the per-item moderators.")
    per_item <- lapply(stats::setNames(items, items), function(it) {
      r <- raw[[it]]
      pick <- function(k) {
        x <- as.character(unlist(r[[k]]))
        if (length(setdiff(x, covs))) stop(sprintf("Unknown covariate among %s's moderators.", it))
        x
      }
      list(intercept = pick("intercept"), slope = if (type == "2PL") pick("slope") else character(0))
    })
    every <- function(k) Reduce(intersect, lapply(per_item, `[[`, k))
    if (length(intersect(every("intercept"), mu))) {
      stop("A covariate moderates the factor mean and the intercepts of every item: not identified. Leave at least one item unmoderated (an anchor).")
    }
    if (length(intersect(every("slope"), sdv))) {
      stop("A covariate moderates the factor SD and the slopes of every item: not identified. Leave at least one item unmoderated (an anchor).")
    }
  } else {
    if (all_mod && length(intersect(int, mu))) {
      stop("A covariate moderates the factor mean and the intercepts of every item: not identified. Leave at least one item unmoderated (an anchor).")
    }
    if (all_mod && length(intersect(slo, sdv))) {
      stop("A covariate moderates the factor SD and the slopes of every item: not identified. Leave at least one item unmoderated (an anchor).")
    }
  }
  fr <- ps_long_frame(req, c(items, covs))
  iv <- unname(fr$v[items])
  cv <- fr$v[covs]
  d <- fr$data
  # Categorical covariates: a dummy per level but the first (the reference), named covariate_level.
  terms <- list()
  used <- names(d)
  body_cat <- character(0)
  term_of <- list()
  for (k in covs) {
    v <- unname(cv[k])
    if (k %in% cats) {
      lv <- sort(unique(d[[v]][!is.na(d[[v]])]))
      if (length(lv) < 2) stop(sprintf("The categorical covariate %s has one level.", k))
      if (length(lv) > 20) stop(sprintf("The categorical covariate %s has more than 20 levels.", k))
      nm <- character(0)
      for (l in lv[-1]) {
        t <- ps_ident(paste0(v, "_", format(l, trim = TRUE)))
        while (t %in% used) t <- paste0(t, "_d")
        used <- c(used, t)
        nm <- c(nm, t)
        body_cat <- c(body_cat, sprintf("data$%s <- as.numeric(data$%s == %s)", t, v, format(l, digits = 15)))
        terms[[length(terms) + 1]] <- list(term = t, covariate = k, level = format(l, trim = TRUE))
      }
      term_of[[k]] <- nm
    } else {
      term_of[[k]] <- v
      terms[[length(terms) + 1]] <- list(term = v, covariate = k, level = NULL)
    }
  }
  fml <- function(x, intercept) {
    t <- unlist(term_of[x], use.names = FALSE)
    if (!length(t)) sprintf("~%d", as.integer(intercept)) else paste0("~", if (intercept) "1" else "0", " + ", paste(t, collapse = " + "))
  }
  item_fml <- function(x, what) {
    if (!is.null(per_item)) {
      role <- if (what == "int") "intercept" else "slope"
      own <- Filter(function(it) length(per_item[[it]][[role]]) > 0, items)
      if (!length(own)) return(sprintf("formula_%s <- ~1", what))
      return(c(
        sprintf("formula_%s <- mnlfa_expand_to_list(x = ~1, names_list = items)", what),
        vapply(
          own,
          function(it) sprintf("formula_%s[[%s]] <- %s", what, ps_q(unname(fr$v[it])), fml(per_item[[it]][[role]], TRUE)),
          ""
        )
      ))
    }
    if (!length(x) || all_mod) {
      return(sprintf("formula_%s <- %s", what, fml(x, TRUE)))
    }
    c(
      sprintf("formula_%s <- mnlfa_expand_to_list(x = ~1, names_list = items)", what),
      sprintf(
        "for (i in %s) formula_%s[[i]] <- %s  # the moderated items",
        ps_q(unname(fr$v[moderated])),
        what,
        fml(x, TRUE)
      )
    )
  }
  sd_fixed <- type == "2PL" && !length(sdv)
  zero_col <- "ps_sd_zero"
  while (zero_col %in% used) zero_col <- paste0(zero_col, "_d")
  body <- c(
    "suppressPackageStartupMessages(library(mnlfa))",
    sprintf("items <- %s", ps_q(iv)),
    if (length(cv)) c("# Covariates must be complete (cases without them are left out)", sprintf("data <- data[complete.cases(data[, %s, drop = FALSE]), , drop = FALSE]", ps_q(unname(cv)))),
    "if (!all(unlist(data[items]) %in% c(0, 1, NA))) stop(\"The items must be binary, coded 0 and 1.\")",
    if (length(body_cat)) c("# Categorical covariates as dummies: one per level but the first (the reference)", body_cat),
    "# Item intercepts (b) and slopes (a) as functions of the covariates: P(x = 1) = invlogit(a * theta - b)",
    item_fml(int, "int"),
    item_fml(slo, "slo"),
    "# The factor's mean (0 where the covariates are 0) and log SD",
    sprintf("formula_mean <- %s", fml(mu, FALSE)),
    if (sd_fixed) {
      c(
        "# (2PL without SD moderators: the SD is 1. mnlfa 0.3.4 stops on formula_sd = ~0, so the log SD's design",
        "#  is a constant zero column; its coefficient changes nothing and is not counted as a parameter)",
        sprintf("data$%s <- 0", zero_col),
        sprintf("formula_sd <- ~0 + %s", zero_col)
      )
    } else {
      sprintf(
        "formula_sd <- %s%s",
        fml(sdv, type == "1PL"),
        if (type == "1PL") "  # (1PL: slopes fixed at 1, the SD free)" else "  # (2PL: the SD is 1 where the covariates are 0)"
      )
    },
    sprintf("# The factor on %d equally spaced points from -5 to 5", as.integer(quad)),
    sprintf("theta <- matrix(seq(-5, 5, length.out = %d), ncol = 1)", as.integer(quad)),
    sprintf(
      "mod <- mnlfa(dat = data, items = items, item_type = \"%s\", formula_int = formula_int, formula_slo = formula_slo, formula_mean = formula_mean, formula_sd = formula_sd, theta = theta, verbose = FALSE)",
      type
    ),
    if (sd_fixed) {
      c(
        "# The parameter count and information criteria without the zero column's coefficient",
        "mod$ic <- CDM::cdm_calc_information_criteria(within(mod$ic, { np <- np - 1; numb_est_pars <- numb_est_pars - 1 }))"
      )
    }
  )
  inputs <- list(data = d)
  if (export) {
    return(ps_script(sprintf("Moderated nonlinear factor analysis, %s (mnlfa)", type), "mnlfa", inputs, body, c("summary(mod)", "mod$item", "mod$trait")))
  }
  env <- ps_run(body, inputs)
  m <- env$mod
  it <- m$item
  tr <- m$trait
  item_rows <- lapply(seq_len(nrow(it)), function(i) {
    p <- as.character(it$parm[i])
    nm <- as.character(it$item[i])
    rest <- substring(p, nchar(nm) + 2)
    list(
      item = ps_back(nm, fr$back),
      kind = substr(rest, 1, 1),
      term = substring(rest, 3),
      est = it$est[i],
      free = it$estim[i] == 1
    )
  })
  if (sd_fixed) tr <- tr[as.character(tr$par) != paste0("sigma_", zero_col), , drop = FALSE]
  trait_rows <- lapply(
    seq_len(nrow(tr)),
    function(i) list(kind = as.character(tr$type[i]), term = sub("^(mu|sigma)_", "", as.character(tr$par[i])), est = tr$est[i])
  )
  ic <- m$ic
  ps_json(list(
    itemType = type, moderation = moderation, quadPoints = as.integer(quad), sdFixed = sd_fixed,
    n = nrow(env$data), items = item_rows, trait = trait_rows, terms = terms,
    fit = list(
      deviance = ic$deviance,
      logLik = -ic$deviance / 2,
      npar = ic$np,
      aic = ic$AIC,
      bic = ic$BIC,
      caic = ic$CAIC,
      aicc = ic$AICc
    ),
    iterations = m$iter, converged = isTRUE(m$converged), warnings = env$.warnings,
    engine = ps_engine("mnlfa")
  ))
}

#' Longitudinal measurement invariance: one factor measured at several occasions by the same items (`occasions`:
#' one indicator set per occasion, item k of every set the same item). semTools::measEq.syntax builds the
#' configural, metric (loadings), scalar (+ intercepts) and strict (+ residual variances) models with the factor
#' standardised at the first occasion (ID.fac = "std.lv"; later occasions' means and variances freed as the
#' constraints allow) and each item's residuals correlated across occasions (auto = "all", or adjacent occasions);
#' lavaan fits them and lavTestLRT compares successive levels (scaled for MLR), as the multigroup sequence does.
ps_long_invariance <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  oc <- req$occasions
  # (equal-length sets arrive from JSON as an occasions x items matrix)
  occ <- ps_string_rows(oc)
  if (length(occ) < 2) stop("Choose the indicators at two or more occasions.")
  k <- unique(lengths(occ))
  if (length(k) != 1) {
    stop("Every occasion needs the same number of indicators (item k of each occasion is the same item).")
  }
  if (k < 2) stop("Each occasion needs at least two indicators.")
  if (anyDuplicated(unlist(occ))) stop("A column appears at more than one occasion.")
  fname <- as.character(req$factor %||% "F")
  if (!(length(fname) == 1 && nzchar(fname))) stop("Invalid factor name in the request.")
  lag <- req$lag %||% "all"
  if (!lag %in% c("all", "adjacent")) stop("Invalid residual correlations in the request.")
  fr <- ps_long_frame(req, unlist(occ))
  o <- ps_long_options(req)
  T <- length(occ)
  base <- ps_ident(fname)
  fv <- ps_ident(sprintf("%s_t%d", base, seq_len(T)))
  for (j in seq_along(fv)) while (fv[j] %in% fr$v) fv[j] <- paste0(fv[j], "_lv")
  iv <- lapply(occ, function(x) unname(fr$v[x]))
  items <- lapply(seq_len(k), function(i) vapply(iv, `[`, "", i))
  levels <- c("configural", "metric", "scalar", "strict")
  equal <- list(
    configural = "\"\"",
    metric = "\"loadings\"",
    scalar = "c(\"loadings\", \"intercepts\")",
    strict = "c(\"loadings\", \"intercepts\", \"residuals\")"
  )
  opts <- sprintf("estimator = \"%s\"%s%s", o$est, ps_lavaan_missing(req$missing), o$extra)
  body <- c(
    "suppressPackageStartupMessages({ library(lavaan); library(semTools) })",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    "# The factor at each occasion (configural: nothing held equal)",
    "model <- '", sprintf("  %s =~ %s", fv, vapply(iv, paste, "", collapse = " + ")), "'",
    sprintf("longFacNames <- list(%s = %s)  # the same factor at each occasion", base, ps_q(fv)),
    "# The same item at each occasion (its residuals are correlated across occasions)",
    sprintf(
      "longIndNames <- list(%s)",
      paste(sprintf("%s = %s", vapply(items, `[`, "", 1), vapply(items, ps_q, "")), collapse = ", ")
    ),
    "# Each level adds equality constraints across occasions to the one before",
    vapply(levels, function(l) {
      sprintf(
        "fit_%s <- measEq.syntax(configural.model = model, data = data, ID.fac = \"std.lv\", longFacNames = longFacNames, longIndNames = longIndNames, long.equal = %s, auto = %s, meanstructure = TRUE, %s, return.fit = TRUE)",
        l,
        equal[[l]],
        if (lag == "all") "\"all\"" else "1L",
        opts
      )
    }, ""),
    ps_converged_code("list(configural = fit_configural, metric = fit_metric, scalar = fit_scalar, strict = fit_strict)"),
    "# Chi-square difference tests between successive levels",
    "lrt <- lavTestLRT(fit_configural, fit_metric, fit_scalar, fit_strict)",
    "# The lavaan syntax measEq.syntax generated for each level: lavaan(syntax$scalar, data = data, ...)",
    "# with the same estimator and missing-data options fits that model again",
    "fits <- list(configural = fit_configural, metric = fit_metric, scalar = fit_scalar, strict = fit_strict)",
    "syntax <- lapply(fits, function(f) as.character(f@external$measEq.syntax))"
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Longitudinal measurement invariance (semTools::measEq.syntax, lavaan)", c("lavaan", "semTools"), inputs, body,
      c(
        "lrt",
        "sapply(list(configural = fit_configural, metric = fit_metric, scalar = fit_scalar, strict = fit_strict), fitMeasures, fit.measures = c(\"chisq\", \"df\", \"cfi\", \"rmsea\", \"srmr\"))",
        "cat(syntax$scalar)"
      )
    ))
  }
  env <- ps_run(body, inputs)
  fits <- lapply(levels, function(l) env[[paste0("fit_", l)]])
  fm <- lapply(fits, ps_inv_fit)
  robust <- !is.na(lavaan::fitMeasures(fits[[1]])["chisq.scaled"])
  lrt <- env$lrt
  rn <- rownames(lrt)
  at <- function(i) match(paste0("fit_", levels[i]), rn)
  factor_pars <- function(f) {
    pe <- lavaan::parameterEstimates(f)
    lapply(seq_len(T), function(t) {
      m <- pe[pe$lhs == fv[t] & pe$op == "~1", ]
      v <- pe[pe$lhs == fv[t] & pe$op == "~~" & pe$rhs == fv[t], ]
      nz <- function(x) if (length(x) && !is.na(x) && x > 0) x else NULL
      list(mean = m$est, meanSe = nz(m$se), variance = v$est, varianceSe = nz(v$se))
    })
  }
  ps_json(list(
    robust = robust, n = lavaan::lavInspect(fits[[1]], "nobs"), occasions = T, items = k, lag = lag,
    levels = lapply(seq_along(levels), function(i) {
      c(
        list(level = levels[i]), fm[[i]],
        if (i > 1) {
          list(
            chisqDiff = unname(lrt[["Chisq diff"]][at(i)]),
            dfDiff = unname(lrt[["Df diff"]][at(i)]),
            p = unname(lrt[["Pr(>Chisq)"]][at(i)]),
            cfiChange = fm[[i]]$cfi - fm[[i - 1]]$cfi,
            rmseaChange = fm[[i]]$rmsea - fm[[i - 1]]$rmsea
          )
        },
        list(factor = factor_pars(fits[[i]]), syntax = env$syntax[[levels[i]]])
      )
    }),
    warnings = env$.warnings, engine = ps_engine("semTools", lavaan = "lavaan")
  ))
}

#' Uniform DIF by MIMIC (Muthen 1989; Woods 2009): the factor regressed on a covariate (a binary group or a continuous
#' one), or several correlated factors each regressed on it (Brown 2015, ch. 7); each item's direct effect from the
#' covariate screened (1) by a score test from the model without direct
#' effects (lavTestScore, add = ...) and (2) by one model per item with its direct path (Wald z and a likelihood-ratio
#' test against the model without it, scaled for MLR), the LR p-values corrected for the number of items (p.adjust).
#' Optionally a final model frees direct effects and gives the factor's difference corrected for that DIF: either the
#' items flagged at alpha all at once, or one at a time (Joreskog 1993; Brown 2015, ch. 7): the item with the largest
#' score test, refitted, until the largest remaining score test is not significant (corrected over the remaining items).
#' The score tests carry their expected parameter changes, raw and standardised as Mplus's StdYX E.P.C. (Brown 2015).
ps_mimic_dif <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  cov <- req$covariate
  if (!(is.character(cov) && length(cov) == 1 && nzchar(cov))) stop("Choose a covariate.")
  f <- ps_inv_factors(req, cov)
  if (any(lengths(f$iv) < 3)) stop("DIF screening needs each factor to have at least three indicators.")
  if (cov %in% unlist(f$inds)) stop("The covariate is an indicator of a chosen factor.")
  adjust <- req$adjust %||% "holm"
  if (!(is.character(adjust) && length(adjust) == 1 && adjust %in% c("holm", "BH", "bonferroni", "none"))) {
    stop("Invalid p-value correction in the request.")
  }
  alpha <- ps_number(req$alpha %||% 0.05, "significance level")
  if (alpha <= 0 || alpha >= 1) stop("The significance level must be between 0 and 1.")
  free <- isTRUE(req$free)
  free_mode <- req$freeMode %||% "flagged"
  if (!(is.character(free_mode) && length(free_mode) == 1 && free_mode %in% c("flagged", "sequential"))) {
    stop("Invalid way of freeing the direct effects in the request.")
  }
  o <- ps_long_options(req, "MIMIC DIF models")
  s <- f$fv
  items <- unlist(f$iv)
  # With several factors their disturbances covary (the factors stay correlated given the covariate)
  pairs <- if (length(s) > 1) utils::combn(s, 2) else NULL
  dist_cov <- if (!is.null(pairs)) sprintf("  %s ~~ %s", pairs[1, ], pairs[2, ])
  x <- unname(f$fr$v[cov])
  call <- function(model) sprintf("sem(%s, data = data, estimator = \"%s\"%s%s)", model, o$est, ps_lavaan_missing(req$missing), o$extra)
  body <- c(
    "suppressPackageStartupMessages(library(lavaan))",
    if (!o$fiml) ps_cb_missing_code(req$missing),
    sprintf("data <- data[!is.na(data$%s), , drop = FALSE]  # (cases without the covariate are left out)", x),
    if (length(s) > 1) {
      "# MIMIC model: each factor regressed on the covariate, no direct effects on the items"
    } else {
      "# MIMIC model: the factor regressed on the covariate, no direct effects on the items"
    },
    "base <- '",
    f$lines,
    sprintf("  %s ~ %s", s, x),
    dist_cov,
    "'",
    sprintf("fit0 <- %s", call("base")),
    sprintf("items <- %s", ps_q(items)),
    sprintf("paths <- sprintf(\"%%s ~ %s\", items)  # each item's direct effect from the covariate (uniform DIF)", x),
    "# Score tests of the direct effects, from the model without them",
    "score <- tryCatch(lavTestScore(fit0, add = paths, epc = TRUE)$uni, error = function(e) { warning(\"The score tests of the direct effects could not be computed: \", conditionMessage(e), call. = FALSE); NULL })",
    "# Standardised expected parameter changes (Mplus StdYX E.P.C.): times SD(covariate) / SD(item), model-implied",
    "if (!is.null(score)) {",
    "  sds <- sqrt(diag(lavInspect(fit0, \"cov.ov\")))",
    sprintf("  score$std_epc <- score$epc * sds[[\"%s\"]] / sds[items]", x),
    "}",
    "# One model per item with its direct effect, tested against the model without it",
    sprintf("fits <- lapply(paths, function(p) %s)", call("paste(base, p, sep = \"\\n\")")),
    ps_converged_code("c(list(`without direct effects` = fit0), setNames(fits, sprintf(\"with %s\", paths)))"),
    "lrt <- lapply(fits, function(f) lavTestLRT(fit0, f))",
    "direct <- do.call(rbind, lapply(seq_along(items), function(k) {",
    "  pe <- parameterEstimates(fits[[k]], standardized = TRUE)",
    sprintf("  r <- pe[pe$op == \"~\" & pe$lhs == items[k] & pe$rhs == \"%s\", ]", x),
    "  data.frame(item = items[k], est = r$est, se = r$se, z = r$z, p = r$pvalue, std = r$std.all,",
    "    chisq = lrt[[k]][[\"Chisq diff\"]][2], df = lrt[[k]][[\"Df diff\"]][2], p_lrt = lrt[[k]][[\"Pr(>Chisq)\"]][2])",
    "}))",
    sprintf("direct$p_adj <- p.adjust(direct$p_lrt, method = \"%s\")  # corrected for the number of items", adjust),
    sprintf("flagged <- direct$item[direct$p_adj < %s]", format(alpha, digits = 15)),
    if (free && free_mode == "flagged") {
      c(
        "# Final model: the flagged items' direct effects freed",
        sprintf("fit_free <- %s", call("paste(c(base, paths[match(flagged, items)]), collapse = \"\\n\")"))
      )
    },
    if (free && free_mode == "sequential") {
      c(
        "# Final model: direct effects freed one at a time (Joreskog 1993; Brown 2015, ch. 7): the item with the largest",
        "# score test, refitted, until the largest remaining one is not significant (corrected over the remaining items).",
        "# Each factor keeps at least one item without a direct effect (else the model is not identified).",
        sprintf("factor_of <- %s", ps_q(rep(s, lengths(f$iv)))),
        "freed <- character(0)",
        "steps <- NULL",
        "fit_free <- fit0",
        "repeat {",
        "  open <- setdiff(items, freed)",
        "  open <- open[vapply(open, function(i) any(factor_of[items %in% setdiff(open, i)] == factor_of[items == i]), TRUE)]",
        "  if (!length(open)) break",
        "  st <- lavTestScore(fit_free, add = paths[match(open, items)])$uni",
        "  k <- which.max(st$X2)",
        sprintf("  p_adj <- p.adjust(st$p.value, method = \"%s\")[k]", adjust),
        sprintf("  if (p_adj >= %s) break", format(alpha, digits = 15)),
        "  freed <- c(freed, open[k])",
        "  steps <- rbind(steps, data.frame(item = open[k], score = st$X2[k], p = st$p.value[k], p_adj = p_adj))",
        sprintf("  fit_free <- %s", call("paste(c(base, paths[match(freed, items)]), collapse = \"\\n\")")),
        "}"
      )
    }
  )
  inputs <- list(data = f$fr$data)
  if (export) {
    return(ps_script(
      "DIF by MIMIC (lavaan)", "lavaan", inputs, body,
      c(
        "summary(fit0, standardized = TRUE)",
        "score",
        "direct",
        "flagged",
        if (free && free_mode == "sequential") "steps",
        if (free) "summary(fit_free, standardized = TRUE)"
      )
    ))
  }
  env <- ps_run(body, inputs)
  # The covariate's effect on each factor (impact)
  eff <- function(fit) {
    pe <- lavaan::parameterEstimates(fit, standardized = TRUE)
    lapply(seq_along(s), function(j) {
      r <- pe[pe$op == "~" & pe$lhs == s[j] & pe$rhs == x, ]
      list(factor = f$names[j], est = r$est, se = r$se, z = r$z, p = r$pvalue, std = r$std.all)
    })
  }
  d <- env$direct
  sc <- env$score
  back <- f$fr$back
  rows <- lapply(seq_len(nrow(d)), function(k) {
    list(
      item = ps_back(d$item[k], back), est = d$est[k], se = d$se[k], z = d$z[k], p = d$p[k], std = d$std[k],
      chisq = d$chisq[k], df = d$df[k], pLrt = d$p_lrt[k], pAdj = d$p_adj[k], flagged = d$p_adj[k] < alpha,
      score = if (!is.null(sc)) sc$X2[k], scoreP = if (!is.null(sc)) sc$p.value[k],
      epc = if (!is.null(sc)) sc$epc[k], stdEpc = if (!is.null(sc)) unname(sc$std_epc[k])
    )
  })
  final <- if (free) {
    freed <- if (free_mode == "sequential") env$freed else env$flagged
    pe <- lavaan::parameterEstimates(env$fit_free, standardized = TRUE)
    dd <- pe[pe$op == "~" & pe$rhs == x & pe$lhs %in% freed, ]
    st <- env$steps
    list(
      mode = free_mode,
      freed = I(ps_back(as.character(freed), back)),
      steps = if (!is.null(st)) {
        lapply(seq_len(nrow(st)), function(k) list(item = ps_back(st$item[k], back), score = st$score[k], p = st$p[k], pAdj = st$p_adj[k]))
      } else {
        list()
      },
      effects = eff(env$fit_free), fit = ps_inv_fit(env$fit_free),
      direct = lapply(
        seq_len(nrow(dd)),
        function(k) list(item = ps_back(dd$lhs[k], back), est = dd$est[k], se = dd$se[k], z = dd$z[k], p = dd$pvalue[k], std = dd$std.all[k])
      )
    )
  } else {
    NULL
  }
  ps_json(list(
    n = lavaan::lavInspect(env$fit0, "nobs"),
    factors = I(f$names),
    covariate = cov,
    adjust = adjust,
    alpha = alpha,
    effects = eff(env$fit0),
    fit = ps_inv_fit(env$fit0),
    items = rows,
    flagged = I(ps_back(as.character(env$flagged), back)),
    final = final,
    scoreError = is.null(sc),
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Local structural equation models (LSEM; Hildebrandt, Wilhelm & Robitzsch 2009; Hildebrandt, Luedtke, Robitzsch,
#' Sommer & Wilhelm 2016) with sirt::lsem.estimate: the CB-SEM model on the canvas (as lavaan syntax) is fitted at
#' each focal point of a continuous moderator to the cases weighted by a kernel around it (bandwidth h x SD x N^-1/5),
#' so every parameter becomes a curve along the moderator. Optionally lsem.bootstrap (resampled cases: standard
#' errors and normal-theory intervals per focal point) and lsem.permutationTest (the moderator permuted: p values of
#' each parameter's variation, SD and MAD over the focal points and its linear slope, and pointwise), each after
#' set.seed() so a run reproduces. Continuous indicators, one group, ML.
ps_lsem <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  o <- req$lsem
  if (!is.list(o)) stop("Invalid local SEM options in the request.")
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "Local SEM")
  if (!grepl("^fit <- sem\\(.*\\)$", b$call)) stop("Local SEM is not available for this model.")
  if (!is.null(b$group_var)) {
    stop("Local SEM moderates one sample by a continuous variable: remove the grouping (the moderator replaces the groups).")
  }
  if (!is.null(req$model$weights)) {
    stop("Local SEM here does not take sampling weights: remove them under the model's settings.")
  }
  if (!is.null(req$model$cluster)) stop("Local SEM here does not take sampling clusters.")
  if (length(b$composites)) {
    stop("Local SEM is for common-factor models; the model has composites (<~).")
  }
  if (length(unlist(req$model$ordered))) {
    stop("Local SEM here is for continuous indicators (ML); the model has ordinal indicators.")
  }
  if (length(b$esem_blocks)) {
    stop("Local SEM is not available for ESEM blocks (the rotation would differ between focal points).")
  }
  est <- req$estimator %||% "ML"
  if (!est %in% c("ML", "MLR")) {
    stop("Local SEM fits each focal point by maximum likelihood: choose ML or MLR (Model settings).")
  }
  miss <- req$missing %||% "casewise"
  if (miss %in% c("pairwise", "twostage", "robusttwostage", "mi")) {
    stop("Local SEM handles missing values by FIML, casewise deletion or mean replacement (Model settings).")
  }
  fiml <- identical(miss, "fiml")
  mo <- req$moderator
  mname <- mo$name
  if (!(is.character(mname) && length(mname) == 1 && nzchar(mname))) stop("Choose a moderator.")
  if (mname %in% b$n$all_inds) {
    stop("The moderator is a variable of the model; choose another column.")
  }
  mcol <- as.numeric(unlist(lapply(mo$col, function(v) if (is.null(v)) NA_real_ else v)))
  if (length(mcol) != nrow(b$inputs$data)) stop("The moderator does not have one value per case.")
  if (length(unique(mcol[is.finite(mcol)])) < 3) {
    stop("The moderator needs at least three distinct values.")
  }
  mv <- ps_ident(c(names(b$inputs$data), mname))[ncol(b$inputs$data) + 1]
  while (mv %in% names(b$inputs$data)) mv <- paste0(mv, "_mod")
  b$inputs$data[[mv]] <- mcol
  num <- function(x, what, lo, hi) {
    v <- ps_number(x, what)
    if (v < lo || v > hi) stop(sprintf("The %s must be between %s and %s.", what, lo, hi))
    v
  }
  from <- ps_number(o$from, "first focal point")
  to <- ps_number(o$to, "last focal point")
  if (from >= to) stop("The last focal point must be above the first.")
  points <- num(o$points, "number of focal points", 2, 100)
  if (points != round(points)) stop("The number of focal points must be a whole number.")
  h <- num(o$h %||% 1.1, "bandwidth factor h", 0.05, 20)
  kernel <- o$kernel %||% "gaussian"
  if (!(is.character(kernel) && length(kernel) == 1 && kernel %in% c("gaussian", "epanechnikov", "uniform"))) {
    stop("Invalid kernel in the request.")
  }
  R <- if (is.null(o$bootstrap)) {
    0L
  } else {
    as.integer(num(o$bootstrap, "number of bootstrap samples", 10, 5000))
  }
  B <- if (is.null(o$permutations)) {
    0L
  } else {
    as.integer(num(o$permutations, "number of permutations", 10, 5000))
  }
  seed <- as.integer(num(o$seed %||% 1, "seed", -2147483647, 2147483647))
  span <- ps_model_span(b)
  f15 <- function(x) format(x, digits = 15)
  args <- c(
    sprintf("h = %s", f15(h)), sprintf("kernel = \"%s\"", kernel),
    if (fiml) "sufficient_statistics = FALSE, missing = \"fiml\"", # (FIML needs the cases, not weighted moments)
    if (isTRUE(b$means)) "meanstructure = TRUE"
  )
  body <- c(
    b$body[seq_len(span[2])],
    "suppressPackageStartupMessages(library(sirt))",
    sprintf("data <- data[!is.na(data$%s), , drop = FALSE]  # (cases without a moderator value are left out)", mv),
    sprintf(
      "# Focal points of the moderator %s; each fit weights the cases by a %s kernel around the point",
      ps_comment(mname),
      kernel
    ),
    sprintf("# (bandwidth h x SD(moderator) x N^(-1/5), h = %s)", f15(h)),
    sprintf("moderator_grid <- seq(%s, %s, length.out = %d)", f15(from), f15(to), as.integer(points)),
    sprintf(
      "mod <- lsem.estimate(data, moderator = \"%s\", moderator.grid = moderator_grid, lavmodel = model, %s, verbose = FALSE)",
      mv,
      paste(args, collapse = ", ")
    ),
    if (R > 0) {
      c(
        sprintf(
          "# Bootstrap: %d resamples of the cases, each refitted at every focal point (standard errors and intervals)",
          R
        ),
        sprintf("set.seed(%d)", seed), sprintf("boot <- lsem.bootstrap(mod, R = %d, verbose = FALSE)", R)
      )
    },
    if (B > 0) {
      c(
        sprintf(
          "# Permutation test of invariance: the moderator permuted %d times; how often the parameters vary as much",
          B
        ),
        sprintf("set.seed(%d)", seed), sprintf("perm <- lsem.permutationTest(mod, B = %d, verbose = FALSE)", B)
      )
    }
  )
  inputs <- b$inputs
  if (export) {
    return(ps_script(
      "Local structural equation model (sirt)", c("lavaan", "sirt"), inputs, body,
      c("summary(mod)", if (R > 0) "boot$parameters", if (B > 0) "summary(perm)")
    ))
  }
  env <- ps_run(body, inputs)
  mod <- env$mod
  back <- ps_cb_back(b)
  P <- mod$parameters
  pars <- unique(as.character(P$par))
  S <- mod$parameters_summary
  bp <- if (R > 0) env$boot$parameters else NULL
  ts <- if (B > 0) env$perm$teststat else NULL
  pw <- if (B > 0) env$perm$parameters_pointwise_test else NULL
  nn <- function(x) unname(as.numeric(x))
  params <- lapply(pars, function(p) {
    r <- P[P$par == p, , drop = FALSE]
    r <- r[order(r$grid_index), , drop = FALSE]
    s <- S[S$par == p, , drop = FALSE]
    fit <- identical(as.character(r$op[1]), "fit")
    out <- list(
      par = p,
      op = if (fit) "fit" else as.character(r$op[1]),
      lhs = if (fit) p else ps_back(as.character(r$lhs[1]), back),
      rhs = if (fit) "" else ps_back(as.character(r$rhs[1]), back),
      est = I(nn(r$est)),
      se = I(nn(r$se))
    )
    if (nrow(s)) {
      out$summary <- list(
        mean = nn(s$M),
        sd = nn(s$SD),
        mad = nn(s$MAD),
        min = nn(s$Min),
        max = nn(s$Max),
        linInt = nn(s$lin_int),
        linSlope = nn(s$lin_slo),
        sdNonlin = nn(s$SD_nonlin)
      )
    }
    if (!is.null(bp)) {
      q <- bp[bp$par == p, , drop = FALSE]
      q <- q[order(q$grid_index), , drop = FALSE]
      if (nrow(q)) {
        out$boot <- list(se = I(nn(q$se)), lower = I(nn(q$ci.lower)), upper = I(nn(q$ci.upper)))
      }
    }
    if (!is.null(ts)) {
      t <- ts[ts$par == p, , drop = FALSE]
      if (nrow(t)) {
        w <- pw[pw$par == p, , drop = FALSE]
        w <- w[order(w$grid_index), , drop = FALSE]
        out$test <- list(sdP = nn(t$SD_p), madP = nn(t$MAD_p), linSlopeP = nn(t$lin_slo_p), pointwise = I(nn(w$p)))
      }
    }
    out
  })
  dens <- mod$moderator.density
  ps_json(list(
    moderator = mname,
    grid = I(nn(mod$moderator.grid)),
    n = nrow(env$data),
    h = nn(mod$h),
    bw = nn(mod$bw),
    kernel = kernel,
    weight = I(nn(dens$wgt)),
    neff = I(nn(dens$Neff)),
    params = params,
    bootstrap = R,
    permutations = B,
    seed = seed,
    warnings = env$.warnings,
    engine = ps_engine("sirt", lavaan = "lavaan")
  ))
}

#' Effect sizes of measurement non-invariance between groups (Nye & Drasgow 2011; signed dMACS and the expected bias
#' in item and scale means and variances, Nye, Bradburn, Olenick, Bialko & Drasgow 2019) from the multigroup CB-SEM
#' model on the canvas as the Model tab fits it (configural, or partial invariance with some parameters freed): for
#' each focal group against the reference group, each item's expected score under the two groups' loadings and
#' intercepts, E(X | eta) = nu + lambda eta, is compared over the focal group's latent distribution, eta ~ N(kappa_F,
#' phi_F) (the factor's model-implied mean and variance in the focal group), by numerical integration as the dmacs
#' package does it: dMACS = sqrt(int (E_F - E_R)^2 f_F) / SD, signed dMACS = int (E_F - E_R) f_F / SD (positive: the
#' focal group scores higher at the same factor level), SD the item's pooled within-group SD (or the reference
#' group's). The scale's mean bias is the sum of the items'; its variance bias phi_F ((sum lambda_F)^2 - (sum
#' lambda_R)^2) (Nye & Drasgow's equations 7-9 summed). Continuous indicators.
ps_dmacs <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  o <- req$dmacs %||% list()
  b <- ps_cb_build_fit(req)
  ps_cb_plain(b, "dMACS")
  if (is.null(b$group_var)) {
    stop("Effect sizes of non-invariance compare groups: choose a grouping column under Groups (Model inspector).")
  }
  if (length(unlist(req$model$ordered))) {
    stop("dMACS here is for continuous indicators (linear item functions); the model has ordinal indicators.")
  }
  if (length(b$composites)) stop("dMACS is for common factors; the model has composites (<~).")
  back <- ps_cb_back(b)
  if (isFALSE(req$model$multigroup$meanStructure)) {
    stop("dMACS needs the groups' intercepts: keep the mean structure under Groups.")
  }
  sdtype <- o$sd %||% "pooled"
  if (!(is.character(sdtype) && length(sdtype) == 1 && sdtype %in% c("pooled", "reference"))) {
    stop("Invalid SD in the request.")
  }
  ref <- o$reference
  if (!is.null(ref) && !(is.character(ref) && length(ref) == 1 && nchar(ref) <= 200)) {
    stop("Invalid reference group in the request.")
  }
  ref_line <- if (is.null(ref)) {
    "ref <- 1  # the reference group: the first"
  } else {
    sprintf("ref <- match('%s', groups)  # the reference group", ps_sq(ref))
  }
  denominator <- if (sdtype == "pooled") {
    c(
      "# Denominator: each item's pooled within-group SD of the two groups compared (Nye & Drasgow 2011, equation 3)",
      "denominator <- function(f) {",
      "  nr <- item_n(ref)",
      "  nf <- item_n(f)",
      "  sqrt(((nr - 1) * item_sd(ref)^2 + (nf - 1) * item_sd(f)^2) / (nr + nf - 2))",
      "}"
    )
  } else {
    c(
      "# Denominator: each item's SD in the reference group (Glass's choice)",
      "denominator <- function(f) item_sd(ref)"
    )
  }
  body <- c(
    b$body,
    "# ---- Effect sizes of measurement non-invariance (Nye & Drasgow 2011; Nye et al. 2019) ----",
    "est <- lavInspect(fit, \"est\")",
    "groups <- lavInspect(fit, \"group.label\")",
    "if (length(groups) < 2) stop(\"The grouping column has one group: dMACS compares two or more.\")",
    "kappa <- lavInspect(fit, \"mean.lv\")  # each group's model-implied factor means",
    "phi <- lavInspect(fit, \"cov.lv\")     # and factor (co)variances",
    "obs <- lavInspect(fit, \"data\")       # each group's analysed cases",
    ref_line,
    "if (is.na(ref)) stop(\"The reference group is not one of the model's groups.\")",
    "factors <- unique(parTable(fit)$lhs[parTable(fit)$op == \"=~\"])",
    "# A common latent scale: the groups' item parameters are comparable only when each factor has an anchor, an item",
    "# whose loading and intercept are held equal (or fixed alike) in the two groups. In the configural model every",
    "# group's factor mean is fixed at 0, so the intercepts' differences would include the groups' mean difference.",
    "pt <- parTable(fit)",
    "links <- pt[pt$op == \"==\", c(\"lhs\", \"rhs\")]",
    "parameter <- function(g, lhs, op, rhs) pt[pt$group == g & pt$lhs == lhs & pt$op == op & pt$rhs == rhs, ][1, ]",
    "held_equal <- function(a, b) {",
    "  fixed_alike <- a$free == 0 && b$free == 0 && isTRUE(all.equal(a$ustart, b$ustart))",
    "  same_label <- nzchar(a$label) && identical(a$label, b$label)",
    "  linked <- any((links$lhs == a$plabel & links$rhs == b$plabel) | (links$lhs == b$plabel & links$rhs == a$plabel))",
    "  fixed_alike || same_label || linked",
    "}",
    "anchored <- function(f, k) {",
    "  items <- rownames(est[[ref]]$lambda)[est[[ref]]$lambda[, k] != 0]",
    "  any(vapply(items, function(i) {",
    "    held_equal(parameter(ref, k, \"=~\", i), parameter(f, k, \"=~\", i)) &&",
    "      held_equal(parameter(ref, i, \"~1\", \"\"), parameter(f, i, \"~1\", \"\"))",
    "  }, TRUE))",
    "}",
    sprintf("factor_names <- setNames(%s, %s)", ps_q(unname(back)), ps_q(names(back))),
    "for (f in setdiff(seq_along(groups), ref)) for (k in factors) if (!anchored(f, k)) {",
    "  stop(sprintf(paste(",
    "    \"dMACS compares the groups' item parameters on a common latent scale: each factor needs an anchor, an item\",",
    "    \"whose loading and intercept are held equal across the groups (partial invariance, under Groups). %s has none\",",
    "    \"between %s and %s. (In the configural model every group's factor mean is fixed at 0, so the intercepts'\",",
    "    \"differences would include the groups' difference in the factor's mean.)\"",
    "  ), if (k %in% names(factor_names)) factor_names[[k]] else k, groups[ref], groups[f]))",
    "}",
    "# Expected item score E(X | eta) = nu + lambda eta, eta = kappa_F + z sqrt(phi_F), z standard normal",
    "# (integrated over z as the dmacs package does it)",
    "difference <- function(z, lR, nR, lF, nF, m, v) {",
    "  eta <- m + z * sqrt(v)",
    "  (nF + lF * eta) - (nR + lR * eta)",
    "}",
    "dmacs_item <- function(lR, nR, lF, nF, m, v, sd) {",
    "  f <- function(z) difference(z, lR, nR, lF, nF, m, v)^2 * dnorm(z)",
    "  sqrt(integrate(f, -Inf, Inf, rel.tol = 1e-10)$value) / sd",
    "}",
    "mean_bias <- function(lR, nR, lF, nF, m, v) {",
    "  f <- function(z) difference(z, lR, nR, lF, nF, m, v) * dnorm(z)",
    "  integrate(f, -Inf, Inf, rel.tol = 1e-10)$value",
    "}",
    "item_sd <- function(g) apply(obs[[g]], 2, sd, na.rm = TRUE)",
    "item_n <- function(g) colSums(!is.na(obs[[g]]))",
    denominator,
    "effects <- NULL",
    "for (f in setdiff(seq_along(groups), ref)) {",
    "  sd <- denominator(f)",
    "  for (k in factors) {",
    "    LR <- est[[ref]]$lambda[, k]",
    "    LF <- est[[f]]$lambda[, k]",
    "    m <- kappa[[f]][k]",
    "    v <- phi[[f]][k, k]",
    "    for (i in names(LR)[LR != 0]) {",
    "      lR <- LR[[i]]",
    "      lF <- LF[[i]]",
    "      nR <- est[[ref]]$nu[i, 1]",
    "      nF <- est[[f]]$nu[i, 1]",
    "      row <- data.frame(focal = groups[f], factor = k, item = i,",
    "        lambda_ref = lR, nu_ref = nR, lambda_focal = lF, nu_focal = nF, kappa_focal = m, phi_focal = v, sd = sd[[i]],",
    "        dmacs = dmacs_item(lR, nR, lF, nF, m, v, sd[[i]]),",
    "        mean_bias = mean_bias(lR, nR, lF, nF, m, v),",
    "        var_bias = v * (lF^2 - lR^2))",
    "      effects <- rbind(effects, row)",
    "    }",
    "  }",
    "}",
    "effects$dmacs_signed <- effects$mean_bias / effects$sd",
    "# The scale (sum of a factor's items): expected bias in its mean and in its variance",
    "scales <- NULL",
    "for (e in split(effects, list(effects$focal, effects$factor), drop = TRUE)) {",
    "  var_bias <- e$phi_focal[1] * (sum(e$lambda_focal)^2 - sum(e$lambda_ref)^2)",
    "  row <- data.frame(focal = e$focal[1], factor = e$factor[1], items = nrow(e),",
    "    kappa = e$kappa_focal[1], phi = e$phi_focal[1], mean_bias = sum(e$mean_bias), var_bias = var_bias)",
    "  scales <- rbind(scales, row)",
    "}"
  )
  inputs <- b$inputs
  if (export) {
    title <- "Effect sizes of measurement non-invariance (dMACS)"
    return(ps_script(title, "lavaan", inputs, body, c("summary(fit)", "effects", "scales")))
  }
  env <- ps_run(body, inputs)
  e <- env$effects
  s <- env$scales
  if (is.null(e) || !nrow(e)) {
    stop("No factor with loadings to compare: draw factors with indicators.")
  }
  nm <- function(x) ps_back(as.character(x), back)
  items <- lapply(seq_len(nrow(e)), function(i) {
    list(
      focal = as.character(e$focal[i]), factor = nm(e$factor[i]), item = nm(e$item[i]),
      lambdaRef = e$lambda_ref[i], nuRef = e$nu_ref[i], lambdaFocal = e$lambda_focal[i], nuFocal = e$nu_focal[i],
      sd = e$sd[i], dmacs = e$dmacs[i], signed = e$dmacs_signed[i], meanBias = e$mean_bias[i], varBias = e$var_bias[i]
    )
  })
  scales <- lapply(seq_len(nrow(s)), function(i) {
    list(
      focal = as.character(s$focal[i]), factor = nm(s$factor[i]), items = s$items[i],
      kappa = s$kappa[i], phi = s$phi[i], meanBias = s$mean_bias[i], varBias = s$var_bias[i]
    )
  })
  ps_json(list(
    groups = I(as.character(env$groups)),
    reference = as.character(env$groups[env$ref]),
    sd = sdtype,
    n = I(unname(as.numeric(lavaan::lavInspect(env$fit, "nobs")))),
    items = items,
    scales = scales,
    warnings = env$.warnings,
    engine = ps_engine("lavaan")
  ))
}

#' Fit indices of the invariance steps: each index robust where lavaan gives it for every step, else scaled, else
#' standard (lavaan 0.7 has no robust CFI/RMSEA for some models, e.g. most categorical ones: the scaled ones are then
#' shown, and named). One kind for all steps, so that their differences compare like with like.
ps_guided_fits <- function(fits) {
  ms <- lapply(fits, lavaan::fitMeasures)
  kind_of <- function(index) {
    for (kind in c("robust", "scaled")) {
      if (all(vapply(ms, function(m) !is.na(m[paste0(index, ".", kind)]), TRUE))) return(kind)
    }
    "standard"
  }
  ck <- kind_of("cfi")
  rk <- kind_of("rmsea")
  at <- function(m, index, kind) unname(m[if (kind == "standard") index else paste0(index, ".", kind)])
  lapply(ms, function(m) {
    scaled <- !is.na(m["chisq.scaled"])
    list(
      chisq = unname(if (scaled) m["chisq.scaled"] else m["chisq"]),
      df = unname(m["df"]),
      pvalue = unname(if (scaled) m["pvalue.scaled"] else m["pvalue"]),
      cfi = at(m, "cfi", ck),
      tli = at(m, "tli", ck),
      rmsea = at(m, "rmsea", rk),
      # (the RMSEA's 90% interval and its test of close fit, P(RMSEA <= .05): Brown 2015, Table 7.11's "CFit")
      rmseaLow = at(m, "rmsea.ci.lower", rk),
      rmseaHigh = at(m, "rmsea.ci.upper", rk),
      rmseaP = at(m, "rmsea.pvalue", rk),
      srmr = unname(m["srmr"]),
      cfiKind = ck,
      rmseaKind = rk
    )
  })
}

#' The population-heterogeneity tests (equal factor variances, then equal latent means) with their fit measures.
ps_guided_hetero <- function(env, scalar) {
  hf <- env$hfits
  ok <- vapply(c(list(scalar), hf), function(x) isTRUE(lavaan::lavInspect(x, "converged")), TRUE)
  if (!all(ok)) {
    return(list(list(step = "variances", converged = FALSE), list(step = "means", converged = FALSE)))
  }
  fms <- ps_guided_fits(c(list(scalar = scalar), hf))
  lapply(c("variances", "means"), function(s) {
    lr <- env$hlrt[[s]]
    c(
      list(step = s, converged = TRUE), fms[[s]],
      list(
        chisqDiff = unname(lr[["Chisq diff"]][2]), dfDiff = unname(lr[["Df diff"]][2]),
        p = unname(lr[["Pr(>Chisq)"]][2]), method = as.character(attr(lr, "method") %||% "standard")
      )
    )
  })
}

#' Score tests of the candidate parameters of one step (those the step held equal and the user has not freed),
#' largest first. Parameters held equal through shared labels (`==` constraints) get lavTestScore's test of
#' releasing all of a parameter's constraints at once (df = groups - 1; the scaled statistic where lavaan has one).
#' Parameters fixed to the same value in every group (an ordinal item's latent intercept, 0, under Wu & Estabrook's
#' scalar model; a residual variance, 1, under the theta parameterisation) have no constraint to release: their
#' score test is the modification index of freeing them in a group after the first (modindices; the largest over
#' the groups, 1 df, not scaled).
ps_guided_candidates <- function(fit, kind, iv, fv, freed) {
  pt <- lavaan::parTable(fit)
  rows <- switch(kind,
    loading = pt$op == "=~" & pt$rhs %in% iv,
    threshold = pt$op == "|" & pt$lhs %in% iv,
    intercept = pt$op == "~1" & pt$lhs %in% iv,
    residual = pt$op == "~~" & pt$lhs == pt$rhs & pt$lhs %in% iv
  )
  keys <- unique(paste(pt$lhs[rows], pt$op[rows], pt$rhs[rows], sep = "\r"))
  eq <- pt[pt$op == "==", ]
  groups <- max(pt$group)
  out <- list()
  mi <- NULL
  for (key in keys) {
    if (key %in% freed) next
    # (the key's last field may be empty: an intercept's rhs)
    p <- c(strsplit(key, "\r", fixed = TRUE)[[1]], "")[1:3]
    at <- pt$lhs == p[1] & pt$op == p[2] & pt$rhs == p[3] & pt$group > 0
    labels <- pt$plabel[at]
    release <- which(eq$lhs %in% labels | eq$rhs %in% labels)
    if (length(release)) {
      t <- lavaan::lavTestScore(fit, release = release, univariate = FALSE, cumulative = FALSE, epc = FALSE)$test
      row <- if ("score.scaled" %in% t$test && !is.na(t$X2[t$test == "score.scaled"])) "score.scaled" else "score"
      x2 <- t$X2[t$test == row]
      df <- t$df[t$test == row]
      how <- if (row == "score.scaled") "score.scaled" else "score"
    } else if (all(pt$free[at] == 0) && length(unique(pt$ustart[at])) == 1) {
      if (is.null(mi)) {
        mi <- suppressWarnings(lavaan::modindices(fit, free.remove = FALSE, sort. = FALSE, minimum.value = 0))
      }
      m <- mi[mi$lhs == p[1] & mi$op == p[2] & mi$rhs == p[3] & mi$group > 1, ]
      if (!nrow(m)) next
      x2 <- max(m$mi)
      df <- 1
      how <- "mi"
    } else {
      next
    }
    out[[length(out) + 1]] <- list(lhs = p[1], op = p[2], rhs = p[3], x2 = x2, df = df,
      p = stats::pchisq(x2, df, lower.tail = FALSE), test = how)
  }
  if (!length(out)) return(list())
  out[order(-vapply(out, function(x) x$x2, 0))]
}

#' Guided measurement invariance across the groups of a column (the diagram's factors as a CFA): configural, then
#' (ordinal indicators) equal thresholds as Wu & Estabrook (2016) propose, equal loadings (metric), equal intercepts
#' (scalar; for ordinal indicators the latent responses' intercepts), optionally equal residual variances (strict),
#' each model written by semTools::measEq.syntax (ID.fac = "std.lv", ID.cat = "Wu.Estabrook.2016": each factor
#' standardised in the first group, its means and variances freed in the others as the constraints identify them)
#' and fitted by lavaan::cfa as semTools' help recommends; successive steps compared by lavTestLRT (its default
#' method: scaled-and-shifted, Satorra 2000, for WLSMV; Satorra-Bentler 2001 for MLR). Parameters the user frees at a
#' step stay free in the later steps (partial invariance). Per step: score tests of the step's constraints (ranked);
#' under (partial) scalar invariance the factors' mean differences (z and Wald tests) and, for continuous items with
#' freed loadings or intercepts, dMACS (Nye & Drasgow 2011). Binary items: Wu & Estabrook show that their
#' thresholds and intercepts cannot be told apart, and with equal intercepts their scale (delta) or residual
#' variance (theta) is not identified either, so in the scalar and strict models it is held at 1 in every group.
ps_guided_invariance <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  group <- req$group
  if (!(is.character(group) && length(group) == 1 && nzchar(group))) stop("Choose a grouping column.")
  f <- ps_inv_factors(req, group)
  if (group %in% unlist(f$inds)) stop("The grouping column is an indicator of a chosen factor.")
  all_items <- unlist(f$inds)
  ordered <- as.character(unlist(req$ordered))
  if (length(setdiff(ordered, all_items))) stop("An ordinal variable in the request is not an indicator of the factors.")
  ov <- unname(f$fr$v[ordered])
  ordinal <- length(ov) > 0
  est <- req$estimator %||% if (ordinal) "WLSMV" else "ML"
  # Residual covariances between indicators, free in every group (Brown 2015, ch. 7: M1 WITH M2)
  rc <- req$residualCovariances %||% list()
  # (pairs arrive as a two-column matrix from the JSON)
  if (is.matrix(rc)) rc <- lapply(seq_len(nrow(rc)), function(i) rc[i, ])
  if (length(rc) > 50) stop("Too many residual covariances in the request.")
  rc_lines <- unique(vapply(rc, function(p) {
    p <- as.character(unlist(p))
    if (length(p) != 2 || !all(p %in% all_items) || p[1] == p[2]) {
      stop("A residual covariance in the request is not between two different indicators of the factors.")
    }
    sprintf("  %s ~~ %s", f$fr$v[[p[1]]], f$fr$v[[p[2]]])
  }, ""))
  f$lines <- c(f$lines, rc_lines)
  # The Wishart likelihood: chi-square (N - 1) F, as LISREL, EQS and Brown (2015) report it
  if (!is.null(req$likelihood) && !identical(req$likelihood, "wishart")) stop("Invalid likelihood in the request.")
  wishart <- identical(req$likelihood, "wishart")
  # Population heterogeneity (Brown 2015, ch. 7): equal factor variances, then equal latent means, on the scalar model
  hetero <- isTRUE(req$heterogeneity)
  if (ordinal && !identical(est, "WLSMV")) stop("Ordinal indicators are estimated with WLSMV.")
  if (!ordinal && !est %in% c("ML", "MLR")) stop("Continuous indicators use the ML or MLR estimator.")
  if (wishart && !identical(est, "ML")) stop("The Wishart likelihood (N - 1) applies to the ML estimator.")
  missing <- req$missing %||% "casewise"
  if (ordinal && !missing %in% c("casewise", "pairwise")) {
    stop("With ordinal indicators (WLSMV) choose casewise or pairwise deletion for the missing values.")
  }
  if (!missing %in% c("casewise", names(PS_LAVAAN_MISSING))) stop("Invalid missing-data option in the request.")
  param <- req$parameterization %||% "delta"
  if (!param %in% c("delta", "theta")) stop("Invalid parameterization in the request.")
  if (!ordinal && param == "theta") stop("The theta parameterization applies to ordinal indicators.")
  strict <- isTRUE(req$strict)
  if (ordinal && strict && param == "delta") {
    stop("Equal residual variances of ordinal items can be tested only with the theta parameterization (semTools).")
  }
  steps <- c("configural", if (ordinal) "thresholds", "metric", "scalar", if (strict) "strict")
  equal <- list(
    configural = character(0),
    thresholds = "thresholds",
    metric = c(if (ordinal) "thresholds", "loadings"),
    scalar = c(if (ordinal) "thresholds", "loadings", "intercepts"),
    strict = c(if (ordinal) "thresholds", "loadings", "intercepts", "residuals")
  )
  kind_of <- c(thresholds = "threshold", metric = "loading", scalar = "intercept", strict = "residual")
  gv <- unname(f$fr$v[group])
  data <- f$fr$data
  categories <- vapply(ov, function(v) length(unique(stats::na.omit(data[[v]]))), 0)
  binary <- ov[categories == 2]
  # Parameters freed by the user: from their step on (validated against the factors, items and categories).
  free <- req$free %||% list()
  if (length(free) > 200) stop("Too many freed parameters in the request.")
  partial <- setNames(lapply(steps, function(s) character(0)), steps)
  freed_keys <- setNames(lapply(steps, function(s) character(0)), steps)
  for (x in free) {
    s <- x$step
    if (!(is.character(s) && length(s) == 1 && s %in% steps[-1])) stop("Invalid step of a freed parameter.")
    if (!identical(x$kind, kind_of[[s]])) stop("A freed parameter does not belong to its step.")
    item <- x$item
    if (!(is.character(item) && length(item) == 1 && item %in% all_items)) stop("A freed parameter's item is not an indicator.")
    iv <- unname(f$fr$v[item])
    if (x$kind == "loading") {
      k <- match(x$factor, f$names)
      if (is.na(k) || !item %in% f$inds[[k]]) stop("A freed loading's item is not an indicator of its factor.")
      lhs <- f$fv[k]
      op <- "=~"
      rhs <- iv
    } else if (x$kind == "threshold") {
      th <- x$threshold
      if (!iv %in% ov) stop("A freed threshold belongs to an item that is not ordinal.")
      ok <- is.numeric(th) && length(th) == 1 && th == round(th) && th >= 1 && th < categories[[iv]]
      if (!ok) stop("Invalid threshold of a freed parameter.")
      lhs <- iv
      op <- "|"
      rhs <- paste0("t", th)
    } else if (x$kind == "intercept") {
      lhs <- iv
      op <- "~1"
      rhs <- ""
    } else {
      lhs <- iv
      op <- "~~"
      rhs <- iv
    }
    text <- switch(op, "~1" = paste(lhs, "~ 1"), paste(lhs, op, rhs))
    later <- steps[match(s, steps):length(steps)]
    for (l in later) {
      partial[[l]] <- unique(c(partial[[l]], text))
      freed_keys[[l]] <- unique(c(freed_keys[[l]], paste(lhs, op, rhs, sep = "\r")))
    }
  }
  q <- function(x) if (length(x)) ps_q(x) else "\"\""
  common <- sprintf(
    "group = \"%s\"%s",
    gv,
    if (ordinal) sprintf(", ordered = ordered, parameterization = \"%s\"", param) else ", meanstructure = TRUE"
  )
  fit_args <- sprintf(
    "%s, estimator = \"%s\"%s%s", common, est, ps_lavaan_missing(missing),
    if (wishart) ", likelihood = \"wishart\"" else ""
  )
  binary_fix <- if (length(binary)) {
    op <- if (param == "theta") "~~" else "~*~"
    c(
      "# Binary items: with equal thresholds and intercepts their scale is not identified (Wu & Estabrook 2016),",
      sprintf("# so it stays 1 in every group (%s)", if (param == "theta") "the residual variance, theta" else "the scale factor, delta"),
      sprintf("binary <- %s", ps_q(binary)),
      sprintf("n_groups <- length(unique(data$%s))", gv),
      "hold_binary <- function(syntax) {",
      "  lines <- strsplit(syntax, \"\\n\", fixed = TRUE)[[1]]",
      "  ones <- paste0(\"c(\", paste(rep(\"1\", n_groups), collapse = \", \"), \")\")",
      "  for (u in binary) {",
      sprintf("    head <- paste0(u, \" %s c(\")", op),
      "    at <- which(startsWith(lines, head) & grepl(paste0(\")*\", u), lines, fixed = TRUE))",
      "    rest <- substring(lines[at], regexpr(\")*\", lines[at], fixed = TRUE) + 1)",
      sprintf("    lines[at] <- paste0(u, \" %s \", ones, rest)", op),
      "  }",
      "  paste(lines, collapse = \"\\n\")",
      "}"
    )
  }
  body <- c(
    "suppressPackageStartupMessages({ library(lavaan); library(semTools) })",
    ps_cb_missing_code(missing),
    sprintf("data <- data[!is.na(data$%s), , drop = FALSE]  # (cases without a group are left out)", gv),
    "model <- '", f$lines, "'",
    if (ordinal) sprintf("ordered <- %s", ps_q(ov)),
    binary_fix,
    "# Each step holds more parameters equal across groups than the one before; parameters freed at a step",
    "# (partial invariance) stay free in the later ones",
    "equal <- list(",
    paste0("  ", steps, " = ", vapply(steps, function(s) q(equal[[s]]), ""), c(rep(",", length(steps) - 1), "")),
    ")",
    "partial <- list(",
    paste0("  ", steps, " = ", vapply(steps, function(s) q(partial[[s]]), ""), c(rep(",", length(steps) - 1), "")),
    ")",
    "syntax <- list()",
    "fits <- list()",
    "for (s in names(equal)) {",
    "  # the model syntax by semTools (factor standardised in the first group; Wu & Estabrook 2016 for ordinal items)",
    sprintf(
      "  ms <- measEq.syntax(configural.model = model, data = data, %s, ID.fac = \"std.lv\", ID.cat = \"Wu.Estabrook.2016\", group.equal = equal[[s]], group.partial = partial[[s]])",
      common
    ),
    "  syntax[[s]] <- as.character(ms)",
    if (length(binary)) "  if (\"intercepts\" %in% equal[[s]]) syntax[[s]] <- hold_binary(syntax[[s]])",
    "  # fitted in a separate step, as semTools' help recommends",
    sprintf("  fits[[s]] <- cfa(syntax[[s]], data = data, %s)", fit_args),
    "}",
    "# Difference tests between successive steps (lavTestLRT's default method for the estimator)",
    "converged <- sapply(fits, lavInspect, what = \"converged\")",
    "lrt <- list()",
    "for (i in seq_along(fits)[-1]) {",
    "  if (!converged[i] || !converged[i - 1]) next",
    "  # (binary and three-category items: equal thresholds alone are equivalent to the configural model, same df)",
    "  if (fitMeasures(fits[[i]], \"df\") == fitMeasures(fits[[i - 1]], \"df\")) next",
    "  lrt[[names(fits)[i]]] <- lavTestLRT(fits[[i - 1]], fits[[i]])",
    "}",
    if (hetero) {
      c(
        "# Population heterogeneity (Brown 2015, ch. 7): the factor variances held equal on top of the (partial) scalar",
        "# model, then the latent means too, each tested against the model before",
        "hetero <- list(variances = c(equal$scalar, \"lv.variances\"), means = c(equal$scalar, \"lv.variances\", \"means\"))",
        "hfits <- list()",
        "for (s in names(hetero)) {",
        sprintf(
          "  ms <- measEq.syntax(configural.model = model, data = data, %s, ID.fac = \"std.lv\", ID.cat = \"Wu.Estabrook.2016\", group.equal = hetero[[s]], group.partial = partial$scalar)",
          common
        ),
        if (length(binary)) "  hs <- hold_binary(as.character(ms))" else "  hs <- as.character(ms)",
        sprintf("  hfits[[s]] <- cfa(hs, data = data, %s)", fit_args),
        "}",
        "hlrt <- list(",
        "  variances = lavTestLRT(fits$scalar, hfits$variances),",
        "  means = lavTestLRT(hfits$variances, hfits$means)",
        ")"
      )
    }
  )
  if (export) {
    report <- c(
      "lrt",
      "sapply(fits[converged], fitMeasures, fit.measures = c(\"chisq.scaled\", \"df\", \"cfi.robust\", \"rmsea.robust\", \"cfi\", \"rmsea\", \"srmr\"))",
      "# Score tests of the constraints of a step (here the last), e.g. releasing each one:",
      "lavTestScore(fits[[length(fits)]])",
      "# Latent mean differences under scalar invariance (the first group's means are 0, its variances 1)",
      "subset(parameterEstimates(fits$scalar), op == \"~1\" & lhs %in% lavNames(fits$scalar, \"lv\"))",
      "# Wald test that a factor's means in the later groups are all 0 (their labels in the syntax: alpha.k.g2, ...)",
      "lavTestWald(fits$scalar, constraints = \"alpha.1.g2 == 0\")",
      "cat(syntax$scalar)"
    )
    return(ps_script(
      "Guided measurement invariance (semTools::measEq.syntax, lavaan)", c("lavaan", "semTools"),
      list(data = data), body, report
    ))
  }
  env <- ps_run(body, list(data = data))
  fits <- env$fits
  back <- f$back
  nm <- function(x) unname(ps_back(x, back))
  groups <- as.character(lavaan::lavInspect(fits[[1]], "group.label"))
  if (length(groups) < 2) stop("The grouping column has one group: invariance compares two or more.")
  converged <- vapply(fits, function(x) isTRUE(lavaan::lavInspect(x, "converged")), TRUE)
  fms <- ps_guided_fits(fits[converged])
  out_steps <- lapply(seq_along(steps), function(i) {
    s <- steps[i]
    fit <- fits[[s]]
    res <- list(step = s, converged = converged[[s]], syntax = env$syntax[[s]], freed = I(partial[[s]]))
    if (!converged[[s]]) return(res)
    fm <- fms[[s]]
    res <- c(res, fm)
    if (i > 1 && converged[[i - 1]]) {
      prev <- fms[[steps[i - 1]]]
      lr <- env$lrt[[s]]
      res$cfiChange <- fm$cfi - prev$cfi
      res$rmseaChange <- fm$rmsea - prev$rmsea
      res$srmrChange <- fm$srmr - prev$srmr
      if (is.null(lr)) {
        res$equivalent <- TRUE
      } else {
        res$chisqDiff <- unname(lr[["Chisq diff"]][2])
        res$dfDiff <- unname(lr[["Df diff"]][2])
        res$p <- unname(lr[["Pr(>Chisq)"]][2])
        res$method <- as.character(attr(lr, "method") %||% "standard")
      }
      # (no candidates where the step is not a test: equivalent to the step before)
      cands <- if (isTRUE(res$equivalent)) list() else {
        ps_guided_candidates(fit, kind_of[[s]], unlist(f$iv), f$fv, freed_keys[[s]])
      }
      res$candidates <- lapply(cands, function(x) {
        item <- if (x$op == "=~") x$rhs else x$lhs
        c(
          list(kind = kind_of[[s]], item = nm(item), x2 = x$x2, df = x$df, p = x$p, test = x$test),
          if (x$op == "=~") list(factor = nm(x$lhs)),
          if (x$op == "|") list(threshold = as.integer(sub("^t", "", x$rhs)))
        )
      })
    }
    res
  })
  # Latent means under (partial) scalar invariance: the first group's are 0 (variances 1), the others' differences
  # from it in its SD units; a Wald test per factor that all of them are 0.
  means <- list()
  wald <- list()
  sc <- fits$scalar
  if (isTRUE(lavaan::lavInspect(sc, "converged"))) {
    pe <- lavaan::parameterEstimates(sc)
    for (k in seq_along(f$fv)) {
      lv <- f$fv[k]
      m <- pe[pe$op == "~1" & pe$lhs == lv & pe$group > 1, ]
      v <- pe[pe$op == "~~" & pe$lhs == lv & pe$rhs == lv & pe$group > 1, ]
      for (j in seq_len(nrow(m))) {
        vj <- v[v$group == m$group[j], ]
        means[[length(means) + 1]] <- list(
          factor = f$names[k], group = groups[m$group[j]], est = m$est[j], se = m$se[j], z = m$z[j],
          p = m$pvalue[j], lo = m$ci.lower[j], hi = m$ci.upper[j], variance = vj$est, varianceSe = vj$se
        )
      }
      labs <- m$label[nzchar(m$label)]
      if (length(labs) == nrow(m) && nrow(m)) {
        w <- ps_try(
          lavaan::lavTestWald(sc, constraints = paste(sprintf("%s == 0", labs), collapse = "\n")),
          "Wald test of the latent means (lavaan::lavTestWald)"
        )
        if (!is.null(w)) wald[[length(wald) + 1]] <- list(factor = f$names[k], x2 = w$stat, df = w$df, p = w$p.value)
      }
    }
  }
  # dMACS (Nye & Drasgow 2011) of continuous items whose loading or intercept is freed, from the scalar model:
  # for eta ~ N(kappa_F, phi_F) in the focal group, E[(d_nu + d_lambda eta)^2] = (d_nu + d_lambda kappa_F)^2 +
  # d_lambda^2 phi_F in closed form (the dMACS card integrates the same numerically); SD pooled within the two groups.
  dmacs <- list()
  if (!ordinal && isTRUE(lavaan::lavInspect(sc, "converged"))) {
    pars <- lavaan::lavInspect(sc, "est")
    kappa <- lavaan::lavInspect(sc, "mean.lv")
    phi <- lavaan::lavInspect(sc, "cov.lv")
    obs <- lavaan::lavInspect(sc, "data")
    flagged <- unique(unlist(lapply(free, function(x) if (x$kind %in% c("loading", "intercept")) x$item)))
    for (item in flagged) {
      iv <- unname(f$fr$v[item])
      k <- which(vapply(f$inds, function(x) item %in% x, TRUE))[1]
      lv <- f$fv[k]
      for (g in seq_along(groups)[-1]) {
        lR <- pars[[1]]$lambda[iv, lv]
        lF <- pars[[g]]$lambda[iv, lv]
        dnu <- pars[[g]]$nu[iv, 1] - pars[[1]]$nu[iv, 1]
        dl <- lF - lR
        xr <- obs[[1]][, iv]
        xf <- obs[[g]][, iv]
        nr <- sum(!is.na(xr))
        nf <- sum(!is.na(xf))
        sd <- sqrt(((nr - 1) * stats::var(xr, na.rm = TRUE) + (nf - 1) * stats::var(xf, na.rm = TRUE)) / (nr + nf - 2))
        mean_diff <- dnu + dl * kappa[[g]][[lv]]
        dmacs[[length(dmacs) + 1]] <- list(
          focal = groups[g], factor = f$names[k], item = item, lambdaRef = lR, lambdaFocal = lF,
          nuRef = pars[[1]]$nu[iv, 1], nuFocal = pars[[g]]$nu[iv, 1], sd = sd,
          dmacs = sqrt(mean_diff^2 + dl^2 * phi[[g]][lv, lv]) / sd, signed = mean_diff / sd
        )
      }
    }
  }
  ps_json(list(
    ordinal = ordinal, binary = I(nm(binary)), parameterization = param, estimator = est,
    groups = I(groups), n = I(unname(as.numeric(lavaan::lavInspect(fits[[1]], "nobs")))),
    factors = lapply(seq_along(f$names), function(k) list(name = f$names[k], indicators = I(f$inds[[k]]))),
    steps = out_steps, means = means, wald = wald, dmacs = dmacs,
    heterogeneity = if (hetero) ps_guided_hetero(env, fits$scalar), wishart = wishart,
    warnings = env$.warnings, engine = ps_engine("semTools", lavaan = "lavaan")
  ))
}
