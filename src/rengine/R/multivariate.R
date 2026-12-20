# Classical multivariate analyses (Tabachnick & Fidell 2013, chapters 9, 12 and 16), in base R: discriminant
# function analysis and canonical correlation. Each card's statistics are written out as script lines (the exported
# R script runs the same lines), and each is checked against the SPSS and SAS output the book prints
# (src/rengine/multivariate.webr.test.ts).

#' Discriminant function analysis (direct entry), as SPSS DISCRIMINANT and SAS DISCRIM / CANDISC print it:
#' the canonical discriminant functions of the predictors' within-group (W) and between-group (B) SSCP
#' matrices, their "peel-off" tests, the coefficients, the structure matrix, the group centroids, Fisher's
#' classification functions, the classification of the cases (resubstitution and leave-one-out) by the linear
#' (pooled covariance matrix) or quadratic (each group's own) rule, and Box's test of equal covariance matrices.
PS_DISCRIM_LINES <- c(
  "# Discriminant function analysis (Tabachnick & Fidell 2013, ch. 9; SPSS DISCRIMINANT, SAS DISCRIM).",
  "discrim <- function(X, g, priors, rule, loo) {",
  "  N <- nrow(X)",
  "  k <- nlevels(g)",
  "  p <- ncol(X)",
  "  n_g <- as.numeric(table(g))",
  "  prior <- if (priors == \"equal\") rep(1 / k, k) else n_g / N",
  "  by_group <- lapply(split(as.data.frame(X), g), as.matrix)",
  "  means <- do.call(rbind, lapply(by_group, colMeans))",
  "  sscp <- function(x) crossprod(scale(x, scale = FALSE))",
  "  W <- Reduce(`+`, lapply(by_group, sscp))",
  "  Tot <- sscp(X)",
  "  B <- Tot - W",
  "  Sw <- W / (N - k)",
  "",
  "  # The canonical discriminant functions: eigenvectors of W^-1 B, scaled to a pooled",
  "  # within-group variance of 1, each turned so that its standardized coefficients sum to a",
  "  # positive number (the orientation SPSS and SAS print).",
  "  q <- min(p, k - 1)",
  "  e <- eigen(solve(W, B))",
  "  eig <- Re(e$values[1:q])",
  "  V <- matrix(Re(e$vectors[, 1:q]), p)",
  "  for (j in 1:q) V[, j] <- V[, j] / sqrt(drop(t(V[, j]) %*% Sw %*% V[, j]))",
  "  std <- V * sqrt(diag(Sw))",
  "  turn <- ifelse(colSums(std) < 0, -1, 1)",
  "  V <- sweep(V, 2, turn, `*`)",
  "  std <- sweep(std, 2, turn, `*`)",
  "  canr <- sqrt(eig / (1 + eig))",
  "",
  "  # Lawley's adjusted canonical correlations (SAS; q = k - 1 group contrasts), missing where the",
  "  # adjustment fails: above the unadjusted value or above the previous adjusted one.",
  "  adj <- sapply(1:q, function(i) {",
  "    o <- canr[-i]",
  "    bias <- p + (k - 1) - 2 - canr[i]^2 + 2 * (1 - canr[i]^2) * sum(o^2 / (canr[i]^2 - o^2))",
  "    canr[i] - (1 - canr[i]^2) / (2 * (N - 1) * canr[i]) * bias",
  "  })",
  "  for (i in 1:q) {",
  "    fails <- !is.finite(adj[i]) || adj[i] > canr[i] || (i > 1 && (is.na(adj[i - 1]) || adj[i] > adj[i - 1]))",
  "    if (fails) adj[i] <- NA",
  "  }",
  "",
  "  # Peel-off tests: functions m to q together. Bartlett's chi-square (SPSS) and Rao's F (SAS).",
  "  tests <- t(sapply(1:q, function(m) {",
  "    lambda <- prod(1 / (1 + eig[m:q]))",
  "    pp <- p - m + 1",
  "    dh <- k - m",
  "    chisq <- -(N - 1 - (p + k) / 2) * log(lambda)",
  "    t_ <- if (pp^2 + dh^2 - 5 > 0) sqrt((pp^2 * dh^2 - 4) / (pp^2 + dh^2 - 5)) else 1",
  "    df1 <- pp * dh",
  "    df2 <- t_ * ((N - k) - (pp - dh + 1) / 2) - (pp * dh - 2) / 2",
  "    f <- (1 - lambda^(1 / t_)) / lambda^(1 / t_) * df2 / df1",
  "    c(lambda = lambda, chisq = chisq, df = pp * dh, p = pchisq(chisq, pp * dh, lower.tail = FALSE),",
  "      f = f, df1 = df1, df2 = df2, pf = pf(f, df1, df2, lower.tail = FALSE))",
  "  }))",
  "",
  "  # Tests of equality of group means, one predictor at a time (SPSS): Wilks' lambda and F.",
  "  univariate <- t(sapply(1:p, function(j) {",
  "    lambda <- W[j, j] / Tot[j, j]",
  "    f <- (1 - lambda) / lambda * (N - k) / (k - 1)",
  "    c(lambda = lambda, f = f, df1 = k - 1, df2 = N - k, p = pf(f, k - 1, N - k, lower.tail = FALSE))",
  "  }))",
  "",
  "  # Coefficients: raw (with the constant that centres the scores), standardized, and the structure",
  "  # matrix (pooled within-group correlations of the predictors with the functions); group centroids.",
  "  raw <- rbind(V, -drop(colMeans(X) %*% V))",
  "  structure <- cov2cor(Sw) %*% std",
  "  centroids <- scale(means, center = colMeans(X), scale = FALSE) %*% V",
  "",
  "  # Fisher's classification functions (SAS's constant -1/2 m' S^-1 m; the log prior is added when classifying).",
  "  Si <- solve(Sw)",
  "  classfun <- rbind(Si %*% t(means), -0.5 * diag(means %*% Si %*% t(means)))",
  "",
  "  # Classification: the smallest generalized squared distance, with the groups' own covariance",
  "  # matrices (and the log of their determinants) for the quadratic rule.",
  "  distances <- function(x, mu, S_groups, S_pooled) {",
  "    sapply(1:k, function(j) {",
  "      d <- x - mu[j, ]",
  "      if (rule == \"linear\") {",
  "        drop(t(d) %*% solve(S_pooled, d)) - 2 * log(prior[j])",
  "      } else {",
  "        drop(t(d) %*% solve(S_groups[[j]], d)) + log(det(S_groups[[j]])) - 2 * log(prior[j])",
  "      }",
  "    })",
  "  }",
  "  S_g <- lapply(by_group, cov)",
  "  assigned <- apply(X, 1, function(x) which.min(distances(x, means, S_g, Sw)))",
  "  resub <- table(g, factor(assigned, levels = 1:k, labels = levels(g)))",
  "  cv <- NULL",
  "  if (loo) {",
  "    left_out <- sapply(seq_len(N), function(i) {",
  "      rest <- lapply(split(as.data.frame(X[-i, , drop = FALSE]), g[-i]), as.matrix)",
  "      mu <- do.call(rbind, lapply(rest, colMeans))",
  "      S_pooled <- Reduce(`+`, lapply(rest, sscp)) / (N - 1 - k)",
  "      which.min(distances(X[i, ], mu, lapply(rest, cov), S_pooled))",
  "    })",
  "    cv <- table(g, factor(left_out, levels = 1:k, labels = levels(g)))",
  "  }",
  "",
  "  # Box's test of equal covariance matrices: M and its chi-square approximation (SAS POOL = TEST);",
  "  # not defined when a group's covariance matrix is singular.",
  "  logdet <- sapply(S_g, function(S) determinant(S)$modulus[1])",
  "  singular <- any(n_g <= p) || any(sapply(S_g, function(S) det(S) <= 0))",
  "  box <- NULL",
  "  if (!singular) {",
  "    M <- (N - k) * determinant(Sw)$modulus[1] - sum((n_g - 1) * logdet)",
  "    c1 <- (sum(1 / (n_g - 1)) - 1 / (N - k)) * (2 * p^2 + 3 * p - 1) / (6 * (p + 1) * (k - 1))",
  "    df <- p * (p + 1) * (k - 1) / 2",
  "    box <- c(M = M, chisq = M * (1 - c1), df = df, p = pchisq(M * (1 - c1), df, lower.tail = FALSE))",
  "  }",
  "  list(N = N, n = n_g, prior = prior, means = means, eigen = eig, canr = canr, adj = adj,",
  "    se = (1 - canr^2) / sqrt(N - 1), tests = tests, univariate = univariate, raw = raw, std = std,",
  "    structure = structure, centroids = centroids, classfun = classfun, resub = resub, cv = cv, box = box)",
  "}"
)

