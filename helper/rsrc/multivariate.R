# Classical multivariate analyses (Tabachnick & Fidell 2013, chapters 9, 12 and 16), in base R: discriminant
# function analysis. Each card's statistics are written out as script lines (the exported R script runs the same
# lines), and each is checked against the SPSS and SAS output the book prints (src/rengine/multivariate.webr.test.ts).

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
