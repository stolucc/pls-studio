# PLS Studio <-> cSEM / seminr. Builds the package's script for the diagram,
# runs it, and returns what the app's PLS views need, with the user's names
# restored. ps_pls(req, export = TRUE) returns the script instead.
# Estimation is the package's; this file only writes code and shapes output.

#' allow_hoc / allow_mi: second-order constructs (cSEM's two-stage approach) and
#' multiple imputation are accepted only by the estimation and the bootstrap;
#' other analyses refuse them. allow_ord: ordinal indicators (OrdPLS/OrdPLSc, cSEM),
#' likewise accepted by the estimation and the bootstrap only.
ps_pls_build <- function(req, allow_hoc = FALSE, allow_mi = FALSE, allow_ord = FALSE) {
  if (isTRUE(req$missing %in% c("fiml", "pairwise", "twostage", "robusttwostage"))) {
    stop("FIML, pairwise deletion and the two-stage approach are CB-SEM (lavaan) options; PLS-SEM uses mean replacement, casewise deletion or multiple imputation.")
  }
  if (identical(req$missing, "mi") && !allow_mi) {
    stop("This analysis is not available with multiple imputation; choose mean replacement or casewise deletion for it.")
  }
  pkg <- req$package
  cons <- req$model$constructs
  n <- ps_names(cons)
  cv <- unname(n$cv)
  k0 <- length(cons)
  type <- vapply(cons, function(c) c$type %||% if (identical(c$mode, "B")) "composite" else "factor", "")
  mode <- vapply(cons, function(c) c$mode %||% "A", "")
  if (!all(mode %in% c("A", "B", "unit")) || !all(type %in% c("factor", "composite"))) {
    stop("Invalid measurement mode or construct type in the request.")
  }
  comps <- lapply(cons, function(c) as.character(unlist(c$components)))
  hoc <- lengths(comps) > 0
  # Repeated indicators: a higher-order construct reflected in its dimensions (paths construct -> dimension,
  # reflective-reflective; Becker, Klein & Wetzels 2012) or formed by them (dimension -> construct, the default).
  refl <- vapply(cons, function(c) {
    d <- c$hocDirection %||% "formative"
    if (!identical(d, "formative") && !identical(d, "reflective")) stop("Invalid higher-order direction in the request.")
    identical(d, "reflective")
  }, TRUE) & hoc
  o <- req$options
  paths <- req$model$paths
  mods <- req$model$moderations
  # One construct per interaction term: the same pair moderating paths to several outcomes is one term with a path
  # to each (term_of: each moderation's term), as seminr's interaction_term in several paths().
  term_key <- vapply(mods, function(m) paste(m$from, m$moderator, sep = "\r"), "")
  terms <- mods[!duplicated(term_key)]
  term_of <- match(term_key, term_key[!duplicated(term_key)])
  from_to <- function(t) cv[match(vapply(Filter(function(p) p$to == t, paths), `[[`, "", "from"), n$cname)]
  ends <- unique(vapply(paths, `[[`, "", "to"))
  ivs <- function(j) unname(n$iv[n$inds[[j]]])
  # Repeated indicators: a second-order construct is measured by copies of its dimensions' indicators.
  rep_items <- function(j) unlist(lapply(match(comps[[j]], n$cname), ivs))
  comp_cv <- function(j) cv[match(comps[[j]], n$cname)]
  # Repeated indicators, the structural equations around the higher-order constructs: each formative one is predicted
  # by its dimensions (dims_in), each reflective one predicts its dimensions (refl_of: the reflective constructs
  # whose dimension t is).
  dims_in <- function(t) {
    j <- match(t, n$cname)
    if (repeated && hoc[j] && !refl[j]) comp_cv(j) else character(0)
  }
  refl_of <- function(t) {
    if (!repeated) return(character(0))
    cv[vapply(seq_len(k0), function(j) refl[j] && t %in% comps[[j]], TRUE)]
  }
  rep_ends <- function() {
    if (!repeated) return(ends)
    union(union(ends, n$cname[hoc & !refl]), unlist(lapply(which(refl), function(j) comps[[j]])))
  }
  inputs <- list(data = ps_frame(req, n))
  body <- character(0)

  approach <- o$approach %||% "PLS-PM"
  if (!approach %in% c("PLS-PM", "GSCA", "PCA", "unit", "MAXVAR")) {
    stop("Invalid weighting approach in the request.")
  }
  gsca <- approach != "PLS-PM" # (any approach other than PLS path modeling: cSEM's .approach_weights)
  if (approach == "PCA") {
    # cSEM 0.7.1's PCA weights fail on a one-indicator construct (its indicator block drops to a number before
    # isSymmetric), with an error that names neither the construct nor the cause.
    single <- n$cname[!hoc & lengths(n$inds) == 1]
    if (length(single)) {
      stop(sprintf("Principal component weights need at least two indicators per construct: %s has one. Choose another weighting approach, or give it a second indicator.",
        paste0("\"", single, "\"", collapse = ", ")))
    }
  }
  hoc_approach <- o$hocApproach %||% "two_stage"
  if (!hoc_approach %in% c("two_stage", "embedded", "repeated")) {
    stop("Invalid second-order approach in the request.")
  }
  # PLSc with interaction or quadratic terms: the explanatory terms' moments estimated from the data (cSEM's
  # default) or from normal latent variables (Dijkstra & Schermelleh-Engel 2014; cSEM .normality = TRUE).
  gfi_type <- o$gfi %||% "ULS"
  if (!gfi_type %in% c("ULS", "ML", "GLS")) stop("Invalid GFI definition in the request.")
  plsc_moments <- o$plscMoments %||% "estimated"
  if (!plsc_moments %in% c("estimated", "normal")) stop("Invalid PLSc moments in the request.")
  normal_moments <- plsc_moments == "normal" && isTRUE(o$consistent) && length(terms) > 0
  if (normal_moments && pkg != "cSEM") {
    stop("Normal latent moments for PLSc with interaction terms are offered with cSEM (or the built-in engine), not seminr.")
  }
  # cSEM computes them with symmoments, which needs cubature; webR's build of cubature (2.1.4-1) does not load
  # in the browser ("could not load dynamic lib"), so say so instead of failing inside cSEM
  if (normal_moments && ps_in_browser()) {
    stop("Normal latent moments with cSEM need the desktop R helper: in the browser's R the cubature package that cSEM uses for them does not load. Use the built-in engine, which computes them itself, or connect the helper.")
  }
  repeated <- any(hoc) && hoc_approach == "repeated"
  two <- any(hoc) && !repeated # (a two-stage approach: the package estimates in two stages)
  if (any(hoc)) {
    if (!allow_hoc) {
      stop("This analysis is not available for models with second-order constructs (estimate and bootstrap them with cSEM).")
    }
    if (hoc_approach == "embedded" && pkg != "cSEM") {
      stop("The embedded two-stage approach is cSEM's (.approach_2ndorder = \"mixed\"); choose cSEM, or the two-stage or repeated-indicators approach.")
    }
    # cSEM's two-stage and embedded approaches weight a composite second-order construct by Mode B in the second
    # stage, whatever its mode: its .PLS_modes cannot name it. A Mode A (or sum-score) one would silently come out
    # as Mode B (Sarstedt et al. 2019, reputation: COMP .381, LIKE .703 instead of seminr's Mode A .904, .923 loadings).
    mode_a_hoc <- n$cname[hoc & type == "composite" & mode != "B"]
    if (pkg == "cSEM" && !repeated && length(mode_a_hoc)) {
      stop(sprintf(
        "cSEM's two-stage approach weights a composite second-order construct by Mode B; %s is set to %s. Choose seminr for it, the repeated-indicators approach, or Mode B.",
        paste0("\"", mode_a_hoc, "\"", collapse = ", "),
        if (all(mode[hoc & type == "composite" & mode != "B"] == "unit")) "sum scores" else "Mode A"
      ))
    }
    if (pkg == "seminr" && isTRUE(o$consistent)) {
      stop("Second-order constructs with consistent PLS are estimated with cSEM; choose cSEM, or turn off PLSc for seminr.")
    }
    if (gsca) {
      stop("Second-order constructs are estimated with PLS path modeling; choose PLS-PM as the weighting approach.")
    }
    first <- unique(unlist(comps))
    if (!all(first %in% n$cname)) stop("A second-order construct refers to an unknown component.")
    if (any(hoc[match(first, n$cname)]) || any(lengths(n$inds[match(first, n$cname)]) == 0)) {
      stop("The components of a second-order construct must be first-order constructs with indicators.")
    }
    if (any(lengths(n$inds[hoc]) > 0)) {
      stop("A second-order construct is measured by its components only, not by indicators of its own.")
    }
    # (With repeated indicators the dimensions are in the model, so antecedents may lead to them: the extended repeated
    # indicators approach, Becker, Klein & Wetzels 2012; Hair et al. 2018, Exhibit 2.13. They predict nothing else.)
    lvs <- unlist(lapply(c(paths, mods), function(p) c(p$from, if (!repeated) p$to, p$moderator)))
    if (any(first %in% lvs)) {
      stop(if (repeated) {
        "The components of a second-order construct can only be predicted (repeated indicators): connect the second-order construct to the outcomes instead."
      } else {
        "The components of a second-order construct cannot take part in the structural model (two-stage approach); connect the second-order construct instead."
      })
    }
    if (length(mods) && any(n$cname[hoc] %in% unlist(lapply(mods, function(m) c(m$from, m$moderator))))) {
      stop("Interactions with a second-order construct are not supported.")
    }
  }
  if (gsca && pkg != "cSEM") stop("This weighting approach is estimated with cSEM; choose cSEM.")
  # Ordinal indicators: OrdPLS / OrdPLSc (Schuberth, Henseler & Dijkstra 2018), cSEM's estimator for ordered factors.
  ord <- intersect(as.character(unlist(req$model$ordered)), n$all_inds)
  if (length(ord)) {
    if (!allow_ord) {
      stop("This analysis is for continuous indicators; ordinal PLS (OrdPLS/OrdPLSc) is available for the estimation and the bootstrap. Treat the indicators as continuous (right-click an indicator) to run it.")
    }
    if (pkg != "cSEM") {
      stop("seminr has no ordinal PLS: OrdPLS and OrdPLSc (polychoric correlations) are estimated with cSEM. Choose cSEM, or treat the indicators as continuous.")
    }
    if (identical(req$missing, "mean") && anyNA(inputs$data[unname(n$iv[ord])])) {
      stop("Mean replacement would put non-category values into ordinal indicators that have missing values; choose casewise deletion.")
    }
    if (identical(req$missing, "mi")) {
      stop("Ordinal PLS (OrdPLS/OrdPLSc) is available with casewise deletion; multiple imputation is for continuous indicators.")
    }
    if (gsca) {
      stop("Ordinal indicators are estimated by OrdPLS (PLS path modeling on polychoric correlations); choose PLS-PM as the weighting approach.")
    }
    if (length(mods)) {
      stop("Interaction terms are products of construct scores, which OrdPLS does not estimate from the polychoric correlations; remove the interactions or treat the indicators as continuous.")
    }
    if (any(hoc)) {
      stop("Second-order constructs are not available with ordinal indicators (the two-stage approach uses construct scores); treat the indicators as continuous.")
    }
    few <- ord[vapply(ord, function(i) length(unique(stats::na.omit(inputs$data[[n$iv[[i]]]]))) < 2, TRUE)]
    if (length(few)) {
      stop(sprintf("%s %s fewer than two categories; an ordinal indicator needs two or more.", paste(few, collapse = ", "), if (length(few) == 1) "has" else "have"))
    }
  }
  # Interaction terms: seminr builds them by the two-stage, orthogonalising or product-indicator approach
  # (interaction_term's method); cSEM has one approach, products of the construct scores.
  int_method <- vapply(mods, function(m) {
    v <- m$method %||% "two_stage"
    if (!v %in% c("two_stage", "orthogonal", "product_indicator")) {
      stop("Invalid interaction method in the request.")
    }
    v
  }, "")
  for (q in seq_along(mods)) {
    if (int_method[q] != int_method[match(term_of[q], term_of)]) {
      stop(sprintf("%s is set with two different interaction methods; give it one.", ps_int_name(mods[[q]]$from, mods[[q]]$moderator)))
    }
  }
  if (pkg != "seminr" && any(int_method != "two_stage")) {
    stop("The orthogonalising and product-indicator interaction terms are seminr's (interaction_term); cSEM estimates products of the construct scores. Choose seminr, or the two-stage term.")
  }
  if (pkg == "cSEM") {
    sep <- "."
    int_l <- vapply(terms, function(m) paste0(n$cv[[m$from]], ".", n$cv[[m$moderator]]), "")
    # A second-order construct is measured by its first-order constructs.
    lines <- vapply(seq_len(k0), function(j) {
      paste(
        cv[j], if (type[j] == "composite") "<~" else "=~",
        paste(
          if (hoc[j] && repeated) paste0(rep_items(j), "_rep") else if (hoc[j]) comp_cv(j) else ivs(j),
          collapse = " + "
        )
      )
    }, "")
    # (Repeated indicators: the dimensions predict a formative second-order construct, as on cSEM's help page; a
    # reflective one predicts its dimensions.)
    for (t in rep_ends()) {
      extra <- int_l[term_of[vapply(mods, function(m) m$to == t, TRUE)]]
      lines <- c(lines, paste(n$cv[[t]], "~", paste(c(from_to(t), refl_of(t), dims_in(t), extra), collapse = " + ")))
    }
    # Mode A, Mode B, or sum scores ("unit": equal weights on the standardised indicators).
    # (A second-order construct is weighted in cSEM's second stage by its type: Mode A for a common factor, Mode B for a composite.)
    keep <- if (repeated) rep(TRUE, k0) else !hoc
    modes <- paste0(
      "list(",
      paste(
        sprintf("%s = \"%s\"", cv[keep], ifelse(mode == "unit", "unit", paste0("mode", mode))[keep]),
        collapse = ", "
      ),
      ")"
    )
    scheme <- c(path = "path", centroid = "centroid", factor = "factorial")[[o$scheme]]
    # Dominant indicators: each such construct's sign is set so that this indicator loads positively.
    dom <- unlist(lapply(seq_len(k0), function(j) {
      d <- cons[[j]]$dominant
      if (is.character(d) && length(d) == 1 && d %in% n$inds[[j]] && !hoc[j]) {
        setNames(unname(n$iv[d]), cv[j])
      }
    }))
    dom_arg <- if (length(dom)) {
      sprintf(", .dominant_indicators = c(%s)", paste(sprintf("%s = \"%s\"", names(dom), dom), collapse = ", "))
    } else {
      ""
    }
    body <- c(
      "suppressPackageStartupMessages(library(cSEM))", ps_missing_code(req$missing),
      if (length(ord)) {
        c(
          sprintf(
            "# Ordinal indicators: OrdPLS%s (Schuberth, Henseler & Dijkstra 2018). As ordered factors they make cSEM use",
            if (isTRUE(o$consistent)) "c" else ""
          ),
          "# polychoric (two ordinal) and polyserial (ordinal and continuous) correlations instead of Pearson's.",
          sprintf("ordinal <- c(%s)", paste(ps_q(unname(n$iv[ord])), collapse = ", ")),
          "data[ordinal] <- lapply(data[ordinal], ordered)"
        )
      },
      if (length(mods)) "# Interaction terms (X.M): products of the construct scores (cSEM's nonlinear PLS)",
      "model <- '", paste0("  ", lines), "'",
      if (gsca) {
        c(
          GSCA = "# Generalized structured component analysis (GSCA; Hwang & Takane 2004) instead of PLS path modeling.",
          PCA = "# Weights: the first principal component of each block (PCA) instead of PLS path modeling.",
          unit = "# Unit weights: each construct is the (standardised) sum of its indicators (sum scores) instead of PLS path modeling.",
          MAXVAR = "# Weights by Kettenring's (1971) MAXVAR (generalised canonical correlation, as Schuberth, Henseler & Dijkstra 2018 for CCA): they ignore the structural model."
        )[[approach]]
      },
      if (two && hoc_approach == "two_stage") {
        c(
          "# Second-order constructs: cSEM's (disjoint) two-stage approach. Stage 1 estimates the first-order constructs; stage 2",
          "# uses their scores as the indicators of the second-order construct (cSEM corrects a second-order common factor for attenuation in stage 2)."
        )
      },
      if (two && hoc_approach == "embedded") {
        c(
          "# Second-order constructs: cSEM's embedded two-stage approach (.approach_2ndorder = \"mixed\"; Ringle, Sarstedt & Straub 2012).",
          "# Stage 1 uses the repeated indicators, so the second-order construct is in the model; stage 2 uses the dimensions' scores as its indicators."
        )
      },
      if (repeated) {
        c(
          "# Second-order constructs: the repeated indicators approach, written out as on cSEM's help page (?csem):",
          if (any(refl[hoc])) {
            "# the dimensions' indicators are copied (*_rep) to measure the second-order construct; a reflective one predicts its dimensions, a formative one is predicted by them."
          } else {
            "# the dimensions' indicators are copied (*_rep) to measure the second-order construct, and the dimensions predict it."
          },
          sprintf("rep_items <- c(%s)", paste(ps_q(unique(unlist(lapply(which(hoc), rep_items)))), collapse = ", ")),
          "data <- cbind(data, setNames(data[rep_items], paste0(rep_items, \"_rep\")))"
        )
      },
      sprintf(
        "fit <- csem(data, model, %s.PLS_weight_scheme_inner = \"%s\", .disattenuate = %s, .tolerance = %s, .iter_max = %d%s)",
        if (gsca) sprintf(".approach_weights = \"%s\", ", approach) else sprintf(".PLS_modes = %s, ", modes),
        scheme,
        if (isTRUE(o$consistent)) "TRUE" else "FALSE",
        format(ps_number(o$tolerance, "tolerance"), scientific = TRUE),
        as.integer(o$maxIter),
        paste0(
          if (two) sprintf(", .approach_2ndorder = \"%s\"", if (hoc_approach == "embedded") "mixed" else "2stage") else "",
          if (normal_moments) ", .normality = TRUE" else "",
          dom_arg
        )
      )
    )
  } else if (pkg == "seminr") {
    if (o$scheme == "centroid") {
      stop("seminr offers the path and factor weighting schemes only; choose one of those, or cSEM.")
    }
    int_l <- vapply(terms, function(m) paste0(n$cv[[m$from]], "*", n$cv[[m$moderator]]), "")
    weights_of <- function(j) if (mode[j] == "unit") "unit_weights" else paste0("mode_", mode[j])
    mm <- vapply(which(!hoc), function(j) {
      items <- ivs(j)
      it <- if (length(items) == 1) sprintf("single_item(\"%s\")", items) else ps_q(items)
      if (isTRUE(o$consistent) && type[j] == "factor" && length(items) > 1) {
        sprintf("reflective(\"%s\", %s)", cv[j], it)
      } else if (length(items) == 1) {
        sprintf("composite(\"%s\", %s)", cv[j], it)
      } else {
        sprintf("composite(\"%s\", %s, weights = %s)", cv[j], it, weights_of(j))
      }
    }, "")
    # Second-order constructs (after their dimensions): seminr's two-stage approach, weighted by the construct's mode,
    # or, with repeated indicators, a composite of the dimensions' items (seminr has no helper for that approach).
    mm <- c(mm, vapply(which(hoc), function(j) {
      if (repeated) {
        sprintf("composite(\"%s\", %s, weights = %s)", cv[j], ps_q(rep_items(j)), weights_of(j))
      } else {
        sprintf(
          "higher_composite(\"%s\", dimensions = %s, method = two_stage, weights = %s)",
          cv[j],
          ps_q(comp_cv(j)),
          weights_of(j)
        )
      }
    }, ""))
    mm <- c(
      mm,
      vapply(
        seq_along(terms),
        function(q) sprintf("interaction_term(iv = \"%s\", moderator = \"%s\", method = %s)", n$cv[[terms[[q]]$from]], n$cv[[terms[[q]]$moderator]], int_method[match(q, term_of)]),
        ""
      )
    )
    sm <- vapply(rep_ends(), function(t) {
      extra <- int_l[term_of[vapply(mods, function(m) m$to == t, TRUE)]]
      # (repeated indicators: the dimensions predict a formative construct; a reflective one predicts its dimensions)
      sprintf("paths(from = %s, to = \"%s\")", ps_q(c(from_to(t), refl_of(t), dims_in(t), extra)), n$cv[[t]])
    }, "")
    body <- c(
      "suppressPackageStartupMessages(library(seminr))", ps_missing_code(req$missing),
      if (repeated) {
        c(
          "# Second-order constructs: the repeated indicators approach (Lohmoeller 1989; Becker, Klein & Wetzels 2012): the dimensions'",
          if (any(refl[hoc])) {
            "# items measure the second-order construct too; a reflective one predicts its dimensions, a formative one is predicted by them."
          } else {
            "# items measure the second-order construct too, and the dimensions predict it (seminr allows an item in several constructs)."
          }
        )
      },
      "measurement <- constructs(", paste0("  ", mm, c(rep(",", length(mm) - 1), "")), ")",
      "structure <- relationships(", paste0("  ", sm, c(rep(",", length(sm) - 1), "")), ")",
      sprintf(
        "fit <- estimate_pls(data, measurement, structure, inner_weights = %s, maxIt = %d, stopCriterion = %d)",
        if (o$scheme == "factor") "path_factorial" else "path_weighting",
        as.integer(o$maxIter),
        as.integer(round(-log10(o$tolerance)))
      )
    )
  } else {
    stop("Unknown PLS package: ", pkg)
  }
  list(
    pkg = pkg,
    n = n,
    cv = cv,
    k0 = k0,
    type = type,
    mode = mode,
    mods = mods,
    terms = terms,
    term_of = term_of,
    int_l = int_l,
    inputs = inputs,
    body = body,
    o = o,
    hoc = hoc,
    comps = comps,
    two = two,
    repeated = repeated,
    refl = refl,
    hoc_approach = hoc_approach,
    ord = ord
  )
}

