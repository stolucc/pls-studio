# Necessary condition analysis (Dul 2016; Dul, van der Laan & Kuik 2020):
# is X necessary (but not sufficient) for Y? Ceiling lines over the scatter
# (CE-FDH, a step function; CR-FDH, a regression through its corner points),
# the effect size d = ceiling zone / scope, an approximate permutation test,
# and the bottleneck table. The NCA package cannot be loaded in the browser's
# R (its dependency RSQLite is not built for WebAssembly), so its computations
# for these ceilings are written out here, as in NCA, and checked against NCA
# in desktop R. Default corner (upper left), empirical scope.

PS_NCA_FUNCTIONS <- c(
  "# CE-FDH corner points (peers), as NCA's p_peers: the cases sorted by x, then y; moving right, every case higher",
  "# than the last peer is one, replacing peers at practically the same x; a case equal to the last peer is kept too",
  "# (tied cases count once each in the CR-FDH regression).",
  "nca_equal <- function(a, b) abs(a - b) <= min(abs(a), abs(b)) / 1e6",
  "nca_peers <- function(x, y) {",
  "  o <- order(x, y); xs <- x[o]; ys <- y[o]",
  "  px <- xs[1]; py <- ys[1]",
  "  for (i in seq_along(xs)[-1]) {",
  "    k <- length(px)",
  "    x_eq <- nca_equal(px[k], xs[i]); y_eq <- nca_equal(py[k], ys[i])",
  "    if (!(ys[i] > py[k] || (x_eq && y_eq))) next",
  "    while (k > 0 && x_eq && !y_eq) {",
  "      px <- px[-k]; py <- py[-k]; k <- k - 1",
  "      if (k > 0) { x_eq <- nca_equal(px[k], xs[i]); y_eq <- nca_equal(py[k], ys[i]) }",
  "    }",
  "    px <- c(px, xs[i]); py <- c(py, ys[i])",
  "  }",
  "  cbind(X = px, Y = py)",
  "}",
  "# Area above a line y = a + b x inside the scope s (upper-left corner), as NCA's p_ceiling.",
  "nca_area_above <- function(a, b, s) {",
  "  if (is.na(b) || b < 0) return(NaN)",
  "  pl <- c(s[1], b * s[1] + a); pr <- c(s[2], b * s[2] + a)",
  "  if (pl[2] > s[4] && pr[2] > s[4]) return(NaN)",
  "  if (pl[2] < s[3] && pr[2] < s[3]) return((s[2] - s[1]) * (s[4] - s[3]))",
  "  if (b == 0) return((s[2] - s[1]) * (s[4] - a))",
  "  if (pl[2] < s[3]) pl <- c((s[3] - a) / b, s[3])",
  "  if (pr[2] > s[4]) pr <- c((s[4] - a) / b, s[4])",
  "  0.5 * (pr[1] - pl[1]) * (pr[2] - pl[2]) + (s[2] - s[1]) * (s[4] - pr[2]) + (pl[1] - s[1]) * (s[4] - s[3]) - (pl[1] - s[1]) * (s[4] - pr[2])",
  "}",
  "# The scope: empirical (the data's minima and maxima), or a theoretical one widened to include every case, as NCA.",
  "nca_scope <- function(x, y, theo = NULL) {",
  "  emp <- c(min(x), max(x), min(y), max(y))",
  "  if (is.null(theo)) return(list(emp = emp, theo = emp))",
  "  list(emp = emp, theo = c(min(emp[1], theo[1:2]), max(emp[2], theo[1:2]), min(emp[3], theo[3:4]), max(emp[4], theo[3:4])))",
  "}",
  "# The part of a theoretical scope outside the empirical one that lies in the empty upper-left zone (NCA's",
  "# p_scope_ceiling): the strip left of the data and the strip above it.",
  "nca_scope_zone <- function(emp, theo) {",
  "  if (identical(emp, theo)) return(0)",
  "  x1 <- emp[1] - theo[1]; y2 <- theo[4] - emp[4]",
  "  x1 * (theo[4] - theo[3]) + (theo[2] - theo[1]) * y2 - x1 * y2",
  "}",
  "# C-LP, as NCA's p_nca_c_lp: the straight line on or above every peer (CE-FDH corner point, ties included) that",
  "# minimises the sum of its heights over the peers, its slope at least 0 (NCA solves this linear programme with",
  "# lpSolve, whose compiled code does not run in the browser's R). That sum is the number of peers times the line's",
  "# height at the peers' mean X, so the optimum is the edge of the peers' upper convex hull above that mean. When the",
  "# mean falls exactly on a hull corner every line through it is optimal: this takes the edge to its left (the",
  "# steeper), as lpSolve mostly does; NCA's choice there can be the other edge.",
  "nca_clp <- function(p) {",
  "  u <- unique(p); u <- u[order(u[, 1], u[, 2]), , drop = FALSE]",
  "  h <- integer(0)",
  "  for (i in seq_len(nrow(u))) {",
  "    while (length(h) >= 2) {",
  "      a <- u[h[length(h) - 1], ]; b <- u[h[length(h)], ]",
  "      if ((b[1] - a[1]) * (u[i, 2] - a[2]) - (b[2] - a[2]) * (u[i, 1] - a[1]) >= 0) h <- h[-length(h)] else break",
  "    }",
  "    h <- c(h, i)",
  "  }",
  "  v <- u[h, , drop = FALSE]; xm <- mean(p[, 1])",
  "  k <- max(which(v[-nrow(v), 1] < xm - 1e-9 * max(1, abs(xm))))",
  "  b <- (v[k + 1, 2] - v[k, 2]) / (v[k + 1, 1] - v[k, 1])",
  "  c(intercept = unname(v[k, 2] - b * v[k, 1]), slope = unname(b))",
  "}",
  "# Effect sizes of the three ceilings for one X and Y (complete pairs), in the scope (empirical or theoretical).",
  "nca_one <- function(x, y, theo = NULL) {",
  "  sc <- nca_scope(x, y, theo); s <- sc$theo; area <- (s[2] - s[1]) * (s[4] - s[3])",
  "  p <- nca_peers(x, y)",
  "  zone <- nca_scope_zone(sc$emp, s)",
  "  ce <- zone + if (nrow(p) > 1) sum((p[-1, 1] - sc$emp[1]) * (p[-1, 2] - p[-nrow(p), 2])) else 0",
  "  # (CR-FDH: OLS through the peers, tied ones included, once there are two distinct peers, as NCA's p_nca_cr_fdh;",
  "  # C-LP: the hull edge above the peers' mean x; a single distinct peer: no line, effect size 0)",
  "  if (nrow(unique(p)) > 1) {",
  "    f <- coef(lm(p[, 2] ~ p[, 1])); a <- unname(f[1]); b <- unname(f[2]); cr <- nca_area_above(a, b, s)",
  "    above <- if (is.na(b) || b < 0) NaN else sum(y - (b * x + a) > 1e-7)",
  "    l <- nca_clp(p); lp <- nca_area_above(l[[1]], l[[2]], s)",
  "  } else { a <- NA; b <- NA; cr <- 0; above <- 0; l <- c(intercept = NA, slope = NA); lp <- 0 }",
  "  list(scope = s, empirical = sc$emp, area = area, peers = p, ce = ce / area, cr = cr / area, lp = lp / area,",
  "    intercept = a, slope = b, above = above, lp_intercept = unname(l[1]), lp_slope = unname(l[2]))",
  "}",
  "# Approximate permutation test (Dul et al. 2020), with NCA's samples: sample i drawn after set.seed(i), duplicates replaced.",
  "nca_samples <- function(h, rep) {",
  "  s <- lapply(seq_len(rep), function(i) { set.seed(i); sample(1:h, h, replace = FALSE) })",
  "  if (rep <= 720) { while (length(unique(s)) < rep) { set.seed(length(s)); s[[length(s) + 1]] <- sample(1:h, h, replace = FALSE) }; s <- unique(s) }",
  "  s",
  "}",
  "# p = (b + 1) / (R + 1), b the permuted effect sizes at least as large as the observed one (Phipson & Smyth 2010,",
  "# as NCA 5 counts it): the observed data are one of the arrangements, so p is never 0 and the test keeps its level.",
  "nca_p <- function(obs, sims) (sum(!(sims < obs)) + 1) / (length(sims) + 1)",
  "# The Y levels of the bottleneck table, as NCA's p_mp_mpy: 'percentage.range', 'percentage.max', 'actual' or",
  "# 'percentile' of Y (all its observed values; the theoretical scope's Y range when one is given); steps: a number",
  "# of equal steps, or two or more levels (in Y's units for 'actual', else percentages), those outside the scope",
  "# dropped. label: the level as the table shows it; value: Y there.",
  "nca_levels <- function(yall, theo, unit, steps) {",
  "  low <- min(yall, theo[3], na.rm = TRUE); high <- max(yall, theo[4], na.rm = TRUE)",
  "  if (unit == 'percentage.max') low <- 0",
  "  keep <- function(v, lo, hi) {",
  "    v <- sort(v)",
  "    if (any(v < lo) || any(v > hi)) warning('Bottleneck: some steps outside the scope were left out', call. = FALSE)",
  "    v[v >= lo & v <= hi]",
  "  }",
  "  if (unit == 'actual') {",
  "    value <- if (length(steps) > 1) keep(steps, low, high) else seq(low, high, by = (high - low) / steps)",
  "    return(list(label = value, value = value))",
  "  }",
  "  probs <- if (length(steps) > 1) keep(steps, 0, 100) / 100 else seq(0, 1, length.out = steps + 1)",
  "  value <- if (unit == 'percentile') unname(quantile(yall, probs, na.rm = TRUE)) else low + probs * (high - low)",
  "  list(label = 100 * probs, value = value)",
  "}",
  "# X needed at each Y level, for one ceiling, as NCA's p_bottleneck(_ce): below the scope's minimum X, not necessary",
  "# (NN); beyond its maximum, not reachable (NA); else in the X unit: 'percentage.range' or 'percentage.max' of the",
  "# scope, 'actual', or 'percentile' (the share of cases below it; 0 is NN). cases: the number of cases below it.",
  "# (A straight line through the top-right corner point needs X at its maximum there: NCA's lpSolve line can land a",
  "# rounding error beyond it and print NA; this exact line gives X max.)",
  "nca_needed <- function(r, x, level, ceiling, unit) {",
  "  s <- r$scope; eps <- 1e-10",
  "  if (ceiling == 'ce') {",
  "    mpx <- vapply(level, function(v) { k <- which(r$peers[, 2] > v - eps)[1]; if (is.na(k)) NA_real_ else r$peers[k, 1] }, 0)",
  "  } else {",
  "    a <- if (ceiling == 'cr') r$intercept else r$lp_intercept; b <- if (ceiling == 'cr') r$slope else r$lp_slope",
  "    mpx <- if (is.na(a) || is.na(b)) rep(Inf, length(level)) else (level - a) / b",
  "  }",
  "  below <- function(m) ecdf(sort(x))(m - eps) * length(x)",
  "  cases <- if (ceiling == 'ce') below(mpx) else NULL",
  "  mpx[!is.na(mpx) & mpx < s[1] + eps] <- -Inf",
  "  mpx[!is.na(mpx) & mpx > s[2]] <- NA",
  "  if (is.null(cases)) cases <- below(mpx)",
  "  out <- switch(unit,",
  "    percentage.range = 100 * (mpx - s[1]) / (s[2] - s[1]),",
  "    percentage.max = 100 * mpx / s[2],",
  "    actual = mpx,",
  "    percentile = { q <- 100 * ecdf(sort(x))(mpx - eps); q[!is.na(q) & q == 0] <- Inf; q }",
  "  )",
  "  list(value = out, cases = cases)",
  "}"
)

