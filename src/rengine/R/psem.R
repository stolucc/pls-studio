# Piecewise SEM (Shipley 2000, 2009; Lefcheck 2016) of an observed-variable path model with piecewiseSEM: each
# endogenous variable's equation fitted on its own (lm, or glm with a binomial or Poisson family; with a grouping column
# lmer / glmer with a random intercept, or nlme's lme for normal outcomes as in Lefcheck 2016), the basis set of independence claims the path diagram implies (d-separation),
# each claim's test, Shipley's Fisher's C, the AIC and AICc of the model, and coefficients standardised by
# piecewiseSEM's rules (for binomial outcomes the latent-theoretic or the observation-empirical approach; Grace et al.
# 2018). coefs(), fisherC() and the AIC of summary() round their numbers (to 4 and 3 decimals): the script takes the
# same quantities unrounded, from dSep(), piecewiseSEM's own standardisation (stdCoefs) and the equations' AIC.

PS_PSEM_FAMILIES <- c(gaussian = "", binomial = "binomial(link = \"logit\")", poisson = "poisson(link = \"log\")")

ps_psem <- function(req_json, export = FALSE) {
  req <- ps_parse(req_json)
  eqs <- req$equations
  if (!length(eqs)) stop("Draw paths between observed variables on the canvas first.")
  ys <- vapply(eqs, function(e) as.character(e$y), "")
  xs <- lapply(eqs, function(e) as.character(unlist(e$x)))
  fam <- vapply(eqs, function(e) as.character(e$family %||% "gaussian"), "")
  if (anyDuplicated(ys) || any(lengths(xs) == 0)) {
    stop("Each outcome needs one equation with at least one predictor.")
  }
  if (!all(fam %in% names(PS_PSEM_FAMILIES))) stop("Invalid family in the request.")
  isolated <- as.character(unlist(req$isolated))
  cr <- req$correlations %||% list() # (pairs; JSON's array of pairs arrives as a matrix)
  cors <- ps_string_rows(cr)
  if (any(lengths(cors) != 2)) stop("Invalid correlated errors in the request.")
  std <- req$standardizeType %||% "latent.linear"
  if (!(length(std) == 1 && std %in% c("latent.linear", "Menard.OE"))) {
    stop("Invalid standardisation in the request.")
  }
  group <- req$group
  mixed <- req$mixed %||% "lme4"
  if (!(length(mixed) == 1 && mixed %in% c("lme4", "nlme"))) stop("Invalid mixed-model package in the request.")
  if (is.null(group)) mixed <- "lme4" # (no grouping column: lm / glm either way)
  # (with nlme, binary and count outcomes are fitted by lme4's glmer: lme fits normal outcomes only. Shipley 2009 mixes
  # them so, lme for the normal variables and glmer for survival.)
  glmer_too <- mixed == "nlme" && any(fam != "gaussian")
  vars <- unique(c(ys, unlist(xs), isolated, unlist(cors)))
  if (!is.null(group) && !(is.character(group) && length(group) == 1 && !group %in% vars)) {
    stop("The grouping column must be a column that is not a variable of the model.")
  }
  # A second grouping column nested in the first (e.g. trees within sites; Shipley 2009): random intercepts for both,
  # nlme's ~ 1 | site/tree, lme4's (1 | site/tree) = (1 | site) + (1 | site:tree).
  group2 <- req[["group2", exact = TRUE]]
  if (!is.null(group2)) {
    if (is.null(group)) stop("A nested grouping column needs the outer grouping column first.")
    if (!(is.character(group2) && length(group2) == 1 && !group2 %in% c(vars, group))) {
      stop("The nested grouping column must be another column that is not a variable of the model.")
    }
  }
  # Phylogenetic correlation (Lefcheck 2016, the Synalpheus example): gls with a Brownian-motion correlation from a
  # tree, the species matched to the tree's tips by name. The tree's Newick text is an input, read by ape, never code.
  phylo <- req[["phylo", exact = TRUE]]
  species <- NULL
  if (!is.null(phylo)) {
    species <- phylo[["species", exact = TRUE]]
    newick <- phylo[["tree", exact = TRUE]]
    if (!(is.character(species) && length(species) == 1 && nzchar(species) && !species %in% vars)) {
      stop("The species column must be a column that is not a variable of the model.")
    }
    if (!(is.character(newick) && length(newick) == 1 && nzchar(trimws(newick)) && nchar(newick) <= 1e6)) {
      stop("Paste the phylogenetic tree in Newick format (at most 1 MB).")
    }
    if (!is.null(group)) stop("A phylogenetic correlation and a grouping column cannot be combined: choose one.")
    if (any(fam != "gaussian")) {
      stop("The phylogenetic model (gls) is for normal outcomes: binary and count outcomes are not supported.")
    }
    # Parsed here, before the script: the script gets the tree as ape's phylo object (tips, edges, branch lengths),
    # never as text a package reads
    phylo_tree <- tryCatch(ape::read.tree(text = newick), error = function(e) NULL)
    if (!inherits(phylo_tree, "phylo")) stop("The tree is not one phylogeny in Newick format.")
    phylo_model <- phylo[["model", exact = TRUE]] %||% "brownian"
    if (!(is.character(phylo_model) && length(phylo_model) == 1 && phylo_model %in% c("brownian", "lambda"))) {
      stop("Invalid evolutionary model in the request.")
    }
  }
  # The independence claims whose response was chosen (Gonzalez-Voyer & von Hardenberg 2014: when neither variable
  # is the other's cause, the researcher decides which is the response): each a pair of outcomes and the response
  responses <- ps_string_rows(req[["responses", exact = TRUE]] %||% list())
  for (r in responses) {
    if (!(length(r) == 3 && all(r %in% ys) && r[1] != r[2] && r[3] %in% r[1:2])) {
      stop("Invalid claim response in the request: a pair of two outcomes of the model and one of them.")
    }
  }
  fr <- ps_long_frame(req, c(vars, group, group2, species))
  v <- fr$v
  g <- if (is.null(group)) NULL else v[[group]]
  g2 <- if (is.null(group2)) NULL else v[[group2]]
  # the random-effects term: one grouping column, or the second nested in the first
  gterm <- if (is.null(g2)) g else sprintf("%s/%s", g, g2)
  sp <- if (is.null(species)) NULL else v[[species]]
  eq_line <- function(i) {
    if (!is.null(sp)) {
      return(sprintf(
        "  gls_phylo(%s ~ %s)",
        v[[ys[i]]],
        paste(v[xs[[i]]], collapse = " + ")
      ))
    }
    if (mixed == "nlme" && fam[i] == "gaussian") {
      return(sprintf(
        "  lme(%s ~ %s, random = ~ 1 | %s, data = data)",
        v[[ys[i]]],
        paste(v[xs[[i]]], collapse = " + "),
        gterm
      ))
    }
    f <- sprintf(
      "%s ~ %s%s",
      v[[ys[i]]],
      paste(v[xs[[i]]], collapse = " + "),
      if (is.null(g)) "" else sprintf(" + (1 | %s)", gterm)
    )
    fn <- if (fam[i] == "gaussian") (if (is.null(g)) "lm" else "lmer") else if (is.null(g)) "glm" else "glmer"
    sprintf(
      "  %s(%s%s, data = data)",
      fn,
      f,
      if (fam[i] == "gaussian") "" else sprintf(", family = %s", PS_PSEM_FAMILIES[[fam[i]]])
    )
  }
  extras <- c(
    if (length(isolated)) sprintf("%s ~ 1", v[isolated]),
    vapply(cors, function(p) sprintf("%s %%~~%% %s", v[[p[1]]], v[[p[2]]]), "")
  )
  body <- c(
    sprintf(
      "suppressPackageStartupMessages({ library(piecewiseSEM)%s })",
      if (!is.null(sp)) "; library(nlme); library(ape)" else if (is.null(g)) "" else if (mixed == "nlme") (if (glmer_too) "; library(nlme); library(lme4)" else "; library(nlme)") else "; library(lme4)"
    ),
    if (mixed == "nlme") {
      c(
        "# nlme's lme (REML): the tests of the claims use lme's own denominator degrees of freedom, as in Lefcheck (2016)",
        if (glmer_too) "# (binary and count outcomes by lme4's glmer, which lme does not fit, as in Shipley 2009)"
      )
    },
    "# (lme4 2.x warns that piecewiseSEM still imports lme4's nobars(), which moved to reformulas: nothing about the results)",
    "quiet <- function(expr) withCallingHandlers(expr, warning = function(w) if (grepl(\"moved to the reformulas package\", conditionMessage(w), fixed = TRUE)) invokeRestart(\"muffleWarning\"))",
    "data <- data[complete.cases(data), , drop = FALSE]  # every equation on the same cases",
    "rownames(data) <- NULL  # (piecewiseSEM's observation-empirical standardisation finds the cases by their row names as numbers)",
    if (!is.null(g)) {
      c(
        sprintf("data$%s <- factor(data$%s)  # the grouping column: a random intercept in every equation", g, g),
        sprintf("if (nlevels(data$%s) < 2) stop(\"The grouping column has one group in the complete cases: a random intercept needs two or more.\")", g),
        if (!is.null(g2)) sprintf("data$%s <- factor(data$%s)  # the nested grouping column: a random intercept per %s within %s", g2, g2, g2, g)
      )
    },
    if (!is.null(sp)) {
      c(
        ps_bt_factor_line(req, fr, species),
        sprintf("data$%s <- as.character(data$%s)  # the species, matched to the tree's tips by name", sp, sp),
        "# tree: the phylogeny, as ape's read.tree() read the Newick text",
        "if (is.null(tree$edge.length)) stop(\"The tree has no branch lengths: a phylogenetic correlation needs them.\")",
        sprintf("if (anyDuplicated(data$%s)) stop(\"Each species may appear once: \", paste(unique(data$%s[duplicated(data$%s)]), collapse = \", \"))", sp, sp, sp),
        sprintf("unmatched <- setdiff(data$%s, tree$tip.label)", sp),
        "if (length(unmatched)) stop(\"Species not in the tree: \", paste(head(unmatched, 10), collapse = \", \"), if (length(unmatched) > 10) \", ...\")",
        sprintf("dropped_tips <- setdiff(tree$tip.label, data$%s)", sp),
        "if (length(dropped_tips)) tree <- ape::drop.tip(tree, dropped_tips)  # tips without data",
        "if (length(tree$tip.label) < 3) stop(\"A phylogenetic model needs at least three species.\")",
        if (phylo_model == "lambda") {
          c(
            "# Pagel's lambda: the Brownian-motion correlations (shared branch length over the root-to-tip length) times",
            "# lambda, estimated with each equation by maximum likelihood, as caper's pgls(lambda = \"ML\") and phylolm",
            "# (Gonzalez-Voyer & von Hardenberg 2014); each claim's regression estimates its own lambda",
            sprintf("phylo_cor <- corPagel(1, tree, form = ~ %s, fixed = FALSE)", sp)
          )
        } else {
          c(
            "# Brownian motion: the correlation of two species is their shared branch length over the root-to-tip length",
            sprintf("phylo_cor <- corBrownian(1, tree, form = ~ %s)", sp)
          )
        },
        "# gls with the data and the correlation written into its call: piecewiseSEM refits the equations from their",
        "# calls (the tests of the claims, the standardisation), wherever it runs, so the call must not name local objects",
        sprintf(
          "gls_phylo <- function(f) eval(bquote(gls(.(f), correlation = .(phylo_cor), data = .(data)%s)))",
          if (phylo_model == "lambda") ", method = \"ML\"" else ""
        )
      )
    },
    "# One model per endogenous variable",
    "eqs <- quiet(list(",
    paste(vapply(seq_along(ys), eq_line, ""), collapse = ",\n"),
    "))",
    if (length(extras)) {
      c(
        sprintf(
          "# %s",
          paste(
            c(if (length(isolated)) "variables in no path (tested for independence)", if (length(cors)) "correlated errors (%~~%: left out of the basis set)"),
            collapse = "; "
          )
        ),
        sprintf("extras <- list(%s)", paste(extras, collapse = ", "))
      )
    } else {
      "extras <- list()"
    },
    "model <- quiet(do.call(psem, c(eqs, extras, list(data = data))))",
    "# Tests of directed separation: each independence claim of the basis set, given the claim's conditioning variables",
    "bset <- quiet(basisSet(model))  # each claim: c(the tested variable, the response, the conditioning variables)",
    if (length(responses)) {
      c(
        "# The claims whose response was chosen: the response regressed on the other variable and the conditioning ones",
        "respond <- function(b, x, y, response, label) {",
        "  i <- which(vapply(b, function(k) setequal(k[1:2], c(x, y)), TRUE))",
        "  if (length(i) != 1) {",
        "    warning(label, \" is not one claim of the basis set: its response is piecewiseSEM's choice.\")",
        "    return(b)",
        "  }",
        "  if (b[[i]][2] != response) b[[i]][1:2] <- b[[i]][2:1]",
        "  b",
        "}",
        vapply(responses, function(r) {
          sprintf(
            "bset <- respond(bset, %s, %s, %s, %s)",
            encodeString(v[[r[1]]], quote = '"'),
            encodeString(v[[r[2]]], quote = '"'),
            encodeString(v[[r[3]]], quote = '"'),
            encodeString(sprintf("The claim of %s and %s", r[1], r[2]), quote = '"')
          )
        }, "")
      )
    },
    "dsep <- quiet(dSep(model, basis.set = bset, conditioning = TRUE, .progressBar = FALSE))",
    "# Shipley's Fisher's C = -2 sum log p over the k claims, chi-squared with 2k df (as fisherC(), unrounded)",
    "# (a saturated diagram implies no claims: dSep returns an empty table, and C is 0 on 0 df with no p)",
    "ps <- if (NROW(dsep)) dsep$P.Value else numeric(0); if (any(ps == 0)) ps <- ps + 1e-20",
    "fisher <- c(C = if (length(ps)) -2 * sum(log(ps)) else 0, df = 2 * length(ps)); fisher[\"p\"] <- if (length(ps)) 1 - pchisq(fisher[[\"C\"]], fisher[[\"df\"]]) else NA",
    "# Shipley & Douma's (2020) log-likelihood chi-squared: -2 x (the equations' log-likelihoods minus those of the",
    "# equations with each claim's missing path added), on the difference in parameters (as LLchisq(model), unrounded;",
    "# negative, as when an equation did not converge, it is not reported, as by piecewiseSEM). It compares models with",
    "# different fixed effects, so it needs maximum-likelihood fits: with REML fits (lmer, lme and gls by default)",
    "# the likelihoods are not comparable and it is not reported (piecewiseSEM computes it and finds it negative).",
    "reml <- any(sapply(piecewiseSEM:::removeData(model, formulas = 1), function(m)",
    "  (inherits(m, \"merMod\") && lme4::isREML(m)) || (inherits(m, c(\"lme\", \"gls\")) && identical(m$method, \"REML\"))))",
    "llchisq <- if (reml) c(Chisq = NA, df = NA, p = NA) else tryCatch(quiet(local({",
    "  b <- bset",
    "  if (!length(b)) return(c(Chisq = 0, df = 0, p = NA))",
    "  fits <- piecewiseSEM:::removeData(model, formulas = 1)",
    "  sat <- piecewiseSEM:::getSatModels(b, fits, model$data)",
    "  x <- -2 * sum(sapply(fits, logLik) - sapply(sat, logLik))",
    "  df <- sum(sapply(sat, function(m) attr(logLik(m), \"df\"))) - sum(sapply(fits, function(m) attr(logLik(m), \"df\")))",
    "  if (x < 0) {",
    "    warning(\"The log-likelihood chi-squared is negative (check that every equation converged): not reported.\")",
    "    return(c(Chisq = NA, df = df, p = NA))",
    "  }",
    "  c(Chisq = x, df = df, p = 1 - pchisq(x, df))",
    "})), error = function(e) {",
    "  warning(paste(\"The log-likelihood chi-squared could not be computed:\", conditionMessage(e)))",
    "  c(Chisq = NA, df = NA, p = NA)",
    "})",
    "# AIC and AICc of the model: the sum over its equations (as summary(model)$AIC, unrounded); K parameters, n cases",
    "ic <- c(AIC = sum(sapply(eqs, AIC)), AICc = sum(sapply(eqs, MuMIn::AICc)), K = sum(sapply(eqs, function(m) attr(logLik(m), \"df\"))), n = min(sapply(eqs, nobs)))",
    sprintf(
      "# Path coefficients and their standardised values (as coefs(model, standardize.type = \"%s\"), unrounded)",
      std
    ),
    sprintf(
      "coefficients <- quiet(piecewiseSEM:::stdCoefs(model, data, \"scale\", \"%s\", \"F\", \"II\", FALSE))",
      std
    ),
    "r2 <- quiet(rsquared(model))",
    if (!is.null(sp) && phylo_model == "lambda") {
      "lambdas <- vapply(eqs, function(m) unname(coef(m$modelStruct$corStruct, unconstrained = FALSE)), 0)  # Pagel's lambda of each equation"
    }
  )
  inputs <- list(data = fr$data)
  if (!is.null(sp)) inputs$tree <- phylo_tree
  if (export) {
    return(ps_script(
      "Piecewise SEM (piecewiseSEM)",
      c("piecewiseSEM", if (!is.null(sp)) c("nlme", "ape") else if (!is.null(g)) (if (mixed == "nlme") c("nlme", if (glmer_too) "lme4") else "lme4")),
      inputs,
      body,
      c("dsep", "fisher", "llchisq", "ic", "coefficients", "r2", if (!is.null(sp) && phylo_model == "lambda") "lambdas")
    ))
  }
  env <- ps_run(body, inputs)
  back <- function(x) ps_back(x, fr$back, FALSE)
  terms <- function(s) back(trimws(strsplit(s, "+", fixed = TRUE)[[1]]))
  d <- env$dsep
  claims <- if (is.null(d) || !NROW(d)) {
    list()
  } else {
    lapply(seq_len(nrow(d)), function(i) {
      lr <- strsplit(as.character(d$Independ.Claim[i]), "~", fixed = TRUE)[[1]]
      rhs <- terms(lr[2])
      list(
        y = back(trimws(lr[1])),
        x = rhs[1],
        given = I(rhs[-1]),
        df = d$DF[i],
        stat = d$Crit.Value[i],
        p = d$P.Value[i]
      )
    })
  }
  cf <- env$coefficients
  num <- function(x) suppressWarnings(as.numeric(x))
  coefs <- lapply(seq_len(nrow(cf)), function(i) {
    cor <- startsWith(as.character(cf$Response[i]), "~~")
    list(
      response = back(sub("^~~", "", cf$Response[i])),
      predictor = back(sub("^~~", "", cf$Predictor[i])),
      correlation = cor,
      est = num(cf$Estimate[i]),
      se = num(cf$Std.Error[i]),
      df = num(cf$DF[i]),
      stat = num(cf$Crit.Value[i]),
      p = num(cf$P.Value[i]),
      std = num(cf$Std.Estimate[i])
    )
  })
  r2 <- env$r2
  rsq <- lapply(seq_len(nrow(r2)), function(i) {
    list(
      response = back(r2$Response[i]),
      family = as.character(r2$family[i]),
      link = as.character(r2$link[i]),
      method = as.character(r2$method[i]),
      r2 = if (!is.null(r2$R.squared)) num(r2$R.squared[i]) else NULL,
      marginal = if (!is.null(r2$Marginal)) num(r2$Marginal[i]) else NULL,
      conditional = if (!is.null(r2$Conditional)) num(r2$Conditional[i]) else NULL
    )
  })
  ps_json(list(
    n = nrow(env$data),
    claims = claims,
    fisherC = unname(env$fisher[["C"]]),
    df = unname(env$fisher[["df"]]),
    p = if (length(claims)) unname(env$fisher[["p"]]) else NULL,
    chisq = if (length(claims)) list(stat = unname(env$llchisq[["Chisq"]]), df = unname(env$llchisq[["df"]]), p = unname(env$llchisq[["p"]]), reml = env$reml) else NULL,
    aic = unname(env$ic[["AIC"]]),
    aicc = unname(env$ic[["AICc"]]),
    k = unname(env$ic[["K"]]),
    coefs = coefs,
    r2 = rsq,
    standardizeType = std,
    group = if (is.null(group)) NULL else group,
    group2 = if (is.null(group2)) NULL else group2,
    mixed = if (is.null(group)) NULL else mixed,
    phylo = if (is.null(sp)) NULL else list(
      species = species,
      model = phylo_model,
      tips = length(env$tree$tip.label),
      dropped = I(env$dropped_tips),
      lambda = if (phylo_model == "lambda") lapply(seq_along(ys), function(i) list(response = ys[i], lambda = unname(env$lambdas[[i]]))) else NULL
    ),
    warnings = env$.warnings,
    engine = if (is.null(sp)) ps_engine("piecewiseSEM", lme4 = "lme4", nlme = "nlme") else ps_engine("piecewiseSEM", nlme = "nlme", ape = "ape")
  ))
}