#' Hwang & Takane's fit measures of generalized structured component analysis (Hwang & Takane 2014, sec. 2.3):
#' NFI and GFI of an implied indicator correlation matrix, as cSEM's calculateNFI and calculateGFI: NFI = (F0 - F) / F0
#' with F the ML discrepancy and F0 its value for uncorrelated indicators; GFI of the definition asked (ULS as
#' Schuberth, Rademaker & Henseler 2023 report it, ML cSEM's default, GLS). The app's engine/pls.ts fitIndices().
ps_pls_fit_indices <- function(S, Sig, type = "ULS") {
  p <- nrow(S)
  ml <- function(Sig) sum(diag(S %*% solve(Sig))) - log(det(S %*% solve(Sig))) - p
  F0 <- ml(diag(p))
  nfi <- (F0 - ml(Sig)) / F0
  tr <- function(A) sum(diag(A))
  I <- diag(p)
  gfi <- switch(type,
    ULS = 1 - tr(t(S - Sig) %*% (S - Sig)) / tr(t(S) %*% S),
    ML = {
      A <- solve(Sig) %*% S
      1 - tr(t(A - I) %*% (A - I)) / tr(t(A) %*% A)
    },
    GLS = {
      B <- I - Sig %*% solve(S)
      1 - tr(t(B) %*% B) / p
    }
  )
  list(nfi = as.numeric(nfi), gfi = as.numeric(gfi))
}