ps_discrim <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  group <- unlist(req$group)
  xs <- unlist(req$predictors)
  if (length(group) != 1 || !length(xs)) stop("Choose a grouping variable and at least one predictor.")
  priors <- req$priors %||% "equal"
  rule <- req$rule %||% "linear"
  if (!priors %in% c("equal", "proportional")) stop("Invalid prior probabilities in the request.")
  if (!rule %in% c("linear", "quadratic")) stop("Invalid classification rule in the request.")
  loo <- !identical(req$crossValidate, FALSE)
  fr <- ps_long_frame(req, unique(c(group, xs)))
  v <- fr$v
  gv <- v[[group]]
  xv <- unname(unlist(v[xs]))
  # Refuse what the analysis cannot do, in words, before any R runs: fewer than two groups, too few cases for the
  # pooled covariance matrix, or (quadratic rule) a group whose own covariance matrix is singular.
  complete <- fr$data[stats::complete.cases(fr$data[, c(gv, xv)]), , drop = FALSE]
  sizes <- table(complete[[gv]])
  if (length(sizes) < 2) stop("The grouping variable needs at least two groups with complete data.")
  if (nrow(complete) - length(sizes) < length(xs)) {
    stop("Too few cases: discriminant analysis needs more cases than groups plus predictors.")
  }
  if (rule == "quadratic" && any(sizes <= length(xs))) {
    stop("The quadratic rule needs each group to have more cases than predictors; choose the linear rule.")
  }
  if (loo && (any(sizes < 2) || nrow(complete) - 1 - length(sizes) < length(xs))) {
    stop("Leave-one-out classification needs at least two cases in each group and more cases than groups plus predictors.")
  }
  within <- apply(as.matrix(complete[, xv, drop = FALSE]), 2, function(x) x - stats::ave(x, complete[[gv]]))
  if (qr(within)$rank < length(xs)) {
    stop("The predictors are linearly dependent within the groups (or one is constant): leave one out.")
  }
  body <- c(
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(gv, xv))),
    ps_bt_factor_line(req, fr, group),
    sprintf("data$%s <- droplevels(data$%s)", gv, gv),
    PS_DISCRIM_LINES,
    sprintf(
      "res <- discrim(as.matrix(data[, %s]), data$%s, priors = \"%s\", rule = \"%s\", loo = %s)",
      ps_q(xv), gv, priors, rule, if (loo) "TRUE" else "FALSE"
    )
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script("Discriminant function analysis", character(0), inputs, body, "res"))
  }
  env <- ps_run(body, inputs)
  g <- env$data[[gv]]
  r <- env$res
  q <- length(r$eigen)
  table_rows <- function(t) if (is.null(t)) NULL else ps_rows(unclass(t))
  ps_json(list(
    group = group,
    predictors = xs,
    priors = priors,
    rule = rule,
    n = r$N,
    groups = levels(g),
    groupN = I(r$n),
    prior = I(r$prior),
    means = ps_rows(r$means),
    functions = lapply(seq_len(q), function(j) list(
      eigen = r$eigen[j],
      canr = r$canr[j],
      adjusted = if (is.na(r$adj[j])) NULL else r$adj[j],
      se = r$se[j]
    )),
    tests = lapply(seq_len(q), function(m) as.list(r$tests[m, ])),
    univariate = lapply(seq_along(xs), function(j) as.list(r$univariate[j, ])),
    raw = ps_rows(r$raw),
    standardized = ps_rows(r$std),
    structure = ps_rows(r$structure),
    centroids = ps_rows(r$centroids),
    classification = ps_rows(r$classfun),
    resubstitution = table_rows(r$resub),
    crossValidated = table_rows(r$cv),
    box = if (is.null(r$box)) NULL else as.list(r$box),
    warnings = env$.warnings,
    engine = list(package = "stats", version = as.character(getRversion()))
  ))
}

