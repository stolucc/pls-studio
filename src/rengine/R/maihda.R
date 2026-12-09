# Intersectional MAIHDA (Multilevel Analysis of Individual Heterogeneity and Discriminatory Accuracy; Merlo 2018;
# Evans, Williams, Onnela & Subramanian 2018; the tutorial of Evans, Leckie, Subramanian, Bell & Merlo 2024, SSM -
# Population Health 26, 101664): people nested in intersectional strata, every combination of the categories of the
# chosen variables, as the level-2 units of a random-intercept model.
# - Null model (A): the outcome with a random intercept per stratum. Its variance partition coefficient (VPC) is the
#   share of the outcome's variance between strata (for a binary outcome on the latent scale, the individual variance
#   pi^2/3); its stratum predictions are the strata's precision-weighted (shrunken) means.
# - Main-effects model (B): the variables' categories as fixed effects. What remains between strata is what the
#   additive main effects do not explain, the interactions; the proportional change in the between-stratum variance
#   (PCV) is the share the main effects explain. Each stratum's prediction splits into its additive part (the fixed
#   part) and its interaction part (its random effect).
# - Discriminatory accuracy (binary outcome): the area under the ROC curve (AUC) of the predicted probabilities.
# Estimated as the tutorial's tables were (Stata mixed and melogit): maximum likelihood (not REML) for a continuous
# outcome, adaptive Gauss-Hermite quadrature with 7 points for a binary one (fitted to the strata's counts, which
# gives the individual-level fit); stratum effects are posterior means with their posterior SDs; variance confidence
# intervals are Wald intervals on the log standard deviation; a stratum's approximate interval is its prediction
# +/- 1.96 sqrt(se(xb)^2 + sd(u)^2), on the logit scale for a binary outcome.