#' FIT, AFIT, FITM, FITS (Eqs. 2.20, 2.21, 2.24, 2.25), the unweighted least-squares GFI and the SRMR of the
#' correlation residuals (Eq. 2.22), from cSEM's GSCA solution. Z: the standardised data (each column's sum of
#' squares N); W: the weights; C: the loadings of reflective blocks (a composite's indicators have none in the
#' criterion); B: the path coefficients. The implied covariance matrix is (QQ')^-1 Q Xi Q' (QQ')^-1 with
#' Q = V - W A, V = [I, W], A = [C, B] and Xi the diagonal covariance matrix of the residuals Q'z.
ps_gsca_fit <- function(fit) {
  X <- as.matrix(fit$Information$Data)
  N <- nrow(X)
  Z <- scale(X) * sqrt(N / (N - 1))
  We <- fit$Estimates$Weight_estimates
  ind <- colnames(We)
  lv <- rownames(We)
  Z <- Z[, ind, drop = FALSE]
  J <- length(ind)
  P <- length(lv)
  Wm <- t(We)
  C <- fit$Estimates$Loading_estimates[lv, ind, drop = FALSE]
  type <- fit$Information$Model$construct_type[lv]
  C[type != "Common factor", ] <- 0
  B <- matrix(0, P, P, dimnames = list(lv, lv))
  pe <- fit$Estimates$Path_estimates
  B[colnames(pe), rownames(pe)] <- t(pe)
  G <- Z %*% Wm
  ss_m <- sum((Z - G %*% C)^2)
  ss_s <- sum((G - G %*% B)^2)
  FIT <- 1 - (ss_m + ss_s) / (sum(Z^2) + sum(G^2))
  # (free parameters: the weights, the reflective loadings and the paths; a single indicator's weight and
  # loading are fixed at 1)
  single <- rowSums(We != 0) == 1
  npar <- sum(We != 0) - sum(single) + sum(C != 0) - sum(single & type == "Common factor") + sum(B != 0)
  A <- cbind(C, B)
  Q <- cbind(diag(J), Wm) - Wm %*% A
  S <- crossprod(Z) / N
  Xi <- diag(diag(t(Q) %*% S %*% Q))
  Wt <- solve(Q %*% t(Q), Q)
  Sig <- Wt %*% Xi %*% t(Wt)
  E <- S - Sig
  resid <- S - stats::cov2cor(Sig)
  list(
    fit = FIT,
    afit = 1 - (1 - FIT) * (N * J) / (N * J - npar),
    fitm = 1 - ss_m / sum(Z^2),
    fits = 1 - ss_s / sum(G^2),
    gfi = 1 - sum(E * E) / sum(S * S),
    srmr = sqrt(2 * sum(resid[lower.tri(resid)]^2) / (J * (J + 1))),
    npar = npar
  )
}