#' Canonical correlation analysis of two sets of variables, as SPSS CANCORR and SAS CANCORR print it (Tabachnick &
#' Fidell 2013, ch. 12): the canonical correlations with Lawley's adjusted values and standard errors, the peel-off
#' tests, standardized and raw coefficients, loadings and cross loadings, and the redundancy analysis.
PS_CANCORR_LINES <- c(
  "# Canonical correlation analysis (Tabachnick & Fidell 2013, ch. 12; SPSS CANCORR, SAS CANCORR).",
  "cancorr <- function(X, Y) {",
  "  N <- nrow(X)",
  "  p <- ncol(X)",
  "  q <- ncol(Y)",
  "  s <- min(p, q)",
  "  cc <- cancor(scale(X), scale(Y))",
  "  r <- cc$cor[1:s]",
  "  # Standardized coefficients (canonical variates with variance 1), each pair turned so that the first",
  "  # set's coefficients sum to a positive number (the orientation SPSS and SAS print).",
  "  A <- cc$xcoef[, 1:s, drop = FALSE] * sqrt(N - 1)",
  "  B <- cc$ycoef[, 1:s, drop = FALSE] * sqrt(N - 1)",
  "  turn <- ifelse(colSums(A) < 0, -1, 1)",
  "  A <- sweep(A, 2, turn, `*`)",
  "  B <- sweep(B, 2, turn, `*`)",
  "  rownames(A) <- colnames(X)",
  "  rownames(B) <- colnames(Y)",
  "",
  "  # Lawley's (1959) adjusted canonical correlations, as SAS CANCORR (one step, n = N - 1), missing where",
  "  # the adjustment fails: above the unadjusted value or above the previous adjusted one.",
  "  adj <- sapply(1:s, function(i) {",
  "    o <- r[-i]",
  "    bias <- p + q - 2 - r[i]^2 + 2 * (1 - r[i]^2) * sum(o^2 / (r[i]^2 - o^2))",
  "    r[i] - (1 - r[i]^2) / (2 * (N - 1) * r[i]) * bias",
  "  })",
  "  for (i in 1:s) {",
  "    fails <- !is.finite(adj[i]) || adj[i] > r[i] || (i > 1 && (is.na(adj[i - 1]) || adj[i] > adj[i - 1]))",
  "    if (fails) adj[i] <- NA",
  "  }",
  "",
  "  # Peel-off tests: correlations m to s together. Bartlett's chi-square (SPSS) and Rao's F (SAS).",
  "  tests <- t(sapply(1:s, function(m) {",
  "    lambda <- prod(1 - r[m:s]^2)",
  "    pp <- p - m + 1",
  "    qq <- q - m + 1",
  "    chisq <- -(N - 1 - (p + q + 1) / 2) * log(lambda)",
  "    t_ <- if (pp^2 + qq^2 - 5 > 0) sqrt((pp^2 * qq^2 - 4) / (pp^2 + qq^2 - 5)) else 1",
  "    df1 <- pp * qq",
  "    df2 <- t_ * ((N - m) - (pp + qq + 1) / 2) - (pp * qq - 2) / 2",
  "    f <- (1 - lambda^(1 / t_)) / lambda^(1 / t_) * df2 / df1",
  "    c(lambda = lambda, chisq = chisq, df = pp * qq, p = pchisq(chisq, pp * qq, lower.tail = FALSE),",
  "      f = f, df1 = df1, df2 = df2, pf = pf(f, df1, df2, lower.tail = FALSE))",
  "  }))",
  "",
  "  # Loadings (correlations of each set's variables with its own variates), cross loadings (with the",
  "  # other set's variates), raw coefficients, and the redundancy analysis.",
  "  load_x <- cor(X) %*% A",
  "  load_y <- cor(Y) %*% B",
  "  own_x <- colMeans(load_x^2)",
  "  own_y <- colMeans(load_y^2)",
  "  list(N = N, r = r, adj = adj, se = (1 - r^2) / sqrt(N - 1), tests = tests, rxy = cor(X, Y),",
  "    std_x = A, std_y = B, raw_x = A / apply(X, 2, sd), raw_y = B / apply(Y, 2, sd),",
  "    load_x = load_x, load_y = load_y,",
  "    cross_x = sweep(load_x, 2, r, `*`), cross_y = sweep(load_y, 2, r, `*`),",
  "    own_x = own_x, opp_x = own_x * r^2, own_y = own_y, opp_y = own_y * r^2)",
  "}"
)

