# Network psychometrics (bootnet, qgraph) and exploratory graph analysis (EGAnet).

#' The chosen data columns as a data frame (missing values NA).
ps_net_data <- function(req) {
  cols <- req$data$cols
  nm <- unlist(req$data$names)
  # jsonlite turns equal-length columns into a (variables x rows) matrix (as in ps_frame).
  col <- function(i) {
    values <- if (is.matrix(cols)) cols[i, ] else unlist(lapply(cols[[i]], function(v) if (is.null(v)) NA else v))
    as.numeric(values)
  }
  d <- as.data.frame(lapply(seq_along(nm), col), col.names = nm, check.names = FALSE)
  vars <- unlist(req$vars)
  if (length(vars) < 3) stop("Choose at least three variables.")
  if (!all(vars %in% names(d))) stop("A chosen variable is not in the data.")
  d[vars]
}

#' A correlation or covariance matrix with its N instead of the scores (SPSS's MATRIX DATA, SAS's TYPE=CORR):
#' the chosen variables' correlations (a covariance matrix is turned into correlations) and N.
ps_net_matrix <- function(req) {
  mo <- req$data$moments
  nm <- unlist(req$data$names)
  vars <- unlist(req$vars)
  if (length(vars) < 3) stop("Choose at least three variables.")
  if (length(mo$groups) >= 2) {
    stop("A network of several groups' matrices is not available: analyse one group's matrix.")
  }
  at <- match(vars, nm)
  if (anyNA(at)) stop("A chosen variable is not in the matrix.")
  S <- mo$S
  if (!is.matrix(S)) S <- do.call(rbind, lapply(S, as.numeric))
  if (!(is.numeric(S) && nrow(S) == length(nm) && ncol(S) == nrow(S))) {
    stop("Invalid matrix in the request.")
  }
  n <- ps_number(mo$n, "number of cases")
  if (n <= length(vars)) stop("The matrix needs more cases (N) than variables.")
  S <- stats::cov2cor(S[at, at, drop = FALSE])
  dimnames(S) <- list(vars, vars)
  list(S = S, n = n)
}

