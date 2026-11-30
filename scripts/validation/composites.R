# Reference for the composite specifications card (R/lavaan.R ps_cb_composites) and its example (packages.ts:
# burgoyne-composites): Henseler, Yu, Schamberger, Hancock & Schuberth (2025), arXiv 2509.01292, Tables 1 and 2.
# Fluid intelligence (Gf) on working memory capacity (WMC), placekeeping errors (PE) and placekeeping response times
# (PR), each a composite of two components, in the data of Burgoyne, Hambrick & Altmann (2019, OSF ndquz; complete
# cases, standardised). Each specification written out here by hand-rolled builders, independent of the app's R code,
# and fitted in desktop lavaan; the paper's printed values alongside.
# The data are not distributed with the app (no licence stated): run `npm run data:fetch` first, which downloads the
# .sav file from OSF into .cache/osf/src/.
#   R_LIBS=/path/to/helper/library Rscript scripts/validation/composites.R
# Writes src/engine/__fixtures__/composites/reference.json.

suppressPackageStartupMessages({
  library(lavaan)
  library(jsonlite)
})

sav <- ".cache/osf/src/Data for Placekeeping Ability as a Component of Fluid Intelligence.sav"
if (!file.exists(sav)) stop("Run npm run data:fetch first: ", sav, " is missing.")
raw <- as.data.frame(haven::zap_labels(haven::read_sav(sav)))
cols <- c(
  Lett = "LetterSetTotal", Rave = "RavenTotal", Ospa = "OspanTotal", Sspa = "SspanTotal",
  UE = "uSErr_UNRAVELSequenceErrors", LE = "lSErr_LetterWheelSequenceErrors",
  UR = "uRT_UNRAVELResponseTime", LR = "lRT_LetterWheelResponseTime"
)
d <- na.omit(as.data.frame(lapply(cols, function(v) as.numeric(raw[[v]]))))
z <- as.data.frame(scale(d))
comps <- list(Gf = c("Lett", "Rave"), WMC = c("Ospa", "Sspa"), PE = c("UE", "LE"), PR = c("UR", "LR"))
exo <- c("WMC", "PE", "PR")
nus <- paste0("nu_", names(comps))
structural <- "Gf ~ WMC + PE + PR"
zero_res <- paste0(unlist(comps), " ~~ 0*", unlist(comps))
pairs <- combn(exo, 2, simplify = FALSE)

# Equal weights: the H-O specifications saturated (every covariance among the exogenous composites and the excrescent
# variables, Gf's disturbance with the excrescent variables); free weights: the excrescent variables uncorrelated with
# everything (each composite has one).
cov_equal <- {
  all <- c(exo, nus)
  c(unlist(lapply(combn(all, 2, simplify = FALSE), function(p) paste(p[1], "~~", p[2]))), paste("Gf ~~", nus))
}
cov_free <- unique(unlist(lapply(nus, function(a) paste0(a, " ~~ 0*", c(setdiff(nus, a), names(comps))))))
cov_free <- cov_free[!duplicated(vapply(strsplit(sub(" ~~ 0\\*", " ", cov_free), " "), function(x) paste(sort(x), collapse = " "), ""))]