ps_cancorr <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  xs <- unlist(req$set1)
  ys <- unlist(req$set2)
  if (!length(xs) || !length(ys)) stop("Choose the variables of both sets.")
  if (length(intersect(xs, ys))) stop("A variable cannot be in both sets.")
  fr <- ps_long_frame(req, unique(c(xs, ys)))
  v <- fr$v
  xv <- unname(unlist(v[xs]))
  yv <- unname(unlist(v[ys]))
  complete <- fr$data[stats::complete.cases(fr$data[, c(xv, yv)]), , drop = FALSE]
  if (nrow(complete) <= length(xs) + length(ys)) {
    stop("Too few cases: canonical correlation needs more cases than variables.")
  }
  if (qr(scale(as.matrix(complete[, c(xv, yv)]), scale = FALSE))$rank < length(xs) + length(ys)) {
    stop("The variables are linearly dependent (or one is constant): leave one out.")
  }
  body <- c(
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(xv, yv))),
    PS_CANCORR_LINES,
    sprintf("res <- cancorr(as.matrix(data[, %s]), as.matrix(data[, %s]))", ps_q(xv), ps_q(yv))
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script("Canonical correlation analysis", character(0), inputs, body, "res"))
  }
  env <- ps_run(body, inputs)
  r <- env$res
  s <- length(r$r)
  ps_json(list(
    set1 = xs,
    set2 = ys,
    n = r$N,
    correlations = lapply(seq_len(s), function(j) list(
      r = r$r[j],
      adjusted = if (is.na(r$adj[j])) NULL else r$adj[j],
      se = r$se[j]
    )),
    tests = lapply(seq_len(s), function(m) as.list(r$tests[m, ])),
    between = ps_rows(r$rxy),
    standardized1 = ps_rows(r$std_x),
    standardized2 = ps_rows(r$std_y),
    raw1 = ps_rows(r$raw_x),
    raw2 = ps_rows(r$raw_y),
    loadings1 = ps_rows(r$load_x),
    loadings2 = ps_rows(r$load_y),
    cross1 = ps_rows(r$cross_x),
    cross2 = ps_rows(r$cross_y),
    own1 = I(r$own_x),
    opposite1 = I(r$opp_x),
    own2 = I(r$own_y),
    opposite2 = I(r$opp_y),
    warnings = env$.warnings,
    engine = list(package = "stats", version = as.character(getRversion()))
  ))
}

