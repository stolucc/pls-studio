# Validity checks in base R and psych: common method bias (Harman's single-factor
# test, Podsakoff et al. 2003; full-collinearity VIFs, Kock 2015) and the content
# validity index of an item x expert rating matrix (Lynn 1986; Polit & Beck 2006;
# Polit, Beck & Owen 2007). Each function writes the script it runs (exported as
# is); this file shapes the output.

#' Common method bias.
#' - harman: one unrotated component (psych::principal) or factor (psych::fa, minres) of all
#'   the variables, and the share of the total variance it accounts for; the eigenvalues of
#'   the correlation matrix and how many exceed 1.
#' - vif: full-collinearity VIFs: each variable regressed on all the others, VIF = 1 / (1 - R²),
#'   read from the inverse of the correlation matrix.
#' The variables are data columns, the model's indicators, or the PLS construct scores (the
#' client sends whichever as `data`). Complete cases only.
ps_cmb <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  type <- req$type %||% "harman"
  if (!type %in% c("harman", "vif")) stop("Invalid common method bias test in the request.")
  extraction <- req$extraction %||% "pca"
  if (!extraction %in% c("pca", "fa")) stop("Invalid extraction in the request.")
  vars <- unlist(req$vars)
  need <- if (type == "harman") 3 else 2
  if (length(vars) < need) stop(sprintf("Choose at least %d variables.", need))
  fr <- ps_long_frame(req, vars)
  v <- ps_lookup(fr$v, vars)
  body <- c(
    sprintf("X <- data[complete.cases(data[, %s]), %s, drop = FALSE]", ps_q(v), ps_q(v)),
    "R <- cor(X)"
  )
  body <- c(body, if (type == "harman") {
    c(
      "ev <- eigen(R, symmetric = TRUE, only.values = TRUE)$values  # eigenvalues of the correlation matrix",
      "suppressPackageStartupMessages(library(psych))",
      if (extraction == "pca") {
        "h <- principal(X, nfactors = 1, rotate = \"none\")  # one unrotated principal component (Harman's test as most papers run it)"
      } else {
        "h <- fa(X, nfactors = 1, fm = \"minres\", rotate = \"none\")  # one unrotated common factor (minimum residual)"
      },
      "share <- h$Vaccounted[\"Proportion Var\", 1]  # the share of the total variance the single factor accounts for"
    )
  } else {
    c(
      "# Full-collinearity VIFs (Kock 2015): each variable on all the others; the diagonal of the inverse correlation matrix is 1 / (1 - R²).",
      "vif <- diag(solve(R))",
      "r2 <- 1 - 1 / vif"
    )
  })
  inputs <- list(data = fr$data)
  title <- if (type == "harman") {
    "Harman's single-factor test (psych)"
  } else {
    "Full-collinearity VIFs (Kock 2015)"
  }
  if (export) {
    return(ps_script(
      title, if (type == "harman") "psych" else character(0), inputs, body,
      if (type == "harman") c("ev", "share", "h$loadings") else "data.frame(VIF = vif, R2 = r2)"
    ))
  }
  env <- ps_run(body, inputs)
  n <- nrow(env$X)
  out <- if (type == "harman") {
    ev <- env$ev
    ld <- unname(env$h$loadings[, 1])
    list(
      extraction = extraction, share = unname(env$share), ssLoadings = unname(env$h$Vaccounted["SS loadings", 1]),
      eigenvalues = I(ev), proportions = I(ev / length(ev)), kaiser = sum(ev > 1),
      loadings = lapply(seq_along(vars), function(i) list(variable = vars[i], loading = ld[i]))
    )
  } else {
    list(
      rows = lapply(
        seq_along(vars),
        function(i) list(variable = vars[i], vif = unname(env$vif[i]), r2 = unname(env$r2[i]))
      ),
      maxVif = max(env$vif)
    )
  }
  ps_json(c(list(type = type, vars = I(vars), n = n), out, list(
    warnings = env$.warnings,
    engine = if (type == "harman") ps_engine("psych") else list(package = "stats", version = as.character(getRversion()))
  )))
}

#' Content validity index of an item x expert matrix of relevance ratings (one row per item,
#' one column per expert; `threshold`: a rating at or above it counts as relevant, 3 on the
#' usual 1-4 scale). Per item: the experts who rated it (N), how many found it relevant (A),
#' I-CVI = A / N (Lynn 1986), the probability of chance agreement pc = C(N, A) 0.5^N and the
#' modified kappa k* = (I-CVI - pc) / (1 - pc) (Polit, Beck & Owen 2007). For the scale:
#' S-CVI/Ave (the mean I-CVI) and S-CVI/UA (the share of items every expert found relevant)
#' (Polit & Beck 2006), and the proportion of items each expert found relevant.
ps_cvi <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  experts <- unlist(req$raters)
  if (length(experts) < 2) stop("Choose at least two experts' columns.")
  item <- req$item %||% ""
  if (!is.character(item) || length(item) != 1) stop("Invalid item column in the request.")
  if (nzchar(item) && item %in% experts) stop("The item column cannot be a rater's ratings.")
  threshold <- ps_number(req$threshold %||% 3, "relevance threshold")
  fr <- ps_long_frame(req, c(if (nzchar(item)) item, experts))
  v <- ps_lookup(fr$v, experts)
  body <- c(
    sprintf("X <- data[, %s, drop = FALSE]  # one row per item, one column per expert", ps_q(v)),
    "X <- X[rowSums(!is.na(X)) > 0, , drop = FALSE]  # (items nobody rated are dropped)",
    sprintf(
      "rel <- X >= %s  # relevant: rated %s or higher",
      format(threshold, digits = 15),
      format(threshold, digits = 15)
    ),
    "N <- rowSums(!is.na(rel))  # experts who rated the item",
    "A <- rowSums(rel, na.rm = TRUE)  # experts who found it relevant",
    "icvi <- A / N  # item-level CVI (Lynn 1986)",
    "pc <- choose(N, A) * 0.5^N  # probability of A of N experts agreeing by chance (Polit, Beck & Owen 2007)",
    "kappa <- (icvi - pc) / (1 - pc)  # modified kappa k*",
    "scviAve <- mean(icvi)  # S-CVI/Ave: the mean I-CVI",
    "scviUA <- mean(A == N)  # S-CVI/UA: items every expert found relevant",
    "expertProportion <- colMeans(rel, na.rm = TRUE)  # the share of items each expert found relevant"
  )
  inputs <- list(data = fr$data)
  if (export) {
    return(ps_script(
      "Content validity index", character(0), inputs, body,
      c("data.frame(N, A, icvi, pc, kappa)", "c(scviAve = scviAve, scviUA = scviUA)", "expertProportion")
    ))
  }
  env <- ps_run(body, inputs)
  if (!nrow(env$X)) stop("No item has a rating.")
  kept <- as.integer(rownames(env$X))
  labels <- if (nzchar(item)) {
    x <- fr$data[[fr$v[[item]]]][kept]
    l <- unlist(req$categories[[item]])
    # The item column's category labels when every value has one, else the values themselves
    has_labels <- !is.null(l) && all(is.na(x) | x %in% seq_along(l))
    named <- if (has_labels) l[x] else format(x, trim = TRUE)
    ifelse(is.na(x), sprintf("Item %d", kept), named)
  } else {
    sprintf("Item %d", kept)
  }
  ps_json(list(
    experts = I(experts), threshold = threshold, nItems = nrow(env$X),
    items = lapply(
      seq_len(nrow(env$X)),
      function(i) list(item = labels[i], n = unname(env$N[i]), agree = unname(env$A[i]), icvi = unname(env$icvi[i]), pc = unname(env$pc[i]), kappa = unname(env$kappa[i]))
    ),
    scviAve = env$scviAve, scviUA = env$scviUA,
    expertProportions = lapply(
      seq_along(experts),
      function(j) list(expert = experts[j], proportion = unname(env$expertProportion[j]), rated = sum(!is.na(env$X[[j]])))
    ),
    warnings = env$.warnings, engine = list(package = "stats", version = as.character(getRversion()))
  ))
}