# Robustness checks (Dul 2026, ch. 4; SmartPLS 4.1.1.8): potential outliers as
# NCA 5's nca_outliers() finds them with k = 1, i.e. single cases whose removal
# changes the effect size of a ceiling by at least 0.01 %.
PS_NCA_OUTLIER_FUNCTIONS <- c(
  "# Candidate cases (positions in x, y): the corner points (peers) in their order,",
  "# then a case that alone takes the minimum or maximum of X or Y (the scope).",
  "nca_candidates <- function(x, y, r) {",
  "  peers <- unlist(lapply(seq_len(nrow(r$peers)), function(j) {",
  "    which(x == r$peers[j, 1] & y == r$peers[j, 2])",
  "  }))",
  "  edges <- list(x == min(x), x == max(x), y == min(y), y == max(y))",
  "  alone <- unlist(lapply(edges, function(v) if (sum(v) == 1) which(v)))",
  "  unique(c(peers, alone))",
  "}",
  "# Potential outliers of one ceiling ('ce', 'cr' or 'lp'), ordered as nca_outliers().",
  "nca_outliers_one <- function(x, y, r, ceiling, theo = NULL) {",
  "  d0 <- r[[ceiling]]",
  "  rows <- lapply(nca_candidates(x, y, r), function(i) {",
  "    q <- nca_one(x[-i], y[-i], theo)",
  "    d1 <- q[[ceiling]]",
  "    change <- if (is.na(d1)) 0 else d1 - d0",
  "    # (NCA: a change from a zero effect size is 0 % or infinite)",
  "    if (d0 < 1e-10) {",
  "      percent <- if (change < 1e-10) 0 else Inf",
  "    } else {",
  "      percent <- 100 * change / d0",
  "    }",
  "    if (round(abs(percent), 2) < 0.01) return(NULL)",
  "    data.frame(",
  "      at = i,",
  "      d = d1,",
  "      change = change,",
  "      percent = percent,",
  "      ceiling = any(x[i] == r$peers[, 1] & y[i] == r$peers[, 2]),",
  "      scope = !all(c(q$area, q$scope) == c(r$area, r$scope))",
  "    )",
  "  })",
  "  out <- do.call(rbind, rows)",
  "  if (is.null(out)) return(NULL)",
  "  out[order(-abs(out$percent), -abs(out$change)), ]",
  "}",
  "# Effect sizes and p-values of the three ceilings with case i removed.",
  "nca_without <- function(x, y, i, rep, theo = NULL) {",
  "  q <- nca_one(x[-i], y[-i], theo)",
  "  out <- c(n = length(x) - 1, ce_fdh = q$ce, cr_fdh = q$cr, c_lp = q$lp, p_ce_fdh = NA, p_cr_fdh = NA, p_c_lp = NA)",
  "  if (rep > 0) {",
  "    sims <- lapply(nca_samples(length(x) - 1, rep), function(sm) {",
  "      s <- nca_one(x[-i], y[-i][sm], theo)",
  "      c(s$ce, s$cr, s$lp)",
  "    })",
  "    sims <- do.call(rbind, sims)",
  "    out[\"p_ce_fdh\"] <- nca_p(q$ce, sims[, 1][!is.na(sims[, 1])])",
  "    out[\"p_cr_fdh\"] <- nca_p(q$cr, sims[, 2][!is.na(sims[, 2])])",
  "    out[\"p_c_lp\"] <- nca_p(q$lp, sims[, 3][!is.na(sims[, 3])])",
  "  }",
  "  out",
  "}"
)