ps_maihda <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  outcome <- as.character(unlist(req$outcome))
  vars <- unique(as.character(unlist(req$strata)))
  family <- as.character(req$family %||% "gaussian")
  if (length(outcome) != 1) stop("Choose one outcome.")
  if (length(vars) < 2) stop("Choose at least two variables to cross into strata.")
  if (length(vars) > 8) stop("Choose at most eight variables to cross into strata.")
  if (outcome %in% vars) stop("The outcome cannot also define the strata.")
  if (!family %in% c("gaussian", "binomial")) stop("Invalid outcome type in the request.")
  binary <- family == "binomial"
  fr <- ps_long_frame(req, c(outcome, vars))
  v <- fr$v
  y <- unname(v[[outcome]])
  x <- unname(unlist(v[vars]))
  body <- c(
    "library(lme4)",
    sprintf("y <- %s", ps_q(y)),
    sprintf("x <- %s", ps_q(x)),
    "data <- data[complete.cases(data[, c(y, x)]), ]",
    "for (v in x) data[[v]] <- factor(data[[v]])",
    "# The intersectional strata: every combination of the categories that occurs",
    "data$stratum <- interaction(data[x], drop = TRUE, lex.order = TRUE)",
    "main_rhs <- paste(x, collapse = \" + \")",
    "# Numerical second derivatives (for the Wald intervals of the variances)",
    "hessian <- function(f, p, h) {",
    "  k <- length(p)",
    "  H <- matrix(0, k, k)",
    "  for (i in seq_len(k)) for (j in seq_len(k)) {",
    "    ei <- replace(numeric(k), i, h)",
    "    ej <- replace(numeric(k), j, h)",
    "    H[i, j] <- (f(p + ei + ej) - f(p + ei - ej) - f(p - ei + ej) + f(p - ei - ej)) / (4 * h^2)",
    "  }",
    "  H",
    "}",
    "wald <- function(est, se) c(est = exp(2 * est), lo = exp(2 * (est - 1.96 * se)), hi = exp(2 * (est + 1.96 * se)))"
  )
  if (!binary) {
    body <- c(
      body,
      "null <- lme4::lmer(as.formula(paste(y, \"~ 1 + (1 | stratum)\")), data = data, REML = FALSE)",
      "main <- lme4::lmer(as.formula(paste(y, \"~\", main_rhs, \"+ (1 | stratum)\")), data = data, REML = FALSE)",
      "# The log-likelihood in (log sd between strata, log sd within), the fixed effects profiled out by GLS:",
      "# its curvature gives the Wald intervals of both variances on the log-SD scale (as Stata's mixed)",
      "variance_ci <- function(m) {",
      "  X <- model.matrix(m)",
      "  yy <- data[[y]]",
      "  idx <- split(seq_along(yy), data$stratum)",
      "  ll <- function(p) {",
      "    s2u <- exp(2 * p[1])",
      "    s2e <- exp(2 * p[2])",
      "    XtVX <- 0",
      "    XtVy <- 0",
      "    ld <- 0",
      "    for (ii in idx) {",
      "      n <- length(ii)",
      "      a <- s2u / (s2e + n * s2u)",
      "      sx <- colSums(X[ii, , drop = FALSE])",
      "      XtVX <- XtVX + (crossprod(X[ii, , drop = FALSE]) - a * tcrossprod(sx)) / s2e",
      "      XtVy <- XtVy + (crossprod(X[ii, , drop = FALSE], yy[ii]) - a * sx * sum(yy[ii])) / s2e",
      "      ld <- ld + (n - 1) * log(s2e) + log(s2e + n * s2u)",
      "    }",
      "    b <- solve(XtVX, XtVy)",
      "    q <- 0",
      "    for (ii in idx) {",
      "      r <- yy[ii] - X[ii, , drop = FALSE] %*% b",
      "      q <- q + (sum(r^2) - s2u / (s2e + length(ii) * s2u) * sum(r)^2) / s2e",
      "    }",
      "    -0.5 * (ld + q + length(yy) * log(2 * pi))",
      "  }",
      "  p <- log(as.data.frame(VarCorr(m))$sdcor)",
      "  se <- sqrt(diag(solve(-hessian(ll, p, 1e-4))))",
      "  list(between = wald(p[1], se[1]), within = wald(p[2], se[2]))",
      "}",
      "# One row per stratum, its categories and size",
      "strata <- data[!duplicated(data$stratum), c(\"stratum\", x)]",
      "strata <- strata[order(strata$stratum), ]",
      "strata$n <- as.vector(table(data$stratum)[as.character(strata$stratum)])",
      "strata$observed <- as.vector(tapply(data[[y]], data$stratum, mean)[as.character(strata$stratum)])",
      "# Stratum effects: posterior means and SDs (for a linear model, lme4's conditional modes and variances)",
      "effects <- function(m) {",
      "  re <- ranef(m, condVar = TRUE)$stratum",
      "  at <- match(as.character(strata$stratum), rownames(re))",
      "  cbind(u = re[at, 1], sd = sqrt(attr(re, \"postVar\")[1, 1, at]))",
      "}"
    )
  } else {
    body <- c(
      body,
      "if (!all(data[[y]] %in% c(0, 1))) stop(\"A binary outcome must be coded 0 and 1.\")",
      "# The strata's counts: the binomial model of the counts is the individual-level model",
      "data$events <- data[[y]]",
      "data$trials <- 1",
      "strata <- aggregate(as.formula(paste(\"cbind(events, trials) ~ stratum +\", main_rhs)), data = data, FUN = sum)",
      "strata <- strata[order(strata$stratum), ]",
      "strata$n <- strata$trials",
      "strata$observed <- strata$events / strata$trials",
      "control <- glmerControl(optimizer = \"bobyqa\", optCtrl = list(maxfun = 1e5, rhoend = 1e-10))",
      "null <- glmer(cbind(events, trials - events) ~ 1 + (1 | stratum), data = strata, family = binomial,",
      "  nAGQ = 7, control = control)",
      "main <- glmer(as.formula(paste(\"cbind(events, trials - events) ~\", main_rhs, \"+ (1 | stratum)\")),",
      "  data = strata, family = binomial, nAGQ = 7, control = control)",
      "# The deviance in (log sd between strata, fixed effects): its curvature gives the Wald interval of the",
      "# between-stratum variance on the log-SD scale (as Stata's melogit)",
      "variance_ci <- function(m) {",
      "  dev <- update(m, devFunOnly = TRUE)",
      "  p <- c(log(getME(m, \"theta\")), fixef(m))",
      "  ll <- function(q) -0.5 * dev(c(exp(q[1]), q[-1]))",
      "  se <- sqrt(diag(solve(-hessian(ll, p, 1e-3))))[1]",
      "  list(between = wald(p[[1]], se))",
      "}",
      "# Stratum effects: posterior means and SDs, by quadrature over each stratum's random effect",
      "effects <- function(m) {",
      "  xb <- as.vector(model.matrix(m) %*% fixef(m))",
      "  sdu <- getME(m, \"theta\")[[1]]",
      "  grid <- seq(-8, 8, length.out = 4001) * sdu",
      "  t(vapply(seq_len(nrow(strata)), function(j) {",
      "    lp <- dbinom(strata$events[j], strata$trials[j], plogis(xb[j] + grid), log = TRUE) + dnorm(grid, 0, sdu, log = TRUE)",
      "    w <- exp(lp - max(lp))",
      "    w <- w / sum(w)",
      "    u <- sum(w * grid)",
      "    c(u = u, sd = sqrt(sum(w * (grid - u)^2)))",
      "  }, c(u = 0, sd = 0)))",
      "}"
    )
  }
  body <- c(
    body,
    "# Each stratum's prediction: the fixed part (additive main effects) plus its effect (interactions)",
    "predictions <- function(m, rhs) {",
    "  X <- model.matrix(as.formula(paste(\"~\", rhs)), strata)",
    "  xb <- as.vector(X %*% fixef(m))",
    "  se_xb <- sqrt(rowSums((X %*% as.matrix(vcov(m))) * X))",
    "  e <- effects(m)",
    "  se <- sqrt(se_xb^2 + e[, \"sd\"]^2)",
    "  data.frame(xb = xb, u = e[, \"u\"], u_sd = e[, \"sd\"], total = xb + e[, \"u\"],",
    "    lo = xb + e[, \"u\"] - 1.96 * se, hi = xb + e[, \"u\"] + 1.96 * se)",
    "}",
    "between <- function(m) as.data.frame(VarCorr(m))$vcov[1]",
    sprintf("within <- function(m) %s", if (binary) "pi^2 / 3" else "sigma(m)^2"),
    "vpc <- c(null = between(null) / (between(null) + within(null)), main = between(main) / (between(main) + within(main)))",
    "pcv <- (between(null) - between(main)) / between(null)",
    "ci_null <- variance_ci(null)",
    "ci_main <- variance_ci(main)",
    "pred_null <- predictions(null, \"1\")",
    "pred_main <- predictions(main, main_rhs)",
    "fixed <- function(m) {",
    "  b <- fixef(m)",
    "  se <- sqrt(diag(as.matrix(vcov(m))))",
    "  cbind(est = b, se = se, lo = b - 1.96 * se, hi = b + 1.96 * se)",
    "}",
    "fixed_null <- fixed(null)",
    "fixed_main <- fixed(main)",
    "sizes <- c(`100 or more` = sum(strata$n >= 100), `50 or more` = sum(strata$n >= 50),",
    "  `30 or more` = sum(strata$n >= 30), `20 or more` = sum(strata$n >= 20),",
    "  `10 or more` = sum(strata$n >= 10), `fewer than 10` = sum(strata$n < 10))"
  )
  if (binary) {
    body <- c(
      body,
      "# Discriminatory accuracy: the AUC of each person's predicted probability (their stratum's), ties counted half",
      "auc <- function(p) {",
      "  g <- match(p, sort(unique(p)))",
      "  ev <- tapply(strata$events, g, sum)",
      "  ne <- tapply(strata$trials - strata$events, g, sum)",
      "  below <- c(0, cumsum(ne)[-length(ne)])",
      "  sum(ev * (below + ne / 2)) / (sum(ev) * sum(ne))",
      "}",
      "auc_null <- auc(plogis(pred_null$total))",
      "auc_main <- auc(plogis(pred_main$total))"
    )
  }
  inputs <- list(data = fr$data)
  if (export) {
    report <- c(
      "fixed_null", "fixed_main", "ci_null", "ci_main", "vpc", "pcv",
      if (binary) c("auc_null", "auc_main"),
      "sizes",
      "head(cbind(strata[, c(\"stratum\", \"n\")], pred_main)[order(pred_main$total), ], 10)"
    )
    return(ps_script("Intersectional MAIHDA (lme4)", "lme4", inputs, body, report))
  }
  env <- ps_run(body, inputs)
  back <- function(n) fr$back[[n]]
  # Fixed-effect terms by variable and category (treatment coding: the first category is the reference)
  terms_of <- function(fx) {
    rn <- rownames(fx)
    lapply(seq_along(rn), function(i) {
      if (rn[i] == "(Intercept)") {
        return(list(variable = NULL, level = NULL))
      }
      hit <- Filter(function(xv) startsWith(rn[i], xv) && substring(rn[i], nchar(xv) + 1) %in% levels(env$data[[xv]]), env$x)
      xv <- hit[[length(hit)]]
      list(variable = back(xv), level = substring(rn[i], nchar(xv) + 1))
    })
  }
  model_out <- function(fx, ci, which) {
    tm <- terms_of(fx)
    list(
      fixed = lapply(seq_len(nrow(fx)), function(i) c(
        list(est = fx[i, "est"], se = fx[i, "se"], lo = fx[i, "lo"], hi = fx[i, "hi"]),
        tm[[i]]
      )),
      between = as.list(ci$between),
      within = if (!binary) as.list(ci$within),
      vpc = unname(env$vpc[[which]]),
      auc = if (binary) env[[paste0("auc_", which)]],
      logLik = as.numeric(logLik(env[[which]]))
    )
  }
  st <- env$strata
  pn <- env$pred_null
  pm <- env$pred_main
  ps_json(list(
    outcome = outcome,
    family = family,
    strata = I(vars),
    n = nrow(env$data),
    nStrata = nrow(st),
    sizes = as.list(env$sizes),
    pcv = env$pcv,
    null = model_out(env$fixed_null, env$ci_null, "null"),
    main = model_out(env$fixed_main, env$ci_main, "main"),
    levels = lapply(env$x, function(xv) I(levels(env$data[[xv]]))),
    strataRows = lapply(seq_len(nrow(st)), function(j) list(
      levels = I(vapply(env$x, function(xv) as.character(st[[xv]][j]), "")),
      n = st$n[j],
      observed = st$observed[j],
      null = list(total = pn$total[j], lo = pn$lo[j], hi = pn$hi[j]),
      main = list(xb = pm$xb[j], u = pm$u[j], uSd = pm$u_sd[j], total = pm$total[j], lo = pm$lo[j], hi = pm$hi[j])
    )),
    warnings = env$.warnings,
    engine = ps_engine("lme4")
  ))
}
