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
  "# steeper), as lpSolve mostly does; its choice follows its simplex path, not a rule (in 40 such ties among 4000",
  "# random discrete datasets: the left edge 26 times, the right 12, a line between them twice).",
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
  "# A permuted effect equal to the observed one counts. Effect sizes are ratios of areas, so an exact tie can be",
  "# computed a few ulps below the observed value; NCA's strict >= then drops it and p comes out too small. The",
  "# 1e-9 tolerance counts those ties (effect sizes lie in [0, 1], far coarser than 1e-9).",
  "nca_p <- function(obs, sims) (sum(sims >= obs - 1e-9) + 1) / (length(sims) + 1)",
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

# Robustness checks (Dul 2026, ch. 4; Dul 2027, ch. 9.12): potential outliers as NCA 5's
# nca_outliers() finds them, single cases (k = 1) and optionally pairs of cases (k = 2), whose
# removal changes the effect size of a ceiling by at least 0.01 %.
PS_NCA_OUTLIER_FUNCTIONS <- c(
  "# Candidate cases (positions) for one ceiling ('ce', 'cr' or 'lp') as nca_outliers() takes",
  "# them: the corner points (peers) in their order (CR-FDH: none when fewer than two distinct",
  "# ones, as then it has no line), then the cases at the minimum or maximum of X or Y of the",
  "# full data (`edges`) when at most k cases take it. `at` maps x, y to positions.",
  "nca_candidates <- function(x, y, r, ceiling, k = 1, at = seq_along(x), edges = range_xy(x, y)) {",
  "  line_peers <- ceiling != \"cr\" || nrow(unique(r$peers)) > 1",
  "  peers <- if (line_peers) {",
  "    unlist(lapply(seq_len(nrow(r$peers)), function(j) at[which(x == r$peers[j, 1] & y == r$peers[j, 2])]))",
  "  }",
  "  sides <- list(x == edges[1], x == edges[2], y == edges[3], y == edges[4])",
  "  ends <- unlist(lapply(sides, function(v) if (any(v) && sum(v) <= k) at[v]))",
  "  unique(c(peers, ends))",
  "}",
  "range_xy <- function(x, y) c(min(x), max(x), min(y), max(y))",
  "# The effect of removing the cases `out` (positions) on one ceiling; NULL when it changes",
  "# the effect size by less than 0.01 %.",
  "nca_drop <- function(x, y, r, ceiling, out, theo, single = FALSE) {",
  "  d0 <- r[[ceiling]]",
  "  q <- nca_one(x[-out], y[-out], theo)",
  "  d1 <- q[[ceiling]]",
  "  change <- if (is.na(d1)) 0 else d1 - d0",
  "  # (NCA: a change from a zero effect size is 0 % or infinite)",
  "  if (d0 < 1e-10) {",
  "    percent <- if (change < 1e-10) 0 else Inf",
  "  } else {",
  "    percent <- 100 * change / d0",
  "  }",
  "  if (round(abs(percent), 2) < 0.01) return(NULL)",
  "  scope <- !all(c(q$area, q$scope) == c(r$area, r$scope))",
  "  # (C-LP has no corner points: NCA counts every case as a ceiling outlier, and keeps a single",
  "  # case that leaves the scope as it is only when it lies on the line)",
  "  if (ceiling == \"lp\") {",
  "    on_line <- isTRUE(all.equal(y[out], r$lp_intercept + x[out] * r$lp_slope))",
  "    if (single && !scope && !on_line) return(NULL)",
  "    corner <- TRUE",
  "  } else {",
  "    peers <- if (ceiling == \"cr\" && nrow(unique(r$peers)) < 2) r$peers[0, , drop = FALSE] else r$peers",
  "    corner <- any(sapply(out, function(i) any(x[i] == peers[, 1] & y[i] == peers[, 2])))",
  "  }",
  "  list(at = out, d = d1, change = change, percent = percent, ceiling = corner, scope = scope)",
  "}",
  "# Potential outliers of one ceiling, ordered as nca_outliers(): largest change (%) first.",
  "# k = 2 adds pairs of cases; `condensed` (Dul 2027) hides a pair that changes the effect",
  "# size by no more than 0.01 % beyond the entry above it, and the first `top` entries are kept.",
  "nca_outliers_one <- function(x, y, r, ceiling, theo = NULL, k = 1, condensed = FALSE, top = 25) {",
  "  singles <- if (ceiling == \"lp\") sort(nca_candidates(x, y, r, ceiling)) else nca_candidates(x, y, r, ceiling)",
  "  rows <- Filter(Negate(is.null), lapply(singles, function(i) nca_drop(x, y, r, ceiling, i, theo, single = TRUE)))",
  "  shown <- NULL",
  "  if (k == 2) {",
  "    alone <- setNames(vapply(rows, function(o) abs(o$percent), 0), vapply(rows, function(o) o$at, 0))",
  "    first <- nca_candidates(x, y, r, ceiling, k = 2)",
  "    if (ceiling == \"lp\") {",
  "      # (every pair, as NCA, though only pairs with a corner point or a case at the scope's",
  "      # edge can change the line or the scope)",
  "      pairs <- combn(seq_along(x), 2)",
  "      pairs <- pairs[, pairs[1, ] %in% first | pairs[2, ] %in% first, drop = FALSE]",
  "    } else {",
  "      # (the candidates, and the corner points and edge cases once they are taken out)",
  "      rest <- setdiff(seq_along(x), first)",
  "      more <- if (length(rest) > 1) {",
  "        nca_candidates(x[rest], y[rest], nca_one(x[rest], y[rest], theo), ceiling, k = 2, at = rest, edges = range_xy(x, y))",
  "      }",
  "      all <- unique(c(first, more))",
  "      pairs <- if (length(all) > 1) combn(all, 2) else matrix(0L, 2, 0)",
  "    }",
  "    for (j in seq_len(ncol(pairs))) {",
  "      o <- nca_drop(x, y, r, ceiling, pairs[, j], theo)",
  "      if (is.null(o)) next",
  "      # (named with the case that matters more on its own first)",
  "      weight <- vapply(o$at, function(i) { v <- alone[as.character(i)]; if (is.na(v)) 0 else unname(v) }, 0)",
  "      o$at <- o$at[order(-weight)]",
  "      rows[[length(rows) + 1]] <- o",
  "    }",
  "  }",
  "  if (!length(rows)) return(NULL)",
  "  out <- data.frame(",
  "    at1 = vapply(rows, function(o) o$at[1], 0),",
  "    at2 = vapply(rows, function(o) if (length(o$at) > 1) o$at[2] else NA_real_, 0),",
  "    d = vapply(rows, function(o) o$d, 0),",
  "    change = vapply(rows, function(o) o$change, 0),",
  "    percent = vapply(rows, function(o) o$percent, 0),",
  "    ceiling = vapply(rows, function(o) o$ceiling, TRUE),",
  "    scope = vapply(rows, function(o) o$scope, TRUE)",
  "  )",
  "  size <- ifelse(is.na(out$at2), 1, 2)",
  "  # (ties broken by size, then the order above; rounding keeps arithmetic noise out of it)",
  "  out <- out[order(-round(abs(out$percent), 9), -round(abs(out$change), 12), size), ]",
  "  size <- ifelse(is.na(out$at2), 1, 2)",
  "  if (k == 2) {",
  "    if (condensed && nrow(out) > 1) {",
  "      gap <- abs(abs(out$percent[-1]) - abs(out$percent[-nrow(out)]))",
  "      keep <- c(TRUE, size[-1] == 1 | (!is.nan(gap) & gap > 0.01))",
  "      out <- out[keep, ]",
  "    }",
  "    shown <- nrow(out)",
  "    out <- out[seq_len(min(nrow(out), top)), ]",
  "  }",
  "  attr(out, \"hidden\") <- if (is.null(shown)) 0 else shown - nrow(out)",
  "  out",
  "}",
  "# Effect sizes and p-values of the three ceilings with the cases `out` removed.",
  "nca_without <- function(x, y, out, rep, theo = NULL) {",
  "  q <- nca_one(x[-out], y[-out], theo)",
  "  m <- length(x) - length(out)",
  "  res <- c(n = m, ce_fdh = q$ce, cr_fdh = q$cr, c_lp = q$lp, p_ce_fdh = NA, p_cr_fdh = NA, p_c_lp = NA)",
  "  if (rep > 0) {",
  "    sims <- lapply(nca_samples(m, rep), function(sm) {",
  "      s <- nca_one(x[-out], y[-out][sm], theo)",
  "      c(s$ce, s$cr, s$lp)",
  "    })",
  "    sims <- do.call(rbind, sims)",
  "    res[\"p_ce_fdh\"] <- nca_p(q$ce, sims[, 1][!is.na(sims[, 1])])",
  "    res[\"p_cr_fdh\"] <- nca_p(q$cr, sims[, 2][!is.na(sims[, 2])])",
  "    res[\"p_c_lp\"] <- nca_p(q$lp, sims[, 3][!is.na(sims[, 3])])",
  "  }",
  "  res",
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
  # (potential outliers one case at a time, or also in pairs: nca_outliers' k = 1 or 2)
  pairs <- isTRUE(req$outlierPairs)
  condensed <- !isFALSE(req$condensed)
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
    if (outliers) ps_nca_outlier_lines(rep, if (pairs) 2 else 1, condensed),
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
    outlierPairs = outliers && pairs, condensed = outliers && pairs && condensed,
    warnings = env$.warnings, engine = list(package = "R (as NCA)", version = as.character(getRversion()))
  ))
}