PS_NCA_UNITS <- c("percentage.range", "percentage.max", "actual", "percentile")

#' The request's NCA options, checked: the theoretical scope (NULL: empirical), the bottleneck table's X and Y
#' units and steps, and the data rows to leave out.
ps_nca_options <- function(req) {
  scope <- req$scope
  if (!is.null(scope)) {
    scope <- as.numeric(unlist(scope))
    if (length(scope) != 4 || anyNA(scope) || !all(is.finite(scope)) || scope[1] >= scope[2] || scope[3] >= scope[4]) {
      stop("The theoretical scope needs four numbers: X minimum < X maximum, Y minimum < Y maximum.")
    }
  }
  unit <- function(v, what) {
    v <- v %||% "percentage.range"
    if (!(is.character(v) && length(v) == 1 && v %in% PS_NCA_UNITS)) stop(sprintf("Invalid bottleneck %s unit.", what))
    v
  }
  steps <- as.numeric(unlist(req$steps %||% 10))
  if (!length(steps) || anyNA(steps) || !all(is.finite(steps))) stop("Invalid bottleneck steps.")
  if (length(steps) == 1 && (steps < 1 || steps > 1000 || steps != round(steps))) {
    stop("The number of bottleneck steps must be a whole number from 1 to 1000.")
  }
  if (length(steps) > 1000) stop("At most 1000 bottleneck levels.")
  exclude <- as.integer(unlist(req$exclude))
  if (anyNA(exclude) || any(exclude < 1)) stop("Invalid rows to leave out.")
  list(scope = scope, bx = unit(req$bottleneckX, "X"), by = unit(req$bottleneckY, "Y"), steps = steps,
    exclude = unique(exclude))
}