#' Method variance, as Richardson, Simmering & Sturman (2009) implemented each technique on the diagram's
#' constructs (complete cases, ML, lavaan):
#' - marker: Lindell & Whitney's (2001) correlational marker. Each construct is the mean of its items; r_S is
#'   the smallest positive correlation of the marker construct with a substantive one; every correlation of two
#'   substantive constructs is corrected to r_A = (r - r_S) / (1 - r_S) and tested on N - 3 df (as the DMAR
#'   package implements it). A correction that changes the correlations indicates CMV; a correlation significant
#'   before and not after indicates bias.
#' - cfamarker: the CFA marker technique (Williams & Anderson 1994; Williams, Hartman & Cavazotte): a CFA of all
#'   constructs; Baseline (the marker's loadings and residual variances fixed at their CFA values, the marker
#'   uncorrelated with the substantive constructs); Method-C (the marker also loads on every substantive item,
#'   the loadings equal); Method-U (those loadings free); Method-R (the better of C and U with the substantive
#'   correlations fixed at their Baseline values). Baseline vs Method-C: CMV; C vs U: unequal method effects;
#'   C or U vs R: bias. The corrected correlations: the better method model's. Williams, Hartman & Cavazotte's
#'   (2010) Phase II: total reliability of each construct from the Baseline Model (Equation 1), substantive and
#'   method reliability from the better method model (Equations 2, 3), completely standardised; Phase III: Method-S
#'   models, the method loadings fixed at estimate + z SE (alpha .05 and .01) and the correlations re-estimated.
#' - measured: measured method factors (Williams & Anderson 1994): one or more constructs measuring a source of method
#'   variance (negative affectivity, social desirability), correlated with each other, uncorrelated with the
#'   substantive constructs and loading on every substantive item; the substantive model is the diagram's paths among
#'   the substantive constructs (exogenous ones correlated; no paths: a CFA). Models: no method effects; method
#'   effects free; each method factor's loadings equal within each construct, then across all of them, each kept
#'   unless rejected (alpha .05); restricted (the accepted model with the substantive parameters, the paths, the
#'   residual variances of the endogenous constructs and the covariances of the exogenous ones, held at their values
#'   without method effects); the relative null models (Mulaik et al. 1989; those paths and covariances at 0) with
#'   and without method effects. Each model is fitted from lavaan's start values and from the estimates of models
#'   nested in it, and the lowest chi-square kept: the method loadings trade off against the substantive relations
#'   and the likelihood has local minima (the published Model 1 and Model 7 values of Williams & Anderson are one of
#'   each).
#' - ulmc: the unmeasured latent method construct (Williams, Cote & Buckley 1989): trait-only (a CFA of the
#'   substantive constructs), method-only (one factor of all items), trait/method (the CFA plus a method factor,
#'   variance 1 and uncorrelated with the constructs, loading on every item), trait/method-R (the substantive
#'   correlations fixed at their trait-only values). Trait/method vs trait-only: CMV; vs R: bias.
ps_method_variance <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  technique <- req$technique %||% ""
  if (!technique %in% c("marker", "cfamarker", "ulmc", "measured")) stop("Invalid method-variance technique in the request.")
  cons <- req$constructs
  if (!length(cons)) stop("Draw the constructs first.")
  cname <- vapply(cons, function(k) as.character(k$name), "")
  marker <- if (technique == "measured") as.character(unlist(req$methods)) else as.character(req$marker %||% "")
  needs_marker <- technique != "ulmc"
  if (technique == "measured" && !length(marker)) stop("Choose the method constructs.")
  if (needs_marker && (!length(marker) || !all(marker %in% cname))) stop(if (technique == "measured") "Choose the method constructs." else "Choose the marker construct.")
  subs <- if (needs_marker) setdiff(cname, marker) else cname
  if (length(subs) < 2) stop("At least two substantive constructs are needed.")
  items_of <- lapply(cons, function(k) as.character(unlist(k$indicators)))
  names(items_of) <- cname
  # (the constructs measure distinct items: an item in two constructs would make the method loadings ambiguous)
  all_items <- unlist(items_of[c(subs, if (needs_marker) marker)])
  if (anyDuplicated(all_items)) stop("Each item can belong to one construct only.")
  short <- names(Filter(function(v) length(v) < 2, items_of[c(subs, if (needs_marker) marker)]))
  if (length(short)) stop(sprintf("\"%s\" needs at least two items.", short[1]))
  fr <- ps_long_frame(req, unname(all_items))
  v <- function(x) ps_lookup(fr$v, x)
  fid <- ps_ident(cname)
  for (j in seq_along(fid)) while (fid[j] %in% fr$v || fid[j] %in% fid[-j] || fid[j] == "method") fid[j] <- paste0(fid[j], "_lv")
  fid <- setNames(fid, cname)
  item_list <- paste0(
    "items <- list(",
    paste(vapply(c(subs, if (needs_marker) marker), function(k) sprintf("%s = %s", fid[[k]], ps_q(v(items_of[[k]]))), ""), collapse = ", "),
    ")"
  )
  body <- c(
    sprintf("subs <- %s", ps_q(unname(fid[subs]))),
    item_list,
    "vars <- unlist(items, use.names = FALSE)",
    "X <- data[complete.cases(data[, vars]), vars]",
    "meas <- function(f) sprintf('%s =~ %s', f, paste(items[[f]], collapse = ' + '))",
    "pairs <- t(combn(subs, 2))  # every pair of substantive constructs",
    "# chi-square difference of nested models (restricted against general)",
    "ok <- function(fit) lavInspect(fit, 'converged')",
    "lrt <- function(restricted, general) {",
    "  if (!ok(restricted) || !ok(general)) return(c(chisq = NA, df = NA, p = NA))  # (a model that did not converge: no test)",
    "  a <- fitMeasures(restricted, c('chisq', 'df')); b <- fitMeasures(general, c('chisq', 'df'))",
    "  d <- unname(a['chisq'] - b['chisq']); ddf <- unname(a['df'] - b['df'])",
    "  c(chisq = d, df = ddf, p = pchisq(d, ddf, lower.tail = FALSE))",
    "}",
    "std_cor <- function(fit) {",
    "  if (!ok(fit)) return(rep(NA_real_, nrow(pairs)))",
    "  ss <- standardizedSolution(fit, se = FALSE)",
    "  apply(pairs, 1, function(p) ss$est.std[ss$op == '~~' & ((ss$lhs == p[1] & ss$rhs == p[2]) | (ss$lhs == p[2] & ss$rhs == p[1]))][1])",
    "}",
    "cor_p <- function(fit) {  # the p-values of the standardised substantive correlations",
    "  if (!ok(fit)) return(rep(NA_real_, nrow(pairs)))",
    "  ss <- standardizedSolution(fit)",
    "  apply(pairs, 1, function(p) ss$pvalue[ss$op == '~~' & ((ss$lhs == p[1] & ss$rhs == p[2]) | (ss$lhs == p[2] & ss$rhs == p[1]))][1])",
    "}",
    "fixed_cov <- function(fit) {  # the substantive covariances held at a model's estimates",
    "  pe <- parameterEstimates(fit)",
    "  apply(pairs, 1, function(p) sprintf('%s ~~ %.17g*%s', p[1], pe$est[pe$op == '~~' & ((pe$lhs == p[1] & pe$rhs == p[2]) | (pe$lhs == p[2] & pe$rhs == p[1]))][1], p[2]))",
    "}"
  )
  if (technique == "measured") {
    paths <- Filter(function(p) all(c(p$from, p$to) %in% subs), req$paths %||% list())
    pfrom <- vapply(paths, function(p) fid[[as.character(p$from)]], "")
    pto <- vapply(paths, function(p) fid[[as.character(p$to)]], "")
    body <- c(
      body,
      sprintf("methods <- %s", ps_q(unname(fid[marker]))),
      sprintf("pfrom <- %s; pto <- %s  # the paths among the substantive constructs", ps_q(pfrom), ps_q(pto)),
      "endo <- unique(pto); exo <- setdiff(subs, endo)",
      "exo_pairs <- if (length(exo) > 1) t(combn(exo, 2)) else matrix(character(0), 0, 2)",
      "# the substantive parameters: free, held at their values without method effects ('fixed'), or 0 (relative null)",
      "sub_part <- function(how = 'free') {",
      "  pe0 <- if (how == 'fixed') parameterEstimates(fit_none) else NULL",
      "  v <- function(l, op, r) switch(how, free = '', zero = '0*', fixed = sprintf('%.17g*', pe0$est[pe0$lhs == l & pe0$op == op & pe0$rhs == r][1]))",
      "  c(unlist(Map(function(y, x) sprintf('%s ~ %s%s', y, v(y, '~', x), x), pto, pfrom)),",
      "    if (how == 'fixed') vapply(endo, function(y) sprintf('%s ~~ %s%s', y, v(y, '~~', y), y), ''),",
      "    unlist(lapply(seq_len(nrow(exo_pairs)), function(i) sprintf('%s ~~ %s%s', exo_pairs[i, 1], v(exo_pairs[i, 1], '~~', exo_pairs[i, 2]), exo_pairs[i, 2]))))",
      "}",
      "# the method factors: correlated with each other, uncorrelated with the substantive constructs",
      "mcov <- c(if (length(methods) > 1) apply(t(combn(methods, 2)), 1, function(p) sprintf('%s ~~ %s', p[1], p[2])),",
      "  sprintf('%s ~~ 0*%s', rep(methods, each = length(subs)), rep(subs, length(methods))))",
      "base_of <- function(sub = 'free') c(sapply(c(subs, methods), meas), sub_part(sub), mcov)",
      "# a method factor's loadings on the substantive items: one per item, one per construct, or one for all",
      "mload <- function(m, how) sprintf('%s =~ %s', m, paste(unlist(lapply(subs, function(f)",
      "  paste0(switch(how, free = '', within = sprintf('%s_%s*', m, f), across = sprintf('%s_all*', m)), items[[f]]))), collapse = ' + '))",
      "model_of <- function(how, sub = 'free') c(base_of(sub), unlist(Map(mload, names(how), how)))",
      "# the likelihood has local minima (the method loadings trade off against the substantive relations): every model",
      "# is fitted from lavaan's start values and from the estimates of models nested in it, the lowest chi-square kept",
      "fit_one <- function(m, start = NULL) suppressWarnings(if (is.null(start)) sem(paste(m, collapse = '\\n'), data = X) else sem(paste(m, collapse = '\\n'), data = X, start = start))",
      "chi <- function(f) if (ok(f)) unname(fitMeasures(f, 'chisq')) else Inf",
      "fit_best <- function(m, starts = list()) {",
      "  fits <- c(list(fit_one(m)), lapply(starts, function(s) fit_one(m, s)))",
      "  fits[[which.min(sapply(fits, chi))]]",
      "}",
      "fit_none <- fit_best(base_of())  # no method effects",
      "how <- setNames(rep('free', length(methods)), methods)",
      "fit_within <- fit_best(model_of(setNames(rep('within', length(methods)), methods)), list(fit_none))",
      "fit_free <- fit_best(model_of(how), list(fit_none, fit_within))  # method effects free",
      "test_cmv <- lrt(fit_none, fit_free)",
      "# each method factor's loadings equal within each construct, then across the constructs, kept unless rejected",
      "cur <- fit_free; steps <- list()",
      "for (kind in c('within', 'across')) for (m in methods) {",
      "  if (kind == 'across' && how[[m]] != 'within') next",
      "  h <- how; h[[m]] <- kind",
      "  f <- fit_best(model_of(h), list(cur))",
      "  t <- lrt(f, cur)",
      "  steps[[length(steps) + 1]] <- list(kind = kind, method = m, fit = f, test = t)",
      "  if (isTRUE(unname(t['p'] >= .05))) { how <- h; cur <- f }",
      "}",
      "final <- cur",
      "fit_r <- fit_best(model_of(how, 'fixed'), list(final))  # restricted: the substantive parameters without method effects",
      "test_bias <- lrt(fit_r, final)",
      "fit_null0 <- fit_best(base_of('zero'))  # relative null without method effects",
      "fit_nullm <- fit_best(model_of(how, 'zero'), list(final, fit_null0))  # relative null with method effects",
      "test_relations <- lrt(fit_nullm, final)",
      "absolute <- fitMeasures(fit_none, c('baseline.chisq', 'baseline.df', 'baseline.pvalue'))  # the independence model",
      "cor_lv <- function(fit) if (!ok(fit)) rep(NA_real_, nrow(pairs)) else { R <- lavInspect(fit, 'cor.lv'); apply(pairs, 1, function(p) R[p[1], p[2]]) }",
      "r_none <- cor_lv(fit_none); r_final <- cor_lv(final)",
      "proper <- ok(final) && isTRUE(suppressWarnings(lavInspect(final, 'post.check')))",
      "ssf <- if (ok(final)) standardizedSolution(final, se = FALSE) else NULL",
      "method_loading <- do.call(rbind, lapply(methods, function(m) data.frame(method = m, item = sitems, loading = sapply(sitems, function(i)",
      "  if (is.null(ssf)) NA_real_ else ssf$est.std[ssf$op == '=~' & ssf$lhs == m & ssf$rhs == i][1]))))"
    )
    body <- append(body, "sitems <- unlist(items[subs], use.names = FALSE)", after = which(body == "vars <- unlist(items, use.names = FALSE)"))
    report <- c(
      "sapply(c(list(None = fit_none, Free = fit_free), setNames(lapply(steps, `[[`, 'fit'), sapply(steps, function(s) paste(s$method, s$kind))), list(Restricted = fit_r, RelativeNullMethod = fit_nullm, RelativeNull = fit_null0)), fitMeasures, c('chisq', 'df', 'cfi', 'rmsea'))",
      "absolute  # the independence model",
      "rbind(cmv = test_cmv, do.call(rbind, setNames(lapply(steps, `[[`, 'test'), sapply(steps, function(s) paste(s$method, s$kind)))), bias = test_bias, relations = test_relations)",
      "how  # the accepted method loadings",
      "data.frame(pairs, uncorrected = r_none, corrected = r_final)",
      "method_loading"
    )
  } else if (technique == "marker") {
    body <- c(
      body,
      sprintf("marker <- %s", ps_q(fid[[marker]])),
      "scores <- sapply(c(subs, marker), function(f) rowMeans(X[, items[[f]], drop = FALSE]))  # each construct: the mean of its items",
      "R <- cor(scores); n <- nrow(X)",
      "rm <- R[marker, subs]",
      "rS <- if (any(rm > 0)) min(rm[rm > 0]) else 0  # the smallest positive correlation with the marker (Lindell & Whitney 2001)",
      "r <- apply(pairs, 1, function(p) R[p[1], p[2]])",
      "p_r <- 2 * pt(-abs(r * sqrt((n - 2) / (1 - r^2))), n - 2)",
      "rA <- (r - rS) / (1 - rS)  # the correlation corrected for CMV",
      "tA <- rA * sqrt((n - 3) / (1 - rA^2)); p_A <- 2 * pt(-abs(tA), n - 3)  # on N - 3 df",
      "# coefficient alpha of each construct's items",
      "alpha <- sapply(c(subs, marker), function(f) {",
      "  v <- X[, items[[f]], drop = FALSE]; k <- ncol(v)",
      "  k / (k - 1) * (1 - sum(apply(v, 2, var)) / var(rowSums(v)))",
      "})",
      "# corrected for unreliability as well (Equation 6): the correlations disattenuated, rS by the reliabilities of the",
      "# marker and of the construct it correlates with",
      "kS <- if (rS > 0) names(rm)[which(rm == rS)][1] else NA",
      "rS_hat <- if (rS > 0) rS / sqrt(alpha[[marker]] * alpha[[kS]]) else 0",
      "r_hat <- apply(pairs, 1, function(p) R[p[1], p[2]] / sqrt(alpha[[p[1]]] * alpha[[p[2]]]))",
      "rD <- (r_hat - rS_hat) / (1 - rS_hat)  # no significance test: its sampling distribution is not that of rA",
      "# sensitivity (step 6): rS replaced by upper points of its confidence interval, Equation 2 (Fisher z, N - 3)",
      "levels <- c(.25, .05, .01)",
      "z_a <- qnorm(1 - levels / 2)",
      "rS_up <- tanh(atanh(rS) + z_a / sqrt(n - 3))",
      "sens_r <- sapply(rS_up, function(s) (r - s) / (1 - s))",
      "sens_p <- apply(sens_r, 2, function(x) 2 * pt(-abs(x * sqrt((n - 3) / (1 - x^2))), n - 3))"
    )
    report <- c("rS", "alpha", "data.frame(pairs, r, p_r, rA, tA, p_A, rD)", "data.frame(level = levels, z = z_a, rS = rS_up)", "sens_r")
  } else if (technique == "cfamarker") {
    body <- c(
      body,
      sprintf("marker <- %s", ps_q(fid[[marker]])),
      "mitems <- items[[marker]]; sitems <- unlist(items[subs], use.names = FALSE)",
      "fit_cfa <- cfa(paste(sapply(c(subs, marker), meas), collapse = '\\n'), data = X)",
      "pe <- parameterEstimates(fit_cfa)",
      "lam <- sapply(mitems, function(i) pe$est[pe$op == '=~' & pe$lhs == marker & pe$rhs == i])",
      "th <- sapply(mitems, function(i) pe$est[pe$op == '~~' & pe$lhs == i & pe$rhs == i])",
      "# Baseline: the marker's loadings and residual variances fixed at their CFA values, uncorrelated with the constructs",
      "baseline <- c(sapply(subs, meas), sprintf('%s =~ %s', marker, paste(sprintf('%.17g*%s', lam, mitems), collapse = ' + ')),",
      "  sprintf('%s ~~ %.17g*%s', mitems, th, mitems), sprintf('%s ~~ 0*%s', marker, subs))",
      "fit_base <- cfa(paste(baseline, collapse = '\\n'), data = X)",
      "method_c <- c(baseline, sprintf('%s =~ %s', marker, paste(sprintf('mc*%s', sitems), collapse = ' + ')))  # equal method loadings",
      "method_u <- c(baseline, sprintf('%s =~ %s', marker, paste(sprintf('NA*%s', sitems), collapse = ' + ')))  # free method loadings",
      "fit_c <- cfa(paste(method_c, collapse = '\\n'), data = X)",
      "fit_u <- cfa(paste(method_u, collapse = '\\n'), data = X)",
      "test_cmv <- lrt(fit_base, fit_c); test_equal <- lrt(fit_c, fit_u)",
      "unequal <- isTRUE(unname(test_equal['p'] < .05))  # Method-U fits better: unequal (congeneric) method effects",
      "best <- if (unequal) fit_u else fit_c",
      "# (started from the better model's estimates: the default start variances clash with the fixed covariances)",
      "fit_r <- cfa(paste(c(if (unequal) method_u else method_c, fixed_cov(fit_base)), collapse = '\\n'), data = X, start = best)",
      "test_bias <- lrt(fit_r, best)",
      "r_base <- std_cor(fit_base); r_best <- std_cor(best)",
      "ssb <- if (ok(best)) standardizedSolution(best, se = FALSE) else NULL",
      "method_loading <- sapply(sitems, function(i) if (is.null(ssb)) NA_real_ else ssb$est.std[ssb$op == '=~' & ssb$lhs == marker & ssb$rhs == i][1])",
      "# Phase II (Williams, Hartman & Cavazotte 2010, Equations 1-3), completely standardised estimates: total",
      "# reliability from the Baseline Model; substantive and method reliability from the better method model",
      "std_of <- function(ss, op, f, i) ss$est.std[ss$op == op & ss$lhs == f & ss$rhs == i][1]",
      "ssbase <- if (ok(fit_base)) standardizedSolution(fit_base, se = FALSE) else NULL",
      "r_total <- sapply(c(subs, marker), function(f) {",
      "  if (is.null(ssbase)) return(NA_real_)",
      "  l <- sum(sapply(items[[f]], function(i) std_of(ssbase, '=~', f, i)))",
      "  e <- sum(sapply(items[[f]], function(i) std_of(ssbase, '~~', i, i)))",
      "  l^2 / (l^2 + e)",
      "})",
      "decomposed <- t(sapply(subs, function(f) {",
      "  if (is.null(ssb)) return(c(substantive = NA_real_, method = NA_real_))",
      "  s <- sum(sapply(items[[f]], function(i) std_of(ssb, '=~', f, i)))^2",
      "  m <- sum(sapply(items[[f]], function(i) std_of(ssb, '=~', marker, i)))^2",
      "  e <- sum(sapply(items[[f]], function(i) std_of(ssb, '~~', i, i)))",
      "  c(substantive = s / (s + m + e), method = m / (s + m + e))",
      "}))",
      "marker_percent <- 100 * decomposed[, 'method'] / r_total[subs]  # the method reliability as a percentage of the total",
      "# Phase III: Method-S, the method loadings fixed at the upper limits of their confidence intervals",
      "# (unstandardised estimate + z SE, z for alpha = .05 and .01) and the substantive correlations re-estimated",
      "s_levels <- c(.05, .01); z_s <- qnorm(1 - s_levels / 2)",
      "peb <- parameterEstimates(best)",
      "ml_est <- sapply(sitems, function(i) peb$est[peb$op == '=~' & peb$lhs == marker & peb$rhs == i][1])",
      "ml_se <- sapply(sitems, function(i) peb$se[peb$op == '=~' & peb$lhs == marker & peb$rhs == i][1])",
      "method_s <- function(z) c(baseline, sprintf('%s =~ %s', marker, paste(sprintf('%.17g*%s', ml_est + z * ml_se, sitems), collapse = ' + ')))",
      "fit_s <- lapply(z_s, function(z) if (ok(best)) cfa(paste(method_s(z), collapse = '\\n'), data = X) else NULL)",
      "r_s <- sapply(fit_s, function(f) if (is.null(f)) rep(NA_real_, nrow(pairs)) else std_cor(f))",
      "p_s <- sapply(fit_s, function(f) if (is.null(f)) rep(NA_real_, nrow(pairs)) else cor_p(f))"
    )
    report <- c(
      "sapply(list(CFA = fit_cfa, Baseline = fit_base, MethodC = fit_c, MethodU = fit_u, MethodR = fit_r), fitMeasures, c('chisq', 'df', 'cfi', 'rmsea'))",
      "rbind(cmv = test_cmv, unequal = test_equal, bias = test_bias)",
      "data.frame(pairs, uncorrected = r_base, corrected = r_best)",
      "method_loading^2  # the share of each item's variance from the marker",
      "data.frame(total = r_total[subs], decomposed, percent = marker_percent)  # Phase II",
      "data.frame(pairs, MethodS05 = r_s[, 1], MethodS01 = r_s[, 2])  # Phase III"
    )
  } else {
    body <- c(
      body,
      "sitems <- unlist(items[subs], use.names = FALSE)",
      "trait <- sapply(subs, meas)",
      "fit_trait <- cfa(paste(trait, collapse = '\\n'), data = X)",
      "fit_mo <- cfa(sprintf('method =~ %s', paste(sitems, collapse = ' + ')), data = X, std.lv = TRUE)  # method only",
      sprintf("equal <- %s  # one method loading for every item", if (identical(req$methodLoadings, "equal")) "TRUE" else "FALSE"),
      "# the method factor: variance 1, uncorrelated with the constructs, loading on every item (free loadings from the start value s0)",
      "method_at <- function(s0) c(",
      "  # (NA* frees the first loading, which lavaan would otherwise fix at 1)",
      "  sprintf('method =~ NA*%s + %s', sitems[1], paste(sprintf('%sstart(%s)*%s', if (equal) 'ml*' else '', s0, sitems), collapse = ' + ')),",
      "  'method ~~ 1*method', sprintf('method ~~ 0*%s', subs))",
      "# The trait/method model's likelihood can have local minima and flat stretches (the method factor trades off",
      "# against the trait correlations): it is fitted from several start values and the lowest chi-square kept. If",
      "# that solution is improper, or fits as good as it disagree on the trait correlations, there is no usable",
      "# unique solution.",
      "proper <- function(f) ok(f) && isTRUE(suppressWarnings(lavInspect(f, 'post.check')))",
      "fit_tm_from <- function(extra = NULL) {",
      "  fits <- lapply(seq(0.1, 0.7, by = 0.2), function(s0) suppressWarnings(cfa(paste(c(trait, method_at(s0), extra), collapse = '\\n'), data = X)))",
      "  if (!any(sapply(fits, ok))) return(list(fit = fits[[1]], unique = FALSE))",
      "  fits <- Filter(ok, fits)",
      "  chi <- sapply(fits, fitMeasures, 'chisq')",
      "  best <- fits[chi <= min(chi) + 1e-3 * max(1, min(chi))]",
      "  r <- sapply(best, std_cor)",
      "  spread <- if (is.matrix(r)) max(apply(r, 1, function(x) diff(range(x)))) else diff(range(r))",
      "  list(fit = fits[[which.min(chi)]], unique = isTRUE(spread <= 0.01))",
      "}",
      "tm <- fit_tm_from(); fit_tm <- tm$fit",
      "tm_r <- fit_tm_from(fixed_cov(fit_trait)); fit_r <- tm_r$fit",
      "unique <- tm$unique && tm_r$unique; improper <- !proper(fit_tm) || !proper(fit_r)",
      "identified <- unique && !improper",
      "test_cmv <- if (identified) lrt(fit_trait, fit_tm) else c(chisq = NA, df = NA, p = NA)",
      "test_bias <- if (identified) lrt(fit_r, fit_tm) else c(chisq = NA, df = NA, p = NA)",
      "r_trait <- std_cor(fit_trait); r_tm <- if (identified) std_cor(fit_tm) else rep(NA_real_, nrow(pairs))",
      "sst <- if (identified) standardizedSolution(fit_tm, se = FALSE) else NULL",
      "method_loading <- sapply(sitems, function(i) if (is.null(sst)) NA_real_ else sst$est.std[sst$op == '=~' & sst$lhs == 'method' & sst$rhs == i][1])"
    )
    report <- c(
      "sapply(list(TraitOnly = fit_trait, MethodOnly = fit_mo, TraitMethod = fit_tm, TraitMethodR = fit_r), fitMeasures, c('chisq', 'df', 'cfi', 'rmsea'))",
      "rbind(cmv = test_cmv, bias = test_bias)",
      "data.frame(pairs, uncorrected = r_trait, corrected = r_tm)",
      "method_loading^2  # the share of each item's variance from the method factor"
    )
  }
  inputs <- list(data = fr$data)
  title <- c(marker = "Correlational marker (Lindell & Whitney 2001)", cfamarker = "CFA marker technique (Williams et al.)", ulmc = "Unmeasured latent method construct", measured = "Measured method factors (Williams & Anderson 1994)")[[technique]]
  pkgs <- if (technique == "marker") character(0) else "lavaan"
  if (export) return(ps_script(title, pkgs, inputs, c(if (length(pkgs)) "suppressPackageStartupMessages(library(lavaan))", body), report))
  env <- ps_run(c(if (length(pkgs)) "suppressPackageStartupMessages(library(lavaan))", body), inputs)
  back <- setNames(cname, fid[cname])
  item_back <- fr$back
  pair_rows <- function(...) {
    cols <- list(...)
    lapply(seq_len(nrow(env$pairs)), function(i) c(list(a = back[[env$pairs[i, 1]]], b = back[[env$pairs[i, 2]]]), lapply(cols, function(x) unname(x[i]))))
  }
  fit_row <- function(name, fit) {
    conv <- lavInspect(fit, "converged")
    fm <- if (conv) fitMeasures(fit, c("chisq", "df", "pvalue", "cfi", "rmsea")) else c(chisq = NA, df = NA, pvalue = NA, cfi = NA, rmsea = NA)
    list(model = name, chisq = unname(fm["chisq"]), df = unname(fm["df"]), p = unname(fm["pvalue"]), cfi = unname(fm["cfi"]), rmsea = unname(fm["rmsea"]), converged = conv)
  }
  test <- function(name, x) list(test = name, chisq = unname(x["chisq"]), df = unname(x["df"]), p = unname(x["p"]))
  shares <- function() lapply(seq_along(env$method_loading), function(i) list(item = item_back[[names(env$method_loading)[i]]], loading = unname(env$method_loading[i])))
  out <- switch(technique,
    marker = list(
      rS = env$rS,
      markerCorrelations = lapply(seq_along(subs), function(i) list(construct = back[[names(env$rm)[i]]], r = unname(env$rm[i]))),
      pairs = pair_rows(r = env$r, p = env$p_r, corrected = env$rA, t = env$tA, pCorrected = env$p_A, disattenuated = env$rD),
      reliability = lapply(names(env$alpha), function(f) list(construct = back[[f]], alpha = unname(env$alpha[[f]]))),
      rSConstruct = if (is.na(env$kS)) NULL else back[[env$kS]],
      rSDisattenuated = env$rS_hat,
      sensitivity = lapply(seq_along(env$levels), function(j) list(
        level = env$levels[j], z = env$z_a[j], rS = env$rS_up[j],
        corrected = unname(as.numeric(matrix(env$sens_r, ncol = length(env$levels))[, j])),
        p = unname(as.numeric(matrix(env$sens_p, ncol = length(env$levels))[, j]))
      ))
    ),
    cfamarker = list(
      fits = list(fit_row("CFA", env$fit_cfa), fit_row("Baseline", env$fit_base), fit_row("Method-C", env$fit_c), fit_row("Method-U", env$fit_u), fit_row("Method-R", env$fit_r)),
      tests = list(test("cmv", env$test_cmv), test("unequal", env$test_equal), test("bias", env$test_bias)),
      unequal = isTRUE(unname(env$unequal)),
      pairs = pair_rows(uncorrected = env$r_base, corrected = env$r_best),
      methodLoadings = shares(),
      cfaReliability = lapply(seq_along(env$r_total), function(i) {
        f <- names(env$r_total)[i]
        sub <- f %in% rownames(env$decomposed)
        list(
          construct = back[[f]], total = unname(env$r_total[i]),
          substantive = if (sub) unname(env$decomposed[f, "substantive"]) else NULL,
          method = if (sub) unname(env$decomposed[f, "method"]) else NULL,
          percent = if (sub) unname(env$marker_percent[[f]]) else NULL
        )
      }),
      methodS = lapply(seq_along(env$s_levels), function(j) list(
        level = env$s_levels[j], z = env$z_s[j],
        fit = if (is.null(env$fit_s[[j]])) list(model = sprintf("Method-S(%s)", sub("^0", "", format(env$s_levels[j]))), converged = FALSE)
          else fit_row(sprintf("Method-S(%s)", sub("^0", "", format(env$s_levels[j]))), env$fit_s[[j]]),
        corrected = unname(as.numeric(matrix(env$r_s, ncol = length(env$s_levels))[, j])),
        p = unname(as.numeric(matrix(env$p_s, ncol = length(env$s_levels))[, j]))
      ))
    ),
    measured = {
      step_name <- function(st) sprintf("%s equal %s", back[[st$method]], if (st$kind == "within") "within constructs" else "across constructs")
      list(
        fits = c(
          list(fit_row("No method effects", env$fit_none), fit_row("Method effects free", env$fit_free)),
          lapply(env$steps, function(st) fit_row(step_name(st), st$fit)),
          list(
            fit_row("Restricted", env$fit_r), fit_row("Relative null, method effects", env$fit_nullm),
            fit_row("Relative null, no method effects", env$fit_null0),
            list(model = "Absolute null", chisq = unname(env$absolute["baseline.chisq"]), df = unname(env$absolute["baseline.df"]),
              p = unname(env$absolute["baseline.pvalue"]), cfi = NULL, rmsea = NULL, converged = TRUE)
          )
        ),
        tests = c(
          list(test("cmv", env$test_cmv)),
          lapply(env$steps, function(st) c(test(st$kind, st$test), list(method = back[[st$method]]))),
          list(test("bias", env$test_bias), test("relations", env$test_relations))
        ),
        methods = unname(vapply(env$methods, function(m) back[[m]], "")),
        accepted = lapply(env$methods, function(m) list(method = back[[m]], loadings = env$how[[m]])),
        improper = !isTRUE(env$proper),
        pairs = pair_rows(uncorrected = env$r_none, corrected = env$r_final),
        methodLoadings = lapply(seq_len(nrow(env$method_loading)), function(i) list(
          method = back[[env$method_loading$method[i]]], item = item_back[[env$method_loading$item[i]]], loading = env$method_loading$loading[i]))
      )
    },
    ulmc = list(
      fits = list(fit_row("Trait only", env$fit_trait), fit_row("Method only", env$fit_mo), fit_row("Trait/method", env$fit_tm), fit_row("Trait/method-R", env$fit_r)),
      tests = list(test("cmv", env$test_cmv), test("bias", env$test_bias)),
      equal = isTRUE(env$equal),
      identified = isTRUE(env$identified),
      unique = isTRUE(env$unique),
      improper = isTRUE(env$improper),
      pairs = pair_rows(uncorrected = env$r_trait, corrected = env$r_tm),
      methodLoadings = shares()
    )
  )
  ps_json(c(
    list(technique = technique, marker = if (needs_marker && technique != "measured") marker else NULL, n = nrow(env$X)),
    out,
    list(warnings = env$.warnings, engine = if (technique == "marker") list(package = "stats", version = as.character(getRversion())) else ps_engine("lavaan"))
  ))
}