ps_pls <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  b <- ps_pls_build(req, allow_hoc = TRUE, allow_mi = TRUE, allow_ord = TRUE)
  if (export) {
    report <- if (b$pkg == "cSEM") c("summarize(fit)", "assess(fit)") else c("summary(fit)")
    title <- if (length(b$ord)) {
      sprintf("Ordinal PLS (OrdPLS%s, cSEM)", if (isTRUE(b$o$consistent)) "c" else "")
    } else if (isTRUE(b$o$consistent)) sprintf("Consistent PLS (%s)", b$pkg) else sprintf("PLS-SEM (%s)", b$pkg)
    if (identical(req$missing, "mi")) {
      # Multiple imputation: the model in every imputed data set; PLS Studio averages the estimates.
      ms <- ps_mi_settings(req)
      body <- c(
        "suppressPackageStartupMessages(library(mice))",
        ps_pls_mice_line(ms),
        "fits <- lapply(seq_len(imp$m), function(k) {",
        "  data <- complete(imp, k)",
        paste0("  ", b$body),
        "  fit",
        "})",
        "# Estimates averaged over the imputed data sets (Rubin's point estimate), e.g. the path coefficients:"
      )
      report <- if (b$pkg == "cSEM") "Reduce(`+`, lapply(fits, function(f) f$Estimates$Path_estimates)) / length(fits)" else "Reduce(`+`, lapply(fits, function(f) f$path_coef)) / length(fits)"
      return(ps_script(paste(title, "with multiple imputation"), c(b$pkg, "mice"), b$inputs, body, report))
    }
    return(ps_script(title, b$pkg, b$inputs, b$body, report))
  }
  if (identical(req$missing, "mi")) {
    return(ps_json(ps_pls_mi(req, b)))
  }
  ps_json(ps_htmt_notes(ps_pls_out(req, b, ps_run(b$body, b$inputs))))
}

#' The HTMT sign diagnostics of a PLS result as notes, once (ps_pls_out keeps them as
#' flags so that a multiply-imputed result reports the union over its imputations).
ps_htmt_notes <- function(res) {
  f <- res$htmtFlags
  res$htmtFlags <- NULL
  if (length(f$within)) {
    ps_note(sprintf("Some items of %s correlate negatively with the others: is an item reverse-coded? Recode it (Data tab) before interpreting loadings, reliability and HTMT.", paste(f$within, collapse = ", ")))
  }
  if (length(f$undefined)) {
    ps_note(sprintf("The HTMT of %s is not reported: it assumes same-sign item correlations, which a reverse-coded item breaks.", paste(f$undefined, collapse = "; ")))
  }
  if (length(f$mixed)) {
    ps_note(sprintf("The items of %s correlate with mixed signs: these constructs are nearly uncorrelated, so their HTMT is close to zero and their HTMT2, a geometric mean, is not defined (Roemer, Schuberth & Henseler, 2021).", paste(f$mixed, collapse = "; of ")))
  }
  res
}