#' Script lines (inside the per-condition loop) for the robustness checks: the
#' potential outliers of the three ceilings (single cases, or also pairs: k = 2),
#' and the effect sizes and p-values without the most influential outlier of each.
ps_nca_outlier_lines <- function(rep, k = 1, condensed = TRUE) {
  how <- if (k == 2) sprintf(", k = 2, condensed = %s", if (condensed) "TRUE" else "FALSE") else ""
  c(
    "  # Row numbers of the cases in the data (complete pairs only)",
    "  r$rows <- which(ok)",
    sprintf("  r$outliers <- lapply(c(ce_fdh = \"ce\", cr_fdh = \"cr\", c_lp = \"lp\"), function(k) nca_outliers_one(x, y, r, k, theo%s))", how),
    "  # The most influential potential outlier (a case or a pair) of each ceiling",
    "  top <- unique(lapply(Filter(Negate(is.null), r$outliers), function(o) { at <- c(o$at1[1], o$at2[1]); at[!is.na(at)] }))",
    sprintf("  r$without <- lapply(top, function(i) list(at = i, est = nca_without(x, y, i, %d, theo)))", rep)
  )
}

#' The robustness results of one condition for the app (positions -> row numbers in the data as given, `row`
#' mapping the rows left after any left out).
ps_nca_robustness_json <- function(r, row) {
  at <- function(i) row[r$rows[i]]
  table <- function(o) {
    if (is.null(o)) {
      return(list())
    }
    lapply(seq_len(nrow(o)), function(i) {
      cases <- c(o$at1[i], o$at2[i])
      cases <- cases[!is.na(cases)]
      list(
        case = at(cases[1]),
        cases = if (length(cases) > 1) as.list(at(cases)) else NULL,
        d = if (is.na(o$d[i])) NULL else o$d[i],
        change = o$change[i],
        percent = if (is.finite(o$percent[i])) o$percent[i] else NULL,
        ceiling = o$ceiling[i],
        scope = o$scope[i]
      )
    })
  }
  hidden <- function(o) if (is.null(o)) 0 else attr(o, "hidden") %||% 0
  num <- function(v) if (is.na(v)) NULL else unname(v)
  without <- lapply(r$without, function(w) {
    e <- w$est
    list(
      case = at(w$at[1]),
      cases = if (length(w$at) > 1) as.list(at(w$at)) else NULL,
      n = e[["n"]],
      ceFdh = num(e[["ce_fdh"]]),
      crFdh = num(e[["cr_fdh"]]),
      cLp = num(e[["c_lp"]]),
      p = if (is.na(e[["p_ce_fdh"]])) NULL else list(ce_fdh = e[["p_ce_fdh"]], cr_fdh = e[["p_cr_fdh"]], c_lp = e[["p_c_lp"]])
    )
  })
  list(
    outliers = list(ceFdh = table(r$outliers$ce_fdh), crFdh = table(r$outliers$cr_fdh), cLp = table(r$outliers$c_lp)),
    hidden = list(ceFdh = hidden(r$outliers$ce_fdh), crFdh = hidden(r$outliers$cr_fdh), cLp = hidden(r$outliers$c_lp)),
    without = without
  )
}