ps_nca <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  xs <- unlist(req$x)
  yn <- req$y
  if (!length(xs) || !length(yn) || yn %in% xs) {
    stop("Choose the outcome Y and at least one condition X (different columns).")
  }
  rep <- as.integer(req$permutations %||% 1000)
  if (rep < 0 || rep > 20000) stop("Invalid number of permutations.")
  outliers <- isTRUE(req$outliers)
  o <- ps_nca_options(req)
  fr <- ps_long_frame(req, c(xs, yn))
  v <- fr$v
  X <- unname(v[xs])
  Y <- v[[yn]]
  # The data rows left out (Dul's case selection: a deviant case taken out after inspection); `row` keeps each
  # remaining case's row number in the data.
  row <- seq_len(nrow(fr$data))
  if (length(o$exclude)) {
    if (any(o$exclude > nrow(fr$data))) stop(sprintf("The data have %d rows: a row to leave out is beyond them.", nrow(fr$data)))
    if (length(o$exclude) >= nrow(fr$data) - 1) stop("Leaving out these rows leaves too few cases.")
    fr$data <- fr$data[-o$exclude, , drop = FALSE]
    row <- row[-o$exclude]
  }
  # A condition or outcome with one value (in its complete pairs) has a scope
  # of zero area, so no effect size: say so instead of failing inside.
  for (j in seq_along(X)) {
    ok <- complete.cases(fr$data[, c(X[j], Y)])
    one <- c(
      if (length(unique(fr$data[[X[j]]][ok])) < 2) xs[j],
      if (length(unique(fr$data[[Y]][ok])) < 2) yn
    )
    if (length(one)) {
      stop(sprintf(
        "%s takes a single value in the cases with both %s and %s, so the scope has no area and NCA has no effect size: choose another variable.",
        paste(unique(one), collapse = " and "), xs[j], yn
      ), call. = FALSE)
    }
  }
  steps_r <- if (length(o$steps) > 1) sprintf("c(%s)", paste(format(o$steps, digits = 15), collapse = ", ")) else format(o$steps)
  body <- c(
    PS_NCA_FUNCTIONS,
    if (outliers) PS_NCA_OUTLIER_FUNCTIONS,
    sprintf("conditions <- %s", ps_q(X)),
    if (is.null(o$scope)) {
      "theo <- NULL  # the empirical scope (the data's minima and maxima)"
    } else {
      sprintf("theo <- c(%s)  # the theoretical scope: X min, X max, Y min, Y max", paste(format(o$scope, digits = 15), collapse = ", "))
    },
    sprintf("# The bottleneck table's Y levels (%s of Y) and X unit (%s)", o$by, o$bx),
    sprintf("ylevels <- nca_levels(data[[\"%s\"]], if (is.null(theo)) c(NA, NA, NA, NA) else theo, \"%s\", %s)", Y, o$by, steps_r),
    "res <- lapply(conditions, function(xn) {",
    sprintf("  ok <- complete.cases(data[, c(xn, \"%s\")]); x <- data[[xn]][ok]; y <- data[[\"%s\"]][ok]", Y, Y),
    "  r <- nca_one(x, y, theo)",
    if (rep > 0) {
      c(
        sprintf(
          "  sims <- lapply(nca_samples(length(y), %d), function(sm) { q <- nca_one(x, y[sm], theo); c(q$ce, q$cr, q$lp) })",
          rep
        ),
        "  sims <- do.call(rbind, sims)",
        "  r$p <- c(ce_fdh = nca_p(r$ce, sims[, 1][!is.na(sims[, 1])]), cr_fdh = nca_p(r$cr, sims[, 2][!is.na(sims[, 2])]),",
        "    c_lp = nca_p(r$lp, sims[, 3][!is.na(sims[, 3])]))"
      )
    },
    sprintf(
      "  r$bottleneck <- lapply(c(ce_fdh = \"ce\", cr_fdh = \"cr\", c_lp = \"lp\"), function(k) nca_needed(r, x, ylevels$value, k, \"%s\"))",
      o$bx
    ),
    "  r$n <- length(y); r$x <- x; r$y <- y",
    if (outliers) ps_nca_outlier_lines(rep),
    "  r",
    "})",
    "names(res) <- conditions"
  )
  inputs <- list(data = fr$data)
  report <- c(
    "t(sapply(res, function(r) c(d_ce_fdh = r$ce, d_cr_fdh = r$cr, d_c_lp = r$lp, p = if (is.null(r[[\"p\"]])) NA else r[[\"p\"]])))",
    "lapply(res, function(r) data.frame(y = ylevels$label, lapply(r$bottleneck, `[[`, \"value\"), check.names = FALSE))"
  )
  if (outliers) {
    # (outlier positions `at` count the complete pairs; `rows` maps them to data rows)
    report <- c(report, "lapply(res, `[[`, \"outliers\")", "lapply(res, `[[`, \"without\")")
  }
  if (export) {
    title <- "Necessary condition analysis (as the NCA package)"
    return(ps_script(title, "stats", inputs, body, report))
  }
  env <- ps_run(body, inputs)
  # (bottleneck cells: a number in the X unit, or NCA's "NN" (not necessary) or "NA" (not reachable))
  cell <- function(v) if (is.na(v)) "NA" else if (is.infinite(v)) "NN" else v
  out <- lapply(env$res, function(r) {
    bn <- r$bottleneck
    list(
      n = r$n,
      scope = r$scope,
      empiricalScope = r$empirical,
      ceFdh = r$ce,
      crFdh = r$cr,
      cLp = r$lp,
      intercept = if (is.na(r$intercept)) NULL else r$intercept,
      slope = if (is.na(r$slope)) NULL else r$slope,
      lpIntercept = if (is.na(r$lp_intercept)) NULL else r$lp_intercept,
      lpSlope = if (is.na(r$lp_slope)) NULL else r$lp_slope,
      accuracy = if (is.nan(r$above)) NULL else 100 * (r$n - r$above) / r$n,
      # (r[["p"]]: without permutations there is no p, and r$p would match r$peers by partial name)
      p = if (is.null(r[["p"]])) NULL else as.list(r[["p"]]),
      peers = list(x = unname(r$peers[, 1]), y = unname(r$peers[, 2])),
      points = list(x = utils::head(r$x, 3000), y = utils::head(r$y, 3000)),
      bottleneck = lapply(seq_along(env$ylevels$label), function(i) {
        list(
          y = env$ylevels$label[i],
          ceFdh = cell(bn$ce_fdh$value[i]),
          crFdh = cell(bn$cr_fdh$value[i]),
          cLp = cell(bn$c_lp$value[i]),
          cases = if (o$bx == "percentile") {
            lapply(bn, function(b) if (is.na(b$cases[i])) NULL else b$cases[i])
          }
        )
      }),
      robustness = if (outliers) ps_nca_robustness_json(r, row)
    )
  })
  names(out) <- ps_back(names(env$res), fr$back, FALSE)
  ps_json(list(
    y = yn, permutations = rep, conditions = lapply(names(out), function(k) c(list(x = k), out[[k]])),
    bottleneckX = o$bx, bottleneckY = o$by, theoretical = !is.null(o$scope), excluded = o$exclude,
    warnings = env$.warnings, engine = list(package = "R (as NCA)", version = as.character(getRversion()))
  ))
}