#' Multiway frequency analysis (loglinear models), as Tabachnick & Fidell (2013, ch. 16) run it: the screening of a
#' table by SPSS HILOGLINEAR (tests that the k-way and higher-order effects are zero, tests of the k-way effects,
#' partial associations, the saturated model's parameters with delta added to every cell) and the fit of a chosen
#' hierarchical model (SPSS LOGLINEAR / GENLOG: likelihood-ratio and Pearson chi-square, parameters, expected
#' counts and residuals). Every model is fitted to convergence; SPSS HILOGLINEAR stops its iterative proportional
#' fitting early (CONVERGE .25), which can change its printed tests of the higher-order effects.
PS_LOGLIN_LINES <- c(
  "# Multiway frequency analysis (Tabachnick & Fidell 2013, ch. 16): hierarchical loglinear models.",
  "loglinear <- function(tab, model, coding, delta) {",
  "  f <- length(dim(tab))",
  "  vars <- names(dimnames(tab))",
  "  cells <- as.data.frame(as.table(tab))",
  "",
  "  # Expected counts of a hierarchical model given by its generating class (a list of terms, each a vector",
  "  # of factor positions), by iterative proportional fitting to convergence (stats::loglin).",
  "  expected <- function(margins) {",
  "    if (!length(margins)) return(array(sum(tab) / length(tab), dim(tab)))",
  "    loglin(tab, margins, fit = TRUE, eps = 1e-10, iter = 10000, print = FALSE)$fit",
  "  }",
  "  stats_of <- function(m) {",
  "    c(lr = 2 * sum(ifelse(tab > 0, tab * log(tab / m), 0)),",
  "      pearson = sum(ifelse(m > 0, (tab - m)^2 / m, 0)))",
  "  }",
  "  terms_of <- function(k) combn(seq_len(f), k, simplify = FALSE)",
  "  df_of <- function(terms) sum(vapply(terms, function(t) prod(dim(tab)[t] - 1), 0))",
  "  lower <- function(k) unlist(lapply(seq_len(k - 1), terms_of), recursive = FALSE)",
  "",
  "  # Tests that the k-way and higher-order effects are zero: the model with every term of order below k.",
  "  higher <- t(sapply(seq_len(f), function(k) {",
  "    s <- stats_of(expected(if (k == 1) list() else terms_of(k - 1)))",
  "    c(k = k, df = length(tab) - 1 - df_of(lower(k)), s)",
  "  }))",
  "  # Tests that the k-way effects are zero: differences of successive rows.",
  "  kway <- higher",
  "  for (k in seq_len(f - 1)) kway[k, c(\"df\", \"lr\", \"pearson\")] <- higher[k, c(\"df\", \"lr\", \"pearson\")] -",
  "    higher[k + 1, c(\"df\", \"lr\", \"pearson\")]",
  "",
  "  # Partial associations: each effect of order k (below f), the model with every k-way term against the",
  "  # model without that one.",
  "  partial <- NULL",
  "  for (k in rev(seq_len(f - 1))) {",
  "    full <- terms_of(k)",
  "    base <- stats_of(expected(full))[[\"lr\"]]",
  "    for (t in full) {",
  "      reduced <- Filter(function(x) !identical(x, t), full)",
  "      chisq <- stats_of(expected(reduced))[[\"lr\"]] - base",
  "      df <- prod(dim(tab)[t] - 1)",
  "      partial <- rbind(partial, data.frame(effect = paste(vars[t], collapse = \"*\"), df = df,",
  "        chisq = chisq, p = pchisq(chisq, df, lower.tail = FALSE)))",
  "    }",
  "  }",
  "",
  "  # Parameters by maximum likelihood (Poisson GLM): effect coding (HILOGLINEAR, LOGLINEAR) or dummy",
  "  # coding against the last category (GENLOG).",
  "  contrast <- if (coding == \"effect\") \"contr.sum\" else \"contr.SAS\"",
  "  old <- options(contrasts = c(contrast, \"contr.poly\"))",
  "  on.exit(options(old))",
  "  fit <- function(rhs, add) {",
  "    d <- cells",
  "    d$Freq <- d$Freq + add",
  "    glm(as.formula(paste(\"Freq ~\", rhs)), family = poisson, data = d)",
  "  }",
  "  saturated <- fit(paste(vars, collapse = \" * \"), delta)",
  "  chosen <- NULL",
  "  if (length(model)) {",
  "    # (the model's factors first, in the table's order, so every interaction is named in that order)",
  "    used <- vars[sort(unique(unlist(model)))]",
  "    terms <- vapply(model, function(t) paste(vars[t], collapse = \" * \"), \"\")",
  "    g <- fit(paste(c(used, terms), collapse = \" + \"), 0)",
  "    m <- fitted(g)",
  "    chosen <- list(",
  "      lr = deviance(g), pearson = sum(ifelse(m > 0, (cells$Freq - m)^2 / m, 0)), df = df.residual(g),",
  "      coef = coef(summary(g)), expected = m, residual = cells$Freq - m,",
  "      std = (cells$Freq - m) / sqrt(m))",
  "  }",
  "  list(higher = higher, kway = kway, partial = partial, saturated = coef(summary(saturated)),",
  "    cells = cells, model = chosen)",
  "}"
)