# NCA's difference test (nca_difference, NCA 5.1): is the effect size different between two conditions in one
# sample ("contrast"), between two independent groups ("independent"), or between two measurements of the same
# cases ("paired")? The observed difference d2 − d1 is compared with its permutation distribution: conditions
# swapped within cases, group labels permuted, or the two measurements swapped within cases. With the seed,
# the permutations are NCA 5.1's after set.seed(seed): one seed per permutation drawn from 1 … 10⁹, each
# permutation drawn after set.seed() of its own seed, the ceilings in turn (the generator back where the seeds
# were drawn after each). NCA 5.0 (the version of Dul 2027's printed output) drew the seeds from 1 … 2¹⁵, its
# permutations on a parallel cluster, so the generator stayed there as well; with seeds = "nca5.0" the card draws
# them as that, and reproduces those numbers.
PS_NCA_DIFFERENCE_FUNCTIONS <- c(
  "# The effect sizes of both sides and their difference (2 minus 1) for one ceiling ('ce', 'cr' or 'lp').",
  "nca_two <- function(s, scope, ceiling) {",
  "  d1 <- nca_one(s$x1, s$y1, scope)[[ceiling]]",
  "  d2 <- nca_one(s$x2, s$y2, scope)[[ceiling]]",
  "  c(d1 = d1, d2 = d2, difference = d2 - d1)",
  "}",
  "# One permuted arrangement of the two sides.",
  "nca_shuffle <- function(s, type) {",
  "  if (type == \"contrast\") {",
  "    swap <- sample(c(TRUE, FALSE), length(s$y1), replace = TRUE)",
  "    a <- ifelse(swap, s$x2, s$x1)",
  "    b <- ifelse(swap, s$x1, s$x2)",
  "    return(list(x1 = a, y1 = s$y1, x2 = b, y2 = s$y2))",
  "  }",
  "  if (type == \"independent\") {",
  "    x <- c(s$x1, s$x2); y <- c(s$y1, s$y2)",
  "    group <- sample(c(rep(1, length(s$x1)), rep(2, length(s$x2))))",
  "    return(list(x1 = x[group == 1], y1 = y[group == 1], x2 = x[group == 2], y2 = y[group == 2]))",
  "  }",
  "  flip <- sample(c(TRUE, FALSE), length(s$x1), replace = TRUE)",
  "  list(x1 = ifelse(flip, s$x2, s$x1), y1 = ifelse(flip, s$y2, s$y1),",
  "    x2 = ifelse(flip, s$x1, s$x2), y2 = ifelse(flip, s$y1, s$y2))",
  "}",
  "# The test of one ceiling: p = (b + 1) / (R + 1), b the permuted differences at least as large in absolute",
  "# value as the observed one, and at least 1 / R (as NCA). With discrete data many permutations give exactly the",
  "# observed difference; they count (at least as large), whatever the last digits of the floating-point sums.",
  "nca_difference_test <- function(s, type, scope, ceiling, rep, nca50 = FALSE) {",
  "  obs <- nca_two(s, scope, ceiling)",
  "  p <- NA",
  "  if (rep > 0) {",
  "    seeds <- if (nca50) sample(1:2^15, rep) else sample(1:max(1e9, 2 * rep), rep)",
  "    state <- get(\".Random.seed\", envir = globalenv())",
  "    perm <- vapply(seq_len(rep), function(i) {",
  "      set.seed(seeds[i])",
  "      nca_two(nca_shuffle(s, type), scope, ceiling)[[\"difference\"]]",
  "    }, 0)",
  "    assign(\".Random.seed\", state, envir = globalenv())",
  "    hits <- abs(perm) >= abs(obs[[\"difference\"]]) - 1e-9",
  "    p <- max((sum(hits) + 1) / (length(hits) + 1), 1 / rep)",
  "  }",
  "  c(obs, p = p)",
  "}"
)