#' The app's PLS result from one estimation (env: the script's environment).
ps_pls_out <- function(req, b, env) {
  fit <- env$fit
  n <- b$n
  cv <- b$cv
  k0 <- b$k0
  mods <- b$mods
  terms <- b$terms
  int_names <- vapply(terms, function(m) ps_int_name(m$from, m$moderator), "")
  constructs <- c(n$cname, int_names)
  all_l <- c(cv, b$int_l)
  K <- length(all_l)
  item_l <- unname(n$iv[n$all_inds])
  owner <- vapply(n$all_inds, function(i) which(vapply(n$inds, function(x) i %in% x, TRUE))[1], 1L)
  # M[rows, cols] by name; NA where a name is absent.
  mat <- function(M, rows, cols) {
    out <- matrix(NA_real_, length(rows), length(cols))
    for (i in seq_along(rows)) {
      for (j in seq_along(cols)) {
        if (rows[i] %in% rownames(M) && cols[j] %in% colnames(M)) out[i, j] <- M[rows[i], cols[j]]
      }
    }
    out
  }
  # Optional statistics: a failure is reported (Messages), and the statistic left empty.
  safe <- function(expr, what) ps_try(expr, what)
  nas <- function(k) rep(NA_real_, k)

  two <- isTRUE(b$two)
  if (b$pkg == "cSEM") {
    # Two-stage (second-order constructs): the first-order measurement from stage 1, the
    # rest from stage 2, whose constructs other than the second-order ones are named "X_temp".
    untemp <- function(M) {
      if (is.matrix(M)) {
        rownames(M) <- sub("_temp$", "", rownames(M))
        colnames(M) <- sub("_temp$", "", colnames(M))
      } else if (!is.null(names(M))) names(M) <- sub("_temp$", "", names(M))
      M
    }
    fit1 <- if (two) fit$First_stage else fit
    fit2 <- if (two) fit$Second_stage else fit
    e1 <- fit1$Estimates
    e <- if (two) lapply(fit2$Estimates, untemp) else fit$Estimates
    B <- t(mat(e$Path_estimates, all_l, all_l))
    B[is.na(B)] <- 0
    W <- e1$Weight_estimates
    L <- e1$Loading_estimates
    weights <- vapply(seq_along(item_l), function(i) W[cv[owner[i]], item_l[i]], 0)
    loadings <- vapply(seq_along(item_l), function(i) L[cv[owner[i]], item_l[i]], 0)
    r2 <- e$R2
    r2a <- e$R2adj
    scores <- if (two) {
      cbind(e1$Construct_scores, e$Construct_scores[, cv[b$hoc], drop = FALSE])[, cv, drop = FALSE]
    } else {
      e$Construct_scores[, cv, drop = FALSE]
    }
    # Interaction terms: the products of their constructs' scores
    for (q in seq_along(terms)) {
      from_scores <- scores[, b$cv[match(terms[[q]]$from, n$cname)]]
      moderator_scores <- scores[, b$cv[match(terms[[q]]$moderator, n$cname)]]
      scores <- cbind(scores, from_scores * moderator_scores)
    }
    ccor <- if (two) stats::cor(scores) else e$Construct_VCV[cv, cv, drop = FALSE]
    if (length(mods)) {
      full <- stats::cor(scores)
      full[seq_len(k0), seq_len(k0)] <- ccor
      ccor <- full
    }
    linear <- !length(mods)
    # (.only_common_factors = FALSE: alpha, rho_C and the AVE of the composites too, as
    # seminr and the built-in engine report them; the checklist judges Mode A composites
    # by them, and Mode B composites are not judged by them anywhere)
    a <- if (linear) {
      safe(
        cSEM::assess(fit1, .quality_criterion = c("reliability", "ave"), .only_common_factors = FALSE),
        "Reliability and AVE (cSEM::assess; computed one by one instead)"
      )
    } else {
      NULL
    }
    # Second-order constructs: their reliability and AVE from stage 2 (components as indicators).
    a2 <- if (two && linear) {
      safe(
        cSEM::assess(fit2, .quality_criterion = c("reliability", "ave"), .only_common_factors = FALSE),
        "Reliability and AVE of the second-order constructs (cSEM::assess)"
      )
    } else {
      NULL
    }
    pick <- function(v, v2 = NULL) {
      out <- if (is.null(v)) nas(k0) else unname(v[cv])
      if (two && !is.null(v2)) out[b$hoc] <- unname(v2[cv[b$hoc]])
      out
    }
    alpha_first <- if (!is.null(a)) {
      a$Reliability$Cronbachs_alpha
    } else {
      safe(cSEM::calculateRhoT(fit1, .only_common_factors = FALSE), "Cronbach's alpha (cSEM::calculateRhoT)")
    }
    alpha <- pick(alpha_first, a2$Reliability$Cronbachs_alpha)
    # (cSEM's composite reliability and overall fit need the model-implied correlations, which nonlinear models do not have.)
    rhoC_first <- if (!is.null(a)) {
      a$Reliability$Joereskogs_rho
    } else if (!linear) {
      NULL
    } else {
      safe(cSEM::calculateRhoC(fit1, .only_common_factors = FALSE), "Composite reliability (cSEM::calculateRhoC)")
    }
    rhoC <- pick(rhoC_first, a2$Reliability$Joereskogs_rho)
    rhoA <- pick(
      if (!is.null(a)) a$Reliability$`Dijkstra-Henselers_rho_A` else NULL,
      a2$Reliability$`Dijkstra-Henselers_rho_A`
    )
    # cSEM reports rho_A = 1 for every composite, and without disattenuation it
    # treats every construct as a composite. Dijkstra & Henseler's (2015) rho_A
    # depends on the Mode A weights and the indicator correlations only; seminr,
    # SmartPLS and the built-in engine report it for every Mode A block, common
    # factor or composite (Hair et al. 2022 report it for Mode A constructs), so
    # it is computed here for those blocks too. With PLSc the common factors keep
    # cSEM's value (the same formula).
    S0 <- fit1$Estimates$Indicator_VCV
    if (is.matrix(S0) && is.matrix(W)) {
      first <- seq_len(k0)
      own_rho_a <- b$type[first] == "composite" | !isTRUE(b$o$consistent)
      mode_a_blocks <- which(b$mode[first] == "A" & !b$hoc[first] & own_rho_a)
      for (j in mode_a_blocks) {
        it <- intersect(unname(n$iv[n$inds[[j]]]), rownames(S0))
        if (length(it) < 2 || !(cv[j] %in% rownames(W))) next
        w <- W[cv[j], it]
        Sj <- S0[it, it]
        ww <- tcrossprod(w)
        # rho_A = (w'w)^2 * w'(S - diag S)w / w'(ww' - diag ww')w
        off_diagonal_s <- t(w) %*% (Sj - diag(diag(Sj))) %*% w
        off_diagonal_ww <- t(w) %*% (ww - diag(diag(ww))) %*% w
        rhoA[j] <- as.numeric(sum(w^2)^2 * off_diagonal_s / off_diagonal_ww)
      }
    }
    # rho_A is defined from PLS Mode A weights (Dijkstra & Henseler 2015). GSCA,
    # PCA and unit weights are not Mode A weights, so rho_A is not reported there.
    if ((b$o$approach %||% "PLS-PM") != "PLS-PM") {
      rhoA[] <- NA_real_
    }
    ave_first <- if (!is.null(a)) a$AVE else safe(cSEM::calculateAVE(fit1, .only_common_factors = FALSE), "AVE (cSEM::calculateAVE)")
    ave <- pick(ave_first, a2$AVE)
    # The HTMT assumes that the items of a construct correlate positively with each other
    # and that the items of two constructs correlate all with the same sign. cSEM warns
    # about violations without naming the constructs and, for mixed-sign blocks, returns
    # NaN or an arbitrary signed root; the checks below (on the common-factor blocks that
    # the HTMT covers) name the constructs and blank the undefined values.
    htmt <- function(type) {
      # (cSEM's sign warnings are muffled: the checks below name the constructs instead)
      muffle_sign_warnings <- function(w) {
        if (grepl("all-positive or all-negative|show different signs|could not be computed|NaNs produced", conditionMessage(w))) {
          invokeRestart("muffleWarning")
        }
      }
      what <- if (type == "htmt2") "HTMT2 (cSEM::calculateHTMT)" else "HTMT (cSEM::calculateHTMT)"
      # (first-order constructs)
      h <- safe(withCallingHandlers(cSEM::calculateHTMT(fit1, .type_htmt = type), warning = muffle_sign_warnings), what)
      if (is.list(h) && !is.null(h$htmts)) h <- h$htmts
      out <- matrix(NA_real_, K, K)
      if (is.matrix(h)) {
        # (cSEM fills the lower triangle in its own order of the constructs, which need not be the app's: made
        # symmetric first, so each pair is found whichever way round cSEM put it)
        h[upper.tri(h)] <- t(h)[upper.tri(h)]
        m <- mat(h, all_l, all_l)
        out[lower.tri(out)] <- m[lower.tri(m)]
      }
      out
    }
    htmt1 <- htmt("htmt")
    htmt2 <- htmt("htmt2")
    htmt_flags <- NULL
    S <- fit1$Estimates$Indicator_VCV
    if (is.matrix(S)) {
      # cSEM's HTMT covers common factors only; seminr (Hair et al. 2021, ch. 8: SC with COMP .850, with LIKE .802)
      # and the built-in engine also report it for composites. The pairs cSEM leaves out are filled with the same
      # formula (Henseler, Ringle & Sarstedt 2015; HTMT2: Roemer, Schuberth & Henseler 2021): the mean absolute
      # (HTMT2: geometric mean) correlation between the two blocks over the root of the product of each block's mean
      # within-block correlation (1 for a single indicator).
      blk_all <- lapply(n$inds, function(x) intersect(unname(n$iv[x]), rownames(S)))
      mono <- function(b, geo) {
        if (length(b) < 2) return(1)
        v <- abs(S[b, b][upper.tri(diag(length(b)))])
        if (geo) exp(mean(log(v))) else mean(v)
      }
      for (i in seq_len(k0)) {
        for (j in seq_len(i - 1L)) {
          bi <- blk_all[[i]]
          bj <- blk_all[[j]]
          if (b$hoc[i] || b$hoc[j] || !length(bi) || !length(bj)) next
          v <- abs(S[bi, bj])
          if (is.na(htmt1[i, j])) htmt1[i, j] <- mean(v) / sqrt(mono(bi, FALSE) * mono(bj, FALSE))
          if (is.na(htmt2[i, j])) htmt2[i, j] <- exp(mean(log(v))) / sqrt(mono(bi, TRUE) * mono(bj, TRUE))
        }
      }
      fac <- which(b$type[seq_len(k0)] == "factor" & !b$hoc[seq_len(k0)])
      blk <- lapply(n$inds, function(x) intersect(unname(n$iv[x]), rownames(S)))
      within <- integer(0)
      for (i in fac) {
        v <- S[blk[[i]], blk[[i]], drop = FALSE]
        if (any(v[upper.tri(v)] < 0)) within <- c(within, i)
      }
      mixed <- character(0)
      undefined <- character(0)
      for (i in fac) {
        for (j in fac[fac < i]) {
          v <- S[blk[[i]], blk[[j]]]
          if (!(any(v > 0) && any(v < 0))) next
          htmt2[i, j] <- NA_real_
          if (i %in% within || j %in% within) {
            undefined <- c(undefined, sprintf("%s \u2013 %s", n$cname[j], n$cname[i]))
            htmt1[i, j] <- NA_real_
          } else {
            mixed <- c(mixed, sprintf("%s and %s", n$cname[j], n$cname[i]))
          }
        }
      }
      htmt_flags <- list(within = n$cname[within], undefined = undefined, mixed = mixed)
    }
    fitm <- function(sat) {
      # (Not reported for two-stage models, cSEM's discrepancies refer to one stage only, nor with repeated
      # indicators: the copied indicators make the model-implied correlation matrix singular.)
      g <- function(f, ...) {
        what <- sprintf("Overall fit (%s model, cSEM)", if (sat) "saturated" else "estimated")
        v <- if (two || !linear || isTRUE(b$repeated)) NULL else safe(f(fit, .saturated = sat, ...), what)
        if (is.null(v)) NA_real_ else as.numeric(v)
      }
      # (cSEM's calculateDG uses log10, as ADANCO; with the natural logarithm, Dijkstra & Henseler's formula,
      # it is (ln 10)^2 times larger: the app's default)
      dg_scale <- if (identical(b$o$dG, "log10")) 1 else log(10)^2
      out <- list(srmr = g(cSEM::calculateSRMR), dULS = g(cSEM::calculateDL), dG = g(cSEM::calculateDG) * dg_scale)
      # NFI and GFI (cSEM's calculateNFI and calculateGFI, which have no saturated version: the same formulas on the
      # saturated model's implied matrix)
      if (is.finite(out$srmr)) {
        what <- sprintf("NFI and GFI (%s model)", if (sat) "saturated" else "estimated")
        ix <- safe(ps_pls_fit_indices(fit$Estimates$Indicator_VCV,
          cSEM::fit(fit, .saturated = sat, .type_vcv = "indicator"), b$o$gfi %||% "ULS"), what)
        if (!is.null(ix)) out <- c(out, ix)
      }
      out
    }
    f2 <- untemp(safe(cSEM::calculatef2(fit2), "Effect sizes f² (cSEM::calculatef2)"))
    fsq <- if (is.matrix(f2)) t(mat(f2, all_l, all_l)) else matrix(NA_real_, K, K)
    # Inner VIFs: cSEM 0.6 gave a matrix (outcomes by predictors); later versions a list by outcome, each a named
    # vector over its predictors (the bridge read only the matrix, so every cSEM model had blank VIFs).
    vif <- if (is.matrix(e$VIF)) t(mat(e$VIF, all_l, all_l)) else matrix(NA_real_, K, K)
    if (is.list(e$VIF)) {
      for (t in names(e$VIF)) {
        v <- e$VIF[[t]]
        if (!is.numeric(v) || is.null(names(v))) next
        to <- match(t, all_l)
        for (f in names(v)) if (!is.na(to) && f %in% all_l) vif[match(f, all_l), to] <- v[[f]]
      }
    }
    vb <- safe(cSEM::calculateVIFModeB(fit1), "Indicator VIFs (cSEM::calculateVIFModeB)")
    # (cSEM returns a construct x indicator matrix, zero off the block; older versions a list per construct.)
    vif_outer <- vapply(seq_along(item_l), function(i) {
      k <- cv[owner[i]]
      it <- item_l[i]
      v <- if (is.matrix(vb) && k %in% rownames(vb) && it %in% colnames(vb)) {
        vb[k, it]
      } else if (is.list(vb) && k %in% names(vb) && it %in% names(vb[[k]])) vb[[k]][[it]] else NA_real_
      if (is.finite(v) && v > 0) unname(v) else NA_real_
    }, 0)
    info <- fit1$Information$Weight_info
    iterations <- info$Number_iterations
    converged <- isTRUE(info$Convergence_status) && (!two || isTRUE(fit2$Information$Weight_info$Convergence_status))
    version <- as.character(utils::packageVersion("cSEM"))
  } else {
    s <- summary(fit)
    P <- fit$path_coef
    B <- mat(P, all_l, all_l)
    B[is.na(B)] <- 0
    weights <- vapply(seq_along(item_l), function(i) fit$outer_weights[item_l[i], cv[owner[i]]], 0)
    loadings <- vapply(seq_along(item_l), function(i) fit$outer_loadings[item_l[i], cv[owner[i]]], 0)
    rs <- fit$rSquared # one column per endogenous construct; keep names when there is only one
    r2 <- setNames(as.numeric(rs["Rsq", ]), colnames(rs))
    r2a <- setNames(as.numeric(rs["AdjRsq", ]), colnames(rs))
    # (Second-order models: the dimensions' scores are the first stage's.)
    sc <- fit$construct_scores
    if (two) {
      sc <- cbind(
        sc,
        fit$first_stage_model$construct_scores[, setdiff(colnames(fit$first_stage_model$construct_scores), colnames(sc)), drop = FALSE]
      )
    }
    scores <- sc[, all_l, drop = FALSE]
    ccor <- stats::cor(scores)
    rel <- s$reliability
    alpha <- unname(rel[cv, "alpha"])
    rhoC <- unname(rel[cv, "rhoC"])
    rhoA <- unname(rel[cv, "rhoA"])
    ave <- unname(rel[cv, "AVE"])
    # seminr's construct scores are the PLS composites, so their correlations are
    # attenuated. With PLSc the common factors' correlations are those divided by
    # the square roots of their rho_A (Dijkstra & Henseler 2015), as seminr's own
    # path coefficients use and cSEM reports (the bridge gave the attenuated ones).
    if (isTRUE(b$o$consistent)) {
      root_rho <- rep(1, length(all_l))
      for (j in seq_along(cv)) {
        if (b$type[j] == "factor" && !b$hoc[j] && length(n$inds[[j]]) > 1) root_rho[j] <- sqrt(rhoA[j])
      }
      ccor <- ccor / tcrossprod(root_rho)
      diag(ccor) <- 1
    }
    htmt <- function(type) {
      out <- matrix(NA_real_, K, K)
      if (type == "htmt" && is.matrix(s$validity$htmt)) {
        m <- mat(unclass(s$validity$htmt), all_l, all_l)
        lo <- lower.tri(out)
        out[lo] <- ifelse(is.na(m[lo]), t(m)[lo], m[lo])
      }
      out
    }
    htmt1 <- htmt("htmt")
    htmt2 <- htmt("htmt2")
    htmt_flags <- NULL
    fitm <- function(sat) list(srmr = NA_real_, dULS = NA_real_, dG = NA_real_)
    fsq <- mat(unclass(s$fSquare), all_l, all_l)
    vif <- matrix(NA_real_, K, K)
    for (t in names(s$vif_antecedents)) {
      v <- s$vif_antecedents[[t]]
      for (f in names(v)) if (f %in% all_l && t %in% all_l) vif[match(f, all_l), match(t, all_l)] <- v[[f]]
    }
    vif_outer <- vapply(seq_along(item_l), function(i) {
      v <- s$validity$vif_items[[cv[owner[i]]]]
      if (is.null(v) || !item_l[i] %in% names(v)) NA_real_ else unname(v[[item_l[i]]])
    }, 0)
    iterations <- fit$iterations
    converged <- fit$iterations < b$o$maxIter
    version <- as.character(utils::packageVersion("seminr"))
  }

  has <- matrix(FALSE, K, K)
  for (p in req$model$paths) has[match(p$from, constructs), match(p$to, constructs)] <- TRUE
  # Repeated indicators: the paths between a second-order construct and its dimensions are part of the model (from
  # the dimensions, or to them for a reflective construct).
  if (isTRUE(b$repeated)) {
    for (j in which(b$hoc)) {
      for (k in match(b$comps[[j]], n$cname)) {
        if (b$refl[j]) has[j, k] <- TRUE else has[k, j] <- TRUE
      }
    }
  }
  for (q in seq_along(mods)) has[k0 + b$term_of[q], match(mods[[q]]$to, constructs)] <- TRUE
  total <- solve(diag(K) - B) - diag(K)
  endo <- vapply(seq_len(K), function(j) any(has[, j]), TRUE)
  r2v <- lapply(seq_len(K), function(j) if (endo[j] && all_l[j] %in% names(r2)) unname(r2[[all_l[j]]]) else NULL)
  r2av <- lapply(seq_len(K), function(j) if (endo[j] && all_l[j] %in% names(r2a)) unname(r2a[[all_l[j]]]) else NULL)
  fsq[!has] <- NA
  vif[!has] <- NA
  # Repeated indicators, reflective second-order construct: its reliability, AVE and HTMT from its dimensions' scores
  # (Sarstedt, Hair, Cheah, Becker & Ringle 2019, eqs. 1-9), not from the repeated items, which the packages treat as
  # its own indicators. Loadings l = the dimensions' correlations with its scores; AVE = mean l^2; rho_C =
  # (sum l)^2 / ((sum l)^2 + sum(1 - l^2)); alpha from the mean correlation between the dimensions; rho_A (Dijkstra &
  # Henseler 2015) with the weights of eq. 7 (the regression of its scores on theirs) and their correlations; HTMT with
  # another construct: the mean |correlation| of its items with the dimensions' scores over the root of the dimensions'
  # mean correlation times its items' (1 for one item).
  hoc_refl <- if (isTRUE(b$repeated)) which(b$hoc & b$refl) else integer(0)
  if (length(hoc_refl)) {
    dat <- env$data
    for (j in hoc_refl) {
      ks <- match(b$comps[[j]], n$cname)
      X <- scores[, ks, drop = FALSE]
      l <- as.numeric(stats::cor(X, scores[, j]))
      Rk <- stats::cor(X)
      rbar <- mean(Rk[upper.tri(Rk)])
      M <- length(ks)
      w <- stats::coef(stats::lm(scale(scores[, j]) ~ scale(X)))[-1]
      ww <- tcrossprod(w)
      ave[j] <- mean(l^2)
      rhoC[j] <- sum(l)^2 / (sum(l)^2 + sum(1 - l^2))
      alpha[j] <- M * rbar / (1 + (M - 1) * rbar)
      rhoA[j] <- sum(w^2)^2 * as.numeric(t(w) %*% (Rk - diag(diag(Rk))) %*% w) /
        as.numeric(t(w) %*% (ww - diag(diag(ww))) %*% w)
      # (not with its own dimensions, whose discriminant validity from it is not at issue; Sarstedt et al. 2019, p. 7)
      for (k in ks) {
        htmt1[max(k, j), min(k, j)] <- NA_real_
        htmt2[max(k, j), min(k, j)] <- NA_real_
      }
      # HTMT with the other constructs that have items (not its own dimensions), from the raw items
      if (is.data.frame(dat) && nrow(dat) == nrow(X)) {
        mono_geo <- exp(mean(log(abs(Rk[upper.tri(Rk)]))))
        for (i in setdiff(seq_len(k0), c(j, ks, which(b$hoc)))) {
          it <- intersect(unname(n$iv[n$inds[[i]]]), names(dat))
          if (!length(it)) next
          Y <- as.matrix(dat[, it, drop = FALSE])
          v <- abs(stats::cor(Y, X, use = "pairwise.complete.obs"))
          Ry <- if (length(it) > 1) abs(stats::cor(Y, use = "pairwise.complete.obs")) else NULL
          my <- if (is.null(Ry)) 1 else mean(Ry[upper.tri(Ry)])
          my_geo <- if (is.null(Ry)) 1 else exp(mean(log(Ry[upper.tri(Ry)])))
          lo <- c(max(i, j), min(i, j))
          htmt1[lo[1], lo[2]] <- mean(v) / sqrt(abs(rbar) * my)
          htmt2[lo[1], lo[2]] <- exp(mean(log(v))) / sqrt(mono_geo * my_geo)
        }
      }
    }
    ps_note(sprintf(
      "Reliability, AVE and HTMT of %s are computed from its dimensions' scores (Sarstedt et al. 2019), not from the repeated items.",
      paste(n$cname[hoc_refl], collapse = ", ")
    ))
  }
  # Interaction terms: reliabilities are not defined.
  q4 <- function(v) c(v, nas(length(terms)))

  list(
    n = nrow(env$data),
    iterations = iterations,
    converged = converged,
    constructs = I(constructs),
    indicators = lapply(seq_along(item_l), function(i) list(name = n$all_inds[i], construct = owner[i] - 1L)),
    weights = weights,
    loadings = loadings,
    pathCoef = B,
    hasPath = has,
    totalEffects = total,
    indirectEffects = total - B,
    rSquared = r2v,
    adjRSquared = r2av,
    constructCor = unname(ccor),
    # Redundancy analysis (cSEM): each Mode B composite correlated with a Mode A version of the same indicators.
    # Second-order constructs: loadings and weights of their components (cSEM's stage 2).
    higherOrder = if (two) {
      unlist(lapply(which(b$hoc), function(j) {
        lapply(b$comps[[j]], function(k) {
          ck <- cv[match(k, n$cname)]
          if (b$pkg == "cSEM") {
            list(
              construct = j - 1L,
              component = match(k, n$cname) - 1L,
              loading = e$Loading_estimates[cv[j], ck],
              weight = e$Weight_estimates[cv[j], ck]
            )
          } else {
            # seminr: the dimensions are the second-order construct's items.
            list(
              construct = j - 1L,
              component = match(k, n$cname) - 1L,
              loading = fit$outer_loadings[ck, cv[j]],
              weight = fit$outer_weights[ck, cv[j]]
            )
          }
        })
      }), recursive = FALSE)
    } else if (isTRUE(b$repeated)) {
      # Repeated indicators: a dimension's loading is its correlation with the second-order construct's scores (for a
      # reflective construct, the path to the dimension); its weight the path coefficient from the dimension, or for a
      # reflective construct the coefficient of the dimension in the regression of the construct's scores on its
      # dimensions' (Sarstedt et al. 2019, eq. 6).
      unlist(lapply(which(b$hoc), function(j) {
        ks <- match(b$comps[[j]], n$cname)
        w <- if (b$refl[j]) {
          stats::coef(stats::lm(scale(scores[, j]) ~ scale(scores[, ks])))[-1]
        } else {
          B[ks, j]
        }
        lapply(seq_along(ks), function(i) {
          list(
            construct = j - 1L,
            component = ks[i] - 1L,
            loading = unname(stats::cor(scores[, ks[i]], scores[, j])),
            weight = unname(w[i])
          )
        })
      }), recursive = FALSE)
    } else {
      NULL
    },
    redundancy = if (b$pkg == "cSEM" && !two) {
      ra <- safe(cSEM::doRedundancyAnalysis(fit), "Redundancy analysis (cSEM::doRedundancyAnalysis)")
      if (is.numeric(ra) && !is.null(names(ra)) && !anyNA(ra)) {
        as.list(setNames(unname(ra), n$cname[match(names(ra), cv)]))
      } else {
        NULL
      }
    } else {
      NULL
    },
    quality = lapply(
      seq_len(K),
      function(j) list(alpha = q4(alpha)[j], rhoC = q4(rhoC)[j], rhoA = q4(rhoA)[j], ave = q4(ave)[j])
    ),
    htmt = htmt1, htmt2 = htmt2, htmtFlags = htmt_flags,
    fit = list(estimated = fitm(FALSE), saturated = fitm(TRUE), gfiType = b$o$gfi %||% "ULS"),
    # GSCA's own fit measures (Hwang & Takane 2014), for a linear one-stage GSCA model
    gscaFit = if (identical(b$o$approach, "GSCA") && linear && !two) {
      safe(ps_gsca_fit(fit1), "GSCA fit measures (FIT, AFIT, GFI, SRMR)")
    },
    consistent = isTRUE(b$o$consistent), types = I(c(b$type, rep("composite", length(terms)))),
    moderations = lapply(seq_along(mods), function(q) {
      list(
        from = mods[[q]]$from, moderator = mods[[q]]$moderator, to = mods[[q]]$to, construct = k0 + b$term_of[q] - 1L,
        # (cSEM forms the products of the construct scores inside its own estimation, .approach_nl = "sequential":
        # not the two-stage approach, whose first stage leaves the terms out. Hair et al. 2021, ch. 8: CUSA -> CUSL
        # .467 two-stage (seminr, the built-in engine), .465 cSEM.)
        method = if (b$pkg == "seminr") mods[[q]]$method %||% "two_stage" else "csem_scores"
      )
    }),
    # How the constructs were weighted (PLS-PM with each construct's mode, or GSCA / PCA / sum scores for all) and second-order constructs estimated.
    approach = b$o$approach %||% "PLS-PM", hocApproach = if (any(b$hoc)) b$hoc_approach else NULL,
    # Ordinal indicators (OrdPLS/OrdPLSc: polychoric and polyserial correlations), by the user's names.
    ordinal = if (length(b$ord)) as.list(b$ord) else NULL,
    fSquare = fsq, vifInner = vif, vifOuter = vif_outer,
    # Which definitions d_G and f² follow (the app's PlsDefinitions): d_G in natural logs or base 10, as asked
    # (cSEM's log10 value converted above; seminr reports none); f² as cSEM's calculatef2 computes it (regression on the other
    # predictors' scores, no re-estimation) or as seminr does (the model re-estimated without the path).
    definitions = list(dG = if (identical(b$o$dG, "log10")) "log10" else "ln", fSquare = if (b$pkg == "cSEM") "regression" else "reestimate"),
    scores = lapply(seq_len(K), function(j) unname(scores[, j])),
    # (cSEM's two-stage approach always corrects a second-order common factor in stage 2 and says so; the script explains it.)
    droppedRows = nrow(b$inputs$data) - nrow(env$data), warnings = ps_quiet_2ndorder(env$.warnings),
    engine = list(package = b$pkg, version = version)
  )
}