#' Confirmatory factor models of a multitrait-multimethod matrix (Brown 2015, ch. 6; Eid 2000):
#' - correlated traits (no method effects), correlated uniqueness (the residuals of the indicators
#'   of a method correlated; Marsh 1989), correlated traits/correlated methods (a factor per
#'   method), correlated traits/uncorrelated methods, and CT-C(M-1) (a factor per method but a
#'   reference method; Eid 2000). Traits and methods have variance 1 and are uncorrelated with
#'   each other; in CT-C(M-1) the method loadings are free or (Eid's applications) fixed at 1.
#' - Each indicator belongs to one trait and one method (the client sends both lists).
#' - CAIC as LISREL computes it (chi-square + npar (1 + ln N); Eid 2000) besides AIC and BIC;
#'   correlated uniquenesses as correlations over the indicators' model-implied variances, as LISREL
#'   reports them (Brown 2015, note 1 of ch. 6), not over the residual variances.
#' - Variance components of each indicator, from the completely standardised solution: trait,
#'   method and error shares; in CT-C(M-1) Eid's consistency (trait share), method specificity
#'   (method share), reliability (their sum) and the consistency of the true score (trait share /
#'   reliability).
#' A solution that does not converge or is improper (negative variance, correlation beyond 1) is
#' flagged; the models with a factor per method often are (Kenny & Kashy 1992).
ps_mtmm <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  traits <- req$traits
  methods <- req$methods
  if (length(traits) < 2) stop("At least two traits are needed.")
  if (length(methods) < 2) stop("At least two methods are needed.")
  tname <- vapply(traits, function(k) as.character(k$name), "")
  mname <- vapply(methods, function(k) as.character(k$name), "")
  if (anyDuplicated(c(tname, mname))) stop("Traits and methods need distinct names.")
  t_items <- lapply(traits, function(k) as.character(unlist(k$indicators)))
  m_items <- lapply(methods, function(k) as.character(unlist(k$indicators)))
  all_items <- unlist(t_items)
  if (anyDuplicated(all_items)) stop("Each indicator can belong to one trait only.")
  if (anyDuplicated(unlist(m_items))) stop("Each indicator can belong to one method only.")
  if (!setequal(all_items, unlist(m_items))) stop("Each indicator needs a trait and a method.")
  short <- c(tname[lengths(t_items) < 2], mname[lengths(m_items) < 2])
  if (length(short)) stop(sprintf("\"%s\" needs at least two indicators.", short[1]))
  reference <- as.character(unlist(req$reference))
  if (!length(reference) || !nzchar(reference[1])) reference <- mname[1]  # (none chosen: the first method)
  if (length(reference) != 1 || !reference %in% mname) stop("Choose the reference method.")
  fixed <- identical(req$methodLoadings, "fixed")
  # Indicators whose residual variance is held at 0 in every model (Byrne 2012, ch. 10: an improper negative one)
  zero_res <- as.character(unlist(req$zeroResiduals))
  # The fit as LISREL reports it (no mean structure, Bentler's SRMR; Brown 2015, Eid 2000) or as Mplus (the means
  # estimated: Mplus's SRMR, which counts the zero mean residuals, and AIC / BIC with the means; Byrne 2012, ch. 10)
  fit_as <- req$fitAs %||% "lisrel"
  if (!fit_as %in% c("lisrel", "mplus")) stop("Invalid fit convention in the request.")
  if (length(zero_res) && !all(zero_res %in% all_items)) stop("A residual held at 0 is not an indicator of the traits.")
  fr <- ps_long_frame(req, unname(all_items))
  v <- function(x) ps_lookup(fr$v, x)
  fid <- ps_ident(c(tname, mname))
  for (j in seq_along(fid)) while (fid[j] %in% fr$v || fid[j] %in% fid[-j]) fid[j] <- paste0(fid[j], "_lv")
  fid <- setNames(fid, c(tname, mname))
  lst <- function(nm, items) paste0("list(", paste(sprintf("%s = %s", fid[nm], vapply(items, function(i) ps_q(v(i)), "")), collapse = ", "), ")")
  body <- c(
    sprintf("traits <- %s", lst(tname, t_items)),
    sprintf("methods <- %s", lst(mname, m_items)),
    sprintf("reference <- %s", ps_q(fid[[reference]])),
    sprintf("fixed <- %s  # CT-C(M-1): method loadings fixed at 1 (method variances free)", if (fixed) "TRUE" else "FALSE"),
    sprintf("held_zero <- %s  # residual variances held at 0 in every model", ps_q(if (length(zero_res)) v(zero_res) else character())),
    "vars <- unlist(traits, use.names = FALSE)",
    "X <- data[complete.cases(data[, vars]), vars]",
    "n <- nrow(X)",
    "# a factor with variance 1 and free loadings",
    "free <- function(f, its) c(sprintf('%s =~ %s', f, paste(c(paste0('NA*', its[1]), its[-1]), collapse = ' + ')), sprintf('%s ~~ 1*%s', f, f))",
    "zero <- function(a, b) as.vector(outer(a, b, function(x, y) sprintf('%s ~~ 0*%s', x, y)))",
    "pairs_of <- function(x) if (length(x) > 1) combn(x, 2, simplify = FALSE) else list()",
    "trait_part <- unlist(Map(free, names(traits), traits))",
    "cu <- unlist(lapply(methods, function(its) sapply(pairs_of(its), function(p) sprintf('%s ~~ %s', p[1], p[2]))))",
    "method_part <- c(unlist(Map(free, names(methods), methods)), zero(names(traits), names(methods)))",
    "uncorrelated <- sapply(pairs_of(names(methods)), function(p) sprintf('%s ~~ 0*%s', p[1], p[2]))",
    "perfect <- sapply(pairs_of(names(traits)), function(p) sprintf('%s ~~ 1*%s', p[1], p[2]))",
    "held <- sprintf('%s ~~ 0*%s', held_zero, held_zero)",
    "others <- setdiff(names(methods), reference)",
    "m1_part <- c(unlist(lapply(others, function(m) if (fixed) sprintf('%s =~ %s', m, paste(paste0('1*', methods[[m]]), collapse = ' + ')) else free(m, methods[[m]]))),",
    "  zero(names(traits), others))",
    "models <- list(",
    "  CT = trait_part,  # correlated traits",
    "  CTCU = c(trait_part, cu),  # correlated uniqueness",
    "  CTCM = c(trait_part, method_part),  # correlated traits, correlated methods",
    "  CTUM = c(trait_part, method_part, uncorrelated),  # correlated traits, uncorrelated methods",
    "  CTCM1 = c(trait_part, m1_part),  # CT-C(M-1), the reference method without a factor",
    "  NTCM = unlist(Map(free, names(methods), methods)),  # no traits, correlated methods (Widaman 1985)",
    "  PCTCM = c(trait_part, method_part, perfect)  # traits perfectly correlated, correlated methods (Widaman 1985)",
    ")",
    "models <- lapply(models, function(m) c(m, held))",
    sprintf("mplus <- %s  # the fit as Mplus reports it: means estimated, Mplus's SRMR", if (fit_as == "mplus") "TRUE" else "FALSE"),
    "fits <- lapply(models, function(m) suppressWarnings(cfa(paste(m, collapse = '\\n'), data = X, meanstructure = mplus)))",
    "# (more parameters than variances and covariances: not identified, whatever the optimiser returns)",
    "identified <- function(f) length(vars) * (length(vars) + 1) / 2 - lavInspect(f, 'npar') >= 0",
    "ok <- function(f) identified(f) && lavInspect(f, 'converged')",
    "proper <- function(f) ok(f) && isTRUE(suppressWarnings(lavInspect(f, 'post.check')))",
    "fit_table <- t(sapply(fits, function(f) {",
    "  if (!ok(f)) return(rep(NA_real_, 12))",
    "  fm <- fitMeasures(f, c('chisq', 'df', 'pvalue', 'cfi', 'tli', 'rmsea', 'rmsea.ci.lower', 'rmsea.ci.upper', if (mplus) 'srmr_mplus' else 'srmr', 'aic', 'bic', 'npar'))",
    "  c(fm[1:11], caic = unname(fm['chisq'] + fm['npar'] * (1 + log(n))))  # CAIC as LISREL computes it",
    "}))",
    "colnames(fit_table) <- c('chisq', 'df', 'p', 'cfi', 'tli', 'rmsea', 'rmsea_lo', 'rmsea_hi', 'srmr', 'aic', 'bic', 'caic')",
    "std <- lapply(fits, function(f) if (ok(f)) standardizedSolution(f, se = FALSE) else NULL)",
    "# factor correlations among the factors in `who`",
    "cors <- function(ss, who) {",
    "  pr <- pairs_of(who[who %in% ss$lhs[ss$op == '=~']])",
    "  if (!length(pr)) return(NULL)",
    "  data.frame(a = sapply(pr, `[`, 1), b = sapply(pr, `[`, 2), r = sapply(pr, function(p) ss$est.std[ss$op == '~~' & ((ss$lhs == p[1] & ss$rhs == p[2]) | (ss$lhs == p[2] & ss$rhs == p[1]))][1]))",
    "}",
    "trait_of <- setNames(rep(names(traits), lengths(traits)), vars)",
    "method_of <- setNames(rep(names(methods), lengths(methods)), unlist(methods, use.names = FALSE))[vars]",
    "lam <- function(ss, f, i) { x <- ss$est.std[ss$op == '=~' & ss$lhs == f & ss$rhs == i]; if (length(x)) x[1] else NA_real_ }",
    "# each indicator: standardised trait and method loadings, their squares (shares of variance) and the error share",
    "components <- function(ss) {",
    "  lt <- mapply(lam, list(ss), trait_of, vars); lm <- mapply(lam, list(ss), method_of, vars)",
    "  err <- sapply(vars, function(i) ss$est.std[ss$op == '~~' & ss$lhs == i & ss$rhs == i][1])",
    "  data.frame(item = vars, trait = trait_of, method = method_of, trait_loading = lt, method_loading = lm,",
    "    trait_share = lt^2, method_share = ifelse(is.na(lm), 0, lm^2), error_share = err, row.names = NULL)",
    "}",
    "# correlated uniquenesses as correlations over the model-implied indicator variances (as LISREL reports them)",
    "uniq <- function(f) {",
    "  pe <- parameterEstimates(f); s <- diag(fitted(f)$cov)",
    "  e <- pe[pe$op == '~~' & pe$lhs != pe$rhs & pe$lhs %in% vars, ]",
    "  data.frame(a = e$lhs, b = e$rhs, r = e$est / sqrt(s[e$lhs] * s[e$rhs]), row.names = NULL)",
    "}",
    "detail <- lapply(names(fits), function(m) {",
    "  ss <- std[[m]]",
    "  if (is.null(ss)) return(NULL)",
    "  list(traits = cors(ss, names(traits)), methods = cors(ss, names(methods)), indicators = components(ss),",
    "    uniqueness = if (m == 'CTCU') uniq(fits[[m]]))",
    "})",
    "names(detail) <- names(fits)",
    "# Widaman's (1985) nested comparisons with the correlated traits/correlated methods model: convergent validity",
    "# (against no traits), discriminant validity of the traits (against perfectly correlated traits) and of the",
    "# methods (against uncorrelated methods); the difference in chi-square, df and CFI (Byrne 2012, Table 10.4)",
    "compare <- function(other) {",
    "  a <- fit_table['CTCM', ]; b <- fit_table[other, ]",
    "  d <- unname(b['chisq'] - a['chisq']); k <- unname(b['df'] - a['df'])",
    "  c(chisq = d, df = k, cfi = unname(a['cfi'] - b['cfi']), p = pchisq(d, k, lower.tail = FALSE))",
    "}",
    "widaman <- t(sapply(c(convergent = 'NTCM', traits = 'PCTCM', methods = 'CTUM'), compare))"
  )
  report <- c(
    "data.frame(fit_table, identified = sapply(fits, identified), converged = sapply(fits, ok), proper = sapply(fits, proper))",
    "detail$CTCU$uniqueness",
    "widaman",
    "detail$CTCM1$traits",
    "detail$CTCM1$methods",
    "with(detail$CTCM1$indicators, data.frame(item, consistency = trait_share, specificity = method_share, reliability = trait_share + method_share, consistency_T = trait_share / (trait_share + method_share)))"
  )
  inputs <- list(data = fr$data)
  pre <- "suppressPackageStartupMessages(library(lavaan))"
  if (export) return(ps_script("Multitrait-multimethod CFA models", "lavaan", inputs, c(pre, body), report))
  env <- ps_run(c(pre, body), inputs)
  back <- setNames(c(tname, mname), fid[c(tname, mname)])
  item_back <- fr$back
  factor_name <- function(x) back[[x]]
  item_name <- function(x) item_back[[x]]
  # data-frame rows as lists, the named columns mapped back to the user's names
  rows <- function(df, mappers) {
    if (is.null(df) || !nrow(df)) return(list())
    lapply(seq_len(nrow(df)), function(i) {
      r <- lapply(as.list(df[i, ]), function(x) if (is.factor(x)) as.character(x) else unname(x))
      for (k in names(mappers)) r[[k]] <- mappers[[k]](r[[k]])
      r
    })
  }
  label <- c(
    CT = "Correlated traits", CTCU = "Correlated uniqueness", CTCM = "Correlated traits, correlated methods",
    CTUM = "Correlated traits, uncorrelated methods", CTCM1 = "CT-C(M-1)", NTCM = "No traits, correlated methods",
    PCTCM = "Perfectly correlated traits, correlated methods"
  )
  models <- lapply(names(env$fits), function(m) {
    f <- env$fits[[m]]
    ft <- env$fit_table[m, ]
    d <- env$detail[[m]]
    c(
      list(id = m, model = label[[m]], identified = isTRUE(env$identified(f)), converged = isTRUE(env$ok(f)), proper = isTRUE(env$proper(f))),
      lapply(as.list(ft), function(x) if (is.na(x)) NULL else unname(x)),
      if (!is.null(d)) list(
        traits = rows(d$traits, list(a = factor_name, b = factor_name)),
        methods = rows(d$methods, list(a = factor_name, b = factor_name)),
        indicators = rows(d$indicators, list(item = item_name, trait = factor_name, method = factor_name)),
        uniqueness = rows(d$uniqueness, list(a = item_name, b = item_name))
      )
    )
  })
  comparisons <- lapply(rownames(env$widaman), function(k) {
    w <- env$widaman[k, ]
    c(list(kind = k), lapply(as.list(w), function(x) if (is.finite(x)) unname(x) else NULL))
  })
  ps_json(list(
    n = env$n, reference = reference, fixed = fixed, models = models, comparisons = comparisons,
    zeroResiduals = I(zero_res), fitAs = fit_as,
    warnings = env$.warnings, engine = ps_engine("lavaan")
  ))
}