#' NCA's difference test of two effect sizes (nca_difference): see PS_NCA_DIFFERENCE_FUNCTIONS.
ps_nca_difference <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  type <- req$type %||% "contrast"
  if (!type %in% c("contrast", "independent", "paired")) stop("Invalid test type.")
  ceilings <- intersect(unlist(req$ceilings) %||% "ce_fdh", c("ce_fdh", "cr_fdh", "c_lp"))
  if (!length(ceilings)) stop("Choose at least one ceiling line.")
  rep <- as.integer(req$permutations %||% 1000)
  if (is.na(rep) || rep < 0 || rep > 20000) stop("Invalid number of permutations.")
  nca50 <- identical(req$seeds, "nca5.0")
  seed <- req$seed
  if (!is.null(seed)) {
    seed <- as.integer(seed)
    if (is.na(seed)) stop("Invalid seed.")
  }
  x1 <- req$x1; x2 <- req$x2; y1 <- req$y1; y2 <- req$y2
  if (type == "contrast") {
    if (is.null(x1) || is.null(x2) || is.null(y1) || x1 == x2 || y1 %in% c(x1, x2)) {
      stop("Choose two different conditions and an outcome.")
    }
    cols <- c(x1, x2, y1)
  } else if (type == "independent") {
    group <- req$group
    levels <- as.numeric(unlist(req$levels))
    if (is.null(x1) || is.null(y1) || is.null(group) || x1 == y1 || group %in% c(x1, y1)) {
      stop("Choose the condition, the outcome and a grouping variable (three different columns).")
    }
    if (length(levels) != 2 || anyNA(levels) || levels[1] == levels[2]) stop("Choose the two groups to compare.")
    cols <- c(x1, y1, group)
  } else {
    if (is.null(x1) || is.null(x2) || is.null(y1) || is.null(y2) || anyDuplicated(c(x1, x2, y1, y2))) {
      stop("Choose the condition and the outcome at both measurements (four different columns).")
    }
    cols <- c(x1, y1, x2, y2)
  }
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  lines <- switch(type,
    contrast = c(
      sprintf("ok <- complete.cases(data[, c(\"%s\", \"%s\", \"%s\")])", v[[x1]], v[[x2]], v[[y1]]),
      sprintf("s <- list(x1 = data[[\"%s\"]][ok], y1 = data[[\"%s\"]][ok], x2 = data[[\"%s\"]][ok], y2 = data[[\"%s\"]][ok])",
        v[[x1]], v[[y1]], v[[x2]], v[[y1]])
    ),
    independent = c(
      sprintf("ok <- complete.cases(data[, c(\"%s\", \"%s\")])", v[[x1]], v[[y1]]),
      sprintf("g <- data[[\"%s\"]]", v[[group]]),
      sprintf("one <- ok & !is.na(g) & g == %s; two <- ok & !is.na(g) & g == %s", format(levels[1], digits = 15), format(levels[2], digits = 15)),
      sprintf("s <- list(x1 = data[[\"%s\"]][one], y1 = data[[\"%s\"]][one], x2 = data[[\"%s\"]][two], y2 = data[[\"%s\"]][two])",
        v[[x1]], v[[y1]], v[[x1]], v[[y1]])
    ),
    paired = c(
      sprintf("ok <- complete.cases(data[, c(\"%s\", \"%s\", \"%s\", \"%s\")])", v[[x1]], v[[y1]], v[[x2]], v[[y2]]),
      sprintf("s <- list(x1 = data[[\"%s\"]][ok], y1 = data[[\"%s\"]][ok], x2 = data[[\"%s\"]][ok], y2 = data[[\"%s\"]][ok])",
        v[[x1]], v[[y1]], v[[x2]], v[[y2]])
    )
  )
  scope <- req$scope %||% "pooled"
  if (is.character(scope)) {
    if (!scope %in% c("pooled", "normalized")) stop("Invalid common scope.")
    scope_lines <- if (scope == "pooled") {
      c("# The common scope: the pooled empirical scope of both sides",
        "scope <- c(min(s$x1, s$x2), max(s$x1, s$x2), min(s$y1, s$y2), max(s$y1, s$y2))")
    } else {
      c("# Each variable min-max normalised to [0, 1] (as nca_util_normalize), the common scope the unit square",
        "unit <- function(v, all) (v - min(all)) / (max(all) - min(all))",
        if (type == "contrast") {
          "s <- list(x1 = unit(s$x1, s$x1), y1 = unit(s$y1, s$y1), x2 = unit(s$x2, s$x2), y2 = unit(s$y2, s$y2))"
        } else {
          "s <- list(x1 = unit(s$x1, c(s$x1, s$x2)), y1 = unit(s$y1, c(s$y1, s$y2)), x2 = unit(s$x2, c(s$x1, s$x2)), y2 = unit(s$y2, c(s$y1, s$y2)))"
        },
        "scope <- c(0, 1, 0, 1)")
    }
  } else {
    th <- as.numeric(unlist(scope))
    if (length(th) != 4 || anyNA(th) || !all(is.finite(th)) || th[1] >= th[2] || th[3] >= th[4]) {
      stop("The common scope needs X min < X max and Y min < Y max.")
    }
    scope_lines <- c("# The common scope: theoretical", sprintf("scope <- c(%s)", paste(format(th, digits = 15), collapse = ", ")))
  }
  body <- c(
    PS_NCA_FUNCTIONS,
    PS_NCA_DIFFERENCE_FUNCTIONS,
    lines,
    "if (length(s$x1) < 2 || length(s$x2) < 2) stop(\"Each side needs at least two complete cases.\", call. = FALSE)",
    "for (v in s) if (length(unique(v)) < 2) stop(\"A variable takes a single value on one side, so the scope has no area: choose others.\", call. = FALSE)",
    scope_lines,
    "if (scope[1] > min(s$x1, s$x2) || scope[2] < max(s$x1, s$x2) || scope[3] > min(s$y1, s$y2) || scope[4] < max(s$y1, s$y2))",
    "  stop(\"The common scope must contain the data of both sides.\", call. = FALSE)",
    if (!is.null(seed)) sprintf("set.seed(%d)", seed),
    sprintf("res <- lapply(c(%s), function(cl) nca_difference_test(s, \"%s\", scope, c(ce_fdh = \"ce\", cr_fdh = \"cr\", c_lp = \"lp\")[[cl]], %d, nca50 = %s))",
      paste(sprintf("\"%s\"", ceilings), collapse = ", "), type, rep, if (nca50) "TRUE" else "FALSE"),
    sprintf("names(res) <- c(%s)", paste(sprintf("\"%s\"", ceilings), collapse = ", "))
  )
  inputs <- list(data = fr$data)
  if (export) {
    title <- "NCA difference test of two effect sizes (as NCA's nca_difference)"
    return(ps_script(title, "stats", inputs, body, "do.call(rbind, res)"))
  }
  env <- ps_run(body, inputs)
  num <- function(v) if (is.na(v)) NULL else unname(v)
  ps_json(list(
    type = type,
    n1 = length(env$s$x1), n2 = length(env$s$x2),
    scope = env$scope,
    permutations = rep,
    seed = seed,
    seeds = if (nca50) "nca5.0" else "nca5.1",
    ceilings = lapply(ceilings, function(cl) {
      r <- env$res[[cl]]
      list(ceiling = cl, d1 = num(r[["d1"]]), d2 = num(r[["d2"]]), difference = num(r[["difference"]]), p = num(r[["p"]]))
    }),
    warnings = env$.warnings,
    engine = list(package = "R (as NCA)", version = as.character(getRversion()))
  ))
}