#' The imputation method PLS uses for the request's setting: mice with Bayesian normal regression ("micenorm") or
#' with predictive mean matching ("mice"; also for Amelia and joint imputation, which are CB-SEM's: lavaan.R).
ps_pls_mi_method <- function(ms) {
  if (identical(ms$method, "micenorm")) "micenorm" else "mice"
}

#' The script's mice call for the PLS imputations.
ps_pls_mice_line <- function(ms) {
  if (ps_pls_mi_method(ms) == "micenorm") {
    sprintf(
      "imp <- mice(data, m = %d, seed = %d, method = \"norm\", printFlag = FALSE)  # multiple imputation (Bayesian normal regression)",
      ms$m,
      ms$seed
    )
  } else {
    sprintf(
      "imp <- mice(data, m = %d, seed = %d, printFlag = FALSE)  # multiple imputation (predictive mean matching)",
      ms$m,
      ms$seed
    )
  }
}

#' Multiple imputation: the imputed data sets (mice), the method used, and mice's warnings (with a note when the
#' setting names a method PLS does not use).
ps_impute <- function(req, inputs) {
  ms <- ps_mi_settings(req)
  env <- ps_run(c("suppressPackageStartupMessages(library(mice))", ps_pls_mice_line(ms)), inputs)
  method <- ps_pls_mi_method(ms)
  note <- if (ms$method %in% c("amelia", "joint")) {
    sprintf(
      "PLS imputes with mice (predictive mean matching); the %s setting applies to CB-SEM.",
      if (ms$method == "amelia") "Amelia II" else "joint-model imputation"
    )
  }
  list(imp = env$imp, method = method, warnings = c(note, env$.warnings))
}