#' A Gaussian graphical model (bootnet::estimateNetwork): regularised partial
#' correlations (EBICglasso, Epskamp & Fried 2018) or unregularised ones; node
#' centrality (qgraph::centrality_auto) and qgraph's spring layout; optionally the
#' case-dropping bootstrap of centrality stability (bootnet, CS coefficient).
ps_network <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  # (netEstimator / netMissing: "estimator" and "missing" are reserved for the SEM settings in ps_validate)
  estimator <- req[["netEstimator", exact = TRUE]]
  if (!estimator %in% c("EBICglasso", "pcor", "cor")) stop("Unknown network estimator.")
  cor_method <- req[["corMethod", exact = TRUE]]
  if (!cor_method %in% c("cor_auto", "cor", "spearman")) stop("Unknown correlation method.")
  missing <- if (identical(req[["netMissing", exact = TRUE]], "listwise")) {
    "listwise"
  } else {
    "pairwise"
  }
  gamma <- ps_number(req[["gamma", exact = TRUE]] %||% 0.5, "EBIC tuning parameter")
  if (gamma < 0 || gamma > 1) stop("The EBIC tuning parameter must be between 0 and 1.")
  B <- as.integer(ps_number(req$boot$samples %||% 0, "bootstrap samples"))
  seed <- as.integer(ps_number(req$boot$seed %||% 1, "seed"))
  if (is.na(B) || B < 0 || B > 5000) {
    stop("The number of bootstrap samples must be between 0 and 5000.")
  }
  matrix_input <- !is.null(req$data$moments)
  if (matrix_input && B > 0) {
    stop("The stability bootstrap resamples the cases: it needs the raw data, not a correlation matrix.")
  }
  inputs <- if (matrix_input) ps_net_matrix(req) else list(data = ps_net_data(req))
  # A matrix: the network of its correlations and N, computed as bootnet computes it from the data's
  # correlations (EBICglasso: qgraph::EBICglasso with bootnet's defaults; pcor and cor: qgraph's graph).
  estimate <- if (!matrix_input) {
    c(
      "suppressPackageStartupMessages(library(bootnet))",
      sprintf(
        "net <- estimateNetwork(data, default = \"%s\", corMethod = \"%s\", missing = \"%s\"%s, verbose = FALSE)",
        estimator, cor_method, missing, if (estimator == "EBICglasso") sprintf(", tuning = %s", format(gamma)) else ""
      ),
      "W <- net$graph  # edge weights: partial correlations"
    )
  } else if (estimator == "EBICglasso") {
    c(
      "# S: the correlation matrix; n: its number of cases",
      sprintf(
        "W <- qgraph::EBICglasso(S, n = n, gamma = %s, threshold = FALSE, nlambda = 100, lambda.min.ratio = 0.01)",
        format(gamma)
      )
    )
  } else {
    c(
      "# S: the correlation matrix",
      sprintf("W <- qgraph::getWmat(qgraph::qgraph(S, graph = \"%s\", DoNotPlot = TRUE))", estimator)
    )
  }
  body <- c(
    estimate,
    "central <- qgraph::centrality_auto(W)$node.centrality",
    "layout <- qgraph::qgraph(W, layout = \"spring\", DoNotPlot = TRUE)$layout",
    if (B > 0) {
      c(
        "# Stability of the centrality indices: the network re-estimated on subsets of the cases (case-dropping bootstrap).",
        sprintf("set.seed(%d)", seed),
        sprintf(
          "boot <- bootnet(net, nBoots = %d, type = \"case\", statistics = c(\"strength\", \"expectedInfluence\", \"closeness\", \"betweenness\"), nCores = 1, verbose = FALSE)",
          B
        ),
        "cs <- corStability(boot, verbose = FALSE)"
      )
    }
  )
  if (export) {
    return(ps_script("Network (bootnet, qgraph)", if (matrix_input) "qgraph" else c("bootnet", "qgraph"), inputs, body, c("print(round(W, 3))", "print(central)", if (B > 0) "print(cs)")))
  }
  env <- ps_run(body, inputs)
  W <- env$W
  ce <- env$central
  if (all(W == 0)) {
    ps_warning(sprintf(
      "The %s network has no edges: every partial correlation was set to 0. %s",
      estimator,
      if (estimator == "EBICglasso") "A lower EBIC gamma (0 is the least strict) or more cases may find edges." else "The variables are unrelated in these data."
    ))
  }
  ps_json(list(
    names = I(colnames(W)), weights = lapply(seq_len(nrow(W)), function(i) I(unname(W[i, ]))),
    centrality = list(
      # (an empty network: qgraph takes the matrix as unweighted and gives Degree, not Strength; strength is the sum
      # of the absolute edge weights, 0 here)
      strength = I(unname(if (is.null(ce$Strength)) rowSums(abs(W)) else ce$Strength)),
      expectedInfluence = I(unname(ce$ExpectedInfluence)),
      closeness = I(unname(ce$Closeness)),
      betweenness = I(unname(ce$Betweenness))
    ),
    layout = lapply(seq_len(nrow(env$layout)), function(i) I(unname(env$layout[i, ]))),
    n = if (matrix_input) inputs$n else nrow(inputs$data),
    nComplete = if (matrix_input) inputs$n else sum(stats::complete.cases(inputs$data)),
    matrix = matrix_input,
    cs = if (B > 0) as.list(env$cs) else NULL, samples = B, warnings = env$.warnings,
    engine = ps_engine(if (matrix_input) "qgraph" else "bootnet")
  ))
}