# NCA's power analysis (nca_power, Dul 2027): the share of random samples, drawn from a population with a given
# necessity effect, in which NCA's permutation test rejects the null (p ≤ threshold). The population: X and Y
# uniform on the unit square under a straight ceiling line Y = a + b X (upper-left empty corner), its intercept
# set so that the empty zone is the effect size (NCA's p_intercept_1_4). As NCA 5: after set.seed(seed) one offset
# from 1 … 2²⁴; sample r of batch k (k = 0, 1, …) after set.seed(k · rep + r + offset), each case drawn as NCA's
# nca_random (Y, then X, again until Y lies below the line); then nca_analysis's permutation test on the unit
# square: its own offset, permutation i after set.seed(offset + i) (repeats redrawn when there are at most 720),
# p = (b + 1) / (R + 1), at least 1 / R.
PS_NCA_POWER_FUNCTIONS <- c(
  "# The intercept of the ceiling line with slope b whose empty zone in the unit square is the effect size d.",
  "nca_power_intercept <- function(b, d) {",
  "  a <- 1 - d - b / 2",
  "  if (a >= 0 && a + b <= 1) return(a)",
  "  a <- 1 - sqrt(2 * d * b)",
  "  if (a >= 0 && a + b >= 1) return(a)",
  "  a <- 0.5 - d * b",
  "  if (a < 0 && a + b >= 1) return(a)",
  "  sqrt(2 * (1 - d) * b) - b",
  "}",
  "# A random sample of n cases under the ceiling line (as nca_random with uniform X and Y).",
  "nca_power_sample <- function(n, a, b) {",
  "  x <- numeric(n); y <- numeric(n)",
  "  for (i in seq_len(n)) {",
  "    repeat {",
  "      y[i] <- runif(1, 0, 1)",
  "      x[i] <- runif(1, 0, 1)",
  "      if (y[i] < min(1, a + b * x[i])) break",
  "    }",
  "  }",
  "  list(x = x, y = y)",
  "}",
  "# NCA's permutation p of one ceiling ('ce', 'cr' or 'lp') on the unit square. Permuted effect sizes equal to the",
  "# observed one count, whatever their last digits.",
  "nca_power_p <- function(x, y, ceiling, rep) {",
  "  unit <- c(0, 1, 0, 1)",
  "  h <- length(x)",
  "  offset <- sample.int(2^24, 1)",
  "  samples <- lapply(seq_len(rep), function(i) { set.seed(offset + i); sample(1:h, h, replace = FALSE) })",
  "  if (rep <= 720) {",
  "    while (length(unique(samples)) < rep) {",
  "      set.seed(offset + length(samples))",
  "      samples[[length(samples) + 1]] <- sample(1:h, h, replace = FALSE)",
  "    }",
  "    samples <- unique(samples)",
  "  }",
  "  observed <- nca_one(x, y, unit)[[ceiling]]",
  "  sims <- vapply(samples, function(s) nca_one(x, y[s], unit)[[ceiling]], 0)",
  "  sims <- sims[!is.na(sims)]",
  "  max((sum(sims >= observed - 1e-9) + 1) / (length(sims) + 1), 1 / rep)",
  "}"
)