refined <- function(free) {
  l <- unlist(lapply(names(comps), function(cn) {
    x <- comps[[cn]]
    if (free) {
      # the last composite loading fixed at 1, as the paper; the weights the first row of the inverse loadings,
      # w1 = 1 / (a - b), w2 = -b / (a - b) with a, b the first component's loadings on the composite and nu
      c(
        sprintf("%s =~ NA*%s + start(1)*a_%s*%s + 1*%s", cn, x[1], cn, x[1], x[2]),
        sprintf("nu_%s =~ NA*%s + start(-1)*b_%s*%s + 1*%s", cn, x[1], cn, x[1], x[2]),
        sprintf("w_%s := 1 / (a_%s - b_%s)", x[1], cn, cn),
        sprintf("w_%s := -b_%s / (a_%s - b_%s)", x[2], cn, cn, cn)
      )
    } else {
      c(sprintf("%s =~ 1*%s + 1*%s", cn, x[1], x[2]), sprintf("nu_%s =~ -1*%s + 1*%s", cn, x[1], x[2]))
    }
  }))
  c(l, structural, zero_res, if (free) cov_free else cov_equal)
}
phantom <- function(free) {
  l <- unlist(lapply(names(comps), function(cn) {
    x <- comps[[cn]]
    p <- paste0("p_", x)
    c(
      if (free) sprintf("%s =~ NA*%s + L_%s*%s", p[1], x[1], x[1], x[1]) else sprintf("%s =~ 2*%s", p[1], x[1]),
      if (free) sprintf("%s =~ 1*%s", p[2], x[2]) else sprintf("%s =~ 2*%s", p[2], x[2]),
      if (free) {
        c(
          sprintf("%s =~ NA*%s + start(0.5)*l1_%s*%s + start(0.5)*l2_%s*%s", cn, p[1], cn, p[1], cn, p[2]),
          sprintf("l1_%s + l2_%s == 1", cn, cn),
          sprintf("w_%s := 1 / L_%s", x[1], x[1])
        )
      } else {
        sprintf("%s =~ 0.5*%s + 0.5*%s", cn, p[1], p[2])
      },
      sprintf("nu_%s =~ -1*%s + 1*%s", cn, p[1], p[2]),
      paste0(p, " ~~ 0*", p)
    )
  }))
  c(l, structural, zero_res, if (free) cov_free else cov_equal)
}
blended <- function(free) {
  l <- unlist(lapply(names(comps), function(cn) {
    x <- comps[[cn]]
    c(
      if (free) sprintf("%s =~ 1*%s + start(1)*%s", cn, x[2], x[1]) else sprintf("%s =~ 2*%s + 1*%s", cn, x[2], x[1]),
      sprintf("pb_%s =~ -1*%s", cn, x[2]),
      sprintf("pb_%s ~~ 0*pb_%s", cn, cn),
      if (free) sprintf("pb_%s ~ w_%s*%s", cn, x[1], x[1]) else sprintf("pb_%s ~ 1*%s", cn, x[1]),
      sprintf("nu_%s =~ 1*%s", cn, x[1])
    )
  }))
  pbs <- paste0("pb_", names(comps))
  fixed <- c(unlist(lapply(combn(pbs, 2, simplify = FALSE), function(p) paste0(p[1], " ~~ 0*", p[2]))), paste0(pbs, " ~~ 0*Gf"))
  c(l, fixed, structural, zero_res, if (free) cov_free else cov_equal)
}
pseudo <- function() {
  first <- vapply(comps, `[`, "", 1)
  second <- vapply(comps, `[`, "", 2)
  l <- c(
    sprintf("%s =~ 2*%s", names(comps), first),
    sprintf("%s ~ -1*%s", first, second),
    sprintf("%s ~~ 0*%s", first, first)
  )
  ex <- c(exo, second)
  c(l, structural, unlist(lapply(combn(ex, 2, simplify = FALSE), function(p) paste(p[1], "~~", p[2]))), paste("Gf ~~", second))
}
onestep <- c(
  sprintf("%s <~ 0.5*%s + 0.5*%s", exo, vapply(comps[exo], `[`, "", 1), vapply(comps[exo], `[`, "", 2)),
  sprintf("%s ~ g_WMC_%s*WMC + g_PE_%s*PE + g_PR_%s*PR", comps$Gf, comps$Gf, comps$Gf, comps$Gf),
  sprintf("%s ~~ 0*%s", comps$Gf[1], comps$Gf[2]),
  sprintf("gamma_%s := 0.5*g_%s_Lett + 0.5*g_%s_Rave", exo, exo, exo)
)

fitm <- function(f) as.list(fitMeasures(f, c("chisq", "df", "rmsea", "srmr", "aic", "bic")))
est <- function(t, lhs, op, rhs, col = "est") {
  r <- t[t$lhs == lhs & t$op == op & (is.null(rhs) | t$rhs %in% rhs), ]
  list(est = r[[col]][1], se = r$se[1])
}
equal_of <- function(f) {
  pe <- parameterEstimates(f)
  list(
    paths = lapply(exo, function(x) est(pe, "Gf", "~", x)),
    covariances = lapply(pairs, function(p) est(pe, p[1], "~~", p[2])),
    fit = fitm(f),
    r2 = list(Gf = unname(lavInspect(f, "r2")["Gf"]))
  )
}
free_of <- function(f, weights) {
  ss <- standardizedSolution(f)
  list(
    weights = weights,
    paths = lapply(exo, function(x) est(ss, "Gf", "~", x, "est.std")),
    covariances = lapply(pairs, function(p) est(ss, p[1], "~~", p[2], "est.std")),
    fit = fitm(f),
    r2 = list(Gf = unname(lavInspect(f, "r2")["Gf"]))
  )
}
wt <- function(f) {
  pe <- parameterEstimates(f)
  # (in the order of the components, Gf, WMC, PE, PR; a weight fixed at 1 has no SE)
  lapply(unlist(comps), function(x) {
    r <- pe[pe$label == paste0("w_", x) | (pe$op == ":=" & pe$lhs == paste0("w_", x)), ]
    if (nrow(r)) list(est = r$est[1], se = r$se[1]) else list(est = 1, se = NULL)
  })
}