ps_loglinear <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  fac <- unlist(req$factors)
  if (length(fac) < 2 || length(fac) > 8) stop("Choose between two and eight factors.")
  count <- req$count %||% ""
  if (!is.character(count) || length(count) != 1) stop("Invalid count column in the request.")
  coding <- req$coding %||% "effect"
  if (!coding %in% c("effect", "dummy")) stop("Invalid parameter coding in the request.")
  delta <- ps_number(req$delta %||% 0.5, "delta")
  if (delta < 0 || delta > 1) stop("Delta must be between 0 and 1.")
  cols <- unique(c(fac, if (nzchar(count)) count))
  fr <- ps_long_frame(req, cols)
  v <- fr$v
  fv <- unname(unlist(v[fac]))
  # The model's generating class: terms of the chosen factors, each at most once.
  # (terms all of one length arrive from JSON as a matrix, one term per row)
  terms <- req$model %||% list()
  if (is.matrix(terms)) terms <- lapply(seq_len(nrow(terms)), function(i) terms[i, ])
  model <- lapply(terms, function(t) {
    t <- unlist(t)
    if (!length(t) || !is.character(t) || !all(t %in% fac) || anyDuplicated(t)) {
      stop("Each model term must name distinct factors of the analysis.")
    }
    sort(match(t, fac))
  })
  if (anyDuplicated(model)) stop("A model term is listed twice.")
  levels_of <- vapply(fv, function(x) length(unique(stats::na.omit(fr$data[[x]]))), 0)
  if (any(levels_of < 2)) stop("Each factor needs at least two categories.")
  if (prod(levels_of) > 10000) stop("The table has more than 10,000 cells.")
  weight <- if (nzchar(count)) v[[count]] else NULL
  if (!is.null(weight) && any(fr$data[[weight]] < 0, na.rm = TRUE)) stop("Counts cannot be negative.")
  body <- c(
    sprintf("data <- data[complete.cases(data[, %s]), ]", ps_q(c(fv, weight))),
    vapply(fac, function(n) ps_bt_factor_line(req, fr, n), ""),
    if (is.null(weight)) {
      sprintf("tab <- table(data[, %s])", ps_q(fv))
    } else {
      sprintf("tab <- xtabs(%s ~ %s, data = data)", weight, paste(fv, collapse = " + "))
    },
    PS_LOGLIN_LINES,
    sprintf(
      "res <- loglinear(tab, model = list(%s), coding = \"%s\", delta = %s)",
      paste(vapply(model, function(t) sprintf("c(%s)", paste(t, collapse = ", ")), ""), collapse = ", "),
      coding, format(delta, digits = 15)
    )
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script("Multiway frequency analysis (loglinear models)", character(0), inputs, body, "res"))
  }
  env <- ps_run(body, inputs)
  r <- env$res
  tab <- env$tab
  # Parameter names in the app's words: "factor = category" for each factor of the term.
  dn <- dimnames(tab)
  names(dn) <- fac
  param_rows <- function(cf) {
    keep <- rownames(cf) != "(Intercept)"
    lapply(which(keep), function(i) {
      parts <- strsplit(rownames(cf)[i], ":", fixed = TRUE)[[1]]
      label <- vapply(parts, function(p) {
        j <- which(startsWith(p, fv))[which.max(nchar(fv[startsWith(p, fv)]))]
        rest <- substring(p, nchar(fv[j]) + 1)
        category <- if (coding == "effect") dn[[j]][as.integer(rest)] else rest
        sprintf("%s = %s", fac[j], category)
      }, "")
      list(parameter = paste(label, collapse = " \u00d7 "), estimate = cf[i, 1], se = cf[i, 2],
        z = cf[i, 3], p = cf[i, 4])
    })
  }
  stats_rows <- function(m) lapply(seq_len(nrow(m)), function(i) list(
    k = m[i, "k"], df = m[i, "df"], lr = m[i, "lr"], pearson = m[i, "pearson"],
    plr = pchisq(m[i, "lr"], m[i, "df"], lower.tail = FALSE),
    ppearson = pchisq(m[i, "pearson"], m[i, "df"], lower.tail = FALSE)
  ))
  cells <- r$cells
  ps_json(list(
    factors = fac,
    count = count,
    coding = coding,
    delta = delta,
    n = sum(tab),
    levels = lapply(dn, I),
    higher = stats_rows(r$higher),
    kway = stats_rows(r$kway),
    partial = lapply(seq_len(nrow(r$partial)), function(i) list(
      effect = paste(fac[match(strsplit(r$partial$effect[i], "*", fixed = TRUE)[[1]], fv)], collapse = " \u00d7 "),
      df = r$partial$df[i], chisq = r$partial$chisq[i], p = r$partial$p[i]
    )),
    saturated = param_rows(r$saturated),
    model = if (is.null(r$model)) NULL else list(
      terms = lapply(model, function(t) I(fac[t])),
      lr = r$model$lr,
      pearson = r$model$pearson,
      df = r$model$df,
      plr = pchisq(r$model$lr, r$model$df, lower.tail = FALSE),
      ppearson = pchisq(r$model$pearson, r$model$df, lower.tail = FALSE),
      parameters = param_rows(r$model$coef),
      cells = lapply(seq_len(nrow(cells)), function(i) list(
        categories = I(vapply(seq_along(fv), function(j) as.character(cells[i, j]), "")),
        observed = cells$Freq[i],
        expected = r$model$expected[i],
        residual = r$model$residual[i],
        std = r$model$std[i]
      ))
    ),
    warnings = env$.warnings,
    engine = list(package = "stats", version = as.character(getRversion()))
  ))
}