#' NCA's power analysis (nca_power): see PS_NCA_POWER_FUNCTIONS.
ps_nca_power <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  num_list <- function(v, what, ok) {
    v <- unique(as.numeric(unlist(v)))
    if (!length(v) || anyNA(v) || !all(ok(v))) stop(what)
    v
  }
  n <- num_list(req$n, "Sample sizes: whole numbers from 3 to 5000.", function(v) v == round(v) & v >= 3 & v <= 5000)
  effect <- num_list(req$effect, "Effect sizes: larger than 0 and smaller than 1.", function(v) v > 0 & v < 1)
  slope <- num_list(req$slope %||% 1, "Slopes of the ceiling line: larger than 0 (at most 100).", function(v) v > 0 & v <= 100)
  ceilings <- intersect(unlist(req$ceilings) %||% "ce_fdh", c("ce_fdh", "cr_fdh", "c_lp"))
  if (!length(ceilings)) stop("Choose at least one ceiling line.")
  threshold <- as.numeric(req$threshold %||% 0.05)
  if (length(threshold) != 1 || is.na(threshold) || threshold <= 0 || threshold >= 1) stop("Invalid threshold p-value.")
  rep <- as.integer(req$replications %||% 100)
  if (length(rep) != 1 || is.na(rep) || rep < 1 || rep > 10000) stop("Replications: 1 to 10000.")
  test_rep <- as.integer(req$permutations %||% 200)
  if (length(test_rep) != 1 || is.na(test_rep) || test_rep < 1 || test_rep > 10000) stop("Permutations: 1 to 10000.")
  batches <- length(ceilings) * length(n) * length(effect) * length(slope)
  if (as.numeric(batches) * rep * test_rep * max(n) > 5e9) {
    stop("Too much work for one run: fewer sample sizes, effect sizes, replications or permutations.")
  }
  seed <- req$seed
  if (!is.null(seed)) {
    seed <- as.integer(seed)
    if (is.na(seed)) stop("Invalid seed.")
  }
  vec <- function(v) sprintf("c(%s)", paste(format(v, digits = 15), collapse = ", "))
  body <- c(
    PS_NCA_FUNCTIONS,
    PS_NCA_POWER_FUNCTIONS,
    if (!is.null(seed)) sprintf("set.seed(%d)", seed),
    "offset <- sample.int(2^24, 1)",
    sprintf("rep <- %d; test_rep <- %d; threshold <- %s", rep, test_rep, format(threshold, digits = 15)),
    "rows <- list(); batch <- 0",
    sprintf("for (ceiling in c(%s)) for (n in %s) for (d in %s) for (b in %s) {",
      paste(sprintf("\"%s\"", ceilings), collapse = ", "), vec(n), vec(effect), vec(slope)),
    "  a <- nca_power_intercept(b, d)",
    "  cl <- c(ce_fdh = \"ce\", cr_fdh = \"cr\", c_lp = \"lp\")[[ceiling]]",
    "  significant <- vapply(seq_len(rep), function(r) {",
    "    set.seed(batch * rep + r + offset)",
    "    s <- nca_power_sample(n, a, b)",
    "    nca_power_p(s$x, s$y, cl, test_rep) <= threshold",
    "  }, TRUE)",
    "  rows[[length(rows) + 1]] <- data.frame(n = n, effect = d, slope = b, intercept = a, ceiling = ceiling, power = mean(significant))",
    "  batch <- batch + 1",
    "}",
    "power <- do.call(rbind, rows)"
  )
  inputs <- list()
  if (export) {
    title <- "NCA power analysis (as NCA's nca_power)"
    return(ps_script(title, "stats", inputs, body, "power"))
  }
  env <- ps_run(body, inputs)
  pw <- env$power
  ps_json(list(
    replications = rep,
    permutations = test_rep,
    threshold = threshold,
    seed = seed,
    rows = lapply(seq_len(nrow(pw)), function(i) as.list(pw[i, ])),
    warnings = env$.warnings,
    engine = list(package = "R (as NCA)", version = as.character(getRversion()))
  ))
}