fit <- function(m, ...) sem(m, data = z, fixed.x = FALSE, ...)
twostep_scores <- as.data.frame(lapply(comps, function(x) rowMeans(z[, x])))
fits_equal <- list(
  twostep = sem(structural, data = twostep_scores, fixed.x = FALSE),
  pseudo = fit(pseudo()),
  refined = fit(refined(FALSE)),
  phantom = fit(phantom(FALSE)),
  blended = fit(blended(FALSE))
)
f_one <- fit(onestep, composites = FALSE)
pe_one <- parameterEstimates(f_one)
equal <- lapply(fits_equal, equal_of)
equal$onestep <- list(
  paths = lapply(exo, function(x) est(pe_one, paste0("gamma_", x), ":=", NULL)),
  fit = fitm(f_one)
)
fits_free <- list(refined = fit(refined(TRUE)), phantom = fit(phantom(TRUE)), blended = fit(blended(TRUE)))
free <- lapply(fits_free, function(f) free_of(f, unname(wt(f))))

# Henseler et al. (2025), Tables 1 and 2: as printed (estimate, SE)
printed <- list(
  equal = list(
    paths = list(c(0.157, 0.063), c(-0.261, 0.061), c(-0.236, 0.056)),
    onestepPaths = list(c(0.157, 0.058), c(-0.261, 0.056), c(-0.236, 0.052)),
    covariances = list(c(-0.222, 0.043), c(-0.082, 0.042), c(-0.006, 0.043)),
    twostep = list(chisq = 0, df = 0, aic = 2270.748, bic = 2305.720, r2 = 0.193),
    onestep = list(chisq = 29.135, df = 7, rmsea = 0.114, srmr = 0.048, aic = 5382.856, bic = 5484.274),
    saturated = list(chisq = 0, df = 0, aic = 5367.720, bic = 5493.618, r2 = 0.193)
  ),
  free = list(
    # Lett, Rave, Ospa, Sspa, UE, LE, UR, LR (the paper lists WMC, PE, PR, then Gf); NA: no SE
    refinedWeights = list(c(0.507, 0.036), c(0.468, 0.124), c(0.112, 0.114), c(0.962, 0.052), c(0.303, 0.100), c(0.816, 0.099), c(0.021, 0.173), c(0.992, 0.071)),
    phantomWeights = list(c(1.084, 0.336), c(1, NA), c(0.116, 0.125), c(1, NA), c(0.372, 0.168), c(1, NA), c(0.021, 0.000), c(1, NA)),
    blendedWeights = list(c(1.084, 0.336), c(1, NA), c(0.116, 0.125), c(1, NA), c(0.372, 0.168), c(1, NA), c(0.021, 0.176), c(1, NA)),
    paths = list(c(0.236, 0.062), c(-0.209, 0.062), c(-0.292, 0.056)),
    correlations = list(c(-0.411, 0.053), c(-0.120, 0.063), c(-0.113, 0.063)),
    fit = list(chisq = 24.443, df = 14, rmsea = 0.055, srmr = 0.052, aic = 5364.164, bic = 5441.101, r2 = 0.228)
  )
)

dir.create("src/engine/__fixtures__/composites", showWarnings = FALSE)
out <- list(
  generated = format(Sys.time(), "%Y-%m-%d %H:%M:%S"),
  R = R.version.string,
  lavaan = as.character(packageVersion("lavaan")),
  n = nrow(z),
  equal = equal,
  free = free,
  printed = printed
)
write_json(out, "src/engine/__fixtures__/composites/reference.json", digits = NA, auto_unbox = TRUE, pretty = TRUE, na = "null", null = "null")
for (k in names(equal)) cat(sprintf("%-8s", k), sprintf("%.3f(%.3f)", sapply(equal[[k]]$paths, `[[`, "est"), sapply(equal[[k]]$paths, `[[`, "se")), sprintf("chisq %.3f AIC %.3f", equal[[k]]$fit$chisq, equal[[k]]$fit$aic), "\n")
for (k in names(free)) cat(sprintf("%-8s", k), sprintf("%.3f(%s)", sapply(free[[k]]$weights, `[[`, "est"), sapply(free[[k]]$weights, function(w) if (is.null(w$se)) "-" else sprintf("%.3f", w$se))), sprintf("chisq %.3f", free[[k]]$fit$chisq), "\n")