#' Exploratory graph analysis (Golino & Epskamp 2017; EGAnet::EGA): the number of
#' dimensions as the communities of the (EBICglasso or TMFG) network; network
#' loadings (net.loads); optionally bootEGA's dimension and item stability.
ps_ega <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  model <- req[["model", exact = TRUE]]
  if (!model %in% c("glasso", "TMFG")) stop("Unknown network model.")
  algorithm <- req[["algorithm", exact = TRUE]]
  if (!algorithm %in% c("walktrap", "louvain", "leiden")) stop("Unknown community algorithm.")
  corr <- req[["corr", exact = TRUE]]
  if (!corr %in% c("auto", "pearson", "spearman")) stop("Unknown correlation.")
  B <- as.integer(ps_number(req$boot$samples %||% 0, "bootstrap samples"))
  seed <- as.integer(ps_number(req$boot$seed %||% 1, "seed"))
  if (is.na(B) || B < 0 || B > 5000) {
    stop("The number of bootstrap samples must be between 0 and 5000.")
  }
  # A correlation or covariance matrix with its N: EGA of its correlations, and the parametric bootstrap
  # (bootEGA's default: samples drawn from the matrix; resampling cases needs the scores). The correlation
  # choice is for scores only.
  matrix_input <- !is.null(req$data$moments)
  inputs <- if (matrix_input) ps_net_matrix(req) else list(data = ps_net_data(req))
  args <- if (matrix_input) {
    sprintf("model = \"%s\", algorithm = \"%s\"", model, algorithm)
  } else {
    sprintf("model = \"%s\", algorithm = \"%s\", corr = \"%s\"", model, algorithm, corr)
  }
  x <- if (matrix_input) "S, n = n" else "data"
  body <- c(
    "suppressPackageStartupMessages(library(EGAnet))",
    if (matrix_input) "# S: the correlation matrix; n: its number of cases",
    sprintf("ega <- EGA(%s, %s, plot.EGA = FALSE)", x, args),
    "# Network loadings (standardised), the revised ones (Christensen, Golino, Abad & Garrido 2025; EGAnet's default",
    "# from 2.0.7, named so that an older EGAnet does not compute the original 2021 ones under the same name)",
    "loads <- net.loads(ega, loading.method = \"revised\")$std",
    "# A layout for drawing the network (Fruchterman-Reingold, fixed seed).",
    "set.seed(1); layout <- igraph::layout_with_fr(igraph::graph_from_adjacency_matrix(abs(ega$network), mode = \"undirected\", weighted = TRUE, diag = FALSE))",
    if (B > 0) {
      c(
        "# Stability: EGA on bootstrap samples (bootEGA); how often each number of dimensions and each item's dimension recurs.",
        sprintf(
          "boot <- bootEGA(%s, iter = %d, seed = %d, %s, type = \"parametric\", ncores = 1, plot.itemStability = FALSE, plot.typicalStructure = FALSE, verbose = FALSE)",
          x,
          B,
          seed,
          args
        ),
        "items <- itemStability(boot, IS.plot = FALSE)"
      )
    }
  )
  if (export) {
    return(ps_script("Exploratory graph analysis (EGAnet)", "EGAnet", inputs, body, c("print(ega)", "print(round(loads, 3))", if (B > 0) c("print(boot$frequency)", "print(items)"))))
  }
  env <- ps_run(body, inputs)
  e <- env$ega
  L <- env$loads
  vars <- colnames(e$network)
  L <- L[vars, , drop = FALSE]
  st <- if (B > 0) env$items$item.stability$empirical.dimensions else NULL
  ps_json(list(
    names = I(vars),
    dims = e$n.dim,
    membership = I(unname(as.integer(e$wc[vars]))),
    weights = lapply(seq_len(nrow(e$network)), function(i) I(unname(e$network[i, ]))),
    loadings = lapply(seq_len(nrow(L)), function(i) I(unname(L[i, ]))),
    loadingDims = I(colnames(L)),
    layout = lapply(seq_len(nrow(env$layout)), function(i) I(unname(env$layout[i, ]))),
    tefi = unname(e$TEFI),
    frequency = if (B > 0) lapply(seq_len(nrow(env$boot$frequency)), function(i) list(dims = env$boot$frequency[i, 1], share = env$boot$frequency[i, 2])) else NULL,
    itemStability = if (B > 0) I(unname(as.numeric(if (is.matrix(st)) apply(st, 1, max)[vars] else st[vars]))) else NULL,
    samples = B,
    n = if (matrix_input) inputs$n else nrow(inputs$data),
    matrix = matrix_input,
    warnings = env$.warnings,
    engine = ps_engine("EGAnet")
  ))
}