#' Average results over imputed data sets, element by element (Rubin's point estimate): numbers and
#' matrices averaged, logicals all true, anything else as in the first.
ps_avg <- function(xs) {
  x1 <- xs[[1]]
  if (is.list(x1) && !is.data.frame(x1)) {
    out <- lapply(seq_along(x1), function(i) ps_avg(lapply(xs, function(x) x[[i]])))
    names(out) <- names(x1)
    return(out)
  }
  if (is.logical(x1)) {
    return(all(unlist(xs)))
  }
  if (is.numeric(x1) && all(vapply(xs, function(x) is.numeric(x) && length(x) == length(x1), TRUE))) {
    return(Reduce(`+`, xs) / length(xs))
  }
  x1
}

#' PLS with multiple imputation: the model in every imputed data set, the estimates averaged.
ps_pls_mi <- function(req, b) {
  mi <- ps_impute(req, b$inputs)
  imp <- mi$imp
  outs <- lapply(seq_len(imp$m), function(k) ps_pls_out(req, b, ps_run(b$body, list(data = mice::complete(imp, k)))))
  res <- ps_avg(outs)
  res$n <- outs[[1]]$n
  res$droppedRows <- 0L
  res$warnings <- unique(c(mi$warnings, unlist(lapply(outs, function(o) unlist(o$warnings)))))
  res$imputations <- imp$m
  res$imputationMethod <- mi$method
  # (the sign diagnostics over all imputations, reported once; a pair undefined in any is NA in the average)
  flags <- lapply(outs, `[[`, "htmtFlags")
  res$htmtFlags <- list(
    within = unique(unlist(lapply(flags, `[[`, "within"))),
    undefined = unique(unlist(lapply(flags, `[[`, "undefined"))),
    mixed = unique(unlist(lapply(flags, `[[`, "mixed")))
  )
  ps_htmt_notes(res)
}