#' Script lines (inside the per-condition loop) for the robustness checks: the
#' potential outliers of the three ceilings, and the effect sizes and p-values
#' without the most influential outlier of each.
ps_nca_outlier_lines <- function(rep) {
  c(
    "  # Row numbers of the cases in the data (complete pairs only)",
    "  r$rows <- which(ok)",
    "  r$outliers <- list(ce_fdh = nca_outliers_one(x, y, r, \"ce\", theo), cr_fdh = nca_outliers_one(x, y, r, \"cr\", theo),",
    "    c_lp = nca_outliers_one(x, y, r, \"lp\", theo))",
    "  top <- unique(unlist(lapply(r$outliers, function(o) if (!is.null(o)) o$at[1])))",
    sprintf("  r$without <- lapply(top, function(i) c(at = i, nca_without(x, y, i, %d, theo)))", rep)
  )
}

#' The robustness results of one condition for the app (positions -> row numbers in the data as given, `row`
#' mapping the rows left after any left out).
ps_nca_robustness_json <- function(r, row) {
  table <- function(o) {
    if (is.null(o)) {
      return(list())
    }
    lapply(seq_len(nrow(o)), function(i) {
      list(
        case = row[r$rows[o$at[i]]],
        d = if (is.na(o$d[i])) NULL else o$d[i],
        change = o$change[i],
        percent = if (is.finite(o$percent[i])) o$percent[i] else NULL,
        ceiling = o$ceiling[i],
        scope = o$scope[i]
      )
    })
  }
  num <- function(v) if (is.na(v)) NULL else unname(v)
  without <- lapply(r$without, function(w) {
    list(
      case = row[r$rows[w[["at"]]]],
      n = w[["n"]],
      ceFdh = num(w[["ce_fdh"]]),
      crFdh = num(w[["cr_fdh"]]),
      cLp = num(w[["c_lp"]]),
      p = if (is.na(w[["p_ce_fdh"]])) NULL else list(ce_fdh = w[["p_ce_fdh"]], cr_fdh = w[["p_cr_fdh"]], c_lp = w[["p_c_lp"]])
    )
  })
  list(
    outliers = list(ceFdh = table(r$outliers$ce_fdh), crFdh = table(r$outliers$cr_fdh), cLp = table(r$outliers$c_lp)),
    without = without
  )
}
